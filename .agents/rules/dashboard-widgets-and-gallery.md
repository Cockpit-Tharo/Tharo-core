---
trigger: model_decision
description: Container-query Bento Dashboard Widget Grid (DashboardWidgetGrid.tsx, @container widgetgrid 1/2/4 cols at 540px/920px), 4 standardized widget sizes (sm/md/lg/xl), Tier-2 Widget Glass (WidgetGlass.module.css), stationary top-right corner trigger & portal context menu (WidgetWrapper.tsx), Smart Stack Deck (WidgetStackDeck.tsx), and Flush-Left Split-View Widget Gallery (EditWidgetsModal.tsx, 640x548px).
---

# Dashboard Bento Widget Engine, Smart Stacks & Widget Gallery

> **Scope:** Complete technical specification for the macOS Tahoe / iPadOS Bento Dashboard Widget Grid (`DashboardWidgetGrid.tsx`), the 4 standardized widget sizes (`sm`, `md`, `lg`, `xl`), Tier-2 Widget Glass (`WidgetGlass.module.css`), Stationary Corner Options Trigger & Portal Context Menu (`WidgetWrapper.tsx`), Smart Stack Deck (`WidgetStackDeck.tsx`), Live Telemetry & Drill-Down Routing (`useDashboardWidgets.ts`), and the Flush-Left Split-View Widget Gallery (`EditWidgetsModal.tsx`).
>
> **Canonical Sources:** `web/src/components/widgets/DashboardWidgetGrid.tsx`, `web/src/components/widgets/WidgetGlass.module.css`, `web/src/components/widgets/WidgetWrapper.tsx`, `web/src/components/widgets/WidgetStackDeck.tsx`, `web/src/components/widgets/WidgetCardContent.tsx`, `web/src/components/widgets/EditWidgetsModal.tsx`, `web/src/hooks/useDashboardWidgets.ts`.

---

## 1. Container-Query Bento Grid Architecture (`@container widgetgrid`)

The dashboard widget grid uses **CSS Container Queries** (`container-type: inline-size; container-name: widgetgrid`) rather than viewport `@media` queries so it reflows cleanly whenever the left navigation rail (`224px ↔ 56px`), right Google Business Split Inspector (`320px`), or Pipo AI Copilot Drawer (`348px/368px`) opens or closes.

| Container Width (`widgetgrid`) | Grid Columns (`grid-template-columns`) | Grid Gap | Flow Algorithm |
| :--- | :--- | :--- | :--- |
| **Base (`< 540px`)** | `repeat(1, minmax(0, 1fr))` (1 column) | `gap: 14px` | `grid-auto-flow: dense` |
| **Medium (`@container widgetgrid (min-width: 540px)`)** | `repeat(2, minmax(0, 1fr))` (2 columns) | `gap: 14px` | `grid-auto-flow: dense` |
| **Wide (`@container widgetgrid (min-width: 920px)`)** | `repeat(4, minmax(0, 1fr))` (4 columns) | `gap: 16px` | `grid-auto-flow: dense` |

- **Reflow Spring Physics (`GRID_SPRING` in `DashboardWidgetGrid.tsx`):**
  - `{ type: 'spring', stiffness: 400, damping: 32, mass: 0.8 }`
  - Enter: `initial={{ opacity: 0, scale: 0.94 }}` → `animate={{ opacity: 1, scale: 1 }}`
  - Exit: `exit={{ opacity: 0, scale: 0.92 }}`.

---

## 2. Four Standardized Widget Sizes (`sm`, `md`, `lg`, `xl`)

Every widget in `WIDGET_REGISTRY` declares its `supportedSizes` and `defaultSize` from 4 exact size classes defined in `WidgetGlass.module.css`:

