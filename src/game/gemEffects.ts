import type { ElementType } from './loadout';
import type { TalentSlot } from './talents';

export interface GemEffectSpec {
  element: ElementType;
  /** Anemo: stamina restored per enemy hit landed with the socketed talent. */
  anemoStaminaPerHit: number;
  /** Anemo: max stamina restored per cast/swing so wide AoE doesn't overshoot. */
  anemoStaminaCapPerCast: number;
  /** Geo: bonus knockback distance in meters on hit (bosses resist partially). */
  geoKnockbackBonus: number;
  /** Geo: fraction of enemy DEF ignored (0..0.35). */
  geoDefIgnore: number;
  /** Electro: fractional cooldown reduction for the socketed slot (0..0.30). */
  electroCdr: number;
  /** Electro: fractional attack / cast speed bonus for the socketed slot (0..0.30). */
  electroAtkSpeedBonus: number;
  /** Electro: Burst-only energy refund fraction on cast (acts as effective Burst CDR). */
  electroBurstRefund: number;
  /** Dendro: fraction of damage dealt healed per enemy hit (0..0.075). */
  dendroLifestealRatio: number;
  /** Dendro: safety cap per enemy hit as a fraction of player Max HP. */
  dendroMaxHpCapPerHit: number;
  /** Hydro: fraction of player Max HP restored once on talent cast/proc (0..0.095). */
  hydroCastHealRatio: number;
  /** Hydro: internal cooldown (sec) for repeatable Normal/Charged procs. */
  hydroRepeatIcdSec: number;
  /** Pyro: bonus multiplier on Burst energy gained from the socketed slot (e.g. 0.35 = +35%). */
  pyroEnergyBonusRatio: number;
  /** Pyro: small flat bonus energy per cast/hit for low-energy actions. */
  pyroFlatEnergyBonus: number;
  /** Cryo: movement slow fraction applied to hit enemies (0.35..0.55). */
  cryoSlowPercent: number;
  /** Cryo: duration of movement slow in seconds (2.5..4.2). */
  cryoSlowDurationSec: number;
}

const ZERO_SPEC = (element: ElementType): GemEffectSpec => ({
  element,
  anemoStaminaPerHit: 0,
  anemoStaminaCapPerCast: 0,
  geoKnockbackBonus: 0,
  geoDefIgnore: 0,
  electroCdr: 0,
  electroAtkSpeedBonus: 0,
  electroBurstRefund: 0,
  dendroLifestealRatio: 0,
  dendroMaxHpCapPerHit: 0.04,
  hydroCastHealRatio: 0,
  hydroRepeatIcdSec: 2.5,
  pyroEnergyBonusRatio: 0,
  pyroFlatEnergyBonus: 0,
  cryoSlowPercent: 0,
  cryoSlowDurationSec: 0,
});

function clampTalentLvForGem(level: number): number {
  if (!Number.isFinite(level)) return 1;
  return Math.max(1, Math.min(20, Math.floor(level)));
}

/**
 * Pure, single-source-of-truth scaling formulas for Elemental Gem effects
 * socketed into a specific Talent slot (Lv. 1–10 standard, Lv. 11–20 post-Fountain-max).
 */
export function getGemEffectSpec(element: ElementType, talentLevel = 1): GemEffectSpec {
  const lv = clampTalentLvForGem(talentLevel);
  const t = lv - 1; // 0 at Lv.1, 9 at Lv.10, 19 at Lv.20
  const spec = ZERO_SPEC(element);

  switch (element) {
    case 'anemo':
      spec.anemoStaminaPerHit = Math.min(12, 5 + t * 0.36);
      spec.anemoStaminaCapPerCast = Math.min(32, 16 + t * 0.85);
      break;
    case 'geo':
      spec.geoKnockbackBonus = Math.min(3.2, 1.6 + t * 0.085);
      spec.geoDefIgnore = Math.min(0.35, 0.15 + t * 0.011);
      break;
    case 'electro':
      spec.electroCdr = Math.min(0.3, 0.12 + t * 0.0095);
      spec.electroAtkSpeedBonus = Math.min(0.3, 0.12 + t * 0.0095);
      spec.electroBurstRefund = Math.min(0.2, 0.1 + t * 0.0055);
      break;
    case 'dendro':
      spec.dendroLifestealRatio = Math.min(0.075, 0.03 + t * 0.0024);
      spec.dendroMaxHpCapPerHit = 0.04;
      break;
    case 'hydro':
      spec.hydroCastHealRatio = Math.min(0.095, 0.04 + t * 0.0029);
      spec.hydroRepeatIcdSec = 2.5;
      break;
    case 'pyro':
      spec.pyroEnergyBonusRatio = Math.min(0.8, 0.35 + t * 0.024);
      spec.pyroFlatEnergyBonus = Math.min(4, 1 + t * 0.16);
      break;
    case 'cryo':
      spec.cryoSlowPercent = Math.min(0.55, 0.35 + t * 0.011);
      spec.cryoSlowDurationSec = Math.min(4.2, 2.5 + t * 0.09);
      break;
  }
  return spec;
}

