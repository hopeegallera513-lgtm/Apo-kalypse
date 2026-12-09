import React, { useEffect, useState } from 'react';
import { Cloud, LogIn, LogOut, Play, Shuffle, Volume2, VolumeX } from 'lucide-react';
import {
  CLASS_ORDER,
  CLASSES,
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
  bestWave: number;
  bestScore: number;
  onSelectClass: (id: ServantClass) => void;
  onSelectElement: (id: ElementType) => void;
  onStartRun: () => void;
  reducedMotion?: boolean;
  userDisplayName?: string | null;
  onSignInGoogle?: () => void;
  onSignOut?: () => void;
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
const ORB_ANGLES_DEG = [194, 159, 125, 90, 55, 21, -14];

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
      {servantClass === 'saber' && <path d="M60 18 V138 M44 46 H76" stroke={stroke} strokeWidth="1.6" />}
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
  isMuted,
  onToggleMute,
  bestWave,
  bestScore,
  onSelectClass,
  onSelectElement,
  onStartRun,
  reducedMotion = false,
  userDisplayName,
  onSignInGoogle,
  onSignOut,
}) => {
  const [selectionStep, setSelectionStep] = useState<'class' | 'element'>('class');
  const accent = ELEMENTS[element].color;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Enter' && titleViewMode === 'hero') {
        e.preventDefault();
        if (selectionStep === 'class') setSelectionStep('element');
        else onStartRun();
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
            ? 'opacity-80 hover:-translate-y-0.5 hover:opacity-100'
            : 'opacity-95 hover:-translate-y-0.5'
        }`}
      >
        <div
          className="relative flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-t-xl border shadow-2xl"
          style={{
            background: st.bgGradient,
            borderColor: isSel ? accent : `${st.borderAccent}66`,
            boxShadow: isSel
              ? `0 0 22px ${accent}55, inset 0 0 18px ${st.borderAccent}33`
              : '0 10px 25px rgba(0,0,0,0.65)',
          }}
        >
          <ClassCrestWatermark servantClass={id} stroke={st.crestStroke} />
          <div className="relative z-10 flex items-center justify-between px-[6%] pt-[4%]">
            <span className={`font-display truncate text-[clamp(10px,2.3dvh,14px)] font-bold tracking-wide drop-shadow ${isSel ? 'text-white' : 'text-stone-100'}`}>
              {c.name}
            </span>
            <span className="shrink-0" style={{ color: isSel ? accent : st.crestStroke }}>
              <ClassEmblem servantClass={id} className="h-[clamp(11px,2.4dvh,15px)] w-[clamp(11px,2.4dvh,15px)]" />
            </span>
          </div>
          <div className="relative z-10 flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden">
            <img
              src={`/portraits/${id}.png`}
              alt={c.name}
              draggable={false}
              className="max-h-full max-w-full object-contain object-bottom drop-shadow-[0_6px_12px_rgba(0,0,0,0.85)] transition-transform duration-300 group-hover:scale-[1.05]"
            />
          </div>
        </div>

        <div
          className="w-full shrink-0 rounded-b-xl border border-t-stone-300/45 bg-gradient-to-b from-stone-600/95 via-stone-800 to-stone-950 px-1 py-[3%] text-center shadow-lg"
          style={{ borderColor: isSel ? accent : '#57534e' }}
        >
          <div className="truncate font-mono-num text-[clamp(8px,1.9dvh,10px)] font-bold tracking-wider text-stone-200">
            {st.plaqueLabel}
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between gap-[1.5dvh] hud-safe-inset">
      {/* Top Perimeter Bar: Cloud Account + Audio Mute */}
      <div className="relative z-40 flex items-center justify-between gap-[1.5vw]">
        <div className="pointer-events-auto flex items-center gap-[1vw]">
          {userDisplayName ? (
            <div className="flex min-h-[clamp(34px,9dvh,44px)] items-center gap-2 rounded-xl border border-sky-500/40 bg-stone-950/92 px-[clamp(8px,1.2vw,12px)] text-[clamp(10px,1.3vw,12px)] text-stone-200 shadow-lg">
              <Cloud className="h-4 w-4 shrink-0 text-sky-300" />
              <span className="max-w-[20vw] truncate font-semibold">{userDisplayName}</span>
              <span className="hidden font-mono-num text-[10px] text-amber-300 sm:inline">
                W{bestWave} · {bestScore.toLocaleString()}
              </span>
              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  aria-label="Sign Out"
                  className="ml-1 rounded-lg border border-stone-700 bg-stone-900 p-1.5 text-stone-300 hover:bg-stone-800"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ) : (
            onSignInGoogle && (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="flex min-h-[clamp(34px,9dvh,44px)] items-center gap-1.5 rounded-xl border border-sky-400/50 bg-stone-950/92 px-[clamp(8px,1.2vw,12px)] text-[clamp(10px,1.3vw,12px)] font-bold text-sky-200 shadow-lg transition hover:bg-stone-900 active:scale-95"
              >
                <LogIn className="h-4 w-4 shrink-0 text-sky-300" />
                <span>Sign in with Google</span>
              </button>
            )
          )}
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute Audio' : 'Mute Audio'}
            className="flex h-[clamp(34px,9dvh,44px)] w-[clamp(34px,9dvh,44px)] shrink-0 items-center justify-center rounded-xl border border-stone-600/80 bg-stone-950/92 text-stone-200 shadow-xl transition-colors hover:bg-stone-800 focus-visible:outline-2 focus-visible:outline-amber-300"
          >
            {isMuted ? <VolumeX className="h-4 w-4 text-red-400" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Main Stage Area */}
      {titleViewMode === 'hero' ? (
        <>
          <div className="pointer-events-none flex min-h-0 flex-1 items-center justify-between gap-[1.5vw]">
            {/* Left Flanking Wing (26% width band) */}
            <div className="grid h-[min(74dvh,540px)] w-[26vw] max-w-[360px] grid-cols-2 grid-rows-2 gap-[clamp(4px,1.2dvh,10px)]">
              {LEFT_CLASSES.map((id) => renderPedestalCard(id))}
            </div>

            {/* Center Open 3D Stage (42%+ width band) */}
            <div className="pointer-events-none relative flex h-full flex-1 items-center justify-center">
              {selectionStep === 'element' && (
                <div
                  className="pointer-events-none fixed top-1/2 left-1/2 z-[35] h-0 w-0"
                  style={
                    {
                      '--orb-r': 'clamp(82px, min(26dvh, 16vw), 180px)',
                    } as React.CSSProperties
                  }
                >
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
                        onClick={() => {
                          if (isSel) onStartRun();
                          else onSelectElement(id);
                        }}
                        aria-pressed={isSel}
                        aria-label={isSel ? `Confirm ${e.name} and enter Park Lobby` : `Select ${e.name} element: ${e.description}`}
                        style={{
                          transform: `translate(calc(-50% + var(--orb-r) * ${cos}), calc(-50% + var(--orb-r) * ${negSin})) scale(${isSel ? 1.15 : 1})`,
                          background: `radial-gradient(circle at 32% 30%, #ffffffdd 0%, ${e.color}ee 45%, #09090b 100%)`,
                          borderColor: isSel ? '#ffffff' : `${e.color}cc`,
                          boxShadow: isSel
                            ? `0 0 28px ${e.color}, 0 0 12px #ffffffaa`
                            : `0 0 16px ${e.color}88`,
                        }}
                        className={`pointer-events-auto absolute top-0 left-0 flex h-[clamp(34px,9.5dvh,52px)] w-[clamp(34px,9.5dvh,52px)] items-center justify-center rounded-full border-2 text-white transition-all duration-300 hover:scale-110 active:scale-95 focus-visible:outline-2 focus-visible:outline-white ${
                          isSel && !reducedMotion ? 'ring-2 ring-white/70' : ''
                        }`}
                      >
                        <ElementEmblem element={id} className="h-[52%] w-[52%] drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]" />
                        <span className="sr-only">{e.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right Flanking Wing (26% width band) */}
            <div className="grid h-[min(74dvh,540px)] w-[26vw] max-w-[360px] grid-cols-2 grid-rows-2 gap-[clamp(4px,1.2dvh,10px)]">
              {RIGHT_CLASSES.map((id) => renderPedestalCard(id))}

              <button
                type="button"
                onClick={handleRandomLoadout}
                aria-label="Randomize Servant Class and Element"
                className="pointer-events-auto group flex h-full min-h-0 flex-col items-center opacity-90 transition-all duration-300 hover:-translate-y-0.5 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                <div className="relative flex min-h-0 w-full flex-1 flex-col items-center justify-center overflow-hidden rounded-t-xl border border-amber-400/35 bg-gradient-to-b from-stone-800/90 via-stone-900/95 to-stone-950 p-[6%] text-center shadow-2xl">
                  <span className="flex h-[clamp(28px,8dvh,46px)] w-[clamp(28px,8dvh,46px)] items-center justify-center rounded-full border border-amber-400/50 bg-amber-400/15 text-amber-300 transition-transform duration-300 group-hover:rotate-180">
                    <Shuffle className="h-[52%] w-[52%]" />
                  </span>
                  <div className="mt-1 font-display text-[clamp(10px,2.3dvh,14px)] font-bold tracking-wide text-amber-200">
                    Fate Roll
                  </div>
                </div>
                <div className="w-full shrink-0 rounded-b-xl border border-stone-600/80 border-t-stone-400/40 bg-gradient-to-b from-stone-600/95 via-stone-800 to-stone-950 px-1 py-[3%] text-center shadow-lg">
                  <div className="truncate font-mono-num text-[clamp(8px,1.9dvh,10px)] font-bold tracking-wider text-amber-200/90">
                    RANDOMIZE
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Bottom Hint */}
          <div className="pointer-events-auto relative z-40 mx-auto flex flex-col items-center gap-1">
            <div className="hidden text-[10px] font-medium text-stone-300/90 drop-shadow md:block">
              Drag center 3D hero to inspect 360° ·{' '}
              {selectionStep === 'element'
                ? 'Tap an Elemental orb to preview, tap again or press Enter to enter Kidapawan Park'
                : 'Select a Servant card to attune element'}
            </div>
          </div>
        </>
      ) : (
        <div className="pointer-events-auto mx-auto mb-1 flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-stone-700/80 bg-stone-950/94 px-4 py-2.5 shadow-2xl">
          <span className="text-xs text-stone-300">
            Drag to pan Kidapawan Plaza · Scroll to zoom
          </span>
          <button
            type="button"
            onClick={onStartRun}
            style={{ backgroundColor: accent }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2 font-display text-xs font-extrabold text-stone-950 shadow-lg transition hover:brightness-110 active:scale-95 focus-visible:outline-2 focus-visible:outline-white"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Enter Park Lobby</span>
          </button>
        </div>
      )}
    </div>
  );
};
