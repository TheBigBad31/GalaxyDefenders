import { describe, it, expect, vi } from 'vitest';
import {
    Alien,
    AlienType,
    BlastZone,
    Bullet,
    MovementType,
    Player,
    PowerUpType
} from '../../types';
import {
    ALIEN_CONFIGS,
    ALIEN_SIZE,
    ARTILLERY_SIZE,
    BEAM_CORVETTE_SIZE,
    BOSS_SIZE,
    CANVAS_HEIGHT,
    CANVAS_WIDTH,
    COLORS,
    ELITE_SIZE,
    GUNNER_SIZE,
    INTERCEPTOR_SIZE,
    MAX_WEAPON_LEVEL,
    MINI_DREADNOUGHT_SIZE,
    MINELAYER_SIZE,
    MOTHERSHIP_SIZE,
    OVERCAP_HP_BONUS,
    OVERCAP_SCORE_BONUS,
    PLAYER_BALANCE,
    SUPREME_ARTILLERY_SIZE,
    SUPREME_MOTHERSHIP_SIZE,
    WAVE_CONFIG,
    WEAPON_BALANCE,
    getEnemyBulletSpeedMultiplier,
    getEnemyFireCooldownMultiplier,
    getEnemySpeedMultiplier,
    getScaledBossHp,
    getScaledEnemyHp,
    getWaveFreezeThreshold,
    getWaveInterval
} from '../../constants';
import { SHIPS } from '../../constants/ships';
import { spawnWaveEnemies, getBossTypeForLevel } from '../spawning/waveManager';
import { spawnPhalanx } from '../formations/phalanx';
import { spawnStrikeWing } from '../formations/strikeWing';
import { spawnHeavyEscort } from '../formations/heavyEscort';
import { spawnPincer } from '../formations/pincer';
import { createAlien } from '../formations/utils';
import { AlienFactory } from '../aliens/factory';
import { AlienEntity } from '../aliens/entity';
import { KAMIKAZE_DASH_SPEED, KAMIKAZE_TELEGRAPH_FRAMES } from '../aliens/kamikaze';
import { updateEnemyBullet } from '../bullets/enemy';
import { getHitbox, getPlayerShieldRadius } from '../collisions/utils';
import { applyWeaponUpgrade } from '../collisions/powerups';
import { handleBlastZones } from '../collisions/blast';
import { handleShipCollisions } from '../collisions/ships';
import { SpatialGrid } from '../collisions/SpatialGrid';

const makePlayer = (overrides: Partial<Player> = {}): Player => ({
    id: 'player',
    shipId: 'MATTEWS',
    pos: { x: 400, y: 500 },
    width: 64,
    height: 64,
    color: '#ef4444',
    active: true,
    velocity: 1.0,
    beamTimer: 0,
    spreadTimer: 0,
    flameTimer: 0,
    sidewinderTimer: 0,
    beamLevel: 0,
    spreadLevel: 0,
    flameLevel: 0,
    sidewinderLevel: 0,
    missileLevel: 0,
    missileCooldown: 0,
    lean: 0,
    missileSequenceActive: false,
    missileWaveStep: 0,
    missileWaveTimer: 0,
    hp: 400,
    maxHp: 520,
    shieldEnergy: 100,
    maxShieldEnergy: 100,
    shieldRegenRate: 0.025,
    isShielding: false,
    ...overrides
});

const makeAlienProps = (type: AlienType, overrides: Partial<Alien> = {}): Alien => {
    const cfg = ALIEN_CONFIGS[type];
    return {
        id: `test-${type}`,
        pos: { x: 380, y: 120 },
        width: 48,
        height: 44,
        color: cfg.color,
        active: true,
        type,
        scoreValue: cfg.score,
        hp: cfg.hp,
        maxHp: cfg.hp,
        movementType: MovementType.HOVER,
        startX: 380,
        timeOffset: 0,
        vy: cfg.speed ?? 0.3,
        ...overrides
    };
};

