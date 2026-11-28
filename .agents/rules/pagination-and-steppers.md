---
trigger: model_decision
description: Dynamic viewport-aware table & grid pagination (useSalonDynamicPageSize, paginateSalonItems, SalonListPagination in SalonToolbarPrimitives.tsx), zero-scroll height-budgeted Add/Edit drawer form pagination (SalonPagedForm.tsx & pagedFormLayout.ts), Unified Header Date Stepper (SalonHubView.tsx), and Smart Stack Widget Scroller Pagination (WidgetStackDeck.tsx).
---

# Pagination, Dynamic Page Sizing, Zero-Scroll Paged Forms & Steppers

> **Scope:** Complete specification for every pagination and stepper mechanism across the OS: Dynamic Viewport-Aware List & Grid Pagination (`useSalonDynamicPageSize`, `paginateSalonItems`, `SalonListPagination`), Zero-Scroll Add/Edit Drawer Form Pagination (`SalonPagedForm.tsx` & `pagedFormLayout.ts`), Unified Header Date Stepper (`SalonHubView.tsx`), and Smart Stack Widget Pagination (`WidgetStackDeck.tsx`).
>
> **Canonical Sources:** `web/src/components/salon/shared/SalonToolbarPrimitives.tsx`, `web/src/components/salon/shared/SalonPagedForm.tsx`, `web/src/lib/pagedFormLayout.ts`, `web/src/components/salon/SalonHubView.tsx`, `web/src/components/widgets/WidgetStackDeck.tsx`.

---

## 1. Dynamic Viewport-Aware Table & Grid Pagination (`SalonToolbarPrimitives.tsx`)

Lists and card grids across all operational modules never use arbitrary static page sizes that cause double vertical scrollbars or half-empty viewports. Instead, they combine **`useSalonDynamicPageSize`** with **`paginateSalonItems`** and the compact Gmail-style **`SalonListPagination`** control.

### 1.1 Dynamic Page Size Calculation (`useSalonDynamicPageSize`)

`useSalonDynamicPageSize` observes `#tharo-bento-viewport` via `ResizeObserver` and dynamically computes how many table rows or grid cards fit cleanly inside the remaining canvas:

1. **Available Horizontal Width Formula:**
   ```ts
   const availableWidth = Math.max(
     320,
     viewportWidth -
       (isFilterRailDocked ? 266 : 0) -
       (isRightInspectorOpen ? Math.min(420, Math.round(viewportWidth * 0.42)) : 0) -
       32
   );
   ```
2. **Available Vertical Height Formula:**
   ```ts
   const toolbarHeight = availableWidth < 580 ? 88 : 48;
   const chromeHeight = 56 + (hasKpiRow ? 98 : 0) + toolbarHeight + (extraTopOffset || 0) + 56;
   const availableHeight = Math.max(240, viewportHeight - chromeHeight);
   ```
3. **Table Mode Row Count (`viewMode === 'table' | 'list'`):**
   - `Math.max(4, Math.min(18, Math.floor(availableHeight / tableRowHeight)))` (clamped between `4` and `18` rows; fallback constant `SALON_LIST_PAGE_SIZE = 15`).
4. **Grid Mode Card Count (`viewMode === 'grid'`):**
   - Column count `cols` is resolved from `maxGridCols` (`2`, `3`, or `4`) and `availableWidth`:
     - `maxGridCols === 2`: `availableWidth >= 560 ? 2 : 1`
     - `maxGridCols === 3`: `availableWidth >= 860 ? 3 : availableWidth >= 520 ? 2 : 1`
     - `maxGridCols === 4`: `availableWidth >= 1140 ? 4 : availableWidth >= 860 ? 3 : availableWidth >= 520 ? 2 : 1`
   - Row count `rows = Math.max(2, Math.min(6, Math.floor(availableHeight / gridCardHeight)))`.
   - Total grid items per page = `cols * rows`.

### 1.2 Verified Per-Module Row & Card Height Parameters

| Operational Module / Archetype | `tableRowHeight` | `gridCardHeight` | `maxGridCols` | `extraTopOffset` |
| :--- | :--- | :--- | :--- | :--- |
| **Schedule List View (`SalonScheduleView`)** | `56px` | — | — | `0px` |
| **POS Catalog (`SalonPOSView`)** | `56px` | `148px` | `3` | `0px` |
| **Services Catalog (`SalonServicesView`)** | `58px` | `175px` | `3` | `0px` |
| **Staff Roster / Attendance / Commissions (`SalonStaffView`)** | `58px` | `210px` | `3` | `0px` |
| **Loyalty Members / Templates / Passes (`SalonLoyaltyView`)** | `58px` | `205px` | `3` | `0px` |
| **Operating Expenses (`SalonExpensesView`)** | `60px` | `195px` | `3` | `54px` |
| **Walk-In Waitlist (`SalonWaitlistView`)** | `60px` | `195px` | `3` | `0px` |
| **Consultation Forms (`SalonFormsView`)** | `60px` | `200px` | `2` | `0px` |
| **Clients CRM (`SalonClientsView`)** | `62px` | `210px` | `4` | `0px` |
| **Invoices & GST Billing (`SalonInvoicesView`)** | `62px` | `205px` | `3` | `0px` |
| **Inventory & Stock (`SalonInventoryView`)** | `64px` | `190px` | `3` | `0px` |

