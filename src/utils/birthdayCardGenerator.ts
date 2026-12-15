export interface BirthdayCardTheme {
  id: string;
  name: string;
  shortLabel: string;
  tagline: string;
  isLight: boolean;
  bgStart: string;
  bgMid: string;
  bgEnd: string;
  glowColor: string;
  foilLight: string;
  foilMid: string;
  foilDark: string;
  accent: string;
  secondary: string;
  textColor: string;
  subTextColor: string;
  voucherFill: string;
  swatchBg: string;
  swatchAccent: string;
}

export const BIRTHDAY_CARD_THEMES: BirthdayCardTheme[] = [
  {
    id: 'obsidian-gold',
    name: 'Obsidian Cacao & 24K Gold',
    shortLabel: '24K Gold',
    tagline: 'Velvet espresso foil',
    isLight: false,
    bgStart: '#1A0B05',
    bgMid: '#361609',
    bgEnd: '#110602',
    glowColor: 'rgba(246, 198, 108, 0.24)',
    foilLight: '#FFF2C2',
    foilMid: '#E3B45A',
    foilDark: '#A37224',
    accent: '#F0C46C',
    secondary: '#F8DFC8',
    textColor: '#FFF9F2',
    subTextColor: '#EBD5BE',
    voucherFill: 'rgba(255, 232, 185, 0.08)',
    swatchBg: '#261006',
    swatchAccent: '#E8BC66',
  },
  {
    id: 'royal-berry',
    name: 'Royal Berry Velvet & Rose Gold',
    shortLabel: 'Rose Velvet',
    tagline: 'Imperial wine & blush',
    isLight: false,
    bgStart: '#2C0714',
    bgMid: '#5A122A',
    bgEnd: '#1D040D',
    glowColor: 'rgba(244, 178, 195, 0.24)',
    foilLight: '#FFE9EE',
    foilMid: '#E7A6B5',
    foilDark: '#B36779',
    accent: '#F3B8C6',
    secondary: '#FFE2E8',
    textColor: '#FFF8FA',
    subTextColor: '#F0CCD6',
    voucherFill: 'rgba(255, 215, 226, 0.09)',
    swatchBg: '#4A0F23',
    swatchAccent: '#F0B2C1',
  },
  {
    id: 'porcelain-gold',
    name: 'Porcelain Ivory & Champagne Gold',
    shortLabel: 'Porcelain',
    tagline: 'Pressed cotton stationery',
    isLight: true,
    bgStart: '#FFFDF9',
    bgMid: '#F8EFE3',
    bgEnd: '#EFE0CC',
    glowColor: 'rgba(205, 155, 67, 0.16)',
    foilLight: '#DFB25B',
    foilMid: '#B6832D',
    foilDark: '#7C5414',
    accent: '#9E6E21',
    secondary: '#6B3418',
    textColor: '#291105',
    subTextColor: '#5B3B28',
    voucherFill: 'rgba(182, 131, 45, 0.08)',
    swatchBg: '#F9F1E6',
    swatchAccent: '#B6832D',
  },
  {
    id: 'midnight-sapphire',
    name: 'Midnight Sapphire & Starlight',
    shortLabel: 'Sapphire',
    tagline: 'Celestial evening soirée',
    isLight: false,
    bgStart: '#081024',
    bgMid: '#15284E',
    bgEnd: '#050916',
    glowColor: 'rgba(248, 212, 124, 0.22)',
    foilLight: '#FFF3C4',
    foilMid: '#E4B754',
    foilDark: '#9D721E',
    accent: '#F5CD70',
    secondary: '#DCE8FF',
    textColor: '#F9FBFF',
    subTextColor: '#CDD8EB',
    voucherFill: 'rgba(245, 205, 112, 0.08)',
    swatchBg: '#0E1C3A',
    swatchAccent: '#F0C768',
  },
  {
    id: 'emerald-brass',
    name: 'Imperial Emerald & Gilded Brass',
    shortLabel: 'Emerald',
    tagline: 'Botanical couture gold',
    isLight: false,
    bgStart: '#071F16',
    bgMid: '#123D2D',
    bgEnd: '#05150F',
    glowColor: 'rgba(236, 200, 120, 0.22)',
    foilLight: '#FAF0C8',
    foilMid: '#D8AD56',
    foilDark: '#956D20',
    accent: '#EAC371',
    secondary: '#D9EFE4',
    textColor: '#FAF8F0',
    subTextColor: '#CFE2D7',
    voucherFill: 'rgba(234, 195, 113, 0.08)',
    swatchBg: '#0D2F22',
    swatchAccent: '#E2BA68',
  },
  {
    id: 'saffron-velvet',
    name: 'Royal Saffron & Temple Gold',
    shortLabel: 'Saffron',
    tagline: 'Festive heritage glow',
    isLight: false,
    bgStart: '#361205',
    bgMid: '#6A270B',
    bgEnd: '#230A02',
    glowColor: 'rgba(255, 206, 108, 0.26)',
    foilLight: '#FFF1B8',
    foilMid: '#F0B646',
    foilDark: '#B37416',
    accent: '#F9C963',
    secondary: '#FFE7C4',
    textColor: '#FFF9F0',
    subTextColor: '#F5D6B5',
    voucherFill: 'rgba(255, 214, 126, 0.09)',
    swatchBg: '#521D08',
    swatchAccent: '#F7C459',
  },
];

