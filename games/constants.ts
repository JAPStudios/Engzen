import {MusicTrack} from './utils/helper';

/** Thematic palette & typography tokens for The Endless Runner. */
export const THEME = {
  fontFamily: "'Outfit', 'Space Grotesk', system-ui, sans-serif",
  colors: {
    obsidian: '#0b1020',
    electricCyan: '#22d3ee',
    neonAmber: '#fbbf24',
    alpineSnow: '#e0f2fe',
    coralAlert: '#fb7185',
    emeraldGlow: '#34d399',
    violetPulse: '#a78bfa',
  },
  ui: {
    panelBg: '#0f172a',
    panelBorder: '#38bdf8',
    borderRadius: '1rem',
    buttonRadius: '9999px',
  },
};

export const TOTAL_LEVELS = 5;

export type DisciplineId =
  | 'street_run'
  | 'snowboard'
  | 'skateboard'
  | 'figure_skate'
  | 'gymnastics';

export type CostumeId = 'blaze' | 'street' | 'frost' | 'champion';

export type TrickId = 'spin360' | 'backflip' | 'tailgrab' | 'spiral' | 'splitleap';

export type EquipmentId = 'shield' | 'magnet' | 'slowmo' | 'spring';

export type CourseTileKind =
  | 'empty'
  | 'low'
  | 'high'
  | 'tall'
  | 'ramp'
  | 'coins';

export interface CourseSegment {
  lane: 0 | 1 | 2;
  kind: CourseTileKind;
}

export interface CustomCourse {
  id: string;
  name: string;
  author: string;
  discipline: DisciplineId;
  goalMeters: number;
  published: boolean;
  segments: CourseSegment[];
}

export interface DisciplineDef {
  id: DisciplineId;
  level: number;
  name: string;
  tagline: string;
  skyColor: string;
  fogColor: string;
  trackColor: string;
  laneStripeColor: string;
  shoulderColor: string;
  ridgeColor: string;
  accentColor: string;
  hazardColor: string;
  rampColor: string;
  hemiSky: string;
  hemiGround: string;
  speedMult: number;
}

export const DISCIPLINES: DisciplineDef[] = [
  {
    id: 'street_run',
    level: 1,
    name: 'Street Sprint',
    tagline: 'Full-tilt parkour dash leaping hurdles, barriers & boost ramps',
    skyColor: '#60a5fa',
    fogColor: '#fed7aa',
    trackColor: '#1e293b',
    laneStripeColor: '#fbbf24',
    shoulderColor: '#475569',
    ridgeColor: '#334155',
    accentColor: '#22d3ee',
    hazardColor: '#ef4444',
    rampColor: '#22d3ee',
    hemiSky: '#fde68a',
    hemiGround: '#334155',
    speedMult: 1.04,
  },
  {
    id: 'snowboard',
    level: 2,
    name: 'Snowboarding',
    tagline: 'Carve alpine slopes past pines, boulders & snow kickers',
    skyColor: '#7dd3fc',
    fogColor: '#dbeafe',
    trackColor: '#f1f5f9',
    laneStripeColor: '#38bdf8',
    shoulderColor: '#cbd5e1',
    ridgeColor: '#475569',
    accentColor: '#0284c7',
    hazardColor: '#ef4444',
    rampColor: '#22d3ee',
    hemiSky: '#bae6fd',
    hemiGround: '#64748b',
    speedMult: 1.0,
  },
  {
    id: 'skateboard',
    level: 3,
    name: 'Skateboarding',
    tagline: 'Streak through city plazas dodging tricking skaters & rails',
    skyColor: '#93c5fd',
    fogColor: '#fde68a',
    trackColor: '#334155',
    laneStripeColor: '#facc15',
    shoulderColor: '#94a3b8',
    ridgeColor: '#475569',
    accentColor: '#f59e0b',
    hazardColor: '#fb7185',
    rampColor: '#34d399',
    hemiSky: '#fef08a',
    hemiGround: '#475569',
    speedMult: 1.06,
  },
  {
    id: 'figure_skate',
    level: 4,
    name: 'Figure Skating',
    tagline: 'Glide across an endless crystal rink chaining choreographed spins',
    skyColor: '#a5b4fc',
    fogColor: '#e0e7ff',
    trackColor: '#e0f2fe',
    laneStripeColor: '#a78bfa',
    shoulderColor: '#c7d2fe',
    ridgeColor: '#4338ca',
    accentColor: '#8b5cf6',
    hazardColor: '#f43f5e',
    rampColor: '#38bdf8',
    hemiSky: '#e0e7ff',
    hemiGround: '#4c1d95',
    speedMult: 1.02,
  },
  {
    id: 'gymnastics',
    level: 5,
    name: 'Gymnastics',
    tagline: 'Sprint championship mats vaulting horses & ducking uneven bars',
    skyColor: '#67e8f9',
    fogColor: '#fef3c7',
    trackColor: '#2563eb',
    laneStripeColor: '#fbbf24',
    shoulderColor: '#1e40af',
    ridgeColor: '#334155',
    accentColor: '#f59e0b',
    hazardColor: '#ef4444',
    rampColor: '#fde047',
    hemiSky: '#bae6fd',
    hemiGround: '#78350f',
    speedMult: 1.08,
  },
];

