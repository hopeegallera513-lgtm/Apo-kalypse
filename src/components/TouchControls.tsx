import React, { useRef, useState } from 'react';
import { Crosshair, Flame, Wand2, Zap } from 'lucide-react';
import { ELEMENTS, ElementType, ServantClass } from '../game/loadout';
import { ClassEmblem, ElementEmblem } from './GameEmblems';

interface TouchControlsProps {
  servantClass: ServantClass;
  element: ElementType;
  onJoystickMove: (nx: number, ny: number) => void;
  onAttackHeldChange: (held: boolean) => void;
  onDash: () => void;
  onSkill: () => void;
  onBurst: () => void;
  onToggleLock: () => void;
  dashCooldownRatio: number;
  dashCooldownSec: number;
  skillCooldownRatio: number;
  skillCooldownSec: number;
  energy: number;
  attackChainStep: number;
  attackChainTotal: number;
  lockedTargetId: number | null;
  isHardLocked: boolean;
}

const RadialSweep: React.FC<{ ratio: number; size: number; color: string; strokeWidth?: number }> = ({
  ratio,
  size,
  color,
  strokeWidth = 3,
}) => {
  const clamped = Math.max(0, Math.min(1, ratio));
  if (clamped <= 0.005) return null;
  const r = (size - strokeWidth * 2) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - clamped);
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="pointer-events-none absolute inset-0 -rotate-90"
      aria-hidden="true"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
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
};

