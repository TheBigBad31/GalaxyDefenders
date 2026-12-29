import { Alien, AlienType, BossModule } from '../../types';

export interface WorldRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface ModularDamageResult {
    appliedBossDamage: number;
    hitModule: BossModule | null;
    moduleDestroyed: boolean;
    shieldAbsorbed: boolean;
    impactPos: { x: number; y: number };
}

export const SUPREME_BOSS_TYPES: readonly AlienType[] = [
    AlienType.BOSS,
    AlienType.SUPREME_MOTHERSHIP,
    AlienType.SUPREME_ARTILLERY,
];

export const isSupremeBoss = (type: AlienType): boolean =>
    SUPREME_BOSS_TYPES.includes(type);

/**
 * Factory creating reusable destructible sub-system modules for bosses & mini-bosses.
 * Level scaling: 1 + (level - 1) * 0.15
 */
export const createBossModules = (type: AlienType, level: number = 1): BossModule[] => {
    const mult = 1 + Math.max(0, level - 1) * 0.15;
    const hp = (base: number) => Math.max(1, Math.round(base * mult));

    switch (type) {
        case AlienType.BOSS: {
            const turretHp = hp(90);
            const shieldHp = hp(70);
            return [
                {
                    id: 'turret-l',
                    kind: 'TURRET',
                    label: 'PORT GATLING',
                    offsetX: 4,
                    offsetY: 102,
                    width: 62,
                    height: 70,
                    hp: turretHp,
                    maxHp: turretHp,
                    destroyed: false,
                    scoreBonus: 800,
                },
                {
                    id: 'turret-r',
                    kind: 'TURRET',
                    label: 'STBD GATLING',
                    offsetX: 158,
                    offsetY: 102,
                    width: 62,
                    height: 70,
                    hp: turretHp,
                    maxHp: turretHp,
                    destroyed: false,
                    scoreBonus: 800,
                },
                {
                    id: 'shield-l',
                    kind: 'SHIELD_GEN',
                    label: 'PORT SHIELD',
                    offsetX: 30,
                    offsetY: 26,
                    width: 52,
                    height: 48,
                    hp: shieldHp,
                    maxHp: shieldHp,
                    destroyed: false,
                    scoreBonus: 1000,
                    dropCategory: 'SUPPORT',
                },
                {
                    id: 'shield-r',
                    kind: 'SHIELD_GEN',
                    label: 'STBD SHIELD',
                    offsetX: 142,
                    offsetY: 26,
                    width: 52,
                    height: 48,
                    hp: shieldHp,
                    maxHp: shieldHp,
                    destroyed: false,
                    scoreBonus: 1000,
                },
                {
                    id: 'core',
                    kind: 'CORE',
                    label: 'REACTOR CORE',
                    offsetX: 74,
                    offsetY: 52,
                    width: 76,
                    height: 84,
                    hp: 0,
                    maxHp: 0,
                    destroyed: false,
                    scoreBonus: 0,
                },
            ];
        }

        case AlienType.SUPREME_MOTHERSHIP: {
            const bayHp = hp(60);
            const shieldHp = hp(50);
            return [
                {
                    id: 'bay-l',
                    kind: 'LAUNCH_BAY',
                    label: 'PORT BAY',
                    offsetX: 8,
                    offsetY: 44,
                    width: 58,
                    height: 68,
                    hp: bayHp,
                    maxHp: bayHp,
                    destroyed: false,
                    scoreBonus: 600,
                },
                {
                    id: 'bay-r',
                    kind: 'LAUNCH_BAY',
                    label: 'STBD BAY',
                    offsetX: 154,
                    offsetY: 44,
                    width: 58,
                    height: 68,
                    hp: bayHp,
                    maxHp: bayHp,
                    destroyed: false,
                    scoreBonus: 600,
                    dropCategory: 'PRIMARY',
                },
                {
                    id: 'shield-top',
                    kind: 'SHIELD_GEN',
                    label: 'AEGIS GEN',
                    offsetX: 80,
                    offsetY: 12,
                    width: 60,
                    height: 42,
                    hp: shieldHp,
                    maxHp: shieldHp,
                    destroyed: false,
                    scoreBonus: 700,
                },
                {
                    id: 'core',
                    kind: 'CORE',
                    label: 'HIVE CORE',
                    offsetX: 74,
                    offsetY: 52,
                    width: 72,
                    height: 68,
                    hp: 0,
                    maxHp: 0,
                    destroyed: false,
                    scoreBonus: 0,
                },
            ];
        }

        case AlienType.SUPREME_ARTILLERY: {
            const cannonHp = hp(75);
            const shieldHp = hp(65);
            return [
                {
                    id: 'cannon-l',
                    kind: 'CANNON',
                    label: 'PORT BATTERY',
                    offsetX: 8,
                    offsetY: 58,
                    width: 54,
                    height: 78,
                    hp: cannonHp,
                    maxHp: cannonHp,
                    destroyed: false,
                    scoreBonus: 700,
                },
                {
                    id: 'cannon-r',
                    kind: 'CANNON',
                    label: 'STBD BATTERY',
                    offsetX: 134,
                    offsetY: 58,
                    width: 54,
                    height: 78,
                    hp: cannonHp,
                    maxHp: cannonHp,
                    destroyed: false,
                    scoreBonus: 700,
                    dropCategory: 'SECONDARY',
                },
                {
                    id: 'shield-core',
                    kind: 'SHIELD_GEN',
                    label: 'SHIELD NODE',
                    offsetX: 70,
                    offsetY: 16,
                    width: 56,
                    height: 44,
                    hp: shieldHp,
                    maxHp: shieldHp,
                    destroyed: false,
                    scoreBonus: 800,
                },
                {
                    id: 'core',
                    kind: 'CORE',
                    label: 'SIEGE CORE',
                    offsetX: 66,
                    offsetY: 62,
                    width: 64,
                    height: 82,
                    hp: 0,
                    maxHp: 0,
                    destroyed: false,
                    scoreBonus: 0,
                },
            ];
        }

        case AlienType.MOTHERSHIP: {
            const bayHp = hp(22);
            return [
                {
                    id: 'bay-l',
                    kind: 'LAUNCH_BAY',
                    label: 'PORT BAY',
                    offsetX: 4,
                    offsetY: 26,
                    width: 40,
                    height: 46,
                    hp: bayHp,
                    maxHp: bayHp,
                    destroyed: false,
                    scoreBonus: 300,
                },
                {
                    id: 'bay-r',
                    kind: 'LAUNCH_BAY',
                    label: 'STBD BAY',
                    offsetX: 94,
                    offsetY: 26,
                    width: 40,
                    height: 46,
                    hp: bayHp,
                    maxHp: bayHp,
                    destroyed: false,
                    scoreBonus: 300,
                },
            ];
        }

        case AlienType.ARTILLERY: {
            const cannonHp = hp(18);
            return [
                {
                    id: 'cannon-l',
                    kind: 'CANNON',
                    label: 'PORT CANNON',
                    offsetX: 4,
                    offsetY: 28,
                    width: 28,
                    height: 42,
                    hp: cannonHp,
                    maxHp: cannonHp,
                    destroyed: false,
                    scoreBonus: 250,
                },
                {
                    id: 'cannon-r',
                    kind: 'CANNON',
                    label: 'STBD CANNON',
                    offsetX: 64,
                    offsetY: 28,
                    width: 28,
                    height: 42,
                    hp: cannonHp,
                    maxHp: cannonHp,
                    destroyed: false,
                    scoreBonus: 250,
                },
            ];
        }

        default:
            return [];
    }
};

