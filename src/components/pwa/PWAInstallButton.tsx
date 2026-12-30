import React, { useState } from 'react';
import { CheckCircle2, Download, X } from 'lucide-react';
import { scrollAndHighlightAppDownloadCard, usePWAInstall } from '../../hooks/usePWAInstall';
import { DEFAULT_APP_BRANDING, DEFAULT_APP_ICON_URL } from '../../utils/appBranding';
import { IOSInstallGuideModal } from './IOSInstallGuideModal';

interface PWAInstallButtonProps {
  /** Compact mode fits smoothly inside tight storefront/library top bars */
  compact?: boolean;
  /** Admin-configured custom icon URL shown beside the quick-install action */
  appIconUrl?: string;
  /** Admin-configured app name */
  appName?: string;
  /** Show quick-install trigger even before beforeinstallprompt fires (opens visual guide) */
  alwaysShow?: boolean;
  /** Show subtle installed badge in standalone mode instead of hiding completely */
  showInstalledBadge?: boolean;
  /** Guided two-step header flow: open info modal first, then scroll & highlight Home download card on "Got It" */
  guidedScrollMode?: boolean;
  /** Optional navigation callback to switch to Home if currently on another storefront tab */
  onGotItNavigateHome?: () => void;
  /** Render sleek icon-only button on mobile (< 768px) and hide installed badge on mobile */
  mobileIconOnly?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  appIconUrl = DEFAULT_APP_ICON_URL,
  appName = DEFAULT_APP_BRANDING.appName,
  alwaysShow = false,
  showInstalledBadge = false,
  guidedScrollMode = false,
  onGotItNavigateHome,
  mobileIconOnly = false,
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, dismissed, triggerNativeInstall, dismiss } =
    usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideMode, setGuideMode] = useState<'ios' | 'browser-menu'>('ios');

  if (isInstalled) {
    if (!showInstalledBadge) return null;
    return (
      <span
        className={`${
          mobileIconOnly ? 'hidden md:inline-flex' : 'inline-flex'
        } items-center gap-1 rounded-full border border-[#1E6B43]/30 bg-[#1E6B43]/10 text-[#145332] px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${className}`}
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span className={compact ? 'hidden sm:inline' : ''}>App Installed</span>
      </span>
    );
  }

  if (dismissed && !alwaysShow) return null;
  if (!isInstallable && !isIOS && !alwaysShow) return null;

  const handleTrigger = async () => {
    if (guidedScrollMode) {
      setGuideMode(isIOS ? 'ios' : 'browser-menu');
      setGuideOpen(true);
      return;
    }
    const outcome = await triggerNativeInstall();
    if (outcome === 'accepted' || outcome === 'dismissed') {
      return;
    }
    setGuideMode(isIOS ? 'ios' : 'browser-menu');
    setGuideOpen(true);
  };

  const handleGotIt = () => {
    setGuideOpen(false);
    if (guidedScrollMode) {
      window.setTimeout(() => {
        scrollAndHighlightAppDownloadCard(onGotItNavigateHome);
      }, 60);
    }
  };

  return (
    <>
      {mobileIconOnly && (
        <button
          type="button"
          onClick={() => void handleTrigger()}
          aria-label="Install App"
          title={`Install ${appName} App`}
          className={`md:hidden w-9 h-9 rounded-[12px] bg-[#FDF6EC] hover:bg-[#F5E9DC] border border-[#E6D3BE] text-[#7A1C2E] flex items-center justify-center shrink-0 transition-colors cursor-pointer ${className}`}
        >
          <Download className="w-[17px] h-[17px] shrink-0" />
        </button>
      )}
      <div
        className={`relative ${
          mobileIconOnly ? 'hidden md:inline-flex' : 'inline-flex'
        } items-center shrink-0 ${className}`}
      >
        <div className="inline-flex items-center rounded-full border border-[#C89B41]/60 bg-[#1c1917] text-[#fbf9f5] shadow-xs overflow-hidden">
          <button
            type="button"
            onClick={() => void handleTrigger()}
            aria-label={`Install ${appName} App`}
            title={`Download ${appName} App`}
            className={`inline-flex items-center gap-1.5 font-medium hover:bg-[#322d29] transition-colors whitespace-nowrap cursor-pointer ${
              compact ? 'pl-1 pr-2.5 py-1 text-[11px] sm:text-xs sm:pl-1.5 sm:pr-3 sm:py-1' : 'pl-1.5 pr-3 py-1 text-xs'
            }`}
          >
            <img
              src={appIconUrl}
              alt=""
              aria-hidden="true"
              className="w-5 h-5 rounded-md object-cover shrink-0 bg-[#b50b12] ring-1 ring-[#C89B41]/50"
            />
            <Download className="w-3.5 h-3.5 shrink-0 text-[#FCE6B8] hidden md:inline" />
            <span className={compact ? 'hidden sm:inline' : ''}>Get App</span>
          </button>
          {!alwaysShow && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                dismiss();
              }}
              aria-label="Dismiss install prompt"
              title="Dismiss"
              className="inline-flex items-center justify-center w-6 h-full min-h-[26px] pr-1.5 pl-1 border-l border-white/15 text-[#fbf9f5]/65 hover:text-[#fbf9f5] hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      <IOSInstallGuideModal
        open={guideOpen}
        mode={guideMode}
        appName={appName}
        appIconUrl={appIconUrl}
        onClose={() => setGuideOpen(false)}
        onGotIt={guidedScrollMode ? handleGotIt : undefined}
      />
    </>
  );
};
