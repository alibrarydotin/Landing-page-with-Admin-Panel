import { auth } from '../firebase';

const DEVICE_ID_STORAGE_KEY = 'oms_attendance_device_id';
const DEVICE_TOKEN_STORAGE_KEY = 'oms_attendance_device_token';
const ADMIN_UNLOCK_TOKEN_KEY = 'oms_attendance_admin_unlock_token';
const ADMIN_UNLOCK_EXPIRES_KEY = 'oms_attendance_admin_unlock_expires_ms';

export interface LocalDevicePairing {
  deviceId: string;
  deviceToken: string;
}

export function getAdminUnlockToken(): { token: string; expiresAtMs: number } | null {
  try {
    const token = sessionStorage.getItem(ADMIN_UNLOCK_TOKEN_KEY)?.trim() || '';
    const expiresAtMs = Number(sessionStorage.getItem(ADMIN_UNLOCK_EXPIRES_KEY) || '0');
    if (!token || !expiresAtMs || Date.now() >= expiresAtMs) {
      clearAdminUnlockToken();
      return null;
    }
    return { token, expiresAtMs };
  } catch {
    return null;
  }
}

export function saveAdminUnlockToken(token: string, expiresAtMs: number): void {
  try {
    sessionStorage.setItem(ADMIN_UNLOCK_TOKEN_KEY, token.trim());
    sessionStorage.setItem(ADMIN_UNLOCK_EXPIRES_KEY, String(expiresAtMs));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearAdminUnlockToken(): void {
  try {
    sessionStorage.removeItem(ADMIN_UNLOCK_TOKEN_KEY);
    sessionStorage.removeItem(ADMIN_UNLOCK_EXPIRES_KEY);
  } catch {
    // Ignore
  }
}

export function getLocalDevicePairing(): LocalDevicePairing | null {
  try {
    const deviceId = localStorage.getItem(DEVICE_ID_STORAGE_KEY)?.trim() || '';
    const deviceToken = localStorage.getItem(DEVICE_TOKEN_STORAGE_KEY)?.trim() || '';
    if (!deviceId || !deviceToken) return null;
    return { deviceId, deviceToken };
  } catch {
    return null;
  }
}

export function saveLocalDevicePairing(pairing: LocalDevicePairing): void {
  localStorage.setItem(DEVICE_ID_STORAGE_KEY, pairing.deviceId.trim());
  localStorage.setItem(DEVICE_TOKEN_STORAGE_KEY, pairing.deviceToken.trim());
}

export function clearLocalDevicePairing(): void {
  localStorage.removeItem(DEVICE_ID_STORAGE_KEY);
  localStorage.removeItem(DEVICE_TOKEN_STORAGE_KEY);
}

export async function attendanceFetch<T = Record<string, unknown>>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    includeDeviceHeaders?: boolean;
    requireAuth?: boolean;
  } = {}
): Promise<{ ok: boolean; status: number; data: T }> {
  const { method = 'GET', body, includeDeviceHeaders = true, requireAuth = true } = options;
  const headers: Record<string, string> = {};

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (requireAuth) {
    const user = auth.currentUser;
    if (!user) {
      return {
        ok: false,
        status: 401,
        data: { ok: false, error: 'Please sign in as an authorized Admin first.' } as T,
      };
    }
    const token = await user.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }

  if (includeDeviceHeaders) {
    const pairing = getLocalDevicePairing();
    if (pairing) {
      headers['X-Attendance-Device-Id'] = pairing.deviceId;
      headers['X-Attendance-Device-Token'] = pairing.deviceToken;
    }
  }

  const unlock = getAdminUnlockToken();
  if (unlock) {
    headers['X-Admin-Unlock-Token'] = unlock.token;
  }

  const res = await fetch(`/api/attendance${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = (await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }))) as T;
  return { ok: res.ok, status: res.status, data };
}

export async function downloadAttendanceExcel(params: {
  from?: string;
  to?: string;
  month?: string;
  format?: 'xlsx' | 'csv';
}): Promise<{ ok: boolean; locked?: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: 'Please sign in as an authorized Admin first.' };
  const token = await user.getIdToken();
  const qs = new URLSearchParams();
  qs.set('format', params.format || 'xlsx');
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
  if (params.month) qs.set('month', params.month);

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  const pairing = getLocalDevicePairing();
  if (pairing) {
    headers['X-Attendance-Device-Id'] = pairing.deviceId;
    headers['X-Attendance-Device-Token'] = pairing.deviceToken;
  }
  const unlock = getAdminUnlockToken();
  if (unlock) {
    headers['X-Admin-Unlock-Token'] = unlock.token;
  }

  const res = await fetch(`/api/attendance/export?${qs.toString()}`, {
    headers,
  });
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    return {
      ok: false,
      locked: res.status === 423 || Boolean(errJson.locked),
      error: errJson.error || `Export failed (HTTP ${res.status})`,
    };
  }
  const blob = await res.blob();
  const ext = params.format === 'csv' ? 'csv' : 'xlsx';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `one-more-scoop-attendance-${params.from || 'all'}-${params.to || 'latest'}.${ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true };
}
