---
trigger: model_decision
description: Far-Left Stationary Utility Rail (UtilityRail.tsx, 52px), Two-Stage Floating Side Popovers (UtilitySidePanels.tsx with 260ms hover-arming and 18px .submenuCorridor bridge), Left-Anchored Full-Height Profile & Settings Control Centre Sheets (UserProfileModal.tsx, 860px), and Right Collapsible Pipo AI Copilot Drawer (PipoAIDrawer.tsx, 348px/368px).
---

# Utility Rail, Two-Stage Settings Popovers, Profile Sheets & Pipo AI Drawer

> **Scope:** Exact specification for the Far-Left Stationary Utility Rail (`UtilityRail.tsx`, `52px`), Two-Stage Floating Liquid Glass Side Popovers (`UtilitySidePanels.tsx`), Left-Anchored Full-Height Profile & Settings Control Centre Sheets (`UserProfileModal.tsx`), and the Right Collapsible Pipo AI Copilot Drawer (`PipoAIDrawer.tsx`).
>
> **Canonical Sources:** `web/src/components/layout/UtilityRail.tsx`, `web/src/components/layout/UtilitySidePanels.tsx`, `web/src/components/profile/UserProfileModal.tsx`, `web/src/components/pipo/PipoAIDrawer.tsx`, `web/src/components/layout/TahoeShell.module.css`.

---

## 1. Far-Left Stationary Utility Rail (`UtilityRail.tsx`, `52px`)

The far-left rail is permanently anchored on the left edge of the viewport (`w-[52px] h-full py-2.5 flex flex-col items-center justify-between select-none shrink-0 z-[45]`):

### 1.1 Top Control Stack (`flex flex-col items-center gap-2`)
1. **Universal Go Back Button:**
   - Geometry: `w-8 h-8 rounded-xl flex items-center justify-center transition-all`
   - Enabled (`canGoBack === true`): `text-slate-600 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-slate-900 dark:hover:text-white cursor-pointer active:scale-95`
   - Disabled (`canGoBack === false`): `text-slate-300 dark:text-zinc-700 cursor-not-allowed opacity-60`
   - Icon: `<ArrowLeft className="w-4 h-4" />`.
2. **Operator Profile Avatar & Presence Ring (`36×36px`):**
   - Geometry: `w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs transition-transform active:scale-95 cursor-pointer relative`
   - Active (`activePanel === 'profile'`): `bg-slate-900 text-white dark:bg-white dark:text-slate-900 ring-2 ${presenceRingClass} shadow-md`
   - Inactive: `bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-zinc-200 ring-2 ${presenceRingClass} hover:scale-[1.03]`
   - Semantic Presence Ring Classes (`2px` ring + `6×6px` bottom-right status dot `w-2 h-2 rounded-full border border-white dark:border-zinc-900`):
     - `online`: `ring-emerald-500/80` + dot `bg-emerald-500`
     - `inclinic`: `ring-amber-500/80` + dot `bg-amber-500`
     - `offline`: `ring-rose-500/75` + dot `bg-rose-500`

### 1.2 Bottom Control Stack (`flex flex-col items-center gap-1.5`)
1. **Edit Dashboard Widgets Trigger:**
   - Geometry: `w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer active:scale-95`
   - Active (`isEditWidgetsOpen`): `bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm`
   - Inactive: `text-slate-500 dark:text-zinc-400 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-slate-900 dark:hover:text-white`
   - Icon: `<LayoutGrid className="w-[18px] h-[18px]" />`.
2. **Appearance Toggle (`Light Mode` / `Dark Mode`):**
   - Geometry: `w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-slate-900 dark:hover:text-white transition-all cursor-pointer active:scale-95`
   - Icon: `<Sun className="w-[18px] h-[18px] text-amber-400" />` in Dark Mode; `<Moon className="w-[18px] h-[18px]" />` in Light Mode.
