import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Heart, Palette, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import { LandingThemeSettings, MenuItem } from '../../types/oms';
import { buildCleanYouTubeEmbedUrl, parseYouTubeVideo } from '../../utils/youtube';
import {
  getButtonInlineStyle,
  getCardEffectClasses,
  getCardInlineStyle,
} from '../../utils/themeEffects';
import { MenuThumbnail } from '../MenuThumbnail';

interface InlineYouTubePromoStageProps {
  videoId: string;
  item: MenuItem;
  controlsVisible: boolean;
  onPlaybackChange: (playing: boolean) => void;
  onRevealControls: () => void;
  onClose: () => void;
}

const CONTROL_TRANSITION = 'all 350ms cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * Memoized inline YouTube player mounted right inside the ProductCard image area.
 * Keyed strictly on videoId so favorites/cart/parent updates NEVER reload the iframe.
 * - Renders the YouTube iframe at true natural `w-full h-full` (`scale(1.0)`) inside the
 *   card's `aspect-video` (16:9) media box so 100% of the original video frame displays clearly
 *   with zero zoom, zero cropping, and zero black letterbox bars.
 * - Monitors YouTube `infoDelivery` / `onStateChange` via postMessage and loops early
 *   at `duration - 0.4s` (or state 0) so the YouTube End-Screen never appears.
 * - Auto-hides top/bottom custom controls after 3s of active playback and reveals on hover/tap.
 * - Renders the crisp product cover image on top whenever paused.
 */
