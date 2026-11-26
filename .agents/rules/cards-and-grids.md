---
trigger: model_decision
description: Responsive @container card grids across Salon OS views (Clients, Services, Staff, Invoices, Inventory, Expenses, Waitlist, Loyalty, Forms, POS), exact container breakpoints, multi-line wrapped headers, max-h-14 scrollable notes, bottom-pinned card footers (mt-auto pt-2.5 border-t), and <ListChecks /> card action triggers.
---

# Cards and Grids

> **Section:** Content Views, Forms & Domain Modules
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/components/salon/shared/SalonToolbarPrimitives.tsx` (`useSalonDynamicPageSize`), `web/src/components/salon/clients/SalonClientsView.tsx`, `SalonServicesView.tsx`, `SalonStaffView.tsx`, `SalonInvoicesView.tsx`, `SalonInventoryView.tsx`, `SalonExpensesView.tsx`, `SalonWaitlistView.tsx`, `SalonLoyaltyView.tsx`, `SalonFormsView.tsx`, `SalonPOSView.tsx`

Container-query responsive card grid densities across Salon OS, equal-height card anatomy, bounded scrollable descriptions, and bottom-pinned metadata/action footers.

---

## Best practices

- **`@container` Breakpoint-Driven Grid Columns (Never Viewport-Only):**
  - Always size card grids relative to the center pane's `@container` width so opening the Left Filter Drawer (`252px`) and Right Split Inspector (`312–372px`) automatically reduces column count smoothly without crushing cards:
    - **3-Column Operational Grids (`Waitlist`, `Invoices`, `Expenses`, `Loyalty`):** `grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 gap-3.5 p-3.5 sm:p-4`
    - **4-Column Dense Catalog Grids (`Services`, `Staff`, `Inventory`, `Loyalty Passes`):**
      - Services: `grid-cols-1 @[580px]:grid-cols-2 @[880px]:grid-cols-3 @[1180px]:grid-cols-4 gap-4`
      - Staff: `grid-cols-1 @[540px]:grid-cols-2 @[860px]:grid-cols-3 @[1180px]:grid-cols-4 gap-3.5`
      - Inventory: `grid-cols-1 @[540px]:grid-cols-2 @[840px]:grid-cols-3 @[1140px]:grid-cols-4 gap-3.5`
    - **CRM / Form / POS Grids:** Clients `grid-cols-1 @[560px]:grid-cols-2 @[900px]:grid-cols-3 gap-3`; Forms `grid-cols-1 @[680px]:grid-cols-2 gap-3`; POS Catalog `grid-cols-1 @[480px]:grid-cols-2 @[780px]:grid-cols-3 gap-3`.
- **Dynamic Grid Page Size (`useSalonDynamicPageSize`):** Computes `cols` (`1–4` matching `maxGridCols`) x `rows` (`Math.max(2, Math.min(6, Math.floor(availableHeight / gridCardHeight)))`, default `gridCardHeight = 190`).
- **Equal Card Height & Bottom-Pinned Footers (`mt-auto pt-2.5 border-t`):**
  - Cards use `flex flex-col justify-between h-full rounded-2xl p-4 bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/[0.08] shadow-2xs` with bottom-pinned price/telemetry and `<ListChecks className="w-3.5 h-3.5" />` Action button aligned horizontally across every card in a row.
- **Zero-Truncation Titles + Bounded `max-h-14` Scrollable Notes:**
  - Wrap card headings and labels cleanly (`whitespace-normal break-words leading-snug`); bound verbose descriptions/chemical notes inside `max-h-14 overflow-y-auto overscroll-contain scrollbar-none`.

---

## Canonical grid card structure

```tsx
<div
  onClick={() => onInspectItem(item)}
  className="h-full flex flex-col justify-between rounded-2xl p-4 bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/[0.08] hover:border-teal-600/35 dark:hover:border-teal-400/30 shadow-2xs transition-colors cursor-pointer"
>
  <div className="space-y-1.5 min-w-0">
    <div className="flex items-start justify-between gap-2">
      <h3 className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-slate-100 whitespace-normal break-words leading-snug">
        {item.name}
      </h3>
      <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
        {item.category}
      </span>
    </div>

    {item.description && (
      <div className="max-h-14 overflow-y-auto overscroll-contain scrollbar-none text-[11px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug">
        {item.description}
      </div>
    )}
  </div>

  <div className="mt-auto pt-2.5 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2">
    <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white tabular-nums">
      ₹{item.price.toLocaleString('en-IN')}
    </span>
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onInspectItem(item);
      }}
      data-tahoe-tooltip="Inspect & Actions"
      className="h-7 px-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-700 dark:bg-white/[0.06] dark:hover:bg-teal-500/15 dark:text-slate-200 dark:hover:text-teal-300 border border-slate-200/70 dark:border-white/[0.08] text-[11px] font-semibold transition-colors shrink-0"
    >
      <ListChecks className="w-3.5 h-3.5 shrink-0" />
      <span>Action</span>
    </button>
  </div>
</div>
```

---

## Related guidelines

- [tables-and-lists.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/tables-and-lists.md)
- [typography-and-copy.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/typography-and-copy.md)
- [buttons-and-actions.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/buttons-and-actions.md)
- [layout-and-spacing.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/layout-and-spacing.md)
