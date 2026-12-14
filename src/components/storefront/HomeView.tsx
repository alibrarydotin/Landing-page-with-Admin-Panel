import { ArrowRight, Award, CheckCircle2, Crown, ExternalLink, MapPin, PartyPopper, Quote, ShieldCheck, Star } from 'lucide-react';
import { STITCH_LOGO_URL } from '../../data/seedData';
import {
  CustomerReview,
  MenuItem,
  Outlet,
  StoreSettings,
  TrustCredential,
} from '../../types/oms';
import {
  STORE_LOCATION,
  StorefrontRoute,
} from '../../types/storefront';
import {
  getButtonInlineStyle,
  getCardEffectClasses,
  getCardInlineStyle,
  getCardRadiusPx,
} from '../../utils/themeEffects';
import { CinematicHeroCarousel } from '../CinematicHeroCarousel';
import { MenuThumbnail } from '../MenuThumbnail';
import { PdfThumbnailPreview } from '../PdfThumbnailPreview';
import { StoreLocationMap, buildDirectionsUrl } from '../StoreLocationMap';
import { ProductCard } from './ProductCard';

interface HomeViewProps {
  settings: StoreSettings;
  menuItems: MenuItem[];
  menuCategories: string[];
  reviews: CustomerReview[];
  outlets: Outlet[];
  trustCredentials: TrustCredential[];
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  onQuickAdd: (item: MenuItem) => void;
  onCustomize: (item: MenuItem) => void;
  onNavigate: (route: StorefrontRoute) => void;
  onSelectCategoryAndGoMenu: (category: string) => void;
  onViewCredential: (cred: TrustCredential) => void;
}