export interface CostumeDef {
  id: CostumeId;
  name: string;
  subtitle: string;
  clothesColor: string;
  pantsColor: string;
  skinColor: string;
  auraColor: string;
  cost: number;
}

export const COSTUMES: CostumeDef[] = [
  {
    id: 'blaze',
    name: 'Alpine Blaze',
    subtitle: 'Crimson pro shell & amber visor',
    clothesColor: '#ef4444',
    pantsColor: '#1e293b',
    skinColor: '#fcd5b5',
    auraColor: '#fb923c',
    cost: 0,
  },
  {
    id: 'street',
    name: 'Neon Street',
    subtitle: 'Electric teal hoodie & graphite cargo',
    clothesColor: '#06b6d4',
    pantsColor: '#27272a',
    skinColor: '#d99b72',
    auraColor: '#22d3ee',
    cost: 0,
  },
  {
    id: 'frost',
    name: 'Crystal Frost',
    subtitle: 'Iridescent violet rink tunic',
    clothesColor: '#8b5cf6',
    pantsColor: '#e0e7ff',
    skinColor: '#f5cba7',
    auraColor: '#c084fc',
    cost: 20,
  },
  {
    id: 'champion',
    name: 'Gold Champion',
    subtitle: 'Championship gold & emerald trim',
    clothesColor: '#f59e0b',
    pantsColor: '#0f172a',
    skinColor: '#8d5524',
    auraColor: '#fde047',
    cost: 35,
  },
];

export interface TrickDef {
  id: TrickId;
  name: string;
  shortName: string;
  points: number;
  axis: 'y' | 'x' | 'z';
  spins: number;
}

export const TRICKS: TrickDef[] = [
  {
    id: 'spin360',
    name: '360 Spin',
    shortName: '360',
    points: 180,
    axis: 'y',
    spins: 1,
  },
  {
    id: 'backflip',
    name: 'Aerial Backflip',
    shortName: 'FLIP',
    points: 240,
    axis: 'x',
    spins: 1,
  },
  {
    id: 'tailgrab',
    name: 'Style Grab',
    shortName: 'GRAB',
    points: 200,
    axis: 'z',
    spins: 1,
  },
  {
    id: 'spiral',
    name: '720 Spiral',
    shortName: '720',
    points: 300,
    axis: 'y',
    spins: 2,
  },
  {
    id: 'splitleap',
    name: 'Star Leap',
    shortName: 'STAR',
    points: 220,
    axis: 'z',
    spins: 1,
  },
];

export interface EquipmentDef {
  id: EquipmentId;
  name: string;
  shortName: string;
  description: string;
  cost: number;
}

export const EQUIPMENT_ITEMS: EquipmentDef[] = [
  {
    id: 'shield',
    name: 'Second-Wind Shield',
    shortName: 'SHIELD',
    description: 'Absorbs 1 hazard hit before ending your single-life run.',
    cost: 20,
  },
  {
    id: 'magnet',
    name: 'Coin Magnet Charm',
    shortName: 'MAGNET',
    description: 'Draws nearby Spark Coins into your lane automatically.',
    cost: 25,
  },
  {
    id: 'slowmo',
    name: 'Reflex Time Boost',
    shortName: 'REFLEX',
    description: 'Tap Boost (Q/E/Shift/Tap) to slow hazards & double trick pts.',
    cost: 30,
  },
  {
    id: 'spring',
    name: 'Spring Air Boots',
    shortName: 'SPRING',
    description: '+22% jump height & hang time for chaining planned routines.',
    cost: 30,
  },
];

