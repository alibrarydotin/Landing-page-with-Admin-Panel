import React, { useState } from 'react';
import { useOms } from '../context/OmsContext';
import { Campaign } from '../types/oms';

export function CampaignModal() {
  const { isCampaignModalOpen, setIsCampaignModalOpen, createCampaign, setActiveModule } = useOms();
  const [title, setTitle] = useState('');
  const [channel, setChannel] = useState<Campaign['channel']>('WhatsApp');
  const [audience, setAudience] = useState('All Loyalty Members');
  const [offerCode, setOfferCode] = useState('SCOOP15');
  const [discountText, setDiscountText] = useState('15% off on orders above ₹399');
  const [launchMode, setLaunchMode] = useState<'Active' | 'Scheduled'>('Active');

  if (!isCampaignModalOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    createCampaign({
      title: title.trim(),
      channel,
      audience,
      offerCode: offerCode.trim().toUpperCase() || 'SCOOP15',
      discountText: discountText.trim(),
      status: launchMode,
      scheduledDate: launchMode === 'Active' ? 'Launched just now' : 'Scheduled for tomorrow 11:00 AM',
    });
    setTitle('');
    setIsCampaignModalOpen(false);
    setActiveModule('marketing');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="campaign-modal-title"
    >
      <div className="w-full max-w-lg rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-xl overflow-hidden">
        <div className="px-gutter-xl py-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant/60 flex items-center justify-between">
          <div>
            <h2 id="campaign-modal-title" className="font-headline text-headline-md text-light-on-surface">
              Launch Marketing Campaign
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Send targeted offers across One More Scoop channels
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsCampaignModalOpen(false)}
            className="p-1.5 rounded-md text-light-on-surface-variant hover:bg-light-surface-container"
            aria-label="Close campaign modal"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-gutter-xl flex flex-col gap-gutter-lg">
          <div>
            <label className="block font-label text-label-md text-light-on-surface mb-1">
              Campaign Name
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Friday Night Waffle & Gelato Treat"
              className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div>
              <label className="block font-label text-label-md text-light-on-surface mb-1">
                Delivery Channel
              </label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as Campaign['channel'])}
                className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
              >
                <option value="WhatsApp">WhatsApp</option>
                <option value="App Push">App Push</option>
                <option value="Email & SMS">Email &amp; SMS</option>
              </select>
            </div>
            <div>
              <label className="block font-label text-label-md text-light-on-surface mb-1">
                Promo Code
              </label>
              <input
                type="text"
                value={offerCode}
                onChange={(e) => setOfferCode(e.target.value)}
                className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-mono-md text-light-on-surface uppercase focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
            </div>
          </div>

          <div>
            <label className="block font-label text-label-md text-light-on-surface mb-1">
              Target Audience Segment
            </label>
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
            >
              <option>All Loyalty Members</option>
              <option>Gold Scoop VIPs</option>
              <option>Renukoot &amp; Sonbhadra Frequent Visitors</option>
              <option>Anpara &amp; Shaktinagar Corporate Teams</option>
              <option>Inactive 30+ Days Win-Back</option>
            </select>
          </div>

          <div>
            <label className="block font-label text-label-md text-light-on-surface mb-1">
              Offer Message
            </label>
            <input
              type="text"
              required
              value={discountText}
              onChange={(e) => setDiscountText(e.target.value)}
              className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
          </div>

          <div className="flex items-center gap-gutter-md">
            <button
              type="button"
              onClick={() => setLaunchMode('Active')}
              className={`flex-1 py-gutter-sm px-gutter-md rounded-md font-label text-label-md border transition-colors ${
                launchMode === 'Active'
                  ? 'bg-light-primary-container text-light-on-primary-container border-light-primary'
                  : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant'
              }`}
            >
              Send Immediately
            </button>
            <button
              type="button"
              onClick={() => setLaunchMode('Scheduled')}
              className={`flex-1 py-gutter-sm px-gutter-md rounded-md font-label text-label-md border transition-colors ${
                launchMode === 'Scheduled'
                  ? 'bg-light-primary-container text-light-on-primary-container border-light-primary'
                  : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant'
              }`}
            >
              Schedule Tomorrow
            </button>
          </div>

          <div className="pt-gutter-sm flex items-center justify-end gap-gutter-md border-t border-light-outline-variant/50">
            <button
              type="button"
              onClick={() => setIsCampaignModalOpen(false)}
              className="px-gutter-lg py-gutter-sm rounded-full font-label text-label-md text-light-on-surface-variant hover:bg-light-surface-container-low"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-gutter-xl py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors"
            >
              {launchMode === 'Active' ? 'Launch Campaign' : 'Save Schedule'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
