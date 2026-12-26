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
  trackEnterpriseOp,
} from './firebaseQuotaTracker';

const textEncoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

function utf8ByteLength(str: string): number {
  if (textEncoder) return textEncoder.encode(str).length;
  // Fallback exact UTF-8 byte counter for non-TextEncoder environments
  let bytes = 0;
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      i += 1;
      bytes += 4;
    } else bytes += 3;
  }
  return bytes;
}

function getRefPath(ref: unknown): string {
  if (!ref || typeof ref !== 'object') return '';
  const direct = (ref as { path?: unknown }).path;
  if (typeof direct === 'string') return direct;
  const queryPath = (
    ref as { _query?: { path?: { canonicalString?: () => string } } }
  )._query?.path?.canonicalString?.();
  return typeof queryPath === 'string' ? queryPath : '';
}

export function getCollectionNameFromPath(path: string): string {
  const cleaned = path.replace(/^\/+|\/+$/g, '');
  if (!cleaned) return 'unknown';
  const segs = cleaned.split('/');
  // For subcollections (e.g. eventProjects/{id}/tasks), surface collection group cleanly
  if (segs.length >= 3 && segs.length % 2 === 1) {
    return `${segs[0]}/${segs[segs.length - 1]}`;
  }
  if (segs.length >= 4 && segs.length % 2 === 0) {
    return `${segs[0]}/${segs[segs.length - 2]}`;
  }
  return segs[0] || 'unknown';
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
const ENTERPRISE_WRITE_UNIT_BYTES = 1024;

/**
 * Computes UTF-8 byte size of a Firestore value without artificial truncation or
 * a hard 1.5 MB cap, using a WeakSet cycle guard so nested objects are measured fully.
 */
export function estimateValueUtf8Bytes(value: unknown, seen = new WeakSet<object>()): number {
  if (value === null || value === undefined) return 1;
  const t = typeof value;
  if (t === 'string') return utf8ByteLength(value as string) + 1;
  if (t === 'number') return 8;
  if (t === 'boolean') return 1;
  if (t === 'bigint') return 8;
  if (t !== 'object') return 8;

  const obj = value as object;
  if (seen.has(obj)) return 0;
  seen.add(obj);

  if (Array.isArray(obj)) {
    let sum = 2;
    for (let i = 0; i < obj.length; i += 1) {
      sum += estimateValueUtf8Bytes(obj[i], seen);
    }
    return sum;
  }

  // Firestore Timestamp-like
  const rec = obj as Record<string, unknown>;
  if (typeof rec.seconds === 'number' && typeof rec.nanoseconds === 'number') return 8;
  // Firestore GeoPoint-like
  if (
    typeof rec.latitude === 'number' &&
    typeof rec.longitude === 'number' &&
    Object.keys(rec).length <= 3
  ) {
    return 16;
  }
  // Firestore FieldValue sentinel (serverTimestamp / increment / deleteField)
  if (typeof rec._methodName === 'string') return 8;
  // Uint8Array / Blob-like bytes
  if (obj instanceof Uint8Array) return obj.byteLength;

  let sum = 4;
  const keys = Object.keys(rec);
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i];
    sum += utf8ByteLength(k) + 1 + estimateValueUtf8Bytes(rec[k], seen);
  }
  return sum;
}

/**
 * Estimates Firestore Enterprise Edition 4 KiB read units for a document snapshot
 * (minimum 1 unit even if missing). Does NOT include server-side index entry bytes
 * or firestore.rules get()/exists() reads.
 */
function estimateDocReadUnits(snap: unknown, refPathFallback = ''): number {
  if (!snap || typeof snap !== 'object') return 1;
  const s = snap as { exists?: () => boolean; data?: () => unknown; ref?: { path?: string } };
  const docPath = s.ref?.path || refPathFallback;
  const nameOverhead = docPath ? utf8ByteLength(docPath) + 32 : 32;
  if (typeof s.exists === 'function' && !s.exists()) return 1;
  if (typeof s.data !== 'function') return 1;
  try {
    const bytes = nameOverhead + estimateValueUtf8Bytes(s.data());
    return Math.max(1, Math.ceil(bytes / ENTERPRISE_READ_UNIT_BYTES));
  } catch {
    return 1;
  }
}

/**
 * Estimates Firestore Enterprise Edition 1 KiB write units for a mutation payload.
 * Server-side index writes and prior document size `max(old, new)` are not fully
 * observable on the client and are noted in the dashboard disclaimer.
 */
function estimatePayloadWriteUnits(data: unknown, refPath = ''): number {
  const nameOverhead = refPath ? utf8ByteLength(refPath) + 32 : 32;
  try {
    const bytes = nameOverhead + estimateValueUtf8Bytes(data);
    return Math.max(1, Math.ceil(bytes / ENTERPRISE_WRITE_UNIT_BYTES));
  } catch {
    return 1;
  }
}

