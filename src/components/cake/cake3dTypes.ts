export type CakeShape3D = 'Round' | 'Heart' | 'Square' | 'Hexagon';
export type CakeInscriptionStyle3D = 'Royal Script' | 'Classic Serif' | 'Modern Clean';
export type CameraAnglePreset = 'front' | 'top' | 'hero';

export type ToppingKind =
  | 'roses'
  | 'macarons'
  | 'gold-leaf'
  | 'butterflies'
  | 'berries'
  | 'ferrero'
  | 'oreo'
  | 'kitkat'
  | 'choco-shards'
  | 'lollipops'
  | 'sugar-pearls'
  | 'orchids'
  | 'golden-hearts'
  | 'popcorn'
  | 'sparkle-stars';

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
  | 'Rustic Naked Crumb'
  | 'Horizontal Comb Stripes'
  | 'Crushed Pistachio Coat'
  | 'Pearlescent Shimmer';

export type PipingBorderPro =
  | 'None'
  | 'Pearl Beading'
  | 'Shell Border'
  | 'Twisted Gold Rope'
  | 'Ruffle Trim'
  | 'Star Drop'
  | 'Braided Crown';

export type SideWrapStyle =
  | 'clean'
  | 'gold-leaf-wrap'
  | 'quilted-gold-studs'
  | 'satin-ribbon-bow'
  | 'floral-lace'
  | 'choco-fence'
  | 'brush-strokes'
  | 'wafer-ruffles';

export type SideWrapPlacement = 'All Tiers' | 'Bottom Only' | 'Middle Only' | 'Top Only';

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
  | 'Middle Tier Only'
  | 'Bottom Tier Only'
  | 'Alternating Tiers'
  | 'All Tiers';

export type CakeDripStyle3D =
  | 'Classic Glossy'
  | 'Thick Ganache'
  | 'Metallic Ribbon'
  | 'Rose Gold Metallic'
  | 'Salted Caramel'
  | 'Strawberry Pink Glaze'
  | 'White Chocolate Snow'
  | 'Rainbow Pastel Drip';

export type DripLengthPreset = 'Short' | 'Medium' | 'Long';
export type DripThicknessPreset = 'Fine' | 'Medium' | 'Thick';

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
  topPipingColorHex?: string;
  bottomPipingColorHex?: string;
  dripPlacement: CakeDripPlacement3D;
  dripStyle: CakeDripStyle3D;
  dripLength?: DripLengthPreset;
  dripThickness?: DripThicknessPreset;
  topBorderStyle: PipingBorderPro;
  bottomBorderStyle: PipingBorderPro;
  surfaceFinish: SurfaceFinishPro;
  sideWrap: SideWrapStyle;
  sideWrapPlacement?: SideWrapPlacement;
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
  selectedToppingId?: string | null;
  sliceOpen: boolean;
  tapToPlaceActive: boolean;
}

export interface SmartCakeTheme {
  id: string;
  name: string;
  tiers: 1 | 2 | 3;
  shape: CakeShape3D;
  frostingColorHex: string;
  accentColorHex: string;
  topPipingColorHex: string;
  bottomPipingColorHex: string;
  surfaceFinish: SurfaceFinishPro;
  dripPlacement: CakeDripPlacement3D;
  dripStyle: CakeDripStyle3D;
  dripLength: DripLengthPreset;
  dripThickness: DripThicknessPreset;
  topBorderStyle: PipingBorderPro;
  bottomBorderStyle: PipingBorderPro;
  sideWrap: SideWrapStyle;
  sideWrapPlacement: SideWrapPlacement;
  crownTopper: CrownTopperKind;
  garnishes: Array<{ kind: ToppingKind; tierIndex: number; count: number; size: ToppingSizePreset }>;
  inscriptionText: string;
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
  { id: 'Rustic Buttercream Swirls', shortLabel: 'Whipped Buttercream', desc: 'Spatula cream ridges' },
  { id: 'Cream Swirl Rosettes', shortLabel: 'Swirl Rosette', desc: 'Piped spiral cream waves' },
  { id: 'Glossy Mirror Glaze', shortLabel: 'Mirror Glaze', desc: 'Wet reflective ganache' },
  { id: 'Velvet Matte Cocoa', shortLabel: 'Velvet Suede', desc: 'Fine airbrush cocoa coat' },
  { id: 'Artisanal Marble Ombre', shortLabel: 'Marble / Ombre', desc: 'Two-tone swirled blend' },
  { id: 'Rustic Naked Crumb', shortLabel: 'Naked Crumb', desc: 'Semi-naked sponge peek' },
  { id: 'Horizontal Comb Stripes', shortLabel: 'Comb Stripes', desc: 'Crisp ribbed horizontal' },
  { id: 'Crushed Pistachio Coat', shortLabel: 'Pistachio Coat', desc: 'Roasted green nut crumb' },
  { id: 'Pearlescent Shimmer', shortLabel: 'Champagne Shimmer', desc: 'Metallic mica lustre' },
];

