---
trigger: model_decision
description: Adaptive 3-mode left filter drawer (AdaptiveFilterDrawer), unified Liquid Glass (.salon-tahoe-drawer-glass / -floating), 252px docked / 264px overlay / <1024px z-[120] sheet (sm:max-w-[420px] iPad centered), progressive disclosure defaults, and Date & Indian FY filter hierarchy.
---

# Filter Drawers

> **Section:** Overlays & Drawers
> **Platforms / Scope:** Universal Tharo OS Core (`SalonToolbarPrimitives.tsx` pattern, `useAdaptiveWorkspaceLayout.ts`, `useMobileSheetLock.ts`)

Adaptive 3-mode left filter drawer choreography, unified Liquid Glass surfaces, context-aware close icons, progressive disclosure rules, outside-click ignore contracts, and standardized Date & Financial Year (`FY`) filtering.

---

## 1. Unified 3-Mode Responsive Choreography

All modes render Tahoe Liquid Glass framing crisp inner sections, syncing cleanly with `useAdaptiveWorkspaceLayout`:

1. **`docked` Inline Rail (`workspaceWidth >= 1020px`, viewport `>= 1024px`, `!isPipoOpen`):**
   - Animates `width: 0 <-> width (252px)`, `marginRight: 0 <-> 12`, `opacity: 0 <-> 1`, `x: -12 <-> 0` over `0.20s cubic-bezier(0.22, 1, 0.36, 1)` around a fixed-width (`shrink-0`) inner `.salon-tahoe-drawer-glass` (`rounded-2xl`, `blur(32px)`) card.
2. **`overlay` Floating Panel (`workspaceWidth < 1020px` or `isPipoOpen`, viewport `>= 1024px`):**
   - Anchors at `absolute left-0 top-[58px] origin-top-left z-40 w-[264px] max-w-[calc(100%-0.5rem)] h-fit max-h-[calc(100%-66px)]` using `.salon-tahoe-drawer-glass-floating` (`rounded-2xl`, `blur(40px)`) with zero backdrop scrim.
   - Animates `opacity: 0 <-> 1, y: -6 <-> 0, scale: 0.985 <-> 1` over `0.16s [0.22, 1, 0.36, 1]`.
   - Auto-closes cleanly if a floating Right Inspector opens on narrow canvases (`workspaceWidth < 700px`).
3. **`mobile` Swipe Sheet / iPad Centered Dialog (`workspaceWidth < 680px` / `< 1024px`):**
   - Portaled to `#tharo-bento-viewport || document.body` at **`z-[120]`** over an unblurred scrim **`bg-black/[0.20] dark:bg-black/[0.38]`** while locking body scroll (`useMobileSheetLock`).
   - **Mobile `< 640px`:** Bottom sheet (`w-full max-h-[84dvh] rounded-t-[24px] .salon-tahoe-drawer-glass-floating`) with drag grabber (`min-h-[36px]`) and safe-area + `--keyboard-inset` bottom padding.
   - **iPad / Tablet (`sm+` `< 1024px`):** Centered modal sheet (`sm:max-w-[420px] sm:rounded-[24px]`).
   - Slides via `FILTER_RAIL_SPRING` (`420 / 36 / 0.85`); drags down to dismiss (`offset.y > 90 || velocity.y > 500`).

### Context-Aware Header Close Icons & Outside-Click Guards
- `docked`: `<PanelLeftClose />` beside `Clear` / `Reset`.
- `mobile`: `<X />` beside `Clear` / `Reset`.
- `overlay`: **Omit internal close icon** — the single `[X]` toggle (`data-salon-filters-toggle`) directly above in `ToolbarBar` controls dismissal.
- **Outside Pointer Exclusion Selectors (`overlay` mode):** Ignore clicks inside `[data-salon-filters-toggle="true"]`, `[data-adaptive-right-inspector="true"]`, `[data-tahoe-popover="true"]`, `[data-salon-validation-popover="true"]`, `[data-datepicker-menu]`, `[data-timepicker-menu]`, and `[role="listbox"]` so portaled pickers inside filters never close the panel.
- **Zero Search in Filter Drawer (`showDrawerSearch = false`):** Filter drawers never duplicate toolbar search inputs.

---

## 2. Progressive Disclosure & Standardized Facets (`FilterDisclosureSection`)

- **Divider & Accordion Styling:** Thin top divider between sections (`first:border-t-0 first:pt-0 border-t border-slate-300/70 dark:border-white/[0.10] pt-2.5`). Title `text-[11.5px] font-semibold`; right active summary `text-[11px] font-medium text-[#0f766e] dark:text-teal-300 max-w-[116px] truncate tabular-nums` + chevron `0.18s [0.22,1,0.36,1]`.
- **Progressive Disclosure Default:** Expand **only Section `#1`** plus **`Sort`** (or **`Atlas Grouping`** whenever `viewMode === 'atlas'`); keep all secondary facets collapsed by default (`false`) and reactively swap sections when switching sub-pages.
- **Date & Indian Financial Year (`FY`, `1 Apr – 31 Mar`) Hierarchy** *(on Ledger, Expense, Inventory, Broadcast & Attendance views; omitted on Schedule/Waitlist where header date drives view)*:
  1. `All Dates` -> 2. `Specific Date` (`Today` / `Yesterday` + `DatePicker`) -> 3. `Date Range` (`7d/30d/90d` + From/To `DatePicker`) -> 4. `FY` (`FY 2026–27` .. `FY 2023–24` + `Full | Q1 | Q2 | Q3 | Q4`), using timezone-safe day boundaries (`T00:00:00`–`T23:59:59.999`).

---

## Related Guidelines

- [layout-and-spacing.md](./layout-and-spacing.md)
- [buttons-and-actions.md](./buttons-and-actions.md)
- [motion-and-animations.md](./motion-and-animations.md)
- [inspector-drawers.md](./inspector-drawers.md)
- [pickers-and-selects.md](./pickers-and-selects.md)
