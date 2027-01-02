
import { GameConfig, AlienType, AlienConfig, BulletVariant, PowerUpType, MissileSize, PowerUpCategory } from './types';
export { PALETTES } from './constants/palettes';

export const CANVAS_WIDTH = 1000;
export const CANVAS_HEIGHT = 820;

// --- CENTRALIZED BALANCING CONFIGURATION ---

export const PLAYER_BALANCE = {
    SPEED: 5.4,
    MAX_HP: 500,
    INITIAL_SHIELD: 100,
    HITBOX: {
        X_REDUCTION: 0.42, // Fair-play Raiden cockpit hitbox
        Y_REDUCTION: 0.36
    },
    SHIELD: {
        MAX_ENERGY: 100,
        DRAIN_RATE: 0.5,
        REGEN_RATE: 0.025,
        REGEN_BONUS: 0.005,
        RADIUS_MULT: 1.5, // Visual size relative to ship width
        HEAL_ON_DEFLECT: 5
    }
};

export const MAX_WEAPON_LEVEL = 5;
export const OVERCAP_SCORE_BONUS = 250;
export const OVERCAP_HP_BONUS = 50;

export const WEAPON_BALANCE = {
    MAX_LEVEL: MAX_WEAPON_LEVEL,
    // BEAM (Primary - Precision)
    BEAM: {
        DAMAGE: 1.6,
        SPEED: 9.5,
        // Cooldowns per level: [Lvl 0..Lvl 5]
        COOLDOWNS: [18, 16, 14, 13, 11, 10],
        PROJECTILES: [1, 1, 2, 2, 3, 4]
    },
    // SPREAD (Crowd Control)
    SPREAD: {
        DAMAGE: 0.65,
        SPEED: 8.8,
        COOLDOWN: 19,
        MAX_PAIRS: 5,
        BASE_ANGLE: 0.22,
        ANGLE_INCREMENT: 0.10
    },
    // FLAME (Close Range DPS ~170px)
    FLAME: {
        DAMAGE: 0.35,
        COOLDOWN: 5,
        PROJECTILES: [0, 1, 2, 2, 3, 4],
        BURN_DAMAGE: 0.06,
        BURN_DURATION: 75,
        SPEED_MIN: 7.0,
        SPEED_VAR: 2.0,
        LIFE: 1.0,
        LIFETIME_DECAY: 0.05
    },
    // SIDEWINDER (Flank / Guided)
    SIDEWINDER: {
        DAMAGE: 1.4,
        // Cooldowns for [Lvl 1..Lvl 5]
        COOLDOWNS: [34, 30, 26, 22, 20],
        PROJECTILES: [0, 2, 2, 4, 4, 4],
        SPEED_Y_BASE: -2.2, // Upward trajectory
        WIDTH_OSC: 4        // Oscillation magnitude
    },
    // MISSILE (Burst AoE)
    MISSILE: {
        RELOAD_TIME: 240, // Frames (4 seconds at 60fps)
        BLAST_DURATION: 0.02, // Fade speed (~50f)
        BLAST_DAMAGE_INTERVAL: 10,
        BLAST_MAX_TICKS: 5,
        STATS: {
            SMALL: { width: 7, height: 14, radius: 35, damage: 3.0, color: '#fca5a5' },
            MEDIUM: { width: 11, height: 17, radius: 48, damage: 5.0, color: '#ef4444' },
            LARGE: { width: 15, height: 18, radius: 68, damage: 7.5, color: '#991b1b' }
        } as Record<MissileSize, { width: number, height: number, radius: number, damage: number, color: string }>
    }
};

export const ENEMY_BALANCE = {
    BASE_SPEED: 0.95,
    BULLET_SPEED: 5.8,
    ALIEN_HITBOX: {
        SMALL_REDUCTION: 0.28,
        LARGE_REDUCTION: 0.16,
        DEFAULT_REDUCTION: 0.22
    }
};

export const POWERUP_BALANCE = {
    SPEED: 0.6,
    CHANCE: 0.02,
    CYCLE_TIME: 240,
    DURATION: 900,
    REPAIR_AMOUNT: 150
};

// --- LEGACY EXPORTS (Kept for compatibility, mapped to new structures) ---

