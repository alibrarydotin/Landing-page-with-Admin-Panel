import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Coffee,
  Download,
  ExternalLink,
  FileText,
  Flame,
  Heart,
  Leaf,
  MapPin,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  Outlet,
  StoreSettings,
  StorefrontCraftPillarIcon,
  TrustCredential,
  TrustCredentialCategory,
} from '../../types/oms';
import {
  HERO_SIGNATURE_FEAST_IMAGE,
  STORE_LOCATION,
  StorefrontRoute,
} from '../../types/storefront';
import { resolveSlotLogoInfo } from '../../utils/logoResolver';
import { getOutletOperatingStatus } from '../../utils/outletHours';
import { useServerClock } from '../../utils/serverTime';
import { downloadCredentialPdf } from '../../utils/pdfReportEngine';
import { resolveCraftPillars } from '../../utils/storefrontLists';
import { PdfThumbnailPreview } from '../PdfThumbnailPreview';
import { StoreLocationMap, buildDirectionsUrl, buildPlaceUrl } from '../StoreLocationMap';

interface AboutContactViewProps {
  mode: 'about' | 'contact' | 'certifications';
  outlets: Outlet[];
  settings: StoreSettings;
  trustCredentials: TrustCredential[];
  onNavigate: (route: StorefrontRoute) => void;
  onViewCredential: (cred: TrustCredential) => void;
  onSubmitContactInquiry?: (payload: { name: string; phone: string; message: string }) => void;
}

function renderCraftPillarIcon(icon: StorefrontCraftPillarIcon) {
  switch (icon) {
    case 'coffee':
      return <Coffee className="w-5 h-5" />;
    case 'flame':
      return <Flame className="w-5 h-5" />;
    case 'award':
      return <Award className="w-5 h-5" />;
    case 'heart':
      return <Heart className="w-5 h-5" />;
    case 'leaf':
      return <Leaf className="w-5 h-5" />;
    case 'shield':
      return <ShieldCheck className="w-5 h-5" />;
    case 'star':
      return <Star className="w-5 h-5" />;
    case 'sparkles':
    default:
      return <Sparkles className="w-5 h-5" />;
  }
}

