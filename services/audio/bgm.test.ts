import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameState } from '../../types';
import {
    BGM_MIX_RATIO,
    BGM_PATTERNS,
    BgmEngine,
    midiToFreq,
    resolveSectorId,
    resolveTrackKey,
} from './bgm';
import {
    disposeBgm,
    getBgmState,
    initAudio,
    pauseBgm,
    playBgm,
    resumeBgm,
    setBgmVolume,
    setVolume,
    stopBgm,
    syncBgmWithGameState,
} from '../audioService';

interface MockAudioParam {
    value: number;
    setValueAtTime: ReturnType<typeof vi.fn>;
    linearRampToValueAtTime: ReturnType<typeof vi.fn>;
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
    cancelScheduledValues: ReturnType<typeof vi.fn>;
}

interface MockGainNode {
    gain: MockAudioParam;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
}

interface MockSourceNode {
    type?: OscillatorType;
    buffer?: AudioBuffer;
    frequency?: MockAudioParam;
    detune?: MockAudioParam;
    onended: (() => void) | null;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
}

const createMockParam = (initial = 0): MockAudioParam => {
    const param: MockAudioParam = {
        value: initial,
        setValueAtTime: vi.fn((v: number) => {
            param.value = v;
        }),
        linearRampToValueAtTime: vi.fn((v: number) => {
            param.value = v;
        }),
        exponentialRampToValueAtTime: vi.fn((v: number) => {
            param.value = v;
        }),
        cancelScheduledValues: vi.fn(),
    };
    return param;
};

const createMockAudioContext = (initialState: AudioContextState = 'running') => {
    let state: AudioContextState = initialState;
    let resumeShouldReject = false;

    const gains: MockGainNode[] = [];
    const oscillators: MockSourceNode[] = [];
    const bufferSources: MockSourceNode[] = [];

    const ctx = {
        currentTime: 0,
        sampleRate: 44100,
        destination: { connect: vi.fn(), disconnect: vi.fn() },
        get state() {
            return state;
        },
        setState(next: AudioContextState) {
            state = next;
        },
        setResumeReject(reject: boolean) {
            resumeShouldReject = reject;
        },
        resume: vi.fn(() => {
            if (resumeShouldReject) {
                return Promise.reject(new Error('Autoplay blocked'));
            }
            state = 'running';
            return Promise.resolve();
        }),
        createGain: vi.fn(() => {
            const node: MockGainNode = {
                gain: createMockParam(1),
                connect: vi.fn(),
                disconnect: vi.fn(),
            };
            gains.push(node);
            return node;
        }),
        createOscillator: vi.fn(() => {
            const osc: MockSourceNode = {
                type: 'sine',
                frequency: createMockParam(440),
                detune: createMockParam(0),
                onended: null,
                connect: vi.fn(),
                disconnect: vi.fn(),
                start: vi.fn(),
                stop: vi.fn(),
            };
            oscillators.push(osc);
            return osc;
        }),
        createBiquadFilter: vi.fn(() => ({
            type: 'lowpass',
            frequency: createMockParam(1000),
            Q: createMockParam(1),
            connect: vi.fn(),
            disconnect: vi.fn(),
        })),
        createBuffer: vi.fn((_channels: number, length: number) => {
            const data = new Float32Array(length);
            return {
                getChannelData: () => data,
            };
        }),
        createBufferSource: vi.fn(() => {
            const src: MockSourceNode = {
                buffer: undefined,
                onended: null,
                connect: vi.fn(),
                disconnect: vi.fn(),
                start: vi.fn(),
                stop: vi.fn(),
            };
            bufferSources.push(src);
            return src;
        }),
        _gains: gains,
        _oscillators: oscillators,
        _bufferSources: bufferSources,
    };

    return ctx;
};

