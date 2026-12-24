import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calendar,
  CalendarCheck,
  CalendarX2,
  Car,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  Home,
  Info,
  Layers,
  LayoutGrid,
  List,
  MapPin,
  Maximize2,
  Phone,
  Search,
  Sparkles,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { subscribePublicVenues } from '../../services/vendorVenueService';
import { VenueProfileDoc } from '../../types/oms';
import {
  checkSpaceAvailabilityOnDate,
  formatDateRangeLabel,
  formatShortDateLabel,
  getActiveBookedRangesForSpace,
  getVenuePrimaryAreaLabel,
  matchVenueArea,
  SONBHADRA_AREAS,
} from '../../utils/venueAvailability';

export type VenueSpaceItem = VenueProfileDoc['spaces'][number];

interface PartnerVenuesShowcaseProps {
  variant?: 'section' | 'embedded';
  sectionId?: string;
  headingFont?: string;
  secondaryColor?: string;
  selectedVenueId?: string;
  selectedHallId?: string;
  preferredEventDate?: string;
  onSelectVenue?: (venue: VenueProfileDoc, space?: VenueSpaceItem) => void;
  actionLabel?: string;
}

const CATERING_POLICY_LABEL: Record<VenueProfileDoc['cateringPolicy'], string> = {
  outside_allowed: 'Outside Catering Allowed',
  in_house_only: 'In-House Catering Only',
  panel_royalty: 'Panel Catering (Royalty Applies)',
};

