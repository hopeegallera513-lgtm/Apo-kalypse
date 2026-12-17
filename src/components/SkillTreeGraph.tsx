import React, { useMemo, useState } from 'react';
import {
  CheckSealIcon,
  CombatSwordsIcon,
  CrownMonarchIcon,
  FlameEssenceIcon,
  LightningSurgeIcon,
  LockOnReticleIcon,
  PadlockLockedIcon,
  ShieldCrestIcon,
  SkillEyeIcon,
  SkillOrbitIcon,
  SkillPulseIcon,
  SkillRotateIcon,
  SkillTargetIcon,
  SparkleStarIcon,
} from './FantasyIcons';
import {
  RpgState,
  SKILL_NODE_DUST_COST,
  SKILL_TREE_NODES,
  SkillNodeDef,
  canUnlockSkill,
  getAvailableSkillPoints,
  hasSkillBranchPrereq,
  unlockSkillNode,
} from '../game/rpg';

interface SkillTreeGraphProps {
  rpg: RpgState;
  onRpg: (next: RpgState) => void;
}

type BranchName = 'Melee' | 'Ranged' | 'Mage';

interface BranchTheme {
  name: BranchName;
  color: string;
  glow: string;
  softBg: string;
  textClass: string;
  labelX: number;
  labelY: number;
}

interface NodeLayout {
  id: string;
  x: number;
  y: number;
  size: 'sm' | 'md' | 'lg';
  icon: React.ComponentType<{ className?: string }>;
}

const BRANCH_THEMES: Record<BranchName, BranchTheme> = {
  Ranged: {
    name: 'Ranged',
    color: '#047857',
    glow: 'rgba(4, 120, 87, 0.35)',
    softBg: 'rgba(16, 185, 129, 0.14)',
    textClass: 'text-emerald-700',
    labelX: 342,
    labelY: 492,
  },
  Melee: {
    name: 'Melee',
    color: '#b45309',
    glow: 'rgba(180, 83, 9, 0.35)',
    softBg: 'rgba(217, 119, 6, 0.14)',
    textClass: 'text-amber-700',
    labelX: 500,
    labelY: 318,
  },
  Mage: {
    name: 'Mage',
    color: '#be123c',
    glow: 'rgba(190, 18, 60, 0.35)',
    softBg: 'rgba(225, 29, 72, 0.14)',
    textClass: 'text-rose-700',
    labelX: 658,
    labelY: 492,
  },
};

const NODE_LAYOUTS: Record<string, NodeLayout> = {
  // Left Branch — Ranged (Emerald Green)
  r1: { id: 'r1', x: 412, y: 446, size: 'md', icon: LockOnReticleIcon },
  r2: { id: 'r2', x: 282, y: 362, size: 'md', icon: LightningSurgeIcon },
  r3: { id: 'r3', x: 204, y: 248, size: 'sm', icon: SkillEyeIcon },
  r4: { id: 'r4', x: 112, y: 132, size: 'lg', icon: SkillTargetIcon },

  // Center Branch — Melee (Gold)
  m1: { id: 'm1', x: 500, y: 444, size: 'md', icon: CombatSwordsIcon },
  m2: { id: 'm2', x: 426, y: 312, size: 'md', icon: ShieldCrestIcon },
  m3: { id: 'm3', x: 500, y: 204, size: 'sm', icon: SkillRotateIcon },
  m4: { id: 'm4', x: 500, y: 88, size: 'lg', icon: CrownMonarchIcon },

  // Right Branch — Mage (Crimson Red)
  g1: { id: 'g1', x: 588, y: 446, size: 'md', icon: FlameEssenceIcon },
  g2: { id: 'g2', x: 718, y: 362, size: 'md', icon: SkillPulseIcon },
  g3: { id: 'g3', x: 796, y: 248, size: 'sm', icon: SparkleStarIcon },
  g4: { id: 'g4', x: 888, y: 132, size: 'lg', icon: SkillOrbitIcon },
};

