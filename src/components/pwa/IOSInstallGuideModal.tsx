import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Download, MoreVertical, PlusSquare, Share, Smartphone, X } from 'lucide-react';

interface IOSInstallGuideModalProps {
  open: boolean;
  mode: 'ios' | 'browser-menu';
  appName: string;
  appIconUrl: string;
  onClose: () => void;
  onGotIt?: () => void;
}

export const IOSInstallGuideModal: React.FC<IOSInstallGuideModalProps> = ({
  open,
  mode,
  appName,
  appIconUrl,
  onClose,
  onGotIt,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="oms-install-guide-title"
    >
      <div
        className="relative w-full max-w-md rounded-3xl bg-[#FFFDF9] border border-[#D7C2B9] shadow-2xl overflow-hidden text-[#1D1B17]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Espresso & Gold Top Accent Strip */}
        <div className="bg-gradient-to-br from-[#2C1810] via-[#411902] to-[#24262e] px-6 pt-7 pb-6 text-center relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install instructions"
            className="absolute top-3.5 right-3.5 inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/12 text-[#FCE6B8] hover:bg-white/22 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Glossy Squircle App Icon Frame */}
          <div className="mx-auto w-20 h-20 rounded-[22px] p-[2px] bg-gradient-to-br from-[#F3D792] via-[#C89B41] to-[#6E4D14] shadow-[0_14px_30px_rgba(0,0,0,0.45)]">
            <div className="relative w-full h-full rounded-[20px] overflow-hidden bg-[#b50b12]">
              <img
                src={appIconUrl}
                alt={appName}
                className="w-full h-full object-cover"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.28)_0%,rgba(255,255,255,0.04)_38%,transparent_58%)]"
              />
            </div>
          </div>

          <h3
            id="oms-install-guide-title"
            className="mt-4 font-display text-xl font-bold text-[#FFF8F0]"
          >
            Install {appName}
          </h3>
          <p className="mt-1 text-xs text-[#FCE6B8]/80">
            {mode === 'ios'
              ? 'Add to your iPhone or iPad Home Screen in 2 quick taps'
              : 'Install directly from your browser menu in 1 quick step'}
          </p>
        </div>

        {/* Visual Step Instructions */}
        <div className="px-6 py-5 space-y-3.5">
          {mode === 'ios' ? (
            <>
              <div className="flex items-start gap-3.5 rounded-2xl bg-[#FBF6EE] border border-[#E5D6C5] p-3.5">
                <div className="w-9 h-9 rounded-xl bg-[#411902] text-[#FCE6B8] flex items-center justify-center shrink-0">
                  <Share className="w-4 h-4" />
                </div>
                <div className="text-xs leading-relaxed text-[#42362E]">
                  <p className="font-bold text-[#1D1B17]">1. Tap the Share button (↑)</p>
                  <p className="mt-0.5">
                    Look for the square-with-arrow icon at the bottom (iPhone) or top toolbar (iPad) of Safari.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 rounded-2xl bg-[#FBF6EE] border border-[#E5D6C5] p-3.5">
                <div className="w-9 h-9 rounded-xl bg-[#411902] text-[#FCE6B8] flex items-center justify-center shrink-0">
                  <PlusSquare className="w-4 h-4" />
                </div>
                <div className="text-xs leading-relaxed text-[#42362E]">
                  <p className="font-bold text-[#1D1B17]">2. Select &ldquo;Add to Home Screen&rdquo;</p>
                  <p className="mt-0.5">
                    Scroll down in the Share sheet, tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong> in the top-right corner.
                  </p>
                </div>
              </div>
            </>
          ) : (
            <div className="flex items-start gap-3.5 rounded-2xl bg-[#FBF6EE] border border-[#E5D6C5] p-4">
              <div className="w-9 h-9 rounded-xl bg-[#411902] text-[#FCE6B8] flex items-center justify-center shrink-0">
                <MoreVertical className="w-4 h-4" />
              </div>
              <div className="text-xs leading-relaxed text-[#42362E]">
                <p className="font-bold text-[#1D1B17]">Open Browser Menu → Install App</p>
                <p className="mt-1">
                  Tap the <strong>⋮ Menu</strong> (Chrome / Android) or the{' '}
                  <span className="inline-flex items-center gap-0.5 font-semibold">
                    <Download className="w-3 h-3" /> Install icon
                  </span>{' '}
                  in the address bar (Edge / Chrome Desktop) and choose{' '}
                  <strong>&ldquo;Install {appName}&rdquo;</strong> or{' '}
                  <strong>&ldquo;Add to Home screen&rdquo;</strong>.
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 text-[11px] text-[#7A6961] px-1">
            <Smartphone className="w-3.5 h-3.5 text-[#C89B41] shrink-0" />
            <span>Opens full-screen like a native app with zero app-store storage bloat.</span>
          </div>

          <button
            type="button"
            onClick={() => (onGotIt ? onGotIt() : onClose())}
            className="w-full py-2.5 rounded-full bg-[#411902] hover:bg-[#5A2405] text-[#FFF8F0] text-xs font-semibold tracking-wide transition-colors cursor-pointer"
          >
            Got It
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
