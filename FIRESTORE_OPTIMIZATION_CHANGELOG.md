# Firestore Read Cost Optimization & Enterprise Usage Tracker Changelog

**Date:** `2026-12-26`  
**Project:** `luminous-foundry-26t0w` / DB: `ai-studio-landingpagewitha-ad46b1e5-6c81-4dde-b71f-200c52b0e35b`  
**Status:** **Implemented locally — NOT deployed to production.**  
**Backups saved at:** `backups/pre-firestore-opt-2026-12-26/` *(excluded from TypeScript check via `tsconfig.json`)*

---

## Safety & Preservation Guarantees

- **No changes** made to `firestore.rules`, `storage.rules`, `firebase-applet-config.json`, `firestore.indexes.json`, database edition, or billing plan.
- **No existing documents or media deleted** (legacy `system_stats/daily_2026_12_25`, `system_stats/daily_2026_12_26`, and any legacy `mediaAssets` remain untouched).
- **No changes** made to `server.ts` auth / `verifyStaffRequest()` role enforcement, Cloudinary integration, or overall Admin Panel visual design/branding.
- **No deployment performed.**

---

## Summary of Changes by File

### 1. Persistent Multi-Tab Cache & Boot Check (`src/firebase.ts`)
- Replaced `getFirestore(app, databaseId)` with `initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }, databaseId)` (officially supported on Firebase JS SDK `^13.5.0` for Firestore Enterprise **Core operations**; this app uses zero Pipeline operations).
- Added safe fallback to `getFirestore(app, databaseId)` if `indexedDB` is unavailable (e.g., restricted private browsing / SSR).
- Kept startup `testConnection()` intact and recorded its resolved `getDocFromServer('test/connection')` call as `1` estimated Read Unit under `collection: 'test'`, `operation: 'bootCheck:getDocFromServer'` in the local Enterprise tracker.

### 2. Shared Subscription Hub Helpers (`src/utils/firestoreSubscriptionHub.ts`)
- Added `getSharedChannelValue<T>(key)` and `updateSharedChannelValue<T>(key, value)` so cached `getDocs` services can broadcast local saves/deletes to all mounted components immediately with zero extra Firestore reads.

### 3. Enterprise Billing Model & Pacific Time Reset (`src/utils/firebaseQuotaTracker.ts`)
- **Timezone-aware Pacific Time (`America/Los_Angeles`) rollover:** Replaced IST `getTodayDateKey()` with `Intl.DateTimeFormat` zoned to `America/Los_Angeles` (handles **PST** and **PDT** DST automatically).
- Added `getPacificResetInfo()` computing exact UTC midnight PT, live countdown ms, `PST`/`PDT` label, and exact IST equivalent (`1:30 PM IST` during PST / `12:30 PM IST` during PDT).
- Updated reference free-tier limits to match documented **Enterprise Edition** defaults (explicitly marked `eligibilityVerified: false` until confirmed in Cloud Console):
  - Read Units: `50,000 / day` (`4 KiB`)
  - Write Units: `40,000 / day` (`1 KiB`, includes deletes)
  - Real-time Update Units: `50,000 / day` (`4 KiB`, separate pool)
  - Stored Data: `1 GiB` (corrected from legacy Cloud Storage `5 GiB`)
- Maintained separate Enterprise counters persisted per PT day in `localStorage` (`oms_enterprise_quota_breakdown_v1`, 14-day rolling retention):
  - `readUnits`, `writeUnits`, `deleteUnits`, `realtimeUpdateUnits`, `realtimeUpdateReadUnits`, `restApiReadUnits`, `blockedRequests`, `rateLimitedRequests`, plus `byCollection` and `byOperation` maps.
- **Rules-safe `system_stats` sync:** Writes **only** the existing `firestore.rules:2150` allowed fields (`dateKey`, `reads`, `writes`, `deletes`, `storageMb`, `blockedRequests`, `rateLimitedRequests`, `updatedAt`) with `dateKey` now in **Pacific Time**, `reads` containing **Read Units only** (never polluted by `realtimeUpdateUnits`), and `writes` containing estimated `1 KiB` Write Units.
- Uses **raw `setDoc`** (never `trackedFirestore`) to prevent recursive usage tracking. Flush interval increased from `25s` to `30s` (plus `pagehide` / `visibilitychange:hidden`) to reduce `system_stats` writes.

### 4. Accurate UTF-8 Estimator & Separate Real-time Tracking (`src/utils/trackedFirestore.ts`)
- Replaced UTF-16 `.length + 4` with exact **`TextEncoder` UTF-8 byte sizing** (accurately measures multi-byte Hindi/Devanagari/emoji strings).
- Removed the silent `depth > 8` truncation and `1,500,000`-byte cap; uses a `WeakSet` cycle guard to traverse full nested objects safely, including document path overhead bytes.
- Separated `onSnapshot` **initial server sync** (`kind: 'readUnits'`, `operation: 'onSnapshot:initial'`) from **subsequent live updates** (`kind: 'realtimeUpdateUnits'`, `operation: 'onSnapshot:update'`).
- Upgraded `setDoc`, `updateDoc`, `addDoc`, and `writeBatch` to estimate **`1 KiB` Enterprise Write Units** instead of `1` per API op, and attributed every tracked op by collection (`getCollectionNameFromPath`, including subcollection pairs like `eventProjects/tasks`).
- Kept `system_stats/*` excluded from recursive tracking.

