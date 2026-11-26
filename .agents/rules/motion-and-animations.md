---
trigger: model_decision
description: Verified motion choreography, cubic-bezier(0.22, 1, 0.36, 1) duration catalog, Framer Motion spring constants from SalonSplitInspector, SalonToolbarPrimitives, TahoeAnchoredPopover, and NotificationDrawer, GPU translate3d segmented slider, stationary hover invariant, and text shimmers.
---

# Motion and Animations

> **Section:** Foundations
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/components/salon/shared/SalonToolbarPrimitives.tsx`, `web/src/components/salon/shared/SalonSplitInspector.tsx`, `web/src/components/salon/shared/SalonSegmentedControl.tsx`, `web/src/components/salon/shared/SalonKpiStrip.tsx`, `web/src/components/salon/shared/SalonPagedForm.tsx`, `web/src/components/shared/TahoeAnchoredPopover.tsx`, `web/src/components/notifications/NotificationDrawer.tsx`, `web/src/app/globals.css`

Unified Apple ease-out timing catalog, critically damped spring physics constants, persistent GPU-composited sliding pill animation, stationary hover invariants, and subtle text shimmers.

---

## Best practices

- **Canonical Apple Ease-Out Curve (`[0.22, 1, 0.36, 1]`):** Structural drawer collapses, floating overlays, accordions, segmented pill slides, and crossfades use `cubic-bezier(0.22, 1, 0.36, 1)` (`ease: [0.22, 1, 0.36, 1]`).
- **Symmetric Open & Close Collapse Physics (`0.20s`):** Docked left filter rails and docked `surface="slate"` right inspectors animate both `width` (`0 <-> width` or `'auto'`) and the adjacent `12px` flex gap (`marginRight: 0 <-> 12` / `marginLeft: 0 <-> 12`) over `0.20s` while keeping a fixed pixel width + `shrink-0` on the inner card.
- **Stationary Outer Shell on Inner Crossfades (`0.12s`):** Both `SalonSplitInspector` and `SalonPagedForm` crossfade inner views/pages (`opacity: 0 -> 1` over `0.12s`) inside an anchored stationary outer shell.
- **Stationary Hover Invariant (`transform: none`):** Notification corner `[×]` (`.cornerDismiss`), hover action capsules (`.hoverAction`), and timestamps (`.timeLabel`) enforce `transform: none` on `:hover` so buttons never jump away from the pointer. Animate visibility purely via `opacity` (`120ms ease`) and surface color (`140ms ease`).

---

## Verified transition & duration catalog

| UI Transition / Component | Duration | Easing Curve | Exact Animated Properties |
|---|---|---|---|
| **Docked Left Filter (`SalonAdaptiveFilterDrawer`)** | `0.20s` | `[0.22, 1, 0.36, 1]` | `width: 0 <-> width (252)`, `marginRight: 0 <-> 12`, `opacity: 0 <-> 1`, `x: -12 <-> 0` |
| **Floating Left Filter Overlay (`overlay`)** | `0.16s` | `[0.22, 1, 0.36, 1]` | `opacity: 0 <-> 1`, `y: -6 <-> 0`, `scale: 0.985 <-> 1` (`origin-top-left`) |
| **Docked Right Inspector (`surface="slate"`)** | `0.20s` | `[0.22, 1, 0.36, 1]` | `width: 0 <-> 'auto'`, `marginLeft: 0 <-> 12`, `opacity: 0 <-> 1`, `x: 12 <-> 0` |
| **Docked Right Inspector (`surface="default"`)** | `0.16s` | `[0.22, 1, 0.36, 1]` | `opacity: 0 <-> 1`, `x: 16 <-> 0` (`exit x: 12`), fixed `ml-3` |
| **Floating Right Inspector (`floating`)** | `0.16s` | `[0.22, 1, 0.36, 1]` | `opacity: 0 <-> 1`, `x: 20 -> 0 -> 16`, `scale: 0.99 <-> 1` |
| **Inspector Inner Switch & Paged Form Step** | `0.12s` | Default ease | Inner `motion.div` `opacity: 0 -> 1 -> 0` (outer shell stays mounted) |
| **KPI Widget Strip (`SalonKpiStrip`)** | `0.20s` | `[0.22, 1, 0.36, 1]` | `height: 0 <-> 'auto'`, `opacity: 0 <-> 1` |
| **Filter Disclosure (`SalonFilterDisclosureSection`)** | `0.18s` | `[0.22, 1, 0.36, 1]` | `height: 0 <-> 'auto'`, `opacity: 0 <-> 1`; `<ChevronDown />` `duration-200` rotate |
| **Segmented Pill Slider (`.salon-tahoe-thumb`)** | `200ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | CSS `transform` (`translate3d`), `width`, `height` on persistent DOM `<span>` |
| **Features Rail Width (`TahoeShell.module.css`)** | `220ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | CSS `width` (`224px` <-> `56px`) |
| **Notification Drawer Tray (`NotificationDrawer`)** | `0.22s` | `[0.22, 1, 0.36, 1]` | `x: 'calc(100% + 24px)' <-> 0` |
| **Expanded Notification Stack Items** | `0.16s` | `[0.22, 1, 0.36, 1]` | `opacity: 0 <-> 1`, `y: -6 <-> 0`; Group dismissal exit `0.14s`, `x: 20`, `[0.4, 0, 1, 1]` |
| **Dashboard Greeting Hero Slides (`SalonHubView`)** | `0.36s` / `0.32s` | `[0.22, 1, 0.36, 1]` | Headline `y: 8, blur(4px) -> 0` (`exit y: -6`); Subtitle `0.06s` delay `y: 4 -> 0`; cycles every `16s` |
| **W3C Theme Diagonal Slice (`globals.css`)** | `650ms` | `cubic-bezier(0.16, 1, 0.3, 1)` | `clip-path` diagonal `45deg` polygon wipe on `::view-transition-new(root)` |

---

## Verified Framer Motion spring constants

```ts
// SalonToolbarPrimitives.tsx & SalonSplitInspector.tsx (Mobile Sheets)
export const SALON_FILTER_RAIL_SPRING = { type: 'spring', stiffness: 420, damping: 36, mass: 0.85 } as const;
export const SALON_INSPECTOR_SPRING   = { type: 'spring', stiffness: 420, damping: 36, mass: 0.85 } as const;