interface ConduitDef {
  id: string;
  branch: BranchName;
  d: string;
  targetNodeId: string;
  secondary?: boolean;
}

const CONDUITS: ConduitDef[] = [
  // Ranged (Left Emerald Fan)
  { id: 'c_r0', branch: 'Ranged', d: 'M 484 552 C 484 495, 456 468, 412 446', targetNodeId: 'r1' },
  { id: 'c_r1', branch: 'Ranged', d: 'M 412 446 C 362 422, 326 392, 282 362', targetNodeId: 'r2' },
  { id: 'c_r1_alt', branch: 'Ranged', d: 'M 412 446 C 384 395, 344 374, 282 362', targetNodeId: 'r2', secondary: true },
  { id: 'c_r2', branch: 'Ranged', d: 'M 282 362 C 246 322, 228 286, 204 248', targetNodeId: 'r3' },
  { id: 'c_r2_alt', branch: 'Ranged', d: 'M 282 362 C 228 334, 212 296, 204 248', targetNodeId: 'r3', secondary: true },
  { id: 'c_r3', branch: 'Ranged', d: 'M 204 248 C 172 202, 144 168, 112 132', targetNodeId: 'r4' },

  // Melee (Center Gold Symmetrical Ring)
  { id: 'c_m0', branch: 'Melee', d: 'M 500 552 L 500 444', targetNodeId: 'm1' },
  { id: 'c_m1', branch: 'Melee', d: 'M 500 444 C 500 398, 426 386, 426 312', targetNodeId: 'm2' },
  { id: 'c_m1_sym', branch: 'Melee', d: 'M 500 444 C 500 398, 574 386, 574 312 C 574 252, 534 232, 500 204', targetNodeId: 'm3', secondary: true },
  { id: 'c_m2', branch: 'Melee', d: 'M 426 312 C 426 252, 466 232, 500 204', targetNodeId: 'm3' },
  { id: 'c_m3', branch: 'Melee', d: 'M 500 204 C 500 162, 500 130, 500 88', targetNodeId: 'm4' },

  // Mage (Right Crimson Fan)
  { id: 'c_g0', branch: 'Mage', d: 'M 516 552 C 516 495, 544 468, 588 446', targetNodeId: 'g1' },
  { id: 'c_g1', branch: 'Mage', d: 'M 588 446 C 638 422, 674 392, 718 362', targetNodeId: 'g2' },
  { id: 'c_g1_alt', branch: 'Mage', d: 'M 588 446 C 616 395, 656 374, 718 362', targetNodeId: 'g2', secondary: true },
  { id: 'c_g2', branch: 'Mage', d: 'M 718 362 C 754 322, 772 286, 796 248', targetNodeId: 'g3' },
  { id: 'c_g2_alt', branch: 'Mage', d: 'M 718 362 C 772 334, 788 296, 796 248', targetNodeId: 'g3', secondary: true },
  { id: 'c_g3', branch: 'Mage', d: 'M 796 248 C 828 202, 856 168, 888 132', targetNodeId: 'g4' },
];

