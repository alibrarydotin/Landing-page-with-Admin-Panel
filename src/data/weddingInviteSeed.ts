import {
  WeddingFeastMenuCategory,
  WeddingInviteDoc,
  WeddingInviteThemeId,
  WeddingInviteThemePreset,
} from '../types/weddingInvite';
import heroCoupleImg from '../assets/images/wedding_invite_couple_hero_1798538486422.jpg';
import haldiMehendiImg from '../assets/images/wedding_invite_haldi_mehendi_1798538485736.jpg';
import sangeetReceptionImg from '../assets/images/wedding_invite_sangeet_reception_1798538485971.jpg';
import galleryWalkImg from '../assets/images/wedding_invite_gallery_two_1798538487044.jpg';

export const DEMO_WEDDING_INVITE_SLUG = 'aarav-ananya-royal-wedding';

export const WEDDING_INVITE_THEMES: Record<WeddingInviteThemeId, WeddingInviteThemePreset> = {
  'royal-berry': {
    id: 'royal-berry',
    label: 'Royal Berry & Champagne',
    description: 'Signature One More Scoop velvet berry paired with warm champagne gold and ivory.',
    coverBg: '#6B1A30',
    coverBgDeep: '#2A0B14',
    accent: '#DFBA77',
    accentSoft: '#F3DFB4',
    surface: '#FBF5EC',
    surfaceAlt: '#F3E8D8',
    ink: '#24120C',
    inkMuted: '#6A5248',
    swatchHex: '#6B1A30',
  },
  'marigold-gold': {
    id: 'marigold-gold',
    label: 'Marigold Gold & Saffron',
    description: 'Sunlit Haldi marigold warmth paired with burnished temple gold and warm cream silk.',
    coverBg: '#8A4E0B',
    coverBgDeep: '#331A03',
    accent: '#E8B342',
    accentSoft: '#FAE6B2',
    surface: '#FCF6EA',
    surfaceAlt: '#F4E5C8',
    ink: '#2C1B08',
    inkMuted: '#735634',
    swatchHex: '#B66A14',
  },
  'ivory-emerald': {
    id: 'ivory-emerald',
    label: 'Emerald Mehendi & Gold',
    description: 'Regal forest emerald silk with antique brass accents and warm parchment ivory.',
    coverBg: '#163B2F',
    coverBgDeep: '#0B1E18',
    accent: '#DEC07C',
    accentSoft: '#F2E3BE',
    surface: '#FAF6EE',
    surfaceAlt: '#ECE7D9',
    ink: '#17231E',
    inkMuted: '#4C5E56',
    swatchHex: '#163B2F',
  },
  'midnight-champagne': {
    id: 'midnight-champagne',
    label: 'Midnight Sangeet & Gold',
    description: 'Starlit evening gala palette with deep indigo velvet and luminous gold leaf.',
    coverBg: '#182442',
    coverBgDeep: '#0B1224',
    accent: '#E2C382',
    accentSoft: '#F5E4BF',
    surface: '#F7F4EE',
    surfaceAlt: '#EAE5DB',
    ink: '#171C2A',
    inkMuted: '#535A6E',
    swatchHex: '#182442',
  },
  'rose-velvet': {
    id: 'rose-velvet',
    label: 'Dusty Rose & Sandstone',
    description: 'Soft heritage blush velvet inspired by palace sunsets and champagne silk.',
    coverBg: '#7A3E48',
    coverBgDeep: '#35171D',
    accent: '#E5C691',
    accentSoft: '#F6E6CA',
    surface: '#FCF6F1',
    surfaceAlt: '#F3E5DC',
    ink: '#2E1A1D',
    inkMuted: '#72555A',
    swatchHex: '#7A3E48',
  },
};

export const BAL_MANUHAR_PRESET_QUOTES: string[] = [
  'Mele Chachu ki shadi me jalul jalul se aana!',
  'Meli Bua / Didi ki shadi me sabko aana hai, warna main katti ho jaunga!',
  'Mithai, dhol aur dance ready hai — aap jaldi se aake humein blessing dena!',
  'Chhote haathon se pyara sa nyota — please come and party with us!',
];

