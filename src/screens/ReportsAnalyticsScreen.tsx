import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import { SeoKeyword, SocialChannel, SocialPost } from '../types/oms';
import { uploadCatalogueMediaFile } from '../services/masterCatalogueService';
import { downloadAnalyticsA4ReportPdf } from '../utils/pdfReportEngine';
import { ImageUrlInputBar } from '../components/common/ImageUrlInputBar';
import { LiveTrafficDashboard } from '../components/analytics/LiveTrafficDashboard';
import { extractDisplayDomain, normalizeSocialUrl } from '../utils/socialLinks';

type AnalyticsTab = 'traffic' | 'sales' | 'social' | 'seo';

function getSocialPlatformIcon(platform: string): string {
  const lower = platform.toLowerCase();
  if (lower.includes('instagram')) return 'photo_camera';
  if (lower.includes('facebook')) return 'public';
  if (lower.includes('google')) return 'storefront';
  if (lower.includes('whatsapp')) return 'chat';
  if (lower.includes('youtube')) return 'play_circle';
  return 'share';
}

export function ReportsAnalyticsScreen() {
  const { userProfile, isStoreOwner } = useAuth();
  const {
    outlets,
    selectedOutletId,
    orders,
    menuItems,
    settings,
    seoSocial,
    updateSeoSocial,
    showToast,
  } = useOms();

  const [tab, setTab] = useState<AnalyticsTab>('traffic');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [uploadingPostImage, setUploadingPostImage] = useState(false);

  // SEO form state
  const [siteTitle, setSiteTitle] = useState(seoSocial.siteTitle);
  const [metaDesc, setMetaDesc] = useState(seoSocial.metaDescription);
  const [canonicalUrl, setCanonicalUrl] = useState(seoSocial.canonicalUrl);
  const [sitemapEnabled, setSitemapEnabled] = useState(seoSocial.sitemapEnabled);
  const [indexingEnabled, setIndexingEnabled] = useState(seoSocial.indexingEnabled);
  const [bizName, setBizName] = useState(seoSocial.localBusinessSchema.businessName);
  const [bizCity, setBizCity] = useState(seoSocial.localBusinessSchema.city);
  const [bizPhone, setBizPhone] = useState(seoSocial.localBusinessSchema.phone);
  const [bizPrice, setBizPrice] = useState(seoSocial.localBusinessSchema.priceRange);
  const [bizHours, setBizHours] = useState(seoSocial.localBusinessSchema.openingHours);

  const lastSyncedSeoRef = useRef(seoSocial);
  useEffect(() => {
    const prev = lastSyncedSeoRef.current;
    if (seoSocial === prev) return;
    lastSyncedSeoRef.current = seoSocial;
    if (seoSocial.siteTitle !== prev.siteTitle) setSiteTitle(seoSocial.siteTitle);
    if (seoSocial.metaDescription !== prev.metaDescription) setMetaDesc(seoSocial.metaDescription);
    if (seoSocial.canonicalUrl !== prev.canonicalUrl) setCanonicalUrl(seoSocial.canonicalUrl);
    if (seoSocial.sitemapEnabled !== prev.sitemapEnabled) setSitemapEnabled(seoSocial.sitemapEnabled);
    if (seoSocial.indexingEnabled !== prev.indexingEnabled) setIndexingEnabled(seoSocial.indexingEnabled);
    if (seoSocial.localBusinessSchema !== prev.localBusinessSchema) {
      setBizName(seoSocial.localBusinessSchema.businessName);
      setBizCity(seoSocial.localBusinessSchema.city);
      setBizPhone(seoSocial.localBusinessSchema.phone);
      setBizPrice(seoSocial.localBusinessSchema.priceRange);
      setBizHours(seoSocial.localBusinessSchema.openingHours);
    }
  }, [seoSocial]);

  // Add Keyword state
  const [newKwText, setNewKwText] = useState('');
  const [newKwPage, setNewKwPage] = useState('/#menu');
  const [newKwRank, setNewKwRank] = useState('6');
  const [newKwVol, setNewKwVol] = useState('500');

  // Add Social Channel state
  const [newChanPlatform, setNewChanPlatform] = useState<SocialChannel['platform']>('Instagram');
  const [newChanHandle, setNewChanHandle] = useState('');
  const [newChanUrl, setNewChanUrl] = useState('');
  const [newChanFollowers, setNewChanFollowers] = useState('1200');

  // Edit Social Channel state
  const [editingChannelId, setEditingChannelId] = useState<string | null>(null);
  const [editChanPlatform, setEditChanPlatform] = useState<SocialChannel['platform']>('Instagram');
  const [editChanHandle, setEditChanHandle] = useState('');
  const [editChanUrl, setEditChanUrl] = useState('');
  const [editChanFollowers, setEditChanFollowers] = useState('0');
  const [editChanReach, setEditChanReach] = useState('0');
  const [editChanConnected, setEditChanConnected] = useState(true);

  // Add Social Post modal state
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [postPlatform, setPostPlatform] = useState('Instagram');
  const [postTitle, setPostTitle] = useState('');
  const [postCaption, setPostCaption] = useState('');
  const [postDate, setPostDate] = useState('2026-12-14 18:00');
  const [postStatus, setPostStatus] = useState<SocialPost['status']>('Scheduled');
  const [postImage, setPostImage] = useState<string | undefined>(undefined);
  const postFileRef = useRef<HTMLInputElement | null>(null);

  const scopedOutlets = useMemo(
    () => (selectedOutletId === 'all' ? outlets : outlets.filter((o) => o.id === selectedOutletId)),
    [outlets, selectedOutletId]
  );

  const channelTotals = useMemo(() => {
    const app = scopedOutlets.reduce((s, o) => s + o.channelSplit.app, 0);
    const web = scopedOutlets.reduce((s, o) => s + o.channelSplit.web, 0);
    const pos = scopedOutlets.reduce((s, o) => s + o.channelSplit.pos, 0);
    const total = Math.max(1, app + web + pos);
    return {
      app,
      web,
      pos,
      total,
      appPct: Math.round((app / total) * 100),
      webPct: Math.round((web / total) * 100),
      posPct: Math.round((pos / total) * 100),
    };
  }, [scopedOutlets]);

  const totalRevenue = scopedOutlets.reduce((s, o) => s + o.baseSales, 0);
  const estimatedGst = Math.round(
    (totalRevenue * settings.gstRatePercent) / (100 + settings.gstRatePercent)
  );

  const scopedOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          (selectedOutletId === 'all' || o.outletId === selectedOutletId) &&
          o.status !== 'Cancelled'
      ),
    [orders, selectedOutletId]
  );

  const peakHours = useMemo(() => {
    const slots = [
      { label: '12 PM', start: 11, end: 12, orders: 0 },
      { label: '2 PM', start: 13, end: 14, orders: 0 },
      { label: '4 PM', start: 15, end: 16, orders: 0 },
      { label: '6 PM', start: 17, end: 18, orders: 0 },
      { label: '8 PM', start: 19, end: 20, orders: 0 },
      { label: '10 PM', start: 21, end: 22, orders: 0 },
      { label: '12 AM', start: 23, end: 10, orders: 0 },
    ];
    const hourFormatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      hour12: false,
    });
    for (const ord of scopedOrders) {
      const ts = new Date(ord.createdAt);
      if (Number.isNaN(ts.getTime())) continue;
      const rawHour = Number(hourFormatter.format(ts));
      const hour = Number.isFinite(rawHour) ? rawHour % 24 : 0;
      const match =
        hour >= 23 || hour <= 10
          ? slots[6]
          : slots.find((s) => hour >= s.start && hour <= s.end) ?? slots[6];
      match.orders += 1;
    }
    return slots.map(({ label, orders: count }) => ({ label, orders: count }));
  }, [scopedOrders]);
  const totalPeakOrders = peakHours.reduce((sum, h) => sum + h.orders, 0);
  const maxHour = Math.max(1, ...peakHours.map((h) => h.orders));

  const topSoldItems = useMemo(() => {
    const categoryById = new Map<string, string>();
    const categoryByName = new Map<string, string>();
    for (const mi of menuItems) {
      categoryById.set(mi.id, mi.category);
      categoryByName.set(mi.name.trim().toLowerCase(), mi.category);
    }
    const tally = new Map<
      string,
      { key: string; name: string; category: string; unitPrice: number; units: number; sales: number }
    >();
    for (const ord of scopedOrders) {
      if (!Array.isArray(ord.items)) continue;
      for (const it of ord.items) {
        const cleanName = (it.name || 'Item').trim();
        const key = it.menuItemId || cleanName.toLowerCase();
        const qty = Math.max(0, Number(it.qty) || 0);
        const price = Math.max(0, Number(it.unitPrice) || 0);
        if (qty <= 0) continue;
        const existing = tally.get(key);
        if (existing) {
          existing.units += qty;
          existing.sales += qty * price;
          if (price > 0) existing.unitPrice = price;
        } else {
          tally.set(key, {
            key,
            name: cleanName,
            category:
              categoryById.get(it.menuItemId) ||
              categoryByName.get(cleanName.toLowerCase()) ||
              'Menu Item',
            unitPrice: price,
            units: qty,
            sales: qty * price,
          });
        }
      }
    }
    return Array.from(tally.values())
      .sort((a, b) => b.sales - a.sales || b.units - a.units)
      .slice(0, 8);
  }, [scopedOrders, menuItems]);

  const totalSocialFollowers = useMemo(
    () => seoSocial.socialChannels.reduce((s, c) => s + c.followers, 0),
    [seoSocial.socialChannels]
  );
  const totalSocialReach = useMemo(
    () => seoSocial.socialChannels.reduce((s, c) => s + c.monthlyReach, 0),
    [seoSocial.socialChannels]
  );

  const seoScore = useMemo(() => {
    let score = 45;
    if (siteTitle.trim().length >= 30 && siteTitle.trim().length <= 75) score += 15;
    if (metaDesc.trim().length >= 80 && metaDesc.trim().length <= 180) score += 15;
    if (sitemapEnabled) score += 10;
    if (indexingEnabled) score += 10;
    if (seoSocial.keywords.length >= 3) score += 5;
    return Math.min(100, score);
  }, [siteTitle, metaDesc, sitemapEnabled, indexingEnabled, seoSocial.keywords.length]);

  const jsonLdPreview = useMemo(() => {
    return JSON.stringify(
      {
        '@context': 'https://schema.org',
        '@type': 'IceCreamShop',
        name: bizName,
        url: canonicalUrl,
        telephone: bizPhone,
        priceRange: bizPrice,
        openingHours: bizHours,
        address: {
          '@type': 'PostalAddress',
          addressLocality: bizCity,
          addressCountry: 'IN',
        },
      },
      null,
      2
    );
  }, [bizName, canonicalUrl, bizPhone, bizPrice, bizHours, bizCity]);

  const handleExportCsv = () => {
    const rows = [
      ['Order ID', 'Channel', 'Customer', 'Items', 'Total (INR)', 'Status', 'Payment'],
      ...orders.map((o) => [
        o.id,
        o.channel,
        o.customerName,
        `"${(o.itemsSummary || '').replace(/"/g, '""')}"`,
        String(o.total),
        o.status,
        o.paymentMethod,
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `one-more-scoop-sales-report.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('Exported sales report CSV');
  };

  const handleExportAnalyticsPdf = async () => {
    setExportingPdf(true);
    try {
      const res = await downloadAnalyticsA4ReportPdf({
        outlets: scopedOutlets,
        orders: orders.filter((o) => selectedOutletId === 'all' || o.outletId === selectedOutletId),
        settings,
        peakHours,
        channelTotals,
        totalRevenue,
        estimatedGst,
        preparedBy: userProfile?.displayName || 'Store Admin',
      });
      showToast(`Saved Sales & GST A4 PDF: ${res.filename}`);
    } catch {
      showToast('Unable to generate Sales A4 PDF right now');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleSaveSeo = (e: React.FormEvent) => {
    e.preventDefault();
    updateSeoSocial({
      ...seoSocial,
      siteTitle: siteTitle.trim(),
      metaDescription: metaDesc.trim(),
      canonicalUrl: canonicalUrl.trim(),
      sitemapEnabled,
      indexingEnabled,
      localBusinessSchema: {
        businessName: bizName.trim(),
        city: bizCity.trim(),
        phone: bizPhone.trim(),
        priceRange: bizPrice.trim(),
        openingHours: bizHours.trim(),
      },
    });
  };

  const handleCopySeoSnippet = async () => {
    const snippet = `<title>${siteTitle}</title>\n<meta name="description" content="${metaDesc}" />\n<link rel="canonical" href="${canonicalUrl}" />\n<script type="application/ld+json">\n${jsonLdPreview}\n</script>`;
    try {
      await navigator.clipboard.writeText(snippet);
      showToast('Copied SEO Meta & LocalBusiness JSON-LD snippet');
    } catch {
      showToast('SEO snippet ready in preview');
    }
  };

  const handleAddKeyword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKwText.trim()) return;
    const rankNum = Math.max(1, Number(newKwRank) || 10);
    const status: SeoKeyword['status'] =
      rankNum <= 3 ? 'Ranking Top 3' : rankNum <= 7 ? 'Climbing' : 'Targeted';
    const nextKw: SeoKeyword = {
      id: `kw-${Date.now()}`,
      keyword: newKwText.trim(),
      targetPage: newKwPage.trim() || '/',
      currentRank: rankNum,
      monthlySearches: Math.max(50, Number(newKwVol) || 300),
      status,
    };
    updateSeoSocial({
      ...seoSocial,
      keywords: [nextKw, ...seoSocial.keywords],
    });
    setNewKwText('');
  };

  const handleUpdateKeywordRank = (id: string, delta: number) => {
    updateSeoSocial({
      ...seoSocial,
      keywords: seoSocial.keywords.map((k) => {
        if (k.id !== id) return k;
        const nextRank = Math.max(1, k.currentRank + delta);
        const status: SeoKeyword['status'] =
          nextRank <= 3 ? 'Ranking Top 3' : nextRank <= 7 ? 'Climbing' : 'Targeted';
        return { ...k, currentRank: nextRank, status };
      }),
    });
  };

  const handleDeleteKeyword = (id: string) => {
    updateSeoSocial({
      ...seoSocial,
      keywords: seoSocial.keywords.filter((k) => k.id !== id),
    });
  };

  const handleToggleChannel = (id: string) => {
    updateSeoSocial({
      ...seoSocial,
      socialChannels: seoSocial.socialChannels.map((c) =>
        c.id === id ? { ...c, connected: !c.connected } : c
      ),
    });
  };

  const handleAddChannel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChanHandle.trim()) return;
    const normalizedUrl =
      normalizeSocialUrl(newChanUrl, newChanPlatform, newChanHandle) ||
      newChanUrl.trim() ||
      'https://onemorescoop.in';
    const created: SocialChannel = {
      id: `soc-${Date.now()}`,
      platform: newChanPlatform,
      handle: newChanHandle.trim(),
      url: normalizedUrl,
      followers: Math.max(0, Number(newChanFollowers) || 0),
      monthlyReach: Math.max(0, (Number(newChanFollowers) || 100) * 6),
      connected: true,
    };
    updateSeoSocial({
      ...seoSocial,
      socialChannels: [...seoSocial.socialChannels, created],
    });
    setNewChanHandle('');
    setNewChanUrl('');
  };

  const startEditChannel = (ch: SocialChannel) => {
    setEditingChannelId(ch.id);
    setEditChanPlatform(ch.platform);
    setEditChanHandle(ch.handle);
    setEditChanUrl(ch.url);
    setEditChanFollowers(String(ch.followers));
    setEditChanReach(String(ch.monthlyReach));
    setEditChanConnected(ch.connected);
  };

  const handleSaveEditChannel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingChannelId || !editChanHandle.trim()) return;
    const resolvedUrl =
      normalizeSocialUrl(editChanUrl, editChanPlatform, editChanHandle) ||
      editChanUrl.trim();
    if (!resolvedUrl) {
      showToast('Please enter a valid profile URL or @handle');
      return;
    }
    updateSeoSocial({
      ...seoSocial,
      socialChannels: seoSocial.socialChannels.map((c) =>
        c.id === editingChannelId
          ? {
              ...c,
              platform: editChanPlatform,
              handle: editChanHandle.trim(),
              url: resolvedUrl,
              followers: Math.max(0, Number(editChanFollowers) || 0),
              monthlyReach: Math.max(0, Number(editChanReach) || 0),
              connected: editChanConnected,
            }
          : c
      ),
    });
    setEditingChannelId(null);
  };

  const handleDeleteChannel = (id: string) => {
    if (editingChannelId === id) setEditingChannelId(null);
    updateSeoSocial({
      ...seoSocial,
      socialChannels: seoSocial.socialChannels.filter((c) => c.id !== id),
    });
  };

  const handlePostFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPostImage(true);
    try {
      const hostedUrl = await uploadCatalogueMediaFile(file, 'items', {
        forceFreshUpload: true,
        sectionTitle: 'Social Media Creatives',
        itemTitle: postTitle.trim() || `${postPlatform} Post`,
      });
      setPostImage(hostedUrl);
      showToast('Creative uploaded to ImageKit CDN');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to upload creative image');
    } finally {
      setUploadingPostImage(false);
    }
  };

  const handleCreatePost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!postTitle.trim()) return;
    const created: SocialPost = {
      id: `post-${Date.now()}`,
      platform: postPlatform,
      title: postTitle.trim(),
      caption: postCaption.trim(),
      scheduledFor: postDate.trim() || '2026-12-15 18:00',
      status: postStatus,
      likes: postStatus === 'Published' ? 42 : 0,
      clicks: postStatus === 'Published' ? 88 : 0,
      image: postImage,
    };
    updateSeoSocial({
      ...seoSocial,
      socialPosts: [created, ...seoSocial.socialPosts],
    });
    setPostTitle('');
    setPostCaption('');
    setPostImage(undefined);
    setPostModalOpen(false);
  };

  const handlePublishPost = (id: string) => {
    updateSeoSocial({
      ...seoSocial,
      socialPosts: seoSocial.socialPosts.map((p) =>
        p.id === id
          ? {
              ...p,
              status: 'Published',
              likes: Math.max(p.likes, 36),
              clicks: Math.max(p.clicks, 94),
            }
          : p
      ),
    });
  };

  const handleDeletePost = (id: string) => {
    updateSeoSocial({
      ...seoSocial,
      socialPosts: seoSocial.socialPosts.filter((p) => p.id !== id),
    });
  };

  return (
    <div className="flex flex-col gap-gutter-xl">
      {/* Top Segmented Switcher */}
      <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-light-surface-container-low border border-light-outline-variant/50">
          {(
            [
              { id: 'traffic', label: 'Live Traffic & Analytics', icon: 'monitoring' },
              { id: 'sales', label: 'Sales & GST Reports', icon: 'bar_chart' },
              { id: 'social', label: 'Social Media Hub', icon: 'share' },
              { id: 'seo', label: 'SEO & Search Ranking', icon: 'travel_explore' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                {t.icon}
              </span>
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          {tab === 'sales' && (
            <>
              <button
                type="button"
                disabled={exportingPdf}
                onClick={handleExportAnalyticsPdf}
                className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container disabled:opacity-60 whitespace-nowrap cursor-pointer shadow-sm"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  picture_as_pdf
                </span>
                <span>{exportingPdf ? 'Generating A4 PDF...' : 'Export Sales & Graph A4 PDF'}</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full border border-light-outline-variant bg-light-surface-bright text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  download
                </span>
                <span>CSV</span>
              </button>
            </>
          )}
          {tab === 'social' && (
            <button
              type="button"
              onClick={() => setPostModalOpen(true)}
              className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                add_photo_alternate
              </span>
              <span>Schedule Social Post</span>
            </button>
          )}
          {tab === 'seo' && (
            <button
              type="button"
              onClick={handleCopySeoSnippet}
              className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                content_copy
              </span>
              <span>Copy Meta &amp; JSON-LD</span>
            </button>
          )}
        </div>
      </div>

      {/* TAB 0: LIVE WEBSITE TRAFFIC & ANALYTICS */}
      {tab === 'traffic' && (
        <LiveTrafficDashboard isOwner={isStoreOwner} onNotify={showToast} />
      )}

      {/* TAB 1: SALES & GST REPORTS */}
      {tab === 'sales' && (
        <>
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
            <article className="lg:col-span-6 rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-gutter-lg">
              <div>
                <div className="flex items-start gap-3 mb-4">
                  <div className="w-10 h-10 rounded-md bg-light-surface-container-low text-light-primary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      donut_large
                    </span>
                  </div>
                  <div>
                    <h3 className="font-title text-title-lg text-light-on-surface">
                      Channel Contribution
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {channelTotals.total} total orders across active selection
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-gutter-md">
                  <div>
                    <div className="flex justify-between font-label text-label-md mb-1">
                      <span>Android App ({channelTotals.app} orders)</span>
                      <span className="tabular-nums">{channelTotals.appPct}%</span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-light-surface-container">
                      <div
                        className="h-3 rounded-full bg-light-primary"
                        style={{ width: `${channelTotals.appPct}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between font-label text-label-md mb-1">
                      <span>Direct Website ({channelTotals.web} orders)</span>
                      <span className="tabular-nums">{channelTotals.webPct}%</span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-light-surface-container">
                      <div
                        className="h-3 rounded-full bg-light-secondary"
                        style={{ width: `${channelTotals.webPct}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between font-label text-label-md mb-1">
                      <span>Walk-in POS ({channelTotals.pos} orders)</span>
                      <span className="tabular-nums">{channelTotals.posPct}%</span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-light-surface-container">
                      <div
                        className="h-3 rounded-full bg-brand-chocolate/65"
                        style={{ width: `${channelTotals.posPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-gutter-md pt-gutter-md border-t border-light-outline-variant/40">
                <div>
                  <p className="font-label text-label-sm text-light-on-surface-variant">Gross Sales</p>
                  <p className="font-display text-headline-md text-light-on-surface tabular-nums">
                    ₹{totalRevenue.toLocaleString('en-IN')}
                  </p>
                </div>
                <div>
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    Included GST ({settings.gstRatePercent}%)
                  </p>
                  <p className="font-display text-headline-md text-light-primary tabular-nums">
                    ₹{estimatedGst.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            </article>

            <article className="lg:col-span-6 rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-gutter-lg">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    schedule
                  </span>
                </div>
                <div>
                  <h3 className="font-title text-title-lg text-light-on-surface">
                    Peak Scoop Hours
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Live IST hourly volume from {scopedOrders.length} active order{scopedOrders.length === 1 ? '' : 's'}
                  </p>
                </div>
              </div>

              {totalPeakOrders === 0 ? (
                <div className="h-44 flex items-center justify-center text-center rounded-md border border-dashed border-light-outline-variant/60 bg-light-surface-container-low/40 px-4">
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    No timestamped orders found for the active outlet selection yet. Real hourly peaks will appear automatically as orders arrive.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-7 gap-3 items-end h-44 pt-4">
                  {peakHours.map((slot) => {
                    const heightPct = slot.orders > 0 ? Math.max(8, Math.round((slot.orders / maxHour) * 100)) : 2;
                    const isPeak = slot.orders === maxHour && slot.orders > 0;
                    return (
                      <div key={slot.label} className="flex flex-col items-center gap-2 h-full justify-end">
                        <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                          {slot.orders}
                        </span>
                        <div className="w-full max-w-[36px] bg-light-surface-container rounded-t-md flex items-end h-32">
                          <div
                            className={`w-full rounded-t-md ${
                              isPeak ? 'bg-light-secondary' : 'bg-light-primary'
                            }`}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <span className="font-label text-label-sm text-light-on-surface-variant">
                          {slot.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          </section>

          <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 overflow-x-auto">
            <div className="px-gutter-xl py-gutter-lg border-b border-light-outline-variant/50 flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  leaderboard
                </span>
              </div>
              <h3 className="font-title text-title-lg text-light-on-surface">
                Top Performing Menu Items
              </h3>
            </div>
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant/60">
                <tr>
                  <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                    Item Name
                  </th>
                  <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                    Category
                  </th>
                  <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                    Unit Price
                  </th>
                  <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                    Units Sold
                  </th>
                  <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant text-right">
                    Recorded Sales
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/40">
                {topSoldItems.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-gutter-lg py-8 text-center font-body text-body-sm text-light-on-surface-variant"
                    >
                      No line-item sales recorded yet for this outlet. Real top-selling items will appear automatically as orders are placed.
                    </td>
                  </tr>
                ) : (
                  topSoldItems.map((item) => (
                    <tr key={item.key} className="hover:bg-light-surface-bright">
                      <td className="px-gutter-lg py-gutter-md font-title text-title-md text-light-on-surface">
                        {item.name}
                      </td>
                      <td className="px-gutter-lg py-gutter-md font-body text-body-md text-light-on-surface-variant">
                        {item.category}
                      </td>
                      <td className="px-gutter-lg py-gutter-md font-mono text-mono-md tabular-nums">
                        ₹{item.unitPrice.toLocaleString('en-IN')}
                      </td>
                      <td className="px-gutter-lg py-gutter-md font-mono text-mono-md tabular-nums">
                        {item.units.toLocaleString('en-IN')}
                      </td>
                      <td className="px-gutter-lg py-gutter-md font-mono text-title-md text-light-primary tabular-nums text-right">
                        ₹{item.sales.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>
        </>
      )}

      {/* TAB 2: SOCIAL MEDIA HUB */}
      {tab === 'social' && (
        <div className="flex flex-col gap-gutter-xl">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
            <article className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex items-start justify-between gap-gutter-md">
              <div>
                <p className="font-label text-label-md text-light-on-surface-variant">
                  Total Social Audience
                </p>
                <p className="font-display text-display-md text-light-on-surface tabular-nums mt-1">
                  {totalSocialFollowers.toLocaleString('en-IN')}
                </p>
                <p className="font-body text-body-sm text-success mt-1">
                  Across {seoSocial.socialChannels.filter((c) => c.connected).length} connected handles
                </p>
              </div>
              <div className="w-10 h-10 rounded-md bg-light-surface-container-low text-light-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  groups
                </span>
              </div>
            </article>
            <article className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex items-start justify-between gap-gutter-md">
              <div>
                <p className="font-label text-label-md text-light-on-surface-variant">
                  Monthly Organic Reach
                </p>
                <p className="font-display text-display-md text-light-primary tabular-nums mt-1">
                  {totalSocialReach.toLocaleString('en-IN')}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                  Renukoot, Anpara, Shaktinagar &amp; Singrauli
                </p>
              </div>
              <div className="w-10 h-10 rounded-md bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  visibility
                </span>
              </div>
            </article>
            <article className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex items-start justify-between gap-gutter-md">
              <div>
                <p className="font-label text-label-md text-light-on-surface-variant">
                  Content Calendar
                </p>
                <p className="font-display text-display-md text-light-secondary tabular-nums mt-1">
                  {seoSocial.socialPosts.length} Posts
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                  {seoSocial.socialPosts.filter((p) => p.status === 'Scheduled').length} scheduled ·{' '}
                  {seoSocial.socialPosts.filter((p) => p.status === 'Published').length} live
                </p>
              </div>
              <div className="w-10 h-10 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  calendar_month
                </span>
              </div>
            </article>
          </div>

          {/* Connected Channels + Add Channel */}
          <section className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 flex flex-col gap-gutter-lg">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-md bg-light-surface-container-low text-light-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    hub
                  </span>
                </div>
                <div>
                  <h3 className="font-title text-title-lg text-light-on-surface">
                    Connected Social Media Accounts
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Manage Instagram, Facebook, Google Business Profile, WhatsApp Channel &amp; YouTube
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
              {seoSocial.socialChannels.map((ch) => {
                const resolvedHref =
                  normalizeSocialUrl(ch.url, ch.platform, ch.handle) || ch.url;
                const isEditing = editingChannelId === ch.id;

                if (isEditing) {
                  return (
                    <form
                      key={ch.id}
                      onSubmit={handleSaveEditChannel}
                      className="rounded-md bg-light-surface-container-lowest border-2 border-light-primary p-gutter-md flex flex-col gap-2.5 shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-label-sm text-light-primary">
                          Edit Social Account
                        </span>
                        <label className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editChanConnected}
                            onChange={(e) => setEditChanConnected(e.target.checked)}
                            className="accent-light-primary"
                          />
                          <span>Connected</span>
                        </label>
                      </div>

                      <select
                        value={editChanPlatform}
                        onChange={(e) =>
                          setEditChanPlatform(e.target.value as SocialChannel['platform'])
                        }
                        className="px-gutter-sm py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright font-label text-label-md"
                      >
                        <option value="Instagram">Instagram</option>
                        <option value="Facebook">Facebook</option>
                        <option value="Google Business">Google Business</option>
                        <option value="WhatsApp Channel">WhatsApp Channel</option>
                        <option value="YouTube">YouTube</option>
                      </select>

                      <input
                        type="text"
                        required
                        value={editChanHandle}
                        onChange={(e) => setEditChanHandle(e.target.value)}
                        placeholder="@handle or Page Name"
                        className="px-gutter-sm py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                      />

                      <input
                        type="text"
                        value={editChanUrl}
                        onChange={(e) => setEditChanUrl(e.target.value)}
                        placeholder="https://... or @handle"
                        className="px-gutter-sm py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-xs"
                      />

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-label text-[10px] text-light-on-surface-variant mb-0.5">
                            Followers
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={editChanFollowers}
                            onChange={(e) => setEditChanFollowers(e.target.value)}
                            className="w-full px-gutter-sm py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-xs tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block font-label text-[10px] text-light-on-surface-variant mb-0.5">
                            Monthly Reach
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={editChanReach}
                            onChange={(e) => setEditChanReach(e.target.value)}
                            className="w-full px-gutter-sm py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-xs tabular-nums"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingChannelId(null)}
                          className="px-3 py-1.5 rounded-md border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low cursor-pointer whitespace-nowrap"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container cursor-pointer whitespace-nowrap"
                        >
                          Save Link
                        </button>
                      </div>
                    </form>
                  );
                }

                return (
                <div
                  key={ch.id}
                  className="rounded-md bg-light-surface-container-low border border-light-outline-variant/60 p-gutter-md flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/50 text-light-primary flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          {getSocialPlatformIcon(ch.platform)}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="font-label text-label-sm text-light-secondary block">
                          {ch.platform}
                        </span>
                        <p className="font-title text-title-md text-light-on-surface truncate">
                          {ch.handle}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleChannel(ch.id)}
                      className={`px-2.5 py-0.5 rounded-full font-label text-label-sm shrink-0 cursor-pointer ${
                        ch.connected
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-light-surface-container text-light-on-surface-variant'
                      }`}
                    >
                      {ch.connected ? 'Connected' : 'Paused'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-light-outline-variant/40">
                    <div>
                      <p className="font-label text-label-sm text-light-on-surface-variant">
                        Followers
                      </p>
                      <p className="font-mono text-title-md tabular-nums">
                        {ch.followers.toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div>
                      <p className="font-label text-label-sm text-light-on-surface-variant">
                        Monthly Reach
                      </p>
                      <p className="font-mono text-title-md tabular-nums">
                        {ch.monthlyReach.toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>
                  {resolvedHref && (
                    <p
                      className="font-mono text-[11px] text-light-on-surface-variant truncate"
                      title={resolvedHref}
                    >
                      {extractDisplayDomain(resolvedHref)}
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <a
                      href={resolvedHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-label text-label-sm text-light-primary hover:underline truncate"
                    >
                      Open Profile ↗
                    </a>
                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditChannel(ch)}
                        className="font-label text-label-sm text-light-on-surface hover:text-light-primary hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteChannel(ch.id)}
                        className="font-label text-label-sm text-light-error hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>

            <form
              onSubmit={handleAddChannel}
              className="grid grid-cols-1 md:grid-cols-12 gap-gutter-sm pt-gutter-md border-t border-light-outline-variant/40"
            >
              <select
                value={newChanPlatform}
                onChange={(e) => setNewChanPlatform(e.target.value as SocialChannel['platform'])}
                className="md:col-span-2 px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-label text-label-md"
              >
                <option value="Instagram">Instagram</option>
                <option value="Facebook">Facebook</option>
                <option value="Google Business">Google Business</option>
                <option value="WhatsApp Channel">WhatsApp Channel</option>
                <option value="YouTube">YouTube</option>
              </select>
              <input
                type="text"
                required
                value={newChanHandle}
                onChange={(e) => setNewChanHandle(e.target.value)}
                placeholder="@handle or Page Name"
                className="md:col-span-3 px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
              <input
                type="text"
                value={newChanUrl}
                onChange={(e) => setNewChanUrl(e.target.value)}
                placeholder="https://profile-url or @handle"
                className="md:col-span-4 px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
              <input
                type="number"
                min={0}
                value={newChanFollowers}
                onChange={(e) => setNewChanFollowers(e.target.value)}
                placeholder="Followers"
                className="md:col-span-1 px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
              />
              <button
                type="submit"
                className="md:col-span-2 px-gutter-md py-gutter-sm rounded-md bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container"
              >
                + Add Channel
              </button>
            </form>
          </section>

          {/* Social Posts Scheduler */}
          <section className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 flex flex-col gap-gutter-lg">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  campaign
                </span>
              </div>
              <h3 className="font-title text-title-lg text-light-on-surface">
                Scheduled &amp; Published Campaigns
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
              {seoSocial.socialPosts.map((post) => (
                <article
                  key={post.id}
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    {post.image && (
                      <div className="h-36 bg-light-surface-container overflow-hidden">
                        <img
                          src={post.image}
                          alt={post.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="p-gutter-md flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-label-sm text-light-primary">
                          {post.platform}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-label text-label-sm ${
                            post.status === 'Published'
                              ? 'bg-success-container text-on-success-container'
                              : post.status === 'Scheduled'
                                ? 'bg-info-container text-on-info-container'
                                : 'bg-light-surface-container text-light-on-surface-variant'
                          }`}
                        >
                          {post.status}
                        </span>
                      </div>
                      <h4 className="font-title text-title-md text-light-on-surface">
                        {post.title}
                      </h4>
                      <p className="font-body text-body-sm text-light-on-surface-variant line-clamp-3">
                        {post.caption}
                      </p>
                      <p className="font-mono text-label-sm text-light-outline">
                        {post.scheduledFor}
                      </p>
                    </div>
                  </div>
                  <div className="px-gutter-md py-gutter-sm border-t border-light-outline-variant/40 flex items-center justify-between gap-2 bg-light-surface-container-lowest">
                    <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                      ♥ {post.likes} · ↗ {post.clicks} clicks
                    </span>
                    <div className="flex items-center gap-2">
                      {post.status !== 'Published' && (
                        <button
                          type="button"
                          onClick={() => handlePublishPost(post.id)}
                          className="font-label text-label-sm text-success hover:underline"
                        >
                          Publish Now
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeletePost(post.id)}
                        className="font-label text-label-sm text-light-error hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: SEO & SEARCH RANKING STUDIO */}
      {tab === 'seo' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          {/* Left: On-page SEO + Local Business JSON-LD */}
          <form
            onSubmit={handleSaveSeo}
            className="lg:col-span-6 rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-md bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    travel_explore
                  </span>
                </div>
                <div>
                  <h3 className="font-title text-title-lg text-light-on-surface">
                    Storefront SEO &amp; Google Local Rank Config
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Control Google search titles, meta tags, and LocalBusiness Schema.org markup
                  </p>
                </div>
              </div>
              <div className="px-3 py-1.5 rounded-md bg-success-container text-on-success-container text-center shrink-0">
                <p className="font-label text-label-sm">SEO Health</p>
                <p className="font-display text-title-lg tabular-nums">{seoScore}/100</p>
              </div>
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label className="font-label text-label-md">Meta Title</label>
                <span className="font-mono text-label-sm text-light-on-surface-variant">
                  {siteTitle.length} chars
                </span>
              </div>
              <input
                type="text"
                value={siteTitle}
                onChange={(e) => setSiteTitle(e.target.value)}
                className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label className="font-label text-label-md">Meta Description</label>
                <span className="font-mono text-label-sm text-light-on-surface-variant">
                  {metaDesc.length} chars
                </span>
              </div>
              <textarea
                rows={3}
                value={metaDesc}
                onChange={(e) => setMetaDesc(e.target.value)}
                className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
            </div>

            <div>
              <label className="block font-label text-label-md mb-1">Canonical Domain URL</label>
              <input
                type="url"
                value={canonicalUrl}
                onChange={(e) => setCanonicalUrl(e.target.value)}
                className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-gutter-sm">
              <label className="flex items-center gap-2 p-gutter-sm rounded-md bg-light-surface-container-low border border-light-outline-variant/50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sitemapEnabled}
                  onChange={(e) => setSitemapEnabled(e.target.checked)}
                  className="w-4 h-4 accent-light-primary"
                />
                <span className="font-label text-label-sm">Auto XML Sitemap</span>
              </label>
              <label className="flex items-center gap-2 p-gutter-sm rounded-md bg-light-surface-container-low border border-light-outline-variant/50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={indexingEnabled}
                  onChange={(e) => setIndexingEnabled(e.target.checked)}
                  className="w-4 h-4 accent-light-primary"
                />
                <span className="font-label text-label-sm">Allow Google Indexing</span>
              </label>
            </div>

            {/* Live Google SERP Preview */}
            <div className="rounded-md bg-light-surface-container-low p-gutter-md border border-light-outline-variant/50">
              <p className="font-label text-label-sm text-light-on-surface-variant mb-1">
                Live Google Search Preview
              </p>
              <p className="font-mono text-label-sm text-success truncate">{canonicalUrl}</p>
              <p className="font-title text-title-md text-info line-clamp-1">{siteTitle}</p>
              <p className="font-body text-body-sm text-light-on-surface-variant line-clamp-2 mt-0.5">
                {metaDesc}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm pt-2 border-t border-light-outline-variant/40">
              <div>
                <label className="block font-label text-label-sm mb-1">Schema Business Name</label>
                <input
                  type="text"
                  value={bizName}
                  onChange={(e) => setBizName(e.target.value)}
                  className="w-full px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm mb-1">Phone</label>
                <input
                  type="text"
                  value={bizPhone}
                  onChange={(e) => setBizPhone(e.target.value)}
                  className="w-full px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-label text-label-sm mb-1">City &amp; Address Locality</label>
                <input
                  type="text"
                  value={bizCity}
                  onChange={(e) => setBizCity(e.target.value)}
                  className="w-full px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm mb-1">Opening Hours</label>
                <input
                  type="text"
                  value={bizHours}
                  onChange={(e) => setBizHours(e.target.value)}
                  className="w-full px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm mb-1">Price Range</label>
                <input
                  type="text"
                  value={bizPrice}
                  onChange={(e) => setBizPrice(e.target.value)}
                  className="w-full px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container"
            >
              Save SEO &amp; Schema Config
            </button>
          </form>

          {/* Right: Keyword Rank Tracker + JSON-LD preview */}
          <div className="lg:col-span-6 flex flex-col gap-gutter-lg">
            <section className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col gap-gutter-md">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    trending_up
                  </span>
                </div>
                <div>
                  <h3 className="font-title text-title-lg text-light-on-surface">
                    Target Keyword Rankings
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Track and manage local search keywords to rank #1 in Renukoot &amp; Sonbhadra
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                {seoSocial.keywords.map((kw) => (
                  <div
                    key={kw.id}
                    className="rounded-md bg-light-surface-container-low border border-light-outline-variant/50 p-gutter-md flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-title text-title-md text-light-on-surface">{kw.keyword}</p>
                      <p className="font-mono text-label-sm text-light-on-surface-variant">
                        Page: {kw.targetPage} · {kw.monthlySearches.toLocaleString('en-IN')}/mo searches
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-full font-label text-label-sm ${
                          kw.currentRank <= 3
                            ? 'bg-success-container text-on-success-container'
                            : kw.currentRank <= 7
                              ? 'bg-warning-container text-on-warning-container'
                              : 'bg-light-surface-container text-light-on-surface-variant'
                        }`}
                      >
                        Rank #{kw.currentRank}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleUpdateKeywordRank(kw.id, -1)}
                        className="px-2 py-0.5 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm"
                        title="Improve rank"
                      >
                        ▲
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateKeywordRank(kw.id, 1)}
                        className="px-2 py-0.5 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm"
                        title="Lower rank"
                      >
                        ▼
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteKeyword(kw.id)}
                        className="font-label text-label-sm text-light-error hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleAddKeyword}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-light-outline-variant/40"
              >
                <input
                  type="text"
                  required
                  value={newKwText}
                  onChange={(e) => setNewKwText(e.target.value)}
                  placeholder="New target keyword..."
                  className="sm:col-span-5 px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                />
                <input
                  type="text"
                  value={newKwPage}
                  onChange={(e) => setNewKwPage(e.target.value)}
                  placeholder="/#catering"
                  className="sm:col-span-3 px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                />
                <input
                  type="number"
                  min={1}
                  value={newKwRank}
                  onChange={(e) => setNewKwRank(e.target.value)}
                  placeholder="Rank"
                  className="sm:col-span-2 px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 px-gutter-sm py-gutter-xs rounded-md bg-light-primary text-light-on-primary font-label text-label-sm"
                >
                  + Add
                </button>
              </form>
            </section>

            <section className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60">
              <h4 className="font-title text-title-md text-light-on-surface mb-2">
                Generated Schema.org JSON-LD Preview
              </h4>
              <pre className="p-gutter-md rounded-md bg-light-inverse-surface text-light-inverse-on-surface font-mono text-label-sm overflow-x-auto leading-relaxed">
                {jsonLdPreview}
              </pre>
            </section>
          </div>
        </div>
      )}

      {/* Schedule Social Post Modal */}
      {postModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-light-on-surface/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg bg-light-primary text-light-on-primary flex items-center justify-between">
              <h3 className="font-headline text-headline-md">Schedule Social Media Post</h3>
              <button
                type="button"
                onClick={() => setPostModalOpen(false)}
                className="p-1 rounded-full hover:bg-light-primary-container"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleCreatePost} className="p-gutter-xl flex flex-col gap-gutter-md">
              <div className="grid grid-cols-2 gap-gutter-sm">
                <div>
                  <label className="block font-label text-label-md mb-1">Platform</label>
                  <select
                    value={postPlatform}
                    onChange={(e) => setPostPlatform(e.target.value)}
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                  >
                    <option value="Instagram">Instagram</option>
                    <option value="Facebook">Facebook</option>
                    <option value="Google Business">Google Business</option>
                    <option value="WhatsApp Channel">WhatsApp Channel</option>
                    <option value="YouTube">YouTube</option>
                  </select>
                </div>
                <div>
                  <label className="block font-label text-label-md mb-1">Status</label>
                  <select
                    value={postStatus}
                    onChange={(e) => setPostStatus(e.target.value as SocialPost['status'])}
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                  >
                    <option value="Scheduled">Scheduled</option>
                    <option value="Published">Publish Now</option>
                    <option value="Draft">Draft</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-label text-label-md mb-1">Post Headline</label>
                <input
                  type="text"
                  required
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  placeholder="e.g. Sunday Family Gelato Tub Offer"
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
              </div>
              <div>
                <label className="block font-label text-label-md mb-1">Caption &amp; Hashtags</label>
                <textarea
                  rows={3}
                  value={postCaption}
                  onChange={(e) => setPostCaption(e.target.value)}
                  placeholder="Write post caption and #Renukoot #OneMoreScoop hashtags..."
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
              </div>
              <div className="grid grid-cols-2 gap-gutter-sm items-end">
                <div>
                  <label className="block font-label text-label-md mb-1">Schedule Date/Time</label>
                  <input
                    type="text"
                    value={postDate}
                    onChange={(e) => setPostDate(e.target.value)}
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                  />
                </div>
                <div>
                  <input
                    ref={postFileRef}
                    type="file"
                    accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                    onChange={handlePostFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingPostImage}
                    onClick={() => postFileRef.current?.click()}
                    className="w-full py-gutter-sm px-gutter-md rounded-md border border-light-outline-variant bg-light-surface-container-low font-label text-label-sm cursor-pointer disabled:opacity-60"
                  >
                    {uploadingPostImage
                      ? 'Uploading to ImageKit...'
                      : postImage
                      ? 'Change Creative (PNG/JPG)'
                      : 'Upload Creative (ImageKit)'}
                  </button>
                </div>
              </div>
              <div className="rounded-md border border-light-outline-variant/60 bg-light-surface-container-low/50 p-2.5 flex flex-col gap-2">
                <ImageUrlInputBar
                  compact
                  label="Or Paste Creative Image URL"
                  initialValue={postImage && !postImage.startsWith('data:') ? postImage : ''}
                  onApply={(url, provider) => {
                    setPostImage(url);
                    showToast(`Creative URL set (${provider})`);
                  }}
                  onError={(msg) => showToast(msg)}
                />
                {postImage && (
                  <div className="flex items-center gap-2.5 pt-1">
                    <img
                      src={postImage}
                      alt="Social creative preview"
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded object-cover border border-light-outline-variant bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setPostImage(undefined)}
                      className="font-label text-label-sm text-light-error hover:underline cursor-pointer"
                    >
                      Remove Creative
                    </button>
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-gutter-sm pt-2">
                <button
                  type="button"
                  onClick={() => setPostModalOpen(false)}
                  className="px-gutter-lg py-gutter-sm rounded-full border border-light-outline-variant font-label text-label-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-gutter-xl py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md"
                >
                  Save Post
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
