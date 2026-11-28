# Developer OS (`developer_os`) — Complete Technical, Product & Reality-Audit Context

> **Snapshot Timestamp:** 27 November 2026, 3:04 PM IST  
> **Codebase Workspace:** `Tharo-core` (`web/` Next.js 16 Frontend + `kernel-os/` Express + MongoDB Backend)  
> **Vertical ID:** `developer_os` (Legacy alias handled in root shell/adapters: `real_estate`)  
> **Document Purpose:** 100% self-contained, exhaustive system specification covering every macro workspace, sub-page, view mode, table column, grid card, modal, paged drawer, input field, calculation formula, API route, Mongoose model, shared shell control, and wiring reality status (`[LIVE MONGODB + EXPRESS API]`, `[HYBRID API + SEED/LOCALSTORAGE FALLBACK]`, `[FRONTEND STATE / LOCAL SIMULATION]`) for external AI benchmarking and gap analysis.

---

## Part 1 — Executive Summary, Vertical Identity & Feature Matrix

### 1.1 Vertical Identity & Domain Terminology (`web/src/config/verticals/developerConfig.tsx`)
Developer OS (`developer_os`) transforms the Tharo multi-vertical kernel into a RERA-first real estate builder and promoter operating system across dual jurisdictions (**India INR / MahaRERA & State RERA** and **Dubai UAE AED / DLD**).

| Config Property | Exact Value in `DEVELOPER_CONFIG` |
|---|---|
| `id` | `developer_os` |
| `displayName` | `Developer OS` |
| `tagline` | `From Land Feasibility to Possession & 70/30 RERA Escrow` |
| `accentColor` / `accentBgClass` | `#059669` (Emerald) / `bg-emerald-600` |
| `terminology.entityNoun` | `Developer / Builder Firm` |
| `terminology.itemNoun` | `Inventory Unit` |
| `terminology.contactNoun` | `Buyer / Allottee` |
| `terminology.providerNoun` | `Project Director / Engineer` |
| `terminology.licenseLabel` | `MH-RERA / DLD Project Registration No` |
| `terminology.licensePlaceholder` | `e.g. P51900048102` |
| `terminology.busyStatusLabel` | `On Site` (maps to `inclinic` agent presence key in `UtilityRail`) |
| `terminology.taxLabel` | `GST / RERA` |
| `terminology.workspaceTitle` | `Developer Firm Profile` |
| `mockSeederEndpoint` | `POST /api/real-estate/developer/seed-mock` |

### 1.2 Default Roles, Permission Modules, Branches & Seeded Staff (`developerConfig.tsx`)
- **Default Roles (2):**
  1. `role_dev_managing_director` — *Managing Director & Group Promoter* (`isAdmin: true`, scope: `Organisation`, dataScope: `All Branches`, all 14 modules full access).
  2. `role_developer_director` — *Developer Director / VP Sales* (`isAdmin: true`, scope: `Organisation`, dataScope: `All Branches`, all 14 modules full access).
- **Configured Permission Modules (14):**
  `dashboard` (Overview & Command Center), `projects` (Projects, Towers & Inventory Matrix), `leads` (Buyer CRM & Inquiries), `site_visits` (Experience Centre & Site Visits), `deals` (Bookings, Allotments & BBA), `construction` (Construction Milestones & Snagging QA), `channel_partners` (Channel Partner Empanelment & Kits), `society_land` (Land & Section 79A Redevelopment), `deal_room` (RERA 70/30 Escrow & Deal Room), `vastu_analyse` (Floor Plan Studio), `whatsapp` (WhatsApp Chats & Buyer Broadcasts), `automate` (Automation Workflows), `settings` (Firm Profile & RERA Governance), `connectors` (Payment & Telephony Connectors).
- **Default Multi-Branch Topology (2):**
  1. `branch_dev_mumbai` — `Skyline Developers — Mumbai HQ (BKC)` (Code: `DEV-BOM`, City: `Mumbai`, Country: `IN`, Currency: `INR`).
  2. `branch_dev_dubai` — `Skyline Developments LLC — Dubai` (Code: `DEV-DXB`, City: `Dubai`, Country: `AE`, Currency: `AED`).
- **Default Staff Roster (2):**
  - `usr_dev_md` (`Aarav Deshmukh`, `aarav@tharo-dev.in`, Group Managing Director, `branch_dev_mumbai`, `isSuperAdmin: true`, All Branches).
  - `usr_dev_vp` (`Zaid Al-Mansoor`, `zaid@tharo-dev.ae`, Director — Dubai Portfolio, `branch_dev_dubai`, `isSuperAdmin: false`, Assigned Branch).

### 1.3 Latest Implemented Feature Matrix (As of 27 Nov 2026, 3:04 PM IST)

| Workspace / Surface | Nav Key / Route | Primary Component(s) | Wiring Status |
|---|---|---|---|
| **Overview Dashboard** | `dashboard` | `RealEstateDashboardView.tsx`, `DashboardWidgetGrid.tsx`, `WidgetRegistry.ts` (`14` `dev_*` widgets), `WidgetCardContent.tsx` | `[HYBRID API + SEED/LOCALSTORAGE FALLBACK]` |
| **Projects & Inventory Folder Explorer** | `projects`, `inventory` | `DesktopFolderExplorer.tsx` (`scope="developer"`), `ExplorerInspectorPane.tsx`, `ExplorerModals.tsx`, `DirectoryShareModal.tsx`, `MediaAssetEditor.tsx` | `[LIVE MONGODB + EXPRESS API]` |
| **Clients, Database, Call Queue & Sales Pulse** | `leads` (`alias: clients, marketing`) | `DeveloperClientsView.tsx`, `ClientAddPagedPanel.tsx`, `ClientLeadDossierDrawer.tsx`, `ClientsFilterPanel.tsx`, `CallQueueRunner.tsx`, `CallWorkflowModal.tsx`, `FloatingCallBar.tsx`, `BatchPromoteAssignModal.tsx`, `DatabaseBulkImportModal.tsx`, `QuickHandoffModals.tsx`, `SalesTeamPulseView.tsx` | `[LIVE MONGODB + EXPRESS API]` |
| **Site Visits & Pipo Voice Assistant** | `site_visits` | `RealEstateSiteVisitsView.tsx`, `SiteVisitPipoAssistant.tsx` | `[LIVE MONGODB + EXPRESS API]` (STT/LLM requires Gemini/Groq env keys) |
| **Bookings, Allotments & BBA Desk** | `deals` (`alias: rental_mgmt`) | `RealEstateDealsView.tsx` | `[LIVE MONGODB + EXPRESS API]` (Printing/HTML local window) |
| **Construction Milestones & Snagging QA** | `construction` (`alias: milestones, management`) | `DeveloperConstructionView.tsx` | `[LIVE MONGODB + EXPRESS API]` |
| **Channel Partner Network & Broadcasts** | `channel_partners` (`alias: brokers`) | `DeveloperChannelPartnersView.tsx`, `DeveloperRegistrationModal.tsx` | `[LIVE MONGODB + EXPRESS API]` (Broadcast returns `wa.me` links if WABA dispatch bypassed) |
| **Land, Society & Sec 79A Redevelopment** | `society_land` (`alias: redevelopment`) | `RealEstateRedevelopmentView.tsx` | `[LIVE MONGODB + EXPRESS API]` |
| **Documents, Statutory & 70/30 Escrow** | `deal_room` | `RealEstateDealRoomView.tsx`, `RealEstateComplianceDrawer.tsx` | `[LIVE MONGODB + EXPRESS API]` |
| **Floor Plan & VastuFlow CAD Studio** | `vastu_analyse` -> `/developer/vastu` | `web/src/app/developer/vastu/page.tsx`, `VastuWorkspaceShell.tsx` (`web/src/features/vastuflow/*`) | `[HYBRID API + LOCAL STUDIO STATE]` |
| **Public Folder & Micro-Listing Portal** | `/p/[...slug]` | `PublicDirectoryView.tsx`, `PublicMicroListingView.tsx` + 7 `Public*` sub-components | `[LIVE MONGODB + EXPRESS API]` (No Auth) |
| **Legacy / Orphaned Developer Views** | `RealEstateHubView.tsx` (`vertical="real_estate"`) or unmounted | Active in `real_estate` hub only: `RealEstateProjectsView.tsx`, `RealEstateInventoryView.tsx`, `RealEstateLeadsView.tsx`, `RealEstatePropertiesView.tsx`, `RealEstateCommissionsView.tsx`, `RealEstateManagementView.tsx`; Unimported/Orphaned: `RealEstateIntelligenceView.tsx`, `RealEstateMarketingView.tsx` | `[LIVE MONGODB + EXPRESS API]` (Orphaned in `developer_os` UI) |
| **Omnichannel & Governance Chrome** | Global Shell | `Header.tsx`, `FloatingNavRail.tsx`, `UtilityRail.tsx`, `UtilitySidePanels.tsx`, `CommandSearchModal.tsx`, `NotificationDrawer.tsx`, `UserProfileModal.tsx`, `ChatsView.tsx`, `TemplatesView.tsx`, `BroadcastView.tsx`, `AutomationView.tsx`, `ConnectorsView.tsx`, `PipoAIDrawer.tsx` | Mixed `[LIVE]` & `[HYBRID / SIMULATION]` (detailed per tab below) |

---

## Part 2 — Global Shell, Navigation Bars & Ambient Workspace (`page.tsx`, `DeveloperOSHubView.tsx`)

### 2.1 Root Orchestrator & URL/Storage State (`web/src/app/page.tsx`)
- **Deep-Link Query Params Synced:** `?vertical=developer_os&tab=<tab>&subtab=<subtab>` via `window.history.pushState` / `popstate`.
- **Persisted `localStorage` Keys:** `tharo_active_vertical`, `tharo_active_tab`, `tharo_developer_os_subtab`, `tharo_developer_widgets_visible`.
- **Active Developer Hub Shell (`web/src/components/real_estate/developer/DeveloperOSHubView.tsx`):**
  - Renders optional top header bar (`HEADERED_DEV_SUBTABS = { leads: 'Clients' }`) with **`Show Widgets` / `Hide Widgets`** toggle button (`tharo_developer_widgets_visible` localStorage + `tharo-developer-widgets-change` custom event).
  - Resolves **`SUBTAB_ALIASES`** before rendering child module:
    - `clients` → `leads`
    - `milestones` → `construction`
    - `brokers` → `channel_partners`
    - `redevelopment` → `society_land`
    - `management` → `construction`
    - `rental_mgmt` → `deals`
    - `marketing` → `leads`
    - `intelligence` → `dashboard`
  - Listens to `window` event `tharo:open-re-compliance-settings` to slide open `<RealEstateComplianceDrawer />`.

### 2.2 Upper Bar (`web/src/components/layout/Header.tsx`, `46px` fixed height)
1. **Leading Edge:**
   - **Mobile Menu Toggle** (`md:hidden`, opens mobile drawer inside `FloatingNavRail`).
   - **Collapsible WhatsApp Group Pill** (`#25D366` accent): Toggle button (`whatsappExpanded` state persisted) expanding a horizontal segmented capsule containing **4 tabs**:
     - `Chats` (`chats`)
     - `Contacts` (`contacts`)
     - `Templates` (`templates`)
     - `Broadcast` (`broadcast`)
   - **Hairline Vertical Partition (`w-px h-4`)** separating WhatsApp capsule from **2 constant platform tabs**:
     - `Automate` (`automation`)
     - `Connectors` (`connectors`)
2. **Trailing Edge:**
   - **Wallet Balance Pill** (clickable trigger opening Billing section / wallet info):
     - **Wiring Gap Audit Note:** Line ~284 of `Header.tsx` hardcodes `₹` (`INR`) currency prefix (`₹{walletBalance.toLocaleString('en-IN')}`) even when `developer_os` switches to the Dubai branch (`DEV-DXB` / `AED`).
   - **Suggestions Bell / Sparkles Pill** (`lightbulb` / `suggestions`): Opens `SuggestionsView` panel with badge count of pending actions from `useSuggestionsEngine`.
   - **Global Search Pill (`⌘K`):** Clicking or pressing `Cmd+K` / `Ctrl+K` anchors `<CommandSearchModal />`.
   - **Pipo AI Pill:** Opens/focuses `<PipoAIDrawer />` (`Alt+V` shortcut indicator).
   - **Notifications Bell:** Opens `<NotificationDrawer />` with red unread badge counter (`unreadCount`).

### 2.3 Global Command Search (`web/src/components/layout/CommandSearchModal.tsx`)
- **UI Container:** `TahoeAnchoredPopover` (`width={400}`), keyboard navigable (`↑` / `↓` / `Enter` / `Esc`), filters live on keystroke.
- **Data Sources & Wiring Reality:**
  - **Contacts Group `[LIVE MONGODB + EXPRESS API]`:** Queries `GET /api/customers?tenantId=...` with query filter, opens buyer WhatsApp chat thread on select.
  - **Navigation & System Commands `[FRONTEND STATE]`:** Matches Developer OS tabs (`Overview`, `Projects`, `Clients`, `Site Visits`, `Bookings`, `Construction`, `Channel Partners`, `Land & Society`, `Deal Room`, `Floor Plan Studio`) and utility commands (`Switch Theme`, `System Logs`, `Settings`, `Simulator`).
  - **Projects & Inventory Group `[FRONTEND STATE / HARDCODED STATIC DEMO]`:** Lines 693–749 contain a static hardcoded `realEstateDataRecords` array (`Skyline Crest Phase 1`, `Unit 402`, etc.) rather than querying `/api/real-estate/projects` or `/api/real-estate/inventory`! Selecting them navigates to `developer_os` tabs.

