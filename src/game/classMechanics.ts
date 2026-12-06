import { CharacterClassId } from './characterMovesets';

export interface ClassResourceState {
  stacks: number;
  maxStacks: number;
  timer: number;
  label: string;
}

export function createClassResourceState(classId: CharacterClassId): ClassResourceState {
  switch (classId) {
    case 'saber':
      return { stacks: 0, maxStacks: 5, timer: 0, label: 'Resolve' };
    case 'archer':
      return { stacks: 0, maxStacks: 3, timer: 0, label: 'Focus' };
    case 'lancer':
      return { stacks: 0, maxStacks: 4, timer: 0, label: 'Momentum' };
    case 'rider':
      return { stacks: 0, maxStacks: 5, timer: 0, label: 'Drift' };
    case 'caster':
      return { stacks: 0, maxStacks: 3, timer: 0, label: 'Sigils' };
    case 'assassin':
      return { stacks: 0, maxStacks: 1, timer: 0, label: 'Shadow Veil' };
    case 'berserker':
      return { stacks: 0, maxStacks: 5, timer: 0, label: 'Bloodlust' };
  }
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
  switch (classId) {
    case 'saber': {
      // Resolve stacks grant +6% damage per stack (up to +30%)
      const mult = 1 + resource.stacks * 0.06;
      return { multiplier: mult, isSpecialTrigger: resource.stacks >= resource.maxStacks };
    }
    case 'archer': {
      // Optimal range (>7m) grants up to +35% damage; 3rd Focus stack triggers pierce bonus
      const rangeBonus = opts.distanceToTarget > 7 ? Math.min(0.35, (opts.distanceToTarget - 7) * 0.05) : 0;
      const focusBonus = resource.stacks >= resource.maxStacks ? 0.25 : 0;
      return {
        multiplier: 1 + rangeBonus + focusBonus,
        isSpecialTrigger: resource.stacks >= resource.maxStacks,
      };
    }
    case 'lancer': {
      // Momentum stacks from movement/dash grant up to +32% thrust damage
      const mult = 1 + resource.stacks * 0.08 + (opts.isMoving ? 0.06 : 0);
      return { multiplier: mult, isSpecialTrigger: resource.stacks >= 3 };
    }
    case 'rider': {
      // Drift charge grants up to +30% impact damage
      const mult = 1 + resource.stacks * 0.06;
      return { multiplier: mult, isSpecialTrigger: resource.stacks >= resource.maxStacks };
    }
    case 'caster': {
      // 3 Arcane Sigils trigger Mana Detonation (+40% AoE burst)
      const isDetonate = resource.stacks >= resource.maxStacks;
      return { multiplier: isDetonate ? 1.4 : 1 + resource.stacks * 0.05, isSpecialTrigger: isDetonate };
    }
    case 'assassin': {
      // Shadow Veil or Execute (<35% target HP) grants +50% crit burst
      const isExecute = opts.targetHpRatio <= 0.35 || resource.timer > 0;
      return { multiplier: isExecute ? 1.5 : 1.0, isSpecialTrigger: isExecute };
    }
    case 'berserker': {
      // Missing HP fuels Bloodlust up to +45% damage
      const missingHp = Math.max(0, 1 - opts.playerHpRatio);
      const mult = 1 + missingHp * 0.45;
      return { multiplier: mult, isSpecialTrigger: missingHp >= 0.5 };
    }
  }
}
