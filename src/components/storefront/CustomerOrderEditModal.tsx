import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Lock, Minus, PencilLine, Plus, Trash2, X } from 'lucide-react';
import { StoreSettings } from '../../types/oms';
import { CartItem, OrderRecord } from '../../types/storefront';
import {
  formatEditWindowBadge,
  getEffectiveNowMs,
  getOrderLockState,
} from '../../utils/orderLockTimer';

interface CustomerOrderEditModalProps {
  open: boolean;
  order: OrderRecord | null;
  settings?: StoreSettings;
  onClose: () => void;
  onSave: (
    order: OrderRecord,
    updatedItems: CartItem[],
    newSubtotal: number,
    newTotal: number
  ) => void;
}

export function CustomerOrderEditModal({
  open,
  order,
  settings,
  onClose,
  onSave,
}: CustomerOrderEditModalProps) {
  const [draftItems, setDraftItems] = useState<CartItem[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => getEffectiveNowMs());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !order) return;
    setDraftItems(order.items.map((item) => ({ ...item })));
    setError(null);
    setNowMs(getEffectiveNowMs());
    const id = window.setInterval(() => setNowMs(getEffectiveNowMs()), 1000);
    return () => window.clearInterval(id);
  }, [open, order]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const lockState = useMemo(() => {
    if (!order) return null;
    return getOrderLockState(
      {
        id: order.id.startsWith('#') ? order.id : `#${order.id}`,
        outletId: order.outletId || 'outlet-01',
        channel: order.channel || 'Website',
        fulfillment: order.fulfillment,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        address: order.address,
        itemsSummary: '',
        items: [],
        total: order.total,
        status: order.status || 'Queued',
        createdAt: order.createdAt,
        prepMinutesElapsed: 0,
        paymentMethod: order.paymentMethod,
        modifyWindowMinutes: order.modifyWindowMinutes,
        modifyDeadlineIso: order.modifyDeadlineIso,
        modifyLocked: order.modifyLocked,
        modifyLockedAtIso: order.modifyLockedAtIso,
        isMorningPreOrder: order.isMorningPreOrder,
        preOrderOpenAtIso: order.preOrderOpenAtIso,
        preOrderConfirmedAtIso: order.preOrderConfirmedAtIso,
        preOrderConfirmedBy: order.preOrderConfirmedBy,
      },
      settings,
      nowMs
    );
  }, [order, settings, nowMs]);

  if (!open || !order || !lockState) return null;

  const newSubtotal = draftItems.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
  const newTotal = Math.max(
    0,
    newSubtotal - (order.discountAmount || 0) - (order.loyaltyDiscount || 0) + (order.packagingFee || 0)
  );
  const editBadgeLabel = formatEditWindowBadge(lockState, order.preOrderOpenAtIso);

  const handleQtyChange = (cartItemId: string, delta: number) => {
    setError(null);
    setDraftItems((prev) =>
      prev.map((item) =>
        item.cartItemId === cartItemId
          ? { ...item, qty: Math.max(1, Math.min(50, item.qty + delta)) }
          : item
      )
    );
  };

  const handleNoteChange = (cartItemId: string, value: string) => {
    setDraftItems((prev) =>
      prev.map((item) =>
        item.cartItemId === cartItemId ? { ...item, giftNote: value } : item
      )
    );
  };

  const handleRemove = (cartItemId: string) => {
    if (draftItems.length <= 1) {
      setError('Keep at least 1 item on the order, or contact our POS Cashier to cancel.');
      return;
    }
    setError(null);
    setDraftItems((prev) => prev.filter((item) => item.cartItemId !== cartItemId));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (lockState.isLocked) {
      setError('This 25-minute modification window has ended. The order is now locked.');
      return;
    }
    if (draftItems.length === 0) {
      setError('Please keep at least one item in your order.');
      return;
    }
    onSave(order, draftItems, newSubtotal, newTotal);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Edit Order ${order.id}`}
      className="fixed inset-0 z-[110] bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] bg-[#FFFDF9] rounded-t-3xl sm:rounded-3xl border border-[#D7C2B9] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-[#2C150D] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#F5D8A8]">
                <PencilLine className="w-3.5 h-3.5" />
                <span>Edit Order #{order.id}</span>
              </span>
              {!lockState.isLocked ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#C98A1A]/25 border border-[#F5D8A8]/40 text-[#FEF3C7] text-[10.5px] font-mono font-bold tabular-nums">
                  <Clock className="w-3 h-3 shrink-0" />
                  <span>{editBadgeLabel}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 text-white text-[10.5px] font-bold">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>Locked</span>
                </span>
              )}
            </div>
            <p className="text-xs text-white/75 mt-1">
              Update quantities or add special instructions before the modification window closes.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit modal"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
            {lockState.isLocked && (
              <div className="rounded-xl bg-[#F5EFE6] border border-[#D7C2B9] px-3.5 py-2.5 text-xs text-[#52443D] flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#A5374F] shrink-0" />
                <span>
                  This modification window has closed. Call our POS Cashier if you still need help.
                </span>
              </div>
            )}

            {draftItems.map((item) => (
              <div
                key={item.cartItemId}
                className="rounded-2xl bg-white border border-[#E5D5C8] p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#1D1B17] leading-snug">{item.name}</p>
                    <p className="text-[11px] font-mono text-[#7A6961] mt-0.5 tabular-nums">
                      ₹{item.unitPrice.toLocaleString('en-IN')} each · Subtotal ₹
                      {(item.unitPrice * item.qty).toLocaleString('en-IN')}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={lockState.isLocked}
                    onClick={() => handleRemove(item.cartItemId)}
                    aria-label={`Remove ${item.name}`}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center rounded-full border border-[#D7C2B9] bg-[#FAF6F0] p-0.5">
                    <button
                      type="button"
                      disabled={lockState.isLocked || item.qty <= 1}
                      onClick={() => handleQtyChange(item.cartItemId, -1)}
                      aria-label="Decrease quantity"
                      className="w-7 h-7 rounded-full hover:bg-white flex items-center justify-center text-[#411902] disabled:opacity-40 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-8 text-center font-mono text-xs font-bold tabular-nums text-[#1D1B17]">
                      {item.qty}
                    </span>
                    <button
                      type="button"
                      disabled={lockState.isLocked}
                      onClick={() => handleQtyChange(item.cartItemId, 1)}
                      aria-label="Increase quantity"
                      className="w-7 h-7 rounded-full hover:bg-white flex items-center justify-center text-[#411902] disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  disabled={lockState.isLocked}
                  value={item.giftNote || ''}
                  onChange={(e) => handleNoteChange(item.cartItemId, e.target.value)}
                  placeholder="Optional note (e.g., Cake message, less sugar, packing instruction)"
                  maxLength={240}
                  className="w-full px-3 py-2 rounded-xl border border-[#E5D5C8] bg-[#FAF6F0]/60 text-xs text-[#1D1B17] focus:outline-none focus:border-[#411902] disabled:opacity-50"
                />
              </div>
            ))}

            {error && <p className="text-xs font-semibold text-[#B91C1C]">{error}</p>}
          </div>

          <div className="px-5 py-4 bg-white border-t border-[#D7C2B9]/80 flex flex-col gap-3 shrink-0">
            <div className="flex items-center justify-between text-sm font-bold text-[#1D1B17]">
              <span>Updated Order Total</span>
              <span className="font-mono tabular-nums text-[#411902]">
                ₹{newTotal.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="py-2.5 rounded-full border border-[#D7C2B9] text-xs font-semibold text-[#411902] hover:bg-[#FAF6F0] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={lockState.isLocked}
                className="py-2.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-bold disabled:opacity-45 cursor-pointer"
              >
                Save Order Changes
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
