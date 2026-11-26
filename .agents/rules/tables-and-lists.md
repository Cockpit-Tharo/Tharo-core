---
trigger: model_decision
description: Data tables and lists across all Salon OS views (Clients, Services, Staff, Invoices, Inventory, Expenses, Waitlist, Loyalty, Forms, Schedule Table), 1px hairline grid CSS from globals.css, header and cell alignment rules, zero-data-loss @container labeled column merging, omitted redundant columns, <ListChecks /> actions, and useSalonDynamicPageSize.
---

# Tables and Lists

> **Section:** Content Views, Forms & Domain Modules
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/app/globals.css` (lines 888–909), `web/src/components/salon/shared/SalonToolbarPrimitives.tsx` (`useSalonDynamicPageSize`, `paginateSalonItems`, `SalonListPagination`), and all Salon list views (`SalonClientsView.tsx`, `SalonServicesView.tsx`, `SalonStaffView.tsx`, `SalonInvoicesView.tsx`, `SalonInventoryView.tsx`, `SalonExpensesView.tsx`, `SalonWaitlistView.tsx`, `SalonLoyaltyView.tsx`, `SalonFormsView.tsx`, `SalonScheduleView.tsx`)

High-density data table architecture, global `1px` row & column hairline grid, strict `<th>` / `<td>` alignment discipline, zero-data-loss `@container` labeled column merging, omitted redundant columns, and dynamic viewport-fitted pagination.

---

## Best practices

- **Scoped `1px` Table Row & Column Hairline Grid (`globals.css` lines 889–909):**
  - Tables inside `#salon-os-workspace`, `#dental-os-workspace`, or `.dental-os-root` (excluding `.no-grid-lines` and `.dental-print-table`) automatically inherit crisp `1px` structural hairlines via `border-collapse: collapse`:
    ```css
    :is(#dental-os-workspace, .dental-os-root, #salon-os-workspace) table:not(.no-grid-lines):not(.dental-print-table) {
      border-collapse: collapse;
    }
    :is(#dental-os-workspace, .dental-os-root, #salon-os-workspace) table:not(.no-grid-lines):not(.dental-print-table) :is(th, td) {
      border-bottom: 1px solid rgba(226, 232, 240, 0.84);
      vertical-align: middle;
      overflow-wrap: break-word;
    }
    :is(#dental-os-workspace, .dental-os-root, #salon-os-workspace) table:not(.no-grid-lines):not(.dental-print-table) :is(th:not(:last-child), td:not(:last-child)) {
      border-right: 1px solid rgba(226, 232, 240, 0.78);
    }
    .dark :is(#dental-os-workspace, .dental-os-root, #salon-os-workspace) table:not(.no-grid-lines):not(.dental-print-table) :is(th, td) {
      border-bottom: 1px solid rgba(255, 255, 255, 0.085);
    }
    .dark :is(#dental-os-workspace, .dental-os-root, #salon-os-workspace) table:not(.no-grid-lines):not(.dental-print-table) :is(th:not(:last-child), td:not(:last-child)) {
      border-right: 1px solid rgba(255, 255, 255, 0.075);
    }
    ```
- **Mandatory Header (`<th>`) & Cell (`<td>`) Alignment Standard:**
  1. **All Table Headers (`<th>`):** Must be centered horizontally and vertically (`text-center align-middle whitespace-nowrap text-[11px] font-semibold tracking-normal`, sortable `<button>` wrappers use `mx-auto`). Never uppercase table headers.
  2. **All Table Body Cells (`<td>`):** Must lock vertically (`align-middle`):
     - **Primary Descriptive Multi-Line Columns** (`Client`, `Treatment`, `Product & Brand`, `Expense & Ref`, `Template Title`, `Package`, `Item & Category`) use **`text-left align-middle`** with `whitespace-normal break-words leading-snug`.
     - **All Secondary Columns** (dates/times, stylists, roles, categories, durations, stock counts, `tabular-nums` prices/amounts, status pills, single-row `inline-flex flex-nowrap justify-center gap-1` action groups) use **`text-center align-middle`**.
