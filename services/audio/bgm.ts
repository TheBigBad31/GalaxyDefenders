import { GameState } from '../../types';
import {
    BGM_PATTERNS,
    BgmPattern,
    BgmTheme,
    BgmTrackKey,
    SectorId,
    midiToFreq,
    resolveSectorId,
    resolveTrackKey,
} from './bgmPatterns';

export type { BgmPattern, BgmTheme, BgmTrackKey, SectorId };
export { BGM_PATTERNS, midiToFreq, resolveSectorId, resolveTrackKey };

export interface BgmAudioBridge {
    getContext: () => AudioContext | null;
    getDestination: () => AudioNode | null;
    initAudio: () => void;
    isMuted: () => boolean;
}

export interface BgmPlayOptions {
    fadeSec?: number;
    restart?: boolean;
}

export interface BgmStopOptions {
    fadeSec?: number;
    immediate?: boolean;
}

export interface BgmStateSnapshot {
    currentTrack: BgmTrackKey | null;
    desiredTrack: BgmTrackKey | null;
    isPlaying: boolean;
    isPaused: boolean;
    isMuted: boolean;
    isHidden: boolean;
    pendingAutoplay: boolean;
    bgmVolume: number;
    activeSourceCount: number;
}

/** BGM bus ratio relative to masterGain so SFX (shots, explosions, boss sirens) stay crisp on top. */
export const BGM_MIX_RATIO = 0.28;
const DEFAULT_CROSSFADE_SEC = 0.35;
const DEFAULT_PAUSE_FADE_SEC = 0.12;
const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.12;
const MIN_GAIN = 0.0001;

const noiseBufferCache = new WeakMap<AudioContext, AudioBuffer>();

const getWhiteNoiseBuffer = (ctx: AudioContext): AudioBuffer => {
    let buffer = noiseBufferCache.get(ctx);
    if (!buffer) {
        const length = Math.max(1, Math.floor(ctx.sampleRate * 0.35));
        buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        noiseBufferCache.set(ctx, buffer);
    }
    return buffer;
};

const safeStopNode = (node: { stop?: (when?: number) => void; disconnect?: () => void }) => {
    try {
        node.stop?.();
    } catch {
        // Ignore InvalidStateError if already stopped or not started
    }
    try {
        node.disconnect?.();
    } catch {
        // Ignore already-disconnected errors
    }
};

const safeDisconnect = (node: AudioNode | null | undefined) => {
    if (!node) return;
    try {
        node.disconnect();
    } catch {
        // Ignore already-disconnected errors
    }
};

export class BgmEngine {
    private bridge: BgmAudioBridge;
    private currentTrack: BgmTrackKey | null = null;
    private desiredTrack: BgmTrackKey | null = null;
    private isPlaying = false;
    private isPaused = false;
    private isMuted = false;
    private isHidden = false;
    private pendingAutoplay = false;
    private bgmVolume = 1.0;

    private busCtx: AudioContext | null = null;
    private busGain: GainNode | null = null;
    private activeTrackGain: GainNode | null = null;

    private schedulerTimer: ReturnType<typeof setInterval> | null = null;
    private cleanupTimers: Set<ReturnType<typeof setTimeout>> = new Set();
    private activeSources: Set<AudioScheduledSourceNode> = new Set();

    private currentStep = 0;
    private nextStepTime = 0;

    private gestureListenersAttached = false;
    private visibilityListenerAttached = false;

    private readonly handleUserGesture = () => {
        this.bridge.initAudio();
        this.onAudioUnlocked();
    };

    private readonly handleVisibilityChange = () => {
        if (typeof document === 'undefined') return;
        this.setDocumentHidden(Boolean(document.hidden));
    };

    constructor(bridge: BgmAudioBridge) {
        this.bridge = bridge;
        this.isMuted = bridge.isMuted();
        this.attachVisibilityListener();
    }

