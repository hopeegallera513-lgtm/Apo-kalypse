import React, { useEffect, useRef, useState } from 'react';
import { ELEMENTS, ElementType, ServantClass } from '../game/loadout';
import { PLAIN_ELEMENT_VISUAL } from '../game/talents';
import { BufferedActionType, InputBuffer } from '../game/combat/inputBuffer';
import {
  DashBootIcon,
  InteractShrineIcon,
  LockOnReticleIcon,
  SkillRuneIcon,
  UltimateSunburstIcon,
} from './FantasyIcons';
import { ClassEmblem, ElementEmblem } from './GameEmblems';
import { getTouchScale } from '../ui/viewportScale';

interface TouchControlsProps {
  servantClass: ServantClass;
  element: ElementType | null;
  onJoystickMove: (nx: number, ny: number) => void;
  onAttackHeldChange: (held: boolean) => void;
  onDash: () => void;
  onSkill: () => void;
  onBurst: () => void;
  onFlushBufferedInput?: (action: BufferedActionType) => void;
  onToggleLock: () => void;
  onInteract: () => void;
  dashCooldownRatio: number;
  dashCooldownSec: number;
  skillCooldownRatio: number;
  skillCooldownSec: number;
  energy: number;
  isExhausted: boolean;
  counterReadySec: number;
  finisherReady: boolean;
  interactLabel: string | null;
  attackChainStep: number;
  attackChainTotal: number;
  lockedTargetId: number | null;
  isHardLocked: boolean;
}

const RadialSweep = React.memo<{ ratio: number; color: string; strokeWidth?: number }>(
  ({ ratio, color, strokeWidth = 6 }) => {
    const clamped = Math.max(0, Math.min(1, ratio));
    if (clamped <= 0.005) return null;
    const r = 50 - strokeWidth;
    const circ = 2 * Math.PI * r;
    const offset = circ * (1 - clamped);
    return (
      <svg
        viewBox="0 0 100 100"
        className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
    );
  }
);

/** Detects whether a physical desktop keyboard/mouse is actively being used (hides keycaps on coarse touch screens). */
function useDesktopKeyHints(): boolean {
  const [showHints, setShowHints] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(pointer: fine) and (hover: hover)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(pointer: fine) and (hover: hover)');
    const sync = () => setShowHints(mq.matches);
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') setShowHints(false);
      else if (e.pointerType === 'mouse' && mq.matches) setShowHints(true);
    };
    const onKeyDown = () => {
      if (mq.matches) setShowHints(true);
    };
    mq.addEventListener?.('change', sync);
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('keydown', onKeyDown, { passive: true });
    return () => {
      mq.removeEventListener?.('change', sync);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return showHints;
}

const STICK_DIAMETER_U = 128;
const STICK_RADIUS_U = STICK_DIAMETER_U / 2;
const KNOB_MAX_TRAVEL_U = 44;

