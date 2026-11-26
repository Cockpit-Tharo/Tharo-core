---
trigger: model_decision
description: Unified upper workspace toolbar (SalonToolbarBar in SalonToolbarPrimitives.tsx), concentric p-2 rounded-2xl outer bar with h-8 rounded-xl controls, single-row flex-nowrap compaction, SalonToolbarOverflowMenu, inline SalonListPagination, pill-left/search-right order, and prohibited toolbar items.
---

# Toolbars

> **Section:** Controls & Navigation
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/components/salon/shared/SalonToolbarPrimitives.tsx` (`SalonToolbarBar`, `SalonToolbarOverflowMenu`, `SalonListPagination`, `useSalonFilterController`), `web/src/components/shared/ToolbarCompactContext.tsx`, `web/src/hooks/useAdaptiveWorkspaceLayout.ts`

Concentric `p-2 rounded-2xl` upper workspace toolbar geometry, single-row `flex-nowrap` progressive compaction, pill-left/search-right ordering, inline pagination, and clutter prohibitions.

---

## Best practices

- **Concentric `p-2 rounded-2xl` Outer Shell with Equal `8px` 4-Side Margins:**
  - `SalonToolbarBar` wraps its inner bar in `@container relative z-30 w-full min-w-0 shrink-0` and applies `p-2 rounded-2xl` (`8px` equal margins on top, bottom, left, and right) with `gap-2` (`8px`) spacing between leading/trailing clusters.
  - Every direct child control (`SalonFiltersToggleButton`, `SalonSegmentedControl`, `SalonToolbarSearch`, `.salon-tahoe-search-trigger`, `SalonToolbarOverflowMenu`, `SalonToolbarPrimaryButton`) is strictly `h-8` (`32px`) and `rounded-xl` (`12px` radius). Never mix `rounded-full` buttons alongside `rounded-xl` buttons in the main toolbar track.
- **Canonical Left-to-Right Ordering ("Pills on Left, Search on Right"):**
  - **Leading Group:** `{!filterController.isInlineDocked && <SalonFiltersToggleButton ... />}` -> Leading scope/mode `SalonSegmentedControl` pills when present (e.g., POS `All | Services | Retail`, Schedule `Day | Week | Month`, Inventory `Stock | Logs | Usage`) -> `SalonToolbarSearch` (`.salon-tahoe-search-well`, placed immediately after Filters on standard tables or right of scope pills).
  - **Trailing Group:** Inline `SalonListPagination` (`1–N of M < >`) -> `SalonToolbarOverflowMenu` (utility icon buttons + `SalonViewModeToggle`) -> `SalonToolbarPrimaryButton` (`+ Add ...`, hidden strictly during Add/Create drawer open).
- **Single-Row `flex-nowrap` Compaction & Automatic Context Broadcast:**
  - `SalonToolbarBar` broadcasts `isCompact` via `ToolbarCompactProvider` whenever `layout.isToolbarCompact` (`isPipoOpen || (isLeftDocked && isRightDocked) || effectiveContentWidth < 880 || safeWidth < 1060`) OR its self-measured `ResizeObserver` width drops below `680px` (`isBarCompact`), keeping controls cleanly on one row without wrap overlap.

---

## Concrete implementation specifications

### 1. `SalonToolbarBar` (`SalonToolbarPrimitives.tsx` lines 410–464)

```tsx
export const SalonToolbarBar: React.FC<SalonToolbarBarProps> = ({
  children,
  className = '',
  compact,
  nowrap = false,
  onWidthChange,
}) => {
  ...
  const isBarCompact = Boolean(
    compact ?? (layout.isToolbarCompact || (measuredWidth > 0 && measuredWidth < 680))
  );

  return (
    <ToolbarCompactProvider value={{ isCompact: isBarCompact }}>
      <div
        ref={barRef}
        data-toolbar-compact={isBarCompact ? 'true' : 'false'}
        className="@container relative z-30 w-full min-w-0 shrink-0"
      >
        <div
          className={`p-2 rounded-2xl bg-white/88 dark:bg-[#14151a]/88 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 shadow-2xs flex ${
            isBarCompact || nowrap ? 'flex-nowrap' : 'flex-wrap @[680px]:flex-nowrap'
          } items-center justify-between gap-2 min-w-0 max-w-full ${sanitized}`}
        >
          {children}
        </div>
      </div>
    </ToolbarCompactProvider>
  );
};
```

### 2. Progressive compaction sequence

| Trigger Threshold / Workspace State | Exact Compaction Behavior |
|---|---|
| **`isToolbarCompact` (`isPipoOpen`, `isLeftDocked && isRightDocked`, `effectiveContentWidth < 880px`, `safeWidth < 1060px`, or `measuredWidth < 680px`)** | • Multi-option `SalonSegmentedControl` pills collapse into `CompactSegmentedLayersButton` (`h-8 w-8 rounded-xl` `<Layers />` menu button).<br>• Secondary utility icons + `viewToggle` inside `SalonToolbarOverflowMenu` fold into a single `h-8 w-8 rounded-xl` `...` (`<MoreHorizontal />`) portaled dropdown (`zIndex: 260`, `min-w-[208px] max-w-[260px]`).<br>• `SalonFiltersToggleButton` hides its `"Filters"` label text (`px-2.5`), keeping icon + active count.<br>• `SalonToolbarPrimaryButton` with an icon compacts to `w-8 px-0` (`+` icon-only). |
| **Search Choreography Exception** | Under **Filter + Add Open (Pipo Closed)** (`!isPipoOpen && isFilterVisible && isRightInspectorOpen`), secondary icons fold into `...` while **`SalonToolbarSearch` stays expanded**. Search collapses to `.salon-tahoe-search-trigger` (`h-8 w-8 rounded-xl`) **only** when `isPipoWithOverlayDrawers || canvasWidth < 680`. |

### 3. Inline `SalonListPagination` (`SalonToolbarPrimitives.tsx` lines 1158–1202)

- Renders `1–8 of 152` (`tabular-nums`, `toLocaleString('en-IN')`, returns `null` if `totalItems <= 0`) + two `w-7 h-7 rounded-full` previous/next chevron buttons (`after:-inset-1.5 md:after:hidden` touch expansion) inline inside the upper toolbar—eliminating redundant bottom table pagination bars.

---

## Strict toolbar prohibitions

1. **Zero External `Clear` Button in Upper Toolbar:** Filter clearing lives exclusively inside `SalonAdaptiveFilterDrawer`.
2. **Zero Redundant Record Count Badges:** Omit static summary badges like `"12 clients"` beside inline `SalonListPagination`.
3. **Zero Standalone `<CalendarOff />` Holiday Button in Schedule Toolbar:** Configure branch holidays inside `SalonSettingsModal` (`SalonScheduleView` keeps toolbar holiday-button free).
4. **Zero `rounded-full` Pill Triggers in Toolbar Row:** Keep `Filters`, `[ X ]`, Search, Segmented Tracks, `...`, and `+ Add` strictly `rounded-xl`.

---

## Related guidelines

- [search-fields.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/search-fields.md)
- [segmented-controls.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/segmented-controls.md)
- [buttons-and-actions.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/buttons-and-actions.md)
- [layout-and-spacing.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/layout-and-spacing.md)
- [tooltips-and-hover-pills.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/tooltips-and-hover-pills.md)
