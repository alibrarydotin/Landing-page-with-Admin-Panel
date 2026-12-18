# ONE MORE SCOOP — COMPLETE TECHNICAL AUDIT REPORT

**Audit Date:** 18 December 2026  
**Audited Codebase:** `/app/applet` (React 19 + TypeScript + Vite 8 + Express 4 + Firebase SDK v13)  
**Audit Scope:** Full read-only source-code, configuration, security-rules, backend, storefront, and admin-console inspection. No source files, configurations, schemas, or application behaviors were modified during this audit.

> **Security & Confidentiality Notice:** Per audit policy, all API keys, Firebase `apiKey`/`appId`/`oAuthClientId`/`recaptchaSiteKey` values, webhook secrets, default PIN values, and personal credentials have been omitted or masked.

---

## 1. PROJECT OVERVIEW

### 1.1 Project Purpose & Business Model
**One More Scoop** (`hello@onemorescoop.in`, Flagship at Hindalco Shopping Mall, Renukoot, Sonbhadra, UP) is a hybrid **retail food-service + celebration & event-catering web platform**. The application combines:
1. **D2C Bakery, Gelato, Café & Gifting E-Commerce Storefront:** Customers browse 50+ artisanal menu items (Gelato/Ice Cream, Cold Coffee, Pasta, Cakes & Pastries, Waffles & Brownies), customize cakes interactively, buy party decor & student/celebration gift hampers, apply promo codes, earn/redeem **Scoop Club** loyalty points, and place delivery or counter-pickup orders.
2. **Event, Wedding & Luxury Catering Desk:** Guests configure occasion-based per-plate catering estimates (Wedding/Shaadi, Reception/Sangeet, Birthday, Engagement, Anniversary, Corporate, Baby Shower, Housewarming), select religious/cultural traditions, add live food/gelato counters and a 23-item **Gate-to-Stage Infrastructure & Utility Catalogue**, pick partner brands/master chefs/organisers, and submit booking inquiries.
3. **Custom Page & Showcase Studio:** Zero-code admin builder to create custom catalogue pages (e.g., *Stage & Utility Catalogue*) published dynamically to both the admin sidebar and storefront navigation.
4. **Multi-Outlet Operations & POS Console (OMS):** An internal operations suite for Store Owners, Outlet Managers, Kitchen Leads, and POS Cashiers covering Walk-in POS billing, Kitchen Display System (KDS), Inventory & Vendor Quotes, CRM & Loyalty, Birthday WhatsApp Card Marketing, Food Exhibition management, Food Licence/PDF showcase, and Business/GST analytics.

### 1.2 Technology Stack & Frameworks
| Layer | Verified Technologies & Versions (`package.json`) |
| :--- | :--- |
| **UI Framework** | React `19.0.0`, React DOM `19.0.0`, TypeScript `~5.8.2` |
| **Bundler / Dev Tooling** | Vite `6.2.0` (`@vitejs/plugin-react` `^4.3.4`), `tsx` `^4.21.0` |
| **Styling & Icons** | Tailwind CSS v4 (`@tailwindcss/vite` `^4.1.14`, `@tailwindcss/postcss`), `lucide-react` `^1.16.0`, Google Material Symbols Outlined (CDN in `index.html`), Google Fonts (`Playfair Display`, `Fraunces`, `Cormorant Garamond`, `Bodoni Moda`, `Outfit`, `Bricolage Grotesque`, `Raleway`, `Plus Jakarta Sans`, `DM Sans`, `Manrope`, `Lora`, `Source Serif 4`) |
| **Animation** | `motion` (`^12.38.0`, used via `motion/react` in `MostLovedView.tsx`) + custom CSS keyframe utilities (`src/index.css`) |
| **Backend Server** | Node.js + Express `^4.21.2` (`server.ts`), `dotenv` `^17.3.1` |
| **Database, Auth & Storage** | Firebase JS SDK `^12.11.0` / installed v13 (`firebase/app`, `firebase/auth`, `firebase/firestore`, `firebase/storage`) |
| **Maps** | `@vis.gl/react-google-maps` `^1.7.1` + allowlisted HTTPS Google Maps Embed iframe fallback |
| **PDF, Print & QR/Barcode** | `jspdf` `^4.2.1`, `jspdf-autotable` `^5.0.7`, `pdfjs-dist` `^5.6.205`, `qrcode` `^1.5.4` |
| **Installed but Unused** | `@google/genai` (`^1.29.0`) is listed in `package.json` and `GEMINI_API_KEY` is referenced in `.env.example`/`vite.config.ts`, but **zero** files import `@google/genai`. |

### 1.3 Frontend & Backend Architecture
* **Frontend Architecture (Unified Single-Page Application):**
  * Entry point `src/main.tsx` mounts `AuthProvider` -> `OmsProvider` -> `TeamChatProvider` -> `ErrorBoundary` -> `App`.
  * **Routing (`src/App.tsx`):** Hash-based client routing without `react-router`. Default `/` renders the customer storefront (`<StorefrontPreviewScreen mode="public" />`). Navigating to `#/oms-console` or `#/admin`, pressing `Ctrl/Cmd + Shift + A`, or tapping the storefront footer copyright emblem 5 times switches to the Admin Console (`AdminLoginScreen` -> `LayoutShell` + 20 module screens).
  * **State Management (`src/context/OmsContext.tsx`):** A monolithic React context (5,103 lines) manages 36 state slices backed by browser `localStorage` (`oms_admin_state_v3`) and synced to Firebase Firestore (`workspaceModules/*` + individual collections).
* **Backend Architecture (`server.ts`):**
  * Express 4 server on port `3000` (with `app.set('trust proxy', 1)`), serving Vite middleware in dev (`npm run dev` via `tsx server.ts`) or `dist/` static build in production (`npm start` via `node server.ts`).
  * Implements **9 API routes** strictly for: WhatsApp Cloud status/webhook verification, ephemeral local-disk A4 PDF invoice hosting + Graph API v21.0 dispatch, and ephemeral local-disk custom cake image/submission relay.
  * **No** backend database driver, **no** payment gateway webhooks/endpoints, **no** AI/Gemini proxy routes, and **no** Firebase Admin SDK (`server.ts` verifies Firebase staff ID tokens via the public Google Identity Toolkit REST endpoint `accounts:lookup` plus Firestore REST `projects/.../documents/users/{uid}`).

### 1.4 Current Application Status
* **Prototype / Pre-Production Single-Tenant Platform (Hybrid Cloud + Local Fallback):**
  * **Build & Type Safety:** `tsc --noEmit` (`npm run lint`) passes cleanly with 0 errors.
  * **Admin & Storefront UI:** Rich, extensive UI across 20 admin screens and 15 storefront routes.
  * **Critical Architectural Reality:** Only **authorized verified staff/admins** can write to `/workspaceModules/*`. Public storefront visitors can **read** select storefront modules (`settings`, `menu`, `outlets`, `catering`, `reviews`, `trustCredentials`) from Firestore, **but public guest actions** (unauthenticated orders, catering inquiries, food exhibition registrations, customer reviews, custom cake blueprints) **only write to the visitor's local browser `localStorage`** (except cake submissions which also hit ephemeral disk `.tmp_cake_designs/` via Express). Public inquiries and guest orders do **not** reliably sync into the Admin Console's Firestore database unless created while signed into an authorized admin browser session!

### 1.5 Deployment & Hosting Information
* **Dev Command:** `npm run dev` -> `tsx server.ts` (Port `3000`).
* **Build Command:** `npm run build` -> `vite build`.
* **Production Start Command:** `npm start` -> `node server.ts` (requires pre-built `dist/` and Node execution of `.ts`, or TypeScript-capable Node runtime).
* **Configured Firebase Environment (`firebase-applet-config.json`):** Contains `projectId`, `firestoreDatabaseId` (named Enterprise Firestore DB `ai-studio-landingpagewitha-ad46b1e5-6c81-4dde-b71f-200c52b0e35b`), `storageBucket`, `authDomain`, `messagingSenderId`, `measurementId`, `oAuthClientId`, `recaptchaSiteKey`.
* **Hosting Constraints:** Ephemeral server directories (`.tmp_invoices/`, `.tmp_cake_designs/`) store temporary files on local container disk; container restarts or horizontal scaling wipe these files.

---

## 2. COMPLETE PROJECT FOLDER STRUCTURE

### 2.1 Root Directory & Configuration Files
| File / Folder | Purpose |
| :--- | :--- |
| `/package.json` | Dependencies and scripts (`dev`, `build`, `start`, `preview`, `lint`). |
| `/server.ts` | Express 4 HTTP server (port 3000) mounting Vite dev middleware / `dist/`, WhatsApp webhook & PDF send proxy, ephemeral PDF invoice & cake image disk storage. |
| `/index.html` | HTML shell, Google Fonts `<link>`, Material Symbols stylesheet, OpenGraph/SEO meta tags. |
| `/vite.config.ts` | Vite 6 config with React, Tailwind CSS v4 plugin, `@` alias, and `DISABLE_HMR` toggle. |
| `/tsconfig.json` | TypeScript compiler config (`ES2022`, `react-jsx`, `noEmit: true`). |
| `/eslint.config.mjs` | ESLint flat config targeting ONLY `firestore.rules` via `@firebase/eslint-plugin-security-rules` (ignores `src/**/*`, `dist/**/*`). |
| `/firebase-applet-config.json` | Provisioned Firebase web app configuration & named Firestore DB ID. |
| `/firebase-blueprint.json` | Structured JSON blueprint defining Firestore collections & strict schemas. |
| `/firestore.rules` | 739-line hardened Firestore Security Rules file. |
| `/storage.rules` | 48-line Firebase Storage security rules (`mediaAssets/*`, `users/*`). |
| `/security_spec.md` | Security invariants specification & "Dirty Dozen" adversarial denial test checklist. |
| `/.env.example` | Environment variable template (Firebase overrides, WhatsApp Cloud API, Razorpay/PhonePe placeholders, Google Maps key, `VITE_GOOGLE_STORAGE_ENABLED`, `APP_URL`). |
| `/metadata.json` | AI Studio app metadata (`name`, `description`, `requestFramePermissions: []`). |
| `/design/` | Reference HTML (`Admin_Dashboard___Overview.html`) & `prompt.txt` design artifact (not bundled). |
| `/.tmp_cake_designs/` | Runtime temp folder for Express cake reference images and `submissions.json`. |
| `/public/assets/aistudio/` | Contains **102 image files** (see unused asset audit in Section 2.4). |

