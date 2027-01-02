export type BgmTheme = 'menu' | 'combat' | 'boss';
export type SectorId = 1 | 2 | 3;
export type BgmTrackKey = 'menu' | 'sector1' | 'sector2' | 'sector3' | 'boss';

export interface BgmPattern {
    key: BgmTrackKey;
    theme: BgmTheme;
    bpm: number;
    stepsPerBar: number;
    totalSteps: number;
    bassFilterBase: number;
    bassFilterPeak: number;
    bassFilterQ: number;
    bassGain: number;
    padGain: number;
    padFilterCutoff: number;
    leadGain: number;
    leadType: OscillatorType;
    drumGain: number;
    bass: ReadonlyArray<number | null>;
    lead: ReadonlyArray<number | null>;
    chords: ReadonlyArray<ReadonlyArray<number>>;
    kick: ReadonlyArray<number>;
    snare: ReadonlyArray<number>;
    hat: ReadonlyArray<number>;
}

/** Convert MIDI note number (e.g. 69 = A4) to frequency in Hz. */
export const midiToFreq = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

/** Map any game level (1, 2, 3, 4...) to a repeating sector ID (1 | 2 | 3). */
export const resolveSectorId = (level: number): SectorId => {
    const normalized = Math.max(1, Math.floor(Number.isFinite(level) ? level : 1));
    const idx = (normalized - 1) % 3;
    if (idx === 0) return 1;
    if (idx === 1) return 2;
    return 3;
};

/** Resolve a musical theme + optional level into a concrete track key. */
export const resolveTrackKey = (theme: BgmTheme, level: number = 1): BgmTrackKey => {
    if (theme === 'menu') return 'menu';
    if (theme === 'boss') return 'boss';
    const sector = resolveSectorId(level);
    return `sector${sector}` as BgmTrackKey;
};

const repeatBar = <T,>(bar: ReadonlyArray<T>, bars: number = 4): T[] => {
    const out: T[] = [];
    for (let i = 0; i < bars; i++) {
        out.push(...bar);
    }
    return out;
};

const buildRollingBass = (roots: ReadonlyArray<number>, octaveSteps: ReadonlyArray<number>): (number | null)[] => {
    const out: (number | null)[] = [];
    for (const root of roots) {
        for (let step = 0; step < 16; step++) {
            const offset = octaveSteps[step];
            out.push(offset < 0 ? null : root + offset);
        }
    }
    return out;
};

// ============================================================================
// 1. MENU — "Neon Horizon" (96 BPM, A minor: Am -> F -> C -> G)
// Atmospheric, spacious, laid-back outrun synthwave loop
// ============================================================================
const MENU_PATTERN: BgmPattern = {
    key: 'menu',
    theme: 'menu',
    bpm: 96,
    stepsPerBar: 16,
    totalSteps: 64,
    bassFilterBase: 200,
    bassFilterPeak: 820,
    bassFilterQ: 2.2,
    bassGain: 0.22,
    padGain: 0.14,
    padFilterCutoff: 900,
    leadGain: 0.12,
    leadType: 'triangle',
    drumGain: 0.18,
    // A1(33), F1(29), C2(36), G1(31) — gentle 8th-note pulse
    bass: buildRollingBass(
        [33, 29, 36, 31],
        [0, -1, 0, -1, 12, -1, 0, -1, 0, -1, 7, -1, 12, -1, 7, -1]
    ),
    chords: [
        [57, 60, 64, 67], // Am7
        [53, 57, 60, 64], // Fmaj7
        [60, 64, 67, 71], // Cmaj7
        [55, 59, 62, 67], // G
    ],
    // Dreamy sparse synth arpeggio / motif
    lead: [
        // Bar 1 (Am)
        76, null, null, 72, null, null, 71, null, 69, null, null, null, 72, null, 76, null,
        // Bar 2 (F)
        77, null, null, 76, null, null, 72, null, 69, null, null, null, null, null, 72, null,
        // Bar 3 (C)
        79, null, null, 76, null, null, 72, null, 74, null, null, null, 76, null, 79, null,
        // Bar 4 (G)
        74, null, null, 71, null, null, 67, null, 71, null, null, null, 74, null, null, null,
    ],
    kick: repeatBar([0.7, 0, 0, 0, 0, 0, 0, 0, 0.55, 0, 0, 0, 0, 0, 0.35, 0]),
    snare: repeatBar([0, 0, 0, 0, 0.45, 0, 0, 0, 0, 0, 0, 0, 0.5, 0, 0, 0]),
    hat: repeatBar([0, 0, 0.3, 0, 0, 0, 0.3, 0, 0, 0, 0.35, 0, 0, 0, 0.45, 0]),
};

