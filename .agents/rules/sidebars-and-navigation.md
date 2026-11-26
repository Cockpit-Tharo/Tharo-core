---
trigger: model_decision
description: Floating navigation rail (FloatingNavRail.tsx), TahoeShell.module.css styles, salonConfig.tsx navPages, active branch name and location in Features drawer header, multi-line wrapped module titles and sublabels, collapsed rail breakout tooltip pills, and zero static Active badge rules.
---

# Sidebars and Navigation

> **Section:** Controls & Navigation
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/components/layout/FloatingNavRail.tsx`, `web/src/components/layout/TahoeShell.module.css`, `web/src/config/verticals/salonConfig.tsx`, `web/src/components/salon/SalonHubView.tsx`

Collapsible floating Liquid Glass navigation rail (`FloatingNavRail`), Features Drawer Header active branch identity, multi-line wrapped navigation labels across all 12 Salon OS modules, collapsed rail hover pills, and static badge prohibitions.

---

## Best practices

- **Active Branch Identity in Features Drawer Header (`FloatingNavRail.tsx` lines 228–235 & 410–425):**
  - Display strictly the active branch name (`branchDisplayName = currentBranch?.name?.trim() || currentVertical.displayName`) as the primary `46px` header title, paired with the formatted location subtitle (`[currentBranch?.city, currentBranch?.state]` joined cleanly with `, ` or `currentBranch?.address`) below it.
  - Retain only the OS vertical badge icon (`activeOSMeta.icon`) and `<PanelLeftClose />` toggle (`data-testid="features-collapse-toggle"`) with zero extra pills, status dots, gradients, or negative tracking.
- **Canonical 12 Salon OS Modules (`salonConfig.tsx`):**
  - `Dashboard` (`Cockpit & Daily Pulse`), `Schedule` (`Stylists & Appointments`), `Clients` (`CRM & Treatment History`), `Service Menu` (`Treatments & Pricing`), `Staff & Shifts` (`Attendance & Commissions`), `Point of Sale (POS)` (`Checkout & Dynamic Pay`), `Invoices` (`GST Billing & Ledgers`), `Inventory` (`Products & Reorder Alerts`), `Expenses` (`Supplies & Operating Costs`), `Waitlist` (`Queue & Slot Openings`), `Loyalty & Packages` (`Points & Prepaid Credits`), `Digital Forms` (`Consultations & Consent`).
- **Multi-Line Wrapped Navigation Items:**
  - Inside the desktop expanded rail (`w-[224px]`), module labels (`text-[0.78125rem] leading-snug`) and sublabels (`text-[0.6875rem] leading-tight`) must wrap cleanly across multiple lines using `whitespace-normal break-words` with zero `truncate` or `...` clipping.
- **Zero Static `"Active"` Sidebar Badges:**
  - Never define static `badge: 'Active'` on navigation items in `salonConfig.tsx` (`Schedule`, etc.). Only live actionable numeric counts (if essential) may render with `tabular-nums`.

---

## Concrete implementation specifications

### 1. Desktop rail dimensions, glass surfaces & scroll mask (`FloatingNavRail.tsx`, `TahoeShell.module.css`)

- **Widths & Header Alignment:** Expanded `w-[224px]`; Collapsed `w-[56px]`; transition `width 220ms cubic-bezier(0.22, 1, 0.36, 1)`; top header `h-[46px] px-2.5 border-b border-slate-200/70 dark:border-white/8`.
- **Surfaces (`TahoeShell.module.css`):**
  - `.featuresRailLight`: `rgba(255, 255, 255, 0.86)` `blur(24px) saturate(160%)` `border-right: 1px solid rgba(15, 23, 42, 0.08)`
  - `.featuresRailDark`: `rgba(16, 16, 20, 0.88)` `blur(24px) saturate(160%)` `border-right: 1px solid rgba(255, 255, 255, 0.08)`
- **Scroll Edge Mask & Bottom Scroll Cue:** When navigation items overflow vertically, `.scrollEdgeMask` fades `10px` top / `14px` bottom, and a `"Scroll for more"` capsule pill appears above the bottom edge.
- **Collapsed Mode Breakout Hover Pill (`.floatingTooltipPillLight` / `.floatingTooltipPillDark`):**
  - Renders `position: absolute; left: calc(100% + 6px); transform: translateY(-50%); z-index: 80; border-radius: 9999px; padding: 5px 12px; font-size: 12px; font-weight: 500;` animated over `120ms ease-out`.
  - Hovering the collapsed OS badge swaps it cleanly with `<PanelLeftOpen />` (`"Toggle Sidebar"`).

### 2. Navigation item states

- **Active Item (`isActive`):** `bg-emerald-500/10 border-emerald-600/20 text-emerald-900 dark:bg-emerald-500/15 dark:border-emerald-400/25 dark:text-emerald-100 font-semibold` (icon `text-emerald-700 dark:text-emerald-400`).
- **Inactive Item:** `border-transparent hover:bg-slate-900/5 dark:hover:bg-white/6 text-slate-600 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-zinc-100`.
- **Mobile Navigation Drawer (`< 1024px`):** `fixed inset-y-2 left-2 w-[min(320px,calc(100vw-1rem))] bg-white/95 dark:bg-[#121216]/95 backdrop-blur-2xl rounded-2xl` over `bg-black/25` backdrop (`45px` left swipe-to-close gesture).

---

## Strict prohibitions

- Never use `truncate` or `line-clamp-1` on desktop expanded nav `page.label` or `page.sublabel`.
- Never re-introduce static `badge: 'Active'` in `salonConfig.tsx` or pulsing green dots beside branch names.
- Never place OS-level static headings above `currentBranch.name` when an active branch is selected.

---

## Related guidelines

- [design-principles.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/design-principles.md)
- [typography-and-copy.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/typography-and-copy.md)
- [tooltips-and-hover-pills.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/tooltips-and-hover-pills.md)
- [headers-and-kpi-widgets.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/headers-and-kpi-widgets.md)
