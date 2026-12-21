---
trigger: always_on
description: Master Single Source of Truth (SSoT) routing index for the Priority 0 AI Execution Guardrails Constitution (00-ai-execution-guardrails.md) and all 39 Tharo OS rules covering UI/UX, Tahoe Liquid Glass, shell, drawers, Upper Bar, Pipo AI, Settings, telemetry, backend, DB, security, business logic, and integrations.
---

# Tharo OS — Master Rules Index & Blueprint (SSoT)

> **Authority:** `.agents/rules/` is the sole **Single Source of Truth** across all Tharo OS verticals (`developer_os`, `broker_os`, `dental`, `salon`, `wedding_os`).
> **OS-Agnostic Discipline:** Specifications use universal entities (`[Tenant/Workspace]`, `[Branch/Location]`, `[Staff/Agent]`, `[Client/Contact]`, `[Service/Item]`, `[Resource/Unit]`, `[Booking/Appointment]`, `[Transaction/Order]`, `[Consumable/Supply]`). Legacy identifiers and tech debt live strictly inside `> **Current Code Note:**` blocks.

---

## 1. Universal OS Terminology Abstraction

| Placeholder | Meaning Across Verticals | Vertical Examples |
|---|---|---|
| `[Tenant/Workspace]` | Isolated org (`tenantId`, `x-tenant-id`) | Brand, Clinic, Developer, Brokerage, Studio |
| `[Branch/Location]` | Physical outlet / site (`x-branch-id`) | Outlet, Clinic Branch, Tower/Site, Office, Venue |
| `[Staff/Agent]` | Provider, practitioner, or operator | Specialist, Doctor, Sales Engineer, Broker, Planner |
| `[Client/Contact]` | End customer (`Customer`) | Client/Member, Patient, Buyer, Lead, Household |
| `[Service/Item]` | Billable service, SKU, or unit | Service/SKU, Procedure, Floor Unit, Mandate, Package |
| `[Resource/Unit]` | Bookable chair, suite, unit, or room | Station/Room, Dental Chair, Unit Slot, Listing, Venue |
| `[Booking/Appointment]` | Time reservation (`SlotReservation`) | Booking, OPD/Consult, Site Visit, Showing, Event |
| `[Transaction/Order]` | Checkout, GST invoice, or payout | POS/Invoice, Claim/Bill, Demand/Receipt, Brokerage, Payout |
| `[Consumable/Supply]` | Service-depleted or retail inventory | Supply/Retail, Pharmacy, Material, Collateral, Logistics |

---

## 2. Priority 0 Constitution & Complete 39-File Master Rule Map

> **Priority 0 Mandatory Constitution:** Read and obey [00-ai-execution-guardrails.md](./00-ai-execution-guardrails.md) first on every task across every OS vertical before planning, auditing, or editing any code.

Load only the remaining rules matching your task—never duplicate specs across files.

### Group A — Priority 0 Constitution, Master Index & Baseline (3)

| File | Trigger | When to Load |
|---|---|---|
| [00-ai-execution-guardrails.md](./00-ai-execution-guardrails.md) | `always_on` (Priority 0) | Mandatory Constitution — zero hallucination, zero unauthorized deletions/edits, 3-zone isolation, Ask-First gate, 4-viewport & self-verification law |
| [rules-index.md](./rules-index.md) | `always_on` | SSoT index, glossary, tech stack, OS core/vertical split, 4-step replication guide |
| [ui-design-rules.md](./ui-design-rules.md) | `model_decision` | 4-file UI baseline, `Page->Sub-Page->Sub-Feature`, 5-vertical matrix, 10-point DoD |

### Group B — Design System, Visual Tokens & Motion (7)