### 2.4 Left Sidebar (`web/src/components/layout/FloatingNavRail.tsx`)
- **Geometry & Persistence:** Collapsible Tahoe floating rail (`224px` expanded / `56px` collapsed, persisted in `localStorage` key `tharo_features_expanded`). When collapsed, hovering an item displays breakout floating tooltips; includes scroll-for-more bottom cue gradient.
- **Developer OS Vertical Menu (`navPages` from `DEVELOPER_CONFIG`):**
  1. `Overview` (`dashboard`)
  2. `Projects` (`projects`)
  3. `Clients` (`leads`)
  4. `Site Visits` (`site_visits`)
  5. `Bookings` (`deals`)
  6. `Construction` (`construction`)
  7. `Channel Partners` (`channel_partners`)
  8. `Land & Society` (`society_land`)
  9. `Documents & Escrow` (`deal_room`)
  10. `Floor Plan Studio` (`vastu_analyse` — routes to Next.js page `/developer/vastu`; visibility controlled by `vastuEnabledByOs` feature flag in `UtilitySidePanels`).
- **Active Branch Subtitle:** Displays active branch name/code (`DEV-BOM` Mumbai / `DEV-DXB` Dubai) at top of drawer.
- **Mobile Navigation Sheet (`md:hidden`):** Embeds full OS Switcher (`Clinic OS`, `Salon OS`, `Developer OS`, `Channel Partner OS`), Plan tier switcher (`BASIC`/`PRO`/`ULTRA`), Persona switcher, `Seed Demo`, `Edit Widgets`, and `Light/Dark` appearance toggle.

### 2.5 Right Utility Rail & Two-Stage Utility Popovers (`UtilityRail.tsx`, `UtilitySidePanels.tsx`)
- **Right Rail (`UtilityRail.tsx`, `52px` fixed strip):**
  - **Top Group:** `Go Back` (`ArrowLeft`), `User Profile Avatar` (`PersonalProfileModal`) with live 4-state presence ring (`online` emerald, `inclinic` [displayed as **"On Site"** per `developerConfig.tsx`] amber, `away` slate, `offline` zinc — persisted via `PUT /api/agents/status`), plus slide-over triggers for right utility workspace views (`Calendar`, `Contacts`, `Suggestions`, `Simulator`).
  - **Bottom Group:** `Edit Widgets` (`EditWidgetsModal.tsx`), `Appearance` (Light / Dark theme toggle updating `tharo_theme`), `Settings` (`Settings` gear triggering Stage 1 of `UtilitySidePanels.tsx`).
- **Two-Stage Settings Popover (`UtilitySidePanels.tsx`):**
  - **Stage 1 Menu (6 rows):** `Workspace Settings` (navigates to Stage 2), `Switch Branches` (gated by `isSuperAdmin` and `plan !== 'BASIC'`), `Switch Operating System` (`Clinic OS`, `Salon OS`, `Developer OS`, `Channel Partner OS`, plus `Cycle Next OS`), `Demo & Simulation`, `Language` (`English (en)` / `Hindi (hi)` — UI state toggle only), `Audit & System Logs` (opens `SystemLogsModal`).
  - **Stage 2 — Workspace Settings Submenu:** Direct shortcuts into the 8 `UserProfileModal` modules (`Personal Profile`, `Roles & Permissions`, `Org & Branches`, `Integrations & Cloud API`, `Billing & Subscription`, `Security & Privacy`, `AI Receptionist`, `Payments & GST`, `Operating Hours`), **Feature Toggles** (`Floor Plan Studio (VastuFlow)` toggle updating `vastuEnabledByOs`), and **Real Estate Governance** button (`Compliance & Tax Rules` -> dispatches `tharo:open-re-compliance-settings` to open `RealEstateComplianceDrawer`).
  - **Demo & Simulation Drawer:** Allows instant switching between `BASIC` / `PRO` / `ULTRA` plans, switching Demo Personas (roles), and triggering **Demo Data Seeder** (`no_data`, `medium`, `large` volumes across `single` current OS or `all` 4 OSes via `POST /api/dev/seed-demo` & `POST /api/dev/seed-all-os`).

### 2.6 Notification Center & Tenant Alert Banner (`NotificationDrawer.tsx`, `ClientResolutionAlertBanner.tsx`)
- **`NotificationDrawer.tsx` (`[HYBRID API + LOCAL]`):** Slide-over drawer with filter tabs (`All`, `Chats`, `SLA`, `System`), grouped chronologically (`notificationGrouping.ts`), mark-all-read, and click-to-jump navigation to the conversation or lead.
- **`ClientResolutionAlertBanner.tsx` (`[LIVE MONGODB + EXPRESS API]`):** Polls `GET /api/admin/tenant-alerts/:tenantId` to surface urgent platform/WABA/SLA incidents directly at the top of the workspace.

### 2.7 Edit Widgets HUD & Stack Picker (`EditWidgetsModal.tsx`, `StackPickerModal.tsx`)
- **`EditWidgetsModal.tsx`:** Interactive Tahoe macOS widget gallery scoped to `developer_os` (`14` `dev_*` widgets). Supports live widget search (`Search Widgets`), category browsing, drag/toggle pinning onto the Overview grid, size selection (`small`, `medium`, `wide`, `large`), and opening **`StackPickerModal.tsx`** to bundle multiple Developer OS widgets into an interactive stacked card.

### 2.8 Pipo AI Voice & Text Copilots (`PipoAIDrawer.tsx` vs `SiteVisitPipoAssistant.tsx`)
> [!WARNING]
> **Critical Wiring Distinction Between the Two Pipo Engines:**
> Developer OS exposes **two completely separate Pipo assistants** with very different backend wiring:

- **`PipoAIDrawer.tsx` + `PipoFloatingMic.tsx` + `usePipoVoiceRecorder.ts` + `PipoActionToast.tsx`** (`Alt+V`): Multi-thread chat/voice drawer persisted in `localStorage` (`tharo_pipo_threads`) with undoable action toasts (`PipoActionToast.tsx`). Voice audio recorded via `MediaRecorder` and transcribed via Whisper (`POST /api/pipo/command` multipart or JSON text command), plus `POST /api/pipo/undo` rollback support and thumb up/down feedback icons.
   - **Stale / Generic Prompt Fallback Reality `[AUDIT GAP]`:** Only `vertical === 'salon'` has dedicated starter prompts (`SALON_STARTER_PROMPTS` / `SALON_QUICK_PRESETS`). When `vertical === 'developer_os'`, it renders generic `STARTER_PROMPTS` (`'Book appointment tomorrow 4 PM'`, `'Tag latest lead as VIP'`, `'Summarize open follow-ups'`) and `QUICK_PRESETS` (`'Schedule site visit for tomorrow 11 AM'`, `'Move lead to Qualified stage'`, `'Draft WhatsApp follow-up reminder'`).
   - **Backend Execution Gap (`kernel-os/src/core/pipo/pipoExecutor.ts` L401-546 & `PipoAIDrawer.tsx` L303/347):** Only `vertical === 'salon'` has rich domain CRUD handlers in `pipoExecutor.ts`. **`developer_os` falls through to the generic default `switch` block**, mutating generic `Customer` / `SlotReservation` records (using legacy medical fallback names like `'Dr. Sneha'`) rather than `RealEstateLead` / `RealEstateUnit` / `RealEstateDeal`, AND `PipoAIDrawer.tsx` dispatches `'salon-data-updated'` instead of a real-estate refresh event! Strict non-TTS/non-dialing boundary (never speaks aloud or places outbound PSTN calls).
2. **Scoped `SiteVisitPipoAssistant.tsx` + `siteVisitRouter.ts` + `siteVisitAgent.ts`:**
   - **Wiring Status: `[LIVE MONGODB + EXPRESS API]` (AI extraction requires `GEMINI_API_KEY` or `GROQ_API_KEY`).**
   - Strictly scoped to `RealEstateSiteVisit` workflows (`CREATE` / `UPDATE` / `DELETE`, multi-visit itinerary staging, natural-language Hindi/English normalization).
   - Endpoints: `POST /api/pipo/site-visit/chat`, `POST /api/pipo/site-visit/commit` (with 15-second frontend auto-commit countdown), `POST /api/pipo/site-visit/cancel`, `POST /api/pipo/site-visit/undo/:token` (60-second rollback).

---

## Part 3 — Core Developer OS Feature Modules (Deep Section-by-Section Spec)

### 3.1 Overview (`dashboard` — `RealEstateDashboardView.tsx`, `DashboardWidgetGrid.tsx`, `WidgetRegistry.ts`, `WidgetCardContent.tsx`)
> **Wiring Status:** `[HYBRID API + SEED/LOCALSTORAGE FALLBACK]` — Live telemetry from `GET /api/real-estate/telemetry` & `/api/real-estate/kpis` + `/api/real-estate/intelligence/summary`, combined with local layout state. Note: Unlike Channel Partner OS (`BrokerCockpitView.tsx`), Developer OS `Overview` has **NOT** yet been migrated to the Salon OS 2-line greeting hero / `SalonDatePicker` layout and still uses the `Real Estate Operations Command Center` banner!

- **Header Controls & Filters:**
  - Time Scope selector (`day` / `week` / `month` / `quarter` / `year`).
  - Region / Jurisdiction Country Switcher (`GLOBAL` All Regions / `IN` India ₹ / `AE` Dubai AED) updating KPI formatting cleanly.
  - Role-gated Admin vs Project Manager sections (`isSuperAdmin` checks on revenue/escrow widgets).
- **Primary Telemetry Cards & Section Strips:**
  - `Inventory Absorption`, `CRM & Site Tour Pipeline`, `Escrow & Snags`, `Buyer Pipeline`, `Closing Momentum`, `Partner Network`.
- **Complete Catalog of 14 `dev_*` Bento Widgets (`WidgetRegistry.ts` & `WidgetCardContent.tsx`):**
  1. `dev_developer_units` — *Developer Units Inventory* (Total / Available / Held / Reserved / Booked / Sold breakdown + occupancy %).
  2. `dev_absorption_velocity` — *Monthly Absorption Rate* (Units booked this cycle + sq.ft absorbed vs trailing baseline).
  3. `dev_site_visits_tour` — *Site Visits & Model Tours* (Scheduled / In Progress / Visited today, clickable jump to `site_visits`).
  4. `dev_active_crm_inquiries` — *Active Buyer Inquiries* (Pipeline breakdown across New / Contacted / Qualified / Site Visit / Negotiation).
  5. `dev_recent_units_inventory_grid` — *Floor Plate Inventory Grid* (Live compact unit badges color-coded by status: emerald Available, amber Held, cyan Reserved, indigo Booked, slate Sold).
  6. `dev_booking_deals_bba` — *Bookings & BBA Pipeline* (Active deals, Executed BBAs, >10% RERA Pre-BBA cap warning count).
  7. `dev_channel_partner_pipeline` — *Channel Partner Network* (Verified RERA/ORN CPs, active protected lead registrations, CP GMV).
  8. `dev_total_pipeline_value` — *Gross Booking Pipeline* (Weighted INR / AED booking value across active deals).
  9. `dev_rera_escrow_balances` — *RERA Escrow & Compliance* (Computed `70%` Designated RERA Escrow balance vs `30%` Developer Operating Pool).
  10. `dev_demand_collections` — *Slab Demand Collections* (Total billed vs cleared collections vs overdue receivables).
  11. `dev_construction_milestone_meter` — *Construction Slabs Progress* (Tower-level structural completion % & Form-1 architect-certified stages).
  12. `dev_pipo_ai_insights` — *Pipo AI Absorption Copilot* (Top matched high-intent buyers & stalled follow-ups from `/api/real-estate/intelligence/summary` with 1-click WhatsApp Nudge button calling `POST /api/real-estate/intelligence/nudge`).
  13. `dev_snag_handover` — *Quality Snags & Handover* (Open vs In Remediation vs Verified Closed pre-handover defects).
  14. `dev_multi_project_portfolio` — *Multi-Project Portfolio* (Branch/city roll-up across Mumbai `DEV-BOM` and Dubai `DEV-DXB` launches).
- **Backend Endpoints:** `GET /api/real-estate/kpis`, `GET /api/real-estate/telemetry?vertical=developer_os&timeScope=...&country=...`, `GET /api/real-estate/leads`, `GET /api/real-estate/deals`, `GET /api/real-estate/intelligence/summary`, `POST /api/real-estate/intelligence/nudge`.

---

