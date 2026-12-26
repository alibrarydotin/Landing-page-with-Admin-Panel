import React, { useCallback, useEffect, useState } from 'react';
import { collection, doc, limit, query } from 'firebase/firestore';
import { getDocs, updateDoc } from '../../utils/trackedFirestore';
import {
  CheckCircle2,
  CloudUpload,
  Copy,
  Database,
  ExternalLink,
  Globe,
  RefreshCw,
  Server,
  XCircle,
} from 'lucide-react';
import { auth, db } from '../../firebase';
import {
  resolveDefaultMediaProvider,
  uploadFileToCloudProvider,
} from '../../utils/cloudMediaRouter';
import { pruneLocalMediaCache } from '../../utils/cloudSync';

interface HostingOriginInfo {
  host: string;
  platform: string;
  firstSeenIso: string;
  lastSeenIso: string;
  activeSessions: number;
  totalHits: number;
  isActive: boolean;
}

interface HostingActiveResponse {
  ok: boolean;
  activeHostingCount: number;
  totalKnownHostings: number;
  platformCounts: Record<string, number>;
  hosts: HostingOriginInfo[];
  allowedOriginsCount?: number;
  serverRuntime: {
    host: string;
    platform: string;
    nodeEnv: string;
    serviceName: string;
    region: string;
    uptimeSeconds: number;
    bootedAtIso: string;
  };
  error?: string;
}

interface LegacyMediaAssetInfo {
  id: string;
  mimeType: string;
  byteSize: number;
  dataUrl: string;
}

type MigrationCloudMode = 'auto' | 'imagekit' | 'cloudinary';

interface MigrationRecordItem {
  id: string;
  provider: 'imagekit' | 'cloudinary';
  status: 'migrated' | 'failed';
  newUrl?: string;
  originalBytes: number;
  savedBytes: number;
  error?: string;
}

function normalizeMimeType(rawMime: string, dataUrl: string): string {
  const headerMatch = /^data:([^;,]+)[;,]/i.exec(dataUrl);
  let mime = (headerMatch?.[1] || rawMime || 'image/jpeg').trim().toLowerCase().split(';')[0];
  if (mime === 'image/jpg') mime = 'image/jpeg';
  if (mime === 'image/x-png') mime = 'image/png';
  if (mime.length < 3 || mime.length > 60) mime = 'image/jpeg';
  return mime;
}

function extensionForMime(mime: string): string {
  switch (mime) {
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/svg+xml':
      return 'svg';
    case 'video/mp4':
      return 'mp4';
    case 'video/webm':
      return 'webm';
    case 'video/quicktime':
      return 'mov';
    case 'application/pdf':
      return 'pdf';
    default:
      return 'jpg';
  }
}

function inferFileKind(mime: string): 'image' | 'video' | 'document' {
  if (mime.startsWith('video/')) return 'video';
  if (mime === 'application/pdf') return 'document';
  return 'image';
}

function dataUrlToFile(dataUrl: string, assetId: string, fallbackMime: string): { file: File; mimeType: string } {
  const mimeType = normalizeMimeType(fallbackMime, dataUrl);
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Invalid Base64 data URL format.');
  }
  const meta = dataUrl.slice(0, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  let bytes: Uint8Array;
  if (/;base64/i.test(meta)) {
    const binaryStr = atob(payload.replace(/\s+/g, ''));
    const len = binaryStr.length;
    bytes = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
  } else {
    const decoded = decodeURIComponent(payload);
    bytes = new TextEncoder().encode(decoded);
  }
  const safeName = assetId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'asset';
  const ext = extensionForMime(mimeType);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mimeType });
  const file = new File([blob], `${safeName}.${ext}`, { type: mimeType });
  return { file, mimeType };
}

interface ThemeClasses {
  card: string;
  subCard: string;
  muted: string;
  heading: string;
  divider: string;
  rowHover: string;
  ghostBtn: string;
}