    public getState(): BgmStateSnapshot {
        return {
            currentTrack: this.currentTrack,
            desiredTrack: this.desiredTrack,
            isPlaying: this.isPlaying,
            isPaused: this.isPaused,
            isMuted: this.isMuted,
            isHidden: this.isHidden,
            pendingAutoplay: this.pendingAutoplay,
            bgmVolume: this.bgmVolume,
            activeSourceCount: this.activeSources.size,
        };
    }

    public play(track: BgmTrackKey, options?: BgmPlayOptions): void {
        const fadeSec = options?.fadeSec ?? DEFAULT_CROSSFADE_SEC;
        const restart = options?.restart ?? false;

        this.desiredTrack = track;
        this.isPaused = false;

        if (this.isPlaying && this.currentTrack === track && !restart) {
            return;
        }

        if (this.isMuted || this.isHidden) {
            this.stopScheduler();
            this.isPlaying = false;
            this.currentTrack = track;
            return;
        }

        this.startOrTransition(track, fadeSec);
    }

    public syncGameState(gameState: GameState, level: number, isBossActive: boolean): void {
        switch (gameState) {
            case GameState.MENU:
            case GameState.SHIP_SELECT:
                this.play('menu');
                break;

            case GameState.PLAYING: {
                const targetTrack = isBossActive
                    ? 'boss'
                    : resolveTrackKey('combat', level);
                if (this.isPaused && this.desiredTrack === targetTrack) {
                    this.resume();
                } else {
                    this.play(targetTrack);
                }
                break;
            }

            case GameState.PAUSED:
                this.pause();
                break;

            case GameState.GAME_OVER:
            case GameState.VICTORY:
                this.stop({ fadeSec: 0.4 });
                break;
        }
    }

    public pause(fadeSec: number = DEFAULT_PAUSE_FADE_SEC): void {
        if (this.isPaused) return;
        this.isPaused = true;
        this.stopScheduler();
        this.isPlaying = false;
        this.fadeOutAndRetireTrackGain(fadeSec);
    }

    public resume(fadeSec: number = DEFAULT_PAUSE_FADE_SEC): void {
        if (!this.isPaused && this.isPlaying) return;
        this.isPaused = false;
        if (!this.desiredTrack || this.isMuted || this.isHidden) return;
        this.startOrTransition(this.desiredTrack, fadeSec);
    }

    public stop(options?: BgmStopOptions): void {
        const immediate = options?.immediate ?? false;
        const fadeSec = immediate ? 0 : (options?.fadeSec ?? DEFAULT_CROSSFADE_SEC);

        this.desiredTrack = null;
        this.currentTrack = null;
        this.isPlaying = false;
        this.isPaused = false;
        this.pendingAutoplay = false;
        this.detachGestureListeners();
        this.stopScheduler();

        if (immediate) {
            this.stopAllActiveSources();
            safeDisconnect(this.activeTrackGain);
            this.activeTrackGain = null;
        } else {
            this.fadeOutAndRetireTrackGain(fadeSec);
        }
    }

    public setMuted(muted: boolean): void {
        if (this.isMuted === muted) return;
        this.isMuted = muted;

        const ctx = this.bridge.getContext();
        if (this.busGain && ctx) {
            const now = ctx.currentTime;
            this.busGain.gain.cancelScheduledValues(now);
            this.busGain.gain.setValueAtTime(this.busGain.gain.value, now);
            this.busGain.gain.linearRampToValueAtTime(
                muted ? 0 : this.getTargetBusGain(),
                now + 0.08
            );
        }

        if (muted) {
            this.stopScheduler();
            this.isPlaying = false;
            this.fadeOutAndRetireTrackGain(0.08);
        } else if (this.desiredTrack && !this.isPaused && !this.isHidden) {
            this.startOrTransition(this.desiredTrack, 0.2);
        }
    }

    public setBgmVolume(scale: number): void {
        const clamped = Number.isFinite(scale) ? Math.max(0, Math.min(1, scale)) : 1.0;
        this.bgmVolume = clamped;

        const ctx = this.bridge.getContext();
        if (this.busGain && ctx && !this.isMuted) {
            const now = ctx.currentTime;
            this.busGain.gain.cancelScheduledValues(now);
            this.busGain.gain.setValueAtTime(this.busGain.gain.value, now);
            this.busGain.gain.linearRampToValueAtTime(this.getTargetBusGain(), now + 0.08);
        }
    }

