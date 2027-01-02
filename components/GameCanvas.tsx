import React, { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';
import { 
  GameState, GameMode, AlienType, PowerUpType, PlayerStats, ShipConfig, BossStatus,
  BossRushStatus, VictorySummary
} from '../types';
import { GameEngine } from '../systems/GameEngine';
import { GamepadModel } from '../systems/input';
import { ComboState } from '../systems/combo';
import { generateAlienTaunt } from '../services/tauntService';
import { CANVAS_WIDTH, CANVAS_HEIGHT } from '../constants';

interface GameCanvasProps {
  gameState: GameState;
  setGameState: (state: GameState) => void;
  setScore: (score: number) => void;
  setCombo?: (combo: ComboState) => void;
  setTaunt: (taunt: string) => void;
  setLevel: (level: number) => void;
  setHp: (hp: number) => void;
  setMaxHp: (maxHp: number) => void;
  setGamepadConnected: (connected: boolean) => void;
  setGamepadModel?: (model: GamepadModel) => void;
  setShieldEnergy: (energy: number) => void;
  setPlayerStats: (stats: PlayerStats) => void;
  onCollectPowerUp: (x: number, y: number, type: PowerUpType, color: string) => void;
  setMissileProgress: (progress: number) => void;
  setBossStatus: (status: BossStatus) => void;
  setBossRushStatus?: (status: BossRushStatus) => void;
  onVictory?: (summary: VictorySummary) => void;
  selectedShip: ShipConfig;
  gameMode: GameMode;
}

export interface GameCanvasRef {
  spawnAlien: (type: AlienType) => void;
  spawnPowerUp: () => void;
}

const GameCanvas = forwardRef<GameCanvasRef, GameCanvasProps>(({ 
  gameState, setGameState, setScore, setCombo, setTaunt, setLevel, setHp, setMaxHp,
  setGamepadConnected, setGamepadModel, setShieldEnergy, setPlayerStats, onCollectPowerUp, setMissileProgress,
  setBossStatus, setBossRushStatus, onVictory, selectedShip, gameMode
}, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const prevGameStateRef = useRef<GameState>(GameState.MENU);

  // Expose methods to parent
  useImperativeHandle(ref, () => ({
    spawnAlien: (type: AlienType) => {
      engineRef.current?.spawnAlien(type);
    },
    spawnPowerUp: () => {
      engineRef.current?.spawnPowerUp();
    }
  }));

  // Initialize Engine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // HiDPI backing store (capped at 2x for consistent 60fps on Retina/4K displays)
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = CANVAS_WIDTH * dpr;
    canvas.height = CANVAS_HEIGHT * dpr;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    // Create Engine with callbacks bound to React setters
    const engine = new GameEngine(canvas, {
        setScore,
        setCombo,
        setTaunt,
        setLevel,
        setHp,
        setMaxHp,
        setGamepadConnected,
        setGamepadModel,
        onTogglePause: (nextState) => setGameState(nextState),
        setShieldEnergy,
        setPlayerStats,
        onCollectPowerUp,
        setMissileProgress,
        setBossStatus,
        setBossRushStatus,
        onVictory: (summary: VictorySummary) => {
            setGameState(GameState.VICTORY);
            onVictory?.(summary);
        },
        onGameOver: async (reason: string) => {
             setGameState(GameState.GAME_OVER);
             setTaunt("Game Over. Try again!");
             try {
                 // Note: We use engine.score/level if possible, but here we can just use the last propagated val if needed
                 // or engineRef access. The engine updates internal state before calling this.
                 // For now, let's just pass the call up. 
                 // NOTE: `generateAlienTaunt` is async.
                 if (engineRef.current) {
                     const tauntText = await generateAlienTaunt(engineRef.current.score, engineRef.current.level, reason === 'hull_breach' ? 'alien' : 'kamikaze');
                     setTaunt(tauntText);
                 }
             } catch (e) {
                 console.error("Taunt generation failed", e);
             }
        }
    });

    engineRef.current = engine;
    
    // Start loop
    engine.start();

    return () => {
        engine.stop();
        engine.dispose();
        engineRef.current = null;
    };
  }, []); // Run once on mount

  // Watch for Game State Changes
  useEffect(() => {
    if (!engineRef.current) return;
    
    // Sync React state to Engine state
    engineRef.current.gameState = gameState;

    if (
      gameState === GameState.PLAYING &&
      prevGameStateRef.current !== GameState.PLAYING &&
      prevGameStateRef.current !== GameState.PAUSED
    ) {
        engineRef.current.initGame(selectedShip, gameMode);
    }
    prevGameStateRef.current = gameState;
    
  }, [gameState, selectedShip, gameMode]);

  return (
    <canvas
      id="game-canvas"
      ref={canvasRef}
      width={CANVAS_WIDTH}
      height={CANVAS_HEIGHT}
      className="block w-full h-full object-contain rounded-xl shadow-[0_0_50px_rgba(0,255,255,0.2)] bg-black cursor-none"
    />
  );
});

export default GameCanvas;
