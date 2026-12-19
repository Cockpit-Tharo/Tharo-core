---
trigger: model_decision
description: Right split inspector and Add/Edit drawer container (SplitInspector), unified Tahoe Liquid Glass material (void surface across docked/floating/sheet), compact/standard/wide size tiers (32/34/36vw), 0.20s docked collapse, 0.12s panelKey crossfade, z-[120] mobile/iPad sheet, and full platform Z-index hierarchy.
---

# Inspector Drawers

> **Section:** Overlays & Drawers
> **Platforms / Scope:** Universal Tharo OS Core (`SalonSplitInspector.tsx`, `useAdaptiveWorkspaceLayout.ts`, `useMobileSheetLock.ts`, `globals.css`)

Right Split Inspector container specification, unified Tahoe Liquid Glass material system, width tiers, 3-mode desktop/tablet/mobile choreography, stationary outer shell crossfades, recessed inner form surfaces, and the complete platform Z-index portal hierarchy.

---

## 1. Unified Liquid Glass Standardization & 3 Display Modes

> **Current Code Note:** Earlier design rules separated `surface="slate"` (`#eef1f6/95`) vs `surface="default"` (Dashboard/POS) and documented legacy per-module inspector wrappers. In live source (`SalonSplitInspector.tsx:121`), `void surface;` unifies **100% of operational and detail drawers** onto Tahoe Liquid Glass (`.salon-tahoe-drawer-glass` / `.salon-tahoe-drawer-glass-floating`), and legacy per-module inspector wrappers were retired into `SalonSplitInspector`. Callers may still pass `surface="slate"` for semantic clarity without altering glass output.

1. **`docked` Mode (`workspaceWidth >= 1060px`, viewport `>= 1024px`, `!isPipoOpen`, `z-30`):**
   - Inline `<motion.aside>` animates `width: 0 <-> 'auto'`, `marginLeft: 0 <-> 12`, `opacity: 0 <-> 1`, `x: 12 <-> 0` over **`0.20s cubic-bezier(0.22, 1, 0.36, 1)`** while keeping `${resolvedWidthClass} shrink-0 h-fit max-h-full rounded-2xl .salon-tahoe-drawer-glass` on the fixed-width inner card. Zero end-of-close snap or field squish.
2. **`floating` Mode (`workspaceWidth < 1060px` or `isPipoOpen === true`, viewport `>= 1024px`, `z-[45]`):**
   - Portals inside workspace (`absolute top-3 bottom-3 right-3 h-fit max-h-[calc(100%-1.5rem)] w-[360px] max-w-[calc(100%-1.5rem)] rounded-2xl .salon-tahoe-drawer-glass-floating`), animating `opacity: 0, x: 20, scale: 0.99` -> `1, 0, 1` (`0.16s`). Calls `notifyFloatingInspectorOpened()` to dismiss competing left overlays on `< 700px` canvases.
3. **`sheet` Mode (`viewport < 1024px`, `z-[120]`):**
   - Portals to `document.body`, locks body scroll (`useMobileSheetLock`), mounts over an **unblurred** scrim `bg-black/[0.20] dark:bg-black/[0.38]`.
   - **Phones `< 640px`:** Full-width bottom sheet (`rounded-t-[24px]`, `paddingBottom: var(--keyboard-inset, 0px)` + `safe-area`).
   - **iPad / Tablet `sm+` (`640–1023px`):** Centered floating modal (`sm:max-w-[560px] sm:rounded-[24px]`).
   - Slides via `INSPECTOR_SPRING` (`420 / 36 / 0.85`), vertical drag grabber (`min-h-[36px]`) dismisses on `offset.y > 90 || velocity.y > 500`, `Escape` closes all 3 modes.
- **Stationary Outer Shell on Inner View Switches (`0.12s`):** Outer `<motion.aside>` keeps a constant key; inner `panelKey` wraps transitions cleanly in `<AnimatePresence mode="wait">` (`opacity: 0 <-> 1` over `0.12s`).

---

## 2. Exact Size Tiers & Inner Control Tokens

