import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BountyCompassIcon,
  CameraIsometricIcon,
  CameraThirdPersonIcon,
  CombatSwordsIcon,
  DangerSkullIcon,
  FountainChaliceIcon,
  GearPackIcon,
  HeroesBannerIcon,
  LockOnReticleIcon,
  MusicHarpIcon,
  PauseSigilIcon,
  RefreshCycleIcon,
  ResumePlayIcon,
  SafeZoneCrestIcon,
  SanctuaryPortalIcon,
  SettingsCogIcon,
  VolumeMutedIcon,
  VolumeOnIcon,
  ZoomLensIcon,
} from './components/FantasyIcons';
import { BountyBoardModal } from './components/BountyBoardModal';
import { CharacterMenu, MenuTab } from './components/CharacterMenu';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FountainModal } from './components/FountainModal';
import { WaveSelectModal } from './components/WaveSelectModal';
import { ClassEmblem } from './components/GameEmblems';
import { ItemArtwork } from './components/ItemArtwork';
import { LoadingScreen } from './components/LoadingScreen';
import { TitleSelectionStage } from './components/TitleSelectionStage';
import { TouchControls } from './components/TouchControls';
import { FloatingDamageLayer, floatDispatcher } from './components/FloatingDamageLayer';
import { PlazaOverlay } from './components/multiplayer/PlazaOverlay';
import { PvPArenaHUD, PvPMatchResultsModal, PvPWagerModal } from './components/pvp/PvPModals';
import {
  StoredPvpMatchRecord,
  classifyAuthError,
  getFirebaseIdToken,
  loadCloudUserProfile,
  loadMyPvpHistory,
  recordPvpMatchHistory,
  saveCloudUserProfile,
  signInWithGoogle,
  signOutAccount,
  subscribeAuth,
  upsertPublicProfile,
  warmUpGoogleSignIn,
} from './firebase';
import { ConnectionStatus, MultiplayerClient } from './multiplayer/MultiplayerClient';
import {
  ChatMessage,
  EmoteId,
  FriendEntry,
  FriendRequestEntry,
  MAX_PLAZA_PLAYERS,
  PartyInvitePayload,
  PartyState,
  PlayerProfileSyncPayload,
  PvpMatchResult,
  PvpSessionState,
  RemotePlayerState,
} from './multiplayer/protocol';
import {
  AccessibilitySettings,
  DEFAULT_GAMEPLAY_ZOOM,
  FloatTextItem,
  GamePhase,
  HudSnapshot,
  MAX_ZOOM,
  MIN_ZOOM,
  OVERDRIVE_DURATION_SEC,
  PLAYER_MAX_HP,
  SIGIL_MAX_COUNT,
  STAMINA_BASE_MAX,
} from './game/constants';
import { FOUNTAIN_RUN_BUFF_MAP, FOUNTAIN_TIER_LABELS } from './game/fountain';
import {
  CLASS_ORDER,
  CLASSES,
  ELEMENTS,
  ElementType,
  Loadout,
  ServantClass,
} from './game/loadout';
import {
  computeLoadSnapshot,
  createInitialLoadTasks,
  LoadTaskState,
  resetEngineLoadTasks,
  updateLoadTask,
} from './game/loadingProgress';
import {
  LootToastItem,
  RpgState,
  addMasteryXp,
  allocToastId,
  computeStats,
  getActiveMilestoneTrackViews,
  getActivePvERunBuffMods,
  getMasteryBonuses,
  isDailyChestClaimed,
  loadSavedProfile,
  recordQuestProgress,
  resetSavedProfile,
  rollKillLoot,
  rollMysteryCache,
  saveProfile,
  tickRunBuffsOnWaveClear,
  updateAchievementProgress,
} from './game/rpg';
import { PLAIN_ELEMENT_VISUAL, TALENT_SLOTS } from './game/talents';
import {
  ActiveBountyState,
  ActiveWorldEventState,
  DistrictBountyDef,
  WORLD_EVENTS,
  WaveRewardGrant,
  generateWaveCommissions,
  getWaveDifficultyProfile,
} from './game/waves';
import { KidapawanGameEngine } from './game/GameEngine';
import type { QualityTier } from './game/layerBloomPass';
import { offlineSaveManager } from './save/saveManager';
import {
  computeCloudProfileFingerprint,
  normalizeWaveNumber,
  resolveCloudAccountMerge,
} from './save/cloudSync';
import {
  ALL_SERVANT_CLASSES,
  OfflineSaveState,
  RestoredSummary,
  SAVE_VERSION,
} from './save/saveTypes';

const INITIAL_HUD: HudSnapshot = {
  hp: PLAYER_MAX_HP,
  maxHp: PLAYER_MAX_HP,
  stamina: STAMINA_BASE_MAX,
  maxStamina: STAMINA_BASE_MAX,
  isExhausted: false,
  counterReadySec: 0,
  finisherReady: false,
  classGauge: 0,
  classGaugeMax: SIGIL_MAX_COUNT,
  classGaugeLabel: 'Sigils',
  overdriveActiveSec: 0,

  kills: 0,
  score: 0,
  combo: 0,
  comboRank: 'C',
  comboMult: 1.0,
  comboTimerRatio: 0,
  wave: 1,
  totalWaves: 99,
  waveName: 'First Dusk Patrol',
  waveRemaining: 0,
  waveTotal: 0,
  waveBreatherSec: 0,
  waveCleared: false,
  streetZombies: 0,

  activeZone: 'park_lobby',
  inPlaza: true,
  zoneLabel: 'SAFE LOBBY · KIDAPAWAN PARK',
  nearFountain: false,
  nearExitPortal: false,
  nearReturnPortal: false,
  returnPortalActive: false,
  zoneTransitionAlpha: 0,

  bankedExp: 0,
  apoShards: 0,
  radiantShards: 0,
  fountainVisualTier: 0,

  dashCooldownRatio: 0,
  dashCooldownSec: 0,
  attackCooldownRatio: 0,
  attackChainStep: 0,
  attackChainTotal: 4,
  attackStepName: '',
  activePerks: [],
  activeRunBuffs: [],
  fps: 60,
  fpsFailsafe: {
    level: 0,
    label: '30–60 FPS · Optimal',
    fxScale: 1,
    renderScale: 1,
  },
  zoom: DEFAULT_GAMEPLAY_ZOOM,
  battlefieldCameraMode: 'isometric',
  isMuted: false,
  isMusicMuted: false,
  sfxVolume: 1,
  musicVolume: 1,
  skillCooldownRatio: 0,
  skillCooldownSec: 0,
  skillName: 'Skill',
  energy: 0,
  burstName: 'Burst',

  lockedTargetId: null,
  isHardLocked: false,
  lockedTargetName: '',
  activeBoss: null,
  activeBounty: null,
  activeWorldEvent: null,
};

