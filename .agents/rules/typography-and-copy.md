---
trigger: model_decision
description: Typography scale, responsive root rem DPI scaling in globals.css, bespoke Salon fonts (.font-salon-jakarta/outfit/inter/geist), DM Sans + Plus Jakarta Sans Dashboard greeting hero fonts, mandatory tabular-nums, zero-ellipsis multi-line wrapping, and bounded scroll rules.
---

# Typography and Copy

> **Section:** Foundations
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/app/globals.css`, `web/src/components/salon/SalonHubView.tsx`, `web/src/components/salon/shared/SalonToolbarPrimitives.tsx`, `web/src/components/salon/shared/SalonSegmentedControl.tsx`, `web/src/components/salon/shared/SalonKpiStrip.tsx`, `web/src/components/notifications/NotificationDrawer.tsx`

System sans-serif type scale, Windows/macOS DPI `rem` normalization, bespoke module typography, mandatory `tabular-nums`, zero-truncation wrapping architecture, and editorial copy conventions.

---

## Best practices

- **Root Font & DPI Normalization (`globals.css`):**
  - Default `html { font-size: 16px; }`, scaling smoothly on mid-DPI Windows displays (`@media screen and (-webkit-min-device-pixel-ratio: 1.2) and (-webkit-max-device-pixel-ratio: 1.75) { html { font-size: 14px; } }`).
  - `body` sets `-webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; text-rendering: optimizeLegibility; font-feature-settings: "cv02", "cv03", "cv04", "cv11";`.
- **Dashboard Editorial Greeting Fonts (`SalonHubView.tsx`):**
  - Headline uses `DM_Sans` (`weight: ['500', '600']`, `text-[22px] sm:text-[26px] font-semibold leading-[1.2]`).
  - Subtitle uses `Plus_Jakarta_Sans` (`weight: ['400', '500']`, `text-[13.5px] sm:text-[15px] font-medium leading-snug`).
- **Inventory Font Preference Suite (`globals.css` & `SalonHubView.tsx`):**
  - Supports customizable font classes `.font-salon-jakarta`, `.font-salon-outfit`, `.font-salon-inter`, and `.font-salon-geist` persisted via `tharo_salon_inventory_font`.
- **Strict Weight Floor & Zero-Gradient Text:** Prefer Regular (`400`), Medium (`500`), Semibold (`600`), and Bold (`700`); avoid Ultralight/Thin/Light weights on small UI copy.
- **Mandatory `tabular-nums` (`tnum` + `zero`):** Apply `tabular-nums` on every price (`₹`), phone number, date (`DD-MM-YYYY`), time (`HH:MM`), duration (`45m`), stock count, percentage, GST figure, and pagination counter (`1–6 of 12`). In `globals.css`, `.tabular` and `time` also apply `font-feature-settings: "tnum" 1, "zero" 1;`.

---

## Complete font token matrix

| UI Element / Role | Verified Classes & Size | Line-Height / Tracking / Numeric |
|---|---|---|
| **Sub-Module Action Header Title** | `text-xl sm:text-2xl font-bold tracking-tight` | `leading-tight` |
| **Dashboard Greeting Hero Headline** | `DM_Sans`: `text-[22px] sm:text-[26px] font-semibold` | `leading-[1.2]` |
| **Dashboard Greeting Hero Subtitle** | `Plus_Jakarta_Sans`: `text-[13.5px] sm:text-[15px] font-medium` | `leading-snug` |
| **KPI Card Metric Value (`SalonKpiCard`)** | `text-base @[680px]:text-lg @[960px]:text-xl font-bold` | `leading-tight tabular-nums` |
| **KPI Card Label & Subtext** | Label `text-[11px] @[680px]:text-[11.5px] font-medium`; Subtext `text-[10px] @[680px]:text-[10.5px] font-medium` | `tabular-nums` on embedded counts |
| **Drawer Header Title** | `text-[13.5px] sm:text-sm` (or `text-[15px] md:text-sm`) `font-bold` | `tracking-normal` / `leading-snug` |
| **Filter Disclosure Header** | Title `text-[11.5px] font-semibold`; Active Summary `text-[11px] font-medium` | `tabular-nums` |
| **Toolbar Controls & Buttons** | `text-xs font-semibold` (`12px`), Search input `text-xs font-medium` | `leading-none` |
| **Segmented Control Segment Labels** | `text-[11.5px] font-semibold` | `tracking-normal whitespace-nowrap tabular-nums` |
| **Table Column Header (`<th>`)** | `text-[11px] font-semibold` | Title Case, `tracking-normal`, `text-center align-middle whitespace-nowrap` |
| **Table Primary Cell Title (`<td>`)** | `text-xs`–`text-sm font-bold` (or `text-[13px] font-semibold`) | `whitespace-normal break-words leading-snug` |
| **Table Secondary Cell & Merged Sub-Line** | `text-[11px]` (`text-[10.5px]` compact sub-lines) | `tabular-nums`, `whitespace-normal break-words` |
| **Notification Drawer Title & Body** | Header `17px font-semibold`; Card Title `13.5px`; Time `11.5px`; Body `13px line-clamp-3` | Card subtitle `12px font-medium` |
| **Hover Pill Tooltip (`TahoeHoverPill`)** | `text-[12px] font-medium` | `leading-[1.25]` |

---

## Zero-truncation & zero-ellipsis wrapping architecture

1. **Zero Ellipsis (`...`) on Search Placeholders & Micro-Copy:**
   - Never append trailing `...` to search/form placeholders (`SalonToolbarSearch` actively strips trailing dots with `.replace(/\.{2,}$/, '').trim()`).
2. **Never Clip Operational Labels with `truncate` / `line-clamp-1`:**
   - Wrap sidebar nav labels/sublabels (`FloatingNavRail` uses `whitespace-normal break-words`), `SalonSelect` triggers (`normalizeTriggerClass` converts `whitespace-nowrap` -> `whitespace-normal` and wraps inside `flex-1 min-w-0 whitespace-normal break-words leading-snug`), table primary cells, card headers, and drawer subtitles cleanly across lines.
   - *(Note on structural single-line chrome: segmented tabs, Notification Center 3-tier `line-clamp-3` previews, and `FloatingNavRail` 46px header branch name keep intentional single-line height constraints paired with `title` / tooltip attributes).*
3. **Bounded Internal Scroll for Long Notes & Descriptions:**
   - Bound multi-sentence notes/formulas inside cards or tables with `max-h-14 overflow-y-auto overscroll-contain scrollbar-none whitespace-normal break-words leading-snug`.
4. **Hover Full-Text Reveal:**
   - Expose full text on hover (`data-tahoe-tooltip` or `title`) whenever compact single-line chips are constrained.

---

## Related guidelines

- [design-principles.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/design-principles.md)
- [tables-and-lists.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/tables-and-lists.md)
- [cards-and-grids.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/cards-and-grids.md)
- [pickers-and-selects.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/pickers-and-selects.md)
- [sidebars-and-navigation.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/sidebars-and-navigation.md)
