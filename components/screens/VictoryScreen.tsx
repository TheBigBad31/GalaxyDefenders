import React, { useState, useEffect, useRef } from 'react';
import { Trophy, RotateCcw, Home, Timer, Flame } from 'lucide-react';
import { GameMode } from '../../types';
import { formatBossRushTime } from '../../systems/bossRush';
import type { GamepadNavEvent } from '../../App';

interface VictoryScreenProps {
    score: number;
    level: number;
    gameMode?: GameMode;
    elapsedMs?: number;
    bossesDefeated?: number;
    onRestart: () => void;
    onMainMenu: () => void;
    gamepadEvent?: GamepadNavEvent | null;
}

export const VictoryScreen: React.FC<VictoryScreenProps> = ({
    score,
    level,
    gameMode = 'ARCADE',
    elapsedMs,
    bossesDefeated,
    onRestart,
    onMainMenu,
    gamepadEvent,
}) => {
    const [focusedIndex, setFocusedIndex] = useState(0); // 0: REJOUER, 1: MENU
    const lastSeqRef = useRef<number>(gamepadEvent?.seq ?? 0);

    useEffect(() => {
        if (!gamepadEvent || gamepadEvent.seq === lastSeqRef.current) return;
        lastSeqRef.current = gamepadEvent.seq;
        const { navX, navY, confirm, cancel } = gamepadEvent.actions;

        if (cancel) {
            onMainMenu();
            return;
        }
        if (confirm) {
            if (focusedIndex === 0) onRestart();
            else onMainMenu();
            return;
        }
        if (navX !== 0 || navY !== 0) {
            setFocusedIndex(prev => (prev === 0 ? 1 : 0));
        }
    }, [gamepadEvent, focusedIndex, onRestart, onMainMenu]);

    return (
    <div className="absolute inset-0 bg-[#05020f] z-20 flex flex-col items-center justify-center p-8 overflow-hidden">
        {/* Key Art Atmospheric Backdrop */}
        <img
            src="/assets/ui/victory_keyart.jpg"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover opacity-80 select-none pointer-events-none"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#05020f]/75 via-[#05020f]/50 to-[#05020f]/90 pointer-events-none" />

        <div className="relative z-10 flex flex-col items-center text-center">
            <Trophy size={64} className="text-amber-400 mb-4 drop-shadow-[0_0_24px_rgba(250,204,21,0.65)] animate-bounce" />
            <h2 className="font-display text-5xl md:text-6xl font-black tracking-[0.18em] text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-white to-cyan-300 drop-shadow-[0_0_24px_rgba(251,191,36,0.55)] mb-2">
                VICTORY
            </h2>
            <p className="text-cyan-300/90 font-hud text-xs font-bold tracking-[0.34em] uppercase mb-8 drop-shadow-[0_0_8px_rgba(34,211,238,0.5)]">
                {gameMode === 'BOSS_RUSH'
                    ? `BOSS RUSH COMPLETED • ${bossesDefeated ?? 5} BOSSES DEFEATED`
                    : `GALAXY SECTOR ${level} SECURED`}
            </p>

            <div className="bg-[#090617]/85 border border-amber-400/45 rounded-2xl px-10 py-6 text-center mb-8 backdrop-blur-md shadow-[0_0_32px_rgba(250,204,21,0.2)] flex items-center gap-8">
                <div>
                    <div className="font-hud text-xs text-slate-300 uppercase tracking-[0.25em] mb-1">
                        {gameMode === 'BOSS_RUSH' ? 'Boss Rush Score' : 'Final Score'}
                    </div>
                    <div className="text-4xl font-display font-black text-emerald-400 tracking-wider drop-shadow-[0_0_12px_rgba(52,211,153,0.45)]">
                        {score.toString().padStart(6, '0')}
                    </div>
                </div>
                {gameMode === 'BOSS_RUSH' && elapsedMs !== undefined && (
                    <div className="pl-8 border-l border-amber-400/30">
                        <div className="font-hud text-xs text-rose-300 uppercase tracking-[0.25em] mb-1 flex items-center justify-center gap-1.5">
                            <Timer size={13} className="text-amber-300" />
                            <span>Clear Time</span>
                        </div>
                        <div className="text-4xl font-display font-black text-amber-300 tracking-wider tabular-nums drop-shadow-[0_0_12px_rgba(251,191,36,0.45)]">
                            {formatBossRushTime(elapsedMs)}
                        </div>
                    </div>
                )}
            </div>

            {gameMode === 'BOSS_RUSH' && (
                <div className="mb-6 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-rose-500/20 border border-rose-400/70 text-rose-200 font-hud text-xs font-bold tracking-[0.2em]">
                    <Flame size={14} className="text-amber-400" />
                    <span>GAUNTLET MASTERED</span>
                </div>
            )}

            <div className="flex gap-4">
                <button
                    onClick={onRestart}
                    onMouseEnter={() => setFocusedIndex(0)}
                    className={`flex items-center gap-2 px-7 py-3.5 rounded-xl border border-cyan-300/80 bg-gradient-to-r from-cyan-500 via-sky-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-display font-extrabold tracking-[0.16em] text-sm transition-transform duration-200 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
                        focusedIndex === 0 ? 'scale-105 ring-2 ring-cyan-300 shadow-[0_0_24px_rgba(34,211,238,0.45)]' : 'opacity-85'
                    }`}
                >
                    <RotateCcw size={18} />
                    REJOUER
                </button>
                <button
                    onClick={onMainMenu}
                    onMouseEnter={() => setFocusedIndex(1)}
                    className={`flex items-center gap-2 px-7 py-3.5 rounded-xl border border-slate-500/70 bg-[#0c081d]/90 hover:bg-[#161030] text-slate-200 font-display font-extrabold tracking-[0.16em] text-sm transition-transform duration-200 hover:scale-105 backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
                        focusedIndex === 1 ? 'scale-105 ring-2 ring-cyan-300 shadow-[0_0_20px_rgba(34,211,238,0.3)]' : 'opacity-85'
                    }`}
                >
                    <Home size={18} />
                    MENU
                </button>
            </div>

            <div className="mt-6 text-xs font-hud text-cyan-300/75 animate-pulse tracking-[0.2em]">
                ► SPACE / ○ MENU • [←/→] / STICK NAVIGATE • ✕ VALIDER
            </div>
        </div>
    </div>
    );
};
