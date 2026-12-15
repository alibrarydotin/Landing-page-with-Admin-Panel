import { Ingredient, Outlet } from '../types/oms';

/**
 * Normalizes legacy outlet identifiers (like 'out_renukoot') to real active outlet IDs.
 */
export function normalizeAssignedOutletId(
  rawOutletId: string | undefined | null,
  outlets: Outlet[]
): string {
  const firstId = outlets[0]?.id ?? 'outlet-01';
  if (!rawOutletId || rawOutletId === 'all') return 'all';
  if (rawOutletId === 'out_renukoot') return firstId;
  if (outlets.some((o) => o.id === rawOutletId)) return rawOutletId;
  return firstId;
}

/**
 * Resolves a complete per-outlet stock dictionary for an ingredient across all active outlets.
 * Legacy single-number ingredients automatically seed outlet-01 with their original stock
 * and proportional healthy baselines for secondary seeded branches.
 */
export function resolveOutletStocks(
  ing: Ingredient,
  outlets: Outlet[]
): Record<string, number> {
  const result: Record<string, number> = {};
  const existing = ing.outletStocks ?? {};
  const baseQty = Math.max(0, Number(ing.stockQty) || 0);

  outlets.forEach((outlet, idx) => {
    if (typeof existing[outlet.id] === 'number' && Number.isFinite(existing[outlet.id])) {
      result[outlet.id] = Math.max(0, Number(existing[outlet.id].toFixed(1)));
      return;
    }
    if (idx === 0) {
      result[outlet.id] = Number(baseQty.toFixed(1));
    } else if (outlet.id === 'outlet-02') {
      result[outlet.id] = Number(Math.max(0, baseQty * 0.85).toFixed(1));
    } else if (outlet.id === 'outlet-03') {
      result[outlet.id] = Number(Math.max(0, baseQty * 0.7).toFixed(1));
    } else {
      result[outlet.id] = 0;
    }
  });

  return result;
}

/**
 * Computes total stock across all active outlets.
 */
export function computeTotalOutletStock(
  outletStocks: Record<string, number>,
  outlets: Outlet[]
): number {
  const sum = outlets.reduce((acc, outlet) => acc + (outletStocks[outlet.id] ?? 0), 0);
  return Number(sum.toFixed(1));
}

/**
 * Returns the stock quantity visible for the currently selected outlet scope ('all' or single outlet).
 */
export function getIngredientStockForScope(
  ing: Ingredient,
  selectedOutletId: string,
  outlets: Outlet[]
): number {
  const map = resolveOutletStocks(ing, outlets);
  if (selectedOutletId === 'all') {
    return computeTotalOutletStock(map, outlets);
  }
  return map[selectedOutletId] ?? map[outlets[0]?.id ?? 'outlet-01'] ?? ing.stockQty;
}

/**
 * Checks whether an ingredient is low on stock in the current view.
 * In single-outlet view: compares that branch's stock to reorderLevel.
 * In 'all' view: true if ANY active branch is below reorderLevel so Store Owners spot branch shortages.
 */
export function isIngredientLowForScope(
  ing: Ingredient,
  selectedOutletId: string,
  outlets: Outlet[]
): boolean {
  const map = resolveOutletStocks(ing, outlets);
  if (selectedOutletId === 'all') {
    return outlets.some((o) => (map[o.id] ?? 0) < ing.reorderLevel);
  }
  const qty = map[selectedOutletId] ?? ing.stockQty;
  return qty < ing.reorderLevel;
}

/**
 * Returns the list of outlets where this ingredient is currently below reorderLevel.
 */
export function getLowStockOutletsForIngredient(
  ing: Ingredient,
  outlets: Outlet[]
): Outlet[] {
  const map = resolveOutletStocks(ing, outlets);
  return outlets.filter((o) => (map[o.id] ?? 0) < ing.reorderLevel);
}

/**
 * Builds a short branch-unique order ID (e.g. #OMS-01-4822 or #OMS-02-4822)
 * so 4-6 outlets punching orders simultaneously never collide on document IDs.
 */
export function buildBranchOrderId(
  outletId: string,
  outlets: Outlet[],
  seq: number
): string {
  const idx = outlets.findIndex((o) => o.id === outletId);
  const branchNum = idx >= 0 ? String(idx + 1).padStart(2, '0') : '01';
  // Add a compact 2-char time entropy tag only if needed for collision safety while staying clean
  const entropy = (Date.now() % 100).toString().padStart(2, '0');
  return `#OMS-${branchNum}-${seq}${entropy.slice(-1)}`;
}

/**
 * Converts a display order ID like "#OMS-01-48225" into a Firestore-safe document ID
 * matching ^[a-zA-Z0-9_\-]+$.
 */
export function toFirestoreOrderDocId(orderId: string): string {
  const cleaned = orderId.replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned.length > 0 ? cleaned.slice(0, 80) : `OMS-${Date.now()}`;
}
