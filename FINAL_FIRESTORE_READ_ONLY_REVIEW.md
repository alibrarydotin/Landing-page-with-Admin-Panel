# FINAL FIRESTORE READ-ONLY TECHNICAL REVIEW

**Date:** 2026-12-26  
**Project ID:** `luminous-foundry-26t0w`  
**Database ID:** `ai-studio-landingpagewitha-ad46b1e5-6c81-4dde-b71f-200c52b0e35b`  
**Mode:** Strictly **READ-ONLY** (zero source files, `firestore.rules`, `firestore.indexes.json`, billing settings, production data, or deployments were modified).  
**Source-of-Truth Inputs Inspected:**
- Live source code (`src/services/masterCatalogueService.ts`, `src/services/vendorVenueService.ts`, `src/services/quotationPaymentService.ts`, `src/services/eventManagementService.ts`, `src/utils/cacheSync.ts`, `src/utils/firebaseQuotaTracker.ts`, `src/screens/ApiLicenseVaultScreen.tsx`, `firestore.rules`)
- Reference reports (`FIRESTORE_FIX_CHANGELOG.md` and prior QA/regression reports cited in the review brief)

---

## Executive Verdict: **NO-GO for Production Deployment**

Do **not** deploy the current build to production until the **Critical / High** defects verified below are fixed and the manual multi-device/multi-tab tests pass.

While TypeScript compilation, Vite bundling, and several structural improvements (PT-bucketed cloud deltas, `inFlightCatalogueScope` race guard, manual Refresh buttons, explicit browser-local labeling on the Realtime card) are in place, direct source inspection uncovered **multiple high-severity regressions and data-integrity defects** that directly cause:
1. **2× amplified Firestore `getDocs` reads** on sibling tabs after every edit/delete (`cacheSync.ts` double-broadcast), plus premature broadcasts sent *before* `setDoc` commits.
2. **Broken `catalogue*` recreate/update writes** failing `firestore.rules` with `PERMISSION_DENIED` (`{ merge: true }` omits required `createdAt == request.time` if a doc was deleted remotely or never synced).
3. **Resurrection of deleted records** (venues, equipment assets, enquiries, event subcollection items) via partial-merge unions, IndexedDB stores not cleared on sign-out, and `if (!snap.empty)` / `docs.length > 0` guards.
4. **Destruction of offline unsynced equipment edits and delete tombstones** on sign-out (`LS_EQUIPMENT_PENDING`, `LS_EQUIPMENT_DELETED`).
5. **Corrupted Storefront/Admin pagination ordering and cursor mixing** under index fallback, scope switching, and mid-pagination mutations.
6. **Lost quota counter increments** under concurrent multi-tab `localStorage` flushes or storage quota errors.

---

## Summary Findings Matrix (8 Mandatory Review Areas)

| # | Review Area | Verdict | Highest Severity | Key Defect Summary |
|---|---|---|---|---|
| 1 | Storefront composite index fallback & ordering | **FAIL** | **HIGH** | Fallback drops `orderBy('sortOrder')`, breaking order across pages >150 items; `usedFallbackItemsOrdering` is global and mixes cursors across queries. |
| 2 | Pagination cursors on duplicate/changed `sortOrder` | **FAIL** | **HIGH** | Tie-break works for *static* duplicates, but changing `sortOrder` skips/dupes rows, missing `sortOrder` omits docs, `loadMoreCatalogueItems` leaks `all` scope into Storefront, and `localeCompare` mismatches UTF-8 codepoint ordering. |
| 3 | Cross-device cache invalidation (not just tabs) | **FAIL** | **HIGH** | Zero cross-device invalidation (10-min stale TTL across PC/phone). Same-browser `cacheSync.ts` **double-delivers** events (`BroadcastChannel` + `storage`), triggering **2× reads** per sibling tab and collapsing paginated lists to 150 items. |
| 4 | Sign-out cleanup vs. shared business data | **FAIL** | **HIGH** | Clears `LS_EQUIPMENT_PENDING` & `LS_EQUIPMENT_DELETED` (destroying unsynced offline edits/tombstones). Fails to clear IndexedDB stores (`oms_venues_store_v1`, `oms_equipment_store_v1`), allowing prior-session re-hydration on next login. |
| 5 | Deleted records resurrected by cache/seed/stale snapshots | **FAIL** | **HIGH** | `mergeVenueLists`, `mergeCachedEquipmentMedia(..., true)`, `subscribeEnquiries`, `subscribeEventProjectWorkspace`, `refreshVendors` catch seed fallback, and `{ merge: true }` writes can resurrect or preserve deleted records. |
| 6 | `localStorage` quota counter merge race | **FAIL** | **HIGH** | No cross-tab mutex (`navigator.locks` absent): simultaneous flushes lose increments. `pendingLocalDeltas[dk]` is deleted *before* `localStorage.setItem` succeeds, permanently dropping deltas on `QuotaExceededError`. |
| 7 | Browser-local realtime vs. Google Cloud billed usage | **PARTIAL FAIL** | **MEDIUM** | Card title/subtitle clearly label realtime as `(This Browser)`, **but** `calculateIndiaBillingEstimate` mixes cloud-aggregated `dailyStats` with browser-local `realtimeUpdateUnits` in the `Projected Overage` INR figure. |
| 8 | Remaining edge cases in D-01 through D-13 | **FAIL** | **HIGH** | D-01, D-02, D-04, D-05, D-06, D-07, D-08/D-09, and D-13 all have verified remaining defects or untested paths detailed below. |

