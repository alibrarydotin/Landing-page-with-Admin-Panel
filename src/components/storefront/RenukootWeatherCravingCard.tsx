import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { StorefrontRoute } from '../../types/storefront';

export interface CachedWeather {
  tempC: number;
  apparentC: number;
  weatherCode: number;
  cloudCover: number;
  isDay: boolean;
  fetchedAt: number;
}

export const WEATHER_CACHE_KEY = 'oms:renukoot-weather:v2';
export const CACHE_TTL_MS = 5 * 60 * 1000;
export const RENUKOOT_WEATHER_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=24.205&longitude=83.035&current=temperature_2m,apparent_temperature,is_day,weather_code,cloud_cover&timezone=Asia%2FKolkata';

function getISTHour(): number {
  try {
    const formatted = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      hour12: false,
    }).format(new Date());
    const n = Number(formatted);
    if (Number.isFinite(n)) return n % 24;
  } catch {
    // Fallback to device clock
  }
  return new Date().getHours();
}

export function getTimeOfDayFallback(): CachedWeather {
  const hour = getISTHour();
  const isDay = hour >= 6 && hour < 18;
  // Never default to a bright sunny day during Renukoot winter nights/mornings
  const month = new Date().getMonth(); // 0=Jan, 11=Dec
  const isWinter = month === 11 || month === 0 || month === 1;
  const tempC = isWinter
    ? hour >= 12 && hour < 16
      ? 22
      : 16
    : hour >= 11 && hour < 16
      ? 28
      : 21;
  return {
    tempC,
    apparentC: tempC - 1,
    weatherCode: isWinter && (hour < 9 || hour >= 18) ? 45 : isDay ? 2 : 1,
    cloudCover: isWinter ? 65 : isDay ? 40 : 50,
    isDay,
    fetchedAt: 0,
  };
}

