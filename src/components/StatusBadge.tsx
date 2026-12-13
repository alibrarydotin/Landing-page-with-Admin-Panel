import { OrderStatus } from '../types/oms';

interface StatusBadgeProps {
  status: OrderStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const styles: Record<OrderStatus, string> = {
    Queued: 'bg-info-container text-on-info-container',
    Preparing: 'bg-warning-container text-on-warning-container',
    Ready: 'bg-light-secondary-container text-light-on-secondary-container',
    Delivering: 'bg-success-container text-on-success-container',
    Completed: 'bg-success-container text-on-success-container',
  };

  return (
    <span
      className={`inline-flex items-center px-gutter-md py-gutter-xs rounded-full font-label text-label-sm whitespace-nowrap shrink-0 ${styles[status]}`}
    >
      {status}
    </span>
  );
}
