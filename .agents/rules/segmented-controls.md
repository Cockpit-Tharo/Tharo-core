---
trigger: model_decision
description: Liquid Glass segmented controls (SalonSegmentedControl pattern, ViewModeToggle, CompactSegmentedLayersButton), 3px 4-side concentric .salon-tahoe-track + 240ms GPU translate3d slider (.salon-tahoe-thumb), shape='rect', coarse-pointer 40px track / 34px button rule, and double-click Grid->Atlas mode.
---

# Segmented Controls

> **Section:** Controls & Navigation
> **Platforms / Scope:** Universal Tharo OS Core (`SalonSegmentedControl.tsx`, `ToolbarCompactContext.tsx`, `globals.css`)

Concentric `3px` inset track geometry, `240ms` persistent GPU-composited sliding pill physics, rectangular `shape="rect"` option, `40px` coarse-pointer height rule, 2-slot `ViewModeToggle` with double-click Atlas zoom, and `CompactSegmentedLayersButton` compaction.

---

## 1. Concentric `3px` Track & `240ms` GPU Slider (`SalonSegmentedControl.tsx`)

- **Concentric Geometry (`h-8 p-[3px] rounded-xl` -> `h-[26px] rounded-[9px]`):**
  - `.salon-tahoe-track` omits CSS `border` (`border: none`) and draws its perimeter via `inset 0 0 0 1px` `box-shadow` so padding stays exactly `3px` on all 4 sides.
  - Shape prop (`shape: 'default' | 'rect'`): `'default'` uses `rounded-xl` track + `rounded-[9px]` item/thumb; `'rect'` uses `rounded-lg` track + `rounded-[5px]` item/thumb (used in compact sub-panels & pickers).
- **Persistent GPU `translate3d` Thumb (`240ms`):**
  - Never create per-tab `layoutId` spans on `SegmentedControl`. Render **one persistent `<span ref={thumbRef} className="... salon-tahoe-thumb" />`**.
  - Measured via `useLayoutEffect` + `ResizeObserver` (`offsetLeft`, `offsetTop`, `offsetWidth`, `offsetHeight`) and animated over **`240ms cubic-bezier(0.22, 1, 0.36, 1)`** across `transform`, `width`, `height` (`transition: 'none'` on first mount and under `prefers-reduced-motion`).
  - Zero `backdrop-filter` on `.salon-tahoe-thumb`; nested `backdrop-filter` on `.salon-tahoe-track` is also stripped whenever mounted inside blurred toolbars or headers (`globals.css:733-737`).
- **Coarse-Pointer Touch Height Parity (`ChatsView.tsx:5039`):**
  - Because touch/coarse controls inside touch tracks step up to `34px` minimum height, pair full-width touch segmented tracks with **`[@media(pointer:coarse)]:!h-[40px]`** (`34px` button + `2 × 3px` track padding = `40px`) so the inner thumb sits concentrically without clipping.
- **Width Stability & Override Guards:**
  - Keep `font-semibold` uniform across active (`text-[#0f766e] dark:text-teal-300`) and inactive (`text-slate-600 dark:text-white/65`) segments so sliding widths never jump.
  - Regex guards (`hasPaddingOverride = /\bpx-/`, `hasHeightOverride = /\bh-(?:\[[^\]]+\]|\S+)/`) preserve vertical track alignment unless custom heights are explicitly needed (e.g. mobile tabs).

---

## 2. Exact Track & Thumb CSS (`globals.css:470-507`)

- **`.salon-tahoe-track`:** Light `rgba(15,23,42,0.06)` + `inset 0 0 0 1px rgba(15,23,42,0.055), inset 0 1px 2px rgba(15,23,42,0.04)`; Dark `rgba(255,255,255,0.075)` + `inset 0 0 0 1px rgba(255,255,255,0.11), inset 0 1px 2px rgba(0,0,0,0.28)` (`blur(16px) saturate(150%)` when top-level).
- **`.salon-tahoe-thumb`:** Light `#ffffff`, `border: 1px solid rgba(15,23,42,0.06)` + white top bevel; Dark `rgba(255,255,255,0.15)`, `border: 1px solid rgba(255,255,255,0.18)` + top bevel.

---

## 3. `ViewModeToggle` & `CompactSegmentedLayersButton`

- **2-Slot `ViewModeToggle` (`[ <List /> | <LayoutGrid /> ]`, `SalonToolbarPrimitives.tsx:2585-2638`):**
  - Renders **2 compact icon slots (`w-7 px-0`)** using `<List className="w-3.5 h-3.5" />` (never `<TableIcon />`) and `<LayoutGrid />`.
  - When `includeAtlas = true`, double-clicking the Grid button toggles **Atlas Zoom View** (`<Grid3x3 />`), keeping the toolbar strictly 2 slots wide!
- **`CompactSegmentedLayersButton` (`ToolbarCompactContext.tsx`):**
  - Auto-engages when `compact ?? isToolbarCompact` is true: renders an `h-8 w-8 rounded-xl` `<Layers />` icon button (`data-compact-layers-switcher="true"`).
  - Single-click (`200ms` timer) opens portaled `TAHOE_GLASS_MENU_SURFACE` (`zIndex: 260`, `min-w-[184px] max-w-[260px]`); double-click cancels menu and cycles immediately to the next option.

> **Current Code Note (Salon Canonical Examples):** `Header` WhatsApp capsule (`Chats | Broadcast | Contacts | Templates`, `layoutId="wa-top-segment-thumb"` `spring(500,36)`), `Dashboard` horizon (`Day|Week|Month|Quarter|Year`), `POS` catalog (`All|Services|Retail|Packages`) + mobile (`Catalog|Cart & Billing`), `Staff` (`Roster|Attendance`), `Loyalty` (`Members|Active Passes|Package Templates|Promo Coupons|Gift Cards`), `Inventory` (`Catalog|Orders|Usage|Audit`), `Forms` (`Submissions|Templates|Allergies`), `Schedule` (`Day|Week|Month` + `Available|In Chair|Off Duty`), `Services` (`All|Quick|Extended`).

---

## Related Guidelines

- [toolbars.md](./toolbars.md)
- [motion-and-animations.md](./motion-and-animations.md)
- [liquid-glass-and-materials.md](./liquid-glass-and-materials.md)
- [cards-and-grids.md](./cards-and-grids.md)