---

## Detailed Findings by Mandatory Review Area

### Area 1 — Storefront Composite Index Fallback & Ordering

**Status:** FAIL — **HIGH**

#### 1A. Fallback drops `orderBy('sortOrder', 'asc')`, breaking cross-page ordering
- **File / Function:** `src/services/masterCatalogueService.ts` — `buildCatalogueItemsQuery` (lines 481–500), `refreshMasterCatalogue` / `fetchItemsPage` (lines 575–587)
- **Severity:** **HIGH**
- **Mechanism:** When `where('status', '==', 'published') + orderBy('sortOrder', 'asc') + orderBy(documentId(), 'asc')` throws `failed-precondition`, fallback re-runs with `orderBy(documentId(), 'asc')` only and sorts the returned 150-doc slice client-side via `compareBySortOrderThenId`. With >150 published items, Page 1 returns the first 150 documents by **document ID**, not the lowest 150 `sortOrder` values. Storefront ordering is broken across pages until every page is loaded.
- **Reproduction Steps:**
  1. Ensure >150 published documents exist in `catalogueItems` where a doc with ID `"zzz_top"` has `sortOrder: 1` and 150 docs `"aaa_001".."aaa_150"` have `sortOrder: 100..250`.
  2. Run without the composite index `(status ASC, sortOrder ASC, __name__ ASC)`.
  3. Open Storefront Page 1: `"zzz_top"` is missing from Page 1 despite having `sortOrder: 1`.

#### 1B. Module-global `usedFallbackItemsOrdering` mixes incompatible cursors
- **File / Function:** `src/services/masterCatalogueService.ts` — `usedFallbackItemsOrdering` (line 79), `refreshMasterCatalogue` (lines 578, 582), `loadMoreCatalogueItems` (lines 678–687)
- **Severity:** **HIGH**
- **Mechanism:**
  - `loadMoreCatalogueItems` catches `failed-precondition` at line 682 and retries with `useFallbackOrder = true` while passing `lastCatalogueItemDoc` obtained from the *composite* `(sortOrder, documentId)` query. Passing a cursor from one `orderBy` tuple into a different `orderBy` query skips or duplicates items.
  - Conversely, `refreshMasterCatalogue({ publishedOnly: true })` can set `usedFallbackItemsOrdering = true`, and a subsequent Admin `loadMoreCatalogueItems({ publishedOnly: false })` reuses that global flag and published-only cursor against an unfiltered query.
- **Reproduction Steps:**
  1. Trigger `refreshMasterCatalogue({ publishedOnly: true })` so `usedFallbackItemsOrdering = true` and `lastCatalogueItemDoc` points to the last doc of the `published` fallback page.
  2. Mount Admin (or pass `{ publishedOnly: false }`) and call `loadMoreCatalogueItems({ publishedOnly: false })`.
  3. The unfiltered query starts after the `published`-only fallback cursor with fallback ordering.

#### 1C. Overly broad missing-index detection
- **File / Function:** `src/services/masterCatalogueService.ts` — `isMissingIndexError` (lines 130–134)
- **Severity:** **MEDIUM**
- **Mechanism:** Returns `true` for *any* `error.code === 'failed-precondition'`, including non-index precondition errors (e.g., offline persistence or transaction preconditions), silently downgrading query ordering and firing an unnecessary retry `getDocs` call.
- **Reproduction Steps:** Simulate a `FirebaseError` with `code: 'failed-precondition'` and message unrelated to indexes during `refreshMasterCatalogue`; observe fallback query execution and `usedFallbackItemsOrdering === true`.

---

### Area 2 — Pagination Cursors with Duplicate, Missing, or Mutated `sortOrder`

**Status:** FAIL — **HIGH**

#### 2A. Duplicated `sortOrder` is deterministic in Firestore, but JS sort differs from Firestore sort
- **File / Function:** `src/services/masterCatalogueService.ts` — `compareBySortOrderThenId` (lines 124–128) vs. `buildCatalogueItemsQuery` (lines 491–494)
- **Severity:** **LOW**
- **Mechanism:** For *static* duplicate `sortOrder` values, `orderBy(documentId(), 'asc')` breaks ties uniquely in Firestore. However, `compareBySortOrderThenId` uses `a.id.localeCompare(b.id)` (locale-sensitive, case-folded collation), whereas Firestore `orderBy(documentId())` uses **UTF-8 byte / ASCII codepoint** order (e.g., `'A' < 'Z' < '_' < 'a'`). Displayed order and cursor boundary order can subtly diverge for mixed-case/punctuated IDs.
- **Reproduction Steps:** Create items with identical `sortOrder: 10` and IDs `item_A`, `item_a`, `item-b`; observe `localeCompare` ordering differs from Firestore's UTF-8 document ID order.

