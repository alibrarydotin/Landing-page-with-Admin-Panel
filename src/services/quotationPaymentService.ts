import {
  collection,
  doc,
  limit,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
} from '../utils/trackedFirestore';
import {
  auth,
  db,
  isPermissionOrSetupError,
  logFirestoreError,
  OperationType,
} from '../firebase';
import {
  subscribeSharedChannel,
  updateSharedChannelValue,
} from '../utils/firestoreSubscriptionHub';
import {
  broadcastCacheChange,
  subscribeCacheChange,
} from '../utils/cacheSync';
import {
  PaymentLedgerEntryDoc,
  QuotationDoc,
  QuotationLineItem,
  QuotationMilestone,
} from '../types/oms';

const LS_QUOTES_KEY = 'oms_quotations_v1';
const LS_PAYMENTS_KEY = 'oms_payment_ledger_v1';
const FINANCE_CACHE_TTL_MS = 10 * 60 * 1000;
let lastQuotesFetchAtMs = 0;
let lastPaymentsFetchAtMs = 0;
let financeHooksBound = false;

function ensureFinanceHooks(): void {
  if (financeHooksBound || typeof window === 'undefined') return;
  financeHooksBound = true;
  window.addEventListener('oms-before-signout', () => {
    lastQuotesFetchAtMs = 0;
    lastPaymentsFetchAtMs = 0;
    try {
      window.localStorage.removeItem(LS_QUOTES_KEY);
      window.localStorage.removeItem(LS_PAYMENTS_KEY);
    } catch {
      // ignore storage errors
    }
  });
  subscribeCacheChange('quotations', () => {
    if (lastQuotesFetchAtMs === 0) return;
    lastQuotesFetchAtMs = 0;
    void refreshQuotations(true);
  });
  subscribeCacheChange('paymentLedger', () => {
    if (lastPaymentsFetchAtMs === 0) return;
    lastPaymentsFetchAtMs = 0;
    void refreshPaymentLedger(true);
  });
}

export async function refreshQuotations(force = false): Promise<QuotationDoc[]> {
  ensureFinanceHooks();
  if (!force && lastQuotesFetchAtMs > 0 && Date.now() - lastQuotesFetchAtMs < FINANCE_CACHE_TTL_MS) {
    return readJson<QuotationDoc[]>(LS_QUOTES_KEY, []);
  }
  try {
    const snap = await getDocs(query(collection(db, 'quotations'), limit(200)));
    const docs = snap.docs
      .map((d) => d.data() as QuotationDoc)
      .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
    writeJson(LS_QUOTES_KEY, docs);
    lastQuotesFetchAtMs = Date.now();
    updateSharedChannelValue('quotations:all', docs);
    return docs;
  } catch (err) {
    logFirestoreError(err, OperationType.LIST, 'quotations');
    return readJson<QuotationDoc[]>(LS_QUOTES_KEY, []);
  }
}

export async function refreshPaymentLedger(force = false): Promise<PaymentLedgerEntryDoc[]> {
  ensureFinanceHooks();
  if (!force && lastPaymentsFetchAtMs > 0 && Date.now() - lastPaymentsFetchAtMs < FINANCE_CACHE_TTL_MS) {
    return readJson<PaymentLedgerEntryDoc[]>(LS_PAYMENTS_KEY, []);
  }
  try {
    const snap = await getDocs(query(collection(db, 'paymentLedger'), limit(300)));
    const docs = snap.docs
      .map((d) => d.data() as PaymentLedgerEntryDoc)
      .sort((a, b) => (b.paymentDate || '').localeCompare(a.paymentDate || ''));
    writeJson(LS_PAYMENTS_KEY, docs);
    lastPaymentsFetchAtMs = Date.now();
    updateSharedChannelValue('paymentLedger:all', docs);
    return docs;
  } catch (err) {
    logFirestoreError(err, OperationType.LIST, 'paymentLedger');
    return readJson<PaymentLedgerEntryDoc[]>(LS_PAYMENTS_KEY, []);
  }
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, val: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore
  }
}

function getUid(): string {
  return auth.currentUser?.uid || 'local_admin';
}

