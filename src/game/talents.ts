import { CLASSES, ELEMENT_ORDER, ElementType, ServantClass } from './loadout';
import { MOVESETS_V2 } from './movesetsV2';
import { BURSTS, CHARGE_ATTACKS, SKILLS } from './skills';

export type TalentSlot = 'normal' | 'charge' | 'skill' | 'parry' | 'burst';

export const TALENT_SLOTS: readonly TalentSlot[] = [
  'normal',
  'charge',
  'skill',
  'parry',
  'burst',
] as const;

export const MAX_TALENT_LEVEL = 10;

export const TALENT_SLOT_LABEL: Record<TalentSlot, string> = {
  normal: 'Normal Attack',
  charge: 'Charged Attack',
  skill: 'Elemental Skill',
  parry: 'Parry / Counter',
  burst: 'Elemental Burst',
};

export const TALENT_SLOT_SHORT: Record<TalentSlot, string> = {
  normal: 'Normal',
  charge: 'Charged',
  skill: 'Skill (E)',
  parry: 'Parry',
  burst: 'Burst (Q)',
};

export const PLAIN_ELEMENT_VISUAL = {
  id: null as ElementType | null,
  name: 'Plain',
  color: '#cbd5e1',
  lightColor: '#f1f5f9',
  hex: 0xe2e8f0,
  ringHex: 0xcbd5e1,
} as const;

export const TALENT_UPGRADE_COSTS: ReadonlyArray<{ exp: number; dust: number; shards: number }> = [
  { exp: 80, dust: 10, shards: 0 },   // Lv 1 -> 2
  { exp: 160, dust: 18, shards: 0 },  // Lv 2 -> 3
  { exp: 280, dust: 28, shards: 0 },  // Lv 3 -> 4
  { exp: 440, dust: 42, shards: 1 },  // Lv 4 -> 5
  { exp: 640, dust: 60, shards: 1 },  // Lv 5 -> 6
  { exp: 900, dust: 82, shards: 2 },  // Lv 6 -> 7
  { exp: 1220, dust: 110, shards: 2 }, // Lv 7 -> 8
  { exp: 1600, dust: 145, shards: 3 }, // Lv 8 -> 9
  { exp: 2100, dust: 185, shards: 4 }, // Lv 9 -> 10
];

export function createEmptyTalentLevels(): Record<TalentSlot, number> {
  return { normal: 1, charge: 1, skill: 1, parry: 1, burst: 1 };
}

export function createEmptyEquippedStones(): Record<TalentSlot, ElementType | null> {
  return { normal: null, charge: null, skill: null, parry: null, burst: null };
}

export function createEmptyElementalStones(): Record<ElementType, number> {
  return {
    pyro: 0,
    hydro: 0,
    anemo: 0,
    electro: 0,
    dendro: 0,
    cryo: 0,
    geo: 0,
  };
}

export function clampTalentLevel(level: number, maxLevel = MAX_TALENT_LEVEL): number {
  if (!Number.isFinite(level)) return 1;
  return Math.max(1, Math.min(maxLevel, Math.floor(level)));
}

/** Talent damage scaling: +7% per level above Lv.1 (1.00x at Lv.1 -> 1.63x at Lv.10 -> 2.33x at Lv.20). */
export function getTalentDamageMult(level: number, maxLevel = MAX_TALENT_LEVEL): number {
  return +(1 + (clampTalentLevel(level, maxLevel) - 1) * 0.07).toFixed(4);
}

/** Talent poise scaling: +4% per level above Lv.1 (1.00x at Lv.1 -> 1.36x at Lv.10 -> 1.76x at Lv.20). */
export function getTalentPoiseMult(level: number, maxLevel = MAX_TALENT_LEVEL): number {
  return +(1 + (clampTalentLevel(level, maxLevel) - 1) * 0.04).toFixed(4);
}

export function getTalentUpgradeCost(
  currentLevel: number,
  maxLevel = MAX_TALENT_LEVEL
): { exp: number; dust: number; shards: number } | null {
  const lv = clampTalentLevel(currentLevel, maxLevel);
  if (lv >= maxLevel) return null;
  if (lv <= TALENT_UPGRADE_COSTS.length) {
    return TALENT_UPGRADE_COSTS[lv - 1] ?? null;
  }
  const over = lv - TALENT_UPGRADE_COSTS.length;
  return {
    exp: Math.round(2100 * Math.pow(1.28, over)),
    dust: Math.round(185 * Math.pow(1.26, over)),
    shards: 4 + Math.floor(over / 2),
  };
}

