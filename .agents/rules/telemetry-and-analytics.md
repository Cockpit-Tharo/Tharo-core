---
trigger: model_decision
description: Widget telemetry heartbeats (useDashboardWidgets 30s visible-tab poll & DOM event sync), VerticalReportModal Recharts charts (AreaChart + BarChart w/ isAnimationActive=false) & pdfReportExporter multi-line wrapping, contextual PageFrictionDetector & NextStepPopup (15m/2h cooldowns, 372px champagne glass), and platform health / HQ Ops polling.
---

# Telemetry and Analytics

> **Section:** Telemetry, Reporting & Contextual Guidance
> **Platforms / Scope:** Universal Tharo OS Core (`useDashboardWidgets.ts`, `reports/{VerticalReportModal,pdfReportExporter}`, `suggestions/{usePageFrictionDetector,pageGuidanceCatalog,NextStepPopup}`, `usePlatformStatus.ts`, HQ ops panels)

Dashboard widget telemetry lifecycles, comparative PDF & Recharts period reporting, contextual friction detection and `NextStepPopup` guidance, and platform/HQ runtime health polling.

---

## 1. Dashboard Widget Telemetry (`useDashboardWidgets.ts`)

- **Storage & Single-Owner Hook Rule:** Persists per-vertical widget layouts under `localStorage` (`tharo_widgets_v7_salon` or `tharo_widgets_v3_${vertical}`) and syncs cross-component updates via `'tharo:widgets-updated'`. Mount `useDashboardWidgets` strictly once per active dashboard tree (never duplicate telemetry hooks in root `page.tsx`).
- **Telemetry Sync Contract:**
  - Fetches `GET /api/<vertical>/widgets-telemetry?timeScope=...&branchId=...` (or shared `POST /api/widgets/telemetry`) on initialization, `timeScope`/`branchId` change, `30,000ms` heartbeat timer (paused whenever `document.hidden === true`), and domain update DOM events (`<vertical>-data-updated`, `<vertical>-inventory-updated`, `tharo:branch_changed`).
  - Zero-hallucination rule: render explicit zero/empty states when `data` is missing instead of inventing placeholder KPI numbers; gate any synthetic demo arrays strictly behind demo tenant slug (`tharo-demo`).

---

## 2. Period Reports Modal & PDF Export (`VerticalReportModal.tsx`, `pdfReportExporter.ts`)

- **Pluggable Vertical Modal (`endpointPath`):** Accepts configurable `endpointPath` (`/api/<vertical>/reports/summary`), `initialScope` (`week | month | quarter | year`), `anchorDate`, and `branchId`; uses dynamic vertical headings cleanly with **zero hardcoded `"Salon"` fallback titles** inside shared modals.
- **Recharts Micro & Modal Visualizations:**
  - Supports `'area'` (`<AreaChart>` w/ translucent gradient fill), `'bar'` (`<BarChart>`), and `'horizontal_bar'`. Always disable entry animation (**`isAnimationActive={false}`**) inside modal/export charts so synchronous PDF snapshot capture never renders blank half-drawn SVGs.
  - Format currency ticks concisely (`>= 1L` -> `₹X.XL`, `>= 1k` -> `₹Xk`), honoring Light/Dark grid & tooltip tokens (`#ffffff` / `#14151a`).
- **Multi-Line PDF Exporter (`pdfReportExporter.ts`):** Always wrap table cells and section subtitles with **`doc.splitTextToSize(text, maxWidth)`** and dynamically compute row heights instead of hard-slicing strings at 32 characters.

---

## 3. Contextual Friction Detector & `NextStepPopup` (`components/suggestions/*`)

- **`usePageFrictionDetector.ts` & `pageGuidanceCatalog.ts` (`32` Guides Across Core + 5 Verticals):**
  - Resolves canonical page keys `<vertical>:<subTab>` (covering vertical sub-tabs incl. `clients`, `staff`, `loyalty`, `expenses`, `payroll`, `inventory`, etc.) and `'core:<tab>'` (`automation | templates | broadcast | connectors`).
  - **Four Friction Detectors:**
    1. `error_friction`: `>= 2` errors on the same page within **`60,000ms`** (`ERROR_CLUSTER_WINDOW_MS`).
    2. `tab_bouncing`: `>= 4` tab hops across `<= 3` distinct pages within **`25,000ms`**.
    3. `empty_prerequisite`: **`12,000ms`** on a page whose prerequisite metric is empty (`0` channels in Chats, `0` approved templates in Broadcast, etc.).
    4. `idle_on_task_page`: **`60,000ms`** idle on an eligible task sub-page without mutations.
  - **Anti-Nag Cooldowns:** `15 minutes` global cooldown (`AUTO_GUIDE_GLOBAL_COOLDOWN_MS`) between auto nudges across the entire app, plus `2 hours` per exact page (`AUTO_GUIDE_PER_PAGE_COOLDOWN_MS`), plus 1h user Snooze and per-page Mute.
  - Stable IDs & Engine Caching: Omit volatile record counts from suggestion IDs so dismissals persist cleanly, key `telemetryCache` by `userId`, and wrap `useSuggestionsEngine` return object in `useMemo`.
- **`NextStepPopup.tsx` (Warm Champagne Glass Card, `w-[372px]`):**
  - Styled in tactile warm champagne Liquid Glass (`blur(28px)`) with a `44×44px` stationary close bridge.
  - **Smart Collision Yielding:** Automatically offsets left (`lg:right-[436px] xl:right-[440px]`) whenever Pipo AI or a right Split Inspector is open on desktop; positions at **`bottom-24`** on `< 768px` to clear the `62px` mobile bottom dock.

---

## 4. Platform Health & HQ Telemetry (`usePlatformStatus.ts`, `hqRouter.ts`)

- **`usePlatformStatus`:** Polls `GET /api/platform/status` every `60,000ms` while `document.visibilityState === 'visible'` with `{ allowDevDemoToken: false }`, driving `PlatformStatusBanner` / `PlatformMaintenanceScreen` cleanly without extra auth overhead.
- **HQ Control Plane Telemetry (`/api/hq/ops/*`):** Surfaces aggregated DB/Redis/BullMQ queue depth, DLQ inspection/replay controls, and single-flight maintenance job triggers (`45s` Redis lock returning `409` if concurrent).

---

## Related Guidelines

- [dashboard-widgets-and-gallery.md](./dashboard-widgets-and-gallery.md)
- [headers-and-kpi-widgets.md](./headers-and-kpi-widgets.md)
- [upper-bar-communication-suite.md](./upper-bar-communication-suite.md)
- [backend-architecture-and-api.md](./backend-architecture-and-api.md)
