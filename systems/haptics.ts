export type RumblePreset = 'MISSILE' | 'PLAYER_HIT' | 'SHIELD_DEFLECT' | 'BOSS_EXPLOSION';

export interface RumbleConfig {
    duration: number;
    strongMagnitude: number;
    weakMagnitude: number;
    startDelay?: number;
}

export const RUMBLE_PRESETS: Record<RumblePreset, RumbleConfig> = {
    MISSILE: {
        duration: 90,
        weakMagnitude: 0.45,
        strongMagnitude: 0.2,
    },
    PLAYER_HIT: {
        duration: 180,
        weakMagnitude: 0.6,
        strongMagnitude: 0.55,
    },
    SHIELD_DEFLECT: {
        duration: 50,
        weakMagnitude: 0.25,
        strongMagnitude: 0.08,
    },
    BOSS_EXPLOSION: {
        duration: 420,
        weakMagnitude: 0.8,
        strongMagnitude: 0.95,
    },
};

interface VibrationActuatorLike {
    playEffect?: (
        type: string,
        params: {
            startDelay?: number;
            duration?: number;
            weakMagnitude?: number;
            strongMagnitude?: number;
        }
    ) => unknown;
}

type GamepadWithHaptics = Gamepad & {
    vibrationActuator?: VibrationActuatorLike | null;
};

/**
 * Triggers a safe dual-rumble haptic effect on all connected gamepads that support it.
 * Silently no-ops if the Gamepad API, vibrationActuator, or playEffect is unavailable or fails.
 */
export const triggerRumble = (preset: RumblePreset): boolean => {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
        return false;
    }

    const config = RUMBLE_PRESETS[preset];
    if (!config) return false;

    let gamepads: (Gamepad | null)[];
    try {
        gamepads = navigator.getGamepads() as (Gamepad | null)[];
    } catch {
        return false;
    }

    if (!gamepads) return false;

    let triggered = false;
    for (let i = 0; i < gamepads.length; i++) {
        const gp = gamepads[i] as GamepadWithHaptics | null;
        if (!gp || !gp.connected) continue;

        const actuator = gp.vibrationActuator;
        if (!actuator || typeof actuator.playEffect !== 'function') continue;

        try {
            const result = actuator.playEffect('dual-rumble', {
                startDelay: config.startDelay ?? 0,
                duration: config.duration,
                weakMagnitude: config.weakMagnitude,
                strongMagnitude: config.strongMagnitude,
            });
            if (result && typeof (result as Promise<unknown>).catch === 'function') {
                (result as Promise<unknown>).catch(() => {
                    // Ignore rejected haptic promises (e.g. unfocused tab or unsupported effect)
                });
            }
            triggered = true;
        } catch {
            // Silently ignore unsupported browsers or runtime actuator errors
        }
    }

    return triggered;
};
