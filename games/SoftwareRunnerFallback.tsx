import React, {useEffect, useRef} from 'react';
import {
  type CostumeId,
  COSTUMES,
  type CourseTileKind,
  type CustomCourse,
  DISCIPLINES,
  type DisciplineId,
  type EquipmentId,
  getConfig,
  TRICKS,
  type TrickId,
} from './constants';
import {type InputSnapshot} from './input';
import {type GameState, gameAudio} from './utils';

export interface RunnerHudTelemetry {
  distance: number;
  speedKmh: number;
  sparkCoinsRun: number;
  combo: number;
  routineStep: number;
  shieldActive: boolean;
  boostCharge: number;
  isSlowMo: boolean;
  callout: string | null;
  lastTrickName: string | null;
  countdownText: string | null;
  challengeGoalMeters: number | null;
}

interface ObstacleSlot {
  id: number;
  lane: 0 | 1 | 2;
  z: number;
  kind: Exclude<CourseTileKind, 'empty' | 'coins'>;
  triggered: boolean;
}

interface CoinSlot {
  id: number;
  lane: 0 | 1 | 2;
  x: number;
  y: number;
  z: number;
  collected: boolean;
}

export interface SwipeCommand {
  dir: 'left' | 'right' | 'up' | 'down' | 'tap';
  at: number;
}

