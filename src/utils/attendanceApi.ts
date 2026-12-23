import { auth } from '../firebase';

const DEVICE_ID_STORAGE_KEY = 'oms_attendance_device_id';
const DEVICE_TOKEN_STORAGE_KEY = 'oms_attendance_device_token';

export interface LocalDevicePairing {
  deviceId: string;
  deviceToken: string;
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

  const res = await fetch(`/api/attendance${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = (await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }))) as T;
  return { ok: res.ok, status: res.status, data };
}

export async function fetchAuthenticatedCaptureBlobUrl(captureId: string): Promise<string | null> {
  const user = auth.currentUser;
  if (!user || !captureId) return null;
  const token = await user.getIdToken();
  const res = await fetch(`/api/attendance/captures/${encodeURIComponent(captureId)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
