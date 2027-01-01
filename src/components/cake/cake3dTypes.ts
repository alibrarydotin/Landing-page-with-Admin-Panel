export type CakeShape3D = 'Round' | 'Heart' | 'Square' | 'Hexagon';
export type CakeInscriptionStyle3D = 'Royal Script' | 'Classic Serif' | 'Modern Clean';

export type ToppingKind =
  | 'roses'
  | 'macarons'
  | 'gold-leaf'
  | 'butterflies'
  | 'berries'
  | 'ferrero'
  | 'sugar-pearls'
  | 'choco-shards'
  | 'lollipops';

export type ToppingSizePreset = 'S' | 'M' | 'L';

export const TOPPING_SCALE_MAP: Record<ToppingSizePreset, number> = {
  S: 0.76,
  M: 1.0,
  L: 1.32,
};

export type SurfaceFinishPro =
  | 'Smooth Royal Fondant'
  | 'Rustic Buttercream Swirls'
  | 'Cream Swirl Rosettes'
  | 'Glossy Mirror Glaze'
  | 'Velvet Matte Cocoa'
  | 'Artisanal Marble Ombre'
  | 'Pearlescent Shimmer';

export type PipingBorderPro =
  | 'None'
  | 'Pearl Beading'
  | 'Shell Border'
  | 'Twisted Gold Rope'
  | 'Ruffle Trim';

export type SideWrapStyle =
  | 'clean'
  | 'gold-leaf-wrap'
  | 'satin-ribbon-bow'
  | 'quilted-gold-studs';

export type CrownTopperKind =
  | 'none'
  | 'royal-crown'
  | 'calligraphy-birthday'
  | 'calligraphy-anniversary'
  | 'number-candles'
  | 'rose-bouquet'
  | 'photo-frame';

export type EdiblePhotoPlacement =
  | 'none'
  | 'top-circle'
  | 'top-rect'
  | 'front-plaque';

export type CakeDripPlacement3D =
  | 'None'
  | 'Top Tier Only'
  | 'Bottom Tier Only'
  | 'All Tiers';

export type CakeDripStyle3D =
  | 'Classic Glossy'
  | 'Thick Ganache'
  | 'Metallic Ribbon';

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
  angle: number; // radians around tier
  radiusFrac: number; // 0..1
  yaw: number;
  scale: number;
  sizePreset: ToppingSizePreset;
  addedAtMs: number;
  /** Exact surface raycast coordinates in cakeRoot space (used for Tap-to-Place Anywhere on top or side walls) */
  localPos?: [number, number, number];
  normal?: [number, number, number];
  isSideWall?: boolean;
}

export interface SurfacePlacementHit {
  localPos: [number, number, number];
  normal: [number, number, number];
  tierIndex: number;
  isSideWall: boolean;
  angle: number;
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
  pipingColorHex: string;
  dripPlacement: CakeDripPlacement3D;
  dripStyle: CakeDripStyle3D;
  topBorderStyle: PipingBorderPro;
  bottomBorderStyle: PipingBorderPro;
  surfaceFinish: SurfaceFinishPro;
  sideWrap: SideWrapStyle;
  crownTopper: CrownTopperKind;
  candleNumber: number;
  ediblePhotoUrl: string;
  ediblePhotoPlacement: EdiblePhotoPlacement;
  inscriptionText: string;
  inscriptionStyle: CakeInscriptionStyle3D;
  spongeColorHex: string;
  fillingColorHex: string;
  spongeLabel: string;
  fillingLabel: string;
  toppings: PlacedTopping3D[];
  sliceOpen: boolean;
  tapToPlaceActive: boolean;
}