### 3.2 Projects & Inventory Folder Explorer (`projects` & `inventory` — `DesktopFolderExplorer.tsx` [`scope="developer"`])
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` across `RealEstateDirectory`, `RealEstateProject`, `RealEstateUnit`, and `RealEstateProperty`. Note: `projects` opens in Folder Hierarchy mode (`initialFlatMode=false`), while alias `inventory` opens in Flat All-Inventory mode (`initialFlatMode=true`).

- **Top Toolbar & Navigation Controls:**
  - Segmented Source Switch: `Folders` vs `All Inventory` (Flat view across projects).
  - Breadcrumb Bar with root (`Top Level`), ancestor folders, and item count badge.
  - Layout Mode Switcher (`Icons View`, `List View`, AND Developer-exclusive **`Stacking View`** matrix by Tower & Floor).
  - Filter Dropdowns: Status (`All`, `Available`, `Held / Reserved`, `In Deal`, `Booked`, `Sold`), Config (`All Configs`, `1–2 BHK`, `3 BHK`, `4 BHK / Villa`, `Commercial`, `Plot / Land`), Price Band (`All Budgets`, `Under ₹1.5 Cr`, `₹1.5 – 3.5 Cr`, `₹3.5 – 6 Cr`, `₹6 Cr+`, `Rent / Lease`), Category Group (`Residential`, `Corporate`, `Agricultural`).
  - Search Box (`Search folders, units, buyers...` / `Search units, deals, locations`).
  - Overflow Menu (`...`): `Quick View (Space)` toggle right inspector pane (`ExplorerInspectorPane`), `Bulk Generate Units`, `Share Folder Link` (`DirectoryShareModal`), `New Folder`, `Manage Selected`.
  - Primary Add CTA: `+ New Project` / `+ New Unit` / `+ New Folder` depending on depth.
- **View Modes Detail:**
  1. **Icons View (`layoutMode === 'icons'`):** Mac Finder-style folder cards (subfolder/item counts, category pill, lock/hidden eye badge) and Unit/Project cards (Hero image, Unit # + Type, Tower/Floor, Price in compact Cr/Lac/AED, Status chip, Vastu compliance score pill if synced, 60-min Hold countdown if `Held`).
  2. **List View (`layoutMode === 'list'`):** Sortable multi-column table (`toggleListSort`: `name`, `price`, `status`):
     - Root Project/Folder Columns: `Name` | `Category` | `Inventory` | `Status & Visibility` | `Actions`
     - Unit Columns: `Name` (Unit # / Project) | `Segment` / `Specs / Buyer / Deal` | `Price` | `Status` (`Status & Visibility`) | `Actions` (Quick View, Hold/Status, Cost Sheet, Share Preview, Move, Edit, Delete, Vastu Analysis jump).
  3. **Stacking Plan Matrix (`layoutMode === 'stacking'`):** Tower-grouped vertical floor grid (`Floor N -> Unit tiles`) showing unit number, BHK config, carpet sq.ft, and semantic color coding (`Available`, `Held`, `Reserved`, `Booked`, `Sold`) for instant tower inventory sweep.
- **Right Selection Inspector (`ExplorerInspectorPane.tsx`, 873 lines):**
  - When a **Directory/Project** is selected: Preview collage, folder/project stats, visibility toggle (`Public Ready` vs `Hidden from Share` via `PATCH /api/real-estate/directories/visibility`), Public Showcase URL copy/open (`/p/<shareSlug>`), `Edit`/`Rename`, `Move`, `Delete Project` / `Delete Folder`, and **Feasibility Calculator** trigger.
  - When a **Unit** is selected: Hero image, `Unit <unitNumber> · <unitType>`, Project/Tower/Floor, Agreement Value (`formatCompactMoney`), Status, Hold owner & `holdMinutesLeft` countdown badge, Area (Carpet sq.ft or Land Area + Survey/NA status for Agricultural plots, CAM/sqft for Corporate), linked Deal card (if any), **Cost Sheet** button, **Change Status / Hold** button, **Floor Plan & Vastu** deep link (`/developer/vastu?mode=analysis&unitId=...&autoload=1&returnTo=...`), **Open Public Listing** (`/p/<projectSlug>/<unitSlug>`), **Edit Media & Specs** (`MediaAssetEditor`), **Move**, **Delete Unit**.
- **Multi-Select Batch Bar:** Select multiple folders/units -> `Move` (`MoveItemsModal` -> `PATCH /api/real-estate/directories/move` with cycle detection), `Hide from Public` / `Show in Public` (`PATCH /api/real-estate/directories/visibility`), `Delete Selected`.
- **Embedded Modals & Calculators (`ExplorerModals.tsx` [2334 lines], `DirectoryShareModal.tsx` [316 lines], `MediaAssetEditor.tsx` [560 lines]):**
  1. **`FolderFormModal`:** Fields: `Folder Name`, `Category` (`Residential`, `Corporate`, `Agricultural`), `Short Note (Optional)`. Submits `POST/PATCH /api/real-estate/directories`.
  2. **`ProjectFormModal`:** Fields: `Project Category`, `Project Name *`, `Project Code`, `City *`, `Area / Locality *`, `State RERA ID` / `Survey / Registration Ref`, `Status` (`Pre-Launch`, `Under Construction`, `Ready to Move`), `Total Units / Plots`, `Available`, `Circle Rate / SqFt (₹)`. Conditional Category Fields:
     - *Residential/Mixed:* `Permissible FSI`, `Buildable %`, `Open Space %`
     - *Corporate:* `Building Grade` (`Grade A+`, `Grade A`, `Business Park`, `IT / Logistics`), `Avg CAM / SqFt (₹)`, `Lease Yield (%)`, `Lock-in (Months)`
     - *Agricultural:* `Total Acres`, `Survey / Gat No.`, `NA Conversion` (`Agricultural`, `NA Applied`, `NA Approved`), `Water & Road`.
     Submits `POST/PUT /api/real-estate/projects`.
  3. **`ItemFormModal` (Unit Add/Edit):** `Project`, `Unit Number *` / `Plot / Gat Code *`, `Tower / Wing` / `Zone Folder`, `Type` (`1RK / Studio`, `1BHK`, `2BHK`, `3BHK`, `4BHK`, `Duplex`, `Penthouse`, `Retail Shop`, `Office Suite`, `Land / Plot`), `Floor`, `Facing` (`Sea View`, `North`, `East`, `West`, `South`, `Park Facing`, `Garden View`, `Main Road`), `Base Rate / SqFt (₹)`, `Carpet Sq.Ft`, `Land Area` + `Area Unit` (`Sq.Ft`, `Acres`, `Guntha`, `Hectare`), `Survey / Gat No.`, `NA Status`, `Parking Type` & `Parking Slots`, `CAM / SqFt (₹)`, `Monthly Lease Rent`.
  4. **`Bulk Unit Generator` Modal:** Generates entire floor stack via `POST /api/real-estate/inventory/bulk-generate`.
  5. **`UnitHoldStatusModal`:** Transitions unit between `Available`, `Held (Timed Atomic Hold Lock)`, `Reserved`, `Booked`, `Sold`. Inputs: `Buyer Name`, `Sales Agent`, `Hold Minutes` (15–1440m, default 60m; sets `holdExpiresAt`), calls `PUT /api/real-estate/inventory/:id/status`.
  6. **`UnitCostSheetModal` (`POST /api/real-estate/calculate-cost-sheet`):**
     - Inputs: `State Tax Preset` (`MH`, `KA`, `DL`, `HR`, `UP`, `GJ`, `TN`, `KL`), `Waiver (₹)` (discount), `Female Buyer` toggle (state rebate %), `Commercial` / `Affordable` / `OC Received` toggles, `Parking Type` & `Car Parking Cost`, `Clubhouse Charges`, `Floor Rise`.
     - **Exact Backend Calculation Formula (`realEstateRouter.ts:3438-3524`):**
       - `basePrice = Math.round(carpetAreaSqFt * baseRatePerSqFt)`
       - `floorRise = Math.round(carpetAreaSqFt * max(0, floor - 1) * floorRisePerSqFt)`
       - `netAgreementValue = max(0, basePrice + floorRise + plcCharge + carParkingCost + clubhouseCharges - discountAmount)`
       - `circleRateFloor = circleRatePerSqFt > 0 ? Math.round(carpetAreaSqFt * circleRatePerSqFt) : 0`
       - `stampDutyBase = applyCircleFloor && circleRateFloor > 0 ? max(netAgreementValue, circleRateFloor) : netAgreementValue`
       - `effectiveStampDutyPct = max(0, stampDutyPct - (femaleBuyer ? femaleRebatePct : 0))`
       - `stampDuty = Math.round(stampDutyBase * (effectiveStampDutyPct / 100))`
       - `rawRegistration = Math.round(stampDutyBase * (registrationPct / 100))`; `registration = registrationCap > 0 ? min(registrationCap, rawRegistration) : rawRegistration`
       - `gst = Math.round(netAgreementValue * (effectiveGstPct / 100))` (`0%` if OC received / Ready to Move!)
       - `otherCharges`: Society Formation & Water Infrastructure (`₹1,50,000`) + Advance 24-Month Maintenance Corpus (`carpetAreaSqFt * 72`).
       - `grandTotal = netAgreementValue + statutoryTotal + otherTotal`, plus 5-tranche payment schedule clamped by `preBbaBookingCapPct` (default `10%`). Includes Printable Cost Sheet HTML export.
  7. **`FeasibilityModal` (`POST /api/real-estate/calculate-feasibility`):**
     - Inputs: `Plot Area (Sq. Meters)`, `Permissible FSI`, `Avg Selling Rate (₹/SqFt)`, `Build Cost (₹/SqFt)`, `Approval Cost (%)`, `Loading Margin (%)`.
     - **Exact Formula:** `plotAreaSqFt = plotAreaSqMtrs * 10.7639`, `totalBuiltUpAreaSqFt = round(plotAreaSqFt * permissibleFSI)`, `saleableAreaSqFt = round(totalBuiltUpAreaSqFt * (1 + loadingPercent / 100))`, `grossDevelopmentValue = saleableAreaSqFt * avgSellingRatePerSqFt`, `totalDevelopmentCost = baseConstructionCost * (1 + approvalCostPercent / 100)`, returns `projectedProfit` and `profitMarginPct`.
  8. **`DirectoryShareModal.tsx`:** Controls folder share policy toggles (`Hide sold or rented listings`, `Hide held or booked units`, `Show Price on Request`, `Hide cost sheet and rates`, `Hide legal papers and RERA ID`, `Hide owner or builder contact`), expiry/revocation, copy public `/p/<shareSlug>` link via `PATCH /api/real-estate/directories/:id`.
  9. **`MediaAssetEditor.tsx`:** 3 tabs (`Photos & Media`, `Map & Landmarks`, `Room Specs`) — uploads JPG/PNG/WebP/GIF/PDF via `POST /api/real-estate/media/upload` (Cloudflare R2 or `/api/real-estate/public/media/:filename`), Floor Plan URL, YouTube video link, Matterport 360 tour link, Lat/Lng coordinates, Nearby Landmarks (name + distance), and Room Finish Schedule rows (`Space`, `Size`, `Flooring`, `Fittings`).
- **Legacy Standalone Views (in `RealEstateHubView.tsx`, NOT in `DeveloperOSHubView.tsx`):** `RealEstateProjectsView.tsx` (`table`/`grid` toggle + inline RERA table + Feasibility modal) and `RealEstateInventoryView.tsx` (`stacking`/`table`/`grid` + state tax cost sheets) are superseded in `DeveloperOSHubView` by `DesktopFolderExplorer`.

---

### 3.3 Clients, Database, Call Queue & Sales Team Pulse (`leads` — `DeveloperClientsView.tsx` [`vertical="developer_os"`])
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`RealEstateLead`, `CallRecord`, `RealEstateSiteVisit`, `RealEstateDeal`, `Customer`) via `developerClientsRouter.ts` + `telephonyRouter.ts`.

- **Sub-Workspaces (`section` segmented switch):**
  1. **`Database` (`recordType=database`):** Cold raw pool (Meta Lead Ads, Bulk CSV imports, Portals, Events) before qualification into active leads.
  2. **`Leads` (`recordType=lead`):** Active buyer sales funnel (`New`, `Contacted`, `Qualified`, `Site Visit Scheduled`, `Visited`, `Negotiation`, `Booked`, `Lost`).
  3. **`Sales Pulse` (`SalesTeamPulseView.tsx`):** Management analytics (`GET /api/real-estate/sales-analytics?vertical=developer_os&range=...`).
- **Top Action Bar & KPI Strip:**
  - Time range filter (`Today`, `7 Days`, `30 Days`, `All Time`), Unassigned filter, Advisor filter (`GET /api/real-estate/leads/staff?vertical=developer_os`), Source/Stage/Temp/Batch/Call-state drawer (`ClientsFilterPanel.tsx`), View toggle (`Table View` vs `Pipeline View`), **`Start Call Queue`**, **`Bulk Import`**, **`Export CSV`** (`GET /api/real-estate/leads/export`), **`+ Add Client`** (opens `ClientAddPagedPanel`).
  - KPI widgets (`showKpiWidgets` synced with `tharo_developer_widgets_visible`): 15-Minute Calling TAT SLA breach counter, Overdue Follow-ups, Active Warm/Hot buyers, Connected Call Rate.
- **View Modes & Table Columns (`DeveloperClientsView.tsx`):**
  - **Database Table Columns (`<th>`):** `[Checkbox]` | `Contact` (Name, phone, city/email) | `Lead Status` (Database vs Promoted stage) | `Project & Budget` | `Batch & Source` | `Segments` (Custom tags) | `Actions` (Promote, Call, Dossier, Delete).
  - **Leads Table Columns (`<th>`):** `[Checkbox]` | `Client` (Name, phone, interestedProject/source, red `Overdue · <date>` badge) | `Stage & Budget` (Inline `ReSelect` stage dropdown updating via `PUT /api/real-estate/leads/:id` + formatted budget) | `Advisor` (Inline advisor assignment dropdown) | `Call Intelligence` (Call count, last disposition, sentiment pill) | `Actions` (Call/Log, Quick Site Visit, Quick Deal, Open 360° Dossier).
  - **Pipeline / Grid Cards:** Visual cards organized by stage or grid with Temperature badge (`Hot`/`Warm`/`Cold`), Score, Budget, Advisor, and 1-click Call/Dossier/Site Visit triggers.
- **Filter Drawer (`ClientsFilterPanel.tsx`, 342 lines):** Filters by `Temperature`, `Stage`, `Source`, `Assigned Advisor`, `Batch Key`, `Country`, and `Call State` (`All Call States`, `Overdue Follow-Up`, `15m TAT Breached`, `Twilio Transcribed`, `Manual Called`, `Any Call Logged`, `Not Called Yet`).
- **Multi-Select Batch Toolbar & Modals (`BatchPromoteAssignModal.tsx`):**
  - Actions: `Promote to Active Leads` (`POST /api/real-estate/leads/batch-promote`), `Assign Staff` (`POST /api/real-estate/leads/batch-assign`: `Round-Robin` across chosen team members or `Single Staff`), `Manage Segments` (`POST /api/real-estate/leads/batch-segment`: `Add Segments`, `Remove`, `Replace All`), `Add to WhatsApp Contacts` (`POST /api/real-estate/leads/batch-add-to-contacts`), `Demote to Database` (`POST /api/real-estate/leads/batch-demote`), `Delete Batch` (`POST /api/real-estate/leads/batch-delete`), `Launch Call Queue on Batch`.
- **Add Client Paged Split Panel (`ClientAddPagedPanel.tsx`, 310 lines):**
  - Right-side non-blocking Tahoe inspector (`BrokerSplitInspector`) with duplicate phone detection (`onOpenExisting`). Inputs: `Full name`, `Phone *`, `Email`, `Interested Project`, `Budget Min`, `Budget Max`, `Currency` (`INR (₹)`, `AED`), `Preferred Type`, `Source`, `Temperature`, `Assigned Advisor`, `Custom Segments`, `Unit preferences or conversation context` notes.
- **CSV / Excel Bulk Import Modal (`DatabaseBulkImportModal.tsx`, 453 lines):**
  - Accepts CSV paste or file upload with visual column mapper (`Client Name`, `Phone / WhatsApp *`, `Email`, `Interested Project`, `Budget Min`, `Budget Max`, `City / Location`, `Segments`, `Source`, `Country (IN/AE)`, `Notes`, `Ignore`), Target list (`Universal Database` vs `Universal Database + Active Leads`), Dedupe Policy (`Skip Existing Contacts` vs `Merge & Update Existing`), Custom Batch Label, Preview table (`Name | Phone | Project | Segments`), submits `POST /api/real-estate/leads/bulk-import`.
- **Guided Telecalling & AI Call Stack (`CallQueueRunner.tsx`, `CallWorkflowModal.tsx`, `FloatingCallBar.tsx`):**
  - **`CallQueueRunner.tsx`:** Loads prioritized queue (`GET /api/real-estate/leads/call-queue`), live call timer, buyer context card, 5 rapid dispositions (`No Answer / RNR`, `Callback`, `Interested`, `Book Site Visit`, `Not Interested`), automatic WhatsApp follow-up trigger, auto-advance to next lead.
  - **`CallWorkflowModal.tsx` / `FloatingCallBar.tsx`:** Dual mode: **Twilio VoIP Browser Dialer** (`POST /api/telephony/call`, live WebRTC token `/api/telephony/token`, recording/transcription retry) and **Manual Call / Paste Transcript AI Assist** (`POST /api/telephony/manual-call/assist` + `POST /api/telephony/calls/process-transcript` + `POST /api/telephony/manual-call`). Extracts AI summary, Sentiment (`High Buying Intent`, `Positive`, `Neutral`, `Frustrated`, `Urgent Escalation`), Stage recommendation, Next Action checklist, Follow-up date, and dispatches WhatsApp follow-up (`POST /api/real-estate/leads/:id/followup-whatsapp`).
- **Buyer 360° Dossier Split Drawer (`ClientLeadDossierDrawer.tsx`, 1127 lines):**
  - Fetches `GET /api/real-estate/leads/:id/dossier?vertical=developer_os`.
  - **4 Tabs:** `Profile` (Editable preferences, EOI amount, custom segment pills, `Temperature` `Hot`/`Warm`/`Cold`, `Follow-Up Date` & `Time`, `Client Dossier Notes`, advisor reassignment), `Timeline` (chronological activity feed + WhatsApp chat sync button `POST /api/real-estate/leads/:id/sync-chat` + quick activity note logger `POST /api/real-estate/leads/:id/activity`), `Calls` (Twilio recordings & AI transcripts + retry transcription `POST /api/telephony/calls/:id/retry-transcription`), `Tags` (view/approve/reject any Channel Partner registration tags referencing this buyer via `PATCH /api/real-estate/leads/:id/registrations/:regCode`).
  - **Quick Handoff Triggers (`QuickHandoffModals.tsx`, 460 lines):** `Schedule Site Visit` (`POST /api/real-estate/site-visits`) and `Convert to Booking / Deal` (`POST /api/real-estate/deals`).
- **Sales Team Pulse (`SalesTeamPulseView.tsx`, 647 lines):**
  - KPI Cards: `15-Minute Calling TAT SLA`, `Developer Registration Acceptance`, `Tag Validity Expiring Soon`.
  - **Tables (`<th>`):**
    1. *Sales Advisor Leaderboard:* `Sales Advisor` | `Assigned` | `Uncalled` | `Overdue` | `Calls (Twilio / Manual)` | `Connect %` | `Avg Talk` | `Visits` | `Booked Value`
    2. *Overdue Follow-Ups* & *Uncalled New Leads* radar lists
    3. *Batch Performance ROI:* `Batch` | `Leads` | `Called %` | `Booked`
    4. *Lead Source ROI:* `Source` | `Leads` | `Booked`
    5. *Developer Registration Audit:* `Developer` | `Submitted` | `Accepted` | `Rejected` | `Accept %`.

---

### 3.4 Site Visits & Experience Centre Logistics (`site_visits` — `RealEstateSiteVisitsView.tsx`, `SiteVisitPipoAssistant.tsx`)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`RealEstateSiteVisit` model; Pipo voice agent requires live `GEMINI_API_KEY` or `GROQ_API_KEY`).

- **Header, KPI Strip & Controls:**
  - Status Filter Tabs: `All`, `Scheduled`, `In Progress`, `Visited`, `Cancelled`, `No Show`.
  - Search input (`Search buyer name, phone, experience centre or host...`), Date/Project filters, Layout toggle, **`Pipo AI Voice Copilot`** drawer toggle, and **`+ Schedule Visit`** CTA.
- **Visit Cards & Views:** Displays Buyer Name, Phone, Project / Experience Centre, Scheduled Date & Time, Assigned Relationship Manager (`agentName`), Chauffeur & Pickup Address badge (`pickupRequired`, `cabDetails`), Status badge, **4-Digit Gate OTP badge** (`gateOtp`, verified timestamp), Buyer Rating (1–5 stars), and Quick Action bar (`Send Pass on WhatsApp`, `Verify Check-In OTP`, `Complete & Feedback`, `Edit`, `Cancel/Delete`).
- **Modals & Workflows:**
  1. **Schedule / Edit Visit Modal:** `Pick from Existing Client (Optional)`, `Buyer Name *`, `Contact Phone *`, `Project / Experience Centre *`, `Date & Time`, `Relationship Manager`, `Chauffeur / Cab Details`, `Pickup Address` (`POST /api/real-estate/site-visits` / `PUT /api/real-estate/site-visits/:id`).
  2. **4-Digit Gate Check-In OTP Verification Modal:** `4-Digit Check-In OTP *` (`POST /api/real-estate/site-visits/:id/verify-otp`) — authenticates walk-in arrival at Experience Centre and stamps attendance (`otpVerified: true`, transitions to `In Progress`).
  3. **Post-Visit Completion & Follow-Up Modal (`PATCH /api/real-estate/site-visits/:id/status`):** `Completion Action` (`Thank You and Review Link`, `Schedule Follow-Up / 2nd Visit`, `Send Thank You Only`, `Complete Only (No Message)`), `2nd Visit Date` & `Time` (with quick `+1 Week` / `+2 Weeks` / `+1 Month` buttons), `Buyer Experience Rating (1–5)`, `Site Tour Feedback Notes`, and editable `WhatsApp Message Preview` (dispatches via `POST /api/real-estate/whatsapp/send`).
  4. **Embedded `SiteVisitPipoAssistant.tsx` (`[LIVE GEMINI/GROQ + MONGODB]`):** Conversational audio/text modal to create, reschedule, or bulk-book visits with multi-turn disambiguation pills (`NEED_INFO` -> `READY_TO_STAGE`), shows live STT/LLM latency telemetry, 15s countdown auto-commit banner, and 60s `Undo` bar (`POST /api/pipo/site-visit/{chat,commit,cancel,undo/:token}`).

---

### 3.5 Bookings, Allotments & BBA Desk (`deals` — `RealEstateDealsView.tsx`)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`RealEstateDeal`, `RealEstateDemand`, `RealEstateSettings`). Printable documents generate client HTML popups.

- **Pipeline Stage Progression:** `Qualified` → `Proposal` → `Negotiation` → `Token Received` → `Agreement Executed` → `Closed Won` (and `Closed Lost`).
- **Top Filter & View Controls:** Stage dropdown filter, Search (`Search deal #, allotment #, client, unit or RM...`), **Kanban Board** vs **Table View** (`list`/`table`) vs **Grid Cards**, and **`+ New Booking / Deal`** modal button.
- **Table View Columns (`<th>`):** `Deal / Allotment #` | `Buyer & Unit` | `Stage` | `BBA` (`Draft` / `Sent for Signature` / `Executed` + Legal Clearance counter badge `X/Y`) | `Deal Value` (Agreement Value, Total Paid, >10% Pre-BBA warning pill) | `Actions` (Generate Allotment, Negotiation/Offers, Legal Checklist, Edit, Print Summary, Delete).
- **Create / Edit Deal Modal:** `Pick from Existing Client (Optional)`, `Deal Reference #`, `Closing Stage`, `Buyer Full Name *`, `Buyer Phone *`, `Project & Unit Title *`, `Deal Value`, `Paid So Far`, `Jurisdiction` (`IN` / `AE`), `CP Slab %`, `Token Amount (₹)`, `Token Hold Expiry`, `Closing RM Name`, `Channel Partner (Optional)`.
  - **Backend RERA Guardrail (`realEstateRouter.ts:3780-3806`):** Auto-computes `tokenExpiresAt` using tenant `complianceRules.tokenValidityDays`; runs `evaluateDealCompliance()` (checks >10% Pre-BBA statutory collection cap & required legal docs); blocks save (`422 COMPLIANCE_BLOCKED`) in `strict` mode unless `confirmOverride: true` is sent. Syncs Unit status (`Reserved` -> `Booked`, or releases `Available` on `Closed Lost`) and updates linked `RealEstateLead` timeline.
