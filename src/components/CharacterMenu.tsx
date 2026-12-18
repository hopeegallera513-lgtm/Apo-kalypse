import React, { useMemo, useState } from 'react';
import {
  CheckSealIcon,
  ChevronLeftIcon,
  CloudSaveIcon,
  CloseRuneIcon,
  CombatSwordsIcon,
  FlameEssenceIcon,
  ForgeHammerIcon,
  LightningSurgeIcon,
  PadlockLockedIcon,
  PadlockUnlockedIcon,
  SaveQuillIcon,
  SettingsCogIcon,
  ShieldCrestIcon,
  SignInGateIcon,
  SignOutGateIcon,
  SparkleStarIcon,
  TrashBinIcon,
  VitalityHeartIcon,
} from './FantasyIcons';
import { AccessibilitySettings } from '../game/constants';
import { FOUNTAIN_TIER_LABELS, PlayZone, computeFountainBonuses } from '../game/fountain';
import { CLASSES, ELEMENTS, Loadout } from '../game/loadout';
import {
  ARTIFACT_SETS,
  ARTIFACT_SLOTS,
  Artifact,
  ArtifactSlot,
  BuildPreset,
  Item,
  MATERIAL_INFO,
  MAX_RUNE_RANK,
  RpgState,
  RuneSocket,
  SKILL_RUNES,
  SLOT_LABEL,
  STAT_LABEL,
  StatBlock,
  StatKey,
  Weapon,
  activeSetBonuses,
  applyBuildPreset,
  artifactMain,
  autoEquipBest,
  awakenWeapon,
  bulkSalvageByRarity,
  empowerRune,
  equipItem,
  equippedItems,
  fmtStat,
  getDustReforgeCost,
  getRuneEmpowerCost,
  getRuneRank,
  isEquipped,
  itemLevelCost,
  itemLevelExpCost,
  itemMaxLevel,
  levelUpItem,
  reforgeArtifact,
  salvageArtifact,
  saveBuildPreset,
  unequipItem,
  unlockAndEquipRune,
  weaponAtk,
  weaponSub,
} from '../game/rpg';
import { BURSTS, SKILLS } from '../game/skills';
import { OfflineSaveState, RestoredSummary } from '../save/saveTypes';
import { ClassEmblem, ElementEmblem } from './GameEmblems';
import { ItemArtwork } from './ItemArtwork';
import { OfflineRecoveryPanel } from './OfflineRecoveryPanel';
import { SkillTreeGraph } from './SkillTreeGraph';
import { FadeTransition } from './Transitions';

export type { MenuTab, CharacterMenuProps } from './CharacterMenu.types';
import type { MenuTab } from './CharacterMenu.types';

interface Props {
  tab: MenuTab;
  onTab: (t: MenuTab) => void;
  onClose: () => void;
  rpg: RpgState;
  onRpg: (next: RpgState) => void;
  loadout: Loadout;
  onSelectLoadout: (next: Loadout) => void;
  activeZone: PlayZone;
  stats: StatBlock;
  energy: number;
  accessibility: AccessibilitySettings;
  onAccessibilityChange: (next: AccessibilitySettings) => void;
  bestScore: number;
  bestWave: number;
  onResetSave: () => void;
  offlineSaveState: OfflineSaveState;
  onOfflineStateRestored: (summary: RestoredSummary) => void;
  onDragRotate?: (dx: number) => void;
  userDisplayName: string | null;
  cloudSyncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  isSigningIn?: boolean;
  authError?: string | null;
  onDismissAuthError?: () => void;
  onSignInGoogle: () => void;
  onSignOut: () => void;
  onOpenFountain?: () => void;
  onPresetSaved?: (preset: BuildPreset) => void;
  lockedItemIds?: ReadonlySet<string>;
}

const stars = (n: number) => '★'.repeat(Math.max(0, Math.min(5, n)));

function weaponTypeSubLabel(w: Weapon): string {
  const lower = `${w.id} ${w.name}`.toLowerCase();
  if (lower.includes('bow')) return 'Recurve Bow';
  if (lower.includes('spear') || lower.includes('gae')) return 'Polearm';
  if (lower.includes('cutlass')) return 'Cutlass';
  if (lower.includes('staff') || lower.includes('tome')) return 'Catalyst Staff';
  if (lower.includes('dagger') || lower.includes('dirk')) return 'Twin Daggers';
  if (lower.includes('axe') || lower.includes('cleaver')) return 'Greataxe';
  if (lower.includes('broadsword') || lower.includes('caliburn')) return 'Broadsword';
  return 'Servant Armament';
}

function itemLines(i: Item): string[] {
  if (i.kind === 'weapon') {
    const sub = weaponSub(i);
    return [
      `Base ATK ${weaponAtk(i)} (Refinement R${i.awakeningRank ?? 1})`,
      `${STAT_LABEL[sub.stat]} ${fmtStat(sub.stat, sub.value)}`,
    ];
  }
  const m = artifactMain(i);
  return [
    `${STAT_LABEL[m.stat]} ${fmtStat(m.stat, m.value)}`,
    ...i.subs.map(
      (s) => `${STAT_LABEL[s.stat]} ${fmtStat(s.stat, s.value * (1 + 0.04 * i.level))}`
    ),
  ];
}

const ORBITAL_NODE_LAYOUT: Array<{
  slot: ArtifactSlot;
  shortLabel: string;
  positionClass: string;
}> = [
  { slot: 'feather', shortLabel: 'Plume', positionClass: 'left-[8%] top-[13%]' },
  { slot: 'goblet', shortLabel: 'Goblet', positionClass: 'left-[10%] bottom-[13%]' },
  { slot: 'sands', shortLabel: 'Sands', positionClass: 'left-1/2 top-[44%] -translate-x-1/2 -translate-y-1/2' },
  { slot: 'flower', shortLabel: 'Flower', positionClass: 'right-[8%] top-[13%]' },
  { slot: 'circlet', shortLabel: 'Circlet', positionClass: 'right-[10%] bottom-[13%]' },
];

const LEFT_NAV_TABS: Array<{ id: MenuTab; label: string }> = [
  { id: 'character', label: 'Character' },
  { id: 'weapon', label: 'Weapon' },
  { id: 'artifacts', label: 'Artifacts' },
  { id: 'runes', label: 'Runes' },
  { id: 'skills', label: 'Skill Tree' },
  { id: 'items', label: 'Items' },
];

