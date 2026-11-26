---
trigger: model_decision
description: Schedule and Calendar matrix (SalonScheduleView.tsx and CalendarGridPrimitives.tsx), Day/Week/Month/Table modes, 15-minute quarter-hour snap bands (:00/:15/:30/:45) with Book HH:MM hover pill and computeSmartSlotDuration, 6px right card lane gutter, half-day/full-day holiday hatch overlay, salon-day-stylist-status toggle, Hourly Jump & Mint selects, and 6-state Visit Completion workflow.
---

# Calendar and Schedule

> **Section:** Content Views, Forms & Domain Modules
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/components/salon/schedule/SalonScheduleView.tsx`, `web/src/components/shared/calendar/CalendarGridPrimitives.tsx`, `web/src/components/shared/calendar/CalendarGridPrimitives.module.css`, `web/src/lib/scheduleGrid.ts`, `web/src/lib/salonHolidays.ts`

Multi-mode proportional appointment timeline (`Day`, `Week`, `Month`, and `Table`), 15-minute quarter-hour interactive snap bands, holiday hatch overlays, inline stylist availability controls, and the 6-state visit lifecycle workflow.

---

## Best practices

- **Clean Schedule Toolbar & Filter Architecture:**
  - Filter Drawer sections: `Appointment Status` (`#1`, open) -> `Stylist Teams` -> `Stylist` (no duplicate `Filter Date` section in drawer).
  - Toolbar places `SalonFiltersToggleButton` (when undocked) -> `Day | Week | Month` `SalonSegmentedControl` pills -> `SalonToolbarSearch` (`.salon-tahoe-search-well`) -> inline pagination/refresh/view-mode `[ Table | Calendar ]` -> `+ Book Appointment` (`SalonToolbarPrimaryButton`, hidden when `activeSidePanel === 'booking'`, wrapped safely as `onClick={() => handleOpenBooking()}`).
  - **Zero Standalone `<CalendarOff />` Holiday Button in Toolbar:** Configure holidays in Settings (`DEFAULT_WEEKLY_OFF_DAYS = [1]` Monday weekly off + `SalonHoliday` overrides).
- **15-Minute Quarter-Hour Interactive Snap Bands (`CalendarProportionalColumn`):**
  - Operating hours span `OPERATING_HOURS = [8..20]` (`08:00 AM–08:00 PM` rows via `CalendarTimeAxis` `w-[68px] tabular-nums`).
  - Every hour cell renders 4 quarter-hour snap buttons (`QUARTER_OFFSETS = [0, 15, 30, 45]`) with a subtle dashed half-hour divider (`idx === 1`), revealing an inline pill (`Book 10:15` or compact `10:15` + optional `availableCount`) on hover/focus (`bg-white/95 dark:bg-[#1E1E24]/95 border-teal-500/35 text-teal-700`).
  - Clicking any quarter slot runs `computeSmartSlotDuration(slotMin, occupiedIntervals, 30, 21 * 60)` to calculate the maximum conflict-free duration before the next appointment and opens the `Book Appointment` right drawer (`surface="slate"`) pre-filled cleanly.
- **Right Card Lane Gutter (`6px` / `4px`):**
  - Proportional event cards position at `left: calc(${leftPct}% + 3px)` and `width: calc(${widthPct}% - ${3 + rightGap}px)` where `rightGap = layout.laneIndex === layout.totalLanes - 1 ? 6 : 4`, preserving clickable `15m` column strips alongside overlapping bookings (`density: 'micro' | 'compact' | 'full'`).

---

## Concrete interactive & holiday mechanics

### 1. Full-day & half-day holiday hatch overlay (`CalendarGridPrimitives.tsx` lines 268–288)

- **Closed Full-Day Overlay:** `isClosedOverlay` renders `bg-slate-100/82 dark:bg-[#121216]/82 backdrop-blur-[1.5px] z-[6]` with `SalonHoliday` info and a `+ Book Override` trigger.
- **Half-Day Closed Time Window (`clampedClosedWindow`):** Renders `bg-slate-100/85 dark:bg-[#121216]/85 backdrop-blur-[1.5px] border-y z-[4]` across the closed hours (`{label} · Closed`), leaving open morning/evening quarter-hour bands bookable.

### 2. Booking drawer (`surface="slate"`): Mint `SalonSelect` & quick pickers

- All `SalonSelect` dropdowns inside `SalonScheduleView` pass `hoverHighlightTone="mint"` (`#80ef80` crisp green hover row highlight).
- Includes `Hourly Jump Availability` (`grid-cols-4 md:grid-cols-5`, striking out fully occupied hours and jumping directly to `firstOpenInHour` on partial hours), `<QuarterHourIntervalPicker />`, `<DurationPresetPicker />`, and `use <nextFreeBookingSlot>` conflict suggestions in the calm amber `topBanner`.

### 3. Inline stylist floor status (`salon-day-stylist-status`) & 6-state visit workflow

- **Inline Stylist Floor Status Toggle (`layoutId="salon-day-stylist-status"`):** Segmented pill toggling `[ Available | On Chair | Absent ]` (`available | in_chair | off_duty`), blocked with toast notice on full-day holidays and syncing optimistically with Staff KPI telemetry.
- **6-State Appointment Lifecycle in Right Inspector (`surface="slate"`):**
  - `Booked` (`booked`), `Confirmed` (`confirmed`), `Checked In` (`checked_in`), `In Chair` (`in_chair`, highlighted with `.salon-active-shimmer-teal` in the inspector header), `Completed` (`completed`, hands off to POS/Checkout), `Cancelled` (`cancelled`, highlighted `bg-rose-600`).

---

## Related guidelines

- [pickers-and-selects.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/pickers-and-selects.md)
- [inspector-drawers.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/inspector-drawers.md)
- [toolbars.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/toolbars.md)
- [pos-and-billing.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/pos-and-billing.md)
