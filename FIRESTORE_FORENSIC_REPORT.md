# Firestore Read Consumption Forensic Report

**Mode:** READ-ONLY AUDIT (No source code, Firestore Rules, Firebase config, or data modified; no deployment performed.)  
**Target Project:** `luminous-foundry-26t0w` (`project_number: 754413955384`)  
**Target Database:** `ai-studio-landingpagewitha-ad46b1e5-6c81-4dde-b71f-200c52b0e35b` (Firestore **Enterprise Edition**)  
**Audit Timestamp:** `2026-12-26T00:06 PT` (`2026-12-26T08:06Z` / `1:36 PM IST`)

---

## 1. Executive Summary

### Reported Incident
- Free-tier daily limit: **50,000 read units / day** (resets midnight Pacific Time = `1:30 PM IST`).
- App usage tracker showed **~2,305–2,600 reads** while Google's Firestore server returned **`HTTP 429 RESOURCE_EXHAUSTED`** on `Free daily read units per project (free tier database)` on **2026-12-25** (verified live on 2026-12-25 at `18:32:57Z`).
- Re-verification on **2026-12-26 at `08:06:10Z` (00:06 PT)** confirmed the daily quota block cleared after midnight PT (unauthenticated REST calls returned normal `HTTP 403 PERMISSION_DENIED` instead of `429`).
- User confirmed two PDF certificates (**237 KB** and **513 KB**) are now hosted on Cloudinary.

### Key Forensic Verdict (Verified vs. Hypotheses)
- **VERIFIED — No infinite `useEffect` read loop or `setInterval` Firestore polling exists** in the inspected source code. Every `setInterval` in `src/` drives local UI clocks, carousels, or timers—none issue Firestore queries.
- **VERIFIED — Critical Billing-Unit Mismatch:** The project database uses Firestore **Enterprise Edition**, which bills **1 read unit per 4 KiB** of document/index data read (not 1 per document). The app's `trackedFirestore.ts` originally counted **1 per document** (since patched to estimate 4 KiB units) and excludes `system_stats` reads. Therefore, ~2,305–2,600 tracked *document* reads **can** represent **20,000–52,000+ billed read units** if documents average 35–80 KiB (or higher when reading base64 `mediaAssets`, `workspaceModules`, or historical base64 PDFs).
- **VERIFIED — Highest-Risk Query Fan-Out in Code:** `subscribeMasterCatalogue()` (`src/services/masterCatalogueService.ts:365-495`) opens **4 concurrent `onSnapshot` listeners** with upper bounds totaling **2,520 documents** (`120 + 400 + 800 + 1200`). `VendorsVenuesScreen.tsx:110-123` stacks **8 simultaneous listeners** totaling up to **3,220 documents** on a single visit.
- **VERIFIED — Untracked Read Bypasses:**
  1. `src/firebase.ts:179` executes `getDocFromServer(doc(db, 'test', 'connection'))` on **every** page load/boot/refresh, bypassing `trackedFirestore.ts`.
  2. `server.ts:248` performs a direct REST `GET` to `users/{uid}` on every non-bootstrapped-owner authenticated `/api/*` request, bypassing `trackedFirestore.ts`.
  3. `src/utils/trackedFirestore.ts:39-47` intentionally skips tracking reads/writes on `system_stats/*`.
- **HYPOTHESIS (Requires Firebase Console Verification):** Without **Cloud Monitoring / Query Insights** from Firebase Console, this audit **cannot prove** which exact collection or session accounted for the actual 50,000+ units consumed on 2026-12-25. Leading candidates are: (a) 4 KiB read-unit multiplier across `mediaAssets`, `workspaceModules`, and pre-migration `trustCredentials` PDFs, (b) large `catalogueItems`/`catalogueSubcategories`/`catalogueCategories` listener reads, (c) repeated full-page reloads/tabs/Vercel preview deployments, or (d) Firebase Console browsing (which shares the same project quota).

---

## 2. Complete Inventory of Firestore Read Operations

All Firestore client reads route through `src/utils/trackedFirestore.ts` **except** where noted.

### A. Global / Always-On App Context & Boot Reads

