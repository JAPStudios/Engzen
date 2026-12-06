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
  AVAILABLE_MUSIC_TRACKS,
  COSTUMES,
  type CostumeId,
  type CourseSegment,
  type CourseTileKind,
  type CustomCourse,
  DISCIPLINES,
  type DisciplineId,
  EQUIPMENT_ITEMS,
  type EquipmentId,
  FEATURED_CHALLENGES,
  getConfig,
  THEME,
  TOTAL_LEVELS,
  TRICKS,
  type TrickId,
} from './constants';
import {Game, type RunnerHudTelemetry, type SwipeCommand} from './Game';
import {createInitialInputSnapshot, type InputSnapshot} from './input';
import BackgroundMusic from './utils/BackgroundMusic';
import {
  gameAudio,
  GameState,
  MenuOverlay,
  useIsMobile,
} from './utils/helper';
import {
  usePlayground,
  usePlaygroundGameLifecycle,
  usePlaygroundResume,
  useRpc,
} from './utils/usePlayground';

export interface TouchState {
  stickX: number;
  stickY: number;
  stickActive: boolean;
  held: Record<string, boolean>;
  taps: Record<string, number>;
  usingTouch: boolean;
}

const isCoarsePointer = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer: coarse)').matches ?? false);

export const createTouchState = (
  usingTouch = isCoarsePointer(),
): TouchState => ({
  stickX: 0,
  stickY: 0,
  stickActive: false,
  held: {},
  taps: {},
  usingTouch,
});

