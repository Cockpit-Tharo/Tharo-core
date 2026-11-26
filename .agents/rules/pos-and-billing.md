---
trigger: model_decision
description: Point of Sale split register (SalonPOSView.tsx) and Invoices & GST ledger (SalonInvoicesView.tsx), POS surface="default" inspector exemption, pill-left All/Services/Retail before Search ordering, multi-tender checkout & 18% GST calculation, Invoices zero WhatsApp table column, and Date & FY filtering.
---

# POS and Billing

> **Section:** Content Views, Forms & Domain Modules
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/components/salon/pos/SalonPOSView.tsx`, `web/src/components/salon/invoices/SalonInvoicesView.tsx`, `web/src/components/salon/shared/SalonSplitInspector.tsx`, `web/src/components/salon/shared/SalonToolbarPrimitives.tsx`

Point of Sale (POS) split Catalog + Checkout Cart architecture (`SalonPOSView`) and GST Invoice Ledger + Right Invoice Inspector standards (`SalonInvoicesView`).

---

## Best practices

- **POS & Checkout Register Split Architecture (`SalonPOSView.tsx`):**
  - Top collapsible `<SalonKpiStrip visible={showKpiWidgets}>` (`Sellable Catalog`, `Active Cart`, `Staff On Duty`, `GST & Discount`) sits full-width above the 2-column register (`grid-cols-1 @[820px]:grid-cols-12 gap-4`).
  - **Left 7 Columns (`@[820px]:col-span-7` Catalog):**
    - Follows **"Pills on Left, Search on Right"**: Leading `SalonSegmentedControl` (`All | Services | Retail`, `equalWidth={false}`) sits strictly left of `SalonToolbarSearch` (`.salon-tahoe-search-well`), wired to `isPosToolbarCompact` / `isPosSearchCompact` via `useAdaptiveWorkspaceLayout`.
    - Renders responsive `@container` catalog grid (`grid-cols-1 @[480px]:grid-cols-2 @[780px]:grid-cols-3 gap-3`).
  - **Right 5 Columns (Cart / Checkout) & `surface="default"` Exemption (`line 1354`):**
    - POS Register Cart & Receipt/UPI `SalonSplitInspector` (`size="standard"`) retain **`surface="default"`** (`bg-white/95 dark:bg-[#14151a]/95`, `0.16s` transition) rather than `surface="slate"` for crisp financial receipt readability.
    - Mobile (`< 820px`) renders `SalonSegmentedControl` (`Catalog | Cart`) + sticky bottom checkout pill (`totalCartQuantity` + `₹ totalAmount`).
- **Multi-Tender Settlement & `18%` GST Tax Calculation:**
  - Supports inline stylist assignment per line item (commission attribution), percentage or flat `₹` discount modes, `tabular-nums` CGST (`9%`) + SGST (`9%`) breakdown, and 5 payment modes (`UPI`, `Cash`, `Card`, `Split`, `Wallet`).

---

## Invoices & GST ledger (`SalonInvoicesView.tsx`)

- **Standardized Filter Drawer Order (`#1`–`#4`):**
  - `Date & Financial Year` (`#1`, open) -> `Status` (`#2`) -> `Payment Mode` (`#3`) -> `Sort` (`#4`, open).
- **Mandatory Table Columns & Omission of `WhatsApp` Column:**
  - Centered `<th>` headers (`Invoice`, `Client & Visit`, `Items & Stylist`, `Amount & GST`, `Payment`, `Status`, `Action`), `1px` row & column hairlines (`border-collapse`), and `@container` `Column Name: Value` merging when narrow.
  - **Zero `WhatsApp` Table Column:** Never add a `WhatsApp` button column in the Invoices desktop table; WhatsApp receipt sending, thermal printing, PDF export, and itemized inspection live inside the Right Invoice Inspector (`SalonSplitInspector` with `surface="slate"`), opened via the row `<ListChecks className="w-3.5 h-3.5" />` `Action` button (and `New Bill` drawer hides `+ New Bill` only while `!isNewBillOpen`).

---

## Related guidelines

- [tables-and-lists.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/tables-and-lists.md)
- [inspector-drawers.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/inspector-drawers.md)
- [search-fields.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/search-fields.md)
- [popovers-and-confirmations.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/popovers-and-confirmations.md)
