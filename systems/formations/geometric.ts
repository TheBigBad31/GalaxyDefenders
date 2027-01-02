import { Alien, AlienType } from '../../types';
import { CANVAS_HEIGHT, CANVAS_WIDTH, getEnemySpeedMultiplier } from '../../constants';
import {
    CubicBezierSegment,
    createPathState,
    makeLineSegment,
    makeQuadSegment,
    mirrorSegmentsX
} from '../paths';
import { createPathAlien } from './utils';

export interface GeometricPatternOptions {
    leaderType?: AlienType;
    unitType?: AlienType;
    frontType?: AlienType;
    backType?: AlienType;
    backTypes?: AlienType[];
    pool?: AlienType[];
    count?: number;
    frontCols?: number;
    backCols?: number;
    perSide?: number;
    side?: -1 | 1;
    centerX?: number;
    baseDelay?: number;
    wave?: number;
}

const speedScaleFor = (level: number): number =>
    Math.min(0.95, 0.62 + (getEnemySpeedMultiplier(level) - 1) * 0.4);

// (7) FLÈCHE RAIDEN + SPLIT (Delta Dive): V cohésif jusqu'à mi-écran puis split latéral des ailiers
export const spawnDeltaDive = (level: number, opts: GeometricPatternOptions = {}): Alien[] => {
    const wave = opts.wave ?? 1;
    const baseDelay = opts.baseDelay ?? 0;
    const centerX = opts.centerX ?? CANVAS_WIDTH * 0.5;
    const squadId = `delta-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const speedScale = speedScaleFor(level);

    const leaderType = opts.leaderType ?? (level >= 3 ? AlienType.ELITE : AlienType.ASSAULT);
    const wingType = opts.unitType ?? (level >= 2 ? AlienType.INTERCEPTOR : AlienType.FIGHTER);

    const splitY = 390;
    const squad: Alien[] = [];

    // Leader plunges straight through center with brief hold before exit
    const leaderEnter = [makeLineSegment({ x: centerX, y: -70 }, { x: centerX, y: splitY }, 105, 'easeOut')];
    const leaderExit = [makeLineSegment({ x: centerX, y: splitY }, { x: centerX, y: CANVAS_HEIGHT + 120 }, 100, 'easeIn')];
    squad.push(createPathAlien(
        leaderType,
        createPathState({
            patternId: 'DELTA_DIVE',
            delay: baseDelay,
            enterSegments: leaderEnter,
            action: {
                kind: 'HOLD',
                duration: 75,
                anchorX: centerX,
                anchorY: splitY,
                swayAmpX: 12,
                swayFreq: 0.04
            },
            exitSegments: leaderExit,
            dynamicExitStart: true,
            fireMode: 'FAN_3',
            speedScale
        }),
        squadId,
        level,
        wave,
        { fireCooldown: 55 }
    ));

    // 4 wingmen in V formation, holding briefly then splitting outward left/right at splitY
    for (let rank = 1; rank <= 2; rank++) {
        const dx = rank * 86;
        const dy = -rank * 68;
        for (const dir of [-1, 1] as const) {
            const sx = Math.max(48, Math.min(CANVAS_WIDTH - 48, centerX + dir * dx));
            const sy = -70 + dy;
            const midY = splitY + dy * 0.5;
            const exitX = dir < 0 ? -110 : CANVAS_WIDTH + 110;
            const exitY = midY + 220;

            const enter = [makeLineSegment({ x: sx, y: sy }, { x: sx, y: midY }, 105, 'easeOut')];
            const exit = [
                makeQuadSegment(
                    { x: sx, y: midY },
                    { x: sx + dir * 240, y: midY + 40 },
                    { x: exitX, y: exitY },
                    100,
                    'easeIn'
                )
            ];
            squad.push(createPathAlien(
                wingType,
                createPathState({
                    patternId: 'DELTA_DIVE',
                    delay: baseDelay,
                    enterSegments: enter,
                    action: {
                        kind: 'HOLD',
                        duration: 75,
                        anchorX: sx,
                        anchorY: midY,
                        swayAmpX: 12,
                        swayFreq: 0.04
                    },
                    exitSegments: exit,
                    dynamicExitStart: true,
                    fireMode: 'AIMED',
                    speedScale
                }),
                squadId,
                level,
                wave,
                { fireCooldown: 65 + rank * 15 }
            ));
        }
    }

    return squad;
};

// (8) MUR DE PHALANGE (Advancing Wall): 2 rangées coordonnées avançant sans jamais rebondir
export const spawnPhalanxWall = (level: number, opts: GeometricPatternOptions = {}): Alien[] => {
    const wave = opts.wave ?? 1;
    const baseDelay = opts.baseDelay ?? 0;
    const frontType = opts.frontType ?? (level >= 3 ? AlienType.ASSAULT : AlienType.FIGHTER);
    const backType = opts.backType ?? AlienType.SNIPER;
    const frontCols = opts.frontCols ?? 4;
    const backCols = opts.backCols ?? 2;
    const squadId = `phalanx-wall-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const speedScale = speedScaleFor(level);

    const gap = 98;
    const rowSpacing = 88;
    const maxCols = Math.max(frontCols, backCols);
    const totalW = (maxCols - 1) * gap;
    const centerX = opts.centerX ?? Math.max(totalW / 2 + 80, Math.min(CANVAS_WIDTH - totalW / 2 - 80, CANVAS_WIDTH * 0.5));
    const startY = -80;
    const exitY = CANVAS_HEIGHT + 120;
    const duration = 290;

    const squad: Alien[] = [];

    const frontStartX = centerX - ((frontCols - 1) * gap) / 2;
    for (let c = 0; c < frontCols; c++) {
        const x = frontStartX + c * gap;
        squad.push(createPathAlien(
            frontType,
            createPathState({
                patternId: 'PHALANX_WALL',
                delay: baseDelay,
                enterSegments: [makeLineSegment({ x, y: startY }, { x, y: 420 }, Math.round(duration * 0.55))],
                exitSegments: [makeLineSegment({ x, y: 420 }, { x, y: exitY }, Math.round(duration * 0.45))],
                fireMode: 'DEFAULT',
                speedScale
            }),
            squadId,
            level,
            wave,
            { fireCooldown: 60 + c * 14 }
        ));
    }

    const backStartX = centerX - ((backCols - 1) * gap) / 2;
    for (let c = 0; c < backCols; c++) {
        const x = backStartX + c * gap;
        const bType = opts.backTypes ? opts.backTypes[c % opts.backTypes.length] : backType;
        const sy = startY - rowSpacing;
        squad.push(createPathAlien(
            bType,
            createPathState({
                patternId: 'PHALANX_WALL',
                delay: baseDelay,
                enterSegments: [makeLineSegment({ x, y: sy }, { x, y: 420 - rowSpacing }, Math.round(duration * 0.55))],
                exitSegments: [makeLineSegment({ x, y: 420 - rowSpacing }, { x, y: exitY }, Math.round(duration * 0.5))],
                fireMode: 'DEFAULT',
                speedScale
            }),
            squadId,
            level,
            wave,
            { fireCooldown: 75 + c * 18 }
        ));
    }

    return squad;
};

