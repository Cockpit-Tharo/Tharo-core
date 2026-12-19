---
trigger: model_decision
description: Universal multi-resource booking & calendar matrix (Day/Week/Month/Table+Mobile Cards), 15m snap bands with computeSmartSlotDuration, 6px right card lane gutter, multi-service/multi-staff booking cart hydration into POS, full/half-day holiday overlays, staff status toggle, 6-state lifecycle, and public /book/[slug] portal.
---

# Calendar and Schedule

> **Section:** Content Views & Domain Workflows
> **Platforms / Scope:** Universal Tharo OS Core (`SalonScheduleView.tsx` & `CalendarGridPrimitives.tsx` canonical pattern, `scheduleGrid.ts`, `SalonPublicBookingPage.tsx`)

Multi-mode proportional `[Booking/Appointment]` timeline (`Day`, `Week`, `Month`, `Table/Cards`), `15m` quarter-hour snap bands, **multi-item & multi-staff cart bookings**, holiday hatch overlays with override option, inline resource availability toggle, 6-state lifecycle completion wizard, and public self-booking portal parity.

---

## 1. Toolbar, Filter Drawer & Proportional 15m Timeline Grid

- **Toolbar & Filters:** Filter drawer covers `Booking Status` (`#1`, open) -> `[Staff/Agent] Teams` -> `[Staff/Agent]` (omits redundant filter dates—top header Date Stepper controls view window). Toolbar renders Filters -> `Day | Week | Month` -> Search -> Pagination/Refresh/Mode `[ List | Calendar ]` -> `+ New Booking` (wrapped via arrow closure, hidden while Create drawer opens). Zero standalone `<CalendarOff />` toolbar buttons.
- **Responsive Day Grid vs Week/Month `[Resource/Unit]` Clustering:** Compute week/month cards using canonical `[Resource/Unit]` / `[Staff/Agent]` clustering (`stylistCluster` normalized cleanly across views) and fallback seamlessly to mobile/iPad card stacks `< 1024px`.
- **Quarter-Hour Snap Bands (`OPERATING_HOURS = [8..20]`, `QUARTER_OFFSETS = [0, 15, 30, 45]`):**
  - `CalendarTimeAxis` (`w-[68px] tabular-nums`) aligns proportional bands (`idx === 1` dashed half-hour divider).
  - Hovering/focusing reveals inline `Book HH:MM` pill (`border-teal-500/35 text-teal-700`).
  - Clicking runs `computeSmartSlotDuration(slotMin, occupiedIntervals, 30, closeMin)` for conflict-free initial duration and opens Booking drawer.
- **Right Card Lane Gutter (`6px` / `4px`):** `left: calc(${leftPct}% + 3px)`, `width: calc(${widthPct}% - ${3 + rightGap}px)` (`rightGap = laneIndex === totalLanes - 1 ? 6 : 4`) preserves open clickable strips alongside overlapping lanes.

---

## 2. Multi-Item / Multi-Staff Booking Cart & Conflict Enforcement

- **Dynamic Cart Array (`cartLines[]`):** Booking Drawer supports adding/removing multiple `[Service/Item]` rows (`10..240m` duration), assigning an individual `[Staff/Agent]` + `[Resource/Unit]` per line, and previewing sequential end time & combined total.
- **Legacy Record Compatibility:** Single-item bookings normalize seamlessly (`items?.length ? items : [legacySingleItem]`).
- **Conflict, Past-Time & Holiday Enforcement:**
  - Booking & Reschedule drawers block past date/times, `off_duty` `[Staff/Agent]` selections, double-booked overlaps (filtering self cleanly during reschedule), and closed holidays unless the explicit `+ Book Override` / `allowHolidayOverride` toggle is activated.
  - Full-day holiday overlays render `bg-slate-100/82 dark:bg-[#121216]/82 backdrop-blur-[1.5px] z-[6]`; half-day windows (`clampedClosedWindow`) dim strictly closed hours (`z-[4]`), leaving open hours bookable.
  - Select controls inside booking/reschedule drawers use `hoverHighlightTone="mint"` (`#80ef80`), `Hourly Jump`, `QuarterHourIntervalPicker`, and `DurationPresetPicker`.
- **Direct POS Cart Hydration:** Clicking Complete / Checkout from a multi-item booking hydrates **every line item** into POS including individual `[Staff/Agent]` attribution, **`taxRate` (`gstRate`), `taxInclusive`, and `hsnSac`** flags (never resetting to default exclusive 18%).

---

## 3. Inline Staff Availability & 6-State Lifecycle

- **Inline Staff Availability Toggle (`layoutId="<vertical>-day-staff-status"`):** Segmented control (`Available | In Session | Off Duty`), blocked with notice on full-day holidays and synced optimistically to roster telemetry.

> **Current Code Note:** In the Salon vertical, the live shared element ID is `salon-day-stylist-status`.
- **Canonical 6-State Progression (Lowercase Backend Keys):**
  - Always send canonical lowercase keys (`booked`, `confirmed`, `checked_in`, `in_chair` / active, `completed`, `cancelled`) with optimistic error rollback.
  - Active in-session state applies `.salon-active-shimmer-teal` in dossier header; completing transitions cleanly into the 2-phase Completion -> POS & Follow-Up/Review wizard.
- **Public Self-Booking Portal (`/book/[slug]`):** Resolves vertical server-side, honors query pre-fills (`waitlistId`, `date`, `serviceId`, `staff`, `name`, `phone`), enforces configured `selfBookMinLeadMinutes`, `selfBookMaxDaysAhead`, `allowMultiServiceCart`, holiday/half-day blocks, and falls back to Standby Waitlist if desired slots are full.

---

## Related Guidelines

- [pickers-and-selects.md](./pickers-and-selects.md)
- [inspector-drawers.md](./inspector-drawers.md)
- [add-edit-view-drawers.md](./add-edit-view-drawers.md)
- [pos-and-billing.md](./pos-and-billing.md)
- [toolbars.md](./toolbars.md)
