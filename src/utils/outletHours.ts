import { Outlet } from '../types/oms';
import {
  IST_TIMEZONE,
  getIstClockParts,
  getServerNowMs,
  istWallTimeToEpochMs,
  parseIstLocalDateTimeMs,
} from './serverTime';

export interface ParsedOutletSchedule {
  is24Hours: boolean;
  openMinutes: number;
  closeMinutes: number;
  openLabel: string;
  closeLabel: string;
  closedWeekdays: number[];
}

export interface OutletOperatingStatus {
  isOpen: boolean;
  state: 'open' | 'closed' | 'scheduled-closed' | 'paused';
  shortBadge: string;
  statusText: string;
  nextChangeText: string;
  openLabel: string;
  closeLabel: string;
  closureTitle?: string;
  closureReason?: string;
  closureMessage?: string;
  reopenAtIso?: string;
  reopenDateTimeLabel?: string;
}

const WEEKDAY_INDEX_MAP: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

function parseSingleTimeToken(
  hoursStr: string,
  minsStr: string | undefined,
  meridiem: string | undefined
): number | null {
  let h = Number(hoursStr);
  const m = minsStr ? Number(minsStr) : 0;
  if (!Number.isFinite(h) || !Number.isFinite(m) || m < 0 || m > 59) return null;

  if (meridiem) {
    const mer = meridiem.toUpperCase();
    if (h < 1 || h > 12) return null;
    if (mer === 'PM' && h !== 12) h += 12;
    if (mer === 'AM' && h === 12) h = 0;
  } else if (h < 0 || h > 23) {
    return null;
  }

  return h * 60 + m;
}

