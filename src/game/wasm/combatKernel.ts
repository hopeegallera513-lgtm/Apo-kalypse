/**
 * System 3: Combat & Damage Calculations WASM Kernel
 * Mirrors `rust-kernels/src/combat.rs` 1:1 in shared 8-page WebAssembly linear memory.
 */

import {
  F32,
  fc,
  I32,
  ic,
  MAX_WASM_ZOMBIES,
  memOp,
  OFF_C_HIT_DIR_X,
  OFF_C_HIT_DIR_Z,
  OFF_C_HIT_IDX,
  OFF_C_SCRATCH_F,
  OFF_C_SCRATCH_I,
  OFF_Z_HP,
  OFF_Z_RAD,
  OFF_Z_X,
  OFF_Z_Z,
  OP,
  VOID,
} from './arena';
import { ZSTATE_CHARGE, ZSTATE_CHASE, ZSTATE_STAGGERED, ZSTATE_WINDUP } from './aiKernel';

export const CLASS_SABER = 0;
export const CLASS_ARCHER = 1;
export const CLASS_LANCER = 2;
export const CLASS_RIDER = 3;
export const CLASS_CASTER = 4;
export const CLASS_ASSASSIN = 5;
export const CLASS_BERSERKER = 6;

const ENEMY_FLAT_DEFENSE = 20.0;

/**
 * Fn 16: computeClassDamageMult(classId, stacks, maxStacks, dist, playerHpRatio, targetHpRatio, isMoving) -> void
 * Writes mult -> cScratchF[0], isSpecial -> cScratchI[0].
 * Locals: 7: ratio(f32), 8: mult(f32), 9: special(i32), 10: tmp(f32)
 */
