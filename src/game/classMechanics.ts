import { CharacterClassId } from './characterMovesets';
import { MOVESETS_V2 } from './movesetsV2';
import {
  CLASS_ARCHER,
  CLASS_ASSASSIN,
  CLASS_BERSERKER,
  CLASS_CASTER,
  CLASS_LANCER,
  CLASS_RIDER,
  CLASS_SABER,
  wasmKernels,
} from './wasmKernels';

const CLASS_ID_CODE: Record<CharacterClassId, number> = {
  saber: CLASS_SABER,
  archer: CLASS_ARCHER,
  lancer: CLASS_LANCER,
  rider: CLASS_RIDER,
  caster: CLASS_CASTER,
  assassin: CLASS_ASSASSIN,
  berserker: CLASS_BERSERKER,
};

export interface ClassResourceState {
  stacks: number;
  maxStacks: number;
  timer: number;
  label: string;
}

export function createClassResourceState(classId: CharacterClassId): ClassResourceState {
  return {
    stacks: 0,
    maxStacks: MOVESETS_V2[classId]?.sigilMax ?? 7,
    timer: 0,
    label: classId === 'saber' ? 'Aegis Sigils' : 'Sigils',
  };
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
  wasmKernels.computeClassDamageMult(
    CLASS_ID_CODE[classId],
    resource.stacks,
    resource.maxStacks,
    opts.distanceToTarget,
    opts.playerHpRatio,
    opts.targetHpRatio,
    opts.isMoving ? 1 : 0
  );
  return {
    multiplier: wasmKernels.cScratchF[0],
    isSpecialTrigger: wasmKernels.cScratchI[0] !== 0,
  };
}
