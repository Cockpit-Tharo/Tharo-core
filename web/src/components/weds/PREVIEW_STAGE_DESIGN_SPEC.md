# Cross-OS Reference Spec — Elevated Frosted Pixel Canvas & iPhone 18 Pro Live Preview Stage

> **Status:** Approved & locked reference design (Event Planner OS, 2026-12-31).
> **Reference files:**
> - [`WeddingPreviewCanvasGlass.module.css`](./planner/WeddingPreviewCanvasGlass.module.css)
> - [`IPhone18ProFrame.tsx`](./themes/IPhone18ProFrame.tsx)
> - [`InviteHeroMobilePreviewFrame.tsx`](./planner/InviteHeroMobilePreviewFrame.tsx)
> - [`HostPortalMobilePreviewFrame.tsx`](./planner/HostPortalMobilePreviewFrame.tsx)
> - [`RoyalHaveliInteractivePreview.tsx`](./planner/RoyalHaveliInteractivePreview.tsx)
> - [`WeddingSectionScrollRail.tsx`](./planner/WeddingSectionScrollRail.tsx)

This spec documents **exactly how** the elevated frosted squared-pixel studio canvas, true-curve iPhone 18 Pro hardware mockup, 3D shadow hierarchy, and click-only section sync were built so future sessions can reproduce the exact quality in **Salon OS, Clinic OS, Real Estate OS, Developer OS**, or new Event Planner OS screens without re-tuning by trial and error.

---

## 1. Frosted Squared-Pixel Canvas Architecture (Outer Studio Frame Only)

### Why CSS Pseudo-Layers (Not Single-Element `backdrop-filter`)
`backdrop-filter` only blurs what renders **behind** an element — never the element's own `background-image`. Putting the pixel tile and blur on the same element produces zero frosting, and putting an opaque `background-color` on the pixel layer breaks `filter: drop-shadow(...)` into a rectangle outline instead of per-pixel relief.

Use **3 cleanly separated layers** inside a single container (`position: relative; isolation: isolate;`):

1. **Base container (`.previewCanvasGlass`):** Holds the solid matte base color, border, and outer 3D elevation shadow.
   - Light base: `#f3f6f9`
   - Dark Obsidian base: `#0e0f13`
2. **`::before` (`z-index: -2`, `inset: -4px`, `background-color: transparent`):** Holds **only** the `160×160` repeating `3×3` SVG squared-pixel tile (taken verbatim from `.salon-tahoe-canvas` geometry in `web/src/app/globals.css`). Because the background is transparent, `filter: drop-shadow(...)` elevates each individual `3×3` square subtly.
3. **`::after` (`z-index: -1`, `inset: 0`):** Holds the translucent frosted glaze + **`blur(1.1px)`** directly over `::before`.

> **Critical LightningCSS rule (Next.js / Tailwind v4):** Always declare `-webkit-backdrop-filter` **before** `backdrop-filter` so LightningCSS preserves both properties in Chromium and Safari.

### Calibrated Values (Goldilocks Sweet Spot)
| Token | Light Mode | Dark Mode (Neutral Obsidian) |
| --- | --- | --- |
| Base background | `#f3f6f9` | `#0e0f13` |
| Pixel SVG tile shades (`160×160`, `3×3` px) | `#86efac` (`0.24`), `#34d399` (`0.26`), `#10b981` (`0.28`), `#008069` (`0.32`), `#065f46` (`0.36`) | `#065f46` (`0.22`), `#059669` (`0.24`), `#00a884` (`0.28`), `#34d399` (`0.32`), `#6ee7b7` (`0.38`) |
| Per-pixel relief (`::before` filter) | `drop-shadow(0 0.5px 0.8px rgba(6,78,59,0.14))` | `drop-shadow(0 0.5px 1px rgba(0,0,0,0.45))` |
| Frosted glaze (`::after` bg) | `rgba(246, 248, 251, 0.36)` | `rgba(17, 18, 23, 0.36)` |
| Frosted sheen (`::after` gradient) | `linear-gradient(165deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.06) 52%, rgba(226,232,240,0.12) 100%)` | `linear-gradient(165deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.015) 52%, rgba(0,0,0,0.12) 100%)` |
| Frosted blur (`::after`) | `blur(1.1px) saturate(140%)` | `blur(1.1px) saturate(135%)` |
| Outer border | `1px solid rgba(15, 23, 42, 0.08)` | `1px solid rgba(255, 255, 255, 0.14)` |
| Outer 3D shadow | `inset 0 1px 0 rgba(255,255,255,0.88)`, `inset 0 -1px 0 rgba(15,23,42,0.05)`, `0 0 0 1px rgba(255,255,255,0.50)`, `0 0 22px -4px rgba(15,23,42,0.10)`, `0 12px 30px -10px rgba(15,23,42,0.15)`, `0 3px 9px -2px rgba(15,23,42,0.08)` | `inset 0 1px 0 rgba(255,255,255,0.18)`, `inset 0 -1px 0 rgba(0,0,0,0.44)`, `0 0 0 1px rgba(0,0,0,0.38)`, `0 0 26px -4px rgba(0,0,0,0.44)`, `0 14px 36px -10px rgba(0,0,0,0.62)`, `0 4px 10px -2px rgba(0,0,0,0.42)` |