3. **Settings & Quick Controls Trigger:**
   - Geometry: `w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer active:scale-95`
   - Active (`activePanel === 'settings'`): `bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm`
   - Inactive: `text-slate-500 dark:text-zinc-400 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-slate-900 dark:hover:text-white`
   - Icon: `<Settings className="w-[18px] h-[18px]" />`.

### 1.3 Floating Right Hover Tooltip Pills (`RailItemWithTooltip`)
- Every icon in the `52px` utility rail is wrapped in `.railIconWrapper` and reveals a right-floating pill on `:hover` and `:focus-visible`:
  - Position: `left: calc(100% + 10px); top: 50%; transform: translateY(-50%) translateX(-4px) → translateY(-50%) translateX(0)`
  - Typography & Geometry: `padding: 4px 10px; border-radius: 8px; font-size: 11.5px; font-weight: 500; white-space: nowrap; z-index: 120`
  - Transition: `opacity 140ms ease, transform 140ms ease`
  - Surface: `.railTooltipPillLight` (`rgba(255, 255, 255, 0.94)` + `blur(20px) saturate(180%)`, border `0.5px solid rgba(15, 23, 42, 0.1)`) / `.railTooltipPillDark` (`rgba(28, 28, 34, 0.94)` + `blur(20px) saturate(180%)`, border `0.5px solid rgba(255, 255, 255, 0.14)`).

---

## 2. Two-Stage Floating Side Popovers (`UtilitySidePanels.tsx`)

Clicking the Profile Avatar or Settings icon in the `52px` Utility Rail opens a floating macOS Tahoe Liquid Glass popover at `left-[60px]` (`8px` clear of the `52px` rail) without dimming the workspace.

### 2.1 Shared Popover Glass Material & Spring Physics
- **Material Classes (`TahoeShell.module.css`):**
  - `.sidePopoverLight`: `background: rgba(255, 255, 255, 0.88)`, `backdrop-filter: blur(36px) saturate(180%)`, `border: 1px solid rgba(15, 23, 42, 0.09)`, `box-shadow: 0 20px 50px -12px rgba(15, 23, 42, 0.18), 0 4px 16px -2px rgba(15, 23, 42, 0.06), inset 0 1px 0 0 rgba(255, 255, 255, 0.9)`, `border-radius: 22px`.
  - `.sidePopoverDark`: `background: rgba(24, 24, 29, 0.88)`, `backdrop-filter: blur(36px) saturate(180%)`, `border: 1px solid rgba(255, 255, 255, 0.12)`, `box-shadow: 0 24px 56px -12px rgba(0, 0, 0, 0.7), 0 4px 16px -2px rgba(0, 0, 0, 0.4), inset 0 1px 0 0 rgba(255, 255, 255, 0.12)`, `border-radius: 22px`.
- **Stage-1 Spring (`POPOVER_SPRING`):**
  - `{ type: 'spring', stiffness: 460, damping: 38, mass: 0.8 }`
  - `initial={{ opacity: 0, x: -10, scale: 0.97 }}` → `animate={{ opacity: 1, x: 0, scale: 1 }}`.
- **Stage-2 Submenu Transition (`SUBMENU_TRANSITION`):**
  - `{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }`
  - `initial={{ opacity: 0, x: -6 }}` → `animate={{ opacity: 1, x: 0 }}`.

### 2.2 Top-Left Profile Side Popover (`activePanel === 'profile'`)
- **Geometry:** `fixed left-[60px] top-3 z-50 w-[280px] p-2.5 select-none`.
- **Contents:**
  1. **User Identity Card:** `w-10 h-10 rounded-full` avatar initials + full name (`text-[13px] font-bold`) + role/designation (`text-[11px]`) + active branch badge (`<MapPin className="w-3 h-3 text-[#008069]" />`).
  2. **Operator Availability Selector:**
     - **Salon OS & Clinic OS (`isSimplifiedClinicAvailability`):** 2-state 2-column grid (`grid-cols-2 gap-1`): `Online` (emerald dot) vs `Offline` (rose dot).
     - **Developer OS & Broker OS:** 4-state 2-column grid (`grid-cols-2 gap-1`): `Online`, `In Clinic / On Floor`, `In Surgery / Busy`, `Offline`.
  3. **Edit Personal Profile Action:** Opens the full-height `PersonalProfileModal` sheet (`onOpenFullProfile()`).

