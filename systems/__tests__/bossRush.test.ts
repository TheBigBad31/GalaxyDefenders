import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AlienType, BossRushStatus, BossStatus, GameState, VictorySummary } from '../../types';
import { SHIPS } from '../../constants/ships';
import { BOSS_RUSH_STAGES, spawnBossRushBoss } from '../spawning/waveManager';
import { BOSS_RUSH_INTERLUDE_FRAMES, formatBossRushTime } from '../bossRush';
import { GameEngine, GameCallbacks } from '../GameEngine';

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

const createMockCallbacks = () => {
    let lastBossStatus: BossStatus = { active: false, name: '', hp: 0, maxHp: 1, color: '' };
    let lastBossRushStatus: BossRushStatus | null = null;
    let victorySummary: VictorySummary | null = null;

    const callbacks: GameCallbacks = {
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
        setBossStatus: vi.fn((status: BossStatus) => {
            lastBossStatus = status;
        }),
        setBossRushStatus: vi.fn((status: BossRushStatus) => {
            lastBossRushStatus = status;
        }),
        onVictory: vi.fn((summary: VictorySummary) => {
            victorySummary = summary;
        }),
        onGameOver: vi.fn(),
        setCombo: vi.fn(),
    };

    return {
        callbacks,
        getLastBossStatus: () => lastBossStatus,
        getLastBossRushStatus: () => lastBossRushStatus,
        getVictorySummary: () => victorySummary,
    };
};

describe('Boss Rush — Roster, Spawning & Timer Formatting', () => {
    it('defines an escalating 5-boss gauntlet across sectors 1 to 3', () => {
        expect(BOSS_RUSH_STAGES.length).toBe(5);
        expect(BOSS_RUSH_STAGES.map((s) => s.type)).toEqual([
            AlienType.MINI_DREADNOUGHT,
            AlienType.MOTHERSHIP,
            AlienType.SUPREME_MOTHERSHIP,
            AlienType.SUPREME_ARTILLERY,
            AlienType.BOSS,
        ]);

        // Sectors should be monotonically non-decreasing from 1 to 3
        const sectors = BOSS_RUSH_STAGES.map((s) => s.sector);
        expect(sectors[0]).toBe(1);
        expect(sectors[sectors.length - 1]).toBe(3);
        for (let i = 1; i < sectors.length; i++) {
            expect(sectors[i]).toBeGreaterThanOrEqual(sectors[i - 1]);
        }
    });

    it('spawns valid centered boss entities for each stage and returns null out of bounds', () => {
        for (let i = 0; i < BOSS_RUSH_STAGES.length; i++) {
            const boss = spawnBossRushBoss(i);
            expect(boss).not.toBeNull();
            expect(boss!.type).toBe(BOSS_RUSH_STAGES[i].type);
            expect(boss!.hp).toBeGreaterThan(0);
            expect(boss!.hp).toBe(boss!.maxHp);
            expect(boss!.pos.y).toBe(-150);
        }
        expect(spawnBossRushBoss(-1)).toBeNull();
        expect(spawnBossRushBoss(BOSS_RUSH_STAGES.length)).toBeNull();
    });

    it('formats elapsed milliseconds into MM:SS.cc', () => {
        expect(formatBossRushTime(0)).toBe('00:00.00');
        expect(formatBossRushTime(12340)).toBe('00:12.34');
        expect(formatBossRushTime(125990)).toBe('02:05.99');
        expect(formatBossRushTime(-50)).toBe('00:00.00');
    });
});

