import { formatOrderDateTimeParts } from '../utils/occasionCalendar';

interface OrderDateTimeBadgeProps {
  value?: string | Date;
  recordId?: string;
  className?: string;
  variant?: 'admin' | 'storefront';
}

export function OrderDateTimeBadge({
  value,
  recordId,
  className = '',
  variant = 'admin',
}: OrderDateTimeBadgeProps) {
  const { date, time } = formatOrderDateTimeParts(value, recordId);

  const dateCls =
    variant === 'storefront'
      ? 'font-semibold tracking-wide text-[#411902]'
      : 'font-label font-semibold tracking-wide text-light-primary';

  const sepCls =
    variant === 'storefront'
      ? 'mx-1 text-[#A69288] font-normal'
      : 'mx-1 text-light-outline font-normal';

  const timeCls =
    variant === 'storefront'
      ? 'font-mono font-semibold text-[#A5374F] tabular-nums'
      : 'font-mono font-semibold text-light-secondary tabular-nums';

  return (
    <span className={`inline-flex items-baseline whitespace-nowrap ${className}`}>
      <span className={dateCls}>{date}</span>
      <span className={sepCls} aria-hidden="true">
        /
      </span>
      <span className={timeCls}>{time}</span>
    </span>
  );
}
