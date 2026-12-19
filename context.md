# THARO OS — MASTER PROJECT CONTEXT
## Single Source of Truth for Antigravity AI Agents (Pro Plan Account Reference)

This document provides the workspace overview for **Tharo OS** (`tharo.tech`). **For the complete 39-file Single Source of Truth (SSoT) platform, UI/UX, backend, security, and OS Replication Blueprint, see [`.agents/rules/rules-index.md`](./.agents/rules/rules-index.md).**

---

## 1. Executive Summary & Core Identity

* **Product Name:** Tharo OS (`tharo.tech`)
* **Mission:** Enterprise-grade multi-tenant WhatsApp CRM, messaging engine, and vertical operating system for high-touch, appointment-driven service industries.
* **Active Operating Systems / Verticals:**
  1. **Clinic OS / Dental Practice ERP** (`dental` / `clinic.tharo.tech`): Full-arch FDI Odontogram, clinical charting, chair scheduling, recall automation, lab case tracking, medical alerts.
  2. **Salon & Spa OS** (`salon` / `salon.tharo.tech`): Stylist station management, chair availability, daily receipts, service packages, 30-day grooming recall.
  3. **Real Estate Developer OS** (`developer_os` / `realty.tharo.tech`): Complete 12-tab Sell.do-grade ERP/CRM — Master Projects & Feasibility, Unit Stacking Grid with Atomic Hold Locks & Cost Sheets, Inquiries & EOI, Site Visits, Bookings & Allotments, Civil Milestones & Snags, CP Network, Land & FSI (Sec 79A Redevelopment), Launch Ads, RERA 70/30 Deal Room, Pipo AI Engine, and Public Micro-Listings (`/p/[...slug]`).
  4. **Real Estate Broker OS** (`broker_os` / `broker.tharo.tech`): Buyer requirements, mandate properties, co-broker network, commissions.
  5. **Event Planner / Wedding OS** (`wedding_os` / `wedding.tharo.tech`): Ceremonies, household RSVPs, room & key allocations, logistics pickups & vehicles, vendor checklists, and memory archive.
* **The Killer USP — Pipo AI:**
  * Embedded, silent in-app voice copilot for staff.
  * Staff taps the microphone button in the web app, speaks naturally (Hindi, English, or Hinglish), and Pipo AI parses domain intent (<200ms) into structured JSON.
  * Automatically populates CRM fields, holds calendar slots, and stages WhatsApp dispatches without typing.
  * **Strict Architecture Rule on Pipo AI:** Pipo is strictly **Voice-In -> Silent UI/DB Mutation**. It **DOES NOT TALK (Zero TTS / No ElevenLabs cost)** and **DOES NOT DIAL CUSTOMERS**. External phone calling is decoupled into a separate telephony engine (Exotel / Twilio / Retell).

---

## 2. Monorepo Structure & Port Mapping

```
Tharo/
├── context.md                      # Workspace Master Context (This file)
├── Tharo-core/
│   ├── context.md                  # Repo Overview & Context Index Pointer (This file)
│   ├── .agents/rules/              # Canonical 39-file Single Source of Truth (rules-index.md)
│   ├── DEPLOYMENT_CHANGELOG.md     # Mandatory Who/When/What/Why/Decision changelog
│   ├── CLAUDE.md                   # AI engineering quick reference
│   │
│   ├── kernel-os/                  # Backend Node.js / Express / MongoDB / Redis Engine (Port 5000)
│   │   ├── src/
│   │   │   ├── adapters/           # Pluggable Domain Adapters (dental, salon, real-estate)
│   │   │   ├── connectors/         # Payments (Razorpay/UPI), Calendar slots, Meta Ads CAPI, Telephony
│   │   │   ├── core/               # Auth (JWT), Messaging, Dispatch Queue, Webhook Router, R2 Media Vault
│   │   │   └── server.ts           # Express bootstrap & route mounting
│   │   └── package.json
│   │
│   └── web/                        # Frontend Next.js 16 (App Router + Turbopack) (Port 3000)
│       ├── src/
│       │   ├── app/                # page.tsx (central shell), layout.tsx, globals.css
│       │   ├── components/
│       │   │   ├── chats/          # WhatsApp Web CRM view, customer drawer, snippets
│       │   │   ├── dental/         # DentalHubView, FDI Odontogram, Dental Dashboard
│       │   │   ├── salon/          # SalonHubView, chair management
│       │   │   ├── real_estate/    # Developer and Broker OS dashboards
│       │   │   ├── widgets/        # Modular 40-widget catalog, macOS HUD gallery, smart stacks
│       │   │   ├── notifications/  # NotificationDrawer (Refinement 04 liquid glass architecture)
│       │   │   └── layout/         # Header, FloatingNavRail, CommandSearchModal
│       │   ├── hooks/              # useNotificationManager, useDashboardWidgets, useMobileKeyboard
│       │   ├── lib/                # api.ts (Self-healing resilient API client)
│       │   └── types/              # index.ts (TypeScript definitions)
│       ├── next.config.ts          # Turbopack proxy rewrites /api/* -> http://localhost:5000/api/*
│       └── package.json
```

