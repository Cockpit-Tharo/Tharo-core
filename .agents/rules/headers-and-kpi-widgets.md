---
trigger: model_decision
description: Unified top action header (SalonHubView.tsx), Dashboard 2-line DM Sans + Plus Jakarta Sans greeting hero slot, Day/Week/Month/Quarter/Year scope switcher, Date Stepper (< DD-MM-YYYY > without standalone Today button), Widgets toggle pill (<LayoutGrid /> + <ChevronUp/Down /> with Pipo-open compaction), and collapsible 4/5-col SalonKpiStrip and SalonKpiCard.
---

# Headers and KPI Widgets

> **Section:** Controls & Navigation
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/components/salon/SalonHubView.tsx`, `web/src/components/salon/shared/SalonKpiStrip.tsx`, `web/src/lib/salonDashboardGreeting.ts`

Unified top action header bar, Dashboard top-header 2-line greeting hero slot, Date Stepper without redundant `Today` button, KPI Widgets toggle pill with Pipo-open compaction, and clip-free `SalonKpiStrip` telemetry cards.

---

## Best practices

- **Single Unified Top Action Header (`SalonHubView.tsx` lines 1227–1421):**
  - Header shell: `px-3 sm:px-6 ${currentSubTab === 'dashboard' ? 'py-3 sm:py-3.5' : 'py-2.5'} bg-white/75 dark:bg-[#121215]/80 backdrop-blur-xl border-b border-white/60 dark:border-white/10 shrink-0`.
  - Contains no static branch badge pill (`Tharo Salon & Spa` pill removed) and no quick-return `Dashboard` pill button on sub-modules (`Salon Action Header Navigation Cleanup`, Entry 131–132).
- **Dashboard 2-Line Editorial Greeting Hero in Top Header Slot:**
  - When `currentSubTab === 'dashboard'`, the left header slot hosts the role-isolated 2-line greeting hero (`DM_Sans` `text-[22px] sm:text-[26px] font-semibold` headline + `Plus_Jakarta_Sans` `text-[13.5px] sm:text-[15px] font-medium` subtitle) paired with `<MotionConfig reducedMotion="user">` staggered entrance (`0.36s` / `0.32s`, `16s` slide rotation, 30-minute arrival greeting window) and the `Day | Week | Month | Quarter | Year` `SalonSegmentedControl` on the right.
- **Streamlined Date Stepper (`< DD-MM-YYYY >` — Zero Standalone `Today` Button):**
  - Right header cluster renders the unified `< DD-MM-YYYY >` stepper pill (shifting day, week, or month on Schedule depending on `scheduleScale`).
  - **Never render a standalone `Today` button** beside the Date Stepper; `Today` lives inside the portaled `SalonDatePicker` footer.
- **Widgets Toggle Pill (`<LayoutGrid />` + `<ChevronUp/Down />`):**
  - Uses `<LayoutGrid />` + `"Hide Widgets"` / `"Show Widgets"` + `<ChevronUp />` (open) / `<ChevronDown />` (collapsed)—never `PanelTopOpen` or `PanelTopClose`.
  - **Pipo AI Compaction:** When `isPipoOpen === true`, hides the `"Hide Widgets"` / `"Show Widgets"` span (`{!isPipoOpen && <span className="hidden md:inline whitespace-nowrap">...</span>}`) while keeping `data-tahoe-tooltip={widgetTooltipLabel}` active for instant hover identification.

---

## Concrete implementation specifications

### 1. Date Stepper & Widgets Toggle Pill (`SalonHubView.tsx` lines 1307–1418)

```tsx
{/* Unified Date Stepper (< DD-MM-YYYY >) — Zero standalone Today button */}
<div className="flex items-center gap-0.5 px-1 py-1 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs">
  <button
    type="button"
    onClick={() => handleShiftHeaderDate('prev')}
    aria-label="Previous date"
    className="w-6 h-6 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
  >
    <ChevronLeft className="w-3.5 h-3.5" />
  </button>
  <SalonDatePicker
    value={selectedDate}
    onChange={e => setSelectedDate(e.target.value)}
    showIcon={false}
    align="center"
    leadingIcon={<CalendarDays className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 hidden sm:block pointer-events-none" />}
    className="px-1.5 py-0.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/70 bg-transparent text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-200 transition cursor-pointer"
  />
  <button
    type="button"
    onClick={() => handleShiftHeaderDate('next')}
    aria-label="Next date"
    className="w-6 h-6 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
  >
    <ChevronRight className="w-3.5 h-3.5" />
  </button>
</div>

{/* Widgets Toggle Pill (sub-modules only) */}
<button
  type="button"
  onClick={() => tabHasKpiWidgets && toggleKpiWidgets()}
  data-tahoe-tooltip={widgetTooltipLabel}
  className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition shrink-0 ${
    showKpiWidgets
      ? 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
      : 'border-slate-300 dark:border-white/20 bg-slate-100/90 dark:bg-white/[0.08] text-slate-800 dark:text-zinc-100'
  }`}
>
  <LayoutGrid className={`w-3.5 h-3.5 shrink-0 ${showKpiWidgets ? 'text-slate-600 dark:text-slate-300' : 'text-teal-600 dark:text-teal-400'}`} />
  {!isPipoOpen && <span className="hidden md:inline whitespace-nowrap">{showKpiWidgets ? 'Hide Widgets' : 'Show Widgets'}</span>}
  {showKpiWidgets ? <ChevronUp className="w-3.5 h-3.5 shrink-0 opacity-75" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0 text-teal-600 dark:text-teal-400" />}
</button>
```

### 2. Clip-Free `SalonKpiStrip` & `SalonKpiCard` (`SalonKpiStrip.tsx`)

- **Column Configurations (`columns?: 4 | 5`):**
  - 4-column default: `grid gap-2 @[640px]:gap-3 grid-cols-2 @[580px]:grid-cols-4`
  - 5-column variant: `grid gap-2 @[640px]:gap-2.5 grid-cols-2 @[480px]:grid-cols-3 @[760px]:grid-cols-5`
- **Equal `12px` Collapse Spacing:** `<motion.div>` animates `height: 0 <-> 'auto'` and `opacity: 0 <-> 1` (`0.20s`, `[0.22, 1, 0.36, 1]`) around `<div className="pt-0.5 px-0.5 pb-3 ...">` so expanded KPIs have `12px` above (`pt-2.5 sm:pt-3`) and `12px` below (`pb-3`), and collapsed KPIs leave the exact same `12px` Header-to-Toolbar gap (`0px` residual height).
- **Card Anatomy & Interactive States:**
  - `min-h-[68px] @[680px]:min-h-[76px] p-2.5 @[680px]:p-3 @[960px]:p-3.5 rounded-2xl`
  - Default surface: `bg-white dark:bg-[#0f172a] border-slate-200/80 dark:border-slate-800`; Active filtered state (`isActive`): `bg-slate-900/[0.035] dark:bg-white/[0.07] border-slate-300/95 dark:border-white/22 shadow-xs`.
  - Clickable KPI cards include `hover:-translate-y-[1px]` and reveal `<ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-75" />` in the bottom subtext row.

---

## Related guidelines

- [layout-and-spacing.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/layout-and-spacing.md)
- [toolbars.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/toolbars.md)
- [pickers-and-selects.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/pickers-and-selects.md)
- [tooltips-and-hover-pills.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/tooltips-and-hover-pills.md)