| File | When to Load |
|---|---|
| [design-principles.md](./design-principles.md) | Apple HIG calm philosophy, zero-noise bans, functional invariance across any UI work |
| [color-and-dark-mode.md](./color-and-dark-mode.md) | Daylight & Obsidian Dark (`#0a0a0c`), zero blue cast, button matrix, status palettes |
| [typography-and-copy.md](./typography-and-copy.md) | Fixed `16px` root HTML, `Geist`/`DM_Sans`/`Plus_Jakarta_Sans`, `tabular-nums`, wrapping |
| [layout-and-spacing.md](./layout-and-spacing.md) | 4-viewport matrix (`390/768/1024/1440px`), `12px` rhythm, `useAdaptiveWorkspaceLayout` |
| [liquid-glass-and-materials.md](./liquid-glass-and-materials.md) | Optical Liquid Glass, Backdrop Root sibling layers, 2-axis feather masks, specular bevels |
| [motion-and-animations.md](./motion-and-animations.md) | `[0.22,1,0.36,1]` durations, springs, `240ms` slider, stationary hover, text shimmers |
| [accessibility-and-fallbacks.md](./accessibility-and-fallbacks.md) | `.tahoe-touch-target` (`28/44px`), `:focus-visible`, `16px` `<lg` inputs, keys, fallbacks |

### Group C — App Shell, Bars, Navigation & Notifications (4)

| File | When to Load |
|---|---|
| [platform-shell-and-top-bar.md](./platform-shell-and-top-bar.md) | 4-Zone Shell, `46px/54px+safe` Header, `62px` dock, Pull-to-Refresh, `/status`, banners |
| [sidebars-and-navigation.md](./sidebars-and-navigation.md) | `FloatingNavRail` (`224/56px`, mobile `320px`), Mint/Blue pills, 5-OS switcher |
| [headers-and-kpi-widgets.md](./headers-and-kpi-widgets.md) | Action headers, greeting rotator, Date Stepper (`Dashboard`/`Schedule`), `KpiStrip` |
| [notifications.md](./notifications.md) | `NotificationDrawer`, bell spring, feathered tray glass, `[×]` bridge, `<640px` swipe |

### Group D — Controls, Tables, Drawers, Forms & Pickers (14)

| File | When to Load |
|---|---|
| [toolbars.md](./toolbars.md) | Upper toolbars (`p-2 rounded-2xl`), `680px` compaction, mobile search wrap, pagination |
| [search-fields.md](./search-fields.md) | `.salon-tahoe-search-well`, neutral monochrome `:focus-within`, clear chip, `/` key |
| [segmented-controls.md](./segmented-controls.md) | `SalonSegmentedControl`, `240ms` `.salon-tahoe-thumb`, `40px` coarse track, `<Layers />` |
| [buttons-and-actions.md](./buttons-and-actions.md) | `h-8 rounded-xl` CTAs, `Filters<->[X]`, `<ListChecks />` actions, `RoleGuard` |
| [tooltips-and-hover-pills.md](./tooltips-and-hover-pills.md) | `TahoeDelegatedTooltips` (`55ms` trigger, `110ms` fade, `z-[320]`, auto full-text reveal) |
| [tables-and-lists.md](./tables-and-lists.md) | `hidden lg:block` tables + `<1024px` cards, `1px` hairlines, `@container` cell merge |
| [cards-and-grids.md](./cards-and-grids.md) | `@container` grids (`1-4` cols), `.salon-tahoe-grid-card`, `SemanticAtlas` (`CAP=120`) |
| [pagination-and-steppers.md](./pagination-and-steppers.md) | `useDynamicPageSize` (`4-28`), `ListPagination` Page Jump, `PagedForm`, Stack Deck |
| [filter-drawers.md](./filter-drawers.md) | `AdaptiveFilterDrawer` (`252px` docked / `264px` overlay / `z-[120]` `<1024px` sheet), FY |
| [inspector-drawers.md](./inspector-drawers.md) | `SplitInspector` (`32/34/36vw`), `void surface` glass, `z-[120]` sheet, z-index map |
| [add-edit-view-drawers.md](./add-edit-view-drawers.md) | Add/Edit/View/Wizard contracts, `clearFields+null`, `key={_id}`, inline scanner |
| [forms-and-validation.md](./forms-and-validation.md) | Height-budgeted `PagedForm`, 2-col baseline alignment, `ValidationPopover` (`z-[9999]`) |
| [pickers-and-selects.md](./pickers-and-selects.md) | Portaled `Select`, `DatePicker`, 3-col `TimePicker` (`Enter`), iOS `visualViewport` |
| [popovers-and-confirmations.md](./popovers-and-confirmations.md) | `TahoeAnchoredPopover` (`z-[270]`), `Confirm` (`z-[280]`), `NoticeToast` (`z-[130]`) |

