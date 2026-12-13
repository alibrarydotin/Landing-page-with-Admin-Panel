import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_OWNER_EMAIL,
  db,
  emailToInviteId,
  googleProvider,
  handleFirestoreError,
  isQuotaExceededError,
  OperationType,
} from '../firebase';
import type { HeroOverlayPreset } from '../types/oms';

export type AdminUserRole =
  | 'Store Owner'
  | 'Outlet Manager'
  | 'Kitchen Lead'
  | 'POS Cashier'
  | 'Customer';

export interface CloudUserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: AdminUserRole;
  outletId?: string;
}

export interface StaffInviteRecord {
  id: string;
  email: string;
  name: string;
  role: 'Store Owner' | 'Outlet Manager' | 'Kitchen Lead' | 'POS Cashier';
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

const AUTHORIZED_ADMIN_ROLES: AdminUserRole[] = [
  'Store Owner',
  'Outlet Manager',
  'Kitchen Lead',
  'POS Cashier',
];

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  userProfile: CloudUserProfile | null;
  isAuthorizedAdmin: boolean;
  isStoreOwner: boolean;
  isPrimaryOwnerAccount: boolean;
  authActionLoading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signOutAdmin: () => Promise<void>;
  restoreStoreOwnerRole: () => Promise<void>;
  cloudUsers: CloudUserProfile[];
  staffInvites: StaffInviteRecord[];
  recentSessions: AdminSessionRecord[];
  inviteStaffEmail: (input: {
    email: string;
    name: string;
    role: 'Store Owner' | 'Outlet Manager' | 'Kitchen Lead' | 'POS Cashier';
    outletId: string;
  }) => Promise<void>;
  updateCloudUserRole: (uid: string, role: AdminUserRole) => Promise<void>;
  updateCloudUserPhoto: (uid: string, photoDataUrl: string) => Promise<void>;
  updateOwnProfilePhoto: (photoDataUrl: string) => Promise<void>;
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
          role: (data.role as AdminUserRole) ?? 'Customer',
          outletId: data.outletId ? String(data.outletId) : 'all',
        };
      });
      setCloudUsers(users);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'users');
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
          role: (data.role as StaffInviteRecord['role']) ?? 'POS Cashier',
          outletId: String(data.outletId ?? 'out_renukoot'),
          active: Boolean(data.active),
        };
      });
      setStaffInvites(invites);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'staffInvites');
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
      handleFirestoreError(error, OperationType.LIST, 'adminSessions');
    }
  }, []);

  const bootstrapUserProfile = useCallback(
    async (user: User): Promise<CloudUserProfile> => {
      const userPath = `users/${user.uid}`;
      const userRef = doc(db, 'users', user.uid);
      const normalizedEmail = (user.email ?? '').trim().toLowerCase();
      const safeName = (user.displayName ?? normalizedEmail.split('@')[0] ?? 'OMS User').slice(0, 120);
      const safePhoto =
        user.photoURL && user.photoURL.length <= 500 ? user.photoURL : undefined;
      const isBootstrappedOwner =
        normalizedEmail === BOOTSTRAPPED_OWNER_EMAIL && user.emailVerified;

      // Helper to check if an active owner-created invite exists for this verified email
      const checkActiveInvite = async (): Promise<{
        role: AdminUserRole;
        outletId: string;
        inviteId: string;
      } | null> => {
        if (!normalizedEmail) return null;
        const inviteId = emailToInviteId(normalizedEmail);
        try {
          const inviteSnap = await getDoc(doc(db, 'staffInvites', inviteId));
          if (inviteSnap.exists()) {
            const inviteData = inviteSnap.data();
            if (
              inviteData.active === true &&
              String(inviteData.email ?? '').toLowerCase() === normalizedEmail
            ) {
              return {
                role: inviteData.role as AdminUserRole,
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

      let existingSnap;
      try {
        existingSnap = await getDoc(userRef);
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, userPath);
      }

      if (existingSnap.exists()) {
        const data = existingSnap.data();
        let resolvedRole = (data.role as AdminUserRole) ?? 'Customer';
        let resolvedOutlet = (data.outletId as string | undefined) ?? 'all';
        const existingPhoto = data.photoURL ? String(data.photoURL) : undefined;
        // Preserve user's custom uploaded avatar photo across Google re-sign-ins
        const effectivePhoto =
          existingPhoto && existingPhoto.startsWith('data:image/')
            ? existingPhoto
            : safePhoto ?? existingPhoto;

        // Check if the Store Owner added an active invite after this user's first sign-in
        const activeInvite = !isBootstrappedOwner ? await checkActiveInvite() : null;
        if (activeInvite && activeInvite.role !== resolvedRole) {
          resolvedRole = activeInvite.role;
          resolvedOutlet = activeInvite.outletId;
          try {
            await updateDoc(userRef, {
              role: activeInvite.role,
              outletId: activeInvite.outletId,
              inviteId: activeInvite.inviteId,
              displayName: safeName,
              ...(effectivePhoto ? { photoURL: effectivePhoto } : {}),
              lastLoginAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (error) {
            handleFirestoreError(error, OperationType.UPDATE, userPath);
          }
        }
        // Avoid routine writes on page load/refresh — only write when an active invite updates role
        // (Zero-write boot prevents Firestore WriteStream backoff errors if daily write quota is exhausted)

        return {
          uid: user.uid,
          email: normalizedEmail,
          displayName: safeName,
          photoURL: effectivePhoto,
          role: resolvedRole,
          outletId: resolvedOutlet,
        };
      }

      // New user profile — determine role safely via Owner email or pre-approved Owner/Staff Invite
      let role: AdminUserRole = isBootstrappedOwner ? 'Store Owner' : 'Customer';
      let outletId = isBootstrappedOwner ? 'all' : 'out_renukoot';
      let matchedInviteId: string | undefined;

      if (!isBootstrappedOwner) {
        const activeInvite = await checkActiveInvite();
        if (activeInvite) {
          role = activeInvite.role;
          outletId = activeInvite.outletId;
          matchedInviteId = activeInvite.inviteId;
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
      if (matchedInviteId) payload.inviteId = matchedInviteId;

      try {
        await setDoc(userRef, payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, userPath);
      }

      return {
        uid: user.uid,
        email: normalizedEmail,
        displayName: safeName,
        photoURL: safePhoto,
        role,
        outletId,
      };
    },
    []
  );

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setFirebaseUser(user);

      if (!user) {
        setUserProfile(null);
        setCloudUsers([]);
        setStaffInvites([]);
        setRecentSessions([]);
        setAuthReady(true);
        return;
      }

      try {
        const profile = await bootstrapUserProfile(user);
        if (!active) return;
        setUserProfile(profile);

        if (profile.role === 'Store Owner') {
          await loadOwnerCloudData();
        }
      } catch (err) {
        if (!active) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to verify your admin profile. Please try signing in again.';
        setAuthError(msg);
      } finally {
        if (active) setAuthReady(true);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [bootstrapUserProfile, loadOwnerCloudData]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setAuthActionLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const code = (error as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Sign-in popup was closed before completion. Please try again.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'Your browser blocked the Google sign-in popup. Please allow popups for this site and retry.'
        );
      } else {
        setAuthError(
          error instanceof Error ? error.message : 'Google sign-in failed. Please try again.'
        );
      }
    } finally {
      setAuthActionLoading(false);
    }
  }, []);

  const signOutAdmin = useCallback(async () => {
    setAuthActionLoading(true);
    try {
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
      role: 'Store Owner' | 'Outlet Manager' | 'Kitchen Lead' | 'POS Cashier';
      outletId: string;
    }) => {
      const normalizedEmail = input.email.trim().toLowerCase();
      const inviteId = emailToInviteId(normalizedEmail);
      const path = `staffInvites/${inviteId}`;
      try {
        await setDoc(doc(db, 'staffInvites', inviteId), {
          email: normalizedEmail,
          name: input.name.trim().slice(0, 120),
          role: input.role,
          outletId: (input.role === 'Store Owner' ? 'all' : input.outletId).slice(0, 64),
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await loadOwnerCloudData();
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [loadOwnerCloudData]
  );

  const updateCloudUserRole = useCallback(
    async (uid: string, role: AdminUserRole) => {
      const path = `users/${uid}`;
      const nextOutletId = role === 'Store Owner' ? 'all' : 'out_renukoot';
      try {
        await updateDoc(doc(db, 'users', uid), {
          role,
          outletId: nextOutletId,
          updatedAt: serverTimestamp(),
        });
        setCloudUsers((prev) =>
          prev.map((u) => (u.uid === uid ? { ...u, role, outletId: nextOutletId } : u))
        );
        if (firebaseUser && uid === firebaseUser.uid) {
          setUserProfile((prev) =>
            prev ? { ...prev, role, outletId: nextOutletId } : prev
          );
          if (role === 'Store Owner') {
            await loadOwnerCloudData();
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [firebaseUser, loadOwnerCloudData]
  );

  const restoreStoreOwnerRole = useCallback(async () => {
    if (!firebaseUser) return;
    await updateCloudUserRole(firebaseUser.uid, 'Store Owner');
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

  const removeStaffInvite = useCallback(async (inviteId: string) => {
    const path = `staffInvites/${inviteId}`;
    try {
      await deleteDoc(doc(db, 'staffInvites', inviteId));
      setStaffInvites((prev) => prev.filter((item) => item.id !== inviteId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }, []);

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

  const isAuthorizedAdmin =
    Boolean(userProfile) && AUTHORIZED_ADMIN_ROLES.includes(userProfile!.role);
  const isStoreOwner = userProfile?.role === 'Store Owner';
  const isPrimaryOwnerAccount =
    Boolean(firebaseUser?.emailVerified) &&
    (firebaseUser?.email ?? '').trim().toLowerCase() === BOOTSTRAPPED_OWNER_EMAIL;

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        userProfile,
        isAuthorizedAdmin,
        isStoreOwner,
        isPrimaryOwnerAccount,
        authActionLoading,
        authError,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        signOutAdmin,
        restoreStoreOwnerRole,
        cloudUsers,
        staffInvites,
        recentSessions,
        inviteStaffEmail,
        updateCloudUserRole,
        updateCloudUserPhoto,
        updateOwnProfilePhoto,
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
