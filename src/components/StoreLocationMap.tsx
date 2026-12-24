import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  MapMouseEvent,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { Outlet } from '../types/oms';
import { CLOUDINARY_STORE_PIN_LOGO_URL } from '../utils/logoResolver';
import { getOutletOperatingStatus } from '../utils/outletHours';
import { useServerClock } from '../utils/serverTime';

const GOOGLE_MAPS_API_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';

const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];
const DEFAULT_CENTER = { lat: 24.2145649, lng: 83.0364827 };

export const DEFAULT_STORE_PIN_LOGO_URL = CLOUDINARY_STORE_PIN_LOGO_URL;

function BrandLogoAvatar({
  src,
  alt,
  primaryColor,
  shape = 'circle',
  className = 'w-full h-full',
}: {
  src: string;
  alt: string;
  primaryColor: string;
  shape?: 'circle' | 'rounded' | 'square';
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const shapeRadiusCls =
    shape === 'circle' ? 'rounded-full' : shape === 'square' ? 'rounded-sm' : 'rounded-lg';

  if (failed || !src) {
    return (
      <div
        className={`${className} ${shapeRadiusCls} flex items-center justify-center font-bold text-[10px] tracking-tight text-white select-none`}
        style={{ backgroundColor: primaryColor }}
      >
        OMS
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className={`${className} ${shapeRadiusCls} ${
        shape === 'circle' ? 'object-cover' : 'object-contain'
      } block`}
    />
  );
}

function BrandedMapPinMarker({
  logoUrl,
  label,
  ringColor,
  primaryColor,
  isSelected,
  isOpen,
}: {
  logoUrl: string;
  label: string;
  ringColor: string;
  primaryColor: string;
  isSelected: boolean;
  isOpen?: boolean;
}) {
  return (
    <div
      className={`relative flex flex-col items-center cursor-pointer transition-transform duration-200 select-none ${
        isSelected ? 'scale-110' : 'hover:scale-105'
      }`}
    >
      <div
        className={`relative rounded-full bg-white p-0.5 shadow-lg ${
          isSelected ? 'w-12 h-12' : 'w-10 h-10'
        }`}
        style={{
          border: `2.5px solid ${ringColor}`,
          boxShadow: '0 8px 18px -4px rgba(29, 27, 23, 0.42)',
        }}
      >
        <BrandLogoAvatar src={logoUrl} alt={label} primaryColor={primaryColor} />
        {typeof isOpen === 'boolean' && (
          <span
            aria-hidden="true"
            className={`absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white ${
              isOpen ? 'bg-emerald-500' : 'bg-rose-600'
            }`}
          />
        )}
      </div>
      <div
        aria-hidden="true"
        className="w-3 h-3 rotate-45 -mt-1.5 bg-white"
        style={{
          borderRight: `2.5px solid ${ringColor}`,
          borderBottom: `2.5px solid ${ringColor}`,
        }}
      />
      <div
        aria-hidden="true"
        className="w-4 h-1 rounded-full bg-black/25 blur-[1px] mt-0.5"
      />
    </div>
  );
}

function getValidCoords(outlet: Outlet): { lat: number; lng: number } | null {
  const lat = outlet.coordinates?.lat;
  const lng = outlet.coordinates?.lng;
  if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
    return { lat, lng };
  }
  return null;
}

export function extractCoordsFromGoogleMapsUrl(rawUrl: string): { lat: number; lng: number } | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Prefer exact pin coordinates (!3dLAT!4dLNG) present in Google Maps place URLs
  const pinMatch = trimmed.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (pinMatch) {
    const lat = Number(pinMatch[1]);
    const lng = Number(pinMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  }

  // Fallback to viewport coordinates (@LAT,LNG) or query=LAT,LNG
  const atMatch = trimmed.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    const lat = Number(atMatch[1]);
    const lng = Number(atMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  }

  const queryMatch = trimmed.match(/[?&](?:q|query|destination)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (queryMatch) {
    const lat = Number(queryMatch[1]);
    const lng = Number(queryMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  }

  return null;
}

export function extractPlaceFeatureIdFromGoogleMapsUrl(rawUrl: string): string | null {
  const match = rawUrl.match(/!1s(0x[0-9a-fA-F]+:0x[0-9a-fA-F]+)/);
  return match?.[1] ?? null;
}

export function extractPlaceNameFromGoogleMapsUrl(rawUrl: string): string | null {
  const match = rawUrl.match(/\/maps\/place\/([^/@?]+)/);
  if (!match?.[1]) return null;
  try {
    return decodeURIComponent(match[1].replace(/\+/g, ' ')).trim() || null;
  } catch {
    return match[1].replace(/\+/g, ' ').trim() || null;
  }
}

export function buildOfficialPlaceEmbedUrl(params: {
  lat: number;
  lng: number;
  featureId: string;
  placeName: string;
}): string {
  const { lat, lng, featureId, placeName } = params;
  return `https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3644.5!2d${lng}!3d${lat}!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s${encodeURIComponent(featureId)}!2s${encodeURIComponent(placeName)}!5e0!3m2!1sen!2sin`;
}

export interface ParsedGoogleMapEmbed {
  embedSrc: string | null;
  status: 'empty' | 'valid' | 'short-link' | 'invalid';
  message: string;
  hasPlaceDetails?: boolean;
}

const ALLOWED_GOOGLE_MAP_HOSTS = new Set([
  'www.google.com',
  'maps.google.com',
  'google.com',
]);

function isAllowedGoogleMapsUrl(url: URL): boolean {
  return (
    url.protocol === 'https:' &&
    ALLOWED_GOOGLE_MAP_HOSTS.has(url.hostname.toLowerCase()) &&
    url.pathname.startsWith('/maps')
  );
}

/**
 * Safely parses a Google Maps embed HTML snippet (<iframe src="...">), direct embed URL,
 * Google Maps place URL, or raw "lat, lng" coordinates into an allowlisted HTTPS Google Maps
 * embed URL that preserves full Business Place details whenever available. Never renders raw HTML.
 */
export function parseGoogleMapEmbedInput(rawInput?: string): ParsedGoogleMapEmbed {
  const trimmed = (rawInput ?? '').trim();
  if (!trimmed) {
    return {
      embedSrc: null,
      status: 'empty',
      message: 'Using active store branch Google Business Place link automatically.',
    };
  }

  // 1. Raw "lat, lng" coordinates
  const rawCoordMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (rawCoordMatch) {
    const lat = Number(rawCoordMatch[1]);
    const lng = Number(rawCoordMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return {
        embedSrc: `https://maps.google.com/maps?q=${lat},${lng}&z=17&iwloc=A&output=embed`,
        status: 'valid',
        hasPlaceDetails: false,
        message: `Coordinates pinned (${lat.toFixed(5)}, ${lng.toFixed(5)}). Tip: Paste a Google Maps Place link to show the Google Business card too.`,
      };
    }
  }

  // 2. Extract src="..." from pasted Google Maps <iframe ...> HTML snippet
  let candidate = trimmed;
  if (/<iframe/i.test(trimmed)) {
    const srcMatch = trimmed.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
    if (!srcMatch?.[1]) {
      return {
        embedSrc: null,
        status: 'invalid',
        message: 'Could not find a valid src="..." URL inside the pasted iframe code.',
      };
    }
    candidate = srcMatch[1].trim().replace(/&amp;/g, '&');
  }

  // 3. Reject shortened goo.gl / maps.app.goo.gl links with helpful instructions
  if (/^https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(candidate)) {
    return {
      embedSrc: null,
      status: 'short-link',
      message:
        'Shortened maps.app.goo.gl links cannot be embedded directly. Open the link in Google Maps → Share → Embed a map → Copy HTML and paste here.',
    };
  }

  // 4. Parse & strictly validate HTTPS Google Maps URL
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(candidate);
  } catch {
    return {
      embedSrc: null,
      status: 'invalid',
      message:
        'Please paste a valid Google Maps Embed HTML (<iframe>), Embed URL (https://www.google.com/maps/embed?pb=...), or full Google Maps Place URL.',
    };
  }

  if (!isAllowedGoogleMapsUrl(parsedUrl)) {
    return {
      embedSrc: null,
      status: 'invalid',
      message:
        'Only official https://www.google.com/maps or https://maps.google.com URLs are allowed.',
    };
  }

  // Direct embed endpoint (/maps/embed or /maps/embed/v1/... or output=embed)
  if (
    parsedUrl.pathname.startsWith('/maps/embed') ||
    parsedUrl.searchParams.get('output') === 'embed'
  ) {
    return {
      embedSrc: parsedUrl.toString(),
      status: 'valid',
      hasPlaceDetails: parsedUrl.pathname.startsWith('/maps/embed'),
      message: 'Valid Google Maps embed code detected — full place details & live preview active.',
    };
  }

  const fullUrlStr = parsedUrl.toString();
  const coords = extractCoordsFromGoogleMapsUrl(fullUrlStr);
  const featureId = extractPlaceFeatureIdFromGoogleMapsUrl(fullUrlStr);
  const placeName = extractPlaceNameFromGoogleMapsUrl(fullUrlStr);

  // Best case: Full Google Business Profile Place URL (Feature ID + Place Name + Coords)
  // Generates Google's official /maps/embed?pb=... URL so the native Place Details card renders!
  if (featureId && placeName && coords) {
    return {
      embedSrc: buildOfficialPlaceEmbedUrl({
        lat: coords.lat,
        lng: coords.lng,
        featureId,
        placeName,
      }),
      status: 'valid',
      hasPlaceDetails: true,
      message: `Verified Google Place "${placeName}" detected — business details card & exact pin active.`,
    };
  }

  // Named Google Maps Place URL with coordinates (no feature ID)
  if (placeName && coords) {
    return {
      embedSrc: `https://maps.google.com/maps?q=${encodeURIComponent(placeName)}&ll=${coords.lat},${coords.lng}&z=17&iwloc=A&output=embed`,
      status: 'valid',
      hasPlaceDetails: true,
      message: `Converted Google Maps place "${placeName}" with exact coordinates to live map preview.`,
    };
  }

  // Search/query URL with descriptive query text
  const queryParam =
    parsedUrl.searchParams.get('q') ||
    parsedUrl.searchParams.get('query') ||
    parsedUrl.searchParams.get('destination');
  if (queryParam && queryParam.trim() && !/^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/.test(queryParam.trim())) {
    return {
      embedSrc: `https://maps.google.com/maps?q=${encodeURIComponent(queryParam.trim())}&z=16&iwloc=A&output=embed`,
      status: 'valid',
      hasPlaceDetails: true,
      message: 'Converted Google Maps search link to live map preview with place details.',
    };
  }

  // Coordinates-only URL fallback
  if (coords) {
    return {
      embedSrc: `https://maps.google.com/maps?q=${coords.lat},${coords.lng}&z=17&iwloc=A&output=embed`,
      status: 'valid',
      hasPlaceDetails: false,
      message: `Converted Google Maps coordinates (${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}) to live map.`,
    };
  }

  if (placeName) {
    return {
      embedSrc: `https://maps.google.com/maps?q=${encodeURIComponent(placeName)}&z=16&iwloc=A&output=embed`,
      status: 'valid',
      hasPlaceDetails: true,
      message: `Converted Google Maps place "${placeName}" to live map preview.`,
    };
  }

  return {
    embedSrc: null,
    status: 'invalid',
    message:
      'Could not extract location from this link. In Google Maps, click Share → Embed a map → Copy HTML and paste it here.',
  };
}

function buildOutletEmbedUrl(outlet?: Outlet): string | null {
  if (!outlet) return null;
  if (outlet.mapsUrl) {
    const parsed = parseGoogleMapEmbedInput(outlet.mapsUrl);
    if (parsed.embedSrc && parsed.hasPlaceDetails) {
      return parsed.embedSrc;
    }
  }
  const coords = getValidCoords(outlet);
  if (coords) {
    const label = `One More Scoop - ${outlet.name}`.trim();
    return `https://maps.google.com/maps?q=${coords.lat},${coords.lng}+(${encodeURIComponent(label)})&z=17&iwloc=A&output=embed`;
  }
  const query = `One More Scoop ${outlet.name}, ${outlet.address}`.trim();
  if (query) {
    return `https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=16&iwloc=A&output=embed`;
  }
  return null;
}

export function buildPlaceUrl(outlet: Outlet): string {
  if (outlet.mapsUrl && outlet.mapsUrl.startsWith('https://')) {
    return outlet.mapsUrl;
  }
  const coords = getValidCoords(outlet);
  if (coords) {
    return `https://www.google.com/maps/search/?api=1&query=${coords.lat},${coords.lng}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${outlet.name} ${outlet.address}`
  )}`;
}

export function buildDirectionsUrl(outlet: Outlet): string {
  const coords = getValidCoords(outlet);
  if (coords) {
    return `https://www.google.com/maps/dir/?api=1&destination=${coords.lat},${coords.lng}`;
  }
  if (outlet.mapsUrl && outlet.mapsUrl.startsWith('https://')) {
    return outlet.mapsUrl;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${outlet.name} ${outlet.address}`
  )}`;
}

function MapCameraController({
  targetCenter,
  targetZoom,
}: {
  targetCenter: { lat: number; lng: number };
  targetZoom: number;
}) {
  const map = useMap();
  const lat = targetCenter.lat;
  const lng = targetCenter.lng;
  const prevTargetRef = useRef<{ lat: number; lng: number; zoom: number } | null>(null);

  useEffect(() => {
    if (!map) return;
    const prev = prevTargetRef.current;
    if (prev && prev.lat === lat && prev.lng === lng && prev.zoom === targetZoom) {
      return;
    }
    const isInitialSync = prev === null;
    prevTargetRef.current = { lat, lng, zoom: targetZoom };
    if (!isInitialSync) {
      map.panTo({ lat, lng });
      map.setZoom(targetZoom);
    }
  }, [map, lat, lng, targetZoom]);

  return null;
}

function MapLoadGuard({ children, fallback }: { children: React.ReactNode; fallback: React.ReactNode }) {
  const status = useApiLoadingStatus();
  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return <>{fallback}</>;
  }
  return <>{children}</>;
}

