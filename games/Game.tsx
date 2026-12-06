import {Canvas, useFrame, useThree} from '@react-three/fiber';
import {
  CuboidCollider,
  Physics,
  type RapierRigidBody,
  RigidBody,
} from '@react-three/rapier';
import type {MutableRefObject} from 'react';
import React, {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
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
import {InputSnapshot, useInput} from './input';
import {
  AthleteVisual,
  createShoulderTexture,
  createTrackSurfaceTexture,
  HazeWall,
  ObstacleVisual,
  SceneryProp,
} from './RunnerModels';
import {
  type RunnerHudTelemetry,
  SoftwareRunnerFallback,
  type SwipeCommand,
} from './SoftwareRunnerFallback';
import {
  GameState,
  gameAudio,
  isBodyAlive,
  tempEuler,
  tempMatrix,
  tempQuat,
  tempVec3,
  tempVec3B,
  toVec3,
} from './utils';

export type {RunnerHudTelemetry, SwipeCommand};

const INITIAL_CAMERA = {
  fov: 66,
  near: 0.1,
  far: 360,
  position: [0, 5.2, 9.2] as [number, number, number],
};

const POOL_OBSTACLES = 20;
const POOL_COINS = 40;
const POOL_SCENERY = 28;
const MAX_PARTICLES = 80;
const CHUNK_LEN = 120;

const camDesired = new THREE.Vector3();
const camLookAt = new THREE.Vector3();
const sunFocus = new THREE.Vector3();

const PARTICLE_GOLD = new THREE.Color('#fde047');
const PARTICLE_CYAN = new THREE.Color('#22d3ee');
const PARTICLE_SNOW = new THREE.Color('#f8fafc');
const PARTICLE_CRASH = new THREE.Color('#fb7185');
const PARTICLE_VIOLET = new THREE.Color('#c084fc');

interface ObstacleSlot {
  active: boolean;
  lane: 0 | 1 | 2;
  x: number;
  z: number;
  kind: Exclude<CourseTileKind, 'empty' | 'coins'>;
  triggered: boolean;
}

interface CoinSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  collected: boolean;
}

interface ScenerySlot {
  x: number;
  z: number;
  side: -1 | 1;
  variant: number;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
}

function SunLight({targetZRef}: {targetZRef: MutableRefObject<number>}) {
  const lightRef = useRef<THREE.DirectionalLight>(null);

  useFrame(() => {
    const light = lightRef.current;
    if (!light) return;
    const tz = targetZRef.current - 16;
    sunFocus.set(0, 0, tz);
    light.position.set(18, 34, tz + 18);
    light.target.position.copy(sunFocus);
    light.target.updateMatrixWorld();
  });

  return (
    <directionalLight
      ref={lightRef}
      intensity={getConfig('sunIntensity')}
      color={getConfig('sunColor')}
      castShadow
      shadow-mapSize={[512, 512]}
      shadow-camera-near={0.5}
      shadow-camera-far={95}
      shadow-camera-left={-28}
      shadow-camera-right={28}
      shadow-camera-top={28}
      shadow-camera-bottom={-28}
      shadow-bias={-0.0005}
      shadow-normalBias={0.02}
    />
  );
}

function EnvironmentSync({
  skyColor,
  fogColor,
}: {
  skyColor: string;
  fogColor: string;
}) {
  const {scene} = useThree();
  useEffect(() => {
    scene.background = new THREE.Color(skyColor);
    scene.fog = new THREE.Fog(fogColor, 65, 190);
  }, [scene, skyColor, fogColor]);
  return null;
}

interface RunnerSceneProps {
  discipline: DisciplineId;
  costumeId: CostumeId;
  routine: TrickId[];
  equippedGear: EquipmentId[];
  activeCourse: CustomCourse | null;
  reincarnatedBoost: boolean;
  assistOn: boolean;
  usingTouch: boolean;
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  inputRef: MutableRefObject<InputSnapshot>;
  swipeRef: MutableRefObject<SwipeCommand | null>;
  gameStateRef: MutableRefObject<GameState>;
  isPausedOverlay: boolean;
  onHudUpdate: (hud: RunnerHudTelemetry) => void;
  onRunEnd: (coinsEarned: number, distance: number) => void;
}

