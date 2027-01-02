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

export interface SpecialPatternOptions {
    unitType?: AlienType;
    pool?: AlienType[];
    count?: number;
    side?: -1 | 1;
    baseDelay?: number;
    wave?: number;
}

const speedScaleFor = (level: number): number =>
    Math.min(0.98, 0.64 + (getEnemySpeedMultiplier(level) - 1) * 0.42);

// (17) PLUIE DE PIQUÉS (Kamikaze Rush): Vagues échelonnées plongeant en piqué rapide jusqu'à sortie bas
export const spawnKamikazeRush = (level: number, opts: SpecialPatternOptions = {}): Alien[] => {
    const wave = opts.wave ?? 1;
    const baseDelay = opts.baseDelay ?? 0;
    const count = opts.count ?? 7;
    const pool = opts.pool && opts.pool.length > 0
        ? opts.pool
        : level <= 1
            ? [AlienType.SCOUT]
            : [AlienType.KAMIKAZE, AlienType.SCOUT];
    const squadId = `kamikaze-rush-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const speedScale = speedScaleFor(level);

    const squad: Alien[] = [];
    for (let i = 0; i < count; i++) {
        const type = pool[i % pool.length];
        // Deterministic spread across lanes so dives pressure the whole arena cleanly
        const laneFrac = (i + 0.5) / count;
        const startX = 90 + laneFrac * (CANVAS_WIDTH - 180);
        const drift = (i % 2 === 0 ? 1 : -1) * 140;
        const targetX = Math.max(80, Math.min(CANVAS_WIDTH - 80, startX + drift));

        const enter: CubicBezierSegment[] = [
            makeQuadSegment(
                { x: startX, y: -70 },
                { x: startX + drift * 0.35, y: 260 },
                { x: targetX, y: 460 },
                90,
                'easeIn'
            )
        ];
        const exit: CubicBezierSegment[] = [
            makeLineSegment({ x: targetX, y: 460 }, { x: targetX + drift * 0.4, y: CANVAS_HEIGHT + 120 }, 75, 'easeIn')
        ];

        squad.push(createPathAlien(
            type,
            createPathState({
                patternId: 'KAMIKAZE_RUSH',
                delay: baseDelay + i * 15,
                enterSegments: enter,
                exitSegments: exit,
                fireMode: type === AlienType.KAMIKAZE ? 'NONE' : 'AIMED',
                speedScale
            }),
            squadId,
            level,
            wave,
            {
                hp: type === AlienType.KAMIKAZE ? 1 : undefined,
                maxHp: type === AlienType.KAMIKAZE ? 1 : undefined,
                fireCooldown: 45 + i * 8
            }
        ));
    }

    return squad;
};

// (18) RIDEAU DE MINES: Diagonales inversées en X dans la moitié supérieure déposant mines / orbes
export const spawnMineCurtain = (level: number, opts: SpecialPatternOptions = {}): Alien[] => {
    const wave = opts.wave ?? 1;
    const baseDelay = opts.baseDelay ?? 0;
    const perDiag = Math.max(1, Math.floor((opts.count ?? 4) / 2));
    const unitType = opts.unitType ?? (level >= 3 ? AlienType.MINELAYER : level >= 2 ? AlienType.JELLYFISH : AlienType.ASSAULT);
    const squadId = `mine-curtain-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const speedScale = speedScaleFor(level);

    const diagLeftEnter: CubicBezierSegment[] = [
        makeLineSegment({ x: -80, y: 110 }, { x: CANVAS_WIDTH * 0.5, y: 270 }, 110)
    ];
    const diagLeftExit: CubicBezierSegment[] = [
        makeLineSegment({ x: CANVAS_WIDTH * 0.5, y: 270 }, { x: CANVAS_WIDTH + 120, y: 430 }, 110)
    ];
    const diagRightEnter = mirrorSegmentsX(diagLeftEnter);
    const diagRightExit = mirrorSegmentsX(diagLeftExit);

    const squad: Alien[] = [];
    for (let i = 0; i < perDiag; i++) {
        const delay = baseDelay + i * 28;
        squad.push(createPathAlien(
            unitType,
            createPathState({
                patternId: 'MINE_CURTAIN',
                delay,
                enterSegments: diagLeftEnter,
                exitSegments: diagLeftExit,
                fireMode: unitType === AlienType.ASSAULT ? 'CROSS' : 'DEFAULT',
                speedScale
            }),
            squadId,
            level,
            wave,
            { fireCooldown: 35 + i * 12 }
        ));
        squad.push(createPathAlien(
            unitType,
            createPathState({
                patternId: 'MINE_CURTAIN',
                delay: delay + 14,
                enterSegments: diagRightEnter,
                exitSegments: diagRightExit,
                fireMode: unitType === AlienType.ASSAULT ? 'CROSS' : 'DEFAULT',
                speedScale
            }),
            squadId,
            level,
            wave,
            { fireCooldown: 40 + i * 12 }
        ));
    }

    return squad;
};

