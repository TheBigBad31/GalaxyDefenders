import { nextEntityId } from '../utils/id';

import { 
  GameState, GameMode, Player, Alien, Bullet, Particle, PowerUp, PowerUpType, AlienType,
  MovementType, BlastZone, Star, Nebula, MissileSize, PlayerStats, PowerUpCategory,
  ShipConfig, BossStatus, BossRushStatus, VictorySummary
} from '../types';
import { 
  CANVAS_WIDTH, CANVAS_HEIGHT, PLAYER_SIZE, BULLET_SIZE, 
  POWERUP_SIZE, ALIEN_CONFIGS, DIFFICULTY_SCALE, WAVE_CONFIG, 
  COLORS, PLAYER_BALANCE, WEAPON_BALANCE, ENEMY_BALANCE,
  DAMAGE_VALUES, getWaveInterval, getWaveFreezeThreshold
} from '../constants';
import { PALETTES } from '../constants/palettes';
import { generateAllSprites } from '../utils/graphics';
import { createPowerUp, spawnWaveEnemies, BOSS_RUSH_STAGES, spawnBossRushBoss } from './spawning';
import {
  BOSS_RUSH_INTERLUDE_FRAMES,
  buildBossRushStatus,
  createInactiveBossRushStatus
} from './bossRush';
import { createAlien } from './formations/utils';
import { drawGame } from './renderer';
import { initAudio, playSound } from '../services/audioService';
import { updateAlien } from './aliens/manager';
import { AlienUpdateContext } from './aliens/types';
import { updateBullet } from './bullets/manager';
import { BulletUpdateContext } from './bullets/types';
import {
  getInputState, InputState, GamepadModel, GamepadPrevState,
  createGamepadPrevState, createInputState, detectGamepadModel
} from './input';
import { triggerRumble } from './haptics';
import { handleCollisions } from './collisions';
import { SpatialGrid } from './collisions/SpatialGrid';
import { ComboState, createComboState, incrementCombo, tickCombo, penalizeComboOnDamage } from './combo';
import { COMBAT_ARENA_BOUNDS } from './paths/runner';
import { applyModularDamage, getBossModuleStats, isSupremeBoss } from './aliens/bossModules';
import { checkBossPhaseTransition } from './aliens/bossPhase';

export interface GameCallbacks {
    setScore: (score: number) => void;
    setTaunt: (taunt: string) => void;
    setLevel: (level: number) => void;
    setHp: (hp: number) => void;
    setMaxHp: (maxHp: number) => void;
    setGamepadConnected: (connected: boolean) => void;
    setGamepadModel?: (model: GamepadModel) => void;
    onTogglePause?: (nextState: GameState.PLAYING | GameState.PAUSED) => void;
    setShieldEnergy: (energy: number) => void;
    setPlayerStats: (stats: PlayerStats) => void;
    onCollectPowerUp: (x: number, y: number, type: PowerUpType, color: string) => void;
    setMissileProgress: (progress: number) => void;
    setBossStatus: (status: BossStatus) => void;
    setBossRushStatus?: (status: BossRushStatus) => void;
    onVictory?: (summary: VictorySummary) => void;
    onGameOver: (reason: string) => void;
    setCombo?: (combo: ComboState) => void;
}

export class GameEngine {
    private canvas: HTMLCanvasElement;
    private ctx: CanvasRenderingContext2D;
    private callbacks: GameCallbacks;
    
    // Game State
    public gameState: GameState = GameState.MENU;
    public gameMode: GameMode = 'ARCADE';
    public score: number = 0;
    public level: number = 1;
    private combo: ComboState = createComboState();

    // Boss Rush State
    public bossRushStatus: BossRushStatus = createInactiveBossRushStatus();
    private bossRushStageIndex: number = 0;
    private bossRushInInterlude: boolean = false;
    private bossRushInterludeTimer: number = 0;
    private bossRushElapsedFrames: number = 0;
    private bossRushCompleted: boolean = false;
    private bossRushBossId: string | null = null;
    private bossRushRecoveryNote: string | undefined = undefined;
    
    // Entities
    public player: Player;
    public aliens: Alien[] = [];
    public bullets: Bullet[] = [];
    public particles: Particle[] = [];
    public powerUps: PowerUp[] = [];
    public blastZones: BlastZone[] = [];
    public stars: Star[] = [];
    public nebulas: Nebula[] = [];

    // System State
    private spriteCache: Record<string, HTMLCanvasElement> = {};
    private grid: SpatialGrid;
    private bossActive: boolean = false;
    private lastBossStatusKey: string = '';
    private bossRef: Alien | null = null;
    private ufoRef: Alien | null = null;
    private particleSeq: number = 0;
    private collisionCtx: any;
    private boundCreateExplosion: GameEngine['createExplosion'];
    private alienUpdateCtx: AlienUpdateContext;
    private bulletUpdateCtx: BulletUpdateContext;
    
    // Wave Management
    private wave: number = 0;
    private waveTimer: number = 30;
    private wavesSinceLastPowerUpDrop: number = 0;
    
    // Loop & Time
    private animationFrameId: number = 0;
    private lastTime: number = 0;
    private gameTime: number = 0;
    
    // Inputs
    private keys: { [key: string]: boolean } = {};
    private prevGamepadState: GamepadPrevState = createGamepadPrevState();
    private inputState: InputState = createInputState();
    private lastGamepadConnected: boolean = false;
    private lastGamepadModel: GamepadModel = null;
    private audioUnlockedByGamepad: boolean = false;
    private prevGameState: GameState = GameState.MENU;
    private suppressFireUntilRelease: boolean = false;
    private suppressShieldUntilRelease: boolean = false;
    private suppressMissileUntilRelease: boolean = false;

    // UI Throttling
    private lastUiShield: number = -1;
    private lastUiMissile: number = -1;

    constructor(canvas: HTMLCanvasElement, callbacks: GameCallbacks) {
        this.canvas = canvas;
        const context = canvas.getContext('2d', { alpha: false });
        if (!context) throw new Error("Could not get 2D context");
        this.ctx = context;
        this.callbacks = callbacks;
        
        // Initialize Spatial Grid (Cell size 100 seems good for 800x600)
        this.grid = new SpatialGrid(100);

        // Initial Dummy Player
        this.player = this.createDefaultPlayer();
        this.boundCreateExplosion = this.createExplosion.bind(this);

        // Reusable hot-loop update contexts (zero per-frame object / closure allocation)
        this.alienUpdateCtx = {
            gameTime: 0,
            currentLevel: 1,
            player: this.player,
            aliens: this.aliens,
            bullets: this.bullets,
            particles: this.particles,
            playSound,
            createExplosion: this.boundCreateExplosion
        };
        this.bulletUpdateCtx = {
            bullet: null as any,
            bullets: this.bullets,
            blastZones: this.blastZones,
            gameTime: 0,
            particles: this.particles,
            playSound,
            player: this.player,
            aliens: this.aliens
        };

        // Reusable collision context (zero per-frame object / closure allocation)
        const scoreRef = { current: this.score };
        const bossActiveRef = { current: this.bossActive };
        const canvasRef = { current: this.canvas };
        this.collisionCtx = {
            player: this.player,
            aliens: this.aliens,
            bullets: this.bullets,
            blastZones: this.blastZones,
            particles: this.particles,
            powerUps: this.powerUps,
            grid: this.grid,
            gameTime: 0,
            scoreRef,
            setScore: (s: number) => { this.score = s; this.callbacks.setScore(s); },
            setHp: (hp: number) => { this.player.hp = hp; this.callbacks.setHp(hp); },
            createExplosion: this.boundCreateExplosion,
            playSound,
            triggerMissileBlast: this.triggerMissileBlast.bind(this),
            handleGameOver: this.handleGameOver.bind(this),
            handleAlienHit: this.handleAlienHit.bind(this),
            onDeflect: () => {
                this.combo = incrementCombo(this.combo, 2);
                this.callbacks.setCombo?.(this.combo);
                triggerRumble('SHIELD_DEFLECT');
            },
            handlePlayerHit: this.handlePlayerHit.bind(this),
            onCollectPowerUp: this.callbacks.onCollectPowerUp,
            updateStats: this.updatePlayerStatsUI.bind(this),
            bossActiveRef,
            canvasRef
        };

        // Initialize Input Listeners
        window.addEventListener('keydown', this.handleKeyDown);
        window.addEventListener('keyup', this.handleKeyUp);
        window.addEventListener('gamepadconnected', this.handleGamepadConnected);
        window.addEventListener('gamepaddisconnected', this.handleGamepadDisconnected);

        // Initialize Graphics & Background
        this.initGraphics();
    }

