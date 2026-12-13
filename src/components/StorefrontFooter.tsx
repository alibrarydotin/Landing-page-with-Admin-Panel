import React from 'react';
import { STITCH_LOGO_URL } from '../data/seedData';
import { Outlet, StoreSettings, StorefrontSection } from '../types/oms';
import { buildDirectionsUrl } from './StoreLocationMap';

interface StorefrontFooterProps {
  settings: StoreSettings;
  outlets: Outlet[];
  iconCls: string;
  onNavigateSection: (section: StorefrontSection) => void;
  onJumpToMap: () => void;
  onBrandCopyrightTap?: () => void;
}

export function StorefrontFooter({
  settings,
  outlets,
  iconCls,
  onNavigateSection,
  onJumpToMap,
  onBrandCopyrightTap,
}: StorefrontFooterProps) {
  const theme = settings.theme;
  const flagship = outlets[0];
  const whatsappRaw = (theme.footerWhatsappNumber || flagship?.phone || '+91 8417990890').replace(
    /[^\d]/g,
    ''
  );
  const showSmallLogo = theme.footerShowSmallLogo !== false;

  const navigateTop = (section: StorefrontSection) => {
    onNavigateSection(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer
      className="mt-auto text-white relative overflow-hidden"
      style={{
        background: `linear-gradient(180deg, ${theme.primaryColor} 0%, #240D02 100%)`,
      }}
    >
      {/* Subtle Artisanal Gold Hairline Top Accent */}
      <div
        className="h-1 w-full"
        style={{
          background: `linear-gradient(90deg, ${theme.secondaryColor}, #E6B87A, ${theme.secondaryColor})`,
        }}
      />

      <div className="max-w-7xl mx-auto px-6 sm:px-gutter-xl pt-12 pb-8 flex flex-col gap-10">
        {/* Top Editorial Brand Band with Small Circular Logo */}
        <div className="flex flex-wrap items-center justify-between gap-6 pb-8 border-b border-white/12">
          <div className="flex items-center gap-3.5 min-w-0">
            {showSmallLogo && (
              <div className="w-12 h-12 rounded-full bg-white p-1.5 shadow-md ring-2 ring-amber-200/40 flex items-center justify-center shrink-0 overflow-hidden">
                <img
                  src={theme.brandLogoUrl || STITCH_LOGO_URL}
                  alt="One More Scoop"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
            )}
            <div className="min-w-0">
              <p
                className="text-2xl font-bold tracking-tight leading-none"
                style={{ fontFamily: `"${theme.displayFont}", serif` }}
              >
                One More Scoop
              </p>
              <p className="text-xs text-amber-200/90 mt-1 tracking-wide">
                {theme.footerBadgeText || '100% Pure Veg · Eggless Artisanal Patisserie'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={`https://wa.me/${whatsappRaw}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/12 hover:bg-white/20 text-xs font-semibold text-white transition-colors"
            >
              <span className={`${iconCls} text-base`} aria-hidden="true">
                chat
              </span>
              <span>Order on WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={onJumpToMap}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
              style={{ backgroundColor: theme.secondaryColor }}
            >
              <span className={`${iconCls} text-base`} aria-hidden="true">
                location_on
              </span>
              <span>Find Store on Map</span>
            </button>
          </div>
        </div>

        {/* 4-Column Refined Footer Directory */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 items-start">
          {/* Column 1: Story & Trust */}
          <div className="lg:col-span-4 flex flex-col gap-3.5">
            <h4 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-200/85">
              Our Dessert House
            </h4>
            <p className="text-xs sm:text-[13px] text-white/80 leading-relaxed">
              {theme.footerTagline ||
                'Hand-churned 100% pure veg gelato, warm Belgian waffles, handcrafted eggless cakes & live event catering crafted daily in Renukoot.'}
            </p>
            {settings.fssaiNo && (
              <div className="inline-flex items-center gap-1.5 self-start px-3 py-1 rounded-md bg-white/8 border border-white/15 font-mono text-[11px] text-white/95">
                <span className={`${iconCls} text-sm text-amber-300`} aria-hidden="true">
                  verified_user
                </span>
                <span>FSSAI Lic: {settings.fssaiNo}</span>
              </div>
            )}
          </div>

          {/* Column 2: Explore Navigation */}
          <div className="lg:col-span-2 flex flex-col gap-3">
            <h4 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-200/85">
              Explore
            </h4>
            <ul className="flex flex-col gap-2 text-xs text-white/80">
              {(
                [
                  { id: 'menu', label: 'Menu & Desserts' },
                  { id: 'decor', label: 'Party & Event Decor' },
                  { id: 'catering', label: 'Event Catering Studio' },
                  { id: 'reviews', label: 'Customer Feedback' },
                  { id: 'certifications', label: 'Licences & Awards' },
                  { id: 'account', label: 'Scoop Club Account' },
                ] as const
              ).map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => navigateTop(item.id)}
                    className="hover:text-white hover:translate-x-0.5 transition-all cursor-pointer text-left"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Visit Flagship Store */}
          <div className="lg:col-span-3 flex flex-col gap-3">
            <h4 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-200/85">
              Visit Our Parlour
            </h4>
            <div className="flex flex-col gap-2 text-xs text-white/80 leading-relaxed">
              <p className="font-semibold text-white">
                {flagship?.name ?? 'Renukoot Flagship (Hindalco Mall)'}
              </p>
              <p className="flex items-start gap-1.5">
                <span className={`${iconCls} text-sm text-amber-200 shrink-0 mt-0.5`} aria-hidden="true">
                  location_on
                </span>
                <span>
                  {flagship?.address ??
                    'Shop No.2 Hindalco Shoping Mall Renukoot Sonbhadra Uttar Pradesh 231217'}
                </span>
              </p>
              <p className="flex items-center gap-1.5 font-mono text-[11px]">
                <span className={`${iconCls} text-sm text-amber-200`} aria-hidden="true">
                  schedule
                </span>
                <span>{flagship?.hours ?? 'Daily: 10:30 AM – 10:30 PM'}</span>
              </p>
              <p className="flex items-center gap-1.5 font-mono text-[11px]">
                <span className={`${iconCls} text-sm text-amber-200`} aria-hidden="true">
                  call
                </span>
                <a
                  href={`tel:${(flagship?.phone ?? '+91 8417990890').replace(/\s+/g, '')}`}
                  className="hover:text-white underline-offset-2 hover:underline"
                >
                  {flagship?.phone ?? '+91 8417990890'}
                </a>
              </p>
              {flagship && (
                <a
                  href={buildDirectionsUrl(flagship)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-amber-200 hover:text-white font-semibold pt-1"
                >
                  <span>Open Directions in Google Maps →</span>
                </a>
              )}
            </div>
          </div>

          {/* Column 4: Connect & Serving Areas */}
          <div className="lg:col-span-3 flex flex-col gap-3">
            <h4 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-200/85">
              Connect With Us
            </h4>
            <div className="flex flex-wrap gap-2">
              {theme.footerInstagramUrl && (
                <a
                  href={theme.footerInstagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/18 text-xs text-white transition-colors"
                >
                  <span className={`${iconCls} text-sm`} aria-hidden="true">
                    photo_camera
                  </span>
                  <span>Instagram</span>
                </a>
              )}
              {theme.footerFacebookUrl && (
                <a
                  href={theme.footerFacebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/18 text-xs text-white transition-colors"
                >
                  <span className={`${iconCls} text-sm`} aria-hidden="true">
                    public
                  </span>
                  <span>Facebook</span>
                </a>
              )}
              <a
                href={`https://wa.me/${whatsappRaw}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/18 text-xs text-white transition-colors"
              >
                <span className={`${iconCls} text-sm`} aria-hidden="true">
                  chat
                </span>
                <span>WhatsApp</span>
              </a>
            </div>
            {theme.footerEmail && (
              <a
                href={`mailto:${theme.footerEmail}`}
                className="text-xs text-white/80 hover:text-white flex items-center gap-1.5"
              >
                <span className={`${iconCls} text-sm text-amber-200`} aria-hidden="true">
                  mail
                </span>
                <span>{theme.footerEmail}</span>
              </a>
            )}
            <p className="text-[11px] text-white/60 leading-relaxed pt-1">
              Serving Renukoot · Hindalco Colony · Pipri · Anpara · Shaktinagar · Obra &amp; Singrauli
            </p>
          </div>
        </div>

        {/* Bottom Legal Strip (Stealth 5-tap trigger preserved, zero visible Admin links) */}
        <div className="pt-6 border-t border-white/12 flex flex-wrap items-center justify-between gap-3 text-[11px] text-white/65">
          <button
            type="button"
            onClick={onBrandCopyrightTap}
            className="text-left text-[11px] text-white/70 select-none bg-transparent border-0 p-0 cursor-default"
          >
            © {new Date().getFullYear()} One More Scoop · Handcrafted in Renukoot, Sonbhadra
          </button>
          <span className="text-white/55">Freshly Churned Daily · 100% Pure Vegetarian</span>
        </div>
      </div>
    </footer>
  );
}