#### 2B. Changing `sortOrder` mid-pagination skips or duplicates items
- **File / Function:** `src/services/masterCatalogueService.ts` — `loadMoreCatalogueItems` (lines 668–719)
- **Severity:** **HIGH**
- **Mechanism:** `lastCatalogueItemDoc` is a point-in-time snapshot boundary. If an admin edits an item's `sortOrder` between Page 1 and Page 2 (moving an un-fetched item from above to below the cursor, or vice versa), the item is either silently skipped forever (never returned on Page 2) or returned again (deduped by `byId.set` at line 704, shrinking the visible page size below `CATALOGUE_ITEMS_PAGE_SIZE`, which prematurely sets `hasMoreCatalogueItemsFlag = false` at line 699 even when more items exist — wait: `snap.docs.length` is checked before dedupe, so dupes don't shorten `snap.docs.length`, *but* they waste reads and shifted items can still be skipped!).
- **Reproduction Steps:**
  1. Load Page 1 (150 items, ending at `(sortOrder: 150, id: 'm150')`).
  2. Before clicking Load More, change item `'m151'` from `sortOrder: 151` to `sortOrder: 50` and `'m010'` from `sortOrder: 10` to `sortOrder: 200`.
  3. Click Load More: `'m151'` is skipped completely; `'m010'` is re-fetched (wasting read units).

#### 2C. Documents missing `sortOrder` are silently excluded
- **File / Function:** `src/services/masterCatalogueService.ts` — `buildCatalogueItemsQuery` (line 492)
- **Severity:** **MEDIUM**
- **Mechanism:** Firestore `orderBy('sortOrder', 'asc')` excludes any document where `sortOrder` is absent/`undefined`. Any legacy or manually imported doc without `sortOrder` becomes invisible in both Admin and Storefront.
- **Reproduction Steps:** Write a `catalogueItems` doc omitting `sortOrder` via console/import script; refresh catalogue — document never appears on any page.

#### 2D. Storefront `loadMoreCatalogueItems({ publishedOnly: true })` can fetch drafts if Admin ran first
- **File / Function:** `src/services/masterCatalogueService.ts` — `loadMoreCatalogueItems` (line 674)
- **Severity:** **HIGH**
- **Mechanism:**
  ```ts
  const fetchAll = options?.publishedOnly === false || lastCatalogueScope === 'all';
  ```
  If an admin opened Admin (`lastCatalogueScope === 'all'`) and then navigated to Storefront Preview, clicking Storefront's "Load More Offerings" passes `{ publishedOnly: true }`, yet `fetchAll` evaluates to `true`! Drafts are fetched (wasting reads), cached in memory, and count toward the 150-doc page size — so Storefront may receive 150 drafts, display 0 new items, and still show "Load More".
- **Reproduction Steps:**
  1. Open Page Builder Studio (Admin), setting `lastCatalogueScope = 'all'`.
  2. Navigate to Storefront Preview and click "Load More Offerings" (`publishedOnly: true`).
  3. Network query runs *without* `where('status', '==', 'published')`.

#### 2E. Silent truncation on `cataloguePages`, `catalogueCategories`, `catalogueSubcategories`, and `loadAllCatalogueItems`
- **File / Function:** `src/services/masterCatalogueService.ts` — lines 57–59, 551–573, 722–736
- **Severity:** **MEDIUM**
- **Mechanism:** `cataloguePages` (`limit(60)`), `catalogueCategories` (`limit(150)`), and `catalogueSubcategories` (`limit(250)`) have no `orderBy`, no cursor pagination, and no UI warning if truncated. `loadAllCatalogueItems` defaults to `maxPages = 15` (2,250 additional items, 2,400 total) and stops silently if `hasMore` remains `true`.
- **Same pattern in other services:** `refreshQuotations` (`limit(200)`), `refreshPaymentLedger` (`limit(300)`), `refreshEventProjects` (`limit(150)`), `refreshVendors` (`limit(200)`), `refreshVenues` (`limit(150)`), `refreshEquipmentAssets` (`limit(200)`) all omit `orderBy` and cursor pagination — beyond those limits, arbitrary docs (not necessarily the newest!) are silently dropped.

---

### Area 3 — Cross-Device Cache Invalidation

**Status:** FAIL — **HIGH**

#### 3A. Zero automatic cross-device invalidation (only same-browser tabs)
- **File / Function:** `src/utils/cacheSync.ts` (full file, lines 1–118)
- **Severity:** **HIGH**
- **Mechanism:** `cacheSync.ts` uses `BroadcastChannel` + `localStorage` `storage` events — strictly scoped to **same browser, same origin, same profile**. Two separate devices (Desktop PC vs. Android phone, or Chrome vs. Firefox, or Incognito) do **not** notify each other. Device B continues serving stale cached data for up to **10 minutes** (`CATALOGUE_CACHE_TTL_MS` / `LOW_CHURN_CACHE_TTL_MS` / `FINANCE_CACHE_TTL_MS` / `PROJECTS_CACHE_TTL_MS`) unless the user manually clicks Refresh or reloads.
- **Reproduction Steps:**
  1. Open Admin on Desktop Chrome and Android Chrome simultaneously.
  2. Edit a vendor, venue, quotation, or catalogue item on Desktop.
  3. Android Chrome stays stale for up to 10 minutes without manual Refresh.

