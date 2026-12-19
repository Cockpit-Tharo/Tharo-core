---
trigger: model_decision
description: Adaptive Daylight and Neutral Obsidian Dark Mode color tokens, CSS variables, interactive button state matrix, semantic status palettes, WCAG contrast floors, and verified surface opacity catalog across all Tharo OS verticals.
---

# Color and Dark Mode

> **Section:** Foundations
> **Platforms / Scope:** Universal Tharo OS Core (`web/src/app/globals.css`, shared workspace surfaces, overlays & controls)

Adaptive Daylight and Neutral Obsidian Dark Mode palettes, CSS custom properties, interactive button color matrix, 9 semantic status surfaces, active navigation swatch tokens, WCAG contrast floors, and the verified surface opacity catalog.

---

## 1. Palette Principles & Neutral Obsidian Rule

- **Zero Blue/Navy/Indigo Cast in Dark Mode Canvases:** Primary dark backgrounds and glass chrome use neutral carbon/obsidian (`#0a0a0c`, `#0e0e11`, `#121216`, `#131316`, `#14151a`, `#14161c`, `#181920`, `#1c1c22`) with translucent white hairline keylines (`rgba(255, 255, 255, 0.08–0.18)`). Only active expanded sidebar selection intentionally introduces the cool slate-blue swatch in dark mode.
- **Unified Tahoe Glass Drawers:** Both Left Adaptive Filter Drawers and Right Split Inspectors (whether operational Add/Edit forms or detail dossiers) render unified Liquid Glass chrome (`.salon-tahoe-drawer-glass` docked / `.salon-tahoe-drawer-glass-floating` floating & mobile sheet), framing recessed matte inner input wells (`bg-white/82` light / `dark:bg-white/[0.06]` dark).
- **Neutral Monochrome Focus on Controls:** `.salon-tahoe-search-well:focus-within`, `.salon-liquid-glass`, and `.salon-tahoe-track` remain neutral monochrome on `:focus-within` without colored outer glow bleed (keyboard `:focus-visible` outlines inside workspaces use scoped teal `2px` rings).

> **Current Code Note:** Several secondary components still contain legacy dark-blue Tailwind utilities (`dark:bg-[#0f172a]`, `dark:border-slate-800`); migrate touched dark containers toward neutral `#14151a` / `#14161c` with `dark:border-white/10`.

---

## 2. Root CSS Custom Properties & Theme Switch (`globals.css`)

- `@custom-variant dark (&:where(.dark, .dark *));` (`globals.css:3`)

| CSS Variable | Light (`:root`, `globals.css:5-19`) | Dark (`.dark`, `globals.css:21-35`) | Purpose |
|---|---|---|---|
| `--wa-green` | `#008069` | `#00a884` | Primary messaging & brand emerald |
| `--wa-green-dark` | `#006a56` | `#008069` | Pressed/hover brand emerald |
| `--wa-teal` | `#128c7e` | `#00a884` | Secondary teal accent |
| `--wa-chat-bg` | `#efeae2` | `#0e0e11` | Messaging thread canvas |
| `--wa-bubble-out` | `#d9fdd3` | `#005c4b` | Outbound bubble surface |
| `--wa-bubble-in` | `#ffffff` | `#1c1c21` | Inbound bubble surface |
| `--wa-check-blue` | `#53bdeb` | `#53bdeb` | Read receipt double-check mark |
| `--bg-app` | `#f0f2f5` | `#0a0a0c` | Root background fallback |
| `--bg-panel` | `#ffffff` | `#131316` | Elevated panel base |
| `--border-light` | `#e9edef` | `#222226` | Hairline divider |
| `--border-strong` | `#d1d7db` | `#323238` | Focused / structural divider |
| `--text-primary` | `#111b21` | `#f4f4f5` | Primary ink |
| `--text-secondary` | `#667781` | `#a1a1aa` | Secondary muted label ink |

