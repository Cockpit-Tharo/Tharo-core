---
trigger: model_decision
description: Collapsible Liquid Glass navigation rail (FloatingNavRail.tsx, 224px/56px desktop and 320px mobile drawer), active branch header, semantic navGroups, Mint Light / Blue Dark active pill (.salon-nav-selected), disabledPages gating, 5-vertical OS switcher, and collapsed breakout tooltips.
---

# Sidebars and Navigation

> **Section:** Shell & Navigation
> **Platforms / Scope:** Universal Tharo OS Core (`web/src/components/layout/FloatingNavRail.tsx`, `TahoeShell.module.css`, `globals.css`, `config/verticals/*`)

Collapsible Liquid Glass primary navigation rail (`FloatingNavRail`), `[Branch/Location]` header identity, grouped multi-line navigation items, Mint Light / Blue Dark active states, `disabledPages` gating, 5-vertical OS switcher, and `< 1024px` mobile slide drawer.

---

## 1. Desktop Rail Geometry, Glass & Branch Identity

- **Widths & Motion (`FloatingNavRail.tsx`, `TahoeShell.module.css`):**
  - Expanded: `w-[224px]`; Collapsed: `w-[56px]` (persisted via `localStorage['tharo_features_expanded']`).
  - Smooth CSS transition: `width 220ms cubic-bezier(0.22, 1, 0.36, 1)`.
- **Glass Surfaces (`TahoeShell.module.css`):**
  - `.featuresRailLight`: `rgba(255, 255, 255, 0.86)` `blur(24px) saturate(160%)`, `border-right: 1px solid rgba(15, 23, 42, 0.08)`.
  - `.featuresRailDark`: `rgba(16, 16, 20, 0.88)` `blur(24px) saturate(160%)`, `border-right: 1px solid rgba(255, 255, 255, 0.08)`.
- **46px Header Alignment (`h-[46px] px-2.5 border-b`):** Matches `Header.tsx` desktop height 1:1. Displays the active OS glyph (`activeOSMeta.icon`), active `[Branch/Location]` name (`currentBranch?.name?.trim() || currentVertical.displayName`, `text-[13px] font-semibold`), location subtitle (`[city, state]` or `address`, `text-[11px]`), and `<PanelLeftClose />` toggle (`data-testid="features-collapse-toggle"`). Hovering the collapsed badge swaps cleanly to `<PanelLeftOpen />`.
- **Overflow Scroll Cue:** `.scrollEdgeMask` applies `10px` top / `14px` bottom fade masks plus a `"Scroll for more"` indicator when `hasMoreBelow`.
- **Collapsed Mode Breakout Pills (`.floatingTooltipPillLight/Dark`):** `position: absolute; left: calc(100% + 6px); transform: translateY(-50%); z-index: 80; border-radius: 9999px; padding: 5px 12px; font-size: 12px; font-weight: 500;` fading in over `120ms ease-out`.

---

## 2. Semantic Navigation Groups, Active States & OS Catalog

- **Semantic Group Layout (`navGroups`):**
  - Vertical configs define `navPages` and optional `navGroups` (`{ id, label, pageIds[] }`) separated by `1px` hairline dividers and `text-[11px] font-semibold` headers.
  - Any page listed in `disabledPages` (tenant feature flag or HQ runtime page kill switch) is automatically excluded from the rail.
  - Expanded rail titles wrap cleanly (`whitespace-normal break-words`, never `truncate` or `line-clamp-1`). Compact high-density verticals (such as 13-item grouped configs) may hide `page.sublabel` on desktop expanded mode (`!compactVertical`) for effortless single-screen scan.
- **Exact Navigation Item States (`globals.css:1671-1745, 1215-1238`):**
  - **Rest (`.salon-tahoe-nav-item`):** `border-color: transparent`, text `#475569` (dark `#a1a1aa`), `140ms ease` transitions.
  - **Desktop Hover (unselected, fine pointer):** Light `rgba(241,245,249,0.94)` border `rgba(15,23,42,0.16)` text `#09090b`; Dark `rgba(255,255,255,0.085)` border `rgba(255,255,255,0.18)` text `#f4f4f5` + top/bottom specular bevels.
  - **Active (`.salon-nav-selected`):**
    - **Light Mode (Mint Glass):** `background-color: rgba(128,239,128,0.26)`, `linear-gradient(125deg, rgba(128,239,128,0.34) 0%, rgba(128,239,128,0.24) 60%, rgba(128,239,128,0.16) 100%)`, border `rgba(9,9,11,0.36)`, text `#09090b` (hover tint `0.32 -> 0.42`; reduced-transparency fallback `#d4f9d4`).
    - **Dark Mode (Cool Slate-Blue Glass Swatch):** `background-color: rgba(92,144,202,0.28)`, `linear-gradient(125deg, rgba(92,144,202,0.36) 0%, rgba(92,144,202,0.26) 60%, rgba(92,144,202,0.18) 100%)`, border `rgba(147,197,253,0.36)`, text `#ffffff`, top bevel `rgba(219,234,254,0.24)` (hover `0.35 -> 0.44` border `0.50`; reduced-transparency fallback `#283B4E` / hover `#2E445B`).
- **Bottom Rail Controls & 5-Vertical OS Switcher (`OS_CATALOG`):**
  - Switcher order: `developer_os` (`Developer OS`) -> `broker_os` (`Channel Partner OS`) -> `dental` (`Clinic OS`) -> `salon` (`Salon OS`) -> `wedding_os` (`Event Planner OS`), paired below with `Edit Widgets` and `Appearance` pills.

> **Current Code Note:** Canonical `salonConfig.tsx` groups `13` modules into `5` `navGroups`: *Daily Operations* (`Dashboard`, `Schedule`, `Waitlist`), *Customer & Service Management* (`Clients`, `Loyalty & Packages`, `Digital Forms`, `Service Menu`), *Financial Management* (`Point of Sale`, `Invoices`, `Expenses`), *Workforce Management* (`Staff & Shifts`, `Payroll`), and *Business Resources* (`Inventory`), with desktop sublabels hidden (`isSalonVertical`).

---

## 3. Mobile & Tablet Navigation Drawer (`< 1024px`)

- Renders at `z-[125]`: `w-[min(320px,calc(100vw-1rem))]` inside `bg-white/95 dark:bg-[#121216]/95 backdrop-blur-2xl rounded-2xl` over `bg-black/25`, respecting top/bottom safe-area + `--keyboard-inset` offsets.
- Locks `document.body` scroll while open and supports smooth left-swipe dismissal when **`dx < -48 && Math.abs(dx) > Math.abs(dy) * 1.2`**.

---

## 4. Strict Prohibitions

- Never render static `badge: 'Active'` pills beside navigation items.
- Never place `truncate` / `line-clamp-1` on expanded desktop navigation labels.
- Never display generic OS headings instead of `currentBranch.name` in the rail header when a `[Branch/Location]` is selected.

---

## Related Guidelines

- [platform-shell-and-top-bar.md](./platform-shell-and-top-bar.md)
- [design-principles.md](./design-principles.md)
- [typography-and-copy.md](./typography-and-copy.md)
- [tooltips-and-hover-pills.md](./tooltips-and-hover-pills.md)
- [headers-and-kpi-widgets.md](./headers-and-kpi-widgets.md)
