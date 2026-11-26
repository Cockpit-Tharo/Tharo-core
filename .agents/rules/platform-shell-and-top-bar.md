---
trigger: model_decision
description: 4-Zone macOS 26 Tahoe Platform Shell, 46px Upper Platform Bar (Header.tsx), collapsible WhatsApp segmented suite (Chats | Contacts | Templates | Broadcast), Automate & Connectors pills, hover-expanding Wallet/Suggestions/Global Search (⌘K CommandSearchModal.tsx), Pipo AI & Notifications triggers, and the Unified Workspace Action & Time-Aware Greeting Header (SalonHubView.tsx, salonDashboardGreeting.ts).
---

# Platform Shell, Upper Bar, Global Search & Greeting Header

> **Scope:** Exact architectural specification for the 4-Zone macOS 26 Tahoe Platform Shell, the `46px` Upper Platform Bar (`Header.tsx`), the collapsible WhatsApp Communication Suite, `Automate` & `Connectors` pills, trailing hover-expanding `Wallet` / `Suggestions` / `Global Search (⌘K)` (`CommandSearchModal.tsx`), `Pipo AI` & `Notifications` triggers, and the Unified Workspace Action & Time-Aware Greeting Header (`SalonHubView.tsx`, `salonDashboardGreeting.ts`).
>
> **Canonical Sources:** `web/src/components/layout/Header.tsx`, `web/src/components/layout/CommandSearchModal.tsx`, `web/src/components/layout/TahoeShell.module.css`, `web/src/components/salon/SalonHubView.tsx`, `web/src/lib/salonDashboardGreeting.ts`.

---

## 1. 4-Zone macOS 26 Tahoe Platform Shell Architecture

Every OS vertical (**Salon OS**, **Clinic OS**, **Developer OS**, **Broker OS**, and **Shared Platform Views**) sits inside the unified 4-Zone Tahoe Shell:

| Zone | Component | Dimensions & Motion | Surface Class & Material |
| :--- | :--- | :--- | :--- |
| **Zone 1: Far-Left Stationary Utility Rail** | `UtilityRail.tsx` | `w-[52px] h-full py-2.5 shrink-0 z-[45]` | `.utilityRailLight`: `rgba(248, 250, 252, 0.9)` + `blur(20px) saturate(150%)`, `1px` right border `rgba(15, 23, 42, 0.08)`<br>`.utilityRailDark`: `rgba(12, 12, 15, 0.92)` + `blur(20px) saturate(150%)`, `1px` right border `rgba(255, 255, 255, 0.07)` |
| **Zone 2: Left Collapsible OS Features Drawer** | `FloatingNavRail.tsx` | Expanded: `w-[224px]`<br>Collapsed: `w-[56px]`<br>Transition: `width 220ms cubic-bezier(0.22, 1, 0.36, 1)` | `.sidebarDrawerLight`: `rgba(244, 245, 247, 0.88)` + `blur(28px) saturate(160%)`<br>`.sidebarDrawerDark`: `rgba(20, 20, 24, 0.88)` + `blur(28px) saturate(160%)` |
| **Zone 3: Slim Fixed Upper Platform Bar** | `Header.tsx` | `w-full h-[46px] px-2.5 sm:px-3.5 shrink-0 z-30` | `.topBarLight`: `rgba(255, 255, 255, 0.88)` + `blur(24px) saturate(160%)`, `1px` bottom border `rgba(15, 23, 42, 0.07)`<br>`.topBarDark`: `rgba(14, 14, 17, 0.88)` + `blur(24px) saturate(160%)`, `1px` bottom border `rgba(255, 255, 255, 0.07)` |
| **Zone 4: Right Collapsible Pipo AI Drawer** | `PipoAIDrawer.tsx` | Open: `w-full sm:w-[348px] xl:w-[368px]`<br>Closed: `w-0`<br>Transition: `transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]` | `.pipoDrawerLight`: `#ffffff`, `1px` left border `rgba(15, 23, 42, 0.08)`<br>`.pipoDrawerDark`: `#111115`, `1px` left border `rgba(255, 255, 255, 0.08)` |