export const PartnerVenuesShowcase: React.FC<PartnerVenuesShowcaseProps> = ({
  variant = 'section',
  sectionId,
  headingFont,
  secondaryColor = '#A5374F',
  selectedVenueId,
  selectedHallId,
  preferredEventDate,
  onSelectVenue,
  actionLabel = 'Use This Hall',
}) => {
  const [venues, setVenues] = useState<VenueProfileDoc[]>([]);
  const [selectedArea, setSelectedArea] = useState<string>('All Areas');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('All Types');
  const [checkDate, setCheckDate] = useState<string>(preferredEventDate || '');

  // Local highlight map so users can see their chosen hall on the card
  const [localHallByVenue, setLocalHallByVenue] = useState<Record<string, string>>({});
  // Per-venue UI controls so venues with 8-10+ halls stay compact & easy to scan
  const [expandedVenues, setExpandedVenues] = useState<Record<string, boolean>>({});
  const [hallTypeFilterByVenue, setHallTypeFilterByVenue] = useState<Record<string, string>>({});
  const [hallViewModeByVenue, setHallViewModeByVenue] = useState<
    Record<string, 'grid' | 'list'>
  >({});
  const [galleryTarget, setGalleryTarget] = useState<{
    sourceLabel: string;
    title: string;
    subtitle: string;
    photos: string[];
  } | null>(null);
  const [galleryIdx, setGalleryIdx] = useState(0);
  const [detailTarget, setDetailTarget] = useState<{
    venue: VenueProfileDoc;
    space?: VenueSpaceItem;
  } | null>(null);

  useEffect(() => {
    if (preferredEventDate) {
      setCheckDate(preferredEventDate);
    }
  }, [preferredEventDate]);

  useEffect(() => {
    const unsub = subscribePublicVenues((rows) => {
      setVenues(rows.filter((v) => v.published && v.active));
    });
    return unsub;
  }, []);

  const areaCounts = useMemo(() => {
    const map: Record<string, number> = {};
    SONBHADRA_AREAS.forEach((area) => {
      map[area] = venues.filter((v) => matchVenueArea(v, area)).length;
    });
    return map;
  }, [venues]);

  const availableVenueTypes = useMemo(() => {
    const set = new Set<string>();
    venues.forEach((v) => {
      if (v.venueType) set.add(v.venueType);
    });
    return Array.from(set);
  }, [venues]);

  const filteredVenues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return venues.filter((v) => {
      if (!matchVenueArea(v, selectedArea)) return false;
      if (selectedType !== 'All Types' && v.venueType !== selectedType) return false;
      if (!q) return true;
      const spaceNames = (v.spaces || []).map((s) => `${s.name} ${s.indoorOutdoor}`).join(' ');
      return `${v.name} ${v.venueType} ${v.city} ${v.address} ${spaceNames}`
        .toLowerCase()
        .includes(q);
    });
  }, [venues, selectedArea, selectedType, searchQuery]);

  if (venues.length === 0) return null;

  const headingStyle = headingFont
    ? { fontFamily: `"${headingFont}", Georgia, serif` }
    : undefined;

  const openMainGallery = (venue: VenueProfileDoc, startIdx = 0) => {
    const photos = Array.isArray(venue.photos) ? venue.photos.filter(Boolean) : [];
    if (photos.length === 0) return;
    setGalleryTarget({
      sourceLabel: 'Main Venue / Property Photos',
      title: venue.name,
      subtitle: `${venue.venueType} · ${getVenuePrimaryAreaLabel(venue)}`,
      photos,
    });
    setGalleryIdx(startIdx);
  };

  const openHallGallery = (venue: VenueProfileDoc, space: VenueSpaceItem, startIdx = 0) => {
    const photos = Array.isArray(space.photos) ? space.photos.filter(Boolean) : [];
    if (photos.length === 0) return;
    setGalleryTarget({
      sourceLabel: 'Specific Hall / Lawn Photos',
      title: space.name,
      subtitle: `Inside ${venue.name} · ${space.indoorOutdoor}`,
      photos,
    });
    setGalleryIdx(startIdx);
  };

  const getActiveHallId = (venue: VenueProfileDoc): string | undefined => {
    if (localHallByVenue[venue.id]) return localHallByVenue[venue.id];
    if (selectedVenueId === venue.id && selectedHallId) return selectedHallId;
    return undefined;
  };

  const handleConfirmSelection = (venue: VenueProfileDoc, space?: VenueSpaceItem) => {
    if (space) {
      setLocalHallByVenue((prev) => ({ ...prev, [venue.id]: space.id }));
    }
    setDetailTarget(null);
    onSelectVenue?.(venue, space);
  };

  const hasActiveFilter =
    selectedArea !== 'All Areas' || selectedType !== 'All Types' || searchQuery.trim().length > 0;

  const resetFilters = () => {
    setSelectedArea('All Areas');
    setSelectedType('All Types');
    setSearchQuery('');
  };

  // Area & Search Controls Bar
  const filterControls = (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end bg-[#FAF6F0] border border-[#E5D6C5] rounded-2xl p-4">
        <div className="lg:col-span-4 min-w-0 relative">
          <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7D6658] mb-1.5 whitespace-nowrap truncate">
            Search Venue or Hall
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-[#9A6B2F] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search hall name, lawn, landmark..."
              className="w-full min-w-0 h-10 pl-9 pr-3 rounded-xl border border-[#D7C2B9] bg-white text-xs sm:text-[13px] text-[#1D1B17] focus:outline-none focus:border-[#411902]"
            />
          </div>
        </div>

        <div className="lg:col-span-3 min-w-0">
          <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7D6658] mb-1.5 whitespace-nowrap truncate">
            Sonbhadra Area / Town
          </label>
          <select
            value={selectedArea}
            onChange={(e) => setSelectedArea(e.target.value)}
            className="w-full min-w-0 h-10 px-3 rounded-xl border border-[#D7C2B9] bg-white text-xs sm:text-[13px] font-semibold text-[#411902] focus:outline-none focus:border-[#411902]"
          >
            <option value="All Areas">All Sonbhadra Areas ({venues.length})</option>
            {SONBHADRA_AREAS.map((area) => (
              <option key={area} value={area}>
                {area} {areaCounts[area] > 0 ? `(${areaCounts[area]})` : '(0)'}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2 min-w-0">
          <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7D6658] mb-1.5 whitespace-nowrap truncate">
            Venue Type
          </label>
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="w-full min-w-0 h-10 px-3 rounded-xl border border-[#D7C2B9] bg-white text-xs sm:text-[13px] font-semibold text-[#411902] focus:outline-none focus:border-[#411902]"
          >
            <option value="All Types">All Types</option>
            {availableVenueTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-3 min-w-0">
          <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7D6658] mb-1.5 whitespace-nowrap truncate">
            Check Event Date
          </label>
          <div className="relative">
            <input
              type="date"
              value={checkDate}
              onChange={(e) => setCheckDate(e.target.value)}
              className="w-full min-w-0 h-10 px-3 rounded-xl border border-[#D7C2B9] bg-white text-xs font-mono text-[#411902] focus:outline-none focus:border-[#411902]"
            />
          </div>
        </div>
      </div>

      {/* Clean count + Reset summary (Area list lives strictly in Dropdown above) */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] px-1">
        <span className="font-mono font-semibold text-[#6B574C] tabular-nums">
          Showing {filteredVenues.length}{' '}
          {filteredVenues.length === 1 ? 'partner venue' : 'partner venues'}
          {selectedArea !== 'All Areas' ? ` in ${selectedArea}` : ' across Sonbhadra'}
        </span>
        {hasActiveFilter && (
          <button
            type="button"
            onClick={resetFilters}
            className="font-bold text-[#A5374F] hover:underline cursor-pointer"
          >
            Reset Filters
          </button>
        )}
      </div>
    </div>
  );

  // Full-Width Editorial Cards (zero awkward empty side whitespace)
  const listContent =
    filteredVenues.length === 0 ? (
      <div className="rounded-2xl border border-dashed border-[#D7C2B9] bg-[#FAF6F0] px-6 py-10 text-center flex flex-col items-center gap-3">
        <MapPin className="w-8 h-8 text-[#9A6B2F]" />
        <div>
          <h4 className="font-display text-lg font-bold text-[#411902]" style={headingStyle}>
            No Partner Venues Listed in {selectedArea !== 'All Areas' ? selectedArea : 'This Filter'} Yet
          </h4>
          <p className="text-xs sm:text-sm text-[#6B574C] mt-1 max-w-lg mx-auto leading-relaxed">
            Our catering teams still serve {selectedArea !== 'All Areas' ? selectedArea : 'all areas of Sonbhadra'}. You can type your own venue directly in Catering Step 01, or view all verified partner halls across Sonbhadra.
          </p>
        </div>
        <button
          type="button"
          onClick={resetFilters}
          className="px-4 py-2 rounded-xl bg-[#411902] hover:bg-[#5B270A] text-[#FCE6B8] text-xs font-bold cursor-pointer"
        >
          Show All Sonbhadra Areas ({venues.length})
        </button>
      </div>
    ) : (
      <div className="flex flex-col gap-6">
        {filteredVenues.map((venue) => {
          const photos = Array.isArray(venue.photos) ? venue.photos.filter(Boolean) : [];
          const cover = photos[0] || '';
          const spaces = Array.isArray(venue.spaces) ? venue.spaces : [];
          const areaLabel = getVenuePrimaryAreaLabel(venue);
          const minRental = spaces.reduce<number | null>(
            (min, sp) =>
              typeof sp.baseRentalInr === 'number' && (min === null || sp.baseRentalInr < min)
                ? sp.baseRentalInr
                : min,
            null
          );
          const activeHallId = getActiveHallId(venue);
          const activeHall = spaces.find((s) => s.id === activeHallId);
          const isVenueSelected = selectedVenueId === venue.id;
          const upcomingRanges = getActiveBookedRangesForSpace(venue);
          const hallTypes = Array.from(
            new Set(spaces.map((s) => s.indoorOutdoor).filter(Boolean))
          );
          const hallTypeFilter = hallTypeFilterByVenue[venue.id] || 'All';
          const filteredSpaces =
            hallTypeFilter === 'All'
              ? spaces
              : spaces.filter((s) => s.indoorOutdoor === hallTypeFilter);
          const defaultViewMode: 'grid' | 'list' = spaces.length > 6 ? 'list' : 'grid';
          const viewMode = hallViewModeByVenue[venue.id] || defaultViewMode;
          const isExpanded = Boolean(expandedVenues[venue.id]);
          const collapseLimit = 6;
          const hasOverflow = filteredSpaces.length > collapseLimit;
          const visibleSpaces =
            hasOverflow && !isExpanded ? filteredSpaces.slice(0, collapseLimit) : filteredSpaces;

          return (
            <article
              key={venue.id}
              className={`rounded-2xl border bg-white overflow-hidden shadow-xs hover:shadow-md transition-shadow ${
                isVenueSelected
                  ? 'border-[#C99B63] ring-2 ring-[#C99B63]/25'
                  : 'border-[#D7C2B9]/85'
              }`}
            >
              {/* TOP ZONE: Fixed-proportion Banner + Property Summary (NEVER stretches with hall count) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                {/* Left 5 Cols: Fixed-aspect Cover Photo */}
                <div className="lg:col-span-5 relative aspect-[16/10] lg:aspect-auto lg:h-[268px] xl:h-[280px] bg-[#241309] overflow-hidden shrink-0">
                  {cover ? (
                    <button
                      type="button"
                      onClick={() => openMainGallery(venue, 0)}
                      aria-label={`View Main Venue photos of ${venue.name}`}
                      className="w-full h-full block group cursor-pointer"
                    >
                      <img
                        src={cover}
                        alt={`${venue.name} main venue photo`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/30" />
                    </button>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[#D7C2B9]">
                      <Building2 className="w-10 h-10 opacity-70" />
                      <span className="text-xs font-semibold tracking-wide">
                        {venue.venueType}
                      </span>
                    </div>
                  )}

                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                    <span className="px-2.5 py-1 rounded-md bg-black/70 backdrop-blur-xs text-[#F5D8A8] text-[10.5px] font-semibold tracking-wide whitespace-nowrap truncate max-w-[65%]">
                      {venue.venueType} · {areaLabel}
                    </span>
                    <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
                      {isVenueSelected && (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#1E6B43] text-white text-[10.5px] font-semibold whitespace-nowrap">
                          <Check className="w-3 h-3" />
                          Selected
                        </span>
                      )}
                      {photos.length > 0 && (
                        <button
                          type="button"
                          onClick={() => openMainGallery(venue, 0)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-black/75 hover:bg-black/90 text-white text-[10.5px] font-mono font-semibold tabular-nums whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                        >
                          <Layers className="w-3 h-3 shrink-0" />
                          <span>{photos.length} Photos</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Bottom concise property availability overlay */}
                  <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 text-white text-[11px] pointer-events-none">
                    <span className="inline-flex items-center gap-1.5 font-medium whitespace-nowrap drop-shadow-xs">
                      <Building2 className="w-3.5 h-3.5 text-[#F5D8A8] shrink-0" />
                      <span className="tabular-nums">
                        {spaces.length > 0
                          ? `${spaces.length} ${spaces.length === 1 ? 'Hall / Lawn' : 'Halls & Lawns'}`
                          : 'Hall Details Updating'}
                      </span>
                    </span>
                    {upcomingRanges.length > 0 ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-900/90 text-rose-100 font-semibold tabular-nums whitespace-nowrap text-[10.5px]">
                        <Calendar className="w-3 h-3 shrink-0" />
                        {upcomingRanges.length} Booked {upcomingRanges.length === 1 ? 'Slot' : 'Slots'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1E6B43]/90 text-white font-semibold whitespace-nowrap text-[10.5px]">
                        <CalendarCheck className="w-3 h-3 shrink-0" />
                        Open for Booking
                      </span>
                    )}
                  </div>
                </div>

                {/* Right 7 Cols: Clean Property Overview & Primary Actions */}
                <div className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4">
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <h3
                          className="font-display text-xl sm:text-2xl font-bold text-[#411902] leading-snug"
                          style={headingStyle}
                        >
                          {venue.name}
                        </h3>
                        <p className="text-xs sm:text-[13px] text-[#6B574C] flex items-start gap-1.5 mt-1 leading-relaxed">
                          <MapPin className="w-3.5 h-3.5 shrink-0 text-[#9A6B2F] mt-0.5" />
                          <span className="line-clamp-2">{venue.address}</span>
                        </p>
                      </div>
                      {minRental !== null && (
                        <div className="shrink-0 text-right pl-4 border-l border-[#E5D6C5]">
                          <span className="block text-[10.5px] font-semibold text-[#85746C]">
                            Starting From
                          </span>
                          <span className="font-mono text-xl font-bold text-[#A5374F] tabular-nums">
                            ₹{minRental.toLocaleString('en-IN')}
                          </span>
                          <span className="block text-[10.5px] text-[#85746C]">per slot</span>
                        </div>
                      )}
                    </div>

                    {/* Clean unboxed inline venue specs */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#52443D] pb-3 border-b border-[#E5D6C5]/75">
                      <span className="inline-flex items-center gap-1.5 font-medium tabular-nums">
                        <Home className="w-3.5 h-3.5 text-[#9A6B2F]" />
                        {venue.roomsAvailableCount} Guest Rooms
                      </span>
                      <span aria-hidden="true" className="text-[#D7C2B9]">·</span>
                      <span className="inline-flex items-center gap-1.5 font-medium tabular-nums">
                        <Car className="w-3.5 h-3.5 text-[#9A6B2F]" />
                        {venue.parkingCapacityCars} Car Parking
                      </span>
                      <span aria-hidden="true" className="text-[#D7C2B9]">·</span>
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#1E6B43]">
                        <UtensilsCrossed className="w-3.5 h-3.5" />
                        {CATERING_POLICY_LABEL[venue.cateringPolicy] || 'Flexible Catering'}
                      </span>
                    </div>

                    {venue.decorPolicy && (
                      <p className="text-xs text-[#6B574C] leading-relaxed line-clamp-2">
                        <strong className="text-[#411902]">Decor &amp; Setup:</strong> {venue.decorPolicy}
                      </p>
                    )}
                  </div>

                  {/* Property Actions Row */}
                  <div className="pt-3 border-t border-[#E5D6C5]/75 flex flex-wrap items-center justify-between gap-3">
                    {venue.contactPhone ? (
                      <a
                        href={`tel:${venue.contactPhone.replace(/[^\d+]/g, '')}`}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#411902] hover:underline tabular-nums whitespace-nowrap"
                      >
                        <Phone className="w-3.5 h-3.5 text-[#9A6B2F] shrink-0" />
                        <span className="truncate max-w-[220px]">
                          {venue.contactManagerName ? `${venue.contactManagerName} · ` : ''}
                          {venue.contactPhone}
                        </span>
                      </a>
                    ) : (
                      <span />
                    )}

                    <div className="flex items-center gap-2 shrink-0">
                      {photos.length > 0 && (
                        <button
                          type="button"
                          onClick={() => openMainGallery(venue, 0)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D7C2B9] bg-white hover:border-[#411902] text-xs font-semibold text-[#411902] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Main Photos</span>
                        </button>
                      )}

                      {onSelectVenue && (
                        <button
                          type="button"
                          onClick={() => {
                            if (activeHall) {
                              handleConfirmSelection(venue, activeHall);
                            } else if (spaces.length > 0) {
                              setDetailTarget({ venue, space: spaces[0] });
                            } else {
                              handleConfirmSelection(venue);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#411902] hover:bg-[#5B270A] text-[#FCE6B8] text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                        >
                          <span>
                            {activeHall
                              ? `Use "${activeHall.name.length > 18 ? 'Selected Hall' : activeHall.name}"`
                              : spaces.length > 0
                                ? 'Choose Hall & Book'
                                : actionLabel}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* BOTTOM ZONE: Full-Width Halls & Lawns Showcase (independent of banner height) */}
              {spaces.length > 0 && (
                <div className="border-t border-[#E5D6C5] bg-[#FAF6F0]/65 p-4 sm:p-5 space-y-4">
                  {/* Toolbar: Heading + Interactive Type Filter + Grid/List View Toggle */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-[#411902] tabular-nums">
                        Individual Halls &amp; Lawns ({filteredSpaces.length}
                        {hallTypeFilter !== 'All' ? ` of ${spaces.length}` : ''})
                      </p>
                      <p className="text-[11px] text-[#6B574C] mt-0.5">
                        Tap any hall to inspect photos, guest capacity &amp; partner-reported booked dates.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {/* Filter tabs shown when venue has multiple space types */}
                      {hallTypes.length > 1 && (
                        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#EFE6DA] border border-[#E2D4C3]">
                          {['All', ...hallTypes].map((typeLabel) => {
                            const isActive = hallTypeFilter === typeLabel;
                            return (
                              <button
                                key={typeLabel}
                                type="button"
                                onClick={() => {
                                  setHallTypeFilterByVenue((prev) => ({
                                    ...prev,
                                    [venue.id]: typeLabel,
                                  }));
                                  setExpandedVenues((prev) => ({ ...prev, [venue.id]: false }));
                                }}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                                  isActive
                                    ? 'bg-white text-[#411902] shadow-2xs'
                                    : 'text-[#6B574C] hover:text-[#411902]'
                                }`}
                              >
                                {typeLabel}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Grid vs Compact List switcher when 4+ halls exist */}
                      {spaces.length >= 4 && (
                        <div
                          className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#EFE6DA] border border-[#E2D4C3]"
                          role="group"
                          aria-label="Hall layout view"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setHallViewModeByVenue((prev) => ({ ...prev, [venue.id]: 'grid' }))
                            }
                            aria-label="Grid view"
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                              viewMode === 'grid'
                                ? 'bg-white text-[#411902] shadow-2xs'
                                : 'text-[#6B574C] hover:text-[#411902]'
                            }`}
                          >
                            <LayoutGrid className="w-3.5 h-3.5" />
                            <span>Grid</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setHallViewModeByVenue((prev) => ({ ...prev, [venue.id]: 'list' }))
                            }
                            aria-label="Compact list view"
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                              viewMode === 'list'
                                ? 'bg-white text-[#411902] shadow-2xs'
                                : 'text-[#6B574C] hover:text-[#411902]'
                            }`}
                          >
                            <List className="w-3.5 h-3.5" />
                            <span>List</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Halls Content: Compact List Mode (best for 8-10+ halls) */}
                  {viewMode === 'list' ? (
                    <div className="rounded-xl border border-[#E5D6C5] bg-white overflow-hidden divide-y divide-[#EFE6DA]">
                      {visibleSpaces.map((sp) => {
                        const isHallActive = activeHallId === sp.id;
                        const dateCheck = checkDate
                          ? checkSpaceAvailabilityOnDate(venue, sp.id, checkDate)
                          : null;
                        const hallBookedRanges = getActiveBookedRangesForSpace(venue, sp.id);
                        const hallPhotos = Array.isArray(sp.photos) ? sp.photos.filter(Boolean) : [];
                        const spRooms = sp.roomsAvailableCount ?? venue.roomsAvailableCount;
                        const spCars = sp.parkingCapacityCars ?? venue.parkingCapacityCars;
                        const spPolicy = sp.cateringPolicy ?? venue.cateringPolicy;

                        return (
                          <div
                            key={sp.id}
                            onClick={() => setDetailTarget({ venue, space: sp })}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setDetailTarget({ venue, space: sp });
                              }
                            }}
                            className={`px-3.5 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 cursor-pointer transition-colors group ${
                              isHallActive
                                ? 'bg-[#FFF8EE]'
                                : dateCheck && !dateCheck.available
                                  ? 'bg-rose-50/35 hover:bg-rose-50/60'
                                  : 'hover:bg-[#FFFBF4]'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              {/* Fixed thumbnail */}
                              {hallPhotos.length > 0 ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openHallGallery(venue, sp, 0);
                                  }}
                                  aria-label={`View photos of ${sp.name}`}
                                  className="w-16 h-12 rounded-lg overflow-hidden shrink-0 bg-stone-200 border border-[#E5D6C5] relative cursor-pointer"
                                >
                                  <img
                                    src={hallPhotos[0]}
                                    alt={`${sp.name} thumbnail`}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                  {hallPhotos.length > 1 && (
                                    <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/75 text-white text-[9px] font-mono">
                                      +{hallPhotos.length}
                                    </span>
                                  )}
                                </button>
                              ) : (
                                <div className="w-16 h-12 rounded-lg shrink-0 bg-[#F3EAE0] border border-[#E5D6C5] flex items-center justify-center text-[#9A6B2F]">
                                  <Building2 className="w-4 h-4 opacity-75" />
                                </div>
                              )}

                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                                      isHallActive
                                        ? 'bg-[#411902] text-[#FCE6B8]'
                                        : 'border border-[#BFA898] bg-white group-hover:border-[#411902]'
                                    }`}
                                  >
                                    {isHallActive && <Check className="w-2.5 h-2.5" />}
                                  </span>
                                  <p className="text-[13px] font-bold text-[#411902] truncate">
                                    {sp.name}
                                  </p>
                                  <span className="text-[11px] text-[#7D6658] whitespace-nowrap hidden sm:inline">
                                    · {sp.indoorOutdoor}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#52443D] tabular-nums mt-0.5 pl-6">
                                  <span>Seat {sp.capacitySeating} / Float {sp.capacityFloating}</span>
                                  <span className="text-[#D7C2B9]">·</span>
                                  <span>{sp.areaSqFt.toLocaleString('en-IN')} sq.ft</span>
                                  <span className="text-[#D7C2B9]">·</span>
                                  <span>{spRooms} Rooms</span>
                                  <span className="text-[#D7C2B9]">·</span>
                                  <span>{spCars} Cars</span>
                                  <span className="text-[#D7C2B9]">·</span>
                                  <span className="text-[#1E6B43] font-medium">
                                    {CATERING_POLICY_LABEL[spPolicy] || 'Flexible Catering'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Right side: Availability + Rate + Details */}
                            <div className="flex flex-wrap items-center justify-between md:justify-end gap-3 sm:gap-5 pl-6 md:pl-0 shrink-0">
                              <div className="text-[11px]">
                                {dateCheck ? (
                                  dateCheck.available ? (
                                    <span className="inline-flex items-center gap-1 font-semibold text-[#1E6B43] whitespace-nowrap">
                                      <CalendarCheck className="w-3.5 h-3.5" />
                                      Open {formatShortDateLabel(checkDate)}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 font-semibold text-rose-700 whitespace-nowrap">
                                      <CalendarX2 className="w-3.5 h-3.5 shrink-0" />
                                      {dateCheck.conflict?.status === 'hold' ? 'On Hold' : 'Booked'}
                                    </span>
                                  )
                                ) : hallBookedRanges.length > 0 ? (
                                  <span className="inline-flex items-center gap-1 font-semibold text-rose-700 whitespace-nowrap">
                                    <Calendar className="w-3 h-3 shrink-0" />
                                    {hallBookedRanges.length} booked {hallBookedRanges.length === 1 ? 'date' : 'dates'}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 font-semibold text-[#1E6B43] whitespace-nowrap">
                                    <CalendarCheck className="w-3 h-3" />
                                    Available
                                  </span>
                                )}
                              </div>

                              <div className="text-right min-w-[82px]">
                                <span className="font-mono text-sm font-bold text-[#A5374F] tabular-nums block leading-tight">
                                  ₹{sp.baseRentalInr.toLocaleString('en-IN')}
                                </span>
                                <span className="text-[10px] text-[#85746C]">per slot</span>
                              </div>

                              <span className="text-[11.5px] font-bold text-[#411902] group-hover:underline whitespace-nowrap inline-flex items-center gap-1">
                                Details
                                <ArrowRight className="w-3 h-3" />
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    /* Spacious 3-column balanced Hall Grid Mode */
                    <div
                      className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${
                        spaces.length === 1
                          ? 'lg:grid-cols-2'
                          : spaces.length === 2
                            ? 'lg:grid-cols-2'
                            : 'lg:grid-cols-3'
                      }`}
                    >
                      {visibleSpaces.map((sp) => {
                        const isHallActive = activeHallId === sp.id;
                        const dateCheck = checkDate
                          ? checkSpaceAvailabilityOnDate(venue, sp.id, checkDate)
                          : null;
                        const hallBookedRanges = getActiveBookedRangesForSpace(venue, sp.id);
                        const hallPhotos = Array.isArray(sp.photos) ? sp.photos.filter(Boolean) : [];
                        const spRooms = sp.roomsAvailableCount ?? venue.roomsAvailableCount;
                        const spCars = sp.parkingCapacityCars ?? venue.parkingCapacityCars;
                        const spPolicy = sp.cateringPolicy ?? venue.cateringPolicy;

                        return (
                          <div
                            key={sp.id}
                            onClick={() => setDetailTarget({ venue, space: sp })}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setDetailTarget({ venue, space: sp });
                              }
                            }}
                            className={`text-left rounded-xl border overflow-hidden flex flex-col justify-between transition-all cursor-pointer group bg-white ${
                              isHallActive
                                ? 'border-[#411902] ring-1 ring-[#411902]/25 shadow-xs'
                                : dateCheck && !dateCheck.available
                                  ? 'border-rose-200 hover:border-rose-400'
                                  : 'border-[#E5D6C5] hover:border-[#9A6B2F]'
                            }`}
                          >
                            {hallPhotos.length > 0 ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openHallGallery(venue, sp, 0);
                                }}
                                aria-label={`View photos of ${sp.name}`}
                                className="h-32 w-full relative overflow-hidden bg-stone-200 block cursor-pointer shrink-0"
                              >
                                <img
                                  src={hallPhotos[0]}
                                  alt={`${sp.name} hall photo`}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                                <span className="absolute bottom-2 left-2.5 text-white text-[10.5px] font-semibold tabular-nums drop-shadow-xs">
                                  {hallPhotos.length} Hall {hallPhotos.length === 1 ? 'Photo' : 'Photos'}
                                </span>
                              </button>
                            ) : (
                              <div className="h-20 w-full bg-[#F5EDE3] border-b border-[#E5D6C5]/70 flex items-center justify-center gap-2 text-[#9A6B2F] shrink-0">
                                <Building2 className="w-4 h-4 opacity-70" />
                                <span className="text-[11px] font-medium">{sp.indoorOutdoor}</span>
                              </div>
                            )}

                            <div className="p-3.5 flex flex-col justify-between gap-2.5 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-start gap-2 min-w-0">
                                  <span
                                    className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                                      isHallActive
                                        ? 'bg-[#411902] text-[#FCE6B8]'
                                        : 'border border-[#BFA898] bg-white group-hover:border-[#411902]'
                                    }`}
                                  >
                                    {isHallActive && <Check className="w-2.5 h-2.5" />}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="text-[13px] font-bold text-[#411902] leading-snug line-clamp-1">
                                      {sp.name}
                                    </p>
                                    <p className="text-[11px] text-[#6B574C] mt-0.5">
                                      {sp.indoorOutdoor}
                                    </p>
                                  </div>
                                </div>
                                <div className="text-right shrink-0">
                                  <span className="font-mono text-sm font-bold text-[#A5374F] tabular-nums block leading-tight">
                                    ₹{sp.baseRentalInr.toLocaleString('en-IN')}
                                  </span>
                                  <span className="text-[10px] text-[#85746C]">per slot</span>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#52443D] tabular-nums">
                                <span className="inline-flex items-center gap-1">
                                  <Users className="w-3 h-3 text-[#9A6B2F]" />
                                  Seat {sp.capacitySeating} / Float {sp.capacityFloating}
                                </span>
                                <span className="text-[#D7C2B9]">·</span>
                                <span>{sp.areaSqFt.toLocaleString('en-IN')} sq.ft</span>
                                <span className="text-[#D7C2B9]">·</span>
                                <span>{spRooms} Rooms · {spCars} Cars</span>
                              </div>
                              <p className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#1E6B43]">
                                <UtensilsCrossed className="w-3 h-3 shrink-0" />
                                <span className="truncate">
                                  {CATERING_POLICY_LABEL[spPolicy] || 'Flexible Catering'}
                                </span>
                              </p>

                              <div className="pt-2 border-t border-[#EFE6DA] flex items-center justify-between gap-2 text-[10.5px]">
                                {dateCheck ? (
                                  dateCheck.available ? (
                                    <span className="inline-flex items-center gap-1 font-semibold text-[#1E6B43] truncate">
                                      <CalendarCheck className="w-3.5 h-3.5 shrink-0" />
                                      Open on {formatShortDateLabel(checkDate)}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 font-semibold text-rose-700 truncate">
                                      <CalendarX2 className="w-3.5 h-3.5 shrink-0" />
                                      {dateCheck.conflict?.status === 'hold' ? 'On Hold' : 'Booked'} (
                                      {formatDateRangeLabel(
                                        dateCheck.conflict!.fromDate,
                                        dateCheck.conflict!.toDate
                                      )}
                                      )
                                    </span>
                                  )
                                ) : hallBookedRanges.length > 0 ? (
                                  <span className="inline-flex items-center gap-1 font-semibold text-rose-700 truncate">
                                    <Calendar className="w-3 h-3 shrink-0" />
                                    {hallBookedRanges.length} booked{' '}
                                    {hallBookedRanges.length === 1 ? 'date' : 'dates'}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 font-semibold text-[#1E6B43]">
                                    <CalendarCheck className="w-3 h-3 shrink-0" />
                                    Available for Enquiry
                                  </span>
                                )}
                                <span className="font-bold text-[#411902] group-hover:underline shrink-0 inline-flex items-center gap-0.5">
                                  <Info className="w-3 h-3" />
                                  Details
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Clean Expand / Collapse Footer when venue has 7+ halls */}
                  {hasOverflow && (
                    <div className="pt-1 flex justify-center">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedVenues((prev) => ({
                            ...prev,
                            [venue.id]: !isExpanded,
                          }))
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#D7C2B9] bg-white hover:border-[#411902] text-xs font-bold text-[#411902] cursor-pointer whitespace-nowrap transition-colors"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" />
                            <span>Show Fewer Halls</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" />
                            <span className="tabular-nums">
                              View All {filteredSpaces.length} Halls &amp; Lawns (+
                              {filteredSpaces.length - visibleSpaces.length} more)
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    );

  // Hall & Lawn Detail + Booked Dates Schedule Modal
  const hallDetailModal = detailTarget && (() => {
    const { venue } = detailTarget;
    const spaces = Array.isArray(venue.spaces) ? venue.spaces : [];
    const currentSpace = detailTarget.space || spaces[0];
    const photos = Array.isArray(venue.photos) ? venue.photos.filter(Boolean) : [];
    const displayRooms = currentSpace?.roomsAvailableCount ?? venue.roomsAvailableCount;
    const displayParking = currentSpace?.parkingCapacityCars ?? venue.parkingCapacityCars;
    const displayCateringPolicy = currentSpace?.cateringPolicy ?? venue.cateringPolicy;
    const spaceBookedRanges = getActiveBookedRangesForSpace(venue, currentSpace?.id);
    const dateConflict = checkDate
      ? checkSpaceAvailabilityOnDate(venue, currentSpace?.id, checkDate)
      : { available: true };

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${venue.name} hall details`}
        className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        onClick={() => setDetailTarget(null)}
      >
        <div
          className="bg-[#FFFDF9] rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-[#D7C2B9]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-5 py-4 bg-[#411902] text-white flex items-start justify-between gap-3 sticky top-0 z-10">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#F5D8A8]">
                {venue.venueType} · {getVenuePrimaryAreaLabel(venue)}
              </p>
              <h4
                className="font-display text-lg sm:text-xl font-bold leading-snug"
                style={headingStyle}
              >
                {venue.name}
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setDetailTarget(null)}
              aria-label="Close hall details"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            {spaces.length > 1 && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-[#85746C] tabular-nums">
                  Compare &amp; Switch Individual Hall / Lawn ({spaces.length})
                </p>
                <div
                  className={
                    spaces.length > 2
                      ? 'flex items-stretch gap-2.5 overflow-x-auto pb-1.5 snap-x'
                      : 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'
                  }
                >
                  {spaces.map((sp) => {
                    const active = currentSpace?.id === sp.id;
                    const tileThumb = Array.isArray(sp.photos) ? sp.photos.find(Boolean) : undefined;
                    const spRooms = sp.roomsAvailableCount ?? venue.roomsAvailableCount;
                    const spParking = sp.parkingCapacityCars ?? venue.parkingCapacityCars;
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => setDetailTarget({ venue, space: sp })}
                        className={`text-left rounded-xl border p-2.5 transition-all cursor-pointer flex items-center gap-2.5 snap-start ${
                          spaces.length > 2 ? 'min-w-[235px] max-w-[260px] shrink-0' : ''
                        } ${
                          active
                            ? 'bg-[#FFF8EE] border-[#411902] ring-1 ring-[#411902]/25'
                            : 'bg-white border-[#D7C2B9] hover:border-[#9A6B2F]'
                        }`}
                      >
                        {tileThumb && (
                          <img
                            src={tileThumb}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-lg object-cover shrink-0 border border-[#E5D6C5]"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#411902] truncate">
                              {sp.name}
                            </span>
                            {active && <Check className="w-4 h-4 text-[#1E6B43] shrink-0" />}
                          </div>
                          <span className="font-mono text-xs font-bold text-[#A5374F] tabular-nums block mt-0.5">
                            ₹{sp.baseRentalInr.toLocaleString('en-IN')} / slot
                          </span>
                          <span className="text-[10.5px] text-[#6B574C] tabular-nums block">
                            {sp.capacitySeating} Seat · {spRooms} Rooms · {spParking} Cars
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {currentSpace && (
              <div className="rounded-2xl bg-white border border-[#E5D6C5] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#9A6B2F]">
                      <Sparkles className="w-3 h-3" />
                      {currentSpace.indoorOutdoor}
                    </span>
                    <h5
                      className="font-display text-xl font-bold text-[#1D1B17] mt-0.5"
                      style={headingStyle}
                    >
                      {currentSpace.name}
                    </h5>
                  </div>
                  <div className="text-right">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[#85746C]">
                      Base Slot Rental
                    </span>
                    <span className="font-mono text-xl font-bold text-[#A5374F] tabular-nums">
                      ₹{currentSpace.baseRentalInr.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <div className="rounded-xl bg-[#FAF6F0] border border-[#E5D6C5] p-3 text-center">
                    <Users className="w-4 h-4 text-[#9A6B2F] mx-auto mb-1" />
                    <span className="font-mono text-sm font-bold text-[#411902] tabular-nums block">
                      {currentSpace.capacitySeating}
                    </span>
                    <span className="text-[10px] text-[#6B574C]">Seating Guests</span>
                  </div>
                  <div className="rounded-xl bg-[#FAF6F0] border border-[#E5D6C5] p-3 text-center">
                    <Users className="w-4 h-4 text-[#A5374F] mx-auto mb-1" />
                    <span className="font-mono text-sm font-bold text-[#411902] tabular-nums block">
                      {currentSpace.capacityFloating}
                    </span>
                    <span className="text-[10px] text-[#6B574C]">Floating Guests</span>
                  </div>
                  <div className="rounded-xl bg-[#FAF6F0] border border-[#E5D6C5] p-3 text-center">
                    <Maximize2 className="w-4 h-4 text-[#411902] mx-auto mb-1" />
                    <span className="font-mono text-sm font-bold text-[#411902] tabular-nums block">
                      {currentSpace.areaSqFt.toLocaleString('en-IN')}
                    </span>
                    <span className="text-[10px] text-[#6B574C]">Area (sq.ft)</span>
                  </div>
                  <div className="rounded-xl bg-[#FAF6F0] border border-[#E5D6C5] p-3 text-center">
                    <Home className="w-4 h-4 text-[#9A6B2F] mx-auto mb-1" />
                    <span className="font-mono text-sm font-bold text-[#411902] tabular-nums block">
                      {displayRooms}
                    </span>
                    <span className="text-[10px] text-[#6B574C]">Guest Rooms</span>
                  </div>
                  <div className="rounded-xl bg-[#FAF6F0] border border-[#E5D6C5] p-3 text-center col-span-2 sm:col-span-1">
                    <Car className="w-4 h-4 text-[#9A6B2F] mx-auto mb-1" />
                    <span className="font-mono text-sm font-bold text-[#411902] tabular-nums block">
                      {displayParking}
                    </span>
                    <span className="text-[10px] text-[#6B574C]">Car Parking</span>
                  </div>
                </div>
              </div>
            )}

            {/* Partner Availability & Booked Dates Schedule */}
            <div className="rounded-xl bg-[#FFF8F4] border border-[#E5D6C5] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#411902] inline-flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[#A5374F]" />
                  <span>Booked &amp; Unavailable Dates (Partner Reported)</span>
                </p>
                <input
                  type="date"
                  value={checkDate}
                  onChange={(e) => setCheckDate(e.target.value)}
                  aria-label="Check availability on date"
                  className="h-8 px-2 rounded-lg border border-[#D7C2B9] bg-white text-[11px] font-mono text-[#411902]"
                />
              </div>

              {checkDate && (
                <div
                  className={`rounded-lg px-3 py-2 text-xs font-semibold flex items-center gap-2 ${
                    dateConflict.available
                      ? 'bg-[#ECFDF5] text-[#1E6B43] border border-[#A7F3D0]'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  {dateConflict.available ? (
                    <>
                      <CalendarCheck className="w-4 h-4 shrink-0" />
                      <span>
                        No booked conflict reported on {formatShortDateLabel(checkDate)} — available
                        to request!
                      </span>
                    </>
                  ) : (
                    <>
                      <CalendarX2 className="w-4 h-4 shrink-0" />
                      <span>
                        {dateConflict.conflict?.status === 'hold'
                          ? 'On Hold'
                          : dateConflict.conflict?.status === 'maintenance'
                            ? 'Under Maintenance'
                            : 'Already Booked'}{' '}
                        from{' '}
                        {formatDateRangeLabel(
                          dateConflict.conflict!.fromDate,
                          dateConflict.conflict!.toDate
                        )}
                        . Please pick another date or switch hall.
                      </span>
                    </>
                  )}
                </div>
              )}

              {spaceBookedRanges.length > 0 ? (
                <div className="space-y-1.5">
                  {spaceBookedRanges.map((br) => (
                    <div
                      key={br.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white border border-[#E5D6C5] text-xs"
                    >
                      <span className="font-mono font-bold text-[#411902] tabular-nums">
                        {formatDateRangeLabel(br.fromDate, br.toDate)}
                      </span>
                      <span
                        className={`text-[10.5px] font-bold uppercase ${
                          br.status === 'booked'
                            ? 'text-rose-700'
                            : br.status === 'hold'
                              ? 'text-amber-700'
                              : 'text-stone-600'
                        }`}
                      >
                        {br.status}
                        {br.note ? ` · ${br.note}` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11.5px] text-[#1E6B43] font-medium">
                  No upcoming booked dates reported yet — open for date confirmation &amp; catering
                  booking.
                </p>
              )}
            </div>

            {/* Venue Amenities */}
            <div className="rounded-xl bg-[#FAF6F0] border border-[#E5D6C5] p-4 space-y-2.5 text-xs text-[#52443D]">
              <p className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#9A6B2F] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#411902]">Location:</strong> {venue.address}
                </span>
              </p>
              <div className="flex flex-wrap gap-x-5 gap-y-1.5 pt-1">
                <span className="inline-flex items-center gap-1.5 font-medium tabular-nums">
                  <Home className="w-3.5 h-3.5 text-[#9A6B2F]" />
                  {displayRooms} Guest Rooms
                  {currentSpace ? ` (${currentSpace.name})` : ''}
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium tabular-nums">
                  <Car className="w-3.5 h-3.5 text-[#9A6B2F]" />
                  {displayParking} Car Parking
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-[#1E6B43]">
                  <UtensilsCrossed className="w-3.5 h-3.5" />
                  {CATERING_POLICY_LABEL[displayCateringPolicy] || 'Flexible Catering'}
                </span>
              </div>
              {venue.decorPolicy && (
                <p className="pt-1 border-t border-[#E5D6C5]/80">
                  <strong className="text-[#411902]">Decor Policy:</strong> {venue.decorPolicy}
                </p>
              )}
              {venue.contactPhone && (
                <p className="pt-1 border-t border-[#E5D6C5]/80">
                  <strong className="text-[#411902]">Venue Manager:</strong>{' '}
                  {venue.contactManagerName || 'Coordinator'} ·{' '}
                  <a
                    href={`tel:${venue.contactPhone.replace(/[^\d+]/g, '')}`}
                    className="font-mono font-bold text-[#A5374F] hover:underline"
                  >
                    {venue.contactPhone}
                  </a>
                </p>
              )}
            </div>

            {/* Show strictly the selected hall's photos when a hall tile is active; only show Main Venue photos when a venue has no halls */}
            {currentSpace ? (() => {
              const currentHallPhotos = Array.isArray(currentSpace.photos)
                ? currentSpace.photos.filter(Boolean)
                : [];
              return (
                <div className="space-y-4">
                  {currentSpace.description && (
                    <p className="text-xs text-[#52443D] bg-[#FAF6F0] border border-[#E5D6C5] rounded-xl px-3.5 py-2.5 leading-relaxed">
                      <strong className="text-[#411902]">Hall Highlights:</strong>{' '}
                      {currentSpace.description}
                    </p>
                  )}

                  <div className="space-y-2">
                    <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#411902]">
                      Specific Hall Photos · {currentSpace.name} ({currentHallPhotos.length})
                    </p>
                    {currentHallPhotos.length > 0 ? (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {currentHallPhotos.map((url, idx) => (
                          <button
                            key={`${url.slice(0, 24)}-${idx}`}
                            type="button"
                            onClick={() => openHallGallery(venue, currentSpace, idx)}
                            className="aspect-[4/3] rounded-lg overflow-hidden border border-[#C99B63] hover:border-[#411902] cursor-pointer relative"
                          >
                            <img src={url} alt={`${currentSpace.name} photo ${idx + 1}`} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-stone-500 italic bg-[#FAF6F0] border border-dashed border-[#D7C2B9] rounded-xl px-3.5 py-3">
                        No dedicated photos uploaded specifically for {currentSpace.name} yet.
                      </p>
                    )}
                  </div>
                </div>
              );
            })() : (
              photos.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[#E5D6C5]">
                  <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#85746C]">
                    Main Venue / Property Photos · {venue.name} ({photos.length})
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {photos.map((url, idx) => (
                      <button
                        key={`${url.slice(0, 24)}-${idx}`}
                        type="button"
                        onClick={() => openMainGallery(venue, idx)}
                        className="aspect-[4/3] rounded-lg overflow-hidden border border-[#D7C2B9] hover:border-[#411902] cursor-pointer"
                      >
                        <img src={url} alt={`${venue.name} photo ${idx + 1}`} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              )
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#E5D6C5]">
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="px-4 py-2.5 rounded-xl border border-[#D7C2B9] bg-white text-xs font-semibold text-[#52443D] hover:bg-[#FAF6F0] cursor-pointer"
              >
                Close
              </button>
              {onSelectVenue && (
                <button
                  type="button"
                  onClick={() => handleConfirmSelection(venue, currentSpace)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#411902] hover:bg-[#5B270A] text-[#FCE6B8] text-xs font-bold shadow-sm cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {currentSpace
                      ? `Select "${currentSpace.name}" for My Event`
                      : 'Select This Venue for My Event'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  })();

  const galleryModal = galleryTarget && (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${galleryTarget.sourceLabel} - ${galleryTarget.title}`}
      className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={() => setGalleryTarget(null)}
    >
      <div
        className="bg-white rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl border border-[#D7C2B9]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-[#FFF8F0] border-b border-[#D7C2B9]/60 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#A5374F]">
              {galleryTarget.sourceLabel}
            </p>
            <h4 className="font-bold text-sm text-[#411902] truncate">{galleryTarget.title}</h4>
            <p className="text-[11px] text-[#6B574C] truncate">{galleryTarget.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => setGalleryTarget(null)}
            aria-label="Close photo gallery"
            className="p-1.5 rounded-full bg-white border border-[#D7C2B9] text-[#411902] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="aspect-[16/10] bg-stone-950 relative flex items-center justify-center overflow-hidden">
          {galleryTarget.photos[galleryIdx] && (
            <img
              src={galleryTarget.photos[galleryIdx]}
              alt={`${galleryTarget.title} photo ${galleryIdx + 1}`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          )}
          {galleryTarget.photos.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous photo"
                onClick={() =>
                  setGalleryIdx((prev) =>
                    prev === 0 ? galleryTarget.photos.length - 1 : prev - 1
                  )
                }
                className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Next photo"
                onClick={() =>
                  setGalleryIdx((prev) => (prev + 1) % galleryTarget.photos.length)
                }
                className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>

        {galleryTarget.photos.length > 1 && (
          <div className="p-3 bg-[#FAF6F0] flex items-center gap-2 overflow-x-auto">
            {galleryTarget.photos.map((url, idx) => (
              <button
                key={`${url.slice(0, 24)}-${idx}`}
                type="button"
                onClick={() => setGalleryIdx(idx)}
                className={`w-16 h-12 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                  idx === galleryIdx ? 'border-[#411902]' : 'border-transparent opacity-70'
                }`}
              >
                <img src={url} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  if (variant === 'embedded') {
    return (
      <div
        id={sectionId || 'catering-partner-venues'}
        className="rounded-2xl border border-[#D7C2B9]/80 bg-[#FFFDF9] p-5 sm:p-8 flex flex-col gap-5 shadow-xs scroll-mt-24"
      >
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#D7C2B9]/60 pb-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#9A6B2F]">
              Sonbhadra Partner Venues &amp; Banquet Halls
            </p>
            <h3
              className="font-display text-xl sm:text-2xl font-bold text-[#1D1B17] mt-0.5"
              style={headingStyle}
            >
              Search Halls by Area &amp; Check Booked Dates
            </h3>
            <p className="text-xs text-[#6B574C] mt-1 max-w-2xl">
              Filter by Anpara, Renukoot, Pipri, Obra, Robertsganj &amp; more. Check partner
              reported booked dates before selecting your hall for Catering Step 01.
            </p>
          </div>
          <span className="font-mono text-xs font-semibold text-[#411902] tabular-nums shrink-0">
            {venues.length} Verified {venues.length === 1 ? 'Partner' : 'Partners'}
          </span>
        </div>

        {filterControls}
        {listContent}
        {hallDetailModal}
        {galleryModal}
      </div>
    );
  }

  return (
    <section
      id={sectionId || 'partner-venues-halls'}
      className="py-14 sm:py-16 bg-[#FFFDF9] border-t border-[#D7C2B9]/45"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p
              className="text-xs font-semibold uppercase tracking-[0.16em]"
              style={{ color: secondaryColor }}
            >
              Sonbhadra Partner Venues &amp; Banquet Directory
            </p>
            <h2
              className="font-display text-2xl sm:text-3xl font-bold text-[#1D1B17] mt-1"
              style={headingStyle}
            >
              Find Event Halls by Area &amp; Date Availability
            </h2>
            <p className="text-sm text-[#52443D] mt-1.5 leading-relaxed">
              Select your town (Renukoot, Anpara, Pipri, Obra, Robertsganj &amp; more), check which
              individual hall or lawn is booked, and pre-fill your catering booking in one click.
            </p>
          </div>

          {onSelectVenue && (
            <button
              type="button"
              onClick={() => setDetailTarget({ venue: venues[0], space: venues[0].spaces?.[0] })}
              className="inline-flex items-center gap-1.5 text-sm font-semibold cursor-pointer"
              style={{ color: secondaryColor }}
            >
              <span>Compare Halls &amp; Book</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>

        {filterControls}
        {listContent}
        {hallDetailModal}
        {galleryModal}
      </div>
    </section>
  );
};
