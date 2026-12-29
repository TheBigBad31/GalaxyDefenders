export type GamepadModel = 'DUALSENSE' | 'DUALSHOCK4' | 'GENERIC' | null;

export interface GamepadMenuActions {
    confirm: boolean; // ✕ (Cross, btn 0)
    cancel: boolean;  // ○ (Circle, btn 1)
    pause: boolean;   // Options (btn 9)
    prevTab: boolean; // L1 (btn 4)
    nextTab: boolean; // R1 (btn 5)
    navX: -1 | 0 | 1;
    navY: -1 | 0 | 1;
}

export interface GamepadPrevState {
    confirm?: boolean;
    cancel?: boolean;
    pause?: boolean;
    prevTab?: boolean;
    nextTab?: boolean;
    navDirX?: -1 | 0 | 1;
    navDirY?: -1 | 0 | 1;
    navNextRepeatX?: number;
    navNextRepeatY?: number;
    axisTriggerCalibrated?: boolean;
    [key: string]: boolean | number | undefined;
}

export interface InputState {
    dx: number;
    dy: number;
    fire: boolean;
    shield: boolean;
    missile: boolean;
    start: boolean;
    source: 'KEYBOARD' | 'GAMEPAD';
    gamepadConnected: boolean;
    gamepadModel: GamepadModel;
    anyGamepadButtonPressed: boolean;
    justPressed: GamepadMenuActions;
}

export const GAMEPAD_DEADZONE = 0.15;
export const TRIGGER_THRESHOLD = 0.1;
export const NAV_AXIS_THRESHOLD = 0.5;
export const NAV_INITIAL_DELAY_MS = 320;
export const NAV_REPEAT_INTERVAL_MS = 130;

export const createGamepadPrevState = (): GamepadPrevState => ({
    confirm: false,
    cancel: false,
    pause: false,
    prevTab: false,
    nextTab: false,
    navDirX: 0,
    navDirY: 0,
    navNextRepeatX: 0,
    navNextRepeatY: 0,
    axisTriggerCalibrated: false,
});

export const createInputState = (): InputState => ({
    dx: 0,
    dy: 0,
    fire: false,
    shield: false,
    missile: false,
    start: false,
    source: 'KEYBOARD',
    gamepadConnected: false,
    gamepadModel: null,
    anyGamepadButtonPressed: false,
    justPressed: {
        confirm: false,
        cancel: false,
        pause: false,
        prevTab: false,
        nextTab: false,
        navX: 0,
        navY: 0,
    },
});

/**
 * Detects PlayStation controller model from Gamepad.id.
 * Recognizes Sony VID (054c), DualSense PIDs (0ce6, 0df2), DualShock 4 PIDs (05c4, 09cc, 0ba0),
 * and common browser/OS product strings.
 */
export const detectGamepadModel = (id: string | null | undefined): GamepadModel => {
    if (id === null || id === undefined) return null;
    const lower = id.toLowerCase();
    if (!lower.trim()) return 'GENERIC';

    const hasSonyVid = lower.includes('054c');

    // DualSense (PS5 / DualSense Edge)
    if (
        lower.includes('dualsense') ||
        lower.includes('ps5') ||
        (hasSonyVid && (lower.includes('0ce6') || lower.includes('0df2')))
    ) {
        return 'DUALSENSE';
    }

    // DualShock 4 (PS4)
    if (
        lower.includes('dualshock') ||
        lower.includes('ps4') ||
        (hasSonyVid && (lower.includes('05c4') || lower.includes('09cc') || lower.includes('0ba0'))) ||
        lower.includes('wireless controller') ||
        lower.includes('playstation')
    ) {
        return 'DUALSHOCK4';
    }

    return 'GENERIC';
};

/**
 * Applies a radial deadzone with smooth linear rescaling clamped to unit circle (radius 1.0).
 */
export const applyRadialDeadzone = (
    rawX: number,
    rawY: number,
    deadzone: number = GAMEPAD_DEADZONE
): { x: number; y: number } => {
    const mag = Math.hypot(rawX, rawY);
    if (mag <= deadzone) {
        return { x: 0, y: 0 };
    }
    const scaledMag = Math.min(1, (mag - deadzone) / (1 - deadzone));
    const scale = scaledMag / mag;
    return {
        x: rawX * scale,
        y: rawY * scale,
    };
};

