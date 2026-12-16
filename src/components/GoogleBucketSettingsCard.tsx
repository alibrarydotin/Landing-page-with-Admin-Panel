import React, { useEffect, useState } from 'react';
import { useOms } from '../context/OmsContext';
import {
  FIREBASE_PROJECT_ID,
  FIREBASE_STORAGE_BUCKET,
  FIREBASE_STORAGE_CONSOLE_URL,
  FIRESTORE_UPGRADE_URL,
} from '../firebase';
import { GoogleBucketConfig } from '../types/oms';
import {
  getResolvedGoogleBucketConfig,
  normalizeBucketName,
  sanitizeGoogleBucketConfig,
  setRuntimeGoogleBucketConfig,
  testGoogleBucketConnection,
} from '../utils/googleBucketStorage';

interface GoogleBucketSettingsCardProps {
  compact?: boolean;
}

export function GoogleBucketSettingsCard({ compact = false }: GoogleBucketSettingsCardProps) {
  const {
    settings,
    updateSettings,
    localDataMediaCount,
    migrateLocalMediaToGoogleBucket,
    showToast,
  } = useOms();

  const resolved = settings.googleBucketConfig
    ? sanitizeGoogleBucketConfig(settings.googleBucketConfig)
    : getResolvedGoogleBucketConfig();

  const [expanded, setExpanded] = useState(!compact);
  const [bucketName, setBucketName] = useState(resolved.bucketName || FIREBASE_STORAGE_BUCKET);
  const [folder, setFolder] = useState(resolved.folder || 'one-more-scoop');
  const [enabled, setEnabled] = useState(resolved.enabled);
  const [testing, setTesting] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [statusNote, setStatusNote] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  useEffect(() => {
    const next = settings.googleBucketConfig
      ? sanitizeGoogleBucketConfig(settings.googleBucketConfig)
      : getResolvedGoogleBucketConfig();
    setBucketName(next.bucketName || FIREBASE_STORAGE_BUCKET);
    setFolder(next.folder || 'one-more-scoop');
    setEnabled(next.enabled);
  }, [settings.googleBucketConfig]);

  const activeBucketDisplay = normalizeBucketName(bucketName) || FIREBASE_STORAGE_BUCKET;

  const saveConfig = (overrideEnabled?: boolean): GoogleBucketConfig => {
    const nextConfig = sanitizeGoogleBucketConfig({
      enabled: typeof overrideEnabled === 'boolean' ? overrideEnabled : enabled,
      bucketName: activeBucketDisplay,
      folder,
    });
    setRuntimeGoogleBucketConfig(nextConfig);
    updateSettings({
      ...settings,
      googleBucketConfig: nextConfig,
    });
    return nextConfig;
  };

  const handleSave = () => {
    if (enabled && !activeBucketDisplay) {
      setStatusNote({
        type: 'error',
        text: 'Please enter a valid Google / Firebase Storage Bucket name.',
      });
      return;
    }
    const saved = saveConfig(enabled);
    setEnabled(saved.enabled);
    setBucketName(saved.bucketName);
    setFolder(saved.folder || 'one-more-scoop');
    setStatusNote({
      type: saved.enabled ? 'success' : 'info',
      text: saved.enabled
        ? `Google Bucket enabled (${saved.bucketName}). All new photos & event videos will upload directly to Firebase/Google Cloud Storage.`
        : 'Google Bucket is turned off (optional). Uploads stay in compressed Firestore / local cache.',
    });
    showToast(
      saved.enabled
        ? `Google Bucket active (${saved.bucketName})`
        : 'Google Bucket storage disabled (using Firestore)'
    );
  };

  const handleTest = async () => {
    if (!activeBucketDisplay) {
      setStatusNote({
        type: 'error',
        text: 'Enter your Firebase / Google Storage Bucket name first.',
      });
      return;
    }
    setTesting(true);
    setStatusNote(null);
    const res = await testGoogleBucketConnection({
      enabled: true,
      bucketName: activeBucketDisplay,
      folder,
    });
    setTesting(false);
    if (!res.ok) {
      setStatusNote({ type: 'error', text: res.error });
      return;
    }
    saveConfig(true);
    setEnabled(true);
    setStatusNote({
      type: 'success',
      text: `Bucket "${res.bucketName}" connected & verified! Optional Google Bucket uploads are now active.`,
    });
    showToast('Google Storage Bucket connected & enabled');
  };

  const handleMigrate = async () => {
    if (!activeBucketDisplay) {
      setStatusNote({
        type: 'error',
        text: 'Enter a Google / Firebase Storage Bucket name first.',
      });
      return;
    }
    saveConfig(true);
    setEnabled(true);
    setMigrating(true);
    setStatusNote(null);
    try {
      const res = await migrateLocalMediaToGoogleBucket();
      if (res.failedCount > 0 && res.uploadedCount === 0) {
        setStatusNote({
          type: 'error',
          text: res.lastError || 'Could not migrate existing media to Google Bucket.',
        });
      } else {
        setStatusNote({
          type: 'success',
          text: `Moved ${res.uploadedCount} media asset${res.uploadedCount === 1 ? '' : 's'} to Google Storage Bucket${
            res.failedCount > 0 ? ` (${res.failedCount} skipped)` : ''
          }.`,
        });
      }
    } finally {
      setMigrating(false);
    }
  };

  return (
    <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-gutter-lg shadow-sm flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              cloud_done
            </span>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-title text-title-md text-light-on-surface">
                Google Cloud / Firebase Bucket (Optional · Blaze Plan)
              </h3>
              <span
                className={`text-[11px] font-label px-2 py-0.5 rounded-sm border ${
                  resolved.enabled && activeBucketDisplay
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant'
                }`}
              >
                {resolved.enabled && activeBucketDisplay
                  ? `Active · ${resolved.bucketName}`
                  : 'Optional · Off (Using Firestore)'}
              </span>
            </div>
            <p className="font-body text-[12px] text-light-on-surface-variant">
              When shifted to Firebase Blaze Plan (5 GB free monthly Storage tier), store menu photos, logos, banners &amp; event videos directly in your Google Cloud Bucket with zero 5 MB browser cap.
            </p>
          </div>
        </div>

        {compact && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="px-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright font-label text-label-sm text-light-primary hover:bg-light-surface-container-low cursor-pointer whitespace-nowrap"
          >
            {expanded ? 'Hide Bucket Setup' : resolved.enabled ? 'Manage Bucket' : 'Configure Google Bucket'}
          </button>
        )}
      </div>

      {expanded && (
        <div className="flex flex-col gap-3 pt-2 border-t border-light-outline-variant/50">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block font-label text-label-sm mb-1">
                Google / Firebase Storage Bucket
              </label>
              <input
                type="text"
                value={bucketName}
                onChange={(e) => setBucketName(e.target.value)}
                placeholder={FIREBASE_STORAGE_BUCKET || 'your-project.firebasestorage.app'}
                className="w-full px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-xs text-light-on-surface"
              />
            </div>
            <div>
              <label className="block font-label text-label-sm mb-1">
                Bucket Folder Prefix
              </label>
              <input
                type="text"
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                placeholder="one-more-scoop"
                className="w-full px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-xs text-light-on-surface"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-body text-light-on-surface">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="w-4 h-4 accent-light-primary"
              />
              <span>Upload new images &amp; videos to Google Bucket (optional)</span>
            </label>

            {localDataMediaCount > 0 && (
              <span className="text-[11px] font-label text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-sm">
                {localDataMediaCount} inline media item{localDataMediaCount === 1 ? '' : 's'} can be moved to Bucket
              </span>
            )}
          </div>

          <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/60 px-3 py-2 text-[11px] font-body text-light-on-surface-variant flex flex-col gap-1">
            <div>
              <strong className="text-light-on-surface">Firebase Blaze Setup Checklist (Project: {FIREBASE_PROJECT_ID}):</strong>{' '}
              1) Switch project to <strong>Blaze Plan</strong> (includes <strong>5 GB storage + 1 GB/day download free every month</strong>) · 2) Open{' '}
              <strong>Storage → Get Started</strong> · 3) Paste <code className="font-mono">storage.rules</code> into Storage Rules tab.
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-0.5">
              <a
                href={FIRESTORE_UPGRADE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-label text-light-primary underline hover:opacity-80"
              >
                Open Firebase Blaze Upgrade →
              </a>
              <a
                href={FIREBASE_STORAGE_CONSOLE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-label text-light-primary underline hover:opacity-80"
              >
                Open Firebase Storage Bucket Console →
              </a>
            </div>
          </div>

          {statusNote && (
            <div
              className={`rounded-md px-3 py-2 text-xs font-body border ${
                statusNote.type === 'success'
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                  : statusNote.type === 'error'
                    ? 'bg-red-50 text-red-900 border-red-200'
                    : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant'
              }`}
            >
              {statusNote.text}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleTest}
              disabled={testing || migrating}
              className="px-3.5 py-1.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-sm hover:opacity-95 disabled:opacity-60 cursor-pointer"
            >
              {testing ? 'Testing Bucket...' : 'Test & Enable Bucket'}
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={testing || migrating}
              className="px-3.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright text-light-on-surface font-label text-label-sm hover:bg-light-surface-container-low disabled:opacity-60 cursor-pointer"
            >
              Save Bucket Setting
            </button>

            {localDataMediaCount > 0 && (
              <button
                type="button"
                onClick={handleMigrate}
                disabled={testing || migrating}
                className="px-3.5 py-1.5 rounded-md bg-light-secondary text-light-on-secondary font-label text-label-sm hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                {migrating
                  ? 'Moving Media...'
                  : `Move ${localDataMediaCount} Existing Photo${localDataMediaCount === 1 ? '' : 's'} to Bucket`}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
