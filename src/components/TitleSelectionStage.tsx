import React, { useEffect, useState } from 'react';
import {
  ELEMENTS,
  CLASS_ORDER,
  CLASSES,
  ELEMENT_ORDER,
  ElementType,
  ServantClass,
} from '../game/loadout';
import {
  CloudSaveIcon,
  ResumePlayIcon,
  ShuffleDiceIcon,
  SignInGateIcon,
  SignOutGateIcon,
  VolumeMutedIcon,
  VolumeOnIcon,
} from './FantasyIcons';
import { ClassEmblem, ElementEmblem } from './GameEmblems';

interface TitleSelectionStageProps {
  servantClass: ServantClass;
  element: ElementType;
  titleViewMode: 'hero' | 'map';
  onTitleViewModeChange: (mode: 'hero' | 'map') => void;
  isMuted: boolean;
  onToggleMute: () => void;
  currentWave: number;
  bestWave: number;
  bestScore: number;
  onSelectClass: (id: ServantClass) => void;
  onSelectElement: (id: ElementType) => void;
  onStartRun: () => void;
  reducedMotion?: boolean;
  userDisplayName?: string | null;
  isSigningIn?: boolean;
  authError?: string | null;
  onDismissAuthError?: () => void;
  onSignInGoogle?: () => void;
  onSignOut?: () => void;
}

const CLASS_STYLE: Record<
  ServantClass,
  {
    spotlightBg: string;
    borderAccent: string;
    crestTint: string;
    statTag: string;
  }
> = {
  saber: {
    spotlightBg: 'radial-gradient(ellipse 85% 65% at 50% 34%, rgba(37, 99, 235, 0.52) 0%, rgba(15, 23, 42, 0.92) 72%, #0c0a09 100%)',
    borderAccent: '#60a5fa',
    crestTint: '#93c5fd',
    statTag: '+12% HP · Kill Heal',
  },
  archer: {
    spotlightBg: 'radial-gradient(ellipse 85% 65% at 50% 34%, rgba(22, 163, 74, 0.48) 0%, rgba(5, 46, 22, 0.92) 72%, #0c0a09 100%)',
    borderAccent: '#4ade80',
    crestTint: '#86efac',
    statTag: '+55% Range · Crit Volley',
  },
  lancer: {
    spotlightBg: 'radial-gradient(ellipse 85% 65% at 50% 34%, rgba(190, 18, 60, 0.5) 0%, rgba(42, 12, 22, 0.92) 72%, #0c0a09 100%)',
    borderAccent: '#fb7185',
    crestTint: '#fda4af',
    statTag: '+12% ATK · Line Thrust',
  },
  rider: {
    spotlightBg: 'radial-gradient(ellipse 85% 65% at 50% 34%, rgba(217, 119, 6, 0.5) 0%, rgba(45, 24, 9, 0.92) 72%, #0c0a09 100%)',
    borderAccent: '#fbbf24',
    crestTint: '#fde68a',
    statTag: '+25% Spd · Swift Dash',
  },
  caster: {
    spotlightBg: 'radial-gradient(ellipse 85% 65% at 50% 34%, rgba(147, 51, 234, 0.52) 0%, rgba(30, 27, 75, 0.92) 72%, #0c0a09 100%)',
    borderAccent: '#c084fc',
    crestTint: '#e9d5ff',
    statTag: 'Auto-Target · +45% Elem',
  },
  assassin: {
    spotlightBg: 'radial-gradient(ellipse 85% 65% at 50% 34%, rgba(113, 113, 122, 0.44) 0%, rgba(24, 24, 27, 0.94) 72%, #09090b 100%)',
    borderAccent: '#a1a1aa',
    crestTint: '#e4e4e7',
    statTag: '+20% Crit · Execute',
  },
  berserker: {
    spotlightBg: 'radial-gradient(ellipse 85% 65% at 50% 34%, rgba(234, 88, 12, 0.52) 0%, rgba(46, 18, 8, 0.92) 72%, #0c0a09 100%)',
    borderAccent: '#f97316',
    crestTint: '#fdba74',
    statTag: '+30% HP · Low-HP Rage',
  },
};

const LEFT_CLASSES: ServantClass[] = ['saber', 'archer', 'lancer', 'rider'];
const RIGHT_CLASSES: ServantClass[] = ['caster', 'assassin', 'berserker'];
const ORB_ANGLES_DEG = [194, 159, 125, 90, 55, 21, -14];

