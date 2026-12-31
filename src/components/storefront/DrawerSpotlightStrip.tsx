import { TouchEvent, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Copy, Sparkles, Tag } from 'lucide-react';
import { OccasionalFestivalBannerConfig } from '../../types/oms';
import { StorefrontRoute } from '../../types/storefront';
import {
  FestivalPresetDefinition,
  getFestivalPreset,
  isOccasionalBannerLive,
} from '../../utils/festivalPresets';
import {
  AnimatedWeatherSceneIcon,
  AtmosphericBackground,
  AtmosphericStage,
  CachedWeather,
  RENUKOOT_WEATHER_URL,
  classifyStage,
  getTimeOfDayFallback,
  readCachedWeather,
  writeCachedWeather,
} from './RenukootWeatherCravingCard';

interface CompactOffer {
  title: string;
  promoCode: string;
  route: StorefrontRoute;
}

const DEFAULT_OFFER: CompactOffer = {
  title: 'Flat ₹100 Off First App Order',
  promoCode: 'SCOOP100',
  route: 'menu',
};

function getCompactWeatherCopy(
  stage: AtmosphericStage,
  w: CachedWeather
): {
  conditionLabel: string;
  cravingLine: string;
  route: StorefrontRoute;
  bgClass: string;
} {
  switch (stage) {
    case 'fog':
      return {
        conditionLabel: w.weatherCode === 45 || w.weatherCode === 48 ? 'Misty & Foggy' : 'Misty & Chilly',
        cravingLine: 'Hot Truffle Cake & Coffee',
        route: 'cake-studio',
        bgClass: 'bg-gradient-to-r from-[#1A1728] via-[#2B1B24] to-[#1D121A]',
      };
    case 'rain':
      return {
        conditionLabel: 'Rain & Drizzle',
        cravingLine: 'Hot Snacks & Warm Desserts',
        route: 'menu',
        bgClass: 'bg-gradient-to-r from-[#0F2A33] via-[#182938] to-[#181220]',
      };
    case 'cloudy':
      return {
        conditionLabel: w.cloudCover >= 75 ? 'Overcast' : 'Misty & Cloudy',
        cravingLine: 'Hot Truffle Cake & Coffee',
        route: 'cake-studio',
        bgClass: 'bg-gradient-to-r from-[#1E1C35] via-[#341E36] to-[#1B1322]',
      };
    case 'night':
      return {
        conditionLabel: 'Clear Night',
        cravingLine: 'Gelato & Celebration Boxes',
        route: 'menu',
        bgClass: 'bg-gradient-to-r from-[#0E132B] via-[#221633] to-[#150E1E]',
      };
    case 'sunny':
      return {
        conditionLabel: 'Sunny & Warm',
        cravingLine: 'Chilled Artisanal Gelato Scoops',
        route: 'menu',
        bgClass: 'bg-gradient-to-r from-[#4B230B] via-[#663110] to-[#341709]',
      };
    default:
      return {
        conditionLabel: 'Pleasant Breeze',
        cravingLine: 'Fresh Scoops & Celebrations',
        route: 'menu',
        bgClass: 'bg-gradient-to-r from-[#2B1726] via-[#3D1D28] to-[#211018]',
      };
  }
}

function CompactFestivalMotif({
  kind,
  accent,
}: {
  kind: FestivalPresetDefinition['animationKind'];
  accent: string;
}) {
  if (kind === 'snow') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="oms-snow-fall absolute top-0 left-[22%] w-1.5 h-1.5 rounded-full bg-white/80" />
        <span
          className="oms-snow-fall absolute top-0 left-[68%] w-1 h-1 rounded-full bg-[#F5DCA0]/85"
          style={{ animationDelay: '1.1s' }}
        />
      </div>
    );
  }
  if (kind === 'crescent') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <svg viewBox="0 0 40 40" className="absolute right-10 -top-1 w-10 h-10 opacity-45 oms-wx-float">
          <path d="M24 27A9 9 0 0 1 14 13a8.8 8.8 0 1 0 12 12.2 9 9 0 0 1-2 1.8Z" fill={accent} />
        </svg>
      </div>
    );
  }
  if (kind === 'diya') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute right-8 -top-4 w-20 h-20 rounded-full blur-xl opacity-45 oms-festive-sparkle"
          style={{ backgroundColor: accent }}
        />
      </div>
    );
  }
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <svg viewBox="0 0 80 44" className="absolute right-6 top-0 w-20 h-12 opacity-65">
        <path d="M62 6l1.5 4.5L68 12l-4.5 1.5L62 18l-1.5-4.5L56 12l4.5-1.5L62 6Z" fill={accent} className="oms-festive-sparkle" />
        <circle cx="44" cy="14" r="1.4" fill="#FFFFFF" className="oms-festive-sparkle" style={{ animationDelay: '0.9s' }} />
      </svg>
    </div>
  );
}

