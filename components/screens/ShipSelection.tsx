import React, { useState, useEffect, useRef } from 'react';
import { CheckCircle, Trophy, Flame, Sparkles } from 'lucide-react';
import { GameMode, ShipConfig } from '../../types';
import { highScoreService } from '../../services/highScoreService';
import { PilotPortrait } from '../ui/PilotPortrait';
import type { GamepadNavEvent } from '../../App';

interface ShipSelectionProps {
    ships: ShipConfig[];
    gameMode: GameMode;
    onSelectMode: (mode: GameMode) => void;
    onSelect: (ship: ShipConfig) => void;
    onCancel?: () => void;
    gamepadEvent?: GamepadNavEvent | null;
    disabled?: boolean;
}

export const ShipSelection: React.FC<ShipSelectionProps> = ({
    ships,
    gameMode,
    onSelectMode,
    onSelect,
    onCancel,
    gamepadEvent,
    disabled = false,
}) => {
    const [selectedIndex, setSelectedIndex] = useState(0);
    const lastSeqRef = useRef<number>(gamepadEvent?.seq ?? 0);

    useEffect(() => {
        if (!gamepadEvent || gamepadEvent.seq === lastSeqRef.current) return;
        lastSeqRef.current = gamepadEvent.seq;
        const { navX, navY, confirm, cancel, prevTab, nextTab } = gamepadEvent.actions;
        const cols = 3;

        if (prevTab || nextTab) {
            onSelectMode(gameMode === 'ARCADE' ? 'BOSS_RUSH' : 'ARCADE');
            return;
        }
        if (cancel) {
            onCancel?.();
            return;
        }
        if (confirm && ships[selectedIndex]) {
            onSelect(ships[selectedIndex]);
            return;
        }
        if (navX > 0) {
            setSelectedIndex(prev => (prev + 1) % ships.length);
        } else if (navX < 0) {
            setSelectedIndex(prev => (prev - 1 + ships.length) % ships.length);
        } else if (navY > 0) {
            setSelectedIndex(prev => (prev + cols < ships.length ? prev + cols : prev % cols));
        } else if (navY < 0) {
            setSelectedIndex(prev => {
                if (prev - cols >= 0) return prev - cols;
                const col = prev % cols;
                const lastRowStart = Math.floor((ships.length - 1) / cols) * cols;
                return Math.min(lastRowStart + col, ships.length - 1);
            });
        }
    }, [gamepadEvent, ships, selectedIndex, gameMode, onSelectMode, onSelect, onCancel]);

    useEffect(() => {
        if (disabled) return;
        const cols = 3;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Tab') {
                e.preventDefault();
                onSelectMode(gameMode === 'ARCADE' ? 'BOSS_RUSH' : 'ARCADE');
                return;
            }
            if (e.key === '1') {
                e.preventDefault();
                onSelectMode('ARCADE');
                return;
            }
            if (e.key === '2') {
                e.preventDefault();
                onSelectMode('BOSS_RUSH');
                return;
            }
            if (e.key === 'Escape') {
                e.preventDefault();
                onCancel?.();
                return;
            }
            if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
                e.preventDefault();
                setSelectedIndex(prev => (prev + 1) % ships.length);
            } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A' || e.key === 'q' || e.key === 'Q') {
                e.preventDefault();
                setSelectedIndex(prev => (prev - 1 + ships.length) % ships.length);
            } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
                e.preventDefault();
                setSelectedIndex(prev => (prev + cols < ships.length ? prev + cols : prev % cols));
            } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === 'z' || e.key === 'Z') {
                e.preventDefault();
                setSelectedIndex(prev => {
                    if (prev - cols >= 0) return prev - cols;
                    const col = prev % cols;
                    const lastRowStart = Math.floor((ships.length - 1) / cols) * cols;
                    return Math.min(lastRowStart + col, ships.length - 1);
                });
            } else if (e.key === 'Enter' || e.code === 'Space') {
                e.preventDefault();
                if (ships[selectedIndex]) {
                    onSelect(ships[selectedIndex]);
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [ships, selectedIndex, gameMode, onSelectMode, onSelect, onCancel, disabled]);

    return (
    <div className="absolute inset-0 bg-[#05020f]/95 z-20 flex flex-col items-center justify-center p-4 lg:p-6 overflow-y-auto backdrop-blur-lg">
        <div className="text-center mb-4">
            <h2 className="font-display text-3xl md:text-4xl font-black mb-1 text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-white to-amber-300 tracking-[0.18em] drop-shadow-[0_0_16px_rgba(34,211,238,0.45)]">
                SELECT YOUR SHIP
            </h2>
            <p className="text-xs text-cyan-400/80 font-hud tracking-[0.3em] uppercase mb-3">PILOT ARCHETYPE & WEAPON SYSTEM</p>

            {/* Synchronized Mode Toggle */}
            <div
                role="radiogroup"
                aria-label="Game Mode"
                className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-[#090617]/90 border border-cyan-500/35 backdrop-blur-md shadow-lg"
            >
                <button
                    type="button"
                    role="radio"
                    aria-checked={gameMode === 'ARCADE'}
                    onClick={() => onSelectMode('ARCADE')}
                    className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg font-display text-[11px] font-extrabold tracking-[0.16em] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
                        gameMode === 'ARCADE'
                            ? 'bg-gradient-to-r from-cyan-500/90 to-blue-600/90 text-white border border-cyan-300/80 shadow-[0_0_16px_rgba(34,211,238,0.4)]'
                            : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                >
                    <Sparkles size={13} />
                    <span>ARCADE</span>
                </button>
                <button
                    type="button"
                    role="radio"
                    aria-checked={gameMode === 'BOSS_RUSH'}
                    onClick={() => onSelectMode('BOSS_RUSH')}
                    className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg font-display text-[11px] font-extrabold tracking-[0.16em] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 ${
                        gameMode === 'BOSS_RUSH'
                            ? 'bg-gradient-to-r from-rose-600/95 via-red-600/95 to-amber-600/90 text-white border border-rose-300/80 shadow-[0_0_18px_rgba(244,63,94,0.45)]'
                            : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                >
                    <Flame size={13} />
                    <span>BOSS RUSH</span>
                </button>
            </div>
        </div>

        <div className="grid grid-cols-3 gap-4 w-full max-w-3xl">
            {ships.map((ship, idx) => {
                const hdShipSrc = `/assets/ships/ship_${ship.id.toLowerCase()}.png`;
                const isSelected = idx === selectedIndex;
                const bestRecord = highScoreService.getBestForShip(ship.id);
                return (
                    <button
                        key={ship.id}
                        onClick={() => onSelect(ship)}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        className={`
                            relative p-4 rounded-xl border flex flex-col items-center gap-2.5 transition-transform duration-200 group
                            backdrop-blur-md shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300
                            ${isSelected
                                ? 'bg-[#120d26]/95 scale-[1.03] border-cyan-400 ring-1 ring-cyan-400/60 shadow-[0_0_28px_rgba(34,211,238,0.28)]'
                                : 'bg-[#090617]/90 border-slate-800 hover:bg-[#120d26]/90 hover:scale-[1.03] hover:border-cyan-400/70'
                            }
                        `}
                    >
                        {/* Pilot Portrait Badge (top-left) */}
                        <div className="absolute top-3 left-3 z-20">
                            <PilotPortrait shipId={ship.id} size="sm" label={ship.name} />
                        </div>

                        {/* HD 512x512 Option B Maîtrisée Ship Sprite */}
                        <div className="w-24 h-24 flex items-center justify-center relative">
                            <div className="absolute inset-1 bg-cyan-500/10 rounded-full blur-xl group-hover:bg-cyan-400/20 transition-opacity" />
                            <img
                                src={hdShipSrc}
                                alt={ship.name}
                                className="w-24 h-24 object-contain relative z-10 drop-shadow-[0_0_14px_rgba(34,211,238,0.3)] transition-transform duration-200 group-hover:scale-110"
                            />
                        </div>

                        <div className="text-center w-full">
                            <h3 className={`font-display font-black text-lg tracking-wider ${ship.color}`}>
                                {ship.name}
                            </h3>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em] mb-1.5 border-b border-slate-800 pb-1 font-hud">
                                {ship.role}
                            </p>
                            <p className="text-[11px] text-slate-300 leading-snug h-11 px-1 font-hud">
                                {ship.description}
                            </p>
                            <div className="mt-2 pt-2 border-t border-slate-800/90 flex items-center justify-between text-[10px] font-hud">
                                <span className="flex items-center gap-1 text-amber-300 font-bold">
                                    <Trophy size={11} />
                                    {bestRecord ? bestRecord.score.toString().padStart(6, '0') : '------'}
                                </span>
                                <span className="text-cyan-300 font-bold">
                                    SEC {bestRecord ? bestRecord.level : '-'}
                                </span>
                            </div>
                        </div>

                        <div className={`absolute top-3 right-3 transition-opacity ${isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
                            <CheckCircle size={18} className={ship.color} />
                        </div>
                    </button>
                );
            })}
        </div>

        <div className="mt-5 text-xs font-hud text-cyan-300/75 tracking-widest">
            ► [↑/↓/←/→] / STICK NAVIGATE • [TAB / L1-R1] MODE • ENTER / ✕ DEPLOY • ○ BACK
        </div>
    </div>
    );
};
