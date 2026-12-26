import {
  addDoc as rawAddDoc,
  deleteDoc as rawDeleteDoc,
  getDoc as rawGetDoc,
  getDocs as rawGetDocs,
  onSnapshot as rawOnSnapshot,
  setDoc as rawSetDoc,
  updateDoc as rawUpdateDoc,
  writeBatch as rawWriteBatch,
  type CollectionReference,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
  type FirestoreError,
  type Query,
  type QuerySnapshot,
  type SetOptions,
  type SnapshotListenOptions,
  type Unsubscribe,
  type UpdateData,
  type WithFieldValue,
  type WriteBatch,
} from 'firebase/firestore';
import {
  checkFirewallGuard,
  isRuntimeUserAdmin,
  trackFirestoreOps,
} from './firebaseQuotaTracker';

function getRefPath(ref: unknown): string {
  if (!ref || typeof ref !== 'object') return '';
  const direct = (ref as { path?: unknown }).path;
  if (typeof direct === 'string') return direct;
  const queryPath = (ref as { _query?: { path?: { canonicalString?: () => string } } })._query?.path?.canonicalString?.();
  return typeof queryPath === 'string' ? queryPath : '';
}

function isSystemStatsRef(ref: unknown): boolean {
  const p = getRefPath(ref);
  return p.startsWith('system_stats');
}

function isSystemControlRef(ref: unknown): boolean {
  const p = getRefPath(ref);
  return p.startsWith('system_stats') || p.startsWith('system_security');
}

function isEssentialAuthReadRef(ref: unknown): boolean {
  const p = getRefPath(ref);
  return (
    p.startsWith('users') ||
    p.startsWith('adminSessions') ||
    p.startsWith('staffInvites')
  );
}

function isEssentialAuthWriteRef(ref: unknown): boolean {
  const p = getRefPath(ref);
  return p.startsWith('users/') || p.startsWith('adminSessions/');
}

function enforceReadGuard(ref: unknown): void {
  if (isSystemControlRef(ref)) return;
  const essential = isEssentialAuthReadRef(ref);
  if (essential) return;
  const guard = checkFirewallGuard({
    operation: 'read',
    isAdmin: isRuntimeUserAdmin(),
    essential,
    path: getRefPath(ref),
  });
  if (!guard.allowed) {
    throw new Error(guard.reason || 'Request blocked by Website Firewall.');
  }
}

function enforceWriteGuard(ref: unknown): void {
  if (isSystemControlRef(ref) || isEssentialAuthWriteRef(ref)) return;
  const guard = checkFirewallGuard({
    operation: 'write',
    isAdmin: isRuntimeUserAdmin(),
    path: getRefPath(ref),
  });
  if (!guard.allowed) {
    throw new Error(guard.reason || 'Write blocked by Website Firewall.');
  }
}

const ENTERPRISE_READ_UNIT_BYTES = 4096;
const MAX_ESTIMATED_DOC_BYTES = 1_500_000;

function estimateValueBytes(value: unknown, depth = 0): number {
  if (value === null || value === undefined || depth > 8) return 4;
  const t = typeof value;
  if (t === 'string') return (value as string).length + 4;
  if (t === 'number') return 8;
  if (t === 'boolean') return 1;
  if (t !== 'object') return 8;
  if (Array.isArray(value)) {
    let sum = 8;
    for (let i = 0; i < value.length && sum < MAX_ESTIMATED_DOC_BYTES; i += 1) {
      sum += estimateValueBytes(value[i], depth + 1);
    }
    return Math.min(MAX_ESTIMATED_DOC_BYTES, sum);
  }
  const obj = value as Record<string, unknown>;
  // Firestore Timestamp-like object
  if (typeof obj.seconds === 'number' && typeof obj.nanoseconds === 'number') return 8;
  let sum = 16;
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length && sum < MAX_ESTIMATED_DOC_BYTES; i += 1) {
    const k = keys[i];
    sum += k.length + 4 + estimateValueBytes(obj[k], depth + 1);
  }
  return Math.min(MAX_ESTIMATED_DOC_BYTES, sum);
}

/**
 * Estimates Firestore Enterprise Edition read units for a document snapshot
 * (1 read unit per 4 KiB of document data, minimum 1 unit even if missing).
 */
function estimateDocReadUnits(snap: unknown): number {
  if (!snap || typeof snap !== 'object') return 1;
  const s = snap as { exists?: () => boolean; data?: () => unknown };
  if (typeof s.exists === 'function' && !s.exists()) return 1;
  if (typeof s.data !== 'function') return 1;
  try {
    const bytes = estimateValueBytes(s.data());
    return Math.max(1, Math.ceil(bytes / ENTERPRISE_READ_UNIT_BYTES));
  } catch {
    return 1;
  }
}

