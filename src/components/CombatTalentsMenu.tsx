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
import { RpgState, getTalentLevel, levelUpTalent } from '../game/rpg';
import {
  MAX_TALENT_LEVEL,
  TALENT_SLOTS,
  TALENT_SLOT_SHORT,
  TalentSlot,
  buildTalentDetailView,
  getTalentUpgradeCost,
} from '../game/talents';
import { ElementEmblem } from './GameEmblems';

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
  const gold = rpg.gold ?? 0;
  const shards = rpg.apoShards ?? 0;

  const detail = useMemo(() => {
    if (selected === 'passive') return null;
    return buildTalentDetailView(servantClass, selected, getTalentLevel(rpg, selected));
  }, [rpg, selected, servantClass]);

  const upgradeCost =
    selected !== 'passive' && detail ? getTalentUpgradeCost(detail.level) : null;
  const isMaxed = detail ? detail.level >= MAX_TALENT_LEVEL : false;
  const canAfford = upgradeCost
    ? gold >= upgradeCost.gold && shards >= upgradeCost.shards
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
    <div className="pointer-events-none relative z-40 mt-[clamp(30px,6.5dvh,46px)] flex h-[83dvh] w-full flex-1 items-stretch justify-between gap-[clamp(12px,2vw,28px)]">
      {/* Left Genshin-Style Frosted Talent Detail Drawer */}
      <aside
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto flex w-[clamp(270px,31vw,390px)] shrink-0 flex-col justify-between overflow-hidden rounded-2xl border border-[#cbbba0]/45 bg-slate-900/92 text-stone-100 shadow-2xl"
      >
        <div className="flex min-h-0 flex-1 flex-col p-[clamp(16px,2.2dvh,22px)] pb-3">
          {/* Header Emblem + Title + Level */}
          <div className="flex flex-col items-center text-center">
            <span className="text-[11px] font-medium tracking-wide text-stone-300/90">
              {selected === 'passive' ? 'Signature Passive' : detail?.kicker}
            </span>
            <div
              style={{
                borderColor: `${ringColor}aa`,
                boxShadow: `0 0 20px ${ringColor}2e`,
              }}
              className="mt-2.5 flex h-[clamp(48px,7.5dvh,62px)] w-[clamp(48px,7.5dvh,62px)] items-center justify-center rounded-full border-2 bg-slate-800/80 text-stone-100 transition-transform duration-200"
            >
              <ActiveIcon className="h-[52%] w-[52%]" />
            </div>
            <h2 className="mt-2.5 font-display text-[clamp(15px,1.5vw,19px)] font-bold leading-snug text-stone-50">
              {selected === 'passive' ? v2.passiveName : detail?.title}
            </h2>
            <div className="mt-0.5 flex items-center gap-2 font-mono-num text-xs text-stone-300">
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
            <div className="mt-4 grid grid-cols-2 rounded-full bg-slate-950/60 p-1">
              <button
                type="button"
                onClick={() => setDetailTab('info')}
                className={`rounded-full py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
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
                className={`rounded-full py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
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
        <div className="border-t border-white/10 bg-slate-950/45 px-5 py-3.5">
          {selected === 'passive' ? (
            <div className="text-center text-xs font-medium text-stone-400">
              Unlocked automatically with this Servant class
            </div>
          ) : isMaxed ? (
            <div className="flex min-h-[42px] items-center justify-center rounded-full border border-emerald-400/35 bg-emerald-950/45 text-xs font-bold text-emerald-300">
              Max Level (Lv. {MAX_TALENT_LEVEL})
            </div>
          ) : (
            <div className="space-y-2">
              {upgradeCost && (
                <div className="flex items-center justify-center gap-2 font-mono-num text-[11px] text-stone-300">
                  <span className={gold < upgradeCost.gold ? 'font-bold text-rose-300' : 'text-amber-200'}>
                    {upgradeCost.gold.toLocaleString()} Gold
                  </span>
                  {upgradeCost.shards > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className={shards < upgradeCost.shards ? 'font-bold text-rose-300' : 'text-sky-200'}>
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
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full bg-[#efe8d8] px-5 py-2 text-xs font-extrabold tracking-wide text-slate-900 shadow-lg transition hover:bg-white active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-700/80 disabled:text-stone-400 whitespace-nowrap"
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

      {/* Right Currency Header & Vertical Talent Selector List */}
      <aside
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto flex w-[clamp(220px,24vw,300px)] shrink-0 flex-col justify-between py-1"
      >
        {/* Top-Right Currency Wallet */}
        <div className="flex items-center justify-end gap-3 px-2 font-mono-num text-xs font-bold text-stone-100 drop-shadow">
          <span className="text-amber-300">{gold.toLocaleString()} Gold</span>
          <span className="text-stone-400" aria-hidden="true">·</span>
          <span className="text-sky-300">{shards} Shards</span>
        </div>

        {/* Stacked 5 Active Talents + Read-Only Passive */}
        <div className="my-auto flex flex-col gap-3">
          {TALENT_SLOTS.map((slot) => {
            const Icon = SLOT_ICON[slot];
            const lv = getTalentLevel(rpg, slot);
            const isSel = selected === slot;
            const eqStone = rpg.equippedStones?.[slot] ?? null;
            const eqDef = eqStone ? ELEMENTS[eqStone] : null;
            const stepCost = getTalentUpgradeCost(lv);
            const upgradable = stepCost ? gold >= stepCost.gold && shards >= stepCost.shards : false;

            return (
              <button
                key={slot}
                type="button"
                onClick={() => setSelected(slot)}
                aria-pressed={isSel}
                className="group flex items-center justify-end gap-3.5 text-right transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-amber-300 rounded-xl px-1.5 py-0.5"
              >
                <div className="min-w-0">
                  <div
                    className={`truncate font-display text-[clamp(12px,1.15vw,15px)] font-bold drop-shadow ${
                      isSel ? 'text-white' : 'text-stone-200/90 group-hover:text-white'
                    }`}
                  >
                    {TALENT_SLOT_SHORT[slot]}
                  </div>
                  <div className="flex items-center justify-end gap-1.5 font-mono-num text-[11px] drop-shadow">
                    <span className={lv >= MAX_TALENT_LEVEL ? 'font-bold text-emerald-300' : upgradable ? 'font-bold text-amber-300' : 'text-stone-300'}>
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
                    borderColor: isSel ? (eqDef?.color ?? '#efe8d8') : eqDef ? `${eqDef.color}88` : 'rgba(226,215,194,0.45)',
                    boxShadow: isSel
                      ? `0 0 18px ${eqDef?.color ?? '#efe8d8'}66`
                      : '0 4px 12px rgba(0,0,0,0.4)',
                  }}
                  className={`relative flex h-[clamp(44px,6.8dvh,54px)] w-[clamp(44px,6.8dvh,54px)] shrink-0 items-center justify-center rounded-full border-2 bg-slate-900/90 text-stone-100 transition-transform duration-150 ${
                    isSel ? 'scale-110' : 'group-hover:scale-105'
                  }`}
                >
                  <Icon className="h-[50%] w-[50%]" />
                  {eqStone && (
                    <span
                      title={`${ELEMENTS[eqStone].name} Stone`}
                      className="absolute -right-0.5 -bottom-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full border border-slate-950 bg-slate-900 p-0.5 shadow"
                    >
                      <ElementEmblem element={eqStone} className="h-full w-full" />
                    </span>
                  )}
                </span>
              </button>
            );
          })}

          <div className="my-1 ml-auto h-px w-3/4 bg-white/15" />

          {/* Read-only Signature Passive Entry */}
          <button
            type="button"
            onClick={() => setSelected('passive')}
            aria-pressed={selected === 'passive'}
            className="group flex items-center justify-end gap-3.5 text-right transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-amber-300 rounded-xl px-1.5 py-0.5"
          >
            <div className="min-w-0">
              <div
                className={`truncate font-display text-[clamp(12px,1.1vw,14px)] font-bold drop-shadow ${
                  selected === 'passive' ? 'text-white' : 'text-stone-300 group-hover:text-white'
                }`}
              >
                {v2.passiveName}
              </div>
              <div className="text-[10.5px] text-stone-400 drop-shadow">
                Signature Passive
              </div>
            </div>

            <span
              className={`relative flex h-[clamp(40px,6.2dvh,48px)] w-[clamp(40px,6.2dvh,48px)] shrink-0 items-center justify-center rounded-full border-2 bg-slate-900/88 text-amber-200 transition-transform duration-150 ${
                selected === 'passive'
                  ? 'scale-110 border-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.4)]'
                  : 'border-white/25 group-hover:scale-105'
              }`}
            >
              <SparkleStarIcon className="h-[48%] w-[48%]" />
              <span className="sr-only">Passive Trait</span>
              <span
                aria-hidden="true"
                className="absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-slate-950 bg-slate-800 text-stone-300"
              >
                <PadlockLockedIcon className="h-2.5 w-2.5" />
              </span>
            </span>
          </button>
        </div>

        <div className="text-right text-[10.5px] text-stone-300/80 drop-shadow px-2">
          Talents upgrade Normal, Charged, Skill, Parry &amp; Burst up to Lv. {MAX_TALENT_LEVEL}
        </div>
      </aside>
    </div>
  );
};
