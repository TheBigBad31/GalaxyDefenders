import { describe, it, expect, vi } from 'vitest';
import { AlienType, BlastZone, Bullet, Player } from '../../types';
import { POWERUP_SIZE } from '../../constants';
import { updateEnemyBullet } from '../bullets/enemy';
import { updatePlayerBullet } from '../bullets/player';
import { getHitbox } from '../collisions/utils';
import { createAlien } from '../formations/utils';
import { updateAlien } from '../aliens/manager';

const makePlayer = (): Player => ({
    id: 'player',
    shipId: 'MATTEWS',
    pos: { x: 468, y: 710 },
    width: 64,
    height: 64,
    color: '#0ea5e9',
    active: true,
    velocity: 1,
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
    missileSequenceActive: false,
    missileWaveStep: 0,
    missileWaveTimer: 0,
    hp: 500,
    maxHp: 500,
    shieldEnergy: 100,
    maxShieldEnergy: 100,
    shieldRegenRate: 0.025,
    isShielding: false,
    lean: 0
});

const stepBullet = (bullet: Bullet, frames: number) => {
    const player = makePlayer();
    const ctx = {
        bullet,
        bullets: [bullet],
        gameTime: 0,
        particles: [],
        playSound: vi.fn(),
        player
    };
    for (let f = 0; f < frames; f++) {
        ctx.gameTime = f;
        updateEnemyBullet(ctx);
    }
};