export const FEATURED_CHALLENGES: CustomCourse[] = [
  {
    id: 'feat-sprint',
    name: 'Metro Parkour Dash',
    author: 'Track Guild',
    discipline: 'street_run',
    goalMeters: 360,
    published: true,
    segments: [
      {lane: 1, kind: 'low'},
      {lane: 0, kind: 'coins'},
      {lane: 1, kind: 'high'},
      {lane: 2, kind: 'ramp'},
      {lane: 0, kind: 'tall'},
      {lane: 1, kind: 'low'},
      {lane: 2, kind: 'coins'},
      {lane: 1, kind: 'high'},
      {lane: 0, kind: 'ramp'},
      {lane: 2, kind: 'tall'},
    ],
  },
  {
    id: 'feat-alpine',
    name: 'Summit Kicker Gauntlet',
    author: 'Alpine Guild',
    discipline: 'snowboard',
    goalMeters: 360,
    published: true,
    segments: [
      {lane: 1, kind: 'ramp'},
      {lane: 0, kind: 'low'},
      {lane: 2, kind: 'tall'},
      {lane: 1, kind: 'coins'},
      {lane: 1, kind: 'high'},
      {lane: 0, kind: 'ramp'},
      {lane: 2, kind: 'low'},
      {lane: 1, kind: 'tall'},
      {lane: 0, kind: 'coins'},
      {lane: 2, kind: 'ramp'},
      {lane: 1, kind: 'high'},
      {lane: 0, kind: 'tall'},
    ],
  },
  {
    id: 'feat-skate',
    name: 'Downtown Trick Line',
    author: 'Street Crew',
    discipline: 'skateboard',
    goalMeters: 360,
    published: true,
    segments: [
      {lane: 1, kind: 'coins'},
      {lane: 1, kind: 'low'},
      {lane: 0, kind: 'ramp'},
      {lane: 2, kind: 'tall'},
      {lane: 1, kind: 'high'},
      {lane: 2, kind: 'ramp'},
      {lane: 0, kind: 'low'},
      {lane: 1, kind: 'tall'},
      {lane: 2, kind: 'coins'},
      {lane: 1, kind: 'ramp'},
      {lane: 0, kind: 'high'},
      {lane: 2, kind: 'low'},
    ],
  },
  {
    id: 'feat-rink',
    name: 'Starlight Spin Medley',
    author: 'Ice Pavilion',
    discipline: 'figure_skate',
    goalMeters: 340,
    published: true,
    segments: [
      {lane: 1, kind: 'ramp'},
      {lane: 2, kind: 'coins'},
      {lane: 1, kind: 'high'},
      {lane: 0, kind: 'ramp'},
      {lane: 2, kind: 'tall'},
      {lane: 1, kind: 'low'},
      {lane: 0, kind: 'coins'},
      {lane: 1, kind: 'ramp'},
      {lane: 2, kind: 'high'},
      {lane: 0, kind: 'tall'},
    ],
  },
  {
    id: 'feat-gym',
    name: 'Gold Medal Vault Run',
    author: 'Arena Pro',
    discipline: 'gymnastics',
    goalMeters: 380,
    published: true,
    segments: [
      {lane: 1, kind: 'low'},
      {lane: 0, kind: 'ramp'},
      {lane: 1, kind: 'high'},
      {lane: 2, kind: 'low'},
      {lane: 1, kind: 'coins'},
      {lane: 0, kind: 'tall'},
      {lane: 2, kind: 'ramp'},
      {lane: 1, kind: 'high'},
      {lane: 0, kind: 'low'},
      {lane: 2, kind: 'tall'},
      {lane: 1, kind: 'ramp'},
      {lane: 1, kind: 'coins'},
    ],
  },
];