- **Body & Ambient Canvas:**
  - `<body>` (`layout.tsx:41` / `page.tsx:1338`): `bg-[#f8fafc] text-[#111b21] dark:bg-[#0a0a0c] dark:text-zinc-100`.
  - Root Dual-Aura Backdrop (`page.tsx:1355-1362`): `fixed inset-0 z-0 pointer-events-none` hosting two `640×380px` blurred auras (`bg-emerald-500/5` top-left, `bg-amber-500/4` bottom-right, `blur-[130px]`) + `.canvas-dot-grid` (`24×24px` radial dots: `rgba(15,23,42,0.065)` light / `rgba(255,255,255,0.055)` dark).
  - Workspace Tahoe Canvas (`.salon-tahoe-canvas`, `globals.css:643-665`): Base `#f8f9fb` (dark `#0d0e12`), subtle top radial sheen, and `160×160px` inline SVG `3×3px` sage/emerald dot matrix (`#86efac`/`#34d399`/`#10b981`/`#008069`/`#065f46`).

---

## 3. Interactive Button & Selection Color Matrix

| Variant | Default (Light / Dark) | Hover | Active / Selected | Focus-Visible | Disabled |
|---|---|---|---|---|---|
| **Primary Workspace CTA** (`ToolbarPrimary`, form Save, Period Report) | `bg-teal-700 text-white` / `dark:bg-teal-600 text-white` (`#0f766e` alt in dialogs) | `hover:bg-teal-800` / `dark:hover:bg-teal-700` | `shadow-2xs`, pressed `translate-y-0` | `2px solid rgba(15,118,110,0.65)` / dark `rgba(45,212,191,0.72)` | `opacity-50 cursor-not-allowed` |
| **Brand Messaging Confirm** (`ConfirmPopover` `tone="emerald"`, active Rail Profile) | `bg-[#008069] text-white` | `hover:bg-[#006e5a]` | `bg-[#008069] text-white` | Scoped focus ring `offset-2` | `opacity-50 cursor-not-allowed` |
| **Destructive Confirm** (`ConfirmPopover` delete / void / cancel) | `bg-rose-600 text-white` | `hover:bg-rose-700` | `bg-rose-700 text-white` | Scoped focus ring | `opacity-50 cursor-not-allowed` |
| **Secondary / Control Pill** (`.salon-tahoe-control-pill`, Cancel, Toolbar Filter/Icon) | `rgba(255,255,255,0.86)` border `rgba(15,23,42,0.085)` / dark `rgba(255,255,255,0.075)` border `rgba(255,255,255,0.12)` | `rgba(255,255,255,0.96)` / dark `rgba(255,255,255,0.12)` | Filter active badge `bg-teal-700 text-white` (`w-4 h-4` counter `#0f766e` / `bg-rose-500` unread) | `2px` ring `offset-2` | `opacity-50 cursor-not-allowed` |
| **Ghost / Flat Action** (Header constant pills, row actions, mobile trigger) | Transparent `text-slate-600` / `dark:text-zinc-300` | `hover:bg-slate-900/5` / `dark:hover:bg-white/8` | `bg-slate-900/8 text-slate-950 font-semibold` / `dark:bg-white/14 text-white` | `2px` ring | `opacity-40 cursor-not-allowed` |
| **Sidebar Active Nav Item** (`.salon-nav-selected`) | Mint `125deg` gradient (`rgba(128,239,128,0.34 -> 0.16)`, base `0.26`), border `rgba(9,9,11,0.36)`, text `#09090b` / **Dark Blue Swatch**: `125deg` (`rgba(92,144,202,0.36 -> 0.18)`, base `0.28`), border `rgba(147,197,253,0.36)`, text `#ffffff` | Light `rgba(128,239,128,0.42 -> 0.20)` / Dark `rgba(92,144,202,0.44 -> 0.24)`, border `rgba(147,197,253,0.5)` | Persistent `.salon-nav-selected` (`#d4f9d4` light / `#283B4E` -> `#2E445B` dark opaque fallback) | `2px` ring | N/A |
| **Dropdown Hover Highlight** | Standard neutral highlight | `mint` (`#80ef80` tint) in scheduling/salon forms; neutral elsewhere | Selected check + crisp subtle background | Keyboard highlight ring | Muted text `opacity-50` |

---

## 4. Verified Surface Opacity & Elevation Catalog