- **Zero-Data-Loss `@container` Labeled Column Merging (`Column Name: Value`):**
  - Never use horizontal table scrolling or clip columns off-screen inside `overflow-x-hidden` containers.
  - When drawers narrow the `@container` center canvas and hide secondary columns (`hidden @[...px]:table-cell`), merge **100%** of collapsed column values cleanly into the primary visible cell prefixed with **`Column Name: Value`** (`@[...px]:hidden`, e.g., `Phone:`, `Segment:`, `Stylist:`, `Last Visit:`, `Category:`, `Duration:`, `Role:`, `Commission:`, `Items:`, `Payment:`).

---

## Omitted redundant table columns & `<ListChecks />` actions

- **Mandatory `<ListChecks />` Row Action Iconography:** Every main-area table row Action button uses `<ListChecks className="w-3.5 h-3.5" />` (never `<Eye />`).
- **Omitted Redundant Main-Table Controls (Housed in Right Split Inspector):**
  - **`SalonInvoicesView.tsx`:** No standalone `WhatsApp` column inside the desktop table (WhatsApp receipt sharing & inspection live in the Right Invoice Inspector and grid cards).
  - **`SalonServicesView.tsx`:** No `Stylist Share` commission column inside the Service Menu table (housed inside the Treatment Inspector & Payroll views).
  - **`SalonInventoryView.tsx`:** No inline `-` / `+` stock stepper buttons inside the `Stock` table cell (adjustments live cleanly inside `InventoryPanelContainer` / Quick Stock Adjust).

---

## Dynamic viewport-fitted page size (`useSalonDynamicPageSize`)

Defined in `SalonToolbarPrimitives.tsx` lines 1036–1127 (`SALON_LIST_PAGE_SIZE = 15`):

- Observes `#tharo-bento-viewport` (`ResizeObserver`), subtracting docked left rail (`266px`), docked right inspector (`min(420, round(width * 0.42))`), KPI height (`98px`), and toolbar height (`availableWidth < 580 ? 88 : 48`).
- **Table Row Capacity:** Clamps dynamically between `4` and `18` rows (`Math.max(4, Math.min(18, Math.floor(availableHeight / tableRowHeight)))`, default `tableRowHeight = 60`).
- **Inline Toolbar Pagination:** Pairs with `<SalonListPagination />` (`1–N of M < >`) inside `SalonToolbarBar` (see [pagination-and-steppers.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/pagination-and-steppers.md)).

---

## Complete verified `@container` table column breakpoint matrix across all views & sub-pages

Every table cell uses `@[960px]:px-4` (or `@[960px]:px-3` on high-column tables, `@[700px]:px-3.5` on POS) and progressively reveals secondary columns at these exact `@container` widths while merging hidden columns into the primary cell as `Column Name: Value` (`@[...px]:hidden`):