export const PIPING_BORDER_PRO_OPTIONS: Array<{
  id: PipingBorderPro;
  label: string;
}> = [
  { id: 'None', label: 'None' },
  { id: 'Pearl Beading', label: 'Pearl Beads' },
  { id: 'Shell Border', label: 'Classic Shell' },
  { id: 'Twisted Gold Rope', label: 'Twisted Rope' },
  { id: 'Ruffle Trim', label: 'Ruffled Ribbon' },
  { id: 'Star Drop', label: 'Star Drop' },
  { id: 'Braided Crown', label: 'Braided Crown' },
];

export const SIDE_WRAP_OPTIONS: Array<{
  id: SideWrapStyle;
  label: string;
  shortDesc: string;
}> = [
  { id: 'clean', label: 'None', shortDesc: 'Pure frosting wall' },
  { id: 'gold-leaf-wrap', label: '24K Gold Foil', shortDesc: 'Hand-torn foil clusters' },
  { id: 'quilted-gold-studs', label: 'Quilted & Pearls', shortDesc: 'Diamond tuck + studs' },
  { id: 'satin-ribbon-bow', label: 'Ribbon & Bow', shortDesc: 'Satin sash with 3D bow' },
  { id: 'floral-lace', label: 'Floral Lace', shortDesc: 'Edible filigree lace band' },
  { id: 'choco-fence', label: 'Choco Fence', shortDesc: 'Couverture collar panels' },
  { id: 'brush-strokes', label: 'Brush Strokes', shortDesc: 'Feathered buttercream arcs' },
  { id: 'wafer-ruffles', label: 'Wafer Ruffles', shortDesc: 'Pleated wafer-paper tiers' },
];

export const SIDE_WRAP_PLACEMENT_OPTIONS: Array<{
  id: SideWrapPlacement;
  label: string;
}> = [
  { id: 'All Tiers', label: 'All Tiers' },
  { id: 'Bottom Only', label: 'Bottom' },
  { id: 'Middle Only', label: 'Middle' },
  { id: 'Top Only', label: 'Top' },
];

export const DRIP_PLACEMENT_PRO_OPTIONS: Array<{
  id: CakeDripPlacement3D;
  label: string;
}> = [
  { id: 'None', label: 'None' },
  { id: 'Top Tier Only', label: 'Top Only' },
  { id: 'Middle Tier Only', label: 'Middle' },
  { id: 'Bottom Tier Only', label: 'Bottom' },
  { id: 'Alternating Tiers', label: 'Alternating' },
  { id: 'All Tiers', label: 'All Cascade' },
];

export const DRIP_STYLE_PRO_OPTIONS: Array<{
  id: CakeDripStyle3D;
  label: string;
  swatch: string;
  metallic?: boolean;
}> = [
  { id: 'Classic Glossy', label: 'Dark Ganache', swatch: '#2B140C' },
  { id: 'Thick Ganache', label: 'Thick Choco', swatch: '#4B2412' },
  { id: 'Metallic Ribbon', label: '24K Gold', swatch: '#D4AF37', metallic: true },
  { id: 'Rose Gold Metallic', label: 'Rose Gold', swatch: '#E09F87', metallic: true },
  { id: 'Salted Caramel', label: 'Salted Caramel', swatch: '#B86E2E' },
  { id: 'Strawberry Pink Glaze', label: 'Strawberry Glaze', swatch: '#E86A8C' },
  { id: 'White Chocolate Snow', label: 'White Choco', swatch: '#FAF3E6' },
  { id: 'Rainbow Pastel Drip', label: 'Rainbow Pastel', swatch: 'conic-gradient(#F7A8B8,#FFD59E,#FFF1A8,#A8E6CF,#A0D2EB,#D5B3FF)' },
];