### 2.3 Bottom-Left Two-Stage Settings Popover (`activePanel === 'settings'`)
- **Container Geometry:** `fixed left-[60px] bottom-3 z-50 flex items-end gap-2 select-none`.
- **Stage-1 Primary Menu (`w-[272px] p-2`):**
  - **260ms Hover-Arming Guard:** When Stage-1 first mounts, hover-triggered submenus are disarmed for `260ms` (`hoverArmed`) so the cursor entering the menu from the bottom-left Settings icon does not accidentally flash Stage-2 submenus; clicking any item opens its Stage-2 submenu immediately.
  - **Menu Rows (`UtilitySidePanels.tsx`):**
    1. `Workspace Settings` (`submenu: 'workspace'`) — drills into all 8 Control Centre modules.
    2. `Switch Branches` (`submenu: 'branches'`) — lists all branches or `"All Branches"` consolidated view.
    3. `Switch Operating System` (`submenu: 'vertical'`) — switches between `Clinic OS`, `Salon & Spa OS`, `Real Estate Developer OS`, and `Channel Partner / Broker OS` (includes `Cycle Next` button + live vertical search filter).
    4. `Demo & Simulation` (`submenu: 'demo'`) — controls Subscription Plan Tier (`BASIC | PRO | ULTRA`), Active Staff Persona (`Super Admin`, `Branch Manager`, `Senior Stylist`, `Front Desk`, `Accountant`), and Dataset Size (`No Data | Medium | Large` with 2-step `Confirm Reset: <Size>` safeguard).
    5. `Language` (`submenu: 'language'`) — switches between `English` and `हिन्दी (Hindi)`.
    6. `Audit & System Logs` — direct jump to the governance audit log view (`activeTab = 'governance'`).
- **Stage-2 Cascading Submenu (`w-[308px] p-2.5 max-h-[82vh] overflow-y-auto`):**
  - **Invisible Hover Corridor (`.submenuCorridor::before`):** `content: ''; position: absolute; top: 0; bottom: 0; left: -14px; width: 18px; background: transparent` bridges the `8px` (`gap-2`) gap between Stage-1 and Stage-2 so diagonal mouse movement never drops hover state.

---

## 3. Left-Anchored Full-Height Profile & Settings Control Centre Sheets (`UserProfileModal.tsx`)

Both `PersonalProfileModal` and `SettingsModal` render as **Left-Anchored Full-Height Glass Sheets** docking flush beside the `52px` utility rail:

- **Backdrop:** Zero-dimming transparent click-catcher (`fixed inset-0 z-50 bg-transparent`) so the live workspace remains 100% legible.
- **Sheet Geometry:**
  - `fixed z-50 left-3 right-3 lg:left-[60px] lg:right-auto top-3 bottom-3 lg:w-[min(860px,calc(100vw-76px))]`
  - Surface: `bg-white/95 dark:bg-[#121216]/95 backdrop-blur-2xl rounded-[24px] shadow-[0_24px_64px_rgba(15,23,42,0.22)] dark:shadow-[0_28px_72px_rgba(0,0,0,0.75)] border border-slate-200/80 dark:border-white/10 overflow-hidden flex flex-col`.