export const DEFAULT_ROYAL_FEAST_MENU: WeddingFeastMenuCategory[] = [
  {
    id: 'welcome-drinks',
    title: 'Welcome Drinks & Mocktails',
    subtitle: 'Chilled artisanal coolers served upon arrival',
    items: [
      { id: 'wd-1', name: 'Shahi Kesar Badam Thandai', description: 'Slow-infused saffron, roasted almond & green cardamom milk', dietary: 'Pure Veg' },
      { id: 'wd-2', name: 'Rose Petal & Lychee Fizz', description: 'Damask rose elixir topped with crisp sparkling botanical soda', dietary: 'Jain' },
      { id: 'wd-3', name: 'Spiced Kokum & Mint Cooler', description: 'Coastal tang brightened with fresh crushed pudina leaves', dietary: 'Vegan' },
      { id: 'wd-4', name: 'Smoked Cold Brew Tonic', description: 'Single-origin espresso misted over citrus tonic & rosemary', dietary: 'Vegan' },
    ],
  },
  {
    id: 'chaat-starters',
    title: 'Live Chaat & Starters',
    subtitle: 'Crisp street classics & charcoal-seared small plates',
    items: [
      { id: 'cs-1', name: 'Banarasi Tamatar Chaat', description: 'Earthen-pot spiced tomatoes finished with desi ghee & sev', dietary: 'Pure Veg' },
      { id: 'cs-2', name: 'Palak Patta Chaat', description: 'Lacy crispy spinach leaves, sweet yogurt & pomegranate jewels', dietary: 'Jain' },
      { id: 'cs-3', name: 'Paneer Malai Tikka', description: 'Charcoal-grilled cottage cheese marinated in cashew cream', dietary: 'Jain' },
      { id: 'cs-4', name: 'Truffle Dahi Ke Kebab', description: 'Melt-in-mouth spiced hung-curd medallions with mint chutney', dietary: 'Pure Veg' },
    ],
  },
  {
    id: 'royal-mains',
    title: 'Royal Main Course',
    subtitle: 'Heirloom Awadhi & North Indian wedding dastarkhwan',
    items: [
      { id: 'rm-1', name: 'Dal One More Scoop (24-Hr Slow Simmer)', description: 'Black lentils finished overnight with white butter & cream', dietary: 'Pure Veg' },
      { id: 'rm-2', name: 'Awadhi Paneer Lababdar', description: 'Velvety roasted tomato gravy studded with saffron & melon seeds', dietary: 'Jain' },
      { id: 'rm-3', name: 'Subz Dum Pukht Biryani', description: 'Aged basmati layered with caramelized mint, rose water & saffron', dietary: 'Pure Veg' },
      { id: 'rm-4', name: 'Assorted Tandoori Breads', description: 'Butter naan, laccha paratha, garlic kulcha & saffron sheermal', dietary: 'Jain' },
    ],
  },
  {
    id: 'gelato-desserts',
    title: 'Artisanal Gelato & Live Desserts',
    subtitle: 'Signature handcrafted sweet finale by One More Scoop',
    items: [
      { id: 'gd-1', name: 'Belgian Dark Chocolate & Sea Salt Gelato', description: 'Churned fresh in small batches — live scoop station', dietary: 'Eggless' },
      { id: 'gd-2', name: 'Saffron Pistachio Kulfi Gelato', description: 'Slow-reduced malai spun with Kashmiri kesar & Iranian pista', dietary: 'Jain' },
      { id: 'gd-3', name: 'Royal Berry Compote Cheesecake Jars', description: 'Silky eggless cream cheese layered with wild berry reduction', dietary: 'Eggless' },
      { id: 'gd-4', name: 'Warm Moong Dal Halwa & Gulab Jamun', description: 'Served live in brass chafers topped with roasted pistachio slivers', dietary: 'Pure Veg' },
    ],
  },
];