#### 3B. `broadcastCacheChange` double-delivers every event in modern browsers (**2× read amplification**)
- **File / Function:** `src/utils/cacheSync.ts` — `broadcastCacheChange` (lines 81–94)
- **Severity:** **HIGH**
- **Mechanism:** `broadcastCacheChange` unconditionally calls **both** `broadcastChannel.postMessage(msg)` (line 83) **and** `window.localStorage.setItem(STORAGE_KEY, JSON.stringify(msg))` (line 90), with **no deduplication** by message ID/timestamp in `dispatchIncoming` (lines 33–45). Every sibling tab in browsers supporting `BroadcastChannel` (Chrome, Edge, Firefox, Safari) receives the signal **twice**, firing **2× redundant `refresh*(true)` Firestore `getDocs` calls** per edit/delete in every open sibling tab!
- **Reproduction Steps:**
  1. Open Tab 1 and Tab 2 in Chrome on the Admin dashboard (with catalogue, vendors, venues, etc. loaded).
  2. Edit 1 catalogue item in Tab 1.
  3. In Tab 2, observe `refreshMasterCatalogue({ force: true })` executes **twice** (2× `cataloguePages`, 2× `catalogueCategories`, 2× `catalogueSubcategories`, 2× `catalogueItems` reads!).

#### 3C. Premature broadcasts fire *before* `setDoc` commits to Firestore
- **File / Function:**
  - `src/services/masterCatalogueService.ts`: lines 801, 850, 898, 949, 1018, 1037, 1053, 1069
  - `src/services/quotationPaymentService.ts`: `saveQuotation` (line 327), `savePaymentLedgerEntry` (line 432)
  - `src/services/eventManagementService.ts`: `saveEventProject` (line 309)
- **Severity:** **HIGH**
- **Mechanism:** `broadcastCacheChange(...)` is invoked synchronously *before* `await setDoc(...)` / `await deleteDoc(...)` finishes. Sibling tabs immediately call `refresh*(true)` and can read the **old pre-write Firestore state**, overwriting their local cache with stale data (and wasting reads because no post-commit refresh ever fires!).
- **Reproduction Steps:**
  1. Throttle Tab 1's network to "Slow 3G". Open Tab 1 and Tab 2.
  2. Save a quotation or catalogue item in Tab 1.
  3. Tab 2 receives the broadcast instantly while Tab 1's `setDoc` is still in flight, queries Firestore, and gets the old pre-edit record.

#### 3D. Cross-tab catalogue refresh collapses paginated lists back to 150 items
- **File / Function:** `src/services/masterCatalogueService.ts` — `ensureCatalogueSignOutHook` (lines 113–120)
- **Severity:** **MEDIUM**
- **Mechanism:** On any `masterCatalogue` broadcast, sibling tabs reset `lastCatalogueItemDoc = null` and call `refreshMasterCatalogue({ force: true })`, which only fetches Page 1 (150 items). If Tab 2 had previously loaded 340 items via pagination, editing **one** item in Tab 1 silently collapses Tab 2 back to 150 items.
- **Reproduction Steps:**
  1. In Tab 2, load 300+ items via "Load Next 150".
  2. In Tab 1, edit 1 item.
  3. Tab 2 drops back to 150 items immediately.

---

### Area 4 — Sign-Out Cleanup vs. Shared Business Data

**Status:** FAIL — **HIGH**

#### 4A. Sign-out deletes unsynced offline equipment edits and delete tombstones
- **File / Function:** `src/services/vendorVenueService.ts` — `ensureVendorVenueHooks` (lines 544–545)
- **Severity:** **HIGH**
- **Mechanism:** `oms-before-signout` removes `LS_EQUIPMENT_PENDING` (`oms_master_equipment_pending_v1`) and `LS_EQUIPMENT_DELETED` (`oms_master_equipment_deleted_v1`). If a staff member deletes or edits an equipment asset offline and signs out before cloud sync completes, the tombstone/pending marker is permanently destroyed; signing back in loses the offline edit or resurrects the deleted equipment from Firestore.
- **Reproduction Steps:**
  1. Go offline, delete an equipment asset (recorded in `LS_EQUIPMENT_DELETED`).
  2. Sign out and sign back in while online.
  3. Because `LS_EQUIPMENT_DELETED` was wiped, the cloud copy reappears.

