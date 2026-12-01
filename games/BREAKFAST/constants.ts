import {MusicTrack} from './utils/helper';

/** Thematic palette & typography tokens for BREAKFAST. */
export const THEME = {
  fontFamily: "'Fredoka', 'Nunito', system-ui, sans-serif",
  colors: {
    waffleGold: '#f59e0b',
    mapleSyrup: '#b45309',
    butterCream: '#fef3c7',
    berryJam: '#e11d48',
    espressoDark: '#291709',
    dinerSky: '#bfe9ff',
    crispyBacon: '#dc2626',
    mintFresh: '#10b981',
  },
  ui: {
    panelBg: '#2b1608',
    panelBorder: '#f59e0b',
    borderRadius: '1rem',
    buttonRadius: '9999px',
  },
};

export const TOTAL_LEVELS = 3;

export type BreakfastRacerVariant =
  | 'waffle'
  | 'tamago'
  | 'croissant'
  | 'dosa'
  | 'churro'
  | 'crumpet'
  | 'baozi'
  | 'simit';

export type BreakfastWheelId = 'bagel' | 'donut' | 'hashbrown' | 'citrus';
export type BreakfastSpoilerId = 'butter' | 'bacon' | 'maple' | 'espresso';

export interface KartStatMods {
  speed: number; // -2..+2 tier
  accel: number;
  handling: number;
  boost: number;
}

export interface RacerProfile {
  id: BreakfastRacerVariant;
  driver: string;
  vehicle: string;
  country: string;
  dish: string;
  weightClass: 'Light' | 'Medium' | 'Heavy';
  primaryColor: string;
  accentColor: string;
  helmetColor: string;
  crestColor: string;
  suitColor: string;
  mods: KartStatMods;
}

export interface WheelPart {
  id: BreakfastWheelId;
  name: string;
  subtitle: string;
  tireColor: string;
  hubColor: string;
  mods: KartStatMods;
}

export interface SpoilerPart {
  id: BreakfastSpoilerId;
  name: string;
  subtitle: string;
  colorA: string;
  colorB: string;
  mods: KartStatMods;
}

export interface KartLoadout {
  driver: BreakfastRacerVariant;
  body: BreakfastRacerVariant;
  wheels: BreakfastWheelId;
  spoiler: BreakfastSpoilerId;
}

export interface ComputedKartStats {
  maxSpeedMul: number;
  accelMul: number;
  turnRateMul: number;
  brakeChargeMul: number;
  boostPowerMul: number;
  jamResist: number;
  bars: {
    speed: number;
    accel: number;
    handling: number;
    boost: number;
  };
}

