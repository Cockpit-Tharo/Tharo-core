---
trigger: model_decision
description: Zero-scroll height-budgeted PagedForm engine (pagedFormLayout.ts: gap 8px desktop / 12px mobile, DEFAULT_MAX_BODY_BUDGET=440, slackPx=8, -left-[9999px] host), CSS 2-column label/input alignment, recessed bg-white/82 inputs, borderless footers, ValidationPopover (z-[9999]), and calm amber notices.
---

# Forms and Validation

> **Section:** Content Views & Drawers
> **Platforms / Scope:** Universal Tharo OS Core (`SalonPagedForm.tsx`, `pagedFormLayout.ts`, `SalonValidationPopover.tsx`, `globals.css`)

Zero-scroll height-budgeted `PagedForm` pagination algorithm, CSS 2-column baseline alignment, recessed form wells, borderless footers, cross-page validation jump with `ValidationPopover`, mobile `< 1024px` input minimums, and calm inline notice banners.

---

## 1. Zero-Scroll `PagedForm` Layout Engine (`pagedFormLayout.ts`)

1. **Offscreen Measurement Host:** Renders all `<PagedFormBlock>` elements inside a fixed `-left-[9999px] opacity-0` host matching exact settled drawer width (`viewportRect.width - 28/32`, min `200px`; transient widths `< 220px` during spring reveal are skipped). Re-measures after `260ms` settle & `120ms` resize debounce, filtering `<= 6px` height jitter.
2. **Ceiling & Body Budget Formulas:**
   - Sheet ceiling: `max(240, round(vvHeight - kbInset - 28))` minus sheet padding; Floating ceiling: `workspaceHeight - 24`; Docked ceiling: `parentElement.clientHeight` (floored at `200px`).
   - `bodyBudget = max(180, floor(maxRootHeight - headerChrome - footerChrome - paddingY - bannerHeight + 8))` (`DEFAULT_MAX_BODY_BUDGET = 440`, **`slackPx = 8`**).
3. **Sequential Packing & Render Gaps:** `packPagedFormBlocks` packs sequentially using `BLOCK_STACK_GAP_PX = 10` (`strictPageBreak?: boolean` forces a step split). Active viewport renders stack gap `SALON_FORM_STACK_GAP_PX = 8` on desktop (`SALON_FORM_MOBILE_STACK_GAP_PX = 12` on `< 1024px`), crossfading inner pages (`0.12s`).

---

## 2. Structural Styling & Baseline Alignment

- **CSS 2-Column Baseline Alignment (`globals.css:1748-1756, 2070`):** Multi-line field labels in column 1 of `.grid-cols-2`, `.sm:grid-cols-2`, `.md:grid-cols-2` never misalign sibling controls (`display: flex; flex-direction: column;` + `> label + input/select/textarea/div/button { margin-top: auto; }`). Include `[data-paged-form-root="true"]`, `[role="dialog"]`, and every `#<vertical>-os-workspace`.
- **Recessed Wells & Borderless Footers:**
  - Footers use `footerClassName="!bg-transparent !border-t-0"`, blending cleanly into glass drawers (`[Cancel]/[Back]` + `[Next >]` / `[Submit]`, `"Page X of Y"` on left when `totalPages > 1`).
  - Inputs, textareas, `Select`, `DatePicker`, and `TimePicker` use `bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 rounded-xl`.
  - Mobile `< 1024px` sheets/modals automatically promote `font-size: 16px`, `min-height: 44px` (`textarea` `84px`), and `12.5px` wrapping labels (`globals.css:1861-1890`).

---

## 3. Cross-Page Validation & Calm Banners (`ValidationPopover.tsx`)

- **Cross-Page Validation (`validateFormContainer`):** Form sets `noValidate` to suppress ugly native Chrome/Safari tooltips. Submitting or clicking `Next` checks visible fields first (`exclude data-skip-validate` for intentionally masked PII values); on final Submit, checks earlier measured blocks (`checkHiddenMeasured: true`), switches immediately to the offending page, focuses (`preventScroll: true`), and opens `ValidationPopover` after **`190ms`**.
- **Built-In Rules:** Required non-empty detection, email/URL/min/max/tooShort/pattern messages, plus phone validation (`+91` default stripping -> 10-digit verification via `isPhoneInput` / `data-salon-phone="true"`).
- **Portal Styling (`zIndex: 9999`):** `width: min(256px, calc(100vw - 24px))`, clamps dynamically to `window.visualViewport`, surface `bg-white/95 dark:bg-[#16171e]/95 backdrop-blur-xl rounded-2xl`, invalid target highlights with `[data-salon-invalid="true"]` rose ring (`globals.css:2010-2018`).
- **Calm Top Notice Banner:** `px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-medium leading-snug`.

---

## Related Guidelines

- [inspector-drawers.md](./inspector-drawers.md)
- [add-edit-view-drawers.md](./add-edit-view-drawers.md)
- [pickers-and-selects.md](./pickers-and-selects.md)
- [popovers-and-confirmations.md](./popovers-and-confirmations.md)
- [typography-and-copy.md](./typography-and-copy.md)
