import React, { useMemo, useState } from 'react';
import {
  CombatSwordsIcon,
  FlameEssenceIcon,
  LightningSurgeIcon,
  PadlockLockedIcon,
  ShieldCrestIcon,
  SkillOrbitIcon,
  SparkleStarIcon,
} from './FantasyIcons';
import { ELEMENTS, ServantClass } from '../game/loadout';
import { MOVESETS_V2 } from '../game/movesetsV2';
import { RpgState, getMaxTalentLevel, getTalentLevel, levelUpTalent } from '../game/rpg';
import {
  TALENT_SLOTS,
  TALENT_SLOT_SHORT,
  TalentSlot,
  buildTalentDetailView,
  getTalentUpgradeCost,
} from '../game/talents';
import { ElementEmblem } from './GameEmblems';
import { GEM_EFFECT_TITLE, formatGemEffectDetail, formatGemEffectShort } from '../game/gemEffects';

interface CombatTalentsMenuProps {
  rpg: RpgState;
  servantClass: ServantClass;
  onRpg: (next: RpgState) => void;
  onDragRotate?: (dx: number) => void;
}

const SLOT_ICON: Record<TalentSlot, React.ComponentType<{ className?: string }>> = {
  normal: CombatSwordsIcon,
  charge: FlameEssenceIcon,
  skill: LightningSurgeIcon,
  parry: ShieldCrestIcon,
  burst: SkillOrbitIcon,
};