### 1.3 Compact Inline Pagination Control (`SalonListPagination`) & Optional Page Jump Popover

Placed directly inside the module's upper toolbar (on the trailing side before the overflow/primary CTA or in the sub-bar) so it consumes zero vertical footer height while preserving standard `<` and `>` page-by-page navigation everywhere:

- **Container:** `inline-flex items-center gap-0.5 text-xs text-slate-600 dark:text-zinc-300 tabular-nums shrink-0`
- **Range Label (`1–12 of 152`):**
  - Renders static `<span>` when `totalPages <= 1`; when `totalPages > 1`, renders an interactive `<button type="button" aria-haspopup="dialog">` so users can *optionally* click `1–12 of 152` to open a portaled `TAHOE_GLASS_MENU_SURFACE` Page Jump popover (`Go to page #`, `First / −5 / +5 / Last`, clickable page chips, and `Open Atlas Zoom View` when supported).
- **Previous & Next Circular Buttons (`28×28px`, Unchanged):**
  - `relative w-7 h-7 rounded-full inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-slate-900/6 dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent after:content-[''] after:absolute after:-inset-1.5 md:after:hidden`
  - Icons: `<ChevronLeft className="w-4 h-4" />` and `<ChevronRight className="w-4 h-4" />`.

### 1.4 Optional Semantic Zoom Atlas (`SalonSemanticAtlas.tsx`, `SalonViewMode = 'table' | 'grid' | 'atlas'`)

- **Strictly Optional 3rd Segment (`<Grid3x3 />`):** Appended alongside `Table` and `Grid` inside `SalonViewModeToggle` and `SalonToolbarOverflowMenu` `viewToggle` (`SALON_ATLAS_VIEW_OPTION` / `appendAtlasViewOption`, zero extra toolbar buttons, auto-folds into `...` when compact).
- **Pinch & Keyboard Shortcuts (`useSalonGridZoomGesture`):** Supports trackpad pinch (`ctrlKey` wheel delta threshold `±32` with `420ms` cooldown), `Alt + -` (zoom out to Atlas), and `Alt + =` / `Escape` (return to Grid).
- **Clustered Bird's-Eye Canvas (`groupAtlasItems`):** Groups active filtered records by `Domain`, `A–Z`, `Month` (when dated), or `Pages` inside matte micro-tiles (`content-visibility: auto`, capped at `120` per cluster with `Show all`). Clicking any micro-tile computes `targetPage = Math.floor(index / gridPageSize) + 1`, zooms back to Grid (`scale: 0.97 -> 1`), applies `.salon-atlas-target-ring`, and opens the record's inspector.

---

## 2. Zero-Scroll Add/Edit Drawer Form Pagination (`SalonPagedForm.tsx` & `pagedFormLayout.ts`)

Every create, edit, or multi-field sub-feature form inside the Right Split Inspector (`SalonSplitInspector`) uses **`SalonPagedForm`** so forms never require ugly internal vertical scrolling when the drawer height is constrained.

### 2.1 Offscreen Measurement & Deterministic Sequential Bin-Packing

1. **Offscreen Measurement Host:**
   - Renders all `blocks: SalonPagedFormBlock[]` offscreen (`fixed -left-[9999px] top-0 pointer-events-none opacity-0 select-none flex flex-col gap-2.5`) at the exact settled inner drawer width (`measureWidth = Math.floor(viewportRect.width - 32)`, minimum `240px`; transient widths `< 220px` during spring-open animation are ignored).
2. **Available Vertical Body Budget (`computeInspectorBodyBudget` in `pagedFormLayout.ts`):**
   - Resolves the enclosing inspector ceiling (`maxRootHeight = Math.min(cssMax, parentCeiling)`, where `parentCeiling` is `workspaceRoot.clientHeight - 24` or `window.innerHeight - 140`).
   - Subtracts measured `headerChrome` (default `60px`), `footerChrome` (`[data-paged-form-footer="true"]`, default `60px`), vertical padding (`paddingY = 32px`), and optional `topBanner` height (`bannerEl.offsetHeight + 10px`).
   - Adds `+6px` subpixel rounding slack (`rawBodyMax = maxRootHeight - headerChrome - footerChrome - paddingY - bannerHeight + 6`, clamped to `Math.max(180, Math.floor(rawBodyMax))`; fallback `DEFAULT_MAX_BODY_BUDGET = 440`).