### 2.2 `src/` Directory Breakdown
* **`src/App.tsx` (158 lines):** Root hash router toggling between Public Storefront and Admin Console (`AdminLoginScreen` / `LayoutShell`), mounts global `Toast` and `CampaignModal`.
* **`src/main.tsx`:** React root mount, suppresses noisy browser extension errors.
* **`src/firebase.ts`:** Initializes Firebase App, Auth, named Firestore DB, Storage, bootstrapped owner list, quota/permission error helpers, and live Firestore connectivity probe (`doc(db, 'test', 'connection')`).
* **`src/index.css`:** Tailwind v4 `@import "tailwindcss";`, `@theme` tokens, Material 3 color palette, font stacks, and CSS animation classes (`animate-oms-ken-burns`, `oms-hover-shine`, etc.).
* **`src/context/` (3 files):**
  * `AuthContext.tsx` (1,480 lines): Firebase Auth (Google popup, Email/Password, verification, reset), user/staff profile hydration, staff invites, session logging, owner role recovery, `storeConfig` sync.
  * `OmsContext.tsx` (5,103 lines): Central store holding all operational & storefront data, `localStorage` persistence with 3-tier quota stripping, Firestore `workspaceModules` delta sync, atomic `/orders` listener, `/trustCredentials` sync, and ~90 mutation methods.
  * `TeamChatContext.tsx` (238 lines): Real-time Firestore `/teamMessages` listener (last 25 messages), owner directives, audio voice-mail payloads (base64), and acknowledgments.
* **`src/types/` (2 files):** `oms.ts` (1,172 lines) and `storefront.ts` (124 lines) defining all TypeScript interfaces.
* **`src/data/` (4 files):** Static seed datasets: `seedData.ts` (3 outlets, 25 service areas, 50 menu items, 7 orders, 7 ingredients, 5 customers, 3 campaigns, 3 bulk packages, 3 bulk inquiries, 6 organized events, 6 most loved, 3 combos, 8 reviews, 4 staff), `extendedSeedData.ts` (themes, 3 hero slides, 6 decor items, 8 gift items, 6 trust credentials, SEO/social defaults, birthday config/logs, role permissions), `cakeStudioSeed.ts` (18 luxury cake materials, 4 curated examples, 2 locked designs), `foodExhibitionSeed.ts` (exhibition config, 6 presenters, 4 partner brands, 2 master chefs, 2 event organisers, 2 registrations).
* **`src/assets/images/` (24 JPG files):** Bundled product, cake, decor, gift, hero, chef, organiser, and event photography imported cleanly via ES imports.
* **`src/screens/` (20 files):**
  * `AdminLoginScreen.tsx`, `OverviewScreen.tsx`, `OrdersKitchenScreen.tsx`, `ProductsPricingScreen.tsx`, `PosBillingScreen.tsx`, `BulkEventsScreen.tsx`, `CakeStudioAdminScreen.tsx`, `FoodExhibitionAdminScreen.tsx`, `TopPicksReviewsScreen.tsx`, `CustomersLoyaltyScreen.tsx`, `InventoryRecipesScreen.tsx`, `MarketingScreen.tsx`, `ReportsAnalyticsScreen.tsx`, `BranchesScreen.tsx`, `PlannerChatScreen.tsx`, `ApiLicenseVaultScreen.tsx`, `CertificationsAwardsScreen.tsx`, `ServicesStatusScreen.tsx`, `PageBuilderStudioScreen.tsx`, `SettingsRolesScreen.tsx`, `StorefrontPreviewScreen.tsx`.
* **`src/components/storefront/` (18 files):**
  * `StorefrontHeader.tsx`, `HomeView.tsx`, `MenuView.tsx`, `ProductCard.tsx`, `ProductModal.tsx`, `CartDrawer.tsx`, `AccountModal.tsx`, `CateringBookingView.tsx`, `DecorGiftsHubView.tsx`, `EventsView.tsx`, `FoodExhibitionView.tsx`, `MostLovedView.tsx`, `OffersView.tsx`, `OrderTrackingView.tsx`, `TestimonialsView.tsx`, `AboutContactView.tsx`, `ComingSoonShowcase.tsx`, `ServiceStatusNoticeCard.tsx`, `StoreClosedNoticeCard.tsx`.
* **`src/components/cake/` (2 files):** `CakeDesignStudio.tsx` & `CakeBlueprintPreview.tsx`.
* **`src/components/` (Reusable UI & Utility Components):**
  * **Layout & Chrome:** `LayoutShell.tsx`, `StorefrontFooter.tsx`, `ErrorBoundary.tsx`, `StatusBadge.tsx`, `OrderDateTimeBadge.tsx`, `OptimizedImage.tsx`, `MenuThumbnail.tsx`, `DishIllustration.tsx`, `PageIconDisplay.tsx`.
  * **Domain Widgets:** `CinematicHeroCarousel.tsx`, `StoreLocationMap.tsx`, `TeamChatPanel.tsx`, `ThemeColorHistoryStudio.tsx`, `CustomPageRenderer.tsx`, `GoogleBucketSettingsCard.tsx`, `OrderDetailDrawer.tsx`, `OverviewAnalyticsSuite.tsx`, `OverviewKpiDetailView.tsx`.
  * **Modals & Print/PDF:** `CampaignModal.tsx`, `BarcodeStickerModal.tsx`, `PcPrinterManagerModal.tsx`, `PdfCredentialViewerModal.tsx`, `PdfThumbnailPreview.tsx`, `ThermalReceipt.tsx`.
* **`src/utils/` (24 files):**
  * Business engines: `businessMetricsEngine.ts`, `cateringPricing.ts`, `cateringCapacity.ts`, `loyaltyRules.ts`, `orderLockTimer.ts`, `outletHours.ts`, `occasionCalendar.ts`, `serviceControls.ts`, `customPages.ts`, `themeEffects.ts`.
  * Print/PDF/Media: `pdfReportEngine.ts` (2,888 lines), `pcPrinterBridge.ts` (Windows PowerShell HTTP bridge script generator), `birthdayCardGenerator.ts` (HTML5 Canvas greeting card renderer), `thermalCodes.ts` (Code-128 barcode & NPCI UPI QR generator), `orderReceiptBuilder.ts`, `pdfCanvasRenderer.ts`, `imageUpload.ts`, `mediaTools.ts`, `logoResolver.ts`.
  * Sync & Storage: `cloudSync.ts`, `googleBucketStorage.ts`, `storefrontStorage.ts`, `branchInventory.ts`, `kitchenSounds.ts` (Web Audio API chimes), `socialLinks.ts`.

### 2.3 Reusable Components
Highly reusable components shared across Storefront and Admin Console:
* `ThermalReceipt.tsx` & `orderReceiptBuilder.ts` (shared by POS, Orders Drawer, and A4 WhatsApp PDF)
* `StoreLocationMap.tsx` (used in `HomeView`, `AboutContactView`, and `BranchesScreen` coordinate picker)
* `CakeDesignStudio.tsx` & `CakeBlueprintPreview.tsx` (used in both public Storefront & Admin Cake Studio)
* `CinematicHeroCarousel.tsx` (`SlowMoVideoPlayer` reused in `HomeView`, `EventsView`, `OverviewScreen`, `BulkEventsScreen`, `SettingsRolesScreen`)
* `PdfCredentialViewerModal.tsx` & `PdfThumbnailPreview.tsx` (shared across `HomeView`, `AboutContactView`, `CertificationsAwardsScreen`)
* `CustomPageRenderer.tsx` & `PageIconDisplay.tsx` (shared across Storefront & Admin sidebar/builder)
* `OptimizedImage.tsx`, `OrderDateTimeBadge.tsx`, `StatusBadge.tsx`.

### 2.4 Unused, Duplicate, or Obsolete Files
1. **`src/components/CustomerFeedbackSection.tsx` (528 lines / ~20 KB):** Completely **unreferenced** anywhere in `src/` (replaced by `TestimonialsView.tsx` and `TopPicksReviewsScreen.tsx`).
2. **`public/assets/aistudio/` (101 out of 102 files unused):** Contains 102 image files totaling multi-megabyte prompt screenshots/mockups. Code search confirms **only 1 file** (`Circular_One_More_Scoop_Logo_72ecf2f7.png`) is referenced in `src/` (`ThermalReceipt.tsx`, `pdfReportEngine.ts`, `seedData.ts`); the remaining **101 PNG/JPG files are unreferenced static bloat** copied into `dist/` on build.
3. **`@google/genai` npm dependency:** Installed in `package.json`, referenced in `.env.example`, zero imports in source code.
4. **`design/Admin_Dashboard___Overview.html` & `design/prompt.txt`:** Legacy reference artifacts.
5. **Legacy storage key cleanup code:** `LEGACY_STORAGE_KEY = 'oms_admin_state_v2'` and `oms_reviews_v1` migration stubs remain inside `OmsContext.tsx` and `StorefrontPreviewScreen.tsx`.

---

## 3. WEBSITE & CUSTOMER APPLICATION

Every storefront route (`StorefrontRoute` in `src/types/storefront.ts`) is rendered inside `StorefrontPreviewScreen.tsx`. Below is the verified feature status audit:

### 3.1 Implemented and Working (Interactive Client Experience + Cloud Read)
* **Landing Home Page (`HomeView.tsx`):** Dynamic theme colors/fonts/effects, scheduled Cinematic Hero Carousel with overlay gradients, live store Open/Closed status badge (including scheduled festival closures), quick category strip, Best Sellers grid, Custom Cake Studio teaser, Decor & Gift Hampers spotlight, Hall of Fame & Combo builder, Royal Catering tier preview, Interactive Google Map (`StoreLocationMap.tsx`), Approved Customer Reviews, Food Licences & Trust Credentials PDF viewer, and dynamic Branded Footer (`StorefrontFooter.tsx`).
* **Interactive Menu & Customizer (`MenuView.tsx`, `ProductCard.tsx`, `ProductModal.tsx`):** Live search, category tabs, dietary filter chips (`Pure Veg`, `Eggless`, etc.), portion/size variants, add-ons selection, gift notes, and favourites toggle (synced via `localStorage` + admin-pushed Firestore `menu` read).
* **Bespoke Cake Design Studio (`CakeDesignStudio.tsx`, `CakeBlueprintPreview.tsx`):** Multi-step 1–3 tier cake configurator (shape, weight `0.5–10kg`, luxury brand materials across Base/Filling/Frosting/Decor/Topper, frosting/accent hex swatches, inscription font preview, dietary flags, event slot, live SVG blueprint, reference photo upload to `/api/cake-designs/host-image`), Lock Code generation (`OMS-CK-...`), and Cart / WhatsApp Bakery Desk confirmation.
* **Party Decor & Student/Celebration Gift Hub (`DecorGiftsHubView.tsx`):** Dual-tab catalog for Decor setups & Educational/Gourmet Gift hampers with Occasion & Age Group filters, variants, gift notes, and add-to-cart.
* **Offers & Promo Engine (`OffersView.tsx`, `CartDrawer.tsx`):** Displays active admin promo codes, validates minimum cart subtotal & category scope (`validatePromoForCart`), and applies instant discounts + Scoop Club points redemption rules.
* **Custom Storefront Pages (`CustomPageRenderer.tsx`, `PageBuilderStudioScreen.tsx`):** Dynamically renders admin-published pages (e.g., *Stage & Utility Catalogue*) with configurable tiles, category tabs, gradients/patterns, and item "Request Quote" triggers (prefilling Catering or WhatsApp).
* **Live Store Status & Service Controls (`StoreClosedNoticeCard.tsx`, `ServiceStatusNoticeCard.tsx`, `ComingSoonShowcase.tsx`):** Automatically blocks cart additions and checkouts during closed hours, scheduled closures, or paused services (`svc-menu`, `svc-cake-studio`, `svc-catering`, etc.), with upcoming studio showcases (YouTube/poster + pre-book trigger).
* **Verified Trust & Licence Showcase (`AboutContactView.tsx`, `PdfCredentialViewerModal.tsx`):** Displays FSSAI, GST, ISO, and awards fetched from Firestore `/trustCredentials` (`showOnLandingPage == true`) with embedded `pdfjs-dist` PDF canvas viewer.

