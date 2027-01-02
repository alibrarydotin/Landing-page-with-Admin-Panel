import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Bookmark,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crown,
  Dices,
  Expand,
  ImagePlus,
  Layers,
  Loader2,
  Lock,
  Minus,
  MousePointerClick,
  Orbit,
  Palette,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Scissors,
  ShoppingBag,
  Sparkles,
  Trash2,
  Undo2,
  UploadCloud,
  Wand2,
  X,
} from 'lucide-react';
import { ImageUrlInputBar } from '../common/ImageUrlInputBar';
import {
  CakeDesignExample,
  CakeMaterialCategory,
  CakeMaterialItem,
  CakePricingConfig,
  CakeTierWeightRules,
  LandingThemeSettings,
  LockedCakeDesign,
} from '../../types/oms';
import {
  calculateCustomCakePricing,
  normalizeCakePricingConfig,
  type SignatureCakeBaseSpec,
} from '../../utils/cakePricing';
import {
  mapExampleToSignaturePreset,
  type SignatureCakePreset,
} from '../../utils/signatureCakePresets';
import {
  formatCakeKg,
  getMaxAllowedTiersForWeight,
  getMinWeightForTiers,
  normalizeCakeTierWeightRules,
} from '../../utils/cakeWeightRules';
import { optimizeImageLightweight } from '../../utils/imageUpload';
import {
  ensureSmoothUploadTiming,
  findExistingCloudAsset,
  registerCloudUploadInCache,
} from '../../utils/smartCloudDedupe';
import { smartCloudUpload } from '../../utils/cloudMediaRouter';
import { GARNISH_SPRITE_URLS } from './garnishSpriteLoader';
import {
  deleteSavedCustomerCakeDesign,
  readSavedCustomerCakeDesigns,
  upsertSavedCustomerCakeDesign,
  type CakeBottomBorderStyle,
  type CakeDripPlacement,
  type CakeDripStyle,
  type CakeSideTexture,
  type CakeSurfaceFinish,
  type CakeTopBorderStyle,
} from '../../utils/customerCakeStorage';
import { Cake3DStage, type Cake3DStageHandle } from './Cake3DStage';
import {
  CROWN_TOPPER_OPTIONS,
  DRIP_LENGTH_OPTIONS,
  DRIP_PLACEMENT_PRO_OPTIONS,
  DRIP_STYLE_PRO_OPTIONS,
  DRIP_THICKNESS_OPTIONS,
  PIPING_BORDER_PRO_OPTIONS,
  SIDE_WRAP_OPTIONS,
  SIDE_WRAP_PLACEMENT_OPTIONS,
  SIGNATURE_PALETTES_3D,
  SMART_CAKE_THEMES,
  SURFACE_FINISH_PRO_OPTIONS,
  TOPPING_CATALOG_3D,
  TOPPING_MAP_3D,
  TOPPING_SCALE_MAP,
  inferFillingColor,
  inferSpongeColor,
  type Cake3DConfig,
  type CakeDripPlacement3D,
  type CakeDripStyle3D,
  type CakeInscriptionStyle3D,
  type CakeShape3D,
  type CameraAnglePreset,
  type CrownTopperKind,
  type DripLengthPreset,
  type DripThicknessPreset,
  type EdiblePhotoPlacement,
  type PipingBorderPro,
  type PlacedTopping3D,
  type SideWrapPlacement,
  type SideWrapStyle,
  type SurfaceFinishPro,
  type SurfacePlacementHit,
  type ToppingKind,
  type ToppingSizePreset,
} from './cake3dTypes';
import { CakeShapeIcon } from './CakeBlueprintPreview';

interface CakeDesignStudioProps {
  mode: 'storefront' | 'admin';
  theme?: LandingThemeSettings;
  materials: CakeMaterialItem[];
  examples?: CakeDesignExample[];
  prefillExample?: CakeDesignExample | null;
  prefillSignaturePreset?: SignatureCakePreset | null;
  onClearSignaturePreset?: () => void;
  prefillDesign?: LockedCakeDesign | null;
  customerName?: string;
  customerPhone?: string;
  isStoreOpen?: boolean;
  storeClosedReopenLabel?: string;
  onLockDesign: (design: LockedCakeDesign) => void;
  onAddLockedCakeToCart?: (design: LockedCakeDesign) => void;
  onPushToOrder?: (design: LockedCakeDesign) => void;
  onNavigateGiftsDecor?: (tab?: 'decor' | 'gifts') => void;
  onNavigateCatering?: () => void;
  onNotify?: (msg: string) => void;
  onSavedDesignsChange?: (designs: LockedCakeDesign[]) => void;
  defaultMediaProvider?: string;
  tierWeightRules?: Partial<CakeTierWeightRules>;
  pricingConfig?: Partial<CakePricingConfig>;
}

type StudioTabId = 'shape' | 'colors' | 'piping' | 'place' | 'toppers';

const STUDIO_TABS: Array<{
  id: StudioTabId;
  shortLabel: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'shape', shortLabel: 'Shape', label: 'Shape & Finish', icon: Layers },
  { id: 'colors', shortLabel: 'Colors', label: 'Colors & Drip', icon: Palette },
  { id: 'piping', shortLabel: 'Piping', label: 'Piping & Wraps', icon: Wand2 },
  { id: 'place', shortLabel: 'Place 3D', label: 'Tap-to-Place 3D', icon: Sparkles },
  { id: 'toppers', shortLabel: 'Toppers', label: 'Toppers & Plaque', icon: Crown },
];

const WEIGHT_OPTIONS = [0.5, 1, 1.5, 2, 3, 5];
const SHAPES: CakeShape3D[] = ['Round', 'Heart', 'Square', 'Hexagon'];

const OCCASIONS = [
  'Birthday Celebration',
  'Wedding Anniversary',
  'Engagement / Sangeet',
  'Baby Shower & Welcome',
  'Corporate Milestone',
  'Custom Theme Party',
];

const DELIVERY_SLOTS = [
  'Morning · 11:00 AM – 1:00 PM',
  'Afternoon · 2:00 PM – 4:30 PM',
  'Evening · 6:00 PM – 8:00 PM',
  'Night Celebration · 8:30 PM – 10:15 PM',
];

const FROSTING_SWATCHES = [
  { name: 'Ivory Silk', hex: '#FAF0E6' },
  { name: 'Belgian Noir', hex: '#381C13' },
  { name: 'Damask Blush', hex: '#F5CAD3' },
  { name: 'Pistachio', hex: '#DCE5C8' },
  { name: 'Caramel', hex: '#E8C38E' },
  { name: 'Porcelain Blue', hex: '#EDF3FC' },
  { name: 'Berry Lilac', hex: '#DFC7D9' },
  { name: 'Warm Mocha', hex: '#8A5D46' },
];

const ACCENT_SWATCHES = [
  { name: 'Dark Ganache', hex: '#2B140C' },
  { name: 'Milk Chocolate', hex: '#5C3317' },
  { name: 'Royal Gold', hex: '#D4AF37' },
  { name: 'Ruby Berry', hex: '#A5374F' },
  { name: 'Sapphire', hex: '#1D4ED8' },
  { name: 'Emerald', hex: '#236B46' },
  { name: 'Champagne', hex: '#F5D8A8' },
];

const PIPING_SWATCHES = [
  { name: '24K Gold', hex: '#D4AF37' },
  { name: 'Ivory Cream', hex: '#FAF4E8' },
  { name: 'Rose Blush', hex: '#EFA4B8' },
  { name: 'Dark Cocoa', hex: '#4A2511' },
  { name: 'Ruby Accent', hex: '#A5374F' },
  { name: 'Pistachio', hex: '#98B476' },
  { name: 'Champagne', hex: '#F5D8A8' },
];

const INSCRIPTION_STYLES: CakeInscriptionStyle3D[] = [
  'Royal Script',
  'Classic Serif',
  'Modern Clean',
];

const EDIBLE_PLACEMENT_OPTIONS: Array<{ id: EdiblePhotoPlacement; label: string }> = [
  { id: 'none', label: 'Hidden' },
  { id: 'top-circle', label: 'Top Circle' },
  { id: 'top-rect', label: 'Top Sheet' },
  { id: 'front-plaque', label: 'Front Plaque' },
];

const MAX_TOPPINGS = 32;

function mapSurfaceFinishLegacy(fin: SurfaceFinishPro): CakeSurfaceFinish {
  if (fin === 'Pearlescent Shimmer' || fin === 'Glossy Mirror Glaze') return 'Pearl Lustre';
  return 'Matte Satin';
}

function mapDripPlacementLegacy(p: CakeDripPlacement3D): CakeDripPlacement {
  if (p === 'None' || p === 'Top Tier Only' || p === 'Bottom Tier Only' || p === 'All Tiers') {
    return p;
  }
  return 'All Tiers';
}

function mapDripStyleLegacy(s: CakeDripStyle3D): CakeDripStyle {
  if (s === 'Metallic Ribbon' || s === 'Rose Gold Metallic') return 'Metallic Ribbon';
  if (s === 'Thick Ganache' || s === 'Salted Caramel') return 'Thick Ganache';
  return 'Classic Glossy';
}

function getSurfaceTexturePreviewStyle(
  id: SurfaceFinishPro,
  primaryHex: string,
  accentHex: string
): React.CSSProperties {
  switch (id) {
    case 'Smooth Royal Fondant':
      return {
        backgroundImage: `radial-gradient(circle at 30% 28%, rgba(255,255,255,0.65), rgba(255,255,255,0.08) 52%, rgba(0,0,0,0.16) 100%)`,
        backgroundColor: primaryHex,
      };
    case 'Rustic Buttercream Swirls':
      return {
        backgroundImage: `repeating-linear-gradient(180deg, rgba(255,255,255,0.52) 0px, rgba(255,255,255,0.08) 3px, rgba(44,21,13,0.18) 5px, rgba(255,255,255,0.4) 7px)`,
        backgroundColor: primaryHex,
      };
    case 'Cream Swirl Rosettes':
      return {
        backgroundImage: `radial-gradient(circle at 30% 34%, rgba(255,255,255,0.82) 1px, rgba(44,21,13,0.22) 3px, rgba(255,255,255,0.55) 5px, rgba(44,21,13,0.18) 7px, transparent 8px), radial-gradient(circle at 72% 68%, rgba(255,255,255,0.8) 1px, rgba(44,21,13,0.22) 3px, rgba(255,255,255,0.52) 5px, rgba(44,21,13,0.18) 7px, transparent 8px), radial-gradient(circle at 75% 28%, rgba(255,255,255,0.72) 1px, rgba(44,21,13,0.2) 3px, transparent 6px)`,
        backgroundColor: primaryHex,
      };
    case 'Glossy Mirror Glaze':
      return {
        backgroundImage: `linear-gradient(132deg, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0.42) 24%, rgba(255,255,255,0.0) 44%, rgba(0,0,0,0.22) 72%, rgba(255,255,255,0.5) 100%)`,
        backgroundColor: primaryHex,
      };
    case 'Velvet Matte Cocoa':
      return {
        backgroundImage: `radial-gradient(rgba(44,21,13,0.22) 0.9px, transparent 0.9px), radial-gradient(rgba(255,255,255,0.22) 0.8px, transparent 0.8px)`,
        backgroundSize: '4px 4px',
        backgroundPosition: '0 0, 2px 2px',
        backgroundColor: primaryHex,
      };
    case 'Artisanal Marble Ombre':
      return {
        backgroundImage: `linear-gradient(180deg, ${primaryHex} 0%, ${primaryHex} 32%, ${accentHex} 100%)`,
      };
    case 'Rustic Naked Crumb':
      return {
        backgroundImage: `linear-gradient(180deg, ${primaryHex} 0%, ${primaryHex} 22%, #C99655 26%, #C99655 42%, ${primaryHex} 46%, ${primaryHex} 62%, #B88346 66%, #B88346 80%, ${primaryHex} 86%)`,
      };
    case 'Horizontal Comb Stripes':
      return {
        backgroundImage: `repeating-linear-gradient(180deg, rgba(255,255,255,0.6) 0px, rgba(255,255,255,0.2) 2px, rgba(44,21,13,0.22) 3px, rgba(44,21,13,0.08) 4.5px)`,
        backgroundColor: primaryHex,
      };
    case 'Crushed Pistachio Coat':
      return {
        backgroundImage: `radial-gradient(#5A7A38 1.3px, transparent 1.3px), radial-gradient(#99B86A 1.5px, transparent 1.5px), radial-gradient(#3B5422 1px, transparent 1px)`,
        backgroundSize: '6px 6px, 5px 5px, 7px 7px',
        backgroundPosition: '0 0, 3px 2px, 1px 4px',
        backgroundColor: '#C5D89B',
      };
    case 'Pearlescent Shimmer':
      return {
        backgroundImage: `linear-gradient(125deg, #F8EDD6 0%, #FFFBF2 28%, #E6C97D 52%, #FFF7E8 76%, #D4AF37 100%)`,
      };
    default:
      return { backgroundColor: primaryHex };
  }
}

function mapTopBorderLegacy(b: PipingBorderPro): CakeTopBorderStyle {
  if (b === 'None') return 'None';
  if (b === 'Pearl Beading') return 'Pearls';
  return 'Swirl Rosettes';
}

function mapBottomBorderLegacy(b: PipingBorderPro): CakeBottomBorderStyle {
  if (b === 'None') return 'None';
  if (b === 'Shell Border') return 'Shell Border';
  if (b === 'Ruffle Trim') return 'Ruffle Trim';
  return 'Pearl Beading';
}

function mapSideTextureLegacy(wrap: SideWrapStyle, fin: SurfaceFinishPro): CakeSideTexture {
  if (wrap === 'quilted-gold-studs') return 'Quilted Diamond';
  if (fin === 'Rustic Buttercream Swirls') return 'Rustic Palette';
  return 'Smooth Velvet';
}

function getShortToppingWord(id: ToppingKind, fallback: string): string {
  switch (id) {
    case 'gold-leaf':
      return 'Gold';
    case 'choco-shards':
      return 'Curls';
    case 'sugar-pearls':
      return 'Pearls';
    default:
      return fallback;
  }
}

function renderTierMiniIcon(tierVal: 1 | 2 | 3, active: boolean) {
  const stroke = active ? '#F5D8A8' : '#7A6154';
  const fill = active ? 'rgba(245,216,168,0.22)' : 'rgba(122,97,84,0.12)';
  return (
    <svg viewBox="0 0 18 16" className="w-4 h-3.5 shrink-0" aria-hidden="true">
      <rect x="2" y="10" width="14" height="4.5" rx="1.2" fill={fill} stroke={stroke} strokeWidth="1.2" />
      {tierVal >= 2 && (
        <rect x="4" y="6" width="10" height="4" rx="1.1" fill={fill} stroke={stroke} strokeWidth="1.2" />
      )}
      {tierVal >= 3 && (
        <rect x="6" y="2" width="6" height="4" rx="1" fill={fill} stroke={stroke} strokeWidth="1.2" />
      )}
    </svg>
  );
}