export function SoftwareRunnerFallback({
  runKey,
  discipline,
  costumeId,
  routine,
  equippedGear,
  activeCourse,
  assistOn,
  gameState,
  setGameState,
  gameStateRef,
  inputRef,
  swipeRef,
  isPausedOverlay,
  onHudUpdate,
  onRunEnd,
}: {
  runKey: number;
  discipline: DisciplineId;
  costumeId: CostumeId;
  routine: TrickId[];
  equippedGear: EquipmentId[];
  activeCourse: CustomCourse | null;
  assistOn: boolean;
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  gameStateRef: React.MutableRefObject<GameState>;
  inputRef: React.MutableRefObject<InputSnapshot>;
  swipeRef: React.MutableRefObject<SwipeCommand | null>;
  isPausedOverlay: boolean;
  onHudUpdate: (hud: RunnerHudTelemetry) => void;
  onRunEnd: (coinsEarned: number, distance: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(isPausedOverlay);
  pausedRef.current = isPausedOverlay;
  const assistRef = useRef(assistOn);
  assistRef.current = assistOn;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const disc =
      DISCIPLINES.find((d) => d.id === discipline) ?? DISCIPLINES[0];
    const costume = COSTUMES.find((c) => c.id === costumeId) ?? COSTUMES[0];
    const laneWidth = getConfig('laneWidth');
    const hasShield = equippedGear.includes('shield');
    const hasMagnet = equippedGear.includes('magnet');
    const hasSlowMo = equippedGear.includes('slowmo');
    const hasSpring = equippedGear.includes('spring');

    const state = {
      lane: 1 as 0 | 1 | 2,
      x: 0,
      y: 0,
      vy: 0,
      z: 0,
      speed: getConfig('baseRunSpeed') * disc.speedMult,
      duckTimer: 0,
      shieldLeft: hasShield ? 1 : 0,
      invulnTimer: 0,
      boostCharge: 100,
      slowMoTimer: 0,
      trickTimer: 0,
      trickAngle: 0,
      combo: 1,
      routineIdx: 0,
      sparkCoins: 0,
      distance: 0,
      countdownTimer: 0,
      callout: 'SPRINT! GO!' as string | null,
      calloutTimer: 0.85,
      lastTrickName: null as string | null,
      ended: false,
      prevLeft: false,
      prevRight: false,
      prevUp: false,
      prevDown: false,
      prevConfirm: false,
      prevBoost: false,
      nextSpawnZ: -44,
      hudTimer: 0,
      obstacles: [] as ObstacleSlot[],
      coins: [] as CoinSlot[],
      courseIdx: 0,
    };

    const spawnPattern = (baseZ: number) => {
      if (activeCourse && activeCourse.segments.length > 0) {
        const seg =
          activeCourse.segments[state.courseIdx % activeCourse.segments.length];
        state.courseIdx++;
        if (seg.kind === 'coins') {
          for (let k = 0; k < 4; k++) {
            state.coins.push({
              id: Math.random(),
              lane: seg.lane,
              x: (seg.lane - 1) * laneWidth,
              y: 0.9,
              z: baseZ - k * 3.2,
              collected: false,
            });
          }
        } else if (seg.kind !== 'empty') {
          state.obstacles.push({
            id: Math.random(),
            lane: seg.lane,
            z: baseZ,
            kind: seg.kind,
            triggered: false,
          });
        }
        return;
      }

      const kinds: Exclude<CourseTileKind, 'empty' | 'coins'>[] = [
        'low',
        'tall',
        'high',
        'ramp',
      ];
      const lane = Math.floor(Math.random() * 3) as 0 | 1 | 2;
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
      state.obstacles.push({
        id: Math.random(),
        lane,
        z: baseZ,
        kind,
        triggered: false,
      });

      const coinLane = ((lane + 1) % 3) as 0 | 1 | 2;
      for (let k = 0; k < 3; k++) {
        state.coins.push({
          id: Math.random(),
          lane: coinLane,
          x: (coinLane - 1) * laneWidth,
          y: kind === 'ramp' ? 1.8 : 0.9,
          z: baseZ - k * 3.0,
          collected: false,
        });
      }
    };

    for (let i = 0; i < 10; i++) {
      spawnPattern(state.nextSpawnZ);
      state.nextSpawnZ -= 22;
    }

    let rafId = 0;
    let lastTs = performance.now();

    const triggerTrick = (allowIceSpin = false) => {
      const canTrick =
        (state.y > 0.25 || (allowIceSpin && discipline === 'figure_skate')) &&
        state.trickTimer <= 0;
      if (canTrick) {
        const trickId = routine[state.routineIdx % routine.length];
        const trick = TRICKS.find((t) => t.id === trickId) ?? TRICKS[0];
        state.trickTimer = 0.48;
        state.trickAngle = 0;
        const mult = state.combo * (state.slowMoTimer > 0 ? 2 : 1);
        const pts = Math.round(
          (trick.points + (getConfig('trickBaseScore') - 180)) * mult,
        );
        state.combo = Math.min(8, state.combo + 1);
        state.routineIdx = (state.routineIdx + 1) % routine.length;
        state.lastTrickName = `${trick.name} x${mult}! +${pts}`;
        state.callout = state.lastTrickName;
        state.calloutTimer = 1.25;
        gameAudio.playPowerupChime();
        setGameState((prev) => ({...prev, score: prev.score + pts}));
        return true;
      }
      return false;
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = canvas.clientWidth || 640;
      const ch = canvas.clientHeight || 420;
      if (canvas.width !== cw * dpr || canvas.height !== ch * dpr) {
        canvas.width = cw * dpr;
        canvas.height = ch * dpr;
      }

      if (gameStateRef.current.status === 'PLAYING' && !pausedRef.current && !state.ended) {
        const actions = inputRef.current.actions;
        const sw = swipeRef.current;
        if (sw && performance.now() - sw.at > 180) {
          swipeRef.current = null;
        }

        const goLeft = (actions.left && !state.prevLeft) || sw?.dir === 'left';
        const goRight = (actions.right && !state.prevRight) || sw?.dir === 'right';
        const goUp =
          (actions.up && !state.prevUp) ||
          (actions.confirm && !state.prevConfirm) ||
          sw?.dir === 'up';
        const goDown = (actions.down && !state.prevDown) || sw?.dir === 'down';
        const tapAction =
          (actions.boost && !state.prevBoost) || sw?.dir === 'tap';

        if (sw) swipeRef.current = null;
        state.prevLeft = actions.left;
        state.prevRight = actions.right;
        state.prevUp = actions.up;
        state.prevDown = actions.down;
        state.prevConfirm = actions.confirm;
        state.prevBoost = actions.boost;

        if (state.countdownTimer > 0) {
          state.countdownTimer = Math.max(0, state.countdownTimer - dt);
          if (state.countdownTimer <= 1.0 && (goLeft || goRight || goUp)) {
            state.countdownTimer = 0;
          }
        } else {
          if (goLeft && state.lane > 0) state.lane = (state.lane - 1) as 0 | 1 | 2;
          if (goRight && state.lane < 2) state.lane = (state.lane + 1) as 0 | 1 | 2;

          if (goUp) {
            if (state.y <= 0.05) {
              state.vy = getConfig('jumpVelocity') * (hasSpring ? 1.22 : 1.0);
              state.duckTimer = 0;
              gameAudio.playRetroJump();
            } else {
              triggerTrick();
            }
          }

          if (goDown) {
            if (state.y > 0.1) {
              state.vy = Math.min(state.vy, -24);
            }
            state.duckTimer = 0.72;
          }

          if (tapAction) {
            if (!triggerTrick(true)) {
              if (hasSlowMo && state.boostCharge >= 45 && state.slowMoTimer <= 0) {
                state.slowMoTimer = 3.0;
                state.boostCharge = 0;
                state.callout = 'REFLEX SLOW-MO!';
                state.calloutTimer = 1.2;
                gameAudio.playPowerupChime();
              } else if (state.boostCharge >= 50) {
                state.boostCharge = Math.max(0, state.boostCharge - 50);
                state.speed = Math.min(
                  getConfig('maxRunSpeed') * disc.speedMult,
                  state.speed + 5,
                );
                if (state.y <= 0.15) {
                  state.vy = getConfig('jumpVelocity') * 0.92;
                }
                state.callout = 'TRICK BOOST! +80';
                state.calloutTimer = 1.0;
                gameAudio.playRetroJump();
                setGameState((prev) => ({...prev, score: prev.score + 80}));
              }
            }
          }

          const targetX = (state.lane - 1) * laneWidth;
          state.x += (targetX - state.x) * Math.min(1, getConfig('laneSwitchRate') * dt);

          if (state.y > 0 || state.vy > 0) {
            state.vy += getConfig('gravity') * dt;
            state.y += state.vy * dt;
            if (state.y <= 0) {
              state.y = 0;
              state.vy = 0;
              gameAudio.playJumpLandingThud();
            }
          }

          if (state.duckTimer > 0) state.duckTimer = Math.max(0, state.duckTimer - dt);
          if (state.invulnTimer > 0) state.invulnTimer = Math.max(0, state.invulnTimer - dt);
          if (state.slowMoTimer > 0) state.slowMoTimer = Math.max(0, state.slowMoTimer - dt);
          if (state.boostCharge < 100) state.boostCharge = Math.min(100, state.boostCharge + 14 * dt);
          if (state.trickTimer > 0) {
            state.trickTimer = Math.max(0, state.trickTimer - dt);
            state.trickAngle += 14 * dt;
          }
          if (state.calloutTimer > 0) {
            state.calloutTimer = Math.max(0, state.calloutTimer - dt);
            if (state.calloutTimer <= 0) state.callout = null;
          }

          const maxSpd = getConfig('maxRunSpeed') * disc.speedMult * (assistRef.current ? 0.86 : 1);
          const slowMul = state.slowMoTimer > 0 ? 0.62 : 1.0;
          state.speed = Math.min(maxSpd, state.speed + getConfig('speedRampPerSec') * dt);
          const prevFifty = Math.floor(state.distance / 50);
          const dz = state.speed * slowMul * dt;
          state.z -= dz;
          state.distance += dz;
          if (Math.floor(state.distance / 50) > prevFifty) {
            state.sparkCoins += 2;
          }

          setGameState((prev) => ({
            ...prev,
            score: prev.score + Math.round(dz * 2),
          }));

          while (state.nextSpawnZ > state.z - 150) {
            spawnPattern(state.nextSpawnZ);
            state.nextSpawnZ -= Math.max(15, 22 - (state.speed - 24) * 0.25);
          }

          for (const ob of state.obstacles) {
            const ox = (ob.lane - 1) * laneWidth;
            if (
              !ob.triggered &&
              Math.abs(ob.z - state.z) < 1.35 &&
              Math.abs(ox - state.x) < 1.35
            ) {
              if (ob.kind === 'ramp') {
                ob.triggered = true;
                state.vy = getConfig('jumpVelocity') * 1.25;
                state.callout = 'RAMP LAUNCH! +120';
                state.calloutTimer = 1.1;
                gameAudio.playRetroJump();
                setGameState((prev) => ({...prev, score: prev.score + 120}));
              } else {
                const clearedLow = ob.kind === 'low' && state.y > 0.95;
                const clearedHigh = ob.kind === 'high' && state.duckTimer > 0;
                if (!clearedLow && !clearedHigh && state.invulnTimer <= 0) {
                  ob.triggered = true;
                  if (state.shieldLeft > 0) {
                    state.shieldLeft--;
                    state.invulnTimer = 1.2;
                    state.combo = 1;
                    state.callout = 'SHIELD SAVED!';
                    state.calloutTimer = 1.4;
                    gameAudio.playMeleePunch();
                  } else {
                    state.ended = true;
                    gameAudio.playChiptuneExplosion();
                    onRunEnd(state.sparkCoins, Math.round(state.distance));
                    setGameState((prev) => ({
                      ...prev,
                      status: 'GAME_OVER',
                      endReason: `Crashed at ${Math.round(state.distance)}m!`,
                    }));
                  }
                }
              }
            }
          }

          for (const c of state.coins) {
            if (c.collected) continue;
            const dist = Math.hypot(c.x - state.x, c.z - state.z);
            if (hasMagnet && dist < 7.5) {
              c.x += (state.x - c.x) * Math.min(1, 10 * dt);
              c.z += (state.z - c.z) * Math.min(1, 10 * dt);
            }
            if (Math.hypot(c.x - state.x, c.z - state.z) < 1.6) {
              c.collected = true;
              state.sparkCoins++;
              gameAudio.playCoinPickup();
              setGameState((prev) => ({
                ...prev,
                score: prev.score + getConfig('coinScore'),
              }));
            }
          }

          state.obstacles = state.obstacles.filter((o) => o.z < state.z + 18);
          state.coins = state.coins.filter((c) => !c.collected && c.z < state.z + 18);

          if (activeCourse && state.distance >= activeCourse.goalMeters && !state.ended) {
            state.ended = true;
            const bonus = 500;
            onRunEnd(state.sparkCoins + 15, Math.round(state.distance));
            setGameState((prev) => ({
              ...prev,
              score: prev.score + bonus,
              status: 'VICTORY',
            }));
          }
        }

        state.hudTimer += dt;
        if (state.hudTimer >= 0.08) {
          state.hudTimer = 0;
          onHudUpdate({
            distance: Math.round(state.distance),
            speedKmh: Math.round(state.speed * 3.2),
            sparkCoinsRun: state.sparkCoins,
            combo: state.combo,
            routineStep: state.routineIdx,
            shieldActive: state.shieldLeft > 0,
            boostCharge: Math.round(state.boostCharge),
            isSlowMo: state.slowMoTimer > 0,
            callout: state.callout,
            lastTrickName: state.lastTrickName,
            countdownText:
              state.countdownTimer > 0
                ? state.countdownTimer > 1.0
                  ? '3'
                  : state.countdownTimer > 0.5
                    ? '2'
                    : '1'
                : null,
            challengeGoalMeters: activeCourse?.goalMeters ?? null,
          });
        }
      }

      // Draw crisp 3D-projected course view
      ctx.save();
      ctx.scale(dpr, dpr);
      const grad = ctx.createLinearGradient(0, 0, 0, ch);
      grad.addColorStop(0, disc.skyColor);
      grad.addColorStop(0.45, disc.fogColor);
      grad.addColorStop(1, disc.shoulderColor);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);

      const horizonY = ch * 0.42;
      ctx.fillStyle = disc.trackColor;
      ctx.beginPath();
      ctx.moveTo(cw * 0.44, horizonY);
      ctx.lineTo(cw * 0.56, horizonY);
      ctx.lineTo(cw * 0.9, ch);
      ctx.lineTo(cw * 0.1, ch);
      ctx.closePath();
      ctx.fill();

      const project = (wx: number, wy: number, wz: number) => {
        const dz = state.z - wz;
        if (dz < -4 || dz > 110) return null;
        const depth = Math.max(2, dz + 8);
        const scale = (ch * 0.95) / depth;
        return {
          sx: cw * 0.5 + (wx - state.x * 0.55) * scale,
          sy: horizonY + (4.2 - wy) * scale,
          scale,
        };
      };

      for (const ob of state.obstacles) {
        const p = project((ob.lane - 1) * laneWidth, 0, ob.z);
        if (!p) continue;
        ctx.fillStyle = ob.kind === 'ramp' ? disc.rampColor : disc.hazardColor;
        const w = Math.max(8, 2.1 * p.scale);
        const h = Math.max(8, (ob.kind === 'tall' ? 3.2 : 1.2) * p.scale);
        const yOff = ob.kind === 'high' ? -1.4 * p.scale : 0;
        ctx.fillRect(p.sx - w / 2, p.sy - h + yOff, w, h);
      }

      for (const c of state.coins) {
        if (c.collected) continue;
        const p = project(c.x, c.y, c.z);
        if (!p) continue;
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, Math.max(3, 0.45 * p.scale), 0, Math.PI * 2);
        ctx.fill();
      }

      const pp = project(state.x, state.y, state.z);
      if (pp) {
        ctx.save();
        ctx.translate(pp.sx, pp.sy - 0.8 * pp.scale);
        if (state.trickTimer > 0) ctx.rotate(state.trickAngle);
        ctx.fillStyle = costume.clothesColor;
        const rw = Math.max(14, 0.9 * pp.scale);
        const rh = Math.max(22, (state.duckTimer > 0 ? 0.9 : 1.7) * pp.scale);
        ctx.fillRect(-rw / 2, -rh / 2, rw, rh);
        ctx.restore();
      }
      ctx.restore();

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    runKey,
    discipline,
    costumeId,
    routine,
    equippedGear,
    activeCourse,
    gameStateRef,
    inputRef,
    swipeRef,
    setGameState,
    onHudUpdate,
    onRunEnd,
  ]);

  return (
    <canvas
      ref={canvasRef}
      style={{width: '100%', height: '100%'}}
      className="block w-full h-full"
    />
  );
}
