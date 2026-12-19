---
trigger: model_decision
description: High-density workspace tables (hidden lg:block) paired with mobile/iPad <1024px card stacks, universal table[data-tahoe-grid-table="true"] 1px hairline CSS, Tahoe row hover elevation & whole-row selection perimeter, Title Case centered headers, @container Column: Value merging, <ListChecks /> actions, and 4..28 dynamic row pagination.
---

# Tables and Lists

> **Section:** Content Views & Data Grids
> **Platforms / Scope:** Universal Tharo OS Core (`globals.css`, `SalonToolbarPrimitives.tsx`, all operational list views)

High-density desktop data table architecture (`hidden lg:block`), `< 1024px` mobile/iPad card-list parity, `1px` row/column hairline grids, row hover elevation & whole-row selection perimeters, `@container` zero-data-loss merging, `<ListChecks />` row actions, and dynamic `4..28` row viewport fitting.

---

## 1. Universal Table CSS, Borders & Selection (`globals.css:843-874, 1501-1668, 2048-2068`)

- **Universal Grid Table Selector:** Apply **`data-tahoe-grid-table="true"`** on new OS workspace `<table>` elements (or target the active `#<vertical>-os-workspace`) wrapped inside `.salon-tahoe-table-shell` (`blur(18px)` desktop; stripped to matte `0.94` `< 1024px` / coarse pointers; sticky `thead` uses opaque tint). Exclude `.no-grid-lines` and print tables.
- **`1px` Structural Hairlines (`border-collapse: collapse`):**
  - Bottom `1px` border: `rgba(226,232,240,0.84)` light / `rgba(255,255,255,0.085)` dark.
  - Right `1px` border (`:not(:last-child)`): `rgba(226,232,240,0.78)` light / `rgba(255,255,255,0.075)` dark.
- **Fine-Pointer Row Hover & Whole-Row Selection Perimeter:**
  - Desktop hover (`@media (hover: hover) and (pointer: fine)` on `tbody > tr:not(.salon-no-hover-table)`): subtly elevates hovered row surface + hairline shadow without shifting layout.
  - Selected rows (`.salon-row-selected` / `[data-salon-selected="true"]` -> adopt `[data-selected="true"]`): render a crisp 1px perimeter border (`rgba(9,9,11,0.5)` light / `rgba(255,255,255,0.54)` dark) with directional top/bottom edge shadow contrast on adjacent rows.

---

## 2. Alignment, `@container` Merging & Mobile Card Parity

1. **Table Header (`<th>`) Standard:** Always centered horizontally and vertically (`text-center align-middle whitespace-nowrap text-[11px] font-semibold tracking-normal`; sortable header buttons use `mx-auto`). Never uppercase `<th>` labels.
2. **Table Cell (`<td>`) Standard (`align-middle`):**
   - Primary descriptive column (`Name`, `Record Title`, `Catalog Item`, `Document`, `Package`) uses **`text-left align-middle`** with `whitespace-normal break-words leading-snug`.
   - Secondary columns (dates/times, `[Staff/Agent]`, roles, categories, counts, `tabular-nums` money/metrics, status badges, `inline-flex flex-nowrap justify-center gap-1` actions) use **`text-center align-middle`**.
3. **Zero-Data-Loss `@container` Merging (`Column Name: Value`):**
   - Never force horizontal table scrolling inside `overflow-x-hidden` split panes.
   - As `hidden @[...px]:table-cell` hides secondary columns when side drawers dock, render **100%** of hidden values inside the primary column cell prefixed cleanly with **`Column Name: Value`** (`@[...px]:hidden`).
4. **Desktop Table vs. `< 1024px` Mobile/Tablet Card Parity:**
   - Wrap desktop `<table>` elements in `hidden lg:block` so phones and portrait iPads (`< 1024px`) switch automatically to `SALON_MOBILE_CARD_GRID_CLASS` (`lg:hidden grid grid-cols-1 min-[500px]:grid-cols-2 gap-2`, `4..14` items) instead of cramping multi-column HTML tables.
5. **Action Iconography & Omitted Table Clutter:**
   - Row Action buttons MUST use `<ListChecks className="w-3.5 h-3.5" />` (never `<Eye />`).
   - Keep secondary quick-actions (WhatsApp dispatch chips, commission share readouts, inline `- / +` stock steppers) inside the Right Split Inspector rather than bloating main table cells.
6. **Viewport-Fitted Page Size (`useDynamicPageSize`):** Desktop tables dynamically fit **`4` to `28` rows** (`[4..28]`), never altering row count when the Right Inspector opens/closes (see [pagination-and-steppers.md](./pagination-and-steppers.md)).

> **Current Code Note (Salon Canonical Table/Sub-Page Map):** Includes `Clients CRM`, `Schedule Table`, `Service Menu`, `Staff` (`Roster`, `Attendance`), `Payroll` (Staff/Period, Base/Gross, Service & Retail Comm., `@[1040px]` Attendance & OT, `@[880px]` Statutory & LOP, Net Payable, Status, Actions), `POS Catalog`, `Invoices & GST`, `Inventory` (`Catalog`, `Orders`, `Usage`, `Audit`), `Expenses`, `Waitlist`, `Loyalty` (`Members`, `Active Passes`, `Package Templates`, `Promo Coupons`, `Gift Cards`), and `Forms` (`Submissions`, `Templates`, `Allergies`). Legacy `Staff — Commissions` tab was promoted to the dedicated `Payroll` module.

---

## Related Guidelines

- [typography-and-copy.md](./typography-and-copy.md)
- [buttons-and-actions.md](./buttons-and-actions.md)
- [toolbars.md](./toolbars.md)
- [cards-and-grids.md](./cards-and-grids.md)
- [pagination-and-steppers.md](./pagination-and-steppers.md)
- [inspector-drawers.md](./inspector-drawers.md)
