---
trigger: model_decision
description: Verified motion choreography, cubic-bezier(0.22, 1, 0.36, 1) duration catalog, Framer Motion spring constants across drawers/popovers/notifications/dock, GPU translate3d 240ms segmented slider, stationary hover invariant, and active text shimmers.
---

# Motion and Animations

> **Section:** Foundations
> **Platforms / Scope:** Universal Tharo OS Core (`SalonSplitInspector`, `SalonToolbarPrimitives`, `SalonSegmentedControl`, `NotificationDrawer`, `TahoeAnchoredPopover`, `EditWidgetsModal`, `globals.css`)

Unified Apple ease-out timing catalog, critically damped spring physics constants, GPU-composited sliding pill transitions, stationary hover invariants, view-transition theme slicing, and reduced-motion fallbacks.

---

## 1. Core Choreography Principles

- **Canonical Apple Ease-Out (`[0.22, 1, 0.36, 1]`):** Structural drawer collapses, floating overlays, KPI strip accordions, segmented thumbs, and inner crossfades use `cubic-bezier(0.22, 1, 0.36, 1)`. Exit dismiss curves use fast-out `cubic-bezier(0.32, 0.72, 0, 1)`.
- **Symmetric Open & Close Collapse (`0.20s`):** Docked left filter drawers (`252px + 12px` margin) and docked right inspectors (`width: 0 <-> 'auto' + 12px marginLeft`) animate symmetrically over `0.20s` while keeping inner cards fixed-width (`shrink-0`) so form labels never reflow during collapse.
- **Stationary Outer Shell on Inner Crossfades (`0.12s`):** Switching drawer panels (`panelKey`) or advancing `PagedForm` steps crossfades inner content (`opacity: 0 -> 1`, `0.12s`) without moving the outer shell.
- **Stationary Hover Invariant (`transform: none`):** Notification corner `[×]` (`.cornerDismiss`), hover action capsules (`.hoverAction`), and timestamps (`.timeLabel`) prohibit hover translation/scale jumps so controls never slide under the cursor. Animate visibility purely via `opacity` (`120ms ease`) and surface color (`140ms ease`).
- **Reduced Motion Blanket:** Wrap all Framer Motion trees in `<MotionConfig reducedMotion="user">` and guard custom CSS animations/shimmers/segmented transitions against `(prefers-reduced-motion: reduce)`.

---

## 2. Verified Transition & Duration Catalog

| UI Component / Transition | Duration | Curve | Exact Animated Properties |
|---|---|---|---|
| **Docked Left Filter Drawer** (`AdaptiveFilterDrawer`) | `0.20s` | `[0.22, 1, 0.36, 1]` | `width: 0 <-> 252`, `marginRight: 0 <-> 12`, `opacity`, `x: -12 <-> 0` |
| **Floating Left Filter Overlay** (`overlay`) | `0.16s` | `[0.22, 1, 0.36, 1]` | `opacity: 0 <-> 1`, `y: -6 <-> 0`, `scale: 0.985 <-> 1` (`origin-top-left`) |
| **Docked Right Inspector** (`SplitInspector`) | `0.20s` | `[0.22, 1, 0.36, 1]` | `width: 0 <-> 'auto'`, `marginLeft: 0 <-> 12`, `opacity`, `x: 12 <-> 0` |
| **Floating Right Inspector** (`floating`) | `0.16s` | `[0.22, 1, 0.36, 1]` | `opacity: 0 <-> 1`, `x: 20 -> 0 -> 16`, `scale: 0.99 <-> 1` |
| **Inspector Panel Swap / PagedForm Step** | `0.12s` | Default ease | Inner `opacity: 0 -> 1 -> 0` (outer shell stays mounted) |
| **KPI Widget Strip & Filter Disclosures** | `0.20s` / `0.18s` | `[0.22, 1, 0.36, 1]` | `height: 0 <-> 'auto'`, `opacity: 0 <-> 1`; `<ChevronDown />` `duration-200` rotate |
| **Segmented Pill Slider** (`.salon-tahoe-thumb`) | **`240ms`** | `cubic-bezier(0.22, 1, 0.36, 1)` | CSS `transform` (`translate3d`), `width`, `height` on persistent DOM `<span>` (`ResizeObserver` + `rAF`) |
| **Features Nav Rail Collapse** (`TahoeShell.module.css`) | `220ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | CSS `width: 224px <-> 56px` |
| **Mobile Features Slide Drawer** (`FloatingNavRail`) | `250ms` | `ease-out` | `translateX(-100%) <-> 0` |
| **Header WhatsApp Segmented Capsule** (`Header.tsx`) | `0.22s` | `[0.22, 1, 0.36, 1]` | `width: 0 <-> 'auto'`, `opacity: 0 <-> 1`, `scale: 0.96 <-> 1` |
| **Pipo AI Assistant Icon** (`PipoAIIcon.tsx`) | `450ms` | `[0.22, 1, 0.36, 1]` | Rotation `0deg <-> 180deg` (`200ms` drawer width `0 <-> 348/368px`) |
| **Notification Drawer Open / Exit** (`NotificationDrawer.tsx:539-560`) | Spring enter / `0.18s` exit (`opacity 0.14s`) | Bell origin `calc(100% - 26px) 24px`; exit `[0.32, 0.72, 0, 1]` | `scale: 0.92 <-> 1`, `y: -4 <-> 0`, `opacity: 0 <-> 1` (card swipe exit `190ms`) |
| **Expanded Notification Stack Items** | `0.16s` | `[0.22, 1, 0.36, 1]` | `opacity: 0 <-> 1`, `y: -6 <-> 0`; Group dismissal exit `0.14s`, `x: 20` |
| **Tab Content Slide & Hero Greeting Slides** | `200ms` tabs / `0.36s`+`0.32s` hero | `[0.22, 1, 0.36, 1]` | Tab `x: ±28 -> 0`; Hero headline `y: 8, blur(4px) -> 0` (no blur in compact mode), subtitle `+0.06s`, `16s` carousel |
| **Grid Card Desktop Hover Lift** | `150ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | Fine pointer only: `translateY(-2px)` (`-1px` when selected, `-1.5px` Atlas micro-tile) |
| **W3C Diagonal Theme Toggle** (`globals.css:298-357`) | `650ms` | `cubic-bezier(0.16, 1, 0.3, 1)` | Diagonal `45deg` `clip-path` polygon on `::view-transition-new(root)` (`>= 1024px`, fine pointer, motion-enabled only) |

