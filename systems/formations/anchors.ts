import { Alien, AlienType } from '../../types';
import { CANVAS_WIDTH, getEnemySpeedMultiplier } from '../../constants';
import {
    createPathState,
    makeLineSegment,
    makeQuadSegment
} from '../paths';
import { createPathAlien } from './utils';

export interface AnchorPatternOptions {
    heavyType?: AlienType;
    flankType?: AlienType;
    guards?: AlienType[];
    count?: number;
    side?: -1 | 1;
    holdDuration?: number;
    baseDelay?: number;
    wave?: number;
}

const speedScaleFor = (level: number): number =>
    Math.min(1.25, 0.95 + (getEnemySpeedMultiplier(level) - 1) * 0.45);

const defaultAnchorHeavy = (level: number): AlienType => {
    if (level <= 1) return AlienType.ELITE;
    if (level === 2) return AlienType.MOTHERSHIP;
    if (level === 3) return AlienType.ARTILLERY;
    return AlienType.MINI_DREADNOUGHT;
};

// (13) ANCRE CENTRALE: Unité lourde descendant au centre-haut, hold borné 3-4s (210f), puis sortie propre
export const spawnCentralAnchor = (level: number, opts: AnchorPatternOptions = {}): Alien[] => {
    const wave = opts.wave ?? 1;
    const baseDelay = opts.baseDelay ?? 0;
    const holdDuration = opts.holdDuration ?? 210; // 3.5s at 60fps
    const heavyType = opts.heavyType ?? defaultAnchorHeavy(level);
    const squadId = `anchor-central-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const speedScale = speedScaleFor(level);

    const anchorX = CANVAS_WIDTH * 0.5;
    const anchorY = 125;

    const heavy = createPathAlien(
        heavyType,
        createPathState({
            patternId: 'CENTRAL_ANCHOR',
            delay: baseDelay,
            enterSegments: [makeLineSegment({ x: anchorX, y: -110 }, { x: anchorX, y: anchorY }, 75, 'easeOut')],
            action: {
                kind: 'HOLD',
                duration: holdDuration,
                anchorX,
                anchorY,
                swayAmpX: 70,
                swayAmpY: 8,
                swayFreq: 0.028
            },
            exitSegments: [makeLineSegment({ x: anchorX, y: anchorY }, { x: anchorX, y: -160 }, 75, 'easeIn')],
            dynamicExitStart: true,
            isAnchor: true,
            speedScale
        }),
        squadId,
        level,
        wave,
        {
            spawnTimer: 110,
            burstRemaining: 0,
            burstTimer: 50,
            gatlingTimer: 90,
            isGatlingFiring: false,
            spiralAngle: 0
        }
    );

    const squad: Alien[] = [heavy];

    // Optional escort guards synchronized with the anchor
    const guards = opts.guards ?? [];
    for (let i = 0; i < guards.length; i++) {
        const dir = i % 2 === 0 ? -1 : 1;
        const gx = Math.max(90, Math.min(CANVAS_WIDTH - 90, anchorX + dir * (135 + Math.floor(i / 2) * 78)));
        const gy = anchorY + 46;
        squad.push(createPathAlien(
            guards[i],
            createPathState({
                patternId: 'CENTRAL_ANCHOR',
                delay: baseDelay + 8,
                enterSegments: [makeLineSegment({ x: gx, y: -90 }, { x: gx, y: gy }, 75, 'easeOut')],
                action: {
                    kind: 'HOLD',
                    duration: holdDuration,
                    anchorX: gx,
                    anchorY: gy,
                    swayAmpX: 35,
                    swayFreq: 0.032
                },
                exitSegments: [makeLineSegment({ x: gx, y: gy }, { x: dir < 0 ? -120 : CANVAS_WIDTH + 120, y: gy - 60 }, 70, 'easeIn')],
                dynamicExitStart: true,
                isAnchor: true,
                speedScale
            }),
            squadId,
            level,
            wave,
            { fireCooldown: 55 + i * 18 }
        ));
    }

    return squad;
};

// (14) DOUBLE TOURELLE FLANQUANTE: 2 unités symétriques gauche/droite, hold borné 3.5s, sortie latérale
export const spawnFlankTurrets = (level: number, opts: AnchorPatternOptions = {}): Alien[] => {
    const wave = opts.wave ?? 1;
    const baseDelay = opts.baseDelay ?? 0;
    const holdDuration = opts.holdDuration ?? 215; // ~3.6s
    const flankType = opts.flankType ?? (level >= 3 ? AlienType.BEAM_CORVETTE : level >= 2 ? AlienType.GUNNER : AlienType.ASSAULT);
    const squadId = `flank-turrets-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const speedScale = speedScaleFor(level);

    const positions = [
        { enterX: -90, anchorX: 170, exitX: -130 },
        { enterX: CANVAS_WIDTH + 90, anchorX: CANVAS_WIDTH - 170, exitX: CANVAS_WIDTH + 130 }
    ];
    const anchorY = 155;

    return positions.map((p, idx) =>
        createPathAlien(
            flankType,
            createPathState({
                patternId: 'FLANK_TURRETS',
                delay: baseDelay + idx * 10,
                enterSegments: [
                    makeQuadSegment(
                        { x: p.enterX, y: 70 },
                        { x: p.anchorX, y: 80 },
                        { x: p.anchorX, y: anchorY },
                        65,
                        'easeOut'
                    )
                ],
                action: {
                    kind: 'HOLD',
                    duration: holdDuration,
                    anchorX: p.anchorX,
                    anchorY,
                    swayAmpY: 22,
                    swayFreq: 0.03
                },
                exitSegments: [
                    makeLineSegment({ x: p.anchorX, y: anchorY }, { x: p.exitX, y: anchorY - 40 }, 65, 'easeIn')
                ],
                dynamicExitStart: true,
                fireMode: flankType === AlienType.ASSAULT ? 'CROSS' : 'DEFAULT',
                isAnchor: true,
                speedScale
            }),
            squadId,
            level,
            wave,
            { fireCooldown: 50 + idx * 20 }
        )
    );
};

