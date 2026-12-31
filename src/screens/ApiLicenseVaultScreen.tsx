import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  limit,
  query,
  serverTimestamp,
} from 'firebase/firestore';
import {
  deleteDoc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
} from '../utils/trackedFirestore';
import QRCode from 'qrcode';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileCode2,
  HardDrive,
  IndianRupee,
  KeyRound,
  Lock,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Unlock,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import {
  db,
  FIRESTORE_UPGRADE_URL,
  handleFirestoreError,
  isQuotaExceededError,
  logFirestoreError,
  OperationType,
} from '../firebase';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  clearLocalManualLimits,
  DEFAULT_FIREWALL_CONFIG,
  saveLocalManualLimits,
  useFirewallConfig,
  type FirewallConfig,
} from '../components/firewall/PublicFirewallBanner';
import { updateSharedChannelValue } from '../utils/firestoreSubscriptionHub';
import { HostingAndMediaAuditPanel } from '../components/firewall/HostingAndMediaAuditPanel';
import {
  detectServicePresetId,
  VAULT_SERVICE_PRESETS,
  VaultEntryModal,
  type VaultEntryDraft,
  type VaultSavePayload,
} from '../components/firewall/VaultEntryModal';
import {
  buildOtpAuthUri,
  decryptTotpSecret,
  encryptTotpSecret,
  formatSecretForDisplay,
  generateBase32Secret,
  getTotpSecondsRemaining,
  VAULT_LOCKOUT_MS,
  VAULT_MAX_FAILED_ATTEMPTS,
  VAULT_TOTP_ACCOUNT,
  VAULT_TOTP_ISSUER,
  verifyTotpCode,
} from '../utils/totp';
import {
  calculateIndiaBillingEstimate,
  DEFAULT_ALERT_BLOCKED_THRESHOLD,
  DEFAULT_ALERT_READS_THRESHOLD,
  DEFAULT_AUTO_CUTOFF_READS,
  DEFAULT_RATE_LIMIT_MAX_PER_MIN,
  DEFAULT_SHIELD_QUERY_LIMIT,
  DEFAULT_USD_TO_INR,
  FIREBASE_BILLING_MODEL_META,
  FIREBASE_FREE_LIMITS,
  FIREBASE_OVERAGE_USD_PER_100K,
  flushQuotaDeltas,
  getDailyStatsDocId,
  getPacificResetInfo,
  getTodayDateKey,
  getTodayEnterpriseBreakdown,
  subscribeLocalQuotaBreakdown,
  subscribePendingQuotaCount,
  syncObservedDailyReads,
  syncRuntimeFirewallState,
  type DailyEnterpriseBreakdown,
  type DailyQuotaStats,
  type FirewallEventCode,
  type PacificResetInfo,
} from '../utils/firebaseQuotaTracker';
import {
  buildHardenedFirestoreRulesBundle,
  buildHardenedStorageRulesBundle,
  triggerTextFileDownload,
} from '../utils/hardenedRulesGenerator';

type VaultCategory =
  | 'AI & LLM Keys'
  | 'Payment Gateway'
  | 'HTTPS & SSL'
  | 'Domain & DNS'
  | 'Business License'
  | 'Messaging & Social'
  | 'Maps & Delivery'
  | 'Firebase & Cloud'
  | 'Media & Storage'
  | 'Other API';

interface IntegrationKeyEntry {
  id: string;
  shortName: string;
  category: VaultCategory;
  description: string;
  keyReference: string;
  envVarName?: string;
  endpointOrDomain?: string;
  expiryDate?: string;
  enabled: boolean;
}

interface EnvInventoryItem {
  envVar: string;
  label: string;
  category: string;
  scope: 'Server Env' | 'Public Web Config';
  configured: boolean;
  maskedValue: string;
  description: string;
  serverOnly: boolean;
}

interface EnvServiceGroup {
  groupId: string;
  label: string;
  category: string;
  description: string;
  presetId?: string;
  items: EnvInventoryItem[];
  configuredCount: number;
  isMultiKey: boolean;
}

function resolveEnvServiceGroupMeta(item: EnvInventoryItem): {
  groupId: string;
  label: string;
  category: string;
  description: string;
  presetId?: string;
} {
  const key = item.envVar.toUpperCase();
  if (key.startsWith('CLOUDINARY_')) {
    return {
      groupId: 'cloudinary',
      label: 'Cloudinary',
      category: 'Media & Storage',
      description: 'Videos, PDFs & Customer Cake Order images (server-signed uploads).',
      presetId: 'cloudinary',
    };
  }
  if (key.startsWith('IMAGEKIT_')) {
    return {
      groupId: 'imagekit',
      label: 'ImageKit',
      category: 'Media & Storage',
      description: 'Menu, banner & storefront image CDN (HMAC-SHA1 signed uploads).',
      presetId: 'imagekit',
    };
  }
  if (key.startsWith('R2_')) {
    return {
      groupId: 'r2',
      label: 'Cloudflare R2',
      category: 'Media & Storage',
      description: 'Zero-egress object storage bucket (AWS SigV4 presigned uploads).',
      presetId: 'r2',
    };
  }
  if (key.startsWith('RAZORPAY_')) {
    return {
      groupId: 'razorpay',
      label: 'Razorpay',
      category: 'Payment Gateway',
      description: 'Online checkout orders and payment webhook signature verification.',
      presetId: 'razorpay',
    };
  }
  if (key.startsWith('WHATSAPP_')) {
    return {
      groupId: 'whatsapp',
      label: 'WhatsApp Cloud',
      category: 'Messaging & Social',
      description: 'Direct A4 PDF invoice dispatch & Meta webhook verification.',
      presetId: 'whatsapp',
    };
  }
  if (key === 'GOOGLE_MAPS_API_KEY' || key === 'VITE_GOOGLE_MAPS_API_KEY') {
    return {
      groupId: 'maps',
      label: 'Google Maps',
      category: 'Maps & Delivery',
      description: 'Store location map, geocoding & delivery distance tracking.',
      presetId: 'maps',
    };
  }
  if (key.startsWith('FIREBASE_') || key.startsWith('VITE_FIREBASE_')) {
    return {
      groupId: 'firebase',
      label: 'Firebase & Cloud',
      category: 'Firebase & Cloud',
      description: 'Firebase project, Firestore Enterprise DB, Auth & owner allowlist.',
    };
  }
  if (key.startsWith('GEMINI_')) {
    return {
      groupId: 'gemini',
      label: 'Gemini AI',
      category: 'AI & LLM Keys',
      description: 'Server-side AI integrations (never exposed to browser).',
      presetId: 'gemini',
    };
  }
  return {
    groupId: item.envVar,
    label: item.label,
    category: item.category,
    description: item.description,
  };
}

function getEntryDisplayCategory(entry: IntegrationKeyEntry): string {
  const presetId = detectServicePresetId(entry.envVarName, entry.shortName);
  if (presetId !== 'custom') {
    const preset = VAULT_SERVICE_PRESETS.find((p) => p.id === presetId);
    if (preset?.displayGroup) return preset.displayGroup;
  }
  return entry.category;
}

interface StoredVaultTotpDoc {
  totpConfigured: boolean;
  accountLabel: string;
  issuer: string;
  encryptedSecret?: string;
  iv?: string;
  salt?: string;
  secretFingerprint?: string;
  failedAttempts: number;
  lockoutUntilMs: number;
  lastVerifiedAtIso?: string;
}

interface FirewallAlertItem {
  id: string;
  eventType: FirewallEventCode;
  path: string;
  detail: string;
  ip: string;
  userAgent: string;
  count: number;
  timestampIso: string;
}

interface AttackReportSummary {
  bufferTotal: number;
  byType: Record<FirewallEventCode, number>;
  uniqueAttackingIps: number;
  topIps: Array<{ ip: string; hits: number; lastEvent: FirewallEventCode; lastSeenIso: string }>;
  topPaths: Array<{ path: string; hits: number; lastEvent: FirewallEventCode }>;
  hourlyAttackIst: number[];
  hourlyDateKeyIst: string;
  maxBuffer: number;
  serverBootIso: string;
}

const EMPTY_ATTACK_REPORT: AttackReportSummary = {
  bufferTotal: 0,
  byType: {
    kill_switch: 0,
    read_only: 0,
    auto_cutoff: 0,
    rate_limit: 0,
    suspicious_probe: 0,
    auth_denied: 0,
  },
  uniqueAttackingIps: 0,
  topIps: [],
  topPaths: [],
  hourlyAttackIst: Array.from({ length: 24 }, () => 0),
  hourlyDateKeyIst: '',
  maxBuffer: 200,
  serverBootIso: '',
};

const VAULT_CATEGORIES: VaultCategory[] = [
  'AI & LLM Keys',
  'Payment Gateway',
  'Firebase & Cloud',
  'Media & Storage',
  'Messaging & Social',
  'Maps & Delivery',
  'HTTPS & SSL',
  'Domain & DNS',
  'Business License',
  'Other API',
];

const FIRESTORE_ALLOWED_CATEGORIES = new Set<string>([
  'AI & LLM Keys',
  'Payment Gateway',
  'HTTPS & SSL',
  'Domain & DNS',
  'Business License',
  'Messaging & Social',
  'Maps & Delivery',
  'Other API',
]);

const LS_LOCKOUT_KEY = 'oms_vault_totp_lockout_v1';
const LS_THEME_KEY = 'oms_firewall_dark_mode_v1';
const SS_PENDING_SETUP_KEY = 'oms_vault_pending_setup_secret_v1';
const OWNER_EMAILS_DEFAULT = ['alibrary.in@gmail.com', 'hashcracker444@gmail.com'];

function readPendingSetupSecret(): string {
  try {
    const val = (window.sessionStorage.getItem(SS_PENDING_SETUP_KEY) || '')
      .toUpperCase()
      .replace(/[^A-Z2-7]/g, '');
    return val.length >= 16 ? val : '';
  } catch {
    return '';
  }
}

function writePendingSetupSecret(secret: string): void {
  try {
    if (!secret) {
      window.sessionStorage.removeItem(SS_PENDING_SETUP_KEY);
    } else {
      window.sessionStorage.setItem(SS_PENDING_SETUP_KEY, secret);
    }
  } catch {
    // ignore storage errors
  }
}

function maskSecret(val: string): string {
  const clean = (val || '').trim();
  if (!clean) return '••••••••';
  if (clean.length <= 8) return '••••••••';
  return `••••••••${clean.slice(-4)}`;
}

function isExpiringSoon(expiryDate?: string): boolean {
  if (!expiryDate) return false;
  const target = new Date(expiryDate).getTime();
  if (Number.isNaN(target)) return false;
  return (target - Date.now()) / 86_400_000 <= 45;
}

function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function readLocalLockout(): { failedAttempts: number; lockoutUntilMs: number } {
  try {
    const raw = window.localStorage.getItem(LS_LOCKOUT_KEY);
    if (!raw) return { failedAttempts: 0, lockoutUntilMs: 0 };
    const parsed = JSON.parse(raw) as { failedAttempts?: number; lockoutUntilMs?: number };
    return {
      failedAttempts: Number(parsed.failedAttempts) || 0,
      lockoutUntilMs: Number(parsed.lockoutUntilMs) || 0,
    };
  } catch {
    return { failedAttempts: 0, lockoutUntilMs: 0 };
  }
}

function writeLocalLockout(failedAttempts: number, lockoutUntilMs: number): void {
  try {
    window.localStorage.setItem(
      LS_LOCKOUT_KEY,
      JSON.stringify({ failedAttempts, lockoutUntilMs })
    );
  } catch {
    // ignore storage restrictions
  }
}

function getVaultEncryptionContext(): string {
  return `totp-v1::${VAULT_TOTP_ISSUER}::${VAULT_TOTP_ACCOUNT}::${firebaseConfig.projectId || 'default'}`;
}

function isPermissionDeniedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = 'code' in err ? String((err as { code?: unknown }).code || '') : '';
  const msg = 'message' in err ? String((err as { message?: unknown }).message || '') : '';
  return code === 'permission-denied' || /insufficient permissions/i.test(msg);
}