export function buildComputeClassDamageMultBody(): { locals: Array<[number, number]>; body: number[] } {
  const b: number[] = [];
  const p = (...x: number[]) => b.push(...x);

  // ratio = min(1.0, stacks / max(1.0, maxStacks))
  p(OP.lGet, 1, OP.lGet, 2, ...fc(1.0), OP.fMax, OP.fDiv, ...fc(1.0), OP.fMin, OP.lSet, 7);

  // if classId == 0 (saber)
  p(OP.lGet, 0, ...ic(CLASS_SABER), OP.iEq, OP.if, VOID);
  p(...fc(1.0), OP.lGet, 7, ...fc(0.3), OP.fMul, OP.fAdd, OP.lSet, 8);
  p(OP.lGet, 1, OP.lGet, 2, OP.fGe, OP.lSet, 9);
  p(OP.else);
  // else if classId == 1 (archer)
  p(OP.lGet, 0, ...ic(CLASS_ARCHER), OP.iEq, OP.if, VOID);
  p(...fc(0.0), OP.lSet, 10);
  p(OP.lGet, 3, ...fc(7.0), OP.fGt, OP.if, VOID);
  p(OP.lGet, 3, ...fc(7.0), OP.fSub, ...fc(0.04), OP.fMul, ...fc(0.25), OP.fMin, OP.lSet, 10);
  p(OP.end);
  p(...fc(1.0), OP.lGet, 10, OP.fAdd, OP.lGet, 7, ...fc(0.22), OP.fMul, OP.fAdd, OP.lSet, 8);
  p(OP.lGet, 1, OP.lGet, 2, OP.fGe, OP.lSet, 9);
  p(OP.else);
  // else if classId == 2 (lancer)
  p(OP.lGet, 0, ...ic(CLASS_LANCER), OP.iEq, OP.if, VOID);
  p(...fc(1.0), OP.lGet, 7, ...fc(0.28), OP.fMul, OP.fAdd);
  p(OP.lGet, 6, OP.if, F32, ...fc(0.06), OP.else, ...fc(0.0), OP.end, OP.fAdd, OP.lSet, 8);
  p(OP.lGet, 1, ...fc(5.0), OP.fGe, OP.lSet, 9);
  p(OP.else);
  // else if classId == 3 (rider)
  p(OP.lGet, 0, ...ic(CLASS_RIDER), OP.iEq, OP.if, VOID);
  p(...fc(1.0), OP.lGet, 7, ...fc(0.28), OP.fMul, OP.fAdd);
  p(OP.lGet, 6, OP.if, F32, ...fc(0.08), OP.else, ...fc(0.0), OP.end, OP.fAdd, OP.lSet, 8);
  p(OP.lGet, 1, OP.lGet, 2, OP.fGe, OP.lSet, 9);
  p(OP.else);
  // else if classId == 4 (caster)
  p(OP.lGet, 0, ...ic(CLASS_CASTER), OP.iEq, OP.if, VOID);
  p(...fc(1.0), OP.lGet, 7, ...fc(0.3), OP.fMul, OP.fAdd, OP.lSet, 8);
  p(OP.lGet, 1, OP.lGet, 2, OP.fGe, OP.lSet, 9);
  p(OP.else);
  // else if classId == 5 (assassin)
  p(OP.lGet, 0, ...ic(CLASS_ASSASSIN), OP.iEq, OP.if, VOID);
  p(OP.lGet, 5, ...fc(0.3), OP.fLe, OP.if, VOID);
  p(...fc(1.35), OP.lSet, 8, ...ic(1), OP.lSet, 9);
  p(OP.else);
  p(...fc(1.0), OP.lGet, 7, ...fc(0.18), OP.fMul, OP.fAdd, OP.lSet, 8, ...ic(0), OP.lSet, 9);
  p(OP.end);
  p(OP.else);
  // berserker (6)
  p(...fc(1.0), OP.lGet, 4, OP.fSub, ...fc(0.0), OP.fMax, OP.lSet, 10);
  p(...fc(1.0), OP.lGet, 10, ...fc(0.65), OP.fMul, OP.fAdd, OP.lSet, 8);
  p(OP.lGet, 10, ...fc(0.5), OP.fGe, OP.lSet, 9);
  p(OP.end, OP.end, OP.end, OP.end, OP.end, OP.end);

  p(...ic(OFF_C_SCRATCH_F), OP.lGet, 8, ...memOp(OP.fStore, 0));
  p(...ic(OFF_C_SCRATCH_I), OP.lGet, 9, ...memOp(OP.iStore, 0));

  return {
    locals: [
      [2, F32], // 7: ratio, 8: mult
      [1, I32], // 9: special
      [1, F32], // 10: tmp
    ],
    body: b,
  };
}

/**
 * Fn 17: computeDamageAndStagger(
 *   0: rawDmg(f32), 1: staggerAmt(f32), 2: kbDirX(f32), 3: kbDirZ(f32), 4: kbForce(f32),
 *   5: curState(i32), 6: curHp(f32), 7: curStagger(f32), 8: maxStagger(f32), 9: isHeavyArmored(i32)
 * ) -> i32 (dmg)
 *
 * Locals:
 *  10: isBroken(i32), 11: dmg(i32), 12: newState(i32), 13: poiseBroken(i32), 14: interrupted(i32)
 *  15: newHp(f32), 16: newStagger(f32), 17: kbResist(f32), 18: kb(f32), 19: kbX(f32), 20: kbZ(f32)
 */
