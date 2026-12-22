import React, { useEffect, useState } from 'react';
import { LoadProgressSnapshot, LoadTaskId } from '../game/loadingProgress';

interface LoadingScreenProps {
  snapshot: LoadProgressSnapshot;
  safeMode?: boolean;
  reducedMotion?: boolean;
}

const SHORT_STEP_LABELS: Record<LoadTaskId, string> = {
  save: 'Save Profile',
  webgl: 'Graphics Context',
  postfx: 'Post-Processing',
  palette: 'World Materials',
  world: 'Kidapawan World',
  entities: 'Hero & Units',
  shadersCombat: 'Combat Shaders',
  shadersLobby: 'Plaza Shaders',
  portraits: 'Servant Portraits',
};

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  snapshot,
  safeMode = false,
  reducedMotion = false,
}) => {
  const [fadingOut, setFadingOut] = useState(false);
  const [unmounted, setUnmounted] = useState(false);

  useEffect(() => {
    if (!snapshot.isComplete) {
      setFadingOut(false);
      setUnmounted(false);
      return;
    }

    if (reducedMotion) {
      setUnmounted(true);
      return;
    }

    const fadeRaf = requestAnimationFrame(() => setFadingOut(true));
    const unmountTimer = window.setTimeout(() => setUnmounted(true), 240);
    return () => {
      cancelAnimationFrame(fadeRaf);
      clearTimeout(unmountTimer);
    };
  }, [snapshot.isComplete, reducedMotion]);

  if (unmounted) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy={!snapshot.isComplete}
      className={`fixed inset-0 z-[60] flex flex-col items-center justify-center overflow-hidden bg-[#0c0a09] px-[calc(20*var(--ui-u))] py-[calc(16*var(--ui-u))] text-stone-100 select-none ${
        reducedMotion ? '' : 'transition-opacity duration-200 ease-out'
      } ${fadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
      style={{
        backgroundImage:
          'radial-gradient(ellipse 74% 58% at 50% 42%, rgba(240, 180, 41, 0.12) 0%, rgba(14, 116, 144, 0.12) 48%, #0c0a09 100%)',
      }}
    >
      <div className="flex w-[clamp(320px,64vw,540px)] max-w-[92vw] flex-col items-center">
        {/* Sanctuary Diamond Crest */}
        <svg
          aria-hidden="true"
          viewBox="0 0 64 64"
          className="aspect-square h-[max(40px,calc(54*var(--ui-u)))] w-[max(40px,calc(54*var(--ui-u)))] text-amber-300 drop-shadow-[0_0_18px_rgba(251,191,36,0.28)]"
          fill="none"
        >
          <path
            d="M32 5 L59 32 L32 59 L5 32 Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeOpacity="0.8"
          />
          <path
            d="M32 13 L51 32 L32 51 L13 32 Z"
            stroke="#38bdf8"
            strokeWidth="1.2"
            strokeOpacity="0.7"
          />
          <path
            d="M21 40 L32 22 L43 40 H21 Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="34" r="2.2" fill="#38bdf8" />
        </svg>

        {/* Title */}
        <h1 className="mt-[calc(12*var(--ui-u))] text-center font-display text-[max(1.25rem,calc(32*var(--ui-u)))] font-extrabold tracking-[0.14em] text-stone-100 uppercase">
          Apo//kalypse
        </h1>

        {/* Primary Accurate Progress Readout */}
        <div className="mt-[calc(26*var(--ui-u))] w-full">
          <div className="flex items-baseline justify-between gap-[calc(16*var(--ui-u))]">
            <span className="truncate text-[max(12px,calc(14*var(--ui-u)))] font-semibold text-stone-100">
              {snapshot.activeLabel}
            </span>
            <span className="font-mono-num shrink-0 text-[max(18px,calc(24*var(--ui-u)))] font-bold tracking-tight text-amber-300">
              {snapshot.percent}%
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="Game startup progress"
            aria-valuenow={snapshot.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-[calc(8*var(--ui-u))] h-[max(5px,calc(6*var(--ui-u)))] w-full overflow-hidden rounded-sm bg-stone-800/90 shadow-inner"
          >
            <div
              className={`h-full w-full origin-left ${
                reducedMotion ? '' : 'transition-transform duration-150 ease-out'
              }`}
              style={{
                transform: `scaleX(${snapshot.progressRatio})`,
                background:
                  'linear-gradient(90deg, #d97706 0%, #fbbf24 52%, #38bdf8 100%)',
                boxShadow: '0 0 14px rgba(251, 191, 36, 0.45)',
              }}
            />
          </div>

          <div className="mt-[calc(8*var(--ui-u))] flex items-center justify-between gap-[calc(12*var(--ui-u))] text-[max(10.5px,calc(12*var(--ui-u)))] text-stone-400">
            <span className="truncate">{snapshot.activeDetail}</span>
            <span className="font-mono-num shrink-0 text-stone-300">
              {snapshot.completedCount} / {snapshot.totalCount} stages
            </span>
          </div>
        </div>

        {/* Real Subsystem Stage Ledger */}
        <div className="mt-[calc(20*var(--ui-u))] grid w-full grid-cols-2 gap-x-[calc(16*var(--ui-u))] gap-y-[calc(8*var(--ui-u))] border-t border-stone-800/80 pt-[calc(16*var(--ui-u))] text-[max(10px,calc(11.5*var(--ui-u)))] sm:grid-cols-3">
          {snapshot.steps.map((step) => {
            const isDone = step.fraction >= 1;
            const isActive = !isDone && step.status === 'active';
            return (
              <div
                key={step.id}
                className="flex min-w-0 items-center justify-between gap-[calc(6*var(--ui-u))]"
              >
                <div className="flex min-w-0 items-center gap-[calc(6*var(--ui-u))]">
                  <span
                    aria-hidden="true"
                    className={`aspect-square h-[max(5px,calc(6*var(--ui-u)))] w-[max(5px,calc(6*var(--ui-u)))] shrink-0 rotate-45 ${
                      isDone
                        ? 'bg-sky-400'
                        : isActive
                        ? 'bg-amber-300'
                        : 'bg-stone-700'
                    }`}
                  />
                  <span
                    className={`truncate ${
                      isDone
                        ? 'text-stone-300'
                        : isActive
                        ? 'font-semibold text-amber-200'
                        : 'text-stone-500'
                    }`}
                  >
                    {SHORT_STEP_LABELS[step.id]}
                  </span>
                </div>
                <span
                  className={`font-mono-num shrink-0 text-[max(9.5px,calc(10.5*var(--ui-u)))] ${
                    isDone
                      ? 'text-sky-300/90'
                      : isActive
                      ? 'text-amber-300'
                      : 'text-stone-600'
                  }`}
                >
                  {isDone
                    ? '100%'
                    : isActive
                    ? `${Math.round(step.fraction * 100)}%`
                    : '—'}
                </span>
              </div>
            );
          })}
        </div>

        {safeMode && (
          <p className="mt-[calc(14*var(--ui-u))] text-center text-[max(10.5px,calc(11.5*var(--ui-u)))] font-medium text-amber-300/90">
            Initializing with Low-Power WebGL profile
          </p>
        )}
      </div>
    </div>
  );
};