---

## 2. Slim Fixed Upper Platform Bar (`Header.tsx`, `46px`)

The upper platform bar is strictly a single horizontal row (`flex items-center justify-between gap-2 select-none`, `h-[46px]`) divided into a **Leading Group** and a **Trailing Group**.

### 2.1 Leading Group: Mobile Drawer Trigger, Collapsible WhatsApp Suite, Divider & Platform Pills

1. **Mobile OS Sidebar Trigger (`< 1024px` only):**
   - `lg:hidden w-8 h-8 rounded-xl flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0`
   - Icon: `<Menu className="w-4 h-4" />`.
2. **WhatsApp Brand Toggle Button (`32×32px` Squircle):**
   - Always visible on the far-left of the top bar (`w-8 h-8 rounded-[10px] flex items-center justify-center transition-all cursor-pointer relative shrink-0`).
   - Color & Shadow:
     - Active (when a WhatsApp tab is active or capsule is expanded): `bg-[#25D366] text-white shadow-[0_2px_8px_rgba(37,211,102,0.32)]`.
     - Inactive: `bg-[#25D366] text-white opacity-90 hover:opacity-100 shadow-xs`.
   - Click behavior:
     - If no WhatsApp tab is currently open (`!isWaTabActive`), clicking expands the WhatsApp capsule (`setIsWaGroupExpanded(true)`) and navigates directly to `chats` (`setActiveTab('chats')`).
     - If a WhatsApp tab is already active, clicking toggles `isWaGroupExpanded` (`true ↔ false`).
   - Collapsed Unread Badge (shown on the squircle only when `!isWaGroupExpanded && unreadChatsCount > 0`):
     - `absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[9.5px] font-bold flex items-center justify-center shadow-xs`.
3. **Collapsible WhatsApp Segmented Sub-Bar (`Chats | Contacts | Templates | Broadcast`):**
   - Wrapped in `AnimatePresence initial={false}`:
     - `initial={{ width: 0, opacity: 0, scale: 0.96 }}`
     - `animate={{ width: 'auto', opacity: 1, scale: 1 }}`
     - `exit={{ width: 0, opacity: 0, scale: 0.96 }}`
     - `transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}`
   - Outer Recessed Track: `flex items-center rounded-[11px] p-[2px]` with `.waSegmentTrackLight` (`rgba(15, 23, 42, 0.055)`, border `1px solid rgba(15, 23, 42, 0.05)`) or `.waSegmentTrackDark` (`rgba(255, 255, 255, 0.06)`, border `1px solid rgba(255, 255, 255, 0.06)`).
   - 4 Segment Buttons (`chats`, `contacts`, `templates`, `campaigns` labeled `"Broadcast"`):
     - Geometry: `relative h-[27px] px-2.5 rounded-[9px] text-[12px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap`
     - Sliding Active Thumb: `motion.div` with `layoutId="wa-top-segment-thumb"`, `transition={{ type: 'spring', stiffness: 500, damping: 36 }}`, using `.waSegmentThumbLight` (`#ffffff`, `border: 0.5px solid rgba(15, 23, 42, 0.08)`, `box-shadow: 0 1px 3px rgba(15, 23, 42, 0.1), 0 1px 1px rgba(15, 23, 42, 0.05)`) or `.waSegmentThumbDark` (`rgba(255, 255, 255, 0.16)`, `border: 0.5px solid rgba(255, 255, 255, 0.14)`, `box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4)`).
     - Icons (`w-3.5 h-3.5`, active `text-[#008069] dark:text-[#25D366]`): `<MessageSquare />` (`Chats`), `<Users />` (`Contacts`), `<FileText />` (`Templates`), `<Megaphone />` (`Broadcast`).
     - Inline `Chats` Unread Badge: `min-w-[16px] h-[16px] px-1 rounded-full bg-[#25D366] text-white text-[10px] font-bold flex items-center justify-center`.
4. **Hairline Vertical Partition (`1px × 16px`):**
   - `w-px h-4 bg-slate-200/80 dark:bg-white/10 mx-0.5 shrink-0`.
