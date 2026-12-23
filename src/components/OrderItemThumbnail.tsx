import { useState } from 'react';
import { Cake, ShoppingBag } from 'lucide-react';
import {
  EventDecorItem,
  GiftCatalogItem,
  LockedCakeDesign,
  MenuItem,
  OrderItem,
} from '../types/oms';

export interface CatalogImageLookup {
  byId: Map<string, string>;
  byName: Map<string, string>;
}

/**
 * Builds fast lookup maps (by ID and normalized lowercase name) from live
 * menu, decor, and gift catalogs so both new and historical orders resolve
 * crisp product photos without bloating Firestore order payloads.
 */
export function buildCatalogImageLookup(
  menuItems: MenuItem[] = [],
  decorItems: EventDecorItem[] = [],
  giftItems: GiftCatalogItem[] = []
): CatalogImageLookup {
  const byId = new Map<string, string>();
  const byName = new Map<string, string>();

  const register = (id: string, name: string, image?: string) => {
    const cleanImg = image?.trim();
    if (!cleanImg) return;
    const cleanId = id?.trim();
    const cleanName = name?.trim().toLowerCase();
    if (cleanId && !byId.has(cleanId)) byId.set(cleanId, cleanImg);
    if (cleanName && !byName.has(cleanName)) byName.set(cleanName, cleanImg);
  };

  for (const m of menuItems) register(m.id, m.name, m.image);
  for (const d of decorItems) register(d.id, d.name, d.image);
  for (const g of giftItems) register(g.id, g.name, g.image);

  return { byId, byName };
}

/**
 * Resolves the best thumbnail URL for an order line item:
 * 1) Custom cake uploaded reference photo
 * 2) Exact catalog ID lookup
 * 3) Exact lowercase name lookup
 * 4) Name lookup with trailing "(Variant)" label stripped
 */
export function resolveOrderItemImage(
  item: OrderItem,
  lookup: CatalogImageLookup,
  cakeSpec?: LockedCakeDesign | null
): string {
  const cakePhoto = cakeSpec?.referenceImageUrl?.trim();
  if (cakePhoto) return cakePhoto;

  const byId = lookup.byId.get(item.menuItemId?.trim() || '');
  if (byId) return byId;

  const rawName = (item.name || '').trim().toLowerCase();
  if (rawName) {
    const byName = lookup.byName.get(rawName);
    if (byName) return byName;

    const stripped = rawName.replace(/\s*\([^)]*\)\s*$/, '').trim();
    if (stripped && stripped !== rawName) {
      const byStripped = lookup.byName.get(stripped);
      if (byStripped) return byStripped;
    }
  }

  return '';
}

interface OrderItemThumbnailProps {
  src?: string;
  alt: string;
  size?: 'xs' | 'sm' | 'md';
  isCake?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<OrderItemThumbnailProps['size']>, string> = {
  xs: 'w-8 h-8 rounded-[6px]',
  sm: 'w-11 h-11 rounded-[10px]',
  md: 'w-14 h-14 rounded-[12px]',
};

const ICON_CLASSES: Record<NonNullable<OrderItemThumbnailProps['size']>, string> = {
  xs: 'w-3.5 h-3.5',
  sm: 'w-4 h-4',
  md: 'w-5 h-5',
};

export function OrderItemThumbnail({
  src = '',
  alt,
  size = 'md',
  isCake = false,
  className = '',
}: OrderItemThumbnailProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const cleanSrc = src.trim();
  const dim = SIZE_CLASSES[size];
  const iconCls = ICON_CLASSES[size];

  if (cleanSrc && failedSrc !== cleanSrc) {
    return (
      <div
        className={`${dim} overflow-hidden bg-[#FAF4EC] border border-[#D7C2B9]/70 shrink-0 ${className}`}
      >
        <img
          src={cleanSrc}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(cleanSrc)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${dim} bg-[#FAF4EC] border border-[#D7C2B9]/70 flex items-center justify-center shrink-0 ${className}`}
    >
      {isCake ? (
        <Cake className={`${iconCls} text-[#A5374F]`} />
      ) : (
        <ShoppingBag className={`${iconCls} text-[#85746C]`} />
      )}
    </div>
  );
}
