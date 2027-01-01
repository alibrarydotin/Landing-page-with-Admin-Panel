import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import companyHeroImg from '../assets/images/company_hero_showcase_1798803465677.jpg';
import founderPortraitImg from '../assets/images/director_portrait_founder_1798803465751.jpg';
import culinaryPortraitImg from '../assets/images/director_portrait_culinary_1798803465719.jpg';
import patronPortraitImg from '../assets/images/director_portrait_patron_1798803465644.jpg';
import weddingCateringImg from '../assets/images/service_wedding_catering_1798803466886.jpg';
import {
  CompanyProfileDoc,
  JobApplicationDoc,
  JobApplicationStatus,
} from '../types/companyProfile';
import { CloudStorageProviderId } from '../types/oms';
import {
  fetchCloudProviderStatus,
  smartCloudUpload,
} from '../utils/cloudMediaRouter';

export const COMPANY_PROFILE_DOC_PATH = 'workspaceModules/companyProfile';
export const JOB_APPLICATIONS_COLLECTION = 'jobApplications';
export const COMPANY_PROFILE_CLOUD_FOLDER = 'Company Profile Studio';
export const LOCAL_COMPANY_PROFILE_KEY = 'oms_company_profile_cache_v1';

const MAX_INLINE_BASE64_BYTES = 20_000;

