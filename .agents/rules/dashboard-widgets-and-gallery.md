---
trigger: model_decision
description: Hero Command Cluster (@[780px]/herogrid, 4 role-adaptive hero cards, Smart Stack cascade w=288 z-[215]) + Bento Widget Grid (@container widgetgrid 1/2/4 cols, sm/md/lg/xl, Tier-2 WidgetGlass, z-[210] menu no X, horizontal swipe StackDeck, StackPickerModal w=304 z-[215], and desktop/mobile EditWidgetsModal).
---

# Dashboard Widgets and Gallery

> **Section:** Dashboard & Data Visualization
> **Platforms / Scope:** Universal Tharo OS Core (`components/widgets/{DashboardWidgetGrid,WidgetWrapper,WidgetStackDeck,StackPickerModal,EditWidgetsModal,WidgetRegistry,WidgetGlass.module.css}`, `useDashboardWidgets.ts`)

Container-query Bento Dashboard architecture (`Hero Command Cluster` + `@container widgetgrid`), 4 standardized widget sizes (`sm/md/lg/xl`), Tier-2 Widget Glass, stationary corner options menu (`z-[210]`), horizontal-swipe Smart Stack Decks (`max 4`), left-cascading `StackPickerModal` (`z-[215]`), and responsive Flush-Left Split-View / Mobile-Sheet Widget Gallery (`EditWidgetsModal`).

---

## 1. Hero Command Cluster & Bento Widget Grid (`@container widgetgrid`)

1. **Hero Command Cluster (Optional Top Workspace Band):**
   - Uses 12-column `@[780px]/herogrid` CSS container supporting `half` (6 cols), `full` (12 cols), or up to `4`-card Hero Smart Stacks (`z-[210]` context menu + `z-[215]` `w=288` stack cascade). Hero cards stay strictly separated from general lower Bento widgets.
   - Standardizes 4 vertical-configurable operational roles (Funnel Conversion, Live Queue/Floor, Role-Adaptive Margin vs Staff Shift Load Gauge, and Revenue Rescue Timeline).
2. **Bento Grid (`DashboardWidgetGrid.tsx`, `WidgetGlass.module.css:143-170`):**
   - Uses `@container widgetgrid` (`grid-auto-flow: dense`, **no drag-and-drop grid sorting / `GRID_SPRING`**—reordering & stacking live cleanly inside `EditWidgetsModal` and `StackPickerModal`):
     - Base (`< 540px`): `repeat(1, minmax(0, 1fr))`, `gap: 14px`
     - Medium (`>= 540px`): `repeat(2, minmax(0, 1fr))`, `gap: 14px`
     - Wide (`>= 920px`): `repeat(4, minmax(0, 1fr))`, `gap: 16px`
3. **Four Standardized Widget Sizes:**
   - `sm` (`1×1`): `col 1`, `min-height: 186px` (`190px` at `>= 920px`)
   - `md` (`2×1`): `col 2` (`>= 540px`), `min-height: 186px` (`190px` at `>= 920px`)
   - `lg` (`2×2`): `col 2, row 2`, `348px` -> `386px` -> `396px`
   - `xl` (`4×2`): `col 4, row 2` (`>= 920px`), `360px` -> `386px` -> `396px`
4. **Tier-2 Optical Widget Glass (`WidgetGlass.module.css`):**
   - `.widgetCardLight`: `rgba(255,255,255,0.84 -> 0.92)`, `blur(28px) saturate(175%)`, `1px` border `rgba(15,23,42,0.06)`.
   - `.widgetCardDark`: `rgba(32,32,37,0.76 -> 0.84)`, `blur(28px) saturate(175%)`, 4-edge specular inset bevels + `rgba(0,0,0,0.32)` elevation.
   - Inner sub-tiles use `.subTileLight` (`rgba(248,250,252,0.88)`) / `.subTileDark` (`rgba(255,255,255,0.055)`). `< 1024px` / coarse pointer strips heavy widget blur for 60fps scrolling.

---

## 2. Stationary Corner Trigger (`z-[210]`), Smart Stacks & `StackPickerModal` (`z-[215]`)

