import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import {
  resolveInviteTheme,
  resolveSafeInviteImageUrl,
} from '../data/weddingInviteSeed';
import { WeddingInviteDoc } from '../types/weddingInvite';
import { buildGoogleCalendarUrl } from './calendarExport';

function hexToRgb(
  hex: string,
  fallback: [number, number, number] = [107, 26, 48]
): [number, number, number] {
  const cleaned = (hex || '').replace('#', '').trim();
  if (cleaned.length !== 6) return fallback;
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return fallback;
  return [r, g, b];
}

/**
 * Exact dead-center letter-spaced text renderer for jsPDF.
 * Never combines `charSpace` with `{ align: 'center' }` (which shifts text right and clips).
 * Measures each glyph's true mm width, scales tracking and fontSize if needed to stay inside
 * `maxSafeWidth`, and draws character-by-character around `centerX`.
 */
function drawCenteredTrackedText(
  doc: jsPDF,
  text: string,
  centerX: number,
  y: number,
  options: {
    fontName?: 'helvetica' | 'times';
    fontStyle?: 'normal' | 'bold' | 'italic' | 'bolditalic';
    fontSize: number;
    trackingMm?: number;
    maxSafeWidth?: number;
  }
): void {
  const clean = (text || '').trim();
  if (!clean) return;

  const fontName = options.fontName ?? 'helvetica';
  const fontStyle = options.fontStyle ?? 'bold';
  let fontSize = options.fontSize;
  let tracking = options.trackingMm ?? 0.55;
  const maxSafeWidth = options.maxSafeWidth ?? 84; // 108mm - 24mm safe inner margin

  const measure = (size: number, track: number) => {
    doc.setFont(fontName, fontStyle);
    doc.setFontSize(size);
    const chars = Array.from(clean);
    let rawSum = 0;
    for (const ch of chars) {
      rawSum += doc.getTextWidth(ch);
    }
    const totalWidth = rawSum + Math.max(0, chars.length - 1) * track;
    return { chars, totalWidth };
  };

  let { chars, totalWidth } = measure(fontSize, tracking);

  // First tighten letter-spacing gently if wider than safe margin
  if (totalWidth > maxSafeWidth && chars.length > 1) {
    const rawOnly = totalWidth - (chars.length - 1) * tracking;
    const availForTrack = Math.max(0, maxSafeWidth - rawOnly);
    tracking = Math.max(0.1, availForTrack / (chars.length - 1));
    ({ chars, totalWidth } = measure(fontSize, tracking));
  }

  // Then scale font size proportionally if still slightly too wide
  if (totalWidth > maxSafeWidth) {
    const ratio = maxSafeWidth / totalWidth;
    fontSize = Math.max(4.6, fontSize * ratio * 0.98);
    ({ chars, totalWidth } = measure(fontSize, tracking));
  }

  let cursorX = centerX - totalWidth / 2;
  for (const ch of chars) {
    doc.text(ch, cursorX, y, { align: 'left' });
    cursorX += doc.getTextWidth(ch) + tracking;
  }
}

/**
 * Loads an image safely onto an offscreen canvas to return a JPEG Data URL
 * suitable for jsPDF. Returns null gracefully on CORS/network failure.
 */
async function loadImageAsDataUrl(rawUrl: string): Promise<string | null> {
  const src = resolveSafeInviteImageUrl(rawUrl);
  if (!src) return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    let settled = false;

    const finish = (val: string | null) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };

    const timer = window.setTimeout(() => finish(null), 5000);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const maxW = 900;
        const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        finish(canvas.toDataURL('image/jpeg', 0.88));
      } catch {
        finish(null);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      finish(null);
    };

    img.src = src;
  });
}

/** Draws intricate vector lotus/mandala corner flourish */
function drawLotusCorner(
  doc: jsPDF,
  x: number,
  y: number,
  sx: number,
  sy: number,
  gold: [number, number, number]
): void {
  doc.setDrawColor(gold[0], gold[1], gold[2]);
  doc.setFillColor(gold[0], gold[1], gold[2]);
  doc.setLineWidth(0.32);
  // L-rails
  doc.line(x, y, x + 12.5 * sx, y);
  doc.line(x, y, x, y + 12.5 * sy);
  // Inner stepped arch line
  doc.setLineWidth(0.2);
  doc.line(x + 2 * sx, y + 8 * sy, x + 8 * sx, y + 2 * sy);
  doc.line(x + 1.5 * sx, y + 5 * sy, x + 5 * sx, y + 1.5 * sy);
  // Corner pearl dots
  doc.circle(x + 2.8 * sx, y + 2.8 * sy, 0.95, 'F');
  doc.circle(x + 13.5 * sx, y, 0.55, 'F');
  doc.circle(x, y + 13.5 * sy, 0.55, 'F');
}

