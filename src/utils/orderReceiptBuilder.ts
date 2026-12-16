import { ThermalReceiptData } from '../components/ThermalReceipt';
import { MenuItem, Order, StoreSettings } from '../types/oms';
import { formatOrderDateTimeParts } from './occasionCalendar';
import { getProductSkuBarcode } from './thermalCodes';

export function buildMenuSkuMap(menuItems: MenuItem[]): Map<string, string> {
  const map = new Map<string, string>();
  menuItems.forEach((item, idx) => {
    map.set(item.id, getProductSkuBarcode(item, idx));
  });
  return map;
}

export function buildThermalReceiptDataFromOrder(params: {
  order: Order;
  skuById: Map<string, string>;
  settings: StoreSettings;
  cashierLabel: string;
  isReprint?: boolean;
}): ThermalReceiptData {
  const { order, skuById, settings, cashierLabel, isReprint = true } = params;

  const lineItems = order.items.map((it, idx) => ({
    sku: skuById.get(it.menuItemId) || `OMS${1001 + idx}`,
    name: it.name,
    qty: it.qty,
    unitPrice: it.unitPrice,
  }));

  const itemsSubtotal = lineItems.reduce((sum, it) => sum + it.unitPrice * it.qty, 0);
  const orderLoyaltyDiscount = Math.max(0, order.loyaltyDiscount ?? 0);
  const afterLoyalty = Math.max(0, itemsSubtotal - orderLoyaltyDiscount);
  const rate = Math.max(0, settings.gstRatePercent || 5);
  const expectedTotalWithGst = afterLoyalty + Math.round((afterLoyalty * rate) / 100);

  let derivedDiscountAmount = 0;
  let derivedDiscountPercent = 0;
  let derivedGstAmount = 0;

  if (Math.abs(order.total - expectedTotalWithGst) <= 2) {
    derivedGstAmount = Math.max(0, order.total - afterLoyalty);
  } else if (order.total < expectedTotalWithGst && afterLoyalty > 0) {
    const impliedTaxable = Math.round(order.total / (1 + rate / 100));
    derivedDiscountAmount = Math.max(0, afterLoyalty - impliedTaxable);
    derivedDiscountPercent =
      afterLoyalty > 0 ? Math.round((derivedDiscountAmount / afterLoyalty) * 100) : 0;
    derivedGstAmount = Math.max(0, order.total - (afterLoyalty - derivedDiscountAmount));
  } else {
    const baseTaxable = Math.round(order.total / (1 + rate / 100));
    derivedGstAmount = Math.max(0, order.total - baseTaxable);
  }

  const ptsRate = Math.max(1, settings.loyaltyPointsPer100 || 10);
  const earned =
    order.status === 'Cancelled'
      ? 0
      : order.total > 0
        ? Math.floor((order.total / 100) * ptsRate)
        : 0;

  return {
    billNo: order.id,
    dateTime: formatOrderDateTimeParts(order.createdAt, order.id).combined,
    cashierName:
      order.channel === 'Website' || order.channel === 'Android App'
        ? `${order.channel} · Counter`
        : cashierLabel,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    paymentMethod: order.paymentMethod,
    channel: order.channel,
    items: lineItems,
    subtotal: itemsSubtotal || order.total,
    discountPercent: derivedDiscountPercent,
    discountAmount: derivedDiscountAmount,
    ...(order.pointsRedeemed
      ? { pointsRedeemed: order.pointsRedeemed, loyaltyDiscount: orderLoyaltyDiscount }
      : {}),
    gstRatePercent: rate,
    gstAmount: derivedGstAmount,
    grandTotal: order.total,
    pointsEarned: earned,
    status: order.status,
    isReprint,
    reprintCount: order.reprintCount,
    cancelledAt: order.cancelledAtIso
      ? formatOrderDateTimeParts(order.cancelledAtIso, order.id).combined
      : undefined,
    cancelledBy: order.cancelledBy,
    cancelReason: order.cancelReason,
    lastEditedAt: order.lastEditedAtIso
      ? formatOrderDateTimeParts(order.lastEditedAtIso, order.id).combined
      : undefined,
    lastEditedBy: order.lastEditedBy,
  };
}
