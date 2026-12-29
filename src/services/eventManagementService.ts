import {
  collection,
  doc,
  limit,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  deleteDoc,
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
  CustomerEnquiryDoc,
  CustomerEnquiryStatus,
  EventChecklistTaskDoc,
  EventFunctionDoc,
  EventGuestDoc,
  EventProjectDoc,
  FunctionServiceSelectionDoc,
} from '../types/oms';

const LS_ENQUIRIES_KEY = 'oms_customer_enquiries_v1';
const LS_PROJECTS_KEY = 'oms_event_projects_v1';
const LS_SUBS_PREFIX = 'oms_event_project_sub_';
const PROJECTS_CACHE_TTL_MS = 10 * 60 * 1000;
let lastProjectsFetchAtMs = 0;
let eventHooksBound = false;

function ensureEventHooks(): void {
  if (eventHooksBound || typeof window === 'undefined') return;
  eventHooksBound = true;
  window.addEventListener('oms-before-signout', () => {
    lastProjectsFetchAtMs = 0;
    try {
      window.localStorage.removeItem(LS_ENQUIRIES_KEY);
      window.localStorage.removeItem(LS_PROJECTS_KEY);
      const toRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(LS_SUBS_PREFIX)) toRemove.push(k);
      }
      toRemove.forEach((k) => window.localStorage.removeItem(k));
    } catch {
      // ignore storage errors
    }
  });
  subscribeCacheChange('eventProjects', () => {
    if (lastProjectsFetchAtMs === 0) return;
    lastProjectsFetchAtMs = 0;
    void refreshEventProjects(true);
  });
}

export async function refreshEventProjects(force = false): Promise<EventProjectDoc[]> {
  ensureEventHooks();
  if (!force && lastProjectsFetchAtMs > 0 && Date.now() - lastProjectsFetchAtMs < PROJECTS_CACHE_TTL_MS) {
    return readJson<EventProjectDoc[]>(LS_PROJECTS_KEY, []);
  }
  try {
    const snap = await getDocs(query(collection(db, 'eventProjects'), limit(150)));
    const docs = snap.docs
      .map((d) => d.data() as EventProjectDoc)
      .sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
    writeJson(LS_PROJECTS_KEY, docs);
    lastProjectsFetchAtMs = Date.now();
    updateSharedChannelValue('eventProjects:all', docs);
    return docs;
  } catch (err) {
    logFirestoreError(err, OperationType.LIST, 'eventProjects');
    return readJson<EventProjectDoc[]>(LS_PROJECTS_KEY, []);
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
    // ignore storage errors
  }
}

function getUid(): string {
  return auth.currentUser?.uid || 'local_admin';
}

function getAuthorName(): string {
  return auth.currentUser?.displayName || auth.currentUser?.email || 'Event Coordinator';
}

// ---------- ENQUIRIES ----------

export function subscribeEnquiries(
  options: { customerUidOnly?: string },
  onData: (rows: CustomerEnquiryDoc[]) => void
): () => void {
  ensureEventHooks();
  const customerUid = options.customerUidOnly || '';
  const channelKey = customerUid ? `enquiries:uid:${customerUid}` : 'enquiries:all';
  const local = readJson<CustomerEnquiryDoc[]>(LS_ENQUIRIES_KEY, []);
  const filterLocal = (arr: CustomerEnquiryDoc[]) =>
    customerUid ? arr.filter((e) => e.customerUid === customerUid) : arr;

  return subscribeSharedChannel<CustomerEnquiryDoc[]>(
    channelKey,
    (emit) => {
      const q = customerUid
        ? query(
            collection(db, 'enquiries'),
            where('customerUid', '==', customerUid),
            limit(100)
          )
        : query(collection(db, 'enquiries'), limit(200));

      return onSnapshot(
        q,
        (snap) => {
          const docs = snap.docs
            .map((d) => d.data() as CustomerEnquiryDoc)
            .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
          if (!snap.metadata.fromCache || docs.length > 0) {
            if (!customerUid) {
              writeJson(LS_ENQUIRIES_KEY, docs);
            }
            emit(docs);
          }
        },
        (err) => {
          logFirestoreError(err, OperationType.LIST, 'enquiries');
          if (isPermissionOrSetupError(err)) {
            emit(filterLocal(readJson<CustomerEnquiryDoc[]>(LS_ENQUIRIES_KEY, [])));
          }
        }
      );
    },
    onData,
    { initialValue: filterLocal(local) }
  );
}