// (15) PASSAGE DE CROISEUR: Traversée bord à bord lente sans aucun rebond
export const spawnCruiserPass = (level: number, opts: AnchorPatternOptions = {}): Alien[] => {
    const wave = opts.wave ?? 1;
    const baseDelay = opts.baseDelay ?? 0;
    const side = opts.side ?? 1; // 1 = left -> right, -1 = right -> left
    const heavyType = opts.heavyType ?? (level >= 4 ? AlienType.MINI_DREADNOUGHT : level >= 3 ? AlienType.ARTILLERY : level >= 2 ? AlienType.MOTHERSHIP : AlienType.ELITE);
    const squadId = `cruiser-pass-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const speedScale = speedScaleFor(level);

    const startX = side === 1 ? -130 : CANVAS_WIDTH + 130;
    const midX = CANVAS_WIDTH * 0.5;
    const endX = side === 1 ? CANVAS_WIDTH + 150 : -150;
    const cruiseY = 140;

    const cruiser = createPathAlien(
        heavyType,
        createPathState({
            patternId: 'CRUISER_PASS',
            delay: baseDelay,
            enterSegments: [makeLineSegment({ x: startX, y: cruiseY }, { x: midX, y: cruiseY + 25 }, 160)],
            exitSegments: [makeLineSegment({ x: midX, y: cruiseY + 25 }, { x: endX, y: cruiseY }, 160)],
            isAnchor: true,
            speedScale
        }),
        squadId,
        level,
        wave,
        {
            spawnTimer: 120,
            burstRemaining: 0,
            burstTimer: 40,
            gatlingTimer: 85,
            isGatlingFiring: false,
            spiralAngle: 0
        }
    );

    return [cruiser];
};

// (16) BATTERIE DE SNIPERS: Ligne haute, verrouillage/tir, puis repli propre par le haut
export const spawnSniperBattery = (level: number, opts: AnchorPatternOptions = {}): Alien[] => {
    const wave = opts.wave ?? 1;
    const baseDelay = opts.baseDelay ?? 0;
    const count = opts.count ?? (level >= 3 ? 3 : 2);
    const holdDuration = opts.holdDuration ?? 210; // Enough for 1 full Aim (110f) + Lock (40f) + shot + brief cooldown
    const squadId = `sniper-battery-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const speedScale = speedScaleFor(level);

    const spacing = Math.min(260, (CANVAS_WIDTH - 260) / Math.max(1, count - 1));
    const startX = CANVAS_WIDTH * 0.5 - ((count - 1) * spacing) * 0.5;
    const holdY = 92;
    const telegraphDur = 36;

    const squad: Alien[] = [];
    for (let i = 0; i < count; i++) {
        const x = count === 1 ? CANVAS_WIDTH * 0.5 : startX + i * spacing;
        const delay = baseDelay + telegraphDur + i * 10;
        squad.push(createPathAlien(
            AlienType.SNIPER,
            createPathState({
                patternId: 'SNIPER_BATTERY',
                delay,
                enterSegments: [makeLineSegment({ x, y: -80 }, { x, y: holdY }, 45, 'easeOut')],
                action: {
                    kind: 'SNIPER_HOLD',
                    duration: holdDuration,
                    anchorX: x,
                    anchorY: holdY,
                    swayAmpX: 12,
                    swayFreq: 0.02
                },
                exitSegments: [makeLineSegment({ x, y: holdY }, { x, y: -130 }, 50, 'easeIn')],
                dynamicExitStart: true,
                isAnchor: true,
                speedScale
            }),
            squadId,
            level,
            wave,
            {
                sniperPhase: 'AIMING',
                sniperTimer: 95 + i * 14
            },
            {
                edge: 'top',
                x,
                y: 12,
                color: '#ef4444',
                timer: delay <= telegraphDur ? delay : 0,
                maxTimer: telegraphDur,
                label: 'SNIPER'
            }
        ));
    }

    return squad;
};
