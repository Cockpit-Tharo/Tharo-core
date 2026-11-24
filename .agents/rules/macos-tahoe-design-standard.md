)---
trigger: always_on
description: Mandatory macOS 26 (Tahoe / Golden Gate) Optical Liquid Glass design specification, exact CSS/motion parameters, and Apple HIG baseline for all future Apple-inspired Tharo UI components.
---

# macOS 26 (Tahoe / Golden Gate) & Apple HIG Design Standard

Every Apple-inspired component, sheet, popover, toolbar, notification surface, or control in Tharo MUST adhere to **macOS 26 (Tahoe / Golden Gate)** Optical Liquid Glass craftsmanship and the Apple Human Interface Guidelines (`@[/Users/ronakrathod/Desktop/Tharo /.agents/skills/apple-design]`). Do NOT revert to flat opaque sidebars, single-tier Sequoia frost, or generic web modal templates.

- **Gold-Standard Reference Implementation:** [NotificationDrawer.tsx](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/web/src/components/notifications/NotificationDrawer.tsx) and [NotificationDrawer.module.css](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/web/src/components/notifications/NotificationDrawer.module.css).
- **Mandatory Co-Constraint:** Every implementation MUST simultaneously satisfy [ui-design-rules.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/ui-design-rules.md). See **Section 5** below for the exact harmonization contract.

---

## 1. Core Apple HIG Principles (`apple-design`)

Grounded directly in `/Users/ronakrathod/Desktop/Tharo /.agents/skills/apple-design/`:

1. **Eight Design Principles (`design-principles.md`):** Purpose, Agency, Responsibility, Familiarity, Flexibility, Simplicity, Craft, Delight ("don't mistake delight for decoration"). Every element must earn its place; remove redundant metadata, footer bars, and decorative badges.
2. **Strict Two-Layer Material Discipline (`liquid-glass.md`, `materials.md`):**
   - **Content layer** (tables, feeds, forms, app canvas): opaque or standard neutral surfaces — **never** spam Liquid Glass onto static background content rows.
   - **Functional / overlay layer** (floating trays, sheets, popovers, toolbars, segmented controls, notification cards): the **only** place Liquid Glass belongs.
   - **Variants (`liquid-glass.md › Which variant`):** Use **Regular** glass (higher blur + luminosity balance) behind text-heavy controls and lists; reserve **Clear** glass (`~35%` dark dimming only when bright media sits underneath) for media overlays.
3. **Color & Adaptive Appearance (`color.md`, `dark-mode.md`):**
   - Liquid Glass has **no inherent color** — it borrows color from live content underneath. Keep chrome neutral charcoal in **Obsidian Dark Mode** (`#121216` / `#2A2A2E` base, zero blue/purple tints) and crisp **Adaptive Daylight** whites in Light Mode.
   - Do **not** add an app-specific light/dark switcher inside individual components; respect the system/app appearance cleanly.
   - Meet WCAG Level AA minimum contrast (`accessibility.md › Vision`): **>= 4.5:1** for text up to `17 pt`, **>= 3:1** for `18 pt+` or Bold (strive for `7:1` on custom pairings in Dark Mode per `dark-mode.md`). Never convey status by color alone.
4. **Typography & Weight Floor (`typography.md`, `accessibility.md`):**
   - Use System UI / SF Pro proportions (`font-sans`, clean `tracking-normal` per Tharo rules).
   - Prefer **Regular (`400`)**, **Medium (`500`)**, **Semibold (`600`)**, and **Bold (`700`)**; avoid Ultralight/Thin/Light on small UI text.
   - Platform readable floor: Desktop `13 pt` default (`10 pt` min); Mobile `17 pt` default (`11 pt` min).
5. **Control Targets & Hit-Area Expansion (`accessibility.md › Mobility`):**
   - Platform minimums: **Desktop (macOS)** `28×28 pt` default (`20×20 pt` min); **Mobile (iOS/iPadOS)** `44×44 pt` default (`28×28 pt` min).
   - Where visual circular lenses (`24–26px`) or corner dismiss buttons (`22px`) are compact, expand their hit region invisibly via `::after` pseudo-elements (`inset: -8px` to `-10px` on touch; `inset: -3px` to `-6px` under `@media (hover: hover) and (pointer: fine)`).
