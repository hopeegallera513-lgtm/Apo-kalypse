/** @file Pure-TS puzzle state object with activation tracking and hit handling. */

export type PuzzleElement = 'pyro' | 'hydro' | 'volt' | 'cryo' | 'terra' | 'flora';

/** Callback invoked when a puzzle element is hit/interacted with. */
export type OnHitCallback = (element: PuzzleElement) => void;

/** Core puzzle state object with activation tracking and hit handling. */
export interface PuzzleObject {
  /** The element required to activate this puzzle. */
  requiredElement: PuzzleElement;

  /** Whether the puzzle is currently activated. */
  isActivated: boolean;

  /** Triggered when the puzzle element is hit/interacted with. */
  onHit: OnHitCallback;

  /** Attempts to hit/activate the puzzle element.
   *  @returns true if the hit was valid and changed state, false otherwise.
   */
  tryHit(element: PuzzleElement): boolean;
}

/** Creates a new PuzzleObject instance with the given required element. */
export function createPuzzleObject(
  requiredElement: PuzzleElement
): PuzzleObject {
  const puzzle: PuzzleObject = {
    requiredElement,
    isActivated: false,
    onHit: (element: PuzzleElement): void => {
      if (element === requiredElement) {
        puzzle.isActivated = true;
      }
    },
    tryHit: (element: PuzzleElement): boolean => {
      if (element === requiredElement) {
        puzzle.isActivated = true;
        return true;
      }
      return false;
    },
  };

  return puzzle;
}

/** Validates that a puzzle object conforms to expected invariants. */
export function validatePuzzleObject(
  puzzle: PuzzleObject
): puzzle is PuzzleObject & { requiredElement: PuzzleElement; isActivated: boolean } {
  if (!puzzle) {
    throw new Error('Puzzle object is null/undefined');
  }
  if (typeof puzzle.requiredElement === 'undefined') {
    throw new Error('PuzzleObject missing requiredElement');
  }
  if (typeof puzzle.isActivated !== 'boolean') {
    throw new Error('PuzzleObject isActivated must be a boolean');
  }
  if (typeof puzzle.onHit !== 'function') {
    throw new Error('PuzzleObject missing onHit callback');
  }
  if (typeof puzzle.tryHit !== 'function') {
    throw new Error('PuzzleObject missing tryHit method');
  }
  return true;
}
