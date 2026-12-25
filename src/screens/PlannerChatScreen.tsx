import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  limit,
  orderBy,
  query,
  serverTimestamp,
} from 'firebase/firestore';
import {
  deleteDoc,
  onSnapshot,
  setDoc,
  updateDoc,
} from '../utils/trackedFirestore';
import { TeamChatPanel } from '../components/TeamChatPanel';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import { useTeamChat } from '../context/TeamChatContext';
import { db, handleFirestoreError, isQuotaExceededError, OperationType } from '../firebase';

type PlannerCategory =
  | 'Production'
  | 'Catering & Events'
  | 'Inventory'
  | 'Marketing'
  | 'Maintenance'
  | 'Staff Shift';

type PlannerPriority = 'High' | 'Medium' | 'Low';
type PlannerStatus = 'Planned' | 'In Progress' | 'Completed' | 'Blocked';

interface PlannerTask {
  id: string;
  title: string;
  category: PlannerCategory;
  priority: PlannerPriority;
  status: PlannerStatus;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  timeSlot?: string;
  assignee: string;
  outletName: string;
  notes?: string;
  createdByUid: string;
  createdByName: string;
}

const CATEGORIES: PlannerCategory[] = [
  'Production',
  'Catering & Events',
  'Inventory',
  'Marketing',
  'Maintenance',
  'Staff Shift',
];

const CATEGORY_STYLES: Record<PlannerCategory, { bar: string; chip: string; icon: string }> = {
  Production: {
    bar: 'bg-[#5C2E14] text-[#FFF8F0]',
    chip: 'bg-[#F4DED5] text-[#411902]',
    icon: 'icecream',
  },
  'Catering & Events': {
    bar: 'bg-[#A5374F] text-white',
    chip: 'bg-[#FFD9DD] text-[#660224]',
    icon: 'celebration',
  },
  Inventory: {
    bar: 'bg-[#8C5200] text-white',
    chip: 'bg-[#FFE5C2] text-[#4A2900]',
    icon: 'inventory_2',
  },
  Marketing: {
    bar: 'bg-[#1D5B79] text-white',
    chip: 'bg-[#D6EFFA] text-[#0B3247]',
    icon: 'campaign',
  },
  Maintenance: {
    bar: 'bg-[#32302B] text-[#F6F0E8]',
    chip: 'bg-[#E7E2DA] text-[#1D1B17]',
    icon: 'build',
  },
  'Staff Shift': {
    bar: 'bg-[#1E6B43] text-white',
    chip: 'bg-[#D3F4E0] text-[#0A3D23]',
    icon: 'badge',
  },
};

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return toIsoDate(dt);
}

function daysBetween(startIso: string, endIso: string): number {
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = endIso.split('-').map(Number);
  const s = new Date(sy, sm - 1, sd).getTime();
  const e = new Date(ey, em - 1, ed).getTime();
  return Math.round((e - s) / 86_400_000);
}

function formatShortDay(iso: string): { weekday: string; dayNum: string; month: string } {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return {
    weekday: dt.toLocaleDateString('en-IN', { weekday: 'short' }),
    dayNum: String(d),
    month: dt.toLocaleDateString('en-IN', { month: 'short' }),
  };
}