- **Allotment & BBA Actions:**
  - `POST /api/real-estate/deals/:id/generate-allotment`: Generates `ALT-YYYY-XXXX`, sets `bbaStatus` (`Sent for Signature` or `Executed` if `markExecuted: true`).
  - **Formal Offers & Negotiation Ledger:** Modal/drawer listing `offers[]` (`Buyer Offer` vs `Developer Counter`, amount, terms, date, status) + form calling `POST /api/real-estate/deals/:id/offer`.
  - **Legal Due-Diligence Checklist (`PATCH /api/real-estate/deals/:id/compliance`):** Interactive checkboxes per `legalChecklist` item (`docKey`, `label`, `required`, `status`) with instant DB save + clearance fraction update.
  - **Linked Payment Demands Ledger:** Fetches `GET /api/real-estate/demands?dealNumber=...` inside deal inspector showing raised tranches, paid amounts, and balance due.

---

### 3.6 Construction, Civil Milestones & Handover Snagging (`construction` — `DeveloperConstructionView.tsx`)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`RealEstateMilestone`, `RealEstateSnag`, `RealEstateDemand`) via `developerModulesRouter.ts`.

- **Top KPI Strip (4 Cards):**
  1. `Overall Structural Completion` (Avg % across milestones).
  2. `Certified Slabs Ready` (RERA Form-1 signed milestones count).
  3. `Stage Demand Billed` (INR/AED billed linked to 70% escrow vault).
  4. `Active Handover Snags` (Open + In Remediation defects holding key handover).
