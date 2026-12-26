# Firestore Billing Model Verification Report

**Mode:** READ-ONLY VERIFICATION (No application code, database edition, billing settings, Firebase configuration, security rules, or deployments were modified.)  
**Target Project:** `luminous-foundry-26t0w` (project number / `messagingSenderId`: `754413955384`)  
**Target Database ID:** `ai-studio-landingpagewitha-ad46b1e5-6c81-4dde-b71f-200c52b0e35b`  
**Audit Date:** `2026-12-26T00:20 PT` (`2026-12-26T08:20Z` / `1:50 PM IST`)  
**Status:** **PENDING LIVE CONSOLE / ADMIN API CONFIRMATION** — No optimizations implemented.

---

## Executive Correction Summary

This report audits and corrects assumptions made in `FIRESTORE_FORENSIC_REPORT.md` **before** any optimization is proposed or implemented:

| Question | Verified Finding | Confidence / Status |
|---|---|---|
| **1. Actual Firestore database edition** | Named database `ai-studio-landingpagewitha-ad46b1e5-6c81-4dde-b71f-200c52b0e35b` is provisioned by the AI Studio platform as **Firestore Enterprise Edition** (per platform provisioning spec and project docs). **However**, this sandbox has **no GCP IAM / Admin API credentials** to call `firestore.databases.get` directly. | **Strongly indicated** by platform & repo metadata; **UNVERIFIED directly** against live GCP Admin API (`databaseEdition`, `freeTier`, `locationId`). |
| **2. Does the 50,000/day free quota apply?** | **Yes** — *if* this database holds the project's single free-tier slot (`freeTier: true`). Both **Standard** and **Enterprise** editions provide **50,000/day** on the single eligible free-tier database per project, **but they measure different units**. Named databases *are* eligible if they are the **first** database created in the project (no prior free-tier `(default)` database). | **Eligible per Google Cloud docs**, but `freeTier: true` **cannot be directly read** from this sandbox. |
| **3. Standard vs. Enterprise billing units** | Distinct unit definitions, free-tier pools, write units, and real-time update SKUs (full matrix in Section 3). **Critical app bug found:** `src/utils/firebaseQuotaTracker.ts` mixes **Standard** constants with `src/utils/trackedFirestore.ts`'s **Enterprise** read-unit estimator, and misclassifies subsequent `onSnapshot` updates as **Read Units** instead of **Real-time Update Units**. | **VERIFIED** against official Google Cloud docs and source code. |
| **4. Cause of `HTTP 429 RESOURCE_EXHAUSTED`** | Based on the metric name reported in the prior incident (`Free daily read units per project (free tier database)`), it indicates a **project/free-tier daily read-unit cap**, **not** a per-minute rate limit or app lockout. **Caveat:** the raw JSON `HTTP 429` response body is **not saved** in any workspace file. | **UNVERIFIED from disk logs**; must be confirmed in Cloud Console Quotas / Logs. |
| **5. Does unauthenticated `403 PERMISSION_DENIED` prove quota reset?** | **NO.** Retraction of the overstatement in `FIRESTORE_FORENSIC_REPORT.md:15`. An unauthenticated `403` only proves security rules rejected the request; it cannot independently prove that an *authorized* read would not hit `429`. | **VERIFIED CORRECTION.** |
| **6. Recalculated estimates** | Recalculated in Section 6 separating **Standard document reads**, **Enterprise read units** (`4 KiB`), and **Enterprise real-time update units** (`4 KiB`) across explicit payload-size brackets. | **Theoretical estimates only** (no live doc counts/byte sizes). |
| **7. Authoritative Console & Billing metrics** | Listed in Section 7 (`api/billable_read_units`, `api/billable_realtime_read_units`, `api/billable_write_units`, Cloud Billing SKU table, and `gcloud firestore databases describe`). | Ready for user verification. |

---

## 1. Database Edition & Configuration Verification

