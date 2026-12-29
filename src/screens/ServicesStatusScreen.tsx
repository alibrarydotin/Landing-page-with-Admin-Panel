import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Loader2,
  PauseCircle,
  Play,
  Plus,
  Radio,
  RefreshCw,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Trash2,
  UserCheck,
  UserX,
  Video,
} from 'lucide-react';
import { ImageUrlInputBar } from '../components/common/ImageUrlInputBar';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import type { AdminSecurityStatus, DelegatedAdminFaceStaff } from '../types/attendance';
import {
  StorefrontServiceCategory,
  StorefrontServiceConfig,
  StorefrontServiceStatus,
} from '../types/oms';
import { attendanceFetch } from '../utils/attendanceApi';
import {
  extractFaceProfilesFromStaff,
  subscribeAttendanceStaffRealtime,
  updateStaffAdminFaceAuthInCloud,
} from '../utils/attendancePersistence';
import { processMaterialPhotoFile } from '../utils/mediaTools';
import {
  formatServiceResumeDisplay,
  parseYouTubeMedia,
  resolveStorefrontServices,
  SUSPEND_REASON_PRESETS,
} from '../utils/serviceControls';

type FilterTab = 'all' | StorefrontServiceStatus;

const CATEGORY_OPTIONS: StorefrontServiceCategory[] = [
  'Core Storefront',
  'Celebration & Events',
  'Upcoming Live Studio',
];

function emptyDraftService(): StorefrontServiceConfig {
  return {
    id: `svc-custom-${Date.now()}`,
    name: '',
    tagline: '',
    category: 'Upcoming Live Studio',
    routeKey: 'custom',
    status: 'coming-soon',
    suspendReason: '',
    resumeAtIso: '',
    resumeLabel: 'Launching Soon · Stay Tuned',
    youtubeUrl: '',
    posterImageUrl: '',
    preBookEnabled: true,
    batchPriceInr: 299,
    preBookUnitLabel: '1 Fresh Batch Pack',
    highlightNote: '100% Pure Veg · Fresh Small-Batch Craft',
    isBuiltIn: false,
    updatedAtIso: new Date().toISOString(),
  };
}