export async function saveCustomerEnquiry(
  enquiry: CustomerEnquiryDoc
): Promise<{ syncedToCloud: boolean }> {
  const local = readJson<CustomerEnquiryDoc[]>(LS_ENQUIRIES_KEY, []);
  const next = local.some((e) => e.id === enquiry.id)
    ? local.map((e) => (e.id === enquiry.id ? enquiry : e))
    : [enquiry, ...local];
  writeJson(LS_ENQUIRIES_KEY, next);

  try {
    const refDoc = doc(db, 'enquiries', enquiry.id);
    const prev = await getDoc(refDoc);
    await setDoc(refDoc, {
      ...enquiry,
      createdAt: prev.exists() ? prev.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { syncedToCloud: true };
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `enquiries/${enquiry.id}`);
    return { syncedToCloud: false };
  }
}

export async function updateEnquiryStatus(
  enquiryId: string,
  status: CustomerEnquiryStatus,
  updates?: Partial<CustomerEnquiryDoc>
): Promise<void> {
  const local = readJson<CustomerEnquiryDoc[]>(LS_ENQUIRIES_KEY, []);
  const found = local.find((e) => e.id === enquiryId);
  if (found) {
    const updated: CustomerEnquiryDoc = {
      ...found,
      ...updates,
      status,
      updatedAtIso: new Date().toISOString(),
    };
    await saveCustomerEnquiry(updated);
  }
}

export async function syncPublicInboxToEnquiries(): Promise<number> {
  try {
    const token = await auth.currentUser?.getIdToken().catch(() => undefined);
    const res = await fetch('/api/enquiries/public-inbox', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return 0;
    const data = (await res.json()) as { enquiries?: CustomerEnquiryDoc[] };
    const rows = Array.isArray(data.enquiries) ? data.enquiries : [];
    if (rows.length === 0) return 0;

    const local = readJson<CustomerEnquiryDoc[]>(LS_ENQUIRIES_KEY, []);
    const syncedIds: string[] = [];
    for (const r of rows) {
      if (!local.some((l) => l.id === r.id)) {
        await saveCustomerEnquiry(r);
      }
      syncedIds.push(r.id);
    }

    if (syncedIds.length > 0 && token) {
      await fetch('/api/enquiries/mark-synced', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ids: syncedIds }),
      });
    }
    return rows.length;
  } catch {
    return 0;
  }
}

// ---------- EVENT PROJECTS & SUBCOLLECTIONS ----------

export function subscribeEventProjects(
  options: { clientUidOnly?: string },
  onData: (rows: EventProjectDoc[]) => void
): () => void {
  ensureEventHooks();
  const clientUid = options.clientUidOnly || '';
  const channelKey = clientUid ? `eventProjects:uid:${clientUid}` : 'eventProjects:all';
  const local = readJson<EventProjectDoc[]>(LS_PROJECTS_KEY, []);
  const filterLocal = (arr: EventProjectDoc[]) =>
    clientUid ? arr.filter((p) => p.clientUid === clientUid) : arr;

  return subscribeSharedChannel<EventProjectDoc[]>(
    channelKey,
    (emit) => {
      if (!clientUid) {
        void refreshEventProjects(false);
        return () => {};
      }
      const q = query(
        collection(db, 'eventProjects'),
        where('clientUid', '==', clientUid),
        limit(100)
      );
      return onSnapshot(
        q,
        (snap) => {
          const docs = snap.docs
            .map((d) => d.data() as EventProjectDoc)
            .sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
          if (docs.length > 0 || !snap.metadata.fromCache) emit(docs);
        },
        (err) => {
          logFirestoreError(err, OperationType.LIST, 'eventProjects');
          if (isPermissionOrSetupError(err)) {
            emit(filterLocal(readJson<EventProjectDoc[]>(LS_PROJECTS_KEY, [])));
          }
        }
      );
    },
    onData,
    { initialValue: filterLocal(local), graceMs: 60_000 }
  );
}

export async function saveEventProject(project: EventProjectDoc): Promise<{ syncedToCloud: boolean }> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const clean: EventProjectDoc = {
    ...project,
    createdByUid: project.createdByUid || uid,
    updatedByUid: uid,
    createdAtIso: project.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };

  const local = readJson<EventProjectDoc[]>(LS_PROJECTS_KEY, []);
  const next = local.some((p) => p.id === clean.id)
    ? local.map((p) => (p.id === clean.id ? clean : p))
    : [clean, ...local];
  writeJson(LS_PROJECTS_KEY, next);
  updateSharedChannelValue('eventProjects:all', next);

  try {
    const refDoc = doc(db, 'eventProjects', clean.id);
    const prev = await getDoc(refDoc);
    await setDoc(refDoc, {
      ...clean,
      createdByUid: prev.exists() ? (prev.data().createdByUid || uid) : uid,
      createdAt: prev.exists() ? prev.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    broadcastCacheChange('eventProjects');
    return { syncedToCloud: true };
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `eventProjects/${clean.id}`);
    return { syncedToCloud: false };
  }
}