interface DrawerSpotlightStripProps {
  banner?: OccasionalFestivalBannerConfig | null;
  activeOffer?: CompactOffer;
  onNavigate: (route: StorefrontRoute) => void;
}

export function DrawerSpotlightStrip({
  banner,
  activeOffer = DEFAULT_OFFER,
  onNavigate,
}: DrawerSpotlightStripProps) {
  const [activeSlide, setActiveSlide] = useState<0 | 1>(0);
  const [isPaused, setIsPaused] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [weather, setWeather] = useState<CachedWeather>(
    () => readCachedWeather() ?? getTimeOfDayFallback()
  );

  const touchStartXRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const cached = readCachedWeather();
    if (cached) {
      setWeather(cached);
      return;
    }

    const controller = new AbortController();
    fetch(RENUKOOT_WEATHER_URL, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          json: {
            current?: {
              temperature_2m?: number;
              apparent_temperature?: number;
              is_day?: number;
              weather_code?: number;
              cloud_cover?: number;
            };
          } | null
        ) => {
          const cur = json?.current;
          if (!cur || typeof cur.temperature_2m !== 'number') return;
          const next: CachedWeather = {
            tempC: Math.round(cur.temperature_2m),
            apparentC:
              typeof cur.apparent_temperature === 'number'
                ? Math.round(cur.apparent_temperature)
                : Math.round(cur.temperature_2m),
            weatherCode: typeof cur.weather_code === 'number' ? cur.weather_code : 2,
            cloudCover: typeof cur.cloud_cover === 'number' ? cur.cloud_cover : 50,
            isDay: typeof cur.is_day === 'number' ? cur.is_day === 1 : getTimeOfDayFallback().isDay,
            fetchedAt: Date.now(),
          };
          writeCachedWeather(next);
          setWeather(next);
        }
      )
      .catch(() => {
        // Keep accurate IST time-of-day fallback silently
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (isPaused) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev === 0 ? 1 : 0));
    }, 4000);
    return () => window.clearInterval(timer);
  }, [isPaused]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const stage = classifyStage(weather);
  const wx = getCompactWeatherCopy(stage, weather);
  const liveBanner = isOccasionalBannerLive(banner) ? banner : null;
  const preset = liveBanner ? getFestivalPreset(liveBanner.themeId) : null;

  const handleCopyCode = async (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(clean);
    } catch {
      // Clipboard blocked silently
    }
    setCopiedCode(clean);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopiedCode(null), 1800);
  };

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    setIsPaused(true);
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    const startX = touchStartXRef.current;
    const endX = e.changedTouches[0]?.clientX ?? null;
    touchStartXRef.current = null;
    if (startX !== null && endX !== null) {
      const delta = endX - startX;
      if (Math.abs(delta) > 36) {
        setActiveSlide((prev) => (delta < 0 ? (prev === 0 ? 1 : 0) : prev === 1 ? 0 : 1));
      }
    }
    setIsPaused(false);
  };

  const promoCode = (liveBanner ? liveBanner.promoCode ?? '' : activeOffer.promoCode).trim().toUpperCase();
  const isCopied = Boolean(promoCode) && copiedCode === promoCode;

  return (
    <div
      className="relative h-[68px] w-full rounded-[12px] overflow-hidden border border-[#D8B26E]/55 shadow-md"
      style={
        activeSlide === 1 && preset
          ? { background: preset.bgGradient, borderColor: preset.borderColor }
          : undefined
      }
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      aria-roledescription="carousel"
      aria-label="Renukoot live weather and active offers"
    >
      {/* Dot indicators */}
      <div className="absolute top-2 right-2.5 z-20 flex items-center gap-1">
        {([0, 1] as const).map((idx) => (
          <button
            key={idx}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveSlide(idx);
            }}
            aria-label={idx === 0 ? 'Show live weather' : liveBanner ? 'Show festival banner' : 'Show active offer'}
            aria-current={activeSlide === idx ? 'true' : undefined}
            className={`h-1.5 rounded-full transition-all cursor-pointer ${
              activeSlide === idx ? 'w-3.5 bg-[#F5D88A]' : 'w-1.5 bg-white/40 hover:bg-white/70'
            }`}
          />
        ))}
      </div>

      {/* Sliding track */}
      <div
        className="flex h-full w-[200%] transition-transform duration-500 ease-out"
        style={{ transform: activeSlide === 0 ? 'translateX(0%)' : 'translateX(-50%)' }}
      >
        {/* SLIDE 1: Real-Time Renukoot Weather & Fog/Cloud Mood */}
        <button
          type="button"
          onClick={() => onNavigate(wx.route)}
          className={`relative w-1/2 h-full px-2.5 py-2 flex items-center gap-2 text-left cursor-pointer overflow-hidden ${wx.bgClass}`}
        >
          <AtmosphericBackground stage={stage} />
          <div className="relative z-10 w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
            <AnimatedWeatherSceneIcon stage={stage} className="w-6 h-6 shrink-0" />
          </div>
          <div className="relative z-10 min-w-0 flex-1">
            <div className="pr-7 flex items-center gap-1 text-[10px] font-bold text-[#F7DDA3] leading-none tabular-nums whitespace-nowrap overflow-hidden">
              <span>{Math.round(weather.tempC)}°C</span>
              <span aria-hidden="true" className="opacity-60">·</span>
              <span className="truncate">{wx.conditionLabel}</span>
              <span aria-hidden="true" className="opacity-60 shrink-0">·</span>
              <span className="shrink-0">Renukoot</span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-1 min-w-0">
              <span className="text-[11px] font-medium text-[#FFF9F0] leading-tight whitespace-nowrap truncate">
                {wx.cravingLine}
              </span>
              <ArrowRight className="w-3 h-3 text-[#F3D79B] shrink-0" />
            </div>
          </div>
        </button>

        {/* SLIDE 2: Occasional Festival Banner OR Active Offer */}
        <div
          className="relative w-1/2 h-full px-2.5 py-2 flex items-center gap-2 overflow-hidden"
          style={{
            background: preset
              ? preset.bgGradient
              : 'linear-gradient(135deg, #3A1620 0%, #52202E 55%, #2B1017 100%)',
          }}
        >
          {preset ? (
            <CompactFestivalMotif kind={preset.animationKind} accent={preset.accentColor} />
          ) : (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-6 -right-4 w-24 h-24 rounded-full bg-[#F3D79B]/18 blur-xl"
            />
          )}
          <div
            className="relative z-10 w-8 h-8 rounded-lg border flex items-center justify-center shrink-0"
            style={{
              backgroundColor: preset ? preset.badgeBg : 'rgba(243, 215, 155, 0.16)',
              borderColor: preset ? preset.borderColor : 'rgba(243, 215, 155, 0.4)',
              color: preset ? preset.accentColor : '#F5D88A',
            }}
          >
            {liveBanner ? <Sparkles className="w-3.5 h-3.5" /> : <Tag className="w-3.5 h-3.5" />}
          </div>
          <div className="relative z-10 min-w-0 flex-1 pr-1">
            <button
              type="button"
              onClick={() => onNavigate(liveBanner ? liveBanner.targetRoute : activeOffer.route)}
              className="block w-full text-left cursor-pointer min-w-0"
            >
              <span
                className="block text-[10px] font-bold uppercase tracking-[0.06em] leading-none truncate"
                style={{ color: preset ? preset.badgeText : '#F7DDA3' }}
              >
                {liveBanner && preset ? preset.eyebrow : 'ACTIVE OFFER'}
              </span>
              <span className="mt-1 flex items-center gap-1 min-w-0">
                <span className="text-[11px] font-semibold text-[#FFF9F0] leading-tight truncate">
                  {liveBanner ? liveBanner.title : activeOffer.title}
                </span>
                <ArrowRight className="w-3 h-3 text-[#F3D79B] shrink-0" />
              </span>
            </button>
          </div>
          {promoCode && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleCopyCode(promoCode);
              }}
              aria-label={`Copy promo code ${promoCode}`}
              className="relative z-10 mt-3 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-[#F5D88A]/55 bg-black/30 hover:bg-black/45 text-[10px] font-mono font-bold text-[#FFF3CE] shrink-0 cursor-pointer transition-colors"
            >
              {isCopied ? (
                <>
                  <Check className="w-2.5 h-2.5 text-emerald-300" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-2.5 h-2.5 text-[#F5D88A]" />
                  <span>{promoCode}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
