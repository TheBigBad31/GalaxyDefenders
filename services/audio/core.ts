
let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let currentVolumeScale = 1.0;
const DEFAULT_VOLUME = 0.8;

const unlockListeners = new Set<() => void>();
const volumeListeners = new Set<(scale: number) => void>();

export const getAudioContext = () => audioCtx;
export const getMasterGain = () => masterGain;
export const getVolumeScale = () => currentVolumeScale;
export const isAudioMuted = () => currentVolumeScale <= 0;

export const onAudioUnlock = (listener: () => void): (() => void) => {
  unlockListeners.add(listener);
  return () => unlockListeners.delete(listener);
};

export const onVolumeChange = (listener: (scale: number) => void): (() => void) => {
  volumeListeners.add(listener);
  return () => volumeListeners.delete(listener);
};

const notifyUnlockListeners = () => {
  for (const listener of unlockListeners) {
    listener();
  }
};

export const initAudio = () => {
  if (!audioCtx && typeof window !== 'undefined') {
    // Support for standard and webkit audio contexts
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = currentVolumeScale * DEFAULT_VOLUME;
      masterGain.connect(audioCtx.destination);
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume()
      .then(() => notifyUnlockListeners())
      .catch(e => console.warn("Audio resume failed", e));
  } else if (audioCtx && audioCtx.state === 'running') {
    notifyUnlockListeners();
  }
};

export const setVolume = (scale: number) => {
  const clamped = Number.isFinite(scale) ? Math.max(0, Math.min(1, scale)) : 1.0;
  currentVolumeScale = clamped;
  if (!audioCtx) initAudio();
  if (masterGain && audioCtx) {
    const t = audioCtx.currentTime;
    masterGain.gain.cancelScheduledValues(t);
    masterGain.gain.setValueAtTime(masterGain.gain.value, t);
    masterGain.gain.linearRampToValueAtTime(clamped * DEFAULT_VOLUME, t + 0.1);
  }
  for (const listener of volumeListeners) {
    listener(clamped);
  }
};
