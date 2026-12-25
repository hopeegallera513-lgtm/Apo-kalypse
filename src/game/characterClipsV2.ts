// @ts-nocheck
import * as THREE from './three-shim';
import { CHARACTER_MOVESETS, CharacterClassId } from './characterMovesets';
import type { CharacterRig, ClassRigProportions, HumanoidBoneName } from './characterRig';
import { MOVESETS_V2, MovesetV2HitStep, resolveClipAlias } from './movesetsV2';

const _tmpOffsetQ = new THREE.Quaternion();
const _tmpFinalQ = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler();

export function makeRelRotTrack(
  rig: CharacterRig,
  boneName: HumanoidBoneName,
  times: number[],
  eulerOffsets: Array<[number, number, number]>
): THREE.QuaternionKeyframeTrack {
  const baseQ = rig.restQuaternions[boneName];
  const values: number[] = [];

  for (let i = 0; i < times.length; i++) {
    const [rx, ry, rz] = eulerOffsets[i];
    _tmpEuler.set(rx, ry, rz, 'XYZ');
    _tmpOffsetQ.setFromEuler(_tmpEuler);
    _tmpFinalQ.copy(baseQ).multiply(_tmpOffsetQ);
    values.push(_tmpFinalQ.x, _tmpFinalQ.y, _tmpFinalQ.z, _tmpFinalQ.w);
  }

  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values);
}

export function makeRelPosTrack(
  rig: CharacterRig,
  boneName: HumanoidBoneName,
  times: number[],
  posOffsets: Array<[number, number, number]>
): THREE.VectorKeyframeTrack {
  const baseP = rig.restPositions[boneName];
  const values: number[] = [];
  for (let i = 0; i < times.length; i++) {
    values.push(
      baseP.x + posOffsets[i][0],
      baseP.y + posOffsets[i][1],
      baseP.z + posOffsets[i][2]
    );
  }
  return new THREE.VectorKeyframeTrack(`${boneName}.position`, times, values);
}

/**
 * Legacy skill/charge clip aliases outside light-chain clips so older callers
 * map seamlessly onto the class's v2.0 animation set without mutating LEGACY_CLIP_ALIASES.
 */
export const EXTRA_LEGACY_CLIP_ALIASES: Record<string, string> = {
  Saber_Parry_Stance: 'Saber_ParryStance',
  Saber_Ultimate_Wave: 'Saber_BurstSovereign',
  Archer_FanSpread: 'Archer_ChargeTier1',
  Archer_ChargedPierce: 'Archer_ChargeTier2',
  Archer_GaleVolley: 'Archer_SkillArrowRain',
  Archer_Starfall: 'Archer_BurstSkyRune',
  Lancer_RapidBarrage: 'Lancer_SkillPierceRush',
  Lancer_MeteorLunge: 'Lancer_BurstMeteorCrater',
  Rider_GrapplePull: 'Rider_ChargeGrapple',
  Rider_MountSurge: 'Rider_BurstStampede',
  Caster_PrismBeam: 'Caster_ChannelSurge',
  Caster_SigilField: 'Caster_SkillHexField',
  Caster_VortexNova: 'Caster_BurstCrystalSpire',
  Assassin_ShadowBlink: 'Assassin_SkillShadowBlink',
  Assassin_PhantomSlash: 'Assassin_BurstShadowDome',
  Berserker_Warcry: 'Berserker_SkillWarcry',
  Berserker_Cataclysm: 'Berserker_BurstTectonic',
};

export function resolveCharacterClipName(
  classId: CharacterClassId,
  rawName: string,
  clips: Record<string, THREE.AnimationClip>
): string | null {
  if (clips[rawName]) return rawName;
  const v2Resolved = resolveClipAlias(rawName);
  if (clips[v2Resolved]) return v2Resolved;
  const extra = EXTRA_LEGACY_CLIP_ALIASES[rawName];
  if (extra && clips[extra]) return extra;
  if (rawName === 'finisher') {
    const counterName = CHARACTER_MOVESETS[classId].execCounterClip;
    if (clips[counterName]) return counterName;
  }
  return null;
}

function stepTimes(step: MovesetV2HitStep): {
  totalSec: number;
  wT: number;
  peakT: number;
  aT: number;
  t: number[];
} {
  const totalSec = Math.max(0.2, step.totalMs / 1000);
  const wT = Math.min(totalSec * 0.34, Math.max(0.032, step.windupMs / 1000));
  const peakT = Math.min(totalSec * 0.6, wT + Math.max(0.025, (step.activeMs * 0.52) / 1000));
  const aT = Math.min(totalSec * 0.8, wT + Math.max(0.055, step.activeMs / 1000));
  return { totalSec, wT, peakT, aT, t: [0, wT, peakT, aT, totalSec] };
}

function splitTimeline(step: MovesetV2HitStep, hitCount: number): { totalSec: number; times: number[] } {
  const totalSec = Math.max(0.22, step.totalMs / 1000);
  const wT = Math.min(totalSec * 0.28, Math.max(0.032, step.windupMs / 1000));
  const aEnd = Math.min(totalSec * 0.82, wT + Math.max(0.07, step.activeMs / 1000));
  const span = Math.max(0.05, aEnd - wT);
  const times = [0, wT];
  const segments = Math.max(1, hitCount);
  for (let i = 1; i <= segments; i++) {
    times.push(wT + (span * i) / segments);
  }
  times.push(totalSec);
  return { totalSec, times };
}

