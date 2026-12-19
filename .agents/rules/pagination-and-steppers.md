---
trigger: model_decision
description: Dynamic viewport-fitted pagination (useDynamicPageSize, 4..28 table rows / 1..8 grid rows / 4..14 mobile cards, Right Inspector exclusion from layoutSig), inline ListPagination with Page Jump & Atlas readout, zero-scroll PagedForm pagination, Header Date Stepper, and Smart Stack Deck pagination.
---

# Pagination and Steppers

> **Section:** Overlays, Controls & Layout
> **Platforms / Scope:** Universal Tharo OS Core (`SalonToolbarPrimitives.tsx`, `SalonPagedForm.tsx`, `pagedFormLayout.ts`, `WidgetStackDeck.tsx`)

Viewport-fitted list/grid pagination (`useDynamicPageSize`), inline toolbar pagination with Page Jump and Atlas readout, zero-scroll height-budgeted drawer form pagination, workspace Header Date Stepper, and Smart Stack widget pagination.

---

## 1. Viewport-Fitted Dynamic Page Size (`useSalonDynamicPageSize` Pattern)

Never use arbitrary static page sizes that cause nested table scrollbars or sparse half-empty canvases. `useDynamicPageSize` measures the live canvas container via `ResizeObserver` (with deterministic transition calibration and a `290ms` mid-slide freeze when opted in):

- **Critical Invariant — Right Inspector Excluded from `layoutSig`:** Opening or closing a Right Split Inspector NEVER modifies `pageSize` or shuffles visible rows/cards across pages.
- **Clamped Mode Capacities (`SalonToolbarPrimitives.tsx:2151-2204`):**
  1. **Desktop Table Mode (`viewMode === 'table' | 'list'`, `viewportWidth >= 1024`):**
     - `bodyHeight = max(140, innerHeight - tableHeaderHeight)` (default `44px` header).
     - Row count: **`clamp(4, 28, floor(bodyHeight / rowH + max(tableFillTolerance, 0.06)))`** (`tableRowHeight` `56–64px`, fallback `LIST_PAGE_SIZE = 15`).
  2. **Grid / Atlas Mode (`viewMode === 'grid' | 'atlas'`):**
     - Resolves `cols` from container `gridBreakpoints` (default `STANDARD_GRID_BREAKPOINTS`: `460px->2`, `700px->3`, `1060px->4`).
     - Row count: **`clamp(minGate, 8, floor((innerHeight + gapY) / (cardH + gapY) + max(rowFillTolerance, 0.2)))`** (total `max(cols, cols * rows)`).
  3. **Mobile & Portrait-Tablet Card List (`< 1024px`, `viewportWidth >= 500 ? 2 cols : 1 col`):**
     - Clears bottom floating dock (`86px` dock reserve); clamps **`4..14` items** for `2` columns (`4..9` for `1` column).

---

## 2. Inline `ListPagination`, Page Jump & Scroll Reset

Placed inline inside the trailing upper toolbar (consumes `0px` footer space; hidden only when `totalItems <= 0`):

- **Standard Pagination Mode:** Renders `1–N of M` (`tabular-nums`, comma-formatted) + two `w-7 h-7 rounded-full` Prev/Next buttons (`.tahoe-touch-target` + `disabled:opacity-35`). Changing pages automatically invokes `scrollWorkspaceCanvasToTop()`.
- **Interactive Page Jump Popover (`totalPages > 1`):** Clicking the `1–N of M` button opens a portaled `w-64 rounded-2xl` `TAHOE_GLASS_MENU_SURFACE` popover at `zIndex: 260` containing direct page number form (`Go`), `[First | −5 | +5 | Last]` shortcuts, clickable page chips (`max-h-32`), and `"Open Atlas Zoom View"` CTA.
- **Atlas Summary Mode (`isAtlasActive`):** Replaces `< >` arrows cleanly with a clickable cluster readout (`N items · M clusters`, compacting to `N/M` with a hover pill when toolbar width is tight).

---

## 3. Zero-Scroll `PagedForm` Steps, Date Stepper & Stack Deck

- **Zero-Scroll Drawer Form Pagination (`SalonPagedForm.tsx` + `pagedFormLayout.ts`):**
  - Resolves outer container ceiling (sheet `vpHeight - kbInset - 28`, floating `workspaceHeight - 24`, docked `parentElement.clientHeight`) and computes `safeBudget = max(180, floor(maxRootHeight - header - footer - paddingY - banner + slackPx))` (`DEFAULT_MAX_BODY_BUDGET = 440`, **`slackPx = 8`**).
  - Measures all `[data-paged-block]` offscreen (`fixed -left-[9999px]`), re-packs sequentially via `BLOCK_STACK_GAP_PX = 10` (renders with `SALON_FORM_STACK_GAP_PX = 8` desktop / `SALON_FORM_MOBILE_STACK_GAP_PX = 12`, respecting `strictPageBreak?: boolean`), and ignores jitter `<= 6px`.
  - Crossfades active page (`0.12s`), displays `"Page X of Y"` left of `[Cancel]/[Back]` + `[Next >]` / `[Submit]` in footer, and auto-jumps to any invalid earlier page (`190ms` -> `ValidationPopover`).
- **Workspace Header Date Stepper (Dashboard & Schedule only):** `.salon-tahoe-control-pill` hosting Prev/Next `w-6 h-6` `.tahoe-touch-target` chevrons + centered `DatePicker` (`±1 day`, `±7 days` Week, `±1 month` Month; zero standalone `Today` button).
- **Smart Stack Widget Deck (`WidgetStackDeck.tsx`):** `absolute -bottom-3 right-3.5 z-30` pill capsule (`Prev/Next` arrows, interactive width-expanding pill dots `w-3.5` active / `w-1.5` rest, `{i+1}/{len}` counter) supporting `4s` auto-rotation (hover-paused) and horizontal swipe (`|dx| > 36`).

---

## Related Guidelines

- [tables-and-lists.md](./tables-and-lists.md)
- [cards-and-grids.md](./cards-and-grids.md)
- [forms-and-validation.md](./forms-and-validation.md)
- [toolbars.md](./toolbars.md)
- [dashboard-widgets-and-gallery.md](./dashboard-widgets-and-gallery.md)