export const CombatTalentsMenu: React.FC<CombatTalentsMenuProps> = ({
  rpg,
  servantClass,
  onRpg,
  onDragRotate,
}) => {
  const [selected, setSelected] = useState<TalentSlot | 'passive'>('normal');
  const [detailTab, setDetailTab] = useState<'info' | 'attributes'>('info');
  const [justLeveledSlot, setJustLeveledSlot] = useState<TalentSlot | null>(null);

  const v2 = MOVESETS_V2[servantClass];
  const exp = rpg.bankedExp ?? 0;
  const dust = rpg.materials?.aetherDust ?? 0;
  const shards = rpg.apoShards ?? 0;

  const maxTalentLv = getMaxTalentLevel(rpg.fountainStatueLevel);
  const detail = useMemo(() => {
    if (selected === 'passive') return null;
    return buildTalentDetailView(servantClass, selected, getTalentLevel(rpg, selected), maxTalentLv);
  }, [maxTalentLv, rpg, selected, servantClass]);

  const upgradeCost =
    selected !== 'passive' && detail ? getTalentUpgradeCost(detail.level, maxTalentLv) : null;
  const isMaxed = detail ? detail.level >= maxTalentLv : false;
  const canAfford = upgradeCost
    ? exp >= upgradeCost.exp && dust >= upgradeCost.dust && shards >= upgradeCost.shards
    : false;
  const canLevelUp = Boolean(selected !== 'passive' && upgradeCost && canAfford);

  const handleLevelUp = () => {
    if (selected === 'passive') return;
    const next = levelUpTalent(rpg, selected);
    if (!next) return;
    onRpg(next);
    setJustLeveledSlot(selected);
    window.setTimeout(() => {
      setJustLeveledSlot((cur) => (cur === selected ? null : cur));
    }, 350);
  };

  const slottedEl = selected !== 'passive' ? rpg.equippedStones?.[selected] ?? null : null;
  const slottedDef = slottedEl ? ELEMENTS[slottedEl] : null;
  const ActiveIcon = selected === 'passive' ? SparkleStarIcon : SLOT_ICON[selected];
  const ringColor = slottedDef ? slottedDef.color : '#e2d7c2';

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onDragRotate) return;
    const startX = e.clientX;
    let lastX = startX;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - lastX;
      lastX = ev.clientX;
      onDragRotate(dx);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div className="pointer-events-none relative z-40 flex h-full min-h-0 w-full flex-1 items-stretch justify-between gap-[clamp(8px,1.5vw,20px)] overflow-hidden">
      {/* Left Genshin-Style Talent Detail Drawer (semi-opaque, zero backdrop blur) */}
      <aside
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto flex h-full w-[clamp(248px,34vw,372px)] shrink-0 flex-col justify-between overflow-hidden rounded-2xl border border-[#cbbba0]/45 bg-slate-900/92 text-stone-100 shadow-2xl"
      >
        <div className="flex min-h-0 flex-1 flex-col p-3 pb-2">
          {/* Header Emblem + Title + Level */}
          <div className="flex flex-col items-center text-center shrink-0">
            <span className="text-[10.5px] font-medium tracking-wide text-stone-300/90">
              {selected === 'passive' ? 'Signature Passive' : detail?.kicker}
            </span>
            <div
              style={{
                borderColor: `${ringColor}aa`,
                boxShadow: `0 0 18px ${ringColor}2e`,
              }}
              className="mt-1.5 flex aspect-square h-[46px] w-[46px] items-center justify-center rounded-full border-2 bg-slate-800/85 text-stone-100 transition-transform duration-200"
            >
              <ActiveIcon className="h-[52%] w-[52%]" />
            </div>
            <h2 className="mt-1.5 font-display text-[15px] font-bold leading-tight text-stone-50">
              {selected === 'passive' ? v2.passiveName : detail?.title}
            </h2>
            <div className="mt-0.5 flex items-center gap-1.5 font-mono-num text-[11px] text-stone-300">
              {selected === 'passive' ? (
                <span>Innate Class Trait</span>
              ) : (
                <>
                  <span
                    className={
                      justLeveledSlot === selected
                        ? 'font-bold text-amber-300 transition-colors'
                        : 'font-semibold text-stone-100'
                    }
                  >
                    Lv. {detail?.level}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span style={{ color: slottedDef ? slottedDef.color : '#cbd5e1' }}>
                    {slottedDef ? slottedDef.name : 'Plain'}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Segmented Info / Attributes Toggle */}
          {selected !== 'passive' && (
            <div className="mt-2.5 grid shrink-0 grid-cols-2 rounded-full bg-slate-950/65 p-0.5">
              <button
                type="button"
                onClick={() => setDetailTab('info')}
                className={`ui-hit-floor min-h-[34px] rounded-full px-2 text-[11px] font-bold transition-colors whitespace-nowrap ${
                  detailTab === 'info'
                    ? 'bg-[#efe8d8] text-slate-900 shadow-sm'
                    : 'text-stone-300 hover:text-white'
                }`}
              >
                Talent Info
              </button>
              <button
                type="button"
                onClick={() => setDetailTab('attributes')}
                className={`ui-hit-floor min-h-[34px] rounded-full px-2 text-[11px] font-bold transition-colors whitespace-nowrap ${
                  detailTab === 'attributes'
                    ? 'bg-[#efe8d8] text-slate-900 shadow-sm'
                    : 'text-stone-300 hover:text-white'
                }`}
              >
                Skill Attributes
              </button>
            </div>
          )}

          {/* Scrollable Info / Attributes Content */}
          <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1 text-[12.5px] leading-relaxed">
            {selected === 'passive' ? (
              <div className="space-y-4">
                <div>
                  <h3 className="text-xs font-bold text-amber-300">Combat Role &amp; Archetype</h3>
                  <p className="mt-1 text-stone-200">{v2.archetype}</p>
                </div>
                <div>
                  <h3 className="text-xs font-bold text-amber-300">Passive Effect</h3>
                  <p className="mt-1 text-stone-200">{v2.passiveRole}</p>
                </div>
                <div>
                  <h3 className="text-xs font-bold text-amber-300">Weapon &amp; Poise</h3>
                  <p className="mt-1 font-mono-num text-stone-300">
                    {v2.weaponName} ({v2.weaponStat}) · Base Poise {v2.poiseMult.toFixed(2)}×
                  </p>
                </div>
              </div>
            ) : detailTab === 'info' ? (
              <div className="space-y-4">
                {detail?.sections.map((sec) => (
                  <div key={sec.heading}>
                    <h3 className="text-xs font-bold text-amber-300">{sec.heading}</h3>
                    <p className="mt-1 text-stone-200">{sec.body}</p>
                  </div>
                ))}
                {detail?.passiveHint && (
                  <div className="border-t border-white/10 pt-3">
                    <h3 className="text-xs font-bold text-stone-300">Class Synergy</h3>
                    <p className="mt-1 text-stone-300/90">{detail.passiveHint}</p>
                  </div>
                )}
                <div
                  className="rounded-lg border p-2.5 text-[11.5px] leading-snug"
                  style={{
                    borderColor: slottedDef ? `${slottedDef.color}66` : 'rgba(255,255,255,0.12)',
                    backgroundColor: slottedDef ? `${slottedDef.color}14` : 'rgba(255,255,255,0.03)',
                  }}
                >
                  {slottedEl && slottedDef && detail ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold" style={{ color: slottedDef.color }}>
                          {slottedDef.name} Gem · {GEM_EFFECT_TITLE[slottedEl]}
                        </span>
                        <span className="font-mono-num text-[10px] text-stone-300">
                          Lv. {detail.level}
                        </span>
                      </div>
                      <p className="mt-1 text-stone-200">
                        {formatGemEffectDetail(slottedEl, detail.level, selected)}
                      </p>
                      {!isMaxed && (
                        <div className="mt-1.5 font-mono-num text-[10.5px] text-emerald-300">
                          Next Lv. {detail.level + 1}: {formatGemEffectShort(slottedEl, detail.level + 1, selected)}
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="text-stone-400">
                      Socket an Elemental Stone in this slot to unlock its passive gem effect (scales with talent level).
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="divide-y divide-white/10">
                {detail?.attributes.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-start justify-between gap-2 py-2"
                  >
                    <span className="text-[11.5px] text-stone-300">{row.label}</span>
                    <div className="text-right font-mono-num text-[11.5px] shrink-0">
                      <span
                        className={
                          justLeveledSlot === selected
                            ? 'font-bold text-amber-300'
                            : 'font-semibold text-stone-100'
                        }
                      >
                        {row.current}
                      </span>
                      {row.next && (
                        <div className="text-[10.5px] text-emerald-300">
                          → {row.next}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Level Up Bar */}
        <div className="shrink-0 border-t border-white/10 bg-slate-950/55 px-3 py-2">
          {selected === 'passive' ? (
            <div className="text-center text-[11px] font-medium text-stone-400">
              Unlocked automatically with this Servant class
            </div>
          ) : isMaxed ? (
            <div className="flex min-h-[40px] items-center justify-center rounded-full border border-emerald-400/35 bg-emerald-950/45 text-[11.5px] font-bold text-emerald-300">
              Max Level (Lv. {maxTalentLv})
            </div>
          ) : (
            <div className="space-y-1.5">
              {upgradeCost && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 font-mono-num text-[10.5px] text-stone-300">
                  <span className={exp < upgradeCost.exp ? 'font-bold text-rose-300' : 'text-sky-200'}>
                    {upgradeCost.exp.toLocaleString()} EXP
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={dust < upgradeCost.dust ? 'font-bold text-rose-300' : 'text-violet-200'}>
                    {upgradeCost.dust.toLocaleString()} Dust
                  </span>
                  {upgradeCost.shards > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className={shards < upgradeCost.shards ? 'font-bold text-rose-300' : 'text-amber-200'}>
                        {upgradeCost.shards} {upgradeCost.shards === 1 ? 'Shard' : 'Shards'}
                      </span>
                    </>
                  )}
                </div>
              )}
              <button
                type="button"
                disabled={!canLevelUp}
                onClick={handleLevelUp}
                className="ui-hit-floor flex min-h-[40px] w-full items-center justify-center gap-2 rounded-full bg-[#efe8d8] px-4 text-[12.5px] font-extrabold tracking-wide text-slate-900 shadow-lg transition hover:bg-white active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-700/80 disabled:text-stone-400 whitespace-nowrap"
              >
                <span>Level Up</span>
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Center Open 3D Character Inspection Zone */}
      <div
        onPointerDown={handlePointerDown}
        className="pointer-events-auto flex-1 cursor-grab active:cursor-grabbing"
        aria-label="Drag to rotate 3D Servant preview"
      />

      {/* Right Vertical Talent Selector List */}
      <aside
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto flex h-full w-[clamp(178px,24vw,264px)] shrink-0 flex-col justify-center overflow-y-auto py-0.5 pr-0.5"
      >
        {/* Stacked 5 Active Talents + Read-Only Passive */}
        <div className="flex flex-col gap-1.5">
          {TALENT_SLOTS.map((slot) => {
            const Icon = SLOT_ICON[slot];
            const lv = getTalentLevel(rpg, slot);
            const isSel = selected === slot;
            const eqStone = rpg.equippedStones?.[slot] ?? null;
            const eqDef = eqStone ? ELEMENTS[eqStone] : null;
            const stepCost = getTalentUpgradeCost(lv, maxTalentLv);
            const upgradable = stepCost
              ? exp >= stepCost.exp && dust >= stepCost.dust && shards >= stepCost.shards
              : false;

            return (
              <button
                key={slot}
                type="button"
                onClick={() => setSelected(slot)}
                aria-pressed={isSel}
                className="group flex min-h-[44px] items-center justify-end gap-2.5 rounded-full text-right transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                <div
                  className={`min-w-0 rounded-full px-2.5 py-0.5 transition-colors ${
                    isSel ? 'bg-slate-950/80' : 'bg-slate-950/58 group-hover:bg-slate-950/75'
                  }`}
                >
                  <div
                    className={`truncate font-display text-[12px] leading-tight font-bold ${
                      isSel ? 'text-white' : 'text-stone-100/95 group-hover:text-white'
                    }`}
                  >
                    {TALENT_SLOT_SHORT[slot]}
                  </div>
                  <div className="flex items-center justify-end gap-1 font-mono-num text-[10px] leading-tight">
                    <span className={lv >= maxTalentLv ? 'font-bold text-emerald-300' : upgradable ? 'font-bold text-amber-300' : 'text-stone-300'}>
                      Lv. {lv}
                    </span>
                    {eqDef && (
                      <>
                        <span className="text-stone-400" aria-hidden="true">·</span>
                        <span style={{ color: eqDef.color }} className="font-semibold">
                          {eqDef.name}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <span
                  style={{
                    borderColor: isSel ? (eqDef?.color ?? '#efe8d8') : eqDef ? `${eqDef.color}88` : 'rgba(226,215,194,0.55)',
                    boxShadow: isSel
                      ? `0 0 16px ${eqDef?.color ?? '#efe8d8'}66`
                      : '0 3px 10px rgba(0,0,0,0.4)',
                  }}
                  className={`relative flex aspect-square h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full border-2 bg-slate-900/92 text-stone-100 transition-transform duration-150 ${
                    isSel ? 'scale-105' : 'group-hover:scale-105'
                  }`}
                >
                  <Icon className="h-[50%] w-[50%]" />
                  {eqStone && (
                    <span
                      title={`${ELEMENTS[eqStone].name} Stone`}
                      className="absolute -right-0.5 -bottom-0.5 flex aspect-square h-4 w-4 items-center justify-center rounded-full border border-slate-950 bg-slate-900 p-0.5 shadow"
                    >
                      <ElementEmblem element={eqStone} className="h-full w-full" />
                    </span>
                  )}
                </span>
              </button>
            );
          })}

          <div className="my-0.5 ml-auto h-px w-3/4 bg-slate-900/35" />

          {/* Read-only Signature Passive Entry */}
          <button
            type="button"
            onClick={() => setSelected('passive')}
            aria-pressed={selected === 'passive'}
            className="group flex min-h-[44px] items-center justify-end gap-2.5 rounded-full text-right transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-amber-300"
          >
            <div
              className={`min-w-0 rounded-full px-2.5 py-0.5 transition-colors ${
                selected === 'passive' ? 'bg-slate-950/80' : 'bg-slate-950/58 group-hover:bg-slate-950/75'
              }`}
            >
              <div
                className={`truncate font-display text-[11.5px] leading-tight font-bold ${
                  selected === 'passive' ? 'text-white' : 'text-stone-100/95 group-hover:text-white'
                }`}
              >
                {v2.passiveName}
              </div>
              <div className="text-[9.5px] leading-tight text-stone-300">
                Signature Passive
              </div>
            </div>

            <span
              className={`relative flex aspect-square h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full border-2 bg-slate-900/90 text-amber-200 transition-transform duration-150 ${
                selected === 'passive'
                  ? 'scale-105 border-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.4)]'
                  : 'border-white/30 group-hover:scale-105'
              }`}
            >
              <SparkleStarIcon className="h-[48%] w-[48%]" />
              <span className="sr-only">Passive Trait</span>
              <span
                aria-hidden="true"
                className="absolute -right-0.5 -bottom-0.5 flex aspect-square h-4 w-4 items-center justify-center rounded-full border border-slate-950 bg-slate-800 text-stone-300"
              >
                <PadlockLockedIcon className="h-[62%] w-[62%]" />
              </span>
            </span>
          </button>
        </div>
      </aside>
    </div>
  );
};
