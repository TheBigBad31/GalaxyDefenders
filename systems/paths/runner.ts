import { Alien } from '../../types';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from '../../constants';
import { AlienUpdateContext } from '../aliens/types';
import { evalCubicBezierInto, evalCubicBezierDerivativeInto } from './bezier';
import { CubicBezierSegment, PathActionConfig, PathState, Vec2 } from './types';

// Module-level scratch vectors to guarantee zero per-frame heap allocations in the hot loop.
const _pos: Vec2 = { x: 0, y: 0 };
const _tan: Vec2 = { x: 0, y: 0 };

const EXIT_CULL_MARGIN = 260;

export interface CreatePathStateOptions {
    patternId: PathState['patternId'];
    delay?: number;
    enterSegments: CubicBezierSegment[];
    action?: PathActionConfig;
    exitSegments?: CubicBezierSegment[];
    dynamicExitStart?: boolean;
    escortRole?: 'LEADER' | 'WING';
    leaderId?: string;
    breakawayOnLeaderDeath?: boolean;
    fireMode?: PathState['fireMode'];
    isAnchor?: boolean;
    speedScale?: number;
}

export const createPathState = (opts: CreatePathStateOptions): PathState => {
    const delayRemaining = Math.max(0, Math.round(opts.delay ?? 0));
    let initialPhase: PathState['phase'] = 'DELAY';
    if (delayRemaining === 0) {
        if (opts.enterSegments.length > 0) initialPhase = 'ENTER';
        else if (opts.action && opts.action.duration > 0) initialPhase = 'ACTION';
        else if (opts.exitSegments && opts.exitSegments.length > 0) initialPhase = 'EXIT';
        else initialPhase = 'DONE';
    }

    return {
        patternId: opts.patternId,
        phase: initialPhase,
        delayRemaining,
        enterSegments: opts.enterSegments,
        action: opts.action,
        exitSegments: opts.exitSegments ?? [],
        segmentIndex: 0,
        segmentFrame: 0,
        actionFrame: 0,
        dynamicExitStart: opts.dynamicExitStart,
        escortRole: opts.escortRole,
        leaderId: opts.leaderId,
        breakawayOnLeaderDeath: opts.breakawayOnLeaderDeath,
        hasBrokenAway: false,
        fireMode: opts.fireMode,
        isAnchor: opts.isAnchor,
        speedScale: opts.speedScale ?? 1
    };
};

const transitionToExit = (alien: Alien, state: PathState): void => {
    if (state.exitSegments.length === 0) {
        state.phase = 'DONE';
        alien.active = false;
        return;
    }
    state.phase = 'EXIT';
    state.segmentIndex = 0;
    state.segmentFrame = 0;

    if (state.dynamicExitStart) {
        const cx = alien.pos.x + alien.width * 0.5;
        const cy = alien.pos.y + alien.height * 0.5;
        const first = state.exitSegments[0];
        const dx = cx - first.p0.x;
        const dy = cy - first.p0.y;
        first.p0.x = cx;
        first.p0.y = cy;
        first.p1.x += dx * 0.5;
        first.p1.y += dy * 0.5;
    }
};