    public setDocumentHidden(hidden: boolean): void {
        if (this.isHidden === hidden) return;
        this.isHidden = hidden;

        if (hidden) {
            this.stopScheduler();
            this.isPlaying = false;
            this.fadeOutAndRetireTrackGain(0.08);
        } else if (this.desiredTrack && !this.isPaused && !this.isMuted) {
            this.startOrTransition(this.desiredTrack, 0.2);
        }
    }

    public onAudioUnlocked(): void {
        if (!this.desiredTrack || this.isPaused || this.isMuted || this.isHidden) {
            if (this.bridge.getContext()?.state === 'running') {
                this.pendingAutoplay = false;
                this.detachGestureListeners();
            }
            return;
        }

        const ctx = this.bridge.getContext();
        if (!ctx) return;

        if (ctx.state === 'suspended') {
            ctx.resume()
                .then(() => {
                    if (
                        this.desiredTrack &&
                        !this.isPaused &&
                        !this.isMuted &&
                        !this.isHidden &&
                        !this.isPlaying
                    ) {
                        this.pendingAutoplay = false;
                        this.detachGestureListeners();
                        this.startOrTransition(this.desiredTrack, DEFAULT_CROSSFADE_SEC);
                    }
                })
                .catch(() => {
                    // Still locked by browser autoplay policy; keep gesture listeners attached
                });
            return;
        }

        if (ctx.state === 'running') {
            this.pendingAutoplay = false;
            this.detachGestureListeners();
            if (!this.isPlaying || this.currentTrack !== this.desiredTrack) {
                this.startOrTransition(this.desiredTrack, DEFAULT_CROSSFADE_SEC);
            }
        }
    }

    public dispose(): void {
        this.stop({ immediate: true });
        this.clearCleanupTimers();
        safeDisconnect(this.busGain);
        this.busGain = null;
        this.busCtx = null;
        this.detachGestureListeners();
        this.detachVisibilityListener();
    }

    // ========================================================================
    // Internal scheduling & WebAudio synthesis
    // ========================================================================

    private getTargetBusGain(): number {
        return this.bgmVolume * BGM_MIX_RATIO;
    }

    private ensureBus(ctx: AudioContext): GainNode | null {
        const dest = this.bridge.getDestination();
        if (!dest) return null;

        if (!this.busGain || this.busCtx !== ctx) {
            safeDisconnect(this.busGain);
            this.busGain = ctx.createGain();
            this.busGain.gain.value = this.isMuted ? 0 : this.getTargetBusGain();
            this.busGain.connect(dest);
            this.busCtx = ctx;
        }
        return this.busGain;
    }

    private startOrTransition(track: BgmTrackKey, fadeSec: number): void {
        let ctx = this.bridge.getContext();
        if (!ctx) {
            this.bridge.initAudio();
            ctx = this.bridge.getContext();
        }

        if (!ctx) {
            // Node / jsdom / unsupported environment: degrade cleanly without error
            this.pendingAutoplay = false;
            this.currentTrack = track;
            this.isPlaying = false;
            return;
        }

        if (ctx.state === 'suspended') {
            this.pendingAutoplay = true;
            this.attachGestureListeners();
            ctx.resume()
                .then(() => {
                    if (
                        this.desiredTrack === track &&
                        !this.isPaused &&
                        !this.isMuted &&
                        !this.isHidden &&
                        !this.isPlaying
                    ) {
                        this.pendingAutoplay = false;
                        this.detachGestureListeners();
                        this.beginTrack(ctx!, track, fadeSec);
                    }
                })
                .catch(() => {
                    // Browser blocked autoplay until first user gesture
                });
            return;
        }

        if (ctx.state !== 'running') {
            this.pendingAutoplay = true;
            this.attachGestureListeners();
            return;
        }

        this.pendingAutoplay = false;
        this.detachGestureListeners();
        this.beginTrack(ctx, track, fadeSec);
    }

