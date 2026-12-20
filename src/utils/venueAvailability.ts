import { VenueBookedRange, VenueProfileDoc } from '../types/oms';

export const SONBHADRA_AREAS = [
  'Renukoot',
  'Anpara',
  'Pipri',
  'Shaktinagar',
  'Obra',
  'Robertsganj',
  'Singrauli',
  'Duddhi',
  'Chopan',
  'Beejpur',
  'Bina',
  'Ghorawal',
] as const;

export function matchVenueArea(venue: VenueProfileDoc, selectedArea: string): boolean {
  if (!selectedArea || selectedArea === 'All Areas') return true;
  const needle = selectedArea.trim().toLowerCase();
  const city = (venue.city || '').toLowerCase();
  const address = (venue.address || '').toLowerCase();
  return city.includes(needle) || address.includes(needle);
}

export function getVenuePrimaryAreaLabel(venue: VenueProfileDoc): string {
  const matched = SONBHADRA_AREAS.find((a) => matchVenueArea(venue, a));
  return matched || venue.city || 'Sonbhadra';
}

export function isDateWithinRange(dateIso: string, fromDate: string, toDate: string): boolean {
  if (!dateIso || !fromDate) return false;
  const end = toDate && toDate >= fromDate ? toDate : fromDate;
  return dateIso >= fromDate && dateIso <= end;
}

export function getActiveBookedRangesForSpace(
  venue: VenueProfileDoc,
  spaceId?: string,
  todayIso?: string
): VenueBookedRange[] {
  const ranges = Array.isArray(venue.bookedRanges) ? venue.bookedRanges : [];
  const cutoff = todayIso || new Date().toISOString().slice(0, 10);
  return ranges
    .filter((r) => {
      if (!r || !r.fromDate) return false;
      const end = r.toDate && r.toDate >= r.fromDate ? r.toDate : r.fromDate;
      if (end < cutoff) return false;
      if (!r.spaceId || r.spaceId === 'all') return true;
      if (!spaceId) return true;
      return r.spaceId === spaceId;
    })
    .sort((a, b) => a.fromDate.localeCompare(b.fromDate));
}

export function checkSpaceAvailabilityOnDate(
  venue: VenueProfileDoc,
  spaceId: string | undefined,
  targetDate: string
): { available: boolean; conflict?: VenueBookedRange } {
  if (!targetDate) return { available: true };
  const ranges = Array.isArray(venue.bookedRanges) ? venue.bookedRanges : [];
  const conflict = ranges.find((r) => {
    if (!r || !r.fromDate) return false;
    const appliesToSpace =
      !r.spaceId || r.spaceId === 'all' || !spaceId || r.spaceId === spaceId;
    return appliesToSpace && isDateWithinRange(targetDate, r.fromDate, r.toDate);
  });
  return conflict ? { available: false, conflict } : { available: true };
}

export function formatShortDateLabel(iso: string): string {
  if (!iso) return '';
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateRangeLabel(fromDate: string, toDate: string): string {
  const start = formatShortDateLabel(fromDate);
  if (!toDate || toDate <= fromDate) return start;
  return `${start} – ${formatShortDateLabel(toDate)}`;
}
