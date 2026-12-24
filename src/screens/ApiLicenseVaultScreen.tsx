import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import { db, handleFirestoreError, isQuotaExceededError, OperationType } from '../firebase';
import { sha256Hex } from '../utils/cloudSync';

type VaultCategory =
  | 'AI & LLM Keys'
  | 'Payment Gateway'
  | 'HTTPS & SSL'
  | 'Domain & DNS'
  | 'Business License'
  | 'Messaging & Social'
  | 'Maps & Delivery'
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

const VAULT_CATEGORIES: VaultCategory[] = [
  'AI & LLM Keys',
  'Payment Gateway',
  'HTTPS & SSL',
  'Domain & DNS',
  'Business License',
  'Messaging & Social',
  'Maps & Delivery',
  'Other API',
];

const CATEGORY_META: Record<VaultCategory, { icon: string; badge: string }> = {
  'AI & LLM Keys': { icon: 'auto_awesome', badge: 'bg-[#FFD9DD] text-[#660224]' },
  'Payment Gateway': { icon: 'payments', badge: 'bg-[#D3F4E0] text-[#0A3D23]' },
  'HTTPS & SSL': { icon: 'https', badge: 'bg-[#D6EFFA] text-[#0B3247]' },
  'Domain & DNS': { icon: 'language', badge: 'bg-[#D8F6FF] text-[#003640]' },
  'Business License': { icon: 'verified', badge: 'bg-[#FFE5C2] text-[#4A2900]' },
  'Messaging & Social': { icon: 'forum', badge: 'bg-[#F4DED5] text-[#411902]' },
  'Maps & Delivery': { icon: 'location_on', badge: 'bg-[#D8F6FF] text-[#003640]' },
  'Other API': { icon: 'api', badge: 'bg-[#E7E2DA] text-[#1D1B17]' },
};

const PASSCODE_SALT = 'oms_vault_v1:';
const DEFAULT_PASSCODE = '231217';

function maskSecret(val: string): string {
  if (!val) return '••••••••';
  if (val.length <= 8) return '••••••••';
  return `${val.slice(0, 4)}••••••••${val.slice(-4)}`;
}

function isExpiringSoon(expiryDate?: string): boolean {
  if (!expiryDate) return false;
  const target = new Date(expiryDate).getTime();
  if (Number.isNaN(target)) return false;
  const diffDays = (target - Date.now()) / 86_400_000;
  return diffDays <= 45;
}

