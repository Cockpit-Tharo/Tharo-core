---
trigger: model_decision
description: macOS 26 Tahoe / Golden Gate optical Liquid Glass search bar (.salon-tahoe-search-well and .salon-tahoe-search-trigger from globals.css), SalonToolbarSearch in SalonToolbarPrimitives.tsx, strictly contained neutral monochrome :focus-within (zero green highlight or outer ring bleed), upper-toolbar-only placement, and 5-condition drawer choreography.
---

# Search Fields

> **Section:** Controls & Navigation
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/app/globals.css` (lines 510–585), `web/src/components/salon/shared/SalonToolbarPrimitives.tsx` (`SalonToolbarSearch`, `useSalonFilterController`), `web/src/components/salon/inventory/SalonInventoryView.tsx` (lines 3101, 5396, 6498, 7104)

Exact macOS 26 Tahoe / Golden Gate optical Liquid Glass search well CSS, strictly contained neutral monochrome focus state (zero green highlight or outer glow bleed), circular clear chip, upper-toolbar-only placement, and 5-condition drawer choreography.

---

## Best practices

- **Universal `.salon-tahoe-search-well` Standard Across All Toolbars & Modals:**
  - Style **every** search field across the OS—`SalonToolbarSearch` in all module toolbars plus modal/catalog/inline search bars (e.g., all 4 search bars in `SalonInventoryView.tsx`: Upper Toolbar, Quick Stock Adjust scanner, Bulk Price/Stock filter, Manage Categories filter)—using `.salon-tahoe-search-well` (`h-8 rounded-xl` in toolbars, `h-9 rounded-xl` in spacious modals).
- **Strictly Contained Neutral Monochrome Focus State (Zero Green Highlight or Outer Spread):**
  - **Prohibited:** Never apply colored green/teal borders, tinted background washes, or outer `box-shadow` spread (`0 0 0 3px ...`) on search focus that bleed outside the `h-8` container or collide with toolbar borders.
  - **Approved:** `.salon-tahoe-search-well:focus-within` strictly uses a contained neutral surface transition (`rgba(255, 255, 255, 0.98)` light / `rgba(255, 255, 255, 0.12)` dark) with neutral borders (`rgba(15, 23, 42, 0.2)` / `rgba(255, 255, 255, 0.24)`) and inner `inset` shadows only (`0px` outer glow).
  - The leading `<Search />` icon stays neutral (`text-slate-400 group-hover/search:text-slate-600 group-focus-within/search:text-slate-700 dark:text-zinc-400 dark:group-focus-within/search:text-zinc-200`).
- **Upper-Toolbar-Only Search Placement (`showDrawerSearch = false`):**
  - Search never renders inside the Left Filter Drawer (`showDrawerSearch = false`; `showToolbarSearch = true`); it always lives in the upper workspace toolbar.

---

## Exact `.salon-tahoe-search-well` & `.salon-tahoe-search-trigger` CSS (`globals.css`)

```css
/* macOS 26 Tahoe / Golden Gate Optical Liquid Glass Search Field Well */
.salon-tahoe-search-well {
  background-color: rgba(241, 245, 249, 0.78);
  backdrop-filter: blur(16px) saturate(170%);
  -webkit-backdrop-filter: blur(16px) saturate(170%);
  border: 1px solid rgba(15, 23, 42, 0.09);
  box-shadow:
    inset 0 1px 2px rgba(15, 23, 42, 0.045),
    inset 0 -1px 0 rgba(255, 255, 255, 0.92),
    0 1px 2px rgba(255, 255, 255, 0.85);
}

.salon-tahoe-search-well:hover {
  background-color: rgba(241, 245, 249, 0.94);
  border-color: rgba(15, 23, 42, 0.14);
}

.salon-tahoe-search-well:focus-within {
  background-color: rgba(255, 255, 255, 0.98);
  border-color: rgba(15, 23, 42, 0.2);
  box-shadow:
    inset 0 1px 1px rgba(15, 23, 42, 0.03),
    inset 0 -1px 0 rgba(255, 255, 255, 1);
}

.dark .salon-tahoe-search-well {
  background-color: rgba(255, 255, 255, 0.065);
  backdrop-filter: blur(16px) saturate(160%);
  -webkit-backdrop-filter: blur(16px) saturate(160%);
  border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow:
    inset 0 1px 2px rgba(0, 0, 0, 0.32),
    inset 0 -1px 0 rgba(255, 255, 255, 0.08),
    0 1px 2px rgba(0, 0, 0, 0.2);
}

.dark .salon-tahoe-search-well:hover {
  background-color: rgba(255, 255, 255, 0.095);
  border-color: rgba(255, 255, 255, 0.18);
}

