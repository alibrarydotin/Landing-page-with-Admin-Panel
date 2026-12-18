import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  CheckSquare,
  FileText,
  Layers,
  MapPin,
  Plus,
  Search,
  Square,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useOms } from '../../context/OmsContext';
import {
  deleteEventFunction,
  deleteFunctionServiceSelection,
  ProjectWorkspaceData,
  saveEventFunction,
  saveEventGuest,
  saveEventProject,
  saveEventTask,
  saveFunctionServiceSelection,
  subscribeEventProjectWorkspace,
} from '../../services/eventManagementService';
import {
  formatMasterPricingUnit,
  MasterCatalogueSnapshot,
  subscribeMasterCatalogue,
} from '../../services/masterCatalogueService';
import {
  checkVendorAvailabilityOnDate,
  subscribeVendors,
} from '../../services/vendorVenueService';
import {
  CatalogueItemDoc,
  EventChecklistTaskDoc,
  EventFunctionDoc,
  EventFunctionStatus,
  EventGuestDoc,
  EventProjectDoc,
  EventProjectStatus,
  FunctionServiceSelectionDoc,
  ServiceSelectionStatus,
  VendorProfileDoc,
} from '../../types/oms';

interface EventFunctionsManagerProps {
  project: EventProjectDoc;
  allProjects: EventProjectDoc[];
  onBackToProjects: () => void;
  onOpenQuotations: (projectId: string) => void;
}

const PRESET_FUNCTIONS = ['Haldi', 'Mehendi', 'Sangeet', 'Wedding / Varmala', 'Reception'];
const PROJECT_STATUSES: EventProjectStatus[] = [
  'Enquiry',
  'Planning',
  'Quoted',
  'Confirmed',
  'In Execution',
  'Completed',
  'Cancelled',
];
const FUNCTION_STATUSES: EventFunctionStatus[] = [
  'Planned',
  'Confirmed',
  'In Progress',
  'Completed',
  'Cancelled',
];
const SELECTION_STATUSES: ServiceSelectionStatus[] = [
  'Shortlisted',
  'Vendor Assigned',
  'Confirmed',
  'On-Site',
  'Completed',
];