6. **macOS Layout & Input Discipline (`designing-for-macos.md`, `layout.md`, `segmented-controls.md`, `popovers.md`, `notifications.md`):**
   - Never pin critical controls or action bars at the bottom edge of floating desktop overlays (`layout.md › Desktop (macOS)`): group header controls cleanly at the top.
   - Use equal-width segments with uniform content type (text OR icons, never mixed) and Title Case noun labels (`segmented-controls.md`).
   - Titles use Title Case with **no trailing periods**; notification/card copy uses concise 3-tier hierarchy without repeating sender/source labels.
   - Popovers/drawers show one confirmation flow at a time, close cleanly on outside click and `Escape`, and never stack blocking modals over transient popovers.

---

## 2. macOS 26 Tahoe 5-Layer Optical Engineering Parameters

### Layer 0 — Unobscured Live Workspace & Content-Hugging Geometry
- **Zero Full-Screen Dimming:** Never render a full-screen dark scrim/backdrop behind floating panels, trays, or popovers; keep the underlying workspace 100% sharp and un-dimmed.
- **Content-Hugging Floating Bounds:** Panels size to their content (`h-fit`, capped smoothly to viewport) instead of stretching edge-to-edge full height:
  - Reference frame: `fixed z-50 top-3 right-3 left-3 sm:left-auto sm:w-[392px] sm:max-w-[calc(100vw-1.5rem)] h-fit max-h-[calc(100dvh-1.5rem)]`
  - First `Escape` cancels open two-step confirmations; second `Escape` or outside pointerdown closes the overlay.

### Layer 1 — Seamless Feathered Edgeless Tier-1 Outer Tray (Sibling Backdrop Pattern)
- **Critical Compositor Rule (Chromium Backdrop Root):** NEVER place `backdrop-filter` on an ancestor element that wraps Tier-2 `backdrop-filter` cards — Chromium creates a single Backdrop Root and flattens inner card blur. Always mount Tier-1 tray blur as a `pointer-events-none aria-hidden="true"` DOM **sibling** (`z-0`, expanded bounds `-top-2.5 -right-2.5 -bottom-3 -left-3.5 rounded-[34px]`) behind a `relative z-10` content stack.
- **Ultra-Transparent Glass + Zero Hard Outline:**
  - **Dark Mode:** `background-color: rgba(18, 18, 22, 0.16); backdrop-filter: blur(14px) saturate(135%); border: none; box-shadow: none;`
  - **Daylight Light Mode:** `background-color: rgba(255, 255, 255, 0.14); backdrop-filter: blur(14px) saturate(140%); border: none; box-shadow: none;` (always include `-webkit-backdrop-filter`).
- **2-Axis Intersecting Linear Feather Mask:** Dissolve the outer tray into 100% transparency around all four edges (`-webkit-mask-composite: source-in; mask-composite: intersect;`) so there is zero sharp rectangular box outline:
  - Horizontal axis: `linear-gradient(to right, transparent 0px, rgba(0, 0, 0, 0.5) 16px, #000 34px, #000 calc(100% - 16px), rgba(0, 0, 0, 0.55) calc(100% - 6px), transparent 100%)`
  - Vertical axis: `linear-gradient(to bottom, transparent 0px, rgba(0, 0, 0, 0.55) 12px, #000 28px, #000 calc(100% - 28px), rgba(0, 0, 0, 0.45) calc(100% - 12px), transparent 100%)`

### Layer 2 — Unboxed Headers, Section Labels & Scroll Edge Effects
- **Zero Chrome Dividers:** Float section headers (`17px font-semibold` primary header; `12px font-semibold` group dates) directly on Tier-1 glass (`px-4 pt-3.5 pb-1`) with **zero** `border-b`/`<hr>` dividers. Omit redundant date headings such as `"Today"` when all visible items belong to Today.
- **Scroll Edge Effect (`scroll-views.md`):** Track `scrollTop > 8` (`data-scroll-top`) and remaining scroll `> 8` (`data-scroll-bottom`) via `ResizeObserver` + `onScroll`, fading scrolled items under header/tray edges via dynamic `mask-image`:
  - Top fade: `linear-gradient(to bottom, transparent 0px, #000 18px, #000 100%)`
  - Bottom fade: `linear-gradient(to bottom, #000 0%, #000 calc(100% - 22px), transparent 100%)`
  - Combined when both active: `transparent 0px, #000 18px, #000 calc(100% - 22px), transparent 100%`