// ============================================================================
// 2A. SECTOR 1 — "Orbital Velocity" (126 BPM, D minor: Dm -> Bb -> F -> C)
// Energetic classic arcade synthwave with driving 16th-note octave bass
// ============================================================================
const SECTOR_1_PATTERN: BgmPattern = {
    key: 'sector1',
    theme: 'combat',
    bpm: 126,
    stepsPerBar: 16,
    totalSteps: 64,
    bassFilterBase: 260,
    bassFilterPeak: 1450,
    bassFilterQ: 3.2,
    bassGain: 0.28,
    padGain: 0.11,
    padFilterCutoff: 1050,
    leadGain: 0.15,
    leadType: 'sawtooth',
    drumGain: 0.26,
    // D2(38), Bb1(34), F1(29), C2(36)
    bass: buildRollingBass(
        [38, 34, 29, 36],
        [0, 0, 12, 0, 0, 0, 12, 0, 0, 0, 12, 0, 0, 7, 12, 7]
    ),
    chords: [
        [62, 65, 69], // Dm
        [58, 62, 65], // Bb
        [53, 57, 60], // F
        [60, 64, 67], // C
    ],
    lead: [
        // Bar 1 (Dm)
        74, null, 77, null, 81, null, 79, 77, 74, null, 72, null, 74, null, null, null,
        // Bar 2 (Bb)
        77, null, 81, null, 82, null, 81, 77, 74, null, null, null, 77, null, 79, null,
        // Bar 3 (F)
        81, null, 84, null, 81, null, 77, null, 79, null, 77, null, 74, null, 72, null,
        // Bar 4 (C)
        76, null, 79, null, 84, null, 81, 79, 76, null, 74, null, 72, null, null, null,
    ],
    kick: repeatBar([0.9, 0, 0, 0, 0.85, 0, 0, 0, 0.9, 0, 0, 0, 0.85, 0, 0, 0]),
    snare: repeatBar([0, 0, 0, 0, 0.85, 0, 0, 0, 0, 0, 0, 0, 0.9, 0, 0, 0.25]),
    hat: repeatBar([0.3, 0, 0.65, 0, 0.3, 0, 0.75, 0, 0.3, 0, 0.65, 0, 0.3, 0, 0.8, 0.35]),
};

// ============================================================================
// 2B. SECTOR 2 — "Cyber-Abyss Pulse" (132 BPM, E minor: Em -> C -> D -> Bm)
// Darker cyber-synthwave with syncopated bass groove and hypnotic arpeggio
// ============================================================================
const SECTOR_2_PATTERN: BgmPattern = {
    key: 'sector2',
    theme: 'combat',
    bpm: 132,
    stepsPerBar: 16,
    totalSteps: 64,
    bassFilterBase: 240,
    bassFilterPeak: 1650,
    bassFilterQ: 4.0,
    bassGain: 0.29,
    padGain: 0.11,
    padFilterCutoff: 950,
    leadGain: 0.15,
    leadType: 'sawtooth',
    drumGain: 0.27,
    // E2(40), C2(36), D2(38), B1(35) — syncopated cyber groove
    bass: buildRollingBass(
        [40, 36, 38, 35],
        [0, 12, 0, 7, 0, 0, 12, -1, 0, 12, 7, 0, 10, 0, 12, 7]
    ),
    chords: [
        [64, 67, 71], // Em
        [60, 64, 67], // C
        [62, 66, 69], // D
        [59, 62, 66], // Bm
    ],
    lead: [
        // Bar 1 (Em)
        76, null, 79, 83, null, 79, 76, null, 74, null, 76, null, 79, null, 83, null,
        // Bar 2 (C)
        84, null, 83, null, 79, null, 76, null, 79, null, 76, 74, 72, null, null, null,
        // Bar 3 (D)
        74, null, 78, 81, null, 78, 74, null, 81, null, 79, null, 78, null, 74, null,
        // Bar 4 (Bm)
        71, null, 74, null, 78, null, 79, 78, 74, null, 71, null, 74, null, 76, null,
    ],
    kick: repeatBar([0.92, 0, 0, 0, 0.85, 0, 0, 0.45, 0.9, 0, 0.5, 0, 0.85, 0, 0, 0]),
    snare: repeatBar([0, 0, 0, 0, 0.88, 0, 0, 0, 0, 0, 0, 0, 0.92, 0, 0.3, 0]),
    hat: repeatBar([0.35, 0.25, 0.7, 0.25, 0.35, 0.25, 0.75, 0.3, 0.35, 0.25, 0.7, 0.25, 0.35, 0.3, 0.85, 0.4]),
};