const GREETING_EYEBROWS = [
  'Happy Birthday',
  'Warmest Birthday Wishes',
  'A Royal Birthday Celebration',
  'Celebrating You Today',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function createFoilGradient(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  theme: BirthdayCardTheme
): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, theme.foilDark);
  g.addColorStop(0.28, theme.foilLight);
  g.addColorStop(0.54, theme.foilMid);
  g.addColorStop(0.78, theme.foilLight);
  g.addColorStop(1, theme.foilDark);
  return g;
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  fill: string | CanvasGradient,
  alpha: number
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  ctx.quadraticCurveTo(cx + innerR * 0.4, cy - innerR * 0.4, cx + outerR, cy);
  ctx.quadraticCurveTo(cx + innerR * 0.4, cy + innerR * 0.4, cx, cy + outerR);
  ctx.quadraticCurveTo(cx - innerR * 0.4, cy + innerR * 0.4, cx - outerR, cy);
  ctx.quadraticCurveTo(cx - innerR * 0.4, cy - innerR * 0.4, cx, cy - outerR);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill: string | CanvasGradient
) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.lineTo(cx + rx, cy);
  ctx.lineTo(cx, cy + ry);
  ctx.lineTo(cx - rx, cy);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/**
 * Draws an ornate mirrored Art-Deco / Royal Lotus filigree flourish into one corner.
 */