export const TitleSelectionStage: React.FC<TitleSelectionStageProps> = ({
  servantClass,
  element,
  titleViewMode,
  isMuted,
  onToggleMute,
  currentWave,
  bestWave,
  bestScore,
  onSelectClass,
  onSelectElement,
  onStartRun,
  reducedMotion = false,
  userDisplayName,
  isSigningIn = false,
  authError = null,
  onDismissAuthError,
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
        style={{
          background: st.spotlightBg,
          borderColor: isSel ? accent : `${st.borderAccent}55`,
          boxShadow: isSel
            ? `0 0 24px ${accent}4d, inset 0 1px 0 rgba(255,255,255,0.22)`
            : '0 12px 28px rgba(0,0,0,0.58), inset 0 1px 0 rgba(255,255,255,0.08)',
        }}
        className={`pointer-events-auto group relative flex h-full min-h-0 w-full flex-col overflow-hidden rounded-xl border text-left transition-[transform,opacity,box-shadow,border-color] duration-200 ease-out focus-visible:outline-2 focus-visible:outline-amber-300 ${
          isSel
            ? 'scale-[1.03] z-10'
            : dimmedInPhase2
            ? 'opacity-75 hover:-translate-y-0.5 hover:opacity-100'
            : 'opacity-95 hover:-translate-y-0.5 hover:opacity-100'
        }`}
      >
        {/* Top-right class crest emblem */}
        <span
          aria-hidden="true"
          style={{ color: isSel ? accent : st.crestTint }}
          className="pointer-events-none absolute top-[6%] right-[7%] z-20 flex h-[clamp(20px,3.6dvh,28px)] w-[clamp(20px,3.6dvh,28px)] items-center justify-center rounded-lg bg-black/60 transition-transform duration-200 group-hover:scale-105"
        >
          <ClassEmblem servantClass={id} className="h-[64%] w-[64%]" />
        </span>

        {/* Full-body portrait framed cleanly above bottom nameplate */}
        <div className="relative z-10 flex min-h-0 w-full flex-1 items-end justify-center overflow-hidden px-[6%] pt-[8%] pb-[22%]">
          <img
            src={`/portraits/${id}.png`}
            alt={c.name}
            draggable={false}
            className="max-h-full max-w-full object-contain object-bottom drop-shadow-[0_4px_10px_rgba(0,0,0,0.45)] transition-transform duration-200 ease-out group-hover:scale-[1.05]"
          />
        </div>

        {/* Measured bottom gradient scrim + clean typographic nameplate */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col justify-end px-[8%] pt-[18%] pb-[7%]"
          style={{
            background:
              'linear-gradient(180deg, rgba(12,10,9,0) 0%, rgba(12,10,9,0.72) 48%, rgba(12,10,9,0.96) 100%)',
          }}
        >
          <div className="flex items-baseline justify-between gap-1">
            <span
              className={`font-display truncate text-[clamp(11px,2.3dvh,15px)] font-bold tracking-wide ${
                isSel ? 'text-white' : 'text-stone-100'
              }`}
            >
              {c.name}
            </span>
          </div>
          <p className="truncate text-[clamp(8.5px,1.7dvh,11px)] font-medium text-stone-300/95">
            {c.role}
          </p>
          <p className="hidden truncate text-[clamp(8px,1.4dvh,9.5px)] text-stone-400 lg:block">
            {st.statTag}
          </p>
        </div>

        {/* Selected elemental bottom accent bar */}
        {isSel && (
          <span
            aria-hidden="true"
            style={{ backgroundColor: accent }}
            className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-[3px]"
          />
        )}
      </button>
    );
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between gap-[1.5dvh] hud-safe-inset">
      {/* Top Perimeter Bar: Cloud Account + Audio Mute */}
      <div className="relative z-40 flex items-center justify-between gap-[1.5vw]">
        <div className="pointer-events-auto flex items-center gap-[1vw]">
          {userDisplayName ? (
            <div className="flex min-h-[clamp(34px,9dvh,44px)] items-center gap-2 rounded-xl border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/92 via-[#e9dfcc]/92 to-[#dfd3bc]/90 px-[clamp(8px,1.2vw,12px)] text-[clamp(10px,1.3vw,12px)] text-[#3a3126] shadow-lg">
              <CloudSaveIcon className="h-4 w-4 shrink-0 text-[#0891b2]" />
              <span className="max-w-[20vw] truncate font-semibold text-[#352c21]">{userDisplayName}</span>
              <span className="hidden font-mono-num text-[10px] font-bold text-amber-700 sm:inline">
                W{currentWave}{bestWave > currentWave ? ` (Best W${bestWave})` : ''} · {bestScore.toLocaleString()}
              </span>
              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  aria-label="Sign Out"
                  className="ml-1 rounded-lg border border-[#bfb095] bg-[#faf6ee] p-1.5 text-[#5c4f3d] hover:bg-white hover:text-[#2e261c]"
                >
                  <SignOutGateIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ) : (
            onSignInGoogle && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onSignInGoogle}
                  disabled={isSigningIn}
                  className="flex min-h-[clamp(34px,9dvh,44px)] items-center gap-1.5 rounded-xl border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/92 via-[#e9dfcc]/92 to-[#dfd3bc]/90 px-[clamp(8px,1.2vw,12px)] text-[clamp(10px,1.3vw,12px)] font-bold text-[#0369a1] shadow-lg transition hover:brightness-105 active:scale-95 disabled:cursor-wait disabled:opacity-75"
                >
                  <SignInGateIcon className="h-4 w-4 shrink-0 text-[#0891b2]" />
                  <span>{isSigningIn ? 'Signing in...' : 'Sign in with Google'}</span>
                </button>
                {authError && (
                  <div
                    role="alert"
                    className="flex max-w-[min(56vw,340px)] items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-950/90 px-2.5 py-1.5 text-[10.5px] font-medium text-rose-100 shadow-lg"
                  >
                    <span className="line-clamp-2">{authError}</span>
                    {onDismissAuthError && (
                      <button
                        type="button"
                        onClick={onDismissAuthError}
                        aria-label="Dismiss sign-in notice"
                        className="shrink-0 rounded px-1 text-rose-200 hover:bg-rose-900/80 hover:text-white"
                      >
                        ×
                      </button>
                    )}
                  </div>
                )}
              </div>
            )
          )}
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute Audio' : 'Mute Audio'}
            className="flex h-[clamp(34px,9dvh,44px)] w-[clamp(34px,9dvh,44px)] shrink-0 items-center justify-center rounded-xl border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/92 via-[#e9dfcc]/92 to-[#dfd3bc]/90 text-[#3a3126] shadow-xl transition-colors hover:brightness-105 focus-visible:outline-2 focus-visible:outline-[#0891b2]"
          >
            {isMuted ? <VolumeMutedIcon className="h-4 w-4 text-rose-600" /> : <VolumeOnIcon className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Main Stage Area */}
      {titleViewMode === 'hero' ? (
        <>
          <div className="pointer-events-none flex min-h-0 flex-1 items-center justify-between gap-[1.5vw]">
            {/* Left Flanking Wing (26–27% width band) */}
            <div className="grid h-[min(78dvh,580px)] w-[clamp(210px,27vw,376px)] grid-cols-2 grid-rows-2 gap-[clamp(6px,1.2dvh,12px)]">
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

            {/* Right Flanking Wing (26–27% width band) */}
            <div className="grid h-[min(78dvh,580px)] w-[clamp(210px,27vw,376px)] grid-cols-2 grid-rows-2 gap-[clamp(6px,1.2dvh,12px)]">
              {RIGHT_CLASSES.map((id) => renderPedestalCard(id))}

              <button
                type="button"
                onClick={handleRandomLoadout}
                aria-label="Randomize Servant Class and Element"
                style={{
                  background:
                    'radial-gradient(ellipse 85% 65% at 50% 38%, rgba(217, 119, 6, 0.28) 0%, rgba(28, 25, 23, 0.94) 72%, #0c0a09 100%)',
                }}
                className="pointer-events-auto group relative flex h-full min-h-0 w-full flex-col items-center justify-center overflow-hidden rounded-xl border border-amber-400/40 p-[8%] text-center shadow-[0_12px_28px_rgba(0,0,0,0.58)] transition-[transform,opacity,border-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-amber-300/75 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                <span className="flex h-[clamp(34px,8.2dvh,50px)] w-[clamp(34px,8.2dvh,50px)] items-center justify-center rounded-full border border-amber-400/50 bg-amber-400/15 text-amber-300 transition-transform duration-200 group-hover:rotate-180">
                  <ShuffleDiceIcon className="h-[52%] w-[52%]" />
                </span>
                <div className="mt-2 font-display text-[clamp(11px,2.3dvh,15px)] font-bold tracking-wide text-amber-100">
                  Fate Roll
                </div>
                <p className="mt-0.5 truncate text-[clamp(8.5px,1.7dvh,11px)] font-medium text-amber-200/75">
                  Random Servant
                </p>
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
        <div className="pointer-events-auto mx-auto mb-1 flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/92 via-[#e9dfcc]/92 to-[#dfd3bc]/90 px-4 py-2.5 text-[#3a3126] shadow-2xl">
          <span className="font-mono-num rounded-lg border border-amber-500/40 bg-amber-100/80 px-2 py-0.5 text-[11px] font-extrabold text-amber-900">
            Wave {currentWave}
          </span>
          <span className="text-xs text-[#5c4f3d]">
            Drag to pan Kidapawan Plaza · Scroll to zoom
          </span>
          <button
            type="button"
            onClick={onStartRun}
            style={{ backgroundColor: accent }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2 font-display text-xs font-extrabold text-stone-950 shadow-lg transition hover:brightness-110 active:scale-95 focus-visible:outline-2 focus-visible:outline-white"
          >
            <ResumePlayIcon className="h-4 w-4" />
            <span>Enter Park Lobby</span>
          </button>
        </div>
      )}
    </div>
  );
};
