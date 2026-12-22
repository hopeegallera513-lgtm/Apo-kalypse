import type { ActiveRunBuff } from './fountain';

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover' | 'victory';
export type PlayZone = 'park_lobby' | 'combat_zone' | 'pvp_arena';

export type ZombieKind = 'shambler' | 'stalker' | 'bloat' | 'husk' | 'shrieker' | 'boss';
export type EnemyTier = 'runt' | 'standard' | 'alpha' | 'boss';

export interface WaveEnemySpec {
  kind: ZombieKind;
  tier: EnemyTier;
  elemental?: boolean;
}

export interface WaveDefinition {
  wave: number;
  name: string;
  subtitle: string;
  initial: ReadonlyArray<WaveEnemySpec>;
  reinforcements: ReadonlyArray<WaveEnemySpec>;
}

export interface ActiveBossHud {
  name: string;
  subtitle: string;
  hp: number;
  maxHp: number;
  poise: number;
  maxPoise: number;
  isBroken: boolean;
  breakRemainingSec: number;
  color: string;
  phase?: 1 | 2 | 3;
  phaseLabel?: string;
}

export interface AccessibilitySettings {
  shakeStrength: number; // 0..1
  reducedMotion: boolean;
  bloomStrength: number; // multiplier: 1.0 = 100%
  bloomRadius: number;   // multiplier: 1.0 = 100%
  safeZoneThirdPerson?: boolean; // default true: 3rd-person orbit in Safe Zone
}

export interface Bounds2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface OrientedCollider {
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  yawRad: number;
  label?: string;
  phaseable?: boolean;
}

export interface FloatTextItem {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  scale?: number;
}

export interface ActivePerkSummary {
  id: string;
  name: string;
  level: number;
  rank: number;
  maxRank: number;
  icon: string;
  category: 'offense' | 'defense' | 'utility' | 'elemental';
}

export interface CompassMarkerHud {
  title: string;
  landmark: string;
  progress: number;
  target: number;
  completed: boolean;
  distanceM: number;
  dirDeg: number;
  remainingSec?: number;
}

export type FpsFailsafeLevel = 0 | 1 | 2 | 3;

export interface FpsFailsafeHud {
  level: FpsFailsafeLevel;
  label: string;
  fxScale: number;
  renderScale: number;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  isExhausted: boolean;
  counterReadySec: number;
  finisherReady: boolean;
  classGauge: number;
  classGaugeMax: number;
  classGaugeLabel: string;
  overdriveActiveSec: number;

  kills: number;
  score: number;
  combo: number;
  comboRank: string;
  comboMult: number;
  comboTimerRatio: number;
  wave: number;
  totalWaves: number;
  waveName: string;
  waveRemaining: number;
  waveTotal: number;
  waveBreatherSec: number;
  waveCleared: boolean;
  streetZombies: number;

  activeZone: PlayZone;
  inPlaza: boolean;
  zoneLabel: string;
  nearFountain: boolean;
  nearExitPortal: boolean;
  nearReturnPortal: boolean;
  returnPortalActive: boolean;
  zoneTransitionAlpha: number;

  bankedExp: number;
  apoShards: number;
  radiantShards: number;
  fountainVisualTier: number;

  dashCooldownRatio: number; // 0 = ready, 1 = full cooldown
  dashCooldownSec: number;
  attackCooldownRatio: number;
  attackChainStep: number;
  attackChainTotal: number;
  attackStepName: string;
  activePerks: ActivePerkSummary[];
  activeRunBuffs: ActiveRunBuff[];
  fps: number;
  fpsFailsafe: FpsFailsafeHud;
  zoom: number;
  battlefieldCameraMode: 'isometric' | 'third_person';
  isMuted: boolean;
  isMusicMuted: boolean;
  sfxVolume: number;
  musicVolume: number;
  skillCooldownRatio: number; // 0 = ready, 1 = full cooldown
  skillCooldownSec: number;
  skillName: string;
  energy: number; // 0..1 (1 = burst ready)
  burstName: string;

