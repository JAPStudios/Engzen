import * as THREE from 'three';
import {CircuitDef} from './constants';
import {createSeededRandom} from './utils';

export interface TrackSample {
  index: number;
  t: number;
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  curvature: number;
}

export interface BrakeZone {
  id: number;
  startIndex: number;
  endIndex: number;
  center: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  length: number;
}

export interface TrackPickup {
  id: number;
  type: 'coin' | 'espresso' | 'jam';
  x: number;
  y: number;
  z: number;
  radius: number;
}

export type PropKind =
  | 'diner_shop'
  | 'street_lamp'
  | 'toast_pier'
  | 'kettle_tower'
  | 'mug'
  | 'pancake'
  | 'cereal'
  | 'pan'
  | 'toast'
  | 'milk'
  | 'cereal_tree'
  | 'waffle_castle'
  | 'steamer_pagoda'
  | 'grandstand'
  | 'croissant_arch'
  | 'chevron_sign'
  | 'dosa_pavilion'
  | 'simit_monument'
  | 'churro_gazebo'
  | 'pancake_mesa'
  | 'egg_meadow';

export interface TrackProp {
  id: number;
  kind: PropKind;
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
  colorVariant?: number;
}

export interface TrackPond {
  id: number;
  x: number;
  z: number;
  radiusX: number;
  radiusZ: number;
  rotY: number;
}

export interface TrackData {
  circuit: CircuitDef;
  curve: THREE.CatmullRomCurve3;
  samples: TrackSample[];
  totalLength: number;
  brakeZones: BrakeZone[];
  pickups: TrackPickup[];
  props: TrackProp[];
  ponds: TrackPond[];
  roadGeometry: THREE.BufferGeometry;
  curbGeometry: THREE.BufferGeometry;
  railGeometry: THREE.BufferGeometry;
  brakeZoneGeometries: THREE.BufferGeometry[];
  terrainGeometry: THREE.BufferGeometry;
  roadTexture: THREE.CanvasTexture;
  tableTexture: THREE.CanvasTexture;
}

const SAMPLE_COUNT = 480;