export const RACERS: RacerProfile[] = [
  {
    id: 'waffle',
    driver: 'Sunny Eggington',
    vehicle: 'Waffle Roadster',
    country: 'USA',
    dish: 'Waffles & Sunny Eggs',
    weightClass: 'Medium',
    primaryColor: '#f59e0b',
    accentColor: '#fef08a',
    helmetColor: '#ffffff',
    crestColor: '#f97316',
    suitColor: '#fbbf24',
    mods: {speed: 0.5, accel: 0.5, handling: 0.5, boost: 0.5},
  },
  {
    id: 'tamago',
    driver: 'Mochi Hoshi',
    vehicle: 'Tamago Bento Kart',
    country: 'Japan',
    dish: 'Tamagoyaki & Onigiri',
    weightClass: 'Light',
    primaryColor: '#facc15',
    accentColor: '#10b981',
    helmetColor: '#f8fafc',
    crestColor: '#059669',
    suitColor: '#0f766e',
    mods: {speed: -0.2, accel: 1.0, handling: 1.1, boost: 0.4},
  },
  {
    id: 'croissant',
    driver: 'Chef Beurre',
    vehicle: 'Croissant Turbo',
    country: 'France',
    dish: 'Butter Croissant & Jam',
    weightClass: 'Light',
    primaryColor: '#eab308',
    accentColor: '#e11d48',
    helmetColor: '#fffbeb',
    crestColor: '#f43f5e',
    suitColor: '#9f1239',
    mods: {speed: 0.2, accel: 0.8, handling: 0.9, boost: 0.3},
  },
  {
    id: 'dosa',
    driver: 'Rani Dosa',
    vehicle: 'Masala Dosa Jet',
    country: 'India',
    dish: 'Crispy Masala Dosa',
    weightClass: 'Medium',
    primaryColor: '#d97706',
    accentColor: '#16a34a',
    helmetColor: '#fef3c7',
    crestColor: '#22c55e',
    suitColor: '#15803d',
    mods: {speed: 0.9, accel: 0.2, handling: 0.4, boost: 0.7},
  },
  {
    id: 'churro',
    driver: 'Don Chilaquil',
    vehicle: 'Churro & Huevos Buggy',
    country: 'Mexico',
    dish: 'Churros & Chilaquiles',
    weightClass: 'Heavy',
    primaryColor: '#b45309',
    accentColor: '#22c55e',
    helmetColor: '#ef4444',
    crestColor: '#facc15',
    suitColor: '#166534',
    mods: {speed: 1.0, accel: -0.1, handling: 0.2, boost: 1.0},
  },
  {
    id: 'crumpet',
    driver: 'Sir Crumpet',
    vehicle: 'Full Skillet Cruiser',
    country: 'UK',
    dish: 'Toasted Crumpets & Beans',
    weightClass: 'Heavy',
    primaryColor: '#ea580c',
    accentColor: '#fde047',
    helmetColor: '#334155',
    crestColor: '#ef4444',
    suitColor: '#9a3412',
    mods: {speed: 1.2, accel: 0.0, handling: 0.1, boost: 0.6},
  },
  {
    id: 'baozi',
    driver: 'Baozi Lin',
    vehicle: 'Dim Sum Steamer',
    country: 'China',
    dish: 'Steamed Baozi & Youtiao',
    weightClass: 'Medium',
    primaryColor: '#ca8a04',
    accentColor: '#dc2626',
    helmetColor: '#ffffff',
    crestColor: '#ef4444',
    suitColor: '#b91c1c',
    mods: {speed: 0.3, accel: 0.7, handling: 0.7, boost: 0.6},
  },
  {
    id: 'simit',
    driver: 'Nadia Simit',
    vehicle: 'Simit & Menemen GT',
    country: 'Turkey',
    dish: 'Sesame Simit & Menemen',
    weightClass: 'Light',
    primaryColor: '#dc2626',
    accentColor: '#0d9488',
    helmetColor: '#fef08a',
    crestColor: '#14b8a6',
    suitColor: '#0f766e',
    mods: {speed: 0.4, accel: 0.9, handling: 0.8, boost: 0.2},
  },
];

export const WHEELS: WheelPart[] = [
  {
    id: 'bagel',
    name: 'Sesame Bagels',
    subtitle: 'Balanced grip & crisp cornering',
    tireColor: '#b45309',
    hubColor: '#fef3c7',
    mods: {speed: 0.6, accel: 0.4, handling: 0.5, boost: 0.3},
  },
  {
    id: 'donut',
    name: 'Glazed Donuts',
    subtitle: 'Sugary punch off the line',
    tireColor: '#f472b6',
    hubColor: '#78350f',
    mods: {speed: 0.1, accel: 1.1, handling: 0.6, boost: 0.5},
  },
  {
    id: 'hashbrown',
    name: 'Hashbrown Treads',
    subtitle: 'Shrugs off jam & curbs',
    tireColor: '#d97706',
    hubColor: '#52525b',
    mods: {speed: 0.9, accel: 0.1, handling: 0.2, boost: 0.7},
  },
  {
    id: 'citrus',
    name: 'Citrus Slices',
    subtitle: 'Ultra-nimble drift handling',
    tireColor: '#f97316',
    hubColor: '#fef9c3',
    mods: {speed: 0.2, accel: 0.6, handling: 1.2, boost: 0.4},
  },
];

