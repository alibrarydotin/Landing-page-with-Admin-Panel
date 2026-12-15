import { useState } from 'react';
import { MenuItem } from '../types/oms';
import { DishIllustration } from './DishIllustration';

interface MenuThumbnailProps {
  item: MenuItem;
  className?: string;
}

export function MenuThumbnail({ item, className = 'w-full h-full' }: MenuThumbnailProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const imgSrc = item.image?.trim() || '';
  if (imgSrc && failedSrc !== imgSrc) {
    return (
      <img
        src={imgSrc}
        alt={item.name}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(imgSrc)}
        className={`${className} object-cover ${item.available ? 'opacity-100' : 'opacity-45 grayscale'}`}
      />
    );
  }

  return <DishIllustration item={item} className={className} />;
}
