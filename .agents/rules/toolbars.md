---
trigger: model_decision
description: Unified upper workspace toolbar (ToolbarBar), concentric p-2 rounded-2xl .salon-tahoe-toolbar deck around h-8 rounded-xl controls, compactThreshold=680, data-toolbar-search-open mobile wrap, progressive Layers/Overflow compaction, inline ListPagination, and pill-left/search-right ordering.
---

# Toolbars

> **Section:** Controls & Navigation
> **Platforms / Scope:** Universal Tharo OS Core (`SalonToolbarPrimitives.tsx` pattern, `ToolbarCompactContext.tsx`, `useAdaptiveWorkspaceLayout.ts`)

Concentric `p-2 rounded-2xl` upper workspace toolbar geometry, single-row progressive compaction (`compactThreshold = 680`), `< 640px` expanded-search wrapping hook, pill-left/search-right ordering, inline pagination with Page Jump, and toolbar clutter prohibitions.

---

## 1. Toolbar Geometry, Ordering & Surface

- **Concentric `p-2 rounded-2xl` Outer Deck (`SalonToolbarBar`, `SalonToolbarPrimitives.tsx:458-520`):**
  - Root wrapper: `@container relative z-30 w-full min-w-0 shrink-0` emitting `data-toolbar-compact={isBarCompact}` and `data-toolbar-search-open={isSearchExpanded}`.
  - Inner surface (`salon-toolbar-track p-2 rounded-2xl salon-tahoe-toolbar`): regular frosted glass on desktop (`blur(28px) saturate(170%)`), automatically disabling blur on `< 1024px` / coarse touch (`0.92` matte via `globals.css:1953-1959`) and stripping inner blur on child `.salon-tahoe-track` / `.salon-tahoe-search-well` (`globals.css:733-737`).
  - Props include `compact?: boolean`, `compactThreshold = 680`, `nowrap = false`, `workspaceId = '<vertical>-os-workspace'`.
  - Wrap condition:
    `isSearchExpanded && measuredWidth < 640 ? 'flex-wrap' : (isBarCompact && measuredWidth >= 680) || nowrap ? 'flex-nowrap' : 'flex-wrap @[680px]:flex-nowrap'`
    paired with `globals.css:1825-1839` (`[data-toolbar-search-open="true"] > .salon-toolbar-track`) so opening search on narrow phones cleanly wraps trailing controls to a balanced second line.
  - Every direct control (`FiltersToggleButton`, `SegmentedControl`, `ToolbarSearch`, `.salon-tahoe-search-trigger`, `OverflowMenu`, `PrimaryButton`) is strictly **`h-8 rounded-xl`** (zero `rounded-full` buttons alongside `rounded-xl` controls).
- **Canonical Left-to-Right Order ("Pills on Left, Search on Right"):**
  - **Leading Group:** `{!filterController.isInlineDocked && <FiltersToggleButton />}` -> Sub-page/Scope `SegmentedControl` pills (e.g., Catalog `All | Services | Retail | Packages`, Calendar `Day | Week | Month`, Inventory `Catalog | Orders | Usage | Audit`) -> `ToolbarSearch`.
  - **Trailing Group:** Inline `ListPagination` (`1–N of M < >` + Page Jump / Atlas summary) -> `ToolbarOverflowMenu` (secondary icon buttons + `ViewModeToggle`) -> `ToolbarPrimaryButton` (`+ Add ...`, hidden strictly while Add/Create drawer is open).

---

## 2. Progressive Compaction Choreography

| Workspace / Width Trigger | Compaction Behavior |
|---|---|
| **`isBarCompact` (`layout.isToolbarCompact \|\| measuredWidth < 680`)** | 1. Multi-option `SegmentedControl` tracks collapse into `CompactSegmentedLayersButton` (`h-8 w-8 rounded-xl` `<Layers />` menu, single-click menu `z-260`, double-click cycles next option).<br>2. Secondary icons + `ViewModeToggle` fold into `ToolbarOverflowMenu` (`h-8 w-8 rounded-xl` `<MoreHorizontal />`, portaled `z-[260]`, `min-w-[208px] max-w-[260px]`).<br>3. `FiltersToggleButton` hides `"Filters"` text (`px-2.5`), preserving `<Funnel />` + active count.<br>4. `ToolbarPrimaryButton` with icon compacts to `w-8 px-0` (`+` icon-only). |
| **Dual-Drawer Search Exception** | When **Filter + Right Inspector are open and Pipo is closed**, secondary icons fold into `...` while **`ToolbarSearch` remains expanded**. Search collapses to `.salon-tahoe-search-trigger` (`h-8 w-8`) **only** when `isPipoWithOverlayDrawers || canvasWidth < 680`. |

---

## 3. Inline Pagination & Atlas Summary (`ListPagination`)

- Rendered inside the upper toolbar (`totalItems > 0`), eliminating bottom table footers.
- Shows interactive `1–N of M` range (`tabular-nums`, opens Page Jump popover at `z-[260]` when `totalPages > 1`) + `w-7 h-7 rounded-full` prev/next buttons (calling `scrollWorkspaceCanvasToTop()` on change).
- When Semantic Atlas view is active (`isAtlasActive`), replaces `< >` arrows with clickable Atlas summary readout (`N items · M clusters`, compacting to `N/M` when tight).

---

## 4. Strict Toolbar Prohibitions

1. Never place a standalone `Clear` filter button inside the upper toolbar (filter reset lives inside `AdaptiveFilterDrawer`).
2. Never add static record-count chips alongside `ListPagination`.
3. Never place standalone holiday/calendar-off toggles in Schedule toolbars (configure holidays in Settings Operating Hours & Schedule drawer).
4. Never use `rounded-full` primary/filter/overflow triggers inside `h-8 rounded-xl` toolbars.

---

## Related Guidelines

- [search-fields.md](./search-fields.md)
- [segmented-controls.md](./segmented-controls.md)
- [buttons-and-actions.md](./buttons-and-actions.md)
- [pagination-and-steppers.md](./pagination-and-steppers.md)
- [layout-and-spacing.md](./layout-and-spacing.md)
- [tooltips-and-hover-pills.md](./tooltips-and-hover-pills.md)
