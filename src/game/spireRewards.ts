/** @file Spire reward tier calculation based on countdown timer progress.
 *  Determines gold / silver / bronze tier from time remaining. */

export type SpireTier = 'gold' | 'silver' | 'bronze';

/** Configuration thresholds as percentages of the total spire duration. */
export interface SpireTierConfig {
  /** Percentage of duration remaining to qualify for gold (0–1). */
  goldThresholdPercent?: number;
  /** Percentage of duration remaining to qualify for silver (0–1). */
  silverThresholdPercent?: number;
}

/**
 * Calculates the Spire tier based on how much time remains in a countdown.
 *
 * @param timeRemaining   Seconds remaining on the countdown clock.
 * @param duration        Total duration of the spire run, in seconds.
 * @param config          Optional thresholds; defaults to 75% gold / 50% silver.
 * @returns               The earned tier.
 * @throws {Error}        If gold threshold is not greater than silver threshold.
 */
export function calculateSpireTier(
  timeRemaining: number,
  duration: number,
  config: SpireTierConfig = {}
): SpireTier {
  const { goldThresholdPercent = 0.75, silverThresholdPercent = 0.5 } = config;

  if (goldThresholdPercent <= silverThresholdPercent) {
    throw new Error(
      'Spire tier config: goldThresholdPercent must be greater than silverThresholdPercent'
    );
  }

  if (duration <= 0) {
    throw new Error('Spire tier calc: duration must be a positive number');
  }

  const goldThreshold = duration * goldThresholdPercent;
  const silverThreshold = duration * silverThresholdPercent;

  if (timeRemaining >= goldThreshold) {
    return 'gold';
  }
  if (timeRemaining >= silverThreshold) {
    return 'silver';
  }
  return 'bronze';
}

/** Simple countdown timer that reports the current tier at any moment. */
export class SpireCountdownTimer {
  private readonly duration: number;
  private readonly config: SpireTierConfig;
  private elapsed: number = 0;

  constructor(duration: number, config: SpireTierConfig = {}) {
    if (duration <= 0) {
      throw new Error('SpireCountdownTimer: duration must be positive');
    }
    this.duration = duration;
    this.config = config;
  }

  /** Advance the timer by `seconds`. Returns the current tier. */
  advance(seconds: number): SpireTier {
    this.elapsed = Math.min(this.elapsed + seconds, this.duration);
    const timeRemaining = this.duration - this.elapsed;
    return calculateSpireTier(timeRemaining, this.duration, this.config);
  }

  /** Reset the timer to start and return the initial tier. */
  reset(): SpireTier {
    this.elapsed = 0;
    return this.advance(0);
  }

  /** Current time remaining in seconds. */
  getTimeRemaining(): number {
    return Math.max(this.duration - this.elapsed, 0);
  }
}
