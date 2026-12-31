import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FIREBASE_PROJECT_ID,
  FIRESTORE_DATABASE_ID,
  FIRESTORE_UPGRADE_URL,
  isPermissionOrSetupError,
  isQuotaExceededError,
} from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import {
  appendMediaUploadLog,
  deleteCloudMediaRecord,
  deleteMediaUploadLog,
  findMediaUrlUsagesFull,
  listCloudMediaRecords,
  listMediaUploadLogs,
  normalizeMediaUrlKey,
  partitionUniqueAndDuplicateMedia,
  saveCloudMediaRecord,
  updateCloudMediaRecord,
} from '../services/cloudMediaLibraryService';
import type {
  CloudMediaFileKind,
  CloudMediaRecord,
  CloudStorageProviderId,
  MediaUploadLogEntry,
} from '../types/oms';
import {
  ALLOWED_MEDIA_ACCEPT,
  CLOUD_MEDIA_CATEGORIES,
  deleteFileFromCloudProvider,
  fetchCloudinaryRemoteFiles,
  fetchCloudProviderStatus,
  fetchImageKitRemoteFiles,
  formatFileBytes,
  getProviderDisplayName,
  uploadFileToCloudProvider,
  validateMediaFileClient,
  type CloudProviderStatus,
} from '../utils/cloudMediaRouter';
import { bumpImageCacheVersion } from '../utils/smartCloudDedupe';

type ActiveTab = 'upload' | 'library' | 'logs';

interface QueuedUploadItem {
  localId: string;
  file: File;
  previewUrl?: string;
  fileKind: CloudMediaFileKind | 'invalid';
  validationError?: string;
  status: 'queued' | 'uploading' | 'done' | 'error';
  progress: number;
  stageLabel: string;
  errorMessage?: string;
  uploadedUrl?: string;
}