function OutletMarker({
  outlet,
  position,
  isSelected,
  onSelect,
  primaryColor,
  secondaryColor,
  pinLogoUrl,
  nowMs,
}: {
  outlet: Outlet;
  position: { lat: number; lng: number };
  isSelected: boolean;
  onSelect: () => void;
  primaryColor: string;
  secondaryColor: string;
  pinLogoUrl: string;
  nowMs: number;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(isSelected);
  const wasSelectedRef = useRef(isSelected);
  const opStatus = getOutletOperatingStatus(outlet, nowMs);

  useEffect(() => {
    if (isSelected && !wasSelectedRef.current) {
      setInfoOpen(true);
    } else if (!isSelected && wasSelectedRef.current) {
      setInfoOpen(false);
    }
    wasSelectedRef.current = isSelected;
  }, [isSelected]);

  const handleClick = useCallback(() => {
    onSelect();
    setInfoOpen(true);
  }, [onSelect]);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={position}
        onClick={handleClick}
        title={`One More Scoop — ${outlet.name}`}
        zIndex={isSelected ? 50 : 10}
      >
        <BrandedMapPinMarker
          logoUrl={pinLogoUrl}
          label={`One More Scoop — ${outlet.name}`}
          ringColor={isSelected ? secondaryColor : primaryColor}
          primaryColor={primaryColor}
          isSelected={isSelected}
          isOpen={opStatus.isOpen}
        />
      </AdvancedMarker>
      {infoOpen && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={300}
          onCloseClick={() => setInfoOpen(false)}
        >
          <div className="p-1 text-left flex flex-col gap-1.5 text-neutral-900">
            <div className="flex items-center gap-2.5">
              <div
                className="w-9 h-9 rounded-full p-0.5 bg-white shrink-0 border"
                style={{ borderColor: secondaryColor }}
              >
                <BrandLogoAvatar
                  src={pinLogoUrl}
                  alt="One More Scoop"
                  primaryColor={primaryColor}
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: secondaryColor }}
                  >
                    {outlet.code}
                  </span>
                  <span
                    className={`text-[10px] font-semibold ${
                      opStatus.isOpen
                        ? 'text-emerald-700'
                        : opStatus.state === 'closed'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {opStatus.statusText}
                  </span>
                </div>
                <p className="text-sm font-bold leading-snug truncate" style={{ color: primaryColor }}>
                  {outlet.name}
                </p>
              </div>
            </div>
            <p className="text-xs text-neutral-700 leading-relaxed">{outlet.address}</p>
            {outlet.landmark && (
              <p className="text-[11px] text-neutral-600">Landmark: {outlet.landmark}</p>
            )}
            <p className="text-[11px] font-mono text-neutral-600">
              {outlet.hours} · {outlet.phone}
            </p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              <a
                href={buildPlaceUrl(outlet)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded text-xs font-semibold text-white"
                style={{ backgroundColor: primaryColor }}
              >
                View on Google Maps →
              </a>
              <a
                href={buildDirectionsUrl(outlet)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded text-xs font-semibold border"
                style={{ borderColor: primaryColor, color: primaryColor }}
              >
                Directions
              </a>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

interface StoreLocationMapProps {
  outlets: Outlet[];
  googleMapEmbedUrl?: string;
  pinLogoUrl?: string;
  pinShape?: 'circle' | 'rounded' | 'square';
  primaryColor?: string;
  secondaryColor?: string;
  surfaceColor?: string;
  displayFont?: string;
  borderRadius?: string;
  iconCls?: string;
  compact?: boolean;
  onEditOutlet?: (outlet: Outlet) => void;
}

export function StoreLocationMap({
  outlets,
  googleMapEmbedUrl,
  pinLogoUrl = DEFAULT_STORE_PIN_LOGO_URL,
  pinShape = 'circle',
  primaryColor = '#411902',
  secondaryColor = '#A5374F',
  surfaceColor = '#FFFFFF',
  displayFont = 'Playfair Display',
  borderRadius = '12px',
  iconCls = 'material-symbols-outlined',
  compact = false,
  onEditOutlet,
}: StoreLocationMapProps) {
  const visibleOutlets = useMemo(
    () => outlets.filter((o) => o.showOnMap !== false),
    [outlets]
  );

  const mappedOutlets = useMemo(
    () =>
      visibleOutlets
        .map((outlet) => ({ outlet, coords: getValidCoords(outlet) }))
        .filter((entry): entry is { outlet: Outlet; coords: { lat: number; lng: number } } =>
          Boolean(entry.coords)
        ),
    [visibleOutlets]
  );

  const { nowMs } = useServerClock(30_000);

  const [selectedOutletId, setSelectedOutletId] = useState<string>(
    mappedOutlets[0]?.outlet.id ?? visibleOutlets[0]?.id ?? ''
  );

  const activeEntry =
    mappedOutlets.find((m) => m.outlet.id === selectedOutletId) ?? mappedOutlets[0];
  const activeOutlet =
    activeEntry?.outlet ??
    visibleOutlets.find((o) => o.id === selectedOutletId) ??
    visibleOutlets[0];

  const center = activeEntry?.coords ?? DEFAULT_CENTER;

  const customEmbed = useMemo(
    () => parseGoogleMapEmbedInput(googleMapEmbedUrl),
    [googleMapEmbedUrl]
  );

  const isPrimaryOutletSelected =
    !activeOutlet || activeOutlet.id === (mappedOutlets[0]?.outlet.id ?? visibleOutlets[0]?.id);

  const activeIframeEmbedSrc = useMemo(() => {
    if (customEmbed.embedSrc && isPrimaryOutletSelected) {
      return customEmbed.embedSrc;
    }
    return buildOutletEmbedUrl(activeOutlet);
  }, [customEmbed.embedSrc, isPrimaryOutletSelected, activeOutlet]);

  if (visibleOutlets.length === 0) return null;

  const fallbackView = (
    <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-3">
      <span
        className={`${iconCls} text-5xl`}
        style={{ color: primaryColor }}
        aria-hidden="true"
      >
        location_on
      </span>
      <p
        className="text-lg font-bold"
        style={{ fontFamily: `"${displayFont}", serif`, color: primaryColor }}
      >
        {activeOutlet?.name ?? 'One More Scoop'}
      </p>
      <p className="text-xs opacity-75 max-w-md">{activeOutlet?.address}</p>
      {activeOutlet && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <a
            href={buildPlaceUrl(activeOutlet)}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 text-xs font-semibold text-white"
            style={{ backgroundColor: primaryColor, borderRadius }}
          >
            Open Store in Google Maps →
          </a>
          <a
            href={buildDirectionsUrl(activeOutlet)}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 text-xs font-semibold border"
            style={{ borderColor: `${primaryColor}45`, color: primaryColor, borderRadius }}
          >
            Get Directions
          </a>
        </div>
      )}
    </div>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
      {/* Interactive Google Map Canvas + Attached Live Store Details Strip */}
      <div
        className="lg:col-span-7 border overflow-hidden shadow-sm flex flex-col"
        style={{
          borderColor: `${primaryColor}24`,
          borderRadius,
          backgroundColor: surfaceColor,
        }}
      >
        <div
          className={`relative w-full flex-1 ${
            compact ? 'min-h-[320px] h-[340px]' : 'min-h-[360px] h-[380px] sm:h-[420px]'
          }`}
          style={{ backgroundColor: '#F5EFE8' }}
        >
          {customEmbed.embedSrc && isPrimaryOutletSelected ? (
            <iframe
              key={customEmbed.embedSrc}
              src={customEmbed.embedSrc}
              title={activeOutlet?.name ? `${activeOutlet.name} Google Map` : 'One More Scoop Store Map'}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
              className="w-full h-full border-0"
            />
          ) : GOOGLE_MAPS_API_KEY ? (
            <APIProvider
              apiKey={GOOGLE_MAPS_API_KEY}
              libraries={['marker']}
              language="en"
              region="IN"
            >
              <MapLoadGuard
                fallback={
                  activeIframeEmbedSrc ? (
                    <iframe
                      key={activeIframeEmbedSrc}
                      src={activeIframeEmbedSrc}
                      title={
                        activeOutlet?.name
                          ? `${activeOutlet.name} Google Map`
                          : 'One More Scoop Store Map'
                      }
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                      allowFullScreen
                      className="w-full h-full border-0"
                    />
                  ) : (
                    fallbackView
                  )
                }
              >
                <GoogleMap
                  defaultCenter={center}
                  defaultZoom={17}
                  mapId="DEMO_MAP_ID"
                  gestureHandling="cooperative"
                  streetViewControl={false}
                  mapTypeControl={false}
                  fullscreenControl={true}
                  internalUsageAttributionIds={ATTRIBUTION_IDS}
                  style={{ width: '100%', height: '100%' }}
                >
                  <MapCameraController targetCenter={center} targetZoom={17} />
                  {mappedOutlets.map(({ outlet, coords }) => (
                    <OutletMarker
                      key={outlet.id}
                      outlet={outlet}
                      position={coords}
                      isSelected={activeOutlet?.id === outlet.id}
                      onSelect={() => setSelectedOutletId(outlet.id)}
                      primaryColor={primaryColor}
                      secondaryColor={secondaryColor}
                      pinLogoUrl={pinLogoUrl}
                      nowMs={nowMs}
                    />
                  ))}
                </GoogleMap>
              </MapLoadGuard>
            </APIProvider>
          ) : activeIframeEmbedSrc ? (
            <iframe
              key={activeIframeEmbedSrc}
              src={activeIframeEmbedSrc}
              title={activeOutlet?.name ? `${activeOutlet.name} Google Map` : 'One More Scoop Store Map'}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
              className="w-full h-full border-0"
            />
          ) : (
            fallbackView
          )}
        </div>

        {/* Attached Active Store Pin Details Strip (Always visible right beneath the live map) */}
        {activeOutlet && (() => {
          const activeStatus = getOutletOperatingStatus(activeOutlet, nowMs);
          return (
          <div
            className="px-4 py-3.5 border-t flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5 bg-[#FFFDF9]"
            style={{ borderColor: `${primaryColor}1A` }}
          >
            <div className="w-full sm:w-auto min-w-0 flex-1 flex items-start gap-3">
              <div
                className={`relative w-11 h-11 p-0.5 bg-white shrink-0 shadow-xs mt-0.5 ${
                  pinShape === 'circle'
                    ? 'rounded-full'
                    : pinShape === 'square'
                      ? 'rounded-md'
                      : 'rounded-xl'
                }`}
                style={{ border: `2px solid ${secondaryColor}` }}
              >
                <BrandLogoAvatar
                  src={pinLogoUrl}
                  alt={`One More Scoop — ${activeOutlet.name}`}
                  primaryColor={primaryColor}
                  shape={pinShape}
                />
                <span
                  aria-hidden="true"
                  className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#DC2626] border-2 border-white flex items-center justify-center shadow-xs"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-white" />
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] leading-snug">
                  <span
                    className="font-mono font-semibold uppercase tracking-wide whitespace-nowrap"
                    style={{ color: secondaryColor }}
                  >
                    {activeOutlet.code}
                  </span>
                  <span aria-hidden="true" className="opacity-35">
                    ·
                  </span>
                  <span
                    className={`font-semibold whitespace-nowrap ${
                      activeStatus.isOpen
                        ? 'text-[#1E6B43]'
                        : activeStatus.state === 'closed'
                          ? 'text-[#9F1239]'
                          : 'text-[#92400E]'
                    }`}
                  >
                    {activeStatus.statusText}
                  </span>
                  {activeStatus.nextChangeText && (
                    <>
                      <span aria-hidden="true" className="opacity-35 hidden sm:inline">
                        ·
                      </span>
                      <span className="text-[#6B5A52] break-words">
                        {activeStatus.nextChangeText}
                      </span>
                    </>
                  )}
                  {activeEntry?.coords && (
                    <>
                      <span aria-hidden="true" className="opacity-35 hidden sm:inline">
                        ·
                      </span>
                      <span className="font-mono text-[#7A6961] tabular-nums whitespace-nowrap">
                        {activeEntry.coords.lat.toFixed(5)}°N, {activeEntry.coords.lng.toFixed(5)}°E
                      </span>
                    </>
                  )}
                </div>
                <p
                  className="text-sm font-bold leading-snug mt-1 break-words sm:truncate"
                  style={{ fontFamily: `"${displayFont}", serif`, color: primaryColor }}
                >
                  One More Scoop — {activeOutlet.name}
                </p>
                <p className="text-xs text-[#52443D] leading-relaxed mt-0.5 break-words">
                  {activeOutlet.address}
                  {activeOutlet.landmark ? ` (Near ${activeOutlet.landmark})` : ''}
                </p>
                <p className="text-[11px] font-mono text-[#7A6961] mt-1 break-words">
                  {activeOutlet.hours} · {activeOutlet.phone}
                </p>
              </div>
            </div>

            <div className="w-full sm:w-auto flex flex-wrap items-center gap-2 sm:shrink-0">
              <a
                href={buildDirectionsUrl(activeOutlet)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap"
                style={{ backgroundColor: primaryColor, borderRadius }}
              >
                <span className={`${iconCls} text-sm`} aria-hidden="true">
                  directions
                </span>
                <span>Directions</span>
              </a>
              <a
                href={buildPlaceUrl(activeOutlet)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 text-xs font-semibold border hover:bg-black/[0.03] whitespace-nowrap"
                style={{ borderColor: `${primaryColor}35`, color: primaryColor, borderRadius }}
              >
                <span className={`${iconCls} text-sm`} aria-hidden="true">
                  open_in_new
                </span>
                <span>Google Maps</span>
              </a>
            </div>
          </div>
          );
        })()}
      </div>

      {/* Store Address Directory & Quick Actions */}
      <div className="lg:col-span-5 flex flex-col gap-3 justify-between">
        <div className="flex flex-col gap-2.5">
          {visibleOutlets.map((outlet) => {
            const coords = getValidCoords(outlet);
            const selected = activeOutlet?.id === outlet.id;
            return (
              <div
                key={outlet.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedOutletId(outlet.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedOutletId(outlet.id);
                  }
                }}
                className="p-gutter-md border transition-all cursor-pointer flex flex-col gap-2 text-left"
                style={{
                  backgroundColor: surfaceColor,
                  borderColor: selected ? primaryColor : `${primaryColor}22`,
                  borderRadius,
                  boxShadow: selected ? `0 6px 20px -10px ${primaryColor}55` : undefined,
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span
                      className="font-mono text-[11px] font-semibold uppercase tracking-wide block"
                      style={{ color: secondaryColor }}
                    >
                      {outlet.code} · {coords ? 'Pinned on Map' : 'Address Listed'}
                    </span>
                    <h4
                      className="text-base font-bold leading-snug"
                      style={{ fontFamily: `"${displayFont}", serif`, color: primaryColor }}
                    >
                      {outlet.name}
                    </h4>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 whitespace-nowrap ${
                      (() => {
                        const cardStatus = getOutletOperatingStatus(outlet, nowMs);
                        return cardStatus.isOpen
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : cardStatus.state === 'closed'
                            ? 'bg-rose-50 text-rose-800 border border-rose-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200';
                      })()
                    }`}
                  >
                    {getOutletOperatingStatus(outlet, nowMs).shortBadge}
                  </span>
                </div>

                <p className="text-xs opacity-85 leading-relaxed flex items-start gap-1.5">
                  <span
                    className={`${iconCls} text-base shrink-0 mt-0.5`}
                    style={{ color: primaryColor }}
                    aria-hidden="true"
                  >
                    location_on
                  </span>
                  <span>
                    {outlet.address}
                    {outlet.landmark ? ` (Near ${outlet.landmark})` : ''}
                  </span>
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] opacity-80 font-mono">
                  <span className="inline-flex items-center gap-1">
                    <span className={`${iconCls} text-sm`} aria-hidden="true">
                      schedule
                    </span>
                    {outlet.hours}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className={`${iconCls} text-sm`} aria-hidden="true">
                      call
                    </span>
                    {outlet.phone}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-black/10">
                  <a
                    href={buildDirectionsUrl(outlet)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95"
                    style={{ backgroundColor: primaryColor, borderRadius }}
                  >
                    <span className={`${iconCls} text-sm`} aria-hidden="true">
                      directions
                    </span>
                    <span>Get Directions</span>
                  </a>
                  {outlet.mapsUrl && (
                    <a
                      href={buildPlaceUrl(outlet)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border hover:bg-black/[0.03]"
                      style={{
                        borderColor: `${primaryColor}35`,
                        color: primaryColor,
                        borderRadius,
                      }}
                    >
                      <span className={`${iconCls} text-sm`} aria-hidden="true">
                        map
                      </span>
                      <span>View Listing</span>
                    </a>
                  )}
                  <a
                    href={`tel:${(outlet.phone || '').replace(/\s+/g, '')}`}
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border hover:bg-black/[0.03]"
                    style={{
                      borderColor: `${primaryColor}35`,
                      color: primaryColor,
                      borderRadius,
                    }}
                  >
                    <span className={`${iconCls} text-sm`} aria-hidden="true">
                      call
                    </span>
                    <span>Call Store</span>
                  </a>
                  {onEditOutlet && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditOutlet(outlet);
                      }}
                      className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold underline cursor-pointer"
                      style={{ color: secondaryColor }}
                    >
                      Edit Pin
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface AdminCoordinatePickerMapProps {
  lat: number | null;
  lng: number | null;
  pinLogoUrl?: string;
  onPick: (coords: { lat: number; lng: number }) => void;
}

export function AdminCoordinatePickerMap({
  lat,
  lng,
  pinLogoUrl = DEFAULT_STORE_PIN_LOGO_URL,
  onPick,
}: AdminCoordinatePickerMapProps) {
  const hasCoords =
    typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng);
  const center = hasCoords ? { lat, lng } : DEFAULT_CENTER;

  const handleMapClick = useCallback(
    (ev: MapMouseEvent) => {
      const clicked = ev.detail?.latLng;
      if (!clicked) return;
      onPick({
        lat: Number(clicked.lat.toFixed(7)),
        lng: Number(clicked.lng.toFixed(7)),
      });
    },
    [onPick]
  );

  const pickerFallback = (
    <div className="rounded-md border border-dashed border-light-outline-variant p-3 text-xs text-light-on-surface-variant bg-light-surface-container-low">
      Enter Latitude &amp; Longitude or paste a Google Maps link below to pin this store on the Landing Page map.
    </div>
  );

  if (!GOOGLE_MAPS_API_KEY) {
    return pickerFallback;
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-[11px] text-light-on-surface-variant">
        <span className="font-label">Click anywhere on the map to place the exact store pin</span>
        {hasCoords && (
          <span className="font-mono text-light-primary">
            {lat.toFixed(5)}, {lng.toFixed(5)}
          </span>
        )}
      </div>
      <div className="w-full h-[210px] rounded-md overflow-hidden border border-light-outline-variant">
        <APIProvider
          apiKey={GOOGLE_MAPS_API_KEY}
          libraries={['marker']}
          language="en"
          region="IN"
        >
          <MapLoadGuard fallback={pickerFallback}>
            <GoogleMap
              defaultCenter={center}
              defaultZoom={17}
              mapId="DEMO_MAP_ID"
              gestureHandling="greedy"
              streetViewControl={false}
              mapTypeControl={false}
              onClick={handleMapClick}
              internalUsageAttributionIds={ATTRIBUTION_IDS}
              style={{ width: '100%', height: '100%' }}
            >
              <MapCameraController targetCenter={center} targetZoom={17} />
              {hasCoords && (
                <AdvancedMarker position={center} title="Selected Store Pin">
                  <BrandedMapPinMarker
                    logoUrl={pinLogoUrl}
                    label="One More Scoop Store Pin"
                    ringColor="#A5374F"
                    primaryColor="#411902"
                    isSelected
                  />
                </AdvancedMarker>
              )}
            </GoogleMap>
          </MapLoadGuard>
        </APIProvider>
      </div>
    </div>
  );
}