| UI Surface | Light Surface | Dark Surface | Blur & Saturation | Border / Specular / Shadow | Radius / Z |
|---|---|---|---|---|---|
| **Dashboard Floating Header** (`.salon-tahoe-header`) | `rgba(242,246,251,0.66)` + white gloss gradient | `rgba(20,22,30,0.68)` + dark sheen | `blur(34px) saturate(168%) brightness(1.04)` | Top `1px` specular inset, `border-b` | `shrink-0`, `z-[35]` |
| **Sub-Module Action Header** | `bg-transparent` | `bg-transparent` | None | Flows cleanly directly onto ambient canvas | `shrink-0` |
| **Upper Platform Bar** (`Header.tsx`) | `rgba(255,255,255,0.88)` | `rgba(14,14,17,0.88)` | `blur(24px) saturate(160%)` | `1px` bottom border (`rgba(15,23,42,0.07)` / `rgba(255,255,255,0.07)`) | `h-[46px]` / `h-[54px+safe]`, `z-30` |
| **Upper Workspace Toolbar** (`.salon-tahoe-toolbar`) | `rgba(255,255,255,0.86)` | `rgba(22,23,29,0.86)` | `blur(28px) saturate(170%)` (none `<1024px`: `0.92`) | `1px` hairline + `inset 0 1px` top highlight | `rounded-2xl`, `p-2`, `z-30` |
| **Docked Left Filter & Right Inspector** (`.salon-tahoe-drawer-glass`) | `rgba(255,255,255,0.88)` | `rgba(20,21,27,0.88)` | `blur(32px) saturate(180%)` | `rgba(15,23,42,0.085)` / `rgba(255,255,255,0.13)` + `18px 42px` shadow | `rounded-2xl`, `z-20` / `z-30` |
| **Floating Overlays & Mobile Sheets** (`.salon-tahoe-drawer-glass-floating`) | `rgba(252,253,255,0.93)` | `rgba(22,23,30,0.92)` | `blur(40px) saturate(185%)` | Scrim `<1024px`: unblurred `bg-black/[0.20] dark:bg-black/[0.38]` | `rounded-2xl` / `rounded-t-[24px]`, `z-[45]` / `z-[120]` |
| **Table Shell** (`.salon-tahoe-table-shell`) | `rgba(255,255,255,0.88)` | `rgba(21,22,28,0.86)` | `blur(18px) saturate(150%)` (none `<1024px`: `0.94`) | `thead` `rgba(248,250,252,0.86)` / `rgba(26,27,34,0.88)` | `rounded-2xl` |
| **Monochrome Grid Card** (`.salon-tahoe-grid-card`) | `rgba(255,255,255,0.84)` -> `#ffffff` hover | `rgba(23,24,30,0.82)` -> `rgba(36,39,49,0.96)` hover | None | `.salon-card-selected`: border `rgba(9,9,11,0.56)` / `rgba(255,255,255,0.6)` | `rounded-2xl` |
| **Mobile Bottom Dock** (`.tahoe-golden-gate-dock`) | `rgba(248,250,252,0.93)` | `rgba(14,15,20,0.93)` | `blur(40px) saturate(165%)` | Floating pill track | `h-[62px] rounded-full`, `z-30` |
| **Recessed Form Wells & Amber Banner** | `bg-white/82` -> `#fff` focus; Banner `bg-white/85` | `dark:bg-white/[0.06]` / `[0.07]` | None | `border-slate-200/85 dark:border-white/10`; Banner `border-amber-300/70 dark:border-amber-500/30` | `rounded-xl` |
| **Optical Search Well** (`.salon-tahoe-search-well`) | `rgba(241,245,249,0.78)` -> `0.98` focus | `rgba(255,255,255,0.065)` -> `0.12` focus | `blur(16px) saturate(170%/160%)` | Monochrome border, `0px` outer glow | `rounded-xl`, `h-8` / `h-9` |
| **Segmented Track & Thumb** | Track `rgba(15,23,42,0.06)` / Thumb `#ffffff` | Track `rgba(255,255,255,0.075)` / Thumb `rgba(255,255,255,0.15)` | Track `blur(16px)`; Thumb none | Track `inset 0 0 0 1px` keyline | `h-8 rounded-xl` / `rounded-[9px]` |
| **Regular Popovers** (`.salon-liquid-glass`) | `rgba(255,255,255,0.91)` | `rgba(28,28,34,0.89)` | `blur(40px) saturate(180%)` | `1px` specular border + `inset` bevels | `rounded-2xl`, `z-[265–280]` |
| **Control Centre Modals & Side Popovers** | Sheet `bg-white/95`; Side `.sidePopoverLight` `0.92` | `dark:bg-[#121216]/95`; `.sidePopoverDark` `0.92` | `backdrop-blur-2xl` / `blur(36px) saturate(180%)` | Settings left rail `bg-[#eef1f6]/65 dark:bg-[#14161c]/85` | `rounded-[24px]` / `rounded-[22px]` |
| **Notification Tray Sibling & Cards** | Tray `rgba(255,255,255,0.14)`; Card `0.80`/`0.64` | Tray `rgba(18,18,22,0.16)`; Card `rgba(42,42,46,0.72)`/`(34,34,38,0.56)` | Tray `blur(14px)`; Cards `blur(36px/32px)` | Urgent ring `1px rgba(244,63,94,0.34)` | `rounded-[34px]` / `rounded-[20px]` |