    private beginTrack(ctx: AudioContext, track: BgmTrackKey, fadeSec: number): void {
        const bus = this.ensureBus(ctx);
        if (!bus) return;

        // Crossfade out the previous track gain cleanly (zero track overlap)
        this.fadeOutAndRetireTrackGain(fadeSec);

        const now = ctx.currentTime;
        const nextGain = ctx.createGain();
        const safeFade = Math.max(0.02, fadeSec);
        nextGain.gain.setValueAtTime(MIN_GAIN, now);
        nextGain.gain.linearRampToValueAtTime(1.0, now + safeFade);
        nextGain.connect(bus);

        this.activeTrackGain = nextGain;
        this.currentTrack = track;
        this.isPlaying = true;
        this.currentStep = 0;
        this.nextStepTime = now + 0.03;

        this.stopScheduler();
        // Schedule first window immediately so playback starts without waiting 25ms
        this.schedulerTick();
        this.schedulerTimer = setInterval(() => this.schedulerTick(), LOOKAHEAD_MS);
    }

    private fadeOutAndRetireTrackGain(fadeSec: number): void {
        const oldGain = this.activeTrackGain;
        if (!oldGain) return;
        this.activeTrackGain = null;

        const ctx = this.bridge.getContext();
        if (!ctx || fadeSec <= 0) {
            safeDisconnect(oldGain);
            return;
        }

        const now = ctx.currentTime;
        try {
            oldGain.gain.cancelScheduledValues(now);
            oldGain.gain.setValueAtTime(Math.max(MIN_GAIN, oldGain.gain.value), now);
            oldGain.gain.linearRampToValueAtTime(0, now + fadeSec);
        } catch {
            safeDisconnect(oldGain);
            return;
        }

        const timer = setTimeout(() => {
            this.cleanupTimers.delete(timer);
            safeDisconnect(oldGain);
        }, Math.ceil(fadeSec * 1000) + 60);
        this.cleanupTimers.add(timer);
    }

    private stopScheduler(): void {
        if (this.schedulerTimer !== null) {
            clearInterval(this.schedulerTimer);
            this.schedulerTimer = null;
        }
    }

    private clearCleanupTimers(): void {
        for (const timer of this.cleanupTimers) {
            clearTimeout(timer);
        }
        this.cleanupTimers.clear();
    }

    private stopAllActiveSources(): void {
        for (const src of this.activeSources) {
            safeStopNode(src);
        }
        this.activeSources.clear();
    }

    private trackSource(src: AudioScheduledSourceNode): void {
        this.activeSources.add(src);
        src.onended = () => {
            this.activeSources.delete(src);
            safeDisconnect(src);
        };
    }

    private schedulerTick(): void {
        if (!this.isPlaying || this.isPaused || this.isMuted || this.isHidden) return;
        if (!this.currentTrack || !this.activeTrackGain) return;

        const ctx = this.bridge.getContext();
        if (!ctx || ctx.state !== 'running') return;

        const pattern = BGM_PATTERNS[this.currentTrack];
        const stepDuration = 60 / pattern.bpm / 4; // 16th note duration in seconds

        // Guard against large clock jumps (e.g. tab resume or debugger pause)
        if (this.nextStepTime < ctx.currentTime - 0.5) {
            this.nextStepTime = ctx.currentTime + 0.02;
        }

        while (this.nextStepTime < ctx.currentTime + SCHEDULE_AHEAD_SEC) {
            this.scheduleStep(ctx, this.activeTrackGain, pattern, this.currentStep, this.nextStepTime, stepDuration);
            this.nextStepTime += stepDuration;
            this.currentStep = (this.currentStep + 1) % pattern.totalSteps;
        }
    }

