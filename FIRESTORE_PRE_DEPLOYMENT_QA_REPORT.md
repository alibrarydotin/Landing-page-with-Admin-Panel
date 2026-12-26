# FINAL PRE-DEPLOYMENT QA AUDIT REPORT

**Project:** One More Scoop Admin Panel (`luminous-foundry-26t0w`)  
**Database ID:** `ai-studio-landingpagewitha-ad46b1e5-6c81-4dde-b71f-200c52b0e35b`  
**Audit Date:** 2026-12-26 (PT)  
**Audit Mode:** Strictly Read-Only (No source files modified, no rules changed, nothing deployed)  
**Baseline Verification:** TypeScript check (`tsc --noEmit`) & Vite production build passed in prior turn.

> **Transparency Notice:** This report strictly separates **verified static code-audit findings** from **manual/live QA checks that require real authenticated browsers, Android hardware, or Google Cloud Console access**. No browser session results, Android measurements, or Cloud Monitoring metrics have been fabricated.

---

## 1. Scenario PASS / FAIL Matrix (10 Requested Scenarios)

| # | Scenario | Status | Audit Basis & Key Findings |
|---|---|---|---|
| 1 | **Desktop Chrome:** login, dashboard, all Admin modules, navigation, logout | **FAIL (Code) / MANUAL REQ (Live)** | Sign-out does **not** clear in-memory caches or TTL timestamps in `vendorVenueService.ts`, `quotationPaymentService.ts`, or `eventManagementService.ts` (**D-04**). Full interactive UI click-through requires live authenticated Chrome. |
| 2 | **Android Chrome:** login, navigation, refresh, logout | **MANUAL REQ** | Persistent multi-tab cache has safe `getFirestore()` fallback for restricted/private browsers (`src/firebase.ts:100-118`). Touch layouts, private-mode fallback, and refresh behavior must be verified on real Android Chrome. |
| 3 | **Multi-tab:** two tabs open simultaneously; no unnecessary duplicate reads | **FAIL (Code) / MANUAL REQ (Live)** | `persistentMultipleTabManager()` is enabled (`src/firebase.ts:108`), and `firewall_config` is deduplicated (`PublicFirewallBanner.tsx:54`). However, `oms_enterprise_quota_breakdown_v1` in `localStorage` has a **last-writer-wins race** across 2 tabs (**D-06**), and cached `getDocs` collections have **no cross-tab invalidation** (`storage` event) (**D-05**). |
| 4 | **Cross-device:** desktop and mobile simultaneously | **FAIL (Code) / MANUAL REQ (Live)** | Cached `getDocs` collections (`masterCatalogue`, `vendors`, `venues`, `equipmentAssets`, `quotations`, `paymentLedger`, `eventProjects`) have no manual Refresh button in UI and stay stale for 10 min across devices (**D-01**, **D-05**). `realtimeUpdateUnits` are browser-local only and do not aggregate across devices (**D-09**). |
| 5 | **Master Catalogue:** pagination >150 items, search, category filter, edit, publish, delete | **FAIL (CRITICAL)** | **`loadMoreCatalogueItems()` and `refreshMasterCatalogue()` have zero UI callers.** Items #151+ (and pages >60, categories >150, subcategories >250) are unreachable (**D-01**). Missing `orderBy('sortOrder')` on `limit(150)` causes top-sorted items with later doc IDs to be skipped (**D-02**). `inFlightCatalogueFetch` has a scope-upgrade race (**D-03**). |
| 6 | **Storefront:** published catalogue completeness & updates | **FAIL (CRITICAL)** | Storefront shares the same `limit(150)` snapshot with no `orderBy` and no UI pagination (**D-01**, **D-02**), so published items past the first 150 doc IDs are hidden. Empty Firestore `items` snapshots keep stale/seeded local items (**D-07**). |
| 7 | **Cached collections:** create, edit, delete, cache invalidation, cross-tab consistency | **FAIL (HIGH)** | `deleteVendorProfile()` updates `localStorage` only — **never** updates `inMemoryVendorCache`, `vendorListeners`, or `updateSharedChannelValue('vendors:all', ...)` (**D-04b**). Empty cloud queries on `quotations`, `paymentLedger`, and `eventProjects` skip cache clearing and resurrect deleted records (**D-07**). No cross-tab sync or manual Refresh buttons (**D-01**, **D-05**). |
| 8 | **Offline/online transitions & IndexedDB persistence** | **PASS (Code) / MANUAL REQ (Live)** | `initializeFirestore` uses `persistentLocalCache({ tabManager: persistentMultipleTabManager() })` with safe fallback (`src/firebase.ts:100-118`). `trackedFirestore.ts:356-369` skips `fromCache`/`hasPendingWrites` echoes and counts initial server sync cleanly. Real offline/online toggle testing requires live DevTools Network throttling. |
| 9 | **Pacific Time reset:** PST/PDT transitions & long-lived tab rollover | **PASS w/ Minor Defects** | `getTodayDateKey()` and `getPacificResetInfo()` use `America/Los_Angeles` with DST refinement (`firebaseQuotaTracker.ts:128-236`), and `ApiLicenseVaultScreen.tsx:397-410, 595-642` re-subscribes `system_stats` cleanly on rollover. Minor issues: `flushQuotaDeltas()` uses flush-time date key (**D-10**), warning banner hardcodes `1:30 PM IST` (**D-11**), and `Math.max` mixes legacy IST pre-fix `2102` reads until `2026-12-27 00:00 PT` (**D-08**). |
| 10 | **Usage tracker:** separate initial reads, real-time updates, writes, deletes | **PASS w/ Medium Defects** | `trackedFirestore.ts` accurately separates `readUnits` (`onSnapshot:initial`, `getDoc`, `getDocs`), `realtimeUpdateUnits` (`onSnapshot:update`), `writeUnits`, and `deleteUnits` with exact UTF-8 byte sizing. **Medium caveats:** 2-tab `localStorage` overwrite race (**D-06**), `realtimeUpdateUnits` not synced to Firestore/cross-device (**D-09**), and `Math.max` hides source discrepancies (**D-08**). |