export interface TalentInfoSection {
  heading: string;
  body: string;
}

export interface TalentAttributeRow {
  label: string;
  current: string;
  next?: string;
}

export interface TalentDetailView {
  slot: TalentSlot;
  kicker: string;
  title: string;
  level: number;
  maxLevel: number;
  sections: TalentInfoSection[];
  attributes: TalentAttributeRow[];
  passiveHint?: string;
}

function fmtPct(val: number, decimals = 0): string {
  return `${val.toFixed(decimals)}%`;
}

function fmtScaledMv(baseMvPct: number, lv: number, maxLevel = MAX_TALENT_LEVEL, decimals = 1): string {
  return fmtPct(baseMvPct * getTalentDamageMult(lv, maxLevel), decimals);
}

export function buildTalentDetailView(
  servantClass: ServantClass,
  slot: TalentSlot,
  rawLevel: number,
  maxLevel = MAX_TALENT_LEVEL
): TalentDetailView {
  const level = clampTalentLevel(rawLevel, maxLevel);
  const nextLv = level < maxLevel ? level + 1 : null;
  const v2 = MOVESETS_V2[servantClass];
  const clsDef = CLASSES[servantClass];
  const skillDef = SKILLS[servantClass];
  const chargeDef = CHARGE_ATTACKS[servantClass];
  const burstDef = BURSTS[servantClass];
  const poiseCur = getTalentPoiseMult(level, maxLevel);
  const poiseNext = nextLv ? getTalentPoiseMult(nextLv, maxLevel) : null;

  switch (slot) {
    case 'normal': {
      const attrs: TalentAttributeRow[] = v2.lightChain.map((step, i) => {
        const prefix = i === v2.lightChain.length - 1 ? `${i + 1}-Hit (Finisher)` : `${i + 1}-Hit DMG`;
        if (step.hitSplits && step.hitSplits.length > 1) {
          const splitCur = step.hitSplits.map((s) => `${Math.round(s * getTalentDamageMult(level, maxLevel))}%`).join(' + ');
          const splitNext = nextLv
            ? step.hitSplits.map((s) => `${Math.round(s * getTalentDamageMult(nextLv, maxLevel))}%`).join(' + ')
            : undefined;
          return {
            label: `${prefix} (${step.windupMs}/${step.activeMs}/${step.recoveryMs}ms)`,
            current: `${splitCur} (${fmtScaledMv(step.mvPercent, level, maxLevel)})`,
            next: splitNext && nextLv ? `${splitNext} (${fmtScaledMv(step.mvPercent, nextLv, maxLevel)})` : undefined,
          };
        }
        return {
          label: `${prefix} (${step.windupMs}/${step.activeMs}/${step.recoveryMs}ms)`,
          current: fmtScaledMv(step.mvPercent, level, maxLevel),
          next: nextLv ? fmtScaledMv(step.mvPercent, nextLv, maxLevel) : undefined,
        };
      });
      attrs.push(
        {
          label: 'Total Chain Cadence',
          current: `${v2.hitCount} hits · ${v2.totalChainMs}ms`,
        },
        {
          label: 'Base Chain MV%',
          current: fmtScaledMv(v2.totalChainMvPercent, level, maxLevel),
          next: nextLv ? fmtScaledMv(v2.totalChainMvPercent, nextLv, maxLevel) : undefined,
        },
        {
          label: 'Poise Multiplier',
          current: `${(v2.poiseMult * poiseCur).toFixed(2)}×`,
          next: poiseNext ? `${(v2.poiseMult * poiseNext).toFixed(2)}×` : undefined,
        }
      );
      return {
        slot,
        kicker: 'Combat Talent',
        title: `Normal Attack: ${clsDef.weaponName}`,
        level,
        maxLevel,
        sections: [
          {
            heading: 'Normal Attack',
            body: `Performs a ${v2.hitCount}-hit ${clsDef.name} combo chain (${v2.totalChainMs}ms total) with decoupled windup, active, and recovery frames.`,
          },
          {
            heading: 'Combat Role',
            body: v2.passiveRole,
          },
        ],
        attributes: attrs,
        passiveHint: `${v2.passiveName}: ${v2.passiveRole}`,
      };
    }

    case 'charge': {
      const attrs: TalentAttributeRow[] = [
        {
          label: 'Charged Attack DMG',
          current: fmtScaledMv(v2.chargedAttack.mvPercent, level, maxLevel),
          next: nextLv ? fmtScaledMv(v2.chargedAttack.mvPercent, nextLv, maxLevel) : undefined,
        },
        {
          label: 'Hold / Duration',
          current: `${v2.chargedAttack.holdMs}ms / ${v2.chargedAttack.durationMs}ms`,
        },
        {
          label: 'Recovery CD',
          current: `${(v2.chargedAttack.cooldownMs / 1000).toFixed(2)}s`,
        },
        {
          label: 'Stamina Cost',
          current: `${v2.chargedAttack.staminaCost ?? 30}`,
        },
      ];
      if (v2.chargedAttack.energyRefundOnHit) {
        attrs.push({
          label: 'Energy Refund on Hit',
          current: `+${v2.chargedAttack.energyRefundOnHit}`,
        });
      }
      if (v2.chargedAttack.overdriveDmgBonus) {
        attrs.push({
          label: 'Overdrive DMG Bonus',
          current: `+${Math.round(v2.chargedAttack.overdriveDmgBonus * 100)}%`,
        });
      }
      if (v2.chargedAttack.sweetSpotDmgBonus) {
        attrs.push({
          label: 'Sweet-Spot DMG (8–18m)',
          current: `+${Math.round(v2.chargedAttack.sweetSpotDmgBonus * 100)}%`,
        });
      }
      if (v2.chargedAttack.poiseBonus) {
        attrs.push({
          label: 'Bonus Poise Break',
          current: `+${Math.round(v2.chargedAttack.poiseBonus * 100)}%`,
        });
      }
      return {
        slot,
        kicker: 'Combat Talent',
        title: `Charged: ${chargeDef.name}`,
        level,
        maxLevel,
        sections: [
          {
            heading: 'Charged Attack',
            body: `Hold Attack to unleash ${chargeDef.name}. ${chargeDef.desc}`,
          },
          {
            heading: 'Infusion',
            body: 'Deals plain physical damage until an Elemental Stone is equipped in the Charged socket.',
          },
        ],
        attributes: attrs,
      };
    }

    case 'skill': {
      const attrs: TalentAttributeRow[] = [
        {
          label: 'Skill DMG',
          current: fmtScaledMv(v2.skillE.mvPercent, level, maxLevel),
          next: nextLv ? fmtScaledMv(v2.skillE.mvPercent, nextLv, maxLevel) : undefined,
        },
        {
          label: 'Cooldown',
          current: `${v2.skillE.cooldownSec.toFixed(1)}s`,
        },
        {
          label: 'Energy Generated',
          current: `+${v2.skillE.energyGain}`,
        },
        {
          label: 'Poise Multiplier',
          current: `${poiseCur.toFixed(2)}×`,
          next: poiseNext ? `${poiseNext.toFixed(2)}×` : undefined,
        },
      ];
      if (v2.skillE.slowPercent) {
        attrs.push({
          label: 'Movement Slow',
          current: `${Math.round(v2.skillE.slowPercent * 100)}%`,
        });
      }
      if (v2.skillE.maxSeekRangeM) {
        attrs.push({
          label: 'Blink Seek Range',
          current: `${v2.skillE.maxSeekRangeM}m (CD saved if empty)`,
        });
      }
      if (skillDef.heal) {
        attrs.push({
          label: 'Max HP Heal',
          current: `${Math.round(skillDef.heal * 100)}%`,
        });
      }
      return {
        slot,
        kicker: 'Elemental Skill (E)',
        title: skillDef.name,
        level,
        maxLevel,
        sections: [
          {
            heading: 'Active Skill',
            body: skillDef.desc,
          },
          {
            heading: 'Elemental Socket',
            body: 'Equip an Elemental Stone in the Runes menu under Skill to infuse damage, statuses, and visual effects.',
          },
        ],
        attributes: attrs,
      };
    }

    case 'parry': {
      const execBase = v2.execCounter.mvPercent;
      const riposteBase = v2.skillE.altMvPercent ?? 110;
      const attrs: TalentAttributeRow[] = [
        {
          label: 'Execution / Counter DMG',
          current: fmtScaledMv(execBase, level, maxLevel),
          next: nextLv ? fmtScaledMv(execBase, nextLv, maxLevel) : undefined,
        },
        {
          label: 'Parry Riposte DMG',
          current: fmtScaledMv(riposteBase, level, maxLevel),
          next: nextLv ? fmtScaledMv(riposteBase, nextLv, maxLevel) : undefined,
        },
        {
          label: 'PDF ATK% Range',
          current: `${v2.execCounter.minAtkPercent}%–${v2.execCounter.maxAtkPercent}%`,
        },
        {
          label: 'Counter Energy / Range',
          current: `+${v2.execCounter.energyGain} Energy · 6.2m snap (100% CRIT)`,
        },
        {
          label: 'Counter Poise Scaling',
          current: `${poiseCur.toFixed(2)}×`,
          next: poiseNext ? `${poiseNext.toFixed(2)}×` : undefined,
        },
      ];
      if (v2.skillE.parryWindowMs) {
        attrs.push({
          label: 'Aegis Parry Window',
          current: `${v2.skillE.parryWindowMs}ms (${v2.skillE.perfectParryWindowMs ?? 150}ms Perfect)`,
        });
      }
      return {
        slot,
        kicker: 'Defensive Talent',
        title: servantClass === 'saber' ? 'Aegis Parry & Execution' : 'Perfect Counter & Execution',
        level,
        maxLevel,
        sections: [
          {
            heading: 'Parry & Execution',
            body:
              servantClass === 'saber'
                ? 'Triggers a 380ms defensive guard stance (150ms Perfect Parry). Perfect Parries negate all damage, shred 45% enemy poise, grant +3 Sigils, restore +15 Stamina, convert 35% DEF to ATK for 6s, and skip directly into the L4 finisher.'
                : 'Following a Perfect Dodge or enemy Poise Break, press Attack to snap-dash up to 6.2m into a guaranteed CRIT execution strike.',
          },
          {
            heading: 'Talent Scaling',
            body: 'Leveling this talent raises both Execution Counter damage and Parry Riposte wave damage alongside poise shatter.',
          },
        ],
        attributes: attrs,
      };
    }

    case 'burst': {
      const attrs: TalentAttributeRow[] = [
        {
          label: 'Burst DMG',
          current: fmtScaledMv(v2.burstQ.mvPercent, level, maxLevel),
          next: nextLv ? fmtScaledMv(v2.burstQ.mvPercent, nextLv, maxLevel) : undefined,
        },
        {
          label: 'Energy Cost',
          current: `${v2.burstQ.energyCost}`,
        },
        {
          label: 'Cooldown',
          current: `${v2.burstQ.cooldownSec.toFixed(1)}s`,
        },
        {
          label: 'Effect Radius',
          current: `${burstDef.radius}m`,
        },
        {
          label: 'Poise Multiplier',
          current: `${poiseCur.toFixed(2)}×`,
          next: poiseNext ? `${poiseNext.toFixed(2)}×` : undefined,
        },
      ];
      if (v2.burstQ.defIgnore) {
        attrs.push({
          label: 'Enemy DEF Ignored',
          current: `${Math.round(v2.burstQ.defIgnore * 100)}%`,
        });
      }
      if (burstDef.heal) {
        attrs.push({
          label: 'Max HP Heal',
          current: `${Math.round(burstDef.heal * 100)}%`,
        });
      }
      if (burstDef.haste) {
        attrs.push({
          label: 'Haste Duration',
          current: `${burstDef.haste}s`,
        });
      }
      if (burstDef.rage) {
        attrs.push({
          label: 'Rage Duration',
          current: `${burstDef.rage}s (+50% ATK)`,
        });
      }
      return {
        slot,
        kicker: 'Elemental Burst (Q)',
        title: burstDef.name,
        level,
        maxLevel,
        sections: [
          {
            heading: 'Noble Phantasm Burst',
            body: burstDef.desc,
          },
          {
            heading: 'Elemental Socket',
            body: 'Starts as plain physical damage. Equip an Elemental Stone in the Burst socket to infuse its blast and visual aura.',
          },
        ],
        attributes: attrs,
      };
    }
  }
}

export function pickRandomElementStone(rnd: () => number = Math.random): ElementType {
  return ELEMENT_ORDER[Math.floor(rnd() * ELEMENT_ORDER.length)] ?? 'pyro';
}