- **Overlay Scrollbar & Hover Gutters:** Use a `4px` thumb revealed only on hover/focus (`rgba(100, 116, 139, 0.32)` Light / `rgba(255, 255, 255, 0.24)` Dark) and give scrollable card lists generous perimeter padding (`px-4 pt-3 pb-4`) so Card #1 corner controls (`-top-1.5 -left-1.5`) never clip.

### Layer 3 — Tier-2 High-Density Cards & Stationary Hover Choreography
- **Optical Surface Recipes (`rounded-[20px] p-3`, Directional Perimeter Bevels — Zero Gradients):**
  - **Dark Unread:** `rgba(42, 42, 46, 0.72)` (hover `0.78`), `blur(36px) saturate(180%)`, `box-shadow: inset 0 1px 0 0 rgba(255,255,255,0.2), inset 1px 0 0 0 rgba(255,255,255,0.13), inset 0 -1px 0 0 rgba(255,255,255,0.04), inset -1px 0 0 0 rgba(255,255,255,0.05), 0 8px 24px rgba(0,0,0,0.28)`
  - **Dark Read:** `rgba(34, 34, 38, 0.56)` (hover `0.68`), `blur(32px) saturate(170%)`, top/left inset `0.13`/`0.08`, ambient `0 6px 18px rgba(0,0,0,0.22)`
  - **Light Unread:** `rgba(255, 255, 255, 0.8)` (hover `0.9`), `blur(36px) saturate(180%)`, top/left inset `0.96`/`0.74`, subtle bottom `rgba(15,23,42,0.05)`, ambient `0 6px 20px rgba(15,23,42,0.08)`
  - **Light Read:** `rgba(255, 255, 255, 0.64)` (hover `0.8`), `blur(32px) saturate(170%)`, top/left inset `0.84`/`0.56`, ambient `0 4px 14px rgba(15,23,42,0.06)`
  - **Urgent Ring:** `outline: 1px solid rgba(244, 63, 94, 0.34); outline-offset: -1px;`
- **Solid App Anchor Squircles:** Left identity icon must be a solid, vibrant `36×36px` `rounded-[9px]` tile (`#25D366`, `rose-600`, `amber-500`, `sky-500`, `slate-600`) with a subtle color-matched shadow — never translucent glass.
- **3-Tier Card Typography:** (1) `13.5px` Title (`font-semibold` unread vs `font-medium` read) + right `11.5px` muted timestamp; (2) optional `12px font-medium` context line; (3) `13px leading-[1.35] line-clamp-3` body preview. Keep `8px` (`gap-2`) vertical rhythm so Tier-1 outer blur reads through gaps.
- **Stationary Hover Invariant (Zero-Jump Corner `[×]` & Action Crossfade):**
  - Strictly set `transform: none` on `.cornerDismiss`, `.hoverAction`, and `.timeLabel` — NEVER use `scale(...)` or positional translations on hover reveal, otherwise buttons jump/disappear under the cursor.
  - Animate reveal strictly via opacity (`120ms ease`) + background/color transitions (`140ms ease`).
  - Place a transparent `44×44px` `.cardWrapper::before` diagonal corner hover bridge (`top: -12px; left: -12px; border-radius: 9999px; z-index: 0; pointer-events: auto;`) behind the `relative z-10` interactive card surface and `z-30` corner `[×]` (`-top-1.5 -left-1.5 w-[22px] h-[22px]`) so sliding from the card onto `[×]` maintains unbroken `:hover` with `0px` movement.
  - Gate hover-only hiding (`opacity: 0; pointer-events: none;`) behind `@media (hover: hover) and (pointer: fine)` so touch devices keep controls accessible.