---

## 3. Git Environment & Active Working Branch

* **Active Working Branch:** `develop`
* **Pre-Deployment Protocol:**
  1. `cd web && npx next typegen && npx tsc --noEmit` and `npm run build` must return 0 errors.
  2. `cd kernel-os && npx tsc --noEmit && npm run build` must return 0 errors.
  3. Verify all UI changes across 4 viewports in both Daylight and Neutral Obsidian Dark mode.
  4. Append an entry to `DEPLOYMENT_CHANGELOG.md` adhering to the **Who / When / What / Why / Decision** format.

---

## 4. Design Philosophy & Aesthetic Standards

* **Apple Design Ethos:** Smooth 60fps animations, tactile micro-interactions, low CPU/GPU footprint, zero lag.
* **Liquid Glass & Glassmorphism:**
  - One primary continuous backdrop-filter surface per floating overlay (`backdrop-filter: blur(20px) saturate(125%)`).
  - **Zero Nested Blur Filters:** Child cards inside blurred containers must use crisp opaque/semi-opaque backgrounds (`bg-white/95` or `bg-[#18181d]/95`), never secondary backdrop-blur.
* **True Obsidian Dark Mode (Strict Rule):**
  - **NO BLUE TINTS.** Navy, slate-blue, and indigo tinted dark backgrounds are forbidden.
  - Palette: `#0a0a0c` (main background), `#121216` (elevated glass panels), `#18181d` (cards/inputs), `#24242d` (hover borders).
  - High-contrast pure white/zinc text (`text-zinc-100`, `text-white`), muted zinc labels (`text-slate-400`).
* **Option 1 Ambient Canvas:**
  - `canvas-ambient-aurora`: Hardware-accelerated dual-aura mesh (daylight mint top-left, warm champagne/carbon bottom-right) + micro-dot matrix (`canvas-dot-grid`).
  - Strict `pointer-events-none` so canvas never captures clicks.
* **Zero Emojis in Code/UI:** Standardize on `lucide-react` icons exclusively.

---

## 5. Recent Major Milestones (Summary of Recent Work)

### Entry 71: 40-Widget Modular Dashboard Engine (`WidgetRegistry.ts`)
- Declarative catalog of 40 widgets across all 4 OSs (`dental`, `salon`, `developer_os`, `broker_os`).
- Granular gating: Staff Default, Super Admin Only, Multi-Branch Only, Custom Plan Only.
- CQRS batch telemetry endpoint (`POST /api/widgets/telemetry`).
- Direct context manipulation: Small (`1x1`), Medium (`2x1` wide), Large (`2x2` / `4x2`). Height locked to standard `180px` for sm/md to prevent vertical jumps.

### Entry 72: Dual Side-by-Side Footer Pills & macOS HUD Widget Gallery
- `FloatingNavRail.tsx`: Bottom section features OS switcher card on top, and dual side-by-side pills beneath: `Edit Widgets` (custom `LayoutGrid` icon) and `Appearance` (theme switcher).
- Smart Stacks: 4-second auto-rotating carousel with hover pause and pagination dots.
- `EditWidgetsModal.tsx`: Converted into a floating bottom-left macOS Sequoia HUD gallery (`fixed bottom-4 left-4 z-50 w-[min(940px,calc(100vw-1.5rem))] h-[380px]`).
- Timeframe reactivity (`Day`, `Week`, `Month`, `Quarter`, `Year`) across Clinic OS and Salon OS dashboards.