export const DEMO_WEDDING_INVITE: WeddingInviteDoc = {
  slug: DEMO_WEDDING_INVITE_SLUG,
  coupleTitle: 'Aarav & Ananya',
  brideName: 'Ananya',
  groomName: 'Aarav',
  monogram: 'A & A',
  familyLine: 'Together with the Singhania & Kapoor Families',
  spiritualEmblem: 'ganesha',
  storyHeadline: 'Two Stories, One Timeless Celebration',
  storyBody:
    'With the blessings of our elders and joyful hearts, we invite you to celebrate three luminous days of marigold mornings, Sufi twilight melodies, sacred vows under the sandstone arches, and a grand candlelit feast.',
  weddingDateDisplay: '28 November 2026',
  weddingDayOfWeek: 'Saturday',
  muhuratTimeDisplay: 'Shubh Muhurat · 6:30 PM onwards',
  weddingIsoStart: '2026-11-28T18:30:00+05:30',
  weddingIsoEnd: '2026-11-28T23:30:00+05:30',
  venueName: 'The Heritage Palace Grounds, Renukoot',
  venueAddress: 'Shakti Nagar Highway, Near Rihand Lakefront, Renukoot, Uttar Pradesh 231217',
  googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=Renukoot+Uttar+Pradesh+231217',
  hashtag: '#AaravKiAnanya',
  themeId: 'royal-berry',
  coverPhotoUrl: heroCoupleImg,
  heroMedia: [
    {
      id: 'hm-1',
      url: heroCoupleImg,
      mediaType: 'image',
      caption: 'Golden Hour at the Royal Courtyard',
      ambientThemeId: 'royal-berry',
    },
    {
      id: 'hm-2',
      url: haldiMehendiImg,
      mediaType: 'image',
      caption: 'Marigold Mornings & Henna Whispers',
      ambientThemeId: 'marigold-gold',
    },
    {
      id: 'hm-3',
      url: galleryWalkImg,
      mediaType: 'image',
      caption: 'Emerald Gardens & Sacred Vows',
      ambientThemeId: 'ivory-emerald',
    },
    {
      id: 'hm-4',
      url: sangeetReceptionImg,
      mediaType: 'image',
      caption: 'Starlit Sangeet & Royal Reception',
      ambientThemeId: 'midnight-champagne',
    },
  ],
  galleryPhotos: [
    {
      id: 'g-1',
      url: heroCoupleImg,
      caption: 'Golden hour at the sandstone courtyard',
    },
    {
      id: 'g-2',
      url: galleryWalkImg,
      caption: 'Walking into forever beneath the arches',
    },
    {
      id: 'g-3',
      url: haldiMehendiImg,
      caption: 'Marigold mornings & brass urli blooms',
    },
    {
      id: 'g-4',
      url: sangeetReceptionImg,
      caption: 'Twilight fairy lights for the grand gala',
    },
  ],
  functions: [
    {
      id: 'fn-haldi',
      name: 'Haldi',
      tagline: 'Sunlit Marigolds & Laughter',
      dateLabel: 'Friday, 27 Nov 2026',
      isoDate: '2026-11-27',
      timeLabel: '10:30 AM – 1:00 PM',
      venueHall: 'Darbar Poolside Courtyard',
      dressCode: 'Sunshine Yellows & Ivory Linens',
      dressSwatches: [
        { name: 'Marigold', hex: '#E5A323' },
        { name: 'Turmeric', hex: '#F3C853' },
        { name: 'Ivory', hex: '#F7F1E3' },
      ],
      imageUrl: haldiMehendiImg,
    },
    {
      id: 'fn-mehendi',
      name: 'Mehendi',
      tagline: 'Henna, Jasmine & Folk Songs',
      dateLabel: 'Friday, 27 Nov 2026',
      isoDate: '2026-11-27',
      timeLabel: '3:00 PM – 6:00 PM',
      venueHall: 'The Garden Verandah',
      dressCode: 'Pastel Greens, Florals & Mustard',
      dressSwatches: [
        { name: 'Emerald', hex: '#1F6349' },
        { name: 'Sage', hex: '#88A68B' },
        { name: 'Blush', hex: '#E7B9B0' },
      ],
      imageUrl: haldiMehendiImg,
    },
    {
      id: 'fn-sangeet',
      name: 'Sangeet',
      tagline: 'Starlight, Cocktails & Dance',
      dateLabel: 'Friday, 27 Nov 2026',
      isoDate: '2026-11-27',
      timeLabel: '7:30 PM onwards',
      venueHall: 'Crystal Mirror Pavilion',
      dressCode: 'Indo-Western Glamour & Metallic Gold',
      dressSwatches: [
        { name: 'Midnight', hex: '#1D2744' },
        { name: 'Champagne', hex: '#DFBA77' },
        { name: 'Berry', hex: '#7A1F38' },
      ],
      imageUrl: sangeetReceptionImg,
    },
    {
      id: 'fn-wedding',
      name: 'Wedding',
      tagline: 'Baraat, Varmala & Sacred Pheras',
      dateLabel: 'Saturday, 28 Nov 2026',
      isoDate: '2026-11-28',
      timeLabel: '6:30 PM Muhurat',
      venueHall: 'Royal Sandstone Mandap Lawn',
      dressCode: 'Royal Traditional · Ivory, Berry & Gold',
      dressSwatches: [
        { name: 'Royal Berry', hex: '#6B1A30' },
        { name: 'Ivory Silk', hex: '#F6EFE2' },
        { name: 'Antique Gold', hex: '#C99E52' },
      ],
      imageUrl: heroCoupleImg,
    },
    {
      id: 'fn-reception',
      name: 'Reception',
      tagline: 'Candlelit Toast & Grand Feast',
      dateLabel: 'Sunday, 29 Nov 2026',
      isoDate: '2026-11-29',
      timeLabel: '7:30 PM onwards',
      venueHall: 'Imperial Banquet Ballroom',
      dressCode: 'Black Tie Heritage & Velvet Formals',
      dressSwatches: [
        { name: 'Espresso', hex: '#2B1B15' },
        { name: 'Rosewood', hex: '#7E3D4B' },
        { name: 'Gold Leaf', hex: '#DFBA77' },
      ],
      imageUrl: sangeetReceptionImg,
    },
  ],
  inLovingMemory: {
    enabled: true,
    heading: 'In Loving Memory',
    subheading: 'With Eternal Blessings From Above',
    eldersText:
      'Late Shri Harishankar Singhania & Late Smt. Kamla Devi\nLate Shri Virendra Kapoor & Late Smt. Shanti Kapoor',
  },
  familyWelcome: {
    enabled: true,
    heading: 'Warm Family Welcome',
    groomSideLabel: "Groom's Family & Special Relatives",
    groomSideRelatives:
      'Shri Rajesh & Smt. Sunita Singhania\nTauji-Taiji: Shri Ashok & Smt. Rekha Singhania\nChacha-Chachi: Shri Vivek & Smt. Kavita Singhania\nMama-Mami: Shri Deepak & Smt. Anju Agarwal',
    brideSideLabel: "Bride's Family & Special Relatives",
    brideSideRelatives:
      'Shri Manoj & Smt. Poonam Kapoor\nChacha-Chachi: Shri Sanjay & Smt. Meenakshi Kapoor\nBua-Fufaji: Dr. Anil & Smt. Seema Malhotra\nBhaiya-Bhabhi: Rohan & Priya Kapoor',
  },
  balManuhar: {
    enabled: true,
    heading: 'Little Hearts Invite',
    kidsNames: 'Aarav, Myra, Riddhi & Kabir',
    quote: BAL_MANUHAR_PRESET_QUOTES[0],
  },
  feastMenu: DEFAULT_ROYAL_FEAST_MENU,
  rsvpDeadlineLabel: 'Kindly confirm by 10 November 2026',
  contactLine: 'Concierge & Hospitality Desk · +91 98390 00000',
  published: true,
  createdAtIso: '2026-12-01T10:00:00.000Z',
  updatedAtIso: '2026-12-01T10:00:00.000Z',
};