export const SPOILERS: SpoilerPart[] = [
  {
    id: 'butter',
    name: 'Butter Pat Wing',
    subtitle: 'Smooth all-around downforce',
    colorA: '#fef08a',
    colorB: '#f59e0b',
    mods: {speed: 0.4, accel: 0.4, handling: 0.6, boost: 0.4},
  },
  {
    id: 'bacon',
    name: 'Crispy Bacon Wing',
    subtitle: 'High top speed & boost surge',
    colorA: '#dc2626',
    colorB: '#fca5a5',
    mods: {speed: 1.1, accel: 0.1, handling: 0.2, boost: 0.8},
  },
  {
    id: 'maple',
    name: 'Maple Syrup Tank',
    subtitle: 'Supercharged BrakeFast meter',
    colorA: '#b45309',
    colorB: '#fbbf24',
    mods: {speed: 0.3, accel: 0.5, handling: 0.4, boost: 1.3},
  },
  {
    id: 'espresso',
    name: 'Espresso Jet Pods',
    subtitle: 'Instant corner-exit burst',
    colorA: '#27272a',
    colorB: '#22d3ee',
    mods: {speed: 0.5, accel: 1.0, handling: 0.5, boost: 0.9},
  },
];

export const DEFAULT_LOADOUT: KartLoadout = {
  driver: 'waffle',
  body: 'waffle',
  wheels: 'bagel',
  spoiler: 'butter',
};

export function computeKartStats(loadout: KartLoadout): ComputedKartStats {
  const driver = RACERS.find((r) => r.id === loadout.driver) ?? RACERS[0];
  const body = RACERS.find((r) => r.id === loadout.body) ?? RACERS[0];
  const wheel = WHEELS.find((w) => w.id === loadout.wheels) ?? WHEELS[0];
  const spoiler =
    SPOILERS.find((s) => s.id === loadout.spoiler) ?? SPOILERS[0];

  const sum = (key: keyof KartStatMods) =>
    driver.mods[key] * 0.6 +
    body.mods[key] * 0.9 +
    wheel.mods[key] * 0.8 +
    spoiler.mods[key] * 0.7;

  const s = sum('speed');
  const a = sum('accel');
  const h = sum('handling');
  const b = sum('boost');

  const toPct = (v: number) =>
    Math.round(Math.max(35, Math.min(100, 42 + v * 20)));

  return {
    maxSpeedMul: 0.94 + s * 0.045,
    accelMul: 0.92 + a * 0.06,
    turnRateMul: 0.92 + h * 0.06,
    brakeChargeMul: 0.9 + b * 0.09,
    boostPowerMul: 0.96 + b * 0.035,
    jamResist: wheel.id === 'hashbrown' ? 0.55 : 1.0,
    bars: {
      speed: toPct(s),
      accel: toPct(a),
      handling: toPct(h),
      boost: toPct(b),
    },
  };
}

export interface CircuitDef {
  id: number;
  name: string;
  subtitle: string;
  biome: 'waffle_meadow' | 'pancake_valley' | 'matcha_highlands';
  tableColor: string;
  checkColor: string;
  hillColor: string;
  ridgeColor: string;
  liquidColor: string;
  roadColor: string;
  curbColorA: string;
  curbColorB: string;
  railColorA: string;
  railColorB: string;
  skyColor: string;
  horizonColor: string;
  trackWidth: number;
  aiBaseSpeed: number;
  waypoints: [number, number, number][];
}

