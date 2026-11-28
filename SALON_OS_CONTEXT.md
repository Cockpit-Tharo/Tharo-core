# THARO SALON & SPA OS — MASTER SYSTEM & ARCHITECTURE CONTEXT
> **Vertical ID:** `salon` (`Salon & Spa OS` / `salon.tharo.tech`)
> **Document Snapshot Timestamp:** 27 November 2026, 6:35 PM IST
> **Purpose:** 100% exhaustive, self-contained technical, functional, UI/UX, frontend, and backend specification of **Tharo Salon & Spa OS** and its underlying **Tharo Omnichannel WhatsApp & Pipo AI Platform**. Designed for direct ingestion by external AI evaluators, product architects, and engineering audits to understand every micro-interaction, database field, formula, drawer, table/grid view, and workflow currently built, and to benchmark against global & Indian market competitors (**Zenoti, Fresha, Boulevard, Vagaro, Booksy, Phorest, Mangomint, Dingg**).

---

## PART 1: Executive Summary, Underlying Business Model & Latest System Snapshot (As of 27 Nov 2026, 6:35 PM)

### 1.1 Core Business Model & Product Identity
**Tharo Salon & Spa OS** is a browser-based, multi-tenant, multi-branch enterprise ERP, Point-of-Sale (POS), Statutory HR/Payroll engine, and native WhatsApp CRM built specifically for high-touch luxury salons, spas, aesthetic studios, nail/lash bars, and multi-location grooming chains.

Unlike legacy "typing-heavy" salon softwares where front-desk receptionists and stylists abandon data entry, Tharo Salon OS combines four pillars inside one unified macOS 26 Tahoe workspace:
1. **13 Purpose-Built Operational Salon Modules (`SalonSubTab`)**:
   - `dashboard` (Cockpit & Daily Pulse + 18 Salon Bento Widgets + Smart Stacks + Google Review Interceptor)
   - `schedule` (Proportional 15-Minute Quarter-Hour Stylist Matrix + Holiday/Half-Day Engine + Integrated Visit Completion POS)
   - `clients` (Client 360 CRM, Scalp/Allergy Patch-Test Alerts, Chemical Color Formula Vault, Package & Visit Ledger)
   - `services` (Treatment Menu, Duration Tiers, Pricing, Direct Booking & Shareable Links)
   - `staff` (Stylist Roster, KYC Document Vault, Daily Punch Attendance, 9h/48h Indian Shops & Establishments Compliance)
   - `payroll` (Indian Code on Wages 50% Basic Wage Engine, Non-Stacking Service + Retail Commission Splits, EPF/ESIC/PT/TDS/LOP, Payslips & Expense Sync)
   - `pos` (12-Column Split Register, Live Floor Queue Handoff, Multi-Stylist Attribution, 18% CGST/SGST Split, Multi-Tender UPI QR / Wallet / Split Checkout)
   - `invoices` (GST Tax Invoice Ledger, SAC 999721, CA CSV Export, Refund/Void Governance, Thermal & WhatsApp Receipt Dispatch)
   - `inventory` (Dual-Channel Retail & Backbar/Professional Supply Engine, Reorder Watchlist, Scheduled Auto-Restock, Smart Keyword Category Auto-Detection, Expense-Linked Purchase Restocking)
   - `expenses` (9-Category Operational Outflow & Petty Cash Ledger, Payroll & Inventory Restock Auto-Sync, Vendor Pending Dues)
   - `waitlist` (Lobby Walk-In Queue, WhatsApp Slot-Opening Fast-Call Alert, 1-Click Seat in Chair Conversion)
   - `loyalty` (Points Ledger, Tiered Memberships `Silver | Gold | Platinum`, Prepaid Multi-Session Package Templates, Active Client Passes & 1-Click Session Redemption)
   - `forms` (Digital Pre-Treatment Consultation & Chemical Waiver Builder, 48-Hour Patch Test Tracker, HTML5 Canvas E-Signature, Chairside QR Scan, Floor Allergy Watchlist)
2. **Native Omnichannel WhatsApp Business Suite (Top Bar)**:
   - Built directly on Meta WhatsApp Cloud API (`v22.0`) with a **24-Hour Cost Interceptor** (`smartInterceptor.ts` — routes free-form messages inside open 24h customer windows at ₹0 cost and automatically switches to approved Meta HSM templates when expired), **45-Minute CoEx Human Takeover Lock** (mutes AI auto-replies when a human agent replies from web or WhatsApp Business mobile app), **Chats CRM**, **Contacts & Audience Segmentation**, **Meta Template Manager & AI Category Classifier**, and **Rate-Paced Bulk Broadcast Campaigns**.
3. **Visual Drag-and-Drop Automation Studio & Connectors Hub**:
   - 27-node visual workflow builder (`Triggers`, `Messaging & AI`, `Logic & Timing`, `CRM & Actions`) with dry-run simulator, live execution logs, and native connectors for **Razorpay**, **Stripe**, **Direct NPCI UPI QR**, **Meta Conversions API (CAPI) & Lead Ads**, and **Twilio WebRTC Browser Voice Calling**.
4. **Pipo AI Silent Voice-to-Action Copilot (`Alt+V`)**:
   - Embedded staff voice copilot powered by **Groq Whisper (`whisper-large-v3`, <200ms STT)** + **OpenAI `gpt-4o-mini` / Groq Llama 3.3 70B JSON function calling**.
   - **Strict Architectural Rule:** Pipo AI is **Voice-In → Silent UI/DB Mutation** (`CREATE_LEAD`, `HOLD_SLOT`, `UPDATE_STATUS`, `ADD_NOTE`, `STAGE_WHATSAPP`, `DISPATCH_BROADCAST`) with a 1-click `[Undo]` token (`POST /api/pipo/undo`). It never speaks aloud (zero TTS latency/noise at the reception desk) and never dials customers.

### 1.2 Latest UI/UX & Engineering Refinements (Included up to 27 Nov 2026, 6:35 PM IST)
- **Zero-Scroll Height-Budgeted Paged Forms (`SalonPagedForm.tsx`) on All Add/Edit/Action Right Drawers**:
  - Every operational drawer where data is created, edited, adjusted, or dispatched dynamically measures its form blocks offscreen (`computeInspectorBodyBudget`, `packPagedFormBlocks`) and splits inputs into zero-scroll `"Page X of Y"` steps with `[Cancel]/[Back]` + `[Next]`/`[Save]` footer controls.
- **Smooth Vertical Scrolling Strictly for Read-Only Inspection Drawers**:
  - Read-only dossiers (Client 360 Dossier, Staff 4-Tab Statutory Dossier, Product Workspace & Stock Ledger, Tax Invoice Receipt Inspector, Signed Form Submission Inspector, Payslip Breakdown) use clean single-page vertical scrolling without artificial form pagination.
- **Operational `surface="slate"` Standardization**:
  - All 11 operational module right drawers use cool slate (`#eef1f6/95` in Daylight, `#14161c/95` in Obsidian Dark) with recessed `bg-white/82` inputs, borderless headers/footers, and symmetric `0.20s` docked collapse (`width: 0 <-> 'auto'`, `marginLeft: 0 <-> 12`). Only Dashboard (`google-business-config`) and POS (`pos-receipt`, `pos-upi`, `pos-configure`) retain `surface="default"` (`bg-white/95`).
- **Removal of Redundant Live Floor Status Bar inside Staff Dossier**:
  - Removed the duplicate 4-button `Live Floor Status` switcher from `SalonStaffDossierPanel.tsx` so floor status is managed cleanly from the Schedule matrix and Staff Roster without cluttering the read-only HR dossier.
- **Unbounded `< Year >` Stepper + 1-Click `Jan–Dec` Grid in Payroll Month Filter**:
  - Replaced the fixed 2-year (`2025 | 2026`) toggle in `SalonPayrollView.tsx` with a `< YYYY >` year stepper (`Previous year` / `Next year` chevrons clamped at `2000`, `tabular-nums`) above the 12-month `Jan–Dec` grid.
- **Progressive Disclosure Default Open Filter Rule (`#1` Section Only)**:
  - Across `SalonPayrollView.tsx` (`Payroll Month` open; `Settlement Status`, `Employment Type`, `Role & Department` collapsed) and `SalonStaffView.tsx` (`Floor Status` open on Roster; `Date & Financial Year` open on Attendance; all secondary sections collapsed), only the primary `#1` filter section starts open by default.

---

## PART 2: Underlying Data Relationships, Multi-Tenant & Multi-Branch Architecture (`x-branch-id`)

### 2.1 Multi-Tenant & Multi-Branch Isolation Contract
Every request in Tharo Salon OS is isolated at two levels:
1. **Tenant Scope (`tenantId`)**: Enforced via stateless JWT (`authMiddleware.ts` + `enforceTenantScope.ts`). Every MongoDB document carries `tenantId` (indexed).
2. **Branch Scope (`branchId` via `x-branch-id` HTTP Header)**:
   - Managed on the frontend by `BranchContext.tsx` (`selectedBranchId`, persisted per vertical in `localStorage` under `tharo_branches_salon`).
   - `apiClient` (`web/src/lib/api.ts`) automatically attaches `x-branch-id: <selectedBranchId>` to every API request.
   - On the backend (`salonHelpers.ts` → `getSalonBranchId(req)` + `buildBranchQuery(tenantId, branchId)`), every query and mutation filters by `{ tenantId, branchId }` (with automatic backward compatibility for `'main'` / primary branch records and `"all"` consolidated multi-branch Super Admin rollups).
   - **Default Salon Branches (`salonConfig.tsx`)**:
     - `branch_sal_calicut`: **Aura Luxury Salon Calicut** (`AUR-01`, Flagship, 6 Stations, RP Mall Mavoor Road, Calicut, Kerala, GSTIN `32AABCA5555F1Z1`, Manager: Zoya Khan).
     - `branch_sal_kochi`: **Aura Luxury Spa Kochi** (`AUR-02`, Satellite, 8 Stations, Lulu Mall Road, Edappally, Kochi, Kerala, Manager: Rahul Sharma).
     - `branch_sal_bangalore`: **Aura Studio Bangalore** (`AUR-03`, Specialist, 5 Stations, 100ft Road, Koramangala, Bangalore, Karnataka, GSTIN `29AABCA5555F1Z2`, Manager: Natasha Sen).

### 2.2 Entity-Relationship & Cross-Module Data Flow Diagram

```mermaid
erDiagram
    TENANT ||--o{ SALON_SETTINGS : "has per branch"
    TENANT ||--o{ CUSTOMER : "WhatsApp CRM contact"
    TENANT ||--o{ SALON_CLIENT : "Salon CRM profile"
    CUSTOMER ||--o| SALON_CLIENT : "linked by normalized E.164 phone"
    SALON_CLIENT ||--o{ SALON_APPOINTMENT : "books / attends"
    SALON_STAFF ||--o{ SALON_APPOINTMENT : "assigned stylistId & chairNumber"
    SALON_SERVICE ||--o{ SALON_APPOINTMENT : "serviceId & durationMinutes"
    SALON_APPOINTMENT ||--o| SALON_INVOICE : "completes into POS bill"
    SALON_CLIENT ||--o{ SALON_INVOICE : "billed to (awards loyaltyPoints & deducts walletBalance)"
    SALON_INVOICE ||--|{ SALON_CART_LINE_ITEM : "contains service & retail lines"
    SALON_PRODUCT ||--o{ SALON_CART_LINE_ITEM : "retail sale deducts stockLevel"
    SALON_STAFF ||--o{ SALON_CART_LINE_ITEM : "attributed staffId & commissionRate"
    SALON_STAFF ||--o{ SALON_ATTENDANCE : "daily punch & 9h/48h OT ledger"
    SALON_STAFF ||--o{ SALON_PAYROLL : "monthly salary + commissions - statutory"
    SALON_INVOICE ||--o{ SALON_PAYROLL : "aggregates attributed service/retail commissions"
    SALON_ATTENDANCE ||--o{ SALON_PAYROLL : "feeds present/late/LOP/2x overtime hours"
    SALON_PAYROLL ||--o| SALON_EXPENSE : "disbursement auto-creates Staff Payroll expense"
    SALON_PRODUCT ||--o{ SALON_EXPENSE : "restock with expense toggle creates Supplies expense"
    SALON_CLIENT ||--o{ SALON_WAITLIST : "walk-in queue converts to SalonAppointment"
    SALON_PACKAGE_TEMPLATE ||--o{ SALON_CLIENT : "enrolled into client.packages[]"
    SALON_FORM_TEMPLATE ||--o{ SALON_FORM_SUBMISSION : "signed consent & patchTestAlert syncs to SalonClient"
```

### 2.3 Cross-Collection Automatic Synchronization Rules
1. **Phone-Based Contact Unification (`normalizeSalonPhone`)**:
   - Creating or updating a `SalonClient`, `SalonAppointment`, `SalonInvoice`, `SalonWaitlist`, or `SalonFormSubmission` normalizes Indian 10-digit phones to E.164 (`+91XXXXXXXXXX`) and upserts/links the shared WhatsApp `Customer` record so any salon client can immediately receive WhatsApp bills, booking confirmations, reminders, and form links.
2. **POS & Visit Completion Atomic Side-Effects (`POST /api/salon/invoices` & `PATCH /api/salon/appointments/:id/status`)**:
   - **Inventory Stock Deduction**: Any line item with `itemType === 'product'` decrements `SalonProduct.stockLevel` by `quantity` and appends a `pos_sale` entry to `SalonProduct.stockHistory`.
   - **Client LTV, Visit & Loyalty Accrual**: Increments `SalonClient.totalVisits += 1`, `SalonClient.totalSpent += totalAmount`, sets `SalonClient.lastVisit = now`, awards `Math.floor(totalAmount / 100)` loyalty points, appends to `SalonClient.treatmentHistory`, and deducts `walletBalance` if paid via `wallet` or `split.wallet`.
   - **Appointment Guard (`crmRecordedByInvoice`)**: Marks linked `SalonAppointment.crmRecordedByInvoice = true` so completing the appointment after POS checkout never double-counts client visits or spend.
3. **Payroll Live Recalculation & Expense Ledger Sync (`salonStaffPayrollEngine.ts`)**:
   - `syncMonthlySalonPayroll(tenantId, branchId, month)` reads all `SalonStaff`, all `SalonAttendance` records for `YYYY-MM`, and all `paid` `SalonInvoice` line items for `YYYY-MM`, computes non-stacking service commissions + product commissions + 2x overtime + 50% basic statutory split + EPF/ESIC/PT/TDS/LOP deductions, and updates all `draft` payslips in real time.
   - Disbursing a payslip (`POST /api/salon/payroll/:id/pay`) atomically creates or updates a linked `SalonExpense` (`category: 'Staff Payroll & Commissions'`, `linkedExpenseId`).
4. **Digital Form Submission → Client Allergy Flag Sync**:
   - When a `SalonFormSubmission` is submitted with `hasAllergies === true` (either in-salon via `FillFormModal` or by the client via `/forms/fill`), the backend automatically updates the matching `SalonClient.patchTestAlert` with the flagged allergy details so it flashes in Clients CRM and Schedule.

---

## PART 3: Navigation Hierarchy, 4-Zone macOS 26 Tahoe Platform Shell & Adaptive Tri-Pane Solver

### 3.1 The 4-Zone Platform Shell
1. **Zone 1 — Far-Left Stationary Utility Rail (`UtilityRail.tsx`, `52px` wide, `z-[45]`)**:
   - Top Stack: Universal `Go Back` button (`<ArrowLeft />`), Operator Profile Avatar (`36×36px` with semantic presence ring: `online` emerald, `inclinic` amber, `offline` rose).
   - Bottom Stack: `Edit Widgets` (`<LayoutGrid />` opening the `640×548px` Flush-Left Widget Gallery), `Appearance Toggle` (`<Sun />` Daylight / `<Moon />` Neutral Obsidian Dark Mode), and `Settings` (`<Settings />` opening the 2-Stage Floating Settings Popover).
2. **Zone 2 — Left Collapsible OS Features Drawer (`FloatingNavRail.tsx`, `224px` expanded ↔ `56px` collapsed, `220ms cubic-bezier(0.22,1,0.36,1)`)**:
   - **46px Active Branch Header**: Displays `currentBranch.name` (e.g., `"Aura Luxury Salon Calicut"`) and location subtitle (`"Calicut, Kerala"`), plus the Salon OS badge and `<PanelLeftClose />` collapse button.
   - **13 Multi-Line Wrapped Salon Navigation Items (`salonConfig.tsx`)**:
     1. `Dashboard` — *Cockpit & Daily Pulse* (`dashboard`)
     2. `Schedule` — *Stylists & Appointments* (`schedule`)
     3. `Clients` — *CRM & Treatment History* (`clients`)
     4. `Service Menu` — *Treatments & Pricing* (`services`)
     5. `Staff & Shifts` — *Roster, Attendance & Leaves* (`staff`)
     6. `Payroll & Commissions` — *Salaries, Splits & Payslips* (`payroll`)
     7. `Point of Sale (POS)` — *Checkout & Dynamic Pay* (`pos`)
     8. `Invoices` — *GST Billing & Ledgers* (`invoices`)
     9. `Inventory` — *Products & Reorder Alerts* (`inventory`)
     10. `Expenses` — *Supplies & Operating Costs* (`expenses`)
     11. `Waitlist` — *Queue & Slot Openings* (`waitlist`)
     12. `Loyalty & Packages` — *Points & Prepaid Credits* (`loyalty`)
     13. `Digital Forms` — *Consultations & Consent* (`forms`)
3. **Zone 3 — Slim Fixed Upper Platform Bar (`Header.tsx`, `46px` height, `z-30`)**:
   - **Leading Group**: Mobile drawer menu button (`< 1024px`), `#25D366` WhatsApp Brand Toggle Squircle (`32×32px` with unread rose badge) + `0.22s` collapsible segmented capsule (`Chats | Contacts | Templates | Broadcast` with spring `500/36` thumb), vertical `1px` divider, `Automate` pill (`<Zap />`), `Connectors` pill (`<Plug />`).
   - **Trailing Group**: Hover-expanding `Wallet` pill (`₹{walletBalance}`), hover-expanding `Suggestions` pill (`<Sparkles />`), adaptive `Global Search (⌘K)` pill (`CommandSearchModal.tsx`, `400×520px z-265`), `Pipo AI Copilot` trigger (`<Cpu />`, `Alt+V`), `Notifications` bell (`<Bell />` with unread badge).
4. **Zone 4 — Main Salon Workspace (`#salon-os-workspace`) + Right Collapsible Pipo AI Drawer (`PipoAIDrawer.tsx`, `348px / 368px`)**:
   - Every operational module inside `#salon-os-workspace` follows an identical **12px Macro Spatial Rhythm**:
     - **Top Slot**: Unified Action Header (`SalonHubView.tsx` — Greeting Hero on Dashboard or Module Title on sub-modules + Time Horizon Switcher + `< DD-MM-YYYY >` Date Stepper + `Hide/Show Widgets` pill).
     - **Middle Slot**: Collapsible `SalonKpiStrip` (`4` or `5` cards, `pt-0.5 px-0.5 pb-3`, `0.20s` collapse leaving an equal `12px` gap whether shown or hidden).
     - **Lower Slot**: Tri-Pane Split Workspace (`Left Adaptive Filter Drawer 252px` ↔ `12px` ↔ `Center Toolbar & Table/Grid Canvas` ↔ `12px` ↔ `Right Split Inspector 288–396px`).

### 3.2 Adaptive Tri-Pane Workspace Solver (`useAdaptiveWorkspaceLayout.ts`)
Observes `#salon-os-workspace` width via `ResizeObserver` and Pipo AI open state (`data-pipo-open`) to prevent horizontal cramping or overflow across all screen sizes:
- **`rightInspectorMode`**:
  - `'docked'` when `workspaceWidth >= 1060px` and `!isPipoOpen`
  - `'floating'` (`w-[360px] right-3 top-3 z-[45]`) when `workspaceWidth < 1060px` or `isPipoOpen === true`
  - `'sheet'` (`max-h-[86dvh] z-[100]` mobile bottom sheet) when `< 1024px`
- **`leftFilterMode`**:
  - `'docked'` (`252px` inline rail) when `workspaceWidth >= 1020px` and `!isPipoOpen`
  - `'overlay'` (`264px` floating card at `left-0 top-[58px] z-40`) when `680px <= workspaceWidth < 1020px` or `isPipoOpen === true`
  - `'mobile'` (`max-h-[84dvh] z-[100]` swipe sheet) when `workspaceWidth < 680px`
- **Mutual-Exclusion Narrow Overlay Rule**: When `workspaceWidth < 700px` and both panes are floating overlays, opening the right inspector automatically closes the left filter overlay (`notifyFloatingInspectorOpened`), and opening the left filter overlay closes the right inspector.
- **Toolbar & Search Compaction**:
  - `isToolbarCompact`: Collapses `SalonSegmentedControl` pills into a single `<Layers />` dropdown button (`CompactSegmentedLayersButton`) and folds secondary toolbar actions into `SalonToolbarOverflowMenu` (`...`).
  - `isSearchCompact`: Collapses `.salon-tahoe-search-well` into a `32×32px` `.salon-tahoe-search-trigger` icon button strictly when `(isPipoOpen && (isFilterVisible || isRightInspectorOpen)) || canvasWidth < 680`.

