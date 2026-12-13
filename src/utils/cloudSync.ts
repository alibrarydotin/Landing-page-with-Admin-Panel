export type WorkspaceModuleKey =
  | 'outlets'
  | 'menu'
  | 'orders'
  | 'inventory'
  | 'customers'
  | 'marketing'
  | 'catering'
  | 'reviews'
  | 'staffRoles'
  | 'seoSocial'
  | 'settings';

export const ALL_WORKSPACE_MODULE_KEYS: WorkspaceModuleKey[] = [
  'outlets',
  'menu',
  'orders',
  'inventory',
  'customers',
  'marketing',
  'catering',
  'reviews',
  'staffRoles',
  'seoSocial',
  'settings',
];

export const STAFF_WRITABLE_MODULE_KEYS: WorkspaceModuleKey[] = [
  'orders',
  'menu',
  'inventory',
  'catering',
  'reviews',
];

/**
 * Recursively strips undefined values (Firestore rejects undefined), removes
 * transient blob: URLs, and omits oversized base64 data URIs (>180 KB) so
 * synchronized module documents always stay well below Firestore's 1 MB limit.
 */
export function sanitizeForFirestore<T>(value: T): T {
  if (value === null || value === undefined) {
    return null as unknown as T;
  }
  if (typeof value === 'string') {
    if (value.startsWith('blob:')) return '' as unknown as T;
    if (value.startsWith('data:') && value.length > 60_000) {
      return '' as unknown as T;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      out[k] = sanitizeForFirestore(v);
    }
    return out as T;
  }
  return value;
}

export function fingerprintPayload(payload: unknown): string {
  try {
    return JSON.stringify(payload);
  } catch {
    return String(Date.now());
  }
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
