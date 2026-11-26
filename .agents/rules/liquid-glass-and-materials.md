---
trigger: model_decision
description: macOS 26 Tahoe / Golden Gate Liquid Glass and 5-layer optical material engineering from globals.css and NotificationDrawer.module.css, Chromium Backdrop Root sibling tray rule, 2-axis intersecting feather masks, directional inset specular bevels, and zero full-viewport or nested animated backdrop blur.
---

# Liquid Glass and Materials

> **Section:** Foundations
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/app/globals.css`, `web/src/components/notifications/NotificationDrawer.module.css`, `web/src/components/notifications/NotificationDrawer.tsx`, `web/src/components/shared/ToolbarCompactContext.tsx`, `web/src/components/layout/TahoeShell.module.css`

Two-layer material discipline and 5-layer macOS 26 (Tahoe / Golden Gate) optical Liquid Glass engineering, Chromium Backdrop Root rules, and verified CSS recipes.

---

## Best practices

- **Strict Two-Layer Material Discipline (Controls vs. Content):**
  - **Content Layer (Never Liquid Glass):** Tables, card grids, proportional schedule matrices, and docked operational slate drawers (`surface="slate"`) use high-contrast neutral surfaces (`bg-white` / `dark:bg-[#14151a]` or `bg-[#eef1f6]/95` / `dark:bg-[#14161c]/95`).
  - **Functional & Overlay Layer (Liquid Glass):** Navigation rails, upper toolbars, segmented tracks, optical search wells, floating overlay drawers, portaled menus (`TAHOE_GLASS_MENU_SURFACE`), confirmation popovers (`.salon-liquid-glass`), hover pills, and the Notification Center belong on the Liquid Glass layer.
- **Regular vs. Clear Glass Variants:**
  - **Regular Glass (`.salon-liquid-glass`, `TAHOE_GLASS_MENU_SURFACE`, Tier-2 cards):** High blur (`blur(28px–40px) saturate(180%)`) for crisp contrast behind controls, menus, and text cards.
  - **Clear Glass (`.trayGlassLight` / `.trayGlassDark`):** Ultra-transparent field (`rgba(255,255,255,0.14)` light / `rgba(18,18,22,0.16)` dark, `blur(14px) saturate(140%/135%)`) dissolving smoothly into the workspace without a visible box outline.
- **Zero Full-Viewport Backdrop Blur:**
  - Full-screen backdrops (`fixed inset-0`) behind dialogs, confirmation popovers, or mobile sheets must **never** carry `backdrop-blur-*` (`backdrop-filter: blur(...)`). Desktop anchored popovers use zero scrims; mobile `< 640px` bottom sheets use at most unblurred `bg-black/[0.08]`.
- **Zero Nested `backdrop-filter` Inside Animated Child Sliders:**
  - Inside `.salon-tahoe-track` (which carries `backdrop-filter: blur(16px) saturate(150%)`), the sliding `.salon-tahoe-thumb` must have **no** `backdrop-filter` so moving tabs at `60/120fps` never triggers nested backdrop compositor re-sampling.

---

## 5-layer macOS 26 Tahoe optical engineering

### Layer 0 — Unobscured live workspace & content-hugging bounds

- Underlying data tables and calendars remain 100% sharp and un-dimmed behind floating popovers and trays.
- Notification Center frame hugs content vertically: `fixed z-50 top-1 right-1 left-1 sm:left-auto sm:right-1.5 sm:w-[392px] sm:max-w-[calc(100vw-0.75rem)] h-fit max-h-[calc(100dvh-0.5rem)]`.

### Layer 1 — Sibling DOM feathered outer tray blur (Chromium Backdrop Root rule)

- **Critical Compositor Rule:** Never place `backdrop-filter` on an ancestor wrapping Tier-2 `backdrop-filter` cards—Chromium creates a single Backdrop Root and flattens inner card blur.
- Mount Tier-1 tray blur on a dedicated `pointer-events-none aria-hidden="true"` DOM sibling (`.trayGlassLight` / `.trayGlassDark` at `-top-1 -right-1.5 -bottom-3 -left-3.5 rounded-[34px] z-0`) with `border: none; box-shadow: none; transform: translateZ(0);` and 2-axis intersecting feather masks:
  ```css
  /* Horizontal + Vertical 2-axis intersecting feather mask (NotificationDrawer.module.css) */
  mask-image:
    linear-gradient(to right, transparent 0px, rgba(0, 0, 0, 0.5) 16px, #000 34px, #000 calc(100% - 16px), rgba(0, 0, 0, 0.55) calc(100% - 6px), transparent 100%),
    linear-gradient(to bottom, transparent 0px, rgba(0, 0, 0, 0.55) 12px, #000 28px, #000 calc(100% - 28px), rgba(0, 0, 0, 0.45) calc(100% - 12px), transparent 100%);
  mask-composite: intersect;
  -webkit-mask-composite: source-in;
  ```

### Layer 2 — Unboxed headers & dynamic scroll-edge alpha masks

- Section headers float directly on Tier-1 glass with zero `border-b`/`<hr>` dividers.
- Scrollable lists toggle `data-scroll-top="true"` / `data-scroll-bottom="true"` via `ResizeObserver` + `rAF` onScroll to apply dynamic edge fade masks:
  - Top fade: `linear-gradient(to bottom, transparent 0px, #000 18px, #000 100%)`
  - Bottom fade: `linear-gradient(to bottom, #000 0%, #000 calc(100% - 22px), transparent 100%)`
  - Both active: `linear-gradient(to bottom, transparent 0px, #000 18px, #000 calc(100% - 22px), transparent 100%)`
  - (`TahoeShell.module.css` `.scrollEdgeMask` uses `10px` top / `14px` bottom fade for long nav lists.)

### Layer 3 — Tier-2 directional perimeter bevels (zero gradients)

- Notification cards (`.cardGlassDarkUnread`, `.cardGlassLightUnread`, etc.) simulate directional top-left light refraction via inset perimeter shadows (`inset 0 1px 0 0 ...`, `inset 1px 0 0 0 ...`, subtle bottom/right insets) without linear gradients.
- Global popover surface `.salon-liquid-glass` (`globals.css`):
  ```css
  .salon-liquid-glass {
    background-color: rgba(255, 255, 255, 0.91);
    backdrop-filter: blur(40px) saturate(180%);
    -webkit-backdrop-filter: blur(40px) saturate(180%);
    transform: translateZ(0);
    border: 1px solid rgba(255, 255, 255, 0.85);
    box-shadow: 0 20px 48px rgba(15, 23, 42, 0.16), 0 0 0 1px rgba(15, 23, 42, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.98), inset 0 -1px 0 rgba(15, 23, 42, 0.04);
  }
  .dark .salon-liquid-glass {
    background-color: rgba(28, 28, 34, 0.89);
    border: 1px solid rgba(255, 255, 255, 0.16);
    box-shadow: 0 24px 56px rgba(0, 0, 0, 0.56), 0 0 0 1px rgba(255, 255, 255, 0.05), inset 0 1px 0 rgba(255, 255, 255, 0.22), inset 0 -1px 0 rgba(255, 255, 255, 0.06);
  }
  ```

### Layer 4 — Specular interactive pills, recessed wells & inset tracks

- **Recessed Optical Search Well (`.salon-tahoe-search-well`):** Uses `inset 0 1px 2px` top inner shadow + `inset 0 -1px 0` bottom rim highlight to look carved into the toolbar deck.
- **Inset Segmented Track (`.salon-tahoe-track`):** Uses `border: none` + `box-shadow: inset 0 0 0 1px ...` so the `1px` perimeter line sits strictly inside the `3px` padding box.

---

## Related guidelines

- [color-and-dark-mode.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/color-and-dark-mode.md)
- [accessibility-and-fallbacks.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/accessibility-and-fallbacks.md)
- [search-fields.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/search-fields.md)
- [segmented-controls.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/segmented-controls.md)
- [popovers-and-confirmations.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/popovers-and-confirmations.md)
- [notifications.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/notifications.md)
