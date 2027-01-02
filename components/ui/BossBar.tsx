import React from 'react';
import { BossStatus } from '../../types';
import { Shield, ShieldAlert } from 'lucide-react';
import { CommanderPortrait } from './CommanderPortrait';

export const BossBar: React.FC<{ status: BossStatus }> = ({ status }) => {
    if (!status.active) return <div className="h-[48px] mb-2 w-full invisible"></div>;

    const percent = Math.max(0, Math.min(100, (status.hp / status.maxHp) * 100));
    const phase = status.phase ?? (percent <= 30 ? 3 : percent <= 65 ? 2 : 1);
    const isPhase3 = phase === 3;
    const isPhase2 = phase === 2;
    const hasModules = (status.totalModules ?? 0) > 0;

    const phaseBadge = isPhase3
        ? { label: 'P3 CRITIQUE', cls: 'bg-red-600/90 text-white border-white/70 animate-pulse' }
        : isPhase2
        ? { label: 'P2 SURCHARGE', cls: 'bg-amber-500/25 text-amber-300 border-amber-400/70' }
        : { label: 'P1', cls: 'bg-rose-500/20 text-rose-200 border-rose-400/50' };

    const barGradient = isPhase3
        ? 'bg-red-600 shadow-[0_0_20px_#ef4444] animate-pulse'
        : isPhase2
        ? 'bg-gradient-to-r from-rose-700 via-amber-500 to-yellow-300'
        : 'bg-gradient-to-r from-red-800 via-red-500 to-amber-400';

    return (
        <div className="w-full mb-2 animate-in fade-in slide-in-from-top-4 duration-500 h-[48px] z-30 flex items-center gap-2.5">
            <CommanderPortrait bossName={status.name} size="sm" critical={isPhase3} />
            <div className="flex-1 min-w-0">
                <div className="flex justify-between items-end mb-1 px-1 gap-2">
                    <div className={`font-display flex items-center gap-2 min-w-0 ${isPhase3 ? 'text-rose-300' : 'text-red-400'} font-black tracking-[0.18em] text-xs drop-shadow-[0_0_10px_rgba(239,68,68,0.8)]`}>
                        <ShieldAlert size={16} className={`shrink-0 ${isPhase3 ? 'animate-pulse text-white' : ''}`} />
                        <span className="truncate">WARNING — {status.name || 'TARGET BOSS'}</span>
                        <span className={`px-1.5 py-0.5 text-[10px] font-hud font-bold tracking-wider rounded border shrink-0 ${phaseBadge.cls}`}>
                            {phaseBadge.label}
                        </span>
                    </div>
                    <div className="flex items-center gap-2.5 text-xs font-hud font-bold shrink-0">
                        {status.shieldProtected && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/70 text-sky-300 text-[10px] tracking-wider">
                                <Shield size={11} />
                                SHIELD
                            </span>
                        )}
                        {hasModules && (
                            <span className="text-amber-200/90 text-[11px] tracking-wider">
                                MODULES {status.activeModules}/{status.totalModules}
                            </span>
                        )}
                        <span className="text-rose-200">
                            {Math.ceil(status.hp)} / {status.maxHp} HP
                        </span>
                    </div>
                </div>

                <div className="relative h-5 bg-[#090617]/95 border border-rose-500/80 rounded-md skew-x-[-12deg] overflow-hidden shadow-[0_0_24px_rgba(239,68,68,0.45)]">
                    {/* Background Grid */}
                    <div className="absolute inset-0 bg-[linear-gradient(45deg,transparent_25%,rgba(255,0,0,0.15)_25%,rgba(255,0,0,0.15)_50%,transparent_50%,transparent_75%,rgba(255,0,0,0.15)_75%,rgba(255,0,0,0.15)_100%)] bg-[length:12px_12px]" />

                    {/* Bar */}
                    <div
                        className={`h-full transition-all duration-200 ease-out relative ${barGradient}`}
                        style={{ width: `${percent}%` }}
                    >
                        {/* Gloss */}
                        <div className="absolute top-0 left-0 right-0 h-[40%] bg-white/30" />

                        {/* Scanline */}
                        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_50%,rgba(0,0,0,0.4)_50%)] bg-[length:100%_4px]" />
                    </div>

                    {/* Phase threshold vertical markers (30% & 65%) */}
                    <div
                        className="absolute top-0 bottom-0 w-[2px] bg-white/75 pointer-events-none z-10"
                        style={{ left: '30%' }}
                        title="Phase 3 threshold (30%)"
                    />
                    <div
                        className="absolute top-0 bottom-0 w-[2px] bg-amber-300/80 pointer-events-none z-10"
                        style={{ left: '65%' }}
                        title="Phase 2 threshold (65%)"
                    />
                </div>
            </div>
        </div>
    );
};
