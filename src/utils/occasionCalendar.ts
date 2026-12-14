import { Outlet, StoreSettings } from '../types/oms';

export interface CalendarOccasion {
  id: string;
  name: string;
  month: number; // 1-12
  day: number; // 1-31
  year?: number; // Omit for recurring annual dates
  leadDays: number; // Days prior to festival when bill quote auto-activates
  quote: string;
}

export interface OccasionQuickPreset {
  id: string;
  label: string;
  quote: string;
}

export interface CalendarOccasionStatus {
  activeOccasion: CalendarOccasion | null;
  upcomingOccasion: {
    occasion: CalendarOccasion;
    daysUntil: number;
    dateLabel: string;
  } | null;
  resolvedBillQuote: string;
  quoteSource: 'hidden' | 'manual' | 'auto-calendar' | 'seasonal-default';
  quoteSourceLabel: string;
}

export const OCCASION_QUICK_PRESETS: OccasionQuickPreset[] = [
  {
    id: 'diwali',
    label: 'Happy Diwali',
    quote: 'Happy Diwali! May your celebrations sparkle with sweet moments at One More Scoop.',
  },
  {
    id: 'christmas',
    label: 'Merry Christmas',
    quote: 'Merry Christmas! Share warm waffles & festive scoops with your loved ones.',
  },
  {
    id: 'new-year',
    label: 'Happy New Year',
    quote: 'Happy New Year! Here is to sweeter memories and celebrations together.',
  },
  {
    id: 'holi',
    label: 'Happy Holi',
    quote: 'Happy Holi! Celebrate the festival of colours with our pure veg festive scoops.',
  },
  {
    id: 'rakhi',
    label: 'Happy Raksha Bandhan',
    quote: 'Happy Raksha Bandhan! Sweeten the bond of love with artisanal desserts.',
  },
  {
    id: 'eid',
    label: 'Eid Mubarak',
    quote: 'Eid Mubarak! Wishing your family joy, togetherness, and sweet moments.',
  },
  {
    id: 'valentine',
    label: "Valentine's Day",
    quote: "Happy Valentine's Day! A little more sweetness for someone special.",
  },
  {
    id: 'navratri',
    label: 'Happy Navratri & Dussehra',
    quote: 'Subh Navratri & Dussehra! 100% Pure Veg artisanal desserts crafted fresh daily.',
  },
  {
    id: 'independence',
    label: 'Independence Day',
    quote: 'Happy Independence Day! Proudly serving fresh, pure veg treats in Renukoot.',
  },
  {
    id: 'republic',
    label: 'Republic Day',
    quote: 'Happy Republic Day! Wishing everyone joy, pride, and sweet celebrations.',
  },
];

