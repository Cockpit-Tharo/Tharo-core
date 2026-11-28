# THARO CLINIC & DENTAL PRACTICE OS — MASTER SYSTEM & ARCHITECTURE CONTEXT
> **Vertical ID:** `dental` (`Dental Clinic ERP` / `Clinic OS` / `clinic.tharo.tech`)
> **Document Snapshot Timestamp:** 27 November 2026, 6:35 PM IST
> **Purpose:** 100% exhaustive, self-contained technical, functional, clinical, UI/UX, frontend, and backend specification of **Tharo Clinic & Dental Practice OS** and its underlying **Tharo Omnichannel WhatsApp & Pipo AI Platform**. Designed for direct ingestion by external AI evaluators, clinical product architects, and engineering audits to understand every micro-interaction, database field, clinical safety lock, drawer, table/grid view, FDI Odontogram chart, and workflow currently built, and to benchmark against global & Indian dental/clinic ERP competitors (**Practo Ray, CareStack, Dentrix, Curve Hero, Clinicea, MocDoc, Clove Dental ERP, Open Dental**).

---

## PART 1: Executive Summary, Clinical ERP Business Model & Latest System Snapshot (As of 27 Nov 2026, 6:35 PM)

### 1.1 Core Business Model & Product Identity
**Tharo Clinic & Dental Practice OS** is a browser-based, multi-tenant, multi-branch enterprise Dental & Medical Practice Management ERP, Electronic Medical Record (EMR) & Digital Imaging Vault, Interactive 32/20-Tooth FDI Odontogram, CSSD Sterilization & Prosthetic Lab Tracker, TPA Insurance Claims Ledger, Point-of-Sale (POS), and native WhatsApp CRM.

It solves the fragmentation of legacy clinical softwares (where scheduling, tooth charting, X-ray storage, lab tracking, pharmacy inventory, tally billing, and WhatsApp patient recalls live in disconnected tools) by unifying **four layers** inside a single macOS 26 Tahoe workspace:
1. **16 Purpose-Built Clinical & Practice Operations Modules (`DentalSubTab`)**:
   - `dashboard` (Overview Cockpit, Live Operatory Telemetry Bar, 20 Clinical Bento Widgets, Smart Stacks)
   - `appointments` (Proportional 15-Minute Operatory Chair Calendar, Table View, 6-Month Hygiene Recall Engine, Chairs & Holidays Manager, Visit Completion Follow-Up Engine)
   - `patients` (Patient EMR Directory, Allergy & Contraindication Alerts, Multi-Category Radiograph/DICOM/IOPA/OPG/CBCT Imaging Vault, Granular Deletion Scope Modal, Bulk CSV Importer)
   - `services` (Clinical Procedures & ADA Tariff Menu, 9 Specialties, Bill-of-Materials `BOM` Consumable Auto-Deduction Builder)
   - `odontogram` (Interactive 32-Tooth Adult & 20-Tooth Pediatric FDI SVG Dental Arch Chart, 5-Polygon Surface Map `M/D/O/B/L`, 220×220 Surface Zoom Paint Modal, Multi-Phase Treatment Plan & Estimate Builder)
   - `prescriptions` (Digital Rx Pad, Penicillin Allergy Contraindication Safety Lock & Automatic Clindamycin Substitution, Drug Formulary Presets, Letterhead Print & WhatsApp Rx Dispatch)
   - `pos` (2-Column Chairside Checkout Terminal, Automatic Cart Population from Unbilled Odontogram Plans & Completed Visits, Unpaid Balance Collection Banner, EMI Installment Builder, TPA Claim Attachment, Cash Change Calculator, Dynamic NPCI UPI QR)
   - `invoices` (Billing & Finance Ledger, Invoices vs Treatment Plans Sub-Views, SAC 999312 Tally Prime XML & Zoho Books CSV Exporter, A4 Tax Receipt, Partial Payment Collector, EMI Schedule Manager)
   - `inventory` (Clinical Consumables & OTC Pharmacy Stock, Batch & 30-Day Expiry Watch, Inter-Branch Stock Transfers `Requested → In Transit → Received`)
   - `expenses` (7-Category Clinic Operating Outflow Ledger, Lab Partner Payout & Payroll Sync, Recurring Expense Tracking)
   - `staff` (Doctors, Hygienists & Support Roster, Duty Status Gating, Daily Shift Timecards, Single-Use Cryptographic Staff Invite Links)
   - `payroll` (Monthly Doctor Procedure Commission Auto-Calculator from Paid/Partial Invoices + Base Retainer + Bonus - TDS/Leave Deductions, Payslips & UTR Disbursement)
   - `forms` (5 Built-In Informed Consent Templates `RCT | Surgical Extraction | Implant | Ortho Agreement | Medical Intake`, Chairside HTML5 `<canvas>` E-Signature Pad, Public Mobile Signing `/consent/[id]`)
   - `insurance` (4-Stage Cashless & Reimbursement TPA Claim Tracker `Submitted → Preauthorized → Approved → Settled`, 30-Day Overdue Escalation, Automatic Invoice Ledger Reconciliation on Settlement)
   - `lab_tracker` (Prosthetic & Aligner Lab Orders `Impression → Sent → Fabrication → Ready → Received → Fitted`, VITA Classical Shade Guide, Lab Partner Directory & Payable Settlement with Auto-Expense Logging)
   - `sterilization` (CSSD Autoclave Compliance Registry, B-Class/N-Class Cycle Parameters `°C / PSI / Mins`, Class-5 Chemical Indicator & Biological Spore Test Tracking)
2. **Persistent Collapsible Clinical Context Bar (`DentalHubView.tsx`)**:
   - Sits below the top workspace header across all operational views, maintaining the **Active Attending Doctor** (`DentalSelect` filtered by active duty doctors) and **Active Chair Patient** (auto-resolved from `in_process` → `checked_in` → `activePatient` → `nextPatient`), with 1-click contextual jumps (`Chart`, `Rx & Consent`, `POS Checkout`, `Book Visit`, `Lab Order`, `Invoices`).
3. **Native Omnichannel WhatsApp Business Suite + 5 Clinical Automation Triggers**:
   - Meta WhatsApp Cloud API (`v22.0`) with **24-Hour Cost Interceptor**, **45-Minute CoEx Human Takeover Lock**, **Chats CRM**, **Contacts Segmentation** (including smart clinic connectors for `Hygiene Recall Due >6M / >1Y` and `Pending Ledger Balance`), **Meta Template Manager**, **Bulk Broadcasts**, and **Automation Studio** featuring 5 dedicated clinical triggers (`Dental Appointment Booked`, `Appointment No-Show`, `Treatment Visit Completed`, `Consumable Low Stock Alert`, `Insurance Claim Overdue >30d`) plus `DentalAdapter.ts` AI symptom triage (detects swelling/bleeding/trauma and routes to `urgent` queue).
4. **Pipo AI Silent Clinical Voice-to-Action Copilot (`Alt+V`)**:
   - Staff speaks in **English, Hindi, or Hinglish** (e.g., *"Book consultation for Mrs. Gupta with Dr. Priya tomorrow at 4 PM for tooth 36 root canal"*); Groq Whisper (`<200ms`) + `gpt-4o-mini` executes the database mutation silently and shows an undoable visual toast (`POST /api/pipo/undo`).

---

## PART 2: Shared Clinical Data Relationships, EMR Entity Graph & Multi-Branch Isolation (`x-branch-id`)

### 2.1 Multi-Tenant & Multi-Branch Isolation Contract
1. **Tenant Isolation (`tenantId`)**: Enforced on every API route via JWT middleware (`authMiddleware.ts` + `enforceTenantScope.ts`).
2. **Branch Isolation (`branchId` via `x-branch-id` Header)**:
   - Managed by `BranchContext.tsx` (`selectedBranchId`, persisted under `tharo_branches_dental`).
   - Super Admins on `PRO` / `ENTERPRISE` plans with multiple branches can also select **`All Branches`** in the top header to view consolidated cross-clinic production and patient records.
   - **Default Clinic Branches (`dentalConfig.tsx`)**:
     - `branch_calicut`: **ABC Clinic Calicut** (`CAL-01`, Flagship, 3 Operatory Chairs, Mavoor Road, Calicut, Kerala, GSTIN `32AABCA1234F1Z5`, Dental Council Reg `DENT-KMC-9921`, Manager: Dr. Aryan Mehta).
     - `branch_kochi`: **ABC Clinic Kochi** (`KOC-02`, Satellite, 4 Operatory Chairs, Panampilly Nagar, Kochi, Kerala, Reg `DENT-KMC-9922`, Manager: Dr. Priya Sharma).
     - `branch_bangalore`: **ABC Clinic Bangalore** (`BLR-03`, Specialist, 3 Operatory Chairs, Indiranagar 100ft Rd, Bangalore, Karnataka, GSTIN `29AABCA1234F1Z8`, Reg `DENT-KDC-8812`, Manager: Dr. Anil Verma).

### 2.2 Clinical Entity-Relationship & Cross-Module Data Flow Diagram

```mermaid
erDiagram
    TENANT ||--o{ DENTAL_BRANCH : "operates clinic branches"
    DENTAL_BRANCH ||--o{ DENTAL_CHAIR : "contains operatory rooms 1..N"
    DENTAL_BRANCH ||--o{ DENTAL_HOLIDAY : "schedules clinic closures & doctor leaves"
    TENANT ||--o{ CUSTOMER : "WhatsApp CRM patient record"
    CUSTOMER ||--o| DENTAL_CHART : "1:1 FDI 32/20 tooth state + allergies"
    CUSTOMER ||--o{ DENTAL_CONDITION : "per-tooth surface & condition history"
    CUSTOMER ||--o{ DENTAL_IMAGING : "IOPA / OPG / CBCT / intraoral radiographs"
    CUSTOMER ||--o{ DENTAL_APPOINTMENT : "operatory chair bookings & recall visits"
    DENTAL_STAFF ||--o{ DENTAL_APPOINTMENT : "attending doctorId & chairName"
    CUSTOMER ||--o{ DENTAL_TREATMENT_PLAN : "multi-visit proposed/approved/in_progress plans"
    DENTAL_SERVICE ||--o{ DENTAL_TREATMENT_PLAN : "procedure tariff & BOM consumables"
    DENTAL_TREATMENT_PLAN ||--o| DENTAL_INVOICE : "converts or auto-loads into POS cart"
    DENTAL_APPOINTMENT ||--o| DENTAL_INVOICE : "completes into POS checkout"
    DENTAL_INVOICE ||--o{ DENTAL_INVENTORY_ITEM : "auto-deducts BOM & retail consumables"
    DENTAL_INVOICE ||--o| DENTAL_INSURANCE_CLAIM : "links TPA claim & reconciles on settlement"
    DENTAL_INVOICE ||--o{ DENTAL_PAYROLL : "aggregates doctor procedure commissions"
    CUSTOMER ||--o{ DENTAL_PRESCRIPTION : "checks allergies & dispatches Rx"
    CUSTOMER ||--o{ DENTAL_CLINICAL_FORM : "chairside or mobile /consent/:id e-signature"
    CUSTOMER ||--o{ DENTAL_LAB_ORDER : "crown/aligner prosthesis order"
    DENTAL_VENDOR ||--o{ DENTAL_LAB_ORDER : "fabricates prosthesis & accrues payable"
    DENTAL_VENDOR ||--o{ DENTAL_EXPENSE : "vendor payout auto-logs clinic expense"
    DENTAL_BRANCH ||--o{ DENTAL_STOCK_TRANSFER : "transfers consumables between branches"
    DENTAL_BRANCH ||--o{ DENTAL_STERILIZATION_LOG : "logs autoclave B-class & spore cycles"
```

### 2.3 Cross-Module Clinical Automation & Safety Invariants
1. **Penicillin Allergy Contraindication Lock (`PrescriptionManagerView.tsx` & `dentalRouter.ts`)**:
   - When a patient's `DentalChart.allergies` or `Customer` medical alerts include `Penicillin Allergy`, opening the Prescription pad displays a high-visibility contraindication banner, automatically swaps the `+ Post-RCT` and `+ Post-Extraction` quick regimen presets from `Augmentin 625mg` (Amoxicillin + Clavulanate) to Penicillin-safe `Dalacin C 300mg` (Clindamycin), and blocks saving any Penicillin-group drug unless the prescribing doctor explicitly checks the clinical override authorization (`overrideAllergy: true`).
2. **BOM (Bill of Materials) Consumable Auto-Deduction (`DentalService` → `DentalInvoice` → `DentalInventoryItem`)**:
   - Each `DentalService` procedure can map linked `consumables` (`inventoryItemId`, `quantityPerProcedure`). When a procedure is billed in POS or an appointment completes, the backend automatically deducts the mapped quantities from `DentalInventoryItem.quantity` and marks `consumablesDeducted = true`.
3. **Odontogram → Treatment Plan → POS Auto-Population (`PointOfSaleView.tsx`)**:
   - Selecting a patient in POS runs `autoPopulateForCustomer`, automatically loading any unbilled `DentalTreatmentPlan` items (`proposed` / `approved` / `in_progress`) and active `DentalAppointment` procedures into the checkout cart with FDI tooth numbers pre-tagged.
4. **TPA Insurance Settlement → Invoice Reconciliation (`PATCH /api/dental/insurance-claims/:id/status`)**:
   - Advancing a `DentalInsuranceClaim` to `'settled'` automatically appends an `'insurance'` payment record (`amount: claimAmount`) to the linked `DentalInvoice`, recalculates `amountPaid` and `pendingDue`, and updates `paymentStatus` to `'paid'` or `'partial'`.
5. **Lab Partner Payable Settlement → Expense Sync (`POST /api/dental/vendors/:id/pay`)**:
   - Settling an outstanding balance with a `DentalVendor` decrements `vendor.pendingPayable` and, when `logExpense: true` is checked, atomically creates a `DentalExpense` record (`category: 'lab_fees'`).
6. **Doctor Procedure Commission Aggregation (`GET /api/dental/payroll?month=YYYY-MM`)**:
   - Scans all `paid` and `partial` `DentalInvoice` documents for `YYYY-MM`, matches each billed line item to its `DentalService.commissionRate` (defaulting to `doctor.commissionRate` or `18%`), and updates the attending doctor's monthly `procedureCommissions` and `netPayout`.

---

## PART 3: Navigation Hierarchy & 4-Zone macOS 26 Tahoe Platform Shell (`#dental-os-workspace`)

### 3.1 The 4-Zone Platform Shell & Global Spotlight Search (`CommandSearchModal.tsx`)
1. **Zone 1 — Far-Left Stationary Utility Rail (`UtilityRail.tsx`, `52px` wide, `z-[45]`)**:
   - Top Stack: Universal `Go Back` button (`<ArrowLeft />`), Operator Profile Avatar (`36×36px` with live status ring: `online` emerald, `inclinic` amber, `offline` rose).
   - Bottom Stack: `Edit Widgets` (`<LayoutGrid />` opening the `640×548px` Flush-Left Widget Gallery), `Appearance Toggle` (`<Sun />` Daylight / `<Moon />` Neutral Obsidian Dark Mode), and `Settings` (`<Settings />` opening the 2-Stage Floating Settings Popover).
2. **Zone 2 — Left Collapsible OS Features Drawer (`FloatingNavRail.tsx`, `224px` expanded ↔ `56px` collapsed)**:
   - Displays active clinic branch (`currentBranch.name`, e.g., `"ABC Clinic Calicut"`) and location subtitle (`"Calicut, Kerala"`), plus the 12 primary Clinic Operations navigation items with multi-line wrapped labels and collapsed breakout tooltip pills.
3. **Zone 3 — Slim Fixed Upper Platform Bar (`Header.tsx`, `46px` height, `z-30`)**:
   - Leading Group: Mobile drawer trigger, `#25D366` WhatsApp Brand Toggle Squircle + `0.22s` collapsible segmented capsule (`Chats | Contacts | Templates | Broadcast`), `1px` vertical divider, `Automate` pill, `Connectors` pill.
   - Trailing Group: Hover-expanding `Wallet` pill (`₹{walletBalance}`), hover-expanding `Suggestions` pill, adaptive **`Global Search (⌘K)` (`CommandSearchModal.tsx`)** anchored popover (`400×520px z-265` with keyboard arrow navigation `↑/↓/Enter/Esc` and `220ms` debounced search across `Recommended Features`, `Navigation & Tools`, live `Patients & Contacts`, `Projects & Inventory`, and `System & Settings`), `Pipo AI Copilot` trigger (`Alt+V`), and `Notifications` bell (`NotificationDrawer.tsx`).
4. **Zone 4 — Main Clinical Workspace (`#dental-os-workspace`) + Right Collapsible Pipo AI Drawer (`PipoAIDrawer.tsx`, `348px / 368px`)**:
   - Managed by `useAdaptiveWorkspaceLayout.ts` (`1060px` right inspector docked/floating threshold, `1020px` left filter drawer docked/overlay threshold, `700px` narrow overlay mutual-exclusion threshold, `680px` mobile bottom sheet & search compaction threshold).

