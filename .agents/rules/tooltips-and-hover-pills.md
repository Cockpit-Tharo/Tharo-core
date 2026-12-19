---
trigger: model_decision
description: Instant macOS Tahoe hover pill system (TahoeDelegatedTooltips in TahoeHoverPill.tsx), fine-pointer gate, singleton listener guard, 14 universal managed scopes, 55ms delay, 110ms fade, z-320, automatic truncated-text multi-line reveal (>44 chars / 360px), visible-text suppression, and pointerout/pointerdown/scroll/blur dismissal.
---

# Tooltips and Hover Pills

> **Section:** Controls & Navigation
> **Platforms / Scope:** Universal Tharo OS Core (`web/src/components/shared/TahoeHoverPill.tsx`, `TahoeShell.module.css`)

Instant macOS 26 Tahoe capsule hover pills replacing slow native browser tooltips across toolbars, headers, tables, cards, and modals—plus automatic full-sentence multi-line reveal for truncated text.

---

## 1. Coverage Rules & Smart Activation

- **100% Icon-Only Control Coverage:** Every icon-only control and compact indicator must expose an accessible label so desktop hover surfaces an instant pill.
- **Universal Managed Scopes (`MANAGED_SCOPE_SELECTOR`, `TahoeHoverPill.tsx:35-36`):**
  - Mount `<TahoeDelegatedTooltips />` inside workspace shells. Covers `#tharo-bento-viewport`, `[data-tahoe-tooltip-scope="true"]`, `[data-paged-form-root="true"]`, `[role="dialog"]`, `[role="menu"]`, `[role="region"]`, `header`, `aside`, `#broadcast-workspace`, `#contacts-workspace`, `#templates-workspace`, `#connectors-workspace`, `#salon-os-workspace`, `.dental-os-root`, `#dental-os-workspace`, plus any element carrying `data-tahoe-tooltip`.
- **Singleton Ownership Guard (`activeTahoeTooltipOwner` Symbol):** Prevents duplicate document listeners when multiple workspace views mount `<TahoeDelegatedTooltips />`.
- **Attribute Resolution Order & Visible-Text Suppression:**
  - Reads **`data-full-text` -> `data-tahoe-tooltip` -> `data-tahoe-saved-title` -> `title` -> `aria-label`**.
  - Saves and strips native `title` into `data-tahoe-saved-title` (walking up 6 ancestors) so Chrome/Safari never pop a slow yellow/grey native tooltip, restoring cleanly on exit.
  - **Redundancy Guard:** Suppresses hover pills whenever visible descriptive letters already appear beside an icon unless the element sets **`data-tahoe-always`** or text is optically truncated.
  - Use **`data-no-tahoe-pill`** strictly where a component owns custom rail hover chrome (e.g. `FloatingNavRail` collapsed breakout pills / `UtilityRail` `.railItem`).
- **Automatic Truncated-Text Full Reveal (`findTruncatedTarget`):**
  - Automatically detects `text-overflow: ellipsis`, `-webkit-line-clamp`, or visual truncation (`scrollWidth > clientWidth` / `...`/`…`) on hovered text nodes and reveals the complete untruncated string cleanly in a floating pill.

---

## 2. Exact Portal Implementation & Timing (`TahoeHoverPill.tsx`)

- **Device Gate:** Strict desktop mouse gate via `matchMedia('(hover: hover) and (pointer: fine)')` (ignores touch/coarse pointers).
- **Timing & Dismissal:**
  - Trigger delay: **`55ms`** (`setTimeout(..., 55)`), fading opacity over **`110ms ease-out`**.
  - Immediately dismisses on **`pointerout`**, **`pointerdown`**, **`scroll`** (`capture`), and **`blur`** (`window` blur; does NOT bind `keydown`).
- **Portal Styling & Adaptive Width (`zIndex: 320`):**
  - **Single-line pill (`<= 44` chars):** `rounded-full px-3 py-1 text-[12px] font-medium leading-[1.25] whitespace-nowrap max-w-[280px] truncate backdrop-blur-xl`.
  - **Multi-line card pill (`> 44` chars on truncated-text reveal):** `rounded-2xl px-3.5 py-2 text-[12px] font-medium leading-[1.35] whitespace-normal break-words max-w-[360px] text-left backdrop-blur-xl`.
  - **Light (`TAHOE_PILL_LIGHT_STYLE`):** `rgba(255,255,255,0.96)`, `#0f172a`, `1px solid rgba(15,23,42,0.1)`, inset white rim + `0 6px 18px rgba(15,23,42,0.12)`.
  - **Dark (`TAHOE_PILL_DARK_STYLE`):** `rgba(36,36,42,0.96)`, `rgba(255,255,255,0.95)`, `1px solid rgba(255,255,255,0.16)`, inset white rim + `0 8px 22px rgba(0,0,0,0.45)`.
- **Viewport Clamping (`margin = 8px`, `offset = 8px`):** Places `8px` **above** anchor (`anchorRect.top - height - 8`), flipping `8px` **below** (`anchorRect.bottom + 8`) if `top < 8`, clamped within `8px` horizontal edges.

---

## Related Guidelines

- [toolbars.md](./toolbars.md)
- [buttons-and-actions.md](./buttons-and-actions.md)
- [headers-and-kpi-widgets.md](./headers-and-kpi-widgets.md)
- [sidebars-and-navigation.md](./sidebars-and-navigation.md)
- [accessibility-and-fallbacks.md](./accessibility-and-fallbacks.md)
