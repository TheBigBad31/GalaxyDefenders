import React, { useEffect, useRef, useState } from 'react';
import { Skull, Zap, RotateCcw, Trophy, Award } from 'lucide-react';
import { highScoreService, RecordScoreResult } from '../../services/highScoreService';
import { CommanderPortrait, resolveCommanderPortrait } from '../ui/CommanderPortrait';
import { PilotPortrait } from '../ui/PilotPortrait';
import type { GamepadNavEvent } from '../../App';

interface GameOverProps {
    score: number;
    level: number;
    taunt: string;
    onRestart: () => void;
    shipId?: string;
    pilotName?: string;
    pilotId?: string;
    maxCombo?: number;
    gamepadEvent?: GamepadNavEvent | null;
}

export const GameOver: React.FC<GameOverProps> = ({
    score,
    level,
    taunt,
    onRestart,
    shipId = 'VIPER',
    pilotName = 'GUEST PILOT',
    pilotId = 'guest_pilot',
    maxCombo = 1,
    gamepadEvent,
}) => {
    const [recordResult, setRecordResult] = useState<RecordScoreResult | null>(null);
    const recordedRef = useRef(false);
    const lastSeqRef = useRef<number>(gamepadEvent?.seq ?? 0);

    useEffect(() => {
        if (!gamepadEvent || gamepadEvent.seq === lastSeqRef.current) return;
        lastSeqRef.current = gamepadEvent.seq;
        const { confirm, cancel, pause } = gamepadEvent.actions;
        if (confirm || cancel || pause) {
            onRestart();
        }
    }, [gamepadEvent, onRestart]);

    useEffect(() => {
        if (recordedRef.current) return;
        recordedRef.current = true;
        const result = highScoreService.recordScore({
            score,
            level,
            shipId,
            pilotName,
            pilotId,
            maxCombo,
        });
        setRecordResult(result);

        // Sync score online in background for authenticated pilots (Google / SSO AppHub)
        void highScoreService.submitOnlineScore({
            score,
            level,
            shipId,
            pilotName,
            pilotId,
            maxCombo,
            isGuest: pilotId === 'guest_pilot',
        });
    }, [score, level, shipId, pilotName, pilotId, maxCombo]);

    const isNewRecord = Boolean(recordResult?.isNewGlobalRecord || recordResult?.isNewShipRecord);
    const commanderMeta = resolveCommanderPortrait({ level });

    return (
        <div className="absolute inset-0 bg-[#05020f] flex flex-col items-center justify-center z-10 p-6 md:p-8 text-center overflow-hidden">
            {/* Key Art Atmospheric Backdrop */}
            <img
                src="/assets/ui/gameover_keyart.jpg"
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover opacity-75 select-none pointer-events-none"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#05020f]/80 via-[#19040b]/65 to-[#05020f]/92 pointer-events-none" />

            <div className="relative z-10 flex flex-col items-center w-full max-w-xl">
                <Skull className="w-16 h-16 text-rose-500 mb-3 drop-shadow-[0_0_20px_rgba(244,63,94,0.65)] animate-bounce" />
                <h2 className="font-display text-4xl md:text-5xl font-black mb-1 text-transparent bg-clip-text bg-gradient-to-r from-rose-300 via-red-100 to-amber-300 tracking-[0.14em] drop-shadow-[0_0_24px_rgba(244,63,94,0.6)]">
                    MISSION FAILED
                </h2>
                <div className="flex items-center gap-2.5 mt-1 mb-2">
                    <PilotPortrait shipId={shipId} size="xs" label={pilotName} />
                    <p className="font-hud text-xs text-rose-200/85 uppercase tracking-[0.24em]">
                        {pilotName} · {shipId}
                    </p>
                </div>

                {isNewRecord && (
                    <div className="mt-1 mb-1 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-500/20 border border-amber-400 text-amber-300 text-xs font-hud font-extrabold tracking-widest shadow-[0_0_20px_rgba(251,191,36,0.45)] animate-pulse">
                        <Trophy className="w-4 h-4 text-amber-300" />
                        NEW RECORD!
                    </div>
                )}

                <div className="flex gap-6 md:gap-8 mt-3 mb-6 bg-[#090617]/80 border border-rose-500/30 rounded-xl px-6 py-3.5 backdrop-blur-md shadow-xl">
                    <div>
                        <p className="font-hud text-[10px] text-rose-300/90 uppercase tracking-[0.2em]">Final Score</p>
                        <p className="font-display text-2xl font-black text-white tracking-wider">
                            {score.toString().padStart(6, '0')}
                        </p>
                    </div>
                    <div>
                        <p className="font-hud text-[10px] text-cyan-300/90 uppercase tracking-[0.2em]">Waves Cleared</p>
                        <p className="font-display text-2xl font-black text-white">{level}</p>
                    </div>
                    {recordResult?.rank !== null && recordResult?.rank !== undefined && (
                        <div>
                            <p className="font-hud text-[10px] text-amber-300/90 uppercase tracking-[0.2em]">Hall of Fame</p>
                            <p className="font-display text-2xl font-black text-amber-300 flex items-center justify-center gap-1">
                                <Award className="w-5 h-5" /> #{recordResult.rank}
                            </p>
                        </div>
                    )}
                </div>

                {/* Incoming Alien Transmission with Holographic Commander Portrait */}
                <div className="mb-6 p-4 md:p-5 bg-[#090617]/88 border border-rose-500/50 border-l-4 border-l-rose-500 rounded-xl w-full shadow-[0_0_28px_rgba(244,63,94,0.2)] backdrop-blur-md flex items-center gap-4 text-left">
                    <CommanderPortrait level={level} size="md" critical />
                    <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                            <div className="flex items-center gap-1.5">
                                <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                <p className="font-hud text-[10px] text-rose-400 font-bold uppercase tracking-[0.2em]">
                                    Incoming Alien Transmission
                                </p>
                            </div>
                            <span className="font-hud text-[9px] px-1.5 py-0.5 rounded bg-rose-950/80 border border-rose-500/40 text-rose-300 tracking-wider shrink-0">
                                {commanderMeta.callsign}
                            </span>
                        </div>
                        <p className="font-hud text-sm md:text-base italic text-amber-200 leading-relaxed">
                            {taunt ? `"${taunt}"` : 'Decoding signal...'}
                        </p>
                    </div>
                </div>

                <button
                    onClick={onRestart}
                    className="flex items-center gap-2.5 px-9 py-3.5 bg-gradient-to-r from-rose-600 via-red-600 to-rose-700 hover:from-rose-500 hover:to-red-500 text-white font-display text-base font-extrabold tracking-[0.16em] rounded-xl transition-transform duration-200 hover:scale-105 border border-rose-300/70 ring-2 ring-rose-400/60 shadow-[0_0_28px_rgba(244,63,94,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
                >
                    <RotateCcw className="w-5 h-5" /> REBOOT SYSTEMS
                </button>
                <div className="mt-4 text-xs font-hud text-rose-200/75 tracking-[0.2em]">
                    ► SPACE / ✕ / ○ FOR MENU
                </div>
            </div>
        </div>
    );
};