// ============================================================================
// 2C. SECTOR 3 — "Crimson Warp Assault" (138 BPM, F# minor: F#m -> D -> E -> C#7)
// High-urgency fortress assault with relentless 16ths and soaring lead
// ============================================================================
const SECTOR_3_PATTERN: BgmPattern = {
    key: 'sector3',
    theme: 'combat',
    bpm: 138,
    stepsPerBar: 16,
    totalSteps: 64,
    bassFilterBase: 280,
    bassFilterPeak: 1850,
    bassFilterQ: 4.2,
    bassGain: 0.30,
    padGain: 0.11,
    padFilterCutoff: 1150,
    leadGain: 0.16,
    leadType: 'sawtooth',
    drumGain: 0.28,
    // F#2(42), D2(38), E2(40), C#2(37)
    bass: buildRollingBass(
        [42, 38, 40, 37],
        [0, 0, 12, 0, 7, 0, 12, 0, 0, 12, 0, 7, 12, 0, 7, 10]
    ),
    chords: [
        [66, 69, 73], // F#m
        [62, 66, 69], // D
        [64, 68, 71], // E
        [61, 65, 68], // C#
    ],
    lead: [
        // Bar 1 (F#m)
        78, 81, 85, null, 81, null, 78, null, 81, null, 83, 81, 78, null, 76, null,
        // Bar 2 (D)
        74, 78, 81, null, 85, null, 81, null, 78, null, 74, null, 78, null, 81, null,
        // Bar 3 (E)
        80, 83, 88, null, 83, null, 80, null, 83, null, 81, 80, 76, null, 80, null,
        // Bar 4 (C#)
        85, null, 83, 81, 80, null, 77, null, 80, null, 83, null, 85, null, 88, null,
    ],
    kick: repeatBar([0.95, 0, 0.45, 0, 0.88, 0, 0, 0, 0.95, 0, 0.5, 0, 0.88, 0, 0.45, 0]),
    snare: repeatBar([0, 0, 0, 0, 0.9, 0, 0, 0.3, 0, 0, 0, 0, 0.95, 0, 0.35, 0.3]),
    hat: repeatBar([0.4, 0.3, 0.75, 0.3, 0.4, 0.3, 0.8, 0.35, 0.4, 0.3, 0.75, 0.3, 0.4, 0.35, 0.85, 0.45]),
};

// ============================================================================
// 3. BOSS — "Dreadnought Protocol" (152 BPM, C Phrygian: Cm -> Db -> Bb -> G7)
// Maximum tension, aggressive sawtooth bass, relentless percussion
// ============================================================================
const BOSS_PATTERN: BgmPattern = {
    key: 'boss',
    theme: 'boss',
    bpm: 152,
    stepsPerBar: 16,
    totalSteps: 64,
    bassFilterBase: 320,
    bassFilterPeak: 2400,
    bassFilterQ: 5.0,
    bassGain: 0.33,
    padGain: 0.12,
    padFilterCutoff: 1300,
    leadGain: 0.17,
    leadType: 'square',
    drumGain: 0.31,
    // C2(36), Db2(37), Bb1(34), G1(31) — Phrygian aggressive bass
    bass: buildRollingBass(
        [36, 37, 34, 31],
        [0, 0, 12, 0, 0, 7, 12, 0, 0, 0, 12, 7, 0, 12, 13, 12]
    ),
    chords: [
        [60, 63, 67], // Cm
        [61, 65, 68], // Db (Phrygian bII tension)
        [58, 62, 65], // Bb
        [55, 59, 62, 65], // G7
    ],
    lead: [
        // Bar 1 (Cm)
        72, null, 73, 72, 75, null, 72, null, 79, null, 75, 73, 72, null, 70, null,
        // Bar 2 (Db)
        73, null, 77, null, 80, null, 77, 73, 75, null, 73, null, 72, null, null, null,
        // Bar 3 (Bb)
        70, null, 74, 77, 82, null, 77, null, 79, null, 77, 74, 70, null, 74, null,
        // Bar 4 (G7)
        79, 83, 86, null, 83, 79, 77, null, 79, null, 83, null, 86, null, 84, 83,
    ],
    kick: repeatBar([1.0, 0, 0.65, 0, 0.9, 0, 0.55, 0, 1.0, 0, 0.7, 0, 0.9, 0, 0.65, 0.5]),
    snare: repeatBar([0, 0, 0, 0, 0.95, 0, 0, 0.35, 0, 0, 0, 0.3, 1.0, 0, 0.45, 0.35]),
    hat: repeatBar([0.45, 0.35, 0.8, 0.35, 0.45, 0.35, 0.85, 0.4, 0.45, 0.35, 0.8, 0.35, 0.5, 0.4, 0.9, 0.5]),
};

export const BGM_PATTERNS: Record<BgmTrackKey, BgmPattern> = {
    menu: MENU_PATTERN,
    sector1: SECTOR_1_PATTERN,
    sector2: SECTOR_2_PATTERN,
    sector3: SECTOR_3_PATTERN,
    boss: BOSS_PATTERN,
};
