---
trigger: model_decision
description: Core Apple HIG and macOS 26 Tahoe design principles, calm monochrome visual philosophy, zero-noise prohibitions, OS-agnostic vertical architecture, and functional invariance contract across all Tharo OS verticals. Load for any UI/UX design, layout, refactor, or review task.
---

# Design Principles

> **Section:** Foundations
> **Platforms / Scope:** Universal Tharo OS Core (`developer_os`, `broker_os`, `dental`, `salon`, `wedding_os`, and future verticals)
> **Standards Base:** Apple Human Interface Guidelines (`apple-design`) & macOS 26 Tahoe / Golden Gate Optical System

Core architectural and visual principles governing how every Tharo OS vertical prioritizes operational content, maintains visual calm, enforces concentric geometry, isolates reusable core UI from vertical domain logic, and preserves 100% functional invariance.

---

## 1. Eight Apple HIG Principles & Architectural Pillars

1. **Eight Apple HIG Pillars:** Purpose, Agency, Responsibility, Familiarity, Flexibility, Simplicity, Craft, and Delight (*"don't mistake delight for decoration"*). Every rendered pixel must serve operational clarity; omit decorative pills, redundant counts, and noisy chrome.
2. **Two-Layer Material Discipline (Controls vs. Content):**
   - **Functional / Overlay Control Layer (Liquid Glass):** Stationary rails, collapsible navigation rails, upper platform bar, segmented tracks, optical search wells, unified floating/docked side drawers, portaled menus, confirmation popovers, and the Notification Center.
   - **Content Layer (Opaque / Semi-Opaque Neutrality):** Data tables, card grids, proportional calendars, KPI strips, and recessed form blocks inside drawers (`bg-white/82` light / `dark:bg-white/[0.06]`) use matte, glare-free surfaces with crisp `1px` hairlines so figures and statuses stay legible.
   - **Single Compositor Blur Rule:** Never stack a second `backdrop-filter` blur layer inside a blurred overlay or animated child thumb (strip inner blur on descendants per Chromium Backdrop Root rules).
3. **Concentricity & Uniform `12px` Spatial Rhythm:**
   - Align inner and outer corner radii via $$R_{\text{inner}} = \max(R_{\text{outer}} - P, 6\text{px})$$.
   - Maintain an invariant `12px` (`0.75rem`) macro gap between top action header, collapsible KPI strip, upper toolbar, center canvas, and docked left/right drawers—whether widgets are visible or collapsed.
4. **Universal Core vs. Pluggable Vertical Separation:**
   - Shared shell chrome, adaptive tri-pane solver, toolbar primitives, inspectors, paged forms, Liquid Glass materials, communication studio, Pipo AI v2, and settings shell are **100% domain-agnostic**.
   - Vertical-specific labels, `[Service/Item]` schemas, `[Staff/Agent]` roles, KPI metrics, Pipo tool registries, and sub-pages inject through a typed vertical configuration (`VerticalConfig`), never forked UI primitives.
5. **Visual Calm & Neutral Monochrome Deference:**
   - Daylight uses serene cool slate/paper neutrals (`#f8fafc`, `#f0f2f5`, `#ffffff`); **Neutral Obsidian Dark Mode** uses pure carbon/graphite neutrals (`#0a0a0c`, `#121216`, `#14161c`, `#16171d`, zero blue/navy/indigo washes on primary canvases).
6. **Progressive Disclosure & Zero-Scroll Forms:**
   - Surface primary attributes at rest; keep secondary filter facets collapsed (`#1` primary facet + `Sort` or `Atlas Grouping` open by default); compact constrained toolbars smoothly into overflow menus; pack multi-section drawer forms into zero-scroll paged steps (`PagedForm`) with automatic cross-page validation jump.
7. **Silent Copilot Architecture (Zero TTS):**
   - Pipo AI is strictly **Voice-In / Text-In -> Staged Silent UI/DB Mutation**. Never emit audio speech synthesis (TTS) or automated outbound voice playback inside staff workspaces.
