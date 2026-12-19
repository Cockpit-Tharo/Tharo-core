---
trigger: model_decision
description: Custom portaled Liquid Glass select menus (Select w/ searchable, menuZIndex, mint/default hover), DatePicker (dd-mm-yyyy, holiday markers), 3-column 12-hour TimePicker (Enter confirm, conflict dimming), Schedule sub-hour controls, iOS Safari pointerdown & visualViewport placement, and 44px coarse touch targets.
---

# Pickers and Selects

> **Section:** Controls & Popovers
> **Platforms / Scope:** Universal Tharo OS Core (`SalonSelect.tsx`, `SalonDatePicker.tsx`, `SalonTimePicker.tsx`, `CalendarGridPrimitives.tsx`, `ToolbarCompactContext.tsx`)

Custom portaled macOS 26 Tahoe select dropdowns, calendar date pickers, 12-hour conflict-aware time pickers, iOS Safari viewport/soft-keyboard positioning, `44px` coarse touch targets, and schedule quick-jump sub-hour pickers.

---

## 1. Universal Picker Rules & iOS Safari Behavior

- **Zero Native Pickers:** Never use native `<select>`, `<input type="date">`, or `<input type="time">`.
- **Portaled `TAHOE_GLASS_MENU_SURFACE` (`document.body`):** `scrollbar-none bg-white/75 dark:bg-[#1C1C22]/75 backdrop-blur-2xl backdrop-saturate-180 border border-slate-200/80 dark:border-white/15 shadow-[0_16px_40px_rgba(15,23,42,0.16)] dark:shadow-[0_20px_48px_rgba(0,0,0,0.62)]`.
- **iOS Safari Dismissal & Visual Viewport Placement:**
  - All pickers (`Select`, `DatePicker`, `TimePicker`) register capture **`pointerdown`** listeners on `document` for reliable outside-tap dismissal on iOS Safari touch devices.
  - All 3 compute placement against **`window.visualViewport?.height`**, **`visualViewport?.width`**, and **`visualViewport?.offsetTop`** (re-evaluating on `visualViewport` `resize` & `scroll`) so menus automatically flip upward cleanly whenever the mobile soft keyboard rises!
  - Coarse touch triggers enforce `min-h-[44px]` inside sheets/modals `< 1024px`.

---

## 2. Exact Component Specifications

### 1. `Select` (`SalonSelect.tsx`, `z-[220]` or `menuZIndex`)
- **Wrapped Trigger (`normalizeTriggerClass`):** Automatically converts `h-7|8|9|10` to `h-auto min-h-[36px] py-1.5` (`44px` in `<1024px` sheets) and `whitespace-nowrap` to `whitespace-normal`, rendering label inside `flex-1 min-w-0 text-left whitespace-normal break-words leading-snug`.
- **Searchable Filtering & Portal Sizing:** Supports optional `searchable?: boolean` inline filter, `menuZIndex?: number` override, `<optgroup>`, and `disabled` options. Auto-sizes `minWidth = max(rect.width, 190)`, `maxWidth = min(vwMax, max(460, rect.width))`, `maxHeight: [120, 340]`.
- **Validation Proxy & Keyboard:** Renders hidden `<input data-salon-proxy-input="true" required={required} value={value} />` for `ValidationPopover`. Full keyboard nav (`Enter`, `Space` when non-searchable, `ArrowUp/Down`, `Home/End`, `Escape`, `Tab`, `500ms` type-ahead). Supports `hoverHighlightTone: 'mint' | 'default'` (`bg-[#80ef80]` Mint hover auto-enabled inside scheduling/salon & settings sheets).

### 2. `DatePicker` (`SalonDatePicker.tsx`, `z-[260]`)
- **Formats & Bounds:** Displays `dd-mm-yyyy` (`tabular-nums`), emits `yyyy-mm-dd`. Width `min(282px, calc(100vw - 24px))`, `rounded-2xl p-3.5`.
- **Day & Month Grid (`getDateStatus` / `disableClosedDates`):** Switches between 7-col Day grid (`w-8 h-8 rounded-full`) and `3×4` Month grid (`Jan`–`Dec`). Visual states: Selected (`bg-[#0f766e] dark:bg-teal-500 text-white`), Closed (`bg-slate-200/75 dark:bg-white/[0.08]`), Half-Day (`bg-amber-500/12`), Today (`ring-1 ring-[#0f766e]/35`). Footer provides `Today` jump + `Clear`.

### 3. `TimePicker` (`SalonTimePicker.tsx`, `z-[260]`) & Schedule Quick Pickers
- **`TimePicker` (`width: min(212px, vw - 24)`, `rounded-2xl`):** 3-column 12-hour scroll columns (`Hour | Minute | AM/PM`, default `step={300}` 5-min slots) with conflict dimming (`isTimeDisabled`: `line-through opacity-55 cursor-not-allowed`), displaying `hh:mm AM/PM` (`tabular-nums`). Pressing **`Enter`** confirms selection cleanly and closes the popover (`TimePicker.tsx:261`).
- **Schedule Booking Quick Pickers (`CalendarGridPrimitives.tsx`):**
  - **Hourly Jump Grid:** `grid-cols-4 md:grid-cols-5 gap-1.5` buttons across operating hours (strikethrough when full; subtle teal tint when partially open jumping straight to `firstOpenInHour`).
  - **`QuarterHourIntervalPicker`:** `:00 | :15 | :30 | :45` fine selection inside selected hour.
  - **`DurationPresetPicker`:** Quick preset chips + custom minute override.

---

## Related Guidelines

- [forms-and-validation.md](./forms-and-validation.md)
- [calendar-and-schedule.md](./calendar-and-schedule.md)
- [typography-and-copy.md](./typography-and-copy.md)
- [liquid-glass-and-materials.md](./liquid-glass-and-materials.md)
- [accessibility-and-fallbacks.md](./accessibility-and-fallbacks.md)
