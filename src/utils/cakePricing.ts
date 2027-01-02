import type {
  CakeDripPlacement3D,
  CakeDripStyle3D,
  CakeShape3D,
  CrownTopperKind,
  SurfaceFinishPro,
  ToppingKind,
} from '../components/cake/cake3dTypes';
import {
  CROWN_TOPPER_OPTIONS,
  TOPPING_MAP_3D,
} from '../components/cake/cake3dTypes';
import type {
  CakeFlavorRate,
  CakePriceBreakdownLine,
  CakePricingConfig,
} from '../types/oms';

export const DEFAULT_CAKE_FLAVORS: CakeFlavorRate[] = [
  { id: 'classic-vanilla', name: 'Classic Vanilla', ratePerKg: 900, active: true },
  { id: 'pineapple-delight', name: 'Pineapple Delight', ratePerKg: 950, active: true },
  { id: 'butterscotch-praline', name: 'Butterscotch Praline', ratePerKg: 1000, active: true },
  { id: 'belgian-choco-truffle', name: 'Belgian Chocolate Truffle', ratePerKg: 1250, active: true },
  { id: 'red-velvet-cream-cheese', name: 'Red Velvet Cream Cheese', ratePerKg: 1300, active: true },
  { id: 'lotus-biscoff', name: 'Lotus Biscoff', ratePerKg: 1450, active: true },
  { id: 'royal-kesar-pista', name: 'Royal Kesar Pista', ratePerKg: 1500, active: true },
];

export const DEFAULT_FINISH_FEES: Record<SurfaceFinishPro, number> = {
  'Rustic Buttercream Swirls': 0,
  'Smooth Royal Fondant': 450,
  'Cream Swirl Rosettes': 150,
  'Glossy Mirror Glaze': 250,
  'Velvet Matte Cocoa': 300,
  'Artisanal Marble Ombre': 200,
  'Rustic Naked Crumb': 0,
  'Horizontal Comb Stripes': 100,
  'Crushed Pistachio Coat': 280,
  'Pearlescent Shimmer': 220,
};

export const DEFAULT_DRIP_FEES: Record<CakeDripStyle3D, number> = {
  'Classic Glossy': 0,
  'Thick Ganache': 120,
  'Metallic Ribbon': 350,
  'Rose Gold Metallic': 300,
  'Salted Caramel': 120,
  'Strawberry Pink Glaze': 100,
  'White Chocolate Snow': 100,
  'Rainbow Pastel Drip': 180,
};

export const DEFAULT_TOPPING_UNIT_RATES: Record<ToppingKind, number> = {
  roses: 60,
  macarons: 55,
  'gold-leaf': 90,
  butterflies: 40,
  berries: 65,
  ferrero: 75,
  oreo: 30,
  kitkat: 35,
  'choco-shards': 45,
  lollipops: 50,
  'sugar-pearls': 35,
  orchids: 65,
  'golden-hearts': 45,
  popcorn: 35,
  'sparkle-stars': 30,
};

export const DEFAULT_CROWN_TOPPER_FEES: Record<CrownTopperKind, number> = {
  none: 0,
  'royal-crown': 240,
  'calligraphy-birthday': 150,
  'calligraphy-anniversary': 160,
  'number-candles': 90,
  'rose-bouquet': 280,
  'photo-frame': 190,
};

export const DEFAULT_CAKE_PRICING_CONFIG: CakePricingConfig = {
  flavors: DEFAULT_CAKE_FLAVORS,
  tier2Fee: 350,
  tier3Fee: 750,
  customShapeFee: 150,
  finishFees: { ...DEFAULT_FINISH_FEES },
  dripFees: { ...DEFAULT_DRIP_FEES },
  toppingUnitRates: { ...DEFAULT_TOPPING_UNIT_RATES },
  crownTopperFees: { ...DEFAULT_CROWN_TOPPER_FEES },
  namePlaqueFee: 0,
  ediblePhotoFee: 180,
};

function sanitizePrice(val: unknown, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.round(n);
}