export const TouchControls: React.FC<TouchControlsProps> = React.memo(({
  servantClass,
  element,
  onJoystickMove,
  onAttackHeldChange,
  onDash,
  onSkill,
  onBurst,
  onFlushBufferedInput,
  onToggleLock,
  onInteract,
  dashCooldownRatio,
  dashCooldownSec,
  skillCooldownRatio,
  skillCooldownSec,
  energy,
  isExhausted,
  counterReadySec,
  finisherReady,
  interactLabel,
  attackChainStep,
  attackChainTotal,
  lockedTargetId,
  isHardLocked,
}) => {
  const leftZoneRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const knobOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pointerIdRef = useRef<number | null>(null);
  const originRef = useRef<{ x: number; y: number } | null>(null);
  const [stickOrigin, setStickOrigin] = useState<{ left: number; bottom: number } | null>(null);
  const [attackPressed, setAttackPressed] = useState(false);
  const showKeyHints = useDesktopKeyHints();

  const elDef = element ? ELEMENTS[element] : PLAIN_ELEMENT_VISUAL;
  const dashReady = dashCooldownRatio <= 0.01 && !isExhausted;
  const skillReady = skillCooldownRatio <= 0.01;
  const burstReady = energy >= 1;
  const stickActive = stickOrigin !== null;

  const updateStick = (clientX: number, clientY: number) => {
    const origin = originRef.current;
    if (!origin) return;
    const maxTravel = KNOB_MAX_TRAVEL_U * getTouchScale();
    let dx = clientX - origin.x;
    let dy = clientY - origin.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxTravel) {
      dx = (dx / dist) * maxTravel;
      dy = (dy / dist) * maxTravel;
    }
    knobOffsetRef.current.x = dx;
    knobOffsetRef.current.y = dy;
    if (knobRef.current) {
      knobRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    }
    onJoystickMove(dx / maxTravel, dy / maxTravel);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const zone = leftZoneRef.current;
    if (!zone) return;
    const rect = zone.getBoundingClientRect();
    const stickRadius = STICK_RADIUS_U * getTouchScale();

    // Clamp floating joystick origin comfortably inside the left capture zone
    const pad = stickRadius + 8;
    const clampedX = Math.max(rect.left + pad, Math.min(rect.right - pad, e.clientX));
    const clampedY = Math.max(rect.top + pad, Math.min(rect.bottom - pad, e.clientY));

    pointerIdRef.current = e.pointerId;
    originRef.current = { x: clampedX, y: clampedY };
    updateStick(e.clientX, e.clientY);
    setStickOrigin({
      left: clampedX - rect.left - stickRadius,
      bottom: rect.bottom - clampedY - stickRadius,
    });

    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    updateStick(e.clientX, e.clientY);
  };

  const resetStick = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    pointerIdRef.current = null;
    originRef.current = null;
    knobOffsetRef.current.x = 0;
    knobOffsetRef.current.y = 0;
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
    }
    setStickOrigin(null);
    onJoystickMove(0, 0);
  };

  const inputBufferRef = useRef<InputBuffer>(new InputBuffer(150));

  const flushInputBuffer = () => {
    if (!onFlushBufferedInput) return;
    const now = performance.now();
    let action = inputBufferRef.current.consume(['attack', 'dodge', 'skill1', 'skill2', 'ultimate'], now);
    while (action) {
      onFlushBufferedInput(action);
      action = inputBufferRef.current.consume(['attack', 'dodge', 'skill1', 'skill2', 'ultimate'], now);
    }
  };

  const startAttackHold = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    inputBufferRef.current.push('attack', performance.now());
    flushInputBuffer();
    setAttackPressed(true);
    onAttackHeldChange(true);
  };

  const endAttackHold = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (attackPressed) {
      setAttackPressed(false);
      onAttackHeldChange(false);
    }
  };

  const totalPips = Math.max(1, attackChainTotal);
  const atkModeLabel = finisherReady ? 'FINISH' : counterReadySec > 0 ? 'COUNT!' : 'ATK';
  const atkBorderColor = finisherReady ? '#f59e0b' : counterReadySec > 0 ? '#38bdf8' : elDef.color;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* Left Floating Virtual Movement Joystick Capture Zone */}
      <div
        ref={leftZoneRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={resetStick}
        onPointerCancel={resetStick}
        onLostPointerCapture={resetStick}
        aria-label="Movement Joystick"
        className="pointer-events-auto fixed bottom-0 left-0 h-[60dvh] w-[38vw] touch-none"
      >
        <div
          className={`pointer-events-none absolute flex items-center justify-center rounded-full aspect-square border-2 border-stone-300/60 bg-stone-950/50 shadow-[0_0_20px_rgba(0,0,0,0.5)] transition-opacity duration-150 ${
            stickActive ? 'opacity-95' : 'opacity-60'
          }`}
          style={{
            width: `calc(${STICK_DIAMETER_U} * var(--tc-u))`,
            height: `calc(${STICK_DIAMETER_U} * var(--tc-u))`,
            ...(stickOrigin
              ? { left: `${stickOrigin.left}px`, bottom: `${stickOrigin.bottom}px` }
              : {
                  left: 'max(calc(18 * var(--tc-u)), env(safe-area-inset-left, 0px))',
                  bottom: 'max(calc(18 * var(--tc-u)), env(safe-area-inset-bottom, 0px))',
                }),
          }}
        >
          <div
            className="pointer-events-none absolute rounded-full border border-dashed border-stone-400/50"
            style={{ inset: 'calc(12 * var(--tc-u))' }}
          />
          <div
            ref={knobRef}
            className="pointer-events-none flex items-center justify-center rounded-full border-2 shadow-lg will-change-transform"
            style={{
              width: 'calc(54 * var(--tc-u))',
              height: 'calc(54 * var(--tc-u))',
              borderColor: elDef.color,
              backgroundColor: `${elDef.color}42`,
              boxShadow: stickActive ? `0 0 14px ${elDef.color}99` : undefined,
              transform: `translate3d(${knobOffsetRef.current.x}px, ${knobOffsetRef.current.y}px, 0)`,
            }}
          >
            <span
              className="inline-flex items-center justify-center text-white/95"
              style={{ width: 'calc(24 * var(--tc-u))', height: 'calc(24 * var(--tc-u))' }}
            >
              {element ? (
                <ElementEmblem element={element} className="h-full w-full" />
              ) : (
                <ClassEmblem servantClass={servantClass} className="h-full w-full" />
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Right Ergonomic Radial Thumb Arc (Aligned baseline with Joystick, Safe-area anchored) */}
      <div
        className="pointer-events-none fixed"
        style={{
          width: 'calc(210 * var(--tc-u))',
          height: 'calc(216 * var(--tc-u))',
          right: 'max(calc(18 * var(--tc-u)), env(safe-area-inset-right, 0px))',
          bottom: 'max(calc(18 * var(--tc-u)), env(safe-area-inset-bottom, 0px))',
        }}
      >
        {/* Contextual Park / Portal Interact Button */}
        {interactLabel && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onInteract();
            }}
            className="pointer-events-auto absolute flex items-center justify-center gap-1.5 rounded-xl border-2 border-sky-300 bg-sky-500 font-display font-extrabold text-stone-950 shadow-[0_0_16px_rgba(56,189,248,0.65)] transition-transform active:scale-95 touch-none opacity-95 origin-right"
            style={{
              right: 'calc(4 * var(--tc-u))',
              bottom: 'calc(172 * var(--tc-u))',
              minWidth: 'calc(132 * var(--tc-u))',
              height: 'max(var(--ui-hit-min), calc(42 * var(--tc-u)))',
              padding: '0 calc(12 * var(--tc-u))',
              fontSize: 'max(11px, calc(11 * var(--tc-u)))',
            }}
          >
            <InteractShrineIcon
              className="shrink-0"
              style={{ width: 'calc(14 * var(--tc-u))', height: 'calc(14 * var(--tc-u))' }}
            />
            <span className="truncate whitespace-nowrap">{interactLabel}</span>
            {showKeyHints && (
              <span className="desktop-keyhint rounded bg-stone-950/25 px-1 font-mono text-[8px]">F</span>
            )}
          </button>
        )}

        {/* 1. TARGET LOCK */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onToggleLock();
          }}
          aria-label="Toggle Target Lock-On"
          className={`pointer-events-auto absolute flex flex-col items-center justify-center rounded-full border-2 bg-stone-950/50 font-bold shadow-lg transition-transform active:scale-90 touch-none after:content-[''] after:absolute after:-inset-1 after:rounded-full ${
            isHardLocked
              ? 'border-orange-500 text-orange-300 shadow-[0_0_12px_rgba(249,115,22,0.65)]'
              : lockedTargetId !== null
              ? 'border-cyan-400 text-cyan-200'
              : 'border-cyan-500/60 text-stone-200 hover:border-cyan-400'
          }`}
          style={{
            width: 'max(var(--ui-hit-min), calc(52 * var(--tc-u)))',
            height: 'max(var(--ui-hit-min), calc(52 * var(--tc-u)))',
            right: 'calc(146 * var(--tc-u))',
            bottom: 'calc(60 * var(--tc-u))',
            fontSize: 'max(9.5px, calc(9.5 * var(--tc-u)))',
          }}
        >
          <LockOnReticleIcon style={{ width: 'calc(15 * var(--tc-u))', height: 'calc(15 * var(--tc-u))' }} />
          <span className="mt-0.5 leading-none">{isHardLocked ? 'PIN' : 'LOCK'}</span>
          {showKeyHints && (
            <span className="desktop-keyhint pointer-events-none absolute -top-1.5 right-0 rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-mono text-[8px] text-stone-300">
              TAB
            </span>
          )}
        </button>

        {/* 2. DASH */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onDash();
          }}
          aria-label="Dash / Perfect Dash"
          className={`pointer-events-auto absolute flex flex-col items-center justify-center rounded-full border-2 bg-stone-950/50 font-display font-bold tracking-wide shadow-lg transition-transform active:scale-90 touch-none after:content-[''] after:absolute after:-inset-1 after:rounded-full ${
            dashReady
              ? 'border-sky-400 text-sky-100 hover:bg-stone-900'
              : 'border-stone-700 text-stone-400'
          }`}
          style={{
            width: 'max(var(--ui-hit-min), calc(58 * var(--tc-u)))',
            height: 'max(var(--ui-hit-min), calc(58 * var(--tc-u)))',
            right: 'calc(98 * var(--tc-u))',
            bottom: 'calc(6 * var(--tc-u))',
            fontSize: 'max(10px, calc(10 * var(--tc-u)))',
          }}
        >
          {dashCooldownRatio > 0.01 && (
            <>
              <span className="pointer-events-none absolute inset-0 rounded-full bg-stone-950/75" />
              <RadialSweep ratio={1 - dashCooldownRatio} color="#38bdf8" strokeWidth={6} />
            </>
          )}
          <DashBootIcon
            className="relative text-sky-300"
            style={{ width: 'calc(17 * var(--tc-u))', height: 'calc(17 * var(--tc-u))' }}
          />
          <span className="relative font-mono-num leading-tight">
            {dashCooldownRatio <= 0.01 ? (isExhausted ? 'EXH' : 'DASH') : `${dashCooldownSec.toFixed(1)}s`}
          </span>
          {showKeyHints && (
            <span className="desktop-keyhint pointer-events-none absolute -top-1.5 right-0 rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-mono text-[8px] text-stone-300">
              SHF
            </span>
          )}
        </button>

        {/* 3. SKILL */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            inputBufferRef.current.push('skill1', performance.now());
            flushInputBuffer();
            onSkill();
          }}
          aria-label="Cast Class Skill"
          className="pointer-events-auto absolute flex flex-col items-center justify-center rounded-full border-2 bg-stone-950/50 font-display font-bold text-white shadow-lg transition-transform active:scale-90 touch-none after:content-[''] after:absolute after:-inset-1 after:rounded-full"
          style={{
            width: 'max(var(--ui-hit-min), calc(60 * var(--tc-u)))',
            height: 'max(var(--ui-hit-min), calc(60 * var(--tc-u)))',
            right: 'calc(78 * var(--tc-u))',
            bottom: 'calc(72 * var(--tc-u))',
            fontSize: 'max(10px, calc(10 * var(--tc-u)))',
            borderColor: skillReady ? '#34d399' : '#44403c',
            boxShadow: skillReady ? '0 0 12px rgba(52, 211, 153, 0.45)' : undefined,
          }}
        >
          {!skillReady && (
            <>
              <span className="pointer-events-none absolute inset-0 rounded-full bg-stone-950/78" />
              <RadialSweep ratio={1 - skillCooldownRatio} color="#34d399" strokeWidth={6} />
            </>
          )}
          <SkillRuneIcon
            className="relative"
            style={{
              width: 'calc(18 * var(--tc-u))',
              height: 'calc(18 * var(--tc-u))',
              color: skillReady ? '#6ee7b7' : '#a8a29e',
            }}
          />
          <span className="relative font-mono-num leading-tight">
            {skillReady ? 'SKILL' : `${skillCooldownSec.toFixed(1)}s`}
          </span>
          {showKeyHints && (
            <span className="desktop-keyhint pointer-events-none absolute -top-1.5 right-0 rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-mono text-[8px] text-stone-200">
              E
            </span>
          )}
        </button>

        {/* 4. ULTIMATE */}
        <button
          type="button"
          disabled={!burstReady}
          onPointerDown={(e) => {
            e.stopPropagation();
            onBurst();
          }}
          aria-label="Unleash Ultimate"
          className={`pointer-events-auto absolute flex flex-col items-center justify-center rounded-full border-2 bg-stone-950/50 font-display font-extrabold text-white shadow-xl transition-transform active:scale-90 touch-none after:content-[''] after:absolute after:-inset-1 after:rounded-full ${
            burstReady ? 'ring-2 ring-amber-300/75' : 'opacity-92'
          }`}
          style={{
            width: 'max(var(--ui-hit-min), calc(62 * var(--tc-u)))',
            height: 'max(var(--ui-hit-min), calc(62 * var(--tc-u)))',
            right: 'calc(12 * var(--tc-u))',
            bottom: 'calc(98 * var(--tc-u))',
            fontSize: 'max(10.5px, calc(10.5 * var(--tc-u)))',
            borderColor: burstReady ? '#fbbf24' : '#78350f',
            boxShadow: burstReady ? '0 0 18px rgba(251, 191, 36, 0.7)' : undefined,
          }}
        >
          <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
            <span
              className="pointer-events-none absolute inset-x-0 bottom-0 transition-all duration-150"
              style={{
                height: `${Math.min(1, Math.max(0, energy)) * 100}%`,
                backgroundColor: burstReady ? 'rgba(251, 191, 36, 0.35)' : `${elDef.color}44`,
              }}
            />
          </span>
          <RadialSweep ratio={Math.min(1, Math.max(0, energy))} color="#fbbf24" strokeWidth={6} />
          <UltimateSunburstIcon
            className="relative"
            style={{
              width: 'calc(19 * var(--tc-u))',
              height: 'calc(19 * var(--tc-u))',
              color: burstReady ? '#fef08a' : '#f59e0b',
            }}
          />
          <span className="relative font-mono-num leading-tight">
            {burstReady ? 'ULT!' : `${Math.floor(energy * 100)}%`}
          </span>
          {showKeyHints && (
            <span className="desktop-keyhint pointer-events-none absolute top-0.5 right-1 rounded border border-stone-700 bg-stone-900/95 px-1 py-0.5 font-mono text-[8px] text-stone-200">
              Q
            </span>
          )}
        </button>

        {/* 5. PRIMARY ATK ANCHOR (Bottom-Right Corner) */}
        <button
          type="button"
          onPointerDown={startAttackHold}
          onPointerUp={endAttackHold}
          onPointerCancel={endAttackHold}
          onLostPointerCapture={endAttackHold}
          aria-label="Attack / Counter / Execution"
          className={`pointer-events-auto absolute flex flex-col items-center justify-center rounded-full border-[3px] bg-stone-950/50 font-display font-extrabold tracking-wider text-white shadow-2xl transition-transform touch-none after:content-[''] after:absolute after:-inset-1.5 after:rounded-full ${
            attackPressed ? 'scale-92' : 'hover:scale-[1.03]'
          }`}
          style={{
            width: 'max(var(--ui-hit-min), calc(82 * var(--tc-u)))',
            height: 'max(var(--ui-hit-min), calc(82 * var(--tc-u)))',
            right: 'calc(4 * var(--tc-u))',
            bottom: 'calc(4 * var(--tc-u))',
            fontSize: 'max(12px, calc(12.5 * var(--tc-u)))',
            borderColor: atkBorderColor,
            boxShadow:
              attackPressed || finisherReady || counterReadySec > 0
                ? `0 0 22px ${atkBorderColor}`
                : `0 0 14px ${atkBorderColor}55`,
          }}
        >
          <span
            className="mb-0.5 inline-flex items-center justify-center"
            style={{ width: 'calc(26 * var(--tc-u))', height: 'calc(26 * var(--tc-u))' }}
          >
            <ClassEmblem servantClass={servantClass} className="h-full w-full" />
          </span>
          <span className="leading-none">{atkModeLabel}</span>
          <div className="mt-1 flex items-center gap-0.5" aria-hidden="true">
            {Array.from({ length: totalPips }).map((_, idx) => {
              const active = idx < attackChainStep;
              return (
                <span
                  key={idx}
                  className="rounded-full transition-all"
                  style={{
                    width: 'calc(9.5 * var(--tc-u))',
                    height: 'calc(4 * var(--tc-u))',
                    backgroundColor: active ? atkBorderColor : '#44403c',
                    boxShadow: active ? `0 0 4px ${atkBorderColor}` : undefined,
                  }}
                />
              );
            })}
          </div>
          {showKeyHints && (
            <span className="desktop-keyhint pointer-events-none absolute -top-1.5 right-0 rounded border border-stone-700 bg-stone-900 px-1.5 py-0.5 font-mono text-[8px] text-stone-200">
              SPC
            </span>
          )}
        </button>
      </div>
    </div>
  );
});
