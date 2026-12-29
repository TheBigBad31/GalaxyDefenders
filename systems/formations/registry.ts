import { Alien } from '../../types';
import { SquadronPatternId } from '../paths/types';
import {
    spawnCobraSCurve,
    spawnDoubleHelix,
    spawnImmelmannLoop,
    spawnLowSweep,
    spawnSideScissor,
    spawnUTurnDive
} from './trains';
import {
    spawnAlternatingStreams,
    spawnDeltaDive,
    spawnDiamondEscort,
    spawnEchelonCascade,
    spawnPhalanxWall,
    spawnPincerClamp
} from './geometric';
import {
    spawnCentralAnchor,
    spawnCruiserPass,
    spawnFlankTurrets,
    spawnSniperBattery
} from './anchors';
import {
    spawnDanmakuFlower,
    spawnKamikazeRush,
    spawnMineCurtain,
    spawnRearAmbush
} from './special';

export const ALL_SQUADRON_PATTERN_IDS: readonly SquadronPatternId[] = [
    // A. Trains & Courbes (1-6)
    'COBRA_S_CURVE',
    'DOUBLE_HELIX',
    'U_TURN_DIVE',
    'IMMELMANN_LOOP',
    'SIDE_SCISSOR',
    'LOW_SWEEP',
    // B. Formations géométriques (7-12)
    'DELTA_DIVE',
    'PHALANX_WALL',
    'PINCER_CLAMP',
    'ECHELON_CASCADE',
    'DIAMOND_ESCORT',
    'ALTERNATING_STREAMS',
    // C. Unités lourdes « Anchor » (13-16)
    'CENTRAL_ANCHOR',
    'FLANK_TURRETS',
    'CRUISER_PASS',
    'SNIPER_BATTERY',
    // D. Pression & Spécial (17-20)
    'KAMIKAZE_RUSH',
    'MINE_CURTAIN',
    'DANMAKU_FLOWER',
    'REAR_AMBUSH'
] as const;

export type PatternSpawner = (level: number, opts?: Record<string, any>) => Alien[];

export const SQUADRON_PATTERN_SPAWNERS: Record<SquadronPatternId, PatternSpawner> = {
    COBRA_S_CURVE: spawnCobraSCurve,
    DOUBLE_HELIX: spawnDoubleHelix,
    U_TURN_DIVE: spawnUTurnDive,
    IMMELMANN_LOOP: spawnImmelmannLoop,
    SIDE_SCISSOR: spawnSideScissor,
    LOW_SWEEP: spawnLowSweep,
    DELTA_DIVE: spawnDeltaDive,
    PHALANX_WALL: spawnPhalanxWall,
    PINCER_CLAMP: spawnPincerClamp,
    ECHELON_CASCADE: spawnEchelonCascade,
    DIAMOND_ESCORT: spawnDiamondEscort,
    ALTERNATING_STREAMS: spawnAlternatingStreams,
    CENTRAL_ANCHOR: spawnCentralAnchor,
    FLANK_TURRETS: spawnFlankTurrets,
    CRUISER_PASS: spawnCruiserPass,
    SNIPER_BATTERY: spawnSniperBattery,
    KAMIKAZE_RUSH: spawnKamikazeRush,
    MINE_CURTAIN: spawnMineCurtain,
    DANMAKU_FLOWER: spawnDanmakuFlower,
    REAR_AMBUSH: spawnRearAmbush
};

export const spawnSquadronPattern = (
    patternId: SquadronPatternId,
    level: number,
    opts?: Record<string, any>
): Alien[] => {
    return SQUADRON_PATTERN_SPAWNERS[patternId](level, opts);
};