---

## 5. Semantic Status Palette (`SalonStatusTheme.ts` Pattern) & Contrast Floors

`STATUS_BADGE_BASE` = `'inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 whitespace-nowrap backdrop-blur-xs'`.

| Surface Key | Light Text / Surface Tint | Dark Text / Surface Tint | Universal OS State Mappings |
|---|---|---|---|
| `sage` | `#165b44` / `rgba(124,193,167,0.24)` | `#a7f3d0` / `rgba(87,154,130,0.22)` | `Confirmed`, `Paid`, `Available`, `Present`, `Waitlist Fulfilled`, `Active Pass/Rule` |
| `mint` | `#1d5e2a` / `rgba(212,238,214,0.28)` | `#bbf7d0` / `rgba(134,239,172,0.18)` | `Completed`, `Finalized`, `Active Card` |
| `teal` | `#0f5b55` / `rgba(15,118,110,0.18)` | `#99f6e4` / `rgba(15,118,110,0.24)` | `Checked In` / `Arrived` |
| `pastelYellow` | `#785305` / `rgba(253,253,150,0.28)` | `#fef08a` / `rgba(250,224,90,0.20)` | `Booked`/`Pending`, `Pending Online`, `Waiting`, `Low Stock`, `Late`, `Expiring`, `Expired` |
| `cerulean` | `#005473` / `rgba(0,123,167,0.18)` | `#bae6fd` / `rgba(0,123,167,0.24)` | `No Show`, `Notified`, `Partial Receipt`, `Weekly Off`, `Approved` |
| `lavender` | `#5232a8` / `rgba(183,162,250,0.22)` | `#ddd6fe` / `rgba(167,139,250,0.22)` | `On Break`, `Half Day`, `On Leave`, `Scheduled` |
| `obsidian` | `zinc-900` / `rgba(24,24,27,0.15)` | `zinc-100` / `rgba(161,161,170,0.18)` | `In Progress` (`Active Resource`), `Audit Open` |
| `slate` | `slate-700` / `rgba(226,232,240,0.48)` | `slate-200` / `rgba(100,116,139,0.18)` | `Draft`, `Cancelled (Invoice)`, `Off Duty`, `Paused`, `Redeemed`, `Exhausted` |
| `cancelled` | `#991b1b` / `rgba(255,102,102,0.22)` | `#fecaca` / `rgba(255,102,102,0.24)` | `Cancelled`, `Refunded`, `Out of Stock`, `Absent`, `Alert Flagged`, `Limit Reached`, `Void` |

- **WCAG Contrast Floors:** Enforce `>= 4.5:1` minimum contrast (`>= 3:1` for bold / `>= 18pt`), targeting `7:1` AAA contrast across Dark Mode glass chrome. Always pair status colors with explicit text/icon indicators.

---

## Related Guidelines

- [design-principles.md](./design-principles.md)
- [liquid-glass-and-materials.md](./liquid-glass-and-materials.md)
- [search-fields.md](./search-fields.md)
- [segmented-controls.md](./segmented-controls.md)
- [inspector-drawers.md](./inspector-drawers.md)
- [accessibility-and-fallbacks.md](./accessibility-and-fallbacks.md)
