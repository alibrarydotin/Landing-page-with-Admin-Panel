import React from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAUpdate } from '../../hooks/usePWAInstall';

export const PWAStatusOverlays: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { updateReady, refreshApp } = usePWAUpdate();

  return (
    <>
      {/* Offline Fallback Banner */}
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[180] max-w-[92vw] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#24262e]/95 backdrop-blur-md border border-amber-400/45 text-amber-100 text-xs font-medium shadow-2xl"
        >
          <WifiOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span className="truncate sm:whitespace-nowrap">
            You are offline — reconnect to stream new books
          </span>
        </div>
      )}

      {/* Non-Intrusive Auto-Update Toast */}
      {updateReady && (
        <div
          role="alert"
          aria-live="polite"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[185] max-w-[92vw]"
        >
          <button
            type="button"
            onClick={refreshApp}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#1c1917]/95 backdrop-blur-md border border-[#c8a368]/60 text-[#fbf9f5] text-xs font-medium shadow-2xl hover:bg-[#322d29] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#c8a368] shrink-0" />
            <span>New version available — Tap to Refresh</span>
          </button>
        </div>
      )}
    </>
  );
};