describe('BGM Synthwave patterns & helpers', () => {
    it('converts MIDI notes to accurate frequencies', () => {
        expect(midiToFreq(69)).toBeCloseTo(440, 5);
        expect(midiToFreq(57)).toBeCloseTo(220, 5);
        expect(midiToFreq(81)).toBeCloseTo(880, 5);
    });

    it('maps levels to repeating sectors 1..3 and resolves track keys', () => {
        expect(resolveSectorId(1)).toBe(1);
        expect(resolveSectorId(2)).toBe(2);
        expect(resolveSectorId(3)).toBe(3);
        expect(resolveSectorId(4)).toBe(1);
        expect(resolveSectorId(0)).toBe(1);
        expect(resolveSectorId(-5)).toBe(1);

        expect(resolveTrackKey('menu', 3)).toBe('menu');
        expect(resolveTrackKey('combat', 1)).toBe('sector1');
        expect(resolveTrackKey('combat', 2)).toBe('sector2');
        expect(resolveTrackKey('combat', 3)).toBe('sector3');
        expect(resolveTrackKey('boss', 2)).toBe('boss');
    });

    it('defines 5 coherent Synthwave patterns with escalating tempo', () => {
        const keys = ['menu', 'sector1', 'sector2', 'sector3', 'boss'] as const;
        for (const key of keys) {
            const p = BGM_PATTERNS[key];
            expect(p.totalSteps).toBe(64);
            expect(p.chords.length).toBe(4);
            expect(p.bass.length).toBe(64);
            expect(p.lead.length).toBe(64);
            expect(p.kick.length).toBe(64);
            expect(p.snare.length).toBe(64);
            expect(p.hat.length).toBe(64);
        }

        expect(BGM_PATTERNS.menu.bpm).toBeLessThan(BGM_PATTERNS.sector1.bpm);
        expect(BGM_PATTERNS.sector1.bpm).toBeLessThan(BGM_PATTERNS.sector2.bpm);
        expect(BGM_PATTERNS.sector2.bpm).toBeLessThan(BGM_PATTERNS.sector3.bpm);
        expect(BGM_PATTERNS.sector3.bpm).toBeLessThan(BGM_PATTERNS.boss.bpm);
    });
});

describe('BGM safety in Node/jsdom without AudioContext', () => {
    afterEach(() => {
        disposeBgm();
        setVolume(1.0);
    });

    it('runs full audioService BGM lifecycle without throwing when AudioContext is unavailable', () => {
        expect(() => initAudio()).not.toThrow();
        expect(() => playBgm('menu')).not.toThrow();
        expect(() => syncBgmWithGameState(GameState.MENU, 1, false)).not.toThrow();
        expect(() => syncBgmWithGameState(GameState.SHIP_SELECT, 1, false)).not.toThrow();
        expect(() => syncBgmWithGameState(GameState.PLAYING, 1, false)).not.toThrow();
        expect(() => syncBgmWithGameState(GameState.PLAYING, 2, false)).not.toThrow();
        expect(() => syncBgmWithGameState(GameState.PLAYING, 3, true)).not.toThrow();
        expect(() => pauseBgm()).not.toThrow();
        expect(() => resumeBgm()).not.toThrow();
        expect(() => setVolume(0)).not.toThrow();
        expect(() => setVolume(0.3)).not.toThrow();
        expect(() => setVolume(1.0)).not.toThrow();
        expect(() => setBgmVolume(0.5)).not.toThrow();
        expect(() => syncBgmWithGameState(GameState.GAME_OVER, 3, false)).not.toThrow();
        expect(() => syncBgmWithGameState(GameState.VICTORY, 3, false)).not.toThrow();
        expect(() => stopBgm({ immediate: true })).not.toThrow();

        const state = getBgmState();
        expect(state.isPlaying).toBe(false);
        expect(state.desiredTrack).toBeNull();
    });
});