export const CIRCUITS: CircuitDef[] = [
  {
    id: 1,
    name: 'Maple Diner Town',
    subtitle: 'Retro diner avenue, syrup lake boardwalk & pancake canyons',
    biome: 'waffle_meadow',
    tableColor: '#ecc58a',
    checkColor: '#d99b52',
    hillColor: '#c97a2e',
    ridgeColor: '#92400e',
    liquidColor: '#b45309',
    roadColor: '#3d312a',
    curbColorA: '#ef4444',
    curbColorB: '#fffbeb',
    railColorA: '#f59e0b',
    railColorB: '#fef3c7',
    skyColor: '#6ec6ff',
    horizonColor: '#fde68a',
    trackWidth: 15.5,
    aiBaseSpeed: 25.0,
    // Grand Prix oval-with-sweep: 2 long straights + 4 smooth wide corners
    waypoints: [
      [-45, 0, 78],
      [45, 0, 78],
      [96, 0, 58],
      [112, 0, 6],
      [92, 0, -52],
      [40, 0, -80],
      [-40, 0, -80],
      [-94, 0, -52],
      [-112, 0, 6],
      [-94, 0, 58],
    ],
  },
  {
    id: 2,
    name: 'Patisserie Riviera',
    subtitle: 'Bakery boulevard, berry-jam bay & whipped-cream cliffs',
    biome: 'pancake_valley',
    tableColor: '#f3d1aa',
    checkColor: '#e87979',
    hillColor: '#e06356',
    ridgeColor: '#9f1239',
    liquidColor: '#be123c',
    roadColor: '#432d26',
    curbColorA: '#f43f5e',
    curbColorB: '#fff1f2',
    railColorA: '#fb7185',
    railColorB: '#fef3c7',
    skyColor: '#8cd3ff',
    horizonColor: '#fecdd3',
    trackWidth: 15.0,
    aiBaseSpeed: 27.0,
    // Flowing kidney-shaped GP circuit with long front & back straights and one gentle valley sweep
    waypoints: [
      [-48, 0, 86],
      [48, 0, 86],
      [104, 0, 62],
      [118, 0, 4],
      [90, 0, -56],
      [34, 0, -76],
      [-26, 0, -92],
      [-86, 0, -70],
      [-114, 0, -14],
      [-104, 0, 52],
    ],
  },
  {
    id: 3,
    name: 'Matcha & Spice Highlands',
    subtitle: 'Terraced tea mountains, lantern gates & spiced market straights',
    biome: 'matcha_highlands',
    tableColor: '#94c973',
    checkColor: '#65a30d',
    hillColor: '#4d7c0f',
    ridgeColor: '#365314',
    liquidColor: '#451a03',
    roadColor: '#322620',
    curbColorA: '#22c55e',
    curbColorB: '#fef08a',
    railColorA: '#10b981',
    railColorB: '#fef08a',
    skyColor: '#67b8ff',
    horizonColor: '#d9f99d',
    trackWidth: 15.0,
    aiBaseSpeed: 28.5,
    // Smooth wide Grand Prix mountain loop (NO back-to-back sharp turns!)
    waypoints: [
      [-50, 0, 92],
      [50, 0, 92],
      [112, 0, 68],
      [128, 0, 10],
      [104, 0, -54],
      [46, 0, -88],
      [-22, 0, -90],
      [-84, 0, -82],
      [-122, 0, -34],
      [-118, 0, 34],
      [-94, 0, 74],
    ],
  },
];

