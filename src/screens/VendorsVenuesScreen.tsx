import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  ImagePlus,
  Loader2,
  Package,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import { validateExternalMediaUrl } from '../utils/mediaUrlValidator';
import {
  getProjectSubcollectionsSnapshot,
  refreshEventProjects,
  subscribeEventProjects,
} from '../services/eventManagementService';
import {
  MasterCatalogueSnapshot,
  refreshMasterCatalogue,
  subscribeMasterCatalogue,
  uploadCatalogueMediaFile,
} from '../services/masterCatalogueService';
import {
  checkVendorAvailabilityOnDate,
  deleteEquipmentAsset,
  deleteVendorProfile,
  refreshEquipmentAssets,
  refreshVendors,
  refreshVenues,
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
  VenueBookedRange,
  VenueProfileDoc,
  VenueSpaceItem,
} from '../types/oms';
import {
  formatDateRangeLabel,
  getActiveBookedRangesForSpace,
  matchVenueArea,
  SONBHADRA_AREAS,
} from '../utils/venueAvailability';
import { parseYouTubeVideo } from '../utils/youtube';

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
  const [venueAreaFilter, setVenueAreaFilter] = useState<string>('All Areas');
  const [uploadingVenuePhoto, setUploadingVenuePhoto] = useState(false);
  const [venuePhotoUrlDraft, setVenuePhotoUrlDraft] = useState('');
  const [uploadingSpacePhotoId, setUploadingSpacePhotoId] = useState<string | null>(null);
  const [spacePhotoUrlDrafts, setSpacePhotoUrlDrafts] = useState<Record<string, string>>({});
  const [bookedFromDraft, setBookedFromDraft] = useState('');
  const [bookedToDraft, setBookedToDraft] = useState('');
  const [bookedSpaceDraft, setBookedSpaceDraft] = useState('all');
  const [bookedStatusDraft, setBookedStatusDraft] = useState<VenueBookedRange['status']>('booked');
  const [bookedNoteDraft, setBookedNoteDraft] = useState('');

  const [editingAsset, setEditingAsset] = useState<EquipmentAssetDoc | null>(null);
  const [savingAsset, setSavingAsset] = useState(false);
  const [uploadingAssetPhoto, setUploadingAssetPhoto] = useState(false);
  const [assetPhotoUrlDraft, setAssetPhotoUrlDraft] = useState('');
  const [previewVideoAsset, setPreviewVideoAsset] = useState<EquipmentAssetDoc | null>(null);
  const [confirmDeleteAssetId, setConfirmDeleteAssetId] = useState<string | null>(null);
  const [conflictDate, setConflictDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [refreshingCloud, setRefreshingCloud] = useState(false);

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

  const [autoSeededHallNotice, setAutoSeededHallNotice] = useState(false);
  const [savingVenue, setSavingVenue] = useState(false);

  const openNewVenue = () => {
    const nowIso = new Date().toISOString();
    setAutoSeededHallNotice(false);
    setVenuePhotoUrlDraft('');
    setSpacePhotoUrlDrafts({});
    setBookedFromDraft('');
    setBookedToDraft('');
    setBookedNoteDraft('');
    setBookedSpaceDraft('all');
    setEditingVenue({
      id: `ven_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: '',
      venueType: 'Wedding Lawn',
      city: 'Renukoot',
      address: '',
      spaces: [
        {
          id: `spc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          name: '',
          indoorOutdoor: 'Open Lawn',
          capacitySeating: 250,
          capacityFloating: 450,
          areaSqFt: 8000,
          baseRentalInr: 45000,
          roomsAvailableCount: 12,
          parkingCapacityCars: 60,
          cateringPolicy: 'outside_allowed',
          description: '',
          photos: [],
        },
      ],
      bookedRanges: [],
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

  const openEditVenue = (ven: VenueProfileDoc) => {
    setVenuePhotoUrlDraft('');
    setSpacePhotoUrlDrafts({});
    setBookedFromDraft('');
    setBookedToDraft('');
    setBookedNoteDraft('');
    setBookedSpaceDraft('all');
    const existingSpaces = Array.isArray(ven.spaces) ? ven.spaces : [];
    if (existingSpaces.length === 0) {
      setAutoSeededHallNotice(true);
      setEditingVenue({
        ...ven,
        spaces: [
          {
            id: `spc_${Date.now().toString(36)}`,
            name: ven.name.trim(),
            indoorOutdoor: ven.venueType === 'Wedding Lawn' ? 'Open Lawn' : 'Indoor AC',
            capacitySeating: 250,
            capacityFloating: 450,
            areaSqFt: 8000,
            baseRentalInr: 45000,
            roomsAvailableCount: ven.roomsAvailableCount,
            parkingCapacityCars: ven.parkingCapacityCars,
            cateringPolicy: ven.cateringPolicy,
            description: '',
            photos: [],
          },
        ],
      });
    } else {
      setAutoSeededHallNotice(false);
      setEditingVenue({
        ...ven,
        spaces: existingSpaces.map((sp) => ({
          ...sp,
          photos: Array.isArray(sp.photos) ? sp.photos : [],
        })),
      });
    }
  };

  const openNewAsset = () => {
    const nowIso = new Date().toISOString();
    setAssetPhotoUrlDraft('');
    setConfirmDeleteAssetId(null);
    setEditingAsset({
      id: `eq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: '',
      category: 'Live Food Counters',
      totalUnitsOwned: 5,
      unitLabel: 'per day',
      dailyRentalRateInr: 2500,
      photos: [],
      youtubeUrl: '',
      howItWorks: '',
      showOnStorefront: true,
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
    return [...vendors]
      .filter((v) => {
        if (!q) return true;
        return `${v.businessName} ${v.contactPerson} ${v.vendorCategory} ${v.city} ${v.phone}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) =>
        (b.updatedAtIso || b.createdAtIso || '').localeCompare(
          a.updatedAtIso || a.createdAtIso || ''
        )
      );
  }, [vendors, search]);

  const filteredVenues = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...venues]
      .filter((v) => {
        if (!matchVenueArea(v, venueAreaFilter)) return false;
        if (!q) return true;
        const spaceNames = (v.spaces || []).map((s) => s.name).join(' ');
        return `${v.name} ${v.venueType} ${v.city} ${v.address} ${spaceNames}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) =>
        (b.updatedAtIso || b.createdAtIso || '').localeCompare(
          a.updatedAtIso || a.createdAtIso || ''
        )
      );
  }, [venues, search, venueAreaFilter]);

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
          {tab === 'venues' && (
            <select
              value={venueAreaFilter}
              onChange={(e) => setVenueAreaFilter(e.target.value)}
              aria-label="Filter venues by Sonbhadra area"
              className="py-1.5 px-3 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-[#411902]"
            >
              <option value="All Areas">All Sonbhadra Areas</option>
              {SONBHADRA_AREAS.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </select>
          )}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search partner, venue, area..."
              className="pl-8 pr-3 py-1.5 rounded-lg border border-stone-300 text-xs w-52"
            />
          </div>
          <button
            type="button"
            disabled={refreshingCloud}
            onClick={async () => {
              setRefreshingCloud(true);
              try {
                await Promise.all([
                  refreshVendors(true),
                  refreshVenues(true),
                  refreshEquipmentAssets(true),
                  refreshEventProjects(true),
                  refreshMasterCatalogue({ publishedOnly: false, force: true }),
                ]);
                showToast('Vendors, venues, assets & projects refreshed from cloud.');
              } finally {
                setRefreshingCloud(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-[#411902] cursor-pointer disabled:opacity-50"
            title="Refresh from Firestore"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingCloud ? 'animate-spin' : ''}`} />
            {refreshingCloud ? 'Refreshing...' : 'Refresh'}
          </button>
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
                {ven.photos[0] ? (
                  <div className="h-44 w-full bg-stone-100 relative overflow-hidden">
                    <img
                      src={ven.photos[0]}
                      alt={ven.name}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded bg-black/65 text-white text-[10px] font-bold uppercase">
                      {ven.venueType} • {ven.city}
                    </span>
                    {ven.photos.length > 1 && (
                      <button
                        type="button"
                        onClick={() => openEditVenue(ven)}
                        title="Manage venue photos"
                        className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-black/65 hover:bg-black/80 text-white text-[10px] font-mono font-semibold tabular-nums cursor-pointer"
                      >
                        {ven.photos.length} Photos
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="h-32 w-full bg-[#FAF6F0] border-b border-stone-200/70 flex flex-col items-center justify-center gap-1.5 text-stone-400">
                    <ImagePlus className="w-6 h-6" />
                    <span className="text-[11px] font-semibold">No venue photo yet</span>
                    <span className="text-[10px] text-stone-500 uppercase tracking-wide">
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

                  {ven.spaces.length === 0 ? (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                      <strong>Hall details missing:</strong> Click{' '}
                      <span className="underline font-semibold">Edit Venue &amp; Spaces</span> to
                      add Seating Guests, Floating Guests, Area (sq.ft), Rental &amp; Hall Photos.
                    </div>
                  ) : (
                    <div className="space-y-1.5 pt-1">
                      {ven.spaces.map((sp) => {
                        const spRooms = sp.roomsAvailableCount ?? ven.roomsAvailableCount;
                        const spCars = sp.parkingCapacityCars ?? ven.parkingCapacityCars;
                        const spPolicy = sp.cateringPolicy ?? ven.cateringPolicy;
                        const spPolicyLabel =
                          spPolicy === 'in_house_only'
                            ? 'In-House Only'
                            : spPolicy === 'panel_royalty'
                              ? 'Panel Royalty'
                              : 'Outside Allowed';
                        return (
                          <div
                            key={sp.id}
                            className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 flex items-center justify-between text-xs gap-2"
                          >
                            <div className="min-w-0">
                              <span className="font-bold text-[#411902]">{sp.name}</span>
                              <span className="text-[11px] text-stone-500 block">
                                {sp.indoorOutdoor} • Seat {sp.capacitySeating} / Float{' '}
                                {sp.capacityFloating} • {sp.areaSqFt.toLocaleString('en-IN')} sq.ft
                                {' • '}
                                {spRooms} Rooms • {spCars} Cars • {spPolicyLabel}
                              </span>
                            </div>
                            <span className="font-mono font-bold text-[#A5374F] shrink-0">
                              ₹{sp.baseRentalInr.toLocaleString('en-IN')}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {(() => {
                    const upcoming = getActiveBookedRangesForSpace(ven);
                    if (upcoming.length === 0) return null;
                    return (
                      <div className="pt-2 border-t border-stone-100 space-y-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700">
                          Upcoming Booked / Hold Dates ({upcoming.length})
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {upcoming.slice(0, 3).map((br) => {
                            const spName =
                              br.spaceId && br.spaceId !== 'all'
                                ? ven.spaces.find((s) => s.id === br.spaceId)?.name
                                : 'All Halls';
                            return (
                              <span
                                key={br.id}
                                className="px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-[10px] font-semibold text-rose-800 tabular-nums"
                              >
                                {formatDateRangeLabel(br.fromDate, br.toDate)}
                                {spName ? ` · ${spName}` : ''}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              <div className="px-4 py-3 border-t border-stone-100 flex items-center justify-between">
                <span className="text-[11px] text-stone-500">
                  Manager: {ven.contactManagerName} ({ven.contactPhone})
                </span>
                <button
                  type="button"
                  onClick={() => openEditVenue(ven)}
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
          {equipment.map((eq) => {
            const yt = parseYouTubeVideo(eq.youtubeUrl);
            const photos = Array.isArray(eq.photos) ? eq.photos.filter(Boolean) : [];
            const cover = photos[0] || yt?.thumbnailUrl || '';
            const visibleToCustomers = eq.active && eq.showOnStorefront !== false;

            return (
              <div
                key={eq.id}
                className="bg-white rounded-2xl border border-stone-200 overflow-hidden flex flex-col justify-between shadow-2xs"
              >
                <div>
                  {/* Cover Photo or YouTube Thumbnail */}
                  <div className="h-44 w-full bg-[#FAF6F0] relative overflow-hidden border-b border-stone-200/70">
                    {cover ? (
                      <>
                        <img
                          src={cover}
                          alt={eq.name}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/25" />
                        {yt && (
                          <button
                            type="button"
                            onClick={() => setPreviewVideoAsset(eq)}
                            aria-label={`Play demo video for ${eq.name}`}
                            className="absolute inset-0 flex items-center justify-center group cursor-pointer"
                          >
                            <span className="w-12 h-12 rounded-full bg-[#411902]/90 border-2 border-[#E6B980] text-[#F5D8A8] flex items-center justify-center shadow-lg transition-transform group-hover:scale-110">
                              <Play className="w-5 h-5 fill-[#F5D8A8] ml-0.5" />
                            </span>
                          </button>
                        )}
                      </>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-stone-400">
                        <ImagePlus className="w-6 h-6" />
                        <span className="text-[11px] font-semibold">No photo or demo video</span>
                        <span className="text-[10px] text-stone-500">
                          Click Edit to add YouTube video &amp; photos
                        </span>
                      </div>
                    )}

                    {/* Top status badges */}
                    <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                          visibleToCustomers
                            ? 'bg-emerald-700/90 text-white'
                            : 'bg-stone-700/85 text-stone-100'
                        }`}
                      >
                        {visibleToCustomers ? (
                          <Eye className="w-3 h-3" />
                        ) : (
                          <EyeOff className="w-3 h-3" />
                        )}
                        {visibleToCustomers ? 'Live for Users' : 'Admin Only'}
                      </span>

                      <div className="flex items-center gap-1">
                        {yt && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#991B1B]/90 text-white text-[10px] font-bold">
                            <Film className="w-3 h-3" />
                            Video
                          </span>
                        )}
                        {photos.length > 0 && (
                          <span className="px-2 py-0.5 rounded bg-black/65 text-white text-[10px] font-mono font-semibold tabular-nums">
                            {photos.length} {photos.length === 1 ? 'Photo' : 'Photos'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="p-4 space-y-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#A5374F]">
                      {eq.category}
                    </span>
                    <h3 className="font-bold text-base text-[#411902] leading-snug">{eq.name}</h3>
                    <div className="p-2.5 rounded-xl bg-[#FAF6F0] flex justify-between text-xs">
                      <span>
                        Owned Fleet: <strong>{eq.totalUnitsOwned}</strong>
                      </span>
                      <span className="font-mono font-bold text-[#411902] tabular-nums">
                        ₹{eq.dailyRentalRateInr.toLocaleString('en-IN')} / {eq.unitLabel}
                      </span>
                    </div>
                    {eq.howItWorks && (
                      <p className="text-[11px] text-[#52443D] leading-relaxed">{eq.howItWorks}</p>
                    )}
                    {eq.notes && (
                      <p className="text-[11px] text-stone-500 italic">{eq.notes}</p>
                    )}
                  </div>
                </div>

                <div className="px-4 pb-4 pt-1 flex items-center gap-2">
                  {yt && (
                    <button
                      type="button"
                      onClick={() => setPreviewVideoAsset(eq)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#411902] text-[#F5D8A8] hover:bg-[#5B270A] text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-[#F5D8A8]" />
                      <span>Demo</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setAssetPhotoUrlDraft('');
                      setConfirmDeleteAssetId(null);
                      setEditingAsset({
                        ...eq,
                        photos: Array.isArray(eq.photos) ? eq.photos : [],
                        youtubeUrl: eq.youtubeUrl || '',
                        howItWorks: eq.howItWorks || '',
                        showOnStorefront: eq.showOnStorefront ?? true,
                      });
                    }}
                    className="flex-1 px-3.5 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-bold text-[#411902] cursor-pointer"
                  >
                    Edit Photo, Video &amp; Stock
                  </button>
                </div>
              </div>
            );
          })}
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
                          blockedDates: [blockedDateInput, ...editingVendor.blockedDates],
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
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-[#D7C2B9]/80">
            <div className="px-5 py-3.5 border-b border-[#D7C2B9]/60 bg-[#FFF8F0] flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-[#411902]">
                  Venue &amp; Banquet Hall Editor
                </h3>
                <p className="text-[11px] text-[#7D6658]">
                  Manage venue details, halls/lawns capacity &amp; photo gallery
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingVenue(null);
                  setVenuePhotoUrlDraft('');
                }}
                aria-label="Close editor"
                className="p-1.5 rounded-full bg-white border border-[#D7C2B9] hover:border-[#411902] text-[#411902] cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {/* Step 1: Main Property Details */}
              <div className="space-y-3">
                <div className="border-b border-stone-200/80 pb-2">
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#9A6B2F]">
                    Step 1 · Main Property / Venue Identity
                  </p>
                  <p className="text-[11px] text-stone-500">
                    Pehle main venue complex ki poori detail bharein — iske andar aap alag-alag
                    Halls &amp; Lawns neeche Step 2 me add karenge.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-[#411902]">Main Venue / Property Name *</span>
                    <input
                      type="text"
                      value={editingVenue.name}
                      onChange={(e) => setEditingVenue({ ...editingVenue, name: e.target.value })}
                      placeholder="e.g. Heritage Lawn & AC Banquet"
                      className="h-9 px-3 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#411902]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-[#411902]">Venue Type *</span>
                    <select
                      value={editingVenue.venueType}
                      onChange={(e) =>
                        setEditingVenue({
                          ...editingVenue,
                          venueType: e.target.value as VenueProfileDoc['venueType'],
                        })
                      }
                      className="h-9 px-3 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#411902]"
                    >
                      <option value="Banquet Hall">Banquet Hall</option>
                      <option value="Wedding Lawn">Wedding Lawn</option>
                      <option value="Resort">Resort</option>
                      <option value="Hotel">Hotel</option>
                      <option value="Farmhouse">Farmhouse</option>
                      <option value="Community Hall">Community Hall</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-[#411902]">Sonbhadra Area / Town *</span>
                    <select
                      value={editingVenue.city}
                      onChange={(e) => setEditingVenue({ ...editingVenue, city: e.target.value })}
                      className="h-9 px-3 rounded-lg border border-stone-300 bg-white font-semibold text-[#411902] focus:outline-none focus:border-[#411902]"
                    >
                      {SONBHADRA_AREAS.map((area) => (
                        <option key={area} value={area}>
                          {area}
                        </option>
                      ))}
                      {editingVenue.city &&
                        !(SONBHADRA_AREAS as readonly string[]).includes(editingVenue.city) && (
                          <option value={editingVenue.city}>{editingVenue.city}</option>
                        )}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-[#411902]">Full Address &amp; Landmark *</span>
                    <input
                      type="text"
                      value={editingVenue.address}
                      onChange={(e) => setEditingVenue({ ...editingVenue, address: e.target.value })}
                      placeholder="Road, Landmark, Locality"
                      className="h-9 px-3 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#411902]"
                    />
                  </label>
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-[#411902]">Manager Name</span>
                  <input
                    type="text"
                    value={editingVenue.contactManagerName}
                    onChange={(e) =>
                      setEditingVenue({ ...editingVenue, contactManagerName: e.target.value })
                    }
                    placeholder="Contact Person"
                    className="h-9 px-3 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#411902]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-[#411902]">Manager Phone</span>
                  <input
                    type="tel"
                    value={editingVenue.contactPhone}
                    onChange={(e) =>
                      setEditingVenue({ ...editingVenue, contactPhone: e.target.value })
                    }
                    placeholder="+91 98XXXXXXXX"
                    className="h-9 px-3 rounded-lg border border-stone-300 bg-white font-mono focus:outline-none focus:border-[#411902]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-[#411902]">
                    Default Guest Rooms (Property)
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={editingVenue.roomsAvailableCount}
                    onChange={(e) =>
                      setEditingVenue({
                        ...editingVenue,
                        roomsAvailableCount: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="h-9 px-3 rounded-lg border border-stone-300 bg-white font-mono tabular-nums focus:outline-none focus:border-[#411902]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-[#411902]">
                    Default Parking Capacity (Cars)
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={editingVenue.parkingCapacityCars}
                    onChange={(e) =>
                      setEditingVenue({
                        ...editingVenue,
                        parkingCapacityCars: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="h-9 px-3 rounded-lg border border-stone-300 bg-white font-mono tabular-nums focus:outline-none focus:border-[#411902]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-[#411902]">Catering Policy *</span>
                  <select
                    value={editingVenue.cateringPolicy}
                    onChange={(e) =>
                      setEditingVenue({
                        ...editingVenue,
                        cateringPolicy: e.target.value as VenueProfileDoc['cateringPolicy'],
                      })
                    }
                    className="h-9 px-3 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#411902]"
                  >
                    <option value="outside_allowed">Outside Catering Allowed</option>
                    <option value="in_house_only">In-House Catering Only</option>
                    <option value="panel_royalty">Panel Catering (Royalty Applies)</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-[#411902]">Decor &amp; Setup Policy</span>
                  <input
                    type="text"
                    value={editingVenue.decorPolicy}
                    onChange={(e) =>
                      setEditingVenue({ ...editingVenue, decorPolicy: e.target.value })
                    }
                    placeholder="e.g. Approved panel decor permitted"
                    className="h-9 px-3 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#411902]"
                  />
                </label>
                </div>
              </div>

              {/* Step 2: Individual Halls, Lawns & Spaces (Each with full details & dedicated photo gallery) */}
              <div className="space-y-3 pt-3 border-t border-stone-200/80">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#9A6B2F]">
                      Step 2 · Individual Halls &amp; Lawns Inside This Venue ({editingVenue.spaces.length})
                    </p>
                    <p className="text-[11px] text-stone-500">
                      Har Hall / Lawn ki Seating, Floating, Area, Rental, Guest Rooms, Car Parking
                      aur uski apni alag Photos neeche bharein. Customer jab tile badlega to yeh
                      saari detail aur photo automatically change hongi.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const incomplete = editingVenue.spaces.find(
                        (s) =>
                          !s.name.trim() ||
                          s.name.trim().toLowerCase() === 'new lawn / hall' ||
                          s.capacitySeating <= 0
                      );
                      if (incomplete) {
                        showToast(
                          'Pehle maujooda Hall / Lawn ka naam aur Seating Capacity poora bharein, phir doosra Add karein.'
                        );
                        return;
                      }
                      const sp: VenueSpaceItem = {
                        id: `spc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                        name: '',
                        indoorOutdoor: 'Open Lawn',
                        capacitySeating: 250,
                        capacityFloating: 450,
                        areaSqFt: 5000,
                        baseRentalInr: 45000,
                        roomsAvailableCount: editingVenue.roomsAvailableCount,
                        parkingCapacityCars: editingVenue.parkingCapacityCars,
                        cateringPolicy: editingVenue.cateringPolicy,
                        description: '',
                        photos: [],
                      };
                      setEditingVenue({ ...editingVenue, spaces: [sp, ...editingVenue.spaces] });
                      showToast('Naya Hall / Lawn upar add ho gaya — details bharein.');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#411902] text-white font-bold cursor-pointer hover:bg-[#5B270A] transition-colors shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {editingVenue.spaces.length === 0
                        ? 'Add First Hall / Lawn'
                        : 'Add Another Hall / Lawn'}
                    </span>
                  </button>
                </div>

                {autoSeededHallNotice && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                    Is venue me abhi koi individual Hall / Lawn add nahi tha, isliye neeche pehla
                    Hall card ready kar diya gaya hai. Kripya iski{' '}
                    <strong>Seating, Floating, Area (sq.ft), Rental, Rooms, Parking</strong> aur{' '}
                    <strong>Photos</strong> check karke <strong>Save Venue</strong> dabayein.
                  </div>
                )}

                {editingVenue.spaces.map((sp, idx) => {
                  const spPhotos = Array.isArray(sp.photos) ? sp.photos.filter(Boolean) : [];
                  const spUrlDraft = spacePhotoUrlDrafts[sp.id] || '';
                  const isUploadingThisSpace = uploadingSpacePhotoId === sp.id;
                  const updateSpace = (patch: Partial<VenueSpaceItem>) => {
                    const copy = [...editingVenue.spaces];
                    copy[idx] = { ...sp, ...patch };
                    setEditingVenue({ ...editingVenue, spaces: copy });
                  };

                  return (
                    <div
                      key={sp.id}
                      className="p-4 rounded-xl bg-[#FAF6F0] border border-[#D7C2B9] space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E5D6C5]">
                        <span className="text-xs font-bold text-[#411902] inline-flex items-center gap-1.5 flex-wrap">
                          <span>
                            Hall / Lawn #{editingVenue.spaces.length - idx}
                            {sp.name.trim() ? ` · ${sp.name.trim()}` : ' (Details Required)'}
                          </span>
                          {!sp.name.trim() && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase">
                              New
                            </span>
                          )}
                        </span>
                        {editingVenue.spaces.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setEditingVenue({
                                ...editingVenue,
                                spaces: editingVenue.spaces.filter((x) => x.id !== sp.id),
                              })
                            }
                            className="text-rose-600 hover:text-rose-700 font-bold text-[11px] cursor-pointer"
                          >
                            Remove Hall
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] font-semibold text-[#411902]">
                            Hall / Lawn Name *
                          </span>
                          <input
                            type="text"
                            value={sp.name}
                            onChange={(e) => updateSpace({ name: e.target.value })}
                            placeholder="e.g. Royal Emerald Lawn / Darbar AC Hall"
                            className="h-9 px-3 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#411902]"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] font-semibold text-[#411902]">
                            Hall Setting *
                          </span>
                          <select
                            value={sp.indoorOutdoor}
                            onChange={(e) =>
                              updateSpace({
                                indoorOutdoor: e.target.value as VenueSpaceItem['indoorOutdoor'],
                              })
                            }
                            className="h-9 px-3 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#411902]"
                          >
                            <option value="Indoor AC">Indoor AC</option>
                            <option value="Open Lawn">Open Lawn</option>
                            <option value="Semi-Covered">Semi-Covered</option>
                            <option value="Poolside / Terrace">Poolside / Terrace</option>
                          </select>
                        </label>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        <label className="flex flex-col gap-1">
                          <span className="text-[10.5px] font-semibold text-[#411902]">
                            Seating Guests *
                          </span>
                          <input
                            type="number"
                            min={0}
                            value={sp.capacitySeating}
                            onChange={(e) =>
                              updateSpace({ capacitySeating: Math.max(0, Number(e.target.value) || 0) })
                            }
                            className="h-9 px-2.5 rounded-lg border border-stone-300 bg-white font-mono tabular-nums focus:outline-none focus:border-[#411902]"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[10.5px] font-semibold text-[#411902]">
                            Floating Guests
                          </span>
                          <input
                            type="number"
                            min={0}
                            value={sp.capacityFloating}
                            onChange={(e) =>
                              updateSpace({ capacityFloating: Math.max(0, Number(e.target.value) || 0) })
                            }
                            className="h-9 px-2.5 rounded-lg border border-stone-300 bg-white font-mono tabular-nums focus:outline-none focus:border-[#411902]"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[10.5px] font-semibold text-[#411902]">
                            Area (sq.ft)
                          </span>
                          <input
                            type="number"
                            min={0}
                            value={sp.areaSqFt}
                            onChange={(e) =>
                              updateSpace({ areaSqFt: Math.max(0, Number(e.target.value) || 0) })
                            }
                            className="h-9 px-2.5 rounded-lg border border-stone-300 bg-white font-mono tabular-nums focus:outline-none focus:border-[#411902]"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[10.5px] font-semibold text-[#411902]">
                            Base Rental (₹)
                          </span>
                          <input
                            type="number"
                            min={0}
                            value={sp.baseRentalInr}
                            onChange={(e) =>
                              updateSpace({ baseRentalInr: Math.max(0, Number(e.target.value) || 0) })
                            }
                            className="h-9 px-2.5 rounded-lg border border-stone-300 bg-white font-mono tabular-nums focus:outline-none focus:border-[#411902]"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[10.5px] font-semibold text-[#411902]">
                            Guest Rooms (This Hall)
                          </span>
                          <input
                            type="number"
                            min={0}
                            value={sp.roomsAvailableCount ?? editingVenue.roomsAvailableCount}
                            onChange={(e) =>
                              updateSpace({
                                roomsAvailableCount: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="h-9 px-2.5 rounded-lg border border-stone-300 bg-white font-mono tabular-nums focus:outline-none focus:border-[#411902]"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[10.5px] font-semibold text-[#411902]">
                            Car Parking (This Hall)
                          </span>
                          <input
                            type="number"
                            min={0}
                            value={sp.parkingCapacityCars ?? editingVenue.parkingCapacityCars}
                            onChange={(e) =>
                              updateSpace({
                                parkingCapacityCars: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="h-9 px-2.5 rounded-lg border border-stone-300 bg-white font-mono tabular-nums focus:outline-none focus:border-[#411902]"
                          />
                        </label>
                        <label className="flex flex-col gap-1 col-span-2 sm:col-span-3">
                          <span className="text-[10.5px] font-semibold text-[#411902]">
                            Catering Policy (This Hall) *
                          </span>
                          <select
                            value={sp.cateringPolicy ?? editingVenue.cateringPolicy}
                            onChange={(e) =>
                              updateSpace({
                                cateringPolicy: e.target.value as VenueProfileDoc['cateringPolicy'],
                              })
                            }
                            className="h-9 px-2.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#411902]"
                          >
                            <option value="outside_allowed">Outside Catering Allowed</option>
                            <option value="in_house_only">In-House Catering Only</option>
                            <option value="panel_royalty">Panel Catering (Royalty Applies)</option>
                          </select>
                        </label>
                      </div>

                      <label className="flex flex-col gap-1">
                        <span className="text-[10.5px] font-semibold text-[#411902]">
                          Hall Highlights / Special Notes (Optional)
                        </span>
                        <input
                          type="text"
                          value={sp.description || ''}
                          onChange={(e) => updateSpace({ description: e.target.value })}
                          placeholder="e.g. Pillarless ceiling, bridal room attached, DJ stage space..."
                          className="h-9 px-3 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#411902]"
                        />
                      </label>

                      {/* Dedicated Hall / Lawn Photo Upload & Gallery */}
                      <div className="pt-2.5 border-t border-[#E5D6C5] space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="text-[11px] font-bold text-[#411902]">
                              Photos of {sp.name.trim() || `Hall / Lawn #${idx + 1}`} ({spPhotos.length})
                            </span>
                            <p className="text-[10.5px] text-stone-500">
                              Sirf isi Hall / Lawn ke card &amp; detail popup me &ldquo;Hall Photo&rdquo; label ke sath dikhengi.
                            </p>
                          </div>
                          <label
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#411902] text-white text-[11px] font-bold whitespace-nowrap shrink-0 ${
                              isUploadingThisSpace
                                ? 'opacity-70 cursor-wait'
                                : 'hover:bg-[#5B270A] cursor-pointer'
                            }`}
                          >
                            {isUploadingThisSpace ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Upload className="w-3.5 h-3.5" />
                            )}
                            <span>{isUploadingThisSpace ? 'Uploading...' : 'Upload Hall Photo(s)'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              className="hidden"
                              disabled={isUploadingThisSpace}
                              onChange={async (e) => {
                                const files = Array.from(e.target.files ?? []);
                                e.target.value = '';
                                if (files.length === 0) return;
                                setUploadingSpacePhotoId(sp.id);
                                try {
                                  const uploaded: string[] = [];
                                  for (const file of files) {
                                    const url = await uploadCatalogueMediaFile(file, 'venues', {
                                      forceFreshUpload: true,
                                      sectionTitle: 'Venue Spaces',
                                      itemTitle: `${editingVenue?.name || 'Venue'} ${sp.name || 'Space'}`,
                                    });
                                    if (url) uploaded.push(url);
                                  }
                                  if (uploaded.length > 0) {
                                    setEditingVenue((prev) => {
                                      if (!prev) return prev;
                                      return {
                                        ...prev,
                                        spaces: prev.spaces.map((item) =>
                                          item.id === sp.id
                                            ? {
                                                ...item,
                                                photos: [
                                                  ...uploaded,
                                                  ...(item.photos || []),
                                                ].slice(0, 8),
                                              }
                                            : item
                                        ),
                                      };
                                    });
                                    showToast(
                                      `${uploaded.length} photo uploaded for ${sp.name.trim() || `Hall #${editingVenue.spaces.length - idx}`}`
                                    );
                                  }
                                } catch {
                                  showToast('Hall photo upload failed — try a smaller JPG/PNG');
                                } finally {
                                  setUploadingSpacePhotoId(null);
                                }
                              }}
                            />
                          </label>
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="url"
                            value={spUrlDraft}
                            onChange={(e) =>
                              setSpacePhotoUrlDrafts((prev) => ({
                                ...prev,
                                [sp.id]: e.target.value,
                              }))
                            }
                            placeholder="Or paste photo URL for this hall (https://...)"
                            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-stone-300 bg-white text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const check = validateExternalMediaUrl(spUrlDraft, 'image');
                              if (!check.ok) {
                                showToast(check.error);
                                return;
                              }
                              updateSpace({ photos: [check.url, ...spPhotos].slice(0, 8) });
                              setSpacePhotoUrlDrafts((prev) => ({ ...prev, [sp.id]: '' }));
                              showToast(`Hall photo URL added (${check.providerLabel})`);
                            }}
                            className="h-8 px-3 rounded-lg border border-[#411902] text-[#411902] bg-white hover:bg-[#FAF4EC] font-bold text-[11px] cursor-pointer shrink-0"
                          >
                            Add URL
                          </button>
                        </div>

                        {spPhotos.length > 0 && (
                          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                            {spPhotos.map((pUrl, pIdx) => (
                              <div
                                key={`${pUrl.slice(0, 20)}-${pIdx}`}
                                className={`rounded-lg overflow-hidden border bg-white ${
                                  pIdx === 0 ? 'border-[#C99B63] ring-1 ring-[#C99B63]/40' : 'border-stone-200'
                                }`}
                              >
                                <div className="aspect-[4/3] bg-stone-100 relative overflow-hidden">
                                  <img src={pUrl} alt="" className="w-full h-full object-cover" />
                                  {pIdx === 0 && (
                                    <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#411902]/90 text-[#F5D8A8] text-[9px] font-bold">
                                      Hall Cover
                                    </span>
                                  )}
                                </div>
                                <div className="px-1.5 py-1 flex items-center justify-between gap-1 text-[10px]">
                                  {pIdx === 0 ? (
                                    <span className="text-[#9A6B2F] font-semibold">Primary</span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateSpace({
                                          photos: [
                                            pUrl,
                                            ...spPhotos.filter((_, i) => i !== pIdx),
                                          ],
                                        })
                                      }
                                      className="text-[#411902] font-semibold hover:underline cursor-pointer"
                                    >
                                      Set Cover
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateSpace({
                                        photos: spPhotos.filter((_, i) => i !== pIdx),
                                      })
                                    }
                                    className="text-rose-600 hover:underline font-semibold cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Partner Booked / Unavailable Dates (From → To) */}
              <div className="space-y-3 pt-3 border-t border-stone-200/80">
                <div>
                  <span className="font-bold text-sm text-[#411902]">
                    Partner Booked Dates (From – To)
                  </span>
                  <p className="text-[11px] text-stone-500">
                    Record dates reported by the partner venue so customers immediately see which
                    hall is already booked or available for their event date.
                  </p>
                </div>

                <div className="rounded-xl bg-[#FAF6F0] border border-[#E5D6C5] p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <label className="sm:col-span-3 flex flex-col gap-1">
                    <span className="text-[10.5px] font-semibold text-[#411902]">Hall / Lawn</span>
                    <select
                      value={bookedSpaceDraft}
                      onChange={(e) => setBookedSpaceDraft(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-stone-300 bg-white text-xs"
                    >
                      <option value="all">Entire Venue</option>
                      {editingVenue.spaces.map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {sp.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="sm:col-span-2 flex flex-col gap-1">
                    <span className="text-[10.5px] font-semibold text-[#411902]">From Date</span>
                    <input
                      type="date"
                      value={bookedFromDraft}
                      onChange={(e) => {
                        setBookedFromDraft(e.target.value);
                        if (!bookedToDraft || bookedToDraft < e.target.value) {
                          setBookedToDraft(e.target.value);
                        }
                      }}
                      className="h-9 px-2 rounded-lg border border-stone-300 bg-white text-xs"
                    />
                  </label>
                  <label className="sm:col-span-2 flex flex-col gap-1">
                    <span className="text-[10.5px] font-semibold text-[#411902]">To Date</span>
                    <input
                      type="date"
                      min={bookedFromDraft || undefined}
                      value={bookedToDraft}
                      onChange={(e) => setBookedToDraft(e.target.value)}
                      className="h-9 px-2 rounded-lg border border-stone-300 bg-white text-xs"
                    />
                  </label>
                  <label className="sm:col-span-2 flex flex-col gap-1">
                    <span className="text-[10.5px] font-semibold text-[#411902]">Status</span>
                    <select
                      value={bookedStatusDraft}
                      onChange={(e) =>
                        setBookedStatusDraft(e.target.value as VenueBookedRange['status'])
                      }
                      className="h-9 px-2 rounded-lg border border-stone-300 bg-white text-xs"
                    >
                      <option value="booked">Booked</option>
                      <option value="hold">On Hold</option>
                      <option value="maintenance">Maintenance</option>
                    </select>
                  </label>
                  <label className="sm:col-span-3 flex flex-col gap-1">
                    <span className="text-[10.5px] font-semibold text-[#411902]">
                      Note (Optional)
                    </span>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={bookedNoteDraft}
                        onChange={(e) => setBookedNoteDraft(e.target.value)}
                        placeholder="e.g. Wedding"
                        className="h-9 px-2.5 rounded-lg border border-stone-300 bg-white text-xs min-w-0 flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!bookedFromDraft) {
                            showToast('Please select a From Date');
                            return;
                          }
                          const endDate =
                            bookedToDraft && bookedToDraft >= bookedFromDraft
                              ? bookedToDraft
                              : bookedFromDraft;
                          const entry: VenueBookedRange = {
                            id: `br_${Date.now().toString(36)}`,
                            spaceId: bookedSpaceDraft || 'all',
                            fromDate: bookedFromDraft,
                            toDate: endDate,
                            status: bookedStatusDraft,
                            note: bookedNoteDraft.trim(),
                          };
                          setEditingVenue({
                            ...editingVenue,
                            bookedRanges: [entry, ...(editingVenue.bookedRanges || [])],
                          });
                          setBookedFromDraft('');
                          setBookedToDraft('');
                          setBookedNoteDraft('');
                          showToast('Booked date range added — click Save Venue');
                        }}
                        className="h-9 px-3 rounded-lg bg-[#411902] hover:bg-[#5B270A] text-white font-bold text-xs cursor-pointer shrink-0"
                      >
                        Add
                      </button>
                    </div>
                  </label>
                </div>

                {(editingVenue.bookedRanges || []).length > 0 ? (
                  <div className="space-y-1.5">
                    {(editingVenue.bookedRanges || []).map((br) => {
                      const spName =
                        br.spaceId && br.spaceId !== 'all'
                          ? editingVenue.spaces.find((s) => s.id === br.spaceId)?.name ||
                            'Specific Hall'
                          : 'Entire Venue';
                      return (
                        <div
                          key={br.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-stone-200 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                br.status === 'booked'
                                  ? 'bg-rose-100 text-rose-800'
                                  : br.status === 'hold'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-stone-200 text-stone-700'
                              }`}
                            >
                              {br.status}
                            </span>
                            <span className="font-mono font-bold text-[#411902] tabular-nums">
                              {formatDateRangeLabel(br.fromDate, br.toDate)}
                            </span>
                            <span className="text-stone-600">· {spName}</span>
                            {br.note && <span className="text-stone-500">({br.note})</span>}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setEditingVenue({
                                ...editingVenue,
                                bookedRanges: (editingVenue.bookedRanges || []).filter(
                                  (item) => item.id !== br.id
                                ),
                              })
                            }
                            className="text-rose-600 hover:underline font-semibold text-[11px] cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] text-stone-500 italic">
                    No booked dates added yet — all halls will show as open for enquiry.
                  </p>
                )}
              </div>

              {/* Main Property Cover & Exterior Photos */}
              <div className="space-y-3 pt-3 border-t border-stone-200/80">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-sm text-[#411902]">
                      Main Property Cover &amp; Exterior Photos ({editingVenue.photos.length})
                    </span>
                    <p className="text-[11px] text-stone-500">
                      Ye photos sirf Main Venue card (&ldquo;{editingVenue.name.trim() || 'Main Property'}&rdquo;) ke liye hain. Har Hall/Lawn ki alag photo upar Step 2 me uske box ke andar upload karein.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {editingVenue.photos.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingVenue({ ...editingVenue, photos: [editingVenue.photos[0]] });
                          showToast('Extra photos removed — click Save Venue to confirm');
                        }}
                        className="px-3 py-2 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold whitespace-nowrap cursor-pointer"
                      >
                        Keep Only Cover
                      </button>
                    )}

                    <label
                      className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#411902] text-[#FFFDF9] text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                        uploadingVenuePhoto
                          ? 'opacity-70 cursor-wait'
                          : 'hover:bg-[#5B270A] cursor-pointer'
                      }`}
                    >
                    {uploadingVenuePhoto ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    <span>{uploadingVenuePhoto ? 'Uploading...' : 'Upload Photo(s)'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      disabled={uploadingVenuePhoto}
                      onChange={async (e) => {
                        const files = Array.from(e.target.files ?? []);
                        e.target.value = '';
                        if (files.length === 0) return;
                        setUploadingVenuePhoto(true);
                        try {
                          const uploaded: string[] = [];
                          for (const file of files) {
                            const url = await uploadCatalogueMediaFile(file, 'venues', {
                              forceFreshUpload: true,
                              sectionTitle: 'Venue Directory',
                              itemTitle: editingVenue?.name || 'Venue Photo',
                            });
                            if (url) uploaded.push(url);
                          }
                          if (uploaded.length > 0) {
                            setEditingVenue((prev) =>
                              prev ? { ...prev, photos: [...uploaded, ...prev.photos] } : prev
                            );
                            showToast(
                              `${uploaded.length} venue photo${uploaded.length > 1 ? 's' : ''} uploaded`
                            );
                          }
                        } catch {
                          showToast('Photo upload failed — please try a smaller JPG/PNG');
                        } finally {
                          setUploadingVenuePhoto(false);
                        }
                      }}
                    />
                  </label>
                  </div>
                </div>

                {/* Paste Image URL helper */}
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={venuePhotoUrlDraft}
                    onChange={(e) => setVenuePhotoUrlDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const check = validateExternalMediaUrl(venuePhotoUrlDraft, 'image');
                        if (!check.ok) {
                          showToast(check.error);
                          return;
                        }
                        setEditingVenue({ ...editingVenue, photos: [check.url, ...editingVenue.photos] });
                        setVenuePhotoUrlDraft('');
                        showToast(`Image URL added as cover (${check.providerLabel})`);
                      }
                    }}
                    placeholder="Or paste an image URL (Cloudinary / R2 / ImageKit · no Google Drive)"
                    className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-stone-300 bg-white text-xs focus:outline-none focus:border-[#411902]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const check = validateExternalMediaUrl(venuePhotoUrlDraft, 'image');
                      if (!check.ok) {
                        showToast(check.error);
                        return;
                      }
                      setEditingVenue({ ...editingVenue, photos: [check.url, ...editingVenue.photos] });
                      setVenuePhotoUrlDraft('');
                      showToast(`Image URL added as cover (${check.providerLabel})`);
                    }}
                    className="h-9 px-3.5 rounded-lg border border-[#411902] text-[#411902] hover:bg-[#FAF4EC] font-bold text-xs cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Add URL
                  </button>
                </div>

                {/* Live Thumbnail Grid */}
                {editingVenue.photos.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {editingVenue.photos.map((photoUrl, idx) => {
                      const isCover = idx === 0;
                      return (
                        <div
                          key={`${photoUrl.slice(0, 32)}-${idx}`}
                          className={`group rounded-xl overflow-hidden border bg-stone-50 flex flex-col ${
                            isCover ? 'border-[#C99B63] ring-1 ring-[#C99B63]/40' : 'border-stone-200'
                          }`}
                        >
                          <div className="aspect-[4/3] w-full bg-stone-200 relative overflow-hidden">
                            <img
                              src={photoUrl}
                              alt={`Venue photo ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                            {isCover && (
                              <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#411902]/90 text-[#F5D8A8] text-[10px] font-bold">
                                <Star className="w-2.5 h-2.5 fill-[#F5D8A8]" />
                                Cover
                              </span>
                            )}
                          </div>
                          <div className="p-1.5 flex items-center justify-between gap-1 bg-white">
                            {isCover ? (
                              <span className="text-[10px] font-semibold text-[#9A6B2F] px-1">
                                Main Card
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [
                                    photoUrl,
                                    ...editingVenue.photos.filter((_, i) => i !== idx),
                                  ];
                                  setEditingVenue({ ...editingVenue, photos: next });
                                }}
                                className="text-[10px] font-semibold text-[#411902] hover:underline px-1 cursor-pointer"
                              >
                                Make Cover
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setEditingVenue({
                                  ...editingVenue,
                                  photos: editingVenue.photos.filter((_, i) => i !== idx),
                                })
                              }
                              aria-label={`Remove photo ${idx + 1}`}
                              className="p-1 rounded text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <label className="rounded-xl border-2 border-dashed border-[#D7C2B9] bg-[#FAF6F0] hover:border-[#411902]/60 transition-colors p-6 flex flex-col items-center justify-center gap-2 text-center cursor-pointer">
                    <div className="w-10 h-10 rounded-full bg-[#EFE4D6] text-[#411902] flex items-center justify-center">
                      <ImagePlus className="w-5 h-5" />
                    </div>
                    <p className="font-bold text-xs text-[#411902]">
                      Click to upload venue &amp; banquet hall photos
                    </p>
                    <p className="text-[11px] text-stone-500">
                      JPG, PNG or WEBP · Multiple photos allowed
                    </p>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      disabled={uploadingVenuePhoto}
                      onChange={async (e) => {
                        const files = Array.from(e.target.files ?? []);
                        e.target.value = '';
                        if (files.length === 0) return;
                        setUploadingVenuePhoto(true);
                        try {
                          const uploaded: string[] = [];
                          for (const file of files) {
                            const url = await uploadCatalogueMediaFile(file, 'venues', {
                              forceFreshUpload: true,
                              sectionTitle: 'Venue Directory',
                              itemTitle: editingVenue?.name || 'Venue Photo',
                            });
                            if (url) uploaded.push(url);
                          }
                          if (uploaded.length > 0) {
                            setEditingVenue((prev) =>
                              prev ? { ...prev, photos: [...uploaded, ...prev.photos] } : prev
                            );
                            showToast(
                              `${uploaded.length} venue photo${uploaded.length > 1 ? 's' : ''} uploaded`
                            );
                          }
                        } catch {
                          showToast('Photo upload failed — please try a smaller JPG/PNG');
                        } finally {
                          setUploadingVenuePhoto(false);
                        }
                      }}
                    />
                  </label>
                )}
              </div>
            </div>
            <div className="px-5 py-3 border-t border-[#D7C2B9]/60 flex justify-end gap-2 bg-[#FFF8F0]">
              <button
                type="button"
                onClick={() => {
                  setEditingVenue(null);
                  setVenuePhotoUrlDraft('');
                }}
                className="px-4 py-2 rounded-xl border border-[#D7C2B9] bg-white hover:border-[#411902] text-xs font-semibold text-[#411902] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingVenue}
                onClick={async () => {
                  if (!editingVenue.name.trim()) {
                    showToast('Step 1: Main Venue / Property Name zaroori hai');
                    return;
                  }
                  if (!editingVenue.address.trim()) {
                    showToast('Step 1: Full Address & Landmark zaroori hai');
                    return;
                  }
                  if (
                    !editingVenue.contactManagerName.trim() ||
                    (editingVenue.contactPhone || '').replace(/[^\d]/g, '').length < 6
                  ) {
                    showToast('Step 1: Manager Name aur valid Phone number zaroori hai');
                    return;
                  }
                  if (editingVenue.spaces.length === 0) {
                    showToast('Step 2: Kam se kam 1 Hall / Lawn add karein');
                    return;
                  }
                  const badSpace = editingVenue.spaces.find(
                    (s) =>
                      !s.name.trim() ||
                      s.name.trim().toLowerCase() === 'new lawn / hall' ||
                      s.capacitySeating <= 0
                  );
                  if (badSpace) {
                    showToast(
                      'Step 2: Har Hall / Lawn ka asli naam aur Seating Capacity (min 1) bharna zaroori hai'
                    );
                    return;
                  }
                  setSavingVenue(true);
                  try {
                    const result = await saveVenueProfile(editingVenue);
                    setEditingVenue(null);
                    setVenuePhotoUrlDraft('');
                    setSpacePhotoUrlDrafts({});
                    if (
                      result.savedToCloud &&
                      !result.strippedBase64ForCloud &&
                      !result.usedLegacySchema
                    ) {
                      showToast('Main Venue, sabhi Halls & photos live cloud par save ho gaye!');
                    } else if (result.savedToCloud) {
                      showToast(
                        'Venue aur sabhi naye Halls cloud + device par save ho gaye! (Badi photos / booked dates is device par safe hain)'
                      );
                    } else {
                      showToast(
                        'Venue aur sabhi naye Halls is device par safe save ho gaye — refresh par bhi rahenge! Cloud sync abhi quota/rules ke karan pending hai.'
                      );
                    }
                  } finally {
                    setSavingVenue(false);
                  }
                }}
                className={`px-5 py-2 rounded-xl bg-[#411902] text-white text-xs font-bold ${
                  savingVenue ? 'opacity-70 cursor-wait' : 'hover:bg-[#5B270A] cursor-pointer'
                }`}
              >
                {savingVenue ? 'Saving...' : 'Save Venue'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EQUIPMENT ASSET EDITOR */}
      {editingAsset && (() => {
        const parsedPreviewYt = parseYouTubeVideo(editingAsset.youtubeUrl);
        const assetPhotos = Array.isArray(editingAsset.photos) ? editingAsset.photos : [];
        return (
          <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-[#D7C2B9]/80 text-xs">
              <div className="px-5 py-3.5 border-b border-[#D7C2B9]/60 bg-[#FFF8F0] flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-base text-[#411902]">
                    Owned Equipment / Asset Editor
                  </h3>
                  <p className="text-[11px] text-[#7D6658]">
                    Add photos, YouTube working demo video &amp; customer-facing description
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingAsset(null);
                    setAssetPhotoUrlDraft('');
                    setConfirmDeleteAssetId(null);
                  }}
                  aria-label="Close equipment editor"
                  className="p-1.5 rounded-full bg-white border border-[#D7C2B9] hover:border-[#411902] text-[#411902] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                {/* Basic Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="font-semibold text-[#411902]">Equipment Name *</span>
                    <input
                      type="text"
                      value={editingAsset.name}
                      onChange={(e) => setEditingAsset({ ...editingAsset, name: e.target.value })}
                      placeholder="e.g. Signature Live Gelato Cart (-18°C)"
                      className="h-9 px-3 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#411902]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-[#411902]">Category</span>
                    <input
                      type="text"
                      value={editingAsset.category}
                      onChange={(e) =>
                        setEditingAsset({ ...editingAsset, category: e.target.value })
                      }
                      placeholder="e.g. Live Food Counters"
                      className="h-9 px-3 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#411902]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-[#411902]">Unit Label</span>
                    <input
                      type="text"
                      value={editingAsset.unitLabel}
                      onChange={(e) =>
                        setEditingAsset({ ...editingAsset, unitLabel: e.target.value })
                      }
                      placeholder="e.g. Cart, Chair, Cooler Unit, per day"
                      className="h-9 px-3 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#411902]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-[#411902]">Total Units Owned</span>
                    <input
                      type="number"
                      min={0}
                      value={editingAsset.totalUnitsOwned}
                      onChange={(e) =>
                        setEditingAsset({
                          ...editingAsset,
                          totalUnitsOwned: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="h-9 px-3 rounded-lg border border-stone-300 bg-white font-mono tabular-nums focus:outline-none focus:border-[#411902]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-[#411902]">Daily Rental Rate (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={editingAsset.dailyRentalRateInr}
                      onChange={(e) =>
                        setEditingAsset({
                          ...editingAsset,
                          dailyRentalRateInr: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="h-9 px-3 rounded-lg border border-stone-300 bg-white font-mono tabular-nums focus:outline-none focus:border-[#411902]"
                    />
                  </label>
                </div>

                {/* Visibility Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D7C2B9]/70 bg-[#FAF6F0] px-4 py-3">
                  <div>
                    <p className="font-bold text-[#411902]">
                      Show on Customer Catering Page
                    </p>
                    <p className="text-[11px] text-[#6B574C]">
                      When enabled, customers see its photo gallery &amp; YouTube working demo video
                      directly inside the Catering Portal.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={editingAsset.showOnStorefront !== false}
                    onClick={() =>
                      setEditingAsset({
                        ...editingAsset,
                        showOnStorefront: !(editingAsset.showOnStorefront !== false),
                      })
                    }
                    className={`w-12 h-6 rounded-full p-0.5 flex items-center transition-colors cursor-pointer shrink-0 ${
                      editingAsset.showOnStorefront !== false
                        ? 'bg-[#1E6B43] justify-end'
                        : 'bg-stone-300 justify-start'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                  </button>
                </div>

                {/* Customer Explanation & Internal Notes */}
                <div className="grid grid-cols-1 gap-3.5">
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-[#411902]">
                      What This Equipment Does (Shown to Customers)
                    </span>
                    <textarea
                      rows={2}
                      value={editingAsset.howItWorks || ''}
                      onChange={(e) =>
                        setEditingAsset({ ...editingAsset, howItWorks: e.target.value })
                      }
                      placeholder="e.g. Keeps gelato chilled at -18°C for 8+ hours without melting, ideal for lawn weddings & outdoor receptions."
                      className="px-3 py-2 rounded-lg border border-stone-300 bg-white leading-relaxed focus:outline-none focus:border-[#411902]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-stone-600">
                      Internal Warehouse Notes (Admin Only)
                    </span>
                    <input
                      type="text"
                      value={editingAsset.notes || ''}
                      onChange={(e) => setEditingAsset({ ...editingAsset, notes: e.target.value })}
                      placeholder="Storage bay, power requirement, handling note..."
                      className="h-9 px-3 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#411902]"
                    />
                  </label>
                </div>

                {/* YouTube Working Demo Video Link + Instant Preview */}
                <div className="space-y-2.5 pt-3 border-t border-stone-200/80">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-[#991B1B]/10 text-[#991B1B] flex items-center justify-center">
                        <Film className="w-4 h-4" />
                      </span>
                      <div>
                        <p className="font-bold text-sm text-[#411902]">
                          YouTube Demo Video Link
                        </p>
                        <p className="text-[11px] text-stone-500">
                          Paste any YouTube watch, Shorts, or youtu.be link to embed the working
                          demo directly on the page.
                        </p>
                      </div>
                    </div>
                    {editingAsset.youtubeUrl && (
                      <button
                        type="button"
                        onClick={() => setEditingAsset({ ...editingAsset, youtubeUrl: '' })}
                        className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer shrink-0"
                      >
                        Clear Video
                      </button>
                    )}
                  </div>

                  <input
                    type="url"
                    value={editingAsset.youtubeUrl || ''}
                    onChange={(e) =>
                      setEditingAsset({ ...editingAsset, youtubeUrl: e.target.value })
                    }
                    placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
                    className="w-full h-9 px-3 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#411902]"
                  />

                  {editingAsset.youtubeUrl?.trim() && !parsedPreviewYt && (
                    <p className="text-[11px] font-medium text-rose-600">
                      Please enter a valid YouTube URL (youtube.com/watch?v=..., youtu.be/..., or
                      Shorts link).
                    </p>
                  )}

                  {parsedPreviewYt && (
                    <div className="space-y-1.5">
                      <div className="aspect-video w-full rounded-xl overflow-hidden border border-[#C99B63]/50 bg-black">
                        <iframe
                          src={parsedPreviewYt.embedUrl}
                          title="Equipment Demo Preview"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="w-full h-full border-0"
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[#1E6B43] font-semibold">
                        <span>✓ Video ready — embeds directly on customer page</span>
                        <a
                          href={parsedPreviewYt.watchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#411902] hover:underline"
                        >
                          Open on YouTube <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  )}
                </div>

                {/* Equipment Photo Gallery & Upload Studio */}
                <div className="space-y-3 pt-3 border-t border-stone-200/80">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-sm text-[#411902]">
                        Equipment Photos ({assetPhotos.length})
                      </span>
                      <p className="text-[11px] text-stone-500">
                        First photo appears as the cover image. Multiple photos supported.
                      </p>
                    </div>
                    <label
                      className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#411902] text-[#FFFDF9] text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                        uploadingAssetPhoto
                          ? 'opacity-70 cursor-wait'
                          : 'hover:bg-[#5B270A] cursor-pointer'
                      }`}
                    >
                      {uploadingAssetPhoto ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4" />
                      )}
                      <span>{uploadingAssetPhoto ? 'Uploading...' : 'Upload Photo(s)'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        disabled={uploadingAssetPhoto}
                        onChange={async (e) => {
                          const files = Array.from(e.target.files ?? []);
                          e.target.value = '';
                          if (files.length === 0) return;
                          setUploadingAssetPhoto(true);
                          try {
                            const uploaded: string[] = [];
                            for (const file of files) {
                              const url = await uploadCatalogueMediaFile(file, 'equipment', {
                                forceFreshUpload: true,
                                sectionTitle: 'Event Equipment',
                                itemTitle: editingAsset?.name || 'Equipment Photo',
                              });
                              if (url) uploaded.push(url);
                            }
                            if (uploaded.length > 0) {
                              setEditingAsset((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      photos: [...uploaded, ...(prev.photos || [])].slice(0, 12),
                                    }
                                  : prev
                              );
                              showToast(
                                `${uploaded.length} equipment photo${uploaded.length > 1 ? 's' : ''} uploaded`
                              );
                            }
                          } catch {
                            showToast('Photo upload failed — please try a smaller JPG/PNG');
                          } finally {
                            setUploadingAssetPhoto(false);
                          }
                        }}
                      />
                    </label>
                  </div>

                  {/* Paste Photo URL */}
                  <div className="flex items-center gap-2">
                    <input
                      type="url"
                      value={assetPhotoUrlDraft}
                      onChange={(e) => setAssetPhotoUrlDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const check = validateExternalMediaUrl(assetPhotoUrlDraft, 'image');
                          if (!check.ok) {
                            showToast(check.error);
                            return;
                          }
                          setEditingAsset({
                            ...editingAsset,
                            photos: [check.url, ...assetPhotos].slice(0, 12),
                          });
                          setAssetPhotoUrlDraft('');
                          showToast(`Image URL added as cover (${check.providerLabel})`);
                        }
                      }}
                      placeholder="Or paste an image URL (Cloudinary / R2 / ImageKit · no Google Drive)"
                      className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-stone-300 bg-white text-xs focus:outline-none focus:border-[#411902]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const check = validateExternalMediaUrl(assetPhotoUrlDraft, 'image');
                        if (!check.ok) {
                          showToast(check.error);
                          return;
                        }
                        setEditingAsset({
                          ...editingAsset,
                          photos: [check.url, ...assetPhotos].slice(0, 12),
                        });
                        setAssetPhotoUrlDraft('');
                        showToast(`Image URL added as cover (${check.providerLabel})`);
                      }}
                      className="h-9 px-3.5 rounded-lg border border-[#411902] text-[#411902] hover:bg-[#FAF4EC] font-bold text-xs cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Add URL
                    </button>
                  </div>

                  {assetPhotos.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                      {assetPhotos.map((photoUrl, idx) => {
                        const isCover = idx === 0;
                        return (
                          <div
                            key={`${photoUrl.slice(0, 32)}-${idx}`}
                            className={`rounded-xl overflow-hidden border bg-stone-50 flex flex-col ${
                              isCover
                                ? 'border-[#C99B63] ring-1 ring-[#C99B63]/40'
                                : 'border-stone-200'
                            }`}
                          >
                            <div className="aspect-[4/3] w-full bg-stone-200 relative overflow-hidden">
                              <img
                                src={photoUrl}
                                alt={`Equipment ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                              {isCover && (
                                <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#411902]/90 text-[#F5D8A8] text-[10px] font-bold">
                                  <Star className="w-2.5 h-2.5 fill-[#F5D8A8]" />
                                  Cover
                                </span>
                              )}
                            </div>
                            <div className="p-1.5 flex items-center justify-between gap-1 bg-white">
                              {isCover ? (
                                <span className="text-[10px] font-semibold text-[#9A6B2F] px-1">
                                  Main
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingAsset({
                                      ...editingAsset,
                                      photos: [
                                        photoUrl,
                                        ...assetPhotos.filter((_, i) => i !== idx),
                                      ],
                                    })
                                  }
                                  className="text-[10px] font-semibold text-[#411902] hover:underline px-1 cursor-pointer"
                                >
                                  Make Cover
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingAsset({
                                    ...editingAsset,
                                    photos: assetPhotos.filter((_, i) => i !== idx),
                                  })
                                }
                                aria-label="Remove equipment photo"
                                className="p-1 rounded text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="px-5 py-3 border-t border-[#D7C2B9]/60 flex flex-wrap items-center justify-between gap-2 bg-[#FFF8F0]">
                <div>
                  {equipment.some((x) => x.id === editingAsset.id) &&
                    (confirmDeleteAssetId === editingAsset.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteEquipmentAsset(editingAsset.id);
                            setConfirmDeleteAssetId(null);
                            setEditingAsset(null);
                            showToast('Equipment removed');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold text-xs cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAssetId(null)}
                          className="px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer"
                        >
                          Keep
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAssetId(editingAsset.id)}
                        className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700 font-semibold text-xs cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Equipment</span>
                      </button>
                    ))}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingAsset(null);
                      setAssetPhotoUrlDraft('');
                      setConfirmDeleteAssetId(null);
                    }}
                    className="px-4 py-2 rounded-xl border border-[#D7C2B9] bg-white hover:border-[#411902] text-xs font-semibold text-[#411902] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={savingAsset}
                    onClick={async () => {
                      if (!editingAsset.name.trim()) {
                        showToast('Equipment name is required');
                        return;
                      }
                      if (
                        editingAsset.youtubeUrl?.trim() &&
                        !parseYouTubeVideo(editingAsset.youtubeUrl)
                      ) {
                        showToast('Please fix the invalid YouTube link before saving');
                        return;
                      }
                      setSavingAsset(true);
                      try {
                        const result = await saveEquipmentAsset(editingAsset);
                        setEditingAsset(null);
                        setAssetPhotoUrlDraft('');
                        setConfirmDeleteAssetId(null);
                        if (result.savedToCloud && !result.usedLegacySchema) {
                          showToast('Equipment photo, video & stock saved live!');
                        } else if (result.savedToCloud) {
                          showToast(
                            'Equipment saved! Photos/video are stored safely on this device until Firestore rules are deployed.'
                          );
                        } else {
                          showToast(
                            'Equipment saved on this device — cloud sync blocked until Firestore rules are deployed.'
                          );
                        }
                      } finally {
                        setSavingAsset(false);
                      }
                    }}
                    className={`px-5 py-2 rounded-xl bg-[#411902] text-white text-xs font-bold ${
                      savingAsset ? 'opacity-70 cursor-wait' : 'hover:bg-[#5B270A] cursor-pointer'
                    }`}
                  >
                    {savingAsset ? 'Saving...' : 'Save Equipment'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: ADMIN INLINE YOUTUBE DEMO PREVIEW */}
      {previewVideoAsset && (() => {
        const yt = parseYouTubeVideo(previewVideoAsset.youtubeUrl);
        if (!yt) return null;
        return (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setPreviewVideoAsset(null)}
          >
            <div
              className="bg-white rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl border border-[#D7C2B9]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3.5 bg-[#FFF8F0] border-b border-[#D7C2B9]/60 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#9A6B2F]">
                    {previewVideoAsset.category} · Working Demo
                  </p>
                  <h4 className="font-bold text-sm text-[#411902] truncate">
                    {previewVideoAsset.name}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewVideoAsset(null)}
                  aria-label="Close video"
                  className="p-1.5 rounded-full bg-white border border-[#D7C2B9] text-[#411902] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="aspect-video w-full bg-black">
                <iframe
                  src={`${yt.embedUrl}&autoplay=1`}
                  title={`${previewVideoAsset.name} Demo`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