/** Game configuration schema. */
export const CONFIG = {
  // --- Game ---
  title: {
    value: 'The Endless Runner',
    type: 'string',
    label: 'Game Title',
    group: 'GAME',
  },
  baseCanvasWidth: {
    value: 1280,
    type: 'number',
    label: 'Base Canvas Width',
    group: 'GAME',
  },
  baseCanvasHeight: {
    value: 720,
    type: 'number',
    label: 'Base Canvas Height',
    group: 'GAME',
  },

  // --- Camera ---
  fov: {
    value: 66,
    type: 'number',
    label: 'Field of View',
    group: 'Camera',
    min: 50,
    max: 90,
    step: 2,
  },
  cameraX: {
    value: 0,
    type: 'number',
    label: 'Camera X',
    group: 'Camera',
  },
  cameraY: {
    value: 5.2,
    type: 'number',
    label: 'Camera Y',
    group: 'Camera',
  },
  cameraZ: {
    value: 9.2,
    type: 'number',
    label: 'Camera Z',
    group: 'Camera',
  },

  // --- Visuals / Theme ---
  backgroundColor: {
    value: '#7dd3fc',
    type: 'color',
    label: 'Background Color',
    group: 'THEME',
  },
  primaryColor: {
    value: '#22d3ee',
    type: 'color',
    label: 'Primary Color',
    group: 'THEME',
  },
  fontFamily: {
    value: "'Outfit', 'Space Grotesk', system-ui, sans-serif",
    type: 'string',
    label: 'Font Family',
    group: 'THEME',
  },
  ambientColor: {
    value: '#f0f9ff',
    type: 'color',
    label: 'Ambient Light Color',
    group: 'Visuals',
  },
  ambientIntensity: {
    value: 1.75,
    type: 'number',
    label: 'Ambient Intensity',
    group: 'Visuals',
    min: 1.5,
    max: 5,
    step: 0.1,
  },
  sunColor: {
    value: '#fffbeb',
    type: 'color',
    label: 'Sun Color',
    group: 'Visuals',
  },
  sunIntensity: {
    value: 4.0,
    type: 'number',
    label: 'Sun Intensity',
    group: 'Visuals',
    min: 3.0,
    max: 10,
    step: 0.1,
  },
  hemiSkyColor: {
    value: '#bae6fd',
    type: 'color',
    label: 'Hemisphere Sky Color',
    group: 'Visuals',
  },
  hemiGroundColor: {
    value: '#64748b',
    type: 'color',
    label: 'Hemisphere Ground Color',
    group: 'Visuals',
  },
  hemiIntensity: {
    value: 1.4,
    type: 'number',
    label: 'Hemisphere Intensity',
    group: 'Visuals',
    min: 0.5,
    max: 3,
    step: 0.1,
  },

  // --- World & Runner Physics ---
  baseRunSpeed: {
    value: 24,
    type: 'number',
    label: 'Base Run Speed',
    group: 'World',
    min: 16,
    max: 36,
    step: 2,
  },
  maxRunSpeed: {
    value: 44,
    type: 'number',
    label: 'Max Run Speed',
    group: 'World',
    min: 28,
    max: 60,
    step: 2,
  },
  speedRampPerSec: {
    value: 0.28,
    type: 'number',
    label: 'Speed Ramp / Sec',
    group: 'World',
    min: 0.1,
    max: 0.8,
    step: 0.05,
  },
  jumpVelocity: {
    value: 15.5,
    type: 'number',
    label: 'Jump Velocity',
    group: 'Physics',
    min: 10,
    max: 22,
    step: 0.5,
  },
  gravity: {
    value: -38,
    type: 'number',
    label: 'Gravity',
    group: 'Physics',
    min: -55,
    max: -15,
    step: 1,
  },
  laneWidth: {
    value: 3.3,
    type: 'number',
    label: 'Lane Spacing',
    group: 'World',
    min: 2.5,
    max: 4.5,
    step: 0.1,
  },
  laneSwitchRate: {
    value: 15,
    type: 'number',
    label: 'Lane Switch Snappiness',
    group: 'World',
    min: 8,
    max: 24,
    step: 1,
  },

  // --- Rules & Economy ---
  coinScore: {
    value: 50,
    type: 'number',
    label: 'Spark Coin Score',
    group: 'Rules',
    min: 10,
    max: 200,
    step: 10,
  },
  trickBaseScore: {
    value: 180,
    type: 'number',
    label: 'Trick Base Score',
    group: 'Rules',
    min: 50,
    max: 400,
    step: 25,
  },
  reincarnationCost: {
    value: 25,
    type: 'number',
    label: 'Reincarnation Charm Cost',
    group: 'Rules',
    min: 10,
    max: 100,
    step: 5,
  },
  publishCost: {
    value: 30,
    type: 'number',
    label: 'Course Publish Cost',
    group: 'Rules',
    min: 10,
    max: 100,
    step: 5,
  },

  // --- Controls ---
  touchDeadZone: {
    value: 0.15,
    type: 'number',
    label: 'Touch Dead Zone',
    group: 'CONTROLS',
  },
  touchSteerExpo: {
    value: 1.6,
    type: 'number',
    label: 'Touch Curve Expo',
    group: 'CONTROLS',
  },
  steerRate: {
    value: 12,
    type: 'number',
    label: 'Steer Rate',
    group: 'CONTROLS',
  },
  steerReturnRate: {
    value: 18,
    type: 'number',
    label: 'Steer Return Rate',
    group: 'CONTROLS',
  },
  stickRadiusPx: {
    value: 60,
    type: 'number',
    label: 'Stick Radius',
    group: 'CONTROLS',
  },
  autoAccelerateOnTouch: {
    value: true,
    type: 'boolean',
    label: 'Auto Run On Touch',
    group: 'CONTROLS',
  },

  // --- System ---
  targetFPS: {
    value: 60,
    type: 'number',
    label: 'Target FPS',
    group: 'SYSTEM',
  },
  stepMs: {
    value: 1000 / 60,
    type: 'number',
    label: 'Step MS',
    group: 'SYSTEM',
  },
  maxSubSteps: {
    value: 5,
    type: 'number',
    label: 'Max Sub Steps',
    group: 'SYSTEM',
  },

  // --- Audio ---
  defaultMusicVolume: {
    value: 0.25,
    type: 'number',
    label: 'Default Music Volume',
    group: 'AUDIO',
    min: 0,
    max: 1,
    step: 0.05,
  },
  defaultSfxVolume: {
    value: 0.55,
    type: 'number',
    label: 'Default SFX Volume',
    group: 'AUDIO',
    min: 0,
    max: 1,
    step: 0.05,
  },
  backgroundMusicUrl: {
    value:
      'https://storage.googleapis.com/assets-gen-playground/musiclibrary/candy_pop.mp3',
    type: 'string',
    label: 'Background Music URL',
    group: 'AUDIO',
  },
};