export function PlannerChatScreen() {
  const { authReady, firebaseUser, userProfile, isStoreOwner } = useAuth();
  const { staff, outlets, showToast } = useOms();
  const { messages } = useTeamChat();

  const todayIso = useMemo(() => toIsoDate(new Date()), []);
  const [viewMode, setViewMode] = useState<'timeline' | 'calendar' | 'list'>('timeline');
  const [windowStartIso, setWindowStartIso] = useState<string>(() => addDays(toIsoDate(new Date()), -1));
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const [tasks, setTasks] = useState<PlannerTask[]>([]);
  const [tasksLoading, setTasksLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<'All' | PlannerCategory>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | PlannerStatus>('All');

  // Task Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<PlannerCategory>('Production');
  const [formPriority, setFormPriority] = useState<PlannerPriority>('Medium');
  const [formStatus, setFormStatus] = useState<PlannerStatus>('Planned');
  const [formStartDate, setFormStartDate] = useState(todayIso);
  const [formEndDate, setFormEndDate] = useState(todayIso);
  const [formTimeSlot, setFormTimeSlot] = useState('10:00 AM - 01:00 PM');
  const [formAssignee, setFormAssignee] = useState(staff[0]?.name ?? 'Prabhat Kumar Jaiswal');
  const [formOutlet, setFormOutlet] = useState(outlets[0]?.name ?? 'Hindalco Mall Flagship');
  const [formNotes, setFormNotes] = useState('');
  const [savingTask, setSavingTask] = useState(false);

  const firebaseUid = firebaseUser?.uid ?? '';

  // 1. Live Firestore Subscription for Planner Tasks
  useEffect(() => {
    if (!authReady || !firebaseUid) return;
    const q = query(collection(db, 'plannerTasks'), orderBy('startDate', 'asc'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: PlannerTask[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title ?? ''),
            category: (data.category as PlannerCategory) ?? 'Production',
            priority: (data.priority as PlannerPriority) ?? 'Medium',
            status: (data.status as PlannerStatus) ?? 'Planned',
            startDate: String(data.startDate ?? todayIso),
            endDate: String(data.endDate ?? todayIso),
            timeSlot: data.timeSlot ? String(data.timeSlot) : undefined,
            assignee: String(data.assignee ?? ''),
            outletName: String(data.outletName ?? ''),
            notes: data.notes ? String(data.notes) : undefined,
            createdByUid: String(data.createdByUid ?? ''),
            createdByName: String(data.createdByName ?? ''),
          };
        });
        setTasks(list);
        setTasksLoading(false);
      },
      (err) => {
        setTasksLoading(false);
        if (isQuotaExceededError(err)) return;
        handleFirestoreError(err, OperationType.LIST, 'plannerTasks');
      }
    );
    return unsub;
  }, [authReady, firebaseUid, todayIso]);

  const timelineDays = useMemo(
    () => Array.from({ length: 14 }, (_, i) => addDays(windowStartIso, i)),
    [windowStartIso]
  );

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;
      if (statusFilter !== 'All' && t.status !== statusFilter) return false;
      return true;
    });
  }, [tasks, categoryFilter, statusFilter]);

  const dueTodayCount = useMemo(
    () =>
      tasks.filter(
        (t) => t.startDate <= todayIso && t.endDate >= todayIso && t.status !== 'Completed'
      ).length,
    [tasks, todayIso]
  );

  const highPriorityOpenCount = useMemo(
    () => tasks.filter((t) => t.priority === 'High' && t.status !== 'Completed').length,
    [tasks]
  );

  const directiveCount = useMemo(
    () => messages.filter((m) => m.isDirective).length,
    [messages]
  );

  const openNewPlanModal = (dateIso?: string) => {
    setEditingTaskId(null);
    setFormTitle('');
    setFormCategory('Production');
    setFormPriority('Medium');
    setFormStatus('Planned');
    setFormStartDate(dateIso || todayIso);
    setFormEndDate(dateIso || todayIso);
    setFormTimeSlot('10:00 AM - 01:00 PM');
    setFormAssignee(staff[0]?.name ?? userProfile?.displayName ?? 'Store Owner');
    setFormOutlet(outlets[0]?.name ?? 'Hindalco Mall Flagship');
    setFormNotes('');
    setModalOpen(true);
  };

  const openEditPlanModal = (task: PlannerTask) => {
    setEditingTaskId(task.id);
    setFormTitle(task.title);
    setFormCategory(task.category);
    setFormPriority(task.priority);
    setFormStatus(task.status);
    setFormStartDate(task.startDate);
    setFormEndDate(task.endDate);
    setFormTimeSlot(task.timeSlot ?? '');
    setFormAssignee(task.assignee);
    setFormOutlet(task.outletName);
    setFormNotes(task.notes ?? '');
    setModalOpen(true);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !formTitle.trim()) return;
    const safeEnd = formEndDate < formStartDate ? formStartDate : formEndDate;
    setSavingTask(true);

    try {
      if (editingTaskId) {
        const path = `plannerTasks/${editingTaskId}`;
        try {
          await updateDoc(doc(db, 'plannerTasks', editingTaskId), {
            title: formTitle.trim().slice(0, 160),
            category: formCategory,
            priority: formPriority,
            status: formStatus,
            startDate: formStartDate,
            endDate: safeEnd,
            timeSlot: formTimeSlot.trim().slice(0, 40),
            assignee: formAssignee.trim().slice(0, 120),
            outletName: formOutlet.trim().slice(0, 120),
            notes: formNotes.trim().slice(0, 1000),
            updatedAt: serverTimestamp(),
          });
          showToast('Planner schedule updated in real time');
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      } else {
        const newId = `plan_${Date.now()}_${firebaseUser.uid.slice(0, 6)}`;
        const path = `plannerTasks/${newId}`;
        try {
          await setDoc(doc(db, 'plannerTasks', newId), {
            title: formTitle.trim().slice(0, 160),
            category: formCategory,
            priority: formPriority,
            status: formStatus,
            startDate: formStartDate,
            endDate: safeEnd,
            timeSlot: formTimeSlot.trim().slice(0, 40),
            assignee: formAssignee.trim().slice(0, 120),
            outletName: formOutlet.trim().slice(0, 120),
            notes: formNotes.trim().slice(0, 1000),
            createdByUid: firebaseUser.uid,
            createdByName: (userProfile?.displayName ?? 'Admin User').slice(0, 120),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          showToast('New date plan published to team');
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      }
      setModalOpen(false);
    } finally {
      setSavingTask(false);
    }
  };

  const handleCycleStatus = async (task: PlannerTask) => {
    const flow: Record<PlannerStatus, PlannerStatus> = {
      Planned: 'In Progress',
      'In Progress': 'Completed',
      Completed: 'Planned',
      Blocked: 'In Progress',
    };
    const nextStatus = flow[task.status];
    const path = `plannerTasks/${task.id}`;
    try {
      await updateDoc(doc(db, 'plannerTasks', task.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      showToast(`"${task.title}" marked ${nextStatus}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleDeleteTask = async (task: PlannerTask) => {
    const path = `plannerTasks/${task.id}`;
    try {
      await deleteDoc(doc(db, 'plannerTasks', task.id));
      showToast('Plan removed from schedule');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  // Monthly calendar cells
  const calendarCells = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: { iso: string | null; dayNum?: number }[] = [];
    for (let i = 0; i < firstWeekday; i++) cells.push({ iso: null });
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ iso: toIsoDate(new Date(year, month, d)), dayNum: d });
    }
    return cells;
  }, [calendarMonth]);

  return (
    <div className="flex flex-col gap-gutter-xl">
      {/* KPI Tiles with Icons */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-lg">
        <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex items-center gap-gutter-md">
          <div className="w-11 h-11 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              calendar_month
            </span>
          </div>
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">Total Scheduled Plans</p>
            <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
              {tasks.length}
            </p>
          </div>
        </div>

        <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex items-center gap-gutter-md">
          <div className="w-11 h-11 rounded-md bg-light-secondary text-light-on-secondary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              today
            </span>
          </div>
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">Active Today</p>
            <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
              {dueTodayCount}
            </p>
          </div>
        </div>

        <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex items-center gap-gutter-md">
          <div className="w-11 h-11 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              priority_high
            </span>
          </div>
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">High-Priority Open</p>
            <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
              {highPriorityOpenCount}
            </p>
          </div>
        </div>

        <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex items-center gap-gutter-md">
          <div className="w-11 h-11 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              forum
            </span>
          </div>
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">
              Chat Log &amp; Directives
            </p>
            <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
              {messages.length}{' '}
              <span className="font-label text-label-sm text-light-secondary">
                ({directiveCount} orders)
              </span>
            </p>
          </div>
        </div>
      </section>

      {/* Main Split Workspace: Date-Based Planner Chart (Left) + Real-Time Team Chat (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-xl items-start">
        {/* LEFT: DATE-BASED OPERATIONS PLANNER CHART */}
        <section className="xl:col-span-7 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 overflow-hidden flex flex-col">
          <div className="p-gutter-lg border-b border-light-outline-variant/60 bg-light-surface-container-low flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  view_timeline
                </span>
              </div>
              <div>
                <h2 className="font-title text-title-lg text-light-on-surface">
                  Date-Based Operations Planner Chart
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Real-time schedule synced across Owner, Outlet Managers, Kitchen &amp; POS
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openNewPlanModal(todayIso)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                add_task
              </span>
              <span>Schedule Plan</span>
            </button>
          </div>

          {/* Toolbar: View Switcher, Date Window Navigation & Filters */}
          <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant/50 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-md border border-light-outline-variant/70 bg-light-surface-container-low p-0.5">
              {(
                [
                  { id: 'timeline', label: 'Timeline Chart', icon: 'view_timeline' },
                  { id: 'calendar', label: 'Calendar', icon: 'calendar_view_month' },
                  { id: 'list', label: 'Schedule List', icon: 'checklist' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setViewMode(mode.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded font-label text-label-sm transition-colors cursor-pointer ${
                    viewMode === mode.id
                      ? 'bg-light-surface-container-lowest text-light-primary shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    {mode.icon}
                  </span>
                  <span>{mode.label}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter plans by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'All' | PlannerCategory)}
                className="px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright font-label text-label-sm"
              >
                <option value="All">All Categories</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter plans by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'All' | PlannerStatus)}
                className="px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright font-label text-label-sm"
              >
                <option value="All">All Statuses</option>
                <option value="Planned">Planned</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="Blocked">Blocked</option>
              </select>
            </div>
          </div>

          {/* VIEW 1: 14-DAY GANTT TIMELINE CHART */}
          {viewMode === 'timeline' && (
            <div className="flex flex-col">
              <div className="px-gutter-lg py-2.5 bg-light-surface-bright border-b border-light-outline-variant/40 flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-light-on-surface-variant">
                  {timelineDays[0]} → {timelineDays[timelineDays.length - 1]} (14-Day Window)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setWindowStartIso((prev) => addDays(prev, -7))}
                    className="px-2.5 py-1 rounded border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container-low cursor-pointer"
                  >
                    ← Prev Week
                  </button>
                  <button
                    type="button"
                    onClick={() => setWindowStartIso(addDays(todayIso, -1))}
                    className="px-2.5 py-1 rounded bg-light-surface-container-low border border-light-outline-variant font-label text-label-sm text-light-primary hover:bg-light-surface-container cursor-pointer"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => setWindowStartIso((prev) => addDays(prev, 7))}
                    className="px-2.5 py-1 rounded border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container-low cursor-pointer"
                  >
                    Next Week →
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <div className="min-w-[780px]">
                  {/* Date Header Columns */}
                  <div className="grid grid-cols-[200px_repeat(14,minmax(40px,1fr))] border-b border-light-outline-variant/50 bg-light-surface-container-low/60">
                    <div className="px-3 py-2 font-label text-label-sm text-light-on-surface-variant border-r border-light-outline-variant/40">
                      Plan / Owner
                    </div>
                    {timelineDays.map((iso) => {
                      const info = formatShortDay(iso);
                      const isToday = iso === todayIso;
                      return (
                        <button
                          key={iso}
                          type="button"
                          onClick={() => openNewPlanModal(iso)}
                          title={`Click to add plan on ${iso}`}
                          className={`py-1.5 text-center border-r border-light-outline-variant/30 transition-colors hover:bg-light-surface-container cursor-pointer ${
                            isToday ? 'bg-light-secondary text-light-on-secondary' : ''
                          }`}
                        >
                          <div className="text-[10px] font-label opacity-80">{info.weekday}</div>
                          <div className="text-xs font-mono font-bold tabular-nums">{info.dayNum}</div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Gantt Bars */}
                  {tasksLoading ? (
                    <div className="p-8 text-center font-body text-body-sm text-light-on-surface-variant">
                      Loading live planner chart...
                    </div>
                  ) : filteredTasks.length === 0 ? (
                    <div className="p-8 text-center flex flex-col items-center gap-2">
                      <span className="material-symbols-outlined text-3xl text-light-outline">
                        event_note
                      </span>
                      <p className="font-body text-body-md text-light-on-surface-variant">
                        No plans match this filter yet.
                      </p>
                      <button
                        type="button"
                        onClick={() => openNewPlanModal(todayIso)}
                        className="px-4 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer"
                      >
                        + Add First Date Plan
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-light-outline-variant/40">
                      {filteredTasks.map((task) => {
                        const style = CATEGORY_STYLES[task.category];
                        const startOffset = daysBetween(timelineDays[0], task.startDate);
                        const endOffset = daysBetween(timelineDays[0], task.endDate);
                        const visibleStart = Math.max(0, startOffset);
                        const visibleEnd = Math.min(13, endOffset);
                        const inWindow = endOffset >= 0 && startOffset <= 13;

                        return (
                          <div
                            key={task.id}
                            className="grid grid-cols-[200px_repeat(14,minmax(40px,1fr))] items-center hover:bg-light-surface-bright"
                          >
                            {/* Task Info Cell */}
                            <div className="px-3 py-2.5 border-r border-light-outline-variant/40 min-w-0">
                              <button
                                type="button"
                                onClick={() => openEditPlanModal(task)}
                                className="text-left w-full group cursor-pointer"
                              >
                                <p className="font-label text-label-sm text-light-on-surface truncate group-hover:text-light-primary">
                                  {task.title}
                                </p>
                                <p className="font-body text-[11px] text-light-on-surface-variant truncate">
                                  {task.assignee} · {task.status}
                                </p>
                              </button>
                            </div>

                            {/* 14-Day Grid Track */}
                            <div className="col-span-14 relative h-12 grid grid-cols-14">
                              {timelineDays.map((iso) => (
                                <div
                                  key={iso}
                                  className={`border-r border-light-outline-variant/25 h-full ${
                                    iso === todayIso ? 'bg-light-secondary-container/25' : ''
                                  }`}
                                />
                              ))}

                              {inWindow && (
                                <button
                                  type="button"
                                  onClick={() => openEditPlanModal(task)}
                                  style={{
                                    left: `${(visibleStart / 14) * 100}%`,
                                    width: `${((visibleEnd - visibleStart + 1) / 14) * 100}%`,
                                  }}
                                  className={`absolute top-2 bottom-2 px-2 rounded-md flex items-center justify-between gap-1 text-[11px] font-label shadow-sm overflow-hidden transition-opacity hover:opacity-95 cursor-pointer ${
                                    task.status === 'Completed'
                                      ? 'bg-success text-on-success opacity-80'
                                      : style.bar
                                  }`}
                                >
                                  <span className="truncate">{task.title}</span>
                                  {task.status === 'Completed' && (
                                    <span className="material-symbols-outlined text-xs shrink-0">
                                      check_circle
                                    </span>
                                  )}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* VIEW 2: MONTHLY CALENDAR GRID */}
          {viewMode === 'calendar' && (
            <div className="p-gutter-lg flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="font-title text-title-md text-light-on-surface">
                  {calendarMonth.toLocaleDateString('en-IN', {
                    month: 'long',
                    year: 'numeric',
                  })}
                </h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setCalendarMonth(
                        (d) => new Date(d.getFullYear(), d.getMonth() - 1, 1)
                      )
                    }
                    className="px-2.5 py-1 rounded border border-light-outline-variant font-label text-label-sm cursor-pointer"
                  >
                    ← Prev
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCalendarMonth(
                        (d) => new Date(d.getFullYear(), d.getMonth() + 1, 1)
                      )
                    }
                    className="px-2.5 py-1 rounded border border-light-outline-variant font-label text-label-sm cursor-pointer"
                  >
                    Next →
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center font-label text-label-sm text-light-on-surface-variant">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((wd) => (
                  <div key={wd} className="py-1">
                    {wd}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {calendarCells.map((cell, idx) => {
                  if (!cell.iso) {
                    return (
                      <div
                        key={`blank-${idx}`}
                        className="min-h-[82px] rounded-md bg-light-surface-container-low/40"
                      />
                    );
                  }
                  const dayPlans = filteredTasks.filter(
                    (t) => t.startDate <= cell.iso! && t.endDate >= cell.iso!
                  );
                  const isToday = cell.iso === todayIso;
                  return (
                    <div
                      key={cell.iso}
                      className={`min-h-[82px] p-1.5 rounded-md border flex flex-col gap-1 ${
                        isToday
                          ? 'border-light-secondary bg-light-secondary-container/20'
                          : 'border-light-outline-variant/50 bg-light-surface-bright'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`font-mono text-xs font-semibold tabular-nums ${
                            isToday ? 'text-light-secondary' : 'text-light-on-surface'
                          }`}
                        >
                          {cell.dayNum}
                        </span>
                        <button
                          type="button"
                          onClick={() => openNewPlanModal(cell.iso!)}
                          title={`Add plan on ${cell.iso}`}
                          className="text-light-outline hover:text-light-primary cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-sm">add</span>
                        </button>
                      </div>
                      <div className="flex flex-col gap-1 overflow-hidden">
                        {dayPlans.slice(0, 2).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => openEditPlanModal(p)}
                            className={`text-left px-1.5 py-0.5 rounded text-[10px] font-label truncate cursor-pointer ${
                              p.status === 'Completed'
                                ? 'bg-success-container text-on-success-container line-through'
                                : CATEGORY_STYLES[p.category].chip
                            }`}
                          >
                            {p.title}
                          </button>
                        ))}
                        {dayPlans.length > 2 && (
                          <span className="text-[10px] font-mono text-light-on-surface-variant">
                            +{dayPlans.length - 2} more
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* VIEW 3: DETAILED SCHEDULE LIST */}
          {viewMode === 'list' && (
            <div className="divide-y divide-light-outline-variant/40">
              {filteredTasks.map((task) => {
                const style = CATEGORY_STYLES[task.category];
                return (
                  <div
                    key={task.id}
                    className="p-gutter-md flex flex-wrap items-center justify-between gap-3 hover:bg-light-surface-bright"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 ${style.chip}`}
                      >
                        <span className="material-symbols-outlined text-lg" aria-hidden="true">
                          {style.icon}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="font-title text-title-md text-light-on-surface truncate">
                          {task.title}
                        </p>
                        <p className="font-mono text-xs text-light-on-surface-variant">
                          {task.startDate}
                          {task.endDate !== task.startDate ? ` → ${task.endDate}` : ''}
                          {task.timeSlot ? ` · ${task.timeSlot}` : ''}
                        </p>
                        <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                          Assignee: <strong>{task.assignee}</strong> · {task.outletName} · Priority:{' '}
                          <strong>{task.priority}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCycleStatus(task)}
                        className={`px-3 py-1 rounded-full font-label text-label-sm cursor-pointer ${
                          task.status === 'Completed'
                            ? 'bg-success-container text-on-success-container'
                            : task.status === 'In Progress'
                              ? 'bg-info-container text-on-info-container'
                              : task.status === 'Blocked'
                                ? 'bg-light-error-container text-light-on-error-container'
                                : 'bg-light-surface-container text-light-on-surface'
                        }`}
                      >
                        {task.status}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditPlanModal(task)}
                        className="p-1.5 rounded border border-light-outline-variant hover:bg-light-surface-container-low cursor-pointer"
                        aria-label={`Edit ${task.title}`}
                      >
                        <span className="material-symbols-outlined text-base">edit</span>
                      </button>
                      {(isStoreOwner || task.createdByUid === firebaseUser?.uid) && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteTask(task)}
                          className="p-1.5 rounded border border-light-error/40 text-light-error hover:bg-light-error-container/30 cursor-pointer"
                          aria-label={`Delete ${task.title}`}
                        >
                          <span className="material-symbols-outlined text-base">delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT: REAL-TIME ADMIN & STAFF TEAM CHAT + VOICE MAIL */}
        <div className="xl:col-span-5">
          <TeamChatPanel heightClass="h-[700px]" />
        </div>
      </div>

      {/* Add / Edit Date Plan Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant/60 rounded-xl max-w-lg w-full p-gutter-xl shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-light-outline-variant/50">
              <h3 className="font-headline text-headline-md text-light-primary">
                {editingTaskId ? 'Edit Scheduled Plan' : 'Schedule New Date Plan'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded hover:bg-light-surface-container-low cursor-pointer"
                aria-label="Close modal"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveTask} className="mt-4 flex flex-col gap-3">
              <div>
                <label className="block font-label text-label-sm mb-1">Plan Title</label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Weekend Belgian Waffle & Gelato Batch Prep"
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-sm mb-1">Start Date</label>
                  <input
                    type="date"
                    required
                    value={formStartDate}
                    onChange={(e) => {
                      setFormStartDate(e.target.value);
                      if (formEndDate < e.target.value) setFormEndDate(e.target.value);
                    }}
                    className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-sm mb-1">End Date</label>
                  <input
                    type="date"
                    required
                    min={formStartDate}
                    value={formEndDate}
                    onChange={(e) => setFormEndDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-label text-label-sm mb-1">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as PlannerCategory)}
                    className="w-full px-2.5 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-label text-label-sm"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-label text-label-sm mb-1">Priority</label>
                  <select
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value as PlannerPriority)}
                    className="w-full px-2.5 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-label text-label-sm"
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="block font-label text-label-sm mb-1">Status</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as PlannerStatus)}
                    className="w-full px-2.5 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-label text-label-sm"
                  >
                    <option value="Planned">Planned</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                    <option value="Blocked">Blocked</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-sm mb-1">Assigned Staff</label>
                  <select
                    value={formAssignee}
                    onChange={(e) => setFormAssignee(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                  >
                    <option value="Store Owner">Store Owner</option>
                    {staff.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-label text-label-sm mb-1">Time Slot</label>
                  <input
                    type="text"
                    value={formTimeSlot}
                    onChange={(e) => setFormTimeSlot(e.target.value)}
                    placeholder="e.g. 09:00 AM - 12:00 PM"
                    className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block font-label text-label-sm mb-1">Outlet / Venue</label>
                <select
                  value={formOutlet}
                  onChange={(e) => setFormOutlet(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                >
                  <option value="All Outlets">All Outlets</option>
                  {outlets.map((o) => (
                    <option key={o.id} value={o.name}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-label text-label-sm mb-1">Instructions / Notes</label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Optional batch details, vendor contact, or setup notes..."
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-full border border-light-outline-variant font-label text-label-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTask}
                  className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container disabled:opacity-60 cursor-pointer"
                >
                  {savingTask ? 'Saving...' : editingTaskId ? 'Update Plan' : 'Save Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