function drawTripleGoldFrame(
  doc: jsPDF,
  W: number,
  H: number,
  gold: [number, number, number],
  goldSoft: [number, number, number]
): void {
  // Outer hairline
  doc.setDrawColor(gold[0], gold[1], gold[2]);
  doc.setLineWidth(0.5);
  doc.roundedRect(4.5, 4.5, W - 9, H - 9, 3, 3, 'S');
  // Middle soft line
  doc.setDrawColor(goldSoft[0], goldSoft[1], goldSoft[2]);
  doc.setLineWidth(0.18);
  doc.roundedRect(6.5, 6.5, W - 13, H - 13, 2.2, 2.2, 'S');
  // Inner crisp frame
  doc.setDrawColor(gold[0], gold[1], gold[2]);
  doc.setLineWidth(0.28);
  doc.roundedRect(8.2, 8.2, W - 16.4, H - 16.4, 1.8, 1.8, 'S');

  // Four lotus corner flourishes
  drawLotusCorner(doc, 9.6, 9.6, 1, 1, gold);
  drawLotusCorner(doc, W - 9.6, 9.6, -1, 1, gold);
  drawLotusCorner(doc, 9.6, H - 9.6, 1, -1, gold);
  drawLotusCorner(doc, W - 9.6, H - 9.6, -1, -1, gold);
}

function drawDoubleIvoryFrame(
  doc: jsPDF,
  W: number,
  H: number,
  gold: [number, number, number]
): void {
  doc.setDrawColor(gold[0], gold[1], gold[2]);
  doc.setLineWidth(0.45);
  doc.roundedRect(4.8, 4.8, W - 9.6, H - 9.6, 2.8, 2.8, 'S');
  doc.setLineWidth(0.2);
  doc.roundedRect(7.2, 7.2, W - 14.4, H - 14.4, 2, 2, 'S');

  drawLotusCorner(doc, 8.6, 8.6, 1, 1, gold);
  drawLotusCorner(doc, W - 8.6, 8.6, -1, 1, gold);
  drawLotusCorner(doc, 8.6, H - 8.6, 1, -1, gold);
  drawLotusCorner(doc, W - 8.6, H - 8.6, -1, -1, gold);
}

/** Delicate centered floral diamond divider */
function drawFloralDivider(
  doc: jsPDF,
  cx: number,
  y: number,
  halfSpan: number,
  gold: [number, number, number]
): void {
  doc.setDrawColor(gold[0], gold[1], gold[2]);
  doc.setFillColor(gold[0], gold[1], gold[2]);
  doc.setLineWidth(0.28);
  doc.line(cx - halfSpan, y, cx - 3.5, y);
  doc.line(cx + 3.5, y, cx + halfSpan, y);
  // Center diamond
  doc.line(cx, y - 1.8, cx + 1.8, y);
  doc.line(cx + 1.8, y, cx, y + 1.8);
  doc.line(cx, y + 1.8, cx - 1.8, y);
  doc.line(cx - 1.8, y, cx, y - 1.8);
  doc.circle(cx, y, 0.55, 'F');
  doc.circle(cx - 4.2, y, 0.45, 'F');
  doc.circle(cx + 4.2, y, 0.45, 'F');
}

/** Multi-layered geometric sacred-geometry mandala crest around couple monogram */
function drawSacredMandalaCrest(
  doc: jsPDF,
  cx: number,
  cy: number,
  monogram: string,
  gold: [number, number, number],
  goldSoft: [number, number, number],
  coverBg: [number, number, number]
): void {
  doc.setDrawColor(gold[0], gold[1], gold[2]);
  doc.setFillColor(gold[0], gold[1], gold[2]);

  // 12 outer mandala lotus rays
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI * 2) / 12;
    const rx = cx + Math.cos(angle) * 26.5;
    const ry = cy + Math.sin(angle) * 26.5;
    doc.circle(rx, ry, i % 3 === 0 ? 1.1 : 0.65, 'F');
    const innerX = cx + Math.cos(angle) * 22;
    const innerY = cy + Math.sin(angle) * 22;
    doc.setLineWidth(0.18);
    doc.line(innerX, innerY, rx, ry);
  }

  // Concentric rings
  doc.setLineWidth(0.35);
  doc.circle(cx, cy, 24, 'S');
  doc.setLineWidth(0.2);
  doc.circle(cx, cy, 21.8, 'S');

  // Overlapping square + rotated diamond (sacred star geometry)
  doc.setLineWidth(0.22);
  const sq = 15.2;
  doc.rect(cx - sq, cy - sq, sq * 2, sq * 2, 'S');
  const d = 21.5;
  doc.line(cx, cy - d, cx + d, cy);
  doc.line(cx + d, cy, cx, cy + d);
  doc.line(cx, cy + d, cx - d, cy);
  doc.line(cx - d, cy, cx, cy - d);

  // Inner velvet medallion filled cleanly behind monogram
  doc.setFillColor(coverBg[0], coverBg[1], coverBg[2]);
  doc.setDrawColor(gold[0], gold[1], gold[2]);
  doc.setLineWidth(0.45);
  doc.circle(cx, cy, 15.8, 'FD');

  doc.setFont('times', 'bold');
  doc.setFontSize(15.5);
  doc.setTextColor(goldSoft[0], goldSoft[1], goldSoft[2]);
  doc.text(monogram || 'A & A', cx, cy + 2, { align: 'center' });
}

/**
 * Generates and downloads a museum-grade Mobile Full-Screen Vertical Keepsake PDF
 * sized at 108mm × 192mm (exact 9:16 smartphone portrait aspect ratio) with:
 * - Mathematically centered tracked headers/footers (zero right-shift clipping)
 * - Triple gold frame, mandala corner flourishes & sacred-geometry monogram crest
 * - Real clickable interactive PDF pill buttons (Google Maps + Save to Calendar + QR)
 */
export async function generateMobileKeepsakePdf(invite: WeddingInviteDoc): Promise<void> {
  const W = 108;
  const H = 192;
  const CX = W / 2;
  const SAFE_W = W - 26; // 82mm guaranteed inside inner gold border

  const theme = resolveInviteTheme(invite.themeId);
  const coverBg = hexToRgb(theme.coverBg, [107, 26, 48]);
  const coverDeep = hexToRgb(
    theme.id === 'royal-berry' ? '#220810' : theme.coverBgDeep,
    [34, 8, 16]
  );
  const gold = hexToRgb(theme.id === 'royal-berry' ? '#D8B26E' : theme.accent, [216, 178, 110]);
  const goldSoft = hexToRgb(theme.accentSoft, [243, 223, 180]);
  const ivory = hexToRgb('#FAF4EA', [250, 244, 234]);
  const ivoryAlt = hexToRgb(theme.surfaceAlt, [243, 232, 216]);
  const ink = hexToRgb(theme.ink, [36, 18, 12]);
  const muted = hexToRgb(theme.inkMuted, [106, 82, 72]);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [W, H],
    compress: true,
  });

  const liveUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/#/invite/${invite.slug}`
      : `https://onemorescoop.in/#/invite/${invite.slug}`;

  const mapsUrl =
    (invite.googleMapsUrl || '').trim() ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${invite.venueName} ${invite.venueAddress}`.trim()
    )}`;

  const calendarUrl = buildGoogleCalendarUrl({
    title: `${invite.coupleTitle} — Wedding Celebration`,
    description: `${invite.storyHeadline}\n${invite.muhuratTimeDisplay}\nLive Invite: ${liveUrl}`.trim(),
    location: `${invite.venueName}, ${invite.venueAddress}`.trim(),
    startIso: invite.weddingIsoStart,
    endIso: invite.weddingIsoEnd,
  });

  const [heroDataUrl, qrDataUrl] = await Promise.all([
    loadImageAsDataUrl(invite.coverPhotoUrl),
    QRCode.toDataURL(liveUrl, {
      margin: 1,
      width: 280,
      color: { dark: theme.coverBgDeep, light: '#FFFDF8' },
    }).catch(() => null),
  ]);

  // =========================================================
  // PAGE 1: ROYAL VELVET & GOLD-FOIL KEEPSAKE COVER
  // =========================================================
  doc.setFillColor(coverDeep[0], coverDeep[1], coverDeep[2]);
  doc.rect(0, 0, W, H, 'F');
  // Subtle warm velvet aura behind crest
  doc.setFillColor(coverBg[0], coverBg[1], coverBg[2]);
  doc.circle(CX, 78, 46, 'F');

  drawTripleGoldFrame(doc, W, H, gold, goldSoft);

  // Dead-center tracked eyebrow
  doc.setTextColor(gold[0], gold[1], gold[2]);
  drawCenteredTrackedText(doc, 'ROYAL WEDDING INVITATION', CX, 25, {
    fontName: 'helvetica',
    fontStyle: 'bold',
    fontSize: 6.4,
    trackingMm: 0.65,
    maxSafeWidth: SAFE_W,
  });

  drawFloralDivider(doc, CX, 29.5, 22, gold);

  // Family line
  doc.setFont('times', 'italic');
  doc.setFontSize(8.2);
  doc.setTextColor(goldSoft[0], goldSoft[1], goldSoft[2]);
  const famLines = doc.splitTextToSize(invite.familyLine || '', 72);
  doc.text(famLines.slice(0, 2), CX, 37, { align: 'center' });

  // Multi-layered Sacred-Geometry Mandala Crest
  drawSacredMandalaCrest(doc, CX, 75, invite.monogram || 'A & A', gold, goldSoft, coverDeep);

  // Couple Names in luminous serif display
  const bride = invite.brideName || invite.coupleTitle.split('&')[0]?.trim() || invite.coupleTitle;
  const groom = invite.groomName || invite.coupleTitle.split('&')[1]?.trim() || '';

  if (groom) {
    doc.setFont('times', 'bold');
    doc.setFontSize(26);
    doc.setTextColor(255, 249, 240);
    doc.text(bride, CX, 120, { align: 'center' });

    doc.setFont('times', 'italic');
    doc.setFontSize(17);
    doc.setTextColor(gold[0], gold[1], gold[2]);
    doc.text('&', CX, 128.5, { align: 'center' });

    doc.setFont('times', 'bold');
    doc.setFontSize(26);
    doc.setTextColor(255, 249, 240);
    doc.text(groom, CX, 138.5, { align: 'center' });
  } else {
    doc.setFont('times', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(255, 249, 240);
    const titleLines = doc.splitTextToSize(invite.coupleTitle, 76);
    doc.text(titleLines, CX, 126, { align: 'center' });
  }

  // Golden ribbon divider
  drawFloralDivider(doc, CX, 146.5, 24, gold);

  // Wedding date (dead-center tracked)
  doc.setTextColor(goldSoft[0], goldSoft[1], goldSoft[2]);
  drawCenteredTrackedText(doc, (invite.weddingDateDisplay || '').toUpperCase(), CX, 155, {
    fontName: 'helvetica',
    fontStyle: 'bold',
    fontSize: 8.8,
    trackingMm: 0.55,
    maxSafeWidth: SAFE_W,
  });

  // Venue line
  doc.setFont('times', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(246, 236, 218);
  const venueCoverLines = doc.splitTextToSize(invite.venueName || '', 76);
  doc.text(venueCoverLines.slice(0, 2), CX, 162, { align: 'center' });

  // Bottom floral divider + dead-center brand credit
  drawFloralDivider(doc, CX, 171.5, 18, gold);
  doc.setTextColor(gold[0], gold[1], gold[2]);
  drawCenteredTrackedText(doc, 'ONE MORE SCOOP · LUXURY CELEBRATIONS', CX, 177.5, {
    fontName: 'helvetica',
    fontStyle: 'bold',
    fontSize: 5.4,
    trackingMm: 0.42,
    maxSafeWidth: SAFE_W,
  });

  // =========================================================
  // PAGE 2: COUPLE STORY, PORTRAIT & INTERACTIVE PILL BUTTONS
  // =========================================================
  doc.addPage([W, H], 'portrait');
  doc.setFillColor(ivory[0], ivory[1], ivory[2]);
  doc.rect(0, 0, W, H, 'F');
  drawDoubleIvoryFrame(doc, W, H, gold);

  doc.setTextColor(coverBg[0], coverBg[1], coverBg[2]);
  drawCenteredTrackedText(doc, 'OUR STORY & CELEBRATION', CX, 17.5, {
    fontName: 'helvetica',
    fontStyle: 'bold',
    fontSize: 6.2,
    trackingMm: 0.55,
    maxSafeWidth: SAFE_W,
  });
  drawFloralDivider(doc, CX, 21, 18, gold);

  // Gold-matted Couple Portrait Frame
  const imgW = 62;
  const imgH = 60;
  const imgX = CX - imgW / 2;
  const imgY = 25;

  doc.setFillColor(255, 253, 249);
  doc.setDrawColor(gold[0], gold[1], gold[2]);
  doc.setLineWidth(0.5);
  doc.roundedRect(imgX - 2, imgY - 2, imgW + 4, imgH + 4, 2.5, 2.5, 'FD');
  doc.setLineWidth(0.2);
  doc.roundedRect(imgX - 0.8, imgY - 0.8, imgW + 1.6, imgH + 1.6, 1.8, 1.8, 'S');

  const drawFallbackPortrait = () => {
    doc.setFillColor(coverDeep[0], coverDeep[1], coverDeep[2]);
    doc.roundedRect(imgX, imgY, imgW, imgH, 1.5, 1.5, 'F');
    drawSacredMandalaCrest(doc, CX, imgY + imgH / 2, invite.monogram || 'A & A', gold, goldSoft, coverDeep);
  };

  if (heroDataUrl) {
    try {
      doc.addImage(heroDataUrl, 'JPEG', imgX, imgY, imgW, imgH, undefined, 'FAST');
    } catch {
      drawFallbackPortrait();
    }
  } else {
    drawFallbackPortrait();
  }

  // Story Headline & Copy
  doc.setFont('times', 'bold');
  doc.setFontSize(12.2);
  doc.setTextColor(ink[0], ink[1], ink[2]);
  const headLines = doc.splitTextToSize(invite.storyHeadline || invite.coupleTitle, 80);
  doc.text(headLines.slice(0, 2), CX, 94.5, { align: 'center' });

  doc.setFont('times', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(muted[0], muted[1], muted[2]);
  const storyLines = doc.splitTextToSize(invite.storyBody || '', 78);
  const storyStartY = 94.5 + Math.min(headLines.length, 2) * 4.7 + 1.2;
  doc.text(storyLines.slice(0, 4), CX, storyStartY, { align: 'center' });

  // Royal Shubh Muhurat & Venue Card
  const cardY = Math.max(115, storyStartY + Math.min(storyLines.length, 4) * 3.6 + 2.5);
  const cardH = 19.5;
  doc.setFillColor(ivoryAlt[0], ivoryAlt[1], ivoryAlt[2]);
  doc.setDrawColor(gold[0], gold[1], gold[2]);
  doc.setLineWidth(0.32);
  doc.roundedRect(14, cardY, W - 28, cardH, 2.5, 2.5, 'FD');

  doc.setTextColor(coverBg[0], coverBg[1], coverBg[2]);
  drawCenteredTrackedText(doc, 'SHUBH MUHURAT & VENUE', CX, cardY + 4.8, {
    fontName: 'helvetica',
    fontStyle: 'bold',
    fontSize: 5.1,
    trackingMm: 0.4,
    maxSafeWidth: W - 36,
  });

  doc.setFont('times', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(ink[0], ink[1], ink[2]);
  doc.text(invite.muhuratTimeDisplay || invite.weddingDateDisplay, CX, cardY + 10.2, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.4);
  doc.setTextColor(muted[0], muted[1], muted[2]);
  const addrLines = doc.splitTextToSize(`${invite.venueName} — ${invite.venueAddress}`, 72);
  doc.text(addrLines.slice(0, 2), CX, cardY + 14.5, { align: 'center' });

  // Interactive Action Button 1: PRIMARY GOLD PILL (Google Maps)
  const btnW = 72;
  const btnH = 8.4;
  const btnX = CX - btnW / 2;
  const btn1Y = cardY + cardH + 4.5;

  doc.setFillColor(gold[0], gold[1], gold[2]);
  doc.setDrawColor(168, 124, 48);
  doc.setLineWidth(0.3);
  doc.roundedRect(btnX, btn1Y, btnW, btnH, 4.2, 4.2, 'FD');
  doc.setTextColor(coverDeep[0], coverDeep[1], coverDeep[2]);
  drawCenteredTrackedText(doc, 'OPEN VENUE IN GOOGLE MAPS', CX, btn1Y + 5.2, {
    fontName: 'helvetica',
    fontStyle: 'bold',
    fontSize: 5.8,
    trackingMm: 0.35,
    maxSafeWidth: btnW - 8,
  });
  doc.link(btnX, btn1Y, btnW, btnH, { url: mapsUrl });

  // Interactive Action Button 2: SECONDARY BERRY/GOLD PILL (Save to Calendar)
  const btn2Y = btn1Y + btnH + 3.2;
  doc.setFillColor(coverBg[0], coverBg[1], coverBg[2]);
  doc.setDrawColor(gold[0], gold[1], gold[2]);
  doc.setLineWidth(0.35);
  doc.roundedRect(btnX, btn2Y, btnW, btnH, 4.2, 4.2, 'FD');
  doc.setTextColor(goldSoft[0], goldSoft[1], goldSoft[2]);
  drawCenteredTrackedText(doc, 'SAVE WEDDING DATE TO CALENDAR', CX, btn2Y + 5.2, {
    fontName: 'helvetica',
    fontStyle: 'bold',
    fontSize: 5.5,
    trackingMm: 0.28,
    maxSafeWidth: btnW - 8,
  });
  doc.link(btnX, btn2Y, btnW, btnH, { url: calendarUrl });

  // Footer centered credit (clean ending on Page 2 — NO QR code on Page 2)
  doc.setTextColor(gold[0], gold[1], gold[2]);
  drawCenteredTrackedText(doc, 'ONE MORE SCOOP · LUXURY CELEBRATIONS', CX, 182.2, {
    fontName: 'helvetica',
    fontStyle: 'bold',
    fontSize: 4.8,
    trackingMm: 0.32,
    maxSafeWidth: SAFE_W,
  });

  // =========================================================
  // PAGES 3+: ROYAL CEREMONY ITINERARY & DRESS CODE SWATCHES
  // =========================================================
  const hasMemory = Boolean(
    invite.inLovingMemory?.enabled && invite.inLovingMemory.eldersText?.trim()
  );
  const hasFamily = Boolean(
    invite.familyWelcome?.enabled &&
      (invite.familyWelcome.groomSideRelatives?.trim() ||
        invite.familyWelcome.brideSideRelatives?.trim())
  );
  const hasKids = Boolean(
    invite.balManuhar?.enabled &&
      (invite.balManuhar.quote?.trim() || invite.balManuhar.kidsNames?.trim())
  );
  const hasIndianFamilyPage = hasMemory || hasFamily || hasKids;

  const fns = invite.functions || [];
  const perPage = 3;
  const totalPages = Math.max(1, Math.ceil(fns.length / perPage));

  for (let p = 0; p < totalPages; p++) {
    doc.addPage([W, H], 'portrait');
    doc.setFillColor(ivory[0], ivory[1], ivory[2]);
    doc.rect(0, 0, W, H, 'F');
    drawDoubleIvoryFrame(doc, W, H, gold);

    doc.setTextColor(coverBg[0], coverBg[1], coverBg[2]);
    drawCenteredTrackedText(
      doc,
      p === 0 ? 'CEREMONY ITINERARY & DRESS CODE' : 'CELEBRATION SCHEDULE · CONT.',
      CX,
      17.5,
      {
        fontName: 'helvetica',
        fontStyle: 'bold',
        fontSize: 5.9,
        trackingMm: 0.45,
        maxSafeWidth: SAFE_W,
      }
    );
    drawFloralDivider(doc, CX, 21.2, 20, gold);

    const slice = fns.slice(p * perPage, p * perPage + perPage);
    let y = 26.5;

    slice.forEach((fn) => {
      const cardH = 44.5;
      doc.setFillColor(255, 253, 250);
      doc.setDrawColor(gold[0], gold[1], gold[2]);
      doc.setLineWidth(0.32);
      doc.roundedRect(12.5, y, W - 25, cardH, 3, 3, 'FD');

      // Subtle inner gold corner dots
      doc.setFillColor(gold[0], gold[1], gold[2]);
      doc.circle(14.8, y + 2.5, 0.55, 'F');
      doc.circle(W - 14.8, y + 2.5, 0.55, 'F');

      // Ceremony title
      doc.setFont('times', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(coverBg[0], coverBg[1], coverBg[2]);
      doc.text(fn.name, 17, y + 9.2);

      // Optional per-ceremony mini clickable "Map" pill
      const fnMapsQuery = `${fn.venueHall || ''} ${invite.venueName || ''}`.trim();
      if (fnMapsQuery) {
        const fnMapUrl =
          invite.googleMapsUrl && !fn.venueHall
            ? invite.googleMapsUrl
            : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fnMapsQuery)}`;
        const mW = 14.5;
        const mH = 5.2;
        const mX = W - 16.5 - mW;
        const mY = y + 4.8;
        doc.setFillColor(ivoryAlt[0], ivoryAlt[1], ivoryAlt[2]);
        doc.setDrawColor(gold[0], gold[1], gold[2]);
        doc.setLineWidth(0.22);
        doc.roundedRect(mX, mY, mW, mH, 2.5, 2.5, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.4);
        doc.setTextColor(coverBg[0], coverBg[1], coverBg[2]);
        doc.text('MAP >', mX + mW / 2, mY + 3.45, { align: 'center' });
        doc.link(mX, mY, mW, mH, { url: fnMapUrl });
      }

      if (fn.tagline) {
        doc.setFont('times', 'italic');
        doc.setFontSize(7.4);
        doc.setTextColor(muted[0], muted[1], muted[2]);
        doc.text(fn.tagline, 17, y + 14.2);
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(ink[0], ink[1], ink[2]);
      doc.text(`${fn.dateLabel}  ·  ${fn.timeLabel}`, 17, y + 21);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(muted[0], muted[1], muted[2]);
      const hallLines = doc.splitTextToSize(fn.venueHall || '', 72);
      doc.text(hallLines[0] || '', 17, y + 26);

      // Subtle hairline separator above dress code
      doc.setDrawColor(gold[0], gold[1], gold[2]);
      doc.setLineWidth(0.16);
      doc.line(17, y + 28.6, W - 17, y + 28.6);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.1);
      doc.setTextColor(coverBg[0], coverBg[1], coverBg[2]);
      doc.text(`DRESS CODE: ${fn.dressCode}`, 17, y + 33.2);

      // Swatch circles with crisp non-overlapping labels
      const swatches = (fn.dressSwatches || []).slice(0, 3);
      const colSpan = swatches.length > 0 ? Math.min(24.5, 72 / swatches.length) : 24;
      swatches.forEach((sw, idx) => {
        const swX = 19.3 + idx * colSpan;
        const rgb = hexToRgb(sw.hex, gold);
        doc.setFillColor(rgb[0], rgb[1], rgb[2]);
        doc.setDrawColor(175, 155, 130);
        doc.setLineWidth(0.2);
        doc.circle(swX, y + 38.6, 2.3, 'FD');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.9);
        doc.setTextColor(muted[0], muted[1], muted[2]);
        doc.text((sw.name || '').slice(0, 12), swX + 3.4, y + 39.5);
      });

      y += cardH + 5.8;
    });

    // Subtle footer on itinerary pages (final closing QR + divider drawn once below)
    doc.setTextColor(gold[0], gold[1], gold[2]);
    drawCenteredTrackedText(doc, 'ONE MORE SCOOP · LUXURY CELEBRATIONS', CX, H - 14.5, {
      fontName: 'helvetica',
      fontStyle: 'bold',
      fontSize: 4.8,
      trackingMm: 0.32,
      maxSafeWidth: SAFE_W,
    });
  }

  // Helper: Draws the SINGLE final-page 26mm × 26mm clickable QR code (>= 5mm above divider) + footer
  const drawFinalQrAndClosingFooter = (qrTopY: number) => {
    if (qrDataUrl) {
      const qrSize = 26;
      const qrX = CX - qrSize / 2;
      doc.setFillColor(255, 253, 248);
      doc.setDrawColor(gold[0], gold[1], gold[2]);
      doc.setLineWidth(0.36);
      doc.roundedRect(qrX - 1.8, qrTopY - 1.8, qrSize + 3.6, qrSize + 3.6, 2, 2, 'FD');
      doc.addImage(qrDataUrl, 'PNG', qrX, qrTopY, qrSize, qrSize);
      doc.link(qrX - 1.8, qrTopY - 1.8, qrSize + 3.6, qrSize + 3.6, { url: liveUrl });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.7);
      doc.setTextColor(muted[0], muted[1], muted[2]);
      doc.text('Tap or scan QR for interactive web invite & RSVP', CX, qrTopY + qrSize + 5.2, {
        align: 'center',
      });
    }

    // Ornamental diamond divider sits >= 5mm below the QR caption
    drawFloralDivider(doc, CX, H - 24, 18, gold);
    doc.setFont('times', 'italic');
    doc.setFontSize(8.4);
    doc.setTextColor(coverBg[0], coverBg[1], coverBg[2]);
    doc.text('Crafted with Love', CX, H - 18.2, { align: 'center' });
    doc.setTextColor(muted[0], muted[1], muted[2]);
    drawCenteredTrackedText(doc, 'ONE MORE SCOOP · LUXURY CELEBRATIONS', CX, H - 13.2, {
      fontName: 'helvetica',
      fontStyle: 'bold',
      fontSize: 5.0,
      trackingMm: 0.34,
      maxSafeWidth: SAFE_W,
    });
  };

  // =========================================================
  // FINAL PAGE: FAMILY BLESSINGS, BAL-MANUHAR & SINGLE QR CODE
  // =========================================================
  if (hasIndianFamilyPage) {
    doc.addPage([W, H], 'portrait');
    doc.setFillColor(ivory[0], ivory[1], ivory[2]);
    doc.rect(0, 0, W, H, 'F');
    drawDoubleIvoryFrame(doc, W, H, gold);

    doc.setTextColor(coverBg[0], coverBg[1], coverBg[2]);
    drawCenteredTrackedText(doc, 'FAMILY BLESSINGS & WARM WELCOME', CX, 16.5, {
      fontName: 'helvetica',
      fontStyle: 'bold',
      fontSize: 5.8,
      trackingMm: 0.44,
      maxSafeWidth: SAFE_W,
    });
    drawFloralDivider(doc, CX, 19.8, 20, gold);

    let fy = 23.5;

    // 1. In Loving Memory (compact vertical rhythm so QR sits cleanly below)
    if (hasMemory && invite.inLovingMemory) {
      const eldersLines = invite.inLovingMemory.eldersText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 3);
      const memH = 20 + eldersLines.length * 3.6;
      doc.setFillColor(255, 253, 248);
      doc.setDrawColor(gold[0], gold[1], gold[2]);
      doc.setLineWidth(0.34);
      doc.roundedRect(12.5, fy, W - 25, memH, 2.8, 2.8, 'FD');

      // Minimal vector Diya & flame
      doc.setFillColor(246, 200, 83);
      doc.setDrawColor(201, 126, 24);
      doc.setLineWidth(0.2);
      doc.ellipse(CX, fy + 4.8, 1.2, 2.1, 'FD');
      doc.setFillColor(gold[0], gold[1], gold[2]);
      doc.roundedRect(CX - 4, fy + 7.2, 8, 1.7, 0.8, 0.8, 'F');

      doc.setTextColor(coverBg[0], coverBg[1], coverBg[2]);
      drawCenteredTrackedText(
        doc,
        (invite.inLovingMemory.subheading || 'WITH ETERNAL BLESSINGS FROM ABOVE')
          .replace(/[\u0900-\u097F]+/g, '')
          .replace(/^[\s·•—–\-:]+|[\s·•—–\-:]+$/g, '')
          .trim()
          .toUpperCase() || 'IN LOVING MEMORY · WITH ETERNAL BLESSINGS FROM ABOVE',
        CX,
        fy + 12.2,
        {
          fontName: 'helvetica',
          fontStyle: 'bold',
          fontSize: 4.1,
          trackingMm: 0.28,
          maxSafeWidth: W - 34,
        }
      );

      doc.setFont('times', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(ink[0], ink[1], ink[2]);
      doc.text(
        (invite.inLovingMemory.heading || 'In Loving Memory')
          .replace(/[\u0900-\u097F]+/g, '')
          .replace(/^[\s·•—–\-:]+|[\s·•—–\-:]+$/g, '')
          .trim() || 'In Loving Memory',
        CX,
        fy + 16.8,
        { align: 'center' }
      );

      doc.setFont('times', 'italic');
      doc.setFontSize(6.8);
      doc.setTextColor(muted[0], muted[1], muted[2]);
      eldersLines.forEach((line, i) => {
        const wrapped = doc.splitTextToSize(line, W - 34);
        doc.text(wrapped[0] || '', CX, fy + 21.2 + i * 3.6, { align: 'center' });
      });

      fy += memH + 3.0;
    }

    // 2. Warm Family Welcome (Two-Column Royal Card)
    if (hasFamily && invite.familyWelcome) {
      const gLines = (invite.familyWelcome.groomSideRelatives || '')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 5);
      const bLines = (invite.familyWelcome.brideSideRelatives || '')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 5);
      const maxRows = Math.max(gLines.length, bLines.length, 1);
      const famH = 15.5 + maxRows * 3.6;

      doc.setFillColor(255, 253, 250);
      doc.setDrawColor(gold[0], gold[1], gold[2]);
      doc.setLineWidth(0.32);
      doc.roundedRect(12.5, fy, W - 25, famH, 2.8, 2.8, 'FD');

      doc.setTextColor(coverBg[0], coverBg[1], coverBg[2]);
      drawCenteredTrackedText(doc, 'WARM FAMILY WELCOME', CX, fy + 4.8, {
        fontName: 'helvetica',
        fontStyle: 'bold',
        fontSize: 4.9,
        trackingMm: 0.34,
        maxSafeWidth: W - 32,
      });

      // Vertical hairline divider
      doc.setDrawColor(gold[0], gold[1], gold[2]);
      doc.setLineWidth(0.18);
      doc.line(CX, fy + 8.6, CX, fy + famH - 3.2);

      const leftCX = 12.5 + (W - 25) * 0.25;
      const rightCX = 12.5 + (W - 25) * 0.75;
      const colW = (W - 25) * 0.44;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.0);
      doc.setTextColor(coverBg[0], coverBg[1], coverBg[2]);
      doc.text("GROOM'S FAMILY", leftCX, fy + 10.6, { align: 'center' });
      doc.text("BRIDE'S FAMILY", rightCX, fy + 10.6, { align: 'center' });

      doc.setFont('times', 'normal');
      doc.setFontSize(5.9);
      doc.setTextColor(muted[0], muted[1], muted[2]);

      gLines.forEach((line, idx) => {
        const fitted = doc.splitTextToSize(line, colW);
        doc.text(fitted[0] || '', leftCX, fy + 14.6 + idx * 3.6, { align: 'center' });
      });
      bLines.forEach((line, idx) => {
        const fitted = doc.splitTextToSize(line, colW);
        doc.text(fitted[0] || '', rightCX, fy + 14.6 + idx * 3.6, { align: 'center' });
      });

      fy += famH + 3.0;
    }

    // 3. Cute Kids' Invitation (Little Hearts Invite)
    if (hasKids && invite.balManuhar) {
      const quoteText = (invite.balManuhar.quote || '').trim();
      const qLines = quoteText ? doc.splitTextToSize(`"${quoteText}"`, W - 36).slice(0, 3) : [];
      const kidH = 18.5 + qLines.length * 3.6;

      doc.setFillColor(ivoryAlt[0], ivoryAlt[1], ivoryAlt[2]);
      doc.setDrawColor(gold[0], gold[1], gold[2]);
      doc.setLineWidth(0.34);
      doc.roundedRect(12.5, fy, W - 25, kidH, 2.8, 2.8, 'FD');

      // Cute decorative heart-confetti dots
      doc.setFillColor(coverBg[0], coverBg[1], coverBg[2]);
      doc.circle(CX - 3.4, fy + 4.4, 1.0, 'F');
      doc.setFillColor(gold[0], gold[1], gold[2]);
      doc.circle(CX, fy + 3.9, 1.3, 'F');
      doc.setFillColor(coverBg[0], coverBg[1], coverBg[2]);
      doc.circle(CX + 3.4, fy + 4.4, 1.0, 'F');

      doc.setTextColor(coverBg[0], coverBg[1], coverBg[2]);
      drawCenteredTrackedText(doc, 'LITTLE HEARTS INVITE', CX, fy + 9.2, {
        fontName: 'helvetica',
        fontStyle: 'bold',
        fontSize: 4.8,
        trackingMm: 0.36,
        maxSafeWidth: W - 32,
      });

      if (qLines.length > 0) {
        doc.setFont('times', 'italic');
        doc.setFontSize(8.4);
        doc.setTextColor(ink[0], ink[1], ink[2]);
        doc.text(qLines, CX, fy + 14.0, { align: 'center' });
      }

      if (invite.balManuhar.kidsNames?.trim()) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.1);
        doc.setTextColor(coverBg[0], coverBg[1], coverBg[2]);
        doc.text(
          `With love: ${invite.balManuhar.kidsNames.trim()}`,
          CX,
          fy + kidH - 3.4,
          { align: 'center' }
        );
      }
    }

    // Place the single 26mm × 26mm QR code strictly above the diamond divider (>=5mm gap)
    drawFinalQrAndClosingFooter(131.5);
  } else {
    // Dedicated clean final keepsake page hosting the single 26mm × 26mm QR code
    doc.addPage([W, H], 'portrait');
    doc.setFillColor(ivory[0], ivory[1], ivory[2]);
    doc.rect(0, 0, W, H, 'F');
    drawDoubleIvoryFrame(doc, W, H, gold);

    doc.setTextColor(coverBg[0], coverBg[1], coverBg[2]);
    drawCenteredTrackedText(doc, 'INTERACTIVE INVITE & RSVP', CX, 38, {
      fontName: 'helvetica',
      fontStyle: 'bold',
      fontSize: 6.2,
      trackingMm: 0.48,
      maxSafeWidth: SAFE_W,
    });
    drawFloralDivider(doc, CX, 43, 22, gold);

    doc.setFont('times', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(ink[0], ink[1], ink[2]);
    doc.text(invite.coupleTitle, CX, 68, { align: 'center' });

    doc.setFont('times', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(muted[0], muted[1], muted[2]);
    doc.text('We eagerly await your presence & blessings', CX, 76, { align: 'center' });

    drawFinalQrAndClosingFooter(112);
  }

  const safeSlug = (invite.slug || 'wedding-invitation')
    .replace(/[^a-z0-9-]+/gi, '-')
    .toLowerCase();
  doc.save(`${safeSlug}-keepsake-9x16.pdf`);
}