export function AboutContactView({
  mode,
  outlets,
  settings,
  trustCredentials,
  onNavigate,
  onViewCredential,
  onSubmitContactInquiry,
}: AboutContactViewProps) {
  const theme = settings.theme;
  const resolvedMapPinLogo = resolveSlotLogoInfo(theme, 'storeMapPin');
  const flagship = outlets[0];
  const { nowMs } = useServerClock(30_000);
  const flagshipStatus = getOutletOperatingStatus(
    flagship ?? { hours: STORE_LOCATION.hours, onlineOrderingOpen: true },
    nowMs
  );
  const aboutHeroImage =
    theme.heroSlides?.find((s) => s.active && s.imageUrl)?.imageUrl ||
    HERO_SIGNATURE_FEAST_IMAGE;
  const [certFilter, setCertFilter] = useState<'All' | TrustCredentialCategory>('All');
  const [inqName, setInqName] = useState('');
  const [inqPhone, setInqPhone] = useState('');
  const [inqMessage, setInqMessage] = useState('');
  const [inqSent, setInqSent] = useState(false);

  const publicCreds = useMemo(
    () => trustCredentials.filter((c) => c.showOnLandingPage),
    [trustCredentials]
  );

  const filteredCreds = useMemo(() => {
    if (certFilter === 'All') return publicCreds;
    return publicCreds.filter((c) => c.category === certFilter);
  }, [publicCreds, certFilter]);

  const handleSendContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inqName.trim() || !inqPhone.trim() || !inqMessage.trim()) return;
    onSubmitContactInquiry?.({
      name: inqName.trim(),
      phone: inqPhone.trim(),
      message: inqMessage.trim(),
    });
    setInqSent(true);
    setInqMessage('');
  };

  if (mode === 'about') {
    return (
      <div className="flex flex-col relative z-[1]">
        <section className="py-12 sm:py-16 border-b border-[#D7C2B9]/55">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 flex flex-col gap-5">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
                Our Story · Hindalco Shopping Mall, Renukoot
              </p>
              <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#1D1B17] leading-[1.12]">
                Crafted Fresh Daily for Sonbhadra&rsquo;s Sweetest Moments
              </h1>
              <p className="text-sm sm:text-base text-[#52443D] leading-relaxed">
                Born in Renukoot with a simple promise—bring metro-grade Belgian gelato, freshly
                pressed waffles, slow-steeped Chikmagalur cold coffee, and hot Italian pasta under
                one welcoming roof.
              </p>
              <p className="text-sm text-[#52443D] leading-relaxed">
                Whether it is a late-evening waffle run after work, a family birthday cake pickup,
                or a 250-guest live gelato cart at your wedding lawn, every scoop is crafted to
                bring a little more happiness.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('menu')}
                  className="px-6 py-2.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  Explore 50+ Menu Items
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('certifications')}
                  className="px-6 py-2.5 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#F9F3EB] text-xs font-semibold text-[#411902] cursor-pointer"
                >
                  View FSSAI &amp; Awards
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-3xl overflow-hidden border border-[#D7C2B9] bg-[#1D120B] aspect-[4/3] shadow-md">
                {aboutHeroImage?.trim() ? (
                  <img
                    src={aboutHeroImage}
                    alt="One More Scoop dessert kitchen craft spread"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : null}
              </div>
            </div>
          </div>
        </section>

        {/* 3 CRAFT PILLARS */}
        <section className="py-12 sm:py-16 bg-[#F9F3EB]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
                Three Craft Pillars
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1D1B17] mt-1">
                What Goes Into Every Batch
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {resolveCraftPillars(settings).map((pillar, idx) => (
                <article
                  key={`${pillar.title}-${idx}`}
                  className="rounded-2xl bg-white border border-[#D7C2B9]/80 p-6 flex flex-col gap-3"
                >
                  <div className="w-11 h-11 rounded-2xl bg-[#F9F3EB] text-[#411902] flex items-center justify-center">
                    {renderCraftPillarIcon(pillar.icon)}
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#1D1B17]">
                    {pillar.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#52443D] leading-relaxed">
                    {pillar.text}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (mode === 'certifications') {
    return (
      <div className="flex flex-col py-12 sm:py-16 relative z-[1]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
                Verified Food Safety &amp; Recognition
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1D1B17] mt-1">
                Licences, Certifications &amp; Awards
              </h1>
              <p className="text-sm text-[#52443D] mt-1.5 max-w-2xl">
                100% transparent hygiene and regulatory records—click any document to inspect or
                download the official PDF.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#1E6B43]">
              <ShieldCheck className="w-4 h-4" />
              <span>FSSAI {settings.fssaiNo || '12725042000188'}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                'All',
                'Food Licence',
                'Quality Certification',
                'Business Registration',
                'Award & Recognition',
              ] as const
            ).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCertFilter(cat)}
                className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  certFilter === cat
                    ? 'bg-[#411902] text-white'
                    : 'bg-[#F3EDE5] text-[#52443D] hover:bg-[#E7DDD1]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredCreds.map((cred) => (
              <article
                key={cred.id}
                className="rounded-3xl bg-white border border-[#D7C2B9]/80 p-6 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start gap-4">
                  <PdfThumbnailPreview
                    credential={cred}
                    settings={settings}
                    outlet={flagship}
                    onClick={() => onViewCredential(cred)}
                    size="md"
                    accentColor={theme.primaryColor}
                  />
                  <div className="min-w-0 flex flex-col gap-1">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E6B43]">
                      {cred.category === 'Award & Recognition' ? (
                        <Award className="w-3.5 h-3.5 text-[#C98A1A]" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>{cred.category}</span>
                    </span>
                    <h3 className="font-display text-base font-bold text-[#1D1B17] leading-snug">
                      {cred.title}
                    </h3>
                    <p className="font-mono text-xs text-[#85746C] truncate">
                      {cred.registrationNo}
                    </p>
                    <p className="text-xs text-[#52443D] mt-1 line-clamp-2">
                      {cred.issuingAuthority}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-[#52443D] leading-relaxed">{cred.description}</p>

                <div className="pt-3 border-t border-[#D7C2B9]/50 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onViewCredential(cred)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Inspect PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void downloadCredentialPdf({
                        credential: cred,
                        settings,
                        outlet: flagship,
                      })
                    }
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-3.5 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#F9F3EB] text-xs font-semibold text-[#411902] cursor-pointer"
                    aria-label={`Download ${cred.title} PDF`}
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // CONTACT VIEW (#contact)
  return (
    <div className="flex flex-col relative z-[1]">
      <section className="py-12 sm:py-16 border-b border-[#D7C2B9]/55">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
                Visit Our Parlour or Say Hello
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1D1B17] mt-1">
                Contact &amp; Flagship Location
              </h1>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <a
                href={flagship ? buildDirectionsUrl(flagship) : STORE_LOCATION.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold whitespace-nowrap"
              >
                <span>Get Directions</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
              <a
                href={flagship ? buildPlaceUrl(flagship) : STORE_LOCATION.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full border border-[#D7C2B9] bg-white text-xs font-semibold text-[#411902] hover:bg-[#F9F3EB] whitespace-nowrap"
              >
                <span>Open Google Maps</span>
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
            <div className="rounded-2xl bg-white border border-[#D7C2B9]/80 p-5 sm:p-6 flex items-start gap-3.5 min-w-0 overflow-hidden">
              <div className="w-10 h-10 rounded-full bg-[#F9F3EB] text-[#A5374F] flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#85746C]">
                  Flagship Address
                </p>
                <p className="text-sm font-semibold text-[#1D1B17] mt-1.5 leading-relaxed break-words">
                  {flagship?.address || STORE_LOCATION.address}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#D7C2B9]/80 p-5 sm:p-6 flex items-start gap-3.5 min-w-0 overflow-hidden">
              <div className="w-10 h-10 rounded-full bg-[#F9F3EB] text-[#411902] flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#85746C]">
                    Parlour Hours
                  </p>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide whitespace-nowrap ${
                      flagshipStatus.isOpen
                        ? 'bg-[#ECFDF5] text-[#1E6B43]'
                        : flagshipStatus.state === 'closed'
                          ? 'bg-[#FFF1F2] text-[#9F1239]'
                          : 'bg-[#FEF3C7] text-[#92400E]'
                    }`}
                  >
                    {flagshipStatus.statusText}
                  </span>
                </div>
                <p className="font-mono text-sm font-bold text-[#1D1B17] mt-1.5 leading-snug break-words">
                  {flagship?.hours || STORE_LOCATION.hours}
                </p>
                <p className="text-xs text-[#52443D] mt-1 leading-relaxed">
                  {flagshipStatus.nextChangeText
                    ? `${flagshipStatus.nextChangeText} · Dine-in & Delivery`
                    : 'Open all 7 days · Dine-in & Delivery'}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#D7C2B9]/80 p-5 sm:p-6 flex items-start gap-3.5 min-w-0 overflow-hidden sm:col-span-2 lg:col-span-1">
              <div className="w-10 h-10 rounded-full bg-[#F9F3EB] text-[#1E6B43] flex items-center justify-center shrink-0">
                <Phone className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#85746C]">
                  Order &amp; Party Desk
                </p>
                <a
                  href={`tel:${(flagship?.phone || STORE_LOCATION.phone).replace(/\s+/g, '')}`}
                  className="font-mono text-[15px] sm:text-base font-bold text-[#411902] mt-1.5 inline-block hover:underline whitespace-nowrap tabular-nums"
                >
                  {flagship?.phone || STORE_LOCATION.phone}
                </a>
                <p className="text-xs text-[#52443D] mt-1 break-all">
                  {theme.footerEmail || STORE_LOCATION.email}
                </p>
              </div>
            </div>
          </div>

          {theme.footerShowMapSection !== false && (
            <StoreLocationMap
              outlets={outlets}
              googleMapEmbedUrl={theme.googleMapEmbedUrl}
              pinLogoUrl={resolvedMapPinLogo.src}
              pinShape={resolvedMapPinLogo.shape}
              primaryColor={theme.primaryColor}
              secondaryColor={theme.secondaryColor}
              surfaceColor={theme.surfaceColor}
              displayFont={theme.displayFont}
              borderRadius="16px"
            />
          )}
        </div>
      </section>

      {/* CONTACT INQUIRY FORM */}
      <section className="py-12 sm:py-16 bg-[#F9F3EB]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-white border border-[#D7C2B9] p-6 sm:p-9 shadow-sm flex flex-col gap-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
                Direct Message
              </p>
              <h2 className="font-display text-2xl font-bold text-[#1D1B17] mt-1">
                Send a Contact Inquiry
              </h2>
            </div>

            {inqSent && (
              <div className="rounded-2xl bg-[#ECFDF5] border border-[#1E6B43]/30 p-4 text-sm font-medium text-[#1E6B43]">
                Thank you, {inqName}! Our Renukoot parlour team received your message and will reply shortly.
              </div>
            )}

            <form onSubmit={handleSendContact} className="flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                  <span>Your Name</span>
                  <input
                    type="text"
                    value={inqName}
                    onChange={(e) => setInqName(e.target.value)}
                    placeholder="Full name"
                    required
                    className="h-11 px-3.5 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-sm text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                  <span>Phone / WhatsApp</span>
                  <input
                    type="tel"
                    value={inqPhone}
                    onChange={(e) => setInqPhone(e.target.value)}
                    placeholder="+91 98XXX XXXXX"
                    required
                    className="h-11 px-3.5 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-sm text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                <span>Message (Custom Cake, Table Booking, Feedback)</span>
                <textarea
                  rows={3}
                  value={inqMessage}
                  onChange={(e) => setInqMessage(e.target.value)}
                  placeholder="How can we make your visit or celebration sweeter?"
                  required
                  className="p-3.5 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-sm text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                />
              </label>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Message</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
