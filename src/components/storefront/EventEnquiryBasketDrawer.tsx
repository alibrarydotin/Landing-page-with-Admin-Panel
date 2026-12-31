import React, { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Sparkles, Trash2, Users, X } from 'lucide-react';
import { saveCustomerEnquiry } from '../../services/eventManagementService';
import { CustomerEnquiryDoc } from '../../types/oms';
import { EventEnquiryBasketItem } from '../../types/storefront';

interface EventEnquiryBasketDrawerProps {
  open: boolean;
  items: EventEnquiryBasketItem[];
  customerUid?: string | null;
  defaultName?: string;
  defaultPhone?: string;
  defaultEmail?: string;
  isEmailVerified?: boolean;
  onClose: () => void;
  onRemoveItem: (lineId: string) => void;
  onClearBasket: () => void;
  onSubmitted: (enquiryCode: string) => void;
}

export const EventEnquiryBasketDrawer: React.FC<EventEnquiryBasketDrawerProps> = ({
  open,
  items,
  customerUid,
  defaultName = '',
  defaultPhone = '',
  defaultEmail = '',
  isEmailVerified = false,
  onClose,
  onRemoveItem,
  onClearBasket,
  onSubmitted,
}) => {
  const [customerName, setCustomerName] = useState(defaultName);
  const [customerPhone, setCustomerPhone] = useState(defaultPhone);
  const [customerEmail, setCustomerEmail] = useState(defaultEmail);
  const [eventTitle, setEventTitle] = useState('');
  const [eventType, setEventType] = useState('Wedding');
  const [eventStartDate, setEventStartDate] = useState(
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  );
  const [venueText, setVenueText] = useState('');
  const [guestCount, setGuestCount] = useState(250);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);

  const estimatedTotal = useMemo(
    () =>
      items.reduce((sum, line) => {
        const addons = line.selectedAddons.reduce((s, a) => s + a.price * a.qty, 0);
        return sum + line.unitPrice * line.qty + addons;
      }, 0),
    [items]
  );

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!customerName.trim() || customerPhone.trim().length < 6) {
      setErrorMsg('Please enter your full name and valid 10-digit WhatsApp/mobile number.');
      return;
    }
    if (items.length === 0) {
      setErrorMsg('Your Event Plan basket is currently empty.');
      return;
    }

    setSubmitting(true);
    try {
      const nowIso = new Date().toISOString();
      const enquiryCode = `ENQ-${Math.floor(1000 + Math.random() * 9000)}`;
      const enquiryId = `enq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const payload: CustomerEnquiryDoc = {
        id: enquiryId,
        enquiryCode,
        source: 'storefront_basket',
        customerUid: customerUid || `visitor_${Date.now().toString(36)}`,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        ...(customerEmail.trim() ? { customerEmail: customerEmail.trim() } : {}),
        eventTitle: eventTitle.trim() || `${customerName.trim()} — ${eventType}`,
        eventType,
        eventStartDate,
        venueText: venueText.trim() || 'Renukoot / Venue TBD',
        estimatedGuestCount: Math.max(1, guestCount),
        items: items.map((i) => ({
          catalogueItemId: i.catalogueItemId,
          pageId: i.pageId,
          pageTitleSnapshot: i.pageTitle,
          categoryNameSnapshot: i.categoryName,
          subcategoryNameSnapshot: i.subcategoryName,
          titleSnapshot: i.title,
          ...(i.image ? { mainImageUrl: i.image } : {}),
          ...(i.selectedVariantId ? { selectedVariantId: i.selectedVariantId } : {}),
          ...(i.selectedVariantLabel ? { selectedVariantLabel: i.selectedVariantLabel } : {}),
          selectedAddons: i.selectedAddons,
          qty: i.qty,
          unitPriceSnapshot: i.unitPrice,
          pricingTypeSnapshot: i.pricingType,
          unitLabelSnapshot: i.unitLabel,
          ...(i.functionPreference ? { functionPreference: i.functionPreference } : {}),
          ...(i.specialInstructions ? { specialInstructions: i.specialInstructions } : {}),
        })),
        estimatedTotalInr: Math.round(estimatedTotal),
        notes: notes.trim(),
        status: 'New',
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };

      if (customerUid && isEmailVerified) {
        await saveCustomerEnquiry(payload);
      } else {
        const res = await fetch('/api/enquiries/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          throw new Error('Could not send your enquiry right now. Please try again.');
        }
        await saveCustomerEnquiry(payload).catch(() => undefined);
      }

      setSubmittedCode(enquiryCode);
      onClearBasket();
      onSubmitted(enquiryCode);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit event plan enquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end md:items-stretch justify-center md:justify-end">
      <div className="w-full max-w-lg max-h-[90vh] md:max-h-full md:h-full rounded-t-3xl md:rounded-none bg-[#FFFDF9] shadow-2xl border-t md:border-t-0 md:border-l border-[#D7C2B9] flex flex-col oms-safe-bottom">
        <div className="md:hidden w-10 h-1.5 rounded-full bg-[#D7C2B9] mx-auto mt-2.5 mb-0.5 shrink-0" aria-hidden="true" />
        <div className="px-5 py-3.5 md:py-4 border-b border-[#E7D8CD] bg-[#FFF8F0] flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A5374F]">
              Multi-Service Proposal Request
            </span>
            <h2 className="font-headline text-xl font-bold text-[#411902]">
              Event Plan Basket ({items.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white border border-[#D7C2B9] text-[#411902] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {submittedCode ? (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-6 text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <h3 className="font-headline text-xl font-bold text-emerald-950">
                Event Enquiry Submitted!
              </h3>
              <p className="text-sm text-emerald-800">
                Reference Code:{' '}
                <strong className="font-mono text-base">{submittedCode}</strong>. Our
                One More Scoop planner desk will share your custom itemized PDF quotation shortly.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSubmittedCode(null);
                  onClose();
                }}
                className="px-5 py-2.5 rounded-xl bg-[#411902] text-white text-xs font-bold cursor-pointer"
              >
                Continue Exploring
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center space-y-2 text-[#6E5B4F]">
              <Sparkles className="w-8 h-8 mx-auto text-[#D7A16B]" />
              <p className="font-semibold text-[#411902]">Your Event Plan Basket is empty</p>
              <p className="text-xs">
                Browse Wedding Decor, Catering, Live Gelato Carts, Venues, or Photography and click{' '}
                <strong>Add to Event Plan Basket</strong>.
              </p>
            </div>
          ) : (
            <>
              {/* Shortlisted Items */}
              <div className="space-y-2.5">
                {items.map((line) => (
                  <div
                    key={line.basketItemId}
                    className="rounded-xl border border-[#E7D8CD] bg-white p-3 flex gap-3"
                  >
                    {line.image && (
                      <img
                        src={line.image}
                        alt={line.title}
                        className="w-16 h-16 rounded-lg object-cover shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#A5374F]">
                        {line.pageTitle} • {line.functionPreference || 'Main Event'}
                      </span>
                      <h4 className="font-title text-sm font-bold text-[#411902] truncate">
                        {line.title}
                      </h4>
                      <p className="text-[11px] text-[#6E5B4F]">
                        Qty: <strong>{line.qty}</strong> × ₹{line.unitPrice.toLocaleString('en-IN')}{' '}
                        {line.selectedVariantLabel ? `(${line.selectedVariantLabel})` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(line.basketItemId)}
                      className="text-rose-600 p-1 self-start cursor-pointer"
                      title="Remove from basket"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="p-3.5 rounded-xl bg-[#FFF8F0] border border-[#D7A16B]/60 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#411902]">
                  Estimated Plan Total (Excl. GST)
                </span>
                <span className="font-mono text-lg font-bold text-[#411902] tabular-nums">
                  ₹{estimatedTotal.toLocaleString('en-IN')}
                </span>
              </div>

              {/* Event Brief Form */}
              <form onSubmit={handleSubmit} className="space-y-3 pt-2 border-t border-[#E7D8CD]">
                <h3 className="font-title text-sm font-bold text-[#411902]">
                  Your Event Details &amp; Contact
                </h3>
                {errorMsg && (
                  <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
                    {errorMsg}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Full Name *"
                    className="px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs"
                  />
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="WhatsApp / Mobile Number *"
                    className="px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs"
                  />
                  <input
                    type="text"
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    placeholder="Event Title (e.g. Aarav & Ananya Wedding)"
                    className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs"
                  />
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs"
                  >
                    <option value="Wedding">Wedding / Shaadi</option>
                    <option value="Engagement">Engagement / Roka</option>
                    <option value="Birthday">Birthday Party</option>
                    <option value="Corporate">Corporate Event</option>
                    <option value="Anniversary">Anniversary</option>
                  </select>
                  <div className="relative">
                    <Calendar className="w-3.5 h-3.5 text-[#6E5B4F] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="date"
                      value={eventStartDate}
                      onChange={(e) => setEventStartDate(e.target.value)}
                      className="w-full pl-8 pr-2.5 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs font-mono"
                    />
                  </div>
                  <input
                    type="text"
                    value={venueText}
                    onChange={(e) => setVenueText(e.target.value)}
                    placeholder="Preferred Venue or Area"
                    className="px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs"
                  />
                  <div className="relative">
                    <Users className="w-3.5 h-3.5 text-[#6E5B4F] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="number"
                      min={1}
                      value={guestCount}
                      onChange={(e) => setGuestCount(Number(e.target.value) || 50)}
                      placeholder="Guests"
                      className="w-full pl-8 pr-2.5 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs font-mono"
                    />
                  </div>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="Email (optional for PDF copy)"
                    className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs"
                  />
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Special ritual requests, decor colors, catering preferences..."
                    className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl bg-[#411902] text-white text-xs font-bold hover:bg-[#5B2606] transition cursor-pointer disabled:opacity-60"
                >
                  {submitting
                    ? 'Sending Proposal Request...'
                    : 'Request Combined Event Quotation'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
