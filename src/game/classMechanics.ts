import { CharacterClassId } from './characterMovesets';
import { SIGIL_MAX_COUNT } from './constants';

export interface ClassResourceState {
  stacks: number;
  maxStacks: number;
  timer: number;
  label: string;
}

export function createClassResourceState(_classId: CharacterClassId): ClassResourceState {
  return { stacks: 0, maxStacks: SIGIL_MAX_COUNT, timer: 0, label: 'Sigils' };
}

export function computeClassDamageMultiplier(
  classId: CharacterClassId,
  resource: ClassResourceState,
  opts: {
    distanceToTarget: number;
    playerHpRatio: number;
    targetHpRatio: number;
    isMoving: boolean;
  }
): { multiplier: number; isSpecialTrigger: boolean } {
  const ratio = Math.min(1, resource.stacks / Math.max(1, resource.maxStacks));
  switch (classId) {
    case 'saber': {
      // Sigils grant up to +30% sword resolve damage
      const mult = 1 + ratio * 0.3;
      return { multiplier: mult, isSpecialTrigger: resource.stacks >= resource.maxStacks };
    }
    case 'archer': {
      // Optimal range (>7m) grants up to +35% damage; high sigil focus grants up to +25%
      const rangeBonus = opts.distanceToTarget > 7 ? Math.min(0.35, (opts.distanceToTarget - 7) * 0.05) : 0;
      const focusBonus = ratio * 0.25;
      return {
        multiplier: 1 + rangeBonus + focusBonus,
        isSpecialTrigger: resource.stacks >= resource.maxStacks,
      };
    }
    case 'lancer': {
      // Sigils & movement grant up to +32% thrust momentum damage
      const mult = 1 + ratio * 0.32 + (opts.isMoving ? 0.06 : 0);
      return { multiplier: mult, isSpecialTrigger: resource.stacks >= 5 };
    }
    case 'rider': {
      // Sigils grant up to +30% impact damage
      const mult = 1 + ratio * 0.3;
      return { multiplier: mult, isSpecialTrigger: resource.stacks >= resource.maxStacks };
    }
    case 'caster': {
      // Arcane Sigils amplify spell potency up to +35%
      const mult = 1 + ratio * 0.35;
      return { multiplier: mult, isSpecialTrigger: resource.stacks >= resource.maxStacks };
    }
    case 'assassin': {
      // Execute (<35% target HP) or high sigils grants up to +50% crit burst
      const isExecute = opts.targetHpRatio <= 0.35;
      return { multiplier: isExecute ? 1.5 : 1 + ratio * 0.2, isSpecialTrigger: isExecute };
    }
    case 'berserker': {
      // Missing HP fuels Bloodlust up to +45% damage
      const missingHp = Math.max(0, 1 - opts.playerHpRatio);
      const mult = 1 + missingHp * 0.45;
      return { multiplier: mult, isSpecialTrigger: missingHp >= 0.5 };
    }
  }
}
