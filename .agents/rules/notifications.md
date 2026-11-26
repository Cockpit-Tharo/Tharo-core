---
trigger: model_decision
description: Canonical macOS 26 Tahoe Notification Center drawer (NotificationDrawer.tsx and NotificationDrawer.module.css), 5-layer sibling feathered tray blur (.trayGlassLight/Dark), Scroll Edge Effect masks (.scrollViewport), Tier-2 cards (.cardGlass*Unread/Read, rounded-[20px] p-3), 36x36px solid app squircles, stationary corner [x] (.cornerDismiss + .cardWrapper::before 44x44px hover bridge), 3D card deck stack peel, and two-step Clear All morph.
---

# Notifications

> **Section:** Overlays, Drawers & Notifications
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/components/notifications/NotificationDrawer.tsx`, `web/src/components/notifications/NotificationDrawer.module.css`, `web/src/components/notifications/notificationGrouping.ts`

Gold-standard macOS 26 (Tahoe / Golden Gate) Notification Center specification: sibling feathered tray blur, scroll-edge alpha masks, Tier-2 card directional bevels, stationary `[×]` hover bridge geometry, 3D stack deck peel, and two-step `Clear All` confirmation.

---

## Best practices

- **Layer-0 Unobscured Bounds & Drawer Motion (`NotificationDrawer.tsx` lines 487–498):**
  - Renders with zero full-screen scrim (`fixed z-50 top-1 right-1 left-1 sm:left-auto sm:right-1.5 sm:w-[392px] sm:max-w-[calc(100vw-0.75rem)] h-fit max-h-[calc(100dvh-0.5rem)] flex flex-col font-sans`).
  - Slide transition (`DRAWER_TRANSITION`): `initial/exit: { x: 'calc(100% + 24px)' }`, `animate: { x: 0 }`, `duration: 0.22, ease: [0.22, 1, 0.36, 1]`.
- **Layer-1 Sibling Feathered Tray Blur (Zero Parent Mask Clipping):**
  - Outer blur sits on a `pointer-events-none aria-hidden="true"` DOM **sibling** (`absolute -top-1 -right-1.5 -bottom-3 -left-3.5 rounded-[34px] z-0`) styled with `.trayGlassLight` (`rgba(255,255,255,0.14)`, `blur(14px) saturate(140%)`) or `.trayGlassDark` (`rgba(18,18,22,0.16)`, `blur(14px) saturate(135%)`), `border: none; box-shadow: none; transform: translateZ(0);` and 2-axis `mask-composite: intersect`.
- **Layer-2 Unboxed Headers, Filter Capsule & Dynamic Scroll-Edge Fade:**
  - Header floats with zero `border-b`/`<hr>`: Title (`text-[17px] font-semibold`) + three `26×26px` circular lenses (`ShieldCheck`/`BellOff`/`Shield`, `Volume2`/`VolumeX`, `Sparkles`) + `w-8 h-8` constant Bell close toggle.
  - Row 2 segmented capsule (`All | Chats | SLA | System`): `grid grid-cols-4 p-0.5 rounded-full`, `h-[26px]` buttons with `layoutId="notif-tab-pill"` (`TAB_SPRING`: `stiffness: 500, damping: 36`).
  - Scroll viewport (`.scrollViewport`, `px-4 pt-3 pb-4`): Hides native scrollbars cleanly and updates `data-scroll-top` / `data-scroll-bottom` (`scrollTop > 8` / remaining `> 8`) via `rAF` + `ResizeObserver` for `18px` top / `22px` bottom alpha edge fade masks. Omit redundant `"Today"` section headings when only Today notifications exist.

---

## Layer-3 Tier-2 Cards & Stationary Hover Choreography

### 1. Card glass luminance, bevels & squircles (`NotificationDrawer.module.css`)

- **Card Geometry:** `rounded-[20px] p-3` (`8px` vertical `gap-2` between cards so Layer-1 tray blur reads cleanly through gaps).
- **Unread vs. Read Differentiation (Zero Blue Unread Dots):**
  - `.cardGlassLightUnread`: `rgba(255, 255, 255, 0.8)` (`hover 0.9`), `blur(36px) saturate(180%)`, top/left inset bevels `0.96`/`0.74`.
  - `.cardGlassLightRead`: `rgba(255, 255, 255, 0.64)` (`hover 0.8`), `blur(32px) saturate(170%)`, top/left inset bevels `0.84`/`0.56`.
  - `.cardGlassDarkUnread`: `rgba(42, 42, 46, 0.72)` (`hover 0.78`), `blur(36px) saturate(180%)`, top/left inset bevels `0.2`/`0.13`.
  - `.cardGlassDarkRead`: `rgba(34, 34, 38, 0.56)` (`hover 0.68`), `blur(32px) saturate(170%)`, top/left inset bevels `0.13`/`0.08`.
  - `.cardUrgentRing`: `outline: 1px solid rgba(244, 63, 94, 0.34); outline-offset: -1px;` (excluded on `salon_inventory`).
- **Solid Anchor Squircle (`36×36px`, `w-9 h-9 rounded-[9px]`):** Vibrant solid channel tile (`#25D366` messages, `rose-600` calls, `amber-500` SLA/Inventory/Suggestions, `sky-500` wallet, `slate-600` system)—never translucent glass.
- **3-Tier Card Typography:** (1) `13.5px` Title (`font-semibold` unread vs `font-medium` read) + `11.5px` right timestamp; (2) optional `12px font-medium` context line; (3) `13px leading-[1.35] line-clamp-3` body preview.

