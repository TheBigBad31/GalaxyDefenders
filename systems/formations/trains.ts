import { Alien, AlienType } from '../../types';
import { CANVAS_HEIGHT, CANVAS_WIDTH, getEnemySpeedMultiplier } from '../../constants';
import {
    CubicBezierSegment,
    createPathState,
    makeQuadSegment,
    mirrorSegmentsX
} from '../paths';
import { createPathAlien } from './utils';

export interface TrainPatternOptions {
    unitType?: AlienType;
    pool?: AlienType[];
    count?: number;
    side?: -1 | 1;
    baseDelay?: number;
    stagger?: number;
    wave?: number;
}

const pickType = (pool: AlienType[] | undefined, unitType: AlienType | undefined, idx: number, fallback: AlienType): AlienType => {
    if (pool && pool.length > 0) return pool[idx % pool.length];
    return unitType ?? fallback;
};

const speedScaleFor = (level: number): number => {
    // Keep trajectories readable and destructible while scaling smoothly with sector level
    return Math.min(0.95, 0.62 + (getEnemySpeedMultiplier(level) - 1) * 0.42);
};

// (1) COBRA S-CURVE: Sinueuse double courbe en S traversant l'arène puis sortie bas-opposé
export const spawnCobraSCurve = (level: number, opts: TrainPatternOptions = {}): Alien[] => {
    const count = opts.count ?? 6;
    const side = opts.side ?? 1; // 1 = start top-left, -1 = mirrored top-right
    const baseDelay = opts.baseDelay ?? 0;
    const stagger = opts.stagger ?? 16;
    const wave = opts.wave ?? 1;
    const squadId = `cobra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const speedScale = speedScaleFor(level);

    const baseEnter: CubicBezierSegment[] = [
        {
            p0: { x: 140, y: -70 },
            p1: { x: 140, y: 210 },
            p2: { x: 860, y: 120 },
            p3: { x: 840, y: 340 },
            duration: 95,
            easing: 'linear'
        },
        {
            p0: { x: 840, y: 340 },
            p1: { x: 820, y: 540 },
            p2: { x: 160, y: 420 },
            p3: { x: 200, y: 630 },
            duration: 90,
            easing: 'linear'
        }
    ];
    const baseExit: CubicBezierSegment[] = [
        {
            p0: { x: 200, y: 630 },
            p1: { x: 240, y: 740 },
            p2: { x: 640, y: 760 },
            p3: { x: 820, y: CANVAS_HEIGHT + 110 },
            duration: 70,
            easing: 'easeIn'
        }
    ];

    const enter = side === 1 ? baseEnter : mirrorSegmentsX(baseEnter);
    const exit = side === 1 ? baseExit : mirrorSegmentsX(baseExit);

    const squad: Alien[] = [];
    for (let i = 0; i < count; i++) {
        const type = pickType(opts.pool, opts.unitType, i, AlienType.SCOUT);
        const pathState = createPathState({
            patternId: 'COBRA_S_CURVE',
            delay: baseDelay + i * stagger,
            enterSegments: enter,
            exitSegments: exit,
            fireMode: i % 2 === 0 ? 'AIMED' : 'DEFAULT',
            speedScale
        });
        squad.push(createPathAlien(type, pathState, squadId, level, wave, {
            fireCooldown: 40 + i * 10
        }));
    }
    return squad;
};

// (2) DOUBLE HÉLICE (DNA Cross): 2 trains symétriques s'entrecroisant 2 fois puis sortie bas
export const spawnDoubleHelix = (level: number, opts: TrainPatternOptions = {}): Alien[] => {
    const perStrand = Math.max(3, Math.floor((opts.count ?? 8) / 2));
    const baseDelay = opts.baseDelay ?? 0;
    const stagger = opts.stagger ?? 18;
    const wave = opts.wave ?? 1;
    const squadId = `helix-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const speedScale = speedScaleFor(level);

    const leftEnter: CubicBezierSegment[] = [
        {
            p0: { x: 220, y: -70 },
            p1: { x: 180, y: 120 },
            p2: { x: 780, y: 170 },
            p3: { x: 760, y: 310 },
            duration: 85
        },
        {
            p0: { x: 760, y: 310 },
            p1: { x: 740, y: 450 },
            p2: { x: 220, y: 470 },
            p3: { x: 240, y: 610 },
            duration: 85
        }
    ];
    const leftExit: CubicBezierSegment[] = [
        {
            p0: { x: 240, y: 610 },
            p1: { x: 260, y: 720 },
            p2: { x: 560, y: 770 },
            p3: { x: 720, y: CANVAS_HEIGHT + 110 },
            duration: 60,
            easing: 'easeIn'
        }
    ];
    const rightEnter = mirrorSegmentsX(leftEnter);
    const rightExit = mirrorSegmentsX(leftExit);

    const squad: Alien[] = [];
    for (let i = 0; i < perStrand; i++) {
        const type = pickType(opts.pool, opts.unitType, i, AlienType.FIGHTER);
        const delay = baseDelay + i * stagger;

        squad.push(createPathAlien(
            type,
            createPathState({
                patternId: 'DOUBLE_HELIX',
                delay,
                enterSegments: leftEnter,
                exitSegments: leftExit,
                fireMode: i % 2 === 0 ? 'CROSS' : 'DEFAULT',
                speedScale
            }),
            squadId,
            level,
            wave,
            { fireCooldown: 45 + i * 12 }
        ));

        squad.push(createPathAlien(
            type,
            createPathState({
                patternId: 'DOUBLE_HELIX',
                delay: delay + 4,
                enterSegments: rightEnter,
                exitSegments: rightExit,
                fireMode: i % 2 === 1 ? 'CROSS' : 'DEFAULT',
                speedScale
            }),
            squadId,
            level,
            wave,
            { fireCooldown: 55 + i * 12 }
        ));
    }
    return squad;
};

