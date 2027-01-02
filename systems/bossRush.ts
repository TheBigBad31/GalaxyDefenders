import { BossRushStage, BossRushStatus } from '../types';

export const BOSS_RUSH_INTERLUDE_FRAMES = 150; // 2.5s at 60fps

export const createInactiveBossRushStatus = (): BossRushStatus => ({
    active: false,
    stageIndex: 0,
    totalStages: 0,
    stageName: '',
    bossType: null,
    sector: 1,
    inInterlude: false,
    interludeRemainingFrames: 0,
    interludeTotalFrames: BOSS_RUSH_INTERLUDE_FRAMES,
    elapsedFrames: 0,
    elapsedMs: 0,
    completed: false,
    recoveryNote: undefined,
});

export const buildBossRushStatus = (params: {
    stage: BossRushStage | null;
    stageIndex: number;
    totalStages: number;
    inInterlude: boolean;
    interludeRemainingFrames: number;
    elapsedFrames: number;
    completed: boolean;
    recoveryNote?: string;
}): BossRushStatus => {
    const {
        stage,
        stageIndex,
        totalStages,
        inInterlude,
        interludeRemainingFrames,
        elapsedFrames,
        completed,
        recoveryNote,
    } = params;

    return {
        active: true,
        stageIndex: Math.min(stageIndex, Math.max(0, totalStages - 1)),
        totalStages,
        stageName: stage?.name ?? '',
        bossType: stage?.type ?? null,
        sector: stage?.sector ?? 1,
        inInterlude,
        interludeRemainingFrames: Math.max(0, interludeRemainingFrames),
        interludeTotalFrames: BOSS_RUSH_INTERLUDE_FRAMES,
        elapsedFrames,
        elapsedMs: Math.round((elapsedFrames / 60) * 1000),
        completed,
        recoveryNote,
    };
};

export const formatBossRushTime = (elapsedMs: number): string => {
    const safeMs = Math.max(0, Math.floor(Number.isFinite(elapsedMs) ? elapsedMs : 0));
    const totalSeconds = Math.floor(safeMs / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const centiseconds = Math.floor((safeMs % 1000) / 10);
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}.${centiseconds
        .toString()
        .padStart(2, '0')}`;
};