8. **Accessibility & Fail-Closed Parity:**
   - Enforce WCAG AA (`4.5:1`) / AAA (`7:1` on glass) contrast floors, `tabular-nums`, multi-line wrapped copy, `>= 44×44px` coarse touch expansion (`.tahoe-touch-target`), `16px` mobile inputs to block iOS auto-zoom, scoped keyboard `:focus-visible` rings, layered `Escape` handling, and reduced-transparency / reduced-motion / mobile-fast-path fallbacks.

> **Current Code Note:** Existing frontend primitives carry legacy `Salon*` symbol names and CSS classes (e.g., `SalonToolbarPrimitives.tsx`, `SalonSplitInspector.tsx`, `.salon-tahoe-*`, `#salon-os-workspace`) across 13 operational views (`Dashboard`, `Schedule`, `Waitlist`, `Clients`, `Loyalty & Packages`, `Digital Forms`, `Service Menu`, `POS`, `Invoices`, `Expenses`, `Staff & Shifts`, `Payroll`, `Inventory`). When creating new vertical modules or refactoring core primitives, mirror these exact visual/geometric contracts under vertical-neutral component names while referencing `./rules-index.md` for canonical tokens.

---

## 2. Global Zero-Noise Prohibitions

1. **Zero Unapproved Decorative Badges or Static `"Active"` Pills:** Never add eyebrow pills beside module titles or static `"Active"` badges beside sidebar items. Only functionally dynamic counts (e.g., unread counts, active filter count badge) may render with `tabular-nums`.
2. **Zero Decorative Status Dots Beside Headers:** Never place pulsing or static green dots next to `[Branch/Location]` names, page titles, or table headers.
3. **Zero Promotional Gradients:** Never apply multi-stop decorative color gradients to headers, action buttons, KPI cards, or form panels.
4. **Zero `ALL CAPS` Wide-Tracked Subtitles:** Never use `uppercase tracking-[0.2em]+` on subtitles or form section headers (compact calendar weekday abbreviations use subtle `text-[10px] tracking-wider` only).
5. **Zero Trailing Periods or Ellipsis (`...`) on Micro-Copy:** Never end headings, search placeholders, or short labels with trailing periods or `...`.
6. **Zero Redundant Toolbar Record Count Badges or External `Clear` Buttons:** Inline pagination (`1–N of M < >`) replaces static record counts; filter reset (`Clear`) lives strictly inside the left filter drawer header.
7. **Zero Standalone Header `Today` Button or Quick `Dashboard` Pill:** Top action headers omit standalone `Today` buttons (`Today` lives inside the portaled `DatePicker` footer) and omit redundant return-to-dashboard chips on sub-modules.
8. **Zero Native Browser Dialogs or Pickers:** Never invoke `window.confirm()`, `window.alert()`, `window.prompt()`, native `<select>`, `<input type="date">`, or `<input type="time">` inside workspace modules.
9. **Zero Emojis in UI Chrome:** Standardize exclusively on crisp `lucide-react` strokes and platform SVG brand squircles.

---

## 3. Functional Invariance Contract

- **Zero Business Logic Regression:** UI refinements and multi-viewport adaptations must preserve 100% of API endpoints, tenant/branch headers (`x-tenant-id`, `x-branch-id`, `x-active-vertical`), calculation formulas, validation guards, RBAC checks (`RoleGuard`), and state persistence.
- **Synthetic Event Guard:** Always bind optional-argument creation handlers via explicit arrow wrappers (`onClick={() => handleOpenCreate()}`) rather than passing `onClick={handleOpenCreate}` directly so React's `SyntheticBaseEvent` is never mistaken for a record/pre-fill argument.
- **Strict Change Scoping:** Modify only requested components and layers without introducing unrequested layout drift.

---

## Related Guidelines

- [rules-index.md](./rules-index.md)
- [color-and-dark-mode.md](./color-and-dark-mode.md)
- [typography-and-copy.md](./typography-and-copy.md)
- [layout-and-spacing.md](./layout-and-spacing.md)
- [liquid-glass-and-materials.md](./liquid-glass-and-materials.md)
- [accessibility-and-fallbacks.md](./accessibility-and-fallbacks.md)