export function recalculateQuotationTotals(input: {
  items: QuotationLineItem[];
  additionalCharges: Array<{ id: string; label: string; amountInr: number }>;
  discountType: 'flat' | 'percent';
  discountValue: number;
  gstSupplyType: 'intra_state' | 'inter_state';
  milestones?: QuotationMilestone[];
}): {
  items: QuotationLineItem[];
  subtotalInr: number;
  discountAmountInr: number;
  additionalChargesTotalInr: number;
  taxableValueInr: number;
  cgstInr: number;
  sgstInr: number;
  igstInr: number;
  grandTotalInr: number;
  optionalItemsTotalInr: number;
  milestones: QuotationMilestone[];
} {
  let subtotalInr = 0;
  let optionalItemsTotalInr = 0;
  let totalTaxBeforeDiscount = 0;

  const normalizedItems = input.items.map((item) => {
    const gross = Number(item.qty || 0) * Number(item.unitRateInr || 0);
    const rate = Number(item.gstRatePercent || 0);
    let lineSubtotal = gross;
    let lineTax = 0;

    if (item.taxMode === 'inclusive' && rate > 0) {
      lineSubtotal = gross / (1 + rate / 100);
      lineTax = gross - lineSubtotal;
    } else {
      lineSubtotal = gross;
      lineTax = (gross * rate) / 100;
    }

    const roundedSub = Math.round(lineSubtotal * 100) / 100;
    const roundedTax = Math.round(lineTax * 100) / 100;
    const roundedTotal = Math.round((roundedSub + roundedTax) * 100) / 100;

    if (item.isOptional && !item.optionalSelectedByClient) {
      optionalItemsTotalInr += roundedTotal;
    } else {
      subtotalInr += roundedSub;
      totalTaxBeforeDiscount += roundedTax;
    }

    return {
      ...item,
      lineSubtotalInr: roundedSub,
      lineTaxInr: roundedTax,
      lineTotalInr: roundedTotal,
    };
  });

  const additionalChargesTotalInr = input.additionalCharges.reduce(
    (sum, c) => sum + Math.max(0, Number(c.amountInr || 0)),
    0
  );

  const preDiscountBase = subtotalInr + additionalChargesTotalInr;
  const rawDiscount =
    input.discountType === 'percent'
      ? (preDiscountBase * Math.max(0, Math.min(100, Number(input.discountValue || 0)))) / 100
      : Math.max(0, Number(input.discountValue || 0));
  const discountAmountInr = Math.min(preDiscountBase, Math.round(rawDiscount * 100) / 100);

  const taxableValueInr = Math.max(0, Math.round((preDiscountBase - discountAmountInr) * 100) / 100);
  const discountRatio = preDiscountBase > 0 ? taxableValueInr / preDiscountBase : 1;
  const effectiveGstTotal = Math.round(totalTaxBeforeDiscount * discountRatio * 100) / 100;

  let cgstInr = 0;
  let sgstInr = 0;
  let igstInr = 0;
  if (input.gstSupplyType === 'inter_state') {
    igstInr = effectiveGstTotal;
  } else {
    cgstInr = Math.round((effectiveGstTotal / 2) * 100) / 100;
    sgstInr = Math.round((effectiveGstTotal - cgstInr) * 100) / 100;
  }

  const grandTotalInr = Math.round(taxableValueInr + cgstInr + sgstInr + igstInr);

  const baseMilestones: QuotationMilestone[] =
    input.milestones && input.milestones.length > 0
      ? input.milestones
      : [
          {
            id: 'ms_booking',
            label: 'Booking Advance (Block Dates & Venue)',
            percent: 30,
            amountInr: 0,
            dueWhen: 'Upon Quotation Approval',
          },
          {
            id: 'ms_pre_event',
            label: 'Pre-Event Preparation & Vendor Mobilisation',
            percent: 50,
            amountInr: 0,
            dueWhen: '10 Days Before Event',
          },
          {
            id: 'ms_final',
            label: 'Final Settlement',
            percent: 20,
            amountInr: 0,
            dueWhen: '1 Day Before / Function Day',
          },
        ];

  const recalculatedMilestones = baseMilestones.map((m) => ({
    ...m,
    amountInr: Math.round((grandTotalInr * Number(m.percent || 0)) / 100),
  }));

  return {
    items: normalizedItems,
    subtotalInr: Math.round(subtotalInr),
    discountAmountInr: Math.round(discountAmountInr),
    additionalChargesTotalInr: Math.round(additionalChargesTotalInr),
    taxableValueInr: Math.round(taxableValueInr),
    cgstInr: Math.round(cgstInr),
    sgstInr: Math.round(sgstInr),
    igstInr: Math.round(igstInr),
    grandTotalInr,
    optionalItemsTotalInr: Math.round(optionalItemsTotalInr),
    milestones: recalculatedMilestones,
  };
}

