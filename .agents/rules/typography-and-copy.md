---
trigger: model_decision
description: Typography scale, fixed 16px root HTML sizing (including mid-DPI screens), Geist and DM Sans / Plus Jakarta Sans font tokens, mobile 16px sheet input anti-zoom typography, mandatory tabular-nums, and zero-truncation wrapping rules.
---

# Typography and Copy

> **Section:** Foundations
> **Platforms / Scope:** Universal Tharo OS Core (`web/src/app/layout.tsx`, `web/src/app/globals.css`, shared workspace views, mobile sheets)

System sans-serif type scale, fixed `16px` root sizing across standard and mid-DPI displays, Next.js Google font tokens, mobile `< 1024px` anti-zoom sheet typography, mandatory `tabular-nums`, zero-ellipsis wrapping rules, and copy discipline.

---

## 1. Root Typography & Font Tokens

- **Root HTML & DPI Lock (`globals.css:37-45`):**
  - Default `html { font-size: 16px; }`.
  - `@media screen and (-webkit-min-device-pixel-ratio: 1.2) and (-webkit-max-device-pixel-ratio: 1.75)` explicitly keeps **`html { font-size: 16px; }`** (never downscale root `rem` to `14px` on `1.25x–1.75x` DPI displays so hierarchy and mobile readability stay consistent).
- **Root Next.js Font Stack (`layout.tsx:5-13, 37, 41`):**
  - `Geist` (`--font-geist-sans`) & `Geist_Mono` (`--font-geist-mono`) loaded globally; viewport configured with `viewportFit: "cover"` and `interactiveWidget: "resizes-content"`.
  - `body`: `-webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; text-rendering: optimizeLegibility; font-feature-settings: "cv02", "cv03", "cv04", "cv11";`.
- **Dashboard Editorial Greeting Fonts (`DM_Sans` + `Plus_Jakarta_Sans`):**
  - Headline (`<h1>`): `DM_Sans` (`weight: ['500', '600']`, `text-[20px] sm:text-[26px] font-semibold leading-[1.2]`).
  - Subtitle (`<p>`): `Plus_Jakarta_Sans` (`weight: ['400', '500']`, `text-[13.5px] sm:text-[15px] font-medium leading-snug line-clamp-2 sm:line-clamp-none mobile-landscape-hide`).
- **Strict Weight Floor:** Prefer Regular (`400`), Medium (`500`), Semibold (`600`), and Bold (`700`). Avoid thin/ultralight weights on data labels or small chrome.
- **Mandatory `tabular-nums` (`tnum` + `zero`):** Apply `tabular-nums` across all currency amounts, phone numbers, dates (`DD-MM-YYYY`), times (`HH:MM`), durations, counts, percentages, tax amounts, and pagination counters (`1–N of M`). `.font-mono, .tabular, [class*="font-mono"], time` enforce `font-feature-settings: "tnum" 1, "zero" 1;`.

> **Current Code Note:** Utility typography classes `.font-salon-jakarta`, `.font-salon-outfit`, `.font-salon-inter`, `.font-salon-geist`, and `.font-salon-custom` (`--salon-custom-font`) remain defined in `globals.css:113-135`, while the legacy `tharo_salon_inventory_font` preference is retired/unused in active frontend components.

---

## 2. Complete Desktop & Mobile Font Token Matrix

| UI Element / Role | Verified Classes & Font Size | Line-Height / Tracking / Wrapping |
|---|---|---|
| **Dashboard Greeting Hero Headline** | `DM_Sans`: `text-[20px] sm:text-[26px] font-semibold` | `leading-[1.2]` |
| **Dashboard Greeting Hero Subtitle** | `Plus_Jakarta_Sans`: `text-[13.5px] sm:text-[15px] font-medium` | `leading-snug`, `line-clamp-2 sm:line-clamp-none` |
| **Sub-Module Action Title & Subtitle** | Title `text-xl sm:text-2xl font-bold tracking-tight`; Subtitle `hidden sm:block text-xs sm:text-[13px] font-medium` | Title `leading-tight truncate`; Subtitle `whitespace-normal break-words` |
| **KPI Card Headline Value** (`@container/kpi`) | `text-[15px] @[210px]/kpi:text-[17px] @[255px]/kpi:text-[19px] @[300px]/kpi:text-[20px] font-bold` | `leading-tight tracking-[-0.02em] tabular-nums whitespace-nowrap` |
| **KPI Card Label & Subtext** | Label `text-[11px] @[680px]:text-[11.5px] font-medium`; Subtext `text-[9.5px] @[220px]/kpi:text-[10.5px] font-medium` | Label `tracking-[-0.005em] truncate`; Subtext `whitespace-normal break-words tabular-nums` |
| **Toolbar Controls & Filter Disclosure** | Buttons/Search `text-xs font-semibold/medium` (`12px`); Filter header `11.5px font-semibold` / active `11px` | `leading-none`, `tabular-nums` |
| **Segmented Control Labels** | `text-[11.5px] font-semibold` (`text-[11px]` compact) | `tracking-normal whitespace-nowrap tabular-nums` |
| **Table Header (`<th>`)** | `text-[11px] font-semibold` | Title Case (never uppercase), `tracking-normal text-center align-middle whitespace-nowrap` |
| **Table Cells (`<td>`)** | Primary `text-xs`–`text-sm font-bold` (`13px font-semibold`); Secondary/Merged `text-[11px]` (`10.5px` sub-lines) | `whitespace-normal break-words leading-snug`, `tabular-nums` |
| **Mobile & Tablet `< 1024px` Sheet Form Typography** (`globals.css:1854-1922`) | Inputs / Selects / Trigger Buttons `font-size: max(16px, 1em)` (`16px` stops iOS zoom); Labels `12.5px font-semibold`; Sheet Header `h2/h3` `15px font-bold`; Sheet Subtitle `12px`; `<dl class="divide-y">` `12.5px` | Form labels & sheet headers force `white-space: normal; overflow: visible; text-overflow: clip;` (`line-height: 1.3–1.4`) |
| **Notification Drawer Typography** | Header `17px font-semibold`; Card Title `13.5px`; Subtitle `12px font-medium`; Time `11.5px`; Body `13px line-clamp-3` | `leading-[1.35]` |
| **Hover Pill Tooltip (`TahoeHoverPill`)** | `text-[12px] font-medium` | `leading-[1.25]` (`1.35` on multi-line truncated reveal) |

---

## 3. Zero-Truncation Wrapping & Editorial Copy Rules

1. **Zero Trailing Punctuation or Ellipsis (`...`):**
   - Never append `...` to placeholders (search inputs strip `/\.{2,}$/`), headlines, subtitles, or toast titles.
   - Headline & subtitle sanitizers strip trailing periods (`/\.\s*$/`) and convert em-dashes/en-dashes (`/[—–]+/g`) to clean commas.
2. **Never Clip Operational Labels (`truncate` / `line-clamp-1`):**
   - Sidebar module labels (`whitespace-normal break-words`), `Select` triggers (`normalizeTriggerClass` replaces `whitespace-nowrap` with `whitespace-normal`), table primary cells, grid card titles, and mobile sheet headers/labels wrap cleanly across lines.
   - *Chrome Exceptions:* Single-line toolbar segmented tabs, collapsible `46px` rail branch title, Notification Center 3-line `line-clamp-3` preview, and Dashboard greeting `line-clamp-2` on `< 640px` keep bounded line counts paired with tooltip full-text reveal.
3. **Scrollable Long Notes:** Multi-sentence notes/descriptions inside table rows or cards use `max-h-14 overflow-y-auto overscroll-contain scrollbar-none whitespace-normal break-words leading-snug`.
4. **Full-Text Reveal on Hover:** Any constrained single-line chip or truncated text should expose `data-full-text` / `data-tahoe-tooltip` / `title` for the desktop `55ms` hover pill.

---

## Related Guidelines

- [design-principles.md](./design-principles.md)
- [tables-and-lists.md](./tables-and-lists.md)
- [cards-and-grids.md](./cards-and-grids.md)
- [pickers-and-selects.md](./pickers-and-selects.md)
- [sidebars-and-navigation.md](./sidebars-and-navigation.md)
- [accessibility-and-fallbacks.md](./accessibility-and-fallbacks.md)