function drawCornerFiligree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  flipX: 1 | -1,
  flipY: 1 | -1,
  foil: CanvasGradient,
  theme: BirthdayCardTheme
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flipX, flipY);

  ctx.strokeStyle = foil;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Primary corner L-bracket with stepped luxury bevel
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, 72);
  ctx.lineTo(0, 14);
  ctx.quadraticCurveTo(0, 0, 14, 0);
  ctx.lineTo(72, 0);
  ctx.stroke();

  // Inner curved botanical scroll petals
  ctx.lineWidth = 1.6;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(10, 52);
  ctx.bezierCurveTo(10, 22, 22, 10, 52, 10);
  ctx.stroke();

  // Delicate inner flourish curls
  ctx.lineWidth = 1.3;
  ctx.globalAlpha = 0.72;
  ctx.beginPath();
  ctx.moveTo(14, 34);
  ctx.quadraticCurveTo(26, 26, 34, 14);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(22, 22);
  ctx.quadraticCurveTo(36, 28, 44, 20);
  ctx.moveTo(22, 22);
  ctx.quadraticCurveTo(28, 36, 20, 44);
  ctx.stroke();

  // Corner jewel diamond + flanking pearl dots
  ctx.globalAlpha = 0.95;
  drawDiamond(ctx, 18, 18, 5.5, 5.5, foil);

  ctx.fillStyle = theme.foilLight;
  [
    [76, 0, 2.3],
    [0, 76, 2.3],
    [32, 32, 2],
    [56, 10, 1.8],
    [10, 56, 1.8],
  ].forEach(([px, py, pr]) => {
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.restore();
}

/**
 * Draws the sculpted luxury invitation frame with concave scalloped corners.
 */
function drawCoutureFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  theme: BirthdayCardTheme
) {
  const foil = createFoilGradient(ctx, 40, 40, width - 40, height - 40, theme);

  // Outer fine border
  ctx.save();
  ctx.strokeStyle = foil;
  ctx.lineWidth = 2;
  ctx.globalAlpha = theme.isLight ? 0.65 : 0.58;
  ctx.strokeRect(32, 32, width - 64, height - 64);

  // Inner architectural frame with inverted quarter-circle scalloped corners
  const pad = 48;
  const notch = 26;
  const l = pad;
  const r = width - pad;
  const t = pad;
  const b = height - pad;

  ctx.lineWidth = 1.35;
  ctx.globalAlpha = theme.isLight ? 0.52 : 0.45;
  ctx.beginPath();
  ctx.moveTo(l + notch, t);
  ctx.lineTo(r - notch, t);
  ctx.arc(r, t, notch, Math.PI, Math.PI * 0.5, true);
  ctx.lineTo(r, b - notch);
  ctx.arc(r, b, notch, Math.PI * 1.5, Math.PI, true);
  ctx.lineTo(l + notch, b);
  ctx.arc(l, b, notch, 0, Math.PI * 1.5, true);
  ctx.lineTo(l, t + notch);
  ctx.arc(l, t, notch, Math.PI * 0.5, 0, true);
  ctx.closePath();
  ctx.stroke();

  // Subtle decorative top arch canopy framing the crest
  ctx.beginPath();
  ctx.globalAlpha = theme.isLight ? 0.22 : 0.2;
  ctx.lineWidth = 1.25;
  ctx.ellipse(width / 2, 232, 230, 128, 0, Math.PI * 1.13, Math.PI * 1.87);
  ctx.stroke();
  ctx.restore();

  // Four mirrored royal corner filigree flourishes
  drawCornerFiligree(ctx, 52, 52, 1, 1, foil, theme);
  drawCornerFiligree(ctx, width - 52, 52, -1, 1, foil, theme);
  drawCornerFiligree(ctx, 52, height - 52, 1, -1, foil, theme);
  drawCornerFiligree(ctx, width - 52, height - 52, -1, -1, foil, theme);
}

/**
 * Draws a sculpted luxury VIP privilege ticket with left/right semi-circular notches.
 */
function traceTicketPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  notchR: number
) {
  const midY = y + h / 2;
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, midY - notchR);
  ctx.arc(x + w, midY, notchR, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, midY + notchR);
  ctx.arc(x, midY, notchR, Math.PI / 2, -Math.PI / 2, true);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Draws a bespoke miniature royal crown above the guest monogram seal.
 */
