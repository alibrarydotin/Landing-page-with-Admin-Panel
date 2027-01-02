import type {
  CakeDripPlacement3D,
  CakeDripStyle3D,
  CakeShape3D,
  CrownTopperKind,
  PipingBorderPro,
  SideWrapStyle,
  SurfaceFinishPro,
  ToppingKind,
  ToppingSizePreset,
} from '../components/cake/cake3dTypes';
import type { CakeDesignExample, CakeTierWeightRules, MenuItem } from '../types/oms';
import { getMinWeightForTiers, normalizeCakeTierWeightRules } from './cakeWeightRules';

export interface SignatureStarterGarnish {
  kind: ToppingKind;
  tierIndex: number;
  angle: number;
  radiusFrac: number;
  sizePreset: ToppingSizePreset;
  isSideWall?: boolean;
}

export interface SignatureCakePreset {
  id: string;
  sourceKind: 'menu' | 'example';
  sourceMenuItemId?: string;
  title: string;
  occasion: string;
  referenceImageUrl: string;
  basePriceInr: number;
  weightKg: number;
  tiers: 1 | 2 | 3;
  shape: CakeShape3D;
  flavorId: string;
  paletteLabel: string;
  frostingColorHex: string;
  accentColorHex: string;
  pipingColorHex: string;
  surfaceFinish: SurfaceFinishPro;
  dripPlacement: CakeDripPlacement3D;
  dripStyle: CakeDripStyle3D;
  topBorderStyle: PipingBorderPro;
  bottomBorderStyle: PipingBorderPro;
  sideWrap: SideWrapStyle;
  crownTopper: CrownTopperKind;
  defaultInscription: string;
  recommendedBaseId?: string;
  recommendedFillingId?: string;
  recommendedFrostingId?: string;
  recommendedDecorIds?: string[];
  starterGarnishes: SignatureStarterGarnish[];
}

export function isCakeStudioEligible(item: Pick<MenuItem, 'category'>): boolean {
  const c = (item.category || '').toLowerCase();
  return c.includes('cake') || c.includes('pastr');
}

function parseStartingWeightKg(item: MenuItem): number {
  const unit = (item.unitLabel || '').toLowerCase();
  const desc = (item.description || '').toLowerCase();
  const combined = `${unit} ${desc}`;
  if (combined.includes('500g') || combined.includes('0.5')) return 0.5;
  if (combined.includes('1kg') || combined.includes('1 kg') || combined.includes('1.0')) return 1;
  if (combined.includes('1.5')) return 1.5;
  if (combined.includes('2kg') || combined.includes('2 kg')) return 2;
  return 0.5;
}

const MENU_VISUAL_PRESETS: Record<
  string,
  Omit<
    SignatureCakePreset,
    'id' | 'sourceKind' | 'sourceMenuItemId' | 'title' | 'occasion' | 'referenceImageUrl' | 'basePriceInr' | 'weightKg'
  >
