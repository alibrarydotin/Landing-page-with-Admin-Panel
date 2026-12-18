import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { buildInitialSeedEntities } from '../data/masterCatalogueSeed';
import {
  auth,
  db,
  isPermissionOrSetupError,
  isQuotaExceededError,
  logFirestoreError,
  OperationType,
  storage,
} from '../firebase';
import {
  CatalogueCategoryDoc,
  CatalogueItemDoc,
  CatalogueItemPrivateMetaDoc,
  CatalogueSubcategoryDoc,
  CustomBuiltPage,
  CustomPageItem,
  EventDecorItem,
  GiftCatalogItem,
  MasterCataloguePageDoc,
  MasterPricingType,
  MenuItem,
} from '../types/oms';

const LS_KEY = 'oms_master_catalogue_cache_v1';

export interface MasterCatalogueSnapshot {
  pages: MasterCataloguePageDoc[];
  categories: CatalogueCategoryDoc[];
  subcategories: CatalogueSubcategoryDoc[];
  items: CatalogueItemDoc[];
  source: 'firestore' | 'local';
  permissionFallback?: boolean;
}

const listeners = new Set<(snap: MasterCatalogueSnapshot) => void>();

function readLocalCache(): MasterCatalogueSnapshot {
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MasterCatalogueSnapshot;
      if (Array.isArray(parsed.pages) && parsed.pages.length > 0) {
        return { ...parsed, source: 'local' };
      }
    }
  } catch {
    // ignore storage errors
  }
  const seeded = buildInitialSeedEntities('seed_system', new Date().toISOString());
  return { ...seeded, source: 'local' };
}

function writeLocalCache(snap: MasterCatalogueSnapshot): void {
  try {
    window.localStorage.setItem(
      LS_KEY,
      JSON.stringify({
        pages: snap.pages,
        categories: snap.categories,
        subcategories: snap.subcategories,
        items: snap.items,
      })
    );
  } catch {
    // ignore quota errors on local cache
  }
}

function emitLocal(snap: MasterCatalogueSnapshot): void {
  writeLocalCache(snap);
  listeners.forEach((cb) => cb(snap));
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const clean: Record<string, unknown> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined) {
      clean[k] = v;
    }
  });
  return clean as T;
}

export function sanitizeFirestoreId(raw: string, prefix = 'id'): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 110);
  return cleaned ? `${prefix}_${cleaned}`.slice(0, 120) : `${prefix}_${Date.now()}`;
}

export function formatMasterPricingUnit(
  pricingType: MasterPricingType,
  unitLabel?: string
): string {
  if (unitLabel && unitLabel.trim()) return unitLabel.trim();
  switch (pricingType) {
    case 'fixed_price':
      return 'fixed setup';
    case 'per_person':
      return 'per person';
    case 'per_plate':
      return 'per plate';
    case 'per_hour':
      return 'per hour';
    case 'per_day':
      return 'per day';
    case 'per_unit':
      return 'per unit';
    case 'per_sqft':
      return 'per sq.ft';
    case 'starting_from':
      return 'starting from';
    case 'custom_quotation':
      return 'on request';
    default:
      return 'per unit';
  }
}

export function formatCataloguePriceDisplay(item: CatalogueItemDoc): string {
  if (item.pricingType === 'custom_quotation') return 'On Request';
  const amount = `₹${Number(item.basePrice || 0).toLocaleString('en-IN')}`;
  if (item.pricingType === 'starting_from') return `From ${amount}`;
  return amount;
}

export async function uploadCatalogueMediaFile(
  file: File,
  folder: 'pages' | 'items' | 'venues' | 'vendors' = 'items'
): Promise<string> {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const safeName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const path = `one-more-scoop/catalogue/${folder}/${safeName}`;
  try {
    const storageRef = ref(storage, path);
    await uploadBytes(storageRef, file, {
      contentType: file.type || 'image/jpeg',
    });
    return await getDownloadURL(storageRef);
  } catch (err) {
    // Fallback to compressed canvas data URL if Firebase Storage bucket CORS/rules block upload
    logFirestoreError(err, OperationType.WRITE, path);
    return await compressImageFileToDataUrl(file, 900, 0.78);
  }
}