export function MediaLibraryScreen() {
  const { userProfile, isStoreOwner, firebaseUser } = useAuth();
  const {
    settings,
    updateSettings,
    menuItems,
    decorItems,
    giftItems,
    cakeExamples,
    trustCredentials,
    seoSocial,
    showToast,
  } = useOms();

  const [activeTab, setActiveTab] = useState<ActiveTab>('upload');
  const [providers, setProviders] = useState<CloudProviderStatus[]>([]);
  const [providersLoading, setProvidersLoading] = useState(true);
  const [providersError, setProvidersError] = useState<string | null>(null);
  const [canUpload, setCanUpload] = useState(false);
  const [canDelete, setCanDelete] = useState(false);

  const [selectedProvider, setSelectedProvider] = useState<CloudStorageProviderId | ''>('');
  const [category, setCategory] = useState<string>('products');
  const [isDragging, setIsDragging] = useState(false);
  const [queue, setQueue] = useState<QueuedUploadItem[]>([]);
  const [isUploadingBatch, setIsUploadingBatch] = useState(false);
  const [highlightUploadZone, setHighlightUploadZone] = useState(false);
  const [lastUploadNotice, setLastUploadNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadZoneRef = useRef<HTMLElement | null>(null);
  const postUploadTimerRef = useRef<number | null>(null);

  const [records, setRecords] = useState<CloudMediaRecord[]>([]);
  const [recordsLoading, setRecordsLoading] = useState(true);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [syncingImageKit, setSyncingImageKit] = useState(false);
  const [logs, setLogs] = useState<MediaUploadLogEntry[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [rulesBlocked, setRulesBlocked] = useState(false);
  const [quotaBlocked, setQuotaBlocked] = useState(false);
  const [deleteLogTarget, setDeleteLogTarget] = useState<MediaUploadLogEntry | null>(null);
  const [deletingLog, setDeletingLog] = useState(false);
  const [cleanDupModalOpen, setCleanDupModalOpen] = useState(false);
  const [cleaningDuplicates, setCleaningDuplicates] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterProvider, setFilterProvider] = useState<CloudStorageProviderId | 'all'>('all');
  const [filterKind, setFilterKind] = useState<CloudMediaFileKind | 'all'>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [previewRecord, setPreviewRecord] = useState<CloudMediaRecord | null>(null);
  const [editRecord, setEditRecord] = useState<CloudMediaRecord | null>(null);
  const [editFileName, setEditFileName] = useState('');
  const [editCategory, setEditCategory] = useState('general');
  const [editAltText, setEditAltText] = useState('');
  const [editTagsText, setEditTagsText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [replaceRecord, setReplaceRecord] = useState<CloudMediaRecord | null>(null);
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replaceProvider, setReplaceProvider] = useState<CloudStorageProviderId | ''>('');
  const [replaceProgress, setReplaceProgress] = useState(0);
  const [replaceStage, setReplaceStage] = useState('');
  const [replaceError, setReplaceError] = useState<string | null>(null);
  const [replacing, setReplacing] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<CloudMediaRecord | null>(null);
  const [deleteUsages, setDeleteUsages] = useState<string[]>([]);
  const [checkingUsages, setCheckingUsages] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const uploaderUid = userProfile?.uid || firebaseUser?.uid || '';
  const uploaderEmail = userProfile?.email || firebaseUser?.email || '';

  // Stable refs prevent context re-renders (e.g., showToast) from re-triggering mount effects
  const showToastRef = useRef(showToast);
  const defaultProviderRef = useRef(settings.defaultMediaProvider);
  const isStoreOwnerRef = useRef(isStoreOwner);
  const uploaderUidRef = useRef(uploaderUid);
  const hasInitialLoadedRef = useRef(false);

  useEffect(() => {
    showToastRef.current = showToast;
  }, [showToast]);
  useEffect(() => {
    defaultProviderRef.current = settings.defaultMediaProvider;
  }, [settings.defaultMediaProvider]);
  useEffect(() => {
    isStoreOwnerRef.current = isStoreOwner;
  }, [isStoreOwner]);
  useEffect(() => {
    uploaderUidRef.current = uploaderUid;
  }, [uploaderUid]);

  const refreshProviderStatus = useCallback(async (showSpinner = false) => {
    if (showSpinner) setProvidersLoading(true);
    setProvidersError(null);
    const res = await fetchCloudProviderStatus();
    if (!res.ok) {
      setProvidersError(res.error || 'Unable to verify cloud storage providers.');
      setProviders([]);
      setCanUpload(false);
      setCanDelete(false);
    } else {
      setProviders(res.providers);
      setCanUpload(res.canUpload);
      setCanDelete(res.canDelete || isStoreOwnerRef.current);

      setSelectedProvider((prev) => {
        if (prev && res.providers.some((p) => p.id === prev && p.configured)) {
          return prev;
        }
        const preferred = defaultProviderRef.current;
        if (preferred && res.providers.some((p) => p.id === preferred && p.configured)) {
          return preferred;
        }
        const firstExternal = res.providers.find((p) => !p.optional && p.configured);
        return firstExternal?.id ?? '';
      });
    }
    setProvidersLoading(false);
  }, []);

  const refreshLibrary = useCallback(async (showSpinner = false, forceRefresh = false) => {
    if (showSpinner) setRecordsLoading(true);
    setLibraryError(null);
    try {
      const list = await listCloudMediaRecords(150, { forceRefresh });
      setRecords(list);
      setRulesBlocked(false);
      setQuotaBlocked(false);
    } catch (err) {
      if (isQuotaExceededError(err)) {
        setQuotaBlocked(true);
        setLibraryError('Firestore free-tier daily read quota reached. Quota resets daily at midnight Pacific Time.');
      } else if (isPermissionOrSetupError(err)) {
        setRulesBlocked(true);
        setLibraryError('Firestore permission denied on cloudMediaLibrary. Publish firestore.rules and retry.');
      } else {
        const msg = err instanceof Error ? err.message : 'Could not load Central Media Library from Firestore.';
        setLibraryError(msg);
        showToastRef.current('Could not load Central Media Library from Firestore.');
      }
    } finally {
      setRecordsLoading(false);
    }
  }, []);

  const handleSyncFromProvider = async (
    target: 'cloudinary' | 'imagekit' | 'all'
  ) => {
    if (!canUpload) {
      showToast('Only Store Owner or Outlet Manager can sync files.');
      return;
    }
    if (quotaBlocked) {
      showToast('Firestore daily quota is reached. Retry after reset before syncing.');
      return;
    }
    if (rulesBlocked) {
      showToast('Publish firestore.rules before syncing cloud files.');
      return;
    }

    const targets: Array<'cloudinary' | 'imagekit'> =
      target === 'all'
        ? (['cloudinary', 'imagekit'] as const).filter((id) =>
            providers.some((p) => p.id === id && p.configured)
          )
        : [target];

    if (targets.length === 0) {
      showToast('No connected cloud provider selected to sync.');
      return;
    }

    setSyncingImageKit(true);
    setLibraryError(null);
    try {
      const latestRecords = await listCloudMediaRecords(150);
      const existingById = new Set(
        latestRecords.map((r) => `${r.provider}:${r.providerFileId.trim().toLowerCase()}`)
      );
      const existingByUrl = new Set(
        latestRecords.map((r) => normalizeMediaUrlKey(r.publicUrl))
      );

      let added = 0;
      let totalRemote = 0;
      const syncedNames: string[] = [];
      const newlySaved: CloudMediaRecord[] = [];

      for (const providerId of targets) {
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
      }

      setRulesBlocked(false);
      setQuotaBlocked(false);
      if (newlySaved.length > 0) {
        setRecords([...newlySaved.reverse(), ...latestRecords]);
      } else {
        setRecords(latestRecords);
      }
      const label = syncedNames.join(' & ');
      showToast(
        added > 0
          ? `Synced ${added} new file(s) from ${label} into Media Library.`
          : totalRemote === 0
            ? `No custom files found in ${label} yet (built-in demo samples are skipped).`
            : `All ${totalRemote} file(s) from ${label} are already synced.`
      );
    } catch (err) {
      const msg = isQuotaExceededError(err)
        ? 'Firestore free-tier daily quota reached. Retry after midnight Pacific Time reset.'
        : err instanceof Error
          ? err.message
          : 'Cloud sync failed.';
      if (isQuotaExceededError(err)) {
        setQuotaBlocked(true);
      } else if (isPermissionOrSetupError(err)) {
        setRulesBlocked(true);
      }
      setLibraryError(msg);
      showToast(msg);
    } finally {
      setSyncingImageKit(false);
    }
  };

  const handleConfirmDeleteLog = async () => {
    if (!deleteLogTarget || !canDelete) return;
    setDeletingLog(true);
    try {
      await deleteMediaUploadLog(deleteLogTarget.id);
      setLogs((prev) => prev.filter((l) => l.id !== deleteLogTarget.id));
      setDeleteLogTarget(null);
      showToast('Upload log entry deleted.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete log entry.');
    } finally {
      setDeletingLog(false);
    }
  };

  const refreshLogs = useCallback(async (showSpinner = false, forceRefresh = false) => {
    if (showSpinner) setLogsLoading(true);
    try {
      const list = await listMediaUploadLogs(30, {
        isOwner: isStoreOwnerRef.current,
        uid: uploaderUidRef.current,
        forceRefresh,
      });
      setLogs(list);
    } catch (err) {
      if (isQuotaExceededError(err)) {
        setQuotaBlocked(true);
      } else if (isPermissionOrSetupError(err)) {
        setRulesBlocked(true);
      }
    } finally {
      setLogsLoading(false);
    }
  }, []);

  // Run initial load strictly once per mount to avoid infinite refetch loops
  useEffect(() => {
    if (hasInitialLoadedRef.current) return;
    hasInitialLoadedRef.current = true;
    void refreshProviderStatus(true);
    void refreshLibrary(true);
    void refreshLogs(true);
  }, [refreshProviderStatus, refreshLibrary, refreshLogs]);

  // Clean up object URLs and pending post-upload refresh timer on unmount
  useEffect(() => {
    return () => {
      if (postUploadTimerRef.current !== null) {
        window.clearTimeout(postUploadTimerRef.current);
      }
      queue.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const configuredProviders = useMemo(
    () => providers.filter((p) => p.configured),
    [providers]
  );

  const selectedProviderMeta = useMemo(
    () => providers.find((p) => p.id === selectedProvider) ?? null,
    [providers, selectedProvider]
  );

  const { uniqueRecords, duplicateRecords } = useMemo(
    () => partitionUniqueAndDuplicateMedia(records),
    [records]
  );

  const handleConfirmCleanDuplicates = async () => {
    if (!canDelete || duplicateRecords.length === 0) return;
    setCleaningDuplicates(true);
    try {
      let removed = 0;
      for (const dup of duplicateRecords) {
        await deleteCloudMediaRecord(dup.id);
        removed += 1;
      }
      setRecords((prev) => {
        const removedIds = new Set(duplicateRecords.map((d) => d.id));
        return prev.filter((r) => !removedIds.has(r.id));
      });
      setCleanDupModalOpen(false);
      showToast(`Removed ${removed} duplicate library entr${removed === 1 ? 'y' : 'ies'}. Cloud files are untouched.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove duplicate entries.');
    } finally {
      setCleaningDuplicates(false);
    }
  };

  const totalSizeBytes = useMemo(
    () => uniqueRecords.reduce((sum, rec) => sum + (rec.sizeBytes || 0), 0),
    [uniqueRecords]
  );

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return uniqueRecords.filter((rec) => {
      if (filterProvider !== 'all' && rec.provider !== filterProvider) return false;
      if (filterKind !== 'all' && rec.fileKind !== filterKind) return false;
      if (filterCategory !== 'all' && rec.category !== filterCategory) return false;
      if (!q) return true;
      return (
        rec.fileName.toLowerCase().includes(q) ||
        rec.publicUrl.toLowerCase().includes(q) ||
        rec.category.toLowerCase().includes(q) ||
        rec.uploadedByEmail.toLowerCase().includes(q) ||
        (rec.altText || '').toLowerCase().includes(q) ||
        (rec.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [uniqueRecords, searchQuery, filterProvider, filterKind, filterCategory]);

  const enqueueFiles = (fileList: FileList | File[]) => {
    const incomingFiles = Array.from(fileList);
    if (incomingFiles.length === 0) return;

    const added: QueuedUploadItem[] = incomingFiles.map((file) => {
      const check = validateMediaFileClient(file);
      const previewUrl =
        check.ok && check.fileKind === 'image' ? URL.createObjectURL(file) : undefined;
      return {
        localId: `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl,
        fileKind: check.ok ? check.fileKind : 'invalid',
        validationError: check.ok ? undefined : check.error,
        status: check.ok ? 'queued' : 'error',
        progress: 0,
        stageLabel: check.ok ? 'Ready to upload' : 'Invalid file',
        errorMessage: check.ok ? undefined : check.error,
      };
    });

    setQueue((prev) => [...prev, ...added]);
  };

  const removeQueueItem = (localId: string) => {
    setQueue((prev) => {
      const found = prev.find((q) => q.localId === localId);
      if (found?.previewUrl) URL.revokeObjectURL(found.previewUrl);
      return prev.filter((q) => q.localId !== localId);
    });
  };

  const clearCompletedQueue = () => {
    setQueue((prev) => {
      prev.forEach((item) => {
        if (item.status === 'done' && item.previewUrl) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
      return prev.filter((item) => item.status !== 'done');
    });
  };

  const handleSaveDefaultProvider = (providerId: CloudStorageProviderId | '') => {
    if (!providerId) return;
    const found = providers.find((p) => p.id === providerId);
    if (!found?.configured) {
      showToast('Select a configured provider to save as default.');
      return;
    }
    updateSettings({ ...settings, defaultMediaProvider: providerId });
    setSelectedProvider(providerId);
    showToast(`Default upload provider set to ${found.name}.`);
  };

  const handleUploadAll = async () => {
    if (!canUpload) {
      showToast('Only Store Owner or Outlet Manager can upload files.');
      return;
    }
    if (!selectedProvider || !selectedProviderMeta?.configured) {
      showToast('Select a configured & connected cloud storage provider first.');
      return;
    }
    const pending = queue.filter((q) => q.status === 'queued' && !q.validationError);
    if (pending.length === 0) {
      showToast('Add at least one valid file to upload.');
      return;
    }

    setIsUploadingBatch(true);
    let successCount = 0;
    let failCount = 0;

    for (const item of pending) {
      setQueue((prev) =>
        prev.map((q) =>
          q.localId === item.localId
            ? { ...q, status: 'uploading', progress: 4, stageLabel: 'Starting...' }
            : q
        )
      );

      let cloudUploadedUrl = '';
      try {
        const activeCatLabel =
          CLOUD_MEDIA_CATEGORIES.find((c) => c.value === category)?.label || category || 'Media Library';
        const result = await uploadFileToCloudProvider(item.file, {
          provider: selectedProvider,
          category,
          sectionTitle: activeCatLabel,
          onProgress: (pct, stageLabel) => {
            setQueue((prev) =>
              prev.map((q) =>
                q.localId === item.localId
                  ? { ...q, progress: pct, stageLabel }
                  : q
              )
            );
          },
        });
        cloudUploadedUrl = result.publicUrl;

        const savedRec = await saveCloudMediaRecord({
          fileName: result.cloudFileName || item.file.name,
          publicUrl: result.publicUrl,
          provider: result.provider,
          providerFileId: result.providerFileId,
          resourceType: result.resourceType,
          mimeType: result.mimeType,
          fileKind: result.fileKind,
          category,
          sizeBytes: result.sizeBytes,
          width: result.width,
          height: result.height,
          verified: result.verified,
          uploadedByUid: uploaderUid,
          uploadedByEmail: uploaderEmail,
        });
        setRecords((prev) => [savedRec, ...prev.filter((r) => r.id !== savedRec.id)]);

        const logEntry = await appendMediaUploadLog({
          action: 'upload',
          provider: result.provider,
          fileName: item.file.name,
          publicUrl: result.publicUrl,
          status: 'success',
          errorMessage: result.verificationWarning,
          uploadedByUid: uploaderUid,
          uploadedByEmail: uploaderEmail,
        });
        if (logEntry) {
          setLogs((prev) => [logEntry, ...prev.filter((l) => l.id !== logEntry.id)].slice(0, 60));
        }

        successCount += 1;
        setQueue((prev) =>
          prev.map((q) =>
            q.localId === item.localId
              ? {
                  ...q,
                  status: 'done',
                  progress: 100,
                  stageLabel: result.verified
                    ? 'Uploaded & verified'
                    : 'Uploaded (check public access)',
                  uploadedUrl: result.publicUrl,
                }
              : q
          )
        );
      } catch (err) {
        const isPermError = isPermissionOrSetupError(err);
        const isQuotaErr = isQuotaExceededError(err);
        const msg = isQuotaErr && cloudUploadedUrl
          ? 'Uploaded to cloud provider successfully, but Firestore daily quota is reached. Copy the URL now — sync it to Media Library after quota resets.'
          : isPermError && cloudUploadedUrl
            ? 'Uploaded to cloud provider successfully, but Firestore rules (sections 27 & 28) are not published yet. Copy the URL now, then publish firestore.rules in Firebase Console.'
            : err instanceof Error
              ? err.message
              : 'Upload failed.';
        failCount += 1;

        if (isQuotaErr) {
          setQuotaBlocked(true);
        } else if (isPermError) {
          setRulesBlocked(true);
        } else {
          const errLog = await appendMediaUploadLog({
            action: 'error',
            provider: selectedProvider,
            fileName: item.file.name,
            publicUrl: cloudUploadedUrl || undefined,
            status: 'failed',
            errorMessage: msg,
            uploadedByUid: uploaderUid,
            uploadedByEmail: uploaderEmail,
          });
          if (errLog) {
            setLogs((prev) => [errLog, ...prev.filter((l) => l.id !== errLog.id)].slice(0, 60));
          }
        }

        setQueue((prev) =>
          prev.map((q) =>
            q.localId === item.localId
              ? {
                  ...q,
                  status: 'error',
                  stageLabel: cloudUploadedUrl ? 'Cloud upload done · Firestore save pending' : 'Upload failed',
                  errorMessage: msg,
                  uploadedUrl: cloudUploadedUrl || undefined,
                }
              : q
          )
        );
      }
    }

    setIsUploadingBatch(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    await refreshProviderStatus();
    if (successCount > 0 && failCount === 0) {
      const msg = `${successCount} file${successCount === 1 ? '' : 's'} uploaded & saved to Central Media Library.`;
      setLastUploadNotice(msg);
      showToast(msg);
      if (postUploadTimerRef.current !== null) {
        window.clearTimeout(postUploadTimerRef.current);
      }
      postUploadTimerRef.current = window.setTimeout(() => {
        postUploadTimerRef.current = null;
        clearCompletedQueue();
        setSearchQuery('');
        setFilterProvider('all');
        setFilterKind('all');
        setFilterCategory('all');
        setActiveTab('library');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }, 650);
    } else if (successCount > 0 && failCount > 0) {
      showToast(`${successCount} uploaded, ${failCount} failed. Check errors in queue/logs.`);
      if (postUploadTimerRef.current !== null) {
        window.clearTimeout(postUploadTimerRef.current);
      }
      postUploadTimerRef.current = window.setTimeout(() => {
        postUploadTimerRef.current = null;
        clearCompletedQueue();
      }, 650);
    } else {
      showToast('Upload failed. Provider was NOT auto-switched; see error details.');
    }
  };

  const handleCopyUrl = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      showToast('Public HTTPS URL copied to clipboard.');
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000);
    } catch {
      showToast('Could not access clipboard. Select and copy the URL manually.');
    }
  };

  const openEditModal = (rec: CloudMediaRecord) => {
    setEditRecord(rec);
    setEditFileName(rec.fileName);
    setEditCategory(rec.category);
    setEditAltText(rec.altText || '');
    setEditTagsText((rec.tags || []).join(', '));
  };

  const handleSaveEdit = async () => {
    if (!editRecord) return;
    setSavingEdit(true);
    try {
      const tags = editTagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 15);
      const updated = await updateCloudMediaRecord(editRecord, {
        fileName: editFileName.trim() || editRecord.fileName,
        category: editCategory,
        altText: editAltText.trim(),
        tags,
      });
      setRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setEditRecord(null);
      showToast('Media metadata updated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update metadata.');
    } finally {
      setSavingEdit(false);
    }
  };

  const openReplaceModal = (rec: CloudMediaRecord) => {
    setReplaceRecord(rec);
    setReplaceFile(null);
    setReplaceProgress(0);
    setReplaceStage('');
    setReplaceError(null);
    const sameProviderOk = providers.some((p) => p.id === rec.provider && p.configured);
    setReplaceProvider(
      sameProviderOk ? rec.provider : configuredProviders[0]?.id ?? ''
    );
  };

  const handleConfirmReplace = async () => {
    if (!replaceRecord || !replaceFile || !replaceProvider) return;
    const check = validateMediaFileClient(replaceFile);
    if (!check.ok) {
      setReplaceError(check.error);
      return;
    }

    setReplacing(true);
    setReplaceError(null);
    try {
      const replaceCatLabel =
        CLOUD_MEDIA_CATEGORIES.find((c) => c.value === replaceRecord.category)?.label ||
        replaceRecord.category ||
        'Media Library';
      const uploaded = await uploadFileToCloudProvider(replaceFile, {
        provider: replaceProvider,
        category: replaceRecord.category,
        sectionTitle: replaceCatLabel,
        itemTitle: replaceRecord.fileName.replace(/\.[^.]+$/, ''),
        forceFreshUpload: true,
        onProgress: (pct, stage) => {
          setReplaceProgress(pct);
          setReplaceStage(stage);
        },
      });
      bumpImageCacheVersion(uploaded.publicUrl, Date.now());
      if (replaceRecord.publicUrl) {
        bumpImageCacheVersion(replaceRecord.publicUrl);
      }

      const updated = await updateCloudMediaRecord(replaceRecord, {
        fileName: uploaded.cloudFileName || replaceFile.name,
        publicUrl: uploaded.publicUrl,
        provider: uploaded.provider,
        providerFileId: uploaded.providerFileId,
        resourceType: uploaded.resourceType,
        mimeType: uploaded.mimeType,
        fileKind: uploaded.fileKind,
        sizeBytes: uploaded.sizeBytes,
        width: uploaded.width,
        height: uploaded.height,
        verified: uploaded.verified,
      });
      setRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));

      const logEntry = await appendMediaUploadLog({
        action: 'replace',
        provider: uploaded.provider,
        fileName: `${replaceRecord.fileName} → ${replaceFile.name}`,
        publicUrl: uploaded.publicUrl,
        status: 'success',
        uploadedByUid: uploaderUid,
        uploadedByEmail: uploaderEmail,
      });
      if (logEntry) {
        setLogs((prev) => [logEntry, ...prev.filter((l) => l.id !== logEntry.id)].slice(0, 60));
      }

      setReplaceRecord(null);
      showToast('File replaced and verified. Update any hardcoded URLs if needed.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Replace failed.';
      setReplaceError(msg);
      const errLog = await appendMediaUploadLog({
        action: 'error',
        provider: replaceProvider,
        fileName: replaceFile.name,
        status: 'failed',
        errorMessage: `Replace failed: ${msg}`,
        uploadedByUid: uploaderUid,
        uploadedByEmail: uploaderEmail,
      });
      if (errLog) {
        setLogs((prev) => [errLog, ...prev.filter((l) => l.id !== errLog.id)].slice(0, 60));
      }
    } finally {
      setReplacing(false);
    }
  };

  const openDeleteModal = async (rec: CloudMediaRecord) => {
    setDeleteUsages([]);
    setDeleteError(null);
    setDeleteTarget(rec);
    setCheckingUsages(true);
    try {
      const usages = await findMediaUrlUsagesFull(rec.publicUrl, {
        settings,
        menuItems,
        decorItems,
        giftItems,
        cakeExamples,
        trustCredentials,
        seoSocial,
      });
      setDeleteUsages(usages);
    } finally {
      setCheckingUsages(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || checkingUsages || deleteUsages.length > 0 || !canDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteFileFromCloudProvider(deleteTarget);
      await deleteCloudMediaRecord(deleteTarget.id);
      const deletedId = deleteTarget.id;
      const logEntry = await appendMediaUploadLog({
        action: 'delete',
        provider: deleteTarget.provider,
        fileName: deleteTarget.fileName,
        publicUrl: deleteTarget.publicUrl,
        status: 'success',
        uploadedByUid: uploaderUid,
        uploadedByEmail: uploaderEmail,
      });
      setRecords((prev) => prev.filter((r) => r.id !== deletedId));
      if (logEntry) setLogs((prev) => [logEntry, ...prev]);
      setDeleteTarget(null);
      showToast('File permanently deleted from cloud provider & library.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Delete failed.';
      setDeleteError(msg);
      await appendMediaUploadLog({
        action: 'error',
        provider: deleteTarget.provider,
        fileName: deleteTarget.fileName,
        status: 'failed',
        errorMessage: `Delete failed: ${msg}`,
        uploadedByUid: uploaderUid,
        uploadedByEmail: uploaderEmail,
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 pb-10">
      {/* Header Banner */}
      <div className="rounded-2xl border border-light-outline-variant bg-white p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-light-primary/10 text-light-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-2xl">cloud_upload</span>
          </div>
          <div>
            <h2 className="font-headline text-xl font-bold text-light-on-surface">
              Universal File Upload & Cloud Storage Router
            </h2>
            <p className="text-xs text-light-on-surface-variant mt-0.5 leading-relaxed">
              Upload JPG, PNG, WEBP, SVG, MP4, WEBM, MOV & PDF directly to your connected cloud provider. Firestore stores <strong>only verified HTTPS URLs & metadata</strong> — never binary media.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2.5 shrink-0">
          <div className="rounded-xl bg-[#fffaf4] border border-light-outline-variant px-3.5 py-2 text-center">
            <p className="text-lg font-headline font-bold text-light-primary">{uniqueRecords.length}</p>
            <p className="text-[10px] font-label uppercase tracking-wide text-light-on-surface-variant">
              Saved Files
            </p>
          </div>
          <div className="rounded-xl bg-[#fffaf4] border border-light-outline-variant px-3.5 py-2 text-center">
            <p className="text-lg font-headline font-bold text-light-primary">
              {formatFileBytes(totalSizeBytes)}
            </p>
            <p className="text-[10px] font-label uppercase tracking-wide text-light-on-surface-variant">
              Cloud Size
            </p>
          </div>
          <div className="rounded-xl bg-[#fffaf4] border border-light-outline-variant px-3.5 py-2 text-center">
            <p className="text-lg font-headline font-bold text-emerald-700">
              {configuredProviders.length}/{providers.length || 4}
            </p>
            <p className="text-[10px] font-label uppercase tracking-wide text-light-on-surface-variant">
              Connected
            </p>
          </div>
        </div>
      </div>

      {/* Firestore Daily Read Quota Notice */}
      {quotaBlocked && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-950">
          <div className="flex items-start gap-2.5">
            <span className="material-symbols-outlined text-rose-700 text-xl shrink-0 mt-0.5">
              hourglass_disabled
            </span>
            <div>
              <p className="font-bold">
                Firestore Free-Tier Daily Read Quota Reached
              </p>
              <p className="mt-0.5 text-rose-900 leading-relaxed">
                Free daily read units (50k/day) khatam ho chuke hain — ye <strong>kal midnight Pacific Time</strong> par reset honge. Aapki files ImageKit me safely stored hain; direct ImageKit uploads abhi bhi kaam karenge.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={FIRESTORE_UPGRADE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-rose-700 text-white font-semibold hover:bg-rose-800 whitespace-nowrap"
            >
              Open Database Console
            </a>
            <button
              type="button"
              onClick={() => {
                void refreshLibrary(true, true);
                void refreshLogs(true, true);
              }}
              className="px-3 py-1.5 rounded-lg border border-rose-300 bg-white text-rose-900 font-semibold hover:bg-rose-100 cursor-pointer whitespace-nowrap"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Firestore Rules Publish Notice */}
      {rulesBlocked && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950">
          <div className="flex items-start gap-2.5">
            <span className="material-symbols-outlined text-amber-700 text-xl shrink-0 mt-0.5">
              lock
            </span>
            <div>
              <p className="font-bold">
                Firestore Rules Publish Pending for Central Media Library
              </p>
              <p className="mt-0.5 text-amber-900 leading-relaxed">
                Live database <strong>{FIRESTORE_DATABASE_ID}</strong> me sections 27 &amp; 28 (<code>/cloudMediaLibrary</code> aur <code>/mediaUploadLogs</code>) abhi publish nahi hue hain. Updated <code>firestore.rules</code> ko Firebase Console → Firestore → Rules me publish karne ke baad Retry dabayein.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIRESTORE_DATABASE_ID}/rules`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-amber-700 text-white font-semibold hover:bg-amber-800 whitespace-nowrap"
            >
              Open Rules Console
            </a>
            <button
              type="button"
              onClick={() => {
                void refreshLibrary(true, true);
                void refreshLogs(true, true);
              }}
              className="px-3 py-1.5 rounded-lg border border-amber-400 bg-white text-amber-900 font-semibold hover:bg-amber-100 cursor-pointer whitespace-nowrap"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-light-surface-container-low p-1 border border-light-outline-variant">
          {(
            [
              { id: 'upload', label: 'Upload Files', icon: 'cloud_upload' },
              { id: 'library', label: `Media Library (${uniqueRecords.length})`, icon: 'perm_media' },
              { id: 'logs', label: `Upload Logs (${logs.length})`, icon: 'history' },
            ] as Array<{ id: ActiveTab; label: string; icon: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-label font-semibold transition-all cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-light-primary text-light-on-primary shadow-xs'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            void refreshProviderStatus();
            void refreshLibrary(true, true);
            void refreshLogs(true, true);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-light-outline-variant bg-white text-xs font-label font-semibold text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]">refresh</span>
          Refresh Status
        </button>
      </div>

      {/* TAB 1: UPLOAD FILES */}
      {activeTab === 'upload' && (
        <div className="flex flex-col gap-5">
          {providersError && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
              <span className="material-symbols-outlined text-lg">error</span>
              <span>{providersError}</span>
            </div>
          )}

          {/* Step 1: Cloud Provider Selection */}
          <section className="rounded-2xl border border-light-outline-variant bg-white p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="font-headline text-base font-bold text-light-on-surface">
                  1. Select Storage Provider
                </h3>
                <p className="text-xs text-light-on-surface-variant">
                  Only configured & verified providers are enabled. Private keys stay strictly on the server.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-[11px] font-label font-semibold text-light-on-surface-variant whitespace-nowrap">
                  Default Provider:
                </label>
                <select
                  value={settings.defaultMediaProvider || ''}
                  onChange={(e) =>
                    handleSaveDefaultProvider(e.target.value as CloudStorageProviderId | '')
                  }
                  disabled={!canUpload || configuredProviders.length === 0}
                  className="px-2.5 py-1.5 rounded-lg border border-light-outline-variant bg-[#fffaf4] text-xs text-light-on-surface disabled:opacity-50"
                >
                  <option value="">None selected</option>
                  {configuredProviders.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {providersLoading ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-light-on-surface-variant">
                <span className="material-symbols-outlined animate-spin text-light-primary">
                  progress_activity
                </span>
                Checking server-side cloud provider configuration...
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
                {providers.map((p) => {
                  const isSelected = selectedProvider === p.id;
                  const isDefault = settings.defaultMediaProvider === p.id;
                  const isInteractive = p.configured && canUpload;
                  const handleSelectCard = () => {
                    if (!isInteractive) return;
                    setSelectedProvider(p.id);
                    showToast(`${p.name} selected — choose or drop files below to upload.`);
                    setHighlightUploadZone(true);
                    uploadZoneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    setTimeout(() => setHighlightUploadZone(false), 1400);
                  };
                  return (
                    <div
                      key={p.id}
                      role={isInteractive ? 'button' : undefined}
                      tabIndex={isInteractive ? 0 : -1}
                      aria-pressed={isInteractive ? isSelected : undefined}
                      onClick={handleSelectCard}
                      onKeyDown={(e) => {
                        if (isInteractive && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          handleSelectCard();
                        }
                      }}
                      className={`text-left rounded-xl p-4 border-2 transition-all flex flex-col gap-2 ${
                        !p.configured
                          ? 'border-light-outline-variant/60 bg-light-surface-container-low/60 opacity-80 cursor-not-allowed'
                          : isSelected
                            ? 'border-light-primary bg-light-primary/5 shadow-sm cursor-pointer hover:shadow-md'
                            : 'border-light-outline-variant bg-white hover:border-light-primary/50 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-bold text-light-on-surface">
                              {p.name}
                            </span>
                            {p.optional && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[9px] font-semibold uppercase">
                                Optional
                              </span>
                            )}
                            {isDefault && (
                              <span className="px-1.5 py-0.5 rounded bg-light-primary/15 text-light-primary text-[9px] font-semibold uppercase">
                                Default
                              </span>
                            )}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            p.configured
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              p.configured ? 'bg-emerald-600' : 'bg-amber-600'
                            }`}
                          />
                          {p.configured ? 'Connected' : 'Not Configured'}
                        </span>
                      </div>

                      <p className="text-[11px] text-light-on-surface-variant leading-snug">
                        {p.storageHint}
                      </p>

                      <div className="text-[10px] text-light-on-surface-variant flex flex-col gap-0.5 pt-1 border-t border-light-outline-variant/50">
                        <span>{p.verifiedMode}</span>
                        <span>
                          Limits: IMG {p.maxFileSizeMb.image} MB · VID {p.maxFileSizeMb.video} MB · PDF {p.maxFileSizeMb.document} MB
                        </span>
                        {p.publicHostHint && (
                          <span className="truncate font-mono text-[9.5px] text-light-primary">
                            {p.publicHostHint}
                          </span>
                        )}
                      </div>

                      {p.configured && (
                        <div className="mt-auto pt-2 border-t border-light-outline-variant/50 flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1 text-[10.5px] font-semibold ${
                              isSelected ? 'text-light-primary' : 'text-light-on-surface-variant'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[14px]">
                              {isSelected ? 'check_circle' : 'radio_button_unchecked'}
                            </span>
                            {isSelected ? 'Selected for Upload' : 'Click to Select'}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setFilterProvider(p.id);
                              setActiveTab('library');
                            }}
                            className="px-2 py-1 rounded-md bg-white border border-light-outline-variant text-[10px] font-semibold text-light-primary hover:border-light-primary hover:bg-light-primary/5 cursor-pointer whitespace-nowrap"
                          >
                            View Files →
                          </button>
                        </div>
                      )}

                      {!p.configured && p.missingEnvVars.length > 0 && (
                        <div className="mt-1 rounded-lg bg-amber-50 border border-amber-200 p-2 text-[10px] text-amber-900">
                          <span className="font-semibold block mb-0.5">
                            Add in Settings → Secrets:
                          </span>
                          <span className="font-mono break-all">
                            {p.missingEnvVars.join(', ')}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {!providersLoading && configuredProviders.length === 0 && (
              <div className="mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                <span className="material-symbols-outlined text-lg shrink-0 mt-0.5">info</span>
                <div>
                  <p className="font-semibold">No cloud storage providers connected yet.</p>
                  <p className="mt-0.5">
                    Add credentials for <strong>Cloudinary</strong>, <strong>Cloudflare R2</strong>, or <strong>ImageKit</strong> inside AI Studio <strong>Settings → Secrets</strong> (never paste secrets in chat or frontend code), or enable your existing optional Google Bucket card inside Settings.
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* Step 2: Category & Drag-Drop Zone */}
          <section
            ref={uploadZoneRef}
            className={`rounded-2xl border bg-white p-5 flex flex-col gap-4 transition-all duration-300 ${
              highlightUploadZone
                ? 'border-light-primary ring-4 ring-light-primary/20'
                : 'border-light-outline-variant'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-headline text-base font-bold text-light-on-surface">
                  2. Choose Category & Files
                </h3>
                <p className="text-xs text-light-on-surface-variant">
                  Multiple files supported · Drag & drop directly from your computer
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-[11px] font-label font-semibold text-light-on-surface-variant">
                  Folder Category:
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-light-outline-variant bg-[#fffaf4] text-xs text-light-on-surface"
                >
                  {CLOUD_MEDIA_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files) enqueueFiles(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`rounded-2xl border-2 border-dashed p-8 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-2 ${
                isDragging
                  ? 'border-light-primary bg-light-primary/10'
                  : 'border-light-outline-variant bg-[#fffaf4] hover:border-light-primary/60'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={ALLOWED_MEDIA_ACCEPT}
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) enqueueFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <span className="material-symbols-outlined text-4xl text-light-primary">
                upload_file
              </span>
              <p className="text-sm font-semibold text-light-on-surface">
                Drop images, videos, or PDFs here — or click to browse
              </p>
              <p className="text-[11px] text-light-on-surface-variant">
                JPG, PNG, WEBP, SVG (max 15 MB) · MP4, WEBM, MOV (max 100 MB) · PDF (max 25 MB)
              </p>
            </div>

            {/* Queue List */}
            {queue.length > 0 && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-label font-semibold text-light-on-surface">
                    Upload Queue ({queue.length})
                  </span>
                  <div className="flex items-center gap-2">
                    {queue.some((q) => q.status === 'done') && (
                      <button
                        type="button"
                        onClick={clearCompletedQueue}
                        className="px-2.5 py-1 rounded-lg border border-light-outline-variant text-[11px] font-semibold text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"
                      >
                        Clear Completed
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={
                        isUploadingBatch ||
                        !canUpload ||
                        !selectedProviderMeta?.configured ||
                        !queue.some((q) => q.status === 'queued')
                      }
                      onClick={handleUploadAll}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-light-primary text-light-on-primary text-xs font-label font-semibold hover:bg-light-primary-container disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        {isUploadingBatch ? 'progress_activity' : 'cloud_upload'}
                      </span>
                      {isUploadingBatch
                        ? 'Uploading...'
                        : `Upload to ${selectedProviderMeta?.name || 'Provider'}`}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5">
                  {queue.map((item) => (
                    <div
                      key={item.localId}
                      className="rounded-xl border border-light-outline-variant bg-white p-3 flex flex-col sm:flex-row sm:items-center gap-3"
                    >
                      <div className="w-14 h-14 rounded-lg bg-light-surface-container-low overflow-hidden flex items-center justify-center shrink-0">
                        {item.previewUrl ? (
                          <img
                            src={item.previewUrl}
                            alt={item.file.name}
                            className="w-full h-full object-cover"
                          />
                        ) : item.fileKind === 'video' ? (
                          <span className="material-symbols-outlined text-2xl text-light-primary">
                            movie
                          </span>
                        ) : item.fileKind === 'document' ? (
                          <span className="material-symbols-outlined text-2xl text-red-700">
                            picture_as_pdf
                          </span>
                        ) : (
                          <span className="material-symbols-outlined text-2xl text-red-600">
                            error
                          </span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-light-on-surface truncate">
                            {item.file.name}
                          </span>
                          <span className="text-[10px] text-light-on-surface-variant shrink-0">
                            {formatFileBytes(item.file.size)}
                          </span>
                        </div>

                        <div className="w-full h-1.5 rounded-full bg-light-surface-container-high overflow-hidden">
                          <div
                            className={`h-full transition-all duration-200 ${
                              item.status === 'error'
                                ? 'bg-red-600'
                                : item.status === 'done'
                                  ? 'bg-emerald-600'
                                  : 'bg-light-primary'
                            }`}
                            style={{ width: `${item.status === 'error' ? 100 : item.progress}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span
                            className={
                              item.status === 'error'
                                ? 'text-red-700 font-medium'
                                : item.status === 'done'
                                  ? 'text-emerald-700 font-medium'
                                  : 'text-light-on-surface-variant'
                            }
                          >
                            {item.errorMessage || item.stageLabel}
                          </span>
                          {item.uploadedUrl && (
                            <button
                              type="button"
                              onClick={() => handleCopyUrl(item.localId, item.uploadedUrl!)}
                              className="text-light-primary font-semibold hover:underline shrink-0 cursor-pointer"
                            >
                              {copiedId === item.localId ? 'Copied!' : 'Copy URL'}
                            </button>
                          )}
                        </div>
                      </div>

                      {item.status !== 'uploading' && (
                        <button
                          type="button"
                          onClick={() => removeQueueItem(item.localId)}
                          className="p-1.5 rounded-lg text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer self-end sm:self-center"
                          aria-label="Remove from queue"
                        >
                          <span className="material-symbols-outlined text-[18px]">close</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: CENTRAL MEDIA LIBRARY */}
      {activeTab === 'library' && (
        <div className="flex flex-col gap-4">
          {lastUploadNotice && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
              <div className="flex items-center gap-2 font-semibold">
                <span className="material-symbols-outlined text-[18px] text-emerald-600">
                  check_circle
                </span>
                <span>{lastUploadNotice}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLastUploadNotice(null);
                    setActiveTab('upload');
                  }}
                  className="px-3 py-1 rounded-lg bg-emerald-700 text-white font-semibold hover:bg-emerald-800 cursor-pointer"
                >
                  Upload More
                </button>
                <button
                  type="button"
                  onClick={() => setLastUploadNotice(null)}
                  className="p-1 rounded-md text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                  aria-label="Dismiss upload notice"
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
              </div>
            </div>
          )}
          <div className="rounded-2xl border border-light-outline-variant bg-white p-4 flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[17px] text-light-on-surface-variant">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search file name, URL, tags, category, uploader email..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-light-outline-variant bg-[#fffaf4] text-xs text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary/25"
              />
            </div>

            <select
              value={filterProvider}
              onChange={(e) => setFilterProvider(e.target.value as CloudStorageProviderId | 'all')}
              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-xs"
            >
              <option value="all">All Providers</option>
              <option value="cloudinary">Cloudinary</option>
              <option value="cloudflare-r2">Cloudflare R2</option>
              <option value="imagekit">ImageKit</option>
              <option value="google-bucket">Google Bucket</option>
            </select>

            <select
              value={filterKind}
              onChange={(e) => setFilterKind(e.target.value as CloudMediaFileKind | 'all')}
              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-xs"
            >
              <option value="all">All Types</option>
              <option value="image">Images</option>
              <option value="video">Videos</option>
              <option value="document">PDF Documents</option>
            </select>

            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-xs"
            >
              <option value="all">All Categories</option>
              {CLOUD_MEDIA_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>

            {canDelete && duplicateRecords.length > 0 && (
              <button
                type="button"
                disabled={cleaningDuplicates || quotaBlocked || rulesBlocked}
                onClick={() => setCleanDupModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs font-label font-semibold hover:bg-amber-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px]">
                  auto_fix_high
                </span>
                Clean Duplicates ({duplicateRecords.length})
              </button>
            )}

            {(() => {
              const isCloudinaryReady = providers.some(
                (p) => p.id === 'cloudinary' && p.configured
              );
              const isImageKitReady = providers.some(
                (p) => p.id === 'imagekit' && p.configured
              );

              let syncTarget: 'cloudinary' | 'imagekit' | 'all' | null = null;
              let syncLabel = '';
              if (filterProvider === 'cloudinary' && isCloudinaryReady) {
                syncTarget = 'cloudinary';
                syncLabel = 'Sync from Cloudinary';
              } else if (filterProvider === 'imagekit' && isImageKitReady) {
                syncTarget = 'imagekit';
                syncLabel = 'Sync from ImageKit';
              } else if (filterProvider === 'all') {
                if (isCloudinaryReady && isImageKitReady) {
                  syncTarget = 'all';
                  syncLabel = 'Sync Connected Cloud';
                } else if (isCloudinaryReady) {
                  syncTarget = 'cloudinary';
                  syncLabel = 'Sync from Cloudinary';
                } else if (isImageKitReady) {
                  syncTarget = 'imagekit';
                  syncLabel = 'Sync from ImageKit';
                }
              }

              if (!syncTarget) return null;
              return (
                <button
                  type="button"
                  disabled={syncingImageKit || !canUpload || quotaBlocked || rulesBlocked}
                  onClick={() => void handleSyncFromProvider(syncTarget!)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-light-primary text-light-on-primary text-xs font-label font-semibold hover:bg-light-primary-container disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {syncingImageKit ? 'progress_activity' : 'sync'}
                  </span>
                  {syncingImageKit ? 'Syncing...' : syncLabel}
                </button>
              );
            })()}
          </div>

          {libraryError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 flex items-center gap-2">
              <span className="material-symbols-outlined text-lg shrink-0">error</span>
              <span>{libraryError}</span>
            </div>
          )}

          {recordsLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-light-on-surface-variant">
              <span className="material-symbols-outlined animate-spin text-3xl text-light-primary">
                progress_activity
              </span>
              Loading saved cloud media records...
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="rounded-2xl border border-light-outline-variant bg-white py-14 px-6 text-center flex flex-col items-center gap-2.5">
              <span className="material-symbols-outlined text-4xl text-light-on-surface-variant/50">
                folder_open
              </span>
              <p className="text-sm font-semibold text-light-on-surface">
                No files match your filters
              </p>
              <p className="text-xs text-light-on-surface-variant max-w-md">
                {(() => {
                  const selectedMeta =
                    filterProvider !== 'all'
                      ? providers.find((p) => p.id === filterProvider)
                      : null;
                  if (filterProvider === 'cloudinary') {
                    return selectedMeta?.configured ? (
                      <>
                        Upload files in the &ldquo;Upload Files&rdquo; tab or click <strong>Sync from Cloudinary</strong> to import existing files from your Cloudinary account with Preview &amp; Delete controls.
                      </>
                    ) : (
                      <>
                        <strong>Cloudinary</strong> is not configured yet. Add its secrets in AI Studio <strong>Settings → Secrets</strong> and click <strong>Refresh Status</strong>.
                      </>
                    );
                  }
                  if (filterProvider === 'imagekit') {
                    return selectedMeta?.configured ? (
                      <>
                        Upload files in the &ldquo;Upload Files&rdquo; tab or click <strong>Sync from ImageKit</strong> to import existing files from your ImageKit account with Preview &amp; Delete controls.
                      </>
                    ) : (
                      <>
                        <strong>ImageKit</strong> is not configured yet. Add its secrets in AI Studio <strong>Settings → Secrets</strong> and click <strong>Refresh Status</strong>.
                      </>
                    );
                  }
                  if (filterProvider === 'cloudflare-r2') {
                    return selectedMeta?.configured ? (
                      <>
                        No files saved from <strong>Cloudflare R2</strong> yet. Upload files directly in the &ldquo;Upload Files&rdquo; tab.
                      </>
                    ) : (
                      <>
                        <strong>Cloudflare R2</strong> is not configured yet. Add R2 secrets in AI Studio <strong>Settings → Secrets</strong> to connect.
                      </>
                    );
                  }
                  if (filterProvider === 'google-bucket') {
                    return selectedMeta?.configured ? (
                      <>
                        No files saved from <strong>Google Cloud Storage Bucket</strong> yet. Upload manually in the &ldquo;Upload Files&rdquo; tab.
                      </>
                    ) : (
                      <>
                        <strong>Google Cloud Storage Bucket</strong> is optional and currently disabled in Settings → Google Bucket card.
                      </>
                    );
                  }
                  return (
                    <>
                      Upload files in the &ldquo;Upload Files&rdquo; tab or click <strong>Sync Connected Cloud</strong> to import existing files from your connected cloud accounts with Preview &amp; Delete controls.
                    </>
                  );
                })()}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredRecords.map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-2xl border border-light-outline-variant bg-white overflow-hidden flex flex-col shadow-xs"
                >
                  <button
                    type="button"
                    onClick={() => setPreviewRecord(rec)}
                    className="aspect-[16/10] bg-light-surface-container-low relative flex items-center justify-center overflow-hidden cursor-pointer group"
                  >
                    {rec.fileKind === 'image' ? (
                      <img
                        src={rec.publicUrl}
                        alt={rec.altText || rec.fileName}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        loading="lazy"
                      />
                    ) : rec.fileKind === 'video' ? (
                      <div className="flex flex-col items-center gap-1 text-light-primary">
                        <span className="material-symbols-outlined text-5xl">play_circle</span>
                        <span className="text-[11px] font-semibold">Preview Video</span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-red-700">
                        <span className="material-symbols-outlined text-5xl">picture_as_pdf</span>
                        <span className="text-[11px] font-semibold">Preview PDF</span>
                      </div>
                    )}
                    <div className="absolute top-2 left-2 flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-full bg-black/75 text-white text-[10px] font-semibold">
                        {getProviderDisplayName(rec.provider).split(' ')[0]}
                      </span>
                      {rec.verified && (
                        <span className="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-semibold">
                          Verified
                        </span>
                      )}
                    </div>
                  </button>

                  <div className="p-3.5 flex flex-col gap-2 flex-1">
                    <div>
                      <h4 className="text-xs font-bold text-light-on-surface truncate" title={rec.fileName}>
                        {rec.fileName}
                      </h4>
                      <p className="text-[10.5px] text-light-on-surface-variant mt-0.5">
                        {rec.category} · {rec.fileKind.toUpperCase()} · {formatFileBytes(rec.sizeBytes)}
                      </p>
                      <p className="text-[10px] text-light-on-surface-variant mt-0.5 truncate" title={rec.uploadedByEmail}>
                        {new Date(rec.createdAtIso).toLocaleDateString()} · {rec.uploadedByEmail}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 bg-[#fffaf4] border border-light-outline-variant rounded-lg px-2 py-1">
                      <span className="text-[10px] font-mono text-light-on-surface-variant truncate flex-1">
                        {rec.publicUrl}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyUrl(rec.id, rec.publicUrl)}
                        className="text-[10px] font-semibold text-light-primary hover:underline shrink-0 cursor-pointer"
                      >
                        {copiedId === rec.id ? 'Copied' : 'Copy'}
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 pt-1 mt-auto">
                      <button
                        type="button"
                        disabled={!canUpload}
                        onClick={() => openEditModal(rec)}
                        className="flex-1 py-1.5 rounded-lg border border-light-outline-variant text-[11px] font-semibold text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-40 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={!canUpload}
                        onClick={() => openReplaceModal(rec)}
                        className="flex-1 py-1.5 rounded-lg border border-light-outline-variant text-[11px] font-semibold text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-40 cursor-pointer"
                      >
                        Replace
                      </button>
                      <button
                        type="button"
                        disabled={!canDelete}
                        onClick={() => openDeleteModal(rec)}
                        title={canDelete ? 'Delete file' : 'Store Owner only'}
                        className="px-2.5 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-40 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px] leading-none">
                          delete
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: UPLOAD LOGS */}
      {activeTab === 'logs' && (
        <div className="rounded-2xl border border-light-outline-variant bg-white overflow-hidden">
          {logsLoading ? (
            <div className="py-12 text-center text-xs text-light-on-surface-variant">
              Loading audit logs...
            </div>
          ) : logs.length === 0 ? (
            <div className="py-12 text-center text-xs text-light-on-surface-variant">
              No upload logs recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-light-surface-container-low text-light-on-surface-variant font-label text-[10.5px] uppercase">
                  <tr>
                    <th className="px-4 py-3">Date & Time</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Provider</th>
                    <th className="px-4 py-3">File Name</th>
                    <th className="px-4 py-3">Admin Email</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Details / Error</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/60">
                  {logs.map((log) => {
                    const matchedRecord = log.publicUrl
                      ? records.find((r) => r.publicUrl === log.publicUrl)
                      : undefined;
                    return (
                      <tr key={log.id} className="hover:bg-[#fffaf4]">
                        <td className="px-4 py-2.5 whitespace-nowrap text-[11px] text-light-on-surface-variant">
                          {new Date(log.createdAtIso).toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 capitalize font-semibold">{log.action}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          {getProviderDisplayName(log.provider)}
                        </td>
                        <td className="px-4 py-2.5 max-w-[200px] truncate" title={log.fileName}>
                          {log.fileName}
                        </td>
                        <td className="px-4 py-2.5 text-[11px]">{log.uploadedByEmail}</td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              log.status === 'success'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-[11px] max-w-[240px] truncate text-light-on-surface-variant" title={log.errorMessage || log.publicUrl || ''}>
                          {log.errorMessage || log.publicUrl || '—'}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {log.publicUrl && (
                              <button
                                type="button"
                                onClick={() => handleCopyUrl(log.id, log.publicUrl!)}
                                className="px-2 py-1 rounded-md border border-light-outline-variant text-[10.5px] font-semibold text-light-primary hover:bg-light-primary/5 cursor-pointer"
                              >
                                {copiedId === log.id ? 'Copied' : 'Copy'}
                              </button>
                            )}
                            {matchedRecord && canDelete && (
                              <button
                                type="button"
                                onClick={() => openDeleteModal(matchedRecord)}
                                title="Delete file from cloud & library"
                                className="px-2 py-1 rounded-md border border-red-200 text-[10.5px] font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                              >
                                Delete File
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={!canDelete}
                              onClick={() => setDeleteLogTarget(log)}
                              title={canDelete ? 'Delete log entry' : 'Store Owner only'}
                              className="p-1 rounded-md border border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-40 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[15px] leading-none">
                                delete
                              </span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* PREVIEW MODAL */}
      {previewRecord && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/70 p-4"
          onClick={() => setPreviewRecord(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[88vh] bg-white rounded-2xl overflow-hidden flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3 border-b border-light-outline-variant flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="font-headline font-bold text-sm truncate">
                  {previewRecord.fileName}
                </h4>
                <p className="text-[11px] text-light-on-surface-variant">
                  {getProviderDisplayName(previewRecord.provider)} · {formatFileBytes(previewRecord.sizeBytes)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRecord(null)}
                className="p-1.5 rounded-lg hover:bg-light-surface-container-low cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="p-4 flex-1 overflow-auto bg-[#1b1412] flex items-center justify-center min-h-[280px]">
              {previewRecord.fileKind === 'image' ? (
                <img
                  src={previewRecord.publicUrl}
                  alt={previewRecord.altText || previewRecord.fileName}
                  className="max-h-[65vh] max-w-full rounded-lg object-contain"
                />
              ) : previewRecord.fileKind === 'video' ? (
                <video
                  src={previewRecord.publicUrl}
                  controls
                  className="max-h-[65vh] max-w-full rounded-lg"
                />
              ) : (
                <iframe
                  src={previewRecord.publicUrl}
                  title={previewRecord.fileName}
                  className="w-full h-[65vh] bg-white rounded-lg"
                />
              )}
            </div>
            <div className="px-5 py-3 border-t border-light-outline-variant flex items-center gap-2 bg-[#fffaf4]">
              <input
                readOnly
                value={previewRecord.publicUrl}
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-light-outline-variant bg-white text-[11px] font-mono"
              />
              <button
                type="button"
                onClick={() => handleCopyUrl(previewRecord.id, previewRecord.publicUrl)}
                className="px-3.5 py-1.5 rounded-lg bg-light-primary text-light-on-primary text-xs font-semibold cursor-pointer"
              >
                {copiedId === previewRecord.id ? 'Copied!' : 'Copy URL'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT METADATA MODAL */}
      {editRecord && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/55 p-4"
          onClick={() => setEditRecord(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl p-5 shadow-2xl flex flex-col gap-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="font-headline text-base font-bold text-light-on-surface">
              Edit Media Metadata
            </h4>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold">File Name</span>
              <input
                value={editFileName}
                onChange={(e) => setEditFileName(e.target.value)}
                className="px-3 py-2 rounded-lg border border-light-outline-variant text-xs"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold">Category</span>
              <select
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                className="px-3 py-2 rounded-lg border border-light-outline-variant text-xs"
              >
                {CLOUD_MEDIA_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold">Alt Text (SEO & Accessibility)</span>
              <input
                value={editAltText}
                onChange={(e) => setEditAltText(e.target.value)}
                placeholder="Belgian dark truffle gelato scoop..."
                className="px-3 py-2 rounded-lg border border-light-outline-variant text-xs"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold">Tags (comma separated)</span>
              <input
                value={editTagsText}
                onChange={(e) => setEditTagsText(e.target.value)}
                placeholder="chocolate, hero, summer"
                className="px-3 py-2 rounded-lg border border-light-outline-variant text-xs"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditRecord(null)}
                className="px-4 py-2 rounded-lg border border-light-outline-variant text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingEdit}
                onClick={handleSaveEdit}
                className="px-4 py-2 rounded-lg bg-light-primary text-light-on-primary text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REPLACE FILE MODAL */}
      {replaceRecord && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/55 p-4"
          onClick={() => !replacing && setReplaceRecord(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl p-5 shadow-2xl flex flex-col gap-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="font-headline text-base font-bold text-light-on-surface">
              Replace File
            </h4>
            <p className="text-xs text-light-on-surface-variant">
              Uploading a replacement updates <strong>{replaceRecord.fileName}</strong> with a newly verified HTTPS URL in the Central Media Library.
            </p>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold">Target Provider</span>
              <select
                value={replaceProvider}
                onChange={(e) =>
                  setReplaceProvider(e.target.value as CloudStorageProviderId | '')
                }
                disabled={replacing}
                className="px-3 py-2 rounded-lg border border-light-outline-variant text-xs"
              >
                <option value="">Select configured provider</option>
                {configuredProviders.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <input
              type="file"
              accept={ALLOWED_MEDIA_ACCEPT}
              disabled={replacing}
              onChange={(e) => {
                setReplaceFile(e.target.files?.[0] ?? null);
                setReplaceError(null);
              }}
              className="text-xs"
            />
            {replacing && (
              <div className="flex flex-col gap-1">
                <div className="w-full h-1.5 rounded-full bg-light-surface-container-high overflow-hidden">
                  <div
                    className="h-full bg-light-primary transition-all"
                    style={{ width: `${replaceProgress}%` }}
                  />
                </div>
                <span className="text-[11px] text-light-on-surface-variant">{replaceStage}</span>
              </div>
            )}
            {replaceError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                {replaceError}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={replacing}
                onClick={() => setReplaceRecord(null)}
                className="px-4 py-2 rounded-lg border border-light-outline-variant text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={replacing || !replaceFile || !replaceProvider}
                onClick={handleConfirmReplace}
                className="px-4 py-2 rounded-lg bg-light-primary text-light-on-primary text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {replacing ? 'Replacing...' : 'Confirm Replace'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SAFE DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/55 p-4"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl p-5 shadow-2xl flex flex-col gap-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-red-700">
              <span className="material-symbols-outlined text-2xl">warning</span>
              <h4 className="font-headline text-base font-bold">
                {deleteUsages.length > 0 ? 'Deletion Blocked — File In Use' : 'Confirm Permanent Delete'}
              </h4>
            </div>

            {checkingUsages ? (
              <div className="py-4 flex items-center gap-2 text-xs text-light-on-surface-variant">
                <span className="material-symbols-outlined animate-spin text-light-primary text-lg">
                  progress_activity
                </span>
                Scanning website sections, catalogue, venues & equipment...
              </div>
            ) : deleteUsages.length > 0 ? (
              <div className="text-xs text-light-on-surface flex flex-col gap-2">
                <p>
                  <strong>{deleteTarget.fileName}</strong> is currently used by the live website. Remove or replace it in these sections first:
                </p>
                <ul className="list-disc pl-5 bg-amber-50 border border-amber-200 rounded-lg p-3 text-amber-900 space-y-1">
                  {deleteUsages.map((u) => (
                    <li key={u}>{u}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-xs text-light-on-surface-variant">
                This will permanently remove <strong>{deleteTarget.fileName}</strong> from{' '}
                <strong>{getProviderDisplayName(deleteTarget.provider)}</strong> and delete its record from the Central Media Library. This action cannot be undone.
              </p>
            )}

            {deleteError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                {deleteError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-light-outline-variant text-xs font-semibold cursor-pointer"
              >
                {deleteUsages.length > 0 ? 'Close' : 'Cancel'}
              </button>
              {!checkingUsages && deleteUsages.length === 0 && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="px-4 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-800 disabled:opacity-50 cursor-pointer"
                >
                  {deleting ? 'Deleting...' : 'Delete Permanently'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DELETE LOG CONFIRMATION MODAL */}
      {deleteLogTarget && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/55 p-4"
          onClick={() => !deletingLog && setDeleteLogTarget(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl p-5 shadow-2xl flex flex-col gap-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-red-700">
              <span className="material-symbols-outlined text-2xl">delete</span>
              <h4 className="font-headline text-base font-bold">
                Delete Upload Log Entry?
              </h4>
            </div>
            <p className="text-xs text-light-on-surface-variant leading-relaxed">
              This removes the log entry for <strong>{deleteLogTarget.fileName}</strong> from Upload Logs. It does <strong>not</strong> delete the actual file from {getProviderDisplayName(deleteLogTarget.provider)}.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingLog}
                onClick={() => setDeleteLogTarget(null)}
                className="px-4 py-2 rounded-lg border border-light-outline-variant text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingLog}
                onClick={handleConfirmDeleteLog}
                className="px-4 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-800 disabled:opacity-50 cursor-pointer"
              >
                {deletingLog ? 'Deleting...' : 'Delete Log'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* CLEAN DUPLICATE METADATA CONFIRMATION MODAL */}
      {cleanDupModalOpen && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/55 p-4"
          onClick={() => !cleaningDuplicates && setCleanDupModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl p-5 shadow-2xl flex flex-col gap-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-amber-800">
              <span className="material-symbols-outlined text-2xl">auto_fix_high</span>
              <h4 className="font-headline text-base font-bold">
                Remove {duplicateRecords.length} Duplicate Metadata Entr{duplicateRecords.length === 1 ? 'y' : 'ies'}?
              </h4>
            </div>
            <p className="text-xs text-light-on-surface-variant leading-relaxed">
              This keeps the newest record for each image and deletes only the extra duplicate entries from Firestore. It does <strong>not</strong> delete any real files from ImageKit or Cloudinary.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={cleaningDuplicates}
                onClick={() => setCleanDupModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-light-outline-variant text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={cleaningDuplicates}
                onClick={handleConfirmCleanDuplicates}
                className="px-4 py-2 rounded-lg bg-amber-700 text-white text-xs font-semibold hover:bg-amber-800 disabled:opacity-50 cursor-pointer"
              >
                {cleaningDuplicates ? 'Cleaning...' : 'Remove Duplicates'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
