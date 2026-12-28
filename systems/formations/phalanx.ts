import { Alien, AlienType, MovementType } from '../../types';
import { CANVAS_WIDTH, getEnemySpeedMultiplier } from '../../constants';
import { createAlien } from './utils';

export interface PhalanxOptions {
    frontType?: AlienType;
    backType?: AlienType;
    backTypes?: AlienType[];
    frontCols?: number;
    backCols?: number;
    wave?: number;
}

// 3. PHALANX: A grid/wall of enemies moving together (r=0 front line, r=1 back line)
export const spawnPhalanx = (level: number, squadIndex: number, opts: PhalanxOptions = {}): Alien[] => {
    const squad: Alien[] = [];
    const squadId = `phalanx-${Date.now()}-${squadIndex}`;
    const startY = -100 - (squadIndex * 150);
    const wave = opts.wave ?? 1;

    const frontUnitType: AlienType = opts.frontType ?? (level >= 3 ? AlienType.ASSAULT : AlienType.FIGHTER);
    const backUnitType: AlienType = opts.backType ?? AlienType.SNIPER;
    const frontCols = opts.frontCols ?? 3;
    const backCols = opts.backCols ?? 2;

    const gap = 64;
    const maxCols = Math.max(frontCols, backCols);
    const totalWidth = (maxCols - 1) * gap;
    const centerX = Math.max(totalWidth / 2 + 40, Math.min(CANVAS_WIDTH - totalWidth / 2 - 40, CANVAS_WIDTH / 2 + (Math.random() - 0.5) * 180));
    const marchVy = 0.5 * getEnemySpeedMultiplier(level);

    // r === 0: Front line (closer to player, larger y = startY)
    const frontStartX = centerX - ((frontCols - 1) * gap) / 2;
    for (let c = 0; c < frontCols; c++) {
        squad.push(createAlien(frontUnitType, frontStartX + c * gap, startY, squadId, level, {
            movementType: MovementType.STRAIGHT,
            vy: marchVy
        }, wave));
    }

    // r === 1: Back line (protected behind front line, smaller y = startY - 55)
    const backStartX = centerX - ((backCols - 1) * gap) / 2;
    for (let c = 0; c < backCols; c++) {
        const bType = opts.backTypes ? opts.backTypes[c % opts.backTypes.length] : backUnitType;
        squad.push(createAlien(bType, backStartX + c * gap, startY - 55, squadId, level, {
            movementType: MovementType.STRAIGHT,
            vy: marchVy
        }, wave));
    }

    return squad;
};
