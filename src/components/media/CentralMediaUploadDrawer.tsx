import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useOms } from '../../context/OmsContext';
import {
  appendMediaUploadLog,
  listCloudMediaRecords,
  normalizeMediaUrlKey,
  partitionUniqueAndDuplicateMedia,
  saveCloudMediaRecord,
} from '../../services/cloudMediaLibraryService';
import type { CloudMediaFileKind, CloudMediaRecord, CloudStorageProviderId } from '../../types/oms';
import {
  ALLOWED_MEDIA_ACCEPT,
  CLOUD_MEDIA_CATEGORIES,
  fetchCloudinaryRemoteFiles,
  fetchCloudProviderStatus,
  fetchImageKitRemoteFiles,
  formatFileBytes,
  getProviderDisplayName,
  resolveDefaultMediaProvider,
  uploadFileToCloudProvider,
  validateMediaFileClient,
} from '../../utils/cloudMediaRouter';

interface CentralMediaUploadDrawerProps {
  open: boolean;
  onClose: () => void;
  onSelectUrl: (url: string, record: CloudMediaRecord) => void;
  kindFilter?: CloudMediaFileKind | 'all';
  title?: string;
  preferredProvider?: CloudStorageProviderId;
  defaultCategory?: string;
  strictProvider?: boolean;
}