### 3.2 Partially Implemented (Works Locally / Via Deep Links, Incomplete Cloud Sync)
* **Customer Cart & Checkout (`CartDrawer.tsx`):** Works seamlessly for calculation, loyalty point redemption, promo validation, and local order creation. **Limitation:** Unauthenticated guest checkouts write **only to browser `localStorage`** (`OmsContext.tsx:2276` skips Firestore `/orders` write if `!firebaseUser`). Even when signed in as a verified customer, `createPosOrder` updates `customers` and `ingredients` only inside `workspaceModules` — which fails Firestore security rules if written by a non-admin (`isAuthorizedAdmin` gate in `OmsContext.tsx:1987`), so customer loyalty points & stock deductions from website orders do **not** write back to Admin's cloud database!
* **Order Tracking (`OrderTrackingView.tsx`):** Displays 4-stage delivery/pickup timeline, live countdown modification-lock timer (`orderLockTimer.ts`), itemized summary, and direct POS Cashier WhatsApp/call desk. Real-time sync works **only** when the customer signs in with verified Firebase Auth AND the order exists in Firestore `/orders/{docId}` created with `createdByUid == uid`. Otherwise shows local browser orders + mock/preview stage advance button (`isAdminPreview`).
* **Catering & Event Quote Builder (`CateringBookingView.tsx`):** Comprehensive 4-step calculator (Tradition, Occasion, Guest Count `20–5000`, Venue Type, Serving Style, Dish Selector, Live Counters, Decor Add-ons, 23-item Gate-to-Stage Infra Catalogue, Partner Brand / Chef / Organiser selection, Team Capacity & Date conflict detection, Token Advance Mode & Policy checkbox). **Limitation:** Submitting creates a `CAT-XXXX` record in **visitor `localStorage` only** (`OmsContext.tsx` never writes to Firestore `/cateringInquiries/{inquiryId}` directly from the storefront!). Also computes **no GST** on catering estimates.
* **Food Exhibition (`FoodExhibitionView.tsx`):** Interactive tasting pavilion filter, live Vote counter (`voteExhibitionPresenter`), and VIP Pass / Presenter Application modal. **Limitation:** Votes and registrations mutate local React state/`localStorage` only; unauthenticated visitor submissions do not sync to Admin Firestore.
* **Customer Reviews (`TestimonialsView.tsx`):** Visitors can filter reviews and submit a new review with optional avatar image upload. **Limitation:** Stored in visitor `localStorage` only until an admin submits/syncs from an admin session.
* **Customer Account & Scoop Club (`AccountModal.tsx`):** Supports real Firebase Email/Password & Google Sign-In, Email Verification, Password Reset, and updating `/users/{uid}` (`displayName`, `phone`, `birthday`, `locality`, `photoURL`). However, Scoop Points (`points`, `tier`) on the storefront rely on matching CRM records inside `/workspaceModules/customers` — which is **admin-readable only** (`firestore.rules:504` blocks customer reads of `workspaceModules/customers`), meaning signed-in public customers cannot fetch their real admin-side loyalty ledger from Firestore!

### 3.3 UI Only / Demo Only
* **Payment Method Selection (`UPI`, `Card`, `Cash` in `CartDrawer.tsx` & `UPI Advance Lock`, `Card / NetBanking`, `Cash Token` in `CateringBookingView.tsx`):** Pure radio/pill selectors with zero payment gateway checkout, zero transaction verification, and zero payment capture.
* **Coming Soon Pre-Book Form (`ComingSoonShowcase.tsx`):** Captures inquiry into local catering inquiries/`localStorage` without backend notification or payment hold.

### 3.4 Not Implemented
* Customer-facing PDF quotation download directly on `CateringBookingView.tsx` (confirmation relies on `wa.me` WhatsApp deep-link message or local summary).
* Server-verified online payment checkout (Razorpay/PhonePe).
* Customer-initiated order cancellation, item modification, or refund requests inside `OrderTrackingView.tsx`.
* Automated transactional SMS/Email order confirmation or status updates.

### 3.5 Requires Testing
* Cross-browser verification of `CakeDesignStudio` reference image upload via `/api/cake-designs/host-image` and `OrderTrackingView` real-time `/orders` Firestore listener when logged in as a verified `Customer` role.
* Google Maps rendering (`@vis.gl/react-google-maps`) behavior when `VITE_GOOGLE_MAPS_API_KEY` is blank (falls back cleanly to embed URL / coordinate fallback, needs live key QA).

---

## 4. ADMIN PANEL

Protected by Firebase Auth + verified email + `Store Owner | Outlet Manager | Kitchen Lead | POS Cashier` role via `AdminLoginScreen.tsx`. Role visibility is controlled in `OmsContext.tsx` (`rolePermissions`), though enforced in UI navigation rather than per-module Firestore document ACLs (except `api-vault` and `settings`/`staffInvites` which have owner rules).

| Sidebar Route (`ModuleId`) | Screen Component | Implemented Functionality | Real Cloud Sync vs UI/Local Only |
| :--- | :--- | :--- | :--- |
| `overview` | `OverviewScreen` + `OverviewAnalyticsSuite` + `OverviewKpiDetailView` | Daily/Monthly/YTD KPI cards, GST estimates, channel mix, peak hours, low-stock alerts, active occasion banner, 4 A4 PDF exports, interactive KPI drilldown | Reads synced orders/outlets/inventory; **note:** historical 90-day/12-month charts in `businessMetricsEngine.ts` extrapolate deterministically from static `outlet.baseSales` + seasonal multipliers alongside live orders |
| `orders` | `OrdersKitchenScreen` + `OrderDetailDrawer` | Priority/Kanban KDS lanes (`Queued` -> `Preparing` -> `Ready` -> `Delivering` -> `Completed` / `Cancelled`), Web Audio kitchen bell & lock timer chime, edit/cancel orders with audit history, A4 PDF report | **Real:** Syncs per-order docs to Firestore `/orders/{docId}` + `workspaceModules/orders` |
| `products` | `ProductsPricingScreen` | Full Menu CRUD (88/50 seeded items), category/dietary tag managers, barcode/unit/prep-time/add-ons editor, image upload, A4 Catalog PDF export | **Real:** Synced via `workspaceModules/menu` |
| `pos` | `PosBillingScreen` + `ThermalReceipt` + `BarcodeStickerModal` + `PcPrinterManagerModal` | Walk-in billing cart, barcode scanner input, loyalty lookup/redemption, GST (CGST+SGST) + packaging calc, NPCI UPI QR code, 80mm/58mm thermal canvas & PDF receipts, Windows Print Bridge script, Express A4 PDF host + Meta Cloud WhatsApp API / `wa.me` fallback | **Real:** Writes `/orders/{docId}`, updates customer CRM/inventory in `workspaceModules`, calls Express `/api/invoices/host-pdf` & `/api/whatsapp/send-invoice-pdf`. **Local-only:** Windows print watch-folder bridge requires user manually downloading/running `.cmd`/PowerShell on Windows PC |
| `bulk-events` | `BulkEventsScreen` | 7 sub-tabs: Catering Inquiries (status, quotes, WhatsApp notify, PDF export), Handling Teams & Date Capacity Conflict manager, Ready Packages CRUD, Per-Plate Pricing & 23-item Gate-to-Stage Infra + Legal Policy editor, Party Decor CRUD, Gift Hampers CRUD, Organized Events Showcase (slow-mo video/gallery) | **Real (Admin -> Cloud):** Synced via `workspaceModules/catering` |
| `cake-studio` | `CakeStudioAdminScreen` | Manage Cake Examples, Luxury Ingredients/Brands (`cakeMaterials`), review Guest Locked Cake Blueprints, approve/update status, push cake design directly into active Kitchen/POS Order | **Real:** Synced via `workspaceModules/catering` + Express `/api/cake-designs/submissions` |
| `food-exhibition` | `FoodExhibitionAdminScreen` | Edit Exhibition config, manage Presenters, Partner Brands, Master Chefs, Event Organisers, and VIP Visitor / Presenter registrations with `wa.me` contact | **Real:** Synced via `workspaceModules/catering` |
| `top-picks-reviews` | `TopPicksReviewsScreen` | Manage Ranked Top Picks (`mostLoved`), Combo Bundles (`lovedCombos`), and moderate Customer Reviews (Approve, Feature, Reply, Delete) | **Real:** Synced via `workspaceModules/menu` and `workspaceModules/reviews` |
| `customers` | `CustomersLoyaltyScreen` | Customer CRM directory, Tier breakdown, Scoop Points +/- adjustments, View Order/Catering history, "Preview as Customer" in Storefront | **Real:** Synced via `workspaceModules/customers` |
| `inventory` | `InventoryRecipesScreen` | Raw materials stock per branch (`outletStocks`), expiry countdown (14-day alert), supplier/seller quotes comparison (`MaterialSellerQuote` price & star rating), Low-Stock Purchase Shortlist thermal receipt PDF & A4 Inventory PDF | **Real:** Synced via `workspaceModules/inventory` |
| `marketing` | `MarketingScreen` + `CampaignModal` | HTML5 Canvas Luxury Birthday Card generator (themes, quotes, guest portrait, `wa.me` link + wish log), Promo Campaigns CRUD (channel, code, min subtotal, category scope, status toggles) | **Real config + Local/Manual Send:** Config/logs sync via `workspaceModules/marketing`. **No automated scheduler/cron** for WhatsApp, Email, SMS, or App Push (`sentCount`/revenues on campaigns are static/manual, not triggered via messaging APIs) |
| `reports` | `ReportsAnalyticsScreen` | 3 tabs: Sales & GST PDF/CSV export, Social Channels & Posts tracker, SEO Keywords & JSON-LD LocalBusiness Schema editor | **Partial:** Reports & config sync via `workspaceModules/seoSocial`. **UI/Demo only:** Social channel followers/reach, keyword rankings, and sitemap/JSON-LD are **not dynamically injected into `index.html`** or fetched from Instagram/Google APIs |
| `branches` | `BranchesScreen` | Multi-outlet CRUD, interactive Google Map coordinate picker, Scheduled Festival/Maintenance Closure Scheduler, Online Ordering kill-switch, Delivery Zones (`serviceAreas`) & ETA CRUD | **Real:** Synced via `workspaceModules/outlets` |
| `planner-chat` | `PlannerChatScreen` + `TeamChatPanel` | 14-day Gantt Timeline / Calendar / List Ops Task Planner + Real-time multi-channel Team Chat with voice-mail recording & Owner Directives acknowledgments | **Real:** Synced directly to Firestore `/plannerTasks/{taskId}` and `/teamMessages/{messageId}` |
| `api-vault` | `ApiLicenseVaultScreen` | Owner-only passcode-locked vault storing API key references, SSL/domain/license metadata & expiry alerts | **Real Firestore (`/vaultSecurity`, `/integrationVault`)**, but stores **reference metadata only**; keys saved here do NOT wire into Express runtime `.env` or third-party SDKs |
| `certifications` | `CertificationsAwardsScreen` | Upload/manage FSSAI, ISO, GST & Award PDFs (`pdfDataUrl` up to Firestore doc limit), toggle homepage badge/landing visibility | **Real:** Synced directly to Firestore `/trustCredentials/{credId}` |
| `services` | `ServicesStatusScreen` | Live status toggle (`Active` / `Paused` / `Coming Soon`) per storefront service + YouTube/poster showcase & resume ETA | **Real:** Synced via `workspaceModules/settings` |
| `page-builder` | `PageBuilderStudioScreen` | Zero-code page & navigation button designer (50 curated icons + custom icon upload with `XS–XXL` sizes, backgrounds/patterns, card items, sidebar/header placement) | **Real:** Synced via `workspaceModules/settings` (`customPages`, `customIconLibrary`) |
| `settings` | `SettingsRolesScreen` + `ThemeColorHistoryStudio` + `GoogleBucketSettingsCard` | 3 tabs: Theme/Logo/Hero/Footer/Map Studio + Preset History; Staff Invites, Cloud Users, Session Audit Log, Role Permissions Matrix, Custom Roles; Store/GST/Loyalty/KDS Bell/Printer/Occasion/Google Bucket/Reset Demo Data | **Real:** Synced to `workspaceModules/settings`, `workspaceModules/staffRoles`, `/storeConfig/main`, `/staffInvites`, `/users`. **Caveat:** `Role Permissions` (`staffRoles`) controls UI sidebar access; Firestore rules still enforce hardcoded core roles |
| `storefront-preview` | `StorefrontPreviewScreen` | Embedded live storefront preview inside Admin Shell | **Real** live reactive view of current context state |

