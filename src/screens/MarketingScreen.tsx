import React, { useEffect, useMemo, useState } from 'react';
import { useOms } from '../context/OmsContext';
import {
  buildWhatsAppLink,
  GeneratedBirthdayCard,
  generateUniqueBirthdayCard,
} from '../utils/birthdayCardGenerator';

function getDaysToNextBirthday(birthday?: string): number | null {
  if (!birthday) return null;
  const parts = birthday.split('-');
  if (parts.length !== 3) return null;
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const candidate = new Date(today.getFullYear(), month, day);
  if (candidate < today) {
    candidate.setFullYear(today.getFullYear() + 1);
  }
  return Math.round((candidate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function getCampaignChannelIcon(channel: string): string {
  const lower = channel.toLowerCase();
  if (lower.includes('whatsapp')) return 'chat';
  if (lower.includes('push') || lower.includes('app')) return 'notifications_active';
  if (lower.includes('email') || lower.includes('sms')) return 'mail';
  return 'campaign';
}

export function MarketingScreen() {
  const {
    campaigns,
    toggleCampaignStatus,
    deleteCampaign,
    setIsCampaignModalOpen,
    customers,
    birthdayConfig,
    updateBirthdayConfig,
    birthdayLogs,
    logBirthdayWish,
    showToast,
  } = useOms();

  const [activeTab, setActiveTab] = useState<'campaigns' | 'birthday-whatsapp'>('campaigns');

  // Birthday automation form state
  const [autoEnabled, setAutoEnabled] = useState(birthdayConfig.enabled);
  const [autoSendTime, setAutoSendTime] = useState(birthdayConfig.autoSendTime);
  const [offerCode, setOfferCode] = useState(birthdayConfig.offerCode);
  const [offerText, setOfferText] = useState(birthdayConfig.offerText);
  const [newQuote, setNewQuote] = useState('');

  // Live unique card generator state
  const customersWithBirthday = useMemo(() => {
    return customers
      .map((c) => ({ ...c, daysToBirthday: getDaysToNextBirthday(c.birthday) }))
      .sort((a, b) => (a.daysToBirthday ?? 999) - (b.daysToBirthday ?? 999));
  }, [customers]);

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    customersWithBirthday[0]?.id ?? ''
  );
  const [seedCounter, setSeedCounter] = useState(0);
  const [quoteIdx, setQuoteIdx] = useState(0);
  const [generatedCard, setGeneratedCard] = useState<GeneratedBirthdayCard | null>(null);

  const selectedCustomer = useMemo(
    () => customersWithBirthday.find((c) => c.id === selectedCustomerId) ?? customersWithBirthday[0],
    [customersWithBirthday, selectedCustomerId]
  );

  useEffect(() => {
    if (!selectedCustomer) return;
    const pool = birthdayConfig.quotes.length > 0
      ? birthdayConfig.quotes
      : ['Wishing you a joyful, sweet birthday filled with handcrafted scoops!'];
    const pickedQuote = pool[quoteIdx % pool.length];
    const card = generateUniqueBirthdayCard({
      customerName: selectedCustomer.name,
      quote: pickedQuote,
      offerCode: offerCode || 'BDAYSCOOP25',
      offerText: offerText || '25% OFF your Birthday Cake + 1 Free Scoop!',
      seedOffset: seedCounter + selectedCustomer.name.length,
    });
    setGeneratedCard(card);
  }, [selectedCustomer, seedCounter, quoteIdx, birthdayConfig.quotes, offerCode, offerText]);

  const totalRedemptions = campaigns.reduce((s, c) => s + c.redemptions, 0);
  const totalRevenue = campaigns.reduce((s, c) => s + c.revenueGenerated, 0);
  const todaysBirthdayGuests = customersWithBirthday.filter((c) => c.daysToBirthday === 0);

  const handleSaveBirthdayConfig = (e: React.FormEvent) => {
    e.preventDefault();
    updateBirthdayConfig({
      ...birthdayConfig,
      enabled: autoEnabled,
      autoSendTime,
      offerCode: offerCode.trim().toUpperCase() || 'BDAYSCOOP25',
      offerText: offerText.trim(),
    });
  };

  const handleAddQuote = () => {
    if (!newQuote.trim()) return;
    updateBirthdayConfig({
      ...birthdayConfig,
      quotes: [...birthdayConfig.quotes, newQuote.trim()],
    });
    setNewQuote('');
  };

  const handleRemoveQuote = (idx: number) => {
    if (birthdayConfig.quotes.length <= 1) {
      showToast('Keep at least one birthday quote');
      return;
    }
    updateBirthdayConfig({
      ...birthdayConfig,
      quotes: birthdayConfig.quotes.filter((_, i) => i !== idx),
    });
  };

  const handleRegenerateUniqueCard = () => {
    setSeedCounter((s) => s + 1);
    setQuoteIdx((q) => q + 1);
  };

  const handleDownloadCard = () => {
    if (!generatedCard?.dataUrl || !selectedCustomer) return;
    const link = document.createElement('a');
    link.href = generatedCard.dataUrl;
    link.download = `birthday-card-${selectedCustomer.name.toLowerCase().replace(/\s+/g, '-')}.png`;
    link.click();
    showToast(`Downloaded unique PNG birthday card for ${selectedCustomer.name}`);
  };

  const handleSendWhatsApp = () => {
    if (!generatedCard || !selectedCustomer) return;
    logBirthdayWish({
      customerId: selectedCustomer.id,
      customerName: selectedCustomer.name,
      phone: selectedCustomer.phone,
      quote: generatedCard.quote,
      themeName: generatedCard.theme.name,
      mode: 'WhatsApp Direct',
    });
    const url = buildWhatsAppLink(selectedCustomer.phone, generatedCard.whatsappText);
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
    // Advance seed so next wish is automatically unique
    handleRegenerateUniqueCard();
  };

  const handleRunAutoBatch = () => {
    const eligible = customersWithBirthday.filter(
      (c) => (c.daysToBirthday === 0 || (c.daysToBirthday !== null && c.daysToBirthday <= 3)) && c.whatsappOptIn
    );
    if (eligible.length === 0) {
      showToast('No opted-in birthdays scheduled in the next 3 days');
      return;
    }
    eligible.forEach((guest, idx) => {
      const q = birthdayConfig.quotes[(quoteIdx + idx) % birthdayConfig.quotes.length];
      const card = generateUniqueBirthdayCard({
        customerName: guest.name,
        quote: q,
        offerCode: birthdayConfig.offerCode,
        offerText: birthdayConfig.offerText,
        seedOffset: seedCounter + idx + 7,
      });
      logBirthdayWish({
        customerId: guest.id,
        customerName: guest.name,
        phone: guest.phone,
        quote: card.quote,
        themeName: card.theme.name,
        mode: 'WhatsApp Auto',
      });
    });
    setSeedCounter((s) => s + eligible.length + 1);
    setQuoteIdx((q) => q + eligible.length + 1);
    showToast(`Auto-dispatched ${eligible.length} unique WhatsApp birthday wishes`);
  };

  return (
    <div className="flex flex-col gap-gutter-xl">
      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-lg">
        <article className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex items-start justify-between gap-gutter-md">
          <div>
            <p className="font-label text-label-md text-light-on-surface-variant">Active Campaigns</p>
            <p className="font-display text-headline-lg text-light-on-surface tabular-nums mt-2">
              {campaigns.filter((c) => c.status === 'Active').length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-md bg-light-surface-container-low text-light-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              campaign
            </span>
          </div>
        </article>
        <article className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex items-start justify-between gap-gutter-md">
          <div>
            <p className="font-label text-label-md text-light-on-surface-variant">Offer Redemptions</p>
            <p className="font-display text-headline-lg text-light-secondary tabular-nums mt-2">
              {totalRedemptions.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="w-10 h-10 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              confirmation_number
            </span>
          </div>
        </article>
        <article className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex items-start justify-between gap-gutter-md">
          <div>
            <p className="font-label text-label-md text-light-on-surface-variant">Attributed Revenue</p>
            <p className="font-display text-headline-lg text-success tabular-nums mt-2">
              ₹{totalRevenue.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="w-10 h-10 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              trending_up
            </span>
          </div>
        </article>
        <article className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex items-start justify-between gap-gutter-md">
          <div>
            <p className="font-label text-label-md text-light-on-surface-variant">
              Birthday WhatsApp Auto
            </p>
            <p className="font-display text-headline-lg text-light-primary tabular-nums mt-2">
              {birthdayConfig.enabled ? 'Active' : 'Paused'} · {todaysBirthdayGuests.length} Today
            </p>
          </div>
          <div className="w-10 h-10 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              cake
            </span>
          </div>
        </article>
      </section>

      {/* Segmented Switch */}
      <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-light-surface-container-low">
          <button
            type="button"
            onClick={() => setActiveTab('campaigns')}
            className={`inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'campaigns'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              campaign
            </span>
            <span>Promo Campaigns ({campaigns.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('birthday-whatsapp')}
            className={`inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'birthday-whatsapp'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              chat
            </span>
            <span>Auto Birthday WhatsApp Studio ({birthdayLogs.length} Sent)</span>
          </button>
        </div>

        {activeTab === 'campaigns' ? (
          <button
            type="button"
            onClick={() => setIsCampaignModalOpen(true)}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              add
            </span>
            <span>Create Campaign</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleRunAutoBatch}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-success text-on-success font-label text-label-md hover:opacity-90 cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              send
            </span>
            <span>Run Auto-Wish Batch Now</span>
          </button>
        )}
      </div>

      {/* TAB 1: PROMO CAMPAIGNS */}
      {activeTab === 'campaigns' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
          {campaigns.map((camp) => (
            <article
              key={camp.id}
              className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-gutter-md"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-md bg-light-surface-container-low text-light-primary flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                        {getCampaignChannelIcon(camp.channel)}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="font-label text-label-sm text-light-secondary block">
                        {camp.channel} · {camp.scheduledDate}
                      </span>
                      <h3 className="font-title text-title-lg text-light-on-surface mt-0.5 truncate">
                        {camp.title}
                      </h3>
                    </div>
                  </div>
                  <span
                    className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm shrink-0 ${
                      camp.status === 'Active'
                        ? 'bg-success-container text-on-success-container'
                        : camp.status === 'Scheduled'
                          ? 'bg-info-container text-on-info-container'
                          : 'bg-light-surface-container text-light-on-surface-variant'
                    }`}
                  >
                    {camp.status}
                  </span>
                </div>

                <p className="font-body text-body-md text-light-on-surface-variant mt-2">
                  {camp.discountText}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-gutter-md font-body text-body-sm text-light-on-surface-variant">
                  <span>Audience: {camp.audience}</span>
                  <span>·</span>
                  <span className="font-mono font-semibold text-light-primary">
                    Code: {camp.offerCode}
                  </span>
                </div>
              </div>

              <div className="pt-gutter-md border-t border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-gutter-md">
                <div className="flex items-center gap-gutter-lg font-mono text-body-sm text-light-on-surface tabular-nums">
                  <span>Sent: {camp.sentCount.toLocaleString('en-IN')}</span>
                  <span>Redeemed: {camp.redemptions}</span>
                  <span>Rev: ₹{camp.revenueGenerated.toLocaleString('en-IN')}</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleCampaignStatus(camp.id)}
                    className="px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
                  >
                    {camp.status === 'Active' ? 'Pause' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCampaign(camp.id)}
                    className="px-gutter-md py-gutter-xs rounded-full text-light-error hover:bg-light-error-container/50 font-label text-label-sm cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* TAB 2: AUTO BIRTHDAY WHATSAPP STUDIO */}
      {activeTab === 'birthday-whatsapp' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          {/* Left: Live Unique Birthday Card Generator + WhatsApp Sender */}
          <section className="lg:col-span-7 flex flex-col gap-gutter-lg">
            <article className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      card_giftcard
                    </span>
                  </div>
                  <div>
                    <h2 className="font-title text-title-lg text-light-on-surface">
                      Unique Birthday Greeting Card &amp; WhatsApp Preview
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Every wish generates a fresh artwork palette, unique birthday quote, and personalized offer code
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRegenerateUniqueCard}
                  className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant bg-light-surface-bright font-label text-label-sm text-light-primary hover:bg-light-surface-container-low cursor-pointer"
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    shuffle
                  </span>
                  <span>New Unique Theme &amp; Quote</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-gutter-md">
                <label className="font-label text-label-md text-light-on-surface">
                  Select Customer:
                </label>
                <select
                  value={selectedCustomer?.id ?? ''}
                  onChange={(e) => {
                    setSelectedCustomerId(e.target.value);
                    setSeedCounter((s) => s + 1);
                  }}
                  className="flex-1 min-w-[220px] px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                >
                  {customersWithBirthday.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone}) —{' '}
                      {c.daysToBirthday === 0
                        ? 'Birthday Today!'
                        : c.daysToBirthday !== null
                          ? `In ${c.daysToBirthday} days (${c.birthday})`
                          : 'No birthday saved'}
                    </option>
                  ))}
                </select>
              </div>

              {generatedCard?.dataUrl && (
                <div className="rounded-lg overflow-hidden border border-light-outline-variant/60 bg-light-surface-container-low">
                  <img
                    src={generatedCard.dataUrl}
                    alt={`Unique birthday card for ${selectedCustomer?.name ?? 'guest'}`}
                    className="w-full h-auto block"
                  />
                </div>
              )}

              {generatedCard && (
                <div className="rounded-md bg-light-surface-container-low p-gutter-md flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-sm text-light-secondary">
                      Theme: {generatedCard.theme.name}
                    </span>
                    <span className="font-mono text-label-sm text-light-on-surface-variant">
                      PNG Ready · 900×600px
                    </span>
                  </div>
                  <pre className="font-body text-body-sm text-light-on-surface whitespace-pre-wrap">
                    {generatedCard.whatsappText}
                  </pre>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-gutter-md pt-1">
                <button
                  type="button"
                  onClick={handleSendWhatsApp}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-gutter-sm px-gutter-lg rounded-full bg-success text-on-success font-label text-label-md hover:opacity-90 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    chat
                  </span>
                  <span>Send Birthday Wish on WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCard}
                  className="inline-flex items-center justify-center gap-1.5 py-gutter-sm px-gutter-lg rounded-full border border-light-outline-variant bg-light-surface-bright font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    download
                  </span>
                  <span>Download Unique PNG</span>
                </button>
              </div>
            </article>

            {/* Recent Sent Birthday Wishes Log */}
            <article className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col gap-gutter-md">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-md bg-light-surface-container-low text-light-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    history
                  </span>
                </div>
                <h3 className="font-title text-title-md text-light-on-surface">
                  Birthday Wishes Dispatch Log ({birthdayLogs.length})
                </h3>
              </div>
              <div className="flex flex-col divide-y divide-light-outline-variant/40">
                {birthdayLogs.map((log) => (
                  <div key={log.id} className="py-gutter-sm flex flex-col gap-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label text-label-md text-light-on-surface">
                        {log.customerName}{' '}
                        <span className="font-mono text-body-sm text-light-on-surface-variant">
                          ({log.phone})
                        </span>
                      </span>
                      <span className="font-mono text-label-sm text-success">
                        {log.mode} · {log.sentAt}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant italic">
                      &ldquo;{log.quote}&rdquo; — Theme: {log.themeName}
                    </p>
                  </div>
                ))}
              </div>
            </article>
          </section>

          {/* Right: Automation Rules & Editable Unique Quotes Pool */}
          <section className="lg:col-span-5 flex flex-col gap-gutter-lg">
            <form
              onSubmit={handleSaveBirthdayConfig}
              className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col gap-gutter-md"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    schedule_send
                  </span>
                </div>
                <h3 className="font-title text-title-lg text-light-on-surface">
                  Automatic WhatsApp Birthday Schedule
                </h3>
              </div>

              <label className="flex items-center gap-gutter-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoEnabled}
                  onChange={(e) => setAutoEnabled(e.target.checked)}
                  className="w-4 h-4 accent-light-primary"
                />
                <span className="font-body text-body-md text-light-on-surface">
                  Auto-send daily WhatsApp wishes to customers on their birthday
                </span>
              </label>

              <div className="grid grid-cols-2 gap-gutter-md">
                <div>
                  <label className="block font-label text-label-md mb-1">Daily Send Time</label>
                  <input
                    type="time"
                    value={autoSendTime}
                    onChange={(e) => setAutoSendTime(e.target.value)}
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-mono-md"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-md mb-1">Birthday Offer Code</label>
                  <input
                    type="text"
                    value={offerCode}
                    onChange={(e) => setOfferCode(e.target.value)}
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-mono-md uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="block font-label text-label-md mb-1">Birthday Gift Message</label>
                <textarea
                  rows={2}
                  value={offerText}
                  onChange={(e) => setOfferText(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
              </div>

              <button
                type="submit"
                className="w-full py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer"
              >
                Save Automation Rules
              </button>
            </form>

            {/* Editable Unique Quotes Bank */}
            <article className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col gap-gutter-md">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    format_quote
                  </span>
                </div>
                <div>
                  <h3 className="font-title text-title-md text-light-on-surface">
                    Unique Birthday Quotes Bank ({birthdayConfig.quotes.length})
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Admin can add or delete quotes so every customer receives a fresh, heartfelt wish
                  </p>
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newQuote}
                  onChange={(e) => setNewQuote(e.target.value)}
                  placeholder="Write a new unique birthday quote..."
                  className="flex-1 px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                />
                <button
                  type="button"
                  onClick={handleAddQuote}
                  className="px-gutter-md py-gutter-sm rounded-full bg-light-secondary text-light-on-secondary font-label text-label-sm whitespace-nowrap cursor-pointer"
                >
                  Add Quote
                </button>
              </div>

              <ul className="flex flex-col gap-2 max-h-64 overflow-y-auto pr-1">
                {birthdayConfig.quotes.map((q, idx) => (
                  <li
                    key={`${idx}-${q.slice(0, 12)}`}
                    className="rounded-md bg-light-surface-container-low p-gutter-sm flex items-start justify-between gap-2 text-body-sm text-light-on-surface"
                  >
                    <span>&ldquo;{q}&rdquo;</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveQuote(idx)}
                      aria-label="Remove quote"
                      className="text-light-on-surface-variant hover:text-light-error shrink-0 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        delete
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </article>
          </section>
        </div>
      )}
    </div>
  );
}