### What Was Verified Directly in This Workspace
1. **`firebase-applet-config.json` (lines 1–12):**
   - `projectId`: `"luminous-foundry-26t0w"`
   - `messagingSenderId` (project number): `"754413955384"`
   - `firestoreDatabaseId`: `"ai-studio-landingpagewitha-ad46b1e5-6c81-4dde-b71f-200c52b0e35b"` (a **named database**, not `(default)`).
   - No `databaseEdition`, `locationId`, or `freeTier` field exists in `firebase-applet-config.json`.
   - Neither `firebase.json` nor `.firebaserc` exists in the repository root.
2. **`src/firebase.ts` (lines 27–33, 91):**
   - Binds explicitly via `getFirestore(app, effectiveFirebaseConfig.firestoreDatabaseId)`.
   - Default binding is the named database unless overridden by `VITE_FIREBASE_PROJECT_ID` / `VITE_FIREBASE_DATABASE_ID`.
3. **`firestore.indexes.json` (lines 1–56):**
   - Defines 6 composite indexes (`attendance`, `attendanceReviewQueue`, `faceVerificationLogs`, `attendanceRecords`, `auditLogs`). Does not encode edition metadata.
4. **Platform provisioning metadata & repo references:**
   - `/skills/system_skills/firebase-integration-rpc/SKILL.md:341-342` states: *"There are two editions of Firestore: Standard and Enterprise. The `ProvisionFirebase` RPC will create an app using Firestore **Enterprise** Edition."*
   - `ONE_MORE_SCOOP_PROJECT_AUDIT.md:53,283` labels the DB a *"named Enterprise Firestore DB"*.
   - `server.ts:1982` describes `FIREBASE_DATABASE_ID` as *"Named Firestore Enterprise database instance."*
5. **Environment variables in this sandbox (`env`):**
   - No GCP service account, OAuth token, or `gcloud` credentials are present (`GOOGLE_RUNTIME`, `CLOUD_RUN_TIMEOUT_SECONDS`, `CSP_HEADER_VALUE`, `CNB_STACK_ID` only).

### What Could **NOT** Be Directly Verified
Because Admin API access requires authenticated IAM credentials, this sandbox **cannot** query the Firestore Admin API (`GET https://firestore.googleapis.com/v1/projects/luminous-foundry-26t0w/databases/ai-studio-landingpagewitha-ad46b1e5-6c81-4dde-b71f-200c52b0e35b`) to read the authoritative server fields:
- `databaseEdition` (`ENTERPRISE` vs. `STANDARD`)
- `freeTier` (`true` vs. `false`)
- `realtimeUpdatesMode` (`REALTIME_UPDATES_MODE_ENABLED` vs. `DISABLED`)
- `locationId` (exact single-region or multi-region — governs per-unit pricing after free tier)
- `createTime` & whether a `(default)` or sibling database already exists in `luminous-foundry-26t0w`

### Exact Read-Only Command to Confirm 100% (Run in Google Cloud Shell)
```bash
gcloud firestore databases describe \
  --project=luminous-foundry-26t0w \
  --database=ai-studio-landingpagewitha-ad46b1e5-6c81-4dde-b71f-200c52b0e35b \
  --format="value(name,databaseEdition,type,freeTier,realtimeUpdatesMode,locationId,createTime)"
```
And to confirm whether any other database exists in the project (which affects free-tier slot ownership):
```bash
gcloud firestore databases list \
  --project=luminous-foundry-26t0w \
  --format="table(name,databaseEdition,freeTier,realtimeUpdatesMode,locationId,createTime)"
```

---

## 2. Free-Tier 50,000/Day Quota Eligibility

