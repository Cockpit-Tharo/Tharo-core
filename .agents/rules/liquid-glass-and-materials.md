---
trigger: model_decision
description: macOS 26 Tahoe / Golden Gate optical Liquid Glass material system, Chromium Backdrop Root rules, 2-axis intersecting feather masks, directional specular bevels, unified drawer/toolbar/table glass classes, and mobile coarse-touch / reduced-transparency fallbacks.
---

# Liquid Glass and Materials

> **Section:** Foundations
> **Platforms / Scope:** Universal Tharo OS Core (`web/src/app/globals.css`, `NotificationDrawer.module.css`, `TahoeShell.module.css`, `ToolbarCompactContext.tsx`)

Two-layer material discipline and 5-layer macOS 26 (Tahoe / Golden Gate) optical Liquid Glass engineering, Chromium Backdrop Root compositing rules, unified workspace glass recipes, and compositor fallbacks.

---

## 1. Material Discipline & Chromium Compositor Rules

- **Strict Two-Layer Material Separation:**
  - **Content Layer:** Cards (`.salon-tahoe-grid-card`), recessed form wells (`bg-white/82` / `dark:bg-white/[0.06]`), and grid cells avoid `backdrop-filter` so inner text, figures, and inputs remain razor-sharp at 60/120fps.
  - **Functional / Overlay Control Layer:** Rails, header, toolbars, segmented tracks, search wells, table shell, semantic atlas stacks, docked/floating drawers, mobile bottom dock, portaled menus (`TAHOE_GLASS_MENU_SURFACE`), regular popovers (`.salon-liquid-glass`), and the Notification Center use optical Tahoe Liquid Glass.
- **Regular Glass vs. Clear Glass:**
  - **Regular Glass (`.salon-liquid-glass`, `.salon-tahoe-drawer-glass*`, `.salon-tahoe-toolbar`, `TAHOE_GLASS_MENU_SURFACE`):** Rich `blur(28px–40px) saturate(170%–185%)` for clear contrast over busy tables and calendars.
  - **Clear Glass (`.trayGlassLight` / `.trayGlassDark`):** Ultra-transparent field (`0.14` / `0.16` opacity, `blur(14px)`) feathered seamlessly into the underlying viewport.
- **Chromium Backdrop-Root Prohibition (`globals.css:733-737`):**
  - Chromium breaks nested `backdrop-filter` effects when an ancestor creates a Backdrop Root. Therefore:
    1. Keep blurred `.salon-tahoe-track`, `.salon-tahoe-search-well`, and `.salon-tahoe-search-trigger` unblurred (`backdrop-filter: none !important` CSS reset) whenever mounted inside `.salon-tahoe-header`, `.salon-tahoe-drawer-glass*`, or `.salon-tahoe-toolbar`.
    2. Inside `.salon-tahoe-track`, the sliding `.salon-tahoe-thumb` carries **zero** `backdrop-filter`.
    3. On multi-layer Notification Center trays, mount Tier-1 blur on a sibling DOM layer rather than wrapping Tier-2 cards inside a parent `backdrop-filter`.
- **Zero Full-Viewport Backdrop Blur:**
  - Full-viewport scrims (`fixed inset-0`) behind modals or mobile sheets MUST remain **unblurred** (mobile sheets `< 1024px` use `bg-black/[0.20] dark:bg-black/[0.38]`; desktop anchored popovers use zero scrims).

---

## 2. 5-Layer macOS 26 Tahoe Optical Engineering

### Layer 0 — Unobscured Live Workspace & Content-Hugging Bounds
- Underlying data tables and calendars stay 100% sharp (`0px` blur) behind floating overlays and Notification Center (`fixed z-50 top-2 left-2 right-2 sm:top-1 sm:left-auto sm:right-1.5 sm:w-[392px] h-fit max-h-[calc(100dvh-0.5rem)]`).

### Layer 1 — Sibling DOM Feathered Outer Tray Blur
- Mount Tier-1 tray blur on a `pointer-events-none aria-hidden="true"` DOM **sibling** (`.trayGlassLight` `rgba(255,255,255,0.14)` `saturate(140%)` / `.trayGlassDark` `rgba(18,18,22,0.16)` `saturate(135%)`, `blur(14px)`, `border: none; box-shadow: none; transform: translateZ(0);`) with 2-axis intersecting feather masks (`NotificationDrawer.module.css`):
  ```css
  mask-image:
    linear-gradient(to right, transparent 0px, rgba(0, 0, 0, 0.5) 16px, #000 34px, #000 calc(100% - 16px), rgba(0, 0, 0, 0.55) calc(100% - 6px), transparent 100%),
    linear-gradient(to bottom, transparent 0px, rgba(0, 0, 0, 0.55) 12px, #000 28px, #000 calc(100% - 28px), rgba(0, 0, 0, 0.45) calc(100% - 12px), transparent 100%);
  mask-composite: intersect;
  -webkit-mask-composite: source-in;
  ```