/** Game configuration schema. */
export const CONFIG = {
  // --- Game ---
  title: {
    value: 'BREAKFAST',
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
    value: 65,
    type: 'number',
    label: 'Field of View',
    group: 'Camera',
    min: 45,
    max: 90,
    step: 5,
  },
  cameraX: {
    value: 0,
    type: 'number',
    label: 'Camera X',
    group: 'Camera',
  },
  cameraY: {
    value: 6.5,
    type: 'number',
    label: 'Camera Y',
    group: 'Camera',
  },
  cameraZ: {
    value: 11.5,
    type: 'number',
    label: 'Camera Z',
    group: 'Camera',
  },

  // --- Visuals / Theme ---
  backgroundColor: {
    value: '#6ec6ff',
    type: 'color',
    label: 'Background Color',
    group: 'THEME',
  },
  primaryColor: {
    value: '#f59e0b',
    type: 'color',
    label: 'Primary Color',
    group: 'THEME',
  },
  fontFamily: {
    value: "'Fredoka', 'Nunito', system-ui, sans-serif",
    type: 'string',
    label: 'Font Family',
    group: 'THEME',
  },
  ambientColor: {
    value: '#fff3d6',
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
    value: '#fff7e0',
    type: 'color',
    label: 'Sun Color',
    group: 'Visuals',
  },
  sunIntensity: {
    value: 3.9,
    type: 'number',
    label: 'Sun Intensity',
    group: 'Visuals',
    min: 3.0,
    max: 10,
    step: 0.1,
  },
  hemiSkyColor: {
    value: '#a5d8ff',
    type: 'color',
    label: 'Hemisphere Sky Color',
    group: 'Visuals',
  },
  hemiGroundColor: {
    value: '#8b5a2b',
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

  // --- Racing / World ---
  maxSpeed: {
    value: 36,
    type: 'number',
    label: 'Top Racer Speed',
    group: 'World',
    min: 22,
    max: 50,
    step: 2,
  },
  acceleration: {
    value: 29,
    type: 'number',
    label: 'Acceleration',
    group: 'World',
    min: 14,
    max: 45,
    step: 2,
  },
  brakePower: {
    value: 46,
    type: 'number',
    label: 'BreakFast Power',
    group: 'World',
    min: 25,
    max: 70,
    step: 3,
  },
  turnRate: {
    value: 2.5,
    type: 'number',
    label: 'Steering Rate',
    group: 'World',
    min: 1.5,
    max: 4.0,
    step: 0.1,
  },
  boostMultiplier: {
    value: 1.48,
    type: 'number',
    label: 'Maple Boost Multiplier',
    group: 'World',
    min: 1.2,
    max: 1.9,
    step: 0.04,
  },

  // --- Rules ---
  totalLaps: {
    value: 3,
    type: 'number',
    label: 'Laps Per Circuit',
    group: 'Rules',
    min: 2,
    max: 5,
    step: 1,
  },
  roundDuration: {
    value: 120,
    type: 'number',
    label: 'Morning Rush Timer (s)',
    group: 'Rules',
    min: 60,
    max: 180,
    step: 10,
  },
  perfectBrakeBonus: {
    value: 150,
    type: 'number',
    label: 'Perfect Brake Bonus',
    group: 'Rules',
    min: 50,
    max: 500,
    step: 25,
  },
  coinScore: {
    value: 50,
    type: 'number',
    label: 'Butter Coin Score',
    group: 'Rules',
    min: 10,
    max: 200,
    step: 10,
  },

  // --- Physics ---
  gravity: {
    value: -9.81,
    type: 'number',
    label: 'Gravity',
    group: 'Physics',
    min: -30,
    max: 0,
    step: 0.5,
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
      'https://storage.googleapis.com/assets-gen-playground/musiclibrary/meadow_morning.mp3',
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
    name: 'meadow_morning',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/meadow_morning.mp3',
    description:
      'Cozy acoustic folk with guitar, ukulele and glockenspiel — warm sunny morning atmosphere.',
  },
  {
    name: 'island_breeze',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/island_breeze.mp3',
    description:
      'Carefree steel drums and ukulele for a bright, upbeat morning mood.',
  },
  {
    name: 'verdant_bloom',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/verdant_bloom.mp3',
    description:
      'Relaxing, calm and peaceful acoustic atmosphere.',
  },
  {
    name: 'candy_pop',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/candy_pop.mp3',
    description:
      'Bubbly, cute toy-piano pop for playful casual vibes.',
  },
];