#### 4B. IndexedDB stores for venues & equipment are NOT cleared on sign-out
- **File / Function:** `src/services/vendorVenueService.ts` — `EQUIP_IDB_NAME` / `VENUE_IDB_NAME` (lines 46–49), `ensureVendorVenueHooks` (lines 529–549), `hydrateVenuesFromIdbOnce` (lines 297–306), `hydrateEquipmentFromIdbOnce` (lines 460–469)
- **Severity:** **HIGH**
- **Mechanism:** Sign-out clears `localStorage` and resets `venueIdbHydrated = false` and `equipmentIdbHydrated = false`, **but never clears** IndexedDB databases `oms_venues_store_v1` or `oms_equipment_store_v1`. On the next login (even by a different user on a shared browser!), `hydrateVenuesFromIdbOnce()` / `hydrateEquipmentFromIdbOnce()` immediately reads stale/deleted prior-session records from IndexedDB and merges them back into `inMemoryVenueCache` / `inMemoryEquipmentCache` and emits them to listeners!
- **Reproduction Steps:**
  1. Sign in as Admin A; load venues & equipment (populates both IndexedDB stores).
  2. Sign out (IndexedDB remains populated).
  3. Delete Venue X from another device/console.
  4. Sign in on the same browser: `hydrateVenuesFromIdbOnce` re-hydrates Venue X from IndexedDB and merges it back in (see Area 5A).

#### 4C. Shared/public catalogue cache clearing on sign-out
- **File / Function:** `src/services/masterCatalogueService.ts` — `resetCatalogueMemoryAndCache(true)` (lines 84–101, 107–109)
- **Severity:** **LOW (Acceptable trade-off)**
- **Assessment:** Clearing `oms_master_catalogue_cache_v1` on sign-out prevents draft catalogue items from leaking to a subsequent unauthenticated visitor on the same browser, and does **not** delete shared business data in Firestore. However, it forces a fresh Page 1 read for the next visit (acceptable security trade-off).

---

### Area 5 — Can Deleted Records Be Restored by Cache, Seed Data, or Stale Snapshots?

**Status:** FAIL — **HIGH**

Multiple verified code paths **still resurrect deleted records**:

#### 5A. `mergeVenueLists` resurrects any remotely deleted venue as long as ≥1 venue remains
- **File / Function:** `src/services/vendorVenueService.ts` — `mergeVenueLists` (lines 266–295), `refreshVenues` (lines 602–604), `subscribePublicVenues` (lines 703–712)
- **Severity:** **HIGH**
- **Mechanism:** `refreshVenues` only returns `[]` if `cloudRows.length === 0`. Whenever *at least 1* venue exists in Firestore, it calls `mergeVenueLists(cloudRows, getCurrentVenueList())`, which starts by inserting **every local row** (`for (const local of localRows) byId.set(local.id, local)`). Deleting Venue B on Device 1 while Venue A still exists never removes Venue B on Device 2 — it lives forever in memory, `localStorage`, and IndexedDB! `subscribePublicVenues` additionally refuses to emit `[]` unless `getCurrentVenueList().length === 0` (line 710).
- **Reproduction Steps:**
  1. Have Venue A and Venue B loaded on Device 1 and Device 2.
  2. Delete Venue B on Device 1.
  3. On Device 2, click Refresh (calls `refreshVenues(true)`): Firestore returns `[Venue A]`, `cloudRows.length > 0`, `mergeVenueLists` unions local `[Venue A, Venue B]` → **Venue B is resurrected**.

#### 5B. `mergeCachedEquipmentMedia(..., true)` resurrects remotely deleted equipment
- **File / Function:** `src/services/vendorVenueService.ts` — `refreshEquipmentAssets` (line 624), `mergeCachedEquipmentMedia` (lines 726–776), `subscribePublicEquipmentAssets` (lines 934–943)
- **Severity:** **HIGH**
- **Mechanism:** Both `refreshEquipmentAssets` and `subscribePublicEquipmentAssets` pass `preserveLocalItems = true`, which retains **all** local rows not in `cloudIds` and not in the local-only `LS_EQUIPMENT_DELETED` set (`lines 772–775`). Deleting Equipment E on Device 1 never puts E's ID in Device 2's `LS_EQUIPMENT_DELETED`, so Device 2 resurrects Equipment E whenever `cloudRows.length > 0`. `subscribePublicEquipmentAssets` also refuses to emit `[]` unless `cachedNow.length === 0` (line 941).
- **Reproduction Steps:**
  1. Have Equipment A and E loaded on Device 1 and Device 2.
  2. Delete Equipment E on Device 1.
  3. Refresh Device 2: `preserveLocalItems = true` preserves E forever.

#### 5C. `subscribeEnquiries` re-emits stale `localStorage` data on empty cloud snapshot
- **File / Function:** `src/services/eventManagementService.ts` — `subscribeEnquiries` (lines 148–153)
- **Severity:** **HIGH**
- **Mechanism:**
  ```ts
  if (docs.length > 0 || !customerUid) {
    if (!customerUid && docs.length > 0) {
      writeJson(LS_ENQUIRIES_KEY, docs);
    }
    emit(docs.length > 0 ? docs : filterLocal(readJson<CustomerEnquiryDoc[]>(LS_ENQUIRIES_KEY, [])));
  }
  ```
  When all enquiries are deleted in Firestore (`docs.length === 0`), `LS_ENQUIRIES_KEY` is never cleared and the stale local cache is re-emitted!
