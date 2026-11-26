---
trigger: model_decision
description: Adaptive Daylight and Neutral Obsidian Dark Mode color tokens, CSS variables (--wa-green, --bg-app), semantic accents, WCAG AA/AAA contrast floors, and the exact verified surface opacity catalog from globals.css, SalonSplitInspector, NotificationDrawer.module.css, and TahoeShell.module.css.
---

# Color and Dark Mode

> **Section:** Foundations
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/app/globals.css`, `web/src/components/salon/shared/SalonSplitInspector.tsx`, `web/src/components/salon/shared/SalonToolbarPrimitives.tsx`, `web/src/components/notifications/NotificationDrawer.module.css`, `web/src/components/layout/TahoeShell.module.css`

Adaptive Daylight and Neutral Obsidian Dark Mode palettes, CSS custom properties, semantic accent hierarchy, WCAG contrast enforcement, and the complete verified surface opacity catalog.

---

## Best practices

- **Zero Blue/Purple Cast in Neutral Obsidian Dark Mode:** Use neutral carbon/obsidian surfaces (`#0a0a0c`, `#121216`, `#14151a`, `#14161c`, `#181920`, `#1c1c22`) paired with translucent white keylines (`rgba(255, 255, 255, 0.08–0.18)`). Avoid introducing blue/indigo cast across Liquid Glass chrome and operational slate drawers (note: some secondary legacy card shells still carry `dark:bg-[#0f172a]` — migrate touched surfaces to neutral `#14151a` / `#14161c`).
- **Cool Slate Operational Drawers (`#eef1f6` / `#14161c`):** Both the Left Filter Drawer (`SalonAdaptiveFilterDrawer` docked) and Right Operational Drawers (`SalonSplitInspector` / `InventoryPanelContainer` with `surface="slate"`) use matte cool slate (`bg-[#eef1f6]/95 dark:bg-[#14161c]/95`) framing white recessed inputs (`bg-white/82`) and summary cards (`bg-white/75–85`).
- **Liquid Glass Adapts Without Inherent Tint:** Keep `.salon-tahoe-search-well:focus-within`, `.salon-liquid-glass`, and `.salon-tahoe-track` neutral monochrome so active state focus never bleeds green or teal halos into toolbar edges.
- **Semantic Accent Discipline:** Use `#0f766e` / `bg-teal-700` for primary creation CTAs, active filter summaries, and selected segmented text; Emerald (`emerald-500/10` / `#008069`) for FloatingNavRail active navigation items and WhatsApp/verified completion states; Mint (`#80ef80`) exclusively on Schedule booking dropdown hover (`hoverHighlightTone="mint"`); Amber (`amber-600` / `amber-300/70`) for calm validation banners and low stock; Rose (`rose-600`) for destructive confirm CTAs.

---

## Adaptive palette tokens & CSS variables (`globals.css`)

### 1. Root CSS custom properties & W3C diagonal theme switch

- `:root`: `--wa-green: #008069`, `--wa-teal: #128c7e`, `--bg-app: #f0f2f5`, `--bg-panel: #ffffff`, `--border-light: #e9edef`, `--border-strong: #d1d7db`, `--text-primary: #111b21`, `--text-secondary: #667781`.
- `.dark`: `--wa-green: #00a884`, `--wa-teal: #00a884`, `--bg-app: #0a0a0c`, `--bg-panel: #131316`, `--border-light: #222226`, `--border-strong: #323238`, `--text-primary: #f4f4f5`, `--text-secondary: #a1a1aa`.
- `@custom-variant dark (&:where(.dark, .dark *));`
- Desktop theme toggling runs via the W3C View Transitions API (`diagonalSlideToDark` / `diagonalSlideToLight` over `650ms cubic-bezier(0.16, 1, 0.3, 1)` on viewports `> 1024px` with fine pointer).

### 2. Complete verified surface opacity & elevation catalog