async function compressImageFileToDataUrl(
  file: File,
  maxWidth: number,
  quality: number
): Promise<string> {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Failed to process image file'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export function subscribeMasterCatalogue(
  options: { publishedOnly?: boolean },
  onData: (snap: MasterCatalogueSnapshot) => void
): () => void {
  const initialLocal = readLocalCache();
  onData(initialLocal);
  listeners.add(onData);

  const pagesQuery = options.publishedOnly
    ? query(collection(db, 'cataloguePages'), where('status', '==', 'published'), limit(120))
    : query(collection(db, 'cataloguePages'), limit(120));

  const catsQuery = options.publishedOnly
    ? query(collection(db, 'catalogueCategories'), where('active', '==', true), limit(400))
    : query(collection(db, 'catalogueCategories'), limit(400));

  const subsQuery = options.publishedOnly
    ? query(collection(db, 'catalogueSubcategories'), where('active', '==', true), limit(800))
    : query(collection(db, 'catalogueSubcategories'), limit(800));

  const itemsQuery = options.publishedOnly
    ? query(collection(db, 'catalogueItems'), where('status', '==', 'published'), limit(1200))
    : query(collection(db, 'catalogueItems'), limit(1200));

  let state: MasterCatalogueSnapshot = { ...initialLocal };
  let firestoreHasAny = false;

  const pushIfFirestoreReady = () => {
    if (firestoreHasAny) {
      writeLocalCache(state);
      onData({ ...state, source: 'firestore' });
    }
  };

  const handleSnapshotErr = (path: string) => (error: unknown) => {
    logFirestoreError(error, OperationType.LIST, path);
    if (isPermissionOrSetupError(error) || isQuotaExceededError(error)) {
      state = { ...state, permissionFallback: true, source: 'local' };
      onData(state);
    }
  };

  const unsubPages = onSnapshot(
    pagesQuery,
    (snap) => {
      if (!snap.empty) {
        firestoreHasAny = true;
        state = {
          ...state,
          pages: snap.docs
            .map((d) => d.data() as MasterCataloguePageDoc)
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
        };
        pushIfFirestoreReady();
      }
    },
    handleSnapshotErr('cataloguePages')
  );

  const unsubCats = onSnapshot(
    catsQuery,
    (snap) => {
      if (!snap.empty || firestoreHasAny) {
        state = {
          ...state,
          categories: snap.docs
            .map((d) => d.data() as CatalogueCategoryDoc)
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
        };
        pushIfFirestoreReady();
      }
    },
    handleSnapshotErr('catalogueCategories')
  );

  const unsubSubs = onSnapshot(
    subsQuery,
    (snap) => {
      if (!snap.empty || firestoreHasAny) {
        state = {
          ...state,
          subcategories: snap.docs
            .map((d) => d.data() as CatalogueSubcategoryDoc)
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
        };
        pushIfFirestoreReady();
      }
    },
    handleSnapshotErr('catalogueSubcategories')
  );

  const unsubItems = onSnapshot(
    itemsQuery,
    (snap) => {
      if (!snap.empty || firestoreHasAny) {
        state = {
          ...state,
          items: snap.docs
            .map((d) => d.data() as CatalogueItemDoc)
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
        };
        pushIfFirestoreReady();
      }
    },
    handleSnapshotErr('catalogueItems')
  );

  return () => {
    listeners.delete(onData);
    unsubPages();
    unsubCats();
    unsubSubs();
    unsubItems();
  };
}

function getUid(): string {
  return auth.currentUser?.uid || 'local_admin';
}

export async function saveCataloguePage(page: MasterCataloguePageDoc): Promise<{ syncedToCloud: boolean }> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const cleanPage: MasterCataloguePageDoc = stripUndefined({
    ...page,
    createdByUid: page.createdByUid || uid,
    updatedByUid: uid,
    createdAtIso: page.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  });

  const local = readLocalCache();
  const nextPages = local.pages.some((p) => p.id === cleanPage.id)
    ? local.pages.map((p) => (p.id === cleanPage.id ? cleanPage : p))
    : [...local.pages, cleanPage];
  emitLocal({ ...local, pages: nextPages });

  try {
    const existingRef = doc(db, 'cataloguePages', cleanPage.id);
    const prev = await getDoc(existingRef);
    const payload = {
      ...cleanPage,
      createdByUid: prev.exists() ? (prev.data().createdByUid || uid) : uid,
      createdAt: prev.exists() ? prev.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(existingRef, payload);
    return { syncedToCloud: true };
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, `cataloguePages/${cleanPage.id}`);
    return { syncedToCloud: false };
  }
}

