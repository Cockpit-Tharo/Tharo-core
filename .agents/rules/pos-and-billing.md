---
trigger: model_decision
description: Universal split-register Point of Sale & Tax-Invoice Ledger—unified lg: 12-col breakpoint parity, zero .tahoe-touch-target clipping, full catalog tax/HSN propagation, coupon re-validation, Gift Card pre-tender deduction, 4/5-way split pay & Net Payable, CGST+SGST+IGST Tax Invoice & CSV safety, Cash Shift Z-Report drawer, and live /pay portal.
---

# POS and Billing

> **Section:** Content Views, Billing & Portals
> **Platforms / Scope:** Universal Tharo OS Core (`SalonPOSView.tsx`, `SalonInvoicesView.tsx`, `SalonTaxInvoiceDocument.tsx`, `SalonCashShiftDrawerContent.tsx`, public `/pay/[vertical]/[id]`)

Unified split-register Point of Sale (`POS`), tax-compliant Invoice Ledger, multi-tender settlement, pre-tender Gift Card redemption, Promo Coupons, Z-Report Cash Shift reconciliation, and public self-pay portal standards.

---

## 1. Split-Register POS & Breakpoint Parity

- **Unified Responsive Split Grid (`lg:grid-cols-12`, `1024px`):**
  - Top collapsible `<KpiStrip visible={showKpiWidgets}>` (`4` cards) spans full width above a 2-column register (`grid-cols-1 lg:grid-cols-12 gap-3 xl:gap-4`), keeping `@container` thresholds, `lg:hidden` mobile `Catalog | Cart & Billing` segmented toggle, and `< 1024px` table/card parity completely synchronized (never mix `@[820px]` with `lg:`—eliminates clipped tablet cart columns).
  - Never wrap `.tahoe-touch-target` buttons in tight `overflow-hidden` boxes that clip coarse tap targets.
- **Left 7 Columns (Catalog Grid / Table):**
  - Pill-left/Search-right ordering: leading `SegmentedControl` (`All | Services | Retail | Packages`, `equalWidth={false}`) sits left of `ToolbarSearch` (`.salon-tahoe-search-well`), adapting via `isToolbarCompact` / `isSearchCompact`.
  - Renders `hidden lg:block` table or responsive `@container` catalog cards (`< 1024px` uses mobile card parity).
- **Right 5 Columns (Cart / Checkout & Inspectors):**
  - Renders unified Tahoe Liquid Glass across POS checkout & receipt inspectors (do NOT depend on deprecated non-glass `surface="default"` overrides).
  - Avoid render-phase `setState` on split keys—compute/sync split allocations strictly in handlers or `useEffect`.

---

## 2. Tax, Discount, Gift Card & Split-Tender Rules

1. **Full Tax Metadata Propagation (`gstRate`, `taxInclusive`, `hsnSac`):**
   - Adding catalog `[Service/Item]`, retail products, packages, or loading multi-line appointments into Cart or `"New POS Bill"` MUST propagate each item's `taxRate`/`gstRate`, `taxInclusive` flag (across ALL item types—services, packages, products), and `hsnSac` code. Never fall back silently to hardcoded exclusive 18%.
2. **Dynamic Promo Coupon Re-Validation:** Whenever cart lines are added, removed, or quantity-edited, automatically re-validate any applied promo coupon against minimum spend and eligible item scope (clearing or adjusting smoothly if no longer valid).
3. **Gift Card Deduction -> Net Payable -> Split Tender Validation:**
   - Validate and subtract applied Gift Card amount **before** remaining tender inputs: `netPayable = max(0, totalAmount - effectiveGiftCardAmount)`.
   - Display distinct `Gift Card (-₹...)` and `IGST` (when inter-state `> 0`) lines in Cart summary, POS Checkout CTA (**`"Collect Net Payable"`**), Invoice Detail, and `TaxInvoiceDocument`.
   - Support 5 payment modes (`upi | cash | card | wallet | split`), exposing full **4-way Split Tender inputs (`cash`, `upi`, `card`, `wallet`)** plus Wallet balance guard inside POS Checkout, Invoice Detail `Mark Paid`, New POS Bill, and Package Sale drawers (`Math.abs(splitSum - netPayable) <= 1.00` on mark-paid / `<= 0.50` on create).
4. **Checkout Completion & Locks:** Supports `Collect Now` vs `Send Online Payment Link`; applies loading lock + feedback toast on WhatsApp receipt dispatch; `Mark Paid` uses per-row busy lock and passes validated `splitDetails`.

---

## 3. Invoices Ledger, Tax Document, Z-Report & Public Self-Pay

- **Filter Drawer Order (`#1`–`#4`):** `Date & FY` (Open) -> `Status` -> `Payment Mode` -> `Sort` (Open).
- **Accurate Invoice KPIs & Breakouts:** Strictly exclude `draft` and `refunded` bills from settled revenue, collected tax, and average-ticket KPIs. Compute `gstTotal = cgstAmount + sgstAmount + igstAmount` (never display `"Exempt"` when `igstAmount > 0`) and report split tenders accurately by channel instead of lumping under `Other`.
- **Table Cleanliness, Print & CSV Safety:**
  - Omit redundant `WhatsApp` table columns (housed inside Right Invoice Inspector). Wrap Refund in `<RoleGuard>` with mandatory reason confirmation.
  - `TaxInvoiceDocument`: computes `taxableValue = total - tax` cleanly on tax-inclusive items so `Taxable + CGST + SGST + IGST === Total`, prints per-item `hsnSac`, labels `IGST` vs dynamic `CGST/SGST`, and HTML-escapes all interpolated fields (`escapeHtml`).
  - Invoice/Expense/Payroll CSV exports must pass every cell through `escapeCsvCell` (neutralizing leading `= + - @ \t \r`).
- **Cash Register & Z-Report Drawer (`CashShiftDrawer`):** Wired to `/cash-shifts`, `/open`, `/close`; consumes authoritative server `liveSummary` (`Cash Invoice Sales Net`, `Gift Card Cash`, `Petty Cash`, `Cash Refunds`, `Expected Cash`), currency denomination inputs (`500..10 + coins`), variance display, and 2-step close confirm.
- **Public Invoice Self-Pay (`/pay/[vertical]/[id]`):** Renders tax invoice document alongside live UPI QR (`136px` + `upi://` intent) and server-verified gateway checkout (`/checkout` -> `/verify`; no `/capture` stub fallback).

---

## Related Guidelines

- [business-logic-and-calculation-engine.md](./business-logic-and-calculation-engine.md)
- [add-edit-view-drawers.md](./add-edit-view-drawers.md)
- [tables-and-lists.md](./tables-and-lists.md)
- [inspector-drawers.md](./inspector-drawers.md)
- [security-auth-and-rbac.md](./security-auth-and-rbac.md)