Per official Google Cloud Firestore documentation:
- **One Free-Tier Database per Project:** Both Standard and Enterprise editions grant **one** free-tier database per Google Cloud / Firebase project.
- **Named Database Eligibility:** The **first** database created in a project with no existing free-tier database receives the free tier—even if it is a **named database** rather than `(default)`. Subsequent databases do **not** receive a free tier.
- **Hard Cap Behavior:** A database created with `freeTier: true` enforces daily hard caps resetting around **midnight Pacific Time** (`08:00 UTC` / **`1:30 PM IST`** during PST in December; `07:00 UTC` / `12:30 PM IST` during PDT in summer).
- **Edition Match Check:**
  - If `databaseEdition == ENTERPRISE` and `freeTier == true`: **50,000 read units/day** (`4 KiB` tranches), **40,000 write units/day** (`1 KiB` tranches), **50,000 real-time update units/day** (`4 KiB` tranches), **1 GiB** stored data, **10 GiB/month** egress.
  - If `databaseEdition == STANDARD` and `freeTier == true`: **50,000 document reads/day**, **20,000 document writes/day**, **20,000 document deletes/day**, **1 GiB** stored data, **10 GiB/month** egress.
  - If `freeTier == false`: The 50,000/day free-tier cap does **not** apply to this database (it would bill per unit/operation from unit 1 unless another free-tier rule applies).

> **Note:** Even if a billing account is later linked to the project, a database marked `freeTier: true` must be explicitly upgraded in the console if you intend to lift the free-tier cap (referenced by `FIRESTORE_UPGRADE_URL` in `src/firebase.ts:58`).

---

## 3. Standard Edition vs. Enterprise Edition Billing Model Comparison

| Dimension | Standard Edition | Enterprise Edition (Native Mode) |
|---|---|---|
| **Read unit basis** | **1 read per document** returned (regardless of size, up to 1 MiB); index entries / aggregation entries billed at 1 read per 1,000 entries. | **Read Units** — data processed (**documents + indexes**) measured in **4 KiB tranches** (minimum 1 read unit per query plan / lookup). |
| **Daily free read quota** | **50,000 document reads / day** | **50,000 read units / day** |
| **Real-time updates (`onSnapshot`)** | Initial sync **AND** every subsequent live update consume **Document Reads** from the **same** 50,000/day pool. | Split into **two separate SKUs & pools**: (1) **Initial query sync** consumes **Read Units** (`4 KiB` tranches); (2) **Subsequent document changes / removals** consume **Real-time Update Units** (`4 KiB` tranches, separate **50,000/day** free pool). |
| **Real-time default** | Enabled by default | Disabled by default (must be explicitly enabled; if `onSnapshot` works live, `realtimeUpdatesMode` is enabled). |
| **Write unit basis** | **1 write per document** | **Write Units** — document + index writes measured in **1 KiB tranches** (`max(old, new)` size). |
| **Daily free write quota** | **20,000 document writes / day** | **40,000 write units / day** |
| **Deletes** | Separate pool: **20,000 document deletes / day** | **No separate delete pool** — deletes consume **Write Units**. |
| **Stored data free tier** | **1 GiB** | **1 GiB** |
| **Egress free tier** | **10 GiB / month** | **10 GiB / month** |
| **Security rules `get()` / `exists()`** | Charged as **document reads** (cached per request evaluation). | Charged as **read units** (4 KiB tranches per unique lookup within request evaluation). |
| **Empty query / missing doc** | Minimum **1 document read**. | Consumes read units for index/metadata processed (minimum **1 read unit**). |
| **Max document size** | 1 MiB | Higher Enterprise limit (confirm exact limit for your database version in docs; base64 blobs remain costly per 4 KiB). |