// (9) ÉTAU CONVERGENT (Pincer Clamp): 2 escadrilles symétriques convergeant au centre puis sortie croisée
export const spawnPincerClamp = (level: number, opts: GeometricPatternOptions = {}): Alien[] => {
    const perSide = opts.perSide ?? 3;
    const baseDelay = opts.baseDelay ?? 0;
    const wave = opts.wave ?? 1;
    const pool = opts.pool && opts.pool.length > 0
        ? opts.pool
        : [level >= 2 ? AlienType.INTERCEPTOR : AlienType.FIGHTER];
    const squadId = `pincer-clamp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const speedScale = speedScaleFor(level);

    const leftEnter: CubicBezierSegment[] = [
        {
            p0: { x: 90, y: -70 },
            p1: { x: 90, y: 210 },
            p2: { x: 340, y: 310 },
            p3: { x: 465, y: 410 },
            duration: 105
        }
    ];
    const leftExit: CubicBezierSegment[] = [
        {
            p0: { x: 465, y: 410 },
            p1: { x: 600, y: 515 },
            p2: { x: 760, y: 650 },
            p3: { x: 920, y: CANVAS_HEIGHT + 110 },
            duration: 100,
            easing: 'easeIn'
        }
    ];
    const rightEnter = mirrorSegmentsX(leftEnter);
    const rightExit = mirrorSegmentsX(leftExit);

    const squad: Alien[] = [];
    for (let i = 0; i < perSide; i++) {
        const type = pool[i % pool.length];
        const delay = baseDelay + i * 18;

        squad.push(createPathAlien(
            type,
            createPathState({
                patternId: 'PINCER_CLAMP',
                delay,
                enterSegments: leftEnter,
                action: {
                    kind: 'HOLD',
                    duration: 50,
                    anchorX: 465,
                    anchorY: 410,
                    swayAmpX: 10,
                    swayFreq: 0.04
                },
                exitSegments: leftExit,
                dynamicExitStart: true,
                fireMode: 'AIMED',
                speedScale
            }),
            squadId,
            level,
            wave,
            { fireCooldown: 50 + i * 12 }
        ));

        squad.push(createPathAlien(
            type,
            createPathState({
                patternId: 'PINCER_CLAMP',
                delay: delay + 4,
                enterSegments: rightEnter,
                action: {
                    kind: 'HOLD',
                    duration: 50,
                    anchorX: CANVAS_WIDTH - 465,
                    anchorY: 410,
                    swayAmpX: 10,
                    swayFreq: 0.04
                },
                exitSegments: rightExit,
                dynamicExitStart: true,
                fireMode: 'AIMED',
                speedScale
            }),
            squadId,
            level,
            wave,
            { fireCooldown: 56 + i * 12 }
        ));
    }
    return squad;
};

// (10) ESCALIER DIAGONALE (Echelon Cascade): Formation échelonnée traversant en diagonale
export const spawnEchelonCascade = (level: number, opts: GeometricPatternOptions = {}): Alien[] => {
    const count = opts.count ?? 6;
    const side = opts.side ?? 1;
    const baseDelay = opts.baseDelay ?? 0;
    const wave = opts.wave ?? 1;
    const pool = opts.pool && opts.pool.length > 0 ? opts.pool : [opts.unitType ?? AlienType.FIGHTER];
    const squadId = `echelon-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const speedScale = speedScaleFor(level);

    const squad: Alien[] = [];
    for (let i = 0; i < count; i++) {
        const type = pool[i % pool.length];
        const startX = side === 1 ? 110 + i * 62 : CANVAS_WIDTH - 110 - i * 62;
        const midX = side === 1 ? startX + 260 : startX - 260;
        const endX = side === 1 ? startX + 520 : startX - 520;

        const enter = [makeLineSegment({ x: startX, y: -70 }, { x: midX, y: 400 }, 105)];
        const exit = [makeLineSegment({ x: midX, y: 400 }, { x: endX, y: CANVAS_HEIGHT + 110 }, 105, 'easeIn')];

        squad.push(createPathAlien(
            type,
            createPathState({
                patternId: 'ECHELON_CASCADE',
                delay: baseDelay + i * 16,
                enterSegments: enter,
                exitSegments: exit,
                fireMode: i % 2 === 0 ? 'CROSS' : 'DEFAULT',
                speedScale
            }),
            squadId,
            level,
            wave,
            { fireCooldown: 45 + i * 10 }
        ));
    }
    return squad;
};

