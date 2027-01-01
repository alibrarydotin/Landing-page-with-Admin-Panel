import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Briefcase,
  Building2,
  ExternalLink,
  Eye,
  EyeOff,
  FileUp,
  Inbox,
  LayoutGrid,
  MessageCircle,
  Phone,
  Plus,
  Save,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import {
  COMPANY_PROFILE_CLOUD_FOLDER,
  deleteJobApplication,
  getInitialCompanyProfile,
  saveCompanyProfile,
  subscribeCompanyProfile,
  subscribeJobApplications,
  updateJobApplicationStatus,
  uploadCompanyStudioMedia,
} from '../services/companyProfileService';
import {
  CompanyFacilityCard,
  CompanyLeaderCard,
  CompanyProfileDoc,
  CompanyTrustStat,
  FacilityIconKey,
  JobApplicationDoc,
  JobApplicationStatus,
  JobOpeningDoc,
} from '../types/companyProfile';
import { StorefrontRoute } from '../types/storefront';
import {
  FACILITY_ICON_OPTIONS,
  resolveFacilityIcon,
} from '../utils/facilityIcons';
import { normalizeIndianPhoneForWhatsapp } from '../utils/occasionCalendar';

type StudioTab = 'story' | 'facilities' | 'leaders' | 'careers';

const ROUTE_OPTIONS: Array<{ value: StorefrontRoute | 'brochures'; label: string }> = [
  { value: 'menu', label: 'Menu & Gelato' },
  { value: 'cake-studio', label: 'Cake Studio' },
  { value: 'gifts-decor', label: 'Gifts & Decor' },
  { value: 'catering', label: 'Catering & Weddings' },
  { value: 'food-exhibition', label: 'Food Exhibition' },
  { value: 'events', label: 'Events' },
  { value: 'offers', label: 'Offers' },
  { value: 'reviews', label: 'Reviews' },
  { value: 'contact', label: 'Contact' },
  { value: 'catalogue-hub', label: 'Catalogue Hub' },
  { value: 'brochures', label: 'Brochures & Library' },
];

const APP_STATUS_OPTIONS: JobApplicationStatus[] = [
  'New',
  'Shortlisted',
  'Interview Scheduled',
  'Hired',
  'Rejected',
];

const STATUS_STYLE: Record<JobApplicationStatus, string> = {
  New: 'bg-amber-100 text-amber-900 border-amber-300',
  Shortlisted: 'bg-sky-100 text-sky-900 border-sky-300',
  'Interview Scheduled': 'bg-indigo-100 text-indigo-900 border-indigo-300',
  Hired: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  Rejected: 'bg-rose-100 text-rose-900 border-rose-300',
};

function moveItem<T extends { sortOrder: number }>(list: T[], idx: number, dir: -1 | 1): T[] {
  const next = list.slice();
  const target = idx + dir;
  if (target < 0 || target >= next.length) return list;
  [next[idx], next[target]] = [next[target], next[idx]];
  return next.map((item, i) => ({ ...item, sortOrder: i }));
}