export function resolveInviteTheme(themeId?: WeddingInviteThemeId): WeddingInviteThemePreset {
  if (themeId && WEDDING_INVITE_THEMES[themeId]) {
    return WEDDING_INVITE_THEMES[themeId];
  }
  return WEDDING_INVITE_THEMES['royal-berry'];
}

const BUNDLED_INVITE_ASSET_MAP: Record<string, string> = {
  'asset:wedding-couple-hero': heroCoupleImg,
  'asset:wedding-haldi-mehendi': haldiMehendiImg,
  'asset:wedding-sangeet-reception': sangeetReceptionImg,
  'asset:wedding-gallery-walk': galleryWalkImg,
};

const BUNDLED_FILENAME_MAP: Array<[string, string]> = [
  ['wedding_invite_couple_hero_1798538486422', heroCoupleImg],
  ['wedding_invite_haldi_mehendi_1798538485736', haldiMehendiImg],
  ['wedding_invite_sangeet_reception_1798538485971', sangeetReceptionImg],
  ['wedding_invite_gallery_two_1798538487044', galleryWalkImg],
];

/**
 * Resolves any invite image URL safely:
 * - Decodes lightweight `asset:...` cloud tokens to static ES module imports.
 * - Remaps any stale raw `/src/assets/images/...` string to its bundled import.
 * - Leaves valid https:// / http:// / data: / /assets/ URLs intact.
 */
