---
trigger: model_decision
description: Right split inspector and operational Add/Edit drawers (SalonSplitInspector.tsx and InventoryPanelContainer in SalonInventoryView.tsx), width tiers (compact/standard/wide), mandatory operational surface="slate" standardization (Dashboard & POS surface="default" exemption), 0.20s symmetric docked collapse, borderless headers/footers, and recessed white inputs.
---

# Inspector Drawers

> **Section:** Overlays, Drawers & Notifications
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/components/salon/shared/SalonSplitInspector.tsx`, `web/src/components/salon/inventory/SalonInventoryView.tsx` (`InventoryPanelContainer`), `web/src/components/salon/shared/SalonPagedForm.tsx`, `web/src/hooks/useAdaptiveWorkspaceLayout.ts`

Right Split Inspector and Add/Edit drawer architecture, verified width tiers, mandatory operational `surface="slate"` standardization, symmetric `0.20s` collapse animation, and stationary shell inner crossfades.

---

## Best practices

- **Mandatory `surface="slate"` Standardization on All 10 Operational Modules:**
  - Every operational right inspector and creation/editing drawer across **Services**, **Clients**, **Schedule**, **Staff & Shifts**, **Invoices**, **Inventory** (`InventoryPanelContainer`), **Expenses**, **Waitlist**, **Loyalty & Packages**, and **Digital Forms** (including `FillFormModal`, `ViewSubmissionModal`, `DispatchWhatsAppModal`, `FormQrModal`) uses `surface="slate"`:
    - **`docked` (`workspaceWidth >= 1060px` & `!isPipoOpen`, `lg`):** `bg-[#eef1f6]/95 dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/10 shadow-2xs`
    - **`floating` (`< 1060px` or `isPipoOpen === true`, `lg`):** `bg-[#f8fafc]/98 dark:bg-[#181920]/98 backdrop-blur-2xl border border-slate-200/95 dark:border-white/15 shadow-[0_16px_40px_rgba(15,23,42,0.14),0_2px_8px_rgba(15,23,42,0.06)] dark:shadow-[0_20px_48px_rgba(0,0,0,0.6)]`
    - **`sheet` (`< 1024px` mobile/tablet):** `bg-[#f4f6fa]/97 dark:bg-[#14151a]/97 backdrop-blur-xl`
- **Dashboard & POS Exemption (`surface="default"`):**
  - Only **Salon Hub Dashboard** (`SalonHubView.tsx` Google Profile inspector) and **Point of Sale** (`SalonPOSView.tsx` UPI/Receipt inspector) retain `surface="default"` (`bg-white/95 dark:bg-[#14151a]/95`, `ml-3`, `0.16s` `opacity + x`).
- **Zero-Snap Symmetric `0.20s` Collapse Animation (`surface="slate"`):**
  - In `docked` mode, `<motion.aside>` animates `width: 0 <-> 'auto'`, `marginLeft: 0 <-> 12`, `opacity: 0 <-> 1`, and `x: 12 <-> 0` over `0.20s` (`ease: [0.22, 1, 0.36, 1]`), while placing `${resolvedWidthClass} shrink-0` directly on the **inner card div** (`z-30`). This eliminates end-of-close `12px` snaps and prevents horizontal field squishing.
- **Stationary Outer Shell on Inner View Switches (`0.12s`):**
  - The outer `<motion.aside>` maintains a constant `key="salon-shared-right-inspector"`, while `<AnimatePresence mode="wait">` crossfades `panelKey` (`opacity: 0 <-> 1` over `0.12s`) inside it.

---

## Verified width tiers & 3-mode geometry

### 1. Width tier maps

| Component | `compact` | `standard` (Default) | `wide` |
|---|---|---|---|
| **`SalonSplitInspector.tsx`** | `w-[288px] xl:w-[310px] max-w-[33vw]` | `w-[312px] xl:w-[344px] max-w-[35vw]` | `w-[336px] xl:w-[372px] max-w-[37vw]` |
| **`InventoryPanelContainer` (`SalonInventoryView.tsx`)** | `w-[288px] xl:w-[304px] 2xl:w-[320px]` | `w-[320px] xl:w-[344px] 2xl:w-[364px]` | `w-[348px] xl:w-[376px] 2xl:w-[396px]` |

- **Floating Mode (`rightInspectorMode === 'floating'`):** Portals into `workspaceEl || #salon-os-workspace || #tharo-bento-viewport || document.body` at `absolute top-3 right-3 h-fit max-h-[calc(100%-1.5rem)] z-[45] w-[360px] max-w-[calc(100%-1.5rem)]`, animating `opacity: 0, x: 20, scale: 0.99` -> `1, 0, 1` (`0.16s`). Triggers `notifyFloatingInspectorOpened('salon-os-workspace')` so narrow (`< 700px`) left overlays dismiss cleanly.
- **Mobile Sheet Mode (`< 1024px`):** Portals at `z-[100]` over unblurred `bg-black/[0.08]`, `max-h-[86dvh] rounded-t-[24px]`, `SALON_INSPECTOR_SPRING`, swipe dismiss `info.offset.y > 90 || info.velocity.y > 500`.

### 2. Borderless chrome & recessed inner tokens on `surface="slate"`

- **Borderless Headers & Footers:** Remove `border-b` / `border-t` and opaque footer fills on `slate` drawers; pass `footerClassName="!bg-transparent !border-t-0"` to `SalonPagedForm`, and soften close icon hover (`hover:bg-white/70`).
- **Recessed White Inputs & Inner Cards:** Inputs, `SalonSelect`, `SalonDatePicker`, and textareas use `bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border-slate-200/85 dark:border-white/10 rounded-xl`; inner cards/buttons use `bg-white/75`–`bg-white/85`.
- **Calm Validation Top Banner:** `bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 rounded-xl` (replacing bright `bg-rose-50` blocks).

---

## Complete catalog of right split inspector `panelKey` modes & sub-drawers across Salon OS

Every right drawer transitions smoothly between Detail, Primary Add/Create, Edit, and contextual Sub-Feature modes via `panelKey` (`0.12s` inner crossfade inside the stationary outer shell):

| Module | Component & Surface | Verified `panelKey` Modes & Size Tiers |
| :--- | :--- | :--- |
| **Dashboard (`SalonHubView`)** | `SalonSplitInspector` (`surface="default"`, `standard`) | • `"google-business-config"` — Connect Google Business Profile, live link unfurl, rating & review sync |
| **Schedule (`SalonScheduleView`)** | `SalonSplitInspector` (`surface="slate"`, `wide` for booking, `standard` for detail/settings) | • `"booking"` — New / Edit Appointment (`SalonPagedForm`)<br>• `"appointment-detail-<id>"` — Appointment Inspector, status transitions, WhatsApp reminder, checkout jump<br>• `"settings"` — Working hours, slot intervals, & branch holiday configuration |
| **Clients CRM (`SalonClientsView`)** | `SalonSplitInspector` (`surface="slate"`, `standard`) | • `"form-new"` / `"form-<id>"` — Add / Edit Client (`SalonPagedForm`)<br>• `"detail-<id>"` — Client 360 Dossier (treatment history, chemical formulas, allergies, loyalty points, quick book/chat) |
| **Service Menu (`SalonServicesView`)** | `SalonSplitInspector` (`surface="slate"`, `standard`) | • `"service-form-new"` / `"service-form-<id>"` — Add / Edit Treatment (`SalonPagedForm`)<br>• `"service-detail-<id>"` — Treatment Dossier & pricing breakdown<br>• `"service-book-<id>"` — Direct Client Booking sub-drawer (`SalonPagedForm`) |
| **Staff & Shifts (`SalonStaffView`)** | `SalonSplitInspector` (`surface="slate"`, `standard`) | • `"staff-form-new"` / `"staff-form-<id>"` — Add / Edit Stylist (`SalonPagedForm`)<br>• `"staff-detail-<id>"` — Stylist Roster, Shift, Attendance & Commission Inspector |
| **Point of Sale (`SalonPOSView`)** | `SalonSplitInspector` (`surface="default"`, `standard`) | • `"pos-checkout"` / `"pos-upi-qr"` / `"pos-receipt"` — Cart Settlement, Dynamic UPI QR Card, & Thermal/WhatsApp Receipt Inspector |
| **Invoices & GST (`SalonInvoicesView`)** | `SalonSplitInspector` (`surface="slate"`, `standard`) | • `"new-pos-bill"` — Quick Manual / POS Bill Creation (`SalonPagedForm`)<br>• `"invoice-<id>"` — GST Tax Breakdown (`CGST/SGST`), Payment Settlement, & WhatsApp Receipt Dispatch |
| **Inventory & Stock (`SalonInventoryView`)** | `InventoryPanelContainer` (`surface="slate"`, `compact` / `standard` / `wide`) | • `"product-form-new"` / `"product-form-<id>"` — Add / Edit Product (`SalonPagedForm`)<br>• `"product-detail-<id>"` — SKU Dossier, stock ledger, & supplier details<br>• `"stock-adjust-<id>"` — Quick Stock Adjustment sub-drawer (`SalonPagedForm`)<br>• `"bulk-update"` — Bulk Price / Stock / Threshold Update sub-drawer<br>• `"manage-categories"` / `"add-category"` — Category Management & Multi-Product Assignment (`SalonPagedForm`) |
| **Operating Expenses (`SalonExpensesView`)** | `SalonSplitInspector` (`surface="slate"`, `standard`) | • `"expense-form-new"` / `"expense-form-<id>"` — Log / Edit Expense (`SalonPagedForm`)<br>• `"expense-detail-<id>"` — Voucher & Vendor Payment Inspector |
| **Walk-In Waitlist (`SalonWaitlistView`)** | `SalonSplitInspector` (`surface="slate"`, `standard`) | • `"waitlist-add"` / `"waitlist-edit-<id>"` — Add / Edit Waitlist Entry (`SalonPagedForm`)<br>• `"waitlist-detail-<id>"` — Queue Inspector & One-Click Convert to Seated Appointment<br>• `"waitlist-notify-<id>"` — Custom WhatsApp Fast-Call Dispatch sub-drawer (`SalonPagedForm`) |
| **Loyalty & Packages (`SalonLoyaltyView`)** | `SalonSplitInspector` (`surface="slate"`, `standard` for template creation, `compact` for member/pass actions) | • `"create-template"` / `"edit-template-<id>"` — Package Template Builder (`SalonPagedForm`)<br>• `"sell-package"` — Enroll Client in Prepaid Package (`SalonPagedForm`)<br>• `"adjust-points-<id>"` — Credit / Redeem Loyalty Points (`SalonPagedForm`)<br>• `"update-tier-<id>"` — Upgrade / Override Membership Tier (`SalonPagedForm`)<br>• `"member-detail-<id>"` / `"pass-detail-<id>"` — Member & Active Pass Inspector |
| **Digital Forms (`SalonFormsView`)** | `SalonSplitInspector` (`surface="slate"`, `wide` for fill/view submission, `compact` for create/dispatch/QR) | • `"create-template"` — Custom Consultation Template Builder (`SalonPagedForm`)<br>• `"fill-form-<id>"` — Interactive Client Consultation & Digital Signature Capture (`FillFormModal`, `SalonPagedForm`)<br>• `"view-submission-<id>"` — Signed Consent & Allergy Dossier (`ViewSubmissionModal`)<br>• `"dispatch-wa-<id>"` — Send Form Link via WhatsApp (`DispatchWhatsAppModal`, `SalonPagedForm`)<br>• `"form-qr-<id>"` — Instant Chairside Scan QR Code (`FormQrModal`, `SalonQrSvg`) |

---

## Complete 8-tier platform drawer & floating sheet taxonomy

| Tier | Drawer / Sheet | Anchor Position & Width | Reference Rule File |
| :--- | :--- | :--- | :--- |
| **1** | **Far-Left Stage-1 & Stage-2 Utility Side Popovers** (`UtilitySidePanels.tsx`) | `fixed left-[60px] top-3` (`280px` Profile) / `bottom-3` (`272px` Stage-1 + `308px` Stage-2 Settings) | [settings-profile-and-pipo-ai.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/settings-profile-and-pipo-ai.md) |
| **2** | **Left-Anchored Full-Height Profile & Settings Sheets** (`UserProfileModal.tsx`) | `fixed left-3 right-3 lg:left-[60px] top-3 bottom-3 lg:w-[min(860px,calc(100vw-76px))] rounded-[24px]` | [settings-profile-and-pipo-ai.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/settings-profile-and-pipo-ai.md) |
| **3** | **Flush-Left Split-View Widget Gallery Sheet** (`EditWidgetsModal.tsx`) | `fixed lg:top-[56px] lg:left-[64px] lg:w-[min(640px,calc(100vw-80px))] lg:h-[min(548px,calc(100dvh-72px))] rounded-[24px]` | [dashboard-widgets-and-gallery.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/dashboard-widgets-and-gallery.md) |
| **4** | **Left Collapsible OS Features Drawer** (`FloatingNavRail.tsx`) | `w-[224px]` expanded ↔ `w-[56px]` collapsed (`220ms cubic-bezier(0.22,1,0.36,1)`) | [sidebars-and-navigation.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/sidebars-and-navigation.md) |
| **5** | **Left Workspace Adaptive Filter Drawer** (`SalonAdaptiveFilterDrawer`) | `252px` docked (`marginRight: 12`) / `264px` floating overlay (`left-0 top-[58px]`) / `84dvh` mobile bottom sheet | [filter-drawers.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/filter-drawers.md) |
| **6** | **Right Workspace Split Inspector & Sub-Feature Drawer** (`SalonSplitInspector`) | `288–396px` docked (`marginLeft: 12`) / `360px` floating overlay (`top-3 right-3`) / `86dvh` mobile bottom sheet | `inspector-drawers.md` (this file) |
| **7** | **Right Collapsible Pipo AI Copilot Drawer** (`PipoAIDrawer.tsx`) | `w-full sm:w-[348px] xl:w-[368px]` open ↔ `w-0` closed (`200ms cubic-bezier(0.22,1,0.36,1)`) | [settings-profile-and-pipo-ai.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/settings-profile-and-pipo-ai.md) |
| **8** | **Upper-Right Notification Center & Spotlight Search Popovers** (`NotificationDrawer.tsx`, `CommandSearchModal.tsx`) | `NotificationDrawer`: `fixed z-50 top-1 right-1 left-1 sm:left-auto sm:right-1.5 sm:w-[392px] max-h-[calc(100dvh-0.5rem)]`<br>`CommandSearchModal`: `TahoeAnchoredPopover` `width: 400, maxHeight: 520, zIndex: 265` | [notifications.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/notifications.md), [platform-shell-and-top-bar.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/platform-shell-and-top-bar.md) |

---

## Related guidelines

- [filter-drawers.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/filter-drawers.md)
- [forms-and-validation.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/forms-and-validation.md)
- [color-and-dark-mode.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/color-and-dark-mode.md)
- [motion-and-animations.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/motion-and-animations.md)
- [layout-and-spacing.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/layout-and-spacing.md)