.dark .salon-tahoe-search-well:focus-within {
  background-color: rgba(255, 255, 255, 0.12);
  border-color: rgba(255, 255, 255, 0.24);
  box-shadow:
    inset 0 1px 1px rgba(0, 0, 0, 0.22),
    inset 0 -1px 0 rgba(255, 255, 255, 0.14);
}

.salon-tahoe-search-trigger {
  background-color: rgba(241, 245, 249, 0.85);
  backdrop-filter: blur(16px) saturate(160%);
  -webkit-backdrop-filter: blur(16px) saturate(160%);
  border: 1px solid rgba(15, 23, 42, 0.09);
  box-shadow:
    0 1px 2px rgba(15, 23, 42, 0.04),
    inset 0 1px 0 rgba(255, 255, 255, 0.88);
}

.salon-tahoe-search-trigger:hover {
  background-color: rgba(232, 237, 245, 0.96);
  border-color: rgba(15, 23, 42, 0.15);
}

.dark .salon-tahoe-search-trigger {
  background-color: rgba(255, 255, 255, 0.07);
  backdrop-filter: blur(16px) saturate(160%);
  -webkit-backdrop-filter: blur(16px) saturate(160%);
  border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

.dark .salon-tahoe-search-trigger:hover {
  background-color: rgba(255, 255, 255, 0.12);
  border-color: rgba(255, 255, 255, 0.2);
}
```

### Inner Anatomy (`SalonToolbarSearch` lines 541–591)

- **Placeholder Hygiene:** Strips any trailing ellipsis (`placeholder.replace(/\.{2,}$/, '').trim()`).
- **Input Element:** `w-full h-full pl-8 pr-3` (or `pr-7` when `value || isCompact`) `rounded-xl bg-transparent border-0 text-xs font-medium text-slate-800 dark:text-zinc-100 placeholder:font-normal placeholder:text-slate-400/95 dark:placeholder:text-zinc-400/80 focus:outline-none font-sans`.
- **Circular Clear Chip (`w-4 h-4 rounded-full`):** Visible when `value || isCompact` (`bg-slate-300/75 hover:bg-slate-400/90 dark:bg-white/16 dark:hover:bg-white/28` with `<X className="w-2.5 h-2.5 stroke-[2.5]" />`, preventing blur via `onMouseDown={(e) => e.preventDefault()}`).
- **Keyboard Shortcuts:** `/` focuses (and expands when compact); `Escape` clears query, collapses if compact, and blurs `<input>`.

---

## 5-condition responsive drawer choreography (`useSalonFilterController`)

In `SalonToolbarPrimitives.tsx` lines 149–153:

```ts
const isDualDrawerSearchInToolbar = !isPipoOpen && isFilterVisible && isRightInspectorOpen;
const isPipoWithOverlayDrawers = isPipoOpen && (isFilterVisible || isRightInspectorOpen);
const isSearchCompact = Boolean(isPipoWithOverlayDrawers || canvasWidth < 680);
const showToolbarSearch = true;
const showDrawerSearch = false;
```

| Workspace Condition | Search Presentation & Width |
|---|---|
| **1. Default Workspace** (`!isFilterVisible && !isRightInspectorOpen && !isPipoOpen`) | **Expanded:** `flex-1 min-w-[135px] sm:min-w-[175px] @[640px]:min-w-[210px] max-w-[320px]` |
| **2. Only Filter Open** (`!isPipoOpen && isFilterVisible && !isRightInspectorOpen`) | **Expanded** in upper toolbar |
| **3. Only Right Add / Inspector Open** (`!isPipoOpen && !isFilterVisible && isRightInspectorOpen`) | **Expanded** in upper toolbar |
| **4. Only Pipo AI Open** (`isPipoOpen && !isFilterVisible && !isRightInspectorOpen`) | **Expanded** (never collapse when only Pipo AI is open) |
| **5. Filter + Add Open (Pipo Closed)** (`isDualDrawerSearchInToolbar`) | Secondary utilities/view switcher fold into `...`; **Search stays Expanded** |
| **6. Pipo AI + Filter/Add Overlay Open (or `canvasWidth < 680`)** | **Click-to-Expand Icon Trigger (`.salon-tahoe-search-trigger`):** `h-8 w-8 rounded-xl`. Click (or `/`) expands inline to `w-44 @[520px]:w-56 max-w-full shrink`; blurring while empty or pressing `Escape` restores icon mode. |

---

## Related guidelines

- [toolbars.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/toolbars.md)
- [liquid-glass-and-materials.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/liquid-glass-and-materials.md)
- [color-and-dark-mode.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/color-and-dark-mode.md)
- [accessibility-and-fallbacks.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/accessibility-and-fallbacks.md)