export function useTouchMode(
  touch: React.MutableRefObject<TouchState>,
): boolean {
  const [showTouchControls, setShowTouchControls] = useState(isCoarsePointer);
  useEffect(() => {
    touch.current.usingTouch = isCoarsePointer();
    let deferredTouch: boolean | null = null;
    let flushTimer = 0;
    const clearDeferred = () => {
      deferredTouch = null;
      if (flushTimer) {
        window.clearTimeout(flushTimer);
        flushTimer = 0;
      }
    };
    const clearActiveTouches = () => {
      Object.assign(touch.current, {
        stickX: 0,
        stickY: 0,
        stickActive: false,
        held: {},
        taps: {},
      });
    };
    const onPointerDown = (e: PointerEvent) => {
      const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
      touch.current.usingTouch = isTouch;
      if (!isTouch) clearActiveTouches();
      const inModal = (e.target as Element | null)?.closest?.(
        '[data-playground-modal="true"], [data-overlay-container], dialog, [role="dialog"]',
      );
      if (inModal) {
        if (flushTimer) {
          window.clearTimeout(flushTimer);
          flushTimer = 0;
        }
        deferredTouch = isTouch;
        return;
      }
      clearDeferred();
      setShowTouchControls(isTouch);
    };
    const flushNow = () => {
      if (deferredTouch === null) return;
      const next = deferredTouch;
      clearDeferred();
      if (!next) clearActiveTouches();
      setShowTouchControls(next);
    };
    const scheduleFallbackFlush = () => {
      if (deferredTouch === null) return;
      if (flushTimer) window.clearTimeout(flushTimer);
      flushTimer = window.setTimeout(flushNow, 120);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (
        e.isComposing ||
        e.keyCode === 229 ||
        el?.isContentEditable ||
        el?.closest?.('input, textarea, select')
      ) {
        return;
      }
      if (
        e.key === 'Unidentified' ||
        e.key.startsWith('AudioVolume') ||
        e.key.startsWith('Media')
      ) {
        return;
      }
      clearDeferred();
      touch.current.usingTouch = false;
      clearActiveTouches();
      setShowTouchControls(false);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('click', flushNow, false);
    window.addEventListener('pointerup', scheduleFallbackFlush, true);
    window.addEventListener('pointercancel', scheduleFallbackFlush, true);
    window.addEventListener('blur', flushNow);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      clearDeferred();
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('click', flushNow, false);
      window.removeEventListener('pointerup', scheduleFallbackFlush, true);
      window.removeEventListener('pointercancel', scheduleFallbackFlush, true);
      window.removeEventListener('blur', flushNow);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [touch]);
  return showTouchControls;
}

export function useTouchReset(
  touch: React.MutableRefObject<TouchState>,
  resetKey?: unknown,
  showTouchControls?: boolean,
  isGameMenuOpen?: boolean,
) {
  useEffect(() => {
    touch.current = createTouchState(touch.current.usingTouch);
  }, [touch, resetKey, isGameMenuOpen]);
  useEffect(() => {
    if (showTouchControls === false) {
      touch.current = createTouchState(touch.current.usingTouch);
    }
  }, [touch, showTouchControls]);
  useEffect(() => {
    const reset = () => {
      touch.current = createTouchState(touch.current.usingTouch);
    };
    const onVisibility = () => {
      if (document.hidden) reset();
    };
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [touch]);
}

function useSwipes(
  swipe: React.MutableRefObject<SwipeCommand | null>,
  enabled: boolean,
) {
  useEffect(() => {
    if (!enabled) {
      swipe.current = null;
      return;
    }
    let id: number | null = null;
    let fired = false;
    let x0 = 0;
    let y0 = 0;
    let t0 = 0;
    const down = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (
        target?.closest?.(
          'button, header, [data-playground-modal="true"], [role="dialog"]',
        )
      ) {
        return;
      }
      if (id !== null && !e.isPrimary) return;
      [id, fired, x0, y0, t0] = [
        e.pointerId,
        false,
        e.clientX,
        e.clientY,
        performance.now(),
      ];
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id || fired) return;
      const dx = e.clientX - x0;
      const dy = e.clientY - y0;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
      fired = true;
      const dir =
        Math.abs(dx) > Math.abs(dy)
          ? dx > 0
            ? 'right'
            : 'left'
          : dy > 0
            ? 'down'
            : 'up';
      swipe.current = {dir, at: performance.now()};
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      if (!fired) {
        const dist = Math.hypot(e.clientX - x0, e.clientY - y0);
        if (dist < 14 && performance.now() - t0 < 260) {
          swipe.current = {dir: 'tap', at: performance.now()};
        }
      }
      id = null;
    };
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [swipe, enabled]);
}

const INITIAL_HUD: RunnerHudTelemetry = {
  distance: 0,
  speedKmh: 0,
  sparkCoinsRun: 0,
  combo: 1,
  routineStep: 0,
  shieldActive: false,
  boostCharge: 100,
  isSlowMo: false,
  callout: 'SPRINT! GO!',
  lastTrickName: null,
  countdownText: null,
  challengeGoalMeters: null,
};

const TILE_CYCLE: CourseTileKind[] = [
  'empty',
  'ramp',
  'low',
  'high',
  'tall',
  'coins',
];

const TILE_LABELS: Record<CourseTileKind, string> = {
  empty: 'Open',
  ramp: 'Ramp',
  low: 'Hurdle',
  high: 'Bar',
  tall: 'Block',
  coins: 'Coins',
};

const DEFAULT_DRAFT_SEGMENTS: CourseSegment[] = [
  {lane: 1, kind: 'ramp'},
  {lane: 0, kind: 'low'},
  {lane: 2, kind: 'coins'},
  {lane: 1, kind: 'high'},
  {lane: 0, kind: 'tall'},
  {lane: 2, kind: 'ramp'},
  {lane: 1, kind: 'low'},
  {lane: 1, kind: 'coins'},
];

export default function App() {
  const {sdk, isReady} = usePlayground();
  const [exitChat] = useRpc<Record<string, unknown>, void>('ExitChat');
  const isMobile = useIsMobile();
  const sharedInputRef = useRef<InputSnapshot>(createInitialInputSnapshot());
  const touchRef = useRef<TouchState>(createTouchState());
  const showTouchControls = useTouchMode(touchRef);
  const swipeRef = useRef<SwipeCommand | null>(null);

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
  const [hud, setHud] = useState<RunnerHudTelemetry>(INITIAL_HUD);

  // Overlay & Audio states
  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false);
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState(false);
  const [howToPlaySource, setHowToPlaySource] = useState<'START' | 'GAME_MENU'>('START');
  const [isMusicMuted, setIsMusicMuted] = useState(false);
  const [isSfxMuted, setIsSfxMuted] = useState(false);
  const [assistOn, setAssistOn] = useState(false);
  const [showControlHint, setShowControlHint] = useState(true);

  useTouchReset(touchRef, gameState.status, showTouchControls, isGameMenuOpen);

  // Hub & Customization States
  const [hubTab, setHubTab] = useState<
    'STYLE' | 'ROUTINE' | 'SHOP' | 'WORKSHOP'
  >('STYLE');
  const [discipline, setDiscipline] = useState<DisciplineId>(
    () =>
      DISCIPLINES[Math.max(0, Math.min(DISCIPLINES.length - 1, startLevel - 1))]?.id ?? 'street_run',
  );
  const [costumeId, setCostumeId] = useState<CostumeId>('blaze');
  const [unlockedCostumes, setUnlockedCostumes] = useState<CostumeId[]>([
    'blaze',
    'street',
  ]);
  const [musicIdx, setMusicIdx] = useState(0);
  const [routine, setRoutine] = useState<TrickId[]>([
    'spin360',
    'backflip',
    'tailgrab',
  ]);
  const [sparkCoins, setSparkCoins] = useState(35);
  const [bestDistance, setBestDistance] = useState(0);
  const [ownedGear, setOwnedGear] = useState<EquipmentId[]>([]);
  const [equippedGear, setEquippedGear] = useState<EquipmentId[]>([]);
  const [reincarnatedBoost, setReincarnatedBoost] = useState(false);

  // Course Workshop & Gallery
  const [courses, setCourses] = useState<CustomCourse[]>(FEATURED_CHALLENGES);
  const [activeCourse, setActiveCourse] = useState<CustomCourse | null>(null);
  const [draftName, setDraftName] = useState('Summit Dash');
  const [draftSegments, setDraftSegments] = useState<CourseSegment[]>(
    DEFAULT_DRAFT_SEGMENTS,
  );
  const [workshopNotice, setWorkshopNotice] = useState<string | null>(null);

  useSwipes(
    swipeRef,
    gameState.status === 'PLAYING' && !isGameMenuOpen && !isHowToPlayOpen,
  );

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

  useEffect(() => {
    if (gameState.status === 'GAME_OVER') {
      gameAudio.playDefeatMotif();
    } else if (gameState.status === 'VICTORY') {
      gameAudio.playVictoryFanfare();
    }
  }, [gameState.status]);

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

  // Escape key toggles Game Menu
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

  const startRun = useCallback(
    (level: number, score: number, useReincarnate = false) => {
      const clampedLevel = Math.max(1, Math.min(TOTAL_LEVELS, level));
      levelStartScoreRef.current = score;
      prevLevelRef.current = clampedLevel;
      runWonRef.current = false;
      Object.assign(sharedInputRef.current, createInitialInputSnapshot());
      swipeRef.current = null;
      setReincarnatedBoost(useReincarnate);
      setIsGameMenuOpen(false);
      setIsHowToPlayOpen(false);
      setHud(INITIAL_HUD);
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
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

  const activeDisc = useMemo(
    () => DISCIPLINES.find((d) => d.id === discipline) ?? DISCIPLINES[0],
    [discipline],
  );

  const initGame = useCallback(() => {
    gameAudio.playConfirmSelect();
    if (persistenceEnabled && !runWonRef.current) {
      startRun(activeDisc.level, levelStartScoreRef.current, false);
    } else {
      startRun(activeDisc.level, 0, false);
    }
  }, [startRun, persistenceEnabled, activeDisc.level]);

  const resetGame = useCallback(() => {
    gameAudio.playConfirmSelect();
    setActiveCourse(null);
    startRun(activeDisc.level, 0, false);
  }, [startRun, activeDisc.level]);

  const handleRunEnd = useCallback(
    (coinsEarned: number, distance: number) => {
      setSparkCoins((prev) => prev + coinsEarned);
      setBestDistance((prev) => Math.max(prev, distance));
    },
    [],
  );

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

  const activeTrack =
    AVAILABLE_MUSIC_TRACKS[musicIdx % AVAILABLE_MUSIC_TRACKS.length];
  const isMusicPlaying = gameState.status === 'PLAYING' || isGameMenuOpen;
  const reincarnationCost = getConfig('reincarnationCost');
  const publishCost = getConfig('publishCost');

  const handleReincarnate = () => {
    if (sparkCoins < reincarnationCost) {
      gameAudio.playErrorBuzz();
      return;
    }
    gameAudio.playLevelUpStinger();
    setSparkCoins((prev) => prev - reincarnationCost);
    startRun(activeDisc.level, 0, true);
  };

  const handleSaveCourse = (publish: boolean) => {
    if (publish && sparkCoins < publishCost) {
      gameAudio.playErrorBuzz();
      setWorkshopNotice(`Need ${publishCost} Spark Coins to publish publicly!`);
      return;
    }
    if (publish) {
      setSparkCoins((prev) => prev - publishCost);
    }
    const cleanName = draftName.trim() || 'Custom Track';
    const newCourse: CustomCourse = {
      id: `custom-${Date.now()}`,
      name: cleanName,
      author: 'You',
      discipline,
      goalMeters: 300,
      published: publish,
      segments: draftSegments.map((s) => ({...s})),
    };
    setCourses((prev) => [newCourse, ...prev]);
    gameAudio.playConfirmSelect();
    setWorkshopNotice(
      publish
        ? `Published "${cleanName}" to Challenge Marketplace!`
        : `Saved "${cleanName}" privately (never lost—publish anytime)!`,
    );
  };

  const handlePublishExistingDraft = (courseId: string) => {
    if (sparkCoins < publishCost) {
      gameAudio.playErrorBuzz();
      setWorkshopNotice(`Need ${publishCost} Spark Coins to publish publicly!`);
      return;
    }
    setSparkCoins((prev) => prev - publishCost);
    setCourses((prev) =>
      prev.map((c) => (c.id === courseId ? {...c, published: true} : c)),
    );
    gameAudio.playConfirmSelect();
    setWorkshopNotice('Course published publicly to Challenge Marketplace!');
  };

  return (
    <div
      style={{fontFamily: THEME.fontFamily}}
      className="fixed inset-0 overflow-hidden touch-none flex flex-col bg-slate-950 text-white select-none">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@500;700;800;900&display=swap');
      `}</style>

      <BackgroundMusic
        url={activeTrack.url}
        isPlaying={isMusicPlaying}
        isMuted={isMusicMuted}
        volume={getConfig('defaultMusicVolume')}
      />

      {/* COMPACT SINGLE-ROW TOP HUD BAR */}
      {gameState.status === 'PLAYING' && (
        <header className="w-full max-w-full overflow-x-hidden flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 px-2 sm:px-3 py-1.5 bg-slate-950/95 border-b border-cyan-400/30 z-10 shrink-0">
          <div className="flex flex-wrap min-w-0 items-center gap-1">
            <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/40 text-[10px] sm:text-xs font-black text-cyan-200 whitespace-nowrap">
              {activeCourse ? activeCourse.name : activeDisc.name}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 text-[10px] sm:text-xs font-bold text-white whitespace-nowrap">
              {hud.challengeGoalMeters
                ? `${hud.distance}/${hud.challengeGoalMeters}m`
                : `${hud.distance}m`}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 text-[10px] sm:text-xs font-black text-emerald-300 whitespace-nowrap">
              {gameState.score} PTS · x{hud.combo}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[10px] sm:text-xs font-black text-amber-300 whitespace-nowrap">
              {sparkCoins + hud.sparkCoinsRun} SC
            </span>
            {hud.shieldActive && (
              <span className="max-[400px]:hidden px-1.5 py-0.5 rounded bg-sky-500/30 border border-sky-300/60 text-[10px] sm:text-xs font-black text-sky-200 whitespace-nowrap">
                SHIELD
              </span>
            )}
          </div>

          <div className="ml-auto shrink-0">
            <button
              type="button"
              aria-label="Open Game Menu"
              data-testid="menu-button"
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGameMenuOpen(true);
              }}
              className="min-w-[48px] min-h-[48px] px-3 py-1.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 active:scale-95 text-slate-950 font-black text-xs shadow flex items-center justify-center gap-1 transition">
              <Pause size={14} />
              <span>Menu</span>
            </button>
          </div>
        </header>
      )}

      {/* 3D CANVAS VIEWPORT */}
      <div className="flex-1 w-full min-h-0 relative overflow-hidden">
        <div className="absolute inset-0">
          <Game
            runKey={gameKey}
            discipline={activeCourse ? activeCourse.discipline : discipline}
            costumeId={costumeId}
            routine={routine}
            equippedGear={equippedGear}
            activeCourse={activeCourse}
            reincarnatedBoost={reincarnatedBoost}
            assistOn={assistOn}
            usingTouch={touchRef.current.usingTouch}
            gameState={gameState}
            setGameState={setGameState}
            gameStateRef={gameStateRef}
            externalInputRef={sharedInputRef}
            swipeRef={swipeRef}
            isPausedOverlay={isGameMenuOpen || isHowToPlayOpen}
            onHudUpdate={setHud}
            onRunEnd={handleRunEnd}
          />
        </div>

        {/* Post-Start Launch Countdown Badge */}
        {gameState.status === 'PLAYING' &&
          hud.countdownText &&
          !isGameMenuOpen && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
              <div className="px-6 py-3 rounded-2xl bg-slate-950/85 border-2 border-cyan-400 text-cyan-300 font-black text-3xl sm:text-4xl shadow-2xl">
                {hud.countdownText}
              </div>
            </div>
          )}

        {/* Trick / Routine Callout Badge */}
        {gameState.status === 'PLAYING' &&
          hud.callout &&
          !hud.countdownText && (
            <div className="absolute top-2.5 left-1/2 -translate-x-1/2 pointer-events-none z-10">
              <div className="px-3.5 py-1 rounded-full bg-amber-400 text-slate-950 border-2 border-white font-black text-xs shadow-lg whitespace-nowrap">
                {hud.callout}
              </div>
            </div>
          )}

        {/* Transient Swipe / Keyboard Hint (auto-hides after 5s) */}
        {gameState.status === 'PLAYING' &&
          showControlHint &&
          !isGameMenuOpen && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 pointer-events-none z-10">
              <div className="px-3 py-1 rounded-full bg-slate-950/80 border border-cyan-400/40 text-cyan-100 text-[11px] font-semibold whitespace-nowrap">
                {showTouchControls
                  ? 'Swipe Left/Right: Lane · Swipe Up: Jump · Swipe Down: Duck · Tap: Mid-Air Trick / Boost'
                  : 'A/D: Lane · W/Space: Jump & Trick · S: Duck/Drop · Q/Shift: Boost · Esc: Menu'}
              </div>
            </div>
          )}
      </div>

      {/* START HUB MODAL: DISCIPLINES, STYLE/MUSIC, ROUTINE, GEAR SHOP & WORKSHOP */}
      {gameState.status === 'START' && !autoStartPending && !isHowToPlayOpen && (
        <MenuOverlay tone="neutral" zIndex={40}>
          <div className="w-full max-w-xl max-h-[calc(100dvh-16px)] overflow-y-auto bg-slate-900/90 backdrop-blur-md border-2 border-cyan-400 rounded-2xl p-4 sm:p-5 [@media(max-height:450px)]:p-3 gap-2.5 [@media(max-height:450px)]:gap-1.5 shadow-2xl flex flex-col items-center text-center">
            <div className="flex items-center justify-between w-full gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[11px] font-black">
                {sparkCoins} SPARK COINS · BEST {bestDistance}m
              </span>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setHowToPlaySource('START');
                  setIsHowToPlayOpen(true);
                }}
                className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 border border-cyan-400/40 text-cyan-100 text-[11px] font-bold flex items-center gap-1 transition">
                <Info size={13} />
                <span>How to Play</span>
              </button>
            </div>

            <h1 className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl leading-tight font-black text-cyan-300 tracking-tight">
              {getConfig('title')}
            </h1>

            <p className="[@media(max-height:450px)]:hidden line-clamp-2 text-xs text-slate-200">
              One-life endless runs across 5 athletic worlds. Plan trick routines,
              unlock gear &amp; build custom obstacle courses!
            </p>

            {/* 5 Athletic Disciplines */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 w-full">
              {DISCIPLINES.map((d) => {
                const active = discipline === d.id && !activeCourse;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      setActiveCourse(null);
                      setDiscipline(d.id);
                    }}
                    className={`p-2 rounded-xl border text-left transition ${
                      active
                        ? 'bg-cyan-500/25 border-cyan-300 ring-1 ring-cyan-300'
                        : 'bg-slate-800/90 border-slate-700 hover:border-cyan-400/50'
                    }`}>
                    <div className="text-[11px] font-black text-white truncate">
                      {d.name}
                    </div>
                    <div className="[@media(max-height:450px)]:hidden text-[10px] text-cyan-200/80 truncate">
                      {d.speedMult > 1.05 ? 'Fast Pace' : 'Flow Pace'}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* PRIMARY CTA ABOVE CUSTOMIZATION TABS (guaranteed above 800x360 fold!) */}
            <button
              type="button"
              onClick={initGame}
              autoFocus
              data-testid="start-button"
              className="w-full min-h-[48px] bg-cyan-400 hover:bg-cyan-300 text-slate-950 px-5 py-2.5 [@media(max-height:450px)]:py-2 rounded-full font-black text-base sm:text-lg [@media(max-height:450px)]:text-sm transition flex items-center justify-center gap-2 shadow-lg shrink-0">
              <Play size={19} />
              <span>
                {activeCourse
                  ? `RUN CHALLENGE: ${activeCourse.name.toUpperCase()}`
                  : `START ${activeDisc.name.toUpperCase()} RUN`}
              </span>
            </button>

            {/* Hub Customization Tabs */}
            <div className="grid grid-cols-4 gap-1 w-full bg-slate-950 p-1 rounded-xl border border-slate-700">
              {(
                [
                  ['STYLE', 'Style'],
                  ['ROUTINE', 'Routine'],
                  ['SHOP', 'Gear'],
                  ['WORKSHOP', 'Courses'],
                ] as const
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setHubTab(tabKey);
                  }}
                  className={`min-h-[38px] rounded-lg font-black text-[11px] transition ${
                    hubTab === tabKey
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}>
                  {label}
                </button>
              ))}
            </div>

            {/* TAB 1: COSTUMES & MUSIC */}
            {hubTab === 'STYLE' && (
              <div className="w-full space-y-2 text-left">
                <div className="text-[11px] font-black uppercase text-cyan-300">
                  Athlete Costume
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {COSTUMES.map((c) => {
                    const owned = unlockedCostumes.includes(c.id);
                    const active = costumeId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          if (owned) {
                            gameAudio.playCrispClick();
                            setCostumeId(c.id);
                          } else if (sparkCoins >= c.cost) {
                            gameAudio.playConfirmSelect();
                            setSparkCoins((p) => p - c.cost);
                            setUnlockedCostumes((p) => [...p, c.id]);
                            setCostumeId(c.id);
                          } else {
                            gameAudio.playErrorBuzz();
                          }
                        }}
                        className={`p-2 rounded-xl border flex items-center gap-2 transition ${
                          active
                            ? 'bg-cyan-500/25 border-cyan-300'
                            : 'bg-slate-800/80 border-slate-700 hover:border-slate-500'
                        }`}>
                        <span
                          style={{
                            backgroundColor: c.clothesColor,
                            borderColor: c.auraColor,
                          }}
                          className="w-6 h-6 rounded-full border-2 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-black text-white truncate">
                            {c.name}
                          </div>
                          <div className="text-[10px] text-amber-300 font-bold">
                            {owned
                              ? active
                                ? 'Equipped'
                                : 'Owned'
                              : `Unlock: ${c.cost} SC`}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="text-[11px] font-black uppercase text-cyan-300 pt-1">
                  Run Soundtrack
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {AVAILABLE_MUSIC_TRACKS.map((trk, i) => (
                    <button
                      key={trk.name}
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setMusicIdx(i);
                      }}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold text-left truncate transition ${
                        musicIdx === i
                          ? 'bg-amber-400 text-slate-950 border-white font-black'
                          : 'bg-slate-800 text-slate-200 border-slate-700'
                      }`}>
                      {trk.name.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 2: PLANNED TRICK ROUTINE */}
            {hubTab === 'ROUTINE' && (
              <div className="w-full space-y-2 text-left">
                <div className="text-[11px] text-slate-300">
                  Tap mid-air (Space / Q / Tap) to execute your 3-trick sequence
                  and escalate your score multiplier!
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {routine.map((tid, slotIdx) => {
                    const tr = TRICKS.find((t) => t.id === tid) ?? TRICKS[0];
                    return (
                      <button
                        key={slotIdx}
                        type="button"
                        onClick={() => {
                          gameAudio.playCrispClick();
                          const nextIdx =
                            (TRICKS.findIndex((t) => t.id === tid) + 1) %
                            TRICKS.length;
                          setRoutine((prev) =>
                            prev.map((v, i) =>
                              i === slotIdx ? TRICKS[nextIdx].id : v,
                            ),
                          );
                        }}
                        className="p-2 rounded-xl bg-slate-800 border border-cyan-400/50 hover:border-cyan-300 text-center">
                        <div className="text-[10px] font-bold text-cyan-300">
                          SLOT {slotIdx + 1}
                        </div>
                        <div className="text-xs font-black text-white truncate">
                          {tr.name}
                        </div>
                        <div className="text-[10px] text-amber-300 font-bold">
                          +{tr.points} Base
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: GEAR & ASSISTIVE BOOSTS SHOP */}
            {hubTab === 'SHOP' && (
              <div className="w-full space-y-1.5 text-left">
                {EQUIPMENT_ITEMS.map((item) => {
                  const owned = ownedGear.includes(item.id);
                  const equipped = equippedGear.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      className="p-2 rounded-xl bg-slate-800/90 border border-slate-700 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-black text-white">
                          {item.name}
                        </div>
                        <div className="text-[10px] text-slate-300">
                          {item.description}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (!owned) {
                            if (sparkCoins < item.cost) {
                              gameAudio.playErrorBuzz();
                              return;
                            }
                            gameAudio.playConfirmSelect();
                            setSparkCoins((p) => p - item.cost);
                            setOwnedGear((p) => [...p, item.id]);
                            setEquippedGear((p) => [...p, item.id]);
                          } else {
                            gameAudio.playCrispClick();
                            setEquippedGear((p) =>
                              equipped
                                ? p.filter((g) => g !== item.id)
                                : [...p, item.id],
                            );
                          }
                        }}
                        className={`min-h-[38px] px-3 py-1 rounded-lg font-black text-[11px] shrink-0 transition ${
                          equipped
                            ? 'bg-emerald-400 text-slate-950'
                            : owned
                              ? 'bg-cyan-500 text-slate-950'
                              : 'bg-amber-400 text-slate-950'
                        }`}>
                        {equipped
                          ? 'ON'
                          : owned
                            ? 'EQUIP'
                            : `${item.cost} SC`}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* TAB 4: SOLO COURSE WORKSHOP & CHALLENGE MARKETPLACE */}
            {hubTab === 'WORKSHOP' && (
              <div className="w-full space-y-2 text-left">
                <div className="text-[11px] font-black uppercase text-cyan-300">
                  Challenge Marketplace (Select to Play)
                </div>
                <div className="grid grid-cols-2 gap-1.5 max-h-28 overflow-y-auto">
                  {courses.map((c) => {
                    const selected = activeCourse?.id === c.id;
                    return (
                      <div
                        key={c.id}
                        className={`p-1.5 rounded-lg border text-left transition flex items-center justify-between gap-1 ${
                          selected
                            ? 'bg-emerald-500/25 border-emerald-300'
                            : 'bg-slate-800 border-slate-700 hover:border-cyan-400/50'
                        }`}>
                        <button
                          type="button"
                          onClick={() => {
                            gameAudio.playCrispClick();
                            setActiveCourse(selected ? null : c);
                            if (!selected) setDiscipline(c.discipline);
                          }}
                          className="min-w-0 flex-1 text-left">
                          <div className="text-[11px] font-black text-white truncate">
                            {c.name}
                          </div>
                          <div className="text-[9px] text-amber-300 font-bold truncate">
                            {c.discipline.replace('_', ' ')} ·{' '}
                            {c.published ? 'Public' : 'Draft'} · {c.goalMeters}m
                          </div>
                        </button>
                        {!c.published && (
                          <button
                            type="button"
                            onClick={() => handlePublishExistingDraft(c.id)}
                            className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-black text-[9px] shrink-0">
                            Pub ({publishCost})
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-slate-700 pt-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-black uppercase text-amber-300">
                      Build Custom Course ({activeDisc.name})
                    </span>
                    <input
                      type="text"
                      value={draftName}
                      maxLength={22}
                      onChange={(e) => setDraftName(e.target.value)}
                      className="px-2 py-0.5 rounded bg-slate-950 border border-slate-600 text-xs text-white w-36"
                      aria-label="Course Name"
                    />
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {draftSegments.map((seg, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          gameAudio.playCrispClick();
                          const nextKind =
                            TILE_CYCLE[
                              (TILE_CYCLE.indexOf(seg.kind) + 1) %
                                TILE_CYCLE.length
                            ];
                          const nextLane =
                            nextKind === 'empty'
                              ? ((seg.lane + 1) % 3) as 0 | 1 | 2
                              : seg.lane;
                          setDraftSegments((prev) =>
                            prev.map((s, i) =>
                              i === idx
                                ? {lane: nextLane, kind: nextKind}
                                : s,
                            ),
                          );
                        }}
                        className="p-1 rounded bg-slate-800 border border-slate-600 text-[10px] font-bold text-center hover:border-cyan-400">
                        <div className="text-cyan-300">
                          L{seg.lane + 1}
                        </div>
                        <div className="text-white truncate">
                          {TILE_LABELS[seg.kind]}
                        </div>
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSaveCourse(false)}
                      className="flex-1 min-h-[38px] rounded-lg bg-slate-700 hover:bg-slate-600 text-white font-bold text-[11px]">
                      Save Draft (Free)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveCourse(true)}
                      className="flex-1 min-h-[38px] rounded-lg bg-amber-400 hover:bg-yellow-300 text-slate-950 font-black text-[11px]">
                      Publish ({publishCost} SC)
                    </button>
                  </div>
                  {workshopNotice && (
                    <div className="text-[10px] font-bold text-emerald-300">
                      {workshopNotice}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </MenuOverlay>
      )}

      {/* PAUSE / GAME MENU OVERLAY */}
      {isGameMenuOpen && gameState.status === 'PLAYING' && (
        <MenuOverlay tone="neutral" zIndex={40}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto bg-slate-900 border-2 border-cyan-400 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl flex flex-col items-center">
            <h2 className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl leading-tight font-black text-cyan-300">
              PAUSED
            </h2>

            {/* ONLY Resume is full-width */}
            <button
              type="button"
              autoFocus
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGameMenuOpen(false);
                if (document.activeElement instanceof HTMLElement) {
                  document.activeElement.blur();
                }
              }}
              className="w-full min-h-[48px] px-4 py-2.5 [@media(max-height:450px)]:py-2 bg-cyan-400 hover:bg-cyan-300 text-slate-950 rounded-full font-black text-base sm:text-lg [@media(max-height:450px)]:text-sm flex items-center justify-center gap-2 transition">
              <Play size={18} />
              <span>Resume</span>
            </button>

            {/* ALL secondary buttons in 2-col grid */}
            <div className="w-full grid grid-cols-2 gap-2 [@media(max-height:450px)]:gap-1.5">
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsGameMenuOpen(false);
                  startRun(
                    gameStateRef.current.level,
                    levelStartScoreRef.current,
                    false,
                  );
                }}
                className="min-h-[48px] px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition">
                <RotateCw size={15} />
                <span>Try Level Again</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsGameMenuOpen(false);
                  setIsHowToPlayOpen(false);
                  setGameState((prev) => ({...prev, status: 'START'}));
                }}
                className="min-h-[48px] px-3 py-2 bg-rose-900/90 hover:bg-rose-800 text-rose-100 border border-rose-400/50 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center transition">
                Quit to Menu
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsMusicMuted((prev) => !prev);
                }}
                className="min-h-[48px] px-3 py-2 bg-slate-800 hover:bg-slate-700 text-cyan-100 border border-slate-600 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition">
                {isMusicMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                <span>Music: {isMusicMuted ? 'Off' : 'On'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextMuted = gameAudio.toggleMute();
                  setIsSfxMuted(nextMuted);
                  if (!nextMuted) gameAudio.playCrispClick();
                }}
                className="min-h-[48px] px-3 py-2 bg-slate-800 hover:bg-slate-700 text-cyan-100 border border-slate-600 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition">
                {isSfxMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                <span>SFX: {isSfxMuted ? 'Off' : 'On'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setAssistOn((prev) => !prev);
                }}
                className="min-h-[48px] px-3 py-2 bg-slate-800 hover:bg-slate-700 text-amber-200 border border-slate-600 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition">
                <Settings size={15} />
                <span>Assist: {assistOn ? 'On' : 'Off'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setHowToPlaySource('GAME_MENU');
                  setIsHowToPlayOpen(true);
                }}
                className="min-h-[48px] px-3 py-2 bg-slate-800 hover:bg-slate-700 text-cyan-100 border border-slate-600 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition">
                <Info size={15} />
                <span>How to Play</span>
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* HOW TO PLAY OVERLAY */}
      {isHowToPlayOpen && (
        <div className="fixed inset-0 z-[60] bg-black/90 overflow-y-auto touch-auto">
          <div className="min-h-full flex flex-col items-center p-4">
            <div className="m-auto w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto bg-slate-900 border-2 border-cyan-400 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl flex flex-col items-center">
              <h2 className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl leading-tight font-black text-cyan-300">
                HOW TO PLAY
              </h2>
              <div className="w-full space-y-2 text-xs text-slate-100">
                <div className="p-2.5 rounded-xl bg-slate-800 border border-cyan-500/30">
                  <div className="font-black text-cyan-300">
                    1. Dodge &amp; Duck
                  </div>
                  <p className="mt-0.5 text-slate-200">
                    {isMobile
                      ? 'Swipe Left/Right anywhere to switch lanes, Swipe Up to jump low hurdles/ramps, and Swipe Down to duck under high bars.'
                      : 'Press A/D (or Left/Right) to switch lanes, W/Up/Space to jump over low obstacles, and S/Down to duck under overhead bars.'}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-800 border border-cyan-500/30">
                  <div className="font-black text-amber-300">
                    2. Perform Planned Routine Tricks
                  </div>
                  <p className="mt-0.5 text-slate-200">
                    Tap mid-air (or press Space / Q / Shift) to perform the next
                    trick in your planned routine and stack up to x8 score
                    multipliers!
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-800 border border-cyan-500/30">
                  <div className="font-black text-emerald-300">
                    3. Single Life, Reincarnation &amp; Workshop
                  </div>
                  <p className="mt-0.5 text-slate-200">
                    Collect Spark Coins to unlock costumes, equip shields/boosts,
                    activate a Reincarnation Charm after a wipeout, or publish
                    custom courses!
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
                className="w-full min-h-[48px] bg-cyan-400 hover:bg-cyan-300 text-slate-950 rounded-full font-black text-base transition">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER (Single-Life Crash + Reincarnation Charm Option) */}
      {gameState.status === 'GAME_OVER' && (
        <MenuOverlay tone="danger" zIndex={40}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto bg-slate-900 border-2 border-rose-400 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl flex flex-col items-center text-center">
            <h2 className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl leading-tight font-black text-rose-300">
              SINGLE-LIFE WIPEOUT!
            </h2>
            <p className="text-xs sm:text-sm text-slate-200">
              {(gameState.endReason as string) || 'Single-life run ended!'} ·
              Grade:{' '}
              <strong className="text-amber-300">
                {gameState.score >= 3500
                  ? 'SS'
                  : gameState.score >= 2000
                    ? 'S'
                    : gameState.score >= 900
                      ? 'A'
                      : 'B'}
              </strong>{' '}
              · Best: <strong className="text-cyan-300">{bestDistance}m</strong>{' '}
              · Score:{' '}
              <strong className="text-emerald-300">{gameState.score}</strong> ·
              Spark Coins:{' '}
              <strong className="text-amber-300">{sparkCoins} SC</strong>
            </p>

            <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2">
              <button
                type="button"
                autoFocus
                data-testid="start-button"
                onClick={initGame}
                className="w-full min-h-[48px] px-4 py-2.5 bg-white hover:bg-rose-200 text-slate-950 rounded-full font-black text-base flex items-center justify-center gap-2 transition">
                <RotateCw size={18} />
                <span>START NEW RUN</span>
              </button>
              <button
                type="button"
                onClick={handleReincarnate}
                disabled={sparkCoins < reincarnationCost}
                className={`w-full min-h-[48px] px-4 py-2.5 rounded-full font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 transition ${
                  sparkCoins >= reincarnationCost
                    ? 'bg-amber-400 hover:bg-yellow-300 text-slate-950'
                    : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
                }`}>
                <Zap size={16} />
                <span>REINCARNATE + 1.5X TRICKS ({reincarnationCost} SC)</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                setGameState((prev) => ({...prev, status: 'START'}));
              }}
              className="w-full min-h-[48px] bg-slate-800 hover:bg-slate-700 text-cyan-200 border border-slate-600 rounded-full font-bold text-sm transition">
              Back to Hub &amp; Shop
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* VICTORY (Challenge Course Cleared) */}
      {gameState.status === 'VICTORY' && (
        <MenuOverlay tone="victory" zIndex={40}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto bg-slate-900 border-2 border-emerald-400 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl flex flex-col items-center text-center">
            <Trophy size={36} className="[@media(max-height:450px)]:hidden text-amber-300" />
            <h2 className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl leading-tight font-black text-emerald-300">
              CHALLENGE CLEARED!
            </h2>
            <p className="text-xs sm:text-sm text-slate-200">
              Completed {activeCourse?.name ?? activeDisc.name}! Score:{' '}
              <strong className="text-emerald-300">{gameState.score}</strong> · +15
              Bonus Spark Coins!
            </p>
            <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2">
              <button
                type="button"
                autoFocus
                data-testid="start-button"
                onClick={resetGame}
                className="w-full min-h-[48px] px-4 py-2.5 bg-emerald-400 hover:bg-emerald-300 text-slate-950 rounded-full font-black text-base flex items-center justify-center gap-2 transition">
                <Play size={18} />
                <span>PLAY ENDLESS RUN</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setGameState((prev) => ({...prev, status: 'START'}));
                }}
                className="w-full min-h-[48px] bg-slate-800 hover:bg-slate-700 text-cyan-200 border border-slate-600 rounded-full font-bold text-sm transition">
                Back to Hub
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}
    </div>
  );
}