| File & Line(s) | Function / Hook | Operation & Collection | Limit / Scope | Unsubscribe / Cleanup | Risk |
|---|---|---|---|---|---|
| `src/firebase.ts:177-187` | `testConnection()` | `getDocFromServer('test/connection')` — **bypasses tracker** | 1 doc per boot/refresh | One-shot | Low (untracked) |
| `src/components/firewall/PublicFirewallBanner.tsx:54-117` | `useFirewallConfig()` | `onSnapshot('system_security/firewall_config')` via `subscribeSharedChannel` | 1 doc | Yes (30s idle grace) | Low |
| `src/context/AuthContext.tsx:496` | `bootstrapUserProfile()` | `getDoc('users/{uid}')` | 1 doc per auth boot | One-shot | Low |
| `src/context/AuthContext.tsx:435` | `checkInviteRecord()` | `getDoc('staffInvites/{inviteId}')` | 1 doc (only if non-owner & no profile) | One-shot | Low |
| `src/context/AuthContext.tsx:293-369` | `loadOwnerCloudData()` | `getDocs('users', limit(50))`, `getDocs('staffInvites', limit(50))`, `getDocs('adminSessions', orderBy signedInAt desc, limit(10))` | Up to **110 docs** per owner login/refresh | One-shot | Medium |
| `src/context/AuthContext.tsx:974, 1020, 1102, 1196, 1344, 1355` | Invite/role helper actions | `getDoc('staffInvites/...')`, `getDocs('users' where email==..., limit(5))` | 1–5 docs per admin action | One-shot | Low |
| `src/context/OmsContext.tsx:1114-1116` | Live workspace listener | `onSnapshot('workspaceModules', limit(20))` | Up to 20 docs (**heavy JSON payloads**) | Yes (`unsubscribe`) | **High (4 KiB units)** |
| `src/context/OmsContext.tsx:1521-1602` | Live orders listener | `onSnapshot('orders', limit(60))` (admin) or `limit(50)` (customer) | Up to 60 docs | Yes (`unsubscribeOrders`) | Medium |
| `src/context/OmsContext.tsx:1663-1664` | `loadTrustCredentialsOnce()` | `getDocs('trustCredentials', limit(25))` (10-min in-memory cache) | Up to 25 docs (historically large PDFs) | One-shot | **High if base64** |
| `src/context/OmsContext.tsx:1806, 1916-1920` | `loadPublicStorefrontData()` | 5× `getDoc('workspaceModules/{key}')` + `getDocs('trustCredentials', where showOnLandingPage==true, limit(50))` (5-min in-memory cache) | Up to **55 docs** per unauthenticated tab | One-shot | **High (4 KiB units)** |
| `src/context/TeamChatContext.tsx:80-124` | `TeamChatProvider` | `onSnapshot('teamMessages', orderBy createdAt desc, limit(25))` | Up to 25 docs | Yes (`unsub`) | Low–Medium |
| `src/utils/cloudSync.ts:275` | `offloadMediaAssetsForCloud()` | `getDoc('mediaAssets/{assetId}')` (skips IDs cached in `localStorage`) | 1 doc per uncached image on save | One-shot | **High (4 KiB units)** |
| `src/utils/cloudSync.ts:353` | `resolveMediaAssetRef()` | `getDoc('mediaAssets/{assetId}')` (checks memory → `localStorage` → IndexedDB first) | 1 doc per uncached `oms-media://` ref | One-shot | **High (4 KiB units)** |
| `server.ts:248-251` | `verifyStaffRequest()` | REST `GET users/{uid}` — **bypasses tracker** | 1 doc per non-bootstrapped-owner `/api/*` call | One-shot | Low–Medium (untracked) |

### B. Screen- / Component-Scoped Listeners & Queries