export function normalizeCakePricingConfig(
  raw?: Partial<CakePricingConfig> | null
): CakePricingConfig {
  const rawFlavors = Array.isArray(raw?.flavors) ? raw!.flavors : [];
  const flavors: CakeFlavorRate[] =
    rawFlavors.length > 0
      ? rawFlavors
          .filter((f) => f && typeof f.name === 'string' && f.name.trim().length > 0)
          .map((f, idx) => ({
            id: (f.id || `flavor-${idx}`).trim(),
            name: f.name.trim(),
            ratePerKg: sanitizePrice(f.ratePerKg, 1000),
            active: f.active !== false,
          }))
      : DEFAULT_CAKE_FLAVORS.map((f) => ({ ...f }));

  const finishFees: Record<string, number> = { ...DEFAULT_FINISH_FEES };
  if (raw?.finishFees && typeof raw.finishFees === 'object') {
    Object.entries(raw.finishFees).forEach(([k, v]) => {
      finishFees[k] = sanitizePrice(v, finishFees[k] ?? 0);
    });
  }

  const dripFees: Record<string, number> = { ...DEFAULT_DRIP_FEES };
  if (raw?.dripFees && typeof raw.dripFees === 'object') {
    Object.entries(raw.dripFees).forEach(([k, v]) => {
      dripFees[k] = sanitizePrice(v, dripFees[k] ?? 0);
    });
  }

  const toppingUnitRates: Record<string, number> = { ...DEFAULT_TOPPING_UNIT_RATES };
  if (raw?.toppingUnitRates && typeof raw.toppingUnitRates === 'object') {
    Object.entries(raw.toppingUnitRates).forEach(([k, v]) => {
      toppingUnitRates[k] = sanitizePrice(v, toppingUnitRates[k] ?? 50);
    });
  }

  const crownTopperFees: Record<string, number> = { ...DEFAULT_CROWN_TOPPER_FEES };
  if (raw?.crownTopperFees && typeof raw.crownTopperFees === 'object') {
    Object.entries(raw.crownTopperFees).forEach(([k, v]) => {
      crownTopperFees[k] = sanitizePrice(v, crownTopperFees[k] ?? 0);
    });
  }

  return {
    flavors: flavors.length > 0 ? flavors : DEFAULT_CAKE_FLAVORS.map((f) => ({ ...f })),
    tier2Fee: sanitizePrice(raw?.tier2Fee, DEFAULT_CAKE_PRICING_CONFIG.tier2Fee),
    tier3Fee: sanitizePrice(raw?.tier3Fee, DEFAULT_CAKE_PRICING_CONFIG.tier3Fee),
    customShapeFee: sanitizePrice(raw?.customShapeFee, DEFAULT_CAKE_PRICING_CONFIG.customShapeFee),
    finishFees,
    dripFees,
    toppingUnitRates,
    crownTopperFees,
    namePlaqueFee: sanitizePrice(raw?.namePlaqueFee, DEFAULT_CAKE_PRICING_CONFIG.namePlaqueFee),
    ediblePhotoFee: sanitizePrice(raw?.ediblePhotoFee, DEFAULT_CAKE_PRICING_CONFIG.ediblePhotoFee),
  };
}

export interface SignatureCakeBaseSpec {
  id: string;
  title: string;
  basePriceInr: number;
  baseWeightKg: number;
  baseTiers: 1 | 2 | 3;
  baseShape: CakeShape3D;
  baseFlavorId: string;
  baseSurfaceFinish: SurfaceFinishPro;
  baseDripPlacement: CakeDripPlacement3D;
  baseDripStyle: CakeDripStyle3D;
  baseCrownTopper: CrownTopperKind;
  defaultInscription: string;
}