const stepSplinePhase = (
    alien: Alien,
    state: PathState,
    segments: CubicBezierSegment[],
    nextPhase: 'ACTION' | 'DONE'
): void => {
    const seg = segments[state.segmentIndex];
    if (!seg) {
        if (nextPhase === 'ACTION' && state.action && state.action.duration > 0) {
            state.phase = 'ACTION';
            state.actionFrame = 0;
        } else if (nextPhase === 'ACTION') {
            transitionToExit(alien, state);
        } else {
            state.phase = 'DONE';
            alien.active = false;
        }
        return;
    }

    const step = state.speedScale && state.speedScale > 0 ? state.speedScale : 1;
    state.segmentFrame += step;
    const rawT = Math.min(1, state.segmentFrame / Math.max(1, seg.duration));

    const prevX = alien.pos.x;
    const prevY = alien.pos.y;

    evalCubicBezierInto(seg, rawT, _pos);
    alien.pos.x = _pos.x - alien.width * 0.5;
    alien.pos.y = _pos.y - alien.height * 0.5;

    const vx = alien.pos.x - prevX;
    const vy = alien.pos.y - prevY;
    alien.vx = vx;
    alien.vy = vy;

    if (vx * vx + vy * vy > 0.0004) {
        alien.headingAngle = Math.atan2(vy, vx);
    } else {
        evalCubicBezierDerivativeInto(seg, rawT, _tan);
        if (_tan.x * _tan.x + _tan.y * _tan.y > 0.0001) {
            alien.headingAngle = Math.atan2(_tan.y, _tan.x);
        }
    }

    if (state.segmentFrame >= seg.duration) {
        state.segmentIndex++;
        state.segmentFrame = 0;
        if (state.segmentIndex >= segments.length) {
            if (nextPhase === 'ACTION' && state.action && state.action.duration > 0) {
                state.phase = 'ACTION';
                state.actionFrame = 0;
            } else if (nextPhase === 'ACTION') {
                transitionToExit(alien, state);
            } else {
                state.phase = 'DONE';
                alien.active = false;
            }
        }
    }
};

const isLeaderAlive = (leaderId: string, aliens: Alien[]): boolean => {
    for (let i = 0; i < aliens.length; i++) {
        const a = aliens[i];
        if (a.id === leaderId && a.active && a.hp > 0) {
            return true;
        }
    }
    return false;
};

const stepActionPhase = (alien: Alien, state: PathState, ctx: AlienUpdateContext): void => {
    const action = state.action;
    if (!action || action.duration <= 0) {
        transitionToExit(alien, state);
        return;
    }

    // Pattern #11 Diamond Escort: wingmen break formation if leader is destroyed
    if (
        state.breakawayOnLeaderDeath &&
        !state.hasBrokenAway &&
        state.escortRole === 'WING' &&
        state.leaderId &&
        !isLeaderAlive(state.leaderId, ctx.aliens)
    ) {
        state.hasBrokenAway = true;
        state.dynamicExitStart = true;
        transitionToExit(alien, state);
        return;
    }

    const prevX = alien.pos.x;
    const prevY = alien.pos.y;
    const f = state.actionFrame;

    if (action.kind === 'HOLD') {
        const freq = action.swayFreq ?? 0.035;
        const ampX = action.swayAmpX ?? 0;
        const ampY = action.swayAmpY ?? 0;
        const cx = action.anchorX + Math.sin(f * freq) * ampX;
        const cy = action.anchorY + Math.sin(f * freq * 0.7) * ampY;
        alien.pos.x = cx - alien.width * 0.5;
        alien.pos.y = cy - alien.height * 0.5;
    } else if (action.kind === 'SNIPER_HOLD') {
        const freq = action.swayFreq ?? 0.02;
        const ampX = action.swayAmpX ?? 10;
        const cx = action.anchorX + Math.sin(f * freq) * ampX;
        alien.pos.x = cx - alien.width * 0.5;
        alien.pos.y = action.anchorY - alien.height * 0.5;
    } else if (action.kind === 'TRACK_HOLD') {
        const targetX = ctx.player.pos.x + ctx.player.width * 0.5 - alien.width * 0.5;
        const maxSpd = action.maxTrackSpeed ?? 1.35;
        let dx = (targetX - alien.pos.x) * 0.025;
        if (dx > maxSpd) dx = maxSpd;
        else if (dx < -maxSpd) dx = -maxSpd;
        const minX = action.minX ?? 24;
        const maxX = action.maxX ?? CANVAS_WIDTH - alien.width - 24;
        alien.pos.x = Math.max(minX, Math.min(maxX, alien.pos.x + dx));
        alien.pos.y = action.anchorY - alien.height * 0.5;
    } else if (action.kind === 'ORBIT') {
        const progress = Math.min(1, f / Math.max(1, action.duration));
        const angle = action.startAngle + action.direction * action.turns * Math.PI * 2 * progress;
        const cx = action.centerX + Math.cos(angle) * action.radiusX;
        const cy = action.centerY + Math.sin(angle) * action.radiusY;
        alien.pos.x = cx - alien.width * 0.5;
        alien.pos.y = cy - alien.height * 0.5;
    }

    const vx = alien.pos.x - prevX;
    const vy = alien.pos.y - prevY;
    alien.vx = vx;
    alien.vy = vy;

    if (action.kind === 'ORBIT' && vx * vx + vy * vy > 0.0004) {
        alien.headingAngle = Math.atan2(vy, vx);
    } else if (state.isAnchor || action.kind === 'SNIPER_HOLD') {
        // Anchors & Snipers keep facing downward toward the player
        alien.headingAngle = Math.PI * 0.5;
    } else if (vx * vx + vy * vy > 0.0004) {
        alien.headingAngle = Math.atan2(vy, vx);
    }

    state.actionFrame++;
    if (state.actionFrame >= action.duration) {
        transitionToExit(alien, state);
    }
};