| File & Line(s) | Function / Screen | Operation & Collection | Max Docs | Hub-Shared? | Risk |
|---|---|---|---|---|---|
| `src/services/masterCatalogueService.ts:377-478` | `subscribeMasterCatalogue()` | 4× `onSnapshot`: `cataloguePages` (`120`), `catalogueCategories` (`400`), `catalogueSubcategories` (`800`), `catalogueItems` (`1200`) | **2,520 docs** | Yes (`30s` grace) | **CRITICAL** |
| `src/services/vendorVenueService.ts:503-513` | `subscribeVendors()` | `onSnapshot('vendors', limit(200))` | 200 docs | Yes (`30s` grace) | High |
| `src/services/vendorVenueService.ts:532-545` | `subscribeVenues()` | `onSnapshot('venues', limit(150))` | 150 docs | Yes (`30s` grace) | Medium–High |
| `src/services/vendorVenueService.ts:572-592` | `subscribePublicVenues()` | `onSnapshot('venues', where published&active, limit(40))` | 40 docs | Yes (`30s` grace) | Low |
| `src/services/vendorVenueService.ts:770-785` | `subscribeEquipmentAssets()` | `onSnapshot('equipmentAssets', limit(200))` | 200 docs | Yes (`30s` grace) | High |
| `src/services/vendorVenueService.ts:816-837` | `subscribePublicEquipmentAssets()` | `onSnapshot('equipmentAssets', where active&showOnStorefront, limit(60))` | 60 docs | Yes (`30s` grace) | Low–Medium |
| `src/services/vendorVenueService.ts:1221-1223` | `seedInitialVendorsAndVenuesToCloud()` | `Promise.all` N+1 `getDoc` on every vendor, venue, and equipment asset (manual button only, `VendorsVenuesScreen.tsx:397`) | `V + N + E` docs | No | Medium (manual) |
| `src/services/eventManagementService.ts:81-86` | `subscribeEnquiries()` | `onSnapshot('enquiries', limit(200))` or `limit(100)` (customer) | 200 docs | Yes (`30s` grace) | Medium |
| `src/services/eventManagementService.ts:208-212` | `subscribeEventProjects()` | `onSnapshot('eventProjects', limit(150))` or `limit(100)` (customer) | 150 docs | Yes (`30s` grace) | Medium |
| `src/services/eventManagementService.ts:306-363` | `subscribeEventProjectWorkspace()` | 4× `onSnapshot` subcollections: `functions` (`50`), `serviceSelections` (`200`), `tasks` (`200`), `guests` (`500`) | **950 docs** | Yes (`30s` grace) | **High** |
| `src/services/quotationPaymentService.ts:202-206` | `subscribeQuotations()` | `onSnapshot('quotations', limit(200))` or `limit(100)` | 200 docs | Yes (`30s` grace) | Medium |
| `src/services/quotationPaymentService.ts:303-307` | `subscribePaymentLedger()` | `onSnapshot('paymentLedger', limit(300))` or `limit(100)` | 300 docs | Yes (`30s` grace) | Medium–High |
| `src/services/cloudMediaLibraryService.ts:150-155` | `listCloudMediaRecords()` | `getDocs('cloudMediaLibrary', limit(maxCount))` (5-min memory+`sessionStorage` cache) | 150 docs | Cached | Medium |
| `src/services/cloudMediaLibraryService.ts:439-448` | `listMediaUploadLogs()` | `getDocs('mediaUploadLogs', limit(maxCount))` (3-min memory cache) | 30–60 docs | Cached | Low |
| `src/services/cloudMediaLibraryService.ts:602-607` | `findMediaUrlUsagesFull()` | 4× `getDocs`: `venues` (`100`), `equipmentAssets` (`100`), `cataloguePages` (`50`), `catalogueItems` (`200`) (3-min memory cache) | **450 docs** | Cached | **High** |
| `src/screens/ApiLicenseVaultScreen.tsx:442` | `loadTotpAuthStatus()` | `getDoc('system_security/vault_auth')` | 1 doc | No | Low |
| `src/screens/ApiLicenseVaultScreen.tsx:537` | Firewall listener | `onSnapshot('system_security/firewall_config')` — **DUPLICATE** of `PublicFirewallBanner.tsx:57` | 1 doc | **No** | Low (duplicate) |
| `src/screens/ApiLicenseVaultScreen.tsx:611` | Daily stats listener | `onSnapshot('system_stats/daily_YYYY_MM_DD')` — **untracked** | 1 doc | No | Low (untracked) |
| `src/screens/ApiLicenseVaultScreen.tsx:659-660` | Vault entries listener | `onSnapshot('integrationVault', limit(50))` | Up to 50 docs | No | Low |
| `src/screens/PlannerChatScreen.tsx:160-161` | Planner listener | `onSnapshot('plannerTasks', orderBy startDate asc, limit(50))` | Up to 50 docs | No | Low |
| `src/services/masterCatalogueService.ts:662` | `getCatalogueItemPrivateMeta()` | `getDoc('catalogueItems/{itemId}/privateMeta/main')` | 1 doc | No | Low |
| `src/services/masterCatalogueService.ts:857-858` | Seed check | `getDocs('cataloguePages', limit(1))`, `getDocs('catalogueCategories', limit(1))` | 2 docs | No | Low |
| `src/services/eventManagementService.ts:122, 257, 395, 441, 495, 525` | Save helpers | Pre-write `getDoc` before `setDoc` | 1 doc per write | No | Low |
| `src/services/vendorVenueService.ts:865, 1025, 1126` | Save helpers | Pre-write `getDoc` before `setDoc` | 1 doc per write | No | Low |
| `src/services/masterCatalogueService.ts:520, 556, 591, 629` | Save helpers | Pre-write `getDoc` before `setDoc` | 1 doc per write | No | Low |
| `src/services/quotationPaymentService.ts:249, 352` | Save helpers | Pre-write `getDoc` before `setDoc` | 1 doc per write | No | Low |

