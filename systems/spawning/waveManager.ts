import { Alien, AlienType, BossRushStage, MovementType } from '../../types';
import { CANVAS_WIDTH } from '../../constants';
import { createAlien } from '../formations/utils';
import { spawnUfo } from './factories';

// 20 Raiden Squadron Patterns
import {
    spawnCobraSCurve,
    spawnDoubleHelix,
    spawnImmelmannLoop,
    spawnLowSweep,
    spawnSideScissor,
    spawnUTurnDive
} from '../formations/trains';
import {
    spawnAlternatingStreams,
    spawnDeltaDive,
    spawnDiamondEscort,
    spawnEchelonCascade,
    spawnPhalanxWall,
    spawnPincerClamp
} from '../formations/geometric';
import {
    spawnCentralAnchor,
    spawnCruiserPass,
    spawnFlankTurrets,
    spawnSniperBattery
} from '../formations/anchors';
import {
    spawnDanmakuFlower,
    spawnKamikazeRush,
    spawnMineCurtain,
    spawnRearAmbush
} from '../formations/special';

export const getBossTypeForLevel = (level: number): AlienType => {
    const cycleIndex = (Math.max(1, level) - 1) % 3;
    if (cycleIndex === 0) return AlienType.SUPREME_MOTHERSHIP;
    if (cycleIndex === 1) return AlienType.SUPREME_ARTILLERY;
    return AlienType.BOSS;
};

/**
 * Ordered Boss Rush gauntlet: escalating difficulty across all 3 sectors.
 * Mini-Dreadnought -> Hive Mothership -> Supreme Mothership -> Supreme Artillery -> Omega Dreadnought
 */
export const BOSS_RUSH_STAGES: readonly BossRushStage[] = [
    {
        index: 0,
        type: AlienType.MINI_DREADNOUGHT,
        name: 'MINI DREADNOUGHT',
        sector: 1,
        difficultyLevel: 1,
        hpScale: 1.4,
        recoveryHp: 0,
        recoveryShield: 0,
    },
    {
        index: 1,
        type: AlienType.MOTHERSHIP,
        name: 'HIVE MOTHERSHIP',
        sector: 1,
        difficultyLevel: 2,
        hpScale: 1.5,
        recoveryHp: 25,
        recoveryShield: 50,
        dropCategory: 'PRIMARY',
    },
    {
        index: 2,
        type: AlienType.SUPREME_MOTHERSHIP,
        name: 'SUPREME MOTHERSHIP',
        sector: 2,
        difficultyLevel: 2,
        hpScale: 0.9,
        recoveryHp: 30,
        recoveryShield: 60,
        dropCategory: 'SECONDARY',
    },
    {
        index: 3,
        type: AlienType.SUPREME_ARTILLERY,
        name: 'SUPREME ARTILLERY',
        sector: 2,
        difficultyLevel: 3,
        hpScale: 0.95,
        recoveryHp: 30,
        recoveryShield: 65,
        dropCategory: 'PRIMARY',
    },
    {
        index: 4,
        type: AlienType.BOSS,
        name: 'OMEGA DREADNOUGHT',
        sector: 3,
        difficultyLevel: 3,
        hpScale: 1.0,
        recoveryHp: 35,
        recoveryShield: 100,
        dropCategory: 'SECONDARY',
    },
];

