import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import {
  type BrochureVideoButtonShape,
  type BrochureVideoButtonSize,
  type BrochureVideoHotspot,
  normalizeVideoButtonShape,
  normalizeVideoButtonSize,
  normalizeVideoHotspotMode,
} from '../../types/brochure';
import { buildCleanYouTubeEmbedUrl, parseYouTubeVideo } from '../../utils/youtube';

interface CustomPlayButtonVisualProps {
  shape?: BrochureVideoButtonShape | string | null;
  size?: BrochureVideoButtonSize | string | null;
  accentColor?: string;
  label?: string;
  /** Disables hover scale/pulse when rendered as a static selector swatch */
  interactive?: boolean;
  /** Optional compact override for tight thumbnail swatches */
  swatch?: boolean;
}

export function CustomPlayButtonVisual({
  shape,
  size,
  accentColor = '#d97706',
  label = 'Watch',
  interactive = true,
  swatch = false,
}: CustomPlayButtonVisualProps) {
  const safeShape = normalizeVideoButtonShape(shape);
  const safeSize = normalizeVideoButtonSize(size);
  const safeAccent = accentColor || '#d97706';

  const circleDims = swatch
    ? 'w-7 h-7'
    : safeSize === 'sm'
      ? 'w-8 h-8'
      : safeSize === 'lg'
        ? 'w-14 h-14'
        : 'w-11 h-11';

  const iconDims = swatch
    ? 'w-3 h-3'
    : safeSize === 'sm'
      ? 'w-3.5 h-3.5'
      : safeSize === 'lg'
        ? 'w-5 h-5'
        : 'w-4 h-4';

  const pillClasses = swatch
    ? 'px-2 py-0.5 text-[9px] gap-1'
    : safeSize === 'sm'
      ? 'px-2.5 py-1 text-[10px] gap-1'
      : safeSize === 'lg'
        ? 'px-4 py-2 text-xs gap-2'
        : 'px-3.5 py-1.5 text-[11px] gap-1.5';

  const hoverScale = interactive
    ? 'transition-transform duration-200 group-hover:scale-110'
    : '';

  if (safeShape === 'outline_ring') {
    return (
      <span
        style={{
          borderColor: safeAccent,
          color: safeAccent,
          boxShadow: '0 4px 14px -4px rgba(0, 0, 0, 0.35), inset 0 0 0 1px rgba(255,255,255,0.28)',
        }}
        className={`${circleDims} ${hoverScale} inline-flex items-center justify-center rounded-full border-2 bg-transparent shrink-0`}
      >
        <Play
          style={{ fill: safeAccent }}
          className={`${iconDims} ml-0.5 drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]`}
        />
      </span>
    );
  }

  if (safeShape === 'rounded_pill') {
    return (
      <span
        style={{
          backgroundColor: safeAccent,
          boxShadow: '0 8px 20px -6px rgba(0, 0, 0, 0.42), 0 0 0 1px rgba(255,255,255,0.24)',
        }}
        className={`${pillClasses} ${hoverScale} inline-flex items-center justify-center rounded-full text-white font-semibold tracking-wide max-w-full truncate shrink-0`}
      >
        <Play className={`${swatch ? 'w-2.5 h-2.5' : iconDims} fill-white shrink-0`} />
        <span className="truncate">{swatch ? 'Watch' : (label || 'Watch').trim()}</span>
      </span>
    );
  }

  if (safeShape === 'rounded_square') {
    return (
      <span
        style={{
          backgroundColor: safeAccent,
          boxShadow: '0 10px 24px -6px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(255,255,255,0.26)',
        }}
        className={`${circleDims} ${hoverScale} inline-flex items-center justify-center rounded-xl text-white shrink-0`}
      >
        <Play className={`${iconDims} fill-white ml-0.5`} />
      </span>
    );
  }

  if (safeShape === 'glass_circle') {
    return (
      <span
        style={{
          boxShadow: '0 8px 24px -6px rgba(0, 0, 0, 0.4)',
        }}
        className={`${circleDims} ${hoverScale} inline-flex items-center justify-center rounded-full backdrop-blur-md bg-white/25 border border-white/50 text-white shrink-0`}
      >
        <Play className={`${iconDims} fill-white ml-0.5 drop-shadow`} />
      </span>
    );
  }

  // Default: circle_solid (rich accent fill + subtle outer pulse ring + crisp white ▶)
  return (
    <span
      style={{
        backgroundColor: safeAccent,
        ['--oms-vh-accent' as string]: safeAccent,
      }}
      className={`${circleDims} ${hoverScale} ${
        interactive && !swatch ? 'oms-video-hotspot-pulse' : 'shadow-md'
      } inline-flex items-center justify-center rounded-full text-white border border-white/30 shrink-0`}
    >
      <Play className={`${iconDims} fill-white ml-0.5`} />
    </span>
  );
}