### Entry 73: Option 1 Ambient Canvas & Obsidian Dark Mode Alignment
- Dual-aura mesh (`canvas-ambient-aurora`) and micro-dot grid pattern integrated into `page.tsx` and `globals.css`.
- Complete elimination of blue tints in dark mode in favor of authentic carbon/obsidian.
- VS Code `@custom-variant` diagnostic suppression configured in `.vscode/settings.json`.

### Entry 74: Notification Center Refinement 04 (Full Architectural Stabilization)
- **Runtime Fix:** Added `Trash2` to `lucide-react` imports in `NotificationDrawer.tsx`, resolving `ReferenceError: Trash2 is not defined`.
- **Single Glass Architecture:** Replaced legacy two-layer atmospheric veil with unified `<aside role="region" aria-label="Notification Center">` (`rounded-3xl border shadow-2xl backdrop-blur-xl`).
- **Balanced Margins & Content-Adaptive Height:**
  - Desktop: `top-4 right-4 sm:w-[410px]` (16px even margins).
  - Mobile: `top-4 left-4 right-4 w-auto` (16px symmetrical gutters).
  - Height: `h-fit max-h-[calc(100vh-2rem)] flex flex-col`. Compact surface when notifications are few; smooth internal scrolling (`min-h-0 flex-1 overflow-y-auto`) when numerous.
- **Unclipped Shadows:** Reserved `px-4 py-3 pb-6` internal padding, giving card drop-shadows and stacked layers full breathing room with zero edge clipping.
- **Artifact Removal:** Replaced floating black circular `X` badge (`-top-2 -left-2`) with subtle inline header dismiss buttons (`w-4.5 h-4.5 rounded-full text-slate-400 hover:text-rose-500`).
- **100% Functionality Preserved:** Push status, synthetic chime sound synthesis, category tabs (`All`, `Chats`, `SLA`, `System`), test trigger, expandable hover action pills (`Read All`, `Clear All`), lead navigation to `ChatsView`.

### Entry 75: Notification Center Liquid Glass Master Redesign & Smart Stacking
- **Borderless Feathered Glass (`NotificationDrawer.module.css`):** Replaced bordered sidebar panel with a single decorative sibling `liquidGlassLayer` (`backdrop-filter: blur(15px) saturate(126%)` desktop, `blur(13px) saturate(122%)` mobile, orthogonal pixel-stop edge feather masks, zero rectangular border, `@supports` fallback, neutral obsidian dark tint).
- **Exact 4-Row Hierarchy (`NotificationDrawer.tsx`):** Row 1 has Title + badge + circular Close `X` only; Row 2 has Push toggle (`Enable Push` / `Push Active` / `Push Off`) & `Chime ON` / `Muted`; Row 3 has `All` / `Chats` / `SLA` / `System` + `Test`; Row 4 has `TODAY` (first visible section) left + `Read All` and non-blocking two-step `Clear All` confirmation pills right.
- **Smart Chronological Grouping (`web/src/components/notifications/notificationGrouping.ts`):** Pure local-timezone bucketing (`Today`, `Yesterday`, `Earlier This Week`, `Older`) + thread/conversation/sender stacking (never merges unrelated WhatsApp chats or crosses date boundaries).
- **Top-Left `X` & Fluid Motion (`useNotificationManager.ts`, `NotificationDrawer.tsx`):** Unclipped `-top-2 -left-2` circular `X` per card/stack, horizontal slide + fade + `grid-template-rows` height collapse dismissal, panel enter/exit slide-fade without animating `backdrop-filter`, whole-card click-to-expand/collapse with `Show Less` / `Clear Stack` pills, `prefers-reduced-motion` support, and `isPushPaused` / `togglePushEnabled` support.

