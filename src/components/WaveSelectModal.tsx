import React, { useState } from 'react';
import { CloseRuneIcon, CombatSwordsIcon } from './FantasyIcons';
import { ELEMENT_ORDER, ELEMENTS, ElementType } from '../game/loadout';
import { getWaveDifficultyProfile } from '../game/waves';

interface WaveSelectModalProps {
  highestWave: number;
  currentWave: number;
  onSelectWave: (wave: number) => void;
  onClose: () => void;
}

export const WaveSelectModal: React.FC<WaveSelectModalProps> = ({
  highestWave,
  currentWave,
  onSelectWave,
  onClose,
}) => {
  const maxWave = Math.max(1, highestWave);
  const waves = Array.from({ length: maxWave }, (_, i) => i + 1);

  const [filterElement, setFilterElement] = useState<ElementType | 'all'>('all');
  const [filterBossOnly, setFilterBossOnly] = useState(false);

  const filteredWaves = waves.filter((w) => {
    const profile = getWaveDifficultyProfile(w);
    const dropEl = ELEMENT_ORDER[(w - 1) % ELEMENT_ORDER.length];
    if (filterBossOnly && !profile.isBossWave) return false;
    if (filterElement !== 'all' && dropEl !== filterElement) return false;
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md animate-fadeIn">
      <div className="relative flex max-h-[90vh] w-full max-w-4xl flex-col rounded-2xl border border-amber-500/40 bg-stone-950/95 text-stone-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-stone-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400">
              <CombatSwordsIcon className="h-6 w-6" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold tracking-wide text-amber-400">
                Completed Waves &amp; Wave Replay
              </h2>
              <p className="text-xs text-stone-400">
                Select any unlocked wave (1–{maxWave}) to replay. Boss waves drop rare elemental gems &amp; bonus shards.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-800 bg-stone-900 text-stone-400 hover:border-amber-500/50 hover:text-amber-400 transition-colors"
            title="Close"
          >
            <CloseRuneIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Filter Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800/80 bg-stone-900/50 px-6 py-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-stone-400 font-medium">Filter Element:</span>
            <button
              type="button"
              onClick={() => setFilterElement('all')}
              className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                filterElement === 'all'
                  ? 'bg-amber-500 text-stone-950 shadow-sm'
                  : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
              }`}
            >
              All
            </button>
            {ELEMENT_ORDER.map((elKey) => {
              const elInfo = ELEMENTS[elKey];
              const active = filterElement === elKey;
              return (
                <button
                  key={elKey}
                  type="button"
                  onClick={() => setFilterElement(elKey)}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                    active
                      ? 'border border-amber-400 bg-stone-900 text-amber-300 shadow-sm'
                      : 'border border-stone-800 bg-stone-900/70 text-stone-400 hover:bg-stone-800 hover:text-stone-200'
                  }`}
                  style={{ color: active ? elInfo.color : undefined }}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: elInfo.color }} />
                  {elInfo.name}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-stone-300 select-none">
              <input
                type="checkbox"
                checked={filterBossOnly}
                onChange={(e) => setFilterBossOnly(e.target.checked)}
                className="rounded border-stone-700 bg-stone-900 text-amber-500 focus:ring-amber-500"
              />
              <span>Boss Waves Only (👑)</span>
            </label>
          </div>
        </div>

        {/* Wave Grid / List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {filteredWaves.length === 0 ? (
            <div className="py-12 text-center text-stone-500 text-sm">
              No completed waves match the selected filter criteria.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredWaves.map((w) => {
                const profile = getWaveDifficultyProfile(w);
                const dropEl = ELEMENT_ORDER[(w - 1) % ELEMENT_ORDER.length];
                const dropElInfo = ELEMENTS[dropEl];
                const isActive = w === currentWave;

                return (
                  <div
                    key={w}
                    onClick={() => onSelectWave(w)}
                    className={`group relative flex cursor-pointer items-center justify-between rounded-xl border p-4 transition-all duration-150 ${
                      isActive
                        ? 'border-amber-500 bg-amber-500/10 shadow-md shadow-amber-500/10'
                        : 'border-stone-800/90 bg-stone-900/60 hover:border-amber-500/50 hover:bg-stone-900'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      {/* Wave Number Badge */}
                      <div
                        className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border font-mono-num font-bold ${
                          profile.isBossWave
                            ? 'border-amber-400/60 bg-amber-500/20 text-amber-300 shadow-inner'
                            : 'border-stone-700 bg-stone-800 text-stone-200'
                        }`}
                      >
                        <span className="text-[10px] uppercase tracking-wider text-stone-400 font-sans">
                          {profile.isBossWave ? 'Boss' : 'W'}
                        </span>
                        <span className="text-base leading-none">{w}</span>
                      </div>

                      {/* Wave Info */}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-display font-bold text-stone-100 truncate group-hover:text-amber-300 transition-colors">
                            Wave {w}
                          </span>
                          {profile.isBossWave && (
                            <span
                              className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 border border-amber-500/30"
                              title="Big Boss Encounter Wave"
                            >
                              👑 Warden
                            </span>
                          )}
                          {isActive && (
                            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300 border border-emerald-500/30">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-stone-400 truncate mt-0.5">{profile.tierLabel}</p>

                        {/* Elemental Gem Drop Badge */}
                        <div className="mt-1.5 flex items-center gap-2 text-[11px]">
                          <span
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold border shadow-sm"
                            style={{
                              borderColor: `${dropElInfo.color}50`,
                              backgroundColor: `${dropElInfo.color}15`,
                              color: dropElInfo.color,
                            }}
                          >
                            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: dropElInfo.color }} />
                            💎 {dropElInfo.name} Gem Drop
                          </span>
                          <span className="text-stone-500 font-mono-num">
                            HP {Math.round(profile.hpMult * 100)}% · DMG {Math.round(profile.damageMult * 100)}%
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Action Hint */}
                    <div className="shrink-0 pl-3">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectWave(w);
                        }}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                          isActive
                            ? 'bg-amber-500 text-stone-950 shadow-sm'
                            : 'bg-stone-800 text-stone-200 group-hover:bg-amber-500 group-hover:text-stone-950'
                        }`}
                      >
                        {isActive ? 'Replaying' : 'Replay'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-stone-800 bg-stone-900/40 px-6 py-3.5 text-xs text-stone-400">
          <span>Highest Completed Wave: <strong className="text-amber-400 font-mono-num">{maxWave}</strong></span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-stone-800 px-4 py-2 font-semibold text-stone-200 hover:bg-stone-700 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
