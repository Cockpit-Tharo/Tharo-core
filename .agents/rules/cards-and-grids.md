---
trigger: model_decision
description: Standardized @container card grids (1/2/3/4 cols at 460/700/1060px), <lg mobile card grid (1/2 cols at 500px), .salon-tahoe-grid-card hover lift & .salon-card-selected perimeter, max-h-14 notes, bottom-pinned footers, <ListChecks /> actions, and SemanticAtlas zoom canvas (pinch/Alt+-/=/double-click Grid, CLUSTER_RENDER_CAP=120).
---

# Cards and Grids

> **Section:** Content Views & Data Grids
> **Platforms / Scope:** Universal Tharo OS Core (`SalonToolbarPrimitives.tsx`, `SalonSemanticAtlas.tsx`, `globals.css`)

Unified container-query card grids, `< 1024px` mobile card-list layout, monochrome Liquid Glass card hover & selection surfaces, equal-height card anatomy, and the multi-mode **Semantic Zoom Atlas** canvas.

---

## 1. Standardized `@container` & Mobile Card Grids (`SalonToolbarPrimitives.tsx:1203-1215`)

- **Canonical Desktop/Tablet Grid Ladder (`STANDARD_GRID_COLS_CLASS`):**
  - Always size grids from the center workspace `@container` width so opening left/right drawers steps column counts down smoothly without crushing cards:
    - **`SALON_STANDARD_GRID_BREAKPOINTS`:** `1` col base -> `2` cols `@[460px]` -> `3` cols `@[700px]` -> `4` cols `@[1060px]` (`gap-2.5 px-0.5 pt-1 pb-2.5`).
    - Narrow 2/3-col sub-views (`Forms` 2-col `@[680px]`, `POS Catalog` 3-col `@[480px]/@[780px]`) use matching `gridBreakpoints` passed to `useDynamicPageSize` (`1..8` rows per page).
- **Mobile & Portrait-Tablet List Parity (`MOBILE_CARD_GRID_CLASS`):**
  - `lg:hidden grid grid-cols-1 min-[500px]:grid-cols-2 gap-2` (`4..14` cards depending on 1 vs 2 cols).
- **Shadow Gutter (`salon-grid-shadow-canvas`):** `-mx-2 px-2` gives outer cards unclipped hover lift & selection border breathing room.

---

## 2. Monochrome Tahoe Grid Card Anatomy & States (`globals.css:901-1060`)

- **Card Surface (`.salon-tahoe-grid-card`):** Zero decorative card gradients—neutral semi-opaque matte layer inside `flex flex-col justify-between h-full rounded-2xl p-4`:
  - Light: `rgba(255,255,255,0.84)` -> `#ffffff` hover; Dark: `rgba(23,24,30,0.82)` -> `rgba(36,39,49,0.96)` hover.
  - Fine-pointer hover lift (`150ms [0.22,1,0.36,1]`): `translateY(-2px)` (`-1px` when selected).
  - **Selected Card (`.salon-card-selected`):** Balanced crisp `1px` perimeter border (`rgba(9,9,11,0.56)` light / `rgba(255,255,255,0.6)` dark).
  - **Recessed Inset Metadata Tray (`.salon-tahoe-inset-well`):** `rgba(15,23,42,0.028)` / `dark:rgba(255,255,255,0.035)` recessed inside cards for secondary counters.
- **Zero-Truncation & Bottom-Pinned Footer (`mt-auto pt-2.5 border-t`):**
  - Card headers wrap cleanly (`whitespace-normal break-words leading-snug`).
  - Long notes/descriptions sit inside `max-h-14 overflow-y-auto overscroll-contain scrollbar-none`.
  - Bottom footer (`mt-auto pt-2.5 border-t`) aligns tabular metrics and the `<ListChecks className="w-3.5 h-3.5" />` Action button identically across every card in a row.

---

## 3. Semantic Zoom Atlas (`SalonSemanticAtlas.tsx`)

- **Triggers (4 ways without adding a 3rd toolbar segment):**
  1. Double-clicking Grid in `ViewModeToggle` (`420ms` cooldown).
  2. Trackpad pinch (`ctrlKey` wheel delta threshold `±32`, `180ms` idle settle).
  3. Safari native `GestureEvent` (`scale > 1.15` zoom in / `< 0.85` zoom out) & 2-finger mobile touch pinch (`> 1.16` / `< 0.84`).
  4. Keyboard (`Alt + -` zooms out to Atlas; `Alt + =` / `Escape` zooms back in).
- **Cluster Grouping & Focus Flow:**
  - Groups all filtered items by `domain`, `alpha` (`A–Z`), `date` (`Month`), or `page` inside `.salon-tahoe-atlas-stack` clusters hosting matte `.salon-tahoe-atlas-tile` cards (`content-visibility: auto`, **`CLUSTER_RENDER_CAP = 120`** with inline expand-all).
  - Clicking a tile computes `targetPage = Math.floor(index / gridPageSize) + 1`, zooms cleanly into Grid view (`scale: 0.97 -> 1`), pulses `.salon-atlas-target-ring` (`0.9s`), and opens the record inspector. Clicking `"Zoom into <Cluster>"` filters directly to that bucket.

---

## Related Guidelines

- [tables-and-lists.md](./tables-and-lists.md)
- [pagination-and-steppers.md](./pagination-and-steppers.md)
- [segmented-controls.md](./segmented-controls.md)
- [typography-and-copy.md](./typography-and-copy.md)
- [color-and-dark-mode.md](./color-and-dark-mode.md)
