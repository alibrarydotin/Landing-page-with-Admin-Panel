import React, { useMemo, useRef, useState } from 'react';
import { Check, Heart, Play, Volume2, VolumeX, X } from 'lucide-react';
import { LandingThemeSettings, MenuItem } from '../../types/oms';
import { parseYouTubeVideo } from '../../utils/youtube';
import {
  getButtonInlineStyle,
  getCardEffectClasses,
  getCardInlineStyle,
} from '../../utils/themeEffects';
import { MenuThumbnail } from '../MenuThumbnail';

interface InlineYouTubePromoStageProps {
  videoId: string;
  title: string;
  onClose: () => void;
}

/**
 * Memoized inline YouTube player mounted right inside the ProductCard image area.
 * Keyed strictly on videoId so favorites/cart/parent updates NEVER reload the iframe.
 * Uses standard youtube.com/embed + postMessage API for instant, stutter-free playback
 * with zero YouTube chrome or navigation bars.
 */
const InlineYouTubePromoStage = React.memo(function InlineYouTubePromoStage({
  videoId,
  title,
  onClose,
}: InlineYouTubePromoStageProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [isMuted, setIsMuted] = useState(true);

  const embedSrc = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? `&origin=${encodeURIComponent(window.location.origin)}`
        : '';
    return `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&controls=0&rel=0&modestbranding=1&iv_load_policy=3&playsinline=1&loop=1&playlist=${videoId}&disablekb=1&fs=0&cc_load_policy=0&enablejsapi=1${origin}`;
  }, [videoId]);

  const sendCommand = (func: 'mute' | 'unMute' | 'playVideo' | 'pauseVideo') => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(
        JSON.stringify({ event: 'command', func, args: [] }),
        'https://www.youtube.com'
      );
    } catch {
      // Ignore messaging error while iframe boots
    }
  };

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    sendCommand(nextMuted ? 'mute' : 'unMute');
    if (!nextMuted) {
      sendCommand('playVideo');
    }
  };

  const handleClose = (e: React.MouseEvent) => {
    e.stopPropagation();
    sendCommand('pauseVideo');
    onClose();
  };

  return (
    <div
      className="absolute inset-0 z-10 overflow-hidden bg-black/0"
      onClick={toggleMute}
    >
      <iframe
        ref={iframeRef}
        src={embedSrc}
        title={`${title} promo video`}
        allow="autoplay; encrypted-media; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
        loading="eager"
        onLoad={() => setLoaded(true)}
        className={`absolute inset-0 w-full h-full scale-[1.24] pointer-events-none border-0 transition-opacity duration-500 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Transparent click-capturing scrim + luxury vignette so YouTube hover nav never shows */}
      <div
        className="absolute inset-0 pointer-events-auto cursor-pointer"
        title={isMuted ? 'Tap to unmute' : 'Tap to mute'}
        style={{
          background:
            'linear-gradient(180deg, rgba(20,8,3,0.45) 0%, rgba(20,8,3,0) 28%, rgba(20,8,3,0) 66%, rgba(20,8,3,0.72) 100%)',
        }}
      />

      {/* Top-Left Live Reel Badge (leaves Heart button clean in top-right) */}
      <span className="absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#1B0C05]/75 backdrop-blur-md border border-[#D9AE73]/40 text-[9.5px] font-semibold tracking-wider uppercase text-[#FCE6B8] pointer-events-none">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
        Promo
      </span>

      {/* Bottom Controls: Mute/Unmute + Close */}
      <div className="absolute bottom-2.5 inset-x-2.5 z-20 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={toggleMute}
          aria-label={isMuted ? 'Unmute promo video' : 'Mute promo video'}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1B0C05]/80 hover:bg-[#1B0C05] backdrop-blur-md border border-[#D9AE73]/40 text-[#FCE6B8] text-[10px] font-semibold transition-colors cursor-pointer"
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
  onWatchPromo,
  onClosePromo,
}: ProductCardProps) {
  const parsedYt = useMemo(() => parseYouTubeVideo(item.promoYoutubeUrl), [item.promoYoutubeUrl]);
  const showInlineVideo = Boolean(isPromoPlaying && parsedYt);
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
          onKeyDown={(e) => {
            if (!showInlineVideo && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              onCustomize(item);
            }
          }}
          className="relative aspect-[4/3] w-full overflow-hidden bg-[#F9F3EB] cursor-pointer"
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
              title={item.name}
              onClose={onClosePromo}
            />
          )}

          {/* Heart Favorite Button stays crisp above both photo & video */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(item.id);
            }}
            aria-label={isFavorite ? `Remove ${item.name} from favorites` : `Save ${item.name} to favorites`}
            className="absolute top-3 right-3 z-20 w-10 h-10 rounded-full bg-white/95 backdrop-blur-sm border border-[#D7C2B9]/50 shadow-sm flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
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
              className="absolute bottom-3 left-3 z-10 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1B0C05]/85 hover:bg-[#411902] backdrop-blur-md border border-[#D9AE73]/45 text-[#FCE6B8] text-[10.5px] font-semibold shadow-sm transition-transform hover:scale-105 cursor-pointer"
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

      <div className="mx-5 pt-3 pb-4 border-t border-[#D7C2B9]/55 flex items-center justify-between gap-3">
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
    </article>
  );
}
