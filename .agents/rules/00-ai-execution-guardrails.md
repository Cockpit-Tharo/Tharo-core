---
trigger: always_on
description: Priority 0 AI Execution Guardrails Constitution — hard Multi-OS zone isolation, Read & Fork (never refactor) law, zero unauthorized deletions, and mandatory verify:zone gate.
---

# 00 — AI Execution Guardrails, Anti-Hallucination & 3-Zone Isolation Constitution

> **PRIORITY:** Highest-priority rule file in `rules/`. Applies automatically to **every OS vertical** in `tharo-core`. Read and obey before planning, auditing, or editing any code.

---

## 1. Zero Hallucination & Ground-Truth Verification
- **Inspect Before Acting:** Never assume a file, route, prop, schema field, CSS token, or component exists until you have directly opened and verified it in the codebase.
- **No Fabricated Implementations:** Never leave placeholder stubs, fake/mocked data, silent `no-op` handlers, or hardcoded values pretending to be connected backend logic. If a backend endpoint or dependency is missing, explicitly report it and ask before mocking.
- **Zero Cross-OS Domain Leakage:** All design, layout, backend, and security rules in `rules/` are **universal and domain-agnostic**. Never copy or leak terminology, entity names, routes, or business logic from one OS vertical (e.g., Salon OS) into another OS vertical (e.g., Wedding OS, Real Estate OS, etc.).

---

## 2. Zero Unauthorized Deletions, Hiding or Functional Alterations
- **Preserve All Existing Functionality:** During any UI/UX, styling, layout, or refactoring pass, **NEVER delete, hide, comment out, disable, or silently alter** any existing button, icon, tab, view mode, drawer control, input field, API contract, or working business logic.
- **No Silent Displacements:** Never move a visible button into a hidden overflow menu, collapse a view mode, or relocate toolbar controls into a filter drawer without explicit user approval.

---

## 3. Hard Multi-OS Zone Isolation — "Read & Fork, Never Refactor"
1. **`salon` & `salon_shell` in `os-zones.json` (HARD FROZEN — READ-ONLY INSPIRATION ONLY):**
   - During any non-Salon task (`wedding`, `clinic`, `real_estate`, etc.), ALL files listed in `salon` and `salon_shell` inside `os-zones.json` are **100% READ-ONLY**. Never edit, refactor, reformat, or commit changes to any file in `salon`, `salon_shell`, or `frozen_rules` without explicit human authorization (`UNLOCK_ZONES`).
   - Treat `salon` and `salon_shell` strictly as a **read-only UI/UX & engineering reference**: open and study them for inspiration, never touch them in code.
2. **Forbidden Cross-OS Branching ("Read & Fork, Never Refactor"):**
   - **FORBIDDEN:** Adding `if (activeVertical === 'wedding_os')` (or `'clinic'`, `'real_estate'`, etc.) branches inside Salon's live runtime shell (`page.tsx`, `Header.tsx`, `FloatingNavRail.tsx`, `UtilitySidePanels.tsx`, `MobileProfileView.tsx`, `UserProfileModal.tsx`, `EditWidgetsModal.tsx`, `useNotificationManager.ts`, `PipoAIDrawer.tsx`), or generalizing/mutating `Salon*` shared primitives (`SalonSelect.tsx`, `SalonPagedForm.tsx`, `SalonSplitInspector.tsx`) for another OS.
   - **REQUIRED:** Copy and adapt the visual pattern, styling, and UX mechanics into the active vertical's **own isolated directory** (`web/src/components/weds/**` for Wedding OS, etc.), keeping 100% of Salon OS untouched.
3. **Active Vertical Sandbox:** Keep all domain logic, routes, models, styles, and vertical shell components strictly inside the active vertical's zone defined in `os-zones.json`.
4. **Mandatory `verify:zone` Gate:** Before declaring any task complete, execute `ACTIVE_OS=<os> npm run verify:zone` from the repository root and confirm **exit code `0`**.

---

## 4. Mandatory "Ask First" Gate (Before Big Changes)
**STOP and ask for explicit user approval BEFORE executing any of the following:**
1. Deleting, hiding, or displacing any existing button, feature, tab, or view mode.
2. Making major architectural refactors, changing database schemas/field names, or altering existing API contracts/URLs.
3. Changing core business workflows, permission defaults (RBAC), or multi-tenant scoping rules.
4. Adding heavy new dependencies or replacing core UI primitives.
5. Running `git push`, force-pushing, or rewriting shared git history (default is **local commit only** until cleared).