export function CompanyProfileStudioScreen() {
  const { userProfile } = useAuth();
  const { showToast, setActiveModule, openStorefrontSection } = useOms();
  const [activeTab, setActiveTab] = useState<StudioTab>('story');
  const [draft, setDraft] = useState<CompanyProfileDoc>(() => getInitialCompanyProfile());
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [uploadStatusText, setUploadStatusText] = useState<string>('');

  // Candidate Inbox state
  const [applications, setApplications] = useState<JobApplicationDoc[]>([]);
  const [appFilter, setAppFilter] = useState<'All' | JobApplicationStatus>('All');
  const [appsError, setAppsError] = useState<string | null>(null);
  const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState('');

  const heroInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsub = subscribeCompanyProfile((cloudDoc) => {
      if (!dirty) setDraft(cloudDoc);
    });
    return unsub;
  }, [dirty]);

  useEffect(() => {
    const unsub = subscribeJobApplications(
      (rows) => {
        setApplications(rows);
        setAppsError(null);
      },
      (err) => {
        setAppsError(err.message || 'Publish updated firestore.rules to view candidate applications.');
      }
    );
    return unsub;
  }, []);

  const updateDraft = (updater: (prev: CompanyProfileDoc) => CompanyProfileDoc) => {
    setDraft((prev) => updater(prev));
    setDirty(true);
  };

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      const saved = await saveCompanyProfile(
        draft,
        userProfile?.displayName || 'Store Owner'
      );
      setDraft(saved);
      setDirty(false);
      showToast('Company Profile & Careers page published live!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save Company Profile.';
      showToast(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleCloudUpload = async (
    file: File,
    uploadKey: string,
    semanticTitle: string,
    onSuccess: (publicUrl: string) => void
  ) => {
    setUploadingKey(uploadKey);
    setUploadStatusText('Uploading to cloud...');
    try {
      const res = await uploadCompanyStudioMedia({
        file,
        itemTitle: semanticTitle,
        onProgress: (pct, stage) => setUploadStatusText(`${stage} (${pct}%)`),
      });
      onSuccess(res.publicUrl);
      showToast(`Uploaded to ${COMPANY_PROFILE_CLOUD_FOLDER}: ${res.fileName}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloud upload failed.';
      showToast(msg);
    } finally {
      setUploadingKey(null);
      setUploadStatusText('');
    }
  };

  const filteredApps = useMemo(() => {
    if (appFilter === 'All') return applications;
    return applications.filter((a) => a.status === appFilter);
  }, [applications, appFilter]);

  const newAppsCount = useMemo(
    () => applications.filter((a) => a.status === 'New').length,
    [applications]
  );

  // Add helpers
  const addStat = () => {
    const nextStat: CompanyTrustStat = {
      id: `stat-${Date.now().toString(36)}`,
      value: '100+',
      label: 'New Milestone',
      sublabel: 'Short detail',
    };
    updateDraft((p) => ({ ...p, trustStats: [...p.trustStats, nextStat] }));
  };

  const addFacility = () => {
    const nextFac: CompanyFacilityCard = {
      id: `fac-${Date.now().toString(36)}`,
      title: 'New Customer Facility',
      kicker: `0${draft.facilities.length + 1}. Hospitality Highlight`,
      description: 'Describe how customers benefit from this service.',
      icon: 'sparkles',
      targetRoute: 'contact',
      ctaLabel: 'Explore',
      visible: true,
      sortOrder: draft.facilities.length,
    };
    updateDraft((p) => ({ ...p, facilities: [...p.facilities, nextFac] }));
  };

  const addLeader = () => {
    const nextLeader: CompanyLeaderCard = {
      id: `ldr-${Date.now().toString(36)}`,
      name: 'New Director / VIP',
      roleTitle: 'Advisory Role',
      badgeTag: 'VIP Guest',
      category: 'vip',
      bio: 'Short biography or tribute message highlighting their contribution.',
      quote: '',
      photoUrl: '',
      visible: true,
      sortOrder: draft.leaders.length,
    };
    updateDraft((p) => ({ ...p, leaders: [...p.leaders, nextLeader] }));
  };

  const addJob = () => {
    const nextJob: JobOpeningDoc = {
      id: `job-${Date.now().toString(36)}`,
      title: 'New Open Role',
      department: 'Operations',
      location: 'Renukoot Flagship',
      employmentType: 'Full-Time',
      shiftTiming: '10:00 AM – 8:00 PM',
      salaryRange: '₹15,000 – ₹22,000 / month',
      skills: ['Hospitality', 'Teamwork'],
      summary: 'Brief summary of daily responsibilities and expectations.',
      active: true,
      sortOrder: draft.jobs.length,
      createdAtIso: new Date().toISOString(),
    };
    updateDraft((p) => ({ ...p, jobs: [...p.jobs, nextJob] }));
  };

  return (
    <div className="space-y-5 pb-14 max-w-6xl mx-auto">
      {/* Studio Top Bar */}
      <div className="rounded-2xl bg-[#2C150D] text-[#FFF8F0] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#E5C484]">
            <Building2 className="w-4 h-4 shrink-0" />
            <span>Company Profile &amp; Careers Studio</span>
          </div>
          <h2 className="font-serif text-xl sm:text-2xl font-bold leading-tight">
            Manage About Us, Facilities, Leadership &amp; Hiring
          </h2>
          <p className="text-xs text-[#E6D6C5]/80">
            All uploads auto-save to cloud folder{' '}
            <span className="font-mono text-[#F3D79B]">{COMPANY_PROFILE_CLOUD_FOLDER}</span> (Zero-Base64).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              openStorefrontSection('about');
              setActiveModule('storefront-preview');
            }}
            className="px-3.5 py-2.5 rounded-xl border border-[#D8B26E]/60 bg-white/10 hover:bg-white/20 text-xs font-semibold text-[#FFF8F0] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            <span>Preview Live Page</span>
          </button>

          <button
            type="button"
            onClick={handleSaveAll}
            disabled={saving}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              dirty
                ? 'bg-[#D8B26E] hover:bg-[#E5C484] text-[#2C150D]'
                : 'bg-[#FFF8F0] hover:bg-[#F5E6D3] text-[#2C150D]'
            }`}
          >
            <Save className="w-3.5 h-3.5 shrink-0" />
            <span>{saving ? 'Publishing...' : dirty ? 'Save & Publish Changes' : 'Published'}</span>
          </button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {[
          { id: 'story', label: 'Story & Stats', icon: Building2 },
          { id: 'facilities', label: `Facilities (${draft.facilities.length})`, icon: LayoutGrid },
          { id: 'leaders', label: `Directors & VIPs (${draft.leaders.length})`, icon: Users },
          {
            id: 'careers',
            label: `Careers & Inbox${newAppsCount > 0 ? ` (${newAppsCount} new)` : ''}`,
            icon: Briefcase,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as StudioTab)}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#411902] text-[#F5D8A8] border-[#411902]'
                  : 'bg-white text-[#411902] border-[#D7C2B9] hover:bg-[#FAF3E8]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ============================================================
          TAB 1: STORY & STATS
          ============================================================ */}
      {activeTab === 'story' && (
        <div className="space-y-5">
          <section className="rounded-2xl bg-white border border-[#D7C2B9] p-5 space-y-4">
            <h3 className="font-serif text-lg font-bold text-[#2C150D]">
              Hero Banner &amp; Brand Identity
            </h3>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-5 space-y-2.5">
                <div className="aspect-[16/9] w-full bg-[#2C150D] border border-[#D7C2B9] overflow-hidden">
                  {draft.heroBannerUrl ? (
                    <img
                      src={draft.heroBannerUrl}
                      alt="Company hero banner preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : null}
                </div>
                <input
                  ref={heroInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    void handleCloudUpload(
                      f,
                      'hero-banner',
                      'Company Profile Hero Banner',
                      (url) => updateDraft((p) => ({ ...p, heroBannerUrl: url }))
                    );
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={uploadingKey === 'hero-banner'}
                  onClick={() => heroInputRef.current?.click()}
                  className="w-full py-2.5 px-3 rounded-xl border border-[#411902]/30 bg-[#FAF3E8] hover:bg-[#F3E6D3] text-xs font-bold text-[#411902] inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <FileUp className="w-4 h-4" />
                  <span>
                    {uploadingKey === 'hero-banner'
                      ? uploadStatusText || 'Uploading...'
                      : 'Upload New Hero Banner (Cloud)'}
                  </span>
                </button>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#52443D]">Hero Eyebrow</label>
                  <input
                    type="text"
                    value={draft.heroEyebrow}
                    onChange={(e) => updateDraft((p) => ({ ...p, heroEyebrow: e.target.value }))}
                    className="w-full h-10 px-3 rounded-xl border border-[#D7C2B9] text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#52443D]">Hero Headline</label>
                  <input
                    type="text"
                    value={draft.heroHeadline}
                    onChange={(e) => updateDraft((p) => ({ ...p, heroHeadline: e.target.value }))}
                    className="w-full h-10 px-3 rounded-xl border border-[#D7C2B9] text-sm font-semibold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#52443D]">Hero Tagline</label>
                  <textarea
                    rows={3}
                    value={draft.heroTagline}
                    onChange={(e) => updateDraft((p) => ({ ...p, heroTagline: e.target.value }))}
                    className="w-full p-3 rounded-xl border border-[#D7C2B9] text-sm resize-none"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#EEE2D4]">
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-semibold text-[#52443D]">Story Heading</label>
                <input
                  type="text"
                  value={draft.storyTitle}
                  onChange={(e) => updateDraft((p) => ({ ...p, storyTitle: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-[#D7C2B9] text-sm"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-semibold text-[#52443D]">Brand Story Body</label>
                <textarea
                  rows={4}
                  value={draft.storyBody}
                  onChange={(e) => updateDraft((p) => ({ ...p, storyBody: e.target.value }))}
                  className="w-full p-3 rounded-xl border border-[#D7C2B9] text-sm"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-semibold text-[#52443D]">Highlight Quote</label>
                <input
                  type="text"
                  value={draft.storyHighlightQuote}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, storyHighlightQuote: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#D7C2B9] text-sm italic"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#52443D]">Flagship Address</label>
                <input
                  type="text"
                  value={draft.flagshipAddress}
                  onChange={(e) => updateDraft((p) => ({ ...p, flagshipAddress: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-[#D7C2B9] text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#52443D]">Hiring WhatsApp Number</label>
                <input
                  type="text"
                  value={draft.whatsappNumber}
                  onChange={(e) => updateDraft((p) => ({ ...p, whatsappNumber: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-[#D7C2B9] text-sm font-mono"
                />
              </div>
            </div>
          </section>

          <section className="rounded-2xl bg-white border border-[#D7C2B9] p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-serif text-lg font-bold text-[#2C150D]">
                Trust Stats Band
              </h3>
              <button
                type="button"
                onClick={addStat}
                className="px-3 py-2 rounded-xl bg-[#411902] text-[#F5D8A8] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Stat
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {draft.trustStats.map((st, idx) => (
                <div
                  key={st.id}
                  className="rounded-xl border border-[#E5D5C3] bg-[#FAF6F0] p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#8C6423]">Stat #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((p) => ({
                          ...p,
                          trustStats: p.trustStats.filter((item) => item.id !== st.id),
                        }))
                      }
                      className="p-1 text-rose-700 hover:bg-rose-50 rounded cursor-pointer"
                      title="Delete stat"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={st.value}
                      placeholder="500+"
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          trustStats: p.trustStats.map((it) =>
                            it.id === st.id ? { ...it, value: e.target.value } : it
                          ),
                        }))
                      }
                      className="h-9 px-2.5 rounded-lg border border-[#D7C2B9] bg-white text-sm font-bold"
                    />
                    <input
                      type="text"
                      value={st.label}
                      placeholder="Events Executed"
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          trustStats: p.trustStats.map((it) =>
                            it.id === st.id ? { ...it, label: e.target.value } : it
                          ),
                        }))
                      }
                      className="h-9 px-2.5 rounded-lg border border-[#D7C2B9] bg-white text-sm"
                    />
                  </div>
                  <input
                    type="text"
                    value={st.sublabel || ''}
                    placeholder="Short note (optional)"
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        trustStats: p.trustStats.map((it) =>
                          it.id === st.id ? { ...it, sublabel: e.target.value } : it
                        ),
                      }))
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-[#D7C2B9] bg-white text-xs"
                  />
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ============================================================
          TAB 2: FACILITIES MANAGER
          ============================================================ */}
      {activeTab === 'facilities' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-[#52443D]">
              Control service cards, animated icons, cover photos, and Explore links.
            </p>
            <button
              type="button"
              onClick={addFacility}
              className="px-3.5 py-2 rounded-xl bg-[#411902] text-[#F5D8A8] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Facility Card
            </button>
          </div>

          <div className="space-y-4">
            {draft.facilities.map((fac, idx) => {
              const IconPreview = resolveFacilityIcon(fac.icon);
              return (
                <div
                  key={fac.id}
                  className={`rounded-2xl border p-4 sm:p-5 bg-white space-y-3 ${
                    fac.visible === false ? 'opacity-65 border-dashed border-[#BFA799]' : 'border-[#D7C2B9]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EEE2D4]">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-lg bg-[#2C150D] text-[#E5C484] flex items-center justify-center">
                        <IconPreview className="w-4 h-4" />
                      </span>
                      <span className="font-semibold text-sm text-[#2C150D]">
                        {fac.title || 'Untitled Facility'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            facilities: moveItem(p.facilities, idx, -1),
                          }))
                        }
                        className="p-1.5 rounded-lg border border-[#D7C2B9] hover:bg-[#FAF3E8] cursor-pointer"
                        title="Move up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            facilities: moveItem(p.facilities, idx, 1),
                          }))
                        }
                        className="p-1.5 rounded-lg border border-[#D7C2B9] hover:bg-[#FAF3E8] cursor-pointer"
                        title="Move down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            facilities: p.facilities.map((it) =>
                              it.id === fac.id ? { ...it, visible: !it.visible } : it
                            ),
                          }))
                        }
                        className="p-1.5 rounded-lg border border-[#D7C2B9] hover:bg-[#FAF3E8] cursor-pointer"
                        title={fac.visible ? 'Hide card' : 'Show card'}
                      >
                        {fac.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            facilities: p.facilities.filter((it) => it.id !== fac.id),
                          }))
                        }
                        className="p-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
                        title="Delete facility"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-[11px] font-semibold text-[#52443D]">Title</label>
                      <input
                        type="text"
                        value={fac.title}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            facilities: p.facilities.map((it) =>
                              it.id === fac.id ? { ...it, title: e.target.value } : it
                            ),
                          }))
                        }
                        className="w-full h-9 px-3 rounded-lg border border-[#D7C2B9] text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[#52443D]">Kicker</label>
                      <input
                        type="text"
                        value={fac.kicker}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            facilities: p.facilities.map((it) =>
                              it.id === fac.id ? { ...it, kicker: e.target.value } : it
                            ),
                          }))
                        }
                        className="w-full h-9 px-3 rounded-lg border border-[#D7C2B9] text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[#52443D]">Animated Icon</label>
                      <select
                        value={fac.icon}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            facilities: p.facilities.map((it) =>
                              it.id === fac.id
                                ? { ...it, icon: e.target.value as FacilityIconKey }
                                : it
                            ),
                          }))
                        }
                        className="w-full h-9 px-3 rounded-lg border border-[#D7C2B9] text-sm bg-white"
                      >
                        {FACILITY_ICON_OPTIONS.map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[#52443D]">Target Page</label>
                      <select
                        value={fac.targetRoute}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            facilities: p.facilities.map((it) =>
                              it.id === fac.id
                                ? {
                                    ...it,
                                    targetRoute: e.target.value as StorefrontRoute | 'brochures',
                                  }
                                : it
                            ),
                          }))
                        }
                        className="w-full h-9 px-3 rounded-lg border border-[#D7C2B9] text-sm bg-white"
                      >
                        {ROUTE_OPTIONS.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[#52443D]">Button Label</label>
                      <input
                        type="text"
                        value={fac.ctaLabel}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            facilities: p.facilities.map((it) =>
                              it.id === fac.id ? { ...it, ctaLabel: e.target.value } : it
                            ),
                          }))
                        }
                        className="w-full h-9 px-3 rounded-lg border border-[#D7C2B9] text-sm"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2 lg:col-span-3">
                      <label className="text-[11px] font-semibold text-[#52443D]">Description</label>
                      <textarea
                        rows={2}
                        value={fac.description}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            facilities: p.facilities.map((it) =>
                              it.id === fac.id ? { ...it, description: e.target.value } : it
                            ),
                          }))
                        }
                        className="w-full p-2.5 rounded-lg border border-[#D7C2B9] text-sm resize-none"
                      />
                    </div>
                    <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center gap-3">
                      <label className="px-3 py-2 rounded-lg border border-[#411902]/30 bg-[#FAF3E8] hover:bg-[#F3E6D3] text-xs font-semibold text-[#411902] inline-flex items-center gap-1.5 cursor-pointer">
                        <FileUp className="w-3.5 h-3.5" />
                        <span>
                          {uploadingKey === fac.id
                            ? uploadStatusText || 'Uploading...'
                            : fac.imageUrl
                              ? 'Replace Cover Photo (Cloud)'
                              : 'Add Optional Cover Photo'}
                        </span>
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            void handleCloudUpload(f, fac.id, fac.title || 'facility', (url) =>
                              updateDraft((p) => ({
                                ...p,
                                facilities: p.facilities.map((it) =>
                                  it.id === fac.id ? { ...it, imageUrl: url } : it
                                ),
                              }))
                            );
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {fac.imageUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft((p) => ({
                              ...p,
                              facilities: p.facilities.map((it) =>
                                it.id === fac.id ? { ...it, imageUrl: '' } : it
                              ),
                            }))
                          }
                          className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
                        >
                          Remove Photo
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ============================================================
          TAB 3: DIRECTORS & VIP SHOWCASE MANAGER
          ============================================================ */}
      {activeTab === 'leaders' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-[#52443D]">
              Feature Founders, Directors, Brand Patrons, and VIP dignitaries with portrait uploads.
            </p>
            <button
              type="button"
              onClick={addLeader}
              className="px-3.5 py-2 rounded-xl bg-[#411902] text-[#F5D8A8] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Leader / VIP
            </button>
          </div>

          <div className="space-y-4">
            {draft.leaders.map((leader, idx) => (
              <div
                key={leader.id}
                className={`rounded-2xl border bg-white p-4 sm:p-5 space-y-3 ${
                  leader.visible === false
                    ? 'opacity-65 border-dashed border-[#BFA799]'
                    : 'border-[#D7C2B9]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-[#EEE2D4]">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-full border border-[#C9A24B] bg-[#2C150D] overflow-hidden shrink-0">
                      {leader.photoUrl ? (
                        <img
                          src={leader.photoUrl}
                          alt={leader.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-top"
                        />
                      ) : null}
                    </div>
                    <div>
                      <p className="font-semibold text-sm text-[#2C150D]">{leader.name}</p>
                      <p className="text-xs text-[#7A6153]">
                        {leader.badgeTag} · {leader.roleTitle}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((p) => ({
                          ...p,
                          leaders: moveItem(p.leaders, idx, -1),
                        }))
                      }
                      className="p-1.5 rounded-lg border border-[#D7C2B9] hover:bg-[#FAF3E8] cursor-pointer"
                      title="Move up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((p) => ({
                          ...p,
                          leaders: moveItem(p.leaders, idx, 1),
                        }))
                      }
                      className="p-1.5 rounded-lg border border-[#D7C2B9] hover:bg-[#FAF3E8] cursor-pointer"
                      title="Move down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((p) => ({
                          ...p,
                          leaders: p.leaders.map((it) =>
                            it.id === leader.id ? { ...it, visible: !it.visible } : it
                          ),
                        }))
                      }
                      className="p-1.5 rounded-lg border border-[#D7C2B9] hover:bg-[#FAF3E8] cursor-pointer"
                      title={leader.visible ? 'Hide profile' : 'Show profile'}
                    >
                      {leader.visible ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((p) => ({
                          ...p,
                          leaders: p.leaders.filter((it) => it.id !== leader.id),
                        }))
                      }
                      className="p-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
                      title="Delete profile"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-[#52443D]">Full Name</label>
                    <input
                      type="text"
                      value={leader.name}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          leaders: p.leaders.map((it) =>
                            it.id === leader.id ? { ...it, name: e.target.value } : it
                          ),
                        }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[#D7C2B9] text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-[#52443D]">Role / Title</label>
                    <input
                      type="text"
                      value={leader.roleTitle}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          leaders: p.leaders.map((it) =>
                            it.id === leader.id ? { ...it, roleTitle: e.target.value } : it
                          ),
                        }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[#D7C2B9] text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-[#52443D]">VIP / Designation Tag</label>
                    <input
                      type="text"
                      value={leader.badgeTag}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          leaders: p.leaders.map((it) =>
                            it.id === leader.id ? { ...it, badgeTag: e.target.value } : it
                          ),
                        }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[#D7C2B9] text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-[#52443D]">Category</label>
                    <select
                      value={leader.category}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          leaders: p.leaders.map((it) =>
                            it.id === leader.id
                              ? {
                                  ...it,
                                  category: e.target.value as 'director' | 'vip' | 'patron',
                                }
                              : it
                          ),
                        }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[#D7C2B9] text-sm bg-white"
                    >
                      <option value="director">Director / Founder</option>
                      <option value="patron">Chief Patron</option>
                      <option value="vip">VIP Guest / Dignitary</option>
                    </select>
                  </div>
                  <div className="space-y-1 sm:col-span-2 lg:col-span-2">
                    <label className="text-[11px] font-semibold text-[#52443D]">Bio</label>
                    <textarea
                      rows={2}
                      value={leader.bio}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          leaders: p.leaders.map((it) =>
                            it.id === leader.id ? { ...it, bio: e.target.value } : it
                          ),
                        }))
                      }
                      className="w-full p-2.5 rounded-lg border border-[#D7C2B9] text-sm resize-none"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2 lg:col-span-2">
                    <label className="text-[11px] font-semibold text-[#52443D]">Inspiring Quote (optional)</label>
                    <textarea
                      rows={2}
                      value={leader.quote || ''}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          leaders: p.leaders.map((it) =>
                            it.id === leader.id ? { ...it, quote: e.target.value } : it
                          ),
                        }))
                      }
                      className="w-full p-2.5 rounded-lg border border-[#D7C2B9] text-sm resize-none"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center gap-3">
                    <label className="px-3 py-2 rounded-lg border border-[#411902]/30 bg-[#FAF3E8] hover:bg-[#F3E6D3] text-xs font-semibold text-[#411902] inline-flex items-center gap-1.5 cursor-pointer">
                      <FileUp className="w-3.5 h-3.5" />
                      <span>
                        {uploadingKey === leader.id
                          ? uploadStatusText || 'Uploading...'
                          : 'Upload Portrait Photo (Cloud)'}
                      </span>
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          void handleCloudUpload(
                            f,
                            leader.id,
                            leader.name || 'leader-portrait',
                            (url) =>
                              updateDraft((p) => ({
                                ...p,
                                leaders: p.leaders.map((it) =>
                                  it.id === leader.id ? { ...it, photoUrl: url } : it
                                ),
                              }))
                          );
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {leader.photoUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            leaders: p.leaders.map((it) =>
                              it.id === leader.id ? { ...it, photoUrl: '' } : it
                            ),
                          }))
                        }
                        className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
                      >
                        Remove Portrait
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ============================================================
          TAB 4: CAREERS MANAGER & CANDIDATE INBOX
          ============================================================ */}
      {activeTab === 'careers' && (
        <div className="space-y-6">
          {/* Job Openings Manager */}
          <section className="rounded-2xl bg-white border border-[#D7C2B9] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-serif text-lg font-bold text-[#2C150D]">
                  Open Job Positions ({draft.jobs.length})
                </h3>
                <p className="text-xs text-[#7A6153]">
                  Pause, edit, or publish live roles shown on the public Careers section.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#411902] px-3 py-2 rounded-xl border border-[#D7C2B9] bg-[#FAF6F0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.careersEnabled}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, careersEnabled: e.target.checked }))
                    }
                  />
                  <span>Careers Section Live</span>
                </label>
                <button
                  type="button"
                  onClick={addJob}
                  className="px-3.5 py-2 rounded-xl bg-[#411902] text-[#F5D8A8] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Role
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {draft.jobs.map((job, idx) => (
                <div
                  key={job.id}
                  className={`rounded-xl border p-4 space-y-3 ${
                    job.active === false ? 'bg-[#F8F5F1] border-dashed border-[#BFA799]' : 'bg-[#FFFDF9] border-[#E5D5C3]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          job.active
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-stone-200 text-stone-700'
                        }`}
                      >
                        {job.active ? 'Hiring Open' : 'Paused'}
                      </span>
                      <span className="font-semibold text-sm text-[#2C150D]">{job.title}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((p) => ({ ...p, jobs: moveItem(p.jobs, idx, -1) }))
                        }
                        className="p-1.5 rounded-lg border border-[#D7C2B9] hover:bg-[#FAF3E8] cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((p) => ({ ...p, jobs: moveItem(p.jobs, idx, 1) }))
                        }
                        className="p-1.5 rounded-lg border border-[#D7C2B9] hover:bg-[#FAF3E8] cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            jobs: p.jobs.map((it) =>
                              it.id === job.id ? { ...it, active: !it.active } : it
                            ),
                          }))
                        }
                        className="px-2.5 py-1 rounded-lg border border-[#D7C2B9] text-xs font-semibold hover:bg-[#FAF3E8] cursor-pointer"
                      >
                        {job.active ? 'Pause' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            jobs: p.jobs.filter((it) => it.id !== job.id),
                          }))
                        }
                        className="p-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={job.title}
                      placeholder="Role Title"
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          jobs: p.jobs.map((it) =>
                            it.id === job.id ? { ...it, title: e.target.value } : it
                          ),
                        }))
                      }
                      className="h-9 px-2.5 rounded-lg border border-[#D7C2B9] bg-white text-sm"
                    />
                    <input
                      type="text"
                      value={job.department}
                      placeholder="Department"
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          jobs: p.jobs.map((it) =>
                            it.id === job.id ? { ...it, department: e.target.value } : it
                          ),
                        }))
                      }
                      className="h-9 px-2.5 rounded-lg border border-[#D7C2B9] bg-white text-sm"
                    />
                    <input
                      type="text"
                      value={job.salaryRange}
                      placeholder="Salary Range"
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          jobs: p.jobs.map((it) =>
                            it.id === job.id ? { ...it, salaryRange: e.target.value } : it
                          ),
                        }))
                      }
                      className="h-9 px-2.5 rounded-lg border border-[#D7C2B9] bg-white text-sm font-mono"
                    />
                    <input
                      type="text"
                      value={job.location}
                      placeholder="Location"
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          jobs: p.jobs.map((it) =>
                            it.id === job.id ? { ...it, location: e.target.value } : it
                          ),
                        }))
                      }
                      className="h-9 px-2.5 rounded-lg border border-[#D7C2B9] bg-white text-sm"
                    />
                    <input
                      type="text"
                      value={job.shiftTiming}
                      placeholder="Shift Timing"
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          jobs: p.jobs.map((it) =>
                            it.id === job.id ? { ...it, shiftTiming: e.target.value } : it
                          ),
                        }))
                      }
                      className="h-9 px-2.5 rounded-lg border border-[#D7C2B9] bg-white text-sm"
                    />
                    <input
                      type="text"
                      value={job.skills.join(', ')}
                      placeholder="Skills (comma-separated)"
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          jobs: p.jobs.map((it) =>
                            it.id === job.id
                              ? {
                                  ...it,
                                  skills: e.target.value
                                    .split(',')
                                    .map((s) => s.trim())
                                    .filter(Boolean),
                                }
                              : it
                          ),
                        }))
                      }
                      className="h-9 px-2.5 rounded-lg border border-[#D7C2B9] bg-white text-sm"
                    />
                    <textarea
                      rows={2}
                      value={job.summary}
                      placeholder="Role summary"
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          jobs: p.jobs.map((it) =>
                            it.id === job.id ? { ...it, summary: e.target.value } : it
                          ),
                        }))
                      }
                      className="sm:col-span-2 lg:col-span-3 p-2.5 rounded-lg border border-[#D7C2B9] bg-white text-sm resize-none"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Candidate Applications Inbox */}
          <section className="rounded-2xl bg-white border border-[#D7C2B9] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Inbox className="w-5 h-5 text-[#411902]" />
                <h3 className="font-serif text-lg font-bold text-[#2C150D]">
                  Candidate Inbox ({applications.length})
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(['All', ...APP_STATUS_OPTIONS] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setAppFilter(st)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                      appFilter === st
                        ? 'bg-[#2C150D] text-[#F5D8A8] border-[#2C150D]'
                        : 'bg-[#FAF6F0] text-[#52443D] border-[#E5D5C3] hover:bg-[#F2E7D8]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {appsError && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950">
                {appsError}
              </div>
            )}

            {filteredApps.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#7A6153] border border-dashed border-[#D7C2B9] rounded-xl">
                No candidate applications found in this view yet.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredApps.map((app) => {
                  const waDigits = normalizeIndianPhoneForWhatsapp(app.phone);
                  return (
                    <article
                      key={app.id}
                      className="rounded-xl border border-[#E5D5C3] bg-[#FFFDF9] p-4 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-sm text-[#2C150D]">{app.fullName}</p>
                            <span
                              className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                                STATUS_STYLE[app.status] || STATUS_STYLE.New
                              }`}
                            >
                              {app.status}
                            </span>
                          </div>
                          <p className="text-xs font-medium text-[#52443D]">
                            {app.roleTitle} · {app.experience} · {app.city}
                          </p>
                          <p className="text-[11px] font-mono text-[#7A6153]">
                            Applied {new Date(app.createdAtIso).toLocaleString('en-IN')} · {app.phone}
                            {app.email ? ` · ${app.email}` : ''}
                          </p>
                          {app.coverNote && (
                            <p className="text-xs text-[#4B362C] bg-[#FAF6F0] p-2.5 rounded-lg mt-1">
                              “{app.coverNote}”
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <select
                            value={app.status}
                            onChange={(e) => {
                              void updateJobApplicationStatus(
                                app.id,
                                e.target.value as JobApplicationStatus
                              ).then(() => showToast(`Updated ${app.fullName} → ${e.target.value}`));
                            }}
                            className="h-9 px-2.5 rounded-lg border border-[#D7C2B9] bg-white text-xs font-semibold text-[#2C150D]"
                          >
                            {APP_STATUS_OPTIONS.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>

                          <a
                            href={`tel:${app.phone.replace(/\s+/g, '')}`}
                            className="h-9 px-3 rounded-lg border border-[#D7C2B9] bg-white hover:bg-[#FAF3E8] text-xs font-semibold text-[#2C150D] inline-flex items-center gap-1"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Call</span>
                          </a>

                          {waDigits && (
                            <a
                              href={`https://wa.me/${waDigits}?text=${encodeURIComponent(
                                `Hello ${app.fullName}, thank you for applying for the ${app.roleTitle} position at One More Scoop, Renukoot. Let us know a convenient time to speak!`
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="h-9 px-3 rounded-lg bg-[#1E6B43] hover:bg-[#175736] text-white text-xs font-semibold inline-flex items-center gap-1"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </a>
                          )}

                          {app.resumeUrl && (
                            <a
                              href={app.resumeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="h-9 px-3 rounded-lg bg-[#2C150D] text-[#F5D8A8] text-xs font-semibold inline-flex items-center gap-1"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>View Resume</span>
                            </a>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              void deleteJobApplication(app.id).then(() =>
                                showToast(`Removed application from ${app.fullName}`)
                              );
                            }}
                            className="h-9 px-2.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
                            title="Delete application"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {editingNotesId === app.id ? (
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#EEE2D4]">
                          <input
                            type="text"
                            value={notesDraft}
                            onChange={(e) => setNotesDraft(e.target.value)}
                            placeholder="Internal interview notes..."
                            className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-[#D7C2B9] text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              void updateJobApplicationStatus(app.id, app.status, notesDraft).then(
                                () => {
                                  setEditingNotesId(null);
                                  showToast('Candidate note saved.');
                                }
                              );
                            }}
                            className="h-9 px-3 rounded-lg bg-[#411902] text-[#F5D8A8] text-xs font-bold cursor-pointer"
                          >
                            Save Note
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingNotesId(null)}
                            className="h-9 px-3 rounded-lg border border-[#D7C2B9] text-xs font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#EEE2D4] text-xs">
                          <span className="text-[#6B5043] truncate">
                            {app.adminNotes ? `Note: ${app.adminNotes}` : 'No interview notes yet.'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNotesId(app.id);
                              setNotesDraft(app.adminNotes || '');
                            }}
                            className="font-semibold text-[#411902] hover:underline cursor-pointer shrink-0"
                          >
                            {app.adminNotes ? 'Edit Note' : '+ Add Note'}
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
