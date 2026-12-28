import { describe, it, expect, vi } from 'vitest';
import { Alien, AlienType, Bullet, MovementType, Player } from '../../types';
import {
    applyModularDamage,
    createBossModules,
    findBlastHitModules,
    findHitModule,
    getBossModuleStats,
    getCoreDamageMultiplier,
    getModuleWorldRect,
    isModuleActive,
    tickBossVisualTimers,
} from '../aliens/bossModules';
import { checkBossPhaseTransition, getBossPhase } from '../aliens/bossPhase';
import { createAlien } from '../formations/utils';
import { BossAlien } from '../aliens/boss';
import { MothershipAlien } from '../aliens/mothership';
import { ArtilleryAlien } from '../aliens/artillery';
import { AlienUpdateContext } from '../aliens/types';

const makePlayer = (): Player => ({
    id: 'player',
    shipId: 'MATTEWS',
    pos: { x: 380, y: 520 },
    width: 40,
    height: 40,
    color: '#0ea5e9',
    active: true,
    velocity: 1,
    hp: 100,
    maxHp: 100,
    beamTimer: 0,
    spreadTimer: 0,
    flameTimer: 0,
    sidewinderTimer: 0,
    beamLevel: 1,
    spreadLevel: 0,
    flameLevel: 0,
    sidewinderLevel: 0,
    missileLevel: 0,
    missileCooldown: 0,
    lean: 0,
    missileSequenceActive: false,
    missileWaveStep: 0,
    missileWaveTimer: 0,
    shieldEnergy: 100,
    maxShieldEnergy: 100,
    shieldRegenRate: 0.2,
    isShielding: false,
});

const makeUpdateCtx = (overrides: Partial<AlienUpdateContext> = {}): AlienUpdateContext => ({
    gameTime: 12,
    currentLevel: 1,
    player: makePlayer(),
    aliens: [],
    bullets: [],
    particles: [],
    playSound: vi.fn(),
    createExplosion: vi.fn(),
    ...overrides,
});

describe('Boss Modular Architecture — Factory & Geometry', () => {
    it('creates the expected module compositions for every boss and mini-boss', () => {
        expect(createBossModules(AlienType.BOSS, 1).map((m) => m.id)).toEqual([
            'turret-l',
            'turret-r',
            'shield-l',
            'shield-r',
            'core',
        ]);
        expect(createBossModules(AlienType.SUPREME_MOTHERSHIP, 1).map((m) => m.id)).toEqual([
            'bay-l',
            'bay-r',
            'shield-top',
            'core',
        ]);
        expect(createBossModules(AlienType.SUPREME_ARTILLERY, 1).map((m) => m.id)).toEqual([
            'cannon-l',
            'cannon-r',
            'shield-core',
            'core',
        ]);
        expect(createBossModules(AlienType.MOTHERSHIP, 1).map((m) => m.id)).toEqual(['bay-l', 'bay-r']);
        expect(createBossModules(AlienType.ARTILLERY, 1).map((m) => m.id)).toEqual(['cannon-l', 'cannon-r']);
        expect(createBossModules(AlienType.SCOUT, 1)).toEqual([]);
    });

    it('scales module HP with level (1 + (level - 1) * 0.15)', () => {
        const lvl1 = createBossModules(AlienType.BOSS, 1);
        const lvl3 = createBossModules(AlienType.BOSS, 3);
        const t1 = lvl1.find((m) => m.id === 'turret-l')!;
        const t3 = lvl3.find((m) => m.id === 'turret-l')!;
        expect(t1.maxHp).toBe(90);
        expect(t3.maxHp).toBe(Math.round(90 * 1.3));
    });

    it('attaches modules and initial phase 1 via createAlien()', () => {
        const boss = createAlien(AlienType.BOSS, 300, 50, 'boss-sq', 1);
        expect(boss.modules?.length).toBe(5);
        expect(boss.bossPhase).toBe(1);

        const mini = createAlien(AlienType.MOTHERSHIP, 200, 60, 'ms-sq', 1);
        expect(mini.modules?.length).toBe(2);
        expect(mini.bossPhase).toBeUndefined();
    });

    it('tracks boss position and banking tilt in getModuleWorldRect()', () => {
        const boss = createAlien(AlienType.BOSS, 300, 50, 'boss-sq', 1);
        const turretL = boss.modules!.find((m) => m.id === 'turret-l')!;

        const flat = getModuleWorldRect(boss, turretL);
        expect(flat.x).toBeCloseTo(300 + turretL.offsetX, 5);
        expect(flat.y).toBeCloseTo(50 + turretL.offsetY, 5);

        boss.vx = 2.0; // tilt = 0.16 rad
        const tilted = getModuleWorldRect(boss, turretL);
        expect(tilted.x).not.toBeCloseTo(flat.x, 2);
        expect(tilted.y).not.toBeCloseTo(flat.y, 2);
    });

    it('prioritizes active peripheral modules over CORE in findHitModule()', () => {
        const boss = createAlien(AlienType.BOSS, 300, 50, 'boss-sq', 1);
        const turretL = boss.modules!.find((m) => m.id === 'turret-l')!;
        const rectL = getModuleWorldRect(boss, turretL);

        const hit = findHitModule(boss, { x: rectL.x + 5, y: rectL.y + 5, width: 6, height: 6 });
        expect(hit?.id).toBe('turret-l');

        // Once destroyed, hitting the same spot no longer targets turret-l
        turretL.destroyed = true;
        const hitAfter = findHitModule(boss, { x: rectL.x + 5, y: rectL.y + 5, width: 6, height: 6 });
        expect(hitAfter?.id).not.toBe('turret-l');
    });

    it('detects overlapping modules in findBlastHitModules()', () => {
        const boss = createAlien(AlienType.BOSS, 300, 50, 'boss-sq', 1);
        const hits = findBlastHitModules(boss, 360, 100, 80);
        expect(hits.length).toBeGreaterThanOrEqual(3);
    });
});

