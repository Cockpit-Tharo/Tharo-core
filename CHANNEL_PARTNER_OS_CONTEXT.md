# Channel Partner OS (`broker_os`) — Complete Technical, Product & Reality-Audit Context

> **Snapshot Timestamp:** 27 November 2026, 3:04 PM IST  
> **Codebase Workspace:** `Tharo-core` (`web/` Next.js 16 Frontend + `kernel-os/` Express + MongoDB Backend)  
> **Vertical ID:** `broker_os` (`Channel Partner OS`)  
> **Document Purpose:** 100% self-contained, exhaustive system specification covering every macro workspace, sub-page, view mode, table column, grid card, modal, paged panel, non-blocking right split inspector, input field, calculation formula, API route, Mongoose model, shared shell control, and wiring reality status (`[LIVE MONGODB + EXPRESS API]`, `[HYBRID API + SEED/LOCALSTORAGE FALLBACK]`, `[FRONTEND STATE / LOCAL SIMULATION]`) for external AI benchmarking and gap analysis.

---

## Part 1 — Executive Summary, Vertical Identity & Feature Matrix

### 1.1 Vertical Identity & Domain Terminology (`web/src/config/verticals/brokerConfig.tsx`)
Channel Partner OS (`broker_os`) is a RERA-compliant real estate channel partner, mandate desk, resale advisory, and brokerage ERP system supporting dual markets (**India INR / MahaRERA Agent Reg** and **Dubai UAE AED / DLD ORN & Trakheesi**).

| Config Property | Exact Value in `brokerConfig` |
|---|---|
| `id` / `tabKey` | `broker_os` |
| `displayName` / `shortName` | `Channel Partner OS` / `Partner` |
| `tagline` | `Real Estate Channel Partner, Agency & Mandate Operating System` |
| `accentColor` | `amber` |
| `terminology.orgLabel` | `Channel Partner / Brokerage Firm` |
| `terminology.orgLabelFull` | `RERA Licensed Channel Partner & Real Estate Advisory` |
| `terminology.orgEntityNameDefault` | `Channel Partner OS · Advisory & Mandates` |
| `terminology.unitLabel` / `Plural` | `Property Listing` / `Property Listings` |
| `terminology.customerLabel` / `Plural` | `Buyer / Tenant Prospect` / `Buyers & Tenants` |
| `terminology.staffLabel` / `Plural` | `Partner Advisor / Sub-Broker` / `Partner Advisors & Sub-Brokers` |
| `terminology.leadStaffDesignation` | `Principal Channel Partner & Managing Director` |
| `terminology.licenseLabel` | `RERA Agent / Partner Reg / DLD ORN No` |
| `terminology.licensePlaceholder` | `MH-RERA-A51800012345 / DLD-ORN-18290` |
| `terminology.presenceInOfficeLabel` | `In Field / On Site Visit` (maps to `inclinic` presence ring in `UtilityRail`) |
| `seeder.endpoint` | `POST /api/real-estate/broker/seed-mock` (`resetParam: ?reset=true`) |
| `telemetry.category` | `BROKER_OS` |

### 1.2 Default Roles, Permission Modules, Branches & Seeded Staff (`brokerConfig.tsx`)
- **Default Roles (3):**
  1. `role_principal_broker` — *Principal Broker & Owner* (`Organisation` scope, `All Branches`, privileges: `View All Branches`, `Approve Commission Payouts`, `Edit Split Waterfalls`, `Export Client Database`, `View Audit & Logs`, `Edit Audit & Logs`).
  2. `role_branch_manager_broker` — *Territory Sales Director* (`Branch` scope, `All Branches`, privileges: `Assign Inbound Leads`, `Approve Viewing Trips`, `Track Desk Quotas`).
  3. `role_senior_agent` — *Senior Property Consultant* (`Branch` scope, `Assigned Branch`, privileges: `Publish Listings`, `Access Full Buyer CRM`, `Generate Offer Letters`).
- **Configured Permission Modules (13):**
  `Property Catalog & Verified Seller Mandates`, `Buyer / Tenant CRM & SLA Triggers`, `AI Buyer-to-Inventory Matchmaker`, `Viewing Tour Logistics & Chauffeur Tracking`, `Deals Pipeline & Token Negotiation Room`, `Agent Commission Split Engine (50/50, 70/30)`, `Co-Broking Referral Waterfalls & TDS Ledger`, `Rental Lease Lifecycle & Security Deposits`, `Portal Feed Syndication (99acres, MagicBricks, Bayut)`, `Brokerage KYC & Legal Verification Checklists`, `Pipo AI Follow-up Copilot & Sentiment Recovery`, `VastuFlow Studio`, `Audit & System Logs`.
- **Default Multi-Branch Topology (2):**
  1. `branch_brk_mumbai` — `Channel Partner OS (Mumbai HQ)` (`code: CP-BOM`, `Bandra West, Mumbai`, `INR`, `Channel Partner Advisory LLP`, GSTIN `27AABCA7712E1ZQ`, PAN `AABCA7712E`, RERA `MH-RERA-A51800012345`, Primary Manager: `Rohan Deshmukh`).
  2. `branch_brk_dubai` — `Channel Partner OS (Dubai)` (`code: CP-DXB`, `Marina Plaza, Dubai`, `AED`, `Channel Partner Real Estate LLC`, TRN `100482910390003`, `DLD-ORN-18290`, Permit `TRAKHEESI-BRK-2024-5501`, Manager: `Farhan Zaidi`).
- **Default Staff Roster (2):** `Rohan Deshmukh` (`rohan@apexrealty.com`, `STF-BRK-001`, Principal Broker, All Branches) & `Farhan Zaidi` (`farhan@apexrealty.com`, `STF-BRK-002`, Territory Sales Director, Dubai Branch).

### 1.3 Latest Implemented Feature Matrix (As of 27 Nov 2026, 3:04 PM IST)

| Workspace / Surface | Nav Key / Route | Primary Component(s) | Wiring Status |
|---|---|---|---|
| **Dashboard (Salon OS 1:1 Parity Cockpit)** | `dashboard` | `BrokerCockpitView.tsx`, `brokerDashboardGreeting.ts`, `SalonSegmentedControl`, `SalonDatePicker`, `DashboardWidgetGrid.tsx`, `WidgetRegistry.ts` (`19` `broker_*` widgets) | `[HYBRID API + SEED/LOCALSTORAGE FALLBACK]` |
| **Properties & Mandates Explorer** | `properties` | `DesktopFolderExplorer.tsx` (`scope="broker"`), `ExplorerInspectorPane.tsx`, `BrokerMandatesWorkspace.tsx`, `BrokerExplorerPagedPanels.tsx`, `BrokerExplorerModals.tsx`, `BrokerPropertiesFilterPanel.tsx`, `BrokerFilterPrimitives.tsx`, `DirectoryShareModal.tsx`, `MediaAssetEditor.tsx` | `[LIVE MONGODB + EXPRESS API]` |
| **Clients, Database, CP Lead Tagging & Call Queue** | `leads` | `DeveloperClientsView.tsx` (`vertical="broker_os"`), `ClientAddPagedPanel.tsx`, `ClientLeadDossierDrawer.tsx`, `ClientsFilterPanel.tsx`, `DeveloperRegistrationModal.tsx`, `CallQueueRunner.tsx`, `CallWorkflowModal.tsx`, `FloatingCallBar.tsx`, `BatchPromoteAssignModal.tsx`, `DatabaseBulkImportModal.tsx`, `QuickHandoffModals.tsx`, `SalesTeamPulseView.tsx` | `[LIVE MONGODB + EXPRESS API]` |
| **Deals, Post-Booking & Collections** | `deals` | `BrokerDealsView.tsx`, `BrokerPostBookingDrawer.tsx`, `BrokerCollectionsView.tsx`, `BrokerInspectorPanels.tsx` (`split_lock`, `expense`) | `[LIVE MONGODB + EXPRESS API]` |
| **Site Visits & Pipo Voice Assistant** | `site_visits` | `RealEstateSiteVisitsView.tsx` (`vertical="broker_os"`), `SiteVisitPipoAssistant.tsx` | `[LIVE MONGODB + EXPRESS API]` (STT/LLM requires Gemini/Groq env keys) |
| **Payouts, Sub-Brokers, 194H TDS & Tally XML** | `commissions` | `BrokerCommissionsView.tsx`, `BrokerSubBrokersView.tsx`, `BrokerInspectorPanels.tsx` (`tally`) | `[LIVE MONGODB + EXPRESS API]` |
| **Assets, Handover Snags & 11-Month Leases** | `rental_mgmt` | `BrokerRentalsView.tsx`, `BrokerManagedAssetsView.tsx`, `BrokerSnaggingView.tsx` | `[LIVE MONGODB + EXPRESS API]` |
| **Property Portals, XML Feeds & Webhooks** | `marketing` | `BrokerMarketingView.tsx`, `BrokerPortalsConnectDrawer.tsx`, `portalIntegrationRouter.ts` | `[LIVE MONGODB + EXPRESS API]` |
| **Documents, KYC, 10-Point Audit & ROI** | `deal_room` | `BrokerLegalRoomView.tsx`, `RealEstateComplianceDrawer.tsx` | `[LIVE MONGODB + EXPRESS API]` |
| **Floor Plan & VastuFlow Studio** | `vastu_analyse` -> `/broker/vastu` | `web/src/app/broker/vastu/page.tsx`, `VastuWorkspaceShell.tsx` (`web/src/features/vastuflow/*`) | `[HYBRID API + LOCAL STUDIO STATE]` |
| **Public Showcase Portal** | `/p/[...slug]` | `PublicDirectoryView.tsx`, `PublicMicroListingView.tsx` + 7 `Public*` sub-components | `[LIVE MONGODB + EXPRESS API]` (No Auth) |
| **Tahoe Split Inspector System** | Persistent Overlay | `BrokerInspectorContext.tsx`, `BrokerInspectorPanels.tsx` (`parser`, `brochure`, `split_lock`, `expense`, `tally`) | `[LIVE EXPRESS APIS]` (`brochure` uses client printable flyer) |
| **Orphaned / Superseded Broker Views** | Unmounted | `BrokerBuyersView.tsx`, `BrokerInventoryView.tsx`, `BrokerDirectoryView.tsx` (Built using shared UI primitives in `BrokerTahoePrimitives.tsx`, `BrokerFilterPrimitives.tsx`) | `[SUPERSEDED]` (replaced by `DeveloperClientsView` & `DesktopFolderExplorer`) |

---

## Part 2 — Global Shell, Navigation Bars, Split Inspector & Ambient Workspace (`page.tsx`, `BrokerOSHubView.tsx`)