describe('Diverse Enemy Bullet Mechanics', () => {
    it('expands ENEMY_GALAXY up to ~2.8x its initial size while rotating and keeping center trajectory', () => {
        const b: Bullet = {
            id: 'gal-1',
            pos: { x: 493, y: 100 },
            width: 14,
            height: 14,
            baseWidth: 14,
            baseHeight: 14,
            growthRate: 0.015,
            maxScale: 2.8,
            color: '#38bdf8',
            active: true,
            vx: 0,
            velocity: 2.3,
            isEnemy: true,
            variant: 'ENEMY_GALAXY',
            damage: 15
        };

        const initialCx = b.pos.x + b.width * 0.5;
        stepBullet(b, 140);

        expect(b.width).toBeCloseTo(14 * 2.8, 1);
        expect(b.height).toBeCloseTo(14 * 2.8, 1);
        expect(b.rotation).toBeGreaterThan(10);
        // Center X stays aligned with vx=0 during expansion
        expect(b.pos.x + b.width * 0.5).toBeCloseTo(initialCx, 2);

        // Hitbox scales proportionally (~72% fair-play)
        const box = getHitbox(b);
        expect(box.width).toBeGreaterThan(24);
        expect(box.width).toBeLessThan(b.width);
    });

    it('oscillates ENEMY_WAVE sinusoidally perpendicular to its heading', () => {
        const b: Bullet = {
            id: 'wave-1',
            pos: { x: 500, y: 100 },
            width: 10,
            height: 12,
            color: '#2dd4bf',
            active: true,
            vx: 0,
            velocity: 3,
            isEnemy: true,
            variant: 'ENEMY_WAVE',
            waveAmp: 20,
            waveFreq: 0.13,
            wavePhase: 0,
            damage: 12
        };

        let minX = b.pos.x;
        let maxX = b.pos.x;
        for (let f = 0; f < 60; f++) {
            stepBullet(b, 1);
            minX = Math.min(minX, b.pos.x);
            maxX = Math.max(maxX, b.pos.x);
        }

        expect(maxX - minX).toBeGreaterThan(25);
        expect(b.pos.y).toBeGreaterThan(250);
    });

    it('rotates and curves ENEMY_BOOMERANG trajectory', () => {
        const b: Bullet = {
            id: 'boom-1',
            pos: { x: 300, y: 100 },
            width: 14,
            height: 14,
            color: '#f59e0b',
            active: true,
            vx: -1.5,
            velocity: 2.5,
            isEnemy: true,
            variant: 'ENEMY_BOOMERANG',
            curveAccelX: 0.04,
            curveAccelY: 0.015,
            damage: 14
        };

        stepBullet(b, 60);
        expect(b.vx).toBeGreaterThan(0);
        expect(b.rotation).toBeGreaterThan(10);
    });

    it('widens ENEMY_PLASMA_RING progressively while advancing', () => {
        const b: Bullet = {
            id: 'ring-1',
            pos: { x: 400, y: 100 },
            width: 18,
            height: 10,
            baseWidth: 18,
            baseHeight: 10,
            growthRate: 0.009,
            maxScale: 1.9,
            color: '#fb7185',
            active: true,
            vx: 0,
            velocity: 3,
            isEnemy: true,
            variant: 'ENEMY_PLASMA_RING',
            damage: 16
        };

        stepBullet(b, 120);
        expect(b.width).toBeCloseTo(18 * 1.9, 1);
        expect(b.height).toBeGreaterThan(10);
        expect(b.height).toBeLessThan(b.width);
    });

    it('detonates ENEMY_STASIS into a persistent STASIS slow field zone', () => {
        const blastZones: BlastZone[] = [];
        const b: Bullet = {
            id: 'stasis-1',
            pos: { x: 400, y: 200 },
            width: 16,
            height: 16,
            color: '#38bdf8',
            active: true,
            vx: 0,
            velocity: 2.2,
            isEnemy: true,
            variant: 'ENEMY_STASIS',
            lifeTime: 10,
            damage: 10
        };
        const player = makePlayer();
        const ctx = {
            bullet: b,
            bullets: [b],
            blastZones,
            gameTime: 0,
            particles: [],
            playSound: vi.fn(),
            player
        };
        for (let f = 0; f < 12 && b.active; f++) {
            ctx.gameTime = f;
            updateEnemyBullet(ctx);
        }
        expect(b.active).toBe(false);
        expect(blastZones.length).toBe(1);
        expect(blastZones[0].kind).toBe('STASIS');
        expect(blastZones[0].slowFactor).toBeLessThan(0.5);
        expect(blastZones[0].damage).toBe(0);
    });

    it('fires a visible ENEMY_SNIPER shot reliably after AIMING -> LOCKED cycle', () => {
        const sniper = createAlien(AlienType.SNIPER, 400, 100, 'sniper-test', 1, {
            sniperPhase: 'AIMING',
            sniperTimer: 10
        });
        const bullets: Bullet[] = [];
        const ctx = {
            gameTime: 0,
            currentLevel: 1,
            player: makePlayer(),
            aliens: [sniper],
            bullets,
            particles: [],
            playSound: vi.fn(),
            createExplosion: vi.fn()
        };
        for (let f = 0; f < 60; f++) {
            ctx.gameTime = f;
            updateAlien(sniper, ctx);
        }
        const sniperShots = bullets.filter(b => b.variant === 'ENEMY_SNIPER');
        expect(sniperShots.length).toBe(1);
        expect(sniperShots[0].width).toBeGreaterThanOrEqual(8);
        expect(sniperShots[0].height).toBeGreaterThanOrEqual(28);
    });

    it('uses enlarged power-up dimensions for clear visibility', () => {
        expect(POWERUP_SIZE.width).toBeGreaterThanOrEqual(38);
        expect(POWERUP_SIZE.height).toBeGreaterThanOrEqual(38);
    });

    it('expands PLAYER_FLAME plume cone as it travels (wider for Bolton)', () => {
        const boltonFlame: Bullet = {
            id: 'flame-bolton',
            pos: { x: 493, y: 600 },
            width: 14,
            height: 14,
            baseWidth: 14,
            baseHeight: 14,
            maxScale: 3.4,
            wavePhase: 0,
            rotation: 0,
            color: '#f97316',
            active: true,
            vx: 0,
            velocity: -8,
            isEnemy: false,
            variant: 'PLAYER_FLAME',
            life: 1.0,
            damage: 0.35
        };
        const player = makePlayer();
        player.shipId = 'BOLTON';
        const ctx = {
            bullet: boltonFlame,
            bullets: [boltonFlame],
            gameTime: 0,
            particles: [],
            playSound: vi.fn(),
            player
        };
        for (let f = 0; f < 10; f++) {
            ctx.gameTime = f;
            updatePlayerBullet(ctx);
        }
        expect(boltonFlame.active).toBe(true);
        expect(boltonFlame.width).toBeGreaterThan(28);
        expect(boltonFlame.pos.y).toBeLessThan(550);
    });
});