> = {
  'berry-ganache-cake': {
    tiers: 1,
    shape: 'Round',
    flavorId: 'belgian-choco-truffle',
    paletteLabel: 'Berry Ganache Noir',
    frostingColorHex: '#331A12',
    accentColorHex: '#A5374F',
    pipingColorHex: '#5B2029',
    surfaceFinish: 'Glossy Mirror Glaze',
    dripPlacement: 'Top Tier Only',
    dripStyle: 'Strawberry Pink Glaze',
    topBorderStyle: 'Pearl Beading',
    bottomBorderStyle: 'Shell Border',
    sideWrap: 'clean',
    crownTopper: 'none',
    defaultInscription: 'Happy Birthday!',
    recommendedBaseId: 'mat-base-valrhona',
    recommendedFillingId: 'mat-fill-callebaut',
    recommendedFrostingId: 'mat-frost-ganache',
    recommendedDecorIds: ['mat-decor-berries'],
    starterGarnishes: [
      { kind: 'berries', tierIndex: 0, angle: 0.4, radiusFrac: 0.55, sizePreset: 'M' },
      { kind: 'berries', tierIndex: 0, angle: 1.9, radiusFrac: 0.52, sizePreset: 'M' },
      { kind: 'berries', tierIndex: 0, angle: 3.4, radiusFrac: 0.55, sizePreset: 'M' },
    ],
  },
  'red-velvet-cream-pastry': {
    tiers: 1,
    shape: 'Round',
    flavorId: 'red-velvet-cream-cheese',
    paletteLabel: 'Crimson Velvet',
    frostingColorHex: '#FFF3F4',
    accentColorHex: '#9E1F34',
    pipingColorHex: '#F3C6CF',
    surfaceFinish: 'Smooth Royal Fondant',
    dripPlacement: 'None',
    dripStyle: 'Strawberry Pink Glaze',
    topBorderStyle: 'Ruffle Trim',
    bottomBorderStyle: 'Pearl Beading',
    sideWrap: 'clean',
    crownTopper: 'none',
    defaultInscription: 'With Love',
    recommendedBaseId: 'mat-base-redvelvet',
    recommendedFrostingId: 'mat-frost-philadelphia',
    starterGarnishes: [
      { kind: 'roses', tierIndex: 0, angle: 0.9, radiusFrac: 0.5, sizePreset: 'S' },
      { kind: 'roses', tierIndex: 0, angle: 4.1, radiusFrac: 0.5, sizePreset: 'S' },
    ],
  },
  'belgian-truffle-cake': {
    tiers: 1,
    shape: 'Round',
    flavorId: 'belgian-choco-truffle',
    paletteLabel: 'Belgian Noir',
    frostingColorHex: '#2E160E',
    accentColorHex: '#D4AF37',
    pipingColorHex: '#4A2416',
    surfaceFinish: 'Glossy Mirror Glaze',
    dripPlacement: 'Top Tier Only',
    dripStyle: 'Thick Ganache',
    topBorderStyle: 'Shell Border',
    bottomBorderStyle: 'Twisted Gold Rope',
    sideWrap: 'clean',
    crownTopper: 'none',
    defaultInscription: 'Happy Birthday!',
    recommendedBaseId: 'mat-base-valrhona',
    recommendedFillingId: 'mat-fill-callebaut',
    recommendedFrostingId: 'mat-frost-ganache',
    starterGarnishes: [
      { kind: 'choco-shards', tierIndex: 0, angle: 0.8, radiusFrac: 0.48, sizePreset: 'M' },
      { kind: 'choco-shards', tierIndex: 0, angle: 2.9, radiusFrac: 0.48, sizePreset: 'M' },
      { kind: 'gold-leaf', tierIndex: 0, angle: 4.8, radiusFrac: 0.4, sizePreset: 'S' },
    ],
  },
  'lotus-biscoff-cheesecake': {
    tiers: 1,
    shape: 'Round',
    flavorId: 'lotus-biscoff',
    paletteLabel: 'Lotus Caramel',
    frostingColorHex: '#E4BA85',
    accentColorHex: '#7D451B',
    pipingColorHex: '#FFF0D6',
    surfaceFinish: 'Horizontal Comb Stripes',
    dripPlacement: 'Top Tier Only',
    dripStyle: 'Salted Caramel',
    topBorderStyle: 'Shell Border',
    bottomBorderStyle: 'Pearl Beading',
    sideWrap: 'clean',
    crownTopper: 'none',
    defaultInscription: 'Celebrate!',
    recommendedFillingId: 'mat-fill-biscoff',
    recommendedFrostingId: 'mat-frost-philadelphia',
    starterGarnishes: [
      { kind: 'choco-shards', tierIndex: 0, angle: 1.2, radiusFrac: 0.48, sizePreset: 'S' },
      { kind: 'sugar-pearls', tierIndex: 0, angle: 3.6, radiusFrac: 0.48, sizePreset: 'S' },
    ],
  },
  'blueberry-cream-cheesecake': {
    tiers: 1,
    shape: 'Round',
    flavorId: 'classic-vanilla',
    paletteLabel: 'Wild Blueberry',
    frostingColorHex: '#F7F3FB',
    accentColorHex: '#4C3D99',
    pipingColorHex: '#D5CEF2',
    surfaceFinish: 'Smooth Royal Fondant',
    dripPlacement: 'None',
    dripStyle: 'White Chocolate Snow',
    topBorderStyle: 'Pearl Beading',
    bottomBorderStyle: 'Pearl Beading',
    sideWrap: 'clean',
    crownTopper: 'none',
    defaultInscription: 'Sweet Moments',
    recommendedBaseId: 'mat-base-vanilla',
    recommendedFrostingId: 'mat-frost-philadelphia',
    starterGarnishes: [
      { kind: 'berries', tierIndex: 0, angle: 0.6, radiusFrac: 0.46, sizePreset: 'S' },
      { kind: 'berries', tierIndex: 0, angle: 2.7, radiusFrac: 0.46, sizePreset: 'S' },
    ],
  },
  'hazelnut-praline-gateau': {
    tiers: 1,
    shape: 'Round',
    flavorId: 'belgian-choco-truffle',
    paletteLabel: 'Gianduja Praline',
    frostingColorHex: '#5A3421',
    accentColorHex: '#C98A32',
    pipingColorHex: '#DEC5AC',
    surfaceFinish: 'Velvet Matte Cocoa',
    dripPlacement: 'Top Tier Only',
    dripStyle: 'Thick Ganache',
    topBorderStyle: 'Twisted Gold Rope',
    bottomBorderStyle: 'Shell Border',
    sideWrap: 'clean',
    crownTopper: 'none',
    defaultInscription: 'Happy Birthday!',
    recommendedBaseId: 'mat-base-valrhona',
    recommendedFillingId: 'mat-fill-hazelnut',
    recommendedFrostingId: 'mat-frost-ganache',
    starterGarnishes: [
      { kind: 'ferrero', tierIndex: 0, angle: 0.5, radiusFrac: 0.48, sizePreset: 'M' },
      { kind: 'ferrero', tierIndex: 0, angle: 2.6, radiusFrac: 0.48, sizePreset: 'M' },
      { kind: 'ferrero', tierIndex: 0, angle: 4.7, radiusFrac: 0.48, sizePreset: 'M' },
    ],
  },
  'fresh-pineapple-cream-cake': {
    tiers: 1,
    shape: 'Round',
    flavorId: 'pineapple-delight',
    paletteLabel: 'Golden Pineapple',
    frostingColorHex: '#FFF8DE',
    accentColorHex: '#D99A1E',
    pipingColorHex: '#F6E4A4',
    surfaceFinish: 'Rustic Buttercream Swirls',
    dripPlacement: 'None',
    dripStyle: 'White Chocolate Snow',
    topBorderStyle: 'Shell Border',
    bottomBorderStyle: 'Pearl Beading',
    sideWrap: 'clean',
    crownTopper: 'none',
    defaultInscription: 'Happy Birthday!',
    recommendedBaseId: 'mat-base-vanilla',
    starterGarnishes: [
      { kind: 'sugar-pearls', tierIndex: 0, angle: 1.0, radiusFrac: 0.5, sizePreset: 'S' },
      { kind: 'sugar-pearls', tierIndex: 0, angle: 3.1, radiusFrac: 0.5, sizePreset: 'S' },
    ],
  },
  'rasmalai-pistachio-fusion-cake': {
    tiers: 1,
    shape: 'Round',
    flavorId: 'royal-kesar-pista',
    paletteLabel: 'Kesar Pista Royale',
    frostingColorHex: '#FCE7B2',
    accentColorHex: '#5C7F42',
    pipingColorHex: '#FFF3DA',
    surfaceFinish: 'Crushed Pistachio Coat',
    dripPlacement: 'None',
    dripStyle: 'White Chocolate Snow',
    topBorderStyle: 'Braided Crown',
    bottomBorderStyle: 'Pearl Beading',
    sideWrap: 'clean',
    crownTopper: 'none',
    defaultInscription: 'Happy Celebrations!',
    recommendedBaseId: 'mat-base-saffron',
    recommendedDecorIds: ['mat-decor-rose'],
    starterGarnishes: [
      { kind: 'roses', tierIndex: 0, angle: 0.7, radiusFrac: 0.5, sizePreset: 'S' },
      { kind: 'roses', tierIndex: 0, angle: 2.8, radiusFrac: 0.5, sizePreset: 'S' },
      { kind: 'gold-leaf', tierIndex: 0, angle: 4.9, radiusFrac: 0.42, sizePreset: 'S' },
    ],
  },
  'classic-tiramisu-tub-cake': {
    tiers: 1,
    shape: 'Square',
    flavorId: 'belgian-choco-truffle',
    paletteLabel: 'Espresso Mascarpone',
    frostingColorHex: '#F5ECE0',
    accentColorHex: '#4B2814',
    pipingColorHex: '#D8C2AE',
    surfaceFinish: 'Velvet Matte Cocoa',
    dripPlacement: 'Top Tier Only',
    dripStyle: 'Classic Glossy',
    topBorderStyle: 'Star Drop',
    bottomBorderStyle: 'None',
    sideWrap: 'clean',
    crownTopper: 'none',
    defaultInscription: 'Cheers!',
    starterGarnishes: [
      { kind: 'choco-shards', tierIndex: 0, angle: 1.5, radiusFrac: 0.42, sizePreset: 'S' },
    ],
  },
  'black-forest-cherry-cake': {
    tiers: 1,
    shape: 'Round',
    flavorId: 'belgian-choco-truffle',
    paletteLabel: 'Black Forest Cherry',
    frostingColorHex: '#FFFBF5',
    accentColorHex: '#7C1D2E',
    pipingColorHex: '#FFF3F4',
    surfaceFinish: 'Rustic Buttercream Swirls',
    dripPlacement: 'Top Tier Only',
    dripStyle: 'Classic Glossy',
    topBorderStyle: 'Shell Border',
    bottomBorderStyle: 'Pearl Beading',
    sideWrap: 'clean',
    crownTopper: 'none',
    defaultInscription: 'Happy Birthday!',
    recommendedBaseId: 'mat-base-valrhona',
    starterGarnishes: [
      { kind: 'berries', tierIndex: 0, angle: 0.4, radiusFrac: 0.56, sizePreset: 'M' },
      { kind: 'berries', tierIndex: 0, angle: 2.5, radiusFrac: 0.56, sizePreset: 'M' },
      { kind: 'choco-shards', tierIndex: 0, angle: 4.5, radiusFrac: 0.5, sizePreset: 'S' },
    ],
  },
};