export interface CalculateCakePriceInput {
  config: CakePricingConfig;
  flavorId: string;
  weightKg: number;
  tiers: 1 | 2 | 3;
  shape: CakeShape3D;
  surfaceFinish: SurfaceFinishPro;
  dripPlacement: CakeDripPlacement3D;
  dripStyle: CakeDripStyle3D;
  toppingCounts: Partial<Record<ToppingKind, number>>;
  crownTopper: CrownTopperKind;
  hasInscriptionText: boolean;
  isInscriptionCustomized?: boolean;
  hasEdiblePhoto: boolean;
  signatureBase?: SignatureCakeBaseSpec | null;
}

export interface CalculatedCakePrice {
  total: number;
  lines: CakePriceBreakdownLine[];
  baseFlavor: CakeFlavorRate;
  baseAmount: number;
  tierFee: number;
  shapeFee: number;
  finishFee: number;
  dripFee: number;
  toppingsFee: number;
  crownFee: number;
  plaqueFee: number;
  ediblePhotoFee: number;
  isSignatureMode: boolean;
  signatureBasePrice: number;
  signatureExtrasTotal: number;
  weightUpgradeFee: number;
  flavorUpgradeFee: number;
}

export function calculateCustomCakePricing(
  input: CalculateCakePriceInput
): CalculatedCakePrice {
  const {
    config,
    weightKg,
    tiers,
    shape,
    surfaceFinish,
    dripPlacement,
    dripStyle,
    toppingCounts,
    crownTopper,
    signatureBase,
  } = input;
  const activeFlavors = config.flavors.filter((f) => f.active !== false);
  const baseFlavor =
    activeFlavors.find((f) => f.id === input.flavorId) ||
    activeFlavors[0] ||
    config.flavors[0] ||
    DEFAULT_CAKE_FLAVORS[0];

  // Shared extra toppings calculation (caller passes ONLY extra non-included toppings in signature mode)
  let toppingsFee = 0;
  const toppingDetails: string[] = [];
  (Object.entries(toppingCounts) as Array<[ToppingKind, number]>).forEach(([kind, count]) => {
    if (!count || count <= 0) return;
    const unit = config.toppingUnitRates[kind] ?? TOPPING_MAP_3D[kind]?.price ?? 50;
    toppingsFee += unit * count;
    const label = TOPPING_MAP_3D[kind]?.shortLabel || kind;
    toppingDetails.push(`${count}× ${label}`);
  });

  if (signatureBase) {
    const sigBasePrice = Math.max(0, Math.round(signatureBase.basePriceInr));
    const sigFlavor =
      config.flavors.find((f) => f.id === signatureBase.baseFlavorId) || baseFlavor;

    const extraWeightKg = Math.max(0, Number((weightKg - signatureBase.baseWeightKg).toFixed(2)));
    const weightUpgradeFee =
      extraWeightKg > 0 ? Math.round(extraWeightKg * baseFlavor.ratePerKg) : 0;

    const flavorDiff = Math.max(0, baseFlavor.ratePerKg - sigFlavor.ratePerKg);
    const flavorUpgradeFee =
      flavorDiff > 0
        ? Math.round(flavorDiff * Math.min(weightKg, signatureBase.baseWeightKg))
        : 0;

    const tierFeeFor = (t: 1 | 2 | 3) => (t === 3 ? config.tier3Fee : t === 2 ? config.tier2Fee : 0);
    const tierFee =
      tiers > signatureBase.baseTiers
        ? Math.max(0, tierFeeFor(tiers) - tierFeeFor(signatureBase.baseTiers))
        : 0;

    const shapeFee =
      shape !== signatureBase.baseShape && shape !== 'Round' ? config.customShapeFee : 0;

    const finishFee =
      surfaceFinish !== signatureBase.baseSurfaceFinish
        ? Math.max(
            0,
            (config.finishFees[surfaceFinish] ?? 0) -
              (config.finishFees[signatureBase.baseSurfaceFinish] ?? 0)
          )
        : 0;

    const baseDripRate =
      signatureBase.baseDripPlacement !== 'None'
        ? config.dripFees[signatureBase.baseDripStyle] ?? 0
        : 0;
    const curDripRate = dripPlacement !== 'None' ? config.dripFees[dripStyle] ?? 0 : 0;
    const dripFee =
      dripPlacement !== 'None' &&
      (signatureBase.baseDripPlacement === 'None' || dripStyle !== signatureBase.baseDripStyle)
        ? Math.max(0, curDripRate - baseDripRate)
        : 0;

    const crownFee =
      crownTopper !== 'none' && crownTopper !== signatureBase.baseCrownTopper
        ? config.crownTopperFees[crownTopper] ?? 0
        : 0;
    const crownLabel = CROWN_TOPPER_OPTIONS.find((c) => c.id === crownTopper)?.label || crownTopper;

    const plaqueFee =
      input.hasInscriptionText && input.isInscriptionCustomized !== false
        ? config.namePlaqueFee
        : 0;
    const ediblePhotoFee = input.hasEdiblePhoto ? config.ediblePhotoFee : 0;

    const lines: CakePriceBreakdownLine[] = [
      {
        id: 'signature-base',
        label: `Signature Base Cake (${signatureBase.title})`,
        detail: `${signatureBase.baseWeightKg} kg · ${signatureBase.baseTiers} ${signatureBase.baseTiers === 1 ? 'Tier' : 'Tiers'}`,
        amount: sigBasePrice,
      },
    ];

    if (weightUpgradeFee > 0) {
      lines.push({
        id: 'weight-upgrade',
        label: `Extra Weight Upgrade (+${extraWeightKg} kg)`,
        detail: `${extraWeightKg} kg × ₹${baseFlavor.ratePerKg.toLocaleString('en-IN')}/kg`,
        amount: weightUpgradeFee,
      });
    }
    if (flavorUpgradeFee > 0) {
      lines.push({
        id: 'flavor-upgrade',
        label: `Flavor Upgrade · ${baseFlavor.name}`,
        detail: `Upgrade from ${sigFlavor.name}`,
        amount: flavorUpgradeFee,
      });
    }
    if (tierFee > 0) {
      lines.push({
        id: 'tier-structure',
        label: `Tier Upgrade (${signatureBase.baseTiers} → ${tiers} Tiers)`,
        detail: 'Support dowels & stacking',
        amount: tierFee,
      });
    }
    if (shapeFee > 0) {
      lines.push({
        id: 'shape-charge',
        label: `Custom Silhouette (${shape})`,
        amount: shapeFee,
      });
    }
    if (finishFee > 0) {
      lines.push({
        id: 'finish-charge',
        label: `Finish Upgrade · ${surfaceFinish}`,
        amount: finishFee,
      });
    }
    if (dripFee > 0) {
      lines.push({
        id: 'drip-charge',
        label: `Drip Upgrade · ${dripStyle}`,
        detail: dripPlacement,
        amount: dripFee,
      });
    }
    if (toppingsFee > 0) {
      lines.push({
        id: 'toppings-charge',
        label: 'Extra 3D Garnishes & Toppings',
        detail:
          toppingDetails.slice(0, 4).join(', ') +
          (toppingDetails.length > 4 ? ` +${toppingDetails.length - 4} more` : ''),
        amount: toppingsFee,
      });
    }
    if (crownFee > 0) {
      lines.push({
        id: 'crown-charge',
        label: `Topper · ${crownLabel}`,
        amount: crownFee,
      });
    }
    if (plaqueFee > 0) {
      lines.push({
        id: 'plaque-charge',
        label: 'Custom Name Plaque',
        amount: plaqueFee,
      });
    }
    if (ediblePhotoFee > 0) {
      lines.push({
        id: 'edible-photo',
        label: 'Edible Photo Print',
        amount: ediblePhotoFee,
      });
    }

    const signatureExtrasTotal =
      weightUpgradeFee +
      flavorUpgradeFee +
      tierFee +
      shapeFee +
      finishFee +
      dripFee +
      toppingsFee +
      crownFee +
      plaqueFee +
      ediblePhotoFee;

    const total = sigBasePrice + signatureExtrasTotal;

    return {
      total,
      lines,
      baseFlavor,
      baseAmount: sigBasePrice,
      tierFee,
      shapeFee,
      finishFee,
      dripFee,
      toppingsFee,
      crownFee,
      plaqueFee,
      ediblePhotoFee,
      isSignatureMode: true,
      signatureBasePrice: sigBasePrice,
      signatureExtrasTotal,
      weightUpgradeFee,
      flavorUpgradeFee,
    };
  }

  const baseAmount = Math.round(baseFlavor.ratePerKg * weightKg);
  const tierFee = tiers === 3 ? config.tier3Fee : tiers === 2 ? config.tier2Fee : 0;
  const shapeFee = shape === 'Round' ? 0 : config.customShapeFee;
  const finishFee = config.finishFees[surfaceFinish] ?? 0;
  const dripFee = dripPlacement !== 'None' ? config.dripFees[dripStyle] ?? 0 : 0;

  const crownFee = crownTopper !== 'none' ? config.crownTopperFees[crownTopper] ?? 0 : 0;
  const crownLabel = CROWN_TOPPER_OPTIONS.find((c) => c.id === crownTopper)?.label || crownTopper;
  const plaqueFee = input.hasInscriptionText ? config.namePlaqueFee : 0;
  const ediblePhotoFee = input.hasEdiblePhoto ? config.ediblePhotoFee : 0;

  const lines: CakePriceBreakdownLine[] = [
    {
      id: 'base-flavor',
      label: `Base Flavor · ${baseFlavor.name}`,
      detail: `${weightKg} kg × ₹${baseFlavor.ratePerKg.toLocaleString('en-IN')}/kg`,
      amount: baseAmount,
    },
  ];

  if (tierFee > 0) {
    lines.push({
      id: 'tier-structure',
      label: `${tiers}-Tier Structural Build`,
      detail: 'Support dowels & stacking',
      amount: tierFee,
    });
  }
  if (shapeFee > 0) {
    lines.push({
      id: 'shape-charge',
      label: `Custom Silhouette (${shape})`,
      amount: shapeFee,
    });
  }
  if (finishFee > 0) {
    lines.push({
      id: 'finish-charge',
      label: `Finish · ${surfaceFinish}`,
      amount: finishFee,
    });
  }
  if (dripFee > 0) {
    lines.push({
      id: 'drip-charge',
      label: `Drip · ${dripStyle}`,
      detail: dripPlacement,
      amount: dripFee,
    });
  }
  if (toppingsFee > 0) {
    lines.push({
      id: 'toppings-charge',
      label: '3D Garnishes & Toppings',
      detail: toppingDetails.slice(0, 4).join(', ') + (toppingDetails.length > 4 ? ` +${toppingDetails.length - 4} more` : ''),
      amount: toppingsFee,
    });
  }
  if (crownFee > 0) {
    lines.push({
      id: 'crown-charge',
      label: `Topper · ${crownLabel}`,
      amount: crownFee,
    });
  }
  if (plaqueFee > 0) {
    lines.push({
      id: 'plaque-charge',
      label: 'Custom Name Plaque',
      amount: plaqueFee,
    });
  }
  if (ediblePhotoFee > 0) {
    lines.push({
      id: 'edible-photo',
      label: 'Edible Photo Print',
      amount: ediblePhotoFee,
    });
  }

  const total =
    baseAmount +
    tierFee +
    shapeFee +
    finishFee +
    dripFee +
    toppingsFee +
    crownFee +
    plaqueFee +
    ediblePhotoFee;

  return {
    total,
    lines,
    baseFlavor,
    baseAmount,
    tierFee,
    shapeFee,
    finishFee,
    dripFee,
    toppingsFee,
    crownFee,
    plaqueFee,
    ediblePhotoFee,
    isSignatureMode: false,
    signatureBasePrice: 0,
    signatureExtrasTotal: 0,
    weightUpgradeFee: 0,
    flavorUpgradeFee: 0,
  };
}