### 2.1 Root Orchestrator & Hub Shell (`page.tsx`, `BrokerOSHubView.tsx`)
- **Deep-Link Query Params:** `?vertical=broker_os&tab=<tab>&subtab=<subtab>` synced via `history.pushState` & `popstate`.
- **Persisted `localStorage` Keys:** `tharo_active_vertical`, `tharo_active_tab`, `tharo_broker_os_subtab`, `tharo_broker_properties_widgets_visible` (plus greeting arrival keys `tharo_broker_usage::*` and `tharo_broker_phase_arrival::*`).
- **Channel Partner Hub (`BrokerOSHubView.tsx`, 230 lines):**
  - Wraps workspace in `<BrokerInspectorProvider>` + `<MotionConfig reducedMotion="user">` + `<TahoeDelegatedTooltips />`, and subscribes to `useTenantRealtimeEvents(tenant?.id)`.
  - Renders Tahoe header bars on `HEADERED_SUBTAB_TITLES` (`properties: 'Properties & Mandates'`, `leads: 'Clients'`, `rental_mgmt: 'Assets & Leases'`, `marketing: 'Property Portals'`) featuring the **`Show Widgets` / `Hide Widgets`** toggle (`tharo-broker-properties-widgets-change`).
  - Alias: `intelligence -> dashboard`. Renders `<BrokerInspectorContainer />` and `<RealEstateComplianceDrawer />` (`tharo:open-re-compliance-settings`).

### 2.2 Upper Bar (`web/src/components/layout/Header.tsx`, `46px` fixed height)
1. **Leading Edge:**
   - **Mobile Drawer Toggle** (`md:hidden`).
   - **Collapsible WhatsApp Group Pill** (`#25D366` toggle): Expands segmented capsule with **4 tabs**: `Chats` (`chats`), `Contacts` (`contacts`), `Templates` (`templates`), `Broadcast` (`broadcast`).
   - **Hairline Partition** followed by **2 constant platform tabs**: `Automate` (`automation`) & `Connectors` (`connectors`).
2. **Trailing Edge:**
   - **Wallet Balance Pill:** Displays prepaid WhatsApp wallet balance. **Audit Note:** Hardcodes `₹` prefix (`Header.tsx:284`) even when switched to Dubai `CP-DXB` (`AED`) branch.
   - **Suggestions Pill:** Opens `SuggestionsView` panel with unread suggestion badge.
   - **Global Search Pill (`⌘K`):** Triggers `<CommandSearchModal />`.
   - **Pipo AI Pill:** Opens `<PipoAIDrawer />` (`Alt+V`).
   - **Notifications Bell:** Opens `<NotificationDrawer />` with red unread count badge.

### 2.3 Global Command Search (`web/src/components/layout/CommandSearchModal.tsx`)
- **UI & Shortcut:** `Cmd+K` / `Ctrl+K` anchored popover (`width={400}`).
- **Wiring Reality & Bug Audit:**
  - **Contacts:** `[LIVE MONGODB + EXPRESS API]` querying `GET /api/customers?tenantId=...`.
  - **Projects & Inventory:** `[HARDCODED STATIC DEMO + ROUTING MISMATCH]` Lines 693–749 use static `realEstateDataRecords` instead of `/api/real-estate/properties` or `/api/real-estate/cp/mandates`, AND navigate to `developer_os` subtabs even when `activeVertical === 'broker_os'`!

### 2.4 Left Sidebar (`web/src/components/layout/FloatingNavRail.tsx`)
- Collapsible Tahoe rail (`224px` expanded / `56px` collapsed, `tharo_features_expanded` in `localStorage`) displaying active branch (`CP-BOM` / `CP-DXB`), hover breakout tooltips when collapsed, and **10 Channel Partner Menu items** (`brokerConfig.tsx`):
  1. `Dashboard` (`dashboard` — *Cockpit & Daily Pulse*)
  2. `Properties` (`properties` — *Mandated projects, stacking and resale*)
  3. `Clients` (`leads` — *Database, leads, tags and calls*)
  4. `Deals` (`deals` — *Offers, tokens and closings*)
  5. `Site Visits` (`site_visits` — *Schedule and visit notes*)
  6. `Payouts` (`commissions` — *Brokerage splits and TDS*)
  7. `Assets & Leases` (`rental_mgmt` — *Handover snags, keys and renewals*)
  8. `Portals` (`marketing` — *99acres, MagicBricks and flyers*)
  9. `Documents & KYC` (`deal_room` — *Legal checks, tokens and ROI*)
  10. `Floor Plan Studio` (`vastu_analyse` -> `/broker/vastu` — gated by `vastuEnabledByOs`).

### 2.5 Right Utility Rail & Two-Stage Utility Popovers (`UtilityRail.tsx`, `UtilitySidePanels.tsx`)
- **Right Rail (`52px`):** Top (`Go Back`, Profile Avatar with `online` / `inclinic` [**"In Field / On Site Visit"**] / `away` / `offline` presence ring calling `PUT /api/agents/status`, `Calendar`, `Contacts`, `Suggestions`, `Simulator`); Bottom (`Edit Widgets`, Light/Dark `Appearance` toggle `tharo_theme`, `Settings` gear).
- **Two-Stage Settings Popover (`UtilitySidePanels.tsx`):**
  - Stage 1: `Workspace Settings`, `Switch Branches` (Mumbai `CP-BOM` vs Dubai `CP-DXB` vs `All Branches`, gated by `isSuperAdmin` and `plan !== 'BASIC'`), `Switch Operating System`, `Demo & Simulation` (`BASIC`/`PRO`/`ULTRA` plans, Personas, Demo Seeder `no_data`/`medium`/`large` via `/api/dev/seed-demo` & `/api/dev/seed-all-os`), `Language` (`en`/`hi` UI toggle only), `Audit & System Logs` (`SystemLogsModal`).
  - Stage 2 (`Workspace Settings`): Links to the 8 `UserProfileModal` panels + `Floor Plan Studio` toggle (`vastuEnabledByOs`) + `Compliance & Tax Rules` (`tharo:open-re-compliance-settings` -> `RealEstateComplianceDrawer`).

### 2.6 Notification Center, Edit Widgets HUD & Pipo AI Copilots
- **`NotificationDrawer.tsx` (`[HYBRID]`):** Tabs (`All`, `Chats`, `SLA`, `System`), grouped timeline (`notificationGrouping.ts`), click-to-jump. `ClientResolutionAlertBanner.tsx` polls `GET /api/admin/tenant-alerts/:tenantId`.
- **`EditWidgetsModal.tsx` & `StackPickerModal.tsx`:** Search & customize all **`19` `broker_*` widgets** across sizes (`sm`, `md`, `lg`, `xl`), categories (`pulse`, `financials`, `operations`, `analytics`, `compliance`), and interactive multi-widget stacks (`WidgetStackDeck.tsx`).
- **Global `PipoAIDrawer.tsx` + `PipoFloatingMic.tsx` + `usePipoVoiceRecorder.ts` (`[AUDIT GAP]`):** Persists threads in `tharo_pipo_threads` (`Alt+V`) with `PipoActionToast.tsx` feedback toasts. Just like Developer OS, `PipoAIDrawer.tsx` uses generic `STARTER_PROMPTS`, `pipoExecutor.ts` falls through to generic `Customer`/`SlotReservation` defaults (`'Dr. Sneha'`), and dispatches `salon-data-updated`.
- **Scoped `SiteVisitPipoAssistant.tsx` (`[LIVE GEMINI/GROQ + MONGODB]`):** Dedicated real-estate voice/text copilot backed by `/api/pipo/site-visit/{chat,commit,cancel,undo/:token}` supporting Hindi/English normalization, 15s auto-commit, and 60s rollback on `RealEstateSiteVisit`.

### 2.7 Tahoe macOS 26 Non-Blocking Right Split Inspector Architecture (`BrokerInspectorContext.tsx`, `BrokerInspectorPanels.tsx`)
Unique to Channel Partner OS, `BrokerInspectorContext.tsx` drives a spring-animated draggable/non-blocking floating side inspector supporting **5 distinct `BrokerInspectorPanelType` tools**:
1. **`parser` (`WhatsAppGroupParserPanel` -> `POST /api/real-estate/broker/parse-group-text`):**
   - Paste forwarded broker WhatsApp group messages -> rule/regex extractor identifies `Intent` (`Requirement`, `Listing (Sale)`, `Listing (Rent)`), `BHK` (`Studio`, `1-5 BHK`, `Penthouse`, `Villa`), `Budget` (`Cr`, `Lac/Lakhs`, `k/mo`), `Locality` (Mumbai/MMR, Bangalore, Gurugram dictionary), `Furnishing`, `Phone`, and `confidenceScore` (92%) with 1-click Copy or Push to CRM!
2. **`brochure` (`AutoBrandedBrochurePanel`):**
   - White-label property flyer generator taking a `RealEstateProperty` context object, striping third-party watermarks/owner info and stamping Channel Partner agency name, RERA/ORN ID, advisor contact, specs, and printable Flyer HTML export.
3. **`split_lock` (`DigitalSplitLockPanel` -> `POST /api/real-estate/broker/lock-split`):**
   - Inputs: `Partner Broker Agency *` (`e.g. Kapadia Realtors`), `Partner RERA ID *` (`e.g. MH-RERA-A51900098765`), `Split Ratio` (`50:50`, `60:40`, `70:30`).
   - Backend stamps cryptographic **`SHA256-CB-<16-CHAR-HEX>`** hash (`tenantId:dealNumber:partnerBrokerName:partnerReraId:splitRatio:timestamp`), updates `deal.coBroker`, logs `CO_BROKING_SPLIT_LOCKED`, and returns `"Enforceable Timestamped Lock"`.
4. **`expense` (`DealExpensePanel` -> `POST /api/real-estate/broker/add-deal-expense`):**
   - Inputs: Category (`Fuel/Travel`, `Client Dining`, `Site Branding`, `Legal/Documentation`, `Other`), Amount (`INR`), Description -> appends to `commission.expenses[]` and recalculates `commission.netProfit = brokerageRetention - totalExp - tdsDeduction`.
5. **`tally` (`TallyExportPanel` -> `POST /api/real-estate/broker/export-tally`):**
   - Queries all `INR` `RealEstateCommission` records and outputs valid **Tally Prime `<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST>...` XML** generating **2 vouchers per deal** (`Sales` voucher with `Real Estate Brokerage Income`, `Output CGST @ 9%`, `Output SGST @ 9%`, and `Journal` voucher with `TDS Receivable (Section 194H)` @ 5%) with 1-click `.xml` download!

---

## Part 3 — Core Channel Partner OS Feature Modules (Deep Section-by-Section Spec)

