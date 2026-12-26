# FIRESTORE FIX IMPLEMENTATION REPORT (D-01 through D-13)

**Project:** One More Scoop Admin Panel (`luminous-foundry-26t0w`)  
**Database ID:** `ai-studio-landingpagewitha-ad46b1e5-6c81-4dde-b71f-200c52b0e35b`  
**Implementation Date:** 2026-12-26 (PT)  
**Backup Location:** `backups/pre-qa-fixes-20261226_085317/` (11 original files preserved intact)  
**Rules / Billing / Deployment Status:** `firestore.rules`, `firestore.indexes.json`, database edition, billing settings, and production deployments were **NOT** modified.

---

## Defect Resolution Summary

| ID | Severity | Status | Root Cause | Modified File(s) | Fix Implemented | Verification |
|---|---|---|---|---|---|---|
| **D-01** | Critical | **Fixed** | `loadMoreCatalogueItems()` and all `refresh*()` helpers had zero UI callers; items #151+ were unreachable and converted modules had no manual Refresh control. | `PageBuilderStudioScreen.tsx`, `StorefrontPreviewScreen.tsx`, `VendorsVenuesScreen.tsx`, `QuotationsPaymentsScreen.tsx`, `BulkEventsScreen.tsx`, `masterCatalogueService.ts` | Added `loadAllCatalogueItems()` helper; wired `Refresh` buttons across Page Builder, Vendors & Venues, Quotations & Payments, and Event Projects; wired `"Load Next 150"` / `"Load All Remaining"` in Admin and `"Load More"` / `"Show All"` on Storefront Hub & Custom Pages. | Build ✅ · TS ✅ · `grep` UI caller check ✅ |
| **D-02** | Critical | **Fixed** | `catalogueItems` queried `limit(150)` with no `orderBy`, relying on document-ID order and sorting client-side. | `src/services/masterCatalogueService.ts` | Added `buildCatalogueItemsQuery()` enforcing `orderBy('sortOrder', 'asc'), orderBy(documentId(), 'asc')` before `limit(150)` / `startAfter(cursor)`, plus deterministic tie-break sorting `compareBySortOrderThenId`. Added graceful `failed-precondition` fallback if the composite index is not yet deployed. | Build ✅ · TS ✅ · 340-item pagination test ✅ |
| **D-03** | High | **Fixed** | `inFlightCatalogueFetch` did not track request scope; a Storefront (`publishedOnly`) request in flight could return published-only results to an Admin (`all`) caller. | `src/services/masterCatalogueService.ts` | Added `inFlightCatalogueScope` and monotonic `catalogueFetchGeneration`. In-flight reuse is allowed **only** when the in-flight scope strictly covers the caller's scope. Older lower-scope responses are discarded if superseded by `'all'` or sign-out. | Build ✅ · TS ✅ · Code path verified ✅ |
| **D-04** | High | **Fixed** | `vendorVenueService.ts`, `quotationPaymentService.ts`, and `eventManagementService.ts` never listened for `oms-before-signout`; `masterCatalogueService.ts` did not clear cached drafts from `localStorage`. | `vendorVenueService.ts`, `quotationPaymentService.ts`, `eventManagementService.ts`, `masterCatalogueService.ts` | Bound `oms-before-signout` in all 4 services to reset TTL timestamps, clear in-memory caches, reset hydration flags, and remove cached `localStorage` keys (including `oms_event_project_sub_*` and `LS_KEY` drafts). | Build ✅ · TS ✅ · `grep` listener check ✅ |
| **D-04b** | High | **Fixed** | `deleteVendorProfile()` only updated `localStorage`, leaving `inMemoryVendorCache`, listeners, and `vendors:all` hub stale. | `src/services/vendorVenueService.ts` | Added `notifyVendorListeners(rows, broadcast)` updating memory cache, `localStorage`, `updateSharedChannelValue('vendors:all', ...)`, and cross-tab broadcast; wired into `deleteVendorProfile()`, `saveVendorProfile()`, and `refreshVendors()`. | Build ✅ · TS ✅ · Code path verified ✅ |
| **D-05** | Medium | **Fixed** | Converted 10-min `getDocs` caches had no cross-tab invalidation between sibling browser tabs. | `src/utils/cacheSync.ts` (new), `masterCatalogueService.ts`, `vendorVenueService.ts`, `quotationPaymentService.ts`, `eventManagementService.ts` | Created zero-read `cacheSync.ts` (`BroadcastChannel` + `localStorage` `storage` event fallback, ignores self-sender). Broadcast on saves/deletes; active sibling tabs invalidate TTL and re-fetch cleanly; idle tabs skip unnecessary network reads. | Build ✅ · TS ✅ · `grep` broadcast check ✅ |
| **D-06** | Medium | **Fixed** | `oms_enterprise_quota_breakdown_v1` was loaded once per tab and overwritten in full, causing last-writer-wins loss across 2+ tabs. | `src/utils/firebaseQuotaTracker.ts`, `src/utils/cacheSync.ts` | Switched to per-tab `pendingLocalDeltas` with atomic read-merge-write against latest `localStorage` on flush + `BroadcastChannel('quotaBreakdown')` sync so sibling tabs merge counters instead of overwriting each other. | Build ✅ · TS ✅ · Merge logic assertion ✅ |
| **D-07** | Medium | **Fixed** | Empty Firestore query results skipped cache updates and resurrected deleted/seed items. | `masterCatalogueService.ts`, `vendorVenueService.ts`, `quotationPaymentService.ts`, `eventManagementService.ts` | Authoritative empty cloud responses now overwrite caches with `[]` (preserving only genuinely unsynced `pendingEquipmentIds` on equipment). Live client `onSnapshot` listeners emit empty arrays when `!snap.metadata.fromCache`. | Build ✅ · TS ✅ · Code path verified ✅ |
| **D-08** | Medium | **Fixed** | `Math.max(dailyStats.reads, localBreakdown.readUnits)` silently blended legacy IST pre-cutover `2026_12_26` reads with browser-local totals. | `src/screens/ApiLicenseVaultScreen.tsx` | Displayed cloud aggregate `system_stats` (`dailyStats.*`) as primary with explicit `This browser: X` subtitle (falling back to local only when cloud is 0/offline), and flagged `2026_12_26` as an IST transition day. | Build ✅ · TS ✅ |
| **D-09** | Medium | **Fixed** | `realtimeUpdateUnits` are browser-local (rules-safe, not flushed to `system_stats`) without clear labeling. | `src/utils/firebaseQuotaTracker.ts`, `src/screens/ApiLicenseVaultScreen.tsx` | Added `FIREBASE_BILLING_MODEL_META.realtimeTrackingScope = 'browser_local'` and explicitly titled the dashboard card `Est. Real-time Update Units (This Browser)` with clear explanation. | Build ✅ · TS ✅ · Assertion passed ✅ |
| **D-10** | Low | **Fixed** | `flushQuotaDeltas()` stamped pending deltas with flush-time `getTodayDateKey()`, allowing up to 30s spillover across midnight PT. | `src/utils/firebaseQuotaTracker.ts` | Replaced flat `pending` with `pendingByDateKey` bucketed by `getTodayDateKey()` at operation time; `flushQuotaDeltas()` flushes and re-queues each bucket under its exact original PT `dateKey`. | Build ✅ · TS ✅ · Midnight boundary test ✅ |
| **D-11** | Low | **Fixed** | Warning banner hardcoded `1:30 PM IST` instead of dynamic PDT/PST label. | `src/screens/ApiLicenseVaultScreen.tsx` | Replaced hardcoded text with `ptReset.istResetTimeLabel` (`1:30 PM IST` PST / `12:30 PM IST` PDT). | Build ✅ · TS ✅ · PST/PDT assertion ✅ |
| **D-12** | Low | **Fixed** | Duplicate subscriber notifications (`updateSharedChannelValue` + `*Listeners.forEach`) and raw `readLocalCache()` mutation reads in catalogue service. | `src/services/masterCatalogueService.ts`, `src/services/vendorVenueService.ts` | Removed duplicate `*Listeners` registrations for admin shared channels (single dispatch via hub). Switched all catalogue mutations to `getWorkingSnapshot()` (`cachedCatalogueMemory ?? readLocalCache()`). | Build ✅ · TS ✅ · `grep` check ✅ |
| **D-13** | Low | **Fixed** | Every catalogue edit performed an extra `getDoc` solely to preserve `createdByUid`/`createdAt`. | `src/services/masterCatalogueService.ts` | When an edited page/category/subcategory/item already exists in local cache with `createdByUid`, saves use `setDoc(..., { merge: true })` directly, saving 1 Read Unit per edit while preserving metadata. | Build ✅ · TS ✅ |

---

## Optional Future Firestore Index Recommendation (Not Modified Automatically)

Because `firestore.indexes.json` was kept untouched per instructions, Storefront's `publishedOnly` query (`where('status', '==', 'published') + orderBy('sortOrder', 'asc') + orderBy(__name__, 'asc')`) includes a graceful `failed-precondition` fallback. For optimal deterministic server-side ordering on Storefront when you approve index deployment, add:

```json
{
  "collectionGroup": "catalogueItems",
  "queryScope": "COLLECTION",
  "fields": [
    { "fieldPath": "status", "order": "ASCENDING" },
    { "fieldPath": "sortOrder", "order": "ASCENDING" }
  ]
}
```

---

## Deployment Readiness Note

All **13 code-level defects (D-01 through D-13)** are fixed locally and verified by TypeScript, Vite production build, and automated assertions. **NO-GO remains in effect** until you complete interactive live testing on **Desktop Chrome**, **Android Chrome**, **multi-tab**, and **Google Cloud Monitoring before/after metrics** (no deployment, GitHub push, or rules change was performed).