export const CharacterMenu: React.FC<Props> = ({
  tab,
  onTab,
  onClose,
  rpg,
  onRpg,
  loadout,
  onSelectLoadout,
  activeZone,
  stats,
  energy,
  accessibility,
  onAccessibilityChange,
  bestScore,
  bestWave,
  onResetSave,
  offlineSaveState,
  onOfflineStateRestored,
  userDisplayName,
  cloudSyncStatus,
  isSigningIn = false,
  authError = null,
  onDismissAuthError,
  onSignInGoogle,
  onSignOut,
  onPresetSaved,
  lockedItemIds,
}) => {
  const [attrDetailsOpen, setAttrDetailsOpen] = useState(false);
  const [weaponView, setWeaponView] = useState<'showcase' | 'switch' | 'enhance'>('showcase');
  const [itemCategory, setItemCategory] = useState<'weapon' | 'artifact' | 'material'>('weapon');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<Record<string, boolean>>({});
  const [lockedSubIdx, setLockedSubIdx] = useState<number | null>(null);
  const [artifactView, setArtifactView] = useState<'summary' | 'slot'>('summary');
  const [activeArtifactSlot, setActiveArtifactSlot] = useState<ArtifactSlot>('flower');
  const [confirmReset, setConfirmReset] = useState(false);
  const [forgeNote, setForgeNote] = useState<string | null>(null);

  const inLobby = activeZone === 'park_lobby';
  const fountain = computeFountainBonuses(rpg.fountainRanks, rpg.fountainStatueLevel);
  const tierSubtitle =
    (FOUNTAIN_TIER_LABELS[fountain.visualTier] ?? '').split('·').pop()?.trim() || 'Dormant Basin';
  const cls = CLASSES[loadout.servantClass];
  const el = ELEMENTS[loadout.element];
  const skill = SKILLS[loadout.servantClass];
  const burst = BURSTS[loadout.servantClass];
  const { weapon, artifacts } = equippedItems(rpg);
  const sets = activeSetBonuses(rpg, loadout.element);

  const activeWeapon: Weapon | null =
    rpg.weapons.find((w) => w.id === selectedId) ?? weapon ?? rpg.weapons[0] ?? null;

  const selectedArtifact: Artifact | null =
    rpg.artifacts.find((a) => a.id === selectedId) ??
    artifacts.find((a) => a.slot === activeArtifactSlot) ??
    null;

  const artifactTotals = useMemo(() => {
    const totals: Record<StatKey, number> = {
      hp: 0,
      atk: 0,
      def: 0,
      hpPct: 0,
      atkPct: 0,
      defPct: 0,
      critRate: 0,
      critDmg: 0,
      er: 0,
      elemDmg: 0,
    };
    for (const art of artifacts) {
      const m = artifactMain(art);
      totals[m.stat] += m.value;
      for (const s of art.subs) {
        totals[s.stat] += s.value * (1 + 0.04 * art.level);
      }
    }
    return totals;
  }, [artifacts]);

  const primaryTealBtn =
    'inline-flex min-h-[28px] sm:min-h-[34px] items-center justify-center gap-1 rounded-full border border-[#0e7490] bg-[#0891b2] px-3 sm:px-4 py-1 text-[10px] sm:text-[11.5px] font-bold text-white shadow-sm transition hover:bg-[#0e7490] active:scale-95 disabled:border-[#c2b59b] disabled:bg-[#d5cab4] disabled:text-[#847660] whitespace-nowrap';

  const ivoryPillBtn =
    'inline-flex min-h-[26px] sm:min-h-[32px] items-center justify-center gap-1 rounded-full border border-[#b49d76] bg-[#faf6ee] px-2.5 sm:px-3.5 py-1 text-[10px] sm:text-[11px] font-bold text-[#3a3126] shadow-sm transition hover:bg-white active:scale-95 disabled:border-[#c2b59b] disabled:bg-[#d5cab4] disabled:text-[#847660] whitespace-nowrap';

  const switchMainTab = (nextTab: MenuTab) => {
    setConfirmReset(false);
    setForgeNote(null);
    setAttrDetailsOpen(false);
    setWeaponView('showcase');
    setArtifactView('summary');
    onTab(nextTab);
  };

  const inspectArtifactInSlotDrawer = (slot: ArtifactSlot, item?: Artifact) => {
    setActiveArtifactSlot(slot);
    setSelectedId(item?.id ?? null);
    setLockedSubIdx(null);
    setForgeNote(null);
    setArtifactView('slot');
  };

  const toggleFavorite = (id: string) => {
    setFavoriteIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const speedPct = Math.round(stats.moveSpeedMult * 100);
  const atkSpdPct = Math.round((1 / stats.attackSpeedMult) * 100);
  const statProgressBars = [
    {
      label: 'HP',
      valueText: `${stats.hp}`,
      pct: Math.min(100, Math.max(14, (stats.hp / 360) * 100)),
      icon: VitalityHeartIcon,
      iconClass: 'text-emerald-700',
      barClass: 'from-emerald-500 to-teal-400',
    },
    {
      label: 'ATK',
      valueText: `${stats.atk.toFixed(0)}`,
      pct: Math.min(100, Math.max(14, (stats.atk / 120) * 100)),
      icon: CombatSwordsIcon,
      iconClass: 'text-[#0891b2]',
      barClass: 'from-[#2dd4bf] to-[#06b6d4]',
    },
    {
      label: 'DEF',
      valueText: `${stats.def}`,
      pct: Math.min(100, Math.max(12, (stats.def / 60) * 100)),
      icon: ShieldCrestIcon,
      iconClass: 'text-[#0369a1]',
      barClass: 'from-sky-500 to-cyan-400',
    },
    {
      label: 'Move / Atk Spd',
      valueText: `${speedPct}% / ${atkSpdPct}%`,
      pct: Math.min(100, Math.max(25, ((speedPct + atkSpdPct) / 2 / 180) * 100)),
      icon: LightningSurgeIcon,
      iconClass: 'text-amber-700',
      barClass: 'from-amber-500 to-amber-300',
    },
    {
      label: 'Stamina',
      valueText: `${stats.maxStamina}`,
      pct: Math.min(100, Math.max(15, (stats.maxStamina / 150) * 100)),
      icon: LightningSurgeIcon,
      iconClass: 'text-teal-700',
      barClass: 'from-teal-500 to-cyan-400',
    },
  ];

  const isWeaponTab = tab === 'weapon' || tab === 'bag';
  const slotItems = rpg.artifacts.filter((a) => a.slot === activeArtifactSlot);

  return (
    <FadeTransition show className="contents">
      <div className="pointer-events-none fixed inset-0 z-50 flex select-none items-center justify-between modal-safe-inset">
        {/* Soft warm parchment edge scrims leaving the center 3D hero clear */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-30"
          style={{
            background:
              'linear-gradient(90deg, rgba(223,211,188,0.45) 0%, rgba(223,211,188,0.16) 20%, rgba(223,211,188,0.0) 38%, rgba(223,211,188,0.10) 56%, rgba(223,211,188,0.48) 100%)',
          }}
        />

        {/* Top-Left Element Medallion + Element / Class Header */}
        <div
          className="pointer-events-auto fixed z-50 flex items-center gap-2 sm:gap-2.5 rounded-full border border-[#bfa984]/85 bg-[#ede4d2]/95 pr-3 pl-1 py-1 shadow-md"
          style={{
            top: 'max(1.4dvh, env(safe-area-inset-top, 0px))',
            left: 'max(1.5vw, env(safe-area-inset-left, 0px))',
          }}
        >
          <span
            className="flex h-[clamp(26px,5.6dvh,34px)] w-[clamp(26px,5.6dvh,34px)] shrink-0 items-center justify-center rounded-full border border-[#bfa77c] bg-[#faf6ee] shadow-sm"
            style={{ color: el.color }}
          >
            <ElementEmblem element={loadout.element} className="h-[58%] w-[58%]" />
          </span>
          <div className="min-w-0">
            <div className="font-display truncate text-[clamp(11px,1.45vw,15px)] font-bold tracking-wide text-[#352c21]">
              <span>{el.name}</span>
              <span className="mx-1 text-[#8c7b64]">/</span>
              <span className="text-[#0369a1]">{cls.name}</span>
            </div>
          </div>
        </div>

        {/* Top-Right Compact Currency Strip + Settings + Close (X) */}
        <div
          className="pointer-events-auto fixed z-50 flex items-center gap-1.5 sm:gap-2"
          style={{
            top: 'max(1.4dvh, env(safe-area-inset-top, 0px))',
            right: 'max(1.5vw, env(safe-area-inset-right, 0px))',
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="hidden md:flex items-center gap-2 rounded-full border border-[#bfa984]/85 bg-[#ede4d2]/95 px-3 py-1 font-mono-num text-[11px] font-bold text-[#3a3126] shadow-sm">
            <span className="text-[#0369a1]">EXP {rpg.bankedExp.toLocaleString()}</span>
            <span className="text-[#a89a81]">·</span>
            <span className="text-amber-700">Shards {rpg.apoShards}</span>
            <span className="text-[#a89a81]">·</span>
            <span className="text-[#5c4f3d]">Ore {rpg.materials.ore}</span>
            <span className="text-[#a89a81]">·</span>
            <span className="text-violet-700">Dust {rpg.materials.aetherDust}</span>
          </div>

          <button
            type="button"
            aria-label="Settings & Cloud"
            onClick={() => switchMainTab(tab === 'settings' ? 'character' : 'settings')}
            className={`flex h-[clamp(30px,6.6dvh,38px)] w-[clamp(30px,6.6dvh,38px)] items-center justify-center rounded-full border shadow-md transition hover:scale-105 active:scale-95 ${
              tab === 'settings'
                ? 'border-[#0e7490] bg-[#0891b2] text-white'
                : 'border-[#bfb095] bg-[#f5efe2]/90 text-[#5c4f3d] hover:bg-white'
            }`}
          >
            <SettingsCogIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>

          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-[clamp(30px,6.6dvh,38px)] w-[clamp(30px,6.6dvh,38px)] items-center justify-center rounded-full border border-[#bfb095] bg-[#f5efe2]/95 text-[#5c4f3d] shadow-md transition hover:scale-105 hover:bg-white active:scale-95"
          >
            <CloseRuneIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Left Floating Navigation Tabs (6 main buttons) */}
        <nav
          aria-label="Character menu sections"
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto z-40 flex w-[clamp(108px,16.5vw,192px)] flex-col gap-[clamp(3px,1dvh,8px)] pl-1"
        >
          {LEFT_NAV_TABS.map((item) => {
            const active = tab === item.id || (item.id === 'weapon' && tab === 'bag');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => switchMainTab(item.id)}
                className={`group relative flex min-h-[clamp(28px,6dvh,38px)] w-full items-center gap-2 rounded-r-full px-2.5 py-1 text-left transition-all ${
                  active
                    ? 'border border-l-0 border-[#bfa77c] text-[#2e261c] shadow-sm'
                    : 'border border-l-0 border-[#cbbba0]/60 text-[#4a3e30] hover:text-[#2e261c]'
                }`}
                style={{
                  background: active
                    ? 'linear-gradient(90deg, rgba(250,246,238,0.96) 0%, rgba(237,228,210,0.88) 80%, rgba(223,211,188,0.6) 100%)'
                    : 'linear-gradient(90deg, rgba(233,223,204,0.82) 0%, rgba(223,211,188,0.62) 78%, rgba(223,211,188,0.18) 100%)',
                }}
              >
                <span
                  aria-hidden="true"
                  className={`shrink-0 text-[clamp(10px,1.25vw,13px)] leading-none transition-transform ${
                    active ? 'scale-110 text-[#0891b2]' : 'text-[#75654f] group-hover:text-[#0891b2]'
                  }`}
                >
                  {active ? '◈' : '◆'}
                </span>
                <span
                  className={`font-display min-w-0 tracking-wide whitespace-nowrap transition-all ${
                    active
                      ? 'text-[clamp(10.5px,1.35vw,13.5px)] font-extrabold'
                      : 'text-[clamp(9.5px,1.15vw,12px)] font-bold'
                  }`}
                >
                  {item.label}
                </span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute right-5 bottom-0 left-2.5 h-[2px] rounded-full bg-gradient-to-r from-[#0891b2] via-[#2dd4bf] to-transparent"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {tab === 'skills' ? (
          <SkillTreeGraph rpg={rpg} onRpg={onRpg} />
        ) : (
          <>
            {/* Center Open 3D Character Viewport + Floating Orbital Artifact Ring on ARTIFACTS */}
            <div className="relative h-[76dvh] flex-1 pointer-events-none">
              {tab === 'artifacts' && (
                <div className="pointer-events-none absolute inset-0 z-40">
                  <div
                    aria-hidden="true"
                    className="absolute top-1/2 left-1/2 h-[clamp(150px,42dvh,290px)] w-[clamp(150px,42dvh,290px)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#bfa77c]/55"
                  />
                  {ORBITAL_NODE_LAYOUT.map(({ slot, shortLabel, positionClass }) => {
                    const eqArt = artifacts.find((a) => a.slot === slot);
                    const isSelected = artifactView === 'slot' && activeArtifactSlot === slot;
                    return (
                      <button
                        key={slot}
                        type="button"
                        aria-label={SLOT_LABEL[slot]}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => inspectArtifactInSlotDrawer(slot, eqArt)}
                        className={`pointer-events-auto group absolute flex flex-col items-center gap-0.5 transition-transform hover:scale-105 active:scale-95 ${positionClass}`}
                      >
                        <div
                          className={`relative flex h-[clamp(36px,7.6dvh,54px)] w-[clamp(36px,7.6dvh,54px)] items-center justify-center rounded-full border-2 transition-all ${
                            isSelected
                              ? 'border-[#0891b2] bg-[#faf6ee] ring-2 ring-[#0891b2]/45 shadow-lg'
                              : eqArt
                              ? 'border-[#bfa77c] bg-[#f7f2e7]/92 shadow-md group-hover:border-[#0891b2]'
                              : 'border-[#cbbba0] bg-[#ede4d2]/85 shadow group-hover:border-[#0891b2]'
                          }`}
                        >
                          {eqArt ? (
                            <ItemArtwork
                              kind="artifact"
                              itemId={eqArt.id}
                              rarity={eqArt.rarity}
                              alt={eqArt.name}
                              sizeClass="h-[74%] w-[74%] rounded-full"
                            />
                          ) : (
                            <SparkleStarIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#8c7b64]" />
                          )}
                          <span className="font-mono-num absolute -bottom-1 rounded-full border border-[#bfa77c] bg-[#faf6ee] px-1 py-0 text-[8px] sm:text-[9px] font-bold text-[#352c21] shadow-sm">
                            {eqArt ? `+${eqArt.level}` : 'Empty'}
                          </span>
                        </div>
                        <span className="max-w-[78px] truncate rounded-full bg-[#ede4d2]/90 px-1.5 py-0.2 text-[9px] sm:text-[10px] font-bold text-[#352c21] shadow-sm">
                          {eqArt ? eqArt.name : shortLabel}
                        </span>
                        {eqArt && (
                          <span className="rounded-full bg-[#ede4d2]/90 px-1 py-0 text-[8px] sm:text-[8.5px] leading-tight tracking-tight text-amber-600 shadow-sm">
                            {stars(eqArt.rarity)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right-Hand Floating Fountain-Palette Panel (Mobile-Compact Sizing) */}
            <aside
              onPointerDown={(e) => e.stopPropagation()}
              className="pointer-events-auto z-40 mt-[clamp(28px,6.5dvh,42px)] flex max-h-[82dvh] w-[clamp(206px,45vw,340px)] sm:w-[clamp(248px,37vw,372px)] flex-col overflow-hidden rounded-xl sm:rounded-2xl border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/92 via-[#e9dfcc]/92 to-[#dfd3bc]/90 text-[#3a3126] shadow-[-16px_0_48px_rgba(0,0,0,0.45)]"
            >
              {!inLobby && (isWeaponTab || tab === 'artifacts' || tab === 'runes') && (
                <div className="flex items-center gap-1.5 border-b border-[#38bdf8]/60 bg-[#e0f2fe]/95 px-2.5 sm:px-3.5 py-1 text-[9.5px] sm:text-[10.5px] font-semibold text-[#0c4a6e]">
                  <PadlockLockedIcon className="h-3 w-3 shrink-0 text-[#0891b2]" />
                  <span className="truncate">Forge &amp; Rune upgrades unlock at Kidapawan Park.</span>
                </div>
              )}

              <div className="flex-1 overflow-y-auto px-2.5 py-2 sm:px-4 sm:py-3.5">
                {/* ============================================================== */}
                {/* TAB 1: CHARACTER (ATTRIBUTES)                                  */}
                {/* ============================================================== */}
                {tab === 'character' && !attrDetailsOpen && (
                  <div className="flex flex-col gap-2.5 sm:gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className="flex h-7 w-7 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full border border-[#bfa77c] bg-[#faf6ee] shadow-sm"
                          style={{ color: el.color }}
                        >
                          <ClassEmblem servantClass={loadout.servantClass} className="h-3.5 w-3.5 sm:h-4.5 sm:w-4.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <h2 className="font-display truncate text-xs sm:text-[15px] font-bold tracking-wider text-[#352c21] uppercase">
                            {cls.name} · {el.name}
                          </h2>
                          <p className="truncate text-[10px] sm:text-[11px] text-[#6e5f4b]">
                            {cls.role} · {el.affinity}
                          </p>
                        </div>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 border-b border-[#cbbba0] pb-1.5 text-[10px] sm:text-[11px]">
                        <span className="text-[#0369a1] font-semibold truncate">
                          Statue Lv.{fountain.statueLevel} · T{fountain.visualTier} · {tierSubtitle}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-num font-bold text-[#352c21]">MR {rpg.masteryRank}</span>
                          <span className="text-amber-600 tracking-tight text-[10px]">
                            ★★★★★
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5 sm:space-y-2">
                      {statProgressBars.map((bar) => {
                        const Icon = bar.icon;
                        return (
                          <div key={bar.label} className="space-y-0.5">
                            <div className="flex items-center justify-between text-[10px] sm:text-[11px]">
                              <span className="flex items-center gap-1 font-semibold text-[#4a3e30]">
                                <Icon className={`h-3 w-3 ${bar.iconClass}`} />
                                <span>{bar.label}</span>
                              </span>
                              <span className="font-mono-num font-bold text-[#352c21]">{bar.valueText}</span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-[#c9bda5] shadow-inner">
                              <div
                                className={`h-full rounded-full bg-gradient-to-r ${bar.barClass} transition-all duration-300`}
                                style={{ width: `${bar.pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { k: 'CRIT Rate', v: `${(stats.critRate * 100).toFixed(1)}%` },
                        { k: 'CRIT DMG', v: `${((1 + stats.critDmg) * 100).toFixed(0)}%` },
                        { k: 'DMG Bonus', v: `${(stats.elemDmg * 100).toFixed(1)}%` },
                        { k: 'Stamina', v: `${stats.maxStamina}` },
                        { k: 'Burst', v: `${Math.round(energy * 100)}%` },
                        { k: 'Stamina Regen', v: `${(stats.staminaRegenMult * 100).toFixed(0)}%` },
                      ].map((item) => (
                        <div
                          key={item.k}
                          className="flex items-center justify-between rounded-full border border-[#d6c9b2] bg-[#f7f2e7]/90 px-2 py-1 text-[9.5px] sm:text-[10.5px]"
                        >
                          <span className="text-[#6b5c48] truncate">{item.k}</span>
                          <span className="font-mono-num font-bold text-[#0369a1]">{item.v}</span>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-1.5 border-t border-[#cbbba0] pt-2 text-[10px] sm:text-[11px] leading-snug text-[#4c4031]">
                      <p>
                        <strong className="font-bold text-[#352c21]">Skill – {skill.name}</strong>{' '}
                        <span className="font-mono-num text-[#73644f]">({skill.cd}s)</span>: {skill.desc}
                      </p>
                      <p>
                        <strong className="font-bold text-[#352c21]">
                          Burst – {burst.name.replace('Noble Phantasm: ', '')}
                        </strong>
                        : {burst.desc}
                      </p>
                    </div>
                  </div>
                )}

                {/* CHARACTER -> Details Drawer */}
                {tab === 'character' && attrDetailsOpen && (
                  <div className="flex flex-col gap-2.5">
                    <div className="flex items-center justify-between border-b border-[#cbbba0] pb-1.5">
                      <button
                        type="button"
                        onClick={() => setAttrDetailsOpen(false)}
                        className="inline-flex items-center gap-1 text-[10.5px] sm:text-xs font-semibold text-[#5c4f3d] hover:text-[#2e261c]"
                      >
                        <ChevronLeftIcon className="h-3.5 w-3.5" />
                        <span>Back</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRpg(autoEquipBest(rpg, loadout))}
                        className="inline-flex items-center gap-1 text-[10.5px] sm:text-xs font-bold text-[#0891b2] hover:text-[#0e7490]"
                      >
                        <SparkleStarIcon className="h-3 w-3" />
                        <span>Auto-Equip Best</span>
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-[10px] sm:text-[11px] text-[#0369a1]">
                      <span>Blessings: {fountain.totalRanks} (+{fountain.harmonyPct}% Harmony)</span>
                      <span className="font-mono-num font-bold text-amber-700">MR {rpg.masteryRank}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (weapon) setSelectedId(weapon.id);
                        onTab('weapon');
                        setWeaponView('showcase');
                      }}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#d6c9b2] bg-[#f7f2e7]/90 px-2.5 py-1.5 text-left text-[10.5px] sm:text-xs hover:bg-[#faf6ee]"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <ItemArtwork
                          kind="weapon"
                          itemId={weapon?.id}
                          rarity={weapon?.rarity}
                          alt={weapon ? weapon.name : 'Weapon slot'}
                          sizeClass="h-7 w-7 sm:h-8 sm:w-8"
                        />
                        <span className="min-w-0 truncate">
                          <b className="block truncate text-[#352c21]">{weapon ? weapon.name : 'No weapon'}</b>
                          {weapon && (
                            <span className="text-[10px] text-amber-700">
                              {stars(weapon.rarity)} Lv.{weapon.level} · R{weapon.awakeningRank ?? 1}
                            </span>
                          )}
                        </span>
                      </div>
                      <span className="font-mono-num shrink-0 font-bold text-[#0369a1]">
                        {weapon ? `ATK ${weaponAtk(weapon)}` : 'Equip'}
                      </span>
                    </button>

                    <div className="space-y-1">
                      {ARTIFACT_SLOTS.map((slot) => {
                        const a = artifacts.find((x) => x.slot === slot);
                        return (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => {
                              onTab('artifacts');
                              inspectArtifactInSlotDrawer(slot, a);
                            }}
                            className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#d6c9b2] bg-[#f7f2e7]/90 px-2.5 py-1.5 text-left text-[10.5px] sm:text-xs hover:bg-[#faf6ee]"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <ItemArtwork
                                kind="artifact"
                                itemId={a?.id}
                                rarity={a?.rarity}
                                alt={a ? a.name : SLOT_LABEL[slot]}
                                sizeClass="h-6 w-6 sm:h-7 sm:w-7"
                              />
                              <div className="min-w-0">
                                <div className="text-[9px] text-[#75654f]">{SLOT_LABEL[slot]}</div>
                                <div className="truncate font-semibold text-[#352c21]">{a ? a.name : 'Empty'}</div>
                                {a && (
                                  <div className="truncate text-[9.5px] text-amber-700">
                                    {stars(a.rarity)}{' '}
                                    <span className="text-[#6b5c48]">
                                      {ARTIFACT_SETS[a.setId]?.name ?? a.setId}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                            <span className="font-mono-num shrink-0 font-bold text-[#5c4f3d]">
                              {a ? `+${a.level}` : '—'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ============================================================== */}
                {/* TAB 2: WEAPON                                                  */}
                {/* ============================================================== */}
                {isWeaponTab && (
                  <div className="flex flex-col gap-2 sm:gap-2.5">
                    {forgeNote && (
                      <div className="rounded-lg border border-[#38bdf8]/60 bg-[#e0f2fe]/95 px-2.5 py-1.5 text-[10px] sm:text-[11px] font-semibold text-[#0c4a6e]">
                        {forgeNote}
                      </div>
                    )}

                    {weaponView === 'showcase' && activeWeapon && (
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h2 className="font-display text-balance text-[13px] sm:text-base leading-tight font-bold text-[#352c21]">
                              {activeWeapon.name}
                            </h2>
                            <p className="mt-0.5 text-[10px] sm:text-[11px] font-medium text-[#6b5c48]">
                              {weaponTypeSubLabel(activeWeapon)}
                              {isEquipped(rpg, activeWeapon.id) && (
                                <span className="ml-1.5 font-bold text-emerald-700">· Equipped</span>
                              )}
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label={favoriteIds[activeWeapon.id] ? 'Unlock weapon' : 'Lock weapon'}
                            onClick={() => toggleFavorite(activeWeapon.id)}
                            className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full border border-[#bfb095] bg-[#f5efe2]/85 text-[#5c4f3d] transition hover:bg-white"
                          >
                            {favoriteIds[activeWeapon.id] || lockedItemIds?.has(activeWeapon.id) ? (
                              <PadlockLockedIcon className="h-3.5 w-3.5 text-amber-700" />
                            ) : (
                              <PadlockUnlockedIcon className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>

                        {lockedItemIds?.has(activeWeapon.id) && (
                          <div className="flex items-center gap-1 text-[10px] font-semibold text-amber-800">
                            <PadlockLockedIcon className="h-3 w-3" />
                            <span>Locked in active 1v1 PvP wager</span>
                          </div>
                        )}

                        {(() => {
                          const sub = weaponSub(activeWeapon);
                          const rank = activeWeapon.awakeningRank ?? 1;
                          const litPips = Math.min(6, Math.max(1, rank + (activeWeapon.level >= 15 ? 1 : 0)));
                          return (
                            <>
                              <div className="grid grid-cols-2 gap-2 rounded-lg border border-[#d6c9b2] bg-[#f7f2e7]/90 px-2.5 py-2">
                                <div>
                                  <div className="text-[9.5px] sm:text-[10.5px] font-semibold text-[#6b5c48]">
                                    Base ATK
                                  </div>
                                  <div className="font-mono-num mt-0.5 text-base sm:text-[22px] leading-none font-extrabold text-[#0369a1]">
                                    {weaponAtk(activeWeapon)}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[9.5px] sm:text-[10.5px] font-semibold text-[#6b5c48] truncate">
                                    {STAT_LABEL[sub.stat]}
                                  </div>
                                  <div className="font-mono-num mt-0.5 text-base sm:text-[22px] leading-none font-extrabold text-[#0369a1]">
                                    {fmtStat(sub.stat, sub.value)}
                                  </div>
                                </div>
                              </div>

                              <div className="space-y-1 border-b border-[#cbbba0] pb-2">
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <span className="text-xs sm:text-sm tracking-wide text-amber-600">
                                    {stars(activeWeapon.rarity)}
                                  </span>
                                  <span className="font-mono-num rounded-full border border-[#cbbba0] bg-[#ebe2cf] px-2 py-0.5 text-[10px] sm:text-[11px] font-bold text-[#352c21]">
                                    Lv.{activeWeapon.level}/{itemMaxLevel(activeWeapon)}
                                  </span>
                                </div>

                                <div className="flex items-center justify-between gap-1.5">
                                  <div className="flex items-center gap-1" aria-label="Ascension pips">
                                    {Array.from({ length: 6 }).map((_, idx) => (
                                      <span
                                        key={idx}
                                        className={`text-[11px] sm:text-xs leading-none ${
                                          idx < litPips ? 'text-amber-600' : 'text-[#c2b59b]'
                                        }`}
                                      >
                                        ✦
                                      </span>
                                    ))}
                                  </div>
                                  <span className="text-[10px] sm:text-[11px] font-bold text-amber-700">
                                    Refinement R{rank}
                                  </span>
                                </div>
                              </div>

                              <div className="max-h-[15dvh] overflow-y-auto rounded-lg border border-[#cbbba0] bg-[#e5dac4]/70 px-2.5 py-2 text-[10px] sm:text-[11px] leading-snug">
                                <div className="mb-0.5 font-bold text-[#352c21]">
                                  Passive · Sovereign Edge
                                </div>
                                <p className="text-[#4c4031]">{activeWeapon.desc}</p>
                                <p className="mt-1 text-[9.5px] sm:text-[10px] text-[#6b5c48]">
                                  R{rank}: +{((rank - 1) * 14)}% base ATK, +{((rank - 1) * 10)}% sub-stat.
                                </p>
                              </div>
                            </>
                          );
                        })()}

                        <div className="flex items-center justify-end gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => setWeaponView('switch')}
                            className={ivoryPillBtn}
                          >
                            Switch
                          </button>
                          <button
                            type="button"
                            onClick={() => setWeaponView('enhance')}
                            className={primaryTealBtn}
                          >
                            Enhance
                          </button>
                        </div>
                      </>
                    )}

                    {/* WEAPON -> Switch Weapon Drawer */}
                    {weaponView === 'switch' && (
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center justify-between border-b border-[#cbbba0] pb-1.5">
                          <button
                            type="button"
                            onClick={() => setWeaponView('showcase')}
                            className="inline-flex items-center gap-1 text-[10.5px] sm:text-xs font-semibold text-[#5c4f3d] hover:text-[#2e261c]"
                          >
                            <ChevronLeftIcon className="h-3.5 w-3.5" />
                            <span>Back</span>
                          </button>
                          <span className="text-[10.5px] sm:text-xs font-bold text-[#352c21]">
                            Weapons ({rpg.weapons.length})
                          </span>
                        </div>

                        <div className="space-y-1.5 max-h-[54dvh] overflow-y-auto pr-0.5">
                          {rpg.weapons.map((w) => {
                            const eq = rpg.equippedWeapon === w.id;
                            const isLocked = lockedItemIds?.has(w.id);
                            return (
                              <div
                                key={w.id}
                                onClick={() => setSelectedId(w.id)}
                                className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border p-1.5 sm:p-2 text-[10.5px] sm:text-xs transition ${
                                  activeWeapon?.id === w.id
                                    ? 'border-[#0891b2] bg-[#faf6ee] shadow-sm'
                                    : 'border-[#d6c9b2] bg-[#f7f2e7]/90 hover:bg-[#faf6ee]'
                                }`}
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <ItemArtwork
                                    kind="weapon"
                                    itemId={w.id}
                                    rarity={w.rarity}
                                    alt={w.name}
                                    sizeClass="h-7 w-7 sm:h-9 sm:w-9"
                                  />
                                  <div className="min-w-0">
                                    <div className="truncate font-bold text-[#352c21]">{w.name}</div>
                                    <div className="text-[9.5px] sm:text-[10.5px] text-amber-700">
                                      {stars(w.rarity)}{' '}
                                      <span className="text-[#6b5c48]">
                                        Lv.{w.level} · R{w.awakeningRank ?? 1} · ATK {weaponAtk(w)}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                                {isLocked ? (
                                  <span className="text-[9.5px] font-bold text-amber-700 shrink-0">PvP Lock</span>
                                ) : eq ? (
                                  <span className="text-[10px] font-bold text-emerald-700 shrink-0">Equipped</span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedId(w.id);
                                      onRpg(equipItem(rpg, w.id));
                                      setForgeNote(`Equipped ${w.name}.`);
                                    }}
                                    className="rounded-full border border-[#0e7490] bg-[#0891b2] px-2.5 py-0.5 text-[10px] font-bold text-white hover:bg-[#0e7490] shrink-0"
                                  >
                                    Equip
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* WEAPON -> Enhance & Awaken Drawer */}
                    {weaponView === 'enhance' && activeWeapon && (
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center justify-between border-b border-[#cbbba0] pb-1.5">
                          <button
                            type="button"
                            onClick={() => setWeaponView('showcase')}
                            className="inline-flex items-center gap-1 text-[10.5px] sm:text-xs font-semibold text-[#5c4f3d] hover:text-[#2e261c]"
                          >
                            <ChevronLeftIcon className="h-3.5 w-3.5" />
                            <span>Back</span>
                          </button>
                          <span className="font-mono-num text-[10px] sm:text-[11px] font-bold text-[#0369a1]">
                            EXP {rpg.bankedExp.toLocaleString()} · Ore {rpg.materials.ore} · Shard {rpg.materials.awakeningShard}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <ItemArtwork
                            kind="weapon"
                            itemId={activeWeapon.id}
                            rarity={activeWeapon.rarity}
                            alt={activeWeapon.name}
                            sizeClass="h-9 w-9 sm:h-11 sm:w-11"
                          />
                          <div className="min-w-0">
                            <div className="truncate font-display text-xs sm:text-sm font-bold text-[#352c21]">
                              {activeWeapon.name}
                            </div>
                            <div className="text-[10px] sm:text-[11px] font-semibold text-amber-700">
                              {stars(activeWeapon.rarity)} Lv.{activeWeapon.level}/{itemMaxLevel(activeWeapon)} · R{activeWeapon.awakeningRank ?? 1}
                            </div>
                          </div>
                        </div>

                        <div className="space-y-0.5 rounded-lg border border-[#d6c9b2] bg-[#f7f2e7]/90 p-2 text-[10px] sm:text-[11px]">
                          {itemLines(activeWeapon).map((line) => (
                            <div key={line} className="font-semibold text-[#352c21]">
                              {line}
                            </div>
                          ))}
                        </div>

                        {lockedItemIds?.has(activeWeapon.id) ? (
                          <div className="flex items-center justify-center gap-1 rounded-lg border border-amber-500/50 bg-amber-50 px-2.5 py-1.5 text-[10px] font-bold text-amber-800">
                            <PadlockLockedIcon className="h-3 w-3" />
                            <span>LOCKED IN ACTIVE 1V1 PVP WAGER</span>
                          </div>
                        ) : (() => {
                          const oreCost = itemLevelCost(activeWeapon);
                          const expCost = itemLevelExpCost(activeWeapon);
                          const isMaxed = activeWeapon.level >= itemMaxLevel(activeWeapon);
                          const lackOre = rpg.materials.ore < oreCost;
                          const lackExp = rpg.bankedExp < expCost;
                          return (
                            <div className="flex flex-col gap-1.5">
                              {!isEquipped(rpg, activeWeapon.id) && (
                                <button
                                  type="button"
                                  onClick={() => onRpg(equipItem(rpg, activeWeapon.id))}
                                  className={ivoryPillBtn}
                                >
                                  Equip {activeWeapon.name}
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={!inLobby || isMaxed || lackOre || lackExp}
                                onClick={() => {
                                  const n = levelUpItem(rpg, activeWeapon.id, activeZone);
                                  if (n) {
                                    onRpg(n);
                                    setForgeNote(`Reinforced ${activeWeapon.name} to Lv.${activeWeapon.level + 1}!`);
                                  }
                                }}
                                className={primaryTealBtn}
                              >
                                {!inLobby
                                  ? 'Park Only: Level Up'
                                  : isMaxed
                                  ? 'Max Weapon Level'
                                  : `Reinforce (${oreCost} Ore + ${expCost} EXP)`}
                              </button>
                              {inLobby && !isMaxed && (lackOre || lackExp) && (
                                <div className="text-center font-mono-num text-[9.5px] font-semibold text-red-700">
                                  {lackOre && lackExp
                                    ? `Need ${oreCost - rpg.materials.ore} Ore & ${expCost - rpg.bankedExp} EXP`
                                    : lackOre
                                    ? `Need ${oreCost - rpg.materials.ore} more Ore`
                                    : `Need ${expCost - rpg.bankedExp} more EXP`}
                                </div>
                              )}
                            <button
                              type="button"
                              disabled={
                                !inLobby ||
                                (activeWeapon.awakeningRank ?? 1) >= 5 ||
                                rpg.materials.awakeningShard < (activeWeapon.awakeningRank ?? 1) ||
                                rpg.materials.ore < (activeWeapon.awakeningRank ?? 1) * 4
                              }
                              onClick={() => {
                                const n = awakenWeapon(rpg, activeWeapon.id, activeZone);
                                if (n) {
                                  onRpg(n);
                                  setForgeNote(
                                    `Awakened ${activeWeapon.name} to Rank ${(activeWeapon.awakeningRank ?? 1) + 1}!`
                                  );
                                }
                              }}
                              className={ivoryPillBtn}
                            >
                              <FlameEssenceIcon className="h-3 w-3 shrink-0 text-amber-700" />
                              <span className="truncate">
                                {(activeWeapon.awakeningRank ?? 1) >= 5
                                  ? 'Max Refinement (R5)'
                                  : `Awaken R${(activeWeapon.awakeningRank ?? 1) + 1} (${activeWeapon.awakeningRank ?? 1} Shard, ${(activeWeapon.awakeningRank ?? 1) * 4} Ore)`}
                              </span>
                            </button>
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                )}

                {/* ============================================================== */}
                {/* TAB 3: ARTIFACTS                                               */}
                {/* ============================================================== */}
                {tab === 'artifacts' && (
                  <div className="flex flex-col gap-2 sm:gap-2.5">
                    {forgeNote && (
                      <div className="rounded-lg border border-[#38bdf8]/60 bg-[#e0f2fe]/95 px-2.5 py-1.5 text-[10px] sm:text-[11px] font-semibold text-[#0c4a6e]">
                        {forgeNote}
                      </div>
                    )}

                    {artifactView === 'summary' && (
                      <>
                        <div className="flex items-center justify-between gap-2 border-b border-[#cbbba0] pb-1.5">
                          <div>
                            <h2 className="font-display text-xs sm:text-sm font-bold tracking-wide text-[#352c21]">
                              Equipped Artifact Bonus
                            </h2>
                            <p className="text-[9.5px] sm:text-[10.5px] text-[#6b5c48]">
                              {artifacts.length}/5 Orbital Slots Attuned
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-[#d6c9b2] bg-[#f7f2e7]/90 p-2 text-[10px] sm:text-[11px]">
                          <div className="flex items-center justify-between gap-1">
                            <span className="flex items-center gap-1 text-[#5c4f3d]">
                              <VitalityHeartIcon className="h-3 w-3 text-emerald-700 shrink-0" />
                              <span>+HP</span>
                            </span>
                            <span className="font-mono-num font-bold text-[#0369a1]">
                              +{Math.round(artifactTotals.hp)}
                              {artifactTotals.hpPct > 0 ? ` (+${(artifactTotals.hpPct * 100).toFixed(0)}%)` : ''}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="flex items-center gap-1 text-[#5c4f3d]">
                              <CombatSwordsIcon className="h-3 w-3 text-[#0891b2] shrink-0" />
                              <span>+ATK</span>
                            </span>
                            <span className="font-mono-num font-bold text-[#0369a1]">
                              +{Math.round(artifactTotals.atk)}
                              {artifactTotals.atkPct > 0 ? ` (+${(artifactTotals.atkPct * 100).toFixed(0)}%)` : ''}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="flex items-center gap-1 text-[#5c4f3d]">
                              <ShieldCrestIcon className="h-3 w-3 text-[#0369a1] shrink-0" />
                              <span>+DEF</span>
                            </span>
                            <span className="font-mono-num font-bold text-[#0369a1]">
                              +{Math.round(artifactTotals.def)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="flex items-center gap-1 text-[#5c4f3d]">
                              <LightningSurgeIcon className="h-3 w-3 text-amber-700 shrink-0" />
                              <span>+DMG</span>
                            </span>
                            <span className="font-mono-num font-bold text-[#0369a1]">
                              +{(artifactTotals.elemDmg * 100).toFixed(1)}%
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1.5 border-t border-[#cbbba0] pt-2">
                          <div className="text-[10px] sm:text-[11px] font-bold tracking-wider text-emerald-700 uppercase">
                            Set Bonus
                          </div>
                          {sets.length === 0 ? (
                            <p className="text-[10px] sm:text-[11px] text-[#6b5c48]">
                              Tap an orbital slot around your hero to equip matching artifact sets.
                            </p>
                          ) : (
                            sets.map((b) => (
                              <div key={b.set.id} className="space-y-0.5 text-[10px] sm:text-[11px]">
                                <div className="font-display text-xs font-bold text-[#352c21]">
                                  {b.set.name}{' '}
                                  <span className="font-mono-num text-[10px] font-semibold text-[#6b5c48]">
                                    ({b.pieces}-Piece)
                                  </span>
                                </div>
                                {b.text.length === 0 ? (
                                  <div className="text-[9.5px] text-[#73644f]">
                                    Equip {2 - b.pieces} more piece for 2-Piece Bonus ({b.set.twoDesc})
                                  </div>
                                ) : (
                                  b.text.map((line) => (
                                    <div key={line} className="flex items-start gap-1 text-emerald-700 font-medium">
                                      <CheckSealIcon className="mt-0.5 h-3 w-3 shrink-0" />
                                      <span>{line}</span>
                                    </div>
                                  ))
                                )}
                              </div>
                            ))
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              onRpg(autoEquipBest(rpg, loadout));
                              setForgeNote('Equipped optimal Weapon & Artifacts.');
                            }}
                            className={primaryTealBtn}
                          >
                            <SparkleStarIcon className="h-3 w-3" />
                            <span>Auto-Equip Best</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              inspectArtifactInSlotDrawer('sands', artifacts.find((a) => a.slot === 'sands'))
                            }
                            className={ivoryPillBtn}
                          >
                            Switch
                          </button>
                        </div>
                      </>
                    )}

                    {/* ARTIFACTS -> Slot Picker & Reforge Drawer */}
                    {artifactView === 'slot' && (
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center justify-between border-b border-[#cbbba0] pb-1.5">
                          <button
                            type="button"
                            onClick={() => setArtifactView('summary')}
                            className="inline-flex items-center gap-1 text-[10.5px] sm:text-xs font-semibold text-[#5c4f3d] hover:text-[#2e261c]"
                          >
                            <ChevronLeftIcon className="h-3.5 w-3.5" />
                            <span>Back</span>
                          </button>
                          <span className="text-[10.5px] sm:text-xs font-bold text-[#0369a1]">
                            {SLOT_LABEL[activeArtifactSlot]}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1">
                          {ARTIFACT_SLOTS.map((slot) => (
                            <button
                              key={slot}
                              type="button"
                              onClick={() => {
                                const eq = artifacts.find((a) => a.slot === slot);
                                inspectArtifactInSlotDrawer(slot, eq);
                              }}
                              className={`rounded-full px-2 py-0.5 text-[9.5px] sm:text-[10px] font-bold capitalize transition ${
                                activeArtifactSlot === slot
                                  ? 'border border-[#0891b2] bg-[#0891b2] text-white'
                                  : 'border border-[#cbbba0] bg-[#f7f2e7]/85 text-[#5c4f3d] hover:bg-[#faf6ee]'
                              }`}
                            >
                              {slot}
                            </button>
                          ))}
                        </div>

                        <div className="max-h-[24dvh] space-y-1.5 overflow-y-auto pr-0.5">
                          {slotItems.length === 0 ? (
                            <p className="text-[10px] text-[#73644f]">No artifacts in this slot yet.</p>
                          ) : (
                            slotItems.map((a) => {
                              const eq = rpg.equippedArtifacts[activeArtifactSlot] === a.id;
                              return (
                                <div
                                  key={a.id}
                                  onClick={() => {
                                    setSelectedId(a.id);
                                    setLockedSubIdx(null);
                                  }}
                                  className={`flex cursor-pointer items-center justify-between gap-1.5 rounded-lg border p-1.5 text-[10px] sm:text-[11px] transition ${
                                    selectedArtifact?.id === a.id
                                      ? 'border-[#0891b2] bg-[#faf6ee] shadow-sm'
                                      : 'border-[#d6c9b2] bg-[#f7f2e7]/90 hover:bg-[#faf6ee]'
                                  }`}
                                >
                                  <div className="flex min-w-0 items-center gap-1.5">
                                    <ItemArtwork
                                      kind="artifact"
                                      itemId={a.id}
                                      rarity={a.rarity}
                                      alt={a.name}
                                      sizeClass="h-7 w-7 sm:h-8 sm:w-8"
                                    />
                                    <div className="min-w-0">
                                      <div className="truncate font-bold text-[#352c21]">{a.name}</div>
                                      <div className="truncate text-[9.5px] text-amber-700">
                                        {stars(a.rarity)}{' '}
                                        <span className="text-[#6b5c48]">
                                          {ARTIFACT_SETS[a.setId]?.name ?? a.setId} · +{a.level} ·{' '}
                                          {STAT_LABEL[artifactMain(a).stat]}{' '}
                                          {fmtStat(artifactMain(a).stat, artifactMain(a).value)}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                  {eq ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onRpg(unequipItem(rpg, a.id));
                                      }}
                                      className="rounded-full border border-[#b49d76] bg-[#faf6ee] px-2 py-0.5 text-[9.5px] font-semibold text-[#3a3126] hover:bg-white shrink-0"
                                    >
                                      Unequip
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedId(a.id);
                                        onRpg(equipItem(rpg, a.id));
                                      }}
                                      className="rounded-full border border-[#0e7490] bg-[#0891b2] px-2 py-0.5 text-[9.5px] font-bold text-white hover:bg-[#0e7490] shrink-0"
                                    >
                                      Equip
                                    </button>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>

                        {selectedArtifact && selectedArtifact.slot === activeArtifactSlot && (
                          <div className="space-y-1.5 rounded-lg border border-[#d6c9b2] bg-[#f7f2e7]/90 p-2 text-[10px] sm:text-[11px]">
                            <div className="flex items-center justify-between gap-1">
                              <span className="truncate font-bold text-[#352c21]">{selectedArtifact.name}</span>
                              <span className="font-mono-num shrink-0 font-bold text-amber-700">
                                Lv.{selectedArtifact.level}/{itemMaxLevel(selectedArtifact)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-1.5 text-[10px]">
                              <span className="tracking-wide text-amber-600">{stars(selectedArtifact.rarity)}</span>
                              <span className="truncate text-[#6b5c48]">
                                {ARTIFACT_SETS[selectedArtifact.setId]?.name ?? selectedArtifact.setId}
                              </span>
                            </div>
                            <ul className="space-y-0.5 text-[#4a3e30]">
                              {itemLines(selectedArtifact).map((line, idx) => {
                                const subIndex = idx - 1;
                                const isSub = subIndex >= 0;
                                const isLocked = isSub && lockedSubIdx === subIndex;
                                return (
                                  <li key={`${idx}-${line}`} className="flex items-center justify-between gap-1.5">
                                    <span className="truncate">{line}</span>
                                    {isSub && (
                                      <button
                                        type="button"
                                        onClick={() => setLockedSubIdx(isLocked ? null : subIndex)}
                                        className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold shrink-0 ${
                                          isLocked
                                            ? 'bg-[#0891b2] text-white'
                                            : 'border border-[#cbbba0] bg-[#faf6ee] text-[#5c4f3d]'
                                        }`}
                                      >
                                        {isLocked ? 'Locked' : 'Lock'}
                                      </button>
                                    )}
                                  </li>
                                );
                              })}
                            </ul>

                            {lockedItemIds?.has(selectedArtifact.id) ? (
                              <div className="text-center font-bold text-amber-800">
                                LOCKED IN ACTIVE 1V1 PVP WAGER
                              </div>
                            ) : (() => {
                              const oreCost = itemLevelCost(selectedArtifact);
                              const expCost = itemLevelExpCost(selectedArtifact);
                              const isMaxed = selectedArtifact.level >= itemMaxLevel(selectedArtifact);
                              const lackOre = rpg.materials.ore < oreCost;
                              const lackExp = rpg.bankedExp < expCost;
                              const hasValidLock =
                                lockedSubIdx !== null && Boolean(selectedArtifact.subs[lockedSubIdx]);
                              const dustReforgeCost = getDustReforgeCost(hasValidLock ? lockedSubIdx : null);
                              return (
                                <div className="space-y-1.5 pt-0.5">
                                  <div className="flex flex-wrap items-center justify-between gap-1 border-t border-[#e3d8c4] pt-1 font-mono-num text-[9.5px] font-semibold text-[#5c4f3d]">
                                    <span>EXP {rpg.bankedExp.toLocaleString()}</span>
                                    <span>Ore {rpg.materials.ore}</span>
                                    <span className="text-violet-700">
                                      Core {rpg.materials.reforgeCore} · Dust {rpg.materials.aetherDust}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    <button
                                      type="button"
                                      disabled={!inLobby || isMaxed || lackOre || lackExp}
                                      onClick={() => {
                                        const n = levelUpItem(rpg, selectedArtifact.id, activeZone);
                                        if (n) {
                                          onRpg(n);
                                          setForgeNote(`Reinforced ${selectedArtifact.name}!`);
                                        }
                                      }}
                                      className={primaryTealBtn}
                                    >
                                      {!inLobby
                                        ? 'Park Only'
                                        : isMaxed
                                        ? 'Max Level'
                                        : `Reinforce (${oreCost} Ore + ${expCost} EXP)`}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={
                                        !inLobby ||
                                        rpg.materials.reforgeCore < 1 ||
                                        rpg.materials.aetherDust < 8
                                      }
                                      onClick={() => {
                                        const n = reforgeArtifact(rpg, selectedArtifact.id, lockedSubIdx, activeZone);
                                        if (n) {
                                          onRpg(n);
                                          setForgeNote('Reforged Artifact sub-stats.');
                                        }
                                      }}
                                      className={ivoryPillBtn}
                                      title="Uses 1 Reforge Core + 8 Aether Dust"
                                    >
                                      <ForgeHammerIcon className="h-3 w-3" />
                                      <span>Core Reforge (1 Core + 8 Dust · {selectedArtifact.pityCounter ?? 0}/5)</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={!inLobby || rpg.materials.aetherDust < dustReforgeCost}
                                      onClick={() => {
                                        const n = reforgeArtifact(
                                          rpg,
                                          selectedArtifact.id,
                                          lockedSubIdx,
                                          activeZone,
                                          Math.random,
                                          'dust'
                                        );
                                        if (n) {
                                          onRpg(n);
                                          setForgeNote(
                                            `Dust-reforged Artifact sub-stats (${dustReforgeCost} Aether Dust).`
                                          );
                                        }
                                      }}
                                      className={ivoryPillBtn}
                                      title="Pure Aether Dust substat reroll (no Reforge Core needed)"
                                    >
                                      <SparkleStarIcon className="h-3 w-3 text-violet-700" />
                                      <span className="text-violet-800">
                                        Dust Reforge ({dustReforgeCost} Dust)
                                      </span>
                                    </button>
                                  </div>
                                  {inLobby && !isMaxed && (lackOre || lackExp) && (
                                    <div className="font-mono-num text-[9.5px] font-semibold text-red-700">
                                      {lackOre && lackExp
                                        ? `Reinforce requires ${oreCost - rpg.materials.ore} more Ore & ${expCost - rpg.bankedExp} EXP.`
                                        : lackOre
                                        ? `Reinforce requires ${oreCost - rpg.materials.ore} more Ore.`
                                        : `Reinforce requires ${expCost - rpg.bankedExp} more EXP.`}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* ============================================================== */}
                {/* TAB 4: RUNES (SKILL RUNES & PRESETS)                           */}
                {/* ============================================================== */}
                {tab === 'runes' && (
                  <div className="space-y-2.5 sm:space-y-3">
                    <div className="border-b border-[#cbbba0] pb-1.5">
                      <div className="flex items-center justify-between">
                        <h2 className="font-display text-xs sm:text-sm font-bold text-[#352c21]">
                          Skill Runes
                        </h2>
                        <span className="font-mono-num text-[9.5px] sm:text-[10.5px] font-bold text-violet-700">
                          Tier {fountain.runeTierUnlocked} · Dust {rpg.materials.aetherDust}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[9.5px] text-[#6b5c48]">
                        Empower unlocked runes up to Rank {MAX_RUNE_RANK} (+6% potency/rank in PvE &amp; Co-op; Rank 1 in PvP).
                      </p>
                    </div>

                    {(['skill', 'charge', 'burst'] as RuneSocket[]).map((socket) => {
                      const list = SKILL_RUNES.filter((r) => r.socket === socket);
                      const eqId = rpg.equippedRunes[socket];
                      return (
                        <div key={socket} className="space-y-1">
                          <div className="text-[9.5px] sm:text-[10.5px] font-bold tracking-wider text-[#5c4f3d] uppercase">
                            {socket} Socket
                          </div>
                          {list.map((rune) => {
                            const unlocked = rpg.unlockedRunes.includes(rune.id);
                            const equipped = eqId === rune.id;
                            const tierMet = fountain.runeTierUnlocked >= rune.tier;
                            const runeRank = getRuneRank(rpg, rune.id);
                            const empowerCost = unlocked ? getRuneEmpowerCost(runeRank) : null;
                            const canAct =
                              inLobby && tierMet && (unlocked || rpg.materials.aetherDust >= rune.costDust);
                            const canEmpower =
                              inLobby &&
                              unlocked &&
                              empowerCost !== null &&
                              rpg.materials.aetherDust >= empowerCost;
                            return (
                              <div
                                key={rune.id}
                                className={`flex items-center justify-between gap-2 rounded-lg border p-1.5 sm:p-2 text-[10px] sm:text-[11px] ${
                                  equipped
                                    ? 'border-[#0891b2] bg-[#faf6ee] shadow-sm'
                                    : 'border-[#d6c9b2] bg-[#f7f2e7]/90'
                                }`}
                              >
                                <ItemArtwork
                                  kind="rune"
                                  itemId={rune.id}
                                  rarity={rune.tier === 3 ? 5 : rune.tier >= 1 ? 4 : 3}
                                  alt={rune.name}
                                  sizeClass="h-7 w-7 sm:h-8 sm:w-8"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1">
                                    <span className="truncate font-bold text-[#352c21]">{rune.name}</span>
                                    <span className="font-mono-num text-[9px] font-semibold text-[#75654f]">
                                      T{rune.tier}
                                    </span>
                                    {unlocked && (
                                      <span className="font-mono-num text-[9px] font-bold text-violet-700">
                                        R{runeRank}/{MAX_RUNE_RANK}
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-0.5 text-[9.5px] leading-snug text-[#6b5c48] line-clamp-2">
                                    {rune.desc}
                                    {unlocked && runeRank > 1
                                      ? ` (+${(runeRank - 1) * 6}% PvE Potency)`
                                      : ''}
                                  </p>
                                </div>
                                <div className="flex flex-col items-end gap-1 shrink-0">
                                  <button
                                    type="button"
                                    disabled={equipped || !canAct}
                                    onClick={() => {
                                      const next = unlockAndEquipRune(rpg, rune.id, activeZone);
                                      if (next) onRpg(next);
                                    }}
                                    className={`inline-flex min-h-[24px] sm:min-h-[28px] shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[9.5px] sm:text-[10.5px] font-bold ${
                                      equipped
                                        ? 'border border-emerald-600/40 bg-emerald-50 text-emerald-700'
                                        : 'border border-[#0e7490] bg-[#0891b2] text-white disabled:border-[#c2b59b] disabled:bg-[#d5cab4] disabled:text-[#847660]'
                                    }`}
                                  >
                                    {equipped ? (
                                      <span>Active</span>
                                    ) : !tierMet ? (
                                      <>
                                        <PadlockLockedIcon className="h-2.5 w-2.5" />
                                        <span>T{rune.tier}</span>
                                      </>
                                    ) : unlocked ? (
                                      <span>Equip</span>
                                    ) : (
                                      <span>{rune.costDust} Dust</span>
                                    )}
                                  </button>
                                  {unlocked && (
                                    <button
                                      type="button"
                                      disabled={!canEmpower}
                                      onClick={() => {
                                        const next = empowerRune(rpg, rune.id, activeZone);
                                        if (next) onRpg(next);
                                      }}
                                      className="inline-flex min-h-[22px] shrink-0 items-center gap-1 rounded-full border border-violet-500/45 bg-violet-50 px-2 py-0.5 font-mono-num text-[9px] font-bold text-violet-800 hover:bg-violet-100 disabled:border-[#c2b59b] disabled:bg-[#e5dac4] disabled:text-[#847660]"
                                    >
                                      {empowerCost === null
                                        ? `R${MAX_RUNE_RANK} Max`
                                        : `Empower · ${empowerCost} Dust`}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}

                    <div className="border-t border-[#cbbba0] pt-2">
                      <h3 className="mb-1.5 text-[10px] sm:text-[11px] font-bold tracking-wider text-[#5c4f3d] uppercase">
                        Saved Build Presets (3 Slots)
                      </h3>
                      <div className="space-y-1.5">
                        {[0, 1, 2].map((slotId) => {
                          const preset = rpg.presets.find((p) => p.slotId === slotId);
                          return (
                            <div
                              key={slotId}
                              className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-[#d6c9b2] bg-[#f7f2e7]/90 p-2 text-[10px] sm:text-[11px]"
                            >
                              <div className="min-w-0">
                                <div className="truncate font-bold text-[#352c21]">
                                  {preset ? preset.name : `Preset Slot ${slotId + 1}`}
                                </div>
                                <div className="text-[9.5px] text-[#6b5c48] capitalize">
                                  {preset ? `${preset.servantClass} · ${preset.element}` : 'Empty Slot'}
                                </div>
                              </div>
                              <div className="flex gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = saveBuildPreset(
                                      rpg,
                                      slotId,
                                      loadout,
                                      `${cls.name} ${el.name}`
                                    );
                                    onRpg(next);
                                    const saved = next.presets.find((p) => p.slotId === slotId);
                                    if (saved) onPresetSaved?.(saved);
                                  }}
                                  className="inline-flex min-h-[26px] sm:min-h-[30px] items-center gap-1 rounded-full border border-[#b49d76] bg-[#faf6ee] px-2.5 py-0.5 text-[9.5px] sm:text-[10.5px] font-semibold text-[#3a3126] hover:bg-white"
                                >
                                  <SaveQuillIcon className="h-2.5 w-2.5" />
                                  <span>Save</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={!preset || !inLobby}
                                  onClick={() => {
                                    const applied = applyBuildPreset(rpg, slotId);
                                    if (applied) {
                                      onRpg(applied.next);
                                      onSelectLoadout(applied.loadout);
                                    }
                                  }}
                                  className="min-h-[26px] sm:min-h-[30px] rounded-full border border-[#0e7490] bg-[#0891b2] px-2.5 py-0.5 text-[9.5px] sm:text-[10.5px] font-bold text-white disabled:border-[#c2b59b] disabled:bg-[#d5cab4] disabled:text-[#847660]"
                                >
                                  Apply
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* ============================================================== */}
                {/* TAB 6: ITEMS (WEAPONS, ARTIFACTS, MATERIALS SATCHEL)           */}
                {/* ============================================================== */}
                {tab === 'items' && (
                  <div className="flex flex-col gap-2">
                    {forgeNote && (
                      <div className="rounded-lg border border-[#38bdf8]/60 bg-[#e0f2fe]/95 px-2.5 py-1.5 text-[10px] sm:text-[11px] font-semibold text-[#0c4a6e]">
                        {forgeNote}
                      </div>
                    )}

                    <div className="flex items-center justify-between border-b border-[#cbbba0] pb-1.5">
                      <div className="flex items-center gap-1 rounded-lg bg-[#d5c8b0]/75 p-0.5 text-[10.5px] sm:text-xs">
                        {(['weapon', 'artifact', 'material'] as const).map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => {
                              setItemCategory(cat);
                              setForgeNote(null);
                            }}
                            className={`rounded-md px-2 py-0.5 font-bold transition ${
                              itemCategory === cat
                                ? 'bg-[#faf6ee] text-[#2e261c] shadow-sm'
                                : 'text-[#665743] hover:text-[#2e261c]'
                            }`}
                          >
                            {cat === 'weapon'
                              ? `Weapons (${rpg.weapons.length})`
                              : cat === 'artifact'
                              ? `Artifacts (${rpg.artifacts.length})`
                              : 'Materials'}
                          </button>
                        ))}
                      </div>
                    </div>

                    {itemCategory === 'material' ? (
                      <div className="space-y-1.5">
                        {(Object.keys(MATERIAL_INFO) as Array<keyof typeof MATERIAL_INFO>).map((k) => (
                          <div
                            key={k}
                            className="flex items-start gap-2 rounded-lg border border-[#d6c9b2] bg-[#f7f2e7]/90 p-2 text-[10px] sm:text-[11px]"
                          >
                            <ItemArtwork
                              kind="material"
                              itemId={k}
                              rarity={k === 'awakeningShard' ? 5 : k === 'reforgeCore' ? 4 : 3}
                              alt={MATERIAL_INFO[k].name}
                              sizeClass="h-7 w-7 sm:h-9 sm:w-9"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex justify-between gap-2">
                                <span className="font-bold text-[#352c21]">{MATERIAL_INFO[k].name}</span>
                                <span className="font-mono-num font-bold text-[#0369a1]">×{rpg.materials[k]}</span>
                              </div>
                              <p className="mt-0.5 text-[9.5px] sm:text-[10.5px] text-[#6b5c48]">
                                {MATERIAL_INFO[k].desc}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : itemCategory === 'weapon' ? (
                      <div className="space-y-1.5 max-h-[60dvh] overflow-y-auto pr-0.5">
                        {rpg.weapons.map((w) => {
                          const eq = rpg.equippedWeapon === w.id;
                          const isLocked = lockedItemIds?.has(w.id);
                          return (
                            <div
                              key={w.id}
                              onClick={() => {
                                setSelectedId(w.id);
                                onTab('weapon');
                                setWeaponView('showcase');
                              }}
                              className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border p-1.5 sm:p-2 text-[10px] sm:text-[11px] transition ${
                                eq
                                  ? 'border-[#0891b2] bg-[#faf6ee] shadow-sm'
                                  : 'border-[#d6c9b2] bg-[#f7f2e7]/90 hover:bg-[#faf6ee]'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <ItemArtwork
                                  kind="weapon"
                                  itemId={w.id}
                                  rarity={w.rarity}
                                  alt={w.name}
                                  sizeClass="h-7 w-7 sm:h-9 sm:w-9"
                                />
                                <div className="min-w-0">
                                  <div className="truncate font-bold text-[#352c21]">{w.name}</div>
                                  <div className="text-[9.5px] text-amber-700">
                                    {stars(w.rarity)}{' '}
                                    <span className="text-[#6b5c48]">
                                      Lv.{w.level} · R{w.awakeningRank ?? 1} · ATK {weaponAtk(w)}
                                    </span>
                                  </div>
                                </div>
                              </div>
                              {isLocked ? (
                                <span className="text-[9.5px] font-bold text-amber-700 shrink-0">PvP Lock</span>
                              ) : eq ? (
                                <span className="text-[10px] font-bold text-emerald-700 shrink-0">Equipped</span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedId(w.id);
                                    onRpg(equipItem(rpg, w.id));
                                    setForgeNote(`Equipped ${w.name}.`);
                                  }}
                                  className="rounded-full border border-[#0e7490] bg-[#0891b2] px-2.5 py-0.5 text-[9.5px] font-bold text-white hover:bg-[#0e7490] shrink-0"
                                >
                                  Equip
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {inLobby && (
                          <div className="flex items-center justify-between gap-2 rounded-lg border border-[#cbbba0] bg-[#e5dac4]/70 px-2.5 py-1.5 text-[10px]">
                            <span className="text-[#4c4031] font-medium truncate">Harvest spares into Dust</span>
                            <button
                              type="button"
                              onClick={() => {
                                const res = bulkSalvageByRarity(rpg, 3, activeZone);
                                onRpg(res.next);
                                setForgeNote(
                                  res.count > 0
                                    ? `Salvaged ${res.count} spare ≤3★ artifacts (+${res.dust} Dust).`
                                    : 'No unequipped ≤3★ artifacts to salvage.'
                                );
                              }}
                              className="rounded-full border border-[#b49d76] bg-[#faf6ee] px-2.5 py-0.5 font-bold text-amber-800 hover:bg-white shrink-0"
                            >
                              Salvage ≤3★
                            </button>
                          </div>
                        )}
                        <div className="space-y-1.5 max-h-[54dvh] overflow-y-auto pr-0.5">
                          {rpg.artifacts.map((a) => {
                            const eq = isEquipped(rpg, a.id);
                            return (
                              <div
                                key={a.id}
                                onClick={() => {
                                  onTab('artifacts');
                                  inspectArtifactInSlotDrawer(a.slot, a);
                                }}
                                className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#d6c9b2] bg-[#f7f2e7]/90 p-1.5 sm:p-2 text-[10px] sm:text-[11px] hover:bg-[#faf6ee]"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <ItemArtwork
                                    kind="artifact"
                                    itemId={a.id}
                                    rarity={a.rarity}
                                    alt={a.name}
                                    sizeClass="h-7 w-7 sm:h-8 sm:w-8"
                                  />
                                  <div className="min-w-0">
                                    <div className="truncate font-bold text-[#352c21]">{a.name}</div>
                                    <div className="truncate text-[9.5px] text-amber-700">
                                      {stars(a.rarity)}{' '}
                                      <span className="text-[#6b5c48]">
                                        {SLOT_LABEL[a.slot]} · +{a.level} · {ARTIFACT_SETS[a.setId]?.name ?? a.setId}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  {eq ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onRpg(unequipItem(rpg, a.id));
                                      }}
                                      className="rounded-full border border-[#b49d76] bg-[#faf6ee] px-2 py-0.5 text-[9.5px] font-semibold text-[#3a3126] hover:bg-white"
                                    >
                                      Unequip
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onRpg(equipItem(rpg, a.id));
                                      }}
                                      className="rounded-full border border-[#0e7490] bg-[#0891b2] px-2 py-0.5 text-[9.5px] font-bold text-white hover:bg-[#0e7490]"
                                    >
                                      Equip
                                    </button>
                                  )}
                                  {!eq && inLobby && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const n = salvageArtifact(rpg, a.id, activeZone);
                                        if (n) {
                                          onRpg(n);
                                          setForgeNote(`Salvaged ${a.name} into Aether Dust.`);
                                        }
                                      }}
                                      className="rounded-full border border-red-400/50 bg-red-50 px-2 py-0.5 text-[9.5px] font-semibold text-red-700 hover:bg-red-100"
                                    >
                                      Salvage
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* ============================================================== */}
                {/* UTILITY TAB: SETTINGS & CLOUD                                  */}
                {/* ============================================================== */}
                {tab === 'settings' && (
                  <div className="space-y-2.5 sm:space-y-3">
                    <OfflineRecoveryPanel
                      currentState={offlineSaveState}
                      onStateRestored={onOfflineStateRestored}
                    />

                    <div className="rounded-xl border border-[#cbbba0] bg-[#f7f2e7]/92 p-2.5 sm:p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <CloudSaveIcon className="h-3.5 w-3.5 text-[#0891b2]" />
                          <h3 className="font-display text-xs sm:text-sm font-bold text-[#352c21]">
                            Cloud Save Sync
                          </h3>
                        </div>
                        <span className="font-mono-num text-[9.5px] font-bold text-[#0369a1] uppercase">
                          {userDisplayName ? cloudSyncStatus : 'Local Only'}
                        </span>
                      </div>
                      {userDisplayName ? (
                        <div className="mt-2 flex items-center justify-between gap-2 text-[10.5px] sm:text-xs">
                          <div className="min-w-0">
                            <div className="truncate font-bold text-[#352c21]">{userDisplayName}</div>
                            <div className="text-[9.5px] text-[#6b5c48]">Synced with Firestore</div>
                          </div>
                          <button
                            type="button"
                            onClick={onSignOut}
                            className="inline-flex min-h-[28px] sm:min-h-[32px] items-center gap-1 rounded-full border border-[#b49d76] bg-[#faf6ee] px-3 text-[10px] sm:text-[11px] font-semibold text-[#3a3126] hover:bg-white shrink-0"
                          >
                            <SignOutGateIcon className="h-3 w-3" />
                            <span>Sign Out</span>
                          </button>
                        </div>
                      ) : (
                        <div className="mt-2">
                          <p className="text-[10px] text-[#6b5c48]">
                            Sign in with Google to back up your Fountain ranks, Shards, Runes, and Gear.
                          </p>
                          <button
                            type="button"
                            onClick={onSignInGoogle}
                            disabled={isSigningIn}
                            className="mt-2 inline-flex min-h-[30px] sm:min-h-[36px] w-full items-center justify-center gap-1.5 rounded-full border border-[#0e7490] bg-[#0891b2] px-3 text-[10.5px] sm:text-xs font-bold text-white hover:bg-[#0e7490] active:scale-95 disabled:cursor-wait disabled:opacity-75"
                          >
                            <SignInGateIcon className="h-3.5 w-3.5" />
                            <span>{isSigningIn ? 'Signing in...' : 'Sign in with Google'}</span>
                          </button>
                          {authError && (
                            <div
                              role="alert"
                              className="mt-2 flex items-start justify-between gap-2 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-[10px] text-rose-800"
                            >
                              <span>{authError}</span>
                              {onDismissAuthError && (
                                <button
                                  type="button"
                                  onClick={onDismissAuthError}
                                  aria-label="Dismiss sign-in error"
                                  className="shrink-0 font-bold text-rose-700 hover:text-rose-950"
                                >
                                  ×
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2 rounded-xl border border-[#cbbba0] bg-[#f7f2e7]/92 p-2.5 sm:p-3">
                      <h3 className="font-display text-xs sm:text-sm font-bold text-[#352c21]">
                        Camera &amp; Game Feel
                      </h3>
                      <div>
                        <div className="flex items-center justify-between text-[10.5px] sm:text-xs">
                          <label htmlFor="shake-slider" className="font-semibold text-[#4a3e30]">
                            Screen Shake
                          </label>
                          <span className="font-mono-num font-bold text-[#0369a1]">
                            {Math.round(accessibility.shakeStrength * 100)}%
                          </span>
                        </div>
                        <input
                          id="shake-slider"
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={Math.round(accessibility.shakeStrength * 100)}
                          onChange={(e) =>
                            onAccessibilityChange({
                              ...accessibility,
                              shakeStrength: Number(e.target.value) / 100,
                            })
                          }
                          className="mt-1.5 w-full accent-[#0891b2]"
                        />
                      </div>

                      <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#cbbba0] bg-[#e5dac4]/60 p-2 text-[10.5px] sm:text-xs">
                        <div>
                          <div className="font-bold text-[#352c21]">Reduced Camera Motion</div>
                          <div className="text-[9.5px] text-[#6b5c48]">Disables look-ahead &amp; punch</div>
                        </div>
                        <input
                          type="checkbox"
                          checked={accessibility.reducedMotion}
                          onChange={(e) =>
                            onAccessibilityChange({
                              ...accessibility,
                              reducedMotion: e.target.checked,
                            })
                          }
                          className="h-3.5 w-3.5 accent-[#0891b2]"
                        />
                      </label>
                    </div>

                    <div className="space-y-2 rounded-xl border border-[#cbbba0] bg-[#f7f2e7]/92 p-2.5 sm:p-3">
                      <h3 className="font-display text-xs sm:text-sm font-bold text-[#352c21]">
                        Survivor Career
                      </h3>
                      <div className="grid grid-cols-2 gap-1.5 text-[10.5px] sm:text-xs">
                        <div className="rounded-lg border border-[#cbbba0] bg-[#ebe2cf] p-2">
                          <div className="text-[9px] font-semibold text-[#75654f] uppercase">Best Wave</div>
                          <div className="font-mono-num mt-0.5 text-sm sm:text-base font-extrabold text-[#0369a1]">
                            Wave {bestWave}
                          </div>
                        </div>
                        <div className="rounded-lg border border-[#cbbba0] bg-[#ebe2cf] p-2">
                          <div className="text-[9px] font-semibold text-[#75654f] uppercase">High Score</div>
                          <div className="font-mono-num mt-0.5 text-sm sm:text-base font-extrabold text-amber-700">
                            {bestScore.toLocaleString()}
                          </div>
                        </div>
                      </div>

                      {!confirmReset ? (
                        <button
                          type="button"
                          onClick={() => setConfirmReset(true)}
                          className="inline-flex min-h-[30px] sm:min-h-[36px] w-full items-center justify-center gap-1.5 rounded-full border border-red-400/60 bg-red-50 px-3 text-[10.5px] sm:text-xs font-bold text-red-700 hover:bg-red-100"
                        >
                          <TrashBinIcon className="h-3.5 w-3.5" />
                          <span>Reset Local Save Data</span>
                        </button>
                      ) : (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmReset(false);
                              onResetSave();
                            }}
                            className="min-h-[30px] sm:min-h-[36px] flex-1 rounded-full bg-red-600 px-3 text-[10.5px] sm:text-xs font-extrabold text-white hover:bg-red-700"
                          >
                            Confirm Wipe
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmReset(false)}
                            className="min-h-[30px] sm:min-h-[36px] rounded-full border border-[#b49d76] bg-[#faf6ee] px-3 text-[10.5px] sm:text-xs font-bold text-[#3a3126]"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </aside>
          </>
        )}
      </div>
    </FadeTransition>
  );
};
