import React, { useState, useEffect, useRef } from 'react';
import GameCanvas, { GameCanvasRef } from './components/GameCanvas';
import { GameHelp } from './components/GameHelp';
import { GameState, GameMode, PlayerStats, PowerUpType, ShipConfig, BossStatus, BossRushStatus, VictorySummary } from './types';
import { Zap } from 'lucide-react';
import { initAudio, setVolume, syncBgmWithGameState, disposeBgm } from './services/audioService';
import { SHIPS } from './constants/ships';
import { BossBar } from './components/ui/BossBar';
import { BossRushBanner } from './components/ui/BossRushBanner';
import { createInactiveBossRushStatus } from './systems/bossRush';
import { MainMenu } from './components/screens/MainMenu';
import { ShipSelection } from './components/screens/ShipSelection';
import { GameOver } from './components/screens/GameOver';
import { PauseOverlay } from './components/screens/PauseOverlay';
import { VictoryScreen } from './components/screens/VictoryScreen';
import { SidePanel } from './components/SidePanel';
import { ComboState, createComboState } from './systems/combo';
import { FlyingIcons, FlyingPowerUp } from './components/ui/FlyingIcons';
import { authService, UserProfile } from './services/authService';
import { CANVAS_WIDTH, CANVAS_HEIGHT } from './constants';
import { GamepadMenuActions, GamepadModel } from './systems/input';
import { useGamepadMenuNav } from './hooks/useGamepadMenuNav';

export interface GamepadNavEvent {
  seq: number;
  actions: GamepadMenuActions;
}

