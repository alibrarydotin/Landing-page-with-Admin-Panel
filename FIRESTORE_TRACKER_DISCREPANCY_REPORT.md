# Firestore Usage Tracker Discrepancy Report (`system_stats/daily_2026_12_26`)

**Mode:** READ-ONLY INVESTIGATION (No application code, Firestore rules, Firebase config, or database settings were modified.)  
**Target Project:** `luminous-foundry-26t0w` / DB: `ai-studio-landingpagewitha-ad46b1e5-6c81-4dde-b71f-200c52b0e35b`  
**Audit Timestamp:** `2026-12-26T00:26 PT` (`2026-12-26T08:26Z` / `1:56 PM IST`)

---

## Record Under Investigation

```text
dateKey:             2026_12_26
reads:               1702
writes:              10
deletes:             0
blockedRequests:     0
rateLimitedRequests: 0
updatedAt:           December 26, 2026, 1:52:11 PM IST
```

### Exact Server Timestamp Alignment
Per `firestore.rules:2186`, `updatedAt == request.time` is enforced by the Firestore server, so `December 26, 2026, 1:52:11 PM IST` is the exact server time of the **last successful `flushQuotaDeltas()` write**:
- **IST (`UTC+5:30`):** `2026-12-26 13:52:11 IST`
- **UTC:** `2026-12-26 08:22:11 UTC`
- **Pacific Time (`PST, UTC-8`):** `2026-12-26 00:22:11 PST` *(22 min 11 sec **after** Google's midnight PT quota reset)*

**Critical origin fact:** Because `dateKey` is computed in **IST** (`2026-12-26 00:00:00 IST` = `2026-12-25 10:30:00 PST`), the `reads: 1702` and `writes: 10` stored in `system_stats/daily_2026_12_26` **span two different Google Cloud quota days**:
1. `2026-12-25 10:30:00 AM PST` → `2026-12-25 11:59:59 PM PST` (**13.5 hours** of Google's Dec 25 quota day)
2. `2026-12-26 12:00:00 AM PST` → `2026-12-26 12:22:11 AM PST` (**22 min 11 sec** of Google's Dec 26 quota day)

The document schema (`firestore.rules:2150`) stores **only cumulative totals** (`dateKey`, `reads`, `writes`, `deletes`, `storageMb`, `blockedRequests`, `rateLimitedRequests`, `updatedAt`) with **no per-collection, per-hour, per-session, or per-tab breakdown**, so it is **impossible from this record alone** to tell which exact screen or timestamp produced the 1,702 units.

---

## Direct Answers to All 9 Investigation Questions

### 1. Which functions increment the `reads` counter?
A full codebase `grep` confirmed **only 3 call sites** ever invoke `trackFirestoreOps('reads', ...)`, all inside **`src/utils/trackedFirestore.ts`**:

| Wrapper Function | File & Line | Formula Passed to `trackFirestoreOps('reads', ...)` |
|---|---|---|
| `getDoc()` | `src/utils/trackedFirestore.ts:162` | `estimateDocReadUnits(snap)` (min `1`, even if doc does not exist) |
| `getDocs()` | `src/utils/trackedFirestore.ts:178` | Sum of `estimateDocReadUnits(d)` across `snap.docs`, or `1` if `snap.docs.length === 0` |
| `onSnapshot()` | `src/utils/trackedFirestore.ts:240` | `countSnapshotReads(snap, isFirstServerEmission)` — **only** when `!snap.metadata.fromCache && !snap.metadata.hasPendingWrites` |

Those deltas accumulate in the in-memory `pending` object (`src/utils/firebaseQuotaTracker.ts:112-118`) and are flushed atomically via `setDoc(..., { reads: increment(snapshot.reads), ... }, { merge: true })` in `flushQuotaDeltas()` (`src/utils/firebaseQuotaTracker.ts:221-233`) every **25 seconds** (`line 257`; stale comment on line 102 says `15s`) or on `pagehide` / `visibilitychange: hidden` (`lines 169-174`).

**Critical gating:** `src/App.tsx:167-168` sets `setQuotaCloudFlushEnabled(adminActive)` only when `authReady && firebaseUser?.uid && isAuthorizedAdmin`. `firestore.rules:2183-2187` likewise permits writes only for `isAdmin() || isStaff()`. Therefore, **this record reflects authorized admin/staff browser tabs only** — never public storefront visitors.

---

### 2. Does the counter count documents, read units, or API requests?
**It is a hybrid — mostly client-estimated 4 KiB read units, NOT raw document counts and NOT API requests (and `writes`/`deletes` are NOT units at all):**

- **`reads`:** Attempts to estimate **Firestore Enterprise 4 KiB read units per document** via `estimateDocReadUnits()` (`src/utils/trackedFirestore.ts:123-134`):
  - `Math.max(1, Math.ceil(estimateValueBytes(s.data()) / 4096))`
  - **Accuracy gaps in `estimateValueBytes()` (`lines 93-117`):**
    1. Counts `string.length + 4` (UTF-16 code units, **not UTF-8 bytes** — Hindi/Devanagari/emoji characters are 3–4 bytes in UTF-8, undercounting by up to ~3×).
    2. Drops deeply nested objects past **`depth > 8`** to `4` bytes (`line 94`).
    3. Caps any single document at **`MAX_ESTIMATED_DOC_BYTES = 1_500_000`** (`line 91`).
    4. Omits Firestore document path/name metadata bytes and **index entries scanned**.
    5. Does **not** account for mixed historical values: any counts flushed *before* the `estimateDocReadUnits()` patch was deployed were counted as **1 per document**, and are summed inside the same `reads` integer.
- **`writes` (e.g., `10`):** Counts **1 per API write op** (`setDoc:265`, `updateDoc:276`, `addDoc:287`, `writeBatch.commit:343`) — **NOT** Enterprise `1 KiB` write units and **NOT** index writes.
- **`deletes` (e.g., `0`):** Counts **1 per delete op** (`deleteDoc:298`, `writeBatch.commit:344`) in a separate bucket — even though Enterprise has **no** separate delete pool.
- **`api requests`:** **No** — a single `getDocs()` returning 100 small docs is `1` API request, `100` docs, and `≥100` estimated units.

---

### 3. Are `onSnapshot` initial reads and subsequent updates counted identically?
**YES — both increment the exact same `reads` field using `estimateDocReadUnits()`**, which violates the Enterprise billing model:

- **Initial server emission** (`isFirstServerEmission === true`, `src/utils/trackedFirestore.ts:141-147`):
  - Sums `estimateDocReadUnits(d)` across `qs.docs` (or `1` if empty) → calls `trackFirestoreOps('reads', count)`.
- **Subsequent server updates** (`isFirstServerEmission === false`, `src/utils/trackedFirestore.ts:148-150`):
  - Loops over `qs.docChanges()` (`added`, `modified`, AND `removed`) and sums `estimateDocReadUnits(ch.doc)` → **also** calls `trackFirestoreOps('reads', count)`.
- **Single-document `onSnapshot`** (`line 153`):
  - Calls `estimateDocReadUnits(snapshot)` on every non-cached, non-pending emission → `trackFirestoreOps('reads', count)`.
- **Enterprise discrepancy:** In Firestore Enterprise Edition, initial sync consumes **Read Units** (`50,000/day` pool), whereas subsequent live updates consume **Real-time Update Units** (a **separate `50,000/day` pool**). Counting both into `reads` **overstates Read Unit consumption** relative to Google's Enterprise Read Units meter whenever active listeners receive updates. *(Under Standard Edition, counting both in one pool matches Google's model — except Standard counts 1/doc, not 4 KiB units.)*

---

### 4. Are `server.ts` REST reads included?
**NO.** `server.ts:248-251` (`verifyStaffRequest()`) performs a direct HTTP `GET` to:
```text
https://firestore.googleapis.com/v1/projects/{projectId}/databases/{databaseId}/documents/users/{localId}
```
This runs in Node.js outside `trackedFirestore.ts` and never calls `trackFirestoreOps()`. It executes for non-bootstrapped-owner authenticated `/api/*` requests (bootstrapped owners short-circuit at `server.ts:243-245` with 0 REST reads).

---

### 5. Are `system_stats` reads (and writes) excluded?
**YES.** `isSystemStatsRef()` (`src/utils/trackedFirestore.ts:39-42`) returns `true` for any path starting with `system_stats`:
- `getDoc`, `getDocs`, `onSnapshot`, `setDoc`, `updateDoc`, `addDoc`, and `deleteDoc` all skip `trackFirestoreOps()` when `isSystemStatsRef()` is `true` (`lines 161, 172, 211, 234, 264, 275, 286, 297`).
- Specifically excluded:
  1. `ApiLicenseVaultScreen.tsx:611-612` — `onSnapshot(doc(db, 'system_stats', docId), ...)` (initial read + every live flush push to the open Vault screen).
  2. `firebaseQuotaTracker.ts:221-233` — `flushQuotaDeltas()` uses **raw** `setDoc` imported directly from `'firebase/firestore'`, bypassing both `trackedFirestore.ts` and firewall guards.
- Also excluded outside `trackedFirestore.ts`:
  - `src/firebase.ts:179` — raw `getDocFromServer(doc(db, 'test', 'connection'))` on **every** page load/refresh.
- Note: `writeBatch` (`trackedFirestore.ts:315-346`) does **not** filter `system_stats` ops out of its `writes`/`deletes` counters (minor edge case; no current code writes `system_stats` in a batch).

---

### 6. Are Firebase Security Rules dependent reads included?
**NO.** `get()` and `exists()` calls inside `firestore.rules` (e.g., `hasUserDoc()` at line 72, `userDoc()` at line 76, `isAdmin()` / `isStaff()` / `canAccessOutlet()`, and `isFirewallKillSwitchOff()` / `isFirewallReadOnlyOff()` on `system_security/firewall_config`) execute **entirely server-side** inside Google's rules engine. The client SDK never observes them, so they are **never** counted by `trackedFirestore.ts`.
- *Bootstrapped owner note:* `alibrary.in@gmail.com` and `hashcracker444@gmail.com` short-circuit via `isBootstrappedOwner()` (`firestore.rules:68`) with **0** rule-lookup reads on `users/{uid}`. Non-bootstrapped staff/admins incur `users/{uid}` lookup reads billed by Google.

---

### 7. Can multiple tabs or devices double-count or miss reads?
**YES — both happen easily:**

| Case | Effect on `system_stats` | Why |
|---|---|---|
| **Multiple open tabs (same PC) or PC + Mobile** | **Counts each tab/device separately** (accurate reflection of *duplicate real reads*, NOT artificial double-counting) | `src/firebase.ts:91` uses memory-only cache (no multi-tab IndexedDB persistence) and `firestoreSubscriptionHub.ts` deduplicates **per tab only**. Each tab/device executes real server reads and independently flushes `increment(...)` to the same `system_stats` doc. |
| **Duplicate listener in same tab (`firewall_config`)** | **Counts twice** (matches real duplicate server listeners) | `PublicFirewallBanner.tsx:57` and `ApiLicenseVaultScreen.tsx:537` attach two separate listeners on `system_security/firewall_config`. |
| **Public storefront visitors / non-admin users** | **100% MISSED** | `setQuotaCloudFlushEnabled(adminActive)` (`src/App.tsx:168`) keeps `canFlushToCloud = false` for guests/customers; `firestore.rules:2187` blocks non-staff writes. |
| **Tab closed / crashed before 25s flush** | **MISSED (lost forever)** | `pending` lives in JS memory only (`firebaseQuotaTracker.ts:112-118`). Failed flushes (including HTTP 429 or network errors) re-queue in memory only (`lines 234-241`) and vanish on close/reload. |
| **Vercel Preview / AI Studio Dev / Shared / Firebase Console** | **Partially captured or MISSED** | Admin browser sessions on *any* deployment sharing `luminous-foundry-26t0w` increment the same doc; Firebase Console browsing, Cloud Shell, and `server.ts` REST calls are invisible. |
| **Long-lived Vault tab across midnight IST** | **Display mismatch** | `ApiLicenseVaultScreen.tsx:608` computes `dateKey` once on mount (no midnight timer), while `flushQuotaDeltas()` (`firebaseQuotaTracker.ts:219`) recomputes `dateKey` on every flush — so new flushes write to `daily_2026_12_26` while an un-refreshed tab keeps showing `daily_2026_12_25`. |

---

### 8. Does `dateKey` use IST rather than Pacific Time?
**YES.** Verified at `src/utils/firebaseQuotaTracker.ts:54-61`:
```ts
export function getTodayDateKey(now: Date = new Date()): string {
  // Format in India Standard Time (IST, UTC+5:30)
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  ...
}
```
The UI label at `src/screens/ApiLicenseVaultScreen.tsx:1943` explicitly notes: `(IST tracker; Google quota resets midnight PT / 1:30 PM IST)`.

---

### 9. Does the tracker reset independently of Google's actual quota reset?
**YES — completely decoupled, offset by 13.5 hours (PST) / 12.5 hours (PDT):**
- **Tracker rollover (`dateKey`):** `00:00:00 IST` (`10:30 AM PST` previous day in winter / `11:30 AM PDT` in summer).
- **Google Firestore quota reset:** `00:00:00 PT` (`1:30 PM IST` in winter PST / `12:30 PM IST` in summer PDT).
- **Consequence for `2026_12_26`:** `reads: 1702` at `1:52:11 PM IST` (`00:22:11 PST`) **cannot** be compared 1:1 to Google's Dec 26 quota day OR Google's Dec 25 quota day because it straddles the exact reset boundary.
- **Auto-cutoff safety impact:** `syncObservedDailyReads(next.reads)` (`ApiLicenseVaultScreen.tsx:640`) feeds this IST-scoped, mixed-unit number directly into `runtimeAutoCutoffReads` (`firebaseQuotaTracker.ts:399`) — so at midnight IST, the app's safety cutoff resets to `0` **even though Google still has 13.5 hours left on the same quota day**.

---

## Comparison: Tracker Logic vs. Verified Enterprise Billing Model

| Metric / Rule | Current App Tracker (`trackedFirestore.ts` + `firebaseQuotaTracker.ts`) | Verified Firestore Enterprise Edition Model | Direction of Discrepancy |
|---|---|---|---|
| **Day boundary** | Midnight **IST** (`UTC+5:30`) | Midnight **Pacific Time** (`PST`/`PDT`) | **Misaligned by 12.5–13.5 hrs** |
| **Read unit sizing** | JS object approx (`string.length+4`, capped 1.5 MB, depth ≤8) | True serialized protobuf bytes + **index bytes** in `4 KiB` tranches | **Undercounts** UTF-8, >8 depth, index scans; **may differ** from exact billing |
| **`onSnapshot` initial sync** | Adds to `reads` | **Read Units** (`50,000/day` free pool) | Aligned conceptually (minus size/index gaps) |
| **`onSnapshot` subsequent updates** | Adds to `reads` | **Real-time Update Units** (**separate `50,000/day` free pool**) | **Overcounts** Read Units pool; **misses** Real-time pool |
| **`writes` unit & cap** | `1/op`, free cap `20,000/day` | `1 KiB` tranches (incl. indexes), free cap `40,000/day` | **Wrong unit & wrong cap** |
| **`deletes` pool** | Separate bucket, `20,000/day` | No separate pool — consumes **Write Units** | **Wrong model** |
| **Storage free tier** | `5 GiB` (Cloud Storage default) | `1 GiB` stored Firestore data | **5× overstated** |
| **Overage pricing estimator** | `$0.06 / $0.18 / $0.02` per `100k` (Standard multi-region) | Enterprise regional per-1M unit SKUs | **Wrong SKU & formula** |
| **Non-admin / public reads** | **Excluded** (never flushed) | **Billed** against same project quota | **Undercounts** |
| **`testConnection` & `server.ts` REST** | **Excluded** | **Billed** against same project quota | **Undercounts** |
| **`system_stats/*` ops** | **Excluded** | **Billed** against same project quota | **Undercounts** |
| **Security rules `get()`/`exists()`** | **Excluded** (server-side) | **Billed** against same project quota | **Undercounts** |
| **Unflushed tab buffer on close** | **Lost** | **Already billed** by Google | **Undercounts** |

---

## Bottom Line on `reads: 1702`

`reads: 1702` in `system_stats/daily_2026_12_26` is **not** Google's authoritative billable count — it is a **partial, client-side admin-only estimate** that:
1. **Spans two Google quota days** (`2026-12-25 10:30 AM PST` → `2026-12-26 12:22 AM PST`).
2. **Mixes** Enterprise Read Units (`getDoc`/`getDocs`/initial `onSnapshot`) **with** Enterprise Real-time Update Units (subsequent `onSnapshot` pushes).
3. **Omits** public visitor reads, `testConnection`, `server.ts` REST reads, `system_stats` reads/writes, security-rule lookups, index scan bytes, UTF-8 multi-byte sizing, and any unflushed tab buffers.
4. **Cannot** be traced to specific collections or sessions because `system_stats` stores only cumulative daily totals.

To establish the true figure for `2026-12-26`, compare against Google Cloud Monitoring's **`firestore.googleapis.com/api/billable_read_units`**, **`api/billable_realtime_read_units`**, and **`document/read_count`** aligned strictly to **Pacific Time**.

*End of Read-Only Discrepancy Report. No code, rules, config, or settings were modified.*