/**
 * Computes a module's world-space AABB, accounting for boss banking tilt
 * (identical formula to systems/renderer.ts).
 */
export const getModuleWorldRect = (boss: Alien, mod: BossModule): WorldRect => {
    const bossCx = boss.pos.x + boss.width / 2;
    const bossCy = boss.pos.y + boss.height / 2;

    const localCx = mod.offsetX + mod.width / 2 - boss.width / 2;
    const localCy = mod.offsetY + mod.height / 2 - boss.height / 2;

    const tilt = Math.max(-0.18, Math.min(0.18, (boss.vx || 0) * 0.08));
    let rx = localCx;
    let ry = localCy;

    if (Math.abs(tilt) > 0.001) {
        const cos = Math.cos(tilt);
        const sin = Math.sin(tilt);
        rx = localCx * cos - localCy * sin;
        ry = localCx * sin + localCy * cos;
    }

    const worldCx = bossCx + rx;
    const worldCy = bossCy + ry;

    return {
        x: worldCx - mod.width / 2,
        y: worldCy - mod.height / 2,
        width: mod.width,
        height: mod.height,
    };
};

export const isModuleActive = (alien: Alien, moduleId: string): boolean => {
    if (!alien.modules || alien.modules.length === 0) return true;
    const mod = alien.modules.find((m) => m.id === moduleId);
    if (!mod) return true;
    return !mod.destroyed;
};

export const hasActiveShieldGen = (alien: Alien): boolean => {
    if (!alien.modules) return false;
    return alien.modules.some((m) => !m.destroyed && m.kind === 'SHIELD_GEN');
};

export const hasActivePeripheralModules = (alien: Alien): boolean => {
    if (!alien.modules) return false;
    return alien.modules.some((m) => !m.destroyed && m.kind !== 'CORE');
};

export const getBossModuleStats = (alien: Alien) => {
    const modules = alien.modules || [];
    const peripherals = modules.filter((m) => m.kind !== 'CORE');
    const activeModules = peripherals.filter((m) => !m.destroyed).length;
    return {
        activeModules,
        totalModules: peripherals.length,
        shieldProtected: hasActiveShieldGen(alien),
    };
};

const rectsOverlap = (a: WorldRect, b: WorldRect): boolean =>
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y;

/**
 * Finds the first hit module for a projectile hitbox.
 * Priority: active peripheral modules first, then CORE.
 */