export const CONFIG: GameConfig = {
  width: CANVAS_WIDTH,
  height: CANVAS_HEIGHT,
  playerSpeed: PLAYER_BALANCE.SPEED, 
  bulletSpeed: WEAPON_BALANCE.BEAM.SPEED, 
  alienBaseSpeed: ENEMY_BALANCE.BASE_SPEED, 
};

export const PLAYER_MAX_HP = PLAYER_BALANCE.MAX_HP; 
export const REPAIR_AMOUNT = POWERUP_BALANCE.REPAIR_AMOUNT; 

export const WEAPON_DAMAGE = {
    BEAM: WEAPON_BALANCE.BEAM.DAMAGE,
    SPREAD: WEAPON_BALANCE.SPREAD.DAMAGE,
    SIDEWINDER: WEAPON_BALANCE.SIDEWINDER.DAMAGE,
    FLAME: WEAPON_BALANCE.FLAME.DAMAGE
};

export const SHIELD_MAX_ENERGY = PLAYER_BALANCE.SHIELD.MAX_ENERGY;
export const SHIELD_DRAIN_RATE = PLAYER_BALANCE.SHIELD.DRAIN_RATE; 
export const SHIELD_REGEN_RATE = PLAYER_BALANCE.SHIELD.REGEN_RATE; 
export const SHIELD_REGEN_BONUS = PLAYER_BALANCE.SHIELD.REGEN_BONUS; 

export const MISSILE_RELOAD_TIME = WEAPON_BALANCE.MISSILE.RELOAD_TIME; 
export const BLAST_DAMAGE_INTERVAL = WEAPON_BALANCE.MISSILE.BLAST_DAMAGE_INTERVAL; 
export const MISSILE_BLAST_DURATION = WEAPON_BALANCE.MISSILE.BLAST_DURATION; 
export const MISSILE_STATS = WEAPON_BALANCE.MISSILE.STATS;

// Sniper Timing (Frames at 60fps)
export const SNIPER_AIM_DURATION = 75; 
export const SNIPER_LOCK_DURATION = 28;  
export const SNIPER_COOLDOWN = 135;      

// Damage Config
export const DAMAGE_VALUES: Record<string, number> = {
    'ENEMY_NORMAL': 10,
    'ENEMY_FAST': 12,
    'ENEMY_HEAVY': 18,
    'ENEMY_SNIPER': 25,
    'ENEMY_DESTRUCTIBLE': 15,
    'ENEMY_HOMING': 18,
    'ENEMY_GALAXY': 15,
    'ENEMY_POD': 12,
    'ENEMY_WAVE': 12,
    'ENEMY_BOOMERANG': 14,
    'ENEMY_PLASMA_RING': 16,
    'ENEMY_STASIS': 10,
    'UFO_BEAM': 3, 
    'BOSS': 22,
    'KAMIKAZE_COLLISION': 40,
    'DEFAULT_COLLISION': 20
};

// Difficulty Scaling (Section A.1)
export const DIFFICULTY_SCALE = {
  speedMultiplier: 0.08,
  speedCap: 1.65,
  bulletSpeedMultiplier: 0.06,
  bulletSpeedCap: 1.50,
  fireCooldownReduction: 0.07,
  fireCooldownMin: 0.60,
  fireRateMultiplier: 1.07,
  hpLevelMultiplier: 0.35,
  hpWaveMultiplier: 0.04,
  hpCap: 5.0,
  bossHpLevelMultiplier: 0.45,
  hpMultiplier: 0.35,
  spawnRateReduction: 25,
  levelBonus: 500
};

export const getScaledEnemyHp = (baseHp: number, level: number, wave: number = 1): number => {
    const l = Math.max(1, level);
    const w = Math.max(1, wave);
    const mult = Math.min(DIFFICULTY_SCALE.hpCap, 1 + DIFFICULTY_SCALE.hpLevelMultiplier * (l - 1) + DIFFICULTY_SCALE.hpWaveMultiplier * (w - 1));
    return Math.max(1, Math.round(baseHp * mult));
};

export const getScaledBossHp = (baseBossHp: number, level: number): number => {
    const l = Math.max(1, level);
    return Math.round(baseBossHp * (1 + DIFFICULTY_SCALE.bossHpLevelMultiplier * (l - 1)));
};