**Overall Score:** **0 Full Live PASS** (no browser/Cloud Console access in sandbox) · **3 Code-Level PASS (with minor/medium caveats)** · **7 Code-Level FAIL / Blocked**

---

## 2. Discovered Defects (Ranked by Severity)

### CRITICAL

#### D-01 — Zero UI callers for pagination (`loadMoreCatalogueItems`) or manual refresh (`refresh*`)
- **Files:**
  - `src/services/masterCatalogueService.ts:432` (`refreshMasterCatalogue`) and `:575` (`loadMoreCatalogueItems`)
  - `src/services/vendorVenueService.ts:513` (`refreshVendors`), `:534` (`refreshVenues`), `:557` (`refreshEquipmentAssets`)
  - `src/services/quotationPaymentService.ts:39` (`refreshQuotations`), `:59` (`refreshPaymentLedger`)
  - `src/services/eventManagementService.ts:43` (`refreshEventProjects`)
- **Verification:** `grep` across `src/` confirms **zero UI screens or components** call any of these exported functions (only internal channel boot hooks call `refresh*`).
- **Impact:**
  - Catalogue items **#151+** (and pages >60, categories >150, subcategories >250) are **completely unreachable** in both Admin and Storefront.
  - After replacing live `onSnapshot` listeners with 10-minute TTL `getDocs` queries, admins have **no Refresh button** to pull newly saved updates from another tab or device.
- **Recommended Fix:** Add a `"Load more items"` / auto-pagination control wired to `loadMoreCatalogueItems()` in Master Catalogue / Page Builder Studio (and ensure Storefront loads all published items or paginates cleanly), plus a manual `"Refresh"` button on each converted module header.