// Recurring fixed-date + 2025–2027 Indian lunar calendar occasions
export const CALENDAR_OCCASIONS: CalendarOccasion[] = [
  {
    id: 'new-year',
    name: 'New Year Celebration',
    month: 1,
    day: 1,
    leadDays: 4,
    quote: 'Happy New Year! Wishing you a joyful & delicious year ahead with One More Scoop.',
  },
  {
    id: 'makar-sankranti',
    name: 'Makar Sankranti & Lohri',
    month: 1,
    day: 14,
    leadDays: 2,
    quote: 'Happy Makar Sankranti! Warm wishes of harvest joy and sweet celebrations.',
  },
  {
    id: 'republic-day',
    name: 'Republic Day',
    month: 1,
    day: 26,
    leadDays: 3,
    quote: 'Happy Republic Day! Proudly handcrafted in Renukoot with 100% pure veg goodness.',
  },
  {
    id: 'valentines-day',
    name: "Valentine's Day",
    month: 2,
    day: 14,
    leadDays: 4,
    quote: "Happy Valentine's Day! Share a double scoop of happiness with someone special.",
  },
  {
    id: 'womens-day',
    name: "International Women's Day",
    month: 3,
    day: 8,
    leadDays: 2,
    quote: "Happy Women's Day! Celebrating strength, warmth & sweetness every day.",
  },
  {
    id: 'holi-2026',
    name: 'Holi Festival',
    month: 3,
    day: 4,
    year: 2026,
    leadDays: 4,
    quote: 'Happy Holi! Splash into vibrant flavours with our 100% pure veg scoops & shakes.',
  },
  {
    id: 'holi-2027',
    name: 'Holi Festival',
    month: 3,
    day: 22,
    year: 2027,
    leadDays: 4,
    quote: 'Happy Holi! Splash into vibrant flavours with our 100% pure veg scoops & shakes.',
  },
  {
    id: 'eid-2026',
    name: 'Eid-ul-Fitr',
    month: 3,
    day: 20,
    year: 2026,
    leadDays: 3,
    quote: 'Eid Mubarak! Wishing you and your loved ones peace, joy, and sweet moments.',
  },
  {
    id: 'mothers-day',
    name: "Mother's Day",
    month: 5,
    day: 10,
    leadDays: 3,
    quote: "Happy Mother's Day! Treat Mom to handcrafted gelato & celebration cakes.",
  },
  {
    id: 'independence-day',
    name: 'Independence Day',
    month: 8,
    day: 15,
    leadDays: 3,
    quote: 'Happy Independence Day! Celebrating freedom, flavour & togetherness.',
  },
  {
    id: 'rakhi-2026',
    name: 'Raksha Bandhan',
    month: 8,
    day: 28,
    year: 2026,
    leadDays: 4,
    quote: 'Happy Raksha Bandhan! Make sibling celebrations sweeter with One More Scoop.',
  },
  {
    id: 'teachers-day',
    name: "Teachers' Day",
    month: 9,
    day: 5,
    leadDays: 2,
    quote: "Happy Teachers' Day! Thank you for inspiring brighter & sweeter futures.",
  },
  {
    id: 'dussehra-2026',
    name: 'Dussehra & Navratri',
    month: 10,
    day: 20,
    year: 2026,
    leadDays: 6,
    quote: 'Subh Navratri & Happy Dussehra! Pure veg festive treats crafted fresh daily.',
  },
  {
    id: 'diwali-2026',
    name: 'Diwali Festival of Lights',
    month: 11,
    day: 8,
    year: 2026,
    leadDays: 7,
    quote: 'Happy Diwali! May your celebrations sparkle with sweet moments at One More Scoop.',
  },
  {
    id: 'diwali-2027',
    name: 'Diwali Festival of Lights',
    month: 10,
    day: 29,
    year: 2027,
    leadDays: 7,
    quote: 'Happy Diwali! May your celebrations sparkle with sweet moments at One More Scoop.',
  },
  {
    id: 'childrens-day',
    name: "Children's Day",
    month: 11,
    day: 14,
    leadDays: 2,
    quote: "Happy Children's Day! Big smiles and joyful scoops for every little guest.",
  },
  {
    id: 'christmas',
    name: 'Merry Christmas',
    month: 12,
    day: 25,
    leadDays: 5,
    quote: 'Merry Christmas! Warm Belgian waffles, chocolate gelato & holiday cheer.',
  },
  {
    id: 'year-end-eve',
    name: "New Year's Eve Celebration",
    month: 12,
    day: 31,
    leadDays: 3,
    quote: 'Cheers to a Sweet Year Ahead! Celebrate New Year Eve with One More Scoop.',
  },
];

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function getOccasionDateForYear(occ: CalendarOccasion, year: number): Date | null {
  if (occ.year && occ.year !== year) return null;
  return new Date(year, occ.month - 1, occ.day);
}

function getSeasonalFallbackQuote(monthZeroIndexed: number): string {
  // Dec–Jan: Winter Warmth | Feb–Jun: Summer Coolers | Jul–Sep: Monsoon Comfort | Oct–Nov: Festive Season
  if (monthZeroIndexed === 11 || monthZeroIndexed === 0) {
    return 'Warm Waffles & Rich Gelato for Cozy Winter Evenings at One More Scoop.';
  }
  if (monthZeroIndexed >= 3 && monthZeroIndexed <= 5) {
    return 'Beat the Heat with Hand-Churned Pure Veg Gelato & Iced Cold Coffees!';
  }
  if (monthZeroIndexed >= 9 && monthZeroIndexed <= 10) {
    return 'Festive Celebrations Taste Sweeter at One More Scoop — Ask About Party Boxes!';
  }
  return 'A Little More Happiness in Every Scoop — 100% Pure Veg & Eggless Daily.';
}

