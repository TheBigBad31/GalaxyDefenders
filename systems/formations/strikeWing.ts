
import { Alien, AlienType, MovementType } from '../../types';
import { CANVAS_WIDTH, ALIEN_SIZE } from '../../constants';
import { createAlien } from './utils';

export interface StrikeWingOptions {
    innerWingType?: AlienType;
    outerWingType?: AlienType;
    wave?: number;
}

// 1. STRIKE WING: Fast Raiden V-Formation with Leader and Wingmen
export const spawnStrikeWing = (
    level: number,
    squadIndex: number,
    forcedLeaderType?: AlienType,
    opts: StrikeWingOptions = {}
): Alien[] => {
    const squad: Alien[] = [];
    const squadId = `strike-${Date.now()}-${squadIndex}`;
    const startY = -120 - (squadIndex * 150);
    const centerX = Math.random() * (CANVAS_WIDTH - 440) + 220;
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
    leader.startX = leader.pos.x;
    squad.push(leader);

    const wingCount = 2;
    for (let i = 1; i <= wingCount; i++) {
        const xOffset = i * 94;
        const yOffset = -i * 78;
        const timeLag = i * 14;
        const type = i === 1 ? innerWingType : outerWingType;

        const leftWing = createAlien(type, centerX - xOffset, startY + yOffset, squadId, level, {
            movementType: MovementType.SWOOP,
            startX: centerX - xOffset,
            timeOffset: timeLag
        }, wave);
        leftWing.pos.x = Math.max(24, centerX - xOffset - leftWing.width / 2);
        leftWing.startX = leftWing.pos.x;
        squad.push(leftWing);

        const rightWing = createAlien(type, centerX + xOffset, startY + yOffset, squadId, level, {
            movementType: MovementType.SWOOP,
            startX: centerX + xOffset,
            timeOffset: timeLag
        }, wave);
        rightWing.pos.x = Math.min(CANVAS_WIDTH - rightWing.width - 24, centerX + xOffset - rightWing.width / 2);
        rightWing.startX = rightWing.pos.x;
        squad.push(rightWing);
    }

    return squad;
};