  lockedTargetId: number | null;
  isHardLocked: boolean;
  lockedTargetName: string;
  activeBoss: ActiveBossHud | null;
  activeBounty: CompassMarkerHud | null;
  activeWorldEvent: CompassMarkerHud | null;
}

// Expanded Kidapawan City Plaza District bounds (meters, fountain = 0,0)
export const WORLD_BOUNDS: Bounds2D = {
  minX: -168,
  maxX: 178,
  minZ: -216,
  maxZ: 304,
};

// Kidapawan City Plaza Safe Zone polygon (x: [-52, 56], z: [-49.5, 49.5])
// Ordered clockwise in XZ so outward normals are (dz/len, -dx/len)
export const PLAZA_POLYGON: ReadonlyArray<readonly [number, number]> = [
  [-52, -49.5],
  [56, -49.5],
  [56, 49.5],
  [-52, 49.5],
];

// Park Lobby & Combat Zone Portals / Interactables
export const PARK_FOUNTAIN_POS = { x: 0, z: 0, interactRadius: 15.2 } as const;
export const PARK_EXIT_PORTAL = { x: -49.2, z: 0, radius: 4.2 } as const;
export const COMBAT_SPAWN_POS = { x: -68, z: 0 } as const;
export const COMBAT_RETURN_PORTAL = { x: -57.2, z: 0, radius: 4.2 } as const;

// True North reference yaw (-28 deg relative to +X = ESE along Tomas Claudio St)
export const TRUE_NORTH_YAW_RAD = (-28 * Math.PI) / 180;

export const ORTHO_SIZE = 18;
export const ISO_OFFSET_VEC = { x: -48, y: 48, z: 48 };
export const DEFAULT_GAMEPLAY_ZOOM = 1.65;
export const MIN_ZOOM = 0.62;
export const MAX_ZOOM = 3.2;

export const MIN_FPS = 30;
export const MAX_FPS = 60;
export const MIN_FRAME_INTERVAL_MS = 1000 / MAX_FPS;
export const FIXED_DT = 1 / MAX_FPS;
export const MAX_FRAME_DT = 1 / MIN_FPS;

export const PLAYER_SPEED = 11.5;
export const PLAYER_DASH_SPEED = 29.9;
export const PLAYER_DASH_DURATION = 0.20;
export const PLAYER_DASH_COOLDOWN = 0.7;
export const PLAYER_RADIUS = 0.85;
export const PLAYER_MAX_HP = 100;
export const PLAZA_HEAL_RATE = 14.0; // HP per second inside Park Lobby Safe Zone

// Stamina, Perfect Dodge & Poise Break tuning
export const STAMINA_BASE_MAX = 100;
export const STAMINA_REGEN_PER_SEC = 28;
export const STAMINA_EXHAUSTED_REGEN_MULT = 0.65;
export const STAMINA_DODGE_COST = 24;
export const STAMINA_NORMAL_ATTACK_COST = 8;
export const STAMINA_CHARGE_COST = 28.8;
export const PERFECT_DODGE_WINDOW_SEC = 0.42;
export const SLOWMO_DURATION_SEC = 0.35;
export const COUNTER_WINDOW_SEC = 1.6;
export const POISE_BREAK_DURATION_SEC = 4.0;

export const ATTACK_COOLDOWN = 0.45;
export const ATTACK_RANGE = 5.6;
export const ATTACK_ARC_COS = -0.15;
export const ATTACK_BASE_DAMAGE = 20;
export const ENEMY_FLAT_DEFENSE = 20;

// Sigil & Overdrive System
export const SIGIL_MAX_COUNT = 7;
export const OVERDRIVE_DURATION_SEC = 10.0;
export const OVERDRIVE_ATK_SPEED_BONUS = 0.6; // +60% Attack Speed
export const OVERDRIVE_MOVE_SPEED_BONUS = 0.1; // +10% Movement Speed
export const OVERDRIVE_CDR_BONUS = 0.4; // +40% Cooldown Reduction
export const OVERDRIVE_HP_DRAIN_RATE_PER_SEC = 0.01; // 1% current HP/sec while Overdrive active
export const OVERDRIVE_STAMINA_SURGE_HP_COST = 0.10; // 10% current HP per instant stamina refill
export const OVERDRIVE_STAMINA_SURGE_MAX_USES = 2;
export const OVERDRIVE_LOW_HP_STOP_RATIO = 0.10; // End Overdrive early if HP hits <= 10% max HP