export interface ProjectWorkspaceData {
  functions: EventFunctionDoc[];
  serviceSelections: FunctionServiceSelectionDoc[];
  tasks: EventChecklistTaskDoc[];
  guests: EventGuestDoc[];
}

function getLocalSubData(projectId: string): ProjectWorkspaceData {
  return readJson<ProjectWorkspaceData>(`${LS_SUBS_PREFIX}${projectId}`, {
    functions: [],
    serviceSelections: [],
    tasks: [],
    guests: [],
  });
}

function setLocalSubData(projectId: string, data: ProjectWorkspaceData): void {
  writeJson(`${LS_SUBS_PREFIX}${projectId}`, data);
}

export function subscribeEventProjectWorkspace(
  projectId: string,
  onData: (data: ProjectWorkspaceData) => void
): () => void {
  const initial = getLocalSubData(projectId);
  return subscribeSharedChannel<ProjectWorkspaceData>(
    `eventProjectWorkspace:${projectId}`,
    (emit) => {
      let state = getLocalSubData(projectId);

      const commitWorkspace = () => {
        setLocalSubData(projectId, state);
        emit({ ...state });
      };

      const unsubFn = onSnapshot(
        query(collection(db, 'eventProjects', projectId, 'functions'), limit(50)),
        (snap) => {
          if (!snap.empty || !snap.metadata.fromCache) {
            state = {
              ...state,
              functions: snap.docs
                .map((d) => d.data() as EventFunctionDoc)
                .sort((a, b) => a.sortOrder - b.sortOrder),
            };
            commitWorkspace();
          }
        },
        (err) => logFirestoreError(err, OperationType.LIST, `eventProjects/${projectId}/functions`)
      );

      const unsubSel = onSnapshot(
        query(collection(db, 'eventProjects', projectId, 'serviceSelections'), limit(200)),
        (snap) => {
          if (!snap.empty || !snap.metadata.fromCache) {
            state = {
              ...state,
              serviceSelections: snap.docs.map((d) => d.data() as FunctionServiceSelectionDoc),
            };
            commitWorkspace();
          }
        },
        (err) =>
          logFirestoreError(err, OperationType.LIST, `eventProjects/${projectId}/serviceSelections`)
      );

      const unsubTasks = onSnapshot(
        query(collection(db, 'eventProjects', projectId, 'tasks'), limit(200)),
        (snap) => {
          if (!snap.empty || !snap.metadata.fromCache) {
            state = {
              ...state,
              tasks: snap.docs.map((d) => d.data() as EventChecklistTaskDoc),
            };
            commitWorkspace();
          }
        },
        (err) => logFirestoreError(err, OperationType.LIST, `eventProjects/${projectId}/tasks`)
      );

      const unsubGuests = onSnapshot(
        query(collection(db, 'eventProjects', projectId, 'guests'), limit(500)),
        (snap) => {
          if (!snap.empty || !snap.metadata.fromCache) {
            state = {
              ...state,
              guests: snap.docs.map((d) => d.data() as EventGuestDoc),
            };
            commitWorkspace();
          }
        },
        (err) => logFirestoreError(err, OperationType.LIST, `eventProjects/${projectId}/guests`)
      );

      return () => {
        unsubFn();
        unsubSel();
        unsubTasks();
        unsubGuests();
      };
    },
    onData,
    { initialValue: initial }
  );
}

export async function saveEventFunction(fnDoc: EventFunctionDoc): Promise<void> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const clean: EventFunctionDoc = {
    ...fnDoc,
    createdByUid: fnDoc.createdByUid || uid,
    updatedByUid: uid,
    createdAtIso: fnDoc.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };
  const sub = getLocalSubData(clean.projectId);
  const next = sub.functions.some((f) => f.id === clean.id)
    ? sub.functions.map((f) => (f.id === clean.id ? clean : f))
    : [...sub.functions, clean];
  setLocalSubData(clean.projectId, { ...sub, functions: next });

  try {
    const refDoc = doc(db, 'eventProjects', clean.projectId, 'functions', clean.id);
    const prev = await getDoc(refDoc);
    await setDoc(refDoc, {
      ...clean,
      createdByUid: prev.exists() ? (prev.data().createdByUid || uid) : uid,
      createdAt: prev.exists() ? prev.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `eventProjects/${clean.projectId}/functions/${clean.id}`);
  }
}

