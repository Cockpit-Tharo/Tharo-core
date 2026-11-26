---
trigger: model_decision
description: Adaptive left filter drawer (SalonAdaptiveFilterDrawer and SalonFilterDisclosureSection in SalonToolbarPrimitives.tsx), 3-mode choreography (docked 252px #eef1f6/95, overlay 264px left-0 top-[58px] #f8fafc/98, mobile swipe sheet), context-aware close icons, thin top disclosure dividers, progressive disclosure defaults, and Date & Indian FY filter hierarchy.
---

# Filter Drawers

> **Section:** Overlays, Drawers & Notifications
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/components/salon/shared/SalonToolbarPrimitives.tsx` (`SalonAdaptiveFilterDrawer`, `SalonFilterDisclosureSection`, `useSalonFilterController`), `web/src/hooks/useAdaptiveWorkspaceLayout.ts`

Adaptive 3-mode left filter drawer choreography, disclosure accordion divider rules, context-aware header close icons, standardized section ordering across Salon views, and the Date & Indian Financial Year (`FY`) filter hierarchy.

---

## Best practices

- **3-Mode Responsive Choreography (`SalonAdaptiveFilterDrawer` lines 262–396):**
  1. **`docked` Inline Rail (`workspaceWidth >= 1020px` and `!isPipoOpen`):**
     - Animates `width: 0 <-> width (252px)`, `marginRight: 0 <-> 12`, `opacity: 0 <-> 1`, and `x: -12 <-> 0` over `0.20s` (`ease: [0.22, 1, 0.36, 1]`), wrapping a fixed-width inner card (`style={{ width }}`, `bg-[#eef1f6]/95 dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/10 rounded-2xl shadow-2xs`) so fields never reflow mid-collapse.
  2. **`overlay` Floating Glass Card (`< 1020px` or `isPipoOpen === true`):**
     - Anchors `absolute left-0 top-[58px] origin-top-left z-40 w-[264px] max-w-[calc(100%-0.5rem)] h-fit max-h-[calc(100%-66px)]` (`rounded-2xl bg-[#f8fafc]/98 dark:bg-[#181920]/98 backdrop-blur-2xl border border-slate-200/95 dark:border-white/15 shadow-[0_16px_40px_rgba(15,23,42,0.14),0_2px_8px_rgba(15,23,42,0.06)]`).
     - Animates `opacity: 0 <-> 1, y: -6 <-> 0, scale: 0.985 <-> 1` over `0.16s` (`[0.22, 1, 0.36, 1]`), with zero full-screen blur scrim. Dismisses on `Escape` or outside pointerdown (ignoring `[data-salon-filters-toggle="true"]` and `[data-adaptive-right-inspector="true"]`).
  3. **`mobile` Swipeable Bottom Sheet (`workspaceWidth < 680px`):**
     - Portals into `#tharo-bento-viewport || document.body` at `z-[100]` over unblurred `bg-black/[0.08]`, `w-full max-h-[84dvh] rounded-t-[24px] bg-[#f4f6fa]/97 dark:bg-[#14151a]/97 backdrop-blur-xl pb-[env(safe-area-inset-bottom)]`.
     - Slides up with `SALON_FILTER_RAIL_SPRING` (`stiffness: 420, damping: 36, mass: 0.85`), displays a `w-9 h-1` drag grabber pill, and dismisses when dragged down (`info.offset.y > 90 || info.velocity.y > 500`).
- **Context-Aware Header Close Button Rule:**
  - `docked` mode: Render `<PanelLeftClose />` beside `Clear` / `Reset`.
  - `mobile` mode: Render `<X />` beside `Clear` / `Reset`.
  - `overlay` mode: **Hide** the internal drawer close button completely so the single `[ X ]` button (`SalonFiltersToggleButton`) directly above in the toolbar governs overlay dismissal.
- **Zero Search Field Inside Filter Drawers (`showDrawerSearch = false`):** Search lives exclusively in the upper toolbar (`showToolbarSearch = true`).

---

## `SalonFilterDisclosureSection` & progressive disclosure defaults

- **Thin Horizontal Divider Exception (`SalonToolbarPrimitives.tsx` line 1268):**
  ```tsx
  className="space-y-1 first:border-t-0 first:pt-0 border-t border-slate-300/70 dark:border-white/[0.10] pt-2.5"
  ```
- **Section Header Row (`lines 1269–1300`):**
  - Left: Section title (`text-[11.5px] font-semibold text-slate-600 dark:text-slate-300`) + optional `headerAction`.
  - Right: Active summary (`text-[11px] font-medium text-[#0f766e] dark:text-teal-300 truncate max-w-[116px]`, tabular-nums) + `<ChevronDown className="w-3.5 h-3.5 transition-transform duration-200" />`.
  - Accordion body animates `height: 0 <-> 'auto'` and `opacity: 0 <-> 1` over `0.18s` (`[0.22, 1, 0.36, 1]`).
- **Default Open State Across Views (Entry 133):**
  - Only **Section `#1`** and **`Sort`** (on views that include `Sort`) start expanded by default (`true`); secondary disclosure sections start collapsed (`false`) to avoid clutter and excessive rail height.

### Complete verified filter disclosure section catalog across all 10 filterable views & sub-pages

| Module / View | Sub-Page Reactivity | Exact Ordered `SalonFilterDisclosureSection` Titles (`#1` First) |
| :--- | :--- | :--- |
| **Schedule (`SalonScheduleView`)** | Shared across `Day \| Week \| Month` & `Table \| Calendar` | `1. Appointment Status` (Open) → `2. Stylist Teams` → `3. Stylist` *(Zero duplicate drawer date filter)* |
| **Clients CRM (`SalonClientsView`)** | Single view (`Table \| Grid`) | `1. Client Segment` (Open) → `2. Sort` (Open) |
| **Service Menu (`SalonServicesView`)** | Shared across `All \| Quick \| Extended` | `1. Categories` (Open) → `2. Duration` → `3. Sort` (Open) |
| **Staff & Shifts (`SalonStaffView`)** | **Sub-Page Reactive:**<br>• `Roster`: Role & Specialization<br>• `Attendance`: Role + Date & FY<br>• `Commissions`: Role + Commission Month | `1. Role & Specialization` (Open) → `2. Date & Financial Year` *(Attendance tab)* → `3. Commission Month` *(Commissions tab)* |
| **Invoices & GST (`SalonInvoicesView`)** | Single view (`Table \| Grid`) | `1. Date & Financial Year` (Open) → `2. Status` → `3. Payment Mode` → `4. Sort` (Open) |
| **Inventory & Stock (`SalonInventoryView`)** | Shared across `Table \| Grid` | `1. Date & Financial Year` (Open) → `2. Channel` → `3. Stock Status` → `4. Categories` → `5. Brand` → `6. Restock Mode` → `7. Sort` (Open) |
| **Operating Expenses (`SalonExpensesView`)** | Single view (`Table \| Grid`) | `1. Date & Financial Year` (Open) → `2. Status` → `3. Category` → `4. Payment Mode` → `5. Sort` (Open) |
| **Walk-In Waitlist (`SalonWaitlistView`)** | Single view (`Table \| Grid`) | `1. Queue Status` (Open) *(Zero duplicate drawer date filter)* |
| **Loyalty & Packages (`SalonLoyaltyView`)** | **Sub-Page Reactive:**<br>• `Members`: Membership Tier<br>• `Active Passes`: Pass Status<br>• `Package Templates`: Filter drawer disabled/hidden (`!isTemplatesTab`) | `1. Membership Tier` *(Members tab, Open)* / `1. Pass Status` *(Active Passes tab, Open)* |
| **Consultation Forms (`SalonFormsView`)** | **Sub-Page Reactive:**<br>• `Submissions`: Status + Treatment Category<br>• `Templates` & `Allergies`: Treatment Category | `1. Status` *(Submissions tab, Open)* → `2. Treatment Category` |

---

## Standardized `Date & Financial Year` filter hierarchy

Used at the top (`#1`) of **Inventory**, **Expenses**, **Invoices**, and **Staff Attendance** (never inside Schedule or Waitlist):

1. **`All Dates`:** Unfiltered chronological view.
2. **`Specific Date`:** `Today` / `Yesterday` quick chips + portaled `<SalonDatePicker />` (`dd-mm-yyyy`).
3. **`Date Range`:** `7 Days` / `30 Days` / `90 Days` presets + `From Date` and `To Date` `<SalonDatePicker />`.
4. **`FY` (Indian Financial Year, `1 Apr – 31 Mar`):** `SalonSelect` (`FY 2026–27 (Current)` through `FY 2023–24`) + Quarter Scope selector (`Full`, `Q1`, `Q2`, `Q3`, `Q4`), plus timezone-safe local `T00:00:00`–`T23:59:59.999` backend query support.

---

## Related guidelines

- [layout-and-spacing.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/layout-and-spacing.md)
- [buttons-and-actions.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/buttons-and-actions.md)
- [motion-and-animations.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/motion-and-animations.md)
- [inspector-drawers.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/inspector-drawers.md)