// (3) DEMI-TOUR EN U (U-Turn Dive): Plongée verticale, virage serré en U à mi-bas, remontée sortie haut
export const spawnUTurnDive = (level: number, opts: TrainPatternOptions = {}): Alien[] => {
    const count = opts.count ?? 5;
    const side = opts.side ?? 1;
    const baseDelay = opts.baseDelay ?? 0;
    const stagger = opts.stagger ?? 16;
    const wave = opts.wave ?? 1;
    const squadId = `uturn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const speedScale = speedScaleFor(level);

    const baseEnter: CubicBezierSegment[] = [
        {
            p0: { x: 210, y: -70 },
            p1: { x: 210, y: 180 },
            p2: { x: 200, y: 420 },
            p3: { x: 260, y: 540 },
            duration: 85,
            easing: 'easeOut'
        },
        {
            p0: { x: 260, y: 540 },
            p1: { x: 320, y: 635 },
            p2: { x: 520, y: 635 },
            p3: { x: 580, y: 520 },
            duration: 60,
            easing: 'linear'
        }
    ];
    const baseExit: CubicBezierSegment[] = [
        {
            p0: { x: 580, y: 520 },
            p1: { x: 640, y: 380 },
            p2: { x: 670, y: 140 },
            p3: { x: 690, y: -110 },
            duration: 85,
            easing: 'easeIn'
        }
    ];

    const enter = side === 1 ? baseEnter : mirrorSegmentsX(baseEnter);
    const exit = side === 1 ? baseExit : mirrorSegmentsX(baseExit);

    const squad: Alien[] = [];
    for (let i = 0; i < count; i++) {
        const type = pickType(opts.pool, opts.unitType, i, AlienType.FIGHTER);
        squad.push(createPathAlien(
            type,
            createPathState({
                patternId: 'U_TURN_DIVE',
                delay: baseDelay + i * stagger,
                enterSegments: enter,
                exitSegments: exit,
                fireMode: 'AIMED',
                speedScale
            }),
            squadId,
            level,
            wave,
            { fireCooldown: 60 + i * 10 }
        ));
    }
    return squad;
};

// (4) BOUCLE IMMELMANN (Looping 360°): Entrée diagonale, boucle complète 360° au centre, sortie accélérée
export const spawnImmelmannLoop = (level: number, opts: TrainPatternOptions = {}): Alien[] => {
    const count = opts.count ?? 5;
    const side = opts.side ?? 1;
    const baseDelay = opts.baseDelay ?? 0;
    const stagger = opts.stagger ?? 17;
    const wave = opts.wave ?? 1;
    const squadId = `loop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const speedScale = speedScaleFor(level);

    // Loop center around (500, 310), radius ~125px
    const cx = 500;
    const cy = 310;
    const r = 125;
    const k = r * 0.5523; // exact cubic approximation of a 90° circular arc

    const baseEnter: CubicBezierSegment[] = [
        // Entry from top-left into bottom of loop
        makeQuadSegment({ x: 160, y: -70 }, { x: 250, y: cy + r }, { x: cx, y: cy + r }, 68, 'linear'),
        // Bottom -> Right
        { p0: { x: cx, y: cy + r }, p1: { x: cx + k, y: cy + r }, p2: { x: cx + r, y: cy + k }, p3: { x: cx + r, y: cy }, duration: 28 },
        // Right -> Top
        { p0: { x: cx + r, y: cy }, p1: { x: cx + r, y: cy - k }, p2: { x: cx + k, y: cy - r }, p3: { x: cx, y: cy - r }, duration: 28 },
        // Top -> Left
        { p0: { x: cx, y: cy - r }, p1: { x: cx - k, y: cy - r }, p2: { x: cx - r, y: cy - k }, p3: { x: cx - r, y: cy }, duration: 28 },
        // Left -> Bottom
        { p0: { x: cx - r, y: cy }, p1: { x: cx - r, y: cy + k }, p2: { x: cx - k, y: cy + r }, p3: { x: cx, y: cy + r }, duration: 28 }
    ];
    const baseExit: CubicBezierSegment[] = [
        {
            p0: { x: cx, y: cy + r },
            p1: { x: cx + 190, y: cy + r },
            p2: { x: CANVAS_WIDTH - 120, y: CANVAS_HEIGHT - 120 },
            p3: { x: CANVAS_WIDTH + 110, y: CANVAS_HEIGHT + 40 },
            duration: 72,
            easing: 'easeIn'
        }
    ];

    const enter = side === 1 ? baseEnter : mirrorSegmentsX(baseEnter);
    const exit = side === 1 ? baseExit : mirrorSegmentsX(baseExit);

    const squad: Alien[] = [];
    for (let i = 0; i < count; i++) {
        const type = pickType(opts.pool, opts.unitType, i, AlienType.FIGHTER);
        squad.push(createPathAlien(
            type,
            createPathState({
                patternId: 'IMMELMANN_LOOP',
                delay: baseDelay + i * stagger,
                enterSegments: enter,
                exitSegments: exit,
                fireMode: i % 2 === 0 ? 'FAN_3' : 'AIMED',
                speedScale
            }),
            squadId,
            level,
            wave,
            { fireCooldown: 55 + i * 12 }
        ));
    }
    return squad;
};

