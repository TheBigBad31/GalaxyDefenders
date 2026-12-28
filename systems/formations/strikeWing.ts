
import { Alien, AlienType, MovementType } from '../../types';
import { CANVAS_WIDTH, ALIEN_SIZE } from '../../constants';
import { createAlien } from './utils';

export interface StrikeWingOptions {
    innerWingType?: AlienType;
    outerWingType?: AlienType;
    wave?: number;
}

// 1. STRIKE WING: V-Formation with a Leader and Wingmen
export const spawnStrikeWing = (
    level: number,
    squadIndex: number,
    forcedLeaderType?: AlienType,
    opts: StrikeWingOptions = {}
): Alien[] => {
    const squad: Alien[] = [];
    const squadId = `strike-${Date.now()}-${squadIndex}`;
    const startY = -150 - (squadIndex * 150);
    const centerX = Math.random() * (CANVAS_WIDTH - 200) + 100;
    const wave = opts.wave ?? 1;

    let leaderType = forcedLeaderType;
    if (!leaderType) {
        leaderType = level >= 4 ? AlienType.ELITE : (level >= 2 ? AlienType.ASSAULT : AlienType.FIGHTER);
    }

    const innerWingType = opts.innerWingType ?? (level >= 2 ? AlienType.INTERCEPTOR : AlienType.FIGHTER);
    const outerWingType = opts.outerWingType ?? (level >= 2 ? AlienType.INTERCEPTOR : AlienType.FIGHTER);

    const leader = createAlien(leaderType, centerX - ALIEN_SIZE.width / 2, startY, squadId, level, {
        movementType: MovementType.SWOOP,
        timeOffset: 0
    }, wave);
    leader.pos.x = centerX - leader.width / 2;
    leader.startX = centerX;
    squad.push(leader);

    const wingCount = 2;
    for (let i = 1; i <= wingCount; i++) {
        const xOffset = i * 52;
        const yOffset = -i * 40;
        const timeLag = i * 15;
        const type = i === 1 ? innerWingType : outerWingType;

        squad.push(createAlien(type, centerX - xOffset, startY + yOffset, squadId, level, {
            movementType: MovementType.SWOOP,
            startX: centerX - xOffset,
            timeOffset: timeLag
        }, wave));

        squad.push(createAlien(type, centerX + xOffset, startY + yOffset, squadId, level, {
            movementType: MovementType.SWOOP,
            startX: centerX + xOffset,
            timeOffset: timeLag
        }, wave));
    }

    return squad;
};