### 3.1 Dashboard (`dashboard` — `BrokerCockpitView.tsx`, `brokerDashboardGreeting.ts`, `DashboardWidgetGrid.tsx`, `WidgetRegistry.ts`)
> **Wiring Status:** `[HYBRID API + SEED/LOCALSTORAGE FALLBACK]` — Rebuilt to **1:1 Salon OS Dashboard visual & interaction parity** (`DM_Sans` + `Plus_Jakarta_Sans`, ambient rotating 2-line greeting hero, `SalonSegmentedControl`, `< DD-MM-YYYY >` `SalonDatePicker`, pure 19-widget Bento grid). Fetches live data from `GET /api/agents/me`, `GET /api/real-estate/telemetry`, and `GET /api/real-estate/broker/cockpit-summary`.

- **Role-Isolated Greeting Hero & Header Controls (`brokerDashboardGreeting.ts`, 908 lines):**
  - Strictly resolves `BrokerActorRoleScope` (`principal_broker`, `sales_director`, `advisor`) so advisors never see brokerage-wide company revenue slides!
  - **2-Line Animated Rotating Hero (`16s` slide cadence, Framer Motion AnimatePresence):**
    - Currency & Branch aware (`INR` Mumbai `CP-BOM` vs `AED` Dubai `CP-DXB`), respects tenant `holidays` and `weeklyOffDays` (`BrokerHolidayGreetingStatus`), tracks 30-min arrival window in `localStorage` (`tharo_broker_phase_arrival::*`) across phases (`opening`, `morning`, `afternoon`, `evening`, `closing`, `leaving`, `scoped`), and computes `workStyleTag` (`high_velocity`, `mandate_closer`, `pipeline_architect`, `balanced_flow`, `ready_desk`).
  - **Trailing Interactive Controls:**
    - `SalonSegmentedControl`: `Day` | `Week` | `Month` | `Quarter` | `Year` (`BrokerTimeScope`).
    - **`< DD-MM-YYYY >` `SalonDatePicker` Stepper:** Left chevron (`-1 day`), Date picker button, Right chevron (`+1 day`) querying branch telemetry anchored to `selectedDate`.
- **Complete Catalog of 19 `broker_*` Bento Widgets & Live Inline Actions (`WidgetRegistry.ts` & `WidgetCardContent.tsx`):**
  1. `broker_active_leads` (*Active Buyer Inquiries*, `pulse`, `sm`): Buyer/tenant funnel breakdown, 15m TAT warnings, click jumps to `leads`.
  2. `broker_today_showings` (*Site Visits & Showings*, `pulse`, `sm`): Scheduled/completed viewings for selected date + inline 1-click **`Mark Visited` / `No Show`** button calling `PATCH /api/real-estate/site-visits/:id/status`!
  3. `broker_mandate_inventory_pulse` (*Mandated Project Stock*, `pulse`, `sm`): Active mandates, available units, 60m holds, jump to `properties`.
  4. `broker_gross_brokerage_revenue` (*Gross Brokerage Revenue*, `financials`, `sm`): Total invoiced vs collected vs YoY/period delta.
  5. `broker_payout_clearances` (*Developer Payout Clearance*, `financials`, `sm`): Approved vs Disbursed vs Pending builder commission cheques.
  6. `broker_total_pipeline_value` (*Total Deal Pipeline*, `financials`, `sm`): Active deal GMV + expected brokerage.
  7. `broker_post_booking_collections` (*Demand Collections & Loans*, `financials`, `sm`): Builder payment tranches, DSA Home Loan pipeline (`Logged In` / `Sanctioned` / `Disbursed`), BBA count.
  8. `broker_tax_tds_ledger` (*Taxation, TDS 194H & Tally*, `financials`, `lg`): 18% GST output vs 5% Section 194H TDS receivable + inline **`Export Tally XML`** trigger (`openInspector('tally')`).
  9. `broker_live_deal_negotiations` (*Live Deal Negotiations*, `operations`, `lg`): Active deals with 1-click **`Advance Stage`** (`PUT /api/real-estate/deals/:id`) and **`Lock 50/50 Split`** (`openInspector('split_lock')`) directly from the dashboard card!
  10. `broker_inventory_hot_picks` (*Exclusive Mandates & Flyers*, `operations`, `md`): Curated high-commission resale/mandate units with 1-click **`Branded Flyer`** trigger (`openInspector('brochure')`)!
  11. `broker_handover_snags_assets` (*Handover Snags & Assets*, `operations`, `md`): Open pre-handover defects & NRI managed assets under custody.
  12. `broker_brokerage_velocity_trend` (*Brokerage & Deal Velocity*, `analytics`, `xl`): Time-series trend chart of closed deals & brokerage fees vs trailing benchmark.
  13. `broker_agent_closing_leaderboard` (*Advisor & Sub-Broker Roster*, `analytics`, `md`): Advisor & external sub-broker closings, connect %, GMV leaderboard.
  14. `broker_marketing_lead_roi` (*Portal Feed Syndication*, `analytics`, `sm`): 99acres / MagicBricks / Housing.com active sync status + inbound webhook leads.
  15. `broker_pipo_ai_insights` (*Pipo AI Closer Insights*, `analytics`, `md`): Matched buyer-to-unit recommendations & 1-click WhatsApp nudge / `Parse Group Text` trigger (`openInspector('parser')`).
  16. `broker_overdue_tranches` (*Overdue Tranches & Splits*, `compliance`, `md`): Overdue builder payout tranches with inline **`Send Tranche Nudge`** button (`handleSendBrokerTrancheNudge`) opening WhatsApp/nudge reminder.
  17. `broker_rental_renewals` (*Lease Renewals & Arrears*, `compliance`, `sm`): 11-Month Leave & License contracts expiring within 45 days.
  18. `broker_kyc_title_room` (*KYC & Title Clearance*, `compliance`, `sm`): Deals/properties pending verification in `BrokerLegalRoomView`.
  19. `broker_multi_office_network` (*Multi-City Brokerage Network*, `analytics`, `lg`): Mumbai `CP-BOM` vs Dubai `CP-DXB` comparative performance.

---

### 3.2 Properties, Mandates & Resale Inventory (`properties` — `DesktopFolderExplorer.tsx` [`scope="broker"`], `BrokerMandatesWorkspace.tsx`, `BrokerExplorerPagedPanels.tsx`)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`RealEstateDirectory`, `RealEstateProperty`, `RealEstateMandate`, `RealEstateUnit`).

- **Top Toolbar & Filter Stack (`BrokerFilterPrimitives.tsx` & `BrokerPropertiesFilterPanel.tsx`, 468 lines):**
  - Source Toggle: `Folders` | `All Inventory` | Dedicated **`Developer Mandates`** mode (`BrokerMandatesWorkspace.tsx`).
  - Adaptive Filter Drawer (`BrokerPropertiesFilterPanel`): Size buckets (`Any Size`, `Under 800 Sq.Ft`, `800 – 1,500 Sq.Ft`, `1,500 – 2,500 Sq.Ft`, `2,500+ Sq.Ft`), custom `Min Sq.Ft` / `Max Sq.Ft`, Status (`Available`, `Held / Reserved`, `In Deal`, `Booked`, `Sold / Rented`), Asset Vertical (`Resale Direct`, `Primary Developer`, `Rental`, `Co-Broking Network`), Config (`1–2 BHK`, `3 BHK`, `4 BHK / Villa`, `Commercial`, `Plot / Land`), Budget tiers.
  - Layout modes: `Icons View` vs `List View` (when flat/filtered, automatically forces `list` mode cleanly).
  - Toolbar Overflow (`...`): `Quick View (Space)`, **`Parse WhatsApp`** (`openInspector('parser')`), **`Share Folder Link`** (`DirectoryShareModal`), **`Bulk Generate Units`**, **`New Folder`**, **`New Mandate`**.
- **Owner Masking & Co-Broking White-Labeling:** Inside `DesktopFolderExplorer` & `ExplorerInspectorPane` for `scope="broker"`, owner names/phones remain masked until authorized, and cards include 1-click **`Create Branded Brochure`** (`openInspector('brochure')`), **`Book Site Visit`**, **`Create Deal`**, and **`Analyze Vastu`** (`/broker/vastu?mode=analysis&...`).
- **Right Non-Blocking Paged Create/Edit Panels (`BrokerExplorerPagedPanels.tsx`, 2,476 lines):** Replaces cluttered center modals with 8 Tahoe slide-over paged forms:
  1. `BrokerMandateFormPanel`: `Project Name *`, `Developer / Client Name *`, `Mandate Scope` (`Sole Selling`, `Exclusive Post-OC`, `Co-Mandate`, `Managed Leasing Desk`), `Slab (%)`, `Target Units`, `City`, `Location`, `RERA Number` (`POST /api/real-estate/cp/mandates`).
  2. `BrokerBulkUnitsFormPanel`: `Tower *`, `Unit Type`, `Start Floor`, `End Floor`, `Units/Flr`, `Carpet Sq.Ft`, `Base Rate / Sq.Ft`, `OC Received (0% GST)` (`POST /api/real-estate/cp/mandates/:id/units/bulk-generate`).
  3. `BrokerFolderFormPanel`: `Folder Name *`, `Category` (`Residential`, `Corporate`, `Agricultural`), `Description` (`POST/PATCH /api/real-estate/directories`).
  4. `BrokerHoldStatusFormPanel`: `Unit Status` (`Available`, `Held (60m Hold Lock)`, `Reserved`, `Booked`, `Sold`), `Buyer Name`, `Closing Counselor / Agent` (`PATCH /api/real-estate/cp/units/:unitId/status` or `/inventory/:id/status`).
  5. `BrokerMoveItemsPanel`: `Destination Folder` (`PATCH /api/real-estate/directories/move`).
  6. `BrokerItemFormPanel`: Full Mandate Unit / Resale Property form (`Stock Segment`: `Resale Direct` / `Primary Developer` / `Rental` / `Co-Broking Network`, `Listing Intent`: `Sale` / `Rent` / `New Launch`, `Locality / Area *`, `City *`, `Property Type`, `Price (INR)`, `Bedrooms`, `Land Area`, `Area Unit`, `Survey / Gat No.`, `NA Status`, `Parking Type`, `Circle Rate / SqFt`, `Monthly Rent / CAM`, `Floor Plan URL`, `360° / Walkthrough Link`).
  7. `BrokerBookVisitFormPanel`: `Pick Buyer from CRM`, `Buyer Name *`, `Phone *`, `Visit Date`, `Slot Time`, `Field Escort / Rep`, `Pickup Point`, `Transport / Cab Mode` (`POST /api/real-estate/site-visits`).
  8. `BrokerCreateDealFormPanel`: `Select Buyer (CRM)`, `Unit / Property Title *`, `Pipeline Stage` (`Qualified`, `Proposal`, `Negotiation`, `Token Received`, `Agreement Executed`), `Deal Type` (`Mandate Booking`, `Resale / Direct`, `Lease / Rental`), `Deal Value (INR)`, `Token Amount`, `Closing Advisor`, `Partner Broker`, `Split` (`50:50`, `60:40`, `70:30`) (`POST /api/real-estate/deals`).