export function ServicesStatusScreen() {
  const { isStoreOwner } = useAuth();
  const { settings, updateSettings, setActiveModule, showToast } = useOms();
  const services = useMemo(() => resolveStorefrontServices(settings), [settings]);

  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [expandedId, setExpandedId] = useState<string | null>('svc-live-american-candies');
  const [draftModalService, setDraftModalService] = useState<StorefrontServiceConfig | null>(null);
  const [localEdits, setLocalEdits] = useState<Record<string, StorefrontServiceConfig>>({});

  // Owner-only Attendance Face Security & Delegated Admin Face Login
  const [secOverviewLoading, setSecOverviewLoading] = useState(false);
  const [secStatus, setSecStatus] = useState<AdminSecurityStatus | null>(null);
  const [delegatedStaff, setDelegatedStaff] = useState<DelegatedAdminFaceStaff[]>([]);
  const [delegatedLoaded, setDelegatedLoaded] = useState(false);
  const [bypassReason, setBypassReason] = useState('');
  const [confirmBypassToggle, setConfirmBypassToggle] = useState(false);
  const [secBusyId, setSecBusyId] = useState<string | null>(null);

  // Live Firestore /staff listener (single source of truth shared between AI Studio & Vercel)
  useEffect(() => {
    if (!isStoreOwner) return;
    const unsub = subscribeAttendanceStaffRealtime(
      (cloudEmployees) => {
        const mapped: DelegatedAdminFaceStaff[] = cloudEmployees
          .filter((e) => e.active)
          .map((e) => ({
            id: e.id,
            employeeCode: e.employeeCode,
            name: e.name,
            department: e.department,
            designation: e.designation,
            outletName: e.outletName,
            faceEnrolled: Boolean(e.isFaceEnrolled || e.faceEnrolled),
            enrolledSampleCount: e.enrolledCount ?? e.enrolledSampleCount ?? 0,
            active: e.active,
            authorizedForAdminFace: Boolean(e.adminFaceAuthorized || e.authorizedForAdminFace),
          }))
          .sort((a, b) => Number(b.faceEnrolled) - Number(a.faceEnrolled) || a.name.localeCompare(b.name));
        setDelegatedStaff(mapped);
        setDelegatedLoaded(true);

        // Keep server RAM synced silently for /admin-security/unlock
        const profiles = extractFaceProfilesFromStaff(cloudEmployees);
        const authorizedIds = cloudEmployees
          .filter((e) => e.active && (e.adminFaceAuthorized || e.authorizedForAdminFace))
          .map((e) => e.id);
        void attendanceFetch('/hydrate', {
          method: 'POST',
          body: {
            employees: cloudEmployees,
            faceProfiles: Object.values(profiles),
            authorizedAdminFaceEmployeeIds: authorizedIds,
            replaceEmployees: true,
          },
        }).catch(() => {
          // Non-fatal; Firestore remains canonical
        });
      },
      (errInfo) => {
        console.warn('[ServicesStatus] Firestore /staff listener error:', errInfo);
        setDelegatedLoaded(true);
      }
    );
    return () => unsub();
  }, [isStoreOwner]);

  const loadOwnerSecurityOverview = useCallback(async () => {
    if (!isStoreOwner) return;
    setSecOverviewLoading(true);
    try {
      const res = await attendanceFetch<{
        ok: boolean;
        status?: AdminSecurityStatus;
      }>('/owner-security/overview');
      if (res.ok && res.data.ok && res.data.status) {
        setSecStatus(res.data.status);
      }
    } catch {
      // Fail quietly if attendance backend isn't reachable
    } finally {
      setSecOverviewLoading(false);
    }
  }, [isStoreOwner]);

  useEffect(() => {
    void loadOwnerSecurityOverview();
  }, [loadOwnerSecurityOverview]);

  const handleToggleEmergencyBypass = async (nextBypass: boolean) => {
    setSecBusyId('TOGGLE_LOCK');
    try {
      const res = await attendanceFetch<{
        ok: boolean;
        status?: AdminSecurityStatus;
        error?: string;
      }>('/owner-security/toggle-lock', {
        method: 'POST',
        body: { bypass: nextBypass, reason: bypassReason.trim() || undefined },
      });
      if (!res.ok || !res.data.ok) {
        showToast(res.data.error || 'Could not update Face Security status.');
        return;
      }
      if (res.data.status) setSecStatus(res.data.status);
      setBypassReason('');
      setConfirmBypassToggle(false);
      showToast(
        nextBypass
          ? 'Emergency Override ON: Sub-Admin Face Lock is temporarily INACTIVE.'
          : 'Sub-Admin Face Lock RE-ACTIVATED successfully.'
      );
    } finally {
      setSecBusyId(null);
    }
  };

  const handleToggleDelegatedAdmin = async (member: DelegatedAdminFaceStaff) => {
    const nextEnabled = !member.authorizedForAdminFace;
    if (nextEnabled && !member.faceEnrolled) {
      showToast(`${member.name} needs an enrolled face first before granting Admin Face access.`);
      return;
    }
    setSecBusyId(member.id);
    try {
      // Write directly to Firestore /staff (single source of truth synced to AI Studio & Vercel)
      const cloudRes = await updateStaffAdminFaceAuthInCloud(member.id, nextEnabled);
      if (!cloudRes.ok) {
        showToast(
          `Could not save to Firestore (${cloudRes.errorCode || 'error'}: ${cloudRes.errorMessage || 'rejected'}).`
        );
        return;
      }

      // Mirror toggle to backend server memory best-effort for audit & unlock check
      const res = await attendanceFetch<{
        ok: boolean;
        status?: AdminSecurityStatus;
      }>('/owner-security/delegated-admins', {
        method: 'POST',
        body: { employeeId: member.id, enabled: nextEnabled },
      }).catch(() => null);
      if (res?.ok && res.data.status) {
        setSecStatus(res.data.status);
      }

      setDelegatedStaff((prev) =>
        prev.map((s) =>
          s.id === member.id ? { ...s, authorizedForAdminFace: nextEnabled } : s
        )
      );
      showToast(
        nextEnabled
          ? `${member.name} can now unlock Attendance using their enrolled Face.`
          : `Revoked Admin Face unlock access for ${member.name}.`
      );
    } finally {
      setSecBusyId(null);
    }
  };

  const activeCount = useMemo(
    () => services.filter((s) => s.status === 'active').length,
    [services]
  );
  const pausedCount = useMemo(
    () => services.filter((s) => s.status === 'inactive').length,
    [services]
  );
  const comingSoonCount = useMemo(
    () => services.filter((s) => s.status === 'coming-soon').length,
    [services]
  );

  const visibleServices = useMemo(() => {
    if (filterTab === 'all') return services;
    return services.filter((s) => s.status === filterTab);
  }, [services, filterTab]);

  const persistServices = (nextServices: StorefrontServiceConfig[], toastMsg?: string) => {
    updateSettings({
      ...settings,
      storefrontServices: nextServices,
    });
    if (toastMsg) {
      showToast(toastMsg);
    }
  };

  const getEditableService = (svc: StorefrontServiceConfig): StorefrontServiceConfig => {
    return localEdits[svc.id] ?? svc;
  };

  const updateLocalField = (
    svc: StorefrontServiceConfig,
    patch: Partial<StorefrontServiceConfig>
  ) => {
    setLocalEdits((prev) => ({
      ...prev,
      [svc.id]: {
        ...(prev[svc.id] ?? svc),
        ...patch,
      },
    }));
  };

  const handleQuickStatusChange = (
    svc: StorefrontServiceConfig,
    nextStatus: StorefrontServiceStatus
  ) => {
    const current = getEditableService(svc);
    const updated: StorefrontServiceConfig = {
      ...current,
      status: nextStatus,
      suspendReason:
        nextStatus === 'inactive' && !current.suspendReason?.trim()
          ? SUSPEND_REASON_PRESETS[0]
          : current.suspendReason,
      updatedAtIso: new Date().toISOString(),
    };
    const nextList = services.map((item) => (item.id === svc.id ? updated : item));
    setLocalEdits((prev) => {
      const copy = { ...prev };
      delete copy[svc.id];
      return copy;
    });
    if (nextStatus !== 'active') {
      setExpandedId(svc.id);
    }
    const label =
      nextStatus === 'active'
        ? 'Active & Live'
        : nextStatus === 'inactive'
          ? 'Paused with Customer Notice'
          : 'Featured as Coming Soon';
    persistServices(nextList, `${svc.name} marked ${label}`);
  };

  const handleSaveDetails = (svc: StorefrontServiceConfig) => {
    const current = getEditableService(svc);
    if (current.status === 'inactive' && !current.suspendReason?.trim()) {
      showToast('Please enter a brief 1-line reason so guests understand the temporary pause.');
      return;
    }
    const updated: StorefrontServiceConfig = {
      ...current,
      name: current.name.trim() || svc.name,
      tagline: current.tagline.trim(),
      suspendReason: current.suspendReason?.trim(),
      resumeLabel: current.resumeLabel?.trim(),
      youtubeUrl: current.youtubeUrl?.trim(),
      preBookUnitLabel: current.preBookUnitLabel?.trim(),
      highlightNote: current.highlightNote?.trim(),
      updatedAtIso: new Date().toISOString(),
    };
    const nextList = services.map((item) => (item.id === svc.id ? updated : item));
    setLocalEdits((prev) => {
      const copy = { ...prev };
      delete copy[svc.id];
      return copy;
    });
    persistServices(nextList, `Saved live storefront settings for ${updated.name}`);
  };

  const handleDeleteCustomService = (svc: StorefrontServiceConfig) => {
    if (svc.isBuiltIn) return;
    const nextList = services.filter((item) => item.id !== svc.id);
    persistServices(nextList, `Removed custom showcase "${svc.name}"`);
  };

  const handlePosterUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'card' | 'modal',
    svc?: StorefrontServiceConfig
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await processMaterialPhotoFile(file);
      if (target === 'modal' && draftModalService) {
        setDraftModalService({ ...draftModalService, posterImageUrl: dataUrl });
      } else if (target === 'card' && svc) {
        updateLocalField(svc, { posterImageUrl: dataUrl });
      }
      showToast('Poster image uploaded');
    } catch {
      showToast('Could not read image file');
    } finally {
      e.target.value = '';
    }
  };

  const handleCreateCustomService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftModalService) return;
    if (!draftModalService.name.trim() || !draftModalService.tagline.trim()) {
      showToast('Please enter service title and a short customer description.');
      return;
    }
    const created: StorefrontServiceConfig = {
      ...draftModalService,
      id: `svc-custom-${Date.now()}`,
      name: draftModalService.name.trim(),
      tagline: draftModalService.tagline.trim(),
      routeKey: 'custom',
      isBuiltIn: false,
      updatedAtIso: new Date().toISOString(),
    };
    persistServices([created, ...services], `Published "${created.name}" to Service Controls`);
    setDraftModalService(null);
    setExpandedId(created.id);
  };

  return (
    <div className="flex flex-col gap-6 pb-10">
      {/* Header Action Bar */}
      <section className="rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
        <div className="max-w-2xl">
          <p className="text-label-sm uppercase tracking-[0.14em] text-light-secondary font-semibold">
            Storefront Availability &amp; Upcoming Studios
          </p>
          <h2 className="font-display text-2xl font-bold text-light-on-surface mt-1">
            Services Live Status, Breakdown Notices &amp; Coming Soon Showcase
          </h2>
          <p className="text-body-sm text-light-on-surface-variant mt-1 leading-relaxed">
            Pause any storefront service instantly with a clear 1-line customer reason and exact restart timing, or spotlight upcoming launches like Live American Candies with YouTube Live streaming and early pre-booking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveModule('storefront-preview')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container text-label-md text-light-primary font-semibold transition-colors cursor-pointer"
          >
            <ExternalLink className="w-4 h-4" />
            <span>View Live Storefront</span>
          </button>
          <button
            type="button"
            onClick={() => setDraftModalService(emptyDraftService())}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-light-primary hover:bg-light-primary-container text-light-on-primary text-label-md font-semibold transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Add Service / Coming Soon</span>
          </button>
        </div>
      </section>

      {/* Summary KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-5 flex items-center justify-between gap-4">
          <div>
            <p className="text-label-sm text-light-on-surface-variant uppercase tracking-wider">
              Live &amp; Active Services
            </p>
            <p className="font-display text-3xl font-bold text-[#1E6B43] mt-1 tabular-nums">
              {activeCount}
            </p>
            <p className="text-body-sm text-light-on-surface-variant mt-0.5">
              Accepting customer orders &amp; bookings
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#ECFDF5] text-[#1E6B43] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        <div className="rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-5 flex items-center justify-between gap-4">
          <div>
            <p className="text-label-sm text-light-on-surface-variant uppercase tracking-wider">
              Paused / Maintenance
            </p>
            <p className="font-display text-3xl font-bold text-[#9F1239] mt-1 tabular-nums">
              {pausedCount}
            </p>
            <p className="text-body-sm text-light-on-surface-variant mt-0.5">
              Showing polite reason &amp; restart schedule
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#FFF1F2] text-[#9F1239] flex items-center justify-center shrink-0">
            <PauseCircle className="w-6 h-6" />
          </div>
        </div>

        <div className="rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-5 flex items-center justify-between gap-4">
          <div>
            <p className="text-label-sm text-light-on-surface-variant uppercase tracking-wider">
              Coming Soon &amp; Live Video
            </p>
            <p className="font-display text-3xl font-bold text-[#92400E] mt-1 tabular-nums">
              {comingSoonCount}
            </p>
            <p className="text-body-sm text-light-on-surface-variant mt-0.5">
              Teaser banners with YouTube &amp; pre-book
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#FEF3C7] text-[#92400E] flex items-center justify-center shrink-0">
            <Sparkles className="w-6 h-6" />
          </div>
        </div>
      </section>

      {/* Owner-Only Emergency Control: Attendance Face Security & Delegated Admin Login */}
      {isStoreOwner && (
        <section className="rounded-2xl bg-light-surface-container-lowest border border-[#C98E40]/40 p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1 max-w-2xl min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#2C160C] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#D4A359]">
                  Owner Only Control
                </span>
                {secStatus?.emergencyBypassEnabled ? (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
                    <ShieldOff className="w-3 h-3" /> Face Lock INACTIVE (Emergency Bypass)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 text-[10px] font-bold text-emerald-900">
                    <ShieldCheck className="w-3 h-3" /> Face Lock ACTIVE
                  </span>
                )}
              </div>
              <h3 className="font-display text-lg font-bold text-light-on-surface flex items-start gap-2 break-words">
                <ScanFace className="w-5 h-5 text-[#C98E40] shrink-0 mt-0.5" />
                <span>Sub-Admin Face Recognition Security &amp; Delegated Admin Login</span>
              </h3>
              <p className="text-xs text-light-on-surface-variant leading-relaxed">
                Agar sub-admin achanak chhutti par hon, tabiyat kharab ho ya change ho jaye, toh aap yahan se Face Security ko temporarily <strong>Inactive/OFF</strong> kar sakte hain — ya kisi bhi enrolled staff ko <strong>Admin Face Login</strong> access de sakte hain taki unke face se Attendance panel unlock ho sake.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void loadOwnerSecurityOverview()}
              disabled={secOverviewLoading}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container px-3 py-2 text-xs font-semibold text-light-on-surface cursor-pointer disabled:opacity-50 shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${secOverviewLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {/* Emergency Bypass Toggle Panel */}
          <div
            className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              secStatus?.emergencyBypassEnabled
                ? 'border-amber-300 bg-amber-50/70'
                : 'border-light-outline-variant/60 bg-light-surface-container-low/60'
            }`}
          >
            <div className="space-y-1 text-xs min-w-0">
              <p className="font-bold text-light-on-surface flex items-center gap-1.5">
                {secStatus?.emergencyBypassEnabled ? (
                  <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                )}
                <span>
                  {secStatus?.emergencyBypassEnabled
                    ? 'Emergency Mode ON: Sub-Admin Face Lock bypassed hai'
                    : 'Normal Mode: Password + Admin Face lock active hai'}
                </span>
              </p>
              <p className="text-[11px] text-light-on-surface-variant break-words">
                {secStatus?.emergencyBypassEnabled
                  ? `Turned OFF by ${secStatus.emergencyBypassByEmail || 'Owner'}${
                      secStatus.emergencyBypassUpdatedAtIso
                        ? ` · ${new Date(secStatus.emergencyBypassUpdatedAtIso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`
                        : ''
                    }. Kaam hone par wapas ON karein.`
                  : 'Emergency OFF karne se har action Audit & Security Incidents me permanently log hota hai.'}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto shrink-0">
              {secStatus?.emergencyBypassEnabled ? (
                <button
                  type="button"
                  disabled={secBusyId === 'TOGGLE_LOCK'}
                  onClick={() => void handleToggleEmergencyBypass(false)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  {secBusyId === 'TOGGLE_LOCK' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  )}
                  Re-Activate Face Lock
                </button>
              ) : confirmBypassToggle ? (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                  <input
                    type="text"
                    value={bypassReason}
                    onChange={(e) => setBypassReason(e.target.value)}
                    placeholder="Reason (e.g. Sub-admin sick leave)"
                    className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs text-light-on-surface w-full sm:w-auto sm:min-w-[200px]"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={secBusyId === 'TOGGLE_LOCK'}
                      onClick={() => void handleToggleEmergencyBypass(true)}
                      className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                    >
                      {secBusyId === 'TOGGLE_LOCK' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Confirm OFF
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmBypassToggle(false);
                        setBypassReason('');
                      }}
                      className="rounded-lg border border-light-outline-variant px-2.5 py-1.5 text-xs font-semibold text-light-on-surface-variant hover:bg-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmBypassToggle(true)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <ShieldOff className="w-3.5 h-3.5 shrink-0" />
                  Turn Face Lock OFF (Emergency)
                </button>
              )}
            </div>
          </div>

          {/* Delegated Admin Face Login Staff Assignment */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="text-sm font-bold text-light-on-surface">
                  Delegated Admin Face Login (Staff List)
                </h4>
                <p className="text-[11px] text-light-on-surface-variant">
                  Authorized staff apne enrolled face se Attendance panel unlock kar sakte hain (password ke sath).
                </p>
              </div>
              <span className="text-[11px] font-semibold text-light-on-surface-variant shrink-0">
                Authorized: {delegatedStaff.filter((s) => s.authorizedForAdminFace).length} / {delegatedStaff.length}
              </span>
            </div>

            {!delegatedLoaded && delegatedStaff.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-light-on-surface-variant py-4">
                <Loader2 className="w-4 h-4 animate-spin text-[#C98E40]" />
                Loading live Firestore staff profiles…
              </div>
            ) : delegatedStaff.length === 0 ? (
              <div className="rounded-xl border border-dashed border-light-outline-variant p-4 text-center text-xs text-light-on-surface-variant">
                No active staff profiles found yet. Add staff from Face Attendance to delegate access.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {delegatedStaff.map((member) => (
                  <div
                    key={member.id}
                    className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition min-w-0 ${
                      member.authorizedForAdminFace
                        ? 'border-emerald-300 bg-emerald-50/50'
                        : 'border-light-outline-variant/60 bg-light-surface-container-low/40'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-semibold text-light-on-surface-variant">
                          {member.employeeCode}
                        </span>
                        {member.faceEnrolled ? (
                          <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 whitespace-nowrap">
                            Face Ready ({member.enrolledSampleCount})
                          </span>
                        ) : (
                          <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 whitespace-nowrap">
                            Enroll Face First
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-bold text-light-on-surface break-words">{member.name}</p>
                      <p className="text-[11px] text-light-on-surface-variant break-words">
                        {member.designation} · {member.outletName}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={secBusyId === member.id || (!member.faceEnrolled && !member.authorizedForAdminFace)}
                      onClick={() => void handleToggleDelegatedAdmin(member)}
                      className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                        member.authorizedForAdminFace
                          ? 'bg-rose-50 border border-rose-300 text-rose-800 hover:bg-rose-100'
                          : 'bg-[#2C160C] text-[#FBF6EE] hover:bg-[#3E2723]'
                      }`}
                    >
                      {secBusyId === member.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : member.authorizedForAdminFace ? (
                        <UserX className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <UserCheck className="w-3.5 h-3.5 text-[#D4A359] shrink-0" />
                      )}
                      <span className="truncate">
                        {member.authorizedForAdminFace
                          ? 'Revoke Admin Face Login'
                          : 'Grant Admin Face Login'}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex overflow-x-auto no-scrollbar whitespace-nowrap items-center gap-1 p-1 rounded-xl bg-light-surface-container border border-light-outline-variant/60 max-w-full">
          {(
            [
              { id: 'all', label: `All Services (${services.length})` },
              { id: 'active', label: `Active (${activeCount})` },
              { id: 'inactive', label: `Paused / Breakdown (${pausedCount})` },
              { id: 'coming-soon', label: `Coming Soon (${comingSoonCount})` },
            ] as Array<{ id: FilterTab; label: string }>
          ).map((tab) => {
            const active = filterTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`shrink-0 px-3.5 py-2 rounded-lg text-label-md font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-light-primary text-light-on-primary shadow-xs'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-light-on-surface-variant">
          All updates sync live to the Public Website &amp; Checkout guards immediately.
        </p>
      </div>

      {/* Service Control Cards */}
      <section className="flex flex-col gap-4">
        {visibleServices.length === 0 ? (
          <div className="rounded-2xl bg-light-surface-container-lowest border border-dashed border-light-outline-variant p-10 text-center text-body-md text-light-on-surface-variant">
            No services match this status filter right now.
          </div>
        ) : (
          visibleServices.map((svc) => {
            const edited = getEditableService(svc);
            const hasUnsavedChanges = Boolean(localEdits[svc.id]);
            const isExpanded = expandedId === svc.id || edited.status !== 'active';
            const yt = parseYouTubeMedia(edited.youtubeUrl);

            return (
              <article
                key={svc.id}
                className="rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/70 overflow-hidden shadow-xs"
              >
                {/* Card Summary Header */}
                <div className="p-5 sm:p-6 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                  <div className="flex flex-col gap-1.5 min-w-0 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs">
                      <span className="font-semibold uppercase tracking-wider text-light-secondary">
                        {edited.category}
                      </span>
                      <span className="text-light-outline-variant">·</span>
                      <span className="font-mono text-[11px] text-light-on-surface-variant">
                        {edited.routeKey === 'custom'
                          ? 'Landing Showcase'
                          : `Route: #${edited.routeKey}`}
                      </span>
                      {edited.status === 'active' && (
                        <span className="inline-flex items-center gap-1 text-[#1E6B43] font-semibold">
                          <span className="w-2 h-2 rounded-full bg-[#1E6B43]" />
                          Live Online
                        </span>
                      )}
                      {edited.status === 'inactive' && (
                        <span className="inline-flex items-center gap-1 text-[#9F1239] font-semibold">
                          <span className="w-2 h-2 rounded-full bg-[#9F1239]" />
                          Paused / Breakdown
                        </span>
                      )}
                      {edited.status === 'coming-soon' && (
                        <span className="inline-flex items-center gap-1 text-[#92400E] font-semibold">
                          <span className="w-2 h-2 rounded-full bg-[#D97706]" />
                          Coming Soon Showcase
                        </span>
                      )}
                    </div>

                    <h3 className="font-display text-xl font-bold text-light-on-surface">
                      {edited.name}
                    </h3>
                    <p className="text-body-sm text-light-on-surface-variant leading-relaxed">
                      {edited.tagline}
                    </p>
                  </div>

                  {/* 3-State Status Switcher + Configure Toggle */}
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <div
                      role="group"
                      aria-label={`Availability status for ${edited.name}`}
                      className="inline-flex items-center gap-1 p-1 rounded-xl bg-light-surface-container border border-light-outline-variant/60"
                    >
                      <button
                        type="button"
                        onClick={() => handleQuickStatusChange(svc, 'active')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          edited.status === 'active'
                            ? 'bg-[#1E6B43] text-white shadow-xs'
                            : 'text-light-on-surface-variant hover:text-[#1E6B43]'
                        }`}
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Active</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleQuickStatusChange(svc, 'inactive')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          edited.status === 'inactive'
                            ? 'bg-[#9F1239] text-white shadow-xs'
                            : 'text-light-on-surface-variant hover:text-[#9F1239]'
                        }`}
                      >
                        <PauseCircle className="w-3.5 h-3.5" />
                        <span>Pause</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleQuickStatusChange(svc, 'coming-soon')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          edited.status === 'coming-soon'
                            ? 'bg-[#92400E] text-white shadow-xs'
                            : 'text-light-on-surface-variant hover:text-[#92400E]'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Coming Soon</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId((prev) => (prev === svc.id ? null : svc.id))
                      }
                      className="px-3.5 py-2 rounded-lg border border-light-outline-variant bg-white hover:bg-light-surface-container-low text-xs font-semibold text-light-on-surface cursor-pointer"
                    >
                      {isExpanded ? 'Hide Details' : 'Configure Message & Timing'}
                    </button>

                    {!svc.isBuiltIn && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomService(svc)}
                        aria-label={`Delete ${svc.name}`}
                        className="p-2 rounded-lg border border-light-outline-variant text-[#9F1239] hover:bg-[#FFF1F2] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Expanded Configuration Panel */}
                {isExpanded && (
                  <div className="border-t border-light-outline-variant/60 bg-light-surface-container-low/65 p-5 sm:p-6 flex flex-col gap-5">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                      {/* Left Column: Basic Details & Outage / Launch Schedule */}
                      <div className="flex flex-col gap-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <label className="flex flex-col gap-1.5">
                            <span className="text-xs font-semibold text-light-on-surface">
                              Service Display Title
                            </span>
                            <input
                              type="text"
                              value={edited.name}
                              onChange={(e) => updateLocalField(svc, { name: e.target.value })}
                              className="px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-white text-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary/25"
                            />
                          </label>

                          <label className="flex flex-col gap-1.5">
                            <span className="text-xs font-semibold text-light-on-surface">
                              Section Category
                            </span>
                            <select
                              value={edited.category}
                              onChange={(e) =>
                                updateLocalField(svc, {
                                  category: e.target.value as StorefrontServiceCategory,
                                })
                              }
                              className="px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-white text-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary/25"
                            >
                              {CATEGORY_OPTIONS.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>

                        <label className="flex flex-col gap-1.5">
                          <span className="text-xs font-semibold text-light-on-surface">
                            Short Customer Tagline
                          </span>
                          <textarea
                            rows={2}
                            value={edited.tagline}
                            onChange={(e) => updateLocalField(svc, { tagline: e.target.value })}
                            className="px-3.5 py-2 rounded-lg border border-light-outline-variant bg-white text-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary/25"
                          />
                        </label>

                        {/* 1-Line Reason for Paused / Breakdown */}
                        <div className="rounded-xl bg-white border border-light-outline-variant/80 p-4 flex flex-col gap-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#9F1239]">
                              1-Line Pause / Breakdown Notice (Shown When Paused)
                            </span>
                            <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                              {(edited.suspendReason ?? '').length}/140
                            </span>
                          </div>
                          <input
                            type="text"
                            maxLength={140}
                            value={edited.suspendReason ?? ''}
                            onChange={(e) =>
                              updateLocalField(svc, { suspendReason: e.target.value })
                            }
                            placeholder="e.g. Blast freezer servicing in progress — resuming shortly."
                            className="px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-[#9F1239]/25"
                          />
                          <div className="flex flex-wrap gap-1.5">
                            {SUSPEND_REASON_PRESETS.map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => updateLocalField(svc, { suspendReason: preset })}
                                className="px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container text-[11px] text-light-on-surface-variant text-left cursor-pointer"
                              >
                                {preset}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Next Start / Launch Schedule */}
                        <div className="rounded-xl bg-white border border-light-outline-variant/80 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <label className="flex flex-col gap-1.5">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-light-on-surface">
                              <CalendarClock className="w-3.5 h-3.5 text-light-secondary" />
                              <span>
                                {edited.status === 'coming-soon'
                                  ? 'Expected Launch Date & Time'
                                  : 'Next Restart Date & Time'}
                              </span>
                            </span>
                            <input
                              type="datetime-local"
                              value={edited.resumeAtIso ?? ''}
                              onChange={(e) =>
                                updateLocalField(svc, { resumeAtIso: e.target.value })
                              }
                              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-sm text-light-on-surface tabular-nums focus:outline-none focus:ring-2 focus:ring-light-primary/25"
                            />
                          </label>

                          <label className="flex flex-col gap-1.5">
                            <span className="text-xs font-semibold text-light-on-surface">
                              Custom Timing Label (Optional)
                            </span>
                            <input
                              type="text"
                              value={edited.resumeLabel ?? ''}
                              onChange={(e) =>
                                updateLocalField(svc, { resumeLabel: e.target.value })
                              }
                              placeholder="e.g. Today @ 6:00 PM IST"
                              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary/25"
                            />
                          </label>
                        </div>
                      </div>

                      {/* Right Column: YouTube Live Showcase, Pre-Book Config & Live Preview */}
                      <div className="flex flex-col gap-4">
                        <div className="rounded-xl bg-white border border-light-outline-variant/80 p-4 flex flex-col gap-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#9F1239]">
                              <Video className="w-4 h-4" />
                              <span>YouTube Live Link, Video URL, or Channel ID (UC...)</span>
                            </span>
                            {yt.mode === 'youtube-video' && (
                              <span className="text-[11px] font-semibold text-[#1E6B43]">
                                Plays Live on Page ({yt.videoId})
                              </span>
                            )}
                            {yt.mode === 'youtube-channel-live' && (
                              <span className="text-[11px] font-semibold text-[#1E6B43]">
                                Channel Live Embed Ready ({yt.channelId})
                              </span>
                            )}
                            {yt.mode === 'youtube-playlist' && (
                              <span className="text-[11px] font-semibold text-[#1E6B43]">
                                Playlist Embed Ready
                              </span>
                            )}
                            {yt.mode === 'direct-video' && (
                              <span className="text-[11px] font-semibold text-[#1E6B43]">
                                Direct Video Stream Ready
                              </span>
                            )}
                            {yt.mode === 'channel-handle-only' && (
                              <span className="text-[11px] font-semibold text-[#92400E]">
                                Handle Opens YouTube (Paste Live URL or UC... ID to Play Inline)
                              </span>
                            )}
                          </div>

                          <input
                            type="text"
                            value={edited.youtubeUrl ?? ''}
                            onChange={(e) =>
                              updateLocalField(svc, { youtubeUrl: e.target.value })
                            }
                            placeholder="https://youtube.com/live/..., watch?v=..., or Channel ID UC..."
                            className="px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary/25"
                          />

                          <p className="text-[11.5px] text-light-on-surface-variant leading-relaxed">
                            To play YouTube <strong>right inside your website page</strong>, paste your{' '}
                            <strong>Live Stream URL</strong> (<code>youtube.com/live/...</code>), any{' '}
                            <strong>Video / Shorts link</strong>, <strong>Channel ID</strong> (starts with{' '}
                            <code>UC...</code> from YouTube Studio → Settings → Channel → Advanced), or{' '}
                            <strong>Embed iframe code</strong>.
                          </p>

                          {yt.embedUrl && (
                            <div className="rounded-xl overflow-hidden border border-light-outline-variant bg-black">
                              {yt.mode === 'direct-video' ? (
                                <video
                                  src={yt.embedUrl}
                                  controls
                                  muted
                                  playsInline
                                  className="w-full aspect-video object-cover"
                                />
                              ) : (
                                <iframe
                                  title={`${edited.name} Admin Live Preview`}
                                  src={yt.embedUrl}
                                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                  referrerPolicy="strict-origin-when-cross-origin"
                                  allowFullScreen
                                  className="w-full aspect-video border-0"
                                />
                              )}
                            </div>
                          )}

                          {/* Pre-Book & Pricing Options */}
                          <div className="pt-2 border-t border-light-outline-variant/50 grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                            <label className="flex items-center gap-2.5 cursor-pointer py-2">
                              <input
                                type="checkbox"
                                checked={Boolean(edited.preBookEnabled)}
                                onChange={(e) =>
                                  updateLocalField(svc, { preBookEnabled: e.target.checked })
                                }
                                className="w-4 h-4 rounded accent-light-primary"
                              />
                              <span className="text-xs font-semibold text-light-on-surface">
                                Enable Customer Pre-Booking
                              </span>
                            </label>

                            <label className="flex flex-col gap-1">
                              <span className="text-xs font-semibold text-light-on-surface">
                                Batch Starting Price (₹)
                              </span>
                              <input
                                type="number"
                                min={0}
                                value={edited.batchPriceInr ?? 299}
                                onChange={(e) =>
                                  updateLocalField(svc, {
                                    batchPriceInr: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-sm tabular-nums text-light-on-surface"
                              />
                            </label>

                            <label className="flex flex-col gap-1">
                              <span className="text-xs font-semibold text-light-on-surface">
                                Pack / Jar Label
                              </span>
                              <input
                                type="text"
                                value={edited.preBookUnitLabel ?? ''}
                                onChange={(e) =>
                                  updateLocalField(svc, { preBookUnitLabel: e.target.value })
                                }
                                placeholder="e.g. 250g Sealed Candy Jar"
                                className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-sm text-light-on-surface"
                              />
                            </label>

                            <label className="flex flex-col gap-1">
                              <span className="text-xs font-semibold text-light-on-surface">
                                Craft / Purity Highlight
                              </span>
                              <input
                                type="text"
                                value={edited.highlightNote ?? ''}
                                onChange={(e) =>
                                  updateLocalField(svc, { highlightNote: e.target.value })
                                }
                                placeholder="e.g. 100% Pure Veg · Natural Flavours"
                                className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-sm text-light-on-surface"
                              />
                            </label>
                          </div>

                          {/* Poster / Thumbnail Upload + External URL */}
                          <div className="pt-2 border-t border-light-outline-variant/50 flex flex-col gap-2">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <span className="text-xs font-semibold text-light-on-surface">
                                Showcase Poster Image (Optional)
                              </span>
                              <div className="flex items-center gap-2">
                                {edited.posterImageUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateLocalField(svc, { posterImageUrl: undefined })
                                    }
                                    className="text-xs font-semibold text-light-error hover:underline cursor-pointer"
                                  >
                                    Remove
                                  </button>
                                )}
                                <label className="px-3 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container text-xs font-semibold text-light-primary cursor-pointer">
                                  Upload Poster Photo
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => void handlePosterUpload(e, 'card', svc)}
                                  />
                                </label>
                              </div>
                            </div>
                            <div className="flex items-start gap-2.5">
                              {edited.posterImageUrl && (
                                <img
                                  src={edited.posterImageUrl}
                                  alt={`${edited.name} poster`}
                                  referrerPolicy="no-referrer"
                                  className="w-16 h-12 rounded-md object-cover border border-light-outline-variant shrink-0 bg-white"
                                />
                              )}
                              <ImageUrlInputBar
                                compact
                                className="flex-1"
                                placeholder="Or paste poster URL (Cloudinary / R2 / ImageKit)..."
                                initialValue={
                                  edited.posterImageUrl &&
                                  !edited.posterImageUrl.startsWith('data:')
                                    ? edited.posterImageUrl
                                    : ''
                                }
                                onApply={(url, provider) => {
                                  updateLocalField(svc, { posterImageUrl: url });
                                  showToast(`Poster URL applied (${provider})`);
                                }}
                                onError={(msg) => showToast(msg)}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Live Customer Preview Card */}
                        <div className="rounded-xl border border-[#DFCEBE] bg-[#FFFDF9] p-4 flex flex-col gap-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#A5374F]">
                              Customer Website Preview
                            </span>
                            <span className="text-[11px] font-semibold text-[#52443D] tabular-nums">
                              {formatServiceResumeDisplay(edited)}
                            </span>
                          </div>

                          {edited.status === 'inactive' ? (
                            <div className="rounded-lg bg-[#FFF1F2] border border-[#FECDD3] p-3 text-xs text-[#881337]">
                              <p className="font-bold">
                                {edited.name} · Temporarily Paused
                              </p>
                              <p className="mt-0.5">
                                {edited.suspendReason || SUSPEND_REASON_PRESETS[0]}
                              </p>
                              <p className="mt-1 font-semibold tabular-nums">
                                Next Start: {formatServiceResumeDisplay(edited)}
                              </p>
                            </div>
                          ) : edited.status === 'coming-soon' ? (
                            <div className="rounded-lg bg-[#FEF3C7]/60 border border-[#F59E0B]/40 p-3 text-xs text-[#411902]">
                              <p className="font-bold flex items-center gap-1.5">
                                <Radio className="w-3.5 h-3.5 text-[#A5374F]" />
                                <span>{edited.name} · Coming Soon</span>
                              </p>
                              <p className="mt-0.5 text-[#52443D] line-clamp-2">
                                {edited.tagline}
                              </p>
                              {edited.preBookEnabled && (
                                <p className="mt-1 font-semibold tabular-nums text-[#92400E]">
                                  Pre-Book Open from ₹{edited.batchPriceInr ?? 299} (
                                  {edited.preBookUnitLabel || 'Fresh Batch'})
                                </p>
                              )}
                            </div>
                          ) : (
                            <div className="rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] p-3 text-xs text-[#065F46]">
                              <p className="font-bold">{edited.name} is Active Online</p>
                              <p className="mt-0.5">
                                Customers can browse and place orders normally.
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Save Footer */}
                    <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-light-outline-variant/50">
                      {hasUnsavedChanges && (
                        <button
                          type="button"
                          onClick={() =>
                            setLocalEdits((prev) => {
                              const copy = { ...prev };
                              delete copy[svc.id];
                              return copy;
                            })
                          }
                          className="px-4 py-2 rounded-lg border border-light-outline-variant bg-white text-xs font-semibold text-light-on-surface-variant cursor-pointer"
                        >
                          Discard Edits
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleSaveDetails(svc)}
                        className="px-5 py-2.5 rounded-lg bg-light-primary hover:bg-light-primary-container text-light-on-primary text-xs font-bold transition-colors cursor-pointer shadow-xs"
                      >
                        Save &amp; Sync to Storefront
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>

      {/* Add Custom Service / Coming Soon Modal */}
      {draftModalService && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add New Storefront Service or Coming Soon Experience"
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDraftModalService(null)}
        >
          <form
            onSubmit={handleCreateCustomService}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl bg-white border border-light-outline-variant shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-6 py-4 border-b border-light-outline-variant/60 flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-light-on-surface">
                  Add Service or Coming Soon Live Studio
                </h3>
                <p className="text-xs text-light-on-surface-variant">
                  Create a new upcoming launch card with YouTube Live streaming &amp; batch pre-book.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDraftModalService(null)}
                className="px-3 py-1 rounded-lg text-xs font-semibold text-light-on-surface-variant hover:bg-light-surface-container cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-light-on-surface">
                    Service / Experience Title *
                  </span>
                  <input
                    type="text"
                    required
                    value={draftModalService.name}
                    onChange={(e) =>
                      setDraftModalService({ ...draftModalService, name: e.target.value })
                    }
                    placeholder="e.g. Live Gelato Churning Show"
                    className="px-3.5 py-2.5 rounded-lg border border-light-outline-variant text-sm"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-light-on-surface">
                    Initial Status
                  </span>
                  <select
                    value={draftModalService.status}
                    onChange={(e) =>
                      setDraftModalService({
                        ...draftModalService,
                        status: e.target.value as StorefrontServiceStatus,
                      })
                    }
                    className="px-3.5 py-2.5 rounded-lg border border-light-outline-variant text-sm"
                  >
                    <option value="coming-soon">Coming Soon (Show Teaser + Pre-Book)</option>
                    <option value="active">Active Now</option>
                    <option value="inactive">Paused / Maintenance</option>
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-light-on-surface">
                  Customer Description / Teaser *
                </span>
                <textarea
                  rows={2}
                  required
                  value={draftModalService.tagline}
                  onChange={(e) =>
                    setDraftModalService({ ...draftModalService, tagline: e.target.value })
                  }
                  placeholder="Describe the live craftsmanship and why guests should watch & reserve early..."
                  className="px-3.5 py-2 rounded-lg border border-light-outline-variant text-sm"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-light-on-surface">
                    Launch / Next Start Date &amp; Time
                  </span>
                  <input
                    type="datetime-local"
                    value={draftModalService.resumeAtIso ?? ''}
                    onChange={(e) =>
                      setDraftModalService({
                        ...draftModalService,
                        resumeAtIso: e.target.value,
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-light-outline-variant text-sm tabular-nums"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-light-on-surface">
                    Batch Pre-Book Price (₹)
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={draftModalService.batchPriceInr ?? 299}
                    onChange={(e) =>
                      setDraftModalService({
                        ...draftModalService,
                        batchPriceInr: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-light-outline-variant text-sm tabular-nums"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-light-on-surface">
                  YouTube Live Link, Video URL, or Channel ID (UC...)
                </span>
                <input
                  type="text"
                  value={draftModalService.youtubeUrl ?? ''}
                  onChange={(e) =>
                    setDraftModalService({ ...draftModalService, youtubeUrl: e.target.value })
                  }
                  placeholder="https://youtube.com/live/..., watch?v=..., or Channel ID UC..."
                  className="px-3.5 py-2.5 rounded-lg border border-light-outline-variant text-sm"
                />
              </label>

              {draftModalService.status === 'inactive' && (
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#9F1239]">
                    1-Line Customer Reason
                  </span>
                  <input
                    type="text"
                    maxLength={140}
                    value={draftModalService.suspendReason ?? ''}
                    onChange={(e) =>
                      setDraftModalService({
                        ...draftModalService,
                        suspendReason: e.target.value,
                      })
                    }
                    placeholder="Short 1-line reason shown to customers..."
                    className="px-3.5 py-2.5 rounded-lg border border-light-outline-variant text-sm"
                  />
                </label>
              )}

              <div className="flex flex-col gap-2.5 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-light-on-surface cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(draftModalService.preBookEnabled)}
                      onChange={(e) =>
                        setDraftModalService({
                          ...draftModalService,
                          preBookEnabled: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-light-primary"
                    />
                    <span>Allow Guests to Pre-Book / Reserve Online</span>
                  </label>

                  <label className="px-3 py-1.5 rounded-lg border border-light-outline-variant text-xs font-semibold text-light-primary cursor-pointer hover:bg-light-surface-container-low">
                    Upload Cover Image
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handlePosterUpload(e, 'modal')}
                    />
                  </label>
                </div>
                <div className="flex items-start gap-2.5">
                  {draftModalService.posterImageUrl && (
                    <img
                      src={draftModalService.posterImageUrl}
                      alt="Cover preview"
                      referrerPolicy="no-referrer"
                      className="w-16 h-12 rounded-md object-cover border border-light-outline-variant shrink-0 bg-white"
                    />
                  )}
                  <ImageUrlInputBar
                    compact
                    className="flex-1"
                    placeholder="Or paste cover image URL (Cloudinary / R2 / ImageKit)..."
                    initialValue={
                      draftModalService.posterImageUrl &&
                      !draftModalService.posterImageUrl.startsWith('data:')
                        ? draftModalService.posterImageUrl
                        : ''
                    }
                    onApply={(url, provider) => {
                      setDraftModalService({ ...draftModalService, posterImageUrl: url });
                      showToast(`Cover URL applied (${provider})`);
                    }}
                    onError={(msg) => showToast(msg)}
                  />
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-light-surface-container-low border-t border-light-outline-variant/60 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDraftModalService(null)}
                className="px-4 py-2 rounded-lg border border-light-outline-variant bg-white text-xs font-semibold text-light-on-surface cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-light-primary hover:bg-light-primary-container text-light-on-primary text-xs font-bold cursor-pointer"
              >
                Publish Service Control
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