---

## 5. USER MANAGEMENT

* **Registration & Login:**
  * **Staff/Admin Login (`AdminLoginScreen.tsx`):** Google OAuth Popup (`signInWithPopup`) and Email/Password Sign-In & Sign-Up (`createUserWithEmailAndPassword` + mandatory `sendEmailVerification`).
  * **Customer Login (`AccountModal.tsx`):** Google OAuth Popup and Email/Password Sign-Up (capturing Name, Phone, Email) + Sign-In directly on the public storefront. Also caches a non-Firebase `localStorage` guest profile (`oms_storefront_profile_v1`).
* **Authentication Methods:** Firebase Authentication (Google Provider + Email/Password). Phone OTP / SMS Auth is **not** implemented.
* **Customer Profiles:**
  * Authenticated customers get a `/users/{uid}` Firestore document (`role: 'Customer'`, `displayName`, `email`, `phone`, `birthday`, `locality`, `photoURL`, `createdAt`, `updatedAt`).
  * Admin CRM (`Customers` module) maintains a separate `/workspaceModules/customers` array (`id`, `name`, `phone`, `email`, `locality`, `birthday`, `tier`, `points`, `visits`, `lifetimeSpend`, `accountUid`). Note: These two collections are **not unified** — updating a customer's tier or points in Admin CRM does not update `/users/{uid}`.
* **Admin Accounts & Onboarding (`AuthContext.tsx`):**
  * **Bootstrapped Owners:** Two owner emails (`alibrary.in@gmail.com` and `hashcracker444@gmail.com`, extensible via `VITE_OWNER_EMAILS` / `FIREBASE_OWNER_EMAILS`) auto-provision as `Store Owner` upon verified sign-in.
  * **Staff Invites:** Owners invite staff emails via `/staffInvites/{inviteId}` assigning `Store Owner`, `Outlet Manager`, `Kitchen Lead`, or `POS Cashier`, optional custom label, and `outletId` scope. On verified sign-in, `AuthContext` claims the matching active invite and writes `/users/{uid}` atomically.
  * **Session Audit Log:** Every verified admin login records an immutable doc in `/adminSessions/{sessionId}` (last 10 visible to Owners in Settings).
* **Roles & Permissions:**
  * Core enforced roles: `Store Owner`, `Outlet Manager`, `Kitchen Lead`, `POS Cashier`, `Customer`.
  * Admin UI supports creating custom role labels (`addCustomRole`) with customizable module checklists (`rolePermissions` in `OmsContext`), though Firestore rules validate strictly against the 4 core staff role strings.
* **Password Recovery:** Implemented via Firebase `sendPasswordResetEmail()` in both `AdminLoginScreen.tsx` and `AccountModal.tsx` (reset sub-tabs).

---

## 6. EVENT MANAGEMENT MODULE

Implemented across `BulkEventsScreen.tsx`, `CateringBookingView.tsx`, `EventsView.tsx`, `FoodExhibitionView.tsx`, `cateringPricing.ts`, and `cateringCapacity.ts`.

| Feature Area | Current Implementation Status |
| :--- | :--- |
| **Wedding Management** | **Partial (Quote & Setup Tier Only):** `Wedding / Shaadi` (₹260/guest) and `Reception / Sangeet` (₹240/guest) rate slabs, 6 religious tradition presets (Hindu, Muslim, Christian, Sikh/Punjabi, Secular, Custom), Dulha-Dulhan Sofa & Stage / Ceremony Altar frames, Cold Pyro & Gate options, Handling Crew auto-assignment. Lacks multi-event sub-schedules (Haldi/Mehendi/Baraat/Pheras timelines), ritual vendor checklists, seating charts, and guest RSVP tracking. |
| **Birthday Events** | **Partial (Catering + Cake + Decor/Gifts + Greeting Cards):** `Birthday Party` slab (₹185/guest), `CakeDesignStudio` for bespoke birthday cakes, `DecorGallery` balloon arches/neon backdrops, `GiftCatalogItem` party return gifts, plus Canvas Birthday Greeting Card generator in Marketing. |
| **Corporate Events** | **Partial:** `Corporate & Office Gala` rate slab (₹200/guest), `Office / Campus` venue type, corporate hamper filter, and bespoke invoicing in POS. Lacks PO workflows, GST tax quotation breakdown, and corporate credit billing. |
| **Other Event Types** | Pre-configured slabs for `Engagement / Ring Ceremony` (₹225), `Anniversary Celebration` (₹210), `Baby Shower / Naming` (₹180), `Housewarming / Festival` (₹175), plus admin-editable occasion list (`cateringPricing.occasions`). |
| **Event Creation & Management** | Storefront guests submit inquiries (`CAT-XXXX`); Admins can log inquiries manually, edit status (`New Inquiry` -> `Quoted` -> `Confirmed` -> `Completed`), override quoted price, assign/reassign handling teams, and publish past showcases (`OrganizedEvent` with gallery images & slow-mo MP4 clips). |
| **Date, Venue & Guest Information** | Captures `eventDate`, `eventTime`, `venue`, `venueType` (`Home / Terrace`, `Banquet Hall`, `Lawn / Outdoor`, `Office / Campus`), `cityArea`, exact `guestCountNumber` (`20–5000`), `dietaryPrefs`, `servingStyle`, selected dishes, live counters, decor add-ons, and 23 Gate-to-Stage infrastructure selections. Includes real-time **Date Conflict & Team Capacity Checker** (`evaluateDateTeamAvailability`) showing available crew strength vs booked guests and suggesting next free dates. |
| **Event Status & Tracking** | **Admin-only statuses** (`New Inquiry`, `Quoted`, `Confirmed`, `Completed`). Notice `firestore.rules` expects `'Cancelled'` and `'New'` on `/cateringInquiries`, whereas `oms.ts` uses `'New Inquiry'` and lacks `'Cancelled'`! There is **no customer-facing Event/Booking Tracking portal** after submission (unlike Order Tracking). |

---

## 7. SERVICE CATALOGUE

* **Main Categories:**
  * **Food & Café Menu (`INITIAL_MENU_CATEGORIES`):** `Ice Cream`, `Cold Coffee`, `Pasta`, `Cakes & Pastries`, `Waffles & Brownies` (extensible in Admin).
  * **Event & Party Decor (`DecorCategory`):** `Balloon & Arch Setups`, `Backdrops & Neon`, `Cake Toppers & Candles`, `Table Styling & Props`, `Complete Theme Kits`.
  * **Gifting Catalogue (`GiftCategory`):** `Educational & STEM Kits`, `Student Study & Stationery`, `Art & Creative Kits`, `Gourmet Choco & Gelato Hampers`, `Personalized Keepsakes`, `Return Gift Packs`.
  * **Catering Gate-to-Stage Infrastructure (`CateringInfraCategory`):** `entry-gate`, `hall-carpet`, `couple-stage`, `lighting-fx`, `climate-power`, `hydration-media`.
  * **Custom Showcase Pages (`CustomBuiltPage`):** E.g., `Stage & Utility Catalogue` with user-defined categories (`Signature Setup`, `Add-On Services`).
* **Individual Services & Items:** 50 seeded menu items, 6 decor kits, 8 gift hampers, 18 cake studio materials, 6 live counters (`Live Artisanal Gelato Cart`, `Fresh Belgian Waffle Station`, `Gourmet Pasta Skillet Bar`, `Cold Brew & Boba Bar`, `Chaat & Choco Fountain`, `Custom Tier Cake Bar`), 4 catering decor add-ons, and 23 Gate-to-Stage infrastructure items (e.g., Fresh Flower Gate, Kaleen Carpet, Chiavari Chairs, Maharaja Couple Sofa, Cold Pyro, Dry-Ice Fog, AC/Cooler/Heater, Silent 40 kVA DG, Mobile Toilet Van, 4K Camera/Drone, Interior Designer).
* **Service Images:** Bundled local high-res JPGs in `src/assets/images/` for menu/cakes/events/decor/gifts; Admin image uploader (`imageUpload.ts`) auto-resizes/compresses to WebP/JPEG data URLs and offloads >90 KB payloads to `/mediaAssets/{assetId}` in Firestore (or Firebase Storage when enabled). Gate-to-Stage infra items rely on icons (`lucide-react` / Material Symbols) rather than photos.
* **Pricing Structure:**
  * **Menu/Decor/Gifts:** Base price + MRP (strikethrough savings) + option variant deltas (`priceDelta`) + add-on prices.
  * **Catering (`cateringPricing.ts`):** `(basePerPlate + servingStyleDelta + extraDishCharge) * guestCount + liveCounters + decorAddons + infraCost + staffBatchCharge + dryIceBackup - bulkDiscountPct` with configurable minimum floor (`minQuoteFloor`, default `₹12,000`).
  * **Cake Studio:** `(baseWeight * perKgBase) + tierMultiplier + brandMaterialDeltas`.
* **Packages:** 3 ready-made catering packages (`Intimate Gathering 50`, `Grand Wedding/Sangeet 120`, `Royal Banquet 250+`) editable/toggleable in Admin; plus 3 Combo Deals (`lovedCombos`) on Most Loved page.
* **Selection Functionality & Admin Management:** Full CRUD across `ProductsPricingScreen`, `BulkEventsScreen`, `CakeStudioAdminScreen`, and `PageBuilderStudioScreen`.