export function HomeView({
  settings,
  menuItems,
  menuCategories,
  reviews,
  outlets,
  trustCredentials,
  favorites,
  onToggleFavorite,
  onQuickAdd,
  onCustomize,
  onNavigate,
  onSelectCategoryAndGoMenu,
  onViewCredential,
}: HomeViewProps) {
  const theme = settings.theme;
  const logoSrc = theme.brandLogoUrl || STITCH_LOGO_URL;
  const flagship = outlets[0];

  const availableItems = menuItems.filter((m) => m.available);
  const bestSellers = (availableItems.filter((m) => m.popular).length >= 4
    ? availableItems.filter((m) => m.popular)
    : availableItems
  ).slice(0, 4);

  const topCategories = menuCategories.slice(0, 5).map((cat) => {
    const itemsInCat = availableItems.filter((m) => m.category === cat);
    const rep = itemsInCat.find((m) => m.image) ?? itemsInCat[0];
    return {
      category: cat,
      count: itemsInCat.length,
      rep,
    };
  });

  const approvedReviews = reviews.filter((r) => r.approved);
  const topReviews = approvedReviews.slice(0, 3);
  const avgRating =
    approvedReviews.length > 0
      ? (approvedReviews.reduce((sum, r) => sum + r.rating, 0) / approvedReviews.length).toFixed(1)
      : '5.0';

  const homeCredentials = trustCredentials
    .filter((c) => c.showOnLandingPage)
    .slice(0, 4);

  const flagshipPill = (
    <div className="inline-flex items-center gap-3 px-4 py-2 rounded-full bg-white/95 backdrop-blur-sm border border-[#D7C2B9]/60 text-[#1D1B17] shadow-lg">
      <img
        src={logoSrc}
        alt="One More Scoop"
        referrerPolicy="no-referrer"
        className="h-9 w-12 rounded-md object-contain shrink-0"
      />
      <span className="h-5 w-px bg-[#D7C2B9]/80 shrink-0" aria-hidden="true" />
      <MapPin className="w-4 h-4 text-[#A5374F] shrink-0" />
      <span className="font-title text-xs sm:text-[13px] font-semibold text-[#411902] whitespace-nowrap">
        {STORE_LOCATION.shortTag}
      </span>
    </div>
  );

  const cardCls = getCardEffectClasses(theme);
  const cardStyle = getCardInlineStyle(theme);
  const cardRadius = `${getCardRadiusPx(theme)}px`;
  const headingStyle = { fontFamily: `"${theme.displayFont}", Georgia, serif` };

  const heroCtaButtons = (
    <div className="flex flex-wrap items-center gap-3 pt-1">
      <button
        type="button"
        onClick={() => onNavigate('menu')}
        className="inline-flex items-center gap-2 rounded-full px-6 py-3 bg-[#FEB693] hover:bg-white text-[#411902] font-title text-sm font-bold shadow-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <span>Order Online</span>
        <ArrowRight className="w-4 h-4 shrink-0" />
      </button>

      <button
        type="button"
        onClick={() => onNavigate('top-picks')}
        className="inline-flex items-center gap-2 rounded-full px-6 py-3 bg-[#1D140E]/60 hover:bg-white/15 border border-white/35 backdrop-blur-sm text-white font-title text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Crown className="w-4 h-4 text-[#FEB693] shrink-0" />
        <span>Most Loved Picks</span>
      </button>
    </div>
  );

  return (
    <div
      className="flex flex-col relative z-[1]"
      style={{
        fontFamily: `"${theme.bodyFont}", Raleway, sans-serif`,
      }}
    >
      {/* ADMIN-CONTROLLED 3-SLIDE CINEMATIC HERO CAROUSEL */}
      {settings.heroBannerActive ? (
        <CinematicHeroCarousel
          theme={theme}
          headline={settings.heroHeadline}
          fullBleed
          borderRadius="0px"
          beforeHeadline={flagshipPill}
        >
          {heroCtaButtons}
        </CinematicHeroCarousel>
      ) : (
        <section
          className="w-full py-12 sm:py-16 border-b border-[#D7C2B9]/60 bg-[#1D140E]"
          style={{ backgroundColor: theme.primaryColor }}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col items-start gap-5 text-white">
            {flagshipPill}
            <h1
              className="font-bold leading-[1.12] max-w-2xl text-white drop-shadow-sm"
              style={{
                fontFamily: `"${theme.displayFont}", Georgia, serif`,
                fontSize: 'clamp(2.25rem, 4.4vw, 3.5rem)',
              }}
            >
              {settings.heroHeadline}
            </h1>
            <p
              className="text-sm sm:text-base text-[#FFE6D8] max-w-lg"
              style={{ fontFamily: `"${theme.bodyFont}", Raleway, sans-serif` }}
            >
              {theme.heroSubheadline}
            </p>
            {heroCtaButtons}
          </div>
        </section>
      )}

      {/* SECTION 1: 5-CATEGORY QUICK GRID */}
      <section className="py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1D1B17]" style={headingStyle}>
                Curated Café &amp; Dessert Categories
              </h2>
              <p className="text-sm text-[#52443D] mt-1">
                {availableItems.length} handcrafted items across every category—customise scoops,
                pastas, toppings, and gift notes.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectCategoryAndGoMenu('All')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              style={{ color: theme.secondaryColor }}
            >
              <span>View Full Menu ({availableItems.length} Items)</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 sm:gap-5">
            {topCategories.map(({ category, count, rep }) => (
              <button
                key={category}
                type="button"
                onClick={() => onSelectCategoryAndGoMenu(category)}
                className={`group overflow-hidden text-left cursor-pointer flex flex-col ${cardCls}`}
                style={cardStyle}
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#F9F3EB]">
                  {rep ? (
                    <MenuThumbnail
                      item={rep}
                      className="w-full h-full transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : null}
                </div>
                <div className="p-3.5 sm:p-4 flex flex-col gap-0.5">
                  <span className="font-display text-base font-bold text-[#1D1B17] truncate" style={headingStyle}>
                    {category}
                  </span>
                  <span className="font-mono text-xs text-[#85746C] tabular-nums">
                    {count} Varieties
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 2: 4 SIGNATURE BEST SELLERS */}
      <section className="bg-[#F9F3EB]/75 py-14 sm:py-16 border-y border-[#D7C2B9]/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p
                className="text-xs font-semibold uppercase tracking-[0.16em]"
                style={{ color: theme.secondaryColor }}
              >
                Renukoot Signature Favourites
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1D1B17] mt-1" style={headingStyle}>
                4 Signature Best Sellers
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('menu')}
              className="px-5 py-2.5 border border-[#D7C2B9] bg-white text-xs font-semibold transition-colors cursor-pointer"
              style={{
                color: theme.primaryColor,
                borderRadius: getButtonInlineStyle(theme, 'primary').borderRadius,
              }}
            >
              Explore Full Menu
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {bestSellers.map((item) => (
              <ProductCard
                key={item.id}
                item={item}
                theme={theme}
                isFavorite={favorites.includes(item.id)}
                onToggleFavorite={onToggleFavorite}
                onQuickAdd={onQuickAdd}
                onCustomize={onCustomize}
              />
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 3: 2 EDITORIAL FEATURE CARDS */}
      <section className="py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          <article
            className="text-white p-8 sm:p-10 flex flex-col justify-between gap-6 overflow-hidden relative shadow-sm"
            style={{
              backgroundColor: theme.primaryColor,
              borderRadius: cardRadius,
            }}
          >
            <div className="flex flex-col gap-3">
              <div
                className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em]"
                style={{ color: theme.ctaColor || '#FEB693' }}
              >
                <PartyPopper className="w-4 h-4" />
                <span>Events Gallery &amp; Live Carts</span>
              </div>
              <h3 className="font-display text-2xl sm:text-3xl font-bold leading-snug" style={headingStyle}>
                Illuminated Gelato Carts &amp; Celebration Styling
              </h3>
              <p className="text-sm text-white/80 leading-relaxed max-w-md">
                Explore our birthday, wedding, corporate, and school fest photo reel—and book your
                custom setup with up to 25% bulk tier savings and branded One More Scoop balloons.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('catering')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold hover:opacity-95 transition-opacity cursor-pointer"
                style={getButtonInlineStyle(theme, 'cta')}
              >
                <span>Book Event Catering</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('food-exhibition')}
                className="px-4 py-2.5 border border-[#FEB693]/55 text-[#FEB693] hover:bg-[#FEB693]/15 text-xs font-semibold transition-colors cursor-pointer"
                style={{ borderRadius: getButtonInlineStyle(theme, 'cta').borderRadius }}
              >
                Food Exhibition
              </button>
              <button
                type="button"
                onClick={() => onNavigate('events')}
                className="px-4 py-2.5 border border-white/25 text-white text-xs font-semibold hover:bg-white/10 transition-colors cursor-pointer"
                style={{ borderRadius: getButtonInlineStyle(theme, 'cta').borderRadius }}
              >
                Events Gallery
              </button>
            </div>
          </article>

          <article
            className={`p-8 sm:p-10 flex flex-col justify-between gap-6 ${cardCls}`}
            style={{
              ...cardStyle,
              backgroundColor: '#F9F3EB',
            }}
          >
            <div className="flex flex-col gap-3">
              <div
                className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em]"
                style={{ color: theme.secondaryColor }}
              >
                <Crown className="w-4 h-4" />
                <span>Most Loved Leaderboard</span>
              </div>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#1D1B17] leading-snug" style={headingStyle}>
                Top Picks Hall of Fame &amp; 1-Click Combos
              </h3>
              <p className="text-sm text-[#52443D] leading-relaxed max-w-md">
                See what Renukoot orders most—ranked by real monthly orders and 95%–99% repeat
                loves, paired with 1-click guest combos ready for delivery or pickup.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('top-picks')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold transition-all hover:opacity-95 cursor-pointer"
                style={getButtonInlineStyle(theme, 'primary')}
              >
                <span>Explore Top Picks</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('about')}
                className="px-5 py-2.5 border border-[#D7C2B9] bg-white text-xs font-semibold hover:bg-[#FFF8F0] transition-colors cursor-pointer"
                style={{
                  color: theme.primaryColor,
                  borderRadius: getButtonInlineStyle(theme, 'primary').borderRadius,
                }}
              >
                Read Our Craft Story
              </button>
            </div>
          </article>
        </div>
      </section>

      {/* SECTION 4: LOCAL CUSTOMER REVIEWS PREVIEW */}
      <section className="bg-[#F9F3EB]/75 py-14 sm:py-16 border-y border-[#D7C2B9]/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p
                className="text-xs font-semibold uppercase tracking-[0.16em]"
                style={{ color: theme.secondaryColor }}
              >
                {approvedReviews.length} Verified Guest Reviews · {avgRating} / 5.0
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1D1B17] mt-1" style={headingStyle}>
                Loved Across Renukoot &amp; Sonbhadra
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reviews')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold cursor-pointer"
              style={{ color: theme.secondaryColor }}
            >
              <span>Read All Reviews &amp; Write Yours</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {topReviews.map((rev) => (
              <article
                key={rev.id}
                className={`relative overflow-hidden p-6 sm:p-7 flex flex-col justify-between gap-5 ${cardCls}`}
                style={cardStyle}
              >
                {rev.featured && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#C98A1A]/80 to-transparent"
                  />
                )}

                <div className="flex flex-col gap-3.5">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#D7C2B9]/40">
                    <div
                      className="flex items-center gap-2"
                      aria-label={`Rated ${rev.rating} out of 5 stars`}
                    >
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star
                            key={n}
                            className={`w-4 h-4 ${
                              n <= rev.rating
                                ? 'text-[#C88412] fill-[#E2A52B]'
                                : 'text-[#DCCBC0] fill-[#F4ECE2]'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="font-mono text-xs font-bold text-[#411902] tabular-nums">
                        {rev.rating}.0
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E6B43]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Verified Guest</span>
                    </span>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <Quote className="w-5 h-5 text-[#C98A1A]/45" aria-hidden="true" />
                    <p className="text-[14.5px] text-[#241D18] leading-[1.7]">
                      &ldquo;{rev.quote}&rdquo;
                    </p>
                    {rev.occasionOrOrder && (
                      <p className="text-[11.5px] font-medium text-[#7A6961]">
                        {rev.occasionOrOrder}
                      </p>
                    )}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#D7C2B9]/50 flex items-center gap-3">
                  {rev.customerAvatarUrl ? (
                    <img
                      src={rev.customerAvatarUrl}
                      alt={rev.customerName}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover ring-2 ring-[#C98A1A]/30 border border-white shrink-0 bg-[#F9F1E6]"
                    />
                  ) : (
                    <div
                      className="w-10 h-10 rounded-full bg-gradient-to-br from-[#FBF4EA] to-[#EFE2D2] border border-[#D7C2B9] font-display font-bold text-xs flex items-center justify-center shrink-0"
                      style={{ color: theme.primaryColor }}
                    >
                      {rev.customerName
                        .trim()
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((p) => p[0])
                        .join('')
                        .toUpperCase() || 'OM'}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-sm truncate" style={{ color: theme.primaryColor }}>
                      {rev.customerName}
                    </p>
                    <p className="text-xs text-[#85746C] mt-0.5 truncate">
                      {rev.locality} · {rev.topic}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 5: VERIFIED LICENCES & STORE MAP */}
      <section className="py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-12">
          {/* Interactive Store Map & Directions (Toggled by Admin Footer/Map Settings) */}
          {theme.footerShowMapSection !== false && (
            <div className="flex flex-col gap-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
                    Visit Our Flagship Parlour
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1D1B17] mt-1">
                    Find Us at Hindalco Shopping Mall, Renukoot
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href={flagship ? buildDirectionsUrl(flagship) : STORE_LOCATION.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-white text-xs font-semibold transition-opacity hover:opacity-95"
                    style={{ backgroundColor: theme.primaryColor }}
                  >
                    <span>Google Maps Directions</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onNavigate('contact')}
                    className="px-5 py-2.5 rounded-full border border-[#D7C2B9] bg-white text-xs font-semibold text-[#411902] hover:bg-[#F9F3EB] cursor-pointer"
                  >
                    Contact &amp; Hours
                  </button>
                </div>
              </div>

              <StoreLocationMap
                outlets={outlets}
                googleMapEmbedUrl={theme.googleMapEmbedUrl}
                primaryColor={theme.primaryColor}
                secondaryColor={theme.secondaryColor}
                surfaceColor={theme.surfaceColor}
                displayFont={theme.displayFont}
                borderRadius="16px"
                compact
              />
            </div>
          )}

          {/* Verified FSSAI & Quality Credentials Strip */}
          {homeCredentials.length > 0 && (
            <div className="rounded-3xl bg-white border border-[#D7C2B9]/75 p-6 sm:p-8 flex flex-col gap-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#F9F3EB] text-[#1E6B43] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-display text-xl font-bold text-[#1D1B17]">
                      100% Pure Veg, FSSAI &amp; Quality Assured
                    </h3>
                    <p className="text-xs text-[#52443D] mt-0.5">
                      Inspect our official verified licences &amp; awards PDFs anytime.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('certifications')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F3EDE5] hover:bg-[#411902] hover:text-white text-xs font-semibold text-[#411902] transition-colors cursor-pointer"
                >
                  <Award className="w-4 h-4" />
                  <span>View All Credentials</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {homeCredentials.map((cred) => (
                  <div
                    key={cred.id}
                    className="rounded-2xl border border-[#D7C2B9]/65 bg-[#FFF8F0]/60 p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start gap-3">
                      <PdfThumbnailPreview
                        credential={cred}
                        settings={settings}
                        outlet={outlets[0]}
                        onClick={() => onViewCredential(cred)}
                        size="sm"
                        accentColor={theme.primaryColor}
                      />
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold text-[#1E6B43]">
                          {cred.category}
                        </span>
                        <p className="text-xs font-bold text-[#1D1B17] leading-snug line-clamp-2 mt-0.5">
                          {cred.title}
                        </p>
                        <p className="font-mono text-[11px] text-[#85746C] truncate mt-1">
                          {cred.registrationNo}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onViewCredential(cred)}
                      className="w-full py-2 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#411902] hover:text-white text-xs font-semibold text-[#411902] transition-colors cursor-pointer"
                    >
                      Inspect Official PDF
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
