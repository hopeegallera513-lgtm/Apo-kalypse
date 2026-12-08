import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Backpack,
  Compass,
  Crosshair,
  DoorOpen,
  Droplets,
  Music,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Settings,
  ShieldCheck,
  Skull,
  Sparkles,
  Swords,
  Users,
  Volume2,
  VolumeX,
  ZoomIn,
} from 'lucide-react';
import { BountyBoardModal } from './components/BountyBoardModal';
import { CharacterMenu, MenuTab } from './components/CharacterMenu';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FountainModal } from './components/FountainModal';
import { ClassEmblem, ElementEmblem } from './components/GameEmblems';
import { ItemArtwork } from './components/ItemArtwork';
import { TitleSelectionStage } from './components/TitleSelectionStage';
import { TouchControls } from './components/TouchControls';
import {
  loadCloudUserProfile,
  saveCloudBuildPreset,
  saveCloudUserProfile,
  signInWithGoogle,
  signOutAccount,
  subscribeAuth,
} from './firebase';
import {
  AccessibilitySettings,
  DEFAULT_GAMEPLAY_ZOOM,
  FloatTextItem,
  GamePhase,
  HudSnapshot,
  PLAYER_MAX_HP,
  STAMINA_BASE_MAX,
} from './game/constants';
import { FOUNTAIN_TIER_LABELS } from './game/fountain';
import {
  CLASSES,
  ELEMENTS,
  ElementType,
  Loadout,
  ServantClass,
} from './game/loadout';
import {
  BuildPreset,
  LootToastItem,
  RpgState,
  addMasteryXp,
  computeStats,
  getMasteryBonuses,
  loadSavedProfile,
  recordQuestProgress,
  resetSavedProfile,
  rollKillLoot,
  saveProfile,
  updateAchievementProgress,
} from './game/rpg';
import {
  ActiveBountyState,
  ActiveWorldEventState,
  DISTRICT_BOUNTIES,
  DistrictBountyDef,
  WORLD_EVENTS,
  WaveRewardGrant,
  getWaveDifficultyProfile,
} from './game/waves';
import { KidapawanGameEngine } from './game/GameEngine';