---

## 8. BOOKING & QUOTATION SYSTEM

| Capability | Verification Details & Current Status |
| :--- | :--- |
| **Enquiries** | Catering (`CateringBookingView`), Food Exhibition VIP/Presenter (`FoodExhibitionView`), Coming Soon Pre-Book (`ComingSoonShowcase`), Custom Page "Request Quote" (`CustomPageRenderer`). **Critical Gap:** Storefront submissions from unauthenticated visitors save only to browser `localStorage` and do NOT push into Admin's Firestore `/cateringInquiries` or `/workspaceModules/catering`. |
| **Booking Workflow** | **Food/Cake/Decor/Gifts:** Browse -> Customize/Select Variant -> Cart Drawer -> Fulfillment (Delivery/Pickup slot) -> Customer Info -> Place Order -> Tracking Page (`OMS-XXXX`). **Catering:** 4-Step Builder -> Token Mode & Policy Consent -> Submit (`CAT-XXXX`) -> Local confirmation + optional WhatsApp handoff. |
| **Cart & Selected Services** | Cart persists in `localStorage` (`oms_storefront_cart_v1`). Catering items (Counters, Dishes, Decor, Gate-to-Stage Infra, Crew/Chef/Partner/Organiser) live inside `CateringBookingView` local component state (separate from CartDrawer). |
| **Quantity & Pricing Calculations** | Real-time calculation verified in `CartDrawer.tsx`, `PosBillingScreen.tsx`, and `cateringPricing.ts`. Supports bulk guest-count tiers (`100+` -> 5%, `250+` -> 10%, `500+` -> 15% default) and `extraDishPerGuestFee` beyond `includedDishesCount` (default 4). |
| **Discounts** | Storefront & POS support Promo Codes (`campaigns` with min subtotal & category scope), Scoop Loyalty Point redemptions (`loyaltyRules.ts` — configurable points-per-rupee, min points, max % bill cap), and POS manual % or ₹ discount. Catering supports automatic guest-tier % discounts. |
| **GST Calculations** | **POS & Analytics Only:** Configurable `gstRatePercent` (default `5%`) splits into CGST (`2.5%`) + SGST (`2.5%`) on POS Billing (`PosBillingScreen.tsx`), Thermal/A4 Invoices (`ThermalReceipt.tsx`), and Business Metrics reports (`businessMetricsEngine.ts`). **Missing on Website Cart Checkout & Event/Catering Quotations.** |
| **PDF Quotations & Bills** | **`pdfReportEngine.ts` + `ThermalReceipt.tsx`** generate crisp jsPDF **A4 Tax Invoices** (POS/Orders), **Inventory Purchase Shortlists**, and **Admin Bulk & Events Ledger Reports**. **Gap:** No standalone client-facing **Customer Event/Wedding Quotation PDF** generator on `CateringBookingView` or per-inquiry quotation PDF export with itemized terms & tax breakup. |
| **Booking Confirmation** | Instant client UI confirmation banners + `wa.me` deep link pre-filled with inquiry/cake details. No automated email/SMS/cloud push confirmation. |
| **Advance & Balance Tracking** | Catering calculates `advancePercent` (default 25%), `advanceAmount`, and `balanceAmount` (`Estimated Total - Advance`) at quote time and snapshots `advancePaymentMode`. **Gap:** No ledger to record **partial payments, milestone installments, actual collected advance receipts, or final balance settlement** after booking. |

---

## 9. VENDOR MANAGEMENT

Audit of supplier, partner, chef, organiser, and infrastructure vendor capabilities across `InventoryRecipesScreen.tsx`, `FoodExhibitionAdminScreen.tsx`, and `BulkEventsScreen.tsx`:

| Sub-Feature | Status | Findings in Code |
| :--- | :--- | :--- |
| **Vendor Registration** | **Not Implemented** | No vendor self-registration portal, onboarding KYC (PAN/GST/Bank details), or vendor user role in `AuthContext` / `firestore.rules`. (Exhibition *Taste Presenter Applications* exist in `FoodExhibitionView`, which is event-specific only.) |
| **Vendor Profiles** | **Partially Implemented (Split)** | Two siloed mechanisms exist: (1) **Raw Material Seller Quotes** (`MaterialSellerQuote` on `Ingredient` storing `sellerName`, `sellerPhone`, `pricePerUnit`, star `rating`, `notes`, `isPreferred`); (2) **Hospitality Profiles** (`CateringPartnerBrand`, `MasterChefProfile`, `EventOrganiserProfile`) managed in `FoodExhibitionAdminScreen.tsx` and selectable by guests during catering booking. |
| **Vendor Categories** | **Partially Implemented** | Partner tiers (`Co-Host Partner`, `Royal Catering Partner`, `Luxury Decor & Hospitality`, `Artisanal Beverage Ally`) + internal infra categories exist; no general event vendor directory (Florists, Tent Houses, DJ/Sound, Photographers, Pandits, Transport/Fleet, Security). |
| **Vendor Assignment** | **Partially Implemented** | Internal **Handling Teams** (`CateringTeam`) can be auto-assigned or manually assigned to `BulkInquiry` by date capacity (`assignTeamToBulkInquiry`). Customer-selected Partner Brand/Chef/Organiser strings are stored on `BulkInquiry`, but there is **no admin multi-vendor dispatch/PO assignment matrix** per event. |
| **Vendor Pricing** | **Partially Implemented** | Raw material ingredients store multi-seller price quotes (`unitPriceInr`) with comparison sorting by Rating or Price (`InventoryRecipesScreen`). **Event/Wedding sub-vendor cost vs client selling rate (margin tracking)** does not exist. |
| **Vendor Payments** | **Not Implemented** | No vendor payable ledger, purchase orders (POs), advance/balance payout tracking to florists/tent/DG/camera vendors, or TDS/invoice reconciliation. |
| **Vendor Availability** | **Partially Implemented (Internal Teams Only)** | `cateringCapacity.ts` enforces capacity and double-booking conflict checks across internal `CateringTeam` crews by `eventDate`. External Partner Brands, Master Chefs, Event Organisers, and Gate-to-Stage equipment inventory (e.g., only 2 Maharaja sofas or 1 DG van available) have **no date-based stock/availability locking**. |

---

## 10. FIREBASE & DATABASE AUDIT

### 10.1 Connected Firebase Services (`src/firebase.ts`, `firebase-applet-config.json`)
* **Firebase App & Web SDK:** Initialized with project config + env overrides (`VITE_FIREBASE_*`).
* **Cloud Firestore (Named Enterprise Database):** Connected to named database ID `ai-studio-landingpagewitha-ad46b1e5-6c81-4dde-b71f-200c52b0e35b` (`getFirestore(app, effectiveDatabaseId)`).
* **Firebase Authentication:** Google Sign-In (`GoogleAuthProvider` with `select_account`) + Email/Password.
* **Firebase Storage:** `getStorage(app)` initialized, gated behind runtime toggle `settings.googleBucketConfig.enabled` (default `false` in `.env.example`, `VITE_GOOGLE_STORAGE_ENABLED=false`). When disabled, large assets offload into Firestore `/mediaAssets/{assetId}` chunks (`<= 680 KB` chars).
* **Firebase Cloud Functions:** **NONE** (`functions/` directory does not exist; `firebase.json` does not exist).

### 10.2 Firestore Collections, Document Structures & Relationships
All schemas are strictly enforced by `firestore.rules` (and documented in `firebase-blueprint.json`):

1. **`/users/{userId}`**
   * *Fields:* `uid`, `email`, `displayName`, `role` (`Store Owner | Outlet Manager | Kitchen Lead | POS Cashier | Customer`), `customRole?`, `outletId?`, `inviteId?`, `photoURL?`, `phone?`, `birthday?`, `locality?`, `createdAt`, `updatedAt`.
   * *Relationships:* Links auth UID to RBAC role & outlet scope; optionally links to `/staffInvites/{inviteId}`.
2. **`/staffInvites/{inviteId}`** (Deterministic ID from normalized email via `emailToInviteId`)
   * *Fields:* `email`, `name`, `role`, `customRole?`, `outletId`, `active`, `invitedBy`, `createdAt`, `updatedAt`.
3. **`/workspaceModules/{moduleKey}`** (11 partitioned module docs: `outlets`, `menu`, `orders`, `inventory`, `customers`, `marketing`, `catering`, `reviews`, `staffRoles`, `seoSocial`, `settings`)
   * *Fields:* `moduleKey`, `payload` (map containing module state arrays/objects), `updatedBy`, `updatedAt`.
   * *Public vs Staff Split:* `settings`, `menu`, `outlets`, `catering`, `reviews` are **publicly readable**; `orders`, `inventory`, `customers`, `marketing`, `staffRoles`, `seoSocial` are **staff-only**.
4. **`/orders/{orderId}`** (Atomic per-order documents synced by `OmsContext`)
   * *Fields:* `orderId`, `outletId`, `channel`, `fulfillment`, `customerName`, `customerPhone?`, `address?`, `itemsSummary`, `items[]`, `promoCode?`, `pointsRedeemed?`, `loyaltyDiscount?`, `total`, `status` (`Queued | Preparing | Ready | Delivering | Completed | Cancelled`), `paymentMethod`, `createdAtIso`, `prepMinutesElapsed`, `createdByUid`, `updatedByUid`, `cancelledAtIso?`, `cancelledBy?`, `cancelReason?`, `lastEditedAtIso?`, `lastEditedBy?`, `reprintCount?`, `editHistory?[]`, `createdAt`, `updatedAt`.
5. **`/cateringInquiries/{inquiryId}`** *(Defined in `firestore.rules` & `firebase-blueprint.json`)*
   * *Fields:* `inquiryId`, `customerName`, `customerPhone`, `customerEmail?`, `eventType`, `eventDate`, `guestCount`, `estimatedAmount`, `advancePaid?`, `status`, `assignedTeamId?`, `notes?`, `customerUid?`, `createdAt`, `updatedAt`.
   * ***CRITICAL FINDING:*** Defined in rules & blueprint, **but ZERO source files in `src/` currently read from or write to `/cateringInquiries`!** Catering inquiries are instead embedded inside `/workspaceModules/catering`.
6. **`/trustCredentials/{credId}`**
   * *Fields:* `title`, `category`, `registrationNo`, `issuingAuthority`, `issueDate`, `validUntil`, `description`, `verified`, `showOnLandingPage`, `featuredOnHome?`, `pdfDataUrl?`, `pdfFileName?`, `pdfSizeKb?`, `uploadedAt?`, `updatedBy?`, `updatedAt?`.
   * ***DISCREPANCY:*** Actively used in `OmsContext.tsx` and validated in `firestore.rules` (lines 663–696), **but missing from `firebase-blueprint.json`**.
7. **`/mediaAssets/{assetId}`**
   * *Fields:* `dataUrl` (max 700,000 chars), `byteLength`, `mimeType`, `updatedBy`, `updatedAt`. Publicly readable; staff-writable (`cloudSync.ts` offloads base64 images >90 KB here).
8. **`/plannerTasks/{taskId}`**
   * *Fields:* `title`, `category`, `priority`, `status`, `startDate`, `endDate`, `timeSlot?`, `assignee`, `outletName`, `notes?`, `createdByUid`, `createdByName`, `createdAt`, `updatedAt`.