// (11) LOSANGE ESCORTÉ (Diamond Escort): 1 Leader + 4 ailiers en losange ; si leader détruit -> rupture/dispersion
export const spawnDiamondEscort = (level: number, opts: GeometricPatternOptions = {}): Alien[] => {
    const wave = opts.wave ?? 1;
    const baseDelay = opts.baseDelay ?? 0;
    const centerX = opts.centerX ?? CANVAS_WIDTH * 0.5;
    const holdY = 230;
    const holdDuration = 320; // ~5.3s bounded ACTION
    const squadId = `diamond-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const speedScale = speedScaleFor(level);

    const leaderType = opts.leaderType ?? (level >= 2 ? AlienType.ELITE : AlienType.ASSAULT);
    const wingType = opts.unitType ?? AlienType.FIGHTER;

    const leader = createPathAlien(
        leaderType,
        createPathState({
            patternId: 'DIAMOND_ESCORT',
            delay: baseDelay,
            enterSegments: [makeLineSegment({ x: centerX, y: -90 }, { x: centerX, y: holdY }, 80, 'easeOut')],
            action: {
                kind: 'HOLD',
                duration: holdDuration,
                anchorX: centerX,
                anchorY: holdY,
                swayAmpX: 45,
                swayFreq: 0.035
            },
            exitSegments: [makeLineSegment({ x: centerX, y: holdY }, { x: centerX, y: -130 }, 75, 'easeIn')],
            dynamicExitStart: true,
            escortRole: 'LEADER',
            fireMode: 'FAN_3',
            isAnchor: true,
            speedScale
        }),
        squadId,
        level,
        wave,
        { fireCooldown: 55 }
    );

    const squad: Alien[] = [leader];

    // 4 diamond vertices relative to leader: front, left, right, back
    const offsets: Array<{ dx: number; dy: number; exitDx: number; exitDy: number }> = [
        { dx: 0, dy: 86, exitDx: 0, exitDy: CANVAS_HEIGHT + 120 },
        { dx: -96, dy: 0, exitDx: -260, exitDy: CANVAS_HEIGHT + 90 },
        { dx: 96, dy: 0, exitDx: 260, exitDy: CANVAS_HEIGHT + 90 },
        { dx: 0, dy: -86, exitDx: 180, exitDy: -150 }
    ];

    for (let i = 0; i < offsets.length; i++) {
        const o = offsets[i];
        const anchorX = centerX + o.dx;
        const anchorY = holdY + o.dy;
        const exitTargetX = o.exitDx === 0 ? anchorX : (o.exitDx < 0 ? -110 : CANVAS_WIDTH + 110);
        const exitTargetY = o.exitDy;

        squad.push(createPathAlien(
            wingType,
            createPathState({
                patternId: 'DIAMOND_ESCORT',
                delay: baseDelay,
                enterSegments: [makeLineSegment({ x: anchorX, y: -90 + o.dy }, { x: anchorX, y: anchorY }, 80, 'easeOut')],
                action: {
                    kind: 'HOLD',
                    duration: holdDuration,
                    anchorX,
                    anchorY,
                    swayAmpX: 45,
                    swayFreq: 0.035
                },
                exitSegments: [
                    makeQuadSegment(
                        { x: anchorX, y: anchorY },
                        { x: anchorX + (o.dx || 80) * 1.4, y: anchorY + 110 },
                        { x: exitTargetX, y: exitTargetY },
                        75,
                        'easeIn'
                    )
                ],
                dynamicExitStart: true,
                escortRole: 'WING',
                leaderId: leader.id,
                breakawayOnLeaderDeath: true,
                fireMode: 'AIMED',
                speedScale
            }),
            squadId,
            level,
            wave,
            { fireCooldown: 65 + i * 14 }
        ));
    }

    return squad;
};

// (12) VAGUE EN PEIGNE (Alternating Streams): 3 couloirs alternés à départs décalés
export const spawnAlternatingStreams = (level: number, opts: GeometricPatternOptions = {}): Alien[] => {
    const count = opts.count ?? 9;
    const baseDelay = opts.baseDelay ?? 0;
    const wave = opts.wave ?? 1;
    const pool = opts.pool && opts.pool.length > 0 ? opts.pool : [opts.unitType ?? AlienType.SCOUT];
    const squadId = `comb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const speedScale = speedScaleFor(level);

    const lanes = [200, 500, 800];
    const squad: Alien[] = [];

    for (let i = 0; i < count; i++) {
        const laneIdx = i % lanes.length;
        const laneX = lanes[laneIdx];
        const sway = laneIdx === 1 ? (i % 2 === 0 ? 70 : -70) : (laneIdx === 0 ? 60 : -60);
        const type = pool[i % pool.length];

        const enter: CubicBezierSegment[] = [
            {
                p0: { x: laneX, y: -70 },
                p1: { x: laneX + sway, y: 180 },
                p2: { x: laneX - sway, y: 360 },
                p3: { x: laneX, y: 480 },
                duration: 115
            }
        ];
        const exit: CubicBezierSegment[] = [
            makeLineSegment({ x: laneX, y: 480 }, { x: laneX, y: CANVAS_HEIGHT + 110 }, 90, 'easeIn')
        ];

        squad.push(createPathAlien(
            type,
            createPathState({
                patternId: 'ALTERNATING_STREAMS',
                delay: baseDelay + i * 15,
                enterSegments: enter,
                exitSegments: exit,
                fireMode: i % 3 === 1 ? 'AIMED' : 'DEFAULT',
                speedScale
            }),
            squadId,
            level,
            wave,
            { fireCooldown: 45 + (i % 3) * 16 }
        ));
    }

    return squad;
};
