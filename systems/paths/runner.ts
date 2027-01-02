import { Alien } from '../../types';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from '../../constants';
import { AlienUpdateContext } from '../aliens/types';
import { evalCubicBezierInto, evalCubicBezierDerivativeInto } from './bezier';
import { CubicBezierSegment, PathActionConfig, PathEngageState, PathState, Vec2 } from './types';

// Module-level scratch vectors to guarantee zero per-frame heap allocations in the hot loop.
const _pos: Vec2 = { x: 0, y: 0 };
const _tan: Vec2 = { x: 0, y: 0 };

/** Visible upper/mid arena bounds for persistent enemy combat (entity center). */
export const COMBAT_ARENA_BOUNDS = {
    minX: 40,
    maxX: CANVAS_WIDTH - 40,
    minY: 55,
    maxY: 420
} as const;

const clamp = (v: number, min: number, max: number): number =>
    v < min ? min : v > max ? max : v;

const hashEntityId = (id: string): number => {
    let h = 2166136261;
    for (let i = 0; i < id.length; i++) {
        h ^= id.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
};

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
        else initialPhase = 'ENGAGE';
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

const getSafeCenterBounds = (alien: Alien) => {
    const minCx = Math.max(COMBAT_ARENA_BOUNDS.minX, alien.width * 0.5 + 6);
    const maxCx = Math.min(COMBAT_ARENA_BOUNDS.maxX, CANVAS_WIDTH - alien.width * 0.5 - 6);
    const minCy = Math.max(COMBAT_ARENA_BOUNDS.minY, alien.height * 0.5 + 6);
    const maxCy = COMBAT_ARENA_BOUNDS.maxY;
    return { minCx, maxCx, minCy, maxCy };
};

const buildEngageState = (alien: Alien, state: PathState, brokenAway: boolean): PathEngageState => {
    const { minCx, maxCx, minCy, maxCy } = getSafeCenterBounds(alien);
    const curCx = alien.pos.x + alien.width * 0.5;
    const curCy = alien.pos.y + alien.height * 0.5;
    const action = state.action;
    const h = hashEntityId(alien.id);

    // 1. Snipers hold high firing position with gentle horizontal sway
    if (action && action.kind === 'SNIPER_HOLD' && !brokenAway) {
        const ampX = Math.min(action.swayAmpX ?? 16, (maxCx - minCx) * 0.25);
        const homeX = clamp(action.anchorX, minCx + ampX, maxCx - ampX);
        const homeY = clamp(action.anchorY, minCy + 4, maxCy - 4);
        return {
            mode: 'SNIPER_HOLD',
            homeX,
            homeY,
            ampX,
            ampY: 4,
            freqX: action.swayFreq ?? 0.022,
            freqY: 0.015,
            phase: state.actionFrame * (action.swayFreq ?? 0.022),
            direction: 1,
            frame: 0
        };
    }

    // 2. Orbiters (e.g. Danmaku Flower) continue continuous elliptical orbit inside combat bounds
    if (action && action.kind === 'ORBIT' && !brokenAway) {
        const maxRx = Math.max(20, (maxCx - minCx) * 0.45);
        const maxRy = Math.max(20, (maxCy - minCy) * 0.45);
        const ampX = Math.min(action.radiusX, maxRx);
        const ampY = Math.min(action.radiusY, maxRy);
        const homeX = clamp(action.centerX, minCx + ampX, maxCx - ampX);
        const homeY = clamp(action.centerY, minCy + ampY, maxCy - ampY);
        const angularSpeed = (action.turns * Math.PI * 2) / Math.max(1, action.duration);
        const endAngle = action.startAngle + action.direction * angularSpeed * state.actionFrame;
        return {
            mode: 'ORBIT',
            homeX,
            homeY,
            ampX,
            ampY,
            freqX: angularSpeed,
            freqY: angularSpeed,
            phase: endAngle,
            direction: action.direction,
            frame: 0
        };
    }

    // 3. Heavy / Anchor units maintain combat station with smooth patrol sway
    if (state.isAnchor && !brokenAway) {
        if (action && action.kind === 'HOLD') {
            const rawAmpX = action.swayAmpX ?? 0;
            const rawAmpY = action.swayAmpY ?? 0;
            const ampX = Math.min(rawAmpX > 0 ? rawAmpX : 36, (maxCx - minCx) * 0.35);
            const ampY = Math.min(rawAmpY > 0 ? rawAmpY : 10, (maxCy - minCy) * 0.25);
            const homeX = clamp(action.anchorX, minCx + ampX, maxCx - ampX);
            const homeY = clamp(action.anchorY, minCy + ampY, maxCy - ampY);
            const freq = action.swayFreq ?? 0.026;
            return {
                mode: 'ANCHOR_SWAY',
                homeX,
                homeY,
                ampX,
                ampY,
                freqX: freq,
                freqY: freq * 0.7,
                phase: state.actionFrame * freq,
                direction: 1,
                frame: 0
            };
        }

        // Cruiser Pass or other anchor without HOLD action: broad horizontal combat patrol
        const ampX = Math.min(240, (maxCx - minCx) * 0.42);
        const ampY = Math.min(18, (maxCy - minCy) * 0.2);
        const homeX = clamp(CANVAS_WIDTH * 0.5, minCx + ampX, maxCx - ampX);
        const homeY = clamp(curCy, Math.max(minCy + ampY, 115), Math.min(maxCy - ampY, 210));
        return {
            mode: 'ANCHOR_SWAY',
            homeX,
            homeY,
            ampX,
            ampY,
            freqX: 0.014,
            freqY: 0.022,
            phase: (h % 628) * 0.01,
            direction: 1,
            frame: 0
        };
    }

    // 4. Fighters / Squadrons / Breakaway Wingmen: dynamic figure-8 patrol spread across combat arena
    const colCount = 7;
    const rowCount = 3;
    const colIdx = h % colCount;
    const rowIdx = Math.floor(h / colCount) % rowCount;
    const dir: 1 | -1 = (h & 1) === 0 ? 1 : -1;

    const ampX = Math.min(95 + (h % 45), (maxCx - minCx) * 0.28);
    const ampY = Math.min(34 + (h % 22), (maxCy - minCy) * 0.25);

    const usableMinX = minCx + ampX;
    const usableMaxX = maxCx - ampX;
    const usableMinY = Math.max(minCy + ampY, 115);
    const usableMaxY = Math.min(maxCy - ampY, 335);

    const slotX = usableMinX + ((colIdx + 0.5) / colCount) * Math.max(0, usableMaxX - usableMinX);
    const slotY = usableMinY + ((rowIdx + 0.5) / rowCount) * Math.max(0, usableMaxY - usableMinY);

    // Keep formation cohesion when finishing a HOLD (e.g. Diamond Escort wings while leader lives)
    const keepHoldCenter =
        !brokenAway &&
        action &&
        action.kind === 'HOLD' &&
        state.patternId === 'DIAMOND_ESCORT';

    const homeX = keepHoldCenter
        ? clamp(action.anchorX, usableMinX, usableMaxX)
        : clamp(brokenAway ? slotX : slotX * 0.7 + clamp(curCx, usableMinX, usableMaxX) * 0.3, usableMinX, usableMaxX);

    const homeY = keepHoldCenter
        ? clamp(action.anchorY, usableMinY, usableMaxY)
        : clamp(slotY, usableMinY, usableMaxY);

    const freqX = (brokenAway ? 0.032 : 0.024) + (h % 7) * 0.0014;
    const freqY = freqX * 2;
    const phase = ((h >> 4) % 628) * 0.01;

    return {
        mode: 'PATROL_FIGURE8',
        homeX,
        homeY,
        ampX: keepHoldCenter ? Math.min(action.swayAmpX ?? 45, ampX) : ampX,
        ampY: keepHoldCenter ? 14 : ampY,
        freqX,
        freqY,
        phase,
        direction: dir,
        frame: 0
    };
};

const transitionToEngage = (alien: Alien, state: PathState, brokenAway = false): void => {
    state.phase = 'ENGAGE';
    state.engage = buildEngageState(alien, state, brokenAway);
};

const stepSplinePhase = (
    alien: Alien,
    state: PathState,
    segments: CubicBezierSegment[],
    nextPhase: 'ACTION' | 'ENGAGE'
): void => {
    const seg = segments[state.segmentIndex];
    if (!seg) {
        if (nextPhase === 'ACTION' && state.action && state.action.duration > 0) {
            state.phase = 'ACTION';
            state.actionFrame = 0;
        } else {
            transitionToEngage(alien, state);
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
            } else {
                transitionToEngage(alien, state);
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
        transitionToEngage(alien, state);
        return;
    }

    // Pattern #11 Diamond Escort: wingmen break formation into aggressive persistent patrol if leader is destroyed
    if (
        state.breakawayOnLeaderDeath &&
        !state.hasBrokenAway &&
        state.escortRole === 'WING' &&
        state.leaderId &&
        !isLeaderAlive(state.leaderId, ctx.aliens)
    ) {
        state.hasBrokenAway = true;
        transitionToEngage(alien, state, true);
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
        transitionToEngage(alien, state);
    }
};

const stepEngagePhase = (alien: Alien, state: PathState, ctx: AlienUpdateContext): void => {
    // Pattern #11 Diamond Escort: wingmen break formation if leader dies during ENGAGE as well
    if (
        state.breakawayOnLeaderDeath &&
        !state.hasBrokenAway &&
        state.escortRole === 'WING' &&
        state.leaderId &&
        !isLeaderAlive(state.leaderId, ctx.aliens)
    ) {
        state.hasBrokenAway = true;
        state.engage = buildEngageState(alien, state, true);
    }

    if (!state.engage) {
        state.engage = buildEngageState(alien, state, Boolean(state.hasBrokenAway));
    }

    const engage = state.engage;
    const { minCx, maxCx, minCy, maxCy } = getSafeCenterBounds(alien);
    const step = state.speedScale && state.speedScale > 0 ? state.speedScale : 1;
    const f = engage.frame;

    let targetCx = engage.homeX;
    let targetCy = engage.homeY;

    if (engage.mode === 'ORBIT') {
        const angle = engage.phase + engage.direction * f * engage.freqX;
        targetCx = engage.homeX + Math.cos(angle) * engage.ampX;
        targetCy = engage.homeY + Math.sin(angle) * engage.ampY;
    } else if (engage.mode === 'SNIPER_HOLD') {
        targetCx = engage.homeX + Math.sin(f * engage.freqX + engage.phase) * engage.ampX;
        targetCy = engage.homeY + Math.sin(f * engage.freqY) * engage.ampY;
    } else if (engage.mode === 'ANCHOR_SWAY') {
        targetCx = engage.homeX + Math.sin(f * engage.freqX + engage.phase) * engage.ampX;
        targetCy = engage.homeY + Math.sin(f * engage.freqY + engage.phase * 0.7) * engage.ampY;
    } else {
        // PATROL_FIGURE8: lively Lissajous figure-8 patrol inside visible combat band
        targetCx = engage.homeX + Math.sin(f * engage.freqX * engage.direction + engage.phase) * engage.ampX;
        targetCy = engage.homeY + Math.sin(f * engage.freqY + engage.phase) * engage.ampY;
    }

    targetCx = clamp(targetCx, minCx, maxCx);
    targetCy = clamp(targetCy, minCy, maxCy);

    const prevX = alien.pos.x;
    const prevY = alien.pos.y;
    const curCx = prevX + alien.width * 0.5;
    const curCy = prevY + alien.height * 0.5;

    const dx = targetCx - curCx;
    const dy = targetCy - curCy;
    const distSq = dx * dx + dy * dy;
    const maxApproachSpeed = Math.max(2.6, (state.isAnchor ? 3.4 : 5.6) * step);

    if (distSq > maxApproachSpeed * maxApproachSpeed) {
        const dist = Math.sqrt(distSq);
        const nextCx = curCx + (dx / dist) * maxApproachSpeed;
        const nextCy = curCy + (dy / dist) * maxApproachSpeed;
        alien.pos.x = nextCx - alien.width * 0.5;
        alien.pos.y = nextCy - alien.height * 0.5;
    } else {
        alien.pos.x = targetCx - alien.width * 0.5;
        alien.pos.y = targetCy - alien.height * 0.5;
        engage.frame += step;
    }

    const vx = alien.pos.x - prevX;
    const vy = alien.pos.y - prevY;
    alien.vx = vx;
    alien.vy = vy;

    if (engage.mode === 'ORBIT' && vx * vx + vy * vy > 0.0004) {
        alien.headingAngle = Math.atan2(vy, vx);
    } else if (state.isAnchor || engage.mode === 'SNIPER_HOLD') {
        alien.headingAngle = Math.PI * 0.5;
    } else if (vx * vx + vy * vy > 0.0004) {
        alien.headingAngle = Math.atan2(vy, vx);
    }
};

/**
 * Advances an alien's parametric trajectory by one 60fps frame.
 * Enemies enter via choreographed Raiden curves then stay persistently engaged in the arena until destroyed.
 * Returns true if the alien is controlled by a PathState (caller should skip legacy movement).
 */
export const stepAlienPath = (alien: Alien, ctx: AlienUpdateContext): boolean => {
    const state = alien.pathState;
    if (!state) return false;

    if (alien.hp <= 0 || !alien.active) {
        state.phase = 'DONE';
        alien.active = false;
        return true;
    }

    if (state.phase === 'DONE') {
        // Persistent rule: an alive alien (hp > 0) never disappears; re-engage in arena
        transitionToEngage(alien, state);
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
                transitionToEngage(alien, state);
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

    if (state.phase === 'ENGAGE') {
        stepEngagePhase(alien, state, ctx);
        return true;
    }

    if (state.phase === 'EXIT') {
        // Even if a caller explicitly places an alien in EXIT, transition to ENGAGE rather than culling it
        stepSplinePhase(alien, state, state.exitSegments, 'ENGAGE');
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
