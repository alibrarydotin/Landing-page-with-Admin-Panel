import React, { useEffect, useMemo, useState } from 'react';
import { useOms } from '../context/OmsContext';
import {
  BIRTHDAY_CARD_THEMES,
  GeneratedBirthdayCard,
  buildWhatsAppLink,
  generateLuxuryBirthdayCardAsync,
  generateUniqueBirthdayCard,
} from '../utils/birthdayCardGenerator';
import { OccasionalFestivalBannerStudio } from '../components/admin/OccasionalFestivalBannerStudio';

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

function formatBirthdayCountdown(days: number | null, birthday?: string): string {
  if (days === 0) return 'Birthday Today';
  if (days === 1) return 'Tomorrow';
  if (days !== null && days <= 30) return `In ${days} days`;
  if (birthday) return birthday;
  return 'Date not set';
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getCampaignChannelIcon(channel: string): string {
  const lower = channel.toLowerCase();
  if (lower.includes('whatsapp')) return 'chat';
  if (lower.includes('push') || lower.includes('app')) return 'notifications_active';
  if (lower.includes('email') || lower.includes('sms')) return 'mail';
  return 'campaign';
}

function dataUrlToPngBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: 'image/png' });
}

function slugifyGuestName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'guest'
  );
}

async function copyTextSafely(text: string): Promise<boolean> {
  if (!text) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below handles expired gesture activation after async canvas rendering
    }
  }
  if (typeof document === 'undefined') return false;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('aria-hidden', 'true');
  textarea.style.position = 'fixed';
  textarea.style.top = '-9999px';
  textarea.style.left = '-9999px';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  try {
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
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

  const [activeTab, setActiveTab] = useState<
    'birthday-whatsapp' | 'campaigns' | 'festival-banners'
  >('birthday-whatsapp');

  // Birthday automation form state
  const [autoEnabled, setAutoEnabled] = useState(birthdayConfig.enabled);
  const [autoSendTime, setAutoSendTime] = useState(birthdayConfig.autoSendTime);
  const [offerCode, setOfferCode] = useState(birthdayConfig.offerCode);
  const [offerText, setOfferText] = useState(birthdayConfig.offerText);
  const [newQuote, setNewQuote] = useState('');

  // Keep local automation controls synced if external config updates
  useEffect(() => {
    setAutoEnabled(birthdayConfig.enabled);
    setAutoSendTime(birthdayConfig.autoSendTime);
    setOfferCode(birthdayConfig.offerCode);
    setOfferText(birthdayConfig.offerText);
  }, [birthdayConfig]);

  // Sorted customer list by upcoming birthday
  const customersWithBirthday = useMemo(() => {
    return customers
      .map((c) => ({ ...c, daysToBirthday: getDaysToNextBirthday(c.birthday) }))
      .sort((a, b) => (a.daysToBirthday ?? 999) - (b.daysToBirthday ?? 999));
  }, [customers]);

  const upcomingSpotlight = useMemo(
    () => customersWithBirthday.slice(0, 4),
    [customersWithBirthday]
  );

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    customersWithBirthday[0]?.id ?? ''
  );
  const [selectedThemeId, setSelectedThemeId] = useState<string>(BIRTHDAY_CARD_THEMES[0].id);
  const [seedCounter, setSeedCounter] = useState(0);
  const [quoteIdx, setQuoteIdx] = useState(0);
  const [includeGuestPhoto, setIncludeGuestPhoto] = useState(true);
  const [isFullscreenPreview, setIsFullscreenPreview] = useState(false);
  const [generatedCard, setGeneratedCard] = useState<GeneratedBirthdayCard | null>(null);
  const [isSendingWhatsApp, setIsSendingWhatsApp] = useState(false);
  const [shareBannerMessage, setShareBannerMessage] = useState<string | null>(null);

  const selectedCustomer = useMemo(
    () => customersWithBirthday.find((c) => c.id === selectedCustomerId) ?? customersWithBirthday[0],
    [customersWithBirthday, selectedCustomerId]
  );

  const activeQuotePool = useMemo(
    () =>
      birthdayConfig.quotes.length > 0
        ? birthdayConfig.quotes
        : ['Wishing you a royal celebration filled with handcrafted scoops, warm waffles, and timeless joy.'],
    [birthdayConfig.quotes]
  );

  const activeQuoteIndex = quoteIdx % activeQuotePool.length;
  const activeQuote = activeQuotePool[activeQuoteIndex];

  // Instant synchronous preview followed by font-ready & portrait-aware HD render
  useEffect(() => {
    if (!selectedCustomer) return;
    let cancelled = false;

    const params = {
      customerName: selectedCustomer.name,
      quote: activeQuote,
      offerCode: offerCode.trim() || 'BDAYSCOOP25',
      offerText: offerText.trim() || '25% OFF your Birthday Cake + 1 Complimentary Artisanal Gelato Scoop!',
      seedOffset: seedCounter + selectedCustomer.name.length,
      themeId: selectedThemeId,
    };

    // Immediate zero-latency draw
    setGeneratedCard(generateUniqueBirthdayCard(params));

    // Upgrade seamlessly once web fonts + optional guest portrait load
    generateLuxuryBirthdayCardAsync({
      ...params,
      customerAvatarUrl: selectedCustomer.avatarUrl,
      includeAvatar: includeGuestPhoto,
    }).then((hdCard) => {
      if (!cancelled) {
        setGeneratedCard(hdCard);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    selectedCustomer,
    activeQuote,
    offerCode,
    offerText,
    seedCounter,
    selectedThemeId,
    includeGuestPhoto,
  ]);

  const totalRedemptions = campaigns.reduce((s, c) => s + c.redemptions, 0);
  const totalRevenue = campaigns.reduce((s, c) => s + c.revenueGenerated, 0);
  const todaysBirthdayGuests = customersWithBirthday.filter((c) => c.daysToBirthday === 0);

  const customerAvatarLookup = useMemo(() => {
    const map = new Map<string, string>();
    customers.forEach((c) => {
      if (c.avatarUrl) {
        map.set(c.id, c.avatarUrl);
      }
    });
    return map;
  }, [customers]);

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
    const trimmed = newQuote.trim();
    if (!trimmed) return;
    const nextQuotes = [...birthdayConfig.quotes, trimmed];
    updateBirthdayConfig({
      ...birthdayConfig,
      quotes: nextQuotes,
    });
    setQuoteIdx(nextQuotes.length - 1);
    setNewQuote('');
  };

  const handleRemoveQuote = (idx: number) => {
    if (birthdayConfig.quotes.length <= 1) {
      showToast('Keep at least one birthday blessing in the bank');
      return;
    }
    updateBirthdayConfig({
      ...birthdayConfig,
      quotes: birthdayConfig.quotes.filter((_, i) => i !== idx),
    });
    if (activeQuoteIndex >= birthdayConfig.quotes.length - 1) {
      setQuoteIdx(0);
    }
  };

  const handleShuffleMagic = () => {
    const currentThemeIdx = BIRTHDAY_CARD_THEMES.findIndex((t) => t.id === selectedThemeId);
    const nextTheme = BIRTHDAY_CARD_THEMES[(currentThemeIdx + 1) % BIRTHDAY_CARD_THEMES.length];
    setSelectedThemeId(nextTheme.id);
    setSeedCounter((s) => s + 1);
    setQuoteIdx((q) => q + 1);
  };

  const handleDownloadCard = () => {
    if (!generatedCard?.dataUrl || !selectedCustomer) return;
    const link = document.createElement('a');
    link.href = generatedCard.dataUrl;
    link.download = `one-more-scoop-birthday-${selectedCustomer.name.toLowerCase().replace(/\s+/g, '-')}.png`;
    link.click();
    showToast(`Downloaded HD luxury greeting card for ${selectedCustomer.name}`);
  };

  const handleCopyWhatsAppText = async () => {
    if (!generatedCard?.whatsappText) return;
    const copied = await copyTextSafely(generatedCard.whatsappText);
    if (copied) {
      showToast('WhatsApp birthday message copied to clipboard');
    } else {
      showToast('Unable to copy automatically — select text to copy');
    }
  };

  const handleSendWhatsApp = async () => {
    if (!selectedCustomer || isSendingWhatsApp) return;
    setIsSendingWhatsApp(true);
    setShareBannerMessage(null);

    try {
      // Step A: Render the exact 1400×940 HD PNG used by "Download HD PNG"
      const hdCard = await generateLuxuryBirthdayCardAsync({
        customerName: selectedCustomer.name,
        quote: activeQuote,
        offerCode: offerCode.trim() || 'BDAYSCOOP25',
        offerText:
          offerText.trim() ||
          '25% OFF your Birthday Cake + 1 Complimentary Artisanal Gelato Scoop!',
        seedOffset: seedCounter + selectedCustomer.name.length,
        themeId: selectedThemeId,
        customerAvatarUrl: selectedCustomer.avatarUrl,
        includeAvatar: includeGuestPhoto,
      });

      setGeneratedCard(hdCard);

      const pngBlob = dataUrlToPngBlob(hdCard.dataUrl);
      const filename = `${slugifyGuestName(selectedCustomer.name)}-birthday-card.png`;
      const pngFile = new File([pngBlob], filename, { type: 'image/png' });

      // Strict mobile UA detection — never use navigator.maxTouchPoints > 1
      // (which misclassifies Windows touchscreen laptops as phones).
      const isMobileUA =
        typeof navigator !== 'undefined' &&
        /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
          navigator.userAgent
        );

      const canNativeShareFile =
        isMobileUA &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [pngFile] });

      // Step B: Mobile Android/iOS native single-bubble share
      if (canNativeShareFile) {
        try {
          // Strictly pass ONLY { files, text } — no title or url alongside files
          await navigator.share({
            files: [pngFile],
            text: hdCard.whatsappText,
          });
          logBirthdayWish({
            customerId: selectedCustomer.id,
            customerName: selectedCustomer.name,
            phone: selectedCustomer.phone,
            quote: hdCard.quote,
            themeName: hdCard.theme.name,
            mode: 'WhatsApp Direct',
            deliveryFormat: 'PNG + Text Shared',
          });
          const msg = `HD Birthday Card PNG + greeting shared for ${selectedCustomer.name}!`;
          setShareBannerMessage(msg);
          showToast(msg);
          handleShuffleMagic();
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
          // Fall through cleanly to Step C
        }
      }

      // Step C: Desktop PC & Universal Fallback
      // 1. Trigger immediate HD PNG download via Blob Object URL
      const blobUrl = URL.createObjectURL(pngBlob);
      const dl = document.createElement('a');
      dl.href = blobUrl;
      dl.download = filename;
      document.body.appendChild(dl);
      dl.click();
      dl.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);

      // 2. Copy greeting text safely (with textarea + execCommand fallback)
      const captionCopied = await copyTextSafely(hdCard.whatsappText);

      // 3. Open plain wa.me/{cleanPhone} without ?text= so Windows/Mac WhatsApp won't split messages
      const digits = selectedCustomer.phone.replace(/[^\d]/g, '');
      const cleanPhone = digits.length === 10 ? `91${digits}` : digits;
      const waUrl = `https://wa.me/${cleanPhone}`;
      const openedWin = window.open(waUrl, '_blank', 'noopener,noreferrer');

      // 4. Log dispatch in the Birthday Wishes Dispatch Ledger
      logBirthdayWish({
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.name,
        phone: selectedCustomer.phone,
        quote: hdCard.quote,
        themeName: hdCard.theme.name,
        mode: 'WhatsApp Direct',
        deliveryFormat: 'PNG + Text Shared',
      });

      const baseMsg = captionCopied
        ? "PNG Downloaded & Greeting Text Copied! Attach the PNG in WhatsApp and press Ctrl+V in 'Add a caption' to send together"
        : "PNG Downloaded! Click 'Copy Text Again' and press Ctrl+V in WhatsApp's 'Add a caption' to send together";
      const bannerMsg = openedWin
        ? baseMsg
        : `${baseMsg} (If WhatsApp didn't open automatically, use the link below.)`;
      setShareBannerMessage(bannerMsg);
      showToast(bannerMsg);
    } catch {
      const fallbackMsg =
        'Could not finish preparing the HD PNG card — please try again or use Open WhatsApp with Text Only below.';
      setShareBannerMessage(fallbackMsg);
      showToast(fallbackMsg);
    } finally {
      setIsSendingWhatsApp(false);
    }
  };

  const handleRunAutoBatch = () => {
    const eligible = customersWithBirthday.filter(
      (c) =>
        (c.daysToBirthday === 0 || (c.daysToBirthday !== null && c.daysToBirthday <= 3)) &&
        c.whatsappOptIn
    );
    if (eligible.length === 0) {
      showToast('No opted-in birthdays scheduled in the next 3 days');
      return;
    }
    eligible.forEach((guest, idx) => {
      const q = activeQuotePool[(quoteIdx + idx) % activeQuotePool.length];
      const theme = BIRTHDAY_CARD_THEMES[(seedCounter + idx) % BIRTHDAY_CARD_THEMES.length];
      const card = generateUniqueBirthdayCard({
        customerName: guest.name,
        quote: q,
        offerCode: birthdayConfig.offerCode,
        offerText: birthdayConfig.offerText,
        seedOffset: seedCounter + idx + 7,
        themeId: theme.id,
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
    showToast(`Auto-dispatched ${eligible.length} luxury WhatsApp birthday greetings`);
  };

  return (
    <div className="flex flex-col gap-gutter-xl">
      {/* Top KPI Ledger */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-lg">
        <article className="rounded-lg bg-[#FFFDF9] p-gutter-xl border border-[#E5D7CA] flex items-start justify-between gap-gutter-md">
          <div>
            <p className="font-label text-label-md text-light-on-surface-variant">
              Auto Birthday Concierge
            </p>
            <p className="font-display text-headline-lg text-[#411902] tabular-nums mt-2">
              {birthdayConfig.enabled ? 'Active' : 'Paused'}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1 tabular-nums">
              {todaysBirthdayGuests.length} birthday today · {birthdayConfig.autoSendTime} daily
            </p>
          </div>
          <div className="w-10 h-10 rounded-[10px] bg-[#2D1105] text-[#F2C978] flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              cake
            </span>
          </div>
        </article>

        <article className="rounded-lg bg-[#FFFDF9] p-gutter-xl border border-[#E5D7CA] flex items-start justify-between gap-gutter-md">
          <div>
            <p className="font-label text-label-md text-light-on-surface-variant">
              Active Campaigns
            </p>
            <p className="font-display text-headline-lg text-light-on-surface tabular-nums mt-2">
              {campaigns.filter((c) => c.status === 'Active').length}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1 tabular-nums">
              {campaigns.length} total campaigns configured
            </p>
          </div>
          <div className="w-10 h-10 rounded-[10px] bg-[#F7EDE2] text-[#411902] flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              campaign
            </span>
          </div>
        </article>

        <article className="rounded-lg bg-[#FFFDF9] p-gutter-xl border border-[#E5D7CA] flex items-start justify-between gap-gutter-md">
          <div>
            <p className="font-label text-label-md text-light-on-surface-variant">
              Offer Redemptions
            </p>
            <p className="font-display text-headline-lg text-[#A5374F] tabular-nums mt-2">
              {totalRedemptions.toLocaleString('en-IN')}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1 tabular-nums">
              {birthdayLogs.length} birthday wishes sent
            </p>
          </div>
          <div className="w-10 h-10 rounded-[10px] bg-[#FDE8EC] text-[#A5374F] flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              confirmation_number
            </span>
          </div>
        </article>

        <article className="rounded-lg bg-[#FFFDF9] p-gutter-xl border border-[#E5D7CA] flex items-start justify-between gap-gutter-md">
          <div>
            <p className="font-label text-label-md text-light-on-surface-variant">
              Attributed Revenue
            </p>
            <p className="font-display text-headline-lg text-[#1E6B43] tabular-nums mt-2">
              ₹{totalRevenue.toLocaleString('en-IN')}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
              Tracked across parlour &amp; WhatsApp
            </p>
          </div>
          <div className="w-10 h-10 rounded-[10px] bg-[#E3F5EB] text-[#1E6B43] flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              trending_up
            </span>
          </div>
        </article>
      </section>

      {/* Mode Switcher Toolbar */}
      <div className="rounded-lg bg-[#FFFDF9] p-gutter-lg border border-[#E5D7CA] flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-[12px] bg-[#F5ECE2]">
          <button
            type="button"
            onClick={() => setActiveTab('birthday-whatsapp')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-[9px] font-label text-label-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'birthday-whatsapp'
                ? 'bg-[#2C1005] text-[#FCE6B8] shadow-sm'
                : 'text-[#5C463B] hover:text-[#2C1005]'
            }`}
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              card_giftcard
            </span>
            <span>Auto Birthday WhatsApp Studio ({birthdayLogs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('campaigns')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-[9px] font-label text-label-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'campaigns'
                ? 'bg-[#2C1005] text-[#FCE6B8] shadow-sm'
                : 'text-[#5C463B] hover:text-[#2C1005]'
            }`}
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              campaign
            </span>
            <span>Promo Campaigns ({campaigns.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('festival-banners')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-[9px] font-label text-label-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'festival-banners'
                ? 'bg-[#2C1005] text-[#FCE6B8] shadow-sm'
                : 'text-[#5C463B] hover:text-[#2C1005]'
            }`}
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              celebration
            </span>
            <span>Occasional &amp; Festival Banners</span>
          </button>
        </div>

        {activeTab === 'birthday-whatsapp' && (
          <button
            type="button"
            onClick={handleRunAutoBatch}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[#1E6B43] text-white font-label text-label-md hover:bg-[#185937] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              send
            </span>
            <span>Run Auto-Wish Batch Now</span>
          </button>
        )}
        {activeTab === 'campaigns' && (
          <button
            type="button"
            onClick={() => setIsCampaignModalOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[#411902] text-white font-label text-label-md hover:bg-[#5C2E14] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              add
            </span>
            <span>Create Campaign</span>
          </button>
        )}
      </div>

      {/* TAB 3: OCCASIONAL & FESTIVAL BANNER STUDIO */}
      {activeTab === 'festival-banners' && <OccasionalFestivalBannerStudio />}

      {/* TAB 1: AUTO BIRTHDAY WHATSAPP LUXURY ATELIER */}
      {activeTab === 'birthday-whatsapp' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-xl items-start">
          {/* Left 7 Columns: Royal Birthday Greeting Atelier & WhatsApp Preview */}
          <section className="xl:col-span-7 flex flex-col gap-gutter-lg">
            <article className="rounded-[18px] bg-[#FFFDF9] border border-[#E5D7CA] overflow-hidden shadow-sm">
              {/* Velvet Espresso Atelier Header */}
              <div className="bg-gradient-to-r from-[#240D04] via-[#3A1608] to-[#240D04] px-6 py-5 text-[#FFF8F0] flex flex-wrap items-center justify-between gap-4 border-b border-[#D8AC5A]/30">
                <div className="min-w-0">
                  <p className="font-label text-[11px] tracking-[0.18em] text-[#EBC474] uppercase">
                    Couture Foil Invitation Studio
                  </p>
                  <h2 className="font-display text-[22px] leading-snug text-[#FFF9F2] mt-0.5">
                    Luxury Birthday Greeting &amp; WhatsApp Atelier
                  </h2>
                  <p className="font-body text-body-sm text-[#E4CDB8] mt-0.5">
                    Hand-framed metallic foil artwork, personalized monogram or portrait cameo, and VIP privilege code
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleShuffleMagic}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#F2C978] text-[#240D04] font-label text-label-md hover:bg-[#F8D994] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                      auto_awesome
                    </span>
                    <span>Shuffle Style &amp; Quote</span>
                  </button>
                </div>
              </div>

              <div className="p-6 flex flex-col gap-5">
                {/* Upcoming Birthday Guests Quick-Pick Row */}
                {upcomingSpotlight.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label text-label-sm text-light-on-surface-variant">
                        Upcoming Celebrants
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                        {customersWithBirthday.length} guests in directory
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      {upcomingSpotlight.map((guest) => {
                        const isSelected = guest.id === selectedCustomer?.id;
                        return (
                          <button
                            key={guest.id}
                            type="button"
                            onClick={() => {
                              setSelectedCustomerId(guest.id);
                              setSeedCounter((s) => s + 1);
                            }}
                            className={`flex items-center gap-2.5 p-2.5 rounded-[12px] border text-left transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-[#2B1005] border-[#C99A44] text-[#FFF9F0] shadow-sm'
                                : 'bg-[#FAF4EC] border-[#E7DACD] text-light-on-surface hover:border-[#C99A44]/70'
                            }`}
                          >
                            {guest.avatarUrl ? (
                              <img
                                src={guest.avatarUrl}
                                alt={guest.name}
                                referrerPolicy="no-referrer"
                                className={`w-9 h-9 rounded-full object-cover shrink-0 border ${
                                  isSelected ? 'border-[#F0C674]' : 'border-[#D7C2B9]'
                                }`}
                              />
                            ) : (
                              <div
                                className={`w-9 h-9 rounded-full flex items-center justify-center font-display text-body-sm font-bold shrink-0 ${
                                  isSelected
                                    ? 'bg-[#4B1E0B] text-[#F4CD7E] border border-[#E6BC6B]/50'
                                    : 'bg-[#EDE1D3] text-[#411902]'
                                }`}
                              >
                                {getInitials(guest.name)}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="font-label text-label-md truncate">{guest.name}</p>
                              <p
                                className={`font-mono text-[11px] tabular-nums truncate ${
                                  isSelected ? 'text-[#ECC77D]' : 'text-light-on-surface-variant'
                                }`}
                              >
                                {formatBirthdayCountdown(guest.daysToBirthday, guest.birthday)}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Customer Selector + Guest Photo Cameo Toggle */}
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-[240px]">
                    <label
                      htmlFor="birthday-customer-select"
                      className="block font-label text-label-sm text-light-on-surface-variant mb-1"
                    >
                      Select Guest for Greeting
                    </label>
                    <select
                      id="birthday-customer-select"
                      value={selectedCustomer?.id ?? ''}
                      onChange={(e) => {
                        setSelectedCustomerId(e.target.value);
                        setSeedCounter((s) => s + 1);
                      }}
                      className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#D7C2B9] bg-white font-body text-body-md text-light-on-surface"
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

                  {selectedCustomer?.avatarUrl && (
                    <div className="pt-5">
                      <button
                        type="button"
                        onClick={() => setIncludeGuestPhoto((prev) => !prev)}
                        className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-[12px] border font-label text-label-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          includeGuestPhoto
                            ? 'bg-[#FDF4E3] border-[#CFA14A] text-[#5C3A08]'
                            : 'bg-white border-[#D7C2B9] text-light-on-surface-variant hover:text-light-on-surface'
                        }`}
                      >
                        <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                          {includeGuestPhoto ? 'account_circle' : 'workspace_premium'}
                        </span>
                        <span>{includeGuestPhoto ? 'Photo Cameo On' : 'Use Royal Crest'}</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* 6 Interactive Luxury Foil Palette Swatches */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      Foil Artwork Palette
                    </span>
                    {generatedCard && (
                      <span className="font-body text-body-sm text-[#7A5114]">
                        {generatedCard.theme.name}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                    {BIRTHDAY_CARD_THEMES.map((t) => {
                      const active = t.id === selectedThemeId;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setSelectedThemeId(t.id)}
                          className={`flex items-center gap-2 px-2.5 py-2 rounded-[10px] border text-left transition-all cursor-pointer ${
                            active
                              ? 'border-[#B6832D] bg-[#FAF2E4] shadow-sm'
                              : 'border-[#E6D9CC] bg-white hover:border-[#C9A885]'
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-full shrink-0 border-2"
                            style={{
                              backgroundColor: t.swatchBg,
                              borderColor: t.swatchAccent,
                            }}
                            aria-hidden="true"
                          />
                          <span className="font-label text-[12px] text-light-on-surface truncate">
                            {t.shortLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Museum Gallery Mat Stage for the HD Luxury Birthday Card */}
                {generatedCard?.dataUrl && (
                  <div className="rounded-[16px] p-3.5 sm:p-5 bg-gradient-to-br from-[#F4EAE0] via-[#FBF7F2] to-[#ECE0D1] border border-[#E2D2C0]">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setIsFullscreenPreview(true)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setIsFullscreenPreview(true);
                        }
                      }}
                      aria-label="Open fullscreen birthday card preview"
                      className="oms-hover-shine group relative rounded-[12px] overflow-hidden shadow-[0_22px_50px_-20px_rgba(44,16,5,0.52)] border border-[#D4AA5A]/40 cursor-pointer"
                    >
                      <img
                        src={generatedCard.dataUrl}
                        alt={`Luxury birthday greeting card for ${selectedCustomer?.name ?? 'guest'}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-auto block"
                      />
                      <div className="absolute bottom-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-[#1C0B04]/85 text-[#FCE8B8] font-label text-[12px] backdrop-blur-sm">
                          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                            zoom_out_map
                          </span>
                          <span>Inspect Fullscreen</span>
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-body-sm text-light-on-surface-variant">
                      <span>
                        {generatedCard.theme.name} · {generatedCard.hasGuestPhoto ? 'Guest Portrait Cameo' : 'Royal Monogram Seal'}
                      </span>
                      <span className="font-mono tabular-nums text-[12px]">
                        HD Print-Ready PNG · 1400×940px
                      </span>
                    </div>
                  </div>
                )}

                {/* Primary & Secondary Action Bar */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={isSendingWhatsApp || !selectedCustomer}
                    onClick={() => void handleSendWhatsApp()}
                    className="flex-1 min-w-[210px] inline-flex items-center justify-center gap-2 py-3 px-5 rounded-[12px] bg-[#1E6B43] text-white font-label text-label-md hover:bg-[#175735] disabled:opacity-70 disabled:cursor-wait whitespace-nowrap cursor-pointer transition-opacity"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      {isSendingWhatsApp ? 'hourglass_top' : 'chat'}
                    </span>
                    <span>
                      {isSendingWhatsApp ? 'Preparing HD Card...' : 'Send Greeting on WhatsApp'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCard}
                    className="inline-flex items-center justify-center gap-1.5 py-3 px-5 rounded-[12px] bg-[#2D1105] text-[#FCE6B8] font-label text-label-md hover:bg-[#411902] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      download
                    </span>
                    <span>Download HD PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsFullscreenPreview(true)}
                    className="inline-flex items-center justify-center gap-1.5 py-3 px-4 rounded-[12px] border border-[#D7C2B9] bg-white font-label text-label-md text-light-on-surface hover:bg-[#FAF4EC] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      fullscreen
                    </span>
                    <span>Full Preview</span>
                  </button>
                </div>

                {/* Confirmation Banner after Sharing / PNG Download + Caption Copy */}
                {shareBannerMessage && (
                  <div
                    role="status"
                    className="rounded-[12px] border border-[#1E6B43]/35 bg-[#EAF8F0] px-4 py-3 flex flex-col gap-2.5 text-[#12462B]"
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <span
                          className="material-symbols-outlined text-[20px] text-[#1E6B43] shrink-0 mt-0.5"
                          aria-hidden="true"
                        >
                          check_circle
                        </span>
                        <p className="font-body text-body-sm font-medium leading-snug">
                          {shareBannerMessage}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShareBannerMessage(null)}
                        aria-label="Dismiss confirmation banner"
                        className="p-1 text-[#12462B]/70 hover:text-[#12462B] shrink-0 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          close
                        </span>
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pl-7">
                      <button
                        type="button"
                        onClick={() => void handleCopyWhatsAppText()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-[#1E6B43] hover:bg-[#175735] text-white font-label text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          content_copy
                        </span>
                        <span>Copy Text Again</span>
                      </button>
                      {selectedCustomer && generatedCard?.whatsappText && (
                        <a
                          href={buildWhatsAppLink(selectedCustomer.phone, generatedCard.whatsappText)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] border border-[#1E6B43]/40 bg-white hover:bg-[#F3FBF6] text-[#12462B] font-label text-[11px] font-semibold whitespace-nowrap"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            open_in_new
                          </span>
                          <span>Open WhatsApp with Text Only</span>
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {/* Authentic WhatsApp Delivery Preview Bubble */}
                {generatedCard && selectedCustomer && (
                  <div className="rounded-[14px] border border-[#DDD2C5] overflow-hidden bg-[#EFEAE2]">
                    <div className="px-4 py-2.5 bg-[#075E54] text-white flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-full bg-[#25D366]/20 border border-white/30 flex items-center justify-center text-[11px] font-display font-bold shrink-0">
                          OMS
                        </div>
                        <div className="min-w-0">
                          <p className="font-label text-[12px] truncate">
                            WhatsApp Preview · {selectedCustomer.name}
                          </p>
                          <p className="font-mono text-[10px] text-white/80 tabular-nums">
                            {selectedCustomer.phone}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyWhatsAppText}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-white/15 hover:bg-white/25 text-white font-label text-[11px] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          content_copy
                        </span>
                        <span>Copy Text</span>
                      </button>
                    </div>

                    <div className="p-4 flex justify-end">
                      <div className="max-w-[540px] w-full rounded-[12px] rounded-tr-[3px] bg-[#E7FFDB] border border-[#CBE8BD] p-2.5 shadow-xs">
                        {generatedCard.dataUrl && (
                          <div className="rounded-[8px] overflow-hidden mb-2.5 border border-black/10">
                            <img
                              src={generatedCard.dataUrl}
                              alt="WhatsApp attachment preview"
                              referrerPolicy="no-referrer"
                              className="w-full max-h-48 object-cover block"
                            />
                          </div>
                        )}
                        <pre className="font-body text-[13px] leading-relaxed text-[#1B2B1E] whitespace-pre-wrap px-1">
                          {generatedCard.whatsappText}
                        </pre>
                        <div className="mt-1.5 flex items-center justify-end gap-1 text-[11px] font-mono text-[#4D6B53] tabular-nums">
                          <span>{autoSendTime || '09:00'}</span>
                          <span className="material-symbols-outlined text-[15px] text-[#34B7F1]" aria-hidden="true">
                            done_all
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </article>

            {/* Recent Sent Birthday Wishes Log */}
            <article className="rounded-[16px] bg-[#FFFDF9] p-6 border border-[#E5D7CA] flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-headline-md text-light-on-surface">
                    Birthday Wishes Dispatch Ledger
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {birthdayLogs.length} personalized greetings logged across direct &amp; scheduled runs
                  </p>
                </div>
              </div>

              {birthdayLogs.length === 0 ? (
                <div className="rounded-[12px] bg-[#FAF4EC] p-6 text-center font-body text-body-md text-light-on-surface-variant">
                  No birthday greetings dispatched yet. Send a luxury card above to record your first delivery.
                </div>
              ) : (
                <div className="flex flex-col divide-y divide-[#EDE2D6]">
                  {birthdayLogs.map((log) => {
                    const logAvatar = customerAvatarLookup.get(log.customerId);
                    return (
                      <div key={log.id} className="py-3.5 flex items-start gap-3">
                        {logAvatar ? (
                          <img
                            src={logAvatar}
                            alt={log.customerName}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-full object-cover border border-[#DFCBB8] shrink-0 mt-0.5"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-[#F3E7DA] text-[#411902] flex items-center justify-center font-display text-body-sm font-bold shrink-0 mt-0.5">
                            {getInitials(log.customerName)}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <p className="font-label text-label-md text-light-on-surface">
                              {log.customerName}{' '}
                              <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                                · {log.phone}
                              </span>
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {log.deliveryFormat === 'PNG + Text Shared' && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EAF8F0] border border-[#1E6B43]/30 text-[#1E6B43] font-label text-[11px] font-semibold">
                                  <span
                                    className="material-symbols-outlined text-[13px]"
                                    aria-hidden="true"
                                  >
                                    image
                                  </span>
                                  <span>PNG + Text Shared</span>
                                </span>
                              )}
                              <span className="font-mono text-[11px] text-[#1E6B43] tabular-nums">
                                {log.mode} · {log.sentAt}
                              </span>
                            </div>
                          </div>
                          <p className="font-body text-body-sm text-light-on-surface-variant italic mt-0.5">
                            &ldquo;{log.quote}&rdquo;
                          </p>
                          <p className="font-label text-[11px] text-[#8E621C] mt-0.5">
                            Foil Theme: {log.themeName}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          </section>

          {/* Right 5 Columns: Concierge Automation & Curated Blessings Bank */}
          <section className="xl:col-span-5 flex flex-col gap-gutter-lg">
            <form
              onSubmit={handleSaveBirthdayConfig}
              className="rounded-[16px] bg-[#FFFDF9] p-6 border border-[#E5D7CA] flex flex-col gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-headline-md text-light-on-surface">
                    Automatic WhatsApp Schedule
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                    Edits update the live luxury greeting card in real time
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoEnabled}
                  onClick={() => setAutoEnabled((v) => !v)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-[10px] font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    autoEnabled
                      ? 'bg-[#E3F5EB] text-[#145332] border border-[#A7DFC0]'
                      : 'bg-[#F3ECE4] text-light-on-surface-variant border border-[#DFD2C5]'
                  }`}
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    {autoEnabled ? 'toggle_on' : 'toggle_off'}
                  </span>
                  <span>{autoEnabled ? 'Auto On' : 'Paused'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="auto-send-time"
                    className="block font-label text-label-sm text-light-on-surface-variant mb-1"
                  >
                    Daily Dispatch Time
                  </label>
                  <input
                    id="auto-send-time"
                    type="time"
                    value={autoSendTime}
                    onChange={(e) => setAutoSendTime(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#D7C2B9] bg-white font-mono text-mono-md tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="birthday-offer-code"
                    className="block font-label text-label-sm text-light-on-surface-variant mb-1"
                  >
                    VIP Privilege Code
                  </label>
                  <input
                    id="birthday-offer-code"
                    type="text"
                    value={offerCode}
                    onChange={(e) => setOfferCode(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#D7C2B9] bg-white font-mono text-mono-md uppercase"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="birthday-gift-text"
                  className="block font-label text-label-sm text-light-on-surface-variant mb-1"
                >
                  Birthday Privilege Offer Line
                </label>
                <textarea
                  id="birthday-gift-text"
                  rows={2}
                  value={offerText}
                  onChange={(e) => setOfferText(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#D7C2B9] bg-white font-body text-body-md"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-[12px] bg-[#2D1105] text-[#FCE6B8] font-label text-label-md hover:bg-[#411902] whitespace-nowrap cursor-pointer"
              >
                Save Automation Rules
              </button>
            </form>

            {/* Editable Unique Birthday Blessings Bank */}
            <article className="rounded-[16px] bg-[#FFFDF9] p-6 border border-[#E5D7CA] flex flex-col gap-4">
              <div>
                <h3 className="font-display text-headline-md text-light-on-surface">
                  Curated Birthday Blessings ({birthdayConfig.quotes.length})
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                  Click any blessing to preview it live on the card, or add your own signature message
                </p>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newQuote}
                  onChange={(e) => setNewQuote(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddQuote();
                    }
                  }}
                  placeholder="Write a heartfelt birthday blessing..."
                  className="flex-1 px-3.5 py-2.5 rounded-[12px] border border-[#D7C2B9] bg-white font-body text-body-sm"
                />
                <button
                  type="button"
                  onClick={handleAddQuote}
                  className="px-4 py-2.5 rounded-[12px] bg-[#A5374F] text-white font-label text-label-sm hover:bg-[#8E2C42] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Add Quote
                </button>
              </div>

              <ul className="flex flex-col gap-2 max-h-[340px] overflow-y-auto pr-1">
                {birthdayConfig.quotes.map((q, idx) => {
                  const isCurrent = idx === activeQuoteIndex;
                  return (
                    <li
                      key={`${idx}-${q.slice(0, 12)}`}
                      className={`rounded-[12px] border p-3 flex items-start justify-between gap-2.5 transition-colors ${
                        isCurrent
                          ? 'bg-[#FAF2E3] border-[#C99A44]'
                          : 'bg-[#FAF6F1] border-[#EAE0D5] hover:border-[#D7C2B9]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setQuoteIdx(idx)}
                        className="text-left flex-1 cursor-pointer"
                      >
                        <p className="font-body text-body-sm text-light-on-surface leading-relaxed">
                          &ldquo;{q}&rdquo;
                        </p>
                        {isCurrent && (
                          <span className="block font-label text-[11px] text-[#8E621C] mt-1">
                            Currently featured on card
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveQuote(idx)}
                        aria-label="Remove quote"
                        className="p-1 text-light-on-surface-variant hover:text-light-error shrink-0 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </article>
          </section>
        </div>
      )}

      {/* TAB 2: PROMO CAMPAIGNS */}
      {activeTab === 'campaigns' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
          {campaigns.map((camp) => (
            <article
              key={camp.id}
              className="rounded-[16px] bg-[#FFFDF9] p-6 border border-[#E5D7CA] flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-[10px] bg-[#F7EDE2] text-[#411902] flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                        {getCampaignChannelIcon(camp.channel)}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="font-label text-label-sm text-[#A5374F] block">
                        {camp.channel} · {camp.scheduledDate}
                      </span>
                      <h3 className="font-display text-headline-md text-light-on-surface mt-0.5 truncate">
                        {camp.title}
                      </h3>
                    </div>
                  </div>
                  <span
                    className={`font-label text-label-sm shrink-0 ${
                      camp.status === 'Active'
                        ? 'text-[#1E6B43]'
                        : camp.status === 'Scheduled'
                          ? 'text-[#1D5B79]'
                          : 'text-light-on-surface-variant'
                    }`}
                  >
                    {camp.status}
                  </span>
                </div>

                <p className="font-body text-body-md text-light-on-surface-variant mt-3">
                  {camp.discountText}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-2 font-body text-body-sm text-light-on-surface-variant">
                  <span>Audience: {camp.audience}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold text-[#411902]">
                    Code: {camp.offerCode}
                  </span>
                </div>
              </div>

              <div className="pt-4 border-t border-[#EDE2D6] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4 font-mono text-body-sm text-light-on-surface tabular-nums">
                  <span>Sent: {camp.sentCount.toLocaleString('en-IN')}</span>
                  <span>Redeemed: {camp.redemptions}</span>
                  <span>Rev: ₹{camp.revenueGenerated.toLocaleString('en-IN')}</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleCampaignStatus(camp.id)}
                    className="px-3.5 py-1.5 rounded-[10px] border border-[#D7C2B9] font-label text-label-sm text-light-on-surface hover:bg-[#FAF4EC] whitespace-nowrap cursor-pointer"
                  >
                    {camp.status === 'Active' ? 'Pause' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCampaign(camp.id)}
                    className="px-3.5 py-1.5 rounded-[10px] text-light-error hover:bg-light-error-container/50 font-label text-label-sm whitespace-nowrap cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Fullscreen Luxury Gallery Lightbox Modal */}
      {isFullscreenPreview && generatedCard?.dataUrl && selectedCustomer && (
        <div
          className="fixed inset-0 z-50 bg-[#120703]/90 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen Birthday Greeting Card Preview"
          onClick={() => setIsFullscreenPreview(false)}
        >
          <div
            className="max-w-5xl w-full flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 text-[#FFF8F0]">
              <div>
                <p className="font-display text-title-lg">
                  {selectedCustomer.name} — {generatedCard.theme.name}
                </p>
                <p className="font-body text-body-sm text-[#E0C7B0]">
                  HD 1400×940 Couture Foil Birthday Greeting
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleShuffleMagic}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white/10 hover:bg-white/20 text-[#FCE6B8] font-label text-label-sm whitespace-nowrap cursor-pointer"
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    auto_awesome
                  </span>
                  <span>Next Theme</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCard}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#F2C978] text-[#240D04] font-label text-label-sm hover:bg-[#F9DA98] whitespace-nowrap cursor-pointer"
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    download
                  </span>
                  <span>Download HD PNG</span>
                </button>
                <button
                  type="button"
                  disabled={isSendingWhatsApp || !selectedCustomer}
                  onClick={() => void handleSendWhatsApp()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#1E6B43] text-white font-label text-label-sm hover:bg-[#175735] disabled:opacity-70 disabled:cursor-wait whitespace-nowrap cursor-pointer"
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    {isSendingWhatsApp ? 'hourglass_top' : 'chat'}
                  </span>
                  <span>{isSendingWhatsApp ? 'Preparing HD Card...' : 'Send WhatsApp'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsFullscreenPreview(false)}
                  aria-label="Close fullscreen preview"
                  className="w-9 h-9 rounded-[10px] bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            </div>

            {/* Confirmation Banner inside Fullscreen Preview Modal */}
            {shareBannerMessage && (
              <div
                role="status"
                className="rounded-[12px] border border-[#6DD69D]/45 bg-[#123D27] px-4 py-3 flex flex-col gap-2.5 text-[#EAF8F0]"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <span
                      className="material-symbols-outlined text-[20px] text-[#6DD69D] shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    <p className="font-body text-body-sm font-medium leading-snug">
                      {shareBannerMessage}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShareBannerMessage(null)}
                    aria-label="Dismiss confirmation banner"
                    className="p-1 text-[#EAF8F0]/75 hover:text-white shrink-0 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 pl-7">
                  <button
                    type="button"
                    onClick={() => void handleCopyWhatsAppText()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-[#248251] hover:bg-[#1E6B43] text-white font-label text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      content_copy
                    </span>
                    <span>Copy Text Again</span>
                  </button>
                  {generatedCard.whatsappText && (
                    <a
                      href={buildWhatsAppLink(selectedCustomer.phone, generatedCard.whatsappText)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] border border-[#6DD69D]/45 bg-white/10 hover:bg-white/20 text-white font-label text-[11px] font-semibold whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        open_in_new
                      </span>
                      <span>Open WhatsApp with Text Only</span>
                    </a>
                  )}
                </div>
              </div>
            )}

            <div className="rounded-[16px] overflow-hidden shadow-[0_32px_80px_rgba(0,0,0,0.65)] border border-[#E3B45A]/45">
              <img
                src={generatedCard.dataUrl}
                alt={`Fullscreen luxury birthday card for ${selectedCustomer.name}`}
                referrerPolicy="no-referrer"
                className="w-full h-auto block"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
