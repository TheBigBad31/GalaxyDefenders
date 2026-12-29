
import { Alien, AlienType, MovementType } from '../../types';
import { 
    ALIEN_CONFIGS, 
    ALIEN_SIZE, 
    INTERCEPTOR_SIZE,
    BEAM_CORVETTE_SIZE,
    MINELAYER_SIZE,
    MOTHERSHIP_SIZE, 
    MINI_DREADNOUGHT_SIZE,
    ARTILLERY_SIZE, 
    GUNNER_SIZE, 
    ELITE_SIZE, 
    KAMIKAZE_SIZE, 
    SUPREME_ARTILLERY_SIZE,
    SUPREME_MOTHERSHIP_SIZE,
    BOSS_SIZE,
    UFO_SIZE,
    getScaledEnemyHp,
    getScaledBossHp,
    getEnemySpeedMultiplier
} from '../../constants';
import { AlienFactory } from '../aliens/factory';
import { createBossModules, isSupremeBoss } from '../aliens/bossModules';
import { nextEntityId } from '../../utils/id';

const BOSS_TYPES = new Set<AlienType>([
    AlienType.BOSS,
    AlienType.SUPREME_MOTHERSHIP,
    AlienType.SUPREME_ARTILLERY
]);

export const createAlien = (
    type: AlienType,
    x: number,
    y: number,
    squadId: string,
    level: number,
    overrides: Partial<Alien> = {},
    wave: number = 1
): Alien => {
    const config = ALIEN_CONFIGS[type];
    const speedMult = getEnemySpeedMultiplier(level);
    const hp = BOSS_TYPES.has(type)
        ? getScaledBossHp(config.hp, level)
        : getScaledEnemyHp(config.hp, level, wave);

    // Determine dimensions based on type
    let w = ALIEN_SIZE.width;
    let h = ALIEN_SIZE.height;
    if (type === AlienType.BOSS) { w = BOSS_SIZE.width; h = BOSS_SIZE.height; }
    else if (type === AlienType.UFO) { w = UFO_SIZE.width; h = UFO_SIZE.height; }
    else if (type === AlienType.SUPREME_MOTHERSHIP) { w = SUPREME_MOTHERSHIP_SIZE.width; h = SUPREME_MOTHERSHIP_SIZE.height; }
    else if (type === AlienType.SUPREME_ARTILLERY) { w = SUPREME_ARTILLERY_SIZE.width; h = SUPREME_ARTILLERY_SIZE.height; }
    else if (type === AlienType.MOTHERSHIP) { w = MOTHERSHIP_SIZE.width; h = MOTHERSHIP_SIZE.height; }
    else if (type === AlienType.MINI_DREADNOUGHT) { w = MINI_DREADNOUGHT_SIZE.width; h = MINI_DREADNOUGHT_SIZE.height; }
    else if (type === AlienType.ARTILLERY) { w = ARTILLERY_SIZE.width; h = ARTILLERY_SIZE.height; }
    else if (type === AlienType.GUNNER) { w = GUNNER_SIZE.width; h = GUNNER_SIZE.height; }
    else if (type === AlienType.ELITE) { w = ELITE_SIZE.width; h = ELITE_SIZE.height; }
    else if (type === AlienType.INTERCEPTOR) { w = INTERCEPTOR_SIZE.width; h = INTERCEPTOR_SIZE.height; }
    else if (type === AlienType.BEAM_CORVETTE) { w = BEAM_CORVETTE_SIZE.width; h = BEAM_CORVETTE_SIZE.height; }
    else if (type === AlienType.MINELAYER) { w = MINELAYER_SIZE.width; h = MINELAYER_SIZE.height; }
    else if (type === AlienType.KAMIKAZE) { w = KAMIKAZE_SIZE.width; h = KAMIKAZE_SIZE.height; }

    const modules = createBossModules(type, level);

    const props: Alien = {
        id: nextEntityId(),
        pos: { x, y },
        width: w, height: h,
        color: config.color,
        active: true,
        type: type,
        scoreValue: config.score,
        hp: hp,
        maxHp: hp,
        shieldHp: config.shieldHp ? config.shieldHp + Math.floor(level / 2) : 0,
        bossPhase: isSupremeBoss(type) ? 1 : undefined,
        modules: modules.length > 0 ? modules : undefined,
        movementType: MovementType.SINE, // Default
        startX: x,
        timeOffset: 0,
        vy: (config.speed || 1.0) * speedMult,
        squadId,
        ...overrides
    };

    // Use Factory to create the correct Class Instance
    return AlienFactory.create(props);
};
