# ONE MORE SCOOP — MASTER DEVELOPMENT BLUEPRINT

**Document Type:** Master System Architecture, Data Model & Incremental Implementation Plan  
**Target Codebase:** Existing **One More Scoop** Omnichannel Storefront, POS, Catering & Event Platform  
**Status:** Architecture Blueprint (Pre-Implementation — No Application Code Modified)  
**Verified Baseline:** Inspected directly against live workspace source files (`src/`, `server.ts`, `firestore.rules`, `storage.rules`, `firebase-blueprint.json`, `package.json`)

---

## Executive Architectural Summary

This blueprint defines how the existing **One More Scoop** application evolves into a **Master Dynamic Catalogue & Luxury Event / Wedding Planning Platform** without rewriting, breaking, or discarding existing POS, KDS, Gelato Storefront, Cake Studio, Food Exhibition, or Firebase RBAC infrastructure.

The core architectural mandate is **Single Source of Truth**:

1. **Create Page / Page & Button Studio (`PageBuilderStudioScreen.tsx`) becomes the Central Master Catalogue Builder** (`MASTER PAGE → CATEGORY → SUBCATEGORY → ITEM / SERVICE → OPTIONS / VARIANTS`). Every new service domain (Wedding Planning, Catering, Tent & Mandap, Decoration, Photography, Entertainment, Venues, Hospitality, Cake & Patisserie Showcases, Infrastructure, etc.) is created, structured, styled, priced, and published from this single workspace.
2. **Zero Duplicate Business Records**: Event & Wedding Management, Quotations, Packages, and Customer Storefront views **reference master `catalogueItemId`, `vendorId`, and `venueId` IDs** (storing only price/title snapshots at quotation/booking lock time for financial auditability) rather than cloning disconnected item lists.
3. **Scalable Normalized Firestore Architecture**: Migrates dynamic catalogue pages, categories, items, enquiries, multi-function event projects, vendors, venues, quotations, and payment ledgers out of single-document `workspaceModules` blobs (`settings` / `catering`, which risk hitting Firestore's 1 MiB document ceiling) into dedicated, rule-hardened collections while maintaining backward-compatible sync bridges for legacy screens.

---

## 1. Existing Create Page Architecture (Verified from Source)

Direct inspection of `src/screens/PageBuilderStudioScreen.tsx` (1,784 lines), `src/components/CustomPageRenderer.tsx` (658 lines), `src/utils/customPages.ts` (471 lines), `src/components/PageIconDisplay.tsx` (49 lines), `src/types/oms.ts`, `src/components/LayoutShell.tsx`, `src/components/storefront/StorefrontHeader.tsx`, `src/screens/StorefrontPreviewScreen.tsx`, `src/App.tsx`, and `src/context/OmsContext.tsx` confirms the exact current design:

### 1.1 Data Model & Storage (Current)
- **Type Definitions (`src/types/oms.ts:923-1009`)**:
  - `CustomBuiltPage` stores page metadata, visibility flags (`published`, `showInAdminSidebar`, `showInStorefrontNav`, `showBrandLogo`), button styling (`buttonLabel`, `buttonStyle`, `buttonShape`, `buttonBorderPx`, `buttonBgColor`, `buttonTextColor`, `showIconOnButton`, `icon`, `iconSizePx`), visual canvas (`primaryColor`, `textColor`, `cardBgColor`, `bgMode`: `'solid' | 'gradient' | 'pattern-tile'`, `tilePattern`, `tileOpacity`), top banner (`showBanner`, `bannerImageUrl`, `bannerHeight`, `bannerOverlayOpacity`), typography (`displayFont`, `bodyFont`, `fontSizeScale`), flat `categories: string[]`, and embedded `items: CustomPageItem[]`.
  - `CustomPageItem` supports only flat attributes: `id`, `title`, `category`, `imageUrl`, `price`, `unitLabel`, `qualityGrade`, `description`, `ctaLabel`, `active`.
  - `CustomUploadedIcon` supports custom image icons or Material Symbols with `group` and `defaultSizePx`.
- **Storage Mechanism (`src/context/OmsContext.tsx`, `src/utils/cloudSync.ts`)**:
  - `customPages` and `customIconLibrary` are stored inside `StoreSettings` (`settings.customPages` and `settings.customIconLibrary`), which is persisted as a single JSON payload inside Firestore document `/workspaceModules/settings` and cached in `localStorage` (`oms_admin_state_v3`).
  - Large base64 images uploaded via `validateAndProcessHeroImage` / `validateAndProcessProductImage` / `validateAndProcessCustomIconFile` are hashed and offloaded by `offloadMediaAssetsForCloud()` into `/mediaAssets/{assetId}` with `oms-media://{assetId}` reference strings.

### 1.2 Studio UI & Workflow (Current)
- **Editor Layout (`PageBuilderStudioScreen.tsx`)**: Two-column layout (`xl:col-span-5` editor + `xl:col-span-7` sticky Live Interactive Canvas Preview with `desktop` / `tablet` toggle rendering `<CustomPageRenderer page={activePage} isPreviewMode />`).
- **Studio Tabs**:
  1. `button`: Button & Sidebar Nav settings, Searchable 50-icon library (`CUSTOM_PAGE_ICON_LIBRARY` across 5 business groups + custom icon uploader + `14px–32px` size definition slider/presets).
  2. `theme`: Colors, Solid/Gradient/Tile Pattern backgrounds (6 SVG/CSS patterns), and Hero Banner uploader/presets.
  3. `typography`: Brand logo toggle, custom header note, display/body Google fonts, size scale.
  4. `catalog`: Flat `categories: string[]` pill tag adder and inline `CustomPageItem` card list (`Add Item`, image upload, price, unit label, quality grade, CTA label, active checkbox).
- **Save Model**: Draft edits set `hasUnsavedEdits = true` until `Save Page Changes` commits to `updateSettings({ ...settings, customPages: nextPages })`.

### 1.3 Admin & Storefront Rendering (Current)
- **Admin Integration (`LayoutShell.tsx:326-373`, `App.tsx:78-91`)**: Any page with `published && showInAdminSidebar` dynamically renders a styled button in the left Admin sidebar under `"CUSTOM STUDIO PAGES"`, opening `activeModule = 'custom-page'` with `<CustomPageRenderer page={selected} onEditPageClick={() => setActiveModule('page-builder')} />`.
- **Storefront Integration (`StorefrontHeader.tsx:63-65, 231-266`, `StorefrontPreviewScreen.tsx:1402-1406`)**: Any page with `published && showInStorefrontNav` dynamically renders inside the sliding horizontal desktop nav bar (with left/right chevron scrollers) and mobile drawer menu, routing to `#/custom-page/{slug}` (or in-state route `custom-page`).
- **Customer Action on Custom Page (`CustomPageRenderer.tsx:88-122, 541-654`)**: Clicking an item CTA opens a single quick-booking modal (`Your Full Name`, `Phone / WhatsApp`, `Event Date`, `Customization Note`), calling `addBulkInquiry(...)` with hardcoded defaults (`guestCountNumber: 100`, `venueType: 'Banquet Hall'`).

### 1.4 Verified Limitations & Disconnected Catalogues to Resolve
1. **Flat 1-level taxonomy only**: No `Subcategory`, no `Options / Variants`, no `Add-ons`, no multi-photo `galleryImages[]`, no separation of short vs detailed description, no pricing type enum (`Per Plate`, `Per Hour`, `Per Sq Ft`, `Starting From`, etc.), no GST tax metadata, no min/max quantity, no `featured/popular`, no `sortOrder`, no internal admin notes, and no `Draft / Published / Archived` lifecycle.
2. **Single Action Limitation**: Custom page items cannot be added to the retail `CartDrawer` (Direct Purchase) nor accumulated into a multi-item Event Enquiry Basket across multiple pages/categories, and have no full Item Detail modal/view.
3. **Public Inquiry Persistence Gap**: Because `firestore.rules` requires `isVerifiedUser()` on `/cateringInquiries`, unauthenticated public website visitors submitting from `CustomPageRenderer` currently only write to their own local browser state/`localStorage` via `addBulkInquiry` — the Admin console does not receive anonymous visitor enquiries unless signed in or routed through a server-validated endpoint.
4. **Monolithic Document Risk**: Storing dozens of pages and hundreds of items + variants inside `/workspaceModules/settings` risks hitting Firestore's **1 MiB document size limit** and causes full-settings payload rewrites on minor item edits.
5. **Parallel Fragmented Catalogues**: Existing `menuItems` (`ProductsPricingScreen`), `decorItems` & `giftItems` & `bulkPackages` (`BulkEventsScreen`), `cateringPricing.infraCatalog` (`CateringBookingView`), and `cakeMaterials`/`cakeExamples` (`CakeStudioAdminScreen`) sit in separate arrays rather than under one unified Master Catalogue architecture.

---

## 2. Existing Features That Must Be Preserved

Every existing production capability verified in the codebase MUST remain intact and backward-compatible during and after the upgrade:

| Domain | Preserved Files / Capabilities | Preservation Requirement |
| :--- | :--- | :--- |
| **Branding & Identity** | `One More Scoop` branding, logo slots (`logoResolver.ts`: `landingHeader`, `landingHeroBadge`, `landingFooter`, `storeMapPin`, `eventsPage`, `adminSidebar`, `adminLogin`, `thermalBills`, `pdfReports`), `ThemeColorHistoryStudio.tsx`, Google Fonts & visual effects | Keep all existing `LandingThemeSettings` controls, theme snapshots, and 9 logo slots untouched; extend rather than overwrite. |
| **Existing Storefront Routes** | `HomeView`, `MenuView`, `CakeDesignStudio`, `DecorGiftsHubView`, `MostLovedView`, `CateringBookingView`, `FoodExhibitionView`, `EventsView`, `OffersView`, `TestimonialsView`, `AboutContactView`, `OrderTrackingView`, `CertificationsAwardsScreen` | All 14 built-in routes (`#home`, `#menu`, `#cake-studio`, `#gifts-decor`, `#catering`, etc.) continue working identically while progressively linking/bridging to Master Catalogue items. |
| **Existing POS, Billing & KDS** | `PosBillingScreen.tsx`, `OrdersKitchenScreen.tsx`, `ThermalReceipt.tsx`, `BarcodeStickerModal.tsx`, `PcPrinterManagerModal.tsx`, `OrderDetailDrawer.tsx`, `server.ts` WhatsApp & hosted A4 PDF routes, `orderLockTimer.ts` | Keep walk-in POS, split-second KOT printing, 80mm/58mm thermal bills, WhatsApp A4 PDF dispatch, barcode stickers, and atomic `/orders/{orderId}` sync 100% functional. |
| **Existing Operations Modules** | `OverviewScreen`, `InventoryRecipesScreen`, `CustomersLoyaltyScreen`, `MarketingScreen` (Auto Birthday WhatsApp), `ReportsAnalyticsScreen` (SEO/Social + PDF exports), `BranchesScreen`, `PlannerChatScreen`, `ApiLicenseVaultScreen`, `ServicesStatusScreen` | Preserve all screens, KPI calculators, FSSAI/Awards PDF viewer (`PdfCredentialViewerModal.tsx`), Date Planner, and Real-time Team Voice/Text Chat (`TeamChatContext.tsx`). |
| **Firebase Auth & RBAC** | `AuthContext.tsx`, `AdminLoginScreen.tsx`, bootstrapped owners + `staffInvites`, `RoleSyncGuard`, 4 core roles (`Store Owner`, `Outlet Manager`, `Kitchen Lead`, `POS Cashier`) + Custom Roles + `outletId` locking | Preserve strict verified-email Google Sign-In, branch-locked staff scoping, and owner Role Access Preview without lowering security. |
| **Existing Create Page Tools** | 50-icon library (`CUSTOM_PAGE_ICON_LIBRARY`) + Custom Icon Upload + Icon Size Definition slider (`XS`–`XXL`), tile patterns (`subtle-grid`, `diamond-tile`, `marble-dots`, `linen-weave`, `floral-jaali`), button shapes/borders/styles, hero banner controls | Preserve every visual customization control already built in `PageBuilderStudioScreen.tsx` and keep existing `cp-royal-decor-infra` / user-created pages automatically migrated with zero data loss. |

---

## 3. Proposed Master Catalogue Architecture

To satisfy *"The Create Page / Page & Button Studio must become the CENTRAL MASTER CATALOGUE BUILDER"* with zero duplicate systems, the platform uses a **5-tier relational hierarchy** stored in dedicated normalized Firestore collections:

```text
MASTER PAGE (cataloguePages)
  └── CATEGORY (catalogueCategories)
        └── SUBCATEGORY (catalogueSubcategories)
              └── ITEM / SERVICE (catalogueItems)
                    ├── OPTIONS / VARIANTS (embedded bounded array on Item)
                    └── ADD-ONS (embedded bounded array on Item)
```

### 3.1 Master Page Modes & Storefront Behavior
Each **Master Page** defines:
- **Identity & Navigation**: `id`, `slug`, `title`, `subtitle`, `pageCode` (e.g., `PAGE-WEDDING-DECOR`), `pageType` (`'retail_menu' | 'event_service' | 'hybrid_showcase' | 'venue_directory'`), `status` (`'draft' | 'published' | 'archived'`), `sortOrder`.
- **Default Interaction Mode** (`defaultInteractionMode`):
  - `'direct_purchase'`: Adds configured item directly to Retail Checkout Cart (`CartDrawer`).
  - `'event_enquiry'`: Adds configured item/service to the **Event & Wedding Enquiry Basket** (with event date, function tag, guest count, and instructions).
  - `'both'`: Item cards and detail modal expose both **Add to Cart** (when applicable) and **Add to Event Plan / Request Quote** (controlled per item or per page).
- **Navigation Placement**: `showInAdminSidebar`, `showInStorefrontNav`, `showInMasterCatalogueHub` (new public `"Explore Services & Catalogue"` index), `parentGroup` (optional storefront mega-menu grouping like *Events & Weddings*, *Food & Café*, *Decor & Infra*).
- **Visual & Studio Theme**: Preserves all existing `CustomBuiltPage` styling (`icon`, `iconSizePx`, `buttonShape`, `buttonStyle`, colors, gradients, tile patterns, banner, fonts, logo toggle).

### 3.2 Master Item / Service Capabilities (`CatalogueItem`)
Every item managed inside Create Page supports every field requested:
- **Core Identity**: `id`, `skuCode`, `pageId`, `categoryId`, `subcategoryId`, `title`, `shortDescription` (cards), `detailedDescription` (detail modal/page), `qualityGrade` / `tierBadge` (e.g., `A++ Farm Fresh`, `Royal Velvet`, `100% Pure Veg`), `tags[]` (dietary, style, indoor/outdoor, veg/non-veg).
- **Rich Media**:
  - `mainImageUrl` (Firebase Storage download URL or `/assets/...` or resolved `mediaAssets` ref — **never bloated inline base64 inside item docs**)
  - `galleryImages: string[]` (up to 10 photographs per item, reorderable, cover selectable)
  - Optional `videoPreviewUrl` (for lighting/stage reels or slow-mo showcases).
- **Flexible Pricing Engine**:
  - `basePrice: number` (INR), `compareAtPrice?: number` (MRP/anchor price)
  - `pricingType`: `'fixed_price' | 'per_person' | 'per_plate' | 'per_hour' | 'per_day' | 'per_unit' | 'per_sqft' | 'starting_from' | 'custom_quotation'`
  - `unitLabel: string` (e.g., `"per plate"`, `"per event day"`, `"per sq.ft"`, `"starting package"`)
  - `gstConfig`: `{ applicable: boolean; gstRatePercent: 0 | 5 | 12 | 18 | 28; taxMode: 'exclusive' | 'inclusive'; hsnSacCode?: string }`
- **Purchase / Booking Rules**:
  - `interactionMode`: `'inherit_page' | 'direct_purchase' | 'event_enquiry' | 'both'`
  - `minQty: number`, `maxQty: number` (e.g., min 50 plates for wedding catering; 1–10 units for stage sofas)
  - `availabilityStatus`: `'available' | 'seasonal' | 'booked_out' | 'on_request'`
  - `featuredPopular: boolean`, `sortOrder: number`, `status`: `'draft' | 'published' | 'archived'`
  - `ctaLabel` (customizable per item, e.g. `"Add to Event Plan"`, `"Reserve Stage"`, `"Order Box"`).
- **Variants & Add-on Options**:
  - `variants: CatalogueVariant[]` (`id`, `label`, `priceDelta` or `overridePrice`, `unitOverride?`, `skuSuffix?`, `isDefault`, `active`) — e.g., *20ft Stage | Base*, *30ft Grand Stage | +₹12,000*, *3-Tier | +₹1,400*.
  - `addons: CatalogueAddon[]` (`id`, `title`, `price`, `pricingType`, `maxQty`, `active`) — e.g., *Dry Ice Low Fog (+₹3,500)*, *Extra Floral Pillars (+₹2,500)*, *Fresh Live Chef Crew (+₹1,800)*.
- **Operational Metadata & Linkage**:
  - `internalAdminNotes: string` (cost price, setup crew needed, transport constraints, vendor margin — **strictly hidden from public storefront via field filtering / private admin meta doc or restricted view**; see Section 14 PII/Privacy rules!)
  - `customerVisibleInfo: string` (inclusions, setup time required, power/space requirements, cancellation note)
  - `defaultVendorIds: string[]`, `eligibleOutletIds: string[]` (`['all']` or branch IDs), `updatedBy`, `createdAt`, `updatedAt`.

> **Important Security Note on `internalAdminNotes`**: Because public storefront visitors read `catalogueItems`, **publicly readable `catalogueItems` documents MUST NOT contain sensitive internal cost/margin/vendor private notes**. Store `internalAdminNotes`, `costPriceInr`, and internal vendor payout rates in a staff-only subcollection `/catalogueItems/{itemId}/privateMeta/admin` (readable only when `isStaff()`), keeping `catalogueItems` 100% safe for public browsing!

### 3.3 Item Management Actions Inside Create Page
- **Duplicate Item** (clones item + variants + add-ons as a Draft in same/target subcategory).
- **Archive / Restore Item** (`status: 'archived'` hides from Storefront & active Event pickers while preserving historical references in old Quotations & Past Events!).
- **Move Category / Subcategory / Page** (re-parents item cleanly by updating `pageId`, `categoryId`, `subcategoryId` without breaking its stable `itemId`).
- **Bulk Availability / Price & Reorder** (drag/arrow `sortOrder`, quick toggle Active / Featured).
- **Legacy Catalogue Bridge / Sync**: Existing `menuItems`, `decorItems`, `giftItems`, `bulkPackages`, and `cateringPricing.infraCatalog` can be imported into Master Pages via a 1-click **"Sync Legacy Storefront Catalogues into Master Studio"** utility, and `MenuView` / `DecorGiftsHubView` / `CateringBookingView` read from the unified Master Catalogue selectors while remaining backward-compatible.

---

## 4. Complete Page / Category / Subcategory / Item Hierarchy

The architecture supports **unlimited admin-created pages**, pre-seeded (on explicit initialization/migration, non-destructively) with the complete **21 Business Domain Pages (A–U)** below:

| Code | Master Page Title | Interaction Mode | Categories | Example Subcategories | Example Items & Pricing Types |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **A** | **Wedding Planning & Management** | `event_enquiry` | Full Wedding Planning; Partial Planning; Destination Wedding; Function Coordination; Hospitality Desk | End-to-End Turnkey; Bride/Groom Entry Logistics; Ritual Pundit & Samagri; VIP Guest Concierge | *Royal Turnkey Shaadi Planner* (`starting_from`), *Baraat & Varmala Coordinator* (`per_day`), *24x7 Couple Shadow Concierge* (`per_hour`) |
| **B** | **Wedding & Event Catering** | `event_enquiry` | Starters; Main Course; Chaat & Street Food; Live Counters; Sweets & Desserts; Beverages; Thali / Buffet Packages | North Indian Royal; South Indian; Oriental/Pan-Asian; Gujarati/Rajasthani Pure Veg; Artisan Gelato Live Cart | *Shaadi Royal Veg Thaali* (`per_plate`), *Live Chaat & Golgappa Counter* (`per_hour`), *Illuminated One More Scoop Gelato Cart* (`per_event`/`per_plate`) |
| **C** | **Wedding Decoration** | `event_enquiry` | Stage Decoration; Flower Decoration; Entrance & Gate; Mandap Decoration; Lighting & FX; Table & Walkway | Royal Palace Stage; Pastel Floral Stage; Traditional Genda Mandap; Contemporary Crystal Backdrop | *Fresh Mogra & Dutch Rose Entry Gate* (`fixed_price`), *24ft Velvet Maharaja Couple Stage* (`per_day`), *Hanging Floral Canopy Walkway* (`per_sqft`) |
| **D** | **Birthday & Private Party** | `both` | Theme Decoration; Kids Games & Activities; Birthday Cakes; Return Gifts; Magician / Anchor / Tattoo | Jungle Safari; Princess Pastel; Neon Glow Teens; Milestone 25th/50th | *Pastel Balloon Arch + Neon Kit* (`fixed_price` — Direct Buy or Event), *Magician & Game Host (2 hrs)* (`per_hour`), *Kids Science Return Hamper* (`per_unit`) |
| **E** | **Corporate Events** | `event_enquiry` | Conference Setup; Stage & LED Wall; Corporate Catering; Sound & Mic; Branding & Signage; Team Engagement | Townhall & AGM; Product Launch; Award Gala Night; Executive Boardroom High Tea | *P3.9 Indoor LED Video Wall* (`per_sqft`), *Executive Working Lunch Box* (`per_plate`), *Podium + Wireless Mic PA Kit* (`per_day`) |
| **F** | **Tent, Pandal & Infrastructure** | `event_enquiry` | German Hanger Tent; Waterproof Pandal; Pagoda Canopy; Flooring & Stage Platform; Carpets (Kaleen); Chairs & Sofas; Dining Tables | Clear-Span AC Hanger; Velvet Banquet Pandal; Wooden Riser Stage; Maharaja & Chiavari Seating | *Waterproof German Hanger Tent* (`per_sqft`), *Red Royal Kaleen Carpet* (`per_sqft`), *5-Ton Tower AC + Silent Acoustic DG* (`per_day`) |
| **G** | **Venue & Banquet Directory** | `event_enquiry` | Banquet Halls; Wedding Lawns; Resorts & Farmhouses; Hotels; Community Halls | AC Indoor Banquet (200–600 pax); Open Heritage Lawn (500–2000 pax); Poolside Courtyard | *Hindalco Grand Heritage Lawn* (`per_day`), *Emerald Crystal AC Hall* (`per_day`) — linked to `venues` collection |
| **H** | **Photography & Videography** | `event_enquiry` | Candid Photo; Traditional Video; Cinematic Wedding Film; Drone Coverage; Pre-Wedding Shoot; Instant Photo Booth | Single-Day Coverage; 3-Day Shaadi Crew; 360° Selfie Spin Booth; Same-Day Edit Reel | *Candid + Cinema Film 2-Day Crew* (`fixed_price`), *4K Drone Aerial Coverage* (`per_day`), *360° Glam Booth with Prints* (`per_hour`) |
| **I** | **Entertainment & Music** | `event_enquiry` | DJ & Concert Sound; Live Singers / Sufi Band; Anchor / Emcee; Folk Artists; Dhol & Brass Band; Cold Pyro & CO2 | LED Truss DJ Rig; Rajasthani Folk Troupe; Wedding Baraat Brass Band; Varmala FX Package | *Line-Array DJ + Truss Lighting* (`per_day`), *Punjabi Dhol Duo (3 hrs)* (`per_hour`), *8-Shot Smokeless Cold Pyro Varmala* (`fixed_price`) |
| **J** | **Makeup & Styling** | `event_enquiry` | Bridal Makeup; Groom Styling; Family / Bridesmaids Makeup; Mehendi Artists; Hair & Draping | HD / Airbrush Bridal; Bridal Rajasthani Henna; Saree & Safa Tying Crew | *Airbrush Bridal Couture Look* (`fixed_price`), *Guest Saree Draping Team (2 pax)* (`per_hour`), *Organic Bridal Mehendi Package* (`fixed_price`) |
| **K** | **Invitations & Stationery** | `both` | Digital & Video Invites; Printed Royal Cards; WhatsApp RSVP Cards; Welcome Boards; Table Menus & Seat Tags | Motion Caricature Invite; Velvet Box Mithai Card; Acrylic Floral Welcome Easel | *Animated Royal Wedding Video Invite* (`fixed_price`), *Gold-Foil Box Invitation* (`per_unit`), *Acrylic Gold Welcome Board* (`fixed_price`) |
| **L** | **Hospitality & Logistics** | `event_enquiry` | Airport / Station Pickup; Hotel Room Booking; Guest Transport Fleet; Welcome Hampers; Valet Parking; Housekeeping | Innova Crysta / Urbania Fleet; Luxury AC Coaches; Room Welcome Basket; Event Valet Team | *17-Seater Luxury Tempo Traveller* (`per_day`), *Uniformed Valet Parking Crew (4 Staff)* (`per_day`), *Hotel Room Welcome Snack Kit* (`per_unit`) |
| **M** | **Bakery, Desserts & Ice Cream** | `both` | Custom Designer Cakes; Gelato & Artisanal Scoops; Belgian Waffles & Brownies; Dessert Tables; Wedding Gift Hampers | Multi-Tier Eggless Wedding Cakes; Gelato Tubs (1L/5L); Cold Brew & Thick Shakes; Corporate Dessert Jars | *3-Tier Belgian Chocolate Fondant Wedding Cake* (`starting_from`), *Royal Truffle Gelato Tub 1L* (`fixed_price`), *Custom Dessert Grazing Table (100 pax)* (`per_person`) |
| **N** | **Party Decor & Retail Kits** | `direct_purchase` | Balloon & Arch Kits; LED Neon Backdrops; Cake Toppers & Sparklers; Table Styling Props; Theme Party Boxes | DIY Home Birthday Box; Anniversary Room Surprise; Baby Welcome Kit | *Champagne Pastel Arch + Neon Kit* (`fixed_price`), *Golden Acrylic Happy Anniversary Topper* (`fixed_price`) |
| **O** | **Festive & Return Gifting** | `both` | Gourmet Mithai & Choco Boxes; Student & Academic Kits; Wedding Bhaji & Shagun Boxes; Personalized Keepsakes | Diwali / Holi Corporate Hampers; Baraat Welcome Kits; Kids Return Pouches | *Velvet Heritage Dry-Fruit & Choco Box* (`per_unit`), *Engraved Brass Diya Return Gift* (`per_unit`) |
| **P** | **Security & Crowd Management** | `event_enquiry` | Event Bouncers; VIP Celebrity Protection; Gate QR Check-In Desk; Lady Security Guard; Traffic Marshals | Armed/Unarmed Uniformed Bouncers; Female Wristband Team; Parking Flow Marshals | *Trained Event Bouncer (8-hr Shift)* (`per_day`), *Lady Security Escort* (`per_day`) |
| **Q** | **Mehendi, Haldi & Ritual Themes** | `event_enquiry` | Yellow Haldi Marigold Setups; Boho Cushion Mehendi Lounge; Floral Chadar & Kalire Decor; Matka & Urli Decor | Cane & Tassel Cabana; Marigold Swing Jhula; Brass Urli & Petal Aisle | *Boho Cane Swing & Marigold Haldi Setup* (`fixed_price`), *Fresh Phoolon Ki Chadar* (`fixed_price`) |
| **R** | **Utility, Power & Climate Control** | `event_enquiry` | Silent Diesel Generators; Industrial Tower AC & Mist Fans; Outdoor Patio Heaters; VIP Mobile Washrooms; RO Water Counters | 62.5 kVA / 125 kVA Silent DG; 5-Ton Split/Tower AC; Mist Air Cooler Banks; Chilled Bisleri Dispenser | *62.5 kVA Acoustic DG Set (8 hrs + Fuel)* (`per_day`), *Copper Patio Pyramid Heater* (`per_day`), *VIP AC Bio-Restroom Van* (`per_day`) |
| **S** | **Signage, Printing & Stage Media** | `event_enquiry` | Flex & Fabric Backdrops; Vinyl Dance Floors; 3D Monogram Letters; Photo-Op Standees; Custom Neon Signs | Mirror Aisle Runner; Monogram Couple Crest; LED Marquee Letters | *Monogram Vinyl Dance Floor Print* (`per_sqft`), *4ft Warm LED LOVE/Initial Letters* (`per_day`) |
| **T** | **Catering Utilities & Tableware** | `event_enquiry` | Brass & Copper Chafing Dishes; Fine Bone China & Gold Cutlery; Cocktail Bar Glassware; Banquet Linens & Napkins | Royal Hammered Copper Buffet Line; Porcelain Plated Service Set; Linen Napkin & Runner Pack | *100-Pax Gold Flatware & Porcelain Set* (`per_plate`), *Hammered Copper Chafing Station (4 Pots)* (`per_day`) |
| **U** | **Ready Combo Wedding & Event Packages** | `event_enquiry` | Intimate Home Function (50–100); Grand Banquet Shaadi (300–500); Royal 3-Day Destination Package; Corporate Annual Day Combo | Silver / Gold / Platinum All-In Bundles | *Platinum 300-Guest Wedding Decor + Catering Bundle* (`starting_from`), *Silver 100-Guest Engagement Package* (`fixed_price`) |

> **Extensibility**: Admins can create unlimited custom pages beyond **A–U** (e.g., *V: Pooja & Havan Arrangements*, *W: Exhibition Pavilion Rentals*) directly from **Create Page**, and can toggle any seeded page `draft` / `published` / `archived`.

---

## 5. Proposed Firestore Data Model

To enforce **zero-duplication**, stay comfortably within Firestore's **1 MiB per-document limit**, support real-time multi-device sync across Admins, Staff, and Customers, and pass `@firebase/eslint-plugin-security-rules` (Eight Pillars), all new domain data uses **normalized top-level collections and scoped subcollections** (never bloated `localStorage` primary storage or giant single arrays).

### 5.1 Collection Topology Overview

| Collection Path | Document Role | Public Read? | Write Access | Existing Overlap Handling |
| :--- | :--- | :--- | :--- | :--- |
| `/cataloguePages/{pageId}` | Master Page metadata, styling, nav toggles, order | Yes, if `status == 'published'` | `isStaff()` (create/update active), `isAdmin()` (publish toggles/delete) | Supersedes `settings.customPages[]` (migration bridge reads both) |
| `/catalogueCategories/{categoryId}` | Categories (`pageId`, `name`, `slug`, `sortOrder`, `active`) | Yes, if `active == true` | `isStaff()` | Replaces flat `page.categories: string[]` |
| `/catalogueSubcategories/{subcategoryId}` | Subcategories (`pageId`, `categoryId`, `name`, `sortOrder`, `active`) | Yes, if `active == true` | `isStaff()` | New tier |
| `/catalogueItems/{itemId}` | Public item details, gallery URLs, pricing, variants, add-ons, GST, min/max qty | Yes, if `status == 'published'` | `isStaff()` (update/create), `isAdmin()` (delete/archive) | Clean public projection (zero internal cost notes!) |
| `/catalogueItems/{itemId}/privateMeta/admin` | `internalAdminNotes`, `costPriceInr`, `internalMarginPct`, `preferredVendorId` | **NO** (`false` for public) | `isStaff()` read, `isAdmin()` write | PII/Margin isolation via split subcollection |
| `/enquiries/{enquiryId}` | Customer Enquiries / Event Enquiry Basket submissions + quick page bookings | Owner (`customerUid == uid`) or `isStaff()` | Verified user / Backend `/api/enquiries/submit` for public leads; Staff status updates | Extends `/cateringInquiries` + `bulkInquiries` |
| `/eventProjects/{projectId}` | Master Wedding / Event Project header (Client, Date Range, Venue, Guest Count, Budget, Manager UID, Status) | Client (`clientUid == uid`) or `isStaff()` | `isStaff()` (create/update), `isAdmin()` (delete) | Upgrades `bulkInquiries` into full lifecycle projects |
| `/eventProjects/{projectId}/functions/{functionId}` | Haldi, Mehendi, Sangeet, Wedding, Reception — date, timing, venue, guests, theme, status | Client (`clientUid == parent.clientUid`) or `isStaff()` | `isStaff()` (Master Gate `get()` parent check) | New relational function schedule |
| `/eventProjects/{projectId}/serviceSelections/{selectionId}` | Selected item referencing `functionId`, `catalogueItemId`, `cataloguePageId`, `vendorId`, variant, addons, qty, rateSnapshot, notes, status | Client (`clientUid == parent.clientUid`) or `isStaff()` | `isStaff()` | **Zero item duplication** — links back to `catalogueItems` |
| `/eventProjects/{projectId}/tasks/{taskId}` | Function-linked checklists & milestone reminders | `isStaff()` | `isStaff()` | Connects with `plannerTasks` |
| `/eventProjects/{projectId}/guests/{guestId}` | RSVP, Room Allocation, Airport Pickup/Drop, Food Preference (Jain/Veg/Allergy) | `isStaff()` (PII protected) | `isStaff()` | New Wedding Hospitality module |
| `/vendors/{vendorId}` | Vendor profile, `serviceCategoryIds[]`, `linkedCatalogueItemIds[]`, cities, availability locks, rating, KYC metadata | `isStaff()` (only non-PII public summary if ever featured; default staff-only) | `isStaff()` (create/update), `isAdmin()` (approve/delete) | Unifies `cateringPartnerBrands`, `masterChefs`, `eventOrganisers`, ingredient quotes |
| `/venues/{venueId}` | Halls/Lawns/Resorts, capacities (floating/seating), dimensions, AC/parking specs, floorplan/photo URLs, availability | Yes, if `published == true` | `isStaff()` | Connects directly to Event Functions & Page G |
| `/quotations/{quoteId}` | Versioned itemized quotation (`v1`, `v2`), linked to `enquiryId` or `eventProjectId`, grouped by function, GST, discounts, optional items, T&C, PDF ref, approval status | Client (`clientUid == uid`) or `isStaff()` | `isStaff()` (Admin approval lock for final override) | New Quotation Engine |
| `/paymentLedger/{entryId}` | Advance/Installment receipts & Vendor Payouts (`direction: 'client_receipt' \| 'vendor_payout'`, `projectId`, `quoteId`, `vendorId`, `mode`, `amountInr`, `referenceNo`, `status`, `recordedByUid`) | Client (`clientUid == uid` for receipts) or `isStaff()` | `isStaff()` (update/delete `isAdmin()` only for audit integrity) | Real financial ledger |
| `/equipmentAssets/{assetId}` | Owned inventory (chafing sets, stages, sofas, AC/DG) tracking total units vs allocated dates to prevent double-booking | `isStaff()` | `isStaff()` | Prevents venue/infra overbooking |
| `/auditLogs/{logId}` | Immutable activity log (quotation sent, payment recorded, status changed, item archived) | `isAdmin()` | Server/Staff append (`allow update, delete: if false`) | Auditability |

### 5.2 Core Document Schemas (TypeScript / Firestore Fields)

Every collection enforces:
- Stable alphanumeric document ID (`isValidId(id)` matching `^[a-zA-Z0-9_\-]+$`)
- `createdAt`, `updatedAt` (`serverTimestamp()`)
- `createdByUid`, `updatedByUid`
- `sortOrder` (`number`) on all ordered display entities
- Firebase Storage paths (`storagePath` + `downloadUrl`) or `oms-media://{assetId}` (never >20KB inline data URLs inside catalog/event docs).

```ts
// 1. /cataloguePages/{pageId}
export interface MasterCataloguePageDoc {
  id: string;
  slug: string;
  pageCode: string; // e.g. 'WEDDING-DECOR'
  title: string;
  subtitle: string;
  categoryLabel: string;
  pageType: 'retail_menu' | 'event_service' | 'hybrid_showcase' | 'venue_directory';
  defaultInteractionMode: 'direct_purchase' | 'event_enquiry' | 'both';
  status: 'draft' | 'published' | 'archived';
  sortOrder: number;
  showInAdminSidebar: boolean;
  showInStorefrontNav: boolean;
  showInCatalogueHub: boolean;
  showBrandLogo: boolean;
  customHeaderNote?: string;
  // Preserved Studio Visual Theme Fields
  icon: string;
  iconSizePx: number;
  buttonLabel: string;
  buttonStyle: 'solid' | 'gradient' | 'outline' | 'soft';
  buttonShape: 'pill' | 'rounded' | 'sharp';
  buttonBorderPx: 1 | 1.5 | 2;
  buttonBgColor: string;
  buttonTextColor: string;
  showIconOnButton: boolean;
  primaryColor: string;
  textColor: string;
  cardBgColor: string;
  bgMode: 'solid' | 'gradient' | 'pattern-tile';
  bgColor: string;
  bgGradientEnd: string;
  tilePattern: 'none' | 'subtle-grid' | 'diamond-tile' | 'marble-dots' | 'linen-weave' | 'floral-jaali';
  tileOpacity: number;
  showBanner: boolean;
  bannerImageUrl?: string;
  bannerHeight: 'compact' | 'standard' | 'tall';
  bannerOverlayOpacity: number;
  displayFont: string;
  bodyFont: string;
  fontSizeScale: 'compact' | 'standard' | 'large';
  legacyCustomPageId?: string;
  createdByUid: string;
  updatedByUid: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// 2. /catalogueCategories/{categoryId} & /catalogueSubcategories/{subcategoryId}
export interface CatalogueCategoryDoc {
  id: string;
  pageId: string;
  name: string;
  slug: string;
  description?: string;
  icon?: string;
  bannerUrl?: string;
  sortOrder: number;
  active: boolean;
  createdByUid: string;
  updatedByUid: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CatalogueSubcategoryDoc {
  id: string;
  pageId: string;
  categoryId: string;
  name: string;
  slug: string;
  description?: string;
  sortOrder: number;
  active: boolean;
  createdByUid: string;
  updatedByUid: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// 3. /catalogueItems/{itemId}
export type MasterPricingType =
  | 'fixed_price'
  | 'per_person'
  | 'per_plate'
  | 'per_hour'
  | 'per_day'
  | 'per_unit'
  | 'per_sqft'
  | 'starting_from'
  | 'custom_quotation';

export interface CatalogueItemVariant {
  id: string;
  label: string;
  priceDelta: number; // +/- INR relative to basePrice, or override when pricingMode === 'override'
  pricingMode?: 'delta' | 'override';
  unitLabelOverride?: string;
  isDefault?: boolean;
  active: boolean;
}

export interface CatalogueItemAddon {
  id: string;
  title: string;
  price: number;
  pricingType: MasterPricingType;
  maxQty: number;
  active: boolean;
}

export interface CatalogueItemDoc {
  id: string;
  skuCode: string;
  pageId: string;
  categoryId: string;
  subcategoryId: string;
  title: string;
  shortDescription: string;
  detailedDescription: string;
  mainImageUrl: string;
  galleryImages: string[]; // max 10 URLs
  videoPreviewUrl?: string;
  basePrice: number;
  compareAtPrice?: number;
  pricingType: MasterPricingType;
  unitLabel: string;
  qualityGrade: string;
  interactionMode: 'inherit_page' | 'direct_purchase' | 'event_enquiry' | 'both';
  minQty: number;
  maxQty: number;
  gstConfig: {
    applicable: boolean;
    gstRatePercent: 0 | 5 | 12 | 18 | 28;
    taxMode: 'exclusive' | 'inclusive';
    hsnSacCode?: string;
  };
  variants: CatalogueItemVariant[]; // bounded <= 20
  addons: CatalogueItemAddon[];     // bounded <= 20
  customerVisibleInfo: string;
  specifications?: Array<{ label: string; value: string }>; // bounded <= 15
  tags: string[]; // bounded <= 12 (e.g., Pure Veg, Indoor, Outdoor)
  availabilityStatus: 'available' | 'seasonal' | 'booked_out' | 'on_request';
  featuredPopular: boolean;
  sortOrder: number;
  status: 'draft' | 'published' | 'archived';
  ctaLabel: string;
  defaultVendorIds: string[]; // bounded <= 10
  eligibleOutletIds: string[]; // bounded <= 20
  createdByUid: string;
  updatedByUid: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// 4. /enquiries/{enquiryId}
export interface EnquiryLineItem {
  catalogueItemId: string;
  pageId: string;
  pageTitleSnapshot: string;
  categoryNameSnapshot: string;
  subcategoryNameSnapshot: string;
  titleSnapshot: string;
  mainImageUrl?: string;
  selectedVariantId?: string;
  selectedVariantLabel?: string;
  selectedAddons: Array<{ id: string; title: string; price: number; qty: number }>;
  qty: number;
  unitPriceSnapshot: number;
  pricingTypeSnapshot: MasterPricingType;
  unitLabelSnapshot: string;
  functionPreference?: string; // e.g. 'Haldi', 'Sangeet', 'Wedding', 'Reception'
  specialInstructions?: string;
}

export interface CustomerEnquiryDoc {
  id: string;
  enquiryCode: string; // e.g. ENQ-2026-0142
  source: 'storefront_basket' | 'quick_page_cta' | 'catering_wizard' | 'admin_walkin';
  customerUid: string; // Firebase UID or 'guest_verified_api' when submitted via Express endpoint
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  eventTitle: string;
  eventType: string;
  eventStartDate: string;
  eventEndDate?: string;
  venueText: string;
  venueId?: string;
  cityArea?: string;
  estimatedGuestCount: number;
  budgetRange?: string;
  items: EnquiryLineItem[]; // bounded <= 60; overflow triggers split or subcollection
  estimatedTotalInr: number;
  notes: string;
  status: 'New' | 'Contacted' | 'Converted to Project' | 'Quoted' | 'Closed';
  linkedEventProjectId?: string;
  linkedQuoteId?: string;
  assignedCoordinatorUid?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

### 5.3 Public Visitor vs Authenticated Enquiry Persistence Strategy
- Existing `firestore.rules` correctly prohibits unauthenticated direct Firestore writes (Eight Pillars / anti-abuse).
- **How public customers submit enquiries without `localStorage`-only dead ends**:
  1. **Signed-in Customer (Google verified)**: Client writes directly to `/enquiries/{enquiryId}` matching `customerUid == request.auth.uid`, visible live in both Admin Enquiries and Customer Account → My Event Enquiries.
  2. **Unauthenticated Storefront Visitor**: Storefront submits via a new hardened Express endpoint `POST /api/enquiries/submit` (in `server.ts`, with input sanitization, length/rate limits, and honeypot/timestamp validation) which persists the enquiry into Firestore/server store **or** prompts one-tap Google sign-in while syncing queued Event Basket items immediately upon sign-in. *(Note: During Phase 3 implementation, we will configure server-side Firebase Admin/REST write with Google Application Default Credentials or Firebase REST + service auth in `server.ts`, or guide optional anonymous/verified session rules as approved.)*

---

## 6. Customer Storefront Integration

The public customer experience (`StorefrontPreviewScreen.tsx` + `CustomPageRenderer.tsx`) upgrades from passive showcase cards to a cohesive **Luxury Hospitality & Retail Storefront** driven live by Create Page:

### 6.1 Navigation & Master Catalogue Discovery
- **Sliding Storefront Header (`StorefrontHeader.tsx`)**: Preserves the existing horizontal smooth-sliding bar + mobile menu, appending all `published && showInStorefrontNav` Master Pages seamlessly with their studio icons and active ink highlights.
- **Master Services & Catalogue Hub (`#services-catalogue`)**: A new unified discovery route accessible from Home hero/sections showing all `published && showInCatalogueHub` Master Pages grouped by pillar (*Weddings & Celebrations*, *Food, Bakery & Catering*, *Decor, Tent & Infra*, *Media, Hospitality & Venues*).
- **Zero-Disruption Bridge to Existing Tabs**: Built-in `#menu`, `#cake-studio`, `#gifts-decor`, and `#catering` continue operating while displaying quick links into extended Master Pages (e.g., `"Explore Full Wedding Decor & Stage Studio"`).

### 6.2 Dynamic Master Page View (`CustomPageRenderer.tsx` v2)
When a customer opens `#custom-page/{slug}`:
1. **Studio-Designed Hero Banner & Breadcrumb**: Renders the exact studio banner, colors, tile pattern, fonts, and optional brand header.
2. **Two-Level Drill-Down Navigation**:
   - **Category Filter Tabs** (`All` + ordered `catalogueCategories`)
   - **Subcategory Filter Chips** (contextual row appearing when the active Category has `catalogueSubcategories`, keeping UI clean and uncrowded)
   - **Search + Price/Availability Filter** (client-side instant filter across visible items).
3. **Editorial Item Cards**: Show high-res cover image (`mainImageUrl`), gallery indicator (`+4 photos` badge), quality tier eyebrow (`qualityGrade`), title, `shortDescription`, tabular price (`₹4,999 · per event setup` or `Starting from ₹15,000` or `Custom Quotation`), GST hint, and primary action button matching `interactionMode`.
4. **Full Item Detail Drawer / Modal (`CatalogueItemDetailModal.tsx`)**:
   - Interactive **multi-image photo gallery carousel** + optional video preview
   - Full `detailedDescription`, inclusion specs (`customerVisibleInfo`), dietary/venue tags
   - **Variant radio selector** (updates live unit price dynamically)
   - **Add-on checkboxes / steppers** (optional extras with per-unit or fixed pricing)
   - **Quantity stepper** strictly respecting `minQty` and `maxQty`
   - **Function Assignment selector** (optional: *Haldi*, *Mehendi*, *Sangeet*, *Wedding*, *Reception*, *General Event*) & **Special Instructions** input
   - **Dual Action Buttons**:
     - If `direct_purchase` or `both`: **Add to Cart (`CartDrawer`)** → flows into retail Checkout + POS/KDS order creation.
     - If `event_enquiry` or `both`: **Add to Event Plan (`EventEnquiryBasketDrawer`)** + quick **Request Instant Quote**.

### 6.3 Dual-Basket Storefront Architecture (Retail Cart vs Event Plan Basket)
- **`CartDrawer` (Existing)**: Continues handling immediate retail items (Gelato, Coffee, Pasta, Standard Cakes, Ready Decor Kits, Hampers) for immediate delivery/pickup checkout.
- **`EventEnquiryBasketDrawer` (New)**: Persistent floating/header-accessible **Event & Wedding Plan Basket** where customers combine services across **multiple Master Pages** (e.g., *Stage from Page C* + *Buffet from Page B* + *Candid Photographer from Page H* + *50kVA Silent DG from Page R*) into one structured enquiry with **Event Type**, **Date(s)**, **Estimated Guests**, **Venue / City**, and **Contact Details**.

---

## 7. Event & Wedding Management Architecture

Upgrades the existing `BulkEventsScreen.tsx` & `bulkInquiries` workflow into a full multi-function **Event & Wedding Management Suite** (`EventsProjectsScreen.tsx`), retaining a clean bridge to existing Catering & Decor workflows:

### 7.1 Hierarchy
```text
EVENT / PROJECT (/eventProjects/{projectId})
  └── EVENT FUNCTIONS (/functions/{functionId}) — Haldi, Mehendi, Sangeet, Wedding, Reception, etc.
        └── SELECTED SERVICES / ITEMS (/serviceSelections/{selectionId})
              ├── references cataloguePageId, catalogueCategoryId, catalogueItemId (NO duplicate item defs)
              ├── variantSnapshot, addonsSnapshot, qty, negotiatedUnitPrice, totalInr
              ├── assignedVendorId (references /vendors/{vendorId})
              ├── assetAllocations (linked to /equipmentAssets)
              └── executionStatus & siteNotes
```

### 7.2 Capabilities per Level
1. **Event / Project Header**:
   - Auto-converted from any `/enquiries/{enquiryId}` (1 click) or created directly by coordinator for walk-in weddings.
   - Client link (`clientUid`, phone, email), Event Type (`Royal Wedding`, `Corporate Gala`, `Birthday`, `Custom`), Primary Date Range, Master Venue (`venueId` + fallback custom address), Total Guest Scale, Target Client Budget vs Live Costing Total, Project Status (`Enquiry`, `Planning`, `Quoted`, `Confirmed`, `In Execution`, `Completed`, `Archived`), Lead Coordinator (`assignedCoordinatorUid`).
2. **Event Functions Tab (Multi-Day Wedding Scheduler)**:
   - Add unlimited functions (*Haldi*, *Mehendi*, *Sangeet Night*, *Baraat & Pheras*, *Grand Reception*, *Corporate Day 1*, etc.).
   - Each function tracks: `functionName`, `date`, `startTime`, `endTime`, `venueHallName`, `guestCount`, `themeColorOrTradition`, `functionStatus`, and computed `functionSubtotalInr`.
3. **Function Service & Item Picker (Powered by Master Catalogue)**:
   - Coordinator picks items **directly from `cataloguePages → catalogueCategories → catalogueSubcategories → catalogueItems`**, selecting variants, add-ons, quantities, and function overrides.
   - Shows live availability warnings if an item/vendor/equipment asset is already committed to another overlapping event on the same date!
4. **Checklist & Tasks (`tasks` subcollection)**:
   - Auto-generates milestone tasks per function (e.g., *T-14 Days: Finalize Menu Tasting*, *T-3 Days: Confirm Generator Fuel & Crew*, *Event Day -4 hrs: Floral Gate Handover*), synced optionally to `plannerTasks`.
5. **Guest & Hospitality Tracker (`guests` subcollection)**:
   - Guest list CSV/manual entry with RSVP status, family side (*Bride / Groom / VIP*), Hotel Room allocation, Airport/Station Pickup flight/train slot, and Special Dietary note (*Jain*, *Diabetic*, *Allergy*).

---

## 8. Vendor & Venue Integration

Replaces scattered vendor strings (`supplier` in `ingredients`, `vendorQuotes`, `cateringPartnerBrands`, `masterChefs`, `eventOrganisers`) with two centralized master registries connected cleanly to Create Page items and Event Functions:

### 8.1 Master Vendor Registry (`/vendors/{vendorId}`)
- **Fields**: `id`, `businessName`, `contactPerson`, `phone`, `email`, `city`, `serviceAreas[]`, `vendorCategory` (*Florist*, *Tent & Pandal*, *Catering Partner*, *Photographer*, *DJ & Sound*, *Makeup Artist*, *Transport*, *Generator/AC*, *Bakery Supplier*), `linkedCataloguePageIds[]`, `linkedCatalogueItemIds[]`, `rateCardNotes`, `defaultRateInr`, `rating`, `kycDocs` (`gstin`, `panOrLicenseRef`, `verifiedStatus`), `blockedDates: string[]` (or conflict check via `/eventProjects/*/serviceSelections`), `bankUpiSummary` (non-secret payout ref), `active`.
- **Integration Points**:
  - **In Create Page**: Every `CatalogueItem` can tag `defaultVendorIds[]` so coordinators immediately see preferred vendors and B2B cost vs client selling price.
  - **In Event Management**: Coordinators assign a `vendorId` to any `serviceSelection` line item, track Vendor Confirmation (`Pending`, `Confirmed`, `On-Site`, `Completed`), and log **Vendor Payouts** inside `/paymentLedger` (`direction: 'vendor_payout'`).

### 8.2 Master Venue Directory (`/venues/{venueId}`)
- **Fields**: `id`, `name`, `venueType` (*Banquet Hall*, *Wedding Lawn*, *Resort*, *Hotel*, *Farmhouse*, *Community Hall*), `city`, `address`, `googleMapsUrl`, `hallsOrSpaces: Array<{ name; indoorOutdoor; capacitySeating; capacityFloating; areaSqFt; acAvailable; baseRentalInr }>`, `parkingCapacityCars`, `roomsAvailableCount`, `cateringPolicy` (`in_house_only | outside_allowed | panel_royalty`), `decorPolicy`, `photos[]`, `floorplanUrl`, `contactManagerName`, `contactPhone`, `published`, `active`.
- **Integration Points**:
  - Powers **Page G (Venue & Banquet Directory)** automatically on the Customer Storefront.
  - Selectable inside **Event Projects & Functions** (`venueId` + `venueHallName`) so floor dimensions (`areaSqFt`) inform tent/carpet (`per_sqft`) quantities in quotations!

---

## 9. Quotation & Payment Workflow

Implements a transparent, audit-safe end-to-end quotation and payment tracking engine (extending `src/utils/pdfReportEngine.ts` `jsPDF` + `jspdf-autotable` foundation):

### 9.1 End-to-End Flow
1. **Stage 1 — Customer Enquiry**: Customer submits `EventEnquiryBasket` or Quick Item Booking → stored in `/enquiries/{enquiryId}` → triggers Admin notification/badge.
2. **Stage 2 — Admin Project & Multi-Function Structuring**: Coordinator opens Enquiry → clicks **"Convert to Event Project & Build Quote"** (or builds directly on an existing `EventProject`).
3. **Stage 3 — Quotation Builder (`/quotations/{quoteId}`)**:
   - Supports multiple revisions (`QUO-2026-0142-v1`, `v2`, ...).
   - Groups itemized rows **by Event Function** (*Haldi*, *Sangeet*, *Shaadi*, *Reception*, plus *General Logistics*).
   - Each line pulls `catalogueItemId`, `titleSnapshot`, `pricingType`, `qty`, `unitRate`, `taxRate`, `isOptional: boolean` (optional upgrade items shown cleanly to client without forcing into committed subtotal unless selected).
   - Supports:
     - **Discounts**: Flat ₹ discount or `%` discount (with reason label)
     - **Additional Charges**: Transport/Cartage, Overtime Crew, Royalty/Corkage, Packaging
     - **GST Calculation**: Automatic CGST + SGST (intra-state) or IGST (inter-state) split respecting per-item `gstConfig` (`0% / 5% / 12% / 18% / 28%`, inclusive vs exclusive)
     - **Payment Milestone Schedule**: e.g., `25% Booking Token`, `50% 7 Days Before Event`, `25% On Event Completion`
     - **Terms & Conditions + Validity Date** (configurable default template + custom edits).
4. **Stage 4 — Client Review & Approval**:
   - Quotation status lifecycle: `Draft` → `Sent to Client` → `Revision Requested` → `Approved by Client` / `Expired` / `Cancelled`.
   - Signed-in customers can view their Quotation breakdown inside **Account → My Events & Quotations**, toggle optional items if allowed, and click **Approve Quotation** (or request changes with notes).
   - Shareable WhatsApp summary + **Download Branded Multi-Page A4 PDF Quotation** (`pdfQuotationEngine.ts` using `jsPDF` + `jspdf-autotable` with logo, client/event summary, function-wise tables, optional items table, GST breakup, milestone schedule, bank/UPI QR info, and signature block — reusable via `server.ts` `/api/invoices/host-pdf` for direct WhatsApp PDF link sharing!).
5. **Stage 5 — Payment Status & Ledger Tracking (`/paymentLedger/{entryId}`)**:
   - **Honest Architecture Boundary**: Records manual verified installments (**Cash**, **UPI Ref / UTR**, **NEFT/RTGS Bank Transfer**, **Cheque No.**, **POS Card**) with receipt number generation, remaining balance auto-calculation, and overdue alert flags.
   - Does **NOT** fabricate or claim live Razorpay / PhonePe auto-capture unless merchant SDK keys and verified server webhook signature verification are explicitly configured by the Store Owner in a future integration phase (clean optional adapter slot preserved for `Razorpay/PhonePe Future Hook`).

---

## 10. Admin Navigation Structure

Consolidates existing operations + new Master Catalogue & Wedding Management modules into a clean, role-filtered **20-module Sidebar** organized by 5 logical operational groups in `LayoutShell.tsx` (zero duplicate item/event menus):

### 10.1 Grouped Admin Navigation (Replaces Flat Unsorted List)

| Group | Admin Menu Item | Module ID | Responsibility |
| :--- | :--- | :--- | :--- |
| **1. Command & POS** | Overview Dashboard | `overview` | Live multi-outlet KPIs, active events count, enquiry & kitchen alerts |
| | Orders & Kitchen Display | `orders` | Retail website & walk-in KDS queue |
| | Billing & Walk-in POS | `pos` | Fast retail billing, thermal/A4 invoice printing |
| **2. Master Studio & Catalogues** | **Create Page & Master Catalogue** | `page-builder` | **CENTRAL BUILDER**: All Pages, Categories, Subcategories, Items, Variants, Icons & Themes |
| | *Dynamic Pinned Studio Pages* | `custom-page` | Quick-launch pinned pages (`showInAdminSidebar == true`) |
| | Café Menu Quick Stock & Price | `products` | Fast POS availability/prep-time & barcode toggle synced to Retail Menu |
| | Custom Cake Studio & Brands | `cake-studio` | Interactive 3D/layer cake materials & locked customer blueprints |
| **3. Events, Weddings & Partners** | Enquiries & Event Projects | `bulk-events` | Incoming Enquiries + Multi-Function Wedding/Event Projects & Checklists |
| | Quotations & Payment Ledger | `quotations-payments` *(New)* | Itemized Function Quotations, A4 PDF Generator, Client Approvals & Payment Receipts |
| | Vendors & Venues Directory | `vendors-venues` *(New)* | Vendor profiles, item linkages, availability, payouts + Banquet/Lawn Venue specs |
| | Equipment & Asset Inventory | `inventory` | Raw materials/expiry + Reusable Event Equipment allocation calendar |
| | Food Exhibition & Chefs | `food-exhibition` | Exhibition pavilions, tasting votes & chef/organiser showcases |
| **4. Customers & Growth** | Customers & Scoop Club | `customers` | Client CRM, event history, loyalty points & WhatsApp opt-ins |
| | Top Picks & Reviews | `top-picks-reviews` | Customer ratings, moderation & featured combos |
| | Marketing & Birthday Auto | `marketing` | Promo codes & automated WhatsApp birthday wishes |
| | Analytics, Social & SEO | `reports` | Revenue reports, quotation conversion funnel, SEO & PDF exports |
| **5. Operations & System** | Branches & Delivery Zones | `branches` | Outlets, opening hours, scheduled closures & service areas |
| | Planner & Team Chat | `planner-chat` | Date planner schedule & real-time voice/text team directives |
| | Licences, Vault & Services | `certifications` / `api-vault` / `services` | FSSAI/awards PDFs, Owner API Vault, Live service pause/coming-soon switches |
| | Settings, Theme & Roles + Live Site | `settings` / `storefront-preview` | Global brand theme, RBAC permissions, staff invites & live storefront preview |

*(Note: To keep the visible sidebar scannable cleanly at ~18–20 primary rows, `certifications`, `api-vault`, and `services` remain preserved modules accessible cleanly under Operations & System based on `rolePermissions` — zero existing routes removed!)*

---

## 11. Design System & UI Guidelines

Guided by `frontend_design/SKILL.md` and `references/3_saas_dashboard.md` while strictly preserving **One More Scoop**'s signature palette:

### 11.1 Visual Aesthetic & Typography
- **Brand Tokens (Preserved)**:
  - Primary Espresso Chocolate: `#411902`
  - Warm Ivory Canvas: `#FFF8F0` / `#FFFDF9`
  - Pure Crisp Card Surface: `#FFFFFF`
  - Champagne Gold Accent: `#D7A16B` / `#E6B980`
  - Royal Berry Accent: `#A5374F`
  - Hairline Dividers: `#DECEBD` / `border-stone-200`
- **Typography**:
  - Storefront Editorial Headings: `Playfair Display` / `Cormorant Garamond`
  - Clean Functional UI & Admin Console: `Plus Jakarta Sans` / `Raleway` (avoiding generic defaults)
  - All prices, GST figures, guest counts, phone numbers, dates, and quotation totals: **strictly `tabular-nums` / monospace alignment (`font-mono tabular-nums`)**.
- **Anti-Slop Discipline**:
  - Flat single-elevation cards (`1px` crisp border, no heavy cluttered drop-shadow card-sandwiches).
  - Clean text-link/tabular badges over excessive decorative pill clusters.
  - Zero fake telemetry/scoreboards or placeholder `"Coming Soon"` dead buttons.

### 11.2 Upgraded 3-Pane **Create Page & Master Catalogue Studio** Layout
Transforms `PageBuilderStudioScreen.tsx` from a 2-column form into a high-craft **3-Pane Builder Workspace** on desktop (collapsible drawer tabs on tablet/mobile):

```text
+-------------------------------------------------------------------------------------------+
| TOP STUDIO BAR: Active Page · Status [Draft / Published / Archived] | Mode Badge          |
|                 [Save Draft] [Publish Live] [Duplicate Page] [Preview Live Site ↗]         |
+---------------------+-----------------------------------------------+---------------------+
| LEFT PANE (~260px)  | CENTER CANVAS (flex-1)                        | RIGHT PANE (~360px) |
| Master Hierarchy    | Live Interactive Preview + Mode Switcher      | Contextual Inspector|
| Tree                |                                               |                     |
|                     | [Preview View]  vs  [Hierarchy Grid Editor]   | Tabs:               |
| + New Page          |  - Desktop / Tablet / Mobile width toggles    | • Properties        |
| Search pages/items  |  - Live rendered <CustomPageRenderer /> OR    | • Media & Gallery   |
|                     |    Interactive Category → Subcategory → Item  | • Pricing & GST     |
| ▼ Page: Wedding Dec |    card organizer with Drag/Reorder arrows    | • Variants & Addons |
|   ▼ Stage Decor     |  - Empty-state + populated-state real preview | • Page Styling/Icons|
|     • Royal Stage   |                                               | • Button & Nav      |
|     • Floral Stage  |                                               |                     |
|   ▼ Flower Decor    |                                               | [Duplicate Item]    |
|     • Entry Gates   |                                               | [Archive] [Delete]  |
+---------------------+-----------------------------------------------+---------------------+
```

- **Responsive Breakpoints**:
  - `>= 1280px (xl)`: Full 3-pane workspace with sticky Center Canvas & Right Inspector.
  - `768px–1279px (md/lg)`: Collapsible Left Tree Drawer + Center Canvas + Right Slide-Over Inspector.
  - `< 768px (mobile)`: Segmented switcher (`Hierarchy` | `Editor` | `Preview`) so every screen size remains usable with zero clipped buttons or horizontal overflow.

---

## 12. Exact Existing Files to Modify

Only surgical, incremental modifications will be made to existing files during implementation phases:

1. `src/types/oms.ts` — Add normalized Master Catalogue types (`MasterCataloguePageDoc`, `CatalogueCategoryDoc`, `CatalogueSubcategoryDoc`, `CatalogueItemDoc`, `MasterPricingType`), `EventProject`, `EventFunction`, `FunctionServiceSelection`, `VendorProfile`, `VenueProfile`, `QuotationDoc`, `PaymentLedgerEntry`, `EquipmentAsset`, and extend `ModuleId` (`'quotations-payments' | 'vendors-venues'`).
2. `src/types/storefront.ts` — Add `EventEnquiryBasketItem`, `StorefrontRoute` additions (`'catalogue-hub' | 'item-detail'`), and optional quotation/enquiry account views.
3. `src/utils/customPages.ts` — Preserve all 50-icon library & tile utilities; add migration/normalization helpers converting legacy `CustomBuiltPage` + `categories[]` + `items[]` seamlessly into `MasterCataloguePageDoc` + `CatalogueCategoryDoc` + `CatalogueSubcategoryDoc` + `CatalogueItemDoc`.
4. `src/screens/PageBuilderStudioScreen.tsx` — Evolve into the 3-pane Master Catalogue & Page Builder Studio (Page Tree, Category/Subcategory CRUD, Item Multi-Image Gallery, Pricing Types, GST, Variants/Add-ons, Min/Max Qty, Duplicate/Archive/Delete, Live Responsive Preview) while keeping existing Button/Icon/Theme/Banner/Font controls intact.
5. `src/components/CustomPageRenderer.tsx` — Upgrade to render 2-level Category → Subcategory filtering, pricing type badges, Item Detail Modal trigger, **Add to Retail Cart** + **Add to Event Enquiry Basket**, and live Firestore-backed item queries.
6. `src/components/LayoutShell.tsx` — Update sidebar into clean grouped navigation including `'quotations-payments'` and `'vendors-venues'`, plus dynamic Master Pages (`showInAdminSidebar`) badge/count accuracy.
7. `src/screens/SettingsRolesScreen.tsx` & `src/data/extendedSeedData.ts` — Register new `ModuleId` permissions cleanly in `ALL_MODULE_IDS`, `INITIAL_ROLE_PERMISSIONS`, and `MODULE_LABELS`.
8. `src/App.tsx` — Route `'quotations-payments'` and `'vendors-venues'` screens cleanly inside `ActiveScreenRouter`.
9. `src/context/OmsContext.tsx` — Add Master Catalogue / Event Project / Vendor / Venue / Quotation / Payment Ledger Firestore real-time listeners & CRUD operations (delegated cleanly into dedicated service modules so `OmsContext.tsx` shrinks in complexity rather than bloating past 5,100 lines).
10. `src/screens/BulkEventsScreen.tsx` — Evolve into unified Enquiries Inbox + Multi-Function Event & Wedding Project Manager linking directly to Master Catalogue items, Vendors, Venues, and Quotations (preserving existing catering rate/team tools cleanly).
11. `src/screens/StorefrontPreviewScreen.tsx` & `src/components/storefront/StorefrontHeader.tsx` — Wire `EventEnquiryBasketDrawer`, `CatalogueHubView`, `CatalogueItemDetailModal`, and Customer Account → *My Event Enquiries & Quotations*.
12. `src/components/storefront/AccountModal.tsx` — Add customer tab for viewing submitted Event Enquiries, reviewing/approving Quotations, downloading Quotation PDFs, and viewing payment installment status.
13. `server.ts` — Add hardened `POST /api/enquiries/submit` (public storefront enquiry ingestion with validation + rate limiting) and reuse `/api/invoices/host-pdf` (or add `/api/quotations/host-pdf`) for instant WhatsApp Quotation PDF link sharing.
14. `firebase-blueprint.json` & `firestore.rules` — Add entities and Eight-Pillar hardened security rules for all new normalized collections (validated via `@firebase/eslint-plugin-security-rules` and deployed via `DeployRules` RPC).

---

## 13. New Files Required

Cleanly modularized by domain (strict TypeScript, zero spaghetti):

### 13.1 Services & Data Seeds
- `src/services/masterCatalogueService.ts` — Firestore CRUD, batch migration from legacy `customPages` / `menuItems` / `decorItems` / `infraCatalog`, image upload via Firebase Storage + `mediaAssets` fallback, real-time queries.
- `src/services/eventManagementService.ts` — `eventProjects`, `functions`, `serviceSelections`, `tasks`, `guests`, and date-conflict checker against `vendors` & `equipmentAssets`.
- `src/services/vendorVenueService.ts` — CRUD & conflict checking for `/vendors` and `/venues`.
- `src/services/quotationPaymentService.ts` — GST/discount/optional-item math engine, `/quotations` versioning & status transitions, `/paymentLedger` installment & payout summaries.
- `src/data/masterCatalogueSeed.ts` — Non-destructive optional seed catalog containing the **21 Domain Pages (A–U)** with initial categories, subcategories, sample items, pricing types, and default vendors/venues.

### 13.2 Admin Screens & Components
- `src/components/pageBuilder/HierarchyTreePane.tsx` — Left tree explorer for Master Pages → Categories → Subcategories + search/status filters.
- `src/components/pageBuilder/CatalogueItemEditor.tsx` — Right/Center detailed item editor (multi-photo gallery uploader, pricing type + GST config, variants/add-ons builder, min/max qty, private `internalAdminNotes`, vendor linker, duplicate/archive).
- `src/screens/VendorsVenuesScreen.tsx` — Dedicated Admin workspace for Vendor Management, Venue Directory (halls/lawns/dimensions), Vendor Payouts & Date Availability.
- `src/screens/QuotationsPaymentsScreen.tsx` — Dedicated Admin workspace for Multi-Function Quotation Builder, Discount/GST/Terms editor, Client Approval tracker, PDF Quotation preview/download, and Advance/Balance Payment Ledger.
- `src/components/events/EventFunctionsManager.tsx` — Multi-day wedding function tabs, Master Catalogue service picker drawer, checklist tasks, and guest RSVP/room/pickup log.

### 13.3 Storefront Components & PDF Engine
- `src/components/storefront/CatalogueHubView.tsx` — Master directory of all published storefront pages grouped by service vertical.
- `src/components/storefront/CatalogueItemDetailModal.tsx` — Luxury multi-photo gallery, specifications, variant/add-on selector, min/max qty stepper, function preference, and Dual Action (*Add to Cart* / *Add to Event Plan*).
- `src/components/storefront/EventEnquiryBasketDrawer.tsx` — Slide-over multi-item Event & Wedding Plan Basket with multi-page summary, guest count, date, venue, and enquiry submission.
- `src/utils/pdfQuotationEngine.ts` — Branded multi-page A4 PDF Quotation generator using `jsPDF` + `jspdf-autotable` (cover/client summary, function-by-function itemized tables, optional add-on section, GST & discount summary, payment milestones, terms & signature block).

---

## 14. Dependencies & Security Rules

### 14.1 Dependencies Check (`package.json`)
Already installed and verified in `package.json`:
- `firebase` (`^13.5.0`) — Firestore + Auth + Firebase Storage (`getStorage` already initialized in `src/firebase.ts`)
- `jspdf` (`^4.2.1`) & `jspdf-autotable` (`^5.0.9`) — Multi-page A4 PDF Quotation & Receipt generation
- `lucide-react` (`^0.546.0`) — Consistent icons
- `motion` (`^12.23.24`) — Smooth editorial transitions
- `@firebase/eslint-plugin-security-rules` (`^0.0.2`) & `eslint` (`^10.17.0`) — Rules verification.
- **No heavy external UI frameworks needed**. Optional lightweight helper only if drag-and-drop sorting is desired, though clean Up/Down + numeric `sortOrder` + HTML5 native drag works with **zero extra npm dependencies**.

### 14.2 Firebase Storage Strategy
- Use existing `src/firebase.ts` `storage` instance (`storage.rules` already permits authenticated verified writes up to 25 MB for `image/*` and `video/*` and public `read` under `/one-more-scoop/...`).
- Upload item galleries, page banners, and venue floorplans to `/one-more-scoop/catalogue/{pageId}/{itemId}/...`, storing compact HTTPS `downloadURL` strings in Firestore (`<= 500` chars per URL). Retain `mediaAssets` content-addressed offload only as automatic fallback if Storage quota/CORS fails.

### 14.3 Security Rules (`firestore.rules` + `firebase-blueprint.json`)
All new collections follow the **Eight Pillars of Hardened Rules**:
1. **Default-Deny Net**: Preserved at root (`match /{document=**} { allow read, write: if false; }`).
2. **ID Poisoning Guards**: `isValidId(docId)` (`^[a-zA-Z0-9_\-]+$`, 1–128 chars) on every `get`, `create`, `update`, `delete` path (never unnecessarily blocking `list`).
3. **Anti-Update-Gap Blueprints**: Dedicated `isValidMasterPage()`, `isValidCatalogueCategory()`, `isValidCatalogueSubcategory()`, `isValidCatalogueItem()`, `isValidEventProject()`, `isValidEventFunction()`, `isValidVendor()`, `isValidVenue()`, `isValidQuotation()`, `isValidPaymentEntry()` validating `keys().hasAll(...)`, `keys().hasOnly(...)`, strict types, string lengths, bounded array sizes (`<= 20` variants/addons, `<= 10` gallery images), and `request.time` server timestamps.
4. **Master Gate on Subcollections**: `/eventProjects/{projectId}/functions/{functionId}` and `/serviceSelections/{selectionId}` check `exists()`/`get()` on parent `/eventProjects/{projectId}` (client read allowed only if `clientUid == request.auth.uid`; all writes `isStaff()`).
5. **PII & Margin Isolation**:
   - `/catalogueItems/{itemId}` is publicly readable **only** when `status == 'published'` and contains **zero** cost/margin/internal notes.
   - `/catalogueItems/{itemId}/privateMeta/admin` requires `isStaff()` to read and `isAdmin()` to write.
   - `/vendors`, `/paymentLedger`, `/eventProjects/*/guests` strictly deny unauthenticated public access.
6. **Public Customer Enquiries**: Signed-in customers can create `/enquiries` with `customerUid == request.auth.uid` & `status == 'New'`, and read only their own `customerUid == request.auth.uid` enquiries. Updates on quotes/projects from client side are tightly restricted (`affectedKeys().hasOnly(['clientApprovalStatus', 'clientApprovalNote', 'clientRespondedAt', 'updatedAt'])`) so clients cannot alter prices or GST!
7. **Lint & Deploy Workflow**: Every change to `firestore.rules` will first be synced in `firebase-blueprint.json`, linted with `@firebase/eslint-plugin-security-rules`, and deployed via `DeployRules` (`rpc_action`).

---

## 15. Development Phases & Testing Plan

Implementation proceeds in **7 verified incremental phases**. Each phase compiles cleanly, maintains backward compatibility, and undergoes functional + build + TypeScript verification before advancing:

| Phase | Scope | Deliverables | Verification Gate |
| :--- | :--- | :--- | :--- |
| **Phase 1: Schema, Rules & Master Catalogue Services** | `oms.ts`, `firebase-blueprint.json`, `firestore.rules`, `masterCatalogueService.ts`, legacy-to-master migration utility, optional **21 Pages (A–U)** seed | Normalized Firestore schema + deployed rules + dual-read bridge preserving existing `settings.customPages` | ESLint Security Rules pass (0 findings), `DeployRules`, `tsc --noEmit`, `vite build` |
| **Phase 2: Upgraded Create Page Studio (3-Pane Builder)** | `PageBuilderStudioScreen.tsx`, `HierarchyTreePane.tsx`, `CatalogueItemEditor.tsx` | Full Page → Category → Subcategory → Item → Variants/Add-ons CRUD, multi-photo gallery upload, 9 pricing types, GST, min/max qty, duplicate/archive, live desktop/tablet/mobile preview | Create page → add category → add subcategory → add item with 3 photos & variants → publish → reload verification |
| **Phase 3: Storefront Dynamic Catalogue, Detail View & Dual Basket** | `CustomPageRenderer.tsx` v2, `CatalogueHubView.tsx`, `CatalogueItemDetailModal.tsx`, `EventEnquiryBasketDrawer.tsx`, `StorefrontHeader.tsx`, `server.ts` `/api/enquiries/submit` | 2-level Category/Subcategory browsing, gallery lightbox, variant/addon price live math, min/max qty, Direct Add-to-Cart + Multi-page Event Enquiry Basket submission | End-to-end storefront cart order + multi-page event enquiry submission + persistence verification across refresh |
| **Phase 4: Event & Wedding Management (Multi-Function)** | `BulkEventsScreen.tsx` upgrade, `EventFunctionsManager.tsx`, `eventManagementService.ts` | Enquiry-to-Project conversion, unlimited Event Functions (Haldi/Mehendi/Sangeet/Shaadi/Reception), Master Catalogue picker inside functions, guest RSVP/room tracker, task checklist | Convert enquiry → add 3 functions → attach catalogue items without duplication → verify subcollection persistence |
| **Phase 5: Vendors, Venues & Asset Conflict Guard** | `VendorsVenuesScreen.tsx`, `vendorVenueService.ts`, `LayoutShell.tsx` nav integration | Master Vendors linked to catalogue items, Banquet/Lawn Venues with halls & capacities (`Page G`), date double-booking conflict alerts, equipment asset counts | Create vendor + link to catalogue item + create venue + assign to Haldi/Wedding functions + verify overlap alert |
| **Phase 6: Quotations, A4 PDF Engine & Payment Ledger** | `QuotationsPaymentsScreen.tsx`, `quotationPaymentService.ts`, `pdfQuotationEngine.ts`, `AccountModal.tsx` client view | Multi-function quotation builder, optional items, discounts, CGST/SGST/IGST math, T&C, client online review/approval, branded multi-page PDF Quotation + advance/balance payment receipts | Generate multi-function quote → download A4 PDF → client approves → log advance & balance payments → verify math |
| **Phase 7: Full Regression, RBAC Audit & Production Polish** | Responsive audit (mobile/tablet/desktop), RBAC permission enforcement across all 4 roles, POS/KDS/Storefront regression check | Zero broken imports, clean ESLint, verified Firestore permissions per role, performance & bundle audit | Full E2E walkthrough (`tsc --noEmit`, `vite build`, `lint_applet`, Firebase rule audit) |

---

## 16. Risks and Rollback Plan

| Risk | Likelihood / Impact | Mitigation Strategy | Rollback Plan |
| :--- | :--- | :--- | :--- |
| **1. Firestore 1 MiB Document Limit / Legacy Migration Conflict** | High if old arrays stay unbounded | Move all new pages/categories/items/events/quotes into normalized individual documents; keep `offloadMediaAssetsForCloud` + Firebase Storage URLs so item docs stay < 10 KB. Run idempotent non-destructive migration (`legacyCustomPageId` deduplication). | Keep legacy `settings.customPages` untouched during Phases 1–3 as read fallback; a single feature toggle can revert custom pages to legacy renderer without data loss. |
| **2. Anonymous Public Enquiry Security vs UX** | High (unauthenticated storefront visitors vs strict Firestore rules) | Never open public unauthenticated `allow create` on raw Firestore collections without strict validation/anti-abuse. Route unauthenticated visitor enquiries through `POST /api/enquiries/submit` (validated & rate-limited on Express) while signed-in customers write directly via `customerUid == auth.uid`. | Fallback to prompting 1-tap Google Sign-In modal when submitting Event Basket if Express endpoint is unavailable. |
| **3. Ephemeral Container Disk on Cloud Run (`server.ts`)** | Medium (`.tmp_invoices/` PDF links reset on container restart) | Treat `server.ts` hosted PDF cache purely as short-lived WhatsApp sharing transport (existing behavior); permanently store Quotation structured data in Firestore so any Quotation PDF can be deterministically regenerated client-side (`jsPDF`) anytime. | Instant client-side `jsPDF` regeneration works with zero server state. |
| **4. Confusing Retail Cart vs Event Enquiry Basket** | Medium (customers mixing gelato cups with 300-pax tent rentals) | Separate **Quick Order Cart** (emerald/espresso bag badge) from **Event & Wedding Plan Basket** (champagne event planner badge) with crisp labels and clear `interactionMode` per Master Page. | Pages with `'both'` offer two unambiguous CTAs (`Buy Now` vs `Add to Event Plan`). |
| **5. Firestore Permission / Index Errors During Rollout** | Medium when deploying composite queries | Keep queries single-field indexed where possible and do client-side secondary sort on bounded page/function sets; validate every `firestore.rules` change with `@firebase/eslint-plugin-security-rules` and deploy rules **before** activating new client queries. | Each phase is isolated in its own service module and UI screen; reverting a module screen leaves core POS, KDS, Storefront Menu, and Cake Studio completely operational. |

---

**Next Step:** Review this blueprint and confirm approval (or share adjustments to any section, taxonomy page, or phase priority) before Phase 1 implementation begins.