const RunnerScene = React.memo(function RunnerScene({
  discipline,
  costumeId,
  routine,
  equippedGear,
  activeCourse,
  reincarnatedBoost,
  assistOn,
  usingTouch,
  gameState,
  setGameState,
  inputRef,
  swipeRef,
  gameStateRef,
  isPausedOverlay,
  onHudUpdate,
  onRunEnd,
}: RunnerSceneProps) {
  const {camera, size} = useThree();
  const disc = useMemo(
    () => DISCIPLINES.find((d) => d.id === discipline) ?? DISCIPLINES[0],
    [discipline],
  );
  const costume = useMemo(
    () => COSTUMES.find((c) => c.id === costumeId) ?? COSTUMES[0],
    [costumeId],
  );

  const trackTexture = useMemo(() => createTrackSurfaceTexture(disc), [disc]);
  const shoulderTexture = useMemo(() => createShoulderTexture(disc), [disc]);

  const hasShield = equippedGear.includes('shield') || reincarnatedBoost;
  const hasMagnet = equippedGear.includes('magnet');
  const hasSlowMo = equippedGear.includes('slowmo');
  const hasSpring = equippedGear.includes('spring');

  const playerBodyRef = useRef<RapierRigidBody>(null);
  const playerVisualRef = useRef<THREE.Group>(null);
  const playerShadowRef = useRef<THREE.Mesh>(null);
  const trickPivotRef = useRef<THREE.Group>(null);
  const hazeRef = useRef<THREE.Group>(null);
  const groundBodyRef = useRef<RapierRigidBody>(null);
  const chunkRefs = useRef<(THREE.Group | null)[]>([null, null, null]);
  const obstacleGroupRefs = useRef<(THREE.Group | null)[]>([]);
  const obstacleSubRefs = useRef<
    Record<'low' | 'tall' | 'high' | 'ramp', (THREE.Group | null)[]>
  >({
    low: [],
    tall: [],
    high: [],
    ramp: [],
  });
  const coinGroupRefs = useRef<(THREE.Group | null)[]>([]);
  const sceneryGroupRefs = useRef<(THREE.Group | null)[]>([]);
  const particlesMeshRef = useRef<THREE.InstancedMesh>(null);
  const finishGateRef = useRef<THREE.Group>(null);
  const runnerZRef = useRef(0);

  const [visualState, setVisualState] = useState({
    isAirborne: false,
    isDucking: false,
    hasShield,
    hasMagnet,
    isSlowMo: false,
  });
  const visualCacheRef = useRef({
    isAirborne: false,
    isDucking: false,
    hasShield,
    hasMagnet,
    isSlowMo: false,
  });

  const assistRef = useRef(assistOn);
  assistRef.current = assistOn;
  const usingTouchRef = useRef(usingTouch);
  usingTouchRef.current = usingTouch;

  const runRef = useRef({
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
    trickDuration: 0.5,
    trickAxis: 'y' as 'x' | 'y' | 'z',
    trickSpins: 1,
    trickAngle: 0,
    airPopped: false,
    combo: 1,
    routineIdx: 0,
    sparkCoins: 0,
    distance: 0,
    countdownTimer: 0,
    goTimer: 0.7,
    callout: reincarnatedBoost ? 'REINCARNATED! SHIELD ON' : ('SPRINT! GO!' as string | null),
    calloutTimer: reincarnatedBoost ? 1.8 : 0.85,
    lastTrickName: null as string | null,
    ended: false,
    prevLeft: false,
    prevRight: false,
    prevUp: false,
    prevDown: false,
    prevConfirm: false,
    prevSpecial: false,
    jumpBuffer: 0,
    duckBuffer: 0,
    comboTimer: 0,
    nextSpawnZ: -44,
    courseIdx: 0,
    hudTimer: 0,
    shakeTimer: 0,
    trailTimer: 0,
    scoreFrac: 0,
    obstacles: Array.from({length: POOL_OBSTACLES}, () => ({
      active: false,
      lane: 1 as 0 | 1 | 2,
      x: 0,
      z: 50,
      kind: 'low' as Exclude<CourseTileKind, 'empty' | 'coins'>,
      triggered: false,
    })) as ObstacleSlot[],
    coins: Array.from({length: POOL_COINS}, () => ({
      active: false,
      x: 0,
      y: 0.9,
      z: 50,
      collected: false,
    })) as CoinSlot[],
    scenery: Array.from({length: POOL_SCENERY}, (_, idx) => ({
      x: (idx % 2 === 0 ? -1 : 1) * (10.5 + (idx % 3) * 3.2),
      z: 14 - Math.floor(idx / 2) * 16,
      side: (idx % 2 === 0 ? -1 : 1) as -1 | 1,
      variant: idx % 4,
    })) as ScenerySlot[],
  });

  const particlesRef = useRef<ParticleSlot[]>(
    Array.from({length: MAX_PARTICLES}, () => ({
      active: false,
      x: 0,
      y: -50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 0.5,
      size: 0.2,
      color: new THREE.Color('#fde047'),
    })),
  );
  const particleCursorRef = useRef(0);

  const spawnParticle = useCallback(
    (
      x: number,
      y: number,
      z: number,
      vx: number,
      vy: number,
      vz: number,
      size: number,
      maxLife: number,
      col: THREE.Color,
    ) => {
      const pool = particlesRef.current;
      const idx = particleCursorRef.current % MAX_PARTICLES;
      particleCursorRef.current++;
      const slot = pool[idx];
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.vx = vx;
      slot.vy = vy;
      slot.vz = vz;
      slot.size = size;
      slot.life = maxLife;
      slot.maxLife = maxLife;
      slot.color.copy(col);
    },
    [],
  );

  // Initial obstacle & scenery spawning
  const spawnObstacleSlot = useCallback(
    (lane: 0 | 1 | 2, z: number, kind: Exclude<CourseTileKind, 'empty' | 'coins'>) => {
      const laneWidth = getConfig('laneWidth');
      const obs = runRef.current.obstacles;
      const slot = obs.find((o) => !o.active);
      if (!slot) return;
      slot.active = true;
      slot.lane = lane;
      slot.x = (lane - 1) * laneWidth;
      slot.z = z;
      slot.kind = kind;
      slot.triggered = false;
    },
    [],
  );

  const spawnCoinArc = useCallback(
    (lane: 0 | 1 | 2, z: number, count: number, elevated: boolean) => {
      const laneWidth = getConfig('laneWidth');
      const coins = runRef.current.coins;
      let spawned = 0;
      for (const c of coins) {
        if (c.active) continue;
        c.active = true;
        c.collected = false;
        c.x = (lane - 1) * laneWidth;
        c.y = elevated ? 2.1 + Math.sin((spawned / Math.max(1, count - 1)) * Math.PI) * 1.1 : 0.95;
        c.z = z - spawned * 3.0;
        spawned++;
        if (spawned >= count) break;
      }
    },
    [],
  );

  const spawnNextWave = useCallback(
    (z: number) => {
      if (activeCourse && activeCourse.segments.length > 0) {
        const seg =
          activeCourse.segments[
            runRef.current.courseIdx % activeCourse.segments.length
          ];
        runRef.current.courseIdx++;
        if (seg.kind === 'coins') {
          spawnCoinArc(seg.lane, z, 4, false);
        } else if (seg.kind !== 'empty') {
          spawnObstacleSlot(seg.lane, z, seg.kind);
          if (seg.kind === 'ramp') {
            spawnCoinArc(seg.lane, z - 4, 3, true);
          }
        }
        return;
      }

      const kinds: Exclude<CourseTileKind, 'empty' | 'coins'>[] = [
        'low',
        'tall',
        'high',
        'ramp',
      ];
      const primaryLane = Math.floor(Math.random() * 3) as 0 | 1 | 2;
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
      spawnObstacleSlot(primaryLane, z, kind);

      // Occasionally place a second obstacle in another lane while ALWAYS leaving >= 1 clear lane
      if (runRef.current.distance > 120 && Math.random() < 0.42) {
        const secondLane = ((primaryLane + 1) % 3) as 0 | 1 | 2;
        const secondKind = kinds[Math.floor(Math.random() * 3)];
        spawnObstacleSlot(secondLane, z, secondKind);
      }

      const coinLane = ((primaryLane + 2) % 3) as 0 | 1 | 2;
      spawnCoinArc(
        kind === 'ramp' ? primaryLane : coinLane,
        kind === 'ramp' ? z - 4 : z,
        3,
        kind === 'ramp',
      );
    },
    [activeCourse, spawnObstacleSlot, spawnCoinArc],
  );

  useEffect(() => {
    const r = runRef.current;
    for (let i = 0; i < 8; i++) {
      spawnNextWave(r.nextSpawnZ);
      r.nextSpawnZ -= 23;
    }

    // Initialize particle pool matrices offscreen
    const pMesh = particlesMeshRef.current;
    if (pMesh) {
      tempVec3.set(0, -100, 0);
      tempVec3B.set(0.001, 0.001, 0.001);
      tempQuat.identity();
      tempMatrix.compose(tempVec3, tempQuat, tempVec3B);
      for (let i = 0; i < MAX_PARTICLES; i++) {
        pMesh.setMatrixAt(i, tempMatrix);
      }
      pMesh.instanceMatrix.needsUpdate = true;
    }
  }, [spawnNextWave]);

  useFrame((state, delta) => {
    const r = runRef.current;
    const dt = Math.min(delta, 0.06);

    // Responsive portrait FOV + pullback
    if (camera instanceof THREE.PerspectiveCamera) {
      const aspect = size.width / Math.max(1, size.height);
      const baseFov = getConfig('fov');
      const portraitFov =
        aspect < 1
          ? Math.min(82, baseFov / Math.pow(Math.max(aspect, 0.45), 0.45))
          : baseFov;
      const targetFov = r.slowMoTimer > 0 ? portraitFov + 7 : portraitFov;
      if (Math.abs(camera.fov - targetFov) > 0.1) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, 8 * dt));
        camera.updateProjectionMatrix();
      }
    }

    const aspect = size.width / Math.max(1, size.height);
    const pull =
      aspect < 1 ? Math.min(1.55, 1 / Math.sqrt(Math.max(aspect, 0.45))) : 1;

    if (gameState.status === 'START') {
      const previewSpeed = 14;
      r.z -= previewSpeed * dt;
      runnerZRef.current = r.z;

      if (playerVisualRef.current) {
        playerVisualRef.current.position.set(0, 0, r.z);
        playerVisualRef.current.rotation.z = Math.sin(state.clock.elapsedTime * 1.4) * 0.04;
      }
      if (playerShadowRef.current) {
        playerShadowRef.current.position.set(0, 0.04, r.z);
        playerShadowRef.current.scale.set(1, 1, 1);
      }

      const baseChunkIdx = Math.floor(-r.z / CHUNK_LEN);
      for (let i = 0; i < 3; i++) {
        const grp = chunkRefs.current[i];
        if (grp) {
          grp.position.set(0, 0, -(baseChunkIdx + i - 0.3) * CHUNK_LEN);
        }
      }
      if (hazeRef.current) {
        hazeRef.current.position.set(0, 0, r.z - 20);
      }
      for (let i = 0; i < POOL_SCENERY; i++) {
        const sc = r.scenery[i];
        if (sc.z > r.z + 18) {
          sc.z -= (POOL_SCENERY / 2) * 16;
        }
        const grp = sceneryGroupRefs.current[i];
        if (grp) grp.position.set(sc.x, 0, sc.z);
      }

      const t = state.clock.elapsedTime * 0.45;
      camera.position.set(
        Math.sin(t) * 2.8,
        3.2,
        r.z + 6.4 * pull,
      );
      camera.lookAt(0, 1.25, r.z - 5);
      return;
    }

    if (gameState.status !== 'PLAYING' || isPausedOverlay) return;

    const actions = inputRef.current.actions;
    const sw = swipeRef.current;
    if (sw && performance.now() - sw.at > 180) {
      swipeRef.current = null;
    }

    const goLeft = (actions.left && !r.prevLeft) || sw?.dir === 'left';
    const goRight = (actions.right && !r.prevRight) || sw?.dir === 'right';
    const goUp =
      (actions.up && !r.prevUp) ||
      (actions.confirm && !r.prevConfirm) ||
      sw?.dir === 'up';
    const goDown = (actions.down && !r.prevDown) || sw?.dir === 'down';
    const specialPressed =
      (actions.boost && !r.prevSpecial) || sw?.dir === 'tap';

    if (sw) swipeRef.current = null;
    r.prevLeft = actions.left;
    r.prevRight = actions.right;
    r.prevUp = actions.up;
    r.prevDown = actions.down;
    r.prevConfirm = actions.confirm;
    r.prevSpecial = actions.boost;

    const triggerTrick = (allowIceSpin = false): boolean => {
      const canTrick =
        (r.y > 0.25 || (allowIceSpin && discipline === 'figure_skate')) &&
        r.trickTimer <= 0;
      if (canTrick) {
        const trickId = routine[r.routineIdx % routine.length];
        const trick = TRICKS.find((t) => t.id === trickId) ?? TRICKS[0];
        r.trickDuration = 0.48;
        r.trickTimer = r.trickDuration;
        r.trickAxis = r.y <= 0.25 ? 'y' : trick.axis;
        r.trickSpins = trick.spins;
        r.trickAngle = 0;

        if (r.y > 0.25 && !r.airPopped) {
          // Slight mid-air platformer hang-time pop when nailing a trick!
          r.vy = Math.max(r.vy, 5.2);
          r.airPopped = true;
        }
        const reincarnateMul = reincarnatedBoost ? 1.5 : 1.0;
        const mult = r.combo * (r.slowMoTimer > 0 ? 2 : 1);
        const baseAdjust = getConfig('trickBaseScore') - 180;
        const pts = Math.max(
          50,
          Math.round((trick.points + baseAdjust) * mult * reincarnateMul),
        );
        r.combo = Math.min(8, r.combo + 1);
        r.comboTimer = 5.0;
        r.routineIdx = (r.routineIdx + 1) % routine.length;
        r.lastTrickName = `${trick.name} x${mult}! +${pts}`;
        r.callout = r.lastTrickName;
        r.calloutTimer = 1.3;
        gameAudio.playPowerupChime();
        setGameState((prev) => ({...prev, score: prev.score + pts}));

        for (let k = 0; k < 12; k++) {
          spawnParticle(
            r.x + (Math.random() - 0.5) * 1.2,
            r.y + 1.0,
            r.z,
            (Math.random() - 0.5) * 6,
            2 + Math.random() * 4,
            (Math.random() - 0.5) * 6,
            0.22,
            0.55,
            PARTICLE_CYAN,
          );
        }
        return true;
      }
      return false;
    };

    // Launch countdown beat (1.5s) before forward motion begins
    if (r.countdownTimer > 0) {
      r.countdownTimer = Math.max(0, r.countdownTimer - dt);
      if (r.countdownTimer <= 1.0 && (goLeft || goRight || goUp)) {
        r.countdownTimer = 0;
      }
      if (r.countdownTimer <= 0) {
        r.goTimer = 0.6;
        gameAudio.playConfirmSelect();
      }
    } else if (!r.ended) {
      if (r.goTimer > 0) r.goTimer = Math.max(0, r.goTimer - dt);

      // Lateral lane switch
      if (goLeft && r.lane > 0) {
        r.lane = (r.lane - 1) as 0 | 1 | 2;
        gameAudio.playCrispClick();
      }
      if (goRight && r.lane < 2) {
        r.lane = (r.lane + 1) as 0 | 1 | 2;
        gameAudio.playCrispClick();
      }

      // Jump or mid-air trick (with 160ms input buffer for snappy response!)
      if (goUp) {
        const coyoteGround = usingTouchRef.current ? 0.22 : 0.12;
        if (r.y <= coyoteGround && r.vy <= 1.0) {
          r.vy = getConfig('jumpVelocity') * (hasSpring ? 1.22 : 1.0);
          r.duckTimer = 0;
          r.jumpBuffer = 0;
          gameAudio.playRetroJump();
        } else {
          r.jumpBuffer = 0.16;
          triggerTrick();
        }
      } else if (r.jumpBuffer > 0) {
        r.jumpBuffer = Math.max(0, r.jumpBuffer - dt);
        if (r.y <= 0.08 && r.vy <= 0.5) {
          r.vy = getConfig('jumpVelocity') * (hasSpring ? 1.22 : 1.0);
          r.duckTimer = 0;
          r.jumpBuffer = 0;
          gameAudio.playRetroJump();
        }
      }

      // Duck / Fast-drop (with landing slide buffer)
      if (goDown) {
        if (r.y > 0.12) {
          r.vy = Math.min(r.vy, -28);
          r.duckBuffer = 0.25;
        } else {
          gameAudio.playCrispClick();
        }
        r.duckTimer = 0.78;
      } else if (r.duckBuffer > 0) {
        r.duckBuffer = Math.max(0, r.duckBuffer - dt);
        if (r.y <= 0.08) {
          r.duckTimer = 0.78;
          r.duckBuffer = 0;
        }
      }

      // Special tap / Q / E / Shift: trigger mid-air/ice trick OR Reflex / Speed Boost
      if (specialPressed) {
        if (!triggerTrick(true)) {
          if (hasSlowMo && r.boostCharge >= 45 && r.slowMoTimer <= 0) {
            r.slowMoTimer = 3.0;
            r.boostCharge = 0;
            r.callout = 'REFLEX BOOST! 2X TRICKS';
            r.calloutTimer = 1.3;
            gameAudio.playPowerupChime();
          } else if (r.boostCharge >= 50) {
            r.boostCharge = Math.max(0, r.boostCharge - 50);
            r.speed = Math.min(
              getConfig('maxRunSpeed') * disc.speedMult,
              r.speed + 5,
            );
            if (r.y <= 0.15) {
              r.vy = getConfig('jumpVelocity') * 0.92;
            }
            r.callout = 'TRICK BOOST! +80';
            r.calloutTimer = 1.0;
            gameAudio.playRetroJump();
            setGameState((prev) => ({...prev, score: prev.score + 80}));
          }
        }
      }

      const laneWidth = getConfig('laneWidth');
      const targetX = (r.lane - 1) * laneWidth;
      r.x += (targetX - r.x) * Math.min(1, getConfig('laneSwitchRate') * dt);

      // Vertical jump & gravity
      if (r.y > 0 || r.vy > 0) {
        r.vy += getConfig('gravity') * dt;
        r.y += r.vy * dt;
        if (r.y <= 0) {
          r.y = 0;
          r.vy = 0;
          r.airPopped = false;
          gameAudio.playJumpLandingThud();
          for (let k = 0; k < 5; k++) {
            spawnParticle(
              r.x + (Math.random() - 0.5) * 0.8,
              0.15,
              r.z,
              (Math.random() - 0.5) * 4,
              1 + Math.random() * 2,
              (Math.random() - 0.5) * 3,
              0.16,
              0.35,
              PARTICLE_SNOW,
            );
          }
        }
      }

      if (r.duckTimer > 0) r.duckTimer = Math.max(0, r.duckTimer - dt);
      if (r.invulnTimer > 0) r.invulnTimer = Math.max(0, r.invulnTimer - dt);
      if (r.slowMoTimer > 0) r.slowMoTimer = Math.max(0, r.slowMoTimer - dt);
      if (r.shakeTimer > 0) r.shakeTimer = Math.max(0, r.shakeTimer - dt);
      if (r.comboTimer > 0) {
        r.comboTimer = Math.max(0, r.comboTimer - dt);
        if (r.comboTimer <= 0 && r.combo > 1) r.combo = 1;
      }
      if (r.boostCharge < 100) r.boostCharge = Math.min(100, r.boostCharge + 15 * dt);

      if (r.trickTimer > 0) {
        r.trickTimer = Math.max(0, r.trickTimer - dt);
        const progress = 1 - r.trickTimer / r.trickDuration;
        r.trickAngle = progress * Math.PI * 2 * r.trickSpins;
      } else {
        r.trickAngle = 0;
      }

      if (r.calloutTimer > 0) {
        r.calloutTimer = Math.max(0, r.calloutTimer - dt);
        if (r.calloutTimer <= 0) r.callout = null;
      }

      // Forward speed & distance
      const maxSpd =
        getConfig('maxRunSpeed') *
        disc.speedMult *
        (assistRef.current ? 0.86 : 1.0);
      const slowMul = r.slowMoTimer > 0 ? 0.62 : 1.0;
      r.speed = Math.min(maxSpd, r.speed + getConfig('speedRampPerSec') * dt);
      const prevFifty = Math.floor(r.distance / 50);
      const dz = r.speed * slowMul * dt;
      r.z -= dz;
      r.distance += dz;
      runnerZRef.current = r.z;
      if (Math.floor(r.distance / 50) > prevFifty) {
        r.sparkCoins += 2;
      }

      r.scoreFrac += dz * 2.2;
      if (r.scoreFrac >= 5) {
        const pts = Math.floor(r.scoreFrac);
        r.scoreFrac -= pts;
        setGameState((prev) => ({...prev, score: prev.score + pts}));
      }

      // Continuous carving/skating trail particles
      r.trailTimer += dt;
      if (r.y <= 0.08 && r.trailTimer >= 0.06) {
        r.trailTimer = 0;
        spawnParticle(
          r.x + (Math.random() - 0.5) * 0.4,
          0.12,
          r.z + 0.6,
          (Math.random() - 0.5) * 2.2,
          0.8 + Math.random() * 1.2,
          2.0,
          0.14,
          0.32,
          r.slowMoTimer > 0 ? PARTICLE_VIOLET : PARTICLE_SNOW,
        );
      }

      // Stream endless obstacles ahead
      while (r.nextSpawnZ > r.z - 155) {
        spawnNextWave(r.nextSpawnZ);
        const spacing = Math.max(15, 23 - (r.speed - 24) * 0.24);
        r.nextSpawnZ -= spacing;
      }

      // Obstacle collisions & ramp launches
      const pickupMargin = assistRef.current ? 1.25 : 1.0;
      for (let i = 0; i < POOL_OBSTACLES; i++) {
        const ob = r.obstacles[i];
        if (!ob.active) continue;

        if (ob.z > r.z + 16) {
          ob.active = false;
          continue;
        }

        if (
          !ob.triggered &&
          Math.abs(ob.z - r.z) < 1.3 &&
          Math.abs(ob.x - r.x) < (ob.kind === 'ramp' ? 1.45 * pickupMargin : 1.2)
        ) {
          if (ob.kind === 'ramp') {
            ob.triggered = true;
            r.vy = getConfig('jumpVelocity') * 1.26;
            r.callout = 'RAMP LAUNCH! +120';
            r.calloutTimer = 1.1;
            gameAudio.playRetroJump();
            setGameState((prev) => ({...prev, score: prev.score + 120}));
            for (let k = 0; k < 8; k++) {
              spawnParticle(
                r.x,
                0.5,
                r.z,
                (Math.random() - 0.5) * 5,
                2 + Math.random() * 4,
                (Math.random() - 0.5) * 5,
                0.2,
                0.45,
                PARTICLE_CYAN,
              );
            }
          } else {
            const clearedLow = ob.kind === 'low' && r.y > 0.92;
            const clearedHigh = ob.kind === 'high' && r.duckTimer > 0;
            if (!clearedLow && !clearedHigh && r.invulnTimer <= 0) {
              ob.triggered = true;
              if (r.shieldLeft > 0) {
                r.shieldLeft--;
                r.invulnTimer = 1.25;
                r.combo = 1;
                r.shakeTimer = 0.2;
                r.callout = 'SECOND-WIND SHIELD SAVED YOU!';
                r.calloutTimer = 1.4;
                gameAudio.playMeleePunch();
                for (let k = 0; k < 14; k++) {
                  spawnParticle(
                    r.x,
                    1.0,
                    r.z,
                    (Math.random() - 0.5) * 7,
                    2 + Math.random() * 5,
                    (Math.random() - 0.5) * 7,
                    0.24,
                    0.5,
                    PARTICLE_CYAN,
                  );
                }
              } else {
                r.ended = true;
                r.shakeTimer = 0.35;
                gameAudio.playChiptuneExplosion();
                for (let k = 0; k < 20; k++) {
                  spawnParticle(
                    r.x,
                    1.0,
                    r.z,
                    (Math.random() - 0.5) * 9,
                    3 + Math.random() * 6,
                    (Math.random() - 0.5) * 9,
                    0.28,
                    0.65,
                    PARTICLE_CRASH,
                  );
                }
                onRunEnd(r.sparkCoins, Math.round(r.distance));
                setGameState((prev) => ({
                  ...prev,
                  status: 'GAME_OVER',
                  endReason: `Wiped out at ${Math.round(r.distance)}m!`,
                }));
              }
            }
          }
        }
      }

      // Spark Coins collection & Coin Magnet Charm
      const coinRadius = 1.45 * pickupMargin;
      for (let i = 0; i < POOL_COINS; i++) {
        const c = r.coins[i];
        if (!c.active) continue;
        if (c.z > r.z + 14) {
          c.active = false;
          continue;
        }
        if (c.collected) continue;

        const dist = Math.hypot(c.x - r.x, c.z - r.z);
        if (hasMagnet && dist < 8.5) {
          c.x += (r.x - c.x) * Math.min(1, 11 * dt);
          c.z += (r.z - c.z) * Math.min(1, 11 * dt);
          c.y += (r.y + 0.9 - c.y) * Math.min(1, 11 * dt);
        }
        if (
          Math.hypot(c.x - r.x, c.z - r.z) < coinRadius &&
          Math.abs(c.y - (r.y + 0.9)) < 1.85
        ) {
          c.collected = true;
          c.active = false;
          r.sparkCoins++;
          if (r.comboTimer > 0) r.comboTimer = Math.min(5.0, r.comboTimer + 0.6);
          gameAudio.playCoinPickup();
          setGameState((prev) => ({
            ...prev,
            score: prev.score + getConfig('coinScore'),
          }));
          for (let k = 0; k < 6; k++) {
            spawnParticle(
              c.x,
              c.y,
              c.z,
              (Math.random() - 0.5) * 4,
              2 + Math.random() * 3,
              (Math.random() - 0.5) * 4,
              0.18,
              0.4,
              PARTICLE_GOLD,
            );
          }
        }
      }

      // Custom challenge victory check
      if (activeCourse && r.distance >= activeCourse.goalMeters && !r.ended) {
        r.ended = true;
        const clearCoins = r.sparkCoins + 15;
        onRunEnd(clearCoins, Math.round(r.distance));
        setGameState((prev) => ({
          ...prev,
          score: prev.score + 500,
          status: 'VICTORY',
        }));
      }
    }

    // Update Rapier kinematic player & floor chunk tracking
    const body = playerBodyRef.current;
    if (body && isBodyAlive(body)) {
      body.setNextKinematicTranslation(toVec3({x: r.x, y: r.y, z: r.z}));
    }
    const groundBody = groundBodyRef.current;
    if (groundBody && isBodyAlive(groundBody)) {
      groundBody.setNextKinematicTranslation({x: 0, y: -1, z: r.z});
    }

    // Update player visual transform, ground-pinned landing shadow & trick rotations
    if (playerVisualRef.current) {
      playerVisualRef.current.position.set(r.x, r.y, r.z);
      const targetLean = ((r.lane - 1) * getConfig('laneWidth') - r.x) * -0.09;
      playerVisualRef.current.rotation.z = THREE.MathUtils.lerp(
        playerVisualRef.current.rotation.z,
        targetLean,
        Math.min(1, 14 * dt),
      );
    }
    if (playerShadowRef.current) {
      playerShadowRef.current.position.set(r.x, 0.04, r.z);
      const shadowScale = Math.max(0.45, 1.0 - r.y * 0.09);
      playerShadowRef.current.scale.set(shadowScale, shadowScale, 1);
    }
    if (trickPivotRef.current) {
      trickPivotRef.current.rotation.set(
        r.trickAxis === 'x' ? -r.trickAngle : 0,
        r.trickAxis === 'y' ? r.trickAngle : 0,
        r.trickAxis === 'z' ? r.trickAngle : 0,
      );
    }

    // Leapfrog 3 track chunks & haze wall along -Z
    const baseChunkIdx = Math.floor(-r.z / CHUNK_LEN);
    for (let i = 0; i < 3; i++) {
      const grp = chunkRefs.current[i];
      if (grp) {
        const chunkZ = -(baseChunkIdx + i - 0.3) * CHUNK_LEN;
        grp.position.set(0, 0, chunkZ);
      }
    }
    if (hazeRef.current) {
      hazeRef.current.position.set(0, 0, r.z - 20);
    }
    if (finishGateRef.current && activeCourse) {
      finishGateRef.current.position.set(0, 0, -activeCourse.goalMeters);
    }

    // Sync obstacle pool meshes without React re-renders
    for (let i = 0; i < POOL_OBSTACLES; i++) {
      const ob = r.obstacles[i];
      const grp = obstacleGroupRefs.current[i];
      if (!grp) continue;
      grp.visible = ob.active;
      if (ob.active) {
        grp.position.set(ob.x, 0, ob.z);
        const kinds: Array<'low' | 'tall' | 'high' | 'ramp'> = [
          'low',
          'tall',
          'high',
          'ramp',
        ];
        for (const k of kinds) {
          const sub = obstacleSubRefs.current[k][i];
          if (sub) sub.visible = ob.kind === k;
        }
      }
    }

    // Sync coin pool meshes
    const elapsed = state.clock.elapsedTime;
    for (let i = 0; i < POOL_COINS; i++) {
      const c = r.coins[i];
      const grp = coinGroupRefs.current[i];
      if (!grp) continue;
      grp.visible = c.active && !c.collected;
      if (grp.visible) {
        grp.position.set(c.x, c.y + Math.sin(elapsed * 4 + i) * 0.14, c.z);
        grp.rotation.y = elapsed * 3.2 + i * 0.4;
      }
    }

    // Wrap flanking scenery props endlessly along -Z
    for (let i = 0; i < POOL_SCENERY; i++) {
      const sc = r.scenery[i];
      if (sc.z > r.z + 18) {
        sc.z -= (POOL_SCENERY / 2) * 16;
      }
      const grp = sceneryGroupRefs.current[i];
      if (grp) {
        grp.position.set(sc.x, 0, sc.z);
      }
    }

    // Update instanced particle pool
    const pMesh = particlesMeshRef.current;
    if (pMesh) {
      const pool = particlesRef.current;
      for (let i = 0; i < MAX_PARTICLES; i++) {
        const s = pool[i];
        if (s.active) {
          s.life -= dt;
          if (s.life <= 0) {
            s.active = false;
            tempVec3.set(0, -100, 0);
            tempVec3B.set(0.001, 0.001, 0.001);
            tempQuat.identity();
            tempMatrix.compose(tempVec3, tempQuat, tempVec3B);
          } else {
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            s.z += s.vz * dt;
            s.vy -= 8 * dt;
            const sf = s.size * (s.life / s.maxLife);
            tempVec3.set(s.x, Math.max(0.05, s.y), s.z);
            tempVec3B.set(sf, sf, sf);
            tempEuler.set(s.life * 4, s.life * 3, 0);
            tempQuat.setFromEuler(tempEuler);
            tempMatrix.compose(tempVec3, tempQuat, tempVec3B);
            pMesh.setColorAt(i, s.color);
          }
        } else {
          tempVec3.set(0, -100, 0);
          tempVec3B.set(0.001, 0.001, 0.001);
          tempQuat.identity();
          tempMatrix.compose(tempVec3, tempQuat, tempVec3B);
        }
        pMesh.setMatrixAt(i, tempMatrix);
      }
      pMesh.instanceMatrix.needsUpdate = true;
      if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
    }

    // Sync React visual toggles ONLY when boolean state changes
    const nextAirborne = r.y > 0.12;
    const nextDucking = r.duckTimer > 0;
    const nextShield = r.shieldLeft > 0;
    const nextSlowMo = r.slowMoTimer > 0;
    const vc = visualCacheRef.current;
    if (
      vc.isAirborne !== nextAirborne ||
      vc.isDucking !== nextDucking ||
      vc.hasShield !== nextShield ||
      vc.isSlowMo !== nextSlowMo
    ) {
      vc.isAirborne = nextAirborne;
      vc.isDucking = nextDucking;
      vc.hasShield = nextShield;
      vc.isSlowMo = nextSlowMo;
      setVisualState({
        isAirborne: nextAirborne,
        isDucking: nextDucking,
        hasShield: nextShield,
        hasMagnet,
        isSlowMo: nextSlowMo,
      });
    }

    // Smooth third-person chase camera with portrait pullback
    const shakeX = r.shakeTimer > 0 ? (Math.random() - 0.5) * 0.45 : 0;
    const shakeY = r.shakeTimer > 0 ? (Math.random() - 0.5) * 0.35 : 0;
    camDesired.set(
      r.x * 0.68 + shakeX,
      getConfig('cameraY') * (0.95 + (pull - 1) * 0.5) + r.y * 0.45 + shakeY,
      r.z + getConfig('cameraZ') * pull,
    );
    camera.position.lerp(camDesired, Math.min(1, 10 * dt));
    camLookAt.set(r.x * 0.45, 1.3 + r.y * 0.35, r.z - 12);
    camera.lookAt(camLookAt);

    // Throttled HUD snapshot
    r.hudTimer += dt;
    if (r.hudTimer >= 0.08) {
      r.hudTimer = 0;
      const cText =
        r.countdownTimer > 0
          ? r.countdownTimer > 1.0
            ? '3'
            : r.countdownTimer > 0.5
              ? '2'
              : '1'
          : r.goTimer > 0
            ? 'GO!'
            : null;
      onHudUpdate({
        distance: Math.round(r.distance),
        speedKmh: Math.round(r.speed * 3.2),
        sparkCoinsRun: r.sparkCoins,
        combo: r.combo,
        routineStep: r.routineIdx,
        shieldActive: r.shieldLeft > 0,
        boostCharge: Math.round(r.boostCharge),
        isSlowMo: r.slowMoTimer > 0,
        callout: r.callout,
        lastTrickName: r.lastTrickName,
        countdownText: cText,
        challengeGoalMeters: activeCourse?.goalMeters ?? null,
      });
    }
  });

  const laneW = getConfig('laneWidth');
  const trackTotalWidth = laneW * 3 + 2.2;

  return (
    <group>
      <EnvironmentSync skyColor={disc.skyColor} fogColor={disc.fogColor} />
      <SunLight targetZRef={runnerZRef} />
      <hemisphereLight
        color={disc.hemiSky}
        groundColor={disc.hemiGround}
        intensity={getConfig('hemiIntensity')}
      />

      <group ref={hazeRef}>
        <HazeWall radius={200} height={65} color={disc.fogColor} />
      </group>

      {/* Solid Kinematic Ground Floor Collider beneath runner */}
      <RigidBody ref={groundBodyRef} type="kinematicPosition" friction={0}>
        <CuboidCollider args={[50, 1, 160]} position={[0, 0, 0]} />
      </RigidBody>

      {/* 3 Leapfrogging Procedural Track & Terrain Shoulder Chunks */}
      {[0, 1, 2].map((idx) => (
        <group
          key={idx}
          ref={(el) => {
            chunkRefs.current[idx] = el;
          }}
          position={[0, 0, -idx * CHUNK_LEN]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[trackTotalWidth, CHUNK_LEN]} />
            <meshStandardMaterial map={trackTexture} roughness={0.65} />
          </mesh>
          <mesh position={[-38, -0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[64, CHUNK_LEN]} />
            <meshStandardMaterial map={shoulderTexture} roughness={0.92} />
          </mesh>
          <mesh position={[38, -0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[64, CHUNK_LEN]} />
            <meshStandardMaterial map={shoulderTexture} roughness={0.92} />
          </mesh>
          {/* Sleek low track-edge guard curbs instead of giant gray wall slabs */}
          <mesh position={[-(trackTotalWidth * 0.5 + 0.35), 0.28, 0]} receiveShadow>
            <boxGeometry args={[0.7, 0.56, CHUNK_LEN]} />
            <meshStandardMaterial color={disc.accentColor} roughness={0.5} />
          </mesh>
          <mesh position={[trackTotalWidth * 0.5 + 0.35, 0.28, 0]} receiveShadow>
            <boxGeometry args={[0.7, 0.56, CHUNK_LEN]} />
            <meshStandardMaterial color={disc.accentColor} roughness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Optional Challenge Course Finish Arch */}
      {activeCourse && (
        <group ref={finishGateRef} position={[0, 0, -activeCourse.goalMeters]}>
          <mesh position={[-6.4, 3.2, 0]} castShadow>
            <cylinderGeometry args={[0.35, 0.4, 6.4, 12]} />
            <meshStandardMaterial color="#fbbf24" roughness={0.35} />
          </mesh>
          <mesh position={[6.4, 3.2, 0]} castShadow>
            <cylinderGeometry args={[0.35, 0.4, 6.4, 12]} />
            <meshStandardMaterial color="#fbbf24" roughness={0.35} />
          </mesh>
          <mesh position={[0, 6.2, 0]} castShadow>
            <boxGeometry args={[13.6, 1.3, 0.9]} />
            <meshStandardMaterial
              color="#34d399"
              emissive="#10b981"
              emissiveIntensity={0.6}
            />
          </mesh>
        </group>
      )}

      {/* Pooled Obstacles */}
      {Array.from({length: POOL_OBSTACLES}, (_, i) => (
        <group
          key={i}
          ref={(el) => {
            obstacleGroupRefs.current[i] = el;
          }}
          visible={false}>
          <group
            ref={(el) => {
              obstacleSubRefs.current.low[i] = el;
            }}>
            <ObstacleVisual
              discipline={discipline}
              kind="low"
              hazardColor={disc.hazardColor}
              rampColor={disc.rampColor}
            />
          </group>
          <group
            ref={(el) => {
              obstacleSubRefs.current.tall[i] = el;
            }}>
            <ObstacleVisual
              discipline={discipline}
              kind="tall"
              hazardColor={disc.hazardColor}
              rampColor={disc.rampColor}
            />
          </group>
          <group
            ref={(el) => {
              obstacleSubRefs.current.high[i] = el;
            }}>
            <ObstacleVisual
              discipline={discipline}
              kind="high"
              hazardColor={disc.hazardColor}
              rampColor={disc.rampColor}
            />
          </group>
          <group
            ref={(el) => {
              obstacleSubRefs.current.ramp[i] = el;
            }}>
            <ObstacleVisual
              discipline={discipline}
              kind="ramp"
              hazardColor={disc.hazardColor}
              rampColor={disc.rampColor}
            />
          </group>
        </group>
      ))}

      {/* Pooled Spark Coins */}
      {Array.from({length: POOL_COINS}, (_, i) => (
        <group
          key={i}
          ref={(el) => {
            coinGroupRefs.current[i] = el;
          }}
          visible={false}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.48, 0.48, 0.16, 14]} />
            <meshStandardMaterial
              color="#fde047"
              emissive="#f59e0b"
              emissiveIntensity={0.55}
              roughness={0.25}
              metalness={0.4}
            />
          </mesh>
        </group>
      ))}

      {/* Pooled Flanking Scenery Props */}
      {runRef.current.scenery.map((sc, idx) => (
        <group
          key={idx}
          ref={(el) => {
            sceneryGroupRefs.current[idx] = el;
          }}
          position={[sc.x, 0, sc.z]}>
          <SceneryProp discipline={discipline} variant={sc.variant} />
        </group>
      ))}

      {/* Player Athlete Kinematic Physics & Visual Rig */}
      <RigidBody
        ref={playerBodyRef}
        type="kinematicPosition"
        colliders={false}
        position={[0, 0, 0]}>
        <CuboidCollider args={[0.45, 0.85, 0.45]} position={[0, 0.85, 0]} />
      </RigidBody>

      {/* Projected ground-pinned landing shadow for crisp 3D jump depth perception */}
      <mesh
        ref={playerShadowRef}
        position={[0, 0.04, 0]}
        rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.74, 20]} />
        <meshBasicMaterial color="#0f172a" transparent opacity={0.38} />
      </mesh>

      <group ref={playerVisualRef} position={[0, 0, 0]}>
        <group ref={trickPivotRef} position={[0, 0.9, 0]}>
          <group position={[0, -0.9, 0]}>
            <AthleteVisual
              discipline={discipline}
              costume={costume}
              isAirborne={visualState.isAirborne}
              isDucking={visualState.isDucking}
              hasShield={visualState.hasShield}
              hasMagnet={visualState.hasMagnet}
              isSlowMo={visualState.isSlowMo}
            />
          </group>
        </group>
        <pointLight
          color="#fef08a"
          intensity={14}
          distance={12}
          decay={1.2}
          position={[0, 2.5, -1]}
          castShadow={false}
        />
      </group>

      {/* Pooled Instanced Particles */}
      <instancedMesh
        ref={particlesMeshRef}
        args={[undefined, undefined, MAX_PARTICLES]}
        frustumCulled={false}>
        <dodecahedronGeometry args={[1, 0]} />
        <meshBasicMaterial />
      </instancedMesh>
    </group>
  );
});

