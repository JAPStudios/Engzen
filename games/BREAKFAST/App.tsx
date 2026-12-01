// tslint:disable
/* eslint-disable */
import {
  Info,
  Pause,
  Play,
  RotateCw,
  Settings,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  CIRCUITS,
  computeKartStats,
  DEFAULT_LOADOUT,
  getConfig,
  type KartLoadout,
  RACERS,
  SPOILERS,
  THEME,
  TOTAL_LEVELS,
  WHEELS,
} from './constants';
import {Game, HudTelemetry} from './Game';
import {createInitialInputSnapshot, type InputAction, type InputSnapshot} from './input';
import {formatTime} from './utils';
import BackgroundMusic from './utils/BackgroundMusic';
import {
  gameAudio,
  GameState,
  MenuOverlay,
  Overlay,
  useIsMobile,
} from './utils/helper';
import {
  usePlayground,
  usePlaygroundGameLifecycle,
  usePlaygroundResume,
  useRpc,
} from './utils/usePlayground';

interface CustomWindow extends Window {
  canHandleBackKey?: boolean;
}

const INITIAL_HUD: HudTelemetry = {
  lap: 1,
  totalLaps: 3,
  position: 8,
  totalRacers: 8,
  speedKmh: 0,
  boost: 40,
  timer: 110,
  isBrakingFast: false,
  isBoosting: false,
  callout: null,
  progressPct: 0,
};

