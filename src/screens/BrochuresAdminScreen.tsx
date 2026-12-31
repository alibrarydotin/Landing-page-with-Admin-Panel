import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  CloudUpload,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { EpubBookReader } from '../components/brochures/EpubBookReader';
import { IssuuFlipbookReader } from '../components/brochures/IssuuFlipbookReader';
import { StudioVideoHotspotDesigner } from '../components/brochures/StudioVideoHotspotDesigner';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import { FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID } from '../firebase';
import {
  deleteBrochureRecord,
  listAllBrochuresAdmin,
  quickUpdateBrochureFields,
  saveBrochureRecord,
} from '../services/brochureService';
import {
  BROCHURE_CATEGORIES,
  type BrochureAccessType,
  type BrochureFormDraft,
  type BrochureRecord,
  type BrochureStorageProvider,
  getBrochureFileFormat,
  getBrochureProviderLabel,
  getEffectiveAccessType,
  isDynamicWatermarkActive,
  toCloudRouterProvider,
} from '../types/brochure';
import { formatPageSetSummary, parsePageRanges } from '../utils/brochureAccess';
import { analyzeBrochureEpubFile, isEpubFile } from '../utils/brochureEpubHelper';
import {
  analyzeBrochurePdfFile,
  compressCoverImageFile,
} from '../utils/brochurePdfHelper';
import {
  type CloudProviderStatus,
  fetchCloudProviderStatus,
  formatFileBytes,
  uploadFileToCloudProvider,
} from '../utils/cloudMediaRouter';
import {
  autoLinearizePdfFile,
  MAX_AUTO_LINEARIZE_BYTES,
} from '../utils/pdfLinearizer';