- **Corner Menu (`WidgetWrapper.tsx:310-372`):**
  - `44×44px` `.widgetHost::before` bridge behind stationary `24×24px` (`.tahoe-touch-target` on mobile) `.cornerOptionBtn` (`top: -8px; right: -8px; transform: none;`). Also opens on widget double-click or `450ms` touch long-press.
  - Menu portals at **`zIndex: 210`**, `w-[min(228px,calc(100vw-24px))] sm:w-[192px] rounded-[16px] p-2` (`.popoverGlassLight/Dark`). Header renders widget title **without a redundant `<X />` button**; houses segmented Size selector (`S/M/L/XL` or 2-step Phone Small/Large), `Add Widget to Stack`, `Unstack`, `Open Module` (single clean `onNavigateSubTab` drilldown), `Edit Widgets`, and destructive `Remove`.
- **Smart Stack Deck (`WidgetStackDeck.tsx`, max `4` items):**
  - Physical bottom rim `.stackDeckLipLight/Dark` (`rounded-b-[18px]`). Slides via `DECK_SPRING` (`420 / 34 / 0.8`).
  - **4 Cycling Interactions:** Auto-advance timer (`5200ms`, paused on hover), trackpad mouse wheel (`|deltaY| >= 18`, `320ms` debounce), **horizontal-predominant touch swipe (`|dx| > 36 && |dx| > |dy| * 1.2`)** so vertical page scroll never hijacks stacks, and bottom-right rim capsule (`<ChevronUp/Down>`, interactive dots, `{safeIndex+1}/{len}`).
- **`StackPickerModal.tsx` (`zIndex: 215`):**
  - Left-cascading floating sheet (`width: 304` anchored beside active menu with `8px` gutter via `computeLeftCascadePosition`, `gap` matches `.gallerySheetLight/Dark`), filtering strictly by **matching current widget size (`S->S`, `M->M`, `L->L`, `XL->XL`)**.

---

## 3. Responsive Widget Gallery (`EditWidgetsModal.tsx`)

- **6 Canonical Sections (`WIDGET_SECTIONS`):** `all`, `pulse`, `operations`, `financials`, `analytics`, `compliance`. Supports preset layout templates and smart stack presets.
- **Responsive Geometry (`EditWidgetsModal.tsx:415-465`):**
  - **Desktop `lg+` (`z-50`):** `lg:top-[56px] lg:left-[64px] lg:w-[min(640px,calc(100vw-80px))] lg:h-[min(548px,calc(100dvh-72px))] rounded-[24px]` over transparent backdrop, sliding `x: -18 -> 0` (`SHEET_SPRING 440/36/0.85`). Includes `176px` left category sidebar + right `Gallery | Active & Stacks` showcase with live scaled preview & `2600ms` 2-step `Reset Defaults`.
  - **Mobile & Tablet `< 1024px` (`z-[120]`):** Swipeable bottom sheet (`rounded-t-[24px]`, `min-h-[32px]` grabber, `offset.y > 90`) or centered tablet dialog over unblurred `bg-black/[0.20] dark:bg-black/[0.38]` scrim (`h-[min(75dvh,...)]`, `safe-area-inset-bottom` clearance).

> **Current Code Note (Salon Canonical Inventory):** `WidgetRegistry.ts` defines `21` Salon Bento widgets (`18` Standard/Staff+Admin/SuperAdmin + `1` Multi-Branch `salon_cross_branch_footfall`), `3` preset stacks, and `3` layout presets, hydrated via `tharo_widgets_v7_salon` and `GET /api/salon/widgets-telemetry`. *(See [telemetry-and-analytics.md](./telemetry-and-analytics.md) for polling & event-sync rules.)*

---

## Related Guidelines

- [telemetry-and-analytics.md](./telemetry-and-analytics.md)
- [headers-and-kpi-widgets.md](./headers-and-kpi-widgets.md)
- [inspector-drawers.md](./inspector-drawers.md)
- [motion-and-animations.md](./motion-and-animations.md)
- [liquid-glass-and-materials.md](./liquid-glass-and-materials.md)