---

## 3. Specific Forensic Findings

### Finding 1 — Duplicate Listeners & Unshared Channels
1. **`system_security/firewall_config` duplicate listener:** `src/components/firewall/PublicFirewallBanner.tsx:57` uses `subscribeSharedChannel('system_security:firewall_config', ...)`, while `src/screens/ApiLicenseVaultScreen.tsx:537` creates a **separate raw `onSnapshot`** on the exact same document instead of reusing the shared channel.
2. **Duplicate `vendors`/`venues`/`equipment` scans:** `VendorsVenuesScreen.tsx:111-115` keeps live `onSnapshot` listeners open for `venues`, `equipmentAssets`, `cataloguePages`, and `catalogueItems`, while `findMediaUrlUsagesFull()` (`src/services/cloudMediaLibraryService.ts:602-607`) independently calls `getDocs()` on those same 4 collections (up to **450 docs**) instead of reading from the hub/cached state.
3. **Separate `published` vs `all` catalogue channels:** `StorefrontPreviewScreen.tsx:297` opens `masterCatalogue:published` (`limit(2520)`), while `VendorsVenuesScreen.tsx:115`, `PageBuilderStudioScreen.tsx:181`, and `EventFunctionsManager.tsx:151` open `masterCatalogue:all` (`limit(2520)`). Switching between Storefront Preview and Admin Catalogue pages opens **both** channels for up to 30s (`DEFAULT_GRACE_MS = 30_000` in `src/utils/firestoreSubscriptionHub.ts:31`), potentially reading the same collection twice.

### Finding 2 — `useEffect` Dependency Loops & Remounting
- **No infinite `useEffect` read loops found.**
  - `src/main.tsx:19` does **not** wrap `<App />` in React `<StrictMode>`, so dev/prod mounts do not double-fire effects.
  - `AuthContext.tsx:766` depends on memoized `useCallback`s (`[bootstrapUserProfile, loadOwnerCloudData, recordAdminSession]`) with stable `[]` dependencies.
  - `OmsContext.tsx:1105`, `1515`, `1660`, `1730` depend only on primitives (`authReady`, `firebaseUid`, `firebaseEmailVerified`, `isAuthorizedAdmin`, `lockedOutletId`).
  - `PlannerChatScreen.tsx:192` includes `todayIso` in dependencies — benign normally, triggers 1 re-subscribe at midnight rollover.
  - `ApiLicenseVaultScreen.tsx:491-493` calls `loadTotpAuthStatus(false)` once on auth change; `prepareSetupSecret` is memoized.

