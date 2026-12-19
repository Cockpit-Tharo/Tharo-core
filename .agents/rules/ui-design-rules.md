---
trigger: model_decision
description: Foundational UI/UX Baseline, Cross-OS Vertical Terminology Matrix, and 10-Point Verification Contract for all Tharo OS verticals (Salon, Clinic, Developer, Broker, and Wedding OS), grounded in Apple HIG and macOS 26 Tahoe / Golden Gate Liquid Glass standards.
---

# Tharo OS — UI/UX Baseline, Cross-OS Hierarchy & Definition of Done

> **Authority:** Master UI/UX verification contract across all 5 Tharo OS verticals (`salon`, `dental`, `developer_os`, `broker_os`, `wedding_os`).
> **Full 39-Rule Routing Index:** Always start at [rules-index.md](./rules-index.md) (`always_on`) for the complete 39-file specification map covering UI/UX, Upper Bar, Pipo AI, Settings, telemetry, backend, database, security, business math, and integrations.

---

## 1. 4-File Foundational UI/UX Baseline

Load these four foundational specifications whenever designing, refactoring, or auditing any visual surface or layout:

| Rule File | What It Governs |
|---|---|
| [design-principles.md](./design-principles.md) | 8 Apple HIG principles, visual calm, zero-noise prohibitions (no unapproved pills, green status dots, gradients, `ALL CAPS` subtitles, or trailing `...`), and 100% functional invariance |
| [color-and-dark-mode.md](./color-and-dark-mode.md) | Adaptive Daylight & Neutral Obsidian Dark Mode (`#0a0a0c` canvas, zero blue/purple glass cast), button state matrix, 9 semantic status surfaces, WCAG AA/AAA contrast floors |
| [typography-and-copy.md](./typography-and-copy.md) | System sans-serif scale, fixed `16px` root HTML sizing across DPI ranges, `Geist` / `DM_Sans` / `Plus_Jakarta_Sans` fonts, `tabular-nums`, zero-ellipsis multi-line wrapping, `<1024px` `16px` anti-zoom sheet inputs |
| [layout-and-spacing.md](./layout-and-spacing.md) | 4-viewport responsive matrix (`390/768/1024/1440px`), uniform `12px` macro gap rhythm (expanded or collapsed KPIs), concentric radii, `useAdaptiveWorkspaceLayout` (`1060/1020/700/680px`), zero horizontal overflow |

---

## 2. Cross-OS `Page -> Sub-Page -> Sub-Feature` & 5-Vertical Matrix

Every vertical renders inside the same 4-Zone Tahoe Shell and tri-pane split architecture defined across [platform-shell-and-top-bar.md](./platform-shell-and-top-bar.md), [sidebars-and-navigation.md](./sidebars-and-navigation.md), and [inspector-drawers.md](./inspector-drawers.md):

### 2.1 Universal Hierarchy

1. **Page (Primary Sidebar Module):** Hosted inside `#<vertical>-os-workspace` (`@container relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden`).
   - Top slot: Action Header (`Title` or 2-line rotating Greeting Hero + Time Scope switcher + conditional Date Stepper on `dashboard` & `schedule` + Period Report CTA + `Hide/Show Widgets` toggle).
   - Middle slot: Collapsible `KpiStrip` (`4` or `5` `@container/kpi` cards, `pt-0.5 px-0.5 pb-3`, `0.20s` smooth height collapse preserving `12px` spacing).
   - Lower slot: Tri-Pane Split Workspace (`Left Filter Drawer 252px` <-> `12px` <-> `Center Content` <-> `12px` <-> `Right Split Inspector 32/34/36vw`).
2. **Sub-Page (Intra-Module View Switcher):** Driven by leading `SegmentedControl` pills inside the upper toolbar (`h-8 p-[3px] rounded-xl`, `.salon-tahoe-thumb` GPU `translate3d` over `240ms`, expanding to `40px` track height on coarse pointers, collapsing into `<Layers />` overflow menu on compact widths). Switching sub-pages updates filter sections, table/card columns, and primary `+ Add` label in place.
3. **Sub-Feature (Contextual Tool or Secondary Workflow):** Exposed via `TahoeAnchoredPopover` (`z-[270]`) or Right `SplitInspector` `panelKey` transitions (`0.12s` inner crossfade inside a stationary shell). The toolbar primary `+ Add` button hides **only** during primary `Add / Create` mode and stays visible across Detail, Edit, and Sub-Feature panels.

### 2.2 Cross-OS 5-Vertical Terminology Matrix