export function subscribeQuotations(
  options: { clientUidOnly?: string },
  onData: (rows: QuotationDoc[]) => void
): () => void {
  ensureFinanceHooks();
  const clientUid = options.clientUidOnly || '';
  const channelKey = clientUid ? `quotations:uid:${clientUid}` : 'quotations:all';
  const local = readJson<QuotationDoc[]>(LS_QUOTES_KEY, []);
  const filterLocal = (arr: QuotationDoc[]) =>
    clientUid ? arr.filter((q) => q.clientUid === clientUid) : arr;

  return subscribeSharedChannel<QuotationDoc[]>(
    channelKey,
    (emit) => {
      if (!clientUid) {
        // Admin low-churn list: cached getDocs (10-min TTL) + manual refresh
        void refreshQuotations(false);
        return () => {};
      }
      // Keep live updates for individual customer portal views
      const q = query(
        collection(db, 'quotations'),
        where('clientUid', '==', clientUid),
        limit(100)
      );
      return onSnapshot(
        q,
        (snap) => {
          const docs = snap.docs
            .map((d) => d.data() as QuotationDoc)
            .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
          if (docs.length > 0 || !snap.metadata.fromCache) {
            emit(docs);
          }
        },
        (err) => {
          logFirestoreError(err, OperationType.LIST, 'quotations');
          if (isPermissionOrSetupError(err)) {
            emit(filterLocal(readJson<QuotationDoc[]>(LS_QUOTES_KEY, [])));
          }
        }
      );
    },
    onData,
    { initialValue: filterLocal(local), graceMs: 60_000 }
  );
}

export async function saveQuotation(quote: QuotationDoc): Promise<{ syncedToCloud: boolean }> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const clean: QuotationDoc = {
    ...quote,
    createdByUid: quote.createdByUid || uid,
    updatedByUid: uid,
    createdAtIso: quote.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };

  const local = readJson<QuotationDoc[]>(LS_QUOTES_KEY, []);
  const next = local.some((q) => q.id === clean.id)
    ? local.map((q) => (q.id === clean.id ? clean : q))
    : [clean, ...local];
  writeJson(LS_QUOTES_KEY, next);
  updateSharedChannelValue('quotations:all', next);

  try {
    const refDoc = doc(db, 'quotations', clean.id);
    const prev = await getDoc(refDoc);
    await setDoc(refDoc, {
      ...clean,
      createdByUid: prev.exists() ? (prev.data().createdByUid || uid) : uid,
      createdAt: prev.exists() ? prev.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    broadcastCacheChange('quotations');
    return { syncedToCloud: true };
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `quotations/${clean.id}`);
    return { syncedToCloud: false };
  }
}

export async function submitClientQuotationResponse(
  quote: QuotationDoc,
  decision: 'Approved' | 'Changes Requested',
  note?: string
): Promise<void> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const nextStatus = decision === 'Approved' ? 'Approved by Client' : 'Revision Requested';
  const updated: QuotationDoc = {
    ...quote,
    status: nextStatus,
    clientApprovalStatus: decision,
    clientApprovalNote: (note || '').slice(0, 950),
    clientRespondedAtIso: nowIso,
    updatedByUid: uid,
    updatedAtIso: nowIso,
  };
  await saveQuotation(updated);
}