- **Reproduction Steps:** Load enquiries on Admin, delete all docs from `enquiries` in Firestore console/another device — Admin continues displaying old enquiries even after reload.

#### 5D. `subscribeEventProjectWorkspace` ignores empty snapshots on all 4 subcollections
- **File / Function:** `src/services/eventManagementService.ts` — `subscribeEventProjectWorkspace` (lines 362–419)
- **Severity:** **HIGH**
- **Mechanism:** All four subcollection `onSnapshot` callbacks (`functions` L365, `serviceSelections` L381, `tasks` L396, `guests` L410) are wrapped in `if (!snap.empty)`. Deleting the last function, service selection, task, or guest on Device 1 never clears Device 2's UI or `oms_event_project_sub_*` cache.
- **Reproduction Steps:** Create 1 guest/task on a project, open on Device 1 and 2, delete it on Device 1 — Device 2 keeps displaying it permanently.

#### 5E. `refreshVendors` error catch seeds fake starter vendors
- **File / Function:** `src/services/vendorVenueService.ts` — `refreshVendors` (line 591)
- **Severity:** **MEDIUM**
- **Mechanism:** If `getDocs` throws (offline/permission/quota) when `inMemoryVendorCache` is null, `readOrSeed` writes `buildInitialMasterVendors(...)` into `localStorage`. On catalogue cold start, `dedupeAndHealLocalSnapshot` (`src/services/masterCatalogueService.ts:282-304`) also backfills starter items if `healedItemsMap.size === 0` (e.g., if a legitimate empty catalogue was saved to `localStorage`).

#### 5F. `saveCatalogue*` `{ merge: true }` omits `createdAt` and fails `firestore.rules` on deleted/unsynced docs (**D-13 Regression!**)
- **File / Function:** `src/services/masterCatalogueService.ts` — `saveCataloguePage` (L805–814), `saveCatalogueCategory` (L854–863), `saveCatalogueSubcategory` (L902–911), `saveCatalogueItem` (L953–962)
- **Cross-check:** `firestore.rules` — `cataloguePages` `allow create` (L863–869), `catalogueCategories` (L898–904), `catalogueSubcategories` (L933–939), `catalogueItems` (L1012–1018)
- **Severity:** **HIGH**
- **Mechanism:** When `existingLocal && existingLocal.createdByUid`, the code skips `getDoc` and calls `setDoc(..., { ...clean, createdByUid: existingLocal.createdByUid, updatedAt: serverTimestamp() }, { merge: true })` **without `createdAt`**. Every `catalogue*` `allow create` rule requires:
  - `incoming().createdByUid == request.auth.uid`
  - `incoming().createdAt == request.time`
  - `incoming().updatedAt == request.time`
  If the document was deleted on another device within the 10-min TTL (or originated from an unsynced seed with `createdByUid: 'seed_system'`), Firestore evaluates `setDoc` as a `create`, which **fails with `PERMISSION_DENIED`**, leaving the user's edit stuck only in local cache with `syncedToCloud: false`.
- **Reproduction Steps:**
  1. Load Item X in Tab 1 (where `existingLocal.createdByUid` is populated).
  2. Delete Item X from Firestore Console or Device 2.
  3. Edit and save Item X in Tab 1: Firestore rejects the write (`PERMISSION_DENIED`) because `createdAt` is missing; local UI optimistically displays Item X anyway.

---

### Area 6 — `localStorage` Quota Counter Merge Under Simultaneous Writes

**Status:** FAIL — **HIGH**

#### 6A. No cross-tab mutex / compare-and-swap (lost increments under simultaneous flush)
- **File / Function:** `src/utils/firebaseQuotaTracker.ts` — `flushBreakdownToStorageNow` (lines 394–417)
- **Severity:** **HIGH**
- **Mechanism:** Both Tab A and Tab B call `readRawBreakdownFromStorage()` (line 401), merge their own `pendingLocalDeltas` in memory, and write back via `localStorage.setItem` (line 412) with **no lock** (no `navigator.locks.request`). If both flush within the same millisecond (e.g., triggered simultaneously on `visibilitychange`/`pagehide` or 1-second debounce timers), Tab B's `setItem` overwrites Tab A's newly committed deltas permanently.
- **Reproduction Steps:** Simulate two tabs calling `flushBreakdownToStorageNow()` concurrently inside the same event loop window (e.g., Playwright two-page concurrent Firestore operations); total stored `readUnits` is less than Tab A + Tab B sum.

