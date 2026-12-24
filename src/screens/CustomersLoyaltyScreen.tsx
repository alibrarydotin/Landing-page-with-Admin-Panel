import React, { useMemo, useRef, useState } from 'react';
import { useOms } from '../context/OmsContext';
import { Customer } from '../types/oms';
import { ImageUrlInputBar } from '../components/common/ImageUrlInputBar';
import { validateAndProcessProductImage } from '../utils/imageUpload';
import {
  calculateLoyaltyDiscountRupees,
  computeRedemptionAllowance,
  resolveLoyaltyRules,
  resolveScoopTier,
  TIER_THRESHOLDS,
} from '../utils/loyaltyRules';

function isBirthdayToday(birthday?: string): boolean {
  if (!birthday) return false;
  const parts = birthday.split('-');
  if (parts.length !== 3) return false;
  const now = new Date();
  return Number(parts[1]) === now.getMonth() + 1 && Number(parts[2]) === now.getDate();
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function CustomersLoyaltyScreen() {
  const {
    customers,
    orders,
    bulkInquiries,
    settings,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    adjustCustomerPoints,
    previewCustomerAsStorefrontUser,
    setActiveModule,
    showToast,
  } = useOms();

  const loyaltyRules = resolveLoyaltyRules(settings);

  const [tierFilter, setTierFilter] = useState<'All' | Customer['tier']>('All');
  const [search, setSearch] = useState('');
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [viewingCustomerId, setViewingCustomerId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [customPointsDelta, setCustomPointsDelta] = useState('20');
  const [editPoints, setEditPoints] = useState('100');

  // Modal fields
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [locality, setLocality] = useState('Hindalco Colony, Renukoot');
  const [birthday, setBirthday] = useState('');
  const [whatsappOptIn, setWhatsappOptIn] = useState(true);
  const [tier, setTier] = useState<Customer['tier']>('Regular');
  const [favoriteItem, setFavoriteItem] = useState('Belgian Dark Truffle');
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(undefined);
  const modalAvatarRef = useRef<HTMLInputElement | null>(null);
  const viewerAvatarRef = useRef<HTMLInputElement | null>(null);

  const viewingCustomer = useMemo(
    () => (viewingCustomerId ? customers.find((c) => c.id === viewingCustomerId) ?? null : null),
    [customers, viewingCustomerId]
  );

  const viewingOrders = useMemo(() => {
    if (!viewingCustomer) return [];
    const norm = (viewingCustomer.phone || '').replace(/[^\d]/g, '');
    return orders.filter(
      (o) =>
        (norm && o.customerPhone && o.customerPhone.replace(/[^\d]/g, '') === norm) ||
        (o.customerName || '').toLowerCase() === (viewingCustomer.name || '').toLowerCase()
    );
  }, [orders, viewingCustomer]);

  const viewingCatering = useMemo(() => {
    if (!viewingCustomer) return [];
    const norm = (viewingCustomer.phone || '').replace(/[^\d]/g, '');
    return bulkInquiries.filter(
      (b) =>
        (norm && (b.contactPhone || '').replace(/[^\d]/g, '') === norm) ||
        (b.contactName || '').toLowerCase() === (viewingCustomer.name || '').toLowerCase()
    );
  }, [bulkInquiries, viewingCustomer]);

  const filtered = useMemo(() => {
    return customers.filter((c) => {
      if (tierFilter !== 'All' && c.tier !== tierFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.locality.toLowerCase().includes(q) ||
          c.favoriteItem.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [customers, tierFilter, search]);

  const totalPoints = customers.reduce((s, c) => s + c.points, 0);
  const goldMembers = customers.filter((c) => c.tier === 'Gold Scoop').length;
  const todaysBirthdays = customers.filter((c) => isBirthdayToday(c.birthday));

  const openAdd = () => {
    setEditingCustomer(null);
    setName('');
    setPhone('+91 ');
    setEmail('');
    setLocality('Hindalco Colony, Renukoot');
    setBirthday('');
    setWhatsappOptIn(true);
    setTier('Regular');
    setFavoriteItem('Belgian Dark Truffle');
    setEditPoints(String(loyaltyRules.welcomeBonusPoints));
    setAvatarUrl(undefined);
    setIsAdding(true);
  };

  const openEdit = (c: Customer) => {
    setEditingCustomer(c);
    setName(c.name);
    setPhone(c.phone);
    setEmail(c.email);
    setLocality(c.locality);
    setBirthday(c.birthday ?? '');
    setWhatsappOptIn(c.whatsappOptIn ?? true);
    setTier(c.tier);
    setFavoriteItem(c.favoriteItem);
    setEditPoints(String(c.points));
    setAvatarUrl(c.avatarUrl);
    setIsAdding(false);
  };

  const handleModalAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await validateAndProcessProductImage(file);
      setAvatarUrl(res.dataUrl);
      showToast(`Profile image confirmed (${res.width}×${res.height}px)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid PNG or JPEG image');
    }
  };

  const handleViewerAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !viewingCustomer) return;
    try {
      const res = await validateAndProcessProductImage(file);
      updateCustomer({ ...viewingCustomer, avatarUrl: res.dataUrl });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid PNG or JPEG image');
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPoints = Math.max(0, Math.round(Number(editPoints) || 0));
    if (isAdding) {
      addCustomer({
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || 'guest@onemorescoop.in',
        locality: locality.trim() || 'Renukoot',
        avatarUrl,
        birthday: birthday || undefined,
        whatsappOptIn,
        tier: tier || resolveScoopTier(0, parsedPoints),
        points: parsedPoints,
        visits: 1,
        lifetimeSpend: 0,
        favoriteItem: favoriteItem.trim() || 'Belgian Dark Truffle',
        lastVisit: 'Just now',
      });
      setIsAdding(false);
    } else if (editingCustomer) {
      updateCustomer({
        ...editingCustomer,
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        locality: locality.trim(),
        avatarUrl,
        birthday: birthday || undefined,
        whatsappOptIn,
        points: parsedPoints,
        tier,
        favoriteItem: favoriteItem.trim(),
      });
      setEditingCustomer(null);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-xl">
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-lg items-stretch">
        <article className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-start justify-between gap-gutter-sm">
            <p className="font-label text-label-md text-light-on-surface-variant">
              Scoop Club Loyalty Members
            </p>
            <div className="w-10 h-10 rounded-md bg-light-surface-container-low text-light-primary border border-light-outline-variant/40 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                groups
              </span>
            </div>
          </div>
          <div>
            <p className="font-display text-headline-lg text-light-on-surface tabular-nums">
              {customers.length}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
              Registered loyalty &amp; storefront guests
            </p>
          </div>
        </article>

        <article className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-start justify-between gap-gutter-sm">
            <p className="font-label text-label-md text-light-on-surface-variant">
              Gold Scoop VIPs
            </p>
            <div className="w-10 h-10 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
              <span
                className="material-symbols-outlined material-symbols-filled text-title-lg"
                aria-hidden="true"
              >
                workspace_premium
              </span>
            </div>
          </div>
          <div>
            <p className="font-display text-headline-lg text-light-primary tabular-nums">
              {goldMembers}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
              Priority VIP tier members
            </p>
          </div>
        </article>

        <article className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-start justify-between gap-gutter-sm">
            <p className="font-label text-label-md text-light-on-surface-variant">
              Today&apos;s Birthdays &amp; Points
            </p>
            <div className="w-10 h-10 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                cake
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-gutter-sm">
            <div>
              <p className="font-display text-headline-lg text-light-secondary tabular-nums leading-tight">
                {todaysBirthdays.length} Today
              </p>
              <p className="font-mono text-body-sm text-light-on-surface-variant tabular-nums mt-1">
                {totalPoints.toLocaleString('en-IN')} total pts
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('marketing')}
              className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-full bg-light-secondary text-light-on-secondary font-label text-label-sm hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                celebration
              </span>
              <span>Birthday Wishes</span>
            </button>
          </div>
        </article>
      </section>

      {/* Active Scoop Club Rules Policy Strip */}
      <div className="rounded-lg bg-[#FFFBF4] border border-light-outline-variant/70 px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-body-sm text-light-on-surface">
          <span className="font-label text-label-md text-light-primary inline-flex items-center gap-1.5">
            <span className="material-symbols-outlined text-body-lg">stars</span>
            Active Scoop Points Rules:
          </span>
          <span className="font-mono text-xs font-semibold tabular-nums">
            Earn +{loyaltyRules.pointsPer100} pts / ₹100
          </span>
          <span aria-hidden="true" className="text-light-outline">·</span>
          <span className="font-mono text-xs font-semibold text-success tabular-nums">
            Redeem {loyaltyRules.redeemPointsPerRupee} pts = ₹1 off (Min {loyaltyRules.effectiveMinRedeemPoints} pts)
          </span>
          <span aria-hidden="true" className="text-light-outline">·</span>
          <span className="text-xs text-light-on-surface-variant tabular-nums">
            Max {loyaltyRules.maxBillRedeemPercent}% of bill · Signup +{loyaltyRules.welcomeBonusPoints} pts · Silver {TIER_THRESHOLDS.SILVER_POINTS} pts / ₹{TIER_THRESHOLDS.SILVER_SPEND.toLocaleString('en-IN')} · Gold {TIER_THRESHOLDS.GOLD_POINTS} pts / ₹{TIER_THRESHOLDS.GOLD_SPEND.toLocaleString('en-IN')}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setActiveModule('settings')}
          className="text-label-sm font-label text-light-primary hover:underline whitespace-nowrap shrink-0 cursor-pointer"
        >
          Configure Rules in Settings →
        </button>
      </div>

      <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-light-surface-container-low">
          {(['All', 'Gold Scoop', 'Silver Cone', 'Regular'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTierFilter(t)}
              className={`px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tierFilter === t
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search guest, phone, locality..."
            className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md w-60 focus:outline-none focus:ring-2 focus:ring-light-primary"
          />
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1 px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              person_add
            </span>
            <span>Add Customer</span>
          </button>
        </div>
      </div>

      <div className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-light-surface-container-low border-b border-light-outline-variant/60">
            <tr>
              <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                Customer &amp; Locality
              </th>
              <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                Birthday &amp; WhatsApp
              </th>
              <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                Tier
              </th>
              <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                Visits &amp; Spend
              </th>
              <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                Scoop Points
              </th>
              <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant/40">
            {filtered.map((cust) => {
              const bdayToday = isBirthdayToday(cust.birthday);
              return (
                <tr key={cust.id} className="hover:bg-light-surface-bright transition-colors">
                  <td className="px-gutter-lg py-gutter-md">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setViewingCustomerId(cust.id)}
                        title={`View ${cust.name}'s account profile`}
                        className="relative w-11 h-11 rounded-full overflow-hidden border border-light-outline-variant bg-light-primary text-light-on-primary flex items-center justify-center font-label text-label-md shrink-0 hover:ring-2 hover:ring-light-secondary transition-all cursor-pointer"
                      >
                        {cust.avatarUrl ? (
                          <img
                            src={cust.avatarUrl}
                            alt={cust.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span>{getInitials(cust.name)}</span>
                        )}
                      </button>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => setViewingCustomerId(cust.id)}
                          className="font-title text-title-md text-light-on-surface hover:text-light-primary text-left cursor-pointer"
                        >
                          {cust.name}
                        </button>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {cust.locality} · <span className="font-mono tabular-nums">{cust.phone}</span>
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-gutter-lg py-gutter-md whitespace-nowrap">
                    <p className="font-mono text-body-sm text-light-on-surface tabular-nums">
                      {cust.birthday ? cust.birthday : 'Not set'}
                      {bdayToday && (
                        <span className="ml-2 font-label text-label-sm text-light-secondary font-semibold">
                          ★ Today!
                        </span>
                      )}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {cust.whatsappOptIn ? 'WhatsApp Auto-Wish On' : 'Opted Out'}
                    </p>
                  </td>
                  <td className="px-gutter-lg py-gutter-md whitespace-nowrap">
                    <span
                      className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm ${
                        cust.tier === 'Gold Scoop'
                          ? 'bg-warning-container text-on-warning-container'
                          : cust.tier === 'Silver Cone'
                            ? 'bg-light-secondary-container text-light-on-secondary-container'
                            : 'bg-light-surface-container text-light-on-surface-variant'
                      }`}
                    >
                      {cust.tier}
                    </span>
                  </td>
                  <td className="px-gutter-lg py-gutter-md font-body text-body-md text-light-on-surface tabular-nums whitespace-nowrap">
                    {cust.visits} visits · ₹{cust.lifetimeSpend.toLocaleString('en-IN')}
                  </td>
                  <td className="px-gutter-lg py-gutter-md font-mono text-title-md text-light-primary tabular-nums whitespace-nowrap">
                    <div>{cust.points} pts</div>
                    <p className="font-body text-[11px] text-light-on-surface-variant tabular-nums">
                      ≈ ₹{calculateLoyaltyDiscountRupees(cust.points, loyaltyRules)} off
                    </p>
                  </td>
                  <td className="px-gutter-lg py-gutter-md text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-gutter-xs">
                      <button
                        type="button"
                        onClick={() => setViewingCustomerId(cust.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm hover:opacity-90 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]">account_circle</span>
                        Profile &amp; Pts
                      </button>
                      <button
                        type="button"
                        onClick={() => adjustCustomerPoints(cust.id, 50)}
                        className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm hover:opacity-90 cursor-pointer tabular-nums"
                      >
                        +50
                      </button>
                      <button
                        type="button"
                        disabled={cust.points < 1}
                        onClick={() => adjustCustomerPoints(cust.id, -Math.min(50, cust.points))}
                        title={
                          cust.points < 50
                            ? `Redeem remaining ${cust.points} pts`
                            : 'Redeem 50 pts'
                        }
                        className="px-2.5 py-1 rounded-full border border-light-outline-variant font-label text-label-sm text-light-on-surface disabled:opacity-40 hover:bg-light-surface-container-low cursor-pointer tabular-nums"
                      >
                        {cust.points > 0 && cust.points < 50 ? `-${cust.points}` : '-50'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(cust)}
                        className="px-2.5 py-1 rounded-full border border-light-outline-variant font-label text-label-sm text-light-primary hover:bg-light-surface-container-low cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ADMIN USER ACCOUNT PROFILE VIEWER MODAL */}
      {viewingCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/45"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-xl overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant/60 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-md">badge</span>
                </div>
                <div>
                  <h2 className="font-headline text-headline-md text-light-on-surface">
                    User Account Profile
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Full member profile image, Scoop Club stats, orders &amp; catering history
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingCustomerId(null)}
                aria-label="Close profile viewer"
                className="p-1.5 rounded-md hover:bg-light-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="p-gutter-xl overflow-y-auto flex flex-col gap-gutter-lg">
              {/* Large Profile Photo & Core Identity */}
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-light-outline-variant/40">
                <div className="flex items-center gap-4">
                  <input
                    ref={viewerAvatarRef}
                    type="file"
                    accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                    onChange={handleViewerAvatarUpload}
                    className="hidden"
                  />
                  <div className="relative shrink-0">
                    <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-light-secondary bg-light-primary text-light-on-primary flex items-center justify-center font-headline text-headline-lg shadow-sm">
                      {viewingCustomer.avatarUrl ? (
                        <img
                          src={viewingCustomer.avatarUrl}
                          alt={viewingCustomer.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{getInitials(viewingCustomer.name)}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => viewerAvatarRef.current?.click()}
                      title="Upload or replace user profile image"
                      className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-light-secondary text-light-on-secondary flex items-center justify-center shadow border-2 border-white cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">photo_camera</span>
                    </button>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                        {viewingCustomer.tier}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-mono text-label-sm font-semibold">
                        {viewingCustomer.points} pts
                      </span>
                    </div>
                    <h3 className="font-headline text-headline-md text-light-on-surface mt-1">
                      {viewingCustomer.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <button
                        type="button"
                        onClick={() => viewerAvatarRef.current?.click()}
                        className="inline-flex items-center gap-1 font-label text-label-sm text-light-primary hover:underline cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[14px]">upload</span>
                        {viewingCustomer.avatarUrl ? 'Re-upload Photo' : 'Upload Profile Photo'}
                      </button>
                      {viewingCustomer.avatarUrl && (
                        <button
                          type="button"
                          onClick={() => updateCustomer({ ...viewingCustomer, avatarUrl: undefined })}
                          className="font-label text-label-sm text-light-error hover:underline cursor-pointer"
                        >
                          Remove Photo
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                      Recommended: 400×400 px (1:1) PNG/JPEG
                    </p>
                    <ImageUrlInputBar
                      compact
                      className="mt-2 max-w-sm"
                      placeholder="Or paste avatar URL (Cloudinary / R2 / ImageKit)..."
                      initialValue={
                        viewingCustomer.avatarUrl && !viewingCustomer.avatarUrl.startsWith('data:')
                          ? viewingCustomer.avatarUrl
                          : ''
                      }
                      onApply={(url, provider) => {
                        updateCustomer({ ...viewingCustomer, avatarUrl: url });
                        showToast(`Profile photo URL saved (${provider})`);
                      }}
                      onError={(msg) => showToast(msg)}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewingCustomer;
                      setViewingCustomerId(null);
                      previewCustomerAsStorefrontUser(target);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-secondary text-light-on-secondary font-label text-label-sm hover:opacity-90 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-body-lg">web</span>
                    <span>View on Landing Page</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewingCustomer;
                      setViewingCustomerId(null);
                      openEdit(target);
                    }}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full border border-light-outline-variant font-label text-label-sm text-light-primary hover:bg-light-surface-container-low cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-body-md">edit</span>
                    <span>Edit Details</span>
                  </button>
                </div>
              </div>

              {/* Icon-Badged Profile Tiles */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/50 p-3 flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-title-md text-light-primary">
                    chat
                  </span>
                  <div className="min-w-0">
                    <p className="text-label-sm text-light-on-surface-variant">WhatsApp Phone</p>
                    <p className="font-mono text-body-sm font-semibold truncate">
                      {viewingCustomer.phone}
                    </p>
                  </div>
                </div>
                <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/50 p-3 flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-title-md text-light-secondary">
                    cake
                  </span>
                  <div className="min-w-0">
                    <p className="text-label-sm text-light-on-surface-variant">Birthday</p>
                    <p className="font-mono text-body-sm font-semibold truncate">
                      {viewingCustomer.birthday || 'Not set'}
                    </p>
                  </div>
                </div>
                <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/50 p-3 flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-title-md text-info">mail</span>
                  <div className="min-w-0">
                    <p className="text-label-sm text-light-on-surface-variant">Email</p>
                    <p className="font-body text-body-sm font-semibold truncate">
                      {viewingCustomer.email}
                    </p>
                  </div>
                </div>
                <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/50 p-3 flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-title-md text-success">
                    location_on
                  </span>
                  <div className="min-w-0">
                    <p className="text-label-sm text-light-on-surface-variant">Locality</p>
                    <p className="font-body text-body-sm font-semibold truncate">
                      {viewingCustomer.locality}
                    </p>
                  </div>
                </div>
                <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/50 p-3 flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-title-md text-warning">
                    icecream
                  </span>
                  <div className="min-w-0">
                    <p className="text-label-sm text-light-on-surface-variant">Favorite Item</p>
                    <p className="font-body text-body-sm font-semibold truncate">
                      {viewingCustomer.favoriteItem}
                    </p>
                  </div>
                </div>
                <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/50 p-3 flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-title-md text-light-primary">
                    payments
                  </span>
                  <div className="min-w-0">
                    <p className="text-label-sm text-light-on-surface-variant">Visits &amp; Spend</p>
                    <p className="font-mono text-body-sm font-semibold truncate">
                      {viewingCustomer.visits} visits · ₹
                      {viewingCustomer.lifetimeSpend.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              </div>

              {/* Admin Custom Points Wallet & Redemption Control */}
              {(() => {
                const allowance = computeRedemptionAllowance(
                  viewingCustomer.points,
                  100000,
                  loyaltyRules
                );
                const parsedDelta = Math.max(1, Math.floor(Number(customPointsDelta) || 0));
                return (
                  <div className="rounded-lg bg-[#FFFBF4] border border-light-outline-variant/70 p-4 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-label text-label-md text-light-on-surface flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-body-lg text-success">
                            loyalty
                          </span>
                          Scoop Points Wallet Control
                        </p>
                        <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5 tabular-nums">
                          Balance: <span className="font-mono font-bold text-light-primary">{viewingCustomer.points} pts</span>
                          {allowance.usableBalancePoints > 0
                            ? ` · ${allowance.usableBalancePoints} pts usable = ₹${allowance.walletRupeeValue} off`
                            : ' · Below minimum redeem threshold'}
                          {allowance.remainderFromWallet > 0
                            ? ` (${allowance.remainderFromWallet} pt stays)`
                            : ''}
                        </p>
                      </div>
                      {allowance.usableBalancePoints >= loyaltyRules.effectiveMinRedeemPoints && (
                        <button
                          type="button"
                          onClick={() =>
                            adjustCustomerPoints(
                              viewingCustomer.id,
                              -allowance.usableBalancePoints
                            )
                          }
                          className="px-3.5 py-1.5 rounded-full bg-success text-on-success font-label text-label-sm hover:opacity-90 cursor-pointer whitespace-nowrap tabular-nums"
                        >
                          Redeem Max ({allowance.usableBalancePoints} pts = ₹{allowance.walletRupeeValue})
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-light-outline-variant/40">
                      <label className="text-label-sm text-light-on-surface-variant font-label">
                        Custom pts:
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        value={customPointsDelta}
                        onChange={(e) => setCustomPointsDelta(e.target.value)}
                        className="w-24 px-2.5 py-1 rounded-md border border-light-outline-variant bg-white font-mono text-body-sm tabular-nums"
                      />
                      <button
                        type="button"
                        disabled={!parsedDelta}
                        onClick={() => adjustCustomerPoints(viewingCustomer.id, parsedDelta)}
                        className="px-3 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm hover:opacity-90 disabled:opacity-40 cursor-pointer tabular-nums"
                      >
                        +{parsedDelta} Add
                      </button>
                      <button
                        type="button"
                        disabled={!parsedDelta || viewingCustomer.points < 1}
                        onClick={() =>
                          adjustCustomerPoints(
                            viewingCustomer.id,
                            -Math.min(parsedDelta, viewingCustomer.points)
                          )
                        }
                        className="px-3 py-1 rounded-full border border-light-outline-variant bg-white text-light-error font-label text-label-sm hover:bg-light-surface-container-low disabled:opacity-40 cursor-pointer tabular-nums"
                      >
                        −{Math.min(parsedDelta, viewingCustomer.points)} Deduct
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Orders & Catering Activity */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <div className="rounded-md border border-light-outline-variant/60 p-3 flex flex-col gap-1.5">
                  <p className="font-label text-label-md text-light-on-surface flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-body-lg text-light-primary">
                      receipt_long
                    </span>
                    Recent Orders ({viewingOrders.length})
                  </p>
                  {viewingOrders.length > 0 ? (
                    viewingOrders.slice(0, 4).map((o) => (
                      <div
                        key={o.id}
                        className="text-body-sm flex items-center justify-between gap-2 py-1 border-t border-light-outline-variant/30"
                      >
                        <span className="truncate">{o.itemsSummary}</span>
                        <span className="font-mono font-semibold shrink-0">₹{o.total}</span>
                      </div>
                    ))
                  ) : (
                    <p className="text-body-sm text-light-on-surface-variant">
                      No direct orders recorded yet.
                    </p>
                  )}
                </div>

                <div className="rounded-md border border-light-outline-variant/60 p-3 flex flex-col gap-1.5">
                  <p className="font-label text-label-md text-light-on-surface flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-body-lg text-light-secondary">
                      celebration
                    </span>
                    Catering Inquiries ({viewingCatering.length})
                  </p>
                  {viewingCatering.length > 0 ? (
                    viewingCatering.slice(0, 4).map((b) => (
                      <div
                        key={b.id}
                        className="text-body-sm flex items-center justify-between gap-2 py-1 border-t border-light-outline-variant/30"
                      >
                        <span className="truncate">
                          {b.eventType} ({b.eventDate})
                        </span>
                        <span className="font-mono text-label-sm font-semibold shrink-0">
                          {b.status}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-body-sm text-light-on-surface-variant">
                      No catering requests yet.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Customer Modal */}
      {(isAdding || editingCustomer) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/40"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md max-h-[90vh] flex flex-col rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-xl overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant/60 flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                {isAdding ? 'Add Customer Member' : 'Edit Customer Profile'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setIsAdding(false);
                  setEditingCustomer(null);
                }}
                aria-label="Close modal"
                className="p-1.5 rounded-md hover:bg-light-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSave} className="p-gutter-xl flex flex-col gap-gutter-md overflow-y-auto">
              {/* Profile Photo Upload with Confirmation & Size Note */}
              <div className="flex items-center gap-3 p-2.5 rounded-md bg-light-surface-container-low border border-light-outline-variant/60">
                <input
                  ref={modalAvatarRef}
                  type="file"
                  accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                  onChange={handleModalAvatarUpload}
                  className="hidden"
                />
                <div className="w-14 h-14 rounded-full overflow-hidden border border-light-outline-variant bg-light-primary text-light-on-primary flex items-center justify-center font-label text-title-md shrink-0">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="Profile preview" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  ) : (
                    <span>{name ? getInitials(name) : <span className="material-symbols-outlined">person</span>}</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => modalAvatarRef.current?.click()}
                      className="px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer"
                    >
                      {avatarUrl ? 'Re-upload Photo' : 'Upload Profile Photo'}
                    </button>
                    {avatarUrl && (
                      <button
                        type="button"
                        onClick={() => setAvatarUrl(undefined)}
                        className="font-label text-label-sm text-light-error hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <p className="text-[10px] text-light-on-surface-variant mt-1">
                    Recommended: 400×400 px (1:1) PNG/JPEG · Max 10 MB
                  </p>
                  <ImageUrlInputBar
                    compact
                    className="mt-2"
                    placeholder="Or paste image URL (Cloudinary / R2 / ImageKit)..."
                    initialValue={avatarUrl && !avatarUrl.startsWith('data:') ? avatarUrl : ''}
                    onApply={(url, provider) => {
                      setAvatarUrl(url);
                      showToast(`Profile photo URL ready (${provider})`);
                    }}
                    onError={(msg) => showToast(msg)}
                  />
                </div>
              </div>

              <div>
                <label className="block font-label text-label-md mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
              </div>
              <div className="grid grid-cols-2 gap-gutter-md">
                <div>
                  <label className="block font-label text-label-md mb-1">WhatsApp Phone</label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-md mb-1">Date of Birth</label>
                  <input
                    type="date"
                    value={birthday}
                    onChange={(e) => setBirthday(e.target.value)}
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block font-label text-label-md mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
              </div>
              <div>
                <label className="block font-label text-label-md mb-1">Locality</label>
                <input
                  type="text"
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
              </div>
              <div className="grid grid-cols-2 gap-gutter-md">
                <div>
                  <label className="block font-label text-label-md mb-1">Loyalty Tier</label>
                  <select
                    value={tier}
                    onChange={(e) => setTier(e.target.value as Customer['tier'])}
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                  >
                    <option value="Gold Scoop">Gold Scoop</option>
                    <option value="Silver Cone">Silver Cone</option>
                    <option value="Regular">Regular</option>
                  </select>
                </div>
                <div>
                  <label className="block font-label text-label-md mb-1">Scoop Points</label>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    value={editPoints}
                    onChange={(e) => setEditPoints(e.target.value)}
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block font-label text-label-md mb-1">Favorite Treat</label>
                <input
                  type="text"
                  value={favoriteItem}
                  onChange={(e) => setFavoriteItem(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={whatsappOptIn}
                  onChange={(e) => setWhatsappOptIn(e.target.checked)}
                  className="w-4 h-4 accent-light-primary"
                />
                <span className="font-body text-body-sm text-light-on-surface">
                  Enable Automatic WhatsApp Birthday Wishing with unique card &amp; quote
                </span>
              </label>

              <div className="flex items-center justify-between pt-2 border-t border-light-outline-variant/40">
                <div>
                  {editingCustomer && (
                    <button
                      type="button"
                      onClick={() => {
                        deleteCustomer(editingCustomer.id);
                        setEditingCustomer(null);
                      }}
                      className="text-light-error font-label text-label-sm hover:underline cursor-pointer"
                    >
                      Delete Customer
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAdding(false);
                      setEditingCustomer(null);
                    }}
                    className="px-4 py-2 font-label text-label-md cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
