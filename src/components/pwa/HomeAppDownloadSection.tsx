import React, { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, Download, ExternalLink, Smartphone, Sparkles } from 'lucide-react';
import {
  APP_DOWNLOAD_CARD_ID,
  APP_DOWNLOAD_HIGHLIGHT_EVENT,
  usePWAInstall,
} from '../../hooks/usePWAInstall';
import type { StoreSettings } from '../../types/oms';
import { resolveAppBranding } from '../../utils/appBranding';
import { IOSInstallGuideModal } from './IOSInstallGuideModal';

interface HomeAppDownloadSectionProps {
  settings: StoreSettings;
}

export const HomeAppDownloadSection: React.FC<HomeAppDownloadSectionProps> = ({ settings }) => {
  const branding = resolveAppBranding(settings);
  const { isInstallable, isInstalled, isIOS, triggerNativeInstall } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideMode, setGuideMode] = useState<'ios' | 'browser-menu'>('ios');
  const [highlighted, setHighlighted] = useState(false);

  useEffect(() => {
    let resetTimer: number | null = null;
    const handleHighlight = () => {
      setHighlighted(false);
      // Force reflow via next frame so repeated triggers replay the 1.5s pulse cleanly
      window.requestAnimationFrame(() => {
        setHighlighted(true);
        if (resetTimer !== null) window.clearTimeout(resetTimer);
        resetTimer = window.setTimeout(() => setHighlighted(false), 1550);
      });
    };

    window.addEventListener(APP_DOWNLOAD_HIGHLIGHT_EVENT, handleHighlight);
    return () => {
      window.removeEventListener(APP_DOWNLOAD_HIGHLIGHT_EVENT, handleHighlight);
      if (resetTimer !== null) window.clearTimeout(resetTimer);
    };
  }, []);

  if (!branding.showHomeDownloadBanner) {
    return null;
  }

  const handleDownloadClick = async () => {
    if (isInstalled) return;
    // Immediately invoke native 1-tap prompt if captured on window
    const outcome = await triggerNativeInstall();
    if (outcome === 'accepted' || outcome === 'dismissed') {
      return;
    }
    // Only show manual guide if iOS Safari or native prompt unavailable/blocked
    setGuideMode(isIOS ? 'ios' : 'browser-menu');
    setGuideOpen(true);
  };

  return (
    <>
      <section
        id={APP_DOWNLOAD_CARD_ID}
        aria-label={`Download ${branding.appName} App`}
        className={`relative overflow-hidden rounded-3xl border bg-gradient-to-br from-[#FFFDF9] via-[#FAF1E4] to-[#F3E4CE] p-6 sm:p-8 lg:p-10 shadow-[0_18px_48px_-24px_rgba(65,25,2,0.32)] scroll-mt-24 transition-colors duration-300 ${
          highlighted
            ? 'border-[#C89B41] oms-download-card-pulse'
            : 'border-[#D7C2B9]/85'
        }`}
      >
        {/* Subtle Gold Hairline Top Edge */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#C89B41]/80 to-transparent"
        />
        {/* Decorative Warm Halo */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 w-72 h-72 rounded-full bg-[#C89B41]/12 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 -bottom-24 w-64 h-64 rounded-full bg-[#A5374F]/8 blur-3xl"
        />

        <div className="relative flex flex-col md:flex-row items-center justify-between gap-7 lg:gap-10">
          {/* Left: Glossy Squircle Custom App Icon + Brand Copy */}
          <div className="flex flex-col sm:flex-row items-center sm:items-start md:items-center gap-5 sm:gap-6 text-center sm:text-left max-w-2xl">
            <div className="relative shrink-0">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-[28px] p-[3px] bg-gradient-to-br from-[#F3D792] via-[#C89B41] to-[#6E4D14] shadow-[0_20px_38px_-12px_rgba(36,38,46,0.55)]">
                <div className="relative w-full h-full rounded-[25px] overflow-hidden bg-[#b50b12]">
                  <img
                    src={
                      branding.iosSquircleIconUrl ||
                      branding.appleTouchIconUrl ||
                      branding.appIconUrl
                    }
                    alt={`${branding.appName} official app icon`}
                    className="w-full h-full object-cover"
                  />
                  {/* Glossy Apple-style top specular sheen */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-[linear-gradient(140deg,rgba(255,255,255,0.34)_0%,rgba(255,255,255,0.06)_36%,transparent_58%)]"
                  />
                </div>
              </div>
              {isInstalled && (
                <span
                  aria-label="Installed"
                  className="absolute -bottom-1.5 -right-1.5 inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#1E6B43] text-white ring-2 ring-[#FFFDF9] shadow-md"
                >
                  <CheckCircle2 className="w-4 h-4" />
                </span>
              )}
            </div>

            <div className="space-y-2">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8F6518]">
                <Smartphone className="w-3.5 h-3.5" />
                <span>Official Home-Screen App · Android, iOS &amp; Desktop</span>
              </p>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#2B1508] leading-tight">
                Download {branding.appName} App
              </h3>
              <p className="text-sm text-[#52443D] leading-relaxed max-w-xl">
                {branding.appTagline}
              </p>

              <div className="pt-1 flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1.5 text-xs font-medium text-[#5A3E2B]">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#C89B41]" />
                  Full-Screen Launch
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[#C89B41]" />
                  3D Catalog &amp; Offline Mode
                </span>
              </div>
            </div>
          </div>

          {/* Right: Smart CTA or Installed Badge */}
          <div className="flex flex-col items-center md:items-end gap-2.5 shrink-0 w-full sm:w-auto">
            {isInstalled ? (
              <div className="flex flex-col sm:flex-row items-center gap-2.5">
                <div className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#1E6B43]/12 border border-[#1E6B43]/35 text-[#145332] text-sm font-semibold whitespace-nowrap">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>App Installed</span>
                </div>
                <a
                  href="/"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-[#2C1810] via-[#411902] to-[#2C1810] hover:from-[#411902] hover:via-[#5C2406] hover:to-[#411902] text-[#FCE6B8] border border-[#C89B41]/60 shadow-[0_10px_24px_-10px_rgba(65,25,2,0.5)] text-sm font-semibold tracking-wide transition-all whitespace-nowrap"
                >
                  <ExternalLink className="w-4 h-4 shrink-0" />
                  <span>Open App</span>
                </a>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void handleDownloadClick()}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-full bg-gradient-to-r from-[#2C1810] via-[#411902] to-[#2C1810] hover:from-[#411902] hover:via-[#5C2406] hover:to-[#411902] text-[#FCE6B8] border border-[#C89B41]/60 shadow-[0_12px_28px_-10px_rgba(65,25,2,0.55)] text-sm font-semibold tracking-wide transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>{isIOS ? 'Add to Home Screen' : 'Download / Install App'}</span>
                </button>
                <p className="text-[11px] text-[#7A6961] text-center md:text-right">
                  {isIOS
                    ? 'Works directly in Safari — no App Store needed'
                    : isInstallable
                      ? 'One tap instant install · Lightweight & fast'
                      : 'Free instant web app · Lightweight & fast'}
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      <IOSInstallGuideModal
        open={guideOpen}
        mode={guideMode}
        appName={branding.appName}
        appIconUrl={
          branding.iosSquircleIconUrl || branding.appleTouchIconUrl || branding.appIconUrl
        }
        onClose={() => setGuideOpen(false)}
      />
    </>
  );
};