export async function deleteEventFunction(projectId: string, functionId: string): Promise<void> {
  const sub = getLocalSubData(projectId);
  setLocalSubData(projectId, {
    ...sub,
    functions: sub.functions.filter((f) => f.id !== functionId),
    serviceSelections: sub.serviceSelections.filter((s) => s.functionId !== functionId),
  });
  try {
    await deleteDoc(doc(db, 'eventProjects', projectId, 'functions', functionId));
  } catch (err) {
    logFirestoreError(err, OperationType.DELETE, `eventProjects/${projectId}/functions/${functionId}`);
  }
}

export async function saveFunctionServiceSelection(
  sel: FunctionServiceSelectionDoc
): Promise<void> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const clean: FunctionServiceSelectionDoc = {
    ...sel,
    createdByUid: sel.createdByUid || uid,
    updatedByUid: uid,
    createdAtIso: sel.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };
  const sub = getLocalSubData(clean.projectId);
  const next = sub.serviceSelections.some((s) => s.id === clean.id)
    ? sub.serviceSelections.map((s) => (s.id === clean.id ? clean : s))
    : [...sub.serviceSelections, clean];
  setLocalSubData(clean.projectId, { ...sub, serviceSelections: next });

  try {
    const refDoc = doc(db, 'eventProjects', clean.projectId, 'serviceSelections', clean.id);
    const prev = await getDoc(refDoc);
    await setDoc(refDoc, {
      ...clean,
      createdByUid: prev.exists() ? (prev.data().createdByUid || uid) : uid,
      createdAt: prev.exists() ? prev.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    logFirestoreError(
      err,
      OperationType.WRITE,
      `eventProjects/${clean.projectId}/serviceSelections/${clean.id}`
    );
  }
}

export async function deleteFunctionServiceSelection(
  projectId: string,
  selectionId: string
): Promise<void> {
  const sub = getLocalSubData(projectId);
  setLocalSubData(projectId, {
    ...sub,
    serviceSelections: sub.serviceSelections.filter((s) => s.id !== selectionId),
  });
  try {
    await deleteDoc(doc(db, 'eventProjects', projectId, 'serviceSelections', selectionId));
  } catch (err) {
    logFirestoreError(
      err,
      OperationType.DELETE,
      `eventProjects/${projectId}/serviceSelections/${selectionId}`
    );
  }
}

export async function saveEventTask(task: EventChecklistTaskDoc): Promise<void> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const clean: EventChecklistTaskDoc = {
    ...task,
    createdByUid: task.createdByUid || uid,
    updatedByUid: uid,
    createdAtIso: task.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };
  const sub = getLocalSubData(clean.projectId);
  const next = sub.tasks.some((t) => t.id === clean.id)
    ? sub.tasks.map((t) => (t.id === clean.id ? clean : t))
    : [...sub.tasks, clean];
  setLocalSubData(clean.projectId, { ...sub, tasks: next });

  try {
    const refDoc = doc(db, 'eventProjects', clean.projectId, 'tasks', clean.id);
    const prev = await getDoc(refDoc);
    await setDoc(refDoc, {
      ...clean,
      createdByUid: prev.exists() ? (prev.data().createdByUid || uid) : uid,
      createdAt: prev.exists() ? prev.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `eventProjects/${clean.projectId}/tasks/${clean.id}`);
  }
}

export async function saveEventGuest(guest: EventGuestDoc): Promise<void> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const clean: EventGuestDoc = {
    ...guest,
    createdByUid: guest.createdByUid || uid,
    updatedByUid: uid,
    createdAtIso: guest.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };
  const sub = getLocalSubData(clean.projectId);
  const next = sub.guests.some((g) => g.id === clean.id)
    ? sub.guests.map((g) => (g.id === clean.id ? clean : g))
    : [...sub.guests, clean];
  setLocalSubData(clean.projectId, { ...sub, guests: next });

  try {
    const refDoc = doc(db, 'eventProjects', clean.projectId, 'guests', clean.id);
    const prev = await getDoc(refDoc);
    await setDoc(refDoc, {
      ...clean,
      createdByUid: prev.exists() ? (prev.data().createdByUid || uid) : uid,
      createdAt: prev.exists() ? prev.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `eventProjects/${clean.projectId}/guests/${clean.id}`);
  }
}

export async function convertEnquiryToEventProject(
  enquiry: CustomerEnquiryDoc
): Promise<EventProjectDoc> {
  const uid = getUid();
  const coordinatorName = getAuthorName();
  const nowIso = new Date().toISOString();
  const projectId = `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const projectCode = `EVT-${Math.floor(1000 + Math.random() * 9000)}`;

  const project: EventProjectDoc = {
    id: projectId,
    projectCode,
    title: enquiry.eventTitle || `${enquiry.customerName} — ${enquiry.eventType}`,
    eventType: enquiry.eventType || 'Wedding',
    clientUid: enquiry.customerUid || `client_${Date.now().toString(36)}`,
    clientName: enquiry.customerName,
    clientPhone: enquiry.customerPhone,
    ...(enquiry.customerEmail ? { clientEmail: enquiry.customerEmail } : {}),
    startDate: enquiry.eventStartDate,
    endDate: enquiry.eventEndDate || enquiry.eventStartDate,
    ...(enquiry.venueId ? { primaryVenueId: enquiry.venueId } : {}),
    primaryVenueName: enquiry.venueText || 'Venue TBD',
    ...(enquiry.cityArea ? { cityArea: enquiry.cityArea } : {}),
    totalEstimatedGuests: enquiry.estimatedGuestCount || 150,
    targetBudgetInr: enquiry.estimatedTotalInr || 0,
    coordinatorUid: uid,
    coordinatorName,
    status: 'Planning',
    linkedEnquiryId: enquiry.id,
    notes: enquiry.notes,
    createdByUid: uid,
    updatedByUid: uid,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  await saveEventProject(project);

  // Auto-create initial function(s) grouped by customer's functionPreference
  const prefNames = Array.from(
    new Set(
      (enquiry.items || [])
        .map((i) => i.functionPreference?.trim())
        .filter((x): x is string => Boolean(x))
    )
  );
  const fnNames =
    prefNames.length > 0
      ? prefNames
      : enquiry.eventType.toLowerCase().includes('wedding')
        ? ['Main Wedding & Reception']
        : [enquiry.eventType || 'Main Event'];

  const fnIdByName = new Map<string, string>();
  for (let i = 0; i < fnNames.length; i++) {
    const fnName = fnNames[i];
    const fnId = `fn_${Date.now().toString(36)}_${i + 1}`;
    fnIdByName.set(fnName, fnId);
    await saveEventFunction({
      id: fnId,
      projectId,
      functionName: fnName,
      date: enquiry.eventStartDate,
      startTime: '18:00',
      endTime: '23:30',
      ...(enquiry.venueId ? { venueId: enquiry.venueId } : {}),
      venueHallName: enquiry.venueText || 'Main Lawn / Banquet',
      guestCount: enquiry.estimatedGuestCount || 150,
      themeOrTradition: fnName,
      sortOrder: (i + 1) * 10,
      status: 'Planned',
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    });
  }

  const defaultFnId = fnIdByName.get(fnNames[0])!;
  for (let i = 0; i < (enquiry.items || []).length; i++) {
    const line = enquiry.items[i];
    const targetFnId =
      (line.functionPreference && fnIdByName.get(line.functionPreference.trim())) || defaultFnId;
    const addonsPerUnit = (line.selectedAddons || []).reduce(
      (acc, a) => acc + Number(a.price || 0) * Number(a.qty || 1),
      0
    );
    const rate = Number(line.unitPriceSnapshot || 0);
    const qty = Number(line.qty || 1);
    const lineTotal = rate * qty + addonsPerUnit;

    await saveFunctionServiceSelection({
      id: `sel_${Date.now().toString(36)}_${i + 1}`,
      projectId,
      functionId: targetFnId,
      cataloguePageId: line.pageId,
      catalogueCategoryId: line.categoryNameSnapshot || 'cat',
      catalogueItemId: line.catalogueItemId,
      titleSnapshot: line.titleSnapshot,
      pricingTypeSnapshot: line.pricingTypeSnapshot,
      unitLabelSnapshot: line.unitLabelSnapshot,
      ...(line.selectedVariantLabel ? { variantLabel: line.selectedVariantLabel } : {}),
      ...(line.selectedAddons?.length
        ? {
            addonsSummary: line.selectedAddons
              .map((a) => `${a.title} (x${a.qty})`)
              .join(', '),
          }
        : {}),
      qty,
      unitRateInr: rate,
      gstRatePercent: 18,
      lineTotalInr: lineTotal,
      status: 'Shortlisted',
      ...(line.specialInstructions ? { notes: line.specialInstructions } : {}),
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    });
  }

  await updateEnquiryStatus(enquiry.id, 'Converted to Project', {
    linkedEventProjectId: projectId,
    assignedCoordinatorUid: uid,
  });

  return project;
}

export function getProjectSubcollectionsSnapshot(projectId: string): ProjectWorkspaceData {
  return getLocalSubData(projectId);
}