function countSnapshotReads(snapshot: unknown, isFirstServerEmission: boolean): number {
  if (!snapshot || typeof snapshot !== 'object') return 0;
  // QuerySnapshot has docChanges()
  const qs = snapshot as Partial<QuerySnapshot<DocumentData>> & { docs?: unknown[] };
  if (typeof qs.docChanges === 'function') {
    if (isFirstServerEmission) {
      if (Array.isArray(qs.docs) && qs.docs.length > 0) {
        return qs.docs.reduce<number>((sum, d) => sum + estimateDocReadUnits(d), 0);
      }
      // Firestore bills at least 1 read even when a query returns 0 docs
      return 1;
    }
    const changes = qs.docChanges();
    if (changes.length === 0) return 0;
    return changes.reduce<number>((sum, ch) => sum + estimateDocReadUnits(ch.doc), 0);
  }
  // DocumentSnapshot (exists or missing both cost at least 1 read unit)
  return estimateDocReadUnits(snapshot);
}

export async function getDoc<AppModelType = DocumentData, DbModelType extends DocumentData = DocumentData>(
  reference: DocumentReference<AppModelType, DbModelType>
): Promise<DocumentSnapshot<AppModelType, DbModelType>> {
  enforceReadGuard(reference);
  const snap = await rawGetDoc(reference);
  if (!isSystemStatsRef(reference)) {
    trackFirestoreOps('reads', estimateDocReadUnits(snap));
  }
  return snap;
}

export async function getDocs<AppModelType = DocumentData, DbModelType extends DocumentData = DocumentData>(
  query: Query<AppModelType, DbModelType>
): Promise<QuerySnapshot<AppModelType, DbModelType>> {
  enforceReadGuard(query);
  const snap = await rawGetDocs(query);
  if (!isSystemStatsRef(query)) {
    // Firestore Enterprise bills 1 read unit per 4 KiB per doc (min 1 unit for empty query)
    const units =
      snap.docs.length > 0
        ? snap.docs.reduce((sum, d) => sum + estimateDocReadUnits(d), 0)
        : 1;
    trackFirestoreOps('reads', units);
  }
  return snap;
}

export function onSnapshot<AppModelType = DocumentData, DbModelType extends DocumentData = DocumentData>(
  reference: DocumentReference<AppModelType, DbModelType>,
  onNext: (snapshot: DocumentSnapshot<AppModelType, DbModelType>) => void,
  onError?: (error: FirestoreError) => void
): Unsubscribe;
export function onSnapshot<AppModelType = DocumentData, DbModelType extends DocumentData = DocumentData>(
  query: Query<AppModelType, DbModelType>,
  onNext: (snapshot: QuerySnapshot<AppModelType, DbModelType>) => void,
  onError?: (error: FirestoreError) => void
): Unsubscribe;
export function onSnapshot<AppModelType = DocumentData, DbModelType extends DocumentData = DocumentData>(
  reference: DocumentReference<AppModelType, DbModelType>,
  options: SnapshotListenOptions,
  onNext: (snapshot: DocumentSnapshot<AppModelType, DbModelType>) => void,
  onError?: (error: FirestoreError) => void
): Unsubscribe;
export function onSnapshot<AppModelType = DocumentData, DbModelType extends DocumentData = DocumentData>(
  query: Query<AppModelType, DbModelType>,
  options: SnapshotListenOptions,
  onNext: (snapshot: QuerySnapshot<AppModelType, DbModelType>) => void,
  onError?: (error: FirestoreError) => void
): Unsubscribe;
export function onSnapshot(
  refOrQuery: any,
  optionsOrOnNext: any,
  onNextOrOnError?: any,
  maybeOnError?: any
): Unsubscribe {
  const skipTrack = isSystemStatsRef(refOrQuery);
  const hasOptions = typeof optionsOrOnNext !== 'function';
  const userOnNext = hasOptions ? onNextOrOnError : optionsOrOnNext;
  const userOnError = hasOptions ? maybeOnError : onNextOrOnError;

  if (!isSystemControlRef(refOrQuery) && !isEssentialAuthReadRef(refOrQuery)) {
    const guard = checkFirewallGuard({
      operation: 'read',
      isAdmin: isRuntimeUserAdmin(),
      essential: false,
      path: getRefPath(refOrQuery),
    });
    if (!guard.allowed) {
      userOnError?.({
        code: 'permission-denied',
        message: guard.reason || 'Listener blocked by Website Firewall.',
      } as FirestoreError);
      return () => {};
    }
  }

  let isFirstServerEmission = true;
  const wrappedOnNext = (snap: any) => {
    if (!skipTrack) {
      // Only count confirmed server snapshots (skip local cache & optimistic write echoes)
      const fromCache = Boolean(snap?.metadata?.fromCache);
      const hasPendingWrites = Boolean(snap?.metadata?.hasPendingWrites);
      if (!fromCache && !hasPendingWrites) {
        const count = countSnapshotReads(snap, isFirstServerEmission);
        if (count > 0) trackFirestoreOps('reads', count);
        isFirstServerEmission = false;
      }
    }
    userOnNext?.(snap);
  };

  if (hasOptions) {
    return rawOnSnapshot(refOrQuery, optionsOrOnNext, wrappedOnNext, userOnError);
  }
  return rawOnSnapshot(refOrQuery, wrappedOnNext, userOnError);
}