- **Dedicated Mandate Stacking Workspace (`BrokerMandatesWorkspace.tsx`, 1,176 lines):** Developer exclusive mandate list + Stacking Plan matrix + Unit status toggles + 1-click Create Deal (`GET/POST/PATCH/DELETE /api/real-estate/cp/mandates*`).
- **Legacy / Superseded Views (Unimported):** `BrokerInventoryView.tsx`, `BrokerDirectoryView.tsx`.

---

### 3.3 Clients, Buyer Requirements, Developer Lead Tagging & Call Queue (`leads` — `DeveloperClientsView.tsx` [`vertical="broker_os"`])
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`RealEstateLead`, `CallRecord`, `Customer`) via `developerClientsRouter.ts` & `realEstateRouter.ts` (`/broker/tag-developer-lead`).

- **3 Sub-Workspaces (`Database` | `Leads` | `Sales Pulse`):**
  - **Table View (`<th>`) — Leads Mode:** `[Checkbox]` | `Client` (Name, Phone, Interested Project/Source, red `Overdue` badge, amber **`15m TAT breached · uncalled`** alert when `callCount === 0` & age > 15m, AND emerald **CP Tag Badge `Tag: <Developer> (<Status> · Xd left)`**!) | `Stage & Budget` (`ReSelect` stage dropdown + budget) | `Advisor` | `Call Intelligence` | `Actions` (Call/Log, **Shield Icon: Register Buyer with Developer (`DeveloperRegistrationModal`)**, Quick Site Visit, Quick Deal, Open 360° Dossier).
  - **60/90-Day Developer Lead Registration Protection (`DeveloperRegistrationModal.tsx`, 275 lines & `/api/real-estate/leads/:id/registrations`):**
    - Prevents builder direct-poaching/commission disputes! Inputs: Developer Name, Project Name, Submission Channel (`Tharo Developer Portal`, `WhatsApp`, `Email / External Portal`), Advisor Name, Notes.
    - Companion endpoint `POST /api/real-estate/broker/tag-developer-lead` generates a cryptographic **`CPTAG-<16-HEX>`** registration proof certificate with `90`-day validity (`Active Protection`).
  - **Batch Actions (`BatchPromoteAssignModal.tsx`), Bulk CSV Import (`DatabaseBulkImportModal.tsx`), Guided Call Queue (`CallQueueRunner.tsx`), Twilio/Manual Transcript AI (`CallWorkflowModal.tsx`, `FloatingCallBar.tsx`), 360° Dossier (`ClientLeadDossierDrawer.tsx`), & Sales Team Pulse (`SalesTeamPulseView.tsx` — including `Developer Registration Acceptance %` & `Tag Validity Expiring Soon` KPIs + Developer audit table!)** all run live with `vertical=broker_os`.
  - **Legacy / Superseded View (Unimported):** `BrokerBuyersView.tsx`.

---

### 3.4 Deals, Negotiations & Post-Booking Demand Collections (`deals` — `BrokerDealsView.tsx`, `BrokerPostBookingDrawer.tsx`, `BrokerCollectionsView.tsx`)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`RealEstateDeal`, `RealEstateDemand`, `RealEstateManagedAsset`, `RealEstateSubBroker`).

- **2 Top Sub-Tabs (`BrokerDealsView.tsx`, 561 lines):** `Pipeline` (Kanban board) & `Collections & Demands` (`BrokerCollectionsView.tsx`).
- **Pipeline Kanban Columns (`STAGES`):** `Qualified`, `Proposal`, `Negotiation`, `Token Received`, `Agreement Executed`, `Closed Won`, `Closed Lost`, with Advisor filter & Search (`Search deal or buyer...`).
- **Each Deal Card Shows:** Deal #, Buyer Name, Property/Unit, Agreement Value, `Gross Brokerage (X%)`, `Developer Protection: CP Tag Active`, **`Co-Broking Split Lock`** amber box (ratio + Partner Broker name if locked), Home Loan stage & Bank Name, External Sub-Broker name & `%` split, **RERA 10% Pre-BBA Cap Alert** (`>10%` paid before BBA executed), Token hold days countdown (`tokenExpiresAt`), Legal Vault progress (`verified/total`), and Compliance Guard override banner (`422 COMPLIANCE_BLOCKED` -> `Override & Advance`).
- **Card Actions:**
  1. **`Post-Booking` (`BrokerPostBookingDrawer.tsx`, 574 lines -> 4 Tabs):**
     - *Tab 1: `Home Loan & DSA`:* `Loan Pipeline Stage` (`Not Started`, `Docs Collected`, `Bank Logged In`, `Sanctioned`, `Legal & Tech Done`, `Disbursed`), `Bank / Housing Finance Co`, `DSA Partner Name`, `DSA Phone`, `Sanctioned Amount (INR)`, `Application Reference No` (`PATCH /api/real-estate/cp/deals/:id/post-booking`).
     - *Tab 2: `BBA & Registration`:* `Allotment Number`, `BBA Execution Status` (`Draft`, `Sent for Signature`, `Executed`), `Allotment Date`, `BBA Signed Date`, `Stamp Duty Amount (INR)`, `Sub-Registrar Index II / Reg No`, `Possession Stage` (`Pre-Handover`, `Snagging Scheduled`, `Snagging Cleared`, `Keys Handed Over`, `Converted to Managed Asset`).
     - *Tab 3: `Milestone Demands`:* Issue/collect milestone demands directly linked to this deal (`POST /api/real-estate/cp/demands`, `PUT /api/real-estate/cp/demands/:id/record-payment`).
     - *Tab 4: `Sub-Broker Split`:* Link attributed `RealEstateSubBroker` (`Direct House Closing` or directory selection + custom `Sub-Broker Split Share (%)`).
  2. **`Convert to Asset` (visible on `Agreement Executed` / `Closed Won`):** 1-click converts closed deal into a post-handover **Managed Asset** (`POST /api/real-estate/cp/managed-assets/from-deal/:dealId`)!
  3. **`Split Lock`:** Opens Tahoe Split Inspector (`split_lock` -> `SHA256-CB-*` lock).
  4. **Expenses / Mark Closed Lost:** Opens Deal Expense inspector or releases locked unit (`PUT /api/real-estate/deals/:id`).
- **`Collections & Demands` (`BrokerCollectionsView.tsx`, 533 lines):**
  - Filter by status (`Issued`, `Partially Paid`, `Overdue`, `Paid`), search (`Buyer, project or demand no...`), **`+ Issue Demand`** (`5% Under Construction`, `1% Affordable`, `0% Ready OC Exempt`), **`Record Receipt`** (`RTGS / NEFT`, `Cheque`, `Bank Loan Disbursement`, `UPI / IMPS` + `UTR`), **`Remind`** WhatsApp dispatch (`PATCH /api/real-estate/cp/demands/:id/remind`), Delete (`<th>`: `Demand | Buyer & Unit | Milestone | Due / Paid | Status | Actions`).

---

### 3.5 Site Visits, Viewing Tours & Gate OTP Proof (`site_visits` — `RealEstateSiteVisitsView.tsx` [`vertical="broker_os"`], `SiteVisitPipoAssistant.tsx`)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`RealEstateSiteVisit` + `RealEstateLead` attribution lock).

- Identical responsive visit engine scoped cleanly to `vertical=broker_os`:
  - Status tabs (`All`, `Scheduled`, `In Progress`, `Visited`, `Cancelled`, `No Show`), chauffeur/escort pickup logistics, **`4-Digit Check-In OTP` verification (`POST /api/real-estate/site-visits/:id/verify-otp`)** used by Channel Partners to lock developer gate-entry proof against their agency!
  - Post-visit completion modal (`Thank You and Review Link`, `Schedule Follow-Up / 2nd Visit` `+1 Week` / `+2 Weeks` / `+1 Month`, star rating `1–5`, feedback notes, editable WhatsApp dispatch), plus embedded `SiteVisitPipoAssistant.tsx` AI voice/text scheduler.

---

### 3.6 Payouts, Sub-Broker Network, 194H TDS & Tally Prime XML (`commissions` — `BrokerCommissionsView.tsx`, `BrokerSubBrokersView.tsx`)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`RealEstateCommission`, `RealEstateSubBroker`, `realEstateRouter.ts` `/calculate-commission` & `/broker/export-tally`).

- **Top Segmented Tabs:** `Brokerage & Tranches` | `Sub-Broker Network`.
- **`Brokerage & Tranches` (`BrokerCommissionsView.tsx`, 351 lines):**
  - **KPI Strip (4 Cards):** `Gross Brokerage` (invoiced across developer deals), `Due Tranches` (linked to ATS & disbursements), `TDS Section 194H (5%)` (`Form 26AS Reconciled`), `True Net Profit` (`After sub-agent splits & expenses`).
  - **Tally Export CTA:** `Export Tally XML` opens `BrokerInspectorPanels` `tally` inspector (`POST /api/real-estate/broker/export-tally`).
  - **Developer Milestone Receivables & Profit Ledger Cards:** Displays Deal #, Buyer, Project, Tranches array (`ATS`, `Disbursement`, `Possession`), **18% GST** & **5% Section 194H TDS**, external Sub-Broker waterfall (`tdsDeducted = Math.round(grossShare * 0.05)`, `netPayable = grossShare - tdsDeducted`), logged Deal Expenses, and `trueNetProfit`.
- **Backend Split Waterfall Engine (`POST /api/real-estate/calculate-commission`):**
  - `grossCommission = round(dealValue * grossCommissionPct / 100)`
  - `agentPayoutBeforeTax = round(grossCommission * agentSharePct / 100)`
  - `tdsDeduction = round(agentPayoutBeforeTax * tdsPct / 100)` (default `5%` Sec 194H)
  - `agentNetPayout = agentPayoutBeforeTax - tdsDeduction`
  - `teamLeadOverride = round(grossCommission * teamLeadOverridePct / 100)`
  - `brokerageRetention = max(0, grossCommission - agentPayoutBeforeTax - teamLeadOverride)`.
- **`Sub-Broker Network` (`BrokerSubBrokersView.tsx`, 410 lines):**
  - **Table Columns (`<th>`):** `Sub-Broker Agency` | `RERA & KYC` (`Verified`, `Pending Review`, `Suspended`) | `Default Split` | `Attributed Deals` | `Net Payable` | `Actions` (Edit, Delete).
  - **Modal Inputs (`GET/POST/PATCH/DELETE /api/real-estate/cp/sub-brokers`):** `Agency Name`, `Contact Person`, `Phone`, `RERA Number`, `Default Commission Split (%)`, `KYC Status`.

---

### 3.7 Assets, Handover Snagging & 11-Month Leases (`rental_mgmt` — `BrokerRentalsView.tsx`, `BrokerManagedAssetsView.tsx`, `BrokerSnaggingView.tsx`)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`RealEstateManagedAsset`, `RealEstateSnag`, `RealEstateLease`).