export function resolveSafeInviteImageUrl(rawUrl?: string | null, fallbackToken?: keyof typeof BUNDLED_INVITE_ASSET_MAP): string {
  const trimmed = (rawUrl || '').trim();
  const fallback = fallbackToken ? BUNDLED_INVITE_ASSET_MAP[fallbackToken] : heroCoupleImg;
  if (!trimmed) return fallback;

  if (BUNDLED_INVITE_ASSET_MAP[trimmed]) {
    return BUNDLED_INVITE_ASSET_MAP[trimmed];
  }

  // Never let raw /src/assets/... paths hit the browser network (causes 403/404 in preview/prod)
  if (trimmed.includes('/src/assets/')) {
    for (const [needle, bundled] of BUNDLED_FILENAME_MAP) {
      if (trimmed.includes(needle)) return bundled;
    }
    return fallback;
  }

  return trimmed;
}

/** Converts bundled ES asset URLs (which can be long data URIs in singlefile builds or relative paths) into tiny cloud-safe tokens. */
export function encodeInviteImageForCloud(rawUrl?: string | null): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  if (BUNDLED_INVITE_ASSET_MAP[trimmed]) return trimmed;

  for (const [token, bundledUrl] of Object.entries(BUNDLED_INVITE_ASSET_MAP)) {
    if (trimmed === bundledUrl) return token;
  }
  for (const [needle, bundledUrl] of BUNDLED_FILENAME_MAP) {
    if (trimmed.includes(needle)) {
      const matched = Object.entries(BUNDLED_INVITE_ASSET_MAP).find(([, url]) => url === bundledUrl);
      if (matched) return matched[0];
    }
  }
  // Avoid storing oversized base64 images directly inside Firestore documents
  if (trimmed.startsWith('data:image/') && trimmed.length > 20_000) {
    return '';
  }
  return trimmed;
}

export function encodeInviteForCloud(invite: WeddingInviteDoc): WeddingInviteDoc {
  return {
    ...invite,
    coverPhotoUrl: encodeInviteImageForCloud(invite.coverPhotoUrl) || 'asset:wedding-couple-hero',
    heroMedia: (invite.heroMedia || [])
      .map((slide) => ({
        ...slide,
        url: slide.mediaType === 'video' ? slide.url.trim() : encodeInviteImageForCloud(slide.url),
        posterUrl: slide.posterUrl ? encodeInviteImageForCloud(slide.posterUrl) : '',
      }))
      .filter((s) => Boolean(s.url)),
    galleryPhotos: (invite.galleryPhotos || []).map((p) => ({
      ...p,
      url: encodeInviteImageForCloud(p.url),
    })).filter((p) => Boolean(p.url)),
    functions: (invite.functions || []).map((fn) => ({
      ...fn,
      imageUrl: encodeInviteImageForCloud(fn.imageUrl),
    })),
  };
}

export function decodeInviteFromCloud(invite: WeddingInviteDoc): WeddingInviteDoc {
  return {
    ...invite,
    published: invite.published ?? invite.status === 'published',
    status: invite.status || (invite.published ? 'published' : 'draft'),
    coverPhotoUrl: resolveSafeInviteImageUrl(invite.coverPhotoUrl, 'asset:wedding-couple-hero'),
    heroMedia: (invite.heroMedia || []).map((slide, idx) => ({
      ...slide,
      url:
        slide.mediaType === 'video'
          ? (slide.url || '').trim()
          : resolveSafeInviteImageUrl(
              slide.url,
              idx % 3 === 1
                ? 'asset:wedding-haldi-mehendi'
                : idx % 3 === 2
                ? 'asset:wedding-sangeet-reception'
                : 'asset:wedding-couple-hero'
            ),
      posterUrl: slide.posterUrl ? resolveSafeInviteImageUrl(slide.posterUrl) : undefined,
    })),
    galleryPhotos: (invite.galleryPhotos || []).map((p, idx) => ({
      ...p,
      url: resolveSafeInviteImageUrl(
        p.url,
        idx % 2 === 0 ? 'asset:wedding-couple-hero' : 'asset:wedding-gallery-walk'
      ),
    })),
    functions: (invite.functions || []).map((fn) => ({
      ...fn,
      imageUrl: fn.imageUrl ? resolveSafeInviteImageUrl(fn.imageUrl) : '',
    })),
  };
}