| Size Token | Label | Base (`< 540px`) Span & Height | Medium (`>= 540px`) Span & Height | Wide (`>= 920px`) Span & Height |
| :--- | :--- | :--- | :--- | :--- |
| **`sm` (`1×1`)** | `Small (1×1)` | `col: span 1`<br>`height: 186px` | `col: span 1`<br>`height: 186px` | `col: span 1`<br>`height: 190px` |
| **`md` (`2×1`)** | `Medium (2×1)` | `col: span 1`<br>`height: 186px` | `col: span 2`<br>`height: 186px` | `col: span 2`<br>`height: 190px` |
| **`lg` (`2×2`)** | `Large (2×2)` | `col: span 1`<br>`height: 348px` | `col: span 2`, `row: span 2`<br>`height: 386px` | `col: span 2`, `row: span 2`<br>`height: 396px` |
| **`xl` (`4×2`)** | `Wide (4×2)` | `col: span 1`<br>`height: 360px` | `col: span 2`, `row: span 2`<br>`height: 386px` | `col: span 4`, `row: span 2`<br>`height: 396px` |

---

## 3. Tier-2 Optical Widget Glass & 4-Edge Perimeter Bevels (`WidgetGlass.module.css`)

- **Card Geometry:** `relative w-full h-full rounded-[22px] p-3.5 sm:p-4 select-none flex flex-col justify-between transition-transform duration-150` (`cursor-pointer hover:-translate-y-[1px]` when drill-down navigation is enabled).
- **Light Mode (`.widgetCardLight`):**
  - `background: rgba(255, 255, 255, 0.84)`
  - `backdrop-filter: blur(28px) saturate(175%)`
  - `border: 1px solid rgba(15, 23, 42, 0.08)`
  - `box-shadow: 0 10px 30px -8px rgba(15, 23, 42, 0.07), 0 2px 6px -1px rgba(15, 23, 42, 0.04), inset 0 1px 0 0 rgba(255, 255, 255, 0.95), inset 0 -1px 0 0 rgba(15, 23, 42, 0.04), inset 1px 0 0 0 rgba(255, 255, 255, 0.6), inset -1px 0 0 0 rgba(255, 255, 255, 0.6)`.
- **Dark Mode (`.widgetCardDark`):**
  - `background: rgba(32, 32, 37, 0.76)`
  - `backdrop-filter: blur(28px) saturate(175%)`
  - `border: 1px solid rgba(255, 255, 255, 0.11)`
  - `box-shadow: 0 14px 34px -8px rgba(0, 0, 0, 0.55), 0 4px 10px -2px rgba(0, 0, 0, 0.35), inset 0 1px 0 0 rgba(255, 255, 255, 0.16), inset 0 -1px 0 0 rgba(0, 0, 0, 0.45), inset 1px 0 0 0 rgba(255, 255, 255, 0.06), inset -1px 0 0 0 rgba(255, 255, 255, 0.06)`.

---

## 4. Stationary Top-Right Corner Options Trigger & Context Menu (`WidgetWrapper.tsx`)

To prevent edge hover-flicker or layout shift when hovering a widget's top-right corner:

1. **Invisible Corner Hit Bridge (`.widgetHost::before`):**
   - `content: ''; position: absolute; top: -12px; right: -12px; width: 44px; height: 44px; pointer-events: auto; z-index: 25;`
2. **Stationary Circular Trigger Pill (`.cornerOptionBtn`):**
   - Position & Dimensions: `position: absolute; top: -8px; right: -8px; z-index: 40; width: 24px (w-6); height: 24px (h-6); border-radius: 9999px`
   - Zero-Shift Invariant: `transform: none !important; transition: opacity 140ms ease, background-color 140ms ease, color 140ms ease;` (never scales or translates on hover/active).
   - Icon: `<MoreHorizontal className="w-3.5 h-3.5" />`.
   - Also opens on **double-click** anywhere on the widget surface (`onDoubleClick={() => openMenu()}`) or **450ms long-press** on touch devices (`handleTouchStart`).
