---
trigger: model_decision
description: Anchored macOS 26 Tahoe Liquid Glass popovers (TahoeAnchoredPopover z-270), confirmation dialogs (ConfirmPopover/Dialog z-280), ValidationPopover (z-9999 w/ dark #16171e/95 & visualViewport), NoticeToast (z-[130] safe-area top), unblurred bg-black/[0.20]/[0.38] mobile scrim, and Apple HIG alert copy.
---

# Popovers and Confirmations

> **Section:** Overlays & Notifications
> **Platforms / Scope:** Universal Tharo OS Core (`TahoeAnchoredPopover.tsx`, `TahoeConfirmPopover.tsx`, `SalonConfirmPopover.tsx`, `SalonValidationPopover.tsx`)

Anchored macOS 26 Tahoe Liquid Glass popovers, two-button confirmation dialogs, mobile bottom swipe sheets, field validation callouts, non-blocking toasts, and Apple HIG alert writing rules.

---

## 1. Discipline, Scrims & Apple HIG Alert Copy

- **Zero Native Browser Dialogs:** Never invoke `window.confirm()`, `window.alert()`, or `window.prompt()`.
- **Zero Full-Viewport Backdrop Blur:** Never place `backdrop-blur-*` on any `fixed inset-0` overlay behind popovers or sheets.
  - **Desktop (`>= 640px`):** `TahoeAnchoredPopover` uses **zero scrim** (`fixed inset-0` omitted; closes cleanly on outside click & `Escape`).
  - **Mobile (`< 640px` `mobileMode="sheet"`):** Uses unblurred **`bg-black/[0.20] dark:bg-black/[0.38]`** scrim, slides with `SHEET_SPRING` (`420 / 34 / 0.85`), and dismisses when dragged down (`offset.y > 80 || velocity.y > 450`).
- **Apple HIG Alert Copy Rules:**
  - Omit alarming warning icons on routine single-item confirmations.
  - Use short Title Case questions without trailing periods (`"Remove Record?"`, `"Close Register?"`) + a crisp 1-sentence explanation of impact.
  - Place `Cancel` and `Confirm` side by side (`justify-end gap-2 pt-2 border-t`), auto-focusing `Cancel` on destructive/warning confirmations (`danger`/`warning`), paired with explicit action verb CTAs (`"Remove"`, `"Refund"`, `"Void"`, never `"OK"`).

---

## 2. Exact Component Specifications

### 1. `TahoeAnchoredPopover` (`TahoeAnchoredPopover.tsx`)
- **Portal & Clamp Geometry:** Portaled to `document.body` (`default width = 320`, `maxHeight = 460`, `zIndex = 270`, viewport margin `12px`, width clamped `<= innerWidth - 24`).
- **Dynamic Repositioning & Diamond Arrow:** Uses `ResizeObserver` + window `resize` + `scroll` (`capture`); auto-flips upward when `spaceBelow < 180 && spaceAbove > spaceBelow`, clamping rotated `w-2.5 h-2.5 rotate-45` diamond arrow to `max(18, min(anchorCenterX - clampedLeft, effectiveWidth - 18))`.
- **Material & Dismissal:** Renders `.salon-liquid-glass rounded-2xl` with `POPOVER_SPRING` (`460 / 36 / 0.8`) and capture-phase `Escape` (`e.stopPropagation()`).

### 2. `TahoeConfirmPopover` & `ConfirmDialog` (`role="alertdialog"`)
- **Dimensions:** Sets `width={328}`, `maxHeight={420}`, `mobileMode="sheet"`, `zIndex={280}`.
- **Typography & Action Variants:**
  - Heading `text-[13.5px] font-semibold leading-snug`; Description `text-[12px] leading-relaxed`.
  - `Cancel`: `min-h-[44px] sm:min-h-0 sm:h-8 px-3.5 rounded-xl text-xs font-semibold border border-slate-200/90 dark:border-white/12 bg-white/90 dark:bg-[#24242B]`.
  - `Confirm` (`min-h-[44px] sm:min-h-0 sm:h-8 px-3.5 rounded-xl text-xs font-semibold`): `danger` (`bg-rose-600 hover:bg-rose-700`), `warning` (`bg-amber-600 hover:bg-amber-700`), `success` (`bg-emerald-600 hover:bg-emerald-700`), `emerald` (`bg-[#008069] hover:bg-[#006e5a]`), `teal`/`primary` (`bg-[#0f766e] hover:bg-[#0d645e] dark:bg-teal-600`), showing `<Loader2 className="animate-spin" />` when `isBusy`.

### 3. `ValidationPopover` & `NoticeToast`
- **`ValidationPopover` (`width: min(256px, calc(100vw - 24px))`, `zIndex: 9999`):** Portals to `document.body`, positions cleanly using **`window.visualViewport`**, highlights `[data-salon-invalid="true"]`, renders `bg-white/95 dark:bg-[#16171e]/95 backdrop-blur-xl rounded-2xl` with rose `<AlertCircle />` icon.
- **`NoticeToast` (`SalonConfirmPopover.tsx:62-103`):** Portals at **`fixed top-[max(1rem,env(safe-area-inset-top))] left-[max(1rem,env(safe-area-inset-left))] right-[max(1rem,env(safe-area-inset-right))] sm:left-auto z-[130] sm:max-w-sm rounded-2xl .salon-liquid-glass px-3.5 py-2.5`**, animating `duration: 0.16` and auto-dismissing after **`4200ms`**.

---

## Related Guidelines

- [liquid-glass-and-materials.md](./liquid-glass-and-materials.md)
- [buttons-and-actions.md](./buttons-and-actions.md)
- [forms-and-validation.md](./forms-and-validation.md)
- [accessibility-and-fallbacks.md](./accessibility-and-fallbacks.md)