export const DEFAULT_COMPANY_PROFILE: CompanyProfileDoc = {
  heroEyebrow: 'Renukoot Flagship · Est. Artisanal Hospitality House',
  heroHeadline: 'Crafting Celebrations, Gelato & Memories Worth Returning For',
  heroTagline:
    'From our 100% eggless gelato parlour and bespoke cake studio in Hindalco Mall to grand turnkey weddings, live banquet counters, and regional food exhibitions across Sonbhadra.',
  heroBannerUrl: companyHeroImg,
  storyTitle: 'One House. Every Celebration.',
  storyBody:
    'Born in Renukoot with an obsession for pure ingredients and warm Indian hospitality, One More Scoop has grown from a beloved artisanal gelato counter into a full-scale culinary and celebration house. Every scoop is churned fresh without eggs, every celebration cake is engineered to order, and every wedding banquet is delivered with military-grade planning, royal aesthetics, and heartfelt warmth.',
  storyHighlightQuote:
    'When families trust us with their happiest milestones, perfection is not an upgrade — it is our promise.',
  flagshipAddress: 'Shop No. 2, Hindalco Mall, Main Road, Renukoot, Sonbhadra, UP 231217',
  whatsappNumber: '919451121696',
  hiringEmail: 'careers@onemorescoop.in',
  careersEnabled: true,
  careersHeadline: 'Build Your Career With Renukoot’s Finest Hospitality Team',
  careersSubheadline:
    'We hire passionate chefs, gelato artists, event planners, cashiers, and banquet supervisors who take pride in craftsmanship and guest delight.',
  trustStats: [
    {
      id: 'stat-events',
      value: '500+',
      label: 'Events Executed',
      sublabel: 'Weddings, galas & exhibitions',
    },
    {
      id: 'stat-eggless',
      value: '100%',
      label: 'Eggless Kitchen',
      sublabel: 'FSSAI certified hygiene',
    },
    {
      id: 'stat-flagship',
      value: '24×7',
      label: 'Smart Pre-Orders',
      sublabel: 'Renukoot Flagship Sync',
    },
    {
      id: 'stat-rating',
      value: '4.9★',
      label: 'Guest Trust',
      sublabel: 'Across 1,200+ families',
    },
  ],
  facilities: [
    {
      id: 'fac-gelato',
      title: 'Artisanal Gelato, Belgian Waffles & Eggless Cakes',
      kicker: '01. Flagship Parlour & Bakery',
      description:
        'Small-batch Italian-style gelato, crisp Belgian waffles, sundaes, thick shakes, and custom multi-tier 100% eggless celebration cakes designed to your theme.',
      icon: 'ice-cream',
      targetRoute: 'menu',
      ctaLabel: 'Explore Menu',
      visible: true,
      sortOrder: 0,
    },
    {
      id: 'fac-weddings',
      title: 'Complete Turnkey Wedding Planning & Luxury Decor',
      kicker: '02. Weddings & Royal Styling',
      description:
        'From floral mandaps, varmala stages, and lighting architecture to curated bridal hampers and event gifting — managed end-to-end by one dedicated desk.',
      icon: 'crown',
      targetRoute: 'gifts-decor',
      ctaLabel: 'Explore Decor & Gifts',
      imageUrl: weddingCateringImg,
      visible: true,
      sortOrder: 1,
    },
    {
      id: 'fac-catering',
      title: 'Grand Catering, Live Counters & Tent Infrastructure',
      kicker: '03. Banquets & Live Kitchens',
      description:
        'Bhojan banquet menus, chaat & mocktail live counters, chilled dessert trolleys, and complete waterproof tent, pandal, and seating infrastructure.',
      icon: 'utensils',
      targetRoute: 'catering',
      ctaLabel: 'Explore Catering',
      visible: true,
      sortOrder: 2,
    },
    {
      id: 'fac-preorder',
      title: '24×7 Smart Online Pre-Ordering & Exhibition Pass Access',
      kicker: '04. Digital Convenience',
      description:
        'Reserve cakes and party trays even after closing hours with Morning Pre-Order online checkout, live 25-minute edits, and QR-verified Food Exhibition passes.',
      icon: 'ticket',
      targetRoute: 'food-exhibition',
      ctaLabel: 'Exhibition Passes',
      visible: true,
      sortOrder: 3,
    },
  ],
  leaders: [
    {
      id: 'ldr-founder',
      name: 'Prabhat Kumar Jaiswal',
      roleTitle: 'Founder & Managing Director',
      badgeTag: 'Managing Director',
      category: 'director',
      bio: 'Visionary hospitality entrepreneur behind One More Scoop, pioneering artisanal eggless desserts and turnkey event execution across Renukoot and Sonbhadra.',
      quote: 'Great hospitality is felt before the first bite and remembered long after the lights dim.',
      photoUrl: founderPortraitImg,
      visible: true,
      sortOrder: 0,
    },
    {
      id: 'ldr-creative',
      name: 'Ananya Verma',
      roleTitle: 'Director of Culinary & Design',
      badgeTag: 'Creative Director',
      category: 'director',
      bio: 'Leads bespoke cake architecture, seasonal gelato recipe R&D, and royal banquet styling with an eye for editorial elegance and pure vegetarian craft.',
      quote: 'Every celebration table deserves a signature visual centerpiece and unforgettable flavor.',
      photoUrl: culinaryPortraitImg,
      visible: true,
      sortOrder: 1,
    },
    {
      id: 'ldr-patron',
      name: 'Shri Rajeshwar Singh',
      roleTitle: 'Chief Patron & Community Advisor',
      badgeTag: 'Chief Patron',
      category: 'patron',
      bio: 'Senior civic patron and longtime champion of local culinary entrepreneurship, mentoring regional hospitality standards and annual food exhibitions.',
      quote: 'Proud to witness a homegrown Renukoot brand setting metropolitan benchmarks in quality.',
      photoUrl: patronPortraitImg,
      visible: true,
      sortOrder: 2,
    },
  ],
  jobs: [
    {
      id: 'job-gelato-chef',
      title: 'Chef / Gelato Artist',
      department: 'Culinary & Bakery',
      location: 'Renukoot Flagship (Hindalco Mall)',
      employmentType: 'Full-Time',
      shiftTiming: '10:30 AM – 8:30 PM (Rotating Weekly Off)',
      salaryRange: '₹18,000 – ₹28,000 / month',
      skills: ['Eggless Baking', 'Gelato Churning', 'Hygiene Standards', 'Cake Finishing'],
      summary:
        'Craft daily artisanal gelato batches, Belgian waffles, and bespoke celebration cakes while maintaining spotless FSSAI kitchen hygiene.',
      active: true,
      sortOrder: 0,
    },
    {
      id: 'job-event-coord',
      title: 'Event Coordinator',
      department: 'Weddings & Catering',
      location: 'Renukoot & Sonbhadra Sites',
      employmentType: 'Full-Time',
      shiftTiming: 'Flexible Event Shifts',
      salaryRange: '₹20,000 – ₹32,000 / month + Incentives',
      skills: ['Client Hospitality', 'Vendor Coordination', 'Timeline Planning', 'WhatsApp Ops'],
      summary:
        'Coordinate wedding decor, banquet setups, vendor arrivals, and live dessert counter execution from booking confirmation to event close.',
      active: true,
      sortOrder: 1,
    },
    {
      id: 'job-pos-cashier',
      title: 'POS Cashier & Guest Host',
      department: 'Retail Operations',
      location: 'Renukoot Flagship (Hindalco Mall)',
      employmentType: 'Full-Time / Part-Time',
      shiftTiming: 'Morning or Evening Shift',
      salaryRange: '₹12,000 – ₹18,000 / month',
      skills: ['Billing & UPI', 'Warm Communication', 'Pre-Order Calls', 'Stock Logs'],
      summary:
        'Manage walk-in POS billing, morning pre-order confirmation calls, online order dispatch coordination, and warm front-desk guest care.',
      active: true,
      sortOrder: 2,
    },
    {
      id: 'job-catering-sup',
      title: 'Catering & Banquet Supervisor',
      department: 'Banquet Operations',
      location: 'Renukoot / Singrauli / Robertsganj',
      employmentType: 'Full-Time',
      shiftTiming: 'Event-Driven Schedules',
      salaryRange: '₹22,000 – ₹35,000 / month',
      skills: ['Team Leadership', 'Live Counter Setup', 'Quality Audit', 'Inventory Control'],
      summary:
        'Supervise service captains, live food counters, tent/pandal layout coordination, and guest satisfaction at weddings and corporate galas.',
      active: true,
      sortOrder: 3,
    },
  ],
};