// (5) CISEAUX LATÉRAUX (Side Scissor): 2 trains latéraux croisant en X vers le centre-bas puis sortie bord opposé
export const spawnSideScissor = (level: number, opts: TrainPatternOptions = {}): Alien[] => {
    const perSide = Math.max(2, Math.floor((opts.count ?? 6) / 2));
    const baseDelay = opts.baseDelay ?? 0;
    const stagger = opts.stagger ?? 17;
    const wave = opts.wave ?? 1;
    const squadId = `scissor-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const speedScale = speedScaleFor(level);

    const leftEnter: CubicBezierSegment[] = [
        {
            p0: { x: -80, y: 170 },
            p1: { x: 240, y: 170 },
            p2: { x: 420, y: 360 },
            p3: { x: 560, y: 460 },
            duration: 110
        }
    ];
    const leftExit: CubicBezierSegment[] = [
        {
            p0: { x: 560, y: 460 },
            p1: { x: 700, y: 550 },
            p2: { x: 880, y: 530 },
            p3: { x: CANVAS_WIDTH + 110, y: 460 },
            duration: 95,
            easing: 'easeIn'
        }
    ];
    const rightEnter = mirrorSegmentsX(leftEnter);
    const rightExit = mirrorSegmentsX(leftExit);

    const squad: Alien[] = [];
    for (let i = 0; i < perSide; i++) {
        const type = pickType(opts.pool, opts.unitType, i, AlienType.SCOUT);
        const delay = baseDelay + i * stagger;

        squad.push(createPathAlien(
            type,
            createPathState({
                patternId: 'SIDE_SCISSOR',
                delay,
                enterSegments: leftEnter,
                exitSegments: leftExit,
                fireMode: 'AIMED',
                speedScale
            }),
            squadId,
            level,
            wave,
            { fireCooldown: 45 + i * 10 }
        ));

        squad.push(createPathAlien(
            type,
            createPathState({
                patternId: 'SIDE_SCISSOR',
                delay: delay + 6,
                enterSegments: rightEnter,
                exitSegments: rightExit,
                fireMode: 'AIMED',
                speedScale
            }),
            squadId,
            level,
            wave,
            { fireCooldown: 50 + i * 10 }
        ));
    }
    return squad;
};

// (6) BALAYAGE RASANT (Low Sweep): Plongée flanc, balayage horizontal rasant le tiers bas, remontée sortie flanc opposé
export const spawnLowSweep = (level: number, opts: TrainPatternOptions = {}): Alien[] => {
    const count = opts.count ?? 6;
    const side = opts.side ?? 1;
    const baseDelay = opts.baseDelay ?? 0;
    const stagger = opts.stagger ?? 15;
    const wave = opts.wave ?? 1;
    const squadId = `lowsweep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const speedScale = speedScaleFor(level);

    const baseEnter: CubicBezierSegment[] = [
        {
            p0: { x: 110, y: -70 },
            p1: { x: 90, y: 310 },
            p2: { x: 200, y: 620 },
            p3: { x: 500, y: 630 },
            duration: 110,
            easing: 'linear'
        }
    ];
    const baseExit: CubicBezierSegment[] = [
        {
            p0: { x: 500, y: 630 },
            p1: { x: 800, y: 630 },
            p2: { x: 920, y: 380 },
            p3: { x: CANVAS_WIDTH + 110, y: 140 },
            duration: 105,
            easing: 'easeIn'
        }
    ];

    const enter = side === 1 ? baseEnter : mirrorSegmentsX(baseEnter);
    const exit = side === 1 ? baseExit : mirrorSegmentsX(baseExit);

    const squad: Alien[] = [];
    for (let i = 0; i < count; i++) {
        const type = pickType(opts.pool, opts.unitType, i, AlienType.SCOUT);
        squad.push(createPathAlien(
            type,
            createPathState({
                patternId: 'LOW_SWEEP',
                delay: baseDelay + i * stagger,
                enterSegments: enter,
                exitSegments: exit,
                fireMode: i % 2 === 0 ? 'AIMED' : 'DEFAULT',
                speedScale
            }),
            squadId,
            level,
            wave,
            { fireCooldown: 40 + i * 9 }
        ));
    }
    return squad;
};
