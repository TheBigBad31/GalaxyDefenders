import React, { useState } from 'react';

/**
 * Pilot IDs that currently have an HD portrait file in `public/assets/pilots/pilot_<id>.jpg`.
 * Keeping an explicit allowlist avoids 404 console errors for pilots whose photos
 * will be added in future drops, while still supporting `onError` as a runtime safety net.
 */
export const AVAILABLE_PILOT_PORTRAITS: ReadonlySet<string> = new Set(['BALI']);

interface PilotTheme {
    ring: string;
    bg: string;
    text: string;
    glow: string;
}

const PILOT_THEMES: Record<string, PilotTheme> = {
    MATTEWS: {
        ring: 'border-red-400/70',
        bg: 'from-red-950/90 via-rose-900/70 to-[#090617]',
        text: 'text-red-300',
        glow: 'shadow-[0_0_12px_rgba(248,113,113,0.35)]',
    },
    TOPHE: {
        ring: 'border-cyan-400/70',
        bg: 'from-cyan-950/90 via-sky-900/70 to-[#090617]',
        text: 'text-cyan-300',
        glow: 'shadow-[0_0_12px_rgba(34,211,238,0.35)]',
    },
    BOLTON: {
        ring: 'border-orange-400/70',
        bg: 'from-orange-950/90 via-amber-900/70 to-[#090617]',
        text: 'text-orange-300',
        glow: 'shadow-[0_0_12px_rgba(251,146,60,0.35)]',
    },
    JEFF: {
        ring: 'border-purple-400/70',
        bg: 'from-purple-950/90 via-fuchsia-900/70 to-[#090617]',
        text: 'text-purple-300',
        glow: 'shadow-[0_0_12px_rgba(192,132,252,0.35)]',
    },
    MICKA: {
        ring: 'border-slate-400/70',
        bg: 'from-slate-800/90 via-slate-900/80 to-[#090617]',
        text: 'text-slate-200',
        glow: 'shadow-[0_0_12px_rgba(148,163,184,0.3)]',
    },
    BALI: {
        ring: 'border-amber-400/80',
        bg: 'from-amber-950/90 via-yellow-900/70 to-[#090617]',
        text: 'text-amber-300',
        glow: 'shadow-[0_0_14px_rgba(251,191,36,0.45)]',
    },
};

const DEFAULT_THEME: PilotTheme = {
    ring: 'border-cyan-500/60',
    bg: 'from-slate-900 via-cyan-950/60 to-[#090617]',
    text: 'text-cyan-300',
    glow: 'shadow-[0_0_10px_rgba(34,211,238,0.25)]',
};

const SIZE_CLASSES = {
    xs: 'w-7 h-7 text-[10px]',
    sm: 'w-9 h-9 text-xs',
    md: 'w-11 h-11 text-sm',
    lg: 'w-14 h-14 text-base',
} as const;

export function getPilotPortraitPath(shipId: string): string {
    return `/assets/pilots/pilot_${shipId.toLowerCase()}.jpg`;
}

export function getPilotInitials(shipId: string): string {
    const cleaned = shipId.trim().toUpperCase();
    if (!cleaned) return '??';
    return cleaned.slice(0, 2);
}

interface PilotPortraitProps {
    shipId: string;
    size?: keyof typeof SIZE_CLASSES;
    className?: string;
    label?: string;
}

export const PilotPortrait: React.FC<PilotPortraitProps> = ({
    shipId,
    size = 'md',
    className = '',
    label,
}) => {
    const normalizedId = (shipId || '').trim().toUpperCase();
    const [imgFailed, setImgFailed] = useState(false);

    const theme = PILOT_THEMES[normalizedId] ?? DEFAULT_THEME;
    const hasPortrait = AVAILABLE_PILOT_PORTRAITS.has(normalizedId) && !imgFailed;
    const altText = label ?? `Pilote ${normalizedId || 'Inconnu'}`;

    return (
        <div
            className={`relative rounded-full overflow-hidden border ${theme.ring} ${theme.glow} bg-gradient-to-br ${theme.bg} flex items-center justify-center shrink-0 select-none ${SIZE_CLASSES[size]} ${className}`}
            title={altText}
        >
            {hasPortrait ? (
                <img
                    src={getPilotPortraitPath(normalizedId)}
                    alt={altText}
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover object-top"
                />
            ) : (
                <span className={`font-display font-black tracking-wider ${theme.text}`}>
                    {getPilotInitials(normalizedId)}
                </span>
            )}
            <div className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-white/15" />
        </div>
    );
};
