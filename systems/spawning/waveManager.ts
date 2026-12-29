
import { Alien, AlienType, MovementType } from '../../types';
import { CANVAS_WIDTH } from '../../constants';
import { createAlien } from '../formations/utils';
import { spawnUfo } from './factories';

// Import formations
import { spawnStrikeWing } from '../formations/strikeWing';
import { spawnHeavyEscort } from '../formations/heavyEscort';
import { spawnPhalanx } from '../formations/phalanx';
import { spawnSwarm } from '../formations/swarm';
import { spawnPincer } from '../formations/pincer';
import { spawnMeteorShower } from '../formations/meteorShower';
import { spawnHunterKiller } from '../formations/hunterKiller';

const spawnSupportUnits = (
    types: AlienType[],
    level: number,
    wave: number,
    squadIndex: number
): Alien[] => {
    const squadId = `support-${Date.now()}-${squadIndex}`;
    const gap = 170;
    const startX = CANVAS_WIDTH / 2 - ((types.length - 1) * gap) / 2;
    return types.map((type, idx) => {
        const sx = Math.max(50, Math.min(CANVAS_WIDTH - 120, startX + idx * gap));
        return createAlien(type, sx, -120 - squadIndex * 90, squadId, level, {
            movementType: MovementType.SINE,
            startX: sx,
            timeOffset: idx * 30
        }, wave);
    });
};

export const getBossTypeForLevel = (level: number): AlienType => {
    const cycleIndex = (Math.max(1, level) - 1) % 3;
    if (cycleIndex === 0) return AlienType.SUPREME_MOTHERSHIP;
    if (cycleIndex === 1) return AlienType.SUPREME_ARTILLERY;
    return AlienType.BOSS;
};