export const LOW_RAM_DPR_CAP = 1.25;
export const SHADOW_MAP_SIZE_LOW_RAM = 1024;

export interface RoadPolylineSpec {
  id: string;
  name: string;
  carriagewayWidth: number;
  dividedMedian: boolean;
  medianWidth: number;
  points: ReadonlyArray<readonly [number, number]>;
}

export const KIDAPAWAN_ROADS: ReadonlyArray<RoadPolylineSpec> = [
  {
    id: 'quezon_blvd',
    name: 'M. L. Quezon Blvd / Davao-Cotabato Rd (AH26)',
    carriagewayWidth: 26.0,
    dividedMedian: true,
    medianWidth: 3.6,
    points: [
      [-68, -222],
      [-68, 312],
    ],
  },
  {
    id: 'osmena_dr',
    name: 'Osmeña Drive',
    carriagewayWidth: 11.0,
    dividedMedian: false,
    medianWidth: 0,
    points: [
      [-172, -56],
      [178, -56],
    ],
  },
  {
    id: 'tomas_claudio_st',
    name: 'Tomas Claudio St',
    carriagewayWidth: 11.0,
    dividedMedian: false,
    medianWidth: 0,
    points: [
      [-172, 56],
      [64, 56],
    ],
  },
  {
    id: 'east_perimeter_rd',
    name: 'East Plaza Perimeter Rd',
    carriagewayWidth: 10.0,
    dividedMedian: false,
    medianWidth: 0,
    points: [
      [64, -162],
      [64, 56],
    ],
  },
  {
    id: 'quirino_dr',
    name: 'Quirino Drive',
    carriagewayWidth: 11.0,
    dividedMedian: false,
    medianWidth: 0,
    points: [
      [134, -220],
      [134, 312],
    ],
  },
  {
    id: 'laurel_st',
    name: 'Jose P. Laurel St',
    carriagewayWidth: 10.0,
    dividedMedian: false,
    medianWidth: 0,
    points: [
      [-172, 135],
      [178, 135],
    ],
  },
  {
    id: 'pilot_perimeter_st',
    name: 'East Pilot School Perimeter St',
    carriagewayWidth: 10.0,
    dividedMedian: false,
    medianWidth: 0,
    points: [
      [-172, 265],
      [178, 265],
    ],
  },
  {
    id: 'west_cross_st',
    name: 'West Commercial Cross-Street',
    carriagewayWidth: 10.0,
    dividedMedian: false,
    medianWidth: 0,
    points: [
      [-172, -175],
      [178, -175],
    ],
  },
  {
    id: 'gym_east_rd',
    name: 'City Hall / Gym Compound East Rd',
    carriagewayWidth: 8.5,
    dividedMedian: false,
    medianWidth: 0,
    points: [
      [66, 64],
      [66, 140],
    ],
  },
  {
    id: 'gym_west_rd',
    name: 'Multi-Court / Gym Access Rd',
    carriagewayWidth: 8.5,
    dividedMedian: false,
    medianWidth: 0,
    points: [
      [26, 56],
      [26, 140],
    ],
  },
  {
    id: 'aluyot_st',
    name: 'Aluyot Street',
    carriagewayWidth: 8.5,
    dividedMedian: false,
    medianWidth: 0,
    points: [
      [42, -210],
      [42, -60],
    ],
  },
];

// Camera & Input tuning
export const CAMERA_FOLLOW_LERP = 8.5;
export const CAMERA_SHAKE_DECAY = 18;
export const CAMERA_LOOKAHEAD_DIST = 1.9;
export const CAMERA_TRAUMA_DECAY = 1.35;
export const FINISHER_ZOOM_PUNCH = 0.1;
export const ZOOM_LERP_SPEED = 10;
export const ZOOM_WHEEL_STEP = 0.0012;
export const CAMERA_PAN_DRAG_SCALE = 0.08;

