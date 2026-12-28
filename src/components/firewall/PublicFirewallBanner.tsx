import React, { useEffect, useState } from 'react';
import { doc } from 'firebase/firestore';
import { onSnapshot } from '../../utils/trackedFirestore';
import { Lock, ShieldAlert, ShieldCheck, Wrench } from 'lucide-react';
import { db } from '../../firebase';
import { subscribeSharedChannel } from '../../utils/firestoreSubscriptionHub';
import {
  DEFAULT_ALERT_BLOCKED_THRESHOLD,
  DEFAULT_ALERT_READS_THRESHOLD,
  DEFAULT_AUTO_CUTOFF_READS,
  DEFAULT_RATE_LIMIT_MAX_PER_MIN,
  DEFAULT_SHIELD_QUERY_LIMIT,
  DEFAULT_USD_TO_INR,
  syncRuntimeFirewallState,
} from '../../utils/firebaseQuotaTracker';

export interface FirewallConfig {
  killSwitchEnabled: boolean;
  rateLimitShieldEnabled: boolean;
  readOnlySafeModeEnabled: boolean;
  usdToInrRate: number;
  autoCutoffReadsPerDay: number;
  rateLimitMaxPerMinute?: number;
  shieldQueryLimit?: number;
  alertReadsThreshold?: number;
  alertBlockedThreshold?: number;
  maintenanceMessage?: string;
}

export const DEFAULT_FIREWALL_CONFIG: FirewallConfig = {
  killSwitchEnabled: false,
  rateLimitShieldEnabled: false,
  readOnlySafeModeEnabled: false,
  usdToInrRate: DEFAULT_USD_TO_INR,
  autoCutoffReadsPerDay: DEFAULT_AUTO_CUTOFF_READS,
  rateLimitMaxPerMinute: DEFAULT_RATE_LIMIT_MAX_PER_MIN,
  shieldQueryLimit: DEFAULT_SHIELD_QUERY_LIMIT,
  alertReadsThreshold: DEFAULT_ALERT_READS_THRESHOLD,
  alertBlockedThreshold: DEFAULT_ALERT_BLOCKED_THRESHOLD,
  maintenanceMessage:
    'We are performing a quick scheduled security upgrade. Please check back shortly.',
};

export const MANUAL_LIMITS_FALLBACK_KEY = 'oms_firewall_manual_limits_v1';

export interface ManualFirewallLimits {
  rateLimitMaxPerMinute?: number;
  shieldQueryLimit?: number;
  alertReadsThreshold?: number;
  alertBlockedThreshold?: number;
}

export function readLocalManualLimits(): ManualFirewallLimits {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(MANUAL_LIMITS_FALLBACK_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      rateLimitMaxPerMinute:
        parsed.rateLimitMaxPerMinute !== undefined
          ? clampInt(parsed.rateLimitMaxPerMinute, 5, 200, DEFAULT_RATE_LIMIT_MAX_PER_MIN)
          : undefined,
      shieldQueryLimit:
        parsed.shieldQueryLimit !== undefined
          ? clampInt(parsed.shieldQueryLimit, 5, 200, DEFAULT_SHIELD_QUERY_LIMIT)
          : undefined,
      alertReadsThreshold:
        parsed.alertReadsThreshold !== undefined
          ? clampInt(parsed.alertReadsThreshold, 1_000, 200_000, DEFAULT_ALERT_READS_THRESHOLD)
          : undefined,
      alertBlockedThreshold:
        parsed.alertBlockedThreshold !== undefined
          ? clampInt(parsed.alertBlockedThreshold, 1, 500, DEFAULT_ALERT_BLOCKED_THRESHOLD)
          : undefined,
    };
  } catch {
    return {};
  }
}

export function saveLocalManualLimits(limits: ManualFirewallLimits): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MANUAL_LIMITS_FALLBACK_KEY, JSON.stringify(limits));
  } catch {
    // ignore storage quota errors
  }
}

export function clearLocalManualLimits(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(MANUAL_LIMITS_FALLBACK_KEY);
  } catch {
    // ignore
  }
}

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  const num = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(num)));
}