describe('Boss Modular Damage Rules & Destruction', () => {
    it('enforces -75% shield, -35% peripheral, 100% bare, and 125% Phase 3 core multipliers', () => {
        const boss = createAlien(AlienType.BOSS, 300, 50, 'boss-sq', 1);
        expect(getCoreDamageMultiplier(boss)).toBe(0.25);

        // Destroy both shield generators
        boss.modules!.filter((m) => m.kind === 'SHIELD_GEN').forEach((m) => (m.destroyed = true));
        expect(getCoreDamageMultiplier(boss)).toBe(0.65);

        // Destroy remaining peripheral turrets
        boss.modules!.filter((m) => m.kind !== 'CORE').forEach((m) => (m.destroyed = true));
        expect(getCoreDamageMultiplier(boss)).toBe(1.0);

        // Enter Phase 3
        boss.bossPhase = 3;
        expect(getCoreDamageMultiplier(boss)).toBe(1.25);
    });

    it('transfers 50% damage + 5% maxHp structural bonus on module destruction, floored at 1 HP', () => {
        const boss = createAlien(AlienType.BOSS, 300, 50, 'boss-sq', 1);
        boss.hp = 500;
        boss.maxHp = 500;

        const shieldL = boss.modules!.find((m) => m.id === 'shield-l')!;
        expect(shieldL.hp).toBe(70);

        // Non-lethal hit on module
        const res1 = applyModularDamage(boss, 20, 'shield-l');
        expect(shieldL.hp).toBe(50);
        expect(res1.moduleDestroyed).toBe(false);
        expect(boss.hp).toBe(490); // 50% of 20 = 10

        // Lethal hit on module (50 remaining -> destroys it)
        const res2 = applyModularDamage(boss, 50, 'shield-l');
        expect(shieldL.destroyed).toBe(true);
        expect(res2.moduleDestroyed).toBe(true);
        expect(res2.hitModule?.dropCategory).toBe('SUPPORT');
        expect(res2.hitModule?.scoreBonus).toBe(1000);
        // 50% of 50 = 25 + 5% of 500 = 25 -> 50 total
        expect(boss.hp).toBe(440);

        // Floor at 1 HP when peripheral module takes massive damage on low-HP boss
        boss.hp = 10;
        applyModularDamage(boss, 200, 'shield-r');
        expect(boss.hp).toBe(1);
    });

    it('marks shieldAbsorbed when hitting CORE with active SHIELD_GEN and allows kill when CORE hits 0', () => {
        const boss = createAlien(AlienType.BOSS, 300, 50, 'boss-sq', 1);
        boss.hp = 500;
        boss.maxHp = 500;

        const res = applyModularDamage(boss, 40, 'core');
        expect(res.shieldAbsorbed).toBe(true);
        expect(res.appliedBossDamage).toBe(10); // 25% of 40
        expect(boss.hp).toBe(490);

        // Strip all peripherals and kill core
        boss.modules!.filter((m) => m.kind !== 'CORE').forEach((m) => (m.destroyed = true));
        boss.bossPhase = 3;
        boss.hp = 10;
        const killRes = applyModularDamage(boss, 10, 'core');
        expect(killRes.appliedBossDamage).toBe(12.5);
        expect(boss.hp).toBeLessThanOrEqual(0);
        expect(boss.modules!.find((m) => m.kind === 'CORE')!.destroyed).toBe(true);
    });

    it('reports accurate module stats and decrements visual timers', () => {
        const boss = createAlien(AlienType.BOSS, 300, 50, 'boss-sq', 1);
        expect(getBossModuleStats(boss)).toEqual({
            activeModules: 4,
            totalModules: 4,
            shieldProtected: true,
        });

        boss.phaseTransitionTimer = 30;
        boss.hitFlashTimer = 4;
        boss.modules![0].hitFlashTimer = 4;
        tickBossVisualTimers(boss);
        expect(boss.phaseTransitionTimer).toBe(29);
        expect(boss.hitFlashTimer).toBe(3);
        expect(boss.modules![0].hitFlashTimer).toBe(3);
    });
});

