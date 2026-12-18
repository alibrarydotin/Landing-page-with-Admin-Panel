import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Package,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import {
  getProjectSubcollectionsSnapshot,
  subscribeEventProjects,
} from '../services/eventManagementService';
import {
  MasterCatalogueSnapshot,
  subscribeMasterCatalogue,
  uploadCatalogueMediaFile,
} from '../services/masterCatalogueService';
import {
  checkVendorAvailabilityOnDate,
  deleteVendorProfile,
  saveEquipmentAsset,
  saveVendorProfile,
  saveVenueProfile,
  seedInitialVendorsAndVenuesToCloud,
  subscribeEquipmentAssets,
  subscribeVendors,
  subscribeVenues,
} from '../services/vendorVenueService';
import {
  EquipmentAssetDoc,
  EventProjectDoc,
  VendorProfileDoc,
  VenueProfileDoc,
  VenueSpaceItem,
} from '../types/oms';

type DirectoryTab = 'vendors' | 'venues' | 'equipment' | 'conflicts';

export const VendorsVenuesScreen: React.FC = () => {
  const { firebaseUser } = useAuth();
  const { showToast } = useOms();

  const [tab, setTab] = useState<DirectoryTab>('vendors');
  const [vendors, setVendors] = useState<VendorProfileDoc[]>([]);
  const [venues, setVenues] = useState<VenueProfileDoc[]>([]);
  const [equipment, setEquipment] = useState<EquipmentAssetDoc[]>([]);
  const [projects, setProjects] = useState<EventProjectDoc[]>([]);
  const [masterCatalogue, setMasterCatalogue] = useState<MasterCatalogueSnapshot>({
    pages: [],
    categories: [],
    subcategories: [],
    items: [],
    source: 'local',
  });

  const [search, setSearch] = useState('');
  const [editingVendor, setEditingVendor] = useState<VendorProfileDoc | null>(null);
  const [confirmDeleteVendorId, setConfirmDeleteVendorId] = useState<string | null>(null);
  const [blockedDateInput, setBlockedDateInput] = useState('');

  const [editingVenue, setEditingVenue] = useState<VenueProfileDoc | null>(null);
  const [uploadingVenuePhoto, setUploadingVenuePhoto] = useState(false);

  const [editingAsset, setEditingAsset] = useState<EquipmentAssetDoc | null>(null);
  const [conflictDate, setConflictDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );

  useEffect(() => {
    const u1 = subscribeVendors(setVendors);
    const u2 = subscribeVenues(setVenues);
    const u3 = subscribeEquipmentAssets(setEquipment);
    const u4 = subscribeEventProjects({}, setProjects);
    const u5 = subscribeMasterCatalogue({ publishedOnly: false }, setMasterCatalogue);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, []);

  const uid = firebaseUser?.uid || 'local_admin';

  const openNewVendor = () => {
    const nowIso = new Date().toISOString();
    setBlockedDateInput('');
    setEditingVendor({
      id: `vnd_${Date.now().toString(36)}`,
      businessName: '',
      contactPerson: '',
      phone: '',
      email: '',
      city: 'Renukoot',
      serviceAreas: ['Renukoot', 'Pipri', 'Anpara', 'Robertsganj'],
      vendorCategory: 'Decoration & Floral',
      linkedCataloguePageIds: [],
      linkedCatalogueItemIds: [],
      rateCardNotes: '',
      defaultRateInr: 15000,
      rating: 4.8,
      gstin: '',
      kycVerified: true,
      blockedDates: [],
      active: true,
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    });
  };

  const openNewVenue = () => {
    const nowIso = new Date().toISOString();
    setEditingVenue({
      id: `ven_${Date.now().toString(36)}`,
      name: '',
      venueType: 'Banquet Hall',
      city: 'Renukoot',
      address: '',
      spaces: [
        {
          id: `spc_${Date.now().toString(36)}`,
          name: 'Grand Main Hall / Lawn',
          indoorOutdoor: 'Indoor AC',
          capacitySeating: 300,
          capacityFloating: 500,
          areaSqFt: 6500,
          baseRentalInr: 75000,
        },
      ],
      parkingCapacityCars: 60,
      roomsAvailableCount: 12,
      cateringPolicy: 'outside_allowed',
      decorPolicy: 'Panel or Approved One More Scoop Decor',
      photos: [],
      contactManagerName: '',
      contactPhone: '',
      published: true,
      active: true,
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    });
  };

  const openNewAsset = () => {
    const nowIso = new Date().toISOString();
    setEditingAsset({
      id: `eq_${Date.now().toString(36)}`,
      name: '',
      category: 'Catering Carts & Counters',
      totalUnitsOwned: 5,
      unitLabel: 'per day',
      dailyRentalRateInr: 2500,
      notes: '',
      active: true,
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    });
  };

  const filteredVendors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vendors.filter((v) => {
      if (!q) return true;
      return `${v.businessName} ${v.contactPerson} ${v.vendorCategory} ${v.city} ${v.phone}`
        .toLowerCase()
        .includes(q);
    });
  }, [vendors, search]);

  const filteredVenues = useMemo(() => {
    const q = search.trim().toLowerCase();
    return venues.filter((v) => {
      if (!q) return true;
      return `${v.name} ${v.venueType} ${v.city} ${v.address}`.toLowerCase().includes(q);
    });
  }, [venues, search]);

  const conflictSummaryForDate = useMemo(() => {
    const functionsOnDate: Array<{
      project: EventProjectDoc;
      functionName: string;
      venueHallName: string;
      assignedCount: number;
    }> = [];

    for (const proj of projects) {
      if (proj.status === 'Cancelled') continue;
      const sub = getProjectSubcollectionsSnapshot(proj.id);
      sub.functions
        .filter((fn) => fn.date === conflictDate)
        .forEach((fn) => {
          const sels = sub.serviceSelections.filter((s) => s.functionId === fn.id);
          functionsOnDate.push({
            project: proj,
            functionName: fn.functionName,
            venueHallName: fn.venueHallName,
            assignedCount: sels.length,
          });
        });
    }

    const vendorStatuses = vendors.map((v) => ({
      vendor: v,
      report: checkVendorAvailabilityOnDate(v, conflictDate, projects),
    }));

    return { functionsOnDate, vendorStatuses };
  }, [projects, vendors, conflictDate]);

  return (
    <div className="space-y-5">
      {/* Top Bar & Navigation */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-stone-100">
          {[
            { id: 'vendors' as const, label: `Vendors (${vendors.length})`, icon: Users },
            { id: 'venues' as const, label: `Venues & Halls (${venues.length})`, icon: Building2 },
            { id: 'equipment' as const, label: `Equipment Fleet (${equipment.length})`, icon: Package },
            { id: 'conflicts' as const, label: 'Date Conflict Calendar', icon: CalendarCheck },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                  active
                    ? 'bg-[#411902] text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search partner, venue, city..."
              className="pl-8 pr-3 py-1.5 rounded-lg border border-stone-300 text-xs w-52"
            />
          </div>
          <button
            type="button"
            onClick={async () => {
              await seedInitialVendorsAndVenuesToCloud();
              showToast('Synced starter vendors, venues & owned equipment to Cloud!');
            }}
            className="px-3 py-1.5 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-stone-700 cursor-pointer"
          >
            Sync Defaults
          </button>
          {tab === 'vendors' && (
            <button
              type="button"
              onClick={openNewVendor}
              className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-[#411902] text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Vendor
            </button>
          )}
          {tab === 'venues' && (
            <button
              type="button"
              onClick={openNewVenue}
              className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-[#411902] text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Venue
            </button>
          )}
          {tab === 'equipment' && (
            <button
              type="button"
              onClick={openNewAsset}
              className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-[#411902] text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Equipment
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: VENDORS DIRECTORY */}
      {tab === 'vendors' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredVendors.map((v) => (
            <div
              key={v.id}
              className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col justify-between gap-3 shadow-2xs"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#A5374F]">
                      {v.vendorCategory}
                    </span>
                    <h3 className="font-bold text-base text-[#411902]">{v.businessName}</h3>
                    <p className="text-xs text-stone-600">
                      {v.contactPerson} · {v.phone}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {v.kycVerified && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                        <ShieldCheck className="w-3 h-3" /> KYC
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        v.active ? 'bg-stone-100 text-stone-700' : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {v.active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </div>

                <div className="text-xs text-stone-600 bg-[#FAF6F0] rounded-xl p-2.5 space-y-1">
                  <div className="flex justify-between">
                    <span>Base Rate:</span>
                    <span className="font-mono font-bold text-[#411902]">
                      ₹{v.defaultRateInr.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>City / Areas:</span>
                    <span className="truncate max-w-[160px]">
                      {v.city} ({v.serviceAreas.length} zones)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Blocked Dates:</span>
                    <span className="font-mono">{v.blockedDates?.length || 0}</span>
                  </div>
                </div>
                {v.rateCardNotes && (
                  <p className="text-[11px] text-stone-500 line-clamp-2">{v.rateCardNotes}</p>
                )}
              </div>

              <div className="flex items-center justify-between pt-2.5 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => {
                    setBlockedDateInput('');
                    setEditingVendor(v);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-[#411902] text-white text-xs font-bold cursor-pointer"
                >
                  Edit Vendor
                </button>
                {confirmDeleteVendorId === v.id ? (
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteVendorProfile(v.id);
                        setConfirmDeleteVendorId(null);
                        showToast('Vendor removed');
                      }}
                      className="px-2.5 py-1 rounded bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteVendorId(null)}
                      className="px-2 py-1 rounded border text-[11px] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteVendorId(v.id)}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: VENUES & BANQUET HALLS */}
      {tab === 'venues' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredVenues.map((ven) => (
            <div
              key={ven.id}
              className="bg-white rounded-2xl border border-stone-200 overflow-hidden flex flex-col justify-between shadow-2xs"
            >
              <div>
                {ven.photos[0] && (
                  <div className="h-44 w-full bg-stone-100 relative overflow-hidden">
                    <img
                      src={ven.photos[0]}
                      alt={ven.name}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded bg-black/65 text-white text-[10px] font-bold uppercase">
                      {ven.venueType} • {ven.city}
                    </span>
                  </div>
                )}
                <div className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-lg text-[#411902]">{ven.name}</h3>
                      <p className="text-xs text-stone-500">{ven.address}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-[#FAF6F0] text-[10px] font-bold text-[#411902]">
                      {ven.roomsAvailableCount} Rooms • {ven.parkingCapacityCars} Cars
                    </span>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    {ven.spaces.map((sp) => (
                      <div
                        key={sp.id}
                        className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="font-bold text-[#411902]">{sp.name}</span>
                          <span className="text-[11px] text-stone-500 block">
                            {sp.indoorOutdoor} • Seat {sp.capacitySeating} / Float{' '}
                            {sp.capacityFloating} • {sp.areaSqFt.toLocaleString('en-IN')} sq.ft
                          </span>
                        </div>
                        <span className="font-mono font-bold text-[#A5374F]">
                          ₹{sp.baseRentalInr.toLocaleString('en-IN')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-4 py-3 border-t border-stone-100 flex items-center justify-between">
                <span className="text-[11px] text-stone-500">
                  Manager: {ven.contactManagerName} ({ven.contactPhone})
                </span>
                <button
                  type="button"
                  onClick={() => setEditingVenue(ven)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#411902] text-white text-xs font-bold cursor-pointer"
                >
                  Edit Venue &amp; Spaces
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: OWNED EQUIPMENT FLEET */}
      {tab === 'equipment' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {equipment.map((eq) => (
            <div
              key={eq.id}
              className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#A5374F]">
                  {eq.category}
                </span>
                <h3 className="font-bold text-base text-[#411902]">{eq.name}</h3>
                <div className="mt-2 p-2.5 rounded-xl bg-[#FAF6F0] flex justify-between text-xs">
                  <span>
                    Owned Fleet: <strong>{eq.totalUnitsOwned}</strong>
                  </span>
                  <span className="font-mono font-bold text-[#411902]">
                    ₹{eq.dailyRentalRateInr.toLocaleString('en-IN')} {eq.unitLabel}
                  </span>
                </div>
                {eq.notes && <p className="text-[11px] text-stone-500 mt-2">{eq.notes}</p>}
              </div>
              <button
                type="button"
                onClick={() => setEditingAsset(eq)}
                className="px-3.5 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-bold text-[#411902] cursor-pointer"
              >
                Edit Asset Stock
              </button>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: DATE CONFLICT & RESOURCE CALENDAR */}
      {tab === 'conflicts' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-sm text-[#411902]">
                Live Vendor &amp; Event Function Conflict Check
              </h3>
              <p className="text-xs text-stone-500">
                Select any date to inspect scheduled functions, double-booked vendors, and blocked dates.
              </p>
            </div>
            <input
              type="date"
              value={conflictDate}
              onChange={(e) => setConflictDate(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#411902] text-xs font-mono font-bold"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
              <h4 className="font-bold text-xs uppercase tracking-wider text-stone-500">
                Functions Scheduled on {conflictDate} ({conflictSummaryForDate.functionsOnDate.length})
              </h4>
              {conflictSummaryForDate.functionsOnDate.length === 0 ? (
                <p className="text-xs text-stone-500 py-6 text-center">
                  No project functions scheduled on {conflictDate}.
                </p>
              ) : (
                conflictSummaryForDate.functionsOnDate.map((entry, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-[#FAF6F0] border border-[#E7D8CD] space-y-1"
                  >
                    <span className="font-mono text-[10px] font-bold text-[#A5374F]">
                      {entry.project.projectCode} • {entry.functionName}
                    </span>
                    <h5 className="font-bold text-xs text-[#411902]">{entry.project.title}</h5>
                    <p className="text-[11px] text-stone-600">
                      Venue: {entry.venueHallName} • {entry.assignedCount} Services
                    </p>
                  </div>
                ))
              )}
            </div>

            <div className="lg:col-span-7 bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
              <h4 className="font-bold text-xs uppercase tracking-wider text-stone-500">
                Vendor Availability Status on {conflictDate}
              </h4>
              <div className="space-y-2">
                {conflictSummaryForDate.vendorStatuses.map(({ vendor, report }) => (
                  <div
                    key={vendor.id}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                      report.hasConflict
                        ? 'border-rose-200 bg-rose-50/40'
                        : 'border-emerald-200 bg-emerald-50/30'
                    }`}
                  >
                    <div>
                      <h5 className="font-bold text-xs text-[#411902]">
                        {vendor.businessName}{' '}
                        <span className="font-normal text-stone-500">({vendor.vendorCategory})</span>
                      </h5>
                      <p className="text-[11px] text-stone-600">
                        {report.hasConflict ? report.reason : 'Clear — Available for booking'}
                      </p>
                    </div>
                    {report.hasConflict ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold shrink-0">
                        <AlertTriangle className="w-3 h-3" /> Busy / Blocked
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold shrink-0">
                        <CheckCircle2 className="w-3 h-3" /> Available
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: VENDOR EDITOR */}
      {editingVendor && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-stone-200">
            <div className="px-5 py-3.5 border-b bg-[#FFF8F0] flex items-center justify-between">
              <h3 className="font-bold text-sm text-[#411902]">Vendor Profile Editor</h3>
              <button
                type="button"
                onClick={() => setEditingVendor(null)}
                className="p-1 rounded-lg bg-white border cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={editingVendor.businessName}
                  onChange={(e) =>
                    setEditingVendor({ ...editingVendor, businessName: e.target.value })
                  }
                  placeholder="Business Name *"
                  className="px-3 py-2 rounded-lg border border-stone-300"
                />
                <input
                  type="text"
                  value={editingVendor.contactPerson}
                  onChange={(e) =>
                    setEditingVendor({ ...editingVendor, contactPerson: e.target.value })
                  }
                  placeholder="Contact Person *"
                  className="px-3 py-2 rounded-lg border border-stone-300"
                />
                <input
                  type="tel"
                  value={editingVendor.phone}
                  onChange={(e) => setEditingVendor({ ...editingVendor, phone: e.target.value })}
                  placeholder="Phone / WhatsApp *"
                  className="px-3 py-2 rounded-lg border border-stone-300"
                />
                <input
                  type="text"
                  value={editingVendor.vendorCategory}
                  onChange={(e) =>
                    setEditingVendor({ ...editingVendor, vendorCategory: e.target.value })
                  }
                  placeholder="Category (e.g. Photography, DJ, Decor)"
                  className="px-3 py-2 rounded-lg border border-stone-300"
                />
                <input
                  type="text"
                  value={editingVendor.city}
                  onChange={(e) => setEditingVendor({ ...editingVendor, city: e.target.value })}
                  placeholder="City"
                  className="px-3 py-2 rounded-lg border border-stone-300"
                />
                <input
                  type="number"
                  value={editingVendor.defaultRateInr}
                  onChange={(e) =>
                    setEditingVendor({
                      ...editingVendor,
                      defaultRateInr: Number(e.target.value) || 0,
                    })
                  }
                  placeholder="Default Rate ₹"
                  className="px-3 py-2 rounded-lg border border-stone-300 font-mono"
                />
              </div>

              <textarea
                rows={2}
                value={editingVendor.rateCardNotes}
                onChange={(e) =>
                  setEditingVendor({ ...editingVendor, rateCardNotes: e.target.value })
                }
                placeholder="Rate card notes, travel allowance, GST terms..."
                className="w-full px-3 py-2 rounded-lg border border-stone-300"
              />

              {/* Linked Master Domains */}
              <div>
                <span className="font-bold text-stone-600 block mb-1">
                  Linked Master Catalogue Domains
                </span>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2 border rounded-lg">
                  {masterCatalogue.pages.map((pg) => {
                    const checked = editingVendor.linkedCataloguePageIds.includes(pg.id);
                    return (
                      <label
                        key={pg.id}
                        className={`px-2 py-1 rounded border text-[11px] cursor-pointer ${
                          checked ? 'bg-[#411902] text-white border-[#411902]' : 'bg-stone-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="hidden"
                          checked={checked}
                          onChange={() =>
                            setEditingVendor({
                              ...editingVendor,
                              linkedCataloguePageIds: checked
                                ? editingVendor.linkedCataloguePageIds.filter((id) => id !== pg.id)
                                : [...editingVendor.linkedCataloguePageIds, pg.id],
                            })
                          }
                        />
                        {pg.pageCode} {pg.title}
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Manual Blocked Dates */}
              <div className="p-3 rounded-xl bg-stone-50 border space-y-2">
                <span className="font-bold text-stone-700 block">Manually Blocked Dates</span>
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={blockedDateInput}
                    onChange={(e) => setBlockedDateInput(e.target.value)}
                    className="px-3 py-1.5 rounded-lg border bg-white font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!blockedDateInput) return;
                      if (!editingVendor.blockedDates.includes(blockedDateInput)) {
                        setEditingVendor({
                          ...editingVendor,
                          blockedDates: [...editingVendor.blockedDates, blockedDateInput],
                        });
                      }
                      setBlockedDateInput('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#411902] text-white font-bold cursor-pointer"
                  >
                    Block Date
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {editingVendor.blockedDates.map((d) => (
                    <span
                      key={d}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-mono text-[11px]"
                    >
                      {d}
                      <button
                        type="button"
                        onClick={() =>
                          setEditingVendor({
                            ...editingVendor,
                            blockedDates: editingVendor.blockedDates.filter((x) => x !== d),
                          })
                        }
                        className="cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-4 pt-1">
                <label className="inline-flex items-center gap-1.5 font-semibold">
                  <input
                    type="checkbox"
                    checked={editingVendor.kycVerified}
                    onChange={(e) =>
                      setEditingVendor({ ...editingVendor, kycVerified: e.target.checked })
                    }
                  />
                  KYC Verified
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold">
                  <input
                    type="checkbox"
                    checked={editingVendor.active}
                    onChange={(e) =>
                      setEditingVendor({ ...editingVendor, active: e.target.checked })
                    }
                  />
                  Active Partner
                </label>
              </div>
            </div>
            <div className="px-5 py-3 border-t flex justify-end gap-2 bg-stone-50">
              <button
                type="button"
                onClick={() => setEditingVendor(null)}
                className="px-4 py-2 rounded-lg border text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!editingVendor.businessName.trim()) {
                    showToast('Business name required');
                    return;
                  }
                  await saveVendorProfile(editingVendor);
                  setEditingVendor(null);
                  showToast('Vendor saved');
                }}
                className="px-5 py-2 rounded-lg bg-[#411902] text-white text-xs font-bold cursor-pointer"
              >
                Save Vendor
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: VENUE & SPACES EDITOR */}
      {editingVenue && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border">
            <div className="px-5 py-3.5 border-b bg-[#FFF8F0] flex items-center justify-between">
              <h3 className="font-bold text-sm text-[#411902]">Venue &amp; Banquet Hall Editor</h3>
              <button
                type="button"
                onClick={() => setEditingVenue(null)}
                className="p-1 rounded-lg bg-white border cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={editingVenue.name}
                  onChange={(e) => setEditingVenue({ ...editingVenue, name: e.target.value })}
                  placeholder="Venue Name *"
                  className="px-3 py-2 rounded-lg border border-stone-300"
                />
                <select
                  value={editingVenue.venueType}
                  onChange={(e) =>
                    setEditingVenue({
                      ...editingVenue,
                      venueType: e.target.value as VenueProfileDoc['venueType'],
                    })
                  }
                  className="px-3 py-2 rounded-lg border border-stone-300 bg-white"
                >
                  <option value="Banquet Hall">Banquet Hall</option>
                  <option value="Wedding Lawn">Wedding Lawn</option>
                  <option value="Resort">Resort</option>
                  <option value="Hotel">Hotel</option>
                  <option value="Farmhouse">Farmhouse</option>
                  <option value="Community Hall">Community Hall</option>
                </select>
                <input
                  type="text"
                  value={editingVenue.city}
                  onChange={(e) => setEditingVenue({ ...editingVenue, city: e.target.value })}
                  placeholder="City"
                  className="px-3 py-2 rounded-lg border border-stone-300"
                />
                <input
                  type="text"
                  value={editingVenue.address}
                  onChange={(e) => setEditingVenue({ ...editingVenue, address: e.target.value })}
                  placeholder="Full Address"
                  className="px-3 py-2 rounded-lg border border-stone-300"
                />
                <input
                  type="text"
                  value={editingVenue.contactManagerName}
                  onChange={(e) =>
                    setEditingVenue({ ...editingVenue, contactManagerName: e.target.value })
                  }
                  placeholder="Venue Manager Name"
                  className="px-3 py-2 rounded-lg border border-stone-300"
                />
                <input
                  type="tel"
                  value={editingVenue.contactPhone}
                  onChange={(e) =>
                    setEditingVenue({ ...editingVenue, contactPhone: e.target.value })
                  }
                  placeholder="Manager Phone"
                  className="px-3 py-2 rounded-lg border border-stone-300"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#411902]">Halls, Lawns &amp; Spaces</span>
                  <button
                    type="button"
                    onClick={() => {
                      const sp: VenueSpaceItem = {
                        id: `spc_${Date.now().toString(36)}`,
                        name: 'New Lawn / Hall',
                        indoorOutdoor: 'Open Lawn',
                        capacitySeating: 250,
                        capacityFloating: 450,
                        areaSqFt: 5000,
                        baseRentalInr: 45000,
                      };
                      setEditingVenue({ ...editingVenue, spaces: [...editingVenue.spaces, sp] });
                    }}
                    className="px-2.5 py-1 rounded bg-[#411902] text-white font-bold cursor-pointer"
                  >
                    + Add Space
                  </button>
                </div>
                {editingVenue.spaces.map((sp, idx) => (
                  <div key={sp.id} className="p-2.5 rounded-xl bg-stone-50 border grid grid-cols-2 sm:grid-cols-6 gap-2">
                    <input
                      type="text"
                      value={sp.name}
                      onChange={(e) => {
                        const copy = [...editingVenue.spaces];
                        copy[idx] = { ...sp, name: e.target.value };
                        setEditingVenue({ ...editingVenue, spaces: copy });
                      }}
                      placeholder="Space Name"
                      className="col-span-2 px-2 py-1 rounded border bg-white"
                    />
                    <select
                      value={sp.indoorOutdoor}
                      onChange={(e) => {
                        const copy = [...editingVenue.spaces];
                        copy[idx] = {
                          ...sp,
                          indoorOutdoor: e.target.value as VenueSpaceItem['indoorOutdoor'],
                        };
                        setEditingVenue({ ...editingVenue, spaces: copy });
                      }}
                      className="px-2 py-1 rounded border bg-white"
                    >
                      <option value="Indoor AC">Indoor AC</option>
                      <option value="Open Lawn">Open Lawn</option>
                      <option value="Semi-Covered">Semi-Covered</option>
                      <option value="Poolside / Terrace">Poolside / Terrace</option>
                    </select>
                    <input
                      type="number"
                      value={sp.capacitySeating}
                      onChange={(e) => {
                        const copy = [...editingVenue.spaces];
                        copy[idx] = { ...sp, capacitySeating: Number(e.target.value) || 0 };
                        setEditingVenue({ ...editingVenue, spaces: copy });
                      }}
                      placeholder="Seating"
                      className="px-2 py-1 rounded border bg-white font-mono"
                    />
                    <input
                      type="number"
                      value={sp.baseRentalInr}
                      onChange={(e) => {
                        const copy = [...editingVenue.spaces];
                        copy[idx] = { ...sp, baseRentalInr: Number(e.target.value) || 0 };
                        setEditingVenue({ ...editingVenue, spaces: copy });
                      }}
                      placeholder="Rental ₹"
                      className="px-2 py-1 rounded border bg-white font-mono"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditingVenue({
                          ...editingVenue,
                          spaces: editingVenue.spaces.filter((x) => x.id !== sp.id),
                        })
                      }
                      className="text-rose-600 font-bold cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>

              <div>
                <label className="font-bold block mb-1">Upload Venue Photo</label>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingVenuePhoto}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    setUploadingVenuePhoto(true);
                    try {
                      const url = await uploadCatalogueMediaFile(f, 'venues');
                      setEditingVenue({ ...editingVenue, photos: [url, ...editingVenue.photos] });
                    } finally {
                      setUploadingVenuePhoto(false);
                    }
                  }}
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t flex justify-end gap-2 bg-stone-50">
              <button
                type="button"
                onClick={() => setEditingVenue(null)}
                className="px-4 py-2 rounded-lg border text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!editingVenue.name.trim()) return;
                  await saveVenueProfile(editingVenue);
                  setEditingVenue(null);
                  showToast('Venue saved');
                }}
                className="px-5 py-2 rounded-lg bg-[#411902] text-white text-xs font-bold cursor-pointer"
              >
                Save Venue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EQUIPMENT ASSET EDITOR */}
      {editingAsset && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 shadow-2xl border text-xs">
            <h3 className="font-bold text-sm text-[#411902]">Owned Equipment / Asset</h3>
            <input
              type="text"
              value={editingAsset.name}
              onChange={(e) => setEditingAsset({ ...editingAsset, name: e.target.value })}
              placeholder="Equipment Name *"
              className="w-full px-3 py-2 rounded-lg border"
            />
            <input
              type="text"
              value={editingAsset.category}
              onChange={(e) => setEditingAsset({ ...editingAsset, category: e.target.value })}
              placeholder="Category"
              className="w-full px-3 py-2 rounded-lg border"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={editingAsset.totalUnitsOwned}
                onChange={(e) =>
                  setEditingAsset({
                    ...editingAsset,
                    totalUnitsOwned: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                placeholder="Units Owned"
                className="px-3 py-2 rounded-lg border font-mono"
              />
              <input
                type="number"
                value={editingAsset.dailyRentalRateInr}
                onChange={(e) =>
                  setEditingAsset({
                    ...editingAsset,
                    dailyRentalRateInr: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                placeholder="Daily Rental ₹"
                className="px-3 py-2 rounded-lg border font-mono"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                className="px-4 py-2 rounded-lg border cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!editingAsset.name.trim()) return;
                  await saveEquipmentAsset(editingAsset);
                  setEditingAsset(null);
                  showToast('Equipment stock saved');
                }}
                className="px-4 py-2 rounded-lg bg-[#411902] text-white font-bold cursor-pointer"
              >
                Save Asset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
