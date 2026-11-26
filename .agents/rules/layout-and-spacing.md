---
trigger: model_decision
description: Macro 12px spatial rhythm across SalonHubView and all 11 sub-modules (header-to-KPI-to-toolbar-to-content gap invariants), concentric corner radius formula, tri-pane split workspace, exact useAdaptiveWorkspaceLayout thresholds (1060/1020/700/680px), and zero horizontal overflow.
---

# Layout and Spacing

> **Section:** Foundations
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/components/salon/SalonHubView.tsx`, `web/src/hooks/useAdaptiveWorkspaceLayout.ts`, `web/src/components/salon/shared/SalonKpiStrip.tsx`, `web/src/components/salon/shared/SalonToolbarPrimitives.tsx`, `web/src/components/salon/shared/SalonSplitInspector.tsx`

Uniform `12px` (`0.75rem`) macro vertical & horizontal rhythm, concentric corner geometry, tri-pane split workspace choreography, and exact `useAdaptiveWorkspaceLayout.ts` responsive solver thresholds.

---

## Best practices

- **Uniform `12px` (`0.75rem`) Macro Vertical & Horizontal Rhythm (Widgets Shown or Hidden):**
  - Every page maintains an exact `12px` gap between Top Action Header -> KPI Widget Strip -> Upper Toolbar & Drawers -> Center Content Canvas -> Docked Left/Right Drawers.
  - Collapsing the KPI Widget Strip leaves the exact same `12px` vertical gap between the Top Action Header and the Upper Toolbar/Drawers (`0px` residual height from `SalonKpiStrip`, no double `24px` gap).
- **Concentric Border Radii:**
  $$R_{\text{inner}} = \max(R_{\text{outer}} - P, 6\text{px})$$
  - Toolbars: `p-2` (`8px` 4-side padding) + `rounded-2xl` (`16px`) outer shell housing `h-8 rounded-xl` (`12px`) controls.
  - Segmented Controls: `p-[3px]` (`3px` 4-side padding) + `rounded-xl` (`12px`) `.salon-tahoe-track` housing `h-[26px] rounded-[9px]` ($12 - 3 = 9\text{px}$) buttons and `.salon-tahoe-thumb`.
  - Confirm Popovers: `rounded-2xl` (`16px`) card with `rounded-xl` (`12px`) action buttons.
- **Desktop Viewport Lock vs. Mobile Natural Scroll (`globals.css`):**
  - On desktop (`>= 1024px`), `html, body` use `overflow: hidden; max-height: 100dvh;` so split workspace panes scroll internally without outer window bounce; on `< 1024px`, natural document vertical scroll activates (`overflow-y: auto`), while public pages `.public-scroll-page` always scroll naturally.

---

## Exact macro spacing implementation (`SalonHubView.tsx` & views)

1. **Workspace Scrollable Wrapper (`SalonHubView.tsx` line 1431):**
   ```tsx
   // Operational Sub-Modules:
   className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden lg:overflow-hidden lg:flex lg:flex-col px-3 sm:px-5 pt-2.5 sm:pt-3 pb-3 sm:pb-4 space-y-3 lg:space-y-0 scrollbar-none"
   // Dashboard:
   className="flex-1 overflow-y-auto overflow-x-hidden min-w-0 px-3 sm:px-5 pt-2.5 sm:pt-3 pb-3 sm:pb-5 space-y-3 scrollbar-none"
   ```
2. **Header + Collapsible KPI Strip + Tri-Pane Alignment:**
   - Top Action Header ends flush (`mb-0`) and the sub-module root wrapper starts flush inside `px-3 sm:px-5 pt-2.5 sm:pt-3 pb-3 sm:pb-4`.
   - `SalonKpiStrip` places `pt-0.5 px-0.5 pb-3` **inside** its collapsing `<motion.div>` (`height: 0 <-> 'auto'`). Because the center flex column has `space-y-3 lg:space-y-0 lg:gap-3` below the KPI strip:
     - **Widgets Shown:** Top padding (`12px` `sm:pt-3`) -> KPI Strip -> `pb-3` (`12px`) -> Upper Toolbar & Filter/Inspector Row -> `lg:gap-3` (`12px`) -> Content Card.
     - **Widgets Hidden:** `SalonKpiStrip` collapses to `height: 0`, so Upper Toolbar sits identically `12px` (`sm:pt-3`) below the Top Action Header.
3. **Tri-Pane Split Row & Center Column:**
   - Tri-pane row: `relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden w-full min-w-0`
   - Left docked drawer gap: `marginRight: 12` (`12px`) animated symmetrically with `width: 252`.
   - Center column: `flex-1 min-w-0 space-y-3 lg:space-y-0 flex flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3`.
   - Right docked inspector gap: `surface="slate"` animates `marginLeft: 12` (`12px`) with `width: 0 <-> 'auto'`; `surface="default"` uses `ml-3` (`12px`).

---

## Exact responsive solver thresholds (`useAdaptiveWorkspaceLayout.ts`)

`computeWorkspaceLayoutState` tracks `#salon-os-workspace` live container width (`workspaceWidth`), `isDesktopViewport` (`min-width: 1024px`), and global Pipo AI state (`#tharo-bento-viewport[data-pipo-open="true"]` / `tharo-pipo-state-change`):