/**
 * Advances an alien's parametric trajectory by one 60fps frame.
 * Returns true if the alien is controlled by a PathState (caller should skip legacy movement).
 */
export const stepAlienPath = (alien: Alien, ctx: AlienUpdateContext): boolean => {
    const state = alien.pathState;
    if (!state) return false;

    if (state.phase === 'DONE') {
        alien.active = false;
        return true;
    }

    if (state.phase === 'DELAY') {
        state.delayRemaining--;
        alien.vx = 0;
        alien.vy = 0;

        if (alien.entryTelegraph) {
            alien.entryTelegraph.timer =
                state.delayRemaining <= alien.entryTelegraph.maxTimer
                    ? Math.max(0, state.delayRemaining)
                    : 0;
        }

        if (state.delayRemaining <= 0) {
            if (alien.entryTelegraph) {
                alien.entryTelegraph.timer = 0;
            }
            if (state.enterSegments.length > 0) {
                state.phase = 'ENTER';
                state.segmentIndex = 0;
                state.segmentFrame = 0;
            } else if (state.action && state.action.duration > 0) {
                state.phase = 'ACTION';
                state.actionFrame = 0;
            } else {
                transitionToExit(alien, state);
            }
        }
        return true;
    }

    if (state.phase === 'ENTER') {
        stepSplinePhase(alien, state, state.enterSegments, 'ACTION');
        return true;
    }

    if (state.phase === 'ACTION') {
        stepActionPhase(alien, state, ctx);
        return true;
    }

    if (state.phase === 'EXIT') {
        stepSplinePhase(alien, state, state.exitSegments, 'DONE');
        // Safety net: if the exit curve has already carried the alien far outside the arena, cull cleanly.
        if (
            alien.active &&
            (alien.pos.x < -EXIT_CULL_MARGIN ||
                alien.pos.x > CANVAS_WIDTH + EXIT_CULL_MARGIN ||
                alien.pos.y < -EXIT_CULL_MARGIN ||
                alien.pos.y > CANVAS_HEIGHT + EXIT_CULL_MARGIN)
        ) {
            state.phase = 'DONE';
            alien.active = false;
        }
        return true;
    }

    return true;
};

/** Returns true if an alien is currently on-screen and eligible to fire. */
export const isAlienOnScreenForFire = (alien: Alien): boolean => {
    if (alien.pathState && (alien.pathState.phase === 'DELAY' || alien.pathState.phase === 'DONE')) {
        return false;
    }
    return (
        alien.pos.x + alien.width > 0 &&
        alien.pos.x < CANVAS_WIDTH &&
        alien.pos.y + alien.height > 10 &&
        alien.pos.y < CANVAS_HEIGHT - 55
    );
};