// 8-way HID hat-switch values on axes[9] (Firefox/Linux/Bluetooth raw HID)
const HAT_DIRECTIONS: ReadonlyArray<{ value: number; x: -1 | 0 | 1; y: -1 | 0 | 1 }> = [
    { value: -1.0, x: 0, y: -1 },         // Up
    { value: -5 / 7, x: 1, y: -1 },       // Up-Right
    { value: -3 / 7, x: 1, y: 0 },        // Right
    { value: -1 / 7, x: 1, y: 1 },        // Down-Right
    { value: 1 / 7, x: 0, y: 1 },         // Down
    { value: 3 / 7, x: -1, y: 1 },        // Down-Left
    { value: 5 / 7, x: -1, y: 0 },        // Left
    { value: 1.0, x: -1, y: -1 },         // Up-Left
];

const HAT_TOLERANCE = 0.08;

const findHatDirection = (hatValue: number): { x: -1 | 0 | 1; y: -1 | 0 | 1 } | null => {
    if (!Number.isFinite(hatValue) || Math.abs(hatValue) > 1.05) {
        return null;
    }
    for (let i = 0; i < HAT_DIRECTIONS.length; i++) {
        const dir = HAT_DIRECTIONS[i];
        if (Math.abs(hatValue - dir.value) <= HAT_TOLERANCE) {
            return dir;
        }
    }
    return null;
};

/**
 * Decodes a non-standard HID 8-way hat-switch axis (typically axes[9]) into D-pad direction.
 * Neutral values (0, > 1.1, e.g. 1.2857 / 3.2857) safely return { x: 0, y: 0 }.
 */
export const decodeHatSwitch = (hatValue: number): { x: -1 | 0 | 1; y: -1 | 0 | 1 } => {
    const dir = findHatDirection(hatValue);
    return dir ? { x: dir.x, y: dir.y } : { x: 0, y: 0 };
};

const isButtonPressed = (buttons: readonly GamepadButton[], idx: number): boolean =>
    Boolean(buttons[idx]?.pressed);

const isTriggerButtonPressed = (btn: GamepadButton | undefined): boolean => {
    if (!btn) return false;
    return btn.pressed || btn.value > TRIGGER_THRESHOLD;
};

const isTriggerAxisPressed = (
    val: number,
    siblingVal: number,
    calibrated: boolean
): boolean => {
    if (!Number.isFinite(val)) return false;
    if (val > TRIGGER_THRESHOLD) return true;
    // Raw HID trigger axes rest at -1.0 and range to +1.0: (val + 1) / 2 > 0.1 <=> val > -0.8
    if ((calibrated || (Number.isFinite(siblingVal) && siblingVal <= -0.8)) && val > -0.8) {
        return true;
    }
    return false;
};

