import { LockedCakeDesign, MasterPricingType, OrderStatus } from './oms';

export type StorefrontRoute =
  | 'home'
  | 'menu'
  | 'cake-studio'
  | 'gifts-decor'
  | 'top-picks'
  | 'catering'
  | 'food-exhibition'
  | 'events'
  | 'offers'
  | 'reviews'
  | 'about'
  | 'contact'
  | 'tracking'
  | 'certifications'
  | 'catalogue-hub'
  | 'custom-page';

export interface ProductVariantOption {
  label: string;
  priceDelta: number;
}

export interface CartAddonSelection {
  name: string;
  price: number;
}

export interface CartItem {
  cartItemId: string;
  menuItemId: string;
  name: string;
  category: string;
  image?: string;
  basePrice: number;
  selectedVariant: ProductVariantOption;
  selectedAddons: CartAddonSelection[];
  giftNote?: string;
  qty: number;
  unitPrice: number;
  kind: 'menu' | 'decor' | 'gift' | 'custom-cake' | 'master-catalogue';
  customCakeLockCode?: string;
  customCakeSpec?: LockedCakeDesign;
}

export interface EventEnquiryBasketItem {
  basketItemId: string;
  catalogueItemId: string;
  pageId: string;
  pageTitle: string;
  categoryName: string;
  subcategoryName: string;
  title: string;
  image?: string;
  basePrice: number;
  pricingType: MasterPricingType;
  unitLabel: string;
  selectedVariantId?: string;
  selectedVariantLabel?: string;
  selectedAddons: Array<{ id: string; title: string; price: number; qty: number }>;
  qty: number;
  unitPrice: number;
  functionPreference?: string;
  specialInstructions?: string;
}

export interface CustomerProfile {
  name: string;
  phone: string;
  email: string;
  address: string;
  locality: string;
  birthday?: string;
  scoopPoints: number;
  avatarUrl?: string;
}

export interface OrderRecord {
  id: string;
  createdAt: string;
  statusStep: 1 | 2 | 3 | 4;
  fulfillment: 'delivery' | 'pickup';
  pickupSlot?: string;
  customerName: string;
  customerPhone: string;
  address: string;
  items: CartItem[];
  subtotal: number;
  discountAmount: number;
  pointsRedeemed?: number;
  loyaltyDiscount?: number;
  packagingFee: number;
  promoCode?: string;
  total: number;
  paymentMethod: 'UPI' | 'Card' | 'Cash';
  channel?: 'Website' | 'Walk-in POS' | 'Android App';
  status?: OrderStatus;
  cancelledAtIso?: string;
  cancelReason?: string;
  lastEditedAtIso?: string;
  reprintCount?: number;
  outletId?: string;
  modifyWindowMinutes?: number;
  modifyDeadlineIso?: string;
  modifyLocked?: boolean;
  modifyLockedAtIso?: string;
  isMorningPreOrder?: boolean;
  preOrderOpenAtIso?: string;
  preOrderConfirmedAtIso?: string;
  preOrderConfirmedBy?: string;
}

export interface BulkPrefillState {
  eventType?: string;
  guestTier?: string;
  packageTitle?: string;
  partnerBrand?: string;
  masterChef?: string;
  eventOrganiser?: string;
  selectedVenueId?: string;
  selectedVenueName?: string;
  selectedVenueAddress?: string;
  selectedVenueType?: string;
  selectedHallId?: string;
  selectedHallName?: string;
  selectedHallRentalInr?: number;
  selectedHallSeating?: number;
  selectedHallFloating?: number;
  selectedHallAreaSqFt?: number;
  selectedHallIndoorOutdoor?: string;
}

export const LOCAL_AREAS = [
  'Renukoot',
  'Pipri',
  'Anpara',
  'Shaktinagar',
  'Obra',
  'Robertsganj',
  'Singrauli',
  'Duddhi',
] as const;

export const HERO_SIGNATURE_FEAST_IMAGE =
  '/src/assets/images/hero_signature_feast_1797193560650.jpg';

export const STORE_LOCATION = {
  name: 'One More Scoop — Renukoot Flagship',
  shortTag: 'Renukoot Flagship · Shop No.2',
  address: 'Shop No.2 Hindalco Shopping Mall, Renukoot, Sonbhadra, Uttar Pradesh 231217',
  hours: 'Daily · 10:30 AM – 10:30 PM',
  phone: '+91 8417990890',
  email: 'hello@onemorescoop.in',
  lat: 24.2145649,
  lng: 83.0364827,
  mapsUrl:
    'https://www.google.com/maps/place/One+more+scoop/@24.2145649,83.0364827,17z/data=!3m1!4b1!4m6!3m5!1s0x398edbc7086e28d9:0xfe4d47375d7431a2!8m2!3d24.2145649!4d83.0364827!16s%2Fg%2F11ysctx81q?entry=ttu',
};
