import { Alien, AlienType, MovementType } from '../../types';
import { CANVAS_WIDTH } from '../../constants';
import { createAlien } from './utils';

export interface SwarmOptions {
    pool?: AlienType[];
    count?: number;
    wave?: number;
}

// 4. SWARM: Chaotic, organic movement (Classic)
export const spawnSwarm = (level: number, squadIndex: number, opts: SwarmOptions = {}): Alien[] => {
    const squad: Alien[] = [];
    const squadId = `swarm-${Date.now()}-${squadIndex}`;
    const patterns = ['SNAKE', 'SPREAD_WAVE', 'CROSS'];
    const pattern = patterns[Math.floor(Math.random() * patterns.length)];
    const wave = opts.wave ?? 1;

    const pool = opts.pool && opts.pool.length > 0
        ? opts.pool
        : level <= 1
            ? [AlienType.SCOUT]
            : level === 2
                ? [AlienType.SCOUT, AlienType.FIGHTER]
                : level === 3
                    ? [AlienType.FIGHTER, AlienType.INTERCEPTOR]
                    : [AlienType.INTERCEPTOR, AlienType.JELLYFISH];

    const count = opts.count ?? Math.min(10, 5 + Math.floor(level / 2));
    const squadCenterX = Math.random() * (CANVAS_WIDTH - 200) + 100;
    const startY = -50 - (squadIndex * 100);

    for (let i = 0; i < count; i++) {
        const type = pool[i % pool.length];
        let x = squadCenterX;
        let y = startY;
        let timeOffset = i * 10;
        let moveType = MovementType.SINE;
        let startXVal = x;

        if (pattern === 'SNAKE') {
            moveType = MovementType.SINE;
            y = startY - (i * 45);
            timeOffset = i * 25;
        } else if (pattern === 'SPREAD_WAVE') {
            moveType = MovementType.ZIGZAG;
            x = squadCenterX - ((count * 35) / 2) + (i * 35);
            y = startY - (i % 2) * 20;
            timeOffset = i * 20;
            startXVal = x;
        } else if (pattern === 'CROSS') {
            moveType = MovementType.CROSS_SCREEN;
            const side = i % 2 === 0 ? -1 : 1;
            x = side === -1 ? -50 : CANVAS_WIDTH + 50;
            y = 50 + (i * 40);
            startXVal = x;
        }

        const alien = createAlien(type, x, y, squadId, level, {
            movementType: moveType,
            startX: startXVal,
            baseY: y,
            timeOffset: timeOffset,
            vx: pattern === 'CROSS' ? (i % 2 === 0 ? 3 : -3) : 0
        }, wave);
        squad.push(alien);
    }

    return squad;
};