import React, { useRef, useState } from 'react';
import { Sparkles, Trash2, X } from 'lucide-react';
import { AccessibilitySettings } from '../game/constants';
import { CLASSES, ELEMENTS, Loadout } from '../game/loadout';
import { BURSTS, SKILLS } from '../game/skills';
import {
  ARTIFACT_SETS,
  ARTIFACT_SLOTS,
  Artifact,
  Item,
  MATERIAL_INFO,
  MAX_CHAR_LEVEL,
  RpgState,
  SLOT_LABEL,
  STAT_LABEL,
  StatBlock,
  activeSetBonuses,
  artifactMain,
  autoEquipBest,
  charLevelCost,
  equipItem,
  equippedItems,
  fmtStat,
  isEquipped,
  itemLevelCost,
  itemMaxLevel,
  levelUpCharacter,
  levelUpItem,
  unequipItem,
  weaponAtk,
  weaponSub,
} from '../game/rpg';
import { ClassEmblem, ElementEmblem } from './GameEmblems';

export type MenuTab = 'character' | 'bag' | 'settings';

interface Props {
  tab: MenuTab;
  onTab: (t: MenuTab) => void;
  onClose: () => void;
  rpg: RpgState;
  onRpg: (next: RpgState) => void;
  loadout: Loadout;
  stats: StatBlock;
  energy: number;
  accessibility: AccessibilitySettings;
  onAccessibilityChange: (next: AccessibilitySettings) => void;
  bestScore: number;
  bestWave: number;
  onResetSave: () => void;
  onUpgradeEffect?: () => void;
  onDragRotate?: (dx: number) => void;
}

const stars = (n: number) => '★'.repeat(n);

function itemTitle(i: Item) {
  return i.name;
}

function itemLines(i: Item): string[] {
  if (i.kind === 'weapon') {
    const sub = weaponSub(i);
    return [`Base ATK ${weaponAtk(i)}`, `${STAT_LABEL[sub.stat]} ${fmtStat(sub.stat, sub.value)}`];
  }
  const m = artifactMain(i);
  return [
    `${STAT_LABEL[m.stat]} ${fmtStat(m.stat, m.value)}`,
    ...i.subs.map((s) => `· ${STAT_LABEL[s.stat]} ${fmtStat(s.stat, s.value * (1 + 0.04 * i.level))}`),
  ];
}

