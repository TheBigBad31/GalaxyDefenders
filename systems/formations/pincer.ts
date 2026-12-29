import { Alien, AlienType, MovementType } from '../../types';
import { CANVAS_WIDTH } from '../../constants';
import { createAlien } from './utils';

export interface PincerOptions {
    pool?: AlienType[];
    perSide?: number;
    wave?: number;
}

// 5. PINCER: Raiden-style twin flank squadrons swooping inward from top-left & top-right
export const spawnPincer = (level: number, squadIndex: number, opts: PincerOptions = {}): Alien[] => {
    const squad: Alien[] = [];
    const squadId = `pincer-${Date.now()}-${squadIndex}`;
    const startY = -80 - (squadIndex * 140);
    const wave = opts.wave ?? 1;

    const pool = opts.pool && opts.pool.length > 0
        ? opts.pool
        : level <= 1
            ? [AlienType.FIGHTER]
            : level === 2
                ? [AlienType.FIGHTER, AlienType.INTERCEPTOR]
                : [AlienType.INTERCEPTOR, AlienType.JELLYFISH];

    const perSide = opts.perSide ?? 3;

    for (let i = 0; i < perSide; i++) {
        const unitType = pool[i % pool.length];
        const timeOffset = i * 18;
        const yOffset = i * 76;

        squad.push(createAlien(unitType, 48 + (i * 18), startY - yOffset, squadId, level, {
            movementType: MovementType.SWOOP,
            startX: 110,
            timeOffset,
            vx: 2.2,
            lockedVector: { x: 1.5, y: 0 }
        }, wave));

        squad.push(createAlien(unitType, CANVAS_WIDTH - 110 - (i * 18), startY - yOffset, squadId, level, {
            movementType: MovementType.SWOOP,
            startX: CANVAS_WIDTH - 170,
            timeOffset: timeOffset + 8,
            vx: -2.2,
            lockedVector: { x: -1.5, y: 0 }
        }, wave));
    }

    return squad;
};