// (19) FLEUR DANMAKU: Elite en orbite complète (1 tour 360°) puis dégagement propre hors écran
export const spawnDanmakuFlower = (level: number, opts: SpecialPatternOptions = {}): Alien[] => {
    const wave = opts.wave ?? 1;
    const baseDelay = opts.baseDelay ?? 0;
    const side = opts.side ?? 1;
    const unitType = opts.unitType ?? AlienType.ELITE;
    const squadId = `danmaku-flower-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const speedScale = speedScaleFor(level);

    const cx = CANVAS_WIDTH * 0.5;
    const cy = 240;
    const rx = 180;
    const ry = 105;
    const startAngle = -Math.PI * 0.5; // Top of ellipse: (cx, cy - ry)
    const entryPoint = { x: cx, y: cy - ry };

    const elite = createPathAlien(
        unitType,
        createPathState({
            patternId: 'DANMAKU_FLOWER',
            delay: baseDelay,
            enterSegments: [makeLineSegment({ x: cx, y: -100 }, entryPoint, 65, 'easeOut')],
            action: {
                kind: 'ORBIT',
                duration: 330, // 1 full graceful 360° orbit (~5.5s)
                centerX: cx,
                centerY: cy,
                radiusX: rx,
                radiusY: ry,
                startAngle,
                turns: 1,
                direction: side
            },
            exitSegments: [
                makeQuadSegment(
                    entryPoint,
                    { x: cx + side * 280, y: 120 },
                    { x: side === 1 ? CANVAS_WIDTH + 130 : -130, y: -60 },
                    70,
                    'easeIn'
                )
            ],
            dynamicExitStart: true,
            fireMode: 'FAN_5',
            speedScale
        }),
        squadId,
        level,
        wave,
        { fireCooldown: 48 }
    );

    return [elite];
};

// (20) EMBUSCADE ARRIÈRE (Secteurs 2+): Entrée bas-gauche / bas-droite avec métadonnée de télégraphe bord d'écran
export const spawnRearAmbush = (level: number, opts: SpecialPatternOptions = {}): Alien[] => {
    const wave = opts.wave ?? 1;
    const baseDelay = opts.baseDelay ?? 0;
    const perSide = Math.max(2, Math.floor((opts.count ?? 6) / 2));
    const unitType = opts.unitType ?? (level >= 2 ? AlienType.INTERCEPTOR : AlienType.FIGHTER);
    const squadId = `rear-ambush-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const speedScale = speedScaleFor(level);
    const telegraphDuration = 54; // 0.9s clear fair-play warning on bottom-left / bottom-right edges

    const leftEnter: CubicBezierSegment[] = [
        {
            p0: { x: -70, y: CANVAS_HEIGHT - 130 },
            p1: { x: 140, y: CANVAS_HEIGHT - 150 },
            p2: { x: 240, y: 420 },
            p3: { x: 380, y: 240 },
            duration: 115,
            easing: 'easeOut'
        }
    ];
    const leftExit: CubicBezierSegment[] = [
        {
            p0: { x: 380, y: 240 },
            p1: { x: 460, y: 130 },
            p2: { x: 520, y: 20 },
            p3: { x: 580, y: -120 },
            duration: 90,
            easing: 'easeIn'
        }
    ];
    const rightEnter = mirrorSegmentsX(leftEnter);
    const rightExit = mirrorSegmentsX(leftExit);

    const squad: Alien[] = [];
    for (let i = 0; i < perSide; i++) {
        const delay = baseDelay + telegraphDuration + i * 18;
        const rightDelay = delay + 6;

        squad.push(createPathAlien(
            unitType,
            createPathState({
                patternId: 'REAR_AMBUSH',
                delay,
                enterSegments: leftEnter,
                exitSegments: leftExit,
                fireMode: 'AIMED',
                speedScale
            }),
            squadId,
            level,
            wave,
            { fireCooldown: 55 + i * 12 },
            {
                edge: 'bottom-left',
                x: 16,
                y: CANVAS_HEIGHT - 130,
                color: '#f97316',
                timer: delay <= telegraphDuration ? delay : 0,
                maxTimer: telegraphDuration,
                label: 'AMBUSH'
            }
        ));

        squad.push(createPathAlien(
            unitType,
            createPathState({
                patternId: 'REAR_AMBUSH',
                delay: rightDelay,
                enterSegments: rightEnter,
                exitSegments: rightExit,
                fireMode: 'AIMED',
                speedScale
            }),
            squadId,
            level,
            wave,
            { fireCooldown: 60 + i * 12 },
            {
                edge: 'bottom-right',
                x: CANVAS_WIDTH - 16,
                y: CANVAS_HEIGHT - 130,
                color: '#f97316',
                timer: rightDelay <= telegraphDuration ? rightDelay : 0,
                maxTimer: telegraphDuration,
                label: 'AMBUSH'
            }
        ));
    }

    return squad;
};