function inferVisualsFromName(item: MenuItem) {
  const n = `${item.name} ${item.description}`.toLowerCase();
  const baseFrost = item.artworkColor?.from || '#FAF0E6';
  const baseAccent = item.artworkColor?.accent || '#C98A1A';
  if (n.includes('red velvet') || n.includes('velvet')) {
    return {
      flavorId: 'red-velvet-cream-cheese',
      paletteLabel: 'Crimson Velvet',
      frostingColorHex: '#FFF3F4',
      accentColorHex: '#9E1F34',
      pipingColorHex: '#F3C6CF',
      surfaceFinish: 'Smooth Royal Fondant' as SurfaceFinishPro,
      dripPlacement: 'None' as CakeDripPlacement3D,
      dripStyle: 'Strawberry Pink Glaze' as CakeDripStyle3D,
    };
  }
  if (n.includes('biscoff') || n.includes('caramel') || n.includes('butterscotch')) {
    return {
      flavorId: n.includes('butterscotch') ? 'butterscotch-praline' : 'lotus-biscoff',
      paletteLabel: 'Caramel Speculoos',
      frostingColorHex: '#E8C38E',
      accentColorHex: '#7D451B',
      pipingColorHex: '#FFF0D6',
      surfaceFinish: 'Horizontal Comb Stripes' as SurfaceFinishPro,
      dripPlacement: 'Top Tier Only' as CakeDripPlacement3D,
      dripStyle: 'Salted Caramel' as CakeDripStyle3D,
    };
  }
  if (n.includes('pistachio') || n.includes('rasmalai') || n.includes('kesar') || n.includes('saffron')) {
    return {
      flavorId: 'royal-kesar-pista',
      paletteLabel: 'Kesar Pista',
      frostingColorHex: '#FCE7B2',
      accentColorHex: '#5C7F42',
      pipingColorHex: '#FFF4E2',
      surfaceFinish: 'Crushed Pistachio Coat' as SurfaceFinishPro,
      dripPlacement: 'None' as CakeDripPlacement3D,
      dripStyle: 'White Chocolate Snow' as CakeDripStyle3D,
    };
  }
  if (n.includes('chocolate') || n.includes('truffle') || n.includes('ganache') || n.includes('cocoa') || n.includes('tiramisu')) {
    return {
      flavorId: 'belgian-choco-truffle',
      paletteLabel: 'Belgian Dark Cocoa',
      frostingColorHex: '#331A12',
      accentColorHex: '#D4AF37',
      pipingColorHex: '#4E2A1E',
      surfaceFinish: 'Glossy Mirror Glaze' as SurfaceFinishPro,
      dripPlacement: 'Top Tier Only' as CakeDripPlacement3D,
      dripStyle: 'Thick Ganache' as CakeDripStyle3D,
    };
  }
  if (n.includes('pineapple') || n.includes('mango')) {
    return {
      flavorId: 'pineapple-delight',
      paletteLabel: 'Golden Fruit Cream',
      frostingColorHex: '#FFF8DE',
      accentColorHex: '#D99A1E',
      pipingColorHex: '#F6E4A4',
      surfaceFinish: 'Rustic Buttercream Swirls' as SurfaceFinishPro,
      dripPlacement: 'None' as CakeDripPlacement3D,
      dripStyle: 'White Chocolate Snow' as CakeDripStyle3D,
    };
  }
  if (n.includes('strawberry') || n.includes('berry') || n.includes('cherry') || n.includes('rose')) {
    return {
      flavorId: 'classic-vanilla',
      paletteLabel: 'Blush Berry',
      frostingColorHex: '#FCE8EE',
      accentColorHex: '#A5374F',
      pipingColorHex: '#FFF5F7',
      surfaceFinish: 'Cream Swirl Rosettes' as SurfaceFinishPro,
      dripPlacement: 'Top Tier Only' as CakeDripPlacement3D,
      dripStyle: 'Strawberry Pink Glaze' as CakeDripStyle3D,
    };
  }
  return {
    flavorId: 'classic-vanilla',
    paletteLabel: item.name,
    frostingColorHex: baseFrost,
    accentColorHex: baseAccent,
    pipingColorHex: '#FFF8F0',
    surfaceFinish: 'Rustic Buttercream Swirls' as SurfaceFinishPro,
    dripPlacement: 'None' as CakeDripPlacement3D,
    dripStyle: 'Classic Glossy' as CakeDripStyle3D,
  };
}