#### 6B. `pendingLocalDeltas[dk]` is deleted *before* `localStorage.setItem` succeeds
- **File / Function:** `src/utils/firebaseQuotaTracker.ts` — `flushBreakdownToStorageNow` (lines 407, 411–416)
- **Severity:** **MEDIUM**
- **Mechanism:** `delete pendingLocalDeltas[dk]` runs at line 407 *before* `window.localStorage.setItem(...)` at line 412. If `setItem` throws `QuotaExceededError` (common when base64 photos or large catalogue caches fill `localStorage`), the `catch` silently swallows it and those unpersisted deltas are lost forever from `pendingLocalDeltas`.
- **Reproduction Steps:** Fill `localStorage` to quota (~5 MB), trigger `trackEnterpriseOp`, wait 1s for `flushBreakdownToStorageNow`; deltas disappear from `pendingLocalDeltas` and are absent from storage.

#### 6C. Double-broadcast amplifies `quotaBreakdown` listener runs
- **File / Function:** `src/utils/firebaseQuotaTracker.ts` (line 413) + `src/utils/cacheSync.ts` (lines 81–94)
- **Severity:** **LOW**
- **Mechanism:** Every flush triggers `broadcastCacheChange('quotaBreakdown')`, which fires both `BroadcastChannel` and `storage`, causing sibling tabs to re-parse the entire `localStorage` breakdown JSON twice per second under activity. (No extra Firestore reads, only CPU/jank.)

*(Positive note: Cloud delta bucketing via `pendingByDateKey` in `flushQuotaDeltas` lines 483, 574–635 correctly preserves the original Pacific Time `dateKey` on retry/failure and uses atomic Firestore `increment()`, preventing cross-tab cloud counter overwrite.)*

---

### Area 7 — Browser-Local Realtime Counters vs. Google Cloud Billed Usage

**Status:** PARTIAL FAIL — **MEDIUM**

#### 7A. Card labels are clear, BUT `Projected Overage` billing mixes scopes
- **File / Function:**
  - Card labels: `src/screens/ApiLicenseVaultScreen.tsx` (lines 1991–2029) — **PASS**: explicitly labels `Est. Real-time Update Units (This Browser)` and `Cloud aggregate • This browser: ...` on Read/Write/Delete cards.
  - Billing calculation: `src/screens/ApiLicenseVaultScreen.tsx` (lines 1322–1329) — **FAIL**:
    ```ts
    const billing = useMemo(
      () =>
        calculateIndiaBillingEstimate(
          { ...dailyStats, realtimeUpdateUnits: localBreakdown.realtimeUpdateUnits },
          effectiveUsdToInr
        ),
      [dailyStats, localBreakdown.realtimeUpdateUnits, effectiveUsdToInr]
    );
    ```
- **Severity:** **MEDIUM**
- **Mechanism:** `dailyStats` comes from Firestore `system_stats` (cross-device aggregate for reads/writes/deletes), while `localBreakdown.realtimeUpdateUnits` tracks **this single browser only**. Feeding both into `calculateIndiaBillingEstimate` produces a `Projected Overage` INR badge that mixes scopes (understating multi-device realtime updates while over/under-estimating relative to Google Cloud Billing).
- **Also note (minor display nuance):** `effectiveReadUnits = dailyStats.reads > 0 ? dailyStats.reads : localBreakdown.readUnits` (line 1636) shows only `dailyStats.reads` once any device has flushed, omitting this browser's un-flushed pending reads from the hero number (though the subtitle shows `This browser: X` separately).

---

### Area 8 — Remaining Edge Cases & Untested Paths for D-01 through D-13