| Module & Sub-Page | Always-Visible Columns (`Base < 500px`) | Progressive `@container` Column Reveal Thresholds (`hidden @[...px]:table-cell`) |
| :--- | :--- | :--- |
| **Clients CRM (`SalonClientsView`)** | `Client` (Left), `Visits & Spend` (Center), `Actions` (Center) | `@[640px]`: `Segment`<br>`@[720px]`: `Phone`<br>`@[800px]`: `Loyalty / Wallet`<br>`@[880px]`: `Preferred Stylist` |
| **Schedule Table View (`SalonScheduleView`)** | `Client` (Left), `Date & Time` (Center), `Actions` (Center) | `@[560px]`: `Status`<br>`@[640px]`: `Service`<br>`@[720px]`: `Price`<br>`@[800px]`: `Stylist` |
| **Service Menu (`SalonServicesView`)** | `Treatment` (Left), `Price` (Center), `Actions` (Center) | `@[620px]`: `Category`<br>`@[720px]`: `Duration` |
| **Staff — Sub-Page 1: `Roster` (`SalonStaffView`)** | `Stylist` (Left), `Status` (Center), `Actions` (Center) | `@[620px]`: `Role & Specialties`<br>`@[720px]`: `Commission`<br>`@[840px]`: `Assigned Chair`<br>`@[920px]`: `Shift Timing` |
| **Staff — Sub-Page 2: `Attendance` (`SalonStaffView`)** | `Stylist / Staff` (Left), `Status` (Center), `Quick Action` (Center) | `@[580px]`: `Check-In`<br>`@[720px]`: `Role`<br>`@[840px]`: `Check-Out`<br>`@[940px]`: `Logged Hours` |
| **Staff — Sub-Page 3: `Commissions` (`SalonStaffView`)** | `Stylist` (Left), `Service Sales` (Center), `Net Payout` (Center) | `@[620px]`: `Commission Earned`<br>`@[720px]`: `Commission %`<br>`@[820px]`: `Services`<br>`@[920px]`: `Station`<br>`@[980px]`: `Base Salary` |
| **POS Catalog Table (`SalonPOSView`)** | `Item & Category` (Left), `Price` (Center), `Cart` (Center) | `@[500px]`: `Details` (Duration / Stock badge) |
| **Invoices & GST Ledger (`SalonInvoicesView`)** | `Invoice` (Left), `Client` (Center), `Amount` (Center), `Actions` (Center) | `@[640px]`: `Payment`<br>`@[760px]`: `Items`<br>`@[840px]`: `Status` |
| **Inventory & Stock (`SalonInventoryView`)** | Checkbox (`w-8`), `Product & Brand` (Left), `Stock Level` (Center), `Price / Cost` (Center), `Actions` (Center) | `@[640px]`: `Channel` (`Retail` / `Backbar`)<br>`@[780px]`: `SKU / Unit` |
| **Operating Expenses (`SalonExpensesView`)** | `Expense & Ref` (Left), `Amount` (Center), `Actions` (Center) | `@[580px]`: `Status`<br>`@[660px]`: `Category`<br>`@[760px]`: `Vendor`<br>`@[840px]`: `Date`<br>`@[920px]`: `Payment` |
| **Walk-In Waitlist (`SalonWaitlistView`)** | `Client` (Left), `Date & Slot` (Center), `Actions` (Center) | `@[540px]`: `Status`<br>`@[640px]`: `Requested Service & Stylist`<br>`@[920px]`: `Notes` |
| **Loyalty — Sub-Page 1: `Members` (`SalonLoyaltyView`)** | `Client Member` (Left), `Membership Tier` (Center), `Loyalty Points` (Center), `Actions` (Center) | `@[680px]`: `Prepaid Wallet`<br>`@[820px]`: `Visits / Spent` |
| **Loyalty — Sub-Page 2: `Package Templates` (`SalonLoyaltyView`)** | `Package` (Left), `Fee` (Center), `Actions` (Center) | `@[640px]`: `Category`<br>`@[760px]`: `Sessions`<br>`@[860px]`: `Validity` |
| **Loyalty — Sub-Page 3: `Active Passes` (`SalonLoyaltyView`)** | `Client` (Left), `Enrolled Package` (Center), `Sessions Remaining` (Center), `Action` (Center) | `@[680px]`: `Status`<br>`@[820px]`: `Expiry Date` |
| **Forms — Sub-Page 1: `Submissions` (`SalonFormsView`)** | `Client` (Left), `Form & Category` (Center), `Status` (Center), `Actions` (Center) | `@[680px]`: `Allergies`<br>`@[760px]`: `Stylist`<br>`@[880px]`: `Time` |
| **Forms — Sub-Page 2: `Templates` (`SalonFormsView`)** | `Template Title` (Left), `Signed` (Center), `Actions` (Center) | `@[620px]`: `Category`<br>`@[740px]`: `Duration`<br>`@[840px]`: `Patch Test` |
| **Forms — Sub-Page 3: `Allergies` (`SalonFormsView`)** | `Client` (Left), `Allergy / Sensitivity Alert` (Center), `Actions` (Center) | `@[640px]`: `Source Form`<br>`@[760px]`: `Recorded Date` |

---

## Related guidelines

- [typography-and-copy.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/typography-and-copy.md)
- [buttons-and-actions.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/buttons-and-actions.md)
- [toolbars.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/toolbars.md)
- [cards-and-grids.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/cards-and-grids.md)
- [inspector-drawers.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/inspector-drawers.md)