5. **Global Platform Pills (`Automate` & `Connectors`):**
   - Both buttons share exact geometry: `h-7.5 px-2.5 rounded-full text-[12.5px] font-medium flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0`.
   - Active State: `bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs`.
   - Inactive State: `text-slate-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.07]`.
   - Icons: `<Zap className="w-3.5 h-3.5" />` (`Automate`, `activeTab === 'automations'`) and `<Plug className="w-3.5 h-3.5" />` (`Connectors`, `activeTab === 'integrations'`).
   - Clicking either pill automatically collapses the WhatsApp segmented capsule (`setIsWaGroupExpanded(false)`).

### 2.2 Trailing Group: Hover-Expanding Utility Pills, Adaptive Search (`⌘K`), Pipo AI & Notifications

The trailing container (`flex items-center gap-1 sm:gap-1.5 shrink-0`) renders 5 controls in strict left-to-right order:

| Order | Control | Exact Geometry, Classes & Hover/Active Behavior |
| :--- | :--- | :--- |
| **1** | **Wallet Balance Pill** | • Button: `h-8 rounded-full px-2 flex items-center gap-0 hover:gap-1.5 transition-all cursor-pointer group bg-emerald-500/10 hover:bg-emerald-500/15 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/22 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20`<br>• Icon: `<Wallet className="w-3.5 h-3.5 shrink-0" />`<br>• Hover-Expanding Label: `<span className="max-w-0 overflow-hidden group-hover:max-w-[100px] transition-all duration-200 ease-out text-[11.5px] font-semibold whitespace-nowrap tabular-nums">₹{walletBalance.toLocaleString('en-IN')}</span>` |
| **2** | **Suggestions Pill** | • Button: `h-8 rounded-full px-2 flex items-center gap-0 hover:gap-1.5 transition-all cursor-pointer group`<br>• Active (`activeTab === 'suggestions'`): `bg-slate-900 text-white dark:bg-white dark:text-slate-900 gap-1.5 px-2.5`<br>• Inactive: `text-slate-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]`<br>• Icon: `<Sparkles className="w-3.5 h-3.5 shrink-0" />`<br>• Label: `max-w-0 group-hover:max-w-[96px]` when inactive; `max-w-[96px]` when active (`transition-all duration-200 ease-out text-[12px] font-medium whitespace-nowrap`). |
| **3** | **Global Search (`⌘K`)** | Automatically adapts based on `showExpandedSearchInput = !isWaGroupExpanded \|\| isCommandSearchOpen`:<br>• **Mode A — Inline Search Pill (`showExpandedSearchInput === true`):** `h-8 w-[165px] sm:w-[220px] xl:w-[270px] px-2.5 rounded-full flex items-center gap-1.5 transition-all duration-200 bg-black/[0.045] hover:bg-black/[0.065] dark:bg-white/[0.07] dark:hover:bg-white/[0.1] border border-slate-200/80 dark:border-white/10` (`ring-2 ring-[#008069]/35 border-[#008069]/50` when open). Contains `<Search className="w-3.5 h-3.5" />`, `<input placeholder="Search workspace... (⌘K)" className="w-full bg-transparent text-[12px]" />`, clear `<X />` button, or `<kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 dark:text-zinc-400 bg-white/80 dark:bg-white/10 rounded-md border border-slate-200/70 dark:border-white/10 shrink-0">⌘K</kbd>`.<br>• **Mode B — Compact Hover-Expanding Pill (`showExpandedSearchInput === false`):** `h-8 rounded-full px-2 flex items-center gap-0 hover:gap-1.5 transition-all cursor-pointer group text-slate-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]`, revealing `"Search"` (`max-w-0 group-hover:max-w-[76px] duration-200 ease-out text-[12px] font-medium`). |
| **4** | **Pipo AI Copilot Toggle** | • Button: `w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer relative`<br>• Active (`isPipoOpen === true`): `bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs`<br>• Inactive: `text-slate-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]`<br>• Icon: `<Cpu className="w-4 h-4" />`, title `"Pipo AI Assistant (Alt+V)"`. |
| **5** | **Notifications Bell** | • Button (`id="tharo-notification-bell-trigger"`): `w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer relative`<br>• Active (`isNotificationsOpen === true`): `bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs`<br>• Inactive: `text-slate-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]`<br>• Icon: `<Bell className="w-4 h-4" />`<br>• Unread Count Badge: `absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[9.5px] font-bold flex items-center justify-center shadow-xs` (`99+` cap). |