export function ApiLicenseVaultScreen() {
  const { authReady, firebaseUser, isStoreOwner } = useAuth();
  const { showToast } = useOms();

  const [securityLoading, setSecurityLoading] = useState(true);
  const [lockEnabled, setLockEnabled] = useState(true);
  const [storedHash, setStoredHash] = useState<string>('');
  const [isUnlocked, setIsUnlocked] = useState(false);

  // Unlock Gate State
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifyingPin, setVerifyingPin] = useState(false);

  // Change Passcode Modal State
  const [passcodeModalOpen, setPasscodeModalOpen] = useState(false);
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [passcodeError, setPasscodeError] = useState<string | null>(null);
  const [savingSecurity, setSavingSecurity] = useState(false);

  // Vault Entries State
  const [entries, setEntries] = useState<IntegrationKeyEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | VaultCategory>('All');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  // Add/Edit Entry Modal State
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [shortName, setShortName] = useState('');
  const [category, setCategory] = useState<VaultCategory>('AI & LLM Keys');
  const [description, setDescription] = useState('');
  const [keyReference, setKeyReference] = useState('');
  const [envVarName, setEnvVarName] = useState('');
  const [endpointOrDomain, setEndpointOrDomain] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [savingEntry, setSavingEntry] = useState(false);

  const firebaseUid = firebaseUser?.uid ?? '';

  // 1. Load or Initialize Owner-Only Vault Passcode Config
  useEffect(() => {
    if (!authReady || !firebaseUid || !isStoreOwner) {
      setSecurityLoading(false);
      return;
    }

    let active = true;
    const initVaultSecurity = async () => {
      const ref = doc(db, 'vaultSecurity', 'config');
      try {
        const snap = await getDoc(ref);
        if (!active) return;

        if (snap.exists()) {
          const data = snap.data();
          const enabledFlag = Boolean(data.lockEnabled);
          setLockEnabled(enabledFlag);
          setStoredHash(String(data.passcodeHash ?? ''));
          if (!enabledFlag) setIsUnlocked(true);
        } else {
          const defaultHash = await sha256Hex(`${PASSCODE_SALT}${DEFAULT_PASSCODE}`);
          try {
            await setDoc(ref, {
              lockEnabled: true,
              passcodeHash: defaultHash,
              updatedBy: firebaseUid,
              updatedAt: serverTimestamp(),
            });
          } catch (writeErr) {
            if (!isQuotaExceededError(writeErr)) throw writeErr;
          }
          if (!active) return;
          setLockEnabled(true);
          setStoredHash(defaultHash);
        }
      } catch (err) {
        if (!isQuotaExceededError(err)) {
          handleFirestoreError(err, OperationType.GET, 'vaultSecurity/config');
        }
      } finally {
        if (active) setSecurityLoading(false);
      }
    };

    void initVaultSecurity();
    return () => {
      active = false;
    };
  }, [authReady, firebaseUid, isStoreOwner]);

  // 2. Real-Time Subscription to Vault Entries (only after Store Owner unlocks or lock disabled)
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
      },
      (err) => {
        if (isQuotaExceededError(err)) return;
        handleFirestoreError(err, OperationType.LIST, 'integrationVault');
      }
    );

    return unsub;
  }, [authReady, firebaseUid, isStoreOwner, isUnlocked]);

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinInput.trim()) return;
    setPinError(null);
    setVerifyingPin(true);
    try {
      const candidateHash = await sha256Hex(`${PASSCODE_SALT}${pinInput.trim()}`);
      if (candidateHash === storedHash) {
        setIsUnlocked(true);
        setPinInput('');
        showToast('API & License Vault unlocked');
      } else {
        setPinError('Incorrect vault passcode. Please try again.');
      }
    } finally {
      setVerifyingPin(false);
    }
  };

  const handleToggleVaultLock = async () => {
    if (!firebaseUser) return;
    const nextLock = !lockEnabled;
    setSavingSecurity(true);
    try {
      await updateDoc(doc(db, 'vaultSecurity', 'config'), {
        lockEnabled: nextLock,
        updatedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      });
      setLockEnabled(nextLock);
      showToast(
        nextLock
          ? 'Vault passcode protection enabled'
          : 'Vault passcode lock disabled for direct Owner access'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'vaultSecurity/config');
    } finally {
      setSavingSecurity(false);
    }
  };

  const handleChangePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setPasscodeError(null);

    if (newPinInput.trim().length < 4 || newPinInput.trim().length > 24) {
      setPasscodeError('Passcode must be between 4 and 24 characters.');
      return;
    }
    if (newPinInput.trim() !== confirmPinInput.trim()) {
      setPasscodeError('New passcode and confirmation do not match.');
      return;
    }

    setSavingSecurity(true);
    try {
      const currentHash = await sha256Hex(`${PASSCODE_SALT}${currentPinInput.trim()}`);
      if (currentHash !== storedHash) {
        setPasscodeError('Current passcode is incorrect.');
        return;
      }

      const nextHash = await sha256Hex(`${PASSCODE_SALT}${newPinInput.trim()}`);
      await updateDoc(doc(db, 'vaultSecurity', 'config'), {
        passcodeHash: nextHash,
        updatedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      });
      setStoredHash(nextHash);
      setCurrentPinInput('');
      setNewPinInput('');
      setConfirmPinInput('');
      setPasscodeModalOpen(false);
      showToast('Vault passcode updated securely');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'vaultSecurity/config');
    } finally {
      setSavingSecurity(false);
    }
  };

  const openAddModal = () => {
    setEditingId(null);
    setShortName('');
    setCategory('AI & LLM Keys');
    setDescription('');
    setKeyReference('');
    setEnvVarName('');
    setEndpointOrDomain('');
    setExpiryDate('');
    setEnabled(true);
    setEntryModalOpen(true);
  };

  const openEditModal = (entry: IntegrationKeyEntry) => {
    setEditingId(entry.id);
    setShortName(entry.shortName);
    setCategory(entry.category);
    setDescription(entry.description);
    setKeyReference(entry.keyReference);
    setEnvVarName(entry.envVarName ?? '');
    setEndpointOrDomain(entry.endpointOrDomain ?? '');
    setExpiryDate(entry.expiryDate ?? '');
    setEnabled(entry.enabled);
    setEntryModalOpen(true);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !shortName.trim() || !description.trim() || !keyReference.trim()) return;
    setSavingEntry(true);

    const basePayload: Record<string, unknown> = {
      shortName: shortName.trim().slice(0, 80),
      category,
      description: description.trim().slice(0, 500),
      keyReference: keyReference.trim().slice(0, 400),
      enabled,
      updatedBy: firebaseUser.uid,
      updatedAt: serverTimestamp(),
    };
    if (envVarName.trim()) basePayload.envVarName = envVarName.trim().slice(0, 80);
    if (endpointOrDomain.trim()) {
      basePayload.endpointOrDomain = endpointOrDomain.trim().slice(0, 250);
    }
    if (expiryDate.trim()) basePayload.expiryDate = expiryDate.trim().slice(0, 30);

    try {
      if (editingId) {
        const path = `integrationVault/${editingId}`;
        try {
          await updateDoc(doc(db, 'integrationVault', editingId), basePayload);
          showToast(`Updated "${shortName}" in Vault`);
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      } else {
        const newId = `key_${Date.now()}_${firebaseUser.uid.slice(0, 6)}`;
        const path = `integrationVault/${newId}`;
        try {
          await setDoc(doc(db, 'integrationVault', newId), {
            ...basePayload,
            createdAt: serverTimestamp(),
          });
          showToast(`Added "${shortName}" to Vault`);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      }
      setEntryModalOpen(false);
    } finally {
      setSavingEntry(false);
    }
  };

  const handleToggleEntry = async (entry: IntegrationKeyEntry) => {
    if (!firebaseUser) return;
    const path = `integrationVault/${entry.id}`;
    try {
      await updateDoc(doc(db, 'integrationVault', entry.id), {
        enabled: !entry.enabled,
        updatedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      });
      showToast(`${entry.shortName} ${!entry.enabled ? 'enabled' : 'disabled'}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleDeleteEntry = async (entry: IntegrationKeyEntry) => {
    const path = `integrationVault/${entry.id}`;
    try {
      await deleteDoc(doc(db, 'integrationVault', entry.id));
      showToast(`Removed "${entry.shortName}" from Vault`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const filteredEntries = useMemo(() => {
    return entries.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.shortName.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          (item.envVarName ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [entries, categoryFilter, searchQuery]);

  if (!isStoreOwner) {
    return (
      <div className="max-w-lg mx-auto my-12 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-8 text-center">
        <div className="w-12 h-12 mx-auto rounded-lg bg-light-error-container text-light-on-error-container flex items-center justify-center mb-4">
          <span className="material-symbols-outlined text-2xl">admin_panel_settings</span>
        </div>
        <h2 className="font-headline text-headline-md text-light-primary mb-2">
          Store Owner Access Only
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Third-party API keys, HTTPS certificates, payment gateway settings, and business licenses are restricted exclusively to verified Store Owners.
        </p>
      </div>
    );
  }

  if (securityLoading) {
    return (
      <div className="max-w-md mx-auto my-16 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-8 text-center">
        <div className="w-10 h-10 mx-auto rounded-full border-2 border-light-outline-variant border-t-light-primary animate-spin mb-4" />
        <p className="font-body text-body-md text-light-on-surface-variant">
          Verifying Vault security lock...
        </p>
      </div>
    );
  }

  // Passcode Lock Screen
  if (lockEnabled && !isUnlocked) {
    return (
      <div className="max-w-md mx-auto my-8 rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/60 overflow-hidden shadow-sm">
        <div className="bg-light-primary text-light-on-primary p-7 text-center">
          <div className="w-14 h-14 mx-auto rounded-xl bg-light-secondary text-light-on-secondary flex items-center justify-center mb-4">
            <span className="material-symbols-outlined text-3xl" aria-hidden="true">
              lock
            </span>
          </div>
          <h2 className="font-headline text-2xl text-light-on-primary">
            API Keys &amp; License Vault
          </h2>
          <p className="font-body text-body-sm text-light-on-primary-container mt-1">
            Enter your Vault Passcode to manage AI keys, payment gateways, HTTPS &amp; licenses
          </p>
        </div>

        <form onSubmit={handleUnlockSubmit} className="p-7 flex flex-col gap-4">
          {pinError && (
            <div className="p-3 rounded-lg bg-light-error-container text-light-on-error-container text-body-sm flex items-center gap-2">
              <span className="material-symbols-outlined text-base">error</span>
              <span>{pinError}</span>
            </div>
          )}

          <div>
            <label htmlFor="vault-passcode-input" className="block font-label text-label-md mb-1.5">
              Vault Passcode
            </label>
            <input
              id="vault-passcode-input"
              type="password"
              autoFocus
              required
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Enter passcode"
              className="w-full px-4 py-3 rounded-xl border border-light-outline-variant bg-light-surface-bright font-mono text-lg tracking-[0.35em] text-center"
            />
          </div>

          <button
            type="submit"
            disabled={verifyingPin}
            className="w-full py-3 rounded-xl bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors disabled:opacity-60 cursor-pointer"
          >
            {verifyingPin ? 'Verifying...' : 'Unlock Vault'}
          </button>

          <p className="font-body text-body-sm text-light-on-surface-variant text-center">
            Default initial passcode is <span className="font-mono font-semibold text-light-primary">231217</span>. You can edit or disable this lock inside Vault Security controls once unlocked.
          </p>
        </form>
      </div>
    );
  }

  const activeCount = entries.filter((e) => e.enabled).length;
  const paymentHttpsCount = entries.filter(
    (e) =>
      e.category === 'Payment Gateway' ||
      e.category === 'HTTPS & SSL' ||
      e.category === 'Domain & DNS'
  ).length;
  const aiLicenseCount = entries.filter(
    (e) => e.category === 'AI & LLM Keys' || e.category === 'Business License'
  ).length;

  return (
    <div className="flex flex-col gap-gutter-xl">
      {/* KPI Tiles with Icons */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-lg">
        <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex items-center gap-gutter-md">
          <div className="w-11 h-11 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              vpn_key
            </span>
          </div>
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">
              Total Keys &amp; Licenses
            </p>
            <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
              {entries.length}
            </p>
          </div>
        </div>

        <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex items-center gap-gutter-md">
          <div className="w-11 h-11 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              verified_user
            </span>
          </div>
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">Active / Enabled</p>
            <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
              {activeCount} / {entries.length}
            </p>
          </div>
        </div>

        <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex items-center gap-gutter-md">
          <div className="w-11 h-11 rounded-md bg-info-container text-on-info-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              payments
            </span>
          </div>
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">
              Payment, Domain &amp; HTTPS
            </p>
            <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
              {paymentHttpsCount}
            </p>
          </div>
        </div>

        <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex items-center gap-gutter-md">
          <div className="w-11 h-11 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              auto_awesome
            </span>
          </div>
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">
              AI Services &amp; Licenses
            </p>
            <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
              {aiLicenseCount}
            </p>
          </div>
        </div>
      </section>

      {/* Vault Passcode Security Control Bar */}
      <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              {lockEnabled ? 'enhanced_encryption' : 'lock_open'}
            </span>
          </div>
          <div>
            <h2 className="font-title text-title-md text-light-on-surface">
              Vault Passcode Lock: {lockEnabled ? 'Enabled' : 'Disabled'}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Protected by SHA-256 passcode hash + Owner-only Firestore security rules. Keep live private API secrets paired with server environment variables.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={savingSecurity}
            onClick={() => void handleToggleVaultLock()}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full font-label text-label-sm border transition-colors cursor-pointer ${
              lockEnabled
                ? 'bg-success-container text-on-success-container border-success/30'
                : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant'
            }`}
          >
            <span className="material-symbols-outlined text-base">
              {lockEnabled ? 'toggle_on' : 'toggle_off'}
            </span>
            <span>{lockEnabled ? 'Disable Passcode Lock' : 'Enable Passcode Lock'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPasscodeError(null);
              setPasscodeModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-light-outline-variant bg-light-surface-bright font-label text-label-sm hover:border-light-primary cursor-pointer"
          >
            <span className="material-symbols-outlined text-base">password</span>
            <span>Edit Passcode</span>
          </button>

          {lockEnabled && (
            <button
              type="button"
              onClick={() => setIsUnlocked(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container cursor-pointer"
            >
              <span className="material-symbols-outlined text-base">lock</span>
              <span>Lock Now</span>
            </button>
          )}
        </div>
      </section>

      {/* Main Centralized Keys & Licenses Directory */}
      <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 overflow-hidden">
        <div className="p-gutter-lg border-b border-light-outline-variant/60 bg-light-surface-container-low flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative min-w-[220px] flex-1 max-w-sm">
              <span className="material-symbols-outlined text-base text-light-outline absolute left-3 top-1/2 -translate-y-1/2">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search AI keys, Razorpay, HTTPS, FSSAI..."
                className="w-full pl-9 pr-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
              />
            </div>

            <select
              aria-label="Filter integrations by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'All' | VaultCategory)}
              className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm"
            >
              <option value="All">All Categories</option>
              {VAULT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer"
          >
            <span className="material-symbols-outlined text-base">add_circle</span>
            <span>Add API Key / License</span>
          </button>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="p-10 text-center">
            <span className="material-symbols-outlined text-4xl text-light-outline mb-2">
              vpn_key_off
            </span>
            <p className="font-title text-title-md text-light-on-surface">No matching entries found</p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
              Add a new AI service key, payment gateway, SSL certificate, or license key above.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-light-outline-variant/40">
            {filteredEntries.map((entry) => {
              const meta = CATEGORY_META[entry.category];
              const isShown = Boolean(revealedIds[entry.id]);
              const expiring = isExpiringSoon(entry.expiryDate);

              return (
                <div
                  key={entry.id}
                  className="p-gutter-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-light-surface-bright"
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div
                      className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${meta.badge}`}
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        {meta.icon}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-title text-title-md text-light-on-surface">
                          {entry.shortName}
                        </h3>
                        <span className={`px-2 py-0.5 rounded font-label text-[11px] ${meta.badge}`}>
                          {entry.category}
                        </span>
                        {entry.envVarName && (
                          <span className="px-2 py-0.5 rounded bg-light-surface-container font-mono text-[11px] text-light-primary">
                            {entry.envVarName}
                          </span>
                        )}
                        {entry.expiryDate && (
                          <span
                            className={`px-2 py-0.5 rounded font-mono text-[11px] ${
                              expiring
                                ? 'bg-warning-container text-on-warning-container'
                                : 'bg-light-surface-container-low text-light-on-surface-variant'
                            }`}
                          >
                            Exp: {entry.expiryDate}
                          </span>
                        )}
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                        {entry.description}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <code className="px-2.5 py-1 rounded bg-light-surface-container-low border border-light-outline-variant/50 font-mono text-xs text-light-on-surface">
                          {isShown ? entry.keyReference : maskSecret(entry.keyReference)}
                        </code>
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedIds((prev) => ({ ...prev, [entry.id]: !prev[entry.id] }))
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-light-outline-variant text-label-sm font-label hover:bg-light-surface-container-low cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-sm">
                            {isShown ? 'visibility_off' : 'visibility'}
                          </span>
                          <span>{isShown ? 'Hide' : 'Reveal'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(entry.keyReference);
                            showToast(`Copied ${entry.shortName} reference`);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-light-outline-variant text-label-sm font-label hover:bg-light-surface-container-low cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-sm">content_copy</span>
                          <span>Copy</span>
                        </button>
                        {entry.endpointOrDomain && (
                          <span className="font-mono text-[11px] text-light-on-surface-variant truncate">
                            {entry.endpointOrDomain}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions: Enable/Disable + Edit + Delete */}
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleToggleEntry(entry)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full font-label text-label-sm cursor-pointer ${
                        entry.enabled
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-light-surface-container text-light-on-surface-variant'
                      }`}
                    >
                      <span className="material-symbols-outlined text-base">
                        {entry.enabled ? 'check_circle' : 'pause_circle'}
                      </span>
                      <span>{entry.enabled ? 'Enabled' : 'Disabled'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(entry)}
                      className="p-2 rounded-md border border-light-outline-variant hover:bg-light-surface-container-low cursor-pointer"
                      aria-label={`Edit ${entry.shortName}`}
                    >
                      <span className="material-symbols-outlined text-base">edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDeleteEntry(entry)}
                      className="p-2 rounded-md border border-light-error/40 text-light-error hover:bg-light-error-container/30 cursor-pointer"
                      aria-label={`Delete ${entry.shortName}`}
                    >
                      <span className="material-symbols-outlined text-base">delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Change Vault Passcode Modal */}
      {passcodeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant/60 rounded-xl max-w-md w-full p-gutter-xl shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-light-outline-variant/50">
              <h3 className="font-headline text-headline-md text-light-primary">
                Change Vault Passcode
              </h3>
              <button
                type="button"
                onClick={() => setPasscodeModalOpen(false)}
                className="p-1 rounded hover:bg-light-surface-container-low cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleChangePasscode} className="mt-4 flex flex-col gap-3">
              {passcodeError && (
                <div className="p-2.5 rounded-lg bg-light-error-container text-light-on-error-container text-body-sm">
                  {passcodeError}
                </div>
              )}

              <div>
                <label className="block font-label text-label-sm mb-1">Current Passcode</label>
                <input
                  type="password"
                  required
                  value={currentPinInput}
                  onChange={(e) => setCurrentPinInput(e.target.value)}
                  placeholder="Enter current passcode"
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-sm"
                />
              </div>

              <div>
                <label className="block font-label text-label-sm mb-1">New Passcode</label>
                <input
                  type="password"
                  required
                  value={newPinInput}
                  onChange={(e) => setNewPinInput(e.target.value)}
                  placeholder="Min 4 characters (e.g. 231217)"
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-sm"
                />
              </div>

              <div>
                <label className="block font-label text-label-sm mb-1">Confirm New Passcode</label>
                <input
                  type="password"
                  required
                  value={confirmPinInput}
                  onChange={(e) => setConfirmPinInput(e.target.value)}
                  placeholder="Re-enter new passcode"
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPasscodeModalOpen(false)}
                  className="px-4 py-2 rounded-full border border-light-outline-variant font-label text-label-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSecurity}
                  className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                >
                  {savingSecurity ? 'Updating...' : 'Update Passcode'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Integration Key or License Modal */}
      {entryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant/60 rounded-xl max-w-lg w-full p-gutter-xl shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-light-outline-variant/50">
              <h3 className="font-headline text-headline-md text-light-primary">
                {editingId ? 'Edit API Key / License' : 'Add Third-Party Key or License'}
              </h3>
              <button
                type="button"
                onClick={() => setEntryModalOpen(false)}
                className="p-1 rounded hover:bg-light-surface-container-low cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="mt-4 flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-sm mb-1">Short Name</label>
                  <input
                    type="text"
                    required
                    value={shortName}
                    onChange={(e) => setShortName(e.target.value)}
                    placeholder="e.g. Razorpay Live, Gemini AI"
                    className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-sm mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as VaultCategory)}
                    className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-label text-label-sm"
                  >
                    {VAULT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-label text-label-sm mb-1">Description</label>
                <textarea
                  rows={2}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short description of where this key or license is used..."
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                />
              </div>

              <div>
                <label className="block font-label text-label-sm mb-1">
                  Key / License Number / Secret Reference
                </label>
                <input
                  type="text"
                  required
                  value={keyReference}
                  onChange={(e) => setKeyReference(e.target.value)}
                  placeholder="e.g. FSSAI-12724... or ENV_BOUND:RAZORPAY_KEY_ID"
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-sm mb-1">
                    Server Env Variable (Optional)
                  </label>
                  <input
                    type="text"
                    value={envVarName}
                    onChange={(e) => setEnvVarName(e.target.value)}
                    placeholder="e.g. RAZORPAY_KEY_ID"
                    className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-sm mb-1">
                    Expiry / Renewal Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block font-label text-label-sm mb-1">
                  HTTPS Domain or API Endpoint (Optional)
                </label>
                <input
                  type="text"
                  value={endpointOrDomain}
                  onChange={(e) => setEndpointOrDomain(e.target.value)}
                  placeholder="e.g. https://onemorescoop.in"
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-sm"
                />
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="w-4 h-4 accent-light-primary"
                />
                <span className="font-label text-label-md text-light-on-surface">
                  Enable this integration / license immediately
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEntryModalOpen(false)}
                  className="px-4 py-2 rounded-full border border-light-outline-variant font-label text-label-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEntry}
                  className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container disabled:opacity-60 cursor-pointer"
                >
                  {savingEntry ? 'Saving...' : editingId ? 'Update Entry' : 'Save to Vault'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
