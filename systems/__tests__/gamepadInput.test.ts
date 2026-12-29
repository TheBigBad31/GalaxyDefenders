import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
    GAMEPAD_DEADZONE,
    NAV_INITIAL_DELAY_MS,
    NAV_REPEAT_INTERVAL_MS,
    applyRadialDeadzone,
    createGamepadPrevState,
    createInputState,
    decodeHatSwitch,
    detectGamepadModel,
    getInputState,
} from '../input';
import { RUMBLE_PRESETS, triggerRumble } from '../haptics';
import { GameEngine } from '../GameEngine';
import { GameState } from '../../types';

vi.mock('../../services/audioService', () => ({
    initAudio: vi.fn(),
    playSound: vi.fn(),
    setVolume: vi.fn(),
}));

vi.mock('../../utils/graphics', () => ({
    generateAllSprites: vi.fn(() => ({})),
}));

import { initAudio } from '../../services/audioService';

interface MockButtonSpec {
    pressed?: boolean;
    value?: number;
}

interface MockGamepadOptions {
    id?: string;
    connected?: boolean;
    mapping?: GamepadMappingType;
    axes?: number[];
    buttons?: Record<number, boolean | MockButtonSpec>;
    vibrationActuator?: {
        playEffect?: (...args: unknown[]) => unknown;
    } | null;
}

const makeMockGamepad = (opts: MockGamepadOptions = {}): Gamepad => {
    const buttons: GamepadButton[] = Array.from({ length: 17 }, (_, idx) => {
        const spec = opts.buttons?.[idx];
        if (typeof spec === 'boolean') {
            return { pressed: spec, touched: spec, value: spec ? 1 : 0 };
        }
        if (spec) {
            const pressed = Boolean(spec.pressed);
            const value = spec.value ?? (pressed ? 1 : 0);
            return { pressed, touched: pressed || value > 0, value };
        }
        return { pressed: false, touched: false, value: 0 };
    });

    const gp: Record<string, unknown> = {
        id: opts.id ?? 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
        index: 0,
        connected: opts.connected ?? true,
        mapping: opts.mapping ?? 'standard',
        axes: opts.axes ?? [0, 0, 0, 0],
        buttons,
        timestamp: 0,
        hapticActuators: [],
    };

    if ('vibrationActuator' in opts) {
        gp.vibrationActuator = opts.vibrationActuator;
    }

    return gp as unknown as Gamepad;
};

const setNavigatorGamepads = (list: (Gamepad | null)[] | undefined) => {
    Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        writable: true,
        value: list === undefined ? {} : { getGamepads: () => list },
    });
};

