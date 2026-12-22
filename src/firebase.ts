import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { AccessibilitySettings } from './game/constants';
import { ElementType, ServantClass } from './game/loadout';
import { BuildPreset, RpgState, mergeRpgWithDefaults } from './game/rpg';
import { TALENT_SLOTS, createEmptyElementalStones, createEmptyEquippedStones, createEmptyTalentLevels } from './game/talents';
import { ALL_ELEMENTS, ALL_SERVANT_CLASSES } from './save/saveTypes';

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): void {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.warn('Firestore Operation Notice (Offline/Fallback mode): ', JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
if (typeof window !== 'undefined') {
  void testConnection();
}

export interface AuthErrorSummary {
  code: string;
  message: string;
  isCancellation: boolean;
  isNetwork: boolean;
}

export function classifyAuthError(error: unknown): AuthErrorSummary {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
  const rawMessage = error instanceof Error ? error.message : String(error ?? '');

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      code: code || 'auth/cancelled-popup-request',
      message: 'Google Sign-In was cancelled before completion.',
      isCancellation: true,
      isNetwork: false,
    };
  }

  if (code === 'auth/popup-blocked') {
    return {
      code,
      message: 'Sign-in popup was blocked by your browser. Please allow popups for this site and try again.',
      isCancellation: false,
      isNetwork: false,
    };
  }

  if (code === 'auth/unauthorized-domain') {
    return {
      code,
      message: 'This host domain is not authorized for Google Sign-In in Firebase Authentication.',
      isCancellation: false,
      isNetwork: false,
    };
  }

  if (
    code === 'auth/network-request-failed' ||
    rawMessage.includes('auth/network-request-failed') ||
    rawMessage.toLowerCase().includes('offline')
  ) {
    return {
      code: code || 'auth/network-request-failed',
      message:
        typeof navigator !== 'undefined' && navigator.onLine === false
          ? 'You appear to be offline. Reconnect to the internet and try signing in again.'
          : 'Google Sign-In relay timed out or was blocked. Please try again (allow popups and third-party auth frames for firebaseapp.com).',
      isCancellation: false,
      isNetwork: true,
    };
  }

  return {
    code: code || 'auth/unknown',
    message: rawMessage || 'Unable to sign in with Google right now. Please try again.',
    isCancellation: false,
    isNetwork: false,
  };
}

let warmUpPromise: Promise<void> | null = null;
let warmUpCompleted = false;

/**
 * Pre-initializes Firebase Auth's gapi + hidden /__/auth/iframe relay off the startup
 * critical path so cold-cache downloads exceeding Firebase's 5s ping timeout do not
 * trigger auth/network-request-failed when the user clicks Sign in with Google.
 */
export function warmUpGoogleSignIn(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve();
  }
  if (warmUpCompleted || auth.currentUser) {
    return Promise.resolve();
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return Promise.resolve();
  }
  if (warmUpPromise) {
    return warmUpPromise;
  }

  const runWarmUp = async () => {
    const resolver = (
      auth as unknown as {
        _popupRedirectResolver?: {
          _initialize?: (authInstance: typeof auth) => Promise<unknown>;
        };
      }
    )._popupRedirectResolver;

    if (!resolver || typeof resolver._initialize !== 'function') {
      warmUpCompleted = true;
      return;
    }

    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (auth.currentUser) {
        warmUpCompleted = true;
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      try {
        await resolver._initialize(auth);
        warmUpCompleted = true;
        return;
      } catch (err) {
        const summary = classifyAuthError(err);
        if (!summary.isNetwork || attempt === 1) {
          return;
        }
        // Wait briefly so the browser finishes caching iframe.js before retrying once.
        await new Promise((resolve) => window.setTimeout(resolve, 350));
      }
    }
  };

  warmUpPromise = runWarmUp().finally(() => {
    if (!warmUpCompleted) {
      warmUpPromise = null;
    }
  });

  return warmUpPromise;
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb, (err) => {
    console.warn('Auth state listener notice:', classifyAuthError(err).message);
  });
}

