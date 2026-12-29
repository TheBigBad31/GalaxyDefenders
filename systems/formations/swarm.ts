import { Alien, AlienType, MovementType } from '../../types';
import { CANVAS_WIDTH } from '../../constants';
import { createAlien } from './utils';

export interface SwarmOptions {
    pool?: AlienType[];
    count?: number;
    wave?: number;
}

// 4. SWARM: Raiden-style dynamic squadrons (Flank Swoops, Cross Strafers, Sinuous Columns, Diagonal Waves)
export const spawnSwarm = (level: number, squadIndex: number, opts: SwarmOptions = {}): Alien[] => {
    const squad: Alien[] = [];
    const squadId = `swarm-${Date.now()}-${squadIndex}`;
    const patterns = ['FLANK_SWOOP', 'CROSS', 'SNAKE', 'SPREAD_WAVE'];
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
    const squadCenterX = Math.random() * (CANVAS_WIDTH - 360) + 180;
    const startY = -64 - (squadIndex * 110);
    const flankDir = Math.random() > 0.5 ? 1 : -1;

    for (let i = 0; i < count; i++) {
        const type = pool[i % pool.length];
        let x = squadCenterX;
        let y = startY;
        let timeOffset = i * 16;
        let moveType = MovementType.SINE;
        let startXVal = x;
        let vx = 0;
        let lockedVector: { x: number; y: number } | undefined;

        if (pattern === 'FLANK_SWOOP') {
            moveType = MovementType.SWOOP;
            startXVal = flankDir === 1 ? 120 : CANVAS_WIDTH - 180;
            x = startXVal;
            y = startY - (i * 78);
            timeOffset = i * 18;
            lockedVector = { x: flankDir * 1.4, y: 0 };
        } else if (pattern === 'SNAKE') {
            moveType = MovementType.SINE;
            y = startY - (i * 78);
            timeOffset = i * 20;
        } else if (pattern === 'SPREAD_WAVE') {
            moveType = MovementType.ZIGZAG;
            const spacing = 84;
            const rawX = squadCenterX - (((count - 1) * spacing) / 2) + (i * spacing);
            x = Math.max(48, Math.min(CANVAS_WIDTH - 108, rawX));
            y = startY - (i * 34);
            timeOffset = i * 16;
            startXVal = x;
        } else if (pattern === 'CROSS') {
            moveType = MovementType.CROSS_SCREEN;
            const side = i % 2 === 0 ? -1 : 1;
            x = side === -1 ? -70 - Math.floor(i / 2) * 85 : CANVAS_WIDTH + 70 + Math.floor(i / 2) * 85;
            y = 75 + (i * 68);
            startXVal = x;
            vx = side === -1 ? 4.4 : -4.4;
        }

        const alien = createAlien(type, x, y, squadId, level, {
            movementType: moveType,
            startX: startXVal,
            baseY: y,
            timeOffset,
            vx,
            lockedVector
        }, wave);
        squad.push(alien);
    }

    return squad;
};