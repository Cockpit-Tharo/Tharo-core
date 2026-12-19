---
trigger: model_decision
description: macOS 26 Tahoe Notification Center (NotificationDrawer.tsx and .module.css), bell-anchored spring scale/y entrance, 5-layer sibling feathered tray blur, scroll-edge fade masks, Tier-2 cards with stationary corner [x] hover bridge, <640px swipe-to-dismiss, 3D stack deck peel, two-step Clear All, and single reused AudioContext chime.
---

# Notifications

> **Section:** Overlays, Drawers & Notifications
> **Platforms / Scope:** Universal Tharo OS Core (`NotificationDrawer.tsx`, `NotificationDrawer.module.css`, `notificationGrouping.ts`, `useNotificationManager.ts`)

5-layer macOS 26 (Tahoe / Golden Gate) Notification Center architecture: bell-anchored entrance, sibling feathered tray blur, scroll-edge alpha fade, Tier-2 directional bevel cards, stationary `[×]` corner bridge, mobile swipe-to-dismiss, 3D peeking card stacks, two-step `Clear All`, and clean Web Audio management.

---

## 1. Layer-0..2 Chrome, Bell-Anchored Motion & Sibling Tray Blur

- **Layer-0 Unobscured Bounds (`NotificationDrawer.tsx:532-560`):**
  - Zero full-screen backdrop scrim: `fixed z-50 top-2 left-2 right-2 sm:top-1 sm:left-auto sm:right-1.5 sm:w-[392px] sm:max-w-[calc(100vw-0.75rem)] h-fit max-h-[calc(100dvh-0.5rem)] flex flex-col`.
  - **Bell-Anchored Pop Animation (`transformOrigin: 'calc(100% - 26px) 24px'`):** Header bell fades `opacity-0` while open, and the drawer scales from `scale: 0.92, y: -4, opacity: 0` -> `1` via `spring(440, 32, 0.72)` (`opacity 0.14s`), exiting in `0.18s [0.32, 0.72, 0, 1]`.
- **Layer-1 Sibling Feathered Tray Blur:**
  - `pointer-events-none aria-hidden="true"` DOM **sibling** `[data-testid="notification-tray-glass"]` (expanded outward on desktop `-top-2.5 -right-2.5 -bottom-3 -left-3.5 rounded-[34px] z-0`) renders `.trayGlassLight` (`rgba(255,255,255,0.14) saturate(140%)`) / `.trayGlassDark` (`rgba(18,18,22,0.16) saturate(135%)`) at `blur(14px)` with `border: none; box-shadow: none;` and 2-axis `mask-composite: intersect`.
- **Layer-2 Unboxed Header, Filter Track & Scroll Edge Masks:**
  - Row 1 floats borderless: Title (`text-[17px] font-semibold`) + **`4` `26×26px` circular glass lenses**: **Push** (`ShieldCheck`/`BellOff`/`Shield`), **Chime** (`Volume2`/`VolumeX`), **Test** (`Sparkles`), and **Close** (`X`).
  - Row 2 segmented capsule (`All | Chats | SLA | System`): `grid grid-cols-4 p-0.5 rounded-full`, `h-[26px]`, `layoutId="notif-tab-pill"` (`spring(500, 36)`).
  - Scroll viewport (`.scrollViewport`, `px-4 pt-3 pb-4`): dynamic `18px` top / `22px` bottom fade masks (`data-scroll-top` / `data-scroll-bottom`). Omit redundant `"Today"` section header if all items belong to Today.

---

## 2. Layer-3 Cards, Stationary `[×]`, Stack Peel & Audio Hygiene

- **Card Glass & Squircles (`rounded-[20px] p-3`, `8px` gaps):**
  - `.cardGlassLightUnread`: `rgba(255,255,255,0.80)` -> `0.90` (`blur(36px) saturate(180%)`), top/left specular inset bevels. `.cardGlassLightRead`: `0.64` -> `0.80` (`blur(32px)`).
  - `.cardGlassDarkUnread`: `rgba(42,42,46,0.72)` -> `0.78` (`blur(36px)`). `.cardGlassDarkRead`: `rgba(34,34,38,0.56)` -> `0.68` (`blur(32px)`).
  - Urgent SLA outline: `outline: 1px solid rgba(244,63,94,0.34)` (optional domain exclusion e.g. non-emergency alerts).
  - Solid `36×36px` (`w-9 h-9 rounded-[9px]`) app squircles (`#25D366` messages, `rose-600` calls, `amber-500` SLA/alerts, `sky-500` wallet, `slate-600` system).
  - 3-tier typography: `13.5px` Title + `11.5px` timestamp; `12px` context subtitle; `13px line-clamp-3` body.
- **Stationary Corner `[×]` & Diagonal Bridge:**
  - `.cardWrapper::before` places a `44×44px` circular hover bridge (`top: -12px; left: -12px; z-index: 0`) under `.cornerDismiss` (`-top-1.5 -left-1.5`, `transform: none`!). On desktop hover, `[×]` and `Reply`/`Open` (`h-6 px-2.5` over `.timeLabel`) crossfade cleanly via `opacity` (`120ms ease`) with **zero `transform` shift**.
  - **Mobile `< 640px` (`NotificationDrawer.module.css:338-344`):** Individual cards hide the corner `[×]` in favor of **horizontal swipe-to-dismiss** (`190ms` exit), while **collapsed stack cards (`[data-stack-summary="true"]`) keep dismiss enabled** cleanly on mobile!
  - Hovering collapsed stack `.cornerDismiss` smoothly expands `×` into `"Clear All"` (`180ms`, `max-width: 68px`).
- **3D Stack Peel & Two-Step `Clear All`:**
  - Local-timezone bucketing + thread/conversation stacking (`notificationGrouping.ts`). Peek cards sit at `translate-y-[6px] scale-[0.96] opacity-85` and `translate-y-[11px] scale-[0.92] opacity-70`; expanding unfolds items with `opacity` + `y: -6 -> 0` (`0.16s`, zero vertical `scaleY` stretch on Card #1).
  - Header `"Clear All"` morphs inline into `[ Confirm Clear | Cancel ]`, reverting on outside pointer click, first `Escape`, or `6000ms` timer.
- **GPU Fast Path & Clean Audio (`NotificationDrawer.module.css`, `useNotificationManager.ts`):**
  - `@media (max-width: 1023px), (pointer: coarse)` strips `backdrop-filter` and alpha `mask-image`, promoting crisp `0.95–0.99` opaque tray/cards.
  - Reuse a **single shared `AudioContext` instance** across chime notifications (never spawn a new `AudioContext` per event), and source live notifications strictly from real backend/SSE feeds (zero hardcoded vertical demo strings).

---

## Related Guidelines

- [liquid-glass-and-materials.md](./liquid-glass-and-materials.md)
- [motion-and-animations.md](./motion-and-animations.md)
- [color-and-dark-mode.md](./color-and-dark-mode.md)
- [accessibility-and-fallbacks.md](./accessibility-and-fallbacks.md)
- [platform-shell-and-top-bar.md](./platform-shell-and-top-bar.md)