// Merge customized config values if present (injected by Playground)
const {playgroundConfig} = globalThis as {
  playgroundConfig?: Record<string, unknown>;
};
if (playgroundConfig) {
  for (const [key, value] of Object.entries(playgroundConfig)) {
    if (key in CONFIG) {
      Object.assign(CONFIG[key as keyof typeof CONFIG], {value});
    }
  }
}

/** Type helper for reading values in game code. */
export type ConfigKey = keyof typeof CONFIG;

/**
 * Gets a configuration value by key.
 * @param key The configuration key.
 * @return The configuration value.
 */
export function getConfig<K extends ConfigKey>(
  key: K,
): (typeof CONFIG)[K]['value'] {
  return CONFIG[key].value;
}

/** Optional presets for the game. */
export const PRESETS = {};

/** Background music tracks available for the game to use. */
export const AVAILABLE_MUSIC_TRACKS: readonly MusicTrack[] = [
  {
    name: 'candy_pop',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/candy_pop.mp3',
    description: 'High-energy upbeat synth-pop pulse for arcade trick runs.',
  },
  {
    name: 'meadow_morning',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/meadow_morning.mp3',
    description: 'Bright uplifting melody for alpine snowboarding runs.',
  },
  {
    name: 'island_breeze',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/island_breeze.mp3',
    description: 'Rhythmic percussive groove for street skateboarding lines.',
  },
  {
    name: 'verdant_bloom',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/verdant_bloom.mp3',
    description: 'Graceful flowing soundtrack for figure skating routines.',
  },
];
