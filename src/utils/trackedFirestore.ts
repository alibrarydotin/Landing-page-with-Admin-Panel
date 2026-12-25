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
import { trackFirestoreOps } from './firebaseQuotaTracker';

function isSystemStatsRef(ref: unknown): boolean {
  if (!ref || typeof ref !== 'object') return false;
  const maybePath = (ref as { path?: unknown }).path;
  return typeof maybePath === 'string' && maybePath.startsWith('system_stats');
}

function countSnapshotReads(snapshot: unknown, isFirstServerEmission: boolean): number {
  if (!snapshot || typeof snapshot !== 'object') return 0;
  // QuerySnapshot has docChanges()
  const qs = snapshot as Partial<QuerySnapshot<DocumentData>>;
  if (typeof qs.docChanges === 'function') {
    if (isFirstServerEmission) {
      // Firestore bills at least 1 read even when a query returns 0 docs
      return Math.max(1, typeof qs.size === 'number' ? qs.size : qs.docChanges().length);
    }
    return qs.docChanges().length;
  }
  // DocumentSnapshot (exists or missing both cost 1 read)
  return 1;
}

export async function getDoc<AppModelType = DocumentData, DbModelType extends DocumentData = DocumentData>(
  reference: DocumentReference<AppModelType, DbModelType>
): Promise<DocumentSnapshot<AppModelType, DbModelType>> {
  const snap = await rawGetDoc(reference);
  if (!isSystemStatsRef(reference)) {
    trackFirestoreOps('reads', 1);
  }
  return snap;
}

export async function getDocs<AppModelType = DocumentData, DbModelType extends DocumentData = DocumentData>(
  query: Query<AppModelType, DbModelType>
): Promise<QuerySnapshot<AppModelType, DbModelType>> {
  const snap = await rawGetDocs(query);
  if (!isSystemStatsRef(query)) {
    // Firestore bills at least 1 read even for an empty query result
    trackFirestoreOps('reads', Math.max(1, snap.size));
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
  await rawUpdateDoc(reference, data);
  if (!isSystemStatsRef(reference)) {
    trackFirestoreOps('writes', 1);
  }
}

export async function addDoc<AppModelType = DocumentData, DbModelType extends DocumentData = DocumentData>(
  reference: CollectionReference<AppModelType, DbModelType>,
  data: WithFieldValue<AppModelType>
): Promise<DocumentReference<AppModelType, DbModelType>> {
  const ref = await rawAddDoc(reference, data);
  if (!isSystemStatsRef(reference)) {
    trackFirestoreOps('writes', 1);
  }
  return ref;
}

export async function deleteDoc<AppModelType = DocumentData, DbModelType extends DocumentData = DocumentData>(
  reference: DocumentReference<AppModelType, DbModelType>
): Promise<void> {
  await rawDeleteDoc(reference);
  if (!isSystemStatsRef(reference)) {
    trackFirestoreOps('deletes', 1);
  }
}

/** Wraps writeBatch so committed write/delete counts are batched into the live quota tracker. */
export function writeBatch(firestore: Firestore): WriteBatch {
  const inner = rawWriteBatch(firestore);
  let writes = 0;
  let deletes = 0;

  return {
    set(docRef: any, data: any, options?: any) {
      writes += 1;
      return options ? inner.set(docRef, data, options) : inner.set(docRef, data);
    },
    update(docRef: any, ...rest: any[]) {
      writes += 1;
      return (inner.update as any)(docRef, ...rest);
    },
    delete(docRef: any) {
      deletes += 1;
      return inner.delete(docRef);
    },
    async commit() {
      await inner.commit();
      if (writes > 0) trackFirestoreOps('writes', writes);
      if (deletes > 0) trackFirestoreOps('deletes', deletes);
    },
  } as WriteBatch;
}