describe('Module Destruction Disables Associated Attacks & 3-Phase Patterns', () => {
    it('BossAlien stops left/right gatling guns when turrets are destroyed and fires BOSS bullet-hell in P3', () => {
        const boss = createAlien(AlienType.BOSS, 300, 50, 'boss-sq', 1, {
            isGatlingFiring: true,
            gatlingTimer: 180,
        }) as BossAlien;
        const bullets1: Bullet[] = [];
        boss.update(makeUpdateCtx({ gameTime: 12, bullets: bullets1 }));
        const gatlingAll = bullets1.filter((b) => b.variant === 'BOSS');
        expect(gatlingAll.length).toBe(4);

        // Destroy left turret -> only 2 gatling bullets
        boss.modules!.find((m) => m.id === 'turret-l')!.destroyed = true;
        expect(isModuleActive(boss, 'turret-l')).toBe(false);
        const bullets2: Bullet[] = [];
        boss.update(makeUpdateCtx({ gameTime: 12, bullets: bullets2 }));
        expect(bullets2.filter((b) => b.variant === 'BOSS').length).toBe(2);

        // Destroy right turret -> 0 gatling bullets
        boss.modules!.find((m) => m.id === 'turret-r')!.destroyed = true;
        const bullets3: Bullet[] = [];
        boss.update(makeUpdateCtx({ gameTime: 12, bullets: bullets3 }));
        expect(bullets3.filter((b) => b.variant === 'BOSS').length).toBe(0);

        // Phase 3: triple spiral + 12-bullet ring using readable 'BOSS' variant
        boss.hp = boss.maxHp * 0.2;
        const bulletsP3: Bullet[] = [];
        boss.update(makeUpdateCtx({ gameTime: 110, bullets: bulletsP3 }));
        expect(boss.bossPhase).toBe(3);
        const bossBullets = bulletsP3.filter((b) => b.variant === 'BOSS');
        expect(bossBullets.length).toBe(15); // 3 spiral + 12 ring
    });

    it('MothershipAlien stops kamikaze spawns when launch bays are destroyed and escalates in P2/P3', () => {
        const ms = createAlien(AlienType.SUPREME_MOTHERSHIP, 300, 50, 'ms-sq', 1, {
            spawnTimer: 1,
        }) as MothershipAlien;
        const aliens1: Alien[] = [];
        ms.update(makeUpdateCtx({ gameTime: 10, aliens: aliens1 }));
        expect(aliens1.length).toBe(4);

        // Destroy left bay -> only 2 kamikazes
        ms.modules!.find((m) => m.id === 'bay-l')!.destroyed = true;
        ms.spawnTimer = 1;
        const aliens2: Alien[] = [];
        ms.update(makeUpdateCtx({ gameTime: 11, aliens: aliens2 }));
        expect(aliens2.length).toBe(2);

        // Destroy right bay -> 0 kamikazes
        ms.modules!.find((m) => m.id === 'bay-r')!.destroyed = true;
        ms.spawnTimer = 1;
        const aliens3: Alien[] = [];
        ms.update(makeUpdateCtx({ gameTime: 12, aliens: aliens3 }));
        expect(aliens3.length).toBe(0);

        // Phase 2 -> 8x ENEMY_POD ring at gameTime % 180 === 0
        ms.hp = ms.maxHp * 0.5;
        const bulletsP2: Bullet[] = [];
        ms.update(makeUpdateCtx({ gameTime: 180, bullets: bulletsP2 }));
        expect(ms.bossPhase).toBe(2);
        expect(bulletsP2.filter((b) => b.variant === 'ENEMY_POD').length).toBe(8);

        // Phase 3 -> 14x BOSS ring + 2x ENEMY_HOMING at gameTime 360
        ms.hp = ms.maxHp * 0.2;
        const bulletsP3: Bullet[] = [];
        ms.update(makeUpdateCtx({ gameTime: 360, bullets: bulletsP3 }));
        expect(ms.bossPhase).toBe(3);
        expect(bulletsP3.filter((b) => b.variant === 'BOSS').length).toBe(14);
        expect(bulletsP3.filter((b) => b.variant === 'ENEMY_HOMING').length).toBe(2);
    });

    it('ArtilleryAlien couples fan/cross-fire to cannons and fires BOSS cone in P3', () => {
        const art = createAlien(AlienType.SUPREME_ARTILLERY, 300, 50, 'art-sq', 1, {
            burstRemaining: 3,
            burstTimer: 1,
        }) as ArtilleryAlien;
        const bullets1: Bullet[] = [];
        art.update(makeUpdateCtx({ gameTime: 10, bullets: bullets1 }));
        expect(bullets1.filter((b) => b.variant === 'ENEMY_DESTRUCTIBLE').length).toBe(24);

        // Destroy left cannon -> half fan (12)
        art.modules!.find((m) => m.id === 'cannon-l')!.destroyed = true;
        art.burstRemaining = 3;
        art.burstTimer = 1;
        const bullets2: Bullet[] = [];
        art.update(makeUpdateCtx({ gameTime: 11, bullets: bullets2 }));
        expect(bullets2.filter((b) => b.variant === 'ENEMY_DESTRUCTIBLE').length).toBe(12);

        // Phase 3 -> 5x BOSS cone at gameTime % 110 === 0
        art.hp = art.maxHp * 0.2;
        art.burstRemaining = 0;
        const bulletsP3: Bullet[] = [];
        art.update(makeUpdateCtx({ gameTime: 110, bullets: bulletsP3 }));
        expect(art.bossPhase).toBe(3);
        expect(bulletsP3.filter((b) => b.variant === 'BOSS').length).toBe(5);
    });

    it('handles direct Phase 1 -> Phase 3 jump on massive burst damage without re-triggering', () => {
        const boss = createAlien(AlienType.BOSS, 300, 50, 'boss-sq', 1);
        const createExplosion = vi.fn();
        const playSound = vi.fn();

        expect(getBossPhase(boss)).toBe(1);
        boss.hp = boss.maxHp * 0.2; // Massive burst skipping Phase 2

        expect(checkBossPhaseTransition(boss, createExplosion, playSound)).toBe(3);
        expect(boss.bossPhase).toBe(3);
        expect(playSound).toHaveBeenCalledWith('BOSS_SPAWN');
        expect(checkBossPhaseTransition(boss, createExplosion, playSound)).toBeNull();
    });
});