export function formatMinutes12h(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(normalized / 60);
  const mins = normalized % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mins).padStart(2, '0')} ${period}`;
}

export function formatMinutes24h(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(normalized / 60);
  const mins = normalized % 60;
  return `${String(h24).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export function formatReopenDateTimeLabel(date: Date): string {
  const datePart = date.toLocaleDateString('en-IN', {
    timeZone: IST_TIMEZONE,
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timePart = date.toLocaleTimeString('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  return `${datePart} at ${timePart} IST`;
}

export function parseLocalDateTimeMs(isoLike?: string): number | null {
  return parseIstLocalDateTimeMs(isoLike);
}

export function parseOutletHours(hoursText?: string): ParsedOutletSchedule | null {
  const raw = (hoursText || '').trim();
  if (!raw) return null;

  if (/24\s*[x×*]\s*7|24\s*hours|always\s*open/i.test(raw)) {
    return {
      is24Hours: true,
      openMinutes: 0,
      closeMinutes: 1440,
      openLabel: 'Open 24 Hours',
      closeLabel: 'Open 24 Hours',
      closedWeekdays: [],
    };
  }

  const closedWeekdays: number[] = [];
  const closedDayMatch = raw.match(/closed\s*(?:on)?\s*[:\-]?\s*([a-z,\s&]+)/i);
  if (closedDayMatch) {
    const tokens = closedDayMatch[1].toLowerCase().split(/[\s,&]+/);
    for (const tok of tokens) {
      if (tok in WEEKDAY_INDEX_MAP && !closedWeekdays.includes(WEEKDAY_INDEX_MAP[tok])) {
        closedWeekdays.push(WEEKDAY_INDEX_MAP[tok]);
      }
    }
  }

  const timeRegex = /(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/gi;
  const matches = Array.from(raw.matchAll(timeRegex)).filter((m) => {
    const hasMins = Boolean(m[2]);
    const hasMeridiem = Boolean(m[3]);
    const val = Number(m[1]);
    return (hasMins || hasMeridiem) && val >= 0 && val <= 23;
  });

  if (matches.length < 2) return null;

  const first = matches[0];
  const second = matches[1];
  const openMinutes = parseSingleTimeToken(first[1], first[2], first[3]);
  const closeMinutes = parseSingleTimeToken(second[1], second[2], second[3]);
  if (openMinutes === null || closeMinutes === null) return null;

  return {
    is24Hours: false,
    openMinutes,
    closeMinutes,
    openLabel: formatMinutes12h(openMinutes),
    closeLabel: formatMinutes12h(closeMinutes),
    closedWeekdays,
  };
}

export function extract24hRangeFromHours(hoursText?: string): {
  open24: string;
  close24: string;
} {
  const parsed = parseOutletHours(hoursText);
  if (!parsed || parsed.is24Hours) {
    return { open24: '10:30', close24: '22:30' };
  }
  return {
    open24: formatMinutes24h(parsed.openMinutes),
    close24: formatMinutes24h(parsed.closeMinutes),
  };
}

export function buildOutletHoursText(open24: string, close24: string): string {
  const [oh, om] = open24.split(':').map(Number);
  const [ch, cm] = close24.split(':').map(Number);
  if (
    !Number.isFinite(oh) ||
    !Number.isFinite(om) ||
    !Number.isFinite(ch) ||
    !Number.isFinite(cm)
  ) {
    return 'Daily: 10:30 AM – 10:30 PM';
  }
  const openLabel = formatMinutes12h(oh * 60 + om);
  const closeLabel = formatMinutes12h(ch * 60 + cm);
  return `Daily: ${openLabel} – ${closeLabel}`;
}

function computeNextClockReopenDate(parsed: ParsedOutletSchedule, nowMs: number): Date {
  const istNow = getIstClockParts(nowMs);
  const openHour = Math.floor(parsed.openMinutes / 60);
  const openMin = parsed.openMinutes % 60;
  const currentMins = istNow.totalMinutes;

  for (let offset = 0; offset <= 7; offset++) {
    const candidateMs = istWallTimeToEpochMs(
      istNow.year,
      istNow.month,
      istNow.day + offset,
      openHour,
      openMin,
      0
    );
    if (offset === 0 && currentMins >= parsed.openMinutes) continue;
    const candidateWeekday = getIstClockParts(candidateMs).weekday;
    if (!parsed.closedWeekdays.includes(candidateWeekday)) {
      return new Date(candidateMs);
    }
  }
  return new Date(
    istWallTimeToEpochMs(istNow.year, istNow.month, istNow.day + 1, openHour, openMin, 0)
  );
}

export function getOutletOperatingStatus(
  outlet?: Pick<Outlet, 'hours' | 'onlineOrderingOpen' | 'scheduledClosure'> | null,
  nowMs: number = getServerNowMs()
): OutletOperatingStatus {
  if (!outlet) {
    return {
      isOpen: true,
      state: 'open',
      shortBadge: 'Open',
      statusText: 'Open Now',
      nextChangeText: '',
      openLabel: '10:30 AM',
      closeLabel: '10:30 PM',
    };
  }

  const parsed = parseOutletHours(outlet.hours);
  const openLabel = parsed?.openLabel ?? '10:30 AM';
  const closeLabel = parsed?.closeLabel ?? '10:30 PM';

  // 1. Check active Scheduled Festival / Special Closure
  const sched = outlet.scheduledClosure;
  if (sched?.enabled) {
    const fromMs = parseLocalDateTimeMs(sched.closedFromIso);
    const reopenMs = parseLocalDateTimeMs(sched.reopenAtIso);
    if (
      fromMs !== null &&
      reopenMs !== null &&
      reopenMs > fromMs &&
      nowMs >= fromMs &&
      nowMs < reopenMs
    ) {
      const reopenDate = new Date(reopenMs);
      const reopenDateTimeLabel = formatReopenDateTimeLabel(reopenDate);
      const reason = sched.reason?.trim() || 'Festival / Special Holiday';
      return {
        isOpen: false,
        state: 'scheduled-closed',
        shortBadge: 'Festival Closure',
        statusText: 'Scheduled Closure',
        nextChangeText: `Reopens ${reopenDateTimeLabel}`,
        openLabel,
        closeLabel,
        closureTitle: `Sorry for the inconvenience — Closed for ${reason}`,
        closureReason: reason,
        closureMessage:
          sched.customMessage?.trim() ||
          `Our parlour is temporarily closed on account of ${reason}. Online ordering will resume promptly once we reopen.`,
        reopenAtIso: sched.reopenAtIso,
        reopenDateTimeLabel,
      };
    }
  }

  // 2. Check manual counter pause / Closed by Admin
  if (!outlet.onlineOrderingOpen) {
    const nextOpenDate = parsed && !parsed.is24Hours ? computeNextClockReopenDate(parsed, nowMs) : null;
    const reopenDateTimeLabel = nextOpenDate ? formatReopenDateTimeLabel(nextOpenDate) : undefined;
    return {
      isOpen: false,
      state: 'paused',
      shortBadge: 'Closed',
      statusText: 'Temporarily Closed',
      nextChangeText: reopenDateTimeLabel ? `Next scheduled hours: ${reopenDateTimeLabel}` : 'Paused by Store Admin',
      openLabel,
      closeLabel,
      closureTitle: 'Sorry for the inconvenience — Online Orders Temporarily Paused',
      closureReason: 'Counter Currently Closed',
      closureMessage:
        'Our store counter has temporarily paused online orders. Please check back shortly or contact our parlour desk.',
      ...(nextOpenDate ? { reopenAtIso: nextOpenDate.toISOString() } : {}),
      reopenDateTimeLabel,
    };
  }

  if (!parsed) {
    return {
      isOpen: true,
      state: 'open',
      shortBadge: 'Open',
      statusText: 'Open Now',
      nextChangeText: outlet.hours,
      openLabel,
      closeLabel,
    };
  }

  if (parsed.is24Hours) {
    return {
      isOpen: true,
      state: 'open',
      shortBadge: 'Open 24h',
      statusText: 'Open 24 Hours',
      nextChangeText: 'Always open',
      openLabel: parsed.openLabel,
      closeLabel: parsed.closeLabel,
    };
  }

  const istNow = getIstClockParts(nowMs);
  const weekday = istNow.weekday;
  const currentMinutes = istNow.totalMinutes;

  if (parsed.closedWeekdays.includes(weekday)) {
    const reopenDate = computeNextClockReopenDate(parsed, nowMs);
    const reopenDateTimeLabel = formatReopenDateTimeLabel(reopenDate);
    return {
      isOpen: false,
      state: 'closed',
      shortBadge: 'Closed Today',
      statusText: 'Closed Today',
      nextChangeText: `Opens ${reopenDateTimeLabel}`,
      openLabel: parsed.openLabel,
      closeLabel: parsed.closeLabel,
      closureTitle: 'Sorry for the inconvenience — Outlet Closed Today',
      closureReason: 'Weekly Closed Day',
      closureMessage: `We observe our weekly off today (${outlet.hours}). Online orders will resume as soon as we open.`,
      reopenAtIso: reopenDate.toISOString(),
      reopenDateTimeLabel,
    };
  }

  const { openMinutes, closeMinutes } = parsed;
  let currentlyOpen = false;
  if (closeMinutes > openMinutes) {
    currentlyOpen = currentMinutes >= openMinutes && currentMinutes < closeMinutes;
  } else if (closeMinutes < openMinutes) {
    currentlyOpen = currentMinutes >= openMinutes || currentMinutes < closeMinutes;
  } else {
    currentlyOpen = true;
  }

  if (currentlyOpen) {
    return {
      isOpen: true,
      state: 'open',
      shortBadge: 'Open',
      statusText: 'Open Now',
      nextChangeText: `Closes at ${parsed.closeLabel}`,
      openLabel: parsed.openLabel,
      closeLabel: parsed.closeLabel,
    };
  }

  const reopenDate = computeNextClockReopenDate(parsed, nowMs);
  const reopenDateTimeLabel = formatReopenDateTimeLabel(reopenDate);

  return {
    isOpen: false,
    state: 'closed',
    shortBadge: 'Closed Now',
    statusText: 'Closed Now',
    nextChangeText: `Opens ${reopenDateTimeLabel}`,
    openLabel: parsed.openLabel,
    closeLabel: parsed.closeLabel,
    closureTitle: 'Sorry for the inconvenience — We Are Currently Closed',
    closureReason: `Outside Outlet Hours (${parsed.openLabel} – ${parsed.closeLabel})`,
    closureMessage: `Our kitchen is currently closed for the day (${parsed.openLabel} – ${parsed.closeLabel}). Please place your online order when we reopen.`,
    reopenAtIso: reopenDate.toISOString(),
    reopenDateTimeLabel,
  };
}

export function getStorefrontOrderingStatus(
  outlets: Outlet[],
  nowMs: number = getServerNowMs()
): { outlet: Outlet | null; status: OutletOperatingStatus } {
  const primary = outlets[0] ?? null;
  const status = getOutletOperatingStatus(primary, nowMs);
  return { outlet: primary, status };
}