#### D-02 — `catalogueItems` `limit(150)` query omits `orderBy('sortOrder')`
- **File:** `src/services/masterCatalogueService.ts:490-496` and `:583-594`
- **Root Cause:** Firestore executes `limit(150)` in implicit document-ID (`__name__`) order when no `orderBy` clause is present, then sorts client-side at line 527.
- **Impact:** High-priority items (low `sortOrder`) whose document IDs sort alphabetically after #150 are silently omitted from page 1 of both Admin and Storefront (and completely invisible because of D-01).
- **Recommended Fix:** Add `orderBy('sortOrder', 'asc')` (with corresponding Firestore composite index for `where('status', '==', 'published')` if required) before `limit(150)` / `startAfter(...)`.

---

### HIGH

#### D-03 — `inFlightCatalogueFetch` scope-upgrade race hides draft items from Admin
- **File:** `src/services/masterCatalogueService.ts:454-457` and `:659-661`
- **Root Cause:** If Storefront (`publishedOnly: true`) initiates `refreshMasterCatalogue()` first, `lastCatalogueScope` remains `'none'` until resolution. If Admin mounts `publishedOnly: false` while that promise is in flight:
  - Line 659 checks `lastCatalogueScope === 'published'` → **`false`**.
  - Line 454 awaits `inFlightCatalogueFetch` and returns the **published-only** snapshot directly to Admin.
- **Impact:** Draft/unpublished pages, categories, and items are silently hidden from Admin until the next refresh after the 10-minute TTL expires.
- **Recommended Fix:** Track `inFlightScope: 'published' | 'all' | null`. When `scopeNeeded === 'all'` and `inFlightScope === 'published'`, await the existing request or start a separate `'all'` fetch instead of returning the filtered snapshot.

#### D-04 — Missing `oms-before-signout` cache clearing in 3 converted services
- **Files:** `src/services/vendorVenueService.ts`, `src/services/quotationPaymentService.ts`, `src/services/eventManagementService.ts`
- **Verification:** `grep` confirms only `masterCatalogueService.ts:78`, `firestoreSubscriptionHub.ts:64`, and `OmsContext.tsx:2086` listen for `oms-before-signout`.
- **Impact:** Switching accounts in the same browser tab within 10 minutes can serve the prior user's cached `inMemory*Cache` / `last*FetchAtMs` data for Vendors, Venues, Equipment, Quotations, Payment Ledger, and Event Projects.
- **Recommended Fix:** Bind `oms-before-signout` listeners in all three services to reset `last*FetchAtMs = 0`, clear `inMemory*Cache`, and clear sensitive local caches.

#### D-04b — `deleteVendorProfile()` fails to update in-memory cache, listeners, or shared hub
- **File:** `src/services/vendorVenueService.ts:1261-1272`
- **Root Cause:** Writes only to `localStorage` via `writeCache(LS_VENDORS, ...)`. Unlike `deleteEquipmentAsset()` (which calls `notifyEquipmentListeners()` → `persistEquipmentCache` + `equipmentListeners` + `updateSharedChannelValue`), `deleteVendorProfile()` never updates `inMemoryVendorCache`, `vendorListeners`, or `updateSharedChannelValue('vendors:all', ...)`.
- **Impact:** Deleted vendors remain visible in the Admin UI until page reload or TTL expiry.
- **Recommended Fix:** Add a `notifyVendorListeners(next)` helper mirroring `notifyEquipmentListeners()` and call it inside `deleteVendorProfile()`.

---

### MEDIUM

#### D-05 — No cross-tab invalidation for converted `getDocs` caches
- **Files:** `masterCatalogueService.ts`, `vendorVenueService.ts`, `quotationPaymentService.ts`, `eventManagementService.ts`
- **Impact:** Edits, creates, or deletes in Tab 1 do not update Tab 2 until the 10-minute TTL expires and Tab 2 remounts/reloads.
- **Recommended Fix:** Add a lightweight `window.addEventListener('storage', ...)` or `BroadcastChannel('oms_cache_invalidation')` signal on writes/deletes to refresh/sync sibling tabs.