export function ApiLicenseVaultScreen() {
  const { authReady, firebaseUser, isStoreOwner } = useAuth();
  const { showToast } = useOms();
  const firebaseUid = firebaseUser?.uid ?? '';
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  // Theme Mode (Cyber Dark / Executive Light)
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(LS_THEME_KEY);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_THEME_KEY, darkMode ? '1' : '0');
    } catch {
      // ignore
    }
  }, [darkMode]);

  // -------------------------------------------------------------------------
  // Module 1: Google Authenticator (TOTP) 2FA State (Only Entry Gate)
  // -------------------------------------------------------------------------
  const [authLoading, setAuthLoading] = useState(true);
  const [authDoc, setAuthDoc] = useState<StoredVaultTotpDoc | null>(null);
  const [isUnlocked, setIsUnlocked] = useState(false);

  // First-time setup state
  const [setupSecret, setSetupSecret] = useState('');
  const [setupQrDataUrl, setSetupQrDataUrl] = useState('');
  const [setupError, setSetupError] = useState<string | null>(null);
  const [setupSubmitting, setSetupSubmitting] = useState(false);
  const [rulesNotDeployed, setRulesNotDeployed] = useState(false);
  const [rulesActionBusy, setRulesActionBusy] = useState<'copy' | 'download' | 'retry' | null>(null);

  // Returning OTP login state
  const [otpInput, setOtpInput] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(() => readLocalLockout().failedAttempts);
  const [lockoutUntilMs, setLockoutUntilMs] = useState(() => readLocalLockout().lockoutUntilMs);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const otpInputRef = useRef<HTMLInputElement | null>(null);

  // Rotate 2FA modal state
  const [rotateModalOpen, setRotateModalOpen] = useState(false);
  const [rotateCurrentOtp, setRotateCurrentOtp] = useState('');
  const [rotateNewSecret, setRotateNewSecret] = useState('');
  const [rotateNewQr, setRotateNewQr] = useState('');
  const [rotateNewOtp, setRotateNewOtp] = useState('');
  const [rotateStep, setRotateStep] = useState<'verify-current' | 'scan-new'>('verify-current');
  const [rotateError, setRotateError] = useState<string | null>(null);
  const [rotating, setRotating] = useState(false);

  // -------------------------------------------------------------------------
  // Module 2: Firewall Control Center State
  // -------------------------------------------------------------------------
  const [firewall, setFirewall] = useState<FirewallConfig>(DEFAULT_FIREWALL_CONFIG);
  const [savingFirewall, setSavingFirewall] = useState(false);
  const [usdRateDraft, setUsdRateDraft] = useState(String(DEFAULT_USD_TO_INR));
  const [liveFxRate, setLiveFxRate] = useState<number | null>(null);
  const [liveFxMeta, setLiveFxMeta] = useState<{ source: string; rateDate: string; stale?: boolean } | null>(null);
  const [fxLoading, setFxLoading] = useState(false);
  const [useManualFxRate, setUseManualFxRate] = useState(false);
  const [autoCutoffDraft, setAutoCutoffDraft] = useState(String(DEFAULT_AUTO_CUTOFF_READS));
  const [rateLimitDraft, setRateLimitDraft] = useState(String(DEFAULT_RATE_LIMIT_MAX_PER_MIN));
  const [shieldLimitDraft, setShieldLimitDraft] = useState(String(DEFAULT_SHIELD_QUERY_LIMIT));
  const [alertReadsDraft, setAlertReadsDraft] = useState(String(DEFAULT_ALERT_READS_THRESHOLD));
  const [alertBlockedDraft, setAlertBlockedDraft] = useState(String(DEFAULT_ALERT_BLOCKED_THRESHOLD));
  const [maintenanceMsgDraft, setMaintenanceMsgDraft] = useState(
    DEFAULT_FIREWALL_CONFIG.maintenanceMessage || ''
  );
  const [limitsDraftDirty, setLimitsDraftDirty] = useState(false);
  const limitsDraftDirtyRef = useRef(false);
  limitsDraftDirtyRef.current = limitsDraftDirty;
  const [firewallSaveStatus, setFirewallSaveStatus] = useState<{
    kind: 'ok' | 'error';
    message: string;
  } | null>(null);

  // Zero-Firestore-write server ring-buffer security alerts & Attack Report
  const [securityAlerts, setSecurityAlerts] = useState<FirewallAlertItem[]>([]);
  const [alertsTotalBlocked, setAlertsTotalBlocked] = useState(0);
  const [attackReport, setAttackReport] = useState<AttackReportSummary>(EMPTY_ATTACK_REPORT);
  const [alertsLoading, setAlertsLoading] = useState(false);
  const [alertsClearing, setAlertsClearing] = useState(false);
  const [alertsError, setAlertsError] = useState<string | null>(null);

  // -------------------------------------------------------------------------
  // Module 3: Daily Quota & India GST Billing State (Pacific Time aligned)
  // -------------------------------------------------------------------------
  const [ptReset, setPtReset] = useState<PacificResetInfo>(() => getPacificResetInfo());
  const [ptDateKey, setPtDateKey] = useState<string>(() => getTodayDateKey());
  const [localBreakdown, setLocalBreakdown] = useState<DailyEnterpriseBreakdown>(() =>
    getTodayEnterpriseBreakdown()
  );
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [dailyStats, setDailyStats] = useState<DailyQuotaStats>({
    dateKey: getTodayDateKey(),
    reads: 0,
    writes: 0,
    deletes: 0,
    storageMb: 0,
    blockedRequests: 0,
    rateLimitedRequests: 0,
  });
  const [statsLoading, setStatsLoading] = useState(false);
  const [flushingPending, setFlushingPending] = useState(false);
  const [pendingOpsCount, setPendingOpsCount] = useState(0);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  // Deduplicated shared firewall config listener (replaces duplicate raw onSnapshot)
  const { config: sharedFirewallConfig, loaded: sharedFirewallLoaded } = useFirewallConfig();

  useEffect(() => {
    return subscribePendingQuotaCount(setPendingOpsCount);
  }, []);

  useEffect(() => {
    return subscribeLocalQuotaBreakdown(setLocalBreakdown);
  }, []);

  // Local 1s countdown & automatic midnight Pacific Time rollover detection (0 Firestore reads)
  useEffect(() => {
    const timer = window.setInterval(() => {
      const info = getPacificResetInfo();
      setPtReset(info);
      setPtDateKey((prev) => {
        if (prev !== info.pacificDateKey) {
          setLocalBreakdown(getTodayEnterpriseBreakdown(info.pacificDateKey));
          return info.pacificDateKey;
        }
        return prev;
      });
    }, 1_000);
    return () => window.clearInterval(timer);
  }, []);

  // -------------------------------------------------------------------------
  // Module 4: Env Inventory + Firestore Vault Entries State
  // -------------------------------------------------------------------------
  const [envItems, setEnvItems] = useState<EnvInventoryItem[]>([]);
  const [envLoading, setEnvLoading] = useState(false);
  const [envError, setEnvError] = useState<string | null>(null);
  const [envScannedAt, setEnvScannedAt] = useState<string>('');
  const [vaultTab, setVaultTab] = useState<'env' | 'custom'>('env');
  const [expandedEnvGroups, setExpandedEnvGroups] = useState<Record<string, boolean>>({});

  const [entries, setEntries] = useState<IntegrationKeyEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | VaultCategory>('All');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  // Add/Edit Vault Entry Modal
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [entryDraft, setEntryDraft] = useState<VaultEntryDraft>({
    id: null,
    shortName: '',
    category: 'Business License',
    description: '',
    keyReference: '',
    envVarName: '',
    endpointOrDomain: '',
    expiryDate: '',
    enabled: true,
  });
  const [savingEntry, setSavingEntry] = useState(false);
  const [entrySaveError, setEntrySaveError] = useState<string | null>(null);
  const [vaultLoadError, setVaultLoadError] = useState<string | null>(null);

  // Tick every second only for TOTP window & lockout countdown
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const isLockedOut = lockoutUntilMs > nowMs;
  const lockoutRemainingSec = Math.max(0, Math.ceil((lockoutUntilMs - nowMs) / 1000));
  const totpSecondsLeft = getTotpSecondsRemaining(nowMs);

  // Auto-generate setup QR code once and keep it stable across reloads/double-mounts
  const setupSecretRef = useRef('');
  const prepareSetupSecret = useCallback(async (forceNew = false) => {
    const existing = forceNew ? '' : setupSecretRef.current || readPendingSetupSecret();
    const secret = existing || generateBase32Secret(20);
    setupSecretRef.current = secret;
    writePendingSetupSecret(secret);
    setSetupSecret(secret);
    const uri = buildOtpAuthUri(secret, VAULT_TOTP_ACCOUNT, VAULT_TOTP_ISSUER);
    try {
      const qr = await QRCode.toDataURL(uri, {
        width: 240,
        margin: 2,
        color: { dark: '#0B1220', light: '#FFFFFF' },
      });
      setSetupQrDataUrl(qr);
    } catch {
      setSetupQrDataUrl('');
    }
  }, []);

  // 1. Load system_security/vault_auth once for Store Owner
  const loadTotpAuthStatus = useCallback(async (preserveExistingSecret = false) => {
    if (!authReady || !firebaseUid || !isStoreOwner) {
      setAuthLoading(false);
      return;
    }

    try {
      const snap = await getDoc(doc(db, 'system_security', 'vault_auth'));
      setRulesNotDeployed(false);

      if (snap.exists()) {
        const data = snap.data() as StoredVaultTotpDoc;
        setAuthDoc(data);
        setOtpError(null);
        setSetupError(null);
        const localLock = readLocalLockout();
        const mergedAttempts = Math.max(Number(data.failedAttempts) || 0, localLock.failedAttempts);
        const mergedLockUntil = Math.max(Number(data.lockoutUntilMs) || 0, localLock.lockoutUntilMs);
        setFailedAttempts(mergedAttempts);
        setLockoutUntilMs(mergedLockUntil);
        writeLocalLockout(mergedAttempts, mergedLockUntil);

        if ((!data.totpConfigured || !data.encryptedSecret) && !preserveExistingSecret) {
          await prepareSetupSecret();
        }
      } else {
        setAuthDoc(null);
        setOtpError(null);
        setSetupError(null);
        if (!preserveExistingSecret) {
          await prepareSetupSecret();
        }
      }
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        setRulesNotDeployed(true);
        setSetupError(
          'Missing or insufficient permissions: the updated firestore.rules have not been published to Firebase yet.'
        );
      } else if (isQuotaExceededError(err)) {
        setQuotaExceeded(true);
        setOtpError(
          'Firestore daily free read quota (50,000 read units) is exhausted. Resets at midnight Pacific Time (1:30 PM IST).'
        );
      } else {
        console.error('Vault TOTP load notice:', err);
        setOtpError('Could not reach system_security/vault_auth. Publish updated firestore.rules first.');
      }
      if (!preserveExistingSecret) {
        await prepareSetupSecret();
      }
    } finally {
      setAuthLoading(false);
    }
  }, [authReady, firebaseUid, isStoreOwner, prepareSetupSecret]);

  useEffect(() => {
    void loadTotpAuthStatus(false);
  }, [loadTotpAuthStatus]);

  const handleFetchFullProjectRules = useCallback(
    async (mode: 'copy' | 'download') => {
      if (!firebaseUser) return;
      setRulesActionBusy(mode);
      try {
        const idToken = await firebaseUser.getIdToken();
        const res = await fetch('/api/vault/firestore-rules', {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (!res.ok) {
          const text = await res.text();
          throw new Error(text || 'Could not load firestore.rules from server.');
        }
        const rulesText = await res.text();
        if (mode === 'copy') {
          await navigator.clipboard.writeText(rulesText);
          showToastRef.current(
            `Full firestore.rules copied — publish to database "${firebaseConfig.firestoreDatabaseId}" (not "(default)")`
          );
        } else {
          triggerTextFileDownload('firestore.rules', rulesText);
          showToastRef.current(
            `Downloaded full firestore.rules — publish to "${firebaseConfig.firestoreDatabaseId}"`
          );
        }
      } catch (err) {
        showToastRef.current(
          err instanceof Error ? err.message : 'Unable to fetch firestore.rules right now.'
        );
      } finally {
        setRulesActionBusy(null);
      }
    },
    [firebaseUser]
  );

  const handleRetryRulesCheck = useCallback(async () => {
    setRulesActionBusy('retry');
    await loadTotpAuthStatus(Boolean(setupSecret));
    setRulesActionBusy(null);
  }, [loadTotpAuthStatus, setupSecret]);

  // 2. Sync Firewall Config from shared channel (never clobber active unsaved edits or reset on FX updates!)
  useEffect(() => {
    if (!sharedFirewallLoaded) return;
    setFirewall(sharedFirewallConfig);
    if (!limitsDraftDirtyRef.current) {
      setAutoCutoffDraft(String(sharedFirewallConfig.autoCutoffReadsPerDay));
      setRateLimitDraft(
        String(sharedFirewallConfig.rateLimitMaxPerMinute ?? DEFAULT_RATE_LIMIT_MAX_PER_MIN)
      );
      setShieldLimitDraft(
        String(sharedFirewallConfig.shieldQueryLimit ?? DEFAULT_SHIELD_QUERY_LIMIT)
      );
      setAlertReadsDraft(
        String(sharedFirewallConfig.alertReadsThreshold ?? DEFAULT_ALERT_READS_THRESHOLD)
      );
      setAlertBlockedDraft(
        String(sharedFirewallConfig.alertBlockedThreshold ?? DEFAULT_ALERT_BLOCKED_THRESHOLD)
      );
      setMaintenanceMsgDraft(sharedFirewallConfig.maintenanceMessage || '');
    }
    syncRuntimeFirewallState(sharedFirewallConfig);
  }, [sharedFirewallConfig, sharedFirewallLoaded]);

  useEffect(() => {
    if (!sharedFirewallLoaded) return;
    if (!useManualFxRate && liveFxRate === null && !limitsDraftDirtyRef.current) {
      setUsdRateDraft(String(sharedFirewallConfig.usdToInrRate));
    }
  }, [sharedFirewallConfig.usdToInrRate, sharedFirewallLoaded, useManualFxRate, liveFxRate]);

  // 3. Real-time Daily Quota Stats listener (single doc, Pacific Time key, auto-rollover!)
  useEffect(() => {
    if (!authReady || !firebaseUid || !isStoreOwner || !isUnlocked) return;
    setStatsLoading(true);
    const dateKey = ptDateKey;
    const docId = getDailyStatsDocId(dateKey);

    const unsub = onSnapshot(
      doc(db, 'system_stats', docId),
      (snap) => {
        setStatsLoading(false);
        setQuotaExceeded(false);
        if (!snap.exists()) {
          setDailyStats({
            dateKey,
            reads: 0,
            writes: 0,
            deletes: 0,
            storageMb: 0,
            blockedRequests: 0,
            rateLimitedRequests: 0,
          });
          syncObservedDailyReads(0);
          return;
        }
        const d = snap.data() as Record<string, unknown>;
        const next: DailyQuotaStats = {
          dateKey: typeof d.dateKey === 'string' ? d.dateKey : dateKey,
          reads: Math.max(0, Number(d.reads) || 0),
          writes: Math.max(0, Number(d.writes) || 0),
          deletes: Math.max(0, Number(d.deletes) || 0),
          storageMb: Math.max(0, Number(d.storageMb) || 0),
          blockedRequests: Math.max(0, Number(d.blockedRequests) || 0),
          rateLimitedRequests: Math.max(0, Number(d.rateLimitedRequests) || 0),
        };
        setDailyStats(next);
        syncObservedDailyReads(next.reads);
      },
      (err) => {
        setStatsLoading(false);
        if (isQuotaExceededError(err)) {
          setQuotaExceeded(true);
        } else {
          console.warn('Daily stats listener waiting for rules:', err);
        }
      }
    );

    return unsub;
  }, [authReady, firebaseUid, isStoreOwner, isUnlocked, ptDateKey]);

  // 4. Real-time Vault Entries listener (only after 2FA unlock!)
  useEffect(() => {
    if (!authReady || !firebaseUid || !isStoreOwner || !isUnlocked) return;

    const q = query(collection(db, 'integrationVault'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: IntegrationKeyEntry[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            shortName: String(data.shortName ?? ''),
            category: (data.category as VaultCategory) ?? 'Other API',
            description: String(data.description ?? ''),
            keyReference: String(data.keyReference ?? ''),
            envVarName: data.envVarName ? String(data.envVarName) : undefined,
            endpointOrDomain: data.endpointOrDomain ? String(data.endpointOrDomain) : undefined,
            expiryDate: data.expiryDate ? String(data.expiryDate) : undefined,
            enabled: Boolean(data.enabled),
          };
        });
        setEntries(list);
        setVaultLoadError(null);
      },
      (err) => {
        if (isQuotaExceededError(err)) {
          setQuotaExceeded(true);
          return;
        }
        logFirestoreError(err, OperationType.LIST, 'integrationVault');
        setVaultLoadError(
          isPermissionDeniedError(err)
            ? 'Firestore permission denied reading integrationVault. Publish the latest firestore.rules in Firebase Console.'
            : 'Could not load saved Vault records right now.'
        );
      }
    );

    return unsub;
  }, [authReady, firebaseUid, isStoreOwner, isUnlocked]);

  // 5. Fetch pre-populated masked server environment inventory (only after 2FA unlock!)
  const fetchEnvInventory = useCallback(async () => {
    if (!firebaseUser) return;
    setEnvLoading(true);
    setEnvError(null);
    try {
      const idToken = await firebaseUser.getIdToken();
      const res = await fetch('/api/vault/env-inventory', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        scannedAtIso?: string;
        items?: EnvInventoryItem[];
      };
      if (!res.ok || !data.ok) {
        setEnvError(data.error || 'Could not scan server environment inventory.');
        return;
      }
      setEnvItems(Array.isArray(data.items) ? data.items : []);
      setEnvScannedAt(data.scannedAtIso || new Date().toISOString());
    } catch (err) {
      setEnvError(
        err instanceof Error ? err.message : 'Network error scanning environment keys.'
      );
    } finally {
      setEnvLoading(false);
    }
  }, [firebaseUser]);

  const fetchLiveFxRate = useCallback(
    async (forceRefresh = false) => {
      if (!firebaseUser) return;
      setFxLoading(true);
      try {
        const idToken = await firebaseUser.getIdToken();
        const res = await fetch(`/api/vault/fx-rate${forceRefresh ? '?refresh=1' : ''}`, {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        const data = (await res.json()) as {
          ok?: boolean;
          rate?: number;
          source?: string;
          rateDate?: string;
          stale?: boolean;
        };
        if (res.ok && data.ok && typeof data.rate === 'number' && Number.isFinite(data.rate)) {
          setLiveFxRate(data.rate);
          setLiveFxMeta({
            source: data.source || 'live',
            rateDate: data.rateDate || '',
            stale: data.stale,
          });
          setUseManualFxRate(false);
          setUsdRateDraft(data.rate.toFixed(2));
          if (forceRefresh) {
            showToastRef.current(`Live USD → INR updated: ₹${data.rate.toFixed(2)}`);
          }
        }
      } catch {
        // Keep last valid rate quietly
      } finally {
        setFxLoading(false);
      }
    },
    [firebaseUser]
  );

  const fetchSecurityAlerts = useCallback(async () => {
    if (!firebaseUser) return;
    setAlertsLoading(true);
    setAlertsError(null);
    try {
      const idToken = await firebaseUser.getIdToken();
      const res = await fetch('/api/firewall/alerts', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        alerts?: FirewallAlertItem[];
        totalBlocked?: number;
        bufferTotal?: number;
        byType?: Partial<Record<FirewallEventCode, number>>;
        uniqueAttackingIps?: number;
        topIps?: AttackReportSummary['topIps'];
        topPaths?: AttackReportSummary['topPaths'];
        hourlyAttackIst?: number[];
        hourlyDateKeyIst?: string;
        maxBuffer?: number;
        serverBootIso?: string;
      };
      if (!res.ok || !data.ok) {
        setAlertsError(data.error || 'Could not load live security alerts.');
        return;
      }
      setSecurityAlerts(Array.isArray(data.alerts) ? data.alerts : []);
      setAlertsTotalBlocked(Number(data.totalBlocked) || 0);
      setAttackReport({
        bufferTotal: Number(data.bufferTotal) || 0,
        byType: {
          kill_switch: Number(data.byType?.kill_switch) || 0,
          read_only: Number(data.byType?.read_only) || 0,
          auto_cutoff: Number(data.byType?.auto_cutoff) || 0,
          rate_limit: Number(data.byType?.rate_limit) || 0,
          suspicious_probe: Number(data.byType?.suspicious_probe) || 0,
          auth_denied: Number(data.byType?.auth_denied) || 0,
        },
        uniqueAttackingIps: Number(data.uniqueAttackingIps) || 0,
        topIps: Array.isArray(data.topIps) ? data.topIps : [],
        topPaths: Array.isArray(data.topPaths) ? data.topPaths : [],
        hourlyAttackIst:
          Array.isArray(data.hourlyAttackIst) && data.hourlyAttackIst.length === 24
            ? data.hourlyAttackIst.map((n) => Number(n) || 0)
            : Array.from({ length: 24 }, () => 0),
        hourlyDateKeyIst: data.hourlyDateKeyIst || '',
        maxBuffer: Number(data.maxBuffer) || 200,
        serverBootIso: data.serverBootIso || '',
      });
    } catch (err) {
      setAlertsError(err instanceof Error ? err.message : 'Network error loading alerts.');
    } finally {
      setAlertsLoading(false);
    }
  }, [firebaseUser]);

  const handleClearSecurityAlerts = useCallback(async () => {
    if (!firebaseUser) return;
    setAlertsClearing(true);
    try {
      const idToken = await firebaseUser.getIdToken();
      const res = await fetch('/api/firewall/alerts', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!res.ok) throw new Error('Could not clear alerts.');
      setSecurityAlerts([]);
      setAlertsTotalBlocked(0);
      setAttackReport(EMPTY_ATTACK_REPORT);
      showToastRef.current('Cleared live attack report & security alert feed');
    } catch (err) {
      showToastRef.current(err instanceof Error ? err.message : 'Failed to clear alerts.');
    } finally {
      setAlertsClearing(false);
    }
  }, [firebaseUser]);

  const handleExportAttackReportCsv = useCallback(() => {
    const csvCell = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = [
      ['Timestamp (ISO)', 'Event Type', 'IP Address', 'Target Path', 'Detail', 'Hits', 'User Agent'],
      ...securityAlerts.map((item) => [
        item.timestampIso,
        item.eventType,
        item.ip,
        item.path,
        item.detail,
        item.count,
        item.userAgent || '',
      ]),
    ];
    const csv = rows.map((r) => r.map(csvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `oms-attack-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToastRef.current('Exported Attack Report CSV');
  }, [securityAlerts]);

  useEffect(() => {
    if (!isUnlocked || !isStoreOwner || !firebaseUid) return;
    void fetchEnvInventory();
    void fetchLiveFxRate(false);
    void fetchSecurityAlerts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isUnlocked, isStoreOwner, firebaseUid]);

  // -------------------------------------------------------------------------
  // TOTP Handlers
  // -------------------------------------------------------------------------
  const handleCompleteTotpSetup = async (codeArg?: string) => {
    const code = (codeArg ?? otpInput).replace(/\D/g, '');
    if (code.length !== 6 || !setupSecret || !firebaseUid) return;
    setSetupError(null);
    setSetupSubmitting(true);
    try {
      const ok = await verifyTotpCode(setupSecret, code, Date.now(), 2);
      if (!ok) {
        setSetupError(
          'Code did not match this key. If you refreshed earlier, delete the old "Website Firewall Vault" entry in Google Authenticator, re-scan THIS QR code above (or enter the manual key), and try the latest 6-digit code. Also ensure your phone time is set to Automatic.'
        );
        setOtpInput('');
        return;
      }

      const encrypted = await encryptTotpSecret(setupSecret, getVaultEncryptionContext());
      const payload: StoredVaultTotpDoc = {
        totpConfigured: true,
        accountLabel: VAULT_TOTP_ACCOUNT,
        issuer: VAULT_TOTP_ISSUER,
        encryptedSecret: encrypted.encryptedSecret,
        iv: encrypted.iv,
        salt: encrypted.salt,
        secretFingerprint: encrypted.secretFingerprint,
        failedAttempts: 0,
        lockoutUntilMs: 0,
        lastVerifiedAtIso: new Date().toISOString(),
      };

      await setDoc(doc(db, 'system_security', 'vault_auth'), {
        ...payload,
        updatedBy: firebaseUid,
        updatedAt: serverTimestamp(),
      });

      setAuthDoc(payload);
      setRulesNotDeployed(false);
      setFailedAttempts(0);
      setLockoutUntilMs(0);
      writeLocalLockout(0, 0);
      setupSecretRef.current = '';
      writePendingSetupSecret('');
      setSetupSecret('');
      setSetupQrDataUrl('');
      setOtpInput('');
      setIsUnlocked(true);
      showToastRef.current('Google Authenticator 2FA enabled & Vault unlocked');
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        setRulesNotDeployed(true);
        setSetupError(
          'Missing or insufficient permissions: your code matched, but the updated firestore.rules are not published to Firebase yet. Copy/download them below, click Publish in Firebase Console, then tap Verify again.'
        );
      } else {
        setSetupError(
          err instanceof Error
            ? err.message
            : 'Failed to save TOTP configuration. Publish updated firestore.rules.'
        );
      }
    } finally {
      setSetupSubmitting(false);
    }
  };

  const handleVerifyReturningOtp = async (codeArg?: string) => {
    const code = (codeArg ?? otpInput).replace(/\D/g, '');
    if (code.length !== 6 || !firebaseUid) return;
    if (lockoutUntilMs > Date.now()) {
      setOtpError(`Too many failed tries. Locked for ${Math.ceil((lockoutUntilMs - Date.now()) / 1000)}s.`);
      setOtpInput('');
      return;
    }
    if (!authDoc?.encryptedSecret || !authDoc.iv || !authDoc.salt) {
      setOtpError('TOTP secret is missing. Re-setup required.');
      return;
    }

    setOtpError(null);
    setVerifyingOtp(true);
    try {
      const secret = await decryptTotpSecret(
        authDoc.encryptedSecret,
        authDoc.iv,
        authDoc.salt,
        getVaultEncryptionContext()
      );
      const valid = await verifyTotpCode(secret, code);

      if (valid) {
        setFailedAttempts(0);
        setLockoutUntilMs(0);
        writeLocalLockout(0, 0);
        setOtpInput('');
        setIsUnlocked(true);
        showToastRef.current('2FA verified — Firewall & Vault unlocked');
        void updateDoc(doc(db, 'system_security', 'vault_auth'), {
          failedAttempts: 0,
          lockoutUntilMs: 0,
          lastVerifiedAtIso: new Date().toISOString(),
          updatedBy: firebaseUid,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      } else {
        const nextFailed = failedAttempts + 1;
        const triggeredLockout = nextFailed >= VAULT_MAX_FAILED_ATTEMPTS;
        const nextLockUntil = triggeredLockout ? Date.now() + VAULT_LOCKOUT_MS : 0;
        const storedFailed = triggeredLockout ? 0 : nextFailed;

        setFailedAttempts(storedFailed);
        setLockoutUntilMs(nextLockUntil);
        writeLocalLockout(storedFailed, nextLockUntil);
        setOtpInput('');

        if (triggeredLockout) {
          setOtpError('5 failed attempts detected. Vault locked for 5 minutes.');
        } else {
          setOtpError(
            `Invalid 6-digit code (${VAULT_MAX_FAILED_ATTEMPTS - nextFailed} attempt${
              VAULT_MAX_FAILED_ATTEMPTS - nextFailed === 1 ? '' : 's'
            } remaining before 5-min lockout).`
          );
        }

        void updateDoc(doc(db, 'system_security', 'vault_auth'), {
          failedAttempts: storedFailed,
          lockoutUntilMs: nextLockUntil,
          updatedBy: firebaseUid,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      }
    } catch (err) {
      setOtpError(
        err instanceof Error ? err.message : 'Unable to verify OTP right now.'
      );
      setOtpInput('');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleOtpInputChange = (raw: string, isSetup: boolean) => {
    const digits = raw.replace(/\D/g, '').slice(0, 6);
    setOtpInput(digits);
    if (otpError) setOtpError(null);
    if (setupError) setSetupError(null);
    if (digits.length === 6) {
      if (isSetup) {
        void handleCompleteTotpSetup(digits);
      } else {
        void handleVerifyReturningOtp(digits);
      }
    }
  };

  const handleRotateVerifyCurrent = async () => {
    if (!authDoc?.encryptedSecret || !authDoc.iv || !authDoc.salt) return;
    setRotateError(null);
    setRotating(true);
    try {
      const secret = await decryptTotpSecret(
        authDoc.encryptedSecret,
        authDoc.iv,
        authDoc.salt,
        getVaultEncryptionContext()
      );
      const valid = await verifyTotpCode(secret, rotateCurrentOtp);
      if (!valid) {
        setRotateError('Current 6-digit code is incorrect.');
        return;
      }
      const nextSecret = generateBase32Secret(20);
      setRotateNewSecret(nextSecret);
      const uri = buildOtpAuthUri(nextSecret, VAULT_TOTP_ACCOUNT, VAULT_TOTP_ISSUER);
      const qr = await QRCode.toDataURL(uri, {
        width: 220,
        margin: 2,
        color: { dark: '#0B1220', light: '#FFFFFF' },
      });
      setRotateNewQr(qr);
      setRotateStep('scan-new');
    } catch (err) {
      setRotateError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setRotating(false);
    }
  };

  const handleRotateCommitNew = async () => {
    if (!firebaseUid || !rotateNewSecret) return;
    setRotateError(null);
    setRotating(true);
    try {
      const valid = await verifyTotpCode(rotateNewSecret, rotateNewOtp);
      if (!valid) {
        setRotateError('New 6-digit code did not match. Scan the new QR and retry.');
        return;
      }
      const encrypted = await encryptTotpSecret(rotateNewSecret, getVaultEncryptionContext());
      const nextDoc: StoredVaultTotpDoc = {
        totpConfigured: true,
        accountLabel: VAULT_TOTP_ACCOUNT,
        issuer: VAULT_TOTP_ISSUER,
        encryptedSecret: encrypted.encryptedSecret,
        iv: encrypted.iv,
        salt: encrypted.salt,
        secretFingerprint: encrypted.secretFingerprint,
        failedAttempts: 0,
        lockoutUntilMs: 0,
        lastVerifiedAtIso: new Date().toISOString(),
      };
      await setDoc(doc(db, 'system_security', 'vault_auth'), {
        ...nextDoc,
        updatedBy: firebaseUid,
        updatedAt: serverTimestamp(),
      });
      setAuthDoc(nextDoc);
      setRotateModalOpen(false);
      setRotateCurrentOtp('');
      setRotateNewOtp('');
      setRotateNewSecret('');
      setRotateNewQr('');
      setRotateStep('verify-current');
      showToastRef.current('Google Authenticator 2FA secret rotated successfully');
    } catch (err) {
      setRotateError(err instanceof Error ? err.message : 'Could not update 2FA secret.');
    } finally {
      setRotating(false);
    }
  };

  // -------------------------------------------------------------------------
  // Firewall Handlers
  // -------------------------------------------------------------------------
  const persistFirewallConfig = async (patch: Partial<FirewallConfig>, toastMsg: string) => {
    if (!firebaseUid) return;
    setSavingFirewall(true);
    const merged: FirewallConfig = {
      ...firewall,
      ...patch,
    };
    const safeRate = Math.min(200, Math.max(50, Number(merged.usdToInrRate) || DEFAULT_USD_TO_INR));
    const safeCutoff = Math.min(
      500_000,
      Math.max(1_000, Math.floor(Number(merged.autoCutoffReadsPerDay) || DEFAULT_AUTO_CUTOFF_READS))
    );
    const safeRateLimit = Math.min(
      200,
      Math.max(5, Math.floor(Number(merged.rateLimitMaxPerMinute) || DEFAULT_RATE_LIMIT_MAX_PER_MIN))
    );
    const safeShieldLimit = Math.min(
      200,
      Math.max(5, Math.floor(Number(merged.shieldQueryLimit) || DEFAULT_SHIELD_QUERY_LIMIT))
    );
    const safeAlertReads = Math.min(
      200_000,
      Math.max(1_000, Math.floor(Number(merged.alertReadsThreshold) || DEFAULT_ALERT_READS_THRESHOLD))
    );
    const safeAlertBlocked = Math.min(
      500,
      Math.max(1, Math.floor(Number(merged.alertBlockedThreshold) || DEFAULT_ALERT_BLOCKED_THRESHOLD))
    );
    const normalized: FirewallConfig = {
      ...merged,
      usdToInrRate: safeRate,
      autoCutoffReadsPerDay: safeCutoff,
      rateLimitMaxPerMinute: safeRateLimit,
      shieldQueryLimit: safeShieldLimit,
      alertReadsThreshold: safeAlertReads,
      alertBlockedThreshold: safeAlertBlocked,
      maintenanceMessage: (
        merged.maintenanceMessage || DEFAULT_FIREWALL_CONFIG.maintenanceMessage || ''
      ).slice(0, 300),
    };
    setFirewallSaveStatus(null);
    const corePayload = {
      killSwitchEnabled: Boolean(normalized.killSwitchEnabled),
      rateLimitShieldEnabled: Boolean(normalized.rateLimitShieldEnabled),
      readOnlySafeModeEnabled: Boolean(normalized.readOnlySafeModeEnabled),
      usdToInrRate: safeRate,
      autoCutoffReadsPerDay: safeCutoff,
      maintenanceMessage: normalized.maintenanceMessage,
      updatedBy: firebaseUid,
      updatedAt: serverTimestamp(),
    };
    const applyNormalizedState = () => {
      setFirewall(normalized);
      setAutoCutoffDraft(String(safeCutoff));
      setRateLimitDraft(String(safeRateLimit));
      setShieldLimitDraft(String(safeShieldLimit));
      setAlertReadsDraft(String(safeAlertReads));
      setAlertBlockedDraft(String(safeAlertBlocked));
      setMaintenanceMsgDraft(normalized.maintenanceMessage || '');
      setLimitsDraftDirty(false);
      syncRuntimeFirewallState(normalized);
      updateSharedChannelValue('system_security:firewall_config', normalized);
    };

    try {
      await setDoc(doc(db, 'system_security', 'firewall_config'), {
        ...corePayload,
        rateLimitMaxPerMinute: safeRateLimit,
        shieldQueryLimit: safeShieldLimit,
        alertReadsThreshold: safeAlertReads,
        alertBlockedThreshold: safeAlertBlocked,
      });
      clearLocalManualLimits();
      applyNormalizedState();
      setFirewallSaveStatus({
        kind: 'ok',
        message: `${toastMsg} — synced live to Firestore (Daily Read Alert: ${safeAlertReads.toLocaleString('en-IN')}).`,
      });
      showToastRef.current(toastMsg);
    } catch (err) {
      if (isQuotaExceededError(err)) {
        setQuotaExceeded(true);
        const msg =
          'Firestore daily free quota is exhausted (resets 1:30 PM IST / midnight PT). Change could not be saved right now.';
        setFirewallSaveStatus({ kind: 'error', message: msg });
        showToastRef.current(msg);
      } else {
        const rawErr = err instanceof Error ? err.message : 'Write failed.';
        const isPermDenied = /permission-denied|insufficient permissions/i.test(rawErr);
        if (isPermDenied) {
          // Live deployed firestore.rules is older and rejects the 4 new manual limit fields.
          // Persist the 8 legacy fields to Firestore AND keep the 4 manual limits locally so
          // the page never resets back to 10,000 while awaiting a rules republish.
          saveLocalManualLimits({
            rateLimitMaxPerMinute: safeRateLimit,
            shieldQueryLimit: safeShieldLimit,
            alertReadsThreshold: safeAlertReads,
            alertBlockedThreshold: safeAlertBlocked,
          });
          try {
            await setDoc(doc(db, 'system_security', 'firewall_config'), corePayload);
            applyNormalizedState();
            const msg = `Core firewall saved to Firestore & Daily Read Alert (${safeAlertReads.toLocaleString('en-IN')}) saved locally. Click "Copy Rules" and Publish the latest firestore.rules in Firebase Console to sync all 4 manual limits across devices.`;
            setFirewallSaveStatus({ kind: 'ok', message: msg });
            showToastRef.current('Saved! Publish latest firestore.rules to sync manual limits across all devices.');
          } catch (fallbackErr) {
            const fbMsg = fallbackErr instanceof Error ? fallbackErr.message : 'Permission denied.';
            const msg = `Firestore rules rejected save (${fbMsg}). Click "Copy Rules" and Publish latest firestore.rules in Firebase Console.`;
            setFirewallSaveStatus({ kind: 'error', message: msg });
            showToastRef.current(msg);
          }
        } else {
          const msg = `Could not save firewall settings: ${rawErr}`;
          setFirewallSaveStatus({ kind: 'error', message: msg });
          showToastRef.current(msg);
        }
      }
    } finally {
      setSavingFirewall(false);
    }
  };

  const handleSaveBillingControls = async (e: React.FormEvent) => {
    e.preventDefault();
    const rate = Number(usdRateDraft);
    const cutoff = Number(autoCutoffDraft);
    const rateLimitMax = Number(rateLimitDraft);
    const shieldLimit = Number(shieldLimitDraft);
    const alertReads = Number(alertReadsDraft);
    const alertBlocked = Number(alertBlockedDraft);
    if (!Number.isFinite(rate) || rate < 50 || rate > 200) {
      showToastRef.current('Enter a valid USD → INR rate between 50 and 200.');
      return;
    }
    if (!Number.isFinite(cutoff) || cutoff < 1000 || cutoff > 500_000) {
      showToastRef.current('Enter a valid auto-cutoff threshold between 1,000 and 500,000 reads.');
      return;
    }
    if (!Number.isFinite(rateLimitMax) || rateLimitMax < 5 || rateLimitMax > 200) {
      showToastRef.current('Rate limit must be between 5 and 200 requests/min.');
      return;
    }
    if (!Number.isFinite(shieldLimit) || shieldLimit < 5 || shieldLimit > 200) {
      showToastRef.current('Shield query limit must be between 5 and 200 docs.');
      return;
    }
    if (!Number.isFinite(alertReads) || alertReads < 1000 || alertReads > 200_000) {
      showToastRef.current('Daily read alert threshold must be between 1,000 and 200,000.');
      return;
    }
    if (!Number.isFinite(alertBlocked) || alertBlocked < 1 || alertBlocked > 500) {
      showToastRef.current('Attack alert count must be between 1 and 500 blocked events.');
      return;
    }
    await persistFirewallConfig(
      {
        usdToInrRate: rate,
        autoCutoffReadsPerDay: Math.floor(cutoff),
        rateLimitMaxPerMinute: Math.floor(rateLimitMax),
        shieldQueryLimit: Math.floor(shieldLimit),
        alertReadsThreshold: Math.floor(alertReads),
        alertBlockedThreshold: Math.floor(alertBlocked),
        maintenanceMessage: maintenanceMsgDraft.trim(),
      },
      'Firewall limits, billing rate & auto-cutoff saved'
    );
  };

  const handleDownloadRules = async () => {
    let fsRules = '';
    if (firebaseUser) {
      try {
        const idToken = await firebaseUser.getIdToken();
        const res = await fetch('/api/vault/firestore-rules', {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (res.ok) {
          fsRules = await res.text();
        }
      } catch {
        // Fallback to generated bundle if server endpoint is unavailable.
      }
    }
    if (!fsRules) {
      fsRules = buildHardenedFirestoreRulesBundle({
        ownerEmails: OWNER_EMAILS_DEFAULT,
        killSwitchEnabled: firewall.killSwitchEnabled,
        rateLimitShieldEnabled: firewall.rateLimitShieldEnabled,
        readOnlySafeModeEnabled: firewall.readOnlySafeModeEnabled,
      });
    }
    const stRules = buildHardenedStorageRulesBundle();
    triggerTextFileDownload('firestore.rules', fsRules);
    window.setTimeout(() => {
      triggerTextFileDownload('storage.rules', stRules);
    }, 350);
    showToastRef.current(
      `Downloaded firestore.rules & storage.rules — publish to "${firebaseConfig.firestoreDatabaseId}" (not "(default)")`
    );
  };

  const handleFlushPendingUsage = async () => {
    if (!firebaseUid) return;
    setFlushingPending(true);
    try {
      await flushQuotaDeltas();
      showToastRef.current(
        pendingOpsCount > 0
          ? 'Buffered usage counts synced to system_stats'
          : 'Usage counter is already up to date'
      );
    } finally {
      setFlushingPending(false);
    }
  };

  // -------------------------------------------------------------------------
  // Custom Vault CRUD Handlers
  // -------------------------------------------------------------------------
  const openAddModal = () => {
    setEntrySaveError(null);
    setEntryDraft({
      id: null,
      shortName: '',
      category: 'Business License',
      description: '',
      keyReference: '',
      envVarName: '',
      endpointOrDomain: '',
      expiryDate: '',
      enabled: true,
    });
    setEntryModalOpen(true);
  };

  const openEditModal = (entry: IntegrationKeyEntry) => {
    setEntrySaveError(null);
    setEntryDraft({
      id: entry.id,
      shortName: entry.shortName,
      category: entry.category,
      description: entry.description,
      keyReference: entry.keyReference,
      envVarName: entry.envVarName ?? '',
      endpointOrDomain: entry.endpointOrDomain ?? '',
      expiryDate: entry.expiryDate ?? '',
      enabled: entry.enabled,
    });
    setEntryModalOpen(true);
  };

  const handleSaveEntry = async (payload: VaultSavePayload, targetEditingId: string | null) => {
    if (!firebaseUid) {
      setEntrySaveError('Please sign in as Store Owner before saving to Vault.');
      return;
    }
    setSavingEntry(true);
    setEntrySaveError(null);

    const safeCategory = FIRESTORE_ALLOWED_CATEGORIES.has(payload.category)
      ? payload.category
      : 'Other API';

    const basePayload: Record<string, unknown> = {
      shortName: payload.shortName.trim().slice(0, 80),
      category: safeCategory,
      description: payload.description.trim().slice(0, 500),
      keyReference: payload.keyReference.trim().slice(0, 400),
      enabled: Boolean(payload.enabled),
      updatedBy: firebaseUid,
      updatedAt: serverTimestamp(),
    };
    if (payload.envVarName?.trim()) {
      basePayload.envVarName = payload.envVarName.trim().slice(0, 80);
    }
    if (payload.endpointOrDomain?.trim()) {
      basePayload.endpointOrDomain = payload.endpointOrDomain.trim().slice(0, 250);
    }
    if (payload.expiryDate?.trim()) {
      basePayload.expiryDate = payload.expiryDate.trim().slice(0, 30);
    }

    try {
      if (targetEditingId) {
        await updateDoc(doc(db, 'integrationVault', targetEditingId), basePayload);
        showToastRef.current(`Updated "${payload.shortName}" in Vault`);
      } else {
        const safeUid = firebaseUid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'owner';
        const newId = `key_${Date.now()}_${safeUid}`;
        await setDoc(doc(db, 'integrationVault', newId), {
          ...basePayload,
          createdAt: serverTimestamp(),
        });
        showToastRef.current(`Saved "${payload.shortName}" to Vault`);
      }
      setVaultLoadError(null);
      setVaultTab('custom');
      setEntryModalOpen(false);
    } catch (err) {
      const path = targetEditingId ? `integrationVault/${targetEditingId}` : 'integrationVault';
      logFirestoreError(err, targetEditingId ? OperationType.UPDATE : OperationType.CREATE, path);
      if (isQuotaExceededError(err)) {
        setQuotaExceeded(true);
        setEntrySaveError(
          'Firestore daily free write quota is exhausted (resets 1:30 PM IST / midnight PT). Try again after reset.'
        );
      } else if (isPermissionDeniedError(err)) {
        setEntrySaveError(
          'Permission denied by live Firestore rules. Click "Copy Rules" at the top of this page and Publish the latest firestore.rules in Firebase Console, then click Save to Vault again.'
        );
      } else {
        const msg = err instanceof Error ? err.message : 'Unable to save record right now.';
        setEntrySaveError(`Save failed: ${msg}`);
      }
    } finally {
      setSavingEntry(false);
    }
  };

  const handleToggleEntry = async (entry: IntegrationKeyEntry) => {
    if (!firebaseUid) return;
    try {
      await updateDoc(doc(db, 'integrationVault', entry.id), {
        enabled: !entry.enabled,
        updatedBy: firebaseUid,
        updatedAt: serverTimestamp(),
      });
      showToastRef.current(`${entry.shortName} ${!entry.enabled ? 'enabled' : 'disabled'}`);
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, `integrationVault/${entry.id}`);
      showToastRef.current(
        isPermissionDeniedError(err)
          ? 'Permission denied. Publish latest firestore.rules in Firebase Console.'
          : 'Failed to update Vault record status.'
      );
    }
  };

  const handleDeleteEntry = async (entry: IntegrationKeyEntry) => {
    try {
      await deleteDoc(doc(db, 'integrationVault', entry.id));
      showToastRef.current(`Removed "${entry.shortName}" from Vault`);
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `integrationVault/${entry.id}`);
      showToastRef.current(
        isPermissionDeniedError(err)
          ? 'Permission denied. Publish latest firestore.rules in Firebase Console.'
          : 'Failed to delete Vault record.'
      );
    }
  };

  // Grouped & filtered environment services
  const groupedEnvServices = useMemo<EnvServiceGroup[]>(() => {
    const buckets = new Map<string, EnvServiceGroup>();
    for (const item of envItems) {
      const meta = resolveEnvServiceGroupMeta(item);
      const existing = buckets.get(meta.groupId);
      if (existing) {
        existing.items.push(item);
        if (item.configured) existing.configuredCount += 1;
        existing.isMultiKey = existing.items.length > 1;
      } else {
        buckets.set(meta.groupId, {
          ...meta,
          items: [item],
          configuredCount: item.configured ? 1 : 0,
          isMultiKey: false,
        });
      }
    }
    return Array.from(buckets.values());
  }, [envItems]);

  const filteredEnvGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return groupedEnvServices.filter((group) => {
      if (categoryFilter !== 'All' && group.category !== categoryFilter) return false;
      if (!q) return true;
      if (
        group.label.toLowerCase().includes(q) ||
        group.category.toLowerCase().includes(q) ||
        group.description.toLowerCase().includes(q)
      ) {
        return true;
      }
      return group.items.some(
        (item) =>
          item.envVar.toLowerCase().includes(q) ||
          item.label.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
      );
    });
  }, [groupedEnvServices, categoryFilter, searchQuery]);

  const findVaultEntryForGroup = useCallback(
    (group: EnvServiceGroup): IntegrationKeyEntry | undefined => {
      if (group.presetId) {
        const byPreset = entries.find(
          (entry) => detectServicePresetId(entry.envVarName, entry.shortName) === group.presetId
        );
        if (byPreset) return byPreset;
      }
      const envSet = new Set(group.items.map((it) => it.envVar.toUpperCase()));
      return entries.find((entry) => {
        const primary = (entry.envVarName || '').trim().toUpperCase();
        if (primary && envSet.has(primary)) return true;
        const refUpper = (entry.keyReference || '').toUpperCase();
        for (const envName of envSet) {
          if (refUpper.includes(`ENV_BOUND:${envName}`)) return true;
        }
        return false;
      });
    },
    [entries]
  );

  const openGroupVaultModal = useCallback(
    (group: EnvServiceGroup) => {
      setEntrySaveError(null);
      const existing = findVaultEntryForGroup(group);
      if (existing) {
        setEntryDraft({
          id: existing.id,
          presetId: group.presetId,
          shortName: existing.shortName,
          category: existing.category,
          description: existing.description,
          keyReference: existing.keyReference,
          envVarName: existing.envVarName ?? '',
          endpointOrDomain: existing.endpointOrDomain ?? '',
          expiryDate: existing.expiryDate ?? '',
          enabled: existing.enabled,
        });
        setEntryModalOpen(true);
        return;
      }

      if (group.presetId) {
        const preset = VAULT_SERVICE_PRESETS.find((p) => p.id === group.presetId);
        if (preset) {
          setEntryDraft({
            id: null,
            presetId: preset.id,
            shortName: preset.defaultName,
            category: preset.displayGroup,
            description: preset.description,
            keyReference: '',
            envVarName: preset.primaryEnvVar,
            endpointOrDomain: '',
            expiryDate: '',
            enabled: group.configuredCount > 0,
          });
          setEntryModalOpen(true);
          return;
        }
      }

      const first = group.items[0];
      setEntryDraft({
        id: null,
        presetId: 'custom',
        shortName: group.label,
        category: group.category || 'Other API',
        description: group.description,
        keyReference: group.items.map((i) => `ENV_BOUND:${i.envVar}`).join(' | '),
        envVarName: first?.envVar || '',
        endpointOrDomain: '',
        expiryDate: '',
        enabled: group.configuredCount > 0,
      });
      setEntryModalOpen(true);
    },
    [findVaultEntryForGroup]
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((item) => {
      const displayCat = getEntryDisplayCategory(item);
      if (
        categoryFilter !== 'All' &&
        item.category !== categoryFilter &&
        displayCat !== categoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.shortName.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        displayCat.toLowerCase().includes(q) ||
        (item.envVarName ?? '').toLowerCase().includes(q) ||
        item.keyReference.toLowerCase().includes(q)
      );
    });
  }, [entries, categoryFilter, searchQuery]);

  // Billing estimate (uses live server FX rate automatically unless manually overridden)
  const effectiveUsdToInr = useManualFxRate
    ? Number(usdRateDraft) || liveFxRate || firewall.usdToInrRate
    : liveFxRate ?? firewall.usdToInrRate;
  const billing = useMemo(
    () =>
      calculateIndiaBillingEstimate(
        { ...dailyStats, realtimeUpdateUnits: 0 },
        effectiveUsdToInr
      ),
    [dailyStats, effectiveUsdToInr]
  );
  const localRealtimeBillingNote = useMemo(() => {
    const units = localBreakdown.realtimeUpdateUnits || 0;
    return `Cloud-aggregated estimate excludes browser-local realtime update units (${units.toLocaleString('en-IN')} units recorded in this browser today).`;
  }, [localBreakdown.realtimeUpdateUnits]);

  // Theme helper classes
  const t = darkMode
    ? {
        shell: 'bg-[#070B14] text-slate-100 rounded-2xl p-4 sm:p-6 border border-slate-800/80 shadow-xl',
        card: 'bg-[#0F172A] border border-slate-800/90 rounded-2xl',
        subCard: 'bg-[#0B1220] border border-slate-800 rounded-xl',
        muted: 'text-slate-400',
        heading: 'text-white',
        input:
          'bg-[#0B1220] border border-slate-700 text-slate-100 placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/40',
        divider: 'border-slate-800',
        rowHover: 'hover:bg-slate-800/40',
        ghostBtn:
          'border border-slate-700 bg-[#0B1220] text-slate-200 hover:border-slate-500 hover:text-white',
      }
    : {
        shell: 'bg-slate-50 text-slate-900 rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-sm',
        card: 'bg-white border border-slate-200 rounded-2xl shadow-xs',
        subCard: 'bg-slate-50 border border-slate-200 rounded-xl',
        muted: 'text-slate-500',
        heading: 'text-slate-900',
        input:
          'bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/30',
        divider: 'border-slate-200',
        rowHover: 'hover:bg-slate-50',
        ghostBtn:
          'border border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:text-slate-900',
      };

  // Owner Access Guard
  if (!isStoreOwner) {
    return (
      <div className="max-w-lg mx-auto my-12 rounded-2xl bg-[#0F172A] border border-rose-500/30 p-8 text-center text-slate-100 shadow-xl">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center mb-4">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-bold mb-2">Store Owner Access Only</h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          The Website Firewall, TOTP Vault, and Firebase Billing Control Center are restricted exclusively to verified Store Owners.
        </p>
      </div>
    );
  }

  // Loading Skeleton
  if (authLoading) {
    return (
      <div className="max-w-md mx-auto my-12 rounded-2xl bg-[#0B1220] border border-slate-800 p-8 text-slate-100 shadow-xl">
        <div className="flex flex-col items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-slate-800 animate-pulse" />
          <div className="h-5 w-48 rounded bg-slate-800 animate-pulse" />
          <div className="h-3.5 w-64 rounded bg-slate-800/80 animate-pulse" />
          <div className="w-full h-12 rounded-xl bg-slate-800/70 animate-pulse mt-2" />
          <p className="text-xs text-slate-400 mt-1">Checking Google Authenticator 2FA status...</p>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // MODULE 1: GOOGLE AUTHENTICATOR (TOTP) 2FA ONLY ENTRY GATE
  // -------------------------------------------------------------------------
  if (!isUnlocked) {
    const isSetupMode = !authDoc?.totpConfigured || !authDoc.encryptedSecret;

    return (
      <div className="min-h-[72vh] flex items-center justify-center p-2 sm:p-6">
        <div className="w-full max-w-lg rounded-2xl bg-[#070B14] border border-slate-800 text-slate-100 shadow-2xl overflow-hidden">
          <div className="p-6 sm:p-8 bg-gradient-to-br from-[#0F172A] via-[#0B1220] to-[#070B14] border-b border-slate-800 text-center">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mb-4">
              {isSetupMode ? <Smartphone className="w-7 h-7" /> : <Shield className="w-7 h-7" />}
            </div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-400 mb-1">
              {VAULT_TOTP_ISSUER}
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              {isSetupMode ? 'Setup Google Authenticator 2FA' : '2-Factor Authentication Required'}
            </h1>
            <p className="text-xs text-slate-400 mt-1.5">
              Account: <span className="font-mono text-slate-200">{VAULT_TOTP_ACCOUNT}</span>
            </p>
          </div>

          <div className="p-6 sm:p-8 flex flex-col gap-5">
            {isSetupMode ? (
              <>
                <div className="rounded-xl bg-[#0F172A] border border-slate-800 p-4 flex flex-col items-center gap-3">
                  <p className="text-xs text-slate-300 text-center">
                    1. Scan this QR code in the <strong>Google Authenticator</strong> app on your phone:
                  </p>
                  {setupQrDataUrl ? (
                    <img
                      src={setupQrDataUrl}
                      alt="Google Authenticator Setup QR Code"
                      className="w-48 h-48 rounded-xl border-4 border-white bg-white shadow-lg"
                    />
                  ) : (
                    <div className="w-48 h-48 rounded-xl bg-slate-800 animate-pulse" />
                  )}

                  <div className="w-full pt-2 border-t border-slate-800 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span>Or enter this manual setup key:</span>
                      <button
                        type="button"
                        onClick={() => {
                          setSetupError(null);
                          setOtpInput('');
                          void prepareSetupSecret(true);
                          showToastRef.current('Generated a new setup key — scan it in Google Authenticator');
                        }}
                        className="text-emerald-400 hover:text-emerald-300 underline cursor-pointer shrink-0"
                      >
                        Generate new key
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700">
                      <code className="font-mono text-xs text-emerald-300 tracking-wider break-all">
                        {formatSecretForDisplay(setupSecret)}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(setupSecret);
                          showToastRef.current('Manual setup key copied');
                        }}
                        className="p-1.5 rounded-md hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer shrink-0"
                        aria-label="Copy manual setup key"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="totp-setup-input"
                    className="text-xs font-semibold text-slate-300 flex items-center justify-between"
                  >
                    <span>2. Enter 6-digit code to verify &amp; lock vault</span>
                    <span className="font-mono text-[11px] text-emerald-400 tabular-nums">
                      {totpSecondsLeft}s
                    </span>
                  </label>
                  <input
                    id="totp-setup-input"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="one-time-code"
                    autoFocus
                    maxLength={6}
                    value={otpInput}
                    disabled={setupSubmitting}
                    onChange={(e) => handleOtpInputChange(e.target.value, true)}
                    placeholder="000000"
                    className="w-full py-3.5 px-4 rounded-xl bg-[#0F172A] border border-slate-700 text-white font-mono text-2xl font-bold tracking-[0.55em] text-center focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  {setupError && (
                    <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex flex-col gap-2.5">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{setupError}</span>
                      </div>
                      {rulesNotDeployed && (
                        <div className="pt-2 border-t border-rose-500/20 flex flex-col gap-2">
                          <p className="text-[11px] text-rose-200/90 leading-relaxed">
                            Database: <code className="font-mono text-white">{firebaseConfig.firestoreDatabaseId}</code>
                            <br />
                            Your current QR setup key is kept safe — after publishing <code className="font-mono text-white">firestore.rules</code> in Firebase Console → Firestore Database → Rules, enter the latest 6-digit code and tap Verify.
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={rulesActionBusy !== null}
                              onClick={() => void handleFetchFullProjectRules('copy')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-[11px] cursor-pointer disabled:opacity-60"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              {rulesActionBusy === 'copy' ? 'Copying...' : 'Copy Full firestore.rules'}
                            </button>
                            <button
                              type="button"
                              disabled={rulesActionBusy !== null}
                              onClick={() => void handleFetchFullProjectRules('download')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-[11px] cursor-pointer disabled:opacity-60"
                            >
                              <Download className="w-3.5 h-3.5" />
                              {rulesActionBusy === 'download' ? 'Preparing...' : 'Download'}
                            </button>
                            <button
                              type="button"
                              disabled={rulesActionBusy !== null}
                              onClick={() => void handleRetryRulesCheck()}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-600 hover:bg-slate-800 text-slate-200 font-semibold text-[11px] cursor-pointer disabled:opacity-60"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${rulesActionBusy === 'retry' ? 'animate-spin' : ''}`} />
                              Retry
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={setupSubmitting || otpInput.length !== 6}
                    onClick={() => void handleCompleteTotpSetup()}
                    className="mt-1 w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
                  >
                    {setupSubmitting ? 'Verifying & Encrypting...' : 'Verify & Enable 2FA Lock'}
                  </button>
                </div>
              </>
            ) : (
              <>
                {isLockedOut ? (
                  <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 p-5 text-center flex flex-col items-center gap-2">
                    <ShieldAlert className="w-8 h-8 text-rose-400" />
                    <p className="text-sm font-bold text-rose-200">
                      Brute-Force Protection Active
                    </p>
                    <p className="text-xs text-rose-300">
                      5 failed attempts detected. Please wait{' '}
                      <span className="font-mono font-bold">
                        {Math.floor(lockoutRemainingSec / 60)}:
                        {String(lockoutRemainingSec % 60).padStart(2, '0')}
                      </span>{' '}
                      before trying again.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>Open Google Authenticator &amp; enter 6-digit code</span>
                      <span className="font-mono text-emerald-400 tabular-nums">
                        Refreshes in {totpSecondsLeft}s
                      </span>
                    </div>

                    <div className="w-full h-1 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-emerald-400 transition-all duration-1000 linear"
                        style={{ width: `${(totpSecondsLeft / 30) * 100}%` }}
                      />
                    </div>

                    <input
                      ref={otpInputRef}
                      id="totp-login-input"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="one-time-code"
                      autoFocus
                      maxLength={6}
                      value={otpInput}
                      disabled={verifyingOtp || isLockedOut}
                      onChange={(e) => handleOtpInputChange(e.target.value, false)}
                      placeholder="••••••"
                      aria-label="6-digit Google Authenticator code"
                      className="w-full py-4 px-4 rounded-xl bg-[#0F172A] border border-slate-700 text-white font-mono text-3xl font-bold tracking-[0.6em] text-center focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />

                    {otpError && (
                      <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{otpError}</span>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={verifyingOtp || otpInput.length !== 6 || isLockedOut}
                      onClick={() => void handleVerifyReturningOtp()}
                      className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Unlock className="w-4 h-4" />
                      {verifyingOtp ? 'Verifying OTP...' : 'Unlock Control Center'}
                    </button>

                    <p className="text-[11px] text-slate-500 text-center">
                      Auto-submits on the 6th digit • Passwords &amp; bypass links disabled • Lockout: 5 fails = 5 min ban
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Status badge helper for Firewall
  const firewallStatus = firewall.killSwitchEnabled
    ? { label: 'LOCKDOWN / EMERGENCY STOP', tone: 'bg-rose-500/20 text-rose-400 border-rose-500/40', dot: 'bg-rose-500 animate-pulse' }
    : firewall.readOnlySafeModeEnabled
    ? { label: 'READ-ONLY SAFE MODE', tone: 'bg-amber-500/20 text-amber-400 border-amber-500/40', dot: 'bg-amber-400' }
    : firewall.rateLimitShieldEnabled
    ? { label: 'ACTIVE · BOT SHIELD ON', tone: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40', dot: 'bg-emerald-400' }
    : { label: 'ACTIVE', tone: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30', dot: 'bg-emerald-400' };

  const isLegacyIstTransitionDay = ptDateKey === '2026_12_26';
  const effectiveReadUnits = dailyStats.reads > 0 ? dailyStats.reads : localBreakdown.readUnits;
  const effectiveWriteUnits = dailyStats.writes > 0 ? dailyStats.writes : localBreakdown.writeUnits;
  const effectiveDeleteUnits = dailyStats.deletes > 0 ? dailyStats.deletes : localBreakdown.deleteUnits;
  const effectiveRealtimeUnits = localBreakdown.realtimeUpdateUnits;
  const readPct = Math.min(100, (effectiveReadUnits / FIREBASE_FREE_LIMITS.readUnitsPerDay) * 100);
  const writePct = Math.min(100, (effectiveWriteUnits / FIREBASE_FREE_LIMITS.writeUnitsPerDay) * 100);
  const deletePct = Math.min(100, (effectiveDeleteUnits / FIREBASE_FREE_LIMITS.writeUnitsPerDay) * 100);
  const realtimePct = Math.min(
    100,
    (effectiveRealtimeUnits / FIREBASE_FREE_LIMITS.realtimeUpdateUnitsPerDay) * 100
  );
  const resetHours = Math.floor(ptReset.msUntilReset / 3_600_000);
  const resetMins = Math.floor((ptReset.msUntilReset % 3_600_000) / 60_000);
  const resetSecs = Math.floor((ptReset.msUntilReset % 60_000) / 1_000);
  const resetCountdownText = `${String(resetHours).padStart(2, '0')}h ${String(resetMins).padStart(2, '0')}m ${String(resetSecs).padStart(2, '0')}s`;
  const collectionRows = Object.entries(localBreakdown.byCollection).sort(
    (a, b) =>
      b[1].readUnits + b[1].realtimeUpdateUnits + b[1].writeUnits -
      (a[1].readUnits + a[1].realtimeUpdateUnits + a[1].writeUnits)
  );
  const operationRows = Object.entries(localBreakdown.byOperation).sort((a, b) => b[1] - a[1]);
  const envConfiguredCount = envItems.filter((i) => i.configured).length;

  return (
    <div className={t.shell}>
      <div className="flex flex-col gap-6">
        {quotaExceeded && (
          <div
            role="alert"
            className="rounded-2xl border border-amber-500/50 bg-amber-500/15 px-5 py-4 text-amber-100 flex flex-wrap items-start justify-between gap-3"
          >
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <p className="font-bold text-amber-300 text-sm">
                  Firebase Free Daily Read Quota Warning (HTTP 429)
                </p>
                <p className="mt-1">
                  Google Firestore server ne <strong>abhi</strong> <code className="font-mono">HTTP 429 RESOURCE_EXHAUSTED</code> return kiya hai — is project ke <strong>50,000 free read units/day</strong> sachmuch khatam ho chuke hain. Aapka saved data bilkul safe hai. Purana counter sirf <strong>1 read/doc</strong> ginta tha (isliye kam dikhta tha); ab app <strong>4 KiB Enterprise Read Units</strong> count karega.
                </p>
                <p className="mt-1 text-amber-200/80">
                  Reset: <strong>midnight Pacific Time ({ptReset.istResetTimeLabel})</strong> • Details:{' '}
                  <a
                    href="https://firebase.google.com/pricing#cloud-firestore"
                    target="_blank"
                    rel="noreferrer"
                    className="underline font-semibold hover:text-white"
                  >
                    Firestore Enterprise (Spark) Pricing
                  </a>
                </p>
              </div>
            </div>
            <div className="shrink-0 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setQuotaExceeded(false)}
                className="px-3 py-2 rounded-lg border border-amber-400/40 text-amber-200 hover:bg-amber-500/20 font-semibold text-xs cursor-pointer"
              >
                Dismiss
              </button>
              <a
                href={FIRESTORE_UPGRADE_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs transition-colors"
              >
                Open Firebase Quota
              </a>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* MODULE 2: MASTER WEBSITE FIREWALL & TRAFFIC CONTROL               */}
        {/* ================================================================= */}
        <section className={`${t.card} overflow-hidden`}>
          <div className={`px-5 py-4 border-b ${t.divider} flex flex-wrap items-center justify-between gap-3`}>
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
                  firewall.killSwitchEnabled
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                    : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                }`}
              >
                {firewall.killSwitchEnabled ? (
                  <ShieldAlert className="w-6 h-6" />
                ) : (
                  <ShieldCheck className="w-6 h-6" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className={`text-base sm:text-lg font-bold tracking-tight ${t.heading}`}>
                    Master Website Firewall &amp; Traffic Control
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-bold tracking-wide ${firewallStatus.tone}`}
                  >
                    <span className={`w-2 h-2 rounded-full ${firewallStatus.dot}`} />
                    {firewallStatus.label}
                  </span>
                </div>
                <p className={`text-xs ${t.muted} mt-0.5`}>
                  Synced live to <code className="font-mono">system_security/firewall_config</code> • Protected by Google Authenticator 2FA ({VAULT_TOTP_ACCOUNT})
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadRules}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Download Hardened Rules
              </button>
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer ${t.ghostBtn}`}
                title="Toggle dark/light dashboard theme"
              >
                {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span>{darkMode ? 'Light' : 'Dark'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRotateStep('verify-current');
                  setRotateError(null);
                  setRotateCurrentOtp('');
                  setRotateNewOtp('');
                  setRotateModalOpen(true);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer ${t.ghostBtn}`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Rotate 2FA</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsUnlocked(false);
                  setOtpInput('');
                  setOtpError(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-400 text-xs font-semibold cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Lock Now</span>
              </button>
            </div>
          </div>

          <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Toggle 1: Emergency Master Kill-Switch */}
            <div
              className={`p-4 rounded-xl border transition-colors ${
                firewall.killSwitchEnabled
                  ? 'bg-rose-500/10 border-rose-500/50'
                  : t.subCard
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Zap
                    className={`w-4 h-4 shrink-0 ${
                      firewall.killSwitchEnabled ? 'text-rose-400' : t.muted
                    }`}
                  />
                  <h3 className={`text-sm font-bold ${t.heading}`}>
                    Emergency Master Kill-Switch
                  </h3>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={firewall.killSwitchEnabled}
                  disabled={savingFirewall}
                  onClick={() =>
                    void persistFirewallConfig(
                      { killSwitchEnabled: !firewall.killSwitchEnabled },
                      !firewall.killSwitchEnabled
                        ? 'EMERGENCY LOCKDOWN enabled — public traffic halted'
                        : 'Public website traffic restored'
                    )
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                    firewall.killSwitchEnabled ? 'bg-rose-500' : 'bg-slate-600'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      firewall.killSwitchEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
              <p className={`text-xs ${t.muted} mt-2 leading-relaxed`}>
                Immediately blocks all non-admin traffic and shows a clean maintenance screen to public visitors.
              </p>
            </div>

            {/* Toggle 2: Bot & Rate-Limit Shield */}
            <div
              className={`p-4 rounded-xl border transition-colors ${
                firewall.rateLimitShieldEnabled
                  ? 'bg-emerald-500/10 border-emerald-500/40'
                  : t.subCard
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Shield
                    className={`w-4 h-4 shrink-0 ${
                      firewall.rateLimitShieldEnabled ? 'text-emerald-400' : t.muted
                    }`}
                  />
                  <h3 className={`text-sm font-bold ${t.heading}`}>
                    Bot &amp; Rate-Limit Shield
                  </h3>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={firewall.rateLimitShieldEnabled}
                  disabled={savingFirewall}
                  onClick={() =>
                    void persistFirewallConfig(
                      { rateLimitShieldEnabled: !firewall.rateLimitShieldEnabled },
                      !firewall.rateLimitShieldEnabled
                        ? `Bot shield active (>${firewall.rateLimitMaxPerMinute ?? DEFAULT_RATE_LIMIT_MAX_PER_MIN} req/min + limit ${firewall.shieldQueryLimit ?? DEFAULT_SHIELD_QUERY_LIMIT})`
                        : 'Bot shield disabled'
                    )
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                    firewall.rateLimitShieldEnabled ? 'bg-emerald-500' : 'bg-slate-600'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      firewall.rateLimitShieldEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
              <p className={`text-xs ${t.muted} mt-2 leading-relaxed`}>
                Throttles sessions above <strong>{firewall.rateLimitMaxPerMinute ?? DEFAULT_RATE_LIMIT_MAX_PER_MIN} requests/min</strong> and enforces strict pagination (<code className="font-mono">limit({firewall.shieldQueryLimit ?? DEFAULT_SHIELD_QUERY_LIMIT})</code>).
              </p>
            </div>

            {/* Toggle 3: Read-Only Safe Mode */}
            <div
              className={`p-4 rounded-xl border transition-colors ${
                firewall.readOnlySafeModeEnabled
                  ? 'bg-amber-500/10 border-amber-500/40'
                  : t.subCard
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <FileCode2
                    className={`w-4 h-4 shrink-0 ${
                      firewall.readOnlySafeModeEnabled ? 'text-amber-400' : t.muted
                    }`}
                  />
                  <h3 className={`text-sm font-bold ${t.heading}`}>
                    Read-Only Safe Mode
                  </h3>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={firewall.readOnlySafeModeEnabled}
                  disabled={savingFirewall}
                  onClick={() =>
                    void persistFirewallConfig(
                      { readOnlySafeModeEnabled: !firewall.readOnlySafeModeEnabled },
                      !firewall.readOnlySafeModeEnabled
                        ? 'Read-Only Safe Mode ON — public writes paused'
                        : 'Read-Only Safe Mode OFF'
                    )
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                    firewall.readOnlySafeModeEnabled ? 'bg-amber-500' : 'bg-slate-600'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      firewall.readOnlySafeModeEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
              <p className={`text-xs ${t.muted} mt-2 leading-relaxed`}>
                Public visitors browse cached pages while all new form submissions, uploads, and writes are blocked.
              </p>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* MODULE 3: LIVE FIREBASE QUOTA & INDIA 18% GST BILLING ESTIMATOR   */}
        {/* ================================================================= */}
        <section className={`${t.card} overflow-hidden`}>
          <div className={`px-5 py-4 border-b ${t.divider} flex flex-wrap items-center justify-between gap-3`}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0">
                <Activity className="w-5 h-5" />
              </div>
              <div>
                <h2 className={`text-base font-bold ${t.heading}`}>
                  Firebase Enterprise Usage Estimator (Client-Side · {ptReset.pacificOffsetLabel})
                </h2>
                <p className={`text-xs ${t.muted}`}>
                  Estimated only (NOT Google&apos;s bill) • <code className="font-mono">system_stats/{getDailyStatsDocId(ptDateKey)}</code> • Resets in{' '}
                  <strong className="font-mono text-sky-400">{resetCountdownText}</strong> ({ptReset.istResetTimeLabel} / 12:00 AM {ptReset.pacificOffsetLabel})
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {billing.isWithinFreeTier ? (
                <span
                  title={localRealtimeBillingNote}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-xs font-bold"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Safe / Within Free Tier (₹0.00)
                </span>
              ) : (
                <span
                  title={localRealtimeBillingNote}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-400 text-xs font-bold"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Projected Overage: {formatInr(billing.totalPayableInr)}
                </span>
              )}
              <button
                type="button"
                disabled={flushingPending}
                onClick={() => void handleFlushPendingUsage()}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 ${t.ghostBtn}`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${flushingPending ? 'animate-spin' : ''}`} />
                {flushingPending
                  ? 'Syncing...'
                  : pendingOpsCount > 0
                  ? `Sync Now (+${pendingOpsCount})`
                  : 'Live Sync Active'}
              </button>
            </div>
          </div>

          <div className="p-5 grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Left: Separate Enterprise Estimated Counters */}
            <div className="xl:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                {
                  title: 'Est. Read Units (4 KiB)',
                  subtitle: isLegacyIstTransitionDay
                    ? `Cloud aggregate (incl. pre-fix IST) • Browser: ${localBreakdown.readUnits.toLocaleString('en-IN')}`
                    : `Cloud aggregate • This browser: ${localBreakdown.readUnits.toLocaleString('en-IN')}`,
                  icon: Database,
                  used: effectiveReadUnits,
                  limit: FIREBASE_FREE_LIMITS.readUnitsPerDay,
                  pct: readPct,
                  rate: `Ref: $${FIREBASE_OVERAGE_USD_PER_100K.reads}/100k*`,
                },
                {
                  title: 'Est. Real-time Update Units (This Browser)',
                  subtitle: 'Subsequent onSnapshot pushes (separate pool, browser-local)',
                  icon: Activity,
                  used: effectiveRealtimeUnits,
                  limit: FIREBASE_FREE_LIMITS.realtimeUpdateUnitsPerDay,
                  pct: realtimePct,
                  rate: `Ref: $${FIREBASE_OVERAGE_USD_PER_100K.realtimeUpdates}/100k*`,
                },
                {
                  title: 'Est. Write Units (1 KiB)',
                  subtitle: `Cloud aggregate • This browser: ${localBreakdown.writeUnits.toLocaleString('en-IN')}`,
                  icon: Zap,
                  used: effectiveWriteUnits,
                  limit: FIREBASE_FREE_LIMITS.writeUnitsPerDay,
                  pct: writePct,
                  rate: `Ref: $${FIREBASE_OVERAGE_USD_PER_100K.writes}/100k*`,
                },
                {
                  title: 'Est. Delete Ops',
                  subtitle: `Uses Write Units pool • This browser: ${localBreakdown.deleteUnits.toLocaleString('en-IN')}`,
                  icon: Trash2,
                  used: effectiveDeleteUnits,
                  limit: FIREBASE_FREE_LIMITS.writeUnitsPerDay,
                  pct: deletePct,
                  rate: 'Shares Write Units',
                },
              ].map((m) => {
                const Icon = m.icon;
                const barColor =
                  m.pct >= 90 ? 'bg-rose-500' : m.pct >= 70 ? 'bg-amber-400' : 'bg-emerald-400';
                return (
                  <div key={m.title} className={`${t.subCard} p-4 flex flex-col gap-2`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-semibold flex items-center gap-1.5 ${t.heading}`}>
                        <Icon className="w-3.5 h-3.5 text-sky-400" />
                        {m.title}
                      </span>
                      <span className={`text-[10px] font-mono ${t.muted}`}>{m.rate}</span>
                    </div>
                    <p className={`text-[10px] ${t.muted} -mt-1`}>{m.subtitle}</p>
                    <div className="flex items-baseline justify-between gap-2">
                      {statsLoading ? (
                        <div className="h-6 w-20 rounded bg-slate-700/40 animate-pulse" />
                      ) : (
                        <span className={`text-xl font-bold tabular-nums ${t.heading}`}>
                          {m.used.toLocaleString('en-IN')}
                        </span>
                      )}
                      <span className={`text-[11px] font-mono ${t.muted}`}>
                        / {m.limit.toLocaleString('en-IN')} ref*
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-700/40 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${barColor}`}
                        style={{ width: `${Math.max(m.used > 0 ? 2 : 0, m.pct)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={t.muted}>{m.pct.toFixed(1)}% of ref cap</span>
                      {m.title.startsWith('Est. Read Units') && (
                        <span className="font-mono text-amber-400">
                          Cutoff: {firewall.autoCutoffReadsPerDay.toLocaleString('en-IN')}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}

              <div className={`${t.subCard} sm:col-span-2 px-4 py-3 flex flex-col gap-2 text-xs`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className={t.muted}>
                    Blocked by Kill-Switch/Read-Only:{' '}
                    <strong className={t.heading}>{dailyStats.blockedRequests}</strong>
                  </span>
                  <span className={t.muted}>
                    Throttled by Bot Shield:{' '}
                    <strong className="text-amber-400">{dailyStats.rateLimitedRequests}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowBreakdown((v) => !v)}
                    className="text-sky-400 hover:text-sky-300 font-semibold underline cursor-pointer text-[11px]"
                  >
                    {showBreakdown ? 'Hide Collection Breakdown' : 'View Collection & Op Breakdown'}
                  </button>
                </div>

                {showBreakdown && (
                  <div className={`mt-2 pt-2 border-t ${t.divider} grid grid-cols-1 md:grid-cols-2 gap-3`}>
                    <div>
                      <p className={`text-[11px] font-bold mb-1.5 ${t.heading}`}>
                        By Collection (This Browser · {ptDateKey} PT)
                      </p>
                      {collectionRows.length === 0 ? (
                        <p className={`text-[11px] ${t.muted}`}>No tracked client ops yet today.</p>
                      ) : (
                        <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                          {collectionRows.map(([col, bucket]) => (
                            <div
                              key={col}
                              className="flex items-center justify-between gap-2 text-[11px] font-mono"
                            >
                              <span className="truncate">{col}</span>
                              <span className="shrink-0 text-slate-400">
                                R:{bucket.readUnits} RT:{bucket.realtimeUpdateUnits} W:{bucket.writeUnits} D:{bucket.deleteUnits}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <div>
                      <p className={`text-[11px] font-bold mb-1.5 ${t.heading}`}>
                        By Operation (Estimated Units)
                      </p>
                      {operationRows.length === 0 ? (
                        <p className={`text-[11px] ${t.muted}`}>No operations recorded yet today.</p>
                      ) : (
                        <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                          {operationRows.map(([op, count]) => (
                            <div
                              key={op}
                              className="flex items-center justify-between gap-2 text-[11px] font-mono"
                            >
                              <span className="truncate">{op}</span>
                              <span className="shrink-0 text-sky-400">{count}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <p className={`text-[11px] ${t.muted} leading-relaxed`}>
                  <strong>Estimated vs. Verified Billing:</strong> Client counters use UTF-8 byte estimates in Pacific Time (<code className="font-mono">America/Los_Angeles</code>) and preserve legacy IST records.{' '}
                  <strong>Not measurable client-side:</strong> server-side <code className="font-mono">firestore.rules</code> <code className="font-mono">get()/exists()</code> reads, index entry bytes, unauthenticated visitor reads, server <code className="font-mono">/api/*</code> REST checks, and Console browsing. *Confirm actual <code className="font-mono">databaseEdition</code>, <code className="font-mono">freeTier</code> eligibility, and exact SKUs ({FIREBASE_BILLING_MODEL_META.editionAssumed}) in{' '}
                  <a
                    href={FIRESTORE_UPGRADE_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="underline text-sky-400 hover:text-sky-300"
                  >
                    Google Cloud Console
                  </a>
                  {' '}(metrics: <code className="font-mono">api/billable_read_units</code>, <code className="font-mono">api/billable_realtime_read_units</code>).
                </p>
              </div>
            </div>

            {/* Right: India 18% GST Calculator & Auto-Cutoff Controls */}
            <form
              onSubmit={handleSaveBillingControls}
              className={`xl:col-span-5 ${t.subCard} p-4 flex flex-col justify-between gap-4`}
            >
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <IndianRupee className="w-4 h-4 text-emerald-400" />
                  <h3 className={`text-sm font-bold ${t.heading}`}>
                    India Billing &amp; 18% GST Estimator
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <label className={`text-[11px] font-semibold ${t.muted}`}>
                        USD → INR (₹)
                      </label>
                      <button
                        type="button"
                        disabled={fxLoading}
                        onClick={() => void fetchLiveFxRate(true)}
                        title={
                          liveFxMeta
                            ? `Source: ${liveFxMeta.source} • ${liveFxMeta.rateDate}`
                            : 'Fetch live USD to INR rate'
                        }
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-2.5 h-2.5 ${fxLoading ? 'animate-spin' : ''}`} />
                        {useManualFxRate ? 'Use Live' : liveFxRate ? 'Live' : 'Sync'}
                      </button>
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      min={50}
                      max={200}
                      value={usdRateDraft}
                      onChange={(e) => {
                        setUseManualFxRate(true);
                        setLimitsDraftDirty(true);
                        setFirewallSaveStatus(null);
                        setUsdRateDraft(e.target.value);
                      }}
                      className={`w-full px-3 py-1.5 text-sm font-mono ${t.input}`}
                    />
                  </div>
                  <div>
                    <label className={`block text-[11px] font-semibold ${t.muted} mb-1`}>
                      Auto-Cutoff (Reads/day)
                    </label>
                    <input
                      type="number"
                      step="500"
                      min={1000}
                      max={500000}
                      value={autoCutoffDraft}
                      onChange={(e) => {
                        setLimitsDraftDirty(true);
                        setFirewallSaveStatus(null);
                        setAutoCutoffDraft(e.target.value);
                      }}
                      className={`w-full px-3 py-1.5 text-sm font-mono ${t.input}`}
                    />
                  </div>
                </div>

                <div>
                  <label className={`block text-[11px] font-semibold ${t.muted} mb-1`}>
                    Public Maintenance Message (Kill-Switch)
                  </label>
                  <input
                    type="text"
                    maxLength={280}
                    value={maintenanceMsgDraft}
                    onChange={(e) => {
                      setLimitsDraftDirty(true);
                      setFirewallSaveStatus(null);
                      setMaintenanceMsgDraft(e.target.value);
                    }}
                    className={`w-full px-3 py-1.5 text-xs ${t.input}`}
                  />
                </div>

                {/* Manual Configurable Firewall Limits & Alert Thresholds */}
                <div className={`border-t ${t.divider} pt-3 flex flex-col gap-2.5`}>
                  <span className={`text-[11px] font-bold uppercase tracking-wider ${t.muted}`}>
                    Manual Firewall Limits &amp; Alerts
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className={`block text-[11px] font-semibold ${t.muted} mb-1`}>
                        Rate Limit (req/min)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={200}
                        value={rateLimitDraft}
                        onChange={(e) => {
                          setLimitsDraftDirty(true);
                          setFirewallSaveStatus(null);
                          setRateLimitDraft(e.target.value);
                        }}
                        className={`w-full px-3 py-1.5 text-xs font-mono ${t.input}`}
                      />
                    </div>
                    <div>
                      <label className={`block text-[11px] font-semibold ${t.muted} mb-1`}>
                        Shield Query limit(N)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={200}
                        value={shieldLimitDraft}
                        onChange={(e) => {
                          setLimitsDraftDirty(true);
                          setFirewallSaveStatus(null);
                          setShieldLimitDraft(e.target.value);
                        }}
                        className={`w-full px-3 py-1.5 text-xs font-mono ${t.input}`}
                      />
                    </div>
                    <div>
                      <label className={`block text-[11px] font-semibold ${t.muted} mb-1`}>
                        Daily Read Alert
                      </label>
                      <input
                        type="number"
                        step="500"
                        min={1000}
                        max={200000}
                        value={alertReadsDraft}
                        onChange={(e) => {
                          setLimitsDraftDirty(true);
                          setFirewallSaveStatus(null);
                          setAlertReadsDraft(e.target.value);
                        }}
                        className={`w-full px-3 py-1.5 text-xs font-mono ${t.input}`}
                      />
                    </div>
                    <div>
                      <label className={`block text-[11px] font-semibold ${t.muted} mb-1`}>
                        Attack Alert Count
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={alertBlockedDraft}
                        onChange={(e) => {
                          setLimitsDraftDirty(true);
                          setFirewallSaveStatus(null);
                          setAlertBlockedDraft(e.target.value);
                        }}
                        className={`w-full px-3 py-1.5 text-xs font-mono ${t.input}`}
                      />
                    </div>
                  </div>
                </div>

                <div className={`border-t ${t.divider} pt-3 flex flex-col gap-1.5 text-xs`}>
                  <div className="flex items-center justify-between">
                    <span className={t.muted}>Base Estimated Charge (USD)</span>
                    <span className={`font-mono ${t.heading}`}>
                      ${billing.totalUsd.toFixed(4)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className={t.muted}>Base Estimated Charge (₹)</span>
                    <span className={`font-mono font-semibold ${t.heading}`}>
                      {formatInr(billing.baseInr)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className={t.muted}>18% Indian GST</span>
                    <span className="font-mono text-amber-400">
                      + {formatInr(billing.gstInr)}
                    </span>
                  </div>
                  <div className={`flex items-center justify-between pt-2 border-t ${t.divider} text-sm font-bold`}>
                    <span className={t.heading}>Total Payable Estimate (₹)</span>
                    <span className={billing.isWithinFreeTier ? 'text-emerald-400 font-mono' : 'text-rose-400 font-mono'}>
                      {formatInr(billing.totalPayableInr)}
                    </span>
                  </div>
                </div>
              </div>

              {firewallSaveStatus && (
                <div
                  className={`p-2.5 rounded-lg text-[11px] border leading-snug ${
                    firewallSaveStatus.kind === 'ok'
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                      : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                  }`}
                >
                  {firewallSaveStatus.message}
                </div>
              )}

              <button
                type="submit"
                disabled={savingFirewall}
                className="w-full py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
              >
                {savingFirewall ? 'Saving...' : 'Save Limits, Rate & Auto-Cutoff'}
              </button>
            </form>
          </div>
        </section>

        {/* ================================================================= */}
        {/* MODULE 3B: ATTACK REPORT & LIVE SECURITY ALERTS (ZERO-WRITE)      */}
        {/* ================================================================= */}
        {(() => {
          const readAlertLimit = firewall.alertReadsThreshold ?? DEFAULT_ALERT_READS_THRESHOLD;
          const blockedAlertLimit = firewall.alertBlockedThreshold ?? DEFAULT_ALERT_BLOCKED_THRESHOLD;
          const isReadSpike = dailyStats.reads >= readAlertLimit;
          const totalTodayBlocked = dailyStats.blockedRequests + dailyStats.rateLimitedRequests;
          const isBlockedSpike =
            totalTodayBlocked >= blockedAlertLimit || alertsTotalBlocked >= blockedAlertLimit;
          const hasAnyAlert = isReadSpike || isBlockedSpike || securityAlerts.length > 0;
          const maxHourlyAttack = Math.max(1, ...attackReport.hourlyAttackIst);
          const rateAndCutoffCount =
            attackReport.byType.rate_limit + attackReport.byType.auto_cutoff;
          const probeAndAuthCount =
            attackReport.byType.suspicious_probe + attackReport.byType.auth_denied;

          const eventBadge = (evt: FirewallEventCode) => {
            switch (evt) {
              case 'kill_switch':
                return { label: 'Kill-Switch', cls: 'bg-rose-500/20 text-rose-400 border-rose-500/40' };
              case 'read_only':
                return { label: 'Read-Only', cls: 'bg-amber-500/20 text-amber-400 border-amber-500/40' };
              case 'auto_cutoff':
                return { label: 'Auto-Cutoff', cls: 'bg-purple-500/20 text-purple-300 border-purple-500/40' };
              case 'rate_limit':
                return { label: 'Rate-Limit', cls: 'bg-sky-500/20 text-sky-400 border-sky-500/40' };
              case 'suspicious_probe':
                return { label: 'Scanner Probe', cls: 'bg-orange-500/20 text-orange-400 border-orange-500/40' };
              case 'auth_denied':
                return { label: 'Auth Denied', cls: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/40' };
            }
          };

          return (
            <section className={`${t.card} overflow-hidden`}>
              <div className={`px-5 py-4 border-b ${t.divider} flex flex-wrap items-center justify-between gap-3`}>
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                      hasAnyAlert
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                        : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                    }`}
                  >
                    {hasAnyAlert ? (
                      <ShieldAlert className="w-5 h-5" />
                    ) : (
                      <ShieldCheck className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className={`text-base font-bold ${t.heading}`}>
                        Attack Report &amp; Live Security Alerts
                      </h2>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${
                          hasAnyAlert
                            ? 'bg-rose-500/20 text-rose-400 border-rose-500/40'
                            : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
                        }`}
                      >
                        {hasAnyAlert ? 'Alert: Spike / Blocked Activity' : 'All Clear'}
                      </span>
                    </div>
                    <p className={`text-xs ${t.muted}`}>
                      ₹0 Firestore write cost • In-memory server buffer (last {attackReport.maxBuffer} events) • Alert at{' '}
                      <strong>{readAlertLimit.toLocaleString('en-IN')}</strong> reads/day or{' '}
                      <strong>{blockedAlertLimit}</strong> blocked attempts
                      {attackReport.serverBootIso
                        ? ` • Since ${new Date(attackReport.serverBootIso).toLocaleTimeString('en-IN')} IST`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={rulesActionBusy === 'copy'}
                    onClick={() => void handleFetchFullProjectRules('copy')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 ${t.ghostBtn}`}
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {rulesActionBusy === 'copy' ? 'Copying...' : 'Copy Rules'}
                  </button>
                  <button
                    type="button"
                    disabled={securityAlerts.length === 0}
                    onClick={handleExportAttackReportCsv}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 ${t.ghostBtn}`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                  <button
                    type="button"
                    disabled={alertsLoading}
                    onClick={() => void fetchSecurityAlerts()}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 ${t.ghostBtn}`}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${alertsLoading ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                  {securityAlerts.length > 0 && (
                    <button
                      type="button"
                      disabled={alertsClearing}
                      onClick={() => void handleClearSecurityAlerts()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-400 hover:bg-rose-500/15 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="p-5 flex flex-col gap-4">
                {(isReadSpike || isBlockedSpike) && (
                  <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>
                        {isReadSpike &&
                          `Daily reads (${dailyStats.reads.toLocaleString('en-IN')}) crossed your alert limit (${readAlertLimit.toLocaleString('en-IN')}). `}
                        {isBlockedSpike &&
                          `Blocked/throttled attempts (${Math.max(totalTodayBlocked, alertsTotalBlocked)}) crossed your alert limit (${blockedAlertLimit}).`}
                      </span>
                    </div>
                  </div>
                )}

                {alertsError && (
                  <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{alertsError}</span>
                  </div>
                )}

                {/* Attack Report KPI Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className={`${t.subCard} p-3.5`}>
                    <div className={`text-[11px] font-medium ${t.muted}`}>Total Blocked Hits</div>
                    <div className={`text-xl font-extrabold tabular-nums mt-0.5 ${alertsTotalBlocked > 0 ? 'text-rose-400' : t.heading}`}>
                      {alertsTotalBlocked.toLocaleString('en-IN')}
                    </div>
                    <div className={`text-[11px] ${t.muted}`}>
                      {attackReport.bufferTotal.toLocaleString('en-IN')} in live buffer
                    </div>
                  </div>
                  <div className={`${t.subCard} p-3.5`}>
                    <div className={`text-[11px] font-medium ${t.muted}`}>Rate-Limit / Auto-Cutoff</div>
                    <div className={`text-xl font-extrabold tabular-nums mt-0.5 ${rateAndCutoffCount > 0 ? 'text-sky-400' : t.heading}`}>
                      {rateAndCutoffCount.toLocaleString('en-IN')}
                    </div>
                    <div className={`text-[11px] ${t.muted}`}>
                      Bot &amp; burst throttles
                    </div>
                  </div>
                  <div className={`${t.subCard} p-3.5`}>
                    <div className={`text-[11px] font-medium ${t.muted}`}>Probes / Auth Denied</div>
                    <div className={`text-xl font-extrabold tabular-nums mt-0.5 ${probeAndAuthCount > 0 ? 'text-orange-400' : t.heading}`}>
                      {probeAndAuthCount.toLocaleString('en-IN')}
                    </div>
                    <div className={`text-[11px] ${t.muted}`}>
                      {attackReport.byType.suspicious_probe} probes • {attackReport.byType.auth_denied} 401/403
                    </div>
                  </div>
                  <div className={`${t.subCard} p-3.5`}>
                    <div className={`text-[11px] font-medium ${t.muted}`}>Unique Attacking IPs</div>
                    <div className={`text-xl font-extrabold tabular-nums mt-0.5 ${attackReport.uniqueAttackingIps > 0 ? 'text-amber-400' : t.heading}`}>
                      {attackReport.uniqueAttackingIps.toLocaleString('en-IN')}
                    </div>
                    <div className={`text-[11px] ${t.muted}`}>
                      Distinct client sources
                    </div>
                  </div>
                </div>

                {/* 24-Hour IST Attack Histogram + Top IPs / Paths */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                  <div className={`lg:col-span-6 ${t.subCard} p-4 flex flex-col gap-3`}>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className={`text-xs font-bold uppercase tracking-wider ${t.heading}`}>
                          24-Hour Attack Activity (IST)
                        </h3>
                        <p className={`text-[11px] ${t.muted}`}>
                          Blocked probes, throttles &amp; denied API calls {attackReport.hourlyDateKeyIst ? `(${attackReport.hourlyDateKeyIst})` : ''}
                        </p>
                      </div>
                      <span className={`text-[11px] font-mono ${t.muted}`}>
                        Peak: {Math.max(...attackReport.hourlyAttackIst)}/hr
                      </span>
                    </div>
                    <div className="grid grid-cols-24 gap-1 items-end h-20 pt-2">
                      {attackReport.hourlyAttackIst.map((val, hr) => {
                        const pct = val > 0 ? Math.max(12, Math.round((val / maxHourlyAttack) * 100)) : 4;
                        return (
                          <div
                            key={hr}
                            className="flex flex-col items-center justify-end h-full group"
                            title={`${String(hr).padStart(2, '0')}:00 IST — ${val} blocked event${val === 1 ? '' : 's'}`}
                          >
                            <div
                              className={`w-full rounded-t-sm transition-all ${
                                val > 0 ? 'bg-rose-500/80 group-hover:bg-rose-400' : 'bg-slate-600/30'
                              }`}
                              style={{ height: `${pct}%` }}
                            />
                          </div>
                        );
                      })}
                    </div>
                    <div className={`flex justify-between text-[10px] font-mono ${t.muted}`}>
                      <span>00:00</span>
                      <span>06:00</span>
                      <span>12:00</span>
                      <span>18:00</span>
                      <span>23:00</span>
                    </div>
                  </div>

                  <div className={`lg:col-span-3 ${t.subCard} p-4 flex flex-col gap-2`}>
                    <h3 className={`text-xs font-bold uppercase tracking-wider ${t.heading}`}>
                      Top Attacking IPs
                    </h3>
                    {attackReport.topIps.length === 0 ? (
                      <p className={`text-xs ${t.muted} py-3`}>No attacking IPs recorded yet.</p>
                    ) : (
                      <div className="flex flex-col gap-1.5 max-h-28 overflow-y-auto">
                        {attackReport.topIps.slice(0, 6).map((row) => (
                          <div key={row.ip} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono text-emerald-400 truncate">{row.ip}</span>
                            <span className="font-mono font-bold text-rose-400 shrink-0">×{row.hits}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className={`lg:col-span-3 ${t.subCard} p-4 flex flex-col gap-2`}>
                    <h3 className={`text-xs font-bold uppercase tracking-wider ${t.heading}`}>
                      Top Targeted Paths
                    </h3>
                    {attackReport.topPaths.length === 0 ? (
                      <p className={`text-xs ${t.muted} py-3`}>No targeted paths recorded yet.</p>
                    ) : (
                      <div className="flex flex-col gap-1.5 max-h-28 overflow-y-auto">
                        {attackReport.topPaths.slice(0, 6).map((row) => (
                          <div key={row.path} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className={`font-mono truncate ${t.heading}`} title={row.path}>
                              {row.path}
                            </span>
                            <span className="font-mono font-bold text-amber-400 shrink-0">×{row.hits}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {securityAlerts.length === 0 ? (
                  <div className={`${t.subCard} p-6 text-center text-xs ${t.muted}`}>
                    No blocked requests, scanner probes, auth denials, rate-limit throttles, or kill-switch hits recorded in the live buffer yet.
                    <div className="mt-1.5 text-[11px]">
                      Tip: Republish updated <code className="font-mono">firestore.rules</code> in Firebase Console (via <strong>Copy Rules</strong>) to also enforce Kill-Switch &amp; Read-Only directly on public orders, catering inquiries, and enquiries.
                    </div>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[640px]">
                      <thead>
                        <tr className={`border-b ${t.divider} text-[11px] uppercase tracking-wider ${t.muted}`}>
                          <th className="py-2.5 px-3">Event</th>
                          <th className="py-2.5 px-3">IP Address</th>
                          <th className="py-2.5 px-3">Target Path &amp; Detail</th>
                          <th className="py-2.5 px-3 text-center">Hits</th>
                          <th className="py-2.5 px-3 text-right">Time (IST)</th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${t.divider} text-xs`}>
                        {securityAlerts.map((item) => {
                          const badge = eventBadge(item.eventType);
                          return (
                            <tr key={item.id} className={t.rowHover}>
                              <td className="py-2.5 px-3">
                                <span className={`inline-flex px-2 py-0.5 rounded-full border text-[11px] font-bold whitespace-nowrap ${badge.cls}`}>
                                  {badge.label}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[11px] text-emerald-400">
                                {item.ip}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className={`font-mono text-[11px] ${t.heading}`}>{item.path}</div>
                                <div className={`text-[11px] ${t.muted}`}>{item.detail}</div>
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span className="inline-flex px-2 py-0.5 rounded-md bg-slate-700/40 font-mono font-bold text-[11px]">
                                  ×{item.count}
                                </span>
                              </td>
                              <td className={`py-2.5 px-3 text-right font-mono text-[11px] ${t.muted}`}>
                                {new Date(item.timestampIso).toLocaleTimeString('en-IN')}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          );
        })()}

        {/* ================================================================= */}
        {/* MODULE 3C: ACTIVE HOSTINGS & ZERO-BASE64 MEDIA AUDIT              */}
        {/* ================================================================= */}
        <HostingAndMediaAuditPanel
          t={t}
          isOwner={isStoreOwner}
          onNotify={(msg) => showToastRef.current(msg)}
        />

        {/* ================================================================= */}
        {/* MODULE 4: PRE-POPULATED SECURE API KEYS & LICENSE VAULT           */}
        {/* ================================================================= */}
        <section className={`${t.card} overflow-hidden`}>
          <div className={`px-5 py-4 border-b ${t.divider} flex flex-wrap items-center justify-between gap-3`}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h2 className={`text-base font-bold ${t.heading}`}>
                  Pre-Populated Secure API Keys &amp; License Vault
                </h2>
                <p className={`text-xs ${t.muted}`}>
                  {envConfiguredCount}/{envItems.length} server &amp; web env keys configured • {entries.length} custom vault records
                  {envScannedAt ? ` • Scanned ${new Date(envScannedAt).toLocaleTimeString('en-IN')}` : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={envLoading}
                onClick={() => void fetchEnvInventory()}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 ${t.ghostBtn}`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${envLoading ? 'animate-spin' : ''}`} />
                Rescan Env
              </button>
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Key / License
              </button>
            </div>
          </div>

          {/* Sub-tabs + Search & Filter */}
          <div className={`px-5 py-3 border-b ${t.divider} flex flex-wrap items-center justify-between gap-3`}>
            <div className="inline-flex rounded-lg p-1 bg-slate-800/40 border border-slate-700/50">
              <button
                type="button"
                onClick={() => setVaultTab('env')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                  vaultTab === 'env'
                    ? 'bg-emerald-500 text-slate-950'
                    : `${t.muted} hover:text-white`
                }`}
              >
                <Server className="w-3.5 h-3.5" />
                Environment Inventory ({groupedEnvServices.length} Services · {envItems.length} Keys)
              </button>
              <button
                type="button"
                onClick={() => setVaultTab('custom')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                  vaultTab === 'custom'
                    ? 'bg-emerald-500 text-slate-950'
                    : `${t.muted} hover:text-white`
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                Vault Keys &amp; Licenses ({entries.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 flex-1 justify-end min-w-[240px]">
              <div className="relative flex-1 max-w-xs">
                <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${t.muted}`} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Firebase, Razorpay, Cloudinary..."
                  className={`w-full pl-8 pr-3 py-1.5 text-xs ${t.input}`}
                />
              </div>
              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'All' | VaultCategory)}
                className={`px-2.5 py-1.5 text-xs ${t.input}`}
              >
                <option value="All">All Categories</option>
                {VAULT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Tab 1: Pre-Populated Masked Environment Keys */}
          {vaultTab === 'env' ? (
            <div className="overflow-x-auto">
              {envError && (
                <div className="m-4 p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{envError}</span>
                </div>
              )}
              {envLoading && envItems.length === 0 ? (
                <div className="p-6 flex flex-col gap-3">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="h-10 rounded-lg bg-slate-700/30 animate-pulse" />
                  ))}
                </div>
              ) : (
                <table className="w-full text-left border-collapse min-w-[720px]">
                  <thead>
                    <tr className={`border-b ${t.divider} text-[11px] uppercase tracking-wider ${t.muted}`}>
                      <th className="py-3 px-5">Service / Key Name</th>
                      <th className="py-3 px-3">Category</th>
                      <th className="py-3 px-3">Details / Value</th>
                      <th className="py-3 px-3">Scope</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${t.divider} text-xs`}>
                    {filteredEnvGroups.length === 0 ? (
                      <tr>
                        <td colSpan={6} className={`py-8 text-center text-xs ${t.muted}`}>
                          No matching services or environment variables found.
                        </td>
                      </tr>
                    ) : (
                      filteredEnvGroups.map((group) => {
                        const existingEntry = findVaultEntryForGroup(group);
                        const hasSearchMatchInChild =
                          Boolean(searchQuery.trim()) &&
                          group.items.some((item) =>
                            item.envVar.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
                            item.label.toLowerCase().includes(searchQuery.trim().toLowerCase())
                          );
                        const isExpanded =
                          group.isMultiKey &&
                          (Boolean(expandedEnvGroups[group.groupId]) || hasSearchMatchInChild);
                        const allConfigured = group.configuredCount === group.items.length;
                        const someConfigured = group.configuredCount > 0 && !allConfigured;
                        const singleItem = !group.isMultiKey ? group.items[0] : null;
                        const allScopes = Array.from(new Set(group.items.map((i) => i.scope)));
                        const scopeLabel =
                          allScopes.length === 1 ? allScopes[0] : 'Server + Web';

                        return (
                          <React.Fragment key={group.groupId}>
                            <tr
                              className={`${t.rowHover} ${group.isMultiKey ? 'cursor-pointer' : ''}`}
                              onClick={
                                group.isMultiKey
                                  ? () =>
                                      setExpandedEnvGroups((prev) => ({
                                        ...prev,
                                        [group.groupId]: !prev[group.groupId],
                                      }))
                                  : undefined
                              }
                            >
                              <td className="py-3 px-5">
                                <div className="flex items-start gap-2">
                                  {group.isMultiKey ? (
                                    <button
                                      type="button"
                                      aria-label={isExpanded ? `Collapse ${group.label}` : `Expand ${group.label}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setExpandedEnvGroups((prev) => ({
                                          ...prev,
                                          [group.groupId]: !prev[group.groupId],
                                        }));
                                      }}
                                      className={`mt-0.5 p-0.5 rounded hover:bg-slate-700/50 ${t.muted} cursor-pointer shrink-0`}
                                    >
                                      {isExpanded ? (
                                        <ChevronDown className="w-4 h-4 text-emerald-400" />
                                      ) : (
                                        <ChevronRight className="w-4 h-4" />
                                      )}
                                    </button>
                                  ) : (
                                    <span className="w-5 shrink-0" />
                                  )}
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className={`font-semibold ${t.heading}`}>
                                        {group.label}
                                      </span>
                                      {group.isMultiKey && (
                                        <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 text-[10px] font-semibold whitespace-nowrap">
                                          {group.items.length} keys
                                        </span>
                                      )}
                                      {existingEntry && (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-semibold whitespace-nowrap">
                                          <CheckCircle2 className="w-2.5 h-2.5" />
                                          Tracked
                                        </span>
                                      )}
                                    </div>
                                    {group.isMultiKey ? (
                                      <div className={`text-[11px] ${t.muted} mt-0.5`}>
                                        Click to view all {group.items.length} keys ({group.items.map((i) => i.envVar).slice(0, 2).join(', ')}{group.items.length > 2 ? ', …' : ''})
                                      </div>
                                    ) : (
                                      <code className={`text-[11px] font-mono ${t.muted}`}>
                                        {singleItem?.envVar}
                                      </code>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span className={`inline-block whitespace-nowrap px-2 py-0.5 rounded-md text-[11px] font-medium ${t.subCard}`}>
                                  {group.category}
                                </span>
                              </td>
                              <td className="py-3 px-3">
                                {group.isMultiKey ? (
                                  <span className={`text-[11px] font-medium ${t.muted}`}>
                                    {group.configuredCount} of {group.items.length} variables set
                                  </span>
                                ) : (
                                  <code className="font-mono text-[11px] text-emerald-400">
                                    {singleItem?.maskedValue}
                                  </code>
                                )}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span className={`text-[11px] ${t.muted}`}>{scopeLabel}</span>
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                {allConfigured ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[11px] font-semibold whitespace-nowrap">
                                    <CheckCircle2 className="w-3 h-3" />
                                    {group.isMultiKey
                                      ? `${group.configuredCount}/${group.items.length} Configured`
                                      : 'Configured'}
                                  </span>
                                ) : someConfigured ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 text-[11px] font-semibold whitespace-nowrap">
                                    {group.configuredCount}/{group.items.length} Partial
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-500/20 text-slate-400 text-[11px] font-semibold whitespace-nowrap">
                                    {group.isMultiKey
                                      ? `0/${group.items.length} Not Set`
                                      : 'Not Set'}
                                  </span>
                                )}
                              </td>
                              <td
                                className="py-3 px-5 text-right whitespace-nowrap"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const text = group.isMultiKey
                                        ? group.items
                                            .map((i) => `${i.envVar}=<set-value-in-vercel>`)
                                            .join('\n')
                                        : group.items[0]?.envVar || '';
                                      void navigator.clipboard?.writeText(text);
                                      showToastRef.current(
                                        group.isMultiKey
                                          ? `Copied all ${group.items.length} ${group.label} env var names`
                                          : `Copied variable name: ${text}`
                                      );
                                    }}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${t.ghostBtn}`}
                                    title={
                                      group.isMultiKey
                                        ? `Copy all ${group.items.length} ${group.label} env vars`
                                        : `Copy ${singleItem?.envVar}`
                                    }
                                  >
                                    <Copy className="w-3 h-3" />
                                    {group.isMultiKey ? 'Copy All' : 'Name'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openGroupVaultModal(group)}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                                      existingEntry
                                        ? 'bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 hover:bg-emerald-500/25'
                                        : `${t.ghostBtn}`
                                    }`}
                                  >
                                    <Edit3 className="w-3 h-3" />
                                    {existingEntry ? 'Manage' : group.isMultiKey ? 'Setup' : 'Track'}
                                  </button>
                                </div>
                              </td>
                            </tr>

                            {isExpanded &&
                              group.items.map((item) => (
                                <tr
                                  key={item.envVar}
                                  className="bg-slate-900/35 border-t border-slate-800/50"
                                >
                                  <td className="py-2.5 pl-12 pr-5">
                                    <div className={`text-[12px] font-medium ${t.heading}`}>
                                      {item.label}
                                    </div>
                                    <code className={`text-[10px] font-mono ${t.muted}`}>
                                      {item.envVar}
                                    </code>
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <span className={`text-[10px] ${t.muted}`}>
                                      {item.serverOnly ? 'Server Secret' : 'Public / ID'}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <code className="font-mono text-[11px] text-emerald-400/90">
                                      {item.maskedValue}
                                    </code>
                                  </td>
                                  <td className="py-2.5 px-3 whitespace-nowrap">
                                    <span className={`text-[10px] ${t.muted}`}>{item.scope}</span>
                                  </td>
                                  <td className="py-2.5 px-3 whitespace-nowrap">
                                    {item.configured ? (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[10px] font-semibold">
                                        <CheckCircle2 className="w-2.5 h-2.5" />
                                        Configured
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-500/20 text-slate-400 text-[10px] font-semibold">
                                        Not Set
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-5 text-right whitespace-nowrap">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void navigator.clipboard?.writeText(item.envVar);
                                        showToastRef.current(`Copied variable name: ${item.envVar}`);
                                      }}
                                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer ${t.ghostBtn}`}
                                    >
                                      <Copy className="w-2.5 h-2.5" />
                                      Copy Name
                                    </button>
                                  </td>
                                </tr>
                              ))}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              )}
              <div className={`px-5 py-3 border-t ${t.divider} text-[11px] ${t.muted}`}>
                Security safeguard: Server-side secret values remain exclusively inside server environment variables and are never transmitted unmasked to the browser.
              </div>
            </div>
          ) : (
            /* Tab 2: Firestore Custom Vault Entries (Full Existing CRUD) */
            <div className="overflow-x-auto">
              {vaultLoadError && (
                <div className="m-4 p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{vaultLoadError}</span>
                </div>
              )}
              {filteredEntries.length === 0 ? (
                <div className="p-10 text-center flex flex-col items-center gap-2">
                  <KeyRound className={`w-10 h-10 ${t.muted} opacity-50`} />
                  <p className={`text-sm font-semibold ${t.heading}`}>
                    No custom vault entries yet
                  </p>
                  <p className={`text-xs ${t.muted}`}>
                    Click &ldquo;Add Key / License&rdquo; to set up Cloudinary, ImageKit, Razorpay, WhatsApp, SSL, or FSSAI/GST records.
                  </p>
                </div>
              ) : (
                <table className="w-full text-left border-collapse min-w-[760px]">
                  <thead>
                    <tr className={`border-b ${t.divider} text-[11px] uppercase tracking-wider ${t.muted}`}>
                      <th className="py-3 px-5">Key / License Name</th>
                      <th className="py-3 px-3">Category</th>
                      <th className="py-3 px-3">Value</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${t.divider} text-xs`}>
                    {filteredEntries.map((entry) => {
                      const isShown = Boolean(revealedIds[entry.id]);
                      const expiring = isExpiringSoon(entry.expiryDate);
                      return (
                        <tr key={entry.id} className={t.rowHover}>
                          <td className="py-3 px-5">
                            <div className={`font-semibold ${t.heading}`}>{entry.shortName}</div>
                            <div className={`text-[11px] ${t.muted} max-w-xs truncate`}>
                              {entry.description}
                            </div>
                            {entry.endpointOrDomain && (
                              <div className="text-[10px] font-mono text-sky-400/90 mt-0.5 truncate max-w-xs">
                                {entry.endpointOrDomain}
                              </div>
                            )}
                            {entry.expiryDate && (
                              <span
                                className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-mono ${
                                  expiring
                                    ? 'bg-amber-500/20 text-amber-400'
                                    : 'bg-slate-500/15 text-slate-400'
                                }`}
                              >
                                Exp: {entry.expiryDate}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span className={`inline-block whitespace-nowrap px-2.5 py-0.5 rounded-md text-[11px] font-medium ${t.subCard}`}>
                              {getEntryDisplayCategory(entry)}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            {entry.keyReference.includes('=') && entry.keyReference.includes('|') ? (
                              <div className="flex flex-col gap-1 min-w-[260px] max-w-[440px]">
                                {entry.keyReference
                                  .split('|')
                                  .map((seg) => seg.trim())
                                  .filter(Boolean)
                                  .map((seg, idx) => {
                                    const eqIdx = seg.indexOf('=');
                                    if (eqIdx < 0) return null;
                                    const rawKey = seg.slice(0, eqIdx).trim();
                                    const rawVal = seg.slice(eqIdx + 1).trim();
                                    const label = rawKey
                                      .replace(/_/g, ' ')
                                      .replace(/\b\w/g, (c) => c.toUpperCase());
                                    const boundMatch = rawVal.match(
                                      /^ENV_BOUND:([A-Z0-9_]+)(?:\((.*)\))?$/i
                                    );
                                    if (boundMatch) {
                                      const envName = boundMatch[1].toUpperCase();
                                      const innerHint = (boundMatch[2] || '').trim();
                                      const cleanHint = innerHint
                                        ? `••••${innerHint.replace(/^[•*\s]+/, '').slice(-4)}`
                                        : '';
                                      const envLive = envItems.find(
                                        (it) => it.envVar.toUpperCase() === envName
                                      );
                                      const isLive = Boolean(envLive?.configured);
                                      return (
                                        <div
                                          key={`${entry.id}_${idx}`}
                                          className={`flex flex-wrap items-center justify-between gap-2 px-2 py-1 rounded ${t.subCard} text-[11px]`}
                                        >
                                          <div className="flex items-center gap-1.5 min-w-0">
                                            <Lock className="w-3 h-3 text-amber-400 shrink-0" />
                                            <span className={`font-semibold ${t.heading}`}>{label}:</span>
                                            <code className="font-mono text-[10px] text-slate-300 truncate">
                                              {envName}
                                            </code>
                                            {cleanHint && (
                                              <code className="font-mono text-[10px] text-emerald-400">
                                                ({cleanHint})
                                              </code>
                                            )}
                                          </div>
                                          <span
                                            className={`shrink-0 px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                                              isLive
                                                ? 'bg-emerald-500/15 text-emerald-400'
                                                : 'bg-amber-500/15 text-amber-300'
                                            }`}
                                          >
                                            {isLive ? 'Server Live' : 'Set in Env'}
                                          </span>
                                        </div>
                                      );
                                    }
                                    return (
                                      <div
                                        key={`${entry.id}_${idx}`}
                                        className={`flex items-center justify-between gap-2 px-2 py-1 rounded ${t.subCard} text-[11px]`}
                                      >
                                        <span className={`font-semibold ${t.heading}`}>{label}:</span>
                                        <code className="font-mono text-[11px] text-emerald-400 truncate">
                                          {isShown ? rawVal : maskSecret(rawVal)}
                                        </code>
                                      </div>
                                    );
                                  })}
                                <div className="flex items-center gap-1.5 pt-0.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealedIds((p) => ({ ...p, [entry.id]: !p[entry.id] }))
                                    }
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${t.ghostBtn}`}
                                    aria-label={isShown ? 'Hide values' : 'Reveal public values'}
                                  >
                                    {isShown ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                    {isShown ? 'Hide' : 'Show IDs'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const envLines = entry.keyReference
                                        .split('|')
                                        .map((s) => s.trim())
                                        .map((s) => {
                                          const m = s.match(/ENV_BOUND:([A-Z0-9_]+)/i);
                                          return m ? `${m[1].toUpperCase()}=<set-in-vercel>` : s;
                                        })
                                        .join('\n');
                                      void navigator.clipboard?.writeText(envLines);
                                      showToastRef.current(`Copied ${entry.shortName} env checklist`);
                                    }}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${t.ghostBtn}`}
                                    aria-label="Copy env checklist"
                                  >
                                    <Copy className="w-3 h-3" />
                                    Copy Env
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <code className="px-2 py-1 rounded bg-slate-800/40 font-mono text-[11px] text-emerald-400">
                                  {isShown ? entry.keyReference : maskSecret(entry.keyReference)}
                                </code>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedIds((p) => ({ ...p, [entry.id]: !p[entry.id] }))
                                  }
                                  className={`p-1 rounded cursor-pointer ${t.ghostBtn}`}
                                  aria-label={isShown ? 'Hide value' : 'Reveal value'}
                                >
                                  {isShown ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    void navigator.clipboard?.writeText(entry.keyReference);
                                    showToastRef.current(`Copied ${entry.shortName}`);
                                  }}
                                  className={`p-1 rounded cursor-pointer ${t.ghostBtn}`}
                                  aria-label="Copy value"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <button
                              type="button"
                              onClick={() => void handleToggleEntry(entry)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                                entry.enabled
                                  ? 'bg-emerald-500/15 text-emerald-400'
                                  : 'bg-slate-500/20 text-slate-400'
                              }`}
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              {entry.enabled ? 'Active' : 'Disabled'}
                            </button>
                          </td>
                          <td className="py-3 px-5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditModal(entry)}
                                className={`p-1.5 rounded-md cursor-pointer ${t.ghostBtn}`}
                                aria-label={`Edit ${entry.shortName}`}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteEntry(entry)}
                                className="p-1.5 rounded-md border border-rose-500/40 text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                                aria-label={`Delete ${entry.shortName}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Add / Edit Key or Cloud Service Preset Modal */}
      <VaultEntryModal
        open={entryModalOpen}
        draft={entryDraft}
        envItems={envItems}
        envLoading={envLoading}
        saving={savingEntry}
        saveError={entrySaveError}
        theme={t}
        onClose={() => {
          setEntrySaveError(null);
          setEntryModalOpen(false);
        }}
        onSave={handleSaveEntry}
        onRescanEnv={() => void fetchEnvInventory()}
        onCopyToast={(msg) => showToastRef.current(msg)}
      />

      {/* Rotate 2FA Secret Modal */}
      {rotateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className={`w-full max-w-md ${t.card} p-6 shadow-2xl`}>
            <div className={`flex items-center justify-between pb-3 border-b ${t.divider}`}>
              <h3 className={`text-lg font-bold ${t.heading}`}>Rotate Google Authenticator Key</h3>
              <button
                type="button"
                onClick={() => setRotateModalOpen(false)}
                className={`p-1 rounded-md cursor-pointer ${t.ghostBtn}`}
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-3">
              {rotateError && (
                <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
                  {rotateError}
                </div>
              )}

              {rotateStep === 'verify-current' ? (
                <>
                  <p className={`text-xs ${t.muted}`}>
                    Enter your <strong>current</strong> 6-digit Google Authenticator code to authorize generating a new secret key.
                  </p>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={rotateCurrentOtp}
                    onChange={(e) => setRotateCurrentOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className={`w-full py-3 px-4 font-mono text-2xl tracking-[0.5em] text-center ${t.input}`}
                  />
                  <button
                    type="button"
                    disabled={rotating || rotateCurrentOtp.length !== 6}
                    onClick={() => void handleRotateVerifyCurrent()}
                    className="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs disabled:opacity-50 cursor-pointer"
                  >
                    {rotating ? 'Verifying...' : 'Verify Current Code'}
                  </button>
                </>
              ) : (
                <>
                  <div className="flex flex-col items-center gap-2">
                    <p className={`text-xs ${t.muted} text-center`}>
                      Scan this new QR code in Google Authenticator, then enter the new 6-digit code:
                    </p>
                    {rotateNewQr && (
                      <img
                        src={rotateNewQr}
                        alt="New Google Authenticator QR Code"
                        className="w-44 h-44 rounded-xl border-4 border-white bg-white"
                      />
                    )}
                    <code className="text-[11px] font-mono text-emerald-400">
                      {formatSecretForDisplay(rotateNewSecret)}
                    </code>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={rotateNewOtp}
                    onChange={(e) => setRotateNewOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className={`w-full py-3 px-4 font-mono text-2xl tracking-[0.5em] text-center ${t.input}`}
                  />
                  <button
                    type="button"
                    disabled={rotating || rotateNewOtp.length !== 6}
                    onClick={() => void handleRotateCommitNew()}
                    className="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs disabled:opacity-50 cursor-pointer"
                  >
                    {rotating ? 'Rotating...' : 'Confirm & Save New 2FA Key'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