- **3 Sub-Tabs in `BrokerRentalsView.tsx` (1,031 lines):**
  1. **`Portfolio & Keys` (`BrokerManagedAssetsView.tsx`, 1,191 lines):**
     - NRI & Domestic Investor post-handover asset management (`All Mandates` filter, Search by owner/unit/code, `+ Add Asset`).
     - **Add Asset Form (`POST /api/real-estate/cp/managed-assets`):** `Property Title *`, `Unit / Flat No *`, `Management Fee (%)`, `Owner Name *`, `Owner WhatsApp *`, `Owner Profile` (`NRI Investor`, `Domestic Investor`, `End-User`), `Initial Status` (`Handover In Progress`, `Ready to Occupy`, `Managed Leasing`, `Resale Watch`).
     - **Asset Detail 4 Tabs (`Keys`, `Rent`, `Tickets`, `Exit`):**
       - *`Keys`:* `Keys Held`, `Access Cards`, `Parking Stickers`, `Vault / Locker Slot` (`e.g. Drawer B-4`), `Mandate Lifecycle`, `Society NOC & Conveyance` (`Not Applicable`, `Pending Developer NOC`, `Society Formed`, `Share Certificate Issued`).
       - *`Rent`:* Monthly ledger table (`<th>`: `Month | Collected | Mgmt Fee | Net Owner Payout | Status`) + log entry (`POST .../rent-ledger`: `Month (YYYY-MM)`, `Rent Due`, `Society Maint.`, `Collected`).
       - *`Tickets`:* Maintenance & snag tickets (`POST/PATCH .../tickets`: `Issue Summary`, `Category` [`Plumbing`, `Electrical`, `AC & Appliances`, `Painting & Civil`, `Society & Common Area`], `Est. Cost`).
       - *`Exit`:* `Target Exit Price (INR)` + checkbox `Secondary Resale Exclusivity Signed`.
  2. **`Handover Snags` (`BrokerSnaggingView.tsx`, 559 lines):**
     - Pre-possession defect inspection table (`<th>`: `Unit & Issue | Severity & Trade | Contractor | Status | Actions`).
     - Filters (`All Severities`, trade category, search) & Create/Update modal (`Project Name`, `Unit Number *`, `Snag Description *`, `Category`, `Severity` [`Critical`, `Major`, `Minor`], `Tower`, `Assigned Contractor`) backed by `/api/real-estate/cp/snags*`.
  3. **`11-Month Leases` (`BrokerRentalsView.tsx`):**
     - Filter chips (`All Leases`, `Due in 45d`), **Table (`<th>`):** `Property & Lease` (`leaseNumber`) | `Tenant & Owner` | `Monthly Rent` | `Expiry Date` | `Status` (`Active`, `Expiring Soon`, `Expired`, `Terminated`) | `Actions` (Renew Escalator, Edit, Delete).
     - **Right Split Renewal Escalation Calculator (`BrokerSplitInspector`):** Preset buttons (`+5%`, `+7%`, `+10%`, `+12%`), live computes `Current Rent`, `Proposed Rent`, `Annual Owner Gain`, `Est. Renewal Brokerage (1 mo)`, editable **WhatsApp Renewal Draft**, **`Apply +X% & Extend 11 Months`** (`PUT /api/real-estate/leases/:id`), and **`Send WhatsApp Renewal Notice`** (`POST /api/real-estate/whatsapp/send`).

---

### 3.8 Property Portals, XML Feeds & Webhooks (`marketing` — `BrokerMarketingView.tsx`, `BrokerPortalsConnectDrawer.tsx`, `portalIntegrationRouter.ts`)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`RealEstateSettings.portalIntegrations`, `RealEstateProperty`, `RealEstateLead` ingestion).
> [!NOTE]
> **Exact Supported Portal Channels Audit:** Live backend router `portalIntegrationRouter.ts` strictly accepts **3 portals**: `99acres`, `magicbricks`, `housing` (`XML Feeds` generate for `99acres`, `magicbricks`, `all`; inbound webhooks accept `99acres`, `magicbricks`, `housing` via secret token!). Dubai portals (`Bayut`, `PropertyFinder`, `Dubizzle`) or `NoBroker` do NOT have live XML/webhook handlers in `portalIntegrationRouter.ts`.

- **Top Filter & Action Bar (`BrokerMarketingView.tsx`, 620 lines):**
  - Filter tabs (`All Listings`, `99acres`, `MagicBricks`), Search (`Search listings, localities, codes`), **`Connect Portals`** drawer button, **`Sync Portals`** (`POST /api/real-estate/cp/portals/sync`), **`Test Webhook`** (`POST /api/real-estate/cp/portals/test-webhook` simulating an inbound portal buyer lead & verifying deduplication), **`Export CSV`** (`GET /api/real-estate/cp/portals/export.csv?portal=...`), and per-listing **`Generate Flyer`** (`openInspector('brochure')`) or **`Toggle Syndication`** (`PUT /api/real-estate/properties/:id`).
- **`BrokerPortalsConnectDrawer.tsx` (685 lines — 3 Sub-Tabs: `API Keys`, `Webhooks & XML`, `Setup Guide`):**
  - Configures Account ID/API Key/Username (`GET/PUT /api/real-estate/cp/portals/config` with `rotateTokens: true` option), shows status badges (`Paused`, `Synced`, `Attention`, `Key Saved`, `Awaiting Key`), and reveals tokenized copyable URLs:
    - Webhooks: `POST /api/real-estate/portals/webhook/{99acres|magicbricks|housing}?token=...`
    - Outbound XML Feeds: `GET /api/real-estate/portals/feed/{99acres|magicbricks|all}.xml?token=...`.

---

### 3.9 Documents, Legal Due-Diligence, 10-Point Audit & ROI (`deal_room` — `BrokerLegalRoomView.tsx`, `RealEstateComplianceDrawer.tsx`)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`RealEstateDeal`, `RealEstateProperty`, `RealEstateSettings`).

- **Selector Ribbon:** Switch target between `Active Deals` & `Listings` (`properties`), plus Compliance & Tax Drawer button (`RealEstateComplianceDrawer`).
- **3 Sub-Tabs:**
  1. **`Legal Documents Vault`:** Asset Document Profile Switcher (`Primary Developer (RERA/CC/OC)`, `Resale Direct (Sale Deed/EC)`, `Plot / Land (Title/7-12/Khatauni)`, `Commercial (OC/Fire NOC/EC)`, `Rental (Leave & License)`). Table (`<th>`): `Document` | `Rule` (`Required` / `Optional`) | `Status` (`Pending`, `Verified`, `Issue Flagged`, `Not Applicable`) | `Reference #` + Document URL -> saves via `PATCH /api/real-estate/deals/:id/compliance` or `PATCH /api/real-estate/properties/:id/legal-docs`.
  2. **`10-Point Buying Checklist`:** Saves signed-off status + inspection notes across all 10 standardized Indian real estate advisory items:
     - `1. Location Past, Present, Future, Water Supply & Drainage Verified`
     - `2. Agreement Value, Circle Rate Floor & All-In Tax Transparency Verified`
     - `3. Usable RERA Carpet Area Verified vs Super Built-Up Claim`
     - `4. Developer Past Delivery Track Record & Ongoing Projects Audited`
     - `5. State RERA Portal Registration & 70/30 Escrow Status Verified`
     - `6. Title Deed, Chain of Title, Sale Deed, EC, Mutation, Khatauni / 7/12 & Tax Clear`
     - `7. Layout Sanction, CC, OC & Bank / Society NOCs Verified`
     - `8. Structural Quality, Waterproofing, Electrical & Plumbing Snag Audit`
     - `9. Possession Timeline, Advance Maintenance Corpus & Society Handover Clarified`
     - `10. 5 / 10 / 20-Year Exit Liquidity, Rental Yield & Resale ROI Assessed`.
  3. **`Yield & Exit ROI Estimator`:** Calls `POST /api/real-estate/calculate-cost-sheet` on Indian acquisition inputs (carpet sq.ft, price INR, circle rate/sq.ft, OC GST exempt toggle) + Residential vs Commercial Yield comparison (`5 / 10 / 20`-Year Exit horizons using `residentialRentalYieldPct`, `commercialRentalYieldPct`, `defaultAnnualAppreciationPct`).

---

### 3.10 Floor Plan & VastuFlow Studio (`vastu_analyse` -> `/broker/vastu` — `web/src/features/vastuflow/*`)
> **Wiring Status:** `[HYBRID API + LOCAL STUDIO STATE]` — Synchronizes directly with Channel Partner `RealEstateProperty` inventory (`GET /api/real-estate/vastu/targets?vertical=broker_os`, `POST /api/real-estate/vastu/sync`).

- **Portfolio Target Picker:** Loads brokerage `RealEstateProperty` titles + BHK + area + `vastu.complianceScore` + public link `/p/property/:propertyCode`.
- **Full 5-Step Vastu Geometry Pipeline (`StepBar.tsx`):** `Upload Plan` (PNG/JPG or PDF multi-page rasterizer via `pdf-to-image.ts`, OR interactive CAD `MapBuilder.tsx` wall/door/furniture studio) → `Orient` (0–360° North alignment) → `Scale` (Feet/Meters) → `Outline Flat` (Polygon + Brahmasthan centroid) → `Results`.
- **Interactive Overlays & Analysis (`CanvasArea.tsx`, `ToolPanel.tsx`, `PlacementPanel.tsx`, `AnalysisPanel.tsx`):** 16-Zone `ShaktiChakra.tsx`, 45-Devta `DevtasLayer.tsx`, NE-SW `MarmaLayer.tsx`, `AreaAnalysisModal.tsx` directional balance chart, 4-Pillar harmony scoring (`Wealth & Prosperity`, `Health & Vitality`, `Stability & Family Peace`, `Children & Growth`), `ProjectInfoModal.tsx`, JSON export (`export-json.ts`), and Branded PDF Report (`pdf-export.ts`). Syncing writes `vastu` score, entrance facing, remedies, & optional AI summary back to `RealEstateProperty`!

---

### 3.11 Public Micro-Listing & Folder Showcase Portal (`/p/[...slug]` — NO AUTH REQUIRED)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`publicDirectoryRouter`, `realEstateRouter`).

- **Public Shared Folder (`/p/<shareSlug>`, `PublicDirectoryView.tsx`):** Search, status filter, price sort, subfolder tree traversal, respects hide toggles (`hideSoldRented`, `hideHeldBooked`, `hidePrice`, `hideCostSheet`, `hideLegalDocs`, `hideContact`), captures buyer inquiries (`POST /api/real-estate/public/folders/:slugOrToken/inquire`).
- **Public Property / Unit Micro-Site (`PublicMicroListingView.tsx` -> `GET /api/real-estate/public/properties/:idOrCode` or `/public/units/:unitIdOrSlug`):**
  - Displays Channel Partner advisor card (`Presented by <agentName>`), sticky nav (`Gallery`, `Floor Plan`, `Specs`, `Compare`, `Calculators`, `Location`, `Other Listings`), `PublicMediaGallery` (Photos, Video, 360° Tour), `PublicSpecBreakdownTable` (Room schedule `Space | Dimensions | Flooring | Fittings` + Specifications), `PublicUnitComparison`, `PublicFinancialCalculators` (`Loan EMI`, `All-Inclusive Cost`, `Lease Yield`), `PublicMapLandmarks`, and Request Site Visit time-slot capture (`POST .../inquire`) with `PublicAnimatedCheckmark`.