describe('Boss Rush — GameEngine Lifecycle, Chaining & Victory', () => {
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
    });

    afterEach(() => {
        vi.clearAllMocks();
    });

    it('initializes Boss Rush mode cleanly with interlude, starting kit and no standard waves', () => {
        const canvas = createMockCanvas();
        const { callbacks, getLastBossRushStatus } = createMockCallbacks();
        const engine = new GameEngine(canvas, callbacks);

        engine.initGame(SHIPS[0], 'BOSS_RUSH');
        engine.gameState = GameState.PLAYING;

        expect(engine.gameMode).toBe('BOSS_RUSH');
        expect(engine.level).toBe(BOSS_RUSH_STAGES[0].sector);
        expect(engine.aliens.length).toBe(0);
        expect(engine.player.beamLevel).toBeGreaterThanOrEqual(1);
        expect(engine.player.missileLevel).toBeGreaterThanOrEqual(1);

        const status = getLastBossRushStatus();
        expect(status).not.toBeNull();
        expect(status!.active).toBe(true);
        expect(status!.inInterlude).toBe(true);
        expect(status!.stageIndex).toBe(0);
        expect(status!.totalStages).toBe(BOSS_RUSH_STAGES.length);
        expect(status!.stageName).toBe('MINI DREADNOUGHT');

        // Verify Arcade initialization keeps Boss Rush inactive
        engine.initGame(SHIPS[0], 'ARCADE');
        expect(engine.gameMode).toBe('ARCADE');
        expect(engine.bossRushStatus.active).toBe(false);

        engine.dispose();
    });

    it('spawns bosses directly after interlude, applies recovery bonuses between stages, and triggers Victory after the final boss', () => {
        const canvas = createMockCanvas();
        const { callbacks, getLastBossStatus, getLastBossRushStatus, getVictorySummary } =
            createMockCallbacks();
        const engine = new GameEngine(canvas, callbacks);

        engine.initGame(SHIPS[0], 'BOSS_RUSH');
        engine.gameState = GameState.PLAYING;

        for (let stageIdx = 0; stageIdx < BOSS_RUSH_STAGES.length; stageIdx++) {
            const expectedStage = BOSS_RUSH_STAGES[stageIdx];

            // During interlude, no boss is spawned yet
            expect(engine.bossRushStatus.inInterlude).toBe(true);
            expect(engine.bossRushStatus.stageIndex).toBe(stageIdx);

            // Step through the interlude frames
            for (let f = 0; f < BOSS_RUSH_INTERLUDE_FRAMES; f++) {
                engine.stepFrame();
            }

            // Boss for this stage must now be spawned (and no standard enemy wave)
            const activeBoss = engine.aliens.find((a) => a.active && a.type === expectedStage.type);
            expect(activeBoss).toBeDefined();
            expect(engine.bossRushStatus.inInterlude).toBe(false);

            // Step one more frame to sync BossBar status
            engine.stepFrame();
            expect(getLastBossStatus().active).toBe(true);
            expect(getLastBossStatus().name).toBe(expectedStage.name);

            // Simulate player taking damage before defeating the boss so we can verify interlude recovery
            if (stageIdx < BOSS_RUSH_STAGES.length - 1) {
                engine.player.hp = 40;
                engine.player.shieldEnergy = 20;
            }

            const powerUpsBefore = engine.powerUps.length;
            const scoreBefore = engine.score;

            // Defeat the current boss (deal enough damage through core/hull to ensure hp <= 0 even under shield-gen multiplier)
            engine.applyDamageToAlien(activeBoss!, activeBoss!.maxHp * 10);

            expect(activeBoss!.active).toBe(false);
            expect(engine.score).toBeGreaterThan(scoreBefore);
            // Boss Meltdown cascading blastZone created
            expect(engine.blastZones.some((z) => z.maxRadius >= 90)).toBe(true);

            if (stageIdx < BOSS_RUSH_STAGES.length - 1) {
                const nextStage = BOSS_RUSH_STAGES[stageIdx + 1];
                expect(engine.gameState).toBe(GameState.PLAYING);
                expect(engine.bossRushStatus.inInterlude).toBe(true);
                expect(engine.bossRushStatus.stageIndex).toBe(stageIdx + 1);
                expect(engine.level).toBe(nextStage.sector);

                // Verify recovery bonuses (partial heal + shield recharge + weapon drop)
                expect(engine.player.hp).toBe(Math.min(engine.player.maxHp, 40 + nextStage.recoveryHp));
                expect(engine.player.shieldEnergy).toBe(
                    Math.min(engine.player.maxShieldEnergy, 20 + nextStage.recoveryShield)
                );
                if (nextStage.dropCategory) {
                    expect(engine.powerUps.length).toBeGreaterThan(powerUpsBefore);
                }
            }
        }

        // After the final boss is defeated, game transitions to VICTORY
        expect(engine.gameState).toBe(GameState.VICTORY);
        expect(getLastBossRushStatus()!.completed).toBe(true);

        const summary = getVictorySummary();
        expect(summary).not.toBeNull();
        expect(summary!.mode).toBe('BOSS_RUSH');
        expect(summary!.bossesDefeated).toBe(BOSS_RUSH_STAGES.length);
        expect(summary!.score).toBe(engine.score);
        expect(summary!.level).toBe(3);
        expect(summary!.elapsedMs).toBeGreaterThan(0);

        engine.dispose();
    });
});