export const SIGNATURE_PALETTES_3D: SignaturePalette3D[] = [
  {
    id: 'ivory-gold',
    label: 'Ivory & Gold',
    frost: '#F8F2E6',
    accent: '#D4AF37',
    piping: '#F3E8D2',
    swatchDesc: 'Warm ivory buttercream with 24K gold leaf',
  },
  {
    id: 'sapphire-royale',
    label: 'Sapphire Royale',
    frost: '#EDF3FC',
    accent: '#1D4ED8',
    piping: '#D4AF37',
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
    piping: '#D4AF37',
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

export const SURFACE_FINISH_PRO_OPTIONS: Array<{
  id: SurfaceFinishPro;
  shortLabel: string;
  desc: string;
}> = [
  { id: 'Smooth Royal Fondant', shortLabel: 'Royal Fondant', desc: 'Satin-matte sugar paste' },
  { id: 'Rustic Buttercream Swirls', shortLabel: 'Whipped Buttercream', desc: 'Horizontal spatula ridges' },
  { id: 'Cream Swirl Rosettes', shortLabel: 'Cream Swirl Rosette', desc: 'Sculpted piped cream waves' },
  { id: 'Glossy Mirror Glaze', shortLabel: 'Mirror / Ganache Glaze', desc: 'Ultra-glossy wet studio shine' },
  { id: 'Velvet Matte Cocoa', shortLabel: 'Velvet Cocoa / Suede', desc: 'Grainy matte airbrush spray' },
  { id: 'Artisanal Marble Ombre', shortLabel: 'Marble / Ombre Blend', desc: 'Two-tone swirled gradient' },
];

export const PIPING_BORDER_PRO_OPTIONS: Array<{
  id: PipingBorderPro;
  label: string;
}> = [
  { id: 'None', label: 'None' },
  { id: 'Pearl Beading', label: 'Royal Pearls' },
  { id: 'Shell Border', label: 'Classic Shells' },
  { id: 'Twisted Gold Rope', label: 'Twisted Rope' },
  { id: 'Ruffle Trim', label: 'Ruffled Cream' },
];

export const SIDE_WRAP_OPTIONS: Array<{
  id: SideWrapStyle;
  label: string;
  shortDesc: string;
}> = [
  { id: 'clean', label: 'Clean Minimal', shortDesc: 'Pure frosting finish' },
  { id: 'gold-leaf-wrap', label: '24K Gold Wrap', shortDesc: 'Shimmering foil bands' },
  { id: 'satin-ribbon-bow', label: 'Ribbon & 3D Bow', shortDesc: 'Luxe sash with bow' },
  { id: 'quilted-gold-studs', label: 'Quilted & Studs', shortDesc: 'Diamond tuck + gold pearls' },
];

export const CROWN_TOPPER_OPTIONS: Array<{
  id: CrownTopperKind;
  label: string;
  price: number;
}> = [
  { id: 'none', label: 'None', price: 0 },
  { id: 'royal-crown', label: 'Royal Golden Crown', price: 240 },
  { id: 'calligraphy-birthday', label: 'Gold "Happy Birthday"', price: 150 },
  { id: 'calligraphy-anniversary', label: 'Gold "Happy Anniversary"', price: 160 },
  { id: 'number-candles', label: 'Number Candles (0–99)', price: 90 },
  { id: 'rose-bouquet', label: 'Cascading Rose Bouquet', price: 280 },
  { id: 'photo-frame', label: 'Edible Photo Frame', price: 190 },
];

export const TOPPING_CATALOG_3D: ToppingCatalogItem[] = [
  {
    id: 'roses',
    label: 'Kannauj Roses',
    shortLabel: 'Roses',
    price: 130,
    swatch: '#A5374F',
    accent: '#3F6A4A',
    description: 'Layered velvet rose petals & mint leaves',
  },
  {
    id: 'macarons',
    label: 'French Macarons',
    shortLabel: 'Macarons',
    price: 140,
    swatch: '#E8A8B8',
    accent: '#FAF0E6',
    description: 'Domed almond shells with ruffled feet',
  },
  {
    id: 'gold-leaf',
    label: '24K Gold Leaf',
    shortLabel: 'Gold Leaf',
    price: 120,
    swatch: '#D4AF37',
    accent: '#F7E08B',
    description: 'Hand-torn edible gold foil sheets',
  },
  {
    id: 'butterflies',
    label: 'Wafer Butterflies',
    shortLabel: 'Butterflies',
    price: 85,
    swatch: '#F3D2D9',
    accent: '#C98A1A',
    description: 'Veined gold-edged wafer butterflies',
  },
  {
    id: 'berries',
    label: 'Fresh Berries',
    shortLabel: 'Berries',
    price: 110,
    swatch: '#B8293D',
    accent: '#2D5F3C',
    description: 'Seeded strawberries & blueberries',
  },
  {
    id: 'ferrero',
    label: 'Ferrero Chocolates',
    shortLabel: 'Ferrero',
    price: 160,
    swatch: '#7B4A23',
    accent: '#E0B44A',
    description: 'Gold-wrapped hazelnut truffles',
  },
  {
    id: 'sugar-pearls',
    label: 'Sugar Pearls',
    shortLabel: 'Pearls',
    price: 65,
    swatch: '#F5EBDC',
    accent: '#D4AF37',
    description: 'Lustre champagne dragee clusters',
  },
  {
    id: 'choco-shards',
    label: 'Chocolate Curls',
    shortLabel: 'Choco Curls',
    price: 95,
    swatch: '#3B1E12',
    accent: '#8B5A3C',
    description: 'Hand-rolled dark couverture bark curls',
  },
  {
    id: 'lollipops',
    label: 'Swirl Lollipops',
    shortLabel: 'Lollipops',
    price: 105,
    swatch: '#C62839',
    accent: '#FFF6E8',
    description: 'Glossy striped spiral candy pops',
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
  if (
    n.includes('chocolate') ||
    n.includes('truffle') ||
    n.includes('valrhona') ||
    n.includes('cocoa') ||
    n.includes('fudge') ||
    n.includes('belgian')
  )
    return '#4A2618';
  if (n.includes('pistachio') || n.includes('pista')) return '#B7C992';
  if (n.includes('matcha')) return '#94AE68';
  if (n.includes('coffee') || n.includes('espresso') || n.includes('mocha'))
    return '#6E462C';
  if (
    n.includes('butterscotch') ||
    n.includes('caramel') ||
    n.includes('lotus') ||
    n.includes('biscoff')
  )
    return '#D7A366';
  if (n.includes('strawberry') || n.includes('berry') || n.includes('rose'))
    return '#E59AA8';
  if (n.includes('blueberry')) return '#988EC0';
  return '#EED097';
}

export function inferFillingColor(name = ''): string {
  const n = name.toLowerCase();
  if (
    n.includes('ganache') ||
    n.includes('chocolate') ||
    n.includes('callebaut') ||
    n.includes('nutella') ||
    n.includes('truffle') ||
    n.includes('hazelnut')
  )
    return '#33170D';
  if (
    n.includes('caramel') ||
    n.includes('biscoff') ||
    n.includes('lotus') ||
    n.includes('praline') ||
    n.includes('butterscotch')
  )
    return '#BA7536';
  if (
    n.includes('strawberry') ||
    n.includes('raspberry') ||
    n.includes('compote') ||
    n.includes('berry') ||
    n.includes('rose')
  )
    return '#C0445B';
  if (n.includes('mango') || n.includes('passion')) return '#E5A32E';
  if (n.includes('pistachio') || n.includes('pista')) return '#89AA69';
  if (n.includes('blueberry')) return '#6E4C8E';
  return '#FFF6E8';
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
      { radius: 1.72, height: 0.92 },
      { radius: 1.24, height: 0.90 },
      { radius: 0.80, height: 0.84 },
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