describe('Section A — Scaling Curves & Wave Progression (W1–W15)', () => {
    it('computes non-boss HP, boss HP, speeds, cooldowns, and wave timers per spec', () => {
        // Non-boss HP: round(baseHp * min(5.0, 1 + 0.35*(L-1) + 0.04*(W-1)))
        expect(getScaledEnemyHp(10, 1, 1)).toBe(10);
        expect(getScaledEnemyHp(10, 1, 15)).toBe(Math.round(10 * 1.56));
        expect(getScaledEnemyHp(10, 2, 1)).toBe(Math.round(10 * 1.35));
        expect(getScaledEnemyHp(10, 20, 15)).toBe(50); // capped at x5.0

        // Boss W15 HP: 280 (L1) / 460 (L2) / 720 (L3)
        expect(getScaledBossHp(ALIEN_CONFIGS[AlienType.SUPREME_MOTHERSHIP].hp, 1)).toBe(280);
        expect(getScaledBossHp(ALIEN_CONFIGS[AlienType.SUPREME_ARTILLERY].hp, 2)).toBe(460);
        expect(getScaledBossHp(ALIEN_CONFIGS[AlienType.BOSS].hp, 3)).toBe(720);

        // Speed & cooldown caps
        expect(getEnemySpeedMultiplier(1)).toBe(1.0);
        expect(getEnemySpeedMultiplier(20)).toBe(1.65);
        expect(getEnemyBulletSpeedMultiplier(1)).toBe(1.0);
        expect(getEnemyBulletSpeedMultiplier(20)).toBe(1.50);
        expect(getEnemyFireCooldownMultiplier(1)).toBe(1.0);
        expect(getEnemyFireCooldownMultiplier(20)).toBe(0.60);

        // Wave interval & freeze threshold (readable arcade tempo)
        expect(getWaveInterval(1)).toBe(360);
        expect(getWaveInterval(2)).toBe(335);
        expect(getWaveInterval(30)).toBe(150);
        expect(WAVE_CONFIG.emptyClearInterval).toBe(45);
        expect(getWaveFreezeThreshold(1)).toBe(16);
        expect(getWaveFreezeThreshold(3)).toBe(20);
    });

    it('places SNIPER in the back row (smaller y) in phalanx formation', () => {
        const squad = spawnPhalanx(1, 0, {
            frontType: AlienType.ASSAULT,
            backType: AlienType.SNIPER,
            frontCols: 3,
            backCols: 2
        });
        const assaults = squad.filter(a => a.type === AlienType.ASSAULT);
        const snipers = squad.filter(a => a.type === AlienType.SNIPER);
        expect(assaults.length).toBe(3);
        expect(snipers.length).toBe(2);
        // Back row has smaller Y (further from player at bottom)
        for (const s of snipers) {
            for (const a of assaults) {
                expect(s.pos.y).toBeLessThan(a.pos.y);
            }
        }
    });

    it('enforces progressive post-boss unlocks across L1 -> L2 -> L3 -> L4+', () => {
        const l1Types = new Set<AlienType>();
        for (let w = 1; w <= 14; w++) {
            spawnWaveEnemies(1, w).forEach(a => l1Types.add(a.type));
        }
        expect(l1Types.has(AlienType.SCOUT)).toBe(true);
        expect(l1Types.has(AlienType.MOTHERSHIP)).toBe(false);
        expect(l1Types.has(AlienType.ARTILLERY)).toBe(false);
        expect(l1Types.has(AlienType.MINI_DREADNOUGHT)).toBe(false);
        expect(l1Types.has(AlienType.INTERCEPTOR)).toBe(false);

        // L2 unlocks MOTHERSHIP & INTERCEPTOR
        const l2W6 = spawnWaveEnemies(2, 6);
        expect(l2W6.some(a => a.type === AlienType.MOTHERSHIP)).toBe(true);
        const l2W4 = spawnWaveEnemies(2, 4);
        expect(l2W4.some(a => a.type === AlienType.INTERCEPTOR)).toBe(true);
        expect(l2W4[0].guaranteedDropCategory).toBe('PRIMARY');

        // L3 unlocks ARTILLERY, BEAM_CORVETTE, MINELAYER
        expect(spawnWaveEnemies(3, 6).some(a => a.type === AlienType.ARTILLERY)).toBe(true);
        expect(spawnWaveEnemies(3, 5).some(a => a.type === AlienType.BEAM_CORVETTE)).toBe(true);
        expect(spawnWaveEnemies(3, 4).some(a => a.type === AlienType.MINELAYER)).toBe(true);

        // L4+ unlocks MINI_DREADNOUGHT & cyclic bosses
        expect(spawnWaveEnemies(4, 6).some(a => a.type === AlienType.MINI_DREADNOUGHT)).toBe(true);
        expect(getBossTypeForLevel(1)).toBe(AlienType.SUPREME_MOTHERSHIP);
        expect(getBossTypeForLevel(2)).toBe(AlienType.SUPREME_ARTILLERY);
        expect(getBossTypeForLevel(3)).toBe(AlienType.BOSS);
        expect(getBossTypeForLevel(4)).toBe(AlienType.SUPREME_MOTHERSHIP);
        expect(getBossTypeForLevel(5)).toBe(AlienType.SUPREME_ARTILLERY);
        expect(getBossTypeForLevel(6)).toBe(AlienType.BOSS);
    });
});