export async function saveCatalogueCategory(
  category: CatalogueCategoryDoc
): Promise<{ syncedToCloud: boolean }> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const cleanCat: CatalogueCategoryDoc = stripUndefined({
    ...category,
    createdByUid: category.createdByUid || uid,
    updatedByUid: uid,
    createdAtIso: category.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  });

  const local = readLocalCache();
  const next = local.categories.some((c) => c.id === cleanCat.id)
    ? local.categories.map((c) => (c.id === cleanCat.id ? cleanCat : c))
    : [...local.categories, cleanCat];
  emitLocal({ ...local, categories: next });

  try {
    const refDoc = doc(db, 'catalogueCategories', cleanCat.id);
    const prev = await getDoc(refDoc);
    await setDoc(refDoc, {
      ...cleanCat,
      createdByUid: prev.exists() ? (prev.data().createdByUid || uid) : uid,
      createdAt: prev.exists() ? prev.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { syncedToCloud: true };
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, `catalogueCategories/${cleanCat.id}`);
    return { syncedToCloud: false };
  }
}

export async function saveCatalogueSubcategory(
  sub: CatalogueSubcategoryDoc
): Promise<{ syncedToCloud: boolean }> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const cleanSub: CatalogueSubcategoryDoc = stripUndefined({
    ...sub,
    createdByUid: sub.createdByUid || uid,
    updatedByUid: uid,
    createdAtIso: sub.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  });

  const local = readLocalCache();
  const next = local.subcategories.some((s) => s.id === cleanSub.id)
    ? local.subcategories.map((s) => (s.id === cleanSub.id ? cleanSub : s))
    : [...local.subcategories, cleanSub];
  emitLocal({ ...local, subcategories: next });

  try {
    const refDoc = doc(db, 'catalogueSubcategories', cleanSub.id);
    const prev = await getDoc(refDoc);
    await setDoc(refDoc, {
      ...cleanSub,
      createdByUid: prev.exists() ? (prev.data().createdByUid || uid) : uid,
      createdAt: prev.exists() ? prev.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { syncedToCloud: true };
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, `catalogueSubcategories/${cleanSub.id}`);
    return { syncedToCloud: false };
  }
}

export async function saveCatalogueItem(
  item: CatalogueItemDoc,
  privateMeta?: Partial<CatalogueItemPrivateMetaDoc>
): Promise<{ syncedToCloud: boolean }> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const cleanItem: CatalogueItemDoc = stripUndefined({
    ...item,
    galleryImages: (item.galleryImages || []).filter(Boolean).slice(0, 12),
    mainImageUrl: (item.mainImageUrl || item.galleryImages?.[0] || '').slice(0, 3900),
    createdByUid: item.createdByUid || uid,
    updatedByUid: uid,
    createdAtIso: item.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  });

  const local = readLocalCache();
  const next = local.items.some((it) => it.id === cleanItem.id)
    ? local.items.map((it) => (it.id === cleanItem.id ? cleanItem : it))
    : [...local.items, cleanItem];
  emitLocal({ ...local, items: next });

  try {
    const refDoc = doc(db, 'catalogueItems', cleanItem.id);
    const prev = await getDoc(refDoc);
    await setDoc(refDoc, {
      ...cleanItem,
      createdByUid: prev.exists() ? (prev.data().createdByUid || uid) : uid,
      createdAt: prev.exists() ? prev.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (privateMeta) {
      const metaDoc: CatalogueItemPrivateMetaDoc = stripUndefined({
        itemId: cleanItem.id,
        internalAdminNotes: privateMeta.internalAdminNotes ?? '',
        costPriceInr: Number(privateMeta.costPriceInr ?? 0),
        preferredVendorId: privateMeta.preferredVendorId,
        updatedByUid: uid,
        updatedAtIso: nowIso,
      });
      await setDoc(doc(db, 'catalogueItems', cleanItem.id, 'privateMeta', 'main'), {
        ...metaDoc,
        updatedAt: serverTimestamp(),
      });
    }
    return { syncedToCloud: true };
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, `catalogueItems/${cleanItem.id}`);
    return { syncedToCloud: false };
  }
}