function hasWebGLApi(): boolean {
  if (typeof window === 'undefined') return true;
  return (
    'WebGL2RenderingContext' in window || 'WebGLRenderingContext' in window
  );
}

const WEBGL_CONTEXT_ERROR_RE = /webgl2? context/i;

class CanvasErrorBoundary extends Component<
  {readonly children: React.ReactNode; readonly fallback: React.ReactNode},
  {readonly error: Error | null}
> {
  state: {readonly error: Error | null} = {error: null};

  static getDerivedStateFromError(error: Error) {
    return {error};
  }

  componentDidCatch(error: Error): void {
    if (WEBGL_CONTEXT_ERROR_RE.test(error?.message ?? '')) {
      console.warn('[Game] WebGL unavailable, switching to software 3D:', error);
    }
  }

  render(): React.ReactNode {
    const {error} = this.state;
    if (error) {
      if (!WEBGL_CONTEXT_ERROR_RE.test(error.message ?? '')) {
        throw error;
      }
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export const Game = React.memo(function Game({
  runKey,
  discipline,
  costumeId,
  routine,
  equippedGear,
  activeCourse,
  reincarnatedBoost,
  assistOn,
  usingTouch,
  gameState,
  setGameState,
  gameStateRef,
  externalInputRef,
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
  reincarnatedBoost: boolean;
  assistOn: boolean;
  usingTouch: boolean;
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  gameStateRef: MutableRefObject<GameState>;
  externalInputRef?: MutableRefObject<InputSnapshot>;
  swipeRef: MutableRefObject<SwipeCommand | null>;
  isPausedOverlay: boolean;
  onHudUpdate: (hud: RunnerHudTelemetry) => void;
  onRunEnd: (coinsEarned: number, distance: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useInput(containerRef, {enabled: true, externalInputRef});
  const [webGlAvailable, setWebGlAvailable] = useState(hasWebGLApi);

  const createGlRenderer = useCallback(
    (defaultProps: Record<string, unknown> | HTMLCanvasElement) => {
      const canvas =
        defaultProps instanceof HTMLCanvasElement
          ? defaultProps
          : (defaultProps.canvas as HTMLCanvasElement | undefined);
      const baseProps =
        defaultProps instanceof HTMLCanvasElement ? {canvas} : defaultProps;

      const attempts: Array<() => THREE.WebGLRenderer> = [
        () =>
          new THREE.WebGLRenderer({
            ...baseProps,
            antialias: true,
            alpha: false,
            powerPreference: 'high-performance',
            preserveDrawingBuffer: false,
          }),
        () =>
          new THREE.WebGLRenderer({
            ...baseProps,
            antialias: false,
            alpha: false,
            powerPreference: 'low-power',
            failIfMajorPerformanceCaveat: false,
          }),
      ];

      for (const tryCreate of attempts) {
        try {
          const renderer = tryCreate();
          renderer.toneMapping = THREE.ACESFilmicToneMapping;
          renderer.toneMappingExposure = 1.1;
          renderer.domElement?.addEventListener(
            'webglcontextlost',
            (e) => e.preventDefault(),
            false,
          );
          return renderer;
        } catch (err) {
          console.warn('[Game] WebGLRenderer attempt failed:', err);
        }
      }
      setWebGlAvailable(false);
      return new Promise<never>(() => {});
    },
    [],
  );

  const softwareFallback = (
    <SoftwareRunnerFallback
      runKey={runKey}
      discipline={discipline}
      costumeId={costumeId}
      routine={routine}
      equippedGear={equippedGear}
      activeCourse={activeCourse}
      assistOn={assistOn}
      gameState={gameState}
      setGameState={setGameState}
      gameStateRef={gameStateRef}
      inputRef={inputRef}
      swipeRef={swipeRef}
      isPausedOverlay={isPausedOverlay}
      onHudUpdate={onHudUpdate}
      onRunEnd={onRunEnd}
    />
  );

  return (
    <div ref={containerRef} className="w-full h-full canvas-wrapper">
      {webGlAvailable ? (
        <CanvasErrorBoundary fallback={softwareFallback}>
          <Canvas
            shadows
            dpr={[1, 1.5]}
            camera={INITIAL_CAMERA}
            gl={createGlRenderer}
            className="w-full h-full block">
            <Suspense fallback={null}>
              <ambientLight
                color={getConfig('ambientColor')}
                intensity={getConfig('ambientIntensity')}
              />
              <Physics
                key={runKey}
                gravity={[0, getConfig('gravity'), 0]}
                timeStep={1 / 60}
                interpolate={false}
                paused={isPausedOverlay || gameState.status !== 'PLAYING'}>
                <RunnerScene
                  key={runKey}
                  discipline={discipline}
                  costumeId={costumeId}
                  routine={routine}
                  equippedGear={equippedGear}
                  activeCourse={activeCourse}
                  reincarnatedBoost={reincarnatedBoost}
                  assistOn={assistOn}
                  usingTouch={usingTouch}
                  gameState={gameState}
                  setGameState={setGameState}
                  inputRef={inputRef}
                  swipeRef={swipeRef}
                  gameStateRef={gameStateRef}
                  isPausedOverlay={isPausedOverlay}
                  onHudUpdate={onHudUpdate}
                  onRunEnd={onRunEnd}
                />
              </Physics>
            </Suspense>
          </Canvas>
        </CanvasErrorBoundary>
      ) : (
        softwareFallback
      )}
    </div>
  );
});