describe('PlayStation Gamepad Input System', () => {
    const originalNavigator = globalThis.navigator;

    beforeEach(() => {
        vi.clearAllMocks();
        setNavigatorGamepads([]);
    });

    afterEach(() => {
        Object.defineProperty(globalThis, 'navigator', {
            configurable: true,
            writable: true,
            value: originalNavigator,
        });
    });

    describe('Modern PlayStation Arcade mapping', () => {
        it('maps R2 (7) and Cross ✕ (0) to fire', () => {
            const prev = createGamepadPrevState();
            const setConnected = vi.fn();

            setNavigatorGamepads([makeMockGamepad({ buttons: { 7: true } })]);
            let state = getInputState({}, prev, setConnected, false, 100);
            expect(state.fire).toBe(true);
            expect(state.missile).toBe(false);
            expect(state.shield).toBe(false);
            expect(state.source).toBe('GAMEPAD');

            setNavigatorGamepads([makeMockGamepad({ buttons: { 0: true } })]);
            state = getInputState({}, prev, setConnected, true, 116);
            expect(state.fire).toBe(true);
            expect(state.justPressed.confirm).toBe(true);
        });

        it('maps R1 (5) and Square □ (2) to missiles', () => {
            const prev = createGamepadPrevState();
            const setConnected = vi.fn();

            setNavigatorGamepads([makeMockGamepad({ buttons: { 5: true } })]);
            let state = getInputState({}, prev, setConnected, false, 100);
            expect(state.missile).toBe(true);
            expect(state.fire).toBe(false);

            setNavigatorGamepads([makeMockGamepad({ buttons: { 2: true } })]);
            state = getInputState({}, prev, setConnected, true, 116);
            expect(state.missile).toBe(true);
        });

        it('maps L2 (6), L1 (4), and Circle ○ (1) to shield', () => {
            const prev = createGamepadPrevState();
            const setConnected = vi.fn();

            for (const btnIdx of [6, 4, 1]) {
                setNavigatorGamepads([makeMockGamepad({ buttons: { [btnIdx]: true } })]);
                const state = getInputState({}, prev, setConnected, true, 100);
                expect(state.shield).toBe(true);
                expect(state.fire).toBe(false);
            }
        });

        it('maps Options (9) to start and pause edge-trigger', () => {
            const prev = createGamepadPrevState();
            const setConnected = vi.fn();

            setNavigatorGamepads([makeMockGamepad({ buttons: { 9: true } })]);
            const s1 = getInputState({}, prev, setConnected, false, 100);
            expect(s1.start).toBe(true);
            expect(s1.justPressed.pause).toBe(true);

            // Held on next frame: start remains true, justPressed.pause becomes false
            const s2 = getInputState({}, prev, setConnected, true, 116);
            expect(s2.start).toBe(true);
            expect(s2.justPressed.pause).toBe(false);
        });

        it('applies analog trigger threshold (> 0.1) on L2 and R2', () => {
            const prev = createGamepadPrevState();
            const setConnected = vi.fn();

            // Below threshold (0.05): ignored
            setNavigatorGamepads([
                makeMockGamepad({
                    buttons: {
                        6: { pressed: false, value: 0.05 },
                        7: { pressed: false, value: 0.09 },
                    },
                }),
            ]);
            let state = getInputState({}, prev, setConnected, true, 100);
            expect(state.shield).toBe(false);
            expect(state.fire).toBe(false);

            // Above threshold (0.15) with pressed=false: triggers!
            setNavigatorGamepads([
                makeMockGamepad({
                    buttons: {
                        6: { pressed: false, value: 0.15 },
                        7: { pressed: false, value: 0.12 },
                    },
                }),
            ]);
            state = getInputState({}, prev, setConnected, true, 116);
            expect(state.shield).toBe(true);
            expect(state.fire).toBe(true);
        });
    });

    describe('Radial deadzone & diagonal normalization', () => {
        it('ignores stick input within radial deadzone (0.15) and smoothly rescales outside', () => {
            expect(applyRadialDeadzone(0.1, 0.1)).toEqual({ x: 0, y: 0 }); // hypot = 0.1414 <= 0.15
            expect(applyRadialDeadzone(0.15, 0)).toEqual({ x: 0, y: 0 });

            const mid = applyRadialDeadzone(0.575, 0); // (0.575 - 0.15) / 0.85 = 0.5
            expect(mid.x).toBeCloseTo(0.5, 5);
            expect(mid.y).toBeCloseTo(0, 5);

            const full = applyRadialDeadzone(1, 0);
            expect(full.x).toBeCloseTo(1, 5);
            expect(full.y).toBeCloseTo(0, 5);

            // Square-gate diagonal (1, 1) clamped to unit circle (no +41% boost)
            const diag = applyRadialDeadzone(1, 1);
            expect(Math.hypot(diag.x, diag.y)).toBeCloseTo(1, 5);
            expect(diag.x).toBeCloseTo(Math.SQRT1_2, 5);
            expect(diag.y).toBeCloseTo(Math.SQRT1_2, 5);
        });

        it('normalizes diagonal D-pad input to unit length (eliminates +41% speed boost)', () => {
            const prev = createGamepadPrevState();
            setNavigatorGamepads([
                makeMockGamepad({
                    buttons: { 12: true, 15: true }, // Up + Right
                }),
            ]);
            const state = getInputState({}, prev, vi.fn(), true, 100);
            expect(state.source).toBe('GAMEPAD');
            expect(Math.hypot(state.dx, state.dy)).toBeCloseTo(1, 5);
            expect(state.dx).toBeCloseTo(Math.SQRT1_2, 5);
            expect(state.dy).toBeCloseTo(-Math.SQRT1_2, 5);
        });

        it('applies radial deadzone in getInputState without false activation', () => {
            const prev = createGamepadPrevState();
            setNavigatorGamepads([makeMockGamepad({ axes: [0.1, -0.1, 0, 0] })]);
            const state = getInputState({}, prev, vi.fn(), true, 100);
            expect(state.dx).toBe(0);
            expect(state.dy).toBe(0);
            expect(state.source).toBe('KEYBOARD');
            expect(GAMEPAD_DEADZONE).toBe(0.15);
        });
    });

    describe('Edge-triggered menu actions & nav repeat/cooldown', () => {
        it('triggers confirm, cancel, pause, prevTab, nextTab only on rising edge and resets on release', () => {
            const prev = createGamepadPrevState();
            const setConnected = vi.fn();

            // Frame 1: Press Cross, Circle, L1, R1, Options
            setNavigatorGamepads([
                makeMockGamepad({ buttons: { 0: true, 1: true, 4: true, 5: true, 9: true } }),
            ]);
            const f1 = getInputState({}, prev, setConnected, true, 100);
            expect(f1.justPressed).toMatchObject({
                confirm: true,
                cancel: true,
                pause: true,
                prevTab: true,
                nextTab: true,
            });

            // Frame 2: Still held -> all false
            const f2 = getInputState({}, prev, setConnected, true, 116);
            expect(f2.justPressed).toMatchObject({
                confirm: false,
                cancel: false,
                pause: false,
                prevTab: false,
                nextTab: false,
            });

            // Frame 3: Released -> all false
            setNavigatorGamepads([makeMockGamepad()]);
            const f3 = getInputState({}, prev, setConnected, true, 132);
            expect(f3.justPressed.confirm).toBe(false);

            // Frame 4: Pressed again -> fires cleanly
            setNavigatorGamepads([makeMockGamepad({ buttons: { 0: true } })]);
            const f4 = getInputState({}, prev, setConnected, true, 148);
            expect(f4.justPressed.confirm).toBe(true);
            expect(f4.justPressed.cancel).toBe(false);
        });

        it('emits navX/navY immediately on press, waits initial delay, then repeats at cooldown interval', () => {
            const prev = createGamepadPrevState();
            const setConnected = vi.fn();

            // Press D-pad Down at t = 1000
            setNavigatorGamepads([makeMockGamepad({ buttons: { 13: true } })]);
            expect(getInputState({}, prev, setConnected, true, 1000).justPressed.navY).toBe(1);

            // Before initial delay expires -> 0
            expect(
                getInputState({}, prev, setConnected, true, 1000 + NAV_INITIAL_DELAY_MS - 10).justPressed.navY
            ).toBe(0);

            // At initial delay -> repeats
            const tFirstRepeat = 1000 + NAV_INITIAL_DELAY_MS;
            expect(getInputState({}, prev, setConnected, true, tFirstRepeat).justPressed.navY).toBe(1);

            // Before repeat interval -> 0
            expect(
                getInputState({}, prev, setConnected, true, tFirstRepeat + NAV_REPEAT_INTERVAL_MS - 10).justPressed.navY
            ).toBe(0);

            // At repeat interval -> repeats again
            expect(
                getInputState({}, prev, setConnected, true, tFirstRepeat + NAV_REPEAT_INTERVAL_MS).justPressed.navY
            ).toBe(1);

            // Reverse direction to Up -> immediate emission without waiting for cooldown
            setNavigatorGamepads([makeMockGamepad({ buttons: { 12: true } })]);
            expect(
                getInputState({}, prev, setConnected, true, tFirstRepeat + NAV_REPEAT_INTERVAL_MS + 16).justPressed.navY
            ).toBe(-1);
        });

        it('supports left stick for navX/navY menu navigation', () => {
            const prev = createGamepadPrevState();
            setNavigatorGamepads([makeMockGamepad({ axes: [-0.85, 0, 0, 0] })]);
            const s1 = getInputState({}, prev, vi.fn(), true, 500);
            expect(s1.justPressed.navX).toBe(-1);

            // Return to neutral then push right
            setNavigatorGamepads([makeMockGamepad({ axes: [0, 0, 0, 0] })]);
            expect(getInputState({}, prev, vi.fn(), true, 516).justPressed.navX).toBe(0);

            setNavigatorGamepads([makeMockGamepad({ axes: [0.9, 0, 0, 0] })]);
            expect(getInputState({}, prev, vi.fn(), true, 532).justPressed.navX).toBe(1);
        });
    });

    describe('Non-standard mapping fallback (Firefox/Bluetooth/Linux)', () => {
        it('decodes 8-way hat-switch on axes[9] and normalizes diagonals', () => {
            expect(decodeHatSwitch(-1.0)).toEqual({ x: 0, y: -1 });
            expect(decodeHatSwitch(-5 / 7)).toEqual({ x: 1, y: -1 });
            expect(decodeHatSwitch(-3 / 7)).toEqual({ x: 1, y: 0 });
            expect(decodeHatSwitch(-1 / 7)).toEqual({ x: 1, y: 1 });
            expect(decodeHatSwitch(1 / 7)).toEqual({ x: 0, y: 1 });
            expect(decodeHatSwitch(3 / 7)).toEqual({ x: -1, y: 1 });
            expect(decodeHatSwitch(5 / 7)).toEqual({ x: -1, y: 0 });
            expect(decodeHatSwitch(1.0)).toEqual({ x: -1, y: -1 });
            // Neutral values
            expect(decodeHatSwitch(0)).toEqual({ x: 0, y: 0 });
            expect(decodeHatSwitch(1.2857)).toEqual({ x: 0, y: 0 });
            expect(decodeHatSwitch(3.2857)).toEqual({ x: 0, y: 0 });

            const prev = createGamepadPrevState();
            setNavigatorGamepads([
                makeMockGamepad({
                    mapping: '' as GamepadMappingType,
                    axes: [0, 0, 0, -1, -1, 0, 0, 0, 0, -5 / 7], // Up-Right on hat-switch
                }),
            ]);
            const state = getInputState({}, prev, vi.fn(), true, 100);
            expect(state.source).toBe('GAMEPAD');
            expect(Math.hypot(state.dx, state.dy)).toBeCloseTo(1, 5);
            expect(state.dx).toBeCloseTo(Math.SQRT1_2, 5);
            expect(state.dy).toBeCloseTo(-Math.SQRT1_2, 5);
        });

        it('reads L2/R2 triggers on axes[3]/axes[4] when mapping is non-standard without false triggers on zero', () => {
            const prev = createGamepadPrevState();

            // Zeroed axes must NOT falsely trigger L2/R2
            setNavigatorGamepads([
                makeMockGamepad({
                    mapping: '' as GamepadMappingType,
                    axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
                }),
            ]);
            let state = getInputState({}, prev, vi.fn(), true, 100);
            expect(state.shield).toBe(false);
            expect(state.fire).toBe(false);

            // Resting at -1.0 calibrates raw HID trigger range without firing
            setNavigatorGamepads([
                makeMockGamepad({
                    mapping: '' as GamepadMappingType,
                    axes: [0, 0, 0, -1, -1, 0, 0, 0, 0, 1.2857],
                }),
            ]);
            state = getInputState({}, prev, vi.fn(), true, 116);
            expect(state.shield).toBe(false);
            expect(state.fire).toBe(false);

            // Pressing R2 slightly (-0.5 -> 25% of [-1, 1]) triggers fire, L2 stays false
            setNavigatorGamepads([
                makeMockGamepad({
                    mapping: '' as GamepadMappingType,
                    axes: [0, 0, 0, -1, -0.5, 0, 0, 0, 0, 1.2857],
                }),
            ]);
            state = getInputState({}, prev, vi.fn(), true, 132);
            expect(state.fire).toBe(true);
            expect(state.shield).toBe(false);

            // Pressing L2 (0.6) triggers shield
            setNavigatorGamepads([
                makeMockGamepad({
                    mapping: '' as GamepadMappingType,
                    axes: [0, 0, 0, 0.6, -1, 0, 0, 0, 0, 1.2857],
                }),
            ]);
            state = getInputState({}, prev, vi.fn(), true, 148);
            expect(state.shield).toBe(true);
            expect(state.fire).toBe(false);
        });
    });

    describe('DualSense / DualShock 4 detection', () => {
        it('detects DUALSENSE, DUALSHOCK4, GENERIC and null accurately', () => {
            expect(detectGamepadModel(null)).toBeNull();
            expect(detectGamepadModel(undefined)).toBeNull();

            // DualSense (PS5 / Edge)
            expect(detectGamepadModel('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')).toBe('DUALSENSE');
            expect(detectGamepadModel('054c-0df2-Sony Interactive Entertainment DualSense Edge')).toBe('DUALSENSE');
            expect(detectGamepadModel('054c:0ce6 Controller')).toBe('DUALSENSE');

            // DualShock 4 (PS4)
            expect(detectGamepadModel('Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)')).toBe('DUALSHOCK4');
            expect(detectGamepadModel('054c-05c4-Sony Computer Entertainment Wireless Controller')).toBe('DUALSHOCK4');
            expect(detectGamepadModel('DualShock 4 Wireless Controller')).toBe('DUALSHOCK4');
            expect(detectGamepadModel('PlayStation Controller')).toBe('DUALSHOCK4');
            expect(detectGamepadModel('Wireless Controller')).toBe('DUALSHOCK4');

            // Generic
            expect(detectGamepadModel('Xbox 360 Controller (XInput STANDARD GAMEPAD)')).toBe('GENERIC');
            expect(detectGamepadModel('')).toBe('GENERIC');
        });

        it('reports detected model in InputState', () => {
            const prev = createGamepadPrevState();
            setNavigatorGamepads([
                makeMockGamepad({ id: '054c-0ce6-DualSense Wireless Controller' }),
            ]);
            const state = getInputState({}, prev, vi.fn(), false, 100);
            expect(state.gamepadConnected).toBe(true);
            expect(state.gamepadModel).toBe('DUALSENSE');
        });
    });

    describe('Keyboard fallback non-regression & reusable buffer', () => {
        it('preserves keyboard controls and diagonal normalization when gamepad is idle', () => {
            const prev = createGamepadPrevState();
            const out = createInputState();
            setNavigatorGamepads([]);
            const state = getInputState(
                { ArrowRight: true, ArrowUp: true, Space: true, ShiftLeft: true, KeyX: true },
                prev,
                vi.fn(),
                false,
                100,
                out
            );
            expect(state).toBe(out);
            expect(state.source).toBe('KEYBOARD');
            expect(Math.hypot(state.dx, state.dy)).toBeCloseTo(1, 5);
            expect(state.fire).toBe(true);
            expect(state.shield).toBe(true);
            expect(state.missile).toBe(true);
            expect(state.start).toBe(true);
        });
    });

    describe('Safe Haptics (systems/haptics.ts)', () => {
        it('triggers dual-rumble for all presets with expected parameters', () => {
            const playEffect = vi.fn(() => Promise.resolve('complete'));
            setNavigatorGamepads([makeMockGamepad({ vibrationActuator: { playEffect } })]);

            for (const preset of ['MISSILE', 'PLAYER_HIT', 'SHIELD_DEFLECT', 'BOSS_EXPLOSION'] as const) {
                expect(triggerRumble(preset)).toBe(true);
                expect(playEffect).toHaveBeenLastCalledWith('dual-rumble', {
                    startDelay: 0,
                    duration: RUMBLE_PRESETS[preset].duration,
                    weakMagnitude: RUMBLE_PRESETS[preset].weakMagnitude,
                    strongMagnitude: RUMBLE_PRESETS[preset].strongMagnitude,
                });
            }
        });

        it('silently no-ops when getGamepads or vibrationActuator is missing', () => {
            setNavigatorGamepads(undefined);
            expect(triggerRumble('MISSILE')).toBe(false);

            setNavigatorGamepads([makeMockGamepad({ vibrationActuator: null })]);
            expect(triggerRumble('PLAYER_HIT')).toBe(false);
        });

        it('silently swallows synchronous errors and rejected promises from playEffect', async () => {
            const throwingActuator = {
                playEffect: vi.fn(() => {
                    throw new Error('Not supported');
                }),
            };
            setNavigatorGamepads([makeMockGamepad({ vibrationActuator: throwingActuator })]);
            expect(() => triggerRumble('BOSS_EXPLOSION')).not.toThrow();
            expect(triggerRumble('BOSS_EXPLOSION')).toBe(false);

            const rejectingActuator = {
                playEffect: vi.fn(() => Promise.reject(new Error('Tab unfocused'))),
            };
            setNavigatorGamepads([makeMockGamepad({ vibrationActuator: rejectingActuator })]);
            expect(triggerRumble('SHIELD_DEFLECT')).toBe(true);
            // Wait a microtask to ensure no unhandled rejection occurs
            await Promise.resolve();
        });
    });

    describe('GameEngine integration (disconnect sync, initAudio, Options pause toggle)', () => {
        const originalWindow = globalThis.window;

        const createEngineForTest = () => {
            const listeners: Record<string, ((e?: Event) => void)[]> = {};
            Object.defineProperty(globalThis, 'window', {
                configurable: true,
                writable: true,
                value: {
                    addEventListener: vi.fn((type: string, cb: (e?: Event) => void) => {
                        listeners[type] = listeners[type] || [];
                        listeners[type].push(cb);
                    }),
                    removeEventListener: vi.fn(),
                },
            });

            const mockCanvas = {
                getContext: vi.fn(() => ({})),
            } as unknown as HTMLCanvasElement;

            const callbacks = {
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
                onGameOver: vi.fn(),
            };

            const engine = new GameEngine(mockCanvas, callbacks);
            return { engine, callbacks };
        };

        afterEach(() => {
            Object.defineProperty(globalThis, 'window', {
                configurable: true,
                writable: true,
                value: originalWindow,
            });
        });

        it('synchronizes lastGamepadConnected on disconnect without calling setGamepadConnected(false) at 60Hz', () => {
            const { engine, callbacks } = createEngineForTest();

            // Connect gamepad -> called once with true
            setNavigatorGamepads([makeMockGamepad()]);
            (engine as any).update(16.67);
            (engine as any).update(16.67);
            expect(callbacks.setGamepadConnected).toHaveBeenCalledTimes(1);
            expect(callbacks.setGamepadConnected).toHaveBeenLastCalledWith(true);

            // Disconnect gamepad -> called once with false, NOT on subsequent frames
            setNavigatorGamepads([]);
            for (let i = 0; i < 60; i++) {
                (engine as any).update(16.67);
            }
            expect(callbacks.setGamepadConnected).toHaveBeenCalledTimes(2);
            expect(callbacks.setGamepadConnected).toHaveBeenLastCalledWith(false);
        });

        it('triggers initAudio() once on the first gamepad button press', () => {
            const { engine } = createEngineForTest();

            setNavigatorGamepads([makeMockGamepad()]);
            (engine as any).update(16.67);
            expect(initAudio).not.toHaveBeenCalled();

            // First button press unlocks Web Audio
            setNavigatorGamepads([makeMockGamepad({ buttons: { 0: true } })]);
            (engine as any).update(16.67);
            expect(initAudio).toHaveBeenCalledTimes(1);

            // Subsequent presses do not repeatedly call initAudio
            (engine as any).update(16.67);
            expect(initAudio).toHaveBeenCalledTimes(1);
        });

        it('toggles PLAYING <-> PAUSED on Options rising edge only (no flicker while held)', () => {
            const { engine, callbacks } = createEngineForTest();
            engine.gameState = GameState.PLAYING;

            // Press Options -> PAUSED
            setNavigatorGamepads([makeMockGamepad({ buttons: { 9: true } })]);
            (engine as any).update(16.67);
            expect(engine.gameState).toBe(GameState.PAUSED);
            expect(callbacks.onTogglePause).toHaveBeenCalledTimes(1);
            expect(callbacks.onTogglePause).toHaveBeenLastCalledWith(GameState.PAUSED);

            // Hold Options -> stays PAUSED
            (engine as any).update(16.67);
            expect(engine.gameState).toBe(GameState.PAUSED);
            expect(callbacks.onTogglePause).toHaveBeenCalledTimes(1);

            // Release Options -> stays PAUSED
            setNavigatorGamepads([makeMockGamepad()]);
            (engine as any).update(16.67);
            expect(engine.gameState).toBe(GameState.PAUSED);

            // Press Options again -> PLAYING
            setNavigatorGamepads([makeMockGamepad({ buttons: { 9: true } })]);
            (engine as any).update(16.67);
            expect(engine.gameState).toBe(GameState.PLAYING);
            expect(callbacks.onTogglePause).toHaveBeenCalledTimes(2);
            expect(callbacks.onTogglePause).toHaveBeenLastCalledWith(GameState.PLAYING);
        });

        it('suppresses parasitic fire/shield when entering PLAYING with ✕ or ○ still held', () => {
            const { engine } = createEngineForTest();
            engine.gameState = GameState.SHIP_SELECT;

            // Transition to PLAYING while Cross (0 = confirm/fire) and Circle (1 = cancel/shield) are still held
            setNavigatorGamepads([makeMockGamepad({ buttons: { 0: true, 1: true } })]);
            (engine as any).update(16.67); // SHIP_SELECT frame

            engine.gameState = GameState.PLAYING;
            (engine as any).update(16.67); // Frame 1 of PLAYING — held buttons must be suppressed
            expect((engine as any).inputState.fire).toBe(false);
            expect((engine as any).inputState.shield).toBe(false);

            // Still held on Frame 2 -> still suppressed
            (engine as any).update(16.67);
            expect((engine as any).inputState.fire).toBe(false);
            expect((engine as any).inputState.shield).toBe(false);

            // Release buttons -> latch clears
            setNavigatorGamepads([makeMockGamepad()]);
            (engine as any).update(16.67);
            expect((engine as any).inputState.fire).toBe(false);
            expect((engine as any).inputState.shield).toBe(false);

            // Fresh press -> fires and shields normally
            setNavigatorGamepads([makeMockGamepad({ buttons: { 0: true, 1: true } })]);
            (engine as any).update(16.67);
            expect((engine as any).inputState.fire).toBe(true);
            expect((engine as any).inputState.shield).toBe(true);
        });

        it('handles navigator.getGamepads() throwing SecurityError without runtime error', () => {
            Object.defineProperty(globalThis, 'navigator', {
                configurable: true,
                writable: true,
                value: {
                    getGamepads: () => {
                        throw new Error('SecurityError: gamepad blocked by Permissions-Policy');
                    },
                },
            });

            const prev = createGamepadPrevState();
            const setConnected = vi.fn();
            expect(() => getInputState({ Space: true }, prev, setConnected, false, 100)).not.toThrow();
            const state = getInputState({ Space: true }, prev, setConnected, false, 116);
            expect(state.source).toBe('KEYBOARD');
            expect(state.fire).toBe(true);
            expect(state.gamepadConnected).toBe(false);
        });

        it('seeding prevGamepadState suppresses false rising edge on held Options/Cross/Circle', () => {
            // Simulates useGamepadMenuNav seeding prevState when transitioning PLAYING -> PAUSED / GAME_OVER
            setNavigatorGamepads([makeMockGamepad({ buttons: { 0: true, 1: true, 9: true } })]);
            const seededPrev = createGamepadPrevState();
            const out = createInputState();
            // Seed sample (discarded)
            getInputState({}, seededPrev, vi.fn(), false, 100, out);

            // First animation frame while buttons are still held -> no false rising edge
            const frame1 = getInputState({}, seededPrev, vi.fn(), true, 116, out);
            expect(frame1.justPressed.confirm).toBe(false);
            expect(frame1.justPressed.cancel).toBe(false);
            expect(frame1.justPressed.pause).toBe(false);

            // Release then press Options again -> clean rising edge
            setNavigatorGamepads([makeMockGamepad()]);
            getInputState({}, seededPrev, vi.fn(), true, 132, out);
            setNavigatorGamepads([makeMockGamepad({ buttons: { 9: true } })]);
            const frame3 = getInputState({}, seededPrev, vi.fn(), true, 148, out);
            expect(frame3.justPressed.pause).toBe(true);
        });
    });
});