---

## Part 4 — Shared Platform Modules & Settings in Channel Partner OS Context

### 4.1 Settings, Firm Governance, Compliance & Audit (`UserProfileModal.tsx`, `RealEstateComplianceDrawer.tsx`, `UpgradePlanModal.tsx`, `SystemLogsModal.tsx`)

#### A. `UserProfileModal.tsx` (3,911 lines — `PersonalProfileModal` & `SettingsModal`)
> [!IMPORTANT]
> **Exact Backend Persistence Split Inside `UserProfileModal.tsx`:**
> Only **4 of the 8 functional sections** persist to MongoDB via Express APIs; the remaining sections manipulate React/AuthContext state or display hardcoded static data!

1. **`Personal Profile` (`SectionPersonalProfile`) — `[LIVE MONGODB + EXPRESS API]` (`GET/PUT /api/agents/me`):**
   - Full Name, Email, Phone, Role/Title (`Principal Channel Partner & Managing Director`), Presence Status (`Online`, `In Field / On Site Visit` [`inclinic`], `Away`, `Offline`), Personal Preferences persisted to `User` document.
2. **`Roles & Permissions` (`SectionRolesPermissions`) — `[FRONTEND STATE / REACT CONTEXT ONLY]`:**
   - Displays & creates/edits Channel Partner roles (`Principal Broker & Owner`, `Territory Sales Director`, `Senior Property Consultant`, or custom roles) and toggles the **13 Channel Partner permission modules**, Role Scope (`Organisation`, `Branch`, `Custom`), Data Visibility (`All Branches`, `Assigned Branch Only`), and Staff Invitation form (`Name`, `Email`, `Phone`, `Role`, `Branch`, `Responsibilities`).
   - **Audit Finding:** Does **NOT** call `/api/roles` (`rolesRouter.ts` exists on backend, but `SectionRolesPermissions` only updates client state / alerts!).
3. **`Organization & Branches` (`SectionClinicOrganisation`) — `[FRONTEND STATE / REACT CONTEXT ONLY]`:**
   - Displays Channel Partner branch topology (`CP-BOM` Mumbai HQ & `CP-DXB` Dubai) and branch setup wizard (`Branch Name`, `Short Label`, `GSTIN`, `PAN`, `RERA/DLD Reg No`, `Address`, `City`, `PIN`, `Phone`, `Email`).
   - **Audit Finding:** Placeholders & labels still contain hardcoded healthcare copy (`"New Clinic Location Setup"`, `"e.g. ABC Clinic Trivandrum"`, `"branch@dentobees.com"`, `"Dr. Aryan Mehta"`), and branch mutations are stored only in frontend React state.
4. **`Integrations & Cloud API` (`SectionIntegrations`) — `[FRONTEND STATE / STATIC REGISTRY DISPLAY]`:**
   - Displays Meta Cloud API WABA credentials, Webhook Listener URL (`https://api.tharo.tech/api/webhook`), and static `API_REGISTRY_ITEMS` table (still containing `"Kernel OS Dental Router"` `/api/dental/*` string).
5. **`Billing & Subscription` (`SectionBillingSubscription` + `UpgradePlanModal.tsx`) — `[FRONTEND STATE / LOCAL SIMULATION]`:**
   - Shows plan tier (`BASIC`/`PRO`/`ULTRA`/`ENTERPRISE`), branch limits, prepaid credit bars, and `UpgradePlanModal` (18% GST + Razorpay UPI Autopay labels) with no live billing charge webhook attached.
6. **`Security & Privacy` (`SectionSecurityPrivacy`) — `[FRONTEND STATE / STATIC MOCK ARRAY]`:**
   - 2FA switch and Active Login Sessions populated from static `ACTIVE_SESSIONS` array.
7. **`AI Receptionist & Auto-Reply` (`SectionAIReceptionist`) — `[LIVE MONGODB + EXPRESS API]` (`GET/PUT /api/tenants/:slug/settings`):**
   - AI toggle, Provider (`Groq (Llama 3.3 70B)`, `OpenAI`, `Custom Endpoint`), System Prompt, FAQ Knowledge Base (property highlights & commission/viewing FAQs), Human Takeover Mute Duration (`15` / `30` / `45` / `60` / `120` min), After-Hours Auto-Responder.
8. **`Payments, UPI & GST Invoicing` (`SectionPaymentsGst`) — `[LIVE MONGODB + EXPRESS API]` (`GET/PUT /api/tenants/:slug/settings`):**
   - Direct UPI VPA, Business Name, Razorpay Key/Secret/Webhook, GSTIN, GST Slab (`0%`, `5%`, `12%`, `18%`), Invoice Prefix (`TH-INV`), Receipt Footer.
9. **`Operating Hours & Capacity` (`SectionOperatingHours`) — `[LIVE MONGODB + EXPRESS API]` (`GET/PUT /api/tenants/:slug/settings`):**
   - Timezone (`Asia/Kolkata (IST)`, `Asia/Dubai (GST)`, `UTC`), Viewing Slot Duration (`45 minutes` default), Daily Operating Hours (`Sun`–`Sat`), Weekly Closed Days, and Holidays (read by `brokerDashboardGreeting.ts`!).

#### B. `RealEstateComplianceDrawer.tsx` (1,172 lines — `[LIVE MONGODB + EXPRESS API]` via `GET/PUT /api/real-estate/settings`, emits `tharo:re-settings-updated`)
Shared governance drawer invoked via `tharo:open-re-compliance-settings` across **5 Tabs**:
1. **`State Tax & Circle Rate`:** Active Indian State Preset (`MH`, `KA`, `DL`, `HR`, `UP`, `GJ`, `TN`, `KL`), Stamp Duty %, Female Buyer Rebate %, Registration % & Cap (₹), Under-Construction `5%` / Affordable `1%` / Commercial `12%` / OC Ready `0%` GST rules, Circle Rate / SqFt Floor & `applyCircleRateFloor` guard.
2. **`Legal Checklists`:** Customize required document checks per asset class (`Primary Developer`, `Resale Direct`, `Plot / Land`, `Commercial`, `Rental`) surfaced inside `BrokerLegalRoomView.tsx`.
3. **`Token & RERA Cap`:** `preBbaBookingCapPct` (`10%`), `tokenValidityDays` (`30`), `enforcementMode` (`warn` vs `strict` — triggers `422 COMPLIANCE_BLOCKED` on deal stage advance unless `Override & Advance` confirmed).
4. **`Parking & Asset Types`:** Indian Parking Inventory valuation (`Stilt`, `Covered`, etc.), Enabled Unit Configs, and Investment Yield Benchmarks (`residentialRentalYieldPct`, `commercialRentalYieldPct`, `defaultAnnualAppreciationPct`) backing the ROI Estimator.
5. **`Share & Privacy`:** Global defaults for public `/p/[...slug]` links (`Hide sold/rented`, `Hide held/booked`, `Hide exact pricing`, `Hide cost sheet`, `Hide legal papers & RERA`, `Hide owner & direct builder contact numbers`).

#### C. `SystemLogsModal.tsx` (1,058 lines — `[LIVE MONGODB + EXPRESS API]` via `/api/admin/logs*`)
- Displays isolated **`Channel Partner OS · Audit & System Logs`** (`vertical: 'broker_os'`) tracking CP lead tags, SHA-256 co-broking split locks (`CO_BROKING_SPLIT_LOCKED`), portal webhook ingestions, nudges (`BROKER_NUDGE_SENT`), with Friendly Client Resolution Checklists and notes.

---

### 4.2 WhatsApp Chats CRM (`ChatsView.tsx`, `CustomerDrawer.tsx`, `verticalWhatsAppPresets.ts`)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`Customer`, `Message`, `MetaTemplate`, `Snippet`) — sends live Meta Cloud API / simulated webhook messages via `/api/messages/send` & `/api/customers/*`.

- **Channel Partner Vertical Profile (`verticalWhatsAppPresets.ts` -> `broker_os`):**
  - Headings & Labels: `Select a Buyer or Owner Thread`, Staff Role: `Mandate Advisor` (`Vikram Khanna`), LTV Label: `Target Deal Budget` (`₹3.75 Cr`), Private Note Hint: `Private brokerage note (visible to advisors only)`, Default Org: `Tharo Advisory & mandates`.
  - **Template Test Presets (`4`):** `Property Viewing` (`Rhea Kapoor`, `Tomorrow at 5:00 PM`, `Bandra West Sea Breeze Apt`, `Vikram Khanna`), `Mandate Token` (`Karan Malhotra`, `₹5,00,000`, `MND-882`, `Transaction Desk`), `Shortlist Drop` (`Pooja Hegde`, `3 Matched Worli Listings`), `Deal Room OTP` (`318502`, `10 minutes`).
  - **Preview Samples (`3`):** `Rhea Kapoor`, `Karan Malhotra`, `Aditi Rao`.
- **3-Pane Workspace (`ChatsView.tsx`, 2,450 lines):**
  1. **Left Thread List:** Search buyer/owner, filter pills (`All`, `Urgent`, `SLA`, `Resolved`, Label filter `/api/customers/tags`), CSV Export (`/api/customers/export/csv`).
  2. **Center Live Chat:** Header controls (`Assign`, `Resolve`, `Resume Bot`, `Block`, `CallCustomerModal.tsx`, `EditProfileModal.tsx`, `Clear Chat`); **24-Hour Window Guard** switching composer to Approved Template selector (`/api/tenants/:slug/templates?status=APPROVED`); **Slash Snippets** (`SnippetsModal.tsx`), **Interactive Quick Buttons** (`QuickButtonsModal.tsx`), **PDF Flyer / Cost Sheet Upload** (`PdfModal.tsx` -> `/api/customers/:id/send-pdf`), **Private Internal Broker Notes** (`/api/customers/:id/notes`), **Emoji Reactions** (`Like`, `Love`, `Laugh`, `Surprised`, `Sad`, `Thanks`), **Forward** (`ForwardMessageModal.tsx`), Delete (`ConfirmActionModal.tsx`).
  3. **Right Customer Dossier (`CustomerDrawer.tsx`, 870 lines):** Labels, Status (`open`, `awaiting_reply`, `resolved`, `expired`), **Call Logs** (`GET /api/telephony/calls`) + WhatsApp Call Invite (`/api/telephony/whatsapp/send-call-invite`), **Workflow Enrollment & Run History** (`/api/workflows/:id/enroll`, `/api/workflows/runs/customer/:id`), **Broadcast History** (`/api/campaigns/customer/:id/history`), **Razorpay Token Link** (`POST /api/payments/razorpay/create-link`), **Meta CAPI Event** (`POST /api/meta-ads/capi/event`).

