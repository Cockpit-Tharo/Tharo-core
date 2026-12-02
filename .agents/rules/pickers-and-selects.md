---
trigger: model_decision
description: Custom portaled Liquid Glass select menus (SalonSelect.tsx), calendar date pickers (SalonDatePicker.tsx), 3-column 12-hour time pickers (SalonTimePicker.tsx), and Schedule-scoped Hourly Jump + QuarterHourIntervalPicker + DurationPresetPicker in SalonScheduleView and CalendarGridPrimitives.
---

# Pickers and Selects

> **Section:** Controls & Navigation
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/components/salon/shared/SalonSelect.tsx`, `web/src/components/salon/shared/SalonDatePicker.tsx`, `web/src/components/salon/shared/SalonTimePicker.tsx`, `web/src/components/shared/ToolbarCompactContext.tsx` (`TAHOE_GLASS_MENU_SURFACE`), `web/src/components/shared/calendar/CalendarGridPrimitives.tsx`

Custom portaled macOS 26 Tahoe selects, calendar date pickers, 12-hour conflict-aware time pickers, and Schedule quick-jump/quarter-hour pickers replacing all native HTML pickers.

---

## Best practices

- **Zero Native HTML Pickers:** Never render native `<select>`, `<input type="date">`, or `<input type="time">`.
- **Portaled `document.body` Menus (`TAHOE_GLASS_MENU_SURFACE`):**
  ```ts
  export const TAHOE_GLASS_MENU_SURFACE =
    'scrollbar-none bg-white/75 dark:bg-[#1C1C22]/75 backdrop-blur-2xl backdrop-saturate-180 border border-slate-200/80 dark:border-white/15 shadow-[0_16px_40px_rgba(15,23,42,0.16),0_2px_8px_rgba(15,23,42,0.06)] dark:shadow-[0_20px_48px_rgba(0,0,0,0.62)]';
  ```
- **Multi-Line Wrapped Triggers & Auto-Widening Menus (`SalonSelect.tsx`):**
  - `normalizeTriggerClass` automatically replaces rigid `h-7|8|9|10` height locks with `h-auto min-h-[36px] py-1.5`, converts `whitespace-nowrap` to `whitespace-normal`, and strips distracting focus colors in favor of subtle slate rings (`ring-1 ring-slate-400 dark:ring-slate-500`).
  - Menu width scales dynamically (`width: 'max-content'`, `minWidth: max(rect.width, 190)`, `maxWidth: min(viewportMax, max(460, rect.width))`, `maxHeight: 340px`, clamped `12px` from viewport edges) with full keyboard navigation (`Enter`, `Space`, `ArrowUp/Down`, `Home`, `End`, `Escape`, `Tab`, and 500ms type-ahead prefix matching).
  - Supports `hoverHighlightTone="mint"` (`bg-[#80ef80] text-slate-950`), applied across all **Salon OS** modules and System Settings dropdown choosers (auto-detected inside `#salon-os-workspace`, Settings sheets, public Salon pages, and active Salon sessions; explicit `hoverHighlightTone="default"` overrides when neutral is required).

---

## Exact component specifications

### 1. `SalonSelect` (`SalonSelect.tsx`)

- **Trigger Label:** `<span className="flex-1 min-w-0 text-left whitespace-normal break-words leading-snug">` (zero ellipsis clipping).
- **Menu Layer:** `z-[220] rounded-2xl p-1.5 overflow-y-auto overscroll-contain` supporting `<optgroup label="...">` section headers and `disabled` options.
- **Hidden Required Validation Support:** Wraps a sr-only/pointer-none hidden `<input required value={activeValue} />` when `required={true}` so `validateSalonFormContainer` works seamlessly with `SalonValidationPopover`.

### 2. `SalonDatePicker` (`SalonDatePicker.tsx`)

- **Format & Popover Bounds:** Displays `dd-mm-yyyy` (`tabular-nums`), emits `yyyy-mm-dd`. Portaled menu uses `z-[260]`, `width: min(282px, calc(100vw - 24px))`, `rounded-2xl p-3.5`.
- **Views & Day States (`getDateStatus` / `disableClosedDates`):**
  - Toggle header between Month Day Grid (`SUN MON TUE WED THU FRI SAT`, `w-8 h-8 rounded-full` cells) and `3x4` Short Month selector (`Jan`–`Dec`).
  - States: Selected (`bg-[#0f766e] dark:bg-teal-500 text-white font-semibold`), Closed (`bg-slate-200/75 dark:bg-white/[0.08]`), Half-Day (`bg-amber-500/12 text-amber-800`), Today (`text-[#0f766e] ring-1 ring-[#0f766e]/35`).
  - Footer Row: Quick `Today` jump button + `Clear` (or subtle formatted today date readout).

### 3. `SalonTimePicker` (`SalonTimePicker.tsx`) & Schedule Quick Pickers

- **`SalonTimePicker` (`width: 212px`, `z-[260]`):** Renders a **3-column 12-hour scroll picker** (`Hour` | `Minute` | `AM/PM`) with `default step={300}` (5-minute increments) and `isTimeDisabled` conflict dimming (`line-through opacity-55 cursor-not-allowed`), displaying `hh:mm AM/PM` (`tabular-nums`).
- **Schedule Booking Drawer Quick Pickers (`SalonScheduleView.tsx` lines 2674–2778 & `CalendarGridPrimitives.tsx`):**
  - **Hourly Jump Availability:** `grid-cols-4 md:grid-cols-5 gap-1.5` buttons across `OPERATING_HOURS` (`08:00–20:00`); busy hours strike through, partially open hours tint subtle teal and jump directly to `firstOpenInHour`!
  - **`QuarterHourIntervalPicker`:** Allows instant `:00`, `:15`, `:30`, `:45` interval refinement inside the chosen hour.
  - **`DurationPresetPicker`:** Quick duration preset pills + custom minute input.

---

## Related guidelines

- [forms-and-validation.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/forms-and-validation.md)
- [calendar-and-schedule.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/calendar-and-schedule.md)
- [typography-and-copy.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/typography-and-copy.md)
- [liquid-glass-and-materials.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/liquid-glass-and-materials.md)