### Layer 4 — Floating Specular Liquid Glass Pills, Lenses & Segmented Controls
- **Dark Specular Glass Pill / Lens:** `background-color: rgba(255, 255, 255, 0.11)` (hover `0.19`), `backdrop-filter: blur(16px) saturate(160%)`, `border: 1px solid rgba(255, 255, 255, 0.18)` (hover `0.28`), `box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25)`.
- **Light Specular Glass Pill / Lens:** `background-color: rgba(255, 255, 255, 0.68)` (hover `0.9`), `backdrop-filter: blur(16px) saturate(170%)`, `border: 1px solid rgba(255, 255, 255, 0.88)`, `box-shadow: 0 2px 8px rgba(15, 23, 42, 0.08)`.
- **Segmented Track:** Dark `rgba(255, 255, 255, 0.08)` (`blur(16px) saturate(150%)`, `border: 1px solid rgba(255, 255, 255, 0.12)`); Light `rgba(15, 23, 42, 0.055)` (`blur(16px) saturate(150%)`, `border: 1px solid rgba(255, 255, 255, 0.72)`). Active selection glides smoothly with shared `layoutId` pill.
- **Sizing:** Standard pills `h-[26px] px-3 rounded-full text-[11.5px] font-medium`; card hover action pill `h-6 px-2.5`; circular icon lenses `w-[26px] h-[26px]` / `w-6 h-6`.
- **Two-Step Destructive Morph:** Morph `[Clear All]` into solid destructive `Confirm Clear` (`bg-rose-600`) + neutral `Cancel` via shared `layoutId` instead of browser `confirm()` alerts.

---

## 3. Motion Physics & Stretch-Free Layout Contract (Framer Motion)

- **Approved Spring Constants (`motion.md`):**
  - Overlay slide (`DRAWER_SPRING`): `{ type: 'spring', stiffness: 440, damping: 38, mass: 0.85 }` sliding horizontally from `x: 'calc(100% + 24px)'`.
  - Card / group cadence (`STACK_SPRING`): `{ type: 'spring', stiffness: 380, damping: 32, mass: 0.8 }` with capped stagger (`enterDelay = Math.min(index * 0.025, 0.14)`), clean horizontal swipe-out exit (`opacity: 0, x: 24, duration: 0.16`).
  - Segmented pill switch (`TAB_SPRING`): `{ type: 'spring', stiffness: 500, damping: 36 }`.
- **Stretch-Free Accordion Card-Deck Peel (Zero `scaleY` Distortion):**
  - **NEVER** apply Framer Motion full `layout` on a parent wrapper whose persistent lead card or text stays mounted while sibling height collapses — FLIP `layout` stretches persistent child height/type vertically (`scaleY`) mid-collapse.
  - Instead:
    1. Apply `layout="position"` on top-level item/group wrappers so siblings reposition cleanly without vertical stretching.
    2. Keep persistent Lead Card #1 **outside** collapsible `<AnimatePresence>` geometry so it stays strictly `1:1` throughout every frame.
    3. Place expandable headers (`height: 0 <-> 'auto'`, `duration: 0.2`, `ease: [0.22, 1, 0.36, 1]`) and secondary items (`height: 0 <-> 'auto'`, `duration: 0.24`, `ease: [0.22, 1, 0.36, 1]`, inner glide `y: -12 -> 0` staggered `25ms`) inside `<AnimatePresence initial={false}>` with horizontal negative bleed (`-mx-4 px-4 overflow-hidden`) so overflow clipping never cuts card box shadows or floating dismiss buttons.
- **Physical 3D Collapsed Stack Deck:** Render two staggered real glass backing slabs behind Lead Card #1 (`pb-3.5` wrapper): Layer 2 (`scale-[0.96] y: 6 opacity: 0.85`), Layer 3 for 3+ items (`scale-[0.92] y: 11 opacity: 0.7`).

---

## 4. Mandatory Accessibility & Fallbacks

Every glass component CSS module MUST include all three blocks:

1. **`@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))`:** High-opacity neutral surface fallbacks (`0.88–0.97`).
2. **`@media (prefers-reduced-transparency: reduce), (prefers-contrast: more)`:** Disable `backdrop-filter` and `-webkit-mask-image`/`mask-image`; restore crisp solid/high-opacity surfaces (`0.96–0.99`) with `1px` keyline rings (`inset 0 0 0 1px rgba(255,255,255,0.22)` Dark / `rgba(15,23,42,0.14)` Light).
3. **`@media (prefers-reduced-motion: reduce)` + `<MotionConfig reducedMotion="user">`:** Collapse CSS transition durations to `0.01ms !important` and respect OS reduced-motion setting across springs.

---

## 5. Harmonization with `ui-design-rules.md`

