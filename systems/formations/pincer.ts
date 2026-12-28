import { Alien, AlienType, MovementType } from '../../types';
import { CANVAS_WIDTH } from '../../constants';
import { createAlien } from './utils';

export interface PincerOptions {
    pool?: AlienType[];
    perSide?: number;
    wave?: number;
}

// 5. PINCER: Enemies spawn at corners and swoop inward to cross in the center
export const spawnPincer = (level: number, squadIndex: number, opts: PincerOptions = {}): Alien[] => {
    const squad: Alien[] = [];
    const squadId = `pincer-${Date.now()}-${squadIndex}`;
    const startY = -100 - (squadIndex * 150);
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
        const timeOffset = i * 20;
        const yOffset = i * 40;

        squad.push(createAlien(unitType, 20 + (i * 20), startY - yOffset, squadId, level, {
            movementType: MovementType.SWOOP,
            startX: 50,
            timeOffset: timeOffset,
            vx: 1.5
        }, wave));

        squad.push(createAlien(unitType, CANVAS_WIDTH - 60 - (i * 20), startY - yOffset, squadId, level, {
            movementType: MovementType.SWOOP,
            startX: CANVAS_WIDTH - 50,
            timeOffset: timeOffset,
            vx: -1.5
        }, wave));
    }

    return squad;
};