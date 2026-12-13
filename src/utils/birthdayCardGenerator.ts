export interface BirthdayCardTheme {
  id: string;
  name: string;
  bgStart: string;
  bgEnd: string;
  accent: string;
  secondary: string;
  textColor: string;
  subTextColor: string;
}

export const BIRTHDAY_CARD_THEMES: BirthdayCardTheme[] = [
  {
    id: 'royal-berry',
    name: 'Royal Berry Velvet',
    bgStart: '#FFF5F7',
    bgEnd: '#FFD9E2',
    accent: '#A5374F',
    secondary: '#5C2E14',
    textColor: '#2B1217',
    subTextColor: '#66343F',
  },
  {
    id: 'belgian-gold',
    name: 'Belgian Chocolate & Gold',
    bgStart: '#411902',
    bgEnd: '#6E3515',
    accent: '#F6C46D',
    secondary: '#FFE6D8',
    textColor: '#FFF8F0',
    subTextColor: '#F3D7C3',
  },
  {
    id: 'pistachio-rose',
    name: 'Pistachio Rose Garden',
    bgStart: '#F2F9F1',
    bgEnd: '#D8ECD6',
    accent: '#2B5E2E',
    secondary: '#D95B7A',
    textColor: '#192F1A',
    subTextColor: '#3E5E40',
  },
  {
    id: 'mango-saffron',
    name: 'Saffron Mango Sunshine',
    bgStart: '#FFF9E8',
    bgEnd: '#FDE3A7',
    accent: '#B45309',
    secondary: '#7C2D12',
    textColor: '#3B1D04',
    subTextColor: '#754116',
  },
  {
    id: 'midnight-celebration',
    name: 'Midnight Confetti Luxe',
    bgStart: '#182538',
    bgEnd: '#2B3E59',
    accent: '#F59E0B',
    secondary: '#F9A8D4',
    textColor: '#F8FAFC',
    subTextColor: '#CBD5E1',
  },
  {
    id: 'vanilla-caramel',
    name: 'Madagascar Vanilla Caramel',
    bgStart: '#FFFDF7',
    bgEnd: '#F5DFC6',
    accent: '#8B4513',
    secondary: '#C96A24',
    textColor: '#2E1809',
    subTextColor: '#63412B',
  },
];

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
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

export interface GeneratedBirthdayCard {
  dataUrl: string;
  theme: BirthdayCardTheme;
  quote: string;
  whatsappText: string;
}

export function generateUniqueBirthdayCard(params: {
  customerName: string;
  quote: string;
  offerCode: string;
  offerText: string;
  storeName?: string;
  seedOffset?: number;
}): GeneratedBirthdayCard {
  const {
    customerName,
    quote,
    offerCode,
    offerText,
    storeName = 'One More Scoop — Renukoot',
    seedOffset = Math.floor(Math.random() * 1000),
  } = params;

  const theme = BIRTHDAY_CARD_THEMES[Math.abs(seedOffset) % BIRTHDAY_CARD_THEMES.length];

  const width = 900;
  const height = 600;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    return {
      dataUrl: '',
      theme,
      quote,
      whatsappText: `Happy Birthday ${customerName}! ${quote} Enjoy ${offerText} with code ${offerCode} at ${storeName}.`,
    };
  }

  // Gradient background
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, theme.bgStart);
  grad.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Decorative unique confetti circles & arches
  const rng = (i: number) => {
    const x = Math.sin(seedOffset * 13.7 + i * 71.3) * 10000;
    return x - Math.floor(x);
  };

  for (let i = 0; i < 24; i++) {
    const cx = rng(i) * width;
    const cy = rng(i + 30) * height;
    const r = 6 + rng(i + 60) * 18;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? theme.accent : theme.secondary;
    ctx.globalAlpha = 0.14;
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Inner refined border frame
  ctx.strokeStyle = theme.accent;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, width - 56, height - 56);
  ctx.globalAlpha = 1;

  // Top Storefront Brand Kicker
  ctx.fillStyle = theme.accent;
  ctx.font = '600 18px Raleway, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(storeName.toUpperCase(), width / 2, 82);

  // Decorative Celebration Cake / Scoop Emblem
  ctx.fillStyle = theme.accent;
  ctx.beginPath();
  ctx.arc(width / 2, 132, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = theme.bgStart;
  ctx.font = '700 24px Georgia, serif';
  ctx.fillText('★', width / 2, 141);

  // Main Headline
  ctx.fillStyle = theme.textColor;
  ctx.font = '700 50px "Playfair Display", Georgia, serif';
  ctx.fillText(`Happy Birthday, ${customerName}!`, width / 2, 218);

  // Unique Quote (wrapped cleanly)
  ctx.fillStyle = theme.subTextColor;
  ctx.font = 'italic 500 24px Georgia, serif';
  const quoteLines = wrapLines(ctx, `“${quote}”`, 700).slice(0, 3);
  quoteLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, 276 + idx * 36);
  });

  // Gift Voucher Box
  const boxY = 408;
  ctx.fillStyle = theme.accent;
  ctx.globalAlpha = 0.14;
  ctx.beginPath();
  ctx.roundRect(140, boxY, width - 280, 114, 16);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(140, boxY, width - 280, 114, 16);
  ctx.stroke();

  ctx.fillStyle = theme.textColor;
  ctx.font = '600 18px Raleway, sans-serif';
  ctx.fillText(offerText, width / 2, boxY + 42);

  ctx.fillStyle = theme.accent;
  ctx.font = '700 28px "Red Hat Mono", monospace';
  ctx.fillText(`CODE: ${offerCode}`, width / 2, boxY + 86);

  // Bottom signature
  ctx.fillStyle = theme.subTextColor;
  ctx.font = '500 15px Raleway, sans-serif';
  ctx.fillText('Hindalco Shopping Mall, Renukoot · Artisanal Gelato, Cakes, Pasta & Cold Coffee', width / 2, 554);

  const whatsappText = [
    `🎂 *Happy Birthday, ${customerName}!* 🎉`,
    '',
    `“${quote}”`,
    '',
    `🎁 *Your Birthday Gift from ${storeName}:*`,
    `${offerText}`,
    `Use Code: *${offerCode}*`,
    '',
    'We would love to celebrate with you today! 🍨✨',
  ].join('\n');

  return {
    dataUrl: canvas.toDataURL('image/png'),
    theme,
    quote,
    whatsappText,
  };
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