### Concrete Payload-Size Multiplier Table (Illustrative Math)
| Document Payload Size | Standard Edition Reads | Enterprise Edition Read Units (`ceil(bytes / 4096)`) | Multiplier |
|---|---:|---:|---:|
| `1 KiB` (1,024 B) | 1 doc read | 1 read unit | 1× |
| `4 KiB` (4,096 B) | 1 doc read | 1 read unit | 1× |
| `8 KiB` (8,192 B) | 1 doc read | 2 read units | 2× |
| `16 KiB` (16,384 B) | 1 doc read | 4 read units | 4× |
| `64 KiB` (65,536 B) | 1 doc read | 16 read units | 16× |
| `320 KiB` (current `mediaAssets` cap) | 1 doc read | 80 read units | 80× |
| `880 KiB` (prior `mediaAssets` cap) | 1 doc read | 220 read units | 220× |
| Legacy PDF `237 KiB` binary (base64 = `323,584 B`) | 1 doc read | **79 read units** (`78` if decimal 237 KB) | ~79× |
| Legacy PDF `513 KiB` binary (base64 = `700,416 B`) | 1 doc read | **171 read units** (`168` if decimal 513 KB) | ~171× |
| Cloudinary URL string (~100 B) | 1 doc read | **1 read unit** | 1× |

*(Note on screenshot discrepancy: the prompt cites 237 KB and 513 KB, while the Licences & Awards UI screenshot displays 213 KB and 507 KB; in either case, once replaced by Cloudinary URLs, Firestore stores ~100 bytes instead of ~300–700 KB of base64 text.)*

### Verified Internal Mismatches in the App's Own Quota Meter
*(Documented read-only — NOT modified.)*