export const CharacterMenu: React.FC<Props> = ({
  tab,
  onTab,
  onClose,
  rpg,
  onRpg,
  loadout,
  stats,
  energy,
  accessibility,
  onAccessibilityChange,
  bestScore,
  bestWave,
  onResetSave,
  onUpgradeEffect,
  onDragRotate,
}) => {
  const [filter, setFilter] = useState<'weapon' | 'artifact' | 'material'>('weapon');
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const dragXRef = useRef<number | null>(null);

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
    onTab('bag');
  };
  const btn = 'min-h-[40px] rounded-lg px-3 text-xs font-bold transition-transform active:scale-95 disabled:opacity-40';

  const statRows: Array<[string, string]> = [
    ['HP', `${stats.hp}`],
    ['ATK', `${stats.atk.toFixed(0)}`],
    ['DEF', `${stats.def}`],
    ['CRIT Rate', `${(stats.critRate * 100).toFixed(1)}%`],
    ['CRIT DMG', `${(stats.critDmg * 100).toFixed(1)}%`],
    ['Energy Recharge', `${(stats.er * 100).toFixed(0)}%`],
    ['Damage Bonus', `${(stats.elemDmg * 100).toFixed(1)}%`],
  ];

  return (
    <div
      className="pointer-events-none fixed inset-0 z-50 flex select-none items-center justify-between px-3 py-3 sm:px-6 sm:py-5"
    >
      {/* Top-Left Floating Element / Class Header */}
      <div className="pointer-events-auto fixed top-3 left-3 z-50 flex items-center gap-2.5 sm:top-5 sm:left-6">
        <span
          className="flex h-9 w-9 items-center justify-center rounded-full border bg-stone-950/55 shadow-lg backdrop-blur-md"
          style={{ borderColor: `${el.color}88`, color: el.color }}
        >
          <ElementEmblem element={loadout.element} className="h-5 w-5" />
        </span>
        <div className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
          <div className="text-xs font-semibold tracking-wider text-stone-200">
            <span style={{ color: el.color }}>{el.name}</span> / {cls.name}
          </div>
          <div className="font-mono-num text-[10px] text-stone-300/90">
            Books {rpg.materials.book} · Ore {rpg.materials.ore}
          </div>
        </div>
      </div>

      {/* Top-Right Floating Circular Close (X) Button */}
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto fixed top-3 right-3 z-50 flex h-10 w-10 items-center justify-center rounded-full border border-stone-200/35 bg-stone-950/55 text-stone-100 shadow-lg backdrop-blur-md transition hover:scale-105 hover:bg-stone-900/75 active:scale-95 sm:top-5 sm:right-6"
      >
        <X className="h-5 w-5" />
      </button>

      {/* Left Floating Vertical Nav Tabs (No Party Strip, No Opaque Box) */}
      <nav
        aria-label="Character menu sections"
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto z-40 flex flex-col gap-2.5 pl-1 sm:pl-2"
      >
        {([
          { id: 'character' as MenuTab, label: 'Attributes' },
          { id: 'bag' as MenuTab, label: 'Weapons & Gear' },
          { id: 'settings' as MenuTab, label: 'Settings' },
        ]).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setConfirmReset(false);
                onTab(item.id);
              }}
              className={`group flex items-center gap-2.5 rounded-full px-3 py-1.5 text-left transition-all ${
                active
                  ? 'bg-stone-950/55 text-white shadow-lg backdrop-blur-md'
                  : 'text-stone-200/85 hover:bg-stone-950/35 hover:text-white'
              }`}
              style={active ? { borderLeft: `2px solid ${el.color}` } : undefined}
            >
              <span
                className={`inline-block h-2 w-2 rotate-45 transition-transform ${
                  active ? 'scale-125' : 'bg-stone-300/70 group-hover:scale-110'
                }`}
                style={active ? { backgroundColor: el.color, boxShadow: `0 0 10px ${el.color}` } : undefined}
              />
              <span className="font-display text-sm font-semibold tracking-wide drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] sm:text-base">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Center Open 3D Character Viewport — Transparent Drag-to-Rotate Zone */}
      <div
        aria-label="Drag to rotate character"
        className="pointer-events-auto h-[72vh] flex-1 cursor-grab active:cursor-grabbing"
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

      {/* Right Floating Compact Translucent Panel */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto z-40 mt-10 flex max-h-[82vh] w-full max-w-[320px] flex-col overflow-hidden rounded-2xl border bg-stone-950/50 text-stone-100 shadow-2xl backdrop-blur-md sm:max-w-[380px]"
        style={{ borderColor: `${el.color}55` }}
      >
        <div className="overflow-y-auto p-3 sm:p-4">
          {tab === 'character' && (
            <div className="flex flex-col gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-lg border"
                    style={{ borderColor: el.color, backgroundColor: `${el.color}22`, color: el.color }}
                  >
                    <ClassEmblem servantClass={loadout.servantClass} className="h-5 w-5" />
                  </span>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h2 className="font-display text-xl font-bold">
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
                <div className="mt-3 flex items-center justify-between rounded-lg border border-stone-800 bg-stone-900 p-2.5">
                  <div className="text-sm font-bold">
                    Lv. {rpg.charLevel}
                    <span className="text-stone-500"> / {MAX_CHAR_LEVEL}</span>
                  </div>
                  <button
                    type="button"
                    className={`${btn} text-stone-950`}
                    style={{ backgroundColor: el.color }}
                    disabled={rpg.charLevel >= MAX_CHAR_LEVEL || rpg.materials.book < charLevelCost(rpg.charLevel)}
                    onClick={() => {
                      const n = levelUpCharacter(rpg);
                      if (n) onRpg(n);
                    }}
                  >
                    Level Up ({charLevelCost(rpg.charLevel)} Books)
                  </button>
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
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
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-400">Equipment</h3>
                  <button
                    type="button"
                    onClick={() => onRpg(autoEquipBest(rpg, loadout))}
                    className="inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 transition-colors hover:bg-amber-500/25 active:scale-95"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                    <span>Auto-Equip Best</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => (weapon ? openItem(weapon.id, 'weapon') : (setFilter('weapon'), onTab('bag')))}
                  className="mb-1.5 flex min-h-[44px] w-full items-center justify-between rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-left text-xs hover:border-stone-500"
                >
                  <span>
                    <b>{weapon ? weapon.name : 'No weapon'}</b>{' '}
                    {weapon && (
                      <span className="text-amber-400">
                        {stars(weapon.rarity)} Lv.{weapon.level}
                      </span>
                    )}
                  </span>
                  <span className="text-stone-400">{weapon ? `ATK ${weaponAtk(weapon)}` : 'Weapon'}</span>
                </button>
                {ARTIFACT_SLOTS.map((slot) => {
                  const a = artifacts.find((x) => x.slot === slot);
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => (a ? openItem(a.id, 'artifact') : (setFilter('artifact'), onTab('bag')))}
                      className="mb-1.5 flex min-h-[44px] w-full items-center justify-between rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-left text-xs hover:border-stone-500"
                    >
                      <span>
                        <span className="text-stone-500">{SLOT_LABEL[slot]}</span>
                        <br />
                        <b>{a ? a.name : 'Empty'}</b>{' '}
                        {a && <span className="text-[10px] text-amber-400">{stars(a.rarity)}</span>}
                      </span>
                      <span className="text-right text-stone-400">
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
                <h3 className="mb-1 mt-3 text-xs font-bold uppercase tracking-wider text-stone-400">Set Bonuses</h3>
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
              <div className="mb-3 flex gap-2">
                {(['weapon', 'artifact', 'material'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      setFilter(f);
                      setSelected(null);
                    }}
                    className={`${btn} ${filter === f ? 'bg-stone-100 text-stone-950' : 'bg-stone-900 text-stone-300'}`}
                  >
                    {f === 'weapon' ? `Weapons (${rpg.weapons.length})` : f === 'artifact' ? `Artifacts (${rpg.artifacts.length})` : 'Materials'}
                  </button>
                ))}
              </div>

              {filter === 'material' ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {(Object.keys(MATERIAL_INFO) as Array<keyof typeof MATERIAL_INFO>).map((k) => (
                    <div key={k} className="rounded-lg border border-stone-700 bg-stone-900 p-3 text-xs">
                      <div className="flex justify-between">
                        <b>{MATERIAL_INFO[k].name}</b>
                        <span className="font-mono-num text-amber-300">×{rpg.materials[k]}</span>
                      </div>
                      <p className="mt-1 text-stone-400">{MATERIAL_INFO[k].desc}</p>
                    </div>
                  ))}
                  <p className="text-[11px] text-stone-500 sm:col-span-2">
                    Defeat street Elites and Wave-5 Alpha Ironclad Husks for guaranteed 4★–5★ Artifacts and upgrade materials.
                  </p>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-[1fr_16rem]">
                  <div className="grid max-h-[360px] grid-cols-2 gap-2 overflow-y-auto pr-1 lg:grid-cols-3">
                    {items.map((i) => (
                      <button
                        key={i.id}
                        type="button"
                        onClick={() => setSelected(i.id)}
                        className={`min-h-[44px] rounded-lg border p-2 text-left text-xs transition-colors ${
                          selected === i.id
                            ? 'border-amber-400 bg-amber-500/10'
                            : 'border-stone-700 bg-stone-900 hover:border-stone-500'
                        }`}
                      >
                        <div className="font-bold">{itemTitle(i)}</div>
                        <div className={i.rarity >= 5 ? 'text-amber-300' : i.rarity === 4 ? 'text-purple-400' : 'text-sky-400'}>
                          {stars(i.rarity)} <span className="text-stone-400">Lv.{i.level}</span>
                        </div>
                        {i.kind === 'artifact' && (
                          <div className="text-[10px] text-stone-500">
                            {SLOT_LABEL[(i as Artifact).slot].split(' ')[0]} ·{' '}
                            {ARTIFACT_SETS[(i as Artifact).setId]?.name ?? (i as Artifact).setId}
                          </div>
                        )}
                        {isEquipped(rpg, i.id) && <div className="text-[10px] font-bold text-emerald-400">Equipped</div>}
                      </button>
                    ))}
                  </div>
                  <div className="rounded-lg border border-stone-700 bg-stone-900 p-3 text-xs">
                    {!sel || sel.kind !== filter ? (
                      <p className="text-stone-500">Select an item to inspect it.</p>
                    ) : (
                      <>
                        <div className="font-display text-base font-bold">{sel.name}</div>
                        <div className="text-amber-400">
                          {stars(sel.rarity)}{' '}
                          <span className="text-stone-400">
                            Lv.{sel.level}/{itemMaxLevel(sel)}
                          </span>
                        </div>
                        {sel.kind === 'weapon' && <p className="mt-1 text-stone-400">{sel.desc}</p>}
                        {sel.kind === 'artifact' && ARTIFACT_SETS[sel.setId] && (
                          <p className="mt-1 text-stone-400">
                            {SLOT_LABEL[sel.slot]} · {ARTIFACT_SETS[sel.setId].name}
                            <br />
                            2pc: {ARTIFACT_SETS[sel.setId].twoDesc}
                            <br />
                            4pc: {ARTIFACT_SETS[sel.setId].fourDesc}
                          </p>
                        )}
                        <ul className="mt-2 space-y-0.5 text-stone-200">
                          {itemLines(sel).map((l) => (
                            <li key={l}>{l}</li>
                          ))}
                        </ul>
                        <div className="mt-3 flex flex-col gap-2">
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
                              {sel.kind === 'weapon'
                                ? rpg.equippedWeapon
                                  ? 'Swap In Weapon'
                                  : 'Equip'
                                : rpg.equippedArtifacts[sel.slot]
                                ? 'Swap In Artifact'
                                : 'Equip'}
                            </button>
                          )}
                          <button
                            type="button"
                            className={`${btn} bg-stone-100 text-stone-950`}
                            disabled={sel.level >= itemMaxLevel(sel) || rpg.materials.ore < itemLevelCost(sel)}
                            onClick={() => {
                              const n = levelUpItem(rpg, sel.id);
                              if (n) onRpg(n);
                            }}
                          >
                            {sel.level >= itemMaxLevel(sel) ? 'Max Level' : `Level Up (${itemLevelCost(sel)} Ore)`}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'settings' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-4 rounded-xl border border-stone-800 bg-stone-900/90 p-4">
                <h3 className="font-display text-sm font-bold text-stone-100">Camera & Game Feel</h3>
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
                  <p className="mt-1 text-[11px] text-stone-500">
                    Scales trauma-based camera shake on melee finishers, Boss slams, and Bursts.
                  </p>
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-stone-800 bg-stone-950/70 p-3 text-xs">
                  <div>
                    <div className="font-bold text-stone-200">Reduced Camera Motion</div>
                    <div className="text-[11px] text-stone-400">Disables camera look-ahead & finisher zoom-punch</div>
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

              <div className="flex flex-col justify-between space-y-4 rounded-xl border border-stone-800 bg-stone-900/90 p-4">
                <div>
                  <h3 className="font-display text-sm font-bold text-stone-100">Survivor Career & Save Data</h3>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg border border-stone-800 bg-stone-950/80 p-2.5">
                      <div className="text-[10px] uppercase text-stone-400">Best Wave</div>
                      <div className="mt-0.5 font-mono-num text-lg font-extrabold text-sky-300">Wave {bestWave}</div>
                    </div>
                    <div className="rounded-lg border border-stone-800 bg-stone-950/80 p-2.5">
                      <div className="text-[10px] uppercase text-stone-400">High Score</div>
                      <div className="mt-0.5 font-mono-num text-lg font-extrabold text-amber-300">
                        {bestScore.toLocaleString()}
                      </div>
                    </div>
                  </div>
                  <p className="mt-2 text-[11px] text-stone-400">
                    Character level, weapons, artifacts, and high scores auto-save automatically in your browser.
                  </p>
                </div>

                <div className="pt-2">
                  {!confirmReset ? (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-red-500/40 bg-red-950/50 px-3 text-xs font-bold text-red-200 hover:bg-red-900/60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Reset All Save Data</span>
                    </button>
                  ) : (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmReset(false);
                          onResetSave();
                        }}
                        className="min-h-[40px] flex-1 rounded-lg bg-red-600 px-3 text-xs font-extrabold text-white hover:bg-red-500"
                      >
                        Confirm Wipe
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="min-h-[40px] rounded-lg bg-stone-800 px-3 text-xs font-bold text-stone-200"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
