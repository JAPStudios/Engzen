import {Canvas, useFrame, useThree} from '@react-three/fiber';
import {
  BallCollider,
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
  BreakfastCarMesh,
  BreakfastPond,
  BreakfastRacerVariant,
  CheckeredStartArch,
  HazeWall,
  KitchenProp,
} from './BreakfastModels';
import {SoftwareBreakfastFallback} from './SoftwareBreakfastFallback';
import {
  type BreakfastSpoilerId,
  type BreakfastWheelId,
  CIRCUITS,
  computeKartStats,
  getConfig,
  type KartLoadout,
  RACERS,
  SPOILERS,
  TOTAL_LEVELS,
  WHEELS,
} from './constants';
import {InputSnapshot, useInput} from './input';
import {
  buildTrackData,
  ClosestTrackInfo,
  findClosestOnTrack,
  TrackData,
} from './track';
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

export interface HudTelemetry {
  lap: number;
  totalLaps: number;
  position: number;
  totalRacers: number;
  speedKmh: number;
  boost: number;
  timer: number;
  isBrakingFast: boolean;
  isBoosting: boolean;
  callout: string | null;
  progressPct: number;
}

interface SceneProps {
  kartLoadout: KartLoadout;
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  inputRef: MutableRefObject<InputSnapshot>;
  exitChat: (payload: Record<string, unknown>) => Promise<void>;
  gameStateRef: MutableRefObject<GameState>;
  isPausedOverlay: boolean;
  onHudUpdate: (hud: HudTelemetry) => void;
}

const INITIAL_CAMERA = {
  fov: 65,
  near: 0.1,
  far: 550,
  position: [0, 8, 16] as [number, number, number],
};

const camDesired = new THREE.Vector3();
const camLookAt = new THREE.Vector3();
const sunFocus = new THREE.Vector3();
const sunForward = new THREE.Vector3();
const SUN_FOCUS_DISTANCE = 14;
const SUN_OFFSET: readonly [number, number, number] = [18, 36, 22];
const SUN_SHADOW_EXTENT = 32;

const closestScratch: ClosestTrackInfo = {
  sampleIndex: 0,
  t: 0,
  distance: 0,
  signedOffset: 0,
  point: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  right: new THREE.Vector3(),
};

const aiClosestScratch: ClosestTrackInfo = {
  sampleIndex: 0,
  t: 0,
  distance: 0,
  signedOffset: 0,
  point: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  right: new THREE.Vector3(),
};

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

interface AiRacerState {
  id: number;
  name: string;
  variant: BreakfastRacerVariant;
  wheelVariant: BreakfastWheelId;
  spoilerVariant: BreakfastSpoilerId;
  sampleFloat: number;
  prevSampleIdx: number;
  cumulativeSteps: number;
  laneOffset: number;
  speedMul: number;
  speed: number;
  x: number;
  z: number;
  rotY: number;
  jamTimer: number;
}

const MAX_PARTICLES = 90;
const PARTICLE_COLOR_BOOST = new THREE.Color('#fbbf24');
const PARTICLE_COLOR_SMOKE = new THREE.Color('#f8fafc');
const PARTICLE_COLOR_COIN = new THREE.Color('#fde047');
const PARTICLE_COLOR_JAM = new THREE.Color('#e11d48');

function createBrakeZoneChevronTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(245, 158, 11, 0.35)';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let y = 40; y <= 220; y += 90) {
    ctx.beginPath();
    ctx.moveTo(34, y + 36);
    ctx.lineTo(128, y);
    ctx.lineTo(222, y + 36);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createJamTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = '#be123c';
  ctx.beginPath();
  ctx.arc(64, 64, 48, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fb7185';
  ctx.beginPath();
  ctx.arc(48, 48, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(88, 78, 14, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function SunLight(): React.ReactElement {
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const {camera} = useThree();

  useFrame(() => {
    const light = lightRef.current;
    if (!light) return;
    camera.getWorldDirection(sunForward);
    sunFocus
      .copy(camera.position)
      .addScaledVector(sunForward, SUN_FOCUS_DISTANCE);
    sunFocus.y = 0;

    light.position.set(
      sunFocus.x + SUN_OFFSET[0],
      sunFocus.y + SUN_OFFSET[1],
      sunFocus.z + SUN_OFFSET[2],
    );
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
      shadow-camera-far={100}
      shadow-camera-left={-SUN_SHADOW_EXTENT}
      shadow-camera-right={SUN_SHADOW_EXTENT}
      shadow-camera-top={SUN_SHADOW_EXTENT}
      shadow-camera-bottom={-SUN_SHADOW_EXTENT}
      shadow-bias={-0.0005}
      shadow-normalBias={0.02}
    />
  );
}

function CameraSetup({
  bgColor,
  horizonColor,
}: {
  bgColor: string;
  horizonColor: string;
}): null {
  const {camera, scene} = useThree();

  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = getConfig('fov');
      camera.updateProjectionMatrix();
    }
    scene.background = new THREE.Color(bgColor);
    scene.fog = new THREE.Fog(horizonColor, 220, 480);
  }, [camera, scene, bgColor, horizonColor]);

  return null;
}

const RacingScene = React.memo(function RacingScene({
  kartLoadout,
  gameState,
  setGameState,
  inputRef,
  gameStateRef,
  isPausedOverlay,
  onHudUpdate,
}: SceneProps) {
  const {camera} = useThree();
  const kartStats = useMemo(() => computeKartStats(kartLoadout), [kartLoadout]);
  const levelIndex = Math.max(
    0,
    Math.min(CIRCUITS.length - 1, (gameState.level || 1) - 1),
  );
  const circuit = CIRCUITS[levelIndex];

  const trackData: TrackData = useMemo(() => buildTrackData(circuit), [circuit]);
  const brakeZoneTex = useMemo(() => createBrakeZoneChevronTexture(), []);
  const jamTex = useMemo(() => createJamTexture(), []);

  const spawnSample = trackData.samples[2];
  const spawnRotY = Math.atan2(-spawnSample.tangent.x, -spawnSample.tangent.z);
  const playerSpawnPos = useMemo<[number, number, number]>(() => {
    const px = spawnSample.point.x - spawnSample.right.x * 2.5;
    const pz = spawnSample.point.z - spawnSample.right.z * 2.5;
    return [px, 0, pz];
  }, [spawnSample]);

  const archSample = trackData.samples[0];
  const archRotY = Math.atan2(-archSample.tangent.x, -archSample.tangent.z);
  const archPos = useMemo<[number, number, number]>(
    () => [archSample.point.x, 0, archSample.point.z],
    [archSample],
  );

  // Build 7 AI rivals from all cultural breakfast racers not driven by player
  const initialAiRacers = useMemo<AiRacerState[]>(() => {
    const rivals = RACERS.filter((r) => r.id !== kartLoadout.driver);
    const laneOffsets = [2.7, -2.7, 2.5, -2.5, 2.2, -2.2, 0];
    const speedMuls = [0.92, 0.95, 0.98, 1.0, 1.02, 1.04, 1.06];
    return rivals.map((r, i) => ({
      id: i,
      name: r.driver,
      variant: r.id,
      wheelVariant: WHEELS[i % WHEELS.length].id,
      spoilerVariant: SPOILERS[i % SPOILERS.length].id,
      sampleFloat: 4 + i * 2.4,
      prevSampleIdx: Math.floor(4 + i * 2.4),
      cumulativeSteps: Math.floor(4 + i * 2.4),
      laneOffset: laneOffsets[i % laneOffsets.length],
      speedMul: speedMuls[i % speedMuls.length],
      speed: 0,
      x: 0,
      z: 0,
      rotY: spawnRotY,
      jamTimer: 0,
    }));
  }, [kartLoadout.driver, spawnRotY]);

  const bodyRef = useRef<RapierRigidBody>(null);
  const playerVisualGroupRef = useRef<THREE.Group>(null);
  const playerChassisTiltRef = useRef<THREE.Group>(null);
  const aiGroupRefs = useRef<(THREE.Group | null)[]>([]);
  const pickupGroupRefs = useRef<(THREE.Group | null)[]>([]);
  const particlesMeshRef = useRef<THREE.InstancedMesh>(null);

  const [playerVisualFlags, setPlayerVisualFlags] = useState({
    isBoosting: false,
    isBraking: false,
  });

  const raceRef = useRef({
    pos: new THREE.Vector3(playerSpawnPos[0], 0, playerSpawnPos[2]),
    rotY: spawnRotY,
    speed: 0,
    boost: kartLoadout.spoiler === 'maple' ? 55 : 40,
    boostSfxCooldown: 0,
    autoBoostTimer: 0,
    jamTimer: 0,
    shakeTimer: 0,
    bumpCooldown: 0,
    sampleIdx: 2,
    prevSampleIdx: 2,
    cumulativeSteps: 2,
    lap: 1,
    timer: getConfig('roundDuration'),
    pitchVisual: 0,
    rollVisual: 0,
    finished: false,
    callout: null as string | null,
    calloutTimer: 0,
    hudTimer: 0,
    brakeZonesCleared: new Set<number>(),
    pickupCooldowns: new Array<number>(trackData.pickups.length).fill(0),
    aiRacers: initialAiRacers,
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
      color: new THREE.Color('#fbbf24'),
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

  useEffect(() => {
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

    const r = raceRef.current;
    const samples = trackData.samples;
    const n = samples.length;
    r.aiRacers.forEach((ai, i) => {
      const idx = Math.floor(ai.sampleFloat) % n;
      const s = samples[idx];
      ai.x = s.point.x + s.right.x * ai.laneOffset;
      ai.z = s.point.z + s.right.z * ai.laneOffset;
      ai.rotY = Math.atan2(-s.tangent.x, -s.tangent.z);
      const grp = aiGroupRefs.current[i];
      if (grp) {
        grp.position.set(ai.x, 0, ai.z);
        grp.rotation.y = ai.rotY;
      }
    });

    const sx = playerSpawnPos[0];
    const sz = playerSpawnPos[2];
    camera.position.set(
      sx + Math.sin(spawnRotY) * getConfig('cameraZ'),
      getConfig('cameraY'),
      sz + Math.cos(spawnRotY) * getConfig('cameraZ'),
    );
    camera.lookAt(sx, 1.2, sz);
  }, [trackData, playerSpawnPos, spawnRotY, camera]);

  const triggerCallout = (text: string, dur = 1.4) => {
    raceRef.current.callout = text;
    raceRef.current.calloutTimer = dur;
  };

  useFrame((state, delta) => {
    const input = inputRef.current;

    if (gameState.status === 'START') {
      const t = state.clock.elapsedTime * 0.25;
      const sx = playerSpawnPos[0];
      const sz = playerSpawnPos[2];
      camera.position.set(
        sx + Math.cos(t) * 14,
        6.5,
        sz + Math.sin(t) * 14,
      );
      camera.lookAt(sx, 1.0, sz);
      return;
    }

    if (gameState.status !== 'PLAYING' || isPausedOverlay) return;

    const dt = Math.min(delta, 0.06);
    const r = raceRef.current;
    const body = bodyRef.current;
    const pGroup = playerVisualGroupRef.current;
    if (!body || !pGroup || !isBodyAlive(body)) return;

    const totalLaps = getConfig('totalLaps');
    const maxSpeed = getConfig('maxSpeed') * kartStats.maxSpeedMul;
    const accel = getConfig('acceleration') * kartStats.accelMul;
    const brakePower = getConfig('brakePower');
    const turnRate = getConfig('turnRate') * kartStats.turnRateMul;
    const boostMult = getConfig('boostMultiplier') * kartStats.boostPowerMul;
    const nSamples = trackData.samples.length;

    r.timer = Math.max(0, r.timer - dt);
    if (r.timer <= 0 && !r.finished) {
      r.finished = true;
      setGameState((prev) => ({
        ...prev,
        status: 'GAME_OVER',
        endReason: 'The Morning Rush timer ran out!',
      }));
      return;
    }

    const actions = input?.actions;
    const analogX = input?.analogMove?.x ?? 0;
    const analogY = input?.analogMove?.y ?? 0;
    const analogThrottle =
      analogY < -0.15 ? Math.min(1, -analogY / 0.55) : 0;
    const analogBrake = analogY > 0.35;

    const gas = Boolean(actions?.up) || analogThrottle > 0;
    const gasStrength = actions?.up ? 1 : analogThrottle;
    const brake = Boolean(actions?.down) || analogBrake;
    const steerLeft = Boolean(actions?.left);
    const steerRight = Boolean(actions?.right);
    const boostBtn = Boolean(actions?.confirm);

    let steer = 0;
    if (steerLeft) steer += 1;
    if (steerRight) steer -= 1;
    if (steer === 0 && Math.abs(analogX) > 0.08) {
      steer = -analogX;
    }

    if (r.autoBoostTimer > 0) r.autoBoostTimer = Math.max(0, r.autoBoostTimer - dt);
    if (r.jamTimer > 0) r.jamTimer = Math.max(0, r.jamTimer - dt);
    if (r.shakeTimer > 0) r.shakeTimer = Math.max(0, r.shakeTimer - dt);
    if (r.bumpCooldown > 0) r.bumpCooldown = Math.max(0, r.bumpCooldown - dt);
    if (r.boostSfxCooldown > 0) r.boostSfxCooldown = Math.max(0, r.boostSfxCooldown - dt);
    if (r.calloutTimer > 0) {
      r.calloutTimer -= dt;
      if (r.calloutTimer <= 0) r.callout = null;
    }

    const canManualBoost = boostBtn && r.boost > 2;
    const isBoosting = !r.finished && (canManualBoost || r.autoBoostTimer > 0);
    if (canManualBoost && r.autoBoostTimer <= 0) {
      r.boost = Math.max(0, r.boost - 34 * dt);
      if (r.boostSfxCooldown <= 0) {
        gameAudio.playConfirmSelect();
        r.boostSfxCooldown = 0.55;
      }
    }

    const isBrakingFast = !r.finished && brake && r.speed > 5;
    const jamMult = r.jamTimer > 0 ? 0.52 : 1.0;
    const activeMaxSpeed = maxSpeed * (isBoosting ? boostMult : 1.0) * jamMult;

    if (isBoosting) {
      r.speed = THREE.MathUtils.lerp(r.speed, activeMaxSpeed, Math.min(1, 5.5 * dt));
    } else if (brake) {
      if (r.speed > 1.5) {
        r.speed = Math.max(0, r.speed - brakePower * dt);
      } else {
        r.speed = Math.max(-10, r.speed - accel * 0.65 * dt);
      }
    } else if (gas) {
      const targetGasMax = activeMaxSpeed * gasStrength;
      if (r.speed < targetGasMax) {
        r.speed = Math.min(targetGasMax, r.speed + accel * gasStrength * dt);
      } else {
        r.speed = THREE.MathUtils.lerp(r.speed, targetGasMax, Math.min(1, 2.5 * dt));
      }
    } else {
      const drag = 7.5 * dt;
      if (Math.abs(r.speed) <= drag) r.speed = 0;
      else r.speed -= Math.sign(r.speed) * drag;
    }

    if (r.speed > activeMaxSpeed) {
      r.speed = THREE.MathUtils.lerp(r.speed, activeMaxSpeed, Math.min(1, 4 * dt));
    }

    if (isBrakingFast) {
      r.boost = Math.min(100, r.boost + 26 * kartStats.brakeChargeMul * dt);
    }

    if (
      playerVisualFlags.isBoosting !== isBoosting ||
      playerVisualFlags.isBraking !== brake
    ) {
      setPlayerVisualFlags({isBoosting, isBraking: brake});
    }

    const speedRatio = Math.min(1, Math.abs(r.speed) / 10);
    const reverseFlip = r.speed < -0.5 ? -1 : 1;
    const driftBonus = isBrakingFast ? 1.48 : 1.0;
    r.rotY += steer * turnRate * driftBonus * speedRatio * reverseFlip * dt;

    const fwdX = -Math.sin(r.rotY);
    const fwdZ = -Math.cos(r.rotY);

    const curVel = body.linvel();
    body.setLinvel(
      toVec3({
        x: fwdX * r.speed,
        y: curVel.y,
        z: fwdZ * r.speed,
      }),
      true,
    );

    const tPos = body.translation();
    r.pos.set(tPos.x, Math.max(0, tPos.y), tPos.z);

    findClosestOnTrack(trackData.samples, r.pos.x, r.pos.z, r.sampleIdx, closestScratch);
    r.sampleIdx = closestScratch.sampleIndex;

    const maxOffset = circuit.trackWidth * 0.5 - 0.65;
    if (Math.abs(closestScratch.signedOffset) > maxOffset) {
      const sign = Math.sign(closestScratch.signedOffset);
      const clampedOffset = sign * maxOffset;
      const clampedX =
        closestScratch.point.x + closestScratch.right.x * clampedOffset;
      const clampedZ =
        closestScratch.point.z + closestScratch.right.z * clampedOffset;
      body.setTranslation({x: clampedX, y: tPos.y, z: clampedZ}, true);
      r.pos.set(clampedX, Math.max(0, tPos.y), clampedZ);

      const outwardDot =
        (fwdX * closestScratch.right.x + fwdZ * closestScratch.right.z) * sign;

      if (outwardDot > 0) {
        if (outwardDot > 0.32 && r.speed > 12 && r.bumpCooldown <= 0) {
          r.bumpCooldown = 0.45;
          r.shakeTimer = 0.12;
          r.speed *= 0.92;
          gameAudio.playMeleePunch();
        } else {
          r.speed *= Math.max(0.92, 1 - 0.35 * outwardDot * dt);
        }

        const trackRotY = Math.atan2(
          -closestScratch.tangent.x,
          -closestScratch.tangent.z,
        );
        const angleDiff =
          THREE.MathUtils.euclideanModulo(trackRotY - r.rotY + Math.PI, Math.PI * 2) -
          Math.PI;
        r.rotY += angleDiff * Math.min(1, (7 + 9 * outwardDot) * dt);

        const newFwdX = -Math.sin(r.rotY);
        const newFwdZ = -Math.cos(r.rotY);
        const vOut =
          (newFwdX * closestScratch.right.x + newFwdZ * closestScratch.right.z) *
          r.speed *
          sign;
        let slideVx = newFwdX * r.speed;
        let slideVz = newFwdZ * r.speed;
        if (vOut > 0) {
          slideVx -= closestScratch.right.x * sign * vOut;
          slideVz -= closestScratch.right.z * sign * vOut;
        }
        body.setLinvel(toVec3({x: slideVx, y: curVel.y, z: slideVz}), true);
      }
    }

    let dIdx = r.sampleIdx - r.prevSampleIdx;
    if (dIdx < -nSamples / 2) dIdx += nSamples;
    if (dIdx > nSamples / 2) dIdx -= nSamples;
    r.cumulativeSteps += dIdx;
    r.prevSampleIdx = r.sampleIdx;

    const computedLap = Math.min(
      totalLaps,
      Math.floor(Math.max(0, r.cumulativeSteps) / nSamples) + 1,
    );
    if (computedLap > r.lap) {
      r.lap = computedLap;
      r.brakeZonesCleared.clear();
      triggerCallout(`LAP ${r.lap} OF ${totalLaps}!`, 1.6);
      gameAudio.playLevelUpStinger();
    }

    if (isBrakingFast) {
      for (const bz of trackData.brakeZones) {
        if (r.brakeZonesCleared.has(bz.id)) continue;
        const inZone =
          bz.startIndex <= bz.endIndex
            ? r.sampleIdx >= bz.startIndex && r.sampleIdx <= bz.endIndex
            : r.sampleIdx >= bz.startIndex || r.sampleIdx <= bz.endIndex;
        if (inZone) {
          r.brakeZonesCleared.add(bz.id);
          r.boost = Math.min(100, r.boost + 38 * kartStats.brakeChargeMul);
          const bonus = getConfig('perfectBrakeBonus');
          triggerCallout(`PERFECT BRAKE! +${bonus}`, 1.5);
          gameAudio.playPowerupChime();
          setGameState((prev) => ({...prev, score: prev.score + bonus}));
          for (let p = 0; p < 10; p++) {
            spawnParticle(
              r.pos.x + (Math.random() - 0.5) * 1.5,
              0.5,
              r.pos.z + (Math.random() - 0.5) * 1.5,
              (Math.random() - 0.5) * 6,
              3 + Math.random() * 4,
              (Math.random() - 0.5) * 6,
              0.25,
              0.55,
              PARTICLE_COLOR_COIN,
            );
          }
        }
      }
    }

    const elapsed = state.clock.elapsedTime;
    for (let i = 0; i < trackData.pickups.length; i++) {
      const pk = trackData.pickups[i];
      if (r.pickupCooldowns[i] > 0) {
        r.pickupCooldowns[i] = Math.max(0, r.pickupCooldowns[i] - dt);
      }

      const pGrp = pickupGroupRefs.current[i];
      if (pGrp) {
        pGrp.visible = r.pickupCooldowns[i] <= 0;
        if (pk.type !== 'jam' && pGrp.visible) {
          pGrp.rotation.y = elapsed * 2.5 + i;
          pGrp.position.y = pk.y + Math.sin(elapsed * 3.5 + i) * 0.16;
        }
      }

      if (r.pickupCooldowns[i] > 0) continue;

      const dist = Math.hypot(r.pos.x - pk.x, r.pos.z - pk.z);
      if (dist < pk.radius + 0.9) {
        if (pk.type === 'coin') {
          r.pickupCooldowns[i] = 8.0;
          r.boost = Math.min(100, r.boost + 14);
          const pts = getConfig('coinScore');
          gameAudio.playCoinPickup();
          setGameState((prev) => ({...prev, score: prev.score + pts}));
          for (let k = 0; k < 7; k++) {
            spawnParticle(
              pk.x,
              0.8,
              pk.z,
              (Math.random() - 0.5) * 5,
              3 + Math.random() * 3,
              (Math.random() - 0.5) * 5,
              0.2,
              0.45,
              PARTICLE_COLOR_COIN,
            );
          }
        } else if (pk.type === 'espresso') {
          r.pickupCooldowns[i] = 6.0;
          r.boost = Math.min(100, r.boost + 35);
          r.autoBoostTimer = 1.4;
          triggerCallout('ESPRESSO BOOST!', 1.3);
          gameAudio.playPowerupChime();
          setGameState((prev) => ({...prev, score: prev.score + 100}));
        } else if (pk.type === 'jam') {
          r.pickupCooldowns[i] = 2.0;
          r.jamTimer = 0.85 * kartStats.jamResist;
          r.shakeTimer = 0.12;
          triggerCallout('STICKY JAM!', 1.0);
          gameAudio.playErrorBuzz();
          for (let k = 0; k < 8; k++) {
            spawnParticle(
              r.pos.x,
              0.3,
              r.pos.z,
              (Math.random() - 0.5) * 6,
              2 + Math.random() * 3,
              (Math.random() - 0.5) * 6,
              0.24,
              0.5,
              PARTICLE_COLOR_JAM,
            );
          }
        }
      }
    }

    for (let i = 0; i < r.aiRacers.length; i++) {
      const ai = r.aiRacers[i];
      if (ai.jamTimer > 0) ai.jamTimer = Math.max(0, ai.jamTimer - dt);

      const gapSteps = r.cumulativeSteps - ai.cumulativeSteps;
      const rubberBand = THREE.MathUtils.clamp(gapSteps * 0.08, -2.5, 3.2);
      const targetSpeed =
        (circuit.aiBaseSpeed * ai.speedMul + rubberBand) *
        (ai.jamTimer > 0 ? 0.65 : 1.0);
      ai.speed = THREE.MathUtils.lerp(ai.speed, targetSpeed, Math.min(1, 3.5 * dt));

      const stepAdvance = (ai.speed * dt * nSamples) / trackData.totalLength;
      ai.sampleFloat = (ai.sampleFloat + stepAdvance) % nSamples;
      const currAiIdx = Math.floor(ai.sampleFloat) % nSamples;
      const nextAiIdx = (currAiIdx + 1) % nSamples;
      const frac = ai.sampleFloat - Math.floor(ai.sampleFloat);

      const s0 = trackData.samples[currAiIdx];
      const s1 = trackData.samples[nextAiIdx];
      tempVec3.lerpVectors(s0.point, s1.point, frac);
      tempVec3B.lerpVectors(s0.right, s1.right, frac).normalize();

      ai.x = tempVec3.x + tempVec3B.x * ai.laneOffset;
      ai.z = tempVec3.z + tempVec3B.z * ai.laneOffset;

      const tx = THREE.MathUtils.lerp(s0.tangent.x, s1.tangent.x, frac);
      const tz = THREE.MathUtils.lerp(s0.tangent.z, s1.tangent.z, frac);
      const targetAiRotY = Math.atan2(-tx, -tz);
      const aiAngleDiff =
        THREE.MathUtils.euclideanModulo(targetAiRotY - ai.rotY + Math.PI, Math.PI * 2) -
        Math.PI;
      ai.rotY += aiAngleDiff * Math.min(1, 8 * dt);

      let aiDelta = currAiIdx - ai.prevSampleIdx;
      if (aiDelta < -nSamples / 2) aiDelta += nSamples;
      if (aiDelta > nSamples / 2) aiDelta -= nSamples;
      ai.cumulativeSteps += aiDelta;
      ai.prevSampleIdx = currAiIdx;

      const dx = r.pos.x - ai.x;
      const dz = r.pos.z - ai.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.001 && dist < 2.15) {
        const push = (2.15 - dist) * 0.6;
        const nx = dx / dist;
        const nz = dz / dist;
        body.setTranslation(
          {x: r.pos.x + nx * push, y: tPos.y, z: r.pos.z + nz * push},
          true,
        );
        r.pos.x += nx * push;
        r.pos.z += nz * push;
        if (r.bumpCooldown <= 0) {
          r.bumpCooldown = 0.35;
          r.shakeTimer = 0.14;
          r.speed *= 0.92;
          gameAudio.playMeleePunch();
        }
      }

      findClosestOnTrack(trackData.samples, ai.x, ai.z, currAiIdx, aiClosestScratch);

      const aiGrp = aiGroupRefs.current[i];
      if (aiGrp) {
        aiGrp.position.set(ai.x, 0, ai.z);
        aiGrp.rotation.y = ai.rotY;
      }
    }

    pGroup.rotation.y = r.rotY;
    const targetPitch = isBrakingFast ? 0.1 : isBoosting ? -0.06 : 0;
    const targetRoll = steer * Math.min(1, r.speed / 22) * (isBrakingFast ? 0.14 : 0.08);
    r.pitchVisual = THREE.MathUtils.lerp(r.pitchVisual, targetPitch, Math.min(1, 10 * dt));
    r.rollVisual = THREE.MathUtils.lerp(r.rollVisual, targetRoll, Math.min(1, 10 * dt));
    if (playerChassisTiltRef.current) {
      playerChassisTiltRef.current.rotation.x = r.pitchVisual;
      playerChassisTiltRef.current.rotation.z = r.rollVisual;
    }

    if (isBoosting) {
      spawnParticle(
        r.pos.x - fwdX * 1.9 + (Math.random() - 0.5) * 0.6,
        0.55,
        r.pos.z - fwdZ * 1.9 + (Math.random() - 0.5) * 0.6,
        -fwdX * 5 + (Math.random() - 0.5) * 2,
        1.2 + Math.random() * 1.5,
        -fwdZ * 5 + (Math.random() - 0.5) * 2,
        0.26,
        0.32,
        PARTICLE_COLOR_BOOST,
      );
    } else if (isBrakingFast) {
      spawnParticle(
        r.pos.x - fwdX * 1.2 + (Math.random() - 0.5) * 1.2,
        0.22,
        r.pos.z - fwdZ * 1.2 + (Math.random() - 0.5) * 1.2,
        (Math.random() - 0.5) * 2.5,
        1.5 + Math.random() * 1.5,
        (Math.random() - 0.5) * 2.5,
        0.28,
        0.4,
        PARTICLE_COLOR_SMOKE,
      );
    }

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
            s.vy -= 5 * dt;
            const scaleFactor = s.size * (s.life / s.maxLife);
            tempVec3.set(s.x, Math.max(0.05, s.y), s.z);
            tempVec3B.set(scaleFactor, scaleFactor, scaleFactor);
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

    const camDist = getConfig('cameraZ');
    const camHeight = getConfig('cameraY');
    const shakeX = r.shakeTimer > 0 ? (Math.random() - 0.5) * 0.45 : 0;
    const shakeY = r.shakeTimer > 0 ? (Math.random() - 0.5) * 0.35 : 0;

    camDesired.set(
      r.pos.x + Math.sin(r.rotY) * camDist + shakeX,
      r.pos.y + camHeight + shakeY,
      r.pos.z + Math.cos(r.rotY) * camDist,
    );
    camera.position.lerp(camDesired, Math.min(1, 8.5 * dt));

    camLookAt.set(
      r.pos.x + fwdX * 6,
      r.pos.y + 1.35,
      r.pos.z + fwdZ * 6,
    );
    camera.lookAt(camLookAt);

    if (camera instanceof THREE.PerspectiveCamera) {
      const targetFov = isBoosting ? getConfig('fov') + 13 : getConfig('fov');
      if (Math.abs(camera.fov - targetFov) > 0.1) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, 6 * dt));
        camera.updateProjectionMatrix();
      }
    }

    let position = 1;
    for (const ai of r.aiRacers) {
      if (ai.cumulativeSteps > r.cumulativeSteps) position++;
    }

    if (r.cumulativeSteps >= totalLaps * nSamples && !r.finished) {
      r.finished = true;
      const placeBonus = Math.max(100, (9 - position) * 160);
      const timeBonus = Math.round(r.timer * 10);
      const totalEarned = placeBonus + timeBonus;

      if (position <= 5) {
        const isFinalLevel = (gameStateRef.current.level || 1) >= TOTAL_LEVELS;
        setGameState((prev) => ({
          ...prev,
          score: prev.score + totalEarned,
          lastPlacement: position,
          status: isFinalLevel ? 'VICTORY' : 'LEVEL_COMPLETE',
        }));
      } else {
        setGameState((prev) => ({
          ...prev,
          score: prev.score + totalEarned,
          lastPlacement: position,
          status: 'GAME_OVER',
          endReason: `Finished ${position}th — finish Top 5 to qualify!`,
        }));
      }
      return;
    }

    r.hudTimer += dt;
    if (r.hudTimer >= 0.08) {
      r.hudTimer = 0;
      onHudUpdate({
        lap: r.lap,
        totalLaps,
        position,
        totalRacers: r.aiRacers.length + 1,
        speedKmh: Math.round(Math.abs(r.speed) * 4.2),
        boost: Math.round(r.boost),
        timer: Math.ceil(r.timer),
        isBrakingFast,
        isBoosting,
        callout: r.callout,
        progressPct: Math.min(
          100,
          Math.round((Math.max(0, r.cumulativeSteps) / (totalLaps * nSamples)) * 100),
        ),
      });
    }
  });

  return (
    <group>
      <CameraSetup
        bgColor={circuit.skyColor}
        horizonColor={circuit.horizonColor}
      />
      <HazeWall radius={400} height={85} color={circuit.horizonColor} />

      {/* Solid Flat Physics Ground & Outer Arena Boundary Walls */}
      <RigidBody type="fixed" friction={0}>
        <CuboidCollider args={[400, 1, 400]} position={[0, -1, 0]} />
        <CuboidCollider args={[400, 12, 2]} position={[0, 6, -340]} />
        <CuboidCollider args={[400, 12, 2]} position={[0, 6, 340]} />
        <CuboidCollider args={[2, 12, 400]} position={[-340, 6, 0]} />
        <CuboidCollider args={[2, 12, 400]} position={[340, 6, 0]} />
      </RigidBody>

      {/* Grounded Rolling Breakfast Kingdom Terrain */}
      <mesh
        geometry={trackData.terrainGeometry}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow>
        <meshStandardMaterial
          map={trackData.tableTexture}
          roughness={0.9}
          metalness={0}
        />
      </mesh>

      {/* Syrup / Jam / Espresso Ponds */}
      {trackData.ponds.map((pond) => (
        <BreakfastPond
          key={`pond-${pond.id}`}
          position={[pond.x, 0, pond.z]}
          radiusX={pond.radiusX}
          radiusZ={pond.radiusZ}
          rotY={pond.rotY}
          liquidColor={circuit.liquidColor}
        />
      ))}

      {/* Visual Racetrack Surface, Smooth Curbs & Striped Racing Guardrails */}
      <mesh geometry={trackData.roadGeometry} receiveShadow>
        <meshStandardMaterial
          map={trackData.roadTexture}
          roughness={0.78}
          metalness={0.05}
        />
      </mesh>
      <mesh geometry={trackData.curbGeometry} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.65} />
      </mesh>
      <mesh geometry={trackData.railGeometry} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.5} />
      </mesh>

      {/* Glowing Amber Brake Zones ahead of turns */}
      {trackData.brakeZoneGeometries.map((geom, idx) => (
        <mesh key={`bz-${idx}`} geometry={geom}>
          <meshStandardMaterial
            map={brakeZoneTex}
            transparent
            emissive="#f59e0b"
            emissiveIntensity={0.85}
            roughness={0.4}
          />
        </mesh>
      ))}

      {/* Checkered Start/Finish Gate */}
      <CheckeredStartArch
        position={archPos}
        rotY={archRotY}
        width={circuit.trackWidth}
      />

      {/* Pickups & Jam Hazards */}
      {trackData.pickups.map((pk, idx) => (
        <group
          key={pk.id}
          ref={(el) => {
            pickupGroupRefs.current[idx] = el;
          }}
          position={[pk.x, pk.y, pk.z]}>
          {pk.type === 'coin' && (
            <mesh castShadow rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.62, 0.62, 0.22, 16]} />
              <meshStandardMaterial
                color="#fde047"
                emissive="#f59e0b"
                emissiveIntensity={0.45}
                roughness={0.25}
                metalness={0.35}
              />
            </mesh>
          )}
          {pk.type === 'espresso' && (
            <group>
              <mesh castShadow>
                <cylinderGeometry args={[0.65, 0.5, 0.9, 14]} />
                <meshStandardMaterial
                  color="#06b6d4"
                  emissive="#22d3ee"
                  emissiveIntensity={1.2}
                  roughness={0.2}
                />
              </mesh>
              <mesh position={[0, -0.45, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.7, 1.05, 18]} />
                <meshBasicMaterial color="#67e8f9" side={THREE.DoubleSide} />
              </mesh>
            </group>
          )}
          {pk.type === 'jam' && (
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[3.6, 3.6]} />
              <meshStandardMaterial
                map={jamTex}
                transparent
                roughness={0.15}
                metalness={0.1}
              />
            </mesh>
          )}
        </group>
      ))}

      {/* Global Breakfast World Landmarks, Grandstands, Cereal Trees & Arches */}
      {trackData.props.map((prop) => (
        <KitchenProp
          key={prop.id}
          kind={prop.kind}
          position={[prop.x, prop.y, prop.z]}
          rotY={prop.rotY}
          scale={prop.scale}
          trackWidth={circuit.trackWidth}
          colorVariant={prop.colorVariant}
        />
      ))}

      {/* Player Physics Rig */}
      <RigidBody
        ref={bodyRef}
        colliders={false}
        mass={1}
        type="dynamic"
        position={playerSpawnPos}
        lockRotations>
        <BallCollider args={[0.9]} position={[0, 0.9, 0]} friction={0} restitution={0.2} />
        <group ref={playerVisualGroupRef} rotation={[0, spawnRotY, 0]}>
          <group ref={playerChassisTiltRef}>
            <BreakfastCarMesh
              variant={kartLoadout.body}
              driverVariant={kartLoadout.driver}
              wheelVariant={kartLoadout.wheels}
              spoilerVariant={kartLoadout.spoiler}
              isBoosting={playerVisualFlags.isBoosting}
              isBraking={playerVisualFlags.isBraking}
            />
          </group>
          <pointLight
            color="#fef3c7"
            intensity={12}
            distance={12}
            decay={1.2}
            position={[0, 2.2, -1]}
            castShadow={false}
          />
        </group>
      </RigidBody>

      {/* 7 Cultural Breakfast AI Rivals */}
      {raceRef.current.aiRacers.map((ai, i) => (
        <group
          key={ai.id}
          ref={(el) => {
            aiGroupRefs.current[i] = el;
          }}>
          <BreakfastCarMesh
            variant={ai.variant}
            driverVariant={ai.variant}
            wheelVariant={ai.wheelVariant}
            spoilerVariant={ai.spoilerVariant}
          />
        </group>
      ))}

      {/* Pooled Instanced Particle System */}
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
  kartLoadout,
  gameState,
  setGameState,
  exitChat,
  gameStateRef,
  externalInputRef,
  isPausedOverlay,
  onHudUpdate,
}: {
  runKey: number;
  kartLoadout: KartLoadout;
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  exitChat: (payload: Record<string, unknown>) => Promise<void>;
  gameStateRef: React.MutableRefObject<GameState>;
  externalInputRef?: React.MutableRefObject<InputSnapshot>;
  isPausedOverlay: boolean;
  onHudUpdate: (hud: HudTelemetry) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useInput(containerRef, {enabled: true, externalInputRef});
  const [webGlAvailable, setWebGlAvailable] = useState(hasWebGLApi);
  const [canvasAttempt, setCanvasAttempt] = useState(0);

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
            powerPreference: 'default',
          }),
        () =>
          new THREE.WebGLRenderer({
            ...baseProps,
            antialias: false,
            powerPreference: 'low-power',
            failIfMajorPerformanceCaveat: false,
          }),
        () => {
          const ctx = canvas?.getContext('webgl2', {
            antialias: false,
            alpha: true,
            depth: true,
            stencil: false,
            failIfMajorPerformanceCaveat: false,
            powerPreference: 'low-power',
          });
          return new THREE.WebGLRenderer({
            canvas,
            context: (ctx ?? undefined) as WebGL2RenderingContext | undefined,
            antialias: false,
            precision: 'mediump',
          });
        },
      ];

      for (const tryCreate of attempts) {
        try {
          const renderer = tryCreate();
          renderer.toneMapping = THREE.ACESFilmicToneMapping;
          renderer.toneMappingExposure = 1.1;
          renderer.domElement?.addEventListener(
            'webglcontextlost',
            (e) => {
              e.preventDefault();
            },
            false,
          );
          return renderer;
        } catch (err) {
          console.warn('[Game] WebGLRenderer attempt failed, trying fallback:', err);
        }
      }

      setWebGlAvailable(false);
      return new Promise<never>(() => {});
    },
    [],
  );

  const handleRetryWebGL = useCallback(() => {
    setWebGlAvailable(hasWebGLApi());
    setCanvasAttempt((prev) => prev + 1);
  }, []);

  const softwareFallback = (
    <SoftwareBreakfastFallback
      runKey={runKey}
      kartLoadout={kartLoadout}
      gameState={gameState}
      setGameState={setGameState}
      gameStateRef={gameStateRef}
      inputRef={inputRef}
      isPausedOverlay={isPausedOverlay}
      onHudUpdate={onHudUpdate}
      onRetryWebGL={handleRetryWebGL}
    />
  );

  return (
    <div ref={containerRef} className="w-full h-full canvas-wrapper">
      {webGlAvailable ? (
        <CanvasErrorBoundary key={canvasAttempt} fallback={softwareFallback}>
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
              <SunLight />
              <hemisphereLight
                color={getConfig('hemiSkyColor')}
                groundColor={getConfig('hemiGroundColor')}
                intensity={getConfig('hemiIntensity')}
              />

              <Physics
                key={runKey}
                gravity={[0, getConfig('gravity'), 0]}
                timeStep="vary"
                paused={isPausedOverlay || gameState.status !== 'PLAYING'}>
                <RacingScene
                  key={runKey}
                  kartLoadout={kartLoadout}
                  gameState={gameState}
                  setGameState={setGameState}
                  inputRef={inputRef}
                  exitChat={exitChat}
                  gameStateRef={gameStateRef}
                  isPausedOverlay={isPausedOverlay}
                  onHudUpdate={onHudUpdate}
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
