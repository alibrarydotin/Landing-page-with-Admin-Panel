# FIRESTORE REGRESSION TEST REPORT

**Project:** One More Scoop Admin Panel (`luminous-foundry-26t0w`)  
**Test Date:** 2026-12-26 (PT)  
**Environment:** Headless Sandbox (Build + TypeScript + Automated Unit/Logic Assertions + Static Code Verification)

---

## 1. Automated Verification Results

| Check | Command / Scope | Result | Notes |
|---|---|---|---|
| **Production Build** | `compile_applet` (`vite build`) | **PASS** | Compiled cleanly with zero errors. |
| **TypeScript Check** | `lint_applet` (`tsc --noEmit`) | **PASS** | Zero type or import errors. |
| **Automated Regression Assertions** | `npx tsx -e ...` | **PASS** (`ALL_REGRESSION_ASSERTIONS_PASSED`) | Note: benign `@firebase/firestore` `CANCELLED: Disconnecting idle stream` printed on Node process exit. |
| **UI Caller & Wiring Audit** | `grep` across `src/` | **PASS** | All `loadMoreCatalogueItems`, `loadAllCatalogueItems`, `refresh*`, `oms-before-signout`, and `broadcastCacheChange` hooks verified wired in UI/services. |

---

## 2. Mandatory Regression Scenario Checklist

| # | Scenario | Automated / Code Status | Live Browser Status | Details |
|---|---|---|---|---|
| 1 | **Catalogue pagination (#151, #300, final item)** | **PASS (Simulated + Wired)** | **MANUAL REQ** | Simulated 340-item pagination across 3 pages (150 + 150 + 40): verified items #151, #300, and #340 present with zero skips/duplicates. Verified UI buttons wired in `PageBuilderStudioScreen.tsx` & `StorefrontPreviewScreen.tsx`. |
| 2 | **Ordering in Admin & Storefront** | **PASS (Simulated + Code)** | **MANUAL REQ** | Reversed doc IDs with duplicate `sortOrder` values confirmed deterministic `sortOrder` ASC + `id` ASC order in both `buildCatalogueItemsQuery` and `compareBySortOrderThenId`. |
| 3 | **Draft visibility (Admin vs Storefront)** | **PASS (Code)** | **MANUAL REQ** | Storefront applies `publishedOnly: true` filter and `where('status', '==', 'published')`; Admin requests `'all'` scope and retains drafts. |
| 4 | **Concurrent Admin & Storefront requests** | **PASS (Code)** | **MANUAL REQ** | `inFlightCatalogueScope` + `catalogueFetchGeneration` prevent an in-flight `'published'` fetch from satisfying an Admin `'all'` caller or overwriting newer `'all'` cache. |
| 5 | **Sign-out / account switch isolation** | **PASS (Code)** | **MANUAL REQ** | `oms-before-signout` verified wired in all 4 services (`masterCatalogueService`, `vendorVenueService`, `quotationPaymentService`, `eventManagementService`), clearing memory, TTLs, and localStorage caches. |
| 6 | **Vendor deletion immediate reflection** | **PASS (Code)** | **MANUAL REQ** | `deleteVendorProfile()` now calls `notifyVendorListeners(next, true)`, immediately updating memory cache, `localStorage`, `vendors:all` hub, and sibling tabs via `BroadcastChannel`. |
| 7 | **Cross-tab & cross-device consistency** | **PASS (Code + Merge Test)** | **MANUAL REQ** | `cacheSync.ts` broadcasts invalidations across sibling tabs on save/delete; manual `Refresh` buttons wired across Admin modules for cross-device updates. 2-tab quota breakdown read-merge-write assertion passed (`10 + 7 + 5 = 22`). |
| 8 | **Empty cloud snapshots (no resurrection)** | **PASS (Code)** | **MANUAL REQ** | `refreshMasterCatalogue`, `refreshVendors`, `refreshVenues`, `refreshEquipmentAssets`, `refreshQuotations`, `refreshPaymentLedger`, `refreshEventProjects`, and live client listeners now treat empty server responses authoritatively (`[]`). |
| 9 | **Separate Enterprise counters** | **PASS (Automated Test)** | **MANUAL REQ** | `calculateIndiaBillingEstimate` verified separate `readUnits` (50k), `writeUnits` + `deleteUnits` shared (40k), `realtimeUpdateUnits` (50k). `realtimeTrackingScope === 'browser_local'` verified. Hindi UTF-8 (`19` bytes), cycle guard, and subcollection attribution (`eventProjects/tasks`, `catalogueItems/privateMeta`) passed. |
| 10 | **Pacific Time rollover (PST & PDT + DST)** | **PASS (Automated Test)** | **MANUAL REQ** | Verified `2026-12-27T07:59:58Z` → `2026_12_26` (`PST`, `1:30 PM IST`), `2026-12-27T08:00:01Z` → `2026_12_27`, `2026-07-15` → `PDT` (`12:30 PM IST`), DST spring-forward (`2026-03-08` → `PDT`), and DST fall-back (`2026-11-01` → `PST`). `pendingByDateKey` prevents flush spillover across midnight PT. |
| 11 | **Existing modules regression (orders, enquiries, payments, quotations, projects, media)** | **PASS (Build + TS)** | **MANUAL REQ** | Full app builds and type-checks with zero regressions; live interactive click-through required before production release. |

---

## 3. Manual Pre-Release QA Steps Required (Before Lifting NO-GO)

This headless sandbox cannot launch authenticated Desktop Chrome, Android Chrome, live 2-tab sessions, or query Google Cloud Monitoring. Complete these checks before deploying:

1. **Desktop Chrome + Android Chrome:** Sign in, open Page Builder (verify items #151+, `"Load Next 150"`, `"Load All Remaining"`, `"Refresh"`), delete a test vendor (verify instant removal), switch accounts (verify zero prior-account flash).
2. **2-Tab Test:** Edit a catalogue item / vendor / quote in Tab 1 → confirm Tab 2 refreshes automatically and `oms_enterprise_quota_breakdown_v1` merges both tabs' counters.
3. **Storefront Test:** Verify published-only view hides draft items and loads past #150 via `"Load More Offerings"` / `"Show All Published"`.
4. **Offline/Online DevTools Test:** Toggle Network Offline → verify IndexedDB cache serves data → toggle Online → verify clean server sync without double counting.
5. **Cloud Monitoring Verification:** Run `gcloud firestore databases describe` and capture before/after `read_ops_count`, `write_ops_count`, `delete_ops_count`, and `active_connections`.

**Current Gate Status:** **NO-GO (Awaiting owner live browser QA & Cloud Monitoring confirmation — nothing deployed).**