1. **`src/utils/firebaseQuotaTracker.ts` (lines 4–15) uses Standard Edition + Cloud Storage constants:**
   - `writesPerDay: 20_000` (Enterprise is **40,000 write units/day**)
   - `deletesPerDay: 20_000` (Enterprise has **no separate delete pool**; deletes consume write units)
   - `storageGb: 5` (legacy Cloud Storage free tier, not Firestore's **1 GiB**)
   - `FIREBASE_OVERAGE_USD_PER_100K`: `reads: 0.06`, `writes: 0.18`, `deletes: 0.02` (**Standard multi-region** per-100k rates, **not** Enterprise per-1M regional unit rates)
   - **No field or counter for `realtimeUpdateUnits`.**
   - `getTodayDateKey()` (`lines 54–61`) rolls over at **midnight IST**, whereas Google's quota resets at **midnight Pacific Time**.
2. **`src/utils/trackedFirestore.ts` (lines 123–154) mixes Read Units and Real-time Update Units:**
   - On `onSnapshot`, subsequent `docChanges()` emissions (`isFirstServerEmission === false`, lines 148–150) add `estimateDocReadUnits(ch.doc)` into **`reads`**, instead of a separate **`real-time update units`** counter.
   - `estimateValueBytes()` (`lines 93–117`) approximates JS object lengths (`string.length + 4`, etc.), **not** exact Firestore serialized byte size, and omits **index entries scanned** and **security-rules `get()`/`exists()` reads**.
   - `isSystemStatsRef()` (`lines 39–42`) intentionally skips tracking `system_stats/*` reads/writes.
3. **Correction to `FIRESTORE_FORENSIC_REPORT.md` (line 177):**
   - Previous report stated that idle tabs receive real-time pushes billed at 4 KiB without stating that under **Enterprise Edition**, those pushes draw from the **separate 50,000/day Real-time Update Units pool**, not the 50,000/day Read Units pool.

---

## 4. Analysis of the Reported `HTTP 429 RESOURCE_EXHAUSTED` Error

### Evidence Available vs. Missing
- **Missing artifact:** A repository-wide `grep` confirmed that **no raw JSON `HTTP 429` response body** from Google Firestore is saved in any workspace file. (Note: `server/attendanceRouter.ts:1782, 1831, 1873` also emits HTTP 429 for attendance PIN/lockout throttling, which is unrelated to Firestore.)
- **Reported error metric (from prior session context & `src/screens/ApiLicenseVaultScreen.tsx:1663`):** `Free daily read units per project (free tier database)`.

### What Types of `HTTP 429 RESOURCE_EXHAUSTED` Exist in Firestore
| Cause | Scope | Reset / Recovery | Matching Metric / Signal |
|---|---|---|---|
| **Daily free-tier read-unit quota** | Project's **single free-tier database** | Daily at midnight Pacific Time (or upgrade DB out of free tier) | `quotaMetric` containing `Free daily read units per project (free tier database)` |
| **Daily free-tier read quota (Standard)** | Project's **single free-tier database** | Daily at midnight Pacific Time | Document-read free quota metric |
| **Daily free-tier real-time update quota (Enterprise)** | Project's **single free-tier database** | Daily at midnight Pacific Time | Free daily real-time update units metric |
| **Per-minute rate / throughput limit** | Project / region / DB QPS or egress | Seconds–minutes (exponential backoff) | `*_per_minute` / throughput quota ID |
| **Hotspot / contention** | Single document or index shard | Transient | Usually `ABORTED` (409) or burst `429` on writes |

**Conclusion:** If Google's raw `error.details` (`google.rpc.QuotaFailure`) contained **`Free daily read units per project (free tier database)`**, then the `429` was specifically caused by exhausting the **daily project-level free-tier read-unit quota** on a free-tier database — **not** a per-minute throttle, write contention, or app-level firewall block. Because the raw JSON is not archived in the repo, verify the exact metric in **Google Cloud Console → IAM & Admin → Quotas & System Limits** or **Cloud Logging** filtered to `2026-12-25`.

---

## 5. Why Unauthenticated `HTTP 403 PERMISSION_DENIED` Does **NOT** Prove Quota Reset

**Formal Retraction:** `FIRESTORE_FORENSIC_REPORT.md:15` overstated that returning `HTTP 403 PERMISSION_DENIED` on unauthenticated REST requests at `2026-12-26T08:06:10Z` (`00:06 PT`) *"confirmed the daily quota block cleared after midnight PT."* **That conclusion is logically invalid.**

### Technical Reasons
1. **Authorization runs before read execution:** On an unauthenticated REST request to a protected document/collection (`system_stats/*`, `trustCredentials`), **Firestore Security Rules** reject the request with `403 PERMISSION_DENIED` without reading document bytes or returning query payloads.
2. **Quota check ordering is not uniform:** Different API surfaces, Google Frontend layers, and backend paths do not guarantee that a daily read-unit quota check always short-circuits *before* security-rules evaluation. An unauthenticated request can therefore receive `403` **even while the daily read-unit quota is still exhausted**.
3. **Only two things independently prove a quota reset:**
   - **Console / Monitoring evidence:** Current Pacific-day consumption for the exact quota metric (`Free daily read units per project` / `api/billable_read_units`) is `< 50,000` after `00:00 PT`.
   - **Authenticated read evidence:** A legitimate, **rules-allowed** read request against the target database returns **`HTTP 200 OK`** (not `429`).

---

## 6. Recalculated Read Consumption Estimates (Both Models Side-by-Side)

> **Strictly Theoretical:** Actual collection counts and exact serialized byte sizes in Firestore could not be queried from this sandbox. Numbers below derive strictly from verified `limit(...)` clauses in source code.

### Per-Scenario Breakdown (Single User, Bootstrapped Owner)

| Scenario | Verified Code Limits (Docs) | **Standard Edition**<br>*(1 read/doc; live pushes share same 50k pool)* | **Enterprise Edition — Initial Read Units**<br>*(4 KiB/tranche; low ≤4 KiB vs. heavy 16–64 KiB avg)* | **Enterprise Edition — Real-time Update Units**<br>*(Separate 50k/day pool; 4 KiB/tranche per push)* |
|---|---:|---:|---:|---:|
| **One fresh login** *(shell + owner cloud data + uncached `mediaAssets`)* | ~30–230 docs *(+ uncached `mediaAssets`)* | 30–230 reads *(+1/image)* | **30–230** *(if ≤4 KiB/doc)*<br>**~120–920+** *(if 16 KiB avg)*<br>**+80/image** *(at 320 KiB `mediaAssets`)* | **0** on initial sync *(subsequent edits only)* |
| **Dashboard Overview (after login)** | 0 extra docs | 0 extra | **0 extra** | **0** unless watched docs change |
| **Browser refresh (hard reload)** | ~30–230 docs *(+ uncached `mediaAssets`)* | 30–230 reads | **30–230** *(≤4 KiB)* to **~120–920+** *(16 KiB avg)*; **+80/image** if storage cleared | **0** on initial sync |
| **Vendors, Venues & Assets** *(5 live listeners, incl. `masterCatalogue:all`)* | Up to **3,220 docs** | Up to **3,220 reads** | **Up to 3,220** *(≤4 KiB)*<br>**Up to 12,880** *(16 KiB avg)*<br>**Up to 51,520** *(64 KiB avg)* | **0** on mount; `ceil(bytes/4096)` per live edit/delete |
| **Page Builder Studio** *(`masterCatalogue:all`)* | Up to **2,520 docs** | Up to **2,520 reads** | **Up to 2,520** *(≤4 KiB)*<br>**Up to 10,080** *(16 KiB avg)* | **0** on mount; per live change after mount |
| **Storefront Preview** *(`masterCatalogue:published`)* | Up to **2,520 docs** | Up to **2,520 reads** | **Up to 2,520** *(≤4 KiB)*<br>**Up to 10,080** *(16 KiB avg)* | **0** on mount; per live change after mount |
| **Quotations & Payments** *(4 live listeners)* | Up to **850 docs** | Up to **850 reads** | **Up to 850** *(≤4 KiB)*<br>**Up to 3,400** *(16 KiB avg)* | **0** on mount; per live change after mount |
| **Bulk Events / Catering** *(2 base; +4 project subcollections)* | **350–1,300 docs** | **350–1,300 reads** | **350–1,300** *(≤4 KiB)*<br>**1,400–5,200** *(16 KiB avg)* | **0** on mount; per live change after mount |
| **Media Library (cold / Force Refresh)** *(one-time `getDocs`)* | ~180–660 docs | ~180–660 reads | **~180–660** *(≤4 KiB)*<br>**~720–2,640** *(16 KiB avg)* | **0** *(uses `getDocs`, not `onSnapshot`)* |
| **Firewall & API Vault (unlocked)** | ~3–53 docs | ~3–53 reads | **~3–53** *(≤4 KiB)* | **0** on mount; 1+ unit per stats/config update |
| **1 hour idle (tab open, no edits)** | 0 docs *(unless external writes)* | **0 reads** *(+1 per external edit)* | **0 read units** | **0** *(+`ceil(bytes/4096)` per external edit to watched docs)* |
| **1 hour idle (external edits to heavy `workspaceModules` doc, e.g. 64 KiB, 10 edits)** | 10 pushes | **10 reads** *(same 50k pool)* | **0 read units** *(initial sync already done)* | **160 real-time update units** *(separate 50k pool)* |
| **2 legacy base64 PDFs on `trustCredentials` load** *(237 KiB + 513 KiB binary)* | 2 docs | **2 reads** | **~250 read units** *(79 + 171 base64)* | **0** *(one-time `getDocs`)* |
| **Same 2 PDFs as Cloudinary URLs (~100 B each)** | 2 docs | **2 reads** | **2 read units** | **0** |

### Why ~2,305–2,600 Tracked Reads Can Equal >50,000 Enterprise Read Units
- Under **Standard Edition**, **2,305–2,600 reads** cannot hit a **50,000/day** cap unless **~47,500+ untracked reads** came from outside the app's counter (e.g., another tab/device before flushing, Firebase Console browsing, unauthenticated/boot `testConnection`, server REST `GET users/{uid}`, `system_stats` reads, or security-rules `get()` lookups).
- Under **Enterprise Edition**, **2,305–2,600 document reads** **can** reach **50,000+ read units** if the average document size read across those operations is **~77–87 KiB** — **OR** if a mix of normal `~2 KiB` docs plus heavy `workspaceModules` / `mediaAssets` (up to `320–880 KiB` each) / legacy base64 PDFs (`~323–700 KB` each) pushed average billed units to **~19–22 read units/doc**.
- **Important:** Real-time update units have their own **separate 50,000/day pool** under Enterprise — so repeated *edits* on live listeners would exhaust **Real-time Update Units**, **not** Read Units. Therefore, hitting the **Read Units** limit specifically points to **`getDoc()`, `getDocs()`, initial `onSnapshot()` syncs, index scans, or security-rule `get()` lookups** (not post-mount push chatter).

---

## 7. Authoritative Metrics to Establish Actual Consumption

Check these exact views in **Google Cloud Console** and **Firebase Console** for project **`luminous-foundry-26t0w`** (filter date: **`2026-12-25` in Pacific Time**, i.e., `2026-12-25 00:00 PST` to `2026-12-26 00:00 PST` = `2026-12-25 13:30 IST` to `2026-12-26 13:30 IST`):

1. **Confirm Database Edition & Free-Tier Flag:**
   - Run the two `gcloud firestore databases` commands in Section 1 (or open **Firebase Console → Firestore Database → Usage / Database details**).
   - Record: `databaseEdition`, `freeTier`, `realtimeUpdatesMode`, and `locationId`.
2. **Cloud Monitoring → Metrics Explorer** *(exact Firestore metric types)*:
   - `firestore.googleapis.com/api/billable_read_units` *(Enterprise — grouped by `api_method` / `database_id`)*
   - `firestore.googleapis.com/api/billable_realtime_read_units` *(Enterprise — confirms real-time update pool usage separately)*
   - `firestore.googleapis.com/api/billable_write_units` *(Enterprise — 1 KiB tranches)*
   - `firestore.googleapis.com/document/read_count` *(compare doc count vs. `billable_read_units` to measure exact avg KiB/doc multiplier!)*
   - `firestore.googleapis.com/network/active_connections` and `firestore.googleapis.com/network/snapshot_listeners`
   - *Ratio check:* `billable_read_units ÷ document/read_count` immediately tells you whether the jump from ~2,305 → ~52,000 was **payload size (`4 KiB` multiplier)** or **missing/untracked document reads**!
3. **IAM & Admin → Quotas & System Limits:**
   - Filter by service **`Cloud Firestore API`** (`firestore.googleapis.com`).
   - Check the exact quota metric name, daily limit, **current usage percentage**, and **peak 2026-12-25 usage**.
4. **Google Cloud Billing → Reports (if billing account attached):**
   - Group by **SKU** for `Cloud Firestore` to see the exact SKU names (`Enterprise` Read Units vs. Real-time Update Units vs. `Standard` Document Reads) and exact regional pricing for your database's `locationId`.
   - *(Note: Pricing varies by region — check `https://cloud.google.com/firestore/pricing` for your verified `locationId` rather than assuming US or multi-region rates.)*
5. **Firestore → Query Insights / Usage Insights (if enabled on the DB):**
   - Top queries/collections by **Read Units**, **Documents Scanned**, and **Execution Count**.

---

## Next Step (No Changes Made)

**No optimization has been implemented.** Once you share:
1. The output of `gcloud firestore databases describe` (or screenshot showing **Edition**, **Location**, and **Free Tier** status), and
2. The `2026-12-25` PT graphs/ratios for **`billable_read_units`** vs. **`document/read_count`** (and **`billable_realtime_read_units`**),

we can design **targeted, minimal fixes** matched to the **confirmed** billing model (including correcting `firebaseQuotaTracker.ts` and separating Real-time Update Units from Read Units in `trackedFirestore.ts` if Enterprise is confirmed).
