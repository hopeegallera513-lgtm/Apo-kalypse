import React, { useRef, useState } from 'react';
import {
  Cloud,
  Flame,
  Hammer,
  Lock,
  LogIn,
  LogOut,
  Save,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { AccessibilitySettings } from '../game/constants';
import { FOUNTAIN_TIER_LABELS, PlayZone, computeFountainBonuses } from '../game/fountain';
import { CLASSES, ELEMENTS, Loadout } from '../game/loadout';
import {
  ARTIFACT_SETS,
  ARTIFACT_SLOTS,
  Artifact,
  BuildPreset,
  Item,
  MATERIAL_INFO,
  RpgState,
  RuneSocket,
  SKILL_RUNES,
  SKILL_TREE_NODES,
  SLOT_LABEL,
  STAT_LABEL,
  StatBlock,
  activeSetBonuses,
  applyBuildPreset,
  artifactMain,
  autoEquipBest,
  awakenWeapon,
  bulkSalvageByRarity,
  canUnlockSkill,
  equipItem,
  equippedItems,
  fmtStat,
  getAvailableSkillPoints,
  isEquipped,
  itemLevelCost,
  itemMaxLevel,
  levelUpItem,
  reforgeArtifact,
  salvageArtifact,
  unlockSkillNode,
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
  onSignInGoogle: () => void;
  onSignOut: () => void;
  onPresetSaved?: (preset: BuildPreset) => void;
  lockedItemIds?: ReadonlySet<string>;
}

const stars = (n: number) => '★'.repeat(n);

function itemTitle(i: Item) {
  return i.name;
}

function itemLines(i: Item): string[] {
  if (i.kind === 'weapon') {
    const sub = weaponSub(i);
    return [
      `Base ATK ${weaponAtk(i)} (Awaken R${i.awakeningRank ?? 1})`,
      `${STAT_LABEL[sub.stat]} ${fmtStat(sub.stat, sub.value)}`,
    ];
  }
  const m = artifactMain(i);
  return [
    `${STAT_LABEL[m.stat]} ${fmtStat(m.stat, m.value)}`,
    ...i.subs.map(
      (s) => `· ${STAT_LABEL[s.stat]} ${fmtStat(s.stat, s.value * (1 + 0.04 * i.level))}`
    ),
  ];
}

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
  onDragRotate,
  userDisplayName,
  cloudSyncStatus,
  onSignInGoogle,
  onSignOut,
  onPresetSaved,
  lockedItemIds,
}) => {
  const [filter, setFilter] = useState<'weapon' | 'artifact' | 'material'>('weapon');
  const [selected, setSelected] = useState<string | null>(null);
  const [lockedSubIdx, setLockedSubIdx] = useState<number | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [forgeNote, setForgeNote] = useState<string | null>(null);
  const dragXRef = useRef<number | null>(null);

  const inLobby = activeZone === 'park_lobby';
  const fountain = computeFountainBonuses(rpg.fountainRanks, rpg.fountainStatueLevel);
  const cls = CLASSES[loadout.servantClass];
  const el = ELEMENTS[loadout.element];
  const skill = SKILLS[loadout.servantClass];
  const burst = BURSTS[loadout.servantClass];
  const { weapon, artifacts } = equippedItems(rpg);
  const sets = activeSetBonuses(rpg, loadout.element);
  const items: Item[] = filter === 'weapon' ? rpg.weapons : filter === 'artifact' ? rpg.artifacts : [];
  const sel = [...rpg.weapons, ...rpg.artifacts].find((i) => i.id === selected) ?? null;

  const openItem = (id: string, kind: 'weapon' | 'artifact') => {
    setFilter(kind);
    setSelected(id);
    setLockedSubIdx(null);
    setForgeNote(null);
    onTab('bag');
  };
  const btn = 'min-h-[clamp(34px,8.8dvh,44px)] rounded-lg px-3 text-[clamp(10px,2.3dvh,12px)] font-bold transition-transform active:scale-95 disabled:opacity-40';

  const statRows: Array<[string, string]> = [
    ['HP', `${stats.hp}`],
    ['ATK', `${stats.atk.toFixed(0)}`],
    ['DEF', `${stats.def}`],
    ['CRIT Rate', `${(stats.critRate * 100).toFixed(1)}%`],
    ['CRIT DMG', `${((1 + stats.critDmg) * 100).toFixed(0)}%`],
    ['Stamina', `${stats.maxStamina}`],
    ['Damage Bonus', `${(stats.elemDmg * 100).toFixed(1)}%`],
    ['Move / Atk Spd', `${Math.round(stats.moveSpeedMult * 100)}% / ${Math.round((1 / stats.attackSpeedMult) * 100)}%`],
  ];

  return (
    <FadeTransition show className="contents">
    <div className="pointer-events-none fixed inset-0 z-50 flex select-none items-center justify-between modal-safe-inset">
      {/* Top-Left Floating Element / Class Header */}
      <div
        className="pointer-events-auto fixed z-50 flex max-w-[60vw] items-center gap-[clamp(6px,1.2vw,10px)]"
        style={{
          top: 'max(1.4dvh, env(safe-area-inset-top, 0px))',
          left: 'max(1.2vw, env(safe-area-inset-left, 0px))',
        }}
      >
        <span
          className="flex h-[clamp(30px,8dvh,38px)] w-[clamp(30px,8dvh,38px)] shrink-0 items-center justify-center rounded-full border bg-stone-950/90 shadow-lg"
          style={{ borderColor: `${el.color}88`, color: el.color }}
        >
          <ElementEmblem element={loadout.element} className="h-[55%] w-[55%]" />
        </span>
        <div className="min-w-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
          <div className="truncate text-[clamp(10px,1.4vw,12px)] font-semibold tracking-wider text-stone-200">
            <span style={{ color: el.color }}>{el.name}</span> / {cls.name}
          </div>
          <div className="truncate font-mono-num text-[clamp(9px,1.15vw,10.5px)] text-stone-300/90">
            EXP {rpg.bankedExp} · Shards {rpg.apoShards} · Ore {rpg.materials.ore} · Dust {rpg.materials.aetherDust}
          </div>
        </div>
      </div>

      {/* Top-Right Close (X) Button */}
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          top: 'max(1.4dvh, env(safe-area-inset-top, 0px))',
          right: 'max(1.2vw, env(safe-area-inset-right, 0px))',
        }}
        className="pointer-events-auto fixed z-50 flex h-[clamp(34px,9dvh,44px)] w-[clamp(34px,9dvh,44px)] items-center justify-center rounded-full border border-stone-200/35 bg-stone-950/92 text-stone-100 shadow-lg transition hover:scale-105 hover:bg-stone-900 active:scale-95"
      >
        <X className="h-4.5 w-4.5" />
      </button>

      {/* Left Floating Vertical Nav Tabs */}
      <nav
        aria-label="Character menu sections"
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto z-40 flex w-[clamp(118px,19.5vw,204px)] flex-col gap-[clamp(4px,1.2dvh,8px)] pl-1"
      >
        {(
          [
            { id: 'character' as MenuTab, label: 'Attributes' },
            { id: 'bag' as MenuTab, label: 'Weapons & Forge' },
            { id: 'runes' as MenuTab, label: 'Runes & Presets' },
            { id: 'skills' as MenuTab, label: 'Skill Trees' },
            { id: 'settings' as MenuTab, label: 'Settings & Cloud' },
          ]
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setConfirmReset(false);
                setForgeNote(null);
                onTab(item.id);
              }}
              className={`group flex min-h-[clamp(32px,8.5dvh,44px)] w-full items-center gap-[clamp(6px,0.9vw,8px)] rounded-xl px-[clamp(8px,1.1vw,12px)] py-1.5 text-left transition-all ${
                active
                  ? 'bg-stone-950/92 text-white shadow-lg border border-stone-700'
                  : 'bg-stone-950/60 text-stone-300 hover:bg-stone-950/85 hover:text-white'
              }`}
              style={active ? { borderLeft: `3px solid ${el.color}` } : undefined}
            >
              <span
                className={`inline-block h-2 w-2 shrink-0 rotate-45 transition-transform ${
                  active ? 'scale-125' : 'bg-stone-400/70 group-hover:scale-110'
                }`}
                style={active ? { backgroundColor: el.color } : undefined}
              />
              <span className="font-display min-w-0 text-[clamp(9.5px,1.2vw,12.5px)] leading-tight font-semibold whitespace-normal break-words">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Center Open 3D Character Viewport — Transparent Drag-to-Rotate Zone */}
      <div
        aria-label="Drag to rotate character"
        className="pointer-events-auto h-[72dvh] flex-1 cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => {
          e.stopPropagation();
          dragXRef.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (dragXRef.current === null) return;
          const dx = e.clientX - dragXRef.current;
          dragXRef.current = e.clientX;
          onDragRotate?.(dx);
        }}
        onPointerUp={(e) => {
          dragXRef.current = null;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        onPointerCancel={() => {
          dragXRef.current = null;
        }}
      />

      {/* Right Floating Compact Panel (46% width band) */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="apk-glass-panel pointer-events-auto z-40 mt-[clamp(36px,10dvh,48px)] flex max-h-[82dvh] w-[clamp(240px,46vw,440px)] flex-col overflow-hidden rounded-2xl border text-stone-100 shadow-2xl"
        style={{ borderColor: `${el.color}66` }}
      >
        {!inLobby && (tab === 'bag' || tab === 'runes') && (
          <div className="flex items-center gap-2 border-b border-red-500/40 bg-red-950/70 px-3 py-1.5 text-[clamp(9.5px,2.2dvh,11px)] font-semibold text-red-200">
            <Lock className="h-3.5 w-3.5 shrink-0 text-red-300" />
            <span>Forge, Reforge, Awakening &amp; Rune changes are locked in Combat. Return to Kidapawan Park.</span>
          </div>
        )}

        <div className="overflow-y-auto p-[clamp(10px,2.4dvh,16px)]">
          {tab === 'character' && (
            <div className="flex flex-col gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <span
                    className="flex h-9 w-9 items-center justify-center rounded-lg border"
                    style={{ borderColor: el.color, backgroundColor: `${el.color}22`, color: el.color }}
                  >
                    <ClassEmblem servantClass={loadout.servantClass} className="h-5 w-5" />
                  </span>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h2 className="font-display text-lg font-bold">
                        {cls.name} · {el.name}
                      </h2>
                      <span style={{ color: el.color }}>
                        <ElementEmblem element={loadout.element} className="h-4 w-4" />
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-400">
                      {cls.role} · {el.affinity}
                    </p>
                  </div>
                </div>

                {/* Fountain & Mastery Summary Card (Replaces automatic Lv Up) */}
                <div className="mt-3 rounded-xl border border-sky-500/35 bg-stone-900 p-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sky-300">
                      Statue Lv. {fountain.statueLevel} · {FOUNTAIN_TIER_LABELS[fountain.visualTier]}
                    </span>
                    <span className="font-mono-num font-bold text-amber-300">
                      MR {rpg.masteryRank}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-stone-400">
                    <span>Blessing Ranks: {fountain.totalRanks} (+{fountain.harmonyPct}% Harmony)</span>
                    <span>Worship at Park Fountain</span>
                  </div>
                </div>

                <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                  {statRows.map(([k, v]) => (
                    <div key={k} className="flex justify-between border-b border-stone-800 py-1">
                      <dt className="text-stone-400">{k}</dt>
                      <dd className="font-mono-num font-bold">{v}</dd>
                    </div>
                  ))}
                </dl>

                <div className="mt-3 text-xs text-stone-300">
                  <div className="mb-1 flex justify-between">
                    <span>Burst Charge</span>
                    <span className="font-mono-num">{Math.round(energy * 100)}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-stone-800">
                    <div className="h-full" style={{ width: `${energy * 100}%`, backgroundColor: el.color }} />
                  </div>
                  <p className="mt-2">
                    <b className="text-stone-100">Skill – {skill.name}</b> ({skill.cd}s): {skill.desc}
                  </p>
                  <p className="mt-1">
                    <b className="text-stone-100">Burst – {burst.name.replace('Noble Phantasm: ', '')}</b>: {burst.desc}
                  </p>
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-bold tracking-wider text-stone-400 uppercase">Equipment</h3>
                  <button
                    type="button"
                    onClick={() => onRpg(autoEquipBest(rpg, loadout))}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 transition-colors hover:bg-amber-500/25 active:scale-95"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                    <span>Auto-Equip Best</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => (weapon ? openItem(weapon.id, 'weapon') : (setFilter('weapon'), onTab('bag')))}
                  className="mb-1.5 flex min-h-[48px] w-full items-center justify-between gap-2.5 rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-2 text-left text-xs hover:border-stone-500"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ItemArtwork
                      kind="weapon"
                      itemId={weapon?.id}
                      rarity={weapon?.rarity}
                      alt={weapon ? weapon.name : 'Weapon slot'}
                      sizeClass="h-9 w-9"
                    />
                    <span className="min-w-0 truncate">
                      <b className="block truncate">{weapon ? weapon.name : 'No weapon'}</b>
                      {weapon && (
                        <span className="text-amber-400">
                          {stars(weapon.rarity)} Lv.{weapon.level} · R{weapon.awakeningRank ?? 1}
                        </span>
                      )}
                    </span>
                  </div>
                  <span className="font-mono-num shrink-0 text-stone-400">
                    {weapon ? `ATK ${weaponAtk(weapon)}` : 'Weapon'}
                  </span>
                </button>
                {ARTIFACT_SLOTS.map((slot) => {
                  const a = artifacts.find((x) => x.slot === slot);
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => (a ? openItem(a.id, 'artifact') : (setFilter('artifact'), onTab('bag')))}
                      className="mb-1.5 flex min-h-[48px] w-full items-center justify-between gap-2.5 rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-2 text-left text-xs hover:border-stone-500"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ItemArtwork
                          kind="artifact"
                          itemId={a?.id}
                          rarity={a?.rarity}
                          alt={a ? a.name : SLOT_LABEL[slot]}
                          sizeClass="h-9 w-9"
                        />
                        <span className="min-w-0">
                          <span className="text-[10px] text-stone-500">{SLOT_LABEL[slot]}</span>
                          <br />
                          <b className="truncate">{a ? a.name : 'Empty'}</b>{' '}
                          {a && <span className="text-[10px] text-amber-400">{stars(a.rarity)}</span>}
                        </span>
                      </div>
                      <span className="shrink-0 text-right text-stone-400">
                        {a ? (
                          <>
                            {ARTIFACT_SETS[a.setId]?.name ?? a.setId}
                            <br />+{a.level}
                          </>
                        ) : (
                          '—'
                        )}
                      </span>
                    </button>
                  );
                })}
                <h3 className="mt-3 mb-1 text-xs font-bold tracking-wider text-stone-400 uppercase">Set Bonuses</h3>
                {sets.length === 0 && <p className="text-xs text-stone-500">Equip artifacts to activate set bonuses.</p>}
                {sets.map((b) => (
                  <div key={b.set.id} className="mb-1 text-xs">
                    <b style={{ color: b.set.element ? ELEMENTS[b.set.element].color : undefined }}>
                      {b.set.name} ({b.pieces})
                    </b>
                    {b.text.length === 0 ? (
                      <span className="text-stone-500"> — need 2 pieces</span>
                    ) : (
                      b.text.map((t) => (
                        <div key={t} className="text-stone-300">
                          • {t}
                        </div>
                      ))
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'bag' && (
            <div>
              <div className="mb-3 flex flex-wrap gap-2">
                {(['weapon', 'artifact', 'material'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      setFilter(f);
                      setSelected(null);
                      setLockedSubIdx(null);
                      setForgeNote(null);
                    }}
                    className={`${btn} ${filter === f ? 'bg-stone-100 text-stone-950' : 'bg-stone-900 text-stone-300'}`}
                  >
                    {f === 'weapon' ? `Weapons (${rpg.weapons.length})` : f === 'artifact' ? `Artifacts (${rpg.artifacts.length})` : 'Materials'}
                  </button>
                ))}
              </div>

              {filter === 'artifact' && inLobby && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-800 bg-stone-900/90 px-3 py-2">
                  <span className="text-[11px] text-stone-400">
                    Bulk Salvage spares to harvest Aether Dust &amp; Cores
                  </span>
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
                    className="min-h-[36px] rounded-md border border-amber-400/50 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 active:scale-95"
                  >
                    Salvage All ≤3★
                  </button>
                </div>
              )}

              {forgeNote && (
                <div className="mb-2 rounded-lg border border-sky-400/40 bg-sky-950/60 px-3 py-1.5 text-xs text-sky-200">
                  {forgeNote}
                </div>
              )}

              {filter === 'material' ? (
                <div className="grid gap-2">
                  {(Object.keys(MATERIAL_INFO) as Array<keyof typeof MATERIAL_INFO>).map((k) => (
                    <div key={k} className="flex items-start gap-3 rounded-lg border border-stone-700 bg-stone-900 p-2.5 text-xs">
                      <ItemArtwork
                        kind="material"
                        itemId={k}
                        rarity={k === 'awakeningShard' ? 5 : k === 'reforgeCore' ? 4 : 3}
                        alt={MATERIAL_INFO[k].name}
                        sizeClass="h-11 w-11"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex justify-between gap-2">
                          <b>{MATERIAL_INFO[k].name}</b>
                          <span className="font-mono-num text-amber-300">×{rpg.materials[k]}</span>
                        </div>
                        <p className="mt-1 text-stone-400">{MATERIAL_INFO[k].desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid gap-[clamp(6px,1.8dvh,12px)]">
                  <div className="grid max-h-[34dvh] grid-cols-2 gap-[clamp(4px,1.2dvh,8px)] overflow-y-auto pr-1">
                    {items.map((i) => (
                      <button
                        key={i.id}
                        type="button"
                        onClick={() => {
                          setSelected(i.id);
                          setLockedSubIdx(null);
                          setForgeNote(null);
                        }}
                        className={`flex min-h-[54px] items-center gap-2 rounded-lg border p-2 text-left text-xs transition-colors ${
                          selected === i.id
                            ? 'border-amber-400 bg-amber-500/10'
                            : 'border-stone-700 bg-stone-900 hover:border-stone-500'
                        }`}
                      >
                        <ItemArtwork
                          kind={i.kind === 'weapon' ? 'weapon' : 'artifact'}
                          itemId={i.id}
                          rarity={i.rarity}
                          alt={i.name}
                          sizeClass="h-10 w-10"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-bold">{itemTitle(i)}</div>
                          <div className={i.rarity >= 5 ? 'text-amber-300' : i.rarity === 4 ? 'text-purple-400' : 'text-sky-400'}>
                            {stars(i.rarity)} <span className="text-stone-400">Lv.{i.level}</span>
                            {i.kind === 'weapon' && (
                              <span className="ml-1 text-emerald-300">R{i.awakeningRank ?? 1}</span>
                            )}
                          </div>
                          {i.kind === 'artifact' && (
                            <div className="truncate text-[10px] text-stone-500">
                              {SLOT_LABEL[(i as Artifact).slot]?.split(' ')[0] || ''} ·{' '}
                              {ARTIFACT_SETS[(i as Artifact).setId]?.name ?? (i as Artifact).setId}
                            </div>
                          )}
                          {isEquipped(rpg, i.id) && <div className="text-[10px] font-bold text-emerald-400">Equipped</div>}
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="rounded-lg border border-stone-700 bg-stone-900 p-3 text-xs">
                    {!sel || sel.kind !== filter ? (
                      <p className="text-stone-500">Select an item to inspect, reinforce, reforge, or awaken.</p>
                    ) : (
                      <>
                        <div className="flex items-start gap-3">
                          <ItemArtwork
                            kind={sel.kind === 'weapon' ? 'weapon' : 'artifact'}
                            itemId={sel.id}
                            rarity={sel.rarity}
                            alt={sel.name}
                            sizeClass="h-12 w-12"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="truncate font-display text-base font-bold">{sel.name}</div>
                              {sel.kind === 'weapon' && (
                                <span className="shrink-0 rounded bg-amber-500/20 px-2 py-0.5 font-mono-num text-[11px] font-bold text-amber-300">
                                  Awaken R{sel.awakeningRank ?? 1}/5
                                </span>
                              )}
                            </div>
                            <div className="text-amber-400">
                              {stars(sel.rarity)}{' '}
                              <span className="text-stone-400">
                                Lv.{sel.level}/{itemMaxLevel(sel)}
                              </span>
                            </div>
                          </div>
                        </div>
                        {sel.kind === 'weapon' && <p className="mt-1 text-stone-400">{sel.desc}</p>}
                        {sel.kind === 'artifact' && ARTIFACT_SETS[sel.setId] && (
                          <p className="mt-1 text-[11px] text-stone-400">
                            {SLOT_LABEL[sel.slot]} · {ARTIFACT_SETS[sel.setId].name} (2pc: {ARTIFACT_SETS[sel.setId].twoDesc})
                          </p>
                        )}
                        <ul className="mt-2 space-y-1 text-stone-200">
                          {itemLines(sel).map((l, idx) => {
                            const subIndex = sel.kind === 'artifact' ? idx - 1 : -1;
                            const isSub = sel.kind === 'artifact' && subIndex >= 0;
                            const isLocked = isSub && lockedSubIdx === subIndex;
                            return (
                              <li key={`${idx}-${l}`} className="flex items-center justify-between gap-2">
                                <span>{l}</span>
                                {isSub && (
                                  <button
                                    type="button"
                                    onClick={() => setLockedSubIdx(isLocked ? null : subIndex)}
                                    className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                                      isLocked
                                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                        : 'border-stone-700 bg-stone-800 text-stone-400'
                                    }`}
                                  >
                                    {isLocked ? 'Stat Locked' : 'Lock'}
                                  </button>
                                )}
                              </li>
                            );
                          })}
                        </ul>

                        <div className="mt-3 flex flex-col gap-2">
                          {lockedItemIds?.has(sel.id) ? (
                            <div className="flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/70 bg-amber-950/60 px-3 py-2 text-xs font-bold text-amber-200">
                              <Lock className="h-3.5 w-3.5 text-amber-400" />
                              LOCKED IN ACTIVE 1V1 PVP WAGER
                            </div>
                          ) : (
                            <>
                              {isEquipped(rpg, sel.id) ? (
                                <button
                                  type="button"
                                  className={`${btn} bg-stone-800 text-stone-100`}
                                  onClick={() => onRpg(unequipItem(rpg, sel.id))}
                                >
                                  Unequip
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className={`${btn} text-stone-950`}
                                  style={{ backgroundColor: el.color }}
                                  onClick={() => onRpg(equipItem(rpg, sel.id))}
                                >
                                  {sel.kind === 'weapon' ? 'Equip Weapon' : 'Equip Artifact'}
                                </button>
                              )}

                              <button
                                type="button"
                                className={`${btn} bg-stone-100 text-stone-950`}
                                disabled={!inLobby || sel.level >= itemMaxLevel(sel) || rpg.materials.ore < itemLevelCost(sel)}
                                onClick={() => {
                                  const n = levelUpItem(rpg, sel.id, activeZone);
                                  if (n) {
                                    onRpg(n);
                                    setForgeNote(`Reinforced ${sel.name}!`);
                                  }
                                }}
                              >
                                {!inLobby
                                  ? 'Park Only: Level Up'
                                  : sel.level >= itemMaxLevel(sel)
                                  ? 'Max Level'
                                  : `Reinforce (${itemLevelCost(sel)} Ore)`}
                              </button>

                              {sel.kind === 'weapon' && (
                                <button
                                  type="button"
                                  disabled={
                                    !inLobby ||
                                    (sel.awakeningRank ?? 1) >= 5 ||
                                    rpg.materials.awakeningShard < (sel.awakeningRank ?? 1) ||
                                    rpg.materials.ore < (sel.awakeningRank ?? 1) * 4
                                  }
                                  onClick={() => {
                                    const n = awakenWeapon(rpg, sel.id, activeZone);
                                    if (n) {
                                      onRpg(n);
                                      setForgeNote(`Awakened ${sel.name} to Rank ${(sel.awakeningRank ?? 1) + 1}!`);
                                    }
                                  }}
                                  className={`${btn} inline-flex items-center justify-center gap-1.5 bg-amber-400 text-stone-950`}
                                >
                                  <Flame className="h-3.5 w-3.5" />
                                  <span>
                                    {(sel.awakeningRank ?? 1) >= 5
                                      ? 'Max Awakening (R5)'
                                      : `Awaken R${(sel.awakeningRank ?? 1) + 1} (${sel.awakeningRank ?? 1} Awaken, ${(sel.awakeningRank ?? 1) * 4} Ore)`}
                                  </span>
                                </button>
                              )}

                              {sel.kind === 'artifact' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={!inLobby || rpg.materials.reforgeCore < 1 || rpg.materials.aetherDust < 8}
                                    onClick={() => {
                                      const n = reforgeArtifact(rpg, sel.id, lockedSubIdx, activeZone);
                                      if (n) {
                                        onRpg(n);
                                        setForgeNote(
                                          (sel.pityCounter ?? 0) + 1 >= 5
                                            ? 'Pity Max Roll triggered! Perfect sub-stats rolled.'
                                            : 'Reforged Artifact sub-stats.'
                                        );
                                      }
                                    }}
                                    className={`${btn} inline-flex items-center justify-center gap-1.5 bg-purple-400 text-stone-950`}
                                  >
                                    <Hammer className="h-3.5 w-3.5" />
                                    <span>
                                      Reforge Sub-Stats (1 Core, 8 Dust · Pity {sel.pityCounter ?? 0}/5)
                                    </span>
                                  </button>

                                  {!isEquipped(rpg, sel.id) && (
                                    <button
                                      type="button"
                                      disabled={!inLobby}
                                      onClick={() => {
                                        const n = salvageArtifact(rpg, sel.id, activeZone);
                                        if (n) {
                                          setSelected(null);
                                          onRpg(n);
                                          setForgeNote(`Salvaged ${sel.name} into Aether Dust.`);
                                        }
                                      }}
                                      className={`${btn} border border-red-500/40 bg-red-950/50 text-red-200 hover:bg-red-900/60`}
                                    >
                                      Salvage (+{4 + sel.rarity * 4 + sel.level * 2} Dust)
                                    </button>
                                  )}
                                </>
                              )}
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'runes' && (
            <div className="space-y-4">
              {/* Skill Runes */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-bold tracking-wider text-stone-300 uppercase">
                    Skill Runes (Attuned Tier: {fountain.runeTierUnlocked})
                  </h3>
                  <span className="font-mono-num text-[11px] text-purple-300">
                    Dust: {rpg.materials.aetherDust}
                  </span>
                </div>

                {(['skill', 'charge', 'burst'] as RuneSocket[]).map((socket) => {
                  const list = SKILL_RUNES.filter((r) => r.socket === socket);
                  const eqId = rpg.equippedRunes[socket];
                  return (
                    <div key={socket} className="mb-3 rounded-xl border border-stone-800 bg-stone-900/80 p-2.5">
                      <div className="mb-1.5 text-[10px] font-bold tracking-wider text-stone-400 uppercase">
                        {socket} Socket
                      </div>
                      <div className="space-y-1.5">
                        {list.map((rune) => {
                          const unlocked = rpg.unlockedRunes.includes(rune.id);
                          const equipped = eqId === rune.id;
                          const tierMet = fountain.runeTierUnlocked >= rune.tier;
                          const canAct = inLobby && tierMet && (unlocked || rpg.materials.aetherDust >= rune.costDust);
                          return (
                            <div
                              key={rune.id}
                              className={`flex items-center justify-between gap-2.5 rounded-lg border p-2 text-xs ${
                                equipped ? 'border-purple-400 bg-purple-950/35' : 'border-stone-800 bg-stone-950/75'
                              }`}
                            >
                              <ItemArtwork
                                kind="rune"
                                itemId={rune.id}
                                rarity={rune.tier === 3 ? 5 : rune.tier >= 1 ? 4 : 3}
                                alt={rune.name}
                                sizeClass="h-10 w-10"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-stone-100">{rune.name}</span>
                                  <span className="rounded bg-stone-800 px-1.5 py-0.5 font-mono-num text-[9px] text-stone-400">
                                    T{rune.tier}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-[10px] leading-snug text-stone-400">{rune.desc}</p>
                              </div>
                              <button
                                type="button"
                                disabled={equipped || !canAct}
                                onClick={() => {
                                  const next = unlockAndEquipRune(rpg, rune.id, activeZone);
                                  if (next) onRpg(next);
                                }}
                                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg bg-purple-400 px-2.5 py-1 text-[11px] font-extrabold text-stone-950 disabled:bg-stone-800 disabled:text-stone-500"
                              >
                                {equipped ? (
                                  <span>Active</span>
                                ) : !tierMet ? (
                                  <>
                                    <Lock className="h-3 w-3" />
                                    <span>Fountain T{rune.tier}</span>
                                  </>
                                ) : unlocked ? (
                                  <>
                                    <Unlock className="h-3 w-3" />
                                    <span>Equip</span>
                                  </>
                                ) : (
                                  <span>{rune.costDust} Dust</span>
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Build Presets (3 Slots) */}
              <div>
                <h3 className="mb-2 text-xs font-bold tracking-wider text-stone-300 uppercase">
                  Saved Build Presets (3 Slots)
                </h3>
                <div className="space-y-2">
                  {[0, 1, 2].map((slotId) => {
                    const preset = rpg.presets.find((p) => p.slotId === slotId);
                    return (
                      <div
                        key={slotId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-800 bg-stone-900 p-2.5 text-xs"
                      >
                        <div>
                          <div className="font-bold text-stone-100">
                            {preset ? preset.name : `Preset Slot ${slotId + 1}`}
                          </div>
                          <div className="text-[10px] text-stone-400 capitalize">
                            {preset
                              ? `${preset.servantClass} · ${preset.element}`
                              : 'Empty Slot'}
                          </div>
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const next = saveBuildPreset(rpg, slotId, loadout, `${cls.name} ${el.name}`);
                              onRpg(next);
                              const saved = next.presets.find((p) => p.slotId === slotId);
                              if (saved) onPresetSaved?.(saved);
                            }}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-stone-700 bg-stone-800 px-2.5 py-1 text-[11px] font-bold text-stone-200 hover:bg-stone-700"
                          >
                            <Save className="h-3 w-3" />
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
                            className="min-h-[36px] rounded-lg bg-amber-400 px-3 py-1 text-[11px] font-extrabold text-stone-950 disabled:bg-stone-800 disabled:text-stone-500"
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

          {tab === 'skills' && (() => {
            const availablePoints = getAvailableSkillPoints(rpg);
            const unlockedSet = new Set(rpg.unlockedSkills ?? []);
            const branches: Array<{ name: 'Melee' | 'Ranged' | 'Mage'; color: string }> = [
              { name: 'Melee', color: 'border-rose-500/40 bg-rose-950/20' },
              { name: 'Ranged', color: 'border-emerald-500/40 bg-emerald-950/20' },
              { name: 'Mage', color: 'border-sky-500/40 bg-sky-950/20' },
            ];
            return (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-amber-200 tracking-wide">Skill Trees</h3>
                    <p className="text-xs text-slate-400">Melee, Ranged, and Mage branches with Tier-4 Keystones</p>
                  </div>
                  <div className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200">
                    Skill Points: {availablePoints}
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {branches.map((branch) => {
                    const nodes = SKILL_TREE_NODES.filter((n) => n.branch === branch.name);
                    return (
                      <div key={branch.name} className={`rounded-xl border p-3 space-y-2 ${branch.color}`}>
                        <div className="text-sm font-semibold text-amber-100">{branch.name} Branch</div>
                        <div className="space-y-1.5">
                          {nodes.map((node) => {
                            const unlocked = unlockedSet.has(node.id);
                            const unlockable = canUnlockSkill(rpg, node.id);
                            return (
                              <button
                                key={node.id}
                                type="button"
                                disabled={!unlockable}
                                onClick={() => {
                                  const next = unlockSkillNode(rpg, node.id);
                                  if (next) onRpg(next);
                                }}
                                className={`w-full text-left rounded-lg px-2.5 py-2 text-xs border transition ${
                                  unlocked
                                    ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100 font-semibold'
                                    : unlockable
                                    ? node.keystone
                                      ? 'border-amber-400/70 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30 cursor-pointer'
                                      : 'border-white/25 bg-black/40 text-slate-100 hover:bg-white/10 cursor-pointer'
                                    : 'border-white/10 bg-black/25 text-slate-500 opacity-70 cursor-not-allowed'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span>T{node.tier} · {node.label}</span>
                                  <span className="text-[10px] uppercase tracking-wider">
                                    {unlocked ? 'Unlocked' : unlockable ? 'Unlock' : 'Locked'}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-300/90 mt-0.5">{node.bonusText}</div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {tab === 'settings' && (
            <div className="space-y-4">
              {/* 100% Offline Auto-Save & Encrypted Save-String Recovery */}
              <OfflineRecoveryPanel
                currentState={offlineSaveState}
                onStateRestored={onOfflineStateRestored}
              />

              {/* Cloud Account Card */}
              <div className="rounded-xl border border-sky-500/35 bg-stone-900/90 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Cloud className="h-4 w-4 text-sky-300" />
                    <h3 className="font-display text-sm font-bold text-stone-100">Cloud Save Sync</h3>
                  </div>
                  <span className="font-mono-num text-[10px] font-bold text-sky-300 uppercase">
                    {userDisplayName ? cloudSyncStatus : 'Local Only'}
                  </span>
                </div>
                {userDisplayName ? (
                  <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold text-stone-100">{userDisplayName}</div>
                      <div className="text-[11px] text-stone-400">Synced across devices with Firestore</div>
                    </div>
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-stone-700 bg-stone-800 px-3 text-xs font-bold text-stone-200 hover:bg-stone-700"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                ) : (
                  <div className="mt-2.5">
                    <p className="text-[11px] text-stone-400">
                      Sign in with Google to back up your Fountain ranks, Apo Shards, Runes, and Gear.
                    </p>
                    <button
                      type="button"
                      onClick={onSignInGoogle}
                      className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-sky-400 px-4 text-xs font-extrabold text-stone-950 active:scale-95"
                    >
                      <LogIn className="h-4 w-4" />
                      <span>Sign in with Google</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-4 rounded-xl border border-stone-800 bg-stone-900/90 p-4">
                <h3 className="font-display text-sm font-bold text-stone-100">Camera &amp; Game Feel</h3>
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="shake-slider" className="font-medium text-stone-300">
                      Screen Shake Intensity
                    </label>
                    <span className="font-mono-num font-bold text-amber-300">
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
                    className="mt-2 w-full accent-amber-400"
                  />
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-stone-800 bg-stone-950/70 p-3 text-xs">
                  <div>
                    <div className="font-bold text-stone-200">Reduced Camera Motion</div>
                    <div className="text-[11px] text-stone-400">Disables look-ahead &amp; finisher zoom-punch</div>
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
                    className="h-4 w-4 accent-emerald-400"
                  />
                </label>
              </div>

              <div className="space-y-3 rounded-xl border border-stone-800 bg-stone-900/90 p-4">
                <h3 className="font-display text-sm font-bold text-stone-100">Survivor Career</h3>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg border border-stone-800 bg-stone-950/80 p-2.5">
                    <div className="text-[10px] text-stone-400 uppercase">Best Wave</div>
                    <div className="mt-0.5 font-mono-num text-lg font-extrabold text-sky-300">Wave {bestWave}</div>
                  </div>
                  <div className="rounded-lg border border-stone-800 bg-stone-950/80 p-2.5">
                    <div className="text-[10px] text-stone-400 uppercase">High Score</div>
                    <div className="mt-0.5 font-mono-num text-lg font-extrabold text-amber-300">
                      {bestScore.toLocaleString()}
                    </div>
                  </div>
                </div>

                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-red-500/40 bg-red-950/50 px-3 text-xs font-bold text-red-200 hover:bg-red-900/60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Reset Local Save Data</span>
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmReset(false);
                        onResetSave();
                      }}
                      className="min-h-[44px] flex-1 rounded-lg bg-red-600 px-3 text-xs font-extrabold text-white hover:bg-red-500"
                    >
                      Confirm Wipe
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="min-h-[44px] rounded-lg bg-stone-800 px-3 text-xs font-bold text-stone-200"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
    </FadeTransition>
  );
};
