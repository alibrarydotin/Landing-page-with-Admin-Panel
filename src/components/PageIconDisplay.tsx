import React from 'react';
import { clampIconSizePx, isImageIconValue } from '../utils/customPages';

interface PageIconDisplayProps {
  icon?: string;
  sizePx?: number;
  filled?: boolean;
  className?: string;
  alt?: string;
}

export const PageIconDisplay: React.FC<PageIconDisplayProps> = ({
  icon = 'auto_awesome',
  sizePx = 18,
  filled = false,
  className = '',
  alt = '',
}) => {
  const safePx = clampIconSizePx(sizePx, 18);

  if (isImageIconValue(icon)) {
    return (
      <img
        src={icon}
        alt={alt}
        referrerPolicy="no-referrer"
        style={{ width: `${safePx}px`, height: `${safePx}px` }}
        className={`object-contain shrink-0 rounded-xs ${className}`}
      />
    );
  }

  return (
    <span
      className={`material-symbols-outlined shrink-0 leading-none select-none inline-flex items-center justify-center ${
        filled ? 'material-symbols-filled' : ''
      } ${className}`}
      style={{
        fontSize: `${safePx}px`,
        width: `${safePx}px`,
        height: `${safePx}px`,
      }}
      aria-hidden="true"
    >
      {icon}
    </span>
  );
};