// Combat, Combo & Player tuning
export const COMBO_DECAY_TIME = 3.2;
export const COMBO_TIERS: ReadonlyArray<{ min: number; rank: string; mult: number }> = [
  { min: 40, rank: 'SSS', mult: 2.0 },
  { min: 25, rank: 'SS', mult: 1.75 },
  { min: 15, rank: 'S', mult: 1.5 },
  { min: 8, rank: 'A', mult: 1.3 },
  { min: 4, rank: 'B', mult: 1.15 },
  { min: 0, rank: 'C', mult: 1.0 },
];
export const PLAYER_INVULN_DURATION = 0.45;
export const PLAYER_FLASH_DURATION = 0.12;
export const ENERGY_MAX = 100;
export const ENERGY_ON_KILL = 12;
export const ENERGY_ON_HIT = 2.5;

// Elemental Status tuning
export const BURN_DURATION = 3.0;
export const BURN_TICK_INTERVAL = 0.5;
export const BURN_DPS_RATIO = 0.25;
export const FREEZE_DURATION = 2.4;
export const FREEZE_SPEED_MULT = 0.45;
export const SHOCK_DURATION = 2.0;
export const SHOCK_CHAIN_RANGE = 6.5;
export const SHOCK_CHAIN_MULT = 0.45;
export const CORRUPT_DURATION = 4.0;
export const CORRUPT_DMG_AMP = 1.25;

// Wave, Spawning & Pickup tuning
export const TOTAL_WAVES = 5;
export const WAVE_BREATHER_DURATION = 2.5;
export const ENEMY_TIER_MODS: Record<
  EnemyTier,
  { scale: number; hp: number; atk: number; stagger: number; speed: number }
> = {
  runt: { scale: 0.78, hp: 0.7, atk: 0.85, stagger: 0.65, speed: 1.15 },
  standard: { scale: 1.0, hp: 1.0, atk: 1.0, stagger: 1.0, speed: 1.0 },
  alpha: { scale: 1.42, hp: 1.85, atk: 1.35, stagger: 1.75, speed: 0.9 },
  boss: { scale: 1.55, hp: 2.2, atk: 1.4, stagger: 1.5, speed: 1.0 },
};

export const WAVE_DEFINITIONS: ReadonlyArray<WaveDefinition> = [
  {
    wave: 1,
    name: 'Scouting Horde',
    subtitle: 'Clear the frontline Shamblers and flanking Runt Stalker',
    initial: [
      { kind: 'shambler', tier: 'standard' },
      { kind: 'shambler', tier: 'standard' },
      { kind: 'shambler', tier: 'standard' },
      { kind: 'stalker', tier: 'runt' },
    ],
    reinforcements: [
      { kind: 'shambler', tier: 'standard' },
      { kind: 'shambler', tier: 'runt' },
    ],
  },
  {
    wave: 2,
    name: 'Flankers & Hazard',
    subtitle: 'Evade Stalker pounces and rupture the Pustule Bloat inside the pack',
    initial: [
      { kind: 'shambler', tier: 'standard' },
      { kind: 'shambler', tier: 'standard' },
      { kind: 'stalker', tier: 'standard' },
      { kind: 'bloat', tier: 'standard' },
    ],
    reinforcements: [
      { kind: 'shambler', tier: 'standard' },
      { kind: 'stalker', tier: 'standard' },
      { kind: 'stalker', tier: 'runt' },
    ],
  },
  {
    wave: 3,
    name: 'Armored Breach',
    subtitle: 'Shatter the Ironclad Husk hyper-armor with heavy finishers',
    initial: [
      { kind: 'husk', tier: 'standard' },
      { kind: 'shambler', tier: 'standard' },
      { kind: 'shambler', tier: 'standard' },
      { kind: 'stalker', tier: 'standard' },
    ],
    reinforcements: [
      { kind: 'shambler', tier: 'standard' },
      { kind: 'stalker', tier: 'standard' },
      { kind: 'bloat', tier: 'standard' },
    ],
  },
  {
    wave: 4,
    name: 'Necrotic Rally',
    subtitle: 'Hunt the Wraith Shrieker before its wail empowers the swarm',
    initial: [
      { kind: 'shrieker', tier: 'standard' },
      { kind: 'bloat', tier: 'standard' },
      { kind: 'stalker', tier: 'standard', elemental: true },
      { kind: 'shambler', tier: 'standard' },
      { kind: 'shambler', tier: 'standard' },
    ],
    reinforcements: [
      { kind: 'stalker', tier: 'standard', elemental: true },
      { kind: 'shambler', tier: 'standard' },
      { kind: 'shambler', tier: 'standard' },
    ],
  },
  {
    wave: 5,
    name: 'Alpha Cataclysm',
    subtitle: 'Final Boss Siege: Vanquish the Elite Alpha Ironclad Husk!',
    initial: [
      { kind: 'boss', tier: 'boss', elemental: true },
      { kind: 'shrieker', tier: 'standard' },
      { kind: 'bloat', tier: 'alpha' },
      { kind: 'shambler', tier: 'standard', elemental: true },
    ],
    reinforcements: [
      { kind: 'shambler', tier: 'standard', elemental: true },
      { kind: 'shambler', tier: 'standard', elemental: true },
    ],
  },
];