### 3.2 The 12 Primary Sidebar Navigation Items & Intra-Module Sub-Navigation
In `FloatingNavRail.tsx` (`dentalConfig.tsx`), Clinic Operations displays 12 primary navigation items, while `DentalHubView.tsx` provides clean intra-module `SegmentedSubNav` pills for multi-tab clinical, billing, and HR groups so all **16 `DentalSubTab` modules** are accessible in 1 click:

| Sidebar Nav Item | Label & Sublabel | Hosted `DentalSubTab`(s) & Intra-Module `SegmentedSubNav` Pills |
|---|---|---|
| **1** | **Overview** — *Daily Pulse & KPIs* | `dashboard` |
| **2** | **Appointments** — *Calendar, Queue & Recalls* | `appointments` (Internal switcher: `Table \| Calendar \| Recalls`) |
| **3** | **Patients** — *EMR & X-Ray Vault* | `patients` (Internal inspector switcher: `EMR Summary \| Imaging Vault`) |
| **4** | **Odontogram** — *Tooth Chart & Plans* | `odontogram` (`Adult Permanent (32) \| Pediatric Deciduous (20)` + `Chart \| Plan \| Scans`) |
| **5** | **Rx & Consent** — *Prescriptions & E-Sign* | **Sub-Nav Pill 1:** `Prescriptions (Rx)` (`prescriptions`)<br>**Sub-Nav Pill 2:** `Digital Consent Forms` (`forms`) |
| **6** | **Point of Sale** — *Checkout & Receipts* | `pos` |
| **7** | **Billing & Finance** — *Invoices, TPA & Expenses* | **Sub-Nav Pill 1:** `Invoices & Treatment Plans` (`invoices`)<br>**Sub-Nav Pill 2:** `Insurance & TPA Claims` (`insurance`)<br>**Sub-Nav Pill 3:** `Clinic Expenses` (`expenses`) |
| **8** | **Dental Lab** — *Orders & Partners* | `lab_tracker` (Internal switcher: `Lab Orders \| Lab Partners`) |
| **9** | **Inventory** — *Stock & Transfers* | `inventory` (Internal switcher: `Stock Inventory \| Branch Transfers`) |
| **10** | **Sterilization** — *Autoclave & Spore Log* | `sterilization` |
| **11** | **Services** — *Procedures & Pricing* | `services` |
| **12** | **Staff & Payroll** — *Attendance & Commissions* | **Sub-Nav Pill 1:** `Staff & Attendance` (`staff`)<br>**Sub-Nav Pill 2:** `Payroll & Commissions` (`payroll`) |

### 3.3 Shared Clinical UI Primitives Catalog (`web/src/components/dental/shared/*`)
1. **`DentalKpiStrip.tsx`**: Collapsible 4-column clinical KPI metric card strip (`DentalKpiStrip`, `DentalKpiCard`).
2. **`DentalToolbarPrimitives.tsx`**: Shared workspace toolbar, adaptive left filter drawer (`DentalAdaptiveFilterDrawer`), disclosure sections (`DentalFilterDisclosureSection`), search bar (`DentalToolbarSearch`), dynamic viewport pagination (`useDentalDynamicPageSize`, `DentalListPagination`), and overflow menus.
3. **`DentalInspectorContext.tsx`**: Right split inspector provider & container coordinating `compact / standard / wide` clinical drawers across docked, floating, and mobile sheet modes.
4. **`DentalPagedForm.tsx`**: Zero-scroll height-budgeted form pagination engine packing clinical form blocks into `"Page X of Y"` steps.
5. **`DentalValidationPopover.tsx`**: Custom DOM form validation engine with portaled `z-[9999]` validation popover and Indian 10-digit phone check.
6. **`DentalSelect.tsx`**: Portaled Liquid Glass dropdown menu with search, optgroups, and auto-widening.
7. **`DentalDatePicker.tsx`**: Portaled calendar date picker (`dd-mm-yyyy`) with holiday & doctor-leave indicators.
8. **`DentalSegmentedControl.tsx`**: Concentric `.salon-tahoe-track` segmented pill switcher with persistent GPU `translate3d` thumb.
9. **`DentalActionPopover.tsx`**: Portaled row/card context action menu (`DentalActionMenu`).
10. **`DentalConfirmPopover.tsx`**: Non-blocking two-step confirmation popover & clinical toast notices.
11. **`DentalMotionAndUI.ts`**: Shared Framer Motion spring constants (`SHEET_SPRING`, `POPOVER_SPRING`) and surface tokens.

---

## PART 4: Clinical RBAC Permission Architecture, Doctor Duty Gating & Patient PII Masking

### 4.1 Default Clinic Roles (`dentalConfig.tsx` & `RoleGuard.tsx`)
Enforced across frontend components via declarative `<RoleGuard allowed={[...]} />` (`web/src/components/auth/RoleGuard.tsx`), `BranchContext.tsx`, and backend `rolesRouter.ts` across **17 Clinical & Administrative Permission Modules** (`Patient Management`, `Appointments`, `Doctors & Staff`, `Dental Treatment Plans`, `Billing & Invoices`, `Payments & Refunds`, `Pharmacy & Inventory`, `Laboratory Management`, `CRM & Marketing`, `HR & Payroll`, `Finance & Accounting`, `Reports & Analytics`, `Branch Management`, `System Configuration`, `Integrations & APIs`, `Data Export & Backup`, `Audit & System Logs`):
1. **`role_super_admin` (`Super Admin`)**: Organisation-wide authority across all 16 clinical & financial modules, multi-branch setup, doctor invitations, refund/discount overrides, patient data exports, and audit log governance.
2. **`role_clinic_admin` (`Clinic Admin`)**: Branch operations lead managing appointments, doctor schedules, billing, and front-desk workflows.
3. **`role_dentist` (`Dentist / Doctor`)**: Clinical EMR charts, FDI odontograms, treatment plans, prescription generation, diagnosis, and patient care.
4. **`role_receptionist` (`Receptionist`)**: Front-desk check-in, operatory queue triage, WhatsApp appointment booking, and POS checkout.
5. **`role_accountant` (`Accountant`)**: Billing ledgers, Tally XML/CSV exports, TPA insurance claim settlements, GST filings, and expense reports.

### 4.2 Doctor Duty Gating (`isDoctorDutyActive` & `getBranchDoctors` in `BranchContext.tsx`)
- Identifies clinical doctors automatically (`isDentalDoctorStaff`: prefix `Dr.` or role matching `doctor|dentist|surgeon|orthodontist|endodontist|prosthodontist|periodontist`).
- Checks `accountStatus !== 'Suspended' && accountStatus !== 'Deactivated'` and `dutyStatus !== 'away' && dutyStatus !== 'offline'`.
- Doctors marked off-duty or on leave (`DentalHoliday` with `type: 'doctor_leave'`) are automatically badged or gated in the Clinical Context Bar, Appointment Scheduler, and POS Doctor selector.

### 4.3 Patient PII Masking (`shouldMaskPatientPii` in `web/src/lib/dentalMasking.ts`)
- When accessed by restricted non-admin roles, patient phone numbers are automatically masked (`+91 ••••• •3210`) across the Patient Directory, Appointments table, and Inspector headers to prevent unauthorized patient database scraping.

### 4.4 Immutable Clinical & Financial Governance Audit Trail (`DentalAuditLog`)
- Every sensitive clinical or financial action (`INVOICE_EDIT`, `DISCOUNT_OVERRIDE`, `REFUND_ISSUED`, `PATIENT_DELETED`, `STOCK_ADJUSTMENT`, `PRICE_MODIFIED`, `CHAIR_MAINTENANCE`, `HOLIDAY_ADDED`, `BULK_IMPORT`) logs an immutable `DentalAuditLog` entry with `actorId`, `actorName`, `actorRole`, `entityType`, `entityId`, `before/after` diff, and timestamp (`GET /api/dental/audit-logs`).

---

## PART 5: Master Clinical Feature Summary Matrix (All 16 Clinic Modules + Public Portals)

| # | Module (`DentalSubTab`) | Primary Component(s) | Sub-Views / Modes | Filter Drawer Sections | Right Split Inspector & Modal Modes | Primary Backend Models |
|---|---|---|---|---|---|---|
| **1** | **Overview Dashboard** (`dashboard`) | `DentalDashboardView.tsx`, `DashboardWidgetGrid.tsx` | 4 Live Operatory Readouts + `Day\|Week\|Month\|Quarter\|Year` + 20 Bento Widgets | Timeframe Switcher | Widget Context Menu & Flush-Left Gallery (`640×548px`) | `DentalAppointment`, `DentalInvoice`, `DentalChair`, `DentalLabOrder` |
| **2** | **Appointments & Recalls** (`appointments`) | `AppointmentsSplitView.tsx`, `ChairsHolidaysModal.tsx` | `Table \| Calendar (Day/Week/Month) \| Recalls` | `1. Visit Date` → `2. Status` → `3. Doctor` | `details`, `new_booking`, `edit`, `assign_slot`, `complete_visit`, `Send Booking Link` popover, `ChairsHolidaysModal` | `DentalAppointment`, `DentalChair`, `DentalHoliday`, `DentalRecallLog` |
| **3** | **Patients EMR & Imaging** (`patients`) | `PatientDirectoryView.tsx`, `BulkCsvImporterModal.tsx` | `Table \| Grid` + Inspector `EMR Summary \| Imaging Vault` | `1. Patient Segment` (`All\|Alerts\|Active RCT\|Pending Dues`) → `2. Sort Directory` | `view` (`EMR Summary` + `Imaging Vault` uploader/lightbox), `add`, `edit`, Granular Delete Modal, `BulkCsvImporterModal` | `Customer`, `DentalChart`, `DentalCondition`, `DentalImaging` |
| **4** | **Clinical Services** (`services`) | `DentalServicesView.tsx` | `Table \| Grid` | `1. Category` (9 specialties) → `2. Status` → `3. Sort` | `Add Clinical Procedure` / `Edit Procedure` (with BOM Consumable Builder) | `DentalService`, `DentalInventoryItem` |
| **5** | **FDI Odontogram & Plans** (`odontogram`) | `FdiOdontogramInteractive.tsx` | `Adult Permanent (32) \| Pediatric Deciduous (20)` + Lower Treatment Plans table | Patient Switcher + 7-Condition Legend | Tooth `#XX` Inspector (`Chart \| Plan \| Scans`) + 220×220 5-Surface Paint Modal | `DentalChart`, `DentalCondition`, `DentalTreatmentPlan`, `DentalImaging` |
| **6** | **Prescriptions (Rx)** (`prescriptions`) | `PrescriptionManagerView.tsx` | `Table \| Grid` | `1. Allergy Safety` (`All\|Penicillin Allergy`) → `2. Prescribing Doctor` → `3. Sort` | `Compose / Duplicate Rx` (with Penicillin contraindication lock), `View / Print Rx` letterhead | `DentalPrescription`, `DentalChart` |
| **7** | **Point of Sale (POS)** (`pos`) | `PointOfSaleView.tsx` | 2-Column Split Terminal (Catalog + Active Cart & Multi-Tender Settlement) | Category Chips + FDI Tooth # Tagging Bar | Inline Unpaid Balance Collector, `+ Post-Op Care`, `+ EMI Schedule`, `+ Insurance Claim`, `+ Split Tender`, UPI QR | `DentalInvoice`, `DentalTreatmentPlan`, `DentalAppointment`, `DentalInventoryItem` |
| **8** | **Billing & Invoices** (`invoices`) | `BillingInvoicesView.tsx` | `Invoices \| Treatment Plans` × `Table \| Grid` + Tally/Zoho Export | **Invoices:** `1. Payment Status` → `2. Doctor` → `3. Sort`<br>**Plans:** `1. Plan Phase` | `A4 Receipt` (`details`), `Collect (₹X)` (`payment`), `EMI Schedule` (`emi`) | `DentalInvoice`, `DentalTreatmentPlan` |
| **9** | **Inventory & Transfers** (`inventory`) | `DentalInventoryView.tsx` | `Stock Inventory \| Branch Transfers` × `Table \| Grid` | `1. Category` → `2. Stock Alert` (`Low\|Expiring <30d\|POS Retail`) → `3. Sort` | `item` (Add/Edit SKU), `adjust` (`Restock + \| Consume -`), `transfer` (Inter-Branch Manifest) | `DentalInventoryItem`, `DentalStockTransfer` |
| **10** | **Clinic Expenses** (`expenses`) | `DentalExpensesView.tsx` | `Table \| Grid` | `1. Category` (7 categories) → `2. Payment Mode` → `3. Sort` | `view`, `create`, `edit` Expense Voucher | `DentalExpense` |
| **11** | **Staff & Attendance** (`staff`) | `DentalStaffAttendanceView.tsx` | `Table \| Grid` + Attendance Date Picker | `1. Attendance Status` → `2. Clinical Role` | `clock` (Update Staff Timecard), `invite` (Cryptographic Invite Link Generator) | `DentalStaff`, `DentalAttendance` |
| **12** | **Payroll & Commissions** (`payroll`) | `DentalPayrollView.tsx` | `Table \| Grid` + Month Selector (`YYYY-MM`) | `1. Payout Status` → `2. Role` → `3. Sort` | `Adjustments & Slip`, `Disburse Payout` (UTR reference) | `DentalPayroll`, `DentalInvoice`, `DentalService` |
| **13** | **Digital Consent Forms** (`forms`) | `DentalDigitalFormsView.tsx` | `Table \| Grid` | `1. Signature Status` → `2. Form Template` (5 clinical templates) | `create`, `edit`, `view`, Chairside HTML5 `<canvas>` E-Signature Pad Modal | `DentalClinicalForm` |
| **14** | **Insurance & TPA Claims** (`insurance`) | `InsuranceClaimTracker.tsx` | `Table \| Grid` | `1. Claim Status` → `2. Insurer / TPA` → `3. Aging Window` (`>30d`) | `File New TPA Claim` / `Manage TPA Claim` (4-step stepper + automatic invoice settlement) | `DentalInsuranceClaim`, `DentalInvoice` |
| **15** | **Dental Lab Tracker** (`lab_tracker`) | `DentalLabTrackerView.tsx` | `Lab Orders \| Lab Partners` × `Table \| Grid` | `1. Case Status` (6 stages) → `2. Lab Partner` → `3. Prosthetic Type` | `new_order`, `edit_order`, `vendor_form`, `settle_payable` (with auto-expense sync) | `DentalLabOrder`, `DentalVendor`, `DentalExpense` |
| **16** | **CSSD Sterilization** (`sterilization`) | `SterilizationLogView.tsx` | `Table \| Grid` | `1. Biological Spore` (`Pending\|Pass\|Fail`) → `2. Chemical Indicator` | `Log Autoclave Cycle` (`CYC-YYYY-XXX`, `134°C`, `30 PSI`, Cassettes, Class-5 & Spore results) | `DentalSterilizationLog` |
| **17** | **Public Portals** | `PublicBookingPage.tsx`, `/consent/[id]` | `/book/[clinicSlug]`, `/consent/[id]` | 4-Step Patient Self-Booking & Mobile Consent Signing | Standalone responsive patient portals | `DentalAppointment`, `DentalClinicalForm` |

---

## PART 6: Exhaustive Module-by-Module Deep Dive (All 16 Clinic & Dental Modules)

---

### MODULE 1: Clinical Overview Dashboard (`dashboard`)
- **Source Files**: `web/src/components/dental/DentalHubView.tsx`, `web/src/components/dental/dashboard/DentalDashboardView.tsx`, `web/src/components/widgets/DashboardWidgetGrid.tsx`, `web/src/components/widgets/WidgetRegistry.ts`.

#### 1.1 Top Live Operatory Telemetry & Timeframe Bar
- **4 Live Operational Readouts**:
  1. **`Operatories`**: `{totalRooms} Chairs` (`All Branches` or active branch name).
  2. **`Doctors Active`**: `{activeDoctorsCount} Doctors` (`Attending Roster`).
  3. **`Chair Status`**: `{inChairNow} In Chair` (`{avgWaitMins} Mins Elapsed`).
  4. **`Prosthetic Lab`**: `{pendingLabs} Cases` (`In-Flight Orders`).
- **Time Scope Switcher (`DentalSegmentedControl`)**: `Day | Week | Month | Quarter | Year` (default `'week'`, `layoutId="dental-dashboard-timeframe"`).

#### 1.2 The 20 Clinic OS Bento Dashboard Widgets (`WidgetRegistry.ts`)
Hydrated by `GET /api/dental/widgets-telemetry?timeframe=${timeframe}` across `@container widgetgrid` (`1 / 2 / 4` cols, sizes `sm / md / lg / xl`, Smart Stacks up to 4 widgets):