- **2 Sub-Tabs (`Milestones` & `Snagging`):**
  1. **Civil Milestones & Billing Tab:**
     - **Filters:** Project dropdown, Status dropdown (`Scheduled`, `In Progress`, `Completed`, `Delayed`), Print Schedule button, `+ Add Milestone`.
     - **Table Columns (`<th>`):** `Stage` (`#seq` + name) | `Project & Tower` | `Target` | `Status` (`progress %`) | `Call %` (`paymentPercentage %`) | `Demand Billed` (`demandIssuedCount` & amount) + **`Issue Demand Batch`** CTA.
     - **Milestone Form Inputs:** `Project Name`, `Tower / Wing`, `Milestone Stage Title`, `Sequence #`, `Progress %`, `Payment Call %`, `Currency` (`INR`/`AED`), `Target Completion Date`, `Stage Status`, `Architect Certificate Reference` (`POST / PUT / DELETE /api/real-estate/milestones`).
     - **1-Click `Issue Demand Batch` Modal (`POST /api/real-estate/milestones/:id/issue-demand`):**
       - Inputs: `Tranche Percentage (%)`, `Grace Window (Days)` (default 15), plus optional fallback `Buyer Name`, `Unit Number`.
       - **Backend Batch Engine:** Scans all `Booked`/`Sold`/`Reserved` units in `RealEstateUnit` + active `RealEstateDeal`s matching that project, auto-creates one `RealEstateDemand` notice (`DEM-XXXX`) per buyer/unit with automatic **GST (5% / 0% if OC)** and **70/30 RERA Escrow split**, and increments `milestone.demandIssuedCount` & `demandBilledAmount`!
  2. **Snagging & Handover QA Tab:**
     - **Filters:** Project dropdown, Trade Category (`MEP`, `Civil & Masonry`, `Painting & Finish`, `Carpentry & Glazing`, `Waterproofing`, `RERA Compliance`), Severity (`Critical`, `Major`, `Minor`), Status (`Open`, `In Remediation`, `Verified Closed`).
     - **Snag Cards & Modal Inputs (`GET/POST/PUT/DELETE /api/real-estate/snags`):** `Project Name`, `Unit No.`, `Defect Description`, `Category`, `Severity`, `Status`, `Assigned Contractor / Engineer`, `Inspection Notes`. 1-click advance status button (`Open -> In Remediation -> Verified Closed`).

---

### 3.7 Channel Partner (CP) Empanelment, Lead Protection & Broadcasts (`channel_partners` — `DeveloperChannelPartnersView.tsx`)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`RealEstateChannelPartner`, `RealEstateLead` registration subdocs) via `developerModulesRouter.ts` & `developerClientsRouter.ts`.

- **Top KPI Strip (4 Cards):** `Verified Broker Agencies` (RERA/ORN KYC validated), `CP Sourced Bookings`, `Partner Booked GMV` (INR + AED combined split), `Launch Kits Broadcasted`.
- **2 Sub-Tabs / Sections (`Partner Directory` & `CP Lead Registrations / Walk-In Lock`):**
  1. **Partner Directory Tab:**
     - **Filters:** Market (`All Markets`, `India (MahaRERA)`, `Dubai (RERA ORN)`), Status (`Verified`, `Pending Review`, `Suspended`), Search (`agencyName`, `contactPerson`, `reraNumber`, `phone`).
     - **Cards & Add/Edit Modal (`GET/POST/PUT/DELETE /api/real-estate/channel-partners`):** `Agency Name`, `Principal / Key Contact`, `Phone (with Country Code)`, `Email`, `RERA / DLD License Number`, `Jurisdiction` (`IN` India INR MahaRERA / `AE` Dubai AED DLD), `Partner Tier` (`Platinum CP`, `Gold CP`, `Silver CP`, `International CP`), `Slab %`, `Lock Days` (default 60/90), `Verification Status`, plus live `Bookings`, `Booked GMV`, and instant tier approval buttons.
     - **Launch Kit WhatsApp Broadcast Modal (`POST /api/real-estate/channel-partners/broadcast`):** `Target CP Tier` (`All Verified CPs`, `Platinum CPs Only`, etc.), `Project`, `Partner Kit Message` -> dispatches kit to matching Verified CPs and generates `https://wa.me/...` launch kit links & increments `kitsSharedCount`.
  2. **CP Lead Registrations Tab (`GET /api/real-estate/cp-registrations`):**
     - **Table Columns (`<th>`):** `Buyer & Reg Code` | `Developer & Project` | `Channel Partner` | `Validity` (countdown days left) | `Status` (`Pending`, `Protected`, `Expired`, `Rejected`, `Conflict`) | `Actions` (Approve/Extend/Reject calling `PATCH /api/real-estate/leads/:leadId/registrations/:regCode`).

---

### 3.8 Land, Society & Section 79A Redevelopment Engine (`society_land` — `RealEstateRedevelopmentView.tsx`)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`RealEstateSociety` model via `realEstateRouter.ts` GET/POST & `developerModulesRouter.ts` PUT/DELETE/Members/Toggle-Consent).

- **Workspace Layout:** Society proposal selector cards/switcher on top/left, live **DCPR 2034 FSI Yield & Section 79A Quorum Tracker**, **Member Entitlement Simulator**, **Society Members & Consent Ledger Table**, CSV Export (`CSV`), and Printable Brief (`Print Brief`).
- **Society Proposal KPI Cards:**
  - `Section 79A Quorum`: Progress bar marking **51% Initial Statutory Legal Threshold (`· Cleared ✓` when `>= 51%`)**, dynamically calculated `consentedMembers / totalMembers`.
  - `Plot Area` (Sq.M), `Sanctioned FSI`, `Free-Sale Potential` (`Saleable Sq.Ft`), `Member Corpus` (₹ / member + Monthly Hardship/Transit Rent ₹/Sq.Ft/Mo for 36-month modeling).
- **Stage Pipeline Selector:** `Feasibility` → `Tender Issued` → `DA Executed` → `Vacation & Demolition` → `Construction` → `Handover`.
- **Interactive Member Entitlement Simulator:** Live sliders/inputs for `Existing Member Carpet Area (Sq.Ft)`, `Proposed Additional Free Carpet (%)`, `Hardship / Transit Rent Rate (₹ / Sq.Ft / Mo)` computing new entitled carpet area & monthly transit rent immediately.
- **Member Consent Ledger Table (`<th>`):** `Flat` | `Member Name` | `Old Carpet` (`Existing Sq.Ft`) | `Entitled (+X%)` (`Entitled Sq.Ft`) | `Consent Status` (`Signed ✓` / `Pending`, 1-click toggle button calling `PATCH /api/real-estate/societies/:id/members/:memberIdx/toggle-consent`).
- **Modals:**
  - **Add/Edit Society Modal:** `Society Name`, `Registration Number`, `Micro-Market / Locality`, `City`, `Stage`, `Total Members`, `Consented`, `Sanction FSI`, `Bonus Carpet %`, `Plot Area (Sq.M)`, `Saleable Sq.Ft`, `Corpus / Member (₹)`.
  - **Add Member Modal (`POST /api/real-estate/societies/:id/members`):** `Flat / Unit Number`, `Existing Carpet (Sq.Ft)`, `Member Full Name`, checkbox `Member has submitted signed Section 79A Consent Affidavit`.

---

### 3.9 Documents, Statutory Approvals & RERA 70/30 Escrow Deal Room (`deal_room` — `RealEstateDealRoomView.tsx`)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`RealEstateDemand`, `RealEstateProject`, `RealEstateSettings`).

- **Top KPI Strip (4 Cards):**
  1. `Total Collections Cleared` (+ `% Collection Efficiency`).
  2. `70% Protected RERA Escrow` (`protectedEscrow70`, ring-fenced for construction & land).
  3. `30% Developer Operating Pool` (`developerOperating30`, available for marketing & ops).
  4. `Pending Receivables` (`totalOutstanding` of `totalBilled`).
- **Sub-Tabs / Workspaces (`ledger`, `approvals`, `templates`):**
  1. **Escrow & Demand Notices Ledger (`ledger`):**
     - **Filters:** Search (`Search demand #, buyer name, unit, project or milestone...`), Status filter (`Issued`, `Partially Paid`, `Paid`, `Overdue`), `+ Issue Demand Notice`, button to open **India Compliance & Tax Drawer** (`onOpenSettings` -> `RealEstateComplianceDrawer`).
     - **Table Columns (`<th>`):** `Demand #` | `Buyer & Unit` | `Milestone Called` | `Total Due` (Base + GST + RERA 70/30 tag) | `Collected` | `Status` | `Actions` (Record Receipt `PUT /api/real-estate/demands/:id/record-payment`, Print Demand Notice `DEMAND NOTICE & TAX INVOICE` with 70/30 split breakdown, Delete).
     - **Issue Demand Modal (`POST /api/real-estate/demands`):** `Project Name`, `Unit Number`, `Allottee / Buyer Name`, `Buyer Phone`, `Milestone Description`, `Base Call Amount`, `Currency` (`INR Auto RERA GST (0% on OC)` / `AED`), `Due Date`.
     - **Record Receipt Modal:** `Receipt Amount`, `Payment Mode` (`RTGS / NEFT`, `Escrow Account Cheque`, `SWIFT International Wire`, `Virtual Escrow Account UPI`), `UTR / Cheque Ref #`.
  2. **Statutory Project Approvals & Land-Use Matrix (`approvals`):**
     - Per-project card calling `PATCH /api/real-estate/projects/:id/statutory-approvals`: `Permissible FSI`, `Buildable Footprint (%)`, `Open & Amenity Space (%)` (default 30/70 rule), Checkboxes (`State RERA & Layout Verified`, `Commencement Certificate (CC)`, `Occupancy Certificate (OC, 0% GST)`), Cert #'s (`Layout approval number`, `CC number`, `OC number`), Project State Tax Preset overrides (`MH`/`KA`/`DL`/etc.), `Circle Rate / Sq.Ft (₹)`, `Custom Stamp Duty %`, `Custom Registration %`.
  3. **Document Templates Pack (`templates`):**
     - Printable HTML Legal Packs: `RERA Form-A Allotment Letter`, `Builder-Buyer Agreement (Agreement for Sale)`, `Registered Sale Deed & Key Possession Pack`.

---

### 3.10 Floor Plan & VastuFlow CAD Studio (`vastu_analyse` -> `/developer/vastu` — `web/src/features/vastuflow/*`)
> **Wiring Status:** `[HYBRID API + LOCAL STUDIO STATE]` — Full interactive client CAD/SVG geometry engine with live sync to/from MongoDB `RealEstateUnit` & `RealEstateProject` via `vastuRouter.ts` (`GET /api/real-estate/vastu/targets?vertical=developer_os`, `POST /api/real-estate/vastu/sync`).

- **Deep-Link Query Handling (`VastuWorkspaceShell.tsx`):** Reads `?mode=analysis&unitId=...&autoload=1&returnTo=...` so clicking *Floor Plan Studio* inside `ExplorerInspectorPane` loads that exact unit's floor plan image, runs geometry, and returns cleanly to the developer workspace after **`Sync to Portfolio`**.
- **Portfolio Selector Bar:** Live dropdown of `Project · Unit #` options fetched from `/api/real-estate/vastu/targets?vertical=developer_os` showing synced `complianceScore (%)` + `Save & Sync to Portfolio` button.
- **5-Step Pipeline (`StepBar.tsx`):** `1. Upload Plan` (PNG/JPG or PDF multi-page rasterizer via `pdf-to-image.ts`, OR scratch CAD wall drawing via **`MapBuilder.tsx`** with Doors/Windows/Balconies/Furniture library) → `2. Orient` (True North compass dial 0–360°) → `3. Scale` (Feet/Meters calibration line) → `4. Outline Flat` (Polygon vertex boundary editor + Centroid/Brahmasthan auto-compute via `polygon.ts`) → `5. Results`.
- **Interactive Overlays & Computation Engine (`CanvasArea.tsx`, `ToolPanel.tsx`):**
  - `ShaktiChakra.tsx`: 16-zone angular sector ring (`sectors.ts`, 22.5° per zone) clipping room polygons (`clipping.ts` & `overlap.ts`) & computing exact Directional Area Balance (`AreaAnalysisModal.tsx`).
  - `DevtasLayer.tsx`: 45-Devta Vastu Purusha Mandala concentric grid (`devtas.ts`).
  - `MarmaLayer.tsx`: Vital NE–SW energy spine & orthogonal Marma points (`marmaPoints.ts`).
  - `PlacementPanel.tsx`: Drop & test custom rooms/utilities (`Kitchen`, `Master Bedroom`, `Main Entrance`, `Toilet`, `Puja`, `Living Room`, `Home Server`, etc.) against `vastu-rules.ts`.
  - `AnalysisPanel.tsx` & `benefits.ts`: Computes scores across 4 pillars (`Wealth & Prosperity`, `Health & Vitality`, `Stability & Family Peace`, `Children & Growth`) -> Rating (`★ PRIME ALIGNMENT`, `✓ STRONG SUPPORT`, `✦ TUNABLE ZONE`, `✦ EASY HARMONIZATION`), Project Info modal (`ProjectInfoModal.tsx`), JSON Export (`export-json.ts`), and Branded Multi-Page PDF Vastu Report (`pdf-export.ts`, 1,032 lines).
  - **Backend Sync Output (`vastuRouter.ts`):** Saves `vastu` subdoc (`complianceScore`, `entranceFacing`, `devtaSummary`, `remedies`) + optional AI executive summary (Gemini/Groq `synthesizeComplianceSummary`) + floorplan upload (`data:image/` up to 1.6MB or URL) onto `RealEstateUnit` & syncs sibling cache.

---