export const GEM_EFFECT_TITLE: Record<ElementType, string> = {
  anemo: 'Gale Recovery',
  geo: 'Shatter Weight',
  electro: 'Overclocked Arc',
  dendro: 'Vital Leech',
  hydro: 'Tidal Mend',
  pyro: 'Ember Surge',
  cryo: 'Rime Bind',
};

/** Compact one-line summary for socket rows and Stone Satchel cards. */
export function formatGemEffectShort(element: ElementType, talentLevel = 1, slot?: TalentSlot): string {
  const s = getGemEffectSpec(element, talentLevel);
  switch (element) {
    case 'anemo':
      return `+${s.anemoStaminaPerHit.toFixed(1)} Stam/hit`;
    case 'geo':
      return `+${s.geoKnockbackBonus.toFixed(1)}m KB · ${Math.round(s.geoDefIgnore * 100)}% DEF Ignore`;
    case 'electro':
      return slot === 'burst'
        ? `${Math.round(s.electroBurstRefund * 100)}% Energy Refund · +${Math.round(s.electroAtkSpeedBonus * 100)}% SPD`
        : `-${Math.round(s.electroCdr * 100)}% CD · +${Math.round(s.electroAtkSpeedBonus * 100)}% SPD`;
    case 'dendro':
      return `${(s.dendroLifestealRatio * 100).toFixed(1)}% Lifesteal/hit`;
    case 'hydro':
      return `Heal ${(s.hydroCastHealRatio * 100).toFixed(1)}% Max HP`;
    case 'pyro':
      return `+${Math.round(s.pyroEnergyBonusRatio * 100)}% Burst Energy`;
    case 'cryo':
      return `${Math.round(s.cryoSlowPercent * 100)}% Slow (${s.cryoSlowDurationSec.toFixed(1)}s)`;
  }
}

/** Richer explanation for the Combat Talents drawer, including slot-specific nuance. */
export function formatGemEffectDetail(element: ElementType, talentLevel = 1, slot?: TalentSlot): string {
  const s = getGemEffectSpec(element, talentLevel);
  switch (element) {
    case 'anemo':
      return `Recovers ${s.anemoStaminaPerHit.toFixed(1)} stamina per enemy hit (up to ${Math.round(
        s.anemoStaminaCapPerCast
      )} per cast). Layers with Anemo wind reactions.`;
    case 'geo':
      return `Adds +${s.geoKnockbackBonus.toFixed(1)}m bonus knockback (reduced on bosses) and ignores ${Math.round(
        s.geoDefIgnore * 100
      )}% of enemy DEF on hits from this slot.`;
    case 'electro':
      return slot === 'burst'
        ? `Increases Burst cast speed by +${Math.round(s.electroAtkSpeedBonus * 100)}% and refunds ${Math.round(
            s.electroBurstRefund * 100
          )}% of Burst energy on cast.`
        : `Cuts this slot's cooldown by ${Math.round(s.electroCdr * 100)}% and boosts its attack/cast speed by +${Math.round(
            s.electroAtkSpeedBonus * 100
          )}%.`;
    case 'dendro':
      return `Heals ${(s.dendroLifestealRatio * 100).toFixed(
        1
      )}% of damage dealt per enemy hit (capped at 4% Max HP per target hit).`;
    case 'hydro':
      return slot === 'normal' || slot === 'charge'
        ? `Restores ${(s.hydroCastHealRatio * 100).toFixed(1)}% Max HP on ${
            slot === 'normal' ? 'combo finisher' : 'charged release'
          } (2.5s ICD).`
        : `Restores ${(s.hydroCastHealRatio * 100).toFixed(1)}% Max HP once each time you trigger this talent.`;
    case 'pyro':
      return `Increases Burst energy earned from this slot by +${Math.round(
        s.pyroEnergyBonusRatio * 100
      )}% (plus +${s.pyroFlatEnergyBonus.toFixed(1)} bonus on low-energy actions).`;
    case 'cryo':
      return `Slows hit enemies by ${Math.round(s.cryoSlowPercent * 100)}% for ${s.cryoSlowDurationSec.toFixed(
        1
      )}s (respects a 30% minimum speed floor).`;
  }
}