### 3.3 Shared Salon UI Primitives Catalog (`web/src/components/salon/shared/*`)
1. **`SalonKpiStrip.tsx`**: Collapsible 4-column (`columns=4`) or 5-column (`columns=5`) metric card strip (`SalonKpiStrip`, `SalonKpiCard`, `0.20s` collapse leaving equal `12px` macro gap).
2. **`SalonToolbarPrimitives.tsx`**: Houses `useSalonFilterController`, `SalonAdaptiveFilterDrawer`, `SalonFilterDisclosureSection`, `SalonToolbarBar`, `SalonFiltersToggleButton`, `SalonToolbarSearch`, `SalonToolbarOverflowMenu`, `SalonToolbarPrimaryButton`, `SalonToolbarIconButton`, `useSalonDynamicPageSize` (`4–18` table rows, `2–6` grid rows), and `SalonListPagination`.
3. **`SalonSplitInspector.tsx`**: Right operational drawer & read-only dossier shell (`compact / standard / wide` tiers, `surface="slate"` vs `surface="default"`, `docked / floating / sheet` modes, `0.20s` width collapse, `0.12s` inner `panelKey` crossfade).
4. **`SalonPagedForm.tsx`**: Offscreen block height measurement engine (`computeInspectorBodyBudget`, `packPagedFormBlocks`) packing form blocks into zero-scroll `"Page X of Y"` steps with `[Cancel]/[Back]` + `[Next]/[Save]` footer.
5. **`SalonValidationPopover.tsx`**: Custom DOM form validator (`validateSalonFormContainer`) with `z-[9999]` portaled callout (`SalonValidationPopover`) and `+91` 10-digit phone check (`data-salon-phone="true"`).
6. **`SalonSelect.tsx`**: Portaled `z-[220]` Liquid Glass select menu (`TAHOE_GLASS_MENU_SURFACE`), auto-widening up to `460px`, supporting `<optgroup>` and `hoverHighlightTone="mint"` (`#80ef80`).
7. **`SalonDatePicker.tsx`**: Portaled `z-[260]` calendar picker (`dd-mm-yyyy`), supporting `getDateStatus` (full-day & half-day holiday badges), `disableClosedDates`, and `Today`/`Clear` footer.
8. **`SalonTimePicker.tsx`**: Portaled `212px` 3-column 12-hour picker (`Hour | Minute | AM/PM`) with conflict-aware `isTimeDisabled(time24)`.
9. **`SalonSegmentedControl.tsx`**: Concentric `.salon-tahoe-track` (`h-8 p-[3px] rounded-xl`) with persistent GPU `translate3d` `.salon-tahoe-thumb` (`200ms cubic-bezier(0.22, 1, 0.36, 1)`).
10. **`SalonConfirmPopover.tsx`**: Anchored non-blocking confirmation dialog (`SalonConfirmDialog` wrapping `TahoeConfirmPopover`) & `SalonNoticeToast` (`4200ms` auto-dismiss).
11. **`SalonQrSvg.tsx`**: ISO 18004 SVG QR code generator (`168px` default) used for Dynamic NPCI UPI checkout and chairside consultation form QR tent cards.

---

## PART 4: RBAC Permission Architecture, Roles & Security Guards

### 4.1 Role Hierarchy & Default Salon Roles (`salonConfig.tsx` & `WorkspaceRole.ts`)
1. **`role_super_admin` (`Super Admin`)**:
   - Scope: `Organisation` / `All Branches`.
   - Full authority across all 13 Salon modules, multi-branch creation/editing, staff invitations, role delegation, refund/discount approvals, client data export, financial reports, salon settings, and audit log viewing/editing.
2. **`role_salon_director` (`Salon Director / Lead`)**:
   - Scope: `Branch` / `All Branches`.
   - Manages stylist shifts, client queues, appointments, inventory reorders, and discount approvals.
3. **`role_master_stylist` (`Master Stylist / Esthetician`)**:
   - Scope: `Branch`.
   - Appointment execution, hair/skin consultations, chemical formula & treatment notes, and service checkout (`View Assigned Clients`).
4. **`role_front_desk` (`Front Desk Receptionist`)**:
   - Scope: `Branch` / `Assigned Branch`.
   - Client check-in, walk-in waitlist triage, appointment bookings, WhatsApp inquiries, and POS cash drawer operations.
5. **`role_inventory_accountant` (`Finance & Stock Manager`)**:
   - Scope: `Organisation` / `All Branches`.
   - Retail stock audits, backbar supply logs, vendor invoices, operating expenses, payroll verification, refund approvals, and GST reporting.

### 4.2 Permission Modules Matrix (`17 Permission Domains`)
Configured in **Settings → Control Centre → Roles & Permissions** (`UserProfileModal.tsx` + `rolesRouter.ts`), each role toggles granular `view`, `create`, `edit`, `delete`, and `export` permissions across:
`Client Management (CRM)`, `Appointments & Schedule`, `Stylists & Attendance`, `Service Menu & Packages`, `Billing & Invoices`, `Point of Sale (POS)`, `Retail & Backbar Inventory`, `Expense & Cash Flow`, `Commissions & Payroll`, `Loyalty & Gift Cards`, `Finance & GST Ledgers`, `Reports & Analytics`, `Branch Management`, `System Configuration`, `Integrations & APIs`, `Data Export & Backup`, `Audit & System Logs`.

### 4.3 Frontend & Backend Enforcement
- **Frontend (`RoleGuard.tsx` & `BranchContext.tsx`)**: Wraps sensitive actions (bulk delete, CSV export, role mutation, audit log editing, financial widgets) and checks `getStoredUserRole()` / `isSuperAdmin`.
- **Dashboard Greeting & Widget Redaction (`salonDashboardGreeting.ts` & `WidgetRegistry.ts`)**:
  - `resolveSalonActorIdentity()` maps the logged-in operator into one of 5 scopes (`super_admin | branch_manager | stylist | frontdesk | finance`). Stylists and front-desk staff see booking flow, chair occupancy, and waitlist greeting insights while owner-only financial widgets (`salon_gross_earnings`, `salon_operating_expenses`, `salon_net_profit`, `salon_payment_tender`, `salon_revenue_expense_trend`, `salon_google_reputation`, `salon_cross_branch_footfall`) are gated by `isSuperAdminOnly: true`.

---

## PART 5: Master Feature Summary Matrix (All 13 Salon Modules + Public Portals)

| # | Module (`SalonSubTab`) | Primary Component(s) | Sub-Pages / View Modes | Default Open Filter (`#1`) | Right Split Inspector & Drawer Modes (`panelKey`) | Primary Backend Models |
|---|---|---|---|---|---|---|
| **1** | **Dashboard** (`dashboard`) | `SalonHubView.tsx`, `DashboardWidgetGrid.tsx` | `Day \| Week \| Month \| Quarter \| Year` scope switcher + 18 Bento Widgets | Header Time Scope + `< DD-MM-YYYY >` Stepper | `google-business-config` (`surface="default"`) | `SalonAppointment`, `SalonInvoice`, `SalonExpense`, `SalonStaff`, `SalonWaitlist`, `SalonProduct`, `SalonSettings` |
| **2** | **Schedule** (`schedule`) | `SalonScheduleView.tsx`, `SalonScheduleCompletionPosPanel.tsx` | `Day \| Week \| Month` × `Table \| Calendar` | `1. Appointment Status` (Open) → `2. Stylist Teams` → `3. Stylist` | `details` (`details` / `reschedule`), `booking`, `complete` (2-phase POS + Review), `dispatch`, `holidays` | `SalonAppointment`, `SalonStaff`, `SalonService`, `SalonSettings`, `SalonInvoice` |
| **3** | **Clients CRM** (`clients`) | `SalonClientsView.tsx` | `List (Table) \| Grid` | `1. Client Segment` (Open) → `2. Sort` (Open) | `details-<id>` (Client 360 + inline `+ Record Visit`), `form-new` / `form-<id>` | `SalonClient`, `Customer` |
| **4** | **Service Menu** (`services`) | `SalonServicesView.tsx` | `Table \| Grid` + Duration filter (`All \| Quick ≤45m \| 60m+`) | `1. Categories` (Open) → `2. Duration` → `3. Sort` (Open) | `service-book-<id>` (Direct Booking), `service-form-new` / `service-form-<id>` | `SalonService` |
| **5** | **Staff & Shifts** (`staff`) | `SalonStaffView.tsx`, `SalonStaffDossierPanel.tsx`, `SalonAttendanceInspectorPanel.tsx`, `buildSalonStaffFormBlocks.tsx` | `Roster \| Attendance & Shifts` × `Table \| Grid` | **Roster:** `1. Floor Status` (Open) → `2. Employment & KYC` → `3. Role`<br>**Attendance:** `1. Date & FY` (Open) → `2. Attendance Status` → `3. 9h/48h Compliance` → `4. Role` | `staff-dossier-<id>` (4-tab statutory dossier), `staff-form-new` / `staff-form-<id>` (4-page onboarding), `staff-att-<id>` (Timecard editor) | `SalonStaff`, `SalonAttendance` |
| **6** | **Payroll & Commissions** (`payroll`) | `SalonPayrollView.tsx`, `salonStaffPayrollEngine.ts` | `Table \| Grid` | `1. Payroll Month` (`< YYYY >` + `Jan–Dec`, Open) → `2. Settlement Status` → `3. Employment Type` → `4. Role & Department` | `payroll-slip-<id>` (2 tabs: `Payslip & Splits` \| `Adjust & Disburse`) | `SalonPayroll`, `SalonStaff`, `SalonAttendance`, `SalonInvoice`, `SalonExpense` |
| **7** | **Point of Sale (POS)** (`pos`) | `SalonPOSView.tsx` | 12-Col Split Register: `All \| Services \| Retail` × `Table \| Grid` + Live Cart | Inline Category & Stylist filters | `pos-receipt-<id>`, `pos-configure`, `pos-upi` (`surface="default"`) | `SalonInvoice`, `SalonService`, `SalonProduct`, `SalonClient`, `SalonAppointment`, `SalonSettings` |
| **8** | **Invoices & GST** (`invoices`) | `SalonInvoicesView.tsx` | `Table \| Grid` | `1. Date & Financial Year` (Open) → `2. Status` → `3. Payment Mode` → `4. Sort` (Open) | `new-pos-bill`, `invoice-<id>` (GST Tax Receipt Inspector) | `SalonInvoice` |
| **9** | **Inventory** (`inventory`) | `SalonInventoryView.tsx` | `Table \| Grid` + `Reorder Watchlist` (`400px`) + `Inventory Tools` | `1. Date & FY` (Open) → `2. Channel` → `3. Stock Status` → `4. Categories` → `5. Brand` → `6. Restock Mode` → `7. Sort` (Open) | `inspect-<id>` (`Overview` \| `Stock Ledger`), `product-new`/`<id>`, `adjust-<id>`, `batch-<id>`, `bulk-threshold`, `bulk-delete`, `category-settings`, `add-category` | `SalonProduct`, `SalonInventorySettings`, `SalonExpense` |
| **10** | **Expenses** (`expenses`) | `SalonExpensesView.tsx` | `Table \| Grid` | `1. Date & Financial Year` (Open) → `2. Status` → `3. Category` → `4. Payment Mode` → `5. Sort` (Open) | `expense-form-new` / `expense-form-<id>` | `SalonExpense` |
| **11** | **Waitlist** (`waitlist`) | `SalonWaitlistView.tsx` | `Table \| Grid` | `1. Queue Status` (Open) | `waitlist-add` (Add/Edit), `waitlist-notify-<id>` (WhatsApp Alert) | `SalonWaitlist`, `SalonAppointment` |
| **12** | **Loyalty & Packages** (`loyalty`) | `SalonLoyaltyView.tsx` | `Members \| Templates \| Active Passes` × `Table \| Grid` | **Members:** `1. Membership Tier` (Open)<br>**Active Passes:** `1. Pass Status` (Open)<br>**Templates:** Hidden | `loyalty-points-<id>`, `loyalty-tier-<id>`, `loyalty-template-new`/`<id>`, `loyalty-sell-package` | `SalonClient`, `SalonPackageTemplate` |
| **13** | **Digital Forms** (`forms`) | `SalonFormsView.tsx`, `FillFormModal.tsx`, `ViewSubmissionModal.tsx`, `DispatchWhatsAppModal.tsx`, `FormQrModal.tsx` | `Submissions \| Templates \| Allergies` × `Table \| Grid` | **Submissions:** `1. Status` (Open) → `2. Treatment Category`<br>**Templates:** `1. Treatment Category` (Open) | `form-create-template`, `form-fill-<id>`, `form-sub-<id>`, `form-dispatch-<id>`, `form-qr-<id>` | `SalonFormTemplate`, `SalonFormSubmission`, `SalonClient` |
| **14** | **Public Portals** | `SalonPublicBookingPage.tsx`, `SalonPublicFormPage.tsx` | `/book/[slug]`, `/forms/fill` | Public self-service steppers | Responsive standalone glass cards | `SalonAppointment`, `SalonFormSubmission`, `SalonClient` |

---

## PART 6: Exhaustive Module-by-Module Deep Dive (All 13 Salon Operations Modules)

---

### MODULE 1: Dashboard — Cockpit, Time-Aware Greeting Hero, Bento Widget Engine & Google Review Interceptor
- **Source Files**: `web/src/components/salon/SalonHubView.tsx`, `web/src/lib/salonDashboardGreeting.ts`, `web/src/components/widgets/DashboardWidgetGrid.tsx`, `web/src/components/widgets/WidgetCardContent.tsx`, `web/src/components/widgets/WidgetRegistry.ts`, `kernel-os/src/core/salon/salonGreetingBenchmarks.ts`, `kernel-os/src/core/salon/salonRouter.ts`.

#### 1.1 Unified Action Header & Time-Aware Role-Scoped Greeting Hero
- **Typography & Animation**:
  - Line 1 Headline (`<h1>`): `DM_Sans` (`22px–26px font-semibold`), blur-dissolve transition (`0.36s cubic-bezier(0.22, 1, 0.36, 1)`).
  - Line 2 Subtitle (`<p>`): `Plus_Jakarta_Sans` (`13.5px–15px font-medium text-slate-500`), staggered `0.06s` delay.
  - Zero trailing periods and zero em-dashes (`sanitizeHeadline` / `sanitizeSubtitle`).
- **7 Contextual Clock Phases (`computeSalonClockPhase`)**:
  - `'opening'` (before 11:00 AM with 0 completed appointments), `'morning'` (`< 12:00 PM`), `'afternoon'` (`12:00 PM – 4:59 PM`), `'evening'` (`>= 5:00 PM`), `'closing'` (within 45 mins of `shiftEnd`), `'leaving'` (past `shiftEnd` with 0 in chair & 0 remaining), and `'scoped'` (when viewing `week`, `month`, `quarter`, `year`, or a non-today date).
- **30-Minute Phase Arrival Window & 16-Second Slide Carousel**:
  - On first arrival in a clock phase, Slide 0 greets the operator by first name (`"Good morning, Zoya"`).
  - Rotates every `16,000ms` across live operational benchmark slides tailored to the user's role scope (`super_admin`, `branch_manager`, `stylist`, `frontdesk`, `finance`) fetched from `GET /api/salon/overview` (`salonGreetingBenchmarks.ts`).
- **Header Right Controls**:
  - **Time Scope Switcher (`SalonSegmentedControl`)**: `Day | Week | Month | Quarter | Year`.
  - **Unified Date Stepper**: `< DD-MM-YYYY >` (`SalonDatePicker` + `<ChevronLeft />` / `<ChevronRight />`).

#### 1.2 The 18 Salon OS Bento Dashboard Widgets (`WidgetRegistry.ts` & `WidgetCardContent.tsx`)
Rendered inside `@container widgetgrid` (`1 col < 540px`, `2 cols >= 540px`, `4 cols >= 920px`, `grid-auto-flow: dense`), supporting 4 standardized sizes (`sm` `1×1 190px`, `md` `2×1 190px`, `lg` `2×2 396px`, `xl` `4×2 396px`) and drag-and-drop **Smart Stacks** (up to 4 widgets per stack, `5200ms` auto-advance, wheel/swipe/pill scroller):

| # | Widget ID | Title & Category | Supported Sizes (Default) | Role Gating | What Each Size Displays & Drill-Down Target |
|---|---|---|---|---|---|
| 1 | `salon_total_bookings` | **Total Bookings & Flow** (`pulse`) | `sm, md, lg` (`sm`) | Staff Default | `sm`: Total bookings, on-time %, fulfilled count.<br>`md`: Headline count + Completed / In-Chair / Upcoming strip.<br>`lg`: Booking cadence summary + on-time fulfillment bar → Drills into `schedule`. |
| 2 | `salon_avg_waiting_time` | **Lounge Waiting Time** (`pulse`) | `sm, md` (`sm`) | Staff Default | `sm`: Avg wait minutes & waiting guest count.<br>`md`: Wait duration vs target SLA buffer + reception queue count → Drills into `waitlist`. |
| 3 | `salon_gross_earnings` | **Gross Earnings** (`financials`) | `sm, md, lg` (`sm`) | Super Admin Only | `sm`: Gross earnings `₹` + period growth %.<br>`md`: Split into Styling Services vs Retail Merchandise `₹`.<br>`lg`: Revenue breakdown with service/retail ratio bar → Drills into `invoices`. |
| 4 | `salon_operating_expenses` | **Operating Expenses** (`financials`) | `sm, md` (`sm`) | Super Admin Only | `sm`: Expense total `₹` & % of gross earnings.<br>`md`: Split across chemical supplies & facility utilities → Drills into `expenses`. |
| 5 | `salon_net_profit` | **Net Profit & Margin** (`financials`) | `sm, md` (`sm`) | Super Admin Only | `sm`: Net profit `₹` (`gross - expenses`) & operating margin %.<br>`md`: Net margin readout + profitability benchmark bar → Drills into `invoices`. |
| 6 | `salon_payment_tender` | **Sales & Payment Tender** (`financials`) | `sm, md, lg` (`md`) | Super Admin Only | `sm`: Settled sales & leading tender share (UPI).<br>`md`: Proportional progress bars for UPI, Cards, Cash.<br>`lg`: Tender distribution cards + Service vs Retail split → Drills into `invoices`. |
| 7 | `salon_chair_utilization` | **Station Utilization** (`operations`) | `sm, md, lg` (`md`) | Staff Default | `sm`: Station occupancy % & active chairs count.<br>`md`: 6-station compact status strip.<br>`lg`: Station cards with assigned stylist, active treatment & time left → Drills into `schedule`. |
| 8 | `salon_live_floor_queue` | **Station & Chair Queue** (`operations`) | `md, lg, xl` (`lg`) | Staff Default | `md`: Active floor occupancy + top 2 queued bookings.<br>`lg`: Filterable queue (`All / In Chair / Checked In / Confirmed`) with instant `Seat` & `Bill in POS` buttons.<br>`xl`: Full-width floor board with VIP status, stylist, price, time & CTA → Drills into `schedule`. |
| 9 | `salon_walkin_waitlist` | **Walk-In Lobby Waitlist** (`operations`) | `sm, md, lg` (`md`) | Staff Default | `sm`: Lobby waiting count & avg wait time.<br>`md`: Top 2 waiting guests with requested service.<br>`lg`: Interactive lobby queue with instant 1-click `Seat in Chair` (`POST /api/salon/appointments` + `PUT /api/salon/waitlist/:id/status`) → Drills into `waitlist`. |
| 10 | `salon_stylist_leaderboard` | **Stylist Station Roster** (`operations`) | `sm, md, lg` (`md`) | Staff Default | `sm`: Active floor stylists & leading performer.<br>`md`: Top 2 floor performers & status.<br>`lg`: 5-stylist roster with station, star rating, daily count & revenue → Drills into `staff`. |
| 11 | `salon_top_treatments` | **Top Treatments Today** (`analytics`) | `sm, md, lg` (`md`) | Super Admin Only | `sm`: Top service name & revenue share %.<br>`md`: Top 3 treatments with share bars.<br>`lg`: Full treatment mix with booking count & `₹` yield → Drills into `services`. |
| 12 | `salon_rebook_retention_prompt` | **Retention & Loyalty Pulse** (`analytics`) | `sm, md, lg` (`md`) | Staff Default | `sm`: Same-day rebooking rate & target delta.<br>`md`: Rebooking % + Repeat Regulars vs First-Timers ratio.<br>`lg`: Retention metrics, loyalty credits redeemed today & active packages → Drills into `loyalty`. |
| 13 | `salon_revenue_expense_trend` | **Revenue vs Expense Trends** (`analytics`) | `md, lg, xl` (`xl`) | Super Admin Only | `md`: Margin variance + compact dual-bar preview.<br>`lg`: Interactive interval bar chart with metric toggle (`Revenue vs Expense` \| `Bookings vs Wait`).<br>`xl`: Wide comparative trend visualizer with interval drilldown & manager insights → Drills into `invoices`. |
| 14 | `salon_retail_product_depletion` | **Retail & Backbar Stock** (`compliance`) | `sm, md, lg` (`sm`) | Staff Default | `sm`: Low-stock SKU count & healthy catalog count.<br>`md`: Top 2 depleted SKUs & remaining units.<br>`lg`: Critical stock watchlist → Drills into `inventory` and auto-opens **Reorder Watchlist** (`tharo_salon_open_inventory_alerts`). |
| 15 | `salon_google_reputation` | **Google Review Interceptor** (`compliance`) | `sm, md, lg, xl` (`lg`) | Super Admin Only | `sm`: Avg Google rating, total reviews, 5-star attribution.<br>`md`: Direct Google reviews vs Private Recovery Interceptions.<br>`lg`/`xl`: 4-metric reputation control panel with `Copy Link` & `Configure` triggers → Opens `google-business-config` Right Split Inspector. |
| 16 | `salon_loyalty_expiries` | **Expiring Prepaid Packages** (`compliance`) | `sm, md` (`sm`) | All Roles | `sm`: Packages expiring soon count & prepaid balance at risk.<br>`md`: Top expiring client passes with remaining sessions & days left → Drills into `loyalty` (`active_packages` tab). |
| 17 | `salon_consultation_alerts` | **Patch Test & Consent Alerts** (`compliance`) | `sm, md` (`sm`) | All Roles | `sm`: Pending pre-service waiver checks & cleared forms today.<br>`md`: Clients booked for chemical treatments with patch-test status → Drills into `forms`. |
| 18 | `salon_cross_branch_footfall` | **Cross-Branch Salon Footfall** (`analytics`) | `md, lg` (`lg`) | Super Admin + Multi-Branch | `md`: Outlet count summary + top 2 branch revenue figures.<br>`lg`: Branch-by-branch breakdown of bookings, occupancy % & revenue totals. |

