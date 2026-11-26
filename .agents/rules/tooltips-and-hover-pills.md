---
trigger: model_decision
description: Instant macOS Tahoe capsule hover pill system (TahoeDelegatedTooltips in TahoeHoverPill.tsx and rail tooltips in TahoeShell.module.css), 55ms pointer trigger delay, 110ms opacity fade, 8px viewport clamp, data-tahoe-tooltip coverage rules, and native browser title interception.
---

# Tooltips and Hover Pills

> **Section:** Controls & Navigation
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/components/shared/TahoeHoverPill.tsx` (`TahoeDelegatedTooltips`), `web/src/components/layout/FloatingNavRail.tsx`, `web/src/components/layout/TahoeShell.module.css`, `web/src/components/salon/SalonHubView.tsx`

Instant macOS 26 Tahoe Liquid Glass capsule hover pills replacing slow native browser tooltips across toolbars, headers, pagination controls, tables, and collapsed navigation rails.

---

## Best practices

- **100% Icon-Only Control Coverage:**
  - Never rely solely on native browser `title="..."` attributes (~1s OS delay). Every icon-only control across navigation rails, top headers, upper toolbars, pagination arrows, compact view switchers, drawer close buttons, and tables must render an instant floating Tahoe capsule pill on pointer hover.
  - Managed scopes covered by `TahoeDelegatedTooltips` (`SalonHubView` mounts `<TahoeDelegatedTooltips />` inside `data-tahoe-tooltip-scope="true"`):
    `#salon-os-workspace, .dental-os-root, #dental-os-workspace, [data-paged-form-root="true"], [data-tahoe-tooltip-scope="true"], [role="dialog"], [role="menu"]`, plus any element anywhere carrying `data-tahoe-tooltip`.
- **Automatic Native `title` Interception & Opt-Out:**
  - `TahoeDelegatedTooltips` reads `data-tahoe-tooltip` (falling back to `title`), saves and strips the native `title` into `data-tahoe-saved-title` during hover so Chrome/Safari never shows a double native yellow/grey tooltip, and restores it cleanly on pointer exit.
  - Add `data-no-tahoe-pill` on an element only if a component manages its own custom breakout pill (e.g., `FloatingNavRail` collapsed rail items use `.floatingTooltipPillLight` / `.floatingTooltipPillDark`).

---

## Exact implementation specifications (`TahoeHoverPill.tsx`)

- **Pointer Activation Gate & Timing:**
  - Runs strictly on fine-pointer hover devices (`matchMedia('(hover: hover) and (pointer: fine)')`, ignoring touch/pen pointers).
  - Show delay: **`55ms`** (`window.setTimeout(..., 55)`), fading in via **`opacity 110ms ease-out`** (`opacity: coords.ready ? 1 : 0`).
  - Immediately dismisses on `pointerout`, `pointerdown`, scroll (`capture`), or `keydown`.
- **Portal Styling & Dimensions (`zIndex: 320`):**
  - Classes: `pointer-events-none select-none rounded-full px-3 py-1 text-[12px] font-medium leading-[1.25] whitespace-nowrap max-w-[260px] truncate backdrop-blur-xl`
  - **Light (`TAHOE_PILL_LIGHT_STYLE`):** `backgroundColor: 'rgba(255, 255, 255, 0.96)'`, `color: '#0f172a'`, `border: '1px solid rgba(15, 23, 42, 0.1)'`, `boxShadow: 'inset 0 1px 0 0 rgba(255, 255, 255, 0.98), 0 6px 18px rgba(15, 23, 42, 0.12)'`
  - **Dark (`TAHOE_PILL_DARK_STYLE`):** `backgroundColor: 'rgba(36, 36, 42, 0.96)'`, `color: 'rgba(255, 255, 255, 0.95)'`, `border: '1px solid rgba(255, 255, 255, 0.16)'`, `boxShadow: 'inset 0 1px 0 0 rgba(255, 255, 255, 0.16), 0 8px 22px rgba(0, 0, 0, 0.45)'`
- **Viewport Clamping (`margin = 8px`, `offset = 8px`):**
  - Default placement is `8px` **above** the anchor (`anchorRect.top - pillRect.height - 8`), automatically flipping `8px` **below** (`anchorRect.bottom + 8`) if `top < 8`.
  - Horizontal center-aligned with `8px` left/right screen edge clamping.

---

## Related guidelines

- [toolbars.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/toolbars.md)
- [buttons-and-actions.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/buttons-and-actions.md)
- [headers-and-kpi-widgets.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/headers-and-kpi-widgets.md)
- [sidebars-and-navigation.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/sidebars-and-navigation.md)