    private scheduleStep(
        ctx: AudioContext,
        dest: AudioNode,
        pattern: BgmPattern,
        step: number,
        time: number,
        stepDur: number
    ): void {
        // 1. Sustained Synth Pad at the start of every bar (steps 0, 16, 32, 48)
        if (step % pattern.stepsPerBar === 0) {
            const barIndex = Math.floor(step / pattern.stepsPerBar) % pattern.chords.length;
            const chord = pattern.chords[barIndex];
            this.triggerPadChord(ctx, dest, chord, time, stepDur * pattern.stepsPerBar, pattern);
        }

        // 2. Driving filtered sawtooth Synthwave Bass
        const bassNote = pattern.bass[step];
        if (bassNote !== null && bassNote !== undefined) {
            this.triggerBass(ctx, dest, midiToFreq(bassNote), time, stepDur * 0.92, pattern);
        }

        // 3. Melodic Synth Lead
        const leadNote = pattern.lead[step];
        if (leadNote !== null && leadNote !== undefined) {
            this.triggerLead(ctx, dest, midiToFreq(leadNote), time, stepDur * 1.85, pattern);
        }

        // 4. Synthetic Drums (Kick, 80s Snare, Hi-Hat)
        const kickVel = pattern.kick[step] ?? 0;
        if (kickVel > 0) {
            this.triggerKick(ctx, dest, time, kickVel * pattern.drumGain);
        }

        const snareVel = pattern.snare[step] ?? 0;
        if (snareVel > 0) {
            this.triggerSnare(ctx, dest, time, snareVel * pattern.drumGain);
        }

        const hatVel = pattern.hat[step] ?? 0;
        if (hatVel > 0) {
            this.triggerHat(ctx, dest, time, hatVel * pattern.drumGain * 0.55, hatVel >= 0.75);
        }
    }

    private triggerBass(
        ctx: AudioContext,
        dest: AudioNode,
        freq: number,
        time: number,
        duration: number,
        pattern: BgmPattern
    ): void {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, time);

        filter.type = 'lowpass';
        filter.Q.setValueAtTime(pattern.bassFilterQ, time);
        filter.frequency.setValueAtTime(pattern.bassFilterPeak, time);
        filter.frequency.exponentialRampToValueAtTime(
            Math.max(80, pattern.bassFilterBase),
            time + duration
        );