*If you see an optional UX improvement (like moving or removing a button), keep the existing control intact and list your suggestion at the end under **`Suggestions Awaiting User Approval`**.*

---

## 5. Non-Negotiable UI/UX, Layout & Visual Integrity Standards
Every screen, bar, card, table, modal, and drawer MUST satisfy all of the following before a task is marked complete:
- **Zero Overlaps:** Zero overlapping pills, toolbars, headers, badges, popovers, sticky footers, or z-index collisions with drawers or floating mobile docks.
- **Zero Unintended Overflows:** Enforce proper `@container` boundaries, `min-w-0`, clean truncation/wrapping, horizontal scroll *only* on dense data tables where intended, and safe-area bottom clearance above floating docks.
- **Concentric Geometry & Shadows:** Zero pointed, clipped, or irregular corners (`overflow-hidden` + concentric `rounded-*` matching `rules/`), crisp hairline borders, proper Light & Dark Mode shadows, and opaque Dark Mode card/drawer surfaces (zero background bleed-through).
- **Interactive Clarity & 60fps Smoothness:** Proper hover, focus-visible, selected, and active highlights across List, Grid, Atlas views, Status Bentos, and Dynamic Pagination. Zero heavy blur or unmemoized re-render lag on scrolling lists/grids.
- **Strict 4-Viewport Verification:** Every change must be clean and usable across:
  1. **Mobile (`360px–430px`)** — `>= 44px` touch targets, floating dock clearance, WebView safe.
  2. **iPad / Tablet (`768px–1024px`)** — Balanced split/2-column layouts, clean slide-over drawers.
  3. **Hybrid Laptop (`1024px–1366px`, e.g., `1280px` with sidebar/drawer open)** — Zero toolbar squish, touch + pointer ergonomics.
  4. **Full-Screen Desktop (`1440px–1920px+`)** — Clean alignment, docked drawers, balanced density.

---

## 6. Mandatory Iterative Self-Verification Loop (Before Reporting "Done")
Never finish on the first draft. Before declaring any task complete, loop and verify:
1. **Diff & Restoration Check:** Run `git diff` AND `ACTIVE_OS=<os> npm run verify:zone` to confirm zero unintended deletions, zero hidden buttons, and zero cross-vertical file leaks.
2. **Wiring & Math Check:** Verify every touched button, Filter Drawer, Dynamic Pagination control, Add/Edit/View drawer, and KPI/statistic formula is wired end-to-end with zero `NaN`, broken states, or stale caches.
3. **Build & Test Gate:** Pass TypeScript typecheck (`tsc --noEmit`), full frontend + backend builds, and all relevant automated test suites.
4. **Honest Reporting:** If anything could not be tested (e.g., live browser check or production credentials), state it plainly—never claim an unrun check passed.

---

## 7. Locked Event Planner / Wedding OS Standards (Permanent)
Apply automatically on every Event Planner / Wedding OS task:
1. **Guest Geography UI Standard:** Display strictly **`Native` · `Domestic` · `NRI`** in all user-facing UI, filters, exports, and copy (never `Local` or `Outstation`; preserve internal MongoDB enum values `'local' | 'outstation' | 'nri'` intact).
2. **Filter Drawer Ergonomics:** Filter drawers default **CLOSED**; primary filter sections + **Sort By** start **OPEN** (`useState(true)`), keeping only rare secondary sections collapsed. **`Sort By` changes MUST NEVER increment the active `Filters` count badge.**
3. **Production Demo Isolation:** Demo wedding seeding, resetting, and demo contact seeding MUST always be gated by `isWeddingDemoModeAvailable()` (never run on production OTP login or `/contacts`). Demo auto-upgrades MUST use an explicit `demoSeedVersion` stamp — never live-count or timestamp heuristics that could wipe tester edits.
4. **Zero AI Slop & 2-Layer Parity:** List and Grid/Mobile cards must display identical front-layer fields; secondary metadata and invite codes live in the View Inspector. Strictly ban `Sparkles`, `Wand2`, `Bot`, `Stars`, raw decorative emojis, neon gradients, and pulsing dots.
