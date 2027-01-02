import React from 'react';

export interface CommanderPortraitMeta {
    src: string;
    title: string;
    callsign: string;
}

export function resolveCommanderPortrait(options: {
    bossName?: string;
    level?: number;
}): CommanderPortraitMeta {
    const name = (options.bossName || '').toUpperCase();
    const level = options.level ?? 1;

    const isMothership =
        name.includes('MOTHERSHIP') ||
        name.includes('SUPREME') ||
        name.includes('EMPRESS') ||
        name.includes('OVERLORD') ||
        name.includes('HIVE');

    const isDreadnought =
        name.includes('DREADNOUGHT') ||
        name.includes('TITAN') ||
        name.includes('FORTRESS') ||
        name.includes('VANGUARD');

    if (isMothership || (!isDreadnought && level % 2 === 0)) {
        return {
            src: '/assets/portraits/commander_mothership.jpg',
            title: 'Commandant Mothership',
            callsign: 'MOTHERSHIP CMD',
        };
    }

    return {
        src: '/assets/portraits/commander_dreadnought.jpg',
        title: 'Commandant Dreadnought',
        callsign: 'DREADNOUGHT CMD',
    };
}

interface CommanderPortraitProps {
    bossName?: string;
    level?: number;
    size?: 'sm' | 'md';
    critical?: boolean;
    className?: string;
}

export const CommanderPortrait: React.FC<CommanderPortraitProps> = ({
    bossName,
    level,
    size = 'md',
    critical = false,
    className = '',
}) => {
    const meta = resolveCommanderPortrait({ bossName, level });
    const sizeCls = size === 'sm' ? 'w-11 h-11 rounded-lg' : 'w-20 h-20 rounded-xl';

    return (
        <div
            className={`relative shrink-0 overflow-hidden border ${
                critical
                    ? 'border-red-400 shadow-[0_0_18px_rgba(248,113,113,0.75)]'
                    : 'border-rose-500/80 shadow-[0_0_16px_rgba(244,63,94,0.45)]'
            } bg-[#090617] select-none ${sizeCls} ${className}`}
            title={meta.title}
        >
            <img
                src={meta.src}
                alt={meta.title}
                className="w-full h-full object-cover object-top saturate-125 contrast-110"
            />
            {/* Holographic tint */}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-rose-600/25 via-transparent to-cyan-400/20 mix-blend-screen" />
            {/* CRT scanlines */}
            <div
                className="pointer-events-none absolute inset-0 opacity-45"
                style={{
                    backgroundImage:
                        'repeating-linear-gradient(to bottom, rgba(0,0,0,0) 0px, rgba(0,0,0,0) 2px, rgba(5,2,15,0.65) 3px)',
                }}
            />
            {/* Live transmission dot */}
            <span
                className={`pointer-events-none absolute top-1 right-1 w-2 h-2 rounded-full ${
                    critical ? 'bg-red-400 animate-ping' : 'bg-rose-400 animate-pulse'
                } shadow-[0_0_8px_rgba(244,63,94,0.9)]`}
            />
        </div>
    );
};
