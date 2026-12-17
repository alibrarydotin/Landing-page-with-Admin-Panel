import { BulkInquiry, CateringTeam, CateringTeamIcon } from '../types/oms';

export const DEFAULT_CATERING_TEAMS: CateringTeam[] = [
  {
    id: 'team-shahi-brigade',
    name: 'Royal Shahi Gelato Brigade',
    captainName: 'Chef Aarav Malhotra',
    strengthCount: 8,
    maxGuestCapacity: 800,
    specialty: 'Grand Weddings, Sangeet & Illuminated Live Dessert Carts',
    icon: 'crown',
    active: true,
  },
  {
    id: 'team-waffle-pasta-crew',
    name: 'Signature Waffle & Pasta Crew',
    captainName: 'Rohan Verma',
    strengthCount: 6,
    maxGuestCapacity: 450,
    specialty: 'Live Belgian Waffle, Gourmet Pasta & Cold Brew Bars',
    icon: 'flame',
    active: true,
  },
  {
    id: 'team-celebration-squad',
    name: 'Boutique Celebration Squad',
    captainName: 'Priya Nair',
    strengthCount: 5,
    maxGuestCapacity: 250,
    specialty: 'Birthdays, Anniversaries, Home & Executive Gatherings',
    icon: 'sparkles',
    active: true,
  },
];

const VALID_TEAM_ICONS: CateringTeamIcon[] = [
  'crown',
  'flame',
  'sparkles',
  'chef',
  'truck',
  'award',
];

export function resolveCateringTeams(raw?: CateringTeam[] | null): CateringTeam[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_CATERING_TEAMS.map((t) => ({ ...t }));
  }
  return raw.map((t, idx) => ({
    id: String(t.id || `team-${idx}`),
    name: String(t.name || 'One More Scoop Handling Team').trim(),
    captainName: String(t.captainName || 'Senior Event Captain').trim(),
    strengthCount: Math.max(1, Math.min(50, Math.round(Number(t.strengthCount) || 4))),
    maxGuestCapacity: Math.max(25, Math.min(10000, Math.round(Number(t.maxGuestCapacity) || 250))),
    specialty: String(t.specialty || 'Full Live Counter & Dessert Catering').trim(),
    icon: VALID_TEAM_ICONS.includes(t.icon) ? t.icon : 'sparkles',
    active: t.active !== false,
  }));
}

export interface EngagedTeamSlot {
  team: CateringTeam;
  booking: BulkInquiry;
}

export interface DateTeamAvailability {
  dateIso: string;
  activeTeams: CateringTeam[];
  activeTeamsCount: number;
  totalCrewStrength: number;
  dateBookings: BulkInquiry[];
  bookedCount: number;
  engagedTeams: EngagedTeamSlot[];
  availableTeams: CateringTeam[];
  suitableAvailableTeams: CateringTeam[];
  freeCrewStrength: number;
  isDateFull: boolean;
  isOverCapacity: boolean;
  isGloballyExhausted: boolean;
  unassignedBookingsCount: number;
}