interface IsolatedYouTubeIframeProps {
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  embedSrc: string;
  title: string;
  useSmallFrameScale: boolean;
  scaleX: number;
  scaleY: number;
  onLoad: () => void;
}

const IsolatedYouTubeIframe = React.memo(function IsolatedYouTubeIframe({
  iframeRef,
  embedSrc,
  title,
  useSmallFrameScale,
  scaleX,
  scaleY,
  onLoad,
}: IsolatedYouTubeIframeProps) {
  if (useSmallFrameScale) {
    return (
      <iframe
        ref={iframeRef}
        onLoad={onLoad}
        src={embedSrc}
        title={title}
        allow="autoplay; encrypted-media; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
        style={{
          width: `${SCALED_IFRAME_W}px`,
          height: `${SCALED_IFRAME_H}px`,
          transform: `scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`,
          transformOrigin: 'top left',
        }}
        className="border-0 block pointer-events-none select-none will-change-transform"
      />
    );
  }
  return (
    <iframe
      ref={iframeRef}
      onLoad={onLoad}
      src={embedSrc}
      title={title}
      allow="autoplay; encrypted-media; picture-in-picture"
      referrerPolicy="strict-origin-when-cross-origin"
      className="w-full h-full border-0 block pointer-events-none select-none"
    />
  );
});

interface CleanYouTubeHotspotProps {
  hotspot: BrochureVideoHotspot;
  /** Optional override to keep preview non-interactive inside Admin Studio if desired */
  disabled?: boolean;
  /** Temporarily disables pointer events while multi-touch pinch-to-zoom is active */
  disablePointerEvents?: boolean;
  /** Referentially stable callback notified when active playback begins/pauses/closes/unmounts */
  onPlayingStateChange?: (hotspotId: string, isPlaying: boolean) => void;
}

const MIN_DIRECT_WIDTH_PX = 220;
const MIN_DIRECT_HEIGHT_PX = 130;
const SCALED_IFRAME_W = 240;
const SCALED_IFRAME_H = 140;
const CONTROLS_AUTO_HIDE_MS = 4500;

