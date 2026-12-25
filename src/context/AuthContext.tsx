import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteField,
  doc,
  limit,
  orderBy,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  deleteDoc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
} from '../utils/trackedFirestore';
import {
  auth,
  db,
  emailToInviteId,
  googleProvider,
  handleFirestoreError,
  isBootstrappedOwnerEmail,
  isPermissionOrSetupError,
  isQuotaExceededError,
  logFirestoreError,
  OperationType,
} from '../firebase';
import type { HeroOverlayPreset } from '../types/oms';

export type AdminUserRole =
  | 'Store Owner'
  | 'Outlet Manager'
  | 'Kitchen Lead'
  | 'POS Cashier'
  | 'Customer';

export type CloudStaffRole = 'Store Owner' | 'Outlet Manager' | 'Kitchen Lead' | 'POS Cashier';

export interface CloudUserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  phone?: string;
  birthday?: string;
  locality?: string;
  role: AdminUserRole;
  customRole?: string;
  outletId?: string;
  emailVerified?: boolean;
}

export interface StaffInviteRecord {
  id: string;
  email: string;
  name: string;
  role: CloudStaffRole;
  customRole?: string;
  outletId: string;
  active: boolean;
}

export interface AdminSessionRecord {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: string;
  signedInAt: string;
}

interface PendingSignupExtras {
  name?: string;
  phone?: string;
  birthday?: string;
  locality?: string;
}

const AUTHORIZED_ADMIN_ROLES: AdminUserRole[] = [
  'Store Owner',
  'Outlet Manager',
  'Kitchen Lead',
  'POS Cashier',
];

const PENDING_SIGNUP_PREFIX = 'oms_pending_signup_';

function mapFirebaseAuthError(error: unknown, fallback: string): string {
  const code = (error as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Switch to Sign In and use your password or Google.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check your details or use Forgot Password.';
    case 'auth/weak-password':
      return 'Password is too weak. Please enter at least 6 characters.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/operation-not-allowed':
      return 'Email/Password login is not enabled yet in Firebase Console (Authentication → Sign-in method → Email/Password).';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a minute and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact the Store Owner.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in popup was closed before completion. Please try again.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and retry.';
    case 'auth/unauthorized-domain': {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      return host
        ? `Google Sign-In is not authorized for "${host}". Add this domain in Firebase Console → Authentication → Settings → Authorized domains.`
        : 'Google Sign-In is not authorized for this domain. Add this domain in Firebase Console → Authentication → Settings → Authorized domains.';
    }
    case 'auth/account-exists-with-different-credential':
      return 'This email is already registered with a different sign-in method. Please sign in using that method.';
    case 'auth/requires-recent-login':
      return 'Please sign out and sign in again to complete this security action.';
    case 'auth/configuration-not-found':
      return 'Firebase Authentication is not initialized yet for this Firebase project. Open Firebase Console → Authentication → Get Started and enable Google & Email/Password sign-in.';
    case 'auth/invalid-api-key':
    case 'auth/app-not-authorized':
      return 'Firebase API key or Web App config does not match this project. Check your .env (VITE_FIREBASE_*) or firebase-applet-config.json.';
    case 'auth/network-request-failed':
      return 'Network request to Firebase failed. Check your internet connection or ad-blocker and retry.';
    default:
      if (error instanceof Error && error.message) {
        return error.message;
      }
      return fallback;
  }
}

function readPendingSignupExtras(uid: string): PendingSignupExtras | null {
  try {
    const raw = sessionStorage.getItem(`${PENDING_SIGNUP_PREFIX}${uid}`);
    if (!raw) return null;
    return JSON.parse(raw) as PendingSignupExtras;
  } catch {
    return null;
  }
}

function writePendingSignupExtras(uid: string, extras: PendingSignupExtras) {
  try {
    sessionStorage.setItem(`${PENDING_SIGNUP_PREFIX}${uid}`, JSON.stringify(extras));
  } catch {
    // Ignore storage quota issues
  }
}

function clearPendingSignupExtras(uid: string) {
  try {
    sessionStorage.removeItem(`${PENDING_SIGNUP_PREFIX}${uid}`);
  } catch {
    // Ignore storage errors
  }
}

const CACHED_PROFILE_PREFIX = 'oms_cached_user_profile_v1_';

function resolveFirebaseEmail(user: User | null | undefined): string {
  if (!user) return '';
  const direct = (user.email ?? '').trim().toLowerCase();
  if (direct) return direct;
  const fromProvider = (
    user.providerData?.find((provider) => Boolean(provider?.email))?.email ?? ''
  )
    .trim()
    .toLowerCase();
  return fromProvider;
}