let inFlightGoogleSignIn: Promise<User> | null = null;

export async function signInWithGoogle(): Promise<User> {
  if (inFlightGoogleSignIn) {
    return inFlightGoogleSignIn;
  }

  const runSignIn = async (): Promise<User> => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const offlineErr = new Error(
        'You appear to be offline. Reconnect to the internet and try signing in again.'
      ) as Error & { code?: string };
      offlineErr.code = 'auth/network-request-failed';
      throw offlineErr;
    }

    try {
      const res = await signInWithPopup(auth, googleProvider);
      warmUpCompleted = true;
      return res.user;
    } catch (err) {
      const summary = classifyAuthError(err);
      if (summary.isNetwork) {
        const navWithActivation = navigator as Navigator & {
          userActivation?: { isActive?: boolean };
        };
        if (
          typeof navigator !== 'undefined' &&
          navigator.onLine !== false &&
          navWithActivation.userActivation?.isActive
        ) {
          await new Promise((resolve) => window.setTimeout(resolve, 250));
          const retryRes = await signInWithPopup(auth, googleProvider);
          warmUpCompleted = true;
          return retryRes.user;
        }
        // Warm up the auth iframe relay in the background so the next click succeeds immediately.
        void warmUpGoogleSignIn();
      }
      throw err;
    }
  };

  inFlightGoogleSignIn = runSignIn().finally(() => {
    inFlightGoogleSignIn = null;
  });

  return inFlightGoogleSignIn;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export async function getFirebaseIdToken(): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken();
  } catch {
    return null;
  }
}