9. **`/teamMessages/{messageId}`**
   * *Fields:* `channel`, `senderUid`, `senderName`, `senderRole`, `senderPhoto?`, `targetRecipient`, `isDirective`, `text`, `audioData?`, `audioDurationSec?`, `acknowledgedBy[]`, `createdAt`.
10. **`/storeConfig/{configId}`** (`main`)
    * *Fields:* `storeName`, `tagline`, `primaryColor`, `secondaryColor`, `heroOverlayPreset`, `heroOverlayOpacity`, `heroAutoplaySeconds`, `outletCount`, `updatedBy`, `updatedAt`. Publicly readable; Owner-writable.
11. **`/adminSessions/{sessionId}`**
    * *Fields:* `uid`, `email`, `displayName`, `role`, `signedInAt`. Create-only audit log for verified staff; readable only by Admins; updates/deletes denied.
12. **`/vaultSecurity/{docId}`** (`config`) & **`/integrationVault/{entryId}`**
    * *Fields:* `lockEnabled`, `passcodeHash`, `updatedBy`, `updatedAt`; and `shortName`, `category`, `description`, `keyReference`, `envVarName?`, `endpointOrDomain?`, `expiryDate?`, `enabled`, `updatedBy`, `updatedAt`. Owner-only (`isAdmin()`).
13. **`/menuItems/{itemId}`**
    * Defined in `firestore.rules` and `firebase-blueprint.json`, **unused by `src/`** (menu items live inside `workspaceModules/menu`).
14. **`/test/connection`**
    * Probed once on startup in `src/firebase.ts:179` (`getDocFromServer`); caught silently when denied by `firestore.rules` default-deny (`allow read, write: if false`).

### 10.3 Security Rules Audit (`firestore.rules` & `storage.rules`)
* **Firestore Rules (`firestore.rules` — 739 lines):**
  * Passes `@firebase/eslint-plugin-security-rules` (`npx eslint firestore.rules` exited with code 0, zero warnings/errors).
  * Enforces default-deny fallback (`match /{document=**} { allow read, write: if false; }`).
  * Requires verified email (`request.auth.token.email_verified == true`) for all writes and private reads.
  * Prevents self-role escalation (`isSelfValidUserCreate` forces `'Customer'` unless verified `staffInvites` match or bootstrapped owner email) and forbids cross-user PII reads.
  * Enforces outlet-scoped updates for staff (`outletMatchesUser` checks `users/{uid}.outletId`) and terminal state locking (`Completed`/`Cancelled` orders cannot be modified by non-Owner staff).
  * **Schema / Code Mismatches Found:**
    1. `AuthContext.tsx:414` & `AuthContext.tsx:1363` fallback `outletId: 'out_renukoot'`, whereas seed outlets use `'outlet-01'`, `'outlet-02'`, `'outlet-03'` (`AuthContext` normalizes `'out_renukoot' -> 'outlet-01'` on invite reads, creating subtle inconsistency on revoked user docs).
    2. `firestore.rules` expects `/cateringInquiries` status `'New' | 'Quoted' | 'Confirmed' | 'Completed' | 'Cancelled'`, while `oms.ts` uses `'New Inquiry'` (and omits `'Cancelled'`).
    3. `firestore.rules:235` allows `Customer` to create `/orders/{orderId}` only with `status == 'Queued'`, **whereas `OmsContext.tsx:2528` (`createPosOrder`) creates ALL new orders (including Website checkout) with `status: 'Preparing'`**! Thus, even a signed-in verified customer placing a Website order gets `PERMISSION_DENIED` on `/orders/{docId}`!
    4. `OmsContext.tsx` debounced `workspaceModules` sync catches permission errors silently or pauses on quota limits, masking multi-user concurrency issues because 11 giant JSON blobs (`workspaceModules/*`) overwrite entire arrays (`orders`, `customers`, `inventory`, `catering`) on last-writer-wins!
* **Storage Rules (`storage.rules` — 48 lines):**
  * Public read for `mediaAssets/{allPaths=**}`, 10 MB image/video/PDF size validation for staff writes, and 5 MB photo upload scoped to `/users/{userId}/{fileName}` for signed-in verified users.

---

## 11. NOTIFICATIONS & COMMUNICATION

| Channel | Implementation Status | Verified Technical Mechanism |
| :--- | :--- | :--- |
| **WhatsApp Integration** | **Partially Implemented (Hybrid Cloud API + Manual `wa.me`)** | **1) Server-to-Cloud API (`server.ts`):** `POST /api/whatsapp/send-invoice-pdf` uploads POS A4 PDF bills to Meta Graph API `v21.0` (`/{phoneId}/media`) and dispatches a `document` message (plus optional template) if `WHATSAPP_CLOUD_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` are set in server `.env`. `GET/POST /api/whatsapp/webhook` verifies challenge tokens & HMAC-SHA256 signatures, returning `200 OK` without persisting incoming replies or delivery receipts. **2) Manual Deep-Links:** Birthday Cards, Catering Quotes, Cake Studio, Food Exhibition, Order Tracking, Footer, and Closed Notices open `https://wa.me/{phone}?text=...` in browser. **POS Fallback:** Copies A4 invoice PNG to clipboard (`Ctrl+V` paste in WhatsApp Desktop) + hosts PDF at `/api/invoices/:token/:filename` for background download. |
| **Email Integration** | **Partially Implemented (Firebase Auth Emails Only)** | Firebase Auth sends Email Verification & Password Reset emails natively (`sendEmailVerification`, `sendPasswordResetEmail`). **Zero** transactional email service (SMTP, SendGrid, Resend, Nodemailer) exists for order receipts, catering quotes, invoices, or marketing campaigns. |
| **SMS Integration** | **Not Implemented** | No Twilio, MSG91, Fast2SMS, or Firebase Phone OTP integration exists. (`Email & SMS` exists only as a static dropdown string on `Campaign.channel`.) |
| **Push Notifications** | **Not Implemented** | No Firebase Cloud Messaging (`firebase/messaging`), no VAPID keys, no Web Push or service worker. (`App Push` is only a static label in Marketing Campaigns.) |
| **Customer Offers & Promotional Messages** | **UI + Client Promo Validation Only** | Admins create `Campaign` promos (`OFFERCODE`, min subtotal, category scope) validated live in `CartDrawer`. Birthday Auto-Wish Scheduler config (`enabled`, `autoSendTime`, quotes, theme) renders HD Canvas PNGs and opens manual `wa.me` links — **there is no background scheduler/cron** to auto-send at `autoSendTime`. |

---

## 12. PAYMENT & BILLING

* **Payment Gateway Integration:** **Not Implemented.** `.env.example` contains placeholder keys (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `PHONEPE_MERCHANT_ID`, `PHONEPE_SALT_KEY`, `PHONEPE_SALT_INDEX`), and `ApiLicenseVaultScreen` shows placeholder hints for Razorpay, **but no Razorpay, PhonePe, Paytm, or Stripe SDK, script loader, backend order creation endpoint, or webhook signature verifier exists anywhere in the project.**
* **Online Payment Functionality:**
  * Storefront (`CartDrawer`) and Catering (`CateringBookingView`) allow choosing payment method labels (`UPI`, `Card`, `Cash` / `UPI Advance Lock`, `Card / NetBanking`, `Cash Token at Outlet`), immediately confirming the order/inquiry without charging money.
  * POS & Thermal Receipts (`thermalCodes.ts` + `ThermalReceipt.tsx`) generate real **NPCI-compliant UPI QR codes** (`upi://pay?pa=...&pn=...&am=...&cu=INR&tn=...`) using `qrcode` so walk-in/table customers can scan & pay via GPay/PhonePe/Paytm, with **manual** cashier confirmation.
* **Invoice Generation:** **Implemented & Working (POS & Orders).** Generates 80mm TVS / 58mm thermal canvas previews + printable thermal slips, A4 multi-line Tax Invoices (`jsPDF`, CGST/SGST breakup, GSTIN, FSSAI, UPI QR, Feedback QR, dynamic occasion greeting quotes), and Item Barcode Sticker PDFs (`BarcodeStickerModal.tsx`).
* **Payment Status & Transaction Records:** **Missing.** `Order` stores only `paymentMethod` (`'UPI' | 'Card' | 'Cash' | 'Online Paid'`), with **no `paymentStatus`** (`Pending | Paid | Partially Paid | Refunded`), no UTR/Razorpay transaction ID field, no catering advance/installment payment receipt records, and no cash-drawer / shift settlement reconciliation.

---

## 13. THIRD-PARTY INTEGRATIONS

| Service / Library | Purpose | Verified Status |
| :--- | :--- | :--- |
| **Firebase Auth & Firestore** | User/Admin Auth, RBAC, real-time workspace sync, orders, chat, tasks, credentials | **Active & Connected** (via `firebase-applet-config.json`) |
| **Firebase Storage** | Cloud asset bucket for media >90 KB | **Implemented, Disabled by Default** (`googleBucketConfig.enabled: false`; requires Blaze bucket activation & CORS setup) |
| **Meta WhatsApp Cloud API (`v21.0`)** | Direct POS A4 PDF invoice send + webhook listener | **Conditional (Implemented in `server.ts`)** — requires `WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` in `.env`; falls back to `wa.me` |
| **Google Maps (`@vis.gl/react-google-maps`)** | Interactive flagship/branch map & admin coordinate picker | **Conditional** — renders interactive map when `VITE_GOOGLE_MAPS_API_KEY` is supplied; otherwise renders Google Maps HTTPS Embed `<iframe>` + coordinate/directions cards |
| **YouTube Embed** | Upcoming Live Studio teaser videos (`ServiceControls`) | **Implemented** (`youtube-nocookie.com/embed/...` parser) |
| **Google Fonts & Material Symbols** | Typography (`12 fonts`) & UI icons | **Active** (CDN in `index.html`) |
| **jsPDF, AutoTable, PDF.js, QRCode** | Client PDF generation, canvas thumbnail/viewer, QR & barcode slips | **Active & Working** |
| **Windows Local Print Bridge (`pcPrinterBridge.ts`)** | Direct silent printing to TVS/thermal printers via localhost port `18181` | **Client Helper Ready** (requires Windows user to download & execute generated PowerShell `.cmd` bridge locally) |
| **Gemini AI (`@google/genai`)** | Declared in `package.json` & `.env.example` | **Not Integrated** (0 imports) |
| **Razorpay / PhonePe** | Declared in `.env.example` | **Not Integrated** (0 SDK/API code) |

---

## 14. MOBILE & RESPONSIVE DESIGN

* **Desktop Compatibility:** Full widescreen support (fixed 260px admin sidebar + responsive multi-column grids, sticky quotation folios, split-view POS/KDS/Cake Studio).
* **Mobile Responsiveness:** Strong Tailwind responsive breakpoints (`sm:`, `md:`, `lg:`, `xl:`), slide-over mobile drawer navigation (`LayoutShell` & `StorefrontHeader`), touch-friendly modals, and scrollable category/nav ribbons.
  * *Minor Caveats:* High-density data tables (`OverviewKpiDetailView`, `CustomersLoyaltyScreen`, `ReportsAnalyticsScreen`, `PlannerChatScreen` 14-day Gantt chart) rely on horizontal scroll containers (`overflow-x-auto`) on narrow phones (`< 390px`), and `CateringBookingView` / `PosBillingScreen` have dense stacked forms.