export function buildComputeDamageAndStaggerBody(): { locals: Array<[number, number]>; body: number[] } {
  const b: number[] = [];
  const p = (...x: number[]) => b.push(...x);

  // isBroken = (curState == ZSTATE_STAGGERED)
  p(OP.lGet, 5, ...ic(ZSTATE_STAGGERED), OP.iEq, OP.lSet, 10);
  // dmg = max(1, i32(floor(rawDmg * (isBroken ? 1.35 : 1.0) - 20.0 + 0.5)))
  p(OP.lGet, 0);
  p(OP.lGet, 10, OP.if, F32, ...fc(1.35), OP.else, ...fc(1.0), OP.end);
  p(OP.fMul, ...fc(ENEMY_FLAT_DEFENSE), OP.fSub, ...fc(0.5), OP.fAdd, OP.fFloor, OP.iTruncFS, OP.lSet, 11);
  p(OP.lGet, 11, ...ic(1), OP.iLtS, OP.if, VOID, ...ic(1), OP.lSet, 11, OP.end);

  // newHp = curHp - f32(dmg)
  p(OP.lGet, 6, OP.lGet, 11, OP.fConvertIS, OP.fSub, OP.lSet, 15);
  p(OP.lGet, 7, OP.lSet, 16);
  p(OP.lGet, 5, OP.lSet, 12);
  p(...ic(0), OP.lSet, 13, ...ic(0), OP.lSet, 14);

  // if !isBroken && newHp > 0
  p(OP.lGet, 10, OP.iEqz, OP.lGet, 15, ...fc(0.0), OP.fGt, OP.iAnd, OP.if, VOID);
  p(OP.lGet, 16, OP.lGet, 1, OP.fAdd, OP.lSet, 16);
  p(OP.lGet, 16, OP.lGet, 8, OP.fGe, OP.if, VOID);
  p(OP.lGet, 8, OP.lSet, 16);
  p(...ic(ZSTATE_STAGGERED), OP.lSet, 12);
  p(...ic(1), OP.lSet, 13);
  p(OP.else);
  p(
    OP.lGet, 9, OP.iEqz,
    OP.lGet, 5, ...ic(ZSTATE_WINDUP), OP.iEq,
    OP.iAnd, OP.if, VOID
  );
  p(...ic(ZSTATE_CHASE), OP.lSet, 12);
  p(...ic(1), OP.lSet, 14);
  p(OP.end);
  p(OP.end);
  p(OP.end);

  // kbResist
  p(OP.lGet, 12, ...ic(ZSTATE_STAGGERED), OP.iEq, OP.if, VOID);
  p(...fc(1.6), OP.lSet, 17);
  p(OP.else);
  p(OP.lGet, 9, OP.if, VOID);
  p(
    OP.lGet, 12, ...ic(ZSTATE_WINDUP), OP.iEq,
    OP.lGet, 12, ...ic(ZSTATE_CHARGE), OP.iEq,
    OP.iOr, OP.if, VOID, ...fc(0.12), OP.lSet, 17,
    OP.else, ...fc(0.48), OP.lSet, 17, OP.end
  );
  p(OP.else);
  p(...fc(1.35), OP.lSet, 17);
  p(OP.end);
  p(OP.end);

  // kb = kbForce * kbResist
  p(OP.lGet, 4, OP.lGet, 17, OP.fMul, OP.lSet, 18);
  p(...fc(0.0), OP.lSet, 19, ...fc(0.0), OP.lSet, 20);
  p(OP.lGet, 18, ...fc(0.02), OP.fGt, OP.if, VOID);
  p(OP.lGet, 2, OP.lGet, 18, OP.fMul, OP.lSet, 19);
  p(OP.lGet, 3, OP.lGet, 18, OP.fMul, OP.lSet, 20);
  p(OP.end);

  // Store scratch outputs
  p(...ic(OFF_C_SCRATCH_F), OP.lGet, 15, ...memOp(OP.fStore, 0));
  p(...ic(OFF_C_SCRATCH_F + 4), OP.lGet, 16, ...memOp(OP.fStore, 0));
  p(...ic(OFF_C_SCRATCH_F + 8), OP.lGet, 19, ...memOp(OP.fStore, 0));
  p(...ic(OFF_C_SCRATCH_F + 12), OP.lGet, 20, ...memOp(OP.fStore, 0));
  p(...ic(OFF_C_SCRATCH_F + 16), OP.lGet, 18, ...memOp(OP.fStore, 0));
  p(...ic(OFF_C_SCRATCH_I), OP.lGet, 12, ...memOp(OP.iStore, 0));
  p(...ic(OFF_C_SCRATCH_I + 4), OP.lGet, 13, ...memOp(OP.iStore, 0));
  p(...ic(OFF_C_SCRATCH_I + 8), OP.lGet, 14, ...memOp(OP.iStore, 0));

  p(OP.lGet, 11);

  return {
    locals: [
      [5, I32], // 10..14
      [6, F32], // 15..20
    ],
    body: b,
  };
}