export const getEnemySpeedMultiplier = (level: number): number => {
    const l = Math.max(1, level);
    return Math.min(DIFFICULTY_SCALE.speedCap, 1 + DIFFICULTY_SCALE.speedMultiplier * (l - 1));
};

export const getEnemyBulletSpeedMultiplier = (level: number): number => {
    const l = Math.max(1, level);
    return Math.min(DIFFICULTY_SCALE.bulletSpeedCap, 1 + DIFFICULTY_SCALE.bulletSpeedMultiplier * (l - 1));
};

export const getEnemyFireCooldownMultiplier = (level: number): number => {
    const l = Math.max(1, level);
    return Math.max(DIFFICULTY_SCALE.fireCooldownMin, 1 - DIFFICULTY_SCALE.fireCooldownReduction * (l - 1));
};

export const getWaveInterval = (level: number): number => {
    const l = Math.max(1, level);
    return Math.max(WAVE_CONFIG.minInterval, WAVE_CONFIG.baseInterval - DIFFICULTY_SCALE.spawnRateReduction * (l - 1));
};

export const getWaveFreezeThreshold = (level: number): number => {
    const l = Math.max(1, level);
    return 14 + 2 * l;
};

export const WAVE_CONFIG = {
  baseInterval: 360, // 6.0 Seconds (60fps) — readable arcade tempo
  minInterval: 150,  // Minimum 2.5 Seconds cap
  emptyClearInterval: 45, // 0.75 Seconds when screen cleared
  wavesPerLevel: 15, 
  maxAliensBase: 14,  
  maxAliensInc: 2    
};

export const BOSS_SCORE_THRESHOLD = 9999999; 

export const PLAYER_SIZE = { width: 64, height: 64 };
export const ALIEN_SIZE = { width: 68, height: 68 };
export const INTERCEPTOR_SIZE = { width: 74, height: 68 };
export const BEAM_CORVETTE_SIZE = { width: 92, height: 84 };
export const MINELAYER_SIZE = { width: 84, height: 78 };
export const GUNNER_SIZE = { width: 90, height: 78 }; 
export const ARTILLERY_SIZE = { width: 112, height: 94 }; 
export const ELITE_SIZE = { width: 108, height: 108 };
export const MOTHERSHIP_SIZE = { width: 160, height: 98 }; 
export const MINI_DREADNOUGHT_SIZE = { width: 144, height: 120 };
export const KAMIKAZE_SIZE = { width: 46, height: 46 }; 
export const SUPREME_ARTILLERY_SIZE = { width: 196, height: 156 };
export const SUPREME_MOTHERSHIP_SIZE = { width: 220, height: 132 };
export const BOSS_SIZE = { width: 224, height: 186 };
export const UFO_SIZE = { width: 100, height: 54 };
export const BULLET_SIZE = { width: 6, height: 16 };
export const BULLET_HOMING_SPEED = 2.5;

export const POWERUP_SIZE = { width: 40, height: 40 };
export const POWERUP_SPEED = POWERUP_BALANCE.SPEED; 
export const POWERUP_CHANCE = POWERUP_BALANCE.CHANCE; 
export const POWERUP_CYCLE_TIME = POWERUP_BALANCE.CYCLE_TIME; 

export const POWERUP_CYCLES: Record<PowerUpCategory, PowerUpType[]> = {
    PRIMARY: [
        PowerUpType.BEAM_GUN,
        PowerUpType.SPREAD_GUN,
        PowerUpType.MISSILE_PACK
    ],
    SECONDARY: [
        PowerUpType.FLAME_THROWER,
        PowerUpType.SIDEWINDER
    ],
    SUPPORT: [
        PowerUpType.REPAIR_KIT,
        PowerUpType.SHIELD_REFILL
    ]
};

