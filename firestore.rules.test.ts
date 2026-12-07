/**
 * Phase 0 Security Verification Spec for Apo-Kalypse Firestore Rules.
 * Verifies all Dirty Dozen attack payloads against `/users/{userId}` and `/users/{userId}/presets/{presetId}`.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  authUid: string | null;
  emailVerified: boolean;
  payload?: Record<string, unknown>;
  expected: 'ALLOW' | 'PERMISSION_DENIED';
}

const VALID_TIMESTAMP_SENTINEL = 'REQUEST_TIME';

export const BASE_VALID_PROFILE: Record<string, unknown> = {
  ownerId: 'user_alpha',
  displayName: 'Kidapawan Vanguard',
  bankedExp: 120,
  apoShards: 5,
  radiantShards: 1,
  highestWave: 5,
  bestScore: 4200,
  masteryXp: 40,
  masteryRank: 2,
  bountiesCompleted: 1,
  fountainRanks: { off_might: 2 },
  materials: { book: 8, ore: 14, aetherDust: 24, reforgeCore: 2, awakeningShard: 1 },
  equippedWeapon: 'w_iron',
  equippedArtifacts: { flower: 'a_c_flower', feather: null, sands: null, goblet: null, circlet: null },
  unlockedRunes: ['rune_sk_haste'],
  equippedRunes: { skill: 'rune_sk_haste', charge: 'rune_ch_heavy', burst: 'rune_bu_nova' },
  weapons: [{ id: 'w_iron', level: 1, rarity: 4 }],
  artifacts: [{ id: 'a_c_flower', level: 0, rarity: 4 }],
  dailyQuestDate: '2026-12-07',
  dailyQuests: [{ id: 'dq_waves', progress: 1, target: 3 }],
  catchUpCharges: 0,
  achievements: { ach_first_blood: { progress: 5, claimed: false } },
  shakeStrength: 0.85,
  reducedMotion: false,
  createdAt: VALID_TIMESTAMP_SENTINEL,
  updatedAt: VALID_TIMESTAMP_SENTINEL,
};

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Cross-owner profile GET blocked',
    operation: 'get',
    path: 'users/user_victim',
    authUid: 'user_attacker',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Identity spoofing ownerId on create blocked',
    operation: 'create',
    path: 'users/user_attacker',
    authUid: 'user_attacker',
    emailVerified: true,
    payload: { ...BASE_VALID_PROFILE, ownerId: 'user_victim' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Ghost/Shadow field injection (isAdmin: true) blocked',
    operation: 'create',
    path: 'users/user_alpha',
    authUid: 'user_alpha',
    emailVerified: true,
    payload: { ...BASE_VALID_PROFILE, isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unverified email write blocked',
    operation: 'create',
    path: 'users/user_alpha',
    authUid: 'user_alpha',
    emailVerified: false,
    payload: { ...BASE_VALID_PROFILE },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Top-level users collection listing blocked',
    operation: 'list',
    path: 'users',
    authUid: 'user_alpha',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Malformed/poisoned preset document ID blocked',
    operation: 'create',
    path: 'users/user_alpha/presets/invalid$$id',
    authUid: 'user_alpha',
    emailVerified: true,
    payload: {
      ownerId: 'user_alpha',
      slotId: 'invalid$$id',
      name: 'Hack',
      servantClass: 'saber',
      element: 'pyro',
      weaponId: 'w_iron',
      artifactIds: {},
      runeIds: {},
      createdAt: VALID_TIMESTAMP_SENTINEL,
      updatedAt: VALID_TIMESTAMP_SENTINEL,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Array exhaustion (>60 artifacts) blocked',
    operation: 'update',
    path: 'users/user_alpha',
    authUid: 'user_alpha',
    emailVerified: true,
    payload: {
      ...BASE_VALID_PROFILE,
      artifacts: Array.from({ length: 65 }, (_, i) => ({ id: `a_${i}` })),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Type poisoning on bankedExp and unlockedRunes[0] blocked',
    operation: 'update',
    path: 'users/user_alpha',
    authUid: 'user_alpha',
    emailVerified: true,
    payload: {
      ...BASE_VALID_PROFILE,
      bankedExp: '999999',
      unlockedRunes: [12345],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Out-of-bounds masteryRank / negative apoShards blocked',
    operation: 'update',
    path: 'users/user_alpha',
    authUid: 'user_alpha',
    emailVerified: true,
    payload: {
      ...BASE_VALID_PROFILE,
      masteryRank: 999,
      apoShards: -10,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable createdAt/ownerId overwrite on update blocked',
    operation: 'update',
    path: 'users/user_alpha',
    authUid: 'user_alpha',
    emailVerified: true,
    payload: {
      ...BASE_VALID_PROFILE,
      ownerId: 'someone_else',
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Forged client timestamp blocked',
    operation: 'create',
    path: 'users/user_alpha',
    authUid: 'user_alpha',
    emailVerified: true,
    payload: {
      ...BASE_VALID_PROFILE,
      createdAt: '2025-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Orphaned preset write without existing parent user doc blocked',
    operation: 'create',
    path: 'users/user_orphan/presets/slot_0',
    authUid: 'user_orphan',
    emailVerified: true,
    payload: {
      ownerId: 'user_orphan',
      slotId: 'slot_0',
      name: 'Orphan Preset',
      servantClass: 'saber',
      element: 'pyro',
      weaponId: 'w_iron',
      artifactIds: {},
      runeIds: {},
      createdAt: VALID_TIMESTAMP_SENTINEL,
      updatedAt: VALID_TIMESTAMP_SENTINEL,
    },
    expected: 'PERMISSION_DENIED',
  },
];