export function createRoadTexture(roadColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = roadColor;
  ctx.fillRect(0, 0, 512, 512);

  const rng = createSeededRandom(42);
  for (let i = 0; i < 6500; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const s = 1 + rng() * 2.5;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,245,220,0.06)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(x, y, s, s);
  }

  ctx.fillStyle = 'rgba(254, 243, 199, 0.85)';
  ctx.fillRect(16, 0, 12, 512);
  ctx.fillRect(484, 0, 12, 512);

  ctx.fillStyle = '#fbbf24';
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(250, y, 12, 34);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTableclothTexture(
  baseColor: string,
  checkColor: string,
  biome: CircuitDef['biome'],
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 512, 512);

  if (biome === 'waffle_meadow') {
    ctx.strokeStyle = checkColor;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 10;
    for (let i = 0; i <= 512; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (biome === 'pancake_valley') {
    const cell = 64;
    ctx.fillStyle = checkColor;
    ctx.globalAlpha = 0.16;
    for (let y = 0; y < 512; y += cell * 2) {
      ctx.fillRect(0, y, 512, cell);
    }
    for (let x = 0; x < 512; x += cell * 2) {
      ctx.fillRect(x, 0, cell, 512);
    }
    ctx.globalAlpha = 0.14;
    for (let y = 0; y < 512; y += cell * 2) {
      for (let x = 0; x < 512; x += cell * 2) {
        ctx.fillRect(x, y, cell, cell);
      }
    }
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = checkColor;
    ctx.globalAlpha = 0.2;
    for (let y = 0; y < 512; y += 64) {
      ctx.fillRect(0, y, 512, 28);
    }
    ctx.globalAlpha = 1;
  }

  const rng = createSeededRandom(101);
  for (let i = 0; i < 4500; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(60,30,10,0.08)';
    ctx.fillRect(rng() * 512, rng() * 512, 3, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(40, 40);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRibbonGeometry(
  samples: TrackSample[],
  halfWidth: number,
  yOffset: number,
  uvRepeatPerSample: number,
): THREE.BufferGeometry {
  const n = samples.length;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const lx = s.point.x - s.right.x * halfWidth;
    const lz = s.point.z - s.right.z * halfWidth;
    const rx = s.point.x + s.right.x * halfWidth;
    const rz = s.point.z + s.right.z * halfWidth;

    positions.push(lx, yOffset, lz, rx, yOffset, rz);
    normals.push(0, 1, 0, 0, 1, 0);
    uvs.push(0, i * uvRepeatPerSample, 1, i * uvRepeatPerSample);

    if (i < n) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = (i + 1) * 2;
      const d = (i + 1) * 2 + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  return geom;
}

function buildCurbsGeometry(
  samples: TrackSample[],
  roadHalfWidth: number,
  curbWidth: number,
  curbHeight: number,
  colorA: string,
  colorB: string,
): THREE.BufferGeometry {
  const n = samples.length;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const colA = new THREE.Color(colorA);
  const colB = new THREE.Color(colorB);

  const pushSmoothStrip = (side: -1 | 1) => {
    const baseVertex = positions.length / 3;
    const innerOff = side * (roadHalfWidth - 0.15);
    const midOff = side * (roadHalfWidth + curbWidth * 0.45);
    const outerOff = side * (roadHalfWidth + curbWidth);

    for (let i = 0; i <= n; i++) {
      const s = samples[i % n];
      const ix = s.point.x + s.right.x * innerOff;
      const iz = s.point.z + s.right.z * innerOff;
      const mx = s.point.x + s.right.x * midOff;
      const mz = s.point.z + s.right.z * midOff;
      const ox = s.point.x + s.right.x * outerOff;
      const oz = s.point.z + s.right.z * outerOff;

      positions.push(ix, 0.035, iz, mx, curbHeight, mz, ox, 0.02, oz);

      const c = Math.floor(i / 4) % 2 === 0 ? colA : colB;
      for (let k = 0; k < 3; k++) {
        colors.push(c.r, c.g, c.b);
      }

      if (i < n) {
        const v0 = baseVertex + i * 3;
        const v1 = baseVertex + (i + 1) * 3;
        if (side === 1) {
          indices.push(v0 + 0, v0 + 1, v1 + 0, v0 + 1, v1 + 1, v1 + 0);
          indices.push(v0 + 1, v0 + 2, v1 + 1, v0 + 2, v1 + 2, v1 + 1);
        } else {
          indices.push(v0 + 1, v0 + 0, v1 + 0, v0 + 1, v1 + 0, v1 + 1);
          indices.push(v0 + 2, v0 + 1, v1 + 1, v0 + 2, v1 + 1, v1 + 2);
        }
      }
    }
  };

  pushSmoothStrip(-1);
  pushSmoothStrip(1);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Continuous Mario-Kart-style striped racing guardrail walls flanking both curbs.
 */
function buildRailsGeometry(
  samples: TrackSample[],
  roadHalfWidth: number,
  railOffset: number,
  railWidth: number,
  railHeight: number,
  colorA: string,
  colorB: string,
): THREE.BufferGeometry {
  const n = samples.length;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const colA = new THREE.Color(colorA);
  const colB = new THREE.Color(colorB);

  const pushRailWall = (side: -1 | 1) => {
    const baseVertex = positions.length / 3;
    const innerOff = side * (roadHalfWidth + railOffset);
    const outerOff = side * (roadHalfWidth + railOffset + railWidth);

    for (let i = 0; i <= n; i++) {
      const s = samples[i % n];
      const ix = s.point.x + s.right.x * innerOff;
      const iz = s.point.z + s.right.z * innerOff;
      const ox = s.point.x + s.right.x * outerOff;
      const oz = s.point.z + s.right.z * outerOff;

      // 4 verts: inner bottom, inner top, outer top, outer bottom
      positions.push(
        ix, 0.02, iz,
        ix, railHeight, iz,
        ox, railHeight, oz,
        ox, 0.02, oz,
      );

      const c = Math.floor(i / 5) % 2 === 0 ? colA : colB;
      for (let k = 0; k < 4; k++) {
        colors.push(c.r, c.g, c.b);
      }

      if (i < n) {
        const v0 = baseVertex + i * 4;
        const v1 = baseVertex + (i + 1) * 4;
        if (side === 1) {
          indices.push(v0 + 0, v0 + 1, v1 + 0, v0 + 1, v1 + 1, v1 + 0);
          indices.push(v0 + 1, v0 + 2, v1 + 1, v0 + 2, v1 + 2, v1 + 1);
          indices.push(v0 + 2, v0 + 3, v1 + 2, v0 + 3, v1 + 3, v1 + 2);
        } else {
          indices.push(v0 + 1, v0 + 0, v1 + 0, v0 + 1, v1 + 0, v1 + 1);
          indices.push(v0 + 2, v0 + 1, v1 + 1, v0 + 2, v1 + 1, v1 + 2);
          indices.push(v0 + 3, v0 + 2, v1 + 2, v0 + 3, v1 + 2, v1 + 3);
        }
      }
    }
  };

  pushRailWall(-1);
  pushRailWall(1);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function buildBrakeZoneGeometry(
  samples: TrackSample[],
  startIdx: number,
  endIdx: number,
  halfWidth: number,
): THREE.BufferGeometry {
  const n = samples.length;
  const count = (endIdx - startIdx + n) % n;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let step = 0; step <= count; step++) {
    const s = samples[(startIdx + step) % n];
    const lx = s.point.x - s.right.x * halfWidth;
    const lz = s.point.z - s.right.z * halfWidth;
    const rx = s.point.x + s.right.x * halfWidth;
    const rz = s.point.z + s.right.z * halfWidth;
    positions.push(lx, 0.055, lz, rx, 0.055, rz);
    uvs.push(0, step * 0.25, 1, step * 0.25);
    if (step < count) {
      const a = step * 2;
      const b = step * 2 + 1;
      const c = (step + 1) * 2;
      const d = (step + 1) * 2 + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

export function buildTrackData(circuit: CircuitDef): TrackData {
  const controlPts = circuit.waypoints.map(
    ([x, y, z]) => new THREE.Vector3(x, y, z),
  );
  const curve = new THREE.CatmullRomCurve3(controlPts, true, 'centripetal');
  const totalLength = curve.getLength();

  const rawPts = curve.getSpacedPoints(SAMPLE_COUNT);
  let pts = rawPts.slice(0, SAMPLE_COUNT).map((p) => p.clone());
  for (let pass = 0; pass < 4; pass++) {
    const nextPts = pts.map((p, i) => {
      const prev = pts[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
      const next = pts[(i + 1) % SAMPLE_COUNT];
      return new THREE.Vector3(
        p.x * 0.5 + (prev.x + next.x) * 0.25,
        0,
        p.z * 0.5 + (prev.z + next.z) * 0.25,
      );
    });
    pts = nextPts;
  }

  const samples: TrackSample[] = [];
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const p = pts[i];
    const prev = pts[(i - 2 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const next = pts[(i + 2) % SAMPLE_COUNT];
    const tangent = new THREE.Vector3().subVectors(next, prev).normalize();
    tangent.y = 0;
    tangent.normalize();
    const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();

    samples.push({
      index: i,
      t: i / SAMPLE_COUNT,
      point: p,
      tangent,
      right,
      curvature: 0,
    });
  }

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const prevT = samples[(i - 9 + SAMPLE_COUNT) % SAMPLE_COUNT].tangent;
    const nextT = samples[(i + 9) % SAMPLE_COUNT].tangent;
    const dot = THREE.MathUtils.clamp(prevT.dot(nextT), -1, 1);
    samples[i].curvature = Math.acos(dot);
  }

  const brakeZones: BrakeZone[] = [];
  const halfW = circuit.trackWidth * 0.5;
  const props: TrackProp[] = [];
  let cooldown = 0;

  // Well-spaced distinct braking corners (max ~4 per track, long straights in between)
  for (let i = 34; i < SAMPLE_COUNT - 28; i++) {
    if (cooldown > 0) {
      cooldown--;
      continue;
    }
    if (samples[i].curvature > 0.36) {
      let peakIdx = i;
      for (let k = i + 1; k < Math.min(SAMPLE_COUNT - 14, i + 24); k++) {
        if (samples[k].curvature > samples[peakIdx].curvature) {
          peakIdx = k;
        }
      }
      const startIndex = (peakIdx - 18 + SAMPLE_COUNT) % SAMPLE_COUNT;
      const endIndex = (peakIdx - 5 + SAMPLE_COUNT) % SAMPLE_COUNT;
      const midIdx = (peakIdx - 11 + SAMPLE_COUNT) % SAMPLE_COUNT;
      const mid = samples[midIdx];

      brakeZones.push({
        id: brakeZones.length,
        startIndex,
        endIndex,
        center: mid.point.clone(),
        tangent: mid.tangent.clone(),
        right: mid.right.clone(),
        length: (13 / SAMPLE_COUNT) * totalLength,
      });

      const prevT = samples[(peakIdx - 8 + SAMPLE_COUNT) % SAMPLE_COUNT].tangent;
      const nextT = samples[(peakIdx + 8) % SAMPLE_COUNT].tangent;
      const crossY = prevT.x * nextT.z - prevT.z * nextT.x;
      const outsideSide = crossY > 0 ? -1 : 1;
      const apex = samples[peakIdx];
      props.push({
        id: props.length,
        kind: 'chevron_sign',
        x: apex.point.x + apex.right.x * outsideSide * (halfW + 3.4),
        y: 0,
        z: apex.point.z + apex.right.z * outsideSide * (halfW + 3.4),
        rotY: Math.atan2(-apex.tangent.x, -apex.tangent.z),
        scale: 1.05,
        colorVariant: outsideSide > 0 ? 1 : 0,
      });

      cooldown = 84;
    }
  }

  // Pickups & Hazards
  const rng = createSeededRandom(circuit.id * 919 + 17);
  const pickups: TrackPickup[] = [];

  for (let i = 20; i < SAMPLE_COUNT - 18; i += 22) {
    const s = samples[i];
    const laneOffset = (rng() - 0.5) * (circuit.trackWidth * 0.5);
    pickups.push({
      id: pickups.length,
      type: 'coin',
      x: s.point.x + s.right.x * laneOffset,
      y: 0.7,
      z: s.point.z + s.right.z * laneOffset,
      radius: 1.5,
    });
  }

  for (let b = 0; b < 4; b++) {
    const idx = Math.floor(((b + 0.45) / 4) * SAMPLE_COUNT);
    const s = samples[idx];
    const laneOffset = (b % 2 === 0 ? 1 : -1) * (circuit.trackWidth * 0.22);
    pickups.push({
      id: pickups.length,
      type: 'espresso',
      x: s.point.x + s.right.x * laneOffset,
      y: 0.6,
      z: s.point.z + s.right.z * laneOffset,
      radius: 1.8,
    });
  }

  const jamCount = 3 + circuit.id;
  for (let j = 0; j < jamCount; j++) {
    const idx = Math.floor(42 + (j / jamCount) * (SAMPLE_COUNT - 76));
    const s = samples[idx];
    const side = j % 2 === 0 ? 1 : -1;
    const laneOffset = side * (circuit.trackWidth * 0.24);
    pickups.push({
      id: pickups.length,
      type: 'jam',
      x: s.point.x + s.right.x * laneOffset,
      y: 0.06,
      z: s.point.z + s.right.z * laneOffset,
      radius: 2.1,
    });
  }

  // Syrup / Berry-Jam / Espresso Lakes inside the spacious track infield
  const ponds: TrackPond[] = [
    {id: 0, x: -24, z: 4, radiusX: 28, radiusZ: 18, rotY: 0.2},
    {id: 1, x: 34, z: -8, radiusX: 24, radiusZ: 16, rotY: -0.35},
  ].filter((pond) => {
    for (let i = 0; i < SAMPLE_COUNT; i += 4) {
      if (
        Math.hypot(pond.x - samples[i].point.x, pond.z - samples[i].point.z) <
        halfW + Math.max(pond.radiusX, pond.radiusZ) + 4
      ) {
        return false;
      }
    }
    return true;
  });

  // --- COHESIVE ENVIRONMENT ZONES (Mario Kart / Sugar Rush / Cloudy Breakfast World) ---

  // 1. Overhead Bakery / Croissant Arches spanning key straights
  const archIndices = [
    Math.floor(SAMPLE_COUNT * 0.28),
    Math.floor(SAMPLE_COUNT * 0.56),
    Math.floor(SAMPLE_COUNT * 0.84),
  ];
  for (const aIdx of archIndices) {
    const s = samples[aIdx];
    props.push({
      id: props.length,
      kind: 'croissant_arch',
      x: s.point.x,
      y: 0,
      z: s.point.z,
      rotY: Math.atan2(-s.tangent.x, -s.tangent.z),
      scale: 1,
    });
  }

  // 2. Rhythmic Roadside Diner Streetlamps along both sides of the track
  for (let i = 10; i < SAMPLE_COUNT; i += 20) {
    const s = samples[i];
    for (const side of [-1, 1] as const) {
      props.push({
        id: props.length,
        kind: 'street_lamp',
        x: s.point.x + s.right.x * side * (halfW + 2.6),
        y: 0,
        z: s.point.z + s.right.z * side * (halfW + 2.6),
        rotY: Math.atan2(-s.right.x * side, -s.right.z * side),
        scale: 1,
      });
    }
  }

  // 3. ZONE A — Start/Finish Grandstand Arena & Diner Town Boulevard (samples 0..60 & 420..480)
  for (const gIdx of [12, 466]) {
    const gs = samples[gIdx];
    props.push({
      id: props.length,
      kind: 'grandstand',
      x: gs.point.x - gs.right.x * (halfW + 10.5),
      y: 0,
      z: gs.point.z - gs.right.z * (halfW + 10.5),
      rotY: Math.atan2(gs.right.x, gs.right.z),
      scale: 1.25,
    });
    props.push({
      id: props.length,
      kind: 'grandstand',
      x: gs.point.x + gs.right.x * (halfW + 10.5),
      y: 0,
      z: gs.point.z + gs.right.z * (halfW + 10.5),
      rotY: Math.atan2(-gs.right.x, -gs.right.z),
      scale: 1.25,
    });
  }

  // Town Diner Shops & Patisserie Row facing the street neatly on outer side
  const townIndices = [24, 38, 52, 434, 448];
  for (let t = 0; t < townIndices.length; t++) {
    const s = samples[townIndices[t]];
    const side = t % 2 === 0 ? 1 : -1;
    props.push({
      id: props.length,
      kind: 'diner_shop',
      x: s.point.x + s.right.x * side * (halfW + 12.5),
      y: 0,
      z: s.point.z + s.right.z * side * (halfW + 12.5),
      rotY: Math.atan2(-s.right.x * side, -s.right.z * side),
      scale: 1.15,
      colorVariant: (t + circuit.id) % 4,
    });
  }

  // 4. ZONE B — Lakeside Boardwalk & Syrup Harbor (samples 70..190)
  const pierS = samples[120];
  props.push({
    id: props.length,
    kind: 'toast_pier',
    x: pierS.point.x - pierS.right.x * (halfW + 11.5),
    y: 0,
    z: pierS.point.z - pierS.right.z * (halfW + 11.5),
    rotY: Math.atan2(pierS.right.x, pierS.right.z),
    scale: 1.2,
  });

  // Cultural Landmarks placed cleanly as scenic village pavilions along outer curves
  const landmarkSpecs: Array<{idx: number; side: -1 | 1; kind: PropKind; scale: number}> = [
    {idx: 88, side: 1, kind: 'waffle_castle', scale: 1.35},
    {idx: 148, side: 1, kind: 'kettle_tower', scale: 1.25},
    {idx: 200, side: 1, kind: 'steamer_pagoda', scale: 1.3},
    {idx: 245, side: 1, kind: 'pancake_mesa', scale: 1.45},
    {idx: 292, side: 1, kind: 'dosa_pavilion', scale: 1.25},
    {idx: 336, side: 1, kind: 'simit_monument', scale: 1.2},
    {idx: 382, side: 1, kind: 'churro_gazebo', scale: 1.25},
    {idx: 185, side: -1, kind: 'pancake_mesa', scale: 1.35},
    {idx: 270, side: -1, kind: 'waffle_castle', scale: 1.3},
    {idx: 350, side: -1, kind: 'kettle_tower', scale: 1.2},
  ];
  for (let i = 0; i < landmarkSpecs.length; i++) {
    const spec = landmarkSpecs[i];
    const s = samples[spec.idx % SAMPLE_COUNT];
    const dist = halfW + 16;
    const px = s.point.x + s.right.x * spec.side * dist;
    const pz = s.point.z + s.right.z * spec.side * dist;
    // Verify not on track
    let ok = true;
    for (let k = 0; k < SAMPLE_COUNT; k += 4) {
      if (Math.hypot(px - samples[k].point.x, pz - samples[k].point.z) < halfW + 10) {
        ok = false;
        break;
      }
    }
    if (ok) {
      props.push({
        id: props.length,
        kind: spec.kind,
        x: px,
        y: 0,
        z: pz,
        rotY: Math.atan2(-s.right.x * spec.side, -s.right.z * spec.side),
        scale: spec.scale,
        colorVariant: i % 4,
      });
    }
  }

  // 5. ZONE C — Organized Cereal-Puff Tree Groves & Diner Shops along outer valley
  const canPlaceTree = (x: number, z: number) => {
    for (let i = 0; i < SAMPLE_COUNT; i += 3) {
      if (Math.hypot(x - samples[i].point.x, z - samples[i].point.z) < halfW + 7.5) {
        return false;
      }
    }
    for (const pond of ponds) {
      if (Math.hypot(x - pond.x, z - pond.z) < Math.max(pond.radiusX, pond.radiusZ) + 4) {
        return false;
      }
    }
    for (const existing of props) {
      if (existing.kind === 'street_lamp' || existing.kind === 'chevron_sign') continue;
      if (Math.hypot(x - existing.x, z - existing.z) < 9.5) return false;
    }
    return true;
  };

  // Line outer hillside corridors with cereal-puff trees
  for (let i = 16; i < SAMPLE_COUNT - 14; i += 16) {
    const s = samples[i];
    const px = s.point.x + s.right.x * (halfW + 11.5);
    const pz = s.point.z + s.right.z * (halfW + 11.5);
    if (canPlaceTree(px, pz)) {
      props.push({
        id: props.length,
        kind: 'cereal_tree',
        x: px,
        y: 0,
        z: pz,
        rotY: rng() * Math.PI * 2,
        scale: 1.0 + rng() * 0.45,
        colorVariant: (i / 16) % 4,
      });
    }
  }

  // Outer perimeter cereal-puff forest & pancake mountain cliffs (no random scattered mugs/toast)
  let attempts = 0;
  while (props.length < 185 && attempts < 1400) {
    attempts++;
    const angle = rng() * Math.PI * 2;
    const rad = 138 + rng() * 90;
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    if (!canPlaceTree(x, z)) continue;
    const kind: PropKind =
      props.length % 5 === 0
        ? 'pancake_mesa'
        : props.length % 7 === 0
          ? 'diner_shop'
          : 'cereal_tree';
    props.push({
      id: props.length,
      kind,
      x,
      y: 0,
      z,
      rotY: rng() * Math.PI * 2,
      scale: kind === 'cereal_tree' ? 1.1 + rng() * 0.6 : 1.3 + rng() * 0.5,
      colorVariant: Math.floor(rng() * 4),
    });
  }

  // Grounded Bowl-Shaped Valley Terrain (rises smoothly into perimeter foothills & ridges!)
  const terrainSize = 840;
  const terrainGeometry = new THREE.PlaneGeometry(terrainSize, terrainSize, 108, 108);
  const posAttr = terrainGeometry.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = -posAttr.getY(i);
    let minDist = Infinity;
    for (let k = 0; k < SAMPLE_COUNT; k += 4) {
      const dx = vx - samples[k].point.x;
      const dz = vz - samples[k].point.z;
      const d = Math.hypot(dx, dz);
      if (d < minDist) minDist = d;
    }

    let y = 0;
    const clearBand = halfW + 9;
    if (minDist > clearBand) {
      const blend = Math.min(1, (minDist - clearBand) / 24);
      const rollingHills =
        Math.sin(vx * 0.03 + circuit.id) * Math.cos(vz * 0.03) * 4.5 +
        Math.sin((vx + vz) * 0.02) * 2.5;
      y = Math.max(0, rollingHills + 2.5) * blend;

      const radial = Math.hypot(vx, vz);
      if (radial > 142) {
        const ridgeT = Math.min(1, (radial - 142) / 140);
        const ridgeH =
          (34 + Math.sin(vx * 0.035) * 12 + Math.cos(vz * 0.035) * 12) *
          ridgeT *
          ridgeT;
        y += ridgeH;
      }
    }

    for (const pond of ponds) {
      const pd = Math.hypot(vx - pond.x, vz - pond.z);
      if (pd < Math.max(pond.radiusX, pond.radiusZ) + 5) {
        y *= Math.max(0, (pd - Math.max(pond.radiusX, pond.radiusZ)) / 5);
      }
    }

    posAttr.setZ(i, y);
  }
  terrainGeometry.computeVertexNormals();

  const roadGeometry = buildRibbonGeometry(samples, halfW, 0.03, 0.14);
  const curbGeometry = buildCurbsGeometry(
    samples,
    halfW,
    1.3,
    0.18,
    circuit.curbColorA,
    circuit.curbColorB,
  );
  const railGeometry = buildRailsGeometry(
    samples,
    halfW,
    1.45,
    0.55,
    0.92,
    circuit.railColorA,
    circuit.railColorB,
  );
  const brakeZoneGeometries = brakeZones.map((bz) =>
    buildBrakeZoneGeometry(samples, bz.startIndex, bz.endIndex, halfW * 0.85),
  );

  const roadTexture = createRoadTexture(circuit.roadColor);
  const tableTexture = createTableclothTexture(
    circuit.tableColor,
    circuit.checkColor,
    circuit.biome,
  );

  return {
    circuit,
    curve,
    samples,
    totalLength,
    brakeZones,
    pickups,
    props,
    ponds,
    roadGeometry,
    curbGeometry,
    railGeometry,
    brakeZoneGeometries,
    terrainGeometry,
    roadTexture,
    tableTexture,
  };
}

export interface ClosestTrackInfo {
  sampleIndex: number;
  t: number;
  distance: number;
  signedOffset: number;
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
}

export function findClosestOnTrack(
  samples: TrackSample[],
  x: number,
  z: number,
  hintIndex: number | null,
  outInfo: ClosestTrackInfo,
): ClosestTrackInfo {
  const n = samples.length;
  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (hintIndex !== null) {
    for (let offset = -24; offset <= 24; offset++) {
      const idx = ((hintIndex + offset) % n + n) % n;
      const dx = x - samples[idx].point.x;
      const dz = z - samples[idx].point.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = idx;
      }
    }
  }

  if (hintIndex === null || bestDistSq > 400) {
    bestDistSq = Infinity;
    for (let i = 0; i < n; i++) {
      const dx = x - samples[i].point.x;
      const dz = z - samples[i].point.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
  }

  const prevIdx = (bestIdx - 1 + n) % n;
  const nextIdx = (bestIdx + 1) % n;
  const segPairs: readonly [number, number][] = [
    [prevIdx, bestIdx],
    [bestIdx, nextIdx],
  ];

  let projX = samples[bestIdx].point.x;
  let projZ = samples[bestIdx].point.z;
  let projTx = samples[bestIdx].tangent.x;
  let projTz = samples[bestIdx].tangent.z;
  let projT = samples[bestIdx].t;
  let minSegDistSq = Infinity;

  for (const [iA, iB] of segPairs) {
    const sA = samples[iA];
    const sB = samples[iB];
    const abX = sB.point.x - sA.point.x;
    const abZ = sB.point.z - sA.point.z;
    const lenSq = abX * abX + abZ * abZ;
    const u =
      lenSq > 1e-6
        ? THREE.MathUtils.clamp(
            ((x - sA.point.x) * abX + (z - sA.point.z) * abZ) / lenSq,
            0,
            1,
          )
        : 0;
    const cx = sA.point.x + abX * u;
    const cz = sA.point.z + abZ * u;
    const dSq = (x - cx) * (x - cx) + (z - cz) * (z - cz);
    if (dSq < minSegDistSq) {
      minSegDistSq = dSq;
      projX = cx;
      projZ = cz;
      const lx = THREE.MathUtils.lerp(sA.tangent.x, sB.tangent.x, u);
      const lz = THREE.MathUtils.lerp(sA.tangent.z, sB.tangent.z, u);
      const tLen = Math.hypot(lx, lz) || 1;
      projTx = lx / tLen;
      projTz = lz / tLen;
      projT = THREE.MathUtils.lerp(sA.t, sB.t, u);
    }
  }

  const rx = -projTz;
  const rz = projTx;
  const dx = x - projX;
  const dz = z - projZ;
  const signedOffset = dx * rx + dz * rz;

  outInfo.sampleIndex = bestIdx;
  outInfo.t = projT;
  outInfo.distance = Math.sqrt(minSegDistSq);
  outInfo.signedOffset = signedOffset;
  outInfo.point.set(projX, 0, projZ);
  outInfo.tangent.set(projTx, 0, projTz);
  outInfo.right.set(rx, 0, rz);
  return outInfo;
}
