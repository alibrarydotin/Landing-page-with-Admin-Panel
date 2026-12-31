import React, { Suspense, useMemo, useRef, useState } from 'react';
import { CentralMediaUploadDrawer } from '../components/media/CentralMediaUploadDrawer';
import { PdfThumbnailPreview } from '../components/PdfThumbnailPreview';
import { lazyWithRetry } from '../utils/chunkLoadRecovery';

const PdfCredentialViewerModal = lazyWithRetry(() =>
  import('../components/PdfCredentialViewerModal').then((m) => ({
    default: m.PdfCredentialViewerModal,
  }))
);
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import {
  appendMediaUploadLog,
  saveCloudMediaRecord,
} from '../services/cloudMediaLibraryService';
import type { CloudMediaRecord, TrustCredential, TrustCredentialCategory } from '../types/oms';
import {
  uploadFileToCloudProvider,
  validateMediaFileClient,
} from '../utils/cloudMediaRouter';
import {
  downloadCredentialPdf,
  downloadCredentialsRegisterA4Pdf,
} from '../utils/pdfReportEngine';

const CATEGORIES: TrustCredentialCategory[] = [
  'Food Licence',
  'Quality Certification',
  'Business Registration',
  'Award & Recognition',
];

function getCategoryMeta(cat: TrustCredentialCategory): {
  icon: string;
  badgeClass: string;
  iconBoxClass: string;
} {
  switch (cat) {
    case 'Food Licence':
      return {
        icon: 'verified_user',
        badgeClass: 'bg-success-container text-on-success-container',
        iconBoxClass: 'bg-success-container text-on-success-container',
      };
    case 'Quality Certification':
      return {
        icon: 'workspace_premium',
        badgeClass: 'bg-light-secondary-container text-light-on-secondary-container',
        iconBoxClass: 'bg-light-secondary-container text-light-on-secondary-container',
      };
    case 'Award & Recognition':
      return {
        icon: 'emoji_events',
        badgeClass: 'bg-warning-container text-on-warning-container',
        iconBoxClass: 'bg-warning-container text-on-warning-container',
      };
    default:
      return {
        icon: 'gavel',
        badgeClass: 'bg-light-surface-container-high text-light-primary',
        iconBoxClass: 'bg-light-surface-container-low text-light-primary',
      };
  }
}

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function CertificationsAwardsScreen() {
  const { userProfile, firebaseUser } = useAuth();
  const {
    trustCredentials,
    settings,
    outlets,
    selectedOutletId,
    addTrustCredential,
    updateTrustCredential,
    deleteTrustCredential,
    toggleTrustCredentialLanding,
    openStorefrontSection,
    showToast,
  } = useOms();

  const uploaderUid = userProfile?.uid || firebaseUser?.uid || '';
  const uploaderEmail = userProfile?.email || firebaseUser?.email || '';

  const [categoryFilter, setCategoryFilter] = useState<'All' | TrustCredentialCategory>('All');
  const [search, setSearch] = useState('');
  const [viewingCred, setViewingCred] = useState<TrustCredential | null>(null);
  const [exportingPortfolio, setExportingPortfolio] = useState(false);

  // Quick Cloudinary PDF replace directly from card
  const quickPdfInputRef = useRef<HTMLInputElement | null>(null);
  const [quickPdfTargetId, setQuickPdfTargetId] = useState<string | null>(null);
  const [quickUploadingId, setQuickUploadingId] = useState<string | null>(null);

  // Central Media Library picker drawer state (card quick-pick or modal pick)
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryTargetCredId, setLibraryTargetCredId] = useState<string | null>(null);

  // Add / Edit modal state
  const modalPdfInputRef = useRef<HTMLInputElement | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCred, setEditingCred] = useState<TrustCredential | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<TrustCredentialCategory>('Food Licence');
  const [registrationNo, setRegistrationNo] = useState('');
  const [issuingAuthority, setIssuingAuthority] = useState('');
  const [issueDate, setIssueDate] = useState(getTodayIso());
  const [validUntil, setValidUntil] = useState('Lifetime');
  const [description, setDescription] = useState('');
  const [verified, setVerified] = useState(true);
  const [showOnLandingPage, setShowOnLandingPage] = useState(true);
  const [featuredOnHome, setFeaturedOnHome] = useState(true);
  const [pdfDataUrl, setPdfDataUrl] = useState<string | undefined>(undefined);
  const [pdfFileName, setPdfFileName] = useState<string | undefined>(undefined);
  const [pdfSizeKb, setPdfSizeKb] = useState<number | undefined>(undefined);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [uploadStage, setUploadStage] = useState('');

  const activeOutlet = useMemo(
    () =>
      selectedOutletId === 'all'
        ? outlets[0]
        : outlets.find((o) => o.id === selectedOutletId) ?? outlets[0],
    [outlets, selectedOutletId]
  );

  const filtered = useMemo(() => {
    return trustCredentials.filter((c) => {
      if (categoryFilter !== 'All' && c.category !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          c.title.toLowerCase().includes(q) ||
          c.registrationNo.toLowerCase().includes(q) ||
          c.issuingAuthority.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [trustCredentials, categoryFilter, search]);

  const liveCount = trustCredentials.filter((c) => c.showOnLandingPage).length;
  const uploadedPdfCount = trustCredentials.filter((c) => Boolean(c.pdfDataUrl)).length;
  const awardsCount = trustCredentials.filter((c) => c.category === 'Award & Recognition').length;

  const openAddModal = () => {
    setEditingCred(null);
    setTitle('');
    setCategory(categoryFilter === 'All' ? 'Food Licence' : categoryFilter);
    setRegistrationNo('');
    setIssuingAuthority('');
    setIssueDate(getTodayIso());
    setValidUntil('Lifetime');
    setDescription('');
    setVerified(true);
    setShowOnLandingPage(true);
    setFeaturedOnHome(true);
    setPdfDataUrl(undefined);
    setPdfFileName(undefined);
    setPdfSizeKb(undefined);
    setModalOpen(true);
  };

  const openEditModal = (cred: TrustCredential) => {
    setEditingCred(cred);
    setTitle(cred.title);
    setCategory(cred.category);
    setRegistrationNo(cred.registrationNo);
    setIssuingAuthority(cred.issuingAuthority);
    setIssueDate(cred.issueDate);
    setValidUntil(cred.validUntil);
    setDescription(cred.description);
    setVerified(cred.verified);
    setShowOnLandingPage(cred.showOnLandingPage);
    setFeaturedOnHome(Boolean(cred.featuredOnHome));
    setPdfDataUrl(cred.pdfDataUrl);
    setPdfFileName(cred.pdfFileName);
    setPdfSizeKb(cred.pdfSizeKb);
    setModalOpen(true);
  };

  const uploadPdfToCloudinary = async (
    file: File,
    onProgress?: (pct: number, stage: string) => void
  ): Promise<{ url: string; fileName: string; sizeKb: number }> => {
    const check = validateMediaFileClient(file);
    if (!check.ok) {
      throw new Error(check.error);
    }
    if (check.fileKind !== 'document') {
      throw new Error('Please choose a valid .PDF document.');
    }
    const headerSlice = await file.slice(0, 5).text();
    if (!headerSlice.startsWith('%PDF')) {
      throw new Error('Selected file is not a valid PDF document.');
    }

    const uploaded = await uploadFileToCloudProvider(file, {
      provider: 'cloudinary',
      category: 'certifications-pdf',
      sectionTitle: 'Certifications & Awards',
      itemTitle: title.trim() || file.name.replace(/\.[^.]+$/, ''),
      onProgress,
    });

    try {
      await saveCloudMediaRecord({
        fileName: uploaded.cloudFileName || file.name,
        publicUrl: uploaded.publicUrl,
        provider: 'cloudinary',
        providerFileId: uploaded.providerFileId,
        resourceType: uploaded.resourceType || 'raw',
        mimeType: uploaded.mimeType,
        fileKind: 'document',
        category: 'certifications-pdf',
        sizeBytes: uploaded.sizeBytes,
        verified: uploaded.verified,
        uploadedByUid: uploaderUid,
        uploadedByEmail: uploaderEmail,
      });
      await appendMediaUploadLog({
        action: 'upload',
        provider: 'cloudinary',
        fileName: file.name,
        publicUrl: uploaded.publicUrl,
        status: 'success',
        errorMessage: uploaded.verificationWarning,
        uploadedByUid: uploaderUid,
        uploadedByEmail: uploaderEmail,
      });
    } catch {
      // Cloudinary upload succeeded; don't block attaching its verified URL if library log write hits quota
    }

    return {
      url: uploaded.publicUrl,
      fileName: file.name,
      sizeKb: Math.max(1, Math.round(uploaded.sizeBytes / 1024)),
    };
  };

  const handleModalPdfChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPdf(true);
    setUploadStage('Uploading PDF to Cloudinary...');
    try {
      const uploaded = await uploadPdfToCloudinary(file, (pct, stage) => {
        setUploadStage(`${stage} (${pct}%)`);
      });
      setPdfDataUrl(uploaded.url);
      setPdfFileName(uploaded.fileName);
      setPdfSizeKb(uploaded.sizeKb);
      showToast(`Uploaded to Cloudinary: ${uploaded.fileName} (${uploaded.sizeKb} KB)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cloudinary PDF upload failed.');
    } finally {
      setUploadingPdf(false);
      setUploadStage('');
    }
  };

  const triggerQuickPdfUpload = (credId: string) => {
    if (quickUploadingId) return;
    setQuickPdfTargetId(credId);
    if (quickPdfInputRef.current) {
      quickPdfInputRef.current.value = '';
      quickPdfInputRef.current.click();
    }
  };

  const handleQuickPdfChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = quickPdfTargetId;
    e.target.value = '';
    setQuickPdfTargetId(null);
    if (!file || !targetId) return;
    const found = trustCredentials.find((c) => c.id === targetId);
    if (!found) return;
    setQuickUploadingId(targetId);
    try {
      const uploaded = await uploadPdfToCloudinary(file);
      updateTrustCredential({
        ...found,
        pdfDataUrl: uploaded.url,
        pdfFileName: uploaded.fileName,
        pdfSizeKb: uploaded.sizeKb,
        uploadedAt: getTodayIso(),
      });
      showToast(`Saved to Cloudinary (${uploaded.sizeKb} KB) for "${found.title}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cloudinary PDF upload failed.');
    } finally {
      setQuickUploadingId(null);
    }
  };

  const openLibraryForCard = (credId: string) => {
    setLibraryTargetCredId(credId);
    setLibraryOpen(true);
  };

  const openLibraryForModal = () => {
    setLibraryTargetCredId(null);
    setLibraryOpen(true);
  };

  const handleLibraryPdfSelected = (url: string, rec: CloudMediaRecord) => {
    const sizeKb = Math.max(1, Math.round((rec.sizeBytes || 1024) / 1024));
    const fileName = rec.fileName || 'certificate.pdf';
    if (libraryTargetCredId) {
      const found = trustCredentials.find((c) => c.id === libraryTargetCredId);
      if (found) {
        updateTrustCredential({
          ...found,
          pdfDataUrl: url,
          pdfFileName: fileName,
          pdfSizeKb: sizeKb,
          uploadedAt: getTodayIso(),
        });
        showToast(`Linked cloud PDF "${fileName}" to "${found.title}"`);
      }
      setLibraryTargetCredId(null);
      return;
    }
    setPdfDataUrl(url);
    setPdfFileName(fileName);
    setPdfSizeKb(sizeKb);
    showToast(`Selected PDF from Library: ${fileName} (${sizeKb} KB)`);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !registrationNo.trim() || !issuingAuthority.trim()) {
      showToast('Please fill Title, Licence / Registration No, and Issuing Authority');
      return;
    }

    const payload: Omit<TrustCredential, 'id'> = {
      title: title.trim(),
      category,
      registrationNo: registrationNo.trim(),
      issuingAuthority: issuingAuthority.trim(),
      issueDate: issueDate.trim() || getTodayIso(),
      validUntil: validUntil.trim() || 'Lifetime',
      description:
        description.trim() ||
        'Verified official compliance & customer trust record published by One More Scoop.',
      verified,
      showOnLandingPage,
      featuredOnHome,
      pdfDataUrl,
      pdfFileName,
      pdfSizeKb,
      uploadedAt: pdfDataUrl ? editingCred?.uploadedAt || getTodayIso() : undefined,
    };

    if (editingCred) {
      updateTrustCredential({ ...payload, id: editingCred.id });
    } else {
      addTrustCredential(payload);
      setCategoryFilter('All');
      setSearch('');
    }
    setModalOpen(false);
  };

  const handleDownloadSinglePdf = async (cred: TrustCredential) => {
    try {
      const res = await downloadCredentialPdf({
        credential: cred,
        settings,
        outlet: activeOutlet,
      });
      showToast(`Saved PDF: ${res.filename}`);
    } catch {
      showToast('Unable to download PDF right now');
    }
  };

  const handleExportPortfolioA4 = async () => {
    setExportingPortfolio(true);
    try {
      const res = await downloadCredentialsRegisterA4Pdf({
        credentials: trustCredentials,
        settings,
        outlet: activeOutlet,
        preparedBy: userProfile?.displayName || 'Store Admin',
      });
      showToast(`Saved Master Trust Portfolio A4 PDF: ${res.filename}`);
    } catch {
      showToast('Unable to export A4 portfolio PDF right now');
    } finally {
      setExportingPortfolio(false);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-xl">
      {/* Hidden Quick PDF Input for direct card upload */}
      <input
        ref={quickPdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={handleQuickPdfChange}
        className="hidden"
        aria-label="Upload official PDF document"
      />

      {/* Top Trust & Compliance KPI Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-lg items-stretch">
        <article className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-start justify-between gap-2">
            <p className="font-label text-label-md text-light-on-surface-variant">
              Licences, Certs &amp; Awards
            </p>
            <div className="w-10 h-10 rounded-md bg-light-surface-container-low text-light-primary border border-light-outline-variant/40 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                workspace_premium
              </span>
            </div>
          </div>
          <div>
            <p className="font-display text-headline-lg text-light-on-surface tabular-nums">
              {trustCredentials.length} Docs
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
              Every credential opens as a crystal-clear PDF
            </p>
          </div>
        </article>

        <article className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-start justify-between gap-2">
            <p className="font-label text-label-md text-light-on-surface-variant">
              Live on Customer Landing Page
            </p>
            <div className="w-10 h-10 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                public
              </span>
            </div>
          </div>
          <div>
            <p className="font-display text-headline-lg text-success tabular-nums">
              {liveCount} Published
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
              Builds instant customer confidence &amp; hygiene trust
            </p>
          </div>
        </article>

        <article className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-start justify-between gap-2">
            <p className="font-label text-label-md text-light-on-surface-variant">
              Uploaded Original PDFs
            </p>
            <div className="w-10 h-10 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                picture_as_pdf
              </span>
            </div>
          </div>
          <div>
            <p className="font-display text-headline-lg text-light-on-surface tabular-nums">
              {uploadedPdfCount} / {trustCredentials.length}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
              Others auto-render official branded PDF certificates
            </p>
          </div>
        </article>

        <article className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-start justify-between gap-2">
            <p className="font-label text-label-md text-light-on-surface-variant">
              Awards &amp; Recognition
            </p>
            <div className="w-10 h-10 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                emoji_events
              </span>
            </div>
          </div>
          <div>
            <p className="font-display text-headline-lg text-warning tabular-nums">
              {awardsCount} Honours
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
              Showcased with FSSAI &amp; ISO seals on storefront
            </p>
          </div>
        </article>
      </section>

      {/* Filter & Action Toolbar */}
      <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-light-surface-container-low">
          {(['All', ...CATEGORIES] as const).map((cat) => {
            const count =
              cat === 'All'
                ? trustCredentials.length
                : trustCredentials.filter((c) => c.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-light-primary text-light-on-primary shadow-sm'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search FSSAI, ISO, award..."
            className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md w-56"
          />

          <button
            type="button"
            onClick={() => openStorefrontSection('certifications')}
            className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded-full border border-light-outline-variant bg-light-surface-bright text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              web
            </span>
            <span>Preview on Landing Page</span>
          </button>

          <button
            type="button"
            disabled={exportingPortfolio}
            onClick={handleExportPortfolioA4}
            className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded-full border border-light-primary/40 bg-light-surface-container-low text-light-primary font-label text-label-md hover:bg-light-primary hover:text-light-on-primary transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              picture_as_pdf
            </span>
            <span>{exportingPortfolio ? 'Exporting A4...' : 'Export Portfolio A4 PDF'}</span>
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1 px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap cursor-pointer shadow-sm"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              upload_file
            </span>
            <span>Add Licence / Award PDF</span>
          </button>
        </div>
      </div>

      {/* Credentials Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg items-stretch">
        {filtered.map((cred) => {
          const meta = getCategoryMeta(cred.category);
          return (
            <article
              key={cred.id}
              className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-gutter-md"
            >
              <div className="flex flex-col gap-gutter-md">
                {/* Card Top Badges + Live PDF Thumbnail */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <PdfThumbnailPreview
                      credential={cred}
                      settings={settings}
                      outlet={activeOutlet}
                      onClick={() => setViewingCred(cred)}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label text-[11px] font-semibold ${meta.badgeClass}`}
                        >
                          <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                            {meta.icon}
                          </span>
                          {cred.category}
                        </span>
                        {cred.verified && (
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-[11px] font-semibold">
                            <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                              verified
                            </span>
                            Verified
                          </span>
                        )}
                      </div>
                      <h3 className="font-title text-title-md text-light-on-surface leading-snug">
                        {cred.title}
                      </h3>
                      <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                        {cred.issuingAuthority}
                      </p>
                      <p className="font-mono text-[11px] text-light-primary font-semibold mt-1.5">
                        No: {cred.registrationNo}
                      </p>
                    </div>
                  </div>

                  {/* Publish Toggle on Landing Page */}
                  <button
                    type="button"
                    onClick={() => toggleTrustCredentialLanding(cred.id)}
                    className={`px-3 py-1 rounded-full font-label text-label-sm shrink-0 cursor-pointer border transition-colors ${
                      cred.showOnLandingPage
                        ? 'bg-success-container text-on-success-container border-success/30'
                        : 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant'
                    }`}
                    title="Toggle visibility on Customer Landing Page"
                  >
                    {cred.showOnLandingPage ? 'Live on Site' : 'Hidden'}
                  </button>
                </div>

                {/* Registration Number & Validity Metadata */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-md bg-light-surface-container-low p-gutter-md border border-light-outline-variant/40">
                  <div>
                    <p className="font-label text-[11px] text-light-on-surface-variant">
                      Licence / Cert No.
                    </p>
                    <p className="font-mono text-xs font-bold text-light-on-surface mt-0.5 break-all">
                      {cred.registrationNo}
                    </p>
                  </div>
                  <div>
                    <p className="font-label text-[11px] text-light-on-surface-variant">
                      Issue Date
                    </p>
                    <p className="font-mono text-xs font-semibold text-light-on-surface mt-0.5">
                      {cred.issueDate}
                    </p>
                  </div>
                  <div>
                    <p className="font-label text-[11px] text-light-on-surface-variant">
                      Valid Until
                    </p>
                    <p className="font-mono text-xs font-semibold text-success mt-0.5">
                      {cred.validUntil}
                    </p>
                  </div>
                </div>

                <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
                  {cred.description}
                </p>

                {/* PDF Document Attachment Status Strip */}
                {(() => {
                  const isCloudinaryPdf = Boolean(cred.pdfDataUrl?.includes('res.cloudinary.com'));
                  const isCloudUrlPdf = Boolean(cred.pdfDataUrl?.startsWith('https://'));
                  const isLegacyBase64 = Boolean(cred.pdfDataUrl?.startsWith('data:application/pdf'));
                  const isThisUploading = quickUploadingId === cred.id;
                  return (
                    <div className="rounded-md border border-dashed border-light-primary/35 bg-light-surface-container-low/60 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`material-symbols-outlined text-xl shrink-0 ${
                            cred.pdfDataUrl ? 'text-light-error' : 'text-light-primary'
                          }`}
                          aria-hidden="true"
                        >
                          picture_as_pdf
                        </span>
                        <div className="min-w-0">
                          <p className="font-label text-xs font-semibold text-light-on-surface truncate">
                            {cred.pdfDataUrl
                              ? `Uploaded Official PDF: ${cred.pdfFileName || 'document.pdf'}`
                              : 'Auto-Generated Branded Verification PDF Ready'}
                          </p>
                          <p className="font-body text-[11px] text-light-on-surface-variant">
                            {isCloudinaryPdf
                              ? `${cred.pdfSizeKb ?? '?'} KB · Saved on Cloudinary (Light Firestore)`
                              : isCloudUrlPdf
                                ? `${cred.pdfSizeKb ?? '?'} KB · Cloud PDF URL (Light Firestore)`
                                : isLegacyBase64
                                  ? `${cred.pdfSizeKb ?? '?'} KB · Old Firestore Base64 — Replace/Library se Cloudinary par shift karein`
                                  : 'Upload .pdf directly to Cloudinary or choose from Library'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={Boolean(quickUploadingId)}
                          onClick={() => openLibraryForCard(cred.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-surface-bright border border-light-outline-variant text-light-on-surface font-label text-label-sm hover:border-light-primary hover:text-light-primary transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                          title="Choose PDF certificate from Central Media Library"
                        >
                          <span className="material-symbols-outlined text-sm" aria-hidden="true">
                            perm_media
                          </span>
                          <span>Library</span>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(quickUploadingId)}
                          onClick={() => triggerQuickPdfUpload(cred.id)}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-light-surface-bright border border-light-outline-variant text-light-primary font-label text-label-sm hover:bg-light-primary hover:text-light-on-primary transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          <span
                            className={`material-symbols-outlined text-sm ${isThisUploading ? 'animate-spin' : ''}`}
                            aria-hidden="true"
                          >
                            {isThisUploading ? 'progress_activity' : 'upload_file'}
                          </span>
                          <span>
                            {isThisUploading
                              ? 'Uploading...'
                              : cred.pdfDataUrl
                                ? 'Replace PDF'
                                : 'Upload .PDF'}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Card Action Footer */}
              <div className="pt-gutter-sm border-t border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setViewingCred(cred)}
                    className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container cursor-pointer shadow-sm"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      visibility
                    </span>
                    <span>View Clear PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadSinglePdf(cred)}
                    className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant bg-light-surface-bright text-light-on-surface font-label text-label-sm hover:bg-light-surface-container-low cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      download
                    </span>
                    <span>Download PDF</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditModal(cred)}
                    className="px-3 py-1 rounded-full border border-light-outline-variant text-light-on-surface font-label text-label-sm hover:bg-light-surface-container-low cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteTrustCredential(cred.id)}
                    className="px-3 py-1 rounded-full text-light-error hover:bg-light-error-container/60 font-label text-label-sm cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Add / Edit Licence, Certification or Award Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingCred ? 'Edit Licence or Award' : 'Add Licence or Award PDF'}
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-light-surface-container-lowest border border-light-outline-variant shadow-2xl p-gutter-xl flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between gap-2 pb-gutter-sm border-b border-light-outline-variant/50">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-xl" aria-hidden="true">
                    workspace_premium
                  </span>
                </div>
                <div>
                  <h2 className="font-title text-title-lg text-light-on-surface">
                    {editingCred ? 'Edit Licence / Certification / Award' : 'Add Food Licence, Certificate or Award'}
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Attach official .PDF file so customers can inspect it clearly on your Landing Page
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-9 h-9 rounded-full hover:bg-light-surface-container-low flex items-center justify-center cursor-pointer"
                aria-label="Close modal"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div className="sm:col-span-2">
                <label className="block font-label text-label-md text-light-on-surface mb-1">
                  Document / Award Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. FSSAI Food Safety Registration Licence"
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
              </div>

              <div>
                <label className="block font-label text-label-md text-light-on-surface mb-1">
                  Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TrustCredentialCategory)}
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-label text-label-md text-light-on-surface mb-1">
                  Licence / Certificate / Award No. *
                </label>
                <input
                  type="text"
                  required
                  value={registrationNo}
                  onChange={(e) => setRegistrationNo(e.target.value)}
                  placeholder="e.g. 12724055000912"
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-label text-label-md text-light-on-surface mb-1">
                  Issuing Authority / Awarding Body *
                </label>
                <input
                  type="text"
                  required
                  value={issuingAuthority}
                  onChange={(e) => setIssuingAuthority(e.target.value)}
                  placeholder="e.g. Food Safety & Standards Authority of India (Govt. of UP)"
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
              </div>

              <div>
                <label className="block font-label text-label-md text-light-on-surface mb-1">
                  Issue Date
                </label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
              </div>

              <div>
                <label className="block font-label text-label-md text-light-on-surface mb-1">
                  Valid Until (Date or &quot;Lifetime&quot;)
                </label>
                <input
                  type="text"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  placeholder="e.g. 2029-03-31 or Lifetime"
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-label text-label-md text-light-on-surface mb-1">
                  Customer Assurance Summary
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Explain what this licence, certification or award guarantees to customers..."
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
              </div>
            </div>

            {/* Official PDF File Upload Box */}
            <div className="rounded-lg border-2 border-dashed border-light-primary/35 bg-light-surface-container-low p-gutter-lg flex flex-col gap-2">
              <input
                ref={modalPdfInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={handleModalPdfChange}
                className="hidden"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-md bg-light-error-container text-light-on-error-container flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                      picture_as_pdf
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="font-label text-label-md text-light-on-surface truncate">
                      {pdfDataUrl
                        ? `Attached: ${pdfFileName || 'official-document.pdf'} (${pdfSizeKb ?? '?'} KB)`
                        : 'Upload Official .PDF Certificate / Licence (Cloudinary)'}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {uploadingPdf && uploadStage
                        ? uploadStage
                        : pdfDataUrl?.includes('res.cloudinary.com')
                          ? 'Saved on Cloudinary — Firestore stores only the lightweight HTTPS URL.'
                          : pdfDataUrl?.startsWith('data:application/pdf')
                            ? 'Old Firestore Base64 PDF — click Change PDF or Library to move it to Cloudinary.'
                            : 'PDF uploads directly to Cloudinary (up to 25 MB) and saves only its URL in Firestore.'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={uploadingPdf}
                    onClick={openLibraryForModal}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-light-outline-variant bg-light-surface-bright text-light-on-surface font-label text-label-sm hover:border-light-primary hover:text-light-primary disabled:opacity-50 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      perm_media
                    </span>
                    <span>Library</span>
                  </button>
                  <button
                    type="button"
                    disabled={uploadingPdf}
                    onClick={() => modalPdfInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-secondary text-light-on-secondary font-label text-label-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  >
                    <span
                      className={`material-symbols-outlined text-base ${uploadingPdf ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    >
                      {uploadingPdf ? 'progress_activity' : 'upload_file'}
                    </span>
                    <span>
                      {uploadingPdf ? 'Uploading...' : pdfDataUrl ? 'Change PDF' : 'Choose .PDF File'}
                    </span>
                  </button>
                  {pdfDataUrl && (
                    <button
                      type="button"
                      disabled={uploadingPdf}
                      onClick={() => {
                        setPdfDataUrl(undefined);
                        setPdfFileName(undefined);
                        setPdfSizeKb(undefined);
                      }}
                      className="text-xs font-semibold text-light-error underline cursor-pointer disabled:opacity-50"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Visibility & Verification Checkboxes */}
            <div className="flex flex-wrap items-center gap-gutter-lg pt-1">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showOnLandingPage}
                  onChange={(e) => setShowOnLandingPage(e.target.checked)}
                  className="w-4 h-4 accent-light-primary"
                />
                <span className="font-label text-label-md text-light-on-surface">
                  Show on Customer Landing Page
                </span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={featuredOnHome}
                  onChange={(e) => setFeaturedOnHome(e.target.checked)}
                  className="w-4 h-4 accent-light-primary"
                />
                <span className="font-label text-label-md text-light-on-surface">
                  Feature in Home Trust Strip
                </span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={verified}
                  onChange={(e) => setVerified(e.target.checked)}
                  className="w-4 h-4 accent-light-primary"
                />
                <span className="font-label text-label-md text-light-on-surface">
                  Verified Active Seal
                </span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant/50">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-gutter-lg py-gutter-sm rounded-full border border-light-outline-variant font-label text-label-md text-light-on-surface cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-gutter-xl py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer shadow-sm"
              >
                {editingCred ? 'Save Changes' : 'Save & Publish PDF'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Crystal-Clear In-App PDF Document Viewer */}
      {viewingCred && (
        <Suspense fallback={null}>
          <PdfCredentialViewerModal
            credential={viewingCred}
            settings={settings}
            outlet={activeOutlet}
            onClose={() => setViewingCred(null)}
          />
        </Suspense>
      )}

      {/* Central Media Library PDF Picker (strictly uploads to Cloudinary) */}
      <CentralMediaUploadDrawer
        open={libraryOpen}
        onClose={() => {
          setLibraryOpen(false);
          setLibraryTargetCredId(null);
        }}
        onSelectUrl={handleLibraryPdfSelected}
        kindFilter="document"
        preferredProvider="cloudinary"
        strictProvider
        defaultCategory="certifications-pdf"
        title="Select or Upload PDF Certificate (Cloudinary)"
      />
    </div>
  );
}