### 5. Master Catalogue Optimization & Pagination (`src/services/masterCatalogueService.ts`)
- Replaced 4 permanent `onSnapshot` listeners (`120 + 400 + 800 + 1200 = 2,520` max docs) with a **single unified channel** (`masterCatalogue:shared`) backed by bounded `getDocs` + **10-minute TTL** cache.
- Eliminated simultaneous `masterCatalogue:all` + `masterCatalogue:published` subscriptions: when `all` scope is cached, `publishedOnly: true` subscribers filter in memory.
- Introduced cursor pagination for `catalogueItems` (`150` items/page) with exported `loadMoreCatalogueItems()` (`startAfter`), `refreshMasterCatalogue({ publishedOnly?, force? })`, `getCachedMasterCatalogue()`, and `getCatalogueCacheMeta()`.
- Lowered initial query bounds to `pages: 60`, `categories: 150`, `subcategories: 250`, `items: 150` (`610` max initial docs vs. `2,520` previously — **code-bound ceiling reduction**, not yet measured against live DB cardinality).
- Local saves/deletes update cache and broadcast immediately to all mounted screens; cache resets cleanly on `oms-before-signout`.

### 6. Low-Churn Collections Converted to Cached `getDocs`
- **`src/services/vendorVenueService.ts`:** Converted admin `subscribeVendors()` (`200`), `subscribeVenues()` (`150`), and `subscribeEquipmentAssets()` (`200`) from permanent `onSnapshot` listeners to cached `getDocs` (10-min TTL) with `refreshVendors()`, `refreshVenues()`, `refreshEquipmentAssets()`, and exported `getCachedVendors()`, `getCachedVenues()`, `getCachedEquipmentAssets()`. Local saves broadcast immediately to the shared hub. Public storefront `subscribePublicVenues()` / `subscribePublicEquipmentAssets()` preserved.
- **`src/services/quotationPaymentService.ts`:** Converted admin `all` scope of `subscribeQuotations()` (`200`) and `subscribePaymentLedger()` (`300`) to cached `getDocs` (10-min TTL) with `refreshQuotations()` and `refreshPaymentLedger()`. Kept `onSnapshot` live for individual customer portal views (`clientUidOnly`).
- **`src/services/eventManagementService.ts`:** Converted admin `all` scope of `subscribeEventProjects()` (`150`) to cached `getDocs` (10-min TTL) with `refreshEventProjects()`. Kept live `onSnapshot` for `enquiries`, customer `clientUidOnly`, and opened project workspaces.

### 7. Deduplicated Media Usage Scan (`src/services/cloudMediaLibraryService.ts`)
- Updated `findMediaUrlUsagesFull()` to reuse `baseCtx`, `getCachedVenues()`, `getCachedEquipmentAssets()`, and `getCachedMasterCatalogue()` before executing `getDocs()`. Only uncached collections (or `forceRefresh: true`) hit Firestore. Lowered fallback `catalogueItems` scan bound from `200` to `150`.

### 8. Removed Duplicate Listener & Upgraded Usage Dashboard (`src/screens/ApiLicenseVaultScreen.tsx`)
- Removed the duplicate raw `onSnapshot(doc(db, 'system_security', 'firewall_config'))` listener and reused `useFirewallConfig()` from `PublicFirewallBanner.tsx` (single shared channel).
- Added automatic **midnight Pacific Time rollover** detection (`ptDateKey` checked locally every 1s with zero Firestore reads) so long-lived tabs re-bind `system_stats/daily_${ptDateKey}` automatically and never display stale prior-day counters.
- Updated Module 3 (**Firebase Enterprise Usage Estimator**) without redesigning the Admin Panel:
  - Separate cards for **Est. Read Units (4 KiB)**, **Est. Real-time Update Units (4 KiB)**, **Est. Write Units (1 KiB)**, and **Est. Delete Ops**.
  - Live **Pacific Time reset countdown** + **IST equivalent reset time**.
  - Reference caps labeled `ref*` with explicit reminder to verify `databaseEdition` & `freeTier` eligibility in Cloud Console.
  - Collapsible **By Collection & By Operation Breakdown** (from local persisted tracker, 0 Firestore reads).
  - Explicit **Estimated vs. Verified Google Cloud Billing** disclosure listing what client JS cannot measure (`firestore.rules` `get()/exists()`, index entry bytes, unauthenticated visitor reads, `server.ts` REST reads, Console browsing).

### 9. TypeScript Exclude (`tsconfig.json`)
- Added `"backups"` to `exclude` so archived backup files remain on disk without polluting `tsc --noEmit`.

---

## Items Deliberately NOT Changed (Pending Approval)

1. **`firestore.rules` schema for `system_stats`:** Currently allows only `['dateKey', 'reads', 'writes', 'deletes', 'storageMb', 'blockedRequests', 'rateLimitedRequests', 'updatedAt']` (`line 2150`). Because rules must not be modified without separate approval, `realtimeUpdateUnits` and `byCollection`/`byOperation` are persisted **locally** per browser in `localStorage` rather than added to `system_stats`. If you later want cross-device cloud sync for `realtimeUpdateUnits`, approve adding `'realtimeUpdateUnits'` to `isValidDailyQuotaStat()` and deploying rules.
2. **Legacy `mediaAssets` base64 docs:** Existing Firestore `mediaAssets` docs were **not** deleted or migrated automatically to prevent data loss. New Certificate/Licence PDFs already upload to Cloudinary. Moving remaining inline base64 images from `mediaAssets` / `workspaceModules` to Cloudinary requires a verified migration pass first.
3. **`server.ts` `verifyStaffRequest()` REST read:** Left untouched to avoid any risk of caching stale revoked staff roles; transparently disclosed as unmeasured server-side read in the Usage Dashboard.
