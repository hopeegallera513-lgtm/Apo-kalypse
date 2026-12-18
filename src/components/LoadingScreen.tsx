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
      className={`fixed inset-0 z-[60] flex flex-col items-center justify-center overflow-hidden bg-[#0c0a09] px-5 py-4 text-stone-100 select-none ${
        reducedMotion ? '' : 'transition-opacity duration-200 ease-out'
      } ${fadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
      style={{
        backgroundImage:
          'radial-gradient(ellipse 74% 58% at 50% 42%, rgba(240, 180, 41, 0.12) 0%, rgba(14, 116, 144, 0.12) 48%, #0c0a09 100%)',
      }}
    >
      <div className="flex w-full max-w-[540px] flex-col items-center">
        {/* Sanctuary Diamond Crest */}
        <svg
          aria-hidden="true"
          viewBox="0 0 64 64"
          className="h-[clamp(38px,7.5dvh,56px)] w-[clamp(38px,7.5dvh,56px)] text-amber-300 drop-shadow-[0_0_18px_rgba(251,191,36,0.28)]"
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
        <h1 className="mt-[clamp(8px,1.8dvh,16px)] text-center font-display text-[clamp(1.35rem,4.5dvh,2.2rem)] font-extrabold tracking-[0.14em] text-stone-100 uppercase">
          Apo//kalypse
        </h1>

        {/* Primary Accurate Progress Readout */}
        <div className="mt-[clamp(18px,4dvh,34px)] w-full">
          <div className="flex items-baseline justify-between gap-4">
            <span className="truncate text-[clamp(12px,2dvh,14px)] font-semibold text-stone-100">
              {snapshot.activeLabel}
            </span>
            <span className="font-mono-num shrink-0 text-[clamp(18px,3.2dvh,26px)] font-bold tracking-tight text-amber-300">
              {snapshot.percent}%
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="Game startup progress"
            aria-valuenow={snapshot.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-2 h-1.5 w-full overflow-hidden rounded-sm bg-stone-800/90 shadow-inner"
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

          <div className="mt-2 flex items-center justify-between gap-3 text-[clamp(10.5px,1.7dvh,12px)] text-stone-400">
            <span className="truncate">{snapshot.activeDetail}</span>
            <span className="font-mono-num shrink-0 text-stone-300">
              {snapshot.completedCount} / {snapshot.totalCount} stages
            </span>
          </div>
        </div>

        {/* Real Subsystem Stage Ledger */}
        <div className="mt-[clamp(14px,3dvh,24px)] grid w-full grid-cols-2 gap-x-4 gap-y-[clamp(6px,1.3dvh,10px)] border-t border-stone-800/80 pt-[clamp(12px,2.4dvh,18px)] text-[clamp(10px,1.55dvh,11.5px)] sm:grid-cols-3">
          {snapshot.steps.map((step) => {
            const isDone = step.fraction >= 1;
            const isActive = !isDone && step.status === 'active';
            return (
              <div
                key={step.id}
                className="flex min-w-0 items-center justify-between gap-1.5"
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 shrink-0 rotate-45 ${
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
                  className={`font-mono-num shrink-0 text-[clamp(9px,1.4dvh,10.5px)] ${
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
          <p className="mt-[clamp(10px,2dvh,16px)] text-center text-[11px] font-medium text-amber-300/90">
            Initializing with Low-Power WebGL profile
          </p>
        )}
      </div>
    </div>
  );
};