function CleanYouTubeHotspotInner({
  hotspot,
  disabled = false,
  disablePointerEvents = false,
  onPlayingStateChange,
}: CleanYouTubeHotspotProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoContainerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const controlsHideTimerRef = useRef<number | null>(null);

  const mode = normalizeVideoHotspotMode(hotspot.mode);
  const parsed = parseYouTubeVideo(hotspot.youtubeUrl || hotspot.youtubeId);
  const isAutoplay = mode === 'autoplay_on_open';

  const [boxSize, setBoxSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [isActive, setIsActive] = useState<boolean>(isAutoplay);
  const [isPlaying, setIsPlaying] = useState<boolean>(isAutoplay);
  const [isMuted, setIsMuted] = useState<boolean>(isAutoplay);
  const [controlsVisible, setControlsVisible] = useState<boolean>(true);
  const [isVideoFullscreen, setIsVideoFullscreen] = useState<boolean>(false);

  const clearControlsHideTimer = useCallback(() => {
    if (controlsHideTimerRef.current !== null) {
      window.clearTimeout(controlsHideTimerRef.current);
      controlsHideTimerRef.current = null;
    }
  }, []);

  const revealControlsAndScheduleHide = useCallback(
    (currentlyPlaying: boolean) => {
      clearControlsHideTimer();
      setControlsVisible(true);
      if (currentlyPlaying) {
        controlsHideTimerRef.current = window.setTimeout(() => {
          setControlsVisible(false);
          controlsHideTimerRef.current = null;
        }, CONTROLS_AUTO_HIDE_MS);
      }
    },
    [clearControlsHideTimer]
  );

  // Sync mode changes if props update dynamically
  useEffect(() => {
    const nextAuto = mode === 'autoplay_on_open';
    setIsActive(nextAuto);
    setIsPlaying(nextAuto);
    setIsMuted(nextAuto);
  }, [mode, hotspot.id]);

  // Auto-hide floating control pill after 4.5s of active playback; keep visible while paused/idle
  useEffect(() => {
    if (isActive && isPlaying) {
      revealControlsAndScheduleHide(true);
    } else {
      clearControlsHideTimer();
      setControlsVisible(true);
    }
    return () => clearControlsHideTimer();
  }, [isActive, isPlaying, revealControlsAndScheduleHide, clearControlsHideTimer]);

  // Report live playback status to parent Reader for Cinema Clean Mode & GPU flattening
  useEffect(() => {
    onPlayingStateChange?.(hotspot.id, isActive && isPlaying);
  }, [hotspot.id, isActive, isPlaying, onPlayingStateChange]);

  // Always release playing lock cleanly if component unmounts (e.g., on page turn)
  useEffect(() => {
    const id = hotspot.id;
    return () => {
      onPlayingStateChange?.(id, false);
    };
  }, [hotspot.id, onPlayingStateChange]);

  // Observe live pixel size of hotspot box for automatic small-frame CSS scaling
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      setBoxSize({ w: el.clientWidth, h: el.clientHeight });
    };
    updateSize();

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        setBoxSize({ w: width, h: height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Keep fullscreen icon state synced when exiting with Esc or browser controls
  useEffect(() => {
    const syncFullscreen = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      const activeEl = document.fullscreenElement || doc.webkitFullscreenElement || null;
      setIsVideoFullscreen(Boolean(activeEl && activeEl === videoContainerRef.current));
    };
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
    };
  }, []);

  const sendYouTubeCommand = useCallback(
    (func: 'playVideo' | 'pauseVideo' | 'mute' | 'unMute') => {
      try {
        iframeRef.current?.contentWindow?.postMessage(
          JSON.stringify({ event: 'command', func, args: '' }),
          'https://www.youtube-nocookie.com'
        );
      } catch {
        // ignore cross-origin postMessage edge cases before iframe boots
      }
    },
    []
  );

  // Ensure autoplay iframe reliably begins muted once loaded (browsers allow muted autoplay)
  const handleIframeLoad = useCallback(() => {
    if (isPlaying) {
      if (isMuted) sendYouTubeCommand('mute');
      sendYouTubeCommand('playVideo');
    }
  }, [isPlaying, isMuted, sendYouTubeCommand]);

  const stopBubble = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  const handleStartPlayback = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabled) return;
    setIsActive(true);
    setIsPlaying(true);
    setIsMuted(false);
  };

  const handleTogglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isPlaying) {
      sendYouTubeCommand('pauseVideo');
      setIsPlaying(false);
    } else {
      sendYouTubeCommand('playVideo');
      setIsPlaying(true);
    }
  };

  // First tap while controls are auto-hidden reveals the pill cleanly without interrupting playback
  const handleVideoSurfaceClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!controlsVisible) {
      revealControlsAndScheduleHide(isPlaying);
      return;
    }
    handleTogglePlay(e);
  };

  const handleToggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isMuted) {
      sendYouTubeCommand('unMute');
      setIsMuted(false);
    } else {
      sendYouTubeCommand('mute');
      setIsMuted(true);
    }
    revealControlsAndScheduleHide(isPlaying);
  };

  const handleToggleVideoFullscreen = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation();
      const target = videoContainerRef.current as
        | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void })
        | null;
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
        webkitExitFullscreen?: () => Promise<void> | void;
      };
      try {
        const activeEl = document.fullscreenElement || doc.webkitFullscreenElement || null;
        if (activeEl && activeEl === target) {
          if (document.exitFullscreen) {
            await document.exitFullscreen();
          } else if (doc.webkitExitFullscreen) {
            await doc.webkitExitFullscreen();
          }
        } else if (target) {
          if (target.requestFullscreen) {
            await target.requestFullscreen();
          } else if (target.webkitRequestFullscreen) {
            await target.webkitRequestFullscreen();
          }
        }
      } catch {
        // ignore browsers/iframes that disallow fullscreen requests
      }
      revealControlsAndScheduleHide(isPlaying);
    },
    [isPlaying, revealControlsAndScheduleHide]
  );

  const handleCloseInline = (e: React.MouseEvent) => {
    e.stopPropagation();
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const activeEl = document.fullscreenElement || doc.webkitFullscreenElement || null;
    if (activeEl && activeEl === videoContainerRef.current) {
      if (document.exitFullscreen) {
        void document.exitFullscreen().catch(() => undefined);
      } else if (doc.webkitExitFullscreen) {
        try {
          void doc.webkitExitFullscreen();
        } catch {
          // ignore
        }
      }
    }
    sendYouTubeCommand('pauseVideo');
    setIsPlaying(false);
    setIsActive(false);
  };

  // Stable embed URL so toggling controls/parent UI NEVER reloads the iframe
  const videoIdForEmbed = parsed?.videoId || '';
  const embedSrc = React.useMemo(
    () =>
      videoIdForEmbed
        ? buildCleanYouTubeEmbedUrl(videoIdForEmbed, {
            autoplay: true,
            mute: isAutoplay,
            loop: true,
          })
        : '',
    [videoIdForEmbed, isAutoplay]
  );

  if (!parsed) return null;

  const accent = hotspot.accentColor || '#d97706';
  const useSmallFrameScale =
    !isVideoFullscreen &&
    boxSize.w > 0 &&
    boxSize.h > 0 &&
    (boxSize.w < MIN_DIRECT_WIDTH_PX || boxSize.h < MIN_DIRECT_HEIGHT_PX);

  const scaleX = useSmallFrameScale ? boxSize.w / SCALED_IFRAME_W : 1;
  const scaleY = useSmallFrameScale ? boxSize.h / SCALED_IFRAME_H : 1;

  // Compact icon sizing adapts cleanly to small boxes (e.g. mobile portrait)
  const isCompact = boxSize.w > 0 && (boxSize.w < 140 || boxSize.h < 90);

  const boxStyle: React.CSSProperties = {
    left: `${hotspot.x}%`,
    top: `${hotspot.y}%`,
    width: `${hotspot.width}%`,
    height: `${hotspot.height}%`,
    pointerEvents: disablePointerEvents ? 'none' : 'auto',
    touchAction: 'none',
  };

  return (
    <div
      ref={containerRef}
      data-oms-interactive-overlay="video"
      style={boxStyle}
      onPointerDown={stopBubble}
      onDoubleClick={stopBubble}
      onClick={stopBubble}
      className="absolute overflow-hidden"
    >
      {isActive ? (
        /* Active Clean Inline Video Player with GPU-isolated memoized iframe */
        <div
          ref={videoContainerRef}
          onMouseMove={() => {
            if (isPlaying) revealControlsAndScheduleHide(true);
          }}
          onPointerMove={(e) => {
            if (e.pointerType === 'mouse' && isPlaying) {
              revealControlsAndScheduleHide(true);
            }
          }}
          style={{ touchAction: 'none', pointerEvents: disablePointerEvents ? 'none' : 'auto' }}
          className="relative w-full h-full bg-black overflow-hidden"
        >
          <IsolatedYouTubeIframe
            iframeRef={iframeRef}
            embedSrc={embedSrc}
            title={hotspot.label || 'Video player'}
            useSmallFrameScale={useSmallFrameScale}
            scaleX={scaleX}
            scaleY={scaleY}
            onLoad={handleIframeLoad}
          />

          {/* Transparent click-shield layer prevents YouTube native hover UI clutter; tap reveals pill when hidden */}
          <button
            type="button"
            onClick={handleVideoSurfaceClick}
            aria-label={
              !controlsVisible
                ? 'Show video controls'
                : isPlaying
                  ? 'Pause video'
                  : 'Play video'
            }
            style={{ touchAction: 'none', pointerEvents: disablePointerEvents ? 'none' : 'auto' }}
            className="absolute inset-0 w-full h-full bg-transparent cursor-pointer focus:outline-none z-10"
          >
            {!isPlaying && (
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-black/75 text-white border border-white/35 shadow-lg">
                <Play className="w-4 h-4 fill-white ml-0.5" />
              </span>
            )}
          </button>

          {/* Top-left compact fullscreen toggle — synced with the same 4.5s auto-hide timer */}
          <button
            type="button"
            onClick={(e) => void handleToggleVideoFullscreen(e)}
            onMouseEnter={clearControlsHideTimer}
            onMouseLeave={() => {
              if (isPlaying) revealControlsAndScheduleHide(true);
            }}
            aria-label={isVideoFullscreen ? 'Exit fullscreen' : 'Fullscreen video'}
            title={isVideoFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            style={{
              opacity: controlsVisible ? 1 : 0,
              transform: controlsVisible ? 'translateY(0)' : 'translateY(-8px)',
              transition: 'all 350ms ease',
              pointerEvents: controlsVisible ? 'auto' : 'none',
            }}
            className="absolute top-2 left-2 z-20 bg-black/55 hover:bg-black/80 text-white rounded-md p-1.5 backdrop-blur-sm cursor-pointer"
          >
            {isVideoFullscreen ? (
              <Minimize2 className={isCompact && !isVideoFullscreen ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
            ) : (
              <Maximize2 className={isCompact && !isVideoFullscreen ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
            )}
          </button>

          {/* Minimal unobtrusive floating corner pill — smoothly auto-hides after 4.5s of playback */}
          <div
            style={{
              opacity: controlsVisible ? 1 : 0,
              transform: controlsVisible ? 'translateY(0)' : 'translateY(-8px)',
              transition: 'all 350ms ease',
              pointerEvents: controlsVisible ? 'auto' : 'none',
            }}
            onMouseEnter={clearControlsHideTimer}
            onMouseLeave={() => {
              if (isPlaying) revealControlsAndScheduleHide(true);
            }}
            className="absolute bottom-1.5 right-1.5 z-20 flex items-center gap-1 rounded-full bg-black/78 border border-white/25 px-1.5 py-0.5 text-white"
          >
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              title={isPlaying ? 'Pause' : 'Play'}
              className={`${isCompact ? 'w-5 h-5' : 'w-6 h-6'} rounded-full flex items-center justify-center hover:bg-white/20 cursor-pointer`}
            >
              {isPlaying ? (
                <Pause className={isCompact ? 'w-2.5 h-2.5 fill-white' : 'w-3 h-3 fill-white'} />
              ) : (
                <Play className={`${isCompact ? 'w-2.5 h-2.5' : 'w-3 h-3'} fill-white ml-0.5`} />
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={isMuted ? 'Unmute' : 'Mute'}
              title={isMuted ? 'Unmute' : 'Mute'}
              className={`${isCompact ? 'w-5 h-5' : 'w-6 h-6'} rounded-full flex items-center justify-center hover:bg-white/20 cursor-pointer ${
                isMuted ? 'text-amber-300' : 'text-white'
              }`}
            >
              {isMuted ? (
                <VolumeX className={isCompact ? 'w-2.5 h-2.5' : 'w-3 h-3'} />
              ) : (
                <Volume2 className={isCompact ? 'w-2.5 h-2.5' : 'w-3 h-3'} />
              )}
            </button>

            <button
              type="button"
              onClick={handleCloseInline}
              aria-label="Close video"
              title="Close video"
              className={`${isCompact ? 'w-5 h-5' : 'w-6 h-6'} rounded-full flex items-center justify-center hover:bg-white/20 cursor-pointer text-white/90`}
            >
              <X className={isCompact ? 'w-2.5 h-2.5' : 'w-3 h-3'} />
            </button>
          </div>
        </div>
      ) : mode === 'subtle_blink_overlay' ? (
        /* Mode 2: Keep PDF art crisp with 4.5s shimmer; touch devices always show clear Play icon at 0.88 opacity */
        <button
          type="button"
          onClick={handleStartPlayback}
          aria-label={`Play video: ${hotspot.label || 'Interactive video'}`}
          title={hotspot.label || 'Click to play video'}
          className="oms-subtle-hotspot-blink w-full h-full cursor-pointer rounded-[2px] flex items-center justify-center group focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
        >
          <span
            style={{ backgroundColor: `${accent}d9` }}
            className="oms-blink-play-icon inline-flex items-center justify-center w-9 h-9 rounded-full text-white shadow-lg border border-white/45"
          >
            <Play className="w-4 h-4 fill-white ml-0.5" />
          </span>
        </button>
      ) : (
        /* Mode 3: Admin-selected Custom Play Button Shape & Size (no bulky YouTube thumbnail/banner) */
        <button
          type="button"
          onClick={handleStartPlayback}
          aria-label={`Play video: ${hotspot.label || 'Watch Video'}`}
          title={hotspot.label || 'Play video'}
          className="w-full h-full flex items-center justify-center p-1 bg-transparent hover:bg-black/8 transition-colors cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
        >
          <CustomPlayButtonVisual
            shape={hotspot.buttonShape}
            size={hotspot.buttonSize}
            accentColor={accent}
            label={hotspot.label}
            interactive
          />
        </button>
      )}
    </div>
  );
}

export const CleanYouTubeHotspot = React.memo(
  CleanYouTubeHotspotInner,
  (prev, next) =>
    prev.disabled === next.disabled &&
    prev.disablePointerEvents === next.disablePointerEvents &&
    prev.onPlayingStateChange === next.onPlayingStateChange &&
    prev.hotspot.id === next.hotspot.id &&
    prev.hotspot.page === next.hotspot.page &&
    prev.hotspot.x === next.hotspot.x &&
    prev.hotspot.y === next.hotspot.y &&
    prev.hotspot.width === next.hotspot.width &&
    prev.hotspot.height === next.hotspot.height &&
    prev.hotspot.youtubeUrl === next.hotspot.youtubeUrl &&
    prev.hotspot.youtubeId === next.hotspot.youtubeId &&
    prev.hotspot.label === next.hotspot.label &&
    prev.hotspot.mode === next.hotspot.mode &&
    prev.hotspot.accentColor === next.hotspot.accentColor &&
    prev.hotspot.buttonShape === next.hotspot.buttonShape &&
    prev.hotspot.buttonSize === next.hotspot.buttonSize
);