const App: React.FC = () => {
  const [gameState, setGameState] = useState<GameState>(GameState.MENU);
  const [gameMode, setGameMode] = useState<GameMode>('ARCADE');
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState<ComboState>(createComboState);
  const [level, setLevel] = useState(1);
  const [taunt, setTaunt] = useState<string>("");
  const [volumeLevel, setVolumeLevel] = useState(2); // 0: Mute, 1: Low, 2: High
  const [hp, setHp] = useState(100);
  const [maxHp, setMaxHp] = useState(100);
  const [shieldEnergy, setShieldEnergy] = useState(100); // For active shield gauge
  const [missileProgress, setMissileProgress] = useState(100); // Missile Reload Percentage
  const [showHelp, setShowHelp] = useState(false);
  const [gamepadConnected, setGamepadConnected] = useState(false);
  const [gamepadModel, setGamepadModel] = useState<GamepadModel>(null);
  const [gamepadEvent, setGamepadEvent] = useState<GamepadNavEvent | null>(null);
  const gamepadSeqRef = useRef(0);
  const [flyingPowerUps, setFlyingPowerUps] = useState<FlyingPowerUp[]>([]);
  const [selectedShip, setSelectedShip] = useState<ShipConfig>(SHIPS[0]);
  const [bossStatus, setBossStatus] = useState<BossStatus>({ active: false, name: '', hp: 0, maxHp: 1, color: '' });
  const [bossRushStatus, setBossRushStatus] = useState<BossRushStatus>(createInactiveBossRushStatus);
  const [victorySummary, setVictorySummary] = useState<VictorySummary | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile>(() => authService.getCurrentUser());
  
  const gameCanvasRef = useRef<GameCanvasRef>(null);
  const flyingIdRef = useRef<number>(0);
  
  // Player Stats for Equipment Panel
  const [playerStats, setPlayerStats] = useState<PlayerStats>({
      beamLevel: 0,
      spreadLevel: 0,
      missileLevel: 1,
      flameLevel: 0,
      sidewinderLevel: 0
  });

  useEffect(() => {
    // S'abonner aux changements d'authentification (Google, SSO AppHub, Déconnexion)
    const unsubscribe = authService.subscribe((user) => {
      setCurrentUser(user);
    });

    // Initialiser Google Identity Services en arrière-plan sans bloquer
    authService.initGoogleIdentity();

    return () => unsubscribe();
  }, []);

  useGamepadMenuNav({
    enabled: showHelp || gameState !== GameState.PLAYING,
    onConnectionChange: (connected, model) => {
      setGamepadConnected(connected);
      setGamepadModel(model);
    },
    onAction: (actions) => {
      gamepadSeqRef.current += 1;
      setGamepadEvent({ seq: gamepadSeqRef.current, actions: { ...actions } });
    },
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      initAudio();
      if (e.code === 'Space' || e.key === ' ') {
        if (!showHelp) {
            if (gameState === GameState.MENU) {
              setGameState(GameState.SHIP_SELECT);
            } else if (gameState === GameState.GAME_OVER || gameState === GameState.VICTORY) {
              setGameState(GameState.MENU);
            }
        }
      }
      if (e.key === 'Escape') {
          if (showHelp) {
              setShowHelp(false);
          } else if (gameState === GameState.PLAYING) {
              setGameState(GameState.PAUSED);
          } else if (gameState === GameState.PAUSED) {
              setGameState(GameState.PLAYING);
          }
      }
      if ((e.key === 'p' || e.key === 'P') && !showHelp) {
          if (gameState === GameState.PLAYING) {
              setGameState(GameState.PAUSED);
          } else if (gameState === GameState.PAUSED) {
              setGameState(GameState.PLAYING);
          }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [gameState, showHelp]);

  const toggleVolume = () => {
      const nextLevel = (volumeLevel + 1) % 3;
      setVolumeLevel(nextLevel);
      const gainScale = nextLevel === 2 ? 1.0 : (nextLevel === 1 ? 0.3 : 0.0);
      setVolume(gainScale);
      (document.activeElement as HTMLElement)?.blur();
  };

  const handleCheat = () => {
      if (gameCanvasRef.current && gameState === GameState.PLAYING) {
          gameCanvasRef.current.spawnPowerUp();
          (document.activeElement as HTMLElement)?.blur(); // Remove focus
      }
  };

  const handlePowerUpCollection = (x: number, y: number, type: PowerUpType, color: string) => {
      // Convert logical canvas coordinates to viewport coordinates (handles CSS scaling)
      const canvasEl = document.getElementById('game-canvas');
      let startX = x;
      let startY = y;
      if (canvasEl) {
          const rect = canvasEl.getBoundingClientRect();
          startX = rect.left + (x / CANVAS_WIDTH) * rect.width;
          startY = rect.top + (y / CANVAS_HEIGHT) * rect.height;
      }

      // Find Target based on Side Panel
      const targetEl = document.getElementById('ship-panel');
      let targetX = window.innerWidth - 120; 
      let targetY = window.innerHeight / 2;

      if (targetEl) {
          const rect = targetEl.getBoundingClientRect();
          targetX = rect.left + rect.width / 2;
          targetY = rect.top + rect.height / 2;
      }

      const id = ++flyingIdRef.current;
      setFlyingPowerUps(prev => [
          ...prev, 
          {
              id,
              startX,
              startY,
              targetX,
              targetY,
              color,
              icon: <Zap size={20} fill={color} />
          }
      ]);
      setTimeout(() => setFlyingPowerUps(prev => prev.filter(item => item.id !== id)), 600);
  };

  const handleShipSelect = (ship: ShipConfig) => {
      setVictorySummary(null);
      setSelectedShip(ship);
      setGameState(GameState.PLAYING);
  };

  const handleStartGame = () => {
      initAudio();
      setGameState(GameState.SHIP_SELECT);
  };

  const handleTogglePause = () => {
      if (gameState === GameState.PLAYING) {
          setGameState(GameState.PAUSED);
      } else if (gameState === GameState.PAUSED) {
          setGameState(GameState.PLAYING);
      }
      (document.activeElement as HTMLElement)?.blur();
  };

  const handleRestartFromPause = () => {
      setVictorySummary(null);
      setGameState(GameState.MENU);
      setTimeout(() => setGameState(GameState.PLAYING), 0);
  };

  useEffect(() => {
    const isBossTheme = bossStatus.active || (gameMode === 'BOSS_RUSH' && gameState === GameState.PLAYING);
    syncBgmWithGameState(gameState, level, isBossTheme);
  }, [gameState, level, bossStatus.active, gameMode]);

  useEffect(() => {
    return () => {
      disposeBgm();
    };
  }, []);

  useEffect(() => {
    setGamepadEvent(null);
  }, [gameState, showHelp]);

  const screenGamepadEvent = showHelp ? null : gamepadEvent;

  return (
    <div className="min-h-screen lg:h-screen bg-gray-950 flex flex-col items-center justify-center text-white p-2 lg:p-3 font-mono overflow-x-hidden lg:overflow-hidden">
      
      {/* Main Game Layout */}
      <div className="flex flex-col lg:flex-row gap-3 items-center lg:items-stretch justify-center relative max-w-full">
        
        {/* Game Container Wrapper */}
        <div
            className="relative z-10 border border-gray-800 rounded-xl overflow-hidden shadow-2xl w-full max-w-[1000px] lg:max-w-none lg:w-[min(calc(100vw-306px),calc((100vh-1.5rem)*1000/820))] max-h-[calc(100vh-1.5rem)]"
            style={{ aspectRatio: `${CANVAS_WIDTH} / ${CANVAS_HEIGHT}` }}
        >
            {/* BOSS BAR OVERLAY (Top inside Canvas, zero layout shift) */}
            <div className="absolute top-2 left-2 right-2 z-30 pointer-events-none">
                <BossBar status={bossStatus} />
            </div>

            {/* BOSS RUSH HUD & INTERLUDE WARNING BANNER */}
            {gameState === GameState.PLAYING && bossRushStatus.active && (
                <BossRushBanner status={bossRushStatus} />
            )}

            <GameCanvas 
                    ref={gameCanvasRef}
                    gameState={gameState} 
                    setGameState={setGameState} 
                    setScore={setScore}
                    setCombo={setCombo}
                    setTaunt={setTaunt}
                    setLevel={setLevel}
                    setHp={setHp}
                    setMaxHp={setMaxHp}
                    setGamepadConnected={setGamepadConnected}
                    setGamepadModel={setGamepadModel}
                    setShieldEnergy={setShieldEnergy}
                    setPlayerStats={setPlayerStats}
                    onCollectPowerUp={handlePowerUpCollection}
                    setMissileProgress={setMissileProgress}
                    setBossStatus={setBossStatus}
                    setBossRushStatus={setBossRushStatus}
                    onVictory={setVictorySummary}
                    selectedShip={selectedShip}
                    gameMode={gameMode}
                />

                {/* Menu Overlay */}
                {gameState === GameState.MENU && !showHelp && (
                    <MainMenu 
                        gameMode={gameMode}
                        onSelectMode={setGameMode}
                        onStart={handleStartGame}
                        onHelp={() => setShowHelp(true)}
                        gamepadConnected={gamepadConnected}
                        gamepadModel={gamepadModel}
                        gamepadEvent={screenGamepadEvent}
                        user={currentUser}
                    />
                )}

                {/* SHIP SELECTION OVERLAY */}
                {gameState === GameState.SHIP_SELECT && (
                    <ShipSelection 
                        ships={SHIPS}
                        gameMode={gameMode}
                        onSelectMode={setGameMode}
                        onSelect={handleShipSelect}
                        onCancel={() => setGameState(GameState.MENU)}
                        gamepadEvent={screenGamepadEvent}
                        disabled={showHelp}
                    />
                )}

                {/* HELP / CODEX Overlay */}
                {showHelp && (
                    <GameHelp
                        onClose={() => {
                            setShowHelp(false);
                            setGamepadEvent(null);
                        }}
                        gamepadEvent={gamepadEvent}
                    />
                )}

                {/* Pause Overlay */}
                {gameState === GameState.PAUSED && (
                    <PauseOverlay
                        score={score}
                        level={level}
                        gameMode={gameMode}
                        bossRushStatus={bossRushStatus}
                        onResume={() => setGameState(GameState.PLAYING)}
                        onRestart={handleRestartFromPause}
                        onChangeShip={() => setGameState(GameState.SHIP_SELECT)}
                        onMainMenu={() => setGameState(GameState.MENU)}
                        gamepadEvent={screenGamepadEvent}
                        disabled={showHelp}
                    />
                )}

                {/* Game Over Overlay */}
                {gameState === GameState.GAME_OVER && (
                    <GameOver 
                        score={score}
                        level={level}
                        taunt={taunt}
                        onRestart={() => setGameState(GameState.MENU)}
                        shipId={selectedShip.id}
                        pilotName={currentUser.name}
                        pilotId={currentUser.id}
                        gamepadEvent={screenGamepadEvent}
                    />
                )}

                {/* Victory Overlay */}
                {gameState === GameState.VICTORY && (
                    <VictoryScreen
                        score={victorySummary?.score ?? score}
                        level={victorySummary?.level ?? level}
                        gameMode={victorySummary?.mode ?? gameMode}
                        elapsedMs={victorySummary?.elapsedMs ?? (gameMode === 'BOSS_RUSH' ? bossRushStatus.elapsedMs : undefined)}
                        bossesDefeated={victorySummary?.bossesDefeated ?? (gameMode === 'BOSS_RUSH' ? bossRushStatus.totalStages : undefined)}
                        onRestart={handleRestartFromPause}
                        onMainMenu={() => setGameState(GameState.MENU)}
                        gamepadEvent={screenGamepadEvent}
                    />
                )}
        </div>

        {/* SIDEBAR / HUD */}
        <SidePanel 
            playerStats={playerStats}
            score={score}
            combo={combo}
            level={level}
            hp={hp}
            maxHp={maxHp}
            shieldEnergy={shieldEnergy}
            missileProgress={missileProgress}
            volumeLevel={volumeLevel}
            onCheat={handleCheat}
            onToggleVolume={toggleVolume}
            selectedShip={selectedShip}
            gameState={gameState}
            onTogglePause={handleTogglePause}
            onOpenHelp={() => setShowHelp(true)}
            user={currentUser}
            shipId={selectedShip.id}
            gamepadConnected={gamepadConnected}
            gamepadModel={gamepadModel}
        />

      </div>
      
      {/* FLYING POWERUPS OVERLAY */}
      <FlyingIcons items={flyingPowerUps} />
    </div>
  );
};

export default App;
