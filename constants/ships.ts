

import { ShipConfig } from '../types';

export const SHIPS: ShipConfig[] = [
    {
        id: 'MATTEWS',
        name: 'MATTEWS',
        role: 'DEMOLITION',
        description: 'Expert en explosifs (Rouge). Missiles Lvl 1 et rechargement missiles -15% (204f).',
        color: 'text-red-400',
        paletteKey: 'PLAYER_MATTEWS',
        baseStats: {
            hp: 520,
            maxHp: 520,
            beamLevel: 0,
            missileLevel: 1,
            velocity: 1.00,
            shieldEnergy: 100,
            maxShieldEnergy: 100,
            shieldRegenRate: 0.025,
            shieldRadiusMult: 1.5,
            missileReloadMult: 0.85
        }
    },
    {
        id: 'TOPHE',
        name: 'TOPHE',
        role: 'LOGISTICS',
        description: 'Expert défensif (Cyan). Bouclier 180 / regen rapide, déflexion +8 HP & renvoie 2.5 dmg.',
        color: 'text-cyan-400',
        paletteKey: 'PLAYER_TOPHE',
        baseStats: {
            hp: 550,
            maxHp: 550,
            beamLevel: 1,
            spreadLevel: 0,
            velocity: 0.98,
            shieldEnergy: 180,
            maxShieldEnergy: 180,
            shieldRegenRate: 0.055,
            shieldRadiusMult: 1.65,
            shieldHealOnDeflect: 8,
            shieldReflectDamage: 2.5
        }
    },
    {
        id: 'BOLTON',
        name: 'BOLTON',
        role: 'PYROTECHNIC',
        description: 'Pyromane (Orange). Lance-Flammes Lvl 1 et brûlure prolongée (+33%, 100f).',
        color: 'text-orange-400',
        paletteKey: 'PLAYER_BOLTON',
        baseStats: {
            hp: 500,
            maxHp: 500,
            beamLevel: 0,
            flameLevel: 1,
            velocity: 1.08,
            shieldEnergy: 100,
            maxShieldEnergy: 100,
            shieldRegenRate: 0.025,
            shieldRadiusMult: 1.5,
            burnDuration: 100
        }
    },
    {
        id: 'JEFF',
        name: 'JEFF',
        role: 'TACTICAL',
        description: 'Expert tactique (Violet). Haute mobilité et Sidewinder guidé actif dès le Lvl 1.',
        color: 'text-purple-400',
        paletteKey: 'PLAYER_JEFF',
        baseStats: {
            hp: 460,
            maxHp: 460,
            beamLevel: 0,
            sidewinderLevel: 1,
            velocity: 1.20,
            shieldEnergy: 100,
            maxShieldEnergy: 100,
            shieldRegenRate: 0.030,
            shieldRadiusMult: 1.5,
            sidewinderHomingFromLvl1: true
        }
    },
    {
        id: 'MICKA',
        name: 'MICKA',
        role: 'HEAVY CARGO',
        description: 'Cargo blindé (900 HP, bouclier 80px). Attire tous les bonus et réduit les dégâts de collision de 15%.',
        color: 'text-gray-400',
        paletteKey: 'PLAYER_MICKA',
        baseStats: {
            hp: 900,
            maxHp: 900,
            beamLevel: 1,
            spreadLevel: 1,
            velocity: 0.88,
            shieldEnergy: 140,
            maxShieldEnergy: 140,
            shieldRegenRate: 0.035,
            shieldRadiusMult: 1.25,
            shieldRadius: 80,
            collisionDamageMult: 0.85
        },
        scale: 1.65,
        magnetRadius: 1200
    },
    {
        id: 'BALI',
        name: 'BALI',
        role: 'GALACTIC STAR',
        description: 'Glass-cannon Sang et Or (440 HP). Démarre avec Beam 1 + Spread 1 + Missile 1.',
        color: 'text-yellow-500',
        paletteKey: 'PLAYER_BALI',
        baseStats: {
            hp: 440,
            maxHp: 440,
            beamLevel: 1,
            spreadLevel: 1,
            missileLevel: 1,
            flameLevel: 0,
            sidewinderLevel: 0,
            velocity: 1.12,
            shieldEnergy: 90,
            maxShieldEnergy: 90,
            shieldRegenRate: 0.025,
            shieldRadiusMult: 1.45
        }
    }
];