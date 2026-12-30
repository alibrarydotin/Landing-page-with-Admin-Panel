import React, { useEffect } from 'react';
import {
  Award,
  Building2,
  Check,
  ChefHat,
  MapPin,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  CateringPartnerBrand,
  EventOrganiserProfile,
  MasterChefProfile,
} from '../../types/oms';
import { OptimizedImage } from '../OptimizedImage';
import { acquireBodyScrollLock } from '../../utils/readerFullscreen';

export type SpecialistModalSubject =
  | { kind: 'partner'; data: CateringPartnerBrand }
  | { kind: 'chef'; data: MasterChefProfile }
  | { kind: 'organiser'; data: EventOrganiserProfile };

interface SpecialistProfileModalProps {
  subject: SpecialistModalSubject | null;
  isSelected?: boolean;
  onClose: () => void;
  onSelect?: () => void;
}

export function SpecialistProfileModal({
  subject,
  isSelected = false,
  onClose,
  onSelect,
}: SpecialistProfileModalProps) {
  useEffect(() => {
    if (!subject) return;
    const releaseScrollLock = acquireBodyScrollLock();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      releaseScrollLock();
      window.removeEventListener('keydown', onKey);
    };
  }, [subject, onClose]);

  if (!subject) return null;

  const fee = Math.max(0, Math.round(subject.data.bookingFee || 0));
  const feeNote =
    subject.data.feeNote ||
    (fee > 0
      ? 'This specialist carries a separate curation / booking charge added transparently to your estimate.'
      : 'Complimentary coordination — included at ₹0 extra charge in your catering booking package.');

  const heading =
    subject.kind === 'partner'
      ? subject.data.brandName
      : subject.data.name;

  const kicker =
    subject.kind === 'partner'
      ? `Collaborating Partner · ${subject.data.partnershipTier}`
      : subject.kind === 'chef'
        ? `Master Chef · ${subject.data.title}`
        : `Event Organiser · ${subject.data.agencyTitle}`;

  const photoUrl =
    subject.kind === 'partner' ? subject.data.logoUrl : subject.data.photoUrl;

  return (
    <div
      className="fixed inset-0 z-[125] flex items-end sm:items-center justify-center bg-[#1D1612]/70 backdrop-blur-[3px] p-0 sm:p-5"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] bg-[#FFFDF9] rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl border border-[#D7C2B9]/80 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Luxury Header */}
        <div className="relative bg-gradient-to-br from-[#2C1407] via-[#411902] to-[#1D0E06] text-white p-6 flex items-start gap-4 shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close specialist profile"
            className="absolute top-3.5 right-3.5 h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border-2 border-[#E6B980]/60 bg-[#FAF4EC] shrink-0 flex items-center justify-center">
            {photoUrl ? (
              <OptimizedImage
                src={photoUrl}
                alt={heading}
                className="w-full h-full object-cover"
              />
            ) : subject.kind === 'partner' ? (
              <span
                className="font-display text-2xl font-bold text-white w-full h-full flex items-center justify-center"
                style={{ backgroundColor: subject.data.accentColor || '#411902' }}
              >
                {subject.data.monogram}
              </span>
            ) : subject.kind === 'chef' ? (
              <ChefHat className="w-8 h-8 text-[#411902]" />
            ) : (
              <Sparkles className="w-8 h-8 text-[#411902]" />
            )}
          </div>

          <div className="min-w-0 pr-8">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#F1CBA0]">
              {kicker}
            </p>
            <h3 className="font-display text-xl sm:text-2xl font-bold leading-snug mt-0.5">
              {heading}
            </h3>
            <p className="text-xs text-white/80 mt-1 leading-relaxed">
              {subject.kind === 'partner'
                ? subject.data.tagline
                : subject.kind === 'chef'
                  ? subject.data.specialty
                  : subject.data.specialty}
            </p>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-[#1D1B17]">
          {/* Clear Fee Transparency Box */}
          <div
            className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
              fee > 0
                ? 'bg-[#FFF8EC] border-[#E8C58E]'
                : 'bg-[#EEF8F2] border-[#B7DFC6]'
            }`}
          >
            <div>
              <p
                className={`text-[10px] font-bold uppercase tracking-[0.14em] ${
                  fee > 0 ? 'text-[#9A5B13]' : 'text-[#1E6B43]'
                }`}
              >
                {fee > 0 ? 'Optional Paid Specialist Charge' : 'Complimentary · ₹0 Extra Charge'}
              </p>
              <p className="text-xs text-[#4A3D36] mt-0.5 leading-relaxed max-w-sm">
                {feeNote}
              </p>
            </div>
            <p
              className={`font-display text-2xl font-bold tabular-nums shrink-0 ${
                fee > 0 ? 'text-[#7C4408]' : 'text-[#1E6B43]'
              }`}
            >
              {fee > 0 ? `+₹${fee.toLocaleString('en-IN')}` : 'Included'}
            </p>
          </div>

          {/* Key Credentials */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            {subject.kind === 'partner' && (
              <>
                <div className="p-3 rounded-xl bg-[#FAF4EC] border border-[#E5D5C8]">
                  <span className="text-[10px] uppercase tracking-wider text-[#85746C] block">
                    Specialty
                  </span>
                  <span className="font-semibold text-[#1D1B17] mt-0.5 block">
                    {subject.data.specialty}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF4EC] border border-[#E5D5C8]">
                  <span className="text-[10px] uppercase tracking-wider text-[#85746C] block">
                    Track Record
                  </span>
                  <span className="font-semibold text-[#1D1B17] mt-0.5 block">
                    {subject.data.yearsActive} yrs · {subject.data.eventsServed}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF4EC] border border-[#E5D5C8]">
                  <span className="text-[10px] uppercase tracking-wider text-[#85746C] block">
                    Proprietor
                  </span>
                  <span className="font-semibold text-[#1D1B17] mt-0.5 block">
                    {subject.data.proprietorName}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF4EC] border border-[#E5D5C8]">
                  <span className="text-[10px] uppercase tracking-wider text-[#85746C] block">
                    City / Base
                  </span>
                  <span className="font-semibold text-[#1D1B17] mt-0.5 inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#8B4513]" />
                    {subject.data.city}
                  </span>
                </div>
              </>
            )}

            {subject.kind === 'chef' && (
              <>
                <div className="p-3 rounded-xl bg-[#FAF4EC] border border-[#E5D5C8]">
                  <span className="text-[10px] uppercase tracking-wider text-[#85746C] block">
                    Experience
                  </span>
                  <span className="font-semibold text-[#1D1B17] mt-0.5 block">
                    {subject.data.experienceYears}+ Years Culinary Craft
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF4EC] border border-[#E5D5C8]">
                  <span className="text-[10px] uppercase tracking-wider text-[#85746C] block">
                    Signature Dish
                  </span>
                  <span className="font-semibold text-[#1D1B17] mt-0.5 block">
                    {subject.data.signatureCreation}
                  </span>
                </div>
                <div className="col-span-2 p-3 rounded-xl bg-[#FAF4EC] border border-[#E5D5C8]">
                  <span className="text-[10px] uppercase tracking-wider text-[#85746C] inline-flex items-center gap-1">
                    <Award className="w-3 h-3 text-[#8B4513]" /> Honours &amp; Recognition
                  </span>
                  <span className="font-semibold text-[#1D1B17] mt-0.5 block">
                    {subject.data.honours}
                  </span>
                </div>
              </>
            )}

            {subject.kind === 'organiser' && (
              <>
                <div className="p-3 rounded-xl bg-[#FAF4EC] border border-[#E5D5C8]">
                  <span className="text-[10px] uppercase tracking-wider text-[#85746C] block">
                    Events Managed
                  </span>
                  <span className="font-semibold text-[#1D1B17] mt-0.5 inline-flex items-center gap-1">
                    <Users className="w-3 h-3 text-[#8B4513]" />
                    {subject.data.eventsManaged}+ Events
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF4EC] border border-[#E5D5C8]">
                  <span className="text-[10px] uppercase tracking-wider text-[#85746C] block">
                    Availability
                  </span>
                  <span className="font-semibold text-[#1E6B43] mt-0.5 block">
                    {subject.data.availabilityStatus}
                  </span>
                </div>
                <div className="col-span-2 p-3 rounded-xl bg-[#FAF4EC] border border-[#E5D5C8]">
                  <span className="text-[10px] uppercase tracking-wider text-[#85746C] block">
                    Key Strength &amp; City
                  </span>
                  <span className="font-semibold text-[#1D1B17] mt-0.5 block">
                    {subject.data.highlights} · {subject.data.city}
                  </span>
                </div>
              </>
            )}
          </div>

          {subject.kind === 'chef' && subject.data.bio && (
            <div className="space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6E5D55]">
                About the Chef
              </p>
              <p className="text-sm text-[#3F342E] leading-relaxed">{subject.data.bio}</p>
            </div>
          )}

          {subject.kind === 'partner' && (
            <div className="flex items-start gap-2.5 text-xs text-[#52443D] leading-relaxed">
              <Building2 className="w-4 h-4 text-[#8B4513] shrink-0 mt-0.5" />
              <span>
                Partnering with <strong>{subject.data.brandName}</strong> gives your event access to
                curated banquet supervision, unified tasting quality, and coordinated on-site execution
                alongside One More Scoop.
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-white border-t border-[#E5D5C8] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full border border-[#D7C2B9] text-xs font-semibold text-[#52443D] hover:bg-[#FAF4EC] cursor-pointer"
          >
            Close
          </button>
          {onSelect && (
            <button
              type="button"
              onClick={() => {
                onSelect();
                onClose();
              }}
              className="px-5 py-2 rounded-full bg-[#411902] text-white text-xs font-semibold hover:bg-[#5B2505] cursor-pointer inline-flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isSelected ? 'Already Assigned' : `Assign ${heading}`}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
