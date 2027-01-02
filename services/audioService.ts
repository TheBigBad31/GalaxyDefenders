
import { GameState, SoundType } from '../types';
import {
    initAudio,
    getAudioContext,
    getMasterGain,
    setVolume,
    isAudioMuted,
    onAudioUnlock,
    onVolumeChange,
} from './audio/core';
import {
    BgmEngine,
    BgmPlayOptions,
    BgmStopOptions,
    BgmTheme,
    BgmTrackKey,
    SectorId,
} from './audio/bgm';
import { playShoot, playBeam, playBombWhistle } from './audio/sfx/weapons';
import { playExplosion } from './audio/sfx/explosions';
import { playPowerUp, playGameOver, playBossSpawn } from './audio/sfx/ui';
import { playPlayerHit, playShield } from './audio/sfx/player';

export { initAudio, setVolume };
export type { BgmTheme, BgmTrackKey, SectorId };

const bgmEngine = new BgmEngine({
    getContext: getAudioContext,
    getDestination: getMasterGain,
    initAudio,
    isMuted: isAudioMuted,
});

onAudioUnlock(() => bgmEngine.onAudioUnlocked());
onVolumeChange((scale) => bgmEngine.setMuted(scale <= 0));

export const playBgm = (track: BgmTrackKey, options?: BgmPlayOptions) => {
    bgmEngine.play(track, options);
};

export const syncBgmWithGameState = (
    gameState: GameState,
    level: number,
    isBossActive: boolean
) => {
    bgmEngine.syncGameState(gameState, level, isBossActive);
};

export const pauseBgm = (fadeSec?: number) => {
    bgmEngine.pause(fadeSec);
};

export const resumeBgm = (fadeSec?: number) => {
    bgmEngine.resume(fadeSec);
};

export const stopBgm = (options?: BgmStopOptions) => {
    bgmEngine.stop(options);
};

export const setBgmVolume = (scale: number) => {
    bgmEngine.setBgmVolume(scale);
};

export const getBgmState = () => bgmEngine.getState();

export const disposeBgm = () => {
    bgmEngine.dispose();
};

export const playSound = (type: SoundType) => {
    // 1. Force init if missing
    const ctx = getAudioContext();
    if (!ctx) {
        initAudio();
        // Retry get context after init attempt
        if (!getAudioContext()) return;
    }
    const audioCtx = getAudioContext()!;
    const masterGain = getMasterGain()!;

    if (!audioCtx || !masterGain) return;

    // 2. Force resume if suspended (Critical for Chrome/Edge)
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }

    switch (type) {
        case 'SHOOT':
            playShoot(audioCtx, masterGain);
            break;

        case 'EXPLOSION':
            playExplosion(audioCtx, masterGain);
            break;

        case 'POWERUP':
            playPowerUp(audioCtx, masterGain);
            break;

        case 'PLAYER_HIT':
             playPlayerHit(audioCtx, masterGain);
             break;

        case 'BOMB':
             playBombWhistle(audioCtx, masterGain);
             // Layer explosion
             playExplosion(audioCtx, masterGain);
             break;
        
        case 'SHIELD':
             playShield(audioCtx, masterGain);
             break;
             
        case 'GAME_OVER':
             playGameOver(audioCtx, masterGain);
             break;
             
        case 'BOSS_SPAWN':
             playBossSpawn(audioCtx, masterGain);
             break;

        case 'BEAM_GUN':
             playBeam(audioCtx, masterGain);
             break;
    }
};