function formatOrdinal(n: number): string {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

/**
 * Conditional mobile touch controls:
 * Left thumb: Draggable analog circle thumbstick (drag up for Gas, left/right to Steer, down to Brake/Reverse).
 * Right thumb: Uniform Brake Fast / Drift & Maple Boost action buttons.
 * All controls kept >= 32px from horizontal edges with >= 48x48px touch targets.
 */
function MobileControls({
  inputRef,
}: {
  inputRef: React.MutableRefObject<InputSnapshot>;
}): React.ReactElement {
  const activeButtonsRef = useRef<Map<number, InputAction>>(new Map());
  const joystickBaseRef = useRef<HTMLDivElement>(null);
  const joystickPointerIdRef = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{x: number; y: number}>({
    x: 0,
    y: 0,
  });
  const [stickActive, setStickActive] = useState(false);

  const MAX_JOYSTICK_RADIUS = 36;

  const resetStick = useCallback(() => {
    joystickPointerIdRef.current = null;
    setStickActive(false);
    setKnobOffset({x: 0, y: 0});
    inputRef.current.analogMove = {x: 0, y: 0};
  }, [inputRef]);

  const releaseAll = useCallback(() => {
    activeButtonsRef.current.clear();
    inputRef.current.actions.left = false;
    inputRef.current.actions.right = false;
    inputRef.current.actions.up = false;
    inputRef.current.actions.down = false;
    inputRef.current.actions.confirm = false;
    resetStick();
  }, [inputRef, resetStick]);

  useEffect(() => {
    window.addEventListener('blur', releaseAll);
    return () => {
      window.removeEventListener('blur', releaseAll);
      releaseAll();
    };
  }, [releaseAll]);

  const updateStickFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const base = joystickBaseRef.current;
      if (!base) return;
      const rect = base.getBoundingClientRect();
      const centerX = rect.left + rect.width * 0.5;
      const centerY = rect.top + rect.height * 0.5;
      let dx = clientX - centerX;
      let dy = clientY - centerY;
      const dist = Math.hypot(dx, dy);
      if (dist > MAX_JOYSTICK_RADIUS) {
        const scale = MAX_JOYSTICK_RADIUS / dist;
        dx *= scale;
        dy *= scale;
      }
      setKnobOffset({x: dx, y: dy});
      inputRef.current.analogMove = {
        x: dx / MAX_JOYSTICK_RADIUS,
        y: dy / MAX_JOYSTICK_RADIUS,
      };
    },
    [inputRef],
  );

  const bindActionButton = (action: InputAction) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      activeButtonsRef.current.set(e.pointerId, action);
      inputRef.current.actions[action] = true;
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      activeButtonsRef.current.delete(e.pointerId);
      inputRef.current.actions[action] = false;
    },
    onPointerLeave: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) return;
      activeButtonsRef.current.delete(e.pointerId);
      inputRef.current.actions[action] = false;
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      activeButtonsRef.current.delete(e.pointerId);
      inputRef.current.actions[action] = false;
    },
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
      activeButtonsRef.current.delete(e.pointerId);
      inputRef.current.actions[action] = false;
    },
  });

  return (
    <div className="absolute inset-0 pointer-events-none z-20 select-none">
      {/* Left Cluster: Draggable Analog Circle Thumbstick (Gas + Steer + Brake) */}
      <div className="absolute left-8 bottom-6 pointer-events-none flex flex-col items-center">
        <div
          ref={joystickBaseRef}
          role="slider"
          aria-label="Drive and Steer Joystick"
          aria-valuetext={`${Math.round(knobOffset.x)}, ${Math.round(knobOffset.y)}`}
          data-testid="mobile-joystick"
          onPointerDown={(e) => {
            if (joystickPointerIdRef.current !== null) return;
            e.stopPropagation();
            e.currentTarget.setPointerCapture?.(e.pointerId);
            joystickPointerIdRef.current = e.pointerId;
            setStickActive(true);
            updateStickFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (e.pointerId !== joystickPointerIdRef.current) return;
            e.stopPropagation();
            updateStickFromPointer(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (e.pointerId !== joystickPointerIdRef.current) return;
            e.stopPropagation();
            resetStick();
          }}
          onPointerCancel={(e) => {
            if (e.pointerId !== joystickPointerIdRef.current) return;
            e.stopPropagation();
            resetStick();
          }}
          onLostPointerCapture={(e) => {
            if (e.pointerId !== joystickPointerIdRef.current) return;
            resetStick();
          }}
          className={`relative w-28 h-28 min-w-[48px] min-h-[48px] rounded-full border-2 shadow-xl pointer-events-auto touch-none select-none flex items-center justify-center transition-colors ${
            stickActive
              ? 'bg-amber-950/75 border-amber-300'
              : 'bg-amber-950/60 border-amber-300/65'
          }`}>
          {/* Subtle cardinal cues inside the circle */}
          <span className="absolute top-1.5 text-[9px] font-black tracking-wider text-emerald-300/90 pointer-events-none">
            DRIVE
          </span>
          <span className="absolute bottom-1.5 text-[9px] font-black tracking-wider text-rose-300/85 pointer-events-none">
            BRAKE
          </span>

          {/* Inner Draggable Circle Knob */}
          <div
            style={{
              transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
            }}
            className={`w-12 h-12 rounded-full border-2 shadow-lg pointer-events-none flex items-center justify-center ${
              stickActive
                ? 'bg-amber-400 border-white scale-105'
                : 'bg-amber-400/90 border-amber-100'
            }`}>
            <div className="w-4 h-4 rounded-full bg-amber-950/35" />
          </div>
        </div>
      </div>

      {/* Right Cluster: Brake Fast Drift & Maple Boost */}
      <div className="absolute right-8 bottom-6 flex items-center gap-3 pointer-events-none">
        <button
          type="button"
          aria-label="Brake Fast"
          data-testid="mobile-brake"
          {...bindActionButton('down')}
          className="w-16 h-16 min-w-[48px] min-h-[48px] rounded-full bg-rose-700/85 active:bg-rose-500 border-2 border-rose-200/80 text-white font-black text-[11px] leading-tight shadow-lg pointer-events-auto touch-none flex flex-col items-center justify-center">
          <span>BRAKE</span>
          <span className="text-[9px] text-rose-200">DRIFT</span>
        </button>
        <button
          type="button"
          aria-label="Maple Boost"
          data-testid="mobile-boost"
          {...bindActionButton('confirm')}
          className="w-16 h-16 min-w-[48px] min-h-[48px] rounded-full bg-amber-500/90 active:bg-yellow-300 border-2 border-yellow-100 text-amber-950 font-black text-[11px] leading-tight shadow-lg pointer-events-auto touch-none flex flex-col items-center justify-center">
          <Zap size={16} />
          <span>BOOST</span>
        </button>
      </div>
    </div>
  );
}