function sanitizeDisplayName(raw?: string | null): string {
  const stripped = (raw ?? 'Kidapawan Vanguard').replace(/@.*/, '').replace(/[^\w\s\-'.]/g, '').trim();
  const safe = stripped.slice(0, 80);
  return safe.length > 0 ? safe : 'Kidapawan Vanguard';
}

function sanitizePresets(presets: BuildPreset[]): BuildPreset[] {
  return presets.slice(0, 3).map((p, idx) => ({
    ...p,
    slotId: typeof p.slotId === 'number' ? p.slotId : idx,
    name: (p.name || `Preset ${idx + 1}`).slice(0, 40),
  }));
}

export interface CloudLoadedData {
  rpg: RpgState;
  bestScore: number;
  bestWave: number;
  currentWave: number;
  selectedServantClass?: ServantClass;
  selectedElement?: ElementType;
  accessibility: AccessibilitySettings;
  existsInCloud: boolean;
  updatedAtMs: number;
  pvpRating: number;
  pvpWins: number;
  pvpLosses: number;
  friendUids: string[];
  defeatedBosses?: Record<string, number>;
}

/**
 * Loads the authenticated user's profile and presets from Firestore using one-time reads.
 * Returns null if no cloud profile exists yet.
 */
export async function loadCloudUserProfile(user: User): Promise<CloudLoadedData | null> {
  const userPath = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDocFromServer(userRef).catch(() => getDoc(userRef));
    if (!snap.exists()) {
      return null;
    }
    const data = snap.data() as Record<string, unknown>;

    // Load saved presets from subcollection (bounded <= 3)
    let loadedPresets: BuildPreset[] = [];
    const presetsPath = `users/${user.uid}/presets`;
    try {
      const pSnap = await getDocs(
        query(collection(db, presetsPath), where('ownerId', '==', user.uid), limit(3))
      );
      loadedPresets = pSnap.docs
        .map((d) => {
          const pd = d.data() as Record<string, unknown>;
          const slotNum = Number(String(pd.slotId ?? '0').replace(/\D+/g, '')) || 0;
          return {
            slotId: slotNum,
            name: String(pd.name ?? `Preset ${slotNum + 1}`).slice(0, 40),
            servantClass: (pd.servantClass as BuildPreset['servantClass']) ?? 'saber',
            element: (pd.element as BuildPreset['element']) ?? 'pyro',
            weaponId: pd.weaponId ? String(pd.weaponId) : null,
            artifacts: (pd.artifactIds as BuildPreset['artifacts']) ?? {
              flower: null,
              feather: null,
              sands: null,
              goblet: null,
              circlet: null,
            },
            runes: (pd.runeIds as BuildPreset['runes']) ?? { skill: null, charge: null, burst: null },
          } satisfies BuildPreset;
        })
        .sort((a, b) => a.slotId - b.slotId);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, presetsPath);
    }

    const updatedTs = data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now();

    const rawHighestWave = Number(data.highestWave);
    const highestWave =
      Number.isFinite(rawHighestWave) && rawHighestWave >= 1
        ? Math.min(10000, Math.floor(rawHighestWave))
        : 1;
    const rawCurrentWave = Number(data.currentWave);
    const currentWave =
      Number.isFinite(rawCurrentWave) && rawCurrentWave >= 1
        ? Math.min(10000, Math.floor(rawCurrentWave))
        : highestWave;
    const mergedRpg = mergeRpgWithDefaults({
      charLevel: Number(data.charLevel ?? 1),
      bankedExp: Number(data.bankedExp ?? 0),
      apoShards: Number(data.apoShards ?? 0),
      radiantShards: Number(data.radiantShards ?? 0),
      currentWave,
      highestWave,
      totalKills: Number(data.totalKills ?? 0),
      bountiesCompleted: Number(data.bountiesCompleted ?? 0),
      masteryXp: Number(data.masteryXp ?? 0),
      masteryRank: Number(data.masteryRank ?? 1),
      fountainRanks: (data.fountainRanks as Record<string, number>) ?? {},
      fountainStatueLevel:
        typeof data.fountainStatueLevel === 'number' ? data.fountainStatueLevel : undefined,
      fountainOfferingProgress:
        typeof data.fountainOfferingProgress === 'number' ? data.fountainOfferingProgress : undefined,
      materials: data.materials as RpgState['materials'],
      equippedWeapon: data.equippedWeapon ? String(data.equippedWeapon) : null,
      equippedArtifacts: data.equippedArtifacts as RpgState['equippedArtifacts'],
      unlockedRunes: Array.isArray(data.unlockedRunes) ? (data.unlockedRunes as string[]) : undefined,
      runeRanks:
        data.runeRanks && typeof data.runeRanks === 'object' && !Array.isArray(data.runeRanks)
          ? (data.runeRanks as Record<string, number>)
          : undefined,
      unlockedSkills: Array.isArray(data.unlockedSkills) ? (data.unlockedSkills as string[]) : undefined,
      equippedRunes: data.equippedRunes as RpgState['equippedRunes'],
      activeRunBuffs: Array.isArray(data.activeRunBuffs)
        ? (data.activeRunBuffs as RpgState['activeRunBuffs'])
        : undefined,
      talentLevels:
        data.talentLevels && typeof data.talentLevels === 'object' && !Array.isArray(data.talentLevels)
          ? (data.talentLevels as RpgState['talentLevels'])
          : undefined,
      elementalStones:
        data.elementalStones && typeof data.elementalStones === 'object' && !Array.isArray(data.elementalStones)
          ? (data.elementalStones as RpgState['elementalStones'])
          : undefined,
      equippedStones:
        data.equippedStones && typeof data.equippedStones === 'object' && !Array.isArray(data.equippedStones)
          ? (data.equippedStones as RpgState['equippedStones'])
          : undefined,
      weapons: Array.isArray(data.weapons) ? (data.weapons as RpgState['weapons']) : undefined,
      artifacts: Array.isArray(data.artifacts) ? (data.artifacts as RpgState['artifacts']) : undefined,
      dailyQuestDate: typeof data.dailyQuestDate === 'string' ? data.dailyQuestDate : undefined,
      dailyQuests: Array.isArray(data.dailyQuests)
        ? (data.dailyQuests as RpgState['dailyQuests'])
        : undefined,
      catchUpCharges: Number(data.catchUpCharges ?? 0),
      achievements: (data.achievements as RpgState['achievements']) ?? {},
      presets: loadedPresets.length > 0 ? sanitizePresets(loadedPresets) : undefined,
      updatedAtMs: updatedTs,
    });

    const selectedServantClass =
      typeof data.selectedServantClass === 'string' &&
      (ALL_SERVANT_CLASSES as readonly string[]).includes(data.selectedServantClass)
        ? (data.selectedServantClass as ServantClass)
        : undefined;
    const selectedElement =
      typeof data.selectedElement === 'string' &&
      (ALL_ELEMENTS as readonly string[]).includes(data.selectedElement)
        ? (data.selectedElement as ElementType)
        : undefined;

    return {
      rpg: mergedRpg,
      bestScore: Number(data.bestScore ?? 0),
      bestWave: Math.max(highestWave, mergedRpg.highestWave),
      currentWave: mergedRpg.currentWave,
      selectedServantClass,
      selectedElement,
      accessibility: {
        shakeStrength:
          typeof data.shakeStrength === 'number' ? Math.max(0, Math.min(1, data.shakeStrength)) : 1,
        reducedMotion: Boolean(data.reducedMotion),
        bloomStrength:
          typeof data.bloomStrength === 'number' ? Math.max(0, Math.min(2, data.bloomStrength)) : 0,
        bloomRadius:
          typeof data.bloomRadius === 'number' ? Math.max(0.1, Math.min(2, data.bloomRadius)) : 2.0,
      },
      existsInCloud: true,
      updatedAtMs: updatedTs,
      pvpRating: typeof data.pvpRating === 'number' ? Math.max(0, Math.round(data.pvpRating)) : 400,
      pvpWins: typeof data.pvpWins === 'number' ? Math.max(0, Math.round(data.pvpWins)) : 0,
      pvpLosses: typeof data.pvpLosses === 'number' ? Math.max(0, Math.round(data.pvpLosses)) : 0,
      friendUids: Array.isArray(data.friendUids)
        ? (data.friendUids.filter((u): u is string => typeof u === 'string').slice(0, 100))
        : [],
      defeatedBosses: (() => {
        const clean: Record<string, number> = {};
        if (data.defeatedBosses && typeof data.defeatedBosses === 'object' && !Array.isArray(data.defeatedBosses)) {
          for (const [k, v] of Object.entries(data.defeatedBosses as Record<string, unknown>)) {
            if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
              clean[k.slice(0, 64)] = Math.min(1000000, Math.floor(v));
            }
          }
        }
        return clean;
      })(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
    return null;
  }
}

function buildUserProfilePayload(
  user: User,
  rpg: RpgState,
  bestScore: number,
  bestWave: number,
  accessibility: AccessibilitySettings,
  pvpStats?: {
    pvpRating: number;
    pvpWins: number;
    pvpLosses: number;
    friendUids: string[];
    currentWave?: number;
    servantClass?: ServantClass;
    element?: ElementType;
    defeatedBosses?: Record<string, number>;
  }
) {
  const sortedArtifacts = [...rpg.artifacts]
    .sort((a, b) => b.rarity - a.rarity || b.level - a.level)
    .slice(0, 60);

  const safeTalentLevels = createEmptyTalentLevels();
  for (const s of TALENT_SLOTS) {
    const raw = rpg.talentLevels?.[s];
    safeTalentLevels[s] =
      typeof raw === 'number' && Number.isFinite(raw) ? Math.max(1, Math.min(40, Math.floor(raw))) : 1;
  }

  const safeElementalStones = createEmptyElementalStones();
  for (const elKey of ALL_ELEMENTS) {
    const raw = rpg.elementalStones?.[elKey];
    safeElementalStones[elKey] =
      typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.min(1000000, Math.floor(raw))) : 0;
  }

  const safeEquippedStones = createEmptyEquippedStones();
  for (const s of TALENT_SLOTS) {
    const raw = rpg.equippedStones?.[s];
    safeEquippedStones[s] =
      typeof raw === 'string' && (ALL_ELEMENTS as readonly string[]).includes(raw)
        ? (raw as ElementType)
        : null;
  }

  const safeRuneRanks: Record<string, number> = {};
  if (rpg.runeRanks && typeof rpg.runeRanks === 'object') {
    const entries = Object.entries(rpg.runeRanks).slice(0, 64);
    for (const [k, v] of entries) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        safeRuneRanks[k.slice(0, 48)] = Math.max(1, Math.min(20, Math.floor(v)));
      }
    }
  }

  const safeActiveRunBuffs = (Array.isArray(rpg.activeRunBuffs) ? rpg.activeRunBuffs : [])
    .filter((b) => b && typeof b.id === 'string' && typeof b.wavesRemaining === 'number' && b.wavesRemaining > 0)
    .slice(0, 8)
    .map((b) => ({
      id: b.id.slice(0, 40),
      wavesRemaining: Math.max(1, Math.min(50, Math.floor(b.wavesRemaining))),
      ...(typeof b.extendsUsed === 'number' && Number.isFinite(b.extendsUsed) && b.extendsUsed > 0
        ? { extendsUsed: Math.max(0, Math.min(10, Math.floor(b.extendsUsed))) }
        : {}),
    }));

  const safeDefeatedBosses: Record<string, number> = {};
  if (pvpStats?.defeatedBosses && typeof pvpStats.defeatedBosses === 'object') {
    const entries = Object.entries(pvpStats.defeatedBosses).slice(0, 100);
    for (const [k, v] of entries) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        safeDefeatedBosses[k.slice(0, 64)] = Math.min(1000000, Math.floor(v));
      }
    }
  }

  const safeStatueLevel = Math.max(1, Math.min(60, Math.floor(rpg.fountainStatueLevel ?? 1)));
  const safeOfferingProgress = Math.max(0, Math.min(100000, Math.floor(rpg.fountainOfferingProgress ?? 0)));

  return {
    ownerId: user.uid,
    displayName: sanitizeDisplayName(user.displayName),
    bankedExp: Math.max(0, Math.min(100000000, Math.floor(rpg.bankedExp))),
    apoShards: Math.max(0, Math.min(10000000, Math.floor(rpg.apoShards))),
    radiantShards: Math.max(0, Math.min(1000000, Math.floor(rpg.radiantShards))),
    highestWave: Math.max(1, Math.min(10000, Math.floor(Math.max(rpg.highestWave, bestWave)))),
    currentWave: Math.max(1, Math.min(10000, Math.floor(pvpStats?.currentWave ?? rpg.currentWave ?? 1))),
    bestScore: Math.max(0, Math.min(1000000000, Math.floor(bestScore))),
    charLevel: Math.max(1, Math.min(50, Math.floor(rpg.charLevel ?? 1))),
    totalKills: Math.max(0, Math.min(1000000000, Math.floor(rpg.totalKills ?? 0))),
    masteryXp: Math.max(0, Math.min(1000000, Math.floor(rpg.masteryXp))),
    masteryRank: Math.max(1, Math.min(100, Math.floor(rpg.masteryRank))),
    bountiesCompleted: Math.max(0, Math.min(1000000, Math.floor(rpg.bountiesCompleted))),
    fountainRanks: {
      ...rpg.fountainRanks,
      __statueLevel: safeStatueLevel,
      __offeringProgress: safeOfferingProgress,
    },
    fountainStatueLevel: safeStatueLevel,
    fountainOfferingProgress: safeOfferingProgress,
    materials: rpg.materials,
    equippedWeapon: (rpg.equippedWeapon ?? '').slice(0, 64),
    equippedArtifacts: rpg.equippedArtifacts,
    unlockedRunes: rpg.unlockedRunes.slice(0, 42),
    runeRanks: safeRuneRanks,
    unlockedSkills: (rpg.unlockedSkills ?? []).slice(0, 24),
    equippedRunes: rpg.equippedRunes,
    activeRunBuffs: safeActiveRunBuffs,
    talentLevels: safeTalentLevels,
    elementalStones: safeElementalStones,
    equippedStones: safeEquippedStones,
    defeatedBosses: safeDefeatedBosses,
    ...(pvpStats?.servantClass ? { selectedServantClass: pvpStats.servantClass.slice(0, 24) } : {}),
    ...(pvpStats?.element ? { selectedElement: pvpStats.element.slice(0, 24) } : {}),
    weapons: rpg.weapons.slice(0, 32),
    artifacts: sortedArtifacts,
    dailyQuestDate: rpg.dailyQuestDate.slice(0, 20),
    dailyQuests: rpg.dailyQuests.slice(0, 5),
    catchUpCharges: Math.max(0, Math.min(10, Math.floor(rpg.catchUpCharges))),
    achievements: rpg.achievements,
    shakeStrength: Math.max(0, Math.min(1, accessibility.shakeStrength)),
    reducedMotion: Boolean(accessibility.reducedMotion),
    bloomStrength: Math.max(0, Math.min(2, accessibility.bloomStrength)),
    bloomRadius: Math.max(0.1, Math.min(2, accessibility.bloomRadius)),
    pvpRating: Math.max(0, Math.min(10000, Math.round(pvpStats?.pvpRating ?? 400))),
    pvpWins: Math.max(0, Math.min(100000, Math.round(pvpStats?.pvpWins ?? 0))),
    pvpLosses: Math.max(0, Math.min(100000, Math.round(pvpStats?.pvpLosses ?? 0))),
    friendUids: (pvpStats?.friendUids ?? []).slice(0, 100),
  };
}