export async function loadCatalogueItemPrivateMeta(
  itemId: string
): Promise<CatalogueItemPrivateMetaDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'catalogueItems', itemId, 'privateMeta', 'main'));
    if (snap.exists()) {
      return snap.data() as CatalogueItemPrivateMetaDoc;
    }
  } catch (error) {
    logFirestoreError(error, OperationType.GET, `catalogueItems/${itemId}/privateMeta/main`);
  }
  return null;
}

export async function deleteCataloguePage(pageId: string): Promise<void> {
  const local = readLocalCache();
  emitLocal({
    ...local,
    pages: local.pages.filter((p) => p.id !== pageId),
    categories: local.categories.filter((c) => c.pageId !== pageId),
    subcategories: local.subcategories.filter((s) => s.pageId !== pageId),
    items: local.items.filter((i) => i.pageId !== pageId),
  });
  try {
    await deleteDoc(doc(db, 'cataloguePages', pageId));
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `cataloguePages/${pageId}`);
  }
}

export async function deleteCatalogueCategory(categoryId: string): Promise<void> {
  const local = readLocalCache();
  emitLocal({
    ...local,
    categories: local.categories.filter((c) => c.id !== categoryId),
    subcategories: local.subcategories.filter((s) => s.categoryId !== categoryId),
    items: local.items.filter((i) => i.categoryId !== categoryId),
  });
  try {
    await deleteDoc(doc(db, 'catalogueCategories', categoryId));
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `catalogueCategories/${categoryId}`);
  }
}

export async function deleteCatalogueSubcategory(subcategoryId: string): Promise<void> {
  const local = readLocalCache();
  emitLocal({
    ...local,
    subcategories: local.subcategories.filter((s) => s.id !== subcategoryId),
    items: local.items.filter((i) => i.subcategoryId !== subcategoryId),
  });
  try {
    await deleteDoc(doc(db, 'catalogueSubcategories', subcategoryId));
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `catalogueSubcategories/${subcategoryId}`);
  }
}

export async function deleteCatalogueItem(itemId: string): Promise<void> {
  const local = readLocalCache();
  emitLocal({
    ...local,
    items: local.items.filter((i) => i.id !== itemId),
  });
  try {
    await deleteDoc(doc(db, 'catalogueItems', itemId));
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `catalogueItems/${itemId}`);
  }
}

