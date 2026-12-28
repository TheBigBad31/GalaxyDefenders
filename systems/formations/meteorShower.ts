import { Alien, AlienType, MovementType } from '../../types';
import { CANVAS_WIDTH, ALIEN_SIZE, getEnemySpeedMultiplier } from '../../constants';
import { createAlien } from './utils';

export interface MeteorShowerOptions {
    pool?: AlienType[];
    count?: number;
    wave?: number;
}

// 6. METEOR SHOWER: High speed, straight down, random X distribution
export const spawnMeteorShower = (level: number, squadIndex: number, opts: MeteorShowerOptions = {}): Alien[] => {
    const squad: Alien[] = [];
    const squadId = `meteor-${Date.now()}-${squadIndex}`;
    const wave = opts.wave ?? 1;

    const count = opts.count ?? Math.min(12, 8 + Math.floor((level - 1) / 2));
    const pool = opts.pool && opts.pool.length > 0
        ? opts.pool
        : level <= 1
            ? [AlienType.SCOUT]
            : [AlienType.SCOUT, AlienType.KAMIKAZE];

    const speedMult = getEnemySpeedMultiplier(level);

    for (let i = 0; i < count; i++) {
        const unitType = pool[i % pool.length];
        const x = Math.random() * (CANVAS_WIDTH - ALIEN_SIZE.width);
        const y = -100 - (Math.random() * 500) - (squadIndex * 250);
        const speedVar = (1.5 + Math.random() * 1.6) * speedMult;

        squad.push(createAlien(unitType, x, y, squadId, level, {
            movementType: unitType === AlienType.KAMIKAZE ? MovementType.HOMING : MovementType.STRAIGHT,
            phase: unitType === AlienType.KAMIKAZE ? 'TRACKING' : undefined,
            vy: speedVar,
            hp: 1,
            maxHp: 1,
            scoreValue: 50
        }, wave));
    }

    return squad;
};