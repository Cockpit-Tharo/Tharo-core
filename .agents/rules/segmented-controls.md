---
trigger: model_decision
description: Liquid Glass segmented controls (SalonSegmentedControl.tsx, SalonViewModeToggle in SalonToolbarPrimitives.tsx, and CompactSegmentedLayersButton in ToolbarCompactContext.tsx), concentric 3px 4-side margin geometry (.salon-tahoe-track h-8 p-[3px] rounded-xl with inset 0 0 0 1px keyline and h-[26px] rounded-[9px] buttons), and persistent GPU translate3d slider (.salon-tahoe-thumb).
---

# Segmented Controls

> **Section:** Controls & Navigation
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/components/salon/shared/SalonSegmentedControl.tsx`, `web/src/app/globals.css` (lines 469–507), `web/src/components/salon/shared/SalonToolbarPrimitives.tsx` (`SalonViewModeToggle`), `web/src/components/shared/ToolbarCompactContext.tsx` (`CompactSegmentedLayersButton`)

Concentric `3px` 4-side inset track geometry, zero-jiggle persistent GPU-composited sliding pill physics, uniform `font-semibold` stability, caller override guards, and compact `Layers` icon menu mode.

---

## Best practices

- **Equal `3px` Margins on Top, Bottom, Left & Right:**
  - `.salon-tahoe-track` is `h-8 p-[3px] rounded-xl` (`32px` height, `3px` padding on all 4 sides, `12px` radius).
  - It explicitly sets **`border: none`** and draws its hairline perimeter via an **inset** `box-shadow` (`inset 0 0 0 1px rgba(15, 23, 42, 0.055)` in light mode; `inset 0 0 0 1px rgba(255, 255, 255, 0.11)` in dark mode), preventing box-model border thickness from reducing top/bottom margins below `3px`.
  - Inner segment `<button>` controls use **`h-[26px] rounded-[9px]`** ($32 - 2 \times 3 = 26\text{px}$, $12 - 3 = 9\text{px}$), and the measured `.salon-tahoe-thumb` inherits exact button `offsetWidth`/`offsetHeight`, guaranteeing symmetrical `3px` spacing around every border.
- **Zero-Jiggle Persistent GPU-Composited Sliding Pill (`.salon-tahoe-thumb`):**
  - Never mount/unmount per-tab Framer Motion `layoutId` spans for `SalonSegmentedControl`. Render **one persistent `<span ref={thumbRef} className="pointer-events-none absolute top-0 left-0 rounded-[9px] salon-tahoe-thumb z-0" />`** measured via `useLayoutEffect` + `ResizeObserver` (`offsetLeft`, `offsetTop`, `offsetWidth`, `offsetHeight`) and translated with GPU `translate3d(x, y, 0)` over `200ms cubic-bezier(0.22, 1, 0.36, 1)`.
  - `.salon-tahoe-thumb` carries **zero `backdrop-filter`** (`will-change: transform, width`) to prevent nested backdrop compositor jitter.
- **Uniform `font-semibold` Labels (`text-[11.5px]`):** Keep `font-semibold` constant on both active (`text-[#0f766e] dark:text-teal-300`) and inactive (`text-slate-600 dark:text-white/65`) segments so button widths never change mid-slide.

---

## Exact CSS & component implementation

### 1. Exact `.salon-tahoe-track` & `.salon-tahoe-thumb` CSS (`globals.css` lines 470–507)

```css
.salon-tahoe-track {
  background-color: rgba(15, 23, 42, 0.06);
  backdrop-filter: blur(16px) saturate(150%);
  -webkit-backdrop-filter: blur(16px) saturate(150%);
  border: none;
  box-shadow:
    inset 0 0 0 1px rgba(15, 23, 42, 0.055),
    inset 0 1px 2px rgba(15, 23, 42, 0.04);
}

.dark .salon-tahoe-track {
  background-color: rgba(255, 255, 255, 0.075);
  backdrop-filter: blur(16px) saturate(150%);
  -webkit-backdrop-filter: blur(16px) saturate(150%);
  border: none;
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.11),
    inset 0 1px 2px rgba(0, 0, 0, 0.28);
}

.salon-tahoe-thumb {
  background-color: #ffffff;
  border: 1px solid rgba(15, 23, 42, 0.06);
  box-shadow:
    0 1px 3px rgba(15, 23, 42, 0.08),
    0 1px 1px rgba(15, 23, 42, 0.04),
    inset 0 1px 0 rgba(255, 255, 255, 1);
  will-change: transform, width;
}

.dark .salon-tahoe-thumb {
  background-color: rgba(255, 255, 255, 0.15);
  border: 1px solid rgba(255, 255, 255, 0.18);
  box-shadow:
    0 1px 3px rgba(0, 0, 0, 0.32),
    inset 0 1px 0 rgba(255, 255, 255, 0.2);
  will-change: transform, width;
}
```

### 2. Override guards & layout modes (`SalonSegmentedControl.tsx`)

- **Guards (`lines 109–110`):**
  - `hasPaddingOverride = /\bpx-/.test(buttonClassName)` — lets compact icon toggles (`buttonClassName="w-7 px-0"`) bypass default `px-1.5` / `px-3` horizontal padding cleanly while preserving vertical geometry.
  - `hasHeightOverride = /\bh-(?:\[[^\]]+\]|\S+)/.test(buttonClassName)` — only relaxes `h-8` / `h-[26px]` when explicitly requested (e.g., mobile `h-[34px]` tabs on POS).
- **Track Layout:** `equalWidth && !prefixNode ? 'grid' : 'inline-flex'` (`gridTemplateColumns: repeat(N, minmax(0, 1fr))`).
- **Synchronous First Paint vs. Animated Slide (`lines 74–84`):**
  - First reveal sets `transition: 'none'` (`isAlreadyVisible` was false) so the pill appears immediately at rest without sliding in from `x = 0`.
  - Subsequent selections (and when `!prefersReducedMotion`) animate with `transform 200ms cubic-bezier(0.22, 1, 0.36, 1), width 200ms ..., height 200ms ...`; `ResizeObserver` resyncs without animation (`syncThumb(false)`).

### 3. `SalonViewModeToggle` & `CompactSegmentedLayersButton`

- **`SalonViewModeToggle` (`[ Table | Grid ]`):** Calls `SalonSegmentedControl` with `compact={false}`, `equalWidth={false}`, `buttonClassName="w-7 px-0"`, `ariaLabel="View mode"`, and `<TableIcon />` / `<LayoutGrid />` `w-3.5 h-3.5`.
- **`CompactSegmentedLayersButton` (`ToolbarCompactContext.tsx` lines 43–210):**
  - Renders when `SalonSegmentedControl` enters compact mode (`compact ?? isToolbarCompact`).
  - **Button Geometry:** Icon-only `h-8 w-8 rounded-xl` `<Layers className="w-4 h-4 shrink-0" />` button with `data-compact-layers-switcher="true"` and `data-tahoe-tooltip={`${activeTextLabel} · Click for menu, double-click to switch`}`.
  - **Interactions:** Single-click (`200ms` timer) opens the portaled `TAHOE_GLASS_MENU_SURFACE` menu (`zIndex: 260`, `min-w-[184px] max-w-[260px]`) with `<Check />`; double-click cancels the timer, closes any open menu, and cycles immediately to the next segment option.

### 4. Complete catalog of all segmented controls & sub-page switchers across Salon OS

| Location / View | `layoutId` | Options (`value` → Label) | Role & Compaction Behavior |
| :--- | :--- | :--- | :--- |
| **Upper Platform Bar (`Header.tsx`)** | `"wa-top-segment-thumb"` | `chats` (`Chats`), `contacts` (`Contacts`), `templates` (`Templates`), `campaigns` (`Broadcast`) | Collapsible WhatsApp suite (`0.22s` width capsule, spring `500/36`) |
| **Dashboard Header (`SalonHubView.tsx`)** | `"salon-hub-time-scope"` | `day` (`Day`), `week` (`Week`), `month` (`Month`), `quarter` (`Quarter`), `year` (`Year`) | Global dashboard telemetry time horizon (`compact={isHubCompact}`) |
| **Schedule Toolbar (`SalonScheduleView.tsx`)** | `"salon-schedule-calendar-scale"` | `day` (`Day`), `week` (`Week`), `month` (`Month`) | Sub-page calendar scale switcher (collapses to `<Layers />` when `isToolbarCompact`) |
| **Schedule Day Header (`SalonScheduleView.tsx`)** | `"salon-day-stylist-status"` | `available` (`Available`), `in_chair` (`In Chair`), `off_duty` (`Off Duty`) | Inline stylist column filter pill in Day view |
| **Service Menu Toolbar (`SalonServicesView.tsx`)** | `"salon-services-duration-scope"` | `all` (`All`), `quick` (`Quick <= 30m`), `extended` (`Extended > 30m`) | Leading treatment duration scope switcher |
| **Staff Toolbar (`SalonStaffView.tsx`)** | `"salon-staff-view-tabs"` | `roster` (`Roster`), `attendance` (`Attendance`), `commissions` (`Commissions`) | **3-Sub-Page Switcher** — swaps table columns, KPI focus, and filter drawer sections |
| **POS Catalog Toolbar (`SalonPOSView.tsx`)** | `"salon-pos-catalog-tab"` | `all` (`All`), `services` (`Services`), `products` (`Retail`) | Leading POS item type filter positioned left of search |
| **POS Mobile Switcher (`SalonPOSView.tsx`)** | `"salon-pos-mobile-tabs"` | `catalog` (`Catalog`), `cart` (`Cart & Billing`) | Mobile (`< 1024px`) view switcher (`h-[34px]`) |
| **Loyalty Toolbar (`SalonLoyaltyView.tsx`)** | `"salon-loyalty-tabs"` | `members` (`Members`), `templates` (`Package Templates`), `active_packages` (`Active Passes`) | **3-Sub-Page Switcher** — swaps table/grid view, filter drawer visibility, and primary `+` CTA (`+ Sell Package` vs `+ New Template`) |
| **Forms Toolbar (`SalonFormsView.tsx`)** | `"salon-forms-tabs"` | `submissions` (`Submissions`), `templates` (`Templates`), `allergies` (`Allergies`) | **3-Sub-Page Switcher** — swaps table/grid view, filter sections, and primary `+` CTA (`+ New Template`) |
| **Universal View Mode Toggle (`SalonViewModeToggle`)** | Module-specific (e.g. `"clients-view-mode"`) | `table` (`<TableIcon />`), `grid` (`<LayoutGrid />`) | Icon-only `w-7 px-0` toggle; folds inside `SalonToolbarOverflowMenu` (`...`) when `isToolbarCompact` |

---

## Related guidelines

- [toolbars.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/toolbars.md)
- [motion-and-animations.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/motion-and-animations.md)
- [liquid-glass-and-materials.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/liquid-glass-and-materials.md)
- [layout-and-spacing.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/layout-and-spacing.md)