export function evaluateDateTeamAvailability(
  dateIso: string,
  teams: CateringTeam[],
  inquiries: BulkInquiry[],
  requiredGuests?: number
): DateTeamAvailability {
  const safeTeams = resolveCateringTeams(teams);
  const activeTeams = safeTeams.filter((t) => t.active);
  const activeTeamsCount = activeTeams.length;
  const totalCrewStrength = activeTeams.reduce((sum, t) => sum + t.strengthCount, 0);

  const normalizedDate = dateIso.trim();
  const dateBookings = inquiries.filter(
    (inq) => inq.eventDate === normalizedDate && inq.status !== 'Completed'
  );

  const usedTeamIds = new Set<string>();
  const engagedTeams: EngagedTeamSlot[] = [];
  const pendingUnassigned: BulkInquiry[] = [];

  // Pass 1: Honor explicit team assignments
  dateBookings.forEach((booking) => {
    if (booking.assignedTeamId) {
      const matched = safeTeams.find((t) => t.id === booking.assignedTeamId);
      if (matched && !usedTeamIds.has(matched.id)) {
        usedTeamIds.add(matched.id);
        engagedTeams.push({ team: matched, booking });
        return;
      }
    }
    pendingUnassigned.push(booking);
  });

  // Pass 2: Deterministically allocate remaining active teams to unassigned bookings on that date
  let unassignedBookingsCount = 0;
  pendingUnassigned.forEach((booking) => {
    const freePool = activeTeams.filter((t) => !usedTeamIds.has(t.id));
    if (freePool.length === 0) {
      unassignedBookingsCount += 1;
      return;
    }
    const gCount = booking.guestCountNumber || 100;
    const sortedByFit = [...freePool].sort((a, b) => {
      const aFits = a.maxGuestCapacity >= gCount ? 0 : 1;
      const bFits = b.maxGuestCapacity >= gCount ? 0 : 1;
      if (aFits !== bFits) return aFits - bFits;
      return a.maxGuestCapacity - b.maxGuestCapacity;
    });
    const chosen = sortedByFit[0];
    usedTeamIds.add(chosen.id);
    engagedTeams.push({ team: chosen, booking });
  });

  const availableTeams = activeTeams.filter((t) => !usedTeamIds.has(t.id));
  const freeCrewStrength = availableTeams.reduce((sum, t) => sum + t.strengthCount, 0);
  const bookedCount = dateBookings.length;
  const isGloballyExhausted = activeTeamsCount === 0;
  const isDateFull = isGloballyExhausted || availableTeams.length === 0;
  const isOverCapacity = bookedCount > activeTeamsCount;

  const suitableAvailableTeams =
    typeof requiredGuests === 'number' && requiredGuests > 0
      ? availableTeams.filter((t) => t.maxGuestCapacity >= requiredGuests)
      : availableTeams;

  return {
    dateIso: normalizedDate,
    activeTeams,
    activeTeamsCount,
    totalCrewStrength,
    dateBookings,
    bookedCount,
    engagedTeams,
    availableTeams,
    suitableAvailableTeams,
    freeCrewStrength,
    isDateFull,
    isOverCapacity,
    isGloballyExhausted,
    unassignedBookingsCount,
  };
}

export function pickBestTeamForBooking(
  dateIso: string,
  guestCount: number,
  teams: CateringTeam[],
  inquiries: BulkInquiry[],
  preferredTeamId?: string
): CateringTeam | null {
  const availability = evaluateDateTeamAvailability(dateIso, teams, inquiries, guestCount);
  if (availability.availableTeams.length === 0) return null;

  if (preferredTeamId) {
    const preferred = availability.availableTeams.find((t) => t.id === preferredTeamId);
    if (preferred) return preferred;
  }

  const bestFit = [...availability.availableTeams].sort((a, b) => {
    const aFits = a.maxGuestCapacity >= guestCount ? 0 : 1;
    const bFits = b.maxGuestCapacity >= guestCount ? 0 : 1;
    if (aFits !== bFits) return aFits - bFits;
    if (aFits === 0) return a.maxGuestCapacity - b.maxGuestCapacity;
    return b.maxGuestCapacity - a.maxGuestCapacity;
  });

  return bestFit[0] ?? null;
}

export function findNextAvailableCateringDate(
  fromDateIso: string,
  teams: CateringTeam[],
  inquiries: BulkInquiry[],
  lookaheadDays = 60
): string | null {
  const activeTeams = resolveCateringTeams(teams).filter((t) => t.active);
  if (activeTeams.length === 0) return null;

  const base = /^\d{4}-\d{2}-\d{2}$/.test(fromDateIso)
    ? new Date(`${fromDateIso}T00:00:00`)
    : new Date();
  if (Number.isNaN(base.getTime())) return null;

  for (let offset = 1; offset <= lookaheadDays; offset += 1) {
    const probe = new Date(base);
    probe.setDate(base.getDate() + offset);
    const iso = probe.toISOString().slice(0, 10);
    const avail = evaluateDateTeamAvailability(iso, activeTeams, inquiries);
    if (!avail.isDateFull) {
      return iso;
    }
  }
  return null;
}
