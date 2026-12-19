---
trigger: model_decision
description: 4-Viewport responsive matrix (Mobile 360-430px, iPad 768-1023px, Hybrid Laptop 1024-1365px, Full Desktop 1440px+), macro 12px spatial rhythm, concentric border radii, useAdaptiveWorkspaceLayout solver thresholds (1060/1020/700/680px), safe-area/keyboard viewport CSS, and zero horizontal overflow.
---

# Layout and Spacing

> **Section:** Foundations
> **Platforms / Scope:** Universal Tharo OS Core (`web/src/app/layout.tsx`, `web/src/app/globals.css`, `web/src/hooks/useAdaptiveWorkspaceLayout.ts`, hub workspace views)

Uniform `12px` (`0.75rem`) macro spatial rhythm, concentric radius math, root keyboard/safe-area viewport handling, `useAdaptiveWorkspaceLayout` tri-pane solver thresholds, and the **4-Viewport Responsive Matrix**.

---

## 1. Macro Spatial Rhythm, Concentricity & Viewport Lock

- **Invariant `12px` (`0.75rem`) Macro Rhythm (Widgets Visible or Hidden):**
  - Maintain a uniform `12px` gap between Top Action Header -> KPI Strip (`pb-3`) -> Upper Toolbar / Drawers (`lg:gap-3`) -> Content Canvas -> Docked Left/Right Drawers (`marginRight: 12` / `marginLeft: 12`).
  - Collapsing the KPI Strip animates `height: 0 <-> 'auto'` around the `pb-3` wrapper (`0px` residual height), keeping the exact same `12px` Header-to-Toolbar gap with zero double margins.
- **Concentric Border Radii:** $$R_{\text{inner}} = \max(R_{\text{outer}} - P, 6\text{px})$$
  - Toolbars: `p-2` (`8px`) + `rounded-2xl` (`16px`) outer deck housing `h-8 rounded-xl` (`12px`) controls.
  - Segmented Controls: `p-[3px]` (`3px`) + `rounded-xl` (`12px`) track housing `h-[26px]` (coarse `34px`) `rounded-[9px]` buttons & sliding thumb.
  - Popovers & Modals: `rounded-2xl` (`16px`) / `rounded-[24px]` outer shells with `rounded-xl` (`12px`) inner buttons and wells.
- **Viewport Lock vs. Mobile Scroll & Soft Keyboard Integration (`layout.tsx`, `globals.css:59-85, 1810-1852`):**
  - `<meta name="viewport">` uses `viewportFit: "cover"` and `interactiveWidget: "resizes-content"`.
  - Authenticated root shell locks to `h-[calc(100dvh-var(--keyboard-inset,0px))] w-full overflow-hidden`.
  - Desktop (`>= 1024px`): `html, body { overflow: hidden; max-height: 100dvh; }` — internal split panes scroll independently without outer window bounce.
  - Mobile & Tablet (`< 1024px`): `html, body { overflow-y: auto; overscroll-behavior-y: auto; }` supports natural pull-to-refresh; operational workspace wrappers reserve `pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-4` so content clears the `62px` bottom floating dock.
  - Public portals (`.public-scroll-page`): always `overflow-x: clip !important; overflow-y: visible !important; height: auto !important;`.
  - Foldable dual-screen support (`@media (horizontal-viewport-segments: 2)`): `[data-salon-fold-split="true"]` renders 2-segment CSS grid across hinges and docks sheets cleanly onto Segment 2.

---

## 2. Adaptive Tri-Pane Solver (`useAdaptiveWorkspaceLayout.ts`)

`computeWorkspaceLayoutState` observes the live `#<vertical>-os-workspace` width via `ResizeObserver` (re-bound cleanly across tab/sub-tab transitions), `(min-width: 1024px)`, and Pipo AI state (`#tharo-bento-viewport[data-pipo-open="true"]`):

```ts
export const RIGHT_DOCK_MIN_WORKSPACE_PX = 1060;
export const LEFT_DOCK_MIN_WORKSPACE_PX  = 1020;
export const COEXIST_OVERLAY_MIN_PX      = 700;
```

| Condition | Left Filter Mode | Right Inspector Mode | Coexistence & Compaction Behavior |
|---|---|---|---|
| **Spacious Desktop** (`W >= 1060px`, `>= 1024px` viewport, Pipo closed) | `docked` (`w-[252px]`, `mr-3`) | `docked` (`compact`/`standard`/`wide`, `ml-3`) | Side-by-side tri-pane docking (`effectiveContentWidth = max(320, W - 266 - 344)`) |
| **Mid-Desktop** (`1020px <= W < 1060px`, Pipo closed) | `docked` (`252px`) | `floating` (`w-[360px] top-3 right-3 z-[45]`) | Right inspector floats cleanly over workspace canvas |
| **Constrained Desktop / Pipo Open** (`W < 1020px` or `isPipoOpen`, `>= 1024px`) | `overlay` (`w-[264px] left-0 top-[58px] z-40`) | `floating` (`w-[360px] top-3 right-3 z-[45]`) | Both detach to un-dimmed Layer-0 overlays |
| **Narrow Coexistence Guard** (`700px > W`, desktop/tablet overlays) | Auto-closes when Floating Right opens (`canOverlaysCoexist = false`) | `floating` or `sheet` | Prevents left and right overlays from colliding |
| **Mobile & iPad / Tablet** (`W < 680px` left / `< 1024px` viewport) | `mobile` (`< 680px`, `z-[120]`) | `sheet` (`< 1024px`, `z-[120]`) | Portaled swipe-dismiss bottom sheet (`<640px`) or centered dialog (`sm+` `420px`/`560px`) |

