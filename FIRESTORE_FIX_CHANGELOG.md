# FIRESTORE FIX CHANGELOG (D-01 through D-13)

**Date:** 2026-12-26 (PT)  
**Pre-Fix Backup:** `backups/pre-qa-fixes-20261226_085317/`

## New Files
- `src/utils/cacheSync.ts` — Zero-read cross-tab cache invalidation & sync bus (`BroadcastChannel` + `localStorage` `storage` event fallback).

## Modified Files
1. `src/services/masterCatalogueService.ts`
   - Added deterministic `orderBy('sortOrder', 'asc'), orderBy(documentId(), 'asc')` ordering and `compareBySortOrderThenId` tie-breaking with `failed-precondition` fallback (**D-02**).
   - Added `loadAllCatalogueItems()` and emitted accurate `hasMoreItems` when exhausted (**D-01**).
   - Added `inFlightCatalogueScope` + `catalogueFetchGeneration` to prevent published-only fetches from leaking into Admin calls (**D-03**).
   - Added `resetCatalogueMemoryAndCache(true)` on `oms-before-signout` to clear in-memory state and cached drafts (**D-04**).
   - Integrated `cacheSync` cross-tab broadcast/refresh (guarded so idle tabs skip network calls) (**D-05**).
   - Treated authoritative cloud snapshots as empty-safe instead of retaining stale local/seed docs (**D-07**).
   - Removed duplicate `listeners` dispatch, added `getWorkingSnapshot()`, and skipped redundant `getDoc` reads on edits using `{ merge: true }` (**D-12**, **D-13**).
2. `src/services/vendorVenueService.ts`
   - Added `notifyVendorListeners()`, `notifyVenueListeners()`, and updated `notifyEquipmentListeners()` for consistent memory + storage + shared-hub + cross-tab broadcast updates (**D-04b**, **D-05**).
   - Bound `oms-before-signout` clearing memory caches, TTL timestamps, hydration flags, and localStorage caches (**D-04**).
   - Accepted authoritative empty cloud snapshots on `vendors`, `venues`, and `equipmentAssets` (preserving only pending offline equipment edits) (**D-07**).
   - Eliminated duplicate subscriber callbacks on `subscribeVendors`, `subscribeVenues`, and `subscribeEquipmentAssets` (**D-12**).
3. `src/services/quotationPaymentService.ts`
   - Added `ensureFinanceHooks()` for `oms-before-signout` cache clearing and cross-tab refresh (**D-04**, **D-05**).
   - Broadcast changes on `saveQuotation` and `savePaymentLedgerEntry` (**D-05**).
   - Updated `refreshQuotations`, `refreshPaymentLedger`, and live client `onSnapshot` listeners to emit authoritative empty snapshots (**D-07**).
4. `src/services/eventManagementService.ts`
   - Added `ensureEventHooks()` for `oms-before-signout` cache clearing (including `oms_event_project_sub_*`) and cross-tab refresh (**D-04**, **D-05**).
   - Broadcast changes on `saveEventProject` (**D-05**).
   - Updated `refreshEventProjects` and live client `onSnapshot` listener to emit authoritative empty snapshots (**D-07**).
5. `src/utils/firebaseQuotaTracker.ts`
   - Added `pendingLocalDeltas` with atomic read-merge-write against `localStorage` and `BroadcastChannel('quotaBreakdown')` sync across sibling tabs (**D-06**).
   - Added `realtimeTrackingScope: 'browser_local'` metadata (**D-09**).
   - Bucketed pending cloud deltas by `dateKey` (`pendingByDateKey`) so midnight PT rollovers never spill deltas into the wrong day (**D-10**).
6. `src/screens/ApiLicenseVaultScreen.tsx`
   - Separated cloud aggregate (`system_stats`) from `This browser` subtitle and flagged `2026_12_26` IST transition day (**D-08**).
   - Explicitly labeled `Est. Real-time Update Units (This Browser)` (**D-09**).
   - Replaced hardcoded `1:30 PM IST` in warning banner with dynamic `ptReset.istResetTimeLabel` (**D-11**).
7. `src/screens/PageBuilderStudioScreen.tsx`
   - Added manual `Refresh` button in top bar and `"Load Next 150"` / `"Load All Remaining"` pagination controls below item list (**D-01**).
8. `src/screens/StorefrontPreviewScreen.tsx`
   - Added `"Load More Offerings"` / `"Show All Published"` controls on `catalogue-hub` and `"Load More Items"` / `"Show All Items"` on custom pages when `hasMoreItems` is true (**D-01**).
9. `src/screens/VendorsVenuesScreen.tsx`
   - Added manual `Refresh` button refreshing vendors, venues, equipment assets, event projects, and master catalogue (**D-01**).
10. `src/screens/QuotationsPaymentsScreen.tsx`
    - Added manual `Refresh` button refreshing event projects, quotations, payment ledger, and vendors (**D-01**).
11. `src/screens/BulkEventsScreen.tsx`
    - Added manual `Refresh` button beside `+ Create Event Project` (**D-01**).

## Untouched (Preserved)
- `firestore.rules`
- `firestore.indexes.json`
- `firebase-applet-config.json`
- `src/firebase.ts`
- Production database data, edition, billing settings, and GitHub/Vercel deployment state.
