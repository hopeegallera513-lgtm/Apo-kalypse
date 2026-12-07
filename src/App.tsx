import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Backpack,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
  Settings,
  ShieldCheck,
  Skull,
  Sparkles,
  User,
  Volume2,
  VolumeX,
  ZoomIn,
} from 'lucide-react';
import { CharacterMenu, MenuTab } from './components/CharacterMenu';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ClassEmblem, ElementEmblem } from './components/GameEmblems';
import { TouchControls } from './components/TouchControls';
import {
  AccessibilitySettings,
  FloatTextItem,
  GamePhase,
  HudSnapshot,
  INITIAL_ZOMBIE_COUNT,
  PLAYER_MAX_HP,
} from './game/constants';
import {
  CLASSES,
  CLASS_ORDER,
  ELEMENTS,
  ELEMENT_ORDER,
  ElementType,
  ServantClass,
  combineMods,
} from './game/loadout';
import {
  LootToastItem,
  RpgState,
  computeStats,
  loadSavedProfile,
  resetSavedProfile,
  rollKillLoot,
  saveProfile,
} from './game/rpg';
import { KidapawanGameEngine } from './game/GameEngine';

const INITIAL_HUD: HudSnapshot = {
  hp: PLAYER_MAX_HP,
  maxHp: PLAYER_MAX_HP,
  kills: 0,
  score: 0,
  combo: 0,
  wave: 1,
  streetZombies: INITIAL_ZOMBIE_COUNT,
  inPlaza: true,
  zoneLabel: 'SAFE ZONE · KIDAPAWAN PLAZA',
  dashCooldownRatio: 0,
  dashCooldownSec: 0,
  attackCooldownRatio: 0,
  fps: 60,
  zoom: 1,
  isMuted: false,
  level: 1,
  exp: 0,
  expToNext: 80,
  comboRank: 'D',
  comboMult: 1.0,
  attackChainStep: 0,
  attackChainTotal: 4,
  attackStepName: '',
  activePerks: [],
  skillCooldownRatio: 0,
  skillCooldownSec: 0,
  skillName: 'Skill',
  energy: 0,
  burstName: 'Burst',
  lockedTargetId: null,
  isHardLocked: false,
  lockedTargetName: '',
  activeBoss: null,
};

