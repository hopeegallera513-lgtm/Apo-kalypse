import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Map as MapIcon, Play, Shuffle, Sparkles, User, Volume2, VolumeX } from 'lucide-react';
import {
  CLASS_ORDER,
  CLASSES,
  combineMods,
  ELEMENT_ORDER,
  ELEMENTS,
  ElementType,
  ServantClass,
} from '../game/loadout';
import { ClassEmblem, ElementEmblem } from './GameEmblems';

interface TitleSelectionStageProps {
  servantClass: ServantClass;
  element: ElementType;
  titleViewMode: 'hero' | 'map';
  onTitleViewModeChange: (mode: 'hero' | 'map') => void;
  isMuted: boolean;
  onToggleMute: () => void;
  charLevel: number;
  bestWave: number;
  bestScore: number;
  onSelectClass: (id: ServantClass) => void;
  onSelectElement: (id: ElementType) => void;
  onStartRun: () => void;
  reducedMotion?: boolean;
}

const CLASS_STYLE: Record<
  ServantClass,
  {
    bgGradient: string;
    borderAccent: string;
    crestStroke: string;
    plaqueLabel: string;
  }
> = {
  saber: {
    bgGradient: 'linear-gradient(180deg, #1e3a8a 0%, #0f172a 85%)',
    borderAccent: '#60a5fa',
    crestStroke: '#93c5fd',
    plaqueLabel: 'ARMOR: Knight',
  },
  archer: {
    bgGradient: 'linear-gradient(180deg, #14532d 0%, #052e16 85%)',
    borderAccent: '#4ade80',
    crestStroke: '#86efac',
    plaqueLabel: 'WEAPON: Bow',
  },
  lancer: {
    bgGradient: 'linear-gradient(180deg, #5c0f24 0%, #1c1917 85%)',
    borderAccent: '#fb7185',
    crestStroke: '#fda4af',
    plaqueLabel: 'WEAPON: Lance',
  },
  rider: {
    bgGradient: 'linear-gradient(180deg, #78350f 0%, #1c1917 85%)',
    borderAccent: '#fbbf24',
    crestStroke: '#fde68a',
    plaqueLabel: 'SPEED: Charger',
  },
  caster: {
    bgGradient: 'linear-gradient(180deg, #581c87 0%, #1e1b4b 85%)',
    borderAccent: '#c084fc',
    crestStroke: '#e9d5ff',
    plaqueLabel: 'ARCANE: Mage',
  },
  assassin: {
    bgGradient: 'linear-gradient(180deg, #27272a 0%, #09090b 85%)',
    borderAccent: '#a1a1aa',
    crestStroke: '#d4d4d8',
    plaqueLabel: 'CRIT: Dual Blade',
  },
  berserker: {
    bgGradient: 'linear-gradient(180deg, #5c2208 0%, #1c1917 85%)',
    borderAccent: '#f97316',
    crestStroke: '#fdba74',
    plaqueLabel: 'STRENGTH: High',
  },
};

const LEFT_CLASSES: ServantClass[] = ['saber', 'archer', 'lancer', 'rider'];
const RIGHT_CLASSES: ServantClass[] = ['caster', 'assassin', 'berserker'];

// Semicircular halo angles (degrees): lower-left -> top-center -> lower-right
const ORB_ANGLES_DEG = [202, 165, 128, 90, 52, 15, -22];

function ClassCrestWatermark({ servantClass, stroke }: { servantClass: ServantClass; stroke: string }) {
  return (
    <svg
      viewBox="0 0 120 180"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
    >
      <circle cx="60" cy="76" r="42" fill="none" stroke={stroke} strokeWidth="1.2" strokeDasharray="4 4" />
      <polygon points="60,22 96,76 60,130 24,76" fill="none" stroke={stroke} strokeWidth="1.2" />
      {servantClass === 'caster' && (
        <circle cx="60" cy="76" r="24" fill="none" stroke={stroke} strokeWidth="1.4" />
      )}
      {servantClass === 'saber' && (
        <path d="M60 18 V138 M44 46 H76" stroke={stroke} strokeWidth="1.6" />
      )}
      {servantClass === 'rider' && (
        <path d="M22 150 L48 36 M98 150 L72 36 M60 22 V150" stroke={stroke} strokeWidth="1.2" />
      )}
    </svg>
  );
}