export const ALIEN_CONFIGS: Record<AlienType, AlienConfig> = {
  [AlienType.SCOUT]: { hp: 2, score: 50, color: '#d946ef', speed: 1.65, bulletSpeed: 3.1, fireChance: 0.005 }, 
  [AlienType.FIGHTER]: { hp: 3, score: 100, color: '#22d3ee', speed: 1.55, bulletSpeed: 3.5, fireChance: 0.007 },
  [AlienType.INTERCEPTOR]: { hp: 4, score: 250, color: '#ec4899', speed: 2.15, bulletSpeed: 4.8, fireChance: 0.009 },
  [AlienType.ASSAULT]: { hp: 6, score: 200, color: '#a3e635', speed: 1.15, bulletSpeed: 2.9, fireChance: 0.006, damagedColor: '#fef08a' },
  [AlienType.REFLECTOR]: { hp: 5, score: 300, color: '#94a3b8', speed: 1.05, bulletSpeed: 2.6, fireChance: 0.006, shieldHp: 5 },
  [AlienType.GUNNER]: { hp: 22, score: 800, color: '#f97316', speed: 0.95, bulletSpeed: 4.4, fireChance: 0.007 }, 
  [AlienType.SNIPER]: { hp: 4, score: 400, color: '#7c3aed', speed: 1.35, bulletSpeed: 11.0, fireChance: 0.0 }, 
  [AlienType.BEAM_CORVETTE]: { hp: 14, score: 650, color: '#ef4444', speed: 1.05, bulletSpeed: 0, fireChance: 0 },
  [AlienType.MINELAYER]: { hp: 12, score: 550, color: '#fbbf24', speed: 0.95, bulletSpeed: 0.9, fireChance: 0 },
  [AlienType.ELITE]: { hp: 28, score: 1000, color: '#facc15', speed: 1.10, bulletSpeed: 3.2, fireChance: 0.008, damagedColor: '#fca5a5' },
  
  [AlienType.MOTHERSHIP]: { hp: 60, score: 2000, color: '#a855f7', speed: 0.65, bulletSpeed: 2.1, fireChance: 0 }, 
  [AlienType.ARTILLERY]: { hp: 55, score: 1500, color: '#10b981', speed: 0.65, bulletSpeed: 2.6, fireChance: 0.005 },
  [AlienType.MINI_DREADNOUGHT]: { hp: 85, score: 2500, color: '#ea580c', speed: 0.60, bulletSpeed: 4.4, fireChance: 0 },
  
  [AlienType.SUPREME_MOTHERSHIP]: { hp: 280, score: 5000, color: '#a855f7', speed: 0.45, bulletSpeed: 2.0, fireChance: 0.02 }, 
  [AlienType.SUPREME_ARTILLERY]: { hp: 317, score: 6000, color: '#059669', speed: 0.45, bulletSpeed: 2.7, fireChance: 0.01 }, 
  [AlienType.BOSS]: { hp: 379, score: 10000, color: '#ea580c', speed: 0.45, bulletSpeed: 4.4, fireChance: 0.08, damagedColor: '#fbbf24' },

  [AlienType.KAMIKAZE]: { hp: 1, score: 50, color: '#ef4444', speed: 2.8, bulletSpeed: 0, fireChance: 0 }, 
  [AlienType.JELLYFISH]: { hp: 5, score: 500, color: '#e879f9', speed: 1.05, bulletSpeed: 2.2, fireChance: 0.006 },
  [AlienType.UFO]: { hp: 15, score: 1000, color: '#06b6d4', speed: 1.6, bulletSpeed: 0, fireChance: 0 },
};

export const COLORS = {
  bullet: '#22d3ee',
  enemyBullet: '#4ade80',
  enemyBulletFast: '#ec4899',
  enemyBulletHeavy: '#fbbf24',
  enemyBulletSniper: '#ef4444',
  enemyBulletDestructible: '#fbbf24', 
  enemyBulletWave: '#2dd4bf',
  enemyBulletBoomerang: '#f59e0b',
  enemyBulletPlasmaRing: '#fb7185',
  enemyBulletStasis: '#38bdf8',
  text: '#ffffff',
  powerupBeam: '#22d3ee',    
  powerupSpread: '#facc15',  
  powerupMissile: '#ef4444', 
  powerupShield: '#06b6d4',
  powerupFlame: '#f97316', 
  powerupSidewinder: '#c084fc', 
  powerupRepair: '#22c55e', 
  shieldAura: '#06b6d4',
  bombFlash: '#f0f9ff'
};