export const TouchControls: React.FC<TouchControlsProps> = ({
  servantClass,
  element,
  onJoystickMove,
  onAttackHeldChange,
  onDash,
  onSkill,
  onBurst,
  onToggleLock,
  dashCooldownRatio,
  dashCooldownSec,
  skillCooldownRatio,
  skillCooldownSec,
  energy,
  attackChainStep,
  attackChainTotal,
  lockedTargetId,
  isHardLocked,
}) => {
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [attackPressed, setAttackPressed] = useState(false);

  const elDef = ELEMENTS[element];
  const dashReady = dashCooldownRatio <= 0.01;
  const skillReady = skillCooldownRatio <= 0.01;
  const burstReady = energy >= 1;

  const updateStick = (clientX: number, clientY: number) => {
    const zone = zoneRef.current;
    if (!zone) return;
    const rect = zone.getBoundingClientRect();
    const midX = rect.left + rect.width / 2;
    const midY = rect.top + rect.height / 2;
    const maxR = rect.width / 2 - 28;

    let dx = clientX - midX;
    let dy = clientY - midY;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnobOffset({ x: dx, y: dy });
    onJoystickMove(dx / maxR, dy / maxR);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateStick(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    updateStick(e.clientX, e.clientY);
  };

  const resetStick = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    pointerIdRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onJoystickMove(0, 0);
  };

  const startAttackHold = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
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

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* Left Virtual Movement Joystick */}
      <div
        ref={zoneRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={resetStick}
        onPointerCancel={resetStick}
        onLostPointerCapture={resetStick}
        aria-label="Movement Joystick"
        className="pointer-events-auto fixed bottom-5 left-5 flex h-36 w-36 items-center justify-center rounded-full border-2 border-stone-500/40 bg-stone-950/75 shadow-[0_0_24px_rgba(0,0,0,0.5)] touch-none sm:bottom-6 sm:left-6 sm:h-40 sm:w-40"
      >
        <div className="pointer-events-none absolute inset-3 rounded-full border border-dashed border-stone-600/40" />
        <div
          className="pointer-events-none flex h-14 w-14 items-center justify-center rounded-full border-2 shadow-lg transition-shadow"
          style={{
            borderColor: elDef.color,
            backgroundColor: `${elDef.color}33`,
            boxShadow: knobOffset.x !== 0 || knobOffset.y !== 0 ? `0 0 16px ${elDef.color}88` : undefined,
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
        >
          <ElementEmblem element={element} className="h-5 w-5 text-white/90" />
        </div>
      </div>

      {/* Right Unified Action Arc (Genshin / Hades style) */}
      <div className="pointer-events-none fixed bottom-5 right-5 h-48 w-52 sm:bottom-6 sm:right-6">
        {/* 1. Target Lock-On Pin / Cycle (Tab) */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onToggleLock();
          }}
          aria-label="Toggle Target Lock-On (Tab)"
          title="Pin or Cycle Target Lock (Tab)"
          className={`pointer-events-auto absolute flex h-11 w-11 flex-col items-center justify-center rounded-full border-2 bg-stone-950/90 text-[9px] font-bold shadow-lg transition-transform active:scale-90 touch-none ${
            isHardLocked
              ? 'border-orange-500 text-orange-300 shadow-[0_0_14px_rgba(249,115,22,0.65)]'
              : lockedTargetId !== null
              ? 'border-cyan-400/80 text-cyan-200'
              : 'border-stone-600/70 text-stone-400 hover:border-stone-400'
          }`}
          style={{ right: '146px', bottom: '58px' }}
        >
          <Crosshair className="h-4 w-4" />
          <span className="mt-0.5 leading-none">{isHardLocked ? 'PIN' : 'LOCK'}</span>
          <span className="pointer-events-none absolute -top-1.5 right-0 hidden rounded bg-stone-900 px-1 py-0.5 font-mono text-[8px] text-stone-300 border border-stone-700 sm:inline">
            TAB
          </span>
        </button>

        {/* 2. Dash Satellite (Shift) */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onDash();
          }}
          aria-label="Dash (Shift)"
          className={`pointer-events-auto absolute flex h-15 w-15 flex-col items-center justify-center rounded-full border-2 bg-stone-950/92 font-display text-[10px] font-bold tracking-wide shadow-lg transition-transform active:scale-90 touch-none ${
            dashReady
              ? 'border-sky-300/90 text-sky-100 hover:bg-stone-900'
              : 'border-stone-700 text-stone-400'
          }`}
          style={{ right: '98px', bottom: '2px' }}
        >
          {!dashReady && (
            <>
              <span
                className="pointer-events-none absolute inset-0 rounded-full bg-stone-950/75"
              />
              <RadialSweep ratio={1 - dashCooldownRatio} size={60} color="#38bdf8" strokeWidth={3} />
            </>
          )}
          <Zap className="relative h-4 w-4 text-sky-300" />
          <span className="relative font-mono-num leading-tight">
            {dashReady ? 'DASH' : `${dashCooldownSec.toFixed(1)}s`}
          </span>
          <span className="pointer-events-none absolute -top-1.5 right-0 hidden rounded bg-stone-900 px-1 py-0.5 font-mono text-[8px] text-stone-300 border border-stone-700 sm:inline">
            SHF
          </span>
        </button>

        {/* 3. Elemental Skill Satellite (E) */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onSkill();
          }}
          aria-label="Cast Class Skill (E)"
          className="pointer-events-auto absolute flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 bg-stone-950/92 font-display text-[10px] font-bold text-white shadow-lg transition-transform active:scale-90 touch-none"
          style={{
            right: '84px',
            bottom: '76px',
            borderColor: skillReady ? elDef.color : '#44403c',
            boxShadow: skillReady ? `0 0 12px ${elDef.color}55` : undefined,
          }}
        >
          {!skillReady && (
            <>
              <span className="pointer-events-none absolute inset-0 rounded-full bg-stone-950/78" />
              <RadialSweep ratio={1 - skillCooldownRatio} size={64} color={elDef.color} strokeWidth={3.5} />
            </>
          )}
          <Wand2 className="relative h-4 w-4" style={{ color: skillReady ? elDef.color : '#a8a29e' }} />
          <span className="relative font-mono-num leading-tight">
            {skillReady ? 'SKILL' : `${skillCooldownSec.toFixed(1)}s`}
          </span>
          <span className="pointer-events-none absolute -top-1.5 right-0 hidden rounded bg-stone-900 px-1 py-0.5 font-mono text-[8px] text-stone-200 border border-stone-700 sm:inline">
            E
          </span>
        </button>

        {/* 4. Noble Phantasm Burst Satellite (Q) */}
        <button
          type="button"
          disabled={!burstReady}
          onPointerDown={(e) => {
            e.stopPropagation();
            onBurst();
          }}
          aria-label="Unleash Noble Phantasm Burst (Q)"
          className={`pointer-events-auto absolute flex h-[68px] w-[68px] flex-col items-center justify-center overflow-hidden rounded-full border-2 bg-stone-950/95 font-display text-[10px] font-extrabold text-white shadow-xl transition-transform active:scale-90 touch-none ${
            burstReady ? 'ring-2 ring-amber-300/70' : 'opacity-92'
          }`}
          style={{
            right: '6px',
            bottom: '98px',
            borderColor: burstReady ? elDef.color : '#57534e',
            boxShadow: burstReady ? `0 0 22px ${elDef.color}` : undefined,
          }}
        >
          <span
            className="pointer-events-none absolute inset-x-0 bottom-0 transition-all duration-150"
            style={{
              height: `${Math.min(1, Math.max(0, energy)) * 100}%`,
              backgroundColor: `${elDef.color}55`,
            }}
          />
          <RadialSweep ratio={Math.min(1, Math.max(0, energy))} size={68} color={elDef.color} strokeWidth={3.5} />
          <Flame className="relative h-5 w-5" style={{ color: burstReady ? '#fef08a' : elDef.color }} />
          <span className="relative font-mono-num leading-tight">
            {burstReady ? 'BURST!' : `${Math.floor(energy * 100)}%`}
          </span>
          <span className="pointer-events-none absolute top-0.5 right-1 hidden rounded bg-stone-900/95 px-1 py-0.5 font-mono text-[8px] text-stone-200 border border-stone-700 sm:inline">
            Q
          </span>
        </button>

        {/* 5. Primary Hold-to-Combo Attack Anchor (Space / Click) */}
        <div className="absolute right-0 bottom-0 flex flex-col items-center">
          <button
            type="button"
            onPointerDown={startAttackHold}
            onPointerUp={endAttackHold}
            onPointerCancel={endAttackHold}
            aria-label="Attack — Hold to Auto-Combo (Space)"
            className={`pointer-events-auto relative flex h-[84px] w-[84px] flex-col items-center justify-center rounded-full border-3 bg-stone-950/95 font-display text-xs font-extrabold tracking-wider text-white shadow-2xl transition-transform touch-none ${
              attackPressed ? 'scale-92' : 'hover:scale-[1.03]'
            }`}
            style={{
              borderColor: elDef.color,
              boxShadow: attackPressed ? `0 0 24px ${elDef.color}` : `0 0 14px ${elDef.color}55`,
            }}
          >
            <ClassEmblem servantClass={servantClass} className="mb-0.5 h-6 w-6" />
            <span>ATK</span>
            {/* Combo Chain Step Pips */}
            <div className="mt-1 flex items-center gap-1" aria-hidden="true">
              {Array.from({ length: totalPips }).map((_, idx) => {
                const active = idx < attackChainStep;
                return (
                  <span
                    key={idx}
                    className="h-1.5 w-2.5 rounded-full transition-all"
                    style={{
                      backgroundColor: active ? elDef.color : '#44403c',
                      boxShadow: active ? `0 0 6px ${elDef.color}` : undefined,
                    }}
                  />
                );
              })}
            </div>
            <span className="pointer-events-none absolute -top-1.5 right-0 hidden rounded bg-stone-900 px-1.5 py-0.5 font-mono text-[8px] text-stone-200 border border-stone-700 sm:inline">
              SPC
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