const InlineYouTubePromoStage = React.memo(function InlineYouTubePromoStage({
  videoId,
  item,
  controlsVisible,
  onPlaybackChange,
  onRevealControls,
  onClose,
}: InlineYouTubePromoStageProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const durationRef = useRef<number>(0);
  const lastLoopResetAtRef = useRef<number>(0);
  const receivedDeliveryRef = useRef<boolean>(false);
  const isPlayingRef = useRef<boolean>(true);

  const [loaded, setLoaded] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
    onPlaybackChange(isPlaying);
  }, [isPlaying, onPlaybackChange]);

  const embedSrc = useMemo(
    () =>
      buildCleanYouTubeEmbedUrl(videoId, {
        autoplay: true,
        mute: true,
        loop: true,
      }),
    [videoId]
  );

  const postToYouTube = useCallback((payload: Record<string, unknown>) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(JSON.stringify(payload), 'https://www.youtube-nocookie.com');
    } catch {
      // Ignore messaging error while iframe boots
    }
  }, []);

  const sendCommand = useCallback(
    (
      func: 'mute' | 'unMute' | 'playVideo' | 'pauseVideo' | 'seekTo',
      args: Array<number | boolean> = []
    ) => {
      postToYouTube({ event: 'command', func, args });
    },
    [postToYouTube]
  );

  const sendListeningHandshake = useCallback(() => {
    postToYouTube({ event: 'listening', id: videoId, channel: 'widget' });
    postToYouTube({
      event: 'command',
      func: 'addEventListener',
      args: ['onStateChange'],
    });
  }, [postToYouTube, videoId]);

  const triggerEarlySeamlessLoop = useCallback(() => {
    const now = Date.now();
    if (now - lastLoopResetAtRef.current < 450) return;
    lastLoopResetAtRef.current = now;
    sendCommand('seekTo', [0, true]);
    if (isPlayingRef.current) {
      sendCommand('playVideo');
    }
  }, [sendCommand]);

  // Listen for YouTube IFrame API `infoDelivery` & `onStateChange` events for early seamless looping
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (
        event.origin !== 'https://www.youtube-nocookie.com' &&
        event.origin !== 'https://www.youtube.com'
      ) {
        return;
      }
      if (iframeRef.current && event.source !== iframeRef.current.contentWindow) {
        return;
      }
      if (typeof event.data !== 'string') return;

      let parsed: {
        event?: string;
        info?: number | { currentTime?: number; duration?: number; playerState?: number };
      };
      try {
        parsed = JSON.parse(event.data);
      } catch {
        return;
      }

      if (parsed.event === 'onReady') {
        sendListeningHandshake();
        return;
      }

      if (parsed.event === 'onStateChange' && parsed.info === 0) {
        triggerEarlySeamlessLoop();
        return;
      }

      if (parsed.event === 'infoDelivery' && parsed.info && typeof parsed.info === 'object') {
        receivedDeliveryRef.current = true;
        const { currentTime, duration, playerState } = parsed.info;

        if (typeof duration === 'number' && Number.isFinite(duration) && duration > 0) {
          durationRef.current = duration;
        }

        if (playerState === 0) {
          triggerEarlySeamlessLoop();
          return;
        }

        const effectiveDuration = durationRef.current;
        if (
          isPlayingRef.current &&
          typeof currentTime === 'number' &&
          Number.isFinite(currentTime) &&
          effectiveDuration > 1 &&
          currentTime >= effectiveDuration - 0.4
        ) {
          triggerEarlySeamlessLoop();
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [sendListeningHandshake, triggerEarlySeamlessLoop]);

  // Retry `listening` handshake briefly after load until YouTube begins streaming `infoDelivery`
  useEffect(() => {
    if (!loaded) return;
    receivedDeliveryRef.current = false;
    sendListeningHandshake();
    const t1 = window.setTimeout(() => {
      if (!receivedDeliveryRef.current) sendListeningHandshake();
    }, 350);
    const t2 = window.setTimeout(() => {
      if (!receivedDeliveryRef.current) sendListeningHandshake();
    }, 950);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [loaded, sendListeningHandshake]);

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    onRevealControls();
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    sendCommand(nextMuted ? 'mute' : 'unMute');
    if (!nextMuted && isPlaying) {
      sendCommand('playVideo');
    }
  };

  const handleStageClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!controlsVisible) {
      onRevealControls();
      return;
    }
    toggleMute(e);
  };

  const togglePlayPause = (e: React.MouseEvent) => {
    e.stopPropagation();
    onRevealControls();
    const nextPlaying = !isPlaying;
    setIsPlaying(nextPlaying);
    isPlayingRef.current = nextPlaying;
    sendCommand(nextPlaying ? 'playVideo' : 'pauseVideo');
  };

  const handleClose = (e: React.MouseEvent) => {
    e.stopPropagation();
    sendCommand('pauseVideo');
    onClose();
  };

  const showOverlay = controlsVisible || !isPlaying;

  return (
    <div
      className="absolute inset-0 z-10 overflow-hidden bg-black/0"
      onClick={handleStageClick}
    >
      {/* Natural 16:9 full-frame YouTube embed at scale(1.0): zero zoom, zero cropping, zero black bars */}
      <iframe
        ref={iframeRef}
        src={embedSrc}
        title={`${item.name} promo video`}
        allow="autoplay; encrypted-media; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
        loading="eager"
        onLoad={() => setLoaded(true)}
        className={`absolute inset-0 w-full h-full border-0 pointer-events-none transition-opacity duration-500 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Crisp Product Cover Image overlays paused iframe so YouTube's paused UI never appears */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 z-[5] pointer-events-none transition-opacity duration-200 ${
          !isPlaying ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <MenuThumbnail item={item} className="w-full h-full object-cover" />
      </div>

      {/* Transparent click-capturing scrim + luxury vignette so YouTube hover nav never shows */}
      <div
        className="absolute inset-0 z-10 pointer-events-auto cursor-pointer"
        title={showOverlay ? (isMuted ? 'Tap to unmute' : 'Tap to mute') : 'Tap to show controls'}
        style={{
          background:
            'linear-gradient(180deg, rgba(20,8,3,0.45) 0%, rgba(20,8,3,0) 28%, rgba(20,8,3,0) 66%, rgba(20,8,3,0.72) 100%)',
          opacity: showOverlay ? 1 : 0,
          transition: 'opacity 350ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />

      {/* Top-Left Live Reel Badge (leaves Heart button clean in top-right) */}
      <span
        className="absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#1B0C05]/75 backdrop-blur-md border border-[#D9AE73]/40 text-[11px] font-semibold tracking-wide uppercase text-[#FCE6B8] pointer-events-none"
        style={{
          transform: showOverlay ? 'translateY(0)' : 'translateY(-120%)',
          opacity: showOverlay ? 1 : 0,
          transition: CONTROL_TRANSITION,
        }}
      >
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            isPlaying ? 'bg-amber-400 animate-pulse' : 'bg-white/50'
          }`}
        />
        {isPlaying ? 'Promo' : 'Paused'}
      </span>

      {/* Bottom Controls: Unmute + Play/Pause + Close */}
      <div
        className="absolute bottom-2.5 inset-x-2.5 z-20 flex items-center justify-between gap-2"
        style={{
          transform: showOverlay ? 'translateY(0)' : 'translateY(120%)',
          opacity: showOverlay ? 1 : 0,
          transition: CONTROL_TRANSITION,
          pointerEvents: showOverlay ? 'auto' : 'none',
        }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'Unmute promo video' : 'Mute promo video'}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1B0C05]/80 hover:bg-[#1B0C05] backdrop-blur-md border border-[#D9AE73]/40 text-[#FCE6B8] text-[11px] font-semibold transition-colors cursor-pointer"
          >
            {isMuted ? (
              <>
                <VolumeX className="w-3 h-3" />
                <span>Unmute</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3 h-3 text-amber-300" />
                <span>Sound On</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={togglePlayPause}
            aria-label={isPlaying ? 'Pause promo video' : 'Play promo video'}
            title={isPlaying ? 'Pause' : 'Play'}
            className="w-7 h-7 rounded-full bg-[#1B0C05]/80 hover:bg-[#1B0C05] backdrop-blur-md border border-[#D9AE73]/40 text-[#FCE6B8] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            {isPlaying ? (
              <Pause className="w-3 h-3 fill-current" />
            ) : (
              <Play className="w-3 h-3 fill-current ml-0.5" />
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={handleClose}
          aria-label="Close promo video"
          title="Close video"
          className="w-7 h-7 rounded-full bg-[#1B0C05]/80 hover:bg-[#A5374F] backdrop-blur-md border border-white/25 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
});

interface ProductCardProps {
  item: MenuItem;
  isFavorite: boolean;
  cartQty?: number;
  theme?: LandingThemeSettings;
  isPromoPlaying?: boolean;
  onToggleFavorite: (id: string) => void;
  onQuickAdd: (item: MenuItem) => void;
  onCustomize: (item: MenuItem) => void;
  onCustomizeIn3D?: (item: MenuItem) => void;
  onWatchPromo?: (item: MenuItem) => void;
  onClosePromo?: () => void;
}

export function ProductCard({
  item,
  isFavorite,
  cartQty = 0,
  theme,
  isPromoPlaying = false,
  onToggleFavorite,
  onQuickAdd,
  onCustomize,
  onCustomizeIn3D,
  onWatchPromo,
  onClosePromo,
}: ProductCardProps) {
  const parsedYt = useMemo(() => parseYouTubeVideo(item.promoYoutubeUrl), [item.promoYoutubeUrl]);
  const showInlineVideo = Boolean(isPromoPlaying && parsedYt);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isVideoPlaying, setIsVideoPlaying] = useState(true);
  const hideTimerRef = useRef<number | null>(null);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleHideControls = useCallback(() => {
    clearHideTimer();
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 3000);
  }, [clearHideTimer]);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    if (showInlineVideo && isVideoPlaying) {
      scheduleHideControls();
    } else {
      clearHideTimer();
    }
  }, [showInlineVideo, isVideoPlaying, scheduleHideControls, clearHideTimer]);

  useEffect(() => {
    if (!showInlineVideo) {
      clearHideTimer();
      setControlsVisible(true);
      setIsVideoPlaying(true);
      return;
    }
    setControlsVisible(true);
    if (isVideoPlaying) {
      scheduleHideControls();
    } else {
      clearHideTimer();
    }
    return clearHideTimer;
  }, [showInlineVideo, isVideoPlaying, scheduleHideControls, clearHideTimer]);

  const handlePlaybackChange = useCallback((playing: boolean) => {
    setIsVideoPlaying(playing);
  }, []);

  const showTopBadges = !showInlineVideo || controlsVisible || !isVideoPlaying;

  const dietaryText = item.dietary.slice(0, 3).join(' · ');
  const cardCls = theme
    ? getCardEffectClasses(theme)
    : 'border border-[#D7C2B9]/75 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md rounded-2xl bg-white';
  const cardStyle = theme ? getCardInlineStyle(theme) : undefined;
  const btnStyle = theme ? getButtonInlineStyle(theme, 'primary') : undefined;

  return (
    <article
      className={`group overflow-hidden flex flex-col justify-between ${cardCls}`}
      style={cardStyle}
    >
      <div>
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            if (!showInlineVideo) onCustomize(item);
          }}
          onPointerMove={(e) => {
            if (showInlineVideo && e.pointerType === 'mouse') revealControls();
          }}
          onKeyDown={(e) => {
            if (!showInlineVideo && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              onCustomize(item);
            }
          }}
          className={`relative w-full overflow-hidden bg-[#F9F3EB] cursor-pointer transition-[aspect-ratio] duration-300 ease-out ${
            showInlineVideo ? 'aspect-video' : 'aspect-[4/3]'
          }`}
        >
          {/* Underlying dish photo stays rendered so video fades in with zero flash */}
          <MenuThumbnail
            item={item}
            className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
          />

          {/* Inline Smooth YouTube Promo Video inside the SAME image area */}
          {showInlineVideo && parsedYt && onClosePromo && (
            <InlineYouTubePromoStage
              videoId={parsedYt.videoId}
              item={item}
              controlsVisible={controlsVisible}
              onPlaybackChange={handlePlaybackChange}
              onRevealControls={revealControls}
              onClose={onClosePromo}
            />
          )}

          {/* Heart Favorite Button stays crisp above both photo & video, auto-hiding cleanly during active playback */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (showInlineVideo) revealControls();
              onToggleFavorite(item.id);
            }}
            aria-label={isFavorite ? `Remove ${item.name} from favorites` : `Save ${item.name} to favorites`}
            className="absolute top-3 right-3 z-20 w-10 h-10 rounded-full bg-white/95 backdrop-blur-sm border border-[#D7C2B9]/50 shadow-sm flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
            style={
              showInlineVideo
                ? {
                    transform: showTopBadges ? 'translateY(0)' : 'translateY(-120%)',
                    opacity: showTopBadges ? 1 : 0,
                    transition: CONTROL_TRANSITION,
                    pointerEvents: showTopBadges ? 'auto' : 'none',
                  }
                : undefined
            }
          >
            <Heart
              className={`w-4.5 h-4.5 transition-colors ${
                isFavorite ? 'fill-[#A5374F] text-[#A5374F]' : 'text-[#52443D]'
              }`}
            />
          </button>

          {/* Watch Ad Pill when paused */}
          {!showInlineVideo && parsedYt && onWatchPromo && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onWatchPromo(item);
              }}
              aria-label={`Watch promo video for ${item.name}`}
              className="absolute bottom-3 left-3 z-10 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1B0C05]/85 hover:bg-[#411902] backdrop-blur-md border border-[#D9AE73]/45 text-[#FCE6B8] text-[11px] font-semibold shadow-sm transition-transform hover:scale-105 cursor-pointer"
            >
              <Play className="w-3 h-3 fill-current" />
              Watch Ad
            </button>
          )}
        </div>

        <div className="px-5 pt-4 pb-3 flex flex-col gap-1.5">
          <p className="text-xs font-medium tracking-wide truncate">
            <span
              className="font-semibold"
              style={{ color: theme?.secondaryColor || '#A5374F' }}
            >
              {item.category}
            </span>
            {dietaryText && (
              <>
                <span className="text-[#85746C] mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#85746C]">{dietaryText}</span>
              </>
            )}
          </p>

          <h3
            onClick={() => onCustomize(item)}
            className="font-display text-lg font-bold text-[#1D1B17] leading-snug cursor-pointer transition-colors"
            style={
              theme?.displayFont
                ? { fontFamily: `"${theme.displayFont}", Georgia, serif` }
                : undefined
            }
          >
            {item.name}
          </h3>

          <p className="text-sm text-[#52443D] leading-relaxed line-clamp-2 min-h-[40px]">
            {item.description}
          </p>
        </div>
      </div>

      <div className="mx-5 pt-3 pb-4 border-t border-[#D7C2B9]/55 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col">
            <span className="font-mono text-base font-bold text-[#1D1B17] tabular-nums leading-tight">
              ₹{item.price}
            </span>
            <button
              type="button"
              onClick={() => onCustomize(item)}
              className="text-xs text-[#85746C] hover:text-[#411902] text-left cursor-pointer underline-offset-2 hover:underline mt-0.5 whitespace-nowrap"
            >
              Customise options
            </button>
          </div>

          <button
            type="button"
            onClick={() => onQuickAdd(item)}
            className={`inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              cartQty > 0
                ? 'border border-[#1E6B43] bg-[#1E6B43] hover:bg-[#165234] text-white shadow-xs'
                : btnStyle
                  ? 'hover:opacity-95'
                  : 'rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white hover:opacity-95'
            }`}
            style={
              cartQty > 0
                ? {
                    backgroundColor: '#1E6B43',
                    color: '#FFFFFF',
                    borderColor: '#1E6B43',
                    borderRadius: btnStyle?.borderRadius || '9999px',
                  }
                : btnStyle
            }
          >
            {cartQty > 0 ? (
              <>
                <Check className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
                <span>{cartQty > 1 ? `Added (${cartQty})` : 'Added'}</span>
              </>
            ) : (
              'Add to Cart'
            )}
          </button>
        </div>

        {onCustomizeIn3D && (
          <button
            type="button"
            onClick={() => onCustomizeIn3D(item)}
            className="w-full py-2 px-3 rounded-full bg-gradient-to-r from-[#FFF8EA] to-[#FAF0DC] hover:from-[#FBEFD2] hover:to-[#F4DFB0] border border-[#C98A1A]/55 text-[#411902] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-xs"
          >
            <Palette className="w-3.5 h-3.5 text-[#B87D14] shrink-0" />
            <span>Customize in 3D Studio</span>
          </button>
        )}
      </div>
    </article>
  );
}