export const getInputState = (
    keys: { [key: string]: boolean },
    prevGamepadState: GamepadPrevState | { [key: string]: boolean },
    setGamepadConnected: (connected: boolean) => void,
    lastGamepadConnected: boolean,
    nowMs?: number,
    out?: InputState
): InputState => {
    const input = out ?? createInputState();
    input.dx = 0;
    input.dy = 0;
    input.fire = false;
    input.shield = false;
    input.missile = false;
    input.start = false;
    input.source = 'KEYBOARD';
    input.gamepadConnected = false;
    input.gamepadModel = null;
    input.anyGamepadButtonPressed = false;
    input.justPressed.confirm = false;
    input.justPressed.cancel = false;
    input.justPressed.pause = false;
    input.justPressed.prevTab = false;
    input.justPressed.nextTab = false;
    input.justPressed.navX = 0;
    input.justPressed.navY = 0;

    const now = nowMs ?? (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const prev = prevGamepadState as GamepadPrevState;

    let gamepads: (Gamepad | null)[] | null = null;
    if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
        try {
            gamepads = navigator.getGamepads() as (Gamepad | null)[];
        } catch {
            gamepads = null;
        }
    }

    let isConnected = false;
    let detectedModel: GamepadModel = null;
    let gpActive = false;
    let gpDx = 0;
    let gpDy = 0;

    let mergedFire = false;
    let mergedShield = false;
    let mergedMissile = false;
    let mergedStart = false;
    let rawConfirm = false;
    let rawCancel = false;
    let rawPrevTab = false;
    let rawNextTab = false;
    let anyButtonPressed = false;

    if (gamepads) {
        for (let i = 0; i < gamepads.length; i++) {
            const gp = gamepads[i];
            if (!gp || !gp.connected) continue;

            isConnected = true;
            if (detectedModel === null) {
                detectedModel = detectGamepadModel(gp.id);
            }

            const isStandard = gp.mapping === 'standard';
            const axes = gp.axes;
            const buttons = gp.buttons;

            // 1. Left analog stick with radial deadzone & smooth rescaling
            if (axes && axes.length >= 2) {
                const rawX = axes[0] || 0;
                const rawY = axes[1] || 0;
                const rawMag = Math.hypot(rawX, rawY);
                if (rawMag > GAMEPAD_DEADZONE) {
                    const scaledMag = Math.min(1, (rawMag - GAMEPAD_DEADZONE) / (1 - GAMEPAD_DEADZONE));
                    const scale = scaledMag / rawMag;
                    gpDx = rawX * scale;
                    gpDy = rawY * scale;
                    gpActive = true;
                }
            }

            // 2. Buttons (Modern PlayStation Arcade mapping)
            let dpadX = 0;
            let dpadY = 0;

            if (buttons) {
                const cross = isButtonPressed(buttons, 0);   // ✕
                const circle = isButtonPressed(buttons, 1);  // ○
                const square = isButtonPressed(buttons, 2);  // □
                const l1 = isButtonPressed(buttons, 4);      // L1
                const r1 = isButtonPressed(buttons, 5);      // R1
                let l2 = isTriggerButtonPressed(buttons[6]); // L2 (analog)
                let r2 = isTriggerButtonPressed(buttons[7]); // R2 (analog)
                const options = isButtonPressed(buttons, 9); // Options

                // Non-standard fallback: L2 / R2 on axes[3] / axes[4] (Firefox/Linux/Bluetooth)
                if (!isStandard && axes && axes.length >= 5) {
                    const l2Axis = axes[3];
                    const r2Axis = axes[4];
                    if (l2Axis <= -0.8 || r2Axis <= -0.8) {
                        prev.axisTriggerCalibrated = true;
                    }
                    const calibrated = Boolean(prev.axisTriggerCalibrated);
                    if (!l2 && isTriggerAxisPressed(l2Axis, r2Axis, calibrated)) {
                        l2 = true;
                    }
                    if (!r2 && isTriggerAxisPressed(r2Axis, l2Axis, calibrated)) {
                        r2 = true;
                    }
                }

                // Fire: R2 (7) or Cross ✕ (0)
                if (r2 || cross) { mergedFire = true; gpActive = true; }
                // Missiles: R1 (5) or Square □ (2)
                if (r1 || square) { mergedMissile = true; gpActive = true; }
                // Shield: L2 (6), L1 (4), or Circle ○ (1)
                if (l2 || l1 || circle) { mergedShield = true; gpActive = true; }
                // Pause / Start: Options (9)
                if (options) { mergedStart = true; gpActive = true; }

                // Menu actions (raw state for rising-edge detection)
                if (cross) rawConfirm = true;
                if (circle) rawCancel = true;
                if (l1) rawPrevTab = true;
                if (r1) rawNextTab = true;

                // Standard D-pad buttons (12: Up, 13: Down, 14: Left, 15: Right)
                if (isButtonPressed(buttons, 14)) dpadX -= 1;
                if (isButtonPressed(buttons, 15)) dpadX += 1;
                if (isButtonPressed(buttons, 12)) dpadY -= 1;
                if (isButtonPressed(buttons, 13)) dpadY += 1;

                // Track any button press for audio unlock
                if (!anyButtonPressed) {
                    if (mergedFire || mergedMissile || mergedShield || mergedStart || dpadX !== 0 || dpadY !== 0) {
                        anyButtonPressed = true;
                    } else {
                        for (let b = 0; b < buttons.length; b++) {
                            const btn = buttons[b];
                            if (btn && (btn.pressed || btn.value > TRIGGER_THRESHOLD)) {
                                anyButtonPressed = true;
                                break;
                            }
                        }
                    }
                }
            }

            // 3. Non-standard D-pad hat-switch fallback on axes[9]
            if (!isStandard && dpadX === 0 && dpadY === 0 && axes && axes.length > 9) {
                const hat = findHatDirection(axes[9]);
                if (hat) {
                    dpadX = hat.x;
                    dpadY = hat.y;
                    anyButtonPressed = true;
                }
            }

            // Apply D-pad over stick if pressed
            if (dpadX !== 0) { gpDx = dpadX; gpActive = true; }
            if (dpadY !== 0) { gpDy = dpadY; gpActive = true; }
        }
    }

    // Normalize gamepad movement vector (eliminates +41% diagonal speed boost on D-pad and square-gate sticks)
    const gpMag = Math.hypot(gpDx, gpDy);
    if (gpMag > 1) {
        gpDx /= gpMag;
        gpDy /= gpMag;
    }

    // Edge-triggered menu actions (updated every frame in prevGamepadState)
    input.justPressed.confirm = rawConfirm && !prev.confirm;
    input.justPressed.cancel = rawCancel && !prev.cancel;
    input.justPressed.pause = mergedStart && !prev.pause;
    input.justPressed.prevTab = rawPrevTab && !prev.prevTab;
    input.justPressed.nextTab = rawNextTab && !prev.nextTab;

    prev.confirm = rawConfirm;
    prev.cancel = rawCancel;
    prev.pause = mergedStart;
    prev.prevTab = rawPrevTab;
    prev.nextTab = rawNextTab;

    // Menu directional navigation (D-pad + stick) with repeat/cooldown (zero per-frame allocation)
    const rawNavX: -1 | 0 | 1 =
        gpDx <= -NAV_AXIS_THRESHOLD ? -1 : gpDx >= NAV_AXIS_THRESHOLD ? 1 : 0;
    const prevNavDirX = (prev.navDirX as -1 | 0 | 1) || 0;
    if (rawNavX === 0) {
        input.justPressed.navX = 0;
        prev.navDirX = 0;
        prev.navNextRepeatX = 0;
    } else if (rawNavX !== prevNavDirX) {
        input.justPressed.navX = rawNavX;
        prev.navDirX = rawNavX;
        prev.navNextRepeatX = now + NAV_INITIAL_DELAY_MS;
    } else if (now >= (Number(prev.navNextRepeatX) || 0)) {
        input.justPressed.navX = rawNavX;
        prev.navNextRepeatX = now + NAV_REPEAT_INTERVAL_MS;
    } else {
        input.justPressed.navX = 0;
    }

    const rawNavY: -1 | 0 | 1 =
        gpDy <= -NAV_AXIS_THRESHOLD ? -1 : gpDy >= NAV_AXIS_THRESHOLD ? 1 : 0;
    const prevNavDirY = (prev.navDirY as -1 | 0 | 1) || 0;
    if (rawNavY === 0) {
        input.justPressed.navY = 0;
        prev.navDirY = 0;
        prev.navNextRepeatY = 0;
    } else if (rawNavY !== prevNavDirY) {
        input.justPressed.navY = rawNavY;
        prev.navDirY = rawNavY;
        prev.navNextRepeatY = now + NAV_INITIAL_DELAY_MS;
    } else if (now >= (Number(prev.navNextRepeatY) || 0)) {
        input.justPressed.navY = rawNavY;
        prev.navNextRepeatY = now + NAV_REPEAT_INTERVAL_MS;
    } else {
        input.justPressed.navY = 0;
    }

    if (!isConnected) {
        prev.axisTriggerCalibrated = false;
    }

    input.gamepadConnected = isConnected;
    input.gamepadModel = detectedModel;
    input.anyGamepadButtonPressed = anyButtonPressed;

    if (isConnected !== lastGamepadConnected) {
        setGamepadConnected(isConnected);
    }

    if (mergedFire) input.fire = true;
    if (mergedShield) input.shield = true;
    if (mergedMissile) input.missile = true;
    if (mergedStart) input.start = true;

    if (gpActive) {
        input.dx = gpDx;
        input.dy = gpDy;
        input.source = 'GAMEPAD';
        return input;
    }

    // Keyboard fallback (unchanged controls + diagonal normalization)
    if (keys['ArrowLeft'] || keys['KeyA'] || keys['KeyQ']) input.dx -= 1;
    if (keys['ArrowRight'] || keys['KeyD']) input.dx += 1;
    if (keys['ArrowUp'] || keys['KeyW'] || keys['KeyZ']) input.dy -= 1;
    if (keys['ArrowDown'] || keys['KeyS']) input.dy += 1;

    const mag = Math.hypot(input.dx, input.dy);
    if (mag > 1) {
        input.dx /= mag;
        input.dy /= mag;
    }

    if (keys[' '] || keys['Space']) input.fire = true;
    if (keys['ShiftLeft'] || keys['ShiftRight'] || keys['KeyR'] || keys['r'] || keys['R']) input.shield = true;
    if (keys['KeyX'] || keys['KeyC'] || keys['x'] || keys['X'] || keys['c'] || keys['C']) input.missile = true;
    if (keys['Enter'] || keys['Space']) input.start = true;

    return input;
};