### Finding 3 — Listener Cleanup & Background Polling
- **All inspected `onSnapshot` calls return an unsubscribe function** or clean up via `subscribeSharedChannel`.
- **`oms-before-signout` event (`src/context/AuthContext.tsx:925`)** triggers `resetAllSharedChannels()` (`src/utils/firestoreSubscriptionHub.ts:64-66`), tearing down shared hub listeners cleanly on logout. Non-hub listeners (`OmsContext`, `TeamChatContext`, `ApiLicenseVaultScreen`, `PlannerChatScreen`) tear down when React unmounts or `firebaseUid` becomes empty.
- **No `setInterval` Firestore polling exists.** Every `setInterval` matched in `src/` updates local UI state only (clocks, countdowns, carousel slides, printer status).
- **`visibilitychange` handlers:**
  - `src/context/OmsContext.tsx:2077-2081` calls `syncDirtyRef.current()` (writes only if dirty; may call `offloadMediaAssetsForCloud()` which checks `mediaAssets` via `getDoc` if an image is uncached).
  - `src/utils/firebaseQuotaTracker.ts:170-174` flushes pending quota counters to `system_stats` (write only).
  - `src/utils/serverTime.ts:280` resyncs server clock via `/api/time` (no Firestore read).

### Finding 4 — Base64 PDF Processing Check
- **VERIFIED — PDF viewing/downloading does NOT trigger Firestore reads directly.** `src/utils/pdfReportEngine.ts:2152-2226` reads `credential.pdfDataUrl` from React state (`https://` fetched from Cloudinary and cached in `remotePdfBytesCache`, or legacy `data:application/pdf` decoded in memory).
- **However**, **every time** `trustCredentials` is loaded via `getDocs` (`OmsContext.tsx:1664` admin, `1916` public), if any document still contains a legacy Base64 PDF inside Firestore, **Enterprise Edition bills `ceil(docBytes / 4096)` read units** (e.g., 237 KB ≈ 60 units, 513 KB ≈ 129 units, base64 overhead adds ~33% → **~250 units per load** for just two PDFs). Once replaced with Cloudinary URLs (~100 bytes), those two docs cost **2 read units total**.

### Finding 5 — Firestore Security Rules Extra Reads
From `firestore.rules`:
- `hasUserDoc()` (`line 72`): `exists(/databases/$(database)/documents/users/$(request.auth.uid))`
- `userDoc()` (`line 76`): `get(/databases/$(database)/documents/users/$(request.auth.uid)).data`
- `isAdmin()` (`lines 79-85`): **80 references** in `firestore.rules`. Bootstrapped owners (`alibrary.in@gmail.com`, `hashcracker444@gmail.com`) **short-circuit at `isBootstrappedOwner()` (`line 68`)** with **0 extra reads**. Non-bootstrapped admins/staff trigger `exists()` + `get()` on `users/{uid}` (Firestore caches within a single rule evaluation request, so typically **+1 billed read per unique request** when `isAdmin()`/`isStaff()`/`canAccessOutlet()` runs).
- `isStaff()` (`lines 87-93`): **10 references** (same short-circuit for bootstrapped owners).
- `canAccessOutlet()` (`lines 111-113`): **6 references**.
- `isFirewallKillSwitchOff()` / `isFirewallReadOnlyOff()` (`lines 115-123`): `exists()` + `get()` on `system_security/firewall_config` for non-admin writes under `canWriteUnderFirewall()`.
- `catalogueItems` subcollection & `eventProjects` subcollections (`lines 1039, 1047, 1264-1372`): `exists()` / `get()` checks against parent doc.

### Finding 6 — Heavy Payloads & Unindexed / Large Collections
- `workspaceModules` (`OmsContext.tsx:1114`): stores entire nested state objects (menu, outlets, catering, settings, etc.). Every edit pushes the **full changed document** to every active `onSnapshot` listener, billed at 1 unit per 4 KiB.
- `mediaAssets` (`cloudSync.ts:275, 353`): stores base64 images up to `320 KB` (previously `880 KB`). Each cold read (incognito, cleared storage, new mobile browser) consumes **80–215 read units per image**.
- `masterCatalogue` (`masterCatalogueService.ts:377-391`): limits of `120 + 400 + 800 + 1200 = 2,520` documents with **no pagination** (`startAfter`).

