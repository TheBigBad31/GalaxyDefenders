import React, { useState, useEffect, useRef } from 'react';
import { HelpCircle, Gamepad2, Play, Trophy, X, Flame, Sparkles } from 'lucide-react';
import { GameMode } from '../../types';
import { UserProfile, authService } from '../../services/authService';
import { highScoreService, HighScoreEntry, LeaderboardSource } from '../../services/highScoreService';
import { PlayerProfileBadge } from '../ui/PlayerProfileBadge';
import { GoogleLoginButton } from '../ui/GoogleLoginButton';
import { PilotPortrait } from '../ui/PilotPortrait';
import { GamepadModel } from '../../systems/input';
import type { GamepadNavEvent } from '../../App';

interface MainMenuProps {
    gameMode: GameMode;
    onSelectMode: (mode: GameMode) => void;
    onStart: () => void;
    onHelp: () => void;
    gamepadConnected: boolean;
    gamepadModel?: GamepadModel;
    gamepadEvent?: GamepadNavEvent | null;
    user?: UserProfile;
}

const getControllerLabel = (model?: GamepadModel): string => {
    if (model === 'DUALSENSE') return 'DUALSENSE CONNECTED';
    if (model === 'DUALSHOCK4') return 'DUALSHOCK 4 CONNECTED';
    return 'CONTROLLER CONNECTED';
};