function readCachedUserProfile(uid: string): CloudUserProfile | null {
  try {
    const raw = localStorage.getItem(`${CACHED_PROFILE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CloudUserProfile;
    if (!parsed || parsed.uid !== uid) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedUserProfile(profile: CloudUserProfile) {
  try {
    localStorage.setItem(`${CACHED_PROFILE_PREFIX}${profile.uid}`, JSON.stringify(profile));
  } catch {
    // Ignore storage quota issues
  }
}

interface AuthContextValue {
  authReady: boolean;
  authProfileLoading: boolean;
  firebaseUser: User | null;
  userProfile: CloudUserProfile | null;
  isAuthorizedAdmin: boolean;
  isStoreOwner: boolean;
  isPrimaryOwnerAccount: boolean;
  isEmailVerified: boolean;
  authActionLoading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signUpWithEmail: (input: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    birthday?: string;
    locality?: string;
  }) => Promise<boolean>;
  sendVerificationEmail: () => Promise<boolean>;
  refreshVerificationStatus: () => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  signOutAdmin: () => Promise<void>;
  restoreStoreOwnerRole: () => Promise<void>;
  cloudUsers: CloudUserProfile[];
  staffInvites: StaffInviteRecord[];
  recentSessions: AdminSessionRecord[];
  inviteStaffEmail: (input: {
    email: string;
    name: string;
    role: CloudStaffRole;
    customRole?: string;
    outletId: string;
    active?: boolean;
  }) => Promise<void>;
  updateCloudUserRole: (
    uid: string,
    role: AdminUserRole,
    customRole?: string,
    outletId?: string
  ) => Promise<void>;
  updateCloudUserOutlet: (uid: string, outletId: string) => Promise<void>;
  updateCloudUserPhoto: (uid: string, photoDataUrl: string) => Promise<void>;
  updateOwnProfilePhoto: (photoDataUrl: string) => Promise<void>;
  updateCustomerProfileDetails: (details: {
    displayName?: string;
    phone?: string;
    birthday?: string;
    locality?: string;
    photoURL?: string;
  }) => Promise<void>;
  removeStaffInvite: (inviteId: string) => Promise<void>;
  syncStoreConfigToCloud: (config: {
    storeName: string;
    tagline: string;
    primaryColor: string;
    secondaryColor: string;
    heroOverlayPreset: HeroOverlayPreset;
    heroOverlayOpacity: number;
    heroAutoplaySeconds: number;
    outletCount: number;
  }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [authProfileLoading, setAuthProfileLoading] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<CloudUserProfile | null>(null);
  const [authActionLoading, setAuthActionLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cloudUsers, setCloudUsers] = useState<CloudUserProfile[]>([]);
  const [staffInvites, setStaffInvites] = useState<StaffInviteRecord[]>([]);
  const [recentSessions, setRecentSessions] = useState<AdminSessionRecord[]>([]);

  const loadOwnerCloudData = useCallback(async () => {
    try {
      const usersQuery = query(collection(db, 'users'), limit(50));
      const usersSnap = await getDocs(usersQuery);
      const users: CloudUserProfile[] = usersSnap.docs.map((d) => {
        const data = d.data();
        return {
          uid: d.id,
          email: String(data.email ?? ''),
          displayName: String(data.displayName ?? ''),
          photoURL: data.photoURL ? String(data.photoURL) : undefined,
          phone: data.phone ? String(data.phone) : undefined,
          birthday: data.birthday ? String(data.birthday) : undefined,
          locality: data.locality ? String(data.locality) : undefined,
          role: (data.role as AdminUserRole) ?? 'Customer',
          customRole: data.customRole ? String(data.customRole) : undefined,
          outletId: data.outletId ? String(data.outletId) : 'all',
          emailVerified: true,
        };
      });
      setCloudUsers(users);
    } catch (error) {
      logFirestoreError(error, OperationType.LIST, 'users');
      if (!isQuotaExceededError(error) && !isPermissionOrSetupError(error)) {
        handleFirestoreError(error, OperationType.LIST, 'users');
      }
    }

    try {
      const invitesQuery = query(collection(db, 'staffInvites'), limit(50));
      const invitesSnap = await getDocs(invitesQuery);
      const invites: StaffInviteRecord[] = invitesSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          email: String(data.email ?? ''),
          name: String(data.name ?? ''),
          role: (data.role as CloudStaffRole) ?? 'POS Cashier',
          customRole: data.customRole ? String(data.customRole) : undefined,
          outletId: String(
            data.outletId === 'out_renukoot' ? 'outlet-01' : (data.outletId ?? 'outlet-01')
          ),
          active: Boolean(data.active),
        };
      });
      setStaffInvites(invites);
    } catch (error) {
      logFirestoreError(error, OperationType.LIST, 'staffInvites');
      if (!isQuotaExceededError(error) && !isPermissionOrSetupError(error)) {
        handleFirestoreError(error, OperationType.LIST, 'staffInvites');
      }
    }

    try {
      const sessionsQuery = query(
        collection(db, 'adminSessions'),
        orderBy('signedInAt', 'desc'),
        limit(10)
      );
      const sessionsSnap = await getDocs(sessionsQuery);
      const sessions: AdminSessionRecord[] = sessionsSnap.docs.map((d) => {
        const data = d.data();
        const ts = data.signedInAt as { toDate?: () => Date } | undefined;
        return {
          id: d.id,
          uid: String(data.uid ?? ''),
          email: String(data.email ?? ''),
          displayName: String(data.displayName ?? ''),
          role: String(data.role ?? ''),
          signedInAt: ts?.toDate ? ts.toDate().toLocaleString('en-IN') : 'Just now',
        };
      });
      setRecentSessions(sessions);
    } catch (error) {
      logFirestoreError(error, OperationType.LIST, 'adminSessions');
      if (!isQuotaExceededError(error) && !isPermissionOrSetupError(error)) {
        handleFirestoreError(error, OperationType.LIST, 'adminSessions');
      }
    }
  }, []);

  const recordAdminSession = useCallback(async (profile: CloudUserProfile) => {
    if (!AUTHORIZED_ADMIN_ROLES.includes(profile.role)) return;
    const sessionFlagKey = `oms_session_logged_${profile.uid}`;
    try {
      if (sessionStorage.getItem(sessionFlagKey)) return;
      sessionStorage.setItem(sessionFlagKey, '1');
      const sessionId = `sess_${Date.now()}_${profile.uid.slice(0, 8)}`;
      await setDoc(doc(db, 'adminSessions', sessionId), {
        uid: profile.uid,
        email: profile.email,
        displayName: (profile.displayName || profile.email.split('@')[0] || 'Staff').slice(0, 120),
        role: profile.role,
        signedInAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal if session audit write hits quota or transient error
    }
  }, []);

  const bootstrapUserProfile = useCallback(
    async (user: User): Promise<CloudUserProfile> => {
      const normalizedEmail = resolveFirebaseEmail(user);
      const pendingExtras = readPendingSignupExtras(user.uid);
      const fallbackName =
        user.displayName ||
        pendingExtras?.name ||
        normalizedEmail.split('@')[0] ||
        'OMS User';
      const safeName = fallbackName.slice(0, 120);
      const safePhoto =
        user.photoURL && user.photoURL.length <= 500 ? user.photoURL : undefined;

      // Firestore rules enforce isVerifiedUser() (email_verified == true).
      // Return a pending unverified profile without hitting Firestore until verified.
      if (!user.emailVerified) {
        return {
          uid: user.uid,
          email: normalizedEmail,
          displayName: safeName,
          photoURL: safePhoto,
          phone: pendingExtras?.phone,
          birthday: pendingExtras?.birthday,
          locality: pendingExtras?.locality,
          role: 'Customer',
          outletId: 'out_renukoot',
          emailVerified: false,
        };
      }

      const userPath = `users/${user.uid}`;
      const userRef = doc(db, 'users', user.uid);
      const isBootstrappedOwner = isBootstrappedOwnerEmail(normalizedEmail);

      const checkInviteRecord = async (): Promise<{
        active: boolean;
        role: CloudStaffRole;
        customRole?: string;
        outletId: string;
        inviteId: string;
      } | null> => {
        if (!normalizedEmail) return null;
        const inviteId = emailToInviteId(normalizedEmail);
        try {
          const inviteSnap = await getDoc(doc(db, 'staffInvites', inviteId));
          if (inviteSnap.exists()) {
            const inviteData = inviteSnap.data();
            if (String(inviteData.email ?? '').trim().toLowerCase() === normalizedEmail) {
              return {
                active: inviteData.active === true,
                role: inviteData.role as CloudStaffRole,
                customRole: inviteData.customRole ? String(inviteData.customRole) : undefined,
                outletId: String(inviteData.outletId ?? 'all'),
                inviteId,
              };
            }
          }
        } catch {
          // Non-invited user gets permission-denied on non-existent invite doc
        }
        return null;
      };

      const buildGracefulFallbackProfile = (): CloudUserProfile => {
        if (isBootstrappedOwner) {
          const ownerFallback: CloudUserProfile = {
            uid: user.uid,
            email: normalizedEmail,
            displayName: safeName,
            photoURL: safePhoto,
            phone: pendingExtras?.phone,
            birthday: pendingExtras?.birthday,
            locality: pendingExtras?.locality,
            role: 'Store Owner',
            outletId: 'all',
            emailVerified: true,
          };
          writeCachedUserProfile(ownerFallback);
          return ownerFallback;
        }
        const cached = readCachedUserProfile(user.uid);
        if (cached && cached.emailVerified) {
          return {
            ...cached,
            email: normalizedEmail || cached.email,
            displayName: safeName || cached.displayName,
            photoURL: safePhoto || cached.photoURL,
          };
        }
        return {
          uid: user.uid,
          email: normalizedEmail,
          displayName: safeName,
          photoURL: safePhoto,
          phone: pendingExtras?.phone,
          birthday: pendingExtras?.birthday,
          locality: pendingExtras?.locality,
          role: 'Customer',
          outletId: 'out_renukoot',
          emailVerified: true,
        };
      };

      let existingSnap;
      try {
        existingSnap = await getDoc(userRef);
      } catch (error) {
        logFirestoreError(error, OperationType.GET, userPath);
        if (isQuotaExceededError(error) || isPermissionOrSetupError(error) || isBootstrappedOwner) {
          return buildGracefulFallbackProfile();
        }
        handleFirestoreError(error, OperationType.GET, userPath);
      }

      if (existingSnap.exists()) {
        const data = existingSnap.data();
        let resolvedRole = (data.role as AdminUserRole) ?? 'Customer';
        let resolvedCustomRole = data.customRole ? String(data.customRole) : undefined;
        let resolvedOutlet = (data.outletId as string | undefined) ?? 'all';
        const existingName = data.displayName ? String(data.displayName) : '';
        const effectiveName = (
          user.displayName ||
          existingName ||
          pendingExtras?.name ||
          normalizedEmail.split('@')[0] ||
          'OMS User'
        ).slice(0, 120);
        const existingPhoto = data.photoURL ? String(data.photoURL) : undefined;
        const effectivePhoto =
          existingPhoto &&
          (existingPhoto.startsWith('data:image/') ||
            existingPhoto.includes('firebasestorage.googleapis.com/') ||
            existingPhoto.includes('storage.googleapis.com/'))
            ? existingPhoto
            : safePhoto ?? existingPhoto;
        const effectivePhone =
          (data.phone ? String(data.phone) : undefined) || pendingExtras?.phone;
        const effectiveBirthday =
          (data.birthday ? String(data.birthday) : undefined) || pendingExtras?.birthday;
        const effectiveLocality =
          (data.locality ? String(data.locality) : undefined) || pendingExtras?.locality;

        const inviteRecord = !isBootstrappedOwner ? await checkInviteRecord() : null;
        const activeInvite = inviteRecord?.active ? inviteRecord : null;

        if (
          isBootstrappedOwner &&
          (resolvedRole !== 'Store Owner' || resolvedOutlet !== 'all')
        ) {
          resolvedRole = 'Store Owner';
          resolvedCustomRole = undefined;
          resolvedOutlet = 'all';
          try {
            await updateDoc(userRef, {
              role: 'Store Owner',
              outletId: 'all',
              displayName: effectiveName,
              ...(effectivePhoto ? { photoURL: effectivePhoto } : {}),
              lastLoginAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (error) {
            logFirestoreError(error, OperationType.UPDATE, userPath);
            if (!isQuotaExceededError(error) && !isPermissionOrSetupError(error) && !isBootstrappedOwner) {
              handleFirestoreError(error, OperationType.UPDATE, userPath);
            }
          }
        } else if (
          activeInvite &&
          (activeInvite.role !== resolvedRole ||
            activeInvite.outletId !== resolvedOutlet ||
            (activeInvite.customRole ?? undefined) !== resolvedCustomRole ||
            data.inviteId !== activeInvite.inviteId)
        ) {
          resolvedRole = activeInvite.role;
          resolvedCustomRole = activeInvite.customRole;
          resolvedOutlet = activeInvite.outletId;
          try {
            await updateDoc(userRef, {
              role: activeInvite.role,
              outletId: activeInvite.outletId,
              inviteId: activeInvite.inviteId,
              customRole: activeInvite.customRole ? activeInvite.customRole : deleteField(),
              displayName: effectiveName,
              ...(effectivePhoto ? { photoURL: effectivePhoto } : {}),
              ...(effectivePhone ? { phone: effectivePhone.slice(0, 30) } : {}),
              ...(effectiveBirthday ? { birthday: effectiveBirthday.slice(0, 20) } : {}),
              ...(effectiveLocality ? { locality: effectiveLocality.slice(0, 120) } : {}),
              lastLoginAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (error) {
            logFirestoreError(error, OperationType.UPDATE, userPath);
            if (!isQuotaExceededError(error) && !isPermissionOrSetupError(error)) {
              handleFirestoreError(error, OperationType.UPDATE, userPath);
            }
          }
        } else if (
          !isBootstrappedOwner &&
          resolvedRole !== 'Customer' &&
          ((inviteRecord && !inviteRecord.active) || (!inviteRecord && Boolean(data.inviteId)))
        ) {
          // Invite was suspended or revoked while signed out: sync back to Customer cleanly
          resolvedRole = 'Customer';
          resolvedCustomRole = undefined;
          resolvedOutlet = 'out_renukoot';
          try {
            await updateDoc(userRef, {
              role: 'Customer',
              outletId: 'out_renukoot',
              inviteId: deleteField(),
              customRole: deleteField(),
              lastLoginAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (error) {
            logFirestoreError(error, OperationType.UPDATE, userPath);
            if (!isQuotaExceededError(error) && !isPermissionOrSetupError(error)) {
              handleFirestoreError(error, OperationType.UPDATE, userPath);
            }
          }
        } else if (
          pendingExtras &&
          ((pendingExtras.phone && !data.phone) ||
            (pendingExtras.birthday && !data.birthday) ||
            (pendingExtras.locality && !data.locality))
        ) {
          try {
            await updateDoc(userRef, {
              displayName: effectiveName,
              ...(effectivePhone ? { phone: effectivePhone.slice(0, 30) } : {}),
              ...(effectiveBirthday ? { birthday: effectiveBirthday.slice(0, 20) } : {}),
              ...(effectiveLocality ? { locality: effectiveLocality.slice(0, 120) } : {}),
              lastLoginAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch {
            // Non-fatal if pending details update fails
          }
        }

        clearPendingSignupExtras(user.uid);
        return {
          uid: user.uid,
          email: normalizedEmail,
          displayName: effectiveName,
          photoURL: effectivePhoto,
          phone: effectivePhone,
          birthday: effectiveBirthday,
          locality: effectiveLocality,
          role: resolvedRole,
          customRole: resolvedCustomRole,
          outletId: resolvedOutlet,
          emailVerified: true,
        };
      }

      // First verified sign-in: create /users/{uid} via Owner email or active staff invite
      let role: AdminUserRole = isBootstrappedOwner ? 'Store Owner' : 'Customer';
      let customRole: string | undefined;
      let outletId = isBootstrappedOwner ? 'all' : 'out_renukoot';
      let matchedInviteId: string | undefined;

      if (!isBootstrappedOwner) {
        const inviteRecord = await checkInviteRecord();
        if (inviteRecord?.active) {
          role = inviteRecord.role;
          customRole = inviteRecord.customRole;
          outletId = inviteRecord.outletId;
          matchedInviteId = inviteRecord.inviteId;
        }
      }

      const payload: Record<string, unknown> = {
        uid: user.uid,
        email: normalizedEmail,
        displayName: safeName,
        role,
        outletId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      };
      if (safePhoto) payload.photoURL = safePhoto;
      if (customRole) payload.customRole = customRole.slice(0, 60);
      if (matchedInviteId) payload.inviteId = matchedInviteId;
      if (pendingExtras?.phone) payload.phone = pendingExtras.phone.slice(0, 30);
      if (pendingExtras?.birthday) payload.birthday = pendingExtras.birthday.slice(0, 20);
      if (pendingExtras?.locality) payload.locality = pendingExtras.locality.slice(0, 120);

      try {
        await setDoc(userRef, payload);
      } catch (error) {
        logFirestoreError(error, OperationType.CREATE, userPath);
        if (!isQuotaExceededError(error) && !isPermissionOrSetupError(error) && !isBootstrappedOwner) {
          handleFirestoreError(error, OperationType.CREATE, userPath);
        }
      }

      clearPendingSignupExtras(user.uid);
      return {
        uid: user.uid,
        email: normalizedEmail,
        displayName: safeName,
        photoURL: safePhoto,
        phone: pendingExtras?.phone,
        birthday: pendingExtras?.birthday,
        locality: pendingExtras?.locality,
        role,
        customRole,
        outletId,
        emailVerified: true,
      };
    },
    []
  );

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;

      if (!user) {
        setFirebaseUser(null);
        setUserProfile(null);
        setCloudUsers([]);
        setStaffInvites([]);
        setRecentSessions([]);
        setAuthProfileLoading(false);
        setAuthReady(true);
        return;
      }

      setAuthProfileLoading(true);
      setAuthError(null);
      setFirebaseUser(user);

      try {
        const profile = await bootstrapUserProfile(user);
        if (!active) return;
        if (profile.emailVerified) {
          writeCachedUserProfile(profile);
        }
        setUserProfile(profile);

        if (profile.emailVerified && AUTHORIZED_ADMIN_ROLES.includes(profile.role)) {
          void recordAdminSession(profile);
        }

        if (profile.emailVerified && profile.role === 'Store Owner') {
          await loadOwnerCloudData();
        } else {
          setCloudUsers([]);
          setStaffInvites([]);
          setRecentSessions([]);
        }
      } catch (err) {
        if (!active) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to verify your account profile. Please try signing in again.';
        setAuthError(msg);
      } finally {
        if (active) {
          setAuthProfileLoading(false);
          setAuthReady(true);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [bootstrapUserProfile, loadOwnerCloudData, recordAdminSession]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setAuthActionLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      setAuthError(mapFirebaseAuthError(error, 'Google sign-in failed. Please try again.'));
    } finally {
      setAuthActionLoading(false);
    }
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      setAuthError(null);
      setAuthActionLoading(true);
      try {
        const cred = await signInWithEmailAndPassword(
          auth,
          email.trim().toLowerCase(),
          password
        );
        if (!cred.user.emailVerified) {
          // Ensure fresh token & surface clean verification flow
          setFirebaseUser(cred.user);
        }
        return true;
      } catch (error) {
        setAuthError(mapFirebaseAuthError(error, 'Email sign-in failed. Please try again.'));
        return false;
      } finally {
        setAuthActionLoading(false);
      }
    },
    []
  );

  const signUpWithEmail = useCallback(
    async (input: {
      name: string;
      email: string;
      password: string;
      phone?: string;
      birthday?: string;
      locality?: string;
    }): Promise<boolean> => {
      setAuthError(null);
      setAuthActionLoading(true);
      try {
        const normalizedEmail = input.email.trim().toLowerCase();
        const trimmedName = (input.name.trim() || normalizedEmail.split('@')[0] || 'OMS User').slice(
          0,
          120
        );
        const cred = await createUserWithEmailAndPassword(
          auth,
          normalizedEmail,
          input.password
        );
        writePendingSignupExtras(cred.user.uid, {
          name: trimmedName,
          phone: input.phone?.trim() || undefined,
          birthday: input.birthday?.trim() || undefined,
          locality: input.locality?.trim() || undefined,
        });
        await updateProfile(cred.user, { displayName: trimmedName });
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // User can click "Resend Verification Email" on the verification card
        }
        const profile = await bootstrapUserProfile(cred.user);
        setFirebaseUser(cred.user);
        setUserProfile(profile);
        return true;
      } catch (error) {
        setAuthError(
          mapFirebaseAuthError(error, 'Could not create your account. Please try again.')
        );
        return false;
      } finally {
        setAuthActionLoading(false);
      }
    },
    [bootstrapUserProfile]
  );

  const sendVerificationEmail = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    setAuthError(null);
    setAuthActionLoading(true);
    try {
      await sendEmailVerification(auth.currentUser);
      return true;
    } catch (error) {
      setAuthError(
        mapFirebaseAuthError(error, 'Could not send verification email. Please wait and retry.')
      );
      return false;
    } finally {
      setAuthActionLoading(false);
    }
  }, []);

  const refreshVerificationStatus = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    setAuthError(null);
    setAuthActionLoading(true);
    try {
      await current.reload();
      await current.getIdToken(true);
      const updatedUser = auth.currentUser;
      if (!updatedUser) return false;
      setFirebaseUser(updatedUser);
      const profile = await bootstrapUserProfile(updatedUser);
      if (profile.emailVerified) {
        writeCachedUserProfile(profile);
      }
      setUserProfile(profile);
      if (profile.emailVerified && AUTHORIZED_ADMIN_ROLES.includes(profile.role)) {
        void recordAdminSession(profile);
      }
      if (profile.emailVerified && profile.role === 'Store Owner') {
        await loadOwnerCloudData();
      }
      return Boolean(updatedUser.emailVerified);
    } catch (error) {
      setAuthError(
        mapFirebaseAuthError(error, 'Could not refresh verification status. Please try again.')
      );
      return false;
    } finally {
      setAuthActionLoading(false);
    }
  }, [bootstrapUserProfile, loadOwnerCloudData, recordAdminSession]);

  const sendPasswordReset = useCallback(async (email: string): Promise<boolean> => {
    setAuthError(null);
    setAuthActionLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim().toLowerCase());
      return true;
    } catch (error) {
      setAuthError(
        mapFirebaseAuthError(error, 'Could not send password reset email. Please verify the address.')
      );
      return false;
    } finally {
      setAuthActionLoading(false);
    }
  }, []);

  const signOutAdmin = useCallback(async () => {
    setAuthActionLoading(true);
    try {
      const flushes: Promise<unknown>[] = [];
      window.dispatchEvent(new CustomEvent('oms-before-signout', { detail: { flushes } }));
      if (flushes.length > 0) {
        await Promise.race([
          Promise.allSettled(flushes),
          new Promise((resolve) => window.setTimeout(resolve, 2500)),
        ]);
      }
      if (firebaseUser) {
        sessionStorage.removeItem(`oms_session_logged_${firebaseUser.uid}`);
      }
      await signOut(auth);
      setUserProfile(null);
      setAuthError(null);
    } finally {
      setAuthActionLoading(false);
    }
  }, [firebaseUser]);

  const inviteStaffEmail = useCallback(
    async (input: {
      email: string;
      name: string;
      role: CloudStaffRole;
      customRole?: string;
      outletId: string;
      active?: boolean;
    }) => {
      const normalizedEmail = input.email.trim().toLowerCase();
      const trimmedName = (input.name.trim() || normalizedEmail.split('@')[0] || 'Staff Member').slice(
        0,
        120
      );
      const resolvedOutletId = (
        input.role === 'Store Owner'
          ? 'all'
          : input.outletId && input.outletId !== 'out_renukoot'
            ? input.outletId
            : 'outlet-01'
      ).slice(0, 64);
      const cleanedCustomRole =
        input.customRole && input.customRole.trim() && input.customRole.trim() !== input.role
          ? input.customRole.trim().slice(0, 60)
          : undefined;
      const nextActive = input.active !== false;
      const inviteId = emailToInviteId(normalizedEmail);
      const path = `staffInvites/${inviteId}`;
      const inviteRef = doc(db, 'staffInvites', inviteId);

      try {
        const existingSnap = await getDoc(inviteRef);
        if (existingSnap.exists()) {
          await updateDoc(inviteRef, {
            email: normalizedEmail,
            name: trimmedName,
            role: input.role,
            customRole: cleanedCustomRole ? cleanedCustomRole : deleteField(),
            outletId: resolvedOutletId,
            active: nextActive,
            updatedAt: serverTimestamp(),
          });
        } else {
          const invitePayload: Record<string, unknown> = {
            email: normalizedEmail,
            name: trimmedName,
            role: input.role,
            outletId: resolvedOutletId,
            active: nextActive,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (cleanedCustomRole) {
            invitePayload.customRole = cleanedCustomRole;
          }
          await setDoc(inviteRef, invitePayload);
        }

        const nextRecord: StaffInviteRecord = {
          id: inviteId,
          email: normalizedEmail,
          name: trimmedName,
          role: input.role,
          customRole: cleanedCustomRole,
          outletId: resolvedOutletId,
          active: nextActive,
        };

        setStaffInvites((prev) => {
          const exists = prev.some((item) => item.id === inviteId);
          return exists
            ? prev.map((item) => (item.id === inviteId ? nextRecord : item))
            : [nextRecord, ...prev];
        });

        // If this email already has a signed-in user doc in /users, update its role immediately too
        try {
          const matchedUsersSnap = await getDocs(
            query(collection(db, 'users'), where('email', '==', normalizedEmail), limit(5))
          );
          if (!matchedUsersSnap.empty) {
            const targetRole: AdminUserRole = nextActive ? input.role : 'Customer';
            await Promise.all(
              matchedUsersSnap.docs.map((uDoc) =>
                updateDoc(doc(db, 'users', uDoc.id), {
                  role: targetRole,
                  outletId: nextActive ? resolvedOutletId : 'outlet-01',
                  inviteId: nextActive ? inviteId : deleteField(),
                  customRole: nextActive && cleanedCustomRole ? cleanedCustomRole : deleteField(),
                  updatedAt: serverTimestamp(),
                })
              )
            );
            setCloudUsers((prev) =>
              prev.map((u) =>
                u.email.trim().toLowerCase() === normalizedEmail
                  ? {
                      ...u,
                      role: targetRole,
                      customRole: nextActive ? cleanedCustomRole : undefined,
                      outletId: nextActive ? resolvedOutletId : 'outlet-01',
                    }
                  : u
              )
            );
          }
        } catch {
          // Non-fatal if user doc query is skipped; invite remains active for next login
        }

        await loadOwnerCloudData();
      } catch (error) {
        if (isQuotaExceededError(error)) {
          throw error;
        }
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [loadOwnerCloudData]
  );

  const updateCloudUserRole = useCallback(
    async (uid: string, role: AdminUserRole, customRole?: string, outletId?: string) => {
      const path = `users/${uid}`;
      const targetAccount = cloudUsers.find((u) => u.uid === uid);
      const existingNormalizedOutlet =
        targetAccount?.outletId &&
        targetAccount.outletId !== 'all' &&
        targetAccount.outletId !== 'out_renukoot'
          ? targetAccount.outletId
          : 'outlet-01';
      const nextOutletId =
        role === 'Store Owner'
          ? 'all'
          : (outletId && outletId !== 'out_renukoot' ? outletId : existingNormalizedOutlet).slice(
              0,
              64
            );
      const cleanedCustomRole =
        customRole && customRole.trim() && customRole.trim() !== role
          ? customRole.trim().slice(0, 60)
          : undefined;

      try {
        const normalizedEmail = targetAccount?.email.trim().toLowerCase() ?? '';
        const inviteId = normalizedEmail ? emailToInviteId(normalizedEmail) : '';

        await updateDoc(doc(db, 'users', uid), {
          role,
          outletId: nextOutletId,
          customRole: cleanedCustomRole ? cleanedCustomRole : deleteField(),
          ...(role !== 'Customer' && inviteId ? { inviteId } : { inviteId: deleteField() }),
          updatedAt: serverTimestamp(),
        });

        // Keep matching staffInvites document synchronized so sign-out -> re-login preserves role & branch
        if (normalizedEmail && inviteId) {
          try {
            const inviteRef = doc(db, 'staffInvites', inviteId);
            const inviteSnap = await getDoc(inviteRef);
            if (role === 'Customer') {
              if (inviteSnap.exists()) {
                await updateDoc(inviteRef, {
                  active: false,
                  updatedAt: serverTimestamp(),
                });
              }
            } else if (inviteSnap.exists()) {
              await updateDoc(inviteRef, {
                role,
                customRole: cleanedCustomRole ? cleanedCustomRole : deleteField(),
                outletId: nextOutletId,
                active: true,
                updatedAt: serverTimestamp(),
              });
            } else {
              await setDoc(inviteRef, {
                email: normalizedEmail,
                name: (targetAccount?.displayName || normalizedEmail.split('@')[0] || 'Staff').slice(
                  0,
                  120
                ),
                role,
                ...(cleanedCustomRole ? { customRole: cleanedCustomRole } : {}),
                outletId: nextOutletId,
                active: true,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          } catch {
            // Non-fatal; /users/{uid} is already updated
          }
        }

        setCloudUsers((prev) =>
          prev.map((u) =>
            u.uid === uid
              ? { ...u, role, customRole: cleanedCustomRole, outletId: nextOutletId }
              : u
          )
        );
        setStaffInvites((prev) =>
          prev.map((inv) =>
            inv.email.trim().toLowerCase() === normalizedEmail
              ? {
                  ...inv,
                  role: role === 'Customer' ? inv.role : role,
                  customRole: cleanedCustomRole,
                  outletId: nextOutletId,
                  active: role !== 'Customer',
                }
              : inv
          )
        );
        if (firebaseUser && uid === firebaseUser.uid) {
          setUserProfile((prev) =>
            prev
              ? { ...prev, role, customRole: cleanedCustomRole, outletId: nextOutletId }
              : prev
          );
          if (role === 'Store Owner') {
            await loadOwnerCloudData();
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [cloudUsers, firebaseUser, loadOwnerCloudData]
  );

  const updateCloudUserOutlet = useCallback(
    async (uid: string, outletId: string) => {
      const targetAccount = cloudUsers.find((u) => u.uid === uid);
      if (!targetAccount) return;
      const safeOutlet =
        targetAccount.role === 'Store Owner'
          ? 'all'
          : (outletId && outletId !== 'out_renukoot' ? outletId : 'outlet-01').slice(0, 64);
      const path = `users/${uid}`;

      try {
        await updateDoc(doc(db, 'users', uid), {
          outletId: safeOutlet,
          updatedAt: serverTimestamp(),
        });

        const normalizedEmail = targetAccount.email.trim().toLowerCase();
        const inviteId = normalizedEmail ? emailToInviteId(normalizedEmail) : '';
        if (inviteId) {
          try {
            const inviteRef = doc(db, 'staffInvites', inviteId);
            const inviteSnap = await getDoc(inviteRef);
            if (inviteSnap.exists()) {
              await updateDoc(inviteRef, {
                outletId: safeOutlet,
                updatedAt: serverTimestamp(),
              });
            }
          } catch {
            // Non-fatal; /users/{uid} already updated
          }
        }

        setCloudUsers((prev) =>
          prev.map((u) => (u.uid === uid ? { ...u, outletId: safeOutlet } : u))
        );
        setStaffInvites((prev) =>
          prev.map((inv) =>
            inv.email.trim().toLowerCase() === normalizedEmail
              ? { ...inv, outletId: safeOutlet }
              : inv
          )
        );
        if (firebaseUser && uid === firebaseUser.uid) {
          setUserProfile((prev) => (prev ? { ...prev, outletId: safeOutlet } : prev));
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [cloudUsers, firebaseUser]
  );

  const restoreStoreOwnerRole = useCallback(async () => {
    if (!firebaseUser) return;
    const ownerEmail = resolveFirebaseEmail(firebaseUser);
    try {
      await updateCloudUserRole(firebaseUser.uid, 'Store Owner');
    } catch (error) {
      if (isBootstrappedOwnerEmail(ownerEmail) && (isQuotaExceededError(error) || isPermissionOrSetupError(error))) {
        const fallbackOwner: CloudUserProfile = {
          uid: firebaseUser.uid,
          email: ownerEmail,
          displayName: (firebaseUser.displayName || ownerEmail.split('@')[0] || 'Store Owner').slice(0, 120),
          photoURL: firebaseUser.photoURL || undefined,
          role: 'Store Owner',
          outletId: 'all',
          emailVerified: Boolean(firebaseUser.emailVerified),
        };
        writeCachedUserProfile(fallbackOwner);
        setUserProfile(fallbackOwner);
        return;
      }
      throw error;
    }
  }, [firebaseUser, updateCloudUserRole]);

  const updateCloudUserPhoto = useCallback(
    async (uid: string, photoDataUrl: string) => {
      if (!firebaseUser) return;
      const path = `users/${uid}`;
      try {
        await updateDoc(doc(db, 'users', uid), {
          photoURL: photoDataUrl,
          ...(uid === firebaseUser.uid ? { lastLoginAt: serverTimestamp() } : {}),
          updatedAt: serverTimestamp(),
        });
        if (uid === firebaseUser.uid) {
          setUserProfile((prev) => (prev ? { ...prev, photoURL: photoDataUrl } : prev));
        }
        setCloudUsers((prev) =>
          prev.map((u) => (u.uid === uid ? { ...u, photoURL: photoDataUrl } : u))
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [firebaseUser]
  );

  const updateOwnProfilePhoto = useCallback(
    async (photoDataUrl: string) => {
      if (!firebaseUser) return;
      await updateCloudUserPhoto(firebaseUser.uid, photoDataUrl);
    },
    [firebaseUser, updateCloudUserPhoto]
  );

  const updateCustomerProfileDetails = useCallback(
    async (details: {
      displayName?: string;
      phone?: string;
      birthday?: string;
      locality?: string;
      photoURL?: string;
    }) => {
      if (!firebaseUser || !firebaseUser.emailVerified) return;
      const path = `users/${firebaseUser.uid}`;
      const patch: Record<string, unknown> = {
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (details.displayName !== undefined && details.displayName.trim()) {
        patch.displayName = details.displayName.trim().slice(0, 120);
      }
      if (details.phone !== undefined) {
        patch.phone = details.phone.trim().slice(0, 30);
      }
      if (details.birthday !== undefined) {
        patch.birthday = details.birthday.trim().slice(0, 20);
      }
      if (details.locality !== undefined) {
        patch.locality = details.locality.trim().slice(0, 120);
      }
      if (details.photoURL !== undefined) {
        patch.photoURL = details.photoURL ? details.photoURL.slice(0, 120000) : deleteField();
      }
      try {
        await updateDoc(doc(db, 'users', firebaseUser.uid), patch);
        setUserProfile((prev) =>
          prev
            ? {
                ...prev,
                ...(details.displayName?.trim()
                  ? { displayName: details.displayName.trim().slice(0, 120) }
                  : {}),
                ...(details.phone !== undefined ? { phone: details.phone.trim() } : {}),
                ...(details.birthday !== undefined ? { birthday: details.birthday.trim() } : {}),
                ...(details.locality !== undefined ? { locality: details.locality.trim() } : {}),
                ...(details.photoURL !== undefined ? { photoURL: details.photoURL || undefined } : {}),
              }
            : prev
        );
      } catch (error) {
        if (!isQuotaExceededError(error)) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }
    },
    [firebaseUser]
  );

  const removeStaffInvite = useCallback(
    async (inviteId: string) => {
      const path = `staffInvites/${inviteId}`;
      try {
        const knownInvite = staffInvites.find((inv) => inv.id === inviteId);
        let targetEmail = knownInvite?.email.trim().toLowerCase() ?? '';
        if (!targetEmail) {
          const snap = await getDoc(doc(db, 'staffInvites', inviteId));
          if (snap.exists()) {
            targetEmail = String(snap.data().email ?? '').trim().toLowerCase();
          }
        }

        await deleteDoc(doc(db, 'staffInvites', inviteId));
        setStaffInvites((prev) => prev.filter((item) => item.id !== inviteId));

        if (targetEmail && !isBootstrappedOwnerEmail(targetEmail)) {
          try {
            const matchedUsersSnap = await getDocs(
              query(collection(db, 'users'), where('email', '==', targetEmail), limit(5))
            );
            if (!matchedUsersSnap.empty) {
              await Promise.all(
                matchedUsersSnap.docs.map((uDoc) =>
                  updateDoc(doc(db, 'users', uDoc.id), {
                    role: 'Customer',
                    outletId: 'out_renukoot',
                    inviteId: deleteField(),
                    customRole: deleteField(),
                    updatedAt: serverTimestamp(),
                  })
                )
              );
              setCloudUsers((prev) =>
                prev.map((u) =>
                  u.email.trim().toLowerCase() === targetEmail
                    ? { ...u, role: 'Customer', customRole: undefined, outletId: 'out_renukoot' }
                    : u
                )
              );
            }
          } catch {
            // Non-fatal
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [staffInvites]
  );

  const syncStoreConfigToCloud = useCallback(
    async (config: {
      storeName: string;
      tagline: string;
      primaryColor: string;
      secondaryColor: string;
      heroOverlayPreset: HeroOverlayPreset;
      heroOverlayOpacity: number;
      heroAutoplaySeconds: number;
      outletCount: number;
    }) => {
      if (!firebaseUser) return;
      const path = 'storeConfig/main';
      try {
        await setDoc(doc(db, 'storeConfig', 'main'), {
          storeName: config.storeName.slice(0, 120),
          tagline: config.tagline.slice(0, 200),
          primaryColor: config.primaryColor.slice(0, 20),
          secondaryColor: config.secondaryColor.slice(0, 20),
          heroOverlayPreset: config.heroOverlayPreset,
          heroOverlayOpacity: Math.max(0, Math.min(100, config.heroOverlayOpacity)),
          heroAutoplaySeconds: Math.max(2, Math.min(60, config.heroAutoplaySeconds)),
          outletCount: Math.max(1, Math.min(100, config.outletCount)),
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (isQuotaExceededError(error)) {
          throw error;
        }
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [firebaseUser]
  );

  const isEmailVerified = Boolean(firebaseUser?.emailVerified);
  const isAuthorizedAdmin =
    Boolean(userProfile) &&
    isEmailVerified &&
    AUTHORIZED_ADMIN_ROLES.includes(userProfile!.role);
  const isStoreOwner = Boolean(isEmailVerified) && userProfile?.role === 'Store Owner';
  const isPrimaryOwnerAccount =
    Boolean(firebaseUser?.emailVerified) &&
    isBootstrappedOwnerEmail(resolveFirebaseEmail(firebaseUser));

  return (
    <AuthContext.Provider
      value={{
        authReady,
        authProfileLoading,
        firebaseUser,
        userProfile,
        isAuthorizedAdmin,
        isStoreOwner,
        isPrimaryOwnerAccount,
        isEmailVerified,
        authActionLoading,
        authError,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendVerificationEmail,
        refreshVerificationStatus,
        sendPasswordReset,
        signOutAdmin,
        restoreStoreOwnerRole,
        cloudUsers,
        staffInvites,
        recentSessions,
        inviteStaffEmail,
        updateCloudUserRole,
        updateCloudUserOutlet,
        updateCloudUserPhoto,
        updateOwnProfilePhoto,
        updateCustomerProfileDetails,
        removeStaffInvite,
        syncStoreConfigToCloud,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