### Why `blur(1.1px)` (Not `blur(18px)`)
Each square pixel is **`3×3px`** spaced **`16px`** apart. Blur radii `>= 6px` smear `3×3` squares into a flat grey wash. **`blur(1.1px)`** softens edges into frosted bokeh while keeping every square cleanly recognizable.

### Required Fallbacks
1. `@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))` — apply `filter: blur(1px)` directly on `::before` and slightly raise `::after` fill opacity (`0.44` light / `0.46` dark).
2. `@media (prefers-reduced-transparency: reduce), (prefers-contrast: more)` — hide `::before`, disable blur on `::after`, and render solid `#ffffff` / `#14151a` with stronger hairline borders.

### `/apple-design` Layer-Discipline Rule
Per `materials.md › Liquid Glass`, frosted glass belongs on **outer studio chrome**, **never** on the app/invitation content inside the iPhone screen, and avoid stacking nested heavy blur on controls (`Default (Live Draft)` stays a crisp standard surface).

---

## 2. iPhone 18 Pro Hardware Frame (`IPhone18ProFrame.tsx`)

- **Source geometry:** Figma node `6204:9` (`iPhone 18 Pro Glacier`), normalized to a symmetric `440×916` coordinate box (`432×904` Glacier Aluminum band, `402×874` OLED screen). Zero external URLs or PNG rasters — 100% inline vector SVG.
- **True continuous curves (no CSS `border-radius` kinks):**
  - Uses Figma's exact `cornerSmoothing=0.6` cubic-Bezier coefficients (`SQ_P=1.6`, `SQ_C1=1.039947`, `SQ_C2=0.759921`, `SQ_P1=0.546009`, `SQ_C3=0.357847`, `SQ_C4=0.204867`, `SQ_P2=0.108993`).
  - Concentric radii scaled from `w / 440`: Aluminum `r=76`, Rim+Shading `r=70`, Bezel `r=68`, OLED Screen `r=63`.
  - Dynamic `ResizeObserver` + `useLayoutEffect` computes exact paths using **`offsetWidth` / `offsetHeight` (NEVER `getBoundingClientRect()`)** because preview stages wrap the phone in CSS `transform: scale(...)`; using `getBoundingClientRect()` desyncs the `z-30` bezel seam and causes a floating black double-border inside the screen edge.
- **Material realism:**
  - Brushed Glacier Aluminum vertical gradient, masked-then-blurred `#FBFEFF` specular ridge highlight, chamfer crease, 4-corner `#1E2836` radial vignettes + bottom shade, 4 antenna breaks, curved top speaker cutout, and 4 side keys (`Action`, `Volume Up`, `Volume Down`, `Power`).
  - All SVG inner-shadow `<filter>` nodes explicitly set `colorInterpolationFilters="sRGB"` (default `linearRGB` washes out `#303030` black bezels into grey).
  - Normalized `objectBoundingBox` `<clipPath>` clips the OLED viewport, paired with a `z-30` `screenBorderPath` hairline `#000000` stroke so bright screens never leave white anti-alias fringes.
- **Dynamic Island & status bar:**
  - Exact `94×36` pill at `top=14` on `402px` screen with 5-layer TrueDepth optics (`halo`, `ring`, `glint`, multi-stop coated `glass`, `pupil`).
  - Rendered as a non-overlapping `shrink-0` flex header row (`9:41`, cellular bars, Wi-Fi, rounded capsule battery) with `statusTone="auto"` so ink & Home Indicator invert cleanly between Light and Dark modes.
  - Inner content wrapper keeps `overscroll-contain`.

---

## 3. 3D Shadow Hierarchy & Anti-Clipping Rules (Critical!)

To make the iPhone clearly float **above** the frosted canvas with **zero clipped shadow edges**:

