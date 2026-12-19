---
trigger: model_decision
description: Toolbar and workspace buttons (FiltersToggleButton, ToolbarPrimaryButton, ToolbarIconButton), concentric h-8 rounded-xl geometry, Filters<->[X] morph, auto-hiding +Add CTA during Create, .tahoe-touch-target coarse expansion, <ListChecks /> row/card action icon standard, and RoleGuard gating.
---

# Buttons and Actions

> **Section:** Controls & Navigation
> **Platforms / Scope:** Universal Tharo OS Core (`SalonToolbarPrimitives.tsx` pattern, `RoleGuard.tsx`, `NotificationDrawer.tsx`)

Concentric `h-8 rounded-xl` toolbar button geometry, `Filters <-> [X]` state morph, auto-hiding Create CTAs, coarse-pointer touch expansion, `<ListChecks />` universal row/card action icon standard, synthetic event guards, and `RoleGuard` privilege wrapping.

---

## 1. Toolbar Button Choreography

- **Concentric `h-8 rounded-xl` Standard:** `FiltersToggleButton`, `ToolbarPrimaryButton`, `ToolbarOverflowMenu` (`...`), `CompactSegmentedLayersButton`, and `.salon-tahoe-search-trigger` all share `h-8` (`32px`) and `rounded-xl` (`12px`) inside `p-2 rounded-2xl` toolbars.
- **`FiltersToggleButton` (`[<Funnel /> Filters]` <-> `[X]`):**
  - Renders `{!filterController.isInlineDocked && <FiltersToggleButton />}` (auto-hides whenever Left Filter Drawer is docked inline).
  - **Closed (Overlay/Mobile):** `h-8 px-3` (compact `px-2.5`) `rounded-xl` with `<Funnel className="w-3.5 h-3.5" />` (never `SlidersHorizontal` or panel icons), `"Filters"` label (hidden when compact), and active numeric filter count (`text-[#0f766e] dark:text-teal-300 tabular-nums`).
  - **Open (`effectiveOpen === true` in overlay/mobile):** Morphs cleanly to icon-only **`w-8 px-0 h-8 rounded-xl`** showing `<X className="w-3.5 h-3.5" />` (`zero` text label, `zero` badge), elevated in `bg-[#eef2f7] dark:bg-white/[0.14] border-slate-300/90 dark:border-white/22`.
- **Hide Primary `+` CTA Strictly During Add/Create:**
  - Across operational modules (excluding Dashboard & POS), hide `ToolbarPrimaryButton` **only while that module's Create/Add form is open** in the Right Inspector. Keep `+` visible when closed or inspecting Edit / Detail / Sub-Action drawers.
- **Iconography & Hit Targets:**
  - Every table row and grid card action trigger MUST use **`<ListChecks className="w-3.5 h-3.5" />`** (never `<Eye />`).
  - Apply `.tahoe-touch-target` on compact buttons (`h-8 w-8`, steppers, header pills) for `>= 44×44px` coarse touch hit expansion without overflowing wrapper `overflow-hidden` clipping.
  - **Synthetic Event Guard:** Bind optional-arg triggers as arrow functions (`onClick={() => openCreate()}`), never `onClick={openCreate}`.
  - **RBAC `RoleGuard` Wrapping:** Wrap financial/destructive CTAs (invoice refunds, payroll approval, record deletions, template WABA clone, wallet adjust, gift card void, stock audit finalize) in server-verified `<RoleGuard>` without changing button classes.

---

## 2. Verified Button Component Specs

- **`ToolbarPrimaryButton` (`bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700`):**
  - `h-8 rounded-xl text-white text-xs font-semibold inline-flex items-center justify-center shadow-2xs transition-colors duration-150 shrink-0 disabled:opacity-50` (`w-8 px-0` icon-only when compact, `px-3` default; `ring-2 ring-teal-500/35` when active).
- **`ToolbarIconButton` (`h-8 w-8 rounded-xl` or `rounded-lg` + `tahoe-touch-target`):**
  - Mandatory `data-tahoe-tooltip={title || label}`; optional `badgeCount > 0` renders `min-w-[15px] h-[15px] px-1 bg-rose-500 text-white text-[9.5px] font-semibold rounded-full tabular-nums`.
- **Two-Step Destructive Morph (`NotificationDrawer` Clear All):**
  - Single header pill (`h-[26px] px-3 rounded-full`) morphs inline to `[ Confirm Clear (rose-600 + Trash2) | Cancel ]` and auto-reverts on outside click, first `Escape`, or `6000ms` timer.

---

## Related Guidelines

- [toolbars.md](./toolbars.md)
- [color-and-dark-mode.md](./color-and-dark-mode.md)
- [filter-drawers.md](./filter-drawers.md)
- [tables-and-lists.md](./tables-and-lists.md)
- [popovers-and-confirmations.md](./popovers-and-confirmations.md)
- [security-auth-and-rbac.md](./security-auth-and-rbac.md)
