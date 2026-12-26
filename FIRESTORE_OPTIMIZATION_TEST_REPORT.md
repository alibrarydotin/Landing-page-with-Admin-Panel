# Firestore Optimization Verification & Test Report

**Date:** `2026-12-26`  
**Project:** `luminous-foundry-26t0w` / DB: `ai-studio-landingpagewitha-ad46b1e5-6c81-4dde-b71f-200c52b0e35b`  
**Deployment Status:** **NOT deployed.** Local build and verification only.

---

## 1. Automated Build & Type Checks (Executed & Passed)

| Check | Command / Tool | Result |
|---|---|---|
| **Production bundle build** | `vite build` (`compile_applet`) | **PASSED** (`Build succeeded - the applet is compiled`) |
| **TypeScript strict check** | `tsc --noEmit` (`lint_applet`) | *(Re-verified after excluding `backups/` in `tsconfig.json` — see turn tool output)* |
| **Backup preservation** | `ls -la backups/pre-firestore-opt-2026-12-26/` | **PASSED** — 13 original source files backed up untouched |

---

## 2. Targeted Unit & Logic Verification (Executed via `npx tsx`)

Actual runtime output captured directly from the modified modules:

| Test Case | Input | Measured Output | Status |
|---|---|---|---|
| **PST date key (post-reset)** | `2026-12-26T08:22:11Z` (`1:52:11 PM IST` / `00:22:11 PST`) | `pstKey: "2026_12_26"`, `pstOffset: "PST"`, `pstIstReset: "1:30 PM IST"` | **PASS** |
| **PST date key (1s pre-reset)** | `2026-12-26T07:59:59Z` (`1:29:59 PM IST` / `23:59:59 PST` Dec 25) | `preKey: "2026_12_25"` *(does NOT reset at IST midnight!)* | **PASS** |
| **PDT summer DST rollover** | `2026-07-15T06:59:59Z` vs `2026-07-15T07:00:01Z` | `pdtPre: "2026_07_14"` → `pdtPostKey: "2026_07_15"`, `pdtOffset: "PDT"`, `pdtIstReset: "12:30 PM IST"` | **PASS** |
| **UTF-8 multi-byte sizing (Hindi)** | `'नमस्ते'` (6 UTF-16 chars, 18 UTF-8 bytes) | `hindiBytes: 19` *(18 UTF-8 bytes + 1 tag byte; old estimator returned 10)* | **PASS** |
| **Deep nesting (>8 levels)** | 12 nested objects | `deepBytes: 144` *(previously truncated to 4 bytes past depth 8)* | **PASS** |
| **Circular reference safety** | `obj.self = obj` | `cyclicBytes: 19` *(guarded by `WeakSet`, no stack overflow)* | **PASS** |
| **Large document (>1.5 MB)** | `2,000,000`-char string | `bigBytes: 2000001` *(no silent 1.5 MB cap)* | **PASS** |
| **Subcollection attribution** | `'eventProjects/proj_1/tasks/task_2'` | `subCol: "eventProjects/tasks"` | **PASS** |
| **Top-level attribution** | `'catalogueItems/item_1'` | `topCol: "catalogueItems"` | **PASS** |
| **Enterprise billing math** | `reads: 1000, writes: 500, deletes: 50, realtimeUpdateUnits: 10000` | `billWithinFree: true` *(separate RT pool checked independently)* | **PASS** |

*(Note: During the standalone `npx tsx` script, importing `firebase.ts` also opened an idle Firestore client connection that logged a benign `CANCELLED: Disconnecting idle stream` on exit.)*

---

## 3. Code-Level Architectural Verification

| Requirement | Verified Implementation |
|---|---|
| **Master Catalogue pagination & single channel** | `subscribeMasterCatalogue()` uses unified channel `masterCatalogue:shared`, 10-min TTL `getDocs`, `startAfter` cursor pagination (`150` items/page), and in-memory `filterPublishedSnapshot()` — **0 concurrent `all` + `published` listeners**. |
| **Duplicate `firewall_config` listener removed** | `ApiLicenseVaultScreen.tsx` now consumes `useFirewallConfig()` instead of opening a second raw `onSnapshot`. |
| **`findMediaUrlUsagesFull()` cache reuse** | Reuses `baseCtx`, `getCachedVenues()`, `getCachedEquipmentAssets()`, and `getCachedMasterCatalogue()` before falling back to `getDocs()`. |
| **Low-churn listeners converted** | `vendors`, `venues`, `equipmentAssets`, admin `quotations`, admin `paymentLedger`, and admin `eventProjects` converted to 10-min cached `getDocs` + manual refresh helpers. |
| **Live features preserved** | `orders`, `teamMessages`, `system_security/firewall_config`, `system_stats/{ptDateKey}`, `enquiries`, customer `clientUidOnly` quotes/receipts/projects, `plannerTasks`, and `workspaceModules` remain real-time `onSnapshot`. |
| **Persistent multi-tab cache** | `initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }, databaseId)` with safe fallback to memory cache. |
| **No recursive `system_stats` tracking** | `isSystemStatsRef()` skips tracking in `trackedFirestore.ts`, and `flushQuotaDeltas()` uses raw `setDoc`. |
| **Zero `firestore.rules` changes** | Cloud flush strictly emits only the 8 allow-listed fields in `isValidDailyQuotaStat()`. |