/**
 * Fn 18: computePlayerDamageTaken(amount, modsDmgTaken, statsDmgTakenMult, def) -> i32
 */
export function buildComputePlayerDamageTakenBody(): { locals: Array<[number, number]>; body: number[] } {
  const b: number[] = [];
  const p = (...x: number[]) => b.push(...x);

  p(
    OP.lGet, 0, OP.lGet, 1, OP.fMul, OP.lGet, 2, OP.fMul,
    ...fc(100.0), ...fc(100.0), OP.lGet, 3, OP.fAdd, OP.fDiv, OP.fMul,
    ...fc(0.5), OP.fAdd, OP.fFloor, OP.iTruncFS,
    OP.lTee, 4,
    ...ic(1), OP.iLtS, OP.if, VOID, ...ic(1), OP.lSet, 4, OP.end,
    OP.lGet, 4
  );

  return { locals: [[1, I32]], body: b };
}

/**
 * Fn 19: evaluateMeleeArcHits(count, px, pz, faceX, faceZ, range, arcCos) -> i32 (hitCount)
 * Locals: 7: n(i32), 8: i(i32), 9: hits(i32), 10: off(i32), 11: inArc(i32)
 *         12: dx(f32), 13: dz(f32), 14: dist(f32), 15: dirX(f32), 16: dirZ(f32)
 */
export function buildEvaluateMeleeArcHitsBody(): { locals: Array<[number, number]>; body: number[] } {
  const b: number[] = [];
  const p = (...x: number[]) => b.push(...x);

  // n = clamp(count, 0, MAX_WASM_ZOMBIES)
  p(OP.lGet, 0, ...ic(0), OP.iLtS, OP.if, VOID, ...ic(0), OP.lSet, 7, OP.else, OP.lGet, 0, OP.lSet, 7, OP.end);
  p(OP.lGet, 7, ...ic(MAX_WASM_ZOMBIES), OP.iGtS, OP.if, VOID, ...ic(MAX_WASM_ZOMBIES), OP.lSet, 7, OP.end);

  p(...ic(0), OP.lSet, 9);
  p(OP.lGet, 7, ...ic(1), OP.iSub, OP.lSet, 8);

  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 8, ...ic(0), OP.iLtS, OP.brIf, 1);

  p(OP.lGet, 8, ...ic(2), OP.iShl, OP.lSet, 10);
  // dx = zX[i] - px, dz = zZ[i] - pz
  p(OP.lGet, 10, ...memOp(OP.fLoad, OFF_Z_X), OP.lGet, 1, OP.fSub, OP.lSet, 12);
  p(OP.lGet, 10, ...memOp(OP.fLoad, OFF_Z_Z), OP.lGet, 2, OP.fSub, OP.lSet, 13);
  // dist = sqrt(dx*dx + dz*dz)
  p(OP.lGet, 12, OP.lGet, 12, OP.fMul, OP.lGet, 13, OP.lGet, 13, OP.fMul, OP.fAdd, OP.fSqrt, OP.lSet, 14);

  // if dist <= range + zRad[i]
  p(OP.lGet, 14, OP.lGet, 5, OP.lGet, 10, ...memOp(OP.fLoad, OFF_Z_RAD), OP.fAdd, OP.fLe, OP.if, VOID);
  p(OP.lGet, 12, OP.lSet, 15, OP.lGet, 13, OP.lSet, 16, ...ic(1), OP.lSet, 11);
  p(OP.lGet, 14, ...fc(0.05), OP.fGt, OP.if, VOID);
  p(OP.lGet, 12, OP.lGet, 14, OP.fDiv, OP.lSet, 15);
  p(OP.lGet, 13, OP.lGet, 14, OP.fDiv, OP.lSet, 16);
  // if dot < arcCos && dist > 1.8 -> inArc = 0
  p(
    OP.lGet, 15, OP.lGet, 3, OP.fMul, OP.lGet, 16, OP.lGet, 4, OP.fMul, OP.fAdd,
    OP.lGet, 6, OP.fLt,
    OP.lGet, 14, ...fc(1.8), OP.fGt,
    OP.iAnd, OP.if, VOID, ...ic(0), OP.lSet, 11, OP.end
  );
  p(OP.end);

  p(OP.lGet, 11, OP.if, VOID);
  p(OP.lGet, 9, ...ic(2), OP.iShl, OP.lTee, 10, OP.lGet, 8, ...memOp(OP.iStore, OFF_C_HIT_IDX));
  p(OP.lGet, 10, OP.lGet, 15, ...memOp(OP.fStore, OFF_C_HIT_DIR_X));
  p(OP.lGet, 10, OP.lGet, 16, ...memOp(OP.fStore, OFF_C_HIT_DIR_Z));
  p(OP.lGet, 9, ...ic(1), OP.iAdd, OP.lSet, 9);
  p(OP.end);
  p(OP.end);

  p(OP.lGet, 8, ...ic(1), OP.iSub, OP.lSet, 8, OP.br, 0);
  p(OP.end, OP.end);

  p(OP.lGet, 9);

  return {
    locals: [
      [5, I32], // 7..11
      [5, F32], // 12..16
    ],
    body: b,
  };
}

/**
 * Fn 20: findNearestChainTarget(count, srcIdx, srcX, srcZ, maxRangeSq) -> i32
 * Locals: 5: n(i32), 6: i(i32), 7: bestIdx(i32), 8: off(i32)
 *         9: bestDSq(f32), 10: dx(f32), 11: dz(f32), 12: dSq(f32)
 */
export function buildFindNearestChainTargetBody(): { locals: Array<[number, number]>; body: number[] } {
  const b: number[] = [];
  const p = (...x: number[]) => b.push(...x);

  p(OP.lGet, 0, ...ic(0), OP.iLtS, OP.if, VOID, ...ic(0), OP.lSet, 5, OP.else, OP.lGet, 0, OP.lSet, 5, OP.end);
  p(OP.lGet, 5, ...ic(MAX_WASM_ZOMBIES), OP.iGtS, OP.if, VOID, ...ic(MAX_WASM_ZOMBIES), OP.lSet, 5, OP.end);

  p(...ic(-1), OP.lSet, 7);
  p(OP.lGet, 4, OP.lSet, 9);
  p(...ic(0), OP.lSet, 6);

  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 6, OP.lGet, 5, OP.iGeS, OP.brIf, 1);

  p(OP.lGet, 6, OP.lGet, 1, OP.iNe, OP.if, VOID);
  p(OP.lGet, 6, ...ic(2), OP.iShl, OP.lSet, 8);
  p(OP.lGet, 8, ...memOp(OP.fLoad, OFF_Z_HP), ...fc(0.0), OP.fGt, OP.if, VOID);
  p(OP.lGet, 8, ...memOp(OP.fLoad, OFF_Z_X), OP.lGet, 2, OP.fSub, OP.lSet, 10);
  p(OP.lGet, 8, ...memOp(OP.fLoad, OFF_Z_Z), OP.lGet, 3, OP.fSub, OP.lSet, 11);
  p(OP.lGet, 10, OP.lGet, 10, OP.fMul, OP.lGet, 11, OP.lGet, 11, OP.fMul, OP.fAdd, OP.lSet, 12);
  p(OP.lGet, 12, OP.lGet, 9, OP.fLt, OP.if, VOID);
  p(OP.lGet, 12, OP.lSet, 9);
  p(OP.lGet, 6, OP.lSet, 7);
  p(OP.end);
  p(OP.end);
  p(OP.end);

  p(OP.lGet, 6, ...ic(1), OP.iAdd, OP.lSet, 6, OP.br, 0);
  p(OP.end, OP.end);

  p(OP.lGet, 7);

  return {
    locals: [
      [4, I32], // 5..8
      [4, F32], // 9..12
    ],
    body: b,
  };
}

/**
 * Fn 21: getComboTierIndex(combo: i32) -> i32
 */
export function buildGetComboTierIndexBody(): { locals: Array<[number, number]>; body: number[] } {
  const b: number[] = [];
  const p = (...x: number[]) => b.push(...x);

  p(OP.lGet, 0, ...ic(25), OP.iGeS, OP.if, I32, ...ic(5), OP.else);
  p(OP.lGet, 0, ...ic(16), OP.iGeS, OP.if, I32, ...ic(4), OP.else);
  p(OP.lGet, 0, ...ic(10), OP.iGeS, OP.if, I32, ...ic(3), OP.else);
  p(OP.lGet, 0, ...ic(6), OP.iGeS, OP.if, I32, ...ic(2), OP.else);
  p(OP.lGet, 0, ...ic(3), OP.iGeS, OP.if, I32, ...ic(1), OP.else, ...ic(0), OP.end);
  p(OP.end, OP.end, OP.end, OP.end);

  return { locals: [], body: b };
}

// --- Pure-TS Fallbacks (identical semantics) ---

export interface CombatArenaViews {
  zX: Float32Array;
  zZ: Float32Array;
  zRad: Float32Array;
  zHp: Float32Array;
  cHitIdx: Int32Array;
  cHitDirX: Float32Array;
  cHitDirZ: Float32Array;
  cScratchF: Float32Array;
  cScratchI: Int32Array;
}

export function computeClassDamageMultFallback(
  v: CombatArenaViews,
  classId: number,
  stacks: number,
  maxStacks: number,
  dist: number,
  playerHpRatio: number,
  targetHpRatio: number,
  isMoving: number
): void {
  const ratio = Math.min(1, stacks / Math.max(1, maxStacks));
  let mult = 1;
  let special = 0;
  if (classId === CLASS_SABER) {
    mult = 1 + ratio * 0.3;
    special = stacks >= maxStacks ? 1 : 0;
  } else if (classId === CLASS_ARCHER) {
    const rangeBonus = dist > 7 ? Math.min(0.25, (dist - 7) * 0.04) : 0;
    mult = 1 + rangeBonus + ratio * 0.22;
    special = stacks >= maxStacks ? 1 : 0;
  } else if (classId === CLASS_LANCER) {
    mult = 1 + ratio * 0.28 + (isMoving ? 0.06 : 0);
    special = stacks >= 5 ? 1 : 0;
  } else if (classId === CLASS_RIDER) {
    mult = 1 + ratio * 0.28 + (isMoving ? 0.08 : 0);
    special = stacks >= maxStacks ? 1 : 0;
  } else if (classId === CLASS_CASTER) {
    mult = 1 + ratio * 0.3;
    special = stacks >= maxStacks ? 1 : 0;
  } else if (classId === CLASS_ASSASSIN) {
    if (targetHpRatio <= 0.3) {
      mult = 1.35;
      special = 1;
    } else {
      mult = 1 + ratio * 0.18;
      special = 0;
    }
  } else {
    const missingHp = Math.max(0, 1 - playerHpRatio);
    mult = 1 + missingHp * 0.65;
    special = missingHp >= 0.5 ? 1 : 0;
  }
  v.cScratchF[0] = mult;
  v.cScratchI[0] = special;
}