### Entry 76: Developer OS (`developer_os`) — Full Sell.do ERP/CRM Parity, Hardening & Seed Race Fix
- **Backend Models, Security & ERP Modules (`kernel-os/src/core/real_estate/`):** Added `RealEstateMilestone.ts`, `RealEstateSnag.ts`, `RealEstateChannelPartner.ts`, `RealEstateDemand.ts`, `RealEstateCampaign.ts`; updated `RealEstateLead.ts` and `RealEstateDeal.ts`; added `realEstateSecurity.ts` (ObjectId validation, ReDoS-safe search escaping, feasibility/cost-sheet clamping), `developerDefaults.ts`, and `developerModulesRouter.ts`.
- **Seed Idempotency & Concurrency Fix (`realEstateRouter.ts`):** Extracted `handleSeedMock`, registered both `GET /seed-mock` and `POST /seed-mock` (matching frontend "Load Demo Data" `POST /api/real-estate/seed-mock?reset=true`), and added per-tenant `seedingInFlight` lock in `ensureSeeded` to prevent parallel initial dashboard requests from creating duplicate records.
- **12-Tab Sell.do Frontend Suite (`web/src/components/real_estate/`, `developerConfig.tsx`):** Completed all 12 tabs under `DeveloperOSHubView.tsx` (Developer Cockpit, Master Projects & Feasibility, Unit Stacking Grid & Cost Sheets, Inquiries & EOI, Site Visits, Bookings & Allotments, Civil Milestones & Snags, CP Network, Land & FSI Redevelopment, Launch Ads, RERA 70/30 Deal Room, Pipo AI Engine), plus `PublicMicroListingView.tsx` (`/p/[...slug]`), `realEstateUtils.ts`, `RealEstatePrimitives.tsx`, `CommandSearchModal.tsx`, `useDashboardWidgets.ts`, and `/api/widgets/telemetry`.
- **Verification & Visual Polish:** Clean `kernel-os` and `web` TypeScript/ESLint/production builds; verified pure Obsidian Dark Mode (`rgb(10, 10, 12)`), Light Mode (`rgb(240, 242, 245)`), zero horizontal overflow (`scrollWidth === innerWidth`), multi-currency `INR`/`AED` Kanban stage totals, single-line `Tower · Fl` badges, responsive CP `<select>` filters, city label deduplication, and tablet/mobile RERA table spacing.

### Entry 77: Notification Center — Apple HIG Sequoia Liquid Glass Rebuild & Phone-Fallback Lookup
- **Framer Motion Floating Sequoia Inset Sheet (`web/package.json`, `NotificationDrawer.tsx`, `NotificationDrawer.module.css`):** Added `framer-motion` (`^14.14.0`, `<MotionConfig reducedMotion="user">`); rebuilt drawer as a `390px` right-edge Floating Sequoia Inset Sheet (`top-3 right-3 bottom-3 rounded-[22px]`) with off-screen spring travel (`stiffness: 440, damping: 38, mass: 0.85`), single-layer `backdrop-filter: blur(36px) saturate(165%)` (zero nested card blur, pure Obsidian `#121216` dark mode), Scroll Edge Effect fade masks, slim `4px` scrollbar, `layoutId="notif-tab-pill"` segmented filter track, and two-step morphing `Clear All` confirmation (`layoutId="clear-all-morph"`).
- **Compact Cards, 3D Physical Stacking & Permanent UI Rules (`.agents/rules/ui-design-rules.md`):** Replaced bloated card footers, `border-t` dividers, monospace rows, green unread dots, `N new` badges, ALL CAPS labels, gradients, and `"Unfold Stack"` bars with compact `~72–100px` 3-line squircle cards, hover/focus `-top-1.5 -left-1.5` corner `×` + timestamp -> `Reply`/`Open` crossfade, and 3D peeking deck layers (`6px`/`scale(0.96)` and `11px`/`scale(0.92)`) unfolding via `layout` springs (`stiffness: 380, damping: 32`) beneath a borderless `[Show less]` + `[×]` header (preserving explicit user-approved capsule button exception strictly for interactive drawer controls).
- **Customer Message Phone-Fallback Route Fix (`kernel-os/src/core/messaging/customerRouter.ts`):** Updated `GET /api/customers/:id/messages` to check `mongoose.Types.ObjectId.isValid` and resolve non-ObjectId `:id` values by tenant-scoped normalized phone lookup (or return `{ messages: [], total: 0 }`), preventing Mongoose `CastError` HTTP 500s on notification deep-links.