export const EventFunctionsManager: React.FC<EventFunctionsManagerProps> = ({
  project,
  allProjects,
  onBackToProjects,
  onOpenQuotations,
}) => {
  const { firebaseUser, userProfile } = useAuth();
  const { showToast } = useOms();

  const [projectDraft, setProjectDraft] = useState<EventProjectDoc>(project);
  const [workspace, setWorkspace] = useState<ProjectWorkspaceData>({
    functions: [],
    serviceSelections: [],
    tasks: [],
    guests: [],
  });
  const [masterCatalogue, setMasterCatalogue] = useState<MasterCatalogueSnapshot>({
    pages: [],
    categories: [],
    subcategories: [],
    items: [],
    source: 'local',
  });
  const [vendors, setVendors] = useState<VendorProfileDoc[]>([]);

  const [activeFunctionId, setActiveFunctionId] = useState<string>('');
  const [subPanel, setSubPanel] = useState<'services' | 'tasks' | 'guests'>('services');

  // Function creator
  const [newFnName, setNewFnName] = useState('');
  const [confirmDeleteFnId, setConfirmDeleteFnId] = useState<string | null>(null);

  // Master Service Picker Modal
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerPageId, setPickerPageId] = useState<string>('ALL');
  const [pickerCatId, setPickerCatId] = useState<string>('ALL');
  const [pickerSubId, setPickerSubId] = useState<string>('ALL');
  const [pickerSearch, setPickerSearch] = useState('');

  // Task creator
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDue, setTaskDue] = useState(project.startDate);
  const [taskAssignee, setTaskAssignee] = useState(project.coordinatorName || 'Event Desk');
  const [taskPriority, setTaskPriority] = useState<'High' | 'Medium' | 'Low'>('Medium');

  // Guest creator
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestSide, setGuestSide] = useState<EventGuestDoc['side']>('Bride');
  const [guestPax, setGuestPax] = useState(2);
  const [guestRoom, setGuestRoom] = useState('');
  const [guestPickup, setGuestPickup] = useState('');

  useEffect(() => {
    setProjectDraft(project);
  }, [project]);

  useEffect(() => {
    const u1 = subscribeEventProjectWorkspace(project.id, (data) => {
      setWorkspace(data);
      setActiveFunctionId((prev) =>
        prev && data.functions.some((f) => f.id === prev)
          ? prev
          : data.functions[0]?.id || ''
      );
    });
    const u2 = subscribeMasterCatalogue({ publishedOnly: false }, setMasterCatalogue);
    const u3 = subscribeVendors(setVendors);
    return () => {
      u1();
      u2();
      u3();
    };
  }, [project.id]);

  const activeFn =
    workspace.functions.find((f) => f.id === activeFunctionId) ||
    workspace.functions[0] ||
    null;

  const activeFnSelections = useMemo(
    () =>
      activeFn
        ? workspace.serviceSelections.filter((s) => s.functionId === activeFn.id)
        : [],
    [workspace.serviceSelections, activeFn]
  );

  const projectCommittedTotal = useMemo(
    () =>
      workspace.serviceSelections.reduce((sum, s) => sum + Number(s.lineTotalInr || 0), 0),
    [workspace.serviceSelections]
  );

  const uid = firebaseUser?.uid || 'local_admin';

  const handleSaveProjectMeta = async () => {
    await saveEventProject(projectDraft);
    showToast(`Saved project ${projectDraft.projectCode}`);
  };

  const handleAddFunction = async (nameToAdd: string) => {
    const clean = nameToAdd.trim();
    if (!clean) return;
    const nowIso = new Date().toISOString();
    const fnId = `fn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const fnDoc: EventFunctionDoc = {
      id: fnId,
      projectId: project.id,
      functionName: clean,
      date: projectDraft.startDate || nowIso.slice(0, 10),
      startTime: '18:00',
      endTime: '23:30',
      venueHallName: projectDraft.primaryVenueName || 'Main Hall / Lawn',
      guestCount: projectDraft.totalEstimatedGuests || 150,
      themeOrTradition: clean,
      sortOrder: (workspace.functions.length + 1) * 10,
      status: 'Planned',
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    await saveEventFunction(fnDoc);
    setActiveFunctionId(fnId);
    setNewFnName('');
    showToast(`Added function "${clean}"`);
  };

  const handleUpdateActiveFunction = async (patch: Partial<EventFunctionDoc>) => {
    if (!activeFn) return;
    await saveEventFunction({ ...activeFn, ...patch });
  };

  const handleAddCatalogueService = async (item: CatalogueItemDoc) => {
    if (!activeFn) {
      showToast('Please create or select a function tab first.');
      return;
    }
    const nowIso = new Date().toISOString();
    const selId = `sel_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const qty = Math.max(1, item.minQty || 1);
    const unitRate = Number(item.basePrice || 0);
    const sel: FunctionServiceSelectionDoc = {
      id: selId,
      projectId: project.id,
      functionId: activeFn.id,
      cataloguePageId: item.pageId,
      catalogueCategoryId: item.categoryId,
      catalogueItemId: item.id,
      titleSnapshot: item.title,
      pricingTypeSnapshot: item.pricingType,
      unitLabelSnapshot: formatMasterPricingUnit(item.pricingType, item.unitLabel),
      qty,
      unitRateInr: unitRate,
      gstRatePercent: item.gstConfig?.applicable ? item.gstConfig.gstRatePercent : 0,
      lineTotalInr: Math.round(qty * unitRate),
      status: 'Shortlisted',
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    await saveFunctionServiceSelection(sel);
    setPickerOpen(false);
    showToast(`Added "${item.title}" to ${activeFn.functionName}`);
  };

  const handleUpdateSelection = async (
    sel: FunctionServiceSelectionDoc,
    patch: Partial<FunctionServiceSelectionDoc>
  ) => {
    const merged: FunctionServiceSelectionDoc = { ...sel, ...patch };
    merged.lineTotalInr = Math.round(
      Math.max(1, Number(merged.qty || 1)) * Math.max(0, Number(merged.unitRateInr || 0))
    );
    await saveFunctionServiceSelection(merged);
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    const nowIso = new Date().toISOString();
    const t: EventChecklistTaskDoc = {
      id: `tsk_${Date.now().toString(36)}`,
      projectId: project.id,
      functionId: activeFn?.id,
      title: taskTitle.trim(),
      dueDate: taskDue || projectDraft.startDate,
      assigneeName: taskAssignee.trim() || userProfile?.displayName || 'Coordinator',
      priority: taskPriority,
      completed: false,
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    await saveEventTask(t);
    setTaskTitle('');
    showToast('Checklist task added');
  };

  const handleAddGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim()) return;
    const nowIso = new Date().toISOString();
    const g: EventGuestDoc = {
      id: `gst_${Date.now().toString(36)}`,
      projectId: project.id,
      guestName: guestName.trim(),
      ...(guestPhone.trim() ? { phone: guestPhone.trim() } : {}),
      side: guestSide,
      rsvpStatus: 'Confirmed',
      paxCount: Math.max(1, guestPax),
      ...(guestRoom.trim() ? { hotelRoomNo: guestRoom.trim() } : {}),
      ...(guestPickup.trim() ? { pickupDetails: guestPickup.trim() } : {}),
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    await saveEventGuest(g);
    setGuestName('');
    setGuestPhone('');
    setGuestRoom('');
    setGuestPickup('');
    showToast('Guest added to hospitality roster');
  };

  const pickerCategories = useMemo(() => {
    if (pickerPageId === 'ALL') return masterCatalogue.categories;
    return masterCatalogue.categories.filter((c) => c.pageId === pickerPageId);
  }, [masterCatalogue.categories, pickerPageId]);

  const pickerSubcategories = useMemo(() => {
    if (pickerCatId === 'ALL') return [];
    return masterCatalogue.subcategories.filter((s) => s.categoryId === pickerCatId);
  }, [masterCatalogue.subcategories, pickerCatId]);

  const pickerItems = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return masterCatalogue.items.filter((it) => {
      if (it.status === 'archived') return false;
      if (pickerPageId !== 'ALL' && it.pageId !== pickerPageId) return false;
      if (pickerCatId !== 'ALL' && it.categoryId !== pickerCatId) return false;
      if (pickerSubId !== 'ALL' && it.subcategoryId !== pickerSubId) return false;
      if (q && !`${it.title} ${it.shortDescription}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [masterCatalogue.items, pickerPageId, pickerCatId, pickerSubId, pickerSearch]);

  return (
    <div className="space-y-5">
      {/* Top Project Bar */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToProjects}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-stone-700 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> All Projects
            </button>
            <div>
              <span className="font-mono text-xs font-bold text-[#A5374F]">
                {projectDraft.projectCode} • {projectDraft.eventType}
              </span>
              <h2 className="font-headline text-xl font-bold text-[#411902]">
                {projectDraft.title}
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="px-3 py-1.5 rounded-xl bg-[#FFF8F0] border border-[#D7A16B]/50 text-right">
              <span className="text-[10px] uppercase font-bold text-stone-500 block">
                Functions Subtotal (Excl. GST)
              </span>
              <span className="font-mono text-sm font-bold text-[#411902] tabular-nums">
                ₹{projectCommittedTotal.toLocaleString('en-IN')}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenQuotations(project.id)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#A5374F] hover:bg-[#8E2D42] text-white text-xs font-bold cursor-pointer"
            >
              <FileText className="w-4 h-4" /> Build / Open Quotation
            </button>
          </div>
        </div>

        {/* Editable Project Metadata Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 pt-3 border-t border-stone-100">
          <input
            type="text"
            value={projectDraft.clientName}
            onChange={(e) => setProjectDraft({ ...projectDraft, clientName: e.target.value })}
            placeholder="Client Name"
            className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs"
          />
          <input
            type="tel"
            value={projectDraft.clientPhone}
            onChange={(e) => setProjectDraft({ ...projectDraft, clientPhone: e.target.value })}
            placeholder="Client Phone"
            className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-mono"
          />
          <input
            type="text"
            value={projectDraft.primaryVenueName}
            onChange={(e) =>
              setProjectDraft({ ...projectDraft, primaryVenueName: e.target.value })
            }
            placeholder="Primary Venue"
            className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs"
          />
          <input
            type="date"
            value={projectDraft.startDate}
            onChange={(e) => setProjectDraft({ ...projectDraft, startDate: e.target.value })}
            className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-mono"
          />
          <select
            value={projectDraft.status}
            onChange={(e) =>
              setProjectDraft({
                ...projectDraft,
                status: e.target.value as EventProjectStatus,
              })
            }
            className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-semibold bg-white"
          >
            {PROJECT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleSaveProjectMeta}
            className="px-3 py-1.5 rounded-lg bg-[#411902] text-white text-xs font-bold hover:bg-[#5A2405] cursor-pointer"
          >
            Save Project Details
          </button>
        </div>
      </div>

      {/* Multi-Function Tabs Strip */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {workspace.functions.map((fn) => {
              const active = activeFn?.id === fn.id;
              const fnCount = workspace.serviceSelections.filter(
                (s) => s.functionId === fn.id
              ).length;
              return (
                <button
                  key={fn.id}
                  type="button"
                  onClick={() => setActiveFunctionId(fn.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'bg-[#411902] text-white shadow-xs'
                      : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  <span>{fn.functionName}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                      active ? 'bg-white/20 text-white' : 'bg-white text-stone-600'
                    }`}
                  >
                    {fnCount}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {PRESET_FUNCTIONS.filter(
              (pf) =>
                !workspace.functions.some(
                  (f) => f.functionName.toLowerCase() === pf.toLowerCase()
                )
            ).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handleAddFunction(preset)}
                className="px-2.5 py-1 rounded-lg border border-dashed border-[#D7A16B] bg-[#FFF8F0] text-[11px] font-semibold text-[#411902] hover:bg-[#FDECD8] cursor-pointer"
              >
                + {preset}
              </button>
            ))}
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={newFnName}
                onChange={(e) => setNewFnName(e.target.value)}
                placeholder="Custom ceremony..."
                className="px-2.5 py-1 rounded-lg border border-stone-300 text-xs w-36"
              />
              <button
                type="button"
                onClick={() => handleAddFunction(newFnName)}
                className="px-2.5 py-1 rounded-lg bg-[#411902] text-white text-xs font-bold cursor-pointer"
              >
                Add
              </button>
            </div>
          </div>
        </div>

        {/* Active Function Workspace */}
        {activeFn ? (
          <div className="space-y-4 pt-3 border-t border-stone-100">
            {/* Function Config Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end bg-[#FAF6F0] p-3.5 rounded-xl border border-[#E7D8CD]">
              <div>
                <label className="block text-[10px] font-bold uppercase text-stone-500 mb-1">
                  Function Date
                </label>
                <input
                  type="date"
                  value={activeFn.date}
                  onChange={(e) => handleUpdateActiveFunction({ date: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-stone-500 mb-1">
                  Time Window
                </label>
                <div className="flex gap-1">
                  <input
                    type="time"
                    value={activeFn.startTime}
                    onChange={(e) => handleUpdateActiveFunction({ startTime: e.target.value })}
                    className="w-1/2 px-1.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-mono"
                  />
                  <input
                    type="time"
                    value={activeFn.endTime}
                    onChange={(e) => handleUpdateActiveFunction({ endTime: e.target.value })}
                    className="w-1/2 px-1.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-stone-500 mb-1">
                  Hall / Lawn / Space
                </label>
                <input
                  type="text"
                  value={activeFn.venueHallName}
                  onChange={(e) =>
                    handleUpdateActiveFunction({ venueHallName: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-stone-500 mb-1">
                  Guests (Pax)
                </label>
                <input
                  type="number"
                  min={1}
                  value={activeFn.guestCount}
                  onChange={(e) =>
                    handleUpdateActiveFunction({ guestCount: Number(e.target.value) || 50 })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-stone-500 mb-1">
                  Stage / Status
                </label>
                <select
                  value={activeFn.status}
                  onChange={(e) =>
                    handleUpdateActiveFunction({
                      status: e.target.value as EventFunctionStatus,
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold"
                >
                  {FUNCTION_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end">
                {confirmDeleteFnId === activeFn.id ? (
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteEventFunction(project.id, activeFn.id);
                        setConfirmDeleteFnId(null);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteFnId(null)}
                      className="px-2 py-1.5 rounded-lg bg-white border text-xs cursor-pointer"
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteFnId(activeFn.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 bg-white text-rose-700 text-xs font-semibold hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove Function
                  </button>
                )}
              </div>
            </div>

            {/* Sub-panel Switcher (Services / Checklist / Guests) */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-1.5 p-1 rounded-xl bg-stone-100">
                <button
                  type="button"
                  onClick={() => setSubPanel('services')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    subPanel === 'services'
                      ? 'bg-white text-[#411902] shadow-2xs'
                      : 'text-stone-600'
                  }`}
                >
                  Services &amp; Vendors ({activeFnSelections.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSubPanel('tasks')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    subPanel === 'tasks'
                      ? 'bg-white text-[#411902] shadow-2xs'
                      : 'text-stone-600'
                  }`}
                >
                  Checklist Tasks ({workspace.tasks.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSubPanel('guests')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    subPanel === 'guests'
                      ? 'bg-white text-[#411902] shadow-2xs'
                      : 'text-stone-600'
                  }`}
                >
                  Guest Hospitality ({workspace.guests.length})
                </button>
              </div>

              {subPanel === 'services' && (
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#411902] hover:bg-[#5A2405] text-white text-xs font-bold cursor-pointer shadow-xs"
                >
                  <Plus className="w-4 h-4" /> Add Service from Master Catalogue
                </button>
              )}
            </div>

            {/* SUB-PANEL 1: SERVICES & VENDOR CONFLICT CHECK */}
            {subPanel === 'services' && (
              <div className="space-y-2.5">
                {activeFnSelections.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-stone-300 p-8 text-center space-y-2">
                    <Layers className="w-7 h-7 mx-auto text-stone-400" />
                    <p className="text-sm font-semibold text-stone-700">
                      No Master Catalogue services assigned to {activeFn.functionName} yet.
                    </p>
                    <button
                      type="button"
                      onClick={() => setPickerOpen(true)}
                      className="px-4 py-2 rounded-lg bg-[#411902] text-white text-xs font-bold cursor-pointer"
                    >
                      Pick Services from 21 Domains
                    </button>
                  </div>
                ) : (
                  activeFnSelections.map((sel) => {
                    const assignedVendor = vendors.find((v) => v.id === sel.assignedVendorId);
                    const conflict = assignedVendor
                      ? checkVendorAvailabilityOnDate(
                          assignedVendor,
                          activeFn.date,
                          allProjects,
                          sel.id
                        )
                      : { hasConflict: false };

                    return (
                      <div
                        key={sel.id}
                        className={`rounded-xl border p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center ${
                          conflict.hasConflict
                            ? 'border-rose-300 bg-rose-50/40'
                            : 'border-stone-200 bg-white'
                        }`}
                      >
                        <div className="lg:col-span-4 min-w-0">
                          <h4 className="font-bold text-sm text-[#411902] truncate">
                            {sel.titleSnapshot}
                          </h4>
                          <p className="text-[11px] text-stone-500">
                            {sel.unitLabelSnapshot} • GST {sel.gstRatePercent}%
                            {sel.variantLabel ? ` • ${sel.variantLabel}` : ''}
                          </p>
                          {conflict.hasConflict && (
                            <p className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              {conflict.reason}
                            </p>
                          )}
                        </div>

                        <div className="lg:col-span-3">
                          <label className="block text-[10px] font-bold uppercase text-stone-400 mb-0.5">
                            Assigned Vendor
                          </label>
                          <select
                            value={sel.assignedVendorId || ''}
                            onChange={(e) => {
                              const v = vendors.find((x) => x.id === e.target.value);
                              void handleUpdateSelection(sel, {
                                assignedVendorId: v?.id || undefined,
                                assignedVendorName: v?.businessName || undefined,
                                status: v ? 'Vendor Assigned' : sel.status,
                              });
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                          >
                            <option value="">In-House / Unassigned</option>
                            {vendors
                              .filter((v) => v.active)
                              .map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.businessName} ({v.vendorCategory})
                                </option>
                              ))}
                          </select>
                        </div>

                        <div className="lg:col-span-2 grid grid-cols-2 gap-1.5">
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-stone-400 mb-0.5">
                              Qty
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={sel.qty}
                              onChange={(e) =>
                                void handleUpdateSelection(sel, {
                                  qty: Math.max(1, Number(e.target.value) || 1),
                                })
                              }
                              className="w-full px-2 py-1.5 rounded-lg border border-stone-300 text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-stone-400 mb-0.5">
                              Rate ₹
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={sel.unitRateInr}
                              onChange={(e) =>
                                void handleUpdateSelection(sel, {
                                  unitRateInr: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-full px-2 py-1.5 rounded-lg border border-stone-300 text-xs font-mono"
                            />
                          </div>
                        </div>

                        <div className="lg:col-span-2 flex items-center justify-between gap-2">
                          <div>
                            <span className="text-[10px] uppercase text-stone-400 block">
                              Line Total
                            </span>
                            <span className="font-mono font-bold text-sm text-[#411902] tabular-nums">
                              ₹{sel.lineTotalInr.toLocaleString('en-IN')}
                            </span>
                          </div>
                          <select
                            value={sel.status}
                            onChange={(e) =>
                              void handleUpdateSelection(sel, {
                                status: e.target.value as ServiceSelectionStatus,
                              })
                            }
                            className="px-2 py-1 rounded-lg border border-stone-300 text-[11px] bg-white"
                          >
                            {SELECTION_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="lg:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => deleteFunctionServiceSelection(project.id, sel.id)}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Remove service line"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* SUB-PANEL 2: CHECKLIST */}
            {subPanel === 'tasks' && (
              <div className="space-y-3">
                <form
                  onSubmit={handleAddTask}
                  className="grid grid-cols-1 sm:grid-cols-5 gap-2 bg-stone-50 p-3 rounded-xl border border-stone-200"
                >
                  <input
                    type="text"
                    required
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="Task (e.g. Confirm mandap floral color with bride)..."
                    className="sm:col-span-2 px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                  />
                  <input
                    type="date"
                    value={taskDue}
                    onChange={(e) => setTaskDue(e.target.value)}
                    className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-mono"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={taskAssignee}
                      onChange={(e) => setTaskAssignee(e.target.value)}
                      placeholder="Assignee"
                      className="w-2/3 px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                    />
                    <select
                      value={taskPriority}
                      onChange={(e) =>
                        setTaskPriority(e.target.value as 'High' | 'Medium' | 'Low')
                      }
                      className="w-1/3 px-1.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                    >
                      <option value="High">High</option>
                      <option value="Medium">Med</option>
                      <option value="Low">Low</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-[#411902] text-white text-xs font-bold cursor-pointer"
                  >
                    + Add Task
                  </button>
                </form>

                <div className="space-y-1.5">
                  {workspace.tasks.map((tsk) => (
                    <div
                      key={tsk.id}
                      onClick={() => saveEventTask({ ...tsk, completed: !tsk.completed })}
                      className="p-3 rounded-xl border border-stone-200 bg-white flex items-center justify-between gap-3 cursor-pointer hover:bg-stone-50"
                    >
                      <div className="flex items-center gap-2.5">
                        {tsk.completed ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-stone-400 shrink-0" />
                        )}
                        <span
                          className={`text-xs font-semibold ${
                            tsk.completed ? 'line-through text-stone-400' : 'text-stone-800'
                          }`}
                        >
                          {tsk.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-stone-500">
                        <span className="px-2 py-0.5 rounded bg-stone-100 font-semibold">
                          {tsk.priority}
                        </span>
                        <span>{tsk.assigneeName}</span>
                        <span className="font-mono">{tsk.dueDate}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SUB-PANEL 3: GUEST HOSPITALITY */}
            {subPanel === 'guests' && (
              <div className="space-y-3">
                <form
                  onSubmit={handleAddGuest}
                  className="grid grid-cols-1 sm:grid-cols-6 gap-2 bg-stone-50 p-3 rounded-xl border border-stone-200"
                >
                  <input
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Guest / VIP Name *"
                    className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                  />
                  <input
                    type="tel"
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="Phone"
                    className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                  />
                  <select
                    value={guestSide}
                    onChange={(e) => setGuestSide(e.target.value as EventGuestDoc['side'])}
                    className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                  >
                    <option value="Bride">Bride Side</option>
                    <option value="Groom">Groom Side</option>
                    <option value="VIP">VIP Guest</option>
                    <option value="Corporate">Corporate</option>
                    <option value="Host Family">Host Family</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={guestPax}
                    onChange={(e) => setGuestPax(Number(e.target.value) || 1)}
                    placeholder="Pax"
                    className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={guestRoom}
                    onChange={(e) => setGuestRoom(e.target.value)}
                    placeholder="Room No. / Hotel"
                    className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={guestPickup}
                      onChange={(e) => setGuestPickup(e.target.value)}
                      placeholder="Pickup Flight/Train"
                      className="w-2/3 px-2 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                    />
                    <button
                      type="submit"
                      className="w-1/3 px-2 py-1.5 rounded-lg bg-[#411902] text-white text-xs font-bold cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </form>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {workspace.guests.map((g) => (
                    <div
                      key={g.id}
                      className="p-3 rounded-xl border border-stone-200 bg-white flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-xs text-[#411902]">{g.guestName}</span>
                          <span className="px-1.5 py-0.5 rounded bg-[#FFF8F0] text-[10px] font-semibold text-[#A5374F]">
                            {g.side} • {g.paxCount} Pax
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-500 mt-0.5">
                          {g.hotelRoomNo ? `Room: ${g.hotelRoomNo}` : 'No room allocated'}
                          {g.pickupDetails ? ` • Pickup: ${g.pickupDetails}` : ''}
                        </p>
                      </div>
                      <select
                        value={g.rsvpStatus}
                        onChange={(e) =>
                          saveEventGuest({
                            ...g,
                            rsvpStatus: e.target.value as EventGuestDoc['rsvpStatus'],
                          })
                        }
                        className="px-2 py-1 rounded border border-stone-300 text-[11px]"
                      >
                        <option value="Invited">Invited</option>
                        <option value="Confirmed">Confirmed</option>
                        <option value="Declined">Declined</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="p-8 text-center text-stone-500 text-xs">
            Click a preset function button above (e.g. Haldi, Mehendi, Wedding) to begin planning.
          </div>
        )}
      </div>

      {/* Master Catalogue Service Picker Modal */}
      {pickerOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[88vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-200 bg-[#FFF8F0] flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-[#411902]">
                  Pick Service for {activeFn?.functionName}
                </h3>
                <p className="text-[11px] text-stone-500">
                  Pull directly from Create Page Master Catalogue (21 Domains)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="p-1.5 rounded-lg bg-white border border-stone-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-stone-100 grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select
                value={pickerPageId}
                onChange={(e) => {
                  setPickerPageId(e.target.value);
                  setPickerCatId('ALL');
                  setPickerSubId('ALL');
                }}
                className="px-3 py-2 rounded-lg border border-stone-300 text-xs bg-white"
              >
                <option value="ALL">All 21 Master Domains</option>
                {masterCatalogue.pages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.pageCode} — {p.title}
                  </option>
                ))}
              </select>

              <select
                value={pickerCatId}
                onChange={(e) => {
                  setPickerCatId(e.target.value);
                  setPickerSubId('ALL');
                }}
                className="px-3 py-2 rounded-lg border border-stone-300 text-xs bg-white"
              >
                <option value="ALL">All Categories</option>
                {pickerCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={pickerSubId}
                onChange={(e) => setPickerSubId(e.target.value)}
                className="px-3 py-2 rounded-lg border border-stone-300 text-xs bg-white"
              >
                <option value="ALL">All Subcategories</option>
                {pickerSubcategories.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Search item..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-stone-300 text-xs"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
              {pickerItems.map((it) => (
                <div
                  key={it.id}
                  className="p-3 rounded-xl border border-stone-200 hover:border-[#411902] flex items-center justify-between gap-3 bg-white"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {it.mainImageUrl && (
                      <img
                        src={it.mainImageUrl}
                        alt={it.title}
                        className="w-12 h-12 rounded-lg object-cover shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <h4 className="font-bold text-xs text-[#411902] truncate">{it.title}</h4>
                      <p className="text-[11px] text-stone-500">
                        ₹{it.basePrice.toLocaleString('en-IN')} /{' '}
                        {formatMasterPricingUnit(it.pricingType, it.unitLabel)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddCatalogueService(it)}
                    className="px-3 py-1.5 rounded-lg bg-[#411902] text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    + Add
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
