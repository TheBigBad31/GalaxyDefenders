import { useEffect, useRef } from 'react';
import {
    GamepadMenuActions,
    GamepadModel,
    createGamepadPrevState,
    createInputState,
    getInputState,
} from '../systems/input';
import { initAudio } from '../services/audioService';

export interface UseGamepadMenuNavOptions {
    enabled: boolean;
    onAction?: (actions: GamepadMenuActions) => void;
    onConnectionChange?: (connected: boolean, model: GamepadModel) => void;
}

const EMPTY_KEYS: Record<string, boolean> = {};

/**
 * Polls PlayStation / standard gamepad menu actions via systems/input.ts
 * while a menu or overlay is active. Disabled during active gameplay so
 * GameCanvas remains the sole polling loop.
 */
export function useGamepadMenuNav({
    enabled,
    onAction,
    onConnectionChange,
}: UseGamepadMenuNavOptions): void {
    const onActionRef = useRef(onAction);
    const onConnectionChangeRef = useRef(onConnectionChange);
    const prevStateRef = useRef(createGamepadPrevState());
    const inputStateRef = useRef(createInputState());
    const lastConnectedRef = useRef(false);
    const lastModelRef = useRef<GamepadModel>(null);

    useEffect(() => {
        onActionRef.current = onAction;
    }, [onAction]);

    useEffect(() => {
        onConnectionChangeRef.current = onConnectionChange;
    }, [onConnectionChange]);

    useEffect(() => {
        if (!enabled) return;

        // Seed prevStateRef with currently held buttons so a button still pressed
        // across a screen transition (e.g. Options on PLAYING->PAUSED, ✕/○ on GAME_OVER)
        // never triggers a false rising edge on the first animation frame.
        const seedPrev = createGamepadPrevState();
        let seedConnectionChanged = false;
        const seedNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const seedInput = getInputState(
            EMPTY_KEYS,
            seedPrev,
            (connected) => {
                lastConnectedRef.current = connected;
                seedConnectionChanged = true;
            },
            lastConnectedRef.current,
            seedNow,
            inputStateRef.current
        );
        prevStateRef.current = seedPrev;
        if (seedConnectionChanged || seedInput.gamepadModel !== lastModelRef.current) {
            lastModelRef.current = seedInput.gamepadModel;
            onConnectionChangeRef.current?.(seedInput.gamepadConnected, seedInput.gamepadModel);
        }

        let rafId = 0;

        const tick = (nowMs: number) => {
            let connectionChanged = false;
            const input = getInputState(
                EMPTY_KEYS,
                prevStateRef.current,
                (connected) => {
                    lastConnectedRef.current = connected;
                    connectionChanged = true;
                },
                lastConnectedRef.current,
                nowMs,
                inputStateRef.current
            );

            if (input.anyGamepadButtonPressed) {
                initAudio();
            }

            if (connectionChanged || input.gamepadModel !== lastModelRef.current) {
                lastModelRef.current = input.gamepadModel;
                onConnectionChangeRef.current?.(input.gamepadConnected, input.gamepadModel);
            }

            const jp = input.justPressed;
            if (
                jp.confirm ||
                jp.cancel ||
                jp.pause ||
                jp.prevTab ||
                jp.nextTab ||
                jp.navX !== 0 ||
                jp.navY !== 0
            ) {
                onActionRef.current?.(jp);
            }

            rafId = requestAnimationFrame(tick);
        };

        rafId = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(rafId);
    }, [enabled]);
}