### Entry 78: Notification Center — macOS 26 (Tahoe / Golden Gate) 5-Layer Optical Liquid Glass
- **Two-Tier Optical Glass Architecture (`NotificationDrawer.module.css`, `NotificationDrawer.tsx`):** Converted Notification Center from single-layer Sequoia frost to true macOS 26 Tahoe two-tier Liquid Glass: content-hugging outer tray (`top-3 right-3 sm:w-[392px] h-fit max-h-[calc(100dvh-1.5rem)] rounded-[26px]`, zero full-screen dimming) backed by an `aria-hidden` DOM sibling (`[data-testid="notification-tray-glass"]`, `blur(20px) saturate(145%)` Dark / `blur(20px) saturate(160%)` Daylight + `1px` specular perimeter rim + `0 16px 48px rgba(0,0,0,0.45)`) so Tier-2 cards render independent `blur(36px) saturate(180%)` glass (`rounded-[20px]`, directional top-left specular bevels, solid vibrant `36px` `rounded-[9px]` app squircles) without Chromium Backdrop Root occlusion.
- **Top-Only Tier-4 Specular Glass Controls:** Placed all actions cleanly above notifications (zero bottom widget buttons): bare `"Notification Center"` + four `26×26px` circular glass lenses (`Push`, `Sound`, `Test`, `Close ×`), rounded-full Liquid Glass segmented filter capsule (`All | Chats | SLA | System`), `[Read All]` / morphing `[Clear All]` capsules, and non-Today date headings omitted automatically when all items are from Today.
- **Accessibility & E2E Verified:** Full `prefers-reduced-transparency` / `prefers-contrast` / `prefers-reduced-motion` fallbacks, expanded invisible `::after` hit areas on circular lenses, zero console/runtime/HTTP 5xx errors, and verified visually across Dark Desktop (`1440×900`), Daylight Light Mode (`1440×900`), and Mobile (`390×844`).

### Entry 79: Notification Center — Feathered Edgeless Outer Tray, Stationary Corner [×] Hover Lock & Stretch-Free Accordion Stack Collapse
- **Feathered Edgeless Tier-1 Tray (`NotificationDrawer.module.css`, `NotificationDrawer.tsx`):** Replaced sharp `1px` perimeter box outlines with mask-composited 2-axis linear-gradient feathering over ultra-transparent optical glass (`rgba(18, 18, 22, 0.16)` Dark / `rgba(255, 255, 255, 0.14)` Light, `blur(14px) saturate(135%/140%)`, `box-shadow: none`) and expanded sibling tray bounds (`-top-2.5 -right-2.5 -bottom-3 -left-3.5 rounded-[34px]`) so the outer blur streamlines smoothly into transparency.
- **Stationary Corner `[×]` Hover Lock:** Removed all hover `scale(...)` transforms (`transform: none`), widened `scrollViewport` gutters (`px-4 pt-3 pb-4`), and added a `44×44px` `.cardWrapper::before` diagonal corner bridge behind `relative z-10` cards so `[×]` stays locked (`0px` shift) when sliding the pointer onto it.
- **Stretch-Free Accordion Collapse (`NotificationDrawer.tsx`):** Separated Lead Card #1 (`layout="position"` on top-level group) from `<AnimatePresence initial={false}>` accordion peel for expanded header & Cards `#2..N`, eliminating the vertical `scaleY` stretch on Card #1 during `Show less` (`99.59375px` constant height across `50ms`, `130ms`, and settled frames).