---

### 4.3 WhatsApp Templates Studio (`TemplatesView.tsx`, `CreateTemplateModal.tsx`, `DispatchTemplateModal.tsx`)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`MetaTemplate` model + `/api/tenants/:slug/templates*`).

- Filters: Category (`All`, `Utility`, `Marketing`, `Auth & OTP`), Status (`APPROVED`, `PENDING`, `REJECTED`, `PAUSED`), Language (`en`, `hi`, `gu`, `es`), **`Sync Meta Templates`**, **`Install Pack Library`**, **`+ Create Template`** (`CreateTemplateModal.tsx`: `Identifier`, `Display Title`, `Category`, `Language`, `Header Media`, `Body 0/1024`, `Footer 0/60`, `Interactive Buttons`), Live `WhatsAppThreadPreview.tsx` populated from `broker_os` presets, and **`DispatchTemplateModal.tsx`** (`POST /api/messages/send`).

---

### 4.4 Broadcast Campaigns (`BroadcastView.tsx`, 1,953 lines)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`BroadcastCampaign`, `ScheduledMessage` via `/api/campaigns*`).

- **Channel Partner Preset Playbooks (`verticalWhatsAppPresets.ts` -> `broker_os`):** `Off-Market Resale Drop` (`buyer`, `hnwi`), `Lease Renewal Check-In` (`tenant`, `lease-due`), `Dormant Buyers (30d+)` (`active-buyer`, `inactiveDays: '30'`), `Weekend Guided Tour` (`viewing-due`).
- **Composer & History Views:** Campaign list (`All | Running | Scheduled | Completed`, `<th>`: `Campaign | Template | Status | Delivery | Reads | Spend | Date | Actions`), Per-Campaign Audit Drawer (`Phone | Time`), Audience Preview (`POST /api/campaigns/preview-audience`) with Real Estate Inventory & Budget filters (`3BHK Luxury`, `Penthouse`, `Commercial Lease`, `1Cr-3Cr`, `3Cr+`), and Anti-Ban Pacing (`40`, `80`, `120` msg/sec).

---

### 4.5 Automation Studio (`AutomationView.tsx`, `AutomationTypes.ts`, `WorkflowCanvas.tsx`, `NodeInspectorPanel.tsx`, `WorkflowsLibraryDrawer.tsx`, `WorkflowSimulatorModal.tsx`, `WorkflowRunLogsDrawer.tsx`, `AutomationValidator.ts`, `NodeIconBadge.tsx`)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` (`Workflow`, `WorkflowRun`, `ScheduledMessage` via `/api/workflows*` & `workflowEngine.ts`).
> [!WARNING]
> **Channel Partner Trigger Gap Audit:** Same shared palette across OSes — `PALETTE_NODES` exposes `12` triggers (`7` generic + `5` dental-specific: `appointment_booked`, `appointment_noshow`, `appointment_completed`, `low_stock`, `claim_overdue`), **ZERO** broker-specific triggers (e.g., no `portal_lead_ingested`, `cp_tag_expiring_7d`, `lease_expiring_45d`, `split_lock_requested`, `builder_tranche_overdue`), and only `1` Real Estate starter (`starter_re_site_visit`) out of 17 starter workflows.

---

### 4.6 Connectors & Integrations (`ConnectorsView.tsx`, 1,712 lines)
> **Wiring Status:** `[LIVE MONGODB + EXPRESS API]` config + `[HYBRID LIVE SDK / DETERMINISTIC FALLBACK]` on gateways & calling.

- **Tabs:** `All Pipes` | `Payments & Gateways` | `Marketing & CAPI` | `Telephony & Voice`.
- Configures **Razorpay** (`/api/payments/razorpay/create-link`), **Stripe Global** (AED/USD/INR `/api/payments/stripe/create-link`), **Direct NPCI UPI 0% Fee** (`/api/payments/upi/create-qr`), **Meta Ads & Conversions API (CAPI)** (`/api/meta-ads/capi/event`: `Lead`, `QualifiedLead`, `Purchase`, `Schedule`), and **Twilio VoIP + WhatsApp Calling** (`/api/telephony/*`, live recording & Whisper-style AI call summary pipeline).

---

### 4.7 Right Rail Utility Panels (`CalendarView.tsx`, `ContactsView.tsx`, `SuggestionsView.tsx`, `SimulatorView.tsx`)
1. **`CalendarView.tsx` (`[LIVE MONGODB + EXPRESS API]` via `/api/tenants/:slug/slots`):** Slot grid + quick reserve modal (`Customer Name`, `Phone` using shared `SlotReservation`).
2. **`ContactsView.tsx` (`[LIVE MONGODB + EXPRESS API]` via `/api/customers/contacts-query`):** Full customer table (`<th>`: `[Select] | Contact | Phone | Labels | 24h Window | Last Active | Action`), 24h window & inactivity filters, bulk tags/status/workflow enrollment/CSV export.
3. **`SuggestionsView.tsx` + `NextStepPopup.tsx` + `useSuggestionsEngine.ts` (`[FRONTEND STATE]`):** Onboarding checklist & operational playbooks (`Recommended | Done | Dismissed`).
4. **`SimulatorView.tsx` (`[LIVE EXPRESS DEV SIMULATION]` via `/api/dev/simulate-inbound`, `/api/dev/trigger-cron`):** Inbound WhatsApp simulator, interactive button reply trigger, and cron inactivity sweep runner.

---

## Part 5 — Complete Backend Reference & Master Reality-Audit Summary

### 5.1 Mongoose Data Models (`kernel-os/src/models/real_estate/*` & `core/*`)

| Model | Purpose in Channel Partner OS | Key Indexed Fields & Subdocs |
|---|---|---|
| **`RealEstateMandate`** | Builder exclusive/sole-selling agency mandates | `tenantId`, `projectName`, `developerName`, `mandateScope` (`Sole Selling`/`Exclusive Post-OC`/`Co-Mandate`/`Managed Leasing Desk`), `commissionSlabPct`, `targetUnits`, `city`, `location`, `reraNumber` |
| **`RealEstateDirectory`** | Finder folder hierarchy (`scope="broker"`) | `tenantId`, `scope`, `parentId`, `kind`, `projectId`, `name`, `slug`, `shareSlug`, `isPublicHidden`, `sharePolicy` |
| **`RealEstateUnit`** | Mandated primary builder tower units | `tenantId`, `projectId`, `folderId`, `unitNumber`, `slug`, `tower`, `floor`, `unitType`, `carpetAreaSqFt`, `facing`, `baseRatePerSqFt`, `totalAgreementValue`, `status`, `holdExpiresAt`, `vastu`, `assets` |
| **`RealEstateProperty`** | Resale, rental, commercial & agricultural listings | `tenantId`, `propertyCode`, `title`, `segment` (`Resale Direct`/`Primary Developer`/`Rental`/`Co-Broking Network`), `intent` (`Sale`/`Rent`/`New Launch`), `propertyType`, `city`, `locality`, `price`, `currency`, `bedrooms`, `areaSqFt`, `landAreaValue`, `areaUnit`, `surveyNumber`, `naStatus`, `legalDocuments[]`, `tenPointChecklist[]`, `portalSync` (`ninetyNineAcres`, `magicBricks`, `housing`), `vastu`, `isPublicHidden`, `assets` |
| **`RealEstateLead`** | Buyer/Tenant CRM & 60/90-day CP registrations | `tenantId`, `vertical` (`broker_os`), `recordType` (`database`/`lead`), `inContacts`, `name`, `phone`, `source`, `batchKey`, `interestedProject`, `budgetMin`, `budgetMax`, `temperature`, `stage`, `slaStatus`, `assignedAgentId`/`Name`, `callCount`, `developerRegistrations[]` (`registrationCode`, `developerName`, `projectName`, `expiresAt`, `validityDays`, `status`), `activities[]` |
| **`RealEstateDeal`** | Sales/lease deals, tokens, co-broking split locks & post-booking | `tenantId`, `vertical`, `dealNumber`, `dealType`, `clientName`, `propertyOrUnitTitle`, `stage`, `dealValue`, `totalPaid`, `tokenAmount`, `tokenExpiresAt`, `bbaStatus`, `coBroker` (`isCoBrokered`, `partnerBrokerName`, `partnerReraId`, `splitRatio`, `agreementHash`, `splitLockedAt`), `homeLoan` (`stage`, `bankName`, `dsaName`, `sanctionedAmount`, `applicationRef`), `subBrokerId`, `subBrokerName`, `subBrokerSplitPct`, `legalChecklist[]`, `tenPointChecklist[]`, `managedAssetId` |
| **`RealEstateCommission`** | Builder brokerage receivables, 18% GST, 5% Sec 194H TDS & deal expenses | `tenantId`, `dealNumber`, `propertyTitle`, `developerName`, `clientName`, `dealValue`, `grossCommission`, `gstDetails`, `tdsDetails`, `tdsDeduction`, `brokerageRetention`, `tranches[]`, `expenses[]`, `netProfit`, `payoutStatus`, `currency` |
| **`RealEstateSubBroker`** | Downstream sub-broker partners | `tenantId`, `agencyName`, `contactPerson`, `phone`, `reraNumber`, `defaultSplitPct`, `kycStatus` (`Verified`/`Pending Review`/`Suspended`), `attributedDealsCount`, `totalPayable`, `tdsDeducted`, `netPayable` |
| **`RealEstateDemand`** | Client post-booking payment schedules & reminders | `tenantId`, `vertical: 'broker_os'`, `dealId`, `demandNumber`, `projectName`, `unitNumber`, `buyerName`, `milestoneDescription`, `baseAmount`, `gstAmount`, `totalDue`, `paidAmount`, `status`, `dueDate`, `payments[]`, `lastRemindedAt` |
| **`RealEstateManagedAsset`** | Post-handover NRI/HNI asset, key custody & rent ledger | `tenantId`, `dealId`, `assetCode`, `propertyTitle`, `unitNumber`, `ownerName`, `ownerWhatsapp`, `ownerProfile`, `mgmtFeePct`, `status`, `keysCustody` (`keysHeld`, `accessCards`, `parkingStickers`, `vaultSlot`, `societyNocStatus`), `rentLedger[]`, `tickets[]`, `targetExitPrice`, `resaleMandateSigned` |
| **`RealEstateSnag`** | Pre-possession snagging QA | `tenantId`, `vertical: 'broker_os'`, `projectName`, `unitNumber`, `tower`, `title`, `category`, `severity`, `status`, `assignedContractor` |
| **`RealEstateLease`** | 11-month Leave & License rentals & renewals | `tenantId`, `leaseNumber`, `propertyTitle`, `tenantName`, `tenantPhone`, `ownerName`, `monthlyRent`, `securityDeposit`, `billingCycle`, `leaseStartDate`, `leaseEndDate`, `status` |
| **`RealEstateSiteVisit`** | Guided tours, chauffeur & Gate OTP lock | `tenantId`, `vertical: 'broker_os'`, `clientName`, `clientPhone`, `projectName`, `scheduledAt`, `status`, `gateOtp`, `otpVerified`, `rating` |
| **`RealEstateSettings`** | India tax rules, checklists, compliance & portal keys | `tenantId`, `taxProfile`, `complianceRules`, `legalDocumentTemplates`, `parkingCatalog`, `enabledConfigs`, `investmentBenchmarks`, `defaultSharePrivacy`, `portalIntegrations` (`webhookSecret`, `feedToken`, `ninetyNineAcres`, `magicBricks`, `housing`) |
| **Additional Shared/RE Models** | Also present in MongoDB | `RealEstateProject`, `RealEstateMilestone`, `RealEstateChannelPartner`, `RealEstateCampaign`, `RealEstateSociety`, `Tenant`, `User`, `Customer`, `Message`, `MetaTemplate`, `Snippet`, `BroadcastCampaign`, `Workflow`, `WorkflowRun`, `ScheduledMessage`, `PipoAuditLog`, `SystemEventLog`, `CallRecord`, `SlotReservation` |

