import { Alien, AlienType, MovementType } from '../../types';
import { CANVAS_WIDTH, getEnemySpeedMultiplier } from '../../constants';
import { createAlien } from './utils';

export interface HunterKillerOptions {
    units?: AlienType[];
    count?: number;
    wave?: number;
}

// 7. HUNTER KILLER: Small group of heavy units that track player X position
export const spawnHunterKiller = (level: number, squadIndex: number, opts: HunterKillerOptions = {}): Alien[] => {
    const squad: Alien[] = [];
    const squadId = `hunter-${Date.now()}-${squadIndex}`;
    const startY = -150 - (squadIndex * 200);
    const wave = opts.wave ?? 1;

    const unitList: AlienType[] = opts.units ?? Array.from(
        { length: opts.count ?? 2 },
        () => (level >= 2 ? AlienType.GUNNER : AlienType.ASSAULT)
    );

    const gap = 150;
    const startXCenter = CANVAS_WIDTH / 2;
    const vy = 1.25 * getEnemySpeedMultiplier(level);

    for (let i = 0; i < unitList.length; i++) {
        const xOffset = (i - (unitList.length - 1) / 2) * gap;
        const x = Math.max(40, Math.min(CANVAS_WIDTH - 120, startXCenter + xOffset));

        squad.push(createAlien(unitList[i], x, startY, squadId, level, {
            movementType: MovementType.TRACKING,
            vy
        }, wave));
    }

    return squad;
};