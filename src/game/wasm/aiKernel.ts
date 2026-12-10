import {
  encodeFuncBody,
  F32,
  fc,
  I32,
  ic,
  MAX_WASM_ZOMBIES,
  memOp,
  OFF_NAV_FLOW_X,
  OFF_NAV_FLOW_Z,
  OFF_NAV_META,
  OFF_NAV_META_F,
  OFF_Z_ACTION_OUT,
  OFF_Z_ATTACK_CD,
  OFF_Z_FLAGS,
  OFF_Z_FLANK_SIGN,
  OFF_Z_FLANK_SWITCH,
  OFF_Z_HP,
  OFF_Z_KIND,
  OFF_Z_LUNGE_X,
  OFF_Z_LUNGE_Z,
  OFF_Z_MAX_HP,
  OFF_Z_MOVE_SPD,
  OFF_Z_RAD,
  OFF_Z_RECOVERY_TIMER,
  OFF_Z_ROT_Y,
  OFF_Z_SPEED,
  OFF_Z_STAGGER_TIMER,
  OFF_Z_STATE,
  OFF_Z_TELEGRAPH_SCALE,
  OFF_Z_WAIL_BUFF_TIMER,
  OFF_Z_WANDER_ANGLE,
  OFF_Z_WANDER_TIMER,
  OFF_Z_WINDUP_TIMER,
  OFF_Z_X,
  OFF_Z_Z,
  OP,
  VOID,
} from './arena';

// Enum constants matching `rust-kernels/src/ai.rs` 1:1
export const ZKIND_SHAMBLER = 0;
export const ZKIND_STALKER = 1;
export const ZKIND_BLOAT = 2;
export const ZKIND_HUSK = 3;
export const ZKIND_SHRIEKER = 4;
export const ZKIND_BOSS = 5;

export const ZSTATE_WANDER = 0;
export const ZSTATE_CHASE = 1;
export const ZSTATE_WINDUP = 2;
export const ZSTATE_CHARGE = 3;
export const ZSTATE_RECOVERY = 4;
export const ZSTATE_STAGGERED = 5;

export const ZFLAG_SKILL_TOGGLE = 1;
export const ZFLAG_BOSS_SUMMONED_HALF = 2;

export const ZACT_NONE = 0;
export const ZACT_FIRE_ACID = 1;
export const ZACT_NECROTIC_WAIL = 2;
export const ZACT_FIRE_BONE_VOLLEY = 3;
export const ZACT_GROUND_SLAM = 4;
export const ZACT_CLAW_STRIKE = 5;
export const ZACT_CHARGE_HIT = 6;
export const ZACT_MASK_CODE = 0x0f;
export const ZACT_BIT_BOSS_SUMMON = 0x100;
export const ZACT_BIT_TELEGRAPH_VIS = 0x200;

/**
 * WASM helper: fastAtan2(y=0, x=1) -> f32
 * Locals: 2=ax, 3=ay, 4=minV, 5=maxV, 6=a, 7=s, 8=r
 */
export function buildFastAtan2Body(): number[] {
  return encodeFuncBody(
    [[7, F32]],
    [
      OP.lGet, 1, OP.fAbs, OP.lSet, 2, // ax
      OP.lGet, 0, OP.fAbs, OP.lSet, 3, // ay
      OP.lGet, 2, ...fc(1e-6), OP.fLt,
      OP.lGet, 3, ...fc(1e-6), OP.fLt,
      OP.iAnd, OP.if, VOID, ...fc(0), OP.ret, OP.end,
      OP.lGet, 2, OP.lGet, 3, OP.fMin, OP.lSet, 4,
      OP.lGet, 2, OP.lGet, 3, OP.fMax, OP.lSet, 5,
      OP.lGet, 4, OP.lGet, 5, OP.fDiv, OP.lTee, 6,
      OP.lGet, 6, OP.fMul, OP.lSet, 7, // s = a*a
      // r = (((-0.0464964749 * s + 0.15931422) * s - 0.327622764) * s * a) + a
      ...fc(-0.0464964749), OP.lGet, 7, OP.fMul, ...fc(0.15931422), OP.fAdd,
      OP.lGet, 7, OP.fMul, ...fc(-0.327622764), OP.fAdd,
      OP.lGet, 7, OP.fMul, OP.lGet, 6, OP.fMul, OP.lGet, 6, OP.fAdd, OP.lSet, 8,
      // if ay > ax -> r = 1.57079637 - r
      OP.lGet, 3, OP.lGet, 2, OP.fGt, OP.if, VOID,
      ...fc(1.57079637), OP.lGet, 8, OP.fSub, OP.lSet, 8,
      OP.end,
      // if x < 0 -> r = PI - r
      OP.lGet, 1, ...fc(0), OP.fLt, OP.if, VOID,
      ...fc(Math.PI), OP.lGet, 8, OP.fSub, OP.lSet, 8,
      OP.end,
      // if y < 0 -> r = -r
      OP.lGet, 0, ...fc(0), OP.fLt, OP.if, VOID,
      OP.lGet, 8, OP.fNeg, OP.lSet, 8,
      OP.end,
      OP.lGet, 8,
    ]
  );
}

/**
 * WASM helper: xorshiftStep(rng=0) -> i32
 */
export function buildXorshiftBody(): number[] {
  return encodeFuncBody([], [
    OP.lGet, 0, OP.iEqz, OP.if, VOID, ...ic(0x9e3779b9 | 0), OP.lSet, 0, OP.end,
    OP.lGet, 0, OP.lGet, 0, ...ic(13), OP.iShl, OP.iXor, OP.lTee, 0,
    OP.lGet, 0, ...ic(17), OP.iShrU, OP.iXor, OP.lTee, 0,
    OP.lGet, 0, ...ic(5), OP.iShl, OP.iXor,
  ]);
}

/**
 * System 1 WASM kernel:
 * stepMonsterAI(count=0, dt=1, px=2, pz=3, pInvuln=4, wave=5, rng=6, useFlow=7) -> i32 (next rng)
 * Matches `rust-kernels/src/ai.rs::step_monster_ai_impl` 1:1.
 */
export function buildStepMonsterAIBody(
  fnClamp: number,
  fnTrig: number,
  fnAtan2: number,
  fnXorshift: number
): number[] {
  // Params:
  //   0: count (i32), 1: dt (f32), 2: px (f32), 3: pz (f32),
  //   4: pInvuln (i32), 5: wave (i32), 6: rng (i32), 7: useFlow (i32)
  // Locals i32 (16): 8..23
  const L_N = 8;
  const L_I = 9;
  const L_IOFF = 10;
  const L_MELEE = 11;
  const L_RANGED = 12;
  const L_INNER = 13;
  const L_KIND = 14;
  const L_ST = 15;
  const L_FLAGS = 16;
  const L_ACT = 17;
  const L_WAIL = 18;
  const L_K = 19;
  const L_KOFF = 20;
  const L_NCOLS = 21;
  const L_NROWS = 22;
  const L_NREADY = 23;

  // Locals f32 (24): 24..47
  const L_ZX = 24;
  const L_ZZ = 25;
  const L_ZRAD = 26;
  const L_RDX = 27;
  const L_RDZ = 28;
  const L_DIST = 29;
  const L_EFFSPD = 30;
  const L_MOVESPD = 31;
  const L_TELESCALE = 32;
  const L_DIRX = 33;
  const L_DIRZ = 34;
  const L_TANX = 35;
  const L_TANZ = 36;
  const L_VX = 37;
  const L_VZ = 38;
  const L_VLEN = 39;
  const L_TMP1 = 40;
  const L_TMP2 = 41;
  const L_NMINX = 42;
  const L_NMINZ = 43;
  const L_NINV = 44;
  const L_FX = 45;
  const L_FZ = 46;
  const L_FLANK = 47;

  const nextRandF32 = (): number[] => [
    OP.lGet, 6, OP.call, fnXorshift, OP.lTee, 6,
    ...ic(8), OP.iShrU, OP.fConvertIU, ...fc(1.0 / 16777216.0), OP.fMul,
  ];

  return encodeFuncBody(
    [
      [16, I32],
      [24, F32],
    ],
    [
      // n = clamp(count, 0, MAX_WASM_ZOMBIES)
      OP.lGet, 0, ...ic(0), ...ic(MAX_WASM_ZOMBIES), OP.call, fnClamp, OP.lTee, L_N,
      OP.iEqz, OP.if, VOID, OP.lGet, 6, OP.ret, OP.end,

      // Pass 1: Swarm Director budgets
      ...ic(0), OP.lSet, L_MELEE,
      ...ic(0), OP.lSet, L_RANGED,
      ...ic(0), OP.lSet, L_INNER,
      ...ic(0), OP.lSet, L_I,
      OP.block, VOID, OP.loop, VOID,
      OP.lGet, L_I, OP.lGet, L_N, OP.iGeS, OP.brIf, 1,
      OP.lGet, L_I, ...ic(2), OP.iShl, OP.lTee, L_IOFF,
      ...memOp(OP.iLoad, OFF_Z_KIND), OP.lSet, L_KIND,
      OP.lGet, L_IOFF, ...memOp(OP.iLoad, OFF_Z_STATE), OP.lSet, L_ST,
      // isRanged = (kind == 2 || kind == 4) stored in L_WAIL temporarily
      OP.lGet, L_KIND, ...ic(ZKIND_BLOAT), OP.iEq,
      OP.lGet, L_KIND, ...ic(ZKIND_SHRIEKER), OP.iEq,
      OP.iOr, OP.lSet, L_WAIL,
      // if st == windup || st == charge
      OP.lGet, L_ST, ...ic(ZSTATE_WINDUP), OP.iEq,
      OP.lGet, L_ST, ...ic(ZSTATE_CHARGE), OP.iEq,
      OP.iOr, OP.if, VOID,
      OP.lGet, L_WAIL, OP.if, VOID,
      OP.lGet, L_RANGED, ...ic(1), OP.iAdd, OP.lSet, L_RANGED,
      OP.else,
      OP.lGet, L_MELEE, ...ic(1), OP.iAdd, OP.lSet, L_MELEE,
      OP.end,
      OP.end,
      // if !isRanged -> check distSq < 17.64 (4.2^2)
      OP.lGet, L_WAIL, OP.iEqz, OP.if, VOID,
      OP.lGet, 2, OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_X), OP.fSub, OP.lTee, L_RDX,
      OP.lGet, L_RDX, OP.fMul,
      OP.lGet, 3, OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_Z), OP.fSub, OP.lTee, L_RDZ,
      OP.lGet, L_RDZ, OP.fMul,
      OP.fAdd, ...fc(17.64), OP.fLt, OP.if, VOID,
      OP.lGet, L_INNER, ...ic(1), OP.iAdd, OP.lSet, L_INNER,
      OP.end,
      OP.end,
      OP.lGet, L_I, ...ic(1), OP.iAdd, OP.lSet, L_I,
      OP.br, 0,
      OP.end, OP.end,

      // Load flow-field nav metadata
      ...ic(OFF_NAV_META), ...memOp(OP.iLoad, 0), OP.lSet, L_NCOLS,
      ...ic(OFF_NAV_META), ...memOp(OP.iLoad, 4), OP.lSet, L_NROWS,
      OP.lGet, 7, ...ic(0), OP.iNe,
      OP.lGet, L_NCOLS, ...ic(0), OP.iGtS, OP.iAnd,
      OP.lGet, L_NROWS, ...ic(0), OP.iGtS, OP.iAnd,
      OP.lSet, L_NREADY,
      ...ic(OFF_NAV_META_F), ...memOp(OP.fLoad, 0), OP.lSet, L_NMINX,
      ...ic(OFF_NAV_META_F), ...memOp(OP.fLoad, 4), OP.lSet, L_NMINZ,
      ...ic(OFF_NAV_META_F), ...memOp(OP.fLoad, 12), OP.lSet, L_NINV,

      // Pass 2: Descending loop i = n - 1 .. 0
      OP.lGet, L_N, OP.lSet, L_I,
      OP.block, VOID, OP.loop, VOID,
      OP.lGet, L_I, ...ic(0), OP.iLeS, OP.brIf, 1,
      OP.lGet, L_I, ...ic(1), OP.iSub, OP.lTee, L_I,
      ...ic(2), OP.iShl, OP.lSet, L_IOFF,

      OP.lGet, L_IOFF, ...memOp(OP.iLoad, OFF_Z_KIND), OP.lSet, L_KIND,
      OP.lGet, L_IOFF, ...memOp(OP.iLoad, OFF_Z_STATE), OP.lSet, L_ST,
      OP.lGet, L_IOFF, ...memOp(OP.iLoad, OFF_Z_FLAGS), OP.lSet, L_FLAGS,
      ...ic(ZACT_NONE), OP.lSet, L_ACT,

      // wailActive = zWailBuffTimer[i] > 0
      OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_WAIL_BUFF_TIMER), OP.lTee, L_TMP1,
      ...fc(0), OP.fGt, OP.lTee, L_WAIL, OP.if, VOID,
      OP.lGet, L_IOFF, OP.lGet, L_TMP1, OP.lGet, 1, OP.fSub, ...fc(0), OP.fMax,
      ...memOp(OP.fStore, OFF_Z_WAIL_BUFF_TIMER),
      OP.end,

      // if zAttackCd[i] > 0 -> zAttackCd[i] -= dt * (wailActive ? 1.25 : 1.0)
      OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_ATTACK_CD), OP.lTee, L_TMP1,
      ...fc(0), OP.fGt, OP.if, VOID,
      OP.lGet, L_IOFF,
      OP.lGet, L_TMP1,
      OP.lGet, 1, ...fc(1.25), ...fc(1.0), OP.lGet, L_WAIL, OP.select, OP.fMul,
      OP.fSub,
      ...memOp(OP.fStore, OFF_Z_ATTACK_CD),
      OP.end,

      // Boss 50% HP summon
      OP.lGet, L_KIND, ...ic(ZKIND_BOSS), OP.iEq,
      OP.lGet, L_FLAGS, ...ic(ZFLAG_BOSS_SUMMONED_HALF), OP.iAnd, OP.iEqz, OP.iAnd,
      OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_HP), OP.lTee, L_TMP1, ...fc(0), OP.fGt, OP.iAnd,
      OP.lGet, L_TMP1, OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_MAX_HP), ...fc(0.5), OP.fMul, OP.fLe, OP.iAnd,
      OP.if, VOID,
      OP.lGet, L_FLAGS, ...ic(ZFLAG_BOSS_SUMMONED_HALF), OP.iOr, OP.lSet, L_FLAGS,
      OP.lGet, L_ACT, ...ic(ZACT_BIT_BOSS_SUMMON), OP.iOr, OP.lSet, L_ACT,
      OP.end,

      // Load pos & distToPlayer
      OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_X), OP.lSet, L_ZX,
      OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_Z), OP.lSet, L_ZZ,
      OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_RAD), OP.lSet, L_ZRAD,
      OP.lGet, 2, OP.lGet, L_ZX, OP.fSub, OP.lSet, L_RDX,
      OP.lGet, 3, OP.lGet, L_ZZ, OP.fSub, OP.lSet, L_RDZ,
      OP.lGet, L_RDX, OP.lGet, L_RDX, OP.fMul,
      OP.lGet, L_RDZ, OP.lGet, L_RDZ, OP.fMul,
      OP.fAdd, OP.fSqrt, OP.lSet, L_DIST,
      OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_SPEED),
      ...fc(1.25), ...fc(1.0), OP.lGet, L_WAIL, OP.select, OP.fMul, OP.lSet, L_EFFSPD,
      ...fc(0), OP.lSet, L_MOVESPD,
      ...fc(0), OP.lSet, L_TELESCALE,

      // State Machine block (br 0 jumps to after FSM)
      OP.block, VOID,
      // 1) STAGGERED
      OP.lGet, L_ST, ...ic(ZSTATE_STAGGERED), OP.iEq, OP.if, VOID,
      OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_STAGGER_TIMER), OP.lGet, 1, OP.fSub, OP.lTee, L_TMP1,
      OP.lGet, L_IOFF, OP.lGet, L_TMP1, ...memOp(OP.fStore, OFF_Z_STAGGER_TIMER),
      ...fc(0), OP.fLe, OP.if, VOID,
      ...ic(ZSTATE_CHASE), OP.lSet, L_ST,
      OP.lGet, L_IOFF, ...fc(0.4), ...memOp(OP.fStore, OFF_Z_ATTACK_CD),
      OP.end,
      OP.br, 1,
      OP.end,

      // 2) RECOVERY
      OP.lGet, L_ST, ...ic(ZSTATE_RECOVERY), OP.iEq, OP.if, VOID,
      OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_RECOVERY_TIMER), OP.lGet, 1, OP.fSub, OP.lTee, L_TMP1,
      OP.lGet, L_IOFF, OP.lGet, L_TMP1, ...memOp(OP.fStore, OFF_Z_RECOVERY_TIMER),
      ...fc(0), OP.fLe, OP.if, VOID,
      ...ic(ZSTATE_CHASE), OP.lSet, L_ST,
      OP.end,
      OP.br, 1,
      OP.end,

      // 3) CHARGE
      OP.lGet, L_ST, ...ic(ZSTATE_CHARGE), OP.iEq, OP.if, VOID,
      OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_WINDUP_TIMER), OP.lGet, 1, OP.fSub, OP.lSet, L_TMP1,
      // chargeSpd = stalker?11.2 : boss?13.2 : 10.2
      ...fc(11.2),
      ...fc(13.2), ...fc(10.2), OP.lGet, L_KIND, ...ic(ZKIND_BOSS), OP.iEq, OP.select,
      OP.lGet, L_KIND, ...ic(ZKIND_STALKER), OP.iEq, OP.select,
      OP.lSet, L_MOVESPD,
      OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_LUNGE_X), OP.lSet, L_DIRX,
      OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_LUNGE_Z), OP.lSet, L_DIRZ,
      OP.lGet, L_IOFF, OP.lGet, L_ZX, OP.lGet, L_DIRX, OP.lGet, L_MOVESPD, OP.fMul, OP.lGet, 1, OP.fMul, OP.fAdd,
      ...memOp(OP.fStore, OFF_Z_X),
      OP.lGet, L_IOFF, OP.lGet, L_ZZ, OP.lGet, L_DIRZ, OP.lGet, L_MOVESPD, OP.fMul, OP.lGet, 1, OP.fMul, OP.fAdd,
      ...memOp(OP.fStore, OFF_Z_Z),
      OP.lGet, L_IOFF, OP.lGet, L_DIRX, OP.lGet, L_DIRZ, OP.call, fnAtan2, ...memOp(OP.fStore, OFF_Z_ROT_Y),
      // hit check: dist <= zrad + 1.5 && pInvuln == 0
      OP.lGet, L_DIST, OP.lGet, L_ZRAD, ...fc(1.5), OP.fAdd, OP.fLe,
      OP.lGet, 4, OP.iEqz, OP.iAnd, OP.if, VOID,
      OP.lGet, L_ACT, ...ic(~ZACT_MASK_CODE), OP.iAnd, ...ic(ZACT_CHARGE_HIT), OP.iOr, OP.lSet, L_ACT,
      ...fc(0), OP.lSet, L_TMP1,
      OP.end,
      OP.lGet, L_IOFF, OP.lGet, L_TMP1, ...memOp(OP.fStore, OFF_Z_WINDUP_TIMER),
      OP.lGet, L_TMP1, ...fc(0), OP.fLe, OP.if, VOID,
      ...ic(ZSTATE_RECOVERY), OP.lSet, L_ST,
      OP.lGet, L_IOFF, ...fc(0.55), ...fc(0.72), OP.lGet, L_KIND, ...ic(ZKIND_STALKER), OP.iEq, OP.select,
      ...memOp(OP.fStore, OFF_Z_RECOVERY_TIMER),
      OP.lGet, L_IOFF, ...fc(1.85), ...fc(2.1), OP.lGet, L_KIND, ...ic(ZKIND_STALKER), OP.iEq, OP.select,
      ...memOp(OP.fStore, OFF_Z_ATTACK_CD),
      OP.end,
      OP.br, 1,
      OP.end,

      // 4) WINDUP
      OP.lGet, L_ST, ...ic(ZSTATE_WINDUP), OP.iEq, OP.if, VOID,
      OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_WINDUP_TIMER), OP.lGet, 1, OP.fSub, OP.lTee, L_TMP1,
      OP.lGet, L_IOFF, OP.lGet, L_TMP1, ...memOp(OP.fStore, OFF_Z_WINDUP_TIMER),
      // total = boss?1.05 : shrieker?0.72 : 0.62
      ...fc(1.05),
      ...fc(0.72), ...fc(0.62), OP.lGet, L_KIND, ...ic(ZKIND_SHRIEKER), OP.iEq, OP.select,
      OP.lGet, L_KIND, ...ic(ZKIND_BOSS), OP.iEq, OP.select,
      OP.lSet, L_TMP2,
      // teleScale = 0.55 + clamp(1 - windup/total, 0, 1) * 0.55
      ...fc(1.0), OP.lGet, L_TMP1, OP.lGet, L_TMP2, OP.fDiv, OP.fSub,
      ...fc(0.0), OP.fMax, ...fc(1.0), OP.fMin,
      ...fc(0.55), OP.fMul, ...fc(0.55), OP.fAdd, OP.lSet, L_TELESCALE,
      OP.lGet, L_ACT, ...ic(ZACT_BIT_TELEGRAPH_VIS), OP.iOr, OP.lSet, L_ACT,

      OP.lGet, L_TMP1, ...fc(0), OP.fLe, OP.if, VOID,
      OP.lGet, L_ACT, ...ic(~ZACT_BIT_TELEGRAPH_VIS), OP.iAnd, OP.lSet, L_ACT,

      OP.block, VOID,
      // bloat
      OP.lGet, L_KIND, ...ic(ZKIND_BLOAT), OP.iEq, OP.if, VOID,
      OP.lGet, L_DIST, ...fc(0.1), OP.fGt, OP.if, VOID,
      OP.lGet, L_IOFF, OP.lGet, L_RDX, OP.lGet, L_DIST, OP.fDiv, ...memOp(OP.fStore, OFF_Z_LUNGE_X),
      OP.lGet, L_IOFF, OP.lGet, L_RDZ, OP.lGet, L_DIST, OP.fDiv, ...memOp(OP.fStore, OFF_Z_LUNGE_Z),
      OP.lGet, L_ACT, ...ic(~ZACT_MASK_CODE), OP.iAnd, ...ic(ZACT_FIRE_ACID), OP.iOr, OP.lSet, L_ACT,
      OP.end,
      OP.lGet, L_IOFF, ...fc(2.6), ...memOp(OP.fStore, OFF_Z_ATTACK_CD),
      ...ic(ZSTATE_RECOVERY), OP.lSet, L_ST,
      OP.lGet, L_IOFF, ...fc(0.58), ...memOp(OP.fStore, OFF_Z_RECOVERY_TIMER),
      OP.br, 1,
      OP.end,

      // shrieker
      OP.lGet, L_KIND, ...ic(ZKIND_SHRIEKER), OP.iEq, OP.if, VOID,
      OP.lGet, L_FLAGS, ...ic(ZFLAG_SKILL_TOGGLE), OP.iXor, OP.lTee, L_FLAGS,
      ...ic(ZFLAG_SKILL_TOGGLE), OP.iAnd, OP.if, VOID,
      // Necrotic Wail: buff all zombies within 42.25 distSq
      ...ic(0), OP.lSet, L_K,
      OP.block, VOID, OP.loop, VOID,
      OP.lGet, L_K, OP.lGet, L_N, OP.iGeS, OP.brIf, 1,
      OP.lGet, L_K, ...ic(2), OP.iShl, OP.lTee, L_KOFF,
      ...memOp(OP.fLoad, OFF_Z_X), OP.lGet, L_ZX, OP.fSub, OP.lTee, L_TMP2,
      OP.lGet, L_TMP2, OP.fMul,
      OP.lGet, L_KOFF, ...memOp(OP.fLoad, OFF_Z_Z), OP.lGet, L_ZZ, OP.fSub, OP.lTee, L_TMP2,
      OP.lGet, L_TMP2, OP.fMul,
      OP.fAdd, ...fc(42.25), OP.fLe, OP.if, VOID,
      OP.lGet, L_KOFF, ...fc(5.0), ...memOp(OP.fStore, OFF_Z_WAIL_BUFF_TIMER),
      OP.end,
      OP.lGet, L_K, ...ic(1), OP.iAdd, OP.lSet, L_K,
      OP.br, 0,
      OP.end, OP.end,
      OP.lGet, L_ACT, ...ic(~ZACT_MASK_CODE), OP.iAnd, ...ic(ZACT_NECROTIC_WAIL), OP.iOr, OP.lSet, L_ACT,
      OP.else,
      OP.lGet, L_DIST, ...fc(0.1), OP.fGt, OP.if, VOID,
      OP.lGet, L_IOFF, OP.lGet, L_RDX, OP.lGet, L_DIST, OP.fDiv, ...memOp(OP.fStore, OFF_Z_LUNGE_X),
      OP.lGet, L_IOFF, OP.lGet, L_RDZ, OP.lGet, L_DIST, OP.fDiv, ...memOp(OP.fStore, OFF_Z_LUNGE_Z),
      OP.lGet, L_ACT, ...ic(~ZACT_MASK_CODE), OP.iAnd, ...ic(ZACT_FIRE_BONE_VOLLEY), OP.iOr, OP.lSet, L_ACT,
      OP.end,
      OP.end,
      OP.lGet, L_IOFF, ...fc(2.5), ...memOp(OP.fStore, OFF_Z_ATTACK_CD),
      ...ic(ZSTATE_RECOVERY), OP.lSet, L_ST,
      OP.lGet, L_IOFF, ...fc(0.55), ...memOp(OP.fStore, OFF_Z_RECOVERY_TIMER),
      OP.br, 1,
      OP.end,

      // stalker
      OP.lGet, L_KIND, ...ic(ZKIND_STALKER), OP.iEq, OP.if, VOID,
      OP.lGet, L_DIST, ...fc(0.1), OP.fGt, OP.if, VOID,
      OP.lGet, L_IOFF, OP.lGet, L_RDX, OP.lGet, L_DIST, OP.fDiv, ...memOp(OP.fStore, OFF_Z_LUNGE_X),
      OP.lGet, L_IOFF, OP.lGet, L_RDZ, OP.lGet, L_DIST, OP.fDiv, ...memOp(OP.fStore, OFF_Z_LUNGE_Z),
      OP.end,
      ...ic(ZSTATE_CHARGE), OP.lSet, L_ST,
      OP.lGet, L_IOFF, ...fc(0.42), ...memOp(OP.fStore, OFF_Z_WINDUP_TIMER),
      OP.br, 1,
      OP.end,

      // husk or boss
      OP.lGet, L_KIND, ...ic(ZKIND_HUSK), OP.iEq,
      OP.lGet, L_KIND, ...ic(ZKIND_BOSS), OP.iEq, OP.iOr, OP.if, VOID,
      OP.lGet, L_FLAGS, ...ic(ZFLAG_SKILL_TOGGLE), OP.iAnd, OP.if, VOID,
      OP.lGet, L_DIST, ...fc(0.1), OP.fGt, OP.if, VOID,
      OP.lGet, L_IOFF, OP.lGet, L_RDX, OP.lGet, L_DIST, OP.fDiv, ...memOp(OP.fStore, OFF_Z_LUNGE_X),
      OP.lGet, L_IOFF, OP.lGet, L_RDZ, OP.lGet, L_DIST, OP.fDiv, ...memOp(OP.fStore, OFF_Z_LUNGE_Z),
      OP.end,
      ...ic(ZSTATE_CHARGE), OP.lSet, L_ST,
      OP.lGet, L_IOFF, ...fc(0.65), ...fc(0.5), OP.lGet, L_KIND, ...ic(ZKIND_BOSS), OP.iEq, OP.select,
      ...memOp(OP.fStore, OFF_Z_WINDUP_TIMER),
      OP.else,
      OP.lGet, L_ACT, ...ic(~ZACT_MASK_CODE), OP.iAnd, ...ic(ZACT_GROUND_SLAM), OP.iOr, OP.lSet, L_ACT,
      OP.lGet, L_IOFF, ...fc(1.95), ...fc(1.75), OP.lGet, L_KIND, ...ic(ZKIND_BOSS), OP.iEq, OP.select,
      ...memOp(OP.fStore, OFF_Z_ATTACK_CD),
      ...ic(ZSTATE_RECOVERY), OP.lSet, L_ST,
      OP.lGet, L_IOFF, ...fc(0.72), ...fc(0.62), OP.lGet, L_KIND, ...ic(ZKIND_BOSS), OP.iEq, OP.select,
      ...memOp(OP.fStore, OFF_Z_RECOVERY_TIMER),
      OP.end,
      OP.br, 1,
      OP.end,

      // shambler default
      OP.lGet, L_DIST, OP.lGet, L_ZRAD, ...fc(2.05), OP.fAdd, OP.fLe,
      OP.lGet, 4, OP.iEqz, OP.iAnd, OP.if, VOID,
      OP.lGet, L_ACT, ...ic(~ZACT_MASK_CODE), OP.iAnd, ...ic(ZACT_CLAW_STRIKE), OP.iOr, OP.lSet, L_ACT,
      OP.end,
      OP.lGet, L_IOFF, ...fc(1.3), ...memOp(OP.fStore, OFF_Z_ATTACK_CD),
      ...ic(ZSTATE_RECOVERY), OP.lSet, L_ST,
      OP.lGet, L_IOFF, ...fc(0.45), ...memOp(OP.fStore, OFF_Z_RECOVERY_TIMER),

      OP.end, // end windup kind dispatch
      OP.end, // end windupTimer <= 0
      OP.br, 1,
      OP.end, // end WINDUP

      // 5) Ranged attack trigger (bloat / shrieker)
      OP.lGet, L_KIND, ...ic(ZKIND_BLOAT), OP.iEq,
      OP.lGet, L_KIND, ...ic(ZKIND_SHRIEKER), OP.iEq, OP.iOr,
      OP.lGet, L_DIST, ...fc(13.5), OP.fLt, OP.iAnd,
      OP.lGet, L_DIST, ...fc(4.2), OP.fGt, OP.iAnd,
      OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_ATTACK_CD), ...fc(0), OP.fLe, OP.iAnd,
      OP.lGet, L_RANGED, ...ic(1), OP.iLtS, OP.iAnd,
      OP.if, VOID,
      OP.lGet, L_RANGED, ...ic(1), OP.iAdd, OP.lSet, L_RANGED,
      ...ic(ZSTATE_WINDUP), OP.lSet, L_ST,
      OP.lGet, L_IOFF, ...fc(0.72), ...fc(0.66), OP.lGet, L_KIND, ...ic(ZKIND_SHRIEKER), OP.iEq, OP.select,
      ...memOp(OP.fStore, OFF_Z_WINDUP_TIMER),
      OP.lGet, L_DIST, ...fc(0.05), OP.fGt, OP.if, VOID,
      OP.lGet, L_IOFF, OP.lGet, L_RDX, OP.lGet, L_RDZ, OP.call, fnAtan2, ...memOp(OP.fStore, OFF_Z_ROT_Y),
      OP.end,
      OP.br, 1,
      OP.end,

      // 6) Stalker lunge trigger
      OP.lGet, L_KIND, ...ic(ZKIND_STALKER), OP.iEq,
      OP.lGet, L_DIST, ...fc(2.3), OP.fGe, OP.iAnd,
      OP.lGet, L_DIST, ...fc(6.2), OP.fLe, OP.iAnd,
      OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_ATTACK_CD), ...fc(0), OP.fLe, OP.iAnd,
      OP.lGet, L_MELEE, ...ic(2), OP.iLtS, OP.iAnd,
      OP.if, VOID,
      OP.lGet, L_MELEE, ...ic(1), OP.iAdd, OP.lSet, L_MELEE,
      ...ic(ZSTATE_WINDUP), OP.lSet, L_ST,
      OP.lGet, L_IOFF, ...fc(0.52), ...memOp(OP.fStore, OFF_Z_WINDUP_TIMER),
      OP.lGet, L_DIST, ...fc(0.05), OP.fGt, OP.if, VOID,
      OP.lGet, L_IOFF, OP.lGet, L_RDX, OP.lGet, L_RDZ, OP.call, fnAtan2, ...memOp(OP.fStore, OFF_Z_ROT_Y),
      OP.end,
      OP.br, 1,
      OP.end,

      // 7) Husk / Boss medium-range trigger
      OP.lGet, L_KIND, ...ic(ZKIND_HUSK), OP.iEq,
      OP.lGet, L_KIND, ...ic(ZKIND_BOSS), OP.iEq, OP.iOr,
      OP.lGet, L_DIST, ...fc(11.0), ...fc(8.0), OP.lGet, L_KIND, ...ic(ZKIND_BOSS), OP.iEq, OP.select, OP.fLt, OP.iAnd,
      OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_ATTACK_CD), ...fc(0), OP.fLe, OP.iAnd,
      OP.lGet, L_MELEE, ...ic(2), OP.iLtS, OP.iAnd,
      OP.if, VOID,
      OP.lGet, L_MELEE, ...ic(1), OP.iAdd, OP.lSet, L_MELEE,
      // doCharge = dist > (boss ? 4.8 : 3.6)
      OP.lGet, L_DIST, ...fc(4.8), ...fc(3.6), OP.lGet, L_KIND, ...ic(ZKIND_BOSS), OP.iEq, OP.select, OP.fGt,
      OP.if, VOID,
      OP.lGet, L_FLAGS, ...ic(ZFLAG_SKILL_TOGGLE), OP.iOr, OP.lSet, L_FLAGS,
      OP.lGet, L_IOFF, ...fc(0.72), ...memOp(OP.fStore, OFF_Z_WINDUP_TIMER),
      OP.else,
      OP.lGet, L_FLAGS, ...ic(~ZFLAG_SKILL_TOGGLE), OP.iAnd, OP.lSet, L_FLAGS,
      OP.lGet, L_IOFF, ...fc(1.05), ...fc(0.72), OP.lGet, L_KIND, ...ic(ZKIND_BOSS), OP.iEq, OP.select,
      ...memOp(OP.fStore, OFF_Z_WINDUP_TIMER),
      OP.end,
      ...ic(ZSTATE_WINDUP), OP.lSet, L_ST,
      OP.lGet, L_DIST, ...fc(0.05), OP.fGt, OP.if, VOID,
      OP.lGet, L_IOFF, OP.lGet, L_RDX, OP.lGet, L_RDZ, OP.call, fnAtan2, ...memOp(OP.fStore, OFF_Z_ROT_Y),
      OP.end,
      OP.br, 1,
      OP.end,

      // 8) Close melee trigger
      OP.lGet, L_DIST,
      ...fc(2.8),
      ...fc(3.5), ...fc(2.1), OP.lGet, L_KIND, ...ic(ZKIND_BOSS), OP.iEq, OP.select,
      OP.lGet, L_KIND, ...ic(ZKIND_HUSK), OP.iEq, OP.select,
      OP.fLt,
      OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_ATTACK_CD), ...fc(0), OP.fLe, OP.iAnd,
      OP.lGet, L_MELEE, ...ic(2), OP.iLtS, OP.iAnd,
      OP.if, VOID,
      OP.lGet, L_MELEE, ...ic(1), OP.iAdd, OP.lSet, L_MELEE,
      OP.lGet, L_FLAGS, ...ic(~ZFLAG_SKILL_TOGGLE), OP.iAnd, OP.lSet, L_FLAGS,
      ...ic(ZSTATE_WINDUP), OP.lSet, L_ST,
      OP.lGet, L_IOFF,
      ...fc(1.0),
      ...fc(0.7), ...fc(0.48), OP.lGet, L_KIND, ...ic(ZKIND_HUSK), OP.iEq, OP.select,
      OP.lGet, L_KIND, ...ic(ZKIND_BOSS), OP.iEq, OP.select,
      ...memOp(OP.fStore, OFF_Z_WINDUP_TIMER),
      OP.lGet, L_DIST, ...fc(0.05), OP.fGt, OP.if, VOID,
      OP.lGet, L_IOFF, OP.lGet, L_RDX, OP.lGet, L_RDZ, OP.call, fnAtan2, ...memOp(OP.fStore, OFF_Z_ROT_Y),
      OP.end,
      OP.br, 1,
      OP.end,

      // 9) Chase vs Wander
      OP.lGet, L_DIST, ...fc(48.0), OP.fLt,
      OP.lGet, L_KIND, ...ic(ZKIND_BOSS), OP.iEq, OP.iOr,
      OP.lGet, 5, ...ic(1), OP.iGeS, OP.iOr,
      OP.if, VOID,
      ...ic(ZSTATE_CHASE), OP.lSet, L_ST,
      OP.else,
      ...ic(ZSTATE_WANDER), OP.lSet, L_ST,
      OP.end,

      OP.end, // end FSM block

      // Locomotion & Steering
      OP.lGet, L_ST, ...ic(ZSTATE_WANDER), OP.iEq, OP.if, VOID,
      OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_WANDER_TIMER), OP.lGet, 1, OP.fSub, OP.lTee, L_TMP1,
      ...fc(0), OP.fLe, OP.if, VOID,
      OP.lGet, L_IOFF, ...nextRandF32(), ...fc(Math.PI * 2), OP.fMul, ...memOp(OP.fStore, OFF_Z_WANDER_ANGLE),
      ...fc(1.6), ...nextRandF32(), ...fc(2.5), OP.fMul, OP.fAdd, OP.lSet, L_TMP1,
      OP.end,
      OP.lGet, L_IOFF, OP.lGet, L_TMP1, ...memOp(OP.fStore, OFF_Z_WANDER_TIMER),
      OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_WANDER_ANGLE), OP.lTee, L_TMP2,
      ...ic(1), OP.call, fnTrig, OP.lSet, L_VX, // cos
      OP.lGet, L_TMP2, ...ic(0), OP.call, fnTrig, OP.lSet, L_VZ, // sin
      ...fc(1.8), OP.lSet, L_MOVESPD,
      OP.lGet, L_IOFF, OP.lGet, L_ZX, OP.lGet, L_VX, ...fc(1.8), OP.fMul, OP.lGet, 1, OP.fMul, OP.fAdd,
      ...memOp(OP.fStore, OFF_Z_X),
      OP.lGet, L_IOFF, OP.lGet, L_ZZ, OP.lGet, L_VZ, ...fc(1.8), OP.fMul, OP.lGet, 1, OP.fMul, OP.fAdd,
      ...memOp(OP.fStore, OFF_Z_Z),
      OP.lGet, L_IOFF, OP.lGet, L_VX, OP.lGet, L_VZ, OP.call, fnAtan2, ...memOp(OP.fStore, OFF_Z_ROT_Y),
      OP.else,
      OP.lGet, L_ST, ...ic(ZSTATE_CHASE), OP.iEq,
      OP.lGet, L_DIST, ...fc(0.05), OP.fGt, OP.iAnd, OP.if, VOID,
      OP.lGet, L_RDX, OP.lGet, L_DIST, OP.fDiv, OP.lSet, L_DIRX,
      OP.lGet, L_RDZ, OP.lGet, L_DIST, OP.fDiv, OP.lSet, L_DIRZ,

      // Flow-field steering override when dist > 5.5 and navReady
      OP.lGet, L_NREADY,
      OP.lGet, L_DIST, ...fc(5.5), OP.fGt, OP.iAnd, OP.if, VOID,
      // nc = clamp(floor((zx - nMinX) * nInv), 0, nCols - 1)
      OP.lGet, L_ZX, OP.lGet, L_NMINX, OP.fSub, OP.lGet, L_NINV, OP.fMul, OP.fFloor, OP.iTruncFS,
      ...ic(0), OP.lGet, L_NCOLS, ...ic(1), OP.iSub, OP.call, fnClamp, OP.lSet, L_K,
      // nr = clamp(floor((zz - nMinZ) * nInv), 0, nRows - 1)
      OP.lGet, L_ZZ, OP.lGet, L_NMINZ, OP.fSub, OP.lGet, L_NINV, OP.fMul, OP.fFloor, OP.iTruncFS,
      ...ic(0), OP.lGet, L_NROWS, ...ic(1), OP.iSub, OP.call, fnClamp,
      OP.lGet, L_NCOLS, OP.iMul, OP.lGet, L_K, OP.iAdd, ...ic(2), OP.iShl, OP.lTee, L_KOFF,
      ...memOp(OP.fLoad, OFF_NAV_FLOW_X), OP.lSet, L_FX,
      OP.lGet, L_KOFF, ...memOp(OP.fLoad, OFF_NAV_FLOW_Z), OP.lSet, L_FZ,
      OP.lGet, L_FX, OP.lGet, L_FX, OP.fMul, OP.lGet, L_FZ, OP.lGet, L_FZ, OP.fMul, OP.fAdd,
      ...fc(0.25), OP.fGt, OP.if, VOID,
      OP.lGet, L_FX, OP.lSet, L_DIRX,
      OP.lGet, L_FZ, OP.lSet, L_DIRZ,
      OP.end,
      OP.end,

      OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_FLANK_SIGN), OP.lSet, L_FLANK,
      OP.lGet, L_DIRZ, OP.fNeg, OP.lGet, L_FLANK, OP.fMul, OP.lSet, L_TANX,
      OP.lGet, L_DIRX, OP.lGet, L_FLANK, OP.fMul, OP.lSet, L_TANZ,

      OP.lGet, L_KIND, ...ic(ZKIND_BLOAT), OP.iEq,
      OP.lGet, L_KIND, ...ic(ZKIND_SHRIEKER), OP.iEq, OP.iOr, OP.if, VOID,
      // Ranged kiting & strafing
      ...fc(8.5), ...fc(7.0), OP.lGet, L_KIND, ...ic(ZKIND_BLOAT), OP.iEq, OP.select, OP.lSet, L_TMP1,
      // radialFactor in L_TMP2
      OP.lGet, L_DIST, OP.lGet, L_TMP1, ...fc(2.2), OP.fSub, OP.fLt, OP.if, F32,
      ...fc(-0.65),
      OP.else,
      OP.lGet, L_DIST, OP.lGet, L_TMP1, ...fc(2.5), OP.fAdd, OP.fGt, OP.if, F32,
      ...fc(1.0),
      OP.else,
      ...fc(0.15),
      OP.end,
      OP.end,
      OP.lSet, L_TMP2,
      OP.lGet, L_DIRX, OP.lGet, L_TMP2, OP.fMul, OP.lGet, L_TANX, ...fc(0.45), OP.fMul, OP.fAdd, OP.lSet, L_VX,
      OP.lGet, L_DIRZ, OP.lGet, L_TMP2, OP.fMul, OP.lGet, L_TANZ, ...fc(0.45), OP.fMul, OP.fAdd, OP.lSet, L_VZ,
      OP.lGet, L_VX, OP.lGet, L_VX, OP.fMul, OP.lGet, L_VZ, OP.lGet, L_VZ, OP.fMul, OP.fAdd, OP.fSqrt, OP.lTee, L_VLEN,
      ...fc(1e-4), OP.fLe, OP.if, VOID, ...fc(1.0), OP.lSet, L_VLEN, OP.end,
      OP.lGet, L_EFFSPD,
      ...fc(1.0), ...fc(0.55), OP.lGet, L_TMP2, OP.fAbs, ...fc(0.4), OP.fGt, OP.select,
      OP.fMul, OP.lSet, L_MOVESPD,
      OP.lGet, L_IOFF, OP.lGet, L_ZX, OP.lGet, L_VX, OP.lGet, L_VLEN, OP.fDiv, OP.lGet, L_MOVESPD, OP.fMul, OP.lGet, 1, OP.fMul, OP.fAdd,
      ...memOp(OP.fStore, OFF_Z_X),
      OP.lGet, L_IOFF, OP.lGet, L_ZZ, OP.lGet, L_VZ, OP.lGet, L_VLEN, OP.fDiv, OP.lGet, L_MOVESPD, OP.fMul, OP.lGet, 1, OP.fMul, OP.fAdd,
      ...memOp(OP.fStore, OFF_Z_Z),
      OP.lGet, L_IOFF, OP.lGet, L_RDX, OP.lGet, L_RDZ, OP.call, fnAtan2, ...memOp(OP.fStore, OFF_Z_ROT_Y),
      OP.else,
      OP.lGet, L_KIND, ...ic(ZKIND_STALKER), OP.iEq, OP.if, VOID,
      // Stalker zigzag flank weave
      OP.lGet, L_IOFF, ...memOp(OP.fLoad, OFF_Z_FLANK_SWITCH), OP.lGet, 1, OP.fSub, OP.lTee, L_TMP1,
      ...fc(0), OP.fLe, OP.if, VOID,
      ...fc(1.1), ...nextRandF32(), ...fc(1.1), OP.fMul, OP.fAdd, OP.lSet, L_TMP1,
      OP.lGet, L_IOFF, OP.lGet, L_FLANK, OP.fNeg, ...memOp(OP.fStore, OFF_Z_FLANK_SIGN),
      OP.end,
      OP.lGet, L_IOFF, OP.lGet, L_TMP1, ...memOp(OP.fStore, OFF_Z_FLANK_SWITCH),
      ...fc(0.65), ...fc(0.15),
      OP.lGet, L_DIST, ...fc(3.2), OP.fGt, OP.lGet, L_DIST, ...fc(16.0), OP.fLt, OP.iAnd,
      OP.select, OP.lSet, L_TMP2,
      OP.lGet, L_DIRX, OP.lGet, L_TANX, OP.lGet, L_TMP2, OP.fMul, OP.fAdd, OP.lSet, L_VX,
      OP.lGet, L_DIRZ, OP.lGet, L_TANZ, OP.lGet, L_TMP2, OP.fMul, OP.fAdd, OP.lSet, L_VZ,
      OP.lGet, L_VX, OP.lGet, L_VX, OP.fMul, OP.lGet, L_VZ, OP.lGet, L_VZ, OP.fMul, OP.fAdd, OP.fSqrt, OP.lTee, L_VLEN,
      ...fc(1e-4), OP.fLe, OP.if, VOID, ...fc(1.0), OP.lSet, L_VLEN, OP.end,
      OP.lGet, L_EFFSPD, OP.lSet, L_MOVESPD,
      OP.lGet, L_IOFF, OP.lGet, L_ZX, OP.lGet, L_VX, OP.lGet, L_VLEN, OP.fDiv, OP.lGet, L_MOVESPD, OP.fMul, OP.lGet, 1, OP.fMul, OP.fAdd,
      ...memOp(OP.fStore, OFF_Z_X),
      OP.lGet, L_IOFF, OP.lGet, L_ZZ, OP.lGet, L_VZ, OP.lGet, L_VLEN, OP.fDiv, OP.lGet, L_MOVESPD, OP.fMul, OP.lGet, 1, OP.fMul, OP.fAdd,
      ...memOp(OP.fStore, OFF_Z_Z),
      OP.lGet, L_IOFF, OP.lGet, L_VX, OP.lGet, L_VZ, OP.call, fnAtan2, ...memOp(OP.fStore, OFF_Z_ROT_Y),
      OP.else,
      // Standard melee + Outer Orbit Ring hold
      OP.lGet, L_DIST, ...fc(4.2), OP.fGt,
      OP.lGet, L_DIST, ...fc(6.6), OP.fLt, OP.iAnd,
      OP.lGet, L_INNER, ...ic(4), OP.iGeS, OP.iAnd,
      OP.lGet, L_KIND, ...ic(ZKIND_BOSS), OP.iNe, OP.iAnd,
      OP.lSet, L_K, // holdOuter
      OP.lGet, L_TANX, OP.lGet, L_DIRX, OP.lGet, L_K, OP.select, OP.lSet, L_VX,
      OP.lGet, L_TANZ, OP.lGet, L_DIRZ, OP.lGet, L_K, OP.select, OP.lSet, L_VZ,
      OP.lGet, L_EFFSPD, ...fc(0.72), ...fc(1.0), OP.lGet, L_K, OP.select, OP.fMul, OP.lSet, L_MOVESPD,
      OP.lGet, L_IOFF, OP.lGet, L_ZX, OP.lGet, L_VX, OP.lGet, L_MOVESPD, OP.fMul, OP.lGet, 1, OP.fMul, OP.fAdd,
      ...memOp(OP.fStore, OFF_Z_X),
      OP.lGet, L_IOFF, OP.lGet, L_ZZ, OP.lGet, L_VZ, OP.lGet, L_MOVESPD, OP.fMul, OP.lGet, 1, OP.fMul, OP.fAdd,
      ...memOp(OP.fStore, OFF_Z_Z),
      OP.lGet, L_IOFF, OP.lGet, L_DIRX, OP.lGet, L_DIRZ, OP.call, fnAtan2, ...memOp(OP.fStore, OFF_Z_ROT_Y),
      OP.end,
      OP.end,
      OP.end,
      OP.end,

      // Write back outputs
      OP.lGet, L_IOFF, OP.lGet, L_ST, ...memOp(OP.iStore, OFF_Z_STATE),
      OP.lGet, L_IOFF, OP.lGet, L_FLAGS, ...memOp(OP.iStore, OFF_Z_FLAGS),
      OP.lGet, L_IOFF, OP.lGet, L_MOVESPD, ...memOp(OP.fStore, OFF_Z_MOVE_SPD),
      OP.lGet, L_IOFF, OP.lGet, L_ACT, ...memOp(OP.iStore, OFF_Z_ACTION_OUT),
      OP.lGet, L_IOFF, OP.lGet, L_TELESCALE, ...memOp(OP.fStore, OFF_Z_TELEGRAPH_SCALE),

      OP.br, 0,
      OP.end, OP.end,
      OP.lGet, 6,
    ]
  );
}

/**
 * Pure-TS identical fallback for CSP-restricted environments.
 */
export function stepMonsterAIFallback(
  views: {
    zX: Float32Array;
    zZ: Float32Array;
    zRad: Float32Array;
    zKind: Int32Array;
    zState: Int32Array;
    zFlags: Int32Array;
    zSpeed: Float32Array;
    zHp: Float32Array;
    zMaxHp: Float32Array;
    zAttackCd: Float32Array;
    zWindupTimer: Float32Array;
    zRecoveryTimer: Float32Array;
    zStaggerTimer: Float32Array;
    zWailBuffTimer: Float32Array;
    zWanderTimer: Float32Array;
    zWanderAngle: Float32Array;
    zFlankSign: Float32Array;
    zFlankSwitch: Float32Array;
    zLungeX: Float32Array;
    zLungeZ: Float32Array;
    zRotY: Float32Array;
    zMoveSpd: Float32Array;
    zActionOut: Int32Array;
    zTelegraphScale: Float32Array;
    navMeta: Int32Array;
    navMetaF: Float32Array;
    navFlowX: Float32Array;
    navFlowZ: Float32Array;
  },
  count: number,
  dt: number,
  px: number,
  pz: number,
  playerInvuln: number,
  wave: number,
  rngSeed: number,
  useFlowField: number
): number {
  const n = Math.min(Math.max(0, count | 0), MAX_WASM_ZOMBIES);
  if (n === 0) return rngSeed;
  let rng = rngSeed | 0;
  const nextRand = (): number => {
    let x = rng === 0 ? 0x9e3779b9 | 0 : rng;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    rng = x;
    return ((x >>> 8) & 0xffffff) / 16777216;
  };

  let activeMeleeTokens = 0;
  let activeRangedTokens = 0;
  let innerMeleeSlots = 0;
  for (let i = 0; i < n; i++) {
    const kind = views.zKind[i];
    const st = views.zState[i];
    const isRanged = kind === ZKIND_BLOAT || kind === ZKIND_SHRIEKER;
    if (st === ZSTATE_WINDUP || st === ZSTATE_CHARGE) {
      if (isRanged) activeRangedTokens++;
      else activeMeleeTokens++;
    }
    if (!isRanged) {
      const dx = px - views.zX[i];
      const dz = pz - views.zZ[i];
      if (dx * dx + dz * dz < 17.64) innerMeleeSlots++;
    }
  }

  const navCols = views.navMeta[0];
  const navRows = views.navMeta[1];
  const navReady = useFlowField !== 0 && navCols > 0 && navRows > 0;
  const navMinX = views.navMetaF[0];
  const navMinZ = views.navMetaF[1];
  const navInv = views.navMetaF[3];

  for (let i = n - 1; i >= 0; i--) {
    const kind = views.zKind[i];
    let st = views.zState[i];
    let flags = views.zFlags[i];
    let action = ZACT_NONE;
    const wailActive = views.zWailBuffTimer[i] > 0;
    if (wailActive) views.zWailBuffTimer[i] = Math.max(0, views.zWailBuffTimer[i] - dt);
    if (views.zAttackCd[i] > 0) views.zAttackCd[i] -= dt * (wailActive ? 1.25 : 1.0);

    if (
      kind === ZKIND_BOSS &&
      (flags & ZFLAG_BOSS_SUMMONED_HALF) === 0 &&
      views.zHp[i] > 0 &&
      views.zHp[i] <= views.zMaxHp[i] * 0.5
    ) {
      flags |= ZFLAG_BOSS_SUMMONED_HALF;
      action |= ZACT_BIT_BOSS_SUMMON;
    }

    const zx = views.zX[i];
    const zz = views.zZ[i];
    const zrad = views.zRad[i];
    const rawDx = px - zx;
    const rawDz = pz - zz;
    const dist = Math.hypot(rawDx, rawDz);
    const effectiveSpeed = views.zSpeed[i] * (wailActive ? 1.25 : 1.0);
    let moveSpd = 0;
    let teleScale = 0;

    if (st === ZSTATE_STAGGERED) {
      views.zStaggerTimer[i] -= dt;
      if (views.zStaggerTimer[i] <= 0) {
        st = ZSTATE_CHASE;
        views.zAttackCd[i] = 0.4;
      }
    } else if (st === ZSTATE_RECOVERY) {
      views.zRecoveryTimer[i] -= dt;
      if (views.zRecoveryTimer[i] <= 0) st = ZSTATE_CHASE;
    } else if (st === ZSTATE_CHARGE) {
      views.zWindupTimer[i] -= dt;
      const chargeSpd = kind === ZKIND_STALKER ? 11.2 : kind === ZKIND_BOSS ? 13.2 : 10.2;
      moveSpd = chargeSpd;
      const lx = views.zLungeX[i];
      const lz = views.zLungeZ[i];
      views.zX[i] = zx + lx * chargeSpd * dt;
      views.zZ[i] = zz + lz * chargeSpd * dt;
      views.zRotY[i] = Math.atan2(lx, lz);
      if (dist <= zrad + 1.5 && playerInvuln === 0) {
        action = (action & ~ZACT_MASK_CODE) | ZACT_CHARGE_HIT;
        views.zWindupTimer[i] = 0;
      }
      if (views.zWindupTimer[i] <= 0) {
        st = ZSTATE_RECOVERY;
        views.zRecoveryTimer[i] = kind === ZKIND_STALKER ? 0.55 : 0.72;
        views.zAttackCd[i] = kind === ZKIND_STALKER ? 1.85 : 2.1;
      }
    } else if (st === ZSTATE_WINDUP) {
      views.zWindupTimer[i] -= dt;
      const total = kind === ZKIND_BOSS ? 1.05 : kind === ZKIND_SHRIEKER ? 0.72 : 0.62;
      const progress = Math.max(0, Math.min(1, 1 - views.zWindupTimer[i] / total));
      teleScale = 0.55 + progress * 0.55;
      action |= ZACT_BIT_TELEGRAPH_VIS;
      if (views.zWindupTimer[i] <= 0) {
        action &= ~ZACT_BIT_TELEGRAPH_VIS;
        if (kind === ZKIND_BLOAT) {
          if (dist > 0.1) {
            views.zLungeX[i] = rawDx / dist;
            views.zLungeZ[i] = rawDz / dist;
            action = (action & ~ZACT_MASK_CODE) | ZACT_FIRE_ACID;
          }
          views.zAttackCd[i] = 2.6;
          st = ZSTATE_RECOVERY;
          views.zRecoveryTimer[i] = 0.58;
        } else if (kind === ZKIND_SHRIEKER) {
          flags ^= ZFLAG_SKILL_TOGGLE;
          if ((flags & ZFLAG_SKILL_TOGGLE) !== 0) {
            for (let k = 0; k < n; k++) {
              const adx = views.zX[k] - zx;
              const adz = views.zZ[k] - zz;
              if (adx * adx + adz * adz <= 42.25) views.zWailBuffTimer[k] = 5.0;
            }
            action = (action & ~ZACT_MASK_CODE) | ZACT_NECROTIC_WAIL;
          } else if (dist > 0.1) {
            views.zLungeX[i] = rawDx / dist;
            views.zLungeZ[i] = rawDz / dist;
            action = (action & ~ZACT_MASK_CODE) | ZACT_FIRE_BONE_VOLLEY;
          }
          views.zAttackCd[i] = 2.5;
          st = ZSTATE_RECOVERY;
          views.zRecoveryTimer[i] = 0.55;
        } else if (kind === ZKIND_STALKER) {
          if (dist > 0.1) {
            views.zLungeX[i] = rawDx / dist;
            views.zLungeZ[i] = rawDz / dist;
          }
          st = ZSTATE_CHARGE;
          views.zWindupTimer[i] = 0.42;
        } else if (kind === ZKIND_HUSK || kind === ZKIND_BOSS) {
          if ((flags & ZFLAG_SKILL_TOGGLE) !== 0) {
            if (dist > 0.1) {
              views.zLungeX[i] = rawDx / dist;
              views.zLungeZ[i] = rawDz / dist;
            }
            st = ZSTATE_CHARGE;
            views.zWindupTimer[i] = kind === ZKIND_BOSS ? 0.65 : 0.5;
          } else {
            action = (action & ~ZACT_MASK_CODE) | ZACT_GROUND_SLAM;
            views.zAttackCd[i] = kind === ZKIND_BOSS ? 1.95 : 1.75;
            st = ZSTATE_RECOVERY;
            views.zRecoveryTimer[i] = kind === ZKIND_BOSS ? 0.72 : 0.62;
          }
        } else {
          if (dist <= zrad + 2.05 && playerInvuln === 0) {
            action = (action & ~ZACT_MASK_CODE) | ZACT_CLAW_STRIKE;
          }
          views.zAttackCd[i] = 1.3;
          st = ZSTATE_RECOVERY;
          views.zRecoveryTimer[i] = 0.45;
        }
      }
    } else if (
      (kind === ZKIND_BLOAT || kind === ZKIND_SHRIEKER) &&
      dist < 13.5 &&
      dist > 4.2 &&
      views.zAttackCd[i] <= 0 &&
      activeRangedTokens < 1
    ) {
      activeRangedTokens++;
      st = ZSTATE_WINDUP;
      views.zWindupTimer[i] = kind === ZKIND_SHRIEKER ? 0.72 : 0.66;
      if (dist > 0.05) views.zRotY[i] = Math.atan2(rawDx, rawDz);
    } else if (
      kind === ZKIND_STALKER &&
      dist >= 2.3 &&
      dist <= 6.2 &&
      views.zAttackCd[i] <= 0 &&
      activeMeleeTokens < 2
    ) {
      activeMeleeTokens++;
      st = ZSTATE_WINDUP;
      views.zWindupTimer[i] = 0.52;
      if (dist > 0.05) views.zRotY[i] = Math.atan2(rawDx, rawDz);
    } else if (
      (kind === ZKIND_HUSK || kind === ZKIND_BOSS) &&
      dist < (kind === ZKIND_BOSS ? 11.0 : 8.0) &&
      views.zAttackCd[i] <= 0 &&
      activeMeleeTokens < 2
    ) {
      activeMeleeTokens++;
      const doCharge = dist > (kind === ZKIND_BOSS ? 4.8 : 3.6);
      if (doCharge) flags |= ZFLAG_SKILL_TOGGLE;
      else flags &= ~ZFLAG_SKILL_TOGGLE;
      st = ZSTATE_WINDUP;
      views.zWindupTimer[i] = doCharge ? 0.72 : kind === ZKIND_BOSS ? 1.05 : 0.72;
      if (dist > 0.05) views.zRotY[i] = Math.atan2(rawDx, rawDz);
    } else if (
      dist < (kind === ZKIND_HUSK ? 2.8 : kind === ZKIND_BOSS ? 3.5 : 2.1) &&
      views.zAttackCd[i] <= 0 &&
      activeMeleeTokens < 2
    ) {
      activeMeleeTokens++;
      flags &= ~ZFLAG_SKILL_TOGGLE;
      st = ZSTATE_WINDUP;
      views.zWindupTimer[i] = kind === ZKIND_BOSS ? 1.0 : kind === ZKIND_HUSK ? 0.7 : 0.48;
      if (dist > 0.05) views.zRotY[i] = Math.atan2(rawDx, rawDz);
    } else if (dist < 48 || kind === ZKIND_BOSS || wave >= 1) {
      st = ZSTATE_CHASE;
    } else {
      st = ZSTATE_WANDER;
    }

    if (st === ZSTATE_WANDER) {
      views.zWanderTimer[i] -= dt;
      if (views.zWanderTimer[i] <= 0) {
        views.zWanderAngle[i] = nextRand() * Math.PI * 2;
        views.zWanderTimer[i] = 1.6 + nextRand() * 2.5;
      }
      const vx = Math.cos(views.zWanderAngle[i]);
      const vz = Math.sin(views.zWanderAngle[i]);
      moveSpd = 1.8;
      views.zX[i] = zx + vx * moveSpd * dt;
      views.zZ[i] = zz + vz * moveSpd * dt;
      views.zRotY[i] = Math.atan2(vx, vz);
    } else if (st === ZSTATE_CHASE && dist > 0.05) {
      let dirX = rawDx / dist;
      let dirZ = rawDz / dist;
      if (navReady && dist > 5.5) {
        const nc = Math.min(navCols - 1, Math.max(0, Math.floor((zx - navMinX) * navInv)));
        const nr = Math.min(navRows - 1, Math.max(0, Math.floor((zz - navMinZ) * navInv)));
        const idx = nr * navCols + nc;
        const fx = views.navFlowX[idx];
        const fz = views.navFlowZ[idx];
        if (fx * fx + fz * fz > 0.25) {
          dirX = fx;
          dirZ = fz;
        }
      }
      const flank = views.zFlankSign[i];
      const tanX = -dirZ * flank;
      const tanZ = dirX * flank;
      if (kind === ZKIND_BLOAT || kind === ZKIND_SHRIEKER) {
        const prefDist = kind === ZKIND_BLOAT ? 8.5 : 7.0;
        const radial = dist < prefDist - 2.2 ? -0.65 : dist > prefDist + 2.5 ? 1.0 : 0.15;
        const vx = dirX * radial + tanX * 0.45;
        const vz = dirZ * radial + tanZ * 0.45;
        const vLen = Math.hypot(vx, vz) || 1;
        moveSpd = effectiveSpeed * (Math.abs(radial) > 0.4 ? 1 : 0.55);
        views.zX[i] = zx + (vx / vLen) * moveSpd * dt;
        views.zZ[i] = zz + (vz / vLen) * moveSpd * dt;
        views.zRotY[i] = Math.atan2(rawDx, rawDz);
      } else if (kind === ZKIND_STALKER) {
        views.zFlankSwitch[i] -= dt;
        if (views.zFlankSwitch[i] <= 0) {
          views.zFlankSwitch[i] = 1.1 + nextRand() * 1.1;
          views.zFlankSign[i] = -flank;
        }
        const blend = dist > 3.2 && dist < 16 ? 0.65 : 0.15;
        const vx = dirX + tanX * blend;
        const vz = dirZ + tanZ * blend;
        const vLen = Math.hypot(vx, vz) || 1;
        moveSpd = effectiveSpeed;
        views.zX[i] = zx + (vx / vLen) * moveSpd * dt;
        views.zZ[i] = zz + (vz / vLen) * moveSpd * dt;
        views.zRotY[i] = Math.atan2(vx, vz);
      } else {
        const holdOuter = dist > 4.2 && dist < 6.6 && innerMeleeSlots >= 4 && kind !== ZKIND_BOSS;
        const vx = holdOuter ? tanX : dirX;
        const vz = holdOuter ? tanZ : dirZ;
        moveSpd = holdOuter ? effectiveSpeed * 0.72 : effectiveSpeed;
        views.zX[i] = zx + vx * moveSpd * dt;
        views.zZ[i] = zz + vz * moveSpd * dt;
        views.zRotY[i] = Math.atan2(dirX, dirZ);
      }
    }

    views.zState[i] = st;
    views.zFlags[i] = flags;
    views.zMoveSpd[i] = moveSpd;
    views.zActionOut[i] = action;
    views.zTelegraphScale[i] = teleScale;
  }
  return rng;
}
