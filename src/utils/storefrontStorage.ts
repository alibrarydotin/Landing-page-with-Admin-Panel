import { Campaign, CustomerReview, MenuItem, Order, OrderStatus } from '../types/oms';
import {
  CartItem,
  CustomerProfile,
  OrderRecord,
  ProductVariantOption,
} from '../types/storefront';

export const LS_CART_KEY = 'oms_cart_v1';
export const LS_PROMO_KEY = 'oms_promo_v1';
export const LS_PROFILE_KEY = 'oms_profile_v1';
export const LS_ORDERS_KEY = 'oms_orders_v1';
export const LS_FAVORITES_KEY = 'oms_favorites_v1';
export const LS_REVIEWS_KEY = 'oms_reviews_v1';

export function readStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStoredJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues safely
  }
}

export function cleanBaseAddress(rawAddress: string, locality?: string): string {
  const parts = (rawAddress || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  // Collapse consecutive duplicate trailing segments (e.g. "..., Pipri, Pipri")
  while (
    parts.length >= 2 &&
    parts[parts.length - 1].toLowerCase() === parts[parts.length - 2].toLowerCase()
  ) {
    parts.pop();
  }

  // Strip trailing segment(s) matching the selected locality so locality stays in its own field
  const locClean = (locality || '').trim().toLowerCase();
  if (locClean) {
    while (parts.length > 1 && parts[parts.length - 1].toLowerCase() === locClean) {
      parts.pop();
    }
  }

  return parts.join(', ');
}

export function formatDeliveryAddress(rawAddress: string, locality?: string): string {
  const locTrim = (locality || '').trim();
  const base = cleanBaseAddress(rawAddress, locTrim);
  if (!base) return locTrim;
  if (!locTrim) return base;
  const parts = base.split(',').map((p) => p.trim().toLowerCase());
  if (parts[parts.length - 1] === locTrim.toLowerCase()) {
    return base;
  }
  return `${base}, ${locTrim}`;
}

export function readStoredPromo(): string {
  try {
    return (localStorage.getItem(LS_PROMO_KEY) || '').trim().toUpperCase();
  } catch {
    return '';
  }
}

export function writeStoredPromo(code: string): void {
  try {
    const clean = code.trim().toUpperCase();
    if (!clean) {
      localStorage.removeItem(LS_PROMO_KEY);
    } else {
      localStorage.setItem(LS_PROMO_KEY, clean);
    }
  } catch {
    // Ignore storage issues
  }
}

export function normalizeServiceAreaLabel(area: string): string {
  const trimmed = (area || '').trim();
  if (!trimmed) return 'Renukoot';
  if (/^hindalco\s+colony(?:\s*,\s*renukoot)?$/i.test(trimmed)) {
    return 'Renukoot';
  }
  return trimmed;
}

export const DEFAULT_CUSTOMER_PROFILE: CustomerProfile = {
  name: '',
  phone: '',
  email: '',
  address: '',
  locality: 'Renukoot',
  birthday: '',
  scoopPoints: 180,
};

export function getMenuVariants(item: MenuItem): ProductVariantOption[] {
  const cat = item.category.toLowerCase();
  if (cat.includes('ice')) {
    return [
      { label: 'Single Scoop (100ml)', priceDelta: 0 },
      { label: 'Double Scoop (200ml)', priceDelta: 150 },
      { label: 'Family Tub (500ml)', priceDelta: 360 },
    ];
  }
  if (cat.includes('coffee')) {
    return [
      { label: '300ml Signature Glass', priceDelta: 0 },
      { label: '450ml Tall Café Bottle', priceDelta: 60 },
      { label: 'Oat Milk Upgrade (300ml)', priceDelta: 55 },
    ];
  }
  if (cat.includes('pasta')) {
    return [
      { label: '300g Classic Bowl', priceDelta: 0 },
      { label: 'Oven-Baked Mozzarella', priceDelta: 75 },
      { label: '500g Sharing Bowl', priceDelta: 165 },
    ];
  }
  if (cat.includes('cake')) {
    const isSlice = item.unitLabel.toLowerCase().includes('slice');
    if (isSlice) {
      return [
        { label: 'Single Pastry Slice', priceDelta: 0 },
        { label: 'Celebration Box of 2', priceDelta: Math.round(item.price * 0.88) },
        { label: 'Gift Box of 4', priceDelta: Math.round(item.price * 2.55) },
      ];
    }
    return [
      { label: '500g Celebration Cake', priceDelta: 0 },
      { label: '1kg Grand Celebration', priceDelta: Math.round(item.price * 0.85) },
    ];
  }
  if (cat.includes('waffle') || cat.includes('brownie')) {
    return [
      { label: 'Single Warm Plate', priceDelta: 0 },
      { label: 'Double Stack Feast', priceDelta: 145 },
    ];
  }
  return [
    { label: item.unitLabel || 'Standard', priceDelta: 0 },
    { label: 'Large Share Pack', priceDelta: 120 },
  ];
}

export interface PromoValidationResult {
  valid: boolean;
  code: string;
  discountAmount: number;
  message: string;
  campaign?: Campaign;
}

export function validatePromoForCart(
  rawCode: string,
  items: CartItem[],
  campaigns: Campaign[]
): PromoValidationResult {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return { valid: false, code: '', discountAmount: 0, message: '' };
  }
  const subtotal = items.reduce((sum, entry) => sum + entry.unitPrice * entry.qty, 0);
  const campaign = campaigns.find(
    (c) => c.offerCode.trim().toUpperCase() === code && c.status === 'Active'
  );

  if (!campaign) {
    return {
      valid: false,
      code,
      discountAmount: 0,
      message: `Promo code "${code}" is not active right now.`,
    };
  }

  const minSubtotal = campaign.minSubtotal ?? 0;
  if (subtotal < minSubtotal) {
    return {
      valid: false,
      code,
      discountAmount: 0,
      message: `Add ₹${minSubtotal - subtotal} more to unlock ${code} (min ₹${minSubtotal}).`,
      campaign,
    };
  }

  if (campaign.categoryScope) {
    const scopeLower = campaign.categoryScope.toLowerCase();
    const scopedItems = items.filter((entry) =>
      entry.category.toLowerCase().includes(scopeLower)
    );
    if (scopedItems.length === 0) {
      return {
        valid: false,
        code,
        discountAmount: 0,
        message: `${code} applies on ${campaign.categoryScope} items.`,
        campaign,
      };
    }
    const scopedTotal = scopedItems.reduce((s, e) => s + e.unitPrice * e.qty, 0);
    const pctMatch = campaign.discountText.match(/(\d+)\s*%/);
    const flatMatch = campaign.discountText.match(/₹\s*(\d+)/);
    const discountAmount = pctMatch
      ? Math.round((scopedTotal * Number(pctMatch[1])) / 100)
      : flatMatch
        ? Math.min(scopedTotal, Number(flatMatch[1]))
        : Math.min(scopedTotal, 100);
    return {
      valid: true,
      code,
      discountAmount,
      message: `${code} applied — saved ₹${discountAmount} on ${campaign.categoryScope}!`,
      campaign,
    };
  }

  const pctMatch = campaign.discountText.match(/(\d+)\s*%/);
  const flatMatch = campaign.discountText.match(/₹\s*(\d+)/);
  const discountAmount = pctMatch
    ? Math.round((subtotal * Number(pctMatch[1])) / 100)
    : flatMatch
      ? Math.min(subtotal, Number(flatMatch[1]))
      : Math.round(subtotal * 0.15);

  return {
    valid: true,
    code,
    discountAmount,
    message: `${code} applied — you save ₹${discountAmount}!`,
    campaign,
  };
}