describe('BgmEngine state transitions, crossfade, mute, autoplay & cleanup', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    const createEngineWithMock = (initialState: AudioContextState = 'running') => {
        const mockCtx = createMockAudioContext(initialState);
        const masterDest = mockCtx.createGain();
        let muted = false;

        const engine = new BgmEngine({
            getContext: () => mockCtx as unknown as AudioContext,
            getDestination: () => masterDest as unknown as AudioNode,
            initAudio: vi.fn(),
            isMuted: () => muted,
        });

        return {
            engine,
            mockCtx,
            masterDest,
            setBridgeMuted: (m: boolean) => {
                muted = m;
            },
        };
    };

    it('transitions cleanly across MENU -> SHIP_SELECT -> Sector 1/2/3 -> BOSS -> PAUSED -> PLAYING -> GAME_OVER/VICTORY', () => {
        const { engine, mockCtx } = createEngineWithMock('running');

        // MENU starts menu track
        engine.syncGameState(GameState.MENU, 1, false);
        expect(engine.getState().currentTrack).toBe('menu');
        expect(engine.getState().isPlaying).toBe(true);
        const gainsAfterMenu = mockCtx._gains.length;

        // SHIP_SELECT keeps menu track without creating a new track gain
        engine.syncGameState(GameState.SHIP_SELECT, 1, false);
        expect(engine.getState().currentTrack).toBe('menu');
        expect(mockCtx._gains.length).toBe(gainsAfterMenu);

        // PLAYING Sector 1 -> Sector 2 -> Sector 3 -> Boss
        engine.syncGameState(GameState.PLAYING, 1, false);
        expect(engine.getState().currentTrack).toBe('sector1');
        expect(engine.getState().isPlaying).toBe(true);

        engine.syncGameState(GameState.PLAYING, 2, false);
        expect(engine.getState().currentTrack).toBe('sector2');

        engine.syncGameState(GameState.PLAYING, 3, false);
        expect(engine.getState().currentTrack).toBe('sector3');

        engine.syncGameState(GameState.PLAYING, 3, true);
        expect(engine.getState().currentTrack).toBe('boss');

        // PAUSED stops scheduler & keeps desiredTrack
        engine.syncGameState(GameState.PAUSED, 3, true);
        expect(engine.getState().isPaused).toBe(true);
        expect(engine.getState().isPlaying).toBe(false);
        expect(engine.getState().desiredTrack).toBe('boss');

        // Resuming PLAYING restarts boss track
        engine.syncGameState(GameState.PLAYING, 3, true);
        expect(engine.getState().isPaused).toBe(false);
        expect(engine.getState().isPlaying).toBe(true);
        expect(engine.getState().currentTrack).toBe('boss');

        // GAME_OVER stops and clears track
        engine.syncGameState(GameState.GAME_OVER, 3, false);
        expect(engine.getState().isPlaying).toBe(false);
        expect(engine.getState().desiredTrack).toBeNull();

        // VICTORY also leaves engine stopped
        engine.syncGameState(GameState.PLAYING, 1, false);
        engine.syncGameState(GameState.VICTORY, 1, false);
        expect(engine.getState().isPlaying).toBe(false);
        expect(engine.getState().desiredTrack).toBeNull();

        engine.dispose();
    });

    it('crossfades track gains and disconnects retired gain nodes without overlap', () => {
        const { engine, mockCtx } = createEngineWithMock('running');

        engine.play('menu', { fadeSec: 0.3 });
        // gains: [0] masterDest, [1] busGain, [2] menuTrackGain
        const menuGain = mockCtx._gains[2];
        expect(menuGain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(1.0, expect.any(Number));

        // Transition to boss
        const bossGainIdx = mockCtx._gains.length;
        engine.play('boss', { fadeSec: 0.3 });
        const bossGain = mockCtx._gains[bossGainIdx];
        expect(menuGain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0, expect.any(Number));
        expect(bossGain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(1.0, expect.any(Number));

        // After crossfade cleanup timeout, old menuGain is disconnected
        vi.advanceTimersByTime(450);
        expect(menuGain.disconnect).toHaveBeenCalled();

        engine.dispose();
    });

    it('respects mute/unmute and keeps BGM mix balanced relative to SFX', () => {
        const { engine, mockCtx } = createEngineWithMock('running');

        engine.play('sector1');
        // busGain is at index 1
        const busGain = mockCtx._gains[1];
        expect(busGain.gain.value).toBeCloseTo(BGM_MIX_RATIO, 5);
        expect(BGM_MIX_RATIO).toBeLessThan(0.5);

        // Adjust BGM sub-volume
        engine.setBgmVolume(0.5);
        expect(busGain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(
            0.5 * BGM_MIX_RATIO,
            expect.any(Number)
        );

        // Mute stops scheduling new oscillators
        engine.setMuted(true);
        expect(engine.getState().isMuted).toBe(true);
        expect(engine.getState().isPlaying).toBe(false);
        const oscCountAtMute = mockCtx._oscillators.length;

        mockCtx.currentTime += 1.0;
        vi.advanceTimersByTime(500);
        expect(mockCtx._oscillators.length).toBe(oscCountAtMute);

        // Unmute resumes desired track
        engine.setMuted(false);
        expect(engine.getState().isMuted).toBe(false);
        expect(engine.getState().isPlaying).toBe(true);
        expect(engine.getState().currentTrack).toBe('sector1');
        expect(mockCtx._oscillators.length).toBeGreaterThan(oscCountAtMute);

        engine.dispose();
    });

    it('handles browser autoplay block and starts playback upon user gesture unlock', async () => {
        const { engine, mockCtx } = createEngineWithMock('suspended');
        mockCtx.setResumeReject(true);

        engine.play('menu');
        await Promise.resolve();
        expect(engine.getState().pendingAutoplay).toBe(true);
        expect(engine.getState().isPlaying).toBe(false);
        expect(engine.getState().desiredTrack).toBe('menu');

        // Simulate user gesture unlocking AudioContext
        mockCtx.setResumeReject(false);
        engine.onAudioUnlocked();
        await Promise.resolve();

        expect(engine.getState().pendingAutoplay).toBe(false);
        expect(engine.getState().isPlaying).toBe(true);
        expect(engine.getState().currentTrack).toBe('menu');

        engine.dispose();
    });

    it('pauses on document hidden and resumes when visible again', () => {
        const { engine, mockCtx } = createEngineWithMock('running');

        engine.play('sector2');
        expect(engine.getState().isPlaying).toBe(true);

        engine.setDocumentHidden(true);
        expect(engine.getState().isHidden).toBe(true);
        expect(engine.getState().isPlaying).toBe(false);

        const countWhileHidden = mockCtx._oscillators.length;
        mockCtx.currentTime += 0.5;
        vi.advanceTimersByTime(300);
        expect(mockCtx._oscillators.length).toBe(countWhileHidden);

        engine.setDocumentHidden(false);
        expect(engine.getState().isHidden).toBe(false);
        expect(engine.getState().isPlaying).toBe(true);
        expect(mockCtx._oscillators.length).toBeGreaterThan(countWhileHidden);

        engine.dispose();
    });

    it('cleans up all active oscillators and timers on dispose without leaks', () => {
        const { engine, mockCtx } = createEngineWithMock('running');

        engine.play('boss');
        expect(engine.getState().activeSourceCount).toBeGreaterThan(0);

        const trackedOscs = [...mockCtx._oscillators];
        engine.dispose();

        expect(engine.getState().activeSourceCount).toBe(0);
        expect(engine.getState().isPlaying).toBe(false);
        expect(engine.getState().desiredTrack).toBeNull();
        for (const osc of trackedOscs) {
            expect(osc.stop).toHaveBeenCalled();
            expect(osc.disconnect).toHaveBeenCalled();
        }

        // Advancing timers after dispose must not schedule anything else
        const finalOscCount = mockCtx._oscillators.length;
        mockCtx.currentTime += 1.0;
        vi.advanceTimersByTime(500);
        expect(mockCtx._oscillators.length).toBe(finalOscCount);
    });
});