export const PICKUP_SPAWN_INTERVAL = 7.5;
export const PICKUP_MAX_COUNT = 8;
export const PICKUP_COLLECT_RADIUS = 1.8;
export const PICKUP_HEAL_AMOUNT = 22;
export const PICKUP_EXP_AMOUNT = 25;

// RPG Scaling thresholds
export const EXP_BASE = 60;
export const EXP_GROWTH = 1.32;
export const LEVEL_HP_BONUS = 15;
export const LEVEL_ATK_BONUS = 2;

/**
 * Returns terrain elevation (meters) at (x, z) matching the expanded
 * Kidapawan City Plaza 3D map:
 * - Central Plaza 360° 5-stepped fountain terrace: 1.32m star deck stepping down to 0.48m lawn
 * - Civic aprons (City Hall, Police Station, Gymnasium, Pavilion, Multi-Court, Pilot Oval, CMC): 0.24m..0.50m
 * - Streets & surrounding district: 0.14m
 */
export function getGroundElevation(x: number, z: number): number {
  // Kidapawan City Plaza (x: [-52, 56], z: [-49.5, 49.5])
  if (x >= -52 && x <= 56 && z >= -49.5 && z <= 49.5) {
    const r = Math.hypot(x, z);
    if (r <= 20.2) return 1.32;
    if (r <= 21.6) return 1.16;
    if (r <= 23.0) return 0.98;
    if (r <= 24.4) return 0.80;
    if (r <= 25.8) return 0.62;
    return 0.48;
  }
  // City Hall concrete forecourt
  if (x >= 70 && x <= 118 && z >= 25 && z <= 87) return 0.34;
  // Police Station paved pad
  if (x >= 80 && x <= 116 && z >= 91 && z <= 125) return 0.24;
  // City Gymnasium parking courtyard
  if (x >= 30 && x <= 62 && z >= 78 && z <= 134) return 0.32;
  // City Pavilion slab
  if (x >= -38 && x <= -10 && z >= 73 && z <= 95) return 0.5;
  // Multi-Court slab
  if (x >= -8 && x <= 16 && z >= 74 && z <= 102) return 0.36;
  // Pilot Elementary School Campus & Athletic Oval (z: 142..258)
  if (x >= -50 && x <= 126 && z >= 142 && z <= 258) {
    if (x >= 64 && x <= 108 && z >= 166 && z <= 258) return 0.35;
    return 0.32;
  }
  // Central Mindanao Colleges (CMC) Campus courtyard
  if (x >= 35 && x <= 101 && z >= -157 && z <= -71) return 0.28;

  return 0.14;
}

export const RENDER_LAYERS = {
  DEFAULT: 0,
  CHARACTERS: 1,
  ATTACK_FX: 2,
} as const;
