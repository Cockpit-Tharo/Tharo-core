---
trigger: model_decision
description: Accessibility standards, 28x28pt desktop and 44x44pt touch hit targets, invisible ::after and ::before hit-area expansion, keyboard shortcut hierarchy (/ search and layered Escape), and exact verified @supports and @media fallback CSS blocks from globals.css, TahoeShell.module.css, and NotificationDrawer.module.css.
---

# Accessibility and Fallbacks

> **Section:** Foundations
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/app/globals.css`, `web/src/components/notifications/NotificationDrawer.module.css`, `web/src/components/layout/TahoeShell.module.css`, `web/src/components/salon/shared/SalonToolbarPrimitives.tsx`, `web/src/components/shared/TahoeAnchoredPopover.tsx`

Pointer/touch hit targets, invisible pseudo-element hit expansion, `/` and layered `Escape` keyboard hierarchy, ARIA contracts, and all mandatory compositor/reduced-transparency/reduced-motion fallbacks.

---

## Best practices

- **Hit-Area Minimums & Invisible Pseudo-Element Expansion:**
  - **Desktop (`@media (hover: hover) and (pointer: fine)`):** Minimum `28×28 pt` default (`20×20 pt` compact icon minimum). Compact controls like pagination arrows (`w-7 h-7`) and icon buttons (`w-8 h-8`) carry mobile touch expansion `after:content-[''] after:absolute after:-inset-1.5 md:after:hidden`.
  - **Mobile / Touch (`< 640px` / coarse pointer):** Minimum `44×44 pt` target (`min-h-[44px] sm:min-h-0` on `TahoeConfirmPopover` sheet buttons; `inset: -10px` on `.cornerDismiss::after` and `inset: -8px` on `.iconLens::after`, tightening to `inset: -6px` / `-3px` on fine pointer).
  - **Top-Left Diagonal Hover Bridge (`NotificationDrawer.module.css`):** `.cardWrapper::before` (`top: -12px; left: -12px; width: 44px; height: 44px; border-radius: 9999px; z-index: 0`) preserves continuous `:hover` state while sliding onto the `-top-1.5 -left-1.5` corner `[×]` button.
- **Zero Chrome Focus Ring Leakage (`globals.css`):**
  - `:focus-visible` uses clean `outline: 2px solid rgba(100, 116, 139, 0.45); outline-offset: 2px;`.
  - `input:focus-visible, textarea:focus-visible, select:focus-visible, [data-salon-select]:focus-visible` explicitly suppress jarring default browser outlines (`outline: none`).
  - Under `@media (hover: hover) and (pointer: fine)` in `NotificationDrawer.module.css`, hover-only controls hide cleanly (`opacity: 0; pointer-events: none`), remaining persistently accessible on touch devices without hover capability.

---

## Keyboard navigation contract

1. **`/` (Toolbar Search Shortcut — `SalonToolbarPrimitives.tsx`):**
   - Pressing `/` (with no `metaKey`/`ctrlKey`/`altKey` when focus is outside `INPUT`, `TEXTAREA`, `SELECT`, or `isContentEditable`) calls `e.preventDefault()`, expands `.salon-tahoe-search-trigger` if `isCompact === true`, and focuses `<input>` via `requestAnimationFrame`.
2. **`Escape` (Layered Dismissal Priority):**
   - **Popovers & Confirmations (`TahoeAnchoredPopover.tsx` capture listener `zIndex 270–280`):** Calls `e.stopPropagation()` and closes open confirmation/utility popovers before anything underneath reacts.
   - **Portaled Select / Date / Time Pickers (`SalonSelect` / `SalonDatePicker` / `SalonTimePicker`):** Close menu and return focus to trigger button.
   - **Notification Center Two-Step Confirm (`NotificationDrawer.tsx`):** First `Escape` cancels `[ Confirm Clear | Cancel ]`; second `Escape` closes the Notification Drawer.
   - **Search Input (`SalonToolbarSearch`):** Clears query (and collapses if compact) + blurs `<input>`.
   - **Floating Filter Overlays & Right Inspectors (`SalonAdaptiveFilterDrawer` / `SalonSplitInspector`):** Dismisses active overlay or docked inspector.
3. **Full Keyboard Support on `SalonSelect`:** `Enter`, `Space`, `ArrowDown`, `ArrowUp`, `Home`, `End`, `Tab`, `Escape`, and 500ms type-ahead prefix matching.

---

## Verified CSS & Framer Motion fallback blocks (`globals.css`)

Every glass surface and motion transition in the app includes all three accessibility/compositor tiers:

### 1. Unsupported `backdrop-filter` fallback (`@supports not`)

```css
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .salon-liquid-glass { background-color: rgba(255, 255, 255, 0.97); }
  .dark .salon-liquid-glass { background-color: rgba(28, 28, 34, 0.97); }
  .salon-tahoe-track, .salon-tahoe-thumb { background-color: rgba(255, 255, 255, 0.94); }
  .dark .salon-tahoe-track, .dark .salon-tahoe-thumb { background-color: rgba(46, 46, 54, 0.94); }
  .salon-tahoe-search-well, .salon-tahoe-search-trigger { background-color: rgba(241, 245, 249, 0.96); }
  .dark .salon-tahoe-search-well, .dark .salon-tahoe-search-trigger { background-color: rgba(34, 34, 42, 0.96); }
}
```

### 2. Reduced transparency & increased contrast (`prefers-reduced-transparency` / `prefers-contrast`)

```css
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
  .salon-liquid-glass {
    background-color: #ffffff;
    backdrop-filter: none; -webkit-backdrop-filter: none;
    border-color: rgba(15, 23, 42, 0.22);
  }
  .dark .salon-liquid-glass {
    background-color: #1c1c20;
    backdrop-filter: none; -webkit-backdrop-filter: none;
    border-color: rgba(255, 255, 255, 0.28);
  }
  .salon-tahoe-track, .salon-tahoe-thumb, .salon-tahoe-search-well, .salon-tahoe-search-trigger {
    backdrop-filter: none; -webkit-backdrop-filter: none;
  }
  .salon-tahoe-track, .salon-tahoe-thumb {
    background-color: rgba(255, 255, 255, 0.98);
    border-color: rgba(15, 23, 42, 0.18);
  }
  .dark .salon-tahoe-track, .dark .salon-tahoe-thumb {
    background-color: rgba(48, 48, 56, 0.98);
    border-color: rgba(255, 255, 255, 0.28);
  }
  .salon-tahoe-search-well, .salon-tahoe-search-trigger {
    background-color: #f8fafc;
    border-color: rgba(15, 23, 42, 0.22);
  }
  .dark .salon-tahoe-search-well, .dark .salon-tahoe-search-trigger {
    background-color: rgba(40, 40, 48, 0.98);
    border-color: rgba(255, 255, 255, 0.28);
  }
}
```

### 3. Reduced motion (`prefers-reduced-motion`) & Framer Motion

- CSS resets `.salon-liquid-glass`, `.salon-tahoe-track`, `.salon-tahoe-thumb`, `.salon-tahoe-search-well`, `.salon-tahoe-search-trigger`, `.salon-active-shimmer*`, `.featuresRail*`, `.cornerDismiss`, and `::view-transition-*(root)` (`animation: none !important; transition: none !important;` / `0.01ms !important`).
- React animation trees (`SalonSplitInspector`, `SalonKpiStrip`, `SalonPagedForm`, `TahoeAnchoredPopover`, `NotificationDrawer`, `SalonHubView` Greeting) wrap transitions in `<MotionConfig reducedMotion="user">`, and `SalonSegmentedControl` checks `window.matchMedia('(prefers-reduced-motion: reduce)').matches` before setting CSS `transition`.

---

## Related guidelines

- [liquid-glass-and-materials.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/liquid-glass-and-materials.md)
- [motion-and-animations.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/motion-and-animations.md)
- [color-and-dark-mode.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/color-and-dark-mode.md)
- [search-fields.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/search-fields.md)
- [tooltips-and-hover-pills.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/tooltips-and-hover-pills.md)