#### 1.3 Dashboard Right Split Inspector (`panelKey="google-business-config"`, `surface="default"`, `size="standard"`)
- **Header**: `Connect Google Business Profile` — *Auto-detect rating & reviews from your Google link*.
- **Inputs**:
  1. `Google Business Link or Shortlink` (`googleMapsUrl`, type `url`): Auto-calls `POST /api/salon/reputation/resolve-link` when length > 15 (unrolls `g.page`, `maps.app.goo.gl`, or Google Maps URLs to extract business title, Place ID, live rating, and review count) + manual `[Auto-Fetch]` button.
  2. `Direct Google Review Link` (`googleReviewUrl`, type `url`, optional override).
- **Live Detection Preview Card**: Displays `placeId`, `Business Name`, `Live Rating`, and `Total Reviews`.
- **Footer**: `[Cancel]`, `[Save & Sync Dashboard]` (`PUT /api/salon/reputation`).

---

### MODULE 2: Schedule & Stylist Matrix (`schedule`)
- **Source Files**: `web/src/components/salon/schedule/SalonScheduleView.tsx`, `web/src/components/salon/schedule/SalonScheduleCompletionPosPanel.tsx`, `web/src/components/shared/calendar/CalendarGridPrimitives.tsx`, `web/src/lib/scheduleGrid.ts`, `web/src/lib/salonHolidays.ts`.

#### 2.1 Collapsible KPI Strip (`4 Cards`)
1. **`Day's Bookings`**: Count of appointments on selected date (`0` on full-day holiday) | Sublabel: `{confirmed} confirmed · View table` (clicking switches to `viewMode = 'table'`, `statusFilter = 'all'`).
2. **`On Chair Now`**: Count of `in_chair` appointments today | Sublabel: `{count} stylist(s) active` (clicking filters table by `'in_chair'`).
3. **`Est. Day Value`**: `₹{revenue.toLocaleString('en-IN')}` (sum of non-cancelled appointments on selected date) | Sublabel: `Open billing ledger` (clicking navigates to `invoices`).
4. **`Team Coverage`**: `{activeStylists} / {stylists.length}` | Sublabel: `{available} available · {absent} absent` (clicking navigates to `staff`).

#### 2.2 Sub-Pages & Upper Workspace Toolbar (`SalonToolbarBar`)
- **Leading Controls**:
  - `SalonFiltersToggleButton` (when filter drawer is not inline-docked).
  - **Calendar Scale Switcher (`SalonSegmentedControl`)** (when `viewMode === 'calendar'`): `Day` (`day`) | `Week` (`week`) | `Month` (`month`).
  - Compact `SalonToolbarSearch` (when filter drawer is hidden; placeholder `"Search client, phone, service..."`).
  - Active Holiday Pill (when selected day is a holiday): Shows holiday name + `<X />` button to unmark.
- **Trailing Controls**:
  - `SalonListPagination` (`1–N of M < >`, when `viewMode === 'table'`).
  - `SalonToolbarOverflowMenu`: `Send Booking Link` (opens `dispatch` drawer), `Working Days & Holidays` (opens `holidays` drawer), `Refresh Schedule & Staff`, View Mode Toggle (`Table View` | `Calendar View`).
  - **Primary CTA**: `+ Book Appointment` (mobile: `Book`), auto-hidden strictly when `activeSidePanel === 'booking'`.

#### 2.3 Left Adaptive Filter Drawer (`SalonAdaptiveFilterDrawer`)
- **Search Bar**: `.salon-tahoe-search-well` (`"Search client, phone, service..."`).
- **Ordered Disclosure Sections**:
  1. **`Appointment Status`** (**Open by default: `true`**): `All Statuses`, `Confirmed`, `In Chair`, `Completed`, `Pending`, `No Show`, `Cancelled` (each with live tabular count).
  2. **`Stylist Teams`** (**Open by default: `false`**, visible in `Day` scale): `All Teams`, `Haircuts & Styling` (`haircuts`), `Color & Hair Spa` (`color_spa`), `Skin & Nails` (`skin_nails`).
  3. **`Stylist`** (**Open by default: `false`**): `All Stylists` + individual stylists with daily booking counts.

#### 2.4 Calendar Matrix View (`Day | Week | Month`)
- **Day Matrix (`calendarScale === 'day'`)**:
  - **Desktop**: Proportional 15-minute time grid (`OPERATING_HOURS = [8..20]`, `08:00 AM–08:00 PM`) with sticky `68px` IST time axis and columns per stylist (`minmax(176px, 1fr)`).
  - **Sticky Stylist Column Header**: Stylist Name, day booking count `(N)`, Role/Specialty, and interactive availability status selector (`Available` | `On Chair` with `.salon-active-shimmer-teal` | `Absent` → calls `PATCH /api/salon/staff/status` and syncs with Staff & Shifts).
  - **15-Minute Quarter-Hour Interactive Snap Bands (`:00`, `:15`, `:30`, `:45`)**: Hovering any empty 15-minute band reveals a floating pill (`Book {Stylist} at HH:MM`). Clicking runs `computeSmartSlotDuration(slotMin, occupiedIntervals, 30, 21 * 60)` to compute the longest conflict-free duration before the next booking and opens the `Book Appointment` right drawer pre-populated.
  - **Right Card Lane Gutter (`6px` / `4px`)**: Appointment cards leave a `6px` right lane gutter so underlying 15-minute bands remain clickable for overlapping bookings.
  - **Full-Day & Half-Day Holiday Hatch Overlays**: Full-day closures render a frosted hatch overlay with `+ Book Override` and `Unmark / Open Today`. Half-day closures shade only the closed time window (`closedFrom`–`closedTo`), keeping open morning/evening quarter-hour bands bookable.
  - **Mobile Day View**: Zero horizontal overflow; `Booked Only` / `All Hours` toggle, horizontal stylist pills, inline `SalonSegmentedControl` (`Available | On Chair | Absent`), and vertical hourly cards.
- **Week Matrix (`calendarScale === 'week'`)**:
  - 7-day proportional 15-minute grid (`Mon–Sun`). Column headers display day number, booking count, and 1-click holiday toggle. Empty quarter slots show `{N} stylist(s) open at HH:MM`.
- **Month Matrix (`calendarScale === 'month'`)**:
  - 42-cell (6 weeks × 7 days, Monday start) `CalendarMonthGrid` with holiday/half-day badges, appointment chips, `+N more` popover, and click-to-drill into Day view.

#### 2.5 Table View (`viewMode === 'table'`)
- **Columns (`<th>`, centered headers, `1px` hairlines)**:
  1. `Client` (left-aligned: Client Name, Phone, and `@container` merged `Service:`, `Price:`, `Stylist:`, `Status:` when narrow)
  2. `Date & Time` (center-aligned: formatted time + date + duration)
  3. `Status` (`hidden @[560px]:table-cell`, center-aligned status badge)
  4. `Service` (`hidden @[640px]:table-cell`, center-aligned)
  5. `Price` (`hidden @[720px]:table-cell`, center-aligned `₹{price} tabular-nums`)
  6. `Stylist` (`hidden @[800px]:table-cell`, center-aligned stylist & station)
  7. `Actions` (center-aligned: `<MessageSquare />` WhatsApp trigger, `<ListChecks />` Inspect Appointment trigger)

#### 2.6 Right Split Inspector & Operational Drawers (`surface="slate"`, 5 Panel Modes)
1. **Mode 1 — Appointment Details & Reschedule (`activeSidePanel === 'details'`, `size="standard"`)**:
   - **Tab A (`detailsTab === 'details'`, Read-Only Smooth Scroll + 6-State Workflow)**:
     - **6-Button Status Lifecycle Grid**: `Booked` (`booked`), `Confirmed` (`confirmed`), `Checked In` (`checked_in`), `In Chair` (`in_chair`, `.salon-active-shimmer-teal`), `Completed` (`completed` → immediately transitions inspector to Mode 3 `complete` Integrated POS Checkout panel), `Cancelled` (`cancelled`, rose highlight).
     - **Dossier Summary Card**: `Service`, `Stylist & Station`, `Scheduled Time ({durationMinutes} mins)`, `Service Fee (₹{price})`, `Client Phone` (`tel:` link), `Notes`, and `Reschedule` button.
     - **Footer**: `[Send WhatsApp]`, `<Trash2 />` Delete (`SalonConfirmDialog` → `DELETE /api/salon/appointments/:id`), `[Close]`.
   - **Tab B (`detailsTab === 'reschedule'`, Zero-Scroll `SalonPagedForm`)**:
     - `Date` (`SalonDatePicker` with `disableClosedDates` & holiday markers), `Start Time` (`SalonTimePicker` with conflict-aware `isTimeDisabled`), `QuarterHourIntervalPicker` (`:00|:15|:30|:45`), `DurationPresetPicker` (`15m|30m|45m|60m|90m|120m` + custom minutes), `Assigned Stylist` (`SalonSelect` with `hoverHighlightTone="mint"`).
     - Submit: `Update` → `PUT /api/salon/appointments/:id`.
2. **Mode 2 — Book Appointment (`activeSidePanel === 'booking'`, `size="wide"`, Zero-Scroll `SalonPagedForm`)**:
   - **Calm Amber Conflict Banner**: If the chosen stylist/time overlaps an existing booking, displays a calm banner with a 1-click `[Use {nextFreeBookingSlot}]` chip.
   - **Paged Form Inputs**:
     - `Client Name *` (`clientName`, text, required, live CRM autocomplete dropdown `renderClientSuggestions` auto-filling phone).
     - `WhatsApp Phone *` (`clientPhone`, tel, required, `+91` 10-digit validation).
     - `Services *` (`serviceId`, `SalonSelect` with `hoverHighlightTone="mint"`, grouped by `<optgroup>` category; selecting a service auto-populates `price`, `durationMinutes`, and suggests an available specialist).
     - `Stylist *` (`stylistName`, `SalonSelect` with `hoverHighlightTone="mint"`, marks `off_duty` stylists disabled).
     - `Date *` (`SalonDatePicker` with `Today` / `Tomorrow` quick chips, `disableClosedDates`, `getDateStatus`).
     - `Exact Start Time *` (`SalonTimePicker` 3-column 12h conflict picker).
     - `Hourly Jump Availability` (`08:00`..`20:00` 13-button grid: open white, partially booked teal jumping to `firstOpenInHour`, fully occupied strikethrough).
     - `QuarterHourIntervalPicker` (`:00`, `:15`, `:30`, `:45`).
     - `DurationPresetPicker` (`15m`, `30m`, `45m`, `60m`, `90m`, `120m` + custom minutes input).
     - `Styling Notes / Preferences` (`notes`, text).
   - **Submit**: `Confirm ₹{price}` → `POST /api/salon/appointments` (triggers WhatsApp booking confirmation & queues 2-hour reminder if booked >5h ahead).
3. **Mode 3 — Visit Completion & Integrated POS Checkout (`activeSidePanel === 'complete'`, `size="wide"`, `SalonScheduleCompletionPosPanel.tsx`)**:
   - **Phase 1 (`phase === 'pos'`, Zero-Scroll `SalonPagedForm` across 2 pages)**:
     - **Page 1 (`Bill & Extras`)**: Client summary card with Prepaid Wallet balance badge; Line items list (each item has inline stylist attribution `SalonSelect` showing `{commissionRate}% comm`, quantity `- / +` stepper, line total `₹`, remove `<Trash2 />`); `Add Extra Service or Retail Product` (`SalonSelect` with `Services` and `Retail Products (In Stock)` optgroups + `[+ Add]` button).
     - **Page 2 (`Payment`)**: `Discount` input with `₹` (fixed) / `%` (percentage) toggle; 18% GST Tax Summary (`Subtotal`, `Discount`, `GST (9% CGST + 9% SGST)`, `Grand Total`); `Payment Mode` 5-button grid (`UPI`, `Cash`, `Card`, `Wallet`, `Split`); when `UPI`: displays merchant VPA + `[Show QR]` amount-locked `SalonQrSvg`; when `Split`: 2×2 grid for `Cash (₹)`, `UPI (₹)`, `Card (₹)`, `Wallet (₹)` with `[Auto-Fill Remaining]`; `[Skip Billing]` option; Submit: `Pay ₹{grandTotal} & Continue` → `POST /api/salon/invoices`.
   - **Phase 2 (`phase === 'review'`, Post-Visit Receipt, Review & Follow-Up Inspector)**:
     - Paid Tax Receipt Card: Invoice ID, payment mode, itemized lines, CGST/SGST/Grand Total, `[WhatsApp Bill]` (`POST /api/salon/invoices/:id/send-whatsapp`) and `[Print]` thermal receipt buttons.
     - `Thank You & Review` Action Selector (`SalonSelect` with 6 completion workflows):
       1. `review_and_thank_you`: *Send Thank You & Google Review Link (WhatsApp)*
       2. `thank_you_only`: *Send Thank You Note Only (WhatsApp)*
       3. `complete_all_three`: *Schedule Follow-Up + Thank You + Review Link*
       4. `followup_and_review`: *Schedule Follow-Up + Google Review Link*
       5. `schedule_followup`: *Schedule Next Follow-Up Appointment*
       6. `complete_only`: *Complete Visit Only (No WhatsApp)*
     - Conditional Follow-Up Scheduler: Quick presets (`2 Weeks`, `1 Month`, `3 Months`), `SalonDatePicker`, `SalonTimePicker`, `Follow-Up Service` input.
     - Conditional `Google Review Link` input with `[Save default]` (`PUT /api/salon/schedule/settings`) + editable WhatsApp message preview.
     - Footer: `[Back to POS]` (if billing skipped) + `[Send & Finish]` / `[Finish Visit]` (`PATCH /api/salon/appointments/:id/status`).
4. **Mode 4 — Send Self-Booking Link (`activeSidePanel === 'dispatch'`, `size="standard"`, `SalonPagedForm`)**:
   - Inputs: `Client Name` (with CRM autocomplete), `WhatsApp Phone *` (`+91`), `Service (Optional)` (`SalonSelect`), `Stylist (Optional)` (`SalonSelect`), `Booking Link Preview` (`${origin}/book/${slug}`) with `[Copy]` and `[Open]`.
   - Submit: `Send Link` → `POST /api/salon/appointments/send-booking-link`.
5. **Mode 5 — Working Days & Holidays (`activeSidePanel === 'holidays'`, `size="standard"`, `SalonPagedForm`)**:
   - Page 1 (`Weekly Off & Add Holiday`): 7-day toggle grid (`Mon..Sun`, default Monday weekly off) + `Add Specific Holiday Date` (`SalonDatePicker`, `Holiday name`, `Full Day` | `Half Day / Timing` toggle, conditional `Closed From` & `Closed To` `SalonTimePicker` with `Morning (09:00–14:00)` and `Afternoon (14:00–20:00)` presets, `[+ Add Holiday]`).
   - Page 2 (`Configured Holidays`): List of configured full/half-day holidays with `<Trash2 />` delete → `PUT /api/salon/schedule/settings`.

---

### MODULE 3: Clients CRM & Chemical Formula Vault (`clients`)
- **Source Files**: `web/src/components/salon/clients/SalonClientsView.tsx`, `kernel-os/src/models/salon/SalonClient.ts`.

#### 3.1 Collapsible KPI Strip (`4 Cards`)
1. **`Total Clients`**: `summaryStats.totalClients` | Sublabel: `{totalVisitsAll} visits recorded` (click selects `'All'`).
2. **`VIP & Tier Members`**: Count of clients where `segment === 'VIP' || membershipTier in ['Platinum', 'Gold']` | Sublabel: `₹{totalRevenueAll} lifetime spend` (click filters `'VIP'`).
3. **`Follow-Up Due`**: Count of clients in `'At-Risk'` or `'Inactive'` segments | Sublabel: `Tap to review inactive clients` (click filters `'At-Risk'`).
4. **`Active Packages`**: Total active prepaid passes across clients | Sublabel: `{remainingPackageSessions} sessions remaining` (click navigates to `loyalty` → `active_packages`).

#### 3.2 Toolbar & Left Filter Drawer
- **Toolbar**: `SalonFiltersToggleButton`, `SalonToolbarSearch` (`"Search name, phone, formula"`), `SalonListPagination`, `SalonToolbarOverflowMenu` (`Refresh client records`, `List View | Grid View` toggle, default `'grid'`), Primary CTA `+ Add Client` (hidden when `panelMode === 'form' && !editingClient`).
- **Left Filter Drawer Sections**:
  1. **`Client Segment`** (**Open by default: `true`**): `All Clients`, `VIP`, `Regular`, `Follow-Up` (`At-Risk` + `Inactive`), `New` (with counts).
  2. **`Sort`** (**Open by default: `true`**): `Recent Visit` (`lastVisit`), `Lifetime Spend` (`totalSpent`), `Total Visits` (`totalVisits`), `Loyalty Points` (`loyaltyPoints`), `Name (A–Z)` (`name`), `Allergy Alerts First` (`alerts`).

#### 3.3 Table View & Card Grid View
- **Table View (`<th>`)**:
  - `Client` (sortable, left-aligned: Name, `<ShieldAlert />` if `patchTestAlert`, Membership Tier pill, plus `@container` merged `Phone:`, `Segment:`, `Stylist:`) | `Segment` (`@[640px]`) | `Phone` (`@[720px]`) | `Visits` (`@[800px]`, sortable) | `Stylist` (`@[880px]`) | `Last Visit` (`@[960px]`, sortable) | `Spend` (sortable `₹{totalSpent}`) | `Actions` (`<MessageSquare />` WhatsApp, `<Edit2 />` Edit).
- **Card Grid View (`1 -> 2 @[560px] -> 3 @[900px]`)**:
  - Card Header: Client Name, Membership Tier badge, Phone · Preferred Stylist, Segment badge.
  - Card Body: Amber `patchTestAlert` callout box (if present), `Color Formula` box (`colorFormulaNotes`, `max-h-14 overflow-y-auto`), `Last visit: {date}`.
  - Card Footer (`mt-auto pt-2.5 border-t`): `₹{totalSpent} · {totalVisits} visits · {passes} pass` + `<MessageSquare />` WhatsApp, `<Edit2 />` Edit, `<ChevronRight />` Inspect.

#### 3.4 Right Split Inspector & Operational Drawers (`surface="slate"`, `size="standard"`)
1. **Mode 1 — Client 360 Read-Only Dossier (`panelMode === 'details'`, `panelKey="details-${id}"`, Smooth Vertical Scroll)**:
   - Header: Client Name, Segment badge, `{membershipTier} Tier · Stylist {preferredStylist}`, `<Edit2 />` Edit & `<X />` Close.
   - Contact Links (`tel:`, `mailto:`) + Primary Action Row: `[Book Appointment]` (jumps to Schedule with client prefilled) and `[Send WhatsApp]`.
   - 2×2 Metrics Grid: `Total Visits`, `Lifetime Spend (₹)`, `Loyalty Points ({pts} pts)`, `Last Visit`.
   - `Clinical & Styling Profile`:
     - `Scalp & Allergy Alert` (`patchTestAlert` amber card).
     - `Color Formula Recipe` (`colorFormulaNotes` card).
     - `Consultation Notes` (`generalNotes` card).
     - `Focus` keywords (`tags`).
   - `Active Packages`: Progress bars (`{remainingSessions}/{totalSessions} left`, `Expires {expiryDate}`).
   - `Treatment History` + Collapsible Inline **`+ Record Visit`** sub-form (`Service Preset` `SalonSelect`, `Service Performed *` text, `Bill Amount (₹) *` number, `Stylist` `SalonSelect`, `Color Formula Used` text, `Session Notes` text → `POST /api/salon/clients/:id/treatment`).
   - Footer: Two-step non-blocking delete (`[Delete Profile]` → `[Cancel]` / `[Confirm Delete]` calling `DELETE /api/salon/clients/:id`) + `[Edit Profile]`.
2. **Mode 2 — Add / Edit Client Form (`panelMode === 'form'`, `panelKey="form-${id|'new'}"`, Zero-Scroll `SalonPagedForm`)**:
   - Inputs:
     1. `Client Name *` (`name`, text, required)
     2. `WhatsApp Phone *` (`phone`, tel, required, `data-salon-phone="true"`, default `'+91 '`)
     3. `Email Address` (`email`, email)
     4. `Segment` (`segment`, `SalonSelect`: `New`, `Regular`, `VIP`, `Follow-Up Due (At-Risk)`, `Inactive`)
     5. `Membership Tier` (`membershipTier`, `SalonSelect`: `None`, `Silver`, `Gold`, `Platinum`)
     6. `Gender` (`gender`, `SalonSelect`: `Female`, `Male`, `Other`)
     7. `Preferred Stylist` (`preferredStylist`, `SalonSelect`: `No Preference` + `liveStylists`)
     8. `Allergy Alert` (`patchTestAlert`, text, e.g. `"PPD / Ammonia sensitivity"`)
     9. `Profile Keywords` (`tagsInput`, comma-separated text)
     10. `Color Formula Notes` (`colorFormulaNotes`, text, e.g. `"L'Oréal Majirel 7.1 + 20 Vol"`)
     11. `Client Notes` (`generalNotes`, textarea, rows `2`)
   - Submit: `Create Client` (`POST /api/salon/clients`) / `Save Changes` (`PUT /api/salon/clients/:id`).

---

### MODULE 4: Service Menu (`services`)
- **Source Files**: `web/src/components/salon/services/SalonServicesView.tsx`, `kernel-os/src/models/salon/SalonService.ts`.