| Defect | Status in Live Code | Remaining Edge Cases / Issues |
|---|---|---|
| **D-01** | Partial | UI pagination & Refresh buttons exist, **but** `loadMoreCatalogueItems` leaks `all` scope into Storefront (2D), `cataloguePages/Categories/Subcategories` lack pagination (2E), and `loadAllCatalogueItems` caps silently at 2,400 total items. |
| **D-02** | Partial | Composite `orderBy` breaks when index fallback triggers on >150 items (1A), cursor mixes with `usedFallbackItemsOrdering` (1B), `sortOrder` edits skip/dupe rows (2B), missing `sortOrder` omits docs (2C), and `localeCompare` ≠ UTF-8 docId order (2A). |
| **D-03** | **PASS** (minor caveat) | `inFlightCatalogueScope` + `catalogueFetchGeneration` properly prevent `published`-only in-flight fetches from leaking into Admin (`all`) in `refreshMasterCatalogue`. **Caveat:** `loadMoreCatalogueItems` line 674 leaks in the *opposite* direction (`all` → Storefront). |
| **D-04** | Partial / Regressed | Memory/TTL/localStorage cleared on sign-out, **but** destroys offline `LS_EQUIPMENT_PENDING` & `LS_EQUIPMENT_DELETED` (4A) and fails to clear IndexedDB `oms_venues_store_v1` / `oms_equipment_store_v1` (4B). |
| **D-04b** | **PASS** (code path) | `notifyVendorListeners` / `notifyVenueListeners` / `notifyEquipmentListeners` update caches and broadcast — **subject to D-05 double-broadcast & premature-broadcast bugs**. |
| **D-05** | **FAIL** | Strictly same-browser (no cross-device sync, 3A), double-fires `BroadcastChannel` + `storage` causing **2× reads** in sibling tabs (3B), fires *before* `setDoc` commits (3C), and collapses paginated catalogue tabs to 150 items (3D). |
| **D-06** | **FAIL** | Read-merge-write has no cross-tab mutex (6A), deletes `pendingLocalDeltas` before `setItem` succeeds (6B), and double-broadcasts `quotaBreakdown` (6C). |
| **D-07** | **FAIL** | `mergeVenueLists` (5A), `mergeCachedEquipmentMedia(..., true)` (5B), `subscribeEnquiries` (5C), `subscribeEventProjectWorkspace` (5D), and `refreshVendors` catch seeder (5E) can all still resurrect or retain deleted records. |
| **D-08** | **PASS** (with 7A caveat) | `2026_12_26` transition day is flagged and subtitles separate cloud vs. browser-local. Un-flushed browser pending ops are not added into hero `effectiveReadUnits`. |
| **D-09** | Partial | Realtime card explicitly labeled `(This Browser)`, **but** `calculateIndiaBillingEstimate` mixes browser-local realtime with cloud aggregate reads/writes/deletes (7A). |
| **D-10** | **PASS** (code path) | `pendingByDateKey` buckets deltas by PT `dateKey` and re-queues under original key on error. Midnight PT rollover **still needs live long-lived-tab manual testing**. |
| **D-11** | **PASS** (code path) | Warning banner uses dynamic `ptReset.istResetTimeLabel`. Needs manual verification across PST/PDT dates. |
| **D-12** | **PASS** | Duplicate listener dispatch removed from `subscribeVendors`, `subscribeVenues`, `subscribeEquipmentAssets`, and `subscribeMasterCatalogue`. |
| **D-13** | **FAIL** | Skipping `getDoc` and writing `{ merge: true }` without `createdAt` violates `firestore.rules` `allow create` whenever a `catalogue*` doc was deleted remotely or came from an unsynced seed (`createdByUid: 'seed_system'`), failing with `PERMISSION_DENIED` (5F). |

---

## Remaining Manual Tests Required Before Any Production GO

Automated TypeScript/Vite builds and single-process assertions **cannot** verify the following. All must be executed against a staging/test environment after fixing the defects above:

1. **Firestore Database Edition & Real Quota Verification:** Confirm exact billing/quota configuration via Google Cloud Console / `gcloud firestore databases describe` (Enterprise Read Units vs. Real-time Update Units vs. Standard reads).
2. **Composite Index Presence Check:** Verify `(status ASC, sortOrder ASC, __name__ ASC)` composite index is `ENABLED` in Firestore Console for `catalogueItems`, and test Storefront pagination with >150 published items both *with* and *without* the index.
3. **Desktop Chrome End-to-End:** Login, dashboard, every Admin module, catalogue pagination beyond #150, search/filter, create/edit/delete/publish, sign-out (verify IndexedDB and `localStorage` state afterward), and re-login as a second account.
4. **Android Chrome (Mobile):** Login, navigation, catalogue pagination, pull/button refresh, background/resume tab throttling, and sign-out.
5. **Two-Tab Simultaneous Verification (Network Tab):** Open Tab 1 and Tab 2 in Chrome; edit 1 item in Tab 1. Confirm: (a) Tab 2 refreshes **exactly once** (not twice!), (b) Tab 2 sees the **post-commit** value (not stale pre-write), and (c) Tab 2 preserves paginated items beyond #150 if applicable.
6. **Cross-Device Verification (Desktop + Android):** Edit/delete a venue, equipment asset, quotation, enquiry, event guest/task, and catalogue item on Device 1; confirm expected refresh/invalidation behavior on Device 2 — specifically verifying **deleted items do NOT resurrect** when ≥1 other item remains and when 0 items remain.
7. **Concurrent `localStorage` Quota Flush:** Run simultaneous Firestore ops in two Chrome tabs (and trigger `visibilitychange` hide simultaneously); verify stored breakdown equals Tab 1 + Tab 2 with zero lost increments, and test behavior under near-full `localStorage`.
8. **Offline / Online Transitions & IndexedDB:** Delete and edit equipment while offline, reload while offline, sign out while offline (confirm unsynced changes are handled cleanly / warned), reconnect online, and verify sync convergence.
9. **Pacific Time Midnight Rollover (PST/PDT):** Test with system clock or long-lived open tab across 00:00 PT (1:30 PM IST in PST / 12:30 PM IST in PDT) verifying deltas stay bucketed in the correct `system_stats/daily_*` doc and reset label updates dynamically.
10. **Google Cloud Monitoring Before/After Comparison:** Capture Cloud Monitoring Firestore metrics (read units / realtime update units / writes / deletes) before and after a defined 1-hour usage script and reconcile against `ApiLicenseVaultScreen` counters and `Projected Overage`.

---

## Read-Only Compliance Confirmation
- Source files modified: **None**
- `firestore.rules` / `firestore.indexes.json` modified: **None**
- Billing settings / database edition / production data modified: **None**
- Deployed or pushed to GitHub: **No**
- Artifact created: `/FINAL_FIRESTORE_READ_ONLY_REVIEW.md`
