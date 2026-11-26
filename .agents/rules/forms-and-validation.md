---
trigger: model_decision
description: Zero-scroll height-budgeted paged forms (SalonPagedForm.tsx), 2-column form input baseline alignment CSS rule from globals.css, recessed bg-white/82 inputs on surface="slate" drawers, borderless !bg-transparent !border-t-0 footers, SalonValidationPopover (z-[9999] with +91 10-digit validation), and calm amber top notice banners.
---

# Forms and Validation

> **Section:** Content Views, Forms & Domain Modules
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/components/salon/shared/SalonPagedForm.tsx`, `web/src/components/salon/shared/SalonValidationPopover.tsx`, `web/src/app/globals.css` (lines 911–920), `web/src/lib/pagedFormLayout.ts`

Zero-scroll height-budgeted paged forms (`SalonPagedForm`), global CSS 2-column input baseline alignment, recessed slate-drawer input tokens, borderless form footers, and Liquid Glass validation callouts.

---

## Best practices

- **Height-Budgeted Zero-Scroll Form Pagination (`SalonPagedForm.tsx`):**
  - Divide complex drawer forms into `<SalonPagedFormBlock>` items passed via `blocks`.
  - `SalonPagedForm` measures each `[data-salon-paged-block]` inside a hidden fixed offscreen measuring host (`style={{ width: measureWidth }}`) and calls `computeInspectorBodyBudget` (`DEFAULT_MAX_BODY_BUDGET = 440`) + `packPagedFormBlocks` across `ResizeObserver` events, splitting fields cleanly into `"Page X of Y"` steps with `[Cancel]/[Back]` + `[Next]` -> `[Save]` so drawer forms never require vertical scrolling.
  - Inner page transitions crossfade smoothly over `0.12s` (`<MotionConfig reducedMotion="user">`).
- **2-Column Form Input Baseline Alignment (`globals.css` lines 911–920):**
  - Never allow multi-line field labels in one column of a `grid-cols-2` / `sm:grid-cols-2` / `md:grid-cols-2` row to misalign sibling inputs vertically.
  - Enforced automatically across `#salon-os-workspace`, `#dental-os-workspace`, `[data-paged-form-root="true"]`, and `[role="dialog"]` via global CSS:
    ```css
    :is(#dental-os-workspace, .dental-os-root, #salon-os-workspace, [data-paged-form-root="true"], [role="dialog"]) :is(.grid-cols-2, .sm\:grid-cols-2, .md\:grid-cols-2) > div:has(> label):has(:is(input:not([type="checkbox"]):not([type="radio"]), select, textarea, [data-salon-select], [data-dental-select], [data-date-picker-trigger])):not(.flex-row):not(.items-center) {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    :is(#dental-os-workspace, .dental-os-root, #salon-os-workspace, [data-paged-form-root="true"], [role="dialog"]) :is(.grid-cols-2, .sm\:grid-cols-2, .md\:grid-cols-2) > div:has(> label):not(.flex-row):not(.items-center) > label + :is(input:not([type="checkbox"]):not([type="radio"]), select, textarea, div, button) {
      margin-top: auto;
    }
    ```
- **Borderless Footers & Recessed Inputs on `surface="slate"`:**
  - Pass `footerClassName="!bg-transparent !border-t-0"` to `<SalonPagedForm>` inside operational `surface="slate"` drawers so footer actions blend into the cool slate panel without box seams or top borders.
  - Style text inputs, textareas, `SalonSelect`, `SalonDatePicker`, and `SalonTimePicker` with `bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 rounded-xl`.

---

## Cross-page validation & calm banners

1. **`validateSalonFormContainer` & `SalonValidationPopover` (`SalonValidationPopover.tsx`):**
   - Form sets `noValidate` so native OS tooltips never appear.
   - `handleFormSubmit` validates the visible page first (`validateSalonFormContainer(active)`), then checks earlier measured pages (`{ checkHiddenMeasured: true }`) and jumps automatically back to the invalid block's page before focusing and anchoring `<SalonValidationPopover />`.
   - Enforces automatic required-field detection, email/url/min/max checks, and Indian 10-digit phone validation (`+91` prefix stripping via `isPhoneInput` / `data-salon-phone="true"`).
   - Popover portals at `zIndex: 9999` (`width: 256`, `margin: 12`), displaying `"Required for <fieldLabel>"` with a rose `<AlertCircle />` badge.
2. **Calm Top Notice Banners (`topBanner`):**
   - Replace bright red error blocks with calm high-contrast banners:
     ```tsx
     className="px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-medium leading-snug"
     ```

---

## Related guidelines

- [inspector-drawers.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/inspector-drawers.md)
- [pickers-and-selects.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/pickers-and-selects.md)
- [popovers-and-confirmations.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/popovers-and-confirmations.md)
- [typography-and-copy.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/typography-and-copy.md)