| # | Widget ID | Title & Category | Sizes (Default) | Role Gating | Metrics Displayed & Drill-Down Target |
|---|---|---|---|---|---|
| 1 | `clinic_visits_appointments` | **Visits & Appointments** (`pulse`) | `sm, md, lg` (`sm`) | Staff Default | Total scheduled visits, growth delta, Done / In-Chair / Pending / Cancelled strip, 7-interval flow bars → `appointments`. |
| 2 | `clinic_patient_checkins` | **Patient Check-Ins** (`pulse`) | `sm, md, lg` (`sm`) | Staff Default | Checked-in total, chair intake %, avg wait time, front-desk arrival roster → `appointments`. |
| 3 | `clinic_clinical_production` | **Clinical Production** (`financials`) | `sm, md, lg` (`sm`) | Super Admin | Gross billed production `₹`, period growth %, avg case value, interval gauge → `invoices`. |
| 4 | `clinic_collections_received` | **Collections Received** (`financials`) | `sm, md, lg` (`sm`) | Super Admin | Cleared collections `₹`, realization ratio, UPI / Card / Cash / Insurance settlement mix → `invoices`. |
| 5 | `clinic_operatory_telemetry` | **Operatory Chairs Matrix** (`operations`) | `sm, md, lg, xl` (`md`) | Staff Default | Chairs 1–4+ real-time occupancy %, room state (`in_procedure / waiting / ready`), patient name, FDI procedure, doctor → `appointments`. |
| 6 | `clinic_live_queue` | **Operatory Queue** (`operations`) | `md, lg, xl` (`lg`) | Staff Default | Active chair queue with procedure, FDI tooth index, 1-click `Chart` (`odontogram`) and `Chat` (`ChatsView`) triggers → `appointments`. |
| 7 | `clinic_doctors_on_duty` | **Specialists On Duty** (`operations`) | `sm, md, lg` (`md`) | Staff Default | Attending specialists, availability (`in_chair / available / unavailable`), current patient & daily completions → `staff`. |
| 8 | `clinic_production_trend` | **Production vs Collections** (`analytics`) | `md, lg, xl` (`lg`) | Super Admin | Interactive multi-series bar chart comparing Billed vs Collected with `Revenue | Visits` toggle → `invoices`. |
| 9 | `clinic_specialty_donut` | **Clinical Specialty Mix** (`analytics`) | `sm, md, lg` (`lg`) | Super Admin | Interactive SVG donut chart across Implants, Endodontics, Aligners, Prosthodontics & Hygiene → `services`. |
| 10 | `clinic_hourly_density` | **Hourly Operatory Density** (`analytics`) | `md, lg` (`md`) | Staff Default | 09:00 AM – 07:00 PM hourly chair occupancy curve with peak load color thresholds → `appointments`. |
| 11 | `clinic_patient_demographics` | **Patient Retention & Cohorts** (`analytics`) | `md, lg` (`md`) | Super Admin | New vs Recall split meter + 4 age cohort bars (`Pediatric <18`, `18–35`, `36–55`, `Senior 55+`) → `patients`. |
| 12 | `clinic_high_value_patients` | **Clinical Treatment Plans** (`operations`) | `lg, xl` (`lg`) | Super Admin | High-value restorative/orthodontic cases with total billed, pending due, `Chart` & `Chat` actions → `patients`. |
| 13 | `clinic_doctor_split_payouts` | **Associate Doctor Splits** (`financials`) | `sm, md, lg` (`md`) | Super Admin | Accrued consultant commission liabilities, split %, gross production & payout due → `payroll`. |
| 14 | `clinic_hygiene_recalls` | **Hygiene & Recalls Radar** (`compliance`) | `sm, md, lg` (`sm`) | Staff Default | Overdue 6-month scaling/preventive recall count, contacted vs confirmed conversion → `appointments` (`recalls` view). |
| 15 | `clinic_lab_cases_tracker` | **Dental Lab Orders** (`compliance`) | `sm, md, lg` (`sm`) | Staff Default | Open crown/aligner lab orders in transit, expected arrivals today, delayed count → `lab_tracker`. |
| 16 | `clinic_post_op_care` | **24-Hour Post-Op Care** (`compliance`) | `sm, md` (`sm`) | Staff Default | Recent surgical/extraction/implant patients needing 24-hour healing & pain check-in → `appointments`. |
| 17 | `clinic_tpa_claims` | **Insurance & TPA Claims** (`compliance`) | `sm, md, lg` (`sm`) | Super Admin | Star Health / TPA pre-auth claims amount under review & adjudication statuses → `insurance`. |
| 18 | `clinic_inventory_expiry` | **Inventory & Expiry Watch** (`compliance`) | `sm, md, lg` (`sm`) | All Roles | Low-stock composites & expiring local anesthetic batches (<30 days) → `inventory`. |
| 19 | `clinic_consent_forms` | **Digital Consent Queue** (`compliance`) | `sm, md` (`sm`) | All Roles | Pending unsigned surgical/prosthetic e-consent count & signed-today tally → `forms`. |
| 20 | `clinic_cross_branch_leaderboard` | **Multi-Branch Comparison** (`analytics`) | `md, lg` (`lg`) | Super Admin + Multi-Branch | Branches ranked by patient visits, billed production, and chair capacity utilization → `dashboard`. |

---

### MODULE 2: Appointments, Operatory Chair Calendar & 6-Month Hygiene Recall Engine (`appointments`)
- **Source Files**: `web/src/components/dental/appointments/AppointmentsSplitView.tsx`, `ChairsHolidaysModal.tsx`, `kernel-os/src/models/dental/DentalAppointment.ts`, `DentalChair.ts`, `DentalHoliday.ts`, `DentalRecallLog.ts`.

#### 2.1 Top Appointments Bar & Sub-Views
- **Holiday Warning Banner**: Automatically displays an amber alert pill when the selected date is a configured clinic holiday or weekly off day.
- **Leading Controls**: Filters Toggle Button (in `Table` mode); **Workspace View Switcher (`DentalSegmentedControl`)**:
  1. **`Table`** (`table`)
  2. **`Calendar`** (`calendar`)
  3. **`Recalls`** (`recalls` — 6-Month Hygiene Recall Queue)
- **Trailing Controls**:
  - **`Send Booking Link` Popover**: Displays `${origin}/book/${clinicSlug}` with `Copy`, `Open Public Booking Page`, `Patient Name`, `WhatsApp Phone`, and `Send Link on WhatsApp` (`POST /api/dental/appointments/send-booking-link`).
  - **`Chairs & Holidays` Button**: Opens `ChairsHolidaysModal.tsx`.
  - **`Export CSV` Button** & **Tools Menu (`<MoreHorizontal />`)**: `Export Schedule CSV`, `Operatory Chairs`, `Holidays & Leaves`, `Run Clinic Sweeps` (`POST /api/dental/sweeps/run`), `Reload Week Schedule` (`POST /api/dental/seed-mock?reset=true`).
  - **Primary CTA**: `+ New Booking` (auto-hidden when `inspectorMode === 'new_booking'`).

#### 2.2 Left Filter Drawer (`Table` Mode)
- Search input (`"Search name or phone..."`).
- **Disclosure Sections**:
  1. **`Visit Date`** (Open by default): `DentalDatePicker` + `Show All Dates` toggle.
  2. **`Status`** (Open by default): `All Status`, `Slot Requested` (`slot_requested`), `Booked` (`booked`), `Confirmed` (`confirmed`), `Checked In` (`checked_in`), `In Chair` (`in_process`), `Completed` (`completed`), `Cancelled` (`cancelled`).
  3. **`Doctor`** (Open by default): `All Doctors` + active branch doctors.

#### 2.3 Center Workspace Views (`Table | Calendar | Recalls`)
1. **View 1 — `Table` View**:
   - Batch Selection Bar: `{N} Selected`, `Clear`, `Delete Selected` (2-step confirm → `POST /api/dental/appointments/batch-delete`).
   - Columns (`<th>`): Checkbox | `Patient` (Name, Phone) | `Date & Time` (`startTime` or `preferredDate` + slot badge) | `Slot` (`Morning / Afternoon / Evening`) | `Service` (`reasonForVisit`, `chairName · doctorName`) | `Status` | `Actions`:
     - Context-Aware Primary Stage CTA: `Assign Slot` (`slot_requested`) → `Confirm` (`booked`) → `Check In` (`confirmed`) → `In Chair` (`checked_in`) → `Complete` (`in_process`) → `Receipt` (`completed`).
     - `DentalActionMenu`: `Complete Visit`, `Bill in POS`, `Open Chart`, `Write Prescription`, `WhatsApp Chat`, `Edit / Reschedule`, `Cancel Appointment`, `Delete Appointment`.
2. **View 2 — `Calendar` Matrix (`Day | Week | Month`, `OPERATING_HOURS [8..19]`)**:
   - **Calendar Subheader**: `Today` button, `< Date Range >` stepper, `Day | Week | Month` segmented switcher, `Doctor Filter` dropdown, `Refresh` button.
   - **Day View**: Proportional 15-minute time columns per **Operatory Chair (`Room 1..N`)**, quarter-hour snap bands (`:00/:15/:30/:45`) with `computeSmartSlotDuration`, full-day and doctor-leave holiday hatch overlays, and appointment cards with inline quick actions (`Check In`, `In Chair`, `Complete`, `POS`, `Chart`).
   - **Week View**: 7-day proportional 15-minute grid showing open chair counts per quarter-hour slot.
   - **Month View**: 42-cell month matrix with holiday badges, appointment chips, `+ Book` trigger, and click-to-drill into Day view.
3. **View 3 — `Recalls` (6-Month Preventive Hygiene Recall Engine)**:
   - Queries `GET /api/dental/recalls` (identifies patients whose last completed visit was `>180 days` ago with no upcoming booking).
   - Header: `6-Month Hygiene Recall Queue ({count} Due)` + batch **`Send All Due ({count})`** button (`POST /api/dental/recalls/send`).
   - Columns (`<th>`): `Patient` | `Last Visit` | `Last Procedure` | `Doctor` | `Days Elapsed` (`{days} days ago`) | `Recall Status` (`Reminder Sent` vs `Due Now`) | `Actions` (`Send Reminder` → `POST /api/dental/recalls/send`, `Book Visit` → opens `new_booking` pre-filled with `'6-Month Scaling & Hygiene Recall'`).

#### 2.4 Right Split Inspector (`5 Modes`) & `ChairsHolidaysModal`
1. **Mode 1 — `details` (`Appointment Details`)**: Status badge, Patient card, `Date & Time` card, `Doctor & Operatory` card, `Service & Notes` card, `Clinical & Billing Actions` 2×2 grid (`Open Chart`, `Write Prescription`, `Bill in POS`, `WhatsApp Chat`), Footer (`Cancel`, `Delete`, and Primary Stage CTA).
2. **Mode 2 — `new_booking` (`New Chair Booking` → `POST /api/dental/appointments`)**:
   - Inputs: `Patient Name *`, `WhatsApp Phone *`, `Service / Treatment *` (6 quick chips: `General Checkup`, `Root Canal (RCT)`, `Scaling & Polishing`, `Tooth Extraction`, `Zirconia Crown`, `Implant Consult` + custom input), `Appointment Date` (`DentalDatePicker`), `Start Time` (`DentalTimePicker`), `SubHourScheduleControls` (`QuarterHourIntervalPicker` `:00|:15|:30|:45` + `DurationPresetPicker` `15m|30m|45m|60m|90m|120m`), `Attending Doctor` (`DentalSelect`, flags doctors on leave), `Operatory Room` selector grid (checks live chair conflicts & maintenance status), `Clinical Notes (Optional)`.
3. **Mode 3 — `edit` (`Edit / Reschedule` → `PUT /api/dental/appointments/:id`)**: All booking fields + `Appointment Status` selector + header `Delete` button.
4. **Mode 4 — `assign_slot` (`Assign Confirmed Slot` → `PUT /api/dental/appointments/:id`)**: Converts a public/WhatsApp `slot_requested` inquiry into a confirmed chair slot with `Recommended Timings` (`09:30..18:30` showing Busy badges), `Visit Date`, `Start Time`, `Attending Doctor`, `Operatory Room`, and `Send instant WhatsApp confirmation` checkbox.
5. **Mode 5 — `complete_visit` (`Complete Visit & Follow-up` → `PATCH /api/dental/appointments/:id/status`)**:
   - 4 Radio Workflow Cards: `review_and_thank_you` (*Thank You + Google Review Link*), `schedule_followup` (*Schedule Next Visit / Recall* with `+1M | +3M | +6M Recall` presets, Time, and 11 `DENTAL_FOLLOWUP_REASONS`), `thank_you_only` (*Thank You Message Only*), `complete_only` (*Mark Completed — No WhatsApp*).
   - Editable `WhatsApp Message Preview` textarea + Footer (`Complete & Open POS` or `Complete Visit`).
6. **`ChairsHolidaysModal.tsx` (2-Tab Configuration Modal)**:
   - **Tab 1 (`Operatory Chairs`, `GET/POST/PUT/DELETE /api/dental/chairs`)**: `Chair / Room Name *`, `Room #`, `Chair Type` (`general | surgical | hygiene | pediatric | ortho`), `Default Assigned Doctor`, `Operational Status` (`active | maintenance | inactive`).
   - **Tab 2 (`Holidays & Leaves`, `GET/POST/PUT/DELETE /api/dental/holidays`)**: Weekly Recurring Off-Days pill toggles (`Sunday..Saturday` → `PUT /api/dental/branches/:branchId/weekly-offs`) + Add Holiday/Leave form (`Date *`, `Holiday / Event Name *`, `Closure Type`: `clinic_holiday | emergency_closure | doctor_leave`, `Select Doctor`, `Repeat Annually`).

---

### MODULE 3: Patients EMR Directory, Radiograph Imaging Vault & Bulk CSV Importer (`patients`)
- **Source Files**: `web/src/components/dental/patients/PatientDirectoryView.tsx`, `web/src/components/dental/migration/BulkCsvImporterModal.tsx`, `kernel-os/src/models/dental/DentalChart.ts`, `DentalImaging.ts`.

#### 3.1 Collapsible KPI Strip (`4 Cards`)
1. **`Total Patients`**: `patients.length` (`Registered EMR Profiles`) → click selects `'all'`.
2. **`Active Treatment Plans`**: Count of patients with `activeRctCount > 0` (`Ongoing RCT & Multi-Visit`) → click filters `'rct'`.
3. **`Allergy & Medical Alerts`**: Count of patients with `allergies.length > 0` (`High-Risk Contraindications`) → click filters `'alerts'`.
4. **`Pending Receivables`**: `₹{totalReceivables}` (`Unpaid Patient Balances`) → click filters `'dues'`.

#### 3.2 Toolbar, Left Filter Drawer, Table & Grid Views
- **Toolbar**: Filters Toggle, Search (`"Search name, phone, allergy, or tooth..."`), Pagination, View Mode Toggle (`Table | Grid`), Overflow Menu (`Import CSV` opening `BulkCsvImporterModal`, `Export CSV`, `Delete All` SuperAdmin 2-step wipeout), Primary CTA `+ Add Patient`.
- **Left Filter Drawer**:
  1. **`Patient Segment`** (Open by default): `All Patients`, `Alerts`, `Active RCT`, `Pending Dues`.
  2. **`Sort Directory`** (Open by default): `Recent Visit`, `Patient Name (A-Z)`, `Highest Pending Due`, `Most Visits`.
- **Table View (`<th>`)**: Checkbox | `Patient` (Avatar, Name, `gender · age yrs · totalVisits visits · N active plans`) | `Phone` (PII-masked if restricted) | `Alerts` (`Clear` emerald badge, or rose `Penicillin Allergy` / amber `Diabetic` / indigo medical alert chips) | `Summary` (`teethSummary`) | `Due` (`₹{pendingDue}` rose or `Settled`) | `Actions` (`Open Chart` + `DentalActionMenu`: `Imaging Vault (X-Ray / OPG)`, `Write Prescription`, `Book Appointment`, `Bill in POS`, `WhatsApp Chat`, `Edit Profile`, `Delete Patient`).
- **Card Grid View (`1 / 2 / 3` cols)**: Avatar + Name + Phone + Visits badge, Allergies chips, Clinical summary box (`teethSummary`), Footer (`Pending Due ₹X` or `Settled`, `Chart`, `Rx`, `Chat`, `Edit`, `Delete`).