export default function App() {
  // --- PLAYGROUND SDK INTEGRATION ---
  const {sdk, isReady} = usePlayground();
  const [exitChat] = useRpc<Record<string, unknown>, void>('ExitChat');
  const isMobile = useIsMobile();
  const sharedInputRef = useRef<InputSnapshot>(createInitialInputSnapshot());

  // Do not remove: Playground save/resume
  const {initialLevel, initialScore, persistenceEnabled, autoStartPending} =
    usePlaygroundResume({
      isReady,
      onAutoStart: () => {
        if (gameStateRef.current.status === 'START') {
          initGame();
        }
      },
    });

  const startLevel = Math.min(initialLevel, TOTAL_LEVELS);
  const startScore = initialScore;

  const levelStartScoreRef = useRef(startScore);
  const prevLevelRef = useRef(startLevel);
  const runWonRef = useRef(false);

  const [gameState, setGameState] = useState<GameState>({
    status: 'START',
    score: startScore,
    level: startLevel,
  });

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  const [gameKey, setGameKey] = useState(0);
  const [kartLoadout, setKartLoadout] = useState<KartLoadout>(DEFAULT_LOADOUT);
  const [startTab, setStartTab] = useState<'ROSTER' | 'GARAGE'>('ROSTER');
  const [hud, setHud] = useState<HudTelemetry>({
    ...INITIAL_HUD,
    totalLaps: getConfig('totalLaps'),
    timer: getConfig('roundDuration'),
  });

  // Overlay & Audio menu states
  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false);
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState(false);
  const [howToPlaySource, setHowToPlaySource] = useState<'START' | 'GAME_MENU'>('START');
  const [isMusicMuted, setIsMusicMuted] = useState(false);
  const [isSfxMuted, setIsSfxMuted] = useState(false);
  const [showControlHint, setShowControlHint] = useState(true);

  useEffect(() => {
    if (gameState.level !== prevLevelRef.current) {
      prevLevelRef.current = gameState.level;
      levelStartScoreRef.current = gameStateRef.current.score;
    }
  }, [gameState.level]);

  useEffect(() => {
    if (gameState.status === 'VICTORY') {
      runWonRef.current = true;
    }
  }, [gameState.status]);

  // Status audio stingers
  useEffect(() => {
    if (gameState.status === 'GAME_OVER') {
      gameAudio.playDefeatMotif();
    } else if (gameState.status === 'VICTORY') {
      gameAudio.playVictoryFanfare();
    } else if (gameState.status === 'LEVEL_COMPLETE') {
      gameAudio.playLevelUpStinger();
    }
  }, [gameState.status]);

  // Auto-hide transient desktop control hint after 5 seconds of play
  useEffect(() => {
    if (gameState.status !== 'PLAYING') return;
    setShowControlHint(true);
    const id = window.setTimeout(() => setShowControlHint(false), 5000);
    return () => window.clearTimeout(id);
  }, [gameState.status, gameKey]);

  // Android TV / Back-key handshake
  useEffect(() => {
    const canHandleBackKey =
      ['PLAYING', 'PAUSED'].includes(gameState.status) || isGameMenuOpen;
    (window as unknown as Record<string, unknown>).canHandleBackKey =
      canHandleBackKey;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {
          type: 'PLAYGROUND_CAN_HANDLE_BACK_KEY',
          value: canHandleBackKey,
        },
        '*',
      );
    }
  }, [gameState.status, isGameMenuOpen]);

  // Escape key toggles Game Menu during PLAYING without altering gameState.status
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.code !== 'Escape') return;
      if (isHowToPlayOpen) {
        e.preventDefault();
        setIsHowToPlayOpen(false);
        return;
      }
      if (gameStateRef.current.status === 'PLAYING') {
        e.preventDefault();
        setIsGameMenuOpen((prev) => !prev);
      } else if (gameStateRef.current.status === 'START') {
        exitChat({}).catch(() => {});
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isHowToPlayOpen, exitChat]);

  // --- Run Control ---
  const startRun = useCallback(
    (level: number, score: number) => {
      const clampedLevel = Math.max(1, Math.min(TOTAL_LEVELS, level));
      levelStartScoreRef.current = score;
      prevLevelRef.current = clampedLevel;
      runWonRef.current = false;
      Object.assign(sharedInputRef.current, createInitialInputSnapshot());
      setIsGameMenuOpen(false);
      setIsHowToPlayOpen(false);
      setHud({
        ...INITIAL_HUD,
        totalLaps: getConfig('totalLaps'),
        timer: getConfig('roundDuration'),
      });
      setGameState((prev) => ({
        ...prev,
        status: 'PLAYING',
        level: clampedLevel,
        score,
        endReason: undefined,
      }));
      setGameKey((prev) => prev + 1);

      if (sdk) {
        sdk.startGame();
      }
    },
    [sdk],
  );

  const initGame = useCallback(() => {
    gameAudio.playConfirmSelect();
    if (persistenceEnabled && !runWonRef.current) {
      startRun(gameStateRef.current.level, levelStartScoreRef.current);
    } else {
      startRun(1, 0);
    }
  }, [startRun, persistenceEnabled]);

  const resetGame = useCallback(() => {
    gameAudio.playConfirmSelect();
    startRun(1, 0);
  }, [startRun]);

  const handleNextCircuit = useCallback(() => {
    gameAudio.playConfirmSelect();
    const nextLvl = Math.min(TOTAL_LEVELS, (gameStateRef.current.level || 1) + 1);
    startRun(nextLvl, gameStateRef.current.score);
  }, [startRun]);

  // --- PLAYGROUND SDK LIFECYCLE ---
  usePlaygroundGameLifecycle(gameState, sdk);

  // Auto-start when ?autoplay is in URL
  const hasAutoplayed = useRef(false);
  useEffect(() => {
    if (
      !hasAutoplayed.current &&
      new URLSearchParams(window.location.search).has('autoplay')
    ) {
      hasAutoplayed.current = true;
      initGame();
    }
  }, [initGame]);

  const isMusicPlaying =
    gameState.status === 'PLAYING' ||
    gameState.status === 'LEVEL_COMPLETE' ||
    isGameMenuOpen;

  const activeCircuit =
    CIRCUITS[Math.max(0, Math.min(CIRCUITS.length - 1, (gameState.level || 1) - 1))];
  const activeRacerProfile =
    RACERS.find((r) => r.id === kartLoadout.driver) ?? RACERS[0];
  const activeBodyProfile =
    RACERS.find((r) => r.id === kartLoadout.body) ?? RACERS[0];
  const activeWheelProfile =
    WHEELS.find((w) => w.id === kartLoadout.wheels) ?? WHEELS[0];
  const activeSpoilerProfile =
    SPOILERS.find((s) => s.id === kartLoadout.spoiler) ?? SPOILERS[0];
  const kartStats = useMemo(() => computeKartStats(kartLoadout), [kartLoadout]);

  return (
    <div
      style={{fontFamily: THEME.fontFamily}}
      className="fixed inset-0 overflow-hidden touch-none flex flex-col bg-amber-950 text-amber-50 select-none">
      {/* Load distinctive diner-arcade Google Fonts */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@600;700;800&display=swap');
      `}</style>

      <BackgroundMusic
        url={getConfig('backgroundMusicUrl')}
        isPlaying={isMusicPlaying}
        isMuted={isMusicMuted}
        volume={getConfig('defaultMusicVolume')}
      />

      {/* Dedicated Top HUD Bar (outside <Canvas>, never overlapping top-right Menu button) */}
      {gameState.status === 'PLAYING' && (
        <header className="w-full flex flex-wrap items-center justify-between gap-2 p-2 px-3 bg-amber-950/95 border-b-2 border-amber-500/40 z-10 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="px-2 py-1 rounded-lg bg-amber-900/90 border border-amber-400/50 text-xs font-bold text-amber-200">
              C{gameState.level}: {activeCircuit.name}
            </span>
            <span className="px-2 py-1 rounded-lg bg-amber-500 text-amber-950 text-xs font-black">
              {formatOrdinal(hud.position)} / {hud.totalRacers}
            </span>
            <span className="px-2 py-1 rounded-lg bg-amber-900/90 border border-amber-400/40 text-xs font-bold text-white">
              LAP {hud.lap}/{hud.totalLaps}
            </span>
            <span className="px-2 py-1 rounded-lg bg-amber-900/90 border border-amber-400/40 text-xs font-bold text-yellow-200">
              {formatTime(hud.timer)}
            </span>
            <span className="px-2 py-1 rounded-lg bg-amber-900/90 border border-amber-400/40 text-xs font-bold text-emerald-300">
              {gameState.score} PTS
            </span>
            <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-amber-900/90 border border-amber-400/40 text-xs font-bold">
              <span className="text-amber-200">{hud.speedKmh} km/h</span>
              <div className="w-16 h-2.5 bg-amber-950 rounded-full overflow-hidden border border-amber-400/50">
                <div
                  className={`h-full transition-all duration-75 ${
                    hud.isBoosting
                      ? 'bg-cyan-300'
                      : hud.isBrakingFast
                        ? 'bg-rose-400'
                        : 'bg-amber-400'
                  }`}
                  style={{width: `${Math.min(100, Math.max(0, hud.boost))}%`}}
                />
              </div>
              <span className="text-[10px] text-yellow-300">BOOST</span>
            </div>
          </div>

          {/* Top-Right Corner reserved exclusively for Game Menu button */}
          <div className="ml-auto shrink-0 pr-1">
            <button
              type="button"
              aria-label="Open Game Menu"
              data-testid="menu-button"
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGameMenuOpen(true);
              }}
              className="min-w-[48px] min-h-[48px] px-3 py-2 rounded-xl bg-amber-400 hover:bg-yellow-300 active:scale-95 text-amber-950 font-black text-xs shadow-md flex items-center justify-center gap-1.5 transition">
              <Pause size={15} />
              <span>Menu</span>
            </button>
          </div>
        </header>
      )}

      {/* 3D Canvas Viewport */}
      <div className="flex-1 w-full min-h-0 relative overflow-hidden">
        <div className="absolute inset-0">
          <Game
            runKey={gameKey}
            kartLoadout={kartLoadout}
            gameState={gameState}
            setGameState={setGameState}
            exitChat={exitChat}
            gameStateRef={gameStateRef}
            externalInputRef={sharedInputRef}
            isPausedOverlay={isGameMenuOpen || isHowToPlayOpen}
            onHudUpdate={setHud}
          />
        </div>

        {/* Transient Callout Pill (Perfect Brake / Lap / Espresso Boost) */}
        {gameState.status === 'PLAYING' && hud.callout && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 pointer-events-none z-10">
            <div className="px-4 py-1.5 rounded-full bg-amber-400 text-amber-950 border-2 border-white font-black text-xs shadow-xl tracking-wide">
              {hud.callout}
            </div>
          </div>
        )}

        {/* Mobile Touch Controls */}
        {gameState.status === 'PLAYING' &&
          isMobile &&
          !isGameMenuOpen &&
          !isHowToPlayOpen && <MobileControls inputRef={sharedInputRef} />}

        {/* Auto-hiding Desktop Control Hint */}
        {gameState.status === 'PLAYING' &&
          !isMobile &&
          showControlHint &&
          !isGameMenuOpen && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 pointer-events-none z-10">
              <div className="px-3 py-1 rounded-full bg-amber-950/80 border border-amber-400/40 text-amber-100 text-xs font-semibold">
                W/Up: Gas · S/Down: BreakFast Drift · A/D: Steer · Space: Maple Boost · Esc: Menu
              </div>
            </div>
          )}
      </div>

      {/* START MENU: ROSTER & VEHICLE CUSTOMIZATION GARAGE */}
      {gameState.status === 'START' && !autoStartPending && !isHowToPlayOpen && (
        <MenuOverlay tone="neutral" zIndex={40}>
          <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-[#2b1608]/95 border-2 border-amber-400 rounded-2xl p-4 sm:p-5 shadow-2xl flex flex-col items-center text-center">
            <div className="flex items-center justify-between w-full mb-1.5">
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/60 text-amber-300 text-[10px] font-bold">
                WORLD BREAKFAST GRAND PRIX
              </span>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setHowToPlaySource('START');
                  setIsHowToPlayOpen(true);
                }}
                className="px-2.5 py-1 rounded-full bg-amber-900/80 hover:bg-amber-800 border border-amber-400/40 text-amber-100 text-[11px] font-bold flex items-center gap-1 transition">
                <Info size={13} />
                <span>How to Play</span>
              </button>
            </div>

            <h1 className="text-3xl sm:text-4xl font-black text-amber-300 tracking-tight mb-2">
              {getConfig('title')}
            </h1>

            {/* Step Tabs: 1. Driver Roster | 2. Breakfast Garage */}
            <div className="grid grid-cols-2 gap-2 w-full mb-3 bg-amber-950/80 p-1 rounded-xl border border-amber-700/60">
              <button
                type="button"
                data-testid="tab-roster"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setStartTab('ROSTER');
                }}
                className={`min-h-[40px] rounded-lg font-black text-xs transition ${
                  startTab === 'ROSTER'
                    ? 'bg-amber-400 text-amber-950 shadow'
                    : 'text-amber-200/80 hover:text-amber-100'
                }`}>
                1. DRIVER ROSTER
              </button>
              <button
                type="button"
                data-testid="tab-garage"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setStartTab('GARAGE');
                }}
                className={`min-h-[40px] rounded-lg font-black text-xs flex items-center justify-center gap-1.5 transition ${
                  startTab === 'GARAGE'
                    ? 'bg-amber-400 text-amber-950 shadow'
                    : 'text-amber-200/80 hover:text-amber-100'
                }`}>
                <Settings size={14} />
                <span>2. KART GARAGE</span>
              </button>
            </div>

            {/* TAB 1: CULTURAL BREAKFAST DRIVER ROSTER */}
            {startTab === 'ROSTER' && (
              <div className="w-full space-y-2.5 mb-3">
                <div className="grid grid-cols-2 gap-1.5 w-full text-left">
                  {RACERS.map((racer) => {
                    const isSelected = racer.id === kartLoadout.driver;
                    return (
                      <button
                        key={racer.id}
                        type="button"
                        onClick={() => {
                          gameAudio.playCrispClick();
                          setKartLoadout((prev) => ({
                            ...prev,
                            driver: racer.id,
                            body: racer.id,
                          }));
                        }}
                        className={`p-2 rounded-xl border transition text-left flex items-center gap-2 ${
                          isSelected
                            ? 'bg-amber-500/25 border-amber-300 ring-1 ring-amber-300'
                            : 'bg-amber-950/90 border-amber-700/50 hover:border-amber-400/60'
                        }`}>
                        {/* Driver Helmet Swatch */}
                        <div
                          style={{backgroundColor: racer.primaryColor}}
                          className="w-8 h-8 rounded-full border-2 border-white/80 shrink-0 flex items-center justify-center shadow">
                          <div
                            style={{backgroundColor: racer.crestColor}}
                            className="w-3.5 h-3.5 rounded-full border border-black/30"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-black text-amber-200 truncate">
                              {racer.driver}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-amber-900/90 text-[9px] font-bold text-amber-300 shrink-0">
                              {racer.country}
                            </span>
                          </div>
                          <div className="text-[10px] text-amber-100/80 truncate">
                            {racer.dish} · {racer.weightClass}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 2: BREAKFAST VEHICLE PART CUSTOMIZATION GARAGE */}
            {startTab === 'GARAGE' && (
              <div className="w-full space-y-2.5 mb-3 text-left">
                {/* Chassis / Body Selector */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                      Chassis Body: {activeBodyProfile.vehicle}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        const rBody = RACERS[Math.floor(Math.random() * RACERS.length)].id;
                        const rWheel = WHEELS[Math.floor(Math.random() * WHEELS.length)].id;
                        const rSpoiler = SPOILERS[Math.floor(Math.random() * SPOILERS.length)].id;
                        setKartLoadout((prev) => ({
                          ...prev,
                          body: rBody,
                          wheels: rWheel,
                          spoiler: rSpoiler,
                        }));
                      }}
                      className="px-2 py-0.5 rounded-full bg-amber-900/90 hover:bg-amber-800 border border-amber-400/50 text-[10px] font-bold text-amber-200">
                      Randomize Parts
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {RACERS.map((body) => {
                      const active = body.id === kartLoadout.body;
                      return (
                        <button
                          key={body.id}
                          type="button"
                          onClick={() => {
                            gameAudio.playCrispClick();
                            setKartLoadout((prev) => ({...prev, body: body.id}));
                          }}
                          className={`px-1.5 py-1.5 rounded-lg border text-[10px] font-bold truncate transition ${
                            active
                              ? 'bg-amber-400 text-amber-950 border-white font-black'
                              : 'bg-amber-950/85 text-amber-100/90 border-amber-700/50 hover:border-amber-400/60'
                          }`}>
                          {body.vehicle.split(' ')[0]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Wheels Selector */}
                <div>
                  <div className="text-[11px] font-black uppercase tracking-wider text-amber-300 mb-1">
                    Wheels: {activeWheelProfile.name}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {WHEELS.map((w) => {
                      const active = w.id === kartLoadout.wheels;
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => {
                            gameAudio.playCrispClick();
                            setKartLoadout((prev) => ({...prev, wheels: w.id}));
                          }}
                          className={`p-1.5 rounded-lg border text-left transition flex items-center gap-1.5 ${
                            active
                              ? 'bg-amber-500/30 border-amber-300 ring-1 ring-amber-300'
                              : 'bg-amber-950/85 border-amber-700/50 hover:border-amber-400/60'
                          }`}>
                          <span
                            style={{
                              backgroundColor: w.tireColor,
                              borderColor: w.hubColor,
                            }}
                            className="w-4 h-4 rounded-full border-2 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-[10px] font-black text-amber-100 truncate">
                              {w.name}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Spoiler / Booster Selector */}
                <div>
                  <div className="text-[11px] font-black uppercase tracking-wider text-amber-300 mb-1">
                    Spoiler / Booster: {activeSpoilerProfile.name}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {SPOILERS.map((s) => {
                      const active = s.id === kartLoadout.spoiler;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            gameAudio.playCrispClick();
                            setKartLoadout((prev) => ({...prev, spoiler: s.id}));
                          }}
                          className={`p-1.5 rounded-lg border text-left transition flex items-center gap-1.5 ${
                            active
                              ? 'bg-amber-500/30 border-amber-300 ring-1 ring-amber-300'
                              : 'bg-amber-950/85 border-amber-700/50 hover:border-amber-400/60'
                          }`}>
                          <span
                            style={{
                              backgroundColor: s.colorA,
                              borderColor: s.colorB,
                            }}
                            className="w-4 h-4 rounded border-2 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-[10px] font-black text-amber-100 truncate">
                              {s.name}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Live Build Summary & Stat Bars */}
            <div className="w-full p-2.5 rounded-xl bg-amber-950/90 border border-amber-500/40 mb-3 text-left">
              <div className="text-[11px] font-bold text-amber-200 mb-1.5 truncate">
                {activeRacerProfile.driver} · {activeBodyProfile.vehicle} ·{' '}
                {activeWheelProfile.name} · {activeSpoilerProfile.name}
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] font-bold">
                <div className="flex items-center gap-1.5">
                  <span className="w-12 text-amber-300">SPEED</span>
                  <div className="flex-1 h-2 rounded-full bg-amber-900 overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-all duration-200"
                      style={{width: `${kartStats.bars.speed}%`}}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-12 text-emerald-300">ACCEL</span>
                  <div className="flex-1 h-2 rounded-full bg-amber-900 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-200"
                      style={{width: `${kartStats.bars.accel}%`}}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-12 text-cyan-300">HANDL</span>
                  <div className="flex-1 h-2 rounded-full bg-amber-900 overflow-hidden">
                    <div
                      className="h-full bg-cyan-400 transition-all duration-200"
                      style={{width: `${kartStats.bars.handling}%`}}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-12 text-rose-300">BOOST</span>
                  <div className="flex-1 h-2 rounded-full bg-amber-900 overflow-hidden">
                    <div
                      className="h-full bg-rose-400 transition-all duration-200"
                      style={{width: `${kartStats.bars.boost}%`}}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-2 w-full">
              {startTab === 'ROSTER' && (
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setStartTab('GARAGE');
                  }}
                  className="min-h-[48px] px-4 py-2.5 rounded-full bg-amber-900/90 hover:bg-amber-800 border border-amber-400/60 text-amber-100 font-black text-xs flex items-center justify-center gap-1.5 shrink-0 transition">
                  <Settings size={16} />
                  <span>CUSTOMIZE</span>
                </button>
              )}
              <button
                type="button"
                onClick={initGame}
                autoFocus
                data-testid="start-button"
                className="flex-1 min-h-[48px] bg-amber-400 hover:bg-yellow-300 text-amber-950 px-5 py-2.5 rounded-full font-black text-base transition flex items-center justify-center gap-2 shadow-lg">
                <Play size={20} />
                <span>START RACE</span>
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* GAME MENU (PAUSE OVERLAY) */}
      {isGameMenuOpen && gameState.status === 'PLAYING' && (
        <MenuOverlay tone="neutral" zIndex={40}>
          <div className="w-full max-w-sm bg-[#2b1608] border-2 border-amber-400 rounded-2xl p-6 shadow-2xl flex flex-col items-center gap-3">
            <h2 className="text-3xl font-black text-amber-300 mb-1">PAUSED</h2>
            <p className="text-xs text-amber-200/80 mb-2">
              Circuit {gameState.level}: {activeCircuit.name}
            </p>

            <button
              type="button"
              autoFocus
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGameMenuOpen(false);
              }}
              className="w-full min-h-[48px] bg-amber-400 hover:bg-yellow-300 text-amber-950 rounded-full font-black text-base flex items-center justify-center gap-2 transition">
              <Play size={18} />
              Resume Race
            </button>

            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGameMenuOpen(false);
                startRun(gameStateRef.current.level, levelStartScoreRef.current);
              }}
              className="w-full min-h-[48px] bg-amber-900 hover:bg-amber-800 text-amber-100 border border-amber-400/50 rounded-full font-bold text-sm flex items-center justify-center gap-2 transition">
              <RotateCw size={16} />
              Try Level Again
            </button>

            <div className="grid grid-cols-2 gap-2.5 w-full">
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsMusicMuted((prev) => !prev);
                }}
                className="min-h-[48px] bg-amber-900/80 hover:bg-amber-800 text-amber-100 border border-amber-400/40 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition">
                {isMusicMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                <span>Music: {isMusicMuted ? 'Off' : 'On'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextMuted = gameAudio.toggleMute();
                  setIsSfxMuted(nextMuted);
                  if (!nextMuted) gameAudio.playCrispClick();
                }}
                className="min-h-[48px] bg-amber-900/80 hover:bg-amber-800 text-amber-100 border border-amber-400/40 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition">
                {isSfxMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                <span>SFX: {isSfxMuted ? 'Off' : 'On'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                setHowToPlaySource('GAME_MENU');
                setIsHowToPlayOpen(true);
              }}
              className="w-full min-h-[48px] bg-amber-900/80 hover:bg-amber-800 text-amber-100 border border-amber-400/40 rounded-full font-bold text-sm flex items-center justify-center gap-2 transition">
              <Info size={16} />
              How to Play
            </button>

            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGameMenuOpen(false);
                setIsHowToPlayOpen(false);
                setGameState((prev) => ({...prev, status: 'START'}));
              }}
              className="w-full min-h-[48px] bg-rose-900/80 hover:bg-rose-800 text-rose-100 border border-rose-400/40 rounded-full font-bold text-sm flex items-center justify-center transition">
              Quit to Menu
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* HOW TO PLAY OVERLAY (zIndex 60 renders above Game Menu with dark backdrop) */}
      {isHowToPlayOpen && (
        <div className="fixed inset-0 z-[60] bg-black/90 overflow-y-auto touch-auto">
          <div className="min-h-full flex flex-col items-center p-4">
            <div className="m-auto w-full max-w-md bg-[#2b1608] border-2 border-amber-400 rounded-2xl p-6 shadow-2xl flex flex-col items-center">
              <h2 className="text-3xl font-black text-amber-300 mb-3">
                HOW TO PLAY
              </h2>
              <div className="w-full space-y-2.5 text-sm text-amber-100 mb-5">
                <div className="p-3 rounded-xl bg-amber-900/70 border border-amber-400/40">
                  <div className="font-black text-amber-300">
                    1. Drive &amp; Brake Fast!
                  </div>
                  <p className="text-xs text-amber-100/90 mt-0.5">
                    {isMobile ? (
                      <>
                        Drag the <strong>left circle stick</strong> up to drive
                        and left/right to steer (car coasts when released). Pull
                        down or tap <strong>BRAKE</strong> inside glowing yellow
                        Brake Zones to drift, score{' '}
                      </>
                    ) : (
                      <>
                        Press <strong>S / Down</strong> inside glowing yellow
                        Brake Zones before tight turns to carve crisp drifts,
                        score{' '}
                      </>
                    )}
                    <strong>+{getConfig('perfectBrakeBonus')}</strong>{' '}
                    points, and charge your Maple Boost!
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-amber-900/70 border border-amber-400/40">
                  <div className="font-black text-yellow-300">
                    2. Unleash Maple Boost
                  </div>
                  <p className="text-xs text-amber-100/90 mt-0.5">
                    Hold <strong>Spacebar</strong> (or <strong>BOOST</strong>)
                    coming out of corners for blazing golden exhaust speed!
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-amber-900/70 border border-amber-400/40">
                  <div className="font-black text-cyan-300">
                    3. Pickups &amp; Hazards
                  </div>
                  <p className="text-xs text-amber-100/90 mt-0.5">
                    Grab golden <strong>Butter Coins</strong> (+{getConfig('coinScore')})
                    and cyan <strong>Espresso Pods</strong> for instant boost.
                    Dodge sticky crimson <strong>Jam Puddles</strong>!
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-amber-900/70 border border-amber-400/40">
                  <div className="font-black text-emerald-300">
                    4. Beat the Morning Rush
                  </div>
                  <p className="text-xs text-amber-100/90 mt-0.5">
                    Complete 3 laps in the Top 5 before the timer runs out to
                    advance across all 3 breakfast kingdoms!
                  </p>
                </div>
              </div>

              <button
                type="button"
                autoFocus
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsHowToPlayOpen(false);
                  if (howToPlaySource === 'GAME_MENU') {
                    setIsGameMenuOpen(true);
                  }
                }}
                className="w-full min-h-[48px] bg-amber-400 hover:bg-yellow-300 text-amber-950 rounded-full font-black text-base transition">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LEVEL COMPLETE (Circuits 1 & 2) */}
      {gameState.status === 'LEVEL_COMPLETE' && (
        <MenuOverlay tone="victory" zIndex={40}>
          <div className="w-full max-w-md bg-[#1d2e1b] border-2 border-emerald-400 rounded-2xl p-6 shadow-2xl flex flex-col items-center text-center">
            <Trophy size={40} className="text-amber-300 mb-2" />
            <h2 className="text-3xl font-black text-emerald-300 mb-1">
              CIRCUIT CLEARED!
            </h2>
            <p className="text-sm text-emerald-100 mb-4">
              {activeCircuit.name} · Finished{' '}
              <strong>
                {formatOrdinal((gameState.lastPlacement as number) || 1)}
              </strong>{' '}
              Place!
            </p>
            <div className="px-4 py-2 rounded-xl bg-emerald-950/80 border border-emerald-400/40 text-amber-300 font-black text-lg mb-5">
              Total Score: {gameState.score}
            </div>
            <button
              type="button"
              autoFocus
              onClick={handleNextCircuit}
              className="w-full min-h-[48px] bg-emerald-400 hover:bg-emerald-300 text-emerald-950 rounded-full font-black text-lg flex items-center justify-center gap-2 transition shadow-lg">
              <Play size={20} />
              NEXT CIRCUIT
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* GAME OVER */}
      {gameState.status === 'GAME_OVER' && (
        <Overlay
          title="RACE OVER!"
          description={`${
            (gameState.endReason as string) || 'Missed the podium!'
          } Final Score: ${gameState.score}`}
          actionLabel="TRY AGAIN"
          onAction={initGame}
          icon={<RotateCw size={22} />}
          tone="danger"
        />
      )}

      {/* VICTORY (Final Circuit 3 Cleared) */}
      {gameState.status === 'VICTORY' && (
        <Overlay
          title="MORNING CUP CHAMPION!"
          description={`${activeRacerProfile.driver} (${activeRacerProfile.country}) wins the BREAKFAST Grand Prix (${formatOrdinal(
            (gameState.lastPlacement as number) || 1,
          )} place)! Final Score: ${gameState.score}`}
          actionLabel="PLAY AGAIN"
          onAction={resetGame}
          icon={<Trophy size={22} />}
          tone="victory"
        />
      )}
    </div>
  );
}