describe('Section B & C — New Archetypes, Telegraphy & Critical Fixes', () => {
    it('instantiates all 4 new archetypes via AlienFactory', () => {
        const newTypes = [
            AlienType.INTERCEPTOR,
            AlienType.BEAM_CORVETTE,
            AlienType.MINELAYER,
            AlienType.MINI_DREADNOUGHT
        ];
        for (const t of newTypes) {
            const entity = AlienFactory.create(makeAlienProps(t));
            expect(entity).toBeInstanceOf(AlienEntity);
        }
    });

    it('aligns player beam (Cyan) and spread (Yellow) colors with ART_BIBLE', () => {
        expect(COLORS.powerupBeam.toLowerCase()).toBe('#22d3ee');
        expect(COLORS.powerupSpread.toLowerCase()).toBe('#facc15');
    });

    it('makes SCOUT fire strictly vertical ENEMY_NORMAL without random aiming', () => {
        const scout = AlienFactory.create(makeAlienProps(AlienType.SCOUT, { fireCooldown: 1 }));
        const bullets: Bullet[] = [];
        const player = makePlayer({ pos: { x: 50, y: 500 } });
        const ctx = {
            gameTime: 100,
            currentLevel: 1,
            player,
            aliens: [scout],
            bullets,
            particles: [],
            playSound: vi.fn(),
            createExplosion: vi.fn()
        };
        // 1 frame to enter telegraph + 12 telegraph frames
        for (let i = 0; i < 15; i++) scout.update(ctx);
        expect(bullets.length).toBe(1);
        expect(bullets[0].variant).toBe('ENEMY_NORMAL');
        expect(bullets[0].vx).toBe(0);
    });

    it('telegraphs KAMIKAZE for 25 frames before dashing at 6.2 px/f', () => {
        const kami = AlienFactory.create(makeAlienProps(AlienType.KAMIKAZE, {
            pos: { x: 400, y: 350 },
            phase: 'TRACKING'
        }));
        const player = makePlayer({ pos: { x: 400, y: 500 } });
        const ctx = {
            gameTime: 10,
            currentLevel: 1,
            player,
            aliens: [kami],
            bullets: [],
            particles: [],
            playSound: vi.fn(),
            createExplosion: vi.fn()
        };

        kami.update(ctx);
        expect(kami.phase).toBe('TELEGRAPH');
        expect(kami.telegraphTimer).toBe(KAMIKAZE_TELEGRAPH_FRAMES);

        const yBeforeTelegraph = kami.pos.y;
        for (let i = 0; i < KAMIKAZE_TELEGRAPH_FRAMES - 1; i++) {
            kami.update(ctx);
        }
        expect(kami.phase).toBe('TELEGRAPH');
        expect(kami.pos.y).toBe(yBeforeTelegraph); // holds position during telegraph

        // Final telegraph frame transitions to LOCKED, next frame dashes
        kami.update(ctx);
        expect(kami.phase).toBe('LOCKED');
        const xBeforeDash = kami.pos.x;
        const yBeforeDash = kami.pos.y;
        kami.update(ctx);
        expect(Math.hypot(kami.pos.x - xBeforeDash, kami.pos.y - yBeforeDash)).toBeCloseTo(KAMIKAZE_DASH_SPEED, 5);
    });

    it('fires BOSS gatling with variant BOSS and MINI_DREADNOUGHT with double gatling + 4-way spiral', () => {
        const boss = AlienFactory.create(makeAlienProps(AlienType.BOSS, {
            gatlingTimer: 1,
            isGatlingFiring: false
        }));
        const bullets: Bullet[] = [];
        const ctx = {
            gameTime: 12,
            currentLevel: 3,
            player: makePlayer(),
            aliens: [boss],
            bullets,
            particles: [],
            playSound: vi.fn(),
            createExplosion: vi.fn()
        };
        for (let i = 0; i < 45; i++) {
            ctx.gameTime = i;
            boss.update(ctx);
        }
        const bossBullets = bullets.filter(b => b.variant === 'BOSS');
        expect(bossBullets.length).toBeGreaterThan(0);
        expect(bossBullets[0].damage).toBe(22);

        const mini = AlienFactory.create(makeAlienProps(AlienType.MINI_DREADNOUGHT, {
            pos: { x: 350, y: 85 },
            gatlingTimer: 1
        }));
        const miniBullets: Bullet[] = [];
        const miniCtx = { ...ctx, aliens: [mini], bullets: miniBullets };
        for (let i = 0; i < 160; i++) {
            miniCtx.gameTime = i;
            mini.update(miniCtx);
        }
        expect(miniBullets.some(b => b.variant === 'BOSS' && b.damage === 20)).toBe(true);
        expect(miniBullets.some(b => b.variant === 'ENEMY_DESTRUCTIBLE')).toBe(true);
    });

    it('detonates MINELAYER mines into 4 fragments after lifeTime and keeps UFO_BEAM alive until lifeTime', () => {
        const bullets: Bullet[] = [];
        const mine: Bullet = {
            id: 'm1',
            pos: { x: 200, y: 200 },
            width: 14,
            height: 14,
            color: '#fbbf24',
            active: true,
            vx: 0,
            velocity: 0.9,
            isEnemy: true,
            variant: 'ENEMY_DESTRUCTIBLE',
            isMine: true,
            lifeTime: 1,
            damage: 16
        };
        bullets.push(mine);
        updateEnemyBullet({
            bullet: mine,
            bullets,
            gameTime: 1,
            particles: [],
            playSound: vi.fn(),
            player: makePlayer()
        });
        expect(mine.active).toBe(false);
        expect(bullets.filter(b => b.variant === 'ENEMY_FAST').length).toBe(4);

        const beam: Bullet = {
            id: 'b1',
            pos: { x: 300, y: 150 },
            width: 18,
            height: 450,
            color: '#ef4444',
            active: true,
            vx: 0,
            velocity: 0,
            isEnemy: true,
            variant: 'UFO_BEAM',
            lifeTime: 48
        };
        updateEnemyBullet({
            bullet: beam,
            bullets: [beam],
            gameTime: 1,
            particles: [],
            playSound: vi.fn(),
            player: makePlayer()
        });
        expect(beam.active).toBe(true);
        expect(beam.lifeTime).toBe(47);
    });

    it('reduces ENEMY_HOMING hitbox to 18x18 and ENEMY_GALAXY hitbox to 10x10', () => {
        const homingBox = getHitbox({ variant: 'ENEMY_HOMING', pos: { x: 100, y: 100 }, width: 28, height: 28 });
        expect(homingBox.width).toBe(18);
        expect(homingBox.height).toBe(18);
        expect(homingBox.x).toBe(105);

        const galaxyBox = getHitbox({ variant: 'ENEMY_GALAXY', pos: { x: 100, y: 100 }, width: 14, height: 14 });
        expect(galaxyBox.width).toBe(10);
        expect(galaxyBox.height).toBe(10);
        expect(galaxyBox.x).toBe(102);
    });
});