interface HostingAndMediaAuditPanelProps {
  t: ThemeClasses;
  isOwner: boolean;
  onNotify?: (msg: string) => void;
}

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export const HostingAndMediaAuditPanel: React.FC<HostingAndMediaAuditPanelProps> = ({
  t,
  isOwner,
  onNotify,
}) => {
  const [hosting, setHosting] = useState<HostingActiveResponse | null>(null);
  const [hostingLoading, setHostingLoading] = useState(false);
  const [hostingError, setHostingError] = useState<string | null>(null);

  const [scanBusy, setScanBusy] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [cloudMode, setCloudMode] = useState<MigrationCloudMode>('auto');
  const [legacyAssets, setLegacyAssets] = useState<LegacyMediaAssetInfo[]>([]);
  const [alreadyMigratedCount, setAlreadyMigratedCount] = useState(0);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [migrationRecords, setMigrationRecords] = useState<MigrationRecordItem[]>([]);
  const [migrationProgress, setMigrationProgress] = useState<{
    done: number;
    total: number;
    currentId: string;
    currentProvider: 'imagekit' | 'cloudinary';
    stageLabel: string;
  } | null>(null);
  const [migrationCompleteAllClean, setMigrationCompleteAllClean] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const fetchActiveHostings = useCallback(async () => {
    if (!isOwner) return;
    setHostingLoading(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        setHostingError('Sign in required.');
        return;
      }
      const res = await fetch('/api/hosting/active', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = (await res.json().catch(() => ({}))) as HostingActiveResponse;
      if (!res.ok || !json.ok) {
        setHostingError(json.error || `Could not inspect active hostings (HTTP ${res.status}).`);
      } else {
        setHosting(json);
        setHostingError(null);
      }
    } catch (err) {
      setHostingError(err instanceof Error ? err.message : 'Network error loading hostings.');
    } finally {
      setHostingLoading(false);
    }
  }, [isOwner]);

  useEffect(() => {
    void fetchActiveHostings();
  }, [fetchActiveHostings]);

  const handleScanLegacyBase64 = async () => {
    setScanBusy(true);
    setAuditError(null);
    setMigrationCompleteAllClean(false);
    try {
      const snap = await getDocs(query(collection(db, 'mediaAssets'), limit(200)));
      const found: LegacyMediaAssetInfo[] = [];
      let alreadyClean = 0;
      for (const d of snap.docs) {
        const data = d.data() as { mimeType?: string; byteSize?: number; dataUrl?: string };
        const rawUrl = String(data.dataUrl || '').trim();
        if (/^https?:\/\//i.test(rawUrl)) {
          alreadyClean += 1;
          continue;
        }
        if (/^data:/i.test(rawUrl)) {
          found.push({
            id: d.id,
            mimeType: normalizeMimeType(String(data.mimeType || 'image/jpeg'), rawUrl),
            byteSize: Number(data.byteSize || rawUrl.length || 0),
            dataUrl: rawUrl,
          });
        }
      }
      setLegacyAssets(found);
      setAlreadyMigratedCount(alreadyClean);
      setScanned(true);
      onNotify?.(
        found.length === 0
          ? alreadyClean > 0
            ? `All clean! ${alreadyClean} cloud-migrated doc(s) and 0 Base64 blobs in /mediaAssets.`
            : 'Clean! Zero direct Base64 images found in /mediaAssets.'
          : `Found ${found.length} legacy Base64 file(s) ready to migrate (${alreadyClean} already on cloud).`
      );
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Failed to scan /mediaAssets.');
    } finally {
      setScanBusy(false);
    }
  };

  const resolveTargetForLegacy = (
    asset: LegacyMediaAssetInfo
  ): { provider: 'imagekit' | 'cloudinary'; category: string } => {
    const kind = inferFileKind(asset.mimeType);
    const idLower = asset.id.toLowerCase();
    const isCake =
      kind === 'image' &&
      (idLower.includes('cake-order') || idLower.includes('cake_order') || idLower.includes('custom-cake') || idLower.includes('cake'));
    const category =
      kind === 'video'
        ? 'videos'
        : kind === 'document'
        ? 'documents'
        : isCake
        ? 'customer-cake-orders'
        : 'legacy-migrated';

    if (cloudMode === 'imagekit') return { provider: 'imagekit', category };
    if (cloudMode === 'cloudinary') return { provider: 'cloudinary', category };
    return { provider: resolveDefaultMediaProvider(kind, category), category };
  };

  const handleMigrateAllToCloud = async () => {
    if (!isOwner || legacyAssets.length === 0 || migrating) return;
    const uid = auth.currentUser?.uid;
    if (!uid) {
      setConfirmOpen(false);
      setAuditError('Sign in required to migrate /mediaAssets documents.');
      return;
    }

    setConfirmOpen(false);
    setMigrating(true);
    setAuditError(null);
    setMigrationCompleteAllClean(false);
    onNotify?.(`Starting cloud migration for ${legacyAssets.length} legacy file(s)...`);

    const queue = [...legacyAssets];
    const remaining: LegacyMediaAssetInfo[] = [];
    const results: MigrationRecordItem[] = [];
    let successCount = 0;

    try {
      for (let i = 0; i < queue.length; i += 1) {
        const item = queue[i];
        const { provider, category } = resolveTargetForLegacy(item);
        setMigrationProgress({
          done: i,
          total: queue.length,
          currentId: item.id,
          currentProvider: provider,
          stageLabel: 'Preparing file...',
        });

        try {
          const { file, mimeType } = dataUrlToFile(item.dataUrl, item.id, item.mimeType);
          const uploaded = await uploadFileToCloudProvider(file, {
            provider,
            category,
            onProgress: (_pct, label) => {
              setMigrationProgress({
                done: i,
                total: queue.length,
                currentId: item.id,
                currentProvider: provider,
                stageLabel: label,
              });
            },
          });

          const newUrl = String(uploaded.publicUrl || '').trim();
          if (!/^https?:\/\//i.test(newUrl) || newUrl.length < 10 || newUrl.length > 920000) {
            throw new Error('Cloud provider did not return a valid HTTPS URL.');
          }

          setMigrationProgress({
            done: i,
            total: queue.length,
            currentId: item.id,
            currentProvider: provider,
            stageLabel: 'Updating Firestore doc...',
          });

          // Update in-place strictly matching firestore.rules isValidMediaAsset() (hasOnly 6 fields)
          // Never deletes the document so website references keep resolving seamlessly!
          await updateDoc(doc(db, 'mediaAssets', item.id), {
            dataUrl: newUrl,
            byteSize: newUrl.length,
            mimeType,
            updatedBy: uid,
          });

          const savedBytes = Math.max(0, item.byteSize - newUrl.length);
          successCount += 1;
          results.push({
            id: item.id,
            provider,
            status: 'migrated',
            newUrl,
            originalBytes: item.byteSize,
            savedBytes,
          });
        } catch (err) {
          remaining.push(item);
          results.push({
            id: item.id,
            provider,
            status: 'failed',
            originalBytes: item.byteSize,
            savedBytes: 0,
            error: err instanceof Error ? err.message : 'Upload/update failed',
          });
        }

        // Update live summary as each file completes
        setMigrationRecords([...results]);
      }

      setMigrationProgress({
        done: queue.length,
        total: queue.length,
        currentId: '',
        currentProvider: 'imagekit',
        stageLabel: 'Completed',
      });
      setLegacyAssets(remaining);
      setAlreadyMigratedCount((prev) => prev + successCount);

      if (successCount > 0) {
        // Clear old local Base64 cache entries so browser immediately shows new cloud URLs
        pruneLocalMediaCache(0);
      }

      if (remaining.length === 0 && successCount > 0) {
        setMigrationCompleteAllClean(true);
        const totalSavedKb = results.reduce((s, r) => s + r.savedBytes, 0) / 1024;
        onNotify?.(
          `All ${successCount} legacy files migrated & cleaned! Saved ${totalSavedKb.toFixed(0)} KB in Firestore.`
        );
      } else if (remaining.length > 0) {
        setAuditError(
          `Migrated ${successCount}/${queue.length}. ${remaining.length} file(s) failed and kept intact with Base64 — retry safely anytime.`
        );
        onNotify?.(`Migrated ${successCount}/${queue.length} files (${remaining.length} failed).`);
      }
    } finally {
      setMigrating(false);
    }
  };

  const totalBytes = legacyAssets.reduce((s, a) => s + a.byteSize, 0);
  const estUnitsPerFullLoad = legacyAssets.reduce(
    (s, a) => s + Math.max(1, Math.ceil(a.byteSize / 4096)),
    0
  );

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Active Hosting & Running Platforms */}
      <section className={`xl:col-span-7 ${t.card} overflow-hidden`}>
        <div className={`px-5 py-4 border-b ${t.divider} flex flex-wrap items-center justify-between gap-3`}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h2 className={`text-base font-bold ${t.heading}`}>
                Active Hosting &amp; Running Platforms
              </h2>
              <p className={`text-xs ${t.muted}`}>
                Live origins hitting this backend (zero Firestore cost)
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={hostingLoading}
            onClick={() => void fetchActiveHostings()}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 ${t.ghostBtn}`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${hostingLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4">
          {hostingError && (
            <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
              {hostingError}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className={`${t.subCard} p-3`}>
              <span className={`text-[10px] uppercase font-semibold ${t.muted}`}>Active Hosts (10m)</span>
              <p className={`text-xl font-bold font-mono mt-0.5 ${t.heading}`}>
                {hosting ? hosting.activeHostingCount : '—'}
              </p>
            </div>
            <div className={`${t.subCard} p-3`}>
              <span className={`text-[10px] uppercase font-semibold ${t.muted}`}>Total Seen</span>
              <p className={`text-xl font-bold font-mono mt-0.5 ${t.heading}`}>
                {hosting ? hosting.totalKnownHostings : '—'}
              </p>
            </div>
            <div className={`${t.subCard} p-3 col-span-2 sm:col-span-1`}>
              <span className={`text-[10px] uppercase font-semibold ${t.muted}`}>Backend Uptime</span>
              <p className="text-xl font-bold font-mono mt-0.5 text-emerald-400">
                {hosting ? formatUptime(hosting.serverRuntime.uptimeSeconds) : '—'}
              </p>
            </div>
          </div>

          {hosting && (
            <div className={`${t.subCard} px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs`}>
              <span className={`inline-flex items-center gap-1.5 ${t.heading}`}>
                <Server className="w-3.5 h-3.5 text-emerald-400" />
                <strong>{hosting.serverRuntime.platform}</strong>
                <span className={t.muted}>({hosting.serverRuntime.region})</span>
              </span>
              <span className={`font-mono text-[11px] ${t.muted}`}>
                {hosting.serverRuntime.nodeEnv} • {hosting.serverRuntime.host}
              </span>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs min-w-[460px]">
              <thead>
                <tr className={`border-b ${t.divider} text-[10px] uppercase tracking-wider ${t.muted}`}>
                  <th className="py-2 px-2">Platform / Origin</th>
                  <th className="py-2 px-2 text-center">Status</th>
                  <th className="py-2 px-2 text-center">Live Tabs</th>
                  <th className="py-2 px-2 text-right">Hits</th>
                  <th className="py-2 px-2 text-right">Last Seen</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${t.divider}`}>
                {(hosting?.hosts ?? []).map((h) => (
                  <tr key={h.host} className={t.rowHover}>
                    <td className="py-2 px-2">
                      <div className={`font-semibold ${t.heading}`}>{h.platform}</div>
                      <div className={`font-mono text-[10px] ${t.muted}`}>{h.host}</div>
                    </td>
                    <td className="py-2 px-2 text-center">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          h.isActive
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : 'bg-slate-500/15 text-slate-400 border-slate-500/30'
                        }`}
                      >
                        {h.isActive ? 'Live' : 'Idle'}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-center font-mono">{h.activeSessions}</td>
                    <td className="py-2 px-2 text-right font-mono">{h.totalHits}</td>
                    <td className={`py-2 px-2 text-right font-mono text-[10px] ${t.muted}`}>
                      {new Date(h.lastSeenIso).toLocaleTimeString('en-IN')}
                    </td>
                  </tr>
                ))}
                {hosting && hosting.hosts.length === 0 && (
                  <tr>
                    <td colSpan={5} className={`py-4 text-center ${t.muted}`}>
                      No hosting origins logged since server boot.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className={`${t.subCard} p-3.5 flex flex-col gap-2 text-[11px]`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={`font-semibold ${t.heading}`}>
                Connect Vercel / External Hosting
              </span>
              <div className="flex items-center gap-2">
                {typeof hosting?.allowedOriginsCount === 'number' && (
                  <span className={`font-mono text-[10px] ${t.muted}`}>
                    CORS allowlist: {hosting.allowedOriginsCount} origin{hosting.allowedOriginsCount === 1 ? '' : 's'}
                  </span>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    const backendOrigin =
                      typeof window !== 'undefined' && window.location.origin
                        ? window.location.origin
                        : 'https://ais-pre-mtcl6rl4csisfqes3agpi3-856761532823.asia-east1.run.app';
                    const snippet = JSON.stringify(
                      {
                        rewrites: [
                          { source: '/api/analytics/collect', destination: `${backendOrigin}/api/analytics/collect` },
                          { source: '/api/hosting/heartbeat', destination: `${backendOrigin}/api/hosting/heartbeat` },
                          { source: '/api/firewall/report-event', destination: `${backendOrigin}/api/firewall/report-event` },
                          { source: '/(.*)', destination: '/index.html' },
                        ],
                      },
                      null,
                      2
                    );
                    try {
                      await navigator.clipboard.writeText(snippet);
                      onNotify?.('Copied vercel.json rewrite config');
                    } catch {
                      onNotify?.('Could not copy automatically — use /vercel.json from repo');
                    }
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10px] font-semibold cursor-pointer ${t.ghostBtn}`}
                >
                  <Copy className="w-3 h-3" />
                  Copy vercel.json
                </button>
              </div>
            </div>
            <p className={`${t.muted} leading-relaxed`}>
              Repo me ready-to-use <code className="font-mono">vercel.json</code> add kar diya gaya hai. Vercel par redeploy karte hi <code className="font-mono">.vercel.app</code> aur custom domain ka live traffic, attack events aur active status is panel me auto-track hone lagega (ya direct mode ke liye <code className="font-mono">VITE_ANALYTICS_API_BASE</code> + <code className="font-mono">ANALYTICS_ALLOWED_ORIGINS</code> set karein).
            </p>
            <p className={`text-[10px] ${t.muted} leading-relaxed`}>
              Tip: AI Studio Dev/Preview inactive hone par sleep karta hai — 24×7 permanent tracking ke liye Vercel rewrite destination ko apni permanent Cloud Run URL se update karein.
            </p>
          </div>
        </div>
      </section>

      {/* Media Policy & Legacy Base64 Firestore Cleanup */}
      <section className={`xl:col-span-5 ${t.card} overflow-hidden flex flex-col justify-between`}>
        <div>
          <div className={`px-5 py-4 border-b ${t.divider} flex items-center gap-3`}>
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className={`text-base font-bold ${t.heading}`}>
                Media Routing &amp; Zero-Base64 Guard
              </h2>
              <p className={`text-xs ${t.muted}`}>
                Prevents Base64 blobs from spiking Firestore read units
              </p>
            </div>
          </div>

          <div className="p-5 flex flex-col gap-3 text-xs">
            <div className={`${t.subCard} p-3 flex flex-col gap-2`}>
              <div className="flex items-center justify-between">
                <span className={`font-semibold ${t.heading}`}>Cloudinary</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-400 border border-sky-500/30 font-semibold">
                  Videos · PDFs · Cake Order Images
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className={`font-semibold ${t.heading}`}>ImageKit</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-semibold">
                  All Other Images
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className={`font-semibold ${t.heading}`}>Firestore Base64 Writes</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-400 border border-rose-500/30 font-semibold">
                  Blocked (No Fallback)
                </span>
              </div>
            </div>

            {auditError && (
              <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[11px]">
                {auditError}
              </div>
            )}

            {migrationCompleteAllClean && (
              <div className="p-3 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>All Legacy Files Migrated &amp; Cleaned</span>
              </div>
            )}

            {scanned && legacyAssets.length === 0 && !migrationCompleteAllClean && (
              <div className="p-3 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Clean! Zero legacy Base64 documents found in <code className="font-mono">/mediaAssets</code>
                  {alreadyMigratedCount > 0 ? ` (${alreadyMigratedCount} cloud-linked)` : ''}.
                </span>
              </div>
            )}

            {scanned && legacyAssets.length > 0 && (
              <div className={`${t.subCard} p-3 flex flex-col gap-2`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-amber-400">
                    {legacyAssets.length} Legacy Base64 Docs Found
                  </span>
                  <span className={`font-mono text-[11px] ${t.muted}`}>
                    {(totalBytes / 1024).toFixed(0)} KB (~{estUnitsPerFullLoad} units/load)
                  </span>
                </div>
                {alreadyMigratedCount > 0 && (
                  <div className="text-[10px] text-emerald-400 font-medium">
                    {alreadyMigratedCount} doc(s) already migrated to HTTPS cloud URLs
                  </div>
                )}
                <div className="max-h-24 overflow-y-auto space-y-1 pr-1 font-mono text-[10px]">
                  {legacyAssets.slice(0, 20).map((a) => (
                    <div key={a.id} className={`flex justify-between gap-2 ${t.muted}`}>
                      <span className="truncate">{a.id}</span>
                      <span className="shrink-0">{(a.byteSize / 1024).toFixed(1)} KB</span>
                    </div>
                  ))}
                  {legacyAssets.length > 20 && (
                    <div className={t.muted}>...and {legacyAssets.length - 20} more</div>
                  )}
                </div>
              </div>
            )}

            {/* Live Progress Bar during migration */}
            {migrating && migrationProgress && (
              <div className={`${t.subCard} p-3 flex flex-col gap-2 border-sky-500/40`}>
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className={`font-bold ${t.heading}`}>
                    Migrating {migrationProgress.done}/{migrationProgress.total}
                  </span>
                  <span className="font-mono font-bold text-sky-400">
                    {migrationProgress.total > 0
                      ? Math.round((migrationProgress.done / migrationProgress.total) * 100)
                      : 0}
                    %
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-700/60 overflow-hidden">
                  <div
                    className="h-2 rounded-full bg-gradient-to-r from-sky-500 to-emerald-400 transition-all duration-300"
                    style={{
                      width: `${
                        migrationProgress.total > 0
                          ? Math.max(4, Math.round((migrationProgress.done / migrationProgress.total) * 100))
                          : 0
                      }%`,
                    }}
                  />
                </div>
                <div className={`flex items-center justify-between gap-2 text-[10px] ${t.muted}`}>
                  <span className="font-mono truncate">
                    {migrationProgress.currentId || 'Finalizing...'}
                  </span>
                  <span className="shrink-0 text-sky-400 font-semibold capitalize">
                    {migrationProgress.currentProvider} · {migrationProgress.stageLabel}
                  </span>
                </div>
              </div>
            )}

            {/* Migration Record / Summary */}
            {migrationRecords.length > 0 && (() => {
              const migratedOk = migrationRecords.filter((r) => r.status === 'migrated').length;
              const failedCnt = migrationRecords.filter((r) => r.status === 'failed').length;
              const totalSavedKb =
                migrationRecords.reduce((s, r) => s + r.savedBytes, 0) / 1024;
              return (
                <div className={`${t.subCard} p-3 flex flex-col gap-2`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`font-bold text-[11px] uppercase tracking-wider ${t.heading}`}>
                      Migration Record / Summary
                    </span>
                    <div className="flex items-center gap-2 text-[10px] font-mono">
                      <span className="text-emerald-400 font-bold">{migratedOk} OK</span>
                      {failedCnt > 0 && (
                        <span className="text-rose-400 font-bold">{failedCnt} Failed</span>
                      )}
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold">
                        Saved {totalSavedKb.toFixed(1)} KB
                      </span>
                    </div>
                  </div>
                  <div className="max-h-48 overflow-y-auto pr-1">
                    <table className="w-full text-left border-collapse text-[10px]">
                      <thead>
                        <tr className={`border-b ${t.divider} uppercase ${t.muted}`}>
                          <th className="py-1 pr-2">File ID</th>
                          <th className="py-1 px-1">Cloud</th>
                          <th className="py-1 px-1">Status</th>
                          <th className="py-1 pl-1 text-right">Saved</th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${t.divider}`}>
                        {migrationRecords.map((rec) => (
                          <tr key={rec.id} className={t.rowHover}>
                            <td className={`py-1.5 pr-2 font-mono max-w-[115px] truncate ${t.heading}`} title={rec.id}>
                              {rec.id}
                            </td>
                            <td className="py-1.5 px-1">
                              <span
                                className={`inline-flex px-1.5 py-0.5 rounded-full font-semibold border whitespace-nowrap ${
                                  rec.provider === 'cloudinary'
                                    ? 'bg-sky-500/15 text-sky-400 border-sky-500/30'
                                    : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                }`}
                              >
                                {rec.provider === 'cloudinary' ? 'Cloudinary' : 'ImageKit'}
                              </span>
                            </td>
                            <td className="py-1.5 px-1">
                              {rec.status === 'migrated' && rec.newUrl ? (
                                <a
                                  href={rec.newUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-0.5 text-emerald-400 hover:underline font-semibold whitespace-nowrap"
                                  title={rec.newUrl}
                                >
                                  URL OK <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              ) : (
                                <span
                                  className="inline-flex items-center gap-0.5 text-rose-400 font-semibold whitespace-nowrap"
                                  title={rec.error || 'Migration failed'}
                                >
                                  <XCircle className="w-2.5 h-2.5" /> Failed
                                </span>
                              )}
                            </td>
                            <td className="py-1.5 pl-1 text-right font-mono text-emerald-300 whitespace-nowrap">
                              {rec.status === 'migrated'
                                ? `-${(rec.savedBytes / 1024).toFixed(1)} KB`
                                : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>

        <div className={`px-5 py-4 border-t ${t.divider} flex flex-col gap-2.5`}>
          {isOwner && legacyAssets.length > 0 && (
            <div className="flex flex-col gap-1">
              <label
                htmlFor="migration-cloud-mode"
                className={`text-[10px] font-semibold uppercase tracking-wider ${t.muted}`}
              >
                Destination Cloud
              </label>
              <select
                id="migration-cloud-mode"
                disabled={migrating}
                value={cloudMode}
                onChange={(e) => setCloudMode(e.target.value as MigrationCloudMode)}
                className={`w-full px-3 py-2 rounded-lg text-xs font-semibold border border-slate-600/50 bg-slate-900/50 ${t.heading} focus:outline-none focus:border-sky-500 disabled:opacity-50`}
              >
                <option value="auto">Auto-Route (Recommended)</option>
                <option value="imagekit">ImageKit Only</option>
                <option value="cloudinary">Cloudinary Only</option>
              </select>
            </div>
          )}
          {isOwner && legacyAssets.length > 0 && confirmOpen && !migrating && (
            <div className="p-3 rounded-lg bg-sky-500/15 border border-sky-500/40 text-xs flex flex-col gap-2.5">
              <div className={`${t.heading} font-semibold leading-snug`}>
                Migrate <strong>{legacyAssets.length}</strong> legacy Base64 file(s) using{' '}
                <strong className="text-sky-400">
                  {cloudMode === 'auto'
                    ? 'Auto-Route (Images → ImageKit, Videos/PDFs/Cake Orders → Cloudinary)'
                    : cloudMode === 'imagekit'
                    ? 'ImageKit Only'
                    : 'Cloudinary Only'}
                </strong>
                ?
              </div>
              <p className={`text-[11px] ${t.muted} leading-relaxed`}>
                Zero documents will be deleted — each Firestore doc will be updated in-place with its verified HTTPS cloud URL so the website keeps displaying every image seamlessly.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleMigrateAllToCloud()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  Confirm &amp; Start Migration
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer ${t.ghostBtn}`}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={scanBusy || migrating}
              onClick={() => {
                setConfirmOpen(false);
                void handleScanLegacyBase64();
              }}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 ${t.ghostBtn}`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${scanBusy ? 'animate-spin' : ''}`} />
              {scanBusy ? 'Scanning...' : 'Scan /mediaAssets'}
            </button>
            {isOwner && legacyAssets.length > 0 && !confirmOpen && (
              <button
                type="button"
                disabled={migrating}
                onClick={() => setConfirmOpen(true)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                {migrating ? 'Migrating...' : `Migrate All to Cloud (${legacyAssets.length})`}
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