- **8 Control Centre Modules (`SettingsModal` Grid):**
  - Rendered in a 3-column bento card grid (`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5`, cards `min-h-[135px] p-4 rounded-2xl border`):
    1. `Roles & Permissions` (`roles`) — RBAC matrix, custom role creation, per-module view/create/edit/delete/export toggles.
    2. `Organisation & Branches` (`org`) — Multi-branch directory, station/operatory counts, GSTIN, working hours, branch manager assignment.
    3. `Integrations & Communication` (`integrations`) — WhatsApp Cloud API, Google Business Profile, Razorpay/UPI, tally/webhook sync.
    4. `Billing & Subscription` (`billing`) — Active plan tier (`Basic/Pro/Ultra`), wallet top-up, invoice history.
    5. `Security & Privacy` (`security`) — 2FA, session timeouts, IP allowlisting, DPDP/HIPAA audit controls.
    6. `AI Receptionist & Auto-Reply` (`ai`) — Pipo AI persona tone, WhatsApp auto-responder rules, booking confirmation templates.
    7. `Payments, UPI & GST Invoicing` (`payments`) — Merchant VPA (`upiId`), tax slabs (`CGST/SGST`), receipt prefix & footer notes.
    8. `Operating Hours & Capacity` (`hours`) — Shift timings, slot duration defaults, holiday calendar sync.
  - Clicking any card drills into its full configuration sub-view with an `<ArrowLeft /> Back to All Settings` header button.

---

## 4. Right Collapsible Pipo AI Copilot Drawer (`PipoAIDrawer.tsx`)

The Pipo AI Copilot sits on the right edge of the 4-Zone Tahoe Shell and coordinates directly with `useAdaptiveWorkspaceLayout`:

1. **Dimensions & Layout Sync:**
   - Open width: `w-full sm:w-[348px] xl:w-[368px] border-l`
   - Closed width: `w-0 border-l-0`
   - Transition: `transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 select-none flex flex-col z-40 overflow-hidden`
   - Broadcasts `document.documentElement.setAttribute('data-pipo-open', isOpen ? 'true' : 'false')` and dispatches `window.dispatchEvent(new CustomEvent('tharo-pipo-state-change', { detail: { isOpen } }))` so workspace toolbars, KPI strips, and left filter drawers automatically switch to compact/overlay mode when Pipo AI opens.
2. **Top Drawer Header (`h-11 px-3 border-b flex items-center justify-between gap-1.5 shrink-0`):**
   - **Leading Group:**
     - `History` sub-drawer toggle (`w-7 h-7 rounded-lg`, `<PanelLeft className="w-3.5 h-3.5" />`).
     - `Search Messages` toggle (`w-7 h-7 rounded-lg`, `<Search className="w-3.5 h-3.5" />`).
     - Active Thread Title (`text-[13px] font-semibold truncate`, defaults to `"Pipo"`).
   - **Trailing Group:**
     - `New Conversation` button (`w-7 h-7 rounded-lg`, `<Plus className="w-4 h-4" />`).
     - `Close Panel` button (`w-7 h-7 rounded-lg`, `<PanelRightClose className="w-3.5 h-3.5" />`).
3. **Collapsible Conversation Search Sub-Bar & History List:**
   - Toggling `Search` reveals an inline filter bar (`px-3 py-1.5 border-b`) that highlights matching messages across the active thread or conversation history list.
   - Toggling `History` reveals past threads with relative timestamps (`Just now`, `Xm ago`, `Xh ago`, `Xd ago`) and one-click thread deletion (`<Trash2 />`).
4. **Vertical-Aware Starter Prompts & Quick Action Chips:**
   - Empty threads render vertical-specific starter cards (e.g., for Salon OS: *"Show today's revenue & top stylists"*, *"Who is waiting in the lobby right now?"*, *"List low-stock backbar & retail products"*, *"Draft a weekend glow package broadcast"*).
5. **Voice Copilot (`Alt+V` / `usePipoVoiceRecorder`) & Composer Footer:**
   - Pressing `Alt+V` (or clicking `<Mic />`) starts real-time speech-to-text recording with an animated waveform indicator and optional TTS voice reply playback (`<Volume2 />` / `<VolumeX />`).
6. **Live Action Execution Badges & One-Click `Undo` (`POST /api/pipo/undo`):**
   - When Pipo AI mutates workspace data (`actionExecuted: true`), the message bubble renders an emerald execution card showing `affectedModel`, `latencyMs`, deep-link navigation pill (`navigateTo.subTab`), and an interactive `Undo` button (`<RotateCcw className="w-3 h-3" />`) that rolls back the action via `/api/pipo/undo` and dispatches `salon-data-updated`.