export function readCachedWeather(): CachedWeather | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedWeather>;
    if (
      typeof parsed.tempC === 'number' &&
      typeof parsed.weatherCode === 'number' &&
      typeof parsed.cloudCover === 'number' &&
      typeof parsed.isDay === 'boolean' &&
      typeof parsed.fetchedAt === 'number' &&
      Date.now() - parsed.fetchedAt < CACHE_TTL_MS
    ) {
      return parsed as CachedWeather;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

export function writeCachedWeather(data: CachedWeather): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export type AtmosphericStage = 'rain' | 'fog' | 'cloudy' | 'night' | 'sunny' | 'pleasant';

export function classifyStage(w: CachedWeather): AtmosphericStage {
  const code = w.weatherCode;
  if (
    (code >= 51 && code <= 67) ||
    (code >= 80 && code <= 82) ||
    (code >= 95 && code <= 99)
  ) {
    return 'rain';
  }
  if (code === 45 || code === 48 || (w.tempC < 19 && (!w.isDay || w.cloudCover >= 40))) {
    return 'fog';
  }
  if (code === 1 || code === 2 || code === 3 || w.cloudCover >= 45) {
    return 'cloudy';
  }
  if (!w.isDay) {
    return 'night';
  }
  if (w.isDay && w.cloudCover < 45 && w.tempC >= 23) {
    return 'sunny';
  }
  return 'pleasant';
}

function getStagePresentation(stage: AtmosphericStage, w: CachedWeather): {
  conditionLabel: string;
  suggestion: string;
  route: StorefrontRoute;
  bgClass: string;
} {
  switch (stage) {
    case 'fog':
      return {
        conditionLabel: w.weatherCode === 45 || w.weatherCode === 48 ? 'Foggy & Misty' : 'Chilly & Misty',
        suggestion: 'Chilly Fog in Renukoot · Warm up with Hot Truffle Cake & Espresso',
        route: 'cake-studio',
        bgClass: 'bg-gradient-to-br from-[#1B1829] via-[#2B1B24] to-[#1A1016]',
      };
    case 'rain':
      return {
        conditionLabel: 'Rain & Drizzle',
        suggestion: 'Rainy Weather in Renukoot · Hot Snacks & Warm Desserts Delivered',
        route: 'menu',
        bgClass: 'bg-gradient-to-br from-[#0F2A33] via-[#172836] to-[#181220]',
      };
    case 'cloudy':
      return {
        conditionLabel: w.cloudCover >= 75 ? 'Overcast' : 'Cloudy & Misty',
        suggestion: 'Cloudy Vibes · Treat yourself to Fresh Pastries & Café Classics',
        route: 'menu',
        bgClass: 'bg-gradient-to-br from-[#1E1C35] via-[#341E36] to-[#1B1322]',
      };
    case 'night':
      return {
        conditionLabel: 'Clear Night',
        suggestion: 'Starry Night Cravings · Order Artisanal Gelato & Celebration Boxes',
        route: 'menu',
        bgClass: 'bg-gradient-to-br from-[#0E132B] via-[#221633] to-[#150E1E]',
      };
    case 'sunny':
      return {
        conditionLabel: 'Sunny & Warm',
        suggestion: 'Sunny Day · Cool down with Handcrafted Artisanal Gelato',
        route: 'menu',
        bgClass: 'bg-gradient-to-br from-[#4B230B] via-[#663110] to-[#341709]',
      };
    default:
      return {
        conditionLabel: 'Pleasant Breeze',
        suggestion: 'Perfect weather for Celebrations & Fresh Artisanal Scoops',
        route: 'menu',
        bgClass: 'bg-gradient-to-br from-[#2B1726] via-[#3D1D28] to-[#211018]',
      };
  }
}

export function AtmosphericBackground({ stage }: { stage: AtmosphericStage }) {
  if (stage === 'fog') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="oms-fog-wave absolute -bottom-4 -left-1/4 w-[150%] h-14 rounded-full bg-gradient-to-r from-transparent via-[#DDE3F0]/25 to-transparent blur-md" />
        <div className="oms-fog-wave-alt absolute top-1 -left-1/4 w-[150%] h-12 rounded-full bg-gradient-to-r from-transparent via-[#F0DFC2]/14 to-transparent blur-lg" />
        <div className="absolute -top-6 -right-4 w-24 h-24 rounded-full bg-[#C9D2E8]/15 blur-2xl" />
      </div>
    );
  }
  if (stage === 'cloudy' || stage === 'pleasant') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="oms-cloud-drift-slow absolute -top-5 right-2 w-32 h-14 rounded-full bg-[#C4B7DC]/16 blur-xl" />
        <div className="oms-fog-wave absolute -bottom-5 left-0 w-[130%] h-12 rounded-full bg-gradient-to-r from-transparent via-[#D8B26E]/14 to-transparent blur-md" />
      </div>
    );
  }
  if (stage === 'rain') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="oms-wx-rain absolute top-1 left-[18%] w-px h-5 bg-sky-200/55 rotate-[18deg]" />
        <div
          className="oms-wx-rain absolute top-0 left-[46%] w-px h-6 bg-sky-100/50 rotate-[18deg]"
          style={{ animationDelay: '0.35s' }}
        />
        <div
          className="oms-wx-rain absolute top-2 left-[76%] w-px h-5 bg-sky-200/50 rotate-[18deg]"
          style={{ animationDelay: '0.7s' }}
        />
        <div className="absolute -bottom-6 inset-x-0 h-14 bg-gradient-to-t from-sky-300/12 to-transparent blur-md" />
      </div>
    );
  }
  if (stage === 'night') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="oms-wx-twinkle absolute top-2.5 right-6 w-1.5 h-1.5 rounded-full bg-[#F9E5B2]" />
        <span
          className="oms-wx-twinkle absolute top-5 right-14 w-1 h-1 rounded-full bg-white/80"
          style={{ animationDelay: '0.7s' }}
        />
        <span
          className="oms-wx-twinkle absolute bottom-4 left-24 w-1 h-1 rounded-full bg-[#E8C87A]"
          style={{ animationDelay: '1.3s' }}
        />
        <div className="absolute -top-8 -right-6 w-28 h-28 rounded-full bg-[#D8B26E]/14 blur-2xl" />
      </div>
    );
  }
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="oms-wx-spin absolute -top-10 -right-10 w-32 h-32 rounded-full bg-[radial-gradient(circle,rgba(255,213,128,0.28)_0%,rgba(255,180,70,0.08)_48%,transparent_72%)]" />
      <div className="absolute -bottom-6 left-4 w-28 h-12 rounded-full bg-[#F5C56B]/18 blur-xl" />
    </div>
  );
}