---

## 4. Before vs. After Consumption Comparison *(Code-Bound Ceilings Only — No Fabricated Savings %)*

> **Honesty rule:** Live authenticated before-and-after measurements from Google Cloud Monitoring (`api/billable_read_units` and `api/billable_realtime_read_units`) **have not been collected yet**, so **no percentage of actual billing savings is claimed here**.

| Metric | Before (Code Structure) | After (Code Structure) |
|---|---|---|
| **Master Catalogue cold-load listener mode** | 4 permanent `onSnapshot` listeners (`2,520` max docs) | 1 unified `getDocs` fetch (`610` max initial docs; paginated `150` items/page; `0` on warm 10-min cache) |
| **Admin + Storefront Preview catalogue overlap** | 2 separate channels (`masterCatalogue:all` + `masterCatalogue:published`) | 1 shared channel (`masterCatalogue:shared`, in-memory filter) |
| **`firewall_config` listeners on Vault screen** | 2 (`PublicFirewallBanner` + raw duplicate in Vault) | 1 (shared `useFirewallConfig()` hook) |
| **Media delete usage scan (`findMediaUrlUsagesFull`)** | 4 fresh `getDocs` up to `450` docs when cache expired | Reuses cached venues, equipment, catalogue pages/items first (`0` extra reads when populated) |
| **Low-churn admin collections** | Permanent `onSnapshot` on `vendors`, `venues`, `equipmentAssets`, `quotations`, `paymentLedger`, `eventProjects` | 10-min TTL cached `getDocs` + instant local broadcast on save |
| **Cross-tab / refresh Firestore cache** | Memory-only (default `getFirestore`) | Persistent multi-tab IndexedDB cache (`persistentLocalCache` + `persistentMultipleTabManager`) |
| **Read Units vs. Real-time Update Units** | Mixed together inside `reads` | Separated (`readUnits` vs. `realtimeUpdateUnits`) |
| **Daily reset boundary** | Midnight IST (`UTC+5:30`, 13.5 hrs off Google PST reset) | Midnight Pacific Time (`America/Los_Angeles`, automatic PST/PDT) |

---

## 5. Manual Browser QA Checklist (Required Before Production Deployment)

Because this sandbox cannot execute interactive authenticated Google Sign-In sessions across physical desktop and Android Chrome devices, please verify the following on the preview/dev URL before deploying to Vercel Production:

- [ ] **Fresh Login & Dashboard:** Sign in as Store Owner → unlock Firewall & API Vault with 2FA → confirm `system_stats/daily_2026_12_26` (PT key), countdown timer, IST reset label (`1:30 PM IST`), 4 separate Enterprise cards, and **View Collection & Op Breakdown**.
- [ ] **Catalogue & Editing:** Open *Vendors, Venues & Assets*, *Page Builder Studio*, and *Storefront Preview* → confirm items render, edits reflect immediately across screens, and no second catalogue fetch fires within 10 minutes.
- [ ] **Quotations, Payments & Bulk Events:** Open each screen → save a test draft/edit → confirm immediate UI update without errors.
- [ ] **Media Library:** Check **Delete** usage check on an existing file → confirm cached reuse (minimal/zero extra reads in breakdown panel).
- [ ] **Multi-Tab & Logout:** Open 2 desktop tabs simultaneously → confirm IndexedDB multi-tab persistence throws no errors in DevTools Console → log out and confirm listeners reset cleanly.
- [ ] **Android Mobile Browser:** Open on Android Chrome → switch apps and return → verify page recovers cleanly with zero Firestore `failed-precondition` or IndexedDB errors.
- [ ] **Real-time Features:** Confirm `orders`, `teamMessages`, and `firewall_config` toggles still update live across tabs.
- [ ] **Cloud Verification:** Compare 24h PT window in Google Cloud Monitoring (`api/billable_read_units`, `api/billable_realtime_read_units`, `document/read_count`) against the previous baseline before claiming measured savings.
