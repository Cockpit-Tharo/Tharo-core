---
trigger: model_decision
description: Anchored macOS 26 Tahoe Liquid Glass confirmation popovers (TahoeConfirmPopover.tsx and SalonConfirmDialog in SalonConfirmPopover.tsx), utility popovers (TahoeAnchoredPopover.tsx), SalonValidationPopover, SalonNoticeToast, zero full-viewport backdrop blur, and Apple HIG alert copy standards.
---

# Popovers and Confirmations

> **Section:** Overlays, Drawers & Notifications
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/components/shared/TahoeAnchoredPopover.tsx`, `web/src/components/shared/TahoeConfirmPopover.tsx`, `web/src/components/salon/shared/SalonConfirmPopover.tsx`, `web/src/components/salon/shared/SalonValidationPopover.tsx`

Anchored macOS 26 Tahoe Liquid Glass confirmation popovers, viewport-clamped utility popovers, mobile bottom action sheets, validation callouts, and non-blocking notices.

---

## Best practices

- **Zero Native Browser Dialogs:** Never use `window.confirm()`, `window.alert()`, or `window.prompt()`. Use `SalonConfirmDialog` / `TahoeConfirmPopover` for confirmations and `SalonNoticeToast` / calm inline banners for feedback.
- **Zero Full-Viewport Backdrop Blur:** Never place `backdrop-blur-*` (`backdrop-filter: blur(...)`) on any `fixed inset-0` overlay behind popovers or sheets.
  - **Desktop (`>= 640px`):** `TahoeAnchoredPopover` uses zero dark/blur scrim, clamping directly inside the live workspace.
  - **Mobile (`< 640px`):** Swipeable `mobileMode="sheet"` overlays use at most unblurred `bg-black/[0.08]`, sliding with `SHEET_SPRING` and closing on `info.offset.y > 80 || info.velocity.y > 450`.
- **Apple HIG Alert Copy & Visual Restraint:**
  - Omit alarming `<AlertTriangle />` icons on routine single-item deletions.
  - Use concise Title Case headings with no trailing periods (`"Remove Appointment?"`, `"Delete Product?"`) + a clear 1-sentence consequence description.
  - Side-by-side actions (`justify-end gap-2 pt-2 border-t`): focus defaults safely onto `Cancel` on `danger`/`warning` tones (`cancelBtnRef`), paired with an explicit action verb CTA (`"Remove"`, `"Delete"`, never `"OK"`).

---

## Exact component specifications

### 1. `TahoeAnchoredPopover` (`TahoeAnchoredPopover.tsx`)

- **Portal Layer & Bounds:** Portaled to `document.body` (`default width = 320`, `maxHeight = 460`, `zIndex = 270`, viewport `margin = 12px`, `width <= innerWidth - 24`).
- **Auto-Flip & Arrow Tracking:** Computes `ResizeObserver`, `resize`, and `scroll` (`capture`) adjustments automatically; auto-flips upward (`spaceBelow < 180 && spaceAbove > spaceBelow`) and clamps the rotated `w-2.5 h-2.5 rotate-45` diamond arrow (`max(18, min(anchorCenterX - clampedLeft, effectiveWidth - 18))`).
- **Surface & Motion:** Uses `.salon-liquid-glass rounded-2xl` with `POPOVER_SPRING` (`stiffness: 460, damping: 36, mass: 0.8`) and `Escape` capture dismissal (`e.stopPropagation()`).

### 2. `TahoeConfirmPopover` & `SalonConfirmDialog`

- **Dimensions & Layer:** Sets `width={328}`, `maxHeight={420}`, `mobileMode="sheet"`, `zIndex={280}`, `role="alertdialog"`.
- **Typography & Buttons:**
  - Heading `text-[13.5px] font-semibold leading-snug`; Description `text-[12px] leading-relaxed`.
  - `Cancel`: `min-h-[44px] sm:min-h-0 sm:h-8 px-3.5 rounded-xl text-xs font-semibold border border-slate-200/90 dark:border-white/12 bg-white/90 dark:bg-[#24242B]`.
  - `Confirm` tones (`rounded-xl min-h-[44px] sm:min-h-0 sm:h-8 px-3.5 text-xs font-semibold`): `danger` (`bg-rose-600 hover:bg-rose-700`), `warning` (`bg-amber-600 hover:bg-amber-700`), `success` (`bg-emerald-600 hover:bg-emerald-700`), `primary` (`bg-[#0f766e]` teal / `bg-[#008069]` emerald) with `<Loader2 className="animate-spin" />` when `isBusy`.

### 3. `SalonValidationPopover` & `SalonNoticeToast`

- **`SalonValidationPopover` (`width: 256`, `zIndex: 9999`, `margin: 12`):** Anchors via portal to the invalid form field (`data-salon-validation-popover="true"`), rendering `bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-2xl` with a `w-2.5 h-2.5` pointer arrow, rose `<AlertCircle />` icon badge, and `"Required for <fieldLabel>"` copy.
- **`SalonNoticeToast` (`SalonConfirmPopover.tsx` lines 62–103):** Renders `fixed top-4 right-4 z-50 max-w-sm rounded-2xl salon-liquid-glass px-3.5 py-2.5` (`duration: 0.16`, auto-dismisses after `4200ms`).

---

## Related guidelines

- [liquid-glass-and-materials.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/liquid-glass-and-materials.md)
- [buttons-and-actions.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/buttons-and-actions.md)
- [forms-and-validation.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/forms-and-validation.md)
- [accessibility-and-fallbacks.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/accessibility-and-fallbacks.md)