export function AnimatedWeatherSceneIcon({
  stage,
  className = 'w-9 h-9 shrink-0',
}: {
  stage: AtmosphericStage;
  className?: string;
}) {
  if (stage === 'fog') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <path
          d="M23.5 19.5A6.2 6.2 0 0 1 17 10a6.1 6.1 0 1 0 8.5 8.5c-.6.4-1.3.8-2 1Z"
          fill="#F4D898"
          className="oms-wx-float"
        />
        <g className="oms-wx-drift">
          <path
            d="M9 22.5h18.5a4.5 4.5 0 0 0 .5-8.9 6.2 6.2 0 0 0-11.8-1.4A4.6 4.6 0 0 0 9 22.5Z"
            fill="#E3E8F4"
            fillOpacity="0.92"
          />
        </g>
        <g stroke="#CFD9EC" strokeWidth="1.9" strokeLinecap="round">
          <line x1="8" y1="27" x2="29" y2="27" className="oms-fog-wave" />
          <line x1="12" y1="31.5" x2="32" y2="31.5" className="oms-fog-wave-alt" />
        </g>
      </svg>
    );
  }

  if (stage === 'rain') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <g className="oms-wx-drift">
          <path
            d="M10.5 22h17a5 5 0 0 0 .9-9.9 6.8 6.8 0 0 0-13.1-1.5A5.2 5.2 0 0 0 10.5 22Z"
            fill="#DCE7F2"
          />
        </g>
        <g stroke="#8AD0F5" strokeWidth="2" strokeLinecap="round">
          <line x1="14" y1="25" x2="12.5" y2="30" className="oms-wx-rain" />
          <line
            x1="20.5"
            y1="25.5"
            x2="19"
            y2="30.5"
            className="oms-wx-rain"
            style={{ animationDelay: '0.35s' }}
          />
          <line
            x1="27"
            y1="25"
            x2="25.5"
            y2="30"
            className="oms-wx-rain"
            style={{ animationDelay: '0.7s' }}
          />
        </g>
      </svg>
    );
  }

  if (stage === 'night') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <circle cx="29" cy="10" r="1.6" fill="#FCE9B5" className="oms-wx-twinkle" />
        <circle
          cx="11"
          cy="12"
          r="1.1"
          fill="#E8C77F"
          className="oms-wx-twinkle"
          style={{ animationDelay: '0.7s' }}
        />
        <g className="oms-wx-float">
          <path
            d="M24.5 26.5A8.6 8.6 0 0 1 15.2 13a8.4 8.4 0 1 0 11.7 11.9 8.6 8.6 0 0 1-2.4 1.6Z"
            fill="#F4D590"
          />
        </g>
      </svg>
    );
  }

  if (stage === 'sunny') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <g className="oms-wx-spin" stroke="#FFD57A" strokeWidth="2.2" strokeLinecap="round">
          <line x1="20" y1="3.5" x2="20" y2="7.5" />
          <line x1="20" y1="32.5" x2="20" y2="36.5" />
          <line x1="3.5" y1="20" x2="7.5" y2="20" />
          <line x1="32.5" y1="20" x2="36.5" y2="20" />
          <line x1="8.3" y1="8.3" x2="11.1" y2="11.1" />
          <line x1="28.9" y1="28.9" x2="31.7" y2="31.7" />
          <line x1="31.7" y1="8.3" x2="28.9" y2="11.1" />
          <line x1="11.1" y1="28.9" x2="8.3" y2="31.7" />
        </g>
        <circle cx="20" cy="20" r="7.5" fill="#F8C85C" />
        <circle cx="20" cy="20" r="10.2" fill="#FFD57A" fillOpacity="0.22" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <circle cx="25.5" cy="14" r="5" fill="#E8C67C" opacity="0.72" />
      <g className="oms-cloud-drift-slow">
        <path
          d="M11 26.5h17.5a5 5 0 0 0 .9-9.9 6.6 6.6 0 0 0-12.7-1.5A5.1 5.1 0 0 0 11 26.5Z"
          fill="#EDE5F5"
          fillOpacity="0.95"
        />
      </g>
      <path
        d="M16 30h13a3 3 0 0 0 .5-5.9 4 4 0 0 0-7.6-.9A3.1 3.1 0 0 0 16 30Z"
        fill="#FFFFFF"
        fillOpacity="0.58"
        className="oms-wx-drift"
      />
    </svg>
  );
}

interface RenukootWeatherCravingCardProps {
  onSelectRoute: (route: StorefrontRoute) => void;
}

export function RenukootWeatherCravingCard({ onSelectRoute }: RenukootWeatherCravingCardProps) {
  const [weather, setWeather] = useState<CachedWeather>(
    () => readCachedWeather() ?? getTimeOfDayFallback()
  );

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

  const stage = classifyStage(weather);
  const info = getStagePresentation(stage, weather);

  return (
    <button
      type="button"
      onClick={() => onSelectRoute(info.route)}
      className={`mt-3 w-full rounded-2xl p-3.5 relative overflow-hidden border border-[#D8B26E]/50 shadow-lg text-left transition-transform active:scale-[0.99] cursor-pointer ${info.bgClass}`}
    >
      <AtmosphericBackground stage={stage} />
      <div className="relative z-10 flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-white/10 border border-white/15 backdrop-blur-xs flex items-center justify-center shrink-0 shadow-inner">
          <AnimatedWeatherSceneIcon stage={stage} />
        </div>
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-black/30 border border-[#F3D79B]/35 px-2.5 py-0.5 text-[11px] font-bold text-[#F7DDA3] tabular-nums shadow-xs">
            <span>{Math.round(weather.tempC)}°C</span>
            <span aria-hidden="true" className="opacity-60">·</span>
            <span>{info.conditionLabel}</span>
            <span aria-hidden="true" className="opacity-60">·</span>
            <span>Renukoot</span>
          </span>
          <p className="mt-1.5 text-xs font-medium text-[#FFF9F0] leading-snug whitespace-normal flex items-end justify-between gap-2">
            <span>{info.suggestion}</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#F3D79B] shrink-0 mb-0.5" />
          </p>
        </div>
      </div>
    </button>
  );
}