function drawMiniCrown(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  foil: CanvasGradient
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = foil;
  ctx.strokeStyle = foil;
  ctx.lineWidth = 1.4;

  ctx.beginPath();
  ctx.moveTo(-16, 6);
  ctx.lineTo(-19, -8);
  ctx.lineTo(-8, -1);
  ctx.lineTo(0, -13);
  ctx.lineTo(8, -1);
  ctx.lineTo(19, -8);
  ctx.lineTo(16, 6);
  ctx.closePath();
  ctx.fill();

  // Base crown band
  ctx.fillRect(-16, 8.5, 32, 3);

  // Three tiny crown pearls
  [
    [-19, -11, 2],
    [0, -16.5, 2.4],
    [19, -11, 2],
  ].forEach(([px, py, pr]) => {
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.restore();
}

function drawBirthdayCardToCanvas(params: {
  customerName: string;
  quote: string;
  offerCode: string;
  offerText: string;
  storeName: string;
  theme: BirthdayCardTheme;
  seedOffset: number;
  avatarImage?: HTMLImageElement | null;
}): { dataUrl: string; eyebrow: string } {
  const {
    customerName,
    quote,
    offerCode,
    offerText,
    storeName,
    theme,
    seedOffset,
    avatarImage,
  } = params;

  const width = 1400;
  const height = 940;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const eyebrow = GREETING_EYEBROWS[Math.abs(seedOffset) % GREETING_EYEBROWS.length];

  if (!ctx) {
    return { dataUrl: '', eyebrow };
  }

  // 1. Rich multi-stop velvet / fine-paper canvas backdrop
  const baseGrad = ctx.createLinearGradient(0, 0, width, height);
  baseGrad.addColorStop(0, theme.bgStart);
  baseGrad.addColorStop(0.52, theme.bgMid);
  baseGrad.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  // Ambient upper-center chandelier spotlight
  const spotGrad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.34,
    30,
    width * 0.5,
    height * 0.42,
    width * 0.54
  );
  spotGrad.addColorStop(0, theme.glowColor);
  spotGrad.addColorStop(0.55, 'rgba(0,0,0,0)');
  ctx.fillStyle = spotGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle corner vignette for dramatic luxury depth
  if (!theme.isLight) {
    const vig = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      width * 0.25,
      width * 0.5,
      height * 0.5,
      width * 0.65
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.44)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  // Ultra-fine diagonal silk / linen paper grain lines
  ctx.save();
  ctx.strokeStyle = theme.isLight ? 'rgba(90, 56, 28, 0.03)' : 'rgba(255, 240, 200, 0.028)';
  ctx.lineWidth = 1;
  for (let d = -height; d < width + height; d += 26) {
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + height, height);
    ctx.stroke();
  }
  ctx.restore();

  // 2. Deterministic luminous bokeh orbs & 4-point celestial star glints (strictly framing the perimeter)
  const rng = (i: number) => {
    const x = Math.sin(seedOffset * 19.37 + i * 83.17) * 10000;
    return x - Math.floor(x);
  };

  for (let i = 0; i < 18; i++) {
    const side = i % 2 === 0 ? rng(i) * 0.24 : 0.76 + rng(i) * 0.24;
    const cx = side * width;
    const cy = (0.08 + rng(i + 20) * 0.84) * height;
    const r = 18 + rng(i + 40) * 58;
    const orb = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    orb.addColorStop(0, theme.foilLight);
    orb.addColorStop(0.45, theme.foilMid);
    orb.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalAlpha = theme.isLight ? 0.14 : 0.16;
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const starFoil = createFoilGradient(ctx, 0, 0, width, height, theme);
  const starPositions: Array<[number, number, number]> = [
    [168, 174, 14],
    [224, 140, 8],
    [1232, 174, 14],
    [1176, 140, 8],
    [144, 488, 10],
    [1256, 488, 10],
    [194, 772, 11],
    [1206, 772, 11],
    [526, 206, 9],
    [874, 206, 9],
  ];
  starPositions.forEach(([sx, sy, sr], idx) => {
    const jitterX = (rng(idx + 90) - 0.5) * 18;
    const jitterY = (rng(idx + 110) - 0.5) * 14;
    drawFourPointStar(
      ctx,
      sx + jitterX,
      sy + jitterY,
      sr,
      sr * 0.28,
      starFoil,
      theme.isLight ? 0.55 : 0.72
    );
  });

  // 3. Architectural Couture Frame & Royal Corner Filigree
  drawCoutureFrame(ctx, width, height, theme);

  // 4. Top Brand Signature Header with Flanking Foil Hairlines
  const headerFoil = createFoilGradient(ctx, width * 0.25, 96, width * 0.75, 96, theme);
  ctx.save();
  ctx.fillStyle = headerFoil;
  ctx.font = '600 19px "Raleway", "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  const spacedBrand = storeName.toUpperCase().split('').join(' ');
  const brandWidth = ctx.measureText(spacedBrand).width;
  ctx.fillText(spacedBrand, width / 2, 104);

  // Flanking delicate hairlines + micro diamonds
  const lineGap = 24;
  const lineLen = Math.max(60, Math.min(140, (width - 280 - brandWidth) / 2));
  const leftEnd = width / 2 - brandWidth / 2 - lineGap;
  const rightStart = width / 2 + brandWidth / 2 + lineGap;

  ctx.strokeStyle = headerFoil;
  ctx.lineWidth = 1.25;
  ctx.globalAlpha = 0.72;
  ctx.beginPath();
  ctx.moveTo(leftEnd - lineLen, 98);
  ctx.lineTo(leftEnd, 98);
  ctx.moveTo(rightStart, 98);
  ctx.lineTo(rightStart + lineLen, 98);
  ctx.stroke();

  drawDiamond(ctx, leftEnd + 8, 98, 4, 4, headerFoil);
  drawDiamond(ctx, rightStart - 8, 98, 4, 4, headerFoil);
  ctx.restore();

  // 5. Centerpiece Royal Medallion Crest (Guest Photo Cameo OR Royal Gold Monogram Seal)
  const medX = width / 2;
  const medY = 206;
  const medR = 58;
  const medFoil = createFoilGradient(ctx, medX - medR, medY - medR, medX + medR, medY + medR, theme);

  // Subtle radiating sunburst ticks around medallion
  ctx.save();
  ctx.strokeStyle = medFoil;
  ctx.lineWidth = 1.1;
  ctx.globalAlpha = theme.isLight ? 0.34 : 0.38;
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    const r1 = medR + 8;
    const r2 = i % 2 === 0 ? medR + 18 : medR + 13;
    ctx.beginPath();
    ctx.moveTo(medX + Math.cos(angle) * r1, medY + Math.sin(angle) * r1);
    ctx.lineTo(medX + Math.cos(angle) * r2, medY + Math.sin(angle) * r2);
    ctx.stroke();
  }
  ctx.restore();

  // Outer foil ring
  ctx.save();
  ctx.beginPath();
  ctx.arc(medX, medY, medR + 4, 0, Math.PI * 2);
  ctx.strokeStyle = medFoil;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  if (avatarImage && avatarImage.naturalWidth > 0) {
    // Render guest portrait inside gold cameo frame (object-cover circular crop)
    ctx.save();
    ctx.beginPath();
    ctx.arc(medX, medY, medR - 1, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    const imgW = avatarImage.naturalWidth;
    const imgH = avatarImage.naturalHeight;
    const scale = Math.max((medR * 2) / imgW, (medR * 2) / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    ctx.drawImage(avatarImage, medX - drawW / 2, medY - drawH / 2, drawW, drawH);
    ctx.restore();

    // Inner champagne sheen ring
    ctx.beginPath();
    ctx.arc(medX, medY, medR - 1, 0, Math.PI * 2);
    ctx.strokeStyle = theme.foilLight;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.75;
    ctx.stroke();
  } else {
    // Bespoke Royal Monogram Crest Seal
    const sealFill = ctx.createRadialGradient(medX - 18, medY - 18, 6, medX, medY, medR);
    if (theme.isLight) {
      sealFill.addColorStop(0, '#FFFDF9');
      sealFill.addColorStop(1, '#F2E1C8');
    } else {
      sealFill.addColorStop(0, theme.bgMid);
      sealFill.addColorStop(1, theme.bgStart);
    }
    ctx.beginPath();
    ctx.arc(medX, medY, medR - 1, 0, Math.PI * 2);
    ctx.fillStyle = sealFill;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(medX, medY, medR - 8, 0, Math.PI * 2);
    ctx.strokeStyle = medFoil;
    ctx.lineWidth = 1.1;
    ctx.globalAlpha = 0.65;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Miniature Royal Crown above monogram initials
    drawMiniCrown(ctx, medX, medY - 22, 0.78, medFoil);

    ctx.fillStyle = medFoil;
    ctx.font = '700 34px "Playfair Display", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(getInitials(customerName), medX, medY + 14);
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();

  // 6. Editorial Foil Eyebrow ("Happy Birthday") + Auto-Scaled Grand Guest Name
  const titleFoil = createFoilGradient(ctx, width * 0.25, 310, width * 0.75, 340, theme);
  ctx.save();
  ctx.fillStyle = titleFoil;
  ctx.font = 'italic 600 36px "Cormorant Garamond", "Playfair Display", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(eyebrow, width / 2, 326);
  ctx.restore();

  // Auto-scale customer name cleanly so long names NEVER touch the borders
  const displayName = `${customerName.trim()}!`;
  let nameFontSize = 70;
  const maxNameWidth = width - 260;
  ctx.font = `700 ${nameFontSize}px "Playfair Display", Georgia, serif`;
  while (ctx.measureText(displayName).width > maxNameWidth && nameFontSize > 40) {
    nameFontSize -= 2;
    ctx.font = `700 ${nameFontSize}px "Playfair Display", Georgia, serif`;
  }

  ctx.save();
  ctx.textAlign = 'center';
  if (!theme.isLight) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 5;
  }
  ctx.fillStyle = theme.textColor;
  ctx.fillText(displayName, width / 2, 404);
  ctx.restore();

  // Symmetrical Ornate Flourish Divider under the guest name
  const divY = 440;
  const divGrad = ctx.createLinearGradient(width / 2 - 220, divY, width / 2 + 220, divY);
  divGrad.addColorStop(0, 'rgba(0,0,0,0)');
  divGrad.addColorStop(0.28, theme.foilMid);
  divGrad.addColorStop(0.5, theme.foilLight);
  divGrad.addColorStop(0.72, theme.foilMid);
  divGrad.addColorStop(1, 'rgba(0,0,0,0)');

  ctx.save();
  ctx.strokeStyle = divGrad;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 210, divY);
  ctx.lineTo(width / 2 - 26, divY);
  ctx.moveTo(width / 2 + 26, divY);
  ctx.lineTo(width / 2 + 210, divY);
  ctx.stroke();

  drawDiamond(ctx, width / 2, divY, 9, 6, titleFoil);
  drawDiamond(ctx, width / 2 - 18, divY, 3.8, 3.8, titleFoil);
  drawDiamond(ctx, width / 2 + 18, divY, 3.8, 3.8, titleFoil);
  ctx.restore();

  // 7. Poetic Heartfelt Birthday Blessing (cleanly wrapped)
  ctx.save();
  ctx.fillStyle = theme.subTextColor;
  ctx.font = 'italic 500 31px "Cormorant Garamond", "Playfair Display", Georgia, serif';
  ctx.textAlign = 'center';
  const quoteLines = wrapLines(ctx, `“${quote.trim()}”`, 940).slice(0, 3);
  const quoteStartY = quoteLines.length === 1 ? 520 : quoteLines.length === 2 ? 502 : 488;
  quoteLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, quoteStartY + idx * 42);
  });
  ctx.restore();

  // 8. Sculpted Notched VIP Birthday Privilege Voucher
  const vW = 920;
  const vH = 186;
  const vX = (width - vW) / 2;
  const vY = 626;
  const vFoil = createFoilGradient(ctx, vX, vY, vX + vW, vY + vH, theme);

  ctx.save();
  // Ticket ambient fill
  traceTicketPath(ctx, vX, vY, vW, vH, 20, 16);
  ctx.fillStyle = theme.voucherFill;
  ctx.fill();

  // Metallic foil outer outline
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = vFoil;
  ctx.stroke();

  // Inner fine dashed gold perimeter
  ctx.save();
  traceTicketPath(ctx, vX + 10, vY + 10, vW - 20, vH - 20, 14, 12);
  ctx.setLineDash([5, 6]);
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = vFoil;
  ctx.globalAlpha = 0.55;
  ctx.stroke();
  ctx.restore();

  // Voucher top micro-kicker
  ctx.fillStyle = vFoil;
  ctx.font = '700 14px "Raleway", "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('✦   COMPLIMENTARY BIRTHDAY PRIVILEGE   ✦', width / 2, vY + 38);

  // Auto-fitted Offer Headline
  let offerFontSize = 23;
  ctx.font = `600 ${offerFontSize}px "Raleway", "Plus Jakarta Sans", sans-serif`;
  while (ctx.measureText(offerText).width > vW - 110 && offerFontSize > 16) {
    offerFontSize -= 1;
    ctx.font = `600 ${offerFontSize}px "Raleway", "Plus Jakarta Sans", sans-serif`;
  }
  ctx.fillStyle = theme.textColor;
  ctx.fillText(offerText, width / 2, vY + 76);

  // Sculpted Foil Privilege Code Plate
  const codeText = `CODE:  ${offerCode.toUpperCase()}`;
  ctx.font = '700 28px "Red Hat Mono", monospace';
  const codeMeasure = ctx.measureText(codeText).width;
  const plateW = Math.min(vW - 140, Math.max(330, codeMeasure + 76));
  const plateH = 50;
  const plateX = (width - plateW) / 2;
  const plateY = vY + 96;

  ctx.beginPath();
  ctx.roundRect(plateX, plateY, plateW, plateH, 10);
  ctx.fillStyle = vFoil;
  ctx.fill();

  ctx.fillStyle = theme.isLight ? '#FFFDF9' : '#1C0C04';
  ctx.font = '700 26px "Red Hat Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(codeText, width / 2, plateY + plateH / 2 + 1);
  ctx.textBaseline = 'alphabetic';

  // Validity fine print
  ctx.fillStyle = theme.subTextColor;
  ctx.globalAlpha = 0.85;
  ctx.font = '500 14px "Raleway", sans-serif';
  ctx.fillText('Present at parlour or share on WhatsApp · Valid across our Renukoot flagship', width / 2, vY + 168);
  ctx.restore();

  // 9. Boutique Signature Footer
  ctx.save();
  ctx.fillStyle = theme.subTextColor;
  ctx.globalAlpha = 0.88;
  ctx.font = '500 16px "Raleway", "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    'Hindalco Shopping Mall, Renukoot   ·   Artisanal Gelato, Patisserie Cakes, Pasta & Cold Coffee',
    width / 2,
    862
  );
  ctx.restore();

  return {
    dataUrl: canvas.toDataURL('image/png'),
    eyebrow,
  };
}