export function computeDamageAndStaggerFallback(
  v: CombatArenaViews,
  rawDmg: number,
  staggerAmt: number,
  kbDirX: number,
  kbDirZ: number,
  kbForce: number,
  curState: number,
  curHp: number,
  curStagger: number,
  maxStagger: number,
  isHeavyArmored: number
): number {
  const isBroken = curState === ZSTATE_STAGGERED;
  const dmg = Math.max(1, Math.floor(rawDmg * (isBroken ? 1.35 : 1.0) - ENEMY_FLAT_DEFENSE + 0.5));
  const newHp = curHp - dmg;
  let newStagger = curStagger;
  let newState = curState;
  let poiseBroken = 0;
  let interrupted = 0;

  if (!isBroken && newHp > 0) {
    newStagger += staggerAmt;
    if (newStagger >= maxStagger) {
      newStagger = maxStagger;
      newState = ZSTATE_STAGGERED;
      poiseBroken = 1;
    } else if (isHeavyArmored === 0 && curState === ZSTATE_WINDUP) {
      newState = ZSTATE_CHASE;
      interrupted = 1;
    }
  }

  const kbResist =
    newState === ZSTATE_STAGGERED
      ? 1.6
      : isHeavyArmored !== 0
      ? newState === ZSTATE_WINDUP || newState === ZSTATE_CHARGE
        ? 0.12
        : 0.48
      : 1.35;
  const kb = kbForce * kbResist;
  const kbX = kb > 0.02 ? kbDirX * kb : 0;
  const kbZ = kb > 0.02 ? kbDirZ * kb : 0;

  v.cScratchF[0] = newHp;
  v.cScratchF[1] = newStagger;
  v.cScratchF[2] = kbX;
  v.cScratchF[3] = kbZ;
  v.cScratchF[4] = kb;
  v.cScratchI[0] = newState;
  v.cScratchI[1] = poiseBroken;
  v.cScratchI[2] = interrupted;
  return dmg;
}

export function computePlayerDamageTakenFallback(
  amount: number,
  modsDmgTaken: number,
  statsDmgTakenMult: number,
  def: number
): number {
  return Math.max(1, Math.floor(amount * modsDmgTaken * statsDmgTakenMult * (100 / (100 + def)) + 0.5));
}

export function evaluateMeleeArcHitsFallback(
  v: CombatArenaViews,
  count: number,
  px: number,
  pz: number,
  faceX: number,
  faceZ: number,
  range: number,
  arcCos: number
): number {
  const n = Math.min(Math.max(0, count | 0), MAX_WASM_ZOMBIES);
  let hits = 0;
  for (let i = n - 1; i >= 0; i--) {
    const dx = v.zX[i] - px;
    const dz = v.zZ[i] - pz;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist > range + v.zRad[i]) continue;
    let dirX = dx;
    let dirZ = dz;
    if (dist > 0.05) {
      dirX = dx / dist;
      dirZ = dz / dist;
      const dot = dirX * faceX + dirZ * faceZ;
      if (dot < arcCos && dist > 1.8) continue;
    }
    v.cHitIdx[hits] = i;
    v.cHitDirX[hits] = dirX;
    v.cHitDirZ[hits] = dirZ;
    hits++;
  }
  return hits;
}

export function findNearestChainTargetFallback(
  v: CombatArenaViews,
  count: number,
  srcIdx: number,
  srcX: number,
  srcZ: number,
  maxRangeSq: number
): number {
  const n = Math.min(Math.max(0, count | 0), MAX_WASM_ZOMBIES);
  let bestIdx = -1;
  let bestDSq = maxRangeSq;
  for (let i = 0; i < n; i++) {
    if (i === srcIdx || v.zHp[i] <= 0) continue;
    const dx = v.zX[i] - srcX;
    const dz = v.zZ[i] - srcZ;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDSq) {
      bestDSq = dSq;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function getComboTierIndexFallback(combo: number): number {
  if (combo >= 25) return 5;
  if (combo >= 16) return 4;
  if (combo >= 10) return 3;
  if (combo >= 6) return 2;
  if (combo >= 3) return 1;
  return 0;
}