#### 4.1 Collapsible KPI Strip (`4 Cards`)
1. **`Total Treatments`**: `services.length` | Sublabel: `{allCategories.length} categories active` (click resets filters).
2. **`Avg Service Price`**: `₹{avgPrice}` | Sublabel: `Sort by highest price` (click sets `sortBy = 'price_desc'`).
3. **`Avg Duration`**: `{avgDuration}m` | Sublabel: `{quickCount} quick (≤45m)` (click sets `durationScope = 'quick'`).
4. **`Service Categories`**: `allCategories.length` | Sublabel: `Add new treatment` (click opens Add Service drawer).

#### 4.2 Toolbar & Left Filter Drawer
- **Toolbar**: `SalonFiltersToggleButton`, `SalonToolbarSearch` (`"Search treatments"`), `SalonListPagination`, `SalonToolbarOverflowMenu` (`Refresh Service Catalog`, `Table View | Grid View` toggle, default `'grid'`), Primary CTA `+ Add Service` (hidden when `isModalOpen && !editingService`).
- **Left Filter Drawer Sections**:
  1. **`Categories`** (**Open by default: `true`**): `All Categories`, `Haircuts & Styling`, `Hair Color & Balayage`, `Keratin & Hair Spa`, `Skin & Facials`, `Nails & Manicure`, `Bridal & Grooming` + dynamic custom categories (with counts).
  2. **`Duration`** (**Open by default: `false`**): Segmented control `All | Quick ≤45m | 60m+`.
  3. **`Sort`** (**Open by default: `true`**): `Default Order`, `Price: Low to High`, `Price: High to Low`, `Duration: Shortest First`, `Name: A–Z`.

#### 4.3 Table View & Card Grid View
- **Table View (`<th>`)**:
  - `Treatment` (left-aligned: Name, scrollable description, `@container` merged `Category:` & `Duration:`) | `Category` (`@[620px]`) | `Duration` (`@[720px]`, `{durationMinutes} mins`) | `Price` (`₹{price} tabular-nums`) | `Actions` (`[Book]`, `<Share2 />` Share booking link, `<Edit2 />` Edit, `<Trash2 />` Delete via `SalonConfirmDialog`). *(Note: `Stylist Share` commission column is intentionally omitted from the Service Menu table and managed in Staff & Payroll).*
- **Card Grid View (`1 -> 2 @[580px] -> 3 @[880px] -> 4 @[1180px]`)**:
  - Header: Category pill, Treatment Name, top-right `<Share2 />`, `<Edit2 />`, `<Trash2 />`.
  - Body: Treatment description (`max-h-14 overflow-y-auto`).
  - Footer: `{durationMinutes} mins` | `₹{price}` + `[Book]` button.

#### 4.4 Right Operational Drawers (`surface="slate"`, Zero-Scroll `SalonPagedForm`)
1. **Mode 1 — Direct Service Booking (`panelKey="service-book-${id}"`, `size="wide"`)**:
   - Inputs: `Client Name *`, `WhatsApp Phone *` (`data-salon-phone="true"`), `Services *` (`SalonSelect` grouped by category), `Stylist *` (`SalonSelect`), `Date *` (`SalonDatePicker` with `Today` & `Tomorrow` chips), `Time Slot *` (12-hour slot grid from `08:00–20:00`, dimming occupied slots), `Styling Notes / Preferences` (`notes`).
   - Submit: `Confirm ₹{price}` → `POST /api/salon/appointments`.
2. **Mode 2 — Add / Edit Service (`panelKey="service-form-${id|'new'}"`, `size="compact"`)**:
   - Inputs:
     1. `Service Name *` (`name`, text, required)
     2. `Category *` (`category`, `SalonSelect`, default `'Haircuts & Styling'`)
     3. `Duration (Mins) *` (`durationMinutes`, number, min `5`, step `5`, default `45`)
     4. `Price (₹) *` (`price`, number, min `0`, step `50`, default `850`)
     5. `Description / Treatment Notes` (`description`, textarea, rows `2`)
   - Submit: `Create Service` (`POST /api/salon/services`) / `Save Changes` (`PUT /api/salon/services/:id`).

---

### MODULE 5: Staff, Shifts, KYC Vault & 9h/48h Statutory Attendance (`staff`)
- **Source Files**: `web/src/components/salon/staff/SalonStaffView.tsx`, `SalonStaffDossierPanel.tsx`, `SalonAttendanceInspectorPanel.tsx`, `buildSalonStaffFormBlocks.tsx`, `SalonDocumentPreviewModal.tsx`, `salonStaffHelpers.ts`, `kernel-os/src/models/salon/SalonStaff.ts`, `kernel-os/src/models/salon/SalonAttendance.ts`.

#### 5.1 Collapsible KPI Strip (`4 Cards`)
1. **`Total Team & KYC`**: `{totalStaffCount} · {kycVerifiedCount} KYC Verified` (verified when Aadhaar >= 12 digits & valid 10-char PAN) | Sublabel: `Open statutory staff directory`.
2. **`On Duty Today`**: `{onDutyCount} / {totalStaffCount}` | Sublabel: `{inChairCount} On Chair · {availableCount} Available`.
3. **`Daily Punch & Attendance`**: `{present} Present · {late} Late · {absent} Off/Leave` | Sublabel: `Shifts & leave ledger ({dateWindow})`.
4. **`9h / 48h Shift Compliance`**: `{compliantStaffCount}/{totalStaffCount} Within Cap` | Sublabel: `{totalOvertimeHours}h total overtime logged` (Indian Shops & Establishments Act 9h/day & 48h/week cap).

#### 5.2 Sub-Pages & Upper Workspace Toolbar
- **Leading Segmented Control (`SalonSegmentedControl`)**:
  1. **`Roster`** (`roster`)
  2. **`Attendance & Shifts`** (`attendance`)
- **Search Bar**: `"Search stylist, PAN, station"` (on `Roster`) / `"Search attendance, leave, role"` (on `Attendance & Shifts`).
- **Trailing Controls**: `SalonListPagination`, `SalonToolbarOverflowMenu` (`Open Payroll & Commissions`, `Refresh Staff & Attendance`, `Table View | Grid View` toggle on Roster), Primary CTA `+ Add Stylist` (hidden when `panelMode === 'form' && !editingStaff`).

#### 5.3 Sub-Page Reactive Left Filter Drawer (Only `#1` Open by Default)
- **When `activeTab === 'roster'`**:
  1. **`Floor Status`** (**Open by default: `true`**): `All Staff`, `Available`, `On Chair`, `On Break`, `Off Duty` (with live counts).
  2. **`Employment & KYC`** (**Open by default: `false`**): Employment Type (`All Types | Full-Time | Part-Time | Consultant`) + KYC Status (`All KYC | Verified | Pending`).
  3. **`Role & Specialization`** (**Open by default: `false`**): `All Roles` + active salon roles with counts.
- **When `activeTab === 'attendance'`**:
  1. **`Date & Financial Year`** (**Open by default: `true`**): `All Dates`, `Specific Date` (`Today`/`Yesterday` + `SalonDatePicker`), `Date Range` (`7D`/`30D`/`90D` + From/To `SalonDatePicker`), `Financial Year` (`FY 2026–27 (Current)`..`FY 2023–24` + `Full | Q1 | Q2 | Q3 | Q4`).
  2. **`Attendance Status`** (**Open by default: `false`**): `All Punches`, `Present`, `Late`, `Half Day`, `On Leave`, `Weekly Off`, `Absent (LOP)`.
  3. **`9h / 48h Compliance`** (**Open by default: `false`**): `All`, `<= 9h`, `> 9h OT`.
  4. **`Role & Specialization`** (**Open by default: `false`**): `All Roles` + active salon roles.

#### 5.4 Center Views across Sub-Pages
- **Sub-Page 1: `Roster` — Table View (`<th>`)**:
  - `Stylist & Contact` (left-aligned: Avatar, Name, Emp Code, Phone, Email, merged columns when narrow) | `Role & Credentials` (`@[640px]`: Role, Specialties, Academy/Degree) | `Station & Shift` (`@[860px]`: Chair Number, Shift Window `start–end`, Weekly Off Day) | `Salary & Commission` (`@[980px]`: Fixed Gross `₹`, Commission summary) | `KYC & Leaves` (`@[1120px]`: KYC Verified/Pending badge, Leave balance `EL/CL/SL`) | `Status` (`Available | On Chair | Break | Off Duty`) | `Actions` (`<ListChecks />` View Dossier, `Clock In` / `Clock Out`, `<Edit2 />` Edit, `<Trash2 />` Archive).
- **Sub-Page 1: `Roster` — Card Grid View (`1 -> 2 @[520px] -> 3 @[860px] -> 4 @[1180px]`)**:
  - Header: Avatar/Photo initials, Stylist Name, Role, Floor Status badge.
  - Body (2×2 Statutory Grid): `Station & Off` (`Nail Bar 1 · Wed Off`), `Shift Window` (`11:00–21:00`), `Fixed & Comm` (`₹25,000 · 18% All Services`), `KYC & Leaves` (`KYC OK · EL 15/CL 12`), Phone + Employment Type (`Full-Time`), Specialties chips.
  - Footer: `Clock In` / `Clock Out` button + `<ListChecks />` Dossier, `<Edit2 />` Edit, `<Trash2 />` Delete.
- **Sub-Page 2: `Attendance & Shifts` — Table View (`<th>`)**:
  - `Stylist & Role` (left-aligned) | `Date & Shift` (`@[560px]`: Date, Shift `start–end`, break mins) | `Check-In` (`@[680px]`) | `Check-Out` (`@[840px]`) | `Hours & 9h Cap` (`@[960px]`: Net worked hours, `+Xh OT` badge if >9h) | `Status & Leave` (inline `SalonSelect` allowing 1-click status change: `Present`, `Late`, `Half Day`, `On Leave`, `Weekly Off`, `Absent`) | `Actions` (`<ListChecks />` Edit Timecard, `Clock In` / `Re-Clock In` / `Clock Out`).

#### 5.5 Right Split Inspector & Operational Drawers (`surface="slate"`, `size="wide"`)
1. **Mode 1 — Staff 4-Tab Statutory Dossier (`SalonStaffDossierPanel.tsx`, `panelKey="staff-dossier-${id}"`, Read-Only Smooth Vertical Scroll)**:
   - **Header**: Avatar/Photo, Name, Role, `EMP-SLN-XXX`, Floor Status badge, `KYC Verified` badge (no duplicate Live Floor Status button bar inside the dossier).
   - **4 Segmented Tabs (`SalonSegmentedControl`)**:
     - **Tab 1 (`Overview`)**: `Shift & Roster Schedule` (`Shift Window`, `Net Hours & Break`, `Weekly Off Day`, `Employment Type`, `Joining Date`, `9h / 48h Weekly Check`), `Direct Contact & Specialties` (`Phone` with `Call` link, `Email`, Specialties chips).
     - **Tab 2 (`Statutory`)**: `Indian KYC & Tax Identifiers` (`Aadhaar Number`, `PAN Number`, `Father's / Spouse's Name`, `Date of Birth & Gender`, `Blood Group & Marital Status`), `Residential & Permanent Address`, `Emergency SOS Contact` (`Name`, `Relation`, `Phone`).
     - **Tab 3 (`Docs & Exp`)**: `Education & Beauty Academy` (`Degree / Qualification`, `Cosmetology Academy & Certs`, `License Number`), `Prior Salon Experience` (`Previous Salon`, `Last Role`, `Total Years Exp`), `KYC & HR Document Vault` (6 document slots: `Aadhaar Card`, `PAN Card`, `Appointment Letter`, `Police Verification`, `Academy Certificates`, `Passport Photo` — each with inline Preview `<FileText />` opening `SalonDocumentPreviewModal.tsx` and direct `Upload` / `Replace` file picker).
     - **Tab 4 (`Pay & Leave`)**: `Annual Leave Ledger` (`Earned Leave EL`, `Sick Leave SL`, `Casual Leave CL`, `Loss of Pay LOP`), `Indian Salary & Commission Terms` (`Fixed Monthly Gross`, `Basic Wage (50% Statutory Rule)`, `HRA + Other Allowances`, `Service Commission` + non-stacking category/service overrides, `Statutory Deductions PT/TDS/EPF/ESIC`), `Bank & UPI Disbursement Details` (`Bank Name`, `IFSC Code`, `Account Number`, `UPI ID`), and `[Open Monthly Payroll & Payslips]` shortcut button.
   - **Pinned Footer**: `[Archive]` (`SalonConfirmDialog` → `DELETE /api/salon/staff/:id`) + `[Edit Full Profile]`.
2. **Mode 2 — 4-Page Staff Onboarding & Edit Form (`buildSalonStaffFormBlocks.tsx`, `panelKey="staff-form-${id|'new'}"`, Zero-Scroll `SalonPagedForm`)**:
   - **Page 1 (`Personal Details`)**: `Full Name (As Per Aadhaar) *`, `Mobile Phone *` (`data-salon-phone="true"`), `Father's / Spouse's Name`, `Date of Birth` (`SalonDatePicker`), `Gender` (`Female | Male | Other`), `Blood Group` (`A+ | A- | B+ | B- | O+ | O- | AB+ | AB-`), `Residential Address`, `Emergency Contact Name`, `Relation`, `SOS Phone`.
   - **Page 2 (`Role & Shifts`)**: `Role & Designation *` (`SalonSelect`), `Assigned Chair / Suite *` (`SalonSelect`), `Employment Type` (`Full-Time | Part-Time | Consultant`), `Joining Date` (`SalonDatePicker`), `Shift Start Time` & `Shift End Time` (`SalonTimePicker`), `Weekly Off` (`Monday..Sunday`), `Work Email`, `Emp Code`, `Specialties (Comma Separated)`, `Break (m)` (number, default `60`).
   - **Page 3 (`Salary, Bank & KYC`)**: `Monthly Gross (₹)`, `All Services Comm (%)` (optional base rate), `Specific Service / Category Overrides` (`SalonStaffCommissionRuleBuilder` — add non-stacking category or individual service commission rules), Editable Salary Split (`Basic Wage (₹)`, `HRA (₹)`, `Allowances (₹)` with 1-click `50/30/20` Code on Wages auto-split button), `Bank Name`, `IFSC Code`, `Account Number`, `UPI ID`, `Aadhaar Number *` (12 digits), `PAN Number *` (10 chars).
   - **Page 4 (`Tax, Leaves & Docs`)**: `Prof. Tax (₹)` (default `200`), `TDS Rate (%)`, `EPF (12%)` toggle, `ESIC (0.75%)` toggle, `Earned Leave / Yr` (`15`), `Sick Leave / Yr` (`12`), `Casual Leave / Yr` (`12`), `Academy / Cert`, `Prev Salon`, `Exp (Yrs)`, 6-slot `KYC & HR Documents` base64/R2 uploader (`aadhaarCard`, `panCard`, `appointmentLetter`, `policeVerification`, `certificates`, `profilePhoto`).
   - **Submit**: `Onboard Stylist` (`POST /api/salon/staff`) / `Save Profile Changes` (`PUT /api/salon/staff/:id`).
3. **Mode 3 — Attendance Timecard Inspector (`SalonAttendanceInspectorPanel.tsx`, `panelKey="staff-att-${id}"`)**:
   - Displays 9h/48h Statutory Shift Compliance Banner + inputs for `Shift Date` (`SalonDatePicker`), `Attendance Status` (`SalonSelect`: `Present | Late | Half_Day | On_Leave | Weekly_Off | Absent`), conditional `Deduct From Staff Leave Ledger` (`CL | SL | EL | LOP`), `Check-In` (`SalonTimePicker`), `Check-Out` (`SalonTimePicker`), `Break (m)`, `Manager / Shift Notes` → `PUT /api/salon/attendance/:id`.

---

### MODULE 6: Payroll, Commissions & Statutory Payslips (`payroll`)
- **Source Files**: `web/src/components/salon/payroll/SalonPayrollView.tsx`, `kernel-os/src/core/salon/salonStaffPayrollEngine.ts`, `kernel-os/src/models/salon/SalonPayroll.ts`.

#### 6.1 Collapsible KPI Strip (`4 Cards`)
1. **`Net Payroll Pool ({Month})`**: `₹{summary.totalNetPayoutPool}` | Sublabel: `{paidCount} of {totalStaff} payslips settled`.
2. **`Fixed Salary (50% Basic)`**: `₹{summary.totalFixedBase}` | Sublabel: `Statutory Basic ₹{totalBasicWage} + HRA`.
3. **`Service & Retail Commissions`**: `₹{summary.totalCommissionsPayable}` | Sublabel: `Service ₹{totalServiceCommission} · Retail ₹{totalProductCommission}`.
4. **`Statutory Deductions & LOP`**: `₹{summary.totalDeductions}` | Sublabel: `PT · EPF · ESIC · TDS · Loss of Pay`.

#### 6.2 Toolbar & Left Filter Drawer (Only `#1` Open by Default)
- **Toolbar**: `SalonFiltersToggleButton`, `SalonToolbarSearch` (`"Search staff, PAN, bank, UPI"`), inline Month `SalonSelect` (when filter drawer is undocked), `SalonListPagination`, `SalonToolbarOverflowMenu` (`Export Indian Payroll CSV`, `Open Staff & Shifts`, `View Logged Expenses`, `Recalculate Live Commissions` calling `POST /api/salon/payroll/generate`, `Table View | Grid View` toggle, default `'table'`), Primary CTA `Approve Drafts ({draftCount})` (`POST /api/salon/payroll/approve-all`, shown when `draftCount > 0`).
- **Left Filter Drawer Sections**:
  1. **`Payroll Month`** (**Open by default: `true`**):
     - **Year Stepper Bar**: `< {pickerYear} >` (`<ChevronLeft />` `Previous year` clamped at `2000`, centered `tabular-nums` year label, `<ChevronRight />` `Next year` with `data-tahoe-tooltip`).
     - **12-Month Grid (`grid-cols-4`)**: 1-click buttons for `Jan` through `Dec` setting `selectedMonth = "${pickerYear}-${mm}"`.
  2. **`Settlement Status`** (**Open by default: `false`**): `All Payslips`, `Draft Calculation`, `Approved Ready`, `Paid / Disbursed` (with live counts).
  3. **`Employment Type`** (**Open by default: `false`**): `All Types`, `Full-Time`, `Part-Time`, `Consultant`.
  4. **`Role & Department`** (**Open by default: `false`**): `All Roles` + role counts.

#### 6.3 Table View & Card Grid View
- **Table View (`<th>`)**:
  - `Stylist & Payout Account` (left-aligned: Name, Emp Code, Role, Bank/UPI summary) | `Service & Retail Comm.` (`@[640px]`: Total comm `₹`, service count + retail count) | `Fixed (50% Basic + HRA)` (`@[760px]`: Salary Base `₹`, Basic `₹` + HRA `₹`) | `Statutory & LOP` (`@[880px]`: Total deductions `₹`, EPF/ESIC/PT/TDS/LOP tags) | `Attendance & OT` (`@[1040px]`: Present/Working days, LOP days, `+Xh OT` & `2x OT Pay ₹`) | `Net Payable` (`₹{netPayable} tabular-nums`) | `Status` (`Draft | Approved | Paid`) | `Payslip` (`<ListChecks />` Inspect Payslip & Disburse, `<Printer />` Print Payslip).
- **Card Grid View (`1 -> 2 @[520px] -> 3 @[860px] -> 4 @[1180px]`)**:
  - Header: Staff Name, Role · Station, Status badge.
  - Body (2×2 Financial Grid): `Fixed (50% Basic)`, `Svc + Retail Comm`, `Statutory & LOP Ded.`, `Net Payable`.
  - Footer: Bank/UPI · Payment Mode + `<ListChecks />` Inspect & `<Printer />` Print.

#### 6.4 Right Split Inspector (`panelKey="payroll-slip-${id}"`, `surface="slate"`, `size="wide"`)
- **2 Segmented Tabs (`SalonSegmentedControl`)**:
  1. **Tab 1 — `Payslip & Splits` (Read-Only Smooth Vertical Scroll)**:
     - **Earnings & Deductions Ledger Card**: Itemized `Basic Wage (50% Statutory)`, `HRA Allowance`, `Other Allowances`, `Service Commissions ({serviceCount} visits)`, `Retail Product Commissions ({productCount} units)`, `2x Overtime Pay ({overtimeHours}h)`, `Performance Bonus / Incentive` → `Gross Earnings`; minus `EPF Employee (12%)`, `ESIC Employee (0.75%)`, `Professional Tax (PT)`, `TDS ({tdsRate}%)`, `Loss of Pay ({lopDays}d)`, `Salary Advance Recovery` → `Net Payable`.
     - **Employer Statutory Contribution Note**: Displays `Employer EPF (12%)` & `Employer ESIC (3.25%)`.
     - **Payout Destination & Statutory ID Card**: Bank Name, Account Number, IFSC, UPI ID, PAN Number, Attendance summary (`Present`, `Late`, `Paid Leave`, `Weekly Off`, `LOP`).
     - **Attributed Service & Retail Lines (`attributedItems`)**: Every invoice line item credited to this staff member during the month (`Date`, `Service/Product Name`, `Bill Amount ₹`, `Applied Rate %`, `Commission Earned ₹`).
  2. **Tab 2 — `Adjust & Disburse` (Operational Action Form)**:
     - If `status === 'paid'`, shows a settled banner with UTR reference, linked Expense ID, and a `[Reopen]` button.
     - **Payroll Adjustments Card**: `Bonus / Incentive (₹)`, `Advance Recovery (₹)`, `2x Overtime Pay (₹)`, `TDS Deduction (%)` + `[Save Adjustments & Approve]` (`PUT /api/salon/payroll/:id`).
     - **Disbursement & Expense Sync Card**: `Payment Mode` (`SalonSelect`: `NEFT / IMPS`, `UPI Transfer`, `Cash Voucher`, `Cheque`), `UTR / Reference ID` (text), `Disbursement Note` (text).