function GameViewport() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<KidapawanGameEngine | null>(null);

  const initialSave = useMemo(() => loadSavedProfile(), []);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [lootToasts, setLootToasts] = useState<LootToastItem[]>([]);
  const [waveClearNotice, setWaveClearNotice] = useState<WaveRewardGrant | null>(null);
  const [servantClass, setServantClass] = useState<ServantClass>('saber');
  const [element, setElement] = useState<ElementType>('pyro');
  const [titleViewMode, setTitleViewMode] = useState<'hero' | 'map'>('hero');
  const [qualityTier, setQualityTier] = useState<'low' | 'medium' | 'high'>('high');
  const [waveBanner, setWaveBanner] = useState<{ wave: number; subtitle: string } | null>(null);
  const [streakCallout, setStreakCallout] = useState<{ id: number; title: string; color: string } | null>(null);
  const [damageFlashKey, setDamageFlashKey] = useState(0);
  const prevZoneRef = useRef(hud.activeZone);
  const prevWaveRef = useRef<number>(1);
  const prevHpRef = useRef<number>(PLAYER_MAX_HP);
  const prevComboRef = useRef<number>(0);
  const prevOverdriveRef = useRef<number>(0);
  const waveBannerTimerRef = useRef<number | null>(null);
  const streakTimerRef = useRef<number | null>(null);

  const [rpg, setRpg] = useState<RpgState>(() => initialSave.rpg);
  const rpgRef = useRef(rpg);
  rpgRef.current = rpg;

  const [bestScore, setBestScore] = useState<number>(() => initialSave.bestScore);
  const bestScoreRef = useRef(bestScore);
  bestScoreRef.current = bestScore;
  const [bestWave, setBestWave] = useState<number>(() => initialSave.bestWave);
  const bestWaveRef = useRef(bestWave);
  bestWaveRef.current = bestWave;
  const [currentWave, setCurrentWave] = useState<number>(() =>
    Math.max(1, initialSave.currentWave ?? initialSave.rpg.currentWave ?? 1)
  );
  const currentWaveRef = useRef(currentWave);
  currentWaveRef.current = currentWave;
  const hudScoreRef = useRef(hud.score);
  hudScoreRef.current = hud.score;
  const [accessibility, setAccessibility] = useState<AccessibilitySettings>(() => ({
    shakeStrength: initialSave.shakeStrength,
    reducedMotion: initialSave.reducedMotion,
    bloomStrength: initialSave.bloomStrength ?? 0,
    bloomRadius: initialSave.bloomRadius ?? 2.0,
    safeZoneThirdPerson: initialSave.safeZoneThirdPerson ?? true,
  }));
  const [unlockedServants, setUnlockedServants] = useState<ServantClass[]>(() => [...ALL_SERVANT_CLASSES]);
  const [defeatedBosses, setDefeatedBosses] = useState<Record<string, number>>({});
  const [offlineDeviceId, setOfflineDeviceId] = useState<string>('');
  const offlineHydratedRef = useRef(false);
  const hasLocalSavedProgressRef = useRef(
    typeof window !== 'undefined' && Boolean(window.localStorage.getItem('apokalypse_save_v1'))
  );

  const [menu, setMenu] = useState<MenuTab | null>(null);
  const [fountainOpen, setFountainOpen] = useState(false);
  const [bountyOpen, setBountyOpen] = useState(false);
  const [waveSelectOpen, setWaveSelectOpen] = useState(false);


  const [waveCommissions, setWaveCommissions] = useState<DistrictBountyDef[]>(() =>
    generateWaveCommissions(1, 0)
  );
  const [commissionRerollsUsed, setCommissionRerollsUsed] = useState(0);
  const [commissionStreak, setCommissionStreak] = useState(0);
  const commissionStreakRef = useRef(0);
  commissionStreakRef.current = commissionStreak;

  const [activeBounty, setActiveBounty] = useState<ActiveBountyState | null>(() => {
    const initialOffers = generateWaveCommissions(1, 0);
    return {
      def: initialOffers[0],
      progress: initialOffers[0].endowedStart,
      completed: false,
      claimed: false,
    };
  });
  const [activeWorldEvent, setActiveWorldEvent] = useState<ActiveWorldEventState | null>(null);
  const activeBountyRef = useRef(activeBounty);
  activeBountyRef.current = activeBounty;
  const activeEventRef = useRef(activeWorldEvent);
  activeEventRef.current = activeWorldEvent;
  const grantCommissionRef = useRef<(bounty: ActiveBountyState) => void>(() => {});

  const pausedByMenu = useRef(false);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [engineConfig, setEngineConfig] = useState<{ attempt: number; safeMode: boolean }>({
    attempt: 0,
    safeMode: false,
  });
  const [loadTasks, setLoadTasks] = useState<LoadTaskState[]>(() => createInitialLoadTasks());
  const loadSnapshot = useMemo(() => computeLoadSnapshot(loadTasks), [loadTasks]);
  const isGameReady = loadSnapshot.isComplete;

  // Firebase Auth & Cloud Save state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const authUserRef = useRef<User | null>(null);
  authUserRef.current = authUser;
  const [authSigningIn, setAuthSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [cloudHydratedUid, setCloudHydratedUid] = useState<string | null>(null);
  const cloudHydratedUidRef = useRef<string | null>(null);
  const cloudAppliedRef = useRef(false);
  const cloudDocExistsRef = useRef(false);
  const lastCloudFingerprintRef = useRef('');
  const cloudSyncTimerRef = useRef<number | null>(null);

  // Multiplayer Plaza (15-player strict server) & 1v1 Sky Arena Betting PvP state
  const mpClientRef = useRef<MultiplayerClient | null>(null);
  const [mpStatus, setMpStatus] = useState<ConnectionStatus>('disconnected');
  const [mpStatusDetail, setMpStatusDetail] = useState<string | null>(null);
  const [mpSelfUid, setMpSelfUid] = useState<string | null>(null);
  const [mpOnlineCount, setMpOnlineCount] = useState(0);
  const [mpMaxPlayers, setMpMaxPlayers] = useState(MAX_PLAZA_PLAYERS);
  const [mpPlayers, setMpPlayers] = useState<RemotePlayerState[]>([]);
  const [mpChat, setMpChat] = useState<ChatMessage[]>([]);
  const [mpFriends, setMpFriends] = useState<FriendEntry[]>([]);
  const [mpFriendRequests, setMpFriendRequests] = useState<FriendRequestEntry[]>([]);
  const [mpParty, setMpParty] = useState<PartyState | null>(null);
  const partyCount = Math.max(1, Math.min(4, mpParty?.members?.length ?? 1));
  useEffect(() => {
    engineRef.current?.setCoopPlayerCount(partyCount);
  }, [partyCount]);
  const [pendingPartyInvite, setPendingPartyInvite] = useState<PartyInvitePayload | null>(null);
  const [pendingPlazaInvite, setPendingPlazaInvite] = useState<{ fromUid: string; fromName: string } | null>(null);
  const [selectedRemoteUid, setSelectedRemoteUid] = useState<string | null>(null);
  const [blockedUids, setBlockedUids] = useState<Set<string>>(() => new Set());
  const [mutedUids, setMutedUids] = useState<Set<string>>(() => new Set());
  const [mpNotice, setMpNotice] = useState<{ level: 'info' | 'warn' | 'error'; message: string } | null>(null);
  const [lockedItemIds, setLockedItemIds] = useState<Set<string>>(() => new Set());
  const [pvpSession, setPvpSession] = useState<PvpSessionState | null>(null);
  const [pvpMatchResult, setPvpMatchResult] = useState<PvpMatchResult | null>(null);
  const [pvpRating, setPvpRating] = useState(400);
  const [pvpWins, setPvpWins] = useState(0);
  const [pvpLosses, setPvpLosses] = useState(0);
  const [savedFriendUids, setSavedFriendUids] = useState<string[]>([]);
  const [pvpHistory, setPvpHistory] = useState<StoredPvpMatchRecord[]>([]);

  const mpSelfUidRef = useRef<string | null>(null);
  mpSelfUidRef.current = mpSelfUid;
  const mpNoticeTimerRef = useRef<number | null>(null);
  const prevPvpPhaseRef = useRef<string | null>(null);

  const showMpNotice = useCallback((level: 'info' | 'warn' | 'error', message: string) => {
    setMpNotice({ level, message });
    if (mpNoticeTimerRef.current !== null) clearTimeout(mpNoticeTimerRef.current);
    mpNoticeTimerRef.current = window.setTimeout(() => setMpNotice(null), 4200);
  }, []);

  const latestCloudInputsRef = useRef({
    rpg,
    bestScore,
    bestWave,
    currentWave,
    accessibility,
    pvpRating,
    pvpWins,
    pvpLosses,
    savedFriendUids,
    servantClass,
    element,
    defeatedBosses,
  });
  latestCloudInputsRef.current = {
    rpg,
    bestScore,
    bestWave,
    currentWave,
    accessibility,
    pvpRating,
    pvpWins,
    pvpLosses,
    savedFriendUids,
    servantClass,
    element,
    defeatedBosses,
  };

  const flushCloudSaveNow = useCallback((overrideState?: OfflineSaveState) => {
    const user = authUserRef.current;
    if (!user || cloudHydratedUidRef.current !== user.uid) return;
    const cur = latestCloudInputsRef.current;
    const targetRpg = overrideState?.rpg ?? cur.rpg;
    const targetBestScore = overrideState?.bestScore ?? cur.bestScore;
    const targetBestWave = overrideState?.bestWave ?? cur.bestWave;
    const targetCurrentWave = overrideState?.currentWave ?? cur.currentWave;
    const targetAcc = overrideState
      ? {
          shakeStrength: overrideState.graphicsSettings.shakeStrength,
          reducedMotion: overrideState.graphicsSettings.reducedMotion,
          bloomStrength: overrideState.graphicsSettings.bloomStrength,
          bloomRadius: overrideState.graphicsSettings.bloomRadius,
          safeZoneThirdPerson: overrideState.graphicsSettings.safeZoneThirdPerson ?? true,
        }
      : cur.accessibility;
    const targetClass = overrideState?.selectedServantClass ?? cur.servantClass;
    const targetElement = overrideState?.selectedElement ?? cur.element;
    const targetDefeatedBosses = overrideState?.defeatedBosses ?? cur.defeatedBosses;

    const fingerprint = computeCloudProfileFingerprint({
      rpg: targetRpg,
      bestScore: targetBestScore,
      bestWave: targetBestWave,
      currentWave: targetCurrentWave,
      accessibility: targetAcc,
      pvpRating: cur.pvpRating,
      pvpWins: cur.pvpWins,
      pvpLosses: cur.pvpLosses,
      savedFriendUids: cur.savedFriendUids,
      servantClass: targetClass,
      element: targetElement,
      defeatedBosses: targetDefeatedBosses,
    });
    if (fingerprint === lastCloudFingerprintRef.current) return;

    if (cloudSyncTimerRef.current !== null) {
      clearTimeout(cloudSyncTimerRef.current);
      cloudSyncTimerRef.current = null;
    }

    setCloudSyncStatus('syncing');
    void saveCloudUserProfile(
      user,
      targetRpg,
      targetBestScore,
      targetBestWave,
      targetAcc,
      cloudDocExistsRef.current,
      {
        pvpRating: cur.pvpRating,
        pvpWins: cur.pvpWins,
        pvpLosses: cur.pvpLosses,
        friendUids: cur.savedFriendUids,
        currentWave: targetCurrentWave,
        servantClass: targetClass,
        element: targetElement,
        defeatedBosses: targetDefeatedBosses,
      }
    )
      .then((ok) => {
        if (!ok) {
          setCloudSyncStatus('error');
          return;
        }
        cloudDocExistsRef.current = true;
        lastCloudFingerprintRef.current = fingerprint;
        setCloudSyncStatus('synced');
        void upsertPublicProfile(user, {
          servantClass: targetClass,
          element: targetElement,
          masteryRank: targetRpg.masteryRank,
          pvpRating: cur.pvpRating,
          pvpWins: cur.pvpWins,
          pvpLosses: cur.pvpLosses,
        });
      })
      .catch(() => {
        setCloudSyncStatus('error');
      });
  }, []);

  useEffect(() => {
    const unsub = subscribeAuth(async (user) => {
      setAuthUser(user);
      if (user) {
        setAuthError(null);
      }
      cloudHydratedUidRef.current = null;
      setCloudHydratedUid(null);
      if (cloudSyncTimerRef.current !== null) {
        clearTimeout(cloudSyncTimerRef.current);
        cloudSyncTimerRef.current = null;
      }
      if (!user) {
        cloudDocExistsRef.current = false;
        cloudAppliedRef.current = false;
        lastCloudFingerprintRef.current = '';
        setCloudSyncStatus('idle');
        mpClientRef.current?.disconnect();
        setMpSelfUid(null);
        setMpPlayers([]);
        setPvpSession(null);
        engineRef.current?.clearRemotePlayers();
        return;
      }
      setCloudSyncStatus('syncing');
      try {
        const [loaded, hist] = await Promise.all([
          loadCloudUserProfile(user),
          loadMyPvpHistory(user.uid),
        ]);
        if (authUserRef.current?.uid !== user.uid) return;
        setPvpHistory(hist);
        if (loaded) {
          cloudDocExistsRef.current = true;
          const merged = resolveCloudAccountMerge(
            {
              rpg: rpgRef.current,
              bestScore: bestScoreRef.current,
              bestWave: bestWaveRef.current,
              currentWave: currentWaveRef.current,
              hasLocalSavedProgress: hasLocalSavedProgressRef.current,
              defeatedBosses: latestCloudInputsRef.current.defeatedBosses,
            },
            loaded
          );
          if (merged.shouldApplyCloud) {
            cloudAppliedRef.current = true;
            hasLocalSavedProgressRef.current = true;
            const latestInputs = latestCloudInputsRef.current;
            const resolvedClass = merged.selectedServantClass ?? latestInputs.servantClass;
            const resolvedElement = merged.selectedElement ?? latestInputs.element;
            const resolvedBosses = merged.defeatedBosses ?? latestInputs.defeatedBosses;
            const resolvedAcc: AccessibilitySettings = merged.accessibility
              ? {
                  ...merged.accessibility,
                  safeZoneThirdPerson: latestInputs.accessibility.safeZoneThirdPerson ?? true,
                }
              : latestInputs.accessibility;
            setRpg(merged.rpg);
            setBestScore(merged.bestScore);
            setBestWave(merged.bestWave);
            setCurrentWave(merged.currentWave);
            if (merged.defeatedBosses) setDefeatedBosses(merged.defeatedBosses);
            engineRef.current?.setSavedWave(merged.currentWave);
            if (merged.selectedServantClass) setServantClass(merged.selectedServantClass);
            if (merged.selectedElement) setElement(merged.selectedElement);
            if (merged.accessibility) {
              setAccessibility(resolvedAcc);
            }
            if (
              merged.currentWave === normalizeWaveNumber(loaded.currentWave || loaded.rpg.currentWave, 1) &&
              merged.bestWave === normalizeWaveNumber(loaded.bestWave || loaded.rpg.highestWave, 1) &&
              merged.bestScore === loaded.bestScore
            ) {
              lastCloudFingerprintRef.current = computeCloudProfileFingerprint({
                rpg: merged.rpg,
                bestScore: merged.bestScore,
                bestWave: merged.bestWave,
                currentWave: merged.currentWave,
                accessibility: resolvedAcc,
                pvpRating: loaded.pvpRating,
                pvpWins: loaded.pvpWins,
                pvpLosses: loaded.pvpLosses,
                savedFriendUids: loaded.friendUids,
                servantClass: resolvedClass,
                element: resolvedElement,
                defeatedBosses: resolvedBosses,
              });
            } else {
              lastCloudFingerprintRef.current = '';
            }
          } else {
            lastCloudFingerprintRef.current = '';
          }
          setPvpRating(loaded.pvpRating);
          setPvpWins(loaded.pvpWins);
          setPvpLosses(loaded.pvpLosses);
          setSavedFriendUids(loaded.friendUids);
          cloudHydratedUidRef.current = user.uid;
          setCloudHydratedUid(user.uid);
          setCloudSyncStatus('synced');
        } else {
          cloudDocExistsRef.current = false;
          lastCloudFingerprintRef.current = '';
          cloudHydratedUidRef.current = user.uid;
          setCloudHydratedUid(user.uid);
          setCloudSyncStatus('idle');
        }
      } catch {
        cloudHydratedUidRef.current = null;
        setCloudHydratedUid(null);
        setCloudSyncStatus('error');
      }
    });
    return unsub;
  }, []);

  // Debounced Firestore sync when signed in (only after initial cloud hydration finishes)
  useEffect(() => {
    if (!authUser || cloudHydratedUid !== authUser.uid) return;

    if (cloudSyncTimerRef.current !== null) {
      clearTimeout(cloudSyncTimerRef.current);
    }
    cloudSyncTimerRef.current = window.setTimeout(() => {
      cloudSyncTimerRef.current = null;
      const fingerprint = computeCloudProfileFingerprint({
        rpg: rpgRef.current,
        bestScore: bestScoreRef.current,
        bestWave: bestWaveRef.current,
        currentWave: currentWaveRef.current,
        accessibility,
        pvpRating,
        pvpWins,
        pvpLosses,
        savedFriendUids,
        servantClass,
        element,
        defeatedBosses,
      });
      if (fingerprint === lastCloudFingerprintRef.current) return;
      flushCloudSaveNow();
    }, 2500);

    return () => {
      if (cloudSyncTimerRef.current !== null) {
        clearTimeout(cloudSyncTimerRef.current);
        cloudSyncTimerRef.current = null;
      }
    };
  }, [
    authUser,
    cloudHydratedUid,
    rpg.updatedAtMs,
    bestScore,
    bestWave,
    currentWave,
    accessibility,
    pvpRating,
    pvpWins,
    pvpLosses,
    savedFriendUids,
    servantClass,
    element,
    defeatedBosses,
    flushCloudSaveNow,
  ]);

  // Pre-warm Firebase Auth popup relay after game boot finishes (off critical load path)
  useEffect(() => {
    if (!isGameReady || authUser) return;
    let cancelled = false;
    const scheduleWarmUp = () => {
      if (!cancelled) {
        void warmUpGoogleSignIn();
      }
    };
    const idleWin = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let timerId: number | null = null;
    let idleId: number | null = null;
    if (typeof idleWin.requestIdleCallback === 'function') {
      idleId = idleWin.requestIdleCallback(scheduleWarmUp, { timeout: 1500 });
    } else {
      timerId = window.setTimeout(scheduleWarmUp, 450);
    }
    const onOnline = () => {
      setAuthError(null);
      if (!authUserRef.current) {
        void warmUpGoogleSignIn();
      }
    };
    window.addEventListener('online', onOnline);
    return () => {
      cancelled = true;
      if (idleId !== null && typeof idleWin.cancelIdleCallback === 'function') {
        idleWin.cancelIdleCallback(idleId);
      }
      if (timerId !== null) {
        clearTimeout(timerId);
      }
      window.removeEventListener('online', onOnline);
    };
  }, [isGameReady, authUser]);

  const handleSignInGoogle = useCallback(async () => {
    if (authSigningIn) return;
    setAuthSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const summary = classifyAuthError(err);
      if (!summary.isCancellation) {
        setCloudSyncStatus('error');
        setAuthError(summary.message);
      }
    } finally {
      setAuthSigningIn(false);
    }
  }, [authSigningIn]);

  const handleSignOut = useCallback(async () => {
    try {
      mpClientRef.current?.disconnect();
      await signOutAccount();
    } catch {
      // ignore sign-out error
    }
  }, []);

  const buildMpProfilePayload = useCallback((): PlayerProfileSyncPayload => {
    const curRpg = rpgRef.current;
    const loadoutNow: Loadout = { servantClass, element };
    const st = computeStats(curRpg, loadoutNow);
    const eqWepId = curRpg.equippedWeapon;
    const eqWep = curRpg.weapons.find((w) => w.id === eqWepId) ?? curRpg.weapons[0];
    const eqArtIds = Object.values(curRpg.equippedArtifacts).filter((id): id is string => Boolean(id));
    const eqArts = eqArtIds
      .map((id) => curRpg.artifacts.find((a) => a.id === id))
      .filter((a): a is NonNullable<typeof a> => Boolean(a));
    const equippedItemIds = [...(eqWep ? [eqWep.id] : []), ...eqArtIds];

    return {
      username: (authUser?.displayName || 'Hunter').slice(0, 20),
      servantClass,
      element,
      level: Math.max(1, curRpg.masteryRank),
      hp: Math.round(st.hp),
      maxHp: Math.round(st.hp),
      pvpRating,
      pvpWins,
      pvpLosses,
      equipment: {
        weaponName: eqWep?.name ?? 'Iron Blade',
        weaponRarity: eqWep?.rarity ?? 1,
        weaponLevel: eqWep?.level ?? 1,
        artifactCount: eqArts.length,
        artifactSummary: eqArts.map((a) => ({
          slot: a.slot,
          name: a.name,
          rarity: a.rarity,
          level: a.level,
        })),
        atk: Math.round(st.atk),
        hp: Math.round(st.hp),
        def: Math.round(st.def),
        critRate: Number(st.critRate.toFixed(3)),
      },
      equippedItemIds,
      inventoryItems: [...curRpg.weapons, ...curRpg.artifacts],
    };
  }, [authUser, servantClass, element, pvpRating, pvpWins, pvpLosses]);

  const buildMpProfileRef = useRef(buildMpProfilePayload);
  buildMpProfileRef.current = buildMpProfilePayload;
  const savedFriendsRef = useRef(savedFriendUids);
  savedFriendsRef.current = savedFriendUids;

  // Initialize authoritative MultiplayerClient once
  useEffect(() => {
    const client = new MultiplayerClient({
      onStatusChange: (st, detail) => {
        setMpStatus(st);
        setMpStatusDetail(detail ?? null);
        if (st === 'disconnected') {
          setMpPlayers([]);
          engineRef.current?.clearRemotePlayers();
        }
      },
      onWelcome: (w) => {
        setMpSelfUid(w.selfUid);
        setMpOnlineCount(w.onlineCount);
        setMpMaxPlayers(w.maxPlayers);
        setMpPlayers(w.players);
        setMpChat(() => {
          const seen = new Set<string>();
          return w.chatHistory.filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)));
        });
        setMpFriends(w.friends);
        setMpFriendRequests(() => {
          const seen = new Set<string>();
          return w.friendRequests.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
        });
        setMpParty(w.party);
        setLockedItemIds(new Set(w.lockedItemIds));
        setPvpSession(w.activePvp);
        engineRef.current?.syncRemotePlayers(w.players, w.selfUid);
      },
      onPlazaSnapshot: (onlineCount, maxPlayers, players) => {
        setMpOnlineCount(onlineCount);
        setMpMaxPlayers(maxPlayers);
        setMpPlayers(players);
        engineRef.current?.syncRemotePlayers(players, mpSelfUidRef.current);
      },
      onPlayerJoined: (player, onlineCount) => {
        setMpOnlineCount(onlineCount);
        setMpPlayers((prev) => {
          const next = [...prev.filter((p) => p.uid !== player.uid), player];
          engineRef.current?.syncRemotePlayers(next, mpSelfUidRef.current);
          return next;
        });
      },
      onPlayerLeft: (uid, onlineCount) => {
        setMpOnlineCount(onlineCount);
        setMpPlayers((prev) => {
          const next = prev.filter((p) => p.uid !== uid);
          engineRef.current?.syncRemotePlayers(next, mpSelfUidRef.current);
          return next;
        });
      },
      onPlayerEmote: (uid, emote, seq) => {
        engineRef.current?.triggerRemoteEmote(uid, emote, seq);
      },
      onChatMessage: (msg) => {
        setMpChat((prev) => [...prev.filter((m) => m.id !== msg.id).slice(-79), msg]);
      },
      onFriendsUpdate: (friends, reqs) => {
        setMpFriends(friends);
        setMpFriendRequests(() => {
          const seen = new Set<string>();
          return reqs.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
        });
        setSavedFriendUids(friends.map((f) => f.uid));
      },
      onPlazaInvite: (fromUid, fromName) => {
        setPendingPlazaInvite({ fromUid, fromName });
      },
      onPartyUpdate: (party) => setMpParty(party),
      onPartyInvite: (invite) => setPendingPartyInvite(invite),
      onLockedItemsUpdate: (ids) => setLockedItemIds(new Set(ids)),
      onPvpSessionUpdate: (session) => {
        setPvpSession(session);
        const selfUid = mpSelfUidRef.current;
        if (session && selfUid && (session.phase === 'countdown' || session.phase === 'fighting' || session.phase === 'paused_disconnect')) {
          const wasInArena =
            prevPvpPhaseRef.current === 'countdown' ||
            prevPvpPhaseRef.current === 'fighting' ||
            prevPvpPhaseRef.current === 'paused_disconnect';
          if (!wasInArena) {
            const oppUid = session.challengerUid === selfUid ? session.targetUid : session.challengerUid;
            setMenu(null);
            setFountainOpen(false);
            setBountyOpen(false);
            setSelectedRemoteUid(null);
            engineRef.current?.enterPvpArena(session.matchId, selfUid, oppUid, session.combatants);
          } else {
            engineRef.current?.updatePvpArenaTick({
              matchId: session.matchId,
              phase: session.phase,
              combatants: session.combatants,
            });
          }
        }
        prevPvpPhaseRef.current = session?.phase ?? null;
      },
      onPvpArenaTick: (tick) => {
        engineRef.current?.updatePvpArenaTick(tick);
        setPvpSession((prev) =>
          prev && prev.matchId === tick.matchId
            ? {
                ...prev,
                phase: tick.phase,
                countdownRemaining: tick.countdownRemaining,
                pauseRemaining: tick.pauseRemaining,
                disconnectedUid: tick.disconnectedUid,
                combatants: tick.combatants,
              }
            : prev
        );
      },
      onPvpCombatEvent: (evt) => {
        engineRef.current?.applyPvpCombatEvent(evt);
      },
      onPvpMatchResult: (result) => {
        const selfUid = mpSelfUidRef.current;
        setPvpMatchResult(result);
        setPvpSession(null);
        prevPvpPhaseRef.current = null;
        engineRef.current?.exitPvpArenaToPlaza();

        // Atomic client-side RPG inventory reconciliation + PvP rating update
        if (selfUid) {
          const isWinner = result.winnerUid === selfUid;
          setPvpRating(isWinner ? result.winnerNewRating : result.loserNewRating);
          if (isWinner) setPvpWins((w) => w + 1);
          else setPvpLosses((l) => l + 1);

          setRpg((prev) => {
            if (isWinner) {
              const weapons = [...prev.weapons];
              const artifacts = [...prev.artifacts];
              for (const wItem of result.wonItems) {
                const raw = wItem.rawItem;
                if (raw.kind === 'weapon' && !weapons.some((w) => w.id === raw.id)) {
                  weapons.push(raw);
                } else if (raw.kind === 'artifact' && !artifacts.some((a) => a.id === raw.id)) {
                  artifacts.push(raw);
                }
              }
              return { ...prev, weapons, artifacts, updatedAtMs: Date.now() };
            } else if (result.lostItemId) {
              return {
                ...prev,
                weapons: prev.weapons.filter((w) => w.id !== result.lostItemId),
                artifacts: prev.artifacts.filter((a) => a.id !== result.lostItemId),
                updatedAtMs: Date.now(),
              };
            }
            return prev;
          });

          const rec: StoredPvpMatchRecord = {
            matchId: result.matchId,
            winnerUid: result.winnerUid,
            winnerName: result.winnerName,
            loserUid: result.loserUid,
            loserName: result.loserName,
            reason: result.reason,
            durationSec: result.durationSec,
            winnerDelta: result.winnerDelta,
            loserDelta: result.loserDelta,
            timestamp: result.timestamp,
          };
          setPvpHistory((prev) => [rec, ...prev.filter((r) => r.matchId !== rec.matchId)].slice(0, 20));
          if (isWinner) {
            void recordPvpMatchHistory(rec);
          }
        }
      },
      onNotice: (level, message) => {
        showMpNotice(level, message);
      },
    });
    mpClientRef.current = client;
    return () => {
      client.disconnect();
      mpClientRef.current = null;
    };
  }, [showMpNotice]);

  // Auto-connect to the Shared Multiplayer Plaza once signed in & playing
  const handleConnectPlaza = useCallback(() => {
    if (!authUser) return;
    mpClientRef.current?.connect(
      () => getFirebaseIdToken(),
      () => buildMpProfileRef.current(),
      () => savedFriendsRef.current
    );
  }, [authUser]);

  useEffect(() => {
    if (phase === 'playing' && authUser && mpStatus === 'disconnected') {
      handleConnectPlaza();
    }
  }, [phase, authUser, mpStatus, handleConnectPlaza]);

  // Sync loadout/inventory changes to Plaza server only when loadout actually changes
  useEffect(() => {
    if (mpStatus === 'connected') {
      mpClientRef.current?.sendProfileSync(buildMpProfilePayload());
    }
  }, [mpStatus, servantClass, element, rpg.masteryRank, rpg.weapons, rpg.artifacts, rpg.runeRanks, rpg.fountainRanks, buildMpProfilePayload]);

  useEffect(() => {
    return () => {
      if (waveBannerTimerRef.current !== null) {
        clearTimeout(waveBannerTimerRef.current);
      }
      if (streakTimerRef.current !== null) {
        clearTimeout(streakTimerRef.current);
      }
    };
  }, []);

  // Dopamine damage flash, overdrive surge, and combo milestone callouts
  useEffect(() => {
    if (phase !== 'playing') {
      prevHpRef.current = hud.hp;
      prevComboRef.current = 0;
      prevOverdriveRef.current = 0;
      return;
    }
    if (hud.hp < prevHpRef.current - 1 && hud.activeZone === 'combat_zone') {
      setDamageFlashKey((k) => k + 1);
    }
    prevHpRef.current = hud.hp;

    const triggerCallout = (title: string, color: string) => {
      setStreakCallout({ id: allocToastId(), title, color });
      if (streakTimerRef.current !== null) clearTimeout(streakTimerRef.current);
      streakTimerRef.current = window.setTimeout(() => {
        streakTimerRef.current = null;
        setStreakCallout(null);
      }, 1700);
    };

    if (hud.overdriveActiveSec > 0 && prevOverdriveRef.current <= 0) {
      triggerCallout('OVERDRIVE · BURST FULL', '#fbbf24');
    } else if (hud.combo > prevComboRef.current) {
      if (hud.combo === 6) triggerCallout('BRUTAL · A RANK', '#38bdf8');
      else if (hud.combo === 10) triggerCallout('SAVAGE · S RANK', '#f97316');
      else if (hud.combo === 16) triggerCallout('SHOWSTOPPER · SS RANK', '#ec4899');
      else if (hud.combo === 25) triggerCallout('APO-KALYPSE · SSS!', '#fbbf24');
    }
    prevComboRef.current = hud.combo;
    prevOverdriveRef.current = hud.overdriveActiveSec;

    // Progress combo-based Per-Wave Commission
    const curComm = activeBountyRef.current;
    if (
      hud.activeZone === 'combat_zone' &&
      curComm &&
      !curComm.completed &&
      curComm.def.objective === 'combo_mastery' &&
      hud.combo > curComm.progress
    ) {
      const nextProg = Math.min(curComm.def.targetCount, hud.combo);
      if (nextProg >= curComm.def.targetCount) {
        grantCommissionRef.current({ ...curComm, progress: nextProg, completed: true, claimed: false });
      } else {
        setActiveBounty({ ...curComm, progress: nextProg });
      }
    }
  }, [phase, hud.hp, hud.combo, hud.overdriveActiveSec, hud.activeZone]);

  // Wave announcement banner + Per-Wave Commission refresh
  useEffect(() => {
    const showBanner = (wave: number, subtitle: string) => {
      setWaveBanner({ wave, subtitle });
      if (waveBannerTimerRef.current !== null) {
        clearTimeout(waveBannerTimerRef.current);
      }
      waveBannerTimerRef.current = window.setTimeout(() => {
        waveBannerTimerRef.current = null;
        setWaveBanner(null);
      }, 2600);
    };

    const enteredCombat = prevZoneRef.current !== 'combat_zone' && hud.activeZone === 'combat_zone';
    const nextWaveStarted = hud.activeZone === 'combat_zone' && hud.wave > prevWaveRef.current && !hud.waveCleared;

    if (enteredCombat || nextWaveStarted) {
      prevWaveRef.current = hud.wave;
      const profile = getWaveDifficultyProfile(hud.wave);
      showBanner(hud.wave, `${hud.waveName} · ${profile.tierLabel}`);

      // Generate fresh 3 Per-Wave Commissions whenever entering a new wave
      if (activeBountyRef.current?.def.waveNumber !== hud.wave) {
        const offers = generateWaveCommissions(hud.wave, 0);
        setWaveCommissions(offers);
        setCommissionRerollsUsed(0);
        setActiveBounty({
          def: offers[0],
          progress: offers[0].endowedStart,
          completed: false,
          claimed: false,
        });
      }
    } else if (
      phase === 'playing' &&
      hud.activeZone === 'park_lobby' &&
      !activeBountyRef.current?.completed &&
      activeBountyRef.current?.def.waveNumber !== hud.wave
    ) {
      const lobbyOffers = generateWaveCommissions(Math.max(1, hud.wave), 0);
      setWaveCommissions(lobbyOffers);
      setCommissionRerollsUsed(0);
      setActiveBounty({
        def: lobbyOffers[0],
        progress: lobbyOffers[0].endowedStart,
        completed: false,
        claimed: false,
      });
    } else if (phase === 'title' || phase === 'gameover') {
      const targetWave = Math.max(1, hud.wave || currentWaveRef.current);
      prevWaveRef.current = 1;
      setWaveBanner(null);
      const resetOffers = generateWaveCommissions(targetWave, 0);
      setWaveCommissions(resetOffers);
      setCommissionRerollsUsed(0);
      setCommissionStreak(0);
      setActiveBounty({
        def: resetOffers[0],
        progress: resetOffers[0].endowedStart,
        completed: false,
        claimed: false,
      });
    }
    prevZoneRef.current = hud.activeZone;
  }, [phase, hud.activeZone, hud.wave, hud.waveName, hud.waveCleared]);

  // World event countdown ticker while in Combat Zone (stable interval without 1s teardown churn)
  const isWorldEventTicking =
    phase === 'playing' &&
    hud.activeZone === 'combat_zone' &&
    Boolean(activeWorldEvent && !activeWorldEvent.completed);
  useEffect(() => {
    if (!isWorldEventTicking) return;
    const id = window.setInterval(() => {
      setActiveWorldEvent((cur) => {
        if (!cur || cur.completed) return cur;
        const nextSec = cur.remainingSec - 1;
        if (nextSec <= 0) return null;
        return { ...cur, remainingSec: nextSec };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [isWorldEventTicking]);

  const currentOfflineSaveState = useMemo<OfflineSaveState>(
    () => ({
      version: 1,
      saveVersion: SAVE_VERSION,
      lastUpdated: new Date(rpg.updatedAtMs || Date.now()).toISOString(),
      deviceId: offlineDeviceId,
      rpg: rpg.currentWave === currentWave ? rpg : { ...rpg, currentWave },
      unlockedServants,
      selectedServantClass: servantClass,
      selectedElement: element,
      bestScore,
      bestWave,
      currentWave,
      defeatedBosses,
      audioSettings: {
        sfxVolume: hud.sfxVolume,
        musicVolume: hud.musicVolume,
        isMuted: hud.isMuted,
        isMusicMuted: hud.isMusicMuted,
      },
      graphicsSettings: {
        qualityTier,
        shakeStrength: accessibility.shakeStrength,
        reducedMotion: accessibility.reducedMotion,
        bloomStrength: accessibility.bloomStrength,
        bloomRadius: accessibility.bloomRadius,
        safeZoneThirdPerson: accessibility.safeZoneThirdPerson ?? true,
      },
      shakeStrength: accessibility.shakeStrength,
      reducedMotion: accessibility.reducedMotion,
      bloomStrength: accessibility.bloomStrength,
      bloomRadius: accessibility.bloomRadius,
      safeZoneThirdPerson: accessibility.safeZoneThirdPerson ?? true,
    }),
    [
      offlineDeviceId,
      rpg,
      unlockedServants,
      servantClass,
      element,
      bestScore,
      bestWave,
      currentWave,
      defeatedBosses,
      hud.sfxVolume,
      hud.musicVolume,
      hud.isMuted,
      hud.isMusicMuted,
      qualityTier,
      accessibility,
    ]
  );

  const offlineSaveStateRef = useRef<OfflineSaveState>(currentOfflineSaveState);
  offlineSaveStateRef.current = currentOfflineSaveState;

  const captureLiveSaveSnapshot = useCallback((): OfflineSaveState | null => {
    if (!offlineHydratedRef.current) return null;
    const base = offlineSaveStateRef.current;
    const liveWave = engineRef.current ? engineRef.current.getResumeWave() : currentWaveRef.current;
    const liveBestScore = Math.max(base.bestScore, hudScoreRef.current);
    return {
      ...base,
      currentWave: liveWave,
      bestScore: liveBestScore,
      rpg: {
        ...base.rpg,
        currentWave: liveWave,
      },
    };
  }, []);

  // Hydrate from dual-write localStorage + IndexedDB on boot and attach background/pause/power-off flush listeners
  useEffect(() => {
    let cancelled = false;
    const detachLifecycle = offlineSaveManager.attachLifecycleListeners(
      captureLiveSaveSnapshot,
      (_reason, flushedState) => {
        flushCloudSaveNow(flushedState);
      }
    );

    setLoadTasks((prev) =>
      updateLoadTask(prev, 'save', 0.2, 'Reading local profile & IndexedDB cache', { markActive: true })
    );

    void offlineSaveManager
      .initialize(offlineSaveStateRef.current, { deferRecoveryEncoding: true })
      .then(({ state, deviceId, loadedFromStorage }) => {
        if (cancelled) return;
        setOfflineDeviceId(deviceId);
        if (loadedFromStorage && !cloudAppliedRef.current) {
          hasLocalSavedProgressRef.current = true;
          const resolvedWave = Math.max(1, state.currentWave ?? state.rpg.currentWave ?? 1);
          setRpg({ ...state.rpg, currentWave: resolvedWave });
          setUnlockedServants(state.unlockedServants);
          setServantClass(state.selectedServantClass);
          setElement(state.selectedElement);
          setBestScore(state.bestScore);
          setBestWave(state.bestWave);
          setCurrentWave(resolvedWave);
          setDefeatedBosses(state.defeatedBosses);
          setQualityTier(state.graphicsSettings.qualityTier);
          setAccessibility({
            shakeStrength: state.graphicsSettings.shakeStrength,
            reducedMotion: state.graphicsSettings.reducedMotion,
            bloomStrength: state.graphicsSettings.bloomStrength,
            bloomRadius: state.graphicsSettings.bloomRadius,
            safeZoneThirdPerson: state.graphicsSettings.safeZoneThirdPerson ?? true,
          });
          engineRef.current?.setSavedWave(resolvedWave);
          engineRef.current?.setQualityTier(state.graphicsSettings.qualityTier);
          engineRef.current?.setSfxVolume(state.audioSettings.isMuted ? 0 : state.audioSettings.sfxVolume);
          engineRef.current?.setMusicVolume(state.audioSettings.isMusicMuted ? 0 : state.audioSettings.musicVolume);
        } else {
          engineRef.current?.setSavedWave(currentWaveRef.current);
        }
        offlineHydratedRef.current = true;
        setLoadTasks((prev) =>
          updateLoadTask(
            prev,
            'save',
            1,
            loadedFromStorage ? 'Saved profile restored' : 'Explorer profile ready'
          )
        );
      })
      .catch(() => {
        if (cancelled) return;
        offlineHydratedRef.current = true;
        setLoadTasks((prev) => updateLoadTask(prev, 'save', 1, 'Using default local profile'));
      });

    return () => {
      cancelled = true;
      detachLifecycle();
    };
  }, [captureLiveSaveSnapshot, flushCloudSaveNow]);

  // Preload Servant class portraits on boot so loading progress reflects real asset decoding
  useEffect(() => {
    let cancelled = false;
    const total = CLASS_ORDER.length;
    let completed = 0;

    setLoadTasks((prev) =>
      updateLoadTask(prev, 'portraits', 0, `Caching 0 / ${total} class artworks`)
    );

    const markOne = () => {
      if (cancelled) return;
      completed++;
      const detail =
        completed >= total
          ? `${total} / ${total} class artworks cached`
          : `Caching ${completed} / ${total} class artworks`;
      setLoadTasks((prev) => updateLoadTask(prev, 'portraits', completed / total, detail));
    };

    CLASS_ORDER.forEach((id) => {
      const img = new Image();
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        markOne();
      };
      img.onload = () => {
        if (typeof img.decode === 'function') {
          void img.decode().then(finish, finish);
        } else {
          finish();
        }
      };
      img.onerror = finish;
      img.src = `/portraits/${id}.png`;
      if (img.complete) {
        if (typeof img.decode === 'function') {
          void img.decode().then(finish, finish);
        } else {
          finish();
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-save offline (localStorage + IndexedDB + live APO1 recovery string) on player state or settings updates
  useEffect(() => {
    if (!offlineHydratedRef.current) return;
    offlineSaveManager.scheduleAutoSave(currentOfflineSaveState);
  }, [currentOfflineSaveState]);

  // Periodic background safety auto-save while playing (event-driven saves already flush on wave clear, EXP, pause & unload)
  useEffect(() => {
    if (phase !== 'playing') return;
    const id = window.setInterval(() => {
      const snap = captureLiveSaveSnapshot();
      if (snap) {
        offlineSaveManager.scheduleAutoSave(snap);
      }
    }, 15000);
    return () => clearInterval(id);
  }, [phase, captureLiveSaveSnapshot]);

  const lastBestScoreSyncMsRef = useRef(0);
  useEffect(() => {
    if (hud.score <= bestScore) return;
    const inActiveCombat = phase === 'playing' && hud.activeZone === 'combat_zone' && !hud.waveCleared;
    if (!inActiveCombat) {
      lastBestScoreSyncMsRef.current = performance.now();
      setBestScore(hud.score);
      return;
    }
    const now = performance.now();
    if (now - lastBestScoreSyncMsRef.current >= 5000) {
      lastBestScoreSyncMsRef.current = now;
      setBestScore(hud.score);
    }
  }, [hud.score, bestScore, phase, hud.activeZone, hud.waveCleared]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const toastTimers = new Set<number>();
    const pendingExpRef = { current: 0 };
    let expFlushTimer: number | null = null;

    const flushPendingExp = () => {
      if (expFlushTimer !== null) {
        clearTimeout(expFlushTimer);
        expFlushTimer = null;
      }
      const pending = pendingExpRef.current;
      if (pending <= 0) return;
      pendingExpRef.current = 0;
      setRpg((prev) => {
        const masteryExpMult = 1 + getMasteryBonuses(prev.masteryRank).expPct;
        const runBuffExpMult = getActivePvERunBuffMods(prev, 'combat_zone').expMult;
        const gained = Math.max(1, Math.round(pending * masteryExpMult * runBuffExpMult));
        return {
          ...prev,
          bankedExp: prev.bankedExp + gained,
          updatedAtMs: Date.now(),
        };
      });
    };

    let cancelled = false;
    if (engineConfig.attempt > 0) {
      setLoadTasks((prev) => resetEngineLoadTasks(prev));
    }

    let engine: KidapawanGameEngine | null = null;
    try {
      engine = new KidapawanGameEngine(
        container,
        {
          onPhaseChange: (nextPhase) => setPhase(nextPhase),
          onHudUpdate: (nextHud) => setHud(nextHud),
          onFloatText: (item) => {
            floatDispatcher.emit(item);
          },
          onFatalError: (msg) => setFatalError(msg),
          onInitError: (err) => {
            if (cancelled) return;
            const msg = err instanceof Error ? err.message : String(err);
            if (!engineConfig.safeMode && !/blocked/i.test(msg)) {
              setEngineConfig((prev) => ({ attempt: prev.attempt + 1, safeMode: true }));
            } else {
              setFatalError(msg);
            }
          },
          onLoadProgress: (update) => {
            if (cancelled) return;
            setLoadTasks((prev) =>
              updateLoadTask(prev, update.id, update.fraction, update.detail, {
                markActive: update.fraction < 1,
              })
            );
          },
          onContextRestored: () => setFatalError(null),
          onGainExp: (rawAmount) => {
            pendingExpRef.current += rawAmount;
            if (expFlushTimer === null) {
              expFlushTimer = window.setTimeout(() => {
                expFlushTimer = null;
                flushPendingExp();
              }, 1500);
            }
          },
          onWaveClear: (reward) => {
            if (!reward.granted) return;
            hasLocalSavedProgressRef.current = true;
            const curExpMult = getActivePvERunBuffMods(rpgRef.current, 'combat_zone').expMult;
            const displayBonusExp = Math.round(reward.bonusExp * curExpMult);
            setWaveClearNotice({ ...reward, bonusExp: displayBonusExp });
            setBestWave((cur) => Math.max(cur, reward.wave));
            setCurrentWave((cur) => Math.max(cur, reward.wave + 1));
            if (!activeBountyRef.current?.completed) {
              setCommissionStreak(0);
            }
            setRpg((prev) => {
              const expMult = getActivePvERunBuffMods(prev, 'combat_zone').expMult;
              const bonusExp = Math.round(reward.bonusExp * expMult);
              let next: RpgState = {
                ...prev,
                bankedExp: prev.bankedExp + bonusExp,
                apoShards: prev.apoShards + reward.apoShards,
                radiantShards: prev.radiantShards + reward.radiantShards,
                currentWave: Math.max(prev.currentWave, reward.wave + 1),
                highestWave: Math.max(prev.highestWave, reward.wave),
                materials: {
                  ...prev.materials,
                  aetherDust: prev.materials.aetherDust + 6 + reward.wave * 2,
                  reforgeCore: prev.materials.reforgeCore + reward.reforgeCores,
                  awakeningShard: prev.materials.awakeningShard + reward.awakeningShards,
                },
                updatedAtMs: Date.now(),
              };
              next = addMasteryXp(next, 25 + reward.wave * 8);
              next = recordQuestProgress(next, 'waves', 1);
              next = updateAchievementProgress(next, 'highestWave', reward.wave, true);
              next = tickRunBuffsOnWaveClear(next);
              return next;
            });
          },
          onWaveProgress: (resumeWave) => {
            hasLocalSavedProgressRef.current = true;
            const safeWave = Math.max(1, Math.floor(resumeWave));
            setCurrentWave(safeWave);
            setRpg((prev) =>
              prev.currentWave === safeWave
                ? prev
                : { ...prev, currentWave: safeWave, updatedAtMs: Date.now() }
            );
          },
          onPerfectDodge: () => {
            setRpg((prev) => {
              let next = recordQuestProgress(prev, 'dodges', 1);
              next = updateAchievementProgress(next, 'dodges', 1, false);
              return next;
            });
            const curBounty = activeBountyRef.current;
            if (curBounty && !curBounty.completed && curBounty.def.objective === 'perfect_dashes') {
              const nextProg = Math.min(curBounty.def.targetCount, curBounty.progress + 1);
              if (nextProg >= curBounty.def.targetCount) {
                grantCommissionRef.current({ ...curBounty, progress: nextProg, completed: true, claimed: false });
              } else {
                setActiveBounty({ ...curBounty, progress: nextProg });
              }
            }
          },
          onOpenFountain: () => {
            flushPendingExp();
            setMenu(null);
            setBountyOpen(false);
            setFountainOpen(true);
          },
          onZoneChange: (zone) => {
            if (zone === 'park_lobby') {
              mpClientRef.current?.sendZoneStatus('plaza');
              setWaveClearNotice(null);
            } else if (zone === 'combat_zone') {
              mpClientRef.current?.sendZoneStatus('combat_zone');
              setFountainOpen(false);
              setWaveClearNotice(null);
              if (!activeEventRef.current) {
                const tpl = WORLD_EVENTS[Math.floor(Math.random() * WORLD_EVENTS.length)];
                setActiveWorldEvent({
                  def: tpl,
                  remainingSec: tpl.durationSec,
                  progress: 0,
                  completed: false,
                });
              }
            } else {
              setFountainOpen(false);
              setWaveClearNotice(null);
            }
          },
          onSelectRemotePlayer: (uid) => {
            setSelectedRemoteUid(uid);
          },
          onLocalMove: (m) => {
            mpClientRef.current?.sendMoveThrottled(
              m.x,
              m.y,
              m.z,
              m.rotY,
              m.speed,
              m.isDashing,
              m.animState,
              m.hp,
              m.maxHp
            );
          },
          onPvpMove: (m) => {
            mpClientRef.current?.sendPvpMoveThrottled(
              m.matchId,
              m.x,
              m.z,
              m.rotY,
              m.speed,
              m.isDashing,
              m.animState
            );
          },
          onPvpAction: (a) => {
            mpClientRef.current?.sendPvpAction(a.matchId, a.kind, a.facingX, a.facingZ, a.chainIdx);
          },
          onKill: (info) => {
            if (info?.isBoss) {
              const bossKey = `wave_${prevWaveRef.current}_boss`;
              setDefeatedBosses((prev) => ({
                ...prev,
                [bossKey]: (prev[bossKey] ?? 0) + 1,
              }));
            }
            setRpg((prev) => {
              const { next: afterLoot, toast } = rollKillLoot(
                prev,
                Boolean(info?.isBoss),
                Boolean(info?.isElite),
                Math.random,
                'combat_zone'
              );
              if (toast) {
                setLootToasts((cur) => [...cur.filter((x) => x.id !== toast.id).slice(-3), toast]);
                const tId = window.setTimeout(() => {
                  toastTimers.delete(tId);
                  setLootToasts((cur) => cur.filter((x) => x.id !== toast.id));
                }, 3600);
                toastTimers.add(tId);
              }
              let updated = {
                ...afterLoot,
                totalKills: afterLoot.totalKills + 1,
              };
              updated = recordQuestProgress(updated, 'kills', 1);
              updated = updateAchievementProgress(updated, 'kills', updated.totalKills, true);
              return updated;
            });

            // Progress kill-based Per-Wave Commission (sector_kills or elite_execution)
            const curBounty = activeBountyRef.current;
            if (
              curBounty &&
              !curBounty.completed &&
              (curBounty.def.objective === 'sector_kills' || curBounty.def.objective === 'elite_execution')
            ) {
              const dist = Math.hypot(info.x - curBounty.def.targetX, info.z - curBounty.def.targetZ);
              const gain =
                curBounty.def.objective === 'elite_execution' && (info.isBoss || info.isElite)
                  ? 3
                  : dist <= 48
                  ? 2
                  : 1;
              const nextProg = Math.min(curBounty.def.targetCount, curBounty.progress + gain);
              if (nextProg >= curBounty.def.targetCount) {
                grantCommissionRef.current({ ...curBounty, progress: nextProg, completed: true, claimed: false });
              } else {
                setActiveBounty({
                  ...curBounty,
                  progress: nextProg,
                });
              }
            }

            // Progress active World Event if near beacon
            const curEvt = activeEventRef.current;
            if (curEvt && !curEvt.completed) {
              const dist = Math.hypot(info.x - curEvt.def.x, info.z - curEvt.def.z);
              if (dist <= 52) {
                const nextProg = curEvt.progress + 1;
                const done = nextProg >= curEvt.def.targetKills;
                if (done) {
                  setRpg((prev) => {
                    let next: RpgState = {
                      ...prev,
                      bankedExp: prev.bankedExp + curEvt.def.rewardExp,
                      apoShards: prev.apoShards + curEvt.def.rewardApoShards,
                      materials: {
                        ...prev.materials,
                        awakeningShard: prev.materials.awakeningShard + curEvt.def.rewardAwakeningShards,
                      },
                    };
                    next = addMasteryXp(next, 55);
                    return next;
                  });
                }
                setActiveWorldEvent({
                  ...curEvt,
                  progress: nextProg,
                  completed: done,
                });
              }
            }
          },
        },
        { safeMode: engineConfig.safeMode }
      );
      engine.setSavedWave(currentWaveRef.current);
      engineRef.current = engine;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!engineConfig.safeMode && !/blocked/i.test(msg)) {
        setEngineConfig((prev) => ({ attempt: prev.attempt + 1, safeMode: true }));
      } else {
        setFatalError(msg);
      }
    }

    return () => {
      cancelled = true;
      if (expFlushTimer !== null) {
        clearTimeout(expFlushTimer);
        flushPendingExp();
      }
      toastTimers.forEach((tid) => clearTimeout(tid));
      toastTimers.clear();
      engine?.dispose();
      engineRef.current = null;
    };
  }, [engineConfig.attempt, engineConfig.safeMode]);

  const activeLoadout = useMemo<Loadout>(() => ({ servantClass, element }), [servantClass, element]);
  const stats = useMemo(
    () => computeStats(rpg, activeLoadout, hud.activeZone),
    [rpg, activeLoadout, hud.activeZone]
  );

  // Keep engine synced with loadout, stats, Fountain bonuses, Runes, saved EXP/Shards, and Bounties
  useEffect(() => {
    engineRef.current?.setLoadout(activeLoadout);
    engineRef.current?.setStats(stats);
  }, [activeLoadout, stats]);

  useEffect(() => {
    engineRef.current?.setFountainRanks(rpg.fountainRanks, false, rpg.fountainStatueLevel);
    engineRef.current?.setEquippedRunes(rpg.equippedRunes, rpg.runeRanks);
    engineRef.current?.setTalentLevels(rpg.talentLevels);
    engineRef.current?.setEquippedStones(rpg.equippedStones);
    engineRef.current?.setActiveRunBuffs(rpg.activeRunBuffs ?? []);
    engineRef.current?.setSavedResources(rpg.bankedExp, rpg.apoShards, rpg.radiantShards);
  }, [
    rpg.fountainRanks,
    rpg.fountainStatueLevel,
    rpg.equippedRunes,
    rpg.runeRanks,
    rpg.talentLevels,
    rpg.equippedStones,
    rpg.activeRunBuffs,
    rpg.bankedExp,
    rpg.apoShards,
    rpg.radiantShards,
  ]);

  useEffect(() => {
    engineRef.current?.setBountyAndEvent(activeBounty, activeWorldEvent);
  }, [activeBounty, activeWorldEvent]);

  useEffect(() => {
    engineRef.current?.setSavedWave(currentWave);
  }, [currentWave]);

  useEffect(() => {
    engineRef.current?.setAccessibility(accessibility);
  }, [accessibility]);

  useEffect(() => {
    engineRef.current?.setTitleViewMode(titleViewMode);
  }, [titleViewMode]);

  useEffect(() => {
    engineRef.current?.setCharacterFocus(Boolean(menu), menu);
  }, [menu]);

  useEffect(() => {
    engineRef.current?.setFountainFocus(Boolean(fountainOpen && hud.activeZone === 'park_lobby' && phase === 'playing'));
  }, [fountainOpen, hud.activeZone, phase]);

  const handleSelectClass = (id: ServantClass) => {
    setServantClass(id);
    if (titleViewMode !== 'hero') {
      setTitleViewMode('hero');
      engineRef.current?.setTitleViewMode('hero');
    }
    engineRef.current?.previewLoadout({ servantClass: id, element }, true);
  };

  const handleSelectElement = (id: ElementType) => {
    setElement(id);
    engineRef.current?.previewLoadout({ servantClass, element: id }, true);
  };

  const startWithLoadout = () => {
    engineRef.current?.setStats(stats);
    engineRef.current?.setFountainRanks(rpg.fountainRanks, false, rpg.fountainStatueLevel);
    engineRef.current?.setEquippedRunes(rpg.equippedRunes, rpg.runeRanks);
    engineRef.current?.setTalentLevels(rpg.talentLevels);
    engineRef.current?.setEquippedStones(rpg.equippedStones);
    engineRef.current?.setActiveRunBuffs(rpg.activeRunBuffs ?? []);
    engineRef.current?.setSavedResources(rpg.bankedExp, rpg.apoShards, rpg.radiantShards);
    engineRef.current?.setSavedWave(currentWave);
    engineRef.current?.setAccessibility(accessibility);
    engineRef.current?.startGame({ servantClass, element });
  };

  const openMenu = (tab: MenuTab) => {
    if (phase === 'title' || phase === 'gameover' || phase === 'victory') return;
    setFountainOpen(false);
    setBountyOpen(false);
    if (phase === 'playing') {
      engineRef.current?.pauseGame();
      pausedByMenu.current = true;
    }
    setMenu(tab);
  };

  const closeMenu = () => {
    setMenu(null);
    if (pausedByMenu.current) {
      pausedByMenu.current = false;
      engineRef.current?.resumeGame();
    }
  };

  const openFountain = () => {
    if (hud.activeZone !== 'park_lobby' || phase !== 'playing') return;
    setMenu(null);
    setBountyOpen(false);
    setFountainOpen(true);
  };

  const completeAndClaimCommission = useCallback((targetBounty: ActiveBountyState) => {
    if (targetBounty.claimed) return;
    const def = targetBounty.def;
    const nextStreak = commissionStreakRef.current + 1;
    const streakBonusApo =
      nextStreak >= 2 ? Math.min(2, Math.max(1, Math.round((nextStreak - 1) * 0.6))) : 0;
    const streakMxpMult = nextStreak >= 2 ? 1 + Math.min(0.75, (nextStreak - 1) * 0.25) : 1;
    setCommissionStreak(nextStreak);

    setRpg((prev) => {
      let next: RpgState = {
        ...prev,
        apoShards: prev.apoShards + def.rewardApoShards + streakBonusApo,
        radiantShards: prev.radiantShards + def.rewardRadiantShards,
        bountiesCompleted: prev.bountiesCompleted + 1,
        materials: {
          ...prev.materials,
          reforgeCore: prev.materials.reforgeCore + def.rewardReforgeCores,
          awakeningShard: prev.materials.awakeningShard + def.rewardAwakeningShards,
        },
        updatedAtMs: Date.now(),
      };
      next = addMasteryXp(next, Math.round(def.rewardMasteryXp * streakMxpMult));
      next = recordQuestProgress(next, 'bounties', 1);
      next = updateAchievementProgress(next, 'bounties', next.bountiesCompleted, true);
      if (def.hasMysteryCache) {
        next = rollMysteryCache(next, 'Apex Wave Cache').next;
      }
      return next;
    });

    setActiveBounty({
      ...targetBounty,
      progress: def.targetCount,
      completed: true,
      claimed: true,
    });
  }, []);

  grantCommissionRef.current = completeAndClaimCommission;

  const handleClaimBounty = () => {
    if (!activeBounty || !activeBounty.completed || activeBounty.claimed) return;
    completeAndClaimCommission(activeBounty);
  };

  const handleSelectBounty = (def: DistrictBountyDef) => {
    if (activeBounty?.completed && activeBounty.def.waveNumber === def.waveNumber) return;
    setActiveBounty({
      def,
      progress: def.endowedStart,
      completed: false,
      claimed: false,
    });
  };

  const handleRerollCommissions = () => {
    if (commissionRerollsUsed >= 1 || activeBounty?.completed) return;
    const nextReroll = commissionRerollsUsed + 1;
    const offers = generateWaveCommissions(hud.wave, nextReroll);
    setCommissionRerollsUsed(nextReroll);
    setWaveCommissions(offers);
    setActiveBounty({
      def: offers[0],
      progress: offers[0].endowedStart,
      completed: false,
      claimed: false,
    });
  };

  const handleResetSave = () => {
    const fresh = resetSavedProfile();
    void offlineSaveManager.resetAllData();
    setRpg(fresh.rpg);
    setUnlockedServants([...ALL_SERVANT_CLASSES]);
    setServantClass('saber');
    setElement('pyro');
    setBestScore(fresh.bestScore);
    setBestWave(fresh.bestWave);
    setCurrentWave(fresh.currentWave ?? 1);
    setDefeatedBosses({});
    setQualityTier('high');
    setAccessibility({
      shakeStrength: fresh.shakeStrength,
      reducedMotion: fresh.reducedMotion,
      bloomStrength: fresh.bloomStrength,
      bloomRadius: fresh.bloomRadius,
      safeZoneThirdPerson: fresh.safeZoneThirdPerson ?? true,
    });
    engineRef.current?.setSavedWave(fresh.currentWave ?? 1);
    engineRef.current?.setQualityTier('high');
    engineRef.current?.setSfxVolume(1);
    engineRef.current?.setMusicVolume(1);
  };

  const handleOfflineStateRestored = useCallback((summary: RestoredSummary) => {
    const restored = summary.state;
    const resolvedWave = Math.max(1, restored.currentWave ?? restored.rpg.currentWave ?? 1);
    setRpg({ ...restored.rpg, currentWave: resolvedWave });
    setUnlockedServants(restored.unlockedServants);
    setServantClass(restored.selectedServantClass);
    setElement(restored.selectedElement);
    setBestScore(restored.bestScore);
    setBestWave(restored.bestWave);
    setCurrentWave(resolvedWave);
    setDefeatedBosses(restored.defeatedBosses);
    setQualityTier(restored.graphicsSettings.qualityTier);
    setAccessibility({
      shakeStrength: restored.graphicsSettings.shakeStrength,
      reducedMotion: restored.graphicsSettings.reducedMotion,
      bloomStrength: restored.graphicsSettings.bloomStrength,
      bloomRadius: restored.graphicsSettings.bloomRadius,
      safeZoneThirdPerson: restored.graphicsSettings.safeZoneThirdPerson ?? true,
    });

    // Sync Three.js engine immediately without requiring a full page reload
    engineRef.current?.setSavedWave(resolvedWave);
    engineRef.current?.setQualityTier(restored.graphicsSettings.qualityTier);
    engineRef.current?.setSfxVolume(
      restored.audioSettings.isMuted ? 0 : restored.audioSettings.sfxVolume
    );
    engineRef.current?.setMusicVolume(
      restored.audioSettings.isMusicMuted ? 0 : restored.audioSettings.musicVolume
    );
    engineRef.current?.setEquippedRunes(restored.rpg.equippedRunes, restored.rpg.runeRanks);
    engineRef.current?.setTalentLevels(restored.rpg.talentLevels);
    engineRef.current?.setEquippedStones(restored.rpg.equippedStones);
    engineRef.current?.setActiveRunBuffs(restored.rpg.activeRunBuffs ?? []);
    engineRef.current?.setSavedResources(
      restored.rpg.bankedExp,
      restored.rpg.apoShards,
      restored.rpg.radiantShards
    );
    engineRef.current?.previewLoadout(
      { servantClass: restored.selectedServantClass, element: restored.selectedElement },
      true
    );

    const toastId = allocToastId();
    const restoredToast: LootToastItem = {
      id: toastId,
      name: `Save Restored · Lv.${summary.restoredLevel} (${summary.servantCount} Servants)`,
      subtitle: `Wave ${summary.bestWave} · Offline backup loaded`,
      rarity: 5,
    };
    setLootToasts((cur) => [...cur.slice(-3), restoredToast]);
    window.setTimeout(() => {
      setLootToasts((cur) => cur.filter((x) => x.id !== toastId));
    }, 4500);
  }, []);

  const handleJoystickMove = useCallback((nx: number, ny: number) => {
    engineRef.current?.setJoystick(nx, ny);
  }, []);
  const handleAttackHeldChange = useCallback((held: boolean) => {
    engineRef.current?.setAttackHeld(held);
  }, []);
  const handleDash = useCallback(() => {
    engineRef.current?.triggerDash();
  }, []);
  const handleSkill = useCallback(() => {
    engineRef.current?.triggerSkill();
  }, []);
  const handleBurst = useCallback(() => {
    engineRef.current?.triggerBurst();
  }, []);
  const handleToggleLock = useCallback(() => {
    engineRef.current?.toggleLockOn();
  }, []);
  const handleInteract = useCallback(() => {
    engineRef.current?.triggerInteract();
  }, []);

  const openRef = useRef(openMenu);
  openRef.current = openMenu;
  const closeRef = useRef(closeMenu);
  closeRef.current = closeMenu;
  const menuRef = useRef(menu);
  menuRef.current = menu;
  const fountainOpenRef = useRef(fountainOpen);
  fountainOpenRef.current = fountainOpen;
  const bountyOpenRef = useRef(bountyOpen);
  bountyOpenRef.current = bountyOpen;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Escape') {
        if (fountainOpenRef.current) {
          e.preventDefault();
          setFountainOpen(false);
          return;
        }
        if (bountyOpenRef.current) {
          e.preventDefault();
          setBountyOpen(false);
          return;
        }
        if (menuRef.current) {
          e.preventDefault();
          e.stopImmediatePropagation();
          closeRef.current();
          return;
        }
      }
      if (e.code === 'KeyC' || e.code === 'KeyB') {
        const tab: MenuTab = e.code === 'KeyC' ? 'character' : 'items';
        if (menuRef.current === tab) closeRef.current();
        else openRef.current(tab);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const cls = CLASSES[servantClass];
  const primaryEquippedElement: ElementType | null =
    TALENT_SLOTS.map((s) => rpg.equippedStones?.[s] ?? null).find((e) => e !== null) ?? null;
  const el = primaryEquippedElement ? ELEMENTS[primaryEquippedElement] : PLAIN_ELEMENT_VISUAL;
  const accent = el.color;
  const inLobby = hud.activeZone === 'park_lobby';

  const hpPercent = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const hpColor = hpPercent > 55 ? 'bg-emerald-500' : hpPercent > 28 ? 'bg-amber-400' : 'bg-red-500';
  const anyModalOpen = Boolean(menu || fountainOpen || bountyOpen);

  const interactLabel =
    inLobby && hud.nearExitPortal
      ? 'Enter Combat Zone'
      : inLobby && hud.nearFountain
      ? 'Sacred Fountain'
      : !inLobby && hud.nearReturnPortal
      ? 'Return to Park'
      : null;

  const userDisplayName = authUser
    ? (authUser.displayName?.replace(/@.*/, '') || 'Kidapawan Vanguard')
    : null;

  const dailyDoneCount = rpg.dailyQuests.filter((q) => q.progress >= q.target).length;
  const readyDailyChests =
    (dailyDoneCount >= 2 && !isDailyChestClaimed(rpg, 2) ? 1 : 0) +
    (dailyDoneCount >= 4 && !isDailyChestClaimed(rpg, 4) ? 1 : 0);
  const readyMilestoneCount = getActiveMilestoneTrackViews(rpg).filter((m) => m.ready).length;
  const claimableOpCount =
    rpg.dailyQuests.filter((q) => !q.claimed && q.progress >= q.target).length +
    readyDailyChests +
    readyMilestoneCount +
    (activeBounty?.completed && !activeBounty.claimed ? 1 : 0);

  const sigilPips = SIGIL_MAX_COUNT;
  const overdrivePct = Math.max(0, Math.min(100, (hud.overdriveActiveSec / OVERDRIVE_DURATION_SEC) * 100));

  return (
    <div className="relative h-[100dvh] w-[100vw] overflow-hidden bg-stone-950 touch-none select-none">
      {/* Isolated WebGL Canvas Container */}
      <div ref={mountRef} className="fixed inset-0 z-0 h-full w-full touch-none" />

      {/* Adrenaline & Damage Edge Vignettes (Pure radial shadow, zero backdrop-filter) */}
      {phase === 'playing' && !inLobby && (
        <>
          {(hud.overdriveActiveSec > 0 || hud.counterReadySec > 0 || hud.combo >= 10) && (
            <div
              className="pointer-events-none fixed inset-0 z-5 transition-opacity duration-200"
              style={{
                boxShadow:
                  hud.counterReadySec > 0
                    ? 'inset 0 0 95px rgba(56, 189, 248, 0.36)'
                    : hud.overdriveActiveSec > 0
                    ? 'inset 0 0 95px rgba(251, 191, 36, 0.32)'
                    : 'inset 0 0 75px rgba(249, 115, 22, 0.22)',
              }}
            />
          )}
          {damageFlashKey > 0 && (
            <div
              key={damageFlashKey}
              className="animate-damage-flash pointer-events-none fixed inset-0 z-5"
              style={{ boxShadow: 'inset 0 0 110px rgba(239, 68, 68, 0.62)' }}
            />
          )}
        </>
      )}

      {/* Twilight Teleport Transition Veil */}
      {hud.zoneTransitionAlpha > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0 z-45 flex items-center justify-center bg-[#060918]"
          style={{ opacity: hud.zoneTransitionAlpha }}
        >
          <div className="font-display text-sm font-bold tracking-[0.28em] text-sky-200 uppercase">
            {inLobby ? 'Entering Combat Zone' : 'Returning to Kidapawan Park'}
          </div>
        </div>
      )}

      {/* Fatal WebGL Error Box */}
      {fatalError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#241d15]/75 modal-safe-inset">
          <div className="w-[clamp(340px,60vw,480px)] max-w-[92vw] max-h-[88dvh] overflow-y-auto rounded-[calc(14*var(--ui-u))] border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/95 via-[#e9dfcc]/95 to-[#dfd3bc]/94 p-4 text-[#3a3126] shadow-2xl">
            <h2 className="font-display text-[max(15px,calc(18*var(--ui-u)))] font-bold text-rose-700">WebGL / Engine Error</h2>
            <p className="mt-2 font-mono-num text-[max(11px,calc(12*var(--ui-u)))] leading-relaxed whitespace-pre-wrap text-[#4a3e30]">{fatalError}</p>
            <div className="mt-[calc(16*var(--ui-u))] flex flex-wrap items-center gap-[calc(10*var(--ui-u))]">
              <button
                type="button"
                onClick={() => {
                  setFatalError(null);
                  setEngineConfig((prev) => ({ attempt: prev.attempt + 1, safeMode: true }));
                }}
                className="inline-flex min-h-[var(--ui-hit-min)] items-center justify-center rounded-[calc(10*var(--ui-u))] border border-[#b49d76] bg-[#faf6ee] px-[calc(16*var(--ui-u))] text-[max(12px,calc(13.5*var(--ui-u)))] font-semibold text-[#3a3126] transition-transform hover:bg-white active:scale-95"
              >
                Retry (Low-Power Mode)
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex min-h-[var(--ui-hit-min)] items-center justify-center rounded-[calc(10*var(--ui-u))] border border-[#0e7490] bg-[#0891b2] px-[calc(16*var(--ui-u))] text-[max(12px,calc(13.5*var(--ui-u)))] font-semibold text-white transition-transform hover:bg-[#0e7490] active:scale-95"
              >
                Reload Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Damage & Kill Indicators (Isolated sub-component) */}
      <FloatingDamageLayer />

      {/* Rare / Event Loot Toast Stack (locked to uniform --ui-u ratio) */}
      {lootToasts.length > 0 && (
        <div
          className="pointer-events-none fixed z-30 flex w-[min(calc(270*var(--ui-u)),40vw)] flex-col items-end gap-[calc(8*var(--ui-u))]"
          style={{
            top:
              phase === 'playing' && !inLobby && hud.combo > 0 && !anyModalOpen
                ? 'calc(max(calc(12 * var(--ui-u)), env(safe-area-inset-top, 0px)) + max(var(--ui-hit-min), calc(44 * var(--ui-u))) + calc(62 * var(--ui-u)))'
                : 'calc(max(calc(12 * var(--ui-u)), env(safe-area-inset-top, 0px)) + max(var(--ui-hit-min), calc(44 * var(--ui-u))) + calc(10 * var(--ui-u)))',
            right: 'max(calc(14 * var(--ui-u)), env(safe-area-inset-right, 0px))',
          }}
        >
          {lootToasts.map((t) => (
            <div
              key={t.id}
              className={`flex w-full items-center gap-[calc(10*var(--ui-u))] rounded-[calc(12*var(--ui-u))] border px-[calc(12*var(--ui-u))] py-[calc(8*var(--ui-u))] shadow-xl ${
                t.rarity >= 5
                  ? 'border-amber-400/90 bg-stone-950/50 text-amber-200 shadow-[0_0_20px_rgba(251,191,36,0.3)]'
                  : 'border-purple-400/80 bg-stone-950/50 text-purple-200 shadow-[0_0_16px_rgba(192,132,252,0.25)]'
              }`}
            >
              <ItemArtwork
                kind={t.name.toLowerCase().includes('shard') ? 'shard' : t.name.toLowerCase().includes('ore') || t.name.toLowerCase().includes('core') || t.name.toLowerCase().includes('dust') ? 'material' : 'artifact'}
                rarity={t.rarity}
                alt={t.name}
                sizeClass="aspect-square h-[max(24px,calc(34*var(--ui-u)))] w-[max(24px,calc(34*var(--ui-u)))]"
              />
              <div className="min-w-0 flex-1">
                <div className="font-display truncate text-[max(10px,calc(12*var(--ui-u)))] font-extrabold">
                  {'★'.repeat(t.rarity)} {t.name}
                </div>
                <div className="truncate text-[max(9px,calc(10.5*var(--ui-u)))] text-stone-400">{t.subtitle}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Cinematic Wave Start Banner */}
      {waveBanner && phase === 'playing' && !anyModalOpen && (
        <div
          className="pointer-events-none fixed left-1/2 z-25 w-[min(calc(410*var(--ui-u)),88vw)] -translate-x-1/2"
          style={{
            top: 'calc(max(calc(12 * var(--ui-u)), env(safe-area-inset-top, 0px)) + max(var(--ui-hit-min), calc(44 * var(--ui-u))) + calc(8 * var(--ui-u)))',
          }}
        >
          <div
            className="animate-banner-slam rounded-[calc(14*var(--ui-u))] border bg-stone-950/50 px-[calc(20*var(--ui-u))] py-[calc(10*var(--ui-u))] text-center shadow-2xl"
            style={{
              borderColor: `${accent}99`,
              boxShadow: `0 0 28px ${accent}44`,
            }}
          >
            <div
              className="font-display truncate text-[max(12px,calc(17*var(--ui-u)))] font-extrabold tracking-[0.18em] uppercase"
              style={{ color: accent }}
            >
              WAVE {waveBanner.wave} · {hud.waveName}
            </div>
            <div className="mt-0.5 truncate text-[max(10px,calc(12*var(--ui-u)))] font-semibold tracking-wide text-stone-200">
              {waveBanner.subtitle}
            </div>
          </div>
        </div>
      )}

      {/* Dopamine Killstreak & Overdrive Callout */}
      {streakCallout && !waveBanner && phase === 'playing' && !inLobby && !anyModalOpen && (
        <div
          key={streakCallout.id}
          className="pointer-events-none fixed left-1/2 z-25 max-w-[min(calc(380*var(--ui-u)),88vw)] -translate-x-1/2"
          style={{
            top: 'calc(max(calc(12 * var(--ui-u)), env(safe-area-inset-top, 0px)) + max(var(--ui-hit-min), calc(44 * var(--ui-u))) + calc(8 * var(--ui-u)))',
          }}
        >
          <div
            className="animate-banner-slam rounded-[calc(12*var(--ui-u))] border bg-stone-950/50 px-[calc(18*var(--ui-u))] py-[calc(8*var(--ui-u))] text-center shadow-2xl"
            style={{
              borderColor: `${streakCallout.color}aa`,
              boxShadow: `0 0 24px ${streakCallout.color}44`,
            }}
          >
            <div
              className="font-display truncate text-[max(12px,calc(16*var(--ui-u)))] font-black tracking-[0.18em] uppercase"
              style={{ color: streakCallout.color }}
            >
              {streakCallout.title}
            </div>
          </div>
        </div>
      )}

      {/* Wave Completed Notification + Extraction / Next Wave Choice */}
      {phase === 'playing' && !inLobby && hud.waveCleared && !anyModalOpen && (
        <div
          className="pointer-events-auto fixed left-1/2 z-30 w-[clamp(320px,54vw,420px)] max-w-[92vw] max-h-[82dvh] overflow-y-auto -translate-x-1/2 rounded-[calc(16*var(--ui-u))] border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/95 via-[#e9dfcc]/95 to-[#dfd3bc]/94 p-4 text-center text-[#3a3126] shadow-2xl"
          style={{ top: 'calc(max(calc(12 * var(--ui-u)), env(safe-area-inset-top, 0px)) + max(var(--ui-hit-min), calc(44 * var(--ui-u))) + calc(8 * var(--ui-u)))' }}
        >
          <div className="text-[max(10.5px,calc(12*var(--ui-u)))] font-bold tracking-[0.2em] text-[#0369a1] uppercase">
            Wave {hud.wave} Cleared
          </div>
          {waveClearNotice && (
            <div className="mt-[calc(10*var(--ui-u))] flex flex-wrap items-center justify-center gap-[calc(8*var(--ui-u))] font-mono-num text-[max(10.5px,calc(12*var(--ui-u)))] font-bold">
              <span className="inline-flex items-center gap-1.5 rounded-[calc(6*var(--ui-u))] border border-[#0891b2]/40 bg-[#e0f2fe] px-[calc(8*var(--ui-u))] py-[calc(4*var(--ui-u))] text-[#0c4a6e]">
                <ItemArtwork kind="shard" itemId="apo" alt="Apo Shard" sizeClass="aspect-square h-[max(16px,calc(20*var(--ui-u)))] w-[max(16px,calc(20*var(--ui-u)))]" accentColor="#0891b2" />
                <span>+{waveClearNotice.apoShards} Apo Shards</span>
              </span>
              {waveClearNotice.radiantShards > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-[calc(6*var(--ui-u))] border border-amber-600/40 bg-amber-50 px-[calc(8*var(--ui-u))] py-[calc(4*var(--ui-u))] text-amber-800">
                  <ItemArtwork kind="shard" itemId="radiant" alt="Radiant Shard" sizeClass="aspect-square h-[max(16px,calc(20*var(--ui-u)))] w-[max(16px,calc(20*var(--ui-u)))]" accentColor="#d97706" />
                  <span>+{waveClearNotice.radiantShards} Radiant</span>
                </span>
              )}
              <span className="rounded-[calc(6*var(--ui-u))] border border-[#cbbba0] bg-[#faf6ee] px-[calc(8*var(--ui-u))] py-[calc(4*var(--ui-u))] text-[#352c21]">
                +{waveClearNotice.bonusExp} EXP
              </span>
            </div>
          )}
          <div className="mt-[calc(14*var(--ui-u))] grid grid-cols-2 gap-[calc(10*var(--ui-u))]">
            <button
              type="button"
              onClick={() => engineRef.current?.returnToParkLobby()}
              className="flex min-h-[var(--ui-hit-min)] items-center justify-center gap-1.5 rounded-[calc(12*var(--ui-u))] border border-[#b49d76] bg-[#faf6ee] px-[calc(12*var(--ui-u))] font-display text-[max(11px,calc(12.5*var(--ui-u)))] font-extrabold text-[#3a3126] hover:bg-white active:scale-95"
            >
              <SanctuaryPortalIcon className="h-[max(14px,calc(15*var(--ui-u)))] w-[max(14px,calc(15*var(--ui-u)))] shrink-0 text-[#0891b2]" />
              <span className="truncate">Return to Park</span>
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.advanceNextWave()}
              className="flex min-h-[var(--ui-hit-min)] items-center justify-center gap-1.5 rounded-[calc(12*var(--ui-u))] border border-[#0e7490] bg-[#0891b2] px-[calc(12*var(--ui-u))] font-display text-[max(11px,calc(12.5*var(--ui-u)))] font-extrabold text-white hover:bg-[#0e7490] active:scale-95"
            >
              <CombatSwordsIcon className="h-[max(14px,calc(15*var(--ui-u)))] w-[max(14px,calc(15*var(--ui-u)))] shrink-0" />
              <span className="truncate">Wave {hud.wave + 1}</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Playing HUD (Viewport-percentage bands for zero overlap across mobile landscape & desktop) */}
      {phase !== 'title' && (
        <div
          className={`pointer-events-none fixed inset-0 z-10 flex flex-col justify-between hud-safe-inset transition-opacity duration-150 ${
            fountainOpen || Boolean(menu) ? 'opacity-0' : anyModalOpen ? 'opacity-15' : 'opacity-100'
          }`}
        >
          <div className="flex items-start justify-between gap-[calc(10*var(--ui-u))]">
            {/* Top-Left Compact Status Cluster (locked ratio with readable floor) */}
            <div className="pointer-events-auto w-[clamp(172px,calc(226*var(--ui-u)),38vw)] rounded-[calc(12*var(--ui-u))] border border-stone-700/75 bg-stone-950/50 px-[calc(12*var(--ui-u))] py-[calc(8*var(--ui-u))] text-stone-100 shadow-lg">
               {/* Row 1: Class, Wave, Remaining Count */}
              <div className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => setWaveSelectOpen(true)}
                  className="flex min-w-0 items-center gap-[calc(6*var(--ui-u))] rounded px-1 -mx-1 py-0.5 hover:bg-stone-800/80 transition-colors text-left group cursor-pointer pointer-events-auto"
                  title="Click to view completed waves & replay any wave"
                >
                  <span style={{ color: el.color }}>
                    <ClassEmblem servantClass={activeLoadout.servantClass} className="h-[max(13px,calc(15*var(--ui-u)))] w-[max(13px,calc(15*var(--ui-u)))] shrink-0" />
                  </span>
                  <span className="font-display truncate text-[max(11px,calc(13*var(--ui-u)))] font-bold tracking-tight text-amber-400 group-hover:underline">
                    {inLobby ? `Park · W${hud.wave}` : `Wave ${hud.wave}`}
                  </span>
                  {!inLobby && (
                    <span className="font-mono-num shrink-0 text-[max(10px,calc(11*var(--ui-u)))] text-stone-300">
                      {hud.waveCleared ? '· Clear' : `· ${hud.waveRemaining} left`}
                    </span>
                  )}
                </button>
              </div>

              {/* Secondary Metrics */}
              <div className="mt-[calc(5*var(--ui-u))] space-y-0.5 border-t border-stone-800/80 pt-[calc(5*var(--ui-u))] text-[max(10px,calc(11*var(--ui-u)))]">
                <div className="flex items-center justify-between gap-1 text-stone-400">
                  <span className="truncate font-semibold text-emerald-300">
                    MR {rpg.masteryRank} · {(FOUNTAIN_TIER_LABELS[hud.fountainVisualTier] ?? FOUNTAIN_TIER_LABELS[0]).split('·')[1]?.trim() ?? 'Font'}
                  </span>
                  <span className="font-mono-num shrink-0 text-amber-200">{hud.score.toLocaleString()}</span>
                </div>
                {!inLobby && (
                  <div className="flex items-center justify-between gap-1 font-mono-num text-stone-300">
                    <span className="shrink-0">Kills {hud.kills}</span>
                    {hud.lockedTargetName && (
                      <span className="inline-flex min-w-0 items-center gap-1 truncate text-cyan-200 capitalize">
                        <LockOnReticleIcon className="h-[max(10px,calc(11*var(--ui-u)))] w-[max(10px,calc(11*var(--ui-u)))] shrink-0" />
                        <span className="truncate">{hud.lockedTargetName}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Top-Center Zone Pill + Active Run Buffs */}
            <div className="flex min-w-0 max-w-[min(calc(360*var(--ui-u)),36vw)] flex-col items-center gap-[calc(6*var(--ui-u))]">
              <div
                className={`hidden items-center gap-[calc(6*var(--ui-u))] rounded-[calc(10*var(--ui-u))] border px-[calc(14*var(--ui-u))] py-[calc(6*var(--ui-u))] text-[max(10.5px,calc(11.5*var(--ui-u)))] font-bold tracking-wide shadow-md lg:flex ${
                  inLobby
                    ? 'border-emerald-400/60 bg-stone-950/50 text-emerald-200'
                    : 'border-red-400/55 bg-red-950/90 text-red-100'
                }`}
              >
                {inLobby ? (
                  <>
                    <SafeZoneCrestIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))] text-emerald-400" />
                    <span>{hud.zoneLabel}</span>
                  </>
                ) : (
                  <>
                    <DangerSkullIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))] text-red-400" />
                    <span>{hud.zoneLabel}</span>
                  </>
                )}
              </div>

              {hud.activeZone === 'combat_zone' && hud.activeRunBuffs.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-[calc(6*var(--ui-u))]">
                  {hud.activeRunBuffs.map((buff) => {
                    const def = FOUNTAIN_RUN_BUFF_MAP[buff.id];
                    if (!def) return null;
                    return (
                      <div
                        key={buff.id}
                        className="inline-flex items-center gap-1 rounded-[calc(6*var(--ui-u))] border border-violet-400/45 bg-stone-950/85 px-[calc(8*var(--ui-u))] py-[calc(3*var(--ui-u))] text-[max(10px,calc(10.5*var(--ui-u)))] font-semibold text-violet-100 shadow-sm"
                        title={`${def.name}: ${def.effectSummary}`}
                      >
                        <span className="truncate max-w-[calc(130*var(--ui-u))]">{def.name.replace(/ (Draught|Tonic|Ward)$/, '')}</span>
                        <span className="font-mono-num text-cyan-300">{buff.wavesRemaining}w</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Top-Right Consolidated 3-Target Utility Bar + Live Style Meter */}
            <div className="flex shrink-0 flex-col items-end gap-[calc(8*var(--ui-u))]">
              <div className="pointer-events-auto flex items-center justify-end gap-[calc(8*var(--ui-u))]">
                {/* 1. Gear / Inventory */}
                <button
                  type="button"
                  onClick={() => openMenu('character')}
                  aria-label="Gear & Inventory"
                  className="relative flex min-h-[var(--ui-hit-min)] min-w-[var(--ui-hit-min)] items-center justify-center gap-[calc(6*var(--ui-u))] rounded-[calc(12*var(--ui-u))] border border-stone-700/85 bg-stone-950/50 px-[calc(12*var(--ui-u))] text-[max(11px,calc(12.5*var(--ui-u)))] font-bold text-stone-200 shadow-md hover:border-amber-400/60 hover:bg-stone-800 active:scale-95 whitespace-nowrap"
                >
                  <GearPackIcon className="h-[max(16px,calc(17*var(--ui-u)))] w-[max(16px,calc(17*var(--ui-u)))] text-sky-300" />
                  <span className="hidden md:inline">Gear</span>
                </button>

                {/* 2. Bounties & Daily Quests */}
                <button
                  type="button"
                  onClick={() => {
                    setMenu(null);
                    setFountainOpen(false);
                    setBountyOpen(true);
                  }}
                  aria-label="Bounties & Quests"
                  className="relative flex min-h-[var(--ui-hit-min)] min-w-[var(--ui-hit-min)] items-center justify-center gap-[calc(6*var(--ui-u))] rounded-[calc(12*var(--ui-u))] border border-amber-400/45 bg-stone-950/50 px-[calc(12*var(--ui-u))] text-[max(11px,calc(12.5*var(--ui-u)))] font-bold text-amber-200 shadow-md hover:border-amber-400 hover:bg-stone-800 active:scale-95 whitespace-nowrap"
                >
                  <BountyCompassIcon className="h-[max(16px,calc(17*var(--ui-u)))] w-[max(16px,calc(17*var(--ui-u)))] text-amber-300" />
                  <span className="hidden md:inline">Bounties</span>
                  {claimableOpCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-[max(16px,calc(18*var(--ui-u)))] min-w-[max(16px,calc(18*var(--ui-u)))] items-center justify-center rounded-full bg-emerald-400 px-1 font-mono-num text-[max(9px,calc(10*var(--ui-u)))] font-extrabold text-stone-950">
                      {claimableOpCount}
                    </span>
                  )}
                </button>

                {/* 2b. Battlefield Camera Mode Toggle (Isometric default / 3rd-Person optional) */}
                {!inLobby && phase === 'playing' && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleBattlefieldCameraMode()}
                    title="Toggle Battlefield Camera (V): Isometric / 3rd-Person"
                    aria-label={
                      hud.battlefieldCameraMode === 'third_person'
                        ? 'Switch battlefield camera to Isometric'
                        : 'Switch battlefield camera to 3rd-Person'
                    }
                    className="relative flex min-h-[var(--ui-hit-min)] min-w-[var(--ui-hit-min)] items-center justify-center gap-[calc(6*var(--ui-u))] rounded-[calc(12*var(--ui-u))] border border-cyan-500/50 bg-stone-950/55 px-[calc(10*var(--ui-u))] text-[max(11px,calc(12*var(--ui-u)))] font-bold text-cyan-200 shadow-md hover:border-cyan-400 hover:bg-stone-800 active:scale-95 whitespace-nowrap"
                  >
                    {hud.battlefieldCameraMode === 'third_person' ? (
                      <CameraThirdPersonIcon className="h-[max(16px,calc(17*var(--ui-u)))] w-[max(16px,calc(17*var(--ui-u)))] text-cyan-300" />
                    ) : (
                      <CameraIsometricIcon className="h-[max(16px,calc(17*var(--ui-u)))] w-[max(16px,calc(17*var(--ui-u)))] text-cyan-300" />
                    )}
                    <span className="hidden md:inline">
                      {hud.battlefieldCameraMode === 'third_person' ? '3rd' : 'Iso'}
                    </span>
                  </button>
                )}

                {/* 3. Pause / Settings */}
                <button
                  type="button"
                  onClick={() =>
                    phase === 'paused' ? engineRef.current?.resumeGame() : engineRef.current?.pauseGame()
                  }
                  aria-label={phase === 'paused' ? 'Resume Game' : 'Pause & Settings'}
                  className="ui-square-btn relative flex items-center justify-center rounded-[calc(12*var(--ui-u))] border border-stone-700/85 bg-stone-950/50 text-stone-200 shadow-md hover:bg-stone-800 active:scale-95"
                >
                  {phase === 'paused' ? (
                    <ResumePlayIcon className="h-[max(16px,calc(17*var(--ui-u)))] w-[max(16px,calc(17*var(--ui-u)))]" />
                  ) : (
                    <PauseSigilIcon className="h-[max(16px,calc(17*var(--ui-u)))] w-[max(16px,calc(17*var(--ui-u)))]" />
                  )}
                </button>
              </div>

              {/* Compact Live Style / Combo Rank Card in Combat */}
              {phase === 'playing' && !inLobby && hud.combo > 0 && !anyModalOpen && (
                <div
                  key={hud.combo}
                  className="animate-combo-pop w-[max(118px,calc(156*var(--ui-u)))] rounded-[calc(12*var(--ui-u))] border border-amber-400/50 bg-stone-950/50 px-[calc(10*var(--ui-u))] py-[calc(6*var(--ui-u))] text-right shadow-lg"
                >
                  <div className="flex items-baseline justify-between gap-1.5">
                    <span
                      className={`font-display text-[max(15px,calc(19*var(--ui-u)))] font-black leading-none ${
                        hud.comboRank === 'SSS'
                          ? 'text-amber-300'
                          : hud.comboRank === 'SS'
                          ? 'text-pink-400'
                          : hud.comboRank === 'S'
                          ? 'text-orange-400'
                          : hud.comboRank === 'A'
                          ? 'text-sky-300'
                          : 'text-stone-200'
                      }`}
                    >
                      {hud.comboRank}
                    </span>
                    <div className="font-mono-num truncate text-[max(9.5px,calc(11*var(--ui-u)))] font-extrabold text-amber-200">
                      {hud.combo} HIT{hud.combo > 1 ? 'S' : ''} · {hud.comboMult.toFixed(1)}x
                    </div>
                  </div>
                  <div className="mt-1 h-[max(4px,calc(5*var(--ui-u)))] w-full overflow-hidden rounded-full bg-stone-800">
                    <div
                      className="h-full bg-amber-400 transition-transform duration-75 origin-left"
                      style={{ transform: `scaleX(${hud.comboTimerRatio})` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom-Center 7-Sigil Bar / Overdrive Timer + Single-Line Health Bar */}
          <div className="mx-auto flex w-[min(max(168px,calc(276*var(--ui-u))),38vw)] flex-col gap-[max(3px,calc(5*var(--ui-u)))] pb-0.5">
            <div
              className="flex items-center justify-between text-[max(10px,calc(11.5*var(--ui-u)))] font-bold leading-none"
              style={{ textShadow: '0 1px 3px rgba(0, 0, 0, 0.95)' }}
            >
              <span className="truncate text-stone-200">
                {hud.overdriveActiveSec > 0 ? (
                  <span className="font-mono-num text-amber-300">
                    OVERDRIVE · {hud.overdriveActiveSec.toFixed(1)}s
                  </span>
                ) : (
                  <>
                    Sigils{' '}
                    <span className="font-mono-num text-amber-300">
                      {Math.floor(hud.classGauge)}/{SIGIL_MAX_COUNT}
                    </span>
                  </>
                )}
              </span>
              <span className="font-mono-num shrink-0 text-stone-100">
                {Math.ceil(hud.hp)}/{hud.maxHp}
              </span>
            </div>
            {hud.overdriveActiveSec > 0 ? (
              <div
                role="progressbar"
                aria-label="Overdrive Mode Remaining"
                aria-valuenow={Math.round(hud.overdriveActiveSec * 10) / 10}
                aria-valuemin={0}
                aria-valuemax={OVERDRIVE_DURATION_SEC}
                className="h-[max(5px,calc(6*var(--ui-u)))] w-full overflow-hidden rounded-full bg-stone-950/60 shadow-[0_0_8px_rgba(251,191,36,0.45)]"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 transition-[width] duration-100"
                  style={{ width: `${overdrivePct}%` }}
                />
              </div>
            ) : (
              <div
                role="progressbar"
                aria-label="Sigils"
                aria-valuenow={Math.floor(hud.classGauge)}
                aria-valuemin={0}
                aria-valuemax={SIGIL_MAX_COUNT}
                className="flex gap-[max(3px,calc(5*var(--ui-u)))]"
              >
                {Array.from({ length: sigilPips }).map((_, i) => {
                  const lit = hud.classGauge >= i + 1;
                  return (
                    <span
                      key={i}
                      className="h-[max(4px,calc(5*var(--ui-u)))] flex-1 rounded-full transition-colors"
                      style={{
                        backgroundColor: lit ? el.color : 'rgba(28, 25, 23, 0.55)',
                        boxShadow: lit ? `0 0 6px ${el.color}99` : '0 1px 2px rgba(0, 0, 0, 0.7)',
                      }}
                    />
                  );
                })}
              </div>
            )}
            <div
              role="progressbar"
              aria-label="Health"
              aria-valuenow={Math.ceil(hud.hp)}
              aria-valuemin={0}
              aria-valuemax={hud.maxHp}
              className="h-[max(5px,calc(6*var(--ui-u)))] w-full overflow-hidden rounded-full bg-stone-950/55 shadow-[0_1px_4px_rgba(0,0,0,0.85)]"
            >
              <div
                className={`h-full rounded-full transition-all duration-150 ${hpColor}`}
                style={{ width: `${hpPercent}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Spring Water Sanctuary Upgrade Modal (Park Lobby Only) */}
      {fountainOpen && inLobby && (
        <FountainModal
          rpg={rpg}
          stats={stats}
          activeZone={hud.activeZone}
          onRpgChange={(nextRpg, triggerPulse) => {
            setRpg(nextRpg);
            if (triggerPulse) {
              engineRef.current?.setFountainRanks(
                nextRpg.fountainRanks,
                true,
                nextRpg.fountainStatueLevel
              );
            }
          }}
          onClose={() => setFountainOpen(false)}
        />
      )}

      {/* Kidapawan Per-Wave Commissions, Daily Quests & Mastery Milestones Modal */}
      {bountyOpen && (
        <BountyBoardModal
          rpg={rpg}
          activeZone={hud.activeZone}
          currentWave={hud.wave}
          waveCommissions={waveCommissions}
          commissionStreak={commissionStreak}
          rerollsRemaining={Math.max(0, 1 - commissionRerollsUsed)}
          activeBounty={activeBounty}
          onSelectBounty={handleSelectBounty}
          onRerollCommissions={handleRerollCommissions}
          onClaimBounty={handleClaimBounty}
          onRpgChange={setRpg}
          onClose={() => setBountyOpen(false)}
        />
      )}

      {/* Wave Select & Replay Modal */}
      {waveSelectOpen && (
        <WaveSelectModal
          highestWave={Math.max(1, rpg.highestWave, bestWave, currentWave, hud.wave)}
          currentWave={currentWave}
          onSelectWave={(w) => {
            setCurrentWave(w);
            engineRef.current?.setSavedWave(w);
            setWaveSelectOpen(false);
          }}
          onClose={() => setWaveSelectOpen(false)}
        />
      )}

      {/* Character, Forge, Runes & Settings Modal */}
      {menu && (
        <CharacterMenu
          tab={menu}
          onTab={setMenu}
          onClose={closeMenu}
          rpg={rpg}
          onRpg={setRpg}
          loadout={activeLoadout}
          onSelectLoadout={(next) => {
            setServantClass(next.servantClass);
            setElement(next.element);
          }}
          activeZone={hud.activeZone}
          stats={stats}
          energy={hud.energy}
          accessibility={accessibility}
          onAccessibilityChange={setAccessibility}
          bestScore={bestScore}
          bestWave={bestWave}
          onResetSave={handleResetSave}
          offlineSaveState={currentOfflineSaveState}
          onOfflineStateRestored={handleOfflineStateRestored}
          onDragRotate={(dx) => engineRef.current?.rotateCharacterMenu(dx)}
          userDisplayName={userDisplayName}
          cloudSyncStatus={cloudSyncStatus}
          isSigningIn={authSigningIn}
          authError={authError}
          onDismissAuthError={() => setAuthError(null)}
          onSignInGoogle={handleSignInGoogle}
          onSignOut={handleSignOut}
          onOpenFountain={
            hud.activeZone === 'park_lobby'
              ? () => {
                  setMenu(null);
                  setFountainOpen(true);
                }
              : undefined
          }
          lockedItemIds={lockedItemIds}
        />
      )}

      {/* Multiplayer Plaza Social HUD (Safe Zone, strict 15-player single instance) */}
      {phase === 'playing' && hud.activeZone === 'park_lobby' && !menu && !fountainOpen && !bountyOpen && (
        <PlazaOverlay
          isSignedIn={Boolean(authUser)}
          selfUid={mpSelfUid}
          status={mpStatus}
          statusDetail={mpStatusDetail}
          onlineCount={mpOnlineCount}
          maxPlayers={mpMaxPlayers}
          players={mpPlayers}
          chatMessages={mpChat}
          friends={mpFriends}
          friendRequests={mpFriendRequests}
          party={mpParty}
          pendingPartyInvite={pendingPartyInvite}
          pendingPlazaInvite={pendingPlazaInvite}
          selectedPlayerUid={selectedRemoteUid}
          blockedUids={blockedUids}
          mutedUids={mutedUids}
          pvpRating={pvpRating}
          pvpWins={pvpWins}
          pvpLosses={pvpLosses}
          pvpHistory={pvpHistory}
          notice={mpNotice}
          isSigningIn={authSigningIn}
          authError={authError}
          onSignInGoogle={handleSignInGoogle}
          onConnectPlaza={handleConnectPlaza}
          onDisconnectPlaza={() => mpClientRef.current?.disconnect()}
          onSelectPlayer={setSelectedRemoteUid}
          onSendChat={(text) => mpClientRef.current?.sendChat(text)}
          onSendEmote={(emote: EmoteId) => {
            engineRef.current?.triggerLocalEmote(emote);
            mpClientRef.current?.sendEmote(emote);
          }}
          onFriendRequest={(targetUid) => mpClientRef.current?.send({ type: 'friend_request', targetUid })}
          onFriendRespond={(requestId, accept) =>
            mpClientRef.current?.send({ type: 'friend_respond', requestId, accept })
          }
          onFriendRemove={(targetUid) => mpClientRef.current?.send({ type: 'friend_remove', targetUid })}
          onInviteFriendPlaza={(targetUid) =>
            mpClientRef.current?.send({ type: 'friend_invite_plaza', targetUid })
          }
          onPartyCreate={() => mpClientRef.current?.send({ type: 'party_create' })}
          onPartyInvite={(targetUid) => mpClientRef.current?.send({ type: 'party_invite', targetUid })}
          onPartyRespond={(partyId, accept) => {
            setPendingPartyInvite(null);
            mpClientRef.current?.send({ type: 'party_respond', partyId, accept });
          }}
          onPartyLeave={() => mpClientRef.current?.send({ type: 'party_leave' })}
          onPartyKick={(targetUid) => mpClientRef.current?.send({ type: 'party_kick', targetUid })}
          onDismissPlazaInvite={() => setPendingPlazaInvite(null)}
          onChallengePvp={(targetUid) => mpClientRef.current?.send({ type: 'pvp_challenge', targetUid })}
          onToggleBlock={(uid) =>
            setBlockedUids((prev) => {
              const next = new Set(prev);
              if (next.has(uid)) next.delete(uid);
              else next.add(uid);
              return next;
            })
          }
          onToggleMute={(uid) =>
            setMutedUids((prev) => {
              const next = new Set(prev);
              if (next.has(uid)) next.delete(uid);
              else next.add(uid);
              return next;
            })
          }
          onReportPlayer={(targetUid, reason) =>
            mpClientRef.current?.send({ type: 'report_player', targetUid, reason })
          }
        />
      )}

      {/* 1v1 Invitation-Based Betting PvP Modals & Floating Sky Arena HUD */}
      {phase === 'playing' && pvpSession && mpSelfUid && (pvpSession.phase === 'invited' || pvpSession.phase === 'wagering') && (
        <PvPWagerModal
          session={pvpSession}
          selfUid={mpSelfUid}
          rpg={rpg}
          lockedItemIds={lockedItemIds}
          onRespondInvite={(matchId, accept) =>
            mpClientRef.current?.send({ type: 'pvp_invite_respond', matchId, accept })
          }
          onSelectWager={(matchId, itemId) =>
            mpClientRef.current?.send({ type: 'pvp_select_wager', matchId, itemId })
          }
          onConfirmWager={(matchId, confirmed) =>
            mpClientRef.current?.send({ type: 'pvp_confirm_wager', matchId, confirmed })
          }
          onCancel={(matchId) => mpClientRef.current?.send({ type: 'pvp_cancel', matchId })}
        />
      )}

      {phase === 'playing' && hud.activeZone === 'pvp_arena' && pvpSession && mpSelfUid && (
        <PvPArenaHUD session={pvpSession} selfUid={mpSelfUid} />
      )}

      {pvpMatchResult && mpSelfUid && (
        <PvPMatchResultsModal
          result={pvpMatchResult}
          selfUid={mpSelfUid}
          onReturnPlaza={() => {
            setPvpMatchResult(null);
            engineRef.current?.exitPvpArenaToPlaza();
          }}
        />
      )}

      {/* Touch Controls (Bottom-Left Floating Joystick + Bottom-Right Radial Action Arc) */}
      {phase === 'playing' && !anyModalOpen && (
        <TouchControls
          servantClass={activeLoadout.servantClass}
          element={primaryEquippedElement}
          onJoystickMove={handleJoystickMove}
          onAttackHeldChange={handleAttackHeldChange}
          onDash={handleDash}
          onSkill={handleSkill}
          onBurst={handleBurst}
          onFlushBufferedInput={(action) => engineRef.current?.bufferInput(action)}
          onToggleLock={handleToggleLock}
          onInteract={handleInteract}
          dashCooldownRatio={hud.dashCooldownRatio}
          dashCooldownSec={hud.dashCooldownSec}
          skillCooldownRatio={hud.skillCooldownRatio}
          skillCooldownSec={hud.skillCooldownSec}
          energy={hud.energy}
          isExhausted={hud.isExhausted}
          counterReadySec={hud.counterReadySec}
          finisherReady={hud.finisherReady}
          interactLabel={interactLabel}
          attackChainStep={hud.attackChainStep}
          attackChainTotal={hud.attackChainTotal}
          lockedTargetId={hud.lockedTargetId}
          isHardLocked={hud.isHardLocked}
        />
      )}

      {/* Startup Loading Screen */}
      {!fatalError && (
        <LoadingScreen
          snapshot={loadSnapshot}
          safeMode={engineConfig.safeMode}
          reducedMotion={accessibility.reducedMotion}
        />
      )}

      {/* Title Selection Stage */}
      {phase === 'title' && isGameReady && !fatalError && (
        <TitleSelectionStage
          servantClass={servantClass}
          element={element}
          titleViewMode={titleViewMode}
          onTitleViewModeChange={setTitleViewMode}
          isMuted={hud.isMuted}
          onToggleMute={() => engineRef.current?.toggleMute()}
          currentWave={currentWave}
          bestWave={bestWave}
          bestScore={bestScore}
          onSelectClass={handleSelectClass}
          onSelectElement={handleSelectElement}
          onStartRun={startWithLoadout}
          reducedMotion={accessibility.reducedMotion}
          userDisplayName={userDisplayName}
          isSigningIn={authSigningIn}
          authError={authError}
          onDismissAuthError={() => setAuthError(null)}
          onSignInGoogle={handleSignInGoogle}
          onSignOut={handleSignOut}
        />
      )}

      {/* Pause Modal with Uniform Shortest-Side Ratio Sizing */}
      {phase === 'paused' && !anyModalOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#241d15]/75 modal-safe-inset">
          <div className="max-h-[90dvh] w-[clamp(360px,60vw,500px)] max-w-[92vw] overflow-y-auto rounded-[calc(16*var(--ui-u))] bg-gradient-to-b from-[#ede4d2]/95 via-[#e9dfcc]/95 to-[#dfd3bc]/94 p-4 text-center text-[#3a3126] shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-[max(16px,calc(22*var(--ui-u)))] font-bold text-[#352c21]">Game Paused</h2>
              <div className="flex items-center gap-[calc(6*var(--ui-u))]">
                <span
                  className={`rounded-[calc(6*var(--ui-u))] border px-[calc(8*var(--ui-u))] py-[calc(3*var(--ui-u))] font-mono-num text-[max(9.5px,calc(10.5*var(--ui-u)))] font-bold ${
                    hud.fpsFailsafe.level === 0
                      ? 'border-[#cbbba0] bg-[#faf6ee] text-[#059669]'
                      : 'border-amber-400/70 bg-amber-50 text-amber-800'
                  }`}
                  title={`Automatic 30–60 FPS Failsafe · FX ${Math.round(hud.fpsFailsafe.fxScale * 100)}% · Scale ${Math.round(hud.fpsFailsafe.renderScale * 100)}%`}
                >
                  {hud.fpsFailsafe.label}
                </span>
                <span className="rounded-[calc(6*var(--ui-u))] border border-[#cbbba0] bg-[#faf6ee] px-[calc(8*var(--ui-u))] py-[calc(3*var(--ui-u))] font-mono-num text-[max(10px,calc(11*var(--ui-u)))] font-bold text-emerald-700">
                  {hud.fps} FPS
                </span>
              </div>
            </div>
            <p className="mt-1 text-left font-mono-num text-[max(10.5px,calc(12*var(--ui-u)))] text-[#5c4f3d]">
              Wave {hud.wave} · {hud.kills} Kills · {rpg.apoShards} Shards · {rpg.bankedExp.toLocaleString()} EXP
            </p>

            {/* Fused Settings Bar inside Pause Banner */}
            <div className="my-[calc(12*var(--ui-u))] rounded-[calc(12*var(--ui-u))] border border-[#d6c9b2] bg-[#f7f2e7]/90 p-[calc(12*var(--ui-u))] text-left">
              <div className="mb-[calc(8*var(--ui-u))] flex flex-wrap items-center justify-between gap-2 text-[max(9.5px,calc(10.5*var(--ui-u)))] font-bold tracking-wider text-[#6b5c48] uppercase">
                <span>Quick Settings &amp; Audio</span>
                <div className="flex items-center gap-[calc(4*var(--ui-u))]" role="group" aria-label="Graphics Quality">
                  <span className="text-[#75654f]">Quality:</span>
                  {(['low', 'medium', 'high'] as const).map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => {
                        setQualityTier(tier);
                        engineRef.current?.setQualityTier(tier);
                      }}
                      className={`ui-hit-floor rounded-[calc(6*var(--ui-u))] px-[calc(8*var(--ui-u))] py-[calc(4*var(--ui-u))] text-[max(9.5px,calc(10.5*var(--ui-u)))] font-bold uppercase transition ${
                        qualityTier === tier
                          ? 'bg-[#0891b2] text-white'
                          : 'border border-[#cbbba0] bg-[#ebe2cf] text-[#5c4f3d] hover:bg-[#faf6ee]'
                      }`}
                    >
                      {tier}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-x-[calc(16*var(--ui-u))] gap-y-[calc(8*var(--ui-u))] sm:grid-cols-2">
                {/* SFX Audio Slider */}
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[max(10.5px,calc(12*var(--ui-u)))]">
                    <span className="flex items-center gap-1 text-[#352c21] font-semibold">
                      {hud.isMuted || hud.sfxVolume <= 0.01 ? (
                        <VolumeMutedIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))] text-red-600" />
                      ) : (
                        <VolumeOnIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))] text-[#0891b2]" />
                      )}
                      <span>SFX</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.toggleMute()}
                      className="ui-hit-floor px-1.5 text-[max(10px,calc(11*var(--ui-u)))] font-bold text-[#0369a1] hover:underline"
                    >
                      {hud.isMuted ? 'Unmute' : 'Mute'}
                    </button>
                  </div>
                  <div className="flex items-center gap-[calc(6*var(--ui-u))]">
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={hud.sfxVolume}
                      onChange={(e) => engineRef.current?.setSfxVolume(parseFloat(e.target.value))}
                      className="h-2 w-full cursor-pointer accent-[#0891b2] rounded-lg bg-[#c9bda5]"
                    />
                    <span className="font-mono-num w-[max(32px,calc(34*var(--ui-u)))] text-right text-[max(10px,calc(11*var(--ui-u)))] text-[#5c4f3d]">
                      {Math.round(hud.sfxVolume * 100)}%
                    </span>
                  </div>
                </div>

                {/* Music Audio Slider */}
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[max(10.5px,calc(12*var(--ui-u)))]">
                    <span className="flex items-center gap-1 text-[#352c21] font-semibold">
                      <MusicHarpIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))] text-amber-700" />
                      <span>Music</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.toggleMusicMute()}
                      className="ui-hit-floor px-1.5 text-[max(10px,calc(11*var(--ui-u)))] font-bold text-[#0369a1] hover:underline"
                    >
                      {hud.isMusicMuted ? 'Unmute' : 'Mute'}
                    </button>
                  </div>
                  <div className="flex items-center gap-[calc(6*var(--ui-u))]">
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={hud.musicVolume}
                      onChange={(e) => engineRef.current?.setMusicVolume(parseFloat(e.target.value))}
                      className="h-2 w-full cursor-pointer accent-[#0891b2] rounded-lg bg-[#c9bda5]"
                    />
                    <span className="font-mono-num w-[max(32px,calc(34*var(--ui-u)))] text-right text-[max(10px,calc(11*var(--ui-u)))] text-[#5c4f3d]">
                      {Math.round(hud.musicVolume * 100)}%
                    </span>
                  </div>
                </div>

                {/* Camera Zoom Slider */}
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[max(10.5px,calc(12*var(--ui-u)))]">
                    <span className="flex items-center gap-1 text-[#352c21] font-semibold">
                      <ZoomLensIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))] text-[#0891b2]" />
                      <span>Camera Zoom</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.resetZoom()}
                      className="ui-hit-floor px-1.5 text-[max(10px,calc(11*var(--ui-u)))] font-bold text-[#0369a1] hover:underline"
                    >
                      Reset
                    </button>
                  </div>
                  <div className="flex items-center gap-[calc(6*var(--ui-u))]">
                    <input
                      type="range"
                      min={MIN_ZOOM}
                      max={MAX_ZOOM}
                      step="0.05"
                      value={hud.zoom}
                      onChange={(e) => engineRef.current?.setZoom(parseFloat(e.target.value))}
                      className="h-2 w-full cursor-pointer accent-[#0891b2] rounded-lg bg-[#c9bda5]"
                    />
                    <span className="font-mono-num w-[max(36px,calc(38*var(--ui-u)))] text-right text-[max(10px,calc(11*var(--ui-u)))] text-[#5c4f3d]">
                      {hud.zoom.toFixed(2)}x
                    </span>
                  </div>
                </div>

                {/* Screen Shake Slider */}
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[max(10.5px,calc(12*var(--ui-u)))]">
                    <span className="text-[#352c21] font-semibold">Screen Shake</span>
                    <span className="font-mono-num text-[max(10px,calc(11*var(--ui-u)))] font-bold text-[#0369a1]">
                      {Math.round(accessibility.shakeStrength * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.1"
                    value={accessibility.shakeStrength}
                    onChange={(e) =>
                      setAccessibility((prev) => ({
                        ...prev,
                        shakeStrength: parseFloat(e.target.value),
                      }))
                    }
                    className="h-2 w-full cursor-pointer accent-[#0891b2] rounded-lg bg-[#c9bda5]"
                  />
                </div>

                {/* Bloom Strength Slider */}
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[max(10.5px,calc(12*var(--ui-u)))]">
                    <span className="text-[#352c21] font-semibold">Bloom Strength</span>
                    <span className="font-mono-num text-[max(10px,calc(11*var(--ui-u)))] font-bold text-[#0369a1]">
                      {Math.round((accessibility.bloomStrength ?? 1.0) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="2"
                    step="0.1"
                    value={accessibility.bloomStrength ?? 1.0}
                    onChange={(e) =>
                      setAccessibility((prev) => ({
                        ...prev,
                        bloomStrength: parseFloat(e.target.value),
                      }))
                    }
                    className="h-2 w-full cursor-pointer accent-[#0891b2] rounded-lg bg-[#c9bda5]"
                  />
                </div>

                {/* Bloom Radius Slider */}
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[max(10.5px,calc(12*var(--ui-u)))]">
                    <span className="text-[#352c21] font-semibold">Bloom Radius</span>
                    <span className="font-mono-num text-[max(10px,calc(11*var(--ui-u)))] font-bold text-[#0369a1]">
                      {Math.round((accessibility.bloomRadius ?? 1.0) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="2"
                    step="0.1"
                    value={accessibility.bloomRadius ?? 1.0}
                    onChange={(e) =>
                      setAccessibility((prev) => ({
                        ...prev,
                        bloomRadius: parseFloat(e.target.value),
                      }))
                    }
                    className="h-2 w-full cursor-pointer accent-[#0891b2] rounded-lg bg-[#c9bda5]"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-[calc(8*var(--ui-u))]">
              <button
                type="button"
                onClick={() => engineRef.current?.resumeGame()}
                className="flex min-h-[var(--ui-hit-min)] w-full items-center justify-center gap-2 rounded-full border border-[#0e7490] bg-[#0891b2] px-[calc(16*var(--ui-u))] font-display text-[max(12px,calc(14*var(--ui-u)))] font-bold text-white shadow-sm hover:bg-[#0e7490] active:scale-95"
              >
                <ResumePlayIcon className="h-[max(16px,calc(16*var(--ui-u)))] w-[max(16px,calc(16*var(--ui-u)))]" />
                <span>Resume Game</span>
              </button>
              <div className="grid grid-cols-3 gap-[calc(8*var(--ui-u))]">
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.resumeGame();
                    openMenu('settings');
                  }}
                  className="flex min-h-[var(--ui-hit-min)] items-center justify-center gap-1 rounded-full border border-[#b49d76] bg-[#faf6ee] px-[calc(10*var(--ui-u))] font-display text-[max(10.5px,calc(12*var(--ui-u)))] font-bold text-[#3a3126] hover:bg-white active:scale-95"
                >
                  <SettingsCogIcon className="h-[max(14px,calc(14*var(--ui-u)))] w-[max(14px,calc(14*var(--ui-u)))] shrink-0" />
                  <span className="truncate">Settings</span>
                </button>
                {(() => {
                  const isThirdPerson = inLobby
                    ? (accessibility.safeZoneThirdPerson ?? true)
                    : hud.battlefieldCameraMode === 'third_person';
                  return (
                    <button
                      type="button"
                      title={
                        inLobby
                          ? 'Toggle Safe Zone camera perspective between 3rd-Person Back and Isometric'
                          : 'Toggle Battlefield camera perspective between Isometric (default) and 3rd-Person (V)'
                      }
                      onClick={() => {
                        if (inLobby) {
                          const next = !isThirdPerson;
                          setAccessibility((prev) => ({
                            ...prev,
                            safeZoneThirdPerson: next,
                          }));
                          engineRef.current?.setSafeZoneThirdPerson(next);
                        } else {
                          engineRef.current?.toggleBattlefieldCameraMode();
                        }
                      }}
                      className="flex min-h-[var(--ui-hit-min)] items-center justify-center gap-1 rounded-full border border-[#b49d76] bg-[#faf6ee] px-[calc(10*var(--ui-u))] font-display text-[max(10.5px,calc(12*var(--ui-u)))] font-bold text-[#3a3126] hover:bg-white active:scale-95"
                    >
                      {isThirdPerson ? (
                        <CameraThirdPersonIcon className="h-[max(14px,calc(14*var(--ui-u)))] w-[max(14px,calc(14*var(--ui-u)))] shrink-0 text-[#0891b2]" />
                      ) : (
                        <CameraIsometricIcon className="h-[max(14px,calc(14*var(--ui-u)))] w-[max(14px,calc(14*var(--ui-u)))] shrink-0 text-[#0369a1]" />
                      )}
                      <span className="truncate">{isThirdPerson ? '3rd-Person' : 'Isometric'}</span>
                    </button>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => engineRef.current?.returnToCharacterSelect()}
                  className="flex min-h-[var(--ui-hit-min)] items-center justify-center gap-1 rounded-full border border-[#b49d76] bg-[#faf6ee] px-[calc(10*var(--ui-u))] font-display text-[max(10.5px,calc(12*var(--ui-u)))] font-bold text-[#0369a1] hover:bg-white active:scale-95"
                >
                  <HeroesBannerIcon className="h-[max(14px,calc(14*var(--ui-u)))] w-[max(14px,calc(14*var(--ui-u)))] shrink-0" />
                  <span className="truncate">Heroes</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {phase === 'gameover' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#241d15]/75 modal-safe-inset">
          <div className="max-h-[90dvh] w-[clamp(320px,54vw,420px)] max-w-[92vw] overflow-y-auto rounded-[calc(16*var(--ui-u))] bg-gradient-to-b from-[#ede4d2]/95 via-[#e9dfcc]/95 to-[#dfd3bc]/94 p-4 text-center text-[#3a3126] shadow-2xl">
            <h2 className="font-display text-balance text-[max(19px,calc(28*var(--ui-u)))] leading-tight font-extrabold text-red-700">
              Fallen in Combat
            </h2>
            <p className="mt-[calc(8*var(--ui-u))] text-[max(11px,calc(12.5*var(--ui-u)))] leading-snug text-[#5c4f3d]">
              Your banked EXP ({rpg.bankedExp.toLocaleString()}) and Apo Shards ({rpg.apoShards}) are preserved. Empower at the Spring Water Sanctuary before your next deployment.
            </p>

            <div className="mt-[calc(14*var(--ui-u))] grid grid-cols-3 gap-[calc(10*var(--ui-u))] rounded-[calc(12*var(--ui-u))] border border-[#d6c9b2] bg-[#f7f2e7]/90 p-[calc(12*var(--ui-u))]">
              <div>
                <div className="text-[max(10px,calc(11*var(--ui-u)))] font-semibold text-[#6b5c48]">Kills</div>
                <div className="font-mono-num mt-0.5 text-[max(14px,calc(18*var(--ui-u)))] font-bold text-[#352c21]">{hud.kills}</div>
              </div>
              <div>
                <div className="text-[max(10px,calc(11*var(--ui-u)))] font-semibold text-[#6b5c48]">Wave</div>
                <div className="font-mono-num mt-0.5 text-[max(14px,calc(18*var(--ui-u)))] font-bold text-amber-700">{hud.wave}</div>
              </div>
              <div>
                <div className="text-[max(10px,calc(11*var(--ui-u)))] font-semibold text-[#6b5c48]">Shards</div>
                <div className="font-mono-num mt-0.5 text-[max(14px,calc(18*var(--ui-u)))] font-bold text-[#0369a1]">{rpg.apoShards}</div>
              </div>
            </div>

            <div className="mt-[calc(16*var(--ui-u))] flex flex-col gap-[calc(10*var(--ui-u))]">
              <button
                type="button"
                onClick={() => engineRef.current?.reviveAtParkLobby()}
                className="flex min-h-[var(--ui-hit-min)] w-full items-center justify-center gap-2 rounded-full border border-[#0e7490] bg-[#0891b2] px-[calc(16*var(--ui-u))] font-display text-[max(12px,calc(14*var(--ui-u)))] font-extrabold text-white shadow-sm transition hover:bg-[#0e7490] active:scale-95"
              >
                <FountainChaliceIcon className="h-[max(16px,calc(16*var(--ui-u)))] w-[max(16px,calc(16*var(--ui-u)))] shrink-0" />
                <span>Retreat to Sanctuary</span>
              </button>
              <div className="grid grid-cols-2 gap-[calc(10*var(--ui-u))]">
                <button
                  type="button"
                  onClick={() => engineRef.current?.restartGame()}
                  className="flex min-h-[var(--ui-hit-min)] items-center justify-center gap-1.5 rounded-full border border-[#b49d76] bg-[#faf6ee] px-[calc(12*var(--ui-u))] font-display text-[max(11px,calc(12.5*var(--ui-u)))] font-bold text-[#3a3126] hover:bg-white active:scale-95"
                >
                  <RefreshCycleIcon className="h-[max(14px,calc(14*var(--ui-u)))] w-[max(14px,calc(14*var(--ui-u)))] shrink-0" />
                  <span className="truncate">Fresh Wave 1</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.returnToCharacterSelect()}
                  className="flex min-h-[var(--ui-hit-min)] items-center justify-center gap-1.5 rounded-full border border-[#b49d76] bg-[#faf6ee] px-[calc(12*var(--ui-u))] font-display text-[max(11px,calc(12.5*var(--ui-u)))] font-bold text-[#3a3126] hover:bg-white active:scale-95"
                >
                  <HeroesBannerIcon className="h-[max(14px,calc(14*var(--ui-u)))] w-[max(14px,calc(14*var(--ui-u)))] shrink-0" />
                  <span className="truncate">Characters</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function QaDebugOverlay() {
  const [qaEnabled] = useState(() =>
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('qa') === '1'
  );
  const [qaState, setQaState] = useState<string>('{}');

  useEffect(() => {
    if (!qaEnabled) return;
    const id = window.setInterval(() => {
      const dbg = (window as unknown as { __APO_DEBUG__?: { getState: () => unknown } }).__APO_DEBUG__;
      if (dbg) {
        setQaState(JSON.stringify(dbg.getState()));
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [qaEnabled]);

  if (!qaEnabled) return null;

  const callDbg = (fn: 'enterCombat' | 'spawnTestBoss' | 'triggerAttack' | 'triggerDash' | 'triggerSkill') => {
    const dbg = (window as unknown as { __APO_DEBUG__?: Record<string, () => void> }).__APO_DEBUG__;
    dbg?.[fn]?.();
  };

  const damageBoss = (ratio: number) => {
    const dbg = (window as unknown as { __APO_DEBUG__?: { damageBossToRatio?: (r: number) => void } }).__APO_DEBUG__;
    dbg?.damageBossToRatio?.(ratio);
  };

  return (
    <div
      data-testid="apo-qa-panel"
      className="fixed bottom-2 left-2 z-[9999] max-w-[360px] rounded-lg border border-amber-500/60 bg-stone-950/90 p-2 text-[11px] text-stone-100 shadow-xl"
    >
      <div className="mb-1.5 flex flex-wrap gap-1">
        <button type="button" onClick={() => callDbg('enterCombat')} className="rounded bg-amber-600 px-1.5 py-0.5 font-semibold text-white">
          QA Enter Combat
        </button>
        <button type="button" onClick={() => callDbg('spawnTestBoss')} className="rounded bg-rose-600 px-1.5 py-0.5 font-semibold text-white">
          QA Spawn Boss
        </button>
        <button type="button" onClick={() => callDbg('triggerAttack')} className="rounded bg-sky-600 px-1.5 py-0.5 font-semibold text-white">
          QA Attack
        </button>
        <button type="button" onClick={() => damageBoss(0.55)} className="rounded bg-orange-600 px-1.5 py-0.5 font-semibold text-white">
          QA Boss 55%
        </button>
        <button type="button" onClick={() => damageBoss(0.25)} className="rounded bg-fuchsia-600 px-1.5 py-0.5 font-semibold text-white">
          QA Boss 25%
        </button>
      </div>
      <pre data-testid="apo-qa-state" className="max-h-32 overflow-auto whitespace-pre-wrap break-all font-mono text-[10px] text-emerald-300">
        {qaState}
      </pre>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GameViewport />
      <QaDebugOverlay />
    </ErrorBoundary>
  );
}