### Group E — Domain UI, Upper Bar, Pipo AI, Settings & Telemetry (7)

| File | When to Load |
|---|---|
| [dashboard-widgets-and-gallery.md](./dashboard-widgets-and-gallery.md) | Hero Cluster, `@container widgetgrid` (`sm/md/lg/xl`), Smart Stacks, `EditWidgetsModal` |
| [calendar-and-schedule.md](./calendar-and-schedule.md) | Day/Week/Month/Table+Cards, 15m snap, multi-item cart->POS, holiday hatch, `/book` |
| [pos-and-billing.md](./pos-and-billing.md) | Split POS (`lg:`), tax/HSN propagation, gift cards, 4/5-way split pay, Z-Report, `/pay` |
| [upper-bar-communication-suite.md](./upper-bar-communication-suite.md) | SSE bus, WhatsApp Chats (`BSUID`), Broadcast, Templates (`4::`), Automation, Connectors |
| [pipo-ai-drawer-and-system.md](./pipo-ai-drawer-and-system.md) | Pipo v2 silent DAGs (`T0/T1/T2` timers vs `T3` lock), `Alt+V`, LIFO rollback, 30d undo |
| [settings-profile-and-governance.md](./settings-profile-and-governance.md) | `UtilityRail`, `UtilitySidePanels`, `UserProfileModal` (`860/940px`), `[Coming Soon]`, 2FA |
| [telemetry-and-analytics.md](./telemetry-and-analytics.md) | Widget heartbeats, `VerticalReportModal` + PDF wrap, `PageFrictionDetector`, HQ health |

### Group F — Backend, Data, Security, Business Math & Integrations (5)

| File | When to Load |
|---|---|
| [backend-architecture-and-api.md](./backend-architecture-and-api.md) | Middleware (`enforcePlatformRuntimeStatus`), 13 limiters, Zod/ReDoS, `Ref:TH-XXXX`, R2 |
| [database-schema-and-multitenancy.md](./database-schema-and-multitenancy.md) | `tenantQueryPlugin`, `partialFilterExpression` unique indexes, Pool->Silo, 18 TTLs, ACID |
| [security-auth-and-rbac.md](./security-auth-and-rbac.md) | JWT + reuse defense, HQ isolation, 2FA/Vault, `RoleGuard`, JIT PII mask, SSRF/HMAC/CSV |
| [business-logic-and-calculation-engine.md](./business-logic-and-calculation-engine.md) | GST splits, pro-rata discounts, Z-Report, COGS vs CapEx, FEFO/FIFO, commissions/loyalty |
| [integrations-webhooks-and-ai-backend.md](./integrations-webhooks-and-ai-backend.md) | Meta Cloud v22 & CoEx, 24h Interceptor, BullMQ, Leaky Bucket, 6 gateways, Pipo engine |

---

## 3. Tech Stack & Monorepo Layout

* **Frontend (`web/`):** Next.js `16.4.6` (App Router + Turbopack, `/api/*` -> `:5000`), React 19, TypeScript, Tailwind v4, Framer Motion `^14.14.0` (`<MotionConfig reducedMotion="user">`), `lucide-react`, Recharts, `Geist`/`Geist_Mono`/`DM_Sans`/`Plus_Jakarta_Sans`.
* **Backend (`kernel-os/`):** Node.js, Express `4.21`, TypeScript, MongoDB/Mongoose `8.9`, Redis (`ioredis`/`bullmq`), Cloudflare R2, Sentry, Gemini 3.1 Flash-Lite, Groq Whisper + Soniox STT.

```text
Tharo-core/
├── .agents/rules/          # 40-file SSoT (Priority 0 constitution + rules-index.md + 38 rule files)
├── kernel-os/src/
│   ├── server.ts           # Bootstrap, 13 limiters, runtime status & routes
│   ├── core/               # Auth, HQ, security, messaging, pipo, queue, webhook, media, vertical routers
│   ├── connectors/         # 6 payment gateways, Calendar, PDF, Meta Ads, Review Shield, Telephony
│   ├── adapters/           # IVerticalAdapter (salon, dental, real-estate, wedding, general)
│   └── models/             # Schemas scoped via tenantQueryPlugin
└── web/src/
    ├── app/                # /, /login, /accept-invite, /onboarding, /hq, /status, /book/[slug], /forms/fill, /pay/*
    ├── components/         # layout/, notifications/, upper-bar modules, pipo/, profile/, widgets/, <vertical>/
    ├── config/verticals/   # index.ts & <vertical>Config.tsx
    ├── context/, hooks/, lib/
```