const INITIAL_HUD: HudSnapshot = {
  hp: PLAYER_MAX_HP,
  maxHp: PLAYER_MAX_HP,
  stamina: STAMINA_BASE_MAX,
  maxStamina: STAMINA_BASE_MAX,
  isExhausted: false,
  counterReadySec: 0,
  finisherReady: false,
  classGauge: 0,
  classGaugeMax: 3,
  classGaugeLabel: 'Sword Aura',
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
  fps: 60,
  zoom: DEFAULT_GAMEPLAY_ZOOM,
  isMuted: false,
  isMusicMuted: false,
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
  const [floats, setFloats] = useState<FloatTextItem[]>([]);
  const [lootToasts, setLootToasts] = useState<LootToastItem[]>([]);
  const [waveClearNotice, setWaveClearNotice] = useState<WaveRewardGrant | null>(null);
  const [servantClass, setServantClass] = useState<ServantClass>('saber');
  const [element, setElement] = useState<ElementType>('pyro');
  const [titleViewMode, setTitleViewMode] = useState<'hero' | 'map'>('hero');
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
  const [bestWave, setBestWave] = useState<number>(() => initialSave.bestWave);
  const [accessibility, setAccessibility] = useState<AccessibilitySettings>(() => ({
    shakeStrength: initialSave.shakeStrength,
    reducedMotion: initialSave.reducedMotion,
  }));

  const [menu, setMenu] = useState<MenuTab | null>(null);
  const [fountainOpen, setFountainOpen] = useState(false);
  const [bountyOpen, setBountyOpen] = useState(false);

  const [activeBounty, setActiveBounty] = useState<ActiveBountyState | null>(() => ({
    def: DISTRICT_BOUNTIES[0],
    progress: 0,
    completed: false,
    claimed: false,
  }));
  const [activeWorldEvent, setActiveWorldEvent] = useState<ActiveWorldEventState | null>(null);
  const activeBountyRef = useRef(activeBounty);
  activeBountyRef.current = activeBounty;
  const activeEventRef = useRef(activeWorldEvent);
  activeEventRef.current = activeWorldEvent;

  const pausedByMenu = useRef(false);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [engineConfig, setEngineConfig] = useState<{ attempt: number; safeMode: boolean }>({
    attempt: 0,
    safeMode: false,
  });

  // Firebase Auth & Cloud Save state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const cloudDocExistsRef = useRef(false);
  const lastCloudFingerprintRef = useRef('');

  useEffect(() => {
    const unsub = subscribeAuth(async (user) => {
      setAuthUser(user);
      if (!user) {
        cloudDocExistsRef.current = false;
        setCloudSyncStatus('idle');
        return;
      }
      setCloudSyncStatus('syncing');
      try {
        const loaded = await loadCloudUserProfile(user);
        if (loaded) {
          cloudDocExistsRef.current = true;
          const localTs = rpgRef.current.updatedAtMs ?? 0;
          if (loaded.updatedAtMs > localTs || (bestWave <= 1 && loaded.bestWave > 1)) {
            setRpg(loaded.rpg);
            setBestScore((cur) => Math.max(cur, loaded.bestScore));
            setBestWave((cur) => Math.max(cur, loaded.bestWave));
            setAccessibility(loaded.accessibility);
          }
          setCloudSyncStatus('synced');
        } else {
          cloudDocExistsRef.current = false;
          setCloudSyncStatus('idle');
        }
      } catch {
        setCloudSyncStatus('error');
      }
    });
    return unsub;
  }, [bestWave]);

  // Debounced Firestore sync when signed in (skipped on rapid frames / zero-change writes)
  useEffect(() => {
    if (!authUser) return;
    const fingerprint = JSON.stringify({
      rpg,
      bestScore,
      bestWave,
      accessibility,
    });
    if (fingerprint === lastCloudFingerprintRef.current) return;

    const timer = window.setTimeout(async () => {
      setCloudSyncStatus('syncing');
      try {
        await saveCloudUserProfile(
          authUser,
          rpg,
          bestScore,
          bestWave,
          accessibility,
          cloudDocExistsRef.current
        );
        cloudDocExistsRef.current = true;
        lastCloudFingerprintRef.current = fingerprint;
        setCloudSyncStatus('synced');
      } catch {
        setCloudSyncStatus('error');
      }
    }, 1800);

    return () => clearTimeout(timer);
  }, [authUser, rpg, bestScore, bestWave, accessibility]);

  const handleSignInGoogle = useCallback(async () => {
    try {
      await signInWithGoogle();
    } catch {
      setCloudSyncStatus('error');
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    try {
      await signOutAccount();
    } catch {
      // ignore sign-out error
    }
  }, []);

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
      setStreakCallout({ id: Date.now(), title, color });
      if (streakTimerRef.current !== null) clearTimeout(streakTimerRef.current);
      streakTimerRef.current = window.setTimeout(() => {
        streakTimerRef.current = null;
        setStreakCallout(null);
      }, 1700);
    };

    if (hud.overdriveActiveSec > 0 && prevOverdriveRef.current <= 0) {
      triggerCallout('OVERDRIVE SURGE', '#fbbf24');
    } else if (hud.combo > prevComboRef.current) {
      if (hud.combo === 6) triggerCallout('BRUTAL · A RANK', '#38bdf8');
      else if (hud.combo === 10) triggerCallout('SAVAGE · S RANK', '#f97316');
      else if (hud.combo === 16) triggerCallout('SHOWSTOPPER · SS RANK', '#ec4899');
      else if (hud.combo === 25) triggerCallout('APO-KALYPSE · SSS!', '#fbbf24');
    }
    prevComboRef.current = hud.combo;
    prevOverdriveRef.current = hud.overdriveActiveSec;
  }, [phase, hud.hp, hud.combo, hud.overdriveActiveSec, hud.activeZone]);

  // Wave announcement banner when deploying or advancing wave in Combat Zone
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
    } else if (phase === 'title' || phase === 'gameover') {
      prevWaveRef.current = 1;
      setWaveBanner(null);
    }
    prevZoneRef.current = hud.activeZone;
  }, [phase, hud.activeZone, hud.wave, hud.waveName, hud.waveCleared]);

  // World event countdown ticker while in Combat Zone
  useEffect(() => {
    if (phase !== 'playing' || hud.activeZone !== 'combat_zone' || !activeWorldEvent || activeWorldEvent.completed) {
      return;
    }
    const id = window.setInterval(() => {
      setActiveWorldEvent((cur) => {
        if (!cur || cur.completed) return cur;
        const nextSec = cur.remainingSec - 1;
        if (nextSec <= 0) return null;
        return { ...cur, remainingSec: nextSec };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [phase, hud.activeZone, activeWorldEvent]);

  // Auto-save locally on RPG/score/accessibility updates
  useEffect(() => {
    saveProfile({
      version: 1,
      rpg,
      bestScore,
      bestWave,
      shakeStrength: accessibility.shakeStrength,
      reducedMotion: accessibility.reducedMotion,
    });
  }, [rpg, bestScore, bestWave, accessibility]);

  useEffect(() => {
    if (hud.score > bestScore) setBestScore(hud.score);
  }, [hud.score, bestScore]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const floatTimers = new Set<number>();
    const toastTimers = new Set<number>();
    let engine: KidapawanGameEngine | null = null;
    try {
      engine = new KidapawanGameEngine(
        container,
        {
          onPhaseChange: (nextPhase) => setPhase(nextPhase),
          onHudUpdate: (nextHud) => setHud(nextHud),
          onFloatText: (item) => {
            setFloats((prev) => [...prev.slice(-14), item]);
            const tid = window.setTimeout(() => {
              floatTimers.delete(tid);
              setFloats((prev) => prev.filter((f) => f.id !== item.id));
            }, 720);
            floatTimers.add(tid);
          },
          onFatalError: (msg) => setFatalError(msg),
          onContextRestored: () => setFatalError(null),
          onGainExp: (rawAmount) => {
            setRpg((prev) => {
              const masteryExpMult = 1 + getMasteryBonuses(prev.masteryRank).expPct;
              const gained = Math.max(1, Math.round(rawAmount * masteryExpMult));
              return {
                ...prev,
                bankedExp: prev.bankedExp + gained,
                updatedAtMs: Date.now(),
              };
            });
          },
          onWaveClear: (reward) => {
            if (!reward.granted) return;
            setWaveClearNotice(reward);
            setBestWave((cur) => Math.max(cur, reward.wave));
            setRpg((prev) => {
              let next: RpgState = {
                ...prev,
                bankedExp: prev.bankedExp + reward.bonusExp,
                apoShards: prev.apoShards + reward.apoShards,
                radiantShards: prev.radiantShards + reward.radiantShards,
                highestWave: Math.max(prev.highestWave, reward.wave),
                materials: {
                  ...prev.materials,
                  reforgeCore: prev.materials.reforgeCore + reward.reforgeCores,
                  awakeningShard: prev.materials.awakeningShard + reward.awakeningShards,
                },
                updatedAtMs: Date.now(),
              };
              next = addMasteryXp(next, 25 + reward.wave * 8);
              next = recordQuestProgress(next, 'waves', 1);
              next = updateAchievementProgress(next, 'highestWave', reward.wave, true);
              return next;
            });
          },
          onPerfectDodge: () => {
            setRpg((prev) => recordQuestProgress(prev, 'kills', 10));
          },
          onOpenFountain: () => {
            setMenu(null);
            setBountyOpen(false);
            setFountainOpen(true);
          },
          onZoneChange: (zone) => {
            if (zone !== 'park_lobby') {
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
              setWaveClearNotice(null);
            }
          },
          onKill: (info) => {
            setRpg((prev) => {
              const { next: afterLoot, toast } = rollKillLoot(prev, Boolean(info?.isBoss), Boolean(info?.isElite));
              if (toast) {
                setLootToasts((cur) => [...cur.slice(-3), toast]);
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
              return updated;
            });

            // Progress active District Bounty (closer to target sector grants +2)
            const curBounty = activeBountyRef.current;
            if (curBounty && !curBounty.completed) {
              const dist = Math.hypot(info.x - curBounty.def.targetX, info.z - curBounty.def.targetZ);
              const gain = dist <= 46 ? 2 : 1;
              const nextProg = Math.min(curBounty.def.targetCount, curBounty.progress + gain);
              setActiveBounty({
                ...curBounty,
                progress: nextProg,
                completed: nextProg >= curBounty.def.targetCount,
              });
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
                  setLootToasts((cur) => [
                    ...cur.slice(-2),
                    {
                      id: Date.now(),
                      name: `${curEvt.def.title} Cleared`,
                      rarity: 5,
                      subtitle: `+${curEvt.def.rewardApoShards} Apo Shards · +${curEvt.def.rewardExp} EXP`,
                    },
                  ]);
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
      floatTimers.forEach((tid) => clearTimeout(tid));
      floatTimers.clear();
      toastTimers.forEach((tid) => clearTimeout(tid));
      toastTimers.clear();
      engine?.dispose();
      engineRef.current = null;
    };
  }, [engineConfig.attempt, engineConfig.safeMode]);

  const activeLoadout = useMemo<Loadout>(() => ({ servantClass, element }), [servantClass, element]);
  const stats = useMemo(() => computeStats(rpg, activeLoadout), [rpg, activeLoadout]);

  // Keep engine synced with loadout, stats, Fountain bonuses, Runes, saved EXP/Shards, and Bounties
  useEffect(() => {
    engineRef.current?.setLoadout(activeLoadout);
    engineRef.current?.setStats(stats);
  }, [activeLoadout, stats]);

  useEffect(() => {
    engineRef.current?.setFountainRanks(rpg.fountainRanks, false);
    engineRef.current?.setEquippedRunes(rpg.equippedRunes);
    engineRef.current?.setSavedResources(rpg.bankedExp, rpg.apoShards, rpg.radiantShards);
  }, [rpg.fountainRanks, rpg.equippedRunes, rpg.bankedExp, rpg.apoShards, rpg.radiantShards]);

  useEffect(() => {
    engineRef.current?.setBountyAndEvent(activeBounty, activeWorldEvent);
  }, [activeBounty, activeWorldEvent]);

  useEffect(() => {
    engineRef.current?.setAccessibility(accessibility);
  }, [accessibility]);

  useEffect(() => {
    engineRef.current?.setTitleViewMode(titleViewMode);
  }, [titleViewMode]);

  useEffect(() => {
    engineRef.current?.setCharacterFocus(Boolean(menu));
  }, [menu]);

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
    engineRef.current?.setFountainRanks(rpg.fountainRanks, false);
    engineRef.current?.setEquippedRunes(rpg.equippedRunes);
    engineRef.current?.setSavedResources(rpg.bankedExp, rpg.apoShards, rpg.radiantShards);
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

  const handleClaimBounty = () => {
    if (!activeBounty || !activeBounty.completed || activeBounty.claimed) return;
    const def = activeBounty.def;
    setRpg((prev) => {
      let next: RpgState = {
        ...prev,
        apoShards: prev.apoShards + def.rewardApoShards,
        radiantShards: prev.radiantShards + def.rewardRadiantShards,
        bountiesCompleted: prev.bountiesCompleted + 1,
        materials: {
          ...prev.materials,
          reforgeCore: prev.materials.reforgeCore + def.rewardReforgeCores,
          awakeningShard: prev.materials.awakeningShard + def.rewardAwakeningShards,
        },
        updatedAtMs: Date.now(),
      };
      next = addMasteryXp(next, def.rewardMasteryXp);
      next = updateAchievementProgress(next, 'bounties', next.bountiesCompleted, true);
      return next;
    });
    setActiveBounty({ ...activeBounty, claimed: true });
  };

  const handleSelectBounty = (def: DistrictBountyDef) => {
    setActiveBounty({ def, progress: 0, completed: false, claimed: false });
  };

  const handleResetSave = () => {
    const fresh = resetSavedProfile();
    setRpg(fresh.rpg);
    setBestScore(fresh.bestScore);
    setBestWave(fresh.bestWave);
    setAccessibility({ shakeStrength: fresh.shakeStrength, reducedMotion: fresh.reducedMotion });
  };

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
        const tab: MenuTab = e.code === 'KeyC' ? 'character' : 'bag';
        if (menuRef.current === tab) closeRef.current();
        else openRef.current(tab);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const cls = CLASSES[servantClass];
  const el = ELEMENTS[element];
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

  const claimableOpCount =
    rpg.dailyQuests.filter((q) => !q.claimed && q.progress >= q.target).length +
    (activeBounty?.completed && !activeBounty.claimed ? 1 : 0);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-stone-950">
      {/* Isolated WebGL Canvas Container */}
      <div ref={mountRef} className="fixed inset-0 z-0 h-full w-full" />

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
        <div className="fixed inset-6 z-50 flex items-center justify-center">
          <div className="max-w-lg rounded-xl border-2 border-red-500 bg-stone-950/96 p-6 text-red-200 shadow-2xl">
            <h2 className="font-display text-lg font-bold text-red-400">WebGL / Engine Error</h2>
            <p className="mt-2 font-mono-num text-xs leading-relaxed whitespace-pre-wrap">{fatalError}</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setFatalError(null);
                  setEngineConfig((prev) => ({ attempt: prev.attempt + 1, safeMode: true }));
                }}
                className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-stone-950 transition-transform active:scale-95"
              >
                Retry (Low-Power Mode)
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-stone-950 transition-transform active:scale-95"
              >
                Reload Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Damage & Kill Indicators */}
      <div className="pointer-events-none fixed inset-0 z-15 overflow-hidden">
        {floats.map((item) => (
          <div
            key={item.id}
            className="animate-float-txt font-display absolute font-extrabold tracking-tight"
            style={{
              left: `${item.x}px`,
              top: `${item.y}px`,
              color: item.color,
              fontSize: `${Math.round(15 * (item.scale ?? 1))}px`,
              textShadow: '0 2px 6px rgba(12, 10, 9, 0.92)',
            }}
          >
            {item.text}
          </div>
        ))}
      </div>

      {/* Rare / Event Loot Toast Stack */}
      {lootToasts.length > 0 && (
        <div className="pointer-events-none fixed top-20 right-4 z-30 flex flex-col items-end gap-2">
          {lootToasts.map((t) => (
            <div
              key={t.id}
              className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2 shadow-xl ${
                t.rarity >= 5
                  ? 'border-amber-400/90 bg-stone-950/96 text-amber-200 shadow-[0_0_20px_rgba(251,191,36,0.3)]'
                  : 'border-purple-400/80 bg-stone-950/96 text-purple-200 shadow-[0_0_16px_rgba(192,132,252,0.25)]'
              }`}
            >
              <ItemArtwork
                kind={t.name.toLowerCase().includes('shard') ? 'shard' : t.name.toLowerCase().includes('ore') || t.name.toLowerCase().includes('core') || t.name.toLowerCase().includes('dust') ? 'material' : 'artifact'}
                rarity={t.rarity}
                alt={t.name}
                sizeClass="h-9 w-9"
              />
              <div>
                <div className="font-display text-xs font-extrabold">
                  {'★'.repeat(t.rarity)} {t.name}
                </div>
                <div className="text-[10px] text-stone-400">{t.subtitle}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Cinematic Wave Start Banner */}
      {waveBanner && phase === 'playing' && !anyModalOpen && (
        <div className="pointer-events-none fixed top-24 left-1/2 z-25 -translate-x-1/2 px-3">
          <div
            className="animate-banner-slam rounded-2xl border bg-stone-950/94 px-6 py-2.5 text-center shadow-2xl"
            style={{
              borderColor: `${accent}99`,
              boxShadow: `0 0 28px ${accent}44`,
            }}
          >
            <div className="font-display text-sm font-extrabold tracking-[0.22em] uppercase sm:text-lg" style={{ color: accent }}>
              WAVE {waveBanner.wave} · {hud.waveName}
            </div>
            <div className="mt-0.5 text-[11px] font-semibold tracking-wide text-stone-200 sm:text-xs">
              {waveBanner.subtitle}
            </div>
          </div>
        </div>
      )}

      {/* Dopamine Killstreak & Overdrive Callout */}
      {streakCallout && !waveBanner && phase === 'playing' && !inLobby && !anyModalOpen && (
        <div key={streakCallout.id} className="pointer-events-none fixed top-24 left-1/2 z-25 -translate-x-1/2 px-3">
          <div
            className="animate-banner-slam rounded-xl border bg-stone-950/92 px-5 py-1.5 text-center shadow-2xl"
            style={{
              borderColor: `${streakCallout.color}aa`,
              boxShadow: `0 0 24px ${streakCallout.color}44`,
            }}
          >
            <div
              className="font-display text-sm font-black tracking-[0.2em] uppercase sm:text-base"
              style={{ color: streakCallout.color }}
            >
              {streakCallout.title}
            </div>
          </div>
        </div>
      )}

      {/* Wave Completed Notification + Extraction / Next Wave Choice */}
      {phase === 'playing' && !inLobby && hud.waveCleared && !anyModalOpen && (
        <div className="pointer-events-auto fixed top-24 left-1/2 z-30 w-[92vw] max-w-md -translate-x-1/2 rounded-2xl border-2 border-cyan-400/75 bg-stone-950/95 p-4 text-center shadow-[0_0_32px_rgba(56,189,248,0.28)]">
          <div className="text-[11px] font-bold tracking-[0.2em] text-cyan-300 uppercase">
            Wave {hud.wave} Cleared
          </div>
          {waveClearNotice && (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2 font-mono-num text-xs font-bold">
              <span className="inline-flex items-center gap-1.5 rounded bg-cyan-950/70 px-2.5 py-1 text-cyan-200 border border-cyan-500/40">
                <ItemArtwork kind="shard" itemId="apo" alt="Apo Shard" sizeClass="h-5 w-5" accentColor="#22d3ee" />
                <span>+{waveClearNotice.apoShards} Apo Shards</span>
              </span>
              {waveClearNotice.radiantShards > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded bg-amber-950/70 px-2.5 py-1 text-amber-200 border border-amber-500/40">
                  <ItemArtwork kind="shard" itemId="radiant" alt="Radiant Shard" sizeClass="h-5 w-5" accentColor="#fbbf24" />
                  <span>+{waveClearNotice.radiantShards} Radiant</span>
                </span>
              )}
              <span className="rounded bg-sky-950/70 px-2.5 py-1 text-sky-200 border border-sky-500/40">
                +{waveClearNotice.bonusExp} EXP
              </span>
            </div>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => engineRef.current?.returnToParkLobby()}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-sky-400/60 bg-sky-500/20 px-3 py-2 font-display text-xs font-extrabold text-sky-100 hover:bg-sky-500/30 active:scale-95"
            >
              <DoorOpen className="h-4 w-4 text-sky-300" />
              <span>Return to Park</span>
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.advanceNextWave()}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 font-display text-xs font-extrabold text-stone-950 hover:bg-amber-300 active:scale-95"
            >
              <Swords className="h-4 w-4" />
              <span>Wave {hud.wave + 1}</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Playing HUD (Lobby HUD vs Combat HUD) */}
      {phase !== 'title' && (
        <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
          <div className="flex items-start justify-between gap-3">
            {/* Top-Left Telemetry Card (Distinct Park Lobby vs Combat Zone readout) */}
            <div className="w-64 rounded-xl border border-stone-700/80 bg-stone-950/94 px-3.5 py-2.5 text-stone-100 shadow-lg sm:w-72">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span style={{ color: el.color }}>
                    <ClassEmblem servantClass={activeLoadout.servantClass} className="h-4 w-4" />
                  </span>
                  <span className="font-display text-xs font-bold tracking-tight text-amber-400 sm:text-sm">
                    {inLobby ? `Next: Wave ${hud.wave}` : `Wave ${hud.wave}`}
                  </span>
                  <span className="font-mono-num text-[10px] font-semibold text-sky-300">
                    · MR {rpg.masteryRank}
                  </span>
                </div>
                <span className="font-mono-num text-[11px] font-bold text-amber-300">
                  {hud.score.toLocaleString()}
                </span>
              </div>

              {/* Integrated Vital Health Bar */}
              <div className="mt-1.5">
                <div className="flex items-center justify-between text-[10px] font-bold text-stone-300">
                  <span>HP</span>
                  <span className="font-mono-num">
                    {Math.ceil(hud.hp)} / {hud.maxHp}
                  </span>
                </div>
                <div className="mt-0.5 h-2 w-full overflow-hidden rounded-full border border-stone-800 bg-stone-900">
                  <div
                    className={`h-full transition-all duration-150 ${hpColor}`}
                    style={{ width: `${hpPercent}%` }}
                  />
                </div>
              </div>

              {/* Resource Bank Strip (EXP + Apo Shards + Radiant) */}
              <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg bg-stone-900/95 px-2 py-1 font-mono-num text-[11px]">
                <span className="text-sky-300">
                  EXP <b>{rpg.bankedExp.toLocaleString()}</b>
                </span>
                <span className="text-cyan-300">
                  Shards <b>{rpg.apoShards}</b>
                </span>
                <span className="text-amber-300">
                  Rad <b>{rpg.radiantShards}</b>
                </span>
              </div>

              {inLobby ? (
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-emerald-300">
                  <span className="font-semibold truncate">{FOUNTAIN_TIER_LABELS[hud.fountainVisualTier]}</span>
                  <span className="font-mono-num text-[10px] text-stone-400">{hud.fps} FPS</span>
                </div>
              ) : (
                <>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-stone-300">
                    <span className="font-mono-num">
                      {hud.waveCleared ? (
                        <span className="font-semibold text-cyan-300">Wave Cleared · Return Portal Open</span>
                      ) : (
                        <>
                          Zombies <b>{hud.waveRemaining}</b>/{hud.waveTotal} <span className="text-stone-500">·</span> Kills{' '}
                          <b>{hud.kills}</b>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="mt-1.5 flex items-center justify-between border-t border-stone-800/80 pt-1.5 text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-stone-800 px-1.5 py-0.5 font-display text-[10px] font-extrabold text-amber-300">
                        {hud.comboRank}
                      </span>
                      {hud.combo > 0 && (
                        <span className="font-mono-num font-bold text-amber-300">{hud.combo}x</span>
                      )}
                    </div>
                    {hud.lockedTargetName ? (
                      <span className="inline-flex max-w-[130px] items-center gap-1 truncate rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200 capitalize">
                        <Crosshair className="h-3 w-3 shrink-0" />
                        <span className="truncate">{hud.lockedTargetName}</span>
                      </span>
                    ) : (
                      <span className="font-mono-num text-[10px] text-stone-500">{hud.fps} FPS</span>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Top-Center Zone Pill + Compass Strip + Boss HP & Poise Break Bar */}
            <div className="flex flex-col items-center gap-2">
              <div
                className={`hidden items-center gap-2 rounded-lg border px-3.5 py-1.5 text-xs font-bold tracking-wide shadow-lg md:flex ${
                  inLobby
                    ? 'border-emerald-400/70 bg-stone-950/94 text-emerald-200'
                    : 'border-red-400/60 bg-red-950/94 text-red-100'
                }`}
              >
                {inLobby ? (
                  <>
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    <span>{hud.zoneLabel}</span>
                  </>
                ) : (
                  <>
                    <Skull className="h-4 w-4 text-red-400" />
                    <span>{hud.zoneLabel}</span>
                  </>
                )}
              </div>

              {/* Compass Strip for Active Bounty / World Event */}
              {!inLobby && (hud.activeBounty || hud.activeWorldEvent) && !anyModalOpen && (
                <div className="hidden flex-wrap items-center justify-center gap-2 md:flex">
                  {hud.activeBounty && !hud.activeBounty.completed && (
                    <div className="flex items-center gap-2 rounded-lg border border-amber-400/50 bg-stone-950/94 px-3 py-1 text-[11px] text-amber-100 shadow-lg">
                      <Navigation
                        className="h-3.5 w-3.5 text-amber-300"
                        style={{ transform: `rotate(${hud.activeBounty.dirDeg}deg)` }}
                      />
                      <span className="font-semibold">{hud.activeBounty.landmark}</span>
                      <span className="font-mono-num text-amber-300">
                        {hud.activeBounty.distanceM}m · {hud.activeBounty.progress}/{hud.activeBounty.target}
                      </span>
                    </div>
                  )}
                  {hud.activeWorldEvent && !hud.activeWorldEvent.completed && (
                    <div className="flex items-center gap-2 rounded-lg border border-purple-400/55 bg-stone-950/94 px-3 py-1 text-[11px] text-purple-100 shadow-lg">
                      <Sparkles className="h-3.5 w-3.5 text-purple-300" />
                      <span className="font-semibold">{hud.activeWorldEvent.title}</span>
                      <span className="font-mono-num text-purple-300">
                        {hud.activeWorldEvent.distanceM}m · {hud.activeWorldEvent.progress}/{hud.activeWorldEvent.target} ·{' '}
                        {hud.activeWorldEvent.remainingSec}s
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Boss Health + Poise / Stagger Break Bar */}
              {hud.activeBoss && (
                <div
                  className="w-[clamp(220px,36vw,420px)] rounded-xl border-2 bg-stone-950/96 px-4 py-2.5 shadow-2xl"
                  style={{
                    borderColor: hud.activeBoss.color,
                    boxShadow: `0 0 24px ${hud.activeBoss.color}44`,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-display text-xs font-extrabold tracking-wide text-white sm:text-sm">
                        {hud.activeBoss.name}
                      </div>
                      <div className="text-[10px] font-medium text-stone-400">{hud.activeBoss.subtitle}</div>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-rose-200">
                      {hud.activeBoss.hp} / {hud.activeBoss.maxHp}
                    </span>
                  </div>
                  <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full border border-stone-700 bg-stone-900">
                    <div
                      className="h-full transition-all duration-150"
                      style={{
                        width: `${Math.max(0, Math.min(100, (hud.activeBoss.hp / Math.max(1, hud.activeBoss.maxHp)) * 100))}%`,
                        backgroundColor: hud.activeBoss.color,
                      }}
                    />
                  </div>
                  {/* Poise / Break Gauge */}
                  <div className="mt-1.5 flex items-center justify-between text-[10px]">
                    <span className={hud.activeBoss.isBroken ? 'font-extrabold text-amber-300' : 'text-stone-400'}>
                      {hud.activeBoss.isBroken
                        ? `POISE BROKEN! (${hud.activeBoss.breakRemainingSec.toFixed(1)}s)`
                        : 'POISE SHIELD'}
                    </span>
                    <span className="font-mono-num text-stone-300">
                      {Math.round(hud.activeBoss.poise)} / {Math.round(hud.activeBoss.maxPoise)}
                    </span>
                  </div>
                  <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-800">
                    <div
                      className={`h-full transition-all duration-100 ${
                        hud.activeBoss.isBroken ? 'bg-amber-300' : 'bg-amber-500/80'
                      }`}
                      style={{
                        width: `${Math.max(0, Math.min(100, (hud.activeBoss.poise / Math.max(1, hud.activeBoss.maxPoise)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Top-Right Utility & Operations Bar + Live Combo Style Meter */}
            <div className="flex flex-col items-end gap-2">
              <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMenu(null);
                    setFountainOpen(false);
                    setBountyOpen((v) => !v);
                  }}
                  aria-label="District Bounties & Quests"
                  className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-amber-400/45 bg-stone-950/94 px-2.5 text-xs font-bold text-amber-200 shadow-md hover:bg-stone-800 whitespace-nowrap"
                >
                  <Compass className="h-4 w-4 text-amber-300" />
                  <span className="hidden lg:inline">Bounties</span>
                  {claimableOpCount > 0 && (
                    <span className="rounded bg-emerald-400 px-1.5 py-0.5 font-mono-num text-[10px] font-extrabold text-stone-950">
                      {claimableOpCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => openMenu('character')}
                  aria-label="Character & Runes (C)"
                  className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-700 bg-stone-950/94 px-2.5 text-xs font-bold text-stone-200 shadow-md hover:border-amber-400/60 hover:bg-stone-800 whitespace-nowrap"
                >
                  <Backpack className="h-4 w-4 text-sky-300" />
                  <span className="hidden sm:inline">Gear</span>
                </button>

                <button
                  type="button"
                  onClick={() => openMenu('settings')}
                  aria-label="Settings & Cloud Save"
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-stone-700 bg-stone-950/94 text-stone-200 shadow-md hover:bg-stone-800"
                >
                  <Settings className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleMusicMute()}
                  aria-label={hud.isMusicMuted ? 'Enable Background Music' : 'Mute Background Music'}
                  title={hud.isMusicMuted ? 'Music Off' : 'Music On'}
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-stone-700 bg-stone-950/94 text-stone-200 shadow-md hover:bg-stone-800"
                >
                  <Music className={`h-4 w-4 ${hud.isMusicMuted || hud.isMuted ? 'text-stone-500' : 'text-amber-300'}`} />
                </button>

                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleMute()}
                  aria-label={hud.isMuted ? 'Unmute Audio (M)' : 'Mute Audio (M)'}
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-stone-700 bg-stone-950/94 text-stone-200 shadow-md hover:bg-stone-800"
                >
                  {hud.isMuted ? <VolumeX className="h-4 w-4 text-red-400" /> : <Volume2 className="h-4 w-4" />}
                </button>

                <button
                  type="button"
                  onClick={() => engineRef.current?.resetZoom()}
                  aria-label="Reset Camera Zoom"
                  className="hidden h-11 w-11 items-center justify-center rounded-lg border border-stone-700 bg-stone-950/94 text-stone-200 shadow-md hover:bg-stone-800 sm:flex"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    phase === 'paused' ? engineRef.current?.resumeGame() : engineRef.current?.pauseGame()
                  }
                  aria-label={phase === 'paused' ? 'Resume Game' : 'Pause Game'}
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-stone-700 bg-stone-950/94 text-stone-200 shadow-md hover:bg-stone-800"
                >
                  {phase === 'paused' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                </button>
              </div>

              {/* Live Style / Combo Rank Card in Combat */}
              {phase === 'playing' && !inLobby && hud.combo > 0 && !anyModalOpen && (
                <div
                  key={hud.combo}
                  className="animate-combo-pop w-44 rounded-xl border border-amber-400/50 bg-stone-950/92 px-3 py-2 text-right shadow-xl"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      className={`font-display text-2xl font-black leading-none ${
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
                    <div className="font-mono-num text-xs font-extrabold text-amber-200">
                      {hud.combo} HIT{hud.combo > 1 ? 'S' : ''} · {hud.comboMult.toFixed(1)}x
                    </div>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-800">
                    <div
                      className="h-full bg-amber-400 transition-transform duration-75 origin-left"
                      style={{ transform: `scaleX(${hud.comboTimerRatio})` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Sacred Fountain Upgrade Modal (Park Lobby Only) */}
      {fountainOpen && inLobby && (
        <FountainModal
          rpg={rpg}
          stats={stats}
          activeZone={hud.activeZone}
          onRpgChange={(nextRpg, triggerPulse) => {
            setRpg(nextRpg);
            if (triggerPulse) {
              engineRef.current?.setFountainRanks(nextRpg.fountainRanks, true);
            }
          }}
          onClose={() => setFountainOpen(false)}
        />
      )}

      {/* Kidapawan Bounties, Daily Quests & Mastery Modal */}
      {bountyOpen && (
        <BountyBoardModal
          rpg={rpg}
          activeZone={hud.activeZone}
          activeBounty={activeBounty}
          onSelectBounty={handleSelectBounty}
          onClaimBounty={handleClaimBounty}
          onRpgChange={setRpg}
          onClose={() => setBountyOpen(false)}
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
          onDragRotate={(dx) => engineRef.current?.rotateCharacterMenu(dx)}
          userDisplayName={userDisplayName}
          cloudSyncStatus={cloudSyncStatus}
          onSignInGoogle={handleSignInGoogle}
          onSignOut={handleSignOut}
          onPresetSaved={(preset: BuildPreset) => {
            if (authUser) {
              void saveCloudBuildPreset(authUser, preset);
            }
          }}
        />
      )}

      {/* Touch Controls & Stamina / Class Gauge HUD */}
      {phase === 'playing' && !anyModalOpen && (
        <TouchControls
          servantClass={activeLoadout.servantClass}
          element={activeLoadout.element}
          onJoystickMove={(nx, ny) => engineRef.current?.setJoystick(nx, ny)}
          onAttackHeldChange={(held) => engineRef.current?.setAttackHeld(held)}
          onDash={() => engineRef.current?.triggerDash()}
          onSkill={() => engineRef.current?.triggerSkill()}
          onBurst={() => engineRef.current?.triggerBurst()}
          onToggleLock={() => engineRef.current?.toggleLockOn()}
          onInteract={() => engineRef.current?.triggerInteract()}
          dashCooldownRatio={hud.dashCooldownRatio}
          dashCooldownSec={hud.dashCooldownSec}
          skillCooldownRatio={hud.skillCooldownRatio}
          skillCooldownSec={hud.skillCooldownSec}
          energy={hud.energy}
          stamina={hud.stamina}
          maxStamina={hud.maxStamina}
          isExhausted={hud.isExhausted}
          classGauge={hud.classGauge}
          classGaugeMax={hud.classGaugeMax}
          classGaugeLabel={hud.classGaugeLabel}
          counterReadySec={hud.counterReadySec}
          finisherReady={hud.finisherReady}
          overdriveActiveSec={hud.overdriveActiveSec}
          interactLabel={interactLabel}
          attackChainStep={hud.attackChainStep}
          attackChainTotal={hud.attackChainTotal}
          lockedTargetId={hud.lockedTargetId}
          isHardLocked={hud.isHardLocked}
        />
      )}

      {/* Title Selection Stage */}
      {phase === 'title' && !fatalError && (
        <TitleSelectionStage
          servantClass={servantClass}
          element={element}
          titleViewMode={titleViewMode}
          onTitleViewModeChange={setTitleViewMode}
          isMuted={hud.isMuted}
          onToggleMute={() => engineRef.current?.toggleMute()}
          bestWave={bestWave}
          bestScore={bestScore}
          onSelectClass={handleSelectClass}
          onSelectElement={handleSelectElement}
          onStartRun={startWithLoadout}
          reducedMotion={accessibility.reducedMotion}
          userDisplayName={userDisplayName}
          onSignInGoogle={handleSignInGoogle}
          onSignOut={handleSignOut}
        />
      )}

      {/* Pause Modal */}
      {phase === 'paused' && !anyModalOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-stone-950/78 p-6">
          <div className="w-full max-w-sm rounded-2xl border border-stone-700 bg-stone-950/96 p-7 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-stone-50">Paused</h2>
            <p className="mt-2 font-mono-num text-xs text-stone-400">
              Wave {hud.wave} · {hud.kills} Kills · {rpg.apoShards} Shards
            </p>
            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.resumeGame()}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-3 font-display text-sm font-bold text-stone-950 active:scale-95"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={() => openMenu('settings')}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-stone-700 bg-stone-900 px-5 py-3 font-display text-sm font-semibold text-stone-200 hover:bg-stone-800"
              >
                <Settings className="h-4 w-4" />
                <span>Settings &amp; Cloud Sync</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.restartGame()}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-stone-700 bg-stone-900 px-5 py-3 font-display text-sm font-semibold text-stone-200 hover:bg-stone-800"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Reset to Park Wave 1</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToCharacterSelect()}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-stone-700 bg-stone-900 px-5 py-3 font-display text-sm font-semibold text-amber-300 hover:bg-stone-800"
              >
                <Users className="h-4 w-4" />
                <span>Character Selection</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Modal — Allows Retreating to Park Fountain keeping EXP & Apo Shards */}
      {phase === 'gameover' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-stone-950/84 p-6">
          <div className="w-full max-w-sm rounded-2xl border border-red-500/40 bg-stone-950/96 p-7 text-center shadow-2xl">
            <h2 className="font-display text-balance text-2xl font-extrabold text-red-400 sm:text-3xl">
              Fallen in Combat
            </h2>
            <p className="mt-2 text-xs text-stone-300">
              Your banked EXP ({rpg.bankedExp.toLocaleString()}) and Apo Shards ({rpg.apoShards}) are preserved. Empower at the Park Fountain before your next deployment.
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-stone-800 bg-stone-900/90 p-3">
              <div>
                <div className="text-[11px] text-stone-400">Kills</div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-stone-50">{hud.kills}</div>
              </div>
              <div>
                <div className="text-[11px] text-stone-400">Wave</div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-amber-400">{hud.wave}</div>
              </div>
              <div>
                <div className="text-[11px] text-stone-400">Shards</div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-cyan-300">{rpg.apoShards}</div>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.reviveAtParkLobby()}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-sky-400 px-6 py-3.5 font-display text-sm font-extrabold text-stone-950 shadow-lg transition hover:bg-sky-300 active:scale-95"
              >
                <Droplets className="h-4 w-4" />
                <span>Retreat to Park Fountain</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.restartGame()}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 font-display text-xs font-bold text-stone-950 hover:bg-amber-400 active:scale-95"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Fresh Wave 1 Run</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToCharacterSelect()}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-stone-700 bg-stone-900 px-5 py-2.5 font-display text-xs font-semibold text-stone-200 hover:bg-stone-800"
              >
                <Users className="h-3.5 w-3.5" />
                <span>Character Selection</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GameViewport />
    </ErrorBoundary>
  );
}