#### D-06 — Multi-tab `localStorage` last-writer-wins race on `oms_enterprise_quota_breakdown_v1`
- **File:** `src/utils/firebaseQuotaTracker.ts:304-350`
- **Root Cause:** Each tab loads `oms_enterprise_quota_breakdown_v1` **once** into memory (`breakdownStore`), mutates it locally, and overwrites the entire JSON blob after 1 second via `localStorage.setItem`. No `storage` listener or read-merge-write exists.
- **Impact:** With 2+ tabs open, Tab 2 silently overwrites Tab 1's local Enterprise counters (`readUnits`, `realtimeUpdateUnits`, `writeUnits`, `deleteUnits`, `byCollection`, `byOperation`). Firestore `system_stats` is **not** affected (uses atomic `increment`).
- **Recommended Fix:** Persist per-tab deltas or use `BroadcastChannel` / read-merge-write inside a short flush with a `storage` event sync.

#### D-07 — Empty Firestore snapshots preserve stale local/seed records (resurrecting deletions)
- **Files:**
  - `src/services/masterCatalogueService.ts:530-533` & `:230-252` (`dedupeAndHealLocalSnapshot`)
  - `src/services/quotationPaymentService.ts:48-50` & `:68-70`
  - `src/services/eventManagementService.ts:52-54`
- **Impact:** When the last item/quotation/payment/project is deleted on another device and Firestore returns 0 docs, `if (docs.length > 0)` skips overwriting `localStorage` and falls back to the stale cache (or starter seed items for Master Catalogue).
- **Recommended Fix:** Once a Firestore query succeeds (`!permissionFallback`), treat an empty `docs` result as authoritative (`[]`) when authenticated as admin.

#### D-08 — `effectiveReadUnits = Math.max(dailyStats.reads, localBreakdown.readUnits)` mixes legacy IST reads
- **File:** `src/screens/ApiLicenseVaultScreen.tsx:1635-1637`
- **Impact:** On `2026-12-26 PT`, `system_stats/daily_2026_12_26` already contains pre-fix **IST-accumulated** `reads: 2102`, which `Math.max` blends with new PT-aligned tracking until `2026-12-27 00:00 PT`. It also hides discrepancies between browser-local vs. cross-device totals.
- **Recommended Fix:** Display `system_stats` (cross-device aggregate) and `This Browser` separately or add a subtle delta tooltip; reset/ignore pre-cutover IST baseline after `2026-12-27 00:00 PT`.

#### D-09 — `realtimeUpdateUnits` are browser-local only (not cross-device)
- **File:** `src/utils/firebaseQuotaTracker.ts:600-615`
- **Root Cause:** Intentional (avoids modifying `firestore.rules`), so `realtimeUpdateUnits` never flush to `system_stats`.
- **Impact:** Simultaneous Desktop + Android usage shows only each device's own real-time update count locally.
- **Recommended Fix:** Optional future update: add `realtimeUpdateUnits` to `firestore.rules` allow-list when the owner approves a rules deploy, or explicitly label the card `(This Browser Only)`.

---

### LOW

#### D-10 — `flushQuotaDeltas()` uses flush-time PT date key across midnight boundary
- **File:** `src/utils/firebaseQuotaTracker.ts:521`
- **Impact:** Pending deltas accumulated at `23:59:58 PT` may flush into the next day's `system_stats/daily_YYYY_MM_DD` document at `00:00:01 PT` (max 30s drift).

#### D-11 — Warning banner hardcodes `1:30 PM IST` instead of dynamic PDT/PST label
- **File:** `src/screens/ApiLicenseVaultScreen.tsx:1676`
- **Impact:** Shows `1:30 PM IST` year-round instead of `ptReset.istResetTimeLabel` (`12:30 PM IST` during PDT).

#### D-12 — Duplicate subscriber notifications & `readLocalCache()` mutation source
- **Files:** `src/services/masterCatalogueService.ts:547-548` & `:684, 720, 755, 793, 845, 861, 876, 890`; `src/services/vendorVenueService.ts:373-374, 524-525, 547-548, 572-573`
- **Impact:** Calling both `updateSharedChannelValue(...)` and `*Listeners.forEach(...)` delivers identical arrays twice per refresh. Reading `readLocalCache()` instead of `cachedCatalogueMemory ?? readLocalCache()` risks dropping in-memory updates if `localStorage` is full/disabled in mobile private mode.

