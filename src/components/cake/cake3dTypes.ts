import type {
  CakeBottomBorderStyle,
  CakeDripPlacement,
  CakeDripStyle,
  CakeSideTexture,
  CakeSurfaceFinish,
  CakeTopBorderStyle,
} from '../../utils/customerCakeStorage';

export type CakeShape3D = 'Round' | 'Heart' | 'Square' | 'Hexagon';
export type CakeInscriptionStyle3D = 'Royal Script' | 'Classic Serif' | 'Modern Clean';

export type ToppingKind =
  | 'gold-leaf'
  | 'berries'
  | 'macarons'
  | 'roses'
  | 'choco-shards'
  | 'butterflies'
  | 'sprinkles';

export interface ToppingCatalogItem {
  id: ToppingKind;
  label: string;
  shortLabel: string;
  price: number;
  swatch: string;
  accent: string;
  description: string;
}

export interface PlacedTopping3D {
  instanceId: string;
  kind: ToppingKind;
  label: string;
  tierIndex: number; // 0 = bottom, top = tiers-1
  angle: number; // radians around tier top
  radiusFrac: number; // 0..0.78 of tier radius
  yaw: number;
  scale: number;
  addedAtMs: number;
}

export interface SignaturePalette3D {
  id: string;
  label: string;
  frost: string;
  accent: string;
  piping: string;
  swatchDesc: string;
}

export interface Cake3DConfig {
  shape: CakeShape3D;
  tiers: 1 | 2 | 3;
  weightKg: number;
  frostingColorHex: string;
  accentColorHex: string;
  topAccentColorHex: string;
  bottomAccentColorHex: string;
  dripPlacement: CakeDripPlacement;
  dripStyle: CakeDripStyle;
  topBorderStyle: CakeTopBorderStyle;
  bottomBorderStyle: CakeBottomBorderStyle;
  sideTexture: CakeSideTexture;
  surfaceFinish: CakeSurfaceFinish;
  inscriptionText: string;
  inscriptionStyle: CakeInscriptionStyle3D;
  spongeColorHex: string;
  fillingColorHex: string;
  spongeLabel: string;
  fillingLabel: string;
  toppings: PlacedTopping3D[];
  sliceOpen: boolean;
}

export const SIGNATURE_PALETTES_3D: SignaturePalette3D[] = [
  {
    id: 'ivory-gold',
    label: 'Ivory & Gold',
    frost: '#FAF0E6',
    accent: '#C98A1A',
    piping: '#D4AF37',
    swatchDesc: 'Classic royal ivory with metallic gold',
  },
  {
    id: 'sapphire-royale',
    label: 'Sapphire Royale',
    frost: '#EDF3FC',
    accent: '#1D4ED8',
    piping: '#C9A227',
    swatchDesc: 'Porcelain blue-white with sapphire drip',
  },
  {
    id: 'damask-rose',
    label: 'Damask Rose',
    frost: '#F5CAD3',
    accent: '#A5374F',
    piping: '#FFF4F6',
    swatchDesc: 'Blush petal frosting with ruby accent',
  },
  {
    id: 'belgian-noir',
    label: 'Belgian Noir',
    frost: '#381C13',
    accent: '#D8A133',
    piping: '#5A3122',
    swatchDesc: 'Dark couverture chocolate with gold trim',
  },
  {
    id: 'pistachio-mint',
    label: 'Pistachio Mint',
    frost: '#DCE5C8',
    accent: '#236B46',
    piping: '#FAF4E8',
    swatchDesc: 'Roasted pistachio cream with emerald drip',
  },
  {
    id: 'lotus-caramel',
    label: 'Lotus Caramel',
    frost: '#E8C38E',
    accent: '#5B2B14',
    piping: '#FFF0D6',
    swatchDesc: 'Biscoff caramel buttercream with dark cocoa',
  },
];

