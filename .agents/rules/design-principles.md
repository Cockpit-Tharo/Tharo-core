---
trigger: model_decision
description: Core Apple HIG and macOS 26 Tahoe design principles, calm visual philosophy, zero-noise prohibitions, and functional invariance contract across all Tharo OS verticals. Load for any UI/UX design, layout, refactor, or review task.
---

# Design Principles

> **Section:** Foundations
> **Platforms / Scope:** All Tharo OS Verticals (Canonical Reference: Salon OS — macOS 26 Tahoe & Apple HIG Standard)
> **Canonical Source Files:** `web/src/components/salon/SalonHubView.tsx`, `web/src/components/salon/shared/SalonToolbarPrimitives.tsx`, `web/src/components/salon/shared/SalonSplitInspector.tsx`, `web/src/config/verticals/salonConfig.tsx`

Core architectural and visual principles governing how every Tharo OS vertical prioritizes content, maintains visual calm, enforces concentric geometry, and preserves 100% functional invariance.

---

## Best practices

- **Eight Apple HIG Principles (`apple-design`):** Purpose, Agency, Responsibility, Familiarity, Flexibility, Simplicity, Craft, and Delight ("don't mistake delight for decoration"). Every visual element must earn its place on screen; remove redundant metadata badges, bottom pagination strips, and decorative clutter.
- **Hierarchy (Two-Layer Material Discipline):** Establish an unmistakable boundary between the **Functional / Overlay Control Layer** (floating Liquid Glass navigation rails, unified toolbars, portaled menus, confirmation popovers, Notification Center) and the **Content Layer** (data tables, grid cards, proportional schedule matrices, and matte operational drawers).
- **Harmony & Concentricity:** Align inner and outer corner radii concentrically across nested containers ($R_{\text{inner}} = \max(R_{\text{outer}} - P, 6\text{px})$). Maintain uniform `12px` (`0.75rem`) macro spacing between workspace regions and `8px` (`0.5rem`) internal padding inside upper toolbars.
- **Consistency Across Verticals & All 12 Salon OS Modules:** Enforce identical component primitives, toolbar control ordering, progressive compaction, filter disclosure rules, operational `surface="slate"` right inspector drawers, segmented slider physics, and `.salon-tahoe-search-well` optical search fields across every module (`Dashboard`, `Schedule`, `Clients`, `Service Menu`, `Staff & Shifts`, `Point of Sale`, `Invoices`, `Inventory`, `Expenses`, `Waitlist`, `Loyalty & Packages`, `Digital Forms`).
- **Visual Calm & Deference:** Calm monochrome slate/obsidian canvases (`white` / `#eef1f6` light, `#121216` / `#14161c` dark), generous whitespace, and crisp `1px` hairlines let operational telemetry command full focus.
- **Progressive Disclosure:** Surface essential scannable fields at rest; keep secondary filter sections collapsed by default (`#1` + `Sort` open in Filter Drawers); fold constrained toolbar controls smoothly (`CompactSegmentedLayersButton` and `SalonToolbarOverflowMenu`); and split complex drawer forms into height-budgeted `SalonPagedForm` steps.
- **Accessibility as a Structural Constraint:** Enforce WCAG AA (`4.5:1`) / AAA (`7:1` on glass) contrast floors, `tabular-nums`, zero-ellipsis multi-line wrapping on operational data, `28×28pt` desktop / `44×44pt` touch targets, `/` and `Escape` keyboard choreography, and `@supports` / `@media` fallbacks.

---

## Global zero-noise prohibitions

1. **Zero Unapproved Pills or Decorative Badges:** Do not add decorative eyebrow labels, status tags, or static count chips unless functionally essential (e.g., active filter count on `SalonFiltersToggleButton`).
2. **Zero Decorative Green Status Dots:** Never add pulsing or static green dots next to module titles, branch names, or table headers.
3. **Zero Static `"Active"` Sidebar Badges:** Never render static `"Active"` badges beside navigation items in `salonConfig.tsx` or `FloatingNavRail.tsx`.
4. **Zero Multi-Stop Promotional Gradients:** Never apply multi-stop decorative color gradients to headers, buttons, KPI cards, or drawers.
5. **Zero `ALL CAPS` Wide-Tracked Section Subtitles:** Never use `uppercase tracking-[0.2em]+` on subtitles or labels (`calendar` weekday headers in compact pickers use subtle `text-[10px] tracking-wider` only).
6. **Zero Trailing Periods on Titles & Micro-Copy:** Never end headings, search placeholders (`cleanPlaceholder = placeholder.replace(/\.{2,}$/, '').trim()`), or short labels with trailing periods or `...`.
7. **Zero Redundant Toolbar Record Count Badges or External `Clear` Buttons:** Inline pagination (`1–N of M < >`) replaces static record count chips; filter `Clear` lives inside `SalonAdaptiveFilterDrawer`.
8. **Zero Standalone Header `Today` Button or Quick `Dashboard` Pill:** Top action headers omit standalone `Today` buttons (jump to Today inside `SalonDatePicker`) and omit redundant `Dashboard` return buttons.
9. **Zero Native Browser Dialogs or Pickers:** Never use `window.confirm()`, `window.alert()`, `window.prompt()`, native `<select>`, `<input type="date">`, or `<input type="time">`.

---

## Functional invariance contract

- **Zero Business Logic Regression:** Preserve 100% of API endpoints, payloads, database filters (`normalizeSalonBranchId`, `x-branch-id`), calculation formulas (commission splits, GST math, stock deltas), validation logic, and state persistence during UI refinements.
- **Synthetic Event Guard on Action Triggers:** Always bind optional-argument creation handlers via explicit arrow wrappers (`onClick={() => handleOpenBooking()}`) rather than passing `onClick={handleOpenBooking}` directly so React's `SyntheticBaseEvent` never enters state.
- **Strict Change Scoping:** Modify only requested components and surfaces unless explicitly approved.

---

## Related guidelines

- [color-and-dark-mode.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/color-and-dark-mode.md)
- [typography-and-copy.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/typography-and-copy.md)
- [layout-and-spacing.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/layout-and-spacing.md)
- [liquid-glass-and-materials.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/liquid-glass-and-materials.md)
- [accessibility-and-fallbacks.md](file:///Users/ronakrathod/Desktop/Tharo%20/Tharo-core/.agents/rules/accessibility-and-fallbacks.md)