export async function setDoc<AppModelType = DocumentData, DbModelType extends DocumentData = DocumentData>(
  reference: DocumentReference<AppModelType, DbModelType>,
  data: WithFieldValue<AppModelType> | Partial<AppModelType>,
  options?: SetOptions
): Promise<void> {
  enforceWriteGuard(reference);
  if (options) {
    await rawSetDoc(reference, data as any, options);
  } else {
    await rawSetDoc(reference, data as WithFieldValue<AppModelType>);
  }
  if (!isSystemStatsRef(reference)) {
    trackFirestoreOps('writes', 1);
  }
}

export async function updateDoc<AppModelType = DocumentData, DbModelType extends DocumentData = DocumentData>(
  reference: DocumentReference<AppModelType, DbModelType>,
  data: UpdateData<DbModelType>
): Promise<void> {
  enforceWriteGuard(reference);
  await rawUpdateDoc(reference, data);
  if (!isSystemStatsRef(reference)) {
    trackFirestoreOps('writes', 1);
  }
}

export async function addDoc<AppModelType = DocumentData, DbModelType extends DocumentData = DocumentData>(
  reference: CollectionReference<AppModelType, DbModelType>,
  data: WithFieldValue<AppModelType>
): Promise<DocumentReference<AppModelType, DbModelType>> {
  enforceWriteGuard(reference);
  const ref = await rawAddDoc(reference, data);
  if (!isSystemStatsRef(reference)) {
    trackFirestoreOps('writes', 1);
  }
  return ref;
}

export async function deleteDoc<AppModelType = DocumentData, DbModelType extends DocumentData = DocumentData>(
  reference: DocumentReference<AppModelType, DbModelType>
): Promise<void> {
  enforceWriteGuard(reference);
  await rawDeleteDoc(reference);
  if (!isSystemStatsRef(reference)) {
    trackFirestoreOps('deletes', 1);
  }
}

/** Wraps writeBatch so firewall guards and live quota counts apply on commit. */
export function writeBatch(firestore: Firestore): WriteBatch {
  const inner = rawWriteBatch(firestore);
  let writes = 0;
  let deletes = 0;
  let nonControlOpPath = '';

  const noteRef = (ref: unknown) => {
    if (!nonControlOpPath && !isSystemControlRef(ref) && !isEssentialAuthWriteRef(ref)) {
      nonControlOpPath = getRefPath(ref) || 'batch';
    }
  };

  return {
    set(docRef: any, data: any, options?: any) {
      noteRef(docRef);
      writes += 1;
      return options ? inner.set(docRef, data, options) : inner.set(docRef, data);
    },
    update(docRef: any, ...rest: any[]) {
      noteRef(docRef);
      writes += 1;
      return (inner.update as any)(docRef, ...rest);
    },
    delete(docRef: any) {
      noteRef(docRef);
      deletes += 1;
      return inner.delete(docRef);
    },
    async commit() {
      if (nonControlOpPath) {
        const guard = checkFirewallGuard({
          operation: 'write',
          isAdmin: isRuntimeUserAdmin(),
          path: nonControlOpPath,
        });
        if (!guard.allowed) {
          throw new Error(guard.reason || 'Batch write blocked by Website Firewall.');
        }
      }
      await inner.commit();
      if (writes > 0) trackFirestoreOps('writes', writes);
      if (deletes > 0) trackFirestoreOps('deletes', deletes);
    },
  } as WriteBatch;
}