function countSnapshotUnits(
  snapshot: unknown,
  isFirstServerEmission: boolean,
  refPath: string
): { kind: 'readUnits' | 'realtimeUpdateUnits'; units: number; operation: string } {
  if (!snapshot || typeof snapshot !== 'object') {
    return { kind: 'readUnits', units: 0, operation: 'onSnapshot:initial' };
  }
  const qs = snapshot as Partial<QuerySnapshot<DocumentData>> & { docs?: unknown[] };
  if (typeof qs.docChanges === 'function') {
    if (isFirstServerEmission) {
      const units =
        Array.isArray(qs.docs) && qs.docs.length > 0
          ? qs.docs.reduce<number>((sum, d) => sum + estimateDocReadUnits(d, refPath), 0)
          : 1; // Empty query minimum
      return { kind: 'readUnits', units, operation: 'onSnapshot:initial' };
    }
    const changes = qs.docChanges();
    if (changes.length === 0) {
      return { kind: 'realtimeUpdateUnits', units: 0, operation: 'onSnapshot:update' };
    }
    const units = changes.reduce<number>(
      (sum, ch) => sum + estimateDocReadUnits(ch.doc, refPath),
      0
    );
    return { kind: 'realtimeUpdateUnits', units, operation: 'onSnapshot:update' };
  }

  // DocumentSnapshot
  const units = estimateDocReadUnits(snapshot, refPath);
  return isFirstServerEmission
    ? { kind: 'readUnits', units, operation: 'onSnapshot:initial' }
    : { kind: 'realtimeUpdateUnits', units, operation: 'onSnapshot:update' };
}

export async function getDoc<
  AppModelType = DocumentData,
  DbModelType extends DocumentData = DocumentData,
>(
  reference: DocumentReference<AppModelType, DbModelType>
): Promise<DocumentSnapshot<AppModelType, DbModelType>> {
  enforceReadGuard(reference);
  const path = getRefPath(reference);
  const snap = await rawGetDoc(reference);
  if (!isSystemStatsRef(reference)) {
    trackEnterpriseOp({
      kind: 'readUnits',
      collection: getCollectionNameFromPath(path),
      operation: 'getDoc',
      units: estimateDocReadUnits(snap, path),
    });
  }
  return snap;
}

export async function getDocs<
  AppModelType = DocumentData,
  DbModelType extends DocumentData = DocumentData,
>(query: Query<AppModelType, DbModelType>): Promise<QuerySnapshot<AppModelType, DbModelType>> {
  enforceReadGuard(query);
  const path = getRefPath(query);
  const snap = await rawGetDocs(query);
  if (!isSystemStatsRef(query)) {
    const units =
      snap.docs.length > 0
        ? snap.docs.reduce((sum, d) => sum + estimateDocReadUnits(d, path), 0)
        : 1;
    trackEnterpriseOp({
      kind: 'readUnits',
      collection: getCollectionNameFromPath(path),
      operation: 'getDocs',
      units,
    });
  }
  return snap;
}

export function onSnapshot<
  AppModelType = DocumentData,
  DbModelType extends DocumentData = DocumentData,
>(
  reference: DocumentReference<AppModelType, DbModelType>,
  onNext: (snapshot: DocumentSnapshot<AppModelType, DbModelType>) => void,
  onError?: (error: FirestoreError) => void
): Unsubscribe;
export function onSnapshot<
  AppModelType = DocumentData,
  DbModelType extends DocumentData = DocumentData,
>(
  query: Query<AppModelType, DbModelType>,
  onNext: (snapshot: QuerySnapshot<AppModelType, DbModelType>) => void,
  onError?: (error: FirestoreError) => void
): Unsubscribe;
export function onSnapshot<
  AppModelType = DocumentData,
  DbModelType extends DocumentData = DocumentData,
>(
  reference: DocumentReference<AppModelType, DbModelType>,
  options: SnapshotListenOptions,
  onNext: (snapshot: DocumentSnapshot<AppModelType, DbModelType>) => void,
  onError?: (error: FirestoreError) => void
): Unsubscribe;
export function onSnapshot<
  AppModelType = DocumentData,
  DbModelType extends DocumentData = DocumentData,
