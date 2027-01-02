import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AlienType, GameState } from '../../types';
import { CANVAS_HEIGHT, WAVE_CONFIG } from '../../constants';
import { SHIPS } from '../../constants/ships';
import { GameEngine, GameCallbacks } from '../GameEngine';
import { createAlien } from '../formations/utils';
import { AlienEntity } from '../aliens/entity';

vi.mock('../../utils/graphics', () => ({
    generateAllSprites: () => ({}),
    HD_SHIPS: {},
    HD_ENEMIES: {},
    getTransparentImageCanvas: () => null,
    getScaledSprite: () => null,
    getFlashSprite: () => null,
    colorToRgba: (c: string) => c,
    getGlowSprite: () => null,
}));

vi.mock('../../services/audioService', () => ({
    initAudio: vi.fn(),
    playSound: vi.fn(),
    setVolume: vi.fn(),
    syncBgmWithGameState: vi.fn(),
    disposeBgm: vi.fn(),
}));

vi.mock('../haptics', () => ({
    triggerRumble: vi.fn(),
}));

const createMockCanvas = (): HTMLCanvasElement => {
    const ctx = {
        save: vi.fn(),
        restore: vi.fn(),
        clearRect: vi.fn(),
        fillRect: vi.fn(),
        strokeRect: vi.fn(),
        beginPath: vi.fn(),
        closePath: vi.fn(),
        arc: vi.fn(),
        fill: vi.fn(),
        stroke: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        translate: vi.fn(),
        rotate: vi.fn(),
        scale: vi.fn(),
        drawImage: vi.fn(),
        fillText: vi.fn(),
        setTransform: vi.fn(),
        createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
        createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    } as unknown as CanvasRenderingContext2D;

    return {
        width: 1000,
        height: 820,
        getContext: vi.fn(() => ctx),
        getBoundingClientRect: vi.fn(() => ({ left: 0, top: 0, width: 1000, height: 820 })),
    } as unknown as HTMLCanvasElement;
};

const createMockCallbacks = (): GameCallbacks => ({
    setScore: vi.fn(),
    setTaunt: vi.fn(),
    setLevel: vi.fn(),
    setHp: vi.fn(),
    setMaxHp: vi.fn(),
    setGamepadConnected: vi.fn(),
    setGamepadModel: vi.fn(),
    onTogglePause: vi.fn(),
    setShieldEnergy: vi.fn(),
    setPlayerStats: vi.fn(),
    onCollectPowerUp: vi.fn(),
    setMissileProgress: vi.fn(),
    setBossStatus: vi.fn(),
    setBossRushStatus: vi.fn(),
    onVictory: vi.fn(),
    onGameOver: vi.fn(),
    setCombo: vi.fn(),
});

describe('Persistent Enemies & Wave Pacing (GameEngine)', () => {
    beforeEach(() => {
        if (typeof globalThis.window === 'undefined') {
            (globalThis as any).window = {
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
            };
        }
        if (typeof globalThis.cancelAnimationFrame === 'undefined') {
            (globalThis as any).cancelAnimationFrame = vi.fn();
        }
        if (typeof globalThis.requestAnimationFrame === 'undefined') {
            (globalThis as any).requestAnimationFrame = vi.fn(() => 1);
        }
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('keeps all Wave 1 enemies alive indefinitely without screen saturation, then spawns Wave 2 within emptyClearInterval after clear', () => {
        const engine = new GameEngine(createMockCanvas(), createMockCallbacks());
        engine.initGame(SHIPS[0], 'ARCADE');
        engine.gameState = GameState.PLAYING;
        // Keep player invulnerable for simulation
        engine.player.hp = 999999;
        engine.player.maxHp = 999999;

        // Advance until Wave 1 spawns (30 frames)
        for (let f = 0; f < 35; f++) engine.stepFrame();
        const wave1Count = engine.aliens.length;
        expect(wave1Count).toBeGreaterThanOrEqual(8);

        // Advance 900 more frames (~15s): no enemy disappears and Wave 2 does not flood the screen
        for (let f = 0; f < 900; f++) engine.stepFrame();
        expect(engine.aliens.length).toBe(wave1Count);
        for (const a of engine.aliens) {
            expect(a.active).toBe(true);
            expect(a.hp).toBeGreaterThan(0);
        }

        // Destroy all Wave 1 enemies
        for (const a of [...engine.aliens]) {
            engine.applyDamageToAlien(a, a.hp + 100);
        }
        engine.stepFrame();
        expect(engine.aliens.length).toBe(0);

        // Wave 2 must spawn promptly within emptyClearInterval (45f) + 2f margin
        let spawnedWave2 = false;
        for (let f = 0; f < WAVE_CONFIG.emptyClearInterval + 2; f++) {
            engine.stepFrame();
            if (engine.aliens.length > 0) {
                spawnedWave2 = true;
                break;
            }
        }
        expect(spawnedWave2).toBe(true);
        engine.dispose();
    });

    it('wraps a missed non-path KamikazeAlien back from top instead of deleting it off-screen', () => {
        const kami = createAlien(AlienType.KAMIKAZE, 400, CANVAS_HEIGHT - 10, 'kami-wrap', 2, {
            phase: 'LOCKED',
            lockedVector: { x: 0, y: 1 }
        }) as AlienEntity;

        const ctx = {
            gameTime: 10,
            currentLevel: 2,
            player: {
                pos: { x: 400, y: 700 },
                width: 64,
                height: 64,
            } as any,
            aliens: [kami],
            bullets: [],
            particles: [],
            playSound: vi.fn(),
            createExplosion: vi.fn(),
        };

        for (let f = 0; f < 10; f++) {
            ctx.gameTime = f;
            kami.update(ctx);
        }
        expect(kami.active).toBe(true);
        expect(kami.phase).toBe('TRACKING');
        expect(kami.pos.y).toBeLessThan(100);
    });
});