export async function duplicateCatalogueItem(
  source: CatalogueItemDoc
): Promise<CatalogueItemDoc> {
  const nowIso = new Date().toISOString();
  const uid = getUid();
  const copyId = `${source.id}_copy_${Date.now().toString(36)}`.slice(0, 118);
  const copy: CatalogueItemDoc = {
    ...source,
    id: copyId,
    skuCode: `${source.skuCode}-COPY`.slice(0, 60),
    title: `${source.title} (Copy)`.slice(0, 155),
    sortOrder: (source.sortOrder || 0) + 1,
    createdByUid: uid,
    updatedByUid: uid,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
  await saveCatalogueItem(copy);
  return copy;
}

export async function seed21DomainCatalogues(forceOverwrite = false): Promise<{
  pagesCount: number;
  itemsCount: number;
  syncedToCloud: boolean;
}> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const seed = buildInitialSeedEntities(uid, nowIso);
  const local = readLocalCache();

  const mergedPages = forceOverwrite
    ? seed.pages
    : [
        ...local.pages,
        ...seed.pages.filter((sp) => !local.pages.some((lp) => lp.id === sp.id)),
      ];
  const mergedCats = forceOverwrite
    ? seed.categories
    : [
        ...local.categories,
        ...seed.categories.filter((sc) => !local.categories.some((lc) => lc.id === sc.id)),
      ];
  const mergedSubs = forceOverwrite
    ? seed.subcategories
    : [
        ...local.subcategories,
        ...seed.subcategories.filter((ss) => !local.subcategories.some((ls) => ls.id === ss.id)),
      ];
  const mergedItems = forceOverwrite
    ? seed.items
    : [
        ...local.items,
        ...seed.items.filter((si) => !local.items.some((li) => li.id === si.id)),
      ];

  emitLocal({
    source: 'local',
    pages: mergedPages,
    categories: mergedCats,
    subcategories: mergedSubs,
    items: mergedItems,
  });

  try {
    const existingSnap = await getDocs(query(collection(db, 'cataloguePages'), limit(1)));
    if (!forceOverwrite && !existingSnap.empty) {
      return { pagesCount: mergedPages.length, itemsCount: mergedItems.length, syncedToCloud: true };
    }

    const ops: Array<() => Promise<void>> = [];
    const enqueueChunk = <T extends { id: string }>(
      colName: string,
      docsList: T[]
    ) => {
      for (let i = 0; i < docsList.length; i += 250) {
        const chunk = docsList.slice(i, i + 250);
        ops.push(async () => {
          const batch = writeBatch(db);
          chunk.forEach((d) => {
            batch.set(doc(db, colName, d.id), {
              ...d,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
          await batch.commit();
        });
      }
    };

    enqueueChunk('cataloguePages', seed.pages);
    enqueueChunk('catalogueCategories', seed.categories);
    enqueueChunk('catalogueSubcategories', seed.subcategories);
    enqueueChunk('catalogueItems', seed.items);

    for (const op of ops) {
      await op();
    }
    return { pagesCount: mergedPages.length, itemsCount: mergedItems.length, syncedToCloud: true };
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, 'cataloguePages/seed');
    return { pagesCount: mergedPages.length, itemsCount: mergedItems.length, syncedToCloud: false };
  }
}

export async function syncLegacyCataloguesToMaster(input: {
  customPages: CustomBuiltPage[];
  products: MenuItem[];
  decorItems: EventDecorItem[];
  giftItems: GiftCatalogItem[];
}): Promise<{ importedItems: number; importedPages: number }> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const local = readLocalCache();
  let importedPages = 0;
  let importedItems = 0;

  const nextPages = [...local.pages];
  const nextCats = [...local.categories];
  const nextSubs = [...local.subcategories];
  const nextItems = [...local.items];

  const ensureCatAndSub = (pageId: string, catName: string, subName: string): { catId: string; subId: string } => {
    const catId = sanitizeFirestoreId(`${pageId}_${catName}`, 'mcat');
    if (!nextCats.some((c) => c.id === catId)) {
      nextCats.push({
        id: catId,
        pageId,
        name: catName,
        slug: catName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60) || 'general',
        sortOrder: nextCats.length * 10,
        active: true,
        createdByUid: uid,
        updatedByUid: uid,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      });
    }
    const subId = sanitizeFirestoreId(`${catId}_${subName}`, 'msub');
    if (!nextSubs.some((s) => s.id === subId)) {
      nextSubs.push({
        id: subId,
        pageId,
        categoryId: catId,
        name: subName,
        slug: subName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60) || 'standard',
        sortOrder: nextSubs.length * 10,
        active: true,
        createdByUid: uid,
        updatedByUid: uid,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      });
    }
    return { catId, subId };
  };

  input.customPages.forEach((cp, idx) => {
    const pageId = sanitizeFirestoreId(cp.id || cp.slug, 'mpg');
    if (!nextPages.some((p) => p.id === pageId || p.legacyCustomPageId === cp.id)) {
      nextPages.push({
        id: pageId,
        slug: cp.slug || pageId,
        pageCode: `C${idx + 1}`,
        title: cp.title,
        subtitle: cp.subtitle,
        categoryLabel: cp.categoryLabel || 'Custom Studio',
        pageType: 'hybrid_showcase',
        defaultInteractionMode: 'event_enquiry',
        status: cp.published ? 'published' : 'draft',
        sortOrder: 300 + idx * 10,
        showInAdminSidebar: cp.showInAdminSidebar,
        showInStorefrontNav: cp.showInStorefrontNav,
        showInCatalogueHub: true,
        showBrandLogo: cp.showBrandLogo,
        customHeaderNote: cp.customHeaderNote,
        icon: cp.icon,
        iconSizePx: cp.iconSizePx ?? 18,
        buttonLabel: cp.buttonLabel,
        buttonStyle: cp.buttonStyle,
        buttonShape: cp.buttonShape,
        buttonBorderPx: cp.buttonBorderPx,
        buttonBgColor: cp.buttonBgColor,
        buttonTextColor: cp.buttonTextColor,
        showIconOnButton: cp.showIconOnButton,
        primaryColor: cp.primaryColor,
        textColor: cp.textColor,
        cardBgColor: cp.cardBgColor,
        bgMode: cp.bgMode,
        bgColor: cp.bgColor,
        bgGradientEnd: cp.bgGradientEnd,
        tilePattern: cp.tilePattern,
        tileOpacity: cp.tileOpacity,
        showBanner: cp.showBanner,
        bannerImageUrl: cp.bannerImageUrl,
        bannerHeight: cp.bannerHeight,
        bannerOverlayOpacity: cp.bannerOverlayOpacity,
        displayFont: cp.displayFont,
        bodyFont: cp.bodyFont,
        fontSizeScale: cp.fontSizeScale,
        legacyCustomPageId: cp.id,
        createdByUid: uid,
        updatedByUid: uid,
        createdAtIso: nowIso,
        updatedAtIso: cp.updatedAtIso || nowIso,
      });
      importedPages++;
    }

    (cp.items || []).forEach((it, itemIdx) => {
      const targetPageId =
        nextPages.find((p) => p.id === pageId || p.legacyCustomPageId === cp.id)?.id || pageId;
      const { catId, subId } = ensureCatAndSub(targetPageId, it.category || 'Signature', 'General');
      const itemId = sanitizeFirestoreId(`${targetPageId}_${it.id}`, 'mitem');
      if (!nextItems.some((m) => m.id === itemId)) {
        nextItems.push({
          id: itemId,
          skuCode: `LEG-${idx + 1}-${itemIdx + 1}`,
          pageId: targetPageId,
          categoryId: catId,
          subcategoryId: subId,
          title: it.title,
          shortDescription: it.description,
          detailedDescription: it.description,
          mainImageUrl: it.imageUrl || '/src/assets/images/catering_royal_banquet_1797269102431.jpg',
          galleryImages: it.imageUrl ? [it.imageUrl] : [],
          basePrice: Number(it.price || 0),
          pricingType: 'fixed_price',
          unitLabel: it.unitLabel || 'per setup',
          qualityGrade: it.qualityGrade || 'Studio Standard',
          interactionMode: 'inherit_page',
          minQty: 1,
          maxQty: 200,
          gstConfig: { applicable: true, gstRatePercent: 18, taxMode: 'exclusive' },
          variants: [],
          addons: [],
          customerVisibleInfo: it.description,
          tags: ['Legacy Imported'],
          availabilityStatus: it.active ? 'available' : 'on_request',
          featuredPopular: false,
          sortOrder: (itemIdx + 1) * 10,
          status: it.active ? 'published' : 'draft',
          ctaLabel: it.ctaLabel || 'Request Quote',
          defaultVendorIds: [],
          eligibleOutletIds: ['all'],
          createdByUid: uid,
          updatedByUid: uid,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        });
        importedItems++;
      }
    });
  });

  // Also map Decor packages into Page B (Wedding Decor) and Gift Hampers into Page O (Return Gifting)
  const decorPage = nextPages.find((p) => p.pageCode === 'B') || nextPages[0];
  if (decorPage) {
    input.decorItems.forEach((d, idx) => {
      const { catId, subId } = ensureCatAndSub(decorPage.id, d.category || d.occasion || 'Party Decor', 'Curated Setups');
      const itemId = sanitizeFirestoreId(`decor_${d.id}`, 'mitem');
      if (!nextItems.some((m) => m.id === itemId)) {
        nextItems.push({
          id: itemId,
          skuCode: `DEC-${idx + 1}`,
          pageId: decorPage.id,
          categoryId: catId,
          subcategoryId: subId,
          title: d.name,
          shortDescription: d.description || (d.includesList || []).join(', '),
          detailedDescription: (d.includesList || []).join(' • ') || d.description,
          mainImageUrl: d.image || '/src/assets/images/decor_luxury_arch_backdrop_1797497188673.jpg',
          galleryImages: d.galleryImages?.length ? d.galleryImages.slice(0, 8) : d.image ? [d.image] : [],
          basePrice: d.price,
          pricingType: 'fixed_price',
          unitLabel: d.unit || 'per setup',
          qualityGrade: d.occasion || 'Standard Setup',
          interactionMode: 'event_enquiry',
          minQty: 1,
          maxQty: 20,
          gstConfig: { applicable: true, gstRatePercent: 18, taxMode: 'exclusive' },
          variants: [],
          addons: [],
          customerVisibleInfo: d.description,
          tags: [d.category || d.occasion, ...(d.featured ? ['Featured'] : [])].filter(Boolean),
          availabilityStatus: d.available ? 'available' : 'on_request',
          featuredPopular: Boolean(d.featured),
          sortOrder: 200 + idx,
          status: 'published',
          ctaLabel: 'Add to Event Plan',
          defaultVendorIds: [],
          eligibleOutletIds: ['all'],
          createdByUid: uid,
          updatedByUid: uid,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        });
        importedItems++;
      }
    });
  }

  const giftPage = nextPages.find((p) => p.pageCode === 'O') || nextPages[0];
  if (giftPage) {
    input.giftItems.forEach((g, idx) => {
      const occasionLabel = g.occasions?.[0] || g.category || 'Gift Hampers';
      const { catId, subId } = ensureCatAndSub(giftPage.id, occasionLabel, 'Curated Boxes');
      const itemId = sanitizeFirestoreId(`gift_${g.id}`, 'mitem');
      if (!nextItems.some((m) => m.id === itemId)) {
        nextItems.push({
          id: itemId,
          skuCode: `GIFT-${idx + 1}`,
          pageId: giftPage.id,
          categoryId: catId,
          subcategoryId: subId,
          title: g.name,
          shortDescription: (g.highlights || []).join(', ') || g.description,
          detailedDescription: g.description,
          mainImageUrl: g.image || '/src/assets/images/decor_table_topper_kit_1797497187039.jpg',
          galleryImages: g.image ? [g.image] : [],
          basePrice: g.price,
          pricingType: 'per_unit',
          unitLabel: g.unit || 'per box',
          qualityGrade: g.category,
          interactionMode: 'both',
          minQty: 1,
          maxQty: 2000,
          gstConfig: { applicable: true, gstRatePercent: 12, taxMode: 'exclusive' },
          variants: [],
          addons: [],
          customerVisibleInfo: g.description,
          tags: [occasionLabel],
          availabilityStatus: g.available ? 'available' : 'on_request',
          featuredPopular: Boolean(g.featured),
          sortOrder: 200 + idx,
          status: 'published',
          ctaLabel: 'Add to Cart / Plan',
          defaultVendorIds: [],
          eligibleOutletIds: ['all'],
          createdByUid: uid,
          updatedByUid: uid,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        });
        importedItems++;
      }
    });
  }

  // Also map Gelato/Bakery retail items into Page M
  const dessertPage = nextPages.find((p) => p.pageCode === 'M');
  if (dessertPage) {
    input.products.slice(0, 20).forEach((prod, idx) => {
      const dietaryLabel = prod.dietary?.[0] || 'Pure Veg';
      const { catId, subId } = ensureCatAndSub(dessertPage.id, prod.category || 'Artisanal Desserts', 'Storefront Menu');
      const itemId = sanitizeFirestoreId(`prod_${prod.id}`, 'mitem');
      if (!nextItems.some((m) => m.id === itemId)) {
        nextItems.push({
          id: itemId,
          skuCode: `OMS-P-${idx + 1}`,
          pageId: dessertPage.id,
          categoryId: catId,
          subcategoryId: subId,
          title: prod.name,
          shortDescription: prod.description || `${prod.category} — ${dietaryLabel}`,
          detailedDescription: prod.description || prod.name,
          mainImageUrl: prod.image || '/src/assets/images/event_gelato_cart_1797092463947.jpg',
          galleryImages: prod.image ? [prod.image] : [],
          basePrice: prod.price,
          pricingType: 'per_unit',
          unitLabel: prod.unitLabel || 'per serving',
          qualityGrade: dietaryLabel,
          interactionMode: 'direct_purchase',
          minQty: 1,
          maxQty: 100,
          gstConfig: { applicable: true, gstRatePercent: 5, taxMode: 'inclusive' },
          variants: [],
          addons: [],
          customerVisibleInfo: prod.description || '',
          tags: [prod.category, dietaryLabel],
          availabilityStatus: prod.available ? 'available' : 'on_request',
          featuredPopular: Boolean(prod.popular),
          sortOrder: 300 + idx,
          status: prod.available ? 'published' : 'draft',
          ctaLabel: 'Add to Cart',
          defaultVendorIds: [],
          eligibleOutletIds: ['all'],
          createdByUid: uid,
          updatedByUid: uid,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        });
        importedItems++;
      }
    });
  }

  emitLocal({
    source: 'local',
    pages: nextPages,
    categories: nextCats,
    subcategories: nextSubs,
    items: nextItems,
  });

  return { importedItems, importedPages };
}