3. **Portal-Anchored Liquid Glass Context Menu (`createPortal` to `document.body`):**
   - Geometry: `position: fixed; z-index: 120; width: 184px (w-[184px]); border-radius: 16px (rounded-[16px]); padding: 8px (p-2)`
   - Surface: `.popoverGlassLight` (`rgba(255, 255, 255, 0.92)` + `blur(36px) saturate(185%)`) / `.popoverGlassDark` (`rgba(28, 28, 34, 0.92)` + `blur(36px) saturate(185%)`).
   - Menu Controls:
     - Header with widget title (`text-[11.5px] font-semibold`) + close `<X className="w-3 h-3" />`.
     - **Size Segmented Bar (`S | M | L | XL`):** `grid-cols-3` or `grid-cols-4` inside `.segmentedTrackLight/Dark` (`rounded-[10px] p-0.5`), active pill `.segmentedThumbLight/Dark`.
     - **Smart Stack Actions:** `Add Widget to Stack` (`<Layers />`, up to `MAX_SMART_STACK_WIDGETS = 4`) and `Unstack Widget` (`<Unlink />` when `isInStack === true`).
     - **Open Module (`<ArrowUpRight />`):** Navigates directly to `definition.targetSubTab`.
     - **Edit Widgets (`<SlidersHorizontal />`):** Opens the Flush-Left Widget Gallery.
     - **Remove Widget (`<X />`):** Rose destructive action (`text-rose-600 dark:text-rose-400 hover:bg-rose-500/10`).

---

## 5. Smart Stack Deck (`WidgetStackDeck.tsx` & `useDashboardWidgets.ts`)

Multiple widgets (up to `MAX_SMART_STACK_WIDGETS = 4`) can be combined into a single rotatable **Smart Stack** either via **drag-and-drop** onto another widget (`ring-2 ring-teal-500/80 scale-[1.01]` drop target ring) or via `"Add Widget to Stack"` in the widget menu:

1. **Compatible Stack Size Resolution (`resolveCompatibleStackSize`):**
   - Automatically picks a shared `WidgetSize` supported by all stacked widgets using preference order `['lg', 'md', 'sm', 'xl']`. Resizing any widget in a stack resizes all members of that stack in lockstep.
2. **Physical Layered Bottom Lip (`.stackDeckLipLight` / `.stackDeckLipDark`):**
   - Rendered when `visibleItems.length > 1`: `pointer-events-none absolute inset-x-4 -bottom-1.5 h-3 rounded-b-[18px] -z-10`.
3. **Vertical Deck Slide Physics (`DECK_SPRING` & `deckSlideVariants`):**
   - `DECK_SPRING = { type: 'spring', stiffness: 420, damping: 34, mass: 0.8 }`
   - `enter: (direction) => ({ y: direction > 0 ? 34 : -34, scale: 0.95, opacity: 0 })`
   - `center: { y: 0, scale: 1, opacity: 1 }`
   - `exit: (direction) => ({ y: direction > 0 ? -28 : 28, scale: 0.94, opacity: 0 })`
4. **4 Ways to Cycle a Smart Stack:**
   - **Auto-Advance Timer (`5200ms`):** Rotates forward every `5.2s` when `!isHovered`.
   - **Hover Trackpad / Mouse Wheel (`handleWheel`):** Cycles when `isHovered && Math.abs(e.deltaY) >= 18` with a `320ms` debounce cooldown.
   - **Touch Vertical Swipe (`handleTouchEnd`):** Cycles when vertical swipe delta `Math.abs(diff) > 32px`.
   - **Edge-Docked Outer Bottom Rim Scroller Capsule:**
     - Position: `absolute -bottom-3 right-3.5 z-30 flex items-center gap-1.5 px-2 py-0.5 rounded-full select-none transition-opacity duration-150` (`.pillGlassLight/Dark`, visible on hover on desktop, always visible on mobile).
     - Controls: `<ChevronUp className="w-3 h-3" />` prev button + interactive pill dots (`h-1.5 rounded-full`: active `w-3.5 bg-[#008069] dark:bg-emerald-400`, inactive `w-1.5 bg-slate-300 dark:bg-zinc-600`) + `1/N` tabular counter (`text-[10px] font-semibold tabular-nums`) + `<ChevronDown className="w-3 h-3" />` next button.

---

## 6. Live Telemetry Sync & Cross-Module Drill-Down Routing