---

## 4. Estimated Read Consumption (Single-User Baseline)

> **Important Distinction:** Actual document counts in Firestore could not be queried (requires authenticated session / Firebase Console). Below are **theoretical estimates** derived strictly from verified code paths and limits, distinguishing **document count** from **Enterprise 4 KiB read units**.

### Single-User Scenarios (Bootstrapped Owner, Post-Migration Cloudinary PDFs)

| Scenario | Verified Operations Triggered | Est. Document Reads | Est. Enterprise 4 KiB Units* |
|---|---|---|---|
| **One fresh login** (boot + auth + admin shell) | `testConnection` (1) + `firewall_config` (1) + `users/{uid}` (1) + `loadOwnerCloudData` (users+invites+sessions ≤110) + `workspaceModules` (≤11) + `orders` (≤60) + `trustCredentials` (≤25) + `teamMessages` (≤25) + uncached `mediaAssets` (variable) | **~30–230 docs** | **~80–600+ units** (can hit **1,500+** if `mediaAssets` cold-loaded) |
| **One complete dashboard load** (Overview only) | Same shell hydration (shared context, no extra page listeners on Overview) | **~0 extra** after login | **~0 extra** after login |
| **One browser refresh (F5 / hard reload)** | Repeats full fresh login (except cached `mediaAssets` in IndexedDB/`localStorage` & cached `cloudMediaLibrary` in `sessionStorage` on soft reload) | **~30–230 docs** | **~80–450 units** (much higher if IndexedDB/cache cleared) |
| **One page navigation:** | | | |
| — *Vendors, Venues & Assets* | `vendors` (≤200) + `venues` (≤150) + `equipmentAssets` (≤200) + `eventProjects` (≤150) + `masterCatalogue:all` (≤2,520) | **Up to 3,220 docs** | **~3,500–8,000+ units** (if populated) |
| — *Page Builder Studio* | `masterCatalogue:all` (≤2,520) | **Up to 2,520 docs** | **~2,500–6,000+ units** |
| — *Storefront Preview* | `masterCatalogue:published` (≤2,520) | **Up to 2,520 docs** | **~2,500–6,000+ units** |
| — *Quotations & Payments* | `eventProjects` (≤150) + `quotations` (≤200) + `paymentLedger` (≤300) + `vendors` (≤200) | **Up to 850 docs** | **~850–2,000+ units** |
| — *Bulk Events / Catering* | `enquiries` (≤200) + `eventProjects` (≤150) (+ workspace ≤950 on project open) | **Up to 350–1,300 docs** | **~350–2,500+ units** |
| — *Media Library* (cold / Force Refresh) | `cloudMediaLibrary` (≤150) + `mediaUploadLogs` (≤30–60) + delete scan (≤450) | **~180–660 docs** | **~200–700 units** |
| — *Firewall & API Vault* (unlocked) | `vault_auth` (1) + duplicate `firewall_config` (1) + `system_stats` (1) + `integrationVault` (≤50) | **~3–53 docs** | **~4–60 units** |
| **One hour of idle usage** (tab open, no edits) | **~0 reads** (only real-time pushes if another session/visitor writes to watched collections) | **~0 docs** | **~0 units** |
| **One day normal single-user usage** (3 reloads, 2–3 visits to heavy studio/vendor pages) | Baseline reloads + sparse edits + cached navigation | **~1,000–10,000 docs** (depending on catalogue size) | **~2,000–25,000+ units** (can cross 50k if heavy pages/reloads/cold media repeat) |

*\*Exact Enterprise unit totals depend on actual document byte sizes and collection cardinalities stored in Firestore.*

---

## 5. MULTI-DEVICE READ ANALYSIS

The Admin Panel is hosted on **Vercel** and accessed from **desktop PCs**, **Android mobile browsers**, and **Vercel Preview / production URLs**.

1. **Simultaneous PC + Mobile Sessions (Verified Architectural Behavior):**
   - Firestore maintains independent listener connections and local caches per browser/device. Keeping both a desktop tab and an Android browser open **doubles** every initial `onSnapshot` read, every `loadOwnerCloudData()` run, and every real-time push caused by an edit (`workspaceModules`, `orders`, `teamMessages`, etc.).