#### 3.3 Right Split Inspector (`3 Modes`) & Specialized Modals
1. **Mode 1 — `view` (`Patient 360 EMR & Imaging Inspector`)**:
   - Profile Header + 6-Button Quick Action Grid (`Open Chart`, `Write Rx`, `Book Visit`, `Bill in POS`, `WhatsApp`, `Edit Profile`).
   - **Segmented Sub-Switcher (`EMR Summary` | `Imaging Vault (N)`)**:
     - **Sub-Tab 1 (`EMR Summary`)**: `Medical Alerts & Allergies` card, `Odontogram & Clinical Summary` card, `Financial Ledger` card (`Total Billed`, `Pending Due`, `Settle Balance in POS` button), Footer `Delete Patient Profile`.
     - **Sub-Tab 2 (`Imaging Vault`, `GET/POST/DELETE /api/dental/imaging`)**:
       - Upload Dropzone & Form: Local File Picker (multipart `POST /api/dental/imaging/upload` up to 15MB via Cloudflare R2 / base64) or DICOM/Image URL (`POST /api/dental/imaging`), `Imaging Category` (`iopa` Intraoral IOPA, `opg` Panoramic OPG, `cbct` 3D CBCT Cone Beam, `intraoral` Clinical Photo, `document` Lab/Report), `FDI Tooth # (Optional)`, `Clinical Findings / Caption`, `Upload to Patient Vault`.
       - Category Filter Pills (`All (N)` + 5 categories) & Tooth Filter chips (`All Teeth` + tagged tooth numbers).
       - 2-Column Radiograph Thumbnail Grid with full-screen Lightbox Preview Modal and 2-step `Confirm Delete` (`DELETE /api/dental/imaging/:id`).
2. **Mode 2 (`add` → `POST /api/dental/patients`) & Mode 3 (`edit` → `PUT /api/dental/patients/:id`)**:
   - Inputs: `Patient Full Name *`, `WhatsApp Phone *` (10-digit Indian phone check), `Age (Years)` (`1–120`), `Gender` (`female | male | other`), `Clinical Alerts & Drug Allergies` (6 toggle chips: `Penicillin Allergy`, `Diabetic`, `Hypertension`, `Latex Sensitive`, `Cardiac Condition`, `Bleeding Disorder`), `Chief Complaint & Notes` (textarea).
3. **Granular Patient Deletion Scope Modal (`DELETE /api/dental/patients/:id` & `POST /api/dental/patients/batch-delete`)**:
   - Offers 4 Deletion Scope Presets (`profile_only`, `profile_and_clinical`, `profile_and_financial`, `full_wipeout`) plus 5 individual record checkboxes (`deleteBilling`, `deleteConditions`, `deleteAppointments`, `deletePrescriptions`, `deleteLabOrders`).
4. **Universal Bulk CSV Importer Modal (`BulkCsvImporterModal.tsx` → `POST /api/dental/import/:entityType`)**:
   - Supports 6 clinic entity tabs (`patients` with Practo/Clove/MocDoc header auto-mapping, `services`, `inventory`, `expenses`, `staff`, `vendors`), sample CSV download, client-side preview table, and batch upsert summary (`importedCount`, `updatedCount`, `skippedCount`).

---

### MODULE 4: Clinical Services, ADA Tariff Menu & BOM Consumable Mapper (`services`)
- **Source Files**: `web/src/components/dental/services/DentalServicesView.tsx`, `kernel-os/src/models/dental/DentalService.ts`.

#### 4.1 Collapsible KPI Strip (`4 Cards`)
1. **`Total Procedures`**: `services.length` (`Configured Tariff Items`).
2. **`Active Menu`**: Count with `isActive !== false` (`Visible in POS & Chart`).
3. **`Specialties`**: Distinct categories count (`Clinical Departments`).
4. **`BOM Consumable Linked`**: Count with `consumables.length > 0` (`Auto-Deducts Inventory`).

#### 4.2 Toolbar, Left Filter Drawer, Table & Grid Views
- **Toolbar**: Filters Toggle, Search (`"Search procedure, ADA code, or specialty..."`), Pagination, View Mode Toggle (`Table | Grid`), Overflow Menu (`Import CSV`, `Export CSV`), Primary CTA `+ Add Procedure`.
- **Left Filter Drawer**:
  1. **`Category`** (Open by default): `All` + 9 clinical specialties (`Endodontics`, `Prosthodontics`, `Oral Surgery`, `Implants`, `Orthodontics`, `Preventive`, `Cosmetic`, `Restorative`, `General`).
  2. **`Status`** (Open by default): `All Procedures`, `Active Only`, `Disabled`, `Consumables Mapped`.
  3. **`Sort`** (Open by default): `Name (A-Z)`, `Fee: High to Low`, `Fee: Low to High`, `Duration`.
- **Table View (`<th>`)**: `Procedure` (Name, `Popular` badge, description, ADA code) | `Category` | `Fee & Cost` (`₹{price}`, `Cost: ₹{costPrice}`) | `Duration` (`{durationMinutes} mins`) | `Commission` (`{commissionRate}%`) | `Consumables` (`{N} BOM items` or `None`) | `Status` (`Active / Hidden`) | `Actions` (`Edit` + `DentalActionMenu`: `Edit Procedure`, `Enable/Disable in POS`, `Delete Procedure`).
- **Card Grid View (`1 / 2 / 3` cols)**: Category & ADA code badges, Procedure Name & description, `Standard Fee ₹X` + `Duration · Comm %`, BOM consumables pill, Footer (`Edit`, `Disable/Enable`, `Delete`).

#### 4.3 Right Split Inspector (`Add / Edit Clinical Procedure`)
- **Inputs**:
  1. `Procedure / Service Name *` (`name`, text)
  2. `Clinical Category *` (`category`, `DentalSelect` across 9 specialties)
  3. `ADA Procedure Code` (`code`, text, e.g., `D3310`, `D2740`, `D7140`, `D6010`)
  4. `Standard Fee (₹) *` (`price`, number) & `Cost Price (₹)` (`costPrice`, number)
  5. `Duration (Minutes)` (`durationMinutes`, number) & `Associate Doctor Commission %` (`commissionRate`, number `0–100`)
  6. `Procedure Description` (`description`, textarea)
  7. **`Consumables Auto-Deduction` BOM Builder**: Select Branch Inventory SKU (`DentalSelect`) + `Quantity per Procedure` + `[Add]` button; displays linked consumables list with `[X]` remove.
  8. Checkboxes: `Active in POS & Chart` (`isActive`), `Mark as Popular Procedure` (`isPopular`).
- **Submit**: `POST /api/dental/services` or `PUT /api/dental/services/:id`.

---

### MODULE 5: Interactive FDI Odontogram & Multi-Phase Treatment Planning (`odontogram`)
- **Source Files**: `web/src/components/dental/odontogram/FdiOdontogramInteractive.tsx`, `kernel-os/src/models/dental/DentalChart.ts`, `DentalCondition.ts`, `DentalTreatmentPlan.ts`.

#### 5.1 Interactive FDI 2-Digit Dental Arch Canvas
- **Top Control Bar**:
  - **Dentition Switcher (`DentalSegmentedControl`)**:
    - `Adult Permanent (32 Teeth)`: Upper Right Q1 (`18..11`), Upper Left Q2 (`21..28`), Lower Right Q4 (`48..41`), Lower Left Q3 (`31..38`).
    - `Pediatric Deciduous (20 Teeth)`: Upper Right Q5 (`55..51`), Upper Left Q6 (`61..65`), Lower Right Q8 (`85..81`), Lower Left Q7 (`71..75`).
  - **Patient Switcher (`DentalSelect`)** + Live Allergy Alert Badges (rose `Penicillin Allergy`, amber medical alerts) + `Print Chart` + `Add to Plan` + `Checkout in POS`.
  - **7-Condition Visual Legend**: `healthy` (*Healthy*), `caries` (*Caries / Decay* — rose), `rct_active` (*RCT In-Progress* — amber), `rct_done` (*RCT Completed* — purple), `crown` (*Zirconia Crown* — gold/teal), `implant` (*Ti Implant* — sky blue), `missing` (*Extracted / Missing* — cross-out).
- **Anatomical SVG Tooth Element (`renderTooth`)**:
  - Draws anatomical crown and multi-root / single-root silhouettes (`molar`, `premolar`, `canine`, `incisor`), condition badge (`C`, `RCT`, `RCT✓`, `CRN`, `IMP`, `X`), and an interactive **5-Polygon Surface Map** (`M` Mesial, `D` Distal, `O` Occlusal/Incisal, `B` Buccal/Labial, `L` Lingual/Palatal) where each surface polygon can be clicked or painted independently.

#### 5.2 Right Tooth Inspector (`w-80`, 3 Tabs: `Chart | Plan | Scans`) & 220×220 Surface Zoom Modal
- **Header**: `Tooth #{selectedTooth}`, Anatomical Name (`ANATOMICAL_NAMES[selectedTooth]`, e.g., `"Lower Left First Permanent Molar"`), and **`Zoom Surfaces`** button (opens an enlarged `220×220px` interactive 5-polygon surface painting modal with condition palette).
- **Tab 1 — `Chart`**:
  - `Whole-Tooth Condition` 2-column selector grid (7 conditions).
  - `5-Surface Decay & Restoration` buttons (`M`, `O`, `D`, `B`, `L`).
  - `Recommended Procedure` (`DentalSelect` populated from live `/api/dental/services`) & `Estimated Fee (₹)` input.
  - `Clinical Findings & Endo Notes` textarea (e.g., `"MB: 19.5mm, ML: 19.0mm, D: 20.0mm, Obturation with Gutta Percha"`).
  - **Debounced Auto-Save**: Automatically persists changes after `450ms` via `PUT /api/dental/chart/:customerId/tooth/:toothNumber` + explicit `[Save Tooth Record]`, `[Add to Treatment Plan]` (`POST /api/dental/treatment-plans`), and `[Bill Tooth #XX in POS]`.
- **Tab 2 — `Plan`**:
  - Quick Treatment Plan Builder for `#selectedTooth` (`Procedure`, `Estimated Fee ₹`, `Plan Title`, `[Add Tooth #XX to Plan]`) + list of active plans containing this tooth.
- **Tab 3 — `Scans`**:
  - Displays radiographs (`IOPA / OPG / CBCT`) tagged with `#selectedTooth` + inline Quick Scan Upload form (`Category`, `Image URL`, `Findings / Note`, `[Attach Scan to Tooth #XX]`).

#### 5.3 Lower Panel: Multi-Visit Treatment Plans & Cost Estimates (`GET/POST/PUT/DELETE /api/dental/treatment-plans`)
- Displays all multi-phase treatment plans for the active patient.
- **Per-Plan Controls**:
  - Plan Title, Doctor Name, Created Date, Total Estimate `₹`, Discount `₹`, Net Estimate `₹`.
  - **4-Stage Phase Segmented Switcher**: `Proposed` | `Approved` | `In Progress` | `Completed` (`PATCH /api/dental/treatment-plans/:id/phase`).
  - **1-Click Action Buttons**: `Checkout in POS` (`onSendToPos`), `Convert to Invoice` (`POST /api/dental/treatment-plans/:id/convert-invoice`), `Send Estimate PDF` (`POST /api/dental/treatment-plans/:id/send-estimate`), `Delete Plan` (`DELETE /api/dental/treatment-plans/:id`).
  - **Line Items Table**: Tooth # badge, Procedure Name, Surface tags (`M/O/D`), Phase status, Fee `₹`, Remove item `[X]`.

---

### MODULE 6: Digital Prescriptions (Rx) & Drug Contraindication Engine (`prescriptions`)
- **Source Files**: `web/src/components/dental/prescriptions/PrescriptionManagerView.tsx`, `kernel-os/src/models/dental/DentalPrescription.ts`.

#### 6.1 Collapsible KPI Strip (`4 Cards`)
1. **`Total Prescriptions`**: `prescriptions.length` (`Digital Rx Dispatched`).
2. **`Penicillin Allergy Cases`**: `allergyCount` (`Contraindication Guarded`).
3. **`Regimens Prescribed`**: `totalMedsDispensed` (`Antibiotics & Analgesics`).
4. **`Unique Patients`**: `uniquePatientsCount` (`Under Medication Care`).

#### 6.2 Toolbar, Left Filter Drawer, Table & Grid Views
- **Toolbar**: Filters Toggle, Search (`"Search patient, phone, diagnosis, or drug..."`), Pagination, View Mode Toggle (`Table | Grid`), Overflow Menu (`Export CSV`, `Print Rx`), Primary CTA `+ New Prescription`.
- **Left Filter Drawer**:
  1. **`Allergy Safety`** (Open by default): `All Prescriptions`, `Penicillin Allergy Cases`.
  2. **`Prescribing Doctor`** (Open by default): `All Doctors` + dynamic branch doctors.
  3. **`Sort`** (Open by default): `Newest First`, `Patient Name (A-Z)`, `Most Medications`.
- **Table View (`<th>`)**: Checkbox | `Date` | `Patient & Phone` (+ rose `Penicillin Allergy` badge if allergic) | `Consultant Doctor` (Name + Reg No `IDA/MCI-XXXX`) | `Diagnosis & Findings` | `Prescribed Medicines` (drug pills + count) | `Actions` (`View` + `DentalActionMenu`: `View / Print Rx`, `Send via WhatsApp` → `POST /api/dental/prescriptions/:id/send-whatsapp`, `Open Patient Chat`, `Duplicate / Refill Rx`, `Print Letterhead`, `Delete Prescription`).
- **Card Grid View (`1 / 2 / 3` cols)**: Patient Name + Date + Doctor, Penicillin Allergy warning pill, Diagnosis box, Medication list, Footer (`WhatsApp`, `Chat`, `Refill`, `View`).