    private createDefaultPlayer(): Player {
        return {
            id: 'player', shipId: 'MATTEWS',
            pos: { x: CANVAS_WIDTH / 2 - PLAYER_SIZE.width / 2, y: CANVAS_HEIGHT - 110 },
            width: PLAYER_SIZE.width, height: PLAYER_SIZE.height, color: '#0ea5e9',
            active: true, velocity: 1.0,
            beamTimer: 0, spreadTimer: 0, flameTimer: 0, sidewinderTimer: 0,
            beamLevel: 0, spreadLevel: 0, flameLevel: 0, sidewinderLevel: 0, missileLevel: 0,
            missileCooldown: 0, missileSequenceActive: false, missileWaveStep: 0, missileWaveTimer: 0,
            hp: PLAYER_BALANCE.MAX_HP, maxHp: PLAYER_BALANCE.MAX_HP,
            shieldEnergy: PLAYER_BALANCE.SHIELD.MAX_ENERGY, maxShieldEnergy: PLAYER_BALANCE.SHIELD.MAX_ENERGY,
            shieldRegenRate: PLAYER_BALANCE.SHIELD.REGEN_RATE, isShielding: false, lean: 0
        };
    }

    private initGraphics() {
        try {
            this.spriteCache = generateAllSprites();
        } catch (e) {
            console.error("Critical error generating sprites:", e);
            this.spriteCache = {};
        }

        // Init Background (3-layer Raiden-style parallax starfield & nebulae)
        this.stars = [];
        for (let i = 0; i < 180; i++) {
            const roll = Math.random();
            const isForeground = roll > 0.85;
            const isMidground = !isForeground && roll > 0.45;
            this.stars.push({
                x: Math.random() * CANVAS_WIDTH,
                y: Math.random() * CANVAS_HEIGHT,
                size: isForeground ? 2.0 : isMidground ? 1.4 : 1,
                speed: isForeground ? Math.random() * 2.5 + 3.2 : isMidground ? Math.random() * 1.2 + 1.4 : Math.random() * 0.5 + 0.5,
                alpha: isForeground ? Math.random() * 0.13 + 0.32 : isMidground ? Math.random() * 0.12 + 0.22 : Math.random() * 0.1 + 0.15
            });
        }
        this.nebulas = [];
        const nebulaColors = ['#261047', '#0e2847', '#3b0e26'];
        for (let i = 0; i < 7; i++) {
            this.nebulas.push({
                x: Math.random() * CANVAS_WIDTH,
                y: Math.random() * CANVAS_HEIGHT,
                size: Math.random() * 180 + 140,
                color: nebulaColors[Math.floor(Math.random() * nebulaColors.length)],
                speed: Math.random() * 0.4 + 0.35
            });
        }
    }

    public dispose() {
        window.removeEventListener('keydown', this.handleKeyDown);
        window.removeEventListener('keyup', this.handleKeyUp);
        window.removeEventListener('gamepadconnected', this.handleGamepadConnected);
        window.removeEventListener('gamepaddisconnected', this.handleGamepadDisconnected);
        cancelAnimationFrame(this.animationFrameId);
    }