export const TOPPING_CATALOG_3D: ToppingCatalogItem[] = [
  {
    id: 'gold-leaf',
    label: '24K Gold Leaf',
    shortLabel: 'Gold Leaf',
    price: 120,
    swatch: '#D4AF37',
    accent: '#F7E08B',
    description: 'Hand-applied edible gold foil ribbons',
  },
  {
    id: 'berries',
    label: 'Fresh Berries',
    shortLabel: 'Berries',
    price: 110,
    swatch: '#B8293D',
    accent: '#2D5F3C',
    description: 'Strawberry halves & plump blueberries',
  },
  {
    id: 'macarons',
    label: 'French Macarons',
    shortLabel: 'Macarons',
    price: 140,
    swatch: '#E8A8B8',
    accent: '#FAF0E6',
    description: 'Crisp almond shells with buttercream ring',
  },
  {
    id: 'roses',
    label: 'Kannauj Roses',
    shortLabel: 'Roses',
    price: 130,
    swatch: '#A5374F',
    accent: '#3F6A4A',
    description: 'Fragrant layered rose rosettes & leaves',
  },
  {
    id: 'choco-shards',
    label: 'Chocolate Shards',
    shortLabel: 'Choco Shards',
    price: 90,
    swatch: '#3D1E13',
    accent: '#C98A1A',
    description: 'Tempered dark chocolate sails with gold edge',
  },
  {
    id: 'butterflies',
    label: 'Wafer Butterflies',
    shortLabel: 'Butterflies',
    price: 85,
    swatch: '#F3D2D9',
    accent: '#C98A1A',
    description: 'Delicate edible wafer paper butterflies',
  },
  {
    id: 'sprinkles',
    label: 'Sprinkles',
    shortLabel: 'Sprinkles',
    price: 55,
    swatch: '#E69B3A',
    accent: '#C94D6B',
    description: 'Metallic gold dragees & festive confetti',
  },
];

export const TOPPING_MAP_3D: Record<ToppingKind, ToppingCatalogItem> =
  TOPPING_CATALOG_3D.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<ToppingKind, ToppingCatalogItem>
  );

export function inferSpongeColor(name = ''): string {
  const n = name.toLowerCase();
  if (n.includes('red velvet') || n.includes('velvet')) return '#8E202B';
  if (n.includes('chocolate') || n.includes('truffle') || n.includes('valrhona') || n.includes('cocoa') || n.includes('fudge') || n.includes('belgian')) return '#4A2618';
  if (n.includes('pistachio') || n.includes('pista')) return '#B7C992';
  if (n.includes('matcha')) return '#94AE68';
  if (n.includes('coffee') || n.includes('espresso') || n.includes('mocha')) return '#6E462C';
  if (n.includes('butterscotch') || n.includes('caramel') || n.includes('lotus') || n.includes('biscoff')) return '#D7A366';
  if (n.includes('strawberry') || n.includes('berry') || n.includes('rose')) return '#E59AA8';
  if (n.includes('blueberry')) return '#988EC0';
  return '#EED097'; // Classic Madagascar vanilla sponge
}

export function inferFillingColor(name = ''): string {
  const n = name.toLowerCase();
  if (n.includes('ganache') || n.includes('chocolate') || n.includes('callebaut') || n.includes('nutella') || n.includes('truffle') || n.includes('hazelnut')) return '#33170D';
  if (n.includes('caramel') || n.includes('biscoff') || n.includes('lotus') || n.includes('praline') || n.includes('butterscotch')) return '#BA7536';
  if (n.includes('strawberry') || n.includes('raspberry') || n.includes('compote') || n.includes('berry') || n.includes('rose')) return '#C0445B';
  if (n.includes('mango') || n.includes('passion')) return '#E5A32E';
  if (n.includes('pistachio') || n.includes('pista')) return '#89AA69';
  if (n.includes('blueberry')) return '#6E4C8E';
  return '#FFF6E8'; // Mascarpone / cream cheese filling
}

export function getTierMetrics(tiers: 1 | 2 | 3, weightKg: number) {
  const scaleFactor = 0.86 + Math.min(weightKg, 5) * 0.055;
  const defs: Record<1 | 2 | 3, Array<{ radius: number; height: number }>> = {
    1: [{ radius: 1.48, height: 1.02 }],
    2: [
      { radius: 1.54, height: 0.96 },
      { radius: 1.08, height: 0.88 },
    ],
    3: [
      { radius: 1.62, height: 0.90 },
      { radius: 1.22, height: 0.84 },
      { radius: 0.84, height: 0.78 },
    ],
  };

  let cursorY = 0;
  return defs[tiers].map((t, index) => {
    const radius = t.radius * scaleFactor;
    const height = t.height * (0.94 + Math.min(weightKg, 5) * 0.025);
    const yBase = cursorY;
    cursorY += height;
    return { index, radius, height, yBase, yTop: cursorY };
  });
}