---

## 3. Global Spotlight Command Search Popover (`CommandSearchModal.tsx`)

- **Container Primitive:** Rendered via `TahoeAnchoredPopover` anchored directly to the top-bar search container (`anchorRef={searchAnchorRef}`):
  - `placement="bottom-end"`
  - `width={400}`
  - `maxHeight={520}`
  - `zIndex={265}`
- **Global Keyboard Shortcuts:**
  - `⌘K` / `Ctrl+K`: Toggles the command search popover open/closed from anywhere in the app.
  - `ArrowDown` / `ArrowUp`: Cycles `selectedIndex` across the flattened results list (`(prev + 1) % totalItems`).
  - `Enter`: Executes the highlighted result action and closes the popover.
  - `Escape`: Clears query / closes the popover.
- **Debounced Live API Search (`220ms`):**
  - When query length `>= 2`, queries `/api/customers?search=...` and vertical inventory/projects endpoints after `220ms`, merging live backend records with instant client-side feature/navigation matches.
- **5 Grouped Result Categories:**
  1. `Recommended Features` (shown when query is empty — quick jumps to active OS vertical modules, Pipo AI, Wallet, and Settings)
  2. `Navigation & Tools` (all active OS tabs + shared platform views)
  3. `Patients & Contacts` / `Clients & Contacts` (live CRM records with phone & segment sublabels)
  4. `Projects & Inventory` (live catalog/SKU/unit matches)
  5. `System & Settings` (theme toggle, branch switcher, vertical switcher, demo size, profile, settings modules)

---

## 4. Unified Workspace Action Header & Time-Aware Greeting Bar (`SalonHubView.tsx`)

Immediately below the `46px` upper platform bar sits the **Unified Workspace Action Header** inside the active OS hub:

- **Header Container Geometry:**
  - `px-3 sm:px-6`
  - Vertical padding: `py-3 sm:py-3.5` on `dashboard`; `py-2.5` on all operational sub-modules.
  - Surface: `bg-white/75 dark:bg-[#121215]/80 backdrop-blur-xl border-b border-white/60 dark:border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-3 min-w-0 shrink-0`.

### 4.1 Dashboard Time-Aware & Role-Scoped Greeting Hero (`currentSubTab === 'dashboard'`)

On the Dashboard tab, the left side of the header renders an animated, role-scoped, time-aware greeting sequence (`buildSalonGreetingSequence` in `web/src/lib/salonDashboardGreeting.ts`):

1. **Typography & Fonts:**
   - **Headline (`<h1>`):** `DM_Sans` (`weight: ['500', '600']`), `text-[22px] sm:text-[26px] font-semibold text-slate-900 dark:text-white leading-[1.2]`.
   - **Subtitle (`<p>`):** `Plus_Jakarta_Sans` (`weight: ['400', '500']`), `text-[13.5px] sm:text-[15px] font-medium text-slate-500 dark:text-zinc-400 mt-1 leading-snug`.
2. **Blur-Dissolve Slide Animation (`Framer Motion`):**
   - Headline container (`AnimatePresence mode="wait" initial={false}`):
     - `initial={{ opacity: 0, y: 8, filter: 'blur(4px)' }}`
     - `animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}`
     - `exit={{ opacity: 0, y: -6, filter: 'blur(4px)' }}`
     - `transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}`
   - Subtitle stagger:
     - `initial={{ opacity: 0, y: 4 }}`
     - `animate={{ opacity: 1, y: 0 }}`
     - `transition={{ duration: 0.32, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}`