```ts
export const RIGHT_DOCK_MIN_WORKSPACE_PX = 1060;
export const LEFT_DOCK_MIN_WORKSPACE_PX = 1020;
export const COEXIST_OVERLAY_MIN_PX = 700;
```

| Workspace Condition | Left Filter Mode (`leftFilterMode`) | Right Inspector Mode (`rightInspectorMode`) | Coexistence & Toolbar Behavior |
|---|---|---|---|
| **Spacious Desktop (`workspaceWidth >= 1060px`, `>= 1024px` viewport, Pipo closed)** | `docked` (`width: 252px`, `marginRight: 12px`) | `docked` (`compact`/`standard`/`wide` tier, `marginLeft: 12px`) | Left + Right can dock simultaneously side-by-side (`effectiveContentWidth = max(320, W - 266 - 344)`) |
| **Mid-Desktop (`1020px <= W < 1060px`, Pipo closed)** | `docked` (`252px`) | `floating` (`w-[360px] top-3 right-3 z-[45]`) | Right detaches cleanly over `#salon-os-workspace` |
| **Constrained Desktop (`W < 1020px` or `isPipoOpen === true`, viewport `>= 1024px`)** | `overlay` (`w-[264px] left-0 top-[58px] z-40`) | `floating` (`w-[360px] top-3 right-3 z-[45]`) | Both detach to Layer-0 un-dimmed Tahoe overlays |
| **Narrow Coexistence Guard (`workspaceWidth < 700px`)** | Auto-closes overlay when Floating Right Inspector opens (`canOverlaysCoexist = false`) | `floating` or `sheet` | Prevents left and right overlays from colliding |
| **Mobile & Tablet (`workspaceWidth < 680px` left / viewport `< 1024px` right)** | `mobile` (`< 680px`, `max-h-[84dvh] z-[100]`) | `sheet` (`< 1024px`, `max-h-[86dvh] z-[100]`) | Portal swipe-to-dismiss Apple HIG bottom sheets |

- **Automatic Toolbar Compact Trigger:** `isToolbarCompact = Boolean(isPipoOpen || (isLeftDocked && isRightDocked) || effectiveContentWidth < 880 || safeWidth < 1060)` (plus `SalonToolbarBar` self-measuring `< 680px`).

---

## Zero horizontal overflow invariant

- `document.documentElement.scrollWidth <= window.innerWidth` across `1440px`, `1280px`, `1024px`, `768px`, and `390px` with any drawer combination open.
- Every flex child wraps text (`min-w-0`) and secondary table columns merge via `@container` labeled sub-lines instead of scrolling horizontally.

---

## Related guidelines

- [toolbars.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/toolbars.md)
- [headers-and-kpi-widgets.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/headers-and-kpi-widgets.md)
- [filter-drawers.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/filter-drawers.md)
- [inspector-drawers.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/inspector-drawers.md)
- [tables-and-lists.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/tables-and-lists.md)