### Layer 2 — Unboxed Headers & Dynamic Scroll-Edge Alpha Masks
- Floating headers omit `<hr>`/`border-b` dividers. Scrollable containers toggle `data-scroll-top` / `data-scroll-bottom` via `ResizeObserver` + `rAF` scroll listener to fade content (`18px` top / `22px` bottom in Notification Center; `10px` top / `14px` bottom in `.scrollEdgeMask` on desktop nav rail).

### Layer 3 — Tier-2 Specular Perimeter Bevels & Global Popover Glass
- Cards and drawers simulate directional top-left optical refraction via inset perimeter bevels (`inset 0 1px 0`, `inset 1px 0 0`) and soft ambient shadows—never heavy linear fills.
- **Canonical Popover Recipe (`.salon-liquid-glass`, `globals.css`):**
  - Light: `rgba(255, 255, 255, 0.91)`, `blur(40px) saturate(180%)`, `border: 1px solid rgba(255,255,255,0.85)`, `box-shadow: 0 20px 48px rgba(15,23,42,0.16), 0 0 0 1px rgba(15,23,42,0.06), inset 0 1px 0 rgba(255,255,255,0.98), inset 0 -1px 0 rgba(15,23,42,0.04)`.
  - Dark: `rgba(28, 28, 34, 0.89)`, `border: 1px solid rgba(255,255,255,0.16)`, `box-shadow: 0 24px 56px rgba(0,0,0,0.56), 0 0 0 1px rgba(255,255,255,0.05), inset 0 1px 0 rgba(255,255,255,0.22), inset 0 -1px 0 rgba(255,255,255,0.06)`.
- **Verified Tahoe Workspace Recipes (`globals.css:670-900`):**
  - **Dashboard Header (`.salon-tahoe-header`):** `rgba(242,246,251,0.66)` light / `rgba(20,22,30,0.68)` dark, `blur(34px) saturate(168%) brightness(1.04)`.
  - **Docked Drawer (`.salon-tahoe-drawer-glass`):** `rgba(255,255,255,0.88)` / `rgba(20,21,27,0.88)`, `blur(32px) saturate(180%)`.
  - **Floating Overlay & Sheet (`.salon-tahoe-drawer-glass-floating`):** `rgba(252,253,255,0.93)` / `rgba(22,23,30,0.92)`, `blur(40px) saturate(185%)`.
  - **Toolbar (`.salon-tahoe-toolbar`):** `rgba(255,255,255,0.86)` / `rgba(22,23,29,0.86)`, `blur(28px) saturate(170%)`.
  - **Table Shell (`.salon-tahoe-table-shell`):** `rgba(255,255,255,0.88)` / `rgba(21,22,28,0.86)`, `blur(18px) saturate(150%)`.
  - **Atlas Cluster Stack (`.salon-tahoe-atlas-stack`):** `rgba(255,255,255,0.74)` / `rgba(21,22,28,0.76)`, `blur(18px) saturate(150%)`.
  - **Mobile Bottom Dock (`.tahoe-golden-gate-dock`):** `rgba(248,250,252,0.93)` / `rgba(14,15,20,0.93)`, `blur(40px) saturate(165%)`.
  - **Control Centre Popovers (`TAHOE_GLASS_MENU_SURFACE`):** `bg-white/75 dark:bg-[#1C1C22]/75 backdrop-blur-2xl backdrop-saturate-180`.

### Layer 4 — Recessed Wells & Inset Tracks
- **Optical Search Well (`.salon-tahoe-search-well`):** Uses `inset 0 1px 2px` + `inset 0 -1px 0` to sit optically carved into toolbars.
- **Segmented Track (`.salon-tahoe-track`):** Uses `border: none` + `box-shadow: inset 0 0 0 1px ...` inside its `3px` padding box.

---

## 3. Compositor & Mobile Fast-Path Fallbacks (`globals.css:1063-1315, 1929-1960`)

1. **`@supports not (backdrop-filter: blur(1px))` & `prefers-reduced-transparency` / `prefers-contrast`:** Drops all blur and promotes opaque high-contrast surfaces (`#ffffff` light / `#16171d` or `#1c1c20` dark; active sidebar `#d4f9d4` light / `#283B4E` dark).
2. **Mobile & Coarse Touch GPU Fast Path (`@media (max-width: 1023px), (pointer: coarse)`):** Strips `backdrop-filter` from high-area scroll chrome (`.salon-tahoe-table-shell` `0.94`, `.salon-tahoe-atlas-stack` `0.90/0.92`, `.salon-tahoe-toolbar` `0.92`, Notification tray/cards `0.95–0.99`, Bento widget glass) to guarantee 60fps scroll fluidity.

---

## Related Guidelines

- [color-and-dark-mode.md](./color-and-dark-mode.md)
- [accessibility-and-fallbacks.md](./accessibility-and-fallbacks.md)
- [search-fields.md](./search-fields.md)
- [segmented-controls.md](./segmented-controls.md)
- [popovers-and-confirmations.md](./popovers-and-confirmations.md)
- [notifications.md](./notifications.md)
