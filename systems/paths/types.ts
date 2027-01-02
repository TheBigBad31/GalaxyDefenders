export interface Vec2 {
    x: number;
    y: number;
}

export type PathEasing = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';

export interface CubicBezierSegment {
    p0: Vec2;
    p1: Vec2;
    p2: Vec2;
    p3: Vec2;
    /** Duration of this segment in 60fps frames (> 0). */
    duration: number;
    easing?: PathEasing;
}

export type PathPhase = 'DELAY' | 'ENTER' | 'ACTION' | 'ENGAGE' | 'EXIT' | 'DONE';

export type EngageMode = 'ANCHOR_SWAY' | 'SNIPER_HOLD' | 'ORBIT' | 'PATROL_FIGURE8';

export interface PathEngageState {
    mode: EngageMode;
    homeX: number;
    homeY: number;
    ampX: number;
    ampY: number;
    freqX: number;
    freqY: number;
    phase: number;
    direction: 1 | -1;
    frame: number;
}

export type SquadronPatternId =
    // A. Trains & Courbes
    | 'COBRA_S_CURVE'
    | 'DOUBLE_HELIX'
    | 'U_TURN_DIVE'
    | 'IMMELMANN_LOOP'
    | 'SIDE_SCISSOR'
    | 'LOW_SWEEP'
    // B. Formations géométriques
    | 'DELTA_DIVE'
    | 'PHALANX_WALL'
    | 'PINCER_CLAMP'
    | 'ECHELON_CASCADE'
    | 'DIAMOND_ESCORT'
    | 'ALTERNATING_STREAMS'
    // C. Unités lourdes « Anchor »
    | 'CENTRAL_ANCHOR'
    | 'FLANK_TURRETS'
    | 'CRUISER_PASS'
    | 'SNIPER_BATTERY'
    // D. Pression & Spécial
    | 'KAMIKAZE_RUSH'
    | 'MINE_CURTAIN'
    | 'DANMAKU_FLOWER'
    | 'REAR_AMBUSH';

export type PathFireMode = 'DEFAULT' | 'AIMED' | 'FAN_3' | 'FAN_5' | 'CROSS' | 'RING' | 'NONE';

export type EntryTelegraphEdge = 'bottom-left' | 'bottom-right' | 'left' | 'right' | 'top';

export interface EntryTelegraph {
    edge: EntryTelegraphEdge;
    /** Screen-space indicator X coordinate (0..CANVAS_WIDTH). */
    x: number;
    /** Screen-space indicator Y coordinate (0..CANVAS_HEIGHT). */
    y: number;
    color: string;
    /** Remaining frames before entry begins (0 = inactive). */
    timer: number;
    /** Initial duration in frames for pulse/alpha calculation. */
    maxTimer: number;
    label?: string;
}

export interface PathActionHold {
    kind: 'HOLD';
    duration: number;
    anchorX: number;
    anchorY: number;
    swayAmpX?: number;
    swayAmpY?: number;
    swayFreq?: number;
}

export interface PathActionTrackHold {
    kind: 'TRACK_HOLD';
    duration: number;
    anchorY: number;
    maxTrackSpeed?: number;
    minX?: number;
    maxX?: number;
}

export interface PathActionOrbit {
    kind: 'ORBIT';
    duration: number;
    centerX: number;
    centerY: number;
    radiusX: number;
    radiusY: number;
    startAngle: number;
    turns: number;
    direction: 1 | -1;
}

export interface PathActionSniperHold {
    kind: 'SNIPER_HOLD';
    duration: number;
    anchorX: number;
    anchorY: number;
    swayAmpX?: number;
    swayFreq?: number;
}

export type PathActionConfig =
    | PathActionHold
    | PathActionTrackHold
    | PathActionOrbit
    | PathActionSniperHold;

export interface PathState {
    patternId: SquadronPatternId;
    phase: PathPhase;
    /** Staggered departure delay in frames before ENTER begins. */
    delayRemaining: number;
    enterSegments: CubicBezierSegment[];
    action?: PathActionConfig;
    exitSegments: CubicBezierSegment[];
    segmentIndex: number;
    segmentFrame: number;
    actionFrame: number;
    /** When true, exitSegments[0].p0 snaps to current center on EXIT start. */
    dynamicExitStart?: boolean;
    /** Escort formation linkage (Pattern #11 Diamond Escort). */
    escortRole?: 'LEADER' | 'WING';
    leaderId?: string;
    breakawayOnLeaderDeath?: boolean;
    hasBrokenAway?: boolean;
    /** Optional Raiden firing profile override. */
    fireMode?: PathFireMode;
    /** Marks heavy/anchor units for subtle/no banking in Stage 2 renderer. */
    isAnchor?: boolean;
    /** Speed multiplier applied to frame progression (default 1). */
    speedScale?: number;
    /** Persistent in-arena combat state after ENTER / ACTION completes. */
    engage?: PathEngageState;
}