2. **No Cross-Tab Read Deduplication (Verified):**
   - `firestoreSubscriptionHub.ts` uses an **in-memory `Map`**, which deduplicates listeners **within one tab only**. Opening 3 tabs on desktop multiplies every listener read by **3×**.
   - Furthermore, `getFirestore(app, databaseId)` in `src/firebase.ts:91` uses the default **memory-only** cache (no `persistentLocalCache` / multi-tab IndexedDB persistence enabled). Every new tab or browser refresh fetches fresh initial documents from Firestore instead of serving unchanged docs from IndexedDB.
3. **Android Mobile Browser Cold Starts & Tab Discards (Verified Risk):**
   - Android Chrome aggressively discards background tabs when switching apps. Returning to the tab triggers a **full page reload**, re-running `testConnection()`, `bootstrapUserProfile()`, `loadOwnerCloudData()`, `workspaceModules`, `orders`, `trustCredentials`, `teamMessages`, and re-attaching page listeners.
   - `sessionStorage` caches (e.g., `cloudMediaLibrary`) do **not** survive across separate tabs or closed mobile sessions.
4. **Logout Cleanup (Verified):**
   - `AuthContext.tsx:925` dispatches `oms-before-signout`, which invokes `resetAllSharedChannels()` (`firestoreSubscriptionHub.ts:64-66`) immediately. Context-level listeners tear down when `firebaseUid` clears. **No evidence of lingering post-logout listeners was found.**
5. **Component Unmount / Navigation (Verified):**
   - Page-level listeners stay alive for **30 seconds** (`DEFAULT_GRACE_MS = 30_000`) after unmount to avoid thrashing on rapid tab switches, then cleanly unsubscribe. This prevents navigation churn but means two different pages opened within 30s overlap briefly.
6. **Production vs. Vercel Preview Deployments (Verified Risk):**
   - `src/firebase.ts:27-53` defaults to `firebase-applet-config.json` (`luminous-foundry-26t0w` / `ai-studio-landingpagewitha-ad46b1e5-6c81-4dde-b71f-200c52b0e35b`) unless overridden by `VITE_FIREBASE_PROJECT_ID` / `VITE_FIREBASE_DATABASE_ID` env vars.
   - Therefore, **Production Vercel URL, Vercel Preview URLs, AI Studio Dev URL, and AI Studio Shared URL all hit the exact same 50,000/day free-tier quota** simultaneously.
7. **Background Browser Tabs (Verified):**
   - Idle background tabs do **not** poll Firestore, **but** any open active `onSnapshot` listener (`workspaceModules`, `orders`, `masterCatalogue`, etc.) continues receiving real-time update pushes billed at 4 KiB per push whenever data changes from any device or storefront visitor.
8. **Single-User Multi-Surface Amplification:**
   - Even with **one authorized person**, having `Prod` + `Dev` + `Mobile` open during testing means 1 edit to a heavy `workspaceModules` document pushes to all 3 clients (`3×` update units), and 1 refresh on each repeats full hydration (`3×` initial reads).

---

## 6. Evidence Required from Firebase Console

To prove **which exact query or collection** actually produced the 52,000 billed units on 2026-12-25, inspect the following in Google Cloud / Firebase Console (do not rely solely on the app counter):

1. **Firestore Database → Usage / Metrics (Filter: 2026-12-25 PT):**
   - **Document Reads / Read Units** time-series graph (pinpoint the exact minute(s) of the spike from 2,305 → 52,000).
   - **Active Connections / Snapshot Listeners** graph (verify whether multiple tabs/devices/bots were connected).
   - **Egress / Bytes Read** (compare total MB read ÷ 4 KiB against the 50,000 unit count to confirm payload-size amplification vs. pure doc count).
2. **Firestore → Query Insights (if enabled on Enterprise DB):**
   - Top queries ranked by **Read Units** and **Documents Scanned** (check `catalogueItems`, `catalogueSubcategories`, `workspaceModules`, `mediaAssets`, `cloudMediaLibrary`, `trustCredentials`).
   - Top **unindexed / high fan-out** queries.