### 3.11 Public Micro-Listing & Folder Showcase Portal (`/p/[...slug]` — NO AUTH REQUIRED)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`publicDirectoryRouter`, `realEstateRouter` public endpoints). Completely unauthenticated, mobile-responsive buyer micro-sites enforcing `directory.sharePolicy` & `settings.defaultSharePrivacy` redactions on the backend!

1. **Public Folder Gallery (`PublicDirectoryView.tsx` [871 lines] -> `GET /api/real-estate/public/folders/:slugOrToken`):**
   - Subfolder tree navigation (`?sub=`), Search (`Search unit, title, tower, survey or facing`), Status Filter (`Available`, `Active`, `Held`, `Reserved`), Sort (`Featured`, `Price Low to High`, `Price High to Low`), Card click-through to `/p/<projectSlug>/<unitSlug>`.
   - Honors folder hide/redaction rules: omits sold/held items if configured, masks prices as `Price on Request` if `hidePrice`, hides legal/RERA/contacts if masked.
   - **Lead Capture Inquiry Form (`POST /api/real-estate/public/folders/:slugOrToken/inquire`):** `Your Full Name`, `Phone or WhatsApp Number`, notes -> automatically creates a `RealEstateLead` (and `Customer`) scoped to that tenant & folder!
2. **Public Unit Micro-Listing (`PublicMicroListingView.tsx` [1591 lines] -> `GET /api/real-estate/public/units/:unitIdOrSlug`):**
   - Smooth section scroll nav (`Gallery`, `Floor Plan`, `Specs`, `Compare`, `Calculators`, `Location`, `Other Listings`).
   - `PublicMediaGallery.tsx`: Photos lightbox, Video Walkthrough embed, interactive 360° Matterport/iframe Tour.
   - `PublicSpecBreakdownTable.tsx`: Unit Specifications + Room & Finish Schedule (`Space | Dimensions | Flooring | Fittings`) + Project & Regulatory Overview (`RERA Registration`, `Permissible FSI`, `OC`, etc.).
   - `PublicUnitComparison.tsx`: Side-by-side comparison table across sibling units (`Configuration | Price | Base Rate | Facing | Parking | Vastu Score | Occupancy | Status`).
   - `PublicFinancialCalculators.tsx`: Interactive 3-tab calculator (`Loan EMI`, `All-Inclusive Cost` with live State Preset selector `MH`/`KA`/`DL`/etc., `Lease Yield`).
   - `PublicMapLandmarks.tsx`: Nearest Landmarks distance badges + coordinates display.
   - **Site Visit / Callback Form (`POST /api/real-estate/public/units/:unitIdOrSlug/inquire`):** Preferred time slots (`10:00 AM`, `11:30 AM`, `02:30 PM`, `04:30 PM`), captures direct `RealEstateLead` + `RealEstateSiteVisit` request with `PublicAnimatedCheckmark`.


---

## Part 4 — Shared Platform Modules & Settings in Developer OS Context

### 4.1 Settings, Firm Governance, Compliance & Audit (`UserProfileModal.tsx`, `RealEstateComplianceDrawer.tsx`, `UpgradePlanModal.tsx`, `SystemLogsModal.tsx`)

#### A. `UserProfileModal.tsx` (3,911 lines — `PersonalProfileModal` & `SettingsModal`)
> [!IMPORTANT]
> **Exact Backend Persistence Split Inside `UserProfileModal.tsx`:**
> Only **4 of the 8 sections** actually persist to MongoDB via Express APIs; the remaining sections manipulate React/AuthContext state or display hardcoded static data!

1. **`Personal Profile` (`SectionPersonalProfile`) — `[LIVE MONGODB + EXPRESS API]` (`GET/PUT /api/agents/me`):**
   - Full Name, Email, Phone, Role/Title, Presence Status (`Online`, `On Site` [`inclinic`], `Away`, `Offline`), Personal preferences, saves to `User` document via `/api/agents/me`.
2. **`Roles & Permissions` (`SectionRolesPermissions`) — `[FRONTEND STATE / REACT CONTEXT ONLY]`:**
   - Displays & creates/edits roles (`Managing Director & Group Promoter`, `Developer Director / VP Sales`, or custom roles) and toggles the **14 Developer OS permission modules** (`dashboard` through `connectors`) plus scope (`Organisation`, `Branch`, `Custom`) and data visibility (`All Branches`, `Assigned Branch Only`), and Staff Invitation form (`Name`, `Email`, `Phone`, `Role`, `Branch`, `Responsibilities`).
   - **Audit Finding:** Does **NOT** call `/api/roles` (`rolesRouter.ts` exists on backend, but `SectionRolesPermissions` only updates client state / shows alert!).
3. **`Organization & Branches` (`SectionClinicOrganisation`) — `[FRONTEND STATE / REACT CONTEXT ONLY]`:**
   - Developer Firm Topology & Roster across `branches` (`DEV-BOM` Mumbai HQ, `DEV-DXB` Dubai), plus multi-field branch wizard (`Branch Name`, `Short Label`, `GSTIN`, `PAN`, `RERA Reg No`, `Address`, `City`, `PIN`, `Phone`, `Email`, `Location Type`).
   - **Audit Finding:** Placeholders & labels still contain hardcoded healthcare strings (`"New Clinic Location Setup"`, `"e.g. ABC Clinic Trivandrum"`, `"branch@dentobees.com"`, `"Dr. Aryan Mehta"`), and branch mutations are stored only in frontend React state without API persistence.
4. **`Integrations & Cloud API` (`SectionIntegrations`) — `[FRONTEND STATE / STATIC REGISTRY DISPLAY]`:**
   - Displays Meta Cloud API identifiers (WABA ID, Phone Number ID, Business Verification), Copyable Webhook Listener URL (`https://api.tharo.tech/api/webhook`), and static `API_REGISTRY_ITEMS` table.
   - **Audit Finding:** `API_REGISTRY_ITEMS` still hardcodes `"Kernel OS Dental Router"` (`/api/dental/*`) and `"Zero-typing clinical voice-to-JSON"` copy!
5. **`Billing & Subscription` (`SectionBillingSubscription` + `UpgradePlanModal.tsx`) — `[FRONTEND STATE / LOCAL SIMULATION]`:**
   - Shows current plan (`BASIC` / `PRO` / `ENTERPRISE`/`ULTRA`), branch quota, prepaid WhatsApp wallet balance, usage bars, and opens `UpgradePlanModal` (18% GST note, Razorpay UPI Autopay / e-NACH labels). No backend billing mutation executes on upgrade click in `UpgradePlanModal`.
6. **`Security & Privacy` (`SectionSecurityPrivacy`) — `[FRONTEND STATE / STATIC MOCK ARRAY]`:**
   - 2FA toggles & Active Login Sessions table populated from hardcoded static `ACTIVE_SESSIONS` array.
7. **`AI Receptionist & Auto-Reply` (`SectionAIReceptionist`) — `[LIVE MONGODB + EXPRESS API]` (`GET/PUT /api/tenants/:slug/settings`):**
   - AI Auto-Reply toggle, LLM Provider selector (`Groq (Llama 3.3 70B)`, `OpenAI`, `Custom Endpoint`), System Persona/Instructions textarea, FAQ Knowledge Base textarea, Human Takeover Auto-Mute Duration (`15`, `30`, `45 (Default)`, `60`, `120` mins), After-Hours Auto-Responder toggle + message.
8. **`Payments, UPI & GST Invoicing` (`SectionPaymentsGst`) — `[LIVE MONGODB + EXPRESS API]` (`GET/PUT /api/tenants/:slug/settings`):**
   - Direct UPI VPA (`business@okaxis`), Business Display Name, Razorpay Key ID (`rzp_live_...`), Masked Key Secret & Webhook Secret, Business GSTIN, Default GST Slab (`0%`, `5%`, `12%`, `18%`), Invoice Prefix (`TH-INV`), Receipt Footer.
9. **`Operating Hours & Capacity` (`SectionOperatingHours`) — `[LIVE MONGODB + EXPRESS API]` (`GET/PUT /api/tenants/:slug/settings`):**
   - Timezone (`Asia/Kolkata (IST)`, `Asia/Dubai (GST)`, `UTC`), Default Slot Duration (`45 minutes` default), Daily Opening/Closing Hours per weekday (`Sun`–`Sat`), Weekly Closed Days, and Holiday Calendar (`Holiday name (e.g. Diwali Closure)` + date).

#### B. `RealEstateComplianceDrawer.tsx` (1,172 lines — `[LIVE MONGODB + EXPRESS API]` via `GET/PUT /api/real-estate/settings`, emits `tharo:re-settings-updated`)
Dedicated Real Estate India Governance Drawer opened from `Deal Room`, `Projects`, or `UtilitySidePanels` (`tharo:open-re-compliance-settings`) with **5 Tabs**:
1. **`State Tax & Circle Rate`:** Active Indian State Preset (`MH`, `KA`, `DL`, `HR`, `UP`, `GJ`, `TN`, `KL`), Stamp Duty %, Female Buyer Rebate %, Registration % & Registration Fee Cap (₹), Under-Construction GST % (`5%`), Affordable Housing GST % (`1%`), Commercial GST % (`12%`), Ready-to-Move OC Exempt GST % (`0%`), Default Circle Rate / SqFt Floor + Toggle `applyCircleRateFloor` (Ready Reckoner Guard).
2. **`Legal Checklists`:** Add/toggle custom required compliance documents across asset classes (`Primary Developer`, `Resale Direct`, `Plot / Land`, `Commercial`, `Rental`) with Document Name & Verification Instruction.
3. **`Token & RERA Cap`:** `preBbaBookingCapPct` (default `10%` RERA pre-agreement cap), `tokenValidityDays` (default `30` days), `enforcementMode` (`warn` vs `strict` — blocks `/deals` save with `422 COMPLIANCE_BLOCKED` unless overridden).
4. **`Parking & Asset Types`:** Manage Indian Parking Inventory Types & Default ₹ Valuation (`Stilt`, `Open`, `Covered Podium`, `Stack / Mechanized`, `Basement`, etc.), Enabled Unit Configurations (`1RK / Studio`, `1BHK` ... `Penthouse`, `Villa Plot`), and Indian Yield & Exit Benchmarks (`residentialRentalYieldPct`, `commercialRentalYieldPct`, `defaultAnnualAppreciationPct`).
5. **`Share & Privacy`:** Global defaults for public `/p/[...slug]` links: `Hide sold or rented listings by default`, `Hide held, reserved or booked units by default`, `Hide exact pricing by default`, `Hide cost sheet and circle rate breakdown`, `Hide legal documents and RERA approval numbers`, `Hide owner and direct builder contact numbers`.

#### C. `SystemLogsModal.tsx` (1,058 lines — `[LIVE MONGODB + EXPRESS API]` via `GET /api/admin/logs`, `/stats`, `PATCH /api/admin/logs/:id`)
- Isolated Developer OS Audit Trail (`vertical: 'developer_os'`), search by action/tenant/email/reference code, status/severity filters, Friendly Client Resolution Checklist, Technical Diagnostics JSON drawer, and resolution note saver.

---

### 4.2 WhatsApp Chats CRM (`ChatsView.tsx`, `CustomerDrawer.tsx`, `verticalWhatsAppPresets.ts`)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`Customer`, `Message`, `MetaTemplate`, `Snippet`) — sends live Meta Cloud API / simulated webhook messages via `/api/messages/send` & `/api/customers/*`.

- **Developer OS Vertical Profile (`verticalWhatsAppPresets.ts` -> `developer_os`):**
  - Thread Header & Copy: `Select a Buyer Conversation`, Staff Role `Relationship Manager` (`Rohan Kapoor`), LTV Label `Booking Value` (`₹2.40 Cr`), Private Note Hint `Private sales note (visible to developer team only)`, Org Fallback `Skyline Residences Desk`.
  - **Template Test Presets (`4`):** `Site Visit` (`Siddharth Rao`, `Saturday at 11:00 AM`, `Skyline Elysium Wing B`, `Rohan Kapoor`), `Slab Demand Note` (`Neha Singhania`, `₹12,50,000`, `DM-2026-409`, `Accounts & Allotments`), `Phase Launch` (`Arjun Deshpande`, `Tower C Sky Residences`, `Pre-Allotment Priority`, `Sales Gallery`), `Portal OTP` (`710394`, `10 minutes`).
  - **Broadcast Playbook Presets (`4`):** `Weekend Site Visit Drive` (`hot-lead`, `site-visit`), `Slab Completion Update` (`allottee`, `booked`), `Dormant Investor Recall` (`nri`, `investor`, `inactiveDays: '30'`), `Channel Partner Briefing` (`channel-partner`). Preview Samples (`Siddharth Rao`, `Neha Singhania`, `Arjun Deshpande`).
