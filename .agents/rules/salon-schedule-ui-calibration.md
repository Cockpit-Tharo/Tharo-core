# Salon Schedule 9.5/10 UI, Motion & Interaction Calibration Standard

This document codifies the exact spatial placement, window choreography, surface opacities, micro-animations, button movements, custom pickers, and optimistic mutation flows engineered into [SalonScheduleView.tsx](file:///Users/himanklalani/Projects/tharo-core/web/src/components/salon/schedule/SalonScheduleView.tsx) and its shared primitives under [web/src/components/salon/shared/](file:///Users/himanklalani/Projects/tharo-core/web/src/components/salon/shared/).

Use this specification as the **calibration benchmark** whenever building, auditing, or upgrading any other Salon OS page (`Dashboard`, `Services`, `Clients`, `Staff`, `POS`, `Invoices`, `Inventory`, `Expenses`, `Waitlist`, `Loyalty`, `Reviews`, `Forms`) so every module matches the same 9.5/10 tactile feel.

- **Mandatory Co-Constraints**: Every pattern in this guide operates in strict compliance with [ui-design-rules.md](file:///Users/himanklalani/Projects/tharo-core/.agents/rules/ui-design-rules.md) and [macos-tahoe-design-standard.md](file:///Users/himanklalani/Projects/tharo-core/.agents/rules/macos-tahoe-design-standard.md).

---

## 1. Macro Window & Spatial Architecture (How Widgets & Panels Sit Together)

The page is structured so that opening or closing side panels never causes jarring vertical jumps or crushes top-level summary metrics:

1. **Outer Viewport Container**:
   - `animate-in fade-in duration-200 lg:flex-1 lg:h-full lg:min-h-0 lg:flex lg:flex-col lg:overflow-hidden @container`
   - Wrapped in `<MotionConfig reducedMotion="user">` so all Framer Motion springs automatically respect OS accessibility preferences.
2. **Stationary Full-Width KPI Strip Above the Split Workspace ([SalonKpiStrip.tsx](file:///Users/himanklalani/Projects/tharo-core/web/src/components/salon/shared/SalonKpiStrip.tsx))**:
   - Placed **above** the tri-pane split workspace (`shrink-0 overflow-hidden`), never inside the center column.
   - Inner padding `pt-1 px-0.5 pb-3 lg:pb-3.5` prevents `1px` top borders, rounded corners, and `hover:-translate-y-[1px]` card lifts from clipping inside `overflow-hidden`.
   - Expands and collapses smoothly when toggled from the top hub bar (`height: 0 -> 'auto'`, `opacity: 0 -> 1`, `duration: 0.2s`, `ease: [0.22, 1, 0.36, 1]`).
3. **Tri-Pane Adaptive Lower Workspace**:
   - Container: `relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden w-full min-w-0`
   - **Left Pane**: [SalonAdaptiveFilterDrawer](file:///Users/himanklalani/Projects/tharo-core/web/src/components/salon/shared/SalonToolbarPrimitives.tsx#L251-L385) (`width: 252px`, `marginRight: 14px` when docked).
   - **Center Pane**: `flex-1 min-w-0 w-full @container lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3` containing:
     1. Single-row [SalonToolbarBar](file:///Users/himanklalani/Projects/tharo-core/web/src/components/salon/shared/SalonToolbarPrimitives.tsx#L399-L453) (`shrink-0`, `z-30`).
     2. Main content surface (`bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden lg:flex-1 lg:min-h-0 lg:flex lg:flex-col`).
   - **Right Pane**: [SalonSplitInspector](file:///Users/himanklalani/Projects/tharo-core/web/src/components/salon/shared/SalonSplitInspector.tsx) (`ml-3 shrink-0 rounded-2xl overflow-hidden z-30`).
     - Sizing tiers:
       - `compact`: `w-[288px] xl:w-[310px] max-w-[33vw]`
       - `standard`: `w-[312px] xl:w-[344px] max-w-[35vw]` (used for `details`, `complete`, `holidays`, `dispatch`)
       - `wide`: `w-[336px] xl:w-[372px] max-w-[37vw]` (used for `booking`)

---

## 2. Window Behavior & 3-Mode Drawer Choreography ([useAdaptiveWorkspaceLayout.ts](file:///Users/himanklalani/Projects/tharo-core/web/src/hooks/useAdaptiveWorkspaceLayout.ts))

Both drawers continuously observe `#salon-os-workspace` width, viewport breakpoint (`min-width: 1024px`), and Pipo AI drawer state (`data-pipo-open="true"`), transitioning seamlessly across three physical modes:

| Workspace Condition | Left Filter Drawer Mode | Right Inspector Mode | Window Behavior |
| :--- | :--- | :--- | :--- |
| **Spacious Desktop** (`>= 1060px` right / `>= 1020px` left, Pipo AI closed) | `docked` (inline push rail, `252px` + `14px` gap) | `docked` (inline push split, `312–372px` + `12px` gap) | Both drawers can dock simultaneously side-by-side without dimming or covering the center canvas. |
| **Constrained Desktop** (`< 1060px` or Pipo AI open, desktop `>= 1024px`) | `overlay` (floating top-left glass panel at `top-[58px] left-0 w-[264px] z-40`) | `floating` (portaled top-right Layer-0 glass panel at `top-3 right-3 w-[360px] z-[45]`) | Detaches from flex layout so the center table/calendar never crushes horizontally. Zero backdrop scrim dimming. |
| **Narrow Coexistence Guard** (`workspaceWidth < 700px`) | Auto-closes when floating right inspector opens | `floating` | `notifyFloatingInspectorOpened('salon-os-workspace')` fires `tharo-workspace-inspector-opened` so floating left filters auto-dismiss instead of colliding. |
| **Mobile & Tablet** (`< 1024px` right inspector / `< 680px` left filter) | `mobile` (portaled bottom sheet, `max-h-[84dvh] z-[100]`) | `sheet` (portaled bottom sheet, `max-h-[86dvh] z-[100]`) | Swipe-to-dismiss Apple HIG sheet with top grabber (`w-9 h-1 rounded-full`), `drag="y"`, `dragElastic={{ top: 0, bottom: 0.45 }}`, dismissing on `offset.y > 90` or `velocity.y > 500`. |

### Keyboard & Outside-Click Dismissal Discipline
- Pressing `Escape` closes the topmost active popover first (`SalonSelect`, `SalonDatePicker`, `SalonTimePicker`, `SalonValidationPopover`, stylist status menu, or month `+N more` popover), and then closes the active side inspector or filter overlay.
- Floating filter overlays ignore pointer-downs on `[data-salon-filters-toggle="true"]` and `[data-adaptive-right-inspector="true"]` so users can interact with the right inspector or toggle button without accidental premature dismissal.

---

## 3. Exact Surface Opacities, Blur Recipes & Elevation Feel

Every floating or structural layer uses a calibrated opacity and blur pairing so depth is perceived through translucency and specular borders rather than heavy drop shadows or prohibited gradients:

| UI Surface | Light Mode Surface & Opacity | Dark Mode Surface & Opacity | Blur / Saturation | Border & Shadow Recipe | Z-Index & Corner Radius |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Upper Toolbar (`SalonToolbarBar`)** | `bg-white/88` | `dark:bg-[#14151a]/88` | `backdrop-blur-xl` | `border-slate-200/80 dark:border-white/10 shadow-2xs` | `z-30`, `rounded-2xl` |
| **Docked Left Filter Rail** | `bg-[#eef1f6]/95` | `dark:bg-[#14161c]/95` | None (solid high-opacity matte rail) | `border-slate-200/80 dark:border-white/10 shadow-2xs` | `z-20`, `rounded-2xl` |
| **Floating Left Filter Overlay** | `bg-[#f8fafc]/98` | `dark:bg-[#181920]/98` | `backdrop-blur-2xl` | `border-slate-200/95 dark:border-white/15` + `shadow-[0_16px_40px_rgba(15,23,42,0.14),0_2px_8px_rgba(15,23,42,0.06)]` (`dark:shadow-[0_20px_48px_rgba(0,0,0,0.6)]`) | `z-40`, `rounded-2xl` |
| **Docked Right Split Inspector** | `bg-white/95` | `dark:bg-[#14151a]/95` | `backdrop-blur-xl` | `border-slate-200/80 dark:border-white/15 shadow-2xs` | `z-30`, `rounded-2xl` |
| **Floating Right Split Inspector** | `bg-white/96` | `dark:bg-[#14151a]/96` | `backdrop-blur-2xl` | `border-slate-200/95 dark:border-white/15` + directional top highlight `shadow-[inset_0_1px_0_rgba(255,255,255,0.96),-12px_16px_42px_rgba(15,23,42,0.16)]` (`dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16),-16px_20px_48px_rgba(0,0,0,0.62)]`) | `z-[45]`, `rounded-2xl` |
| **Inspector Pinned Footer (`SalonPagedForm`)** | `bg-white/60` | `dark:bg-transparent` | Inherits parent blur | `border-t border-slate-200/80 dark:border-white/10` | `rounded-b-2xl` (eliminates sharp bottom corner bleed) |
| **Portaled Menus & Pickers (`TAHOE_GLASS_MENU_SURFACE`)** | `bg-white/75` | `dark:bg-[#1C1C22]/75` | `backdrop-blur-2xl backdrop-saturate-180` | `border-slate-200/80 dark:border-white/15` + `shadow-[0_16px_40px_rgba(15,23,42,0.16),0_2px_8px_rgba(15,23,42,0.06)]` (`dark:shadow-[0_20px_48px_rgba(0,0,0,0.62)]`) | `z-[220]`–`z-[260]`, `rounded-2xl` |
| **Month `+N more` Agenda Popover** | `rgba(255, 255, 255, 0.86)` | `rgba(34, 34, 40, 0.82)` | `blur(36px) saturate(180%)` | 4-edge directional `inset` specular bevel + `0 18px 42px rgba(15,23,42,0.14)` | `z-50`, `rounded-[20px]` |
| **Segmented Track (`.salon-tahoe-track`)** | `rgba(15, 23, 42, 0.055)` | `rgba(255, 255, 255, 0.08)` | `blur(16px) saturate(150%)` | `1px solid rgba(255,255,255,0.72)` (Dark `0.12`) | `rounded-full p-0.5` |
| **Segmented Active Thumb (`.salon-tahoe-thumb`)** | `rgba(255, 255, 255, 0.68)` | `rgba(255, 255, 255, 0.11)` | `blur(16px) saturate(170%)` | `1px solid rgba(255,255,255,0.88)` (Dark `0.18`) + `0 2px 8px rgba(15,23,42,0.08)` | `rounded-full` |
| **Confirmation Modal (`SalonConfirmDialog`)** | Backdrop: `bg-slate-950/35` <br>Card: `bg-white/95` | Backdrop: `bg-slate-950/35` <br>Card: `dark:bg-slate-900/95` | Backdrop: `backdrop-blur-xs` <br>Card: `backdrop-blur-xl` | `border-slate-200/85 dark:border-white/15 shadow-2xl` | `z-50`, `rounded-2xl` |
| **Mobile Bottom Sheet Backdrop & Card** | Backdrop: `bg-black/25` <br>Card: `bg-white/96` (or `bg-[#f4f6fa]/97`) | Backdrop: `bg-black/25` <br>Card: `dark:bg-[#14151a]/96` | Backdrop: `backdrop-blur-[2px]` <br>Card: `backdrop-blur-xl` | `border-t border-x border-slate-200/90 dark:border-white/15 shadow-2xl` | `z-[100]`, `rounded-t-[24px]` |
| **Validation Callout (`SalonValidationPopover`)** | `bg-white/95` | `dark:bg-slate-900/95` | `backdrop-blur-xl` | `border-slate-200/90 dark:border-white/15 shadow-[0_12px_32px_rgba(15,23,42,0.14)]` | `z-[9999]`, `rounded-2xl` |
| **Holiday / Closed Column Overlay** | `bg-slate-100/82` | `dark:bg-[#121216]/82` | `backdrop-blur-[1.5px]` | Muted surface fill `rgba(241, 245, 249, 0.88)` Light / `rgba(15, 23, 42, 0.58)` Dark | `z-[6]` |

---

## 4. Micro-Animations, Springs & Transition Timing Catalog

Never use arbitrary bounce springs or slow `300ms+` fades that make operational software feel sluggish. Use these exact timings:

1. **Primary Tahoe Deceleration Curve (`ease: [0.22, 1, 0.36, 1]`)**:
   - **Right Inspector Docked Slide**: `initial={{ opacity: 0, x: 16 }}` $\rightarrow$ `animate={{ opacity: 1, x: 0 }}` $\rightarrow$ `exit={{ opacity: 0, x: 12 }}` over **`0.16s`**.
   - **Right Inspector Floating Overlay Slide**: `initial={{ opacity: 0, x: 20, scale: 0.99 }}` $\rightarrow$ `animate={{ opacity: 1, x: 0, scale: 1 }}` $\rightarrow$ `exit={{ opacity: 0, x: 16, scale: 0.99 }}` over **`0.16s`**.
   - **Left Filter Docked Rail Width Morph**: `initial={{ width: 0, marginRight: 0, opacity: 0, x: -12 }}` $\rightarrow$ `animate={{ width: 252, marginRight: 14, opacity: 1, x: 0 }}` over **`0.20s`**.
   - **Left Filter Floating Overlay Drop**: `initial={{ opacity: 0, y: -6, scale: 0.985 }}` $\rightarrow$ `animate={{ opacity: 1, y: 0, scale: 1 }}` over **`0.16s`** (`origin-top-left`).
   - **Filter Sidebar Disclosure Accordion (`SalonFilterDisclosureSection`)**: `height: 0 <-> 'auto'`, `opacity: 0 <-> 1` over **`0.18s`** with chevron `rotate-180` (`duration-200`).
   - **KPI Strip Show/Hide (`SalonKpiStrip`)**: `height: 0 <-> 'auto'`, `opacity: 0 <-> 1` over **`0.20s`**.
   - **Confirm Dialog Card (`SalonConfirmDialog`)**: Backdrop fade **`0.14s`**; dialog card `scale: 0.96 -> 1, y: 6 -> 0` over **`0.16s`**.
2. **Stationary Outer Shell + `0.12s` Inner Content Crossfade (`AnimatePresence mode="wait"`)**:
   - When the Right Inspector is already open and the user switches panels (`booking` $\leftrightarrow$ `details` $\leftrightarrow$ `complete` $\leftrightarrow$ `holidays` $\leftrightarrow$ `dispatch`), or switches pages inside `SalonPagedForm`, or switches `Day | Week | Month` calendar scales:
   - The outer container **does not re-slide**. Only the inner `<motion.div key={panelKey}>` crossfades (`initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}`).
3. **Calibrated Springs**:
   - **Segmented Pill Gliding (`TAB_SPRING`)**: `{ type: 'spring', stiffness: 500, damping: 36 }` on `<motion.span layoutId={layoutId} className="absolute inset-0 rounded-full salon-tahoe-thumb" />`.
   - **Mobile Bottom Sheet (`SALON_INSPECTOR_SPRING` / `SALON_FILTER_RAIL_SPRING`)**: `{ type: 'spring', stiffness: 420, damping: 36, mass: 0.85 }`.
   - **Month `+N more` Overflow Popover (`POPOVER_SPRING`)**: `{ type: 'spring', stiffness: 460, damping: 36, mass: 0.8 }`.
4. **Portaled Popover & Dropdown Entrance**:
   - `animate-in fade-in zoom-in-95 duration-100` (used on `SalonDatePicker`, `SalonTimePicker`, client autocomplete, stylist status menu) or `duration-120` (`CompactSegmentedLayersButton`, `SalonToolbarOverflowMenu`).
5. **Live Status Text Shimmer (`.salon-active-shimmer-teal`)**:
   - Instead of prohibited pulsing green status dots, live floor states (`"On Chair"`, `"2 Active"`) apply a `2.4s linear infinite` text-clipped gradient shimmer (`#0f766e -> #14b8a6 -> #0f766e` in Light Mode; `#5eead4 -> #ffffff -> #5eead4` in Dark Mode).

---

## 5. Button Movements, Progressive Toolbar Compaction & Interactive Flows

### 5.1 Four-Stage Progressive Toolbar Compaction
`SalonScheduleView` measures live toolbar width via `SalonToolbarBar`'s `ResizeObserver` (`effectiveToolbarWidth`) and compacts controls in a deliberate priority order so the bar **never wraps to two lines** and **never clips**:

1. **Full Width (`effectiveToolbarWidth >= 860px`)**:
   - Displays inline live context counts (`"8 Booked · 2 Active"`, `"42 booked in Nov · 4 off"`).
2. **Stage 1 Compaction (`< 820px` when right inspector is open, `< 720px` when closed)**:
   - The `Day | Week | Month` segmented control morphs into [CompactSegmentedLayersButton](file:///Users/himanklalani/Projects/tharo-core/web/src/components/shared/ToolbarCompactContext.tsx#L43-L210) (`h-8 w-8 rounded-xl` with `<Layers />` icon):
     - **Single-click** (`200ms` disambiguation timer): opens a portaled Tahoe glass menu with an active checkmark.
     - **Double-click**: cancels the timer, closes the menu, and cycles immediately to the next option (`Day` $\rightarrow$ `Week` $\rightarrow$ `Month` $\rightarrow$ `Day`).
3. **Stage 2 Compaction (`< 780px` when right inspector is open, `< 640px` when closed)**:
   - `SalonToolbarPrimaryButton` (`+ Book Appointment`) drops its text label and becomes a crisp `h-8 w-8 px-0 rounded-xl` icon-only `+` button with instant `data-tahoe-tooltip`.
   - `SalonFiltersToggleButton` (`< 760px` open / `< 660px` closed) drops the `"Filters"` text label, retaining its icon (`PanelLeftOpen` / `PanelLeftClose` or `Funnel` / `X`) and active filter count badge.
   - `SalonToolbarSearch` collapses to an `h-8 w-8 rounded-xl` `<Search />` icon trigger when empty; clicking it or pressing `/` expands it inline (`w-44 @[520px]:w-52`) and auto-collapses on blur if empty.
4. **Stage 3 Compaction (`< 430px`)**:
   - Secondary utility icon buttons (`Send Booking Link`, `Holidays & Off-Days`, `Refresh`) and the `Table | Calendar` view toggle collapse into [SalonToolbarOverflowMenu](file:///Users/himanklalani/Projects/tharo-core/web/src/components/salon/shared/SalonToolbarPrimitives.tsx#L675-L880) (`...` 3-dots trigger opening a portaled `TAHOE_GLASS_MENU_SURFACE` menu).

### 5.2 Symmetric Toggle-Close Behavior on Every Panel Trigger
- Every button that opens an inspector panel acts as a **symmetric toggle**:
  - Clicking `+ Book Appointment` when `activeSidePanel === 'booking'` calls `closeAllPanels()`.
  - Clicking `Send Booking Link` when `activeSidePanel === 'dispatch'` calls `closeAllPanels()`.
  - Clicking `Holidays & Off-Days` when `activeSidePanel === 'holidays'` calls `closeAllPanels()`.
  - Clicking the same appointment card/row when `activeSidePanel === 'details' && selectedAppointment?._id === appt._id` calls `closeAllPanels()`.
- While active, toolbar icon buttons display `bg-slate-900/10 dark:bg-white/14 text-slate-950 dark:text-white` and the primary button displays `ring-2 ring-teal-500/35 ring-offset-1`, with their tooltip dynamically updating from `"Book Appointment"` to `"Close Book Appointment"`.

### 5.3 Interactive KPI Cards (`SalonKpiCard`)
- KPI cards are never dead display boxes:
  - Hovering lifts the card by `1px` (`hover:-translate-y-[1px] hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-xs transition-all duration-150`) and reveals a top-right `<ArrowUpRight />` icon (`opacity-0 group-hover:opacity-75 transition-opacity`).
  - Clicking **Day's Bookings** switches `viewMode` to `'table'` and resets `statusFilter` to `'all'`.
  - Clicking **On Chair Now** switches `viewMode` to `'table'` and toggles `statusFilter` between `'in_chair'` and `'all'`, highlighting the card with `isActive` (`bg-slate-900/[0.035] dark:bg-white/[0.07] border-slate-300/95`).
  - Clicking **Est. Day Value** or **Team Coverage** dispatches `new CustomEvent('tharo:widget-drilldown', { detail: { vertical: 'salon', targetSubTab: 'invoices' | 'staff' } })` to navigate directly to the corresponding module.

### 5.4 Filter Sidebar Selection Pills & Disclosure Summaries
- Inside `SalonAdaptiveFilterDrawer`, active filter rows use a tactile elevated glass recipe rather than flat colored fills:
  - **Active Filter Row**: `bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]`
  - **Inactive Filter Row**: `text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]`
  - Clicking an already-selected stylist in the sidebar toggles the filter back to `'all'`.
  - When a `SalonFilterDisclosureSection` is collapsed, its active value remains visible on the right next to the chevron (`summary={!openFilterSections.stylist && stylistFilter !== 'all' ? stylistFilter : undefined}`).

### 5.5 Calendar Grid Quarter-Hour Hover Choreography & Smart Duration Fitting
- Inside [CalendarProportionalColumn](file:///Users/himanklalani/Projects/tharo-core/web/src/components/shared/calendar/CalendarGridPrimitives.tsx#L94-L277):
  - Each hour row (`HOUR_ROW_HEIGHT_PX`) is divided into four `15-minute` interactive snap bands (`:00`, `:15`, `:30`, `:45`), with a dashed half-hour midline (`border-b border-dashed border-slate-200/75 dark:border-white/[0.08]`).
  - **Resting State**: Empty hours show a centered `+ Book 10:00` label (`opacity-100 group-hover/hour:opacity-0 transition-opacity duration-100`).
  - **Hover State**: Moving the cursor across the four quarter-hour bands highlights the hovered band (`hover:bg-teal-500/[0.08] dark:hover:bg-teal-400/[0.12]`) and fades in a floating capsule (`opacity-0 group-hover/qslot:opacity-100 duration-100 bg-white/95 dark:bg-[#1E1E24]/95 border border-teal-500/35 text-teal-700 dark:text-teal-300 shadow-2xs`) showing `+ Book 10:15` (plus open stylist count in Week view).
  - **Click Action**: Computes `computeSmartSlotDuration` against the stylist's next occupied interval so clicking a `30m` gap before an existing booking automatically pre-fills a `30m` duration instead of causing an immediate overlap error.
  - **Right-Edge Lane Gutter**: Overlapping appointments split into parallel lanes with a `6px` right gutter on the rightmost lane (`width: calc(${widthPct}% - ${3 + rightGap}px)`) so underlying quarter-hour slots remain clickable even during busy hours.

### 5.6 Two-Tier Time Selection (`Hourly Jump Availability` + `QuarterHourIntervalPicker`)
Inside the Booking Inspector, time selection combines macro hour scanning with micro 15-minute snapping:
1. **Hourly Jump Grid (`grid-cols-4 md:grid-cols-5 gap-1.5`)**:
   - **All 4 quarters busy / closed / past**: Rendered as a non-clickable `div` with `line-through cursor-not-allowed bg-slate-100/60 dark:bg-slate-800/30 text-slate-400/70`.
   - **Partially booked hour** (some quarter busy, at least one quarter open for the service duration): Rendered in soft teal (`bg-teal-50/70 dark:bg-teal-950/35 text-teal-800 dark:text-teal-200 border-teal-300/80`) — clicking automatically jumps `timeStr` to `firstOpenInHour` (e.g. clicking `14:00` when `14:00–14:30` is busy jumps directly to `14:30`).
   - **Fully open hour**: `bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-400`.
   - **Currently active hour**: High-contrast monochrome (`bg-slate-900 text-white dark:bg-white dark:text-slate-900`).
2. **Quarter-Hour Interval Picker (`grid-cols-4 gap-1.5`)**:
   - Displays the 4 quarter slots (`:00`, `:15`, `:30`, `:45`) for the active hour alongside a live range readout (`14:30 – 15:00 (30m)`).
   - Active quarter: `bg-teal-600 text-white border-teal-600`.
   - Busy/overlapping quarter: `bg-rose-50/70 dark:bg-rose-950/30 border-rose-200/80 text-rose-700 dark:text-rose-300`.

---

## 6. Viewport-Budget Zero-Scroll Paged Forms & Custom Pickers

### 6.1 Dynamic Height-Budget Bin Packing ([SalonPagedForm.tsx](file:///Users/himanklalani/Projects/tharo-core/web/src/components/salon/shared/SalonPagedForm.tsx))
- Forms inside `SalonSplitInspector` never force the user to scroll a tall cramped sidebar:
  - Offscreen `measureHostRef` renders all blocks at the settled drawer inner width (`viewportRect.width - 32`, ignoring transient spring widths `< 220px`).
  - `computeInspectorBodyBudget` + `packPagedFormBlocks` pack as many logical field blocks per page as fit within the available height budget (`BLOCK_STACK_GAP_PX = 10px`).
  - When all blocks fit on 1 page, the footer shows `[Cancel] + [Submit]`.
  - When blocks span multiple pages, the footer displays `Page 1 of 2` (`tabular-nums`) on the left and morphs `[Cancel] + [Next >]` on Page 1 into `[< Back] + [Confirm ₹Price]` on the final page.
  - **Cross-Page Validation Recovery**: If an earlier page has an invalid input on submit, `SalonPagedForm` automatically sets `pageIndex` to that page, waits `190ms` for the page transition, focuses the invalid element (`preventScroll: true`), and anchors [SalonValidationPopover](file:///Users/himanklalani/Projects/tharo-core/web/src/components/salon/shared/SalonValidationPopover.tsx) (`z-[9999]`) directly above or below the field instead of showing browser-native orange OS tooltips.

### 6.2 Custom Tahoe Form Pickers (Zero Native Browser Popups)
All dropdowns, date inputs, and time inputs use portaled `TAHOE_GLASS_MENU_SURFACE` popovers (`z-[260]`):
- **[SalonSelect.tsx](file:///Users/himanklalani/Projects/tharo-core/web/src/components/salon/shared/SalonSelect.tsx)**:
  - **Adaptive Wider Menu Geometry**: Narrow 2-column triggers (`rect.width ~ 145px`) never truncate long option labels in the open menu. The portaled menu expands to `w-max` (`minWidth = max(rect.width, 190px)`, `maxWidth = min(window.innerWidth - 24, max(460px, rect.width))`), wrapping paragraph-length options cleanly across up to 2 lines (`line-clamp-2 break-words`) while clamping `left` inside the viewport (`12px` margin).
  - Auto-flips upward (`bottom: window.innerHeight - rect.top + 4`) when space below is smaller than estimated menu height and space above is larger.
  - Full keyboard support (`ArrowDown`, `ArrowUp`, `Home`, `End`, `Enter`, `Space`, `Escape`, and 500ms typeahead character matching).
- **[SalonDatePicker.tsx](file:///Users/himanklalani/Projects/tharo-core/web/src/components/salon/shared/SalonDatePicker.tsx)**:
  - Fixed `282px` width portaled calendar with instant `days` $\leftrightarrow$ `months` view toggle, disabled prev/next month chevrons when bounded by `min` / `max`, and a footer row with `Today` and `Clear` (or today's date readout when `required`).
  - **Semantic Date Cell States**:
    - Past / out-of-range dates (`cell.iso < min`): `text-slate-300 dark:text-white/25 cursor-not-allowed`.
    - Full-day holiday / weekly off (`isClosed`): `bg-slate-200/75 dark:bg-white/[0.08] text-slate-400 dark:text-zinc-500` (`cursor-not-allowed` when `disableClosedDates` is true).
    - Half-day holiday (`isHalfDay`): `bg-amber-500/12 dark:bg-amber-400/15 text-amber-800 dark:text-amber-200`.
    - Selected date: `bg-[#0f766e] dark:bg-teal-500 text-white font-semibold shadow-2xs`.
    - Today (unselected): `text-[#0f766e] dark:text-teal-300 font-semibold ring-1 ring-[#0f766e]/35`.
- **[SalonTimePicker.tsx](file:///Users/himanklalani/Projects/tharo-core/web/src/components/salon/shared/SalonTimePicker.tsx)**:
  - Fixed `212px` 3-column (`Hours 12–11 | Minutes :00–:55 | AM/PM`) frosted glass popover.
  - Auto-scrolls the active hour and minute button to the vertical center of each scroll column inside `useLayoutEffect` on open.
  - Supports `isTimeDisabled` so past, holiday/half-day closed, and overlapping stylist times gray out with `line-through cursor-not-allowed opacity-55` right inside the picker columns.
- **Half-Day Holiday Timeline Bands ([CalendarGridPrimitives.tsx](file:///Users/himanklalani/Projects/tharo-core/web/src/components/shared/calendar/CalendarGridPrimitives.tsx))**:
  - `CalendarProportionalColumn` accepts `closedTimeWindow` to render a proportional frosted closure band (`z-[4] bg-slate-100/85 dark:bg-[#121216]/85 backdrop-blur-[1.5px]`) across half-day closed hours and automatically disable quarter-hour quick-add slots inside `[fromMin, toMin)`.
- **Full-Width Long Select Triggers & Shared Notice Toast**:
  - Wide or descriptive `<SalonSelect>` triggers (`Services *`, `Stylist *`) stack full-width (`space-y-2.5`) inside narrow drawers so option labels are readable before opening as well as inside the widened portal menu.
  - All status/error feedback uses `<SalonNoticeToast>` (`tone: 'success' | 'error' | 'info'`) rather than custom ad-hoc toast boxes.

---

## 7. Mutation Choreography, Optimistic Updates & Cross-Module Sync

Every user mutation feels instantaneous (`0ms` perceived latency) while maintaining strict backend consistency:

1. **Optimistic Create with Rollback (`handleSaveBooking`)**:
   - Validates past-date, past-time, and full/half-day holiday constraints first.
   - Immediately appends a temporary appointment (`_id: "appt_${Date.now()}"`) into `appointments`, closes the booking drawer (`setIsBookingModalOpen(false)`), and triggers the top-right toast (`Booked [Service] for [Client] with [Stylist]!`).
   - Sends `POST /api/salon/appointments` in the background:
     - On success: silently swaps the temporary record with the persisted MongoDB document (`prev.map(a => a._id === tempId ? persisted : a)`).
     - On error: rolls back the temporary record (`prev.filter(a => a._id !== tempId)`) and displays the error toast.
2. **Status Progression & Completion Interception (`handleUpdateStatus`)**:
   - Clicking `Booked`, `Confirmed`, `Checked In`, `In Chair`, or `Cancelled` updates both `appointments` and `selectedAppointment` immediately in state before the `PATCH /api/salon/appointments/:id/status` request completes.
   - Clicking **`Completed`** never fires a blind status patch: it intercepts the click and transitions the right inspector (`AnimatePresence mode="wait"` `0.12s` crossfade) into the **Complete Salon Visit** workflow (`activeSidePanel = 'complete'`), offering 6 selectable completion actions (`complete_only`, `thank_you_only`, `review_and_thank_you`, `schedule_followup`, `followup_and_review`, `complete_all_three`), 1-click follow-up date presets (`2 Weeks`, `1 Month`, `3 Months`), and a live editable WhatsApp message preview.
3. **Live Stylist Floor Status Mutation (`handleUpdateStylistStatus`)**:
   - From the desktop column header pill (portaled `z-[220]` menu) or mobile segmented bar, switching a stylist between `Available`, `On Chair`, and `Absent` updates the column surface tone (`bg-white` $\leftrightarrow$ `bg-teal-50 dark:bg-[#0d2826]` $\leftrightarrow$ `bg-slate-50 dark:bg-[#141418]`), updates the `On Chair Now` and `Team Coverage` KPI cards immediately, patches `/api/salon/staff/status`, and dispatches `window.dispatchEvent(new CustomEvent('salon-staff-updated'))`.
4. **Cross-Module Window Event Bus**:
   - Listens to `salon-staff-updated`, `salon-data-updated`, and `window.focus` to re-sync appointments, staff roster, services catalog, client autocomplete directory, and holiday settings without full-page reloads.

---

## 8. Calibration Checklist for Other Salon OS Pages

When upgrading or auditing any other Salon OS view to match `SalonScheduleView`:

- [ ] **Stationary KPI Strip**: Render `<SalonKpiStrip>` full-width *above* the split flex row (`pt-1 px-0.5 pb-3`), and wire every `<SalonKpiCard>` with an `onClick` filter toggle (`isActive`) or cross-tab drilldown.
- [ ] **Tri-Pane Adaptive Layout**: Use `useSalonFilterController` + `<SalonAdaptiveFilterDrawer>` on the left, `<SalonToolbarBar>` + `rounded-2xl` main surface in the center, and `<SalonSplitInspector>` on the right.
- [ ] **Progressive Toolbar Compaction**: Wire `<SalonSegmentedControl>`, `<SalonFiltersToggleButton>`, `<SalonToolbarSearch>`, `<SalonListPagination>`, `<SalonToolbarOverflowMenu>`, and `<SalonToolbarPrimaryButton>` inside `<SalonToolbarBar>` so drawers or narrow widths compact controls smoothly without wrapping.
- [ ] **Symmetric Toggle Triggers**: Ensure every toolbar/row button that opens a right inspector panel highlights with `isActive` and closes the panel when clicked a second time.
- [ ] **Zero-Scroll Paged Forms**: Wrap multi-field create/edit drawers in `<SalonPagedForm>` with `<SalonValidationPopover>` and `rounded-b-2xl` footer geometry.
- [ ] **Tahoe Glass Pickers & Menus**: Replace every native `<select>`, `<input type="date">`, `<input type="time">`, and `window.confirm()` / `window.alert()` with `<SalonSelect>`, `<SalonDatePicker>`, `<SalonTimePicker>`, `<SalonConfirmDialog>`, and `<SalonNoticeToast>`.
- [ ] **Neutral Monochrome + Teal Accent Discipline**: Keep content cards and tables neutral slate/white (`border-l-4` status accents, `tabular-nums`, `.salon-active-shimmer-teal` for live states) with zero prohibited pills, green dots, gradients, or decorative clutter.
