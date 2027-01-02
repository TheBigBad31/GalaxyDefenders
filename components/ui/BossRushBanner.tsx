import React from 'react';
import { Flame, ShieldAlert, Timer, Sparkles } from 'lucide-react';
import { BossRushStatus } from '../../types';
import { formatBossRushTime } from '../../systems/bossRush';
import { CommanderPortrait, resolveCommanderPortrait } from './CommanderPortrait';

interface BossRushBannerProps {
    status: BossRushStatus;
}

export const BossRushBanner: React.FC<BossRushBannerProps> = ({ status }) => {
    if (!status.active) return null;

    const stageNumber = status.stageIndex + 1;
    const progressPct =
        status.interludeTotalFrames > 0
            ? Math.max(
                  0,
                  Math.min(
                      100,
                      ((status.interludeTotalFrames - status.interludeRemainingFrames) /
                          status.interludeTotalFrames) *
                          100
                  )
              )
            : 100;
    const countdownSec = (status.interludeRemainingFrames / 60).toFixed(1);
    const commander = resolveCommanderPortrait({
        bossName: status.stageName,
        level: status.sector,
    });

    return (
        <>
            {/* Compact Live Boss Rush HUD Pill (bottom-left inside canvas) */}
            <div
                data-testid="boss-rush-hud"
                className="pointer-events-none absolute bottom-3 left-3 z-30 flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-[#090617]/88 border border-rose-500/50 backdrop-blur-md shadow-[0_0_18px_rgba(244,63,94,0.28)]"
            >
                <span className="inline-flex items-center gap-1 font-display text-[10px] font-black tracking-[0.16em] text-rose-400">
                    <Flame size={13} className="text-amber-400" />
                    BOSS RUSH
                </span>
                <span className="h-3 w-[1px] bg-rose-500/40" />
                <span className="font-hud text-[11px] font-bold text-amber-200 tracking-wider">
                    BOSS {stageNumber}/{status.totalStages}
                </span>
                <span className="h-3 w-[1px] bg-rose-500/40" />
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-cyan-300 tabular-nums">
                    <Timer size={12} className="text-cyan-400" />
                    {formatBossRushTime(status.elapsedMs)}
                </span>
            </div>

            {/* Interlude WARNING Banner with Next Commander Portrait */}
            {status.inInterlude && !status.completed && (
                <div
                    data-testid="boss-rush-interlude"
                    className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center px-6 animate-in fade-in zoom-in-95 duration-200"
                >
                    <div className="w-full max-w-lg bg-[#090617]/92 border-2 border-rose-500/80 rounded-2xl p-4 md:p-5 backdrop-blur-md shadow-[0_0_40px_rgba(244,63,94,0.45)]">
                        <div className="flex items-center justify-between gap-2 mb-3 pb-2 border-b border-rose-500/30">
                            <div className="flex items-center gap-2 text-rose-400 font-display text-xs md:text-sm font-black tracking-[0.22em]">
                                <ShieldAlert size={18} className="animate-pulse text-rose-400" />
                                <span>WARNING — INCOMING BOSS</span>
                            </div>
                            <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/60 font-hud text-[10px] font-bold text-rose-200 tracking-widest">
                                STAGE {stageNumber} / {status.totalStages}
                            </span>
                        </div>

                        <div className="flex items-center gap-4">
                            <CommanderPortrait
                                bossName={status.stageName}
                                level={status.sector}
                                size="md"
                                critical
                            />
                            <div className="flex-1 min-w-0 text-left">
                                <p className="font-hud text-[10px] text-amber-300/90 uppercase tracking-[0.22em] mb-0.5">
                                    {commander.callsign} • SECTOR {status.sector}
                                </p>
                                <h3 className="font-display text-xl md:text-2xl font-black text-white tracking-[0.14em] truncate drop-shadow-[0_0_12px_rgba(244,63,94,0.6)]">
                                    {status.stageName}
                                </h3>
                                {status.recoveryNote && (
                                    <div className="mt-1.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/50 text-emerald-300 font-hud text-[10px] font-bold tracking-wider">
                                        <Sparkles size={11} />
                                        <span>{status.recoveryNote}</span>
                                    </div>
                                )}
                            </div>
                            <div className="text-right shrink-0">
                                <div className="font-hud text-[9px] text-rose-300/80 tracking-widest uppercase">
                                    ETA
                                </div>
                                <div className="font-display text-xl font-black text-amber-300 tabular-nums">
                                    {countdownSec}s
                                </div>
                            </div>
                        </div>

                        <div className="mt-3 h-1.5 w-full bg-slate-900/90 rounded-full overflow-hidden border border-rose-500/30">
                            <div
                                className="h-full bg-gradient-to-r from-rose-500 via-amber-400 to-yellow-300 transition-all duration-75"
                                style={{ width: `${progressPct}%` }}
                            />
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};