export const SkillTreeGraph: React.FC<SkillTreeGraphProps> = ({ rpg, onRpg }) => {
  const [selectedId, setSelectedId] = useState<string>('m1');

  const availablePoints = getAvailableSkillPoints(rpg);
  const aetherDust = rpg.materials.aetherDust;
  const unlockedSet = useMemo(() => new Set(rpg.unlockedSkills ?? []), [rpg.unlockedSkills]);

  const branchCounts = useMemo(() => {
    const counts: Record<BranchName, number> = { Melee: 0, Ranged: 0, Mage: 0 };
    for (const node of SKILL_TREE_NODES) {
      if (unlockedSet.has(node.id)) counts[node.branch] += 1;
    }
    return counts;
  }, [unlockedSet]);

  const selectedNode: SkillNodeDef =
    SKILL_TREE_NODES.find((n) => n.id === selectedId) ?? SKILL_TREE_NODES[0];
  const selectedUnlocked = unlockedSet.has(selectedNode.id);
  const selectedPrereqMet = hasSkillBranchPrereq(rpg, selectedNode.id);
  const selectedUnlockable = canUnlockSkill(rpg, selectedNode.id);
  const selectedTheme = BRANCH_THEMES[selectedNode.branch];

  const handleUnlock = (nodeId: string) => {
    const next = unlockSkillNode(rpg, nodeId);
    if (next) onRpg(next);
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="pointer-events-auto relative z-40 mt-[clamp(34px,7.5dvh,48px)] flex h-[82dvh] flex-1 flex-col justify-between overflow-hidden rounded-2xl border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/50 via-[#e9dfcc]/50 to-[#dfd3bc]/50 px-4 py-3 text-[#3a3126] shadow-2xl backdrop-blur-md"
    >
      {/* Top Header Strip */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[#cbbba0] pb-2">
        <div>
          <h2 className="font-display text-[clamp(16px,2vw,22px)] font-bold tracking-wide text-[#352c21]">
            Skill Trees
          </h2>
          <p className="text-[11.5px] text-[#6b5c48]">
            Select a node to inspect bonuses. Double-click or confirm below to unlock.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center gap-3 text-[11px] font-semibold text-[#5c4f3d]">
            <span className="text-emerald-700">Ranged {branchCounts.Ranged}/4</span>
            <span className="text-[#b4a68d]">·</span>
            <span className="text-amber-700">Melee {branchCounts.Melee}/4</span>
            <span className="text-[#b4a68d]">·</span>
            <span className="text-rose-700">Mage {branchCounts.Mage}/4</span>
          </div>
          <div className="font-mono-num rounded-full border border-[#bfa77c] bg-[#faf6ee] px-3 py-1 text-xs font-bold text-violet-700 shadow-sm">
            {aetherDust.toLocaleString()} Dust
          </div>
          <div className="font-mono-num rounded-full border border-[#bfa77c] bg-[#faf6ee] px-3.5 py-1 text-xs font-bold text-[#0369a1] shadow-sm">
            {availablePoints} SP Available
          </div>
        </div>
      </div>

      {/* Organic Branching Tree Canvas */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center py-1">
        <div
          className="relative"
          style={{
            width: 'min(100%, calc(58dvh * 1000 / 560))',
            aspectRatio: '1000 / 560',
          }}
        >
          {/* Curved SVG Conduit Network */}
          <svg
            viewBox="0 0 1000 560"
            className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
            preserveAspectRatio="xMidYMid meet"
          >
            <defs>
              <filter id="skill-branch-glow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="4.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Muted Base Tracks */}
            {CONDUITS.map((c) => (
              <path
                key={`base-${c.id}`}
                d={c.d}
                fill="none"
                stroke={c.secondary ? 'rgba(115, 100, 79, 0.22)' : 'rgba(115, 100, 79, 0.36)'}
                strokeWidth={c.secondary ? 1.8 : 2.8}
                strokeLinecap="round"
              />
            ))}

            {/* Highlighted / Unlocked Glowing Conduits */}
            {CONDUITS.map((c) => {
              const theme = BRANCH_THEMES[c.branch];
              const isUnlocked = unlockedSet.has(c.targetNodeId);
              const isUnlockable = canUnlockSkill(rpg, c.targetNodeId);
              if (!isUnlocked && !isUnlockable) return null;

              return (
                <path
                  key={`glow-${c.id}`}
                  d={c.d}
                  fill="none"
                  stroke={theme.color}
                  strokeWidth={isUnlocked ? (c.secondary ? 2.4 : 4.6) : c.secondary ? 1.5 : 2.6}
                  strokeOpacity={isUnlocked ? (c.secondary ? 0.65 : 0.96) : 0.42}
                  strokeDasharray={isUnlocked ? undefined : '6 6'}
                  strokeLinecap="round"
                  filter={isUnlocked && !c.secondary ? 'url(#skill-branch-glow)' : undefined}
                />
              );
            })}

            {/* Branch Root Labels & Point Counters */}
            {(['Ranged', 'Melee', 'Mage'] as BranchName[]).map((bName) => {
              const t = BRANCH_THEMES[bName];
              return (
                <g key={`label-${bName}`} transform={`translate(${t.labelX}, ${t.labelY})`}>
                  <text
                    textAnchor="middle"
                    fill={t.color}
                    fontSize="13"
                    fontWeight="700"
                    letterSpacing="2.2"
                    style={{ fontFamily: 'inherit', opacity: 0.9 }}
                  >
                    {bName.toUpperCase()}
                  </text>
                  <text
                    y="22"
                    textAnchor="middle"
                    fill={t.color}
                    fontSize="20"
                    fontWeight="800"
                    style={{ fontFamily: 'ui-monospace, monospace' }}
                  >
                    {branchCounts[bName]}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Interactive Circular Skill Nodes */}
          {SKILL_TREE_NODES.map((node) => {
            const layout = NODE_LAYOUTS[node.id];
            if (!layout) return null;
            const theme = BRANCH_THEMES[node.branch];
            const Icon = layout.icon;
            const unlocked = unlockedSet.has(node.id);
            const unlockable = canUnlockSkill(rpg, node.id);
            const isSelected = selectedId === node.id;

            const sizeClass =
              layout.size === 'lg'
                ? 'h-[clamp(44px,8.2dvh,64px)] w-[clamp(44px,8.2dvh,64px)]'
                : layout.size === 'md'
                ? 'h-[clamp(36px,6.8dvh,50px)] w-[clamp(36px,6.8dvh,50px)]'
                : 'h-[clamp(30px,5.6dvh,42px)] w-[clamp(30px,5.6dvh,42px)]';

            const iconSizeClass =
              layout.size === 'lg'
                ? 'h-[clamp(18px,3.2dvh,26px)] w-[clamp(18px,3.2dvh,26px)]'
                : layout.size === 'md'
                ? 'h-[clamp(15px,2.7dvh,21px)] w-[clamp(15px,2.7dvh,21px)]'
                : 'h-[clamp(13px,2.3dvh,18px)] w-[clamp(13px,2.3dvh,18px)]';

            return (
              <div
                key={node.id}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{
                  left: `${(layout.x / 1000) * 100}%`,
                  top: `${(layout.y / 560) * 100}%`,
                }}
              >
                <button
                  type="button"
                  aria-label={`T${node.tier} ${node.label} (${node.bonusText})`}
                  onClick={() => setSelectedId(node.id)}
                  onDoubleClick={() => {
                    if (unlockable) handleUnlock(node.id);
                  }}
                  className={`group relative flex items-center justify-center rounded-full border-2 transition-all duration-150 ${sizeClass} ${
                    isSelected ? 'scale-110' : 'hover:scale-105'
                  }`}
                  style={{
                    backgroundColor: unlocked
                      ? '#faf6ee'
                      : unlockable
                      ? '#f7f2e7'
                      : '#e5dac4',
                    borderColor: unlocked
                      ? theme.color
                      : unlockable
                      ? theme.color
                      : isSelected
                      ? '#0891b2'
                      : '#bfa984',
                    color: unlocked
                      ? theme.color
                      : unlockable
                      ? '#352c21'
                      : '#75654f',
                    boxShadow: unlocked
                      ? `0 0 18px ${theme.glow}, inset 0 0 10px ${theme.softBg}`
                      : isSelected
                      ? '0 0 14px rgba(8, 145, 178, 0.3)'
                      : unlockable
                      ? `0 0 10px ${theme.softBg}`
                      : '0 2px 8px rgba(58,49,38,0.14)',
                  }}
                >
                  {node.keystone && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none -inset-1.5 absolute rounded-full border"
                      style={{
                        borderColor: unlocked
                          ? `${theme.color}88`
                          : 'rgba(140, 123, 100, 0.38)',
                      }}
                    />
                  )}
                  <Icon className={iconSizeClass} />

                  {/* Bottom-Left Lock / Keystone Crest Badge */}
                  {node.keystone && (
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-1 -left-1 flex h-5 w-5 items-center justify-center rounded-full border bg-[#faf6ee] shadow"
                      style={{
                        borderColor: unlocked ? theme.color : '#bfa984',
                        color: unlocked ? theme.color : '#75654f',
                      }}
                    >
                      {unlocked ? (
                        <CheckSealIcon className="h-2.5 w-2.5" />
                      ) : (
                        <PadlockLockedIcon className="h-2.5 w-2.5" />
                      )}
                    </span>
                  )}
                </button>

                {/* Node Rank Pill Counter Underneath (0/1 or 1/1) */}
                <div className="pointer-events-none mt-1 flex justify-center">
                  <span
                    className="font-mono-num rounded-full border px-1.5 py-[1px] text-[9px] leading-none font-bold"
                    style={{
                      backgroundColor: '#f5efe2',
                      borderColor: unlocked
                        ? `${theme.color}88`
                        : unlockable
                        ? `${theme.color}66`
                        : '#cbbba0',
                      color: unlocked ? theme.color : '#5c4f3d',
                    }}
                  >
                    {unlocked ? '1/1' : '0/1'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Selected Node Inspector & Unlock Action Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-[#cbbba0] pt-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className={`font-bold uppercase tracking-wider ${selectedTheme.textClass}`}>
              {selectedNode.branch} · Tier {selectedNode.tier}
            </span>
            <span className="text-[#b4a68d]">·</span>
            <span className="font-display text-sm font-bold text-[#352c21]">
              {selectedNode.label}
            </span>
            <span className="text-[#b4a68d]">·</span>
            <span className="font-semibold text-emerald-700">{selectedNode.bonusText}</span>
          </div>
          <p className="mt-0.5 text-[11px] text-[#6b5c48]">
            {selectedUnlocked ? (
              'Node unlocked — passive bonus is active.'
            ) : selectedUnlockable ? (
              `Ready to unlock for 1 Skill Point + ${SKILL_NODE_DUST_COST} Aether Dust.`
            ) : !selectedPrereqMet ? (
              `Requires Tier ${selectedNode.tier - 1} in the ${selectedNode.branch} branch first.`
            ) : availablePoints <= 0 && aetherDust < SKILL_NODE_DUST_COST ? (
              <span className="font-semibold text-red-700">
                Requires 1 Skill Point and {SKILL_NODE_DUST_COST} Aether Dust ({SKILL_NODE_DUST_COST - aetherDust} Dust short).
              </span>
            ) : availablePoints <= 0 ? (
              'Earn more Skill Points by leveling up or raising Mastery Rank.'
            ) : (
              <span className="font-semibold text-red-700">
                Requires {SKILL_NODE_DUST_COST} Aether Dust ({SKILL_NODE_DUST_COST - aetherDust} Dust short).
              </span>
            )}
          </p>
        </div>

        <button
          type="button"
          disabled={!selectedUnlockable}
          onClick={() => handleUnlock(selectedNode.id)}
          className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full px-5 py-1.5 text-xs font-bold transition ${
            selectedUnlocked
              ? 'border border-emerald-600/45 bg-emerald-50 text-emerald-700'
              : selectedUnlockable
              ? 'border border-[#0e7490] bg-[#0891b2] text-white shadow-sm hover:bg-[#0e7490] active:scale-95'
              : 'border border-[#c2b59b] bg-[#d5cab4] text-[#847660]'
          }`}
        >
          {selectedUnlocked ? (
            <>
              <CheckSealIcon className="h-3.5 w-3.5" />
              <span>Unlocked</span>
            </>
          ) : selectedUnlockable ? (
            <span>Unlock Node (1 SP · {SKILL_NODE_DUST_COST} Dust)</span>
          ) : (
            <>
              <PadlockLockedIcon className="h-3.5 w-3.5" />
              <span>Locked</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