---

## 3. Verified Framer Motion Spring Constants

```ts
// Mobile Bottom/Centered Sheets (AdaptiveFilterDrawer, SplitInspector, EditWidgetsModal)
export const FILTER_RAIL_SPRING = { type: 'spring', stiffness: 420, damping: 36, mass: 0.85 } as const;
export const INSPECTOR_SPRING   = { type: 'spring', stiffness: 420, damping: 36, mass: 0.85 } as const;

// Floating Popovers & Anchored Confirmations (TahoeAnchoredPopover, TahoeConfirmPopover)
export const POPOVER_SPRING = { type: 'spring', stiffness: 460, damping: 36, mass: 0.8 } as const; // UtilitySidePanels uses damping: 38
export const SHEET_SPRING   = { type: 'spring', stiffness: 420, damping: 34, mass: 0.85 } as const;

// Notification Drawer Bell-Anchored Pop & Segmented Header Pills
export const NOTIF_POP_SPRING = { type: 'spring', stiffness: 440, damping: 32, mass: 0.72 } as const;
export const TAB_TAB_SPRING   = { type: 'spring', stiffness: 500, damping: 36 } as const; // Header WA capsule & Notif filter track

// Mobile Golden Gate Bottom Dock Indicator
export const DOCK_PILL_SPRING = { type: 'spring', stiffness: 460, damping: 36, mass: 0.72 } as const;
```

---

## 4. Subtle Keyframes & Status Shimmers (`globals.css`)

- **Editorial Status Shimmers (`2.4s linear infinite`, `background-size: 200% 100%`):**
  - `.salon-active-shimmer` (`#64748b -> #0f172a -> #64748b` light / `#a1a1aa -> #fff -> #a1a1aa` dark)
  - `.salon-active-shimmer-teal` (`#0f766e -> #14b8a6` light / `#5eead4 -> #fff` dark) — active live progression states
  - `.salon-active-shimmer-amber` (`#b45309 -> #f59e0b` light / `#fcd34d -> #fff` dark)
- **Atlas Zoom Target Pulse (`0.9s`):** `@keyframes salonAtlasTargetPulse` flashes a `3px -> 0px` target outline (`rgba(9,9,11,0.5)` light / `rgba(255,255,255,0.65)` dark); degrades to static `1.5px` ring under reduced motion.
- **`rackFocus` (`420ms`) & `staggerSettle` (`380ms`):** Available subtle content settle keyframes (`blur(8px) scale(1.015) -> rest`, `y: 10px scale(0.99) -> rest`).

---

## Related Guidelines

- [segmented-controls.md](./segmented-controls.md)
- [filter-drawers.md](./filter-drawers.md)
- [inspector-drawers.md](./inspector-drawers.md)
- [notifications.md](./notifications.md)
- [accessibility-and-fallbacks.md](./accessibility-and-fallbacks.md)
