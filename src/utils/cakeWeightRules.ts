import type { CakeTierWeightRules } from '../types/oms';

export const DEFAULT_CAKE_TIER_WEIGHT_RULES: CakeTierWeightRules = {
  minWeight2TierKg: 1.5,
  minWeight3TierKg: 3.0,
};

function roundToHalfKg(val: number): number {
  return Math.round(val * 2) / 2;
}

export function normalizeCakeTierWeightRules(
  raw?: Partial<CakeTierWeightRules> | null
): CakeTierWeightRules {
  const raw2 = Number(raw?.minWeight2TierKg);
  const minWeight2TierKg =
    Number.isFinite(raw2) && raw2 >= 1
      ? Math.min(10, roundToHalfKg(raw2))
      : DEFAULT_CAKE_TIER_WEIGHT_RULES.minWeight2TierKg;

  const raw3 = Number(raw?.minWeight3TierKg);
  const minFloor3 = Math.max(1.5, minWeight2TierKg);
  const minWeight3TierKg =
    Number.isFinite(raw3) && raw3 >= minFloor3
      ? Math.min(15, roundToHalfKg(raw3))
      : Math.max(minFloor3, DEFAULT_CAKE_TIER_WEIGHT_RULES.minWeight3TierKg);

  return { minWeight2TierKg, minWeight3TierKg };
}

export function getMinWeightForTiers(
  tiers: 1 | 2 | 3,
  rules: CakeTierWeightRules
): number {
  if (tiers === 3) return rules.minWeight3TierKg;
  if (tiers === 2) return rules.minWeight2TierKg;
  return 0.5;
}

export function getMaxAllowedTiersForWeight(
  weightKg: number,
  rules: CakeTierWeightRules
): 1 | 2 | 3 {
  if (weightKg >= rules.minWeight3TierKg) return 3;
  if (weightKg >= rules.minWeight2TierKg) return 2;
  return 1;
}

export function formatCakeKg(kg: number): string {
  const safe = Number.isFinite(kg) ? roundToHalfKg(kg) : 0;
  return Number.isInteger(safe) ? `${safe}.0` : `${safe}`;
}