- **Storage Key & Cross-Tab Broadcast:** Layout persists per vertical in `localStorage` under `tharo_widgets_v3_${vertical}` and broadcasts `new CustomEvent('tharo:widgets-updated', { detail: { vertical } })`.
- **30-Second Telemetry Heartbeat:** `useDashboardWidgets` fetches `/api/widgets/telemetry` on mount, on `timeScope` change, and every `30,000ms` while `!document.hidden`.
- **Interactive Widget Drill-Down (`tharo:widget-drilldown`):**
  - Clicking any navigable widget card dispatches `new CustomEvent('tharo:widget-drilldown', { detail: { vertical, widgetId, targetSubTab } })`:
    - `salon_google_reputation` → Opens the right-hand **Google Business Profile Split Inspector** (`panelKey="google-business-config"`) directly on the Dashboard.
    - `salon_retail_product_depletion` → Navigates to `inventory` and auto-opens the **Reorder Watchlist** (`tharo_salon_open_inventory_alerts`).
    - `salon_loyalty_expiries` / `salon_client_packages` / `salon_loyalty_passes` → Navigates to `loyalty` and selects the `active_packages` sub-page (`tharo_salon_loyalty_target_tab`).
    - All other widgets → Navigates directly to their `targetSubTab` (`schedule`, `waitlist`, `staff`, `invoices`, `expenses`, `pos`, `clients`, `forms`).

---

## 7. Flush-Left Split-View Widget Gallery (`EditWidgetsModal.tsx`)

Clicking the **Edit Widgets** icon in the `52px` Utility Rail (or `"Edit Widgets..."` inside any widget's context menu) opens the macOS Tahoe Split-View Widget Gallery:

- **Position & Dimensions:**
  - Docks flush-left beside the `52px` utility rail over a zero-dimming transparent backdrop (`fixed inset-0 z-50 bg-transparent`):
  - `fixed z-50 inset-x-3 top-14 bottom-4 lg:inset-auto lg:top-[56px] lg:left-[64px] lg:w-[min(640px,calc(100vw-80px))] lg:h-[min(548px,calc(100dvh-72px))] rounded-[24px] overflow-hidden flex flex-col select-none`
- **Material & Spring (`SHEET_SPRING`):**
  - `.gallerySheetLight` (`rgba(246, 247, 249, 0.92)` + `blur(40px) saturate(185%)`) / `.gallerySheetDark` (`rgba(22, 22, 27, 0.92)` + `blur(40px) saturate(185%)`).
  - `SHEET_SPRING = { type: 'spring', stiffness: 440, damping: 36, mass: 0.85 }` (`initial={{ opacity: 0, x: -14, scale: 0.97 }}`).
- **Internal Split Architecture:**
  1. **Top Bar (`px-4 py-3 border-b`):** Title `"Widget Gallery"` + active count badge (`X active`) + search input (`w-44 sm:w-56 pl-7 pr-6 py-1.5 rounded-[10px] text-xs`) + close `<X />`.
  2. **Left Category Sidebar (`hidden sm:flex w-[176px] shrink-0 flex-col justify-between border-r p-2.5`):**
     - Category pills (`All Widgets`, `Revenue & Finance`, `Operations & Queue`, `Team & Productivity`, `Inventory & Alerts`, `Growth & Reputation`) with item counts.
     - Bottom 2-Step Reset Footer: Clicking `Reset Defaults` switches to a rose confirmation pill (`Confirm Reset?`, auto-canceling after `2600ms`).
  3. **Right Pane (`flex-1 overflow-y-auto p-4 space-y-4`):**
     - **Interactive Live Size Spotlight Card:** Previews the selected widget with real telemetry across `Small (1×1) | Medium (2×1) | Large (2×2) | Wide (4×2)` size pills and a primary `+ Add Widget` / `Active on Dashboard (Remove)` toggle button.
     - **2-Column Widget Catalog Grid (`grid-cols-1 sm:grid-cols-2 gap-2.5`):** Cards display category icon, title, description, supported size badges (`S/M/L/XL`), and instant `+ Add` / `Added` action buttons.