export const CentralMediaUploadDrawer: React.FC<CentralMediaUploadDrawerProps> = ({
  open,
  onClose,
  onSelectUrl,
  kindFilter = 'all',
  title = 'Select or Upload from PC',
  preferredProvider,
  defaultCategory,
  strictProvider = false,
}) => {
  const { userProfile, firebaseUser } = useAuth();
  const { setActiveModule, settings, showToast } = useOms();
  const [records, setRecords] = useState<CloudMediaRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const showToastRef = useRef(showToast);
  const defaultProviderRef = useRef(preferredProvider || settings.defaultMediaProvider);
  showToastRef.current = showToast;
  defaultProviderRef.current = preferredProvider || settings.defaultMediaProvider;
  const [search, setSearch] = useState('');
  const [selectedKind, setSelectedKind] = useState<CloudMediaFileKind | 'all'>(kindFilter);
  const [selectedProvider, setSelectedProvider] = useState<CloudStorageProviderId | 'all'>('all');

  const [uploadProvider, setUploadProvider] = useState<CloudStorageProviderId | ''>('');
  const [configuredSyncProviders, setConfiguredSyncProviders] = useState<Array<'cloudinary' | 'imagekit'>>([]);
  const [canUpload, setCanUpload] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStage, setUploadStage] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const uploaderUid = userProfile?.uid || firebaseUser?.uid || '';
  const uploaderEmail = userProfile?.email || firebaseUser?.email || '';

  useEffect(() => {
    setSelectedKind(kindFilter);
  }, [kindFilter, open]);

  const loadMediaData = useCallback(
    async (opts?: { isRefresh?: boolean }) => {
      const isRefresh = Boolean(opts?.isRefresh);
      const reqId = ++requestIdRef.current;

      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      setUploadError(null);

      try {
        const [statusResult, listResult] = await Promise.allSettled([
          fetchCloudProviderStatus(),
          listCloudMediaRecords(150, { forceRefresh: isRefresh }),
        ]);

        if (reqId !== requestIdRef.current) return;

        let activeSyncProviders: Array<'cloudinary' | 'imagekit'> = [];
        let userCanUpload = false;
        if (statusResult.status === 'fulfilled' && statusResult.value.ok) {
          const res = statusResult.value;
          userCanUpload = res.canUpload;
          setCanUpload(res.canUpload);
          activeSyncProviders = (['cloudinary', 'imagekit'] as const).filter((id) =>
            res.providers.some((p) => p.id === id && p.configured)
          );
          setConfiguredSyncProviders(activeSyncProviders);
          const preferred = preferredProvider || defaultProviderRef.current;
          const validPreferred = preferred
            ? res.providers.find((p) => p.id === preferred && p.configured)
            : undefined;
          if (strictProvider && preferredProvider) {
            setUploadProvider(validPreferred ? preferredProvider : '');
          } else {
            const firstExternal = res.providers.find((p) => !p.optional && p.configured);
            setUploadProvider(validPreferred?.id || firstExternal?.id || '');
          }
        }

        if (listResult.status === 'fulfilled') {
          let currentRecords = listResult.value;
          setRecords(currentRecords);

          // On explicit Refresh click, also sync new remote files from ImageKit/Cloudinary
          // just like the main Media Library page's Sync button.
          if (isRefresh && userCanUpload && activeSyncProviders.length > 0) {
            const targetProviders =
              selectedProvider === 'cloudinary' || selectedProvider === 'imagekit'
                ? activeSyncProviders.filter((id) => id === selectedProvider)
                : activeSyncProviders;

            if (targetProviders.length > 0) {
              const existingById = new Set(
                currentRecords.map((r) => `${r.provider}:${r.providerFileId.trim().toLowerCase()}`)
              );
              const existingByUrl = new Set(
                currentRecords.map((r) => normalizeMediaUrlKey(r.publicUrl))
              );
              let added = 0;
              let totalRemote = 0;
              const syncedNames: string[] = [];
              const newlySaved: CloudMediaRecord[] = [];

              for (const providerId of targetProviders) {
                try {
                  const remoteFiles =
                    providerId === 'cloudinary'
                      ? await fetchCloudinaryRemoteFiles()
                      : await fetchImageKitRemoteFiles();
                  totalRemote += remoteFiles.length;
                  syncedNames.push(getProviderDisplayName(providerId));

                  for (const f of remoteFiles) {
                    const idKey = `${providerId}:${f.providerFileId.trim().toLowerCase()}`;
                    const urlKey = normalizeMediaUrlKey(f.publicUrl);
                    if (existingById.has(idKey) || existingByUrl.has(urlKey)) continue;
                    existingById.add(idKey);
                    existingByUrl.add(urlKey);
                    const created = await saveCloudMediaRecord({
                      fileName: f.fileName,
                      publicUrl: f.publicUrl,
                      provider: providerId,
                      providerFileId: f.providerFileId,
                      resourceType:
                        f.resourceType ||
                        (f.fileKind === 'video' ? 'video' : f.fileKind === 'document' ? 'raw' : 'image'),
                      mimeType: f.mimeType,
                      fileKind: f.fileKind,
                      category: f.category,
                      sizeBytes: f.sizeBytes,
                      width: f.width,
                      height: f.height,
                      verified: true,
                      uploadedByUid: uploaderUid,
                      uploadedByEmail: uploaderEmail,
                    });
                    newlySaved.push(created);
                    added += 1;
                  }
                } catch {
                  // Continue refreshing remaining providers & Firestore list
                }
              }

              if (reqId !== requestIdRef.current) return;
              if (added > 0) {
                currentRecords = [...newlySaved.reverse(), ...currentRecords];
                setRecords(currentRecords);
              }
              const label = syncedNames.join(' & ');
              showToastRef.current(
                added > 0
                  ? `Synced ${added} new file(s) from ${label}.`
                  : label
                  ? `Refreshed — all ${totalRemote} file(s) from ${label} are already synced.`
                  : 'Media library refreshed.'
              );
            } else {
              showToastRef.current('Media library refreshed.');
            }
          } else if (isRefresh) {
            showToastRef.current('Media library refreshed.');
          }
        } else {
          const err = listResult.reason;
          setError(err instanceof Error ? err.message : 'Could not load Media Library.');
        }
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [selectedProvider, uploaderUid, uploaderEmail]
  );

  useEffect(() => {
    if (!open) return;
    void loadMediaData();
    return () => {
      requestIdRef.current += 1;
    };
    // Only re-fetch when drawer opens; manual filter switches stay instant client-side.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handlePcFileSelected = async (file: File) => {
    if (!canUpload) {
      setUploadError('Only Store Owner or Outlet Manager can upload files.');
      return;
    }
    if (!uploadProvider) {
      setUploadError('No cloud storage provider is connected yet. Open Full Media Library to check status.');
      return;
    }
    const check = validateMediaFileClient(file);
    if (!check.ok) {
      setUploadError(check.error);
      return;
    }

    const targetCategory =
      defaultCategory || (check.fileKind === 'document' ? 'certifications-pdf' : check.fileKind === 'video' ? 'hero-banners' : 'products');
    if (kindFilter === 'document' && check.fileKind !== 'document') {
      setUploadError('Please select a valid .PDF document.');
      return;
    }

    setUploading(true);
    setUploadProgress(5);
    setUploadStage('Starting upload...');
    setUploadError(null);

    // Enforce brand storage policy unless drawer explicitly locks a provider
    const policyProvider = resolveDefaultMediaProvider(check.fileKind, targetCategory);
    const effectiveProvider: CloudStorageProviderId = strictProvider
      ? uploadProvider
      : configuredSyncProviders.includes(policyProvider)
      ? policyProvider
      : uploadProvider;

    let cloudUrl = '';
    try {
      const drawerSectionLabel =
        CLOUD_MEDIA_CATEGORIES.find((c) => c.value === targetCategory)?.label ||
        title ||
        targetCategory ||
        'Media Library';
      const result = await uploadFileToCloudProvider(file, {
        provider: effectiveProvider,
        category: targetCategory,
        sectionTitle: drawerSectionLabel,
        onProgress: (pct, label) => {
          setUploadProgress(pct);
          setUploadStage(label);
        },
      });
      cloudUrl = result.publicUrl;
      const displayFileName = result.cloudFileName || file.name;

      let savedRecord: CloudMediaRecord = {
        id: `temp_${Date.now().toString(36)}`,
        fileName: displayFileName,
        publicUrl: result.publicUrl,
        provider: result.provider,
        providerFileId: result.providerFileId,
        resourceType: result.resourceType,
        mimeType: result.mimeType,
        fileKind: result.fileKind,
        category: targetCategory,
        sizeBytes: result.sizeBytes,
        width: result.width,
        height: result.height,
        verified: result.verified,
        uploadedByUid: uploaderUid,
        uploadedByEmail: uploaderEmail,
        createdAtIso: new Date().toISOString(),
        updatedAtIso: new Date().toISOString(),
      };

      try {
        savedRecord = await saveCloudMediaRecord({
          fileName: displayFileName,
          publicUrl: result.publicUrl,
          provider: result.provider,
          providerFileId: result.providerFileId,
          resourceType: result.resourceType,
          mimeType: result.mimeType,
          fileKind: result.fileKind,
          category: savedRecord.category,
          sizeBytes: result.sizeBytes,
          width: result.width,
          height: result.height,
          verified: result.verified,
          uploadedByUid: uploaderUid,
          uploadedByEmail: uploaderEmail,
        });
        await appendMediaUploadLog({
          action: 'upload',
          provider: result.provider,
          fileName: file.name,
          publicUrl: result.publicUrl,
          status: 'success',
          errorMessage: result.verificationWarning,
          uploadedByUid: uploaderUid,
          uploadedByEmail: uploaderEmail,
        });
        setRecords((prev) => [savedRecord, ...prev]);
        showToast(`Uploaded directly to ${getProviderDisplayName(result.provider)} & applied!`);
      } catch {
        showToast(
          `Uploaded to ${getProviderDisplayName(result.provider)}! URL applied (Firestore library save skipped).`
        );
      }

      onSelectUrl(cloudUrl, savedRecord);
      onClose();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Upload failed. Please try again.'
      );
    } finally {
      setUploading(false);
    }
  };

  const uniqueRecords = useMemo(
    () => partitionUniqueAndDuplicateMedia(records).uniqueRecords,
    [records]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return uniqueRecords.filter((rec) => {
      if (selectedKind !== 'all' && rec.fileKind !== selectedKind) return false;
      if (selectedProvider !== 'all' && rec.provider !== selectedProvider) return false;
      if (!q) return true;
      return (
        rec.fileName.toLowerCase().includes(q) ||
        rec.category.toLowerCase().includes(q) ||
        rec.publicUrl.toLowerCase().includes(q) ||
        (rec.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [uniqueRecords, search, selectedKind, selectedProvider]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-5"
      onClick={() => !uploading && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full max-w-4xl max-h-[86vh] flex flex-col rounded-2xl bg-[#fffaf4] border border-light-outline-variant shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-light-outline-variant bg-light-surface-container-low">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="material-symbols-outlined text-light-primary text-2xl shrink-0">
              perm_media
            </span>
            <div className="min-w-0">
              <h3 className="font-headline text-base sm:text-lg font-bold text-light-on-surface truncate">
                {title}
              </h3>
              <p className="text-[11px] text-light-on-surface-variant truncate">
                {uploadProvider
                  ? `Direct PC upload routes to ${getProviderDisplayName(uploadProvider)} (HTTPS verified)`
                  : 'Verified cloud-hosted HTTPS URLs stored in Firestore metadata'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept={kindFilter === 'document' ? '.pdf,application/pdf' : ALLOWED_MEDIA_ACCEPT}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handlePcFileSelected(file);
                e.target.value = '';
              }}
            />
            {uploadProvider && canUpload && (
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary text-xs font-label font-semibold hover:bg-light-primary-container disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[15px]">
                  {uploading ? 'progress_activity' : 'upload_file'}
                </span>
                {uploading ? 'Uploading...' : 'Upload from PC'}
              </button>
            )}
            <button
              type="button"
              disabled={uploading}
              onClick={() => {
                onClose();
                setActiveModule('media-library');
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-light-outline-variant bg-white text-light-on-surface text-xs font-label font-semibold hover:border-light-primary transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[15px]">open_in_new</span>
              Full Library
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-light-surface-container-high text-light-on-surface-variant cursor-pointer"
              aria-label="Close media library picker"
            >
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>
        </div>

        {(uploading || uploadError) && (
          <div className="px-5 py-2.5 border-b border-light-outline-variant bg-white">
            {uploading ? (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[11px] font-semibold text-light-primary">
                  <span>{uploadStage}</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-light-surface-container-high overflow-hidden">
                  <div
                    className="h-full bg-light-primary transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            ) : uploadError ? (
              <p className="text-xs text-red-700 font-medium">{uploadError}</p>
            ) : null}
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2.5 px-5 py-3 border-b border-light-outline-variant bg-white">
          <div className="relative flex-1 min-w-[180px]">
            <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[16px] text-light-on-surface-variant">
              search
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search filename, category, tag..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-light-outline-variant bg-[#fffaf4] text-xs text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary/25"
            />
          </div>
          <select
            value={selectedKind}
            onChange={(e) => setSelectedKind(e.target.value as CloudMediaFileKind | 'all')}
            aria-label="Filter by file type"
            className="px-2.5 py-1.5 rounded-lg border border-light-outline-variant bg-white text-xs text-light-on-surface"
          >
            <option value="all">All Types</option>
            <option value="image">Images</option>
            <option value="video">Videos</option>
            <option value="document">PDF Documents</option>
          </select>
          <select
            value={selectedProvider}
            onChange={(e) => setSelectedProvider(e.target.value as CloudStorageProviderId | 'all')}
            aria-label="Filter by cloud provider"
            className="px-2.5 py-1.5 rounded-lg border border-light-outline-variant bg-white text-xs text-light-on-surface"
          >
            <option value="all">All Providers</option>
            <option value="cloudinary">Cloudinary</option>
            <option value="cloudflare-r2">Cloudflare R2</option>
            <option value="imagekit">ImageKit</option>
            <option value="google-bucket">Google Bucket</option>
          </select>
          <button
            type="button"
            disabled={loading || refreshing || uploading}
            onClick={() => void loadMediaData({ isRefresh: true })}
            aria-label="Sync and refresh media library"
            title={
              configuredSyncProviders.length > 0 && canUpload
                ? 'Sync new uploads from connected cloud & refresh library'
                : 'Refresh media library'
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-light-outline-variant bg-white text-xs font-label font-semibold text-light-on-surface hover:border-light-primary hover:text-light-primary disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span
              className={`material-symbols-outlined text-[15px] ${
                loading || refreshing ? 'animate-spin' : ''
              }`}
            >
              {configuredSyncProviders.length > 0 && canUpload ? 'sync' : 'refresh'}
            </span>
            {refreshing
              ? 'Syncing...'
              : configuredSyncProviders.length > 0 && canUpload
              ? 'Sync & Refresh'
              : 'Refresh'}
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="py-14 flex flex-col items-center justify-center text-light-on-surface-variant gap-2">
              <span className="material-symbols-outlined animate-spin text-3xl text-light-primary">
                progress_activity
              </span>
              <p className="text-xs">Loading cloud media library...</p>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex flex-wrap items-center justify-between gap-3">
              <span>{error}</span>
              <button
                type="button"
                disabled={loading || refreshing}
                onClick={() => void loadMediaData({ isRefresh: true })}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-300 bg-white text-red-800 text-xs font-semibold hover:bg-red-100 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[15px]">refresh</span>
                Retry
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center flex flex-col items-center gap-3">
              <span className="material-symbols-outlined text-4xl text-light-on-surface-variant/50">
                cloud_off
              </span>
              <p className="text-sm font-semibold text-light-on-surface">
                No matching cloud files yet
              </p>
              <p className="text-xs text-light-on-surface-variant max-w-sm">
                Click <strong>Upload from PC</strong> above to push directly to {uploadProvider ? getProviderDisplayName(uploadProvider) : 'your connected cloud storage'} and apply the verified URL here.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={loading || refreshing}
                  onClick={() => void loadMediaData({ isRefresh: true })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-light-outline-variant bg-white text-light-on-surface text-xs font-label font-semibold hover:border-light-primary hover:text-light-primary disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <span
                    className={`material-symbols-outlined text-[16px] ${
                      loading || refreshing ? 'animate-spin' : ''
                    }`}
                  >
                    refresh
                  </span>
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    setActiveModule('media-library');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-light-primary text-light-on-primary text-xs font-label font-semibold hover:bg-light-primary-container transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">cloud_upload</span>
                  Open Media Library & Upload
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {filtered.map((rec) => (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => {
                    onSelectUrl(rec.publicUrl, rec);
                    onClose();
                  }}
                  className="group text-left flex flex-col rounded-xl border border-light-outline-variant bg-white overflow-hidden hover:border-light-primary hover:shadow-md transition-all cursor-pointer"
                >
                  <div className="aspect-square bg-light-surface-container-low relative flex items-center justify-center overflow-hidden">
                    {rec.fileKind === 'image' ? (
                      <img
                        src={rec.publicUrl}
                        alt={rec.altText || rec.fileName}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        loading="lazy"
                      />
                    ) : rec.fileKind === 'video' ? (
                      <div className="flex flex-col items-center justify-center gap-1 text-light-primary">
                        <span className="material-symbols-outlined text-4xl">movie</span>
                        <span className="text-[10px] font-semibold uppercase">Video</span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-1 text-red-700">
                        <span className="material-symbols-outlined text-4xl">picture_as_pdf</span>
                        <span className="text-[10px] font-semibold uppercase">PDF</span>
                      </div>
                    )}
                    <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/70 text-white text-[9px] font-semibold">
                      {getProviderDisplayName(rec.provider).split(' ')[0]}
                    </span>
                  </div>
                  <div className="p-2.5 flex flex-col gap-0.5">
                    <span className="text-xs font-semibold text-light-on-surface truncate">
                      {rec.fileName}
                    </span>
                    <span className="text-[10px] text-light-on-surface-variant truncate">
                      {rec.category} · {formatFileBytes(rec.sizeBytes)}
                    </span>
                    <span className="mt-1 text-[10px] font-semibold text-light-primary group-hover:underline">
                      Use this URL →
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