export function useFirewallConfig(): { config: FirewallConfig; loaded: boolean } {
  const [config, setConfig] = useState<FirewallConfig>(DEFAULT_FIREWALL_CONFIG);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let hasLoadedFromServer = false;
    const unsub = subscribeSharedChannel<FirewallConfig>(
      'system_security:firewall_config',
      (emit) =>
        onSnapshot(
          doc(db, 'system_security', 'firewall_config'),
          (snap) => {
            if (!snap.exists()) {
              syncRuntimeFirewallState(DEFAULT_FIREWALL_CONFIG);
              emit(DEFAULT_FIREWALL_CONFIG);
              return;
            }
            const d = snap.data() as Record<string, unknown>;
            const localFallback = readLocalManualLimits();
            const hasCloudRateLimit = d.rateLimitMaxPerMinute !== undefined;
            const hasCloudShieldLimit = d.shieldQueryLimit !== undefined;
            const hasCloudAlertReads = d.alertReadsThreshold !== undefined;
            const hasCloudAlertBlocked = d.alertBlockedThreshold !== undefined;
            if (
              hasCloudRateLimit &&
              hasCloudShieldLimit &&
              hasCloudAlertReads &&
              hasCloudAlertBlocked
            ) {
              clearLocalManualLimits();
            }
            const next: FirewallConfig = {
              killSwitchEnabled: Boolean(d.killSwitchEnabled),
              rateLimitShieldEnabled: Boolean(d.rateLimitShieldEnabled),
              readOnlySafeModeEnabled: Boolean(d.readOnlySafeModeEnabled),
              usdToInrRate:
                Number.isFinite(Number(d.usdToInrRate)) && Number(d.usdToInrRate) >= 50 && Number(d.usdToInrRate) <= 200
                  ? Number(d.usdToInrRate)
                  : DEFAULT_USD_TO_INR,
              autoCutoffReadsPerDay: clampInt(
                d.autoCutoffReadsPerDay,
                1_000,
                500_000,
                DEFAULT_AUTO_CUTOFF_READS
              ),
              rateLimitMaxPerMinute: hasCloudRateLimit
                ? clampInt(d.rateLimitMaxPerMinute, 5, 200, DEFAULT_RATE_LIMIT_MAX_PER_MIN)
                : localFallback.rateLimitMaxPerMinute ?? DEFAULT_RATE_LIMIT_MAX_PER_MIN,
              shieldQueryLimit: hasCloudShieldLimit
                ? clampInt(d.shieldQueryLimit, 5, 200, DEFAULT_SHIELD_QUERY_LIMIT)
                : localFallback.shieldQueryLimit ?? DEFAULT_SHIELD_QUERY_LIMIT,
              alertReadsThreshold: hasCloudAlertReads
                ? clampInt(d.alertReadsThreshold, 1_000, 200_000, DEFAULT_ALERT_READS_THRESHOLD)
                : localFallback.alertReadsThreshold ?? DEFAULT_ALERT_READS_THRESHOLD,
              alertBlockedThreshold: hasCloudAlertBlocked
                ? clampInt(d.alertBlockedThreshold, 1, 500, DEFAULT_ALERT_BLOCKED_THRESHOLD)
                : localFallback.alertBlockedThreshold ?? DEFAULT_ALERT_BLOCKED_THRESHOLD,
              maintenanceMessage:
                typeof d.maintenanceMessage === 'string' && d.maintenanceMessage.trim()
                  ? d.maintenanceMessage.trim()
                  : DEFAULT_FIREWALL_CONFIG.maintenanceMessage,
            };
            hasLoadedFromServer = true;
            syncRuntimeFirewallState(next);
            emit(next);
          },
          () => {
            // Only fall back to defaults if we haven't successfully loaded a real config yet
            if (!hasLoadedFromServer) {
              syncRuntimeFirewallState(DEFAULT_FIREWALL_CONFIG);
              emit(DEFAULT_FIREWALL_CONFIG);
            }
          }
        ),
      (val) => {
        setConfig(val);
        setLoaded(true);
      },
      { initialValue: DEFAULT_FIREWALL_CONFIG }
    );

    return unsub;
  }, []);

  return { config, loaded };
}

export const PublicMaintenanceScreen: React.FC<{ message?: string }> = ({ message }) => {
  return (
    <div className="min-h-screen w-full bg-[#070B14] text-slate-100 flex items-center justify-center p-6">
      <div className="w-full max-w-lg rounded-2xl border border-rose-500/30 bg-[#0F172A]/95 p-8 sm:p-10 text-center shadow-2xl">
        <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center text-rose-400">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-semibold tracking-wider uppercase mb-4">
          <Wrench className="w-3.5 h-3.5" />
          Scheduled Maintenance
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mb-3">
          Temporarily Under Maintenance
        </h1>
        <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
          {message || DEFAULT_FIREWALL_CONFIG.maintenanceMessage}
        </p>
        <div className="mt-8 pt-6 border-t border-slate-800 flex items-center justify-center gap-2 text-xs text-slate-400">
          <Lock className="w-3.5 h-3.5 text-emerald-400" />
          <span>Protected by Website Firewall &amp; Traffic Control</span>
        </div>
      </div>
    </div>
  );
};

export const PublicReadOnlyBanner: React.FC = () => {
  return (
    <div
      role="status"
      style={{ paddingTop: 'calc(0.5rem + env(safe-area-inset-top, 0px) + 12px)' }}
      className="w-full bg-amber-950/95 border-b border-amber-500/40 text-amber-100 px-4 py-2 text-xs sm:text-sm flex items-center justify-center gap-2 sticky top-0 z-50 backdrop-blur-xs"
    >
      <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
      <span className="font-medium text-center">
        Read-Only Safe Mode is active — you can browse freely, while new form submissions and uploads are briefly paused.
      </span>
    </div>
  );
};