### Entry 81 (Synced to `origin/develop` Entry 73): Permanent Apple Tahoe Design Standard & Cross-OS Consolidation
- **Design Governance Tracked in Git (`.gitignore`, `.agents/rules/`):** Updated `.gitignore` to whitelist `.agents/rules/*.md` and committed both `ui-design-rules.md` and `macos-tahoe-design-standard.md` (`trigger: always_on`, locking macOS 26 Tahoe / Golden Gate optical blur, feathering, hover bridge, spring physics, Accordion Card-Deck Peel, accessibility fallbacks, and Apple HIG baselines for all future components).
- **Full Release Rebased & Verified on `develop`:** Cleanly rebased on `origin/develop` (preserving Clinic OS Dentobees compliance + Universal WhatsApp Contacts & Broadcast targeting) and verified `kernel-os` and `web` production builds across Developer OS (Entry 77), Obsidian Dark Mode + Option 1 Ambient Canvas across verticals/modals (Entry 74), and macOS 26 Tahoe Notification Center (Entries 75–80).

### Entry 82: Notification Center — Collapsed Stack Clear-All Hover Morph & Corner Control Refinement
- **Collapsed Stack `[×]` → `Clear All` Morph (`NotificationDrawer.tsx`, `NotificationDrawer.module.css`):** Smooth hover expansion into optical Liquid Glass capsule without scale jumps.
- **Stationary Positioning:** Preserved stationary corner position, diagonal 44×44px hover bridge, and accessible fine-pointer hit targets across Daylight and Obsidian themes.

### Entry 83: Complete Automation Studio, Live Workflow Execution Engine & Cross-Page Launchers
- **Workflow Engine & Schema (`kernel-os/src/core/automation/`):** Added `WorkflowRun` execution audit logging, edge source/target handles, and live event-driven engine supporting WhatsApp, delay queues, payments, and CoEx bot mutes.
- **Modular Tahoe Studio (`web/src/components/automation/`):** Multi-tab canvas, starter templates, 20px drag-and-drop snap, BFS auto-layout, interactive simulation, and cross-page launchers in Contacts and Chats.

### Entry 84: Next.js Security Patch Upgrade (`16.4.2` -> `16.4.6`) & Next Config Contract
- **In-Place Workspace Upgrade (`web/package.json`, `web/package-lock.json`):** Upgraded `next` and `eslint-config-next` from `16.4.2` to `16.4.6` directly in the `web` workspace to patch published registry security advisories.
- **Config Contract (`web/next.config.ts`):** Enabled `experimental: { agentUpgrade: "security" }`.
- **Verification & Telemetry:** Verified `next --version` (`v16.4.6`), passed `npx tsc --noEmit` and `npm run build` (Turbopack) with 0 errors, and successfully dispatched agent telemetry via the Next.js internal upgrade reporting contract.

---

## 6. How to Run & Verify the Project

1. **Start Kernel OS (Backend):**
   ```bash
   cd "Tharo-core/kernel-os"
   npm run dev
   # Runs on http://localhost:5000
   ```
2. **Start Web App (Frontend):**
   ```bash
   cd "Tharo-core/web"
   npm run dev
   # Runs on http://localhost:3000
   ```
3. **Compile, Typecheck & Production Build:**
   ```bash
   cd "Tharo-core/kernel-os" && npx tsc --noEmit && npm run build
   cd "Tharo-core/web" && npx tsc --noEmit && npm run build
   ```
4. **URL Test Parameters:**
   - Open Notification Center: `http://localhost:3000/?notifications=true`
   - Test Light Mode: `http://localhost:3000/?theme=light&notifications=true`
   - Test Dark Mode: `http://localhost:3000/?theme=dark&notifications=true`
   - Switch Vertical: `http://localhost:3000/?vertical=dental` (or `salon`, `developer_os`, `broker_os`)
   - Developer OS Micro-Listing (Public): `http://localhost:3000/p/A-1002`

---

## 7. Instructions for Antigravity AI on the New Pro Account

1. **Honor the Established Architecture:** Do not regress to multiple conflicting layout wrappers, full-screen blur overlays, or heavy WebGL canvases.
2. **Consult DEPLOYMENT_CHANGELOG.md:** Review past entries before altering existing modules to understand why decisions were made.
3. **Always Update Documentation:** Whenever an architectural, UI, or schema change is made, immediately update `DEPLOYMENT_CHANGELOG.md` and this `context.md`.
4. **Maintain Pure Obsidian Dark Mode:** Always inspect generated CSS in dark mode to verify zero blue tint.