function sanitizeAssetUrl(url: unknown): string {
  const value = String(url ?? '').trim();
  if (!value) return '';
  if (value.startsWith('data:') && value.length > MAX_INLINE_BASE64_BYTES) {
    throw new Error(
      'Inline Base64 media over 20 KB is blocked. Please upload through Cloud Media instead.'
    );
  }
  return value;
}

function assertNoLargeBase64InProfile(docData: CompanyProfileDoc): void {
  sanitizeAssetUrl(docData.heroBannerUrl);
  docData.facilities.forEach((f) => sanitizeAssetUrl(f.imageUrl));
  docData.leaders.forEach((l) => sanitizeAssetUrl(l.photoUrl));
}

function readCachedCompanyProfile(): CompanyProfileDoc | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(LOCAL_COMPANY_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CompanyProfileDoc>;
    if (!parsed || typeof parsed !== 'object') return null;
    return mergeCompanyProfile(parsed);
  } catch {
    return null;
  }
}

function writeCachedCompanyProfile(profile: CompanyProfileDoc): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(LOCAL_COMPANY_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}

export function mergeCompanyProfile(
  raw?: Partial<CompanyProfileDoc> | null
): CompanyProfileDoc {
  if (!raw || typeof raw !== 'object') return DEFAULT_COMPANY_PROFILE;
  return {
    ...DEFAULT_COMPANY_PROFILE,
    ...raw,
    heroBannerUrl:
      typeof raw.heroBannerUrl === 'string' && raw.heroBannerUrl.trim()
        ? raw.heroBannerUrl
        : DEFAULT_COMPANY_PROFILE.heroBannerUrl,
    trustStats:
      Array.isArray(raw.trustStats) && raw.trustStats.length > 0
        ? raw.trustStats
        : DEFAULT_COMPANY_PROFILE.trustStats,
    facilities:
      Array.isArray(raw.facilities) && raw.facilities.length > 0
        ? raw.facilities.slice().sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        : DEFAULT_COMPANY_PROFILE.facilities,
    leaders:
      Array.isArray(raw.leaders) && raw.leaders.length > 0
        ? raw.leaders.slice().sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        : DEFAULT_COMPANY_PROFILE.leaders,
    jobs:
      Array.isArray(raw.jobs)
        ? raw.jobs.slice().sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        : DEFAULT_COMPANY_PROFILE.jobs,
  };
}

export function getInitialCompanyProfile(): CompanyProfileDoc {
  return readCachedCompanyProfile() ?? DEFAULT_COMPANY_PROFILE;
}

export function subscribeCompanyProfile(
  onUpdate: (profile: CompanyProfileDoc) => void
): () => void {
  const ref = doc(db, 'workspaceModules', 'companyProfile');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(getInitialCompanyProfile());
        return;
      }
      const data = snap.data() as { payload?: Partial<CompanyProfileDoc> };
      const merged = mergeCompanyProfile(data?.payload);
      writeCachedCompanyProfile(merged);
      onUpdate(merged);
    },
    (error) => {
      // Fall back gracefully to cached/default if rules aren't published yet
      console.warn('Company profile listener fallback:', error?.message || error);
      onUpdate(getInitialCompanyProfile());
    }
  );
}

export async function saveCompanyProfile(
  nextProfile: CompanyProfileDoc,
  updatedBy = 'Admin'
): Promise<CompanyProfileDoc> {
  assertNoLargeBase64InProfile(nextProfile);
  const stamped: CompanyProfileDoc = {
    ...nextProfile,
    updatedAtIso: new Date().toISOString(),
    updatedBy,
  };
  try {
    await setDoc(doc(db, 'workspaceModules', 'companyProfile'), {
      payload: stamped,
      updatedAtIso: stamped.updatedAtIso,
      updatedBy,
    });
    writeCachedCompanyProfile(stamped);
    return stamped;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, COMPANY_PROFILE_DOC_PATH);
    throw error;
  }
}