#### 6.3 Right Split Inspector (`Compose / Duplicate Rx` & `View / Print Rx`)
1. **Mode 1 — `Compose / Duplicate Rx` (`POST /api/dental/prescriptions`)**:
   - `Select Patient *` (`DentalSelect` — automatically loads patient's `allergies`).
   - **Penicillin Allergy Contraindication Safety Lock**:
     - If patient has `Penicillin Allergy`, displays a high-priority rose warning banner.
     - Automatically switches the 1-click `+ Post-RCT / Acute Pulpitis Regimen` and `+ Post-Extraction / Surgical Regimen` presets from `Augmentin 625mg` to **`Dalacin C (Clindamycin 300mg)`**.
     - If the doctor manually selects any Penicillin-group drug (`Augmentin 625mg`, `Amoxicillin 500mg`), saving is locked until the doctor checks `I acknowledge the Penicillin allergy risk and authorize override` (`overrideAllergy: true`).
   - `Prescribing Doctor *` (`DentalSelect` with Reg No).
   - `Clinical Diagnosis / Chief Findings *` (text).
   - `Medications List Builder`:
     - `Medicine Preset` (`Augmentin 625mg`, `Amoxicillin 500mg`, `Dalacin C 300mg`, `Ketorol DT 10mg`, `Zerodol-SP`, `Metrogyl 400mg`, `Pantocid 40mg`, `Hexidine Mouthwash 0.2%`, or custom drug input).
     - `Dosage` (`1-0-1`, `1-1-1`, `0-0-1`, `SOS`), `Duration` (`3 Days`, `5 Days`, `7 Days`), `Instruction` (`After Food`, `Before Food`, `SOS (Pain)`, `Twice Daily Rinse`).
   - `Post-Operative Care & Advice` (textarea).
   - Footer: `[Cancel]`, `[Save & Print Rx]`, `[Save & Send WhatsApp]`.
2. **Mode 2 — `View / Print Rx` Letterhead Inspector**:
   - Clinical letterhead with Doctor Name, Qualification, Dental Council Registration Number, Patient Name/Phone/Age, Allergy alert box, `Rx` symbol, numbered medication table, post-op advice, and Footer (`Delete`, `Duplicate / Refill`, `Print Rx`, `Send WhatsApp`).

---

### MODULE 7: Clinical Point of Sale (POS) & Chairside Multi-Tender Checkout (`pos`)
- **Source Files**: `web/src/components/dental/pos/PointOfSaleView.tsx`, `kernel-os/src/models/dental/DentalInvoice.ts`.

#### 7.1 Two-Column Split Checkout Terminal
- **Left Column — Clinical Procedure & OTC Pharmacy Catalog**:
  - **Patient & Doctor Selector Bar**:
    - Autocomplete patient selector across all `Customer` / EMR records, or quick walk-in entry (`Patient Full Name *`, `WhatsApp Phone *`).
    - `Treating Doctor` (`DentalSelect` filtered to active duty doctors).
  - **Unpaid Invoices Alert Banner**:
    - When the selected patient has existing `unpaid` or `partial` invoices, displays an inline alert bar with 1-click **`Collect Balance (₹{pendingDue})`** (`POST /api/dental/invoices/:id/payment`).
  - **Search Bar & Custom Procedure Entry**: `"Search procedure, ADA code, or retail product..."` + `+ Custom Procedure` toggle button.
  - **Category Filter Pills**: `All | Endodontics | Prosthodontics | Oral Surgery | Implants | Orthodontics | Preventive | Cosmetic | Products` (where `Products` lists all `DentalInventoryItem` SKUs with `isSellable === true`).
  - **FDI Tooth # Quick Tagging Bar**: Allows the clinician or cashier to tag tooth numbers (`11–48`, `51–85`) before clicking any procedure card so the tooth numbers are automatically attached to the invoice line item.
  - **Catalog Card Grid**: Displays Title, Category/ADA code badge, Stock count (for retail products), Fee `₹`, and `+ Add` trigger.
- **Right Column (`w-full lg:w-[440px] xl:w-[480px]`) — Active Checkout Cart & Multi-Tender Settlement**:
  - **Automatic Cart Population (`autoPopulateForCustomer`)**:
    - Selecting a patient automatically pulls their unbilled `DentalTreatmentPlan` items and active unbilled `DentalAppointment` procedures into the cart with an `Auto-loaded from Clinical Chart / Visit` badge.
  - **Cart Line Items & Expandable Per-Item Adjuster**:
    - Shows Procedure/Product Title, Category badge, FDI Tooth # tags, `Qty × Unit Fee`, `Discount ₹`, `Lab Cost ₹`.
    - Clicking `Adjust` expands inline inputs for `Fee (₹)`, `Qty`, `Disc (₹)`, `Lab (₹)`, and `Teeth (comma-separated)`.
  - **4 Expandable Clinical & Financial Cart Accordions**:
    1. **`+ Post-Op Care`**: Quick preset chips (`Warm Saline Rinses`, `Avoid Hard/Hot Food`, `Take Prescribed Meds`, `Bite on Gauze 30m`) + custom instructions textarea (printed on invoice & sent via WhatsApp).
    2. **`+ EMI Schedule`**: Builds a multi-installment orthodontic/implant payment schedule (`Title`, `Due Date`, `Amount ₹`, `+ Add Installment`).
    3. **`+ Insurance Claim`**: Attaches a TPA pre-auth/claim directly to the invoice (`Insurer / TPA Provider`: `Star Health | HDFC ERGO | ICICI Lombard | Niva Bupa | Care Health | Medi Assist TPA`, `Policy / Member ID`, `Approved Claim Amount ₹`).
    4. **`+ Split Tender`**: Multi-mode tender split inputs (`UPI ₹`, `Card ₹`, `Cash ₹`, `Insurance ₹`).
  - **Financial Summary Box**:
    - `Subtotal (₹)`, `Line Discounts (₹)`, `Additional Discount (₹)` input, `Amount Paid Now (₹)` input (supports partial payment), `Net Payable (₹)`, `Pending Balance Due (₹)`.
  - **4 Payment Mode Tabs**:
    1. **`UPI QR` (`upi`)**: Renders live amount-locked **NPCI UPI QR Code SVG** (`upi://pay?pa=${upiId}&pn=${clinicName}&am=${amountPaid}&cu=INR`).
    2. **`Pay Link` (`razorpay`)**: Generates & dispatches a Razorpay payment link on WhatsApp.
    3. **`Card` (`card`)**: POS card terminal reference input.
    4. **`Cash` (`cash`)**: Includes an interactive **Cash Change Calculator** (`Cash Tendered by Patient ₹` → `Change to Return: ₹X`).
  - **Primary Checkout CTA**: `Complete & Send WhatsApp Receipt (₹{amountPaid})` → `POST /api/dental/invoices` + `POST /api/dental/invoices/:id/send-whatsapp`.

---

### MODULE 8: Billing, Invoices, Treatment Plans & Tally/Zoho Accounting Exporter (`invoices`)
- **Source Files**: `web/src/components/dental/billing/BillingInvoicesView.tsx`, `kernel-os/src/models/dental/DentalInvoice.ts`, `DentalTreatmentPlan.ts`.

#### 8.1 Collapsible KPI Strip (`4 Cards`)
1. **`Total Billed`**: `₹{stats.totalBilled}` (`{invoices.length} invoices generated`).
2. **`Collected Revenue`**: `₹{stats.totalPaid}` (`{collectionRate}% collection rate`).
3. **`Pending Dues`**: `₹{stats.totalDue}` (`{unpaidCount} unpaid or partial`).
4. **`Plans Pipeline`**: `₹{stats.planPipelineValue}` (`{treatmentPlans.length} treatment estimates`).

#### 8.2 Toolbar, Accounting Exporter & Left Filter Drawer
- **Leading Controls**: Filters Toggle Button; **Sub-View Segmented Switcher (`DentalSegmentedControl`)**:
  1. **`Invoices`** (`invoices`)
  2. **`Treatment Plans`** (`plans`)
- **Trailing Controls**:
  - Search (`"Search invoice #, patient, doctor, or procedure..."`), Inline Pagination, View Mode Toggle (`Table | Grid`), Overflow Menu (`Export CSV`).
  - **`GST / Tally` Accounting Export Dropdown (`GET /api/dental/accounting/tally-export`)**:
    1. `Tally Prime XML (SAC 999312 — Healthcare Exempt)`
    2. `Tally CSV (0% GST Exempt Clinical Services)`
    3. `Cosmetic / Aligner GST CSV (18% GST)`
    4. `Zoho Books CSV`
  - **Primary CTA**: `New Bill in POS`.
- **Left Filter Drawer**:
  - On `Invoices`: `1. Payment Status` (`All | Paid | Partial | Unpaid`) → `2. Treating Doctor` → `3. Sort` (`Newest First | Amount: High to Low | Highest Pending Due`).
  - On `Treatment Plans`: `1. Plan Phase` (`All Phases | Proposed | Approved | In Progress | Completed`).

#### 8.3 Table Views (`Invoices` & `Treatment Plans`)
- **Sub-View 1 (`Invoices`) Table Columns (`<th>`)**:
  - Checkbox | `Invoice #` (`invoiceNumber`, Date, `paymentMethod` badge) | `Patient` (Name, Phone) | `Doctor` | `Procedure Details` (`lineItems` + FDI `toothNumbers` + TPA claim pill + EMI badge) | `Fee (₹)` | `Paid (₹)` | `Due (₹)` | `Status` (`Paid | Partial | Unpaid`) | `Actions` (`Collect` or `Receipt` + `DentalActionMenu`: `View A4 Receipt`, `Record Payment`, `Manage EMI Schedule`, `Send WhatsApp Receipt`, `Open Patient Chat`, `Print A4 Invoice`, `Delete Invoice`). Batch selection bar supports `POST /api/dental/invoices/batch-delete`.
- **Sub-View 2 (`Treatment Plans`) Table Columns (`<th>`)**:
  - `Patient` | `Doctor` | `Planned Procedures` (tooth # + procedure pills) | `Phase` (inline `DentalSelect` updating `proposed | approved | in_progress | completed` via `PATCH /api/dental/treatment-plans/:id/phase`) | `Estimate (₹)` | `Actions` (`Checkout` in POS + `DentalActionMenu`: `Checkout in POS`, `Convert to Invoice` → `POST /api/dental/treatment-plans/:id/convert-invoice`, `Send Estimate PDF` → `POST /api/dental/treatment-plans/:id/send-estimate`, `Delete Plan`).

#### 8.4 Right Split Inspector (`3 Modes via DentalSegmentedControl`)
1. **Tab 1 — `A4 Receipt` (`details`)**: Formal clinical tax invoice with Clinic GSTIN & `SAC 999312` header, Patient & Doctor details, itemized procedure table with FDI Tooth #, Subtotal/Discount/Net/Paid/Balance Due summary, Payment History log, Post-Op Instructions, and Footer (`Delete`, `Print A4`, `Send WhatsApp`, `Collect Balance`).
2. **Tab 2 — `Collect (₹{pendingDue})` (`payment` → `POST /api/dental/invoices/:id/payment`)**:
   - Inputs: `Payment Amount (₹) *` (with `Full Balance` & `50% Split` quick chips), `Payment Method` (`upi | card | cash | razorpay | insurance`), `Transaction / UTR Ref (Optional)`, `Send updated WhatsApp receipt` checkbox.
3. **Tab 3 — `EMI Schedule` (`emi` → `PUT /api/dental/invoices/:id/installments`)**:
   - Editable installment rows (`Due Date`, `Amount ₹`, `Status` `pending / paid`, `Notes`), `+ Add Installment Row`, `Save EMI Schedule`.

---

### MODULE 9: Clinical Consumables Inventory, Batch Expiry Watch & Inter-Branch Transfers (`inventory`)
- **Source Files**: `web/src/components/dental/inventory/DentalInventoryView.tsx`, `kernel-os/src/models/dental/DentalInventoryItem.ts`, `DentalStockTransfer.ts`.

#### 9.1 Collapsible KPI Strip (`4 Cards`)
1. **`Total Inventory SKUs`**: `items.length` (`Across clinical categories`).
2. **`Low Stock Alerts`**: `lowStockCount` (`At or below reorder threshold`).
3. **`Expiring within 30 Days`**: `expiringSoonCount` (`Batch shelf-life alert`).
4. **`Total Stock Valuation`**: `₹{totalValuation}` (`At unit procurement cost`).

#### 9.2 Toolbar, Sub-Views & Left Filter Drawer
- **Leading Controls**: Filters Toggle Button; **Sub-View Segmented Switcher (`DentalSegmentedControl`)**:
  1. **`Stock Inventory`** (`stock`)
  2. **`Branch Transfers ({transfers.length})`** (`transfers`)
- **Trailing Controls**: Search (`"Search SKU, consumable name, batch, or supplier..."`), Pagination, View Mode Toggle (`Table | Grid`), Overflow Menu (`Import CSV`, `Export CSV`, `Transfer Stock`), Primary CTA `+ Add Item` (or `+ New Transfer` in transfers view).
- **Left Filter Drawer**:
  1. **`Category`** (Open by default): `All`, `Endodontics`, `Restorative`, `Surgical`, `Prosthodontics`, `PPE & Hygiene`, `Orthodontics`, `Anesthetics`, `Retail / OTC`.
  2. **`Stock Alert`** (Open by default): `All Stock Levels`, `Low Stock Only`, `Expiring Soon (<30d)`, `POS Retail Items`.
  3. **`Sort`** (Open by default): `Item Name (A-Z)`, `Lowest Stock First`, `Highest Value First`, `Nearest Expiry`.

#### 9.3 Table Views (`Stock Inventory` & `Branch Transfers`)
- **Sub-View 1 (`Stock Inventory`) Columns (`<th>`)**:
  - `Item & SKU` (Name, SKU, Supplier, `POS Retail` badge if `isSellable`) | `Category` | `Current Stock` (inline `- / +` buttons calling `POST /api/dental/inventory/:id/adjust`, `{quantity} {unit}`, reorder alert) | `Unit Cost & POS` (`₹{unitCost}`, `Sell: ₹{sellingPrice}`) | `Batch & Expiry` (`batchNumber`, `expiryDate` with `<30d` rose expiry warning badge) | `Storage Location` | `Actions` (`Adjust` + `DentalActionMenu`: `Restock / Consume`, `Edit SKU Details`, `Transfer to Branch`, `Delete Item`).
- **Sub-View 2 (`Branch Transfers`) Columns (`<th>`, `GET /api/dental/stock-transfers`)**:
  - `Transfer Route` (`fromBranchName → toBranchName`, Date, Requested By) | `Items Manifest` (`itemName × quantity unit` pills) | `Notes` | `Status` (`Requested | In Transit | Received | Cancelled`) | `Actions` (`Dispatch` → `in_transit`, `Receive` → `received`, `Cancel Transfer` → `cancelled` via `PATCH /api/dental/stock-transfers/:id/status`).

#### 9.4 Right Split Inspector (`3 Modes`)
1. **Mode 1 — `item` (`Add / Edit Inventory SKU`, `POST/PUT /api/dental/inventory(:id)`)**:
   - Inputs: `Consumable / Item Name *`, `SKU / Catalog Code`, `Category *` (`DentalSelect`), `Current Stock Qty *`, `Unit *` (`Boxes | Packs | Syringes | Vials | Pieces | Kits | Bottles`), `Low-Stock Alert Threshold *`, `Procurement Unit Cost (₹) *`, `Available for Retail Sale in POS` (`isSellable` checkbox) + `POS Selling Price (₹)`, `Batch / Lot Number`, `Expiry Date` (`DentalDatePicker`), `Supplier / Vendor Name`, `Storage Cabinet / Location`.
2. **Mode 2 — `adjust` (`Adjust Stock Level` → `POST /api/dental/inventory/:id/adjust`)**:
   - Mode Switcher: `Restock (+ Add)` | `Consume (- Deduct)`, `Quantity to Adjust *` (with `+5 | +10 | +25` quick chips), `Updated Batch Number (Optional)`, `Updated Expiry Date (Optional)`, `Reason / Notes`.
3. **Mode 3 — `transfer` (`Inter-Branch Stock Transfer` → `POST /api/dental/stock-transfers`)**:
   - Inputs: `From Source Branch *` (`DentalSelect`), `To Destination Branch *` (`DentalSelect`), Transfer Items Manifest Builder (`Select Inventory SKU` + `Quantity` + `[Add to Manifest]`), `Transfer Notes / Courier Reference`.

---

### MODULE 10: Clinic Operating Expenses (`expenses`)
- **Source Files**: `web/src/components/dental/expenses/DentalExpensesView.tsx`, `kernel-os/src/models/dental/DentalExpense.ts`.

#### 10.1 Collapsible KPI Strip (`4 Cards`)
1. **`Total Outflow`**: `₹{stats.total}` (`{expenses.length} recorded vouchers`).
2. **`Dental Lab Dues`**: `₹{stats.labTotal}` (`Prosthetic & crown partner bills`).
3. **`Consumables and Stock`**: `₹{stats.consumablesTotal}` (`Clinical supplies procurement`).
4. **`Equipment Maintenance`**: `₹{stats.maintenanceTotal}` (`Autoclave, chair & compressor upkeep`).

#### 10.2 Toolbar, Left Filter Drawer, Table & Right Inspector
- **Toolbar**: Filters Toggle, Search (`"Search expense title, vendor, or invoice ref..."`), Pagination, View Mode Toggle (`Table | Grid`), Overflow Menu (`Import CSV`, `Export CSV`), Primary CTA `+ Log Expense`.
- **Left Filter Drawer**:
  1. **`Category`** (Open by default): `All`, `consumables`, `lab_fees`, `equipment_maintenance`, `rent_utilities`, `marketing`, `salary_payout`, `miscellaneous`.
  2. **`Payment Mode`** (Open by default): `All Modes`, `UPI`, `Bank Transfer / NEFT`, `Corporate Card`, `Petty Cash`.
  3. **`Sort`** (Open by default): `Newest First`, `Amount: High to Low`, `Amount: Low to High`.
- **Table View (`<th>`)**: `Expense and Vendor` (Title, Vendor Name, `Recurring` badge) | `Category` | `Date` | `Amount` (`₹{amount}`) | `Payment Mode` | `Invoice Ref` | `Actions` (`View` + `DentalActionMenu`: `View Details`, `Edit Expense`, `Delete Expense`).
- **Right Split Inspector (`view | create | edit`)**:
  - Inputs: `Expense Title / Description *`, `Expense Category *` (`DentalSelect`), `Amount (₹) *`, `Payment Date *` (`DentalDatePicker`), `Vendor / Payee Name`, `Payment Mode` (`upi | bank_transfer | card | cash`), `Vendor Invoice / UTR Ref`, `Receipt Scan / Bill URL (Optional)`, `Notes`, `Recurring Monthly Operational Expense` (`isRecurring` checkbox) → `POST/PUT /api/dental/expenses(:id)`.

---

### MODULE 11: Doctors, Clinical Staff & Shift Attendance (`staff`)
- **Source Files**: `web/src/components/dental/staff/DentalStaffAttendanceView.tsx`, `kernel-os/src/models/dental/DentalStaff.ts`, `DentalAttendance.ts`.

#### 11.1 Collapsible KPI Strip (`4 Cards`)
1. **`Total Staff`**: `roster.length` (`Doctors, hygienists & support`).
2. **`Present in Clinic`**: `stats.present` (`Active on floor today`).
3. **`Late Arrivals`**: `stats.late` (`Logged after shift start`).
4. **`On Leave or Absent`**: `stats.onLeave` (`Approved leave or off-duty`).

#### 11.2 Toolbar, Left Filter Drawer, Table & Right Inspector
- **Toolbar**: Filters Toggle, Attendance Date Picker (`DentalDatePicker`), Search (`"Search staff name, role, or phone..."`), Pagination, View Mode Toggle (`Table | Grid`), Overflow Menu (`Import Staff CSV`, `Export CSV`, `Mark All Present`), Primary CTA `+ Invite Staff`.
- **Left Filter Drawer**:
  1. **`Attendance Status`** (Open by default): `All`, `present`, `late`, `half_day`, `on_leave`, `absent`.
  2. **`Clinical Role`** (Open by default): `All Roles`, `Dentist / Specialist`, `Dental Hygienist`, `Chairside Assistant`, `Reception & Billing`.
- **Table View (`<th>`)**: `Staff Member` (Name, Role, Email/Phone) | `Shift In` (`checkInTime`) | `Shift Out` (`checkOutTime`) | `Total Hours` (`{totalHours} hrs`) | `Status` (`Present | Late | Half Day | On Leave | Absent`) | `Clinical Notes` | `Actions` (`Clock Out` or `Mark Present` + `DentalActionMenu`: `Update Timecard`, `Quick Mark Present`, `Quick Clock Out`, `Mark On Leave`).
- **Right Split Inspector (`2 Modes`)**:
  1. **Mode 1 — `clock` (`Update Staff Timecard` → `POST /api/dental/attendance/clock`)**:
     - Inputs: `Staff Member` (`DentalSelect`), `Attendance Date` (`DentalDatePicker`), `Attendance Status` (`present | late | half_day | on_leave | absent`), `Shift Check-In Time` (`DentalTimePicker`), `Shift Check-Out Time` (`DentalTimePicker`), `Shift Notes / Leave Reason` (textarea).
  2. **Mode 2 — `invite` (`Invite Clinic Staff / Doctor` → `POST /api/dental/staff/invite`)**:
     - Inputs: `Full Name *`, `Work Email *`, `WhatsApp Phone`, `Clinical / Operational Role` (`DentalSelect`). Generates a single-use cryptographic invite link (`/accept-invite?token=...`) with 1-click `Copy Invite Link`.

---

### MODULE 12: Doctor Procedure Commissions & Staff Payroll (`payroll`)
- **Source Files**: `web/src/components/dental/payroll/DentalPayrollView.tsx`, `kernel-os/src/models/dental/DentalPayroll.ts`.

#### 12.1 Collapsible KPI Strip (`4 Cards`)
1. **`Total Net Salary Outflow`**: `₹{stats.totalNetPayout}` (`For period {month}`).
2. **`Doctor Procedure Commissions`**: `₹{stats.totalCommissions}` (`Auto-calculated from POS invoices`).
3. **`Disbursed Payslips`**: `stats.paidCount` (`₹{stats.paidAmount} settled`).
4. **`Pending and Draft`**: `stats.pendingCount` (`₹{stats.pendingAmount} awaiting payout`).

#### 12.2 Toolbar, Left Filter Drawer, Table & Right Inspector
- **Toolbar**: Filters Toggle, Month Selector (`DentalSelect` `YYYY-MM`), Search (`"Search doctor or staff member..."`), Pagination, View Mode Toggle (`Table | Grid`), Overflow Menu (`Export Payroll CSV`, `Recalculate Commissions`), Primary CTA `+ Add Payroll Entry`.
- **Left Filter Drawer**:
  1. **`Payout Status`** (Open by default): `All`, `draft`, `approved`, `paid`.
  2. **`Role`** (Open by default): `All Roles`, `Doctors Only`, `Support Staff Only`.
  3. **`Sort`** (Open by default): `Net Payout: High to Low`, `Commissions: High to Low`, `Staff Name (A-Z)`.
- **Table View (`<th>`)**: `Staff or Doctor` (Name, Role) | `Base Salary` (`₹{baseSalary}`) | `Procedure Commissions` (`₹{procedureCommissions}`) | `Bonus or Incentive` (`₹{bonus}`) | `Deductions` (`₹{deductions}`) | `Net Payout` (`₹{netPayout}`) | `Payout Status` (`Draft | Approved | Paid`) | `Actions` (`Disburse` or `Payslip` + `DentalActionMenu`: `Edit Salary & Commissions`, `Approve Payslip`, `Disburse Payout`, `Print Payslip`).
- **Right Split Inspector (`2 Tabs via DentalSegmentedControl`)**:
  1. **Tab 1 — `Adjustments & Slip` (`POST/PUT /api/dental/payroll(:id)`)**:
     - Inputs: `Staff / Doctor Name *`, `Role`, `Payroll Month` (`YYYY-MM`), `Base Monthly Retainer / Salary (₹)`, `Procedure Commissions (₹)` (auto-computed from POS invoices), `Performance Bonus / Incentive (₹)`, `TDS / Leave Deductions (₹)`, Live `Net Disbursable Payout: ₹X` card, `Payroll Notes`, `[Print Payslip]`.
  2. **Tab 2 — `Disburse Payout` (`PATCH /api/dental/payroll/:id/status`)**:
     - Inputs: `Payout Status` (`draft | approved | paid`), `Disbursement Mode` (`NEFT / IMPS Bank Transfer | UPI Corporate | Cheque | Cash`), `Bank UTR / Transaction Reference *`, `[Confirm & Mark Paid]`.

---

### MODULE 13: Clinical Informed Consent Forms & Chairside E-Signature Pad (`forms`)
- **Source Files**: `web/src/components/dental/forms/DentalDigitalFormsView.tsx`, `kernel-os/src/models/dental/DentalConsentForm.ts`.

#### 13.1 Collapsible KPI Strip (`4 Cards`) & 5 Built-In Clinical Consent Templates
- **KPI Cards**:
  1. **`Total Clinical Forms`**: `forms.length` (`Consent & intake records`).
  2. **`Digitally Signed`**: `signedCount` (`Legally e-signed by patient`).
  3. **`Pending Signature`**: `pendingCount` (`Awaiting chairside or mobile sign`).
  4. **`WhatsApp Dispatched`**: `whatsappSentCount` (`Sent to patient phone`).
- **5 Built-In Informed Consent Templates (`FORM_TEMPLATES`)**:
  1. `rct_consent` — **Endodontic Root Canal (RCT) Consent**
  2. `surgical_extraction` — **Surgical Tooth / Wisdom Extraction Consent**
  3. `implant_consent` — **Dental Implant Surgery Informed Consent**
  4. `ortho_agreement` — **Orthodontic Aligner / Braces Agreement**
  5. `general_intake` — **General Dental & Medical History Intake**

#### 13.2 Toolbar, Left Filter Drawer, Table, E-Sign Pad Modal & Right Inspector
- **Toolbar**: Filters Toggle, Search (`"Search patient, form title, or doctor..."`), Pagination, View Mode Toggle (`Table | Grid`), Overflow Menu (`Export CSV`), Primary CTA `+ New Consent Form`.
- **Left Filter Drawer**: `1. Signature Status` (`All | pending | signed`) → `2. Form Template` (`All Templates` + 5 clinical templates).
- **Table View (`<th>`)**: `Patient & Phone` | `Consent Form & Dispatch` (`formTitle`, `templateType`, `Sent via WhatsApp` badge) | `Attending Doctor` | `Status` (`Signed` emerald vs `Awaiting Signature` amber) | `Signed Date` | `Actions` (`Sign Now` or `View PDF` + `DentalActionMenu`: `Chairside E-Sign Pad`, `Send Link on WhatsApp` → `POST /api/dental/forms/:id/send-whatsapp`, `Copy Public Signing Link` `${origin}/consent/${id}`, `View / Print Signed Form`, `Edit Form`, `Delete Form`).
- **Chairside HTML5 `<canvas>` E-Signature Pad Modal (`PATCH /api/dental/forms/:id/sign`)**:
  - Displays full informed consent legal text, risks/alternatives disclosure, Attending Doctor, and an interactive pointer/touch HTML5 `<canvas>` signature pad (`Clear Pad`, `Confirm & Save Legal Signature` storing Base64 PNG `signatureDataUrl`).
- **Right Split Inspector (`create | edit | view`)**:
  - Inputs: `Select Patient *` (`DentalSelect`), `Consent Template *` (`DentalSelect` auto-filling `formTitle` and clinical clauses), `Attending Doctor` (`DentalSelect`), `Custom Clinical Disclosures / Notes` (textarea), `Dispatch signing link via WhatsApp immediately` checkbox → `POST/PUT /api/dental/forms(:id)`.

---

### MODULE 14: Insurance & TPA Claim Tracker (`insurance`)
- **Source Files**: `web/src/components/dental/insurance/InsuranceClaimTracker.tsx`, `kernel-os/src/models/dental/DentalInsuranceClaim.ts`.

#### 14.1 Collapsible KPI Strip (`4 Cards`)
1. **`Total Claims Filed`**: `claims.length` (`₹{stats.totalClaimed} total claimed`).
2. **`Settled and Reconciled`**: `stats.settledCount` (`₹{stats.settledAmount} credited`).
3. **`Receivables in Flight`**: `stats.inFlightCount` (`₹{stats.inFlightAmount} with TPAs`).
4. **`Overdue Claims (>30 Days)`**: `stats.overdueCount` (`Requires TPA desk escalation`).

#### 14.2 Toolbar, Left Filter Drawer, Table & 4-Stage Right Inspector
- **Toolbar**: Filters Toggle, Search (`"Search claim ref, policy ID, patient, or TPA..."`), Pagination, View Mode Toggle (`Table | Grid`), Overflow Menu (`Export Claims CSV`, `Run Overdue Sweep`), Primary CTA `+ File New Claim`.
- **Left Filter Drawer**:
  1. **`Claim Status`** (Open by default): `All`, `submitted`, `preauthorized`, `approved`, `settled`, `rejected`.
  2. **`Insurer / TPA`** (Open by default): `All Providers`, `Star Health`, `HDFC ERGO`, `ICICI Lombard`, `Niva Bupa`, `Care Health`, `Medi Assist TPA`, `Paramount TPA`.
  3. **`Aging Window`** (Open by default): `All Ages`, `Overdue (>30 Days)`, `Recent (<15 Days)`.
- **Table View (`<th>`)**: Checkbox | `Invoice Number` (`invoiceNumber`, `claimReferenceNumber`) | `Patient Details` (Name, Phone) | `Insurer / TPA` (`provider`, `policyNumber`) | `Procedure Total` (`₹{totalInvoiceAmount}`) | `Patient Copay` (`₹{patientPayable}`) | `Claim Amount` (`₹{claimAmount}`) | `Status and Aging` (status badge + `{days} days old` warning if >30d) | `Actions` (`Manage` + `DentalActionMenu`: `Manage Claim & Status`, `Advance to Preauthorized / Approved / Settled`, `Send Status on WhatsApp`, `Delete Claim`).
- **Right Split Inspector (`File New TPA Claim` & `Manage TPA Claim`)**:
  - **4-Step Interactive Workflow Stepper**: `Submitted` → `Preauthorized` → `Approved` → `Settled` (+ `Rejected`).
  - **Automatic Invoice Ledger Reconciliation**: Marking a claim `settled` (`PATCH /api/dental/insurance-claims/:id/status`) automatically posts an `insurance` payment record to the linked `DentalInvoice` and recalculates `pendingDue`.
  - **Inputs**: `Link to Existing Invoice (Optional)` (`DentalSelect`), `Patient Name *`, `Patient Phone`, `Insurer / TPA Provider *`, `Policy / Member Card Number *`, `TPA Claim Reference / Pre-Auth #`, `Total Procedure Fee (₹) *`, `Approved / Claimed Amount (₹) *`, `Settlement UTR / Bank Ref`, `Rejection / Query Notes`.

---

### MODULE 15: Dental Lab Case & Prosthesis Tracker (`lab_tracker`)
- **Source Files**: `web/src/components/dental/lab/DentalLabTrackerView.tsx`, `kernel-os/src/models/dental/DentalLabOrder.ts`, `DentalLabVendor.ts`.

#### 15.1 Collapsible KPI Strip (`4 Cards`)
1. **`Total Lab Orders`**: `orders.length` (`Prosthetic, crown & aligner cases`).
2. **`In Fabrication`**: `inFlightCount` (`With partner dental labs`).
3. **`Ready at Clinic`**: `readyAtClinicCount` (`Awaiting patient cementation visit`).
4. **`Partner Payables`**: `₹{totalVendorPayables}` (`Across {vendors.length} dental labs`).

#### 15.2 Toolbar, Sub-Views (`Lab Orders | Lab Partners`) & Left Filter Drawer
- **Leading Controls**: Filters Toggle Button; **Sub-View Segmented Switcher (`DentalSegmentedControl`)**:
  1. **`Lab Orders`** (`orders`)
  2. **`Lab Partners ({vendors.length})`** (`vendors`)
- **Trailing Controls**: Search (`"Search order ID, patient, tooth #, prosthetic, or lab..."`), Pagination, View Mode Toggle (`Table | Grid`), Overflow Menu (`Import Lab Partners CSV`, `Export CSV`), Primary CTA `+ New Lab Order` (or `+ Add Lab Partner` in `vendors` view).
- **Left Filter Drawer**:
  1. **`Case Status`** (Open by default): `All`, `impression_taken`, `sent_to_lab`, `in_fabrication`, `ready_for_pickup`, `received_at_clinic`, `fitted_on_patient`.
  2. **`Lab Partner`** (Open by default): `All Partners` + live vendor list.
  3. **`Prosthetic Type`** (Open by default): `All Types`, `Zirconia Crown`, `PFM Crown`, `E-Max Veneer / Crown`, `Clear Aligner Tray`, `Complete / Partial Denture`, `Implant Abutment & Crown`, `Night Guard / Splint`.

#### 15.3 Table Views & Right Split Inspector (`4 Modes`)
- **Sub-View 1 (`Lab Orders`) Table Columns (`<th>`)**:
  - Checkbox | `Order ID` (`orderNumber`, status badge) | `Patient` (Name, Phone) | `FDI Tooth #` (`#{toothNumber}` badge) | `Prosthetic and Shade` (`prostheticType`, `VITA Shade: {shadeCode}`) | `Lab Partner` (`labName`, `doctorName`) | `Lab Cost (₹)` (`₹{labCost}`) | `Expected` (`expectedDeliveryDate`, overdue warning) | `Actions` (1-click Stage Advance button `Send to Lab → In Fabrication → Ready → Receive → Fit on Patient` calling `PATCH /api/dental/lab-orders/:id/status` + `DentalActionMenu`: `Edit Case`, `Notify Patient on WhatsApp`, `Notify Lab on WhatsApp`, `Delete Order`).
- **Sub-View 2 (`Lab Partners`) Table Columns (`<th>`, `GET /api/dental/vendors`)**:
  - `Partner` (Name, Rating ★, Category, City, `Avg TAT: {turnaroundDays} days`) | `Specialties` (pills) | `Contact` (`contactPerson`, `phone`, `gstNumber`) | `Payable (₹)` (`₹{pendingPayable}` rose or `Settled`) | `Actions` (`Settle` button opening `settle_payable` inspector + `DentalActionMenu`: `Record Vendor Payout`, `Edit Lab Partner`, `WhatsApp Vendor`, `Delete Partner`).
- **Right Split Inspector (`4 Modes`)**:
  1. **`new_order` (`POST /api/dental/lab-orders`) & 2. `edit_order` (`PUT /api/dental/lab-orders/:id`)**:
     - Inputs: `Select Patient *` (`DentalSelect`), `Attending Doctor` (`DentalSelect`), `FDI Tooth Number(s) *` (text, e.g. `16, 21`), `VITA Classical Shade *` (`DentalSelect`: `A1 | A2 | A3 | A3.5 | B1 | B2 | C1 | C2 | D2 | BL1 | BL2`), `Prosthetic / Appliance Type *` (`DentalSelect`), `Dental Lab Partner *` (`DentalSelect`), `Lab Fabrication Cost (₹) *`, `Expected Delivery Date *` (`DentalDatePicker`), `Case Stage` (`impression_taken..fitted_on_patient`), `Occlusal / Margin Instructions` (textarea).
  3. **`vendor_form` (`POST/PUT /api/dental/vendors(:id)`)**:
     - Inputs: `Lab / Vendor Name *`, `Category` (`prosthetic_lab | aligner_partner | implant_supplier | consumables_distributor`), `Contact Person`, `WhatsApp Phone *`, `Email`, `City`, `GSTIN`, `Average Turnaround (Days)`, `Rating (1-5)`, `Pending Payable Balance (₹)`, `Specialties (comma-separated)`, `Notes`.
  4. **`settle_payable` (`POST /api/dental/vendors/:id/pay`)**:
     - Inputs: `Payout Amount (₹) *` (with `Full Balance` & `50%` quick chips), `Payment Mode` (`upi | bank_transfer | card | cash`), `UTR / Reference #`, `Auto-log in Clinic Expenses ledger` (`logExpense: true` checkbox creating a `DentalExpense` record).

---

### MODULE 16: CSSD Sterilization & Autoclave Spore Compliance Log (`sterilization`)
- **Source Files**: `web/src/components/dental/sterilization/SterilizationLogView.tsx`, `kernel-os/src/models/dental/DentalSterilizationCycle.ts`.

#### 16.1 Collapsible KPI Strip (`4 Cards`)
1. **`Logged Autoclave Cycles`**: `logs.length` (`CDC / NABH compliance registry`).
2. **`Chemical Indicator Pass`**: `{chemPassRate}%` (`{chemPassCount} of {logs.length} cycles verified`).
3. **`Spore Tests Pending / Failed`**: `sporeAlertCount` (`Biological indicator monitoring`).
4. **`Active Autoclave Units`**: `uniqueUnitsCount` (`B-Class & N-Class sterilizers`).

#### 16.2 Toolbar, Left Filter Drawer, Table & Right Inspector
- **Toolbar**: Filters Toggle, Search (`"Search cycle #, autoclave unit, cassette, or operator..."`), Pagination, View Mode Toggle (`Table | Grid`), Overflow Menu (`Export Compliance CSV`), Primary CTA `+ Log Autoclave Cycle`.
- **Left Filter Drawer**:
  1. **`Biological Spore`** (Open by default): `All`, `pending`, `pass`, `fail`.
  2. **`Chemical Indicator`** (Open by default): `All`, `pass`, `fail`.
- **Table View (`<th>`)**: `Cycle & Autoclave Unit` (`cycleNumber`, `autoclaveUnit`, Timestamp) | `Instrument Cassettes` (`pouchItems` pills) | `Cycle Parameters` (`{temperatureC}°C · {pressurePsi} PSI · {durationMinutes} min`) | `Chemical Indicator` (`PASS / FAIL` badge) | `Spore Test` (inline `DentalSelect` updating `pending | pass | fail` via `PATCH /api/dental/sterilization/:id`) | `Operator` (`operatorName`) | `Actions` (`Edit` + `DentalActionMenu`: `Mark Spore Test PASS`, `Mark Spore Test FAIL`, `Delete Cycle Log`).
- **Right Split Inspector (`Log Autoclave Cycle` → `POST /api/dental/sterilization`)**:
  - Inputs: `Cycle Number *` (auto-incremented `CYC-YYYY-XXX`), `Autoclave Unit *` (`Autoclave B-Class #1 (Main) | Autoclave B-Class #2 (Surgical) | Statim Cassette Autoclave #3`), `Instrument Pouches / Cassettes Sterilized *` (5 preset cassette checkboxes: `RCT Endo Set`, `Surgical Extraction Tray`, `Implant Surgery Kit`, `Prosthodontic Crown Tray`, `Scaling Handpieces` + custom cassette input), `Temperature (°C) *` (default `134`), `Pressure (PSI) *` (default `30`), `Hold Duration (Min) *` (default `18`), `Class-5 Chemical Indicator *` (`pass | fail`), `Biological Spore Indicator *` (`pending | pass | fail`), `Operator / Assistant Name *`, `Cycle Compliance Notes` (textarea).

---

## PART 7: Shared Omnichannel Platform Suite (Contextualized for Clinic OS)

Accessed at any time from the `46px` Upper Platform Bar (`Header.tsx`) while preserving Clinic OS state:

### 7.1 WhatsApp Chats CRM (`ChatsView.tsx`, `CustomerDrawer.tsx`, `DentalAdapter.ts`)
- **3-Pane Layout**:
  1. **Left Conversation Sidebar**: Search bar, `Export CSV`, Queue tabs (`All | Urgent | SLA | Resolved`), Label filter dropdown, real-time sync (`useTenantRealtimeEvents`), and 24-hour Meta Customer Care window status.
  2. **Center Patient Thread & Smart Composer**:
     - Renders inbound/outbound patient messages, audio voice notes (auto-transcribed via Groq Whisper STT), radiographs/PDFs, interactive buttons, Meta HSM templates, private yellow clinical staff notes (`"Private team note (visible to clinic staff only)"`), and Twilio/Manual call transcripts.
     - **6 Message Reactions**, quoted replies, forwarding (`ForwardMessageModal`), and multi-select message deletion.
     - **24-Hour Meta Cost Interceptor (`smartInterceptor.ts`)**: Sends free-form messages at `₹0` when the 24h patient window is open; enforces approved Meta templates when expired.
     - **Composer Modals**: `SnippetsModal` (`/snippet`), `QuickButtonsModal`, `PdfModal` (treatment estimate/receipt PDF), `CallCustomerModal` (Twilio WebRTC call), `DispatchTemplateModal`.
  3. **Right Patient 360 CRM Drawer (`CustomerDrawer.tsx`)**:
     - Displays `Assigned Specialist` (`Dr. Aryan Mehta`), `Patient Lifetime Value`, `Conversation Status` (`open | awaiting_reply | resolved | expired`), **45-Minute CoEx Human Takeover Lock**, 4 Fast Actions (`Pay Link` Razorpay deposit, `Call Us` WhatsApp call invite, `Meta CAPI` conversion event, `Export`), Contact Labels manager, **Automations Workflow Launcher** (`POST /api/workflows/:id/enroll`), Recent Broadcasts, and Voice Call Recording & AI Sentiment Logs.
- **AI Inbound Clinical Triage (`DentalAdapter.ts`)**:
  - Automatically injects the patient's upcoming `DentalAppointment` and active `DentalCondition` records into the AI receptionist prompt and handles 4 tool calls: `book_dental_slot`, `request_appointment_slot`, `triage_dental_symptom` (auto-routes swelling/bleeding/acute trauma to `chatQueue: 'urgent'`), and `lookup_treatment_cost`.

### 7.2 WhatsApp Contacts & Clinical Audience Segmentation (`ContactsView.tsx`)
- **Left Audience Filters**: `24h Messaging Window`, `Subscription Status`, `Conversation Status`, `Inactive Lead Recall` (`7d+ | 30d+ | 90d+ | 180d+`), `Unanswered / SLA Breached Only`, and `Contact Labels` (`Match Any OR | Match All AND`).
- **Bulk Operations**: Multi-select checkboxes with bulk `Add/Remove Label`, `Run Automation Workflow`, `Mark Resolved`, `Broadcast to Selected (N)`, `Import CSV`, `Export CSV`, `+ Add Contact`.

### 7.3 Meta Templates & Clinical Template Presets (`TemplatesView.tsx`, `CreateTemplateModal.tsx`)
- **Category Tabs**: `All | Utility | Marketing | Auth & OTP` + live **Meta Policy Linter & Utility-to-Marketing Reclassification Detector**.
- **Built-In Clinical Template Test Presets (`verticalWhatsAppPresets.ts`)**:
  - `dental_recall` (*6-Month Hygiene Recall*), `billing_invoice` (*Clinical Billing Receipt*), `post_treatment` (*Post-RCT / Surgical Care Follow-up*), `auth_otp` (*Patient Portal OTP*).
- **Live Phone Preview (`WhatsAppThreadPreview.tsx`)**: Interactive clinical personas (`Ananya Sharma — Dental Hygiene & Scaling`, `Rahul Verma — Clear Aligners Consultation`, `Priya Mehta — Ceramic Crown Follow-up`).

### 7.4 Bulk Broadcast Studio & Clinical Smart Connectors (`BroadcastView.tsx`)
- **4 Built-In Clinic Broadcast Presets**:
  1. `6-Mo Hygiene Recall` (`tags: ['recall-due', 'treated']`, `inactiveDays: '180'`, `MARKETING`)
  2. `Aligners & Smile Offer` (`tags: ['inquiries', 'cosmetic']`, `MARKETING`)
  3. `VIP Inactive Recall` (`tags: ['vip']`, `inactiveDays: '45'`, `MARKETING`)
  4. `Pending Balance Nudge` (`tags: ['billing-due']`, `UTILITY`)
- **Clinic OS Smart Audience Connectors**: 1-click audience targeting for **`Hygiene Recall Due >6M / >1Y`** and **`Pending Ledger Balance`**, with anti-ban rate pacing (`40 / 80 / 120 msg/sec`) and Quiet Hours Guard (`9 PM – 8 AM`).

### 7.5 Visual Automation Studio (`AutomationView.tsx`, `32 Nodes including 5 Clinical Triggers`)
- **12 Triggers** including **5 Dedicated Clinic/Dental Triggers**:
  1. `appointment_booked` (*Dental Appointment Booked* — filtered by branch & doctor)
  2. `appointment_noshow` (*Appointment No-Show* — fires when chair visit is marked no-show)
  3. `appointment_completed` (*Treatment Visit Completed* — fires after procedure completion)
  4. `low_stock` (*Consumable Low Stock Alert* — fires when dental inventory hits reorder threshold)
  5. `claim_overdue` (*Insurance Claim Overdue* — fires when a TPA claim ages >30 days unsettled)
- Plus 6 `Messaging & AI` nodes, 7 `Logic & Timing` nodes, 7 `CRM & Actions` nodes, `WorkflowSimulatorModal` dry-run tester, and `WorkflowRunLogsDrawer`.

### 7.6 Connectors Hub (`ConnectorsView.tsx`), Suggestions (`SuggestionsView.tsx`), Notification Center (`NotificationDrawer.tsx`) & Governance / Sandbox Tools
- **5 Native Connectors (`ConnectorsView.tsx`)**: `Razorpay Gateway`, `Stripe International`, `Direct NPCI Zero-MDR UPI QR`, `Meta Ads & CAPI`, `Twilio WebRTC Voice & WhatsApp Calling`.
- **Suggestions Engine (`SuggestionsView.tsx`, `NextStepPopup.tsx`, `useSuggestionsEngine.ts`)**: Surfaces prioritized clinical & communication actions across `Recommended | Done | Dismissed` queues and 4 operational playbooks.
- **Notification Center (`NotificationDrawer.tsx`, `ClientResolutionAlertBanner.tsx`)**: Layer-1 feathered sibling tray blur, `All | Chats | SLA | System` tabs, 3D stack peel, and two-step `Clear All`.
- **Governance & Error Taxonomy Audit Modal (`SystemLogsModal.tsx`)**: Isolated Clinic OS audit trail (`OS_AUDIT_META['dental']` across `ALL | CLINICAL | AUTH | TENANT | BILLING | CHANNELS | WEBHOOK | BROADCAST | RESILIENCE | SYSTEM`) with resolution workflow and stack diagnostics.
- **WhatsApp Inbound Simulator (`SimulatorView.tsx`) & Shared Slot Calendar (`CalendarView.tsx`)**: Simulates inbound patient WhatsApp messages, button taps, cron dispatches (`POST /api/cron/dispatch`), and 10-minute slot holds (`/api/tenants/:slug/slots/reserve`).

---

## PART 8: Far-Left Utility Rail (`52px`), 2-Stage Settings, 8-Card Control Centre & Pipo AI Clinical Copilot

### 8.1 Far-Left Utility Rail (`UtilityRail.tsx`) & 2-Stage Popovers (`UtilitySidePanels.tsx`)
- **Profile Popover (`280px`)**: Operator identity card, `Availability` selector (`Online & Available | In Consultation | Offline`), **`Active Doctors on Duty`** quick toggles, and `Edit Personal Profile` CTA.
- **2-Stage Settings Popover (`272px` Stage-1 + `308px` Stage-2 with `260ms` hover-arming & `.submenuCorridor`)**:
  - `Workspace Settings` (8 Control Centre modules), `Switch Branches` (`ABC Clinic Calicut | ABC Clinic Kochi | ABC Clinic Bangalore | All Branches`), `Switch Operating System`, `Demo & Simulation` (`Basic | Pro | Ultra` plan, Persona Switcher, `No Data | Medium | Large` dataset seeder), `Language` (`English | हिंदी`), `Audit & System Logs` (`GET /api/dental/audit-logs`).

### 8.2 Left-Anchored `860px` 8-Card Control Centre (`UserProfileModal.tsx`)
1. **`Roles & Permissions` (`roles`)**: Staff Directory + Custom Role Matrix (`17 clinical & financial permission modules × 7 actions` + 15 root privileges).
2. **`Clinic & Organisation` (`clinic`)**: Multi-branch cards + **7-Step Branch Creation Wizard** (`Identity`, `Legal & Tax GSTIN/PAN/Dental Council Reg`, `Address`, `Contact`, `Operations & Operatory Chairs`, `Compliance Documents: Clinical Establishment License / Bio-Medical Waste / Fire NOC / Trade License`, `Review & Save`).
3. **`Integrations & Communication` (`integrations`)**: Meta WABA ID, Phone Number ID, OBA Green Tick status, 24h Smart Cost Interceptor toggle, Webhook URLs.
4. **`Billing & Subscription` (`billing`)**: Plan tier (`Starter/Pro/Enterprise`), Branch entitlement bar, Meta Prepaid Messaging Wallet (`+₹500..+₹5,000` instant top-up).
5. **`Security & Privacy` (`security`)**: TOTP 2FA setup, active login sessions & IP revocation.
6. **`AI Receptionist & Auto-Reply` (`ai_receptionist`)**: Groq Llama-3.3-70B / OpenAI GPT-4o selector, 45-min human takeover mute, clinical FAQ knowledge base, after-hours auto-responder.
7. **`Payments, UPI & GST Invoicing` (`payments_gst`)**: Direct NPCI UPI VPA, Razorpay keys, SAC `999312` (0% Healthcare Exempt) vs `18% Cosmetic GST` defaults, invoice prefix.
8. **`Operating Hours & Capacity` (`operating_hours`)**: Opening/closing hours, default slot duration (`15m/30m/45m/60m`), active operatory chairs count, weekly closed days, holiday calendar sync.

### 8.3 Pipo AI Silent Clinical Voice Copilot (`PipoAIDrawer.tsx`, `Alt+V`)
- Converts spoken clinical commands in **English, Hindi, or Hinglish** into structured CRM/EMR mutations (`CREATE_LEAD`, `HOLD_SLOT`, `UPDATE_STATUS`, `ADD_NOTE`, `STAGE_WHATSAPP`, `DISPATCH_BROADCAST`) in `<200ms` via Groq Whisper + `gpt-4o-mini`, with 1-click **`[Undo]`** (`POST /api/pipo/undo`).

---

## PART 9: Public Patient Micro-Portals (`/book/[clinicSlug]` & `/consent/[id]`)

1. **Public Patient Self-Booking Portal (`PublicBookingPage.tsx` at `/book/[clinicSlug]`)**:
   - Fetches `GET /api/dental/public/clinic-info?slug=...` and `GET /api/dental/public/availability?slug=...&date=YYYY-MM-DD&branchId=...&doctorId=...`.
   - 4-Step Patient Flow:
     1. Select Clinic Branch (if multi-branch).
     2. Select Procedure / Chief Complaint & Preferred Specialist (`Any Available Specialist` or specific doctor).
     3. Pick Date & Live Available Time Slot (`Morning / Afternoon / Evening` filtered by chair occupancy and clinic/doctor holidays).
     4. Enter `Full Name *`, `WhatsApp Mobile Number *`, `Notes / Symptoms` → `POST /api/dental/public/slot-request` (creates appointment & sends instant WhatsApp confirmation).
2. **Public Mobile Consent Signing Portal (`/consent/[id]` — `web/src/app/consent/[id]/page.tsx`)**:
   - Backed by `GET /api/dental/public/forms/:id` and `POST /api/dental/public/forms/:id/sign`.
   - Patient reviews the full informed consent agreement on their smartphone, signs on the touch HTML5 `<canvas>` pad, and submits legally binding e-signature data (`signatureDataUrl`, timestamp, IP).
3. **Public Patient Invoice & EMI Installment UPI Payment Portal (`/pay/[id]` — `web/src/app/pay/[id]/page.tsx`)**:
   - Backed by `GET /api/dental/public/invoices/:id` (with optional `?installmentIndex=...`) and `POST /api/dental/public/invoices/:id/capture`.
   - Displays clinic & branch header, patient & doctor name, itemized procedure table, pending due or specific EMI installment amount, dynamic NPCI UPI QR matrix (`generateUpiUri`, `generateQrMatrix`), and 1-click payment capture confirmation.
4. **Public Doctor & Staff Onboarding Invite Acceptance Portal (`/accept-invite?token=...` — `web/src/app/accept-invite/page.tsx`)**:
   - Backed by `GET /api/dental/public/staff-invite/:token` and `POST /api/dental/public/staff-invite/accept`.
   - Verifies single-use cryptographic invite token generated from `DentalStaffAttendanceView` / `UserProfileModal`, displays assigned clinic branch & role, and allows the doctor/staff member to set their password (`>= 8` chars) and activate their account.

---

## PART 10: Complete Backend API Catalog (`/api/dental/*`), Live vs. Fallback Matrix & External AI Competitor Evaluation Prompt

### 10.1 Live Backend Persistence vs. Resilience Fallback Status
- **100% Live MongoDB Persistence (`kernel-os/src/core/dental/dentalRouter.ts` — 442 KB, 131 Route Handlers & 24 Mongoose Models)**:
  - Every module in Clinic OS is backed by live MongoDB collections scoped by `{ tenantId, branchId }`, complete with cross-collection side-effects (BOM inventory deduction on invoice/completion, doctor commission aggregation in payroll, TPA settlement invoice reconciliation, vendor payout expense logging, Penicillin allergy contraindication checking, and `DentalAuditLog` recording).
- **Automatic Demo Seeding (`dentalSeed.ts`) & Offline Resilience (`web/src/lib/api.ts`)**:
  - Supports 1-click dataset seeding (`POST /api/dental/seed-mock?reset=true` across `no_data | medium | large` sizes) and self-healing client fallback if the backend is offline.

### 10.2 Complete `/api/dental/*` Backend Endpoint Catalog

| Clinical Domain | Endpoints (`kernel-os/src/core/dental/dentalRouter.ts`) |
|---|---|
| **Dashboard, Branches, Roles & Audit** | `GET /api/dental/dashboard`, `GET /api/dental/widgets-telemetry`, `GET/POST/PUT/DELETE /api/dental/branches(:id)`, `PUT /api/dental/branches/:branchId/weekly-offs`, `GET/POST/PUT/DELETE /api/dental/roles(:id)`, `GET /api/dental/audit-logs`, `POST /api/dental/sweeps/run`, `POST /api/dental/seed-mock` |
| **Appointments, Chairs, Holidays & Recalls** | `GET/POST/PUT/DELETE /api/dental/appointments(:id)`, `PATCH /api/dental/appointments/:id/status`, `POST /api/dental/appointments/batch-delete`, `POST /api/dental/appointments/send-booking-link`, `GET/POST/PUT/DELETE /api/dental/chairs(:id)`, `GET/POST/PUT/DELETE /api/dental/holidays(:id)`, `GET /api/dental/recalls`, `POST /api/dental/recalls/send` |
| **Patients EMR, Imaging & CSV Import** | `GET/POST/PUT/DELETE /api/dental/patients(:id)`, `POST /api/dental/patients/batch-delete`, `GET/POST/DELETE /api/dental/imaging(:id)`, `POST /api/dental/imaging/upload`, `GET /api/dental/media/files/:filename`, `POST /api/dental/import/:entityType` (`POST /api/dental/import/patients`, `POST /api/dental/import/services`, `POST /api/dental/import/inventory`, `POST /api/dental/import/expenses`, `POST /api/dental/import/staff`, `POST /api/dental/import/vendors`) |
| **FDI Odontogram & Treatment Plans** | `GET /api/dental/chart/:customerId`, `PUT /api/dental/chart/:customerId/tooth/:toothNumber` (`PUT /api/dental/chart/:customerId/tooth/:number`), `GET/POST/PUT/DELETE /api/dental/treatment-plans(:id)`, `PATCH /api/dental/treatment-plans/:id/phase`, `POST /api/dental/treatment-plans/:id/convert-invoice`, `POST /api/dental/treatment-plans/:id/send-estimate` |
| **Clinical Services & BOM** | `GET/POST/PUT/DELETE /api/dental/services(:id)` |
| **Prescriptions (Rx)** | `GET/POST/DELETE /api/dental/prescriptions(:id)`, `POST /api/dental/prescriptions/batch-delete`, `POST /api/dental/prescriptions/:id/send-whatsapp` |
| **POS, Billing, EMI & Tally Export** | `GET/POST/DELETE /api/dental/invoices(:id)`, `POST /api/dental/invoices/batch-delete`, `POST /api/dental/invoices/:id/payment`, `PUT /api/dental/invoices/:id/installments`, `POST /api/dental/invoices/:id/payment-link`, `POST /api/dental/invoices/:id/demo-capture`, `POST /api/dental/invoices/:id/send-whatsapp`, `GET /api/dental/accounting/tally-export` |
| **Inventory & Branch Transfers** | `GET/POST/PUT/DELETE /api/dental/inventory(:id)`, `POST /api/dental/inventory/:id/adjust`, `GET/POST /api/dental/stock-transfers`, `PATCH /api/dental/stock-transfers/:id/status` |
| **Clinic Expenses** | `GET/POST/PUT/DELETE /api/dental/expenses(:id)` |
| **Staff, Duty, Timecards & Payroll** | `GET/POST/PUT/DELETE /api/dental/staff(:id)`, `PATCH /api/dental/staff/:id/duty`, `POST /api/dental/staff/invite`, `GET /api/dental/attendance`, `POST /api/dental/attendance/clock`, `GET/POST/PUT /api/dental/payroll(:id)`, `PATCH /api/dental/payroll/:id/status` |
| **Digital Consent Forms** | `GET/POST/PUT/DELETE /api/dental/forms(:id)`, `PATCH /api/dental/forms/:id/sign`, `POST /api/dental/forms/:id/send-whatsapp` |
| **Insurance & TPA Claims** | `GET/POST/PUT/DELETE /api/dental/insurance-claims(:id)`, `PATCH /api/dental/insurance-claims/:id/status`, `POST /api/dental/insurance-claims/batch-delete` |
| **Dental Lab & Vendors** | `GET/POST/PUT/DELETE /api/dental/lab-orders(:id)`, `PATCH /api/dental/lab-orders/:id/status`, `POST /api/dental/lab-orders/batch-delete`, `GET/POST/PUT/DELETE /api/dental/vendors(:id)`, `POST /api/dental/vendors/:id/pay` |
| **CSSD Sterilization** | `GET/POST/PATCH/DELETE /api/dental/sterilization(:id)` |
| **Public Booking, Consent, Invoices & Invites** | `GET /api/dental/public/clinic-info`, `GET /api/dental/public/availability`, `POST /api/dental/public/slot-request`, `GET /api/dental/public/forms/:id`, `POST /api/dental/public/forms/:id/sign`, `GET /api/dental/public/invoices/:id`, `POST /api/dental/public/invoices/:id/capture`, `GET /api/dental/public/staff-invite/:token`, `POST /api/dental/public/staff-invite/accept` |

---

### 10.3 Complete 24 Clinic & Dental Mongoose Models — Field-by-Field Schema Reference (`kernel-os/src/models/dental/*.ts`)

1. **`DentalAppointment`**: `tenantId`, `branchId`, `customerId`, `patientName`, `patientPhone`, `doctorId`, `doctorName`, `chairName`, `operatoryRoom`, `reasonForVisit`, `preferredDate`, `preferredSlot` (`'morning'|'afternoon'|'evening'`), `startTime`, `endTime`, `status` (`'slot_requested'|'booked'|'confirmed'|'checked_in'|'in_process'|'completed'|'cancelled'|'no_show'`), `notes`, `consumablesDeducted`.
2. **`DentalAttendance`**: `tenantId`, `branchId`, `staffId`, `staffName`, `role`, `date` (`YYYY-MM-DD`), `status` (`'present'|'late'|'half_day'|'on_leave'|'absent'`), `checkInTime`, `checkOutTime`, `totalHours`, `notes`.
3. **`DentalAuditLog`**: `tenantId`, `branchId`, `actorName`, `actorRole`, `action` (`'INVOICE_EDIT'|'DISCOUNT_OVERRIDE'|'REFUND_ISSUED'|'PATIENT_DELETED'|'STOCK_ADJUSTMENT'|'PRICE_MODIFIED'|'CHAIR_MAINTENANCE'|'HOLIDAY_ADDED'|'BULK_IMPORT'`), `entityType`, `entityId`, `summary`, `metadata`, `timestamp`.
4. **`DentalBranch`**: `tenantId`, `name`, `code`, `city`, `address`, `phone`, `managerName`, `operatoryCount`, `doctorsCount`, `isMainBranch`, `isActive`, `weeklyOffDays` (`number[]`, `0`=Sun..`6`=Sat).
5. **`DentalChair`**: `tenantId`, `branchId`, `name`, `operatoryNumber`, `chairType` (`'general'|'surgical'|'hygiene'|'pediatric'|'ortho'`), `assignedDoctorId`, `assignedDoctorName`, `status` (`'active'|'maintenance'|'inactive'`), `equipmentNotes`.
6. **`DentalChart`**: `tenantId`, `customerId`, `dentition` (`'adult'|'pediatric'`), `generalNotes`, `allergies` (`string[]`), `medicalHistory` (`string[]`), `teeth` (`Map<string, IDentalToothState>`: `condition`, `surfaces` `{M,D,O,B,L}`, `procedure`, `estimatedFee`, `notes`, `updatedAt`).
7. **`DentalClinicalForm` / `DentalConsentForm`**: `tenantId`, `branchId`, `customerId`, `patientName`, `patientPhone`, `templateType` (`'rct_consent'|'surgical_extraction'|'implant_consent'|'ortho_agreement'|'general_intake'`), `formTitle`, `doctorName`, `content`, `medicalAlerts`, `status` (`'pending'|'signed'|'revoked'`), `signatureDataUrl`, `signedAt`, `signedByIp`, `whatsappSent`.
8. **`DentalCondition` / `DentalToothRecord`**: `tenantId`, `branchId`, `customerId`, `toothNumber` (FDI `11–48` / `51–85`), `conditionType`, `surfaces`, `notes`, `status`, `doctorId`, `treatmentCost`, `amountPaid`.
9. **`DentalExpense`**: `tenantId`, `branchId`, `title`, `category` (`'consumables'|'lab_fees'|'equipment_maintenance'|'rent_utilities'|'marketing'|'salary_payout'|'miscellaneous'`), `amount`, `vendorName`, `paymentMode`, `paymentDate`, `invoiceReference`, `receiptUrl`, `notes`, `isRecurring`.
10. **`DentalHoliday`**: `tenantId`, `branchId`, `date` (`YYYY-MM-DD`), `name`, `type` (`'clinic_holiday'|'emergency_closure'|'doctor_leave'`), `doctorId`, `doctorName`, `isRecurringAnnual`, `notes`.
11. **`DentalImaging` / `DentalClinicalMedia`**: `tenantId`, `branchId`, `customerId`, `patientName`, `toothNumber`, `category` (`'iopa'|'opg'|'cbct'|'intraoral'|'document'`), `title`, `imageUrl`, `thumbnailUrl`, `fileSizeKB`, `uploadedBy`, `findings`, `takenAt`.
12. **`DentalInsuranceClaim`**: `tenantId`, `branchId`, `invoiceId`, `invoiceNumber`, `customerId`, `patientName`, `patientPhone`, `provider`, `policyNumber`, `claimReferenceNumber`, `totalInvoiceAmount`, `claimAmount`, `patientPayable`, `status` (`'submitted'|'preauthorized'|'approved'|'settled'|'rejected'`), `submittedAt`, `settledAt`, `settlementUtr`, `rejectionReason`, `notes`.
13. **`DentalInventoryItem`**: `tenantId`, `branchId`, `name`, `sku`, `category`, `quantity`, `unit`, `reorderLevel`, `unitCost`, `isSellable`, `sellingPrice`, `batchNumber`, `expiryDate`, `supplierName`, `location`, `lastRestockedAt`.
14. **`DentalInvoice`**: `tenantId`, `branchId`, `invoiceNumber`, `customerId`, `appointmentId`, `patientName`, `patientPhone`, `doctorName`, `lineItems` (`procedure`, `category`, `toothNumbers`, `quantity`, `fee`, `discount`, `labCost`, `itemType`, `inventoryItemId`), `subTotal`, `totalDiscount`, `netPayable`, `amountPaid`, `pendingDue`, `paymentStatus` (`'paid'|'partial'|'unpaid'`), `paymentMethod`, `payments` (`amount`, `method`, `paidAt`, `reference`), `installments` (`dueDate`, `amount`, `status`, `paidAt`, `notes`), `insuranceClaim`, `postOpInstructions`, `whatsappSent`.
15. **`DentalLabOrder`**: `tenantId`, `branchId`, `orderNumber`, `customerId`, `patientName`, `patientPhone`, `doctorName`, `toothNumber`, `prostheticType`, `shadeCode`, `labName`, `labPhone`, `labCost`, `status` (`'impression_taken'|'sent_to_lab'|'in_fabrication'|'ready_for_pickup'|'received_at_clinic'|'fitted_on_patient'`), `sentDate`, `expectedDeliveryDate`, `receivedDate`, `notes`.
16. **`DentalPayroll`**: `tenantId`, `branchId`, `staffId`, `staffName`, `role`, `month` (`YYYY-MM`), `baseSalary`, `procedureCommissions`, `bonus`, `deductions`, `netPayout`, `status` (`'draft'|'approved'|'paid'`), `paidAt`, `paymentReference`, `notes`.
17. **`DentalPrescription`**: `tenantId`, `branchId`, `customerId`, `patientName`, `patientPhone`, `doctorName`, `doctorRegistrationNo`, `diagnosis`, `allergies`, `medications` (`medicineName`, `dosage`, `duration`, `instructions`, `isPenicillinGroup`), `advice`, `overrideAllergy`, `whatsappSent`.
18. **`DentalRecallLog`**: `tenantId`, `customerId`, `patientName`, `patientPhone`, `lastVisitDate`, `sentAt`, `status` (`'sent'|'booked'|'failed'`), `channel`.
19. **`DentalRole`**: `tenantId`, `roleId`, `name`, `description`, `roleScope` (`'Organisation'|'Branch'|'Custom'`), `branchScope`, `permissions`, `additionalPrivileges`, `isSystemDefault`, `isActive`.
20. **`DentalService`**: `tenantId`, `branchId`, `name`, `code`, `category`, `price`, `costPrice`, `durationMinutes`, `commissionRate`, `description`, `isActive`, `isPopular`, `consumables` (`inventoryItemId`, `itemName`, `quantityPerProcedure`).
21. **`DentalStaff`**: `tenantId`, `branchId`, `name`, `email`, `phone`, `role`, `specialization`, `registrationNo`, `commissionRate`, `baseSalary`, `isActive`, `isOnDuty`.
22. **`DentalSterilizationLog` / `DentalSterilizationCycle`**: `tenantId`, `branchId`, `cycleNumber`, `autoclaveUnit`, `temperatureC`, `pressurePsi`, `durationMinutes`, `chemicalIndicator` (`'pass'|'fail'`), `biologicalSporeTest` (`'pending'|'pass'|'fail'`), `operatorName`, `pouchItems`, `notes`, `loggedAt`.
23. **`DentalStockTransfer`**: `tenantId`, `fromBranchId`, `fromBranchName`, `toBranchId`, `toBranchName`, `items` (`inventoryItemId`, `itemName`, `sku`, `quantity`, `unit`), `status` (`'requested'|'in_transit'|'received'|'cancelled'`), `createdBy`, `notes`, `dispatchedAt`, `receivedAt`.
24. **`DentalTreatmentPlan`** & **`DentalVendor` / `DentalLabVendor`**:
    - `DentalTreatmentPlan`: `tenantId`, `branchId`, `customerId`, `patientName`, `patientPhone`, `doctorName`, `title`, `phase` (`'proposed'|'approved'|'in_progress'|'completed'`), `items` (`toothNumber`, `surfaces`, `procedureName`, `category`, `estimatedFee`, `discount`, `status`, `notes`), `totalEstimated`, `totalDiscount`, `netEstimated`, `convertedInvoiceId`, `notes`.
    - `DentalVendor`: `tenantId`, `branchId`, `name`, `category`, `contactPerson`, `phone`, `email`, `city`, `gstNumber`, `turnaroundDays`, `rating`, `totalOrders`, `pendingPayable`, `specialties`, `isActive`, `notes`.

---

### 10.4 External AI Competitor Benchmarking & Gap Analysis Prompt Block
> **Instructions for External AI Evaluator (ChatGPT / Claude / Gemini):**
> You have been given the complete, as-built technical, clinical, and functional specification of **Tharo Clinic & Dental Practice OS** (as of 27 November 2026). Using every detail documented above, perform a rigorous competitive teardown and gap analysis against the leading global and Indian Dental & Medical Practice Management ERP/CRM platforms (**Practo Ray, CareStack, Dentrix, Curve Hero, Clinicea, MocDoc, Open Dental, and Clove Dental ERP**):
> 1. **Clinical & Operational Moat**: Identify where Tharo Clinic OS already outperforms legacy dental ERPs (e.g., interactive 32/20-tooth 5-surface FDI SVG Odontogram with auto-loading into POS, Penicillin allergy contraindication lock with automatic Clindamycin substitution, BOM consumable auto-deduction per procedure, CSSD autoclave B-class & biological spore compliance registry, SAC 999312 Tally Prime XML & Zoho exporter, native WhatsApp Cloud API + 24h Cost Interceptor + 6-month recall automation, and Pipo AI silent Hinglish clinical voice copilot).
> 2. **Clinical & Practice Management Feature Gaps**: Module by module (`Overview`, `Appointments`, `Patients EMR`, `Imaging Vault`, `Odontogram`, `Treatment Plans`, `Prescriptions`, `POS`, `Billing & Tally`, `Inventory`, `Expenses`, `Staff`, `Payroll`, `Consent Forms`, `TPA Insurance`, `Dental Lab`, `Sterilization`, `Public Booking`), identify features top global/Indian competitors have that can be added or deepened (e.g., 6-point Periodontal Pocket Depth & Bleeding-on-Probing `BOP` charting grid, ABDM / ABHA Indian National Digital Health Mission ID integration, DICOM native window/level contrast & measurement ruler viewer, pediatric growth/vital trends, multi-chair doctor staggering with assistant assignment, lab shade photo attachment & STL scan file link, automated drug-to-drug interaction matrix beyond Penicillin, and family/dependents linked billing ledger).
> 3. **Prioritized Next-Phase Roadmap (P0 / P1 / P2)**: Recommend the highest-impact clinical and business additions with concrete schema, API, and UI integration blueprints matching Tharo Clinic OS's macOS 26 Tahoe architecture.
