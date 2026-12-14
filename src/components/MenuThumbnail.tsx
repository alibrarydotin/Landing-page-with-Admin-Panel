import { useState } from 'react';
import { MenuItem } from '../types/oms';
import { DishIllustration } from './DishIllustration';

interface MenuThumbnailProps {
  item: MenuItem;
  className?: string;
}

export function MenuThumbnail({ item, className = 'w-full h-full' }: MenuThumbnailProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (item.image && failedSrc !== item.image) {
    return (
      <img
        src={item.image}
        alt={item.name}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(item.image ?? null)}
        className={`${className} object-cover ${item.available ? 'opacity-100' : 'opacity-45 grayscale'}`}
      />
    );
  }

  return <DishIllustration item={item} className={className} />;
}