- **3-Pane Workspace (`ChatsView.tsx`, 2,450 lines):**
  1. **Left Conversation Queue:** Search by buyer name/phone, Filter Chips (`All`, `Urgent`, `SLA`, `Resolved`, Label filter dropdown via `/api/customers/tags`), CSV export (`GET /api/customers/export/csv`), Bulk Selection actions.
  2. **Center Live WhatsApp Thread:**
     - Header actions: Assign Staff, Resolve/Reopen (`PUT /api/customers/:id/status`), Resume Bot (`POST /api/customers/:id/resume-bot`), Block/Unblock (`PUT /api/customers/:id/block`), Call Buyer (`CallCustomerModal.tsx`), Edit Contact (`EditProfileModal.tsx`), Clear Chat, Toggle Right Customer Drawer.
     - Composer Bar: Freeform text (guarded by **24-hour Meta Customer Service Window** — locks when expired and prompts Approved Template picker `/api/tenants/:slug/templates?status=APPROVED`), **Slash Snippets (`/`)** (`SnippetsModal.tsx` -> `GET/POST/DELETE /api/tenants/:slug/snippets`), **Quick Interactive Buttons** (`QuickButtonsModal.tsx`), **PDF Brochure / Cost Sheet Upload** (`PdfModal.tsx` -> `POST /api/customers/:id/send-pdf`), **Private Internal Staff Notes** (`POST /api/customers/:id/notes` in yellow bubble), Emoji **Reactions** (`POST /api/customers/:id/messages/:messageId/react`: `Like`, `Love`, `Laugh`, `Surprised`, `Sad`, `Thanks`), **Forward** (`ForwardMessageModal.tsx`), and Delete Message (`ConfirmActionModal.tsx`).
  3. **Right Customer Dossier Drawer (`CustomerDrawer.tsx`, 870 lines):**
     - Buyer summary, Labels (`POST/DELETE /api/customers/:id/tags`), Conversation Status (`open`, `awaiting_reply`, `resolved`, `expired`), **Call History** (`GET /api/telephony/calls`) + WhatsApp Call Invite (`POST /api/telephony/whatsapp/send-call-invite`), **Enroll in Automation Workflow** (`POST /api/workflows/:id/enroll`) & Live Run History (`GET /api/workflows/runs/customer/:customerId`), **Broadcast Campaign History** (`GET /api/campaigns/customer/:customerId/history`), **Generate Razorpay Payment Link** (`POST /api/payments/razorpay/create-link`), **Fire Meta CAPI Conversion Event** (`POST /api/meta-ads/capi/event`), Export CSV.

---

### 4.3 WhatsApp Templates Studio (`TemplatesView.tsx`, `CreateTemplateModal.tsx`, `DispatchTemplateModal.tsx`)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`MetaTemplate` model + `/api/tenants/:slug/templates*`, WABA Meta Graph API sync if tokens configured).

- **Header & Filters:** Category Pills (`All`, `Utility`, `Marketing`, `Auth & OTP`), Status Select (`APPROVED`, `PENDING`, `REJECTED`, `PAUSED`), Language Select (`en`, `hi`, `gu`, `es`), Search box, **`Sync Meta Templates`** (`POST /api/tenants/:slug/templates/sync`), **`Install Pack Library`** (`GET /api/tenants/:slug/templates/library`, `POST .../library/install`), **`+ Create Template`**.
- **Template Inspector & Parameter Test Bench:** Interactive `WhatsAppThreadPreview.tsx` rendering Header media/text, Body with dynamic `{{1}}`..`{{n}}` variables populated from Developer OS sample presets (`developer_os`), Footer, and URL/Quick-Reply/Phone buttons, plus **`Send Test / Dispatch`** (`DispatchTemplateModal.tsx` -> `POST /api/messages/send`).
- **`CreateTemplateModal.tsx` (607 lines):** Fields: `Identifier (snake_case)`, `Display Title`, `Category`, `Language`, `Header Media Type` (`NONE`, `TEXT`, `IMAGE`, `VIDEO`, `DOCUMENT`), `Header Text (0/60)`, `Message Body (0/1024)`, `Footer Text (0/60)`, `Interactive Action Buttons` -> `POST /api/tenants/:slug/templates`.

---

### 4.4 Broadcast Campaigns (`BroadcastView.tsx`, 1,953 lines)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`BroadcastCampaign` & `ScheduledMessage` models via `/api/campaigns*`).

- **Views:** `All | Running | Scheduled | Completed` Campaign History List + `Broadcast Campaign Studio` (`composer` mode) + Per-Campaign Delivery Analytics Drawer (`GET /api/campaigns/:id/audit`).
- **History Table (`<th>`):** `Campaign` | `Template` | `Status` | `Delivery` | `Reads` | `Spend` | `Date` | `Actions` (`Pause`, `Resume`, `Cancel`, `Audit`), plus Recipient Drilldown (`Phone` | `Time`).
- **Composer Studio:**
  - Campaign Name (`e.g. Skyline Tower-A Monsoon Luxury Launch`), Approved Meta Template selector, Header Media Attachment URL, Variable Parameter Mapper (`name`, `first_name`, `phone`, `doctor` [legacy label], `date`, `treatment`, `custom` static text).
  - **Audience Builder & Real Estate Filters (`POST /api/campaigns/preview-audience`):** Tag/Segment multi-select, Inventory Inquiries filter (`3BHK Luxury`, `Penthouse`, `Commercial Lease`), Budget filter (`₹1 Cr – ₹3 Cr`, `₹3 Cr+`), Inactivity days filter, plus live preview switcher.
  - **Anti-Ban Pacing Selector:** `40 msg/sec (Conservative)`, `80 msg/sec (Safe Rate Recommended)`, `120 msg/sec (High Volume Tier)`.

---

### 4.5 Automation Studio (`AutomationView.tsx`, 1,716 lines + `AutomationTypes.ts` + `WorkflowCanvas.tsx` + `NodeInspectorPanel.tsx`)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`Workflow`, `WorkflowRun`, `ScheduledMessage` via `/api/workflows*` & `workflowEngine.ts`).
> [!WARNING]
> **Critical Real Estate Trigger Gap Found in Codebase:** `PALETTE_NODES` (`AutomationTypes.ts`) contains 32 node types: `6` messaging (`send_text`, `send_media`, `send_template`, `send_interactive`, `send_list`, `ai_response`), `7` logic (`condition`, `multi_switch`, `working_hours`, `time_delay`, `wait_reply`, `wait_till`, `stop_flow`), `7` CRM (`add_tag`, `update_status`, `assign_agent`, `internal_note`, `payment_razorpay`, `capi_milestone`, `webhook_http`), and `12` Triggers (**7 generic** messaging/tag/payment triggers + **5 dental-only triggers** [`appointment_booked`, `appointment_noshow`, `appointment_completed`, `low_stock`, `claim_overdue`]). There are **ZERO Developer OS domain triggers** (e.g., no `unit_hold_expiring`, `slab_milestone_certified`, `cp_tag_expiring`, `demand_overdue`, `site_visit_checked_in`). Out of **17 `STARTER_TEMPLATES`**, only **1** (`starter_re_site_visit` — `Real Estate Brochure & Site Visit`) targets Real Estate!

- **Studio UI Features:** Interactive pan/zoom DAG canvas (`WorkflowCanvas.tsx`, `NodeIconBadge.tsx`), left collapsible Building Blocks palette + **Workflows Library Drawer (`WorkflowsLibraryDrawer.tsx`)**, right **`NodeInspectorPanel.tsx`**, client-side validation banner (`AutomationValidator.ts`), Undo/Redo snapshot history stack, Duplicate (`POST /api/workflows/:id/duplicate`), **Simulator Modal (`WorkflowSimulatorModal.tsx` -> `POST /api/workflows/:id/simulate`)**, and **Execution Run Logs Drawer (`WorkflowRunLogsDrawer.tsx` -> `GET /api/workflows/:id/runs`, Retry & Cancel)**.

---

### 4.6 Connectors & Integrations (`ConnectorsView.tsx`, 1,712 lines)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` config persistence (`Tenant` doc) with `[HYBRID LIVE SDK / DETERMINISTIC FALLBACK]` on payment link generators and WhatsApp/Twilio calling.

- **Filter Tabs:** `All Pipes` | `Payments & Gateways` | `Marketing & CAPI` | `Telephony & Voice`.
- **5 Connector Cards & Config / Action Modals:**
  1. **Razorpay Integration (`GET/PUT /api/payments/gateways/config`, `POST /api/payments/razorpay/create-link`, `/verify-payment`, `/webhook`):** Key ID, Key Secret, Webhook Secret; uses official Razorpay API when keys present, deterministic fallback when keys absent.
  2. **Stripe Global Payments (`POST /api/payments/stripe/create-link`, `/webhook`):** Supports AED/USD/INR/EUR/GBP international NRI token deposits.
  3. **Direct NPCI UPI 0% Fee (`POST /api/payments/upi/create-qr`):** Pure VPA URI + QR generator (`upi://pay?...`).
  4. **Meta Ads & Conversions API (`GET/PUT /api/meta-ads/config`, `POST /api/meta-ads/capi/event`, `GET/POST /api/meta-ads/webhook`):** Pixel ID, Access Token, Test Event Code; live Facebook Graph API call; events `Lead`, `QualifiedLead`, `Purchase`, `Schedule`.
  5. **Telephony & Smart Calling (`GET/PUT /api/telephony/config`, `POST /api/telephony/call`, `/twilio/call`, `/manual-call`, `/whatsapp/send-call-invite`):** Twilio Account SID/Auth Token/Caller ID (`twilio` Node SDK + live TwiML & recording/transcription webhook pipeline) + WhatsApp Business Calling webhook parser.

---

### 4.7 Right Rail Utility Panels (`CalendarView.tsx`, `ContactsView.tsx`, `SuggestionsView.tsx`, `SimulatorView.tsx`)
1. **`CalendarView.tsx` (492 lines — `[LIVE MONGODB + EXPRESS API]` via `GET /api/tenants/:slug/slots` & `POST .../slots/reserve`):** Slot availability browser + booking modal (`Customer Name`, `Phone`). *(Uses generic `SlotReservation` calendar slots rather than `RealEstateSiteVisit` directly.)*
2. **`ContactsView.tsx` (1,112 lines — `[LIVE MONGODB + EXPRESS API]` via `/api/customers/contacts-query`, `/bulk-tags`, `/bulk-action`, `/export/csv`):** Full WhatsApp Customer Directory (`<th>`: `[Select]` | `Contact` | `Phone` | `Labels` | `24h Window` | `Last Active` | `Action`), 24h Window filter (`All | 24h Open | Template`), Inactivity filters (`7d+`, `30d+`, `90d+`, `180d+`), Opt-out filter (`Active Subscribers Only | All Contacts | Opted Out / DND Only`), bulk tagging, bulk status update, bulk workflow enrollment.
3. **`SuggestionsView.tsx` + `NextStepPopup.tsx` + `useSuggestionsEngine.ts` (`[FRONTEND STATE]`):** Dynamic onboarding readiness checklist, recommended operational actions, and interactive playbooks with dismiss/done state (`Recommended | Done | Dismissed`).
4. **`SimulatorView.tsx` (435 lines — `[LIVE EXPRESS DEV SIMULATION]` via `POST /api/dev/simulate-inbound`, `POST /api/dev/trigger-cron`):** Inbound customer message simulator, interactive button reply trigger, and cron job sweep trigger (fires `trigger_inactive` automation sweeps & scheduled messages).

---

## Part 5 — Complete Backend Reference & Master Reality-Audit Summary

### 5.1 Mongoose Data Models (`kernel-os/src/models/real_estate/*` & `core/*`)

