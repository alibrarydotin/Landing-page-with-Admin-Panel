import { OrderStatus } from '../types/oms';

interface StatusBadgeProps {
  status: OrderStatus;
}

const STATUS_META: Record<
  OrderStatus,
  { label: string; classes: string }
> = {
  Queued: {
    label: 'New · Queued',
    classes: 'bg-[#FFE4E6] text-[#9F1239] border border-[#FDA4AF]/80',
  },
  Preparing: {
    label: 'Preparing',
    classes: 'bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D]/85',
  },
  Ready: {
    label: 'Ready',
    classes: 'bg-[#D1FAE5] text-[#065F46] border border-[#6EE7B7]/85',
  },
  Delivering: {
    label: 'Out for Delivery',
    classes: 'bg-[#DBEAFE] text-[#1E40AF] border border-[#93C5FD]/85',
  },
  Completed: {
    label: 'Completed',
    classes: 'bg-[#ECFDF5] text-[#166534] border border-[#BBF7D0]/85',
  },
  Cancelled: {
    label: 'Cancelled',
    classes: 'bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5]/90',
  },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm font-semibold whitespace-nowrap shrink-0 ${meta.classes}`}
    >
      {meta.label}
    </span>
  );
}