export const findHitModule = (boss: Alien, bulletRect: WorldRect): BossModule | null => {
    if (!boss.modules || boss.modules.length === 0) return null;

    for (let i = 0; i < boss.modules.length; i++) {
        const mod = boss.modules[i];
        if (mod.destroyed || mod.kind === 'CORE') continue;
        if (rectsOverlap(bulletRect, getModuleWorldRect(boss, mod))) {
            return mod;
        }
    }

    for (let i = 0; i < boss.modules.length; i++) {
        const mod = boss.modules[i];
        if (mod.destroyed || mod.kind !== 'CORE') continue;
        if (rectsOverlap(bulletRect, getModuleWorldRect(boss, mod))) {
            return mod;
        }
    }

    return null;
};

/**
 * Finds all active modules overlapping a circular blast zone.
 */
export const findBlastHitModules = (
    boss: Alien,
    cx: number,
    cy: number,
    radius: number
): BossModule[] => {
    if (!boss.modules || boss.modules.length === 0) return [];
    const hits: BossModule[] = [];
    const rSq = radius * radius;

    for (let i = 0; i < boss.modules.length; i++) {
        const mod = boss.modules[i];
        if (mod.destroyed) continue;
        const rect = getModuleWorldRect(boss, mod);
        const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.width));
        const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.height));
        const dx = cx - closestX;
        const dy = cy - closestY;
        if (dx * dx + dy * dy <= rSq) {
            hits.push(mod);
        }
    }

    return hits;
};

/**
 * Core / central hull damage multiplier:
 * - Active SHIELD_GEN: 0.25x (-75%)
 * - Any other active peripheral module: 0.65x (-35%)
 * - Phase 3 exposed core (no SHIELD_GEN, no peripherals): 1.25x (+25%)
 * - Otherwise: 1.0x
 */
export const getCoreDamageMultiplier = (alien: Alien): number => {
    if (hasActiveShieldGen(alien)) return 0.25;
    if (hasActivePeripheralModules(alien)) return 0.65;
    if (alien.bossPhase === 3) return 1.25;
    return 1.0;
};

/**
 * Applies damage to a modular boss (either to a specific peripheral module or to the CORE/hull).
 * Pure state mutation, no DOM/Canvas dependencies.
 */
export const applyModularDamage = (
    alien: Alien,
    damage: number,
    moduleId?: string
): ModularDamageResult => {
    const bossCenter = {
        x: alien.pos.x + alien.width / 2,
        y: alien.pos.y + alien.height / 2,
    };

    if (!alien.modules || alien.modules.length === 0) {
        alien.hp -= damage;
        return {
            appliedBossDamage: damage,
            hitModule: null,
            moduleDestroyed: false,
            shieldAbsorbed: false,
            impactPos: bossCenter,
        };
    }

    const targetMod = moduleId
        ? alien.modules.find((m) => m.id === moduleId && !m.destroyed)
        : undefined;

    // 1. Peripheral module hit
    if (targetMod && targetMod.kind !== 'CORE') {
        targetMod.hp -= damage;
        targetMod.hitFlashTimer = 4;

        const rect = getModuleWorldRect(alien, targetMod);
        const impactPos = {
            x: rect.x + rect.width / 2,
            y: rect.y + rect.height / 2,
        };

        let transferred = damage * 0.5;
        let moduleDestroyed = false;

        if (targetMod.hp <= 0) {
            targetMod.hp = 0;
            targetMod.destroyed = true;
            moduleDestroyed = true;
            transferred += alien.maxHp * 0.05;
        }

        const prevHp = alien.hp;
        alien.hp = Math.max(1, alien.hp - transferred);

        return {
            appliedBossDamage: Math.max(0, prevHp - alien.hp),
            hitModule: targetMod,
            moduleDestroyed,
            shieldAbsorbed: false,
            impactPos,
        };
    }

    // 2. CORE or central hull hit
    const coreMod = alien.modules.find((m) => m.kind === 'CORE') || null;
    const shieldAbsorbed = hasActiveShieldGen(alien);
    const mult = getCoreDamageMultiplier(alien);
    const effectiveDamage = damage * mult;

    alien.hp -= effectiveDamage;
    if (coreMod) {
        coreMod.hitFlashTimer = 4;
        if (alien.hp <= 0) {
            coreMod.destroyed = true;
        }
    }

    const impactPos = coreMod
        ? (() => {
              const r = getModuleWorldRect(alien, coreMod);
              return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          })()
        : bossCenter;

    return {
        appliedBossDamage: effectiveDamage,
        hitModule: coreMod,
        moduleDestroyed: false,
        shieldAbsorbed,
        impactPos,
    };
};

/**
 * Decrements module hitFlashTimer and phaseTransitionTimer once per frame.
 */
export const tickBossVisualTimers = (alien: Alien): void => {
    if (alien.hitFlashTimer && alien.hitFlashTimer > 0) {
        alien.hitFlashTimer--;
    }
    if (alien.phaseTransitionTimer && alien.phaseTransitionTimer > 0) {
        alien.phaseTransitionTimer--;
    }
    if (alien.modules) {
        for (let i = 0; i < alien.modules.length; i++) {
            const mod = alien.modules[i];
            if (mod.hitFlashTimer && mod.hitFlashTimer > 0) {
                mod.hitFlashTimer--;
            }
        }
    }
};