export function mapMenuItemToSignaturePreset(item: MenuItem): SignatureCakePreset {
  const mapped = MENU_VISUAL_PRESETS[item.id];
  const weightKg = parseStartingWeightKg(item);
  if (mapped) {
    return {
      id: `sig-menu-${item.id}`,
      sourceKind: 'menu',
      sourceMenuItemId: item.id,
      title: item.name,
      occasion: 'Birthday Celebration',
      referenceImageUrl: item.image || '',
      basePriceInr: Math.max(0, Math.round(item.price)),
      weightKg,
      ...mapped,
    };
  }

  const inferred = inferVisualsFromName(item);
  return {
    id: `sig-menu-${item.id}`,
    sourceKind: 'menu',
    sourceMenuItemId: item.id,
    title: item.name,
    occasion: 'Birthday Celebration',
    referenceImageUrl: item.image || '',
    basePriceInr: Math.max(0, Math.round(item.price)),
    weightKg,
    tiers: 1,
    shape: 'Round',
    flavorId: inferred.flavorId,
    paletteLabel: inferred.paletteLabel,
    frostingColorHex: inferred.frostingColorHex,
    accentColorHex: inferred.accentColorHex,
    pipingColorHex: inferred.pipingColorHex,
    surfaceFinish: inferred.surfaceFinish,
    dripPlacement: inferred.dripPlacement,
    dripStyle: inferred.dripStyle,
    topBorderStyle: 'Pearl Beading',
    bottomBorderStyle: 'Shell Border',
    sideWrap: 'clean',
    crownTopper: 'none',
    defaultInscription: 'Happy Birthday!',
    starterGarnishes: [],
  };
}