export function toCustomBuiltPageAdapter(
  page: MasterCataloguePageDoc,
  categories: CatalogueCategoryDoc[],
  items: CatalogueItemDoc[]
): CustomBuiltPage {
  const pageCats = categories
    .filter((c) => c.pageId === page.id && c.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const pageItems = items
    .filter((it) => it.pageId === page.id && it.status !== 'archived')
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const adaptedItems: CustomPageItem[] = pageItems.map((it) => {
    const catName = pageCats.find((c) => c.id === it.categoryId)?.name || 'Signature';
    return {
      id: it.id,
      title: it.title,
      category: catName,
      imageUrl: it.mainImageUrl,
      price: it.basePrice,
      unitLabel: formatMasterPricingUnit(it.pricingType, it.unitLabel),
      qualityGrade: it.qualityGrade || 'Boutique Standard',
      description: it.shortDescription || it.detailedDescription,
      ctaLabel: it.ctaLabel || 'Request Quote',
      active: it.status === 'published' && it.availabilityStatus !== 'booked_out',
    };
  });

  return {
    id: page.id,
    slug: page.slug,
    title: page.title,
    subtitle: page.subtitle,
    categoryLabel: page.categoryLabel,
    icon: page.icon,
    iconSizePx: page.iconSizePx,
    published: page.status === 'published',
    showInAdminSidebar: page.showInAdminSidebar,
    showInStorefrontNav: page.showInStorefrontNav,
    showBrandLogo: page.showBrandLogo,
    customHeaderNote: page.customHeaderNote,
    buttonLabel: page.buttonLabel,
    buttonStyle: page.buttonStyle,
    buttonShape: page.buttonShape,
    buttonBorderPx: page.buttonBorderPx,
    buttonBgColor: page.buttonBgColor,
    buttonTextColor: page.buttonTextColor,
    showIconOnButton: page.showIconOnButton,
    primaryColor: page.primaryColor,
    textColor: page.textColor,
    cardBgColor: page.cardBgColor,
    bgMode: page.bgMode,
    bgColor: page.bgColor,
    bgGradientEnd: page.bgGradientEnd,
    tilePattern: page.tilePattern,
    tileOpacity: page.tileOpacity,
    showBanner: page.showBanner,
    bannerImageUrl: page.bannerImageUrl,
    bannerHeight: page.bannerHeight,
    bannerOverlayOpacity: page.bannerOverlayOpacity,
    displayFont: page.displayFont,
    bodyFont: page.bodyFont,
    fontSizeScale: page.fontSizeScale,
    categories: pageCats.map((c) => c.name),
    items: adaptedItems,
    updatedAtIso: page.updatedAtIso,
  };
}