#### D-13 — Extra `getDoc` read before every catalogue `setDoc`
- **File:** `src/services/masterCatalogueService.ts:692, 728, 763, 801`
- **Impact:** Costs 1 extra Read Unit per save just to preserve `createdByUid`/`createdAt` (can reuse cached item or `merge: true`).

---

## 3. Google Cloud Monitoring Comparison (REQUIRED BEFORE PRODUCTION)

**Status:** **NOT AVAILABLE IN THIS SANDBOX** (no authenticated GCP / Cloud Monitoring CLI session or live browser access).

To verify actual savings and confirm the Firestore database edition & billing model before deploying to production, capture these metrics from Google Cloud Console **before** and **after** a controlled Desktop + Android test window:

1. **Edition & Free Tier Verification** (run locally with authenticated `gcloud`):
   ```bash
   gcloud firestore databases describe \
     --project=luminous-foundry-26t0w \
     --database=ai-studio-landingpagewitha-ad46b1e5-6c81-4dde-b71f-200c52b0e35b
   ```
   Check `type`, `databaseEdition`, `freeTier`, and `locationId`.
2. **Cloud Monitoring Metrics** (Metrics Explorer → `firestore.googleapis.com`):
   - `firestore.googleapis.com/api/request_count` (grouped by `method`: `RunQuery`, `BatchGetDocuments`, `Listen`, `Commit`)
   - `firestore.googleapis.com/document/read_ops_count`
   - `firestore.googleapis.com/document/write_ops_count`
   - `firestore.googleapis.com/document/delete_ops_count`
   - `firestore.googleapis.com/network/active_connections` (before/after listener reduction)
   - Enterprise-specific billing SKUs (Cloud Billing → Reports → Filter by Firestore database ID): Read Units (4 KiB), Write Units (1 KiB), Real-time Update Units (4 KiB).

| Metric | Pre-Optimization Baseline | Post-Optimization Test | Delta | Verified? |
|---|---|---|---|---|
| `document/read_ops_count` | *Pending owner capture* | *Pending owner capture* | — | NO |
| `document/write_ops_count` | *Pending owner capture* | *Pending owner capture* | — | NO |
| `document/delete_ops_count` | *Pending owner capture* | *Pending owner capture* | — | NO |
| `network/active_connections` | *Pending owner capture* | *Pending owner capture* | — | NO |
| Enterprise Read Units (SKU) | *Pending owner capture* | *Pending owner capture* | — | NO |
| Enterprise Real-time Update Units (SKU) | *Pending owner capture* | *Pending owner capture* | — | NO |

---

## 4. Final Production Deployment Recommendation

### **RECOMMENDATION: NO-GO — HOLD PRODUCTION DEPLOYMENT**

Do **not** deploy the current optimization patch to production yet. Although the build passes TypeScript and the new Enterprise tracking math / PT rollover / `persistentLocalCache` architecture are solid, **5 Critical/High defects** would degrade core business functionality if shipped as-is:

1. **Catalogue items #151+ are unreachable** in both Admin and Storefront (**D-01**, **D-02**).
2. **No manual Refresh button** exists for converted 10-minute cached collections (**D-01**).
3. **Draft items can be hidden from Admin** when Storefront triggers the first fetch (**D-03**).
4. **Deleting a vendor does not update the live Admin UI** until reload/TTL (**D-04b**).
5. **Sign-out leaves cached admin data in memory** for 3 converted services (**D-04**).

### Minimum Gate to Reach GO Status
1. Fix **D-01, D-02, D-03, D-04, D-04b** (plus **D-06** and **D-07** strongly recommended in the same pass).
2. Execute live interactive QA on **Desktop Chrome** and **Android Chrome** (login, catalogue >150 items, vendor/venue/quote delete, 2-tab test, offline/online DevTools toggle, logout/account switch).
3. Capture **before/after Google Cloud Monitoring metrics** and verify `databaseEdition` + `freeTier` via `gcloud firestore databases describe`.
4. Only after those checks pass, approve deployment.
