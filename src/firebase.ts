import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseAppletConfig from '../firebase-applet-config.json';

const DEFAULT_BOOTSTRAPPED_OWNERS = ['alibrary.in@gmail.com', 'hashcracker444@gmail.com'];

const envVars = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

function parseOwnerEmails(raw?: string): string[] {
  const fromEnv = (raw ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set([...DEFAULT_BOOTSTRAPPED_OWNERS, ...fromEnv]));
}

export const BOOTSTRAPPED_OWNER_EMAILS = parseOwnerEmails(envVars.VITE_OWNER_EMAILS);
export const BOOTSTRAPPED_OWNER_EMAIL = BOOTSTRAPPED_OWNER_EMAILS[0];

export function isBootstrappedOwnerEmail(email?: string | null): boolean {
  const normalized = (email ?? '').trim().toLowerCase();
  return Boolean(normalized) && BOOTSTRAPPED_OWNER_EMAILS.includes(normalized);
}

const overriddenProjectId = (envVars.VITE_FIREBASE_PROJECT_ID || '').trim();
const effectiveProjectId = overriddenProjectId || firebaseAppletConfig.projectId;
const effectiveDatabaseId =
  (envVars.VITE_FIREBASE_DATABASE_ID || '').trim() ||
  (overriddenProjectId && overriddenProjectId !== firebaseAppletConfig.projectId
    ? '(default)'
    : firebaseAppletConfig.firestoreDatabaseId || '(default)');

const effectiveFirebaseConfig = {
  apiKey: (envVars.VITE_FIREBASE_API_KEY || '').trim() || firebaseAppletConfig.apiKey,
  authDomain:
    (envVars.VITE_FIREBASE_AUTH_DOMAIN || '').trim() ||
    (overriddenProjectId && overriddenProjectId !== firebaseAppletConfig.projectId
      ? `${overriddenProjectId}.firebaseapp.com`
      : firebaseAppletConfig.authDomain),
  projectId: effectiveProjectId,
  storageBucket:
    (envVars.VITE_FIREBASE_STORAGE_BUCKET || '').trim() ||
    (overriddenProjectId && overriddenProjectId !== firebaseAppletConfig.projectId
      ? `${overriddenProjectId}.firebasestorage.app`
      : firebaseAppletConfig.storageBucket),
  messagingSenderId:
    (envVars.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim() ||
    firebaseAppletConfig.messagingSenderId,
  appId: (envVars.VITE_FIREBASE_APP_ID || '').trim() || firebaseAppletConfig.appId,
  firestoreDatabaseId: effectiveDatabaseId,
};

export const FIREBASE_PROJECT_ID = effectiveFirebaseConfig.projectId;
export const FIRESTORE_DATABASE_ID = effectiveFirebaseConfig.firestoreDatabaseId;
export const FIREBASE_STORAGE_BUCKET = effectiveFirebaseConfig.storageBucket || '';
export const FIRESTORE_UPGRADE_URL = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIRESTORE_DATABASE_ID}/data?openUpgradeDialog=true`;
export const FIREBASE_STORAGE_CONSOLE_URL = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/storage`;

export function isQuotaExceededError(error: unknown): boolean {
  if (!error) return false;
  const code = (error as { code?: string })?.code ?? '';
  const msg = error instanceof Error ? error.message : String(error);
  const combined = `${code} ${msg}`.toLowerCase();
  return (
    combined.includes('resource-exhausted') ||
    combined.includes('quota limit exceeded') ||
    combined.includes('quota exceeded')
  );
}

export function isPermissionOrSetupError(error: unknown): boolean {
  if (!error) return false;
  const code = (error as { code?: string })?.code ?? '';
  const msg = error instanceof Error ? error.message : String(error);
  const combined = `${code} ${msg}`.toLowerCase();
  return (
    combined.includes('permission-denied') ||
    combined.includes('insufficient permissions') ||
    combined.includes('unavailable') ||
    combined.includes('the client is offline') ||
    combined.includes('failed-precondition') ||
    combined.includes('not-found')
  );
}

export const app = initializeApp(effectiveFirebaseConfig);

// Always bind explicitly to the active Firestore database (named AI Studio DB or '(default)' for cloned Firebase projects).
// Use IndexedDB multi-tab persistent cache (supported on Firestore Enterprise Core operations & JS SDK v13.5+)
// with safe fallback to memory cache in restricted/private browsers.
function createFirestoreDb() {
  const databaseId = effectiveFirebaseConfig.firestoreDatabaseId;
  if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') {
    try {
      return initializeFirestore(
        app,
        {
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        },
        databaseId
      );
    } catch (err) {
      console.warn('Firestore persistent multi-tab cache unavailable, falling back to memory cache:', err);
    }
  }
  return getFirestore(app, databaseId);
}

export const db = createFirestoreDb();
export const auth = getAuth(app);
export const storage = getStorage(
  app,
  FIREBASE_STORAGE_BUCKET
    ? FIREBASE_STORAGE_BUCKET.startsWith('gs://')
      ? FIREBASE_STORAGE_BUCKET
      : `gs://${FIREBASE_STORAGE_BUCKET}`
    : undefined
);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function logFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return errInfo;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = logFirestoreError(error, operationType, path);
  throw new Error(JSON.stringify(errInfo));
}

export function emailToInviteId(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')
    .slice(0, 120);
}

// Validate live connection to Firestore on boot (recorded as 1 estimated Read Unit in local tracker)
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    const { trackEnterpriseOp } = await import('./utils/firebaseQuotaTracker');
    trackEnterpriseOp({
      kind: 'readUnits',
      collection: 'test',
      operation: 'bootCheck:getDocFromServer',
      units: 1,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
