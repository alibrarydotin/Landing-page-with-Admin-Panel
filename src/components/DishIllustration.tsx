import { MenuItem } from '../types/oms';

interface DishIllustrationProps {
  item: MenuItem;
  className?: string;
}

function hashString(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

/**
 * Renders a distinct, handcrafted gourmet dish illustration for any menu item
 * that doesn't have an uploaded photograph yet, uniquely styled per dish ID,
 * category, and flavor palette.
 */
export function DishIllustration({ item, className = 'w-full h-full' }: DishIllustrationProps) {
  const from = item.artworkColor?.from ?? '#FFF7E8';
  const to = item.artworkColor?.to ?? '#F3E1C8';
  const accent = item.artworkColor?.accent ?? '#5C2E14';
  const note = item.artworkColor?.note ?? item.category;
  const seed = hashString(item.id || item.name);
  const variant = seed % 5;

  const secondaryTint =
    variant === 0
      ? '#FFFFFF'
      : variant === 1
        ? '#FFF4E0'
        : variant === 2
          ? '#FDE9EF'
          : variant === 3
            ? '#F3F8EE'
            : '#F9ECE2';

  const catLower = item.category.toLowerCase();

  return (
    <div
      className={`${className} relative overflow-hidden select-none flex items-center justify-center ${
        item.available ? '' : 'opacity-45 grayscale'
      }`}
      style={{
        background: `radial-gradient(circle at ${25 + (seed % 50)}% ${20 + (seed % 30)}%, ${from} 0%, ${to} 100%)`,
      }}
    >
      {/* Subtle decorative table pattern */}
      <svg
        viewBox="0 0 320 240"
        className="w-full h-full"
        role="img"
        aria-label={`${item.name} gourmet artwork`}
      >
        <defs>
          <radialGradient id={`shadow-${item.id}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={accent} stopOpacity="0.22" />
            <stop offset="100%" stopColor={accent} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`cup-${item.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="100%" stopColor={from} stopOpacity="0.95" />
          </linearGradient>
        </defs>

        {/* Soft ambient backdrop rings unique to dish */}
        <circle
          cx={56 + (seed % 40)}
          cy={46 + (seed % 25)}
          r={42 + (seed % 18)}
          fill={secondaryTint}
          fillOpacity="0.48"
        />
        <circle
          cx={255 - (seed % 35)}
          cy={185 - (seed % 25)}
          r={52 + (seed % 14)}
          fill={accent}
          fillOpacity="0.08"
        />

        {/* Soft dish cast shadow */}
        <ellipse cx="160" cy="186" rx="88" ry="18" fill={`url(#shadow-${item.id})`} />

        {/* === ICE CREAM ARTWORK === */}
        {catLower.includes('ice') && (
          <g>
            {/* Ceramic Artisan Bowl or Cone */}
            {variant % 2 === 0 ? (
              <>
                <path
                  d="M95 135 Q160 198 225 135 Z"
                  fill={`url(#cup-${item.id})`}
                  stroke={accent}
                  strokeOpacity="0.35"
                  strokeWidth="2"
                />
                <ellipse
                  cx="160"
                  cy="135"
                  rx="65"
                  ry="14"
                  fill={from}
                  stroke={accent}
                  strokeOpacity="0.25"
                  strokeWidth="1.5"
                />
                {/* Dual Scoops */}
                <circle cx="136" cy="112" r="34" fill={accent} fillOpacity="0.88" />
                <circle cx="182" cy="115" r="31" fill={to} stroke={accent} strokeOpacity="0.3" strokeWidth="1.5" />
                <circle cx="160" cy="86" r="29" fill={accent} fillOpacity="0.72" />
                {/* Specular highlight */}
                <path
                  d="M145 73 Q158 64 172 72"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeOpacity="0.65"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                {/* Unique Toppings (nuts, berry, wafer, saffron, chocochips) */}
                {variant === 0 && (
                  <g fill="#FFFFFF" fillOpacity="0.85">
                    <ellipse cx="148" cy="85" rx="4" ry="2.2" transform="rotate(-25 148 85)" />
                    <ellipse cx="168" cy="82" rx="4" ry="2.2" transform="rotate(20 168 82)" />
                    <ellipse cx="130" cy="108" rx="4.5" ry="2.2" transform="rotate(35 130 108)" />
                    <ellipse cx="188" cy="112" rx="4" ry="2" transform="rotate(-15 188 112)" />
                    <ellipse cx="158" cy="98" rx="3.5" ry="2" />
                  </g>
                )}
                {variant === 2 && (
                  <g>
                    {/* Waffle crisp stick */}
                    <rect
                      x="178"
                      y="52"
                      width="14"
                      height="52"
                      rx="4"
                      fill="#C68642"
                      transform="rotate(24 185 78)"
                    />
                    <circle cx="152" cy="70" r="8" fill="#D93B5E" />
                    <path d="M150 61 Q156 54 162 60" stroke="#1E6B43" strokeWidth="2.5" fill="none" />
                  </g>
                )}
                {variant === 4 && (
                  <g>
                    {/* Saffron / mint leaf garnish */}
                    <path d="M160 57 Q174 46 180 58 Q168 66 160 57 Z" fill="#2E7D32" />
                    <path d="M160 57 Q148 45 142 56 Q152 64 160 57 Z" fill="#43A047" />
                    <circle cx="145" cy="96" r="3" fill="#3E1E0A" />
                    <circle cx="171" cy="93" r="3" fill="#3E1E0A" />
                    <circle cx="185" cy="117" r="3" fill="#3E1E0A" />
                  </g>
                )}
              </>
            ) : (
              <>
                {/* Crisp Belgian Waffle Cone */}
                <path d="M126 116 L160 192 L194 116 Z" fill="#D89B5B" stroke="#9C6226" strokeWidth="2" />
                <path
                  d="M136 135 L184 135 M144 154 L176 154 M152 172 L168 172 M146 118 L166 178 M174 118 L154 178"
                  stroke="#A86B2B"
                  strokeWidth="1.2"
                  strokeOpacity="0.6"
                />
                {/* Stacked Scoops */}
                <circle cx="160" cy="108" r="36" fill={accent} fillOpacity="0.84" />
                <circle cx="160" cy="72" r="28" fill={secondaryTint} stroke={accent} strokeOpacity="0.4" strokeWidth="1.5" />
                {/* Sauce drip */}
                <path
                  d="M138 72 Q145 92 152 76 Q160 98 168 78 Q176 90 182 72"
                  fill="none"
                  stroke={accent}
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
                <circle cx="160" cy="43" r="7" fill="#C62828" />
              </>
            )}
          </g>
        )}

        {/* === COLD COFFEE ARTWORK === */}
        {catLower.includes('coffee') && (
          <g>
            {/* Tall Café Glass */}
            <path
              d="M120 68 L130 184 Q160 192 190 184 L200 68 Z"
              fill="#FFFFFF"
              fillOpacity="0.65"
              stroke={accent}
              strokeOpacity="0.35"
              strokeWidth="2"
            />
            {/* Layered Espresso & Milk Gradient */}
            <path
              d="M125 92 L133 178 Q160 185 187 178 L195 92 Z"
              fill={accent}
              fillOpacity={0.68 + variant * 0.05}
            />
            {/* Cold Foam Layer */}
            <path
              d="M121 72 L125 96 Q160 103 195 96 L199 72 Z"
              fill="#FFFDF9"
            />
            {/* Whipped Dome / Ice Cubes */}
            <ellipse cx="160" cy="72" rx="39" ry="12" fill="#FFFDF9" stroke={accent} strokeOpacity="0.2" strokeWidth="1.5" />
            <rect x="140" y="114" width="16" height="16" rx="3" fill="#FFFFFF" fillOpacity="0.28" transform="rotate(14 148 122)" />
            <rect x="166" y="128" width="15" height="15" rx="3" fill="#FFFFFF" fillOpacity="0.24" transform="rotate(-18 173 135)" />
            {/* Metal Straw */}
            <line
              x1="172"
              y1="38"
              x2="156"
              y2="165"
              stroke={accent}
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeOpacity="0.85"
            />
            {/* Caramel drizzle / Cookie / Cocoa dust */}
            <path
              d="M135 70 Q148 62 160 72 Q172 80 184 69"
              fill="none"
              stroke={accent}
              strokeWidth="3"
              strokeLinecap="round"
            />
            {variant >= 2 && (
              <rect
                x="170"
                y="49"
                width="26"
                height="16"
                rx="3"
                fill="#B56B2D"
                transform="rotate(18 183 57)"
              />
            )}
          </g>
        )}

        {/* === PASTA ARTWORK === */}
        {catLower.includes('pasta') && (
          <g>
            {/* Artisan Stoneware Bowl */}
            <ellipse cx="160" cy="126" rx="78" ry="44" fill="#FFFFFF" stroke={accent} strokeOpacity="0.3" strokeWidth="2.5" />
            <ellipse cx="160" cy="126" rx="64" ry="34" fill={accent} fillOpacity="0.22" />
            {/* Rich Sauce Swirl */}
            <ellipse cx="160" cy="126" rx="56" ry="29" fill={accent} fillOpacity="0.72" />
            {/* Pasta Shapes (Penne / Fusilli / Macaroni / Spaghetti) */}
            {variant % 2 === 0 ? (
              <g fill="#F6D07A" stroke="#C88D2A" strokeWidth="1.2">
                <rect x="118" y="112" width="26" height="10" rx="4" transform="rotate(-18 131 117)" />
                <rect x="148" y="106" width="26" height="10" rx="4" transform="rotate(14 161 111)" />
                <rect x="174" y="114" width="25" height="10" rx="4" transform="rotate(-28 186 119)" />
                <rect x="128" y="128" width="26" height="10" rx="4" transform="rotate(22 141 133)" />
                <rect x="158" y="130" width="26" height="10" rx="4" transform="rotate(-12 171 135)" />
                <rect x="140" y="119" width="25" height="10" rx="4" transform="rotate(5 152 124)" />
              </g>
            ) : (
              <g fill="none" stroke="#F8D684" strokeWidth="4.5" strokeLinecap="round">
                <path d="M118 122 Q145 102 175 118 Q195 128 165 138 Q130 144 124 128" />
                <path d="M128 112 Q162 128 192 114" />
                <path d="M132 134 Q160 116 190 132" />
              </g>
            )}
            {/* Herbs, Olives & Parmesan */}
            <circle cx="145" cy="115" r="4.5" fill="#2A1F1D" />
            <circle cx="176" cy="126" r="4.5" fill="#2A1F1D" />
            <path d="M160 108 Q170 96 177 107 Q167 115 160 108 Z" fill="#2E7D32" />
            <path d="M158 109 Q148 98 141 108 Q151 116 158 109 Z" fill="#388E3C" />
            {/* Steam Wisps */}
            <path d="M136 74 Q142 62 136 52" fill="none" stroke={accent} strokeOpacity="0.35" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M160 68 Q166 56 160 46" fill="none" stroke={accent} strokeOpacity="0.35" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M184 74 Q190 62 184 52" fill="none" stroke={accent} strokeOpacity="0.35" strokeWidth="2.5" strokeLinecap="round" />
          </g>
        )}

        {/* === CAKES & PASTRIES ARTWORK === */}
        {catLower.includes('cake') && (
          <g>
            {/* Cake Plate */}
            <ellipse cx="160" cy="166" rx="76" ry="18" fill="#FFFFFF" stroke={accent} strokeOpacity="0.3" strokeWidth="2" />
            {variant % 2 === 0 ? (
              <>
                {/* Whole Celebration Cake */}
                <rect x="108" y="96" width="104" height="66" rx="8" fill={accent} fillOpacity="0.86" />
                <rect x="108" y="122" width="104" height="10" fill="#FFFDF9" fillOpacity="0.85" />
                <ellipse cx="160" cy="96" rx="52" ry="14" fill="#FFFDF9" />
                {/* Glaze drips */}
                <path
                  d="M112 99 Q120 118 128 102 Q138 122 148 104 Q160 124 172 103 Q184 120 194 102 Q204 114 208 98"
                  fill="none"
                  stroke={accent}
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                {/* Rosettes & Berry Crown */}
                <circle cx="144" cy="90" r="8" fill="#D93B5E" />
                <circle cx="160" cy="86" r="9" fill="#B71C1C" />
                <circle cx="176" cy="90" r="8" fill="#D93B5E" />
                <path d="M160 76 Q168 68 174 75" stroke="#2E7D32" strokeWidth="2.5" fill="none" />
              </>
            ) : (
              <>
                {/* Artisanal Pastry / Cheesecake Slice */}
                <polygon points="104,158 214,158 214,104 104,122" fill={accent} fillOpacity="0.84" />
                <polygon points="104,122 214,104 188,80 104,102" fill="#FFFDF9" />
                <line x1="104" y1="138" x2="214" y2="128" stroke="#FFFDF9" strokeWidth="7" />
                <line x1="104" y1="154" x2="214" y2="152" stroke="#C68642" strokeWidth="6" />
                <circle cx="176" cy="92" r="9" fill="#D93B5E" />
              </>
            )}
          </g>
        )}

        {/* === WAFFLES & BROWNIES ARTWORK === */}
        {catLower.includes('waffle') && (
          <g>
            {/* Dessert Platter */}
            <ellipse cx="160" cy="158" rx="80" ry="24" fill="#FFFFFF" stroke={accent} strokeOpacity="0.28" strokeWidth="2" />
            {variant % 2 === 0 ? (
              <>
                {/* Crisp Belgian Waffle */}
                <ellipse cx="160" cy="134" rx="64" ry="34" fill="#DDA04B" stroke="#A66B20" strokeWidth="2.5" />
                {/* Waffle Grid Pockets */}
                <g fill="#B67626" fillOpacity="0.72">
                  <rect x="122" y="118" width="16" height="10" rx="2" />
                  <rect x="144" y="114" width="16" height="10" rx="2" />
                  <rect x="166" y="114" width="16" height="10" rx="2" />
                  <rect x="188" y="118" width="14" height="10" rx="2" />
                  <rect x="124" y="134" width="16" height="10" rx="2" />
                  <rect x="146" y="130" width="16" height="10" rx="2" />
                  <rect x="168" y="130" width="16" height="10" rx="2" />
                  <rect x="148" y="146" width="16" height="9" rx="2" />
                </g>
                {/* Vanilla Scoop + Chocolate Zigzag Drizzle */}
                <circle cx="160" cy="108" r="24" fill="#FFFDF7" stroke={accent} strokeOpacity="0.25" strokeWidth="1.5" />
                <path
                  d="M114 134 Q138 118 160 132 Q182 144 206 126"
                  fill="none"
                  stroke={accent}
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
                <circle cx="168" cy="92" r="6" fill="#D93B5E" />
              </>
            ) : (
              <>
                {/* Warm Fudgy Brownie Stack */}
                <rect x="114" y="106" width="92" height="52" rx="8" fill="#4A220F" />
                <rect x="122" y="96" width="76" height="18" rx="6" fill="#632E14" />
                {/* Glossy Ganache Drip */}
                <path
                  d="M118 108 Q132 128 144 112 Q158 134 172 114 Q186 128 202 108"
                  fill="none"
                  stroke={accent}
                  strokeWidth="6"
                  strokeLinecap="round"
                />
                {/* Scoop on top + Walnut pieces */}
                <circle cx="160" cy="88" r="21" fill="#FFF7E8" stroke="#D7C2B9" strokeWidth="1.5" />
                <ellipse cx="140" cy="116" rx="5" ry="3" fill="#C68B53" />
                <ellipse cx="178" cy="118" rx="5" ry="3" fill="#C68B53" />
              </>
            )}
          </g>
        )}

        {/* === CUSTOM CATEGORY FALLBACK === */}
        {!catLower.includes('ice') &&
          !catLower.includes('coffee') &&
          !catLower.includes('pasta') &&
          !catLower.includes('cake') &&
          !catLower.includes('waffle') && (
            <g>
              <circle cx="160" cy="116" r="50" fill="#FFFFFF" fillOpacity="0.88" stroke={accent} strokeOpacity="0.3" strokeWidth="2" />
              <circle cx="160" cy="116" r="34" fill={accent} fillOpacity="0.18" />
              <circle cx="160" cy="116" r="18" fill={accent} fillOpacity="0.72" />
            </g>
          )}
      </svg>

      {/* Clean Subtle Flavor Note Ribbon at Bottom-Left */}
      <span
        className="absolute bottom-2.5 left-2.5 max-w-[54%] truncate px-2.5 py-1 rounded-md font-label text-label-sm backdrop-blur-[2px]"
        style={{
          backgroundColor: '#FFFFFFD9',
          color: accent,
        }}
      >
        {note}
      </span>
    </div>
  );
}