| `size` Preset | Verified Width Classes (`SALON_INSPECTOR_SIZE_MAP`) | Primary Use Cases |
|---|---|---|
| `compact` | `w-[288px] xl:w-[310px] max-w-[32vw]` | Quick actions, QR/WhatsApp link send, standby edits, point adjustments |
| `standard` *(default)* | `w-[312px] xl:w-[344px] max-w-[34vw]` | Entity Add/Edit forms, Entity 360 Dossiers, Invoice Detail, Cash Shift, Inventory drawers |
| `wide` | `w-[336px] xl:w-[372px] max-w-[36vw]` | Multi-service Booking Cart, POS Checkout/Receipt, Payslip Inspector, Forms w/ Signature |

- **Borderless Inner Chrome:** Forms pass `footerClassName="!bg-transparent !border-t-0"`, soften close buttons, and recess inputs (`bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border-slate-200/85 dark:border-white/10 rounded-xl`). For exact field/drawer patterns across views, see [add-edit-view-drawers.md](./add-edit-view-drawers.md).

---

## 3. Complete Platform Z-Index Layering Stack

| Layer | Component / Portal | Role & Viewport Placement |
|---|---|---|
| `z-0` | `.canvas-ambient-aurora` / Dot-Grid | Root desktop/mobile backdrop (`pointer-events-none`) |
| `z-20` | Docked Left Filter, `FloatingNavRail`, Desktop `PipoAIDrawer` | Inline layout rails (`lg+`) |
| `z-30` | Upper Bar (`Header.tsx`), Workspace Toolbar, Docked Right Inspector, Mobile Dock | Workspace controls (`z-[35]` Dashboard Floating Header) |
| `z-40` | Floating Left Filter Overlay, `UtilitySidePanels` backdrop | Layer-0 overlays |
| `z-[45]` | `UtilityRail` (stationary left `52px`), Floating Right Inspector | Primary rails & floating drawers |
| `z-50` | `NotificationDrawer`, Desktop `EditWidgetsModal`, `UtilitySidePanels` | High-priority anchored overlays |
| `z-80` | Collapsed Nav Rail Breakout Pills | `FloatingNavRail` tooltips |
| `z-[115]` | Mobile/Tablet `< 1024px` `PipoAIDrawer` | Slide-over sheet below `54px+safe` Top Bar |
| `z-[120]` | Mobile/iPad Sheets (`SplitInspector`, `AdaptiveFilterDrawer`, `EditWidgetsModal`, `UserProfileModal`) | Viewport-locked swipeable/centered sheets |
| `z-[125]` / `z-[130]` | Mobile `FloatingNavRail` (`320px`) / `NoticeToast` | Navigation drawer (`125`) & safe-area toasts (`130`) |
| `z-[210]` / `z-[215]` | Widget & Hero `...` Menus (`210`) / `StackPickerModal` (`215`) | Dashboard stack pickers (`w=304` / `288`) |
| `z-[220]` | `Select` Menu (`document.body`) | Listbox dropdowns (`190..460px` wide) |
| `z-[260]`–`z-[280]` | `DatePicker`/`TimePicker`/`Overflow`/`Jump` (`260`), `Search` (`265`), `AnchoredPopover` (`270`), `ConfirmDialog` (`280`) | All interactive pickers & confirmations |
| `z-[290]`–`z-[320]` | `DocumentPreview` (`290`), `BarcodeScanner` (`310`), `HoverPill` & Photo `Lightbox` (`320`) | Modals & tooltips |
| `z-[500]` | `SupportImpersonationBanner` | Fixed top HQ JIT session strip (`h-9`) |
| `z-[9999]` | `ValidationPopover`, `DrawerActionsMenu`, `LandscapeSignaturePad`, W3C Theme Transition | Top-most validation, menu & fullscreen overlays |

---

## Related Guidelines

- [add-edit-view-drawers.md](./add-edit-view-drawers.md)
- [forms-and-validation.md](./forms-and-validation.md)
- [filter-drawers.md](./filter-drawers.md)
- [layout-and-spacing.md](./layout-and-spacing.md)
- [liquid-glass-and-materials.md](./liquid-glass-and-materials.md)