| UI Surface | Light Surface | Dark Surface | Backdrop Blur / Filter | Border / Keyline & Shadow | Radius / Z-Index |
|---|---|---|---|---|---|
| **Platform Top Action Header (`SalonHubView`)** | `bg-white/75` | `dark:bg-[#121215]/80` | `backdrop-blur-xl` | `border-b border-white/60 dark:border-white/10` | `shrink-0` |
| **Upper Toolbar (`SalonToolbarBar`)** | `bg-white/88` | `dark:bg-[#14151a]/88` | `backdrop-blur-xl` | `border border-slate-200/80 dark:border-white/10 shadow-2xs` | `rounded-2xl`, `z-30` |
| **Docked Left Filter Rail** | `bg-[#eef1f6]/95` | `dark:bg-[#14161c]/95` | None (matte) | `border border-slate-200/80 dark:border-white/10 shadow-2xs` | `rounded-2xl`, `z-20` |
| **Floating Left Filter Overlay** | `bg-[#f8fafc]/98` | `dark:bg-[#181920]/98` | `backdrop-blur-2xl` | `border border-slate-200/95 dark:border-white/15` + soft elevation shadow | `rounded-2xl`, `z-40` |
| **Docked Right Inspector (`slate`)** | `bg-[#eef1f6]/95` | `dark:bg-[#14161c]/95` | None (matte) | `border border-slate-200/80 dark:border-white/10 shadow-2xs` | `rounded-2xl`, `z-30` |
| **Docked Right Inspector (`default`)** | `bg-white/95` | `dark:bg-[#14151a]/95` | `backdrop-blur-xl` | `border border-slate-200/80 dark:border-white/15 shadow-2xs` | `rounded-2xl`, `z-30` |
| **Floating Right Inspector (`slate`)** | `bg-[#f8fafc]/98` | `dark:bg-[#181920]/98` | `backdrop-blur-2xl` | `border-slate-200/95 dark:border-white/15` + `0 16px 40px` / dark `0 20px 48px` | `rounded-2xl`, `z-[45]` |
| **Floating Right Inspector (`default`)** | `bg-white/96` | `dark:bg-[#14151a]/96` | `backdrop-blur-2xl` | `inset 0 1px 0` specular top + `-12px 16px 42px` directional shadow | `rounded-2xl`, `z-[45]` |
| **Mobile Filter / Inspector Sheet** | `bg-[#f4f6fa]/97` (`slate`) / `bg-white/96` | `dark:bg-[#14151a]/97` | `backdrop-blur-xl` (sheet only) | Scrim unblurred `bg-black/[0.08]`; `border-t border-x shadow-2xl` | `rounded-t-[24px]`, `z-[100]` |
| **Recessed Slate Inputs & Top Banner** | Inputs `bg-white/82 focus:bg-white`; Banner `bg-white/85` | `dark:bg-white/[0.06]` / `dark:bg-white/[0.07]` | None | Inputs `border-slate-200/85 dark:border-white/10`; Banner `border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200` | `rounded-xl` |
| **Optical Search Well (`.salon-tahoe-search-well`)** | `rgba(241, 245, 249, 0.78)` -> focus `rgba(255, 255, 255, 0.98)` | `rgba(255, 255, 255, 0.065)` -> focus `rgba(255, 255, 255, 0.12)` | `blur(16px) saturate(170%)` (dark `saturate(160%)`) | Neutral monochrome border (`0.09 -> 0.2` / dark `0.12 -> 0.24`), `0px` outer glow | `rounded-xl`, `h-8` / `h-9` |
| **Compact Search Trigger (`.salon-tahoe-search-trigger`)** | `rgba(241, 245, 249, 0.85)` | `rgba(255, 255, 255, 0.07)` | `blur(16px) saturate(160%)` | `1px solid rgba(15,23,42,0.09)` / `dark:rgba(255,255,255,0.12)` + `inset 0 1px 0` | `rounded-xl`, `32x32px` |
| **Segmented Track & Thumb** | Track `rgba(15, 23, 42, 0.06)` / Thumb `#ffffff` | Track `rgba(255, 255, 255, 0.075)` / Thumb `rgba(255, 255, 255, 0.15)` | Track `blur(16px) saturate(150%)`; Thumb none | Track `border: none`, `inset 0 0 0 1px`; Thumb `1px` border + specular top | `rounded-xl` / `rounded-[9px]` |
| **Portaled Menus (`TAHOE_GLASS_MENU_SURFACE`)** | `bg-white/75` | `dark:bg-[#1C1C22]/75` | `backdrop-blur-2xl backdrop-saturate-180` | `border-slate-200/80 dark:border-white/15` + layered elevation shadow | `rounded-2xl`, `z-[220–260]` |
| **Regular Popover (`.salon-liquid-glass`)** | `rgba(255, 255, 255, 0.91)` | `rgba(28, 28, 34, 0.89)` | `blur(40px) saturate(180%)` | `1px` specular border + top/bottom `inset` bevel + `0 20px 48px` shadow | `rounded-2xl`, `z-[270–280]` |
| **Notification Tray Sibling Blur** | `rgba(255, 255, 255, 0.14)` | `rgba(18, 18, 22, 0.16)` | `blur(14px) saturate(140%/135%)` | `border: none; box-shadow: none;` + 2-axis `mask-composite: intersect` | `rounded-[34px]`, `z-0` |
| **Notification Card (Unread / Read)** | `rgba(255,255,255,0.8)` / `0.64` | `rgba(42,42,46,0.72)` / `rgba(34,34,38,0.56)` | `blur(36px) saturate(180%)` / `blur(32px) saturate(170%)` | 4-edge directional perimeter inset bevels; urgent `outline: 1px solid rgba(244,63,94,0.34)` | `rounded-[20px] p-3` |
| **Schedule Holiday / Closed Overlay** | `bg-slate-100/82` (Half-day `85`) | `dark:bg-[#121216]/82` (Half-day `85`) | `backdrop-blur-[1.5px]` | Half-day `border-y border-slate-200/80 dark:border-white/10` | `z-[4]` / `z-[6]` |

---

## Contrast floors (WCAG AA & AAA)

- Meet WCAG Level AA minimum contrast (`>= 4.5:1` for text up to `17pt`; `>= 3:1` for `18pt+` or Bold), and target `7:1` AAA contrast on custom Dark Mode glass pairings.
- Never convey operational status by color alone; always pair semantic color fills with explicit text labels or icons.

---

## Related guidelines

- [design-principles.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/design-principles.md)
- [liquid-glass-and-materials.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/liquid-glass-and-materials.md)
- [search-fields.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/search-fields.md)
- [segmented-controls.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/segmented-controls.md)
- [inspector-drawers.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/inspector-drawers.md)
