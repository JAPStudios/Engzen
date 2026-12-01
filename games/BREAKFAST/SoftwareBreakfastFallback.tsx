import React, {useEffect, useRef} from 'react';
import * as THREE from 'three';
import {
  type BreakfastRacerVariant,
  CIRCUITS,
  computeKartStats,
  getConfig,
  type KartLoadout,
  RACERS,
  SPOILERS,
  TOTAL_LEVELS,
  WHEELS,
} from './constants';
import type {HudTelemetry} from './Game';
import type {InputSnapshot} from './input';
import {
  buildTrackData,
  type ClosestTrackInfo,
  findClosestOnTrack,
} from './track';
import {type GameState, gameAudio} from './utils';

interface SoftwareFallbackProps {
  runKey: number;
  kartLoadout: KartLoadout;
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  gameStateRef: React.MutableRefObject<GameState>;
  inputRef: React.MutableRefObject<InputSnapshot>;
  isPausedOverlay: boolean;
  onHudUpdate: (hud: HudTelemetry) => void;
  onRetryWebGL?: () => void;
}

interface AiState {
  id: number;
  name: string;
  variant: BreakfastRacerVariant;
  color: string;
  trim: string;
  helmet: string;
  wheelTire: string;
  spoilerColor: string;
  sampleFloat: number;
  prevSampleIdx: number;
  cumulativeSteps: number;
  laneOffset: number;
  speedMul: number;
  speed: number;
  x: number;
  z: number;
  rotY: number;
}

interface SoftParticle {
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
  color: string;
}

const camPos = new THREE.Vector3();
const camTarget = new THREE.Vector3();
const camFwd = new THREE.Vector3();
const camRight = new THREE.Vector3();
const camUp = new THREE.Vector3();
const worldUp = new THREE.Vector3(0, 1, 0);
const tmpDelta = new THREE.Vector3();
const tmpPtA = new THREE.Vector3();
const tmpPtB = new THREE.Vector3();

const closestScratch: ClosestTrackInfo = {
  sampleIndex: 0,
  t: 0,
  distance: 0,
  signedOffset: 0,
  point: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  right: new THREE.Vector3(),
};

interface ProjectedPoint {
  x: number;
  y: number;
  z: number;
  scale: number;
}

function projectPoint(
  wx: number,
  wy: number,
  wz: number,
  focalPx: number,
  halfW: number,
  halfH: number,
  out: ProjectedPoint,
): boolean {
  tmpDelta.set(wx - camPos.x, wy - camPos.y, wz - camPos.z);
  const cz = tmpDelta.dot(camFwd);
  if (cz <= 0.65) return false;
  const cx = tmpDelta.dot(camRight);
  const cy = tmpDelta.dot(camUp);
  const scale = focalPx / cz;
  out.x = halfW + cx * scale;
  out.y = halfH - cy * scale;
  out.z = cz;
  out.scale = scale;
  return Number.isFinite(out.x) && Number.isFinite(out.y);
}

const pOut0: ProjectedPoint = {x: 0, y: 0, z: 0, scale: 1};
const pOut1: ProjectedPoint = {x: 0, y: 0, z: 0, scale: 1};
const pOut2: ProjectedPoint = {x: 0, y: 0, z: 0, scale: 1};
const pOut3: ProjectedPoint = {x: 0, y: 0, z: 0, scale: 1};

const boxPts: ProjectedPoint[] = Array.from({length: 8}, () => ({
  x: 0,
  y: 0,
  z: 0,
  scale: 1,
}));

function projectQuad(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
  dx: number,
  dy: number,
  dz: number,
  focalPx: number,
  halfW: number,
  halfH: number,
): boolean {
  return (
    projectPoint(ax, ay, az, focalPx, halfW, halfH, pOut0) &&
    projectPoint(bx, by, bz, focalPx, halfW, halfH, pOut1) &&
    projectPoint(cx, cy, cz, focalPx, halfW, halfH, pOut2) &&
    projectPoint(dx, dy, dz, focalPx, halfW, halfH, pOut3)
  );
}

function drawProjectedQuad(
  ctx: CanvasRenderingContext2D,
  a: ProjectedPoint,
  b: ProjectedPoint,
  c: ProjectedPoint,
  d: ProjectedPoint,
  fillStyle: string,
) {
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(c.x, c.y);
  ctx.lineTo(d.x, d.y);
  ctx.closePath();
  ctx.fill();
}

/** Draw a true perspective-projected 3D axis-oriented box with front/side/top shading */
function drawBox3D(
  ctx: CanvasRenderingContext2D,
  wx: number,
  wyBase: number,
  wz: number,
  width: number,
  height: number,
  depth: number,
  rotY: number,
  frontColor: string,
  sideColor: string,
  topColor: string,
  focalPx: number,
  halfW: number,
  halfH: number,
): boolean {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const hw = width * 0.5;
  const hd = depth * 0.5;

  const corners: readonly [number, number, number][] = [
    [-hw, 0, -hd],
    [hw, 0, -hd],
    [hw, 0, hd],
    [-hw, 0, hd],
    [-hw, height, -hd],
    [hw, height, -hd],
    [hw, height, hd],
    [-hw, height, hd],
  ];

  for (let i = 0; i < 8; i++) {
    const [lx, ly, lz] = corners[i];
    const rx = lx * cos + lz * sin;
    const rz = -lx * sin + lz * cos;
    if (
      !projectPoint(
        wx + rx,
        wyBase + ly,
        wz + rz,
        focalPx,
        halfW,
        halfH,
        boxPts[i],
      )
    ) {
      return false;
    }
  }

  // Draw visible vertical faces via 2D screen winding (back-face culled)
  const faces: readonly [number, number, number, number, string][] = [
    [0, 1, 5, 4, frontColor], // -Z face
    [2, 3, 7, 6, frontColor], // +Z face
    [1, 2, 6, 5, sideColor], // +X face
    [3, 0, 4, 7, sideColor], // -X face
  ];

  for (const [i0, i1, i2, i3, col] of faces) {
    const a = boxPts[i0];
    const b = boxPts[i1];
    const c = boxPts[i2];
    const d = boxPts[i3];
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    if (cross < 0) {
      drawProjectedQuad(ctx, a, b, c, d, col);
    }
  }

  // Top face if visible from above
  const ta = boxPts[4];
  const tb = boxPts[5];
  const tc = boxPts[6];
  const td = boxPts[7];
  const topCross = (tb.x - ta.x) * (tc.y - ta.y) - (tb.y - ta.y) * (tc.x - ta.x);
  if (topCross < 0) {
    drawProjectedQuad(ctx, ta, tb, tc, td, topColor);
  }
  return true;
}

const TREE_COLORS = ['#f43f5e', '#f59e0b', '#10b981', '#38bdf8'];
const SHOP_WALLS = ['#fffbeb', '#ffe4e6', '#fef3c7', '#e0f2fe'];
const SHOP_AWNINGS = ['#ef4444', '#f59e0b', '#0d9488', '#e11d48'];

