---
trigger: model_decision
description: Unified workspace action header (floating Dashboard .salon-tahoe-header vs transparent sub-module header), 2-line greeting hero rotator, conditional Date Stepper (Dashboard & Schedule), Period Report CTA, Widgets toggle pill, and 11-tone @container/kpi KpiStrip and KpiCard.
---

# Headers and KPI Widgets

> **Section:** Controls & Navigation
> **Platforms / Scope:** Universal Tharo OS Core (`SalonHubView.tsx` pattern, `SalonKpiStrip.tsx`, `SalonDashboardHero`, `VerticalReportModal`)

Workspace action header choreography (floating glass Dashboard header vs transparent sub-module header), Dashboard 2-line greeting hero rotator, context-gated Date Stepper, Period Report CTA, KPI collapse toggle with Pipo compaction, and 11-tone `@container/kpi` KPI cards.

---

## 1. Action Header Variants & Controls

- **Dashboard Floating Header (`currentSubTab === 'dashboard'`):**
  - Renders as an absolute top overlay (`absolute top-0 left-0 right-0 z-[35] px-3 sm:px-6 py-3 sm:py-3.5 .salon-tahoe-header`), with the scrollable Dashboard body padded below it (`paddingTop: dashboardHeaderHeight + 16`).
  - **Left Greeting Hero:** `DM_Sans` (`text-[20px] sm:text-[26px] font-semibold`) + `Plus_Jakarta_Sans` subtitle (`text-[13.5px] sm:text-[15px] mobile-landscape-hide`) with blur-dissolve entrance (`0.36s` / `+0.06s`, blur omitted in compact mode), 30-minute arrival greeting lock, role-scoped metrics (`5` actor scopes), and `16,000ms` slide carousel + `60,000ms` visible-tab ticker.
  - **Right Controls:** Time horizon `SegmentedControl` (`Day | Week | Month | Quarter | Year`), Date Stepper (`< DD-MM-YYYY >`), and **Period Report CTA** (rendered strictly when `timeScope !== 'day'` for SuperAdmin/Manager roles -> opens `VerticalReportModal`).
- **Operational Sub-Module Header (`currentSubTab !== 'dashboard'`):**
  - Renders transparently in-flow (`px-3 sm:px-6 py-2.5 bg-transparent`) so content sits calmly over the ambient dot-matrix canvas.
  - Left side renders module title (`text-xl sm:text-2xl font-bold tracking-tight`) + descriptive subtitle (`hidden sm:block mobile-landscape-hide text-xs sm:text-[13px]`). Never add decorative pills or return-to-dashboard chips.
- **Context-Gated Date Stepper (`< DD-MM-YYYY >`):**
  - Appears ONLY on date-driven views (`dashboard` and `schedule`), using `.salon-tahoe-control-pill`, `.tahoe-touch-target` chevrons (`w-6 h-6`), and centered `DatePicker` (shifting `±1 day`, `±7 days` on Week, `±1 month` on Month). Never place a standalone `Today` button outside the calendar popover.
- **KPI Widgets Toggle Pill:**
  - Sub-modules only; uses `<LayoutGrid />` + `"Hide Widgets"` / `"Show Widgets"` + `<ChevronUp />` / `<ChevronDown />` (disabled gracefully if the tab has no strip).
  - When `isPipoOpen === true`, hides the inline text span while preserving `data-tahoe-tooltip`. Persists globally via `localStorage`.

---

## 2. Collapsible `@container/kpi` KPI Strip (`SalonKpiStrip.tsx`)

- **Column Grids:**
  - 4-column: `grid gap-2 @[640px]:gap-3 grid-cols-1 min-[320px]:grid-cols-2 @[580px]:grid-cols-4`
  - 5-column: `grid gap-2 @[640px]:gap-2.5 grid-cols-1 min-[320px]:grid-cols-2 @[480px]:grid-cols-3 @[760px]:grid-cols-5`
- **Equal `12px` Collapse Spacing:** `<MotionConfig reducedMotion="user">` animates `<motion.div>` (`height: 0 <-> 'auto'`, `opacity: 0 <-> 1`, `0.20s [0.22,1,0.36,1]`) wrapping `<div className="pt-0.5 px-0.5 pb-3">`, yielding exact `12px` separation above and below when open and `0px` residual height when collapsed.
- **11-Tone Micro-Visual `KpiCard` Anatomy:**
  - Container `@container/kpi` surface (`kpiToneNeutral | Blue | Purple | Pink | Teal | Sky | Coral | Amber`), `px-2.5 py-2 @[230px]/kpi:px-3.5 @[230px]/kpi:py-2.5 rounded-[18px] border min-h-[82px] @[230px]/kpi:min-h-[88px]`.
  - **Row 1:** Editorial title (`text-[11px] @[680px]:text-[11.5px] font-medium truncate`) + optional dotless Bento tone pill (`tabular-nums leading-4`).
  - **Row 2:** Large tabular headline (`text-[15px] @[210px]/kpi:text-[17px] @[255px]/kpi:text-[19px] @[300px]/kpi:text-[20px] font-bold tabular-nums`) + wrapped subtext (`9.5px–10.5px`) + optional right micro-chart (`hidden @[170px]/kpi:flex`).
  - Interactive cards (`onClick`) add `hover:-translate-y-[1px]` and reveal `<ArrowUpRight />` (`opacity-0 group-hover:opacity-80 [@media(pointer:coarse)]:opacity-70`), switching border/ring cleanly when `isActive`.

---

## Related Guidelines

- [layout-and-spacing.md](./layout-and-spacing.md)
- [toolbars.md](./toolbars.md)
- [pickers-and-selects.md](./pickers-and-selects.md)
- [dashboard-widgets-and-gallery.md](./dashboard-widgets-and-gallery.md)
- [telemetry-and-analytics.md](./telemetry-and-analytics.md)