export function mapExampleToSignaturePreset(
  ex: CakeDesignExample,
  tierWeightRules?: Partial<CakeTierWeightRules>
): SignatureCakePreset {
  const rules = normalizeCakeTierWeightRules(tierWeightRules);
  const safeWeight = Math.max(ex.weightKg, getMinWeightForTiers(ex.tiers, rules));
  const lower = `${ex.title} ${ex.tagline}`.toLowerCase();
  const inferred = {
    flavorId: lower.includes('red velvet')
      ? 'red-velvet-cream-cheese'
      : lower.includes('biscoff')
        ? 'lotus-biscoff'
        : lower.includes('saffron') || lower.includes('pistachio')
          ? 'royal-kesar-pista'
          : lower.includes('valrhona') || lower.includes('ganache') || lower.includes('chocolate')
            ? 'belgian-choco-truffle'
            : 'classic-vanilla',
    surfaceFinish: (lower.includes('mirror') || lower.includes('ganache')
      ? 'Glossy Mirror Glaze'
      : lower.includes('buttercream')
        ? 'Rustic Buttercream Swirls'
        : 'Smooth Royal Fondant') as SurfaceFinishPro,
    dripPlacement: (lower.includes('drip') || lower.includes('ganache')
      ? 'Top Tier Only'
      : 'None') as CakeDripPlacement3D,
    dripStyle: (lower.includes('gold')
      ? 'Metallic Ribbon'
      : lower.includes('white')
        ? 'White Chocolate Snow'
        : lower.includes('berry')
          ? 'Strawberry Pink Glaze'
          : 'Thick Ganache') as CakeDripStyle3D,
    sideWrap: (lower.includes('gold leaf') ? 'gold-leaf-wrap' : 'clean') as SideWrapStyle,
    crownTopper: (lower.includes('crown') ? 'royal-crown' : 'none') as CrownTopperKind,
  };

  return {
    id: `sig-ex-${ex.id}`,
    sourceKind: 'example',
    title: ex.title,
    occasion: ex.occasion || 'Birthday Celebration',
    referenceImageUrl: ex.imageUrl || '',
    basePriceInr: Math.max(0, Math.round(ex.baseEstimateInr)),
    weightKg: safeWeight,
    tiers: ex.tiers,
    shape: ex.shape,
    flavorId: inferred.flavorId,
    paletteLabel: ex.chefBadge || 'Signature Preset',
    frostingColorHex: ex.frostingColorHex,
    accentColorHex: ex.accentColorHex,
    pipingColorHex: ex.accentColorHex,
    surfaceFinish: inferred.surfaceFinish,
    dripPlacement: inferred.dripPlacement,
    dripStyle: inferred.dripStyle,
    topBorderStyle: 'Pearl Beading',
    bottomBorderStyle: 'Shell Border',
    sideWrap: inferred.sideWrap,
    crownTopper: inferred.crownTopper,
    defaultInscription: ex.defaultInscription || 'Happy Birthday!',
    recommendedBaseId: ex.recommendedBaseId,
    recommendedFillingId: ex.recommendedFillingId,
    recommendedFrostingId: ex.recommendedFrostingId,
    recommendedDecorIds: ex.recommendedDecorIds,
    starterGarnishes: [],
  };
}