    // --- INPUT HANDLERS ---
    private handleKeyDown = (e: KeyboardEvent) => {
        if (
            this.gameState === GameState.PLAYING &&
            (e.code === 'ArrowUp' ||
                e.code === 'ArrowDown' ||
                e.code === 'ArrowLeft' ||
                e.code === 'ArrowRight' ||
                e.code === 'Space')
        ) {
            e.preventDefault();
        }
        this.keys[e.code] = true;
        this.keys[e.key] = true;
    };
    private handleKeyUp = (e: KeyboardEvent) => {
        this.keys[e.code] = false;
        this.keys[e.key] = false;
    };
    private handleGamepadConnected = (e?: Event) => {
        const gp = (e as GamepadEvent | undefined)?.gamepad;
        if (!this.lastGamepadConnected) {
            this.lastGamepadConnected = true;
            this.callbacks.setGamepadConnected(true);
        }
        const model = gp ? detectGamepadModel(gp.id) : this.lastGamepadModel;
        if (model !== this.lastGamepadModel) {
            this.lastGamepadModel = model;
            this.callbacks.setGamepadModel?.(model);
        }
        playSound('SHIELD');
    };
    private handleGamepadDisconnected = () => {
        let gps: (Gamepad | null)[] | null = null;
        if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
            try {
                gps = navigator.getGamepads() as (Gamepad | null)[];
            } catch {
                gps = null;
            }
        }
        let stillConnected = false;
        let nextModel: GamepadModel = null;
        if (gps) {
            for (let i = 0; i < gps.length; i++) {
                const gp = gps[i];
                if (gp && gp.connected) {
                    stillConnected = true;
                    nextModel = detectGamepadModel(gp.id);
                    break;
                }
            }
        }
        if (stillConnected !== this.lastGamepadConnected) {
            this.lastGamepadConnected = stillConnected;
            this.callbacks.setGamepadConnected(stillConnected);
        }
        if (nextModel !== this.lastGamepadModel) {
            this.lastGamepadModel = nextModel;
            this.callbacks.setGamepadModel?.(nextModel);
        }
    };

    // --- GAME CONTROL ---

    public start() {
        if (!this.animationFrameId) {
            this.lastTime = performance.now();
            this.loop(this.lastTime);
        }
    }

    public stop() {
        cancelAnimationFrame(this.animationFrameId);
        this.animationFrameId = 0;
    }

    public initGame(selectedShip: ShipConfig, mode: GameMode = 'ARCADE') {
        // Determine Ship Scale
        const scale = selectedShip.scale || 1.0;
        const w = PLAYER_SIZE.width * scale;
        const h = PLAYER_SIZE.height * scale;

        this.gameMode = mode;

        this.player = {
            id: 'player', 
            shipId: selectedShip.id,
            pos: { x: CANVAS_WIDTH / 2 - w / 2, y: CANVAS_HEIGHT - 110 },
            width: w, 
            height: h, 
            color: PALETTES[selectedShip.paletteKey as keyof typeof PALETTES]?.['3'] || '#0ea5e9',
            active: true, velocity: 1.0,
            beamTimer: 0, spreadTimer: 0, flameTimer: 0, sidewinderTimer: 0,
            beamLevel: 0, spreadLevel: 0, flameLevel: 0, sidewinderLevel: 0, missileLevel: 0,
            missileCooldown: 0, missileSequenceActive: false, missileWaveStep: 0, missileWaveTimer: 0,
            hp: PLAYER_BALANCE.MAX_HP, maxHp: PLAYER_BALANCE.MAX_HP,
            shieldEnergy: PLAYER_BALANCE.SHIELD.MAX_ENERGY, maxShieldEnergy: PLAYER_BALANCE.SHIELD.MAX_ENERGY,
            shieldRegenRate: PLAYER_BALANCE.SHIELD.REGEN_RATE, isShielding: false, lean: 0,
            magnetRadius: selectedShip.magnetRadius
        };

        if (selectedShip.baseStats) {
            Object.assign(this.player, selectedShip.baseStats);
        }

        if (mode === 'BOSS_RUSH') {
            this.player.beamLevel = Math.max(this.player.beamLevel, 1);
            this.player.missileLevel = Math.max(this.player.missileLevel, 1);
        }

        this.level = mode === 'BOSS_RUSH' ? BOSS_RUSH_STAGES[0].sector : 1;
        this.wave = 0;
        this.waveTimer = 30;
        this.wavesSinceLastPowerUpDrop = 0;
        this.score = 0;
        this.gameTime = 0;
        
        // Reset Entities
        this.aliens = [];
        this.bullets = [];
        this.particles = [];
        this.powerUps = [];
        this.blastZones = [];
        this.bossActive = false;
        this.bossRef = null;
        this.ufoRef = null;

        // Reset Boss Rush state
        this.bossRushStageIndex = 0;
        this.bossRushInInterlude = mode === 'BOSS_RUSH';
        this.bossRushInterludeTimer = mode === 'BOSS_RUSH' ? BOSS_RUSH_INTERLUDE_FRAMES : 0;
        this.bossRushElapsedFrames = 0;
        this.bossRushCompleted = false;
        this.bossRushBossId = null;
        this.bossRushRecoveryNote = undefined;

        if (mode === 'BOSS_RUSH') {
            this.bossRushStatus = buildBossRushStatus({
                stage: BOSS_RUSH_STAGES[0],
                stageIndex: 0,
                totalStages: BOSS_RUSH_STAGES.length,
                inInterlude: true,
                interludeRemainingFrames: BOSS_RUSH_INTERLUDE_FRAMES,
                elapsedFrames: 0,
                completed: false,
            });
        } else {
            this.bossRushStatus = createInactiveBossRushStatus();
        }
        
        // Reset UI
        this.callbacks.setLevel(this.level);
        this.callbacks.setHp(this.player.hp);
        this.callbacks.setMaxHp(this.player.maxHp);
        this.callbacks.setShieldEnergy(this.player.shieldEnergy);
        this.callbacks.setMissileProgress(100);
        this.callbacks.setBossStatus({ active: false, name: '', hp: 0, maxHp: 1, color: '' });
        this.callbacks.setBossRushStatus?.(this.bossRushStatus);
        this.callbacks.setScore(0);
        this.combo = createComboState();
        this.callbacks.setCombo?.(this.combo);
        this.callbacks.setTaunt("");
        
        this.updatePlayerStatsUI();
        
        this.lastUiShield = -1;
        this.lastUiMissile = -1;
        this.lastBossStatusKey = '';
    }

    /**
     * Advances a single fixed simulation frame (60Hz). Useful for deterministic tests.
     */
    public stepFrame(dt: number = this.FIXED_DT) {
        this.update(dt);
    }

    /**
     * Applies damage to an alien through the standard hit pipeline (modular bosses, phase transitions, drops, Boss Rush progression).
     */
    public applyDamageToAlien(alien: Alien, damage: number = 1, moduleId?: string) {
        this.handleAlienHit(alien, damage, moduleId);
    }

    public spawnAlien(type: AlienType) {
        const startX = CANVAS_WIDTH / 2 - 20;
        this.aliens.push(
            createAlien(type, startX, 100, 'debug', this.level, {
                movementType: MovementType.STRAIGHT,
                startX,
                timeOffset: 0,
                vy: 0.5
            })
        );
    }

    public spawnPowerUp(x?: number, y?: number, specificType?: PowerUpType, specificCategory?: PowerUpCategory) {
        const px = x ?? Math.random() * (CANVAS_WIDTH - POWERUP_SIZE.width - 40) + 20;
        const py = y ?? -50;
        this.powerUps.push(createPowerUp(px, py, specificType, specificCategory));
    }

    // --- MAIN LOOP ---
    private accumulator: number = 0;
    private readonly FIXED_DT: number = 1000 / 60;

    private loop = (time: number) => {
        const rawDt = time - this.lastTime;
        this.lastTime = time;
        const dt = Math.min(Math.max(rawDt, 0), 100);
        this.accumulator += dt;

        while (this.accumulator >= this.FIXED_DT) {
            this.update(this.FIXED_DT);
            this.accumulator -= this.FIXED_DT;
        }

        this.draw();

        this.animationFrameId = requestAnimationFrame(this.loop);
    };

    private update(dt: number) {
        this.gameTime++;
        const input = getInputState(
            this.keys,
            this.prevGamepadState,
            this.callbacks.setGamepadConnected,
            this.lastGamepadConnected,
            performance.now(),
            this.inputState
        );

        // Synchronize gamepad connection & model state (prevents 60Hz setGamepadConnected calls on disconnect)
        this.lastGamepadConnected = input.gamepadConnected;
        if (input.gamepadModel !== this.lastGamepadModel) {
            this.lastGamepadModel = input.gamepadModel;
            this.callbacks.setGamepadModel?.(input.gamepadModel);
        }

        // Unlock Web Audio on first gamepad button press
        if (!this.audioUnlockedByGamepad && input.anyGamepadButtonPressed) {
            this.audioUnlockedByGamepad = true;
            initAudio();
        }

        // Options button (rising edge): toggle PLAYING <-> PAUSED
        if (input.justPressed.pause) {
            if (this.gameState === GameState.PLAYING) {
                this.gameState = GameState.PAUSED;
                this.prevGameState = GameState.PAUSED;
                this.callbacks.onTogglePause?.(GameState.PAUSED);
                return;
            } else if (this.gameState === GameState.PAUSED) {
                this.gameState = GameState.PLAYING;
                this.callbacks.onTogglePause?.(GameState.PLAYING);
                return;
            }
        }

        if (this.gameState !== GameState.PLAYING) {
             // Handle menu navigation inputs if needed, though handled by React usually
             this.prevGameState = this.gameState;
             return;
        }

        // Suppress actions already held across a transition into PLAYING
        // (e.g. ✕ from ShipSelection, ○/✕ from PauseOverlay) until released once.
        if (this.prevGameState !== GameState.PLAYING) {
            this.prevGameState = GameState.PLAYING;
            this.suppressFireUntilRelease = input.fire;
            this.suppressShieldUntilRelease = input.shield;
            this.suppressMissileUntilRelease = input.missile;
        }
        if (this.suppressFireUntilRelease) {
            if (!input.fire) this.suppressFireUntilRelease = false;
            else input.fire = false;
        }
        if (this.suppressShieldUntilRelease) {
            if (!input.shield) this.suppressShieldUntilRelease = false;
            else input.shield = false;
        }
        if (this.suppressMissileUntilRelease) {
            if (!input.missile) this.suppressMissileUntilRelease = false;
            else input.missile = false;
        }

        const nextCombo = tickCombo(this.combo);
        if (nextCombo !== this.combo) {
            this.combo = nextCombo;
            if (this.combo.timer % 6 === 0 || this.combo.count === 0) {
                this.callbacks.setCombo?.(this.combo);
            }
        }

        // --- UPDATE LOGIC (Ported from GameCanvas) ---
        
        this.updateBossStatus();
        this.updatePlayer(input);
        this.updateBackground();
        this.updateWaveLogic();
        this.updateShooting(input);
        this.updateEntities();
        this.updateCollisions();
        this.cleanupEntities();
    }

    private draw() {
        drawGame(this.ctx, {
            player: this.player,
            aliens: this.aliens,
            bullets: this.bullets,
            powerUps: this.powerUps,
            particles: this.particles,
            blastZones: this.blastZones,
            stars: this.stars,
            nebulas: this.nebulas,
            ufo: this.ufoRef,
            bossActive: this.bossActive,
            gameTime: this.gameTime,
            level: this.level,
            state: this.gameState
        }, this.spriteCache);
    }

    // --- UPDATE SUB-SYSTEMS ---

    private isActiveStageBoss(alien: Alien): boolean {
        if (this.gameMode === 'BOSS_RUSH') {
            return this.bossRushBossId !== null && alien.id === this.bossRushBossId;
        }
        return isSupremeBoss(alien.type);
    }

    private emitBossRushStatus() {
        if (this.gameMode !== 'BOSS_RUSH') return;
        const stage = BOSS_RUSH_STAGES[this.bossRushStageIndex] ?? BOSS_RUSH_STAGES[BOSS_RUSH_STAGES.length - 1] ?? null;
        this.bossRushStatus = buildBossRushStatus({
            stage,
            stageIndex: this.bossRushStageIndex,
            totalStages: BOSS_RUSH_STAGES.length,
            inInterlude: this.bossRushInInterlude,
            interludeRemainingFrames: this.bossRushInterludeTimer,
            elapsedFrames: this.bossRushElapsedFrames,
            completed: this.bossRushCompleted,
            recoveryNote: this.bossRushRecoveryNote,
        });
        this.callbacks.setBossRushStatus?.(this.bossRushStatus);
    }

    private updateBossStatus() {
        let boss: Alien | null = null;
        let ufo: Alien | null = null;
        const aliens = this.aliens;
        for (let i = 0; i < aliens.length; i++) {
            const a = aliens[i];
            if (!a.active) continue;
            if (a.type === AlienType.UFO) ufo = a;
            else if (this.isActiveStageBoss(a)) {
                boss = a;
            }
        }
        this.bossRef = boss;
        this.ufoRef = ufo;

        if (boss) {
            const phase = boss.bossPhase ?? 1;
            const modStats = getBossModuleStats(boss);
            const displayName =
                this.gameMode === 'BOSS_RUSH'
                    ? (BOSS_RUSH_STAGES[this.bossRushStageIndex]?.name ?? boss.type.replace(/_/g, ' '))
                    : boss.type.replace(/_/g, ' ');
            const key = `${boss.id}:${Math.ceil(boss.hp)}:${phase}:${modStats.activeModules}/${modStats.totalModules}:${modStats.shieldProtected}`;
            if (this.lastBossStatusKey !== key) {
                this.callbacks.setBossStatus({
                    active: true,
                    name: displayName,
                    hp: boss.hp,
                    maxHp: boss.maxHp,
                    color: boss.color,
                    phase,
                    activeModules: modStats.activeModules,
                    totalModules: modStats.totalModules,
                    shieldProtected: modStats.shieldProtected
                });
                this.lastBossStatusKey = key;
            }
        } else {
            if (this.lastBossStatusKey !== '') {
                this.callbacks.setBossStatus({ active: false, name: '', hp: 0, maxHp: 1, color: '' });
                this.lastBossStatusKey = '';
            }
        }
    }

    private getStasisSlowMultiplier(cx: number, cy: number): number {
        const zones = this.blastZones;
        let mult = 1.0;
        for (let i = 0; i < zones.length; i++) {
            const z = zones[i];
            if (z.kind !== 'STASIS' || z.life <= 0) continue;
            const dx = cx - z.x;
            const dy = cy - z.y;
            if (dx * dx + dy * dy <= z.radius * z.radius) {
                const factor = z.slowFactor ?? 0.38;
                if (factor < mult) mult = factor;
            }
        }
        return mult;
    }

    private updatePlayer(input: InputState) {
        const player = this.player;
        const playerStasis = this.getStasisSlowMultiplier(
            player.pos.x + player.width * 0.5,
            player.pos.y + player.height * 0.5
        );
        player.pos.x += input.dx * PLAYER_BALANCE.SPEED * (player.velocity || 1.0) * playerStasis;
        player.pos.y += input.dy * PLAYER_BALANCE.SPEED * (player.velocity || 1.0) * playerStasis;
        player.pos.x = Math.max(0, Math.min(CANVAS_WIDTH - player.width, player.pos.x));
        player.pos.y = Math.max(0, Math.min(CANVAS_HEIGHT - player.height, player.pos.y));

        // Lean
        if (input.dx < -0.1) player.lean = Math.max(-2, player.lean - 0.2); 
        else if (input.dx > 0.1) player.lean = Math.min(2, player.lean + 0.2); 
        else {
            if (player.lean > 0.1) player.lean -= 0.2;
            else if (player.lean < -0.1) player.lean += 0.2;
            else player.lean = 0;
        }

        // Shield
        if (input.shield && player.shieldEnergy > 0) {
            player.isShielding = true;
            player.shieldEnergy -= PLAYER_BALANCE.SHIELD.DRAIN_RATE;
            if (player.shieldEnergy < 0) player.shieldEnergy = 0;
            if (this.gameTime % 15 === 0) playSound('SHIELD');
        } else {
            player.isShielding = false;
            if (player.shieldEnergy < player.maxShieldEnergy) player.shieldEnergy += player.shieldRegenRate; 
        }

        // UI Throttling: Shield
        if (this.gameTime % 4 === 0 || player.shieldEnergy <= 0 || player.shieldEnergy >= player.maxShieldEnergy) {
            if (Math.abs(player.shieldEnergy - this.lastUiShield) > 0.5) {
                this.callbacks.setShieldEnergy(player.shieldEnergy);
                this.lastUiShield = player.shieldEnergy;
            }
        }

        // Magnet
        if (player.magnetRadius && player.magnetRadius > 0) {
            this.powerUps.forEach(p => {
                if (!p.active) return;
                const cx = player.pos.x + player.width/2;
                const cy = player.pos.y + player.height/2;
                const pcx = p.pos.x + p.width/2;
                const pcy = p.pos.y + p.height/2;
                const dist = Math.hypot(cx - pcx, cy - pcy);
                
                if (dist < player.magnetRadius!) {
                    const angle = Math.atan2(cy - pcy, cx - pcx);
                    const magnetSpeed = 12;
                    const pullStrength = 0.15;
                    const targetVx = Math.cos(angle) * magnetSpeed;
                    const targetVy = Math.sin(angle) * magnetSpeed;
                    p.vx = p.vx * (1 - pullStrength) + targetVx * pullStrength;
                    p.vy = p.vy * (1 - pullStrength) + targetVy * pullStrength;
                }
            });
        }

        // Cooldowns
        if (player.missileCooldown > 0) player.missileCooldown--;
        if (player.flameTimer > 0) player.flameTimer--;
        if (player.sidewinderTimer > 0) player.sidewinderTimer--;
        if (player.beamTimer > 0) player.beamTimer--;
        if (player.spreadTimer > 0) player.spreadTimer--;

        // UI Throttling: Missiles
        if (this.gameTime % 4 === 0 || player.missileCooldown <= 0) {
            const effectiveReload = Math.round(WEAPON_BALANCE.MISSILE.RELOAD_TIME * (player.missileReloadMult ?? 1.0));
            let currentProgress = 100;
            if (player.missileCooldown > 0) {
                currentProgress = Math.max(0, 100 - (player.missileCooldown / effectiveReload) * 100);
            }
            if (Math.abs(currentProgress - this.lastUiMissile) > 0.5) {
                this.callbacks.setMissileProgress(currentProgress);
                this.lastUiMissile = currentProgress;
            }
        }
    }

    private updateBackground() {
        const stars = this.stars;
        for (let i = 0; i < stars.length; i++) {
            const star = stars[i];
            star.y += star.speed;
            if (star.y > CANVAS_HEIGHT) { star.y = 0; star.x = Math.random() * CANVAS_WIDTH; }
        }
        const nebulas = this.nebulas;
        for (let i = 0; i < nebulas.length; i++) {
            const neb = nebulas[i];
            neb.y += neb.speed;
            if (neb.y > CANVAS_HEIGHT + neb.size) { neb.y = -neb.size; neb.x = Math.random() * CANVAS_WIDTH; }
        }
        if (this.gameTime % 3 === 0 && this.player.active) {
            this.particles.push({
                id: `p${this.particleSeq++}`, pos: { x: this.player.pos.x + this.player.width / 2 - 2, y: this.player.pos.y + this.player.height },
                velocity: { x: (Math.random() - 0.5), y: Math.random() * 2 + 2 }, life: 0.8, color: PALETTES.PLAYER['4'], size: Math.random() * 3 + 2
            });
        }
    }

    private updateWaveLogic() {
        if (this.gameMode === 'BOSS_RUSH') {
            this.updateBossRushLogic();
            return;
        }

        if (!this.bossActive) {
            if (this.wave < WAVE_CONFIG.wavesPerLevel) {
                const freezeThreshold = getWaveFreezeThreshold(this.level);
                let activeWaveAliens = 0;
                for (let i = 0; i < this.aliens.length; i++) {
                    const a = this.aliens[i];
                    if (a.active && a.type !== AlienType.UFO) {
                        activeWaveAliens++;
                    }
                }

                // Accelerate timer to emptyClearInterval (45f = 0.75s) as soon as all wave enemies are destroyed
                if (this.wave > 0 && activeWaveAliens === 0 && this.waveTimer > WAVE_CONFIG.emptyClearInterval) {
                    this.waveTimer = WAVE_CONFIG.emptyClearInterval;
                }

                // Persistent enemies never leave on their own: gate next wave strictly to avoid screen saturation.
                // - Wave 1 (this.wave === 0) spawns on initial timer.
                // - Boss wave (next wave === wavesPerLevel) waits for complete arena clear.
                // - Regular waves only tick down when arena is cleared or nearly cleared (<= 2 stragglers) and below freezeThreshold.
                const isNextWaveBoss = this.wave + 1 >= WAVE_CONFIG.wavesPerLevel;
                const canAdvanceTimer =
                    this.wave === 0 ||
                    activeWaveAliens === 0 ||
                    (!isNextWaveBoss && activeWaveAliens <= 2 && this.aliens.length < freezeThreshold);

                if (canAdvanceTimer) {
                    this.waveTimer--;
                }

                if (this.waveTimer <= 0) {
                    this.wave++;
                    this.wavesSinceLastPowerUpDrop++;
                    const newEnemies = spawnWaveEnemies(this.level, this.wave);
                    this.aliens.push(...newEnemies);

                    const bossTypes = [AlienType.BOSS, AlienType.SUPREME_MOTHERSHIP, AlienType.SUPREME_ARTILLERY];
                    const hasBoss = newEnemies.some(a => bossTypes.includes(a.type));

                    if (hasBoss) {
                        this.bossActive = true;
                        this.createExplosion(CANVAS_WIDTH / 2, 100, '#ff0000', 'MASSIVE');
                        playSound('BOSS_SPAWN');
                    }

                    this.waveTimer = getWaveInterval(this.level);
                }
            } else if (this.aliens.length === 0) {
                this.level += 1;
                this.wave = 0;
                this.callbacks.setLevel(this.level);
                this.createExplosion(CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2, '#00ffff', 'MASSIVE');
                this.score += DIFFICULTY_SCALE.levelBonus * this.level;
                this.callbacks.setScore(this.score);
                this.waveTimer = 180;
            }
        }
    }

    private updateBossRushLogic() {
        if (this.bossRushCompleted) return;

        this.bossRushElapsedFrames++;

        if (this.bossRushInInterlude) {
            this.bossRushInterludeTimer--;
            if (this.bossRushInterludeTimer <= 0) {
                const boss = spawnBossRushBoss(this.bossRushStageIndex);
                if (boss) {
                    this.aliens.push(boss);
                    this.bossActive = true;
                    this.bossRushBossId = boss.id;
                    this.bossRushInInterlude = false;
                    this.bossRushRecoveryNote = undefined;
                    this.createExplosion(CANVAS_WIDTH / 2, 100, '#ff0000', 'MASSIVE');
                    playSound('BOSS_SPAWN');
                    this.emitBossRushStatus();
                    return;
                }
            }
        }

        if (this.bossRushElapsedFrames % 6 === 0) {
            this.emitBossRushStatus();
        }
    }

    private onBossRushBossDefeated(boss: Alien) {
        this.bossActive = false;
        this.bossRushBossId = null;
        triggerRumble('BOSS_EXPLOSION');
        this.callbacks.setBossStatus({ active: false, name: '', hp: 0, maxHp: 1, color: '' });
        this.lastBossStatusKey = '';

        // Trigger Boss Meltdown cascading HD explosion
        const cx = boss.pos.x + boss.width / 2;
        const cy = boss.pos.y + boss.height / 2;
        this.createExplosion(cx, cy, '#f97316', 'MASSIVE');
        this.blastZones.push({
            id: `meltdown-${Date.now()}-${Math.random()}`,
            x: cx,
            y: cy,
            radius: 110,
            maxRadius: 110,
            life: 1.0,
            decay: 0.025,
            color: '#f97316',
            damage: 0,
            damageTimer: 0,
            damageInterval: 999,
            ticksRemaining: 0,
        });

        // Clear stray minions & enemy projectiles for a clean interlude
        for (let i = 0; i < this.aliens.length; i++) {
            const other = this.aliens[i];
            if (other.id !== boss.id && other.active) {
                other.hp = 0;
                other.active = false;
                this.createExplosion(
                    other.pos.x + other.width / 2,
                    other.pos.y + other.height / 2,
                    other.color,
                    'SMALL'
                );
            }
        }
        for (let i = 0; i < this.bullets.length; i++) {
            if (this.bullets[i].isEnemy) {
                this.bullets[i].active = false;
            }
        }

        // Stage clear bonus
        this.score += DIFFICULTY_SCALE.levelBonus * (this.bossRushStageIndex + 1);
        this.callbacks.setScore(this.score);

        // Advance to next Boss Rush stage or trigger Victory
        this.bossRushStageIndex++;
        if (this.bossRushStageIndex >= BOSS_RUSH_STAGES.length) {
            this.bossRushCompleted = true;
            this.bossRushInInterlude = false;
            this.bossRushInterludeTimer = 0;
            this.gameState = GameState.VICTORY;
            this.emitBossRushStatus();
            this.callbacks.onVictory?.({
                mode: 'BOSS_RUSH',
                score: this.score,
                level: this.level,
                elapsedMs: Math.round((this.bossRushElapsedFrames / 60) * 1000),
                bossesDefeated: BOSS_RUSH_STAGES.length,
            });
            return;
        }

        const nextStage = BOSS_RUSH_STAGES[this.bossRushStageIndex];
        if (nextStage.sector !== this.level) {
            this.level = nextStage.sector;
            this.callbacks.setLevel(this.level);
        }

        // Interlude recovery bonus (partial heal + shield recharge + weapon drop)
        const prevHp = this.player.hp;
        const prevShield = this.player.shieldEnergy;
        if (nextStage.recoveryHp > 0) {
            this.player.hp = Math.min(this.player.maxHp, this.player.hp + nextStage.recoveryHp);
            this.callbacks.setHp(this.player.hp);
        }
        if (nextStage.recoveryShield > 0) {
            this.player.shieldEnergy = Math.min(
                this.player.maxShieldEnergy,
                this.player.shieldEnergy + nextStage.recoveryShield
            );
            this.callbacks.setShieldEnergy(this.player.shieldEnergy);
            this.lastUiShield = this.player.shieldEnergy;
        }
        if (nextStage.dropCategory) {
            const pu = createPowerUp(
                CANVAS_WIDTH / 2 - POWERUP_SIZE.width / 2,
                160,
                undefined,
                nextStage.dropCategory
            );
            pu.vx = 0;
            pu.vy = 1.1;
            this.powerUps.push(pu);
        }
        playSound('POWERUP');

        const healed = Math.max(0, Math.round(this.player.hp - prevHp));
        const shielded = Math.max(0, Math.round(this.player.shieldEnergy - prevShield));
        const parts: string[] = [];
        if (healed > 0) parts.push(`+${healed} HP`);
        if (shielded > 0) parts.push(`+${shielded}% SHIELD`);
        if (nextStage.dropCategory) parts.push(`${nextStage.dropCategory} DROP`);
        this.bossRushRecoveryNote = parts.length > 0 ? parts.join(' • ') : 'SYSTEMS NOMINAL';

        this.bossRushInInterlude = true;
        this.bossRushInterludeTimer = BOSS_RUSH_INTERLUDE_FRAMES;
        this.emitBossRushStatus();
    }

    private updateShooting(input: InputState) {
        const player = this.player;

        if (input.fire) {
            let shotFired = false;
            // Beam (Cap Lvl 5: proj [1, 1, 2, 2, 3, 4], cd [24, 21, 19, 17, 15, 13], dmg 1.6)
            if (player.beamTimer <= 0) {
                const fireBeam = (offsetX: number) => {
                    this.bullets.push({
                        id: nextEntityId(), pos: { x: player.pos.x + player.width / 2 - BULLET_SIZE.width / 2 + offsetX, y: player.pos.y },
                        width: BULLET_SIZE.width, height: BULLET_SIZE.height, color: COLORS.powerupBeam, active: true,
                        velocity: -WEAPON_BALANCE.BEAM.SPEED, vx: 0, isEnemy: false, variant: 'PLAYER_BEAM', damage: WEAPON_BALANCE.BEAM.DAMAGE
                    });
                };

                const lvl = Math.max(0, Math.min(player.beamLevel, WEAPON_BALANCE.MAX_LEVEL));
                player.beamTimer = WEAPON_BALANCE.BEAM.COOLDOWNS[lvl];
                const projCount = WEAPON_BALANCE.BEAM.PROJECTILES[lvl];

                if (projCount === 1) { fireBeam(0); }
                else if (projCount === 2) { fireBeam(-5); fireBeam(5); }
                else if (projCount === 3) { fireBeam(0); fireBeam(-8); fireBeam(8); }
                else { fireBeam(-10); fireBeam(-3.5); fireBeam(3.5); fireBeam(10); }
                shotFired = true;
            }

            // Spread (Cap Lvl 5: dmg 0.65, cd 24, pairs 1..5, angles ±0.22..±0.62)
            if (player.spreadLevel > 0 && player.spreadTimer <= 0) {
                const conf = WEAPON_BALANCE.SPREAD;
                const currentCount = Math.min(player.spreadLevel, conf.MAX_PAIRS);

                for (let i = 0; i < currentCount; i++) {
                    const angle = conf.BASE_ANGLE + (i * conf.ANGLE_INCREMENT);
                    const spawnSpread = (a: number) => {
                        this.bullets.push({
                            id: nextEntityId(), pos: { x: player.pos.x + player.width / 2 - BULLET_SIZE.width / 2, y: player.pos.y },
                            width: BULLET_SIZE.width, height: BULLET_SIZE.height, color: COLORS.powerupSpread, active: true,
                            velocity: -Math.cos(a) * conf.SPEED, vx: Math.sin(a) * conf.SPEED, isEnemy: false, variant: 'PLAYER_SPREAD', damage: conf.DAMAGE
                        });
                    };
                    spawnSpread(angle); spawnSpread(-angle);
                }
                player.spreadTimer = conf.COOLDOWN;
                shotFired = true;
            }

            // Flame (Cap Lvl 5: dmg 0.35, cd 5, proj [0, 1, 2, 2, 3, 4], burn 0.06/f for 75f)
            if (player.flameLevel > 0 && player.flameTimer <= 0) {
                const conf = WEAPON_BALANCE.FLAME;
                const lvl = Math.min(player.flameLevel, WEAPON_BALANCE.MAX_LEVEL);
                const projCount = conf.PROJECTILES[lvl];
                const isBolton = player.shipId === 'BOLTON';
                const initSize = isBolton ? 14 : 10;
                const maxFlameScale = isBolton ? 3.4 : 2.6;
                const spawnFlame = (angleOffset: number) => {
                    const speed = conf.SPEED_MIN + Math.random() * conf.SPEED_VAR + (isBolton ? 0.6 : 0);
                    const angle = -Math.PI / 2 + angleOffset;
                    this.bullets.push({
                        id: nextEntityId(),
                        pos: { x: player.pos.x + player.width / 2 - initSize / 2, y: player.pos.y - (isBolton ? 6 : 0) },
                        width: initSize, height: initSize,
                        baseWidth: initSize, baseHeight: initSize,
                        maxScale: maxFlameScale,
                        wavePhase: Math.random() * Math.PI * 2,
                        rotation: (Math.random() - 0.5) * 0.6,
                        color: COLORS.powerupFlame, active: true,
                        velocity: Math.sin(angle) * speed, vx: Math.cos(angle) * speed,
                        isEnemy: false, variant: 'PLAYER_FLAME', life: conf.LIFE, damage: conf.DAMAGE
                    });
                };
                for (let i = 0; i < projCount; i++) {
                    const spread = projCount === 1 ? 0 : ((i / (projCount - 1)) - 0.5) * (isBolton ? 0.44 : 0.36);
                    spawnFlame(spread + (Math.random() - 0.5) * 0.08);
                }
                // Bolton pyrotechnic muzzle embers burst
                if (isBolton) {
                    const muzzleX = player.pos.x + player.width / 2;
                    const muzzleY = player.pos.y - 2;
                    for (let e = 0; e < 2; e++) {
                        this.particles.push({
                            id: `p${this.particleSeq++}`,
                            pos: { x: muzzleX + (Math.random() - 0.5) * 14, y: muzzleY },
                            velocity: { x: (Math.random() - 0.5) * 3.2, y: -(Math.random() * 4.5 + 3.5) },
                            life: 0.75,
                            color: e === 0 ? '#fef08a' : '#fb923c',
                            size: Math.random() * 2.5 + 1.8,
                            type: 'SPARK',
                            decay: 0.06
                        });
                    }
                }
                player.flameTimer = conf.COOLDOWN;
            }

            // Sidewinder (Cap Lvl 5: dmg 1.4, cd [34,30,26,22,20], proj [0,2,2,4,4,4], vy = -2.2 UPWARDS, homing >= Lvl 2 or Lvl 1 for JEFF)
            if (player.sidewinderLevel > 0 && player.sidewinderTimer <= 0) {
                const conf = WEAPON_BALANCE.SIDEWINDER;
                const lvl = Math.min(player.sidewinderLevel, WEAPON_BALANCE.MAX_LEVEL);
                const isHoming = lvl >= 2 || (Boolean(player.sidewinderHomingFromLvl1) && lvl >= 1);
                const spawnSidewinder = (vx: number, vy: number) => {
                    this.bullets.push({
                        id: nextEntityId(), pos: { x: vx > 0 ? player.pos.x + player.width : player.pos.x, y: player.pos.y + player.height / 2 },
                        width: 8, height: 8, color: COLORS.powerupSidewinder, active: true,
                        velocity: vy, vx: vx, isEnemy: false, variant: 'PLAYER_SIDEWINDER', damage: conf.DAMAGE, homing: isHoming
                    });
                };

                player.sidewinderTimer = conf.COOLDOWNS[lvl - 1] ?? 20;
                const projCount = conf.PROJECTILES[lvl];
                const baseVy = conf.SPEED_Y_BASE; // -2.2 upwards

                spawnSidewinder(-5.5, baseVy);
                spawnSidewinder(5.5, baseVy);
                if (projCount >= 4) {
                    spawnSidewinder(-4.0, baseVy - 1.2);
                    spawnSidewinder(4.0, baseVy - 1.2);
                }
                shotFired = true;
            }

            if (shotFired && this.gameTime % 4 === 0) playSound('SHOOT');
        }

        // Missile Trigger
        if (input.missile && player.missileCooldown <= 0) {
            if (player.missileLevel > 0 && !player.missileSequenceActive) {
                player.missileSequenceActive = true;
                player.missileWaveStep = 0;
                player.missileWaveTimer = 0;
                player.missileCooldown = Math.round(WEAPON_BALANCE.MISSILE.RELOAD_TIME * (player.missileReloadMult ?? 1.0));
                triggerRumble('MISSILE');
            }
        }
        
        // Missile Sequence
        if (player.missileSequenceActive) {
            player.missileWaveTimer--;
            if (player.missileWaveTimer <= 0) {
                 this.fireMissileSalvo();
            }
        }
    }

    private fireMissileSalvo() {
        const player = this.player;
        const spawnMissile = (targetOffsetX: number, size: MissileSize = 'SMALL') => {
            const stats = WEAPON_BALANCE.MISSILE.STATS[size];
            const hardpointOffset = targetOffsetX === 0 ? 0 : (targetOffsetX > 0 ? 24 : -24);
            const startX = player.pos.x + player.width / 2 + hardpointOffset - stats.width / 2;
            const startY = player.pos.y + 15;
            const direction = targetOffsetX === 0 ? 0 : (targetOffsetX > 0 ? 1 : -1);
            const vx = direction * 0.5;
            this.bullets.push({
                id: nextEntityId(), pos: { x: startX, y: startY },
                width: stats.width, height: stats.height, color: stats.color, active: true,
                velocity: 6.0, vx: vx, isEnemy: false, variant: 'PLAYER_MISSILE',
                missilePhase: 'DROP', missileTimer: 45, missileSize: size, damage: stats.damage
            });
        };

        const lvl = Math.min(player.missileLevel, WEAPON_BALANCE.MAX_LEVEL);
        let sequenceDone = false;

        // L1: 2xS | L2: 2xM | L3: 3xM | L4: 2xM + 2xL | L5: 4xL
        if (player.missileWaveStep === 0) {
            if (lvl <= 1) { spawnMissile(-20, 'SMALL'); spawnMissile(20, 'SMALL'); sequenceDone = true; }
            else if (lvl === 2) { spawnMissile(-20, 'MEDIUM'); spawnMissile(20, 'MEDIUM'); sequenceDone = true; }
            else if (lvl <= 4) { spawnMissile(-20, 'MEDIUM'); spawnMissile(20, 'MEDIUM'); }
            else { spawnMissile(-24, 'LARGE'); spawnMissile(24, 'LARGE'); }
        } else {
            if (lvl === 3) { spawnMissile(0, 'MEDIUM'); sequenceDone = true; }
            else { spawnMissile(-48, 'LARGE'); spawnMissile(48, 'LARGE'); sequenceDone = true; }
        }

        if (sequenceDone) player.missileSequenceActive = false;
        else { player.missileWaveStep++; player.missileWaveTimer = 12; }
    }

    private updateEntities() {
        // Aliens (reused context + indexed loop: zero per-entity allocation)
        const aCtx = this.alienUpdateCtx;
        aCtx.gameTime = this.gameTime;
        aCtx.currentLevel = this.level;
        aCtx.player = this.player;
        aCtx.aliens = this.aliens;
        aCtx.bullets = this.bullets;
        aCtx.particles = this.particles;

        const aliens = this.aliens;
        for (let i = 0; i < aliens.length; i++) {
            const alien = aliens[i];
            if (!alien.active) continue;
            if (alien.burnTimer && alien.burnTimer > 0) {
                alien.burnTimer--;
                alien.hp -= alien.burnDamage || 0.05;
                if (alien.hp <= 0) {
                    this.handleAlienHit(alien);
                    continue;
                }
            }
            const alienStasis = this.getStasisSlowMultiplier(
                alien.pos.x + alien.width * 0.5,
                alien.pos.y + alien.height * 0.5
            );
            const prevX = alien.pos.x;
            const prevY = alien.pos.y;
            const origSpeedScale = alien.pathState?.speedScale;
            if (alienStasis < 1 && alien.pathState) {
                alien.pathState.speedScale = (origSpeedScale ?? 1) * alienStasis;
            }
            updateAlien(alien, aCtx);
            if (alienStasis < 1) {
                if (alien.pathState) {
                    alien.pathState.speedScale = origSpeedScale;
                } else {
                    alien.pos.x = prevX + (alien.pos.x - prevX) * alienStasis;
                    alien.pos.y = prevY + (alien.pos.y - prevY) * alienStasis;
                }
            }
            const isBoss = isSupremeBoss(alien.type) || this.isActiveStageBoss(alien);
            if (!isBoss && alien.active && alien.hp > 0) {
                if (!alien.pathState) {
                    // Persistent safety net: never cull live enemies off-screen; wrap them back into the arena from top
                    const isOffScreen =
                        alien.pos.y > CANVAS_HEIGHT + 80 ||
                        (alien.pos.y < -300 && alien.vy < 0) ||
                        alien.pos.y < -2000 ||
                        alien.pos.x < -alien.width - 80 ||
                        alien.pos.x > CANVAS_WIDTH + 80;
                    const isLooper = alien.returnTimer !== undefined && alien.returnTimer > 0;
                    if (isOffScreen && !isLooper) {
                        alien.pos.y = -alien.height;
                        alien.pos.x = Math.max(
                            COMBAT_ARENA_BOUNDS.minX,
                            Math.min(COMBAT_ARENA_BOUNDS.maxX - alien.width, alien.pos.x)
                        );
                    }
                }
            }
        }

        // Bullets (reused context + indexed loop: zero per-bullet allocation)
        const bCtx = this.bulletUpdateCtx;
        bCtx.bullets = this.bullets;
        bCtx.blastZones = this.blastZones;
        bCtx.gameTime = this.gameTime;
        bCtx.particles = this.particles;
        bCtx.player = this.player;
        bCtx.aliens = this.aliens;

        const bullets = this.bullets;
        for (let i = 0; i < bullets.length; i++) {
            const b = bullets[i];
            const bStasis = (b.variant !== 'UFO_BEAM' && b.variant !== 'ENEMY_STASIS')
                ? this.getStasisSlowMultiplier(b.pos.x + b.width * 0.5, b.pos.y + b.height * 0.5)
                : 1.0;
            const prevBx = b.pos.x;
            const prevBy = b.pos.y;
            bCtx.bullet = b;
            updateBullet(bCtx);
            if (bStasis < 1 && b.active) {
                b.pos.x = prevBx + (b.pos.x - prevBx) * bStasis;
                b.pos.y = prevBy + (b.pos.y - prevBy) * bStasis;
            }
        }

        // Particles
        const particles = this.particles;
        for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            p.pos.x += p.velocity.x;
            p.pos.y += p.velocity.y;
            if (p.type === 'SPARK') { p.velocity.x *= 0.95; p.velocity.y *= 0.95; }
            if (p.type === 'SMOKE') { p.velocity.x *= 0.9; p.velocity.y *= 0.9; }
            p.life -= (p.decay || 0.04);
        }
    }

    private cleanupEntities() {
        this.compactInPlace(this.aliens, a => a.active);
        this.compactInPlace(this.bullets, b => b.active);
        this.compactInPlace(this.powerUps, p => p.active);
        this.compactInPlace(this.particles, p => p.life > 0);
        this.compactInPlace(this.blastZones, z => z.life > 0);
    }

    private compactInPlace<T>(arr: T[], keep: (item: T) => boolean): void {
        let writeIdx = 0;
        for (let i = 0; i < arr.length; i++) {
            const item = arr[i];
            if (keep(item)) {
                arr[writeIdx++] = item;
            }
        }
        arr.length = writeIdx;
    }

    // --- COLLISIONS & EVENTS ---

    private updateCollisions() {
        // 1. Reset Grid
        this.grid.clear();
        
        // 2. Populate Grid with Aliens (Optimization: Only active ones)
        const aliens = this.aliens;
        for (let i = 0; i < aliens.length; i++) {
            const alien = aliens[i];
            const isDelayed = alien.pathState !== undefined && alien.pathState.phase === 'DELAY';
            if (alien.active && !isDelayed && (!alien.returnTimer || alien.returnTimer <= 0)) {
                this.grid.insert(alien);
            }
        }

        // 3. Reuse mutable collisionCtx (zero per-frame object / closure allocations)
        const c = this.collisionCtx;
        c.player = this.player;
        c.aliens = this.aliens;
        c.bullets = this.bullets;
        c.blastZones = this.blastZones;
        c.particles = this.particles;
        c.powerUps = this.powerUps;
        c.gameTime = this.gameTime;
        c.scoreRef.current = this.score;
        c.bossActiveRef.current = this.bossActive;
        handleCollisions(c);
    }

    private createExplosion(x: number, y: number, color: string, intensity: 'SMALL' | 'MEDIUM' | 'LARGE' | 'MASSIVE' = 'MEDIUM') {
        let count = 8;
        let sizeBase = 3;
        if (intensity === 'SMALL') count = 5;
        if (intensity === 'MEDIUM') count = 12;
        if (intensity === 'LARGE') { count = 25; sizeBase = 4; }
        if (intensity === 'MASSIVE') { count = 50; sizeBase = 6; }
    
        if (intensity !== 'SMALL') {
           this.particles.push({
               id: `p${this.particleSeq++}`, pos: { x, y }, velocity: { x: 0, y: 0 }, life: 1.0,
               color: '#ffffff', size: intensity === 'MASSIVE' ? 60 : 30, type: 'FLASH', decay: 0.15
           });
        }
    
        for (let i = 0; i < count; i++) {
          const speed = (Math.random() * 2 + 1) * (intensity === 'MASSIVE' ? 3 : 1.5);
          const angle = Math.random() * Math.PI * 2;
          this.particles.push({
            id: `p${this.particleSeq++}`, pos: { x, y },
            velocity: { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed },
            life: 1.0, color: Math.random() > 0.5 ? color : '#ffffff', size: Math.random() * sizeBase + 1,
            type: 'SPARK', decay: Math.random() * 0.05 + 0.02
          });
        }
        const smokeCount = Math.floor(count / 2);
        for (let i = 0; i < smokeCount; i++) {
           const speed = Math.random() * 1;
           const angle = Math.random() * Math.PI * 2;
           this.particles.push({
              id: `p${this.particleSeq++}`, pos: { x, y },
              velocity: { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed },
              life: 1.0, color: color, size: Math.random() * sizeBase * 2 + 4, type: 'SMOKE', decay: Math.random() * 0.03 + 0.01
           });
        }
    }

    private triggerMissileBlast(x: number, y: number, size: MissileSize = 'SMALL') {
        const stats = WEAPON_BALANCE.MISSILE.STATS[size];
        this.createExplosion(x, y, '#ff4400', size === 'LARGE' ? 'MASSIVE' : (size === 'MEDIUM' ? 'LARGE' : 'MEDIUM')); 
        playSound('EXPLOSION');
        this.blastZones.push({
            id: `blast-${Date.now()}-${Math.random()}`, x: x, y: y,
            radius: stats.radius, maxRadius: stats.radius, life: 1.0,
            decay: WEAPON_BALANCE.MISSILE.BLAST_DURATION, color: '#f97316', damage: stats.damage,
            damageTimer: 0, damageInterval: WEAPON_BALANCE.MISSILE.BLAST_DAMAGE_INTERVAL,
            ticksRemaining: WEAPON_BALANCE.MISSILE.BLAST_MAX_TICKS
        });
    }

    private handleAlienHit(alien: Alien, damage: number = 1, moduleId?: string) {
        if (!alien.active) return;
        let explosionColor = alien.color;
        if ((PALETTES as any)[alien.type]) explosionColor = (PALETTES as any)[alien.type]['1'];

        if (alien.modules && alien.modules.length > 0) {
            const result = applyModularDamage(alien, damage, moduleId);
            alien.hitFlashTimer = 4;

            if (result.shieldAbsorbed) {
                this.createExplosion(result.impactPos.x, result.impactPos.y, '#38bdf8', 'SMALL');
            } else {
                this.createExplosion(result.impactPos.x, result.impactPos.y, explosionColor, 'SMALL');
            }

            if (result.moduleDestroyed && result.hitModule) {
                const mod = result.hitModule;
                this.combo = incrementCombo(this.combo, 1);
                this.callbacks.setCombo?.(this.combo);
                const bonus = mod.scoreBonus * this.combo.multiplier;
                this.score += bonus;
                this.callbacks.setScore(this.score);

                this.createExplosion(result.impactPos.x, result.impactPos.y, '#f59e0b', 'LARGE');
                playSound('EXPLOSION');

                this.particles.push({
                    id: nextEntityId(),
                    pos: { x: result.impactPos.x, y: result.impactPos.y - 8 },
                    velocity: { x: 0, y: -0.9 },
                    life: 1.0,
                    color: '#fde047',
                    size: 13,
                    type: 'TEXT',
                    text: `${mod.label} DOWN`,
                    decay: 0.018
                });
                this.particles.push({
                    id: nextEntityId(),
                    pos: { x: result.impactPos.x, y: result.impactPos.y + 8 },
                    velocity: { x: 0, y: -0.7 },
                    life: 1.0,
                    color: '#38bdf8',
                    size: 12,
                    type: 'TEXT',
                    text: `+${bonus}`,
                    decay: 0.02
                });

                if (mod.dropCategory) {
                    this.spawnPowerUp(
                        result.impactPos.x - POWERUP_SIZE.width / 2,
                        result.impactPos.y,
                        undefined,
                        mod.dropCategory
                    );
                }
            }
        } else {
            alien.hp -= damage;
            alien.hitFlashTimer = 4;
            this.createExplosion(alien.pos.x + alien.width/2, alien.pos.y + alien.height/2, explosionColor, 'SMALL');
        }

        if (isSupremeBoss(alien.type) && alien.hp > 0) {
            checkBossPhaseTransition(alien, this.boundCreateExplosion, playSound);
        }

        if (alien.hp <= 0) {
            alien.active = false;
            this.combo = incrementCombo(this.combo, 1);
            this.callbacks.setCombo?.(this.combo);
            this.score += alien.scoreValue * this.combo.multiplier;
            this.callbacks.setScore(this.score);
            this.createExplosion(alien.pos.x + alien.width/2, alien.pos.y + alien.height/2, explosionColor, 'LARGE');
            playSound('EXPLOSION'); 
            
            const bossTypes = [AlienType.BOSS, AlienType.SUPREME_MOTHERSHIP, AlienType.SUPREME_ARTILLERY];
            const miniBossTypes = [AlienType.MOTHERSHIP, AlienType.ARTILLERY, AlienType.MINI_DREADNOUGHT, AlienType.UFO];
            const mediumTypes = [AlienType.ASSAULT, AlienType.GUNNER, AlienType.INTERCEPTOR, AlienType.BEAM_CORVETTE, AlienType.MINELAYER];
            const dropX = alien.pos.x + alien.width / 2 - POWERUP_SIZE.width / 2;
            const dropY = alien.pos.y + alien.height / 2;

            if (this.gameMode === 'BOSS_RUSH' && this.isActiveStageBoss(alien)) {
                this.onBossRushBossDefeated(alien);
            } else if (bossTypes.includes(alien.type)) {
                this.bossActive = false;
                triggerRumble('BOSS_EXPLOSION');
                this.callbacks.setBossStatus({ active: false, name: '', hp: 0, maxHp: 1, color: '' });
                this.aliens.forEach(other => {
                    if (other.id !== alien.id && other.active) {
                        other.hp = 0;
                        other.active = false;
                        this.createExplosion(other.pos.x + other.width / 2, other.pos.y + other.height / 2, other.color, 'SMALL');
                    }
                });
                // Boss W15 guaranteed drop: 1 PRIMARY + 1 SECONDARY
                this.spawnPowerUp(dropX - 24, dropY, undefined, 'PRIMARY');
                this.spawnPowerUp(dropX + 24, dropY, undefined, 'SECONDARY');
                this.wavesSinceLastPowerUpDrop = 0;
            } else if (alien.guaranteedDropCategory) {
                this.spawnPowerUp(dropX, dropY, undefined, alien.guaranteedDropCategory);
                this.wavesSinceLastPowerUpDrop = 0;
            } else if (alien.type === AlienType.ELITE) {
                this.spawnPowerUp(dropX, dropY, undefined, 'PRIMARY');
                this.wavesSinceLastPowerUpDrop = 0;
            } else if (miniBossTypes.includes(alien.type)) {
                if (Math.random() < 0.30) {
                    this.spawnPowerUp(dropX, dropY, undefined, 'SUPPORT');
                    this.wavesSinceLastPowerUpDrop = 0;
                }
            } else if (alien.type === AlienType.REFLECTOR) {
                const remaining = this.aliens.filter(a => a.active && a.type === AlienType.REFLECTOR && a.squadId === alien.squadId && a.id !== alien.id);
                if (remaining.length === 0) {
                    this.spawnPowerUp(dropX, dropY, undefined, 'SUPPORT');
                    this.wavesSinceLastPowerUpDrop = 0;
                }
            } else if (mediumTypes.includes(alien.type)) {
                // 4% random drop + pity timer (guaranteed drop if 0 drops for >= 2 waves)
                if (this.wavesSinceLastPowerUpDrop >= 2 || Math.random() < 0.04) {
                    this.spawnPowerUp(dropX, dropY);
                    this.wavesSinceLastPowerUpDrop = 0;
                }
            }
        }
    }

    private handlePlayerHit(sourceVariant: string, damageOverride?: number) {
        let damage = damageOverride ?? DAMAGE_VALUES[sourceVariant] ?? DAMAGE_VALUES['DEFAULT_COLLISION'];
        if (sourceVariant === 'DEFAULT_COLLISION' || sourceVariant === 'KAMIKAZE_COLLISION') {
            damage = Math.round(damage * (this.player.collisionDamageMult ?? 1.0));
        }
        this.player.hp -= damage;
        this.callbacks.setHp(this.player.hp);
        this.combo = penalizeComboOnDamage(this.combo);
        this.callbacks.setCombo?.(this.combo);
        playSound('PLAYER_HIT');
        triggerRumble('PLAYER_HIT');
        this.createExplosion(this.player.pos.x + this.player.width/2, this.player.pos.y + this.player.height/2, '#f43f5e', 'LARGE');
        if (this.player.hp <= 0) {
            this.createExplosion(this.player.pos.x + this.player.width/2, this.player.pos.y + this.player.height/2, '#f43f5e', 'MASSIVE');
            playSound('GAME_OVER');
            this.handleGameOver('hull_breach');
        }
    }

    private handleGameOver(reason: string) {
        this.gameState = GameState.GAME_OVER;
        this.callbacks.setBossStatus({ active: false, name: '', hp: 0, maxHp: 1, color: '' });
        this.callbacks.onGameOver(reason);
    }

    private updatePlayerStatsUI() {
        this.callbacks.setPlayerStats({
            beamLevel: this.player.beamLevel, spreadLevel: this.player.spreadLevel,
            missileLevel: this.player.missileLevel, flameLevel: this.player.flameLevel,
            sidewinderLevel: this.player.sidewinderLevel
        });
    }
}
