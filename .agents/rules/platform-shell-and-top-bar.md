---
trigger: model_decision
description: 4-Zone macOS 26 Tahoe Platform Shell, desktop 46px / mobile 54px+safe Header.tsx (WhatsApp capsule Chats|Broadcast|Contacts|Templates, Automate, Connectors, Wallet, Suggestions, Command Search ⌘K, Pipo, Bell), 62px mobile bottom dock, Pull-to-Refresh, Mobile Profile, SupportImpersonationBanner, and PlatformStatusBanner / /status health screen.
---

# Platform Shell and Top Bar

> **Section:** Shell & Global Chrome
> **Platforms / Scope:** Universal Tharo OS Core (`web/src/app/page.tsx`, `web/src/app/status/page.tsx`, `components/layout/*`, `TahoeShell.module.css`)

4-Zone macOS 26 Tahoe spatial architecture across desktop and mobile/tablet, the fixed upper platform bar (`Header.tsx`), `CommandSearchModal`, mobile floating bottom dock, `MobilePullToRefresh`, `MobileProfileView`, JIT impersonation banner, and runtime platform status/maintenance chrome.

---

## 1. 4-Zone Tahoe Shell Spatial Architecture (`page.tsx`)

The authenticated shell (`h-[calc(100dvh-var(--keyboard-inset,0px))] w-full overflow-hidden` above `.canvas-ambient-aurora` `z-0`):

```text
+--------+---------------+---------------------------------------------------------------+
| ZONE 1 | ZONE 2        | ZONE 3: Header Upper Bar (46px desktop / 54px+safe mobile)    |
| Utility| Features Rail +---------------------------------------------------------------+
| Rail   | 224px expand  | ZONE 4: <main id="tharo-bento-viewport">      | Pipo AI Drawer|
| 52px   |  56px collapse|   #<vertical>-os-workspace (@container)      | 0 -> 348/368px|
| lg+    | lg+           |   +-- 12px Macro Gap ----------------------+   | z-20 desktop /|
| z-[45] | z-20          |   | Action Header + KPI Strip + Tri-Pane   |   | z-[115] mobile|
+--------+---------------+-----------------------------------------------+---------------+
          (< 1024px: Bottom Floating Pill Dock 62px z-30, safe-area inset)
```

| Zone | Component | Desktop Dimensions (`lg+`) | Surface & Motion |
|---|---|---|---|
| **Zone 1** | `UtilityRail.tsx` | `w-[52px] h-full py-2.5 shrink-0 z-[45]` (hidden `< lg`) | `.utilityRailLight` (`rgba(248,250,252,0.90) blur(20px)`) / `.utilityRailDark` (`rgba(12,12,15,0.92)`), `border-right: 1px` |
| **Zone 2** | `FloatingNavRail.tsx` | `224px` <-> `56px` (`z-20`, hidden `< lg`; mobile `320px` drawer `z-[125]`) | `.featuresRailLight` / `.featuresRailDark`, `width 220ms cubic-bezier(0.22,1,0.36,1)` |
| **Zone 3** | `Header.tsx` | `h-[calc(54px+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] lg:pt-0 lg:h-[46px] shrink-0 z-30` | `.topBarLight` (`rgba(255,255,255,0.88)`) / `.topBarDark` (`rgba(14,14,17,0.88)`), `blur(24px) saturate(160%)` |
| **Zone 4 + Pipo** | `<main id="tharo-bento-viewport">` + `PipoAIDrawer` | Workspace `flex-1 min-w-0` + Pipo `0 -> 348px -> 368px` (`xl:`) | Sets `data-pipo-open="true\|false"`; tab switches slide `x: ±28px -> 0` (`200ms`); `< 1024px` horizontal swipe cycles sub-suites |

- **System Control Banners:**
  - **HQ JIT Impersonation (`SupportImpersonationBanner.tsx`):** `fixed top-0 left-0 right-0 z-[500] h-9 bg-[#b91c1c] text-white`, countdown timer, and one-click `/api/admin/support/exit` return to `/hq`.
  - **Runtime Downtime & Announcements (`PlatformStatusBanner.tsx` + `/status`):** Renders in-flow downtime strips (`banner` neutral/slate or `read_only` amber) and dismissible announcement strips (`info` / `warn` / `critical`). Full-platform/tenant `maintenance` renders `PlatformMaintenanceScreen` (`max-w-[440px] rounded-[24px]`). Public `/status` (`web/src/app/status/page.tsx`, `max-w-[520px]`) checks `/api/health` and `/api/platform/status` without authentication.

---

## 2. Fixed Upper Platform Bar (`Header.tsx`)

Single horizontal row divided into **Leading Group** and **Trailing Group**:

### 2.1 Leading Group
1. **Mobile Sidebar Trigger (`lg:hidden`):** `w-8 h-8 rounded-xl` with `<Menu className="w-4 h-4" />`.
2. **WhatsApp Brand Squircle (`TahoeWhatsAppAppIcon`):** `30×30px` (`rx=9` outer, `rx=8.5` inner specular rim) with active unread badge (`min-w-[16px] h-[16px] rounded-full bg-rose-500 text-[9.5px]`). Clicking opens/toggles the collapsible WhatsApp capsule and navigates to `chats`.
3. **Collapsible WhatsApp Capsule (`AnimatePresence initial={false}`, `0.22s [0.22,1,0.36,1]`):**
   - Segment order: **`Chats` (`chats`) | `Broadcast` (`broadcast`) | `Contacts` (`contacts`) | `Templates` (`templates`)** (`<MessageSquare />`, `<Megaphone />`, `<Users />`, `<FileText />`).
   - Sliding active thumb: `layoutId="wa-top-segment-thumb"`, `spring(500, 36)`. Mobile `< 640px` renders icons only (`w-8 h-8`); `sm+` shows labels (`hidden sm:inline`).
4. **Hairline Divider (`hidden md:flex`) + Global Tools:** `w-px h-4` divider followed by **`Automate`** (`<Workflow />`) and **`Connectors`** (`<Plug />`) pills (`h-7.5 rounded-full text-[12.5px]`). Visible across `md+` (`>= 768px`, collapsing labels to icon-only on `md` `< lg` when inline search expands); `< 768px` phones reach them cleanly via the bottom dock. Clicking collapses the WhatsApp capsule.

### 2.2 Trailing Group (Exact Left-to-Right Order)
1. **Wallet & Credits (`hidden sm:flex`, `group`):** Hover expands balance pill (`max-w-0 -> max-w-[110px]`, `200ms`). Opens `TahoeAnchoredPopover` (`width={320}`, `maxHeight={420}`, `zIndex={270}`, mobile bottom sheet) displaying **AI Credits**, **India Calling (+91)**, **Meta Direct Spend**, **Smart Interceptor Savings**, and `"Manage Credits & Meta Billing"` CTA.
2. **Suggestions (`hidden lg:flex`, `group`):** `<Sparkles />` hover-expanding pill (`max-w-[96px]`, `200ms`).
3. **Global Spotlight Search (`CommandSearchModal.tsx`, `⌘K` / `Ctrl+K`):**
   - Shows inline search well when `!isWaGroupExpanded || isSearchOpen` (`h-8 w-[132px] md:w-[144px] lg:w-[190px] xl:w-[270px] rounded-full`), otherwise collapses to a `w-8 h-8 sm:w-auto px-0 sm:px-2` `.tahoe-touch-target` trigger that expands `"Search"` on desktop hover.
   - Popover (`TahoeAnchoredPopover`): `placement="bottom-end"`, `width={400}` (`vw - 24` below `424px`), `maxHeight={520}`, `zIndex={265}`, `200ms` debounced search across all active OS modules, `[Client/Contact]` records, inventory/catalog items, and Settings actions (`ArrowUp/Down/Enter/Escape`). Demo seed trigger (`"Load / Reset Demo Data"`) stays hidden unless `NEXT_PUBLIC_ENABLE_DEMO_MODE === 'true'`.
4. **Pipo AI Copilot (`topbar-pipo-btn`):** `w-9 h-9 sm:w-8 sm:h-8`, hosts `PipoAIIcon` (`180deg` rotation over `450ms`). Global hotkey `Alt+V`.
5. **Notifications Bell (`topbar-notifications-btn`):** `w-9 h-9 sm:w-8 sm:h-8`, fades cleanly to **`opacity-0 pointer-events-none`** (`duration-100`) while `NotificationDrawer` overlays the bell corner. Unread badge caps at **`9+`**.

---

## 3. Mobile Dock, Pull-to-Refresh & Mobile Profile View (`< 1024px`)

- **Mobile Floating Bottom Dock (`page.tsx:1915-2091`, `lg:hidden z-30`):**
  - `.salon-mobile-dock-shell`: `fixed left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:max-w-[420px] bottom-[max(0.75rem,env(safe-area-inset-bottom))] h-[62px] p-[5px] rounded-full .tahoe-golden-gate-dock`.
  - **4 Tabs (`grid-cols-4`):** `Automate`, `Connect`, `Suggestions`, `Profile` with shared `layoutId` spring pill (`stiffness: 460, damping: 36, mass: 0.72`).
  - Auto-hides cleanly when a chat conversation is open (`< 768px`), when `[data-salon-sheet-open="true"]`, or when virtual keyboard `[data-keyboard-open="true"]` is open.
- **Swipe Tab Cycling (`< 1024px`):** Horizontal swipes (`|dx| >= 68`, `|dx| > |dy| * 1.8`, `dt <= 750ms`, `24px` edge guard) cycle `['chats','broadcast','contacts','templates']` or `['automation','connectors','suggestions','profile']`.
- **`MobilePullToRefresh.tsx`:** Damped top pull pill on `< 1024px` / coarse touch (`>= 50px` soft refresh + `18ms` haptic; `>= 80px` full reload); automatically suppressed whenever a sheet, mobile modal, inspector sheet, or text input is active.
- **`MobileProfileView.tsx`:** Centered `max-w-2xl pb-28` mobile settings/account view hosting authenticated operator identity + availability toggle, 3-wallet strip, 2×2 quick utilities (`Appearance`, `Language`, `Locations`, `App Mode`), searchable Settings sections (`SETTINGS_GROUPS`), Switch Account, and Sign Out.

---

## Related Guidelines

- [sidebars-and-navigation.md](./sidebars-and-navigation.md)
- [headers-and-kpi-widgets.md](./headers-and-kpi-widgets.md)
- [notifications.md](./notifications.md)
- [pipo-ai-drawer-and-system.md](./pipo-ai-drawer-and-system.md)
- [settings-profile-and-governance.md](./settings-profile-and-governance.md)
- [layout-and-spacing.md](./layout-and-spacing.md)