const QPDF_LINEARIZE_CMD = 'qpdf --linearize input.pdf output.pdf';
const CLOUDINARY_FREE_MAX_BYTES = 10 * 1024 * 1024;
const ERROR_AUTO_DISMISS_MS = 8000;
const BROCHURES_RULE_SNIPPET = `match /brochures/{brochureId} {
  allow read: if true;
  allow write: if request.auth != null;
}`;
const FIREBASE_RULES_CONSOLE_URL = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIRESTORE_DATABASE_ID}/rules`;

const STORAGE_TARGETS: Array<{ id: BrochureStorageProvider; label: string; hint: string }> = [
  {
    id: 'cloudinary',
    label: 'Cloudinary (Default Active)',
    hint: 'CORS & HTTP Byte-Range friendly for fast PDF streaming',
  },
  { id: 'imagekit', label: 'ImageKit', hint: 'Pre-wired alternate cloud CDN' },
  { id: 'r2', label: 'Cloudflare R2', hint: 'Pre-wired zero-egress S3-compatible bucket' },
  { id: 'gcs', label: 'Google Cloud Bucket (Optional)', hint: 'Optional manual bucket storage' },
];

type LinearizationState =
  | 'idle'
  | 'checking'
  | 'optimizing'
  | 'linearized'
  | 'auto-linearized'
  | 'unlinearized-large'
  | 'unlinearized-fallback';

function createEmptyDraft(): BrochureFormDraft {
  return {
    title: '',
    subtitle: '',
    author: '',
    description: '',
    category: 'Corporate',
    published: true,
    featured: false,
    fileFormat: 'pdf',
    fileUrl: '',
    fileName: '',
    fileSizeBytes: 0,
    storageProvider: 'cloudinary',
    providerFileId: '',
    resourceType: 'raw',
    totalPages: 1,
    isLinearized: false,
    coverThumbnailUrl: '',
    accessType: 'FREE',
    allowDownload: false,
    freePreviewRanges: '',
    blurTeaserPages: '',
    hardLockAfterPage: 0,
    allowAccessibleView: true,
    watermarkEnabled: false,
    dynamicWatermark: false,
    videoHotspots: [],
  };
}

function recordToDraft(record: BrochureRecord): BrochureFormDraft {
  const accessType = getEffectiveAccessType(record);
  const wm = isDynamicWatermarkActive(record);
  const fileFormat = getBrochureFileFormat(record);
  return {
    id: record.id,
    title: record.title,
    subtitle: record.subtitle || '',
    author: record.author || '',
    description: record.description || '',
    category: record.category || 'Corporate',
    published: Boolean(record.published),
    featured: Boolean(record.featured),
    fileFormat,
    fileUrl: record.fileUrl,
    fileName: record.fileName || '',
    fileSizeBytes: record.fileSizeBytes || 0,
    storageProvider: record.storageProvider || 'cloudinary',
    providerFileId: record.providerFileId || '',
    resourceType: record.resourceType || 'raw',
    totalPages: record.totalPages || 1,
    isLinearized: fileFormat === 'epub' ? true : Boolean(record.isLinearized),
    coverThumbnailUrl: record.coverThumbnailUrl || '',
    accessType,
    allowDownload: accessType === 'FREE' ? Boolean(record.allowDownload) : false,
    freePreviewRanges: record.freePreviewRanges || '',
    blurTeaserPages: record.blurTeaserPages || '',
    hardLockAfterPage: record.hardLockAfterPage || 0,
    allowAccessibleView: record.allowAccessibleView !== false,
    watermarkEnabled: wm,
    dynamicWatermark: wm,
    videoHotspots: Array.isArray(record.videoHotspots) ? record.videoHotspots : [],
  };
}

function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}

function isSupportedBookFile(file: File): boolean {
  return isPdfFile(file) || isEpubFile(file);
}

function BrochureCoverThumb({
  title,
  category,
  coverUrl,
  size = 'sm',
}: {
  title: string;
  category: string;
  coverUrl?: string;
  size?: 'sm' | 'md';
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [coverUrl]);

  const showImage = Boolean(coverUrl && !failed);
  const dims = size === 'sm' ? 'w-16 h-[84px]' : 'w-28 h-[150px]';

  return (
    <div
      className={`${dims} relative overflow-hidden shrink-0 bg-[#2b2623] text-[#fbf9f5] shadow-[2px_4px_12px_rgba(28,25,23,0.18)] border border-black/10`}
    >
      {showImage ? (
        <img
          src={coverUrl}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full p-2 flex flex-col justify-between bg-gradient-to-br from-[#352c27] to-[#1c1917]">
          <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-[#d6cfc2] truncate">
            {category}
          </span>
          <span className="font-display text-[10px] leading-tight line-clamp-3">
            {title || 'Untitled'}
          </span>
        </div>
      )}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-r from-black/35 via-white/15 to-transparent pointer-events-none"
      />
    </div>
  );
}

export function BrochuresAdminScreen() {
  const { showToast } = useOms();
  const { firebaseUser } = useAuth();
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const emptyDropInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const [brochures, setBrochures] = useState<BrochureRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [busyRowId, setBusyRowId] = useState<string | null>(null);

  const [providerStatuses, setProviderStatuses] = useState<CloudProviderStatus[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<BrochureRecord | null>(null);
  const [draft, setDraft] = useState<BrochureFormDraft>(() => createEmptyDraft());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Drag & Drop states
  const [emptyDragActive, setEmptyDragActive] = useState(false);
  const [modalDragActive, setModalDragActive] = useState(false);

  // Inspection & In-Browser Auto-Linearization states
  const [inspectingPdf, setInspectingPdf] = useState(false);
  const [titleSourceNote, setTitleSourceNote] = useState<'metadata' | 'filename' | null>(null);
  const [linearizationState, setLinearizationState] = useState<LinearizationState>('idle');
  const [optimizationStatus, setOptimizationStatus] = useState('');
  const [linearizationError, setLinearizationError] = useState<string | null>(null);
  const [pendingUploadFile, setPendingUploadFile] = useState<File | null>(null);
  const [allowUnlinearizedProceed, setAllowUnlinearizedProceed] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [copiedRule, setCopiedRule] = useState(false);

  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadStage, setUploadStage] = useState('');
  const [analyzingCover, setAnalyzingCover] = useState(false);

  const [previewBrochure, setPreviewBrochure] = useState<BrochureRecord | null>(null);
  const [previewInitialPage, setPreviewInitialPage] = useState<number>(1);
  const [pendingDelete, setPendingDelete] = useState<BrochureRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setFormError(null);
    try {
      const [rows, statusResp] = await Promise.all([
        listAllBrochuresAdmin(),
        fetchCloudProviderStatus(),
      ]);
      setBrochures(rows);
      if (statusResp.ok) {
        setProviderStatuses(statusResp.providers);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setLoadError(
        msg.toLowerCase().includes('permission')
          ? 'Firestore denied access to /brochures. Please publish the updated firestore.rules in Firebase Console or CLI.'
          : msg
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Auto-dismiss error banners after 8 seconds so the admin never has to reload the browser
  useEffect(() => {
    if (!formError) return;
    const timer = window.setTimeout(() => setFormError(null), ERROR_AUTO_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [formError]);

  useEffect(() => {
    if (!loadError) return;
    const timer = window.setTimeout(() => setLoadError(null), ERROR_AUTO_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [loadError]);

  const categories = useMemo(() => {
    const set = new Set<string>(['All', ...BROCHURE_CATEGORIES]);
    brochures.forEach((b) => {
      if (b.category) set.add(b.category);
    });
    return Array.from(set);
  }, [brochures]);

  const filteredBrochures = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return brochures.filter((b) => {
      const matchCat = categoryFilter === 'All' || b.category === categoryFilter;
      if (!matchCat) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        (b.subtitle || '').toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q) ||
        getBrochureProviderLabel(b.storageProvider).toLowerCase().includes(q)
      );
    });
  }, [brochures, searchQuery, categoryFilter]);

  const selectedProviderMeta = useMemo(() => {
    const mappedId = toCloudRouterProvider(draft.storageProvider);
    return providerStatuses.find((p) => p.id === mappedId) || null;
  }, [providerStatuses, draft.storageProvider]);

  const parsedFreeSummary = useMemo(
    () => formatPageSetSummary(parsePageRanges(draft.freePreviewRanges, draft.totalPages || 2000)),
    [draft.freePreviewRanges, draft.totalPages]
  );

  const parsedBlurSummary = useMemo(
    () => formatPageSetSummary(parsePageRanges(draft.blurTeaserPages, draft.totalPages || 2000)),
    [draft.blurTeaserPages, draft.totalPages]
  );

  const resetUploadState = () => {
    setFormError(null);
    setUploadPercent(0);
    setUploadStage('');
    setPendingUploadFile(null);
    setAllowUnlinearizedProceed(false);
    setCopiedCmd(false);
    setTitleSourceNote(null);
    setInspectingPdf(false);
    setOptimizationStatus('');
    setLinearizationError(null);
  };

  const closeModal = () => {
    setModalOpen(false);
    resetUploadState();
  };

  const openCreateModal = () => {
    setEditingRecord(null);
    setDraft(createEmptyDraft());
    setLinearizationState('idle');
    resetUploadState();
    setModalOpen(true);
  };

  const openEditModal = (record: BrochureRecord) => {
    setEditingRecord(record);
    setDraft(recordToDraft(record));
    setLinearizationState(record.isLinearized ? 'linearized' : 'unlinearized-fallback');
    resetUploadState();
    setModalOpen(true);
  };

  const copyQpdfCommand = async () => {
    try {
      await navigator.clipboard.writeText(QPDF_LINEARIZE_CMD);
      setCopiedCmd(true);
      showToast?.('Copied qpdf linearization command.');
      window.setTimeout(() => setCopiedCmd(false), 2200);
    } catch {
      showToast?.('Could not copy automatically. Please copy the command manually.');
    }
  };

  const copyBrochureRule = async () => {
    try {
      await navigator.clipboard.writeText(BROCHURES_RULE_SNIPPET);
      setCopiedRule(true);
      showToast?.('Copied /brochures Firestore rule.');
      window.setTimeout(() => setCopiedRule(false), 2200);
    } catch {
      showToast?.('Could not copy automatically. Please copy from firestore.rules.');
    }
  };

  const uploadPdfToCloud = async (
    file: File,
    meta: {
      totalPages: number;
      coverThumbnailUrl: string;
      isLinearized: boolean;
      storageProvider: BrochureStorageProvider;
    }
  ) => {
    setFormError(null);

    // Upfront client-side Cloudinary 10 MB free-tier guard so page state never locks
    if (meta.storageProvider === 'cloudinary' && file.size > CLOUDINARY_FREE_MAX_BYTES) {
      setFormError(
        "File exceeds Cloudinary's 10 MB free limit — please compress it or switch provider to Cloudflare R2 / Google Bucket."
      );
      return;
    }

    setUploadingPdf(true);
    setUploadPercent(8);
    setUploadStage(`Uploading PDF to ${getBrochureProviderLabel(meta.storageProvider)}…`);

    try {
      const routerProvider = toCloudRouterProvider(meta.storageProvider);
      const uploaded = await uploadFileToCloudProvider(file, {
        provider: routerProvider,
        category: 'brochures-pdf',
        sectionTitle: 'Company Brochures & Library',
        itemTitle: draft.title.trim() || file.name.replace(/\.[^.]+$/, ''),
        onProgress: (pct, stageLabel) => {
          setUploadPercent(pct);
          setUploadStage(stageLabel);
        },
      });

      setDraft((prev) => ({
        ...prev,
        fileUrl: uploaded.publicUrl,
        providerFileId: uploaded.providerFileId,
        resourceType: uploaded.resourceType || 'raw',
        fileSizeBytes: uploaded.sizeBytes || file.size,
        totalPages: meta.totalPages,
        isLinearized: meta.isLinearized,
        coverThumbnailUrl: meta.coverThumbnailUrl || prev.coverThumbnailUrl,
      }));

      setPendingUploadFile(null);
      showToast?.(
        `Uploaded to ${getBrochureProviderLabel(meta.storageProvider)} (${meta.totalPages} pages${
          meta.isLinearized ? ', Fast Web View' : ''
        })`
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'PDF upload failed.');
    } finally {
      setUploadingPdf(false);
    }
  };

  /**
   * Inspects dropped/selected PDF via pdfjs-dist (Title, numPages, Cover, /Linearized).
   * If unlinearized and <= 150 MB, automatically runs in-browser qpdf-wasm linearization,
   * replaces the upload buffer, re-verifies /Linearized, and unlocks Upload immediately.
   */
  const inspectAndPreparePdfFile = async (
    file: File,
    targetProvider?: BrochureStorageProvider
  ) => {
    if (!isSupportedBookFile(file)) {
      setFormError('Please drop or select a valid PDF (.pdf) or EPUB (.epub) eBook.');
      return;
    }

    const activeProvider = targetProvider ?? draft.storageProvider;
    setFormError(null);
    setLinearizationError(null);
    setOptimizationStatus('');
    setPendingUploadFile(null);
    setAllowUnlinearizedProceed(false);
    setInspectingPdf(true);
    setLinearizationState('checking');
    setTitleSourceNote(null);

    if (isEpubFile(file)) {
      try {
        const epubInfo = await analyzeBrochureEpubFile(file);
        setTitleSourceNote(epubInfo.titleSource);
        setDraft((prev) => ({
          ...prev,
          fileFormat: 'epub',
          title: epubInfo.extractedTitle,
          author: epubInfo.author || prev.author,
          description: epubInfo.description || prev.description,
          fileName: file.name,
          fileSizeBytes: file.size,
          totalPages: epubInfo.chapterCount,
          isLinearized: true,
          coverThumbnailUrl: epubInfo.coverThumbnailUrl || prev.coverThumbnailUrl,
          storageProvider: activeProvider,
          fileUrl: '',
          providerFileId: '',
          videoHotspots: [],
        }));
        setInspectingPdf(false);
        setLinearizationState('linearized');
        setPendingUploadFile(file);
        showToast?.(`EPUB analyzed: "${epubInfo.extractedTitle}" (${epubInfo.chapterCount} chapters).`);
      } catch (err) {
        setInspectingPdf(false);
        setLinearizationState('idle');
        setFormError(
          err instanceof Error
            ? `Could not inspect EPUB: ${err.message}`
            : 'Could not read the selected EPUB file.'
        );
      }
      return;
    }

    try {
      const analysis = await analyzeBrochurePdfFile(file);
      setTitleSourceNote(analysis.titleSource);

      setDraft((prev) => ({
        ...prev,
        fileFormat: 'pdf',
        title: analysis.extractedTitle,
        fileName: file.name,
        fileSizeBytes: file.size,
        totalPages: analysis.totalPages,
        isLinearized: analysis.isLinearized,
        coverThumbnailUrl: analysis.coverThumbnailUrl || prev.coverThumbnailUrl,
        storageProvider: activeProvider,
        fileUrl: '',
        providerFileId: '',
      }));

      setInspectingPdf(false);

      if (analysis.isLinearized) {
        setLinearizationState('linearized');
        setPendingUploadFile(file);
        return;
      }

      // Large file fallback (> 150 MB)
      if (file.size > MAX_AUTO_LINEARIZE_BYTES) {
        setLinearizationState('unlinearized-large');
        setPendingUploadFile(file);
        return;
      }

      // Auto-linearize inside the browser using @neslinesli93/qpdf-wasm
      setLinearizationState('optimizing');
      setOptimizationStatus('Optimizing PDF for Fast Web View…');

      const result = await autoLinearizePdfFile(file, (msg) => {
        setOptimizationStatus(msg);
      });

      if (result.ok && result.verifiedLinearized) {
        setPendingUploadFile(result.file);
        setDraft((prev) => ({
          ...prev,
          fileSizeBytes: result.optimizedBytes,
          isLinearized: true,
        }));
        setLinearizationState('auto-linearized');
        setOptimizationStatus('');
        showToast?.('✓ Auto-Linearized PDF ready for Fast Web View streaming.');
      } else {
        setPendingUploadFile(file);
        setLinearizationError(result.ok ? 'Verification failed.' : result.error);
        setLinearizationState(
          !result.ok && result.reason === 'too-large'
            ? 'unlinearized-large'
            : 'unlinearized-fallback'
        );
        setOptimizationStatus('');
      }
    } catch (err) {
      setInspectingPdf(false);
      setOptimizationStatus('');
      setLinearizationState('idle');
      setFormError(
        err instanceof Error
          ? `Could not inspect PDF: ${err.message}`
          : 'Could not read the selected PDF file.'
      );
    }
  };

  const handleEmptyStateDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setEmptyDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!isSupportedBookFile(file)) {
      showToast?.('Only .pdf and .epub files can be dropped here.');
      return;
    }
    openCreateModal();
    await inspectAndPreparePdfFile(file, 'cloudinary');
  };

  const handleEmptyStateBrowse = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isSupportedBookFile(file)) {
      showToast?.('Please select a valid .pdf or .epub file.');
      return;
    }
    openCreateModal();
    await inspectAndPreparePdfFile(file, 'cloudinary');
  };

  const handleModalDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setModalDragActive(false);
    if (uploadingPdf || inspectingPdf || linearizationState === 'optimizing') return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await inspectAndPreparePdfFile(file);
  };

  const handleSelectPdfFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await inspectAndPreparePdfFile(file);
  };

  const handleSelectCustomCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAnalyzingCover(true);
    setFormError(null);
    try {
      const dataUrl = await compressCoverImageFile(file);
      setDraft((prev) => ({ ...prev, coverThumbnailUrl: dataUrl }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not process cover image.');
    } finally {
      setAnalyzingCover(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!draft.title.trim()) {
      setFormError('Please enter a brochure title.');
      return;
    }
    if (!draft.fileUrl.trim()) {
      setFormError(
        pendingUploadFile
          ? `Click "Upload to ${getBrochureProviderLabel(draft.storageProvider)}" before saving.`
          : 'Please drop or upload a PDF brochure before saving.'
      );
      return;
    }

    setSaving(true);
    try {
      const saved = await saveBrochureRecord(draft, editingRecord);
      setBrochures((prev) => {
        const exists = prev.some((r) => r.id === saved.id);
        const next = exists ? prev.map((r) => (r.id === saved.id ? saved : r)) : [saved, ...prev];
        return next.sort((a, b) =>
          String(b.updatedAtIso || '').localeCompare(String(a.updatedAtIso || ''))
        );
      });
      setModalOpen(false);
      showToast?.(editingRecord ? 'Brochure updated.' : 'Brochure saved to library.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setFormError(
        msg.toLowerCase().includes('permission')
          ? 'Firestore denied this write. Publish updated firestore.rules in Firebase Console / CLI and retry.'
          : msg
      );
    } finally {
      setSaving(false);
    }
  };

  const handleQuickToggleAccess = async (item: BrochureRecord) => {
    const current = getEffectiveAccessType(item);
    const next: BrochureAccessType = current === 'FREE' ? 'PAID' : 'FREE';
    setBusyRowId(item.id);
    try {
      const meta = await quickUpdateBrochureFields(item.id, {
        accessType: next,
        ...(next === 'PAID' ? { dynamicWatermark: true, watermarkEnabled: true } : {}),
      });
      setBrochures((prev) =>
        prev.map((row) =>
          row.id === item.id
            ? {
                ...row,
                accessType: next,
                allowDownload: next === 'PAID' ? false : row.allowDownload,
                dynamicWatermark: next === 'PAID' ? true : row.dynamicWatermark,
                watermarkEnabled: next === 'PAID' ? true : row.watermarkEnabled,
                ...meta,
              }
            : row
        )
      );
      showToast?.(`"${item.title}" switched to ${next === 'PAID' ? 'PAID (Protected)' : 'FREE'}.`);
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Unable to update access tier.');
    } finally {
      setBusyRowId(null);
    }
  };

  const handleQuickTogglePublished = async (item: BrochureRecord) => {
    const nextPublished = !item.published;
    setBusyRowId(item.id);
    try {
      const meta = await quickUpdateBrochureFields(item.id, { published: nextPublished });
      setBrochures((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...row, published: nextPublished, ...meta } : row
        )
      );
      showToast?.(`"${item.title}" is now ${nextPublished ? 'Live' : 'Draft'}.`);
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Unable to update status.');
    } finally {
      setBusyRowId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteBrochureRecord(pendingDelete.id);
      setBrochures((prev) => prev.filter((r) => r.id !== pendingDelete.id));
      showToast?.(`Removed "${pendingDelete.title}".`);
      setPendingDelete(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast?.(msg);
    } finally {
      setDeleting(false);
    }
  };

  const liveCount = brochures.filter((b) => b.published).length;
  const paidCount = brochures.filter((b) => getEffectiveAccessType(b) === 'PAID').length;
  const epubCount = brochures.filter((b) => getBrochureFileFormat(b) === 'epub').length;
  const hasPreviewInfo = Boolean(draft.fileName || draft.coverThumbnailUrl || draft.fileUrl);
  const isOptimizing = linearizationState === 'optimizing';
  const isReadyToUploadVerified =
    Boolean(pendingUploadFile) &&
    !draft.fileUrl &&
    (linearizationState === 'linearized' || linearizationState === 'auto-linearized');
  const needsOverrideToUpload =
    Boolean(pendingUploadFile) &&
    !draft.fileUrl &&
    (linearizationState === 'unlinearized-large' || linearizationState === 'unlinearized-fallback');

  const openDraftReaderPreview = (pageNumber = 1) => {
    setPreviewInitialPage(Math.max(1, pageNumber || 1));
    setPreviewBrochure({
      ...(draft as unknown as BrochureRecord),
      id: editingRecord?.id || draft.id || (draft.fileFormat === 'epub' ? 'preview-epub' : 'preview-pdf'),
      fileFormat: draft.fileFormat === 'epub' ? 'epub' : 'pdf',
      createdByUid: firebaseUser?.uid || 'admin',
      updatedByUid: firebaseUser?.uid || 'admin',
      createdAtIso: new Date().toISOString(),
      updatedAtIso: new Date().toISOString(),
    });
  };

  // Shared Reader Preview Overlay (rendered in BOTH Studio and Library views so preview works before Save & Publish)
  const readerPreviewModal = previewBrochure ? (
    getBrochureFileFormat(previewBrochure) === 'epub' ? (
      <EpubBookReader
        brochure={previewBrochure}
        localFile={modalOpen ? pendingUploadFile : null}
        initialPage={previewInitialPage}
        allowAdminBypass
        visitorLabel={firebaseUser?.email || firebaseUser?.uid || undefined}
        onClose={() => {
          setPreviewBrochure(null);
          setPreviewInitialPage(1);
        }}
      />
    ) : (
      <IssuuFlipbookReader
        brochure={previewBrochure}
        localFile={modalOpen ? pendingUploadFile : null}
        initialPage={previewInitialPage}
        allowAdminBypass
        visitorLabel={firebaseUser?.email || firebaseUser?.uid || undefined}
        onClose={() => {
          setPreviewBrochure(null);
          setPreviewInitialPage(1);
        }}
      />
    )
  ) : null;

  if (modalOpen) {
    return (
      <div className="min-h-screen bg-[#fbf9f5] -m-3 sm:-m-4 lg:-m-6 p-3 sm:p-4 lg:p-6 overflow-x-clip flex flex-col">
        <form onSubmit={handleSave} className="flex-1 flex flex-col max-w-[1600px] w-full mx-auto space-y-4 sm:space-y-5 min-w-0">
          {/* Full-Page Studio Top Action Bar */}
          <header className="sticky top-0 z-30 bg-[#fbf9f5]/95 backdrop-blur-sm border border-[#e5ded3] shadow-[0_6px_20px_-14px_rgba(28,25,23,0.3)] px-3 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
              <button
                type="button"
                onClick={closeModal}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 border border-[#d6cfc2] bg-white text-[#1c1917] text-xs font-medium hover:bg-[#f2eee7] cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Back to Library</span>
                <span className="sm:hidden">Back</span>
              </button>
              <div className="h-7 w-px bg-[#e5ded3] hidden sm:block shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[9px] sm:text-[10px] uppercase tracking-[0.14em] text-[#78716c] truncate">
                  Editorial Publishing &amp; Media Studio
                </p>
                <h1 className="font-display text-base sm:text-xl text-[#1c1917] leading-tight truncate">
                  {draft.title.trim() || (editingRecord ? 'Untitled Edition' : 'New Digital Publication')}
                </h1>
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-2.5 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-[#ece6dc] shrink-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className={`px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] border ${
                    draft.published
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-[#f4f1eb] border-[#d6cfc2] text-[#57534e]'
                  }`}
                >
                  {draft.published ? 'Live' : 'Draft'}
                </span>
                <span
                  className={`px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] border ${
                    draft.accessType === 'PAID'
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-white border-[#d6cfc2] text-[#57534e]'
                  }`}
                >
                  {draft.accessType}
                </span>
                <span className="hidden md:inline-flex px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] border border-[#e5ded3] bg-white text-[#57534e] tabular-nums">
                  {draft.videoHotspots.length} {draft.videoHotspots.length === 1 ? 'Video' : 'Videos'}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {(draft.fileUrl || pendingUploadFile) && (
                  <button
                    type="button"
                    onClick={() => openDraftReaderPreview(1)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#1c1917] bg-white text-[#1c1917] text-xs font-medium hover:bg-[#f2eee7] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">3D Flip Preview</span>
                    <span className="sm:hidden">Preview</span>
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving || uploadingPdf || inspectingPdf || isOptimizing}
                  className="px-4 sm:px-5 py-2 bg-[#1c1917] text-[#fbf9f5] text-xs font-medium hover:bg-[#322d29] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {saving
                    ? 'Saving…'
                    : editingRecord
                      ? 'Save Changes'
                      : draft.published
                        ? 'Save & Publish'
                        : 'Save Draft'}
                </button>
              </div>
            </div>
          </header>

          {formError && (
            <div
              role="alert"
              className="p-3.5 border border-[#fecdd3] bg-[#fff1f2] text-[#881337] text-xs flex flex-col sm:flex-row sm:items-start justify-between gap-2.5"
            >
              <div className="flex items-start gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="break-words">{formError}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-start">
                {formError.toLowerCase().includes('firestore.rules') && (
                  <>
                    <button
                      type="button"
                      onClick={copyBrochureRule}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-white border border-[#fda4af] text-[#881337] hover:bg-[#ffe4e6] cursor-pointer"
                    >
                      {copiedRule ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedRule ? 'Copied' : 'Copy Rule'}
                    </button>
                    <a
                      href={FIREBASE_RULES_CONSOLE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-[#881337] text-white hover:bg-[#9f1239]"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Open Rules
                    </a>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setFormError(null)}
                  aria-label="Dismiss error"
                  title="Dismiss"
                  className="w-6 h-6 flex items-center justify-center rounded-sm text-[#881337]/75 hover:text-[#881337] hover:bg-[#ffe4e6] cursor-pointer transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Two-Column Studio Workspace (Fully Mobile-Responsive) */}
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,480px)_minmax(0,1fr)] gap-4 sm:gap-6 items-start">
            {/* LEFT COLUMN: Settings, PDF/EPUB Upload & DRM Controls */}
            <div className="bg-white border border-[#d6cfc2] p-4 sm:p-5 space-y-6 min-w-0">
              {/* Section 1: Interactive Drag & Drop PDF/EPUB Zone + Cloud Router */}
              <section className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#e5ded3] pb-2">
                  <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#44403c]">
                    1 · Drop PDF / EPUB &amp; Cloud Router
                  </h3>
                  <div className="flex items-center gap-2 w-full sm:w-auto min-w-0">
                    <label
                      htmlFor="brochure-storage-provider"
                      className="text-[11px] text-[#78716c] whitespace-nowrap shrink-0"
                    >
                      Target:
                    </label>
                    <select
                      id="brochure-storage-provider"
                      value={draft.storageProvider}
                      onChange={(e) => {
                        setFormError(null);
                        setDraft((prev) => ({
                          ...prev,
                          storageProvider: e.target.value as BrochureStorageProvider,
                        }));
                      }}
                      className="h-9 sm:h-8 px-2.5 bg-white border border-[#d6cfc2] text-xs text-[#1c1917] focus:outline-none focus:border-[#1c1917] w-full sm:w-auto min-w-0"
                    >
                      {STORAGE_TARGETS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <input
                  ref={pdfInputRef}
                  type="file"
                  accept=".pdf,.epub,application/pdf,application/epub+zip"
                  onChange={handleSelectPdfFile}
                  className="hidden"
                />
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleSelectCustomCover}
                  className="hidden"
                />

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    if (!uploadingPdf && !inspectingPdf && !isOptimizing) {
                      pdfInputRef.current?.click();
                    }
                  }}
                  onKeyDown={(e) => {
                    if (
                      (e.key === 'Enter' || e.key === ' ') &&
                      !uploadingPdf &&
                      !inspectingPdf &&
                      !isOptimizing
                    ) {
                      e.preventDefault();
                      pdfInputRef.current?.click();
                    }
                  }}
                  onDragEnter={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setModalDragActive(true);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!modalDragActive) setModalDragActive(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setModalDragActive(false);
                  }}
                  onDrop={handleModalDrop}
                  className={`border-2 border-dashed p-4 transition-colors cursor-pointer ${
                    modalDragActive
                      ? 'border-[#1c1917] bg-[#f3ede2]'
                      : hasPreviewInfo
                        ? 'border-[#d6cfc2] bg-[#faf8f4] hover:border-[#1c1917]/50'
                        : 'border-[#d6cfc2] bg-[#faf8f4] hover:border-[#1c1917]/60 hover:bg-[#f4efe6]'
                  }`}
                >
                  {inspectingPdf ? (
                    <div className="py-6 flex flex-col items-center justify-center gap-2.5 text-center">
                      <div className="w-6 h-6 border-2 border-[#1c1917]/20 border-t-[#1c1917] rounded-full animate-spin" />
                      <p className="text-xs font-medium text-[#1c1917]">
                        Inspecting book metadata, pages/chapters &amp; embedded cover…
                      </p>
                    </div>
                  ) : hasPreviewInfo ? (
                    <div className="flex flex-col sm:flex-row gap-3.5 items-start">
                      <BrochureCoverThumb
                        title={draft.title}
                        category={draft.category}
                        coverUrl={draft.coverThumbnailUrl}
                        size="md"
                      />
                      <div className="flex-1 min-w-0 space-y-2 w-full">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <FileText className="w-4 h-4 text-[#1c1917] shrink-0" />
                            <p className="text-sm font-medium text-[#1c1917] truncate max-w-full">
                              {draft.fileName || draft.title || 'Selected Book'}
                            </p>
                            <span
                              className={`font-mono text-[9px] uppercase tracking-[0.12em] px-1.5 py-0.5 border shrink-0 ${
                                draft.fileFormat === 'epub'
                                  ? 'bg-violet-50 border-violet-300 text-violet-900'
                                  : 'bg-stone-100 border-stone-300 text-stone-700'
                              }`}
                            >
                              {draft.fileFormat === 'epub' ? 'EPUB' : 'PDF'}
                            </span>
                          </div>
                          <p className="font-mono text-[11px] text-[#57534e] mt-0.5 tabular-nums">
                            {draft.totalPages}{' '}
                            {draft.fileFormat === 'epub'
                              ? draft.totalPages === 1
                                ? 'Chapter'
                                : 'Chapters'
                              : draft.totalPages === 1
                                ? 'Page'
                                : 'Pages'}
                            {draft.fileSizeBytes > 0
                              ? ` · ${formatFileBytes(draft.fileSizeBytes)}`
                              : ''}
                            {' · '}
                            {getBrochureProviderLabel(draft.storageProvider)}
                          </p>
                        </div>

                        {isOptimizing && (
                          <div className="inline-flex items-center gap-2.5 px-3 py-2 border border-[#d6cfc2] bg-white text-[#1c1917] text-xs font-medium">
                            <div className="w-3.5 h-3.5 border-2 border-[#1c1917]/20 border-t-[#1c1917] rounded-full animate-spin shrink-0" />
                            <span>{optimizationStatus || 'Optimizing PDF for Fast Web View…'}</span>
                          </div>
                        )}

                        {linearizationState === 'linearized' && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            <span>
                              {draft.fileFormat === 'epub'
                                ? 'EPUB Verified & Ready'
                                : 'Linearized (Fast Web View)'}
                            </span>
                          </div>
                        )}

                        {linearizationState === 'auto-linearized' && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-medium">
                            <Sparkles className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            <span>Auto-Linearized (Fast Web View Ready)</span>
                          </div>
                        )}

                        {(linearizationState === 'unlinearized-large' ||
                          linearizationState === 'unlinearized-fallback') && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-amber-300 bg-amber-50 text-amber-950 text-xs font-medium">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                            <span>Not Linearized</span>
                          </div>
                        )}

                        {uploadingPdf && (
                          <div className="space-y-1 pt-0.5">
                            <div className="h-1.5 w-full bg-[#e5ded3] overflow-hidden">
                              <div
                                className="h-full bg-[#1c1917] transition-all duration-200"
                                style={{ width: `${Math.max(4, uploadPercent)}%` }}
                              />
                            </div>
                            <p className="font-mono text-[11px] text-[#57534e]">
                              {uploadStage || `Uploading… ${uploadPercent}%`}
                            </p>
                          </div>
                        )}

                        {!uploadingPdf &&
                          !isOptimizing &&
                          pendingUploadFile &&
                          !draft.fileUrl &&
                          draft.storageProvider === 'cloudinary' &&
                          pendingUploadFile.size > CLOUDINARY_FREE_MAX_BYTES && (
                            <div className="p-3 border border-amber-300 bg-amber-50 text-amber-950 text-xs flex flex-col gap-2">
                              <div className="flex items-start gap-2">
                                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                                <span>
                                  File exceeds Cloudinary&apos;s 10 MB free limit (
                                  {formatFileBytes(pendingUploadFile.size)}) — please compress it or
                                  switch provider to Cloudflare R2 / Google Bucket.
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setFormError(null);
                                    setDraft((prev) => ({ ...prev, storageProvider: 'r2' }));
                                  }}
                                  className="px-2.5 py-1 bg-white border border-amber-300 text-amber-950 text-[11px] font-medium hover:bg-amber-100 cursor-pointer"
                                >
                                  Switch to Cloudflare R2
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setFormError(null);
                                    setDraft((prev) => ({ ...prev, storageProvider: 'gcs' }));
                                  }}
                                  className="px-2.5 py-1 bg-white border border-amber-300 text-amber-950 text-[11px] font-medium hover:bg-amber-100 cursor-pointer"
                                >
                                  Switch to Google Bucket
                                </button>
                              </div>
                            </div>
                          )}

                        {!uploadingPdf && !isOptimizing && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {isReadyToUploadVerified && pendingUploadFile && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  uploadPdfToCloud(pendingUploadFile, {
                                    totalPages: draft.totalPages,
                                    coverThumbnailUrl: draft.coverThumbnailUrl,
                                    isLinearized: true,
                                    storageProvider: draft.storageProvider,
                                  });
                                }}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#1c1917] text-[#fbf9f5] text-[11px] font-medium hover:bg-[#322d29] cursor-pointer whitespace-nowrap"
                              >
                                <CloudUpload className="w-3.5 h-3.5" />
                                Upload to {getBrochureProviderLabel(draft.storageProvider)}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                pdfInputRef.current?.click();
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#d6cfc2] bg-white text-[#1c1917] text-[11px] font-medium hover:bg-[#f2eee7] cursor-pointer"
                            >
                              <UploadCloud className="w-3.5 h-3.5" />
                              Replace File
                            </button>
                            <button
                              type="button"
                              disabled={analyzingCover}
                              onClick={(e) => {
                                e.stopPropagation();
                                coverInputRef.current?.click();
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#d6cfc2] bg-white text-[#1c1917] text-[11px] font-medium hover:bg-[#f2eee7] cursor-pointer disabled:opacity-50"
                            >
                              <ImageIcon className="w-3.5 h-3.5" />
                              {analyzingCover ? 'Processing…' : 'Custom Cover'}
                            </button>
                            {draft.fileUrl && (
                              <span className="font-mono text-[10px] text-emerald-800">
                                Uploaded &amp; ready
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="py-7 text-center">
                      <UploadCloud className="w-8 h-8 text-[#44403c] mx-auto mb-2.5" />
                      <p className="font-display text-lg text-[#1c1917] mb-1">
                        {modalDragActive
                          ? 'Drop PDF or EPUB to auto-extract metadata'
                          : 'Drag & drop a PDF or EPUB eBook here'}
                      </p>
                      <p className="text-xs text-[#57534e] mb-3">
                        Auto-extracts Title, Author, Cover, Pages/Chapters &amp; Fast Web View
                        linearization for PDFs
                      </p>
                      <span className="inline-block px-3.5 py-1.5 border border-[#1c1917] text-[#1c1917] text-[11px] font-medium">
                        Choose .pdf or .epub File
                      </span>
                    </div>
                  )}
                </div>

                {(linearizationState === 'unlinearized-large' ||
                  linearizationState === 'unlinearized-fallback') && (
                  <div className="p-3.5 border border-amber-300 bg-amber-50 text-amber-950 text-xs space-y-2.5">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <p className="leading-relaxed">
                        {linearizationState === 'unlinearized-large' ? (
                          <>
                            <strong>File exceeds 150 MB</strong> — Run{' '}
                            <span className="font-mono">qpdf</span> locally for best performance, or
                            override below to upload as-is:
                          </>
                        ) : (
                          <>
                            <strong>Not Linearized</strong> — In-browser optimization could not
                            complete{linearizationError ? ` (${linearizationError})` : ''}. Optimize
                            locally with <span className="font-mono">qpdf</span> or upload as-is:
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 bg-white border border-amber-200 px-2.5 py-2 min-w-0 overflow-hidden">
                      <code className="font-mono text-[11px] text-[#1c1917] truncate flex-1 min-w-0">
                        {QPDF_LINEARIZE_CMD}
                      </code>
                      <button
                        type="button"
                        onClick={copyQpdfCommand}
                        className="inline-flex items-center gap-1 px-2.5 py-1 border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {copiedCmd ? (
                          <>
                            <Check className="w-3 h-3" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            Copy Command
                          </>
                        )}
                      </button>
                    </div>

                    {needsOverrideToUpload && pendingUploadFile && (
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={allowUnlinearizedProceed}
                            onChange={(e) => setAllowUnlinearizedProceed(e.target.checked)}
                            className="w-3.5 h-3.5 accent-amber-700"
                          />
                          <span>Proceed uploading unlinearized PDF anyway</span>
                        </label>
                        <button
                          type="button"
                          disabled={!allowUnlinearizedProceed || uploadingPdf}
                          onClick={() =>
                            uploadPdfToCloud(pendingUploadFile, {
                              totalPages: draft.totalPages,
                              coverThumbnailUrl: draft.coverThumbnailUrl,
                              isLinearized: false,
                              storageProvider: draft.storageProvider,
                            })
                          }
                          className="px-3.5 py-1.5 bg-amber-800 text-white text-[11px] font-medium hover:bg-amber-900 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                        >
                          Upload to {getBrochureProviderLabel(draft.storageProvider)}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <p className="text-[11px] text-[#78716c]">
                  {selectedProviderMeta
                    ? selectedProviderMeta.configured
                      ? `${selectedProviderMeta.name} connected with CORS & Byte-Range streaming support.`
                      : `${selectedProviderMeta.name} is pre-wired. Configure its server environment keys when switching.`
                    : STORAGE_TARGETS.find((t) => t.id === draft.storageProvider)?.hint}
                </p>
              </section>

              {/* Section 2: Book Details */}
              <section className="space-y-3.5">
                <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#44403c] border-b border-[#e5ded3] pb-2">
                  2 · Book Details
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="brochure-title"
                        className="text-xs font-medium text-[#1c1917]"
                      >
                        Title *
                      </label>
                      {titleSourceNote && (
                        <span className="font-mono text-[10px] text-[#78716c]">
                          {titleSourceNote === 'metadata'
                            ? 'Auto-filled from PDF metadata'
                            : 'Formatted from filename'}
                        </span>
                      )}
                    </div>
                    <input
                      id="brochure-title"
                      type="text"
                      required
                      value={draft.title}
                      onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
                      placeholder="e.g., Signature Catering Lookbook 2027"
                      className="w-full h-10 px-3 bg-white border border-[#d6cfc2] text-sm text-[#1c1917] focus:outline-none focus:border-[#1c1917]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="brochure-subtitle"
                      className="block text-xs font-medium text-[#1c1917] mb-1"
                    >
                      Subtitle / Tagline
                    </label>
                    <input
                      id="brochure-subtitle"
                      type="text"
                      value={draft.subtitle}
                      onChange={(e) => setDraft((prev) => ({ ...prev, subtitle: e.target.value }))}
                      placeholder="Curated dessert tables, wedding banquets, and seasonal menus"
                      className="w-full h-10 px-3 bg-white border border-[#d6cfc2] text-sm text-[#1c1917] focus:outline-none focus:border-[#1c1917]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="brochure-author"
                      className="block text-xs font-medium text-[#1c1917] mb-1"
                    >
                      Author / Publisher {draft.fileFormat === 'epub' ? '(auto-extracted from EPUB)' : '(optional)'}
                    </label>
                    <input
                      id="brochure-author"
                      type="text"
                      value={draft.author}
                      onChange={(e) => setDraft((prev) => ({ ...prev, author: e.target.value }))}
                      placeholder="e.g., One More Scoop Editorial"
                      className="w-full h-10 px-3 bg-white border border-[#d6cfc2] text-sm text-[#1c1917] focus:outline-none focus:border-[#1c1917]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="brochure-description"
                        className="text-xs font-medium text-[#1c1917]"
                      >
                        Short Description (optional)
                      </label>
                      <span className="font-mono text-[10px] text-[#78716c] tabular-nums">
                        {(draft.description || '').length}/1200
                      </span>
                    </div>
                    <textarea
                      id="brochure-description"
                      rows={3}
                      maxLength={1200}
                      value={draft.description}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, description: e.target.value }))
                      }
                      placeholder="Share what readers will discover inside this book or brochure (shown in the Book Quick-View modal)..."
                      className="w-full px-3 py-2.5 bg-white border border-[#d6cfc2] text-sm text-[#1c1917] leading-relaxed focus:outline-none focus:border-[#1c1917] resize-y"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="brochure-category"
                      className="block text-xs font-medium text-[#1c1917] mb-1"
                    >
                      Category
                    </label>
                    <select
                      id="brochure-category"
                      value={draft.category}
                      onChange={(e) => setDraft((prev) => ({ ...prev, category: e.target.value }))}
                      className="w-full h-10 px-3 bg-white border border-[#d6cfc2] text-sm text-[#1c1917] focus:outline-none focus:border-[#1c1917]"
                    >
                      {BROCHURE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="brochure-total-pages"
                      className="block text-xs font-medium text-[#1c1917] mb-1"
                    >
                      {draft.fileFormat === 'epub'
                        ? 'Total Chapters (auto-detected)'
                        : 'Total Pages (auto-detected)'}
                    </label>
                    <input
                      id="brochure-total-pages"
                      type="number"
                      min={1}
                      max={2000}
                      value={draft.totalPages}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          totalPages: Math.max(1, Number(e.target.value) || 1),
                        }))
                      }
                      className="w-full h-10 px-3 bg-white border border-[#d6cfc2] font-mono text-sm tabular-nums text-[#1c1917] focus:outline-none focus:border-[#1c1917]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-5 pt-1">
                  <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={draft.published}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, published: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[#1c1917]"
                    />
                    <span className="text-xs font-medium text-[#1c1917]">
                      Published (Live on /brochures)
                    </span>
                  </label>

                  <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={draft.featured}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, featured: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[#1c1917]"
                    />
                    <span className="text-xs font-medium text-[#1c1917]">Featured Edition</span>
                  </label>
                </div>
              </section>

              {/* Section 3: Free vs. Paid Access Tier & Granular Security */}
              <section className="space-y-4">
                <div className="flex items-center gap-2 border-b border-[#e5ded3] pb-2">
                  <Lock className="w-3.5 h-3.5 text-[#57534e]" />
                  <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#44403c]">
                    3 · Free vs. Paid &amp; Dynamic Page Security
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 border border-[#d6cfc2] bg-white">
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, accessType: 'FREE' }))}
                    className={`py-3 px-3.5 text-left cursor-pointer transition-colors border-b sm:border-b-0 sm:border-r border-[#d6cfc2] ${
                      draft.accessType === 'FREE'
                        ? 'bg-[#1c1917] text-[#fbf9f5]'
                        : 'text-[#57534e] hover:bg-[#f7f4ee]'
                    }`}
                  >
                    <p className="font-mono text-[11px] uppercase tracking-[0.14em] font-medium">
                      Free Edition
                    </p>
                    <p
                      className={`text-[11px] mt-0.5 ${
                        draft.accessType === 'FREE' ? 'text-[#fbf9f5]/75' : 'text-[#78716c]'
                      }`}
                    >
                      All pages readable in crisp vector quality
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        accessType: 'PAID',
                        allowDownload: false,
                        dynamicWatermark: true,
                        watermarkEnabled: true,
                      }))
                    }
                    className={`py-3 px-3.5 text-left cursor-pointer transition-colors ${
                      draft.accessType === 'PAID'
                        ? 'bg-[#1c1917] text-[#fbf9f5]'
                        : 'text-[#57534e] hover:bg-[#f7f4ee]'
                    }`}
                  >
                    <p className="font-mono text-[11px] uppercase tracking-[0.14em] font-medium">
                      Paid / Premium
                    </p>
                    <p
                      className={`text-[11px] mt-0.5 ${
                        draft.accessType === 'PAID' ? 'text-[#fbf9f5]/75' : 'text-[#78716c]'
                      }`}
                    >
                      Anti-piracy shield, blurs &amp; watermark
                    </p>
                  </button>
                </div>

                {draft.accessType === 'FREE' ? (
                  <label className="flex items-center justify-between gap-4 p-4 bg-[#faf8f4] border border-[#e5ded3] cursor-pointer select-none">
                    <div>
                      <p className="text-xs font-medium text-[#1c1917]">Allow PDF Download</p>
                      <p className="text-[11px] text-[#78716c] mt-0.5">
                        When off, visitors can read every page online without a download button.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={draft.allowDownload}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, allowDownload: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[#1c1917] shrink-0"
                    />
                  </label>
                ) : (
                  <div className="space-y-3.5">
                    <div>
                      <label
                        htmlFor="brochure-free-ranges"
                        className="block text-xs font-medium text-[#1c1917] mb-1"
                      >
                        Free Preview Ranges
                      </label>
                      <input
                        id="brochure-free-ranges"
                        type="text"
                        value={draft.freePreviewRanges}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, freePreviewRanges: e.target.value }))
                        }
                        placeholder="e.g., 1-4, 15, 28-29"
                        className="w-full h-10 px-3 bg-white border border-[#d6cfc2] font-mono text-xs text-[#1c1917] focus:outline-none focus:border-[#1c1917]"
                      />
                      <p className="text-[11px] text-[#78716c] mt-1">
                        Sharp teaser pages:{' '}
                        <span className="font-mono text-[#44403c]">
                          {draft.freePreviewRanges.trim()
                            ? parsedFreeSummary
                            : 'Page 1 (cover) default'}
                        </span>
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="brochure-blur-pages"
                        className="block text-xs font-medium text-[#1c1917] mb-1"
                      >
                        Blur Teaser Pages
                      </label>
                      <input
                        id="brochure-blur-pages"
                        type="text"
                        value={draft.blurTeaserPages}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, blurTeaserPages: e.target.value }))
                        }
                        placeholder="e.g., 5-7, 16-17"
                        className="w-full h-10 px-3 bg-white border border-[#d6cfc2] font-mono text-xs text-[#1c1917] focus:outline-none focus:border-[#1c1917]"
                      />
                      <p className="text-[11px] text-[#78716c] mt-1">
                        0.12× blurred canvas:{' '}
                        <span className="font-mono text-[#44403c]">{parsedBlurSummary}</span>
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="brochure-hard-lock"
                        className="block text-xs font-medium text-[#1c1917] mb-1"
                      >
                        Hard Lock After Page (0 = no hard lock)
                      </label>
                      <input
                        id="brochure-hard-lock"
                        type="number"
                        min={0}
                        max={2000}
                        value={draft.hardLockAfterPage}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            hardLockAfterPage: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-full h-10 px-3 bg-white border border-[#d6cfc2] font-mono text-xs tabular-nums text-[#1c1917] focus:outline-none focus:border-[#1c1917]"
                      />
                      <p className="text-[11px] text-[#78716c] mt-1">
                        Stops byte-range fetching beyond this page for unpaid users.
                      </p>
                    </div>

                    <div className="space-y-2.5 pt-1">
                      <label className="flex items-center justify-between gap-3 cursor-pointer select-none p-3 bg-[#faf8f4] border border-[#e5ded3]">
                        <span className="text-xs font-medium text-[#1c1917] leading-snug">
                          Allow Accessible Text Reader (Free pages only)
                        </span>
                        <input
                          type="checkbox"
                          checked={draft.allowAccessibleView}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              allowAccessibleView: e.target.checked,
                            }))
                          }
                          className="w-4 h-4 accent-[#1c1917] shrink-0"
                        />
                      </label>

                      <label className="flex items-center justify-between gap-3 cursor-pointer select-none p-3 bg-[#faf8f4] border border-[#e5ded3]">
                        <span className="text-xs font-medium text-[#1c1917] leading-snug">
                          Dynamic Watermark (Email / ID / Time)
                        </span>
                        <input
                          type="checkbox"
                          checked={draft.dynamicWatermark}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              dynamicWatermark: e.target.checked,
                              watermarkEnabled: e.target.checked,
                            }))
                          }
                          className="w-4 h-4 accent-[#1c1917] shrink-0"
                        />
                      </label>
                    </div>

                    <div className="p-3 bg-[#f7f4ee] border border-[#e5ded3] text-[11px] text-[#57534e]">
                      Automatic Paid-mode hardening active: right-click, text selection,{' '}
                      <span className="font-mono">Ctrl+S</span>,{' '}
                      <span className="font-mono">Ctrl+P</span>,{' '}
                      <span className="font-mono">PrintScreen</span>, and tab-switch/window-blur
                      shield are enabled. Video hotspots are automatically hidden on blurred or
                      hard-locked pages.
                    </div>
                  </div>
                )}
              </section>
            </div>

            {/* RIGHT COLUMN: Live Interactive Page Designer (PDF) OR EPUB Preview Card */}
            <div className="xl:sticky xl:top-20 min-w-0">
              {draft.fileFormat === 'epub' ? (
                <div className="bg-white border border-[#d6cfc2] p-6 sm:p-8 flex flex-col items-center text-center space-y-4">
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] px-2.5 py-1 bg-violet-50 border border-violet-200 text-violet-900">
                    EPUB 3D Reflowable eBook
                  </span>
                  <BrochureCoverThumb
                    title={draft.title || 'Untitled eBook'}
                    category={draft.category}
                    coverUrl={draft.coverThumbnailUrl}
                    size="md"
                  />
                  <div className="space-y-1 max-w-sm">
                    <h3 className="font-display text-2xl text-[#1c1917]">
                      {draft.title || 'Untitled eBook'}
                    </h3>
                    {draft.author && (
                      <p className="text-sm text-[#57534e]">by {draft.author}</p>
                    )}
                    <p className="font-mono text-xs text-[#78716c] tabular-nums">
                      {draft.totalPages} {draft.totalPages === 1 ? 'Chapter' : 'Chapters'} ·{' '}
                      {draft.accessType === 'PAID'
                        ? `Paid DRM (Free: ${draft.freePreviewRanges || 'Ch 1'})`
                        : 'Free Full Access'}
                    </p>
                  </div>
                  <p className="text-xs text-[#57534e] max-w-md leading-relaxed">
                    Opens in the dedicated <strong>3D Paginated EPUB Reader</strong> with custom
                    typography (<span className="font-mono">Aa</span>), 5 eye-comfort themes,
                    Chapters drawer, Yellow/Green/Pink highlighting, keyword search, and Studio
                    Hindi &amp; English Audio Book narration.
                  </p>
                  {(draft.fileUrl || pendingUploadFile) && (
                    <button
                      type="button"
                      onClick={() => openDraftReaderPreview(1)}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 w-full sm:w-auto bg-[#1c1917] text-[#fbf9f5] text-xs font-medium hover:bg-[#322d29] cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      Preview in 3D EPUB Reader
                    </button>
                  )}
                </div>
              ) : (
                <StudioVideoHotspotDesigner
                  pdfFile={pendingUploadFile}
                  pdfUrl={draft.fileUrl}
                  totalPages={draft.totalPages}
                  hotspots={draft.videoHotspots}
                  onChange={(nextHotspots) =>
                    setDraft((prev) => ({ ...prev, videoHotspots: nextHotspots }))
                  }
                  onTotalPagesDetected={(pages) =>
                    setDraft((prev) =>
                      prev.totalPages !== pages && pages > 0 ? { ...prev, totalPages: pages } : prev
                    )
                  }
                  onOpenFlipPreview={(pageNum) => openDraftReaderPreview(pageNum)}
                />
              )}
            </div>
          </div>
        </form>
        {readerPreviewModal}
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6 max-w-7xl mx-auto w-full min-w-0">
      {/* Clean Editorial Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 pb-4 sm:pb-5 border-b border-[#e5ded3]">
        <div className="min-w-0">
          <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.16em] text-[#78716c] mb-1 truncate">
            Digital Library · Auto-Linearize &amp; Access Control
          </p>
          <h1 className="font-display text-xl sm:text-2xl lg:text-3xl text-[#1c1917] tracking-tight leading-snug">
            Brochure &amp; Book Access Manager
          </h1>
          <p className="text-xs sm:text-sm text-[#57534e] mt-1 font-sans">
            Multi-Cloud PDF &amp; EPUB Publishing · Default storage:{' '}
            <span className="font-medium text-[#1c1917]">Cloudinary</span>
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2 sm:gap-2.5 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={fetchData}
            aria-label="Refresh brochures"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 border border-[#d6cfc2] bg-white text-[#1c1917] text-xs font-medium hover:bg-[#f7f4ee] transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 bg-[#1c1917] text-[#fbf9f5] text-xs font-medium hover:bg-[#322d29] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Upload Book
          </button>
        </div>
      </div>

      {/* Compact Editorial KPI Strip (Scannable on Phone, Tablet & Desktop) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="bg-white border border-[#e5ded3] px-3.5 py-3 flex flex-col gap-0.5">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#78716c]">
            Total Editions
          </span>
          <span className="font-display text-xl sm:text-2xl text-[#1c1917] tabular-nums leading-tight">
            {brochures.length}
          </span>
        </div>
        <div className="bg-white border border-[#e5ded3] px-3.5 py-3 flex flex-col gap-0.5">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-emerald-700">
            Live Public
          </span>
          <span className="font-display text-xl sm:text-2xl text-[#1c1917] tabular-nums leading-tight">
            {liveCount}
          </span>
        </div>
        <div className="bg-white border border-[#e5ded3] px-3.5 py-3 flex flex-col gap-0.5">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-amber-800">
            Paid / DRM
          </span>
          <span className="font-display text-xl sm:text-2xl text-[#1c1917] tabular-nums leading-tight">
            {paidCount}
          </span>
        </div>
        <div className="bg-white border border-[#e5ded3] px-3.5 py-3 flex flex-col gap-0.5">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-violet-800">
            EPUB eBooks
          </span>
          <span className="font-display text-xl sm:text-2xl text-[#1c1917] tabular-nums leading-tight">
            {epubCount}
          </span>
        </div>
      </div>

      {/* Minimal Search & Category Filter Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 min-w-0">
        <div className="relative w-full lg:w-80 shrink-0">
          <Search className="w-4 h-4 text-[#78716c] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search title, category, or provider…"
            className="w-full h-10 sm:h-9 pl-9 pr-3 bg-white border border-[#ded8cc] text-sm text-[#1c1917] placeholder:text-[#a8a29e] focus:outline-none focus:border-[#1c1917]"
          />
        </div>

        <div className="flex items-center gap-1.5 w-full min-w-0 flex-1 lg:justify-end overflow-x-auto pb-1 [scrollbar-width:none]">
          {categories.map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 text-xs whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                  active
                    ? 'bg-[#1c1917] text-[#fbf9f5] border-[#1c1917]'
                    : 'bg-white text-[#57534e] border-[#e5ded3] hover:border-[#1c1917]/40 hover:text-[#1c1917]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="p-4 border border-[#fecdd3] bg-[#fff1f2] text-[#881337] text-sm flex flex-col sm:flex-row sm:items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span className="break-words">{loadError}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-start">
            {loadError.toLowerCase().includes('firestore.rules') && (
              <>
                <button
                  type="button"
                  onClick={copyBrochureRule}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-white border border-[#fda4af] text-[#881337] hover:bg-[#ffe4e6] cursor-pointer"
                >
                  {copiedRule ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedRule ? 'Copied' : 'Copy Rule'}
                </button>
                <a
                  href={FIREBASE_RULES_CONSOLE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#881337] text-white hover:bg-[#9f1239]"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Rules
                </a>
              </>
            )}
            <button
              type="button"
              onClick={() => setLoadError(null)}
              aria-label="Dismiss error banner"
              title="Dismiss"
              className="w-7 h-7 flex items-center justify-center rounded-sm text-[#881337]/75 hover:text-[#881337] hover:bg-[#ffe4e6] cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Brochure List Table OR Interactive Drag & Drop Empty State */}
      <div className="bg-white border border-[#e5ded3] overflow-hidden">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-[#78716c]">
            <div className="w-6 h-6 border-2 border-[#1c1917]/15 border-t-[#1c1917] rounded-full animate-spin" />
            <p className="font-mono text-xs uppercase tracking-[0.14em]">Loading Library…</p>
          </div>
        ) : brochures.length === 0 ? (
          <div className="p-6 sm:p-10">
            <input
              ref={emptyDropInputRef}
              type="file"
              accept=".pdf,.epub,application/pdf,application/epub+zip"
              onChange={handleEmptyStateBrowse}
              className="hidden"
            />
            <div
              role="button"
              tabIndex={0}
              onClick={() => emptyDropInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  emptyDropInputRef.current?.click();
                }
              }}
              onDragEnter={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setEmptyDragActive(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!emptyDragActive) setEmptyDragActive(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setEmptyDragActive(false);
              }}
              onDrop={handleEmptyStateDrop}
              className={`border-2 border-dashed py-12 sm:py-14 px-4 sm:px-6 text-center transition-colors cursor-pointer ${
                emptyDragActive
                  ? 'border-[#1c1917] bg-[#f4efe6]'
                  : 'border-[#d6cfc2] bg-[#fcfbf8] hover:border-[#1c1917]/60 hover:bg-[#f7f3ec]'
              }`}
            >
              <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-[#1c1917] text-[#fbf9f5] flex items-center justify-center">
                <UploadCloud className="w-6 h-6" />
              </div>
              <h2 className="font-display text-xl sm:text-2xl text-[#1c1917] mb-1.5">
                {emptyDragActive
                  ? 'Drop your PDF or EPUB to begin'
                  : 'Drag & Drop a PDF Brochure or EPUB eBook'}
              </h2>
              <p className="text-xs sm:text-sm text-[#57534e] max-w-md mx-auto mb-5 leading-relaxed">
                Drop any <span className="font-mono text-[#1c1917]">.pdf</span> or{' '}
                <span className="font-mono text-[#1c1917]">.epub</span> file to auto-extract Title,
                Author, Description, Cover thumbnail, and Pages/Chapters.
              </p>
              <span className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1c1917] text-[#fbf9f5] text-xs font-medium tracking-wide">
                <CloudUpload className="w-4 h-4" />
                Browse PDF / EPUB
              </span>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#a8a29e] mt-4">
                Multi-Cloud Router · Cloudinary, ImageKit &amp; Cloudflare R2
              </p>
            </div>
          </div>
        ) : filteredBrochures.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <BookOpen className="w-8 h-8 text-[#a8a29e] mx-auto mb-3" />
            <h2 className="font-display text-xl text-[#1c1917] mb-1">No Matching Brochures</h2>
            <p className="text-sm text-[#57534e] max-w-md mx-auto">
              Try adjusting your search phrase or selecting a different category filter.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile & Tablet Responsive Card Grid (< 1280px — 1-col Mobile, 2-col Tablet, Zero horizontal clipping) */}
            <div className="xl:hidden grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 p-3 sm:p-4 bg-[#f7f4ee]/60">
              {filteredBrochures.map((item) => {
                const tier = getEffectiveAccessType(item);
                const fmt = getBrochureFileFormat(item);
                const rowBusy = busyRowId === item.id;
                return (
                  <article
                    key={item.id}
                    className="bg-white border border-[#e5ded3] hover:border-[#1c1917]/30 transition-colors p-3.5 sm:p-4 flex flex-col justify-between gap-3 min-w-0 shadow-[0_2px_10px_-8px_rgba(28,25,23,0.2)]"
                  >
                    <div className="space-y-3 min-w-0">
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => setPreviewBrochure(item)}
                          aria-label={`Preview ${item.title}`}
                          className="shrink-0 cursor-pointer transition-transform hover:scale-[1.03]"
                        >
                          <BrochureCoverThumb
                            title={item.title}
                            category={item.category}
                            coverUrl={item.coverThumbnailUrl}
                            size="sm"
                          />
                        </button>
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-start justify-between gap-1.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => setPreviewBrochure(item)}
                              className="font-display text-base text-[#1c1917] text-left leading-snug hover:underline cursor-pointer line-clamp-2 min-w-0"
                            >
                              {item.title}
                            </button>
                            {item.featured && (
                              <Star
                                className="w-3.5 h-3.5 text-amber-600 fill-amber-500 shrink-0 mt-1"
                                aria-label="Featured edition"
                              />
                            )}
                          </div>
                          <div className="flex items-center flex-wrap gap-1.5 text-[10px]">
                            <span
                              className={`font-mono uppercase tracking-[0.1em] px-1.5 py-0.5 border shrink-0 ${
                                fmt === 'epub'
                                  ? 'bg-violet-50 border-violet-300 text-violet-900'
                                  : 'bg-stone-100 border-stone-300 text-stone-700'
                              }`}
                            >
                              {fmt === 'epub' ? 'EPUB' : 'PDF'}
                            </span>
                            <span className="font-mono text-[#57534e] tabular-nums">
                              {item.totalPages} {fmt === 'epub' ? 'ch' : 'pg'}
                            </span>
                            <span className="text-[#a8a29e]">·</span>
                            <span className="text-[#78716c] truncate max-w-[160px]">
                              {item.category}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#78716c] truncate">
                            {item.author ? `${item.author} · ` : ''}
                            {getBrochureProviderLabel(item.storageProvider)}
                            {fmt === 'epub'
                              ? ' · 3D eBook'
                              : item.isLinearized
                                ? ' · Fast Web View'
                                : ''}
                          </p>
                        </div>
                      </div>

                      {/* Compact Access Rule Summary */}
                      <div className="px-2.5 py-1.5 bg-[#faf8f4] border border-[#eee9df] text-[11px] text-[#57534e] flex items-center gap-1.5 min-w-0">
                        {tier === 'FREE' ? (
                          <p className="truncate">
                            Full Read ·{' '}
                            <span className="font-medium text-[#1c1917]">
                              {item.allowDownload ? 'Download On' : 'Read Only'}
                            </span>
                          </p>
                        ) : (
                          <p className="truncate">
                            Free:{' '}
                            <span className="font-mono text-[#1c1917]">
                              {item.freePreviewRanges || 'Pg 1'}
                            </span>
                            {' · '}Lock:{' '}
                            <span className="font-mono text-[#1c1917]">
                              {item.hardLockAfterPage > 0 ? `>${item.hardLockAfterPage}` : 'Off'}
                            </span>
                            {isDynamicWatermarkActive(item) ? ' · Watermark' : ''}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Touch-Friendly Toggles & Actions Footer */}
                    <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#f0ebe2]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          disabled={rowBusy}
                          onClick={() => handleQuickToggleAccess(item)}
                          title="Switch Free / Paid"
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[32px] text-[10px] font-mono uppercase tracking-[0.08em] border cursor-pointer disabled:opacity-50 transition-colors ${
                            tier === 'PAID'
                              ? 'border-amber-700/35 bg-amber-50 text-amber-900 hover:bg-amber-100'
                              : 'border-emerald-700/30 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                          }`}
                        >
                          {tier === 'PAID' && <Lock className="w-2.5 h-2.5" />}
                          {tier === 'PAID' ? 'Paid' : 'Free'}
                        </button>
                        <button
                          type="button"
                          disabled={rowBusy}
                          onClick={() => handleQuickTogglePublished(item)}
                          title="Switch Live / Draft"
                          className={`px-2.5 py-1.5 min-h-[32px] text-[10px] font-medium border cursor-pointer disabled:opacity-50 transition-colors ${
                            item.published
                              ? 'border-emerald-700/30 bg-white text-emerald-800 hover:bg-emerald-50'
                              : 'border-[#d6cfc2] bg-[#f7f4ee] text-[#57534e] hover:bg-[#eee9df]'
                          }`}
                        >
                          {item.published ? 'Live' : 'Draft'}
                        </button>
                      </div>

                      <div className="inline-flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewBrochure(item)}
                          title="Preview"
                          aria-label={`Preview ${item.title}`}
                          className="w-9 h-9 flex items-center justify-center border border-[#e5ded3] bg-white text-[#44403c] hover:text-[#1c1917] hover:bg-[#f7f4ee] cursor-pointer transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          title="Edit"
                          aria-label={`Edit ${item.title}`}
                          className="w-9 h-9 flex items-center justify-center border border-[#e5ded3] bg-white text-[#44403c] hover:text-[#1c1917] hover:bg-[#f7f4ee] cursor-pointer transition-colors"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(item)}
                          title="Delete"
                          aria-label={`Delete ${item.title}`}
                          className="w-9 h-9 flex items-center justify-center border border-[#e5ded3] bg-white text-[#78716c] hover:text-[#9f1239] hover:border-[#fecdd3] hover:bg-[#fff1f2] cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Wide Desktop Editorial Table (>= 1280px) */}
            <div className="hidden xl:block overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                  <tr className="border-b border-[#e5ded3] bg-[#faf8f4] font-mono text-[10px] uppercase tracking-[0.16em] text-[#78716c]">
                    <th className="py-3 px-4 font-medium">Edition</th>
                    <th className="py-3 px-3 font-medium">Storage</th>
                    <th className="py-3 px-3 font-medium text-right">Pg / Ch</th>
                    <th className="py-3 px-3 font-medium">Tier Toggle</th>
                    <th className="py-3 px-3 font-medium">Security / Access</th>
                    <th className="py-3 px-3 font-medium">Status Toggle</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eee9df] text-sm">
                  {filteredBrochures.map((item) => {
                    const tier = getEffectiveAccessType(item);
                    const fmt = getBrochureFileFormat(item);
                    const rowBusy = busyRowId === item.id;
                    return (
                      <tr key={item.id} className="hover:bg-[#fcfbf8] transition-colors align-middle">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3.5 min-w-[230px]">
                            <button
                              type="button"
                              onClick={() => setPreviewBrochure(item)}
                              title={`Preview "${item.title}"`}
                              aria-label={`Preview ${item.title}`}
                              className="shrink-0 cursor-pointer transition-transform duration-150 hover:scale-105 hover:ring-2 focus-visible:outline-none focus-visible:ring-2"
                            >
                              <BrochureCoverThumb
                                title={item.title}
                                category={item.category}
                                coverUrl={item.coverThumbnailUrl}
                                size="sm"
                              />
                            </button>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setPreviewBrochure(item)}
                                  title={`Preview "${item.title}"`}
                                  className="font-display text-base text-[#1c1917] truncate hover:underline text-left cursor-pointer"
                                >
                                  {item.title}
                                </button>
                                <span
                                  className={`font-mono text-[9px] uppercase tracking-[0.1em] px-1.5 py-0.5 border shrink-0 ${
                                    fmt === 'epub'
                                      ? 'bg-violet-50 border-violet-300 text-violet-900'
                                      : 'bg-stone-100 border-stone-300 text-stone-700'
                                  }`}
                                >
                                  {fmt === 'epub' ? 'EPUB' : 'PDF'}
                                </span>
                                {item.featured && (
                                  <Star
                                    className="w-3.5 h-3.5 text-amber-600 fill-amber-500 shrink-0"
                                    aria-label="Featured edition"
                                  />
                                )}
                              </div>
                              <p className="text-[11px] text-[#78716c] truncate max-w-[270px]">
                                {item.author ? `${item.author} · ` : ''}
                                {item.category}
                                {fmt === 'epub'
                                  ? ' · 3D eBook'
                                  : item.isLinearized
                                    ? ' · Fast Web View'
                                    : ' · Standard PDF'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-xs text-[#57534e] whitespace-nowrap">
                          {getBrochureProviderLabel(item.storageProvider)}
                        </td>
                        <td className="py-3.5 px-3 font-mono text-xs tabular-nums text-[#1c1917] text-right whitespace-nowrap">
                          {item.totalPages}
                        </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={rowBusy}
                          onClick={() => handleQuickToggleAccess(item)}
                          title="Click to switch between Free and Paid"
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono uppercase tracking-[0.08em] border cursor-pointer transition-colors disabled:opacity-50 ${
                            tier === 'PAID'
                              ? 'border-amber-700/35 bg-amber-50 text-amber-900 hover:bg-amber-100'
                              : 'border-emerald-700/30 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                          }`}
                        >
                          {tier === 'PAID' && <Lock className="w-3 h-3" />}
                          {tier === 'PAID' ? 'Paid' : 'Free'}
                        </button>
                      </td>
                      <td className="py-3.5 px-3 text-[11px] text-[#57534e] space-y-0.5 max-w-[230px]">
                        {tier === 'FREE' ? (
                          <p>
                            Full vector read ·{' '}
                            <span className="font-medium text-[#1c1917]">
                              {item.allowDownload ? 'Download On' : 'Read Only'}
                            </span>
                          </p>
                        ) : (
                          <>
                            <p className="truncate">
                              Free:{' '}
                              <span className="font-mono text-[#1c1917]">
                                {item.freePreviewRanges || 'Pg 1'}
                              </span>
                              {' · '}Lock:{' '}
                              <span className="font-mono text-[#1c1917]">
                                {item.hardLockAfterPage > 0 ? `>${item.hardLockAfterPage}` : 'Off'}
                              </span>
                            </p>
                            <p className="truncate">
                              Blur:{' '}
                              <span className="font-mono text-[#1c1917]">
                                {item.blurTeaserPages || 'Auto'}
                              </span>
                              {isDynamicWatermarkActive(item) ? ' · Watermark' : ''}
                            </p>
                          </>
                        )}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={rowBusy}
                          onClick={() => handleQuickTogglePublished(item)}
                          title="Click to switch between Live and Draft"
                          className={`px-2.5 py-1 text-[11px] font-medium border cursor-pointer transition-colors disabled:opacity-50 ${
                            item.published
                              ? 'border-emerald-700/30 bg-white text-emerald-800 hover:bg-emerald-50'
                              : 'border-[#d6cfc2] bg-[#f7f4ee] text-[#57534e] hover:bg-[#eee9df]'
                          }`}
                        >
                          {item.published ? 'Live' : 'Draft'}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={rowBusy}
                            onClick={() => handleQuickTogglePublished(item)}
                            title={
                              item.published
                                ? 'Live — click to switch to Draft'
                                : 'Draft (hidden) — click to publish Live'
                            }
                            aria-label={
                              item.published
                                ? `Switch ${item.title} to Draft`
                                : `Publish ${item.title} Live`
                            }
                            className={`p-2 cursor-pointer transition-colors disabled:opacity-50 ${
                              item.published
                                ? 'text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50'
                                : 'text-[#78716c] hover:text-[#1c1917] hover:bg-[#f2eee7]'
                            }`}
                          >
                            {item.published ? (
                              <Eye className="w-4 h-4" />
                            ) : (
                              <EyeOff className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            title="Edit brochure rules"
                            className="p-2 text-[#44403c] hover:text-[#1c1917] hover:bg-[#f2eee7] cursor-pointer transition-colors"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(item)}
                            title="Delete brochure"
                            className="p-2 text-[#78716c] hover:text-[#9f1239] hover:bg-[#fff1f2] cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* Delete Confirmation Modal (No window.confirm) */}
      {pendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm brochure deletion"
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
        >
          <div className="w-full max-w-md bg-[#fbf9f5] border border-[#d6cfc2] p-6 shadow-2xl">
            <h3 className="font-display text-xl text-[#1c1917] mb-2">Remove Brochure?</h3>
            <p className="text-sm text-[#57534e] leading-relaxed mb-5">
              “{pendingDelete.title}” will be removed from Firestore and hidden from the public
              /brochures gallery.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
                className="px-4 py-2 border border-[#d6cfc2] bg-white text-[#1c1917] text-xs font-medium hover:bg-[#f2eee7] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-[#9f1239] text-white text-xs font-medium hover:bg-[#881337] disabled:opacity-50 cursor-pointer"
              >
                {deleting ? 'Removing…' : 'Delete Brochure'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Reader Preview (routes EPUB -> 3D EPUB Reader, PDF -> Flipbook Reader) */}
      {readerPreviewModal}
    </div>
  );
}