/**
 * Persists user progression to `/users/{uid}` respecting immutable `createdAt`/`ownerId` rules.
 */
export async function saveCloudUserProfile(
  user: User,
  rpg: RpgState,
  bestScore: number,
  bestWave: number,
  accessibility: AccessibilitySettings,
  existsInCloud: boolean,
  pvpStats?: {
    pvpRating: number;
    pvpWins: number;
    pvpLosses: number;
    friendUids: string[];
    currentWave?: number;
    servantClass?: ServantClass;
    element?: ElementType;
    defeatedBosses?: Record<string, number>;
  }
): Promise<boolean> {
  const userPath = `users/${user.uid}`;
  const payload = buildUserProfilePayload(user, rpg, bestScore, bestWave, accessibility, pvpStats);

  try {
    if (!existsInCloud) {
      await setDoc(doc(db, 'users', user.uid), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      // Seed initial preset documents inside subcollection
      for (const preset of sanitizePresets(rpg.presets)) {
        await saveCloudBuildPreset(user, preset, false);
      }
      return true;
    }

    const { ownerId: _ignoredOwner, ...mutableFields } = payload;
    await updateDoc(doc(db, 'users', user.uid), {
      ...mutableFields,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      existsInCloud ? OperationType.UPDATE : OperationType.CREATE,
      userPath
    );
    return false;
  }
}

export async function saveCloudBuildPreset(
  user: User,
  preset: BuildPreset,
  checkExisting = true
): Promise<void> {
  const presetDocId = `slot_${Math.max(0, Math.min(2, Math.floor(preset.slotId)))}`;
  const path = `users/${user.uid}/presets/${presetDocId}`;
  const docRef = doc(db, 'users', user.uid, 'presets', presetDocId);

  const body = {
    ownerId: user.uid,
    slotId: presetDocId,
    name: (preset.name || `Preset ${preset.slotId + 1}`).slice(0, 40),
    servantClass: String(preset.servantClass).slice(0, 24),
    element: String(preset.element).slice(0, 24),
    weaponId: (preset.weaponId ?? '').slice(0, 64),
    artifactIds: preset.artifacts,
    runeIds: preset.runes,
  };

  try {
    let exists = false;
    if (checkExisting) {
      const snap = await getDoc(docRef);
      exists = snap.exists();
    }
    if (!exists) {
      await setDoc(docRef, {
        ...body,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        name: body.name,
        servantClass: body.servantClass,
        element: body.element,
        weaponId: body.weaponId,
        artifactIds: body.artifactIds,
        runeIds: body.runeIds,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function upsertPublicProfile(
  user: User,
  info: {
    servantClass: string;
    element: string;
    masteryRank: number;
    pvpRating: number;
    pvpWins: number;
    pvpLosses: number;
  }
): Promise<void> {
  const path = `publicProfiles/${user.uid}`;
  const ref = doc(db, 'publicProfiles', user.uid);
  const body = {
    ownerId: user.uid,
    displayName: sanitizeDisplayName(user.displayName).slice(0, 40),
    servantClass: String(info.servantClass).slice(0, 24),
    element: String(info.element).slice(0, 24),
    masteryRank: Math.max(1, Math.min(100, Math.round(info.masteryRank))),
    pvpRating: Math.max(0, Math.min(10000, Math.round(info.pvpRating))),
    pvpWins: Math.max(0, Math.min(100000, Math.round(info.pvpWins))),
    pvpLosses: Math.max(0, Math.min(100000, Math.round(info.pvpLosses))),
  };
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...body,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { ownerId: _o, ...mutable } = body;
      await updateDoc(ref, {
        ...mutable,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export interface StoredPvpMatchRecord {
  matchId: string;
  winnerUid: string;
  winnerName: string;
  loserUid: string;
  loserName: string;
  reason: 'knockout_boundary' | 'knockout_hp' | 'forfeit_disconnect';
  durationSec: number;
  winnerDelta: number;
  loserDelta: number;
  timestamp: number;
}

export async function recordPvpMatchHistory(record: StoredPvpMatchRecord): Promise<void> {
  const path = `pvpHistory/${record.matchId}`;
  try {
    await setDoc(doc(db, 'pvpHistory', record.matchId), {
      matchId: record.matchId,
      participants: [record.winnerUid, record.loserUid],
      winnerUid: record.winnerUid,
      winnerName: record.winnerName.slice(0, 40),
      loserUid: record.loserUid,
      loserName: record.loserName.slice(0, 40),
      reason: record.reason,
      durationSec: Math.max(1, Math.min(3600, Math.round(record.durationSec))),
      winnerDelta: Math.max(0, Math.min(200, Math.round(record.winnerDelta))),
      loserDelta: Math.max(-200, Math.min(0, Math.round(record.loserDelta))),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function loadMyPvpHistory(uid: string): Promise<StoredPvpMatchRecord[]> {
  const path = 'pvpHistory';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('participants', 'array-contains', uid), limit(20))
    );
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        const ts = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
        return {
          matchId: String(data.matchId ?? d.id),
          winnerUid: String(data.winnerUid ?? ''),
          winnerName: String(data.winnerName ?? 'Winner'),
          loserUid: String(data.loserUid ?? ''),
          loserName: String(data.loserName ?? 'Challenger'),
          reason: (data.reason as StoredPvpMatchRecord['reason']) ?? 'knockout_boundary',
          durationSec: Number(data.durationSec ?? 1),
          winnerDelta: Number(data.winnerDelta ?? 0),
          loserDelta: Number(data.loserDelta ?? 0),
          timestamp: ts,
        };
      })
      .sort((a, b) => b.timestamp - a.timestamp);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