3. **Timing, Clock Phases & Rotation Rules:**
   - **7 Clock/Context Phases (`SalonGreetingPhase`):** `'opening'` (before 11:00 AM with 0 completed), `'morning'` (`< 12:00 PM`), `'afternoon'` (`12:00 PM – 4:59 PM`), `'evening'` (`>= 5:00 PM`), `'closing'` (within 45 mins of `shiftEnd`), `'leaving'` (past `shiftEnd` with 0 in chair & 0 remaining), and `'scoped'` (when viewing `week`, `month`, `quarter`, `year`, or a non-today date).
   - **30-Minute Greeting Persistence Window (`GREETING_WINDOW_MS = 30 * 60 * 1000`):** First arrival per user/branch/date/phase is timestamped in `localStorage`; for the first 30 minutes of each phase, Slide 0 leads with `"Good morning/afternoon/evening, <FirstName>"`.
   - **16-Second Slide Carousel (`16_000ms`):** Cycles smoothly across the active phase's benchmark, queue, revenue, and operational insight slides every `16,000ms`.
   - **60-Second Live Usage Ticker (`60_000ms`):** Updates wall-clock phase and increments per-operator isolated active session minutes while `document.visibilityState === 'visible'`.
   - **5 Role Scopes (`SalonActorRoleScope`):** `'super_admin'`, `'branch_manager'`, `'stylist'`, `'frontdesk'`, `'finance'` — each receives tailored headlines and subtitles (e.g., stylists see their personal station queue and turnaround time saved; finance sees net margin, settled bills, and low-stock SKUs; frontdesk sees lobby wait times and check-in velocity).
   - **Strict Punctuation Sanitization:** `sanitizeHeadline` and `sanitizeSubtitle` strip trailing periods (`/\.\s*$/`) and replace any em-dashes/en-dashes (`/[—–]+/g`) with commas.

### 4.2 Sub-Module Title Header (`currentSubTab !== 'dashboard'`)

When an operational module is active, the left slot renders the module title:
- `text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight truncate`.

### 4.3 Trailing Header Controls (Time Horizon Switcher, Date Stepper & Widgets Toggle)

On the right side of the Unified Workspace Action Header (`flex items-center flex-wrap gap-1.5 sm:gap-2 shrink-0`):

1. **Dashboard Time Horizon Segmented Control (`currentSubTab === 'dashboard'` only):**
   - `SalonSegmentedControl` with `layoutId="salon-hub-time-scope"`, `compact={isHubCompact}`, `buttonClassName="px-3"`, options: `Day | Week | Month | Quarter | Year`.
2. **Unified Header Date Stepper + Calendar Picker (Shown on all views):**
   - Outer capsule: `flex items-center gap-0.5 px-1 py-1 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs`.
   - Previous / Next Date Buttons: `w-6 h-6 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer shrink-0` with `<ChevronLeft className="w-3.5 h-3.5" />` and `<ChevronRight className="w-3.5 h-3.5" />`.
   - Context-Aware Date Step Increment (`handleShiftHeaderDate`):
     - Shifts by `±7 days` when `currentSubTab === 'schedule' && scheduleScale === 'week'`.
     - Shifts by `±1 month` when `currentSubTab === 'schedule' && scheduleScale === 'month'`.
     - Shifts by `±1 day` in all other views and modes.
   - Center Date Trigger: `SalonDatePicker` (`align="center"`, leading `<CalendarDays className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />`, `px-1.5 py-0.5 rounded-lg text-xs font-semibold tabular-nums`).
3. **Sub-Module KPI Widgets Collapse Toggle (`currentSubTab !== 'dashboard'`):**
   - Button: `px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition shrink-0`.
   - Icon: `<LayoutGrid className="w-3.5 h-3.5 shrink-0" />` + label (`"Hide Widgets"` when expanded, `"Show Widgets"` when collapsed; label text auto-hides when `isPipoOpen === true`) + `<ChevronUp className="w-3.5 h-3.5" />` / `<ChevronDown className="w-3.5 h-3.5" />`.
   - Persists visibility globally across all sub-modules via `localStorage` key `tharo_salon_widgets_visible` and custom event `tharo-salon-widgets-visible-change`.