function renderToppingFallbackIcon(id: ToppingKind) {
  if (id === 'butterflies') {
    return (
      <svg viewBox="0 0 48 48" className="w-9 h-9" aria-hidden="true">
        <defs>
          <linearGradient id="bfWingA" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF5F7" />
            <stop offset="55%" stopColor="#F2B8C6" />
            <stop offset="100%" stopColor="#C98A1A" />
          </linearGradient>
          <linearGradient id="bfWingB" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FCE7EC" />
            <stop offset="65%" stopColor="#E6A1B4" />
            <stop offset="100%" stopColor="#B8860B" />
          </linearGradient>
        </defs>
        <path d="M23 23 C17 11, 5 11, 6 20 C7 27, 16 28, 23 25 Z" fill="url(#bfWingA)" stroke="#C98A1A" strokeWidth="1.2" />
        <path d="M25 23 C31 11, 43 11, 42 20 C41 27, 32 28, 25 25 Z" fill="url(#bfWingA)" stroke="#C98A1A" strokeWidth="1.2" />
        <path d="M23 25 C16 27, 9 32, 13 37 C17 40, 22 35, 23 27 Z" fill="url(#bfWingB)" stroke="#C98A1A" strokeWidth="1.1" />
        <path d="M25 25 C32 27, 39 32, 35 37 C31 40, 26 35, 25 27 Z" fill="url(#bfWingB)" stroke="#C98A1A" strokeWidth="1.1" />
        <ellipse cx="24" cy="25" rx="1.6" ry="7.5" fill="#6B4423" />
        <path d="M23 18 C21 13, 18 11, 16 11" fill="none" stroke="#8C6239" strokeWidth="1.1" strokeLinecap="round" />
        <path d="M25 18 C27 13, 30 11, 32 11" fill="none" stroke="#8C6239" strokeWidth="1.1" strokeLinecap="round" />
        <circle cx="14" cy="19" r="1.4" fill="#FFFDF9" opacity="0.85" />
        <circle cx="34" cy="19" r="1.4" fill="#FFFDF9" opacity="0.85" />
      </svg>
    );
  }
  if (id === 'oreo') {
    return (
      <svg viewBox="0 0 48 48" className="w-9 h-9" aria-hidden="true">
        <path d="M8 29 A16 16 0 0 1 40 29 Z" fill="#2A2220" stroke="#181210" strokeWidth="1.2" />
        <path d="M10 31 H38 V35 H10 Z" fill="#F7F3EA" stroke="#DFD5C5" strokeWidth="0.9" />
        <path d="M9 35 H39 V38 A2 2 0 0 1 37 40 H11 A2 2 0 0 1 9 38 Z" fill="#241C1A" />
        <circle cx="24" cy="21" r="6" fill="none" stroke="#574742" strokeWidth="1.1" strokeDasharray="2 2" />
        <circle cx="16" cy="24" r="1.2" fill="#574742" />
        <circle cx="32" cy="24" r="1.2" fill="#574742" />
        <circle cx="24" cy="21" r="2.2" fill="#574742" />
      </svg>
    );
  }
  if (id === 'kitkat') {
    return (
      <svg viewBox="0 0 48 48" className="w-9 h-9" aria-hidden="true">
        <g transform="rotate(-18 24 24)">
          <rect x="11" y="9" width="11" height="30" rx="2.2" fill="#6F381B" stroke="#3D1C0B" strokeWidth="1.2" />
          <rect x="25" y="11" width="11" height="28" rx="2.2" fill="#5C2D14" stroke="#3D1C0B" strokeWidth="1.2" />
          <rect x="13" y="12" width="7" height="24" rx="1" fill="#854524" opacity="0.55" />
          <rect x="27" y="14" width="7" height="22" rx="1" fill="#783D1F" opacity="0.55" />
          <rect x="10" y="29" width="27" height="9" rx="1" fill="#C62828" stroke="#8E1A1A" strokeWidth="0.9" />
          <path d="M13 33.5 H34" stroke="#FFF4EA" strokeWidth="1.2" strokeLinecap="round" opacity="0.85" />
        </g>
      </svg>
    );
  }
  if (id === 'orchids') {
    return (
      <svg viewBox="0 0 48 48" className="w-9 h-9" aria-hidden="true">
        <ellipse cx="24" cy="14" rx="7" ry="10" fill="#B565A7" stroke="#7A2D6F" strokeWidth="0.9" />
        <ellipse cx="14" cy="24" rx="10" ry="6.5" transform="rotate(-16 14 24)" fill="#F3E1F0" stroke="#A65A99" strokeWidth="0.9" />
        <ellipse cx="34" cy="24" rx="10" ry="6.5" transform="rotate(16 34 24)" fill="#F3E1F0" stroke="#A65A99" strokeWidth="0.9" />
        <ellipse cx="18" cy="34" rx="6" ry="8" transform="rotate(25 18 34)" fill="#CE88C2" stroke="#7A2D6F" strokeWidth="0.9" />
        <ellipse cx="30" cy="34" rx="6" ry="8" transform="rotate(-25 30 34)" fill="#CE88C2" stroke="#7A2D6F" strokeWidth="0.9" />
        <path d="M19 25 Q24 31 29 25 Q24 19 19 25 Z" fill="#7D1F5A" />
        <circle cx="24" cy="24" r="2.6" fill="#F2C84B" />
      </svg>
    );
  }
  if (id === 'golden-hearts') {
    return (
      <svg viewBox="0 0 48 48" className="w-9 h-9" aria-hidden="true">
        <defs>
          <linearGradient id="ghGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF0B8" />
            <stop offset="48%" stopColor="#D4AF37" />
            <stop offset="100%" stopColor="#8E6507" />
          </linearGradient>
        </defs>
        <path d="M24 39 C12 31, 6 23, 8 15 C10 9, 18 9, 24 16 C30 9, 38 9, 40 15 C42 23, 36 31, 24 39 Z" fill="url(#ghGrad)" stroke="#8E6507" strokeWidth="1.2" />
        <path d="M14 16 C15 13, 19 12, 21 14" fill="none" stroke="#FFF9E0" strokeWidth="1.6" strokeLinecap="round" opacity="0.9" />
      </svg>
    );
  }
  if (id === 'popcorn') {
    return (
      <svg viewBox="0 0 48 48" className="w-9 h-9" aria-hidden="true">
        <circle cx="19" cy="24" r="8" fill="#E6B255" stroke="#9B6718" strokeWidth="1" />
        <circle cx="29" cy="23" r="8.5" fill="#D59635" stroke="#8C5912" strokeWidth="1" />
        <circle cx="24" cy="17" r="7" fill="#F6D78F" stroke="#9B6718" strokeWidth="1" />
        <circle cx="21" cy="31" r="7" fill="#C98328" stroke="#804E0D" strokeWidth="1" />
        <circle cx="30" cy="31" r="6.5" fill="#E8B458" stroke="#8C5912" strokeWidth="1" />
        <circle cx="24" cy="24" r="3" fill="#FFF3CC" opacity="0.7" />
      </svg>
    );
  }
  if (id === 'sparkle-stars') {
    return (
      <svg viewBox="0 0 48 48" className="w-9 h-9" aria-hidden="true">
        <defs>
          <linearGradient id="stGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF7D6" />
            <stop offset="52%" stopColor="#E3B958" />
            <stop offset="100%" stopColor="#A3720D" />
          </linearGradient>
        </defs>
        <path d="M24 6 L28.5 18 L41 18.5 L31 26 L34.5 38.5 L24 31 L13.5 38.5 L17 26 L7 18.5 L19.5 18 Z" fill="url(#stGrad)" stroke="#9A6C0A" strokeWidth="1.1" strokeLinejoin="round" />
        <path d="M24 11 L26.2 19 L21.8 19 Z" fill="#FFFFFF" opacity="0.7" />
      </svg>
    );
  }
  if (id === 'sugar-pearls') {
    return (
      <svg viewBox="0 0 48 48" className="w-9 h-9" aria-hidden="true">
        <defs>
          <radialGradient id="spIvory" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor="#F5EBDC" />
            <stop offset="100%" stopColor="#C8B294" />
          </radialGradient>
          <radialGradient id="spGold" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FFF0B8" />
            <stop offset="55%" stopColor="#D4AF37" />
            <stop offset="100%" stopColor="#8C6509" />
          </radialGradient>
        </defs>
        <circle cx="24" cy="26" r="8.5" fill="url(#spIvory)" stroke="#D9C8AE" strokeWidth="0.8" />
        <circle cx="14" cy="29" r="6" fill="url(#spGold)" />
        <circle cx="34" cy="28" r="5.5" fill="url(#spIvory)" stroke="#D9C8AE" strokeWidth="0.8" />
        <circle cx="18" cy="16" r="5.5" fill="url(#spIvory)" stroke="#D9C8AE" strokeWidth="0.8" />
        <circle cx="30" cy="16" r="4.8" fill="url(#spGold)" />
        <circle cx="24" cy="37" r="3.4" fill="url(#spGold)" />
        <circle cx="10" cy="21" r="2.8" fill="url(#spIvory)" stroke="#D9C8AE" strokeWidth="0.6" />
        <circle cx="38" cy="20" r="2.7" fill="url(#spGold)" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" className="w-9 h-9" aria-hidden="true">
      <defs>
        <linearGradient id="chocoCurlA" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#7B492D" />
          <stop offset="48%" stopColor="#432011" />
          <stop offset="100%" stopColor="#241008" />
        </linearGradient>
        <linearGradient id="chocoCurlB" x1="100%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#8F5A3B" />
          <stop offset="55%" stopColor="#4A2413" />
          <stop offset="100%" stopColor="#271208" />
        </linearGradient>
      </defs>
      <path d="M11 33 C7 22, 16 11, 25 14 C31 16, 30 26, 22 28 C17 29, 15 24, 19 20 C21 18, 25 19, 25 22" fill="none" stroke="url(#chocoCurlA)" strokeWidth="6.5" strokeLinecap="round" />
      <path d="M22 36 C32 39, 41 30, 38 20 C36 14, 29 14, 27 20 C26 24, 30 27, 33 25" fill="none" stroke="url(#chocoCurlB)" strokeWidth="5.5" strokeLinecap="round" />
      <path d="M13 28 C12 21, 17 15, 22 16" fill="none" stroke="#B6835D" strokeWidth="1.2" strokeLinecap="round" opacity="0.65" />
      <path d="M25 35 C31 36, 36 31, 36 24" fill="none" stroke="#B6835D" strokeWidth="1.1" strokeLinecap="round" opacity="0.55" />
    </svg>
  );
}

export function CakeDesignStudio({
  mode,
  materials,
  examples = [],
  prefillExample = null,
  prefillSignaturePreset = null,
  onClearSignaturePreset,
  prefillDesign = null,
  customerName: defaultCustomerName = '',
  customerPhone: defaultCustomerPhone = '',
  isStoreOpen = true,
  storeClosedReopenLabel,
  onLockDesign,
  onAddLockedCakeToCart,
  onPushToOrder,
  onNotify,
  onSavedDesignsChange,
  tierWeightRules,
  pricingConfig,
}: CakeDesignStudioProps) {
  const stageRef = useRef<Cake3DStageHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const edibleInputRef = useRef<HTMLInputElement | null>(null);

  const availableMaterials = useMemo(
    () => materials.filter((m) => m.available),
    [materials]
  );

  const byCategory = useMemo(() => {
    const map: Record<CakeMaterialCategory, CakeMaterialItem[]> = {
      base: [],
      filling: [],
      frosting: [],
      decor: [],
      topper: [],
    };
    availableMaterials.forEach((m) => {
      map[m.category].push(m);
    });
    return map;
  }, [availableMaterials]);

  const activeExamples = useMemo(
    () =>
      examples
        .filter((ex) => ex.active)
        .slice()
        .sort((a, b) => Number(b.featuredByAdmin) - Number(a.featuredByAdmin)),
    [examples]
  );

  const [activeTab, setActiveTab] = useState<StudioTabId>('shape');
  const [autoRotate, setAutoRotate] = useState(true);
  const [sliceOpen, setSliceOpen] = useState(false);
  const [targetToppingTier, setTargetToppingTier] = useState<number>(2);
  const [selectedBrush, setSelectedBrush] = useState<ToppingKind>('roses');
  const [brushSize, setBrushSize] = useState<ToppingSizePreset>('M');
  const [tapToPlaceActive, setTapToPlaceActive] = useState(false);
  const [showGalleryDrawer, setShowGalleryDrawer] = useState(false);
  const [showSavedDrawer, setShowSavedDrawer] = useState(false);
  const [showDragHint, setShowDragHint] = useState(true);

  const rules = useMemo(
    () => normalizeCakeTierWeightRules(tierWeightRules),
    [tierWeightRules]
  );

  const activePricing = useMemo(
    () => normalizeCakePricingConfig(pricingConfig),
    [pricingConfig]
  );

  const activeFlavors = useMemo(
    () => activePricing.flavors.filter((f) => f.active !== false),
    [activePricing.flavors]
  );

  const [selectedFlavorId, setSelectedFlavorId] = useState<string>(
    () => activeFlavors[3]?.id || activeFlavors[0]?.id || 'belgian-choco-truffle'
  );
  const [activeSignatureBase, setActiveSignatureBase] = useState<
    | (SignatureCakeBaseSpec & {
        referenceImageUrl: string;
        sourceMenuItemId?: string;
        includedToppingIds: string[];
      })
    | null
  >(null);
  const [showPriceBreakdown, setShowPriceBreakdown] = useState(false);

  const weightOptions = useMemo(() => {
    const set = new Set<number>([
      ...WEIGHT_OPTIONS,
      rules.minWeight2TierKg,
      rules.minWeight3TierKg,
    ]);
    return Array.from(set).sort((a, b) => a - b);
  }, [rules.minWeight2TierKg, rules.minWeight3TierKg]);

  // Core Cake State — Royal Hero Preset ("Ivory & Gold 3-Tier Signature")
  const [title, setTitle] = useState('Ivory & Gold 3-Tier Signature');
  const [occasion, setOccasion] = useState(OCCASIONS[0]);
  const [weightKg, setWeightKg] = useState<number>(() =>
    Math.max(3.0, normalizeCakeTierWeightRules(tierWeightRules).minWeight3TierKg)
  );
  const [shape, setShape] = useState<CakeShape3D>('Round');
  const [tiers, setTiers] = useState<1 | 2 | 3>(3);
  const [tierWeightNotice, setTierWeightNotice] = useState<string | null>(null);
  const [activePaletteLabel, setActivePaletteLabel] = useState('Ivory & Gold');

  const [baseId, setBaseId] = useState<string>(
    () => byCategory.base[0]?.id ?? 'mat-base-valrhona'
  );
  const [fillingId, setFillingId] = useState<string>(
    () => byCategory.filling[0]?.id ?? 'mat-fill-callebaut'
  );
  const [frostingId, setFrostingId] = useState<string>(
    () => byCategory.frosting[0]?.id ?? 'mat-frost-philadelphia'
  );
  const [decorIds, setDecorIds] = useState<string[]>(() =>
    byCategory.decor[0] ? [byCategory.decor[0].id] : []
  );
  const [topperId, setTopperId] = useState<string>(
    () => byCategory.topper[0]?.id ?? 'mat-top-plaque'
  );

  const [frostingColorHex, setFrostingColorHex] = useState(SIGNATURE_PALETTES_3D[0].frost);
  const [accentColorHex, setAccentColorHex] = useState(SIGNATURE_PALETTES_3D[0].accent);
  const [pipingColorHex, setPipingColorHex] = useState(SIGNATURE_PALETTES_3D[0].piping);
  const [topPipingColorHex, setTopPipingColorHex] = useState(SIGNATURE_PALETTES_3D[0].piping);
  const [bottomPipingColorHex, setBottomPipingColorHex] = useState(SIGNATURE_PALETTES_3D[0].piping);

  const [dripPlacement, setDripPlacement] = useState<CakeDripPlacement3D>('None');
  const [dripStyle, setDripStyle] = useState<CakeDripStyle3D>('Classic Glossy');
  const [dripLength, setDripLength] = useState<DripLengthPreset>('Medium');
  const [dripThickness, setDripThickness] = useState<DripThicknessPreset>('Medium');
  const [topBorderStyle, setTopBorderStyle] = useState<PipingBorderPro>('None');
  const [bottomBorderStyle, setBottomBorderStyle] = useState<PipingBorderPro>('Shell Border');
  const [surfaceFinish, setSurfaceFinish] = useState<SurfaceFinishPro>('Rustic Buttercream Swirls');
  const [sideWrap, setSideWrap] = useState<SideWrapStyle>('gold-leaf-wrap');
  const [sideWrapPlacement, setSideWrapPlacement] = useState<SideWrapPlacement>('All Tiers');
  const [selectedToppingId, setSelectedToppingId] = useState<string | null>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [activeCamPreset, setActiveCamPreset] = useState<CameraAnglePreset>('hero');
  const surpriseBagRef = useRef<number[]>([]);
  const lastSurpriseIdxRef = useRef<number>(-1);
  const [activeLuxuryTheme, setActiveLuxuryTheme] = useState<{
    id: string;
    name: string;
    position: number;
    total: number;
  } | null>(null);

  // Grand Crown Topper & Edible Photo State
  const [crownTopper, setCrownTopper] = useState<CrownTopperKind>('none');
  const [candleNumber, setCandleNumber] = useState<number>(25);
  const [ediblePhotoUrl, setEdiblePhotoUrl] = useState('');
  const [ediblePhotoName, setEdiblePhotoName] = useState('');
  const [ediblePhotoPlacement, setEdiblePhotoPlacement] =
    useState<EdiblePhotoPlacement>('none');
  const [uploadingEdible, setUploadingEdible] = useState(false);

  // Interactive Game-Drop & Raycast 3D Toppings — curated hero floral & curl cluster (balanced for 2.5x 16-petal roses)
  const [placedToppings, setPlacedToppings] = useState<PlacedTopping3D[]>(() => {
    const t0 = Date.now();
    return [
      // Top crown (tier 2) — full lush bouquet of ivory & champagne 16-petal roses + dark chocolate curls
      {
        instanceId: 'hero-rose-t2-a',
        kind: 'roses',
        label: 'Kannauj Roses',
        tierIndex: 2,
        angle: 1.52,
        radiusFrac: 0.24,
        yaw: 0.4,
        scale: 0.86,
        sizePreset: 'M',
        addedAtMs: t0 - 1100,
      },
      {
        instanceId: 'hero-rose-t2-b',
        kind: 'roses',
        label: 'Kannauj Roses',
        tierIndex: 2,
        angle: 2.95,
        radiusFrac: 0.44,
        yaw: 1.8,
        scale: 0.78,
        sizePreset: 'M',
        addedAtMs: t0 - 1050,
      },
      {
        instanceId: 'hero-rose-t2-c',
        kind: 'roses',
        label: 'Kannauj Roses',
        tierIndex: 2,
        angle: -0.45,
        radiusFrac: 0.42,
        yaw: 3.1,
        scale: 0.78,
        sizePreset: 'M',
        addedAtMs: t0 - 1000,
      },
      {
        instanceId: 'hero-curl-t2-a',
        kind: 'choco-shards',
        label: 'Chocolate Curls',
        tierIndex: 2,
        angle: 0.56,
        radiusFrac: 0.64,
        yaw: 0.9,
        scale: 0.72,
        sizePreset: 'M',
        addedAtMs: t0 - 950,
      },
      {
        instanceId: 'hero-curl-t2-b',
        kind: 'choco-shards',
        label: 'Chocolate Curls',
        tierIndex: 2,
        angle: -1.78,
        radiusFrac: 0.58,
        yaw: 2.5,
        scale: 0.74,
        sizePreset: 'M',
        addedAtMs: t0 - 900,
      },
      {
        instanceId: 'hero-gold-t2-a',
        kind: 'gold-leaf',
        label: '24K Gold Leaf',
        tierIndex: 2,
        angle: 2.1,
        radiusFrac: 0.7,
        yaw: 1.2,
        scale: 0.8,
        sizePreset: 'M',
        addedAtMs: t0 - 850,
      },
      // Middle tier ledge (tier 1) — sculptural shoulder accents framing the curved front plaque
      {
        instanceId: 'hero-rose-t1-a',
        kind: 'roses',
        label: 'Kannauj Roses',
        tierIndex: 1,
        angle: 0.46,
        radiusFrac: 0.85,
        yaw: 0.6,
        scale: 0.6,
        sizePreset: 'M',
        addedAtMs: t0 - 800,
      },
      {
        instanceId: 'hero-curl-t1-a',
        kind: 'choco-shards',
        label: 'Chocolate Curls',
        tierIndex: 1,
        angle: 0.86,
        radiusFrac: 0.87,
        yaw: 1.7,
        scale: 0.58,
        sizePreset: 'M',
        addedAtMs: t0 - 750,
      },
      {
        instanceId: 'hero-rose-t1-b',
        kind: 'roses',
        label: 'Kannauj Roses',
        tierIndex: 1,
        angle: 2.58,
        radiusFrac: 0.85,
        yaw: 2.4,
        scale: 0.58,
        sizePreset: 'M',
        addedAtMs: t0 - 700,
      },
      {
        instanceId: 'hero-rose-t1-c',
        kind: 'roses',
        label: 'Kannauj Roses',
        tierIndex: 1,
        angle: -0.92,
        radiusFrac: 0.85,
        yaw: 3.8,
        scale: 0.58,
        sizePreset: 'M',
        addedAtMs: t0 - 650,
      },
      // Bottom tier ledge (tier 0) — lush foreground accents grounding the tier silhouette
      {
        instanceId: 'hero-rose-t0-a',
        kind: 'roses',
        label: 'Kannauj Roses',
        tierIndex: 0,
        angle: 2.18,
        radiusFrac: 0.87,
        yaw: 1.1,
        scale: 0.62,
        sizePreset: 'M',
        addedAtMs: t0 - 600,
      },
      {
        instanceId: 'hero-curl-t0-a',
        kind: 'choco-shards',
        label: 'Chocolate Curls',
        tierIndex: 0,
        angle: 1.78,
        radiusFrac: 0.88,
        yaw: 0.4,
        scale: 0.6,
        sizePreset: 'M',
        addedAtMs: t0 - 550,
      },
      {
        instanceId: 'hero-rose-t0-b',
        kind: 'roses',
        label: 'Kannauj Roses',
        tierIndex: 0,
        angle: 0.82,
        radiusFrac: 0.87,
        yaw: 2.9,
        scale: 0.62,
        sizePreset: 'M',
        addedAtMs: t0 - 500,
      },
    ];
  });

  // Plaque & Order Details
  const [inscriptionText, setInscriptionText] = useState('Happy Birthday!');
  const [inscriptionStyle, setInscriptionStyle] = useState<CakeInscriptionStyle3D>('Royal Script');
  const [referenceImageUrl, setReferenceImageUrl] = useState('');
  const [referenceImageName, setReferenceImageName] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);

  // Hybrid Live Photorealistic AI Studio Photo Renderer state
  const [stageViewMode, setStageViewMode] = useState<'3d' | 'photo'>('3d');
  const [aiRenderBusy, setAiRenderBusy] = useState(false);
  const [aiRenderUploading, setAiRenderUploading] = useState(false);
  const [aiRenderError, setAiRenderError] = useState<string | null>(null);
  const [aiRenderDataUrl, setAiRenderDataUrl] = useState('');
  const [aiRenderCloudUrl, setAiRenderCloudUrl] = useState('');
  const [aiRenderIsRealPhoto, setAiRenderIsRealPhoto] = useState(false);
  const [aiRenderSummary, setAiRenderSummary] = useState('');
  const [aiRenderLightbox, setAiRenderLightbox] = useState(false);
  const [lockingBusy, setLockingBusy] = useState(false);
  const renderAbortRef = useRef<AbortController | null>(null);

  const [dietaryPreference, setDietaryPreference] = useState('100% Pure Veg · Eggless');
  const [eventDate, setEventDate] = useState<string>(() => {
    const d = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [eventSlot, setEventSlot] = useState(DELIVERY_SLOTS[2]);
  const [chefNotes, setChefNotes] = useState('');
  const [guestName, setGuestName] = useState(defaultCustomerName);
  const [guestPhone, setGuestPhone] = useState(defaultCustomerPhone);

  const [mySubmittedDesigns, setMySubmittedDesigns] = useState<LockedCakeDesign[]>(() =>
    mode === 'storefront' ? readSavedCustomerCakeDesigns() : []
  );

  useEffect(() => {
    return () => {
      renderAbortRef.current?.abort();
    };
  }, []);

  // Sync topping target tier when tier count changes
  useEffect(() => {
    setTargetToppingTier((prev) => Math.min(prev, tiers - 1));
  }, [tiers]);

  // Auto-dismiss polite tier/weight adjustment note after 7s
  useEffect(() => {
    if (!tierWeightNotice) return;
    const t = window.setTimeout(() => setTierWeightNotice(null), 7000);
    return () => window.clearTimeout(t);
  }, [tierWeightNotice]);

  // Re-validate if Admin updates minimum tier weight rules live
  useEffect(() => {
    const minReq = getMinWeightForTiers(tiers, rules);
    if (tiers > 1 && weightKg < minReq) {
      setWeightKg(minReq);
      setTierWeightNotice(
        `${tiers}-Tier cakes require at least ${formatCakeKg(minReq)} kg for stable structure — weight updated to ${formatCakeKg(minReq)} kg.`
      );
    }
  }, [rules, tiers, weightKg]);

  const handleSelectTiers = (nextTier: 1 | 2 | 3) => {
    const minKg = getMinWeightForTiers(nextTier, rules);
    setTiers(nextTier);
    if (nextTier > 1 && weightKg < minKg) {
      setWeightKg(minKg);
      const msg = `${nextTier}-Tier cakes require at least ${formatCakeKg(minKg)} kg for stable structure — weight updated to ${formatCakeKg(minKg)} kg.`;
      setTierWeightNotice(msg);
      onNotify?.(msg);
    } else {
      setTierWeightNotice(null);
    }
  };

  const handleSelectWeight = (nextKg: number) => {
    setWeightKg(nextKg);
    const minRequired = getMinWeightForTiers(tiers, rules);
    if (tiers > 1 && nextKg < minRequired) {
      const safeTier = getMaxAllowedTiersForWeight(nextKg, rules);
      setTiers(safeTier);
      const msg = `Switched to ${safeTier} ${safeTier === 1 ? 'Tier' : 'Tiers'} for ${formatCakeKg(nextKg)} kg weight (${tiers}-Tier cakes start at ${formatCakeKg(minRequired)} kg).`;
      setTierWeightNotice(msg);
      onNotify?.(msg);
    } else {
      setTierWeightNotice(null);
    }
  };

  const applySignaturePresetToStudio = (preset: SignatureCakePreset) => {
    setTitle(preset.title);
    if (OCCASIONS.includes(preset.occasion)) setOccasion(preset.occasion);
    const minExWeight = getMinWeightForTiers(preset.tiers, rules);
    const safeWeight = Math.max(preset.weightKg, minExWeight);
    setTiers(preset.tiers);
    setWeightKg(safeWeight);
    setShape(preset.shape);
    setSelectedFlavorId(
      activeFlavors.some((f) => f.id === preset.flavorId)
        ? preset.flavorId
        : activeFlavors[0]?.id || preset.flavorId
    );
    setFrostingColorHex(preset.frostingColorHex);
    setAccentColorHex(preset.accentColorHex);
    setPipingColorHex(preset.pipingColorHex);
    setTopPipingColorHex(preset.pipingColorHex);
    setBottomPipingColorHex(preset.pipingColorHex);
    setSurfaceFinish(preset.surfaceFinish);
    setDripPlacement(preset.dripPlacement);
    setDripStyle(preset.dripStyle);
    setTopBorderStyle(preset.topBorderStyle);
    setBottomBorderStyle(preset.bottomBorderStyle);
    setSideWrap(preset.sideWrap);
    setCrownTopper(preset.crownTopper);
    setActivePaletteLabel(preset.paletteLabel || 'Signature Cake');
    setActiveLuxuryTheme(null);
    setEdiblePhotoUrl('');
    setEdiblePhotoPlacement('none');
    setSelectedToppingId(null);
    if (preset.recommendedBaseId && availableMaterials.some((m) => m.id === preset.recommendedBaseId)) {
      setBaseId(preset.recommendedBaseId);
    }
    if (preset.recommendedFillingId && availableMaterials.some((m) => m.id === preset.recommendedFillingId)) {
      setFillingId(preset.recommendedFillingId);
    }
    if (preset.recommendedFrostingId && availableMaterials.some((m) => m.id === preset.recommendedFrostingId)) {
      setFrostingId(preset.recommendedFrostingId);
    }
    if (preset.recommendedDecorIds && preset.recommendedDecorIds.length > 0) {
      const validDecors = preset.recommendedDecorIds.filter((id) =>
        availableMaterials.some((m) => m.id === id)
      );
      if (validDecors.length > 0) setDecorIds(validDecors);
    }

    const nowTs = Date.now();
    const includedToppingIds: string[] = [];
    const starters: PlacedTopping3D[] = preset.starterGarnishes.map((g, i) => {
      const instanceId = `sig-starter-${preset.id}-${i}-${nowTs}`;
      includedToppingIds.push(instanceId);
      return {
        instanceId,
        kind: g.kind,
        label: TOPPING_MAP_3D[g.kind]?.label || g.kind,
        tierIndex: Math.min(g.tierIndex, preset.tiers - 1),
        angle: g.angle,
        radiusFrac: g.radiusFrac,
        yaw: i * 0.85,
        scale: TOPPING_SCALE_MAP[g.sizePreset] * 0.82,
        sizePreset: g.sizePreset,
        addedAtMs: nowTs + i,
        isSideWall: g.isSideWall,
      };
    });
    setPlacedToppings(starters);

    setInscriptionText(preset.defaultInscription || 'Happy Birthday!');
    setReferenceImageUrl(preset.referenceImageUrl || '');
    setReferenceImageName(
      preset.referenceImageUrl
        ? `${preset.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.jpg`
        : ''
    );
    setStageViewMode('3d');
    setAiRenderDataUrl('');
    setAiRenderCloudUrl('');
    setAiRenderIsRealPhoto(false);
    setActiveSignatureBase({
      id: preset.id,
      title: preset.title,
      basePriceInr: preset.basePriceInr,
      baseWeightKg: safeWeight,
      baseTiers: preset.tiers,
      baseShape: preset.shape,
      baseFlavorId: preset.flavorId,
      baseSurfaceFinish: preset.surfaceFinish,
      baseDripPlacement: preset.dripPlacement,
      baseDripStyle: preset.dripStyle,
      baseCrownTopper: preset.crownTopper,
      defaultInscription: preset.defaultInscription || 'Happy Birthday!',
      referenceImageUrl: preset.referenceImageUrl || '',
      sourceMenuItemId: preset.sourceMenuItemId,
      includedToppingIds,
    });
    setShowGalleryDrawer(false);
    setTierWeightNotice(
      preset.tiers > 1 && preset.weightKg < minExWeight
        ? `${preset.tiers}-Tier cakes require at least ${formatCakeKg(minExWeight)} kg — weight updated to ${formatCakeKg(minExWeight)} kg.`
        : null
    );
    onNotify?.(
      `Loaded "${preset.title}" (Base ₹${preset.basePriceInr.toLocaleString('en-IN')}) — add extra decor anytime!`
    );
  };

  const applyExampleToStudio = (ex: CakeDesignExample) => {
    applySignaturePresetToStudio(mapExampleToSignaturePreset(ex, rules));
  };

  const loadSubmittedIntoStudio = (saved: LockedCakeDesign) => {
    setTitle(saved.title);
    if (OCCASIONS.includes(saved.occasion)) setOccasion(saved.occasion);
    const minSavedWeight = getMinWeightForTiers(saved.tiers, rules);
    setWeightKg(Math.max(saved.weightKg, minSavedWeight));
    setShape(saved.shape);
    setTiers(saved.tiers);
    setFrostingColorHex(saved.frostingColorHex);
    setAccentColorHex(saved.accentColorHex);
    const basePipeHex = saved.pipingColorHex || saved.topAccentColorHex || saved.accentColorHex;
    setPipingColorHex(basePipeHex);
    setTopPipingColorHex(saved.topAccentColorHex || basePipeHex);
    setBottomPipingColorHex(saved.bottomAccentColorHex || basePipeHex);
    setDripPlacement(saved.dripPlacement || 'All Tiers');
    setDripStyle(saved.dripStyle || 'Classic Glossy');

    if (
      saved.topBorderPro &&
      PIPING_BORDER_PRO_OPTIONS.some((o) => o.id === saved.topBorderPro)
    ) {
      setTopBorderStyle(saved.topBorderPro as PipingBorderPro);
    } else if (saved.topBorderStyle === 'None') {
      setTopBorderStyle('None');
    } else {
      setTopBorderStyle('Pearl Beading');
    }

    if (
      saved.bottomBorderPro &&
      PIPING_BORDER_PRO_OPTIONS.some((o) => o.id === saved.bottomBorderPro)
    ) {
      setBottomBorderStyle(saved.bottomBorderPro as PipingBorderPro);
    } else if (saved.bottomBorderStyle === 'Shell Border' || saved.bottomBorderStyle === 'Ruffle Trim' || saved.bottomBorderStyle === 'None') {
      setBottomBorderStyle(saved.bottomBorderStyle);
    } else {
      setBottomBorderStyle('Pearl Beading');
    }

    if (
      saved.surfaceFinishPro &&
      SURFACE_FINISH_PRO_OPTIONS.some((o) => o.id === saved.surfaceFinishPro)
    ) {
      setSurfaceFinish(saved.surfaceFinishPro as SurfaceFinishPro);
    } else if (saved.surfaceFinish === 'Pearl Lustre') {
      setSurfaceFinish('Pearlescent Shimmer');
    } else {
      setSurfaceFinish('Smooth Royal Fondant');
    }

    if (
      saved.sideWrapStyle &&
      SIDE_WRAP_OPTIONS.some((o) => o.id === saved.sideWrapStyle)
    ) {
      setSideWrap(saved.sideWrapStyle as SideWrapStyle);
    } else {
      setSideWrap('clean');
    }

    if (
      saved.crownTopperKind &&
      CROWN_TOPPER_OPTIONS.some((o) => o.id === saved.crownTopperKind)
    ) {
      setCrownTopper(saved.crownTopperKind as CrownTopperKind);
    } else {
      setCrownTopper('none');
    }

    if (typeof saved.candleNumber === 'number') {
      setCandleNumber(Math.max(0, Math.min(99, saved.candleNumber)));
    }
    setEdiblePhotoUrl(saved.ediblePhotoUrl || '');
    setEdiblePhotoPlacement(saved.ediblePhotoPlacement || 'none');

    setInscriptionText(saved.inscriptionText);
    setInscriptionStyle(saved.inscriptionStyle);
    if (saved.flavorId) setSelectedFlavorId(saved.flavorId);
    setReferenceImageUrl(saved.referenceImageUrl || '');
    setReferenceImageName(saved.referenceImageName || '');
    if (saved.dietaryPreference) setDietaryPreference(saved.dietaryPreference);
    setChefNotes(saved.chefNotes || '');
    if (saved.eventDate) setEventDate(saved.eventDate);
    if (DELIVERY_SLOTS.includes(saved.eventSlot)) setEventSlot(saved.eventSlot);
    if (availableMaterials.some((m) => m.id === saved.baseMaterialId)) setBaseId(saved.baseMaterialId);
    if (availableMaterials.some((m) => m.id === saved.fillingMaterialId)) setFillingId(saved.fillingMaterialId);
    if (availableMaterials.some((m) => m.id === saved.frostingMaterialId)) setFrostingId(saved.frostingMaterialId);
    if (saved.toppings3D && saved.toppings3D.length > 0) {
      setPlacedToppings(
        saved.toppings3D.map((t, i) => {
          const preset: ToppingSizePreset =
            t.sizePreset === 'S' || t.sizePreset === 'L' ? t.sizePreset : 'M';
          return {
            instanceId: `reloaded-${Date.now()}-${i}`,
            kind: (t.id as ToppingKind) in TOPPING_MAP_3D ? (t.id as ToppingKind) : 'roses',
            label: t.label,
            tierIndex: Math.min(t.tierIndex, saved.tiers - 1),
            angle: typeof t.angle === 'number' ? t.angle : (i * 1.15) % (Math.PI * 2),
            radiusFrac: typeof t.radiusFrac === 'number' ? t.radiusFrac : 0.3 + (i % 3) * 0.16,
            yaw: i * 0.7,
            scale: TOPPING_SCALE_MAP[preset],
            sizePreset: preset,
            addedAtMs: Date.now() + i,
            localPos: t.localPos,
            normal: t.normal,
            isSideWall: t.isSideWall,
          };
        })
      );
    }
    setShowSavedDrawer(false);
    onNotify?.(`Reloaded ${saved.lockCode} onto 3D turntable`);
  };

  useEffect(() => {
    if (prefillSignaturePreset) applySignaturePresetToStudio(prefillSignaturePreset);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillSignaturePreset?.id]);

  useEffect(() => {
    if (prefillExample) applyExampleToStudio(prefillExample);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillExample?.id]);

  useEffect(() => {
    if (prefillDesign) {
      setActiveSignatureBase(null);
      loadSubmittedIntoStudio(prefillDesign);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillDesign?.id]);

  useEffect(() => {
    if (mode !== 'storefront') return;
    setMySubmittedDesigns(readSavedCustomerCakeDesigns());
  }, [mode, prefillDesign?.id]);

  const selectedMaterials = useMemo(() => {
    const pickOne = (list: CakeMaterialItem[], id: string) =>
      list.find((m) => m.id === id) ?? list[0];
    const items: CakeMaterialItem[] = [];
    const b = pickOne(byCategory.base, baseId);
    const f = pickOne(byCategory.filling, fillingId);
    const fr = pickOne(byCategory.frosting, frostingId);
    const tp = topperId ? pickOne(byCategory.topper, topperId) : undefined;
    if (b) items.push(b);
    if (f) items.push(f);
    if (fr) items.push(fr);
    byCategory.decor.forEach((d) => {
      if (decorIds.includes(d.id)) items.push(d);
    });
    if (tp) items.push(tp);
    return items;
  }, [byCategory, baseId, fillingId, frostingId, decorIds, topperId]);

  const selectedBaseMat = selectedMaterials.find((m) => m.category === 'base');
  const selectedFillingMat = selectedMaterials.find((m) => m.category === 'filling');

  const pricingResult = useMemo(() => {
    const includedIds = activeSignatureBase
      ? new Set(activeSignatureBase.includedToppingIds)
      : null;
    const counts: Partial<Record<ToppingKind, number>> = {};
    placedToppings.forEach((t) => {
      if (includedIds && includedIds.has(t.instanceId)) return;
      counts[t.kind] = (counts[t.kind] || 0) + 1;
    });
    const isInscriptionCustomized = activeSignatureBase
      ? inscriptionText.trim() !== activeSignatureBase.defaultInscription.trim()
      : true;
    return calculateCustomCakePricing({
      config: activePricing,
      flavorId: selectedFlavorId,
      weightKg,
      tiers,
      shape,
      surfaceFinish,
      dripPlacement,
      dripStyle,
      toppingCounts: counts,
      crownTopper,
      hasInscriptionText: Boolean(inscriptionText.trim()),
      isInscriptionCustomized,
      hasEdiblePhoto: Boolean(ediblePhotoUrl && ediblePhotoPlacement !== 'none'),
      signatureBase: activeSignatureBase,
    });
  }, [
    activePricing,
    activeSignatureBase,
    selectedFlavorId,
    weightKg,
    tiers,
    shape,
    surfaceFinish,
    dripPlacement,
    dripStyle,
    placedToppings,
    crownTopper,
    inscriptionText,
    ediblePhotoUrl,
    ediblePhotoPlacement,
  ]);

  const toppingsAddonPrice = pricingResult.toppingsFee;
  const crownTopperPrice = pricingResult.crownFee;
  const estimatedTotal = pricingResult.total;

  // Memoized 3D stage config
  const cake3DConfig: Cake3DConfig = useMemo(
    () => ({
      shape,
      tiers,
      weightKg,
      frostingColorHex,
      accentColorHex,
      pipingColorHex,
      topPipingColorHex,
      bottomPipingColorHex,
      dripPlacement,
      dripStyle,
      dripLength,
      dripThickness,
      topBorderStyle,
      bottomBorderStyle,
      surfaceFinish,
      sideWrap,
      sideWrapPlacement,
      crownTopper,
      candleNumber,
      ediblePhotoUrl,
      ediblePhotoPlacement,
      inscriptionText,
      inscriptionStyle,
      spongeColorHex: inferSpongeColor(selectedBaseMat?.name),
      fillingColorHex: inferFillingColor(selectedFillingMat?.name),
      spongeLabel: selectedBaseMat?.name || 'Vanilla Sponge',
      fillingLabel: selectedFillingMat?.name || 'Velvet Cream',
      toppings: placedToppings,
      selectedToppingId,
      sliceOpen,
      tapToPlaceActive,
    }),
    [
      shape,
      tiers,
      weightKg,
      frostingColorHex,
      accentColorHex,
      pipingColorHex,
      topPipingColorHex,
      bottomPipingColorHex,
      dripPlacement,
      dripStyle,
      dripLength,
      dripThickness,
      topBorderStyle,
      bottomBorderStyle,
      surfaceFinish,
      sideWrap,
      sideWrapPlacement,
      crownTopper,
      candleNumber,
      ediblePhotoUrl,
      ediblePhotoPlacement,
      inscriptionText,
      inscriptionStyle,
      selectedBaseMat?.name,
      selectedFillingMat?.name,
      placedToppings,
      selectedToppingId,
      sliceOpen,
      tapToPlaceActive,
    ]
  );

  // Interactive Game Drop (auto scatter on selected tier)
  const handleDropTopping = (kind: ToppingKind) => {
    setSelectedBrush(kind);
    if (tapToPlaceActive) {
      // In Tap-to-Place mode, tapping a brush arms it without unexpectedly scattering
      return;
    }
    if (placedToppings.length >= MAX_TOPPINGS) {
      onNotify?.(`Maximum ${MAX_TOPPINGS} garnishes reached — tap Undo or Clear.`);
      return;
    }
    const meta = TOPPING_MAP_3D[kind];
    const safeTier = Math.min(targetToppingTier, tiers - 1);
    const sameTierCount = placedToppings.filter((t) => t.tierIndex === safeTier).length;
    const angle = (sameTierCount * 2.39996 + placedToppings.length * 0.45) % (Math.PI * 2);
    const isTop = safeTier === tiers - 1;
    const radiusFrac = isTop ? 0.24 + (sameTierCount % 3) * 0.22 : 0.78;
    const newItem: PlacedTopping3D = {
      instanceId: `top-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind,
      label: meta.label,
      tierIndex: safeTier,
      angle,
      radiusFrac,
      yaw: Math.random() * Math.PI * 2,
      scale: TOPPING_SCALE_MAP[brushSize],
      sizePreset: brushSize,
      addedAtMs: Date.now(),
    };
    setPlacedToppings((prev) => [...prev, newItem]);
  };

  // Interactive 3D Raycast Surface Placement (Tap anywhere on top or side walls!)
  const handlePlaceAtSurface = (hit: SurfacePlacementHit) => {
    if (placedToppings.length >= MAX_TOPPINGS) {
      onNotify?.(`Maximum ${MAX_TOPPINGS} garnishes reached — tap Undo or Clear.`);
      return;
    }
    const meta = TOPPING_MAP_3D[selectedBrush];
    const newItem: PlacedTopping3D = {
      instanceId: `ray-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: selectedBrush,
      label: meta.label,
      tierIndex: Math.min(hit.tierIndex, tiers - 1),
      angle: hit.angle,
      radiusFrac: hit.isSideWall ? 1.0 : 0.5,
      yaw: Math.random() * Math.PI * 2,
      scale: TOPPING_SCALE_MAP[brushSize],
      sizePreset: brushSize,
      addedAtMs: Date.now(),
      localPos: hit.localPos,
      normal: hit.normal,
      isSideWall: hit.isSideWall,
    };
    setPlacedToppings((prev) => [...prev, newItem]);
  };

  // Auto-Ring preset around outer rim of chosen tier
  const handleAutoRing = () => {
    const remaining = MAX_TOPPINGS - placedToppings.length;
    if (remaining <= 0) {
      onNotify?.(`Maximum ${MAX_TOPPINGS} garnishes reached — tap Undo or Clear.`);
      return;
    }
    const count = Math.min(8, remaining);
    const meta = TOPPING_MAP_3D[selectedBrush];
    const safeTier = Math.min(targetToppingTier, tiers - 1);
    const ringItems: PlacedTopping3D[] = Array.from({ length: count }).map((_, i) => ({
      instanceId: `ring-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
      kind: selectedBrush,
      label: meta.label,
      tierIndex: safeTier,
      angle: (i / count) * Math.PI * 2,
      radiusFrac: safeTier === tiers - 1 ? 0.68 : 0.86,
      yaw: (i / count) * Math.PI * 2,
      scale: TOPPING_SCALE_MAP[brushSize],
      sizePreset: brushSize,
      addedAtMs: Date.now() + i,
    }));
    setPlacedToppings((prev) => [...prev, ...ringItems]);
    onNotify?.(`Placed ${count} ${meta.shortLabel} in a balanced ring!`);
  };

  // Crown Scatter preset artfully across the top tier
  const handleCrownScatter = () => {
    const remaining = MAX_TOPPINGS - placedToppings.length;
    if (remaining <= 0) {
      onNotify?.(`Maximum ${MAX_TOPPINGS} garnishes reached — tap Undo or Clear.`);
      return;
    }
    const count = Math.min(6, remaining);
    const meta = TOPPING_MAP_3D[selectedBrush];
    const topIdx = tiers - 1;
    const scatterItems: PlacedTopping3D[] = Array.from({ length: count }).map((_, i) => ({
      instanceId: `scat-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
      kind: selectedBrush,
      label: meta.label,
      tierIndex: topIdx,
      angle: (i * 2.39996 + 0.3) % (Math.PI * 2),
      radiusFrac: 0.16 + ((i % 3) * 0.2),
      yaw: i * 1.1,
      scale: TOPPING_SCALE_MAP[brushSize],
      sizePreset: brushSize,
      addedAtMs: Date.now() + i,
    }));
    setPlacedToppings((prev) => [...prev, ...scatterItems]);
    onNotify?.(`Scattered ${count} ${meta.shortLabel} across the crown!`);
  };

  const handleSelectTopping = (id: string | null) => {
    setSelectedToppingId(id);
    setConfirmResetAll(false);
  };

  const handleUpdateSelectedScale = (preset: ToppingSizePreset) => {
    if (!selectedToppingId) return;
    setPlacedToppings((prev) =>
      prev.map((item) =>
        item.instanceId === selectedToppingId
          ? { ...item, sizePreset: preset, scale: TOPPING_SCALE_MAP[preset] }
          : item
      )
    );
  };

  const handleRotateSelectedOrLast = () => {
    setPlacedToppings((prev) => {
      if (prev.length === 0) return prev;
      if (selectedToppingId) {
        return prev.map((item) =>
          item.instanceId === selectedToppingId
            ? { ...item, yaw: (item.yaw + Math.PI / 4) % (Math.PI * 2) }
            : item
        );
      }
      const next = prev.slice();
      const last = next[next.length - 1];
      next[next.length - 1] = {
        ...last,
        yaw: (last.yaw + Math.PI / 4) % (Math.PI * 2),
      };
      return next;
    });
  };

  const handleNudgeSelectedTopping = (dx: number, dy: number) => {
    if (!selectedToppingId) return;
    setPlacedToppings((prev) =>
      prev.map((item) => {
        if (item.instanceId !== selectedToppingId) return item;
        if (item.localPos && item.normal) {
          const [lx, ly, lz] = item.localPos;
          if (item.isSideWall) {
            const ang = Math.atan2(lz, lx) + dx * 0.14;
            const horizR = Math.hypot(lx, lz);
            return {
              ...item,
              angle: ang,
              localPos: [Math.cos(ang) * horizR, Math.max(0.08, ly + dy * 0.1), Math.sin(ang) * horizR],
              normal: [Math.cos(ang), item.normal[1], Math.sin(ang)],
            };
          }
          return {
            ...item,
            localPos: [lx + dx * 0.1, ly, lz - dy * 0.1],
          };
        }
        return {
          ...item,
          angle: item.angle + dx * 0.22,
          radiusFrac: Math.max(0.12, Math.min(0.95, item.radiusFrac - dy * 0.12)),
        };
      })
    );
  };

  const handleDeleteSelectedTopping = () => {
    if (!selectedToppingId) return;
    setPlacedToppings((prev) => prev.filter((item) => item.instanceId !== selectedToppingId));
    setSelectedToppingId(null);
  };

  const handleUndoTopping = () => {
    setPlacedToppings((prev) => {
      if (prev.length === 0) return prev;
      const removed = prev[prev.length - 1];
      if (removed.instanceId === selectedToppingId) setSelectedToppingId(null);
      return prev.slice(0, -1);
    });
    setConfirmResetAll(false);
  };

  const handleClearSelectedType = () => {
    const typeLabel = TOPPING_MAP_3D[selectedBrush]?.shortLabel || selectedBrush;
    setPlacedToppings((prev) => {
      const removedCount = prev.filter((t) => t.kind === selectedBrush).length;
      if (removedCount === 0) return prev;
      const next = prev.filter((t) => t.kind !== selectedBrush);
      if (selectedToppingId && !next.some((t) => t.instanceId === selectedToppingId)) {
        setSelectedToppingId(null);
      }
      onNotify?.(`Cleared ${removedCount} ${typeLabel}`);
      return next;
    });
    setConfirmResetAll(false);
  };

  const handleResetAllToppings = () => {
    if (!confirmResetAll) {
      setConfirmResetAll(true);
      return;
    }
    setPlacedToppings([]);
    setSelectedToppingId(null);
    setConfirmResetAll(false);
    onNotify?.('Cleared all garnishes from cake');
  };

  const drawNextSurpriseThemeIndex = (): { themeIdx: number; position: number } => {
    const total = SMART_CAKE_THEMES.length;
    if (surpriseBagRef.current.length === 0) {
      const bag = Array.from({ length: total }, (_, idx) => idx);
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = bag[i];
        bag[i] = bag[j];
        bag[j] = tmp;
      }
      // Guarantee no immediate repeat across reshuffle boundary
      if (bag.length > 1 && bag[bag.length - 1] === lastSurpriseIdxRef.current) {
        const swapWith = 0;
        const tmp = bag[bag.length - 1];
        bag[bag.length - 1] = bag[swapWith];
        bag[swapWith] = tmp;
      }
      surpriseBagRef.current = bag;
    }
    const themeIdx = surpriseBagRef.current.pop() as number;
    lastSurpriseIdxRef.current = themeIdx;
    const position = total - surpriseBagRef.current.length;
    return { themeIdx, position };
  };

  const handleSurpriseMe = () => {
    const { themeIdx, position } = drawNextSurpriseThemeIndex();
    const theme = SMART_CAKE_THEMES[themeIdx];

    if (activeSignatureBase) {
      setActiveSignatureBase(null);
      onClearSignaturePreset?.();
    }
    setActiveLuxuryTheme({
      id: theme.id,
      name: theme.name,
      position,
      total: SMART_CAKE_THEMES.length,
    });
    setTitle(theme.name);
    setTiers(theme.tiers);
    const minThemeWeight = getMinWeightForTiers(theme.tiers, rules);
    if (theme.tiers > 1 && weightKg < minThemeWeight) {
      setWeightKg(minThemeWeight);
      setTierWeightNotice(
        `${theme.tiers}-Tier cakes require at least ${formatCakeKg(minThemeWeight)} kg for stable structure — weight updated to ${formatCakeKg(minThemeWeight)} kg.`
      );
    } else {
      setTierWeightNotice(null);
    }
    setShape(theme.shape);
    setFrostingColorHex(theme.frostingColorHex);
    setAccentColorHex(theme.accentColorHex);
    setPipingColorHex(theme.topPipingColorHex);
    setTopPipingColorHex(theme.topPipingColorHex);
    setBottomPipingColorHex(theme.bottomPipingColorHex);
    setSurfaceFinish(theme.surfaceFinish);
    setDripPlacement(theme.dripPlacement);
    setDripStyle(theme.dripStyle);
    setDripLength(theme.dripLength);
    setDripThickness(theme.dripThickness);
    setTopBorderStyle(theme.topBorderStyle);
    setBottomBorderStyle(theme.bottomBorderStyle);
    setSideWrap(theme.sideWrap);
    setSideWrapPlacement(theme.sideWrapPlacement);
    setCrownTopper(theme.crownTopper);
    setInscriptionText(theme.inscriptionText);
    setActivePaletteLabel(theme.name);
    setSelectedToppingId(null);
    setConfirmResetAll(false);
    setStageViewMode('3d');

    const now = Date.now();
    const generated: PlacedTopping3D[] = [];
    // Keep front plaque safe-zone clear: angle Math.PI/2 (+Z) ± 0.58 rad on plaque's tier
    const plaqueCenter = Math.PI / 2;
    const plaqueHalfArc = 0.58;
    const plaqueTierIdx = theme.tiers >= 2 ? 1 : 0;
    const normalizeAngle = (a: number) => ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const avoidPlaqueSafeZone = (rawAngle: number, radiusFrac: number, isTopTier: boolean): number => {
      const a = normalizeAngle(rawAngle);
      const isNearOuterFront = !isTopTier || radiusFrac >= 0.62;
      if (!isNearOuterFront) return a;
      const diff = a - plaqueCenter;
      if (Math.abs(diff) < plaqueHalfArc) {
        return normalizeAngle(
          diff >= 0 ? plaqueCenter + plaqueHalfArc + 0.08 : plaqueCenter - plaqueHalfArc - 0.08
        );
      }
      return a;
    };

    theme.garnishes.forEach((group, gIdx) => {
      const safeTier = Math.min(group.tierIndex, theme.tiers - 1);
      const isTopTier = safeTier === theme.tiers - 1;
      const isPlaqueTier = safeTier === plaqueTierIdx;
      const meta = TOPPING_MAP_3D[group.kind];
      for (let i = 0; i < group.count; i++) {
        if (generated.length >= MAX_TOPPINGS) break;
        const rawAngle = ((i / group.count) * Math.PI * 2 + gIdx * 0.85) % (Math.PI * 2);
        const radiusFrac = isTopTier
          ? 0.34 + ((i + gIdx) % 3) * 0.17
          : 0.82 + (i % 2) * 0.06;
        const angle = isPlaqueTier
          ? avoidPlaqueSafeZone(rawAngle, radiusFrac, isTopTier)
          : normalizeAngle(rawAngle);
        generated.push({
          instanceId: `surp-${now}-${gIdx}-${i}`,
          kind: group.kind,
          label: meta?.label || group.kind,
          tierIndex: safeTier,
          angle,
          radiusFrac,
          yaw: angle + gIdx * 0.6,
          scale: TOPPING_SCALE_MAP[group.size],
          sizePreset: group.size,
          addedAtMs: now + generated.length,
        });
      }
    });
    setPlacedToppings(generated);
    onNotify?.(`✨ ${theme.name} (${position}/${SMART_CAKE_THEMES.length})`);
  };

  const handleSetCameraPreset = (preset: CameraAnglePreset) => {
    setActiveCamPreset(preset);
    if (preset === 'hero') {
      stageRef.current?.resetCamera();
    } else {
      stageRef.current?.setCameraAngle(preset);
    }
  };

  const handleApplyPalette = (pal: (typeof SIGNATURE_PALETTES_3D)[number]) => {
    setFrostingColorHex(pal.frost);
    setAccentColorHex(pal.accent);
    setPipingColorHex(pal.piping);
    setTopPipingColorHex(pal.piping);
    setBottomPipingColorHex(pal.piping);
    setActivePaletteLabel(pal.label);
    setActiveLuxuryTheme(null);
  };

  // Shared smart cloud image upload flow (used by both Reference Photo & Edible Photo / Logo)
  const uploadCakeImageToCloud = async (
    file: File
  ): Promise<{ url: string; name: string } | null> => {
    if (!file.type.startsWith('image/')) {
      onNotify?.('Please select a valid PNG, JPG, or WEBP image.');
      return null;
    }
    const startMs = Date.now();
    const existingCake = await findExistingCloudAsset(file, {
      preferredProvider: 'cloudinary',
    });
    if (existingCake) {
      await ensureSmoothUploadTiming(startMs, 300);
      return { url: existingCake.url, name: file.name };
    }
    const optimized = await optimizeImageLightweight(file, {
      maxWidth: 1080,
      maxHeight: 1080,
      maxTargetBytes: 240 * 1024,
      quality: 0.9,
      skipGoogleBucket: true,
      skipDedupe: true,
    });
    let hostedUrl = optimized.dataUrl;
    try {
      const res = await fetch('/api/cake-designs/host-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dataUrl: optimized.dataUrl,
          filename: file.name,
          preferredProvider: 'cloudinary',
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          ok?: boolean;
          imageUrl?: string;
          provider?: string;
        };
        if (json.ok && json.imageUrl) {
          hostedUrl = json.imageUrl;
          if (json.imageUrl.startsWith('https://')) {
            const providerId =
              json.provider === 'imagekit' || json.provider === 'cloudflare-r2'
                ? json.provider
                : 'cloudinary';
            registerCloudUploadInCache({
              fileName: file.name,
              url: json.imageUrl,
              provider: providerId,
              providerFileId: json.imageUrl,
              resourceType: 'image',
              mimeType: file.type || 'image/jpeg',
              fileKind: 'image',
              sizeBytes: file.size,
              width: optimized.width,
              height: optimized.height,
            });
          }
        }
      }
    } catch {
      // Offline / local fallback keeps optimized data URL
    }
    return { url: hostedUrl, name: file.name };
  };

  const handleUploadReferenceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingImage(true);
    try {
      const uploaded = await uploadCakeImageToCloud(file);
      if (uploaded) {
        setReferenceImageUrl(uploaded.url);
        setReferenceImageName(uploaded.name);
        onNotify?.('Reference cake photo attached to your 3D design.');
      }
    } catch {
      onNotify?.('Could not upload image. Please try another PNG or JPG.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleUploadEdibleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingEdible(true);
    try {
      const uploaded = await uploadCakeImageToCloud(file);
      if (uploaded) {
        setEdiblePhotoUrl(uploaded.url);
        setEdiblePhotoName(uploaded.name);
        if (ediblePhotoPlacement === 'none') {
          setEdiblePhotoPlacement(crownTopper === 'photo-frame' ? 'none' : 'top-circle');
        }
        onNotify?.('Edible photo sheet applied live onto the 3D cake!');
      }
    } catch {
      onNotify?.('Could not upload edible photo. Please try PNG or JPG.');
    } finally {
      setUploadingEdible(false);
    }
  };

  const dataUrlToImageFile = (dataUrl: string, fileName: string): File => {
    const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
    const mime = match ? match[1] : 'image/png';
    const b64 = match ? match[2] : dataUrl;
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new File([bytes], fileName, { type: mime, lastModified: Date.now() });
  };

  const uploadAiRenderViaCloud = async (dataUrl: string, safeStem: string): Promise<string | null> => {
    const ext = dataUrl.startsWith('data:image/jpeg')
      ? 'jpg'
      : dataUrl.startsWith('data:image/webp')
        ? 'webp'
        : 'png';
    const fileName = `${safeStem}-${Date.now().toString(36)}.${ext}`;
    const rawFile = dataUrlToImageFile(dataUrl, fileName);

    // 1. Primary path: smartCloudUpload (works directly for authenticated staff/admins)
    if (mode === 'admin') {
      try {
        const res = await smartCloudUpload(rawFile, {
          provider: 'cloudinary',
          category: 'cake-orders',
          sectionTitle: 'Cake Orders',
          itemTitle: safeStem,
          forceFreshUpload: true,
        });
        if (res.publicUrl && res.publicUrl.startsWith('https://')) {
          return res.publicUrl;
        }
      } catch {
        // Fall through gracefully to storefront-compatible server hosting route
      }
    }

    // 2. Storefront & fallback path: upload via optimized cloud hosting endpoint
    const hosted = await uploadCakeImageToCloud(rawFile);
    return hosted?.url || null;
  };

  const handleRenderRealPhoto = async () => {
    if (aiRenderBusy) return;
    renderAbortRef.current?.abort();
    const controller = new AbortController();
    renderAbortRef.current = controller;

    setAiRenderBusy(true);
    setAiRenderError(null);

    const groupedToppings = Array.from(
      placedToppings.reduce<Map<string, number>>((acc, t) => {
        acc.set(t.label, (acc.get(t.label) || 0) + 1);
        return acc;
      }, new Map())
    ).map(([label, count]) => ({ label, count }));

    try {
      const res = await fetch('/api/cake-studio/render-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          title: title.trim() || `${activePaletteLabel} Custom Cake`,
          occasion,
          shape,
          tiers,
          weightKg,
          paletteLabel: activePaletteLabel,
          surfaceFinish,
          frostingColorHex,
          accentColorHex,
          pipingColorHex,
          dripPlacement,
          dripStyle,
          topBorderStyle,
          bottomBorderStyle,
          sideWrap,
          crownTopper,
          candleNumber,
          inscriptionText: inscriptionText.trim(),
          inscriptionStyle,
          spongeLabel: selectedBaseMat?.name || 'Vanilla Bean Sponge',
          fillingLabel: selectedFillingMat?.name || 'Silky Truffle Cream',
          dietaryPreference,
          toppings: groupedToppings,
          aspectRatio: '1:1',
        }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        imageDataUrl?: string;
        summary?: string;
        error?: string;
      };

      if (!res.ok || !json.ok || !json.imageDataUrl) {
        throw new Error(json.error || 'Could not render bakery studio photo. Please try again.');
      }

      setAiRenderDataUrl(json.imageDataUrl);
      setAiRenderIsRealPhoto(true);
      setAiRenderSummary(json.summary || `${tiers}-Tier ${shape} · ${weightKg} kg`);
      setStageViewMode('photo');
      setShowDragHint(false);
      onNotify?.('Studio photograph rendered — syncing to order cloud...');

      // Auto-upload final render so Cart, POS, & A4 PDF carry the permanent cloud photo URL
      setAiRenderUploading(true);
      const safeStem = (title.trim() || `custom-${tiers}tier-${shape}`)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 32) || 'studio-cake';

      const cloudUrl = await uploadAiRenderViaCloud(json.imageDataUrl, `real-cake-${safeStem}`);
      if (cloudUrl) {
        setAiRenderCloudUrl(cloudUrl);
        setReferenceImageUrl(cloudUrl);
        setReferenceImageName(`${safeStem}-studio-photo.jpg`);
        onNotify?.('Real studio photo ready & attached to your order!');
      } else {
        setReferenceImageUrl(json.imageDataUrl);
        setReferenceImageName(`${safeStem}-studio-photo.png`);
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      const msg = err instanceof Error ? err.message : 'Could not render studio photograph.';
      setAiRenderError(msg);
      onNotify?.(msg);
    } finally {
      setAiRenderBusy(false);
      setAiRenderUploading(false);
    }
  };

  // Always snap to centered 45° Hero View for crisp 3D PNG blueprint, plus preserve Real AI Bakery Photo separately
  const handleAddToCartOrLock = async () => {
    if (lockingBusy) return;
    if (mode === 'admin') {
      const digits = guestPhone.replace(/\D/g, '');
      if (guestName.trim().length < 2 || digits.length < 10) {
        setActiveTab('toppers');
        onNotify?.('Please enter Customer Name & 10-digit Mobile under Toppers & Plaque.');
        return;
      }
    }

    const minRequired = getMinWeightForTiers(tiers, rules);
    if (tiers > 1 && weightKg < minRequired) {
      setWeightKg(minRequired);
      const msg = `${tiers}-Tier cakes require at least ${formatCakeKg(minRequired)} kg — please confirm the updated weight before locking.`;
      setTierWeightNotice(msg);
      setActiveTab('shape');
      onNotify?.(msg);
      return;
    }

    setLockingBusy(true);
    let hero3DSnapshot: string | undefined;
    try {
      hero3DSnapshot =
        (await stageRef.current?.captureHeroSnapshot()) ||
        stageRef.current?.captureSnapshot() ||
        undefined;
    } finally {
      setLockingBusy(false);
    }

    const realAiPhoto = aiRenderIsRealPhoto ? (aiRenderCloudUrl || aiRenderDataUrl || '') : '';
    const snapshot = hero3DSnapshot || realAiPhoto || undefined;
    const codeSuffix = String(Math.floor(1000 + Math.random() * 9000));
    const lockCode = `#OMS-CAKE-${codeSuffix}`;
    const baseMat = selectedMaterials.find((m) => m.category === 'base');
    const fillMat = selectedMaterials.find((m) => m.category === 'filling');
    const frostMat = selectedMaterials.find((m) => m.category === 'frosting');
    const topperMat = selectedMaterials.find((m) => m.category === 'topper');

    const proMetaNotes: string[] = [`Finish: ${surfaceFinish}`];
    if (dripPlacement !== 'None') {
      proMetaNotes.push(`Drip: ${dripStyle} (${dripPlacement}, ${dripLength}/${dripThickness})`);
    }
    if (topBorderStyle !== 'None' || bottomBorderStyle !== 'None') {
      proMetaNotes.push(
        `Piping: Top ${topBorderStyle} (${topPipingColorHex.toUpperCase()}) / Bottom ${bottomBorderStyle} (${bottomPipingColorHex.toUpperCase()})`
      );
    }
    if (sideWrap !== 'clean') {
      const wLabel = SIDE_WRAP_OPTIONS.find((w) => w.id === sideWrap)?.label || sideWrap;
      proMetaNotes.push(`Wrap: ${wLabel} (${sideWrapPlacement})`);
    }
    if (crownTopper !== 'none') {
      const tLabel = CROWN_TOPPER_OPTIONS.find((o) => o.id === crownTopper)?.label || crownTopper;
      proMetaNotes.push(
        crownTopper === 'number-candles' ? `Topper: Number Candles #${candleNumber}` : `Topper: ${tLabel}`
      );
    }
    if (ediblePhotoUrl && ediblePhotoPlacement !== 'none') {
      proMetaNotes.push(`Edible Print: ${ediblePhotoPlacement}`);
    }
    const mergedChefNotes = [chefNotes.trim(), proMetaNotes.join(' · ')].filter(Boolean).join(' | ');

    const saved: LockedCakeDesign = {
      id: `cake-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      lockCode,
      title: title.trim() || `${activePaletteLabel} Custom Cake`,
      occasion,
      weightKg,
      shape,
      tiers,
      baseMaterialId: baseMat?.id ?? baseId,
      fillingMaterialId: fillMat?.id ?? fillingId,
      frostingMaterialId: frostMat?.id ?? frostingId,
      decorMaterialIds: decorIds,
      topperMaterialId: topperMat?.id,
      materialsSnapshot: selectedMaterials,
      frostingColorHex: frostingColorHex.toUpperCase(),
      accentColorHex: accentColorHex.toUpperCase(),
      topAccentColorHex: topPipingColorHex.toUpperCase(),
      bottomAccentColorHex: bottomPipingColorHex.toUpperCase(),
      pipingColorHex: topPipingColorHex.toUpperCase(),
      dripPlacement: mapDripPlacementLegacy(dripPlacement),
      dripStyle: mapDripStyleLegacy(dripStyle),
      topBorderStyle: mapTopBorderLegacy(topBorderStyle),
      bottomBorderStyle: mapBottomBorderLegacy(bottomBorderStyle),
      sideTexture: mapSideTextureLegacy(sideWrap, surfaceFinish),
      surfaceFinish: mapSurfaceFinishLegacy(surfaceFinish),
      surfaceFinishPro: surfaceFinish,
      topBorderPro: topBorderStyle,
      bottomBorderPro: bottomBorderStyle,
      sideWrapStyle: sideWrap,
      crownTopperKind: crownTopper,
      candleNumber: crownTopper === 'number-candles' ? candleNumber : undefined,
      ediblePhotoUrl: ediblePhotoUrl || undefined,
      ediblePhotoPlacement,
      garnishScatter: placedToppings.length > 0 ? 'Edible Petals' : 'None',
      inscriptionText: inscriptionText.trim() || 'Happy Birthday!',
      inscriptionStyle,
      referenceImageUrl: realAiPhoto || referenceImageUrl.trim() || hero3DSnapshot || '',
      referenceImageName:
        referenceImageName ||
        (realAiPhoto ? `studio-cake-${codeSuffix}.jpg` : hero3DSnapshot ? `3d-cake-${codeSuffix}.png` : undefined),
      snapshotDataUrl: snapshot,
      aiPhotoUrl: realAiPhoto || undefined,
      toppings3D: placedToppings.map((t) => ({
        id: t.kind,
        label: t.label,
        tierIndex: t.tierIndex,
        sizePreset: t.sizePreset,
        angle: t.angle,
        radiusFrac: t.radiusFrac,
        localPos: t.localPos,
        normal: t.normal,
        isSideWall: t.isSideWall,
      })),
      dietaryPreference,
      eventDate,
      eventSlot,
      chefNotes: mergedChefNotes,
      flavorId: pricingResult.baseFlavor.id,
      flavorName: pricingResult.baseFlavor.name,
      signatureSourceMenuItemId: activeSignatureBase?.sourceMenuItemId,
      signatureBaseTitle: pricingResult.isSignatureMode ? activeSignatureBase?.title : undefined,
      signatureBasePrice: pricingResult.isSignatureMode ? pricingResult.signatureBasePrice : undefined,
      signatureExtrasTotal: pricingResult.isSignatureMode ? pricingResult.signatureExtrasTotal : undefined,
      priceBreakdown: pricingResult.lines,
      estimatedTotal,
      locked: true,
      lockedAtIso: new Date().toISOString(),
      status: mode === 'admin' ? 'Chef Approved' : 'Locked by Guest',
      source: mode === 'admin' ? 'Admin Studio' : 'Website',
      customerName: guestName.trim() || 'Guest',
      customerPhone: guestPhone.trim() || '',
    };

    onLockDesign(saved);

    if (mode === 'storefront') {
      const next = upsertSavedCustomerCakeDesign(saved);
      setMySubmittedDesigns(next);
      onSavedDesignsChange?.(next);
      if (onAddLockedCakeToCart) {
        onAddLockedCakeToCart(saved);
      } else {
        onNotify?.(`3D Cake ${saved.lockCode} saved!`);
      }
    } else if (onPushToOrder) {
      onPushToOrder(saved);
      onNotify?.(`Locked 3D Cake ${saved.lockCode} & pushed to Orders!`);
    } else {
      onNotify?.(`Locked 3D Cake ${saved.lockCode} cleanly.`);
    }
  };

  const toppingCounts = useMemo(() => {
    const map: Partial<Record<ToppingKind, number>> = {};
    placedToppings.forEach((t) => {
      map[t.kind] = (map[t.kind] || 0) + 1;
    });
    return map;
  }, [placedToppings]);

  const selectedTopping = useMemo(
    () => (selectedToppingId ? placedToppings.find((t) => t.instanceId === selectedToppingId) ?? null : null),
    [selectedToppingId, placedToppings]
  );

  const activeBrushMeta = TOPPING_MAP_3D[selectedBrush];
  const activeBrushCount = toppingCounts[selectedBrush] || 0;
  const summaryLine = `${weightKg} kg · ${tiers} ${tiers === 1 ? 'Tier' : 'Tiers'} · ${activePaletteLabel}`;

  return (
    <div
      className={`w-full bg-[#FAF5EE] text-[#2C150D] flex flex-col overflow-hidden ${
        mode === 'storefront'
          ? 'h-[calc(100dvh-56px)] md:h-[calc(100dvh-72px)]'
          : 'h-[calc(100dvh-140px)] min-h-[640px] rounded-xl border border-[#DECBB8] shadow-sm'
      }`}
    >
      {/* Hidden upload inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        onChange={(e) => void handleUploadReferenceFile(e)}
        className="hidden"
      />
      <input
        ref={edibleInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        onChange={(e) => void handleUploadEdibleFile(e)}
        className="hidden"
      />

      {/* SPLIT-SCREEN STUDIO WORKSPACE:
          Mobile (<768px): Top 48vh (min 340px) sticky 3D stage + Bottom game dock
          Desktop (>=768px): Left expansive 3D stage + Right 5-tab tool console */}
      <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-[minmax(0,1.28fr)_minmax(390px,468px)] overflow-hidden">
        {/* === 360° LIVE 3D CAKE STAGE === */}
        <section
          aria-label="360 degree live 3D cake stage"
          className="relative h-[48vh] min-h-[340px] max-h-[54vh] md:h-full md:min-h-0 md:max-h-none w-full shrink-0 bg-[#E2D6BF] border-b md:border-b-0 md:border-r border-[#C9B79B] overflow-hidden"
        >
          <Cake3DStage
            ref={stageRef}
            config={cake3DConfig}
            autoRotate={autoRotate && stageViewMode === '3d'}
            onSpinChange={setAutoRotate}
            onInteract={() => setShowDragHint(false)}
            onPlaceAtSurface={handlePlaceAtSurface}
            onSelectTopping={handleSelectTopping}
            className={stageViewMode === 'photo' ? 'opacity-0 pointer-events-none' : 'opacity-100 transition-opacity duration-300'}
          />

          {/* Photorealistic AI DSLR Studio Photo Layer */}
          {(aiRenderDataUrl || aiRenderCloudUrl) && (
            <div
              className={`absolute inset-0 z-[5] bg-[#DDD2BE] flex items-center justify-center transition-opacity duration-300 ${
                stageViewMode === 'photo'
                  ? 'opacity-100 pointer-events-auto'
                  : 'opacity-0 pointer-events-none'
              }`}
            >
              <img
                src={aiRenderCloudUrl || aiRenderDataUrl}
                alt={`Real studio photograph of ${title || activePaletteLabel}`}
                referrerPolicy="no-referrer"
                onClick={() => setAiRenderLightbox(true)}
                className="w-full h-full object-contain cursor-zoom-in select-none"
              />
              {/* Subtle bottom scrim so toggle stays crisp */}
              <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/45 via-black/15 to-transparent pointer-events-none" />
              <button
                type="button"
                onClick={() => setAiRenderLightbox(true)}
                title="Inspect full studio photograph"
                aria-label="Inspect full studio photograph"
                className="absolute bottom-3 right-3 z-10 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/65 hover:bg-black/80 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
              >
                <Expand className="w-3.5 h-3.5 shrink-0" />
                <span>Inspect</span>
              </button>
              <div className="hidden sm:flex absolute bottom-14 left-3 z-10 pointer-events-none items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 text-[#FBE6B4] text-[10.5px] font-medium">
                {aiRenderUploading ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                    <span>Saving studio photo to order...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3 h-3 text-[#F5D8A8] shrink-0" />
                    <span>{aiRenderCloudUrl ? 'Attached to order' : 'Ready to order'}</span>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Developing Studio Photograph Loading Overlay */}
          {aiRenderBusy && (
            <div className="absolute inset-0 z-20 bg-[#231207]/75 flex flex-col items-center justify-center p-6 text-center">
              <div className="w-12 h-12 rounded-full border-2 border-[#D4AF37]/40 border-t-[#F5D8A8] animate-spin mb-3" />
              <p className="font-serif text-base md:text-lg font-bold text-[#FFF6E5]">
                Developing DSLR Studio Photo...
              </p>
              <p className="text-xs text-[#E8D5B5]/90 mt-1 max-w-xs">
                Lighting your {tiers}-tier {shape.toLowerCase()} cake with {surfaceFinish.toLowerCase()} and antique brass stand
              </p>
              <button
                type="button"
                onClick={() => {
                  renderAbortRef.current?.abort();
                  setAiRenderBusy(false);
                }}
                className="mt-4 px-3.5 py-1.5 rounded-full border border-[#E8D5B5]/40 text-[#FFF6E5] text-[11px] font-semibold hover:bg-white/10 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          {/* Top-Left Floating Clickable Price & Weight Breakdown Pill + Signature Cake Reference Badge */}
          <div className="absolute top-3 left-3 z-10 flex flex-col gap-1.5 max-w-[calc(100%-145px)] sm:max-w-[280px]">
            <button
              type="button"
              onClick={() => setShowPriceBreakdown(true)}
              title="Tap to view itemized price breakdown"
              className="pointer-events-auto self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 hover:bg-white border border-[#DECBB8] hover:border-[#C98A1A] shadow-sm cursor-pointer active:scale-95 transition-all"
            >
              <span className="text-sm md:text-base font-bold font-mono tabular-nums text-[#2C150D]">
                ₹{estimatedTotal.toLocaleString('en-IN')}
              </span>
              {pricingResult.isSignatureMode && pricingResult.signatureExtrasTotal > 0 ? (
                <span className="hidden sm:inline text-[10px] font-mono font-bold text-[#8E5B08] bg-[#FFF2CE] px-1.5 py-0.5 rounded-full whitespace-nowrap">
                  Base ₹{pricingResult.signatureBasePrice.toLocaleString('en-IN')} + ₹{pricingResult.signatureExtrasTotal.toLocaleString('en-IN')}
                </span>
              ) : (
                <>
                  <span className="text-[#C7B099]" aria-hidden="true">·</span>
                  <span className="text-xs font-semibold text-[#6E5447] tabular-nums">
                    {weightKg} kg
                  </span>
                </>
              )}
              <ChevronDown className="w-3.5 h-3.5 text-[#A36D10] shrink-0" aria-hidden="true" />
            </button>

            {activeSignatureBase && (
              <div className="pointer-events-auto flex items-center gap-2 p-1.5 pr-2 rounded-xl bg-[#FFFDF8]/95 backdrop-blur-sm border border-[#C98A1A]/55 shadow-md max-w-full">
                {activeSignatureBase.referenceImageUrl ? (
                  <img
                    src={activeSignatureBase.referenceImageUrl}
                    alt={activeSignatureBase.title}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-lg object-cover border border-[#DECBB8] shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-lg bg-[#F5E8D2] text-[#6E4412] flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                )}
                <div className="min-w-0 flex-1 leading-tight">
                  <p className="text-[10.5px] font-bold text-[#2C150D] truncate">
                    {activeSignatureBase.title}
                  </p>
                  <p className="text-[9.5px] font-mono font-semibold text-[#7A5312] truncate">
                    Base ₹{activeSignatureBase.basePriceInr.toLocaleString('en-IN')}
                    {pricingResult.signatureExtrasTotal > 0
                      ? ` + ₹${pricingResult.signatureExtrasTotal.toLocaleString('en-IN')} extra`
                      : ' · Add extra decor'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSignatureBase(null);
                    onClearSignaturePreset?.();
                    onNotify?.('Switched back to full custom cake rate card pricing.');
                  }}
                  title="Switch to custom cake pricing"
                  aria-label="Clear signature cake reference"
                  className="p-1 rounded-full hover:bg-[#F3E6D6] text-[#6E5447] hover:text-[#2C150D] shrink-0 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            {!isStoreOpen && (
              <span className="self-start px-2.5 py-0.5 rounded-full bg-[#2C150D] text-[#F5D8A8] text-[10px] font-medium">
                Pre-order · Opens {storeClosedReopenLabel || 'tomorrow'}
              </span>
            )}
          </div>

          {/* Top-Right Compact Stage Controls + Prominent Gold "Render Real Photo" Button + Mobile Circular Cart Icon */}
          <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={aiRenderBusy}
                onClick={() => void handleRenderRealPhoto()}
                title="Generate a real DSLR bakery studio photograph of your exact custom cake"
                aria-label={aiRenderDataUrl ? 'Re-render Real Studio Photo' : 'Render Real Photo'}
                className="h-9 px-3 sm:px-3.5 rounded-full bg-gradient-to-r from-[#D4AF37] via-[#E8C868] to-[#B8860B] hover:brightness-105 disabled:opacity-65 text-[#231207] border border-[#8E6507]/50 shadow-md inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold active:scale-95 transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                {aiRenderBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : aiRenderDataUrl ? (
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="hidden xs:inline sm:inline">
                  {aiRenderDataUrl ? 'Re-render Photo' : 'Render Real Photo'}
                </span>
                <span className="inline xs:hidden sm:hidden">
                  {aiRenderDataUrl ? 'Re-render' : 'Real Photo'}
                </span>
              </button>
              {stageViewMode === '3d' && (
                <>
                  <button
                    type="button"
                    onClick={() => stageRef.current?.zoomBy(-0.75)}
                    title="Zoom in"
                    aria-label="Zoom in"
                    className="hidden sm:flex w-9 h-9 rounded-full bg-white/95 border border-[#DECBB8] text-[#2C150D] items-center justify-center shadow-sm active:scale-95 transition-transform cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => stageRef.current?.zoomBy(0.75)}
                    title="Zoom out"
                    aria-label="Zoom out"
                    className="hidden sm:flex w-9 h-9 rounded-full bg-white/95 border border-[#DECBB8] text-[#2C150D] items-center justify-center shadow-sm active:scale-95 transition-transform cursor-pointer shrink-0"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoRotate((prev) => !prev)}
                    title={autoRotate ? 'Pause turntable' : 'Spin turntable'}
                    aria-label={autoRotate ? 'Pause turntable' : 'Spin turntable'}
                    className="w-9 h-9 rounded-full bg-white/95 border border-[#DECBB8] text-[#2C150D] flex items-center justify-center shadow-sm active:scale-95 transition-transform cursor-pointer shrink-0"
                  >
                    {autoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => stageRef.current?.resetCamera()}
                    title="Reset view"
                    aria-label="Reset view"
                    className="w-9 h-9 rounded-full bg-white/95 border border-[#DECBB8] text-[#2C150D] flex items-center justify-center shadow-sm active:scale-95 transition-transform cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>

            {/* Mobile-only compact circular Add to Cart / Lock & Send button directly below Reset View */}
            <div className="flex md:hidden flex-col items-center gap-0.5">
              <button
                type="button"
                disabled={lockingBusy}
                onClick={() => void handleAddToCartOrLock()}
                title={mode === 'admin' ? 'Lock & Send Design' : 'Add Custom Cake to Cart'}
                aria-label={mode === 'admin' ? 'Lock and send custom cake design' : 'Add custom cake to cart'}
                className="relative w-10 h-10 rounded-full bg-[#2C150D] text-[#F5D076] border border-[#D4AF37]/60 shadow-lg flex items-center justify-center active:scale-95 transition-transform cursor-pointer disabled:opacity-65"
              >
                {lockingBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#F5D076]" />
                ) : mode === 'admin' ? (
                  <Lock className="w-4 h-4 text-[#F5D076]" />
                ) : (
                  <>
                    <ShoppingBag className="w-[18px] h-[18px] text-[#F5D076]" strokeWidth={2.1} />
                    <span
                      aria-hidden="true"
                      className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#D4AF37] text-[#2C150D] border border-[#2C150D] flex items-center justify-center shadow-sm"
                    >
                      <Plus className="w-2.5 h-2.5" strokeWidth={3} />
                    </span>
                  </>
                )}
              </button>
              <span className="text-[9px] font-bold tracking-wide text-[#2C150D] bg-white/90 px-1.5 py-0.5 rounded-full shadow-sm leading-none pointer-events-none">
                {lockingBusy ? '...' : mode === 'admin' ? 'Lock' : 'Cart'}
              </span>
            </div>
          </div>

          {/* Inline Notice Banner if AI Render hits quota or fails */}
          {aiRenderError && !aiRenderBusy && (
            <div className="absolute top-14 inset-x-3 z-20 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#2C150D]/95 border border-[#D4AF37]/50 text-[#FFF5E4] text-[11px] shadow-md">
              <span className="min-w-0 flex-1 break-words leading-snug">{aiRenderError}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    void (async () => {
                      const snap =
                        (await stageRef.current?.captureHeroSnapshot()) ||
                        stageRef.current?.captureSnapshot();
                      if (snap) {
                        setAiRenderCloudUrl('');
                        setAiRenderIsRealPhoto(false);
                        setAiRenderDataUrl(snap);
                        setAiRenderSummary(`${tiers}-Tier ${shape} · ${weightKg} kg (3D Studio Capture)`);
                        setReferenceImageUrl(snap);
                        setStageViewMode('photo');
                        setAiRenderError(null);
                        onNotify?.('Captured 45° Hero 3D studio snapshot for your order preview!');
                      }
                    })();
                  }}
                  className="px-2.5 py-1 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#E8C868] text-[#231207] text-[10.5px] font-bold cursor-pointer whitespace-nowrap"
                >
                  Use 3D Snapshot
                </button>
                <button
                  type="button"
                  onClick={() => setAiRenderError(null)}
                  aria-label="Dismiss render notice"
                  className="p-1 rounded-full hover:bg-white/10 shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Bottom-Left: 360° Interactive ↔ Real Studio Photo Toggle (once rendered) OR Hint */}
          {aiRenderDataUrl || aiRenderCloudUrl ? (
            <div className="absolute bottom-2.5 left-2.5 sm:bottom-3 sm:left-3 z-10 inline-flex items-center gap-0.5 p-0.5 rounded-full bg-[#2C150D]/90 border border-[#C98A1A]/50 shadow-md">
              <button
                type="button"
                onClick={() => setStageViewMode('3d')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 sm:py-1.5 rounded-full text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  stageViewMode === '3d'
                    ? 'bg-[#FFFDF9] text-[#2C150D] shadow-sm'
                    : 'text-[#F5D8A8] hover:text-white'
                }`}
              >
                <Orbit className="w-3 h-3 shrink-0" />
                <span>360° View</span>
              </button>
              <button
                type="button"
                onClick={() => setStageViewMode('photo')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 sm:py-1.5 rounded-full text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  stageViewMode === 'photo'
                    ? 'bg-gradient-to-r from-[#D4AF37] to-[#E8C868] text-[#231207] shadow-sm'
                    : 'text-[#F5D8A8] hover:text-white'
                }`}
              >
                <Camera className="w-3 h-3 shrink-0" />
                <span>Real Photo</span>
              </button>
            </div>
          ) : tapToPlaceActive ? (
            <div className="absolute bottom-2.5 left-2.5 sm:bottom-3 sm:left-3 z-10 pointer-events-none">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#C98A1A] text-[#2C150D] text-[11px] font-bold shadow-md">
                <MousePointerClick className="w-3.5 h-3.5 shrink-0" />
                Tap cake · {activeBrushMeta.shortLabel} ({brushSize})
              </span>
            </div>
          ) : activeLuxuryTheme && !activeSignatureBase ? (
            <div className="absolute bottom-2.5 left-2.5 sm:bottom-3 sm:left-3 z-10 inline-flex items-center gap-1.5 pl-2.5 pr-1 py-1.5 rounded-full bg-[#2C150D]/95 border border-[#C98A1A]/75 shadow-md max-w-[calc(100%-128px)] sm:max-w-[235px] lg:max-w-[280px]">
              <Sparkles className="w-3 h-3 text-[#F6D379] shrink-0" aria-hidden="true" />
              <span className="text-[11px] font-bold text-[#FFF6E5] leading-none truncate">
                {activeLuxuryTheme.name}
              </span>
              <span className="text-[10px] font-mono font-semibold text-[#E8C574] bg-[#462417] px-1.5 py-0.5 rounded-full shrink-0 leading-none tabular-nums">
                {activeLuxuryTheme.position}/{activeLuxuryTheme.total}
              </span>
              <button
                type="button"
                onClick={handleSurpriseMe}
                title="Shuffle next luxury theme"
                aria-label="Shuffle next luxury theme"
                className="p-0.5 rounded-full bg-[#C98A1A]/25 hover:bg-[#C98A1A]/45 text-[#F6D379] shrink-0 cursor-pointer active:scale-90 transition-transform"
              >
                <Dices className="w-3 h-3" />
              </button>
            </div>
          ) : (
            showDragHint && (
              <div className="absolute bottom-2.5 left-2.5 sm:bottom-3 sm:left-3 z-10 pointer-events-none">
                <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#2C150D]/85 text-[#F5D8A8] text-[11px] font-medium leading-none">
                  <RotateCcw className="w-3 h-3" />
                  360° Drag
                </span>
              </div>
            )
          )}

          {/* Bottom-Center Desktop Camera Angle Pills (Front, Top Crown, 45° Hero, Spin) */}
          {stageViewMode === '3d' && (
            <div className="hidden sm:inline-flex absolute bottom-3 left-1/2 -translate-x-1/2 z-10 items-center gap-0.5 p-0.5 rounded-full bg-white/95 border border-[#DECBB8] shadow-md">
              {([
                { id: 'front' as const, label: 'Front' },
                { id: 'top' as const, label: 'Top Crown' },
                { id: 'hero' as const, label: '45° Hero' },
              ]).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => handleSetCameraPreset(cam.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    activeCamPreset === cam.id
                      ? 'bg-[#2C150D] text-[#FBE6B4]'
                      : 'text-[#5B4236] hover:text-[#2C150D]'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setAutoRotate((prev) => !prev)}
                title={autoRotate ? 'Pause auto-spin' : 'Start auto-spin'}
                aria-label={autoRotate ? 'Pause auto-spin' : 'Start auto-spin'}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  autoRotate
                    ? 'bg-[#C98A1A] text-[#2C150D]'
                    : 'text-[#5B4236] hover:text-[#2C150D]'
                }`}
              >
                {autoRotate ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                <span>Spin</span>
              </button>
            </div>
          )}

          {/* Bottom-Right Slice View Toggle (when viewing 360° stage) */}
          {stageViewMode === '3d' && (
            <div className="absolute bottom-2.5 right-2.5 sm:bottom-3 sm:right-3 z-10">
              <button
                type="button"
                onClick={() => {
                  setSliceOpen((prev) => {
                    const next = !prev;
                    onNotify?.(
                      next
                        ? `Slice opened — showing ${selectedBaseMat?.name || 'Sponge'} & ${selectedFillingMat?.name || 'Cream'} layers`
                        : 'Slice sealed cleanly'
                    );
                    return next;
                  });
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-semibold border shadow-md active:scale-95 transition-all cursor-pointer whitespace-nowrap ${
                  sliceOpen
                    ? 'bg-[#C98A1A] text-[#2C150D] border-[#A36D10]'
                    : 'bg-[#2C150D] text-[#FBE6B4] border-[#C98A1A]/70 hover:bg-[#3F2014]'
                }`}
              >
                <Scissors className="w-3.5 h-3.5 shrink-0" />
                <span>{sliceOpen ? 'Close Slice' : 'Slice View'}</span>
                <span className="hidden sm:inline opacity-80">
                  {sliceOpen ? '· Full 360°' : '(Inside Layers)'}
                </span>
              </button>
            </div>
          )}
        </section>

        {/* === GAME-STYLE 5-TAB TOOL DOCK === */}
        <section
          aria-label="Cake customization studio tools"
          className="w-full min-w-0 flex-1 min-h-0 flex flex-col bg-[#FFFDF9] overflow-hidden"
        >
          {/* Compact Desktop Dock Header */}
          <div className="hidden md:flex items-center justify-between px-4 py-2.5 border-b border-[#EADDCB] bg-[#FAF5EE]">
            <div className="min-w-0">
              <h1 className="font-serif text-base font-bold text-[#2C150D] truncate">
                3D Live Cake Studio
              </h1>
              <p className="text-[11px] text-[#7A6154] truncate">
                100% eggless artisanal kitchen · Spin, slice &amp; decorate in 3D
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleSurpriseMe}
                title={`Try any of ${SMART_CAKE_THEMES.length} luxury cake themes`}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#C98A1A]/70 bg-gradient-to-r from-[#FFF6E5] to-[#F6E1A8] text-[11px] font-bold text-[#2C150D] hover:brightness-95 cursor-pointer whitespace-nowrap active:scale-95 transition-transform"
              >
                <Dices className="w-3.5 h-3.5 shrink-0 text-[#8E6507]" />
                Surprise Me
              </button>
              {activeExamples.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowGalleryDrawer(true)}
                  className="px-2.5 py-1.5 rounded-lg border border-[#DECBB8] bg-white text-[11px] font-semibold text-[#2C150D] hover:border-[#C98A1A] cursor-pointer whitespace-nowrap"
                >
                  Presets
                </button>
              )}
              {mode === 'storefront' && mySubmittedDesigns.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowSavedDrawer(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DECBB8] bg-white text-[11px] font-semibold text-[#2C150D] hover:border-[#C98A1A] cursor-pointer whitespace-nowrap"
                >
                  <Bookmark className="w-3 h-3" />
                  Saved ({mySubmittedDesigns.length})
                </button>
              )}
            </div>
          </div>

          {/* 5 Clean Icon Tabs (One-Thumb Reachable) */}
          <nav
            role="tablist"
            aria-label="Cake studio customization tabs"
            className="grid grid-cols-5 border-b border-[#EADDCB] bg-[#FAF5EE] shrink-0"
          >
            {STUDIO_TABS.map((t) => {
              const Icon = t.icon;
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setActiveTab(t.id);
                    if (t.id !== 'place' && tapToPlaceActive) {
                      setTapToPlaceActive(false);
                    }
                  }}
                  className={`relative min-h-[52px] px-1 py-1.5 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                    isActive
                      ? 'text-[#2C150D] bg-[#FFFDF9]'
                      : 'text-[#846C5F] hover:text-[#2C150D]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#C98A1A]' : 'text-[#8C7365]'
                    }`}
                  />
                  <span className="text-[10.5px] font-semibold whitespace-nowrap leading-none">
                    {t.shortLabel}
                  </span>
                  {isActive && (
                    <span
                      className="absolute bottom-0 inset-x-2 h-0.5 rounded-full bg-[#C98A1A]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Selected Garnish Inline Mini-Toolbar (Tap any placed garnish on the 3D cake) */}
          {selectedTopping && (
            <div className="shrink-0 px-3 py-2 bg-[#FFF6E5] border-b border-[#D4AF37]/60 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#C98A1A] shrink-0" aria-hidden="true" />
                  <span className="text-[11px] font-bold text-[#2C150D] truncate">
                    Selected: {selectedTopping.label}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={handleDeleteSelectedTopping}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#A5374F] text-white text-[10.5px] font-bold cursor-pointer active:scale-95"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedToppingId(null)}
                    aria-label="Close item editor"
                    className="w-6 h-6 rounded-full border border-[#DECBB8] bg-white text-[#5B4236] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between gap-1.5 overflow-x-auto no-scrollbar">
                <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-white border border-[#DECBB8] shrink-0">
                  {(['S', 'M', 'L'] as ToppingSizePreset[]).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => handleUpdateSelectedScale(sz)}
                      className={`w-6 h-6 rounded-full text-[10.5px] font-bold cursor-pointer ${
                        selectedTopping.sizePreset === sz
                          ? 'bg-[#2C150D] text-[#FBE6B4]'
                          : 'text-[#6E5447]'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleRotateSelectedOrLast}
                  className="px-2 py-1 rounded-full border border-[#DECBB8] bg-white text-[10.5px] font-semibold text-[#2C150D] inline-flex items-center gap-1 shrink-0 cursor-pointer active:scale-95"
                >
                  <RotateCw className="w-3 h-3" />
                  Rotate
                </button>
                <div className="inline-flex items-center gap-0.5 shrink-0" aria-label="Nudge position">
                  <button
                    type="button"
                    onClick={() => handleNudgeSelectedTopping(-1, 0)}
                    title="Nudge left"
                    aria-label="Nudge left"
                    className="w-6 h-6 rounded-full border border-[#DECBB8] bg-white text-[#2C150D] flex items-center justify-center cursor-pointer active:scale-90"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNudgeSelectedTopping(0, 1)}
                    title="Nudge up / inward"
                    aria-label="Nudge up"
                    className="w-6 h-6 rounded-full border border-[#DECBB8] bg-white text-[#2C150D] flex items-center justify-center cursor-pointer active:scale-90"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNudgeSelectedTopping(0, -1)}
                    title="Nudge down / outward"
                    aria-label="Nudge down"
                    className="w-6 h-6 rounded-full border border-[#DECBB8] bg-white text-[#2C150D] flex items-center justify-center cursor-pointer active:scale-90"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNudgeSelectedTopping(1, 0)}
                    title="Nudge right"
                    aria-label="Nudge right"
                    className="w-6 h-6 rounded-full border border-[#DECBB8] bg-white text-[#2C150D] flex items-center justify-center cursor-pointer active:scale-90"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Scrollable Active Tab Content */}
          <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:pb-3 space-y-3 overscroll-contain">
            {/* Quick Mobile Actions Bar: Surprise Me + Camera Angles + Presets / Saved */}
            <div className="flex md:hidden items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={handleSurpriseMe}
                title={`Try any of ${SMART_CAKE_THEMES.length} luxury cake themes`}
                className="inline-flex items-center gap-1 py-1.5 px-2.5 rounded-full border border-[#C98A1A]/70 bg-gradient-to-r from-[#FFF6E5] to-[#F6E1A8] text-[11px] font-bold text-[#2C150D] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Dices className="w-3 h-3 text-[#8E6507]" />
                Surprise Me
              </button>
              {([
                { id: 'front' as const, label: 'Front' },
                { id: 'top' as const, label: 'Top' },
                { id: 'hero' as const, label: '45°' },
              ]).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => handleSetCameraPreset(cam.id)}
                  className={`py-1.5 px-2.5 rounded-full border text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                    activeCamPreset === cam.id
                      ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D]'
                      : 'bg-[#FAF5EE] text-[#5B4236] border-[#DECBB8]'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
              {activeExamples.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowGalleryDrawer(true)}
                  className="py-1.5 px-2.5 rounded-full border border-[#DECBB8] bg-[#FAF5EE] text-[11px] font-semibold text-[#2C150D] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Presets
                </button>
              )}
              {mode === 'storefront' && mySubmittedDesigns.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowSavedDrawer(true)}
                  className="py-1.5 px-2.5 rounded-full border border-[#DECBB8] bg-[#FAF5EE] text-[11px] font-semibold text-[#2C150D] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Saved ({mySubmittedDesigns.length})
                </button>
              )}
            </div>

            {/* TAB 1: SHAPE & SURFACE FINISH */}
            {activeTab === 'shape' && (
              <div className="space-y-3">
                <div>
                  <div className="flex items-baseline justify-between mb-1.5">
                    <h2 className="text-[11px] font-bold text-[#2C150D]">Tiers</h2>
                    <span className="text-[11px] text-[#7A6154]">
                      {tiers === 1
                        ? 'Single · Included'
                        : `${tiers === 2 ? 'Classic' : 'Grand'} · +₹${pricingResult.tierFee}`}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([1, 2, 3] as const).map((tierVal) => {
                      const active = tiers === tierVal;
                      const badgeText =
                        tierVal === 1
                          ? '0.5 kg+'
                          : `Min ${formatCakeKg(getMinWeightForTiers(tierVal, rules))} kg`;
                      return (
                        <button
                          key={tierVal}
                          type="button"
                          onClick={() => handleSelectTiers(tierVal)}
                          className={`px-2 py-2 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer active:scale-[0.97] ${
                            active
                              ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D] shadow-sm'
                              : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8] hover:border-[#C98A1A]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap">
                            {renderTierMiniIcon(tierVal, active)}
                            <span>
                              {tierVal} {tierVal === 1 ? 'Tier' : 'Tiers'}
                            </span>
                          </span>
                          <span
                            className={`text-[10px] font-semibold tracking-tight leading-none whitespace-nowrap ${
                              active ? 'text-[#F5D8A8]/90' : 'text-[#8C6A4E]'
                            }`}
                          >
                            {badgeText}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {tierWeightNotice && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex items-start justify-between gap-2 px-2.5 py-2 rounded-xl border border-[#D8A133]/55 bg-[#FEF7E6] text-[#5C3A0E] text-[11px] leading-snug"
                  >
                    <span className="min-w-0 flex-1">{tierWeightNotice}</span>
                    <button
                      type="button"
                      onClick={() => setTierWeightNotice(null)}
                      aria-label="Dismiss weight notice"
                      className="p-0.5 rounded-full hover:bg-[#EBD5A7]/50 text-[#7A5117] shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div>
                  <div className="flex items-baseline justify-between mb-1.5">
                    <h2 className="text-[11px] font-bold text-[#2C150D]">Shape</h2>
                    <span className="text-[11px] text-[#7A6154]">
                      {shape === 'Round' ? 'Round · Included' : `${shape} · +₹${activePricing.customShapeFee}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {SHAPES.map((s) => {
                      const active = shape === s;
                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setShape(s)}
                          className={`px-2.5 py-1.5 rounded-full border inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer active:scale-[0.97] ${
                            active
                              ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D] shadow-sm'
                              : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8] hover:border-[#C98A1A]'
                          }`}
                        >
                          <CakeShapeIcon
                            shape={s}
                            className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#F5D8A8]' : 'text-[#6E5447]'}`}
                          />
                          <span>{s}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-baseline justify-between mb-1.5">
                    <h2 className="text-[11px] font-bold text-[#2C150D]">Base Flavor (Per KG)</h2>
                    <span className="text-[11px] text-[#7A6154] tabular-nums">
                      ₹{pricingResult.baseFlavor.ratePerKg.toLocaleString('en-IN')}/kg
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {activeFlavors.map((fl) => {
                      const active = pricingResult.baseFlavor.id === fl.id;
                      return (
                        <button
                          key={fl.id}
                          type="button"
                          onClick={() => setSelectedFlavorId(fl.id)}
                          className={`px-2.5 py-1.5 rounded-full border inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer active:scale-[0.97] ${
                            active
                              ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D] shadow-sm'
                              : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8] hover:border-[#C98A1A]'
                          }`}
                        >
                          <span>{fl.name}</span>
                          <span className={`font-mono text-[10px] ${active ? 'text-[#F5D8A8]/85' : 'text-[#8C6A4E]'}`}>
                            ₹{fl.ratePerKg}/kg
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-baseline justify-between mb-1.5">
                    <h2 className="text-[11px] font-bold text-[#2C150D]">Weight</h2>
                    <span className="text-[11px] text-[#7A6154] tabular-nums">
                      {tiers > 1 ? `Min ${formatCakeKg(getMinWeightForTiers(tiers, rules))} kg · ` : ''}
                      Serves ~{Math.max(4, Math.round(weightKg * 8))}–{Math.max(6, Math.round(weightKg * 10))} guests
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {weightOptions.map((kg) => {
                      const active = weightKg === kg;
                      const belowTierMin = tiers > 1 && kg < getMinWeightForTiers(tiers, rules);
                      return (
                        <button
                          key={kg}
                          type="button"
                          onClick={() => handleSelectWeight(kg)}
                          title={
                            belowTierMin
                              ? `Switching to ${kg} kg will adjust tiers to ${getMaxAllowedTiersForWeight(kg, rules)}`
                              : undefined
                          }
                          className={`px-2.5 py-1.5 rounded-full border inline-flex items-center gap-1 text-xs font-bold tabular-nums whitespace-nowrap shrink-0 transition-all cursor-pointer active:scale-[0.97] ${
                            active
                              ? 'bg-[#C98A1A] text-[#2C150D] border-[#A36D10] shadow-sm'
                              : belowTierMin
                                ? 'bg-[#FAF5EE]/70 text-[#8A7466] border-dashed border-[#D8C5B2] hover:border-[#C98A1A]'
                                : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8] hover:border-[#C98A1A]'
                          }`}
                        >
                          {formatCakeKg(kg)} kg
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-baseline justify-between mb-1.5">
                    <h2 className="text-[11px] font-bold text-[#2C150D]">Cake Surface Texture</h2>
                    <span className="text-[11px] text-[#7A6154]">
                      {SURFACE_FINISH_PRO_OPTIONS.find((f) => f.id === surfaceFinish)?.shortLabel}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SURFACE_FINISH_PRO_OPTIONS.map((fin) => {
                      const active = surfaceFinish === fin.id;
                      return (
                        <button
                          key={fin.id}
                          type="button"
                          onClick={() => setSurfaceFinish(fin.id)}
                          className={`min-h-[46px] px-2 py-1.5 rounded-xl border flex items-center gap-2 text-left transition-all cursor-pointer active:scale-[0.97] ${
                            active
                              ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D] shadow-sm'
                              : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8] hover:border-[#C98A1A]'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`w-7 h-7 shrink-0 rounded-lg border shadow-inner ${
                              active ? 'border-[#D4AF37]/80' : 'border-[#2C150D]/15'
                            }`}
                            style={getSurfaceTexturePreviewStyle(
                              fin.id,
                              frostingColorHex,
                              accentColorHex
                            )}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center justify-between gap-1 text-[11px] font-bold leading-tight">
                              <span className="truncate">{fin.shortLabel}</span>
                              <span
                                className={`font-mono text-[9.5px] shrink-0 ${
                                  active ? 'text-[#F5D8A8]' : 'text-[#8C6A4E]'
                                }`}
                              >
                                {(activePricing.finishFees[fin.id] ?? 0) > 0
                                  ? `+₹${activePricing.finishFees[fin.id]}`
                                  : 'Free'}
                              </span>
                            </span>
                            <span
                              className={`block text-[10px] leading-tight mt-0.5 truncate ${
                                active ? 'text-[#F5D8A8]/78' : 'text-[#7A6154]'
                              }`}
                            >
                              {fin.desc}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: COLORS & DRIP */}
            {activeTab === 'colors' && (
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <h2 className="text-[11px] font-bold text-[#2C150D]">Signature Palettes</h2>
                    <span className="text-[11px] font-medium text-[#7A6154] truncate max-w-[55%]">
                      {activePaletteLabel}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-1 px-0.5">
                    {SIGNATURE_PALETTES_3D.map((pal) => {
                      const active = activePaletteLabel === pal.label;
                      return (
                        <button
                          key={pal.id}
                          type="button"
                          title={pal.label}
                          aria-label={`Apply ${pal.label} palette`}
                          onClick={() => handleApplyPalette(pal)}
                          className={`relative w-7 h-7 rounded-full shrink-0 border border-black/15 transition-transform cursor-pointer active:scale-95 ${
                            active
                              ? 'ring-2 ring-[#C98A1A] ring-offset-2 ring-offset-[#FFFDF9] scale-105'
                              : 'hover:scale-105'
                          }`}
                          style={{
                            background: `linear-gradient(135deg, ${pal.frost} 50%, ${pal.accent} 50%)`,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <h2 className="text-[11px] font-bold text-[#2C150D]">Outer Frosting</h2>
                    <span className="text-[11px] font-mono text-[#7A6154]">
                      {frostingColorHex.toUpperCase()}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-1 px-0.5">
                    {FROSTING_SWATCHES.map((sw) => {
                      const active = frostingColorHex.toLowerCase() === sw.hex.toLowerCase();
                      return (
                        <button
                          key={sw.hex}
                          type="button"
                          title={sw.name}
                          onClick={() => {
                            setFrostingColorHex(sw.hex);
                            setActivePaletteLabel('Custom Palette');
                          }}
                          className={`w-7 h-7 rounded-full shrink-0 border border-black/15 transition-transform cursor-pointer active:scale-95 ${
                            active
                              ? 'ring-2 ring-[#C98A1A] ring-offset-2 ring-offset-[#FFFDF9] scale-105'
                              : 'hover:scale-105'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                          aria-label={sw.name}
                        />
                      );
                    })}
                    <label
                      title="Custom frosting color"
                      className="relative w-7 h-7 rounded-full shrink-0 border border-dashed border-[#B09880] bg-white flex items-center justify-center cursor-pointer overflow-hidden"
                    >
                      <Palette className="w-3.5 h-3.5 text-[#7A6154] pointer-events-none" />
                      <input
                        type="color"
                        value={frostingColorHex}
                        onChange={(e) => {
                          setFrostingColorHex(e.target.value);
                          setActivePaletteLabel('Custom Palette');
                        }}
                        className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                        aria-label="Pick custom frosting color"
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <h2 className="text-[11px] font-bold text-[#2C150D]">Drip &amp; Ribbon</h2>
                    <span className="text-[11px] font-mono text-[#7A6154]">
                      {accentColorHex.toUpperCase()}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-1 px-0.5">
                    {ACCENT_SWATCHES.map((sw) => {
                      const active = accentColorHex.toLowerCase() === sw.hex.toLowerCase();
                      return (
                        <button
                          key={sw.hex}
                          type="button"
                          title={sw.name}
                          onClick={() => {
                            setAccentColorHex(sw.hex);
                            setActivePaletteLabel('Custom Palette');
                          }}
                          className={`w-7 h-7 rounded-full shrink-0 border border-black/15 transition-transform cursor-pointer active:scale-95 ${
                            active
                              ? 'ring-2 ring-[#C98A1A] ring-offset-2 ring-offset-[#FFFDF9] scale-105'
                              : 'hover:scale-105'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                          aria-label={sw.name}
                        />
                      );
                    })}
                    <label
                      title="Custom drip color"
                      className="relative w-7 h-7 rounded-full shrink-0 border border-dashed border-[#B09880] bg-white flex items-center justify-center cursor-pointer overflow-hidden"
                    >
                      <Palette className="w-3.5 h-3.5 text-[#7A6154] pointer-events-none" />
                      <input
                        type="color"
                        value={accentColorHex}
                        onChange={(e) => {
                          setAccentColorHex(e.target.value);
                          setActivePaletteLabel('Custom Palette');
                        }}
                        className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                        aria-label="Pick custom drip color"
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <h2 className="text-[11px] font-bold text-[#2C150D] mb-1.5">Drip Placement</h2>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {DRIP_PLACEMENT_PRO_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDripPlacement(opt.id)}
                        className={`px-2.5 py-1.5 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all active:scale-[0.97] ${
                          dripPlacement === opt.id
                            ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D] shadow-sm'
                            : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8] hover:border-[#C98A1A]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <h2 className="text-[11px] font-bold text-[#2C150D] mb-1.5">Drip Style (8 Options)</h2>
                  <div className="grid grid-cols-2 gap-1.5">
                    {DRIP_STYLE_PRO_OPTIONS.map((st) => {
                      const active = dripStyle === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setDripStyle(st.id)}
                          className={`px-2 py-1.5 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-2 text-left cursor-pointer transition-all active:scale-[0.97] ${
                            active
                              ? 'bg-[#C98A1A] text-[#2C150D] border-[#A36D10] shadow-sm'
                              : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8] hover:border-[#C98A1A]'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="w-4 h-4 rounded-full shrink-0 border border-black/15 shadow-inner"
                            style={{ background: st.swatch }}
                          />
                          <span className="truncate">{st.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <h2 className="text-[11px] font-bold text-[#2C150D] mb-1.5">Drip Length</h2>
                    <div className="grid grid-cols-3 gap-1">
                      {DRIP_LENGTH_OPTIONS.map((len) => (
                        <button
                          key={len}
                          type="button"
                          onClick={() => setDripLength(len)}
                          className={`py-1.5 rounded-lg border text-[10.5px] font-semibold cursor-pointer ${
                            dripLength === len
                              ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D]'
                              : 'bg-[#FAF5EE] text-[#5B4236] border-[#DECBB8]'
                          }`}
                        >
                          {len}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <h2 className="text-[11px] font-bold text-[#2C150D] mb-1.5">Drip Thickness</h2>
                    <div className="grid grid-cols-3 gap-1">
                      {DRIP_THICKNESS_OPTIONS.map((th) => (
                        <button
                          key={th}
                          type="button"
                          onClick={() => setDripThickness(th)}
                          className={`py-1.5 rounded-lg border text-[10.5px] font-semibold cursor-pointer ${
                            dripThickness === th
                              ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D]'
                              : 'bg-[#FAF5EE] text-[#5B4236] border-[#DECBB8]'
                          }`}
                        >
                          {th}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: INDEPENDENT PIPING BORDERS & 8 SIDE-WALL WRAPS */}
            {activeTab === 'piping' && (
              <div className="space-y-3">
                {/* Top Piping Border + Color */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[11px] font-bold text-[#2C150D]">Top Border</h2>
                    <span className="text-[10.5px] font-mono text-[#7A6154]">
                      {topPipingColorHex.toUpperCase()}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {PIPING_BORDER_PRO_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTopBorderStyle(opt.id)}
                        className={`px-2.5 py-1.5 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-all active:scale-[0.97] ${
                          topBorderStyle === opt.id
                            ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D] shadow-sm'
                            : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8] hover:border-[#C98A1A]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 px-0.5">
                    {PIPING_SWATCHES.map((sw) => {
                      const active = topPipingColorHex.toLowerCase() === sw.hex.toLowerCase();
                      return (
                        <button
                          key={`top-${sw.hex}`}
                          type="button"
                          title={`Top border: ${sw.name}`}
                          onClick={() => {
                            setTopPipingColorHex(sw.hex);
                            setPipingColorHex(sw.hex);
                          }}
                          className={`w-6 h-6 rounded-full shrink-0 border border-black/15 cursor-pointer ${
                            active
                              ? 'ring-2 ring-[#C98A1A] ring-offset-1 ring-offset-[#FFFDF9] scale-105'
                              : 'hover:scale-105'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                          aria-label={`Top border ${sw.name}`}
                        />
                      );
                    })}
                    <label
                      title="Custom top border color"
                      className="relative w-6 h-6 rounded-full shrink-0 border border-dashed border-[#B09880] bg-white flex items-center justify-center cursor-pointer overflow-hidden"
                    >
                      <Palette className="w-3 h-3 text-[#7A6154] pointer-events-none" />
                      <input
                        type="color"
                        value={topPipingColorHex}
                        onChange={(e) => {
                          setTopPipingColorHex(e.target.value);
                          setPipingColorHex(e.target.value);
                        }}
                        className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                        aria-label="Custom top border color"
                      />
                    </label>
                  </div>
                </div>

                {/* Bottom Piping Border + Color */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[11px] font-bold text-[#2C150D]">Bottom Border</h2>
                    <span className="text-[10.5px] font-mono text-[#7A6154]">
                      {bottomPipingColorHex.toUpperCase()}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {PIPING_BORDER_PRO_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setBottomBorderStyle(opt.id)}
                        className={`px-2.5 py-1.5 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-all active:scale-[0.97] ${
                          bottomBorderStyle === opt.id
                            ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D] shadow-sm'
                            : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8] hover:border-[#C98A1A]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 px-0.5">
                    {PIPING_SWATCHES.map((sw) => {
                      const active = bottomPipingColorHex.toLowerCase() === sw.hex.toLowerCase();
                      return (
                        <button
                          key={`bot-${sw.hex}`}
                          type="button"
                          title={`Bottom border: ${sw.name}`}
                          onClick={() => setBottomPipingColorHex(sw.hex)}
                          className={`w-6 h-6 rounded-full shrink-0 border border-black/15 cursor-pointer ${
                            active
                              ? 'ring-2 ring-[#C98A1A] ring-offset-1 ring-offset-[#FFFDF9] scale-105'
                              : 'hover:scale-105'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                          aria-label={`Bottom border ${sw.name}`}
                        />
                      );
                    })}
                    <label
                      title="Custom bottom border color"
                      className="relative w-6 h-6 rounded-full shrink-0 border border-dashed border-[#B09880] bg-white flex items-center justify-center cursor-pointer overflow-hidden"
                    >
                      <Palette className="w-3 h-3 text-[#7A6154] pointer-events-none" />
                      <input
                        type="color"
                        value={bottomPipingColorHex}
                        onChange={(e) => setBottomPipingColorHex(e.target.value)}
                        className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                        aria-label="Custom bottom border color"
                      />
                    </label>
                  </div>
                </div>

                {/* 8 Luxury Side Wraps + Per-Tier Placement */}
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between">
                    <h2 className="text-[11px] font-bold text-[#2C150D]">Side Wraps (8 Styles)</h2>
                    <span className="text-[10.5px] text-[#7A6154] truncate">
                      {SIDE_WRAP_OPTIONS.find((w) => w.id === sideWrap)?.shortDesc}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SIDE_WRAP_OPTIONS.map((wrap) => {
                      const active = sideWrap === wrap.id;
                      return (
                        <button
                          key={wrap.id}
                          type="button"
                          onClick={() => setSideWrap(wrap.id)}
                          className={`px-2.5 py-1.5 rounded-xl border text-left transition-all cursor-pointer active:scale-[0.97] ${
                            active
                              ? 'bg-[#C98A1A] text-[#2C150D] border-[#A36D10] shadow-sm'
                              : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8] hover:border-[#C98A1A]'
                          }`}
                        >
                          <span className="block text-[11px] font-bold leading-tight truncate">
                            {wrap.label}
                          </span>
                          <span className={`block text-[9.5px] leading-tight truncate ${active ? 'text-[#2C150D]/75' : 'text-[#7A6154]'}`}>
                            {wrap.shortDesc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {sideWrap !== 'clean' && (
                    <div className="flex items-center gap-1 pt-0.5">
                      <span className="text-[10.5px] font-semibold text-[#7A6154] mr-1 shrink-0">
                        Apply to:
                      </span>
                      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                        {SIDE_WRAP_PLACEMENT_OPTIONS.map((pl) => (
                          <button
                            key={pl.id}
                            type="button"
                            onClick={() => setSideWrapPlacement(pl.id)}
                            className={`px-2.5 py-1 rounded-full border text-[10.5px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                              sideWrapPlacement === pl.id
                                ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D]'
                                : 'bg-[#FAF5EE] text-[#5B4236] border-[#DECBB8]'
                            }`}
                          >
                            {pl.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: TAP-TO-PLACE ANYWHERE 3D GARNISHES */}
            {activeTab === 'place' && (
              <div className="space-y-2.5">
                {/* Illustrated Visual Topping Row (64x64 Square Icon Tiles) */}
                <div>
                  <div className="flex items-baseline justify-between mb-1.5">
                    <span className="text-[11px] font-bold text-[#2C150D]">
                      {tapToPlaceActive ? 'Select Brush & Tap Cake' : 'Tap to Drop Garnish'}
                    </span>
                    <span className="text-[11px] text-[#7A6154] tabular-nums">
                      {placedToppings.length}/{MAX_TOPPINGS} placed
                    </span>
                  </div>

                  <div className="grid grid-cols-5 gap-1.5 max-h-[214px] overflow-y-auto pr-0.5 pb-1">
                    {TOPPING_CATALOG_3D.map((item) => {
                      const count = toppingCounts[item.id] || 0;
                      const isSelectedBrush = selectedBrush === item.id;
                      const spriteThumbUrl = GARNISH_SPRITE_URLS[item.id];
                      const shortWord = getShortToppingWord(item.id, item.shortLabel);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            handleDropTopping(item.id);
                            setConfirmResetAll(false);
                          }}
                          title={`${item.label} (+₹${activePricing.toppingUnitRates[item.id] ?? item.price}/pc)`}
                          className="group flex flex-col items-center gap-0.5 cursor-pointer active:scale-95 transition-transform"
                        >
                          <span
                            className={`relative w-full aspect-square max-w-[58px] rounded-xl border flex items-center justify-center overflow-hidden shadow-xs transition-all ${
                              isSelectedBrush
                                ? 'bg-[#FFF6E5] border-[#C98A1A] ring-2 ring-[#C98A1A]/60'
                                : 'bg-[#FAF5EE] border-[#DECBB8] group-hover:border-[#C98A1A]'
                            }`}
                          >
                            {spriteThumbUrl ? (
                              <img
                                src={spriteThumbUrl}
                                alt={item.label}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 object-contain select-none"
                              />
                            ) : (
                              renderToppingFallbackIcon(item.id)
                            )}
                            {count > 0 && (
                              <span className="absolute top-0.5 right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#2C150D] text-[#FBE6B4] text-[9.5px] font-bold flex items-center justify-center tabular-nums shadow">
                                {count}
                              </span>
                            )}
                            {tapToPlaceActive && isSelectedBrush && count === 0 && (
                              <span className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-[#C98A1A] text-white flex items-center justify-center shadow">
                                <Check className="w-2.5 h-2.5" />
                              </span>
                            )}
                          </span>
                          <span
                            className={`text-[9.5px] font-semibold leading-tight text-center truncate w-full ${
                              isSelectedBrush ? 'text-[#2C150D]' : 'text-[#6E5447]'
                            }`}
                          >
                            {shortWord}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Compact Tap-to-Place Master Toggle */}
                <button
                  type="button"
                  onClick={() => {
                    setTapToPlaceActive((prev) => {
                      const next = !prev;
                      if (next) {
                        setAutoRotate(false);
                        onNotify?.(
                          `Tap anywhere on the 3D cake walls or top to place ${activeBrushMeta.shortLabel}!`
                        );
                      }
                      return next;
                    });
                  }}
                  className={`w-full min-h-[38px] px-3 py-1.5 rounded-full border flex items-center justify-between gap-2 transition-all cursor-pointer active:scale-[0.98] ${
                    tapToPlaceActive
                      ? 'bg-[#C98A1A] text-[#2C150D] border-[#A36D10] shadow-sm'
                      : 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                    <MousePointerClick className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {tapToPlaceActive ? 'Tap-to-Place ON' : 'Tap-to-Place Anywhere'}
                    </span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      tapToPlaceActive
                        ? 'bg-[#2C150D] text-[#FBE6B4]'
                        : 'bg-[#FBE6B4]/15 text-[#FBE6B4]'
                    }`}
                  >
                    {tapToPlaceActive ? 'ACTIVE' : 'OFF'}
                  </span>
                </button>

                {/* Brush Size S/M/L + Rotate + Smart Clear Controls (Undo / Clear Type / Reset All with Confirm) */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-[#FAF5EE] border border-[#EADDCB] shrink-0">
                    {(['S', 'M', 'L'] as ToppingSizePreset[]).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setBrushSize(sz)}
                        className={`w-6 h-6 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                          brushSize === sz
                            ? 'bg-[#2C150D] text-[#FBE6B4]'
                            : 'text-[#6E5447] hover:text-[#2C150D]'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={placedToppings.length === 0}
                    onClick={handleRotateSelectedOrLast}
                    title="Rotate selected or last placed garnish by 45°"
                    className="px-2.5 py-1.5 rounded-full border border-[#DECBB8] bg-[#FAF5EE] text-[11px] font-semibold text-[#2C150D] inline-flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer active:scale-[0.96]"
                  >
                    <RotateCw className="w-3 h-3" />
                    Rotate
                  </button>
                  <button
                    type="button"
                    disabled={placedToppings.length === 0}
                    onClick={handleUndoTopping}
                    className="px-2.5 py-1.5 rounded-full border border-[#DECBB8] bg-[#FAF5EE] text-[11px] font-semibold text-[#2C150D] inline-flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer"
                  >
                    <Undo2 className="w-3 h-3" />
                    Undo Last
                  </button>
                  <button
                    type="button"
                    disabled={activeBrushCount === 0}
                    onClick={handleClearSelectedType}
                    title={`Clear only ${activeBrushMeta.label}`}
                    className="px-2.5 py-1.5 rounded-full border border-[#E5B6C1] bg-[#FFF5F7] text-[11px] font-semibold text-[#A5374F] inline-flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Clear {activeBrushMeta.shortLabel}
                  </button>
                  {confirmResetAll ? (
                    <div className="inline-flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={handleResetAllToppings}
                        className="px-2.5 py-1.5 rounded-full bg-[#A5374F] text-white text-[11px] font-bold whitespace-nowrap cursor-pointer active:scale-95"
                      >
                        Confirm Reset?
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmResetAll(false)}
                        aria-label="Cancel reset"
                        className="w-6 h-6 rounded-full border border-[#DECBB8] bg-white text-[#5B4236] flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={placedToppings.length === 0}
                      onClick={handleResetAllToppings}
                      className="px-2.5 py-1.5 rounded-full border border-[#DECBB8] bg-[#FAF5EE] text-[11px] font-semibold text-[#6E5447] hover:text-[#A5374F] whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer"
                    >
                      Reset All
                    </button>
                  )}
                </div>
                <p className="text-[10px] text-[#7A6154]">
                  Tip: Tap any placed garnish directly on the 3D cake to select, resize, rotate, nudge, or delete it.
                </p>

                {/* Preset Actions & Drop Tier Strip */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  <button
                    type="button"
                    onClick={handleAutoRing}
                    className="px-2.5 py-1.5 rounded-full border border-[#DECBB8] bg-white hover:border-[#C98A1A] text-xs font-semibold text-[#2C150D] whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.97]"
                  >
                    Auto-Ring
                  </button>
                  <button
                    type="button"
                    onClick={handleCrownScatter}
                    className="px-2.5 py-1.5 rounded-full border border-[#DECBB8] bg-white hover:border-[#C98A1A] text-xs font-semibold text-[#2C150D] whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.97]"
                  >
                    Crown Scatter
                  </button>
                  {tiers > 1 &&
                    !tapToPlaceActive &&
                    Array.from({ length: tiers }).map((_, idx) => {
                      const tierLabel =
                        idx === tiers - 1 ? 'Top' : idx === 0 ? 'Bottom' : 'Middle';
                      const active = targetToppingTier === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setTargetToppingTier(idx)}
                          className={`px-2.5 py-1.5 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D]'
                              : 'bg-[#FAF5EE] text-[#6E5447] border-[#EADDCB] hover:text-[#2C150D]'
                          }`}
                        >
                          {tierLabel}
                        </button>
                      );
                    })}
                </div>
              </div>
            )}

            {/* TAB 5: GRAND TOPPERS, EDIBLE PHOTO & PLAQUE */}
            {activeTab === 'toppers' && (
              <div className="space-y-4">
                {/* Grand Crown Toppers */}
                <div>
                  <div className="flex items-baseline justify-between mb-2">
                    <h2 className="text-xs font-bold text-[#2C150D]">
                      Grand Crown Topper (Top Slot)
                    </h2>
                    <span className="text-[10.5px] text-[#7A6154] tabular-nums">
                      {crownTopperPrice > 0 ? `+₹${crownTopperPrice}` : 'Optional'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {CROWN_TOPPER_OPTIONS.map((opt) => {
                      const active = crownTopper === opt.id;
                      const optPrice = opt.id === 'none' ? 0 : (activePricing.crownTopperFees[opt.id] ?? opt.price);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setCrownTopper(opt.id)}
                          className={`min-h-[46px] px-3 py-2 rounded-xl border text-left transition-all cursor-pointer active:scale-[0.97] ${
                            active
                              ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D] shadow-sm'
                              : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8] hover:border-[#C98A1A]'
                          }`}
                        >
                          <span className="block text-[11.5px] font-bold leading-tight">
                            {opt.label}
                          </span>
                          <span
                            className={`block text-[10px] mt-0.5 tabular-nums ${
                              active ? 'text-[#F5D8A8]/75' : 'text-[#7A6154]'
                            }`}
                          >
                            {optPrice === 0 ? 'Free' : `+₹${optPrice}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {crownTopper === 'number-candles' && (
                    <div className="mt-2.5 flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#FAF5EE] border border-[#DECBB8]">
                      <span className="text-xs font-bold text-[#2C150D]">
                        Candle Number (0–99)
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setCandleNumber((n) => Math.max(0, n - 1))}
                          className="w-8 h-8 rounded-lg bg-white border border-[#DECBB8] flex items-center justify-center cursor-pointer"
                          aria-label="Decrease candle number"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={99}
                          value={candleNumber}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            if (Number.isNaN(val)) setCandleNumber(0);
                            else setCandleNumber(Math.max(0, Math.min(99, val)));
                          }}
                          className="w-14 text-center py-1 rounded-lg border border-[#DECBB8] bg-white text-sm font-bold font-mono tabular-nums text-[#2C150D]"
                          aria-label="Candle number"
                        />
                        <button
                          type="button"
                          onClick={() => setCandleNumber((n) => Math.min(99, n + 1))}
                          className="w-8 h-8 rounded-lg bg-white border border-[#DECBB8] flex items-center justify-center cursor-pointer"
                          aria-label="Increase candle number"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Edible Photo / Logo Print Upload */}
                <div className="rounded-xl border border-[#DECBB8] bg-[#FAF5EE] p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-xs font-bold text-[#2C150D] flex items-center gap-1.5">
                        <ImagePlus className="w-3.5 h-3.5 text-[#C98A1A] shrink-0" />
                        Edible Photo / Logo Print
                      </h2>
                      <p className="text-[10.5px] text-[#7A6154]">
                        Rendered live on a wafer sheet or plaque (+₹180)
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={uploadingEdible}
                      onClick={() => edibleInputRef.current?.click()}
                      className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2C150D] text-[#FBE6B4] text-[11px] font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      {uploadingEdible ? 'Uploading...' : ediblePhotoUrl ? 'Replace' : 'Upload Photo'}
                    </button>
                  </div>

                  {ediblePhotoUrl && (
                    <div className="flex items-center gap-2.5 bg-white rounded-lg p-1.5 border border-[#EADDCB]">
                      <img
                        src={ediblePhotoUrl}
                        alt="Edible cake print"
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded object-cover shrink-0"
                      />
                      <span className="text-[11px] text-[#5B4236] truncate flex-1">
                        {ediblePhotoName || 'Edible wafer print attached'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEdiblePhotoUrl('');
                          setEdiblePhotoName('');
                          setEdiblePhotoPlacement('none');
                        }}
                        className="p-1 text-[#A5374F] cursor-pointer"
                        aria-label="Remove edible photo"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-4 gap-1.5">
                    {EDIBLE_PLACEMENT_OPTIONS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setEdiblePhotoPlacement(p.id)}
                        className={`py-1.5 px-1 rounded-lg border text-[10.5px] font-semibold cursor-pointer whitespace-nowrap ${
                          ediblePhotoPlacement === p.id
                            ? 'bg-[#C98A1A] text-[#2C150D] border-[#A36D10]'
                            : 'bg-white text-[#6E5447] border-[#DECBB8]'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live 3D Royal Name Plaque */}
                <div>
                  <div className="flex items-baseline justify-between mb-1.5">
                    <label htmlFor="plaque-msg" className="text-xs font-bold text-[#2C150D]">
                      Live 3D Royal Name Plaque
                    </label>
                    <span className="text-[10px] text-[#7A6154] tabular-nums">
                      {inscriptionText.length}/32
                    </span>
                  </div>
                  <input
                    id="plaque-msg"
                    type="text"
                    maxLength={32}
                    value={inscriptionText}
                    onChange={(e) => setInscriptionText(e.target.value)}
                    placeholder="Happy Birthday Aarav!"
                    className="w-full px-3 py-2.5 rounded-xl border border-[#DECBB8] bg-white text-sm font-medium text-[#2C150D] focus:outline-none focus:ring-2 focus:ring-[#C98A1A]/40"
                  />
                  <div className="grid grid-cols-3 gap-1.5 mt-2">
                    {INSCRIPTION_STYLES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setInscriptionStyle(st)}
                        className={`py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                          inscriptionStyle === st
                            ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D]'
                            : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sponge & Filling (Live updates Slice View!) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="cake-sponge-sel" className="block text-xs font-bold text-[#2C150D] mb-1">
                      Sponge Base (Slice Layer)
                    </label>
                    <select
                      id="cake-sponge-sel"
                      value={baseId}
                      onChange={(e) => setBaseId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#DECBB8] bg-white text-xs text-[#2C150D]"
                    >
                      {byCategory.base.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} {m.priceDelta > 0 ? `(+₹${m.priceDelta})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cake-fill-sel" className="block text-xs font-bold text-[#2C150D] mb-1">
                      Inner Cream / Filling
                    </label>
                    <select
                      id="cake-fill-sel"
                      value={fillingId}
                      onChange={(e) => setFillingId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#DECBB8] bg-white text-xs text-[#2C150D]"
                    >
                      {byCategory.filling.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} {m.priceDelta > 0 ? `(+₹${m.priceDelta})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="cake-date" className="block text-xs font-bold text-[#2C150D] mb-1">
                      Celebration Date
                    </label>
                    <input
                      id="cake-date"
                      type="date"
                      value={eventDate}
                      min={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#DECBB8] bg-white text-xs text-[#2C150D]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cake-slot" className="block text-xs font-bold text-[#2C150D] mb-1">
                      Delivery / Pickup Slot
                    </label>
                    <select
                      id="cake-slot"
                      value={eventSlot}
                      onChange={(e) => setEventSlot(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#DECBB8] bg-white text-xs text-[#2C150D]"
                    >
                      {DELIVERY_SLOTS.map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="cake-title-input" className="block text-xs font-bold text-[#2C150D] mb-1">
                    Cake Name / Occasion
                  </label>
                  <input
                    id="cake-title-input"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Signature Birthday Celebration Cake"
                    className="w-full px-3 py-2 rounded-xl border border-[#DECBB8] bg-white text-xs text-[#2C150D]"
                  />
                </div>

                {/* Optional Reference Photo Upload */}
                <div className="rounded-xl border border-dashed border-[#D1B89E] bg-[#FAF5EE] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#2C150D]">
                      Reference Photo (Optional)
                    </span>
                    <button
                      type="button"
                      disabled={uploadingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2C150D] text-[#FBE6B4] text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      {uploadingImage ? 'Uploading...' : referenceImageUrl ? 'Change' : 'Upload'}
                    </button>
                  </div>
                  {referenceImageUrl && (
                    <div className="flex items-center gap-2.5 bg-white rounded-lg p-1.5 border border-[#EADDCB]">
                      <img
                        src={referenceImageUrl}
                        alt="Reference cake"
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded object-cover shrink-0"
                      />
                      <span className="text-[11px] text-[#5B4236] truncate flex-1">
                        {referenceImageName || 'Attached reference image'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setReferenceImageUrl('');
                          setReferenceImageName('');
                        }}
                        className="p-1 text-[#A5374F] cursor-pointer"
                        aria-label="Remove reference image"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                  <ImageUrlInputBar
                    compact
                    showLibraryButton={false}
                    placeholder="Or paste reference image URL..."
                    onApply={(url) => {
                      setReferenceImageUrl(url);
                      setReferenceImageName('Reference URL');
                    }}
                    onError={(msg) => onNotify?.(msg)}
                  />
                </div>

                {/* Admin / Guest Contact Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="cake-guest-name" className="block text-xs font-bold text-[#2C150D] mb-1">
                      {mode === 'admin' ? 'Customer Name *' : 'Your Name'}
                    </label>
                    <input
                      id="cake-guest-name"
                      type="text"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Full Name"
                      className="w-full px-3 py-2 rounded-xl border border-[#DECBB8] bg-white text-xs text-[#2C150D]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cake-guest-phone" className="block text-xs font-bold text-[#2C150D] mb-1">
                      {mode === 'admin' ? 'Customer Mobile *' : 'WhatsApp Mobile'}
                    </label>
                    <input
                      id="cake-guest-phone"
                      type="tel"
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder="10-digit mobile"
                      className="w-full px-3 py-2 rounded-xl border border-[#DECBB8] bg-white text-xs text-[#2C150D]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="cake-chef-notes" className="block text-xs font-bold text-[#2C150D] mb-1">
                    Chef Instructions / Dietary Notes
                  </label>
                  <textarea
                    id="cake-chef-notes"
                    rows={2}
                    value={chefNotes}
                    onChange={(e) => setChefNotes(e.target.value)}
                    placeholder="Less sweet cream, nut allergy note, candle request..."
                    className="w-full px-3 py-2 rounded-xl border border-[#DECBB8] bg-white text-xs text-[#2C150D] resize-none"
                  />
                </div>
              </div>
            )}
          </div>

          {/* STICKY BOTTOM ACTION BAR (Desktop only; mobile uses sleek circular Cart icon in top-right stage) */}
          <div className="hidden md:flex w-full shrink-0 box-border px-4 py-3 border-t border-[#DECBB8]/40 bg-[#2C150D] text-[#FAF5EE] items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setShowPriceBreakdown(true)}
              title="Tap to see itemized price breakdown"
              className="flex-1 min-w-0 flex flex-col justify-center gap-0.5 leading-tight text-left cursor-pointer hover:opacity-90 transition-opacity"
            >
              <div className="flex items-baseline gap-2 min-w-0">
                <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#FBE6B4] leading-tight shrink-0 underline decoration-[#FBE6B4]/40 underline-offset-2">
                  ₹{estimatedTotal.toLocaleString('en-IN')}
                </span>
                <span className="text-[11px] text-[#E6D4C0] leading-tight truncate">
                  {pricingResult.isSignatureMode
                    ? pricingResult.signatureExtrasTotal > 0
                      ? `Base ₹${pricingResult.signatureBasePrice.toLocaleString('en-IN')} + ₹${pricingResult.signatureExtrasTotal.toLocaleString('en-IN')}`
                      : 'Base locked · Breakdown'
                    : toppingsAddonPrice > 0
                      ? `${placedToppings.length} garnishes · Breakdown`
                      : 'View breakdown'}
                </span>
              </div>
              <p className="text-[11px] text-[#D8C2AE] leading-tight truncate">
                {pricingResult.isSignatureMode && activeSignatureBase
                  ? `${activeSignatureBase.title} · ${weightKg} kg`
                  : `${pricingResult.baseFlavor.name} · ${summaryLine}`}
              </p>
            </button>
            <button
              type="button"
              disabled={lockingBusy}
              onClick={() => void handleAddToCartOrLock()}
              className="shrink-0 px-4 md:px-5 py-2.5 rounded-full bg-gradient-to-r from-[#D8A133] to-[#C98A1A] disabled:opacity-75 text-[#2C150D] text-xs md:text-sm font-bold leading-none inline-flex items-center justify-center gap-1.5 shadow-lg active:scale-[0.97] transition-transform cursor-pointer whitespace-nowrap"
            >
              {mode === 'admin' ? (
                <>
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>{lockingBusy ? 'Capturing...' : 'Lock & Send'}</span>
                </>
              ) : (
                <>
                  <span>{lockingBusy ? 'Capturing...' : 'Add to Cart'}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </>
              )}
            </button>
          </div>
        </section>
      </div>

      {/* TRANSPARENT ITEMIZED PRICE BREAKDOWN POPOVER */}
      {showPriceBreakdown &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Custom Cake Price Breakdown"
            onClick={() => setShowPriceBreakdown(false)}
            className="fixed inset-0 z-[135] bg-black/60 flex items-end md:items-center justify-center p-0 md:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-[#FFFDF9] rounded-t-2xl md:rounded-2xl border border-[#DECBB8] shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
            >
              <div className="px-4 py-3 bg-[#2C150D] text-[#FAF5EE] flex items-center justify-between">
                <div>
                  <h3 className="font-serif text-base font-bold text-[#FBE6B4]">
                    Price Breakdown
                  </h3>
                  <p className="text-[11px] text-[#D8C2AE]">
                    {weightKg} kg · {tiers} {tiers === 1 ? 'Tier' : 'Tiers'} · {shape} · {pricingResult.baseFlavor.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPriceBreakdown(false)}
                  aria-label="Close price breakdown"
                  className="p-1.5 rounded-full hover:bg-white/10 text-[#FAF5EE] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-2.5 overflow-y-auto">
                {pricingResult.isSignatureMode && activeSignatureBase && (
                  <div className="rounded-xl bg-[#FFF6E2] border border-[#D4AF37]/60 p-3 space-y-1 text-xs">
                    <div className="flex items-baseline justify-between gap-2 text-[#2C150D]">
                      <span className="font-semibold">
                        Signature Base Cake ({activeSignatureBase.title})
                      </span>
                      <span className="font-mono font-bold tabular-nums shrink-0">
                        ₹{pricingResult.signatureBasePrice.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2 text-[#8E5B08]">
                      <span className="font-semibold">+ Extra Toppings &amp; Customizations</span>
                      <span className="font-mono font-bold tabular-nums shrink-0">
                        +₹{pricingResult.signatureExtrasTotal.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="pt-1 border-t border-[#D4AF37]/40 flex items-baseline justify-between gap-2 text-[#2C150D] font-bold">
                      <span>Total</span>
                      <span className="font-mono tabular-nums">
                        ₹{estimatedTotal.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                )}

                {pricingResult.lines.map((line) => (
                  <div
                    key={line.id}
                    className="flex items-start justify-between gap-3 py-1.5 border-b border-[#EFE3D3] last:border-b-0"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#2C150D]">{line.label}</p>
                      {line.detail && (
                        <p className="text-[11px] text-[#7A6154] leading-snug">{line.detail}</p>
                      )}
                    </div>
                    <span className="font-mono text-xs font-bold text-[#2C150D] tabular-nums shrink-0">
                      {pricingResult.isSignatureMode && line.id !== 'signature-base' ? '+' : ''}₹{line.amount.toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}

                <div className="pt-3 mt-1 border-t-2 border-[#C98A1A]/50 flex items-baseline justify-between">
                  <span className="text-sm font-bold text-[#2C150D]">
                    {pricingResult.isSignatureMode ? 'Total' : 'Estimated Total'}
                  </span>
                  <span className="font-mono text-lg font-bold text-[#2C150D] tabular-nums">
                    ₹{estimatedTotal.toLocaleString('en-IN')}
                  </span>
                </div>
                <p className="text-[10.5px] text-[#7A6154]">
                  {pricingResult.isSignatureMode
                    ? 'Starting design price is locked to the signature cake. Extra decor & upgrades use your live store rate card.'
                    : 'Live pricing synced with store rate card. Applicable GST calculated at checkout.'}
                </p>
              </div>

              <div className="px-4 py-3 bg-[#FAF5EE] border-t border-[#DECBB8] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPriceBreakdown(false)}
                  className="px-4 py-2 rounded-full bg-[#2C150D] text-[#FBE6B4] text-xs font-bold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* INSPIRATION PRESETS MODAL */}
      {showGalleryDrawer &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Cake inspiration presets"
            onClick={() => setShowGalleryDrawer(false)}
            className="fixed inset-0 z-[120] bg-black/55 flex items-end md:items-center justify-center p-0 md:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[82vh] bg-[#FFFDF9] rounded-t-2xl md:rounded-2xl border border-[#DECBB8] flex flex-col overflow-hidden shadow-2xl"
            >
              <div className="px-4 py-3 border-b border-[#EADDCB] flex items-center justify-between bg-[#FAF5EE]">
                <h2 className="font-serif text-base font-bold text-[#2C150D]">
                  Load a Signature Preset onto 3D Stage
                </h2>
                <button
                  type="button"
                  onClick={() => setShowGalleryDrawer(false)}
                  className="p-1.5 rounded-full hover:bg-black/5 cursor-pointer"
                  aria-label="Close presets"
                >
                  <X className="w-4 h-4 text-[#2C150D]" />
                </button>
              </div>
              <div className="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeExamples.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => applyExampleToStudio(ex)}
                    className="rounded-xl border border-[#DECBB8] bg-white overflow-hidden text-left hover:border-[#C98A1A] transition-colors cursor-pointer flex flex-col"
                  >
                    <div className="h-32 bg-[#F6EDE1] overflow-hidden">
                      <img
                        src={ex.imageUrl}
                        alt={ex.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-3">
                      <p className="text-xs font-bold text-[#2C150D] truncate">{ex.title}</p>
                      <p className="text-[11px] text-[#7A6154] mt-0.5">
                        {ex.weightKg} kg · {ex.tiers} {ex.tiers === 1 ? 'Tier' : 'Tiers'} · {ex.shape}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* SAVED DESIGNS MODAL */}
      {showSavedDrawer &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Saved custom cakes"
            onClick={() => setShowSavedDrawer(false)}
            className="fixed inset-0 z-[120] bg-black/55 flex items-end md:items-center justify-center p-0 md:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[78vh] bg-[#FFFDF9] rounded-t-2xl md:rounded-2xl border border-[#DECBB8] flex flex-col overflow-hidden shadow-2xl"
            >
              <div className="px-4 py-3 border-b border-[#EADDCB] flex items-center justify-between bg-[#FAF5EE]">
                <h2 className="font-serif text-base font-bold text-[#2C150D]">
                  Your Saved 3D Cakes
                </h2>
                <button
                  type="button"
                  onClick={() => setShowSavedDrawer(false)}
                  className="p-1.5 rounded-full hover:bg-black/5 cursor-pointer"
                  aria-label="Close saved designs"
                >
                  <X className="w-4 h-4 text-[#2C150D]" />
                </button>
              </div>
              <div className="p-4 overflow-y-auto space-y-2.5">
                {mySubmittedDesigns.map((saved) => (
                  <div
                    key={saved.id}
                    className="rounded-xl border border-[#DECBB8] bg-white p-2.5 flex items-center gap-3"
                  >
                    {(saved.snapshotDataUrl || saved.referenceImageUrl) && (
                      <img
                        src={saved.snapshotDataUrl || saved.referenceImageUrl}
                        alt={saved.title}
                        referrerPolicy="no-referrer"
                        className="w-14 h-14 rounded-lg object-cover bg-[#F6EDE1] shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#2C150D] truncate">{saved.title}</p>
                      <p className="text-[11px] text-[#7A6154]">
                        {saved.weightKg} kg · {saved.tiers} Tiers · ₹{saved.estimatedTotal.toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => loadSubmittedIntoStudio(saved)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#2C150D] text-[#FBE6B4] text-[11px] font-semibold cursor-pointer"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = deleteSavedCustomerCakeDesign(saved.id);
                          setMySubmittedDesigns(next);
                          onSavedDesignsChange?.(next);
                        }}
                        className="p-1.5 rounded-lg text-[#A5374F] hover:bg-[#FAF5EE] cursor-pointer"
                        aria-label="Delete saved design"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Fullscreen Lightbox for Real Studio Photograph */}
      {aiRenderLightbox &&
        (aiRenderCloudUrl || aiRenderDataUrl) &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Real bakery studio photograph preview"
            onClick={() => setAiRenderLightbox(false)}
            className="fixed inset-0 z-[130] bg-black/85 flex items-center justify-center p-4 sm:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[92vh] rounded-2xl bg-[#FFFDF9] border border-[#DECBB8] overflow-hidden shadow-2xl flex flex-col"
            >
              <div className="relative bg-[#DDD2BE] flex-1 min-h-[300px] max-h-[72vh] flex items-center justify-center overflow-hidden">
                <img
                  src={aiRenderCloudUrl || aiRenderDataUrl}
                  alt={aiRenderSummary || title || 'Real studio cake photo'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
                <button
                  type="button"
                  onClick={() => setAiRenderLightbox(false)}
                  aria-label="Close studio photo preview"
                  className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-[#FAF5EE] border-t border-[#EADDCB]">
                <div className="min-w-0">
                  <p className="font-serif text-sm font-bold text-[#2C150D] truncate">
                    {title || activePaletteLabel}
                  </p>
                  <p className="text-[11px] text-[#7A6154] truncate">
                    {aiRenderSummary || summaryLine}
                    {aiRenderCloudUrl ? ' · Saved to cloud order' : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={aiRenderBusy}
                    onClick={() => {
                      setAiRenderLightbox(false);
                      void handleRenderRealPhoto();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#E8C868] text-[#231207] text-xs font-bold cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Re-render</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiRenderLightbox(false)}
                    className="px-3.5 py-1.5 rounded-full border border-[#DECBB8] bg-white text-[#2C150D] text-xs font-semibold cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
