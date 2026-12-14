import React, { useState } from 'react';
import {
  AdminCoordinatePickerMap,
  StoreLocationMap,
  extractCoordsFromGoogleMapsUrl,
  parseGoogleMapEmbedInput,
} from '../components/StoreLocationMap';
import { useOms } from '../context/OmsContext';
import { FLAGSHIP_GOOGLE_MAPS_URL } from '../data/extendedSeedData';
import { Outlet } from '../types/oms';

export function BranchesScreen() {
  const {
    outlets,
    serviceAreas,
    selectedOutletId,
    setSelectedOutletId,
    toggleBranchOrdering,
    addOutlet,
    updateOutlet,
    deleteOutlet,
    toggleServiceArea,
    addServiceArea,
    deleteServiceArea,
    setActiveModule,
    settings,
  } = useOms();

  const [showOutletModal, setShowOutletModal] = useState(false);
  const [editingOutlet, setEditingOutlet] = useState<Outlet | null>(null);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [manager, setManager] = useState('');
  const [phone, setPhone] = useState('+91 ');
  const [hours, setHours] = useState('Daily: 10:30 AM – 10:30 PM');
  const [latInput, setLatInput] = useState('24.214565');
  const [lngInput, setLngInput] = useState('83.036483');
  const [mapsUrl, setMapsUrl] = useState('');
  const [showOnMap, setShowOnMap] = useState(true);
  const [dailyTarget, setDailyTarget] = useState('18000');
  const [staffOnDuty, setStaffOnDuty] = useState('5');

  // New Delivery Zone inline state
  const [newZoneName, setNewZoneName] = useState('');
  const [newZoneEta, setNewZoneEta] = useState('30');

  const parsedLat = latInput.trim() !== '' && Number.isFinite(Number(latInput)) ? Number(latInput) : null;
  const parsedLng = lngInput.trim() !== '' && Number.isFinite(Number(lngInput)) ? Number(lngInput) : null;

  const openAddOutlet = () => {
    setEditingOutlet(null);
    setCode(`Outlet #0${outlets.length + 1}`);
    setName('');
    setAddress('');
    setLandmark('');
    setManager('');
    setPhone('+91 ');
    setHours('Daily: 10:30 AM – 10:30 PM');
    setLatInput('24.214565');
    setLngInput('83.036483');
    setMapsUrl('');
    setShowOnMap(true);
    setDailyTarget('15000');
    setStaffOnDuty('4');
    setShowOutletModal(true);
  };

  const openEditOutlet = (o: Outlet) => {
    setEditingOutlet(o);
    setCode(o.code);
    setName(o.name);
    setAddress(o.address);
    setLandmark(o.landmark ?? '');
    setManager(o.manager);
    setPhone(o.phone);
    setHours(o.hours);
    setLatInput(o.coordinates ? String(o.coordinates.lat) : '');
    setLngInput(o.coordinates ? String(o.coordinates.lng) : '');
    setMapsUrl(o.mapsUrl ?? '');
    setShowOnMap(o.showOnMap !== false);
    setDailyTarget(String(o.dailyTarget));
    setStaffOnDuty(String(o.staffOnDuty));
    setShowOutletModal(true);
  };

  const handleSaveOutlet = (e: React.FormEvent) => {
    e.preventDefault();
    const coordinates =
      parsedLat !== null && parsedLng !== null ? { lat: parsedLat, lng: parsedLng } : undefined;
    const computedMapsUrl =
      mapsUrl.trim() ||
      (coordinates
        ? `https://www.google.com/maps/search/?api=1&query=${coordinates.lat},${coordinates.lng}`
        : undefined);

    if (editingOutlet) {
      updateOutlet({
        ...editingOutlet,
        code: code.trim(),
        name: name.trim(),
        address: address.trim(),
        landmark: landmark.trim() || undefined,
        manager: manager.trim(),
        phone: phone.trim(),
        hours: hours.trim(),
        coordinates,
        mapsUrl: computedMapsUrl,
        showOnMap,
        dailyTarget: Math.max(1000, Number(dailyTarget) || 15000),
        staffOnDuty: Math.max(1, Number(staffOnDuty) || 4),
      });
    } else {
      addOutlet({
        code: code.trim() || `Outlet #0${outlets.length + 1}`,
        name: name.trim(),
        address: address.trim(),
        landmark: landmark.trim() || undefined,
        manager: manager.trim(),
        phone: phone.trim(),
        hours: hours.trim(),
        coordinates,
        mapsUrl: computedMapsUrl,
        showOnMap,
        onlineOrderingOpen: true,
        staffOnDuty: Math.max(1, Number(staffOnDuty) || 4),
        dailyTarget: Math.max(1000, Number(dailyTarget) || 15000),
        avgPrepMins: 6,
      });
    }
    setShowOutletModal(false);
  };

  const handleAddZone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newZoneName.trim()) return;
    addServiceArea({
      name: newZoneName.trim(),
      deliveryEtaMins: Math.max(10, Number(newZoneEta) || 30),
      active: true,
    });
    setNewZoneName('');
  };

  const pinnedCount = outlets.filter(
    (o) => o.showOnMap !== false && o.coordinates && Number.isFinite(o.coordinates.lat)
  ).length;

  return (
    <div className="flex flex-col gap-gutter-xl">
      <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-md bg-light-surface-container-low text-light-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              store
            </span>
          </div>
          <div>
            <h2 className="font-title text-title-lg text-light-on-surface">
              Active Branches, Store Address &amp; Google Map Pins ({outlets.length})
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Pin exact store locations on Google Maps here — updates sync directly to the public Landing Page Store Locator
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveModule('storefront-preview')}
            className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded-full border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              map
            </span>
            <span>Preview on Landing Page</span>
          </button>
          <button
            type="button"
            onClick={openAddOutlet}
            className="inline-flex items-center gap-1 px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              add_business
            </span>
            <span>Add New Branch</span>
          </button>
        </div>
      </div>

      {/* ADMIN LIVE GOOGLE MAP PREVIEW & PIN MANAGER */}
      <section className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                location_on
              </span>
            </div>
            <div>
              <h3 className="font-title text-title-lg text-light-on-surface">
                Live Store Google Map (Synced to Public Landing Page)
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {pinnedCount} of {outlets.length} branches pinned on Google Maps · Click &ldquo;Edit Pin&rdquo; on any store to reposition its pin or update its address
              </p>
            </div>
          </div>
        </div>

        <StoreLocationMap
          outlets={outlets}
          googleMapEmbedUrl={settings.theme.googleMapEmbedUrl}
          primaryColor={settings.theme.primaryColor}
          secondaryColor={settings.theme.secondaryColor}
          surfaceColor="#FFFFFF"
          displayFont={settings.theme.displayFont}
          compact
          onEditOutlet={openEditOutlet}
        />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg items-stretch">
        {outlets.map((outlet) => {
          const isFocused = selectedOutletId === outlet.id;
          const targetPct = Math.min(
            100,
            Math.round((outlet.baseSales / Math.max(1, outlet.dailyTarget)) * 100)
          );
          const hasPin = Boolean(outlet.coordinates && Number.isFinite(outlet.coordinates.lat));
          return (
            <article
              key={outlet.id}
              className={`rounded-lg bg-light-surface-container-lowest p-gutter-xl border shadow-sm flex flex-col justify-between gap-gutter-lg ${
                isFocused
                  ? 'border-light-primary ring-1 ring-light-primary/20'
                  : 'border-light-outline-variant/60'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                        storefront
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="font-mono text-label-sm text-light-secondary block">{outlet.code}</span>
                      <h2 className="font-headline text-headline-md text-light-on-surface truncate">
                        {outlet.name}
                      </h2>
                    </div>
                  </div>
                  <span
                    className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm shrink-0 ${
                      outlet.onlineOrderingOpen
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-light-error-container text-light-on-error-container'
                    }`}
                  >
                    {outlet.onlineOrderingOpen ? 'Accepting Orders' : 'Paused'}
                  </span>
                </div>

                <p className="font-body text-body-sm text-light-on-surface-variant mb-2 flex items-start gap-1.5">
                  <span className="material-symbols-outlined text-body-md text-light-primary shrink-0 mt-0.5" aria-hidden="true">
                    location_on
                  </span>
                  <span>
                    {outlet.address}
                    {outlet.landmark ? ` · Near ${outlet.landmark}` : ''}
                  </span>
                </p>

                <div className="flex flex-wrap items-center gap-1.5 mb-4">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono ${
                      hasPin && outlet.showOnMap !== false
                        ? 'bg-success-container/70 text-on-success-container'
                        : 'bg-warning-container/70 text-on-warning-container'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      pin_drop
                    </span>
                    {hasPin && outlet.coordinates
                      ? outlet.showOnMap === false
                        ? 'Map Hidden'
                        : `${outlet.coordinates.lat.toFixed(4)}, ${outlet.coordinates.lng.toFixed(4)}`
                      : 'Pin Not Set — Click Edit'}
                  </span>
                </div>

                <div className="rounded-md bg-light-surface-container-low p-gutter-md flex flex-col gap-2 mb-4">
                  <div className="flex items-baseline justify-between">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      Today&apos;s Target Progress
                    </span>
                    <span className="font-mono text-label-md text-light-primary tabular-nums">
                      {targetPct}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-light-surface-container">
                    <div
                      className="h-2.5 rounded-full bg-light-primary"
                      style={{ width: `${targetPct}%` }}
                    />
                  </div>
                  <div className="flex justify-between font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                    <span>₹{outlet.baseSales.toLocaleString('en-IN')}</span>
                    <span>Target: ₹{outlet.dailyTarget.toLocaleString('en-IN')}</span>
                  </div>
                </div>

                <dl className="grid grid-cols-2 gap-y-2 text-body-sm">
                  <dt className="text-light-on-surface-variant">Outlet Manager</dt>
                  <dd className="font-semibold text-light-on-surface text-right">{outlet.manager}</dd>
                  <dt className="text-light-on-surface-variant">Phone</dt>
                  <dd className="font-mono text-light-on-surface text-right">{outlet.phone}</dd>
                  <dt className="text-light-on-surface-variant">Hours</dt>
                  <dd className="font-mono text-light-on-surface text-right">{outlet.hours}</dd>
                  <dt className="text-light-on-surface-variant">Staff On Duty</dt>
                  <dd className="font-mono text-light-on-surface text-right tabular-nums">
                    {outlet.staffOnDuty} active
                  </dd>
                </dl>
              </div>

              <div className="pt-gutter-md border-t border-light-outline-variant/40 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOutletId(outlet.id);
                    setActiveModule('overview');
                  }}
                  className="flex-1 py-gutter-xs px-3 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container cursor-pointer"
                >
                  Open
                </button>
                <button
                  type="button"
                  onClick={() => toggleBranchOrdering(outlet.id)}
                  className="py-gutter-xs px-3 rounded-full border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
                >
                  {outlet.onlineOrderingOpen ? 'Pause' : 'Resume'}
                </button>
                <button
                  type="button"
                  onClick={() => openEditOutlet(outlet)}
                  className="py-gutter-xs px-3 rounded-full border border-light-outline-variant font-label text-label-sm text-light-primary hover:bg-light-surface-container-low cursor-pointer"
                >
                  Edit &amp; Map Pin
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Sonbhadra & Singrauli Local Delivery Zones */}
      <section className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-md bg-info-container text-on-info-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                local_shipping
              </span>
            </div>
            <div>
              <h2 className="font-title text-title-lg text-light-on-surface">
                Local Delivery &amp; Dry-Ice Service Areas ({serviceAreas.filter((a) => a.active).length}/{serviceAreas.length} Active)
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Add new delivery localities or pause existing zones anytime
              </p>
            </div>
          </div>
          <form onSubmit={handleAddZone} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newZoneName}
              onChange={(e) => setNewZoneName(e.target.value)}
              placeholder="New Locality / Colony..."
              className="px-gutter-md py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
            />
            <input
              type="number"
              min={10}
              max={120}
              value={newZoneEta}
              onChange={(e) => setNewZoneEta(e.target.value)}
              aria-label="ETA minutes"
              className="w-20 px-gutter-sm py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
            />
            <button
              type="submit"
              className="px-gutter-md py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer"
            >
              Add Zone
            </button>
          </form>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-md">
          {serviceAreas.map((area) => (
            <div
              key={area.id}
              className={`rounded-md p-gutter-md border transition-colors flex flex-col justify-between gap-2 ${
                area.active
                  ? 'bg-light-surface-container-low border-light-primary/30'
                  : 'bg-light-surface-container/40 border-light-outline-variant/50 opacity-65'
              }`}
            >
              <div className="flex items-start justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleServiceArea(area.id)}
                  className="text-left font-label text-label-md text-light-on-surface leading-snug hover:underline cursor-pointer flex items-start gap-1.5 min-w-0"
                >
                  <span
                    className={`material-symbols-outlined text-body-lg shrink-0 ${
                      area.active ? 'text-light-primary' : 'text-light-outline'
                    }`}
                    aria-hidden="true"
                  >
                    location_on
                  </span>
                  <span className="truncate">{area.name}</span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteServiceArea(area.id)}
                  aria-label={`Remove ${area.name}`}
                  className="text-light-outline hover:text-light-error cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
              <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                ETA ~{area.deliveryEtaMins} mins · {area.active ? 'Serving' : 'Paused'}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Add / Edit Outlet & Google Map Pin Modal */}
      {showOutletModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/40 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl my-auto rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-xl overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant/60 flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                {editingOutlet ? 'Edit Branch & Store Map Pin' : 'Add New Branch & Store Map Pin'}
              </h2>
              <button type="button" onClick={() => setShowOutletModal(false)} className="cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form
              onSubmit={handleSaveOutlet}
              className="p-gutter-xl flex flex-col gap-gutter-md max-h-[82vh] overflow-y-auto"
            >
              <div className="grid grid-cols-3 gap-gutter-sm">
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Outlet #04"
                  className="px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Branch Name"
                  className="col-span-2 px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
              </div>

              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Full Store Address (Shown on Landing Page Map & Footer)"
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />

              <input
                type="text"
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder="Nearby Landmark (optional, e.g. Ground Floor, Main Entrance)"
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
              />

              {/* Interactive Google Map Pin Picker */}
              <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/60 p-gutter-md flex flex-col gap-gutter-sm">
                <AdminCoordinatePickerMap
                  lat={parsedLat}
                  lng={parsedLng}
                  onPick={({ lat, lng }) => {
                    setLatInput(String(lat));
                    setLngInput(String(lng));
                    setMapsUrl((prev) =>
                      prev && prev.includes('/maps/place/')
                        ? prev
                        : `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
                    );
                  }}
                />
                <div className="grid grid-cols-2 gap-gutter-sm">
                  <div>
                    <label className="block font-label text-[11px] mb-0.5">Latitude</label>
                    <input
                      type="text"
                      value={latInput}
                      onChange={(e) => setLatInput(e.target.value)}
                      placeholder="24.214565"
                      className="w-full px-gutter-sm py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-[11px] mb-0.5">Longitude</label>
                    <input
                      type="text"
                      value={lngInput}
                      onChange={(e) => setLngInput(e.target.value)}
                      placeholder="83.036483"
                      className="w-full px-gutter-sm py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="font-label text-[11px] text-light-on-surface">
                      Google Maps Place Link (Shows Store Card &amp; Pin)
                    </label>
                    {(!editingOutlet || editingOutlet.id === 'outlet-01') && (
                      <button
                        type="button"
                        onClick={() => {
                          setMapsUrl(FLAGSHIP_GOOGLE_MAPS_URL);
                          const extracted = extractCoordsFromGoogleMapsUrl(FLAGSHIP_GOOGLE_MAPS_URL);
                          if (extracted) {
                            setLatInput(String(extracted.lat));
                            setLngInput(String(extracted.lng));
                          }
                        }}
                        className="text-[11px] font-label font-semibold text-light-primary hover:underline cursor-pointer"
                      >
                        Use Verified Renukoot Link
                      </button>
                    )}
                  </div>
                  <input
                    type="url"
                    value={mapsUrl}
                    onChange={(e) => {
                      const nextUrl = e.target.value;
                      setMapsUrl(nextUrl);
                      const extracted = extractCoordsFromGoogleMapsUrl(nextUrl);
                      if (extracted) {
                        setLatInput(String(extracted.lat));
                        setLngInput(String(extracted.lng));
                      }
                    }}
                    placeholder="Paste full Google Maps Place URL (auto-fills Pin & Store Details Card)"
                    className="px-gutter-sm py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-xs"
                  />
                  {(() => {
                    const check = parseGoogleMapEmbedInput(mapsUrl);
                    return (
                      <span
                        className={`text-[11px] ${
                          check.status === 'valid'
                            ? 'text-emerald-700 font-medium'
                            : check.status === 'empty'
                              ? 'text-light-on-surface-variant'
                              : 'text-amber-800 font-medium'
                        }`}
                      >
                        {check.status === 'empty'
                          ? 'Tip: Paste a Google Maps Place link so the store name, rating & details card appear directly inside the map.'
                          : check.message}
                      </span>
                    );
                  })()}
                </div>
                <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-label text-light-on-surface">
                  <input
                    type="checkbox"
                    checked={showOnMap}
                    onChange={(e) => setShowOnMap(e.target.checked)}
                    className="w-4 h-4 accent-light-primary"
                  />
                  <span>Show this store pin on Public Landing Page Google Map</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-gutter-sm">
                <input
                  type="text"
                  required
                  value={manager}
                  onChange={(e) => setManager(e.target.value)}
                  placeholder="Manager Name"
                  className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Phone"
                  className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                />
              </div>
              <input
                type="text"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                placeholder="Operating Hours"
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
              <div className="grid grid-cols-2 gap-gutter-sm">
                <div>
                  <label className="block font-label text-label-sm mb-1">Daily Target (₹)</label>
                  <input
                    type="number"
                    min={1000}
                    value={dailyTarget}
                    onChange={(e) => setDailyTarget(e.target.value)}
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-sm mb-1">Staff On Duty</label>
                  <input
                    type="number"
                    min={1}
                    value={staffOnDuty}
                    onChange={(e) => setStaffOnDuty(e.target.value)}
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between pt-2">
                <div>
                  {editingOutlet && (
                    <button
                      type="button"
                      onClick={() => {
                        deleteOutlet(editingOutlet.id);
                        setShowOutletModal(false);
                      }}
                      className="text-light-error font-label text-label-sm hover:underline cursor-pointer"
                    >
                      Delete Branch
                    </button>
                  )}
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setShowOutletModal(false)} className="px-4 py-2 font-label text-label-md cursor-pointer">
                    Cancel
                  </button>
                  <button type="submit" className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer">
                    Save Branch &amp; Map Pin
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