### 5.2 Complete Channel Partner OS Express Endpoint Catalog

- **Public Unauthenticated Routes (`/api/real-estate/*`):**
  - `GET /public/folders/:slugOrToken`, `POST /public/folders/:slugOrToken/inquire`
  - `GET /public/properties/:idOrCode`, `POST /public/properties/:idOrCode/inquire`
  - `GET /public/units/:unitIdOrSlug`, `POST /public/units/:unitIdOrSlug/inquire`
  - `GET /public/media/:filename`
  - `POST /portals/webhook/:portal` (`99acres`, `magicbricks`, `housing`; secret header/query auth)
  - `GET /portals/feed/:portal.xml` (`99acres`, `magicbricks`, `all`; token auth)
- **Authenticated Scoped Routes (`requireAuth` + `enforceTenantScope` under `/api/real-estate/*`):**
  - **Seeder & Cockpit:** `GET/POST /broker/seed-mock`, `GET /kpis`, `GET /telemetry`, `GET /broker/cockpit-summary`, `GET /intelligence/summary`, `POST /intelligence/nudge`
  - **Directories, Properties & Mandates (`channelPartnerWorkspaceRouter.ts` & `directoryRouter.ts`):** `GET/POST /directories`, `PATCH /directories/move`, `PATCH /directories/visibility`, `PATCH/DELETE /directories/:id`, `GET/POST/PUT/DELETE /properties/:id?`, `PATCH /properties/:id/legal-docs`, `GET/POST /cp/mandates`, `PATCH/DELETE /cp/mandates/:id`, `GET/POST /cp/mandates/:id/units`, `POST /cp/mandates/:id/units/bulk-generate`, `PATCH /cp/units/:unitId/status`, `POST /inventory/bulk-generate`, `PUT /inventory/:id/status`, `POST /calculate-cost-sheet`, `POST /media/upload`, `GET /vastu/targets`, `POST /vastu/sync`
  - **Inspector Tools (`realEstateRouter.ts`):** `POST /broker/parse-group-text`, `POST /broker/lock-split`, `POST /broker/export-tally`, `POST /broker/tag-developer-lead`, `POST /broker/add-deal-expense`
  - **Clients, Tagging & Telephony:** `GET /leads/staff`, `POST /leads/bulk-import`, `GET /leads/export`, `POST /leads/batch-{promote,assign,segment,demote,delete,add-to-contacts}`, `GET /leads/call-queue`, `GET /sales-analytics`, `GET /cp-registrations`, `POST /leads/:id/registrations`, `PATCH /leads/:id/registrations/:regCode`, `GET /leads/:id/dossier`, `POST /leads/:id/sync-chat`, `POST /leads/:id/followup-whatsapp`, `GET/POST/PUT/DELETE /leads/:id?`, `POST /leads/:id/activity`
  - **Deals, Post-Booking & Collections:** `GET/POST/PUT/DELETE /deals/:id?`, `POST /deals/:id/generate-allotment`, `POST /deals/:id/offer`, `PATCH /deals/:id/compliance`, `PATCH /cp/deals/:id/post-booking`, `GET/POST /cp/demands`, `PUT /cp/demands/:id/record-payment`, `PATCH /cp/demands/:id/remind`, `DELETE /cp/demands/:id`
  - **Site Visits:** `GET/POST/PUT/DELETE /site-visits/:id?`, `PATCH /site-visits/:id/status`, `POST /site-visits/:id/verify-otp`, `POST /whatsapp/send`
  - **Commissions & Sub-Brokers:** `GET/POST /commissions`, `POST /calculate-commission`, `PUT /commissions/:id/status`, `DELETE /commissions/:id`, `GET/POST /cp/sub-brokers`, `PATCH/DELETE /cp/sub-brokers/:id`
  - **Assets, Leases & Snagging:** `GET/POST /cp/managed-assets`, `PATCH/DELETE /cp/managed-assets/:id`, `POST /cp/managed-assets/from-deal/:dealId`, `POST /cp/managed-assets/:id/rent-ledger`, `POST /cp/managed-assets/:id/tickets`, `PATCH /cp/managed-assets/:id/tickets/:ticketId`, `GET/POST /cp/snags`, `PATCH/DELETE /cp/snags/:id`, `GET/POST/PUT/DELETE /leases/:id?`
  - **Portal Connections:** `GET/PUT /cp/portals/config`, `POST /cp/portals/sync`, `POST /cp/portals/test-webhook`, `GET /cp/portals/export.csv`
  - **Settings:** `GET/PUT /settings`
  - **Shared / Sibling Real Estate Router Endpoints (on shared `/api/real-estate` Express mount):** `GET/POST/PUT/DELETE /projects` (`/projects`, `/projects/:id`), `GET /units/:id/share-preview`, `GET/POST /societies`
- **Shared Core Platform Endpoints:** `/api/agents/*`, `/api/auth/*`, `/api/roles/*`, `/api/admin/*`, `/api/customers/*`, `/api/messages/send`, `/api/tenants/:slug/*`, `/api/campaigns/*`, `/api/workflows/*`, `/api/payments/*`, `/api/meta-ads/*`, `/api/telephony/*`, `/api/pipo/*`, `/api/pipo/site-visit/*`, `/api/dev/*`.

### 5.3 Master Window Events & `localStorage` Keys Reference
- **Custom Window Events:** `tharo:open-re-compliance-settings`, `tharo:re-settings-updated`, `tharo-broker-properties-widgets-change`, `tharo:auth_changed`, `tharo:branch_changed`, `broker-data-updated`, `tharo:realtime`, `tharo:metadata_updated`, `tharo:widget-drilldown`, `tharo:vertical_changed`, `tharo:studio_right_panel`, `tharo:automation_command`, `salon-data-updated` *(legacy PipoAIDrawer broadcast bug)*.
- **`localStorage` Keys:** `tharo_active_vertical`, `tharo_active_tab`, `tharo_broker_os_subtab`, `tharo_broker_properties_widgets_visible`, `tharo_broker_usage::<isolationKey>::<todayIso>`, `tharo_broker_phase_arrival::<isolationKey>::<todayIso>::<phase>`, `tharo_features_expanded`, `tharo_theme`, `tharo_pipo_threads`.

---

### 5.4 Master Reality-Audit & Competitive CRM Gap Summary (Benchmark vs PropSpace / Sell.Do / LeadSquared / RealPage)

> [!CAUTION]
> **Summary for External AI Auditors:** Channel Partner OS is the **most recently upgraded** Real Estate vertical (featuring Nov 27 Salon OS 1:1 Bento Cockpit parity, 5 non-blocking Tahoe split inspectors, developer mandate stacking, cryptographic co-broking & CP tagging hashes, Tally Prime XML accounting, NRI post-handover asset management, and 10-point Indian legal due diligence). However, **6 key gaps** exist as of **27 Nov 2026, 3:04 PM IST**:

1. **Global `PipoAIDrawer` / `pipoExecutor.ts` Disconnect:** Main `PipoAIDrawer` uses generic fallback prompts, hits the non-RE default path in `pipoExecutor.ts` (`'Dr. Sneha'` / `SlotReservation`), and emits `salon-data-updated`. Only `SiteVisitPipoAssistant` is deeply wired for Real Estate.
2. **CommandSearch (`⌘K`) Routing & Static Stub:** `CommandSearchModal.tsx` serves static `realEstateDataRecords` instead of querying `/api/real-estate/cp/mandates` or `/properties` AND routes inventory jumps to `developer_os` even when `broker_os` is active!
3. **`UserProfileModal` Half-Persisted Governance:** `Roles & Permissions` (13 modules), `Organization & Branches`, `Integrations` (shows `"Kernel OS Dental Router"` copy), `Billing`, and `Security` (`ACTIVE_SESSIONS` mock) do **not** call `/api/roles` or backend branch/billing APIs.
4. **Header Currency & Portal Channel Scope:** `Header.tsx` hardcodes `₹` (`INR`) on the Wallet pill regardless of Dubai `CP-DXB` (`AED`) branch; `portalIntegrationRouter.ts` supports live webhooks/feeds ONLY for Indian portals (`99acres`, `magicbricks`, `housing`), lacking live Dubai UAE portal APIs (`Bayut`, `PropertyFinder`, `Dubizzle`).
5. **Automation Domain Trigger Gap:** `AutomationTypes.ts` contains dental triggers and 0 Channel Partner domain triggers (`portal_lead_ingested`, `cp_tag_expiring`, `lease_expiring_45d`, `builder_tranche_overdue`).
6. **Legacy Orphaned Views & Market CRM Feature Opportunities:** `BrokerBuyersView.tsx`, `BrokerInventoryView.tsx`, and `BrokerDirectoryView.tsx` are orphaned dead code superseded by `DeveloperClientsView` and `DesktopFolderExplorer`. High-leverage competitive upgrades vs PropSpace / Anarock:
   - Automated Builder Commission Aging Alerts + GST E-Invoicing IRN/QR compliance & Form 26AS TDS auto-reconciliation import
   - White-Label Client Portal (buyer/NRI owner login) showing live key custody, rent statements, and snag resolution progress
   - Automated WhatsApp Group Bot / Evolution webhook ingestion so forwarded broker group texts parse automatically without manual copy-paste into `parser` inspector
   - Direct Dubai DLD Ejari / REST API & PropSpace MLS syndication parity alongside India RERA.