>(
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
  const path = getRefPath(refOrQuery);
  const collectionName = getCollectionNameFromPath(path);
  const skipTrack = isSystemStatsRef(refOrQuery);
  const hasOptions = typeof optionsOrOnNext !== 'function';
  const userOnNext = hasOptions ? onNextOrOnError : optionsOrOnNext;
  const userOnError = hasOptions ? maybeOnError : onNextOrOnError;

  if (!isSystemControlRef(refOrQuery) && !isEssentialAuthReadRef(refOrQuery)) {
    const guard = checkFirewallGuard({
      operation: 'read',
      isAdmin: isRuntimeUserAdmin(),
      essential: false,
      path,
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
      // Skip purely cached / optimistic local write echoes
      const fromCache = Boolean(snap?.metadata?.fromCache);
      const hasPendingWrites = Boolean(snap?.metadata?.hasPendingWrites);
      if (!fromCache && !hasPendingWrites) {
        const result = countSnapshotUnits(snap, isFirstServerEmission, path);
        if (result.units > 0) {
          trackEnterpriseOp({
            kind: result.kind,
            collection: collectionName,
            operation: result.operation,
            units: result.units,
          });
        }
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

export async function setDoc<
  AppModelType = DocumentData,
  DbModelType extends DocumentData = DocumentData,
>(
  reference: DocumentReference<AppModelType, DbModelType>,
  data: WithFieldValue<AppModelType> | Partial<AppModelType>,
  options?: SetOptions
): Promise<void> {
  enforceWriteGuard(reference);
  const path = getRefPath(reference);
  if (options) {
    await rawSetDoc(reference, data as any, options);
  } else {
    await rawSetDoc(reference, data as WithFieldValue<AppModelType>);
  }
  if (!isSystemStatsRef(reference)) {
    trackEnterpriseOp({
      kind: 'writeUnits',
      collection: getCollectionNameFromPath(path),
      operation: 'setDoc',
      units: estimatePayloadWriteUnits(data, path),
    });
  }
}

export async function updateDoc<
  AppModelType = DocumentData,
  DbModelType extends DocumentData = DocumentData,
>(
  reference: DocumentReference<AppModelType, DbModelType>,
  data: UpdateData<DbModelType>
): Promise<void> {
  enforceWriteGuard(reference);
  const path = getRefPath(reference);
  await rawUpdateDoc(reference, data);
  if (!isSystemStatsRef(reference)) {
    trackEnterpriseOp({
      kind: 'writeUnits',
      collection: getCollectionNameFromPath(path),
      operation: 'updateDoc',
      units: estimatePayloadWriteUnits(data, path),
    });
  }
}

export async function addDoc<
  AppModelType = DocumentData,
  DbModelType extends DocumentData = DocumentData,
>(
  reference: CollectionReference<AppModelType, DbModelType>,
  data: WithFieldValue<AppModelType>
): Promise<DocumentReference<AppModelType, DbModelType>> {
  enforceWriteGuard(reference);
  const path = getRefPath(reference);
  const ref = await rawAddDoc(reference, data);
  if (!isSystemStatsRef(reference)) {
    trackEnterpriseOp({
      kind: 'writeUnits',
      collection: getCollectionNameFromPath(path),
      operation: 'addDoc',
      units: estimatePayloadWriteUnits(data, path),
    });
  }
  return ref;
}

export async function deleteDoc<
  AppModelType = DocumentData,
  DbModelType extends DocumentData = DocumentData,
>(reference: DocumentReference<AppModelType, DbModelType>): Promise<void> {
  enforceWriteGuard(reference);
  const path = getRefPath(reference);
  await rawDeleteDoc(reference);
  if (!isSystemStatsRef(reference)) {
    trackEnterpriseOp({
      kind: 'deleteUnits',
      collection: getCollectionNameFromPath(path),
      operation: 'deleteDoc',
      units: 1,
    });
  }
}

/** Wraps writeBatch so firewall guards and accurate 1 KiB Enterprise write estimates apply on commit. */
export function writeBatch(firestore: Firestore): WriteBatch {
  const inner = rawWriteBatch(firestore);
  const writesByCol = new Map<string, number>();
  const deletesByCol = new Map<string, number>();
  let nonControlOpPath = '';

  const noteRef = (ref: unknown) => {
    if (!nonControlOpPath && !isSystemControlRef(ref) && !isEssentialAuthWriteRef(ref)) {
      nonControlOpPath = getRefPath(ref) || 'batch';
    }
  };

  return {
    set(docRef: any, data: any, options?: any) {
      noteRef(docRef);
      if (!isSystemStatsRef(docRef)) {
        const path = getRefPath(docRef);
        const col = getCollectionNameFromPath(path);
        writesByCol.set(col, (writesByCol.get(col) || 0) + estimatePayloadWriteUnits(data, path));
      }
      return options ? inner.set(docRef, data, options) : inner.set(docRef, data);
    },
    update(docRef: any, ...rest: any[]) {
      noteRef(docRef);
      if (!isSystemStatsRef(docRef)) {
        const path = getRefPath(docRef);
        const col = getCollectionNameFromPath(path);
        writesByCol.set(
          col,
          (writesByCol.get(col) || 0) + estimatePayloadWriteUnits(rest[0], path)
        );
      }
      return (inner.update as any)(docRef, ...rest);
    },
    delete(docRef: any) {
      noteRef(docRef);
      if (!isSystemStatsRef(docRef)) {
        const col = getCollectionNameFromPath(getRefPath(docRef));
        deletesByCol.set(col, (deletesByCol.get(col) || 0) + 1);
      }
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
      writesByCol.forEach((units, col) => {
        trackEnterpriseOp({
          kind: 'writeUnits',
          collection: col,
          operation: 'writeBatch:set/update',
          units,
        });
      });
      deletesByCol.forEach((units, col) => {
        trackEnterpriseOp({
          kind: 'deleteUnits',
          collection: col,
          operation: 'writeBatch:delete',
          units,
        });
      });
    },
  } as WriteBatch;
}