- **Gradients:** Zero `linear-gradient` / `radial-gradient` `background` fills. Depth comes strictly from translucent solid fills, `backdrop-filter`, and directional `inset` perimeter box-shadows. (`linear-gradient` is allowed exclusively inside `mask-image` / `-webkit-mask-image` alpha feathering — never painted backgrounds.)
- **Pills & Status Badges:** Interactive glass capsules are strictly reserved for actionable controls (`Show less`, hover `Reply`/`Open`, `[×]`, `Read All`, morphing `Clear All`, segmented filter tabs, circular icon lenses). Zero informational badges (`2 new`, `LIVE`, `Unfold Stack`) and zero green status dots (signal unread via `font-semibold` vs `font-medium` + glass opacity contrast).
- **Typography & Dividers:** Zero `ALL CAPS` subtitles, zero trailing periods in headings, zero negative letter spacing (`tracking-normal`), zero `font-mono` strings, zero unnecessary `border-t`/`<hr>` dividers.

---

## 6. Mandatory Pre-Completion Quality Gate

Before marking any future Apple/Tahoe-inspired UI component complete:
1. **Static Checks:** Run `npx tsc --noEmit`, targeted `npx eslint`, and `npm run build` cleanly with `0` errors.
2. **Computed-Style & Interaction Audit (Headless Chrome CDP):** Verify across **Adaptive Daylight Desktop**, **Obsidian Dark Desktop**, and **Mobile (`390×844`)** that:
   - Tier-1 outer blur uses a sibling DOM element (`boxShadow: 'none'`, active 2-axis `mask-image` feathering when feathered) and never flattens Tier-2 card blur.
   - `scrollWidth <= innerWidth` (`0px` horizontal overflow) and zero full-screen dimming overlays exist.
   - Hovering from a card onto any floating corner control produces `0px` transform shift and zero hover loss.
   - Expanding and collapsing sections causes `0px` height/scale stretch on persistent cards across mid-transition frames (`50ms`, `130ms`, settled).
   - Zero console errors, zero uncaught exceptions, and zero HTTP 5xx errors; visually inspect screenshots of every mode before finishing.

---

## 7. Workspace Toolbars, Tables, Tooltips & Form Grid Invariants

1. **Clip-Free KPI Strips:** Any collapsible `overflow-hidden` wrapper around KPI widget grids MUST include top and horizontal breathing room (`pt-1 px-0.5`) so `1px` top borders, corner radii, and `hover:-translate-y-[1px]` lifts are never clipped.
2. **Synchronized Multi-Drawer & Compact Toolbar Contract:**
   - On full-screen desktop (`>= 1220px`) with Pipo AI closed, Left Filter and Right Add/Edit drawers may dock simultaneously side-by-side; when Pipo AI opens or workspace width drops below `1220px`, active drawers switch to floating Layer-0 Tahoe glass overlays.
   - Whenever both drawers are open simultaneously, Pipo AI is open, or center content width is constrained (`isToolbarCompact`):
     - **Sub-Page Segmented Controls** collapse into a compact **`Layers` icon button** (`w-8 h-8 rounded-xl`): single-click opens a Tahoe dropdown menu of sub-pages with an active checkmark; double-click cycles directly to the next sub-page in order.
     - **Secondary Action Icons** (`Table/Grid` view switcher, `Refresh`, `Export`, `Import`, `Print`, `Tools`) collapse into a **`...` (3-dots) overflow dropdown menu**.
     - **Primary Add/Create Button** collapses into a **`+` icon-only button** (`w-8 h-8 rounded-xl`).
     - **Filters, Search, and Pagination (`1–N of M < >`)** remain inline and never overlap.
3. **Multi-Line Table Cell Wrapping (Zero Edge Clipping):**
   - Never combine `whitespace-nowrap` or rigid `min-w-[...]` cells across multi-column tables inside `overflow-x-hidden` containers.
   - Stack compound cell data onto 2nd and 3rd lines (`whitespace-normal`, stacked primary/secondary/tertiary lines, `flex-wrap` on steppers and action button groups) with `vertical-align: middle` so 100% of every table column remains visible when drawers narrow the center column.
4. **Instant Tahoe Hover Pill on All Icon-Only Controls:**
   - Never rely on slow native browser `title="..."` tooltips for icon-only buttons. Every icon-only button across navigation rails, headers, toolbars, pagination arrows, and tables must display an instant (`80–120ms`) viewport-clamped Tahoe capsule pill (`rounded-full px-3 py-1 text-[12px] font-medium`).
5. **2-Column Form Input Baseline Alignment:**
   - Every field cell inside a `grid-cols-2` / `sm:grid-cols-2` form row must use `flex flex-col justify-end` (pushing the input/select/date-picker to `mt-auto`) with concise labels so sibling inputs always sit on the exact same horizontal line even when one label wraps.