- **Pinned Footer**: `[Print Payslip]` (opens formatted Indian statutory payslip print window) + `[Settle & Pay]` / `[Disburse & Log Expense]` (`POST /api/salon/payroll/:id/pay` — marks payslip `paid` and auto-creates/updates the linked `SalonExpense` record).

---

### MODULE 7: Point of Sale (POS) & Dynamic Multi-Tender Checkout (`pos`)
- **Source Files**: `web/src/components/salon/pos/SalonPOSView.tsx`, `kernel-os/src/models/salon/SalonInvoice.ts`.

#### 7.1 Collapsible KPI Strip (`4 Cards`)
1. **`Sellable Catalog`**: `services.length + retailProducts.length` | Sublabel: `{services.length} services · {retailProducts.length} retail`.
2. **`Active Cart`**: `₹{totalAmount}` | Sublabel: `{totalCartQuantity} item(s) ready for billing` (or `Tap an item below to start`).
3. **`Staff On Duty`**: `staffList.length` | Sublabel: `Filter treatments by stylist`.
4. **`GST & Discount`**: `₹{Math.round(cgstAmount + sgstAmount)}` | Sublabel: `18% GST · -₹{discountAmount} off` (or `18% GST auto-calculated`).

#### 7.2 12-Column Split Register Architecture (`@[820px]:grid-cols-12`)
- **Left 7 Columns (`@[820px]:col-span-7`) — Catalog Selector**:
  - **Upper Toolbar (`SalonToolbarBar`)**:
    - Strictly follows **"Pills on Left, Search on Right"**: Leading `SalonSegmentedControl` (`All | Services | Retail`, `equalWidth={false}`) sits left of `SalonToolbarSearch` (`"Search services or retail products"`).
    - Trailing: `SalonListPagination`, `Configure POS` icon button (`<Settings2 />`), `SalonToolbarOverflowMenu` (`Configure POS`, `Refresh Catalog`, `Table View | Grid View` toggle, default `'grid'`).
  - **Category Filter Chips**: Dynamic horizontal chips (`All` + service & retail product categories).
  - **Backbar Exclusion Invariant**: Only `SalonProduct` records with `category === 'Retail'` are sellable in POS; `Professional_Supply` (Backbar) items are excluded.
  - **Catalog Table View (`<th>`)**: `Item & Category` (left-aligned) | `Details` (`@[500px]`: duration mins or stock badge) | `Price` (`₹{price}`) | `Cart` (`+ Add` / quantity stepper).
  - **Catalog Card Grid View (`1 -> 2 @[480px] -> 3 @[780px]`)**: Item Name, Category pill, Duration or Stock badge (`{stockLevel} in stock`), Price `₹`, and 1-click `+ Add` / `- qty +` control.