export const TitleSelectionStage: React.FC<TitleSelectionStageProps> = ({
  servantClass,
  element,
  titleViewMode,
  onTitleViewModeChange,
  isMuted,
  onToggleMute,
  charLevel,
  bestWave,
  bestScore,
  onSelectClass,
  onSelectElement,
  onStartRun,
  reducedMotion = false,
}) => {
  const [selectionStep, setSelectionStep] = useState<'class' | 'element'>('class');

  const cls = CLASSES[servantClass];
  const el = ELEMENTS[element];
  const accent = el.color;
  const preview = useMemo(() => combineMods({ servantClass, element }), [servantClass, element]);
  const pct = (v: number) => `${v >= 1 ? '+' : ''}${Math.round((v - 1) * 100)}%`;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Enter' && titleViewMode === 'hero') {
        e.preventDefault();
        if (selectionStep === 'class') {
          setSelectionStep('element');
        } else {
          onStartRun();
        }
      } else if (e.code === 'Escape' && selectionStep === 'element') {
        setSelectionStep('class');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStartRun, selectionStep, titleViewMode]);

  const handleClassCardClick = (id: ServantClass) => {
    onSelectClass(id);
    setSelectionStep('element');
  };

  const handleRandomLoadout = () => {
    const nextClass = CLASS_ORDER[Math.floor(Math.random() * CLASS_ORDER.length)];
    const nextElem = ELEMENT_ORDER[Math.floor(Math.random() * ELEMENT_ORDER.length)];
    onSelectClass(nextClass);
    onSelectElement(nextElem);
    setSelectionStep('element');
  };

  const renderPedestalCard = (id: ServantClass) => {
    const c = CLASSES[id];
    const st = CLASS_STYLE[id];
    const isSel = servantClass === id;
    const dimmedInPhase2 = selectionStep === 'element' && !isSel;

    return (
      <button
        key={id}
        type="button"
        onClick={() => handleClassCardClick(id)}
        aria-pressed={isSel}
        aria-label={`Select ${c.name} (${c.role})`}
        className={`pointer-events-auto group flex h-full min-h-0 flex-col items-center transition-all duration-300 focus-visible:outline-2 focus-visible:outline-amber-300 ${
          isSel
            ? 'scale-[1.03]'
            : dimmedInPhase2
            ? 'opacity-80 hover:opacity-100 hover:-translate-y-0.5'
            : 'opacity-95 hover:-translate-y-0.5'
        }`}
      >
        <div
          className="relative flex w-full flex-1 min-h-0 flex-col overflow-hidden rounded-t-xl border shadow-2xl"
          style={{
            background: st.bgGradient,
            borderColor: isSel ? accent : `${st.borderAccent}66`,
            boxShadow: isSel
              ? `0 0 22px ${accent}55, inset 0 0 18px ${st.borderAccent}33`
              : '0 10px 25px rgba(0,0,0,0.65)',
          }}
        >
          <ClassCrestWatermark servantClass={id} stroke={st.crestStroke} />
          <div className="relative z-10 flex items-center justify-between px-2 pt-1.5">
            <span
              className={`font-display text-[11px] font-bold tracking-wide drop-shadow sm:text-sm ${
                isSel ? 'text-white' : 'text-stone-100'
              }`}
            >
              {c.name}
            </span>
            <span style={{ color: isSel ? accent : st.crestStroke }}>
              <ClassEmblem servantClass={id} className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="relative z-10 flex-1 min-h-0 w-full overflow-hidden">
            <img
              src={`/portraits/${id}.png`}
              alt={c.name}
              draggable={false}
              className="h-full w-full object-contain object-bottom drop-shadow-[0_6px_12px_rgba(0,0,0,0.85)] transition-transform duration-300 group-hover:scale-[1.05]"
            />
          </div>
        </div>

        <div
          className="w-full shrink-0 rounded-b-xl border border-t-stone-300/45 bg-gradient-to-b from-stone-600/95 via-stone-800 to-stone-950 px-1.5 py-1 text-center shadow-lg"
          style={{ borderColor: isSel ? accent : '#57534e' }}
        >
          <div className="truncate font-mono-num text-[9px] font-bold tracking-wider text-stone-200 sm:text-[10px]">
            {st.plaqueLabel}
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between gap-1.5 p-2 sm:gap-2.5 sm:p-4">
      {/* Top Perimeter Bar: Title Plaque + Phase Banner + Camera Switcher (Single-Row Compact) */}
      <div className="relative z-40 flex items-center justify-between gap-2">
        {/* Top-Left Title Plaque */}
        <div className="pointer-events-auto shrink-0 rounded-xl border border-stone-600/70 bg-stone-950/88 px-3 py-1.5 shadow-xl backdrop-blur-md sm:px-4 sm:py-2">
          <h1 className="font-display text-xs font-extrabold tracking-wider text-stone-50 uppercase sm:text-sm lg:text-xl">
            Kidapawan Plaza Survival
          </h1>
          <div className="flex flex-wrap items-center gap-1.5 text-[9px] text-stone-300 sm:text-xs">
            <span className="font-mono-num font-semibold text-amber-300">Career Lv.{charLevel}</span>
            <span aria-hidden="true" className="text-stone-600">·</span>
            <span className="font-mono-num">Best Wave {bestWave}</span>
            <span aria-hidden="true" className="hidden text-stone-600 sm:inline">·</span>
            <span className="hidden font-mono-num sm:inline">High Score {bestScore.toLocaleString()}</span>
          </div>
        </div>

        {/* Top-Center Phase Banner */}
        {titleViewMode === 'hero' && (
          <div className="pointer-events-auto min-w-0 flex-1 flex justify-center">
            {selectionStep === 'element' ? (
              <div
                className="rounded-xl border bg-stone-950/84 px-3 py-1 text-center shadow-xl backdrop-blur-md sm:px-5 sm:py-1.5"
                style={{
                  borderColor: `${accent}88`,
                  boxShadow: `0 0 20px ${accent}33`,
                }}
              >
                <div className="truncate font-display text-[11px] font-extrabold tracking-[0.14em] text-stone-100 uppercase sm:text-sm">
                  PHASE 2: ELEMENTAL FOCUS
                </div>
                <div className="truncate text-[9px] font-bold tracking-[0.14em] text-stone-300 uppercase sm:text-[11px]">
                  SELECTED ELEMENT:{' '}
                  <span style={{ color: accent }}>{el.name.toUpperCase()}</span>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-sky-400/40 bg-stone-950/80 px-3 py-1 text-center shadow-lg backdrop-blur-md sm:px-5 sm:py-1.5">
                <div className="truncate font-display text-[11px] font-extrabold tracking-[0.14em] text-sky-100 uppercase sm:text-sm">
                  PHASE 1: SELECT SERVANT CLASS
                </div>
                <div className="hidden text-[10px] text-stone-300 sm:block">
                  Click any Servant card to summon &amp; attune Elemental Focus
                </div>
              </div>
            )}
          </div>
        )}

        {/* Top-Right Camera Mode Switcher + Audio Mute */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-stone-600/80 bg-stone-950/88 p-1 shadow-xl backdrop-blur-md">
            <button
              type="button"
              onClick={() => onTitleViewModeChange('hero')}
              className={`inline-flex min-h-[38px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-amber-300 sm:min-h-[40px] sm:px-3 sm:text-xs ${
                titleViewMode === 'hero'
                  ? 'bg-amber-400 text-stone-950'
                  : 'text-stone-300 hover:text-white'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              <span>Hero 3D</span>
            </button>
            <button
              type="button"
              onClick={() => onTitleViewModeChange('map')}
              className={`inline-flex min-h-[38px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-emerald-300 sm:min-h-[40px] sm:px-3 sm:text-xs ${
                titleViewMode === 'map'
                  ? 'bg-emerald-400 text-stone-950'
                  : 'text-stone-300 hover:text-white'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" />
              <span>Plaza Map</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute Audio' : 'Mute Audio'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-stone-600/80 bg-stone-950/88 text-stone-200 shadow-xl backdrop-blur-md transition-colors hover:bg-stone-800 focus-visible:outline-2 focus-visible:outline-amber-300 sm:h-11 sm:w-11"
          >
            {isMuted ? <VolumeX className="h-4 w-4 text-red-400" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Main Stage Area */}
      {titleViewMode === 'hero' ? (
        <>
          <div className="pointer-events-none flex min-h-0 flex-1 items-center justify-between gap-2 sm:gap-4">
            {/* Left Flanking Wing: 4 Knight/Scout Classes (2x2 Grid) */}
            <div className="grid h-full max-h-[520px] w-[31%] max-w-[370px] min-w-[200px] grid-cols-2 grid-rows-2 gap-1.5 sm:gap-2.5">
              {LEFT_CLASSES.map((id) => renderPedestalCard(id))}
            </div>

            {/* Center Open 3D Stage (100% Unobstructed Hero + Energy Sphere + Phase 2 Elemental Halo) */}
            <div
              className="pointer-events-none relative flex h-full flex-1 items-center justify-center"
              style={
                {
                  '--orb-r': 'clamp(80px, min(14.5vw, 21vh), 162px)',
                } as React.CSSProperties
              }
            >
              {selectionStep === 'element' && (
                <div className="relative h-0 w-0">
                  {ELEMENT_ORDER.map((id, idx) => {
                    const e = ELEMENTS[id];
                    const isSel = element === id;
                    const rad = (ORB_ANGLES_DEG[idx] * Math.PI) / 180;
                    const cos = Math.cos(rad).toFixed(4);
                    const negSin = (-Math.sin(rad)).toFixed(4);

                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSelectElement(id)}
                        aria-pressed={isSel}
                        aria-label={`Select ${e.name} element: ${e.description}`}
                        style={{
                          transform: `translate(calc(-50% + var(--orb-r) * ${cos}), calc(-50% + var(--orb-r) * ${negSin})) scale(${isSel ? 1.15 : 1})`,
                          background: `radial-gradient(circle at 32% 30%, #ffffffdd 0%, ${e.color}ee 45%, #09090b 100%)`,
                          borderColor: isSel ? '#ffffff' : `${e.color}cc`,
                          boxShadow: isSel
                            ? `0 0 28px ${e.color}, 0 0 12px #ffffffaa`
                            : `0 0 16px ${e.color}88`,
                        }}
                        className={`pointer-events-auto absolute top-0 left-0 flex h-[44px] w-[44px] items-center justify-center rounded-full border-2 text-white transition-all duration-300 hover:scale-110 active:scale-95 focus-visible:outline-2 focus-visible:outline-white sm:h-[52px] sm:w-[52px] ${
                          isSel && !reducedMotion ? 'ring-2 ring-white/70' : ''
                        }`}
                      >
                        <ElementEmblem element={id} className="h-5 w-5 drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)] sm:h-6 sm:w-6" />
                        <span className="sr-only">{e.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right Flanking Wing: 3 Extra/Cavalry Classes + Random Summon Card (2x2 Grid) */}
            <div className="grid h-full max-h-[520px] w-[31%] max-w-[370px] min-w-[200px] grid-cols-2 grid-rows-2 gap-1.5 sm:gap-2.5">
              {RIGHT_CLASSES.map((id) => renderPedestalCard(id))}

              {/* Random / Fate Roll Card */}
              <button
                type="button"
                onClick={handleRandomLoadout}
                aria-label="Randomize Servant Class and Element"
                className="pointer-events-auto group flex h-full min-h-0 flex-col items-center opacity-90 transition-all duration-300 hover:-translate-y-0.5 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                <div
                  className="relative flex w-full flex-1 min-h-0 flex-col items-center justify-center overflow-hidden rounded-t-xl border border-amber-400/35 bg-gradient-to-b from-stone-800/90 via-stone-900/95 to-stone-950 p-2 text-center shadow-2xl"
                >
                  <span
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-amber-400/50 bg-amber-400/15 text-amber-300 transition-transform duration-300 group-hover:rotate-180 sm:h-12 sm:w-12"
                  >
                    <Shuffle className="h-5 w-5 sm:h-6 sm:w-6" />
                  </span>
                  <div className="mt-1.5 font-display text-[11px] font-bold tracking-wide text-amber-200 sm:text-sm">
                    Fate Roll
                  </div>
                  <div className="mt-0.5 hidden text-[10px] leading-tight text-stone-400 lg:block">
                    Random Class &amp; Element
                  </div>
                </div>
                <div className="w-full shrink-0 rounded-b-xl border border-stone-600/80 border-t-stone-400/40 bg-gradient-to-b from-stone-600/95 via-stone-800 to-stone-950 px-1.5 py-1 text-center shadow-lg">
                  <div className="truncate font-mono-num text-[9px] font-bold tracking-wider text-amber-200/90 sm:text-[10px]">
                    RANDOMIZE
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Foreground Central Summoning Pedestal Plaque & Confirm/Start Action */}
          <div className="pointer-events-auto relative z-40 mx-auto flex flex-col items-center gap-1">
            <div
              className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border bg-stone-950/90 px-3.5 py-1.5 shadow-2xl backdrop-blur-md sm:gap-4 sm:px-5 sm:py-2"
              style={{
                borderColor: `${accent}88`,
                boxShadow: `0 8px 32px rgba(0,0,0,0.75), 0 0 20px ${accent}22`,
              }}
            >
              <div className="flex items-center gap-2 text-left">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border sm:h-9 sm:w-9"
                  style={{ borderColor: accent, backgroundColor: `${accent}22`, color: accent }}
                >
                  <ClassEmblem servantClass={servantClass} className="h-4 w-4 sm:h-5 sm:w-5" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-extrabold text-stone-50 sm:text-sm">
                    <span className="font-display">{cls.name}</span>
                    <span className="text-stone-500">·</span>
                    <span style={{ color: accent }}>{el.name}</span>
                    <span className="hidden text-stone-400 sm:inline">· {cls.role}</span>
                  </div>
                  <div className="font-mono-num text-[10px] text-stone-300 sm:text-[11px]">
                    HP {pct(preview.hp)} · DMG {pct(preview.damage)} · SPD {pct(preview.speed)} · RNG {pct(preview.range)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {selectionStep === 'class' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectionStep('element')}
                      style={{ borderColor: `${accent}aa` }}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border bg-stone-900/95 px-3 py-1.5 text-xs font-bold text-stone-100 transition hover:bg-stone-800 active:scale-95 focus-visible:outline-2 focus-visible:outline-amber-300 sm:min-h-[44px]"
                    >
                      <Sparkles className="h-3.5 w-3.5" style={{ color: accent }} />
                      <span>Elemental Focus</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={onStartRun}
                      style={{ backgroundColor: accent }}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 py-1.5 font-display text-xs font-extrabold text-stone-950 shadow-lg transition hover:brightness-110 active:scale-95 focus-visible:outline-2 focus-visible:outline-white sm:min-h-[44px] sm:px-5 sm:text-sm"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>Start Run</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectionStep('class')}
                      className="inline-flex min-h-[42px] items-center rounded-xl border border-stone-700 bg-stone-900/90 px-3 py-1.5 text-xs font-semibold text-stone-300 transition hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-amber-300 sm:min-h-[44px]"
                    >
                      Class Lineup
                    </button>
                    <button
                      type="button"
                      onClick={onStartRun}
                      style={{
                        backgroundColor: accent,
                        boxShadow: `0 0 22px ${accent}66`,
                      }}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-xl px-5 py-1.5 font-display text-xs font-extrabold tracking-wide text-stone-950 shadow-xl transition hover:brightness-110 active:scale-95 focus-visible:outline-2 focus-visible:outline-white sm:min-h-[44px] sm:px-6 sm:text-sm"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>Confirm / Start Run</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="hidden text-[10px] font-medium text-stone-300/90 drop-shadow md:block">
              Drag center 3D hero to inspect 360° · {selectionStep === 'element' ? 'Tap any Elemental orb or switch Servant card' : 'Click a Servant card to summon & attune element'}
            </div>
          </div>
        </>
      ) : (
        /* Plaza Map Preview Mode */
        <div className="pointer-events-auto mx-auto mb-1 flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-stone-700/80 bg-stone-950/90 px-4 py-2.5 shadow-2xl backdrop-blur-md">
          <span className="text-xs text-stone-300">
            Drag to pan Kidapawan Plaza · Scroll to zoom · Return to Hero 3D to select Servant
          </span>
          <button
            type="button"
            onClick={onStartRun}
            style={{ backgroundColor: accent }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2 font-display text-xs font-extrabold text-stone-950 shadow-lg transition hover:brightness-110 active:scale-95 focus-visible:outline-2 focus-visible:outline-white"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Start Survival</span>
          </button>
        </div>
      )}
    </div>
  );
};