function buildRichWhatsAppCopy(params: {
  customerName: string;
  quote: string;
  offerCode: string;
  offerText: string;
  storeName: string;
}): string {
  const { customerName, quote, offerCode, offerText, storeName } = params;
  return [
    `✨ *Happy Birthday, ${customerName}!* 🎂🥂`,
    '',
    `_${quote}_`,
    '',
    `🎁 *Your Exclusive Birthday Privilege — ${storeName}*`,
    `${offerText}`,
    `Privilege Code: *${offerCode.toUpperCase()}*`,
    '',
    'Show this royal invitation at Hindalco Shopping Mall, Renukoot or reply here to reserve your celebration table & handcrafted cake. 🍨💛',
  ].join('\n');
}

export interface GeneratedBirthdayCard {
  dataUrl: string;
  theme: BirthdayCardTheme;
  quote: string;
  whatsappText: string;
  eyebrow: string;
  hasGuestPhoto: boolean;
}

export function generateUniqueBirthdayCard(params: {
  customerName: string;
  quote: string;
  offerCode: string;
  offerText: string;
  storeName?: string;
  seedOffset?: number;
  themeId?: string;
}): GeneratedBirthdayCard {
  const {
    customerName,
    quote,
    offerCode,
    offerText,
    storeName = 'One More Scoop — Renukoot',
    seedOffset = Math.floor(Math.random() * 1000),
    themeId,
  } = params;

  const theme =
    (themeId ? BIRTHDAY_CARD_THEMES.find((t) => t.id === themeId) : undefined) ??
    BIRTHDAY_CARD_THEMES[Math.abs(seedOffset) % BIRTHDAY_CARD_THEMES.length];

  const { dataUrl, eyebrow } = drawBirthdayCardToCanvas({
    customerName,
    quote,
    offerCode,
    offerText,
    storeName,
    theme,
    seedOffset,
    avatarImage: null,
  });

  const whatsappText = buildRichWhatsAppCopy({
    customerName,
    quote,
    offerCode,
    offerText,
    storeName,
  });

  return {
    dataUrl,
    theme,
    quote,
    whatsappText,
    eyebrow,
    hasGuestPhoto: false,
  };
}

function loadCorsSafeImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Waits for web fonts (Playfair Display & Cormorant Garamond) and optionally embeds
 * the guest's profile photo inside the gilded crest medallion (safely falling back to
 * the Royal Monogram Seal if CORS blocks canvas export).
 */
export async function generateLuxuryBirthdayCardAsync(params: {
  customerName: string;
  quote: string;
  offerCode: string;
  offerText: string;
  storeName?: string;
  seedOffset?: number;
  themeId?: string;
  customerAvatarUrl?: string;
  includeAvatar?: boolean;
}): Promise<GeneratedBirthdayCard> {
  const {
    customerName,
    quote,
    offerCode,
    offerText,
    storeName = 'One More Scoop — Renukoot',
    seedOffset = 0,
    themeId,
    customerAvatarUrl,
    includeAvatar = true,
  } = params;

  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Ignore font-readiness edge errors
    }
  }

  const theme =
    (themeId ? BIRTHDAY_CARD_THEMES.find((t) => t.id === themeId) : undefined) ??
    BIRTHDAY_CARD_THEMES[Math.abs(seedOffset) % BIRTHDAY_CARD_THEMES.length];

  let avatarImage: HTMLImageElement | null = null;
  if (includeAvatar && customerAvatarUrl) {
    avatarImage = await loadCorsSafeImage(customerAvatarUrl);
  }

  let result: { dataUrl: string; eyebrow: string };
  let hasGuestPhoto = false;

  try {
    result = drawBirthdayCardToCanvas({
      customerName,
      quote,
      offerCode,
      offerText,
      storeName,
      theme,
      seedOffset,
      avatarImage,
    });
    hasGuestPhoto = Boolean(avatarImage);
  } catch {
    // Graceful fallback if external avatar tainted canvas
    result = drawBirthdayCardToCanvas({
      customerName,
      quote,
      offerCode,
      offerText,
      storeName,
      theme,
      seedOffset,
      avatarImage: null,
    });
    hasGuestPhoto = false;
  }

  const whatsappText = buildRichWhatsAppCopy({
    customerName,
    quote,
    offerCode,
    offerText,
    storeName,
  });

  return {
    dataUrl: result.dataUrl,
    theme,
    quote,
    whatsappText,
    eyebrow: result.eyebrow,
    hasGuestPhoto,
  };
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