function GameViewport() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<KidapawanGameEngine | null>(null);

  const initialSave = useMemo(() => loadSavedProfile(), []);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [floats, setFloats] = useState<FloatTextItem[]>([]);
  const [lootToasts, setLootToasts] = useState<LootToastItem[]>([]);
  const [servantClass, setServantClass] = useState<ServantClass>('saber');
  const [element, setElement] = useState<ElementType>('pyro');
  const [titleViewMode, setTitleViewMode] = useState<'hero' | 'map'>('hero');
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const [rpg, setRpg] = useState<RpgState>(() => initialSave.rpg);
  const [bestScore, setBestScore] = useState<number>(() => initialSave.bestScore);
  const [bestWave, setBestWave] = useState<number>(() => initialSave.bestWave);
  const [accessibility, setAccessibility] = useState<AccessibilitySettings>(() => ({
    shakeStrength: initialSave.shakeStrength,
    reducedMotion: initialSave.reducedMotion,
  }));
  const [menu, setMenu] = useState<MenuTab | null>(null);
  const pausedByMenu = useRef(false);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [engineConfig, setEngineConfig] = useState<{ attempt: number; safeMode: boolean }>({
    attempt: 0,
    safeMode: false,
  });

  // Persist RPG, high scores, and accessibility settings automatically
  useEffect(() => {
    saveProfile({
      version: 1,
      rpg,
      bestScore,
      bestWave,
      shakeStrength: accessibility.shakeStrength,
      reducedMotion: accessibility.reducedMotion,
    });
  }, [rpg, bestScore, bestWave, accessibility]);

  // Update Best Score & Best Wave live as the run progresses
  useEffect(() => {
    if (hud.score > bestScore) setBestScore(hud.score);
    if (hud.wave > bestWave) setBestWave(hud.wave);
  }, [hud.score, hud.wave, bestScore, bestWave]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const floatTimers = new Set<number>();
    const toastTimers = new Set<number>();
    let engine: KidapawanGameEngine | null = null;
    try {
      engine = new KidapawanGameEngine(
        container,
        {
          onPhaseChange: (nextPhase) => setPhase(nextPhase),
          onHudUpdate: (nextHud) => setHud(nextHud),
          onFloatText: (item) => {
            setFloats((prev) => [...prev.slice(-14), item]);
            const tid = window.setTimeout(() => {
              floatTimers.delete(tid);
              setFloats((prev) => prev.filter((f) => f.id !== item.id));
            }, 720);
            floatTimers.add(tid);
          },
          onFatalError: (msg) => setFatalError(msg),
          onContextRestored: () => setFatalError(null),
          onKill: (info) => {
            setRpg((prev) => {
              const { next, toast } = rollKillLoot(prev, Boolean(info?.isBoss), Boolean(info?.isElite));
              if (toast) {
                setLootToasts((cur) => [...cur.slice(-3), toast]);
                const tId = window.setTimeout(() => {
                  toastTimers.delete(tId);
                  setLootToasts((cur) => cur.filter((x) => x.id !== toast.id));
                }, 3600);
                toastTimers.add(tId);
              }
              return next;
            });
          },
        },
        { safeMode: engineConfig.safeMode }
      );
      engineRef.current = engine;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!engineConfig.safeMode && !/blocked/i.test(msg)) {
        setEngineConfig((prev) => ({ attempt: prev.attempt + 1, safeMode: true }));
      } else {
        setFatalError(msg);
      }
    }

    return () => {
      floatTimers.forEach((tid) => clearTimeout(tid));
      floatTimers.clear();
      toastTimers.forEach((tid) => clearTimeout(tid));
      toastTimers.clear();
      engine?.dispose();
      engineRef.current = null;
    };
  }, [engineConfig.attempt, engineConfig.safeMode]);

  const activeLoadout = useMemo(() => ({ servantClass, element }), [servantClass, element]);
  const stats = useMemo(() => computeStats(rpg, activeLoadout), [rpg, activeLoadout]);

  // Keep engine live 3D character skin, element aura, stats, and accessibility synced
  useEffect(() => {
    engineRef.current?.setLoadout(activeLoadout);
    engineRef.current?.setStats(stats);
  }, [activeLoadout, stats]);

  useEffect(() => {
    engineRef.current?.setAccessibility(accessibility);
  }, [accessibility]);

  useEffect(() => {
    engineRef.current?.setTitleViewMode(titleViewMode);
  }, [titleViewMode]);

  const handleSelectClass = (id: ServantClass) => {
    setServantClass(id);
    if (titleViewMode !== 'hero') {
      setTitleViewMode('hero');
      engineRef.current?.setTitleViewMode('hero');
    }
    engineRef.current?.previewLoadout({ servantClass: id, element }, true);
  };

  const handleSelectElement = (id: ElementType) => {
    setElement(id);
    engineRef.current?.previewLoadout({ servantClass, element: id }, true);
  };

  const startWithLoadout = () => {
    engineRef.current?.setStats(stats);
    engineRef.current?.setAccessibility(accessibility);
    engineRef.current?.startGame({ servantClass, element });
  };

  const openMenu = (tab: MenuTab) => {
    if (phase === 'title' || phase === 'gameover' || phase === 'levelup') return;
    if (phase === 'playing') {
      engineRef.current?.pauseGame();
      pausedByMenu.current = true;
    }
    setMenu(tab);
  };

  const closeMenu = () => {
    setMenu(null);
    if (pausedByMenu.current) {
      pausedByMenu.current = false;
      engineRef.current?.resumeGame();
    }
  };

  const handleResetSave = () => {
    const fresh = resetSavedProfile();
    setRpg(fresh.rpg);
    setBestScore(fresh.bestScore);
    setBestWave(fresh.bestWave);
    setAccessibility({ shakeStrength: fresh.shakeStrength, reducedMotion: fresh.reducedMotion });
  };

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const menuRef = useRef(menu);
  menuRef.current = menu;
  const openRef = useRef(openMenu);
  openRef.current = openMenu;
  const closeRef = useRef(closeMenu);
  closeRef.current = closeMenu;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (phaseRef.current === 'title' && e.code === 'KeyH') {
        setDockCollapsed((prev) => !prev);
        return;
      }
      if (menuRef.current && (e.code === 'Escape' || e.code === 'KeyP')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeRef.current();
        return;
      }
      if (e.code === 'KeyC' || e.code === 'KeyB') {
        const tab: MenuTab = e.code === 'KeyC' ? 'character' : 'bag';
        if (menuRef.current === tab) closeRef.current();
        else openRef.current(tab);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const cls = CLASSES[servantClass];
  const el = ELEMENTS[element];
  const accent = el.color;
  const preview = useMemo(() => combineMods(activeLoadout), [activeLoadout]);
  const pct = (v: number) => `${v >= 1 ? '+' : ''}${Math.round((v - 1) * 100)}%`;

  const hpPercent = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const hpColor = hpPercent > 55 ? 'bg-emerald-500' : hpPercent > 28 ? 'bg-amber-400' : 'bg-red-500';
  const expPercent = Math.min(100, Math.max(0, (hud.exp / Math.max(1, hud.expToNext)) * 100));

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-stone-950">
      {/* Isolated WebGL Canvas Container */}
      <div ref={mountRef} className="fixed inset-0 z-0 h-full w-full" />

      {/* Fatal WebGL Error Box */}
      {fatalError && (
        <div className="fixed inset-6 z-50 flex items-center justify-center">
          <div className="max-w-lg rounded-xl border-2 border-red-500 bg-stone-950/96 p-6 text-red-200 shadow-2xl">
            <h2 className="font-display text-lg font-bold text-red-400">WebGL / Engine Error</h2>
            <p className="mt-2 font-mono-num text-xs leading-relaxed whitespace-pre-wrap">{fatalError}</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setFatalError(null);
                  setEngineConfig((prev) => ({ attempt: prev.attempt + 1, safeMode: true }));
                }}
                className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-stone-950 transition-transform active:scale-95"
              >
                Retry (Low-Power Mode)
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-stone-950 transition-transform active:scale-95"
              >
                Reload Preview
              </button>
              <span className="text-xs text-stone-400">
                If blocked persists, tap your browser&apos;s main refresh button or reopen this tab.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Floating Damage & Kill Indicators */}
      <div className="pointer-events-none fixed inset-0 z-15 overflow-hidden">
        {floats.map((item) => (
          <div
            key={item.id}
            className="animate-float-txt font-display absolute font-extrabold tracking-tight"
            style={{
              left: `${item.x}px`,
              top: `${item.y}px`,
              color: item.color,
              fontSize: `${Math.round(15 * (item.scale ?? 1))}px`,
              textShadow: '0 2px 6px rgba(12, 10, 9, 0.92)',
            }}
          >
            {item.text}
          </div>
        ))}
      </div>

      {/* Rare / Boss Loot Toast Stack */}
      {lootToasts.length > 0 && (
        <div className="pointer-events-none fixed top-20 right-4 z-30 flex flex-col items-end gap-2">
          {lootToasts.map((t) => (
            <div
              key={t.id}
              className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2 shadow-xl ${
                t.rarity >= 5
                  ? 'border-amber-400/90 bg-stone-950/96 text-amber-200 shadow-[0_0_20px_rgba(251,191,36,0.3)]'
                  : 'border-purple-400/80 bg-stone-950/96 text-purple-200 shadow-[0_0_16px_rgba(192,132,252,0.25)]'
              }`}
            >
              <Sparkles className={`h-4 w-4 ${t.rarity >= 5 ? 'text-amber-300' : 'text-purple-300'}`} />
              <div>
                <div className="font-display text-xs font-extrabold">
                  {'★'.repeat(t.rarity)} {t.name}
                </div>
                <div className="text-[10px] text-stone-400">{t.subtitle}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Playing HUD (Non-occluding perimeter clusters, pointer-events-none wrapper) */}
      {phase !== 'title' && (
        <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
          <div className="flex items-start justify-between gap-3">
            {/* Top-Left Survivor Telemetry Card */}
            <div className="w-60 rounded-xl border border-stone-700/80 bg-stone-950/94 px-3.5 py-2.5 text-stone-100 shadow-lg sm:w-68">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span style={{ color: el.color }}>
                    <ClassEmblem servantClass={activeLoadout.servantClass} className="h-4 w-4" />
                  </span>
                  <span className="font-display text-xs font-bold tracking-tight text-amber-400 sm:text-sm">
                    Wave {hud.wave}
                  </span>
                  <span className="text-[10px] font-semibold text-sky-300">
                    · Lv.{hud.level}
                  </span>
                </div>
                <span className="font-mono-num text-[11px] font-bold text-amber-300">
                  {hud.score.toLocaleString()}
                </span>
              </div>

              <div className="mt-1.5 flex items-center justify-between text-[11px] text-stone-300">
                <span className="font-mono-num">
                  Kills <b>{hud.kills}</b> <span className="text-stone-500">·</span> Foes {hud.streetZombies}
                </span>
                <span className="font-mono-num text-[10px] text-stone-400">Best W{bestWave}</span>
              </div>

              {/* Dynamic Combo & Target Lock Readout */}
              <div className="mt-1.5 flex items-center justify-between border-t border-stone-800/80 pt-1.5 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`rounded px-1.5 py-0.5 font-display text-[10px] font-extrabold ${
                      hud.comboRank === 'SSS'
                        ? 'bg-red-600 text-white ring-1 ring-amber-300/80'
                        : hud.comboRank === 'S'
                        ? 'bg-amber-400 font-black text-stone-950'
                        : hud.comboRank === 'A'
                        ? 'bg-purple-500 text-white'
                        : hud.comboRank === 'B'
                        ? 'bg-blue-500 text-white'
                        : hud.comboRank === 'C'
                        ? 'bg-emerald-500 text-white'
                        : 'bg-stone-800 text-stone-300'
                    }`}
                  >
                    {hud.comboRank}
                  </span>
                  {hud.combo > 0 && (
                    <span className="font-mono-num font-bold text-amber-300">
                      {hud.combo}x
                    </span>
                  )}
                </div>

                {hud.lockedTargetName ? (
                  <span
                    className={`inline-flex max-w-[130px] items-center gap-1 truncate rounded px-1.5 py-0.5 text-[10px] font-bold capitalize ${
                      hud.isHardLocked
                        ? 'border border-orange-500/40 bg-orange-500/20 text-orange-300'
                        : 'bg-cyan-500/15 text-cyan-200'
                    }`}
                  >
                    <Crosshair className="h-3 w-3 shrink-0" />
                    <span className="truncate">{hud.lockedTargetName}</span>
                  </span>
                ) : (
                  <span className="font-mono-num text-[10px] text-stone-500">{hud.fps} FPS</span>
                )}
              </div>

              {/* Active Perks Readout */}
              {hud.activePerks.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-x-2 gap-y-0.5 border-t border-stone-800/80 pt-1.5 text-[10px] text-stone-300">
                  {hud.activePerks.map((p) => (
                    <span key={p.id} title={`${p.name} (Rank ${p.rank}/${p.maxRank})`} className="inline-flex items-center gap-1">
                      <span className="max-w-[64px] truncate">{p.name.split(' ')[0]}</span>
                      <span className="font-mono-num font-bold text-amber-400">T{p.rank}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Top-Center Zone Indicator + Wave-5 Street Siege Boss Health Bar */}
            <div className="flex flex-col items-center gap-2">
              <div
                className={`hidden items-center gap-2 rounded-lg border px-3.5 py-1.5 text-xs font-bold tracking-wide shadow-lg md:flex ${
                  hud.inPlaza
                    ? 'border-emerald-400/70 bg-stone-950/94 text-emerald-200'
                    : 'border-red-400/60 bg-red-950/94 text-red-100'
                }`}
              >
                {hud.inPlaza ? (
                  <>
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    <span>{hud.zoneLabel}</span>
                  </>
                ) : (
                  <>
                    <Skull className="h-4 w-4 text-red-400" />
                    <span>{hud.zoneLabel}</span>
                  </>
                )}
              </div>

              {hud.activeBoss && (
                <div
                  className="w-[clamp(220px,36vw,420px)] rounded-xl border-2 bg-stone-950/96 px-4 py-2.5 shadow-2xl"
                  style={{
                    borderColor: hud.activeBoss.color,
                    boxShadow: `0 0 24px ${hud.activeBoss.color}44`,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-display text-xs font-extrabold tracking-wide text-white sm:text-sm">
                        {hud.activeBoss.name}
                      </div>
                      <div className="text-[10px] font-medium text-stone-400">
                        {hud.activeBoss.subtitle}
                      </div>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-rose-200">
                      {hud.activeBoss.hp} / {hud.activeBoss.maxHp}
                    </span>
                  </div>
                  <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full border border-stone-700 bg-stone-900">
                    <div
                      className="h-full transition-all duration-150"
                      style={{
                        width: `${Math.max(0, Math.min(100, (hud.activeBoss.hp / Math.max(1, hud.activeBoss.maxHp)) * 100))}%`,
                        backgroundColor: hud.activeBoss.color,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Top-Right Consolidated Utility & RPG Bar */}
            <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => openMenu('character')}
                aria-label="Character & Equipment (C)"
                title="Character & Gear (C)"
                className="flex h-10 items-center gap-1.5 rounded-lg border border-stone-700 bg-stone-950/94 px-2.5 text-xs font-bold text-stone-200 shadow-md transition-colors hover:border-amber-400/60 hover:bg-stone-800 whitespace-nowrap shrink-0"
              >
                <User className="h-4 w-4 text-amber-300" />
                <span className="hidden sm:inline font-mono-num">Lv.{rpg.charLevel}</span>
              </button>
              <button
                type="button"
                onClick={() => openMenu('bag')}
                aria-label="Inventory Bag (B)"
                title="Bag & Upgrades (B)"
                className="flex h-10 items-center gap-1.5 rounded-lg border border-stone-700 bg-stone-950/94 px-2.5 text-xs font-bold text-stone-200 shadow-md transition-colors hover:border-amber-400/60 hover:bg-stone-800 whitespace-nowrap shrink-0"
              >
                <Backpack className="h-4 w-4 text-sky-300" />
                <span className="hidden lg:inline">Bag</span>
              </button>
              <button
                type="button"
                onClick={() => openMenu('settings')}
                aria-label="Camera & Save Settings"
                title="Settings & Save Data"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-stone-700 bg-stone-950/94 text-stone-200 shadow-md transition-colors hover:bg-stone-800 shrink-0"
              >
                <Settings className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                aria-label={hud.isMuted ? 'Unmute Audio (M)' : 'Mute Audio (M)'}
                title="Mute / Unmute (M)"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-stone-700 bg-stone-950/94 text-stone-200 shadow-md transition-colors hover:bg-stone-800 shrink-0"
              >
                {hud.isMuted ? <VolumeX className="h-4 w-4 text-red-400" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.resetZoom()}
                aria-label="Reset Camera Zoom"
                title="Reset Camera Zoom"
                className="hidden h-10 w-10 items-center justify-center rounded-lg border border-stone-700 bg-stone-950/94 text-stone-200 shadow-md transition-colors hover:bg-stone-800 sm:flex shrink-0"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  phase === 'paused' ? engineRef.current?.resumeGame() : engineRef.current?.pauseGame()
                }
                aria-label={phase === 'paused' ? 'Resume Game' : 'Pause Game'}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-stone-700 bg-stone-950/94 text-stone-200 shadow-md transition-colors hover:bg-stone-800 shrink-0"
              >
                {phase === 'paused' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sleek Bottom-Center Vital Bar */}
      {phase !== 'title' && phase !== 'gameover' && (
        <div className="pointer-events-none fixed bottom-3 left-1/2 z-15 hidden w-[clamp(200px,28vw,340px)] -translate-x-1/2 flex-col gap-1 rounded-xl border border-stone-700/80 bg-stone-950/94 px-3.5 py-2 shadow-xl md:flex">
          <div className="flex items-center justify-between text-[11px] font-bold text-stone-200">
            <span className="inline-flex items-center gap-1.5">
              <span style={{ color: el.color }}>
                <ElementEmblem element={activeLoadout.element} className="h-3.5 w-3.5" />
              </span>
              <span>
                {cls.name} · Lv.{rpg.charLevel}
              </span>
            </span>
            <span className="font-mono-num">
              {Math.ceil(hud.hp)} / {hud.maxHp} HP
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full border border-stone-700 bg-stone-800">
            <div className={`h-full transition-all duration-150 ${hpColor}`} style={{ width: `${hpPercent}%` }} />
          </div>
          <div className="flex items-center gap-2 pt-0.5">
            <span className="text-[9px] font-bold text-sky-400">EXP</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-800">
              <div className="h-full bg-sky-400 transition-all duration-150" style={{ width: `${expPercent}%` }} />
            </div>
            <span className="font-mono-num text-[9px] text-stone-400">
              {hud.exp}/{hud.expToNext}
            </span>
          </div>
        </div>
      )}

      {/* Compact Top-Left Mobile HP Bar (on narrow screens < md) */}
      {phase !== 'title' && phase !== 'gameover' && !menu && (
        <div className="pointer-events-none fixed top-16 left-3 z-15 flex w-60 flex-col gap-1 rounded-lg border border-stone-700/80 bg-stone-950/94 px-3 py-1.5 shadow-md md:hidden">
          <div className="flex justify-between text-[10px] font-bold text-stone-200">
            <span>HP</span>
            <span className="font-mono-num">
              {Math.ceil(hud.hp)}/{hud.maxHp}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-stone-800">
            <div className={`h-full transition-all duration-150 ${hpColor}`} style={{ width: `${hpPercent}%` }} />
          </div>
        </div>
      )}

      {menu && (() => { engineRef.current?.setCharacterFocus(true); return null; })()}
      {!menu && (() => { engineRef.current?.setCharacterFocus(false); return null; })()}
      {menu && (
        <CharacterMenu
          tab={menu}
          onTab={setMenu}
          onClose={closeMenu}
          rpg={rpg}
          onRpg={setRpg}
          loadout={activeLoadout}
          stats={stats}
          energy={hud.energy}
          accessibility={accessibility}
          onAccessibilityChange={setAccessibility}
          bestScore={bestScore}
          bestWave={bestWave}
          onResetSave={handleResetSave}
          onDragRotate={(dx) => engineRef.current?.rotateCharacterMenu(dx)}
        />
      )}

      {/* Unified Action Arc & Movement Joystick (visible during active play) */}
      {phase === 'playing' && !menu && (
        <TouchControls
          servantClass={activeLoadout.servantClass}
          element={activeLoadout.element}
          onJoystickMove={(nx, ny) => engineRef.current?.setJoystick(nx, ny)}
          onAttackHeldChange={(held) => engineRef.current?.setAttackHeld(held)}
          onDash={() => engineRef.current?.triggerDash()}
          onSkill={() => engineRef.current?.triggerSkill()}
          onBurst={() => engineRef.current?.triggerBurst()}
          onToggleLock={() => engineRef.current?.toggleLockOn()}
          dashCooldownRatio={hud.dashCooldownRatio}
          dashCooldownSec={hud.dashCooldownSec}
          skillCooldownRatio={hud.skillCooldownRatio}
          skillCooldownSec={hud.skillCooldownSec}
          energy={hud.energy}
          attackChainStep={hud.attackChainStep}
          attackChainTotal={hud.attackChainTotal}
          lockedTargetId={hud.lockedTargetId}
          isHardLocked={hud.isHardLocked}
        />
      )}

      {/* Title Screen: 100% Unobstructed 3D Servant & Kidapawan Plaza Showcase + Collapsible Bottom Dock */}
      {phase === 'title' && !fatalError && (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-3 sm:p-5">
          {/* Top Perimeter Bar: Title Brand + Camera View Switcher */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="pointer-events-auto rounded-xl border border-stone-700/80 bg-stone-950/92 px-4 py-2.5 shadow-xl">
              <h1 className="font-display text-balance text-lg font-extrabold tracking-wide text-stone-50 sm:text-2xl">
                Kidapawan Plaza Survival
              </h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-stone-300">
                <span className="font-mono-num text-amber-300">Career Lv.{rpg.charLevel}</span>
                <span aria-hidden="true" className="text-stone-600">·</span>
                <span className="font-mono-num">Best Wave {bestWave}</span>
                <span aria-hidden="true" className="text-stone-600">·</span>
                <span className="font-mono-num">High Score {bestScore.toLocaleString()}</span>
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-2">
              <div className="flex items-center gap-1 rounded-xl border border-stone-700/80 bg-stone-950/92 p-1 shadow-xl">
                <button
                  type="button"
                  onClick={() => setTitleViewMode('hero')}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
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
                  onClick={() => setTitleViewMode('map')}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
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
                onClick={() => engineRef.current?.toggleMute()}
                aria-label={hud.isMuted ? 'Unmute Audio' : 'Mute Audio'}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-700/80 bg-stone-950/92 text-stone-200 shadow-xl transition-colors hover:bg-stone-800 shrink-0"
              >
                {hud.isMuted ? <VolumeX className="h-4 w-4 text-red-400" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Collapsible Bottom Control Dock */}
          <div className="mx-auto flex w-full max-w-[980px] flex-col items-center">
            <div className="pointer-events-auto mb-1.5 flex items-center gap-2">
              <span className="hidden rounded-lg border border-stone-700/70 bg-stone-950/88 px-2.5 py-1 text-[11px] text-stone-300 sm:inline-block">
                {titleViewMode === 'hero'
                  ? 'Drag character horizontally to inspect 360° · Click any Class or Element to preview live'
                  : 'Drag across viewport to pan around Kidapawan City Plaza & landmarks · Scroll to zoom'}
              </span>
              <button
                type="button"
                onClick={() => setDockCollapsed((prev) => !prev)}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-stone-700/80 bg-stone-950/92 px-3 py-1 text-xs font-semibold text-stone-200 shadow-lg transition-colors hover:border-amber-400/60 hover:text-white whitespace-nowrap shrink-0"
              >
                {dockCollapsed ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5 text-amber-400" />
                    <span>Show Loadout [H]</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5 text-stone-400" />
                    <span>Hide Dock [H]</span>
                  </>
                )}
              </button>
            </div>

            {!dockCollapsed && (
              <div className="pointer-events-auto w-full rounded-2xl border border-stone-700/90 bg-stone-950/94 p-3 shadow-2xl sm:p-4">
                {/* 7 Servant Class Selector Strip */}
                <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7 sm:gap-2">
                  {CLASS_ORDER.map((id) => {
                    const c = CLASSES[id];
                    const sel = servantClass === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handleSelectClass(id)}
                        aria-pressed={sel}
                        style={
                          sel
                            ? {
                                borderColor: accent,
                                backgroundColor: `${accent}24`,
                              }
                            : undefined
                        }
                        className={`flex min-h-[54px] flex-col justify-between rounded-xl border px-2.5 py-2 text-left transition-transform active:scale-95 ${
                          sel
                            ? 'text-stone-50 shadow-md'
                            : 'border-stone-800 bg-stone-900/90 text-stone-300 hover:border-stone-600 hover:text-stone-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-display text-xs font-bold tracking-wide sm:text-sm whitespace-nowrap">
                            {c.name}
                          </span>
                          <span style={{ color: sel ? accent : '#a8a29e' }}>
                            <ClassEmblem servantClass={id} className="h-3.5 w-3.5 shrink-0" />
                          </span>
                        </div>
                        <div className="mt-1 truncate text-[10px] text-stone-400">
                          {c.weaponName}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Element Row + Selected Class Spec + Primary Start Button */}
                <div className="mt-2.5 flex flex-col gap-2.5 border-t border-stone-800/90 pt-2.5 lg:flex-row lg:items-center lg:justify-between">
                  {/* 7 Elements */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ELEMENT_ORDER.map((id) => {
                      const e = ELEMENTS[id];
                      const sel = element === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => handleSelectElement(id)}
                          aria-pressed={sel}
                          style={{
                            borderColor: sel ? e.color : undefined,
                            backgroundColor: sel ? `${e.color}28` : undefined,
                          }}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-stone-800 bg-stone-900/90 px-2.5 py-1.5 text-xs font-semibold text-stone-200 transition-transform hover:border-stone-600 active:scale-95 whitespace-nowrap shrink-0"
                        >
                          <span style={{ color: e.color }}>
                            <ElementEmblem element={id} className="h-3.5 w-3.5" />
                          </span>
                          <span>{e.name}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected Spec Readout & Start Action */}
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between lg:justify-end lg:gap-4">
                    <div className="min-w-0 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5 font-semibold text-stone-100">
                        <span className="font-display text-sm font-bold" style={{ color: accent }}>
                          {cls.name} · {el.name}
                        </span>
                        <span aria-hidden="true" className="text-stone-600">·</span>
                        <span className="text-stone-300">{cls.role}</span>
                      </div>
                      <div className="mt-0.5 font-mono-num text-[11px] text-stone-400">
                        HP {pct(preview.hp)} · DMG {pct(preview.damage)} · SPD {pct(preview.speed)} · RNG {pct(preview.range)}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={startWithLoadout}
                      style={{ backgroundColor: accent }}
                      className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-6 py-2.5 font-display text-sm font-extrabold text-stone-950 shadow-lg transition-transform hover:brightness-105 active:scale-95 whitespace-nowrap shrink-0"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>Start Survival</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Level-Up Perk Selection Modal */}
      {phase === 'levelup' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-stone-950/88 p-4 sm:p-6">
          <div className="w-full max-w-2xl rounded-2xl border border-amber-500/50 bg-stone-950/96 p-6 text-center shadow-2xl">
            <div className="text-xs font-semibold tracking-wider text-amber-300">
              Survivor Ascension · 30% HP Restored
            </div>

            <h2 className="mt-1 font-display text-2xl font-extrabold tracking-wide text-stone-50 sm:text-3xl">
              Level {hud.level} Reached
            </h2>
            <p className="mt-1 text-xs text-stone-400">
              Select 1 combat perk to empower your Servant
            </p>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {(engineRef.current?.getPendingPerks() ?? []).map((perk, idx) => {
                const existing = hud.activePerks.find((p) => p.id === perk.id);
                const currentRank = existing ? existing.rank : 0;
                const nextRank = currentRank + 1;
                const categoryColor =
                  perk.category === 'offense'
                    ? 'text-amber-400'
                    : perk.category === 'utility'
                    ? 'text-sky-400'
                    : perk.category === 'defense'
                    ? 'text-emerald-400'
                    : 'text-purple-400';

                return (
                  <button
                    key={perk.id}
                    type="button"
                    onClick={() => engineRef.current?.selectPerk(perk.id)}
                    className="group relative flex flex-col justify-between rounded-xl border border-stone-700 bg-stone-900/92 p-4 text-left transition-all hover:border-amber-400 hover:shadow-lg active:scale-95"
                  >
                    <div>
                      <div className="flex items-center justify-between text-[11px] font-semibold capitalize">
                        <span className={categoryColor}>{perk.category}</span>
                        <span className="font-mono-num text-stone-400">
                          {currentRank === 0 ? 'New' : `R${currentRank} → R${nextRank}/${perk.maxRank}`}
                        </span>
                      </div>

                      <div className="mt-2 font-display text-base font-bold text-stone-100 group-hover:text-amber-300">
                        {perk.name}
                      </div>

                      <p className="mt-1.5 text-xs leading-relaxed text-stone-300">{perk.description}</p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-stone-800 pt-2 text-[11px] text-stone-400">
                      <span className="font-mono-num font-semibold text-stone-500">Key [{idx + 1}]</span>
                      <span className="font-semibold text-amber-400 group-hover:underline">Select</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {phase === 'paused' && !menu && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-stone-950/76 p-6">
          <div className="w-full max-w-sm rounded-2xl border border-stone-700 bg-stone-950/96 p-7 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-stone-50">Paused</h2>
            <p className="mt-2 font-mono-num text-xs text-stone-400">
              Wave {hud.wave} · {hud.kills} Kills · {hud.score.toLocaleString()} Score
            </p>
            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.resumeGame()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-3 font-display text-sm font-bold text-stone-950 transition-transform active:scale-95"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={() => openMenu('settings')}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-stone-700 bg-stone-900 px-5 py-3 font-display text-sm font-semibold text-stone-200 transition-colors hover:bg-stone-800"
              >
                <Settings className="h-4 w-4" />
                <span>Settings & Save Data</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.restartGame()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-stone-700 bg-stone-900 px-5 py-3 font-display text-sm font-semibold text-stone-200 transition-colors hover:bg-stone-800"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Restart Run</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {phase === 'gameover' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-stone-950/82 p-6">
          <div className="w-full max-w-sm rounded-2xl border border-red-500/40 bg-stone-950/96 p-7 text-center shadow-2xl">
            <h2 className="font-display text-balance text-2xl font-extrabold text-red-400 sm:text-3xl">
              Overrun on the Streets
            </h2>
            <p className="mt-2 text-sm text-stone-300">Retreat to Kidapawan Plaza when your health runs low.</p>

            <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-stone-800 bg-stone-900/90 p-3">
              <div>
                <div className="text-[11px] text-stone-400">Kills</div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-stone-50">{hud.kills}</div>
              </div>
              <div>
                <div className="text-[11px] text-stone-400">Wave</div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-amber-400">{hud.wave}</div>
              </div>
              <div>
                <div className="text-[11px] text-stone-400">Score</div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-amber-300">{hud.score}</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => engineRef.current?.restartGame()}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-3.5 font-display text-base font-bold text-stone-950 shadow-lg transition-transform hover:bg-amber-400 active:scale-95"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Respawn in Plaza</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GameViewport />
    </ErrorBoundary>
  );
}
