---
trigger: model_decision
description: Optical Liquid Glass search bar (.salon-tahoe-search-well and .salon-tahoe-search-trigger), strictly neutral monochrome :focus-within (zero green halo/ring bleed), text-base md:text-xs anti-zoom sizing, w-5 h-5 clear chip, <640px toolbar wrap hook, / shortcut, and 5-condition choreography.
---

# Search Fields

> **Section:** Controls & Navigation
> **Platforms / Scope:** Universal Tharo OS Core (`web/src/app/globals.css`, `SalonToolbarSearch`, modal catalog/inventory searches)

macOS 26 Tahoe / Golden Gate optical Liquid Glass search wells and triggers, neutral monochrome `:focus-within`, iOS Safari anti-zoom input sizing, `/` + `Escape` choreography, upper-toolbar placement rule, and Chromium backdrop-root stripping inside blurred toolbars/drawers.

---

## 1. Universal Standards & Focus Restraint

- **Universal `.salon-tahoe-search-well` Surface (`h-8 rounded-xl` toolbars / `h-9 rounded-xl` modals):** Use identically across every list toolbar and modal inline search (stock adjust, bulk editor, category picker, command search).
- **Strictly Neutral Monochrome `:focus-within`:**
  - Never apply green/teal border highlights, colored washes, or outward `box-shadow` spread (`0 0 0 3px ...`) on search wells.
  - Focus shifts strictly to a crisp neutral fill (`rgba(255,255,255,0.98)` light / `rgba(255,255,255,0.12)` dark), neutral keyline (`rgba(15,23,42,0.2)` / `rgba(255,255,255,0.24)`), and inner `inset` shadows (`0px` outer glow).
- **Chromium Compositor Stripping (`globals.css:733-737`):** When mounted inside `.salon-tahoe-toolbar`, `.salon-tahoe-drawer-glass*`, or `.salon-tahoe-header`, nested `backdrop-filter` is automatically stripped (`backdrop-filter: none`) from `.salon-tahoe-search-well` and `.salon-tahoe-search-trigger` so parent toolbar/drawer glass never breaks.
- **Upper-Toolbar-Only Search (`showDrawerSearch = false`):** Filter drawers never render duplicate search boxes (`showToolbarSearch = true`).
- **Placeholder Hygiene & Mobile Anti-Zoom:**
  - Strip trailing dots/ellipsis (`placeholder.replace(/\.{2,}$/, '').trim()`).
  - Input renders **`text-base md:text-xs font-medium`** (`16px` on mobile `< 768px` prevents iOS Safari viewport zoom on tap; `12px` on desktop) inside `h-8 rounded-xl`.

---

## 2. Exact CSS Tokens & Component Anatomy

- **`.salon-tahoe-search-well` (`globals.css`):**
  - Light: `rgba(241,245,249,0.78)` -> hover `0.94` -> focus `rgba(255,255,255,0.98)`; `border: 1px solid rgba(15,23,42,0.09 -> 0.14 -> 0.20)`.
  - Dark: `rgba(255,255,255,0.065)` -> hover `0.095` -> focus `0.12`; `border: 1px solid rgba(255,255,255,0.12 -> 0.18 -> 0.24)`.
- **`.salon-tahoe-search-trigger` (Compact Trigger `h-8 w-8 rounded-xl .tahoe-touch-target`):**
  - Light: `rgba(241,245,249,0.85)` -> hover `rgba(232,237,245,0.96)`, `border: rgba(15,23,42,0.09 -> 0.15)`.
  - Dark: `rgba(255,255,255,0.07)` -> hover `0.12`, `border: rgba(255,255,255,0.12 -> 0.20)`.
- **Clear / Collapse Button (`w-5 h-5 rounded-full`):**
  - Shown when `value || isCompact`: `bg-slate-300/75 hover:bg-slate-400/90 dark:bg-white/16 dark:hover:bg-white/28` with `<X className="w-2.5 h-2.5 stroke-[2.5]" />` (`onMouseDown={(e) => e.preventDefault()}`).
- **Mobile `< 640px` Wrap Hook:** Expanding compact search sets `data-toolbar-search-open="true"` on the enclosing `ToolbarBar`, wrapping search cleanly across full bar width without overlapping adjacent buttons.
- **Keyboard Choreography:** `/` (outside form controls) expands & focuses `<input>`; `Escape` clears query, collapses compact state, and blurs.

---

## 3. Multi-Drawer Search Choreography (`useFilterController`)

```ts
const isDualDrawerSearchInToolbar = !isPipoOpen && isFilterVisible && isRightInspectorOpen;
const isPipoWithOverlayDrawers    = isPipoOpen && (isFilterVisible || isRightInspectorOpen);
const isSearchCompact             = Boolean(isPipoWithOverlayDrawers || canvasWidth < 680);
```

| Workspace Condition | Search Presentation & Width |
|---|---|
| Default / Filter Only / Inspector Only / Pipo Only | **Expanded Well:** `flex-1 min-w-0 max-w-[320px]` (stays expanded even when only Pipo opens) |
| **Filter + Right Inspector Open (Pipo Closed)** | Secondary icons fold into `...`; **Search remains expanded** |
| **Pipo + Filter/Inspector Open OR `canvasWidth < 680px`** | **Compact `h-8 w-8` Trigger:** Click or `/` expands `flex-1 @[520px]:w-56`; empty blur or `Escape` restores icon |

---

## Related Guidelines

- [toolbars.md](./toolbars.md)
- [liquid-glass-and-materials.md](./liquid-glass-and-materials.md)
- [color-and-dark-mode.md](./color-and-dark-mode.md)
- [accessibility-and-fallbacks.md](./accessibility-and-fallbacks.md)