---

## 4. Reusable OS Core vs. Vertical Swap Layer

| Layer | Reusable OS Core (Copy 1:1) | Vertical Swap Layer (Replace per OS) |
|---|---|---|
| **Shell & Nav** | `UtilityRail`, `FloatingNavRail`, `Header`, `CommandSearchModal`, `NotificationDrawer`, `MobileProfileView`, `PlatformStatusBanner` | `config/verticals/<os>Config.tsx`, `verticalHostConfig.ts` |
| **Drawers & UI** | `useAdaptiveWorkspaceLayout`, `SplitInspector`, `AdaptiveFilterDrawer`, `PagedForm`, `Select`/`DatePicker`/`TimePicker`, `SemanticAtlas` | Filter sections, form blocks, `domainGroup` & status maps |
| **Dashboard** | `DashboardWidgetGrid`, `WidgetWrapper`, `WidgetStackDeck`, `EditWidgetsModal`, `StackPickerModal`, `useDashboardWidgets` | Hero cards, Bento widgets, `/api/<os>/widgets-telemetry` |
| **Upper Bar** | `ChatsView`, `CustomerDrawer`, `BroadcastView`, `TemplatesView`, `AutomationView`, `ConnectorsView`, `ContactsView`, `SuggestionsView` | `verticalWhatsAppPresets.ts`, starter flows, `pageGuidanceCatalog.ts` |
| **Pipo AI** | `PipoAIDrawer`, `PipoActionPreviewCard`, `usePipoVoiceRecorder`, `orchestrator.ts`, `PipoStagedAction`, `PipoAuditLog` | `<os>DomainRouter.ts`, entity resolver, handbook, `T0–T3` tools |
| **Settings & Auth** | `UserProfileModal`, `settingsCatalog`, `TotpTwoFactorPanel`, `RoleGuard`, `enforceTenantScope`, `tenantQueryPlugin`, `secretCrypto` | Vertical `GovernancePolicy` panels + `[Coming Soon]` badges |
| **Backend & Portals** | `authRouter`, `hqRouter`, `customerRouter`, `campaignRouter`, `workflowRouter`, `paymentsRouter`, `webhookRouter`, `r2StorageService`, `dispatchEngine` | `core/<os>/*`, `models/<os>/*`, `adapters/<os>/*`, `/book`, `/forms/fill`, `/pay` |

---

## 5. Minimal 4-Step New Vertical Replication Checklist

1. **Register Host & Config:** Add vertical key in `verticalHostConfig.ts`, define `terminology`, `navPages`, `navGroups`, `defaultBranches`, `defaultRoles`, and `seeder` in `config/verticals/<os>Config.tsx`, and register in `config/verticals/index.ts`.
2. **Adopt Shell & Shared Primitives:** Mount inside `#<os>-os-workspace` using `useAdaptiveWorkspaceLayout`, `12px` spacing, shared Toolbar (`p-2 rounded-2xl`), `AdaptiveFilterDrawer`, `SplitInspector` (unified Liquid Glass `void surface`), `PagedForm`, and `<ListChecks />` actions.
3. **Wire Backend Namespace:** Create Mongoose models in `kernel-os/src/models/<os>/` (attach `.plugin(tenantQueryPlugin)` and `partialFilterExpression` unique indexes), mount routes behind `[enforcePlatformRuntimeStatus, requireAuth, enforceTenantScope, rejectViewerMutations, branchGuard]`, and register `IVerticalAdapter`.
4. **Extend Pipo & Upper Bar:** Register handbook + `T0–T3` tools in `core/pipo/v2/` (Zero-TTS + `0`-credit rejection safety), add presets in `verticalWhatsAppPresets.ts` & `AutomationTypes.ts`, and populate `pageGuidanceCatalog.ts`.