- **Right 5 Columns (`@[820px]:col-span-5`) — Billing Cart & Cashier**:
  - **Live Floor Queue Bar**: Shows today's `Prev` (2), `On Chair` (all active `in_chair`), and `Next` (2) appointments. Clicking any appointment card links it (`linkedAppointment`), auto-matches the CRM client, and loads the service, assigned stylist, and resolved commission rate into the cart.
  - **Client Mode Switcher**:
    - `Walk-In`: Inputs for `Guest Name` and `Mobile (+91)`.
    - `Client CRM`: `SalonSelect` across all `SalonClient` records showing Membership Tier badge and Prepaid Wallet balance (`₹{walletBalance}`).
  - **Cart Line Items**:
    - Each row displays Item Name, inline Stylist attribution `SalonSelect` (dynamically resolves non-stacking service or retail product `commissionRate`), `{commissionRate}% comm` badge, `- / +` quantity stepper, line total `₹`, and `<Trash2 />` remove button.
  - **Discount & Promo Coupon Engine**:
    - Manual Discount input (`₹` fixed or `%` percentage).
    - Promo Code input + `[Apply]` button calling `POST /api/salon/invoices/validate-coupon` (default seeded coupons in `SalonSettings`: `WELCOME10`, `GLOW10`, `VIP15`, `VIP20`, `THARO500`, `BRIDAL20`).
  - **18% GST Tax Summary**:
    - `Subtotal (₹)`, `Discount (-₹)`, `CGST (9%)`, `SGST (9%)`, `Grand Total (₹ tabular-nums)`.
  - **5-Mode Multi-Tender Payment Selector**:
    - `UPI` (`upi`, includes `[Display QR]` button opening the dynamic UPI QR inspector), `Cash` (`cash`), `Card` (`card`), `Wallet` (`wallet`, deducts from client's prepaid wallet balance), `Split` (`split`, reveals auto-balancing inputs for `Cash (₹)`, `UPI / Card (₹)`, `Wallet (₹)`).
  - **Primary Checkout CTA**: `Complete Checkout • ₹{totalAmount}` → `POST /api/salon/invoices`.

#### 7.3 POS Right Split Inspector (`surface="default"` Exemption, `size="standard"`, 3 Panel Modes)
1. **Mode 1 — Post-Checkout Receipt & Review Dispatch (`panelKey="pos-receipt-${id}"`)**:
   - Tax invoice receipt header, line items, subtotal/discount/9% CGST/9% SGST/Grand Total, **Review & Thank You** card (editable Google Review link + `[Send Thank-You & Review Link]`), `[Send WhatsApp Bill & Receipt]` (`POST /api/salon/invoices/:id/send-whatsapp`), `[Print Thermal]`, `[Done]`.
2. **Mode 2 — Configure POS Merchant Settings (`panelKey="pos-configure"`)**:
   - Inputs: `UPI ID (VPA)` (`upiVpa`), `Payee Display Name` (`branchName`), `GSTIN` (`gstin`), `Branch Address` (`address`) → `PUT /api/salon/schedule/settings`.
3. **Mode 3 — Dynamic Amount-Locked NPCI UPI QR (`panelKey="pos-upi"`)**:
   - Renders `SalonQrSvg` encoding `upi://pay?pa=${upiVpa}&pn=${branchName}&am=${totalAmount}&cu=INR`, `[Copy UPI Link]`, `[Configure]`, `[Close]`.

---

### MODULE 8: Invoices & GST Billing Ledger (`invoices`)
- **Source Files**: `web/src/components/salon/invoices/SalonInvoicesView.tsx`, `kernel-os/src/models/salon/SalonInvoice.ts`.

#### 8.1 Collapsible KPI Strip (`4 Cards`)
1. **`Gross Invoiced`**: `₹{metrics.totalBilled}` | Sublabel: `Across {metrics.count} bills · Show all`.
2. **`GST Collected (18%)`**: `₹{metrics.totalTax}` | Sublabel: `CGST: ₹{half} · SGST: ₹{half}` (click toggles `dateFilterMode = 'fy'`).
3. **`Digital / UPI Share`**: `{metrics.digitalShare}%` | Sublabel: `UPI, Card & Split settlement` (click filters `selectedPaymentMethod = 'upi'`).
4. **`Avg Ticket Size`**: `₹{metrics.avgBill}` | Sublabel: `Sort highest ticket first` (click sets `invoiceSort = 'amount_desc'`).

#### 8.2 Toolbar & Left Filter Drawer
- **Toolbar**: `SalonFiltersToggleButton`, `SalonToolbarSearch` (`"Search invoice #, client, item"`), `SalonListPagination`, `SalonToolbarOverflowMenu` (`Export Invoices CSV`, `Refresh Invoices`, `Table View | Grid View` toggle, default `'table'`), Primary CTA `+ New Bill` (hidden when `isNewBillOpen`).
- **Left Filter Drawer Sections**:
  1. **`Date & Financial Year`** (**Open by default: `true`**): `All Dates`, `Specific Date` (`Today`/`Yesterday` + `SalonDatePicker`), `Date Range` (`7D`/`30D`/`90D` + From/To `SalonDatePicker`), `Financial Year` (`FY 2026–27 (Current)`..`FY 2023–24` + `Full | Q1 | Q2 | Q3 | Q4`).
  2. **`Status`** (**Open by default: `false`**): `All Statuses`, `Paid`, `Refunded`, `Cancelled`.
  3. **`Payment Mode`** (**Open by default: `false`**): `All Modes`, `UPI`, `Card`, `Cash`, `Wallet`, `Split`.
  4. **`Sort`** (**Open by default: `true`**): `Newest First`, `Amount High to Low`, `Amount Low to High`, `Client A to Z`.

#### 8.3 Table View & Card Grid View
- **Table View (`<th>`)**:
  - `Invoice` (left-aligned: Invoice ID, Date/Time, `@container` merged `Payment:`, `Items:`, `Status:` when narrow) | `Client` (center-aligned: Name & Phone) | `Payment` (`@[640px]`: payment method badge) | `Items` (`@[760px]`: line items & attributed stylist summary) | `Amount` (`₹{totalAmount} tabular-nums` + GST note) | `Status` (`@[840px]`: `Paid | Refunded | Pending`) | `Actions` (`<ListChecks />` View Full Bill). *(Note: Standalone `WhatsApp` table column is omitted per design rules; WhatsApp dispatch lives inside the Right Invoice Inspector and Grid Cards).*
- **Card Grid View (`1 -> 2 @[520px] -> 3 @[860px]`)**:
  - Header: Invoice ID, Date/Time, Status badge.
  - Body: Client Name & Phone, itemized summary, Payment mode & Total Amount `₹`.
  - Footer: `Delivered` / `[WhatsApp]` button + `[<ListChecks /> View]` button.

#### 8.4 Right Split Inspector & Operational Drawers (`surface="slate"`)
1. **Mode 1 — New Manual / Quick POS Bill (`panelKey="new-pos-bill"`, `size="wide"`, Zero-Scroll `SalonPagedForm`)**:
   - Inputs: `Client Name *` (with `Set Walk-in` shortcut), `Phone (+91) *` (`data-salon-phone="true"`), `Services & Items` (`SalonSelect` `+ Add service to bill...`, dynamic item cards with Stylist `SalonSelect`, `- / +` qty stepper, remove `<Trash2 />`), `Apply 18% GST (9% CGST + 9% SGST)` checkbox (default `true`), `Discount (₹)` number, `Settlement Method` (`upi | cash | card | split`), `Notes (Optional)`.
   - Submit: `Generate Paid Bill` → `POST /api/salon/invoices`.
2. **Mode 2 — Tax Invoice Receipt Inspector (`panelKey="invoice-${id}"`, `size="standard"`, Read-Only Smooth Vertical Scroll)**:
   - Store Header: Branch Name, `GSTIN`, `SAC: 999721` (Beauty & Physical Well-Being Services), Address.
   - Billed To & Settlement Metadata: Client Name, Phone, Payment Method, Split breakdown (if `split`), Timestamp.
   - Itemized Line Items Table: Item Name, Type (`Service`/`Product`), Attributed Stylist & Commission %, Qty × Unit Price, Line Total.
   - Tax & Discount Summary: `Subtotal`, `Discount`, `CGST (9%)`, `SGST (9%)`, `Grand Total`.
   - Governance Action: `Void / Mark as Refunded` button (`PATCH /api/salon/invoices/:id/status`).
   - Pinned Footer: `[Send WhatsApp Bill to Client]` (`POST /api/salon/invoices/:id/send-whatsapp`), `[Print Receipt]`, `[Done]`.

---

### MODULE 9: Inventory, Dual-Channel Stock & Auto-Restock Engine (`inventory`)
- **Source Files**: `web/src/components/salon/inventory/SalonInventoryView.tsx`, `kernel-os/src/models/salon/SalonProduct.ts`, `kernel-os/src/models/salon/SalonInventorySettings.ts`.

#### 9.1 Collapsible KPI Strip (`4 Cards`)
1. **`Active SKUs`**: `computedStats.totalProducts` | Sublabel: `{retailCount} {retailLabel} · {supplyCount} {backbarLabel}` (click resets category & stock filters).
2. **`{retailLabel || 'Retail'} Value`**: `₹{computedStats.totalRetailValue}` | Sublabel: `Margin: ₹{computedStats.potentialMargin}` (click filters `selectedCategory = 'Retail'`).
3. **`Stock Cost`**: `₹{computedStats.totalCostValue}` | Sublabel: `Open Expenses →` or `Purchase capital` (click navigates to Expenses or filters `Professional_Supply`).
4. **`Attention Needed`**: `All Healthy` or `{lowStockCount} Low {outOfStockCount} Out` | Sublabel: `Tap to filter stock level` (click filters `selectedStockFilter = 'critical'`).

#### 9.2 Toolbar, Reorder Watchlist Popover & Inventory Tools
- **Leading Controls**: `SalonFiltersToggleButton`, `SalonToolbarSearch` (`"Search SKU, product"` with `/` shortcut).
- **Trailing Controls**:
  1. **Reorder Watchlist Trigger (`<Bell />` with critical SKU count badge)**:
     - Opens `TahoeAnchoredPopover` (`width: 400`, `zIndex: 265`) listing all `criticalItems` (`stockLevel <= lowStockThreshold`) with a 1-click `[Restock All]` batch button (`handleRestockAllWatchlist`), per-item `[+{autoRestockQuantity} | <SlidersHorizontal />]` split button, `[Filter list (N) →]`, and `[Stock Adjustment]`.
  2. **Inventory Tools Dropdown (`<SlidersHorizontal />`)**:
     - `Adjust / Restock Stock`, `Set Low Stock Limit`, `Run Auto-Restock Check` (`POST /api/salon/inventory/auto-restock`), `Export Inventory CSV`, `Channels & Categories`, `Add New Category`, `Sound Cues: ON/OFF` (Web Audio API synthesizer `playInventorySound`).
  3. `SalonListPagination` & `SalonToolbarOverflowMenu` (`Refresh Inventory`, `Table View | Grid View` toggle, default `'table'`).
  4. **Primary CTA**: `+ Add Product` (hidden when `isProductModalOpen && !editingProduct`).

#### 9.3 Left Adaptive Filter Drawer (`7 Disclosure Sections`)
1. **`Date & Financial Year`** (**Open by default: `true`**): `All Dates`, `Specific Date`, `Date Range`, `Financial Year` (`Full | Q1 | Q2 | Q3 | Q4`).
2. **`Channel`** (**Open by default: `false`**, includes `<Edit3 />` header icon to rename channels): `All Channels`, `{retailLabel || 'Retail'}`, `{backbarLabel || 'Backbar'}`.
3. **`Stock Status`** (**Open by default: `false`**): `All Stock`, `Low & Out` (`critical`), `Low Only` (`low_stock`), `Out of Stock` (`out_of_stock`), `Healthy Stock` (`in_stock`).
4. **`Categories`** (**Open by default: `false`**): `All Categories` + `Hair Care`, `Color & Developer`, `Skin & Facial`, `Wax & Depilatory`, `Nails & Lashes`, `Sanitization & Tools`, `Men's Grooming` + custom categories.
5. **`Brand`** (**Open by default: `false`**): `All Brands` + dynamically extracted unique brands.
6. **`Restock Mode`** (**Open by default: `false`**): `All Modes`, `Auto Set Only` (`auto`), `Without Auto (Manual)` (`without_auto`).
7. **`Sort`** (**Open by default: `true`**): `Name (A–Z)`, `Lowest Stock First` (`stock_asc`), `Highest Stock Value` (`value_desc`).

#### 9.4 Table View, Card Grid View & Multi-Select Floating Bar
- **Table View (`<th>`)**:
  - Select-All Checkbox (`w-8`) | `Product & Brand` (left-aligned: Name, Brand · SubCategory · Volume, `@container` merged `SKU / Unit:` & `Channel:` when narrow) | `Channel` (`@[640px]`: `Retail` or `Backbar`) | `SKU / Unit` (`@[780px]`: SKU code, `Auto +N` or `Set +N` badge, scheduled restock date) | `Stock Level` (`{stockLevel} units`, `Min {lowStockThreshold}`, color-coded health bar; inline `- / +` steppers omitted from table per design rules) | `Price / Cost` (`₹{price}`, `Cost ₹{costPrice}`, `+₹{margin} margin`) | `Actions` (`<MoreHorizontal />` portaled menu: `Restock (+N)`, `Product Workspace`, `Sell in POS`, `Restock / Adjust`, `Stock History`, `Edit Details`, `Set Low Stock Limit`, `Remove Product`).
- **Card Grid View (`1 -> 2 @[540px] -> 3 @[840px] -> 4 @[1140px]`)**:
  - Header: SKU · Channel + `Auto +N`/`Set +N` badge, Product Name, Brand · SubCategory · Volume.
  - Body: Price & Cost/Margin + Stock health progress bar.
  - Footer: `[+N | <SlidersHorizontal />]` split restock button + `<RotateCcw />` Custom Adjust button.
- **Floating Multi-Select Bar**: Appears when `selectedProductIds.length > 0` with `[Low Stock Limit]`, `[Set Restock]`, `[Delete]`, and `[X]` Clear.

#### 9.5 Right Split Inspector & Operational Drawers (`InventoryPanelContainer`, `surface="slate"`, 8 Panel Modes)
1. **Mode 1 — Unified Product Workspace (`activeInspectorKey="inspect-${id}"`, `size="standard"`, Read-Only Smooth Vertical Scroll)**:
   -Header: SKU pill, Channel label, Stock status pill (`In stock | Low stock | Out of stock`), Product Name (`whitespace-normal break-words`), Brand · SubCategory · Volume.
   - **2 Tabs (`Overview & Actions` | `Stock Ledger`)**:
     - `Overview & Actions`: Current Floor Stock card (`{stockLevel} units`, `(Min: {lowStockThreshold})`, `- / +` stepper calling `PATCH /api/salon/products/:id/stock`, progress bar, `Held value: ₹{stockLevel * costPrice}`, `Max safe: {threshold * 6} units`); Financial Metrics 3-column grid (`PRICE ₹`, `COST ₹`, `MARGIN +₹`); Auto-Restock Mode card (`[Enable Auto]` / `[Switch to Manual]`, `[Configure]`); Inline Action Stack (`[Sell in POS Billing]`, `[Restock (+N)]`, `[Custom Adjust]`, `[Edit SKU]`, `[Remove SKU]`).
     - `Stock Ledger`: Chronological movement audit log fetched from `GET /api/salon/products/:id/history` (`Restock`, `POS Sale`, `Deduction`, `Audit Set`, delta, `previousStock → newStock`, reason, timestamp).
2. **Mode 2 — Add / Edit Product (`activeInspectorKey="product-${id|'new'}"`, `size="standard"`, Zero-Scroll `SalonPagedForm`)**:
   - Inputs: `Product Name *`, `Channel *` (`Retail (POS Sale)` | `Backbar (In-Salon)`), `Category *` (`SalonSelect` + `+ Create New Category...`), `Brand / Make`, `Supplier`, `SKU Code *` (with 1-click `Generate` button), `Volume / Pack Size`, `Current Stock *`, `Low Stock Limit *`, `Selling Price (₹) *`, `Cost Price (₹)`, conditional `Retail Commission (%)` (`0..100`, step `0.5`, shown only for `Retail` with live `Unit Margin` preview; excluded for Backbar), `Restock Mode` (`Manual | Auto` + batch presets `+3|+5|+10|+20`), `Scheduled Restock Date (Optional)` (`SalonDatePicker` + repeat interval `One-time | Weekly | Every 2 weeks | Monthly`), `Description & Usage Notes`.
   - Submit: `Add to Inventory` (`POST /api/salon/products`) / `Save Changes` (`PUT /api/salon/products/:id`).
3. **Mode 3 — Stock Adjustment & Expense-Linked Restock (`activeInspectorKey="adjust-${id}"`, `size="wide"`, Zero-Scroll `SalonPagedForm`)**:
   - Inputs: `Find / Scan Product` (`.salon-tahoe-search-well` barcode/SKU scanner) + `Target Product SKU` (`SalonSelect`), `Adjustment Type` (`Restock (+)` | `Deduct (-)` | `Set Exact (=)`), `Quantity to Adjust` (`- / +` stepper + presets) with live `Resulting Stock` preview, `Adjustment Reason` (`Shipment Received / PO Restock`, `Backbar Service Consumption`, `Damaged / Broken / Spilled`, `Expired / Past Shelf Life`, `Physical Inventory Audit Correction`, `Client Return / Exchange`), conditional **`Record Purchase in Expenses`** toggle (when `Restock (+)` is active: expands `Unit Cost (₹)`, `Vendor`, `Payment Mode` and atomically logs a `SalonExpense` voucher on submit), `Reference Notes / PO Number`.
   - Submit: `Confirm Adjustment` → `PATCH /api/salon/products/:id/stock`.
4. **Mode 4 — Quick Batch & Low Stock Limit Adjust (`activeInspectorKey="batch-${id}"`, `size="standard"`, `SalonPagedForm`)**:
   - Inputs: `Mode` (`Manual | Auto Set`), `Low Stock Alert Limit`, `Restock Batch Quantity`, `Target Date` (`SalonDatePicker`), `Repeat Interval` (`SalonSelect`) → `PUT /api/salon/products/:id`.
5. **Mode 5 — Bulk Product Settings (`activeInspectorKey="bulk-threshold"`, `size="compact"`)**:
   - Header Switcher Tabs: `Set Low Stock Limit` (`threshold`) | `Set Restock Batch` (`batch`) across `All | Retail | Backbar | Selected` products, including a 3-dot `TahoeAnchoredPopover` (`Restock Options`, `width: 264, zIndex: 275`).
6. **Mode 6 — Bulk Delete Confirmation (`activeInspectorKey="bulk-delete"`, `size="compact"`)**.
7. **Mode 7 — Channels & Categories Settings (`activeInspectorKey="category-settings"`, `size="compact"`, `SalonPagedForm`)**:
   - Page 1: Rename `Retail Channel Label` & `Backbar Channel Label`; Page 2: Add/remove custom product categories → `PUT /api/salon/channel-settings`.
8. **Mode 8 — Smart Keyword Category Builder (`activeInspectorKey="add-category"`, `size="wide"`, `SalonPagedForm`)**:
   - `Category Name *` with 9 suggested presets + Smart Keyword Auto-Detection (`getMatchedProductIds` scanning product names/brands/descriptions for domain keywords) + interactive product assignment checklist (`All | Matched | Selected`) → `PUT /api/salon/inventory/settings` + bulk `PUT /api/salon/products/:id`.

---

### MODULE 10: Operating Expenses & Petty Cash Ledger (`expenses`)
- **Source Files**: `web/src/components/salon/expenses/SalonExpensesView.tsx`, `kernel-os/src/models/salon/SalonExpense.ts`.

#### 10.1 Collapsible KPI Strip (`4 Cards`)
1. **`This Month Outflow`**: `₹{stats.monthlyTotal}` | Sublabel: `All-time: ₹{stats.totalExpenses} · {stats.totalCount} bills`.
2. **`Top Cost Driver`**: `{stats.topCategory || 'Rent & Lease'}` | Sublabel: `₹{stats.topCategoryAmount} · {pct}% of spend`.
3. **`Petty Cash Drawer`**: `₹{stats.pettyCashSpent}` | Sublabel: `Hospitality, laundry & cash tips`.
4. **`Pending Invoices`**: `₹{stats.pendingExpenses}` | Sublabel: `{stats.pendingCount} bills due for vendor clearance`.

#### 10.2 Toolbar & Left Filter Drawer
- **Toolbar**: `SalonFiltersToggleButton`, `SalonToolbarSearch` (`"Search expense, vendor, bill #"`), `SalonListPagination`, `SalonToolbarOverflowMenu` (`Export Expenses CSV`, `Refresh Expenses`, `Table View | Grid View` toggle, default `'table'`), Primary CTA `+ Log Expense` (hidden when `isModalOpen && !editingExpense`).
- **Left Filter Drawer Sections**:
  1. **`Date & Financial Year`** (**Open by default: `true`**): `All Dates`, `Specific Date`, `Date Range`, `Financial Year` (`Full | Q1 | Q2 | Q3 | Q4`).
  2. **`Status`** (**Open by default: `false`**): `All Statuses`, `Paid`, `Pending`, `Cancelled`.
  3. **`Category`** (**Open by default: `false`**): `All Categories` + 9 `SalonExpenseCategory` options (`Rent & Lease`, `Utilities & Electricity`, `Salon Supplies & Products`, `Staff Advance & Petty Cash`, `Staff Payroll & Commissions`, `Marketing & Ads`, `Maintenance & Repairs`, `Laundry & Towel Service`, `Miscellaneous`).
  4. **`Payment Mode`** (**Open by default: `false`**): `All Payment Modes`, `UPI / QR`, `Bank Transfer`, `Card Swipe`, `Petty Cash`, `Cash`.
  5. **`Sort`** (**Open by default: `true`**): `Newest First`, `Amount High to Low`, `Amount Low to High`, `Title A to Z`.

#### 10.3 Table View, Card Grid View & Right Operational Drawer
- **Table View (`<th>`)**: `Expense & Ref` (left-aligned: Title, Expense ID, Notes, merged columns when narrow) | `Status` (`@[580px]`, clickable pill toggling `paid ↔ pending` via `PATCH /api/salon/expenses/:id/status`) | `Category` (`@[660px]`) | `Vendor` (`@[760px]`) | `Date` (`@[840px]`) | `Payment` (`@[920px]`) | `Amount` (`₹{amount} tabular-nums`) | `Actions` (`<Edit2 />` Edit, `<Trash2 />` Delete via `SalonConfirmDialog`).
- **Card Grid View (`1 -> 2 @[520px] -> 3 @[860px]`)**: Category pill, Title, Ref #, clickable Status pill; Paid To & Payment Mode badge; Footer with Date, `₹{amount}`, `[Edit]`, `<Trash2 />`.
- **Right Operational Drawer (`panelKey="expense-form-${id|'new'}"`, `surface="slate"`, `size="standard"`, Zero-Scroll `SalonPagedForm`)**:
  - Inputs: `Expense Title / Purpose *` (`title`), `Category *` (`category`, `SalonSelect` of 9 categories), `Amount (₹) *` (`amount`, min `1`), `Vendor / Payee` (`paidTo`), `Receipt Ref #` (`invoiceRefNumber`), `Payment Mode` (`paymentMethod`, `SalonSelect`), `Expense Date` (`expenseDate`, `SalonDatePicker`), `Payment Status` (`status`, `SalonSelect`: `Paid | Pending | Cancelled`), `Notes / Audit Remarks` (`notes`, textarea).
  - Submit: `Record Expense` (`POST /api/salon/expenses`) / `Update Expense` (`PUT /api/salon/expenses/:id`).

---

### MODULE 11: Walk-In Lobby Waitlist & Slot-Opening Alerts (`waitlist`)
- **Source Files**: `web/src/components/salon/waitlist/SalonWaitlistView.tsx`, `kernel-os/src/models/salon/SalonWaitlist.ts`.

#### 11.1 Collapsible KPI Strip (`4 Cards`)
1. **`Total In Queue`**: `stats.total` | Sublabel: `Show all requests`.
2. **`Standby Waiting`**: `stats.waiting` | Sublabel: `Ready for slot opening`.
3. **`Notified WhatsApp`**: `stats.notified` | Sublabel: `Awaiting client confirmation`.
4. **`Converted & Booked`**: `stats.booked` | Sublabel: `{stats.fillRate}% Slot fill rate`.

#### 11.2 Toolbar, Left Filter Drawer, Table & Grid Views
- **Toolbar**: `SalonFiltersToggleButton`, `SalonToolbarSearch` (`"Search client, service, stylist"`), `SalonListPagination`, `SalonToolbarOverflowMenu` (`Refresh Waitlist`, `Table View | Grid View` toggle, default `'table'`), Primary CTA `+ Add to Waitlist` (hidden when `isAddModalOpen && !editingEntry`).
- **Left Filter Drawer**:
  1. **`Queue Status`** (**Open by default: `true`**): `All Entries`, `Waiting`, `Notified`, `Booked`, `Cancelled` (with counts).
- **Table View (`<th>`)**: `Client` (left-aligned: Name & Phone) | `Status` (`@[540px]`: `.salon-active-shimmer-amber` on `Waiting`) | `Requested Service & Stylist` (`@[640px]`) | `Date & Slot` | `Notes` (`@[920px]`) | `Actions` (`[Notify]` opens WhatsApp Fast-Call drawer, `[Book]` 1-click converts to confirmed `SalonAppointment` via `POST /api/salon/appointments` + `PUT /api/salon/waitlist/:id/status`, `<Edit2 />` Edit, `<X />` Remove).
- **Card Grid View (`1 -> 2 @[520px] -> 3 @[860px]`)**: Client Name, Phone, Status badge; Service, Stylist, Preferred Slot, Notes (`max-h-14`); Footer: `[Notify]`, `[Book]`, `<Edit2 />`, `<X />`.

#### 11.3 Right Operational Drawers (`surface="slate"`, `size="compact"`, Zero-Scroll `SalonPagedForm`)
1. **Mode 1 — Add / Edit Waitlist Entry (`panelKey="waitlist-add"`)**:
   - Inputs: `Client Full Name *` (`clientName`), `WhatsApp Phone *` (`clientPhone`, `data-salon-phone="true"`), `Requested Date *` (`requestedDate`, `SalonDatePicker`), `Preferred Slot` (`preferredTime`, `SalonSelect`: `Morning (10 AM - 1 PM) | Afternoon (1 PM - 5 PM) | Evening (5 PM - 8 PM) | Any Available Time`), `Desired Service` (`serviceName`, `SalonSelect`), `Requested Stylist` (`stylistName`, `SalonSelect`), `Notes & Special Instructions` (`notes`, textarea) → `POST /api/salon/waitlist` or `PUT /api/salon/waitlist/:id`.
2. **Mode 2 — Dispatch Slot-Opening WhatsApp Alert (`panelKey="waitlist-notify-${id}"`)**:
   - Recipient summary card + editable `WhatsApp Message Preview` (`customNotifyMsg`, textarea) → `POST /api/salon/waitlist/:id/notify`.

---

### MODULE 12: Loyalty Points, Membership Tiers & Prepaid Packages (`loyalty`)
- **Source Files**: `web/src/components/salon/loyalty/SalonLoyaltyView.tsx`, `kernel-os/src/models/salon/SalonPackage.ts`, `kernel-os/src/models/salon/SalonClient.ts`.

#### 12.1 Collapsible KPI Strip (`4 Cards`)
1. **`Points Outstanding`**: `{summary.totalPointsOutstanding} pts` | Sublabel: `View member balances`.
2. **`Client Wallet Balances`**: `₹{summary.totalWalletBalance}` | Sublabel: `Pre-deposited store credit`.
3. **`Active Memberships`**: `{Platinum + Gold + Silver} ({Platinum} Platinum)` | Sublabel: `{Gold} Gold · {Silver} Silver`.
4. **`Active Packages`**: `{summary.activePackagesCount}` | Sublabel: `Across {summary.templatesCount} package templates`.

#### 12.2 Sub-Pages, Toolbar & Sub-Page Reactive Filter Drawer
- **Leading Segmented Control (`SalonSegmentedControl`)**:
  1. **`Members`** (`members`)
  2. **`Templates`** (`templates`)
  3. **`Active Passes`** (`active_packages`)
- **Toolbar**: `SalonToolbarSearch` (`"Search member, phone"` / `"Search templates"` / `"Search passes, client"`), `SalonListPagination`, `SalonToolbarOverflowMenu` (`Sell Package to Client`, `Refresh Loyalty Data`, `Table View | Grid View` toggle), Primary CTA `+ New Package` (hidden when `isCreateTemplateModalOpen && !editingTemplate`).
- **Sub-Page Reactive Left Filter Drawer**:
  - On `Members`: **`Membership Tier`** (**Open by default: `true`**): `All Tiers`, `Platinum`, `Gold`, `Silver`, `None`.
  - On `Active Passes`: **`Pass Status`** (**Open by default: `true`**): `All Passes`, `Active Passes`, `Exhausted`.
  - On `Templates`: Filter drawer auto-hides (`!isTemplatesTab`).

#### 12.3 Table & Card Grid Views across 3 Sub-Pages
- **Sub-Page 1 (`Members`)**: Table (`Client Member` | `Membership Tier` | `Loyalty Points` | `Prepaid Wallet` `@[680px]` | `Visits / Spent` `@[820px]` | `Actions`: `[Adjust]`, `[Tier]`) & Card Grid (`1 -> 2 @[520px] -> 3 @[860px]`).
- **Sub-Page 2 (`Templates`)**: Table (`Package` | `Category` `@[640px]` | `Sessions` `@[760px]` | `Validity` `@[860px]` | `Fee` (`₹{price}` vs `₹{originalValue}`) | `Actions`: `[Sell]`, `<Edit2 />`, `<X />`) & Card Grid (`1 -> 2 @[520px] -> 3 @[860px] -> 4 @[1140px]`).
- **Sub-Page 3 (`Active Passes`)**: Table (`Client` | `Enrolled Package` | `Sessions Remaining` (`{remaining}/{total}`) | `Status` `@[680px]` | `Expiry Date` `@[820px]` | `Action`: `[Redeem Session]` → `POST /api/salon/packages/redeem`) & Card Grid.

#### 12.4 Right Operational Drawers (`surface="slate"`, Zero-Scroll `SalonPagedForm`, 4 Panel Modes)
1. **Mode 1 — Adjust Loyalty Points (`panelKey="loyalty-points-${id}"`, `size="compact"`)**: `+ Credit (Add)` / `- Debit (Redeem)` toggle, `Points Amount *` (number, min `1`), `Audit Reason / Note *` (text) → `POST /api/salon/loyalty/adjust-points`.
2. **Mode 2 — Assign Membership Tier (`panelKey="loyalty-tier-${id}"`, `size="compact"`)**: `Select Membership Tier` (`SalonSelect`: `Platinum | Gold | Silver | None`) → `POST /api/salon/loyalty/update-tier`.
3. **Mode 3 — Create / Edit Package Template (`panelKey="loyalty-template-${id|'new'}"`, `size="standard"`)**: `Package Name *`, `Category` (`Hair Therapy | Bridal & Wellness | Men's Grooming | Spa & Aesthetics`), `Callout Label` (`badgeText`), `Sessions Included` (`sessionsCount`), `Validity (Days)` (`validityDays`), `Offer Price (₹) *` (`price`), `Retail Value (₹)` (`originalValue`, auto-computes `savingsAmount`), `Primary Service` (`SalonSelect`), `Package Description` (textarea) → `POST /api/salon/packages/templates` or `PUT /api/salon/packages/templates/:id`.
4. **Mode 4 — Enroll Client in Package Pass (`panelKey="loyalty-sell-package"`, `size="compact"`)**: `Select Client *` (`SalonSelect`), `Select Package Template *` (`SalonSelect`) → `POST /api/salon/packages/sell`.

---

### MODULE 13: Digital Consultations, Patch-Test Waivers & E-Signatures (`forms`)
- **Source Files**: `web/src/components/salon/forms/SalonFormsView.tsx`, `FillFormModal.tsx`, `ViewSubmissionModal.tsx`, `DispatchWhatsAppModal.tsx`, `FormQrModal.tsx`, `kernel-os/src/models/salon/SalonDigitalForm.ts`.

#### 13.1 Collapsible KPI Strip (`5 Cards`, `columns={5}`)
1. **`Templates`**: `stats.totalTemplates` | Sublabel: `Active consent templates`.
2. **`Total Records`**: `stats.totalSubmissions` | Sublabel: `View all client records`.
3. **`Signed Today`**: `stats.signedToday` | Sublabel: `Completed consultations`.
4. **`Pending Links`**: `stats.pendingSignature` | Sublabel: `Awaiting client sign via WhatsApp`.
5. **`Allergy Flags`**: `stats.flaggedAllergies` | Sublabel: `Pre-treatment precaution alert`.

#### 13.2 Sub-Pages, Toolbar & Left Filter Drawer
- **Leading Segmented Control (`SalonSegmentedControl`)**:
  1. **`Submissions`** (`submissions`)
  2. **`Templates`** (`templates`)
  3. **`Allergies`** (`allergies`)
- **Toolbar**: `SalonToolbarSearch` (`"Search client or form"`), `SalonListPagination`, `SalonToolbarOverflowMenu` (`Refresh Forms`, `Table View | Grid View` toggle, default `'grid'`), Primary CTA `+ New Template` (on `templates`) or `+ Fill Form` (on `submissions` / `allergies`).
- **Left Filter Drawer**:
  1. **`Status`** (on `submissions`, **Open by default: `true`**): `All Statuses`, `Signed`, `Pending`, `Flagged`.
  2. **`Treatment Category`** (**Open by default: `false`** on `submissions`, **`true`** on `templates`): `All Categories`, `Chemical & Color`, `Skin & Spa`, `Hair & Keratin`, `Nails & Lashes`, `Body & Massage`.

#### 13.3 Table & Card Grid Views across 3 Sub-Pages
- **Sub-Page 1 (`Submissions`)**: Table (`Client` | `Form & Category` | `Allergies` `@[680px]` | `Stylist` `@[760px]` | `Time` `@[880px]` | `Status` (`Signed | Pending | Flagged`) | `Actions`: `[<ListChecks /> View]`, `<Trash2 />`) & Card Grid (`1 -> 2 @[680px]`).
- **Sub-Page 2 (`Templates`)**: Table (`Template Title` | `Category` `@[620px]` | `Duration` `@[740px]` | `Patch Test` `@[840px]` | `Signed` | `Actions`: `<QrCode />` QR Tent Card, `[<Send /> WhatsApp]`, `[Fill →]`) & Card Grid (`1 -> 2 @[560px]`).
- **Sub-Page 3 (`Allergies`)**: Floor Safety Precaution & Sensitivity Watchlist banner + cards of all `hasAllergies === true` submissions with chemical allergy tags and `[Inspect Precaution Notes]`.

#### 13.4 Right Split Inspector & Operational Drawers (`surface="slate"`, 5 Panel Modes)
1. **Mode 1 — Create Consultation Template (`panelKey="form-create-template"`, `size="compact"`, Zero-Scroll `SalonPagedForm`)**:
   - Inputs: `Form Title *`, `Category` (`SalonSelect`), `Est. Time (mins)`, `Require 48-hour patch test verification date` checkbox, `Description`, dynamic `Questionnaire Fields` builder (`+ Add Question`, question label*, type `Yes / No Toggle | Text Response | Multiple Choice`, `Required` checkbox, options) → `POST /api/salon/forms/templates`.
2. **Mode 2 — Fill Form in Salon (`FillFormModal.tsx`, `panelKey="form-fill-${id}"`, `size="wide"`, Zero-Scroll `SalonPagedForm`)**:
   - Inputs: `Client Full Name *`, `WhatsApp Phone *` (`data-salon-phone="true"`), `Email Address`, `Attending Stylist` (`SalonSelect`), conditional `Patch Test Verified Date` (`SalonDatePicker`), dynamic template questions (auto-detects allergy trigger answers), `Stylist Notes & Recommendations`, `Client Digital Signature *` (interactive HTML5 `<canvas>` signature pad with `Clear`) → `POST /api/salon/forms/submit`.
3. **Mode 3 — View Submission Record (`ViewSubmissionModal.tsx`, `panelKey="form-sub-${id}"`, `size="wide"`, Read-Only Smooth Vertical Scroll)**:
   - Displays Print button, Allergy Precaution banner, 2×2 metadata card (`Client`, `Phone`, `Attending Stylist`, `Submitted Timestamp`), 48-Hour Skin Patch Test Record, Questionnaire Answers list, Stylist Notes, and E-Signature Verification box.
   - Footer: `[Resolve & Approve]` / `[Mark Signed]` (`PATCH /api/salon/forms/submissions/:id/status`), `[Send Copy via WhatsApp]` (`POST /api/salon/forms/submissions/:id/send-copy`), `[Close]`.
4. **Mode 4 — Dispatch Form Link via WhatsApp (`DispatchWhatsAppModal.tsx`, `panelKey="form-dispatch-${id}"`, `size="compact"`, `SalonPagedForm`)**:
   - Inputs: `Client Full Name *`, `WhatsApp Phone *` (`data-salon-phone="true"`), `Attending Stylist / Station` (`SalonSelect`), WhatsApp Message Preview → `POST /api/salon/forms/send-whatsapp`.
5. **Mode 5 — In-Salon Chairside QR Code (`FormQrModal.tsx`, `panelKey="form-qr-${id}"`, `size="compact"`)**:
   - Renders `SalonQrSvg` for `${origin}/forms/fill?template=${template._id}&tenant=${tenantSlug}`, `[Copy Link]`, `[Print Tent Card]`.

---

## PART 7: Shared Omnichannel Platform Suite (Contextualized for Salon OS)

Accessed at any time from the `46px` Upper Platform Bar (`Header.tsx`) without losing Salon OS state:

### 7.1 WhatsApp Chats CRM (`ChatsView.tsx` & `CustomerDrawer.tsx`)
- **3-Pane Layout**:
  1. **Left Conversation List**: Search bar, Queue tabs (`All | Open | Awaiting Reply | Resolved | SLA Breached`), Label filter dropdown, real-time Pusher/polling sync (`useTenantRealtimeEvents`), unread badge, last message preview, and 24-hour Meta session window indicator.
  2. **Center Message Timeline & Smart Composer**:
     - Supports inbound/outbound text, images, PDFs, audio voice notes (auto-transcribed via Groq Whisper STT), interactive quick-reply buttons, and Meta HSM templates.
     - **6 Message Reactions** (`Like`, `Love`, `Laugh`, `Surprised`, `Sad`, `Thanks`), reply-to-message quoting, message forwarding (`ForwardMessageModal.tsx`), and multi-select message deletion.
     - **Internal Team Note Mode**: Toggling `Internal Note` turns the composer amber (`"Private team note (visible to salon team only)"`) and saves yellow internal stylist/concierge notes (`POST /api/customers/:id/notes`) invisible to the client on WhatsApp.
     - **24-Hour Meta Cost Interceptor (`smartInterceptor.ts`)**: When the client's 24-hour customer service window is open (`lastMessageReceivedAt` < 24h), messages dispatch free (`₹0`). When expired, the composer prompts the agent to pick an approved Meta template (`DispatchTemplateModal.tsx`).
     - **Composer Modals**: `SnippetsModal.tsx` (`/snippet` quick responses), `QuickButtonsModal.tsx` (interactive 3-button message builder), `PdfModal.tsx` (Cloudflare R2 brochure/price-menu attachment), `CallCustomerModal.tsx` (Twilio WebRTC browser call or manual call logger).
  3. **Right Customer 360 Drawer (`CustomerDrawer.tsx`)**:
     - Displays `Assigned Stylist` (`Ananya Deshmukh`), `Client Spend (LTV)`, Chat Status selector (`open | awaiting_reply | resolved`), Contact Labels/Tags manager, **45-Minute CoEx Human Takeover Lock** toggle (`botMutedUntil`), Quick Payment Link generator, **Manual Workflow Enrollment** (`POST /api/workflows/:id/enroll`), Active Workflow Runs log, Broadcast Campaign History, and Voice Call Recording & AI Sentiment History (`/api/telephony/calls`).

### 7.2 WhatsApp Contacts & Audience Segmentation (`ContactsView.tsx` & `ContactsModals.tsx`)
- **Left Filter Rail**: Filter by Contact Labels (`Match Any | Match All`), Chat Status, 24h Session Window (`All | Active Free Window | Expired`), `SLA Breached Only`, Opt-Out Status (`Active | All | Opted Out`), and `Inactive Days` (`e.g. >45 days since last salon visit`).
- **Bulk Actions Toolbar**: Multi-select checkboxes with bulk `Apply Tag`, `Enroll in Automation Workflow`, `Launch Targeted Broadcast`, `Import CSV` (`ImportCsvModal`), `Export CSV`, `Manage Labels` (`ManageLabelsModal`), and `+ Add Contact` (`AddContactModal`).

### 7.3 Meta Templates & Salon Template Library (`TemplatesView.tsx`, `CreateTemplateModal.tsx`, `salonTemplateLibrary.ts`)
- **Category Tabs**: `All | Utility | Marketing | Auth & OTP`.
- **AI Template Category Classifier (`templateCategoryClassifier.ts`)**: Automatically inspects template body copy before Meta submission to detect promotional language vs transactional utility intent and warns if Meta is likely to reclassify a `UTILITY` template as `MARKETING`.
- **Pre-Built Salon Template Library (`salonTemplateLibrary.ts`)**:
  - `bridal_booking` (*Chair Booking Confirmation*), `salon_appointment_reminder_2h` (*2-Hour Pre-Appointment Reminder*), `membership_renew` (*Membership Credit & Package Pass Balance*), `post_color` (*Post-Keratin / Hair Color Aftercare Tip*), `salon_thank_you_review` (*Post-Visit Thank You & Google Review Link*), `auth_otp` (*Check-In OTP*).
- **Live WhatsApp Preview (`WhatsAppThreadPreview.tsx`)**: Interactive phone preview with Salon sample personas (`Kavita Sundaram — French Balayage & Gloss`, `Meera Patel — Hydra-Oxygen Facial`, `Dr. Sneha Nair — Keratin Smooth Ritual`).

### 7.4 Bulk WhatsApp Broadcast Campaigns (`BroadcastView.tsx` & `broadcastService.ts`)
- **4 Built-In Salon Broadcast Presets (`verticalWhatsAppPresets.ts`)**:
  1. `VIP Membership Renewal` (`tags: ['vip', 'membership']`, `UTILITY`)
  2. `Keratin & Gloss Privilege` (`tags: ['hair-care', 'inquiries']`, `MARKETING`)
  3. `Win-Back (45d+)` (`tags: ['regular']`, `inactiveDays: '45'`, `MARKETING`)
  4. `Bridal Trial Openings` (`tags: ['bridal']`, `MARKETING`)
- **Features**: Audience tag/inactivity targeting, live recipient count & wallet cost estimation (`INR`), instant or scheduled dispatch, 50ms Meta rate-limit pacing, delivery/read funnel telemetry, and failed-recipient retry.

### 7.5 Visual Automation Studio (`AutomationView.tsx`, `WorkflowCanvas.tsx`, `NodeInspectorPanel.tsx`, `workflowEngine.ts`)
- **27-Node Visual Palette across 4 Categories**:
  - **Triggers (12)**: `Meta Ad Lead Trigger`, `Inactivity Lead Recall`, `Keyword Intent Match`, `Inbound Message`, `Contact Label Applied`, `Payment Received`, `Manual Segment Launch`, `Appointment Booked`, `Appointment No-Show`, `Treatment Visit Completed`, `Consumable Low Stock Alert`, `Claim Overdue`.
  - **Messaging & AI (6)**: `Send WhatsApp Text`, `Send Media & Document`, `Send Meta Template`, `Interactive Quick Buttons` (up to 3 branching ports), `Interactive List Menu` (up to 10 rows), `AI Smart Receptionist` (Groq Llama 3.3 70B / OpenAI contextual auto-reply).
  - **Logic & Timing (7)**: `True / False Branch`, `Multi-Route Switch`, `Working Hours Gate` (`09:00–20:00 IST`), `Time Delay`, `Wait For Customer Reply` (with timeout branch), `Wait Until Date & Time`, `Exit Workflow`.
  - **CRM & Actions (7)**: `Add or Remove Label`, `Update Chat Status`, `Route to Team Queue`, `Add Internal Staff Note`, `Send Razorpay Payment Link`, `Sync Meta CAPI Event`, `Outbound HTTP Webhook`.
- **Studio Tooling**: BFS auto-layout, Undo/Redo history stack, Cross-tab Node Copy/Paste, client & server graph validator (`AutomationValidator.ts`), interactive **Dry-Run Workflow Simulator (`WorkflowSimulatorModal.tsx`)**, **Workflows Library Drawer**, and **Live Execution Run Logs (`WorkflowRunLogsDrawer.tsx`)**.

### 7.6 Connectors Hub (`ConnectorsView.tsx`)
- **5 Native Enterprise Integrations** (each with live status badge, `Configure Credentials` modal, and `Live Sandbox Test` modal):
  1. **Razorpay Payment Links** (`/api/payments/razorpay/*`)
  2. **Stripe International Checkout** (`/api/payments/stripe/*`)
  3. **Direct NPCI Zero-MDR UPI QR** (`/api/payments/gateways`)
  4. **Meta Conversions API (CAPI) & Instant Lead Ads** (`/api/meta-ads/*`)
  5. **Twilio WebRTC Voice & WhatsApp Calling** (`/api/telephony/*`, automatic call recording + Groq Whisper transcription + GPT call summary).

### 7.7 AI Suggestions Engine (`SuggestionsView.tsx`, `NextStepPopup.tsx`), macOS Notification Center (`NotificationDrawer.tsx`) & Governance / Sandbox Tools
- **Suggestions Engine (`SuggestionsView.tsx`, `NextStepPopup.tsx`, `useSuggestionsEngine.ts`)**: Analyzes workspace health and surfaces actionable next-step cards across `Recommended | Done | Dismissed` queues and 4 guided playbooks (`Lead Flow`, `Broadcast Cycle`, `Automation Cycle`, `Delivery Health`).
- **Notification Center (`NotificationDrawer.tsx`, `ClientResolutionAlertBanner.tsx`)**: Layer-1 sibling feathered tray blur, `All | Chats | SLA | System` tabs, 3D collapsed notification stack peel, stationary corner `[×]` dismiss bridge, and two-step `Clear All`.
- **Governance & Error Taxonomy Audit Modal (`SystemLogsModal.tsx`)**: OS-isolated audit trail (`OS_AUDIT_META['salon']` with categories `ALL | SALON | AUTH | TENANT | BILLING | CHANNELS | WEBHOOK | BROADCAST | RESILIENCE | SYSTEM`), incident resolution lifecycle (`open | investigating | resolved | archived`), client-friendly resolution steps (`ClientResolution`), and raw stack/provider technical diagnostics (`TechnicalDiagnostics`).
- **WhatsApp Inbound Webhook & Queue Sandbox Simulator (`SimulatorView.tsx`) & Slot Calendar (`CalendarView.tsx`)**: Allows staff/admins to simulate inbound customer WhatsApp text messages, interactive quick-reply button taps, 1-minute queue cron dispatches (`POST /api/cron/dispatch`), and atomic 10-minute slot holds (`/api/tenants/:slug/slots/reserve`).

---

## PART 8: Far-Left Utility Rail (`52px`), 2-Stage Settings, 8-Card Control Centre & Pipo AI Copilot

### 8.1 Two-Stage Settings Popover (`UtilitySidePanels.tsx`)
Clicking the bottom-left `<Settings />` icon opens Stage-1 (`272px` wide, `260ms` hover-arming guard) with a `.submenuCorridor` bridge into Stage-2 (`308px` wide):
1. **`Workspace Settings`**: Direct jump into any of the 8 Control Centre modules.
2. **`Switch Branches`**: 1-click switch between `Aura Luxury Salon Calicut`, `Aura Luxury Spa Kochi`, `Aura Studio Bangalore`, or `All Branches` consolidated view.
3. **`Switch Operating System`**: Switch active vertical (`Clinic OS`, `Salon & Spa OS`, `Real Estate Developer OS`, `Channel Partner / Broker OS`).
4. **`Demo & Simulation`**: Switch Subscription Plan Tier (`BASIC | PRO | ULTRA`), Active Staff Persona (`Super Admin`, `Branch Manager`, `Master Stylist`, `Front Desk`, `Accountant`), and Dataset Size (`No Data | Medium | Large` with 2-step reset confirmation).
5. **`Language`**: `English` | `हिन्दी (Hindi)`.
6. **`Audit & System Logs`**: Opens the system governance audit trail.

### 8.2 Left-Anchored Full-Height Control Centre (`UserProfileModal.tsx`, `860px` wide)
Docks flush beside the `52px` utility rail over a transparent zero-dimming click-catcher with **8 Control Centre Cards**:
1. **`Roles & Permissions` (`roles`)**: Create/edit roles, configure 17-module permission matrix (`view/create/edit/delete/export`) and 15 additional administrative privileges.
2. **`Organisation & Branches` (`org`)**: Manage salon legal entity name, GSTIN, PAN, Cosmetology Registration (`SALON-KMC-4412`), multi-branch directory, styling station counts, and branch managers.
3. **`Integrations & Communication` (`integrations`)**: WhatsApp Cloud API channels (`phoneNumberId`, `wabaId`, quality rating), Google Business Profile link, Razorpay/Stripe keys.
4. **`Billing & Subscription` (`billing`)**: Plan tier (`Starter/Pro/Enterprise`), prepaid messaging wallet balance & top-up (`₹`), transaction ledger.
5. **`Security & Privacy` (`security`)**: 2FA, session timeouts, IP allowlisting, DPDP compliance controls.
6. **`AI Receptionist & Auto-Reply` (`ai`)**: LLM provider (`Groq Llama 3.3 70B` / `OpenAI`), salon knowledge base prompt, 45-minute human takeover mute duration.
7. **`Payments, UPI & GST Invoicing` (`payments`)**: Merchant UPI VPA (`upiId`), 18% GST (`9% CGST + 9% SGST`) tax slabs, SAC code `999721`, invoice prefix.
8. **`Operating Hours & Capacity` (`hours`)**: Salon shift hours (`09:30 AM – 09:00 PM`), default slot duration (`45m`), weekly off day (`Monday`), holiday calendar sync.

### 8.3 Pipo AI Silent Voice Copilot Drawer (`PipoAIDrawer.tsx` & `PipoFloatingMic.tsx`)
- **Trigger**: Top bar `<Cpu />` icon, floating mic, or global keyboard shortcut `Alt+V`.
- **Capabilities**:
  - Records voice in **English, Hindi, or Hinglish** (`audio/webm;codecs=opus`), transcribes via **Groq Whisper (`<200ms`)**, extracts salon intent via **`gpt-4o-mini`**, and executes database mutations (`CREATE_LEAD`, `HOLD_SLOT`, `UPDATE_STATUS`, `ADD_NOTE`, `STAGE_WHATSAPP`, `DISPATCH_BROADCAST`).
  - Renders an execution confirmation card with `latencyMs`, deep-link module jump pill, and a 1-click **`[Undo]`** button (`POST /api/pipo/undo`) that reverses the database change and dispatches `salon-data-updated`.

---

## PART 9: Public Client Micro-Portals (`/book/[slug]` & `/forms/fill`)

1. **Public Self-Booking Portal (`SalonPublicBookingPage.tsx` at `/book/[slug]` & `/book`)**:
   - Fetches `GET /api/salon/public/info?slug=${salonSlug}&date=${selectedDate}` (returns branch info, working hours, holidays, weekly off days, active services, active stylists, and occupied time intervals).
   - Step-by-step client inputs: `Your Name *`, `WhatsApp Phone *` (`+91` 10-digit validated), `Select Service *` (`SalonSelect`), `Select Stylist *` (`SalonSelect`), `Preferred Date *` (`SalonDatePicker` with closed holiday dates disabled), `Available Time Slots *` (hourly grid + 15-minute quarter-hour selector `:00 | :15 | :30 | :45` excluding busy intervals), `Notes (Optional)`.
   - Submitting calls `POST /api/salon/public/book`, creating a confirmed `SalonAppointment`, upserting the `SalonClient`, sending an instant WhatsApp booking confirmation, and scheduling a 2-hour reminder.
2. **Public Digital Consultation & Chemical Waiver Portal (`SalonPublicFormPage.tsx` at `/forms/fill`)**:
   - Fetches `GET /api/salon/public/forms/:id?tenant=${tenantSlug}`.
   - Client completes `Full Name *`, `WhatsApp Phone *`, `Email Address`, dynamic health/chemical/allergy questions, `Additional Notes`, `Digital Signature *`, and `Consent Agreement *` checkbox.
   - Submitting calls `POST /api/salon/public/forms/:id/submit`, creating a signed `SalonFormSubmission` and automatically flagging `SalonClient.patchTestAlert` if any allergy trigger was checked.
3. **Public Invoice & Installment UPI Payment Portal (`web/src/app/pay/[id]/page.tsx` at `/pay/[id]`)**:
   - Renders itemized invoice bill, pending balance or installment amount, dynamic NPCI UPI QR matrix (`generateQrMatrix`), and instant payment capture confirmation.
4. **Staff Invitation Acceptance Portal (`web/src/app/accept-invite/page.tsx` at `/accept-invite?token=...`)**:
   - Verifies single-use cryptographic invite token, displays assigned branch and role, and allows newly invited stylists/managers to set their password and activate their account.

---

## PART 10: Complete Backend API Catalog (`94 Endpoints`), Live vs. Fallback Matrix & External AI Competitor Evaluation Prompt

### 10.1 Live Backend Persistence vs. Resilience Fallback Status
- **100% Live MongoDB Persistence (`kernel-os/src/core/salon/salonRouter.ts` — 94 Endpoints & 14 Mongoose Models)**:
  - Every single CRUD action, status transition, stock adjustment, POS checkout, payroll generation, attendance punch, waitlist conversion, loyalty point/package transaction, digital form submission, and public booking persists directly to **MongoDB** scoped by `{ tenantId, branchId }`.
- **Automatic Demo Seeding (`ensureSalonDemoData` & `salonSeed.ts`)**:
  - When a new branch or tenant has 0 records (and is not in `no_data` mode), the backend automatically seeds realistic Indian salon data (stylists, services, products, clients, appointments, invoices, expenses, waitlist, packages, forms, attendance, payroll) so every module works out-of-the-box.
- **Self-Healing Frontend Fallback (`web/src/lib/api.ts`)**:
  - If the backend server is unreachable during local offline preview, every Salon view catches network errors gracefully and falls back to deterministic local state + `localStorage` persistence so the UI never crashes or shows a blank screen.

### 10.2 Complete 94-Endpoint `/api/salon/*` Route Table

| Domain | Method & Endpoint | Handler Purpose & Side-Effects |
|---|---|---|
| **Dashboard, Seeding & Reputation** | `GET /api/salon/overview` & `GET /api/salon/dashboard` | Role-scoped greeting benchmarks, KPI totals, and period comparisons |
| | `GET /api/salon/widgets-telemetry` & `/api/widgets/telemetry` | Live telemetry payload for all 18 Salon Bento Dashboard widgets |
| | `POST /api/salon/seed-mock` | Seeds or resets (`?reset=true`) branch demo dataset (`no_data \| medium \| large`) |
| | `GET /api/salon/reputation` | Fetches branch Google Business Profile rating, review counts & URLs |
| | `PUT /api/salon/reputation` | Saves Google Maps & direct review URLs into `SalonSettings` |
| | `POST /api/salon/reputation/resolve-link` | Unfurls Google shortlinks to auto-extract Place ID, business name & rating |
| **Schedule & Holidays** | `GET /api/salon/schedule/settings` | Returns `holidays`, `weeklyOffDays`, `holidayWorkOverrides`, `upiVpa`, `gstin` |
| | `PUT /api/salon/schedule/settings` | Updates full/half-day holidays, weekly off days, and POS merchant config |
| | `GET /api/salon/appointments` | Lists appointments filtered by date/status/stylist/branch |
| | `POST /api/salon/appointments` | Creates booking, upserts client, sends WhatsApp confirmation & 2h reminder |
| | `PUT /api/salon/appointments/:id` | Reschedules appointment or updates stylist/service/duration |
| | `PATCH /api/salon/appointments/:id/status` | 6-state transition + completion follow-up booking & review WhatsApp dispatch |
| | `DELETE /api/salon/appointments/:id` | Deletes appointment record |
| | `POST /api/salon/appointments/send-booking-link` | Dispatches self-booking URL to client via WhatsApp |
| **Clients CRM** | `GET /api/salon/clients` | Lists CRM clients with segment, loyalty, packages & treatment history |
| | `POST /api/salon/clients` | Creates `SalonClient` and syncs shared WhatsApp `Customer` |
| | `PUT /api/salon/clients/:id` | Updates client profile, chemical formula notes & allergy alerts |
| | `DELETE /api/salon/clients/:id` | Deletes client profile |
| | `POST /api/salon/clients/:id/treatment` | Logs treatment session, increments spend/visits, awards loyalty points |
| **Service Menu** | `GET /api/salon/services` | Lists treatment catalog grouped by category |
| | `POST /api/salon/services` | Creates new treatment service |
| | `PUT /api/salon/services/:id` | Updates service duration, fee, category, or description |
| | `DELETE /api/salon/services/:id` | Deletes treatment service |
| **Staff & Attendance** | `GET /api/salon/staff` & `GET /api/salon/stylists` | Lists stylists with KYC, salary structure, commission rules & leave ledger |
| | `GET /api/salon/staff/commissions` | Returns aggregated staff commission report across services & retail |
| | `POST /api/salon/staff` | Onboards staff with 50% basic statutory split & KYC documents |
| | `PUT /api/salon/staff/:id` | Updates staff profile, shift hours, commission rules & uploaded docs |
| | `PATCH /api/salon/staff/status` | Updates live floor status (`available \| in_chair \| break \| off_duty`) |
| | `DELETE /api/salon/staff/:id` | Archives/deletes staff record |
| | `GET /api/salon/attendance` | Lists daily punch records with 9h/48h overtime calculation |
| | `POST /api/salon/attendance`, `POST /api/salon/attendance/clock-in`, `POST /api/salon/attendance/clock-out` | Clocks staff in/out and computes punctuality (15m grace) & overtime |
| | `PUT /api/salon/attendance/:id` | Updates attendance timecard and deducts leave ledger (`EL/SL/CL/LOP`) |
| **Payroll & Payslips** | `GET /api/salon/payroll` | Syncs & returns monthly payslips (`YYYY-MM`) + summary pool totals |
| | `POST /api/salon/payroll/generate` | Forces live recalculation of commissions, attendance LOP/OT & statutory taxes |
| | `POST /api/salon/payroll/approve-all` | Batch-approves all `draft` payslips for the selected month |
| | `PUT /api/salon/payroll/:id` | Saves bonus, overtime, advance recovery & TDS adjustments |
| | `POST /api/salon/payroll/:id/pay` | Marks payslip `paid` and auto-creates/updates linked `SalonExpense` |
| **POS & Invoices** | `GET /api/salon/invoices` | Lists GST invoices with line items, split tender & tax breakdown |
| | `POST /api/salon/invoices` | Creates invoice, deducts retail stock, awards loyalty points, updates client LTV |
| | `POST /api/salon/invoices/validate-coupon` | Validates promo code against `SalonSettings.coupons` |
| | `POST /api/salon/invoices/:id/send-whatsapp` | Dispatches itemized GST receipt to client on WhatsApp |
| | `PATCH /api/salon/invoices/:id/status` | Voids or marks invoice as `refunded` / `paid` |
| **Inventory & Stock** | `GET /api/salon/products` | Lists Retail & Backbar SKUs with stock levels & auto-restock config |
| | `POST /api/salon/products` | Creates SKU with initial `stockHistory` entry |
| | `PUT /api/salon/products/:id` | Updates SKU metadata, retail commission %, thresholds & auto-restock rules |
| | `PATCH /api/salon/products/:id/stock` | Restocks/deducts/sets stock, logs movement, optional `SalonExpense` creation |
| | `DELETE /api/salon/products/:id` | Removes SKU from catalog |
| | `GET /api/salon/products/:id/history` | Returns chronological stock ledger movements |
| | `GET /api/salon/inventory/stats` | Returns SKU valuation, margin, and critical low/out counts |
| | `POST /api/salon/inventory/auto-restock` | Evaluates & executes due scheduled auto-restock rules |
| | `GET/PUT /api/salon/channel-settings` | Reads/updates custom Retail & Backbar channel labels & categories |
| | `GET/PUT /api/salon/inventory/settings` | Alias for reading/updating `SalonInventorySettings` |
| **Operating Expenses** | `GET /api/salon/expenses` & `GET /api/salon/expenses/stats` | Lists expenses + category breakdown & monthly/pending stats |
| | `POST /api/salon/expenses` | Logs new operating expense or petty cash voucher |
| | `PUT /api/salon/expenses/:id` | Updates expense details |
| | `PATCH /api/salon/expenses/:id/status` | Toggles expense `paid ↔ pending ↔ cancelled` |
| | `DELETE /api/salon/expenses/:id` | Deletes expense record |
| **Walk-In Waitlist** | `GET /api/salon/waitlist` | Lists waitlist queue & fill-rate telemetry |
| | `POST /api/salon/waitlist` | Adds walk-in guest to standby queue |
| | `PUT /api/salon/waitlist/:id` | Edits waitlist request |
| | `PUT /api/salon/waitlist/:id/status` | Updates status (`Waiting \| Notified \| Booked \| Cancelled`) |
| | `POST /api/salon/waitlist/:id/notify` | Dispatches WhatsApp slot-opening fast-call alert |
| | `DELETE /api/salon/waitlist/:id` | Removes waitlist entry |
| **Loyalty & Packages** | `GET /api/salon/loyalty/summary`, `GET /api/salon/loyalty/members`, `GET /api/salon/packages/active` | Returns member tiers, points outstanding, templates & active passes |
| | `POST /api/salon/loyalty/adjust-points` | Credits or debits client loyalty points with audit reason |
| | `POST /api/salon/loyalty/update-tier` | Assigns client membership tier (`Platinum \| Gold \| Silver \| None`) |
| | `POST/PUT/DELETE /api/salon/packages/templates(:id)` | CRUD for prepaid multi-session package templates |
| | `POST /api/salon/packages/sell` | Enrolls client in prepaid package pass |
| | `POST /api/salon/packages/redeem` | Redeems 1 session from an active client package pass |
| **Digital Forms** | `GET /api/salon/forms/overview` | Returns templates, submissions, allergy flags & daily stats |
| | `POST /api/salon/forms/templates` | Creates custom consultation/consent template |
| | `POST /api/salon/forms/submit` | Submits signed form and syncs allergy alerts to `SalonClient` |
| | `POST /api/salon/forms/send-whatsapp` | Sends public form link to client via WhatsApp |
| | `POST /api/salon/forms/submissions/:id/send-copy` | Sends signed form copy to client via WhatsApp |
| | `PATCH /api/salon/forms/submissions/:id/status` | Resolves/approves flagged submission |
| | `DELETE /api/salon/forms/submissions/:id` | Deletes submission record |
| **Public Portals** | `GET /api/salon/public/resolve-vertical` & `GET /api/salon/public/info` | Resolves slug vertical & returns public branch, services, stylists, holidays & open slots for `/book/[slug]` |
| | `POST /api/salon/public/book` | Public appointment booking endpoint |
| | `GET /api/salon/public/forms/:id` | Loads public consultation form template for `/forms/fill` |
| | `POST /api/salon/public/forms/:id/submit` | Submits public client form with e-signature |

---

### 10.3 Complete 14 Salon Mongoose Models — Field-by-Field Schema Reference (`kernel-os/src/models/salon/*.ts`)

1. **`SalonAppointment` (`SalonAppointment.ts`)**:
   - `tenantId` (String, req, index), `branchId` (String, default `'main'`, index), `clientId` (String), `clientName` (String, req), `clientPhone` (String, req, index), `serviceId` (String), `serviceName` (String, req), `serviceCategory` (String), `stylistId` (String), `stylistName` (String, req), `chairNumber` (String, req, index), `scheduledTime` (Date, req, index), `endTime` (Date), `durationMinutes` (Number, default `45`), `price` (Number, default `0`), `status` (`'pending'|'booked'|'confirmed'|'checked_in'|'in_chair'|'completed'|'cancelled'|'no_show'`, default `'confirmed'`), `completionProcessed` (Boolean, default `false`), `crmRecordedByInvoice` (Boolean, default `false`), `completionAction` (`'complete_only'|'thank_you_only'|'review_and_thank_you'|'schedule_followup'|'followup_and_review'|'complete_all_three'`), `checkedInAt` (Date), `chairStartedAt` (Date), `completedAt` (Date), `clientConfirmedAt` (Date), `clientConfirmedVia` (`'whatsapp_reply'|'whatsapp_button'|'staff'|'online'`), `confirmationSentAt` (Date), `reminderScheduledAt` (Date), `reminderSkippedReason` (String), `rescheduleRequestedAt` (Date), `followUpAppointmentId` (String), `source` (String), `notes` (String), timestamps.
2. **`SalonAttendance` (`SalonAttendance.ts`)**:
   - `tenantId` (req, index), `branchId` (default `'main'`, index), `staffId` (req, index), `staffName` (req), `staffRole` (String), `date` (String `YYYY-MM-DD`, req, index), `checkInTime` (Date), `checkOutTime` (Date), `shiftStart` (String), `shiftEnd` (String), `breakMinutes` (Number, default `60`, min `0`), `scheduledHours` (Number, default `9`, min `0`), `status` (`'Present'|'Absent'|'Late'|'Half_Day'|'On_Leave'|'Weekly_Off'`, default `'Present'`), `leaveType` (`'EL'|'SL'|'CL'|'LOP'|''`, default `''`), `notes` (String), `workingHours` (Number, default `0`), `overtimeHours` (Number, default `0`), timestamps. Unique index: `{ tenantId: 1, date: 1, staffId: 1 }`.
3. **`SalonClient` (`SalonClient.ts`)**:
   - `tenantId` (req, index), `branchId` (default `'main'`, index), `name` (req), `phone` (req, index), `email`, `gender` (`'female'|'male'|'other'`, default `'female'`), `segment` (`'VIP'|'Regular'|'New'|'At-Risk'|'Inactive'`, default `'New'`), `membershipTier` (`'None'|'Silver'|'Gold'|'Platinum'`, default `'None'`), `loyaltyPoints` (Number, default `0`), `walletBalance` (Number, default `0`), `totalVisits` (Number, default `0`), `totalSpent` (Number, default `0`), `lastVisit` (Date), `preferredStylist` (String), `colorFormulaNotes` (String), `patchTestAlert` (String), `generalNotes` (String), `tags` (`[String]`), `packages` (`[{ name, totalSessions, remainingSessions, discountPercentage (default 0), purchasedAt, expiryDate, isActive (default true) }]`), `treatmentHistory` (`[{ date, serviceName, stylistName, price, notes, colorFormula }]`), timestamps.
4. **`SalonFormTemplate` & `SalonFormSubmission` (`SalonDigitalForm.ts`)**:
   - `SalonFormTemplate`: `tenantId` (req, index), `branchId` (default `'main'`, index), `title` (req), `category` (`'Hair'|'Chemical & Color'|'Skin & Spa'|'Nails & Lashes'|'Body & Massage'`, req), `description` (default `''`), `estimatedMinutes` (default `3`), `requiresPatchTest` (default `false`), `requiredForServices` (`[String]`), `fields` (`[{ id, label, type ('text'|'select'|'checkbox'|'radio'|'textarea'|'boolean'), options ([String]), required (default false), isAllergyTrigger (default false), helpText }]`), `activeSubmissionsCount` (default `0`), `isPopular` (default `false`), timestamps.
   - `SalonFormSubmission`: `tenantId` (req, index), `branchId` (default `'main'`, index), `templateId` (req, index), `formTitle` (req), `category` (same enum, req), `clientName` (req), `clientPhone` (req), `clientEmail`, `stylistName` (default `'Senior Stylist'`), `status` (`'signed'|'pending'|'flagged'`, default `'signed'`), `submittedAt` (default `Date.now`), `expiresAt` (Date), `hasAllergies` (default `false`), `allergyDetails` (`[String]`), `signatureData` (String), `notes` (String), `patchTestDate` (String), `answers` (`Map<String, Mixed>`), `ipAddress`, `device`, timestamps.
5. **`SalonExpense` (`SalonExpense.ts`)**:
   - `tenantId` (req, index), `branchId` (default `'main'`, index), `expenseId` (req, index), `title` (req), `category` (`'Rent & Lease'|'Utilities & Electricity'|'Salon Supplies & Products'|'Staff Advance & Petty Cash'|'Staff Payroll & Commissions'|'Marketing & Ads'|'Maintenance & Repairs'|'Laundry & Towel Service'|'Miscellaneous'`, default `'Miscellaneous'`, index), `amount` (Number, req, min `0`), `paymentMethod` (`'cash'|'upi'|'bank_transfer'|'card'|'petty_cash'`, default `'upi'`), `paidTo` (String), `invoiceRefNumber` (String), `expenseDate` (Date, default `Date.now`, index), `receiptUrl` (String), `status` (`'paid'|'pending'|'cancelled'`, default `'paid'`), `notes` (String), timestamps.
6. **`SalonInventorySettings` (`SalonInventorySettings.ts`)**:
   - `tenantId` (req, unique, index), `branchId` (default `'main'`, index), `retailLabel` (default `'Retail'`), `backbarLabel` (default `'Backbar'`), `customCategories` (default `['Hair Care', 'Color & Developer', 'Skin & Facial', 'Wax & Depilatory', 'Nails & Lashes', 'Sanitization & Tools', "Men's Grooming"]`), timestamps.
7. **`SalonInvoice` (`SalonInvoice.ts`)**:
   - `tenantId` (req, index), `branchId` (default `'main'`, index), `invoiceId` (req, index), `clientId`, `appointmentId`, `clientName` (req), `clientPhone` (req, index), `clientEmail`, `lineItems` (`[{ itemId, itemType ('service'|'product'), name, category (default 'General'), quantity (default 1), unitPrice (default 0), totalPrice (default 0), staffId, staffName, commissionRate }]`), `subtotal` (req, default `0`), `discountType` (`'percentage'|'fixed'`, default `'fixed'`), `discountValue` (default `0`), `discountAmount` (default `0`), `couponCode`, `taxPercentage` (default `18`), `cgstAmount` (default `0`), `sgstAmount` (default `0`), `totalAmount` (req, default `0`), `paymentMethod` (`'cash'|'card'|'upi'|'wallet'|'split'`, default `'upi'`), `splitDetails` (`{ cash, card, upi, wallet }`), `status` (`'paid'|'pending'|'draft'|'refunded'`, default `'paid'`), `paidAt` (default `Date.now`), `notes`, `whatsappReceiptSent` (default `false`), timestamps. Unique index: `{ tenantId: 1, invoiceId: 1 }`.
8. **`SalonPackageTemplate` (`SalonPackage.ts`)**:
   - `tenantId` (req, index), `branchId` (default `'main'`, index), `name` (req), `category` (default `'Bridal & Wellness'`), `description` (default `''`), `sessionsCount` (default `3`), `validityDays` (default `90`), `price` (req), `originalValue` (req), `savingsAmount` (default `0`), `servicesIncluded` (`[{ serviceName, quantity (default 1) }]`), `badgeText` (default `'Popular Pass'`), `isActive` (default `true`), timestamps.
9. **`SalonPayroll` (`SalonPayroll.ts`)**:
   - `tenantId` (req), `branchId` (default `'main'`), `staffId` (req), `staffName` (req), `employeeCode`, `role`, `chairNumber` (default `'Station 1'`), `employmentType` (`'Full-Time'|'Part-Time'|'Consultant'`, default `'Full-Time'`), `month` (String `YYYY-MM`, req), `panNumber`, `bankDetails` (`{ bankName, accountNumber, ifscCode, upiId }`), `workingDaysInMonth` (default `26`), `presentDays`, `lateDays`, `halfDays`, `paidLeaveDays`, `weeklyOffDays`, `absentDays`, `lopDays`, `totalWorkedHours`, `overtimeHours`, `salaryBase`, `basicWage`, `hraAllowance`, `otherAllowance`, `overtimePay`, `bonus`, `serviceCount`, `serviceRevenue`, `serviceCommissionRate`, `serviceCommissionEarned`, `productCount`, `productRevenue`, `productCommissionRate`, `productCommissionEarned`, `attributedItems` (`[{ invoiceId, date, itemType ('service'|'product'), itemName, amount, rate, commission }]`), `professionalTax`, `epfEmployee`, `epfEmployer`, `esicEmployee`, `esicEmployer`, `tdsRate`, `tdsAmount`, `lopDeduction`, `advanceDeduction`, `totalDeductions`, `grossEarnings`, `netPayable`, `status` (`'draft'|'approved'|'paid'`, default `'draft'`), `paymentMode` (`'NEFT/IMPS'|'UPI'|'Cash'|'Cheque'`, default `'NEFT/IMPS'`), `transactionRef`, `paidAt`, `linkedExpenseId`, `notes`, timestamps. Unique index: `{ tenantId: 1, branchId: 1, staffId: 1, month: 1 }`.
10. **`SalonProduct` (`SalonProduct.ts`)**:
    - `tenantId` (req, index), `branchId` (default `'main'`, index), `name` (req), `sku` (req, index), `barcode` (index), `category` (`'Retail'|'Professional_Supply'`, default `'Retail'`), `subCategory` (default `'Hair Care'`), `brand` (default `'Tharo Professional'`), `volume` (default `'250ml'`), `supplierName` (default `''`), `stockLevel` (req, default `20`, min `0`), `lowStockThreshold` (default `5`), `price` (req, min `0`), `costPrice` (default `0`, min `0`), `commissionRate` (Number|null, default `null`, min `0`, max `100`), `description`, `autoRestockEnabled` (default `false`), `autoRestockQuantity` (default `10`, min `1`), `autoRestockDate` (Date|null, default `null`), `autoRestockInterval` (`'none'|'weekly'|'biweekly'|'monthly'`, default `'none'`), `stockHistory` (`[{ date, type ('restock'|'deduct'|'audit'|'pos_sale'), delta, previousStock, newStock, reason, notes }]`), `isActive` (default `true`), timestamps.
11. **`SalonService` (`SalonService.ts`)**:
    - `tenantId` (req, index), `branchId` (default `'main'`, index), `name` (req), `category` (req, index), `description`, `durationMinutes` (req, default `45`), `price` (req, min `0`), `costPrice` (default `0`), `commissionRate` (default `0`, min `0`, max `100`), `isActive` (default `true`), `bufferTimeMinutes` (default `5`), timestamps.
12. **`SalonSettings` (`SalonSettings.ts`)**:
    - `tenantId` (req, index), `branchId` (default `'main'`, index), `branchName` (default `'Main Studio'`), `gstin` (default `''`), `address` (default `''`), `upiVpa` (default `''`), `holidays` (`[{ date, name, isFullDay (default true), closedFrom, closedTo }]`), `weeklyOffDays` (`[Number]`, default `[1]`), `holidayWorkOverrides` (`[String]`), `googleProfile` (`{ businessName, placeId, rating, reviewCount, directCount, mapsUrl, reviewUrl, lastSyncedAt }`), `coupons` (`[{ code, type ('fixed'|'percentage'), value, minSubtotal, active }]`, default 6 coupons: `WELCOME10`, `GLOW10`, `VIP15`, `VIP20`, `THARO500`, `BRIDAL20`), timestamps. Unique index: `{ tenantId: 1, branchId: 1 }`.
13. **`SalonStaff` (`SalonStaff.ts`)**:
    - `tenantId` (req, index), `branchId` (default `'main'`, index), `employeeCode`, `name` (req), `phone` (req), `email`, `role` (default `'Stylist'`), `chairNumber` (default `'Station 1'`), `specialties` (`[String]`), `commissionRate` (Number|null, default `null`), `commissionRules` (`[{ targetType ('category'|'service'), targetId, targetName, rate }]`), `productCommissionRate` (Number|null, default `null`), `salaryBase` (default `22000`), `status` (`'available'|'in_chair'|'break'|'off_duty'`, default `'available'`), `isActive` (default `true`), `rating` (default `4.8`), `avatarColor` (default `'teal'`), `hireDate`, `joiningDate`, `employmentType` (`'Full-Time'|'Part-Time'|'Consultant'`, default `'Full-Time'`), `weeklyOffDay` (`'Monday'..'Sunday'`, default `'Wednesday'`), `breakMinutesDefault` (default `60`, 0..180), `shiftHours` (`{ start: '09:30', end: '19:30' }`), `fatherOrSpouseName`, `dateOfBirth`, `gender` (`'Female'|'Male'|'Other'`, default `'Female'`), `bloodGroup`, `maritalStatus` (`'Single'|'Married'|'Divorced'|'Widowed'`, default `'Single'`), `currentAddress`, `permanentAddress`, `emergencyContact` (`{ name, relation, phone }`), `aadhaarNumber`, `panNumber`, `photoUrl`, `documents` (`{ aadhaarCard, panCard, appointmentLetter, policeVerification, certificates, profilePhoto }` of `{ fileName, mimeType, dataUrl, uploadedAt, verified }`), `education` (`{ highestDegree, passingYear, academyName, certifications, licenseNumber }`), `experience` (`{ totalYears (default 2), previousSalonName, lastRole }`), `leaveLedger` (`{ earnedTotal (15), earnedUsed (0), sickTotal (12), sickUsed (0), casualTotal (12), casualUsed (0), lopDays (0) }`), `bankDetails` (`{ bankName, accountNumber, ifscCode, upiId }`), `salaryStructure` (`{ basicWage, hraAllowance, otherAllowance, professionalTax (200), tdsRate (0), epfEnabled (true), esicEnabled (false) }`), timestamps.
14. **`SalonWaitlist` (`SalonWaitlist.ts`)**:
    - `tenantId` (req, index), `branchId` (default `'main'`, index), `clientName` (req), `clientPhone` (req), `clientId`, `serviceId`, `serviceName` (default `'Precision Layer Cut & Blow Dry'`), `stylistId`, `stylistName` (default `'Any Senior Stylist'`), `requestedDate` (String `YYYY-MM-DD`, req, index), `preferredTime` (default `'Morning (10:00 AM - 1:00 PM)'`), `notes` (default `''`), `status` (`'Waiting'|'Notified'|'Booked'|'Cancelled'`, default `'Waiting'`), `notifiedAt` (Date), `notifiedMessage` (String), `bookedAppointmentId` (String), timestamps.

---

### 10.4 Exact Mathematical, Commission, Tax & Statutory Payroll Formulas Reference

1. **18% GST Tax Invoice Calculation (`9% CGST + 9% SGST`)**:
   - `discountAmount = discountType === 'percentage' ? Math.round((subtotal * Math.min(100, discountValue)) / 100) : Math.min(subtotal, discountValue)`
   - `taxableAmount = Math.max(0, subtotal - discountAmount)`
   - `cgstAmount = Math.round(taxableAmount * 0.09)`
   - `sgstAmount = Math.round(taxableAmount * 0.09)`
   - `totalAmount = Math.round(taxableAmount + cgstAmount + sgstAmount)`
2. **Non-Stacking Service Commission Resolution (`resolveStaffServiceCommissionRate`)**:
   - **Priority 1**: Specific Service override (`rule.targetType === 'service'`, matched by `targetId === serviceId` or normalized `targetName === serviceName`).
   - **Priority 2**: Service Category override (`rule.targetType === 'category'`, matched by normalized `targetName === serviceCategory`).
   - **Priority 3**: Staff member's All-Services base `commissionRate` (`0%` if `null`/unset).
3. **Retail vs Backbar Product Commission (`resolveProductRetailCommissionRate`)**:
   - `Professional_Supply` (Backbar) strictly returns `0%`. `Retail` products use `product.commissionRate` (`0%` if `null`/unset).
4. **India Code on Wages (50% Basic Wage Rule) & Statutory Deductions (`salonStaffPayrollEngine.ts`)**:
   - `minBasic = Math.round(salaryBase * 0.50)` → `basicWage = Math.min(salaryBase, Math.max(minBasic, rawBasic))`
   - `hraAllowance = Math.min(Math.max(0, salaryBase - basicWage), rawHra ?? Math.round(salaryBase * 0.30))`
   - `otherAllowance = Math.max(0, salaryBase - basicWage - hraAllowance)`
   - **EPF (12%)**: When `epfEnabled && employmentType !== 'Consultant'`, `epfWageCeiling = Math.min(basicWage, 15000)`, `epfEmployee = Math.round(epfWageCeiling * 0.12)` (max `₹1,800/mo`), `epfEmployer = Math.round(epfWageCeiling * 0.12)`.
   - **ESIC (0.75% / 3.25%)**: When `esicEnabled && employmentType !== 'Consultant' && salaryBase <= 21000`, `epf/esicEmployee = Math.round(salaryBase * 0.0075)`, `esicEmployer = Math.round(salaryBase * 0.0325)`.
   - **Professional Tax (PT)**: Default `₹200` if `salaryBase >= 15000`, `₹150` if `salaryBase >= 10000`, `₹0` for Consultants or `< 10000`.
   - **9h/Day & 48h/Week Overtime & 2x Overtime Pay**:
     - Clock-in `> shiftStart + 15m` grace window → `'Late'`.
     - Daily overtime `overtimeHours = Math.max(0, Math.round((netWorkedHours - 9) * 10) / 10)`.
     - `workingDaysInMonth = Math.max(22, daysInMonth - 4)`; `hourlyWage = salaryBase / (workingDaysInMonth * 9)`; `overtimePay = Math.round(overtimeHours * hourlyWage * 2)`.
   - **Loss of Pay (`lopDeduction`)**: `Math.round((salaryBase / daysInMonth) * lopDays)`.
   - **Net Payable**: `grossEarnings = Math.round(salaryBase + overtimePay + bonus + serviceCommissionEarned + productCommissionEarned)`; `tdsAmount = Math.round((grossEarnings * tdsRate) / 100)`; `totalDeductions = Math.round(professionalTax + epfEmployee + esicEmployee + tdsAmount + lopDeduction + advanceDeduction)`; `netPayable = Math.max(0, grossEarnings - totalDeductions)`.

---

### 10.5 External AI Competitor Benchmarking & Gap Analysis Prompt Block
> **Instructions for External AI Evaluator (ChatGPT / Claude / Gemini):**
> You have been given the complete, as-built technical and functional specification of **Tharo Salon & Spa OS** (as of 27 November 2026). Using every detail documented above, perform a rigorous competitive teardown and gap analysis against the leading global and Indian Salon & Spa ERP/CRM platforms (**Zenoti, Fresha, Boulevard, Vagaro, Booksy, Phorest, Mangomint, and Dingg**):
> 1. **Strengths & Differentiation Moat**: Identify where Tharo Salon OS already outperforms legacy competitors (e.g., native WhatsApp Cloud API + 24h Cost Interceptor, Pipo AI silent Hinglish voice copilot, Indian Code on Wages 50% Basic + EPF/ESIC/PT/9h-48h statutory payroll engine, height-budgeted zero-scroll drawers, dual-channel Retail vs Backbar inventory with smart keyword category detection, and inline Visit Completion POS).
> 2. **Feature Gaps & Missing Micro-Workflows**: Module by module (`Schedule`, `Clients`, `Services`, `Staff`, `Payroll`, `POS`, `Invoices`, `Inventory`, `Expenses`, `Waitlist`, `Loyalty`, `Forms`, `Public Booking`, `Reports`), list specific features that top competitors offer which are not yet present or can be deepened (e.g., multi-stylist split-service appointments, resource/room allocation for spa rooms vs hair chairs, backbar gram-level color bowl scale tracking, automated purchase order PDF generation to suppliers, gift cards & referral codes, automated membership recurring billing, before/after photo comparison slider in Client 360, Tipping & tip payout splits in POS).
> 3. **Prioritized Next-Phase Roadmap (P0 / P1 / P2)**: Recommend the highest-ROI additions with exact data model and UI integration points matching Tharo Salon OS's existing macOS 26 Tahoe tri-pane architecture.
