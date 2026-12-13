/** @file Coop boss scaling for multiplayer raids.
 *  Provides HP and poise scale factors based on player count (1–4). */

export interface CoopBossScale {
  /** Multiplier applied to the boss's maximum HP. */
  hpScale: number;
  /** Multiplier applied to the boss's poise stat. */
  poiseScale: number;
}

/**
 * Returns the HP and poise scale for the given player count.
 * @throws {Error} If `playerCount` is outside the valid range of 1–4.
 */
export function getCoopBossScale(playerCount: number): CoopBossScale {
  if (playerCount < 1 || playerCount > 4) {
    throw new Error(
      `Coop scaling: playerCount must be between 1 and 4, got ${playerCount}`
    );
  }

  const hpScales: Record<number, number> = {
    1: 1.0,
    2: 1.7,
    3: 2.4,
    4: 3.0,
  };

  const poiseScales: Record<number, number> = {
    1: 1.0,
    2: 1.4,
    3: 1.8,
    4: 2.2,
  };

  return {
    hpScale: hpScales[playerCount],
    poiseScale: poiseScales[playerCount],
  };
}

/** Validates that a player count is within the supported coop range. */
export function isValidCoopPlayerCount(
  count: number
): count is 1 | 2 | 3 | 4 {
  return count >= 1 && count <= 4;
}