export function mapOmsStatusToStep(status: OrderStatus): 1 | 2 | 3 | 4 {
  switch (status) {
    case 'Queued':
      return 1;
    case 'Preparing':
      return 2;
    case 'Ready':
    case 'Delivering':
      return 3;
    case 'Completed':
      return 4;
    default:
      return 1;
  }
}

export function mapOmsOrderToOrderRecord(
  order: Order,
  deliveryPackagingFee = 30
): OrderRecord {
  const subtotal = order.items.reduce((s, i) => s + i.unitPrice * i.qty, 0) || order.total;
  const safeDeliveryFee = Math.max(0, deliveryPackagingFee);
  const packagingFee =
    order.channel === 'Walk-in POS' || Boolean(order.lastEditedAtIso)
      ? 0
      : order.fulfillment === 'pickup'
        ? Math.round(safeDeliveryFee / 2)
        : safeDeliveryFee;
  const loyaltyDisc = Math.max(0, order.loyaltyDiscount ?? 0);
  const discountAmount = Math.max(0, subtotal + packagingFee - loyaltyDisc - order.total);
  return {
    id: (order.id || '').replace(/^#/, ''),
    createdAt: order.createdAt,
    statusStep: mapOmsStatusToStep(order.status),
    status: order.status,
    cancelledAtIso: order.cancelledAtIso,
    cancelReason: order.cancelReason,
    lastEditedAtIso: order.lastEditedAtIso,
    reprintCount: order.reprintCount,
    outletId: order.outletId,
    ...(order.modifyWindowMinutes !== undefined
      ? { modifyWindowMinutes: order.modifyWindowMinutes }
      : {}),
    ...(order.modifyDeadlineIso ? { modifyDeadlineIso: order.modifyDeadlineIso } : {}),
    ...(order.modifyLocked ? { modifyLocked: true } : {}),
    ...(order.modifyLockedAtIso ? { modifyLockedAtIso: order.modifyLockedAtIso } : {}),
    ...(order.isMorningPreOrder ? { isMorningPreOrder: true } : {}),
    ...(order.preOrderOpenAtIso ? { preOrderOpenAtIso: order.preOrderOpenAtIso } : {}),
    ...(order.preOrderConfirmedAtIso
      ? { preOrderConfirmedAtIso: order.preOrderConfirmedAtIso }
      : {}),
    ...(order.preOrderConfirmedBy ? { preOrderConfirmedBy: order.preOrderConfirmedBy } : {}),
    fulfillment: order.fulfillment,
    customerName: order.customerName,
    customerPhone: order.customerPhone || '',
    address: order.address || 'Shop No.2 Hindalco Shopping Mall, Renukoot',
    items: order.items.map((item, idx) => {
      const isCustomCake = Boolean(
        item.customCakeSpec ||
          item.customCakeLockCode ||
          item.menuItemId.startsWith('cake-')
      );
      return {
        cartItemId: `${order.id}-${item.menuItemId}-${idx}`,
        menuItemId: item.menuItemId,
        name: item.name,
        category: isCustomCake ? 'Bespoke Cakes' : 'Cafe Selection',
        basePrice: item.unitPrice,
        selectedVariant: { label: 'Standard', priceDelta: 0 },
        selectedAddons: [],
        giftNote: item.notes,
        qty: item.qty,
        unitPrice: item.unitPrice,
        kind: isCustomCake ? 'custom-cake' : 'menu',
        ...(item.customCakeLockCode ? { customCakeLockCode: item.customCakeLockCode } : {}),
        ...(item.customCakeSpec ? { customCakeSpec: item.customCakeSpec } : {}),
      };
    }),
    subtotal,
    discountAmount,
    ...(order.pointsRedeemed ? { pointsRedeemed: order.pointsRedeemed } : {}),
    ...(order.loyaltyDiscount ? { loyaltyDiscount: order.loyaltyDiscount } : {}),
    packagingFee,
    promoCode: order.promoCode,
    total: order.total,
    paymentMethod:
      order.paymentMethod === 'Online Paid' ? 'UPI' : order.paymentMethod,
    channel: order.channel,
  };
}

export function mergeReviewsWithStorage(
  contextReviews: CustomerReview[],
  _storedReviews?: CustomerReview[]
): CustomerReview[] {
  const seenIds = new Set<string>();
  const seenContentKeys = new Set<string>();
  const result: CustomerReview[] = [];

  for (const rev of contextReviews) {
    if (seenIds.has(rev.id)) continue;
    const contentKey = `${rev.customerName.trim().toLowerCase()}::${rev.quote
      .trim()
      .toLowerCase()}::${rev.locality.trim().toLowerCase()}`;
    if (seenContentKeys.has(contentKey)) continue;
    seenIds.add(rev.id);
    seenContentKeys.add(contentKey);
    result.push(rev);
  }
  return result;
}