- **Toolbar Auto-Compaction Flag:** `isToolbarCompact = Boolean(isPipoOpen || (isLeftDocked && isRightDocked) || effectiveContentWidth < 880 || safeWidth < 1060)`, paired with `ToolbarBar` self-measurement at `compactThreshold = 680`.

---

## 3. 4-Viewport Responsive Matrix

| Viewport Band | Shell & Navigation Chrome | Upper Bar (`Header.tsx`) | Workspace Panes, Tables & Sheets | Performance & Touch Rules |
|---|---|---|---|---|
| **1. Mobile (`360–430px`)** `< sm` (`640px`) | Utility Rail hidden; Nav Rail is `w-[min(320px,calc(100vw-1rem))]` swipe drawer (`z-[125]`); `62px` Floating Bottom Dock (`Automate \| Connect \| Suggestions \| Profile`, auto-hides inside open thread/sheet/keyboard); Pull-to-Refresh active | `h-[calc(54px+env(safe-area-inset-top))]`; WA segmented bar shows icons only (`w-8 h-8`); `Automate`/`Connectors`/`Wallet`/`Suggestions` hidden from top bar; Search collapses to `32×32px` trigger; `Pipo/Bell` `36×36px` | Tables swap automatically (`hidden lg:block`) to 1-col / `500px+` 2-col mobile cards (`4..14` cards); Filters & Inspectors open as `z-[120]` full-width bottom swipe sheets (`rounded-t-[24px]`) w/ `--keyboard-inset` & `safe-area` cushion; Notification swipe-to-dismiss enabled | Mobile GPU fast path strips blur on tables/toolbars/atlas/widgets/notifications (`0.90–0.99` matte surfaces); `.tahoe-touch-target` `>= 44×44px`; `16px` inputs (zero iOS zoom) |
| **2. iPad / Tablet (`768–1023px`)** `md` `< lg` | Utility Rail hidden; Nav Drawer `320px`; Bottom Dock centered (`max-w-[420px]`); Pull-to-Refresh active | `h-[calc(54px+safe)]`; WA bar shows text labels; `Wallet` (`sm+`) & `Automate/Connectors` (`md+`) appear (icon-only if Search expands); Search `w-[132/144px]` | Still uses `lg:hidden` **mobile card grid** (1–2 cols) + centered iPad **modal dialogs** (`sm:max-w-[420px]` filter / `sm:max-w-[560px]` inspector, `sm:rounded-[24px]`, `z-[120]`); Automate left palette (`264px`) auto-collapses at `768px`; Communication Drawer overlays `<1024px` | Coarse touch blur disabled `<1024px`; `min-h-[44px]` / `16px` sheet inputs; `.mobile-landscape-hide` frees height on `max-h: 480px` |
| **3. Hybrid Laptop (`1024–1365px`)** `lg`..`< xl+` | `html/body` scroll-locked; `52px` Utility Rail + `224/56px` Nav Rail visible; mobile dock & pull-to-refresh hidden | `h-[46px]`; All top bar items (`Suggestions`, `Automate`, `Connectors`, `Wallet`, Search `190px` `lg` -> `270px` `xl`) visible | Desktop `@container` Grid (`1/2/3/4` cols) & `<table>` (`hidden lg:block`, `4..28` rows) active; At `1024px` (`W ~748–916px`), Left Filter & Right Inspector float as overlays; cross `1060px` around `1336–1365px` (when Nav collapsed) to dock both if Pipo is closed; opening Pipo (`348px`/`368px`) shifts drawers cleanly to overlay/floating | Full desktop `blur(18–40px)` optical glass active (`>= 1024px` enables W3C `650ms` theme wipe) |
| **4. Full Desktop (`1440px+`)** `xl+` | `52px` Utility Rail + `224px` expanded (or `56px` collapsed) Nav Rail | `h-[46px]`, Search `xl:w-[270px]`, all pills hovered/expanded | Workspace `~1164px` (Nav open) / `~1332px` (collapsed) -> both Left (`252px+12px`) and Right (`310/344/372px+12px`) dock side-by-side (`12px` gaps); Pipo (`368px`) transitions workspace to floating overlays symmetrically | Full 2-tier optical Liquid Glass + fine-pointer hover lifts (`translateY(-2px)`) & `55ms` hover pills |

---

## 4. Zero Horizontal Overflow Invariant

- Enforce `document.documentElement.scrollWidth <= window.innerWidth` across `390px`, `768px`, `1024px`, `1280px`, and `1440px` in both Light and Dark mode with any drawer/sheet open.
- Wrap all flex children (`min-w-0`), forbid overflowing horizontal strips on primary data tables (merge columns into `@container` `Column: Value` sub-lines), and bind `.mobile-landscape-hide` on non-essential subtitles for short landscape phones (`max-height: 480px and max-width: 1023px`).

---

## Related Guidelines

- [toolbars.md](./toolbars.md)
- [headers-and-kpi-widgets.md](./headers-and-kpi-widgets.md)
- [filter-drawers.md](./filter-drawers.md)
- [inspector-drawers.md](./inspector-drawers.md)
- [tables-and-lists.md](./tables-and-lists.md)
- [cards-and-grids.md](./cards-and-grids.md)