* **Tablet Compatibility:** `md:` and `lg:` grid transitions adapt cleanly for iPad/Android POS tablets (2-column POS split collapses cleanly below `lg`).
* **Android Application Readiness:** **Conceptual Label Only.** `OrderChannel` includes `'Android App'`, and `.gitignore` contains Android ignore patterns, **but no Android/Kotlin, React Native, Flutter, Capacitor, or TWA wrapper exists in the repository.**
* **PWA Support:** **Not Implemented.** No `manifest.json` / `site.webmanifest`, no Service Worker (`sw.js`), no offline tile caching or install prompt (`beforeinstallprompt`), and no app icon bundle.

---

## 15. SECURITY & PERFORMANCE

### 15.1 Security Findings
1. **Strong RBAC Firestore Rules (`firestore.rules`):** Default-deny, email-verification gating, anti-escalation user creation/update rules, path regex validation, string length caps, request timestamp checks, and immutable `/adminSessions` audit logs.
2. **Hardcoded Owner Emails & Client Vault Passcode Weakness:**
   * Bootstrapped owner emails are embedded in client bundle (`src/firebase.ts`) and `firestore.rules`.
   * **`ApiLicenseVaultScreen.tsx:64` hardcodes a 6-digit default passcode in client JS** (hashed client-side with a static salt `'oms_vault_v1:'` and checked in React state before subscribing to `/integrationVault`). While Firestore `/integrationVault` itself requires `isAdmin()` (Store Owner), an owner opening dev-tools can bypass the UI PIN screen or inspect the default PIN in source.
   * **Vault Keys Are Non-Functional Documentation:** Keys stored in `ApiLicenseVaultScreen` sit in Firestore and are **not** used by Express (`server.ts`) or external integrations.
3. **Unauthenticated Express Cake Endpoints (`server.ts:617–714`):**
   * `POST /api/cake-designs/host-image`, `GET /api/cake-designs/image/:filename`, `GET /api/cake-designs/submissions`, and `POST /api/cake-designs/submissions` have **no authentication, no rate-limiting, and no CAPTCHA**. Anyone can POST up to 12 MB JSON images or flood `submissions.json` (capped at 120 records, FIFO evicting legitimate customer cake designs!).
4. **Admin Staff Authentication on Express Invoice APIs (`server.ts:183–267`):** `POST /api/invoices/host-pdf` and `POST /api/whatsapp/send-invoice-pdf` properly verify Firebase ID Tokens via Google Identity Toolkit + check `/users/{uid}` role (`isAuthorizedAdmin`), while `GET /api/invoices/:token/:filename` uses a random 12-byte hex token.
5. **Monotonic Order Lock Timer Bypassable on Client (`orderLockTimer.ts`):** Uses `localStorage` high-water marks (`oms_clock_hwm_v1`, `oms_order_lock_reg_v1`), which can be cleared/edited in browser devtools by a tech-savvy user if not enforced server-side.
6. **XSS / Safe Bindings:** React JSX escapes user text cleanly; Google Maps iframe parser (`parseGoogleMapEmbedInput`) strictly allowlists `https://www.google.com/maps...` / `maps.google.com` without `dangerouslySetInnerHTML`.

### 15.2 Performance Findings
1. **Large Monolithic Modules & State Blob (`OmsContext.tsx`):** Total codebase is **75,598 lines** across `src/`. `OmsContext.tsx` (5,103 lines), `BulkEventsScreen.tsx` (4,927 lines), `SettingsRolesScreen.tsx` (4,743 lines), `PosBillingScreen.tsx` (3,702 lines), `pdfReportEngine.ts` (2,888 lines), and `ThermalReceipt.tsx` (2,418 lines) are heavily monolithic.
2. **Code-Splitting Absence:** `src/App.tsx` statically imports `StorefrontPreviewScreen` and `AdminLoginScreen` + all 20 admin screens via `LayoutShell` (`App.tsx` does NOT use `React.lazy()` / `Suspense`). Initial visitor loads bundle admin-only heavy libraries (`jspdf`, `jspdf-autotable`, `pdfjs-dist`, all 20 admin screens) unless lazy-loaded.
3. **`workspaceModules` Snapshot Amplification:** Storing entire arrays (`orders`, `customers`, `catering`, `menu`) inside single Firestore documents (`<= 1 MB` Firestore limit) causes every single edit to re-serialize, fingerprint, diff, and rewrite an entire module document (`450ms` debounce). As orders/customers/images grow, documents risk hitting Firestore's 1 MiB limit or exhausting Spark free-tier 20k daily writes quickly (already requiring `quotaPausedRef` mitigation).
4. **LocalStorage 5 MB Pressure:** Even with 3-tier fallback stripping (`OmsContext.tsx:1948–1985`), duplicating `oms_admin_state_v3` alongside `oms_media_cache_*`, `oms_storefront_orders_v1`, etc. puts pressure on browser `localStorage`.
5. **101 Unreferenced Public Assets:** `public/assets/aistudio/` ships ~101 unused screenshots into every build (`dist/assets/aistudio/`).

---

## 16. TESTING & BUGS

* **Automated Testing Status:** **0% Coverage.** There are **zero** unit tests, integration tests, or E2E tests (`*.test.*`, `*.spec.*` files do not exist; no Vitest, Jest, Playwright, or Cypress configured). Only `security_spec.md` documents manual adversarial rule tests ("The Dirty Dozen").
* **Compiler & Linter Status (Verified Run):**
  * `npm run lint` (`tsc --noEmit`): **Passed (0 errors)**.
  * `npx eslint firestore.rules`: **Passed (0 errors)**.
  * *Gap:* ESLint is **not** configured to lint `src/**/*` (`eslint.config.mjs` explicitly ignores `src/**/*`).

### Known Bugs, Incomplete Functions & Verified Discrepancies
1. **Website Order `PERMISSION_DENIED` on Firestore `/orders` (`OmsContext.tsx:2528` vs `firestore.rules:152,235`):** `createPosOrder` sets `status: 'Preparing'` on all new orders. `firestore.rules` requires `Customer` creates on `/orders` to have `status == 'Queued'`. Therefore, signed-in verified customers creating website orders fail Firestore writes silently (`Atomic /orders/... write skipped`).
2. **Public Storefront Submissions Isolated in Visitor Browser (`localStorage` Trap):** Unauthenticated storefront guests submitting **Catering Bookings**, **Food Exhibition Registrations/Votes**, **Reviews**, or **Coming Soon Pre-Books** only mutate their own browser's `localStorage` (`OmsContext` blocks cloud writes when `!isAuthorizedAdmin`). Store Owners in another browser **never receive these inquiries or orders**.
3. **Catering Status Enum Mismatch (`types/oms.ts` vs `firestore.rules`):** TypeScript defines `BulkInquiry.status` as `'New Inquiry' | 'Quoted' | 'Confirmed' | 'Completed'` (missing `'Cancelled'`), whereas `firestore.rules` `/cateringInquiries` requires `'New' | 'Quoted' | 'Confirmed' | 'Completed' | 'Cancelled'`.
4. **`/cateringInquiries` & `/menuItems` Dead Firestore Rules:** Defined in `firestore.rules` and `firebase-blueprint.json`, but `OmsContext` reads/writes `workspaceModules/catering` and `workspaceModules/menu` instead.
5. **Blueprint Drift (`firebase-blueprint.json`):** Actively used `/trustCredentials/{credId}` collection is missing from `firebase-blueprint.json`.
6. **Outlet ID Fallback Mismatch (`AuthContext.tsx`):** Hardcodes `'out_renukoot'` fallback in 4 places (`lines 414, 1028, 1219, 1363`) while seed outlets use `'outlet-01'`.
7. **Synthetic/Seeded Analytics Mixing (`businessMetricsEngine.ts` & `OverviewScreen.tsx`):** Overview revenue (`baseSales`) and 90-day / 12-month history combine real `orders` with deterministic synthetic jitter multipliers over static seed numbers (`outlet.baseSales`) — potentially misleading reviewers as pure real-time accounting totals.
8. **Ephemeral Server Storage (`server.ts`):** `.tmp_invoices/` and `.tmp_cake_designs/submissions.json` live on local container disk and disappear upon redeployment/restart.
9. **Simulated Stage Tracking Button Visibility:** `OrderTrackingView` accepts `isAdminPreview` to advance steps locally, and `StorefrontPreviewScreen` defaults `storedOrders` to `localStorage` without guaranteeing server-side sync for guest orders.

---

## 17. MISSING FEATURES & DEVELOPMENT GAPS

Evaluating **One More Scoop** against a **complete, end-to-end Event & Wedding Planning Business** (beyond a single bakery/catering stall):