3. **Sequential Block Packing (`packPagedFormBlocks`):**
   - Iterates blocks `0..N-1` in strict declaration order using `BLOCK_STACK_GAP_PX = 10`.
   - Whenever adding block `i` (`currentHeight + 10 + h`) exceeds `safeBudget`, starts a new page `[i]`. Never reorders fields.

### 2.2 Paged Form Viewport, Transitions & Pinned Footer Bar

1. **Active Page Crossfade (`AnimatePresence mode="wait"`):**
   - `initial={{ opacity: 0 }}` → `animate={{ opacity: 1 }}` → `exit={{ opacity: 0 }}`
   - `transition={{ duration: 0.12 }}`
   - Block spacing inside active page: `w-full min-w-0 space-y-2.5 [&_.grid>*]:min-w-0` (`p-4` body padding).
2. **Pinned Footer Bar (`[data-paged-form-footer="true"]`):**
   - Geometry: `px-4 py-3 rounded-b-2xl border-t border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-transparent flex items-center justify-between gap-2 shrink-0`.
   - **Left Slot — Page Counter (Shown strictly when `totalPages > 1`):**
     - `<span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums select-none">Page {safePage + 1} of {totalPages}</span>`
   - **Right Slot — Context-Aware Navigation & Submit Buttons (`h-9 rounded-xl`):**
     - **Leading Button (`safePage === 0`):** `[Cancel]` (`h-9 px-3.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700`).
     - **Leading Button (`safePage > 0`):** `[< Back]` (`h-9 px-3.5 rounded-xl text-xs font-semibold border ... inline-flex items-center gap-1` with `<ChevronLeft className="w-3.5 h-3.5" />`).
     - **Trailing Button (`safePage < totalPages - 1`):** `[Next >]` (`h-9 px-4 rounded-xl text-xs font-bold shadow-2xs inline-flex items-center gap-1 bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white` with `<ChevronRight className="w-3.5 h-3.5" />`).
     - **Trailing Button (`safePage === totalPages - 1`):** `[Submit / Save]` (`h-9 px-4 rounded-xl text-xs font-bold shadow-2xs inline-flex items-center gap-1.5 disabled:opacity-50`, showing `<RefreshCw className="w-3.5 h-3.5 animate-spin" />` + `submittingLabel` while saving).

### 2.3 Per-Page Validation Gate & Automatic Earlier-Page Error Jump

- Clicking **`Next`** runs `validateVisiblePage()` (`validateSalonFormContainer(activePageRef.current)`). If any required or formatted field on the current page is invalid, navigation is blocked, the field is focused (`preventScroll: true`), and `SalonValidationPopover` anchors directly to the invalid input.
- Clicking **`Submit`** on the final page validates the active page first, and when `totalPages > 1`, also validates the offscreen `measureHostRef` (`checkHiddenMeasured: true`). If an earlier page's block became invalid, `SalonPagedForm` automatically jumps back to `targetPageIdx` and opens `SalonValidationPopover` on that field after `190ms`.

---

## 3. Unified Header Date Stepper (`SalonHubView.tsx`)

- **Container:** `flex items-center gap-0.5 px-1 py-1 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs`.
- **Step Buttons:** `w-6 h-6 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer shrink-0` (`<ChevronLeft className="w-3.5 h-3.5" />` and `<ChevronRight className="w-3.5 h-3.5" />`).
- **Date Picker Trigger:** `SalonDatePicker` (`px-1.5 py-0.5 rounded-lg text-xs font-semibold tabular-nums`).
- **Step Multipliers:** `±1 day` (default), `±7 days` (Schedule Week scale), `±1 month` (Schedule Month scale).

---

## 4. Smart Stack Widget Scroller Pagination (`WidgetStackDeck.tsx`)

- **Outer Rim Capsule:** `absolute -bottom-3 right-3.5 z-30 flex items-center gap-1.5 px-2 py-0.5 rounded-full select-none transition-opacity duration-150` (`.pillGlassLight/Dark`).
- **Prev / Next Buttons:** `w-4 h-4 rounded-full flex items-center justify-center` (`<ChevronUp className="w-3 h-3" />` / `<ChevronDown className="w-3 h-3" />`).
- **Interactive Pill Dots:** `h-1.5 rounded-full transition-all cursor-pointer` — Active: `w-3.5 bg-[#008069] dark:bg-emerald-400`; Inactive: `w-1.5 bg-slate-300 dark:bg-zinc-600 hover:bg-slate-400`.
- **Counter Label:** `text-[10px] font-semibold tabular-nums px-0.5 text-slate-600 dark:text-zinc-300` (`{safeIndex + 1}/{visibleItems.length}`).
