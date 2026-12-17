import { Customer, StoreSettings } from '../types/oms';

export interface ResolvedLoyaltyRules {
  pointsPer100: number;
  redeemPointsPerRupee: number;
  minRedeemPoints: number;
  effectiveMinRedeemPoints: number;
  maxBillRedeemPercent: number;
  welcomeBonusPoints: number;
}

export const DEFAULT_LOYALTY_RULES: ResolvedLoyaltyRules = {
  pointsPer100: 10,
  redeemPointsPerRupee: 2,
  minRedeemPoints: 2,
  effectiveMinRedeemPoints: 2,
  maxBillRedeemPercent: 100,
  welcomeBonusPoints: 100,
};

export const TIER_THRESHOLDS = {
  SILVER_SPEND: 3000,
  SILVER_POINTS: 350,
  GOLD_SPEND: 10000,
  GOLD_POINTS: 1000,
} as const;

export function resolveLoyaltyRules(
  settings?: Partial<StoreSettings> | null
): ResolvedLoyaltyRules {
  const pointsPer100 = Math.max(
    1,
    Math.min(50, Math.floor(Number(settings?.loyaltyPointsPer100 ?? 10) || 10))
  );
  const redeemPointsPerRupee = Math.max(
    1,
    Math.min(20, Math.floor(Number(settings?.loyaltyRedeemPointsPerRupee ?? 2) || 2))
  );
  const rawMin = Math.max(
    redeemPointsPerRupee,
    Math.min(1000, Math.floor(Number(settings?.loyaltyMinRedeemPoints ?? redeemPointsPerRupee) || redeemPointsPerRupee))
  );
  // Align minimum threshold up to a whole-rupee step of redeemPointsPerRupee
  const effectiveMinRedeemPoints =
    Math.ceil(rawMin / redeemPointsPerRupee) * redeemPointsPerRupee;
  const maxBillRedeemPercent = Math.max(
    10,
    Math.min(100, Math.floor(Number(settings?.loyaltyMaxBillRedeemPercent ?? 100) || 100))
  );
  const welcomeBonusPoints = Math.max(
    0,
    Math.min(1000, Math.floor(Number(settings?.loyaltyWelcomeBonusPoints ?? 100)))
  );

  return {
    pointsPer100,
    redeemPointsPerRupee,
    minRedeemPoints: rawMin,
    effectiveMinRedeemPoints,
    maxBillRedeemPercent,
    welcomeBonusPoints,
  };
}

export function resolveScoopTier(
  lifetimeSpend: number,
  points: number
): Customer['tier'] {
  if (
    lifetimeSpend >= TIER_THRESHOLDS.GOLD_SPEND ||
    points >= TIER_THRESHOLDS.GOLD_POINTS
  ) {
    return 'Gold Scoop';
  }
  if (
    lifetimeSpend >= TIER_THRESHOLDS.SILVER_SPEND ||
    points >= TIER_THRESHOLDS.SILVER_POINTS
  ) {
    return 'Silver Cone';
  }
  return 'Regular';
}

export function calculateEarnedPoints(
  netPaidTotal: number,
  settings?: Partial<StoreSettings> | null
): number {
  if (!Number.isFinite(netPaidTotal) || netPaidTotal <= 0) return 0;
  const rules = resolveLoyaltyRules(settings);
  return Math.max(1, Math.floor((netPaidTotal / 100) * rules.pointsPer100));
}

export function calculateLoyaltyDiscountRupees(
  points: number,
  rules: ResolvedLoyaltyRules
): number {
  const safePts = Math.max(0, Math.floor(points));
  return Math.floor(safePts / rules.redeemPointsPerRupee);
}

export interface LoyaltyRedemptionAllowance {
  availablePoints: number;
  usableBalancePoints: number;
  walletRupeeValue: number;
  remainderFromWallet: number;
  maxBillDiscountRupees: number;
  maxRedeemablePoints: number;
  maxRedeemableRupees: number;
  eligible: boolean;
  blockedReason: string | null;
}

export function computeRedemptionAllowance(
  availablePoints: number,
  preLoyaltyBillTotal: number,
  rules: ResolvedLoyaltyRules
): LoyaltyRedemptionAllowance {
  const safeAvail = Math.max(0, Math.floor(availablePoints || 0));
  const step = rules.redeemPointsPerRupee;
  const usableBalancePoints = Math.floor(safeAvail / step) * step;
  const walletRupeeValue = Math.floor(safeAvail / step);
  const remainderFromWallet = safeAvail - usableBalancePoints;

  const safeBill = Math.max(0, preLoyaltyBillTotal || 0);
  const maxBillDiscountRupees = Math.floor(
    (safeBill * rules.maxBillRedeemPercent) / 100
  );

  const maxRedeemableRupees = Math.min(walletRupeeValue, maxBillDiscountRupees);
  const maxRedeemablePoints = maxRedeemableRupees * step;

  let eligible = true;
  let blockedReason: string | null = null;

  if (safeAvail < rules.effectiveMinRedeemPoints) {
    eligible = false;
    blockedReason = `Need at least ${rules.effectiveMinRedeemPoints} pts to redeem (currently ${safeAvail} pts).`;
  } else if (safeBill <= 0) {
    eligible = false;
    blockedReason = 'Add items to your order to redeem Scoop Points.';
  } else if (maxRedeemablePoints < rules.effectiveMinRedeemPoints) {
    eligible = false;
    const minBillForPts = Math.ceil(
      (Math.ceil(rules.effectiveMinRedeemPoints / step) * 100) /
        rules.maxBillRedeemPercent
    );
    blockedReason = `Minimum ₹${minBillForPts} order needed to redeem ${rules.effectiveMinRedeemPoints} pts (up to ${rules.maxBillRedeemPercent}% of bill).`;
  }

  return {
    availablePoints: safeAvail,
    usableBalancePoints,
    walletRupeeValue,
    remainderFromWallet,
    maxBillDiscountRupees,
    maxRedeemablePoints: eligible ? maxRedeemablePoints : 0,
    maxRedeemableRupees: eligible ? maxRedeemableRupees : 0,
    eligible,
    blockedReason,
  };
}

export function clampRedeemPoints(
  requestedPoints: number,
  allowance: LoyaltyRedemptionAllowance,
  rules: ResolvedLoyaltyRules
): number {
  if (!allowance.eligible || allowance.maxRedeemablePoints < rules.effectiveMinRedeemPoints) {
    return 0;
  }
  const step = rules.redeemPointsPerRupee;
  const snapped = Math.floor(Math.max(0, requestedPoints) / step) * step;
  return Math.min(
    allowance.maxRedeemablePoints,
    Math.max(rules.effectiveMinRedeemPoints, snapped)
  );
}
