import { Heart } from 'lucide-react';
import { LandingThemeSettings, MenuItem } from '../../types/oms';
import {
  getButtonInlineStyle,
  getCardEffectClasses,
  getCardInlineStyle,
} from '../../utils/themeEffects';
import { MenuThumbnail } from '../MenuThumbnail';

interface ProductCardProps {
  item: MenuItem;
  isFavorite: boolean;
  theme?: LandingThemeSettings;
  onToggleFavorite: (id: string) => void;
  onQuickAdd: (item: MenuItem) => void;
  onCustomize: (item: MenuItem) => void;
}

export function ProductCard({
  item,
  isFavorite,
  theme,
  onToggleFavorite,
  onQuickAdd,
  onCustomize,
}: ProductCardProps) {
  const dietaryText = item.dietary.slice(0, 3).join(' · ');
  const cardCls = theme
    ? getCardEffectClasses(theme)
    : 'border border-[#D7C2B9]/75 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md rounded-2xl bg-white';
  const cardStyle = theme ? getCardInlineStyle(theme) : undefined;
  const btnStyle = theme ? getButtonInlineStyle(theme, 'primary') : undefined;

  return (
    <article
      className={`group overflow-hidden flex flex-col justify-between ${cardCls}`}
      style={cardStyle}
    >
      <div>
        <div
          role="button"
          tabIndex={0}
          onClick={() => onCustomize(item)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onCustomize(item);
            }
          }}
          className="relative aspect-[4/3] w-full overflow-hidden bg-[#F9F3EB] cursor-pointer"
        >
          <MenuThumbnail
            item={item}
            className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(item.id);
            }}
            aria-label={isFavorite ? `Remove ${item.name} from favorites` : `Save ${item.name} to favorites`}
            className="absolute top-3 right-3 w-10 h-10 rounded-full bg-white/95 backdrop-blur-sm border border-[#D7C2B9]/50 shadow-sm flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
          >
            <Heart
              className={`w-4.5 h-4.5 transition-colors ${
                isFavorite ? 'fill-[#A5374F] text-[#A5374F]' : 'text-[#52443D]'
              }`}
            />
          </button>
        </div>

        <div className="px-5 pt-4 pb-3 flex flex-col gap-1.5">
          <p className="text-xs font-medium tracking-wide truncate">
            <span
              className="font-semibold"
              style={{ color: theme?.secondaryColor || '#A5374F' }}
            >
              {item.category}
            </span>
            {dietaryText && (
              <>
                <span className="text-[#85746C] mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#85746C]">{dietaryText}</span>
              </>
            )}
          </p>

          <h3
            onClick={() => onCustomize(item)}
            className="font-display text-lg font-bold text-[#1D1B17] leading-snug cursor-pointer transition-colors"
            style={
              theme?.displayFont
                ? { fontFamily: `"${theme.displayFont}", Georgia, serif` }
                : undefined
            }
          >
            {item.name}
          </h3>

          <p className="text-sm text-[#52443D] leading-relaxed line-clamp-2 min-h-[40px]">
            {item.description}
          </p>
        </div>
      </div>

      <div className="mx-5 pt-3 pb-4 border-t border-[#D7C2B9]/55 flex items-center justify-between gap-3">
        <div className="flex flex-col">
          <span className="font-mono text-base font-bold text-[#1D1B17] tabular-nums leading-tight">
            ₹{item.price}
          </span>
          <button
            type="button"
            onClick={() => onCustomize(item)}
            className="text-xs text-[#85746C] hover:text-[#411902] text-left cursor-pointer underline-offset-2 hover:underline mt-0.5 whitespace-nowrap"
          >
            Customise options
          </button>
        </div>

        <button
          type="button"
          onClick={() => onQuickAdd(item)}
          className={`px-5 py-2.5 text-xs font-semibold transition-all hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer ${
            btnStyle ? '' : 'rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white'
          }`}
          style={btnStyle}
        >
          Add to Cart
        </button>
      </div>
    </article>
  );
}