describe('Section D — Weapon Caps, DPS Balance & 6 Player Ships', () => {
    it('caps all 5 weapons strictly at Lvl 5 and converts surplus into +250 pts and +50 HP', () => {
        const player = makePlayer({
            hp: 400,
            maxHp: 520,
            beamLevel: MAX_WEAPON_LEVEL,
            spreadLevel: MAX_WEAPON_LEVEL,
            missileLevel: MAX_WEAPON_LEVEL,
            flameLevel: MAX_WEAPON_LEVEL,
            sidewinderLevel: MAX_WEAPON_LEVEL
        });

        const types = [
            PowerUpType.BEAM_GUN,
            PowerUpType.SPREAD_GUN,
            PowerUpType.MISSILE_PACK,
            PowerUpType.FLAME_THROWER,
            PowerUpType.SIDEWINDER
        ];

        for (const t of types) {
            player.hp = 400;
            const res = applyWeaponUpgrade(player, t);
            expect(res.upgraded).toBe(false);
            expect(res.scoreBonus).toBe(OVERCAP_SCORE_BONUS);
            expect(res.hpBonus).toBe(OVERCAP_HP_BONUS);
            expect(player.hp).toBe(450);
        }

        expect(player.beamLevel).toBe(5);
        expect(player.spreadLevel).toBe(5);
        expect(player.missileLevel).toBe(5);
        expect(player.flameLevel).toBe(5);
        expect(player.sidewinderLevel).toBe(5);
    });

    it('fires SIDEWINDER upwards and caps MISSILE blast zones to 5 ticks max (150 dmg/salve at L5)', () => {
        expect(WEAPON_BALANCE.SIDEWINDER.SPEED_Y_BASE).toBe(-2.2);

        const alien = makeAlienProps(AlienType.BOSS, { pos: { x: 200, y: 200 }, hp: 500, maxHp: 500 });
        const grid = new SpatialGrid(100);
        grid.insert(alien);
        const zone: BlastZone = {
            id: 'z1',
            x: 224,
            y: 222,
            radius: 68,
            maxRadius: 68,
            life: 1.0,
            decay: WEAPON_BALANCE.MISSILE.BLAST_DURATION,
            color: '#f97316',
            damage: WEAPON_BALANCE.MISSILE.STATS.LARGE.damage,
            damageTimer: 0,
            damageInterval: WEAPON_BALANCE.MISSILE.BLAST_DAMAGE_INTERVAL,
            ticksRemaining: WEAPON_BALANCE.MISSILE.BLAST_MAX_TICKS
        };

        let totalDmg = 0;
        const handleAlienHit = (_a: Alien, dmg: number) => { totalDmg += dmg; };
        const ctx: any = {
            blastZones: [zone],
            particles: [],
            handleAlienHit,
            grid
        };

        for (let f = 0; f < 60; f++) {
            handleBlastZones(ctx);
        }

        // 1 LARGE missile = 5 ticks * 7.5 dmg = 37.5 dmg -> 4xL salvo = 150 dmg max
        expect(totalDmg).toBeCloseTo(37.5, 5);
        expect(totalDmg * 4).toBeCloseTo(150, 5);
    });

    it('rebalances all 6 player ships including MICKA shield (80px > 64px) and BALI nerf', () => {
        const byId = Object.fromEntries(SHIPS.map(s => [s.id, s]));

        expect(byId.MATTEWS.baseStats.hp).toBe(520);
        expect(byId.MATTEWS.baseStats.missileReloadMult).toBe(0.85);

        expect(byId.TOPHE.baseStats.maxShieldEnergy).toBe(180);
        expect(byId.TOPHE.baseStats.shieldHealOnDeflect).toBe(8);
        expect(byId.TOPHE.baseStats.shieldReflectDamage).toBe(2.5);

        expect(byId.BOLTON.baseStats.burnDuration).toBe(100);
        expect(byId.JEFF.baseStats.sidewinderHomingFromLvl1).toBe(true);

        expect(byId.MICKA.scale).toBe(1.65);
        expect(byId.MICKA.baseStats.hp).toBe(900);
        const mickaPlayer = makePlayer({ width: 64 * 1.65, ...byId.MICKA.baseStats });
        expect(getPlayerShieldRadius(mickaPlayer)).toBe(80);
        expect(getPlayerShieldRadius(mickaPlayer)).toBeGreaterThan(64);

        expect(byId.BALI.baseStats.hp).toBe(440);
        expect(byId.BALI.baseStats.beamLevel).toBe(1);
        expect(byId.BALI.baseStats.spreadLevel).toBe(1);
        expect(byId.BALI.baseStats.missileLevel).toBe(1);
        expect(byId.BALI.baseStats.flameLevel).toBe(0);
        expect(byId.BALI.baseStats.sidewinderLevel).toBe(0);
    });

    it('prevents player ramming from insta-killing supreme bosses or mini-bosses', () => {
        const boss = AlienFactory.create(makeAlienProps(AlienType.BOSS, {
            pos: { x: 400, y: 500 },
            width: 120,
            height: 100,
            hp: 379,
            maxHp: 379
        }));
        const player = makePlayer({ pos: { x: 410, y: 510 } });
        const grid = new SpatialGrid(100);
        grid.insert(boss);
        const handleAlienHit = vi.fn((a: Alien, dmg: number) => { a.hp -= dmg; });
        const handlePlayerHit = vi.fn();

        handleShipCollisions({
            player,
            aliens: [boss],
            bullets: [],
            blastZones: [],
            particles: [],
            powerUps: [],
            grid,
            gameTime: 10,
            scoreRef: { current: 0 },
            setScore: vi.fn(),
            setHp: vi.fn(),
            createExplosion: vi.fn(),
            playSound: vi.fn(),
            triggerMissileBlast: vi.fn(),
            handleGameOver: vi.fn(),
            handleAlienHit,
            handlePlayerHit,
            onCollectPowerUp: vi.fn(),
            updateStats: vi.fn(),
            bossActiveRef: { current: true },
            canvasRef: { current: null }
        });

        expect(handleAlienHit).toHaveBeenCalledWith(boss, 20);
        expect(boss.hp).toBe(359);
        expect(handlePlayerHit).toHaveBeenCalledWith('DEFAULT_COLLISION');
    });

    it('sets lifeTime on SUPREME_MOTHERSHIP Phase 2 ENEMY_POD projectiles so they detonate', () => {
        const ms = AlienFactory.create(makeAlienProps(AlienType.SUPREME_MOTHERSHIP, {
            pos: { x: 300, y: 60 },
            width: 120,
            height: 70,
            hp: 140,
            maxHp: 280,
            bossPhase: 2
        }));
        const bullets: Bullet[] = [];
        ms.update({
            gameTime: 180,
            currentLevel: 1,
            player: makePlayer(),
            aliens: [ms],
            bullets,
            particles: [],
            playSound: vi.fn(),
            createExplosion: vi.fn()
        });
        const pods = bullets.filter(b => b.variant === 'ENEMY_POD');
        expect(pods.length).toBe(8);
        for (const pod of pods) {
            expect(pod.lifeTime).toBeGreaterThan(0);
        }
    });
});