| Domain | Current State in One More Scoop | Missing Features & Production Gaps |
| :--- | :--- | :--- |
| **1. Customer Portal** | Account modal (`Orders`, `Favourites`, `Profile`) + `OrderTrackingView` (food orders only) | Dedicated authenticated **Client Event Portal** to view booked events, track milestone checklists, approve itemized event proposals, view payment ledger (advance/balance), sign digital contracts, and message assigned event planner. |
| **2. Event Types & Sub-Events** | Single-date `BulkInquiry` with 8 occasion tags & 6 tradition tags | **Multi-day / Multi-function Wedding Hierarchy** (Parent Wedding -> Child Functions: Roka, Haldi, Mehendi, Sangeet, Baraat, Pheras/Nikkah/Vows, Reception), each with independent venue, timing, guest count, menu, and setup crew. |
| **3. Wedding Rituals & Timeline** | 1-line cultural setup notes (`CATERING_TRADITIONS`) | **Run-of-Show (ROS) Minute-by-Minute Itinerary**, ceremony checklist (Pandit/Qazi/Priest/Granthi, Samagri, Varmala, Doli, Baraat brass band/ghori), and crew call-sheet generator. |
| **4. Vendor Management** | Ingredient supplier price quotes + static showcase profiles for Partners/Chefs/Organisers | Complete **Vendor Ecosystem**: Vendor registration/KYC, categories (Tent, Florist, Sound/DJ, Anchor/MC, Makeup, Mehendi, Transport, Security), Vendor RFQ/Quotation capture, Purchase Orders (PO), Event Assignment, Availability Calendar, Vendor Payout Ledger (Advances/TDS/Balance). |
| **5. Venue Management** | `venueType` radio + free-text `venue` string | **Venue Directory & Lock Calendar**, Hall/Lawn dimensions & capacity rules, Venue Floorplan / Stage & Seating Layout designer, Power/Water/Kitchen Load specs, Venue Inspection & Pre-Event Recce checklist. |
| **6. Catering & Menu** | 88/50 café items, 6 live counters, custom dish checklist on catering form | Full **Multi-Course Banquet Menu Engine** (Welcome Drinks, Chaat, Starters, Main Course Indian/Continental/Chinese, Breads, Desserts, Midnight Snacks), Per-Plate Costing / Margin Calculator, Tasting Session scheduler & feedback tracker, Per-guest wastage/consumption estimator. |
| **7. Decor & Theme Planning** | 6 retail decor kits + 23 Gate-to-Stage infra items | Color-board / Moodboard builder, **Equipment Rental Inventory Lock** (preventing double-booking same Maharaja Sofa, Chandeliers, or 40kVA DG van on the same date), Setup/Teardown crew schedule, Site Damage inspection photo log. |
| **8. Photography, Entertainment & Artists** | 1 infra line item (`Candid + 4K Video + Drone`) | Dedicated **Media & Artist Booking** (DJ, Live Band, Folk Dancers, Celebrity/Emcee, Photographer deliverables tracker: Pre-wedding, Teaser, Album, RAW cloud link delivery SLA). |
| **9. Guest & Hospitality Logistics** | Single `guestCountNumber` integer | **Guest List & RSVP Management** (CSV/WhatsApp invite + RSVP link, Veg/Jain/Allergy counts), **VIP Table & Seating Assignment**, Hotel Rooming Matrix, Airport/Station Pickup & Fleet Dispatch schedule, Welcome Hamper room drop tracking. |
| **10. Quotations & Contracts** | Live estimator + `wa.me` handoff + 1 policy checkbox | Branded **Multi-Page Client Quotation PDF** with GST breakup & versioning (`v1, v2`), Formal **Terms & Cancellation Policy Contract**, Digital E-Signature / OTP acceptance stamp, Revision diff log. |
| **11. Payments & Accounting** | Radio labels only on website; UPI QR on POS | Live **Razorpay / PhonePe Online Checkout** + Webhooks, Split Installment Schedule (25% Token, 50% Pre-Event, 25% Settlement), Automated Payment Receipts, **Per-Event P&L** (Revenue vs Vendor Cost + Raw Material + Crew Overtime + Transport = Net Profit). |
| **12. Inventory & Equipment Rentals** | Perishable kitchen ingredient stock & expiry tracking | **Reusable Non-Perishable Asset Inventory** (Chafing dishes, crockery, chairs, carpets, sofas, LED trusses, coolers, DG) with Outward Dispatch Challan -> Return Count -> Breakage/Shortage Billing. |
| **13. Team & Task Operations** | Global `PlannerChatScreen` 14-day Gantt & Team Chat | **Event-Linked Task Templates** (auto-generate T-30d, T-7d, T-1d, Event Day tasks on booking confirmation), Crew Attendance / Shift Check-in, Field Coordinator Mobile Checklist view. |
| **14. Notifications & CRM** | Manual `wa.me` links + POS single Graph API endpoint | Automated **Event Reminders** (T-7 days balance due, T-1 day vendor call-sheet), **Multi-Channel Transactional Alerts** (WhatsApp Template + Email + SMS) on booking confirmation, status changes, and payment receipts; real Wedding Lead CRM pipeline (Stage funnel, Follow-up reminders, Lost reason). |
| **15. Analytics & Reporting** | Outlet retail sales + synthetic historical projections | Real **Event Profitability Report**, Booking Conversion Funnel, Season/Muhurat Demand Heatmap, Vendor Spend vs Budget Variance, and True Cashflow (Receivables vs Payables) replacing synthetic `baseSales` extrapolations. |
| **16. Security & Scalability** | Monolithic `workspaceModules` JSON blobs + local-only guest writes | Public-to-Cloud submission pipeline (Cloud Function or authenticated Express API writing directly to `/orders` and `/cateringInquiries`), `React.lazy` route splitting, removing client vault default PIN, and migrating media completely out of `localStorage`/Firestore documents into Firebase Storage. |

---

## 18. DEVELOPMENT PRIORITY

### 🔴 High Priority (Critical Blockers Before Live Production)
1. **Fix Public Storefront -> Cloud Firestore Submission Pipeline:** Route storefront Orders (`/orders`), Catering Bookings (`/cateringInquiries`), Cake Blueprints, Reviews, and Exhibition Registrations through verified Express API endpoints or Firebase Cloud Functions (using Firebase Admin SDK) so **unauthenticated website guests' bookings reliably reach the Admin Panel** instead of staying trapped in guest `localStorage`. Fix `createPosOrder` initial status (`'Queued'` vs `'Preparing'`) mismatch with `firestore.rules`.
2. **Integrate Real Payment Gateway (Razorpay / PhonePe):** Build backend `/api/payments/create-order` + `/api/payments/verify` + webhook handler with signature verification; track `paymentStatus`, transaction IDs, and catering installment/balance ledgers.
3. **Client-Facing Catering & Event Quotation PDF + GST Breakup:** Add GST calculation and one-click branded PDF quotation generation in `CateringBookingView` & `BulkEventsScreen`.
4. **Replace Ephemeral Disk Storage (`.tmp_invoices`, `.tmp_cake_designs`) with Firebase Storage:** Persist PDF invoices and custom cake reference photos in cloud storage so container restarts never break links.
5. **Security Hardening:** Add auth/rate-limiting/AppCheck to `/api/cake-designs/*`; remove hardcoded default passcode from client JS (`ApiLicenseVaultScreen.tsx`); verify Admin access & Vault PIN on backend.
6. **True Data Integrity in Analytics:** Separate real Firestore-backed order/event totals from synthetic `baseSales`/seasonal jitter projections in `OverviewScreen` and `businessMetricsEngine.ts`.

### 🟡 Medium Priority (Core Wedding & Event Business Expansion)
1. **Vendor Management Module:** Dedicated Vendor Directory, Vendor Categories, Event-to-Vendor Assignment, Vendor Costing/POs, and Vendor Payout Tracking.
2. **Multi-Function Wedding Sub-Events & Run-of-Show Timeline:** Support parent Wedding projects with child ceremony events (Haldi, Mehendi, Sangeet, Wedding, Reception) and crew itineraries.
3. **Equipment & Infrastructure Availability Locking:** Prevent double-booking of limited Stage/Sofa/AC/DG/Camera inventory across overlapping event dates.
4. **Transactional Email, SMS & Automated WhatsApp Triggers:** Wire Resend/Nodemailer + Meta WhatsApp templates + SMS OTP/alerts for booking confirmations, payment receipts, and balance reminders.
5. **Customer Event & Booking Portal:** Extend `OrderTrackingView` / `AccountModal` so event hosts can track Catering/Wedding quotes, milestones, advance receipts, and pay remaining balance online.
6. **Codebase Refactoring & Performance:** Split `OmsContext.tsx` (5.1k lines) into domain-focused contexts/hooks; lazy-load Admin screens (`React.lazy`) and strip the 101 unused screenshots in `public/assets/aistudio/` and unused `CustomerFeedbackSection.tsx` / `@google/genai`.

### 🟢 Future Enhancements (Scale, Intelligence & Ecosystem)
1. **Event-Specific P&L, Expense Ledger & Breakage/Return Challan Engine** for rented decor/equipment.
2. **Guest RSVP Microsite, Digital Seating Chart & Hotel/Transport Logistics** for destination weddings.
3. **Mobile App / PWA Packaging:** Add `manifest.json`, Service Worker offline caching, and FCM Push Notifications (plus optional Capacitor/TWA Android build for POS & field staff).
4. **AI Event Concierge & Smart Menu Planner:** Wire `@google/genai` via server-side `/api/ai/*` routes for instant wedding budget estimation, menu pairing, and multilingual WhatsApp replies.
5. **Automated Test Suite & CI/CD:** Add Vitest unit tests (`cateringPricing`, `loyaltyRules`, `outletHours`), Firestore Emulator security rule tests ("Dirty Dozen"), and Playwright E2E checkout/POS tests.

---

## 19. FINAL DEVELOPMENT SUMMARY

**One More Scoop** has achieved **impressive UI breadth and front-end engineering depth** (75,598 lines of TypeScript/TSX across 20 admin consoles, 15 storefront views, rich canvas/PDF/thermal print engines, a sophisticated interactive Cake Studio, a dynamic Page Builder, multi-theme customization, and a carefully crafted 739-line `firestore.rules` specification).

However, from a production technical standpoint, the project is currently **architecturally split between a strong admin-synced back-office and a `localStorage`-bound public storefront**:
* **What is production-close:** Walk-in POS billing, Thermal/A4 PDF generation, KDS priority boards, Firebase Auth & RBAC invite management, Team Chat & Ops Planner, and Admin-managed Menus/Settings/Services/Trust Credentials.
* **What prevents live commercial launch today:** (1) Public guest orders & catering/event inquiries do not reach the Admin's Firestore database when submitted by unauthenticated visitors; (2) Online payments (Razorpay/PhonePe) are UI-only placeholders; (3) Vendor Management, Multi-Day Wedding Sub-Events, Catering GST/Quotations PDFs, Automated Emails/SMS, and Payment Ledgers are absent; and (4) Express temp files and large monolithic `workspaceModules` JSON documents need refactoring for reliability and scale.

Addressing the **High Priority** items (Server/Cloud Function public submission pipeline + real Payment Gateway + Firebase Storage media + Catering Quotation PDF + Security fixes) will convert One More Scoop from an advanced single-browser/admin-driven prototype into a production-ready cloud commerce and event-management platform.

---

## 20. IMPORTANT TECHNICAL NOTES

1. **Zero Existing Code Modified:** Only this single audit document (`/ONE_MORE_SCOOP_PROJECT_AUDIT.md`) was created. Zero source, rule, config, or asset files were modified.
2. **Verification Methodology & Unverified Runtime Items:**
   * All structural claims, collection names, routes, and calculations were verified directly from source code (`server.ts`, `src/**`, `firestore.rules`, `firebase-blueprint.json`, `storage.rules`, `package.json`).
   * `npm run lint` (`tsc --noEmit`) and `npx eslint firestore.rules` were executed read-only and passed with 0 errors.
   * **Not runtime-tested in this audit:** Live Firebase Firestore deployment quota/runtime behavior against the remote named database, live Meta WhatsApp Cloud API delivery (requires active credentials), live Google Maps API billing/rendering with an active key, and Windows local print bridge (`localhost:18181`) hardware execution.
3. **Key Source Reference Map:**
   * Routing & Shell: `src/App.tsx`, `src/components/LayoutShell.tsx`, `src/screens/StorefrontPreviewScreen.tsx`
   * State & Cloud Sync: `src/context/OmsContext.tsx`, `src/context/AuthContext.tsx`, `src/context/TeamChatContext.tsx`, `src/utils/cloudSync.ts`, `src/firebase.ts`
   * Backend APIs: `server.ts`
   * Security & Schema: `firestore.rules`, `storage.rules`, `firebase-blueprint.json`, `security_spec.md`
   * Event & Catering Engines: `src/components/storefront/CateringBookingView.tsx`, `src/screens/BulkEventsScreen.tsx`, `src/utils/cateringPricing.ts`, `src/utils/cateringCapacity.ts`
   * Billing & PDFs: `src/screens/PosBillingScreen.tsx`, `src/components/ThermalReceipt.tsx`, `src/utils/pdfReportEngine.ts`, `src/utils/thermalCodes.ts`