| Model | Purpose in Developer OS | Key Indexed Fields & Embedded Subdocs |
|---|---|---|
| **`RealEstateProject`** | Master projects (`Residential`, `Commercial`, `Mixed-Use`, `Plotted`, `Agricultural`, `Corporate`) | `tenantId`, `projectCode`, `slug`, `city`, `location`, `country` (`IN`/`AE`), `currency`, `reraNumber`, `status`, `category`, `statutoryApprovals` (`reraVerified`, `ccVerified`, `ocVerified`, cert #'s, `permissibleFSI`), `taxOverrides`, `feasibility` metrics, `assets` (`heroImage`, `gallery`, `brochurePdf`) |
| **`RealEstateDirectory`** | Recursive Finder folder tree | `tenantId`, `scope` (`developer`/`broker`), `parentId`, `kind` (`folder`/`project_root`), `projectId`, `name`, `slug`, `shareSlug`, `isPublicHidden`, `sharePolicy` (`hideSoldRented`, `hideHeldBooked`, `hidePrice`, `hideCostSheet`, `hideLegalDocs`, `hideContact`, `expiresAt`, `revokedAt`) |
| **`RealEstateUnit`** | Developer apartment/villa/plot/commercial inventory | `tenantId`, `projectId`, `folderId`, `unitNumber`, `slug`, `tower`, `floor`, `unitType`, `carpetAreaSqFt`, `superBuiltUpSqFt`, `balconyAreaSqFt`, `facing`, `orientation`, `baseRatePerSqFt`, `floorRisePerSqFt`, `plcCharge`, `carParkingCost`, `parkingType`, `parkingSlotsCount`, `circleRatePerSqFt`, `isOcReceived`, `totalAgreementValue`, `status` (`Available`/`Held`/`Reserved`/`Booked`/`Sold`), `holdExpiresAt`, `heldByBuyerName`, `heldByAgentName`, `vastu` (`complianceScore`, `entranceFacing`, `remedies`), `assets`, `areaUnit`, `landAreaValue`, `surveyNumber`, `naStatus` |
| **`RealEstateLead`** | Universal Database contacts + Active Buyer CRM Leads | `tenantId`, `vertical` (`developer_os`/`broker_os`), `recordType` (`database`/`lead`), `inContacts`, `name`, `phone`, `email`, `source`, `batchKey`, `interestedProject`, `budgetMin`, `budgetMax`, `currency`, `temperature` (`Hot`/`Warm`/`Cold`), `score`, `stage` (`New`..`Booked`/`Lost`), `slaStatus` (`healthy`/`warning`/`breached`), `assignedAgentId`/`Name`, `segments[]`, `nextFollowUpAt`, `callCount`, `lastCallAt`, `lastCallOutcome`, `developerRegistrations[]`, `activities[]` |
| **`RealEstateSiteVisit`** | Site tours, chauffeur pickup & 4-digit Gate OTP | `tenantId`, `vertical`, `clientName`, `clientPhone`, `projectName`, `unitNumber`, `agentName`, `scheduledAt`, `status` (`Scheduled`/`In Progress`/`Visited`/`Cancelled`/`No Show`), `pickupRequired`, `cabDetails`, `pickupAddress`, `gateOtp`, `otpVerified`, `rating`, `feedbackNotes` |
| **`RealEstateDeal`** | Bookings, Allotment letters, BBA & Compliance | `tenantId`, `vertical`, `dealNumber`, `allotmentNumber`, `clientName`, `clientPhone`, `propertyOrUnitTitle`, `unitId`, `projectId`, `stage`, `dealValue`, `totalPaid`, `tokenAmount`, `tokenReceivedAt`, `tokenExpiresAt`, `bbaStatus`, `offers[]`, `legalChecklist[]`, `legalClearanceSummary`, `coBroker`, `channelPartnerName`, `commissionPercentage` |
| **`RealEstateMilestone`** | Civil construction stages & architect cert tracking | `tenantId`, `projectName`, `tower`, `sequence`, `name`, `targetDate`, `progress`, `paymentPercentage`, `status`, `architectCert`, `demandIssuedCount`, `demandBilledAmount`, `currency` |
| **`RealEstateSnag`** | Pre-handover quality defects | `tenantId`, `vertical`, `projectName`, `unitNumber`, `title`, `category`, `severity` (`Critical`/`Major`/`Minor`), `status` (`Open`/`In Remediation`/`Verified Closed`), `assignedContractor`, `notes` |
| **`RealEstateDemand`** | Milestone Demand Notices & 70/30 RERA Escrow splits | `tenantId`, `vertical`, `demandNumber`, `dealNumber`, `projectName`, `unitNumber`, `buyerName`, `buyerPhone`, `milestoneDescription`, `baseAmount`, `gstAmount`, `totalDue`, `paidAmount`, `reraEscrowAmount` (70%), `operatingPoolAmount` (30%), `status` (`Issued`/`Partially Paid`/`Paid`/`Overdue`), `dueDate`, `payments[]` |
| **`RealEstateChannelPartner`** | Empaneled CP agencies | `tenantId`, `agencyName`, `contactPerson`, `phone`, `email`, `reraNumber`, `country`, `currency`, `tier` (`Platinum CP`/`Gold CP`/`Silver CP`/`International CP`), `slabPercentage`, `lockDays`, `status` (`Verified`/`Pending Review`/`Suspended`), `bookingsCount`, `totalGmv`, `kitsSharedCount` |
| **`RealEstateSociety`** | Cooperative housing societies & Section 79A redevelopment | `tenantId`, `societyName`, `registrationNumber`, `city`, `locality`, `stage`, `totalMembers`, `consentedMembers`, `consentPercentage`, `sanctionFsi`, `minimumCarpetEntitlementPct`, `plotAreaSqMtrs`, `saleableSqFt`, `corpusFundPerMember`, `hardshipAllowancePerSqFtMonth`, `members[]` (`flatNumber`, `memberName`, `existingCarpetSqFt`, `entitledCarpetSqFt`, `hasConsented`) |
| **`RealEstateSettings`** | India Compliance, State Tax Presets, Checklists & Privacy | `tenantId`, `taxProfile` (`activeStatePreset`, `stampDutyPct`, `femaleBuyerRebatePct`, `registrationPct`, `registrationCap`, `underConstructionGstPct`, `affordableGstPct`, `commercialGstPct`, `readyToMoveOcGstPct`, `defaultCircleRatePerSqFt`, `applyCircleRateFloor`), `complianceRules` (`preBbaBookingCapPct`, `tokenValidityDays`, `enforcementMode`), `legalTemplates`, `parkingCatalog`, `enabledConfigs`, `investmentBenchmarks`, `defaultSharePrivacy`, `portalIntegrations` |
| **Additional Shared/RE Models** | Also present in MongoDB | `RealEstateProperty`, `RealEstateCommission`, `RealEstateLease`, `RealEstateCampaign`, `RealEstateMandate`, `RealEstateSubBroker`, `RealEstateManagedAsset`, `Tenant`, `User`, `Customer`, `Message`, `MetaTemplate`, `Snippet`, `BroadcastCampaign`, `Workflow`, `WorkflowRun`, `ScheduledMessage`, `PipoAuditLog`, `SystemEventLog`, `CallRecord`, `SlotReservation` |

### 5.2 Complete Developer OS Express Endpoint Catalog

- **Public Unauthenticated Routes (`/api/real-estate/public/*`):**
  - `GET /public/folders/:slugOrToken`, `POST /public/folders/:slugOrToken/inquire`
  - `GET /public/units/:unitIdOrSlug`, `POST /public/units/:unitIdOrSlug/inquire`
  - `GET /public/properties/:idOrCode`, `POST /public/properties/:idOrCode/inquire`
  - `GET /public/media/:filename`
- **Authenticated Scoped Routes (`requireAuth` + `enforceTenantScope` under `/api/real-estate/*`):**
  - **Seeder & Media:** `GET/POST /seed-mock`, `GET/POST /developer/seed-mock`, `POST /media/upload`
  - **Dashboard & Intelligence:** `GET /kpis`, `GET /telemetry`, `GET /intelligence/summary`, `POST /intelligence/nudge`
  - **Folders, Projects, Inventory & Vastu:** `GET/POST /directories`, `PATCH /directories/move`, `PATCH /directories/visibility`, `PATCH/DELETE /directories/:id`, `GET/POST/PUT/DELETE /projects/:id?`, `POST /calculate-feasibility`, `PATCH /projects/:id/statutory-approvals`, `GET /units/:id/share-preview`, `GET/POST/PUT/DELETE /inventory/:id?`, `POST /inventory/bulk-generate`, `PUT /inventory/:id/status`, `POST /calculate-cost-sheet`, `GET /vastu/targets`, `POST /vastu/sync`
  - **Leads, Database & Sales Pulse:** `GET /leads/staff`, `POST /leads/bulk-import`, `GET /leads/export`, `POST /leads/batch-{promote,assign,segment,demote,delete,add-to-contacts}`, `GET /leads/call-queue`, `GET /sales-analytics`, `GET /cp-registrations`, `POST /leads/:id/registrations`, `PATCH /leads/:id/registrations/:regCode`, `GET /leads/:id/dossier`, `POST /leads/:id/sync-chat`, `POST /leads/:id/followup-whatsapp`, `GET/POST/PUT/DELETE /leads/:id?`, `POST /leads/:id/activity`
  - **Site Visits:** `GET/POST/PUT/DELETE /site-visits/:id?`, `PATCH /site-visits/:id/status`, `POST /site-visits/:id/verify-otp`, `POST /whatsapp/send`
  - **Bookings / Deals:** `GET/POST/PUT/DELETE /deals/:id?`, `POST /deals/:id/generate-allotment`, `POST /deals/:id/offer`, `PATCH /deals/:id/compliance`
  - **Construction & Snags:** `GET/POST/PUT/DELETE /milestones/:id?`, `POST /milestones/:id/issue-demand`, `GET/POST/PUT/DELETE /snags/:id?`
  - **Channel Partners:** `GET/POST/PUT/DELETE /channel-partners/:id?`, `POST /channel-partners/broadcast`
  - **Redevelopment:** `GET/POST /societies`, `PUT/DELETE /societies/:id`, `POST /societies/:id/members`, `PATCH /societies/:id/members/:memberIdx/toggle-consent`
  - **Escrow Demands & Settings:** `GET/POST /demands`, `PUT /demands/:id/record-payment`, `DELETE /demands/:id`, `GET/PUT /settings`
  - **Shared / Legacy Real Estate Router Endpoints (accessible via `RealEstateHubView` on shared backend):** `GET/POST/PUT/DELETE /commissions`, `PUT /commissions/:id/status`, `POST /calculate-commission`, `GET/POST/PUT/DELETE /leases/:id?`, `PATCH /properties/:id/legal-docs`
- **Shared Core Platform Endpoints:** `/api/agents/*`, `/api/auth/*`, `/api/roles/*`, `/api/admin/{logs,tenant-alerts,tenants}/*`, `/api/customers/*`, `/api/messages/send`, `/api/tenants/:slug/{metadata,templates,slots,ai-config,settings,tags,snippets,wallet}`, `/api/campaigns/*`, `/api/workflows/*`, `/api/payments/*`, `/api/meta-ads/*`, `/api/telephony/*`, `/api/pipo/{command,undo,quota}`, `/api/pipo/site-visit/{chat,commit,cancel,undo/:token}`, `/api/dev/{seed-demo,seed-all-os,simulate-inbound,trigger-cron}`.

### 5.3 Master Window Events & `localStorage` Keys Reference
- **Custom Window Events:** `tharo:open-re-compliance-settings`, `tharo:re-settings-updated`, `tharo-developer-widgets-change`, `tharo:metadata_updated`, `tharo:vertical_changed`, `tharo:realtime`, `tharo:widget-drilldown`, `tharo:studio_right_panel`, `tharo:automation_command`, `salon-data-updated` *(legacy PipoAIDrawer broadcast bug)*.
- **`localStorage` Keys:** `tharo_active_vertical`, `tharo_active_tab`, `tharo_developer_os_subtab`, `tharo_developer_widgets_visible`, `tharo_features_expanded`, `tharo_theme`, `tharo_pipo_threads`.

---

### 5.4 Master Reality-Audit & Competitive CRM Gap Summary (Benchmark vs Sell.Do / Anarock / PropSpace / LeadSquared / Yardi)

> [!CAUTION]
> **Summary for External AI Auditors:** The core Real Estate domain modules (`Projects`, `Inventory`, `Clients/Call Queue`, `Site Visits + Gate OTP`, `Bookings/BBA`, `Construction/Issue Demand`, `Channel Partners`, `Redevelopment`, `Deal Room Escrow`, `Public Showcase`, `VastuFlow`) have remarkably deep live MongoDB + Express APIs and India RERA compliance math. However, **6 concrete wiring gaps & UX discrepancies** exist across the shell & supporting systems as of **27 Nov 2026, 3:04 PM IST**:

1. **Overview UI Parity Lag:** `RealEstateDashboardView.tsx` (`developer_os`) still renders an older command-center banner rather than the Salon OS 2-line greeting hero + date stepper upgraded into `BrokerCockpitView.tsx`.
2. **Global `PipoAIDrawer` / `pipoExecutor.ts` Disconnect:** While `SiteVisitPipoAssistant.tsx` executes live against `RealEstateSiteVisit`, the main `PipoAIDrawer` falls back to generic medical/default prompts, runs the default non-RE switch in `pipoExecutor.ts` (touching `Customer`/`SlotReservation` with `'Dr. Sneha'`), and dispatches `salon-data-updated`.
3. **`UserProfileModal` Half-Persisted Governance:** `Roles & Permissions` (14 modules), `Organization & Branches`, `Integrations` (contains `"Kernel OS Dental Router"` copy), `Billing`, and `Security` (`ACTIVE_SESSIONS` mock) do **not** call `/api/roles` or backend branch/billing APIs on submit.
4. **Hardcoded Static `CommandSearchModal` (`⌘K`) & Header Currency:** `CommandSearchModal.tsx` uses a static hardcoded `realEstateDataRecords` array for inventory search; `Header.tsx` hardcodes `₹` (`INR`) in the Wallet pill regardless of Dubai (`DEV-DXB` `AED`) selection.
5. **Automation Domain Trigger Gap:** `AutomationTypes.ts` has 5 dental triggers and 0 developer triggers (only 1 RE starter `starter_re_site_visit`).
6. **Orphaned Views & Missing Enterprise CRM Capabilities vs Sell.Do / Anarock / PropSpace:** `RealEstateIntelligenceView.tsx` (Pipo recovery nudges & absorption price guidance) and `RealEstateMarketingView.tsx` (Meta/Google/Trakheesi permit campaign tracker) exist in the repo cleanly wired to backend endpoints but are **unimported** inside `DeveloperOSHubView.tsx`! Market enterprise gaps to evaluate next:
   - Automated Construction Demand Interest/Late-Penalty Ledger & RERA 70/30 Bank Escrow API Reconciliation / CA Form-3 Certificate Workflow
   - Buyer Self-Service Possession / Client Portal (not just public pre-sales `/p/[...slug]`) with online Milestone Pay Now, Snag Submission, & Allotment Download
   - Parking Slot Inventory Matrix & Automated Car Park Allocation per unit
   - Multi-Tower Cancellation / Transfer / Swap & Refund Interest Calculator + TDS Form 16B (Section 194-IA 1% verification workflow)
   - Automated CTWA -> Meta CAPI Purchase Conversion feedback on Token Received / Booking Confirmed.