| Layer | Shadow Value (Light) | Shadow Value (Dark) |
| --- | --- | --- |
| **iPhone 18 Pro** (leads z-hierarchy) | `drop-shadow(0 0 22px rgba(15,23,42,0.21)) drop-shadow(0 3px 12px rgba(15,23,42,0.16))` | `drop-shadow(0 0 27px rgba(0,0,0,0.76)) drop-shadow(0 3px 14px rgba(0,0,0,0.56))` |
| **Outer frosted canvas** (supports z-hierarchy) | `0 0 22px -4px rgba(15,23,42,0.10)`, `0 12px 30px -10px rgba(15,23,42,0.15)`, `0 3px 9px -2px rgba(15,23,42,0.08)` | `0 0 26px -4px rgba(0,0,0,0.44)`, `0 14px 36px -10px rgba(0,0,0,0.62)`, `0 4px 10px -2px rgba(0,0,0,0.42)` |

### 3 Layout Rules That Prevent Flat Clipped Shadows
1. **Centered halo, not heavy `dy`:** Use `dx=0, dy=0` primary Gaussian halo + small `dy=3px` contact shadow. Heavy `dy=18px` starves the top edge and pools shadow at the bottom.
2. **Phone stage padding + `overflow-visible`:** Inside the preview frame (`InviteHeroMobilePreviewFrame` / `HostPortalMobilePreviewFrame`), reserve `28px` breathing room in `ResizeObserver` (`availW = clientWidth - 28`, `availH = clientHeight - 28`) and set `stageRef` to `overflow-visible py-3.5 px-3` so the SVG `drop-shadow` fades smoothly to `0%` inside the frosted canvas.
3. **Outer slot `overflow-visible`:** Give the portal slot (`theme-right-preview-slot`) `p-3.5 sm:p-4 pl-2.5 overflow-visible` so the frosted canvas's left/top/bottom/right shadow is never sliced by a parent flex slot.

*(Note: Keep `overflow-hidden` on `.previewCanvasGlass` itself only so `::before`/`::after` clip cleanly to `rounded-2xl` — the phone sits >= `26px` inside those edges.)*

---

## 4. Interaction, Sync & Multi-Format Parity Rules

- **Identical phone dimensions across all preview modes:** `Interactive Web Theme`, `Video Invitation`, `Swipeable PDF Deck`, and `Host Portal` all mount `<IPhone18ProFrame maxWidthClass="max-w-[294px]" screenClassName="h-[600px] ...">` directly as the sole child of `phoneMeasureRef` (no stray jump-pill bars above one format).
- **Click-only preview sync (never passive scroll-spy):**
  - Passive left-pane scroll-spy causes jittery up-down lag inside the phone.
  - Only explicit clicks trigger phone scroll via a monotonic `{ sectionId, ceremonyId?, seq }` request: side scroll-rail dot clicks, direct section-card clicks (`onClickCapture`), and specific ceremony card clicks (`#prev-cer-${id}`).
- **Safe scrolling inside `transform: scale(...)`:** Always use relative `offsetTop` + `scroller.scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' })` — **never** `scrollIntoView()` (which can scroll outer page ancestors in scaled subtrees).
- **Monotonic form ordering:** Arrange editor stacks strictly top-to-bottom matching the phone preview's visual beats so clicking `01 → N` always progresses monotonically downward.
- **Persistent slim section rail:** Keep `WeddingSectionScrollRail` visible in full desktop view as well as constrained/drawer/mobile viewports whenever long stacked configuration forms sit beside a live preview (`Design & Preview`, `Host Portal`, `RSVP & Rules`).
- **Swipe decks inside scrollable phones:** Set `overscroll-x-contain` and `touchAction: 'pan-x pan-y'` on horizontal snap carousels so touch users can swipe slides horizontally **and** scroll vertically to RSVP/info below.

---

## 5. Adapting to Other OS Verticals (Salon, Clinic, Real Estate, etc.)

1. Copy `WeddingPreviewCanvasGlass.module.css` into the vertical's folder (or import it directly if acceptable under zone locks — never edit another OS's zone).
2. Swap **only** the 5 hex fills in the `::before` `160×160` SVG tile to match that OS's signature accent family (keep the exact opacities `0.24–0.36` light / `0.22–0.38` dark, `#f3f6f9` / `#0e0f13` bases, `blur(1.1px)`, shadows, and accessibility fallbacks unchanged).
3. Reuse `<IPhone18ProFrame>` directly inside the vertical's preview frame with `availW/availH - 28`, `overflow-visible py-3.5 px-3`, and outer slot `p-3.5 sm:p-4 pl-2.5 overflow-visible`.
4. Pair with a click-only `{ sectionId, seq }` sync and monotonic form ordering if the vertical has a scrollable mobile preview.