export function subscribePaymentLedger(
  options: { clientUidOnly?: string },
  onData: (rows: PaymentLedgerEntryDoc[]) => void
): () => void {
  ensureFinanceHooks();
  const clientUid = options.clientUidOnly || '';
  const channelKey = clientUid ? `paymentLedger:uid:${clientUid}` : 'paymentLedger:all';
  const local = readJson<PaymentLedgerEntryDoc[]>(LS_PAYMENTS_KEY, []);
  const filterLocal = (arr: PaymentLedgerEntryDoc[]) =>
    clientUid
      ? arr.filter((p) => p.clientUid === clientUid && p.direction === 'client_receipt')
      : arr;

  return subscribeSharedChannel<PaymentLedgerEntryDoc[]>(
    channelKey,
    (emit) => {
      if (!clientUid) {
        // Admin low-churn list: cached getDocs (10-min TTL) + manual refresh
        void refreshPaymentLedger(false);
        return () => {};
      }
      const q = query(
        collection(db, 'paymentLedger'),
        where('clientUid', '==', clientUid),
        where('direction', '==', 'client_receipt'),
        limit(100)
      );
      return onSnapshot(
        q,
        (snap) => {
          const docs = snap.docs
            .map((d) => d.data() as PaymentLedgerEntryDoc)
            .sort((a, b) => (b.paymentDate || '').localeCompare(a.paymentDate || ''));
          if (docs.length > 0 || !snap.metadata.fromCache) {
            emit(docs);
          }
        },
        (err) => {
          logFirestoreError(err, OperationType.LIST, 'paymentLedger');
          if (isPermissionOrSetupError(err)) {
            emit(filterLocal(readJson<PaymentLedgerEntryDoc[]>(LS_PAYMENTS_KEY, [])));
          }
        }
      );
    },
    onData,
    { initialValue: filterLocal(local), graceMs: 60_000 }
  );
}

export async function savePaymentLedgerEntry(
  entry: PaymentLedgerEntryDoc
): Promise<{ syncedToCloud: boolean }> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const clean: PaymentLedgerEntryDoc = {
    ...entry,
    recordedByUid: entry.recordedByUid || uid,
    createdAtIso: entry.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };
  const local = readJson<PaymentLedgerEntryDoc[]>(LS_PAYMENTS_KEY, []);
  const next = local.some((p) => p.id === clean.id)
    ? local.map((p) => (p.id === clean.id ? clean : p))
    : [clean, ...local];
  writeJson(LS_PAYMENTS_KEY, next);
  updateSharedChannelValue('paymentLedger:all', next);

  try {
    const refDoc = doc(db, 'paymentLedger', clean.id);
    const prev = await getDoc(refDoc);
    await setDoc(refDoc, {
      ...clean,
      recordedByUid: prev.exists() ? (prev.data().recordedByUid || uid) : uid,
      createdAt: prev.exists() ? prev.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    broadcastCacheChange('paymentLedger');
    return { syncedToCloud: true };
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `paymentLedger/${clean.id}`);
    return { syncedToCloud: false };
  }
}

export function computeProjectFinancialSummary(
  projectId: string,
  quotes: QuotationDoc[],
  ledger: PaymentLedgerEntryDoc[]
): {
  activeQuoteTotalInr: number;
  clientReceivedInr: number;
  clientBalanceInr: number;
  vendorPaidInr: number;
  netCashPositionInr: number;
} {
  const projectQuotes = quotes.filter((q) => q.projectId === projectId && q.status !== 'Cancelled');
  const activeQuote =
    projectQuotes.find((q) => q.status === 'Approved by Client') ||
    projectQuotes[0];

  const activeQuoteTotalInr = activeQuote?.grandTotalInr || 0;

  const clientReceivedInr = ledger
    .filter(
      (e) =>
        e.projectId === projectId &&
        e.direction === 'client_receipt' &&
        e.status !== 'Reversed'
    )
    .reduce((sum, e) => sum + Number(e.amountInr || 0), 0);

  const vendorPaidInr = ledger
    .filter(
      (e) =>
        e.projectId === projectId &&
        e.direction === 'vendor_payout' &&
        e.status !== 'Reversed'
    )
    .reduce((sum, e) => sum + Number(e.amountInr || 0), 0);

  return {
    activeQuoteTotalInr,
    clientReceivedInr,
    clientBalanceInr: Math.max(0, activeQuoteTotalInr - clientReceivedInr),
    vendorPaidInr,
    netCashPositionInr: clientReceivedInr - vendorPaidInr,
  };
}