describe('Section E — Raiden Enemy Scaling, Fair-Play Hitboxes & Dynamic Formations', () => {
    it('scales enemy dimensions to Raiden proportions across all ship tiers', () => {
        // Small fighters (~64-74px for clear HD detail readability)
        expect(ALIEN_SIZE.width).toBeGreaterThanOrEqual(64);
        expect(ALIEN_SIZE.width).toBeLessThanOrEqual(76);
        expect(INTERCEPTOR_SIZE.width).toBeGreaterThanOrEqual(68);

        // Medium (~68-84px)
        expect(MINELAYER_SIZE.width).toBeGreaterThanOrEqual(68);
        expect(GUNNER_SIZE.width).toBeGreaterThanOrEqual(68);
        expect(BEAM_CORVETTE_SIZE.width).toBeGreaterThanOrEqual(68);

        // Heavy (~88-104px)
        expect(ELITE_SIZE.width).toBeGreaterThanOrEqual(88);
        expect(ARTILLERY_SIZE.width).toBeGreaterThanOrEqual(88);

        // Mini-boss / Mothership (~115-140px)
        expect(MINI_DREADNOUGHT_SIZE.width).toBeGreaterThanOrEqual(115);
        expect(MOTHERSHIP_SIZE.width).toBeGreaterThanOrEqual(115);

        // Bosses (~190-240px)
        expect(SUPREME_ARTILLERY_SIZE.width).toBeGreaterThanOrEqual(190);
        expect(SUPREME_MOTHERSHIP_SIZE.width).toBeGreaterThanOrEqual(190);
        expect(BOSS_SIZE.width).toBeGreaterThanOrEqual(190);
        expect(BOSS_SIZE.width).toBeLessThanOrEqual(240);

        // Boss modules stay within scaled boss hull bounds
        for (const bossType of [AlienType.BOSS, AlienType.SUPREME_MOTHERSHIP, AlienType.SUPREME_ARTILLERY, AlienType.MOTHERSHIP, AlienType.ARTILLERY]) {
            const boss = createAlien(bossType, 300, 60, 'scale-check', 1);
            for (const mod of boss.modules || []) {
                expect(mod.offsetX).toBeGreaterThanOrEqual(0);
                expect(mod.offsetY).toBeGreaterThanOrEqual(0);
                expect(mod.offsetX + mod.width).toBeLessThanOrEqual(boss.width);
                expect(mod.offsetY + mod.height).toBeLessThanOrEqual(boss.height);
            }
        }
    });

    it('keeps fair-play hitboxes strictly smaller than sprites for player and enemies', () => {
        const player = makePlayer({ width: 64, height: 64 });
        const pBox = getHitbox(player);
        expect(pBox.width).toBeLessThan(player.width);
        expect(pBox.height).toBeLessThan(player.height);

        for (const type of [AlienType.SCOUT, AlienType.GUNNER, AlienType.ELITE, AlienType.BOSS]) {
            const alien = createAlien(type, 200, 100, 'hb-test', 1);
            const aBox = getHitbox(alien);
            expect(aBox.width).toBeLessThan(alien.width);
            expect(aBox.height).toBeLessThan(alien.height);
        }
    });

    it('spawns StrikeWing, Phalanx, HeavyEscort and Pincer formations without initial sprite overlap', () => {
        const checkNoOverlap = (squad: Alien[]) => {
            for (let i = 0; i < squad.length; i++) {
                for (let j = i + 1; j < squad.length; j++) {
                    const a = squad[i];
                    const b = squad[j];
                    const overlaps =
                        a.pos.x < b.pos.x + b.width &&
                        a.pos.x + a.width > b.pos.x &&
                        a.pos.y < b.pos.y + b.height &&
                        a.pos.y + a.height > b.pos.y;
                    expect(overlaps).toBe(false);
                }
            }
        };

        checkNoOverlap(spawnStrikeWing(1, 0, AlienType.ASSAULT));
        checkNoOverlap(spawnPhalanx(1, 0, { frontType: AlienType.FIGHTER, backType: AlienType.SNIPER, frontCols: 4, backCols: 2 }));
        checkNoOverlap(spawnHeavyEscort(2, 0, { forcedHeavyType: AlienType.MOTHERSHIP, guards: [AlienType.FIGHTER, AlienType.FIGHTER] }));
        checkNoOverlap(spawnPincer(1, 0, { pool: [AlienType.FIGHTER], perSide: 3 }));
    });

    it('delivers Raiden movement dynamics: responsive player speed, curved SWOOP banking and multi-squad Wave 1', () => {
        expect(PLAYER_BALANCE.SPEED).toBeGreaterThanOrEqual(5.0);

        const wave1 = spawnWaveEnemies(1, 1);
        expect(wave1.length).toBeGreaterThanOrEqual(8);

        const swooper = createAlien(AlienType.FIGHTER, 120, 60, 'swoop-test', 1, {
            movementType: MovementType.SWOOP,
            startX: 120,
            lockedVector: { x: 1.5, y: 0 }
        }) as AlienEntity;
        const startX = swooper.pos.x;
        const startY = swooper.pos.y;
        const ctx = {
            gameTime: 25,
            currentLevel: 1,
            player: makePlayer(),
            aliens: [swooper],
            bullets: [],
            particles: [],
            playSound: vi.fn(),
            createExplosion: vi.fn()
        };
        for (let f = 0; f < 20; f++) {
            ctx.gameTime = f;
            swooper.update(ctx);
        }
        expect(swooper.pos.y).toBeGreaterThan(startY + 15);
        expect(Math.abs(swooper.pos.x - startX)).toBeGreaterThan(20);
        expect(swooper.vx).not.toBe(0);
    });

    it('clamps scaled Boss horizontally inside CANVAS_WIDTH when player hugs edges', () => {
        const boss = createAlien(AlienType.BOSS, 12, 50, 'boss-clamp', 1) as AlienEntity;
        const leftPlayer = makePlayer({ pos: { x: 0, y: CANVAS_HEIGHT - 100 } });
        const ctx = {
            gameTime: 1,
            currentLevel: 1,
            player: leftPlayer,
            aliens: [boss],
            bullets: [],
            particles: [],
            playSound: vi.fn(),
            createExplosion: vi.fn()
        };
        for (let f = 0; f < 30; f++) {
            ctx.gameTime = f + 1;
            boss.update(ctx);
        }
        expect(boss.pos.x).toBeGreaterThanOrEqual(12);

        boss.pos.x = CANVAS_WIDTH - boss.width - 12;
        ctx.player = makePlayer({ pos: { x: CANVAS_WIDTH - 64, y: CANVAS_HEIGHT - 100 } });
        for (let f = 0; f < 30; f++) {
            ctx.gameTime = f + 31;
            boss.update(ctx);
        }
        expect(boss.pos.x + boss.width).toBeLessThanOrEqual(CANVAS_WIDTH - 12);
    });

    it('allows Jellyfish to fire across the full 820px arena up to CANVAS_HEIGHT - 120', () => {
        const jelly = createAlien(AlienType.JELLYFISH, 300, 600, 'jelly-range', 1, {
            fireCooldown: 1
        }) as AlienEntity;
        const bullets: Bullet[] = [];
        jelly.update({
            gameTime: 10,
            currentLevel: 1,
            player: makePlayer(),
            aliens: [jelly],
            bullets,
            particles: [],
            playSound: vi.fn(),
            createExplosion: vi.fn()
        });
        expect(bullets.some(b => b.variant === 'ENEMY_POD')).toBe(true);
    });

    it('keeps queued squadrons descending from above y = -300 within the safe spawn ceiling', () => {
        const deepSquad = spawnHeavyEscort(2, 1, { forcedHeavyType: AlienType.MOTHERSHIP });
        expect(deepSquad.some(a => a.pos.y < -300)).toBe(true);
        for (const a of deepSquad) {
            expect(a.pos.y).toBeGreaterThan(-2000);
            expect(a.vy).toBeGreaterThanOrEqual(0);
        }
    });
});
