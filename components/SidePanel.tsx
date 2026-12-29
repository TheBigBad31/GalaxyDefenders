import React from 'react';
import { Component, Terminal, Volume2, Volume1, VolumeX, Cpu, Pause, Play, HelpCircle } from 'lucide-react';
import { ShipBlueprint } from './ShipBlueprint';
import { GameState, PlayerStats, ShipConfig } from '../types';
import { UserProfile, authService } from '../services/authService';
import { PlayerProfileBadge } from './ui/PlayerProfileBadge';
import { ComboState } from '../systems/combo';

interface SidePanelProps {
    playerStats: PlayerStats;
    score: number;
    combo?: ComboState;
    level: number;
    hp: number;
    maxHp: number;
    shieldEnergy: number;
    missileProgress: number;
    volumeLevel: number;
    onCheat: () => void;
    onToggleVolume: () => void;
    selectedShip?: ShipConfig;
    gameState?: GameState;
    onTogglePause?: () => void;
    onOpenHelp?: () => void;
    user?: UserProfile;
    shipId?: string;
}

export const SidePanel: React.FC<SidePanelProps> = ({
    playerStats, score, combo, level, hp, maxHp, shieldEnergy, missileProgress,
    volumeLevel, onCheat, onToggleVolume, selectedShip, gameState, onTogglePause, onOpenHelp, user, shipId
}) => {
    const currentUser = user || authService.getCurrentUser();
    
    const getVolumeIcon = () => {
        switch(volumeLevel) {
            case 2: return <Volume2 className="text-cyan-400 group-hover:text-cyan-300 drop-shadow-[0_0_5px_cyan]" size={16} />;
            case 1: return <Volume1 className="text-cyan-400/70 group-hover:text-cyan-300" size={16} />;
            default: return <VolumeX className="text-red-400 group-hover:text-red-300 drop-shadow-[0_0_5px_red]" size={16} />;
        }
    };

    return (
        <div id="ship-panel" className="w-[290px] lg:w-[270px] bg-[#070512]/92 backdrop-blur-xl border border-cyan-500/40 rounded-xl overflow-hidden shadow-[0_0_32px_rgba(34,211,238,0.16)] flex flex-col z-20 lg:self-stretch max-h-[calc(100vh-1.5rem)] shrink-0">
            {/* Top Pilot Profile Header */}
            <div className="bg-[#0c081d]/95 p-2.5 border-b border-cyan-500/25 flex justify-between items-center">
                <PlayerProfileBadge user={currentUser} compact={false} />
            </div>

            {/* Main HUD Component */}
            <div className="flex-1 overflow-hidden">
                <ShipBlueprint 
                    stats={playerStats} 
                    score={score}
                    level={level}
                    hp={hp}
                    maxHp={maxHp}
                    shieldEnergy={shieldEnergy}
                    maxShieldEnergy={selectedShip?.maxShieldEnergy ?? 100}
                    missileProgress={missileProgress}
                    selectedShip={selectedShip}
                    shipId={shipId}
                />
            </div>
            {combo && combo.count > 0 && (
                <div className="mx-2 mb-1.5 px-2.5 py-1.5 bg-[#0c081d] border border-amber-400/50 rounded-lg flex items-center justify-between gap-2 shadow-[0_0_12px_rgba(250,204,21,0.18)]">
                    <span className="font-display text-[10px] font-bold text-amber-300 tracking-wider">
                        COMBO x{combo.multiplier} ({combo.count})
                    </span>
                    <div className="flex-1 h-1.5 bg-slate-900 rounded-full overflow-hidden">
                        <div
                            className="h-full bg-gradient-to-r from-amber-400 to-yellow-300 transition-all duration-75"
                            style={{ width: `${Math.round((combo.timer / combo.maxTimer) * 100)}%` }}
                        />
                    </div>
                </div>
            )}
            
            {/* Footer / Utility Panel */}
            <div className="bg-[#0c081d]/95 p-3 border-t border-cyan-500/25 flex justify-between items-center text-[10px] font-hud text-cyan-300/80">
                <div className="flex items-center gap-2">
                    <Cpu size={14} className="text-cyan-400 animate-pulse"/>
                    <span className="tracking-widest font-bold">CORE ONLINE</span>
                </div>
                
                <div className="flex gap-1.5">
                    {onTogglePause && (gameState === GameState.PLAYING || gameState === GameState.PAUSED) && (
                        <button
                            onClick={onTogglePause}
                            aria-label={gameState === GameState.PAUSED ? "Reprendre" : "Pause"}
                            className="p-1.5 rounded-lg bg-[#120d26] hover:bg-[#1b1438] transition-colors border border-cyan-500/40 hover:border-cyan-300 text-cyan-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                            title={gameState === GameState.PAUSED ? "Reprendre [P]" : "Pause [P]"}
                        >
                            {gameState === GameState.PAUSED ? <Play size={14} /> : <Pause size={14} />}
                        </button>
                    )}

                    {onOpenHelp && (
                        <button
                            onClick={onOpenHelp}
                            aria-label="Codex / Aide"
                            className="p-1.5 rounded-lg bg-[#120d26] hover:bg-[#1b1438] transition-colors border border-cyan-500/40 hover:border-cyan-300 text-cyan-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                            title="Codex / Aide"
                        >
                            <HelpCircle size={14} />
                        </button>
                    )}

                    <button 
                        onClick={onCheat}
                        aria-label="Spawn Random Powerup"
                        className="p-1.5 rounded-lg bg-[#120d26] hover:bg-[#1b1438] transition-colors group flex items-center gap-2 border border-amber-500/45 hover:border-amber-300 text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                        title="Spawn Random Powerup"
                    >
                        <Terminal size={14} />
                    </button>

                    <button 
                        onClick={onToggleVolume}
                        aria-label="Toggle Volume"
                        className="p-1.5 px-2.5 rounded-lg bg-[#120d26] hover:bg-[#1b1438] transition-colors group flex items-center gap-1.5 border border-cyan-500/40 hover:border-cyan-300 text-cyan-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                        title="Toggle Volume"
                    >
                        {getVolumeIcon()}
                        <span className="font-bold tracking-wider text-[10px]">AUDIO</span>
                    </button>
                </div>
            </div>
        </div>
    );
};
