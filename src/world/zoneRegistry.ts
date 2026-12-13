/** @file Typed biome metadata registry for hub-and-spoke world layout. */

/** Key type for identifying biomes in the hub-and-spoke world layout. */
export type BiomeKey = 'plaza' | 'verdant_ruins' | 'ashfall_caldera' | 'frostspire_ridge';

/** Color palette for a biome, expressed as CSS-friendly hex strings. */
export type BiomePalette = {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
};

/** Ambient light settings for a biome, affecting visual mood and visibility. */
export type BiomeLighting = {
  /** Global ambient color hex (e.g. '#4A90E2'). */
  ambientColor: string;
  /** Intensity factor, 0.0 (dark) to 1.0 (bright). */
  intensity: number;
  /** Whether dynamic lighting (e.g. moving shadows) is enabled. */
  dynamic: boolean;
};

/** Enemy level range for a biome, used for scaling encounters. */
export type EnemyLevelRange = {
  /** Minimum enemy level appropriate for this biome. */
  min: number;
  /** Maximum enemy level appropriate for this biome. */
  max: number;
};

/** Full typed metadata for a single biome zone. */
export interface ZoneMetadata {
  /** Unique biome identifier. */
  key: BiomeKey;
  /** Human-readable name. */
  name: string;
  /** Color palette governing UI and rendering. */
  palette: BiomePalette;
  /** Ambient lighting configuration. */
  lighting: BiomeLighting;
  /** Enemy level range for this biome. */
  enemyLevelRange: EnemyLevelRange;
  /** Whether this zone is initially unlocked. */
  isUnlocked: boolean;
}

const biomePalettes: Record<BiomeKey, BiomePalette> = {
  plaza: {
    primary: '#FFEAA7',
    secondary: '#DCDCAA',
    accent: '#EDA88B',
    background: '#1E3A8A',
  },
  verdant_ruins: {
    primary: '#A3E4D7',
    secondary: '#84CC16',
    accent: '#FFB90F',
    background: '#0F766E',
  },
  ashfall_caldera: {
    primary: '#F687B3',
    secondary: '#FBBF24',
    accent: '#38BDF8',
    background: '#92400E',
  },
  frostspire_ridge: {
    primary: '#BFDBFE',
    secondary: '#93C5FD',
    accent: '#F87171',
    background: '#1E293B',
  },
};

const biomeLighting: Record<BiomeKey, BiomeLighting> = {
  plaza: {
    ambientColor: '#FACC15',
    intensity: 0.8,
    dynamic: true,
  },
  verdant_ruins: {
    ambientColor: '#22C55E',
    intensity: 0.9,
    dynamic: false,
  },
  ashfall_caldera: {
    ambientColor: '#F97316',
    intensity: 0.7,
    dynamic: true,
  },
  frostspire_ridge: {
    ambientColor: '#64748B',
    intensity: 0.5,
    dynamic: false,
  },
};

const biomeEnemyRanges: Record<BiomeKey, EnemyLevelRange> = {
  plaza: { min: 1, max: 10 },
  verdant_ruins: { min: 5, max: 20 },
  ashfall_caldera: { min: 15, max: 30 },
  frostspire_ridge: { min: 25, max: 45 },
};

const defaultZoneMetadata: Record<BiomeKey, ZoneMetadata> = {
  plaza: {
    key: 'plaza',
    name: 'Plaza',
    palette: biomePalettes.plaza,
    lighting: biomeLighting.plaza,
    enemyLevelRange: biomeEnemyRanges.plaza,
    isUnlocked: true,
  },
  verdant_ruins: {
    key: 'verdant_ruins',
    name: 'Verdant Ruins',
    palette: biomePalettes.verdant_ruins,
    lighting: biomeLighting.verdant_ruins,
    enemyLevelRange: biomeEnemyRanges.verdant_ruins,
    isUnlocked: false,
  },
  ashfall_caldera: {
    key: 'ashfall_caldera',
    name: 'Ashfall Caldera',
    palette: biomePalettes.ashfall_caldera,
    lighting: biomeLighting.ashfall_caldera,
    enemyLevelRange: biomeEnemyRanges.ashfall_caldera,
    isUnlocked: false,
  },
  frostspire_ridge: {
    key: 'frostspire_ridge',
    name: 'Frostspire Ridge',
    palette: biomePalettes.frostspire_ridge,
    lighting: biomeLighting.frostspire_ridge,
    enemyLevelRange: biomeEnemyRanges.frostspire_ridge,
    isUnlocked: false,
  },
};

/** Registry of all biome zones with typed metadata. */
export const zoneRegistry: Record<BiomeKey, ZoneMetadata> = {
  ...defaultZoneMetadata,
};

/** Looks up zone metadata by biome key. */
export function getZoneMetadata(key: BiomeKey): ZoneMetadata | undefined {
  if (!Object.prototype.hasOwnProperty.call(zoneRegistry, key)) {
    return undefined;
  }
  return zoneRegistry[key];
}

/** Checks whether a biome key is currently unlocked. */
export function isBiomeUnlocked(key: BiomeKey): boolean {
  const metadata = getZoneMetadata(key);
  return metadata?.isUnlocked ?? false;
}

/** Unlocks a biome zone. */
export function unlockBiome(key: BiomeKey): void {
  if (!Object.prototype.hasOwnProperty.call(zoneRegistry, key)) {
    throw new Error(`Invalid biome key: ${key}`);
  }
  zoneRegistry[key].isUnlocked = true;
}

/** Returns a list of currently unlocked biome keys. */
export function getUnlockedBiomes(): BiomeKey[] {
  return (Object.keys(zoneRegistry) as BiomeKey[]).filter(isBiomeUnlocked);
}

/** Validates that all zone metadata invariants hold. */
export function validateZoneRegistry(): void {
  for (const [key, metadata] of Object.entries(zoneRegistry)) {
    if (!['plaza', 'verdant_ruins', 'ashfall_caldera', 'frostspire_ridge'].includes(key)) {
      throw new Error(`Unexpected biome key in registry: ${key}`);
    }
    if (metadata.enemyLevelRange.min > metadata.enemyLevelRange.max) {
      throw new Error(
        `Biome ${key}: min level ${metadata.enemyLevelRange.min} exceeds max ${metadata.enemyLevelRange.max}`
      );
    }
    if (metadata.lighting.intensity < 0 || metadata.lighting.intensity > 1) {
      throw new Error(
        `Biome ${key}: lighting intensity must be between 0.0 and 1.0`
      );
    }
  }
}
