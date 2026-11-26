---
trigger: model_decision
description: Toolbar and workspace buttons (SalonFiltersToggleButton, SalonToolbarPrimaryButton, SalonToolbarIconButton in SalonToolbarPrimitives.tsx), concentric rounded-xl geometry, [ <Funnel /> Filters ] vs open overlay [ X ] morph, auto-hiding primary +Add CTA during Add/Create drawer open, synthetic event guards, and <ListChecks /> row/card action icon standard.
---

# Buttons and Actions

> **Section:** Controls & Navigation
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/components/salon/shared/SalonToolbarPrimitives.tsx`, `web/src/components/notifications/NotificationDrawer.tsx`, `web/src/components/salon/*`

Exact component specs, concentric `h-8 rounded-xl` geometry, state choreography, `<ListChecks />` iconography, synthetic event guards, and two-step destructive confirms.

---

## Best practices

- **Concentric `h-8 rounded-xl` Toolbar Button Geometry:**
  - `SalonFiltersToggleButton`, `SalonToolbarPrimaryButton`, `SalonToolbarOverflowMenu` (`...`), `CompactSegmentedLayersButton`, and `.salon-tahoe-search-trigger` all share `h-8` (`32px`) and `rounded-xl` (`12px` radius) inside `p-2 rounded-2xl` toolbars.
- **`SalonFiltersToggleButton` States (`[ <Funnel /> Filters ]` vs. `[ X ]`):**
  - Views render `{!filterController.isInlineDocked && <SalonFiltersToggleButton ... />}` so the toolbar button hides whenever the Left Filter Drawer is docked inline (`mode === 'docked' && isDockedOpen`).
  - **Closed (Floating Overlay / Mobile Mode):** `h-8 px-3` (compact `px-2.5`) `rounded-xl` with `<Funnel className="w-3.5 h-3.5" />`, `"Filters"` label (hidden when compact), and active numeric count in `text-[11px] font-semibold text-[#0f766e] dark:text-teal-300 tabular-nums` (`never` `PanelLeftOpen`, `PanelLeftClose`, or `SlidersHorizontal`).
  - **Open (`effectiveOpen === true` in `overlay` / `mobile`):** Morphs to icon-only **`w-8 px-0 h-8 rounded-xl`** showing `<X className="w-3.5 h-3.5" />` (`zero` text label, `zero` count badge), elevated in `bg-[#eef2f7] dark:bg-white/[0.14] border-slate-300/90 dark:border-white/22`.
- **Hide Primary `+` Trigger Strictly During Add / Create (`SalonToolbarPrimaryButton`):**
  - Across operational views (Clients, Services, Staff, Invoices, Expenses, Waitlist, Forms, Inventory, Schedule — excluding Dashboards and POS), hide `SalonToolbarPrimaryButton` (`+ Add Client`, `+ Add Service`, `+ New Appointment`, `+ New Bill`, `+ Log Expense`, `+ Add to Waitlist`, `+ Add Product`, `+ New Template`) **only when that module's Add/Create drawer is open** (e.g., `{!(panelMode === 'form' && !editingClient)}`, `{!isNewBillOpen}`, `{activeSidePanel !== 'booking'}`).
  - Keep `+` visible when drawers are closed OR displaying Edit / Details / Sub-Action inspector views.
- **Synthetic Event Guard on Action Triggers:** Always pass arrow closures (`onClick={() => handleOpenBooking()}` / `onClick={() => openNewForm()}`), never bare handler references (`onClick={handleOpenBooking}`), when the function takes optional parameters.
- **Mandatory `<ListChecks />` Iconography on Row & Card Action Triggers:** Use `<ListChecks className="w-3.5 h-3.5" />` (never `<Eye />`) on main-area table row and grid card inspector action triggers.

---

## Exact component specifications (`SalonToolbarPrimitives.tsx`)

### 1. `SalonToolbarPrimaryButton` (`lines 993–1034`)

```tsx
className={`h-8 ${
  isCompact && icon ? 'w-8 px-0' : isCompact ? 'min-w-[32px] px-2.5' : 'px-3'
} rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center shadow-2xs transition-colors duration-150 cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${
  isActive ? 'ring-2 ring-teal-500/35 ring-offset-1 dark:ring-offset-[#0f172a]' : ''
} ${className}`}
```

### 2. `SalonToolbarIconButton` (`lines 608–642`)

- `relative h-8 w-8 rounded-lg inline-flex items-center justify-center` with mobile hit-area expansion (`after:content-[''] after:absolute after:-inset-1.5 md:after:hidden`) and mandatory `data-tahoe-tooltip={title || label}`.
- Optional `badgeCount > 0` renders a `min-w-[15px] h-[15px] px-1 bg-rose-500 text-white text-[9.5px] font-semibold rounded-full tabular-nums` counter on the top-right corner of the icon.

### 3. Two-step destructive confirmation morph (`NotificationDrawer.tsx` lines 648–704)

- Header `[Clear All]` capsule (`h-[26px] px-3 rounded-full text-[11.5px] font-medium`) replaces itself inline with `[ Confirm Clear (rose-600 hover:rose-700 + Trash2) | Cancel (neutral pillGlass) ]`, automatically reverting after `6000ms` or outside pointer click / first `Escape`.

---

## Related guidelines

- [toolbars.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/toolbars.md)
- [filter-drawers.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/filter-drawers.md)
- [inspector-drawers.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/inspector-drawers.md)
- [tables-and-lists.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/tables-and-lists.md)
- [popovers-and-confirmations.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/popovers-and-confirmations.md)