        gain.gain.setValueAtTime(MIN_GAIN, time);
        gain.gain.linearRampToValueAtTime(pattern.bassGain, time + 0.008);
        gain.gain.exponentialRampToValueAtTime(MIN_GAIN, time + duration);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);

        this.trackSource(osc);
        osc.start(time);
        osc.stop(time + duration + 0.01);
    }

    private triggerPadChord(
        ctx: AudioContext,
        dest: AudioNode,
        chord: ReadonlyArray<number>,
        time: number,
        duration: number,
        pattern: BgmPattern
    ): void {
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(pattern.padFilterCutoff, time);
        filter.Q.setValueAtTime(0.8, time);

        const perVoiceGain = pattern.padGain / Math.max(1, chord.length);
        const attack = Math.min(0.28, duration * 0.2);
        const release = Math.min(0.35, duration * 0.25);

        gain.gain.setValueAtTime(MIN_GAIN, time);
        gain.gain.linearRampToValueAtTime(perVoiceGain, time + attack);
        gain.gain.setValueAtTime(perVoiceGain, time + Math.max(attack, duration - release));
        gain.gain.linearRampToValueAtTime(MIN_GAIN, time + duration);

        filter.connect(gain);
        gain.connect(dest);

        for (let i = 0; i < chord.length; i++) {
            const osc = ctx.createOscillator();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(midiToFreq(chord[i]), time);
            // Subtle chorus detune for warm analog 80s synth pad
            osc.detune.setValueAtTime(i % 2 === 0 ? -6 : 6, time);
            osc.connect(filter);

            this.trackSource(osc);
            osc.start(time);
            osc.stop(time + duration + 0.02);
        }
    }

    private triggerLead(
        ctx: AudioContext,
        dest: AudioNode,
        freq: number,
        time: number,
        duration: number,
        pattern: BgmPattern
    ): void {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = pattern.leadType;
        osc.frequency.setValueAtTime(freq, time);
        osc.detune.setValueAtTime(4, time);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2800, time);
        filter.Q.setValueAtTime(1.5, time);

        gain.gain.setValueAtTime(MIN_GAIN, time);
        gain.gain.linearRampToValueAtTime(pattern.leadGain, time + 0.015);
        gain.gain.exponentialRampToValueAtTime(pattern.leadGain * 0.45, time + duration * 0.5);
        gain.gain.exponentialRampToValueAtTime(MIN_GAIN, time + duration);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);

        this.trackSource(osc);
        osc.start(time);
        osc.stop(time + duration + 0.01);
    }

    private triggerKick(ctx: AudioContext, dest: AudioNode, time: number, level: number): void {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(145, time);
        osc.frequency.exponentialRampToValueAtTime(42, time + 0.085);

        gain.gain.setValueAtTime(Math.max(MIN_GAIN, level * 1.4), time);
        gain.gain.exponentialRampToValueAtTime(MIN_GAIN, time + 0.17);

        osc.connect(gain);
        gain.connect(dest);

        this.trackSource(osc);
        osc.start(time);
        osc.stop(time + 0.18);
    }

    private triggerSnare(ctx: AudioContext, dest: AudioNode, time: number, level: number): void {
        // Noise crack (80s gated snare character)
        const noise = ctx.createBufferSource();
        noise.buffer = getWhiteNoiseBuffer(ctx);

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1850, time);
        filter.Q.setValueAtTime(0.8, time);

        const noiseGain = ctx.createGain();
        noiseGain.gain.setValueAtTime(Math.max(MIN_GAIN, level * 0.9), time);
        noiseGain.gain.exponentialRampToValueAtTime(MIN_GAIN, time + 0.15);

        noise.connect(filter);
        filter.connect(noiseGain);
        noiseGain.connect(dest);

        this.trackSource(noise);
        noise.start(time);
        noise.stop(time + 0.16);

        // Short tonal body
        const body = ctx.createOscillator();
        const bodyGain = ctx.createGain();
        body.type = 'triangle';
        body.frequency.setValueAtTime(210, time);
        body.frequency.exponentialRampToValueAtTime(110, time + 0.06);

        bodyGain.gain.setValueAtTime(Math.max(MIN_GAIN, level * 0.55), time);
        bodyGain.gain.exponentialRampToValueAtTime(MIN_GAIN, time + 0.08);

        body.connect(bodyGain);
        bodyGain.connect(dest);

        this.trackSource(body);
        body.start(time);
        body.stop(time + 0.09);
    }

    private triggerHat(
        ctx: AudioContext,
        dest: AudioNode,
        time: number,
        level: number,
        open: boolean
    ): void {
        const noise = ctx.createBufferSource();
        noise.buffer = getWhiteNoiseBuffer(ctx);

        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(7500, time);

        const decay = open ? 0.13 : 0.045;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(Math.max(MIN_GAIN, level), time);
        gain.gain.exponentialRampToValueAtTime(MIN_GAIN, time + decay);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(dest);

        this.trackSource(noise);
        noise.start(time);
        noise.stop(time + decay + 0.01);
    }

    private attachGestureListeners(): void {
        if (this.gestureListenersAttached || typeof window === 'undefined') return;
        this.gestureListenersAttached = true;
        window.addEventListener('pointerdown', this.handleUserGesture, { passive: true });
        window.addEventListener('keydown', this.handleUserGesture, { passive: true });
        window.addEventListener('touchstart', this.handleUserGesture, { passive: true });
    }

    private detachGestureListeners(): void {
        if (!this.gestureListenersAttached || typeof window === 'undefined') return;
        this.gestureListenersAttached = false;
        window.removeEventListener('pointerdown', this.handleUserGesture);
        window.removeEventListener('keydown', this.handleUserGesture);
        window.removeEventListener('touchstart', this.handleUserGesture);
    }

    private attachVisibilityListener(): void {
        if (this.visibilityListenerAttached || typeof document === 'undefined') return;
        this.visibilityListenerAttached = true;
        this.isHidden = Boolean(document.hidden);
        document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }

    private detachVisibilityListener(): void {
        if (!this.visibilityListenerAttached || typeof document === 'undefined') return;
        this.visibilityListenerAttached = false;
        document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
}