### 2. Stationary top-left `[×]` dismiss & `44×44px` corner bridge

- `.cardWrapper::before` mounts a transparent `44×44px` circular hover bridge at `top: -12px; left: -12px; z-index: 0;` behind the `z-10` interactive card surface and `z-30` `.cornerDismiss` (`-top-1.5 -left-1.5`, `min-width: 22px; height: 22px; transform: none;`).
- On desktop (`@media (hover: hover) and (pointer: fine)`), `.cornerDismiss` (`inset: -6px` hit expansion; `-10px` on touch) and `.hoverAction` (`Reply` / `Open` `h-6 px-2.5` pill swapping with `.timeLabel`) fade in strictly via `opacity` (`120ms ease`) with **zero `transform` or scale jump**.
- On collapsed stack summary cards (`[data-stack-summary='true']`), hovering `.cornerDismiss` smoothly expands `[×]` (`stackDismissIcon`) horizontally into a `"Clear All"` pill (`padding: 0 9px; max-width: 68px; 180ms cubic-bezier(0.22, 1, 0.36, 1)`).

### 3. 3D collapsed stack deck peel & two-step `Clear All`

- **Collapsed Stack Layers (`pb-3.5`):** Peek card #2 sits at `z-[2] translate-y-[6px] scale-[0.96] opacity-85`; Peek card #3 (when `items.length >= 3`) sits at `z-[1] translate-y-[11px] scale-[0.92] opacity-70`. Clicking expands child items cleanly (`opacity: 0 -> 1, y: -6 -> 0` over `0.16s`) alongside header `"Show less"` + circular `24px` stack dismiss controls.
- **Two-Step Header `Clear All`:** Clicking `"Clear All"` (`h-[26px] px-3 rounded-full`) morphs inline to `[ Confirm Clear (rose-600 + Trash2) | Cancel ]`, reverting on outside pointer click, first `Escape`, or `6000ms` timer.

---

## Related guidelines

- [liquid-glass-and-materials.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/liquid-glass-and-materials.md)
- [motion-and-animations.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/motion-and-animations.md)
- [color-and-dark-mode.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/color-and-dark-mode.md)
- [accessibility-and-fallbacks.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/accessibility-and-fallbacks.md)