| Universal Concept | Salon / Wellness OS | Dental / Clinic OS | Real Estate Developer OS | Channel Partner / Broker OS | Event Planner / Wedding OS |
|---|---|---|---|---|---|
| **Workspace Root ID** | `#salon-os-workspace` | `#dental-os-workspace` | `#developer-os-workspace` | `#broker-os-workspace` | `#wedding-os-workspace` |
| **Customer Entity** | `Client` | `Patient` | `Buyer / Allottee` | `Lead / Prospect` | `Guest / Household` |
| **Provider / Operator** | `Staff / Therapist` | `Doctor / Dentist` | `Sales Manager / Engineer` | `Broker / Advisor` | `Planner / Host` |
| **Physical Resource** | `Station / Chair / Room` | `Operatory / Chair` | `Tower / Floor / Unit` | `Listing / Site Slot` | `Venue / Ceremony / Room` |
| **Catalog & Stock** | `Services & Retail / Supply` | `Procedures & Pharmacy` | `Unit Inventory & Milestones` | `Mandated Projects & Resale` | `Events & Logistics Inventory` |
| **Billing & Ledger** | `POS & GST Invoices` | `Treatment Billing & Claims` | `Demand Letters & Receipts` | `Brokerage & Payout Ledgers` | `Vendor Payouts & Invoices` |
| **Queue & Intake** | `Waitlist & Consent Forms` | `OPD Queue & Consent` | `Site Visit Queue & KYC` | `Showing Queue & Briefs` | `RSVP Intake & Pickups` |

> **Current Code Note:** In the canonical Salon vertical (`web/src/components/salon/**`), code identifiers reference stylist rosters, grooming packages, and supply/consumption ledgers; follow the vertical config pattern (`web/src/config/verticals/`) when introducing domain labels in other OS verticals.

---

## 3. OS-Agnostic 10-Point UI/UX Definition of Done

Verify every requirement below before signing off any UI, drawer, bar, or responsive task:

1. **100% Functional Invariance & Safety:** All API calls (`x-tenant-id`, `x-branch-id`), GST/split/discount/payroll math, `RoleGuard` gates (zero `localStorage` role trust), `sanitizeHref` link checks, CSV formula escaping, and optional-arg arrow wrappers (`onClick={() => fn()}`) work identically.
2. **Equal `12px` Macro Rhythm (Widgets Shown & Hidden):** Header -> `KpiStrip` -> Toolbar & Drawers -> Content Canvas maintains `12px` spacing in both expanded and collapsed KPI states.
3. **Concentric Toolbar, Track & Coarse Touch Compliance:** `p-2 rounded-2xl` toolbar with `h-8 rounded-xl` controls; `.salon-tahoe-track` (`h-8 p-[3px]`, `inset 0 0 0 1px`) around `h-[26px] rounded-[9px]` pills with `240ms` `.salon-tahoe-thumb` (`h-[40px]` track / `34px` buttons on `@media (pointer: coarse)`), Mint Frost Light / Royal Blue Dark active nav pills, and `44x44px` `.tahoe-touch-target` hit areas.
4. **Contained Neutral Monochrome Search Well:** `.salon-tahoe-search-well` with strictly neutral `:focus-within` (`0px` green ring/halo), circular `w-5 h-5` `<X />` chip, upper-toolbar-only placement (`showDrawerSearch = false`), and `text-base md:text-xs` anti-zoom sizing.
5. **Unified Tahoe Liquid Glass Drawers (`void surface`):** All `SplitInspector`, `AdaptiveFilterDrawer`, and `EditWidgetsModal` sheets use unified Tahoe Liquid Glass (zero divergent solid slate drawer overrides), `z-[120]` mobile/tablet sheet portal `< 1024px` (`sm:max-w-[560px]` centered iPad), `z-[130]` safe-area toasts, and unblurred scrims (`bg-black/[0.20] dark:bg-black/[0.38]`).
6. **Fixed `16px` Root Typography, Zero-Truncation & `tabular-nums`:** Root `html { font-size: 16px }` across mid-DPI displays; zero `...` truncation or `line-clamp-1` clipping on business values; long notes use `max-h-14 overflow-y-auto`; mobile sheet inputs enforce `>= 16px`; all numerals/dates/money use `tabular-nums`.
7. **Responsive Table-to-Card & Split-POS Parity (`< 1024px`):** Desktop `hidden lg:block` tables (`1px` hairlines, centered `<th>`, `<ListChecks />` actions, dynamic `4–28` row paging) pair seamlessly with `< 1024px` card grids; POS splits strictly at `lg:grid-cols-12` (`1024px`) with zero `overflow-hidden` touch clipping.
8. **Bell-Anchored Notification Center & Silent Pipo AI:** Notification Center animates from `calc(100% - 26px) 24px` (`scale: 0.92, y: -4`) with `<640px` swipe-to-dismiss; Pipo AI remains 100% silent (zero TTS / zero outbound calling) with honest `T0/T1/T2` countdowns vs `T3` manual confirmation locks.
9. **Accessible Focus Rings, Native-Free Pickers & Reduced Motion:** Global scoped `:focus-visible` teal rings (`2px solid #0d9488`) remain visible inside `#<vertical>-os-workspace`; zero native `window.confirm`/`alert` or native pickers; all animations honor `<MotionConfig reducedMotion="user">`.
10. **Clean Builds, 4-Viewport Verification & Rule Budget:** `npx next typegen && npx tsc --noEmit && npm run build` passes cleanly, Light/Obsidian Dark modes pass WCAG contrast with `scrollWidth <= innerWidth` across `390 / 768 / 1280 / 1440px`, and every `.agents/rules/*.md` stays `< 24,000` bytes.
