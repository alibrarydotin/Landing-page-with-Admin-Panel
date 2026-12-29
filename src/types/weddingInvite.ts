export type WeddingInviteThemeId =
  | 'royal-berry'
  | 'marigold-gold'
  | 'ivory-emerald'
  | 'midnight-champagne'
  | 'rose-velvet';

export interface WeddingInviteThemePreset {
  id: WeddingInviteThemeId;
  label: string;
  description: string;
  coverBg: string;
  coverBgDeep: string;
  accent: string;
  accentSoft: string;
  surface: string;
  surfaceAlt: string;
  ink: string;
  inkMuted: string;
  swatchHex: string;
}

export interface WeddingDressSwatch {
  name: string;
  hex: string;
}

export interface WeddingInviteFunction {
  id: string;
  name: string;
  tagline?: string;
  dateLabel: string;
  isoDate?: string;
  timeLabel: string;
  venueHall: string;
  dressCode: string;
  dressSwatches: WeddingDressSwatch[];
  imageUrl?: string;
}

export interface WeddingInviteGalleryPhoto {
  id: string;
  url: string;
  caption?: string;
}

export type WeddingHeroMediaType = 'image' | 'video';

export interface WeddingHeroSlide {
  id: string;
  url: string;
  mediaType: WeddingHeroMediaType;
  caption?: string;
  posterUrl?: string;
  /** Optional explicit ambient palette target; if omitted, images auto-sample via offscreen canvas */
  ambientThemeId?: WeddingInviteThemeId | 'auto';
}

export interface WeddingLovingMemorySection {
  enabled: boolean;
  heading?: string;
  subheading?: string;
  eldersText: string;
}

export interface WeddingFamilyWelcomeSection {
  enabled: boolean;
  heading?: string;
  groomSideLabel?: string;
  groomSideRelatives: string;
  brideSideLabel?: string;
  brideSideRelatives: string;
}

export interface WeddingBalManuharSection {
  enabled: boolean;
  heading?: string;
  kidsNames: string;
  quote: string;
}

export interface WeddingInviteDoc {
  slug: string;
  coupleTitle: string;
  brideName: string;
  groomName: string;
  monogram: string;
  familyLine: string;
  storyHeadline: string;
  storyBody: string;
  weddingDateDisplay: string;
  weddingDayOfWeek: string;
  muhuratTimeDisplay: string;
  weddingIsoStart: string; // e.g. '2026-11-28T18:30:00+05:30'
  weddingIsoEnd: string;   // e.g. '2026-11-28T23:30:00+05:30'
  venueName: string;
  venueAddress: string;
  googleMapsUrl: string;
  hashtag?: string;
  themeId: WeddingInviteThemeId;
  coverPhotoUrl: string;
  heroMedia?: WeddingHeroSlide[];
  galleryPhotos: WeddingInviteGalleryPhoto[];
  functions: WeddingInviteFunction[];
  inLovingMemory?: WeddingLovingMemorySection;
  familyWelcome?: WeddingFamilyWelcomeSection;
  balManuhar?: WeddingBalManuharSection;
  rsvpDeadlineLabel?: string;
  contactLine?: string;
  published: boolean;
  status?: 'published' | 'draft';
  updatedAtIso: string;
  createdAtIso: string;
}

export type RsvpAttendanceStatus = 'yes' | 'maybe' | 'no';

export interface WeddingInviteRsvpDoc {
  id: string;
  inviteSlug: string;
  guestName: string;
  phone: string;
  attending: RsvpAttendanceStatus;
  guestCount: number;
  dietaryPref: string;
  message?: string;
  createdAtIso: string;
}

export interface CalendarEventInput {
  title: string;
  description: string;
  location: string;
  startIso: string;
  endIso: string;
}