export const spawnWaveEnemies = (currentLevel: number, currentWave: number): Alien[] => {
    const allEnemies: Alien[] = [];
    const L = Math.max(1, currentLevel);
    const W = Math.max(1, Math.min(15, currentWave));

    // --- BOSS WAVE LOGIC (Wave 15) ---
    if (W === 15) {
        const bossType = getBossTypeForLevel(L);
        const boss = createAlien(bossType, CANVAS_WIDTH / 2, -150, `boss-${Date.now()}`, L, {
            movementType: bossType === AlienType.SUPREME_MOTHERSHIP ? MovementType.SINE : MovementType.HOVER,
            spawnTimer: 120,
            burstRemaining: 0,
            burstTimer: 120,
            spiralAngle: 0,
            gatlingTimer: 180,
            isGatlingFiring: false
        }, W);
        boss.pos.x -= boss.width / 2;
        boss.startX = boss.pos.x;
        allEnemies.push(boss);
        return allEnemies;
    }

    // --- PROGRESSIVE WAVE TABLE (Section A.3: L1 -> L2 -> L3 -> L4+) ---
    if (L === 1) {
        // Sector 1 — Initiation (Raiden arcade tempo from Wave 1, basic -> medium, no post-boss variants)
        switch (W) {
            case 1:
                allEnemies.push(...spawnSwarm(L, 0, { pool: [AlienType.SCOUT], count: 5, wave: W }));
                allEnemies.push(...spawnPincer(L, 1, { pool: [AlienType.SCOUT], perSide: 2, wave: W }));
                break;
            case 2:
                allEnemies.push(...spawnStrikeWing(L, 0, AlienType.FIGHTER, { innerWingType: AlienType.SCOUT, outerWingType: AlienType.SCOUT, wave: W }));
                allEnemies.push(...spawnSwarm(L, 1, { pool: [AlienType.SCOUT], count: 4, wave: W }));
                break;
            case 3:
                allEnemies.push(...spawnPincer(L, 0, { pool: [AlienType.FIGHTER], perSide: 3, wave: W }));
                allEnemies.push(...spawnSwarm(L, 1, { pool: [AlienType.SCOUT], count: 4, wave: W }));
                break;
            case 4:
                allEnemies.push(...spawnPhalanx(L, 0, { frontType: AlienType.FIGHTER, backType: AlienType.SCOUT, frontCols: 4, backCols: 2, wave: W }));
                break;
            case 5:
                allEnemies.push(...spawnHunterKiller(L, 0, { units: [AlienType.ASSAULT, AlienType.ASSAULT], wave: W }));
                break;
            case 6:
                allEnemies.push(...spawnSwarm(L, 0, { pool: [AlienType.SCOUT], count: 5, wave: W }));
                allEnemies.push(...spawnPincer(L, 1, { pool: [AlienType.FIGHTER], perSide: 2, wave: W }));
                break;
            case 7:
                allEnemies.push(...spawnMeteorShower(L, 0, { pool: [AlienType.SCOUT], count: 8, wave: W }));
                break;
            case 8:
                allEnemies.push(...spawnPhalanx(L, 0, { frontType: AlienType.REFLECTOR, backType: AlienType.FIGHTER, frontCols: 3, backCols: 3, wave: W }));
                break;
            case 9:
                allEnemies.push(...spawnStrikeWing(L, 0, AlienType.ASSAULT, { innerWingType: AlienType.FIGHTER, outerWingType: AlienType.FIGHTER, wave: W }));
                break;
            case 10:
                allEnemies.push(...spawnPhalanx(L, 0, { frontType: AlienType.ASSAULT, backType: AlienType.SNIPER, frontCols: 3, backCols: 2, wave: W }));
                break;
            case 11:
                allEnemies.push(...spawnHunterKiller(L, 0, { units: [AlienType.ASSAULT, AlienType.ASSAULT, AlienType.ASSAULT], wave: W }));
                allEnemies.push(...spawnSwarm(L, 1, { pool: [AlienType.SCOUT], count: 5, wave: W }));
                break;
            case 12:
                allEnemies.push(...spawnStrikeWing(L, 0, AlienType.ELITE, { innerWingType: AlienType.FIGHTER, outerWingType: AlienType.FIGHTER, wave: W }));
                break;
            case 13:
                allEnemies.push(...spawnPincer(L, 0, { pool: [AlienType.FIGHTER], perSide: 3, wave: W }));
                allEnemies.push(...spawnHunterKiller(L, 1, { units: [AlienType.ASSAULT, AlienType.ASSAULT], wave: W }));
                break;
            case 14:
            default:
                allEnemies.push(...spawnHeavyEscort(L, 0, {
                    forcedHeavyType: AlienType.ELITE,
                    guards: [AlienType.REFLECTOR, AlienType.REFLECTOR, AlienType.SNIPER, AlienType.SNIPER],
                    wave: W
                }));
                break;
        }
    } else if (L === 2) {
        // Level 2 — Post-Boss 1 (unlocks MOTHERSHIP, INTERCEPTOR, GUNNER, JELLYFISH)
        switch (W) {
            case 1:
            case 2:
                allEnemies.push(...spawnSwarm(L, 0, { pool: [AlienType.SCOUT, AlienType.FIGHTER], count: 6, wave: W }));
                break;
            case 3:
                allEnemies.push(...spawnPincer(L, 0, { pool: [AlienType.FIGHTER, AlienType.INTERCEPTOR], perSide: 3, wave: W }));
                break;
            case 4:
                allEnemies.push(...spawnStrikeWing(L, 0, AlienType.ASSAULT, { innerWingType: AlienType.INTERCEPTOR, outerWingType: AlienType.INTERCEPTOR, wave: W }));
                break;
            case 5:
                allEnemies.push(...spawnMeteorShower(L, 0, { pool: [AlienType.SCOUT, AlienType.KAMIKAZE], count: 8, wave: W }));
                break;
            case 6:
                allEnemies.push(...spawnHeavyEscort(L, 0, { forcedHeavyType: AlienType.MOTHERSHIP, guards: [AlienType.FIGHTER, AlienType.FIGHTER], wave: W }));
                break;
            case 7:
                allEnemies.push(...spawnPhalanx(L, 0, { frontType: AlienType.ASSAULT, backType: AlienType.SNIPER, frontCols: 3, backCols: 2, wave: W }));
                break;
            case 8:
                allEnemies.push(...spawnHunterKiller(L, 0, { units: [AlienType.GUNNER, AlienType.GUNNER, AlienType.JELLYFISH, AlienType.JELLYFISH], wave: W }));
                break;
            case 9:
                allEnemies.push(...spawnPincer(L, 0, { pool: [AlienType.INTERCEPTOR], perSide: 2, wave: W }));
                allEnemies.push(...spawnSwarm(L, 1, { pool: [AlienType.JELLYFISH], count: 5, wave: W }));
                break;
            case 10:
                allEnemies.push(...spawnStrikeWing(L, 0, AlienType.ELITE, { innerWingType: AlienType.FIGHTER, outerWingType: AlienType.SNIPER, wave: W }));
                break;
            case 11:
                allEnemies.push(...spawnHeavyEscort(L, 0, { forcedHeavyType: AlienType.MOTHERSHIP, guards: [AlienType.REFLECTOR, AlienType.REFLECTOR], wave: W }));
                break;
            case 12:
                allEnemies.push(...spawnMeteorShower(L, 0, { pool: [AlienType.SCOUT, AlienType.KAMIKAZE], count: 8, wave: W }));
                allEnemies.push(...spawnHunterKiller(L, 1, { units: [AlienType.GUNNER, AlienType.GUNNER], wave: W }));
                break;
            case 13:
                allEnemies.push(...spawnPhalanx(L, 0, { frontType: AlienType.ASSAULT, backType: AlienType.SNIPER, frontCols: 3, backCols: 2, wave: W }));
                allEnemies.push(...spawnHunterKiller(L, 1, { units: [AlienType.GUNNER, AlienType.GUNNER], wave: W }));
                break;
            case 14:
            default:
                allEnemies.push(...spawnHeavyEscort(L, 0, { forcedHeavyType: AlienType.MOTHERSHIP, guards: [AlienType.REFLECTOR, AlienType.REFLECTOR], wave: W }));
                allEnemies.push(...spawnStrikeWing(L, 1, AlienType.ASSAULT, { innerWingType: AlienType.INTERCEPTOR, outerWingType: AlienType.INTERCEPTOR, wave: W }));
                break;
        }
    } else if (L === 3) {
        // Level 3 — Post-Boss 2 (unlocks ARTILLERY, BEAM_CORVETTE, MINELAYER, UFO)
        switch (W) {
            case 1:
            case 2:
                allEnemies.push(...spawnSwarm(L, 0, { pool: [AlienType.FIGHTER, AlienType.INTERCEPTOR], count: 6, wave: W }));
                break;
            case 3:
                allEnemies.push(...spawnPincer(L, 0, { pool: [AlienType.INTERCEPTOR, AlienType.JELLYFISH], perSide: 3, wave: W }));
                break;
            case 4:
                allEnemies.push(...spawnPhalanx(L, 0, { frontType: AlienType.ASSAULT, backType: AlienType.MINELAYER, frontCols: 3, backCols: 2, wave: W }));
                break;
            case 5:
                allEnemies.push(...spawnHunterKiller(L, 0, { units: [AlienType.GUNNER, AlienType.BEAM_CORVETTE, AlienType.GUNNER], wave: W }));
                break;
            case 6:
                allEnemies.push(...spawnHeavyEscort(L, 0, { forcedHeavyType: AlienType.ARTILLERY, guards: [AlienType.REFLECTOR, AlienType.REFLECTOR], wave: W }));
                break;
            case 7:
                allEnemies.push(...spawnStrikeWing(L, 0, AlienType.ELITE, { innerWingType: AlienType.INTERCEPTOR, outerWingType: AlienType.SNIPER, wave: W }));
                break;
            case 8:
                allEnemies.push(...spawnSwarm(L, 0, { pool: [AlienType.FIGHTER, AlienType.INTERCEPTOR], count: 6, wave: W }));
                allEnemies.push(...spawnSupportUnits([AlienType.BEAM_CORVETTE, AlienType.BEAM_CORVETTE], L, W, 1));
                break;
            case 9:
                allEnemies.push(...spawnHeavyEscort(L, 0, { forcedHeavyType: AlienType.MOTHERSHIP, guards: [AlienType.SNIPER, AlienType.SNIPER], wave: W }));
                break;
            case 10:
                allEnemies.push(...spawnPhalanx(L, 0, { frontType: AlienType.REFLECTOR, backTypes: [AlienType.MINELAYER, AlienType.SNIPER], frontCols: 3, backCols: 2, wave: W }));
                break;
            case 11:
                allEnemies.push(...spawnHeavyEscort(L, 0, { forcedHeavyType: AlienType.ARTILLERY, guards: [AlienType.BEAM_CORVETTE, AlienType.BEAM_CORVETTE], wave: W }));
                break;
            case 12:
                allEnemies.push(...spawnStrikeWing(L, 0, AlienType.ELITE, { innerWingType: AlienType.MINELAYER, outerWingType: AlienType.INTERCEPTOR, wave: W }));
                break;
            case 13:
                allEnemies.push(...spawnHeavyEscort(L, 0, { forcedHeavyType: AlienType.MOTHERSHIP, guards: [AlienType.REFLECTOR, AlienType.REFLECTOR], wave: W }));
                allEnemies.push(...spawnPincer(L, 1, { pool: [AlienType.INTERCEPTOR], perSide: 2, wave: W }));
                allEnemies.push(...spawnSwarm(L, 2, { pool: [AlienType.JELLYFISH], count: 5, wave: W }));
                break;
            case 14:
            default:
                allEnemies.push(...spawnHeavyEscort(L, 0, { forcedHeavyType: AlienType.ARTILLERY, guards: [AlienType.REFLECTOR, AlienType.REFLECTOR], wave: W }));
                allEnemies.push(...spawnStrikeWing(L, 1, AlienType.ELITE, { innerWingType: AlienType.INTERCEPTOR, outerWingType: AlienType.SNIPER, wave: W }));
                allEnemies.push(...spawnMeteorShower(L, 2, { pool: [AlienType.SCOUT, AlienType.KAMIKAZE], count: 8, wave: W }));
                break;
        }
    } else {
        // Level 4+ — Post-Boss 3 (unlocks MINI_DREADNOUGHT + veteran mixed squads, max 1 mini-boss per wave)
        switch (W) {
            case 1:
            case 2:
                allEnemies.push(...spawnSwarm(L, 0, { pool: [AlienType.INTERCEPTOR, AlienType.JELLYFISH], count: 7, wave: W }));
                break;
            case 3:
                allEnemies.push(...spawnPincer(L, 0, { pool: [AlienType.INTERCEPTOR], perSide: 3, wave: W }));
                allEnemies.push(...spawnSupportUnits([AlienType.MINELAYER, AlienType.MINELAYER], L, W, 1));
                break;
            case 4:
                allEnemies.push(...spawnStrikeWing(L, 0, AlienType.ELITE, { innerWingType: AlienType.INTERCEPTOR, outerWingType: AlienType.INTERCEPTOR, wave: W }));
                break;
            case 5:
                allEnemies.push(...spawnMeteorShower(L, 0, { pool: [AlienType.SCOUT, AlienType.KAMIKAZE], count: 9, wave: W }));
                allEnemies.push(...spawnSupportUnits([AlienType.BEAM_CORVETTE], L, W, 1));
                break;
            case 6:
                allEnemies.push(...spawnHeavyEscort(L, 0, { forcedHeavyType: AlienType.MINI_DREADNOUGHT, guards: [AlienType.REFLECTOR, AlienType.REFLECTOR], wave: W }));
                break;
            case 7:
                allEnemies.push(...spawnHeavyEscort(L, 0, { forcedHeavyType: AlienType.MOTHERSHIP, guards: [AlienType.MINELAYER, AlienType.MINELAYER], wave: W }));
                break;
            case 8:
                allEnemies.push(...spawnHunterKiller(L, 0, { units: [AlienType.GUNNER, AlienType.BEAM_CORVETTE, AlienType.BEAM_CORVETTE, AlienType.GUNNER], wave: W }));
                break;
            case 9:
                allEnemies.push(...spawnHeavyEscort(L, 0, { forcedHeavyType: AlienType.ARTILLERY, guards: [AlienType.SNIPER, AlienType.SNIPER], wave: W }));
                break;
            case 10:
                allEnemies.push(...spawnHeavyEscort(L, 0, { forcedHeavyType: AlienType.MINI_DREADNOUGHT, guards: [AlienType.REFLECTOR, AlienType.REFLECTOR], wave: W }));
                allEnemies.push(...spawnPincer(L, 1, { pool: [AlienType.INTERCEPTOR], perSide: 3, wave: W }));
                break;
            case 11:
                allEnemies.push(...spawnStrikeWing(L, 0, AlienType.ELITE, { innerWingType: AlienType.INTERCEPTOR, outerWingType: AlienType.SNIPER, wave: W }));
                allEnemies.push(...spawnHunterKiller(L, 1, { units: [AlienType.GUNNER, AlienType.GUNNER], wave: W }));
                break;
            case 12:
                allEnemies.push(...spawnHeavyEscort(L, 0, { forcedHeavyType: L % 2 === 0 ? AlienType.MOTHERSHIP : AlienType.ARTILLERY, guards: [AlienType.REFLECTOR, AlienType.REFLECTOR], wave: W }));
                allEnemies.push(...spawnSwarm(L, 1, { pool: [AlienType.INTERCEPTOR, AlienType.JELLYFISH], count: 6, wave: W }));
                allEnemies.push(...spawnPincer(L, 2, { pool: [AlienType.INTERCEPTOR], perSide: 2, wave: W }));
                break;
            case 13:
                allEnemies.push(...spawnHeavyEscort(L, 0, { forcedHeavyType: AlienType.MINI_DREADNOUGHT, guards: [AlienType.REFLECTOR, AlienType.REFLECTOR], wave: W }));
                allEnemies.push(...spawnSupportUnits([AlienType.BEAM_CORVETTE, AlienType.BEAM_CORVETTE], L, W, 1));
                allEnemies.push(...spawnPincer(L, 2, { pool: [AlienType.INTERCEPTOR], perSide: 2, wave: W }));
                break;
            case 14:
            default:
                allEnemies.push(...spawnHeavyEscort(L, 0, { forcedHeavyType: AlienType.MINI_DREADNOUGHT, guards: [AlienType.REFLECTOR, AlienType.REFLECTOR], wave: W }));
                allEnemies.push(...spawnStrikeWing(L, 1, AlienType.ELITE, { innerWingType: AlienType.MINELAYER, outerWingType: AlienType.SNIPER, wave: W }));
                allEnemies.push(...spawnMeteorShower(L, 2, { pool: [AlienType.SCOUT, AlienType.KAMIKAZE], count: 9, wave: W }));
                break;
        }
    }

    // --- Guaranteed PRIMARY Power-Up Drop on W4, W8, W12 leader ---
    if ((W === 4 || W === 8 || W === 12) && allEnemies.length > 0) {
        allEnemies[0].guaranteedDropCategory = 'PRIMARY';
    }

    // --- Rare UFO Check (L3+, 10%) ---
    if (L >= 3 && Math.random() < 0.10) {
        allEnemies.push(spawnUfo(L));
    }

    return allEnemies;
};
