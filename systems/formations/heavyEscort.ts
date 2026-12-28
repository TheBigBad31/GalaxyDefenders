
import { Alien, AlienType, MovementType } from '../../types';
import { CANVAS_WIDTH } from '../../constants';
import { createAlien } from './utils';

export interface HeavyEscortOptions {
    forcedHeavyType?: AlienType;
    guards?: AlienType[];
    wave?: number;
}

// 2. HEAVY ESCORT: A tanky mini-boss or elite unit protected by escort guards
export const spawnHeavyEscort = (level: number, squadIndex: number, opts: HeavyEscortOptions = {}): Alien[] => {
    const squad: Alien[] = [];
    const squadId = `escort-${Date.now()}-${squadIndex}`;
    const startY = -200 - (squadIndex * 200);
    const centerX = Math.random() * (CANVAS_WIDTH - 300) + 150;
    const wave = opts.wave ?? 1;

    // Post-boss unlock progression:
    // L1: ELITE only | L2: MOTHERSHIP | L3: ARTILLERY / MOTHERSHIP | L4+: MINI_DREADNOUGHT / ARTILLERY / MOTHERSHIP
    let heavyType: AlienType;
    if (opts.forcedHeavyType) {
        heavyType = opts.forcedHeavyType;
    } else if (level <= 1) {
        heavyType = AlienType.ELITE;
    } else if (level === 2) {
        heavyType = AlienType.MOTHERSHIP;
    } else if (level === 3) {
        heavyType = Math.random() < 0.6 ? AlienType.ARTILLERY : AlienType.MOTHERSHIP;
    } else {
        const roll = Math.random();
        if (roll < 0.45) heavyType = AlienType.MINI_DREADNOUGHT;
        else if (roll < 0.75) heavyType = AlienType.ARTILLERY;
        else heavyType = AlienType.MOTHERSHIP;
    }

    const heavy = createAlien(heavyType, centerX, startY, squadId, level, {
        movementType: heavyType === AlienType.GUNNER ? MovementType.TRACKING : MovementType.HOVER,
        spawnTimer: 120,
        burstRemaining: 0,
        burstTimer: 60,
        gatlingTimer: 120,
        isGatlingFiring: false,
        spiralAngle: 0
    }, wave);
    heavy.pos.x = centerX - heavy.width / 2;
    heavy.startX = centerX;
    squad.push(heavy);

    const guardList: AlienType[] = opts.guards ?? (
        level <= 1
            ? [AlienType.REFLECTOR, AlienType.REFLECTOR]
            : level === 2
                ? [AlienType.FIGHTER, AlienType.FIGHTER]
                : [AlienType.REFLECTOR, AlienType.REFLECTOR]
    );

    for (let i = 0; i < guardList.length; i++) {
        const xDir = i % 2 === 0 ? -1 : 1;
        const xOffset = (heavy.width / 2 + 44 + Math.floor(i / 2) * 44) * xDir;
        const yOffset = 20;
        const gType = guardList[i];

        squad.push(createAlien(gType, centerX + xOffset, startY + yOffset, squadId, level, {
            movementType: MovementType.SINE,
            startX: centerX + xOffset,
            timeOffset: i * 20
        }, wave));
    }

    return squad;
};
