---
trigger: model_decision
description: Accessibility standards, 28x28pt desktop and >=44x44px coarse .tahoe-touch-target expansion, restored scoped teal :focus-visible rings, <1024px 16px anti-zoom sheet inputs, keyboard shortcuts (/, ⌘K, Alt+V, layered Escape), and compositor/reduced-motion fallbacks.
---

# Accessibility and Fallbacks

> **Section:** Foundations
> **Platforms / Scope:** Universal Tharo OS Core (`web/src/app/globals.css`, `NotificationDrawer.module.css`, `TahoeShell.module.css`, shared pickers/drawers/popovers)

Pointer/touch hit targets, `.tahoe-touch-target` pseudo-element hit expansion, scoped keyboard `:focus-visible` rings, iOS Safari anti-zoom form sizing, keyboard shortcut hierarchy, ARIA contracts, and all mandatory compositor/reduced-transparency/reduced-motion/coarse-pointer fallbacks.

---

## 1. Hit-Area Minimums & Coarse-Pointer Expansion

- **Desktop (`@media (hover: hover) and (pointer: fine)`):** Minimum `28×28 pt` interactive target (`20×20 pt` minimum on compact embedded icon buttons).
- **Mobile / Touch (`@media (hover: none), (pointer: coarse)` — `globals.css:1968-1983`):**
  - Apply `.tahoe-touch-target` on compact buttons/steppers/toggles (`w-6 h-6`, `w-7 h-7`, `w-8 h-8`) so an invisible centered `::after` expands interactive hit geometry to **`width: max(100%, 44px); height: max(100%, 44px); transform: translate(-50%, -50%)`** without altering visible button bounds.
  - Sheet action buttons enforce `min-h-[44px] sm:min-h-0`.
  - Notification Drawer corner dismiss `.cornerDismiss::after` expands `inset: -10px` on touch (`-6px` on fine pointer), and `.iconLens::after` expands `inset: -8px` (`-3px` fine).
- **Corner Hover Bridge (`NotificationDrawer.module.css`, `NextStepPopup.tsx`):**
  - Mount a `44×44px` circular invisible hover bridge (`::before` at `top: -12px; left: -12px; z-index: 0`) behind the `-top-1.5 -left-1.5` close pill (`z-30`) so mouse pointers never lose hover while moving across the corner gap.
- **Anti-Zoom Input Sizing (`< 1024px`, `globals.css:1854-1879`):**
  - All inputs, textareas, and selects inside vertical workspaces and mobile sheets enforce `font-size: max(16px, 1em)` (`16px` inside `[data-inspector-mode="sheet"]` / `[data-salon-mobile-modal="true"]`) plus `min-height: 44px` (`textarea`: `84px`) so iOS Safari never auto-zooms on focus.
- **Touch Accessibility Without `:hover`:**
  - Under `@media (hover: hover) and (pointer: fine)`, hover-revealed actions (Notification dismiss/Reply, KPI arrows) remain invisible until hovered; on touch/coarse devices, interactive affordances stay visible or use swipe-to-dismiss (`min-width: 1023px` / `(pointer: coarse)` rules).

---

## 2. Keyboard Focus & Navigation Hierarchy

- **Scoped Workspace Focus Rings (`globals.css:409-437`):**
  - Global baseline `:focus-visible`: `outline: 2px solid rgba(100, 116, 139, 0.45); outline-offset: 2px;` (`input/textarea/select` omit raw browser halo where focus is container-drawn).
  - Inside active vertical workspaces (`#salon-os-workspace` reference): buttons, links, `[role="button"]`, `[role="menuitem"]`, checkboxes, and radios restore crisp teal focus rings (`outline: 2px solid rgba(15, 118, 110, 0.65)` light / `rgba(45, 212, 191, 0.72)` dark, `offset: 2px`), and text/select inputs show `2px` teal (`0.55` / `0.60`, `offset: 1px`). *(Every vertical workspace selector should opt into this scoped `:focus-visible` rule.)*
- **Global & Workspace Shortcut Matrix:**
  - **`⌘K` / `Ctrl+K`:** Opens/closes Global Spotlight Search (`CommandSearchModal`).
  - **`/`:** Focuses and expands the active module's toolbar search well when focus is outside form inputs (`INPUT`, `TEXTAREA`, `SELECT`, `isContentEditable`).
  - **`Alt+V`:** Opens Pipo AI drawer (if closed) and toggles voice dictation (suppressed while typing inside inputs).
  - **`Alt+-` / `Alt+=`:** Zooms Semantic Atlas canvas out / in.
- **Layered `Escape` Priority:**
  1. `TahoeAnchoredPopover` / `ConfirmPopover` (`z-270..280`, capture phase calls `e.stopPropagation()`).
  2. Portaled `Select` / `DatePicker` / `TimePicker` (closes and restores focus to trigger).
  3. Notification Center two-step confirmation (first `Escape` cancels `Confirm Clear`; second closes drawer).
  4. Active Toolbar Search (clears query, collapses if compact, blurs `<input>`).
  5. Floating Filter Overlays, Right Split Inspectors, & Mobile Sheets.
- **ARIA Combobox/Listbox Support:** Custom `Select` supports `Enter`, `Space`, `ArrowDown`, `ArrowUp`, `Home`, `End`, `Tab`, `Escape`, and 500ms type-ahead prefix search.

---

## 3. Mandatory Multi-Tier Fallbacks (`globals.css`, `.module.css`)

1. **`@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))`:** Promotes solid `0.94–0.97` translucent light/dark neutrals across all `.salon-liquid-glass`, `.salon-tahoe-*` tracks, search wells, and drawers.
2. **`@media (prefers-reduced-transparency: reduce), (prefers-contrast: more)`:** Disables all `backdrop-filter` and gradients, switching glass chrome to high-contrast solid fills (`#ffffff` light / `#16171d` or `#1c1c20` dark; active nav `#d4f9d4` light / `#283B4E` -> `#2E445B` dark) with stronger borders (`0.18–0.28` / `#09090b`).
3. **`@media (prefers-reduced-motion: reduce)`:** Disables CSS transitions, status shimmers, and view transitions (`animation: none !important; transition: none !important;`), switches Atlas pulse ring to static `1.5px` outline, pairs `<MotionConfig reducedMotion="user">` across Framer Motion trees, and bypasses `transition` in JS `SegmentedControl` calculations.
4. **`@media (max-width: 1023px), (pointer: coarse)`:** Strips heavy `backdrop-filter` from scroll-heavy table shells (`0.94`), atlas stacks (`0.90/0.92`), toolbars (`0.92`), notifications (`0.95–0.99`), and bento widgets to preserve 60fps scroll without compositor jank.

---

## Related Guidelines

- [liquid-glass-and-materials.md](./liquid-glass-and-materials.md)
- [motion-and-animations.md](./motion-and-animations.md)
- [color-and-dark-mode.md](./color-and-dark-mode.md)
- [typography-and-copy.md](./typography-and-copy.md)
- [search-fields.md](./search-fields.md)
- [tooltips-and-hover-pills.md](./tooltips-and-hover-pills.md)