export const SoftwareBreakfastFallback = React.memo(
  function SoftwareBreakfastFallback({
    runKey,
    kartLoadout,
    gameState,
    setGameState,
    gameStateRef,
    inputRef,
    isPausedOverlay,
    onHudUpdate,
    onRetryWebGL,
  }: SoftwareFallbackProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const isPausedRef = useRef(isPausedOverlay);
    isPausedRef.current = isPausedOverlay;

    const levelIndex = Math.max(
      0,
      Math.min(CIRCUITS.length - 1, (gameState.level || 1) - 1),
    );

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const circuit = CIRCUITS[levelIndex];
      const trackData = buildTrackData(circuit);
      const samples = trackData.samples;
      const nSamples = samples.length;
      const halfRoadW = circuit.trackWidth * 0.5;

      const spawnSample = samples[2];
      const spawnRotY = Math.atan2(
        -spawnSample.tangent.x,
        -spawnSample.tangent.z,
      );
      const playerSpawnX = spawnSample.point.x - spawnSample.right.x * 2.5;
      const playerSpawnZ = spawnSample.point.z - spawnSample.right.z * 2.5;

      const kartStats = computeKartStats(kartLoadout);
      const driverProfile =
        RACERS.find((r) => r.id === kartLoadout.driver) ?? RACERS[0];
      const bodyProfile =
        RACERS.find((r) => r.id === kartLoadout.body) ?? RACERS[0];
      const wheelProfile =
        WHEELS.find((w) => w.id === kartLoadout.wheels) ?? WHEELS[0];
      const spoilerProfile =
        SPOILERS.find((s) => s.id === kartLoadout.spoiler) ?? SPOILERS[0];
      const rivals = RACERS.filter((r) => r.id !== driverProfile.id);
      const laneOffsets = [2.7, -2.7, 2.5, -2.5, 2.2, -2.2, 0];
      const speedMuls = [0.92, 0.95, 0.98, 1.0, 1.02, 1.04, 1.06];

      const state = {
        x: playerSpawnX,
        z: playerSpawnZ,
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
        finished: false,
        callout: null as string | null,
        calloutTimer: 0,
        hudTimer: 0,
        brakeZonesCleared: new Set<number>(),
        pickupCooldowns: new Array<number>(trackData.pickups.length).fill(0),
        aiRacers: rivals.map((r, i) => ({
          id: i,
          name: r.driver,
          variant: r.id,
          color: r.primaryColor,
          trim: r.accentColor,
          helmet: r.helmetColor,
          wheelTire: WHEELS[i % WHEELS.length].tireColor,
          spoilerColor: SPOILERS[i % SPOILERS.length].colorA,
          sampleFloat: 4 + i * 2.4,
          prevSampleIdx: Math.floor(4 + i * 2.4),
          cumulativeSteps: Math.floor(4 + i * 2.4),
          laneOffset: laneOffsets[i % laneOffsets.length],
          speedMul: speedMuls[i % speedMuls.length],
          speed: 0,
          x: 0,
          z: 0,
          rotY: spawnRotY,
        })) as AiState[],
      };

      state.aiRacers.forEach((ai) => {
        const s = samples[Math.floor(ai.sampleFloat) % nSamples];
        ai.x = s.point.x + s.right.x * ai.laneOffset;
        ai.z = s.point.z + s.right.z * ai.laneOffset;
        ai.rotY = Math.atan2(-s.tangent.x, -s.tangent.z);
      });

      const particles: SoftParticle[] = Array.from({length: 60}, () => ({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.4,
        size: 0.25,
        color: '#fbbf24',
      }));
      let pCursor = 0;

      const spawnParticle = (
        x: number,
        y: number,
        z: number,
        vx: number,
        vy: number,
        vz: number,
        size: number,
        maxLife: number,
        color: string,
      ) => {
        const slot = particles[pCursor % particles.length];
        pCursor++;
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
        slot.color = color;
      };

      const triggerCallout = (text: string, dur = 1.4) => {
        state.callout = text;
        state.calloutTimer = dur;
      };

      let viewW = 1280;
      let viewH = 720;
      const resize = () => {
        const parent = canvas.parentElement;
        const w = parent ? parent.clientWidth : window.innerWidth;
        const h = parent ? parent.clientHeight : window.innerHeight;
        const dpr = Math.min(1.5, window.devicePixelRatio || 1);
        viewW = Math.max(320, w);
        viewH = Math.max(240, h);
        canvas.width = Math.floor(viewW * dpr);
        canvas.height = Math.floor(viewH * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      resize();
      const observer = new ResizeObserver(resize);
      if (canvas.parentElement) observer.observe(canvas.parentElement);

      let camInitialized = false;
      let lastTime = performance.now();
      let rafId = 0;

      const drawCar3D = (
        wx: number,
        wz: number,
        rotY: number,
        bodyColor: string,
        spoilerColor: string,
        helmetColor: string,
        crestColor: string,
        wheelTireColor: string,
        isBoosting: boolean,
        isBraking: boolean,
        focalPx: number,
        halfW: number,
        halfH: number,
      ) => {
        if (!projectPoint(wx, 0.75, wz, focalPx, halfW, halfH, pOut0)) return;
        const scale = pOut0.scale;
        const carW = Math.max(6, 1.8 * scale);
        const carH = Math.max(4, 0.9 * scale);
        const sx = pOut0.x;
        const sy = pOut0.y;

        ctx.fillStyle = 'rgba(20, 10, 0, 0.35)';
        ctx.beginPath();
        ctx.ellipse(
          sx,
          sy + carH * 0.55,
          Math.max(1, carW * 0.65),
          Math.max(1, carH * 0.32),
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();

        ctx.fillStyle = wheelTireColor;
        const wheelW = Math.max(2, carW * 0.22);
        const wheelH = Math.max(2, carH * 0.55);
        ctx.fillRect(sx - carW * 0.56, sy + carH * 0.1, wheelW, wheelH);
        ctx.fillRect(
          sx + carW * 0.56 - wheelW,
          sy + carH * 0.1,
          wheelW,
          wheelH,
        );

        ctx.fillStyle = bodyColor;
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = Math.max(1, scale * 0.05);
        ctx.beginPath();
        ctx.roundRect(
          sx - carW * 0.5,
          sy - carH * 0.35,
          carW,
          carH * 0.85,
          Math.max(2, carH * 0.22),
        );
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = spoilerColor;
        ctx.fillRect(
          sx - carW * 0.44,
          sy - carH * 0.5,
          carW * 0.88,
          Math.max(2, carH * 0.22),
        );

        ctx.fillStyle = helmetColor;
        ctx.beginPath();
        ctx.arc(
          sx,
          sy - carH * 0.55,
          Math.max(2, carW * 0.18),
          0,
          Math.PI * 2,
        );
        ctx.fill();

        ctx.fillStyle = crestColor;
        ctx.beginPath();
        ctx.arc(
          sx,
          sy - carH * 0.68,
          Math.max(1, carW * 0.09),
          0,
          Math.PI * 2,
        );
        ctx.fill();

        ctx.fillStyle = isBraking ? '#ff1e1e' : '#7f1d1d';
        const lightR = Math.max(1.5, carW * 0.09);
        ctx.beginPath();
        ctx.arc(sx - carW * 0.32, sy + carH * 0.05, lightR, 0, Math.PI * 2);
        ctx.arc(sx + carW * 0.32, sy + carH * 0.05, lightR, 0, Math.PI * 2);
        ctx.fill();

        if (isBoosting) {
          ctx.fillStyle = '#fef08a';
          const flameR = Math.max(2, carW * 0.16);
          ctx.beginPath();
          ctx.arc(sx - carW * 0.22, sy + carH * 0.3, flameR, 0, Math.PI * 2);
          ctx.arc(sx + carW * 0.22, sy + carH * 0.3, flameR, 0, Math.PI * 2);
          ctx.fill();
        }
        void rotY;
      };

      const renderScene = (
        elapsedSec: number,
        isBoosting: boolean,
        isBraking: boolean,
        fovDeg: number,
      ) => {
        const w = viewW;
        const h = viewH;
        const halfW = w * 0.5;
        const halfH = h * 0.5;
        const fovRad = THREE.MathUtils.degToRad(fovDeg);
        const focalPx = halfH / Math.tan(fovRad * 0.5);

        camFwd.subVectors(camTarget, camPos).normalize();
        camRight.crossVectors(camFwd, worldUp).normalize();
        camUp.crossVectors(camRight, camFwd).normalize();

        // EXACT perspective vanishing horizon line on screen so ground meets distant road cleanly!
        const horizLen = Math.hypot(camFwd.x, camFwd.z) || 1;
        const hDirX = camFwd.x / horizLen;
        const hDirZ = camFwd.z / horizLen;
        const czInf = hDirX * camFwd.x + hDirZ * camFwd.z;
        const cyInf = hDirX * camUp.x + hDirZ * camUp.z;
        const horizonY = Math.max(
          20,
          Math.min(h - 40, halfH - (cyInf / Math.max(0.15, czInf)) * focalPx),
        );

        // 1. Morning Sky + Whipped-Cream Clouds
        const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
        skyGrad.addColorStop(0, '#38bdf8');
        skyGrad.addColorStop(0.65, circuit.skyColor);
        skyGrad.addColorStop(1, circuit.horizonColor);
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, w, horizonY + 4);

        const camYaw = Math.atan2(camFwd.x, camFwd.z);
        ctx.fillStyle = 'rgba(255, 253, 245, 0.85)';
        for (let c = 0; c < 6; c++) {
          const cx =
            ((((c * 0.24 - camYaw * 0.22 + elapsedSec * 0.004) % 1.2) + 1.2) %
              1.2 -
              0.1) *
            w;
          const cy = Math.max(18, horizonY * (0.24 + (c % 3) * 0.17));
          ctx.beginPath();
          ctx.arc(cx, cy, 22, 0, Math.PI * 2);
          ctx.arc(cx + 20, cy - 8, 26, 0, Math.PI * 2);
          ctx.arc(cx + 42, cy, 20, 0, Math.PI * 2);
          ctx.fill();
        }

        // 2. Grounded Far Breakfast Mountain Ridges resting directly on horizonY
        ctx.fillStyle = circuit.ridgeColor;
        ctx.beginPath();
        ctx.moveTo(0, horizonY + 2);
        for (let sx = 0; sx <= w + 18; sx += 18) {
          const ang = camYaw + (sx / w - 0.5) * 1.45;
          const peak =
            26 +
            Math.sin(ang * 3.5 + circuit.id) * 16 +
            Math.cos(ang * 7.2) * 9;
          ctx.lineTo(sx, horizonY - peak);
        }
        ctx.lineTo(w, horizonY + 2);
        ctx.closePath();
        ctx.fill();

        // Frosted cream caps on far peaks
        ctx.fillStyle = 'rgba(255, 251, 235, 0.55)';
        ctx.beginPath();
        ctx.moveTo(0, horizonY - 14);
        for (let sx = 0; sx <= w + 18; sx += 18) {
          const ang = camYaw + (sx / w - 0.5) * 1.45;
          const peak =
            26 +
            Math.sin(ang * 3.5 + circuit.id) * 16 +
            Math.cos(ang * 7.2) * 9;
          ctx.lineTo(sx, horizonY - Math.max(14, peak));
        }
        ctx.lineTo(w, horizonY - 14);
        ctx.closePath();
        ctx.fill();

        // 3. Midground Rolling Foothills resting on horizonY
        ctx.fillStyle = circuit.hillColor;
        ctx.beginPath();
        ctx.moveTo(0, horizonY + 3);
        for (let sx = 0; sx <= w + 16; sx += 16) {
          const ang = camYaw + (sx / w - 0.5) * 1.45;
          const hillH =
            12 +
            Math.sin(ang * 5.5 + circuit.id * 2) * 8 +
            Math.cos(ang * 10) * 4;
          ctx.lineTo(sx, horizonY - hillH);
        }
        ctx.lineTo(w, horizonY + 3);
        ctx.closePath();
        ctx.fill();

        // 4. Continuous Ground Plane from horizonY all the way to bottom of screen
        const groundGrad = ctx.createLinearGradient(0, horizonY, 0, h);
        groundGrad.addColorStop(0, circuit.tableColor);
        groundGrad.addColorStop(1, circuit.checkColor);
        ctx.fillStyle = groundGrad;
        ctx.fillRect(0, horizonY, w, h - horizonY);

        // Perspective terrain pattern lines (waffle grid / meadow stripes)
        ctx.strokeStyle = 'rgba(120, 53, 15, 0.14)';
        ctx.lineWidth = 1.2;
        const baseStep = 18;
        const snapX = Math.floor(camPos.x / baseStep) * baseStep;
        const snapZ = Math.floor(camPos.z / baseStep) * baseStep;
        for (let gx = -9; gx <= 9; gx++) {
          const wx = snapX + gx * baseStep;
          if (
            projectPoint(wx, 0, snapZ - 160, focalPx, halfW, halfH, pOut0) &&
            projectPoint(wx, 0, snapZ + 160, focalPx, halfW, halfH, pOut1)
          ) {
            ctx.beginPath();
            ctx.moveTo(pOut0.x, Math.max(horizonY, pOut0.y));
            ctx.lineTo(pOut1.x, Math.max(horizonY, pOut1.y));
            ctx.stroke();
          }
        }
        for (let gz = -9; gz <= 9; gz++) {
          const wz = snapZ + gz * baseStep;
          if (
            projectPoint(snapX - 160, 0, wz, focalPx, halfW, halfH, pOut0) &&
            projectPoint(snapX + 160, 0, wz, focalPx, halfW, halfH, pOut1)
          ) {
            ctx.beginPath();
            ctx.moveTo(pOut0.x, Math.max(horizonY, pOut0.y));
            ctx.lineTo(pOut1.x, Math.max(horizonY, pOut1.y));
            ctx.stroke();
          }
        }

        // 5. Syrup / Berry-Jam / Espresso Lakes
        for (const pond of trackData.ponds) {
          if (
            !projectPoint(pond.x, 0.1, pond.z, focalPx, halfW, halfH, pOut0)
          )
            continue;
          const rx = Math.max(8, pond.radiusX * pOut0.scale);
          const rz = Math.max(4, pond.radiusZ * pOut0.scale * 0.42);
          ctx.fillStyle = '#fef3c7';
          ctx.beginPath();
          ctx.ellipse(pOut0.x, pOut0.y, rx + 5, rz + 3, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = circuit.liquidColor;
          ctx.beginPath();
          ctx.ellipse(pOut0.x, pOut0.y, rx, rz, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // 6. Track Road, Curbs, and Continuous Racing Guardrail Walls (far-to-near)
        const segOrder: Array<{idx: number; distSq: number}> = [];
        for (let i = 0; i < nSamples; i += 2) {
          const s = samples[i];
          const dx = s.point.x - camPos.x;
          const dz = s.point.z - camPos.z;
          const distSq = dx * dx + dz * dz;
          if (distSq < 210 * 210) {
            segOrder.push({idx: i, distSq});
          }
        }
        segOrder.sort((a, b) => b.distSq - a.distSq);

        for (const item of segOrder) {
          const i0 = item.idx;
          const i1 = (i0 + 2) % nSamples;
          const s0 = samples[i0];
          const s1 = samples[i1];

          const l0x = s0.point.x - s0.right.x * halfRoadW;
          const l0z = s0.point.z - s0.right.z * halfRoadW;
          const r0x = s0.point.x + s0.right.x * halfRoadW;
          const r0z = s0.point.z + s0.right.z * halfRoadW;
          const l1x = s1.point.x - s1.right.x * halfRoadW;
          const l1z = s1.point.z - s1.right.z * halfRoadW;
          const r1x = s1.point.x + s1.right.x * halfRoadW;
          const r1z = s1.point.z + s1.right.z * halfRoadW;

          const curbW = 1.3;
          const cl0x = s0.point.x - s0.right.x * (halfRoadW + curbW);
          const cl0z = s0.point.z - s0.right.z * (halfRoadW + curbW);
          const cr0x = s0.point.x + s0.right.x * (halfRoadW + curbW);
          const cr0z = s0.point.z + s0.right.z * (halfRoadW + curbW);
          const cl1x = s1.point.x - s1.right.x * (halfRoadW + curbW);
          const cl1z = s1.point.z - s1.right.z * (halfRoadW + curbW);
          const cr1x = s1.point.x + s1.right.x * (halfRoadW + curbW);
          const cr1z = s1.point.z + s1.right.z * (halfRoadW + curbW);

          const curbColor =
            Math.floor(i0 / 4) % 2 === 0
              ? circuit.curbColorA
              : circuit.curbColorB;
          const railColor =
            Math.floor(i0 / 5) % 2 === 0
              ? circuit.railColorA
              : circuit.railColorB;

          // Left & Right Curbs
          if (
            projectQuad(
              cl0x, 0.08, cl0z,
              l0x, 0.08, l0z,
              l1x, 0.08, l1z,
              cl1x, 0.08, cl1z,
              focalPx, halfW, halfH,
            )
          ) {
            drawProjectedQuad(ctx, pOut0, pOut1, pOut2, pOut3, curbColor);
          }
          if (
            projectQuad(
              r0x, 0.08, r0z,
              cr0x, 0.08, cr0z,
              cr1x, 0.08, cr1z,
              r1x, 0.08, r1z,
              focalPx, halfW, halfH,
            )
          ) {
            drawProjectedQuad(ctx, pOut0, pOut1, pOut2, pOut3, curbColor);
          }

          // Road Surface
          if (
            projectQuad(
              l0x, 0.02, l0z,
              r0x, 0.02, r0z,
              r1x, 0.02, r1z,
              l1x, 0.02, l1z,
              focalPx, halfW, halfH,
            )
          ) {
            drawProjectedQuad(ctx, pOut0, pOut1, pOut2, pOut3, circuit.roadColor);
            if (Math.floor(i0 / 2) % 2 === 0) {
              const cx0 = (pOut0.x + pOut1.x) * 0.5;
              const cy0 = (pOut0.y + pOut1.y) * 0.5;
              const cx1 = (pOut2.x + pOut3.x) * 0.5;
              const cy1 = (pOut2.y + pOut3.y) * 0.5;
              ctx.strokeStyle = '#fbbf24';
              ctx.lineWidth = Math.max(1.5, pOut0.scale * 0.22);
              ctx.beginPath();
              ctx.moveTo(cx0, cy0);
              ctx.lineTo(cx1, cy1);
              ctx.stroke();
            }
          }

          // Brake Zone Chevron Overlay
          let inBrakeZone = false;
          for (const bz of trackData.brakeZones) {
            if (
              bz.startIndex <= bz.endIndex
                ? i0 >= bz.startIndex && i0 <= bz.endIndex
                : i0 >= bz.startIndex || i0 <= bz.endIndex
            ) {
              inBrakeZone = true;
              break;
            }
          }
          if (inBrakeZone) {
            if (
              projectQuad(
                l0x, 0.05, l0z,
                r0x, 0.05, r0z,
                r1x, 0.05, r1z,
                l1x, 0.05, l1z,
                focalPx, halfW, halfH,
              )
            ) {
              drawProjectedQuad(
                ctx,
                pOut0,
                pOut1,
                pOut2,
                pOut3,
                'rgba(250, 204, 21, 0.45)',
              );
            }
          }

          // Continuous Striped Racing Guardrail Walls outside curbs
          const railDist = halfRoadW + 1.5;
          const rl0x = s0.point.x - s0.right.x * railDist;
          const rl0z = s0.point.z - s0.right.z * railDist;
          const rl1x = s1.point.x - s1.right.x * railDist;
          const rl1z = s1.point.z - s1.right.z * railDist;
          if (
            projectQuad(
              rl0x, 0.02, rl0z,
              rl1x, 0.02, rl1z,
              rl1x, 0.92, rl1z,
              rl0x, 0.92, rl0z,
              focalPx, halfW, halfH,
            )
          ) {
            drawProjectedQuad(ctx, pOut0, pOut1, pOut2, pOut3, railColor);
          }

          const rr0x = s0.point.x + s0.right.x * railDist;
          const rr0z = s0.point.z + s0.right.z * railDist;
          const rr1x = s1.point.x + s1.right.x * railDist;
          const rr1z = s1.point.z + s1.right.z * railDist;
          if (
            projectQuad(
              rr0x, 0.02, rr0z,
              rr1x, 0.02, rr1z,
              rr1x, 0.92, rr1z,
              rr0x, 0.92, rr0z,
              focalPx, halfW, halfH,
            )
          ) {
            drawProjectedQuad(ctx, pOut0, pOut1, pOut2, pOut3, railColor);
          }
        }

        // 7. Checkered Start/Finish Arch
        const archS = samples[0];
        const aLx = archS.point.x - archS.right.x * (halfRoadW + 0.85);
        const aLz = archS.point.z - archS.right.z * (halfRoadW + 0.85);
        const aRx = archS.point.x + archS.right.x * (halfRoadW + 0.85);
        const aRz = archS.point.z + archS.right.z * (halfRoadW + 0.85);
        if (
          projectPoint(aLx, 0, aLz, focalPx, halfW, halfH, pOut0) &&
          projectPoint(aLx, 6.3, aLz, focalPx, halfW, halfH, pOut1) &&
          projectPoint(aRx, 6.3, aRz, focalPx, halfW, halfH, pOut2) &&
          projectPoint(aRx, 0, aRz, focalPx, halfW, halfH, pOut3)
        ) {
          ctx.strokeStyle = '#d97706';
          ctx.lineWidth = Math.max(3, pOut0.scale * 0.7);
          ctx.beginPath();
          ctx.moveTo(pOut0.x, pOut0.y);
          ctx.lineTo(pOut1.x, pOut1.y);
          ctx.moveTo(pOut3.x, pOut3.y);
          ctx.lineTo(pOut2.x, pOut2.y);
          ctx.stroke();

          ctx.fillStyle = '#18181b';
          ctx.fillRect(
            Math.min(pOut1.x, pOut2.x),
            Math.min(pOut1.y, pOut2.y) - pOut1.scale * 0.7,
            Math.abs(pOut2.x - pOut1.x),
            Math.max(6, pOut1.scale * 1.4),
          );
          ctx.fillStyle = '#ffffff';
          const bannerW = Math.abs(pOut2.x - pOut1.x);
          const cells = 8;
          const cellW = bannerW / cells;
          for (let c = 0; c < cells; c += 2) {
            ctx.fillRect(
              Math.min(pOut1.x, pOut2.x) + c * cellW,
              Math.min(pOut1.y, pOut2.y) - pOut1.scale * 0.7,
              cellW,
              Math.max(3, pOut1.scale * 0.7),
            );
          }
        }

        // 8. Depth-Sorted 3D Buildings, World Landmarks, Pickups & Cars
        const drawables: Array<{distSq: number; draw: () => void}> = [];

        for (const prop of trackData.props) {
          const dx = prop.x - camPos.x;
          const dz = prop.z - camPos.z;
          const distSq = dx * dx + dz * dz;
          if (distSq > 220 * 220) continue;
          drawables.push({
            distSq,
            draw: () => {
              const sc = prop.scale;
              if (prop.kind === 'diner_shop') {
                const wall = SHOP_WALLS[(prop.colorVariant ?? 0) % SHOP_WALLS.length];
                const awning = SHOP_AWNINGS[(prop.colorVariant ?? 0) % SHOP_AWNINGS.length];
                if (
                  drawBox3D(
                    ctx,
                    prop.x,
                    0,
                    prop.z,
                    8.4 * sc,
                    7.2 * sc,
                    6.2 * sc,
                    prop.rotY,
                    wall,
                    '#e7d5be',
                    awning,
                    focalPx,
                    halfW,
                    halfH,
                  )
                ) {
                  // Awning ledge & warm glowing diner sign
                  drawBox3D(
                    ctx,
                    prop.x,
                    3.8 * sc,
                    prop.z,
                    8.9 * sc,
                    0.8 * sc,
                    7.2 * sc,
                    prop.rotY,
                    awning,
                    awning,
                    '#ffffff',
                    focalPx,
                    halfW,
                    halfH,
                  );
                  if (
                    projectPoint(
                      prop.x,
                      8.6 * sc,
                      prop.z,
                      focalPx,
                      halfW,
                      halfH,
                      pOut0,
                    )
                  ) {
                    ctx.fillStyle = '#f59e0b';
                    ctx.fillRect(
                      pOut0.x - pOut0.scale * 1.2 * sc,
                      pOut0.y - pOut0.scale * 1.2 * sc,
                      pOut0.scale * 2.4 * sc,
                      pOut0.scale * 2.0 * sc,
                    );
                  }
                }
              } else if (prop.kind === 'grandstand') {
                drawBox3D(
                  ctx,
                  prop.x,
                  0,
                  prop.z,
                  14 * sc,
                  2.4 * sc,
                  5.5 * sc,
                  prop.rotY,
                  '#92400e',
                  '#78350f',
                  '#b45309',
                  focalPx,
                  halfW,
                  halfH,
                );
                drawBox3D(
                  ctx,
                  prop.x,
                  5.2 * sc,
                  prop.z,
                  14.6 * sc,
                  0.9 * sc,
                  6.2 * sc,
                  prop.rotY,
                  '#ef4444',
                  '#b91c1c',
                  '#fca5a5',
                  focalPx,
                  halfW,
                  halfH,
                );
              } else if (prop.kind === 'waffle_castle') {
                drawBox3D(
                  ctx,
                  prop.x,
                  0,
                  prop.z,
                  7.0 * sc,
                  9.0 * sc,
                  7.0 * sc,
                  prop.rotY,
                  '#f59e0b',
                  '#d97706',
                  '#fef08a',
                  focalPx,
                  halfW,
                  halfH,
                );
                if (
                  projectPoint(
                    prop.x,
                    11.5 * sc,
                    prop.z,
                    focalPx,
                    halfW,
                    halfH,
                    pOut0,
                  )
                ) {
                  const s = pOut0.scale * sc;
                  ctx.fillStyle = '#e11d48';
                  ctx.beginPath();
                  ctx.moveTo(pOut0.x - s * 3.8, pOut0.y + s * 2.2);
                  ctx.lineTo(pOut0.x - s * 2.6, pOut0.y - s * 1.6);
                  ctx.lineTo(pOut0.x - s * 1.4, pOut0.y + s * 2.2);
                  ctx.fill();
                  ctx.beginPath();
                  ctx.moveTo(pOut0.x + s * 1.4, pOut0.y + s * 2.2);
                  ctx.lineTo(pOut0.x + s * 2.6, pOut0.y - s * 1.6);
                  ctx.lineTo(pOut0.x + s * 3.8, pOut0.y + s * 2.2);
                  ctx.fill();
                }
              } else if (prop.kind === 'steamer_pagoda') {
                for (let t = 0; t < 3; t++) {
                  drawBox3D(
                    ctx,
                    prop.x,
                    t * 2.8 * sc,
                    prop.z,
                    (7.8 - t * 1.8) * sc,
                    2.5 * sc,
                    (7.8 - t * 1.8) * sc,
                    prop.rotY,
                    '#ca8a04',
                    '#a16207',
                    '#dc2626',
                    focalPx,
                    halfW,
                    halfH,
                  );
                }
              } else if (prop.kind === 'pancake_mesa') {
                for (let t = 0; t < 4; t++) {
                  drawBox3D(
                    ctx,
                    prop.x,
                    t * 2.1 * sc,
                    prop.z,
                    (12.0 - t * 1.5) * sc,
                    2.0 * sc,
                    (12.0 - t * 1.5) * sc,
                    prop.rotY,
                    t % 2 === 0 ? '#d97706' : '#f59e0b',
                    '#b45309',
                    '#92400e',
                    focalPx,
                    halfW,
                    halfH,
                  );
                }
                drawBox3D(
                  ctx,
                  prop.x,
                  8.5 * sc,
                  prop.z,
                  2.8 * sc,
                  1.8 * sc,
                  2.8 * sc,
                  prop.rotY,
                  '#fef08a',
                  '#fde047',
                  '#fef9c3',
                  focalPx,
                  halfW,
                  halfH,
                );
              } else if (prop.kind === 'toast_pier') {
                drawBox3D(
                  ctx,
                  prop.x,
                  0,
                  prop.z,
                  12.5 * sc,
                  0.8 * sc,
                  8.5 * sc,
                  prop.rotY,
                  '#b45309',
                  '#92400e',
                  '#d97706',
                  focalPx,
                  halfW,
                  halfH,
                );
              } else if (prop.kind === 'street_lamp') {
                if (
                  !projectPoint(prop.x, 0, prop.z, focalPx, halfW, halfH, pOut0)
                )
                  return;
                const s = pOut0.scale * sc;
                ctx.fillStyle = '#451a03';
                ctx.fillRect(pOut0.x - s * 0.16, pOut0.y - s * 5.2, s * 0.32, s * 5.2);
                ctx.fillStyle = '#fef08a';
                ctx.beginPath();
                ctx.arc(pOut0.x, pOut0.y - s * 5.3, Math.max(2, s * 0.5), 0, Math.PI * 2);
                ctx.fill();
              } else if (prop.kind === 'croissant_arch') {
                if (
                  !projectPoint(prop.x, 0, prop.z, focalPx, halfW, halfH, pOut0)
                )
                  return;
                const s = pOut0.scale * sc;
                ctx.strokeStyle = '#f59e0b';
                ctx.lineWidth = Math.max(4, s * 1.6);
                ctx.beginPath();
                ctx.arc(pOut0.x, pOut0.y - s * 2.5, Math.max(8, s * 7.8), Math.PI, 0);
                ctx.stroke();
              } else if (prop.kind === 'cereal_tree') {
                if (
                  !projectPoint(prop.x, 0, prop.z, focalPx, halfW, halfH, pOut0)
                )
                  return;
                const s = pOut0.scale * sc;
                ctx.fillStyle = '#78350f';
                ctx.fillRect(pOut0.x - s * 0.4, pOut0.y - s * 4.8, s * 0.8, s * 4.8);
                ctx.fillStyle =
                  TREE_COLORS[(prop.colorVariant ?? 0) % TREE_COLORS.length];
                ctx.beginPath();
                ctx.arc(pOut0.x, pOut0.y - s * 5.4, Math.max(3, s * 2.1), 0, Math.PI * 2);
                ctx.fill();
              } else if (prop.kind === 'chevron_sign') {
                if (
                  !projectPoint(prop.x, 0, prop.z, focalPx, halfW, halfH, pOut0)
                )
                  return;
                const s = pOut0.scale * sc;
                ctx.fillStyle = '#52525b';
                ctx.fillRect(pOut0.x - s * 0.15, pOut0.y - s * 2.8, s * 0.3, s * 2.8);
                ctx.fillStyle = '#fbbf24';
                ctx.fillRect(pOut0.x - s * 1.3, pOut0.y - s * 3.6, s * 2.6, s * 1.5);
                ctx.fillStyle = '#18181b';
                ctx.fillRect(pOut0.x - s * 0.8, pOut0.y - s * 3.1, s * 1.6, s * 0.45);
              } else if (prop.kind === 'kettle_tower') {
                drawBox3D(
                  ctx,
                  prop.x,
                  0,
                  prop.z,
                  6.2 * sc,
                  7.4 * sc,
                  6.2 * sc,
                  prop.rotY,
                  '#e11d48',
                  '#be123c',
                  '#fbbf24',
                  focalPx,
                  halfW,
                  halfH,
                );
              } else if (prop.kind === 'dosa_pavilion') {
                if (
                  !projectPoint(prop.x, 0, prop.z, focalPx, halfW, halfH, pOut0)
                )
                  return;
                const s = pOut0.scale * sc;
                ctx.fillStyle = '#16a34a';
                ctx.beginPath();
                ctx.ellipse(
                  pOut0.x,
                  pOut0.y - s * 0.7,
                  Math.max(4, s * 5.0),
                  Math.max(2, s * 1.2),
                  0,
                  0,
                  Math.PI * 2,
                );
                ctx.fill();
                ctx.fillStyle = '#d97706';
                ctx.beginPath();
                ctx.moveTo(pOut0.x - s * 4.0, pOut0.y - s * 0.8);
                ctx.lineTo(pOut0.x, pOut0.y - s * 9.8);
                ctx.lineTo(pOut0.x + s * 4.0, pOut0.y - s * 0.8);
                ctx.closePath();
                ctx.fill();
              } else if (prop.kind === 'simit_monument') {
                if (
                  !projectPoint(prop.x, 0, prop.z, focalPx, halfW, halfH, pOut0)
                )
                  return;
                const s = pOut0.scale * sc;
                ctx.fillStyle = '#0d9488';
                ctx.fillRect(pOut0.x - s * 2.6, pOut0.y - s * 4.4, s * 1.1, s * 4.4);
                ctx.fillRect(pOut0.x + s * 1.5, pOut0.y - s * 4.4, s * 1.1, s * 4.4);
                ctx.strokeStyle = '#d97706';
                ctx.lineWidth = Math.max(3, s * 1.3);
                ctx.beginPath();
                ctx.arc(pOut0.x, pOut0.y - s * 6.2, Math.max(4, s * 3.0), 0, Math.PI * 2);
                ctx.stroke();
              } else if (prop.kind === 'churro_gazebo') {
                if (
                  !projectPoint(prop.x, 0, prop.z, focalPx, halfW, halfH, pOut0)
                )
                  return;
                const s = pOut0.scale * sc;
                ctx.fillStyle = '#b45309';
                ctx.fillRect(pOut0.x - s * 2.2, pOut0.y - s * 6.0, s * 0.65, s * 6.0);
                ctx.fillRect(pOut0.x + s * 1.55, pOut0.y - s * 6.0, s * 0.65, s * 6.0);
                ctx.fillStyle = '#22c55e';
                ctx.beginPath();
                ctx.moveTo(pOut0.x - s * 4.0, pOut0.y - s * 5.6);
                ctx.lineTo(pOut0.x, pOut0.y - s * 8.4);
                ctx.lineTo(pOut0.x + s * 4.0, pOut0.y - s * 5.6);
                ctx.closePath();
                ctx.fill();
              }
            },
          });
        }

        for (let i = 0; i < trackData.pickups.length; i++) {
          if (state.pickupCooldowns[i] > 0) continue;
          const pk = trackData.pickups[i];
          const dx = pk.x - camPos.x;
          const dz = pk.z - camPos.z;
          const distSq = dx * dx + dz * dz;
          if (distSq > 140 * 140) continue;
          drawables.push({
            distSq,
            draw: () => {
              const bob =
                pk.type === 'jam' ? 0 : Math.sin(elapsedSec * 3.5 + i) * 0.16;
              if (
                !projectPoint(
                  pk.x,
                  pk.y + bob,
                  pk.z,
                  focalPx,
                  halfW,
                  halfH,
                  pOut0,
                )
              )
                return;
              const s = pOut0.scale;
              if (pk.type === 'coin') {
                ctx.fillStyle = '#fde047';
                ctx.strokeStyle = '#d97706';
                ctx.lineWidth = Math.max(1, s * 0.1);
                ctx.beginPath();
                ctx.arc(pOut0.x, pOut0.y, Math.max(3, s * 0.65), 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
              } else if (pk.type === 'espresso') {
                ctx.fillStyle = '#22d3ee';
                ctx.beginPath();
                ctx.arc(pOut0.x, pOut0.y, Math.max(4, s * 0.75), 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = '#ecfeff';
                ctx.lineWidth = Math.max(1.5, s * 0.12);
                ctx.stroke();
              } else {
                ctx.fillStyle = 'rgba(225, 29, 72, 0.85)';
                ctx.beginPath();
                ctx.ellipse(
                  pOut0.x,
                  pOut0.y,
                  Math.max(4, s * 1.8),
                  Math.max(2, s * 0.65),
                  0,
                  0,
                  Math.PI * 2,
                );
                ctx.fill();
              }
            },
          });
        }

        for (const ai of state.aiRacers) {
          const dx = ai.x - camPos.x;
          const dz = ai.z - camPos.z;
          drawables.push({
            distSq: dx * dx + dz * dz,
            draw: () =>
              drawCar3D(
                ai.x,
                ai.z,
                ai.rotY,
                ai.color,
                ai.spoilerColor,
                ai.helmet,
                ai.trim,
                ai.wheelTire,
                false,
                false,
                focalPx,
                halfW,
                halfH,
              ),
          });
        }

        drawables.push({
          distSq:
            (state.x - camPos.x) * (state.x - camPos.x) +
            (state.z - camPos.z) * (state.z - camPos.z),
          draw: () =>
            drawCar3D(
              state.x,
              state.z,
              state.rotY,
              bodyProfile.primaryColor,
              spoilerProfile.colorA,
              driverProfile.helmetColor,
              driverProfile.crestColor,
              wheelProfile.tireColor,
              isBoosting,
              isBraking,
              focalPx,
              halfW,
              halfH,
            ),
        });

        for (const pt of particles) {
          if (!pt.active) continue;
          const dx = pt.x - camPos.x;
          const dz = pt.z - camPos.z;
          drawables.push({
            distSq: dx * dx + dz * dz,
            draw: () => {
              if (
                !projectPoint(pt.x, pt.y, pt.z, focalPx, halfW, halfH, pOut0)
              )
                return;
              ctx.fillStyle = pt.color;
              const r = Math.max(
                1.5,
                pOut0.scale * pt.size * (pt.life / pt.maxLife),
              );
              ctx.beginPath();
              ctx.arc(pOut0.x, pOut0.y, r, 0, Math.PI * 2);
              ctx.fill();
            },
          });
        }

        drawables.sort((a, b) => b.distSq - a.distSq);
        for (const d of drawables) d.draw();
      };

      const step = (now: number) => {
        rafId = requestAnimationFrame(step);
        const dt = Math.min((now - lastTime) / 1000, 0.06);
        lastTime = now;
        const elapsedSec = now * 0.001;

        const status = gameStateRef.current.status;
        if (status === 'START') {
          const t = elapsedSec * 0.35;
          camPos.set(
            playerSpawnX + Math.cos(t) * 14,
            6.5,
            playerSpawnZ + Math.sin(t) * 14,
          );
          camTarget.set(playerSpawnX, 1.0, playerSpawnZ);
          renderScene(elapsedSec, false, false, getConfig('fov'));
          return;
        }

        if (status !== 'PLAYING' || isPausedRef.current) {
          renderScene(elapsedSec, false, false, getConfig('fov'));
          return;
        }

        const totalLaps = getConfig('totalLaps');
        const maxSpeed = getConfig('maxSpeed') * kartStats.maxSpeedMul;
        const accel = getConfig('acceleration') * kartStats.accelMul;
        const brakePower = getConfig('brakePower');
        const turnRate = getConfig('turnRate') * kartStats.turnRateMul;
        const boostMult = getConfig('boostMultiplier') * kartStats.boostPowerMul;

        state.timer = Math.max(0, state.timer - dt);
        if (state.timer <= 0 && !state.finished) {
          state.finished = true;
          setGameState((prev) => ({
            ...prev,
            status: 'GAME_OVER',
            endReason: 'The Morning Rush timer ran out!',
          }));
          return;
        }

        const actions = inputRef.current?.actions;
        const analogX = inputRef.current?.analogMove?.x ?? 0;
        const analogY = inputRef.current?.analogMove?.y ?? 0;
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

        if (state.autoBoostTimer > 0)
          state.autoBoostTimer = Math.max(0, state.autoBoostTimer - dt);
        if (state.jamTimer > 0)
          state.jamTimer = Math.max(0, state.jamTimer - dt);
        if (state.shakeTimer > 0)
          state.shakeTimer = Math.max(0, state.shakeTimer - dt);
        if (state.bumpCooldown > 0)
          state.bumpCooldown = Math.max(0, state.bumpCooldown - dt);
        if (state.boostSfxCooldown > 0)
          state.boostSfxCooldown = Math.max(0, state.boostSfxCooldown - dt);
        if (state.calloutTimer > 0) {
          state.calloutTimer -= dt;
          if (state.calloutTimer <= 0) state.callout = null;
        }

        const canManualBoost = boostBtn && state.boost > 2;
        const isBoosting =
          !state.finished && (canManualBoost || state.autoBoostTimer > 0);
        if (canManualBoost && state.autoBoostTimer <= 0) {
          state.boost = Math.max(0, state.boost - 34 * dt);
          if (state.boostSfxCooldown <= 0) {
            gameAudio.playConfirmSelect();
            state.boostSfxCooldown = 0.55;
          }
        }

        const isBrakingFast = !state.finished && brake && state.speed > 5;
        const jamMult = state.jamTimer > 0 ? 0.52 : 1.0;
        const activeMaxSpeed =
          maxSpeed * (isBoosting ? boostMult : 1.0) * jamMult;

        if (isBoosting) {
          state.speed = THREE.MathUtils.lerp(
            state.speed,
            activeMaxSpeed,
            Math.min(1, 5.5 * dt),
          );
        } else if (brake) {
          if (state.speed > 1.5) {
            state.speed = Math.max(0, state.speed - brakePower * dt);
          } else {
            state.speed = Math.max(-10, state.speed - accel * 0.65 * dt);
          }
        } else if (gas) {
          const targetGasMax = activeMaxSpeed * gasStrength;
          if (state.speed < targetGasMax) {
            state.speed = Math.min(
              targetGasMax,
              state.speed + accel * gasStrength * dt,
            );
          } else {
            state.speed = THREE.MathUtils.lerp(
              state.speed,
              targetGasMax,
              Math.min(1, 2.5 * dt),
            );
          }
        } else {
          const drag = 7.5 * dt;
          if (Math.abs(state.speed) <= drag) state.speed = 0;
          else state.speed -= Math.sign(state.speed) * drag;
        }

        if (state.speed > activeMaxSpeed) {
          state.speed = THREE.MathUtils.lerp(
            state.speed,
            activeMaxSpeed,
            Math.min(1, 4 * dt),
          );
        }
        if (isBrakingFast) {
          state.boost = Math.min(100, state.boost + 26 * kartStats.brakeChargeMul * dt);
        }

        const speedRatio = Math.min(1, Math.abs(state.speed) / 10);
        const reverseFlip = state.speed < -0.5 ? -1 : 1;
        const driftBonus = isBrakingFast ? 1.48 : 1.0;
        state.rotY +=
          steer * turnRate * driftBonus * speedRatio * reverseFlip * dt;

        const fwdX = -Math.sin(state.rotY);
        const fwdZ = -Math.cos(state.rotY);
        state.x += fwdX * state.speed * dt;
        state.z += fwdZ * state.speed * dt;

        findClosestOnTrack(
          samples,
          state.x,
          state.z,
          state.sampleIdx,
          closestScratch,
        );
        state.sampleIdx = closestScratch.sampleIndex;

        const maxOffset = circuit.trackWidth * 0.5 - 0.65;
        if (Math.abs(closestScratch.signedOffset) > maxOffset) {
          const sign = Math.sign(closestScratch.signedOffset);
          state.x =
            closestScratch.point.x + closestScratch.right.x * sign * maxOffset;
          state.z =
            closestScratch.point.z + closestScratch.right.z * sign * maxOffset;

          const outwardDot =
            (fwdX * closestScratch.right.x + fwdZ * closestScratch.right.z) *
            sign;

          if (outwardDot > 0) {
            if (outwardDot > 0.32 && state.speed > 12 && state.bumpCooldown <= 0) {
              state.bumpCooldown = 0.45;
              state.shakeTimer = 0.12;
              state.speed *= 0.92;
              gameAudio.playMeleePunch();
            } else {
              state.speed *= Math.max(0.92, 1 - 0.35 * outwardDot * dt);
            }

            const trackRotY = Math.atan2(
              -closestScratch.tangent.x,
              -closestScratch.tangent.z,
            );
            const angleDiff =
              THREE.MathUtils.euclideanModulo(
                trackRotY - state.rotY + Math.PI,
                Math.PI * 2,
              ) - Math.PI;
            state.rotY += angleDiff * Math.min(1, (7 + 9 * outwardDot) * dt);
          }
        }

        let dIdx = state.sampleIdx - state.prevSampleIdx;
        if (dIdx < -nSamples / 2) dIdx += nSamples;
        if (dIdx > nSamples / 2) dIdx -= nSamples;
        state.cumulativeSteps += dIdx;
        state.prevSampleIdx = state.sampleIdx;

        const computedLap = Math.min(
          totalLaps,
          Math.floor(Math.max(0, state.cumulativeSteps) / nSamples) + 1,
        );
        if (computedLap > state.lap) {
          state.lap = computedLap;
          state.brakeZonesCleared.clear();
          triggerCallout(`LAP ${state.lap} OF ${totalLaps}!`, 1.6);
          gameAudio.playLevelUpStinger();
        }

        if (isBrakingFast) {
          for (const bz of trackData.brakeZones) {
            if (state.brakeZonesCleared.has(bz.id)) continue;
            const inZone =
              bz.startIndex <= bz.endIndex
                ? state.sampleIdx >= bz.startIndex &&
                  state.sampleIdx <= bz.endIndex
                : state.sampleIdx >= bz.startIndex ||
                  state.sampleIdx <= bz.endIndex;
            if (inZone) {
              state.brakeZonesCleared.add(bz.id);
              state.boost = Math.min(100, state.boost + 38 * kartStats.brakeChargeMul);
              const bonus = getConfig('perfectBrakeBonus');
              triggerCallout(`PERFECT BRAKE! +${bonus}`, 1.5);
              gameAudio.playPowerupChime();
              setGameState((prev) => ({...prev, score: prev.score + bonus}));
            }
          }
        }

        for (let i = 0; i < trackData.pickups.length; i++) {
          const pk = trackData.pickups[i];
          if (state.pickupCooldowns[i] > 0) {
            state.pickupCooldowns[i] = Math.max(
              0,
              state.pickupCooldowns[i] - dt,
            );
            continue;
          }
          const dist = Math.hypot(state.x - pk.x, state.z - pk.z);
          if (dist < pk.radius + 0.9) {
            if (pk.type === 'coin') {
              state.pickupCooldowns[i] = 8.0;
              state.boost = Math.min(100, state.boost + 14);
              const pts = getConfig('coinScore');
              gameAudio.playCoinPickup();
              setGameState((prev) => ({...prev, score: prev.score + pts}));
            } else if (pk.type === 'espresso') {
              state.pickupCooldowns[i] = 6.0;
              state.boost = Math.min(100, state.boost + 35);
              state.autoBoostTimer = 1.4;
              triggerCallout('ESPRESSO BOOST!', 1.3);
              gameAudio.playPowerupChime();
              setGameState((prev) => ({...prev, score: prev.score + 100}));
            } else if (pk.type === 'jam') {
              state.pickupCooldowns[i] = 2.0;
              state.jamTimer = 0.85 * kartStats.jamResist;
              state.shakeTimer = 0.12;
              triggerCallout('STICKY JAM!', 1.0);
              gameAudio.playErrorBuzz();
            }
          }
        }

        for (const ai of state.aiRacers) {
          const gapSteps = state.cumulativeSteps - ai.cumulativeSteps;
          const rubberBand = THREE.MathUtils.clamp(gapSteps * 0.08, -2.5, 3.2);
          const targetSpeed = circuit.aiBaseSpeed * ai.speedMul + rubberBand;
          ai.speed = THREE.MathUtils.lerp(
            ai.speed,
            targetSpeed,
            Math.min(1, 3.5 * dt),
          );
          const stepAdvance =
            (ai.speed * dt * nSamples) / trackData.totalLength;
          ai.sampleFloat = (ai.sampleFloat + stepAdvance) % nSamples;
          const currAiIdx = Math.floor(ai.sampleFloat) % nSamples;
          const nextAiIdx = (currAiIdx + 1) % nSamples;
          const frac = ai.sampleFloat - Math.floor(ai.sampleFloat);
          const s0 = samples[currAiIdx];
          const s1 = samples[nextAiIdx];
          tmpPtA.lerpVectors(s0.point, s1.point, frac);
          tmpPtB.lerpVectors(s0.right, s1.right, frac).normalize();
          ai.x = tmpPtA.x + tmpPtB.x * ai.laneOffset;
          ai.z = tmpPtA.z + tmpPtB.z * ai.laneOffset;
          const tx = THREE.MathUtils.lerp(s0.tangent.x, s1.tangent.x, frac);
          const tz = THREE.MathUtils.lerp(s0.tangent.z, s1.tangent.z, frac);
          ai.rotY = Math.atan2(-tx, -tz);

          let aiDelta = currAiIdx - ai.prevSampleIdx;
          if (aiDelta < -nSamples / 2) aiDelta += nSamples;
          if (aiDelta > nSamples / 2) aiDelta -= nSamples;
          ai.cumulativeSteps += aiDelta;
          ai.prevSampleIdx = currAiIdx;

          const dx = state.x - ai.x;
          const dz = state.z - ai.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.001 && dist < 2.15) {
            const push = (2.15 - dist) * 0.6;
            state.x += (dx / dist) * push;
            state.z += (dz / dist) * push;
            if (state.bumpCooldown <= 0) {
              state.bumpCooldown = 0.35;
              state.shakeTimer = 0.14;
              state.speed *= 0.92;
              gameAudio.playMeleePunch();
            }
          }
        }

        if (isBoosting) {
          spawnParticle(
            state.x - fwdX * 1.9,
            0.55,
            state.z - fwdZ * 1.9,
            -fwdX * 4 + (Math.random() - 0.5) * 2,
            1.5,
            -fwdZ * 4 + (Math.random() - 0.5) * 2,
            0.28,
            0.3,
            '#fbbf24',
          );
        } else if (isBrakingFast) {
          spawnParticle(
            state.x - fwdX * 1.2,
            0.25,
            state.z - fwdZ * 1.2,
            (Math.random() - 0.5) * 2.5,
            1.5,
            (Math.random() - 0.5) * 2.5,
            0.28,
            0.38,
            '#f8fafc',
          );
        }

        for (const pt of particles) {
          if (!pt.active) continue;
          pt.life -= dt;
          if (pt.life <= 0) {
            pt.active = false;
          } else {
            pt.x += pt.vx * dt;
            pt.y += pt.vy * dt;
            pt.z += pt.vz * dt;
            pt.vy -= 5 * dt;
          }
        }

        const camDist = getConfig('cameraZ');
        const camHeight = getConfig('cameraY');
        const desiredX = state.x + Math.sin(state.rotY) * camDist;
        const desiredZ = state.z + Math.cos(state.rotY) * camDist;
        if (!camInitialized) {
          camInitialized = true;
          camPos.set(desiredX, camHeight, desiredZ);
        } else {
          const lerpAlpha = Math.min(1, 8.5 * dt);
          camPos.x = THREE.MathUtils.lerp(camPos.x, desiredX, lerpAlpha);
          camPos.y = THREE.MathUtils.lerp(camPos.y, camHeight, lerpAlpha);
          camPos.z = THREE.MathUtils.lerp(camPos.z, desiredZ, lerpAlpha);
        }
        camTarget.set(state.x + fwdX * 6, 1.35, state.z + fwdZ * 6);

        const fovDeg = isBoosting ? getConfig('fov') + 13 : getConfig('fov');
        renderScene(elapsedSec, isBoosting, brake, fovDeg);

        let position = 1;
        for (const ai of state.aiRacers) {
          if (ai.cumulativeSteps > state.cumulativeSteps) position++;
        }

        if (state.cumulativeSteps >= totalLaps * nSamples && !state.finished) {
          state.finished = true;
          const placeBonus = Math.max(100, (9 - position) * 160);
          const timeBonus = Math.round(state.timer * 10);
          const totalEarned = placeBonus + timeBonus;

          if (position <= 5) {
            const isFinalLevel =
              (gameStateRef.current.level || 1) >= TOTAL_LEVELS;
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

        state.hudTimer += dt;
        if (state.hudTimer >= 0.08) {
          state.hudTimer = 0;
          onHudUpdate({
            lap: rClamp(state.lap),
            totalLaps,
            position,
            totalRacers: state.aiRacers.length + 1,
            speedKmh: Math.round(Math.abs(state.speed) * 4.2),
            boost: Math.round(state.boost),
            timer: Math.ceil(state.timer),
            isBrakingFast,
            isBoosting,
            callout: state.callout,
            progressPct: Math.min(
              100,
              Math.round(
                (Math.max(0, state.cumulativeSteps) / (totalLaps * nSamples)) *
                  100,
              ),
            ),
          });
        }
      };

      const rClamp = (v: number) => Math.max(1, v);

      rafId = requestAnimationFrame(step);
      return () => {
        cancelAnimationFrame(rafId);
        observer.disconnect();
      };
    }, [
      runKey,
      levelIndex,
      kartLoadout,
      gameStateRef,
      inputRef,
      setGameState,
      onHudUpdate,
    ]);

    return (
      <div className="relative w-full h-full">
        <canvas ref={canvasRef} className="w-full h-full block" />
        {onRetryWebGL && (
          <div className="absolute top-2 left-3 z-10 flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={onRetryWebGL}
              className="px-2.5 py-1 rounded-full bg-amber-950/75 hover:bg-amber-900 border border-amber-400/50 text-[11px] font-bold text-amber-200 transition">
              Software 3D · Retry WebGL
            </button>
          </div>
        )}
      </div>
    );
  },
);