export async function submitJobApplication(input: {
  fullName: string;
  phone: string;
  email?: string;
  roleId?: string;
  roleTitle: string;
  experience: string;
  city: string;
  coverNote?: string;
  resumeUrl?: string;
  resumeFileName?: string;
  resumeMimeType?: string;
}): Promise<JobApplicationDoc> {
  const cleanResumeUrl = input.resumeUrl ? sanitizeAssetUrl(input.resumeUrl) : undefined;
  const nowIso = new Date().toISOString();
  const id = `app-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  const payload: JobApplicationDoc = {
    id,
    fullName: input.fullName.trim().slice(0, 120),
    phone: input.phone.trim().slice(0, 24),
    ...(input.email?.trim() ? { email: input.email.trim().slice(0, 160) } : {}),
    ...(input.roleId?.trim() ? { roleId: input.roleId.trim().slice(0, 80) } : {}),
    roleTitle: input.roleTitle.trim().slice(0, 120),
    experience: input.experience.trim().slice(0, 80),
    city: input.city.trim().slice(0, 80),
    ...(input.coverNote?.trim() ? { coverNote: input.coverNote.trim().slice(0, 1000) } : {}),
    ...(cleanResumeUrl ? { resumeUrl: cleanResumeUrl } : {}),
    ...(input.resumeFileName?.trim()
      ? { resumeFileName: input.resumeFileName.trim().slice(0, 160) }
      : {}),
    ...(input.resumeMimeType?.trim()
      ? { resumeMimeType: input.resumeMimeType.trim().slice(0, 120) }
      : {}),
    status: 'New',
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  try {
    await setDoc(doc(db, JOB_APPLICATIONS_COLLECTION, id), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${JOB_APPLICATIONS_COLLECTION}/${id}`);
    throw error;
  }
}

export function subscribeJobApplications(
  onUpdate: (items: JobApplicationDoc[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, JOB_APPLICATIONS_COLLECTION),
    orderBy('createdAtIso', 'desc'),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows: JobApplicationDoc[] = snap.docs.map((d) => {
        const data = d.data() as Partial<JobApplicationDoc>;
        return {
          id: data.id || d.id,
          fullName: data.fullName || 'Candidate',
          phone: data.phone || '',
          email: data.email,
          roleId: data.roleId,
          roleTitle: data.roleTitle || 'General Role',
          experience: data.experience || 'Fresher',
          city: data.city || 'Renukoot',
          coverNote: data.coverNote,
          resumeUrl: data.resumeUrl,
          resumeFileName: data.resumeFileName,
          resumeMimeType: data.resumeMimeType,
          status: data.status || 'New',
          adminNotes: data.adminNotes,
          createdAtIso: data.createdAtIso || new Date().toISOString(),
          updatedAtIso: data.updatedAtIso || data.createdAtIso || new Date().toISOString(),
        };
      });
      onUpdate(rows);
    },
    (error) => {
      console.warn('Job applications listener error:', error?.message || error);
      onError?.(error);
    }
  );
}

export async function updateJobApplicationStatus(
  id: string,
  status: JobApplicationStatus,
  adminNotes?: string
): Promise<void> {
  try {
    const patch: Record<string, unknown> = {
      status,
      updatedAtIso: new Date().toISOString(),
    };
    if (adminNotes !== undefined) {
      patch.adminNotes = adminNotes.trim().slice(0, 1000);
    }
    await updateDoc(doc(db, JOB_APPLICATIONS_COLLECTION, id), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${JOB_APPLICATIONS_COLLECTION}/${id}`);
    throw error;
  }
}

export async function deleteJobApplication(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, JOB_APPLICATIONS_COLLECTION, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${JOB_APPLICATIONS_COLLECTION}/${id}`);
    throw error;
  }
}

async function resolveActiveAdminCloudProvider(): Promise<CloudStorageProviderId> {
  const status = await fetchCloudProviderStatus();
  const configured = status.providers.filter((p) => p.configured);
  const preferredOrder: CloudStorageProviderId[] = [
    'imagekit',
    'cloudinary',
    'cloudflare-r2',
    'google-bucket',
  ];
  for (const id of preferredOrder) {
    if (configured.some((p) => p.id === id)) return id;
  }
  throw new Error(
    'No cloud storage provider (ImageKit / Cloudinary / R2) is configured. Configure one in Firewall & API Vault first.'
  );
}