export function buildClassIdleClip(rig: CharacterRig, profile: ClassRigProportions): THREE.AnimationClip {
  const d = 2.4;
  const t = [0, 0.6, 1.2, 1.8, d];
  const cls = profile.classId;
  const h = profile.heightScale;
  const isCaster = cls === 'caster';

  const stanceSquat =
    cls === 'assassin'
      ? -0.11 * h
      : cls === 'rider'
      ? -0.05 * h
      : cls === 'berserker'
      ? -0.05 * h
      : isCaster
      ? 0.14 * h
      : 0;
  const hipDip =
    cls === 'berserker' ? 0.036 * h : cls === 'assassin' ? 0.03 * h : isCaster ? -0.06 * h : 0.02 * h;
  const chestPitch = cls === 'berserker' ? 0.095 : isCaster ? 0.034 : 0.044;
  const headScanY =
    cls === 'archer' ? 0.12 : cls === 'assassin' ? 0.1 : cls === 'rider' ? 0.08 : 0.04;
  const chestYaw =
    cls === 'archer'
      ? -0.22
      : cls === 'lancer'
      ? -0.24
      : cls === 'saber'
      ? -0.1
      : cls === 'rider'
      ? -0.14
      : cls === 'assassin'
      ? 0.14
      : 0;

  const armRIdle: Array<[number, number, number]> =
    cls === 'saber'
      ? [[-0.28, -0.16, -0.1], [-0.32, -0.14, -0.13], [-0.36, -0.12, -0.15], [-0.31, -0.14, -0.12], [-0.28, -0.16, -0.1]]
      : cls === 'archer'
      ? [[0.08, -0.14, -0.12], [0.05, -0.12, -0.14], [0.02, -0.1, -0.16], [0.06, -0.12, -0.13], [0.08, -0.14, -0.12]]
      : cls === 'lancer'
      ? [[0.18, -0.22, -0.14], [0.14, -0.18, -0.16], [0.1, -0.16, -0.18], [0.15, -0.18, -0.16], [0.18, -0.22, -0.14]]
      : cls === 'rider'
      ? [[0.16, -0.12, -0.2], [0.12, -0.09, -0.24], [0.09, -0.06, -0.26], [0.13, -0.1, -0.22], [0.16, -0.12, -0.2]]
      : isCaster
      ? [[-0.18, 0.02, -0.08], [-0.24, 0.06, -0.11], [-0.2, 0.03, -0.1], [-0.16, -0.02, -0.07], [-0.18, 0.02, -0.08]]
      : cls === 'assassin'
      ? [[0.18, -0.22, -0.18], [0.14, -0.18, -0.22], [0.1, -0.16, -0.25], [0.15, -0.19, -0.2], [0.18, -0.22, -0.18]]
      : [[0.12, -0.12, -0.16], [0.03, -0.06, -0.2], [-0.03, 0, -0.22], [0.05, -0.07, -0.18], [0.12, -0.12, -0.16]];

  const armLIdle: Array<[number, number, number]> =
    cls === 'saber'
      ? [[-0.14, 0.1, 0.06], [-0.18, 0.12, 0.08], [-0.2, 0.1, 0.09], [-0.16, 0.11, 0.07], [-0.14, 0.1, 0.06]]
      : cls === 'archer'
      ? [[-0.28, 0.16, 0.1], [-0.34, 0.18, 0.12], [-0.31, 0.15, 0.11], [-0.26, 0.14, 0.09], [-0.28, 0.16, 0.1]]
      : cls === 'lancer'
      ? [[-0.12, 0.12, 0.1], [-0.16, 0.14, 0.12], [-0.18, 0.12, 0.14], [-0.14, 0.13, 0.11], [-0.12, 0.12, 0.1]]
      : cls === 'rider'
      ? [[-0.18, 0.08, 0.16], [-0.22, 0.1, 0.18], [-0.2, 0.07, 0.2], [-0.17, 0.08, 0.17], [-0.18, 0.08, 0.16]]
      : isCaster
      ? [[-0.36, 0.22, 0.18], [-0.48, 0.32, 0.24], [-0.38, 0.16, 0.2], [-0.28, 0.25, 0.14], [-0.36, 0.22, 0.18]]
      : cls === 'assassin'
      ? [[0.18, 0.22, 0.18], [0.14, 0.18, 0.22], [0.1, 0.16, 0.25], [0.15, 0.19, 0.2], [0.18, 0.22, 0.18]]
      : [[0.06, 0.08, 0.14], [0.02, 0.06, 0.18], [-0.01, 0.04, 0.2], [0.03, 0.06, 0.16], [0.06, 0.08, 0.14]];

  const tracks: THREE.KeyframeTrack[] = [
    makeRelPosTrack(rig, 'Hips', t, [
      [0, stanceSquat, 0],
      [0, stanceSquat - hipDip * 0.55, 0],
      [0, stanceSquat - hipDip, 0],
      [0, stanceSquat - hipDip * 0.45, 0],
      [0, stanceSquat, 0],
    ]),
    makeRelRotTrack(rig, 'Spine', t, [
      [profile.torsoLeanRad * 0.45, chestYaw * 0.4, 0],
      [profile.torsoLeanRad * 0.45 + chestPitch * 0.3, chestYaw * 0.4 + 0.018, 0],
      [profile.torsoLeanRad * 0.45 - chestPitch * 0.4, chestYaw * 0.4, 0],
      [profile.torsoLeanRad * 0.45 - chestPitch * 0.2, chestYaw * 0.4 - 0.018, 0],
      [profile.torsoLeanRad * 0.45, chestYaw * 0.4, 0],
    ]),
    makeRelRotTrack(rig, 'Chest', t, [
      [profile.torsoLeanRad * 0.55, chestYaw * 0.6, 0],
      [profile.torsoLeanRad * 0.55 - chestPitch * 0.5, chestYaw * 0.6 + 0.026, 0],
      [profile.torsoLeanRad * 0.55 - chestPitch, chestYaw * 0.6, 0],
      [profile.torsoLeanRad * 0.55 - chestPitch * 0.4, chestYaw * 0.6 - 0.026, 0],
      [profile.torsoLeanRad * 0.55, chestYaw * 0.6, 0],
    ]),
    makeRelRotTrack(rig, 'Neck', t, [
      [-profile.torsoLeanRad * 0.4, -chestYaw * 0.35, 0],
      [-profile.torsoLeanRad * 0.4 + 0.015, -chestYaw * 0.35 + headScanY * 0.5, 0],
      [-profile.torsoLeanRad * 0.4 + 0.025, -chestYaw * 0.35, 0],
      [-profile.torsoLeanRad * 0.4 + 0.012, -chestYaw * 0.35 - headScanY * 0.5, 0],
      [-profile.torsoLeanRad * 0.4, -chestYaw * 0.35, 0],
    ]),
    makeRelRotTrack(rig, 'Head', t, [
      [0, -chestYaw * 0.45, 0],
      [0.02, -chestYaw * 0.45 + headScanY, 0.025],
      [0.032, -chestYaw * 0.45, 0],
      [0.018, -chestYaw * 0.45 - headScanY, -0.025],
      [0, -chestYaw * 0.45, 0],
    ]),
    makeRelRotTrack(rig, 'Clavicle_L', t, [
      [0, 0, 0],
      [0, 0, 0.028],
      [0, 0, 0.055],
      [0, 0, 0.024],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Clavicle_R', t, [
      [0, 0, 0],
      [0, 0, -0.028],
      [0, 0, -0.055],
      [0, 0, -0.024],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_R', t, armRIdle),
    makeRelRotTrack(rig, 'UpperArm_L', t, armLIdle),
    makeRelRotTrack(rig, 'Forearm_R', t, [
      [0, 0, 0],
      [-0.06, 0, 0],
      [-0.11, 0, 0],
      [-0.05, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Forearm_L', t, [
      [0, 0, 0],
      isCaster ? [-0.24, -0.12, 0.06] : [-0.05, 0, 0],
      isCaster ? [-0.36, -0.18, 0.12] : [-0.09, 0, 0],
      isCaster ? [-0.18, -0.08, 0.04] : [-0.04, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Hand_R', t, [
      [0, 0, 0],
      [0.04, 0.05, 0],
      [0.07, 0, 0],
      [0.03, -0.05, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Hand_L', t, [
      [0, 0, 0],
      [0.04, -0.06, 0],
      [0.08, 0, 0.05],
      [0.03, 0.06, 0],
      [0, 0, 0],
    ]),
  ];

  if (cls === 'assassin' || cls === 'rider') {
    const sq = cls === 'assassin' ? 1.15 : 0.72;
    tracks.push(
      makeRelRotTrack(rig, 'Thigh_L', t, [
        [-0.18 * sq, 0, 0.07],
        [-0.22 * sq, 0, 0.07],
        [-0.25 * sq, 0, 0.07],
        [-0.2 * sq, 0, 0.07],
        [-0.18 * sq, 0, 0.07],
      ]),
      makeRelRotTrack(rig, 'Shin_L', t, [
        [0.28 * sq, 0, 0],
        [0.35 * sq, 0, 0],
        [0.4 * sq, 0, 0],
        [0.32 * sq, 0, 0],
        [0.28 * sq, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Thigh_R', t, [
        [-0.12 * sq, 0, -0.07],
        [-0.16 * sq, 0, -0.07],
        [-0.19 * sq, 0, -0.07],
        [-0.15 * sq, 0, -0.07],
        [-0.12 * sq, 0, -0.07],
      ]),
      makeRelRotTrack(rig, 'Shin_R', t, [
        [0.22 * sq, 0, 0],
        [0.28 * sq, 0, 0],
        [0.32 * sq, 0, 0],
        [0.25 * sq, 0, 0],
        [0.22 * sq, 0, 0],
      ])
    );
    if (cls === 'assassin') {
      tracks.push(
        makeRelRotTrack(rig, 'Weapon_L', t, [[0, 0.25, 0.14], [0, 0.22, 0.16], [0, 0.25, 0.18], [0, 0.22, 0.16], [0, 0.25, 0.14]])
      );
    }
  } else if (isCaster) {
    tracks.push(
      makeRelRotTrack(rig, 'Thigh_L', t, [[-0.08, 0, 0.04], [-0.14, 0, 0.05], [-0.1, 0, 0.04], [-0.06, 0, 0.03], [-0.08, 0, 0.04]]),
      makeRelRotTrack(rig, 'Shin_L', t, [[0.22, 0, 0], [0.3, 0, 0], [0.24, 0, 0], [0.18, 0, 0], [0.22, 0, 0]]),
      makeRelRotTrack(rig, 'Foot_L', t, [[0.28, 0, 0], [0.34, 0, 0], [0.3, 0, 0], [0.24, 0, 0], [0.28, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_R', t, [[0.06, 0, -0.04], [0.02, 0, -0.05], [0.08, 0, -0.04], [0.1, 0, -0.03], [0.06, 0, -0.04]]),
      makeRelRotTrack(rig, 'Shin_R', t, [[0.14, 0, 0], [0.18, 0, 0], [0.12, 0, 0], [0.1, 0, 0], [0.14, 0, 0]]),
      makeRelRotTrack(rig, 'Foot_R', t, [[0.24, 0, 0], [0.3, 0, 0], [0.26, 0, 0], [0.22, 0, 0], [0.24, 0, 0]]),
      makeRelRotTrack(rig, 'Staff_Crystal', t, [[0, 0, 0], [0.08, 1.57, 0.06], [0, 3.14, 0], [-0.08, 4.71, -0.06], [0, 6.283, 0]])
    );
  } else if (cls === 'saber' || cls === 'lancer' || cls === 'berserker') {
    const wide = cls === 'berserker' ? 0.17 : 0.095;
    tracks.push(
      makeRelRotTrack(rig, 'Thigh_L', t, [[-0.1, 0.06, wide], [-0.12, 0.06, wide], [-0.14, 0.06, wide], [-0.11, 0.06, wide], [-0.1, 0.06, wide]]),
      makeRelRotTrack(rig, 'Shin_L', t, [[0.16, 0, 0], [0.2, 0, 0], [0.22, 0, 0], [0.18, 0, 0], [0.16, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_R', t, [[0.12, -0.08, -wide], [0.14, -0.08, -wide], [0.15, -0.08, -wide], [0.13, -0.08, -wide], [0.12, -0.08, -wide]]),
      makeRelRotTrack(rig, 'Shin_R', t, [[0.08, 0, 0], [0.1, 0, 0], [0.12, 0, 0], [0.09, 0, 0], [0.08, 0, 0]])
    );
  }

  return new THREE.AnimationClip('Idle', d, tracks);
}

export function buildClassGaitClip(
  rig: CharacterRig,
  profile: ClassRigProportions,
  name: 'Walk' | 'Run',
  duration: number,
  strideAmp: number
): THREE.AnimationClip {
  const s1 = duration / 6;
  const s2 = (duration * 2) / 6;
  const s3 = duration * 0.5;
  const s4 = (duration * 4) / 6;
  const s5 = (duration * 5) / 6;
  const t = [0, s1, s2, s3, s4, s5, duration];

  const cls = profile.classId;
  const isRun = strideAmp > 0.6;
  const isCaster = cls === 'caster';
  const h = profile.heightScale;
  const bounce = (isRun ? (isCaster ? 0.036 : 0.076) : isCaster ? 0.02 : 0.034) * h;
  const hoverBias = isCaster ? (isRun ? 0.14 : 0.09) * h : cls === 'assassin' && isRun ? -0.1 * h : 0;
  const sway = profile.hipSwayAmplitude;
  const lean =
    profile.torsoLeanRad +
    (isRun
      ? cls === 'assassin'
        ? 0.42
        : cls === 'lancer'
        ? 0.3
        : cls === 'berserker'
        ? 0.25
        : cls === 'rider'
        ? 0.32
        : cls === 'archer'
        ? 0.2
        : 0.18
      : 0.055);
  const armSwing =
    cls === 'archer' || isCaster
      ? strideAmp * 0.24
      : cls === 'assassin' && isRun
      ? strideAmp * 0.2
      : cls === 'lancer' && isRun
      ? strideAmp * 0.26
      : cls === 'saber' && isRun
      ? strideAmp * 0.42
      : strideAmp * 0.84;
  const backArmBiasR =
    cls === 'assassin' && isRun
      ? 1.12
      : cls === 'lancer' && isRun
      ? 0.52
      : cls === 'saber' && isRun
      ? 0.42
      : cls === 'rider' && isRun
      ? 0.55
      : cls === 'berserker' && isRun
      ? 0.32
      : isCaster && isRun
      ? -0.35
      : 0;
  const backArmBiasL =
    cls === 'assassin' && isRun
      ? 1.12
      : cls === 'archer' && isRun
      ? -0.32
      : isCaster && isRun
      ? 0.24
      : 0;

  const tracks: THREE.KeyframeTrack[] = [
    makeRelPosTrack(rig, 'Hips', t, [
      [-sway * 0.7, hoverBias - bounce * 0.45, 0],
      [-sway * 0.3, hoverBias + bounce * 0.85, 0],
      [sway * 0.35, hoverBias + bounce * 0.35, 0],
      [sway * 0.7, hoverBias - bounce * 0.45, 0],
      [sway * 0.3, hoverBias + bounce * 0.85, 0],
      [-sway * 0.35, hoverBias + bounce * 0.35, 0],
      [-sway * 0.7, hoverBias - bounce * 0.45, 0],
    ]),
    makeRelRotTrack(rig, 'Hips', t, [
      [0, 0.1, -sway * 0.6],
      [0, 0.038, 0],
      [0, -0.042, sway * 0.38],
      [0, -0.1, sway * 0.6],
      [0, -0.038, 0],
      [0, 0.042, -sway * 0.38],
      [0, 0.1, -sway * 0.6],
    ]),
    makeRelRotTrack(rig, 'Spine', t, [
      [lean * 0.44, -0.06, sway * 0.22],
      [lean * 0.44 - 0.022, -0.022, 0],
      [lean * 0.44, 0.032, -sway * 0.16],
      [lean * 0.44, 0.06, -sway * 0.22],
      [lean * 0.44 - 0.022, 0.022, 0],
      [lean * 0.44, -0.032, sway * 0.16],
      [lean * 0.44, -0.06, sway * 0.22],
    ]),
    makeRelRotTrack(rig, 'Chest', t, [
      [lean * 0.6, -0.095, 0],
      [lean * 0.6 - 0.028, -0.028, 0],
      [lean * 0.6, 0.045, 0],
      [lean * 0.6, 0.095, 0],
      [lean * 0.6 - 0.028, 0.028, 0],
      [lean * 0.6, -0.045, 0],
      [lean * 0.6, -0.095, 0],
    ]),
    makeRelRotTrack(rig, 'Neck', t, [
      [-lean * 0.46, 0.04, 0],
      [-lean * 0.46, 0.01, 0],
      [-lean * 0.46, -0.02, 0],
      [-lean * 0.46, -0.04, 0],
      [-lean * 0.46, -0.01, 0],
      [-lean * 0.46, 0.02, 0],
      [-lean * 0.46, 0.04, 0],
    ]),
    makeRelRotTrack(rig, 'Head', t, [
      [-lean * 0.46, 0.05, 0],
      [-lean * 0.46 + 0.02, 0.015, 0],
      [-lean * 0.46, -0.022, 0],
      [-lean * 0.46, -0.05, 0],
      [-lean * 0.46 + 0.02, -0.015, 0],
      [-lean * 0.46, 0.022, 0],
      [-lean * 0.46, 0.05, 0],
    ]),
    makeRelRotTrack(rig, 'Thigh_L', t, [
      [-strideAmp * (isCaster ? 0.56 : 1.02), 0, 0],
      [-strideAmp * (isCaster ? 0.18 : 0.28), 0, 0],
      [strideAmp * (isCaster ? 0.42 : 0.56), 0, 0],
      [strideAmp * (isCaster ? 0.64 : 0.92), 0, 0],
      [strideAmp * 0.15, 0, 0],
      [-strideAmp * (isCaster ? 0.46 : 0.76), 0, 0],
      [-strideAmp * (isCaster ? 0.56 : 1.02), 0, 0],
    ]),
    makeRelRotTrack(rig, 'Shin_L', t, [
      [0.14, 0, 0],
      [0.24, 0, 0],
      [0.18, 0, 0],
      [0.44, 0, 0],
      [strideAmp * 1.15, 0, 0],
      [0.46, 0, 0],
      [0.14, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Foot_L', t, [
      [isCaster ? 0.16 : -0.22, 0, 0],
      [0.06, 0, 0],
      [0.18, 0, 0],
      [0.36, 0, 0],
      [-0.14, 0, 0],
      [-0.24, 0, 0],
      [isCaster ? 0.16 : -0.22, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Toe_L', t, [
      [0.08, 0, 0],
      [0, 0, 0],
      [-0.18, 0, 0],
      [-0.42, 0, 0],
      [0.05, 0, 0],
      [0.12, 0, 0],
      [0.08, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Thigh_R', t, [
      [strideAmp * (isCaster ? 0.64 : 0.92), 0, 0],
      [strideAmp * 0.15, 0, 0],
      [-strideAmp * (isCaster ? 0.46 : 0.76), 0, 0],
      [-strideAmp * (isCaster ? 0.56 : 1.02), 0, 0],
      [-strideAmp * (isCaster ? 0.18 : 0.28), 0, 0],
      [strideAmp * (isCaster ? 0.42 : 0.56), 0, 0],
      [strideAmp * (isCaster ? 0.64 : 0.92), 0, 0],
    ]),
    makeRelRotTrack(rig, 'Shin_R', t, [
      [0.44, 0, 0],
      [strideAmp * 1.15, 0, 0],
      [0.46, 0, 0],
      [0.14, 0, 0],
      [0.24, 0, 0],
      [0.18, 0, 0],
      [0.44, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Foot_R', t, [
      [0.36, 0, 0],
      [-0.14, 0, 0],
      [-0.24, 0, 0],
      [isCaster ? 0.16 : -0.22, 0, 0],
      [0.06, 0, 0],
      [0.18, 0, 0],
      [0.36, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Toe_R', t, [
      [-0.42, 0, 0],
      [0.05, 0, 0],
      [0.12, 0, 0],
      [0.08, 0, 0],
      [0, 0, 0],
      [-0.18, 0, 0],
      [-0.42, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Clavicle_L', t, [
      [0, -0.065, 0],
      [0, -0.02, 0.025],
      [0, 0.032, 0],
      [0, 0.065, 0],
      [0, 0.02, 0.025],
      [0, -0.032, 0],
      [0, -0.065, 0],
    ]),
    makeRelRotTrack(rig, 'Clavicle_R', t, [
      [0, 0.065, 0],
      [0, 0.02, -0.025],
      [0, -0.032, 0],
      [0, -0.065, 0],
      [0, -0.02, -0.025],
      [0, 0.032, 0],
      [0, 0.065, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [
      [armSwing + backArmBiasL, 0, 0.06],
      [armSwing * 0.3 + backArmBiasL, 0, 0.04],
      [-armSwing * 0.45 + backArmBiasL, 0, 0.02],
      [-armSwing + backArmBiasL, 0, 0.06],
      [-armSwing * 0.3 + backArmBiasL, 0, 0.04],
      [armSwing * 0.45 + backArmBiasL, 0, 0.02],
      [armSwing + backArmBiasL, 0, 0.06],
    ]),
    makeRelRotTrack(rig, 'Forearm_L', t, [
      [-0.16, 0, 0],
      [-0.26, 0, 0],
      [-0.38, 0, 0],
      [-0.44, 0, 0],
      [-0.3, 0, 0],
      [-0.2, 0, 0],
      [-0.16, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [
      [-armSwing * 0.78 + backArmBiasR, 0, -0.06],
      [-armSwing * 0.25 + backArmBiasR, 0, -0.04],
      [armSwing * 0.35 + backArmBiasR, 0, -0.02],
      [armSwing * 0.78 + backArmBiasR, 0, -0.06],
      [armSwing * 0.25 + backArmBiasR, 0, -0.04],
      [-armSwing * 0.35 + backArmBiasR, 0, -0.02],
      [-armSwing * 0.78 + backArmBiasR, 0, -0.06],
    ]),
    makeRelRotTrack(rig, 'Forearm_R', t, [
      [-0.34, 0, 0],
      [-0.24, 0, 0],
      [-0.14, 0, 0],
      [-0.12, 0, 0],
      [-0.22, 0, 0],
      [-0.3, 0, 0],
      [-0.34, 0, 0],
    ]),
  ];

  return new THREE.AnimationClip(name, duration, tracks);
}

export function buildClassDashClip(rig: CharacterRig, profile: ClassRigProportions): THREE.AnimationClip {
  const d = 0.26;
  const t = [0, 0.05, 0.14, 0.21, d];
  const h = profile.heightScale;
  const cls = profile.classId;
  const isCaster = cls === 'caster';
  const lowCrouch = cls === 'assassin' || cls === 'rider';
  const leanChest = isCaster ? 0.28 : lowCrouch ? 0.58 : cls === 'berserker' ? 0.48 : 0.4;
  const hipDrop = isCaster ? 0.18 * h : lowCrouch ? -0.26 * h : -0.16 * h;

  const armR: Array<[number, number, number]> =
    cls === 'lancer'
      ? [[0, 0, 0], [-0.55, 0.08, -0.18], [-0.68, 0.1, -0.2], [-0.3, 0.04, -0.1], [0, 0, 0]]
      : cls === 'assassin'
      ? [[0, 0, 0], [1.1, -0.15, -0.28], [1.22, -0.18, -0.32], [0.5, -0.08, -0.14], [0, 0, 0]]
      : cls === 'berserker'
      ? [[0, 0, 0], [0.75, 0.18, -0.45], [0.85, 0.22, -0.52], [0.38, 0.1, -0.22], [0, 0, 0]]
      : [[0, 0, 0], [0.72, 0, -0.24], [0.82, 0, -0.28], [0.34, 0, -0.12], [0, 0, 0]];

  const armL: Array<[number, number, number]> =
    cls === 'archer'
      ? [[0, 0, 0], [-0.68, 0.32, 0.24], [-0.74, 0.36, 0.28], [-0.32, 0.14, 0.12], [0, 0, 0]]
      : cls === 'assassin'
      ? [[0, 0, 0], [1.1, 0.15, 0.28], [1.22, 0.18, 0.32], [0.5, 0.08, 0.14], [0, 0, 0]]
      : [[0, 0, 0], [0.68, 0, 0.24], [0.78, 0, 0.28], [0.34, 0, 0.12], [0, 0, 0]];

  return new THREE.AnimationClip('Dash', d, [
    makeRelPosTrack(rig, 'Hips', t, [
      [0, 0, 0],
      [0, hipDrop, 0.08],
      [0, hipDrop * 0.88, 0.16],
      [0, hipDrop * 0.4, 0.07],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Spine', t, [
      [0, 0, 0],
      [leanChest * 0.65, cls === 'berserker' ? -0.22 : 0, 0],
      [leanChest * 0.78, cls === 'berserker' ? -0.26 : 0, 0],
      [leanChest * 0.35, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Chest', t, [
      [0, 0, 0],
      [leanChest, cls === 'berserker' ? -0.28 : 0, 0],
      [leanChest * 1.1, cls === 'berserker' ? -0.32 : 0, 0],
      [leanChest * 0.42, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Head', t, [
      [0, 0, 0],
      [-leanChest * 0.9, 0, 0],
      [-leanChest, 0, 0],
      [-leanChest * 0.45, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Thigh_L', t, [
      [0, 0, 0],
      [isCaster ? 0.26 : -0.95, 0, 0],
      [isCaster ? 0.32 : -0.8, 0, 0],
      [isCaster ? 0.14 : -0.35, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Shin_L', t, [
      [0, 0, 0],
      [isCaster ? 0.44 : 0.95, 0, 0],
      [isCaster ? 0.5 : 0.74, 0, 0],
      [0.24, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Foot_L', t, [[0, 0, 0], [0.28, 0, 0], [0.24, 0, 0], [0.1, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Thigh_R', t, [
      [0, 0, 0],
      [isCaster ? 0.38 : 0.85, 0, 0],
      [isCaster ? 0.44 : 0.74, 0, 0],
      [0.28, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Shin_R', t, [[0, 0, 0], [0.35, 0, 0], [0.42, 0, 0], [0.18, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_L', t, armL),
    makeRelRotTrack(rig, 'UpperArm_R', t, armR),
  ]);
}

function buildSaberLightClip(rig: CharacterRig, step: MovesetV2HitStep): THREE.AnimationClip {
  const { totalSec, t } = stepTimes(step);
  const clip = step.clip;

  if (clip === 'Saber_Slash_L2R_Up') {
    return new THREE.AnimationClip(clip, totalSec, [
      makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, -0.07, -0.05], [0, -0.02, 0.09], [0, -0.02, 0.05], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [0.1, 0.24, 0], [-0.14, -0.3, 0], [-0.08, -0.18, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [0.14, 0.4, 0], [-0.2, -0.48, 0], [-0.1, -0.26, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [0.36, 0.35, -0.42], [-2.02, -0.74, 0.26], [-1.58, -0.42, 0.14], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [-0.45, 0, 0], [0.22, 0, 0], [0.1, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Hand_R', t, [[0, 0, 0], [0.16, 0.2, -0.2], [-0.22, -0.3, 0.24], [-0.1, -0.14, 0.1], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [0.24, 0.16, 0.22], [-1.15, -0.28, 0.28], [-0.6, -0.14, 0.14], [0, 0, 0]]),
    ]);
  }

  if (clip === 'saber_12') {
    return new THREE.AnimationClip(clip, totalSec, [
      makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, -0.06, -0.04], [0, -0.05, 0.12], [0, -0.03, 0.06], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [-0.08, -0.34, 0], [0.18, 0.42, 0], [0.1, 0.24, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.12, -0.52, 0], [0.24, 0.62, 0], [0.14, 0.36, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-1.46, 0.85, 0.38], [-0.72, -0.96, -0.45], [-0.46, -0.52, -0.22], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [-0.65, 0.2, 0], [0.26, -0.24, 0], [0.1, -0.1, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-0.88, -0.24, 0.3], [0.36, 0.22, 0.28], [0.18, 0.1, 0.14], [0, 0, 0]]),
    ]);
  }

  if (clip === 'saber_lunge_thrust') {
    return new THREE.AnimationClip(clip, totalSec, [
      makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, -0.08, -0.1], [0, -0.1, 0.22], [0, -0.05, 0.14], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [-0.1, -0.22, 0], [0.28, -0.32, 0], [0.16, -0.16, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.12, -0.38, 0], [0.36, -0.46, 0], [0.2, -0.24, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-0.35, 0.25, 0.24], [-1.56, -0.36, 0.2], [-1.05, -0.18, 0.1], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Forearm_L', t, [[0, 0, 0], [-0.85, 0, 0], [0.28, 0, 0], [0.12, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [0.55, -0.22, -0.24], [-1.58, 0.16, 0.14], [-1.1, 0.1, 0.08], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_R', t, [[0, 0, 0], [-0.15, 0, 0], [0.36, 0, 0], [0.18, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_L', t, [[0, 0, 0], [0.22, 0, 0], [-0.74, 0, 0], [-0.42, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Shin_L', t, [[0, 0, 0], [0.18, 0, 0], [0.68, 0, 0], [0.38, 0, 0], [0, 0, 0]]),
    ]);
  }

  // Saber_Overhead_Slam (finisher — 0.34m vertical hop into two-handed slam)
  return new THREE.AnimationClip(clip, totalSec, [
    makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, 0.34, -0.06], [0, -0.16, 0.22], [0, -0.1, 0.12], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [-0.3, -0.14, 0], [0.42, 0.16, 0], [0.24, 0.08, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.38, -0.2, 0], [0.54, 0.22, 0], [0.3, 0.12, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-2.72, 0.16, -0.14], [-0.28, 0.26, -0.16], [-0.34, 0.14, -0.08], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [-0.38, 0, 0], [0.24, 0, 0], [0.1, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-2.56, -0.16, 0.14], [-0.32, -0.24, 0.16], [-0.36, -0.14, 0.08], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Weapon_R', t, [[0, 0, 0], [-0.22, 0, 0], [0.4, 0, 0], [0.18, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Thigh_L', t, [[0, 0, 0], [-0.24, 0, 0], [-0.6, 0, 0.08], [-0.36, 0, 0.04], [0, 0, 0]]),
  ]);
}

function buildArcherLightClip(rig: CharacterRig, step: MovesetV2HitStep): THREE.AnimationClip {
  const clip = step.clip;

  if (clip === 'Archer_BackflipShot') {
    const totalSec = Math.max(0.24, step.totalMs / 1000);
    const ft = [0, totalSec * 0.16, totalSec * 0.4, totalSec * 0.64, totalSec * 0.84, totalSec];
    return new THREE.AnimationClip(clip, totalSec, [
      makeRelPosTrack(rig, 'Hips', ft, [
        [0, 0, 0],
        [0, -0.12, 0.04],
        [0, 0.48, -0.14],
        [0, 0.36, -0.24],
        [0, 0.06, -0.08],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Hips', ft, [
        [0, 0, 0],
        [-0.58, 0, 0],
        [-2.65, 0, 0],
        [-4.75, 0, 0],
        [-5.98, 0, 0],
        [-6.283, 0, 0],
      ]),
      makeRelRotTrack(rig, 'UpperArm_L', ft, [
        [0, 0, 0],
        [-1.08, 0.36, 0.14],
        [-1.48, 0.3, 0.1],
        [-1.28, 0.28, 0.1],
        [-0.72, 0.16, 0.05],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'UpperArm_R', ft, [
        [0, 0, 0],
        [-1.18, -0.44, -0.22],
        [-0.62, 0.26, -0.36],
        [-0.45, 0.16, -0.26],
        [-0.24, 0.08, -0.12],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Thigh_L', ft, [[0, 0, 0], [-0.48, 0, 0], [-1.18, 0, 0], [-0.92, 0, 0], [-0.32, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Shin_L', ft, [[0, 0, 0], [0.58, 0, 0], [1.38, 0, 0], [1.08, 0, 0], [0.36, 0, 0], [0, 0, 0]]),
    ]);
  }

  if (clip === 'archer_piercing_shot') {
    const { totalSec, t } = stepTimes(step);
    return new THREE.AnimationClip(clip, totalSec, [
      makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, -0.14, -0.06], [0, -0.12, -0.14], [0, -0.08, -0.08], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [-0.08, -0.34, 0], [-0.2, -0.22, 0], [-0.1, -0.12, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.06, -0.68, 0], [-0.16, -0.44, 0], [-0.08, -0.22, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Head', t, [[0, 0, 0], [0, 0.56, 0], [0.06, 0.36, 0], [0.02, 0.16, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-1.04, 0.5, 0.14], [-1.22, 0.44, 0.18], [-0.88, 0.3, 0.1], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-1.26, -0.62, -0.3], [-0.28, 0.44, -0.46], [-0.22, 0.24, -0.26], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [-1.18, 0, 0], [0.16, 0, 0], [-0.1, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_L', t, [[0, 0, 0], [-0.12, 0, 0.08], [0.24, 0, -0.06], [0.1, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_L', t, [[0, 0, 0], [-0.42, 0, 0.08], [-0.56, 0, 0.1], [-0.28, 0, 0.04], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_R', t, [[0, 0, 0], [0.36, 0, -0.08], [0.44, 0, -0.1], [0.2, 0, -0.04], [0, 0, 0]]),
    ]);
  }

  if (clip === 'archer_12') {
    const { totalSec, times } = splitTimeline(step, 2);
    return new THREE.AnimationClip(clip, totalSec, [
      makeRelPosTrack(rig, 'Hips', times, [[0, 0, 0], [0, -0.05, -0.04], [0, -0.02, 0.04], [0, -0.06, -0.03], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', times, [[0, 0, 0], [0.06, -0.48, 0], [0.04, -0.34, 0], [0.08, -0.54, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Head', times, [[0, 0, 0], [0, 0.42, 0], [0, 0.3, 0], [0, 0.46, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', times, [[0, 0, 0], [-0.96, 0.42, 0.1], [-0.94, 0.38, 0.1], [-1.0, 0.44, 0.1], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', times, [[0, 0, 0], [-1.18, -0.5, -0.25], [-0.42, 0.2, -0.36], [-1.2, -0.48, -0.25], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Forearm_R', times, [[0, 0, 0], [-0.98, 0, 0], [-0.12, 0, 0], [-0.98, 0, 0], [0, 0, 0]]),
    ]);
  }

  // archer_11
  const { totalSec, t } = stepTimes(step);
  return new THREE.AnimationClip(clip, totalSec, [
    makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, -0.06, -0.05], [0, -0.03, 0.04], [0, -0.02, 0.02], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [0.04, -0.22, 0], [0.06, -0.16, 0], [0.03, -0.1, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [0.06, -0.5, 0], [0.08, -0.42, 0], [0.04, -0.22, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Head', t, [[0, 0, 0], [0, 0.42, 0], [0.04, 0.34, 0], [0, 0.18, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-0.96, 0.44, 0.12], [-1.02, 0.42, 0.12], [-0.72, 0.28, 0.08], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Forearm_L', t, [[0, 0, 0], [0.14, 0, 0], [0.16, 0, 0], [0.06, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-1.18, -0.48, -0.24], [-0.42, 0.22, -0.38], [-0.32, 0.14, -0.22], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [-0.98, 0, 0], [-0.1, 0, 0], [-0.16, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Weapon_L', t, [[0, 0, 0], [-0.08, 0, 0.06], [0.16, 0, -0.04], [0.06, 0, 0], [0, 0, 0]]),
  ]);
}

function buildLancerLightClip(rig: CharacterRig, step: MovesetV2HitStep): THREE.AnimationClip {
  const { totalSec, t } = stepTimes(step);
  const clip = step.clip;

  if (clip === 'Lancer_TripleJab') {
    const jt = splitTimeline(step, 3).times;
    return new THREE.AnimationClip(clip, totalSec, [
      makeRelPosTrack(rig, 'Hips', jt, [[0, 0, 0], [0, -0.08, -0.06], [0, -0.1, 0.14], [0, -0.08, 0.06], [0, -0.1, 0.2], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', jt, [[0, 0, 0], [0.1, -0.35, 0], [0.28, 0.38, 0], [0.14, -0.25, 0], [0.34, 0.44, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', jt, [[0, 0, 0], [0.62, -0.22, -0.2], [-1.58, 0.2, 0.12], [0.46, -0.18, -0.15], [-1.66, 0.24, 0.14], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Forearm_R', jt, [[0, 0, 0], [-0.75, 0, 0], [0.42, 0, 0], [-0.65, 0, 0], [0.46, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', jt, [[0, 0, 0], [-0.45, 0.28, 0.24], [0.42, -0.2, 0.3], [-0.38, 0.22, 0.2], [0.48, -0.24, 0.34], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_R', jt, [[0, 0, 0], [-0.1, 0, 0], [0.28, 0, 0], [-0.08, 0, 0], [0.34, 0, 0], [0, 0, 0]]),
    ]);
  }

  if (clip === 'Lancer_HookPull') {
    return new THREE.AnimationClip(clip, totalSec, [
      makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, -0.08, 0.14], [0, -0.1, -0.16], [0, -0.05, -0.08], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [0.22, 0.26, 0], [-0.24, -0.42, 0], [-0.14, -0.22, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [0.28, 0.38, 0], [-0.28, -0.56, 0], [-0.16, -0.3, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-1.52, 0.24, 0.12], [0.48, -0.42, -0.36], [0.22, -0.22, -0.18], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [0.36, 0, 0], [-0.88, 0, 0], [-0.42, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-1.1, -0.18, 0.2], [0.32, 0.3, 0.32], [0.16, 0.14, 0.16], [0, 0, 0]]),
    ]);
  }

  if (clip === 'lancer_sweep_step') {
    return new THREE.AnimationClip(clip, totalSec, [
      makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, -0.06, -0.04], [0, -0.08, 0.14], [0, -0.04, 0.06], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Hips', t, [[0, 0, 0], [0, -0.52, 0], [0, 0.92, 0], [0, 0.42, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [-0.08, -0.34, 0], [0.16, 0.42, 0], [0.08, 0.2, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.1, -0.54, 0], [0.24, 0.68, 0], [0.14, 0.36, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-1.25, -0.78, -0.44], [-0.86, 0.94, 0.34], [-0.55, 0.5, 0.18], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-0.4, 0.38, 0.32], [0.55, -0.44, 0.36], [0.3, -0.22, 0.18], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_R', t, [[0, 0, 0], [0.1, -0.22, -0.24], [0.16, 0.3, 0.24], [0.08, 0.14, 0.1], [0, 0, 0]]),
    ]);
  }

  if (clip === 'Lancer_SpiralPierce') {
    const ct = [0, totalSec * 0.2, totalSec * 0.48, totalSec * 0.76, totalSec];
    return new THREE.AnimationClip(clip, totalSec, [
      makeRelPosTrack(rig, 'Hips', ct, [[0, 0, 0], [0, 0.22, -0.08], [0, 0.28, 0.28], [0, -0.06, 0.15], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Hips', ct, [[0, 0, 0], [0.32, 0, 0.6], [0.54, 0, 3.14], [0.28, 0, 5.45], [0, 0, 6.283]]),
      makeRelRotTrack(rig, 'UpperArm_R', ct, [[0, 0, 0], [-1.3, 0.18, -0.12], [-1.66, 0.2, 0.08], [-1.22, 0.12, 0.04], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Forearm_R', ct, [[0, 0, 0], [0.38, 0, 0], [0.48, 0, 0], [0.22, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', ct, [[0, 0, 0], [-1.1, -0.18, 0.18], [-1.42, -0.14, 0.12], [-0.95, -0.08, 0.08], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_R', ct, [[0, 0, 0], [-0.12, 0, -0.16], [0.28, 0, 0.22], [0.14, 0, 0.1], [0, 0, 0]]),
    ]);
  }

  // lancer_13 (vaulting chase thrust with 0.20m hop)
  return new THREE.AnimationClip(clip, totalSec, [
    makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, 0.12, -0.08], [0, 0.2, 0.24], [0, -0.06, 0.12], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.1, -0.38, 0], [0.32, 0.42, 0], [0.18, 0.22, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [0.68, -0.22, -0.2], [-1.6, 0.18, 0.12], [-1.12, 0.12, 0.06], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [-0.78, 0, 0], [0.44, 0, 0], [0.22, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Weapon_R', t, [[0, 0, 0], [-0.14, 0, 0], [0.34, 0, 0], [0.16, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Thigh_L', t, [[0, 0, 0], [0.22, 0, 0], [-0.74, 0, 0], [-0.42, 0, 0], [0, 0, 0]]),
  ]);
}

function buildRiderLightClip(rig: CharacterRig, step: MovesetV2HitStep): THREE.AnimationClip {
  const { totalSec, t } = stepTimes(step);
  const clip = step.clip;

  if (clip === 'rider_12') {
    const { times } = splitTimeline(step, 2);
    return new THREE.AnimationClip(clip, totalSec, [
      makeRelPosTrack(rig, 'Hips', times, [[0, 0, 0], [0, -0.08, -0.04], [0, -0.04, 0.12], [0, -0.06, 0.08], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Hips', times, [[0, 0, 0], [0, -0.9, 0], [0, 2.2, 0], [0, 4.6, 0], [0, 6.283, 0]]),
      makeRelRotTrack(rig, 'Chest', times, [[0, 0, 0], [0.2, -0.45, 0], [0.28, 0.45, 0], [0.2, 0.25, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', times, [[0, 0, 0], [-1.1, -0.35, -0.65], [-1.25, 0.35, -0.82], [-0.9, 0.2, -0.45], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', times, [[0, 0, 0], [-0.95, 0.4, 0.6], [-1.2, 0.32, 0.78], [-0.85, 0.18, 0.42], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_R', times, [[0, 0, 0], [0.1, -0.22, -0.18], [0.2, 0.28, 0.22], [0.12, 0.14, 0.1], [0, 0, 0]]),
    ]);
  }

  if (clip === 'Rider_LowSlide') {
    return new THREE.AnimationClip(clip, totalSec, [
      makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, -0.24, -0.08], [0, -0.4, 0.26], [0, -0.24, 0.16], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [-0.14, -0.22, 0], [-0.38, 0.3, 0], [-0.2, 0.16, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.16, -0.38, 0], [-0.34, 0.44, 0], [-0.18, 0.22, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [0.42, -0.3, -0.3], [-1.15, 0.72, -0.4], [-0.65, 0.36, -0.2], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_L', t, [[0, 0, 0], [0.22, 0, 0], [-0.96, 0, 0], [-0.52, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Shin_L', t, [[0, 0, 0], [0.2, 0, 0], [0.24, 0, 0], [0.14, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_R', t, [[0, 0, 0], [-0.16, 0, 0], [0.58, 0, 0], [0.3, 0, 0], [0, 0, 0]]),
    ]);
  }

  if (clip === 'Rider_PouchDetonate') {
    const { times } = splitTimeline(step, 2);
    return new THREE.AnimationClip(clip, totalSec, [
      makeRelPosTrack(rig, 'Hips', times, [[0, 0, 0], [0, -0.08, -0.06], [0, 0.28, 0.18], [0, -0.1, 0.22], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', times, [[0, 0, 0], [0.16, -0.32, 0], [-0.22, 0.2, 0], [0.38, 0.48, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_L', times, [[0, 0, 0], [0.26, 0, 0], [-1.24, 0, 0], [-0.62, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Shin_L', times, [[0, 0, 0], [0.28, 0, 0], [1.34, 0, 0], [0.68, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', times, [[0, 0, 0], [-1.8, -0.22, -0.24], [-2.1, -0.15, -0.18], [-0.38, 0.65, -0.24], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', times, [[0, 0, 0], [-0.6, 0.22, 0.22], [-1.25, 0.25, 0.26], [0.42, -0.28, 0.24], [0, 0, 0]]),
    ]);
  }

  // Rider_Cloakwhip
  return new THREE.AnimationClip(clip, totalSec, [
    makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, -0.06, -0.04], [0, -0.06, 0.12], [0, -0.03, 0.06], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.08, -0.44, 0], [0.24, 0.56, 0], [0.14, 0.3, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-1.18, -0.74, -0.42], [-0.74, 0.88, 0.28], [-0.48, 0.48, 0.14], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [-0.52, 0, 0], [0.28, 0, 0], [0.12, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-0.3, 0.24, 0.22], [0.38, -0.3, 0.28], [0.2, -0.15, 0.14], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Weapon_R', t, [[0, 0, 0], [-0.14, -0.18, -0.16], [0.26, 0.24, 0.2], [0.12, 0.1, 0.08], [0, 0, 0]]),
  ]);
}

function buildCasterLightClip(rig: CharacterRig, step: MovesetV2HitStep): THREE.AnimationClip {
  const { totalSec, t } = stepTimes(step);
  const clip = step.clip;

  if (clip === 'caster_12') {
    const { times } = splitTimeline(step, 3);
    return new THREE.AnimationClip(clip, totalSec, [
      makeRelPosTrack(rig, 'Hips', times, [[0, 0.08, 0], [0, 0.14, -0.06], [0, 0.12, -0.02], [0, 0.16, -0.05], [0, 0.12, -0.02], [0, 0.08, 0]]),
      makeRelRotTrack(rig, 'Chest', times, [[0, 0, 0], [-0.14, -0.32, 0], [0.2, 0.38, 0], [0.22, -0.38, 0], [0.14, 0.18, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', times, [[0, 0, 0], [-1.62, -0.22, -0.18], [-0.62, 0.28, 0.14], [-1.42, -0.18, -0.14], [-0.72, 0.2, 0.1], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Forearm_R', times, [[0, 0, 0], [-0.38, 0, 0], [0.2, 0, 0], [-0.3, 0, 0], [0.12, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', times, [[0, 0, 0], [-0.88, 0.26, 0.2], [-1.46, -0.2, 0.08], [-0.62, 0.24, 0.14], [-1.2, -0.12, 0.08], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Staff_Crystal', times, [[0, 0, 0], [0, 1.4, 0], [0, 2.8, 0], [0, 4.2, 0], [0, 5.4, 0], [0, 6.283, 0]]),
    ]);
  }

  if (clip === 'Caster_PillarDetonate') {
    return new THREE.AnimationClip(clip, totalSec, [
      makeRelPosTrack(rig, 'Hips', t, [[0, 0.1, 0], [0, 0.25, -0.04], [0, -0.04, 0.06], [0, 0.04, 0.02], [0, 0.1, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.2, -0.16, 0], [0.24, 0.16, 0], [0.1, 0.06, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-2.22, -0.16, -0.18], [-0.62, 0.12, 0.1], [-0.42, 0.06, 0.04], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [-0.36, 0, 0], [0.18, 0, 0], [0.06, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-1.72, 0.22, 0.26], [-0.92, -0.18, 0.34], [-0.56, -0.06, 0.16], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Staff_Crystal', t, [[0, 0, 0], [0, 1.8, 0], [0, 4.4, 0], [0, 5.6, 0], [0, 6.283, 0]]),
    ]);
  }

  // Caster_StaffPulse
  return new THREE.AnimationClip(clip, totalSec, [
    makeRelPosTrack(rig, 'Hips', t, [[0, 0.08, 0], [0, 0.12, -0.04], [0, 0.06, 0.06], [0, 0.07, 0.03], [0, 0.08, 0]]),
    makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [-0.1, -0.16, 0], [0.18, 0.2, 0], [0.1, 0.1, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.16, -0.3, 0], [0.24, 0.34, 0], [0.12, 0.14, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-1.68, -0.22, -0.18], [-0.64, 0.28, 0.14], [-0.48, 0.14, 0.08], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [-0.45, 0, 0], [0.25, 0, 0], [0.1, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-0.92, 0.28, 0.22], [-1.32, -0.18, 0.06], [-0.78, 0, 0.04], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Staff_Crystal', t, [[0, 0, 0], [0, 1.0, 0], [0, 2.4, 0], [0, 3.0, 0], [0, 3.14, 0]]),
  ]);
}

function buildAssassinLightClip(rig: CharacterRig, step: MovesetV2HitStep): THREE.AnimationClip {
  const { totalSec, t } = stepTimes(step);
  const clip = step.clip;

  if (clip === 'Assassin_Dagger_Cross') {
    const { times } = splitTimeline(step, 2);
    return new THREE.AnimationClip(clip, totalSec, [
      makeRelPosTrack(rig, 'Hips', times, [[0, 0, 0], [0, -0.12, -0.04], [0, -0.1, 0.12], [0, -0.08, 0.16], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', times, [[0, 0, 0], [0.2, 0, 0], [0.34, 0.22, 0], [0.34, -0.22, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', times, [[0, 0, 0], [-1.18, -0.9, -0.45], [-0.88, 0.94, 0.34], [-0.62, 0.45, 0.16], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', times, [[0, 0, 0], [-1.18, 0.9, 0.45], [-0.62, -0.45, -0.16], [-0.88, -0.94, -0.34], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_R', times, [[0, 0, 0], [0, -0.25, 0.22], [0, 0.3, -0.24], [0, 0.18, -0.12], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_L', times, [[0, 0, 0], [0, 0.25, -0.22], [0, -0.2, 0.18], [0, -0.3, 0.24], [0, 0, 0]]),
    ]);
  }

  if (clip === 'assassin_12') {
    return new THREE.AnimationClip(clip, totalSec, [
      makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, -0.11, -0.04], [0, -0.09, 0.1], [0, -0.05, 0.05], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [0.22, 0.45, 0], [0.28, -0.54, 0], [0.16, -0.28, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [0.32, 0.56, 0.36], [-1.52, -0.82, -0.24], [-0.95, -0.44, -0.12], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Forearm_L', t, [[0, 0, 0], [-0.52, 0, 0], [0.3, 0, 0], [0.12, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_L', t, [[0, 0, 0], [-0.25, 0, -0.2], [0.36, 0, 0.22], [0.18, 0, 0.1], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-0.5, -0.2, -0.2], [0.4, 0.2, -0.32], [0.2, 0.1, -0.16], [0, 0, 0]]),
    ]);
  }

  if (clip === 'Assassin_ScissorFlurry') {
    const { times } = splitTimeline(step, 3);
    return new THREE.AnimationClip(clip, totalSec, [
      makeRelPosTrack(rig, 'Hips', times, [[0, 0, 0], [0, -0.1, 0.04], [0, -0.12, 0.1], [0, -0.1, 0.14], [0, -0.08, 0.18], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', times, [[0, 0, 0], [0.24, -0.5, 0], [0.28, 0.52, 0], [0.28, -0.52, 0], [0.32, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', times, [[0, 0, 0], [-1.25, -0.65, -0.35], [-0.8, 0.85, -0.3], [-1.3, -0.65, -0.35], [-0.88, 0.82, 0.3], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', times, [[0, 0, 0], [-0.8, -0.85, 0.3], [-1.25, 0.65, 0.35], [-0.75, -0.85, 0.3], [-0.88, -0.82, -0.3], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_R', times, [[0, 0, 0], [-0.2, -0.2, 0], [0.22, 0.2, 0], [-0.24, -0.24, 0], [0.25, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_L', times, [[0, 0, 0], [0.2, 0.2, 0], [-0.22, -0.2, 0], [0.24, 0.24, 0], [-0.25, 0, 0], [0, 0, 0]]),
    ]);
  }

  if (clip === 'assassin_pivot_jab') {
    const st = [0, totalSec * 0.22, totalSec * 0.48, totalSec * 0.74, totalSec];
    return new THREE.AnimationClip(clip, totalSec, [
      makeRelPosTrack(rig, 'Hips', st, [[0, 0, 0], [0.08, -0.18, -0.02], [0.18, -0.2, 0.14], [0.1, -0.1, 0.08], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Hips', st, [[0, 0, 0], [0, -0.78, 0], [0, 0.785, 0], [0, 0.36, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', st, [[0, 0, 0], [0.24, -0.42, 0], [0.34, 0.46, 0], [0.18, 0.2, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', st, [[0, 0, 0], [0.58, -0.2, -0.28], [-1.56, 0.22, 0.14], [-0.95, 0.12, 0.06], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Forearm_R', st, [[0, 0, 0], [-0.72, 0, 0], [0.32, 0, 0], [0.14, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', st, [[0, 0, 0], [-0.88, 0.4, 0.48], [0.46, -0.26, 0.36], [0.2, -0.12, 0.18], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_R', st, [[0, 0, 0], [-0.22, 0, -0.16], [0.36, 0, 0.2], [0.14, 0, 0.08], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_L', st, [[0, 0, 0], [0.12, 0.2, 0.18], [-0.18, -0.24, -0.2], [-0.08, -0.1, -0.08], [0, 0, 0]]),
    ]);
  }

  // Assassin_Eviscerate (2-hit impale -> outward rip)
  const { times } = splitTimeline(step, 2);
  return new THREE.AnimationClip(clip, totalSec, [
    makeRelPosTrack(rig, 'Hips', times, [[0, 0, 0], [0, -0.16, -0.08], [0, -0.1, 0.24], [0, -0.06, 0.18], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Chest', times, [[0, 0, 0], [0.28, 0, 0], [0.42, 0, 0], [0.16, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_R', times, [[0, 0, 0], [0.6, -0.2, -0.24], [-1.54, 0.2, 0.12], [-0.72, -0.88, -0.48], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_L', times, [[0, 0, 0], [0.6, 0.2, 0.24], [-1.54, -0.2, -0.12], [-0.72, 0.88, 0.48], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Weapon_R', times, [[0, 0, 0], [-0.2, 0, 0], [0.36, 0, 0], [0.2, -0.35, -0.24], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Weapon_L', times, [[0, 0, 0], [-0.2, 0, 0], [0.36, 0, 0], [0.2, 0.35, 0.24], [0, 0, 0]]),
  ]);
}

function buildBerserkerLightClip(rig: CharacterRig, step: MovesetV2HitStep): THREE.AnimationClip {
  const { totalSec, t } = stepTimes(step);
  const clip = step.clip;

  if (clip === 'Berserker_Whirlwind') {
    const wt = [0, totalSec * 0.2, totalSec * 0.45, totalSec * 0.72, totalSec];
    return new THREE.AnimationClip(clip, totalSec, [
      makeRelPosTrack(rig, 'Hips', wt, [[0, 0, 0], [0, -0.1, -0.04], [0, -0.12, 0.12], [0, -0.08, 0.08], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Hips', wt, [[0, 0, 0], [0, -0.85, 0], [0, 2.35, 0], [0, 4.95, 0], [0, 6.283, 0]]),
      makeRelRotTrack(rig, 'Spine', wt, [[0, 0, 0], [0.16, 0.2, 0], [0.22, 0.28, 0], [0.16, 0.14, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', wt, [[0, 0, 0], [0.24, 0.28, 0], [0.28, 0.34, 0], [0.2, 0.18, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', wt, [[0, 0, 0], [-1.22, 0.18, -0.78], [-1.28, 0.24, -0.86], [-1.18, 0.14, -0.68], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', wt, [[0, 0, 0], [-1.12, -0.18, 0.72], [-1.18, -0.24, 0.78], [-1.06, -0.14, 0.6], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_R', wt, [[0, 0, 0], [0.16, 0, -0.14], [0.2, 0, -0.18], [0.12, 0, -0.1], [0, 0, 0]]),
    ]);
  }

  if (clip === 'Berserker_Earthshatter') {
    const { times } = splitTimeline(step, 2);
    return new THREE.AnimationClip(clip, totalSec, [
      makeRelPosTrack(rig, 'Hips', times, [[0, 0, 0], [0, 0.42, -0.08], [0, -0.22, 0.22], [0, -0.14, 0.16], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Spine', times, [[0, 0, 0], [-0.32, -0.14, 0], [0.42, 0.14, 0], [0.26, 0.08, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', times, [[0, 0, 0], [-0.4, -0.18, 0], [0.52, 0.18, 0], [0.32, 0.1, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', times, [[0, 0, 0], [-2.65, -0.18, 0.2], [-0.2, 0.24, -0.2], [-0.28, 0.14, -0.1], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', times, [[0, 0, 0], [-2.45, 0.18, -0.2], [-0.24, -0.24, 0.2], [-0.3, -0.14, 0.1], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_R', times, [[0, 0, 0], [-0.24, 0, 0], [0.4, 0, 0], [0.2, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_L', times, [[0, 0, 0], [-0.28, 0, 0], [-0.62, 0, 0.08], [-0.36, 0, 0.04], [0, 0, 0]]),
    ]);
  }

  // berserker_11
  return new THREE.AnimationClip(clip, totalSec, [
    makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, -0.07, -0.05], [0, -0.08, 0.12], [0, -0.04, 0.06], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [-0.08, -0.32, 0], [0.2, 0.38, 0], [0.12, 0.22, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.12, -0.5, 0], [0.28, 0.62, 0], [0.16, 0.36, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-1.32, -0.78, -0.45], [-0.78, 0.92, 0.3], [-0.52, 0.56, 0.15], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-1.05, -0.4, 0.28], [-0.65, 0.65, 0.25], [-0.4, 0.35, 0.14], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Weapon_R', t, [[0, 0, 0], [-0.14, -0.2, 0], [0.24, 0.28, 0], [0.1, 0.14, 0], [0, 0, 0]]),
  ]);
}

function buildChargeHoldClip(rig: CharacterRig, cls: CharacterClassId): THREE.AnimationClip {
  const clipName = CHARACTER_MOVESETS[cls].chargeHoldClip;
  if (cls === 'berserker') {
    const d = 0.42;
    const t = [0, 0.105, 0.21, 0.315, d];
    return new THREE.AnimationClip(clipName, d, [
      makeRelPosTrack(rig, 'Hips', t, [[0, -0.08, 0], [0, -0.1, 0.04], [0, -0.08, 0], [0, -0.1, 0.04], [0, -0.08, 0]]),
      makeRelRotTrack(rig, 'Hips', t, [[0, 0, 0], [0, 1.57, 0], [0, 3.1415, 0], [0, 4.712, 0], [0, 6.283, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0.28, 0.25, 0], [0.3, 0.25, 0], [0.28, 0.25, 0], [0.3, 0.25, 0], [0.28, 0.25, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[-1.18, 0.22, -0.78], [-1.22, 0.24, -0.82], [-1.18, 0.22, -0.78], [-1.22, 0.24, -0.82], [-1.18, 0.22, -0.78]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[-1.08, -0.22, 0.72], [-1.12, -0.24, 0.76], [-1.08, -0.22, 0.72], [-1.12, -0.24, 0.76], [-1.08, -0.22, 0.72]]),
      makeRelRotTrack(rig, 'Weapon_R', t, [[0.14, 0, -0.12], [0.18, 0, -0.15], [0.14, 0, -0.12], [0.18, 0, -0.15], [0.14, 0, -0.12]]),
    ]);
  }

  if (cls === 'caster') {
    const d = 0.56;
    const t = [0, 0.14, 0.28, 0.42, d];
    return new THREE.AnimationClip(clipName, d, [
      makeRelPosTrack(rig, 'Hips', t, [[0, 0.22, 0], [0, 0.28, 0], [0, 0.22, 0], [0, 0.26, 0], [0, 0.22, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[-0.14, 0, 0], [-0.18, 0.06, 0], [-0.14, 0, 0], [-0.18, -0.06, 0], [-0.14, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[-1.48, -0.16, -0.18], [-1.56, -0.14, -0.22], [-1.48, -0.16, -0.18], [-1.54, -0.18, -0.16], [-1.48, -0.16, -0.18]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[-1.44, 0.18, 0.2], [-1.52, 0.16, 0.24], [-1.44, 0.18, 0.2], [-1.5, 0.2, 0.18], [-1.44, 0.18, 0.2]]),
      makeRelRotTrack(rig, 'Staff_Crystal', t, [[0, 0, 0], [0, 1.57, 0], [0, 3.1415, 0], [0, 4.712, 0], [0, 6.283, 0]]),
    ]);
  }

  const d = 0.6;
  const t = [0, 0.15, 0.3, 0.45, d];

  if (cls === 'archer') {
    return new THREE.AnimationClip(clipName, d, [
      makeRelPosTrack(rig, 'Hips', t, [[0, -0.06, -0.04], [0, -0.08, -0.05], [0, -0.07, -0.04], [0, -0.08, -0.05], [0, -0.06, -0.04]]),
      makeRelRotTrack(rig, 'Chest', t, [[0.06, -0.58, 0], [0.08, -0.62, 0], [0.06, -0.6, 0], [0.08, -0.62, 0], [0.06, -0.58, 0]]),
      makeRelRotTrack(rig, 'Head', t, [[0, 0.5, 0], [0.02, 0.54, 0], [0, 0.52, 0], [0.02, 0.54, 0], [0, 0.5, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[-0.98, 0.46, 0.12], [-1.0, 0.48, 0.12], [-0.98, 0.46, 0.12], [-1.0, 0.48, 0.12], [-0.98, 0.46, 0.12]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[-1.18, -0.52, -0.26], [-1.22, -0.56, -0.28], [-1.2, -0.54, -0.27], [-1.22, -0.56, -0.28], [-1.18, -0.52, -0.26]]),
      makeRelRotTrack(rig, 'Forearm_R', t, [[-1.06, 0, 0], [-1.12, 0, 0], [-1.08, 0, 0], [-1.12, 0, 0], [-1.06, 0, 0]]),
    ]);
  }

  if (cls === 'assassin') {
    return new THREE.AnimationClip(clipName, d, [
      makeRelPosTrack(rig, 'Hips', t, [[0, -0.16, -0.04], [0, -0.19, -0.06], [0, -0.17, -0.05], [0, -0.19, -0.06], [0, -0.16, -0.04]]),
      makeRelRotTrack(rig, 'Chest', t, [[0.32, 0, 0], [0.36, 0.04, 0], [0.34, 0, 0], [0.36, -0.04, 0], [0.32, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[-0.95, 0.65, -0.2], [-1.0, 0.68, -0.22], [-0.96, 0.66, -0.2], [-1.0, 0.68, -0.22], [-0.95, 0.65, -0.2]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[-0.95, -0.65, 0.2], [-1.0, -0.68, 0.22], [-0.96, -0.66, 0.2], [-1.0, -0.68, 0.22], [-0.95, -0.65, 0.2]]),
      makeRelRotTrack(rig, 'Weapon_L', t, [[0, 0, 0.08], [0.08, 0, 0.12], [0, 0, 0.08], [0.08, 0, 0.12], [0, 0, 0.08]]),
    ]);
  }

  // Saber, Lancer, Rider coiled brace loop
  const armR: [number, number, number] =
    cls === 'lancer' ? [0.62, -0.24, -0.2] : cls === 'rider' ? [0.38, -0.32, -0.34] : [-0.45, -0.45, -0.32];
  const armL: [number, number, number] =
    cls === 'saber' ? [-0.52, 0.35, 0.28] : cls === 'rider' ? [-0.88, 0.36, 0.24] : [-0.42, 0.22, 0.22];
  return new THREE.AnimationClip(clipName, d, [
    makeRelPosTrack(rig, 'Hips', t, [[0, -0.1, -0.06], [0, -0.12, -0.07], [0, -0.1, -0.06], [0, -0.12, -0.07], [0, -0.1, -0.06]]),
    makeRelRotTrack(rig, 'Chest', t, [[0.14, -0.34, 0], [0.16, -0.38, 0], [0.14, -0.34, 0], [0.16, -0.38, 0], [0.14, -0.34, 0]]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [armR, [armR[0] - 0.04, armR[1], armR[2]], armR, [armR[0] - 0.04, armR[1], armR[2]], armR]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [armL, [armL[0] - 0.04, armL[1], armL[2]], armL, [armL[0] - 0.04, armL[1], armL[2]], armL]),
    makeRelRotTrack(rig, 'Weapon_R', t, [[0, 0, 0], [-0.08, 0, -0.05], [0, 0, 0], [-0.08, 0, -0.05], [0, 0, 0]]),
  ]);
}

function buildChargeReleaseClips(rig: CharacterRig, cls: CharacterClassId): Array<[string, THREE.AnimationClip]> {
  const ms = CHARACTER_MOVESETS[cls];
  const res: Array<[string, THREE.AnimationClip]> = [];

  if (cls === 'saber') {
    const d = 0.48;
    const t = [0, 0.1, 0.24, 0.36, d];
    res.push([
      ms.chargeReleaseClip,
      new THREE.AnimationClip(ms.chargeReleaseClip, d, [
        makeRelPosTrack(rig, 'Hips', t, [[0, -0.06, -0.08], [0, -0.08, -0.1], [0, -0.06, 0.24], [0, -0.04, 0.12], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Chest', t, [[0, -0.4, 0], [-0.14, -0.52, 0], [0.34, 0.46, 0], [0.18, 0.24, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', t, [[0.45, -0.25, -0.2], [0.68, -0.26, -0.22], [-1.62, 0.2, 0.12], [-1.05, 0.12, 0.06], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_L', t, [[-0.4, 0.24, 0.22], [-0.5, 0.26, 0.24], [0.48, -0.24, 0.28], [0.24, -0.12, 0.14], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Weapon_R', t, [[0, 0, 0], [-0.16, 0, 0], [0.4, 0, 0], [0.18, 0, 0], [0, 0, 0]]),
      ]),
    ]);
  } else if (cls === 'archer') {
    const buildBowRelease = (name: string, d: number, recoil: number) => {
      const t = [0, 0.08, 0.2, 0.34, d];
      return new THREE.AnimationClip(name, d, [
        makeRelPosTrack(rig, 'Hips', t, [[0, -0.06, -0.04], [0, -0.08, -0.06], [0, -0.04, -0.12 * recoil], [0, -0.02, -0.05 * recoil], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Chest', t, [[0.06, -0.56, 0], [0.08, -0.64, 0], [-0.08 * recoil, -0.44, 0], [0, -0.24, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_L', t, [[-0.98, 0.46, 0.12], [-1.02, 0.48, 0.12], [-1.14, 0.4, 0.1], [-0.76, 0.28, 0.06], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', t, [[-1.18, -0.52, -0.26], [-1.24, -0.56, -0.28], [-0.32, 0.32, -0.44], [-0.24, 0.18, -0.24], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Forearm_R', t, [[-1.02, 0, 0], [-1.12, 0, 0], [0.08, 0, 0], [-0.12, 0, 0], [0, 0, 0]]),
      ]);
    };
    if (ms.chargeAltClip) res.push([ms.chargeAltClip, buildBowRelease(ms.chargeAltClip, 0.38, 0.7)]);
    res.push([ms.chargeReleaseClip, buildBowRelease(ms.chargeReleaseClip, 0.46, 1.25)]);
  } else if (cls === 'lancer') {
    const d = 0.56;
    const t = [0, 0.12, 0.28, 0.44, d];
    res.push([
      ms.chargeReleaseClip,
      new THREE.AnimationClip(ms.chargeReleaseClip, d, [
        makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, 0.14, -0.06], [0, 0.18, 0.28], [0, -0.04, 0.14], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Hips', t, [[0, 0, 0], [0.24, 0, 0.5], [0.4, 0, 3.14], [0.2, 0, 5.4], [0, 0, 6.283]]),
        makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-1.35, 0.18, -0.1], [-1.64, 0.2, 0.08], [-1.2, 0.12, 0.04], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [0.36, 0, 0], [0.48, 0, 0], [0.22, 0, 0], [0, 0, 0]]),
      ]),
    ]);
  } else if (cls === 'rider') {
    const d = 0.44;
    const t = [0, 0.1, 0.22, 0.34, d];
    res.push([
      ms.chargeReleaseClip,
      new THREE.AnimationClip(ms.chargeReleaseClip, d, [
        makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, -0.14, -0.06], [0, -0.12, 0.24], [0, -0.06, 0.12], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [0.26, -0.44, 0], [0.44, 0.48, 0], [0.22, 0.24, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-1.38, 0.36, 0.2], [-1.64, -0.26, 0.12], [-0.9, -0.12, 0.06], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [0.58, -0.2, -0.24], [-1.28, 0.32, -0.26], [-0.6, 0.16, -0.12], [0, 0, 0]]),
      ]),
    ]);
  } else if (cls === 'caster') {
    const d = 0.44;
    const t = [0, 0.1, 0.22, 0.34, d];
    res.push([
      ms.chargeReleaseClip,
      new THREE.AnimationClip(ms.chargeReleaseClip, d, [
        makeRelPosTrack(rig, 'Hips', t, [[0, 0.18, 0], [0, 0.24, -0.04], [0, 0.1, 0.08], [0, 0.08, 0.04], [0, 0.08, 0]]),
        makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.22, 0, 0], [0.26, 0, 0], [0.12, 0, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-1.75, -0.2, -0.18], [-1.42, 0.22, 0.1], [-0.8, 0.1, 0.05], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-1.65, 0.2, 0.18], [-1.36, -0.22, -0.1], [-0.75, -0.1, -0.05], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Staff_Crystal', t, [[0, 0, 0], [0, 1.8, 0], [0, 4.2, 0], [0, 5.6, 0], [0, 6.283, 0]]),
      ]),
    ]);
  } else if (cls === 'assassin') {
    const d = 0.36;
    const t = [0, 0.07, 0.15, 0.24, d];
    res.push([
      ms.chargeReleaseClip,
      new THREE.AnimationClip(ms.chargeReleaseClip, d, [
        makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, -0.14, 0.08], [0, -0.12, 0.18], [0, -0.08, 0.12], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [0.3, -0.52, 0], [0.34, 0.56, 0], [0.28, -0.36, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-1.25, -0.75, -0.38], [-0.82, 0.92, -0.28], [-1.18, -0.68, -0.32], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-0.82, -0.88, 0.32], [-1.25, 0.72, 0.38], [-0.82, -0.8, 0.28], [0, 0, 0]]),
      ]),
    ]);
  } else {
    const d = 0.5;
    const t = [0, 0.14, 0.28, 0.4, d];
    res.push([
      ms.chargeReleaseClip,
      new THREE.AnimationClip(ms.chargeReleaseClip, d, [
        makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, 0.2, -0.06], [0, -0.18, 0.2], [0, -0.1, 0.12], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.38, 0, 0], [0.54, 0.14, 0], [0.28, 0.08, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-2.68, -0.16, 0.18], [-0.24, 0.22, -0.18], [-0.3, 0.12, -0.1], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-2.48, 0.16, -0.18], [-0.28, -0.22, 0.18], [-0.32, -0.12, 0.1], [0, 0, 0]]),
      ]),
    ]);
  }

  return res;
}

function buildSkillAndBurstClips(rig: CharacterRig, cls: CharacterClassId): Array<[string, THREE.AnimationClip]> {
  const ms = CHARACTER_MOVESETS[cls];
  const s1 = ms.skills.skill1;
  const s2 = ms.skills.skill2;
  const res: Array<[string, THREE.AnimationClip]> = [];

  // Skill E
  const d1 = 0.42;
  const t1 = [0, d1 * 0.22, d1 * 0.52, d1 * 0.78, d1];
  if (cls === 'saber') {
    // Saber_ParryStance (brace guard loopable pose) + Saber_ParryRiposte (counter burst)
    res.push([
      s1.animClip,
      new THREE.AnimationClip(s1.animClip, d1, [
        makeRelPosTrack(rig, 'Hips', t1, [[0, 0, 0], [0, -0.1, -0.06], [0, -0.1, -0.06], [0, -0.06, -0.03], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Chest', t1, [[0, 0, 0], [0.12, 0.48, -0.08], [0.12, 0.48, -0.08], [0.08, 0.28, -0.04], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', t1, [[0, 0, 0], [-1.38, 0.72, 0.36], [-1.42, 0.74, 0.38], [-0.95, 0.45, 0.2], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_L', t1, [[0, 0, 0], [-0.96, -0.4, 0.35], [-1.0, -0.42, 0.36], [-0.62, -0.24, 0.2], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Weapon_R', t1, [[0, 0, 0], [-0.25, 0, 0.16], [-0.28, 0, 0.18], [-0.14, 0, 0.08], [0, 0, 0]]),
      ]),
    ]);
    if (s1.altAnimClip) {
      res.push([
        s1.altAnimClip,
        new THREE.AnimationClip(s1.altAnimClip, 0.38, [
          makeRelPosTrack(rig, 'Hips', [0, 0.06, 0.16, 0.28, 0.38], [[0, -0.08, -0.06], [0, -0.06, 0.1], [0, -0.02, 0.24], [0, -0.02, 0.14], [0, 0, 0]]),
          makeRelRotTrack(rig, 'Chest', [0, 0.06, 0.16, 0.28, 0.38], [[0.12, 0.5, 0], [0.22, -0.62, 0.1], [0.26, -0.76, 0.12], [0.14, -0.4, 0.06], [0, 0, 0]]),
          makeRelRotTrack(rig, 'UpperArm_R', [0, 0.06, 0.16, 0.28, 0.38], [[-1.4, 0.72, 0.38], [-1.05, -0.92, -0.32], [-0.72, -1.04, -0.38], [-0.42, -0.5, -0.18], [0, 0, 0]]),
          makeRelRotTrack(rig, 'UpperArm_L', [0, 0.06, 0.16, 0.28, 0.38], [[-0.96, -0.4, 0.35], [0.44, 0.24, 0.3], [0.56, 0.3, 0.34], [0.28, 0.14, 0.16], [0, 0, 0]]),
        ]),
      ]);
    }
  } else if (cls === 'archer') {
    res.push([
      s1.animClip,
      new THREE.AnimationClip(s1.animClip, d1, [
        makeRelPosTrack(rig, 'Hips', t1, [[0, 0, 0], [0, -0.06, -0.05], [0, 0.14, 0.04], [0, -0.04, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Chest', t1, [[0, 0, 0], [-0.38, -0.48, 0], [-0.26, -0.42, 0], [-0.1, -0.2, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_L', t1, [[0, 0, 0], [-2.08, 0.32, 0.12], [-1.92, 0.3, 0.1], [-1.0, 0.2, 0.05], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', t1, [[0, 0, 0], [-1.84, -0.46, -0.22], [-0.85, 0.24, -0.42], [-0.42, 0.12, -0.2], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Forearm_R', t1, [[0, 0, 0], [-1.15, 0, 0], [-0.1, 0, 0], [-0.15, 0, 0], [0, 0, 0]]),
      ]),
    ]);
  } else if (cls === 'lancer') {
    const bt = [0, d1 * 0.16, d1 * 0.34, d1 * 0.52, d1 * 0.72, d1];
    res.push([
      s1.animClip,
      new THREE.AnimationClip(s1.animClip, d1, [
        makeRelPosTrack(rig, 'Hips', bt, [[0, 0, 0], [0, -0.1, -0.06], [0, -0.08, 0.18], [0, -0.1, 0.08], [0, -0.08, 0.22], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Chest', bt, [[0, 0, 0], [-0.2, -0.45, 0], [0.38, 0.48, 0], [0.16, -0.35, 0], [0.42, 0.52, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', bt, [[0, 0, 0], [0.7, -0.22, -0.18], [-1.64, 0.22, 0.12], [0.55, -0.2, -0.16], [-1.68, 0.26, 0.14], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Forearm_R', bt, [[0, 0, 0], [-0.8, 0, 0], [0.46, 0, 0], [-0.7, 0, 0], [0.48, 0, 0], [0, 0, 0]]),
      ]),
    ]);
  } else if (cls === 'rider') {
    res.push([
      s1.animClip,
      new THREE.AnimationClip(s1.animClip, d1, [
        makeRelPosTrack(rig, 'Hips', t1, [[0, 0, 0], [0, -0.14, -0.06], [0, -0.08, 0.26], [0, -0.06, 0.14], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Spine', t1, [[0, 0, 0], [0.22, -0.32, 0], [0.42, 0.36, 0], [0.2, 0.18, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Chest', t1, [[0, 0, 0], [0.28, -0.45, 0], [0.52, 0.48, 0], [0.24, 0.24, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_L', t1, [[0, 0, 0], [-1.35, 0.35, 0.2], [-1.62, -0.25, 0.12], [-0.9, -0.1, 0.06], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', t1, [[0, 0, 0], [0.55, -0.2, -0.24], [-1.25, 0.3, -0.25], [-0.6, 0.16, -0.14], [0, 0, 0]]),
      ]),
    ]);
  } else if (cls === 'caster') {
    res.push([
      s1.animClip,
      new THREE.AnimationClip(s1.animClip, d1, [
        makeRelPosTrack(rig, 'Hips', t1, [[0, 0.08, 0], [0, 0.24, -0.04], [0, 0.16, 0.04], [0, 0.14, 0], [0, 0.08, 0]]),
        makeRelRotTrack(rig, 'Chest', t1, [[0, 0, 0], [-0.26, 0, 0], [0.2, 0, 0], [0.08, 0, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', t1, [[0, 0, 0], [-2.35, -0.25, -0.35], [-1.35, 0.3, -0.62], [-0.85, 0.18, -0.32], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_L', t1, [[0, 0, 0], [-2.25, 0.25, 0.35], [-1.25, -0.3, 0.62], [-0.75, -0.18, 0.32], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Staff_Crystal', t1, [[0, 0, 0], [0, 2.2, 0], [0, 4.6, 0], [0, 5.8, 0], [0, 6.283, 0]]),
      ]),
    ]);
  } else if (cls === 'assassin') {
    res.push([
      s1.animClip,
      new THREE.AnimationClip(s1.animClip, 0.34, [
        makeRelPosTrack(rig, 'Hips', [0, 0.07, 0.17, 0.26, 0.34], [[0, 0, 0], [0, -0.18, -0.08], [0, -0.12, 0.28], [0, -0.08, 0.14], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Hips', [0, 0.07, 0.17, 0.26, 0.34], [[0, 0, 0], [0, -0.55, 0], [0, 0.45, 0], [0, 0.22, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Chest', [0, 0.07, 0.17, 0.26, 0.34], [[0, 0, 0], [0.28, -0.4, 0], [0.38, 0.48, 0], [0.18, 0.24, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', [0, 0.07, 0.17, 0.26, 0.34], [[0, 0, 0], [-0.9, -0.5, -0.4], [-1.45, 0.72, -0.65], [-0.75, 0.36, -0.32], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_L', [0, 0.07, 0.17, 0.26, 0.34], [[0, 0, 0], [-0.9, 0.5, 0.4], [-1.45, -0.72, 0.65], [-0.75, -0.36, 0.32], [0, 0, 0]]),
      ]),
    ]);
  } else {
    res.push([
      s1.animClip,
      new THREE.AnimationClip(s1.animClip, d1, [
        makeRelPosTrack(rig, 'Hips', t1, [[0, 0, 0], [0, -0.14, -0.07], [0, 0.06, 0.06], [0, -0.08, 0.08], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Chest', t1, [[0, 0, 0], [0.28, 0, 0], [-0.54, 0, 0], [-0.24, 0, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Head', t1, [[0, 0, 0], [0.18, 0, 0], [-0.64, 0, 0], [-0.24, 0, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', t1, [[0, 0, 0], [0.44, -0.28, -0.34], [0.52, 0.22, -0.98], [0.22, 0.12, -0.42], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_L', t1, [[0, 0, 0], [0.44, 0.28, 0.34], [0.52, -0.22, 0.98], [0.22, -0.12, 0.42], [0, 0, 0]]),
      ]),
    ]);
  }

  // Burst Q
  const d2 = 0.56;
  const t2 = [0, d2 * 0.22, d2 * 0.46, d2 * 0.72, d2];
  if (cls === 'saber') {
    res.push([
      s2.animClip,
      new THREE.AnimationClip(s2.animClip, d2, [
        makeRelPosTrack(rig, 'Hips', t2, [[0, 0, 0], [0, 0.18, -0.08], [0, 0.24, -0.04], [0, -0.16, 0.24], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Spine', t2, [[0, 0, 0], [-0.28, 0, 0], [-0.32, 0, 0], [0.38, 0, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Chest', t2, [[0, 0, 0], [-0.36, 0, 0], [-0.4, 0, 0], [0.54, 0.2, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', t2, [[0, 0, 0], [-2.8, 0.18, -0.14], [-2.85, 0.18, -0.14], [-0.42, 0.26, -0.12], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_L', t2, [[0, 0, 0], [-2.65, -0.18, 0.14], [-2.7, -0.18, 0.14], [-0.46, -0.24, 0.12], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Weapon_R', t2, [[0, 0, 0], [-0.24, 0, 0], [-0.24, 0, 0], [0.44, 0, 0], [0, 0, 0]]),
      ]),
    ]);
  } else if (cls === 'archer') {
    res.push([
      s2.animClip,
      new THREE.AnimationClip(s2.animClip, d2, [
        makeRelPosTrack(rig, 'Hips', t2, [[0, 0, 0], [0, 0.36, -0.06], [0, 0.48, -0.1], [0, 0.06, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Hips', t2, [[0, 0, 0], [0, 1.57, 0], [0, 3.14, 0], [0, 5.2, 0], [0, 6.283, 0]]),
        makeRelRotTrack(rig, 'Chest', t2, [[0, 0, 0], [-0.34, -0.46, 0], [0.28, -0.42, 0], [0.08, -0.16, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_L', t2, [[0, 0, 0], [-2.05, 0.32, 0.12], [-0.65, 0.3, 0.1], [-0.95, 0.2, 0.05], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', t2, [[0, 0, 0], [-1.82, -0.45, -0.22], [-0.85, 0.24, -0.42], [-0.42, 0.12, -0.2], [0, 0, 0]]),
      ]),
    ]);
  } else if (cls === 'lancer') {
    res.push([
      s2.animClip,
      new THREE.AnimationClip(s2.animClip, d2, [
        makeRelPosTrack(rig, 'Hips', t2, [[0, 0, 0], [0, 0.48, -0.08], [0, -0.18, 0.28], [0, -0.08, 0.16], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Spine', t2, [[0, 0, 0], [-0.26, -0.28, 0], [0.46, 0.3, 0], [0.22, 0.16, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Chest', t2, [[0, 0, 0], [-0.3, -0.48, 0], [0.62, 0.52, 0], [0.28, 0.28, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', t2, [[0, 0, 0], [-2.45, -0.24, -0.18], [-1.62, 0.26, 0.14], [-1.3, 0.14, 0.06], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Weapon_R', t2, [[0, 0, 0], [-0.18, 0, 0], [0.36, 0, 0], [0.18, 0, 0], [0, 0, 0]]),
      ]),
    ]);
  } else if (cls === 'rider') {
    res.push([
      s2.animClip,
      new THREE.AnimationClip(s2.animClip, d2, [
        makeRelPosTrack(rig, 'Hips', t2, [[0, 0, 0], [0, -0.14, -0.06], [0, 0.2, 0.28], [0, -0.06, 0.14], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Spine', t2, [[0, 0, 0], [0.22, -0.32, 0], [0.44, 0.36, 0], [0.2, 0.18, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Chest', t2, [[0, 0, 0], [0.28, -0.45, 0], [0.54, 0.48, 0], [0.24, 0.24, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_L', t2, [[0, 0, 0], [-1.35, 0.35, 0.2], [-1.62, -0.25, 0.12], [-0.9, -0.1, 0.06], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', t2, [[0, 0, 0], [0.55, -0.2, -0.24], [-1.25, 0.3, -0.25], [-0.6, 0.16, -0.14], [0, 0, 0]]),
      ]),
    ]);
  } else if (cls === 'caster') {
    res.push([
      s2.animClip,
      new THREE.AnimationClip(s2.animClip, d2, [
        makeRelPosTrack(rig, 'Hips', t2, [[0, 0.08, 0], [0, 0.44, -0.04], [0, 0.3, 0.04], [0, 0.14, 0], [0, 0.08, 0]]),
        makeRelRotTrack(rig, 'Chest', t2, [[0, 0, 0], [-0.28, 0, 0], [0.22, 0, 0], [0.08, 0, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Head', t2, [[0, 0, 0], [-0.3, 0, 0], [0.12, 0, 0], [0.05, 0, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', t2, [[0, 0, 0], [-2.35, -0.25, -0.35], [-1.35, 0.3, -0.62], [-0.85, 0.18, -0.32], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_L', t2, [[0, 0, 0], [-2.25, 0.25, 0.35], [-1.25, -0.3, 0.62], [-0.75, -0.18, 0.32], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Staff_Crystal', t2, [[0, 0, 0], [0, 2.2, 0], [0, 4.6, 0], [0, 5.8, 0], [0, 6.283, 0]]),
      ]),
    ]);
  } else if (cls === 'assassin') {
    res.push([
      s2.animClip,
      new THREE.AnimationClip(s2.animClip, d2, [
        makeRelPosTrack(rig, 'Hips', t2, [[0, 0, 0], [0, -0.18, -0.08], [0, 0.14, 0.28], [0, -0.08, 0.14], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Hips', t2, [[0, 0, 0], [0, -0.55, 0], [0, 3.14, 0], [0, 5.2, 0], [0, 6.283, 0]]),
        makeRelRotTrack(rig, 'Chest', t2, [[0, 0, 0], [0.28, -0.4, 0], [0.38, 0.48, 0], [0.18, 0.24, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', t2, [[0, 0, 0], [-0.9, -0.5, -0.4], [-1.45, 0.72, -0.65], [-0.75, 0.36, -0.32], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_L', t2, [[0, 0, 0], [-0.9, 0.5, 0.4], [-1.45, -0.72, 0.65], [-0.75, -0.36, 0.32], [0, 0, 0]]),
      ]),
    ]);
  } else {
    res.push([
      s2.animClip,
      new THREE.AnimationClip(s2.animClip, d2, [
        makeRelPosTrack(rig, 'Hips', t2, [[0, 0, 0], [0, 0.38, -0.07], [0, -0.24, 0.26], [0, -0.1, 0.12], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Chest', t2, [[0, 0, 0], [-0.46, 0, 0], [0.68, 0, 0], [0.36, 0, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', t2, [[0, 0, 0], [-2.74, -0.28, -0.34], [-0.18, 0.22, -0.15], [-0.24, 0.12, -0.1], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_L', t2, [[0, 0, 0], [-2.58, 0.28, 0.34], [-0.18, -0.22, 0.15], [-0.24, -0.12, 0.1], [0, 0, 0]]),
      ]),
    ]);
  }

  return res;
}

function buildExecCounterClip(rig: CharacterRig, profile: ClassRigProportions): THREE.AnimationClip {
  const cls = profile.classId;
  const clipName = CHARACTER_MOVESETS[cls].execCounterClip;
  const h = profile.heightScale;
  const d = 0.4;
  const t = [0, 0.11, 0.23, 0.32, d];

  if (cls === 'archer') {
    return new THREE.AnimationClip(clipName, d, [
      makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, 0.18 * h, 0.1], [0, 0.24 * h, -0.12], [0, 0.06 * h, -0.06], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [0.18, -0.45, 0], [-0.2, -0.58, 0], [-0.08, -0.25, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_L', t, [[0, 0, 0], [-1.1, 0, 0], [-0.45, 0, 0], [-0.2, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-1.0, 0.44, 0.12], [-1.1, 0.44, 0.12], [-0.6, 0.24, 0.06], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-1.24, -0.52, -0.24], [-0.3, 0.3, -0.42], [-0.18, 0.14, -0.2], [0, 0, 0]]),
    ]);
  }

  if (cls === 'caster') {
    return new THREE.AnimationClip(clipName, d, [
      makeRelPosTrack(rig, 'Hips', t, [[0, 0.08, 0], [0, 0.28 * h, -0.04], [0, 0.18 * h, 0.12], [0, 0.1 * h, 0.04], [0, 0.08, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.28, -0.3, 0], [0.34, 0.32, 0], [0.16, 0.14, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-2.2, -0.2, -0.2], [-1.35, 0.26, 0.16], [-0.7, 0.12, 0.08], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-1.45, 0.22, 0.24], [-1.52, -0.18, 0.14], [-0.8, -0.08, 0.06], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Staff_Crystal', t, [[0, 0, 0], [0, 2.0, 0], [0, 4.8, 0], [0, 5.8, 0], [0, 6.283, 0]]),
    ]);
  }

  if (cls === 'assassin') {
    return new THREE.AnimationClip(clipName, d, [
      makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, -0.16 * h, -0.06], [0, -0.08 * h, 0.28], [0, -0.06 * h, 0.16], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [0.28, 0, 0], [0.46, 0, 0], [0.24, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-1.25, -0.95, -0.45], [-0.75, 1.05, -0.35], [-0.38, 0.52, -0.18], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-1.25, 0.95, 0.45], [-0.75, -1.05, 0.35], [-0.38, -0.52, 0.18], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_R', t, [[0, 0, 0], [-0.25, 0, 0], [0.42, -0.25, 0], [0.2, -0.1, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_L', t, [[0, 0, 0], [-0.25, 0, 0], [0.42, 0.25, 0], [0.2, 0.1, 0], [0, 0, 0]]),
    ]);
  }

  if (cls === 'lancer') {
    return new THREE.AnimationClip(clipName, d, [
      makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, 0.26 * h, -0.06], [0, -0.14 * h, 0.28], [0, -0.06 * h, 0.14], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.3, -0.4, 0], [0.48, 0.46, 0], [0.24, 0.22, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [0.65, -0.25, -0.2], [-1.68, 0.22, 0.14], [-0.95, 0.12, 0.06], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [-0.8, 0, 0], [0.48, 0, 0], [0.22, 0, 0], [0, 0, 0]]),
    ]);
  }

  // Saber, Rider, Berserker execution helm-breaker / slam
  return new THREE.AnimationClip(clipName, d, [
    makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, 0.24 * h, -0.06], [0, -0.18 * h, 0.24], [0, -0.1 * h, 0.14], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [-0.34, -0.25, 0], [0.48, 0.32, 0], [0.26, 0.16, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.42, -0.35, 0], [0.62, 0.45, 0], [0.32, 0.22, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-2.55, -0.2, 0.24], [-0.25, 0.42, -0.25], [-0.18, 0.25, -0.15], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [-0.35, 0, 0], [0.28, 0, 0], [0.14, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-2.15, 0.2, -0.24], [-0.25, -0.42, 0.25], [-0.18, -0.25, 0.15], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Thigh_L', t, [[0, 0, 0], [0.22, 0, 0], [-0.72, 0, 0], [-0.4, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Shin_L', t, [[0, 0, 0], [0.24, 0, 0], [0.76, 0, 0], [0.4, 0, 0], [0, 0, 0]]),
  ]);
}

export function buildClassCombatClips(
  rig: CharacterRig,
  profile: ClassRigProportions
): Record<string, THREE.AnimationClip> {
  const clips: Record<string, THREE.AnimationClip> = {};
  const cls = rig.classId;
  const v2 = MOVESETS_V2[cls];

  // Light chains
  for (const step of v2.lightChain) {
    if (cls === 'saber') clips[step.clip] = buildSaberLightClip(rig, step);
    else if (cls === 'archer') clips[step.clip] = buildArcherLightClip(rig, step);
    else if (cls === 'lancer') clips[step.clip] = buildLancerLightClip(rig, step);
    else if (cls === 'rider') clips[step.clip] = buildRiderLightClip(rig, step);
    else if (cls === 'caster') clips[step.clip] = buildCasterLightClip(rig, step);
    else if (cls === 'assassin') clips[step.clip] = buildAssassinLightClip(rig, step);
    else clips[step.clip] = buildBerserkerLightClip(rig, step);
  }

  // Dedicated charge hold / channel loop
  const chargeHold = buildChargeHoldClip(rig, cls);
  clips[chargeHold.name] = chargeHold;

  // Dedicated charged attack release(s)
  for (const [name, clip] of buildChargeReleaseClips(rig, cls)) {
    clips[name] = clip;
  }

  // Skill E (+ Parry Riposte) & Burst Q
  for (const [name, clip] of buildSkillAndBurstClips(rig, cls)) {
    clips[name] = clip;
  }

  // Execution Counter + 'finisher' compatibility clip
  const counterClip = buildExecCounterClip(rig, profile);
  clips[counterClip.name] = counterClip;
  clips.finisher = counterClip.clone();
  clips.finisher.name = 'finisher';

  return clips;
}