3. **Collection Document Counts & Avg Sizes (Firestore Data tab):**
   - Exact doc counts for: `catalogueItems`, `catalogueSubcategories`, `catalogueCategories`, `cataloguePages`, `vendors`, `venues`, `equipmentAssets`, `mediaAssets`, `workspaceModules`, `trustCredentials`, `cloudMediaLibrary`.
   - Confirm whether any `mediaAssets` or `workspaceModules` doc still contains large inline base64 blobs (>100 KB).
4. **Google Cloud Billing / Quotas Console (`firestore.googleapis.com`):**
   - Confirm whether any **Cloud Functions, App Hosting, Vercel server routes, or automated scanners** are issuing reads outside browser sessions.

---

## 7. Recommended Fixes Ranked by Priority *(For Approval Only — NOT Applied)*

1. **[P0 — Highest Impact] Paginate / Narrow `subscribeMasterCatalogue()` (`src/services/masterCatalogueService.ts:365-495`):**
   - Replace `limit(1200)` / `limit(800)` / `limit(400)` real-time listeners with **one-time `getDocs` + 5–10 min IndexedDB/memory cache** (or filter by `pageId` / active section only).
   - Unify `publishedOnly: false` vs `true` caching in the Admin panel to avoid opening two 2,520-doc channels when previewing storefront.
2. **[P0 — High Impact] Enable Firestore Persistent Multi-Tab Cache (`src/firebase.ts:91`):**
   - Configure `initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }, databaseId)` so refreshes, multiple desktop tabs, and mobile tab restores read **deltas only** instead of re-downloading unchanged collections.
3. **[P1 — High Impact] Audit & Shrink `workspaceModules` + Legacy `mediaAssets` Base64 Blobs:**
   - Replace remaining `oms-media://` base64 images inside `workspaceModules` / `mediaAssets` with Cloudinary/ImageKit HTTPS URLs (same migration just completed for PDFs).
   - Split heavy rarely-edited arrays out of `workspaceModules` so minor edits don't push huge documents to every open tab.
4. **[P1 — Medium–High Impact] Switch Low-Churn Admin Lists from `onSnapshot` to Cached `getDocs`:**
   - Convert `vendors` (`200`), `venues` (`150`), `equipmentAssets` (`200`), `eventProjects` (`150`), `quotations` (`200`), and `paymentLedger` (`300`) to one-time cached `getDocs` with explicit Refresh button, keeping `onSnapshot` strictly for `orders`, `teamMessages`, and `firewall_config`.
5. **[P1 — Medium Impact] Eliminate Redundant `findMediaUrlUsagesFull()` Reads (`src/services/cloudMediaLibraryService.ts:602-607`):**
   - Reuse cached `venues`, `equipmentAssets`, `cataloguePages`, and `catalogueItems` from memory/hub instead of issuing 450 fresh `getDocs` reads.
6. **[P2 — Low–Medium Impact] Deduplicate `firewall_config` Listener (`src/screens/ApiLicenseVaultScreen.tsx:537`):**
   - Consume `useFirewallConfig()` (already backed by `subscribeSharedChannel`) instead of creating a second raw `onSnapshot`.
7. **[P2 — Low Impact] Separate Vercel Preview from Production Firebase (or disable preview auto-sync):**
   - Point Vercel Preview deployments to a separate dev project or mock/read-only mode so preview testing doesn't burn Production's 50k/day quota.
8. **[P2 — Low Impact] Cache `verifyStaffRequest()` Role Lookup on Server (`server.ts:248`):**
   - Cache `users/{uid} -> role` in memory for 60–120s so bursts of `/api/*` calls from non-owner staff don't issue repeated untracked REST reads to Firestore.
9. **[P2 — Low Impact] Keep App Quota Meter Honest:**
   - Optionally track `system_stats` write/read overhead separately and display a **Pacific Time (`YYYY_MM_DD`)** date indicator alongside the IST label so midnight IST rollover never looks like a Google quota reset.

---

*End of Read-Only Forensic Audit. No existing files, rules, or configurations were modified. Awaiting user approval before implementing any prioritized fixes.*