export const spawnBossRushBoss = (stageIndex: number): Alien | null => {
    const stage = BOSS_RUSH_STAGES[stageIndex];
    if (!stage) return null;

    const isSineBoss =
        stage.type === AlienType.SUPREME_MOTHERSHIP || stage.type === AlienType.MOTHERSHIP;

    const boss = createAlien(
        stage.type,
        CANVAS_WIDTH / 2,
        -150,
        `boss-rush-${stage.index}-${Date.now()}`,
        stage.difficultyLevel,
        {
            movementType: isSineBoss ? MovementType.SINE : MovementType.HOVER,
            spawnTimer: isSineBoss ? 120 : undefined,
            burstRemaining: 0,
            burstTimer: stage.type === AlienType.MINI_DREADNOUGHT ? 0 : 120,
            spiralAngle: 0,
            gatlingTimer: stage.type === AlienType.MINI_DREADNOUGHT ? 90 : 180,
            isGatlingFiring: false,
        },
        15
    );

    const tunedHp = Math.max(1, Math.round(boss.maxHp * stage.hpScale));
    boss.hp = tunedHp;
    boss.maxHp = tunedHp;
    boss.pos.x -= boss.width / 2;
    boss.startX = boss.pos.x;

    return boss;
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

    // --- RAIDEN CHOREOGRAPHED WAVE TABLE (1 Anchor + 1-2 Popcorn trains with staggered dt) ---
    if (L === 1) {
        // Sector 1 — Initiation (Raiden tempo from Wave 1, no post-boss units, no Rear Ambush)
        switch (W) {
            case 1:
                allEnemies.push(...spawnCobraSCurve(L, { unitType: AlienType.SCOUT, count: 5, side: 1, baseDelay: 0, wave: W }));
                allEnemies.push(...spawnPincerClamp(L, { pool: [AlienType.SCOUT], perSide: 2, baseDelay: 32, wave: W }));
                break;
            case 2:
                allEnemies.push(...spawnDeltaDive(L, { leaderType: AlienType.FIGHTER, unitType: AlienType.SCOUT, baseDelay: 0, wave: W }));
                allEnemies.push(...spawnLowSweep(L, { unitType: AlienType.SCOUT, count: 5, side: -1, baseDelay: 42, wave: W }));
                break;
            case 3:
                allEnemies.push(...spawnDoubleHelix(L, { unitType: AlienType.FIGHTER, count: 6, baseDelay: 0, wave: W }));
                allEnemies.push(...spawnSideScissor(L, { unitType: AlienType.SCOUT, count: 4, baseDelay: 38, wave: W }));
                break;
            case 4:
                allEnemies.push(...spawnPhalanxWall(L, { frontType: AlienType.FIGHTER, backType: AlienType.SCOUT, frontCols: 4, backCols: 2, wave: W }));
                allEnemies.push(...spawnCobraSCurve(L, { unitType: AlienType.SCOUT, count: 4, side: -1, baseDelay: 55, wave: W }));
                break;
            case 5:
                allEnemies.push(...spawnFlankTurrets(L, { flankType: AlienType.ASSAULT, baseDelay: 0, wave: W }));
                allEnemies.push(...spawnUTurnDive(L, { unitType: AlienType.SCOUT, count: 5, side: 1, baseDelay: 28, wave: W }));
                break;
            case 6:
                allEnemies.push(...spawnImmelmannLoop(L, { unitType: AlienType.FIGHTER, count: 5, side: 1, baseDelay: 0, wave: W }));
                allEnemies.push(...spawnAlternatingStreams(L, { unitType: AlienType.SCOUT, count: 6, baseDelay: 36, wave: W }));
                break;
            case 7:
                allEnemies.push(...spawnKamikazeRush(L, { pool: [AlienType.SCOUT], count: 7, baseDelay: 0, wave: W }));
                allEnemies.push(...spawnSideScissor(L, { unitType: AlienType.FIGHTER, count: 4, baseDelay: 45, wave: W }));
                break;
            case 8:
                allEnemies.push(...spawnPhalanxWall(L, { frontType: AlienType.REFLECTOR, backType: AlienType.FIGHTER, frontCols: 3, backCols: 3, wave: W }));
                allEnemies.push(...spawnEchelonCascade(L, { unitType: AlienType.SCOUT, count: 5, side: 1, baseDelay: 48, wave: W }));
                break;
            case 9:
                allEnemies.push(...spawnDiamondEscort(L, { leaderType: AlienType.ASSAULT, unitType: AlienType.FIGHTER, baseDelay: 0, wave: W }));
                allEnemies.push(...spawnLowSweep(L, { unitType: AlienType.SCOUT, count: 5, side: 1, baseDelay: 42, wave: W }));
                break;
            case 10:
                allEnemies.push(...spawnSniperBattery(L, { count: 2, baseDelay: 0, wave: W }));
                allEnemies.push(...spawnCobraSCurve(L, { unitType: AlienType.FIGHTER, count: 5, side: -1, baseDelay: 24, wave: W }));
                allEnemies.push(...spawnPincerClamp(L, { pool: [AlienType.SCOUT], perSide: 2, baseDelay: 68, wave: W }));
                break;
            case 11:
                allEnemies.push(...spawnCentralAnchor(L, { heavyType: AlienType.ELITE, baseDelay: 0, wave: W }));
                allEnemies.push(...spawnDoubleHelix(L, { unitType: AlienType.SCOUT, count: 6, baseDelay: 30, wave: W }));
                break;
            case 12:
                allEnemies.push(...spawnCruiserPass(L, { heavyType: AlienType.ELITE, side: 1, baseDelay: 0, wave: W }));
                allEnemies.push(...spawnUTurnDive(L, { unitType: AlienType.FIGHTER, count: 5, side: -1, baseDelay: 26, wave: W }));
                break;
            case 13:
                allEnemies.push(...spawnMineCurtain(L, { unitType: AlienType.ASSAULT, count: 4, baseDelay: 0, wave: W }));
                allEnemies.push(...spawnDeltaDive(L, { leaderType: AlienType.ASSAULT, unitType: AlienType.FIGHTER, baseDelay: 38, wave: W }));
                break;
            case 14:
            default:
                allEnemies.push(...spawnDanmakuFlower(L, { unitType: AlienType.ELITE, side: 1, baseDelay: 0, wave: W }));
                allEnemies.push(...spawnSniperBattery(L, { count: 2, baseDelay: 32, wave: W }));
                allEnemies.push(...spawnImmelmannLoop(L, { unitType: AlienType.FIGHTER, count: 4, side: -1, baseDelay: 62, wave: W }));
                break;
        }
    } else if (L === 2) {
        // Sector 2 — Post-Boss 1 (unlocks MOTHERSHIP, INTERCEPTOR, GUNNER, JELLYFISH, KAMIKAZE, REAR_AMBUSH)
        switch (W) {
            case 1:
                allEnemies.push(...spawnCobraSCurve(L, { pool: [AlienType.SCOUT, AlienType.FIGHTER], count: 6, side: 1, wave: W }));
                allEnemies.push(...spawnSideScissor(L, { unitType: AlienType.FIGHTER, count: 4, baseDelay: 35, wave: W }));
                break;
            case 2:
                allEnemies.push(...spawnDoubleHelix(L, { unitType: AlienType.FIGHTER, count: 6, wave: W }));
                allEnemies.push(...spawnRearAmbush(L, { unitType: AlienType.FIGHTER, count: 4, baseDelay: 48, wave: W }));
                break;
            case 3:
                allEnemies.push(...spawnPincerClamp(L, { pool: [AlienType.FIGHTER, AlienType.INTERCEPTOR], perSide: 3, wave: W }));
                allEnemies.push(...spawnLowSweep(L, { unitType: AlienType.SCOUT, count: 5, side: -1, baseDelay: 40, wave: W }));
                break;
            case 4:
                allEnemies.push(...spawnDeltaDive(L, { leaderType: AlienType.ASSAULT, unitType: AlienType.INTERCEPTOR, wave: W }));
                allEnemies.push(...spawnEchelonCascade(L, { unitType: AlienType.FIGHTER, count: 5, side: -1, baseDelay: 42, wave: W }));
                break;
            case 5:
                allEnemies.push(...spawnFlankTurrets(L, { flankType: AlienType.GUNNER, wave: W }));
                allEnemies.push(...spawnKamikazeRush(L, { pool: [AlienType.KAMIKAZE, AlienType.SCOUT], count: 7, baseDelay: 24, wave: W }));
                break;
            case 6:
                allEnemies.push(...spawnCentralAnchor(L, { heavyType: AlienType.MOTHERSHIP, guards: [AlienType.FIGHTER, AlienType.FIGHTER], wave: W }));
                allEnemies.push(...spawnUTurnDive(L, { unitType: AlienType.SCOUT, count: 5, side: 1, baseDelay: 44, wave: W }));
                break;
            case 7:
                allEnemies.push(...spawnPhalanxWall(L, { frontType: AlienType.ASSAULT, backType: AlienType.SNIPER, frontCols: 3, backCols: 2, wave: W }));
                allEnemies.push(...spawnRearAmbush(L, { unitType: AlienType.INTERCEPTOR, count: 4, baseDelay: 46, wave: W }));
                break;
            case 8:
                allEnemies.push(...spawnFlankTurrets(L, { flankType: AlienType.GUNNER, wave: W }));
                allEnemies.push(...spawnAlternatingStreams(L, { unitType: AlienType.JELLYFISH, count: 6, baseDelay: 28, wave: W }));
                break;
            case 9:
                allEnemies.push(...spawnImmelmannLoop(L, { unitType: AlienType.INTERCEPTOR, count: 5, side: 1, wave: W }));
                allEnemies.push(...spawnMineCurtain(L, { unitType: AlienType.JELLYFISH, count: 4, baseDelay: 35, wave: W }));
                break;
            case 10:
                allEnemies.push(...spawnDiamondEscort(L, { leaderType: AlienType.ELITE, unitType: AlienType.INTERCEPTOR, wave: W }));
                allEnemies.push(...spawnSniperBattery(L, { count: 2, baseDelay: 36, wave: W }));
                break;
            case 11:
                allEnemies.push(...spawnCruiserPass(L, { heavyType: AlienType.MOTHERSHIP, side: -1, wave: W }));
                allEnemies.push(...spawnCobraSCurve(L, { unitType: AlienType.INTERCEPTOR, count: 5, side: 1, baseDelay: 28, wave: W }));
                break;
            case 12:
                allEnemies.push(...spawnDanmakuFlower(L, { unitType: AlienType.ELITE, side: -1, wave: W }));
                allEnemies.push(...spawnKamikazeRush(L, { pool: [AlienType.KAMIKAZE, AlienType.SCOUT], count: 6, baseDelay: 34, wave: W }));
                break;
            case 13:
                allEnemies.push(...spawnSniperBattery(L, { count: 2, wave: W }));
                allEnemies.push(...spawnDoubleHelix(L, { unitType: AlienType.INTERCEPTOR, count: 6, baseDelay: 26, wave: W }));
                allEnemies.push(...spawnRearAmbush(L, { unitType: AlienType.INTERCEPTOR, count: 4, baseDelay: 70, wave: W }));
                break;
            case 14:
            default:
                allEnemies.push(...spawnCentralAnchor(L, { heavyType: AlienType.MOTHERSHIP, guards: [AlienType.REFLECTOR, AlienType.REFLECTOR], wave: W }));
                allEnemies.push(...spawnDeltaDive(L, { leaderType: AlienType.ASSAULT, unitType: AlienType.INTERCEPTOR, baseDelay: 36, wave: W }));
                break;
        }
    } else if (L === 3) {
        // Sector 3 — Post-Boss 2 (unlocks ARTILLERY, BEAM_CORVETTE, MINELAYER, UFO)
        switch (W) {
            case 1:
                allEnemies.push(...spawnCobraSCurve(L, { pool: [AlienType.FIGHTER, AlienType.INTERCEPTOR], count: 6, side: 1, wave: W }));
                allEnemies.push(...spawnRearAmbush(L, { unitType: AlienType.INTERCEPTOR, count: 4, baseDelay: 42, wave: W }));
                break;
            case 2:
                allEnemies.push(...spawnDoubleHelix(L, { unitType: AlienType.INTERCEPTOR, count: 6, wave: W }));
                allEnemies.push(...spawnLowSweep(L, { unitType: AlienType.FIGHTER, count: 5, side: 1, baseDelay: 36, wave: W }));
                break;
            case 3:
                allEnemies.push(...spawnPincerClamp(L, { pool: [AlienType.INTERCEPTOR, AlienType.JELLYFISH], perSide: 3, wave: W }));
                allEnemies.push(...spawnUTurnDive(L, { unitType: AlienType.INTERCEPTOR, count: 5, side: -1, baseDelay: 38, wave: W }));
                break;
            case 4:
                allEnemies.push(...spawnMineCurtain(L, { unitType: AlienType.MINELAYER, count: 4, wave: W }));
                allEnemies.push(...spawnPhalanxWall(L, { frontType: AlienType.ASSAULT, backType: AlienType.MINELAYER, frontCols: 3, backCols: 2, baseDelay: 35, wave: W }));
                break;
            case 5:
                allEnemies.push(...spawnFlankTurrets(L, { flankType: AlienType.BEAM_CORVETTE, wave: W }));
                allEnemies.push(...spawnSideScissor(L, { unitType: AlienType.INTERCEPTOR, count: 6, baseDelay: 30, wave: W }));
                break;
            case 6:
                allEnemies.push(...spawnCentralAnchor(L, { heavyType: AlienType.ARTILLERY, guards: [AlienType.REFLECTOR, AlienType.REFLECTOR], wave: W }));
                allEnemies.push(...spawnEchelonCascade(L, { unitType: AlienType.INTERCEPTOR, count: 5, side: 1, baseDelay: 36, wave: W }));
                break;
            case 7:
                allEnemies.push(...spawnDeltaDive(L, { leaderType: AlienType.ELITE, unitType: AlienType.INTERCEPTOR, wave: W }));
                allEnemies.push(...spawnSniperBattery(L, { count: 3, baseDelay: 34, wave: W }));
                break;
            case 8:
                allEnemies.push(...spawnFlankTurrets(L, { flankType: AlienType.BEAM_CORVETTE, wave: W }));
                allEnemies.push(...spawnImmelmannLoop(L, { unitType: AlienType.INTERCEPTOR, count: 5, side: -1, baseDelay: 28, wave: W }));
                break;
            case 9:
                allEnemies.push(...spawnCruiserPass(L, { heavyType: AlienType.MOTHERSHIP, side: 1, wave: W }));
                allEnemies.push(...spawnRearAmbush(L, { unitType: AlienType.INTERCEPTOR, count: 6, baseDelay: 42, wave: W }));
                break;
            case 10:
                allEnemies.push(...spawnPhalanxWall(L, { frontType: AlienType.REFLECTOR, backTypes: [AlienType.MINELAYER, AlienType.SNIPER], frontCols: 3, backCols: 2, wave: W }));
                allEnemies.push(...spawnAlternatingStreams(L, { unitType: AlienType.INTERCEPTOR, count: 6, baseDelay: 36, wave: W }));
                break;
            case 11:
                allEnemies.push(...spawnCentralAnchor(L, { heavyType: AlienType.ARTILLERY, guards: [AlienType.BEAM_CORVETTE, AlienType.BEAM_CORVETTE], wave: W }));
                allEnemies.push(...spawnKamikazeRush(L, { pool: [AlienType.KAMIKAZE, AlienType.SCOUT], count: 6, baseDelay: 40, wave: W }));
                break;
            case 12:
                allEnemies.push(...spawnDiamondEscort(L, { leaderType: AlienType.ELITE, unitType: AlienType.INTERCEPTOR, wave: W }));
                allEnemies.push(...spawnMineCurtain(L, { unitType: AlienType.MINELAYER, count: 4, baseDelay: 36, wave: W }));
                break;
            case 13:
                allEnemies.push(...spawnDanmakuFlower(L, { unitType: AlienType.ELITE, side: 1, wave: W }));
                allEnemies.push(...spawnPincerClamp(L, { pool: [AlienType.INTERCEPTOR], perSide: 3, baseDelay: 26, wave: W }));
                allEnemies.push(...spawnRearAmbush(L, { unitType: AlienType.INTERCEPTOR, count: 4, baseDelay: 68, wave: W }));
                break;
            case 14:
            default:
                allEnemies.push(...spawnCentralAnchor(L, { heavyType: AlienType.ARTILLERY, guards: [AlienType.REFLECTOR, AlienType.REFLECTOR], wave: W }));
                allEnemies.push(...spawnDeltaDive(L, { leaderType: AlienType.ELITE, unitType: AlienType.INTERCEPTOR, baseDelay: 32, wave: W }));
                allEnemies.push(...spawnKamikazeRush(L, { pool: [AlienType.KAMIKAZE, AlienType.SCOUT], count: 6, baseDelay: 68, wave: W }));
                break;
        }
    } else {
        // Sector 4+ — Veteran mixed Raiden choreography (unlocks MINI_DREADNOUGHT, max 1 mini-boss anchor per wave)
        switch (W) {
            case 1:
                allEnemies.push(...spawnCobraSCurve(L, { pool: [AlienType.INTERCEPTOR, AlienType.JELLYFISH], count: 7, side: 1, wave: W }));
                allEnemies.push(...spawnRearAmbush(L, { unitType: AlienType.INTERCEPTOR, count: 4, baseDelay: 40, wave: W }));
                break;
            case 2:
                allEnemies.push(...spawnDoubleHelix(L, { unitType: AlienType.INTERCEPTOR, count: 8, wave: W }));
                allEnemies.push(...spawnSideScissor(L, { unitType: AlienType.JELLYFISH, count: 4, baseDelay: 36, wave: W }));
                break;
            case 3:
                allEnemies.push(...spawnPincerClamp(L, { pool: [AlienType.INTERCEPTOR], perSide: 3, wave: W }));
                allEnemies.push(...spawnMineCurtain(L, { unitType: AlienType.MINELAYER, count: 4, baseDelay: 32, wave: W }));
                break;
            case 4:
                allEnemies.push(...spawnDeltaDive(L, { leaderType: AlienType.ELITE, unitType: AlienType.INTERCEPTOR, wave: W }));
                allEnemies.push(...spawnImmelmannLoop(L, { unitType: AlienType.INTERCEPTOR, count: 5, side: 1, baseDelay: 38, wave: W }));
                break;
            case 5:
                allEnemies.push(...spawnFlankTurrets(L, { flankType: AlienType.BEAM_CORVETTE, wave: W }));
                allEnemies.push(...spawnKamikazeRush(L, { pool: [AlienType.KAMIKAZE, AlienType.SCOUT], count: 8, baseDelay: 24, wave: W }));
                break;
            case 6:
                allEnemies.push(...spawnCentralAnchor(L, { heavyType: AlienType.MINI_DREADNOUGHT, guards: [AlienType.REFLECTOR, AlienType.REFLECTOR], wave: W }));
                allEnemies.push(...spawnLowSweep(L, { unitType: AlienType.INTERCEPTOR, count: 5, side: -1, baseDelay: 42, wave: W }));
                break;
            case 7:
                allEnemies.push(...spawnCruiserPass(L, { heavyType: AlienType.MOTHERSHIP, side: 1, wave: W }));
                allEnemies.push(...spawnMineCurtain(L, { unitType: AlienType.MINELAYER, count: 4, baseDelay: 30, wave: W }));
                break;
            case 8:
                allEnemies.push(...spawnFlankTurrets(L, { flankType: AlienType.BEAM_CORVETTE, wave: W }));
                allEnemies.push(...spawnUTurnDive(L, { unitType: AlienType.INTERCEPTOR, count: 6, side: 1, baseDelay: 28, wave: W }));
                break;
            case 9:
                allEnemies.push(...spawnCentralAnchor(L, { heavyType: AlienType.ARTILLERY, guards: [AlienType.SNIPER, AlienType.SNIPER], wave: W }));
                allEnemies.push(...spawnEchelonCascade(L, { unitType: AlienType.INTERCEPTOR, count: 6, side: -1, baseDelay: 34, wave: W }));
                break;
            case 10:
                allEnemies.push(...spawnCruiserPass(L, { heavyType: AlienType.MINI_DREADNOUGHT, side: -1, wave: W }));
                allEnemies.push(...spawnPincerClamp(L, { pool: [AlienType.INTERCEPTOR], perSide: 3, baseDelay: 32, wave: W }));
                break;
            case 11:
                allEnemies.push(...spawnDiamondEscort(L, { leaderType: AlienType.ELITE, unitType: AlienType.INTERCEPTOR, wave: W }));
                allEnemies.push(...spawnSniperBattery(L, { count: 3, baseDelay: 34, wave: W }));
                allEnemies.push(...spawnRearAmbush(L, { unitType: AlienType.INTERCEPTOR, count: 4, baseDelay: 68, wave: W }));
                break;
            case 12:
                allEnemies.push(...spawnCentralAnchor(L, { heavyType: L % 2 === 0 ? AlienType.MOTHERSHIP : AlienType.ARTILLERY, guards: [AlienType.REFLECTOR, AlienType.REFLECTOR], wave: W }));
                allEnemies.push(...spawnAlternatingStreams(L, { unitType: AlienType.INTERCEPTOR, count: 6, baseDelay: 30, wave: W }));
                break;
            case 13:
                allEnemies.push(...spawnDanmakuFlower(L, { unitType: AlienType.ELITE, side: 1, wave: W }));
                allEnemies.push(...spawnFlankTurrets(L, { flankType: AlienType.BEAM_CORVETTE, baseDelay: 28, wave: W }));
                allEnemies.push(...spawnRearAmbush(L, { unitType: AlienType.INTERCEPTOR, count: 6, baseDelay: 64, wave: W }));
                break;
            case 14:
            default:
                allEnemies.push(...spawnCentralAnchor(L, { heavyType: AlienType.MINI_DREADNOUGHT, guards: [AlienType.REFLECTOR, AlienType.REFLECTOR], wave: W }));
                allEnemies.push(...spawnDeltaDive(L, { leaderType: AlienType.ELITE, unitType: AlienType.INTERCEPTOR, baseDelay: 32, wave: W }));
                allEnemies.push(...spawnKamikazeRush(L, { pool: [AlienType.KAMIKAZE, AlienType.SCOUT], count: 7, baseDelay: 66, wave: W }));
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