export const DRIP_LENGTH_OPTIONS: DripLengthPreset[] = ['Short', 'Medium', 'Long'];
export const DRIP_THICKNESS_OPTIONS: DripThicknessPreset[] = ['Fine', 'Medium', 'Thick'];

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
    shortLabel: 'Gold',
    price: 120,
    swatch: '#D4AF37',
    accent: '#F7E08B',
    description: 'Hand-torn edible gold foil sheets',
  },
  {
    id: 'butterflies',
    label: 'Wafer Butterflies',
    shortLabel: 'Butterfly',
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
    label: 'Ferrero Truffles',
    shortLabel: 'Ferrero',
    price: 160,
    swatch: '#7B4A23',
    accent: '#E0B44A',
    description: 'Gold-wrapped hazelnut truffles',
  },
  {
    id: 'oreo',
    label: 'Oreo Halves',
    shortLabel: 'Oreo',
    price: 75,
    swatch: '#231F20',
    accent: '#F5F2EC',
    description: 'Embossed cocoa cookie halves with cream',
  },
  {
    id: 'kitkat',
    label: 'KitKat Bars',
    shortLabel: 'KitKat',
    price: 85,
    swatch: '#6B3418',
    accent: '#B82628',
    description: 'Crisp wafer-layered chocolate fingers',
  },
  {
    id: 'choco-shards',
    label: 'Choco Bark Curls',
    shortLabel: 'Curls',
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
    id: 'orchids',
    label: 'Edible Orchids',
    shortLabel: 'Orchids',
    price: 135,
    swatch: '#9B4B8B',
    accent: '#F6E8F4',
    description: 'Delicate violet-white sugar orchids',
  },
  {
    id: 'golden-hearts',
    label: 'Golden Hearts',
    shortLabel: 'Hearts',
    price: 90,
    swatch: '#D4AF37',
    accent: '#F7E08B',
    description: 'Sculpted 24K brushed gold heart charms',
  },
  {
    id: 'popcorn',
    label: 'Caramel Popcorn',
    shortLabel: 'Popcorn',
    price: 80,
    swatch: '#C98A32',
    accent: '#F5D68E',
    description: 'Golden glazed salted caramel popcorn puffs',
  },
  {
    id: 'sparkle-stars',
    label: 'Sparkle Stars',
    shortLabel: 'Stars',
    price: 70,
    swatch: '#E3B958',
    accent: '#FFF6DA',
    description: 'Metallic gold & pearl celebration stars',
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

export const SMART_CAKE_THEMES: SmartCakeTheme[] = [
  {
    id: 'royal-mughal-gold',
    name: 'Royal Mughal Gold',
    tiers: 3,
    shape: 'Round',
    frostingColorHex: '#F8F2E6',
    accentColorHex: '#D4AF37',
    topPipingColorHex: '#D4AF37',
    bottomPipingColorHex: '#F3E8D2',
    surfaceFinish: 'Pearlescent Shimmer',
    dripPlacement: 'Alternating Tiers',
    dripStyle: 'Metallic Ribbon',
    dripLength: 'Medium',
    dripThickness: 'Medium',
    topBorderStyle: 'Braided Crown',
    bottomBorderStyle: 'Pearl Beading',
    sideWrap: 'quilted-gold-studs',
    sideWrapPlacement: 'All Tiers',
    crownTopper: 'royal-crown',
    garnishes: [
      { kind: 'roses', tierIndex: 2, count: 3, size: 'M' },
      { kind: 'gold-leaf', tierIndex: 1, count: 4, size: 'S' },
      { kind: 'sugar-pearls', tierIndex: 0, count: 4, size: 'S' },
    ],
    inscriptionText: 'Royal Celebration',
  },
  {
    id: 'berry-velvet-dream',
    name: 'Berry Velvet Dream',
    tiers: 2,
    shape: 'Heart',
    frostingColorHex: '#F7D4DC',
    accentColorHex: '#A5374F',
    topPipingColorHex: '#FFF4F6',
    bottomPipingColorHex: '#E09F87',
    surfaceFinish: 'Cream Swirl Rosettes',
    dripPlacement: 'Top Tier Only',
    dripStyle: 'Strawberry Pink Glaze',
    dripLength: 'Long',
    dripThickness: 'Medium',
    topBorderStyle: 'Star Drop',
    bottomBorderStyle: 'Ruffle Trim',
    sideWrap: 'floral-lace',
    sideWrapPlacement: 'Bottom Only',
    crownTopper: 'rose-bouquet',
    garnishes: [
      { kind: 'berries', tierIndex: 1, count: 4, size: 'M' },
      { kind: 'macarons', tierIndex: 0, count: 4, size: 'M' },
      { kind: 'golden-hearts', tierIndex: 1, count: 2, size: 'S' },
    ],
    inscriptionText: 'Sweetest Love',
  },
  {
    id: 'lotus-biscoff-crunch',
    name: 'Lotus Biscoff Crunch',
    tiers: 2,
    shape: 'Round',
    frostingColorHex: '#E8C696',
    accentColorHex: '#5B2B14',
    topPipingColorHex: '#FFF0D6',
    bottomPipingColorHex: '#B86E2E',
    surfaceFinish: 'Horizontal Comb Stripes',
    dripPlacement: 'All Tiers',
    dripStyle: 'Salted Caramel',
    dripLength: 'Long',
    dripThickness: 'Thick',
    topBorderStyle: 'Shell Border',
    bottomBorderStyle: 'Twisted Gold Rope',
    sideWrap: 'choco-fence',
    sideWrapPlacement: 'Bottom Only',
    crownTopper: 'calligraphy-birthday',
    garnishes: [
      { kind: 'ferrero', tierIndex: 1, count: 4, size: 'M' },
      { kind: 'popcorn', tierIndex: 1, count: 3, size: 'M' },
      { kind: 'kitkat', tierIndex: 0, count: 3, size: 'M' },
      { kind: 'choco-shards', tierIndex: 0, count: 2, size: 'S' },
    ],
    inscriptionText: 'Happy Birthday!',
  },
  {
    id: 'pastel-butterfly-garden',
    name: 'Pastel Butterfly Garden',
    tiers: 3,
    shape: 'Round',
    frostingColorHex: '#F3ECF8',
    accentColorHex: '#E09F87',
    topPipingColorHex: '#FAF4FF',
    bottomPipingColorHex: '#E09F87',
    surfaceFinish: 'Artisanal Marble Ombre',
    dripPlacement: 'Top Tier Only',
    dripStyle: 'Rainbow Pastel Drip',
    dripLength: 'Medium',
    dripThickness: 'Fine',
    topBorderStyle: 'Ruffle Trim',
    bottomBorderStyle: 'Pearl Beading',
    sideWrap: 'wafer-ruffles',
    sideWrapPlacement: 'Bottom Only',
    crownTopper: 'none',
    garnishes: [
      { kind: 'butterflies', tierIndex: 2, count: 3, size: 'M' },
      { kind: 'orchids', tierIndex: 1, count: 4, size: 'M' },
      { kind: 'macarons', tierIndex: 0, count: 3, size: 'M' },
      { kind: 'sparkle-stars', tierIndex: 2, count: 3, size: 'S' },
    ],
    inscriptionText: 'Dream Big!',
  },
  {
    id: 'midnight-ferrero-luxe',
    name: 'Midnight Ferrero Luxe',
    tiers: 2,
    shape: 'Square',
    frostingColorHex: '#331A12',
    accentColorHex: '#2B140C',
    topPipingColorHex: '#D4AF37',
    bottomPipingColorHex: '#D4AF37',
    surfaceFinish: 'Velvet Matte Cocoa',
    dripPlacement: 'All Tiers',
    dripStyle: 'Thick Ganache',
    dripLength: 'Long',
    dripThickness: 'Thick',
    topBorderStyle: 'Twisted Gold Rope',
    bottomBorderStyle: 'Braided Crown',
    sideWrap: 'gold-leaf-wrap',
    sideWrapPlacement: 'All Tiers',
    crownTopper: 'calligraphy-birthday',
    garnishes: [
      { kind: 'ferrero', tierIndex: 1, count: 5, size: 'M' },
      { kind: 'oreo', tierIndex: 0, count: 4, size: 'M' },
      { kind: 'choco-shards', tierIndex: 1, count: 3, size: 'M' },
      { kind: 'gold-leaf', tierIndex: 0, count: 3, size: 'S' },
    ],
    inscriptionText: 'Cheers to You!',
  },
  {
    id: 'pistachio-orchid-royale',
    name: 'Pistachio Orchid Royale',
    tiers: 3,
    shape: 'Hexagon',
    frostingColorHex: '#DCE5C8',
    accentColorHex: '#E09F87',
    topPipingColorHex: '#FAF4E8',
    bottomPipingColorHex: '#D4AF37',
    surfaceFinish: 'Crushed Pistachio Coat',
    dripPlacement: 'Middle Tier Only',
    dripStyle: 'Rose Gold Metallic',
    dripLength: 'Medium',
    dripThickness: 'Medium',
    topBorderStyle: 'Pearl Beading',
    bottomBorderStyle: 'Shell Border',
    sideWrap: 'brush-strokes',
    sideWrapPlacement: 'Top Only',
    crownTopper: 'calligraphy-anniversary',
    garnishes: [
      { kind: 'orchids', tierIndex: 2, count: 4, size: 'M' },
      { kind: 'roses', tierIndex: 1, count: 3, size: 'M' },
      { kind: 'sugar-pearls', tierIndex: 0, count: 3, size: 'S' },
    ],
    inscriptionText: 'Forever Yours',
  },
];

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