// TahoeAnchoredPopover.tsx & TahoeConfirmPopover.tsx
const POPOVER_SPRING = { type: 'spring', stiffness: 460, damping: 36, mass: 0.8 } as const;
const SHEET_SPRING   = { type: 'spring', stiffness: 420, damping: 34, mass: 0.85 } as const;

// NotificationDrawer.tsx (Liquid Glass Filter Tab Capsule layoutId="notif-tab-pill")
const TAB_SPRING = { type: 'spring', stiffness: 500, damping: 36 } as const;
```

---

## Subtle micro-interactions & active shimmers (`globals.css`)

- **KPI Card Hover Lift (`SalonKpiCard`):** Clickable KPI cards apply `hover:-translate-y-[1px] hover:border-slate-300 transition-all duration-150` inside a `pt-0.5` container so borders never clip.
- **Calendar Card Deck Stack Expansion (`NotificationDrawer.tsx`):** Peeking layers behind Lead Card #1 use `scale-[0.96] translate-y-[6px]` (`opacity-85`) and `scale-[0.92] translate-y-[11px]` (`opacity-70`); expanded child items animate with GPU `opacity` + `y: -6 -> 0` (zero `scaleY` text stretch).
- **Editorial Status Text Shimmers (`globals.css` lines 738–829):**
  - `.salon-active-shimmer` (`#64748b -> #0f172a -> #64748b` light / `#a1a1aa -> #ffffff -> #a1a1aa` dark over `2.4s linear infinite`)
  - `.salon-active-shimmer-teal` (`#0f766e -> #14b8a6` light / `#5eead4 -> #ffffff` dark) — used on live status text like `In Chair` in Schedule Appointment Details.
  - `.salon-active-shimmer-amber` (`#b45309 -> #f59e0b` light / `#fcd34d -> #ffffff` dark).
  - Under `@media (prefers-reduced-motion: reduce)`, all shimmers cleanly degrade to static `color: inherit`.

---

## Related guidelines

- [segmented-controls.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/segmented-controls.md)
- [filter-drawers.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/filter-drawers.md)
- [inspector-drawers.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/inspector-drawers.md)
- [notifications.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/notifications.md)
- [accessibility-and-fallbacks.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/accessibility-and-fallbacks.md)
