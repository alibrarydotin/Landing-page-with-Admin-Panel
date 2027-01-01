import { StorefrontRoute } from './storefront';

export type FacilityIconKey =
  | 'ice-cream'
  | 'sparkles'
  | 'utensils'
  | 'cake'
  | 'crown'
  | 'shopping-bag'
  | 'ticket'
  | 'gift'
  | 'award'
  | 'heart'
  | 'shield'
  | 'clock';

export interface CompanyTrustStat {
  id: string;
  value: string;
  label: string;
  sublabel?: string;
}

export interface CompanyFacilityCard {
  id: string;
  title: string;
  kicker: string;
  description: string;
  icon: FacilityIconKey;
  targetRoute: StorefrontRoute | 'brochures';
  ctaLabel: string;
  imageUrl?: string;
  visible: boolean;
  sortOrder: number;
}

export interface CompanyLeaderCard {
  id: string;
  name: string;
  roleTitle: string;
  badgeTag: string;
  category: 'director' | 'vip' | 'patron';
  bio: string;
  quote?: string;
  photoUrl?: string;
  visible: boolean;
  sortOrder: number;
}

export interface JobOpeningDoc {
  id: string;
  title: string;
  department: string;
  location: string;
  employmentType: string;
  shiftTiming: string;
  salaryRange: string;
  skills: string[];
  summary: string;
  active: boolean;
  sortOrder: number;
  createdAtIso?: string;
}

export interface CompanyProfileDoc {
  heroEyebrow: string;
  heroHeadline: string;
  heroTagline: string;
  heroBannerUrl: string;
  storyTitle: string;
  storyBody: string;
  storyHighlightQuote: string;
  flagshipAddress: string;
  whatsappNumber: string;
  hiringEmail: string;
  careersEnabled: boolean;
  careersHeadline: string;
  careersSubheadline: string;
  trustStats: CompanyTrustStat[];
  facilities: CompanyFacilityCard[];
  leaders: CompanyLeaderCard[];
  jobs: JobOpeningDoc[];
  updatedAtIso?: string;
  updatedBy?: string;
}

export type JobApplicationStatus =
  | 'New'
  | 'Shortlisted'
  | 'Interview Scheduled'
  | 'Hired'
  | 'Rejected';

export interface JobApplicationDoc {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  roleId?: string;
  roleTitle: string;
  experience: string;
  city: string;
  coverNote?: string;
  resumeUrl?: string;
  resumeFileName?: string;
  resumeMimeType?: string;
  status: JobApplicationStatus;
  adminNotes?: string;
  createdAtIso: string;
  updatedAtIso: string;
}