export const MainMenu: React.FC<MainMenuProps> = ({
    gameMode,
    onSelectMode,
    onStart,
    onHelp,
    gamepadConnected,
    gamepadModel,
    gamepadEvent,
    user,
}) => {
    const currentUser = user || authService.getCurrentUser();
    const [showHallOfFame, setShowHallOfFame] = useState(false);
    const [focusedIndex, setFocusedIndex] = useState(0); // 0: PLAY, 1: DATABASE, 2: HALL OF FAME
    const [leaderboardEntries, setLeaderboardEntries] = useState<HighScoreEntry[]>([]);
    const [leaderboardSource, setLeaderboardSource] = useState<LeaderboardSource>('local');
    const [isSyncingLeaderboard, setIsSyncingLeaderboard] = useState(false);
    const lastSeqRef = useRef<number>(gamepadEvent?.seq ?? 0);

    useEffect(() => {
        if (!showHallOfFame) return;
        let cancelled = false;
        setLeaderboardEntries(highScoreService.getTop10());
        setLeaderboardSource('local');
        setIsSyncingLeaderboard(true);

        void highScoreService
            .fetchLeaderboard('arcade')
            .then((res) => {
                if (cancelled) return;
                setLeaderboardEntries(res.top10);
                setLeaderboardSource(res.source);
            })
            .finally(() => {
                if (!cancelled) setIsSyncingLeaderboard(false);
            });

        return () => {
            cancelled = true;
        };
    }, [showHallOfFame]);

    const top10 = leaderboardEntries;

    const toggleMode = () => {
        onSelectMode(gameMode === 'ARCADE' ? 'BOSS_RUSH' : 'ARCADE');
    };

    useEffect(() => {
        if (!gamepadEvent || gamepadEvent.seq === lastSeqRef.current) return;
        lastSeqRef.current = gamepadEvent.seq;
        const { confirm, cancel, pause, prevTab, nextTab, navX, navY } = gamepadEvent.actions;

        if (showHallOfFame) {
            if (cancel || confirm) {
                setShowHallOfFame(false);
            }
            return;
        }

        if (prevTab || nextTab) {
            toggleMode();
            return;
        }

        if (pause) {
            onStart();
            return;
        }

        if (focusedIndex === 0 && navX !== 0) {
            onSelectMode(navX > 0 ? 'BOSS_RUSH' : 'ARCADE');
            return;
        }

        if (navY > 0 || navX > 0) {
            setFocusedIndex((prev) => (prev + 1) % 3);
        } else if (navY < 0 || navX < 0) {
            setFocusedIndex((prev) => (prev - 1 + 3) % 3);
        } else if (confirm) {
            if (focusedIndex === 0) onStart();
            else if (focusedIndex === 1) onHelp();
            else if (focusedIndex === 2) setShowHallOfFame(true);
        }
    }, [gamepadEvent, showHallOfFame, focusedIndex, gameMode, onSelectMode, onStart, onHelp]);

    useEffect(() => {
        if (showHallOfFame) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A' || e.key === 'q' || e.key === 'Q') {
                e.preventDefault();
                onSelectMode('ARCADE');
            } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
                e.preventDefault();
                onSelectMode('BOSS_RUSH');
            } else if (e.key === 'Tab') {
                e.preventDefault();
                onSelectMode(gameMode === 'ARCADE' ? 'BOSS_RUSH' : 'ARCADE');
            } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
                e.preventDefault();
                setFocusedIndex((prev) => (prev + 1) % 3);
            } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === 'z' || e.key === 'Z') {
                e.preventDefault();
                setFocusedIndex((prev) => (prev - 1 + 3) % 3);
            } else if (e.key === 'Enter') {
                e.preventDefault();
                if (focusedIndex === 0) onStart();
                else if (focusedIndex === 1) onHelp();
                else if (focusedIndex === 2) setShowHallOfFame(true);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [showHallOfFame, focusedIndex, gameMode, onSelectMode, onStart, onHelp]);

    return (
        <div className="absolute inset-0 bg-[#05020f] flex flex-col items-center justify-center z-10 overflow-hidden">
            {/* Option B Maîtrisée Key Art Backdrop */}
            <img
                src="/assets/ui/menu_keyart.jpg"
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover opacity-85 select-none pointer-events-none"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#05020f]/70 via-[#05020f]/45 to-[#05020f]/85 pointer-events-none" />

            {/* Top Bar with Pilot Profile Badge */}
            <div className="absolute top-6 right-6 z-20">
                <PlayerProfileBadge 
                    user={currentUser} 
                    onLoginClick={() => authService.promptGoogleAccountChooser()} 
                />
            </div>

            {/* Hero Emblem (BALI HD RGBA Sprite) */}
            <div className="relative mb-4 z-10">
                <div className="absolute inset-0 bg-amber-400/20 rounded-full blur-2xl animate-pulse" />
                <img
                    src="/assets/ships/ship_bali.png"
                    alt="Galaxy Defenders Flagship"
                    className="w-24 h-24 object-contain relative z-10 drop-shadow-[0_0_22px_rgba(245,197,66,0.55)]"
                />
            </div>

            {/* Title */}
            <h1 className="font-display text-5xl md:text-6xl font-black mb-1 text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-white to-amber-300 drop-shadow-[0_0_24px_rgba(34,211,238,0.55)] tracking-[0.14em] relative z-10 text-center px-4">
                GALAXY DEFENDERS
            </h1>
            <p className="font-hud text-cyan-300/90 mb-8 tracking-[0.34em] text-xs font-bold uppercase drop-shadow-[0_0_8px_rgba(34,211,238,0.6)] relative z-10">
                NEO-ARCADE SPACE SHOOTER
            </p>

            {/* Google Login Banner if Guest */}
            {currentUser.isGuest && (
                <div className="mb-4 relative z-10">
                    <GoogleLoginButton 
                        onClick={() => authService.promptGoogleAccountChooser()} 
                        text="SE CONNECTER AVEC GOOGLE"
                    />
                </div>
            )}

            {/* Game Mode Selector: ARCADE vs BOSS RUSH */}
            <div
                role="radiogroup"
                aria-label="Game Mode"
                className="mb-5 relative z-10 flex items-center gap-2 p-1.5 rounded-xl bg-[#090617]/90 border border-cyan-500/35 backdrop-blur-md shadow-xl"
            >
                <button
                    type="button"
                    role="radio"
                    aria-checked={gameMode === 'ARCADE'}
                    onClick={() => onSelectMode('ARCADE')}
                    className={`flex items-center gap-2 px-5 py-2 rounded-lg font-display text-xs font-extrabold tracking-[0.16em] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
                        gameMode === 'ARCADE'
                            ? 'bg-gradient-to-r from-cyan-500/90 to-blue-600/90 text-white border border-cyan-300/80 shadow-[0_0_20px_rgba(34,211,238,0.45)]'
                            : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
                    }`}
                >
                    <Sparkles size={14} className={gameMode === 'ARCADE' ? 'text-cyan-100' : 'text-cyan-400/70'} />
                    <span>ARCADE</span>
                </button>
                <button
                    type="button"
                    role="radio"
                    aria-checked={gameMode === 'BOSS_RUSH'}
                    onClick={() => onSelectMode('BOSS_RUSH')}
                    className={`flex items-center gap-2 px-5 py-2 rounded-lg font-display text-xs font-extrabold tracking-[0.16em] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 ${
                        gameMode === 'BOSS_RUSH'
                            ? 'bg-gradient-to-r from-rose-600/95 via-red-600/95 to-amber-600/90 text-white border border-rose-300/80 shadow-[0_0_22px_rgba(244,63,94,0.5)]'
                            : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
                    }`}
                >
                    <Flame size={14} className={gameMode === 'BOSS_RUSH' ? 'text-amber-200' : 'text-rose-400/80'} />
                    <span>BOSS RUSH</span>
                </button>
            </div>

            {/* Primary Action Button */}
            <button
                onClick={onStart}
                onMouseEnter={() => setFocusedIndex(0)}
                className={`group relative z-10 px-12 py-4 ${
                    gameMode === 'BOSS_RUSH'
                        ? 'bg-gradient-to-r from-rose-600 via-red-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 shadow-[0_0_32px_rgba(244,63,94,0.55)] border-rose-300/80 focus-visible:ring-rose-300'
                        : 'bg-gradient-to-r from-cyan-500 via-sky-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 shadow-[0_0_32px_rgba(34,211,238,0.5)] border-cyan-300/80 focus-visible:ring-cyan-300'
                } text-white font-display text-lg font-extrabold rounded-xl transition-transform duration-200 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#05020f] border flex items-center gap-3 ${
                    focusedIndex === 0 ? 'scale-105 ring-2 ring-cyan-300 ring-offset-2 ring-offset-[#05020f]' : ''
                }`}
            >
                <Play size={22} className="fill-white group-hover:translate-x-1 transition-transform" />
                <span className="tracking-[0.18em]">
                    {gameMode === 'BOSS_RUSH' ? 'LAUNCH BOSS RUSH' : 'ENGAGE MISSION'}
                </span>
            </button>

            {/* Secondary Action Buttons */}
            <div className="mt-4 flex items-center gap-3 relative z-10">
                <button
                    onClick={onHelp}
                    onMouseEnter={() => setFocusedIndex(1)}
                    className={`flex items-center gap-2 px-5 py-2.5 bg-[#0c081d]/85 hover:bg-[#140e2e] text-cyan-200 text-xs font-bold rounded-lg border border-cyan-500/40 hover:border-cyan-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 backdrop-blur-sm shadow-lg ${
                        focusedIndex === 1 ? 'border-cyan-300 ring-2 ring-cyan-400 scale-105' : ''
                    }`}
                >
                    <HelpCircle size={16} className="text-cyan-400" />
                    <span className="tracking-wider font-hud">DATABASE & HELP</span>
                </button>

                <button
                    onClick={() => setShowHallOfFame(true)}
                    onMouseEnter={() => setFocusedIndex(2)}
                    className={`flex items-center gap-2 px-5 py-2.5 bg-[#0c081d]/85 hover:bg-[#140e2e] text-amber-200 text-xs font-bold rounded-lg border border-amber-500/40 hover:border-amber-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 backdrop-blur-sm shadow-lg ${
                        focusedIndex === 2 ? 'border-amber-300 ring-2 ring-amber-400 scale-105' : ''
                    }`}
                >
                    <Trophy size={16} className="text-amber-400" />
                    <span className="tracking-wider font-hud">HALL OF FAME</span>
                </button>
            </div>

            {showHallOfFame && (
                <div className="absolute inset-0 bg-gray-950/95 z-30 flex items-center justify-center p-6 backdrop-blur-md">
                    <div className="w-full max-w-xl bg-gray-900/90 border-2 border-amber-500/40 rounded-2xl p-6 shadow-[0_0_40px_rgba(251,191,36,0.2)]">
                        <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-800">
                            <div className="flex items-center gap-2.5 flex-wrap">
                                <Trophy className="w-6 h-6 text-amber-400" />
                                <h2 className="text-xl font-black tracking-widest text-amber-300 font-mono">
                                    HALL OF FAME — TOP 10
                                </h2>
                                <span
                                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                                        isSyncingLeaderboard
                                            ? 'bg-cyan-500/10 border-cyan-500/40 text-cyan-300'
                                            : leaderboardSource === 'online'
                                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                            : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                                    }`}
                                >
                                    <span
                                        className={`w-1.5 h-1.5 rounded-full ${
                                            isSyncingLeaderboard
                                                ? 'bg-cyan-400 animate-pulse'
                                                : leaderboardSource === 'online'
                                                ? 'bg-emerald-400'
                                                : 'bg-amber-400'
                                        }`}
                                    />
                                    {isSyncingLeaderboard
                                        ? 'SYNC...'
                                        : leaderboardSource === 'online'
                                        ? 'ONLINE'
                                        : 'LOCAL'}
                                </span>
                            </div>
                            <button
                                onClick={() => setShowHallOfFame(false)}
                                className="p-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 hover:text-white transition-colors"
                                aria-label="Close Hall of Fame"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {top10.length === 0 ? (
                            <p className="text-center text-gray-400 font-mono text-sm py-8">
                                NO MISSION RECORDS YET. ENGAGE MISSION TO SET THE FIRST RECORD!
                            </p>
                        ) : (
                            <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
                                {top10.map((entry, idx) => (
                                    <div
                                        key={`${entry.pilotId}-${entry.date}-${idx}`}
                                        className={`flex items-center justify-between px-3 py-2 rounded-lg font-mono text-xs border ${
                                            idx === 0
                                                ? 'bg-amber-500/10 border-amber-400/50 text-amber-200'
                                                : 'bg-gray-950/70 border-gray-800/80 text-gray-200'
                                        }`}
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <span className={`w-6 font-black ${idx === 0 ? 'text-amber-400' : 'text-cyan-400'}`}>
                                                #{idx + 1}
                                            </span>
                                            <PilotPortrait shipId={entry.shipId} size="xs" label={entry.pilotName} />
                                            <span className="font-bold truncate max-w-[130px]">
                                                {entry.pilotName}
                                            </span>
                                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-800 text-cyan-300 uppercase">
                                                {entry.shipId}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-4 shrink-0">
                                            <span className="text-gray-400">SEC {entry.level}</span>
                                            {entry.maxCombo > 1 && (
                                                <span className="text-fuchsia-400">x{entry.maxCombo}</span>
                                            )}
                                            <span className="font-black text-green-400 w-16 text-right">
                                                {entry.score.toString().padStart(6, '0')}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Controls Summary */}
            <div className="mt-7 relative z-10 text-slate-300 text-xs font-hud grid grid-cols-2 gap-x-8 gap-y-2 text-center bg-[#090617]/85 px-6 py-3.5 rounded-xl border border-cyan-500/25 backdrop-blur-md">
                <span>ARROWS / WASD — Move</span>
                <span>SPACE — Fire</span>
                <span className="text-cyan-300 font-bold">HOLD SHIFT — DEFLECTOR</span>
                <span className="text-orange-300 font-bold">PRESS X — MISSILES</span>
            </div>

            {gamepadConnected && (
                <div className="absolute bottom-6 right-6 z-20 flex flex-col items-end gap-1 text-emerald-400 bg-emerald-950/80 px-4 py-2 rounded-xl border border-emerald-500/40 shadow-[0_0_15px_rgba(52,211,153,0.3)]">
                    <div className="flex items-center gap-2">
                        <Gamepad2 size={18} className="animate-pulse" />
                        <span className="text-[11px] font-mono font-bold tracking-wider">
                            {getControllerLabel(gamepadModel)}
                        </span>
                    </div>
                    <span className="text-[10px] font-mono text-emerald-300/80 tracking-wider">
                        L1/R1 Mode • ✕ Start
                    </span>
                </div>
            )}
        </div>
    );
};