export function getCalendarOccasionStatus(
  settings: StoreSettings,
  referenceDate: Date = new Date()
): CalendarOccasionStatus {
  const today = startOfLocalDay(referenceDate);
  const currentYear = today.getFullYear();
  const msPerDay = 86_400_000;

  let activeOccasion: CalendarOccasion | null = null;
  let bestActiveDiff = Number.POSITIVE_INFINITY;

  let upcomingMatch: {
    occasion: CalendarOccasion;
    daysUntil: number;
    dateLabel: string;
  } | null = null;

  for (const occ of CALENDAR_OCCASIONS) {
    const candidates = [
      getOccasionDateForYear(occ, currentYear),
      getOccasionDateForYear(occ, currentYear + 1),
    ].filter((d): d is Date => d !== null);

    for (const targetDate of candidates) {
      const diffDays = Math.round((targetDate.getTime() - today.getTime()) / msPerDay);

      // Active if within [target - leadDays, target + 1]
      if (diffDays <= occ.leadDays && diffDays >= -1) {
        const absDist = Math.abs(diffDays);
        if (absDist < bestActiveDiff) {
          bestActiveDiff = absDist;
          activeOccasion = occ;
        }
      }

      // Upcoming alert within next 21 days (including today)
      if (diffDays >= 0 && diffDays <= 21) {
        if (!upcomingMatch || diffDays < upcomingMatch.daysUntil) {
          upcomingMatch = {
            occasion: occ,
            daysUntil: diffDays,
            dateLabel: targetDate.toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
            }),
          };
        }
      }
    }
  }

  const showQuote = settings.showOccasionQuoteOnBill !== false;
  const autoEnabled = settings.autoOccasionQuoteEnabled !== false;
  const manualQuote = settings.customOccasionQuote?.trim() || '';

  if (!showQuote) {
    return {
      activeOccasion,
      upcomingOccasion: upcomingMatch,
      resolvedBillQuote: '',
      quoteSource: 'hidden',
      quoteSourceLabel: 'Hidden on bills',
    };
  }

  if (manualQuote) {
    return {
      activeOccasion,
      upcomingOccasion: upcomingMatch,
      resolvedBillQuote: manualQuote,
      quoteSource: 'manual',
      quoteSourceLabel: 'Admin Selected Quote',
    };
  }

  if (autoEnabled && activeOccasion) {
    return {
      activeOccasion,
      upcomingOccasion: upcomingMatch,
      resolvedBillQuote: activeOccasion.quote,
      quoteSource: 'auto-calendar',
      quoteSourceLabel: `Auto Calendar · ${activeOccasion.name}`,
    };
  }

  return {
    activeOccasion,
    upcomingOccasion: upcomingMatch,
    resolvedBillQuote: getSeasonalFallbackQuote(today.getMonth()),
    quoteSource: 'seasonal-default',
    quoteSourceLabel: 'Seasonal Storefront Quote',
  };
}

export function resolveFeedbackUrl(settings: StoreSettings): string {
  const configured = settings.feedbackQrUrl?.trim();
  if (configured) return configured;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/#reviews`;
  }
  return 'https://onemorescoop.in/#reviews';
}

export function normalizeIndianPhoneForWhatsapp(rawPhone: string): string | null {
  const digits = rawPhone.replace(/[^\d]/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

export function buildWhatsAppBillMessage(params: {
  billNo: string;
  dateTime: string;
  customerName: string;
  paymentMethod: string;
  items: Array<{ name: string; addonName?: string; qty: number; unitPrice: number }>;
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  gstRatePercent: number;
  gstAmount: number;
  grandTotal: number;
  pointsEarned: number;
  outlet: Outlet;
  settings: StoreSettings;
}): string {
  const {
    billNo,
    dateTime,
    customerName,
    paymentMethod,
    items,
    subtotal,
    discountPercent,
    discountAmount,
    gstRatePercent,
    gstAmount,
    grandTotal,
    pointsEarned,
    outlet,
    settings,
  } = params;

  const brandName = settings.upiPayeeName?.trim() || 'One More Scoop';
  const feedbackLink = resolveFeedbackUrl(settings);
  const { resolvedBillQuote } = getCalendarOccasionStatus(settings);

  const itemLines = items.map((item) => {
    const title = item.addonName ? `${item.name} (+${item.addonName})` : item.name;
    const lineTotal = Math.round(item.unitPrice * item.qty);
    return `• ${item.qty} × ${title} — ₹${lineTotal.toLocaleString('en-IN')}`;
  });

  const lines: string[] = [
    `*${brandName}* 🍨`,
    `${outlet.name}`,
    `100% Pure Veg · Eggless Artisanal Kitchen`,
    `────────────────────`,
    `*Digital Tax Invoice:* ${billNo}`,
    `*Date:* ${dateTime}`,
    `*Guest:* ${customerName || 'Walk-in Guest'}`,
    `*Payment:* ${paymentMethod}`,
    `────────────────────`,
    ...itemLines,
    `────────────────────`,
    `Subtotal: ₹${subtotal.toLocaleString('en-IN')}`,
  ];

  if (discountAmount > 0) {
    lines.push(`Discount (${discountPercent}%): -₹${discountAmount.toLocaleString('en-IN')}`);
  }
  lines.push(`GST (${gstRatePercent}%): ₹${gstAmount.toLocaleString('en-IN')}`);
  lines.push(`*Net Payable: ₹${grandTotal.toLocaleString('en-IN')}*`);

  if (pointsEarned > 0) {
    lines.push(`⭐ Earned *+${pointsEarned} Scoop Club Loyalty Points!*`);
  }

  lines.push('');
  lines.push(`📝 *Share Quick Feedback:* ${feedbackLink}`);

  if (resolvedBillQuote) {
    lines.push('');
    lines.push(`✨ _${resolvedBillQuote}_`);
  }

  return lines.join('\n');
}