/**
 * Admin upload helper for Company Profile Studio.
 * Routes strictly through smartCloudUpload with auto-folder `Company Profile Studio`
 * and semantic filename renaming (Zero-Base64 compliant).
 */
export async function uploadCompanyStudioMedia(params: {
  file: File;
  itemTitle: string;
  forceFreshUpload?: boolean;
  onProgress?: (percent: number, stageLabel: string) => void;
}): Promise<{ publicUrl: string; fileName: string; provider: string }> {
  const provider = await resolveActiveAdminCloudProvider();
  const result = await smartCloudUpload(params.file, {
    provider,
    category: 'general',
    sectionTitle: COMPANY_PROFILE_CLOUD_FOLDER,
    itemTitle: params.itemTitle,
    forceFreshUpload: params.forceFreshUpload ?? true,
    onProgress: params.onProgress,
  });
  return {
    publicUrl: result.publicUrl,
    fileName: result.cloudFileName || params.file.name,
    provider: result.provider,
  };
}

/**
 * Public candidate resume/photo upload helper.
 * Uses smartCloudUpload when signed in as Admin/Staff, or our dedicated tightly scoped
 * `/api/careers/sign-upload` endpoint (<= 5 MB PDF/JPG/PNG/WEBP) for public applicants.
 * Zero Base64 ever enters Firestore.
 */
export async function uploadCandidateResumeFile(params: {
  file: File;
  candidateName: string;
  roleTitle: string;
  onProgress?: (percent: number, label: string) => void;
}): Promise<{ publicUrl: string; fileName: string; mimeType: string }> {
  const allowedMimes = new Set([
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
  ]);
  const mimeType = params.file.type || '';
  if (!allowedMimes.has(mimeType)) {
    throw new Error('Please upload a PDF, JPG, PNG, or WEBP resume/photo.');
  }
  const MAX_RESUME_BYTES = 5 * 1024 * 1024;
  if (params.file.size <= 0 || params.file.size > MAX_RESUME_BYTES) {
    throw new Error('Resume file must be smaller than 5 MB.');
  }

  params.onProgress?.(15, 'Requesting secure upload slot...');
  const signRes = await fetch('/api/careers/sign-upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: `${params.candidateName || 'candidate'}-${params.roleTitle || 'role'}-${params.file.name}`,
      mimeType,
      fileSizeBytes: params.file.size,
    }),
  });
  const signed = (await signRes.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    provider?: 'imagekit' | 'cloudinary';
    uploadUrl?: string;
    fields?: Record<string, string>;
    fileName?: string;
  };
  if (!signRes.ok || !signed.ok || !signed.uploadUrl || !signed.fields) {
    // Graceful fallback to smartCloudUpload if the user is an authenticated Admin/Staff
    try {
      const adminUpload = await uploadCompanyStudioMedia({
        file: params.file,
        itemTitle: `${params.candidateName}-${params.roleTitle}-resume`,
        onProgress: params.onProgress,
      });
      return {
        publicUrl: adminUpload.publicUrl,
        fileName: adminUpload.fileName,
        mimeType,
      };
    } catch {
      throw new Error(
        signed.error ||
          'Cloud upload service is temporarily unavailable. You can still submit your application without an attachment or share your CV on WhatsApp.'
      );
    }
  }

  params.onProgress?.(45, 'Uploading resume to secure cloud...');
  const fd = new FormData();
  Object.entries(signed.fields).forEach(([k, v]) => fd.append(k, v));
  fd.append('file', params.file);

  const uploadRes = await fetch(signed.uploadUrl, { method: 'POST', body: fd });
  const parsed = (await uploadRes.json().catch(() => ({}))) as Record<string, unknown>;
  if (!uploadRes.ok) {
    const errMsg =
      (parsed?.error as { message?: string } | undefined)?.message ||
      (typeof parsed?.message === 'string' ? parsed.message : '') ||
      'Resume upload failed. Please try again.';
    throw new Error(errMsg);
  }

  const publicUrl =
    signed.provider === 'cloudinary'
      ? String(parsed.secure_url || '')
      : String(parsed.url || '');
  if (!publicUrl.startsWith('https://')) {
    throw new Error('Cloud storage did not return a valid HTTPS URL for the resume.');
  }

  params.onProgress?.(100, 'Resume uploaded');
  return {
    publicUrl,
    fileName: signed.fileName || params.file.name,
    mimeType,
  };
}
