# Wedding OS — Development Changelog

> **Scope:** Tracks all Wedding OS architecture, backend, and UI work chronologically (strictly isolated from Salon, Clinic/Dental, Broker, and Developer OS).

---

## Entry 001 — 2026-12-03 — Wedding OS Phase 1 Backend Core & Adapters

- **Who:** User + AI Coding Assistant
- **What Changed:**
  - **Dependencies (`kernel-os/package.json`):** Added `libphonenumber-js`, `@aws-sdk/s3-request-presigner`, `@aws-sdk/lib-storage`, `exceljs`, `archiver`, and `@types/archiver`.
  - **Isolated Database Layer (`kernel-os/src/wedding/db/weddingConnection.ts`):** Added dedicated logical DB connection targeting `tharo_wedding_os` (`WEDDING_MONGO_URI` with `maxPoolSize: 15, minPoolSize: 2` in prod; automatic `mongoose.connection.useDb('tharo_wedding_os', { useCache: true })` fallback in dev/tests).
  - **Utilities (`kernel-os/src/wedding/utils/`):** Added strict E.164 normalization (`phoneUtils.ts`) and SHA-256 OTP/token/HMAC & canonical E-Sign hashing (`cryptoUtils.ts`).
  - **19 Mongoose Models (`kernel-os/src/wedding/models/`):** Created `Agency`, `WeddingUser`, `OtpChallenge`, `GuestSession`, `ThemePreset`, `CommunityTonePack`, `Wedding`, `Ceremony`, `Household`, `GuestGroup`, `Room`, `TravelBatch`, `InboundReply`, `MessageJob`, `MediaPost`, `WeddingGame`, `CrewPass`, `CrewSyncReceipt`, `ActivityLog`, `WebhookSubscription`, and barrel `index.ts`.
  - **Pluggable Adapters (`kernel-os/src/wedding/adapters/`):**
    - `MockMessagingAdapter` (hard guardrail for `isDemo: true`) + `MetaWhatsAppWeddingAdapter` (strict zero-audio-download webhook parser).
    - `DevConsoleOtpAdapter` (`OtpAdapter` seam ready for Email/WhatsApp/SMS providers).
    - `PrivateR2WeddingAdapter` (private S3/R2 signed PUT/GET URLs + streaming ZIP multipart upload + local private vault dev fallback).
    - `WeddingEventBus` (role-projected SSE streams for `planner`, `host`, `guests_public`, and `household:<id>` + Pusher fan-out + append-only `ActivityLog` + signed outbound `webhookSubscriptions`).
  - **Auth & Entitlement Middleware (`kernel-os/src/wedding/middleware/`):** Added isolated `wed_planner_sid`, `wed_host_sid`, and persistent `wed_guest_sid` (`HttpOnly; Secure; SameSite=Lax`, valid `endDate + 30d`) handlers + `X-Tharo-Signature` HMAC + `Idempotency-Key` guard.
  - **Deterministic Domain Services (`kernel-os/src/wedding/services/`):**
    - `authService.ts` & `entitlementService.ts` (OTP flows, Planner-invited Hosts scoped to `allowedWeddingIds`, decoupled billing gateway).
    - `toneResolverService.ts` & `demoWeddingSeeder.ts` (6 developer multi-phase `ThemePreset`s, 9 `CommunityTonePack`s, zero-AI Marwari-Roman/regional tone resolver, 40-household Demo Wedding strictly hidden from Guests and auto-hidden whenever a real wedding is active/live).
    - `ceremonyStateService.ts` (T-2h auto-theme + 1-tap `pin`/`+15m`/`+30m..+45m` delay Isolate-vs-Cascade + rain swap + Gate 1 Ceremony Privacy + Host E-Sign snapshot lock + privacy-scoped `.ics`).
    - `householdImportExportService.ts` (3-level Household Graph, CSV/XLSX E.164 staging importer, UTF-8 BOM `\uFEFF` `.csv` & formula-injection-safe `.xlsx` exports, zero-OTP 1-tap Decline with blessing note).
    - `roomAllocatorService.ts` (bulk room range generator, deterministic VIP/elderly/wing auto-allocator into `draft_assigned`, atomic swap, Reveal Lock publisher).
    - `pickupClusterService.ts` (30–45 min flight/train batcher, PIN-protected 72h Crew Passes, idempotent `clientActionId` offline sync with optimistic conflict checks).
    - `messagingOrchestrator.ts` (3-Gate Eligibility Filter, Invite + D5 RSVP auto-nudge with cancel-on-RSVP, Manual Custom Group Composer dry-run + Household/Member toggle, atomic due-job dispatcher).
    - `inboundReplyService.ts` (**strictly zero audio download** — metadata-only Audio Replies triage + `Open in WhatsApp` link, `contextWamid` multi-wedding collision detection, unlinked numbers, 1-click Apply to Official RSVP).
    - `mediaAndArchiveService.ts` (presigned uploads, ceremony-filtered BTS & Guest Cam, streaming cached ceremony ZIPs, Solemn Ritual game lock, **10-day configurable post-wedding retention + pre-deletion reminder & auto-purge**).
  - **Routes & Safe Core Hooks (`kernel-os/src/wedding/routes/`, `server.ts`, `webhookRouter.ts`, `dispatchEngine.ts`):** Mounted `/api/wedding/*` & `/api/internal/v1/wedding/*`, allowed `*.tharo.tech` CORS origins, routed Wedding Meta `phone_number_id` webhooks cleanly away from CRM AI/audio pipelines, and hooked Wedding queue/retention ticks into `/api/cron/dispatch`.
  - **Verification Script:** Added `kernel-os/src/wedding/scripts/stressTestWeddingBackend.ts` covering 150 synthetic guests and 4 ceremonies.
- **Verification Results (Observed 2026-12-03):**
  - `kernel-os`: `npm run type-check` (`tsc --noEmit`) — **Passed (exit 0)**.
  - `kernel-os`: `npm run build` (`tsc`) — **Passed (exit 0)**.
  - `npx ts-node src/wedding/scripts/stressTestWeddingBackend.ts` (against isolated `mongodb-memory-server` DB `tharo_wedding_os`) — **All 11/11 suites passed (`exit 0`)**:
    1. Planner OTP signup & Demo Wedding auto-provision (`40` households, `4` ceremonies) + Demo guest `404` block
    2. Decoupled HMAC entitlement update + `Idempotency-Key` dedup + Demo auto-hide when active real wedding created
    3. 4 Ceremonies + Planner-invited Host + Host E-Sign immutable snapshot hash
    4. 150-guest (`75`-household) CSV staging + E.164 normalization + commit
    5. Zero-OTP Guest Decline + blessing note, Guest OTP verify issuing `endDate + 30d` session, staggered arrivals
    6. Gate 1 Ceremony Privacy (uninvited household blocked from private Haldi & scoped `.ics`) + `+45m` Cascade Delay
    7. Auto-Suggest Room Allotment (`draft_assigned`) + Atomic Swap + Publish Reveal Lock
    8. Pickup Batch Auto-Clustering (`>= 15` batches) + PIN-protected 72h Crew Sync (`applied`, `deduped`, `conflict`)
    9. 3-Gate Eligibility Filter (late-arrival suppression) + Custom Group Composer + `MockMessagingAdapter` dispatch
    10. Strict Zero-Audio-Download WhatsApp Reply Triage + unlinked number capture + Apply to Official RSVP
    11. Solemn Ritual game pause (`423`), streaming `ZipArchive` build & cache hit, Post-Wedding feed, and 10-day configurable retention adjustment (`10d -> 5d`), reminder dispatch & purge sweep.
- **Why:** Build and verify the entire Wedding OS backend foundation in isolated logical DB `tharo_wedding_os` before creating the bespoke Wedding UI, ensuring zero breakage to existing verticals and enforcing strict No-Audio-Download, Demo Visibility/Auto-Hide, and 10-Day Configurable Retention policies.

---

## Entry 002 — 2026-12-03 — Wedding OS Phase 1.5 Backend Alignment Patch (Unified Slug RBAC, Namespaced Cookies, Demo Preview & Split Retention)

- **Who:** User + AI Coding Assistant
- **What Changed:**
  1. **Unified Slug OTP Auth + RBAC Priority (`kernel-os/src/wedding/services/authService.ts`, `kernel-os/src/wedding/routes/index.ts`, `OtpChallenge.ts`, `CrewPass.ts`):**
     - Added `POST /api/wedding/:slug/auth/otp/request`, `POST /api/wedding/:slug/auth/otp/verify`, and `GET /api/wedding/:slug/session`.
     - Added `RESERVED_WEDDING_SLUGS` denylist (`planner`, `host`, `crew`, `api`, `login`, `auth`, `admin`, `demo`, `assets`, `_next`) enforced across both slug auth and wedding creation (`plannerRoutes.ts`).
     - Added pre-OTP contact verification against `WeddingUser`, active `CrewPass` (added optional normalized `phoneE164`/`email`), and `Household.members`—returning `404 UNLISTED_CONTACT` before generating any OTP.
     - Enforced strict RBAC priority (`PLANNER > HOST > CREW > GUEST`), attached `linkedHouseholdId` when a Planner/Host/Crew member is also a family guest, and returned `{ role, defaultRoute, allowedRoutes, linkedHouseholdId }`.
     - Added `POST /api/wedding/g/:token/decline` (zero-OTP direct household decline alias alongside `/api/wedding/guest/portal/:slug/g/:accessToken/decline`).
  2. **Namespaced Wedding Cookies (`kernel-os/src/wedding/middleware/weddingAuth.ts`, `GuestSession.ts`, `guestPortalRoutes.ts`):**
     - Replaced `wed_guest_sid` with per-wedding `wed_sid_<weddingId>` (`HttpOnly; Secure; SameSite=Lax; Path=/`, TTL `endDate + 30d`) for Guest/Host/Crew sessions on `weds.tharo.tech`, keeping `wed_planner_sid` agency-wide to avoid `431 Header Too Large`.
     - Updated `requireWeddingHostOrPlanner` to also accept `wed_sid_<weddingId>` when authenticated as `HOST` or `PLANNER` via Unified Slug OTP.
  3. **Planner Demo Preview (`guestPortalRoutes.ts`, `routes/index.ts`):**
     - Preserved strict `404` for public/unauthenticated requests on `isDemo: true` portals, while allowing an authenticated planner (`wed_planner_sid` matching that demo wedding's `agencyId`) to preview `weds.tharo.tech/<demoSlug>` in Guest (`isPlannerDemoPreview: true`) and Host modes.
  4. **Split Retention Timers & Atomic Cron Claim (`Wedding.ts`, `mediaAndArchiveService.ts`, `demoWeddingSeeder.ts`, `messagingOrchestrator.ts`):**
     - Split `Wedding` retention fields into `idRetentionDays` (default `10`) and `galleryRetentionDays` (default `45`) with independent reminders (`idReminderScheduledFor`, `galleryReminderScheduledFor`) and purges (`idPurgeScheduledFor`, `galleryPurgeScheduledFor`) in `runWeddingRetentionSweep`, adjustable per wedding via `PATCH /api/wedding/planner/weddings/:weddingId/retention`.
     - Upgraded `dispatchDueWeddingMessageJobs` to claim queued jobs directly via atomic `findOneAndUpdate({ status: 'queued', scheduledFor: { $lte: now } }, { $set: { status: 'processing', lockedAt: new Date() } })` so concurrent overlapping Render cron invocations never double-send.
  5. **CORS & Stress Test Expansion (`kernel-os/src/server.ts`, `kernel-os/src/wedding/scripts/stressTestWeddingBackend.ts`):**
     - Explicitly whitelisted `https://weds.tharo.tech` and `https://app.tharo.tech` (alongside `*.tharo.tech`) in Express CORS.
     - Expanded `stressTestWeddingBackend.ts` with Suite 12 HTTP contract tests + concurrent cron race check + split retention Day-6 ID purge vs. Day-45 gallery preservation check.
- **Verification Results (Observed 2026-12-03):**
  - `kernel-os`: `npm run type-check` (`tsc --noEmit`) — **Passed (exit 0)**.
  - `kernel-os`: `npm run build` (`tsc`) — **Passed (exit 0)**.
  - `npx ts-node src/wedding/scripts/stressTestWeddingBackend.ts` — **All 12/12 Phase 1.5 stress test suites passed (`exit 0`)**, including HTTP Express cookie/RBAC assertions, concurrent cron dispatch dedup (`105` due jobs + `14` Day-5 nudges preserved), Demo Planner Preview (`200` with `wed_planner_sid`, `404` to public), and Split Retention (`idPurgedAt` fast vs. gallery intact until Day 45).
- **Why:** Align the Wedding OS backend with `weds.tharo.tech/<slug>` path routing, unified role login, iOS Safari first-party cookies, Planner demo testing, and split privacy retention before executing Step 2 (`weds.tharo.tech` proxy/middleware) and Step 3 (mobile-first bespoke Wedding UI).

---

## Entry 003 — 2026-12-03 — Wedding OS Layer 0 (`familyInviteCode` + `public-invite`) & Layer 1 (`weds.tharo.tech` Proxy, Theme Engine & i18n)

- **Who:** User + AI Coding Assistant
- **What Changed:**
  - **Layer 0 — Backend Additions (`kernel-os/src/wedding/` & `kernel-os/src/server.ts`):**
    - `Household.ts`: Added auto-generated human-friendly `familyInviteCode` (e.g., `VERMA-482`) with unique `{ weddingId, familyInviteCode }` index, `maxMembersCap` (default `6`), and `members[].joinSource` (`planner_import | invite_code | manual`).
    - `OtpChallenge.ts` & `authService.ts`: Extended `POST /api/wedding/:slug/auth/otp/request` & `/verify` to accept `{ familyInviteCode, memberName }` for unlisted relatives—validating code & cap before sending OTP, appending the member inheriting `invitedCeremonyIds`, emitting `family_member_joined` on `WeddingEventBus`, and issuing `wed_sid_<weddingId>`. Aligned `PLANNER` `defaultRoute` to `/<slug>/planner-live`.
    - `routes/index.ts`: Added `GET /api/wedding/:slug/public-invite` returning strictly public invitation cover data (zero private venues/schedules/rooms/feed; `404` on Demo unless valid matching `wed_planner_sid`).
    - `plannerRoutes.ts`: Added `POST /weddings/:weddingId/households/:householdId/invite-code/reset` and `PATCH .../invite-code/cap`.
    - `server.ts`: Explicitly added `http://localhost:3000` and `http://weds.localhost:3000` to CORS alongside `https://weds.tharo.tech` and `*.tharo.tech`.
  - **Layer 1 — `weds.tharo.tech` Proxy, Theme Engine & Zero-Google-Fonts i18n (`web/src/` & `web/next.config.ts`):**
    - `web/src/proxy.ts`: Next.js 16 native Proxy rewriting `weds.tharo.tech` / `weds.localhost` → `/weds/...`, blocking bot extensions (`.php`, `.env`, `.xml`, `.sql`, `wp-admin`) with immediate `404`, and attaching `X-Robots-Tag: noindex, nofollow, noarchive` while leaving all other vertical hosts untouched.
    - `web/next.config.ts`: Added `weds.localhost` dev origins and same-origin `/api/wedding/:path*` → `${KERNEL_API_URL}/api/wedding/:path*` first-party rewrite.
    - `web/src/weds/lib/`: Created `routing.ts` (`getWeddingBasePath`, `buildWeddingHref`), `apiClient.ts` (`credentials: 'include'`), `themeEngine.ts` (6 seeded `ThemePreset` CSS custom property mappers `--wed-*`), `fontLoader.ts` (zero `fonts.googleapis.com` calls; 0 KB regional font download for Latin/Marwari-Hinglish; lazy self-hosted Indic font loader), and dynamic `import()` ~3 KB locale dictionaries (`en.json`, `hi.json`, `registry.ts`).
    - `web/src/components/weds/` & `web/src/app/weds/`: Created `WeddingThemeProvider.tsx`, `WeddingLocaleProvider.tsx`, `LocalePillSwitcher.tsx`, `wedding.css`, `layout.tsx`, and `page.tsx` with zero imports from existing CRM/ERP verticals.
- **Verification Results (Observed 2026-12-03):**
  - `kernel-os`: `npm run type-check`, `npm run build`, and `npx ts-node src/wedding/scripts/stressTestWeddingBackend.ts` — **All 12/12 suites passed (`exit 0`)**, including `familyInviteCode` join + inherited ceremonies + `GET /:slug/public-invite` zero-leak checks.
  - `web`: `npx tsc --noEmit` and `npm run build` (Next.js 16.4.6 Turbopack) — **Passed (`exit 0`)** with `/weds` route and native `ƒ Proxy (Middleware)` compiled cleanly and all existing vertical routes intact.
- **Why:** Complete the backend cover/family-code primitives and establish the completely isolated, mobile-first, same-origin Wedding UI runtime foundation prior to building Layer 2 (Guest Portal + Invite Cover + Offline PWA) and Layer 3 (Planner Command Center + Host View + Crew PWA).


---

## Entry 004 — 2026-12-03 — Wedding OS Layer 2 (Shaadi Theme Covers, Unified OTP + Family Code Login & Offline Guest PWA)

- **Who:** User + AI Coding Assistant
- **What Changed:**
  - **Public Invitation Covers & Dynamic Theme Loader (`web/src/components/weds/themes/`):**
    - Created dynamically imported (`next/dynamic`) Shaadi cover themes (`RoyalRajasthaniCover`, `MinimalIvoryCover`, `PastelFloralCover`, `SouthIndianGoldCover`, `ModernDarkCover`, `ClassicNikahCover`) plus `ThemeCoverLoader.tsx` and `types.ts`.
  - **Unified OTP + Family Invite Code Login & Guest Portal (`web/src/components/weds/guest/`, `web/src/weds/lib/offlineVault.ts`, `web/public/weds-sw.js`):**
    - Built `EnterCelebrationLoginCard.tsx` (unified OTP login + `familyInviteCode` join flow + zero-OTP direct decline option), `PublicInviteExperience.tsx`, `useGuestPortalData.ts` (live SSE sync + IndexedDB `weds_offline_<weddingId>` fallback), `GuestBottomNavShell.tsx`, `GuestTimetableView.tsx`, `GuestMyStayView.tsx`, and `GuestMomentsView.tsx`.
    - Wired Next.js routes: `/weds/[slug]`, `/weds/[slug]/g/[token]`, `/weds/[slug]/timetable`, `/weds/[slug]/my-stay`, `/weds/[slug]/moments`, `/weds/[slug]/manifest.webmanifest`, plus server-side RBAC redirect guards (`/weds/[slug]/guestlist`, `/weds/[slug]/logistics`).
- **Verification Results:** `web` `npx tsc --noEmit` and `npm run build` passed (`exit 0`).

---

## Entry 005 — 2026-12-03 — Wedding OS Layer 3 (9 Religion/Tradition Themes, Destination Accents, World A Planner B2B OS, World B Shaadi Host View & 72h Offline Crew PWA)

- **Who:** User + AI Coding Assistant
- **What Changed:**
  1. **Backend Sync (`kernel-os/src/wedding/`):**
     - `models/Wedding.ts`: Added `venueSetting` (`palace_fort | beach_resort | hills_garden | temple_heritage | city_banquet`, default `city_banquet`), `sacredCrest`, and `hostDesignRequest` (`{ themeKey, sacredCrest, venueSetting, note, requestedAt, requestedByName, status: 'pending' | 'published' }`).
     - `models/CommunityTonePack.ts` & `services/demoWeddingSeeder.ts`: Expanded seeded system `ThemePreset` records to all **9** religion/tradition themes (`royal_rajasthani`, `south_indian_gold`, `heritage_courtyard`, `jain_sangam`, `anand_karaj`, `classic_nikah`, `christian_grace`, `minimal_ivory`, `modern_dark`), kept backward-compatible aliases (`classic_nikah_anand`, `pastel_floral`), added `pack_christian_grace`, and mapped `recommendedThemeKey` + `recommendedSacredCrest` across all community tone packs.
     - `routes/index.ts` & `routes/guestPortalRoutes.ts`: Returned public-safe `venueSetting`, `sacredCrest`, and `tonePackKey` on `GET /api/wedding/:slug/public-invite` and guest portal endpoints.
     - `routes/hostRoutes.ts`: Added `GET /weddings/by-slug/:slug` and `POST /weddings/:weddingId/design-request` (emitting `host.design_requested` to Planner), and enriched `GET /weddings/:weddingId/dashboard` with ceremonies, presets, `familyCodeJoins`, `venueSetting`, `sacredCrest`, and `hostDesignRequest`.
     - `routes/plannerRoutes.ts`: Added `GET /agency`, `GET /weddings/by-slug/:slug`, `PATCH /weddings/:weddingId/theme-design` (publishes theme/ceremony skins/crest/destination setting, invalidates slug cache, approves pending `hostDesignRequest`, and broadcasts `wedding.theme_published`), plus live list endpoints (`households`, `rooms`, `pickups`, `groups`, `crew-passes`).
     - `routes/crewOfflineRoutes.ts`: Added `POST /api/wedding/crew/sync` alias alongside `POST /api/wedding/crew/:passToken/sync`.
     - `scripts/stressTestWeddingBackend.ts`: Added Suite 12H asserting all 9 seeded themes, Host design request, Planner theme publish, and updated `/public-invite` fields.
  2. **Expanded 9 Shaadi Themes & Destination Place Accents (`web/src/weds/lib/themeEngine.ts`, `web/src/components/weds/themes/`):**
     - Added 4 bespoke dynamically imported themes (`HeritageCourtyardCover`, `JainSangamCover`, `AnandKarajCover`, `ChristianGraceCover`) alongside the existing 5 themes (`RoyalRajasthaniCover`, `SouthIndianGoldCover`, `ClassicNikahCover`, `MinimalIvoryCover`, `ModernDarkCover`) in `ThemeCoverLoader.tsx` (0 KB unused theme bloat).
     - Added lightweight inline SVG `<DestinationHorizonAccent />` (`< 2 KB`) and interactive `<ThemeMobilePreviewFrame />` supporting live ceremony-phase switching across all 9 themes.
  3. **World A — Wedding Planner B2B OS Console (`web/src/components/weds/planner/`, `web/src/app/weds/planner/page.tsx`, `web/src/app/weds/[slug]/planner-live/page.tsx`):**
     - Independently built in Tharo B2B OS visual language (zero imports from Salon/Clinic/Developer/CP):
       - `PlannerAgencyHub.tsx`: OTP login, entitlement credit status, multi-wedding cards, 1-Click Demo Wedding launch + Reset Demo Data, Preview as Guest/Host links, and slide-over Create Wedding drawer with religion auto-suggestion.
       - `PlannerLiveWorkspace.tsx` (server RBAC guard requiring `PLANNER`): Left vertical nav sidebar, Pinned Live Event Control Bar (`Auto`, `Pin`, `+15m/+30m/+45m` Delay with Isolate/Cascade toggle, `Rain Swap`, `Live Now`, `Mark Ended`), Overview & Readiness Radar, Split Retention controls, Post-Wedding Memories switch, and live SSE refresh.
       - Modular operational tabs: `PlannerThemeDesignTab.tsx` (9-theme studio + Host request approval + mobile preview), `PlannerHouseholdsTab.tsx` (cool-slate right inspector + CSV/XLSX staging importer + Caterer/Hotel/Pickup/Hamper XLSX exports + `familyInviteCode` copy/reset/cap + Host invite), `PlannerCommsAndTriageTab.tsx` (Strict Zero-Audio Inbound Reply Triage with `Open in WhatsApp` + Custom Grouped WhatsApp Composer with dry-run preview), and `PlannerLogisticsTab.tsx` (Visual Room Grid + Reveal Lock + Bulk/Auto-Suggest/Swap/Publish + Pickup Auto-Cluster + 72h Crew Pass generator).
  4. **World B — Calm Shaadi-Styled Host View (`web/src/components/weds/host/HostCelebrationView.tsx`, `web/src/app/weds/[slug]/host/page.tsx`):**
     - Server-side RBAC guard allowing `HOST` & `PLANNER` (redirecting `GUEST` → `/<slug>/timetable`).
     - Celebratory Shaadi aesthetic (zero B2B ERP tables): Celebration Snapshot (per-ceremony headcounts + Jain/Veg/Kids splits + Blessings wall), Live Family & Arrival Feed (`familyInviteCode` joins + pickups + SSE updates), dedicated `Theme & Design` studio (9 themes + sacred crest live phone preview + `host_draft` custom invite uploader + Request/Approve Design), Read-Only Rooms + family preference notes, 1-Tap Pre-Broadcast E-Sign Proof Approval, 72h `family_helper` link generator, and Preview as Guest toggle.
  5. **72-Hour Offline Crew PWA (`web/src/weds/lib/crewOfflineVault.ts`, `web/src/components/weds/crew/CrewOfflineDeskView.tsx`, `web/src/app/weds/[slug]/crew/[passToken]/page.tsx`, `web/src/app/weds/[slug]/crew/page.tsx`):**
     - High-contrast PIN-unlocked mobile desk checklists (`airport_desk`, `hotel_desk`, `bts_uploader`, `family_helper`) persisting offline taps in IndexedDB (`weds_crew_<weddingId>`) and auto-replaying idempotently via `POST /api/wedding/crew/:passToken/sync` upon reconnect, plus direct presigned BTS upload lane.
- **Verification Results (Observed 2026-12-03):**
  - `kernel-os`: `npm run type-check`, `npm run build`, and `npx ts-node src/wedding/scripts/stressTestWeddingBackend.ts` — **All 12/12 suites passed (`exit 0`)**, including Suite 12H (9 themes, `venueSetting`/`sacredCrest`, Host Design Request, Planner Theme Publish).
  - `web`: `npx tsc --noEmit` and `npm run build` (Next.js 16.4.6 Turbopack) — **Passed (`exit 0`)** across all 13 `/weds/*` routes and native `ƒ Proxy (Middleware)`.
  - Static Isolation Audit: Zero imports from Salon/Dental/Clinic/Developer/CP components inside `web/src/app/weds/`, `web/src/components/weds/`, or `web/src/weds/`; zero `fonts.googleapis.com` runtime calls; zero WhatsApp audio downloads.
- **Why:** Complete the full end-to-end Layer 3 Wedding OS rollout across Planner, Host, Guest, and Offline Ground Crew personas with all 9 religion/tradition Shaadi themes and destination place accents.


---

## Entry 006 — 2026-12-03 — Wedding Theme Craft & Creative-Team Extensible `WeddingThemePlugin` Architecture

- **Who:** User + AI Coding Assistant
- **What Changed:**
  1. **Backend Dynamic Theme Engine & Designer Overrides (`kernel-os/src/wedding/`):**
     - `models/ThemePreset.ts`: Added `religionTag`, `defaultCrest`, and `isActive` (default `true`, indexed) so themes are managed dynamically in MongoDB.
     - `models/Wedding.ts`: Added optional designer override fields (`customCrestUrl`, `customCoverBannerUrl`, `customPaletteOverrides`) alongside `venueSetting`, `sacredCrest`, and `hostDesignRequest`.
     - `routes/adminThemeRoutes.ts` & `routes/index.ts`: Mounted `POST /api/wedding/admin/theme-presets` (idempotent upsert, protected by Planner session or `x-wedding-admin-key`) and `GET /api/wedding/admin/theme-presets` so creative teams can register new themes in `tharo_wedding_os` with zero backend schema changes.
     - `routes/plannerRoutes.ts`, `routes/hostRoutes.ts`, `routes/index.ts`, & `routes/guestPortalRoutes.ts`: Replaced hardcoded theme allowlists with dynamic active `ThemePreset` MongoDB validation (`isActive: { $ne: false }`), added designer override persistence in `PATCH /planner/weddings/:weddingId/theme-design`, and returned `customCrestUrl`, `customCoverBannerUrl`, `customPaletteOverrides`, `venueSetting`, and `sacredCrest` in `/public-invite`, Host dashboard, and Guest portal endpoints.
     - `scripts/stressTestWeddingBackend.ts`: Added Suite 12I asserting `POST /api/wedding/admin/theme-presets` upsert, dynamic `400` rejection of unregistered themes, dynamic acceptance of custom DB themes + designer overrides, and public-invite payload delivery.
  2. **Typed `WeddingThemePlugin` Contract, `THEME_REGISTRY` & Creative-Team Starter Kit (`web/src/components/weds/themes/`):**
     - Created `contract.ts` (`WeddingThemePlugin`: `key`, `label`, `religionTag`, `defaultCrest`, `tokens`, `ceremonySkins`, `ThemeFrame`, `InviteCoverSkin`, `CeremonyCardSkin`), `registry.ts` (single dynamic `import()` `THEME_REGISTRY` map — 0 KB unused theme bloat), and `sharedPrimitives.tsx` (`TactilePaperFrame` with `< 1 KB` inline SVG cotton/silk/velvet grain + `1px` outer / `4px` inset metallic borders & 9 ornamental corner flourishes, `CoupleMonogramCrest` with `customCrestUrl` override + SVG fallback, `DesignerBannerMedia`, `CeremonyAttireSwatches`, `BaseLuxuryCeremonyCard`, `mergeDesignerTokens`).
     - Added `_starter_template/` (`index.ts`, `ThemeFrame.tsx`, `InviteCoverSkin.tsx`, `CeremonyCardSkin.tsx`) + `README.md` documenting how designers duplicate the template, plug in custom SVGs/tokens, and register themes without touching OTP auth, RBAC, or IndexedDB.
  3. **Luxury Indian Wedding Visual Craft Across All 9 `WeddingThemePlugin` Modules (`web/src/components/weds/themes/plugins/`):**
     - Built all 9 plugins directly inside the contract (`royal_rajasthani.tsx`, `south_indian_gold.tsx`, `heritage_courtyard.tsx`, `jain_sangam.tsx`, `anand_karaj.tsx`, `classic_nikah.tsx`, `christian_grace.tsx`, `minimal_ivory.tsx`, `modern_dark.tsx`) with bespoke `< 5 KB` inline SVG architectural arches/emblems, bilingual sacred headers (`|| श्री गणेशाय नमः ||`, `|| शुभ मुहूर्तम् ||`, `|| शुभ विवाह ||`, `|| जय जिनेन्द्र ||`, `ੴ ਸਤਿ ਨਾਮੁ`, `بِسْمِ اللهِ الرَّحْمٰنِ الرَّحِيْمِ`), auto-generated couple initials monogram crests, authentic Indian invite storytelling flow, and destination venue line-art stamps.
     - Updated `ThemeCoverLoader.tsx` to load via `THEME_REGISTRY` with designer palette/asset overrides, upgraded `GuestTimetableView.tsx` to render plugin `CeremonyCardSkin` + visual **Ceremony Attire Palette Swatches** (`CeremonyAttireSwatches`), and updated `PlannerThemeDesignTab.tsx` & `ThemeMobilePreviewFrame.tsx` to surface dynamically registered DB themes + live Designer Overrides.
- **Verification Results (Observed 2026-12-03):**
  - `kernel-os`: `npm run type-check`, `npm run build`, and `npx ts-node src/wedding/scripts/stressTestWeddingBackend.ts` — **All 12/12 suites (including Suite 12I) passed (`exit 0`)**.
  - `web`: `npx tsc --noEmit` and `npm run build` (Next.js 16.4.6 Turbopack) — **Passed (`exit 0`)** in 2.5s compile / 5.0s TypeScript check.
  - Static Audit: Zero cross-vertical imports, zero `fonts.googleapis.com` calls, zero heavy raster assets.
- **Why:** Elevate all 9 Indian wedding themes to tactile luxury digital stationery while giving the creative team a clean, zero-schema-change plugin architecture to ship new bespoke themes independently.


---

## Entry 007 — 2026-12-04 — Event Planner OS (`wedding_os`) Integration into Tharo Core 4-Zone macOS 26 Tahoe Shell (Salon OS Parity)

- **Who:** User + AI Coding Assistant
- **What Changed:**
  1. **Backend Dev-Mode Auto-Bootstrap & Ceremony CRUD (`kernel-os/src/wedding/`):**
     - `services/authService.ts` & `routes/authRoutes.ts`: Added `devBootstrapPlannerSession()` and `POST /api/wedding/auth/dev-bootstrap` (strictly blocked with `403` in `NODE_ENV === 'production'`; in local dev mints `wed_planner_sid` for `Tharo Royal Events — Dev Studio` and ensures the 40-household Udaipur Demo Wedding is ready so switching to Event Planner OS from bottom-left Settings works with zero login wall).
     - `routes/plannerRoutes.ts`: Added `POST /weddings/:weddingId/ceremonies` and `PATCH /weddings/:weddingId/ceremonies/:ceremonyId` (emitting `ceremony.status_changed` on `WeddingEventBus` for live Guest/Host SSE sync).
     - `scripts/stressTestWeddingBackend.ts`: Added Suite 12J validating `dev-bootstrap` and ceremony create/update CRUD.
  2. **5th Vertical Registration in Tharo Core 4-Zone Tahoe Shell (`web/src/`):**
     - `config/verticals/weddingConfig.tsx` (NEW), `config/verticals/index.ts`, `config/verticals/types.ts`, `types/index.ts`, `context/BranchContext.tsx`, `hooks/useAdaptiveWorkspaceLayout.ts`: Registered `wedding_os` (**Event Planner OS**) with 11 pages across 4 grouped sidebar sections (`Wedding Workspace`, `Guest & Ceremony Management`, `Experience & Design`, `Hospitality & Logistics`) and `#wedding-os-workspace` adaptive layout tracking.
     - `components/layout/FloatingNavRail.tsx`, `components/layout/UtilitySidePanels.tsx`, `app/page.tsx`: Added **Event Planner OS** into the bottom-left Settings gear OS switcher alongside Salon OS, Clinic OS, Broker OS, and Developer OS (including Demo Wedding reset and `Apply to All 5 OSes`), grouped collapsible sidebar rail, URL query/localStorage persistence (`?vertical=wedding_os&subtab=...`), and shared Top Platform Bar (`Header.tsx`: WhatsApp, Automate, Connectors, Wallet, Suggestions, Search `⌘K`, Pipo AI, Notifications).
     - `components/widgets/WidgetRegistry.ts`, `components/widgets/DashboardWidgetGrid.tsx`, `app/api/widgets/telemetry/route.ts`: Registered 8 modular Event Planner Bento dashboard widgets (`wedding_confirmed_guests`, `wedding_room_readiness`, `wedding_reply_triage`, `wedding_ceremony_pulse`, `wedding_readiness_radar`, `wedding_catering_dietary`, `wedding_pickup_batches`, `wedding_host_approvals`) fed by live MongoDB Wedding OS telemetry.
  3. **Unified macOS 26 Tahoe Planner Workspace (`web/src/components/weds/planner/`):**
     - Created `WeddingPlannerHubView.tsx` (matching `SalonHubView.tsx` 1:1 with `DM_Sans` + `Plus_Jakarta_Sans` Dashboard greeting hero, Active Wedding `SalonSelect` switcher, quick connected **Guest Invite** & **Host View** links, `Hide/Show Widgets` toggle pill, live SSE updates, dev auto-bootstrap + production OTP fallback), `WeddingPortfolioView.tsx`, `WeddingLiveControlView.tsx`, `WeddingCeremoniesView.tsx`, `WeddingRetentionArchiveView.tsx`, and `StandaloneTahoePlannerShell.tsx`.
     - Upgraded `PlannerHouseholdsTab.tsx`, `PlannerThemeDesignTab.tsx`, `PlannerCommsAndTriageTab.tsx`, and `PlannerLogisticsTab.tsx` to full Obsidian Dark + Adaptive Daylight Tahoe parity (`SalonKpiStrip`, `SalonToolbarBar`, `SalonSegmentedControl`, `SalonSelect`, `SalonSplitInspector` with `surface="slate"`, `<ListChecks />` row actions, zero native `<select>`, zero emojis).
     - Unified `/weds/planner/page.tsx` and RBAC-guarded `/weds/[slug]/planner-live/page.tsx` onto `StandaloneTahoePlannerShell` so `weds.tharo.tech` subdomain deployment shares the exact same Tahoe Planner UI.
  4. **Public Invitation Website "Confirm Your Availability" CTAs & Login Sheet (`web/src/components/weds/guest/PublicInviteExperience.tsx`):**
     - Kept full public invitation cover first (zero upfront login wall, zero private data leaks) while adding celebratory **"Confirm Your Availability"** CTAs in the top bar and mid-invitation hero opening a theme-matched slide-up modal/sheet with `EnterCelebrationLoginCard` (Unified OTP + Family Invite Code) without losing scroll position.
- **Verification Results (Observed 2026-12-04):**
  - `kernel-os`: `npm run type-check`, `npm run build`, and `npx ts-node src/wedding/scripts/stressTestWeddingBackend.ts` — **All 12/12 suites (including Suite 12J) passed (`exit 0`)**.
  - `web`: `npx tsc --noEmit` — **Passed (0 errors, `exit 0`)**; `npm run build` (Next.js 16.4.6 Turbopack) — **Passed (`exit 0`)** across all 27 app routes including `/`, `/api/widgets/telemetry`, `/weds/planner`, and `/weds/[slug]/*`.
  - Static Audit: Zero native `<select>`, zero `window.confirm`/`alert`, zero `fonts.googleapis.com` runtime calls in active Tahoe Planner views; zero regressions to Salon OS, Clinic OS, Broker OS, or Developer OS; `DEPLOYMENT_CHANGELOG.md` untouched.
- **Why:** Integrate Event Planner OS cleanly as Tharo Core's 5th vertical inside the 4-Zone macOS 26 Tahoe Shell with Salon OS UI/UX parity while preserving live Planner ↔ Host ↔ Guest ↔ 72h Crew PWA sync and independent `weds.tharo.tech` subdomain deployment readiness.


---

## Entry 008 — 2026-12-04 — Baraati-Style Rich Demo Wedding Data, Triage Route Fix & Strict Cross-Vertical Branch Isolation

- **Who:** User + AI Coding Assistant
- **What Changed:**
  1. **Fixed Broken Triage Route & Empty Data Hydration (`web/src/components/weds/planner/WeddingPlannerHubView.tsx` & `PlannerCommsAndTriageTab.tsx`):**
     - Fixed `/planner/weddings/:id/triage` → `/planner/weddings/:id/replies/triage` and switched the 7-call loader from fail-all `Promise.all` to `Promise.allSettled`, fixing the root cause where every operational array (`households`, `rooms`, `triage`, `groups`, `pickups`, `crewPasses`) stayed empty.
     - Fixed `WeddingPlannerHubView.tsx` Bento widget field mappings (`visibility`, `batchLabel`, `driverName`, `vehiclePlate`, `memberStops`) so Dashboard widgets display live counts cleanly.
  2. **Baraati-Grade Rich Indian Wedding Demo Seeder (`kernel-os/src/wedding/services/demoWeddingSeeder.ts` & `inboundReplyService.ts`):**
     - Expanded `seedDemoWeddingData` (strictly inside isolated `tharo_wedding_os` MongoDB — zero overlap with Salon, Clinic, Broker, or Developer OS):
       - **5 Ceremonies:** Private Family Pithi & Mayra (`Gate 1` private), Sunset Mehendi & Folk Hi-Tea, Sangeet Gala & Sufi Cocktails, Safai, Baraat & Sacred Pheras (`Solemn Ritual`), and Grand Reception & Dawat-e-Khas.
       - **40 Indian Households (`Bride` & `Groom` sides):** Realistic confirmed/partial/pending/declined mix (`25` confirmed, `4` partial, `8` pending, `3` declined with blessing notes), multi-generation elder accessibility flags, Jain/Veg/Non-Veg dietary tags, flight (`6E-2045`, `AI-471`) & train (`12964 Mewar Exp`) legs, and **4 Saved Broadcast Groups** (`Bride Side VIPs & Elders`, `Groom Side Baraatis`, `Private Haldi Inner Circle`, `Pending RSVP Gentle Reminder`).
       - **15 Rooms (`6` Published + `6` Reveal-Lock Drafts + `3` Available)** with VIP/elderly host notes, **4 Pickup Batches**, and **2 Active 72h Offline Crew Passes** (PIN `1234`).
       - **All 5 Reply Triage Buckets Populated (`Audio`, `Text`, `Follow-Up`, `Unlinked`, `No Reply`):** Enriched `getPlannerReplyTriage()` so household triage items include matched `replyId`, `textBody`, `voiceMeta`, and `whatsappOpenLink` for 1-click Apply RSVP.
     - Auto-upgrades older sparse demo seeds via `ensureDemoWeddingForAgency()` when no `GuestGroup`s exist yet (only when Demo Wedding is visible).
  3. **Strict Cross-Vertical Branch Isolation (`web/src/context/BranchContext.tsx`):**
     - Added an automatic cross-vertical guard when `activeVertical !== 'dental'` so stale clinic branches (`ABC Clinic Calicut` / `branch_calicut`) from prior views or Next.js Fast Refresh are immediately replaced with `Tharo Royal Events — Udaipur`.
- **Verification Results (Observed 2026-12-04):**
  - `kernel-os`: `npm run type-check`, `npm run build`, and `stressTestWeddingBackend.ts` (**All 12/12 suites passed, `exit 0`**).
  - Live Proxy API Test (`http://localhost:3000/api/wedding/*`): Verified `CEREMONIES=5 HH=40 ROOMS=15 GROUPS=4 BATCHES=4 CREW=2` and `TRIAGE audio=2 text=5 followUp=7 unlinked=2 noReply=8`.
  - `web`: `npx tsc --noEmit` & `npm run build` (**Passed, `exit 0`** across all 27 routes).
- **Why:** Eliminate empty planner screens, ensure zero cross-vertical data mixing with other OS workspaces, and give Planners a realistic Baraati-style interactive demo across every Planner, Host, Guest, and Crew view.


---

## Entry 009 — 2026-12-04 — Complete Wedding OS Surface Isolation & "Our Number vs Your Own Number" WhatsApp Sender Architecture

- **Who:** User + AI Coding Assistant
- **What Changed:**
  1. **Dual WhatsApp Sender Architecture (`Our Number: Wedding Invite` vs `Your Own Number: Couple/Studio Brand`):**
     - Added [WeddingTopBarViews.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTopBarViews.tsx) (`WeddingConnectorsView`) modeled after the dual-card comparison UX:
       - **Our Number (Start Today):** Instant verified `"Wedding Invite"` (`+91 98765 43210 ~Wedding Invite`) with live WhatsApp chat-list + tap-profile previews, zero Meta waiting period or SIM setup.
       - **Your Own Number (Your Brand):** Couple/studio branded display name (e.g. `"Ananya Weds Kabir"`), custom phone number, chat-list + profile-tap live preview, and CoEx team hand-reply support.
       - Active sender state syncs live to both `WeddingWhatsAppChatsView` and `PlannerCommsAndTriageTab` (`Wedding Broadcasts`).
  2. **100% Isolated Wedding Top-Bar Views (`web/src/components/weds/planner/WeddingTopBarViews.tsx` & `web/src/app/page.tsx`):**
     - Whenever `activeVertical === 'wedding_os'`, top-bar tabs open **only Event Planner OS views backed strictly by `/api/wedding/planner/*`** (leaving Salon OS, Clinic OS, Broker OS, and Developer OS 100% untouched):
       - **Chats** → `WeddingWhatsAppChatsView` (40 household WhatsApp threads + unlinked triage numbers + zero-audio voice metadata + 1-click Apply RSVP).
       - **Contacts** → `WeddingPlannerHubView` (`households` module).
       - **Templates** → `WeddingTemplatesView` (Official Invite, Haldi Gate 1, Room Reveal, Chauffeur Pickup, Gentle RSVP Nudge, Post-Wedding Memories).
       - **Broadcast** → `WeddingPlannerHubView` (`wedding_comms` Grouped Composer).
       - **Connectors** → `WeddingConnectorsView` (`Our Number vs Your Own Number` + Wedding `.ics`, Vault, Zero-Audio webhook cards).
       - **Automate** → `WeddingAutomationsView` (7d RSVP nudge, 45m pickup clustering, Room Reveal Lock, 10d/45d retention toggles).
       - **Suggestions** → `WeddingSuggestionsView` (live Wedding readiness actions).
  3. **Isolated Notification Center & Global `⌘K` Command Search (`useNotificationManager.ts`, `NotificationDrawer.tsx`, `CommandSearchModal.tsx`, `verticalWhatsAppPresets.ts`, `page.tsx`):**
     - Scoped notification persistence under `tharo_custom_notifications_wedding_os_v1` with Wedding-only default alerts and Wedding Test Notifications (`Verma Parivar`), ignoring core tenant CRM SLA alerts and `ClientResolutionAlertBanner`/`NextStepPopup` while `activeVertical === 'wedding_os'`.
     - Scoped `CommandSearchModal` (`⌘K`) in `wedding_os` to query only Wedding OS Households & Planner modules cleanly omitting Clinic/Real Estate/CRM records.
- **Verification Results (Observed 2026-12-04):**
  - `web`: `npx tsc --noEmit` & `npm run build` (**Passed — 0 errors, `exit 0` across all 27 routes**).
  - Zero regression risk to Salon OS, Clinic OS, Broker OS, or Developer OS (`activeVertical !== 'wedding_os'` routes unchanged); `DEPLOYMENT_CHANGELOG.md` untouched, nothing committed/pushed.
- **Why:** Ensure Event Planner OS behaves as a clean, standalone Wedding-only operating system inside Tharo Core with zero leakage of Clinic/Salon contacts, chats, templates, or notifications, while enabling instant `"Wedding Invite"` vs `"Your Own Number"` WhatsApp sender switching.


---

## Entry 010 — 2026-12-04 — Full Salon OS / macOS 26 Tahoe UI/UX Parity Upgrade for Event Planner OS (Zero Cross-Vertical Side Effects)

- **Who:** User + AI Coding Assistant
- **What Changed:**
  1. **Shell, Floating Header & Scoped Workspace CSS (`WeddingPlannerHubView.tsx`, `web/src/app/globals.css`):**
     - Upgraded `WeddingPlannerHubView.tsx` to match `SalonHubView.tsx` 1:1: `.salon-tahoe-canvas` outer wrapper, `<TahoeDelegatedTooltips />`, Dashboard floating `.salon-tahoe-header` (`ResizeObserver`-measured `dashboardHeaderHeight + 12` top padding), `MotionConfig`/`AnimatePresence` `DM_Sans` (`22px/26px`) + `Plus_Jakarta_Sans` (`13.5px/15px`) greeting hero, sub-module frosted bar (`bg-white/75 dark:bg-[#121215]/80 backdrop-blur-xl border-b`, `text-xl sm:text-2xl font-bold`), `.salon-tahoe-control-pill` buttons, and `#wedding-os-workspace` body container.
     - Appended strictly `#wedding-os-workspace`-scoped 1px table hairline & 2-column baseline alignment rules to `web/src/app/globals.css` without touching any existing Salon, Dental, Broker, or Developer selector.
  2. **3-Pane Split Workspace, Dynamic Pagination & Table/Card Views (`PlannerHouseholdsTab.tsx`, `WeddingCeremoniesView.tsx`, `PlannerLogisticsTab.tsx`, `WeddingPortfolioView.tsx`):**
     - Added `useSalonFilterController`, `<SalonAdaptiveFilterDrawer>` (with collapsible `SalonFilterDisclosureSection`s), `<SalonFiltersToggleButton />`, `useSalonDynamicPageSize` + `paginateSalonItems` + inline `<SalonListPagination />` (`1–N of M < >`), and `<SalonToolbarOverflowMenu />` (`Table View` vs `Card Grid`) across `Households & CSV`, `Ceremonies & Timetable`, `Rooms & Reveal Lock`, and `All Weddings`.
     - Upgraded tables (`data-tahoe-grid-table="true"`) with centered `<th>`, `@container` labeled column merging, and `<ListChecks />` row actions, plus canonical `rounded-2xl p-4 bg-white dark:bg-[#14151a]` card grids with `mt-auto pt-2.5 border-t`.
  3. **Calm Tahoe Surface & Button Token Consistency (`WeddingLiveControlView.tsx`, `PlannerCommsAndTriageTab.tsx`, `PlannerThemeDesignTab.tsx`, `WeddingRetentionArchiveView.tsx`, `WeddingTopBarViews.tsx`):**
     - Replaced noisy `bg-emerald-600`, mixed dark buttons, and uppercase badge clutter with calm `.salon-tahoe-control-pill` secondary actions and `bg-teal-700`/`bg-teal-600` primary actions, standardized cards on `bg-white dark:bg-[#14151a]`, added search + `<SalonListPagination />` to `Reply Triage` and `Wedding WhatsApp Inbox`, and wrapped all 5 isolated top-bar views (`Chats`, `Templates`, `Connectors`, `Automate`, `Suggestions`) in `.salon-tahoe-canvas` + frosted header chrome.
- **Verification Results (Observed 2026-12-04):**
  - **Vertical Isolation (`git status --short`):** Confirmed zero modifications in `web/src/components/salon/`, `web/src/components/dental/`, `web/src/components/broker/`, or `web/src/components/developer/`.
  - **Static Rule Audit:** Verified zero `<select>`, `window.confirm`, `window.alert`, or `bg-emerald-600` across all 10 updated Wedding Planner Tahoe views.
  - **TypeScript & Build:** `cd web; npx tsc --noEmit && npm run build` passed (`0` TS errors, `exit 0` across all 27 routes).
  - **Live HTTP Routes (`localhost:3000`):** Verified `WEDDING_HTTP=200`, `SALON_HTTP=200`, and `STANDALONE_HTTP=200`.
- **Why:** Bring Event Planner OS (`wedding_os`) to pixel-for-pixel Salon OS / macOS 26 Tahoe UI/UX craft and layout responsiveness while guaranteeing zero disturbance to all sibling verticals.


---

## Entry 011 — 2026-12-04 — Full Salon OS Parity & Mobile/Tablet/Desktop Ergonomics for Chats, Templates, Broadcast, Automate, Connectors & Suggestions

- **Who:** User + AI Coding Assistant
- **What Changed:**
  1. **Mobile/Tablet/Desktop WhatsApp Chats (`WeddingWhatsAppChatsView.tsx`, `page.tsx`):**
     - Matched `ChatsView.tsx` Liquid Glass sibling tray & `.sidebarGlass*` / `.rowCard*` / `.chatCanvasSalonLight` + `.chatCanvasDark` wallpaper layout.
     - Added automatic `< md` single-column stack with Back-arrow navigation (`mobileOpenKey`), hiding the mobile bottom navigation dock inside active chat conversations (`onMobileThreadOpenChange`), touch-friendly quick-reply footer (`min-h-[40px]`), 1-tap `Apply Attending` / `Declined` RSVP controls, and Zero-Audio voice note metadata bubbles.
  2. **3-Column Responsive Wedding Templates Studio (`WeddingTopBarViews.tsx`):**
     - Rebuilt `WeddingTemplatesView` to match `TemplatesView.tsx`: left collapsible `SalonAdaptiveFilterDrawer` (`Template Category`, `Approval Status`, `Sort By`), `<SalonToolbarBar>` with `<SalonListPagination />` + `Table | Grid` view toggle, custom Wedding template creator, right `SalonSplitInspector` (`surface="slate"`) featuring live WhatsApp phone mockup preview, and 1-click handoff into `WeddingBroadcastView` Studio (`onSelectForBroadcast`).
  3. **Salon-Parity Wedding Broadcast Pipeline + Studio (`WeddingBroadcastView.tsx`, `PlannerCommsAndTriageTab.tsx`, `page.tsx`):**
     - Added full `Pipeline | Studio` mode switcher, 4 `SalonKpiCard` widgets with `Show/Hide Widgets`, left filter drawer + table/grid toggle + right analytics/relaunch inspector on `Pipeline`, and dual-pane composer with curated template loader, dynamic variable tokens, live WhatsApp phone preview showing active sender (`Wedding Invite` vs Own Brand), and real `/messages/custom/preview`, `/messages/custom/send`, and `/messages/invites` execution on `Studio`.
  4. **Visual Automation Studio, Connectors & Readiness Suggestions (`WeddingTopBarViews.tsx`):**
     - Rebuilt `WeddingAutomationsView` with left playbook library drawer, subtle dotted canvas, responsive node-pipeline cards (`vertical` on phone, `horizontal` on tablet/desktop), active/paused switches, and right `SalonSplitInspector` timing configuration.
     - Rebuilt `WeddingConnectorsView` matching `ConnectorsView.tsx` (`All | WhatsApp Senders | Guest Sync | Privacy Vault`) + non-blocking right `SalonSplitInspector` housing the interactive `Our Number ("Wedding Invite")` vs `Your Own Number (Couple Brand)` previews and form.
     - Rebuilt `WeddingSuggestionsView` matching `SuggestionsView.tsx` with a 5-card `Workspace Readiness` bar, recommended next actions, and quick playbooks.
- **Verification Results (Observed 2026-12-04):**
  - **Vertical Isolation (`git status --short`):** Zero changes in `web/src/components/salon/`, `dental/`, `broker/`, `developer/`, `chats/ChatsView.tsx`, `templates/`, `broadcast/`, `automation/`, `connectors/`, or `suggestions/`.
  - **Static Audit (`Select-String`):** Zero `<select>`, `window.confirm`, `window.alert`, or `bg-emerald-600` hits across all new/updated Wedding files.
  - **TypeScript & Production Build:** `cd web; npx tsc --noEmit && npm run build` passed (`0` errors, `exit 0` across all 27 routes).
- **Why:** Make Event Planner OS's shared top-bar suite (`Chats`, `Templates`, `Broadcast`, `Automate`, `Connectors`, `Suggestions`) look, feel, and respond across phones, tablets, and desktops just like Salon OS without touching any other vertical.


---

## Entry 012 — 2026-12-04 — Dev-Mode Unlimited Credits Fix, SaaS Plan Switcher & Customized Extra Event Credits

- **Who:** User + AI Coding Assistant
- **What Changed:**
  1. **Root Cause Fixed (`authService.ts`, `plannerRoutes.ts`, `WeddingPortfolioView.tsx`):**
     - `devBootstrapPlannerSession()` previously passed mismatched fields (`planTier`, `weddingCreditsRemaining`) instead of `AgencySchema` fields (`planType`, `eventCreditsRemaining`), causing MongoDB to store `0` credits and `WeddingPortfolioView` to read `0`.
     - Fixed dev studio agency provisioning and `/agency` hydration (when `NODE_ENV !== 'production'`) to set and auto-heal `planType: 'pro_agency'`, `eventCreditsRemaining: 25`, `maxActiveWeddings: 100`, `maxGuestsPerWedding: 2500`, and allowed creating additional free **Dev Demo Sandbox** weddings (`isDemo: true`) cleanly in non-production mode.
  2. **Plan & Customized Extra Event Credits API (`Agency.ts`, `entitlementService.ts`, `plannerRoutes.ts`):**
     - Added `'custom_plan'` to `WeddingPlanType` in `Agency.ts`.
     - Added `upgradeAgencyPlanOrCustomCredits()` and `POST /api/wedding/planner/agency/plan` supporting:
       - **1-Event Plan (`single_event`):** Sets / adds `1` Wedding Credit (`350` guests), accurately showing `1 Wedding Credit` and decrementing `1 -> 0` on wedding creation.
       - **Season Pack (`season_pack`):** Adds `+5` Wedding Credits (`600` guests).
       - **Agency Pro (`pro_agency`):** Adds `+15` Wedding Credits (`100` active weddings, `2,500` guests).
       - **Customized Event Top-Up (`add_custom_events`):** Allows increasing capacity by any custom count (`+1` to `+100` events) plus selectable guest limit (`250 / 500 / 1,000 / 2,500`).
       - **Dev Top-Up (`dev_topup`):** Non-production-only (`403` in prod) `+10` dev credit grant for testing.
  3. **Plan & Custom Credits Inspector UI (`WeddingPortfolioView.tsx`, `WeddingPlannerHubView.tsx`):**
     - Wired **Wedding Credits** KPI card, toolbar credit pill, and overflow menu item (`Plan & Custom Credits`) to a `SalonSplitInspector` (`surface="slate"`) featuring Plan Cards, Custom Event `- / +` stepper (`+1/+3/+5/+10` presets + guest cap picker), and Dev Mode quick test/top-up controls.
     - Updated Create New Wedding drawer to show live remaining credits, free Dev Demo Sandbox toggle (dev only), and 1-click jump to Plan/Custom upgrades when credits hit `0`.
- **Verification Results (Observed 2026-12-04):**
  - `kernel-os`: `stressTestWeddingBackend.ts` (**All 12/12 suites passed, `exit 0`, 150 guests**).
  - Live API Flow (`localhost:3000/api/wedding/planner/agency*`): `DEV_MODE=True INIT_CREDITS=25 SINGLE_EVENT=1 CUSTOM_PLUS3=4 RESTORED_DEV=25`.
  - `web`: `npx tsc --noEmit && npm run build` (**Passed, `exit 0` across all 27 routes**).
- **Why:** Unblock wedding creation in development mode immediately while giving deployed planners transparent per-event credit tracking, standard tiered plans (`1-Event` = `1` credit), and customized event expansion.


---

## Entry 013 — 2026-12-04 — Bento Dashboard Widgets, Templates & Operations Surface 1:1 Salon OS Parity

- **Who:** User + AI Coding Assistant
- **What Changed:**
  1. **Dedicated Wedding OS Bento Widgets (`web/src/components/widgets/WeddingBentoWidgets.tsx`):**
     - Created `WeddingBentoWidgets.tsx` (1:1 visual parity with `SalonBentoWidgets.tsx`, reusing `SalonBentoCharts.tsx` and `SalonBento.module.css` read-only without touching Salon OS):
       - `wedding_readiness_radar`: Editorial **Operational Spotlight** hero card (`spotlightTeal` / `spotlightBlue` / `spotlightPurple`) with multi-slide switcher, `SpotlightInteractiveBars`, `spotlightSubTile` KPI tiles, and jump actions.
       - `wedding_confirmed_guests`: `HeroMultiSegmentRing` RSVP breakdown (`Confirmed HH`, `Pending RSVP`, `Declined`) with interactive hover callouts.
       - `wedding_room_readiness`: `ConcentricRadialRings` showing `Published`, `Draft Lock`, and `Open Inventory` percentages with leader lines.
       - `wedding_reply_triage` & `wedding_ceremony_pulse`: `FocusedCapsuleBarChart` displaying channel triage and ceremony timeline slots.
       - `wedding_catering_dietary`: `ProportionalPillTrack` splitting Pure Veg, Jain, and Non-Veg confirmed plates.
       - `wedding_pickup_batches` & `wedding_host_approvals`: `SegmentedSpeedometerGauge` gauges paired with recessed `.innerTile` status cards.
     - Wired `WeddingBentoWidgets` strictly to `vertical === 'wedding_os'` across `DashboardWidgetGrid.tsx`, `WidgetWrapper.tsx`, `WidgetCardContent.tsx`, and `EditWidgetsModal.tsx` (also labeled `'Event Planner OS'` cleanly in the Widget Gallery), plus enriched `weddingLiveWidgets` telemetry in `WeddingPlannerHubView.tsx`.
  2. **`WeddingTemplatesView` 1:1 Parity (`WeddingTopBarViews.tsx` & `weddingTopBarShared.ts`):**
     - Added the 4-card `SalonKpiStrip` with `MicroGradientRing` and `MicroProportionalTrack` (`Meta Approved`, `Category Mix`, `Custom Drafts`, `Active Sender`).
     - Added category icon squircles (`w-9 h-9` / `w-7 h-7`), `.salon-tahoe-table-shell` 6-column table (`Template`, `Category`, `Lang`, `Status`, `Vars & Est. Fee`, `Actions`), `.salon-tahoe-grid-card` + `.salon-tahoe-inset-well` with inline highlighted `{{variable}}` token chips, Est. Meta fee (`₹0.13` Utility / `₹0.88` Invite), `Duplicate` & custom `Delete` (`deleteCustomWeddingTemplate`) actions, and an interactive **Live Token Simulator** inside the right preview phone inspector.
  3. **Wedding Operations Surfaces & KPIs:**
     - Applied `.salon-tahoe-table-shell`, `.salon-tahoe-grid-card`, `.salon-tahoe-inset-well`, and `MicroGradientRing` / `MicroProportionalTrack` KPI visuals across `PlannerHouseholdsTab.tsx`, `WeddingCeremoniesView.tsx`, `PlannerLogisticsTab.tsx`, `WeddingPortfolioView.tsx`, `WeddingLiveControlView.tsx`, `PlannerCommsAndTriageTab.tsx`, `WeddingRetentionArchiveView.tsx`, `PlannerThemeDesignTab.tsx`, `WeddingBroadcastView.tsx`, and `WeddingTopBarViews.tsx`.
- **Verification Results (Observed 2026-12-04):**
  - `git status --short`: **Zero** modified files in `web/src/components/salon/`, `dental/`, `broker/`, `developer/`, `templates/`, `broadcast/`, `automation/`, `connectors/`, `suggestions/`, `SalonBentoWidgets.tsx`, or `SalonBentoCharts.tsx`.
  - `web`: `npx tsc --noEmit && npm run build` (**Passed, `exit 0` across all 27 routes**).
  - Live HTTP check: `200` on `/?vertical=wedding_os&subtab=dashboard`, `templates`, `households`, `ceremonies`, `rooms`, and `/?vertical=salon&tab=templates`.
- **Why:** Eliminate the fallback widget and plain card/template gaps so Event Planner OS renders the same Bento telemetry charts, optical Liquid Glass surfaces, and Template management tools as Salon OS without affecting any other vertical.


---

## Entry 014 — 2026-12-04 — iPhone 18 Pro Hardware Chassis for Guest Theme & WhatsApp Mobile Previews

- **Who:** User + AI Coding Assistant
- **What Changed:**
  - Created [IPhone18ProFrame.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/themes/IPhone18ProFrame.tsx): Grade 5 titanium outer bezel, side hardware pins (Action Button, Vol `+/-`, Power, Camera Control), uniform `5px` OLED display border with concentric corner radii (`46px` -> `43.5px` -> `38.5px`), compact micro Dynamic Island pill + `9:41` / 5G / Wi-Fi / Battery iOS status bar, and bottom Home Indicator.
  - Updated [ThemeMobilePreviewFrame.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/themes/ThemeMobilePreviewFrame.tsx) (shared across Planner `Theme & Design` and Host Portal `Theme` studio), [PlannerThemeDesignTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerThemeDesignTab.tsx) (added clean sticky viewport scroll constraint so the full frame renders unclipped), [WeddingBroadcastView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingBroadcastView.tsx), and `WeddingTemplatesView` in [WeddingTopBarViews.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTopBarViews.tsx).
- **Verification Results (Observed 2026-12-04):**
  - `web`: `npx tsc --noEmit && npm run build` (**Passed, `exit 0` across all 27 routes**).
  - Live HTTP routes (`theme_design`, `templates`, `wedding_comms`): **all `200`**.
- **Why:** Upgrade the mobile preview mockups from the older thick black bezel & notch to a realistic modern **iPhone 18 Pro** silhouette.


---

## Entry 015 — 2026-12-04 — Salon-Grade Wedding Chats CRM & Interactive Wax-Seal Invitation Experience

- **Who:** User + AI Coding Assistant
- **What Changed:**
  1. **Wedding WhatsApp Chats Upgraded to 3-Pane Salon OS Parity ([WeddingWhatsAppChatsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingWhatsAppChatsView.tsx)):**
     - **3rd Pane Family CRM Dossier Drawer (`isDossierOpen`):** Displays Family Invite Code (`Reset` + `Copy Portal Link`), Members & Veg/Jain/Non-Veg Dietary Tags, Assigned Hotel Rooms with live **Reveal Lock Publish** (`POST /rooms/publish`), Pickup Batch & Driver telemetry, Coordinator Notes, and **Unlinked Number -> Household Conversion** (`POST /households/import/commit`).
     - **Salon Header Controls:** Clickable contact title toggling Dossier, **Desk Assignment (`SalonSelect`)**, **In-Conversation Message Search**, **Direct `tel:` Call link**, and **Mark Resolved / Reopen** status tracking.
     - **Floating Glass Composer Tools:** `+` Quick Actions Popover (*Quick Snippets*, *Wedding Templates* with live variable substitution, *Guest Flows*, and *Pipo Smart Reply Draft*), `<Lock />` **Private Internal Team Note** mode, **`WhatsAppEmojiPicker`**, dual **Cloud API (`POST /messages/custom/send`)** + **`WA App` (`wa.me`)** send actions, and chronological message history.
  2. **Luxury Indian Invitation Enhancements Inspired by The Private Wedding App ([WeddingEnvelopeSeal.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/WeddingEnvelopeSeal.tsx), [PublicInviteExperience.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/PublicInviteExperience.tsx), [ThemeMobilePreviewFrame.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/themes/ThemeMobilePreviewFrame.tsx), [PlannerThemeDesignTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerThemeDesignTab.tsx)):**
     - **Interactive Wax-Seal Envelope Opener:** Embossed couple-monogram wax seal medallion and corner heritage filigree synced automatically to `--wed-*` theme tokens (`sessionStorage` remembered after open, replayable via top bar `Seal` button, and previewable inside the iPhone 18 Pro `Wax Seal` tab).
     - **Multi-Day Celebration Showcase & Digital QR Pass:** Highlights multi-day Indian functions (Haldi, Mehendi, Sangeet, Sacred Vows, Reception) + Veg/Jain plate & shuttle sync right on the invite cover alongside a **Digital Invite QR & WhatsApp Share Modal**.
- **Verification Results (Observed 2026-12-04):**
  - `git status --short`: **Zero** changes in `web/src/components/chats/ChatsView.tsx`, `salon/`, `dental/`, `broker/`, or `developer/`.
  - `web`: `npx tsc --noEmit && npm run build` (**Passed, `exit 0` across all 27 routes**).
  - Live HTTP routes (`?vertical=wedding_os&tab=chats`, `subtab=theme_design`, `/weds`, `/weds/<slug>`): confirmed reachable (`200`).
- **Why:** Equip Wedding OS planners with Salon OS's rich CRM chat workflow while bringing luxury embossed Indian wax-seal envelope reveals and multi-function clarity to the public guest invitation.


---

## Entry 016 — 2026-12-04 — Invite Tiers, Sahparivar Scope, Per-Ceremony Split RSVP, Strict Seat Cap, Virtual Moments Viewer & Culture-Aware Hospitality Configurator

- **Who:** User + AI Coding Assistant
- **What Changed:**
  1. **Zero-Hardcoding RSVP & Culture-Aware Suggestion Registry (`kernel-os/src/wedding/`):**
     - Added dynamic `inviteTiers` and `rsvpConfig` (`dietaryOptions`, `beverageConfig`, `enableChauviharOption`, `questions`, `allowMomentsViewerSharing`, `momentsViewerCapPerHousehold`) to [Wedding.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Wedding.ts), plus `rsvpOverrides` (`skipRsvp`, `pureVegOnly`, `barDisabled`, `customMealLabel`) to [Ceremony.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Ceremony.ts).
     - Created deterministic 1-click preset catalog (`jain_strict`, `pure_veg_marwari_gujarati`, `north_indian_fusion`, `muslim_nikah`, `south_indian_coastal`, `christian_grace`, `custom_blank`) in [rsvpSuggestionRegistry.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/data/rsvpSuggestionRegistry.ts).
  2. **Invite Scope, Strict Physical Seat Cap & Separate `MOMENTS_VIEWER` Role:**
     - Extended [Household.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Household.ts) with `inviteTierId`, `inviteScope` (`individual` | `couple` | `sahparivar` | `named_only`), `customGreetingSuffix`, `invitedSeatCap` synced cleanly with `maxMembersCap`, `momentsViewerCode` (`BTS-...` 6-hex collision-safe generator), `member.beverageChoice`, and `member.rsvpAnswers`.
     - Upgraded [ceremonyStateService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/ceremonyStateService.ts), [authService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/authService.ts), [index.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/index.ts), and [guestPortalRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/guestPortalRoutes.ts): explicit `invitedCeremonyIds` strictly filter both visible ceremonies and hero theme; `familyInviteCode` rejects over-cap (`409`) and `individual`/`named_only` (`403`) joins; virtual `MOMENTS_VIEWER` (`0` seats) grants read-only access strictly to non-private Moments while blocking `/timetable`, `/my-stay`, `/guestlist`, `/logistics`, RSVP, and uploads (`403`).
     - Updated [householdImportExportService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/householdImportExportService.ts) with tier-aware CSV/XLSX staging/commit, split RSVP updates that preserve travel-only saves, dynamic catering rollups (`totalAttendingPax`, `chauviharCount`, `dietaryTotals`, `beverageTotals`), and formula-safe sanitized dynamic export columns.
  3. **Planner, Host, Bento & Guest Portal UI (`web/src/components/weds/` & `WeddingBentoWidgets.tsx`):**
     - Added [WeddingInviteConfigPanel.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingInviteConfigPanel.tsx) inside [PlannerHouseholdsTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerHouseholdsTab.tsx), manual `+ Add Household` & Inspector scope/tier editing, ceremony `rsvpOverrides` & Gate 1 checklist in [WeddingCeremoniesView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingCeremoniesView.tsx), dynamic catering metrics in [WeddingPlannerHubView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPlannerHubView.tsx), [WeddingBentoWidgets.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/widgets/WeddingBentoWidgets.tsx), and [HostCelebrationView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/host/HostCelebrationView.tsx) (`Guest Split` tab + SSE live sync).
     - Upgraded [EnterCelebrationLoginCard.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/EnterCelebrationLoginCard.tsx), [PublicInviteExperience.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/PublicInviteExperience.tsx), [GuestBottomNavShell.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestBottomNavShell.tsx), [GuestMomentsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestMomentsView.tsx), [GuestTimetableView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestTimetableView.tsx), and [GuestMyStayView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestMyStayView.tsx) with per-ceremony split RSVP, dynamic Planner-configured dietary/beverage/question controls, member-selectable ID/ticket uploads, non-mutating travel saves, and strict `invitedSeatCap` + `MOMENTS_VIEWER` route guards.
- **Verification Results (Observed 2026-12-04):**
  - `kernel-os`: `npx tsc --noEmit && npm run build && npx tsx src/wedding/scripts/stressTestWeddingBackend.ts` (**All 13 suites passed cleanly, `exit 0`**).
  - `web`: `npx tsc --noEmit && npm run build` (**Passed, `exit 0` across all 27 routes**).
- **Why:** Deliver zero-hardcoded, culture-aware wedding hospitality configuration and strict physical/virtual RBAC gating without touching any other Tharo OS vertical.


---

## Entry 017 — 2026-12-05 — Environment-Aware Portal Links, Live Gate-1 `.ics` Feed Endpoint & Planner Guest-Preview Routing

- **Who:** User + AI Coding Assistant
- **What Changed:**
  1. **Live Gate-1–Filtered `/:slug/calendar.ics` Feed ([index.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/index.ts), [route.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/weds/[slug]/calendar.ics/route.ts), [WeddingTopBarViews.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTopBarViews.tsx)):**
     - Added `GET /api/wedding/:slug/calendar.ics` and Next.js proxy route `/weds/[slug]/calendar.ics` (`weds.tharo.tech/<slug>/calendar.ics`) serving RFC 5545 `text/calendar` with `delayMinutes` and Rain Backup venue sync.
     - Strictly enforces Gate 1 privacy (unauthenticated public fetches include only non-private `!c.isPrivate` ceremonies; `?token=`, guest cookies, and `?householdId=` planner previews resolve exact tier/ceremony scope; `isDemo: true` returns `404` to public; `MOMENTS_VIEWER` receives `403`).
     - Added live `Copy Feed URL` + `Download .ics` actions inside the Connectors `.ics` drawer in [WeddingTopBarViews.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTopBarViews.tsx).
  2. **Environment-Aware Portal Links & LAN Clipboard Reliability ([routing.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/weds/lib/routing.ts), [WeddingWhatsAppChatsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingWhatsAppChatsView.tsx), [WeddingBroadcastView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingBroadcastView.tsx), [PublicInviteExperience.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/PublicInviteExperience.tsx), [GuestMyStayView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestMyStayView.tsx)):**
     - Added `buildWeddingAbsoluteUrl()` (using active origin + `/weds/<slug>` on `localhost` / LAN IP / tunnel, and `https://weds.tharo.tech/<slug>` in production/SSR) and `copyTextSafe()` (clipboard API + `execCommand` fallback for HTTP mobile LAN browsers).
     - Eliminated hardcoded `https://weds.tharo.tech/...` link generation and fixed missing `/weds/` base path in WhatsApp/QR share links.
  3. **Planner Household Inspection & Guest-Preview Flow ([PlannerHouseholdsTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerHouseholdsTab.tsx), [g/[token]/page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/weds/[slug]/g/[token]/page.tsx), [useGuestPortalData.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/useGuestPortalData.ts), [GuestBottomNavShell.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestBottomNavShell.tsx), [GuestTimetableView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestTimetableView.tsx), [host/page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/weds/[slug]/host/page.tsx)):**
     - Added `Newest Added` household sort and auto-selected newly created households in the Right Inspector with an explicit Demo Sandbox notice under `Preview Household Guest Link`.
     - Fixed Planner `Preview Household Guest Link` (`Enter Wedding Portal`) to preview that exact household's `/timetable?householdId=...`, `/my-stay`, `/moments`, and `.ics` feed cleanly without bouncing back to `/planner-live`, while keeping Demo vs Real isolation and non-demo production security untouched.
- **Verification Results (Observed 2026-12-05):**
  - `kernel-os`: `npx tsc --noEmit && npm run build && npx tsx src/wedding/scripts/stressTestWeddingBackend.ts` (**All 13 suites including Suite 13f live `.ics` tier & `MOMENTS_VIEWER` check passed, `exit 0`**).
  - `web`: `npx tsc --noEmit && npm run build` (**Passed, `exit 0` across all 28 routes including `/weds/[slug]/calendar.ics`**).
- **Why:** Eliminate local development & mobile LAN testing friction across all Wedding OS portals and links without mixing Demo/Real data, weakening production security, or modifying other OS verticals.


---

## Entry 018 — 2026-12-05 — Configurable Planner & Host Contingencies, Automated WhatsApp Reminders & Post-RSVP Device Calendar Sync

- **Who:** User + AI Coding Assistant
- **What Changed:**
  1. **Zero-Hardcoding Ceremony Contingencies & Live Adjustments (`kernel-os/src/wedding/`):**
     - Extended [Ceremony.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Ceremony.ts) with `contingencies[]` (`ICeremonyContingencyPlan`), `activeContingencyId`, `activeNoticeReason`, `activeChangeNote`, and `icsSequence`.
     - Added deterministic 1-click `CONTINGENCY_SUGGESTION_PRESETS` (`weather_indoor`, `afternoon_heat`, `sound_curfew`, `baraat_ritual_delay`, `crowd_overflow`, `vip_elder_comfort`) in [rsvpSuggestionRegistry.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/data/rsvpSuggestionRegistry.ts) and exposed them on `GET /planner/rsvp-suggestions`.
     - Replaced hardcoded `"Rain Backup"` / `"Rain Swap"` across [ceremonyStateService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/ceremonyStateService.ts), [WeddingCeremoniesView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingCeremoniesView.tsx), [WeddingLiveControlView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingLiveControlView.tsx), [PlannerLiveWorkspace.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerLiveWorkspace.tsx), [WeddingPlannerHubView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPlannerHubView.tsx), [WeddingTopBarViews.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTopBarViews.tsx), [contract.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/themes/contract.ts), and [sharedPrimitives.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/themes/sharedPrimitives.tsx), and enabled **both Planner and Host** (`POST /host/weddings/:weddingId/ceremonies/override` in [hostRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/hostRoutes.ts) & [HostCelebrationView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/host/HostCelebrationView.tsx)) to edit/activate any contingency or timing update live.
  2. **Automated Dual WhatsApp Reminder Loops & Strict Dev/Prod Safety ([messagingOrchestrator.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/messagingOrchestrator.ts), [adapters/index.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/adapters/index.ts), [householdImportExportService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/householdImportExportService.ts), [plannerRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/plannerRoutes.ts)):**
     - Syncs **`T-2h` ceremony prep reminders (`prep_t2h`)** automatically with Split RSVP (`submitGuestRsvp`), queues **`D-7` / `D-2` pending invitation nudges (`rsvp_nudge`)** (auto-cancelled once RSVP is confirmed/declined, re-validated in `dispatchDueWeddingMessageJobs`), and queues priority-1 **live WhatsApp updates (`delay_alert` / `venue_swap`)** strictly to Gate 1 + Gate 2 attending households when `notifyAttendingGuests` is checked.
     - Added `/reminders/sync`, `/reminders/log`, and `/reminders/dispatch-now` endpoints; in `isDemo: true` or non-production without WABA credentials, `resolveMessagingAdapter()` safely routes to `MockMessagingAdapter` (`zero live sends` / zero mixing in production `NODE_ENV === 'production'`).
  3. **Post-RSVP Phone Calendar Reminders (`VALARM` + `SEQUENCE` + `attendingOnly=1`) ([GuestCalendarPromptModal.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestCalendarPromptModal.tsx), [GuestTimetableView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestTimetableView.tsx)):**
     - Updated `buildHouseholdIcsCalendar()` and `.ics` routes (`index.ts`, `guestPortalRoutes.ts`, `calendar.ics/route.ts`) with `SEQUENCE`, `LAST-MODIFIED`, `TRIGGER:-PT60M` / `-PT15M` native `VALARM` reminders, and `?attendingOnly=1`.
     - Added [GuestCalendarPromptModal.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestCalendarPromptModal.tsx) automatically prompting guests right after confirming attendance (`webcal://` Apple subscription, `.ics` alarm download, and 1-tap Google Calendar quick-add).
- **Verification Results (Observed 2026-12-05):**
  - `kernel-os`: `npx tsc --noEmit && npm run build && npx tsx src/wedding/scripts/stressTestWeddingBackend.ts` (**All 13 suites including Suite 13g configurable contingencies, Host live adjustments, `VALARM`/`SEQUENCE` `.ics`, and WhatsApp reminder queue/dispatch passed cleanly, `exit 0`**).
  - `web`: `npx tsc --noEmit && npm run build` (**Passed, `exit 0` across all 28 routes**).
- **Why:** Give Planner, Host, and Guest seamless dual WhatsApp + Phone Calendar reminders and zero-hardcoded live contingency control while keeping Demo/Dev testing strictly isolated from Production.


---

## Entry 019 — 2026-12-05 — Gate 0–3 Hardening, Zero-Hardcoding Config, Crew Check-In Re-Sync & Archive RBAC

- **Who:** User + AI Coding Assistant
- **What Changed:**
  1. **Zero-Hardcoding Gate & Reminder Configuration ([Wedding.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Wedding.ts), [Ceremony.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Ceremony.ts), [rsvpSuggestionRegistry.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/data/rsvpSuggestionRegistry.ts), [plannerRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/plannerRoutes.ts), [WeddingInviteConfigPanel.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingInviteConfigPanel.tsx), [WeddingCeremoniesView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingCeremoniesView.tsx)):**
     - Extended `IWeddingRsvpConfig` with `prepReminderEnabled` (default `true`), `prepReminderLeadMinutes` (default `120`, `15–360`), `gate3TravelFilterEnabled` (default `true`), `transitBufferMinutes` (default `45`, `0–360`), and `minAttendanceWindowMinutes` (default `60`, `0–180`), persisted via `PATCH /weddings/:weddingId/invite-config` (`markModified('rsvpConfig')` + automated reminder re-sync).
     - Added per-ceremony optional `customPrepLeadMinutes` (`15–360`, inheriting wedding default when `undefined` without heuristic bugs) and `strictStartTime` (`boolean`, default `false` for strict Muhurat / Baraat start cutoffs) on `Ceremony`, persisted on `POST/PATCH /ceremonies` with Planner UI controls.
  2. **Centralized Gate 0–3 Engine, Physical Check-In Bypass & Crew Re-Sync ([ceremonyGates.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/utils/ceremonyGates.ts), [messagingOrchestrator.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/messagingOrchestrator.ts), [pickupClusterService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/pickupClusterService.ts), [ceremonyStateService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/ceremonyStateService.ts), [householdImportExportService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/householdImportExportService.ts)):**
     - Created pure `evaluateCeremonyGates()` covering Gate 0 (`MOMENTS_VIEWER`), global `prepReminderEnabled`, Gate 1 (`invitedCeremonyIds` + `isPrivate`), Gate 2 (`attending` or optional `includePending` for venue/contingency switches), and Gate 3 (`gate3TravelFilterEnabled`, physical check-in bypass via `Room.visibility === 'checked_in'` or `pickupStatus === 'picked_up' | 'dropped'`, `strictStartTime`, `transitBufferMinutes`, `minAttendanceWindowMinutes`, and `delayMinutes`).
     - Triggered `syncHouseholdPrepReminders()` automatically when Crew offline sync (`pickup_picked_up`, `pickup_dropped`, `room_checked_in`) marks a household arrived/checked-in, and fixed `syncHouseholdPrepReminders()` to re-activate previously Gate-3-cancelled (`status: 'cancelled'`) future `prep_t2h` jobs back to `'queued'`.
     - Updated `submitGuestRsvp()` to replace existing `travelLegs` matching `direction` instead of pushing duplicate legs, preventing stale arrival timestamps.
  3. **Archive RBAC Guard, Broadcast Per-Member Gate Filter & Host/Planner/Guest Diagnostics ([guestPortalRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/guestPortalRoutes.ts), [hostRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/hostRoutes.ts), [WeddingLiveControlView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingLiveControlView.tsx), [PlannerLiveWorkspace.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerLiveWorkspace.tsx), [WeddingBroadcastView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingBroadcastView.tsx), [HostCelebrationView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/host/HostCelebrationView.tsx), [GuestMyStayView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestMyStayView.tsx)):**
     - Enforced Gate 0 (`403 FORBIDDEN_FOR_MOMENTS_VIEWER`) and Gate 1 (`403 GATE1_NOT_INVITED`) on `GET /portal/:slug/me/ceremony-zip/:ceremonyId` and surfaced calm `travelGateNotices` on `GET /portal/:slug/me`.
     - Added optional `ceremonyId` + `ceremonyGateMode` (`gate1_invited | gate2_attending | full_3_gate`) per-member Gate filtering in Broadcast preview/send (`skippedCounts` / `skippedSamples`), `includePendingForVenueAlert` toggle & `gateDiagnostics` telemetry across Planner and Host live control views, Demo/Live mode badge in Host View, and pre-filled Household vs Member arrival replacement in `GuestMyStayView`.
- **Verification Results (Observed 2026-12-05):**
  - `kernel-os`: `npx tsc --noEmit && npm run build && npx tsx src/wedding/scripts/stressTestWeddingBackend.ts` (**All 13 Phase 1.5 suites including Suite 13h Gate 0–3 hardening, crew check-in re-queue, and archive RBAC passed cleanly, `exit 0`**).
  - `web`: `npx tsc --noEmit && npm run build` (**Passed, `exit 0` across all 28 routes**).
- **Why:** Close all Gate 0–3 edge cases, remove timing/buffer hardcoding across Planner/Host/Guest/Crew flows, and prevent duplicate arrival legs or unauthorized ceremony ZIP access without touching any non-Wedding OS files.


---

## Entry 020 — 2026-12-05 — Cross-Device Built-In WhatsApp Sync, DB-Persisted WABA/Templates/Campaigns, CoEx Echoes & Wedding Search Hardening

- **Who:** User + AI Coding Assistant
- **What Changed:**
  1. **Cross-Device Built-In WhatsApp Chats (`MessageJob` + `InboundReply` + SSE Live Stream) ([Household.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Household.ts), [messagingOrchestrator.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/messagingOrchestrator.ts), [inboundReplyService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/inboundReplyService.ts), [plannerRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/plannerRoutes.ts), [weddingTopBarShared.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/weddingTopBarShared.ts), [WeddingWhatsAppChatsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingWhatsAppChatsView.tsx)):**
     - Replaced `localStorage`-only WhatsApp chat bubbles and CRM metadata with server-persisted MongoDB storage: added `chatDeskTag`, `chatResolved`, and `internalChatNotes[]` on `Household`, plus `GET /planner/weddings/:weddingId/chats/timeline`, `POST /planner/weddings/:weddingId/chats/send` (immediate Cloud API / Demo simulator dispatch + internal desk notes on RSVP updates), and `PATCH /planner/weddings/:weddingId/households/:householdId/chat-meta`.
     - Added Meta **CoEx (`smb_message_echoes` / `is_echo`)** ingestion across [interfaces.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/adapters/interfaces.ts), [MockMessagingAdapter.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/adapters/messaging/MockMessagingAdapter.ts), [webhookRouter.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/core/webhook/webhookRouter.ts) (Wedding-isolated branch), and [inboundReplyService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/inboundReplyService.ts) with 60s Redis-cached `wed:pid:` isolation and `Household`-matched multi-agency attribution.
     - Fixed member display name rendering (`m.fullName || m.name`) and clarified unlinked WhatsApp Web deep-link sending in [WeddingWhatsAppChatsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingWhatsAppChatsView.tsx).
  2. **MongoDB WABA Senders, Templates, Broadcast Campaigns, Cron Worker & Auth/Security Fixes ([Agency.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Agency.ts), [WeddingTemplate.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/WeddingTemplate.ts), [server.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/server.ts), [WeddingTopBarViews.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTopBarViews.tsx), [WeddingBroadcastView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingBroadcastView.tsx), [WeddingPlannerHubView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPlannerHubView.tsx), [PlannerAgencyHub.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerAgencyHub.tsx), [PlannerLiveWorkspace.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerLiveWorkspace.tsx)):**
     - Eliminated `localStorage`-only storage for WABA sender config, custom WhatsApp templates, broadcast campaign history, and Automation playbooks: added `GET/PATCH /planner/waba-config` (never exposes raw `accessToken`; returns `hasAccessToken` + last-4 `accessTokenMask` and preserves existing token on partial updates), `GET/POST/DELETE /planner/templates` (`WeddingTemplate` model), and `GET /planner/weddings/:weddingId/campaigns` (`MessageJob` aggregation).
     - Bound Automation playbooks (`auto_prep`, `auto_pickup`, retention metrics) directly to MongoDB `wedding.rsvpConfig` (`PATCH /invite-config` + `POST /reminders/sync`).
     - Added non-overlapping 60s `dispatchDueWeddingMessageJobs(50)` worker in [server.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/server.ts) (skipped in `NODE_ENV === 'test'`, `.unref()` + in-flight mutex + `try/catch` around `initWeddingConnection()`), exponential retry backoff (`attempts * 60s` + lock clear) in `messagingOrchestrator.ts`, and `wed:slug:` cache invalidation fix on `/invite-config`.
     - Fixed Planner OTP production login schema mismatch (`purpose: 'planner_auth'`, `identifier`, `identifierType`, `challengeId`, `role: 'planner'`), fixed `triage.noReplyYet` & active `CrewPass` (`!p.revokedAt` & `expiresAt`) counts in `WeddingPlannerHubView.tsx`, fixed `eventCreditsRemaining`/`planType` fields & `SalonSelect` replacements in `PlannerAgencyHub.tsx` and `PlannerLiveWorkspace.tsx`.
  3. **Wedding OS Search Buttons, Global Search & Standalone Shortcut ([CommandSearchModal.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/layout/CommandSearchModal.tsx), [Header.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/layout/Header.tsx), [StandaloneTahoePlannerShell.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/StandaloneTahoePlannerShell.tsx), [PlannerHouseholdsTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerHouseholdsTab.tsx), [WeddingCeremoniesView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingCeremoniesView.tsx), [PlannerLogisticsTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerLogisticsTab.tsx)):**
     - Fixed Wedding OS branch in `CommandSearchModal.tsx` (`h.householdName` search target query without salutation prefix, `dev-bootstrap` 401 retry, full `weddingFeatures`, member/ceremony/room matching, direct `tharo:wedding-search-select` handoff) with non-Wedding verticals untouched.
     - Added global `⌘K` / `Ctrl+K` shortcut and full `subTab` navigation mapping inside `StandaloneTahoePlannerShell.tsx`, plus member/message matching in `WeddingWhatsAppChatsView` and `pickupSearch` toolbar bar in `PlannerLogisticsTab`.
- **Verification Results (Observed 2026-12-05):**
  - `kernel-os`: `npx tsc --noEmit && npm run build && npx tsx src/wedding/scripts/stressTestWeddingBackend.ts` (**All 13 suites including Suites 13h, 13i, and 13j WABA masking/token preservation, Templates CRUD, DB Campaigns, CoEx echo webhook, & retry backoff passed cleanly, `exit 0`**).
  - `web`: `npx tsc --noEmit && npm run build` (**Passed, `exit 0` across all 28 routes**).
  - Scope verification (`git status --short`): Zero edits inside `salon/`, `dental/`, `broker/`, or `developer/` verticals.
- **Why:** Replace fragile `localStorage` hacks with real MongoDB/SSE multi-device sync across Wedding Chats, Senders, Templates, Broadcasts, Automations, and Search while keeping non-Wedding OS verticals untouched.


---

## Entry 021 — 2026-12-05 — Post-`origin/develop` Merge Alignment: AES-256-GCM Token Encryption, Fail-Closed Prod Secrets & Golden Gate Mobile Dock Clearance

- **Who:** User + AI Coding Assistant
- **What Changed:**
  1. **Safe Merge With `origin/develop` (`4bf8d6a`, backup at `backup/wedding-entry-020`):**
     - Merged teammate's latest `origin/develop` commits (`3b95587`, `96a06ab`, `6db8c2f`, `fd8a28a`) while preserving 100% of Wedding OS alongside Cashfree PG v6, DoubleTick sync, BYOK AI Studio, mobile flow builder, searchable split-view settings, and Golden Gate mobile dock/notifications.
  2. **AES-256-GCM Encryption at Rest for Wedding WABA Tokens ([plannerRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/plannerRoutes.ts), [messagingOrchestrator.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/messagingOrchestrator.ts), [MetaWhatsAppWeddingAdapter.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/adapters/messaging/MetaWhatsAppWeddingAdapter.ts), [stressTestWeddingBackend.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/scripts/stressTestWeddingBackend.ts)):**
     - Mirroring `core/security/secretCrypto.ts`, `PATCH /planner/waba-config` encrypts incoming `accessToken` values with `encryptSecret()` (`enc:v1:...`), preserves/upgrades stored tokens on partial updates, and decrypts via `decryptSecret()` in `formatSafeWabaConfig()` (last-4 mask only), `dispatchDueWeddingMessageJobs`, `sendWeddingChatMessage`, and `MetaWhatsAppWeddingAdapter`.
     - Extended Suite 13j in `stressTestWeddingBackend.ts` to assert MongoDB stores `enc:v1:...` ciphertext and never plaintext tokens.
  3. **Fail-Closed Production Secrets ([webhookRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/webhookRoutes.ts), [weddingAuth.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/middleware/weddingAuth.ts)):**
     - Guarded `META_WEBHOOK_VERIFY_TOKEN`, `CRON_SECRET`, and `WEDDING_JWT_SECRET` so `NODE_ENV === 'production'` fails closed (`403`/`503`/explicit error) when env secrets are unconfigured instead of falling back to dev strings.
  4. **Golden Gate Mobile Dock Clearance & Chat Swipe Guard ([WeddingPlannerHubView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPlannerHubView.tsx), [WeddingWhatsAppChatsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingWhatsAppChatsView.tsx), [WeddingTopBarViews.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTopBarViews.tsx), [WeddingBroadcastView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingBroadcastView.tsx), [PlannerAgencyHub.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerAgencyHub.tsx), [page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/page.tsx)):**
     - Added mobile `pb-24 lg:pb-*` dock clearance across embedded (`!standaloneMode` / `!embedded`) Wedding views and safe-area bottom spacing on the floating chat composer, plus updated `insideChatThread` in [page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/page.tsx#L1035) to check `activeVertical === 'wedding_os' && weddingMobileChatOpen` so open chat swipes never accidentally change tabs.
- **Verification Results (Observed 2026-12-05):**
  - `kernel-os`: `npx tsc --noEmit && npm run build && npx tsx src/wedding/scripts/stressTestWeddingBackend.ts` (**All 13 suites including Suite 13j AES-256-GCM encryption assertions passed cleanly, `exit 0`**).
  - `web`: `npx tsc --noEmit && npm run build` (**Passed, `exit 0` across all 28 routes**).
- **Why:** Keep Wedding OS security and mobile UX in lockstep with `origin/develop` upgrades without touching Salon, Clinic/Dental, Broker, or Developer OS.

## Entry 022 — 2026-12-05 — Core/Salon Omnichannel Parity (P0 + P1 Items 1–7, Strictly Wedding OS Only)

- **Who:** User + AI Coding Assistant
- **What Changed:**
  1. **Next-Step Floating Guide, Suggestions Telemetry Engine & Gear Quick Tools ([useSuggestionsEngine.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/suggestions/useSuggestionsEngine.ts), [NextStepPopup.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/suggestions/NextStepPopup.tsx), [UtilitySidePanels.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/layout/UtilitySidePanels.tsx), [page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/page.tsx), [WeddingTopBarViews.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTopBarViews.tsx)):**
     - Scoped every shared-file integration strictly inside `activeVertical === 'wedding_os'`. Added live Wedding OS telemetry fetcher (`/api/wedding/planner/*`), Wedding sub-tab deep-link dispatch (`tharo:wedding-navigate`), floating `<NextStepPopup>` + `Show/Hide Floating Guide` + `Auto-Surface` `TahoeSwitch`, `Recommended | Done | Dismissed` action queue + interactive Wedding playbooks in `WeddingSuggestionsView` (zero hardcoded `|| 2`/`|| 6`/`|| 8` counts), and **Wedding Studio Tools** quick-jump menu inside the GearPopover.
  2. **Templates Authoring, Meta Linting & Oct 2026 India Pricing ([WeddingTemplate.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/WeddingTemplate.ts), [messagingOrchestrator.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/messagingOrchestrator.ts), [plannerRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/plannerRoutes.ts), [weddingTopBarShared.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/weddingTopBarShared.ts), `WeddingTemplatesView`):**
     - Extended `WeddingTemplate` & `POST /planner/templates` with Edit-by-`id`, `AUTHENTICATION` category, `headerType` (`NONE`/`TEXT`), `headerText`, `footerText`, and up to 3 `buttons` (`QUICK_REPLY | URL | PHONE_NUMBER`).
     - Added Meta Oct 2026 India ex-GST rate card (`₹0.8631` Marketing, `₹0.1150` Utility/Auth + explicit 18% GST breakdown), policy linter warnings, Language `<SalonSelect>`, `<PanelLeftClose />`, `<TahoeConfirmPopover>` two-step delete, `Template | 24h Open Window` preview switcher, and `<SalonNoticeToast>`.
  3. **Broadcast Scheduling, Inline Groups & Funnel Audit ([WeddingBroadcastView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingBroadcastView.tsx), `GET /weddings/:weddingId/campaigns/:campaignId`):**
     - Added inline segment group creation (`POST /groups`), `SalonDatePicker` + `SalonTimePicker` scheduled broadcasts (`scheduledFor`), Meta Oct 2026 India pricing + 18% GST forecast, pre-send `<TahoeConfirmPopover>`, `<PanelLeftClose />`, `<SalonNoticeToast>`, removed `line-clamp-1`/`line-clamp-2`, and upgraded the Right Split Inspector with live Delivery Funnel (`Targeted/Delivered/Read/Queued/Skip/Fail`), 250-row recipient audit list, CSV export, and 1-click Smart Retargeting.
  4. **Automation Studio Run Logs & Dry-Run Gate 0–3 Tester (`WeddingAutomationsView` in [WeddingTopBarViews.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTopBarViews.tsx)):**
     - Fixed dead disclosure toggle, added `<PanelLeftClose />`, `<SalonNoticeToast>`, Execution Run Logs (`GET /reminders/log`), and interactive Dry-Run Gate 0–3 Household Tester (`POST /messages/custom/preview`).
  5. **Connectors Security & Webhook Setup (`WeddingConnectorsView` in [WeddingTopBarViews.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTopBarViews.tsx)):**
     - Added secret `Eye`/`EyeOff` toggle, Meta Cloud API Webhook setup & copy card (`/api/webhook`), `<TahoeSwitchRow>` CoEx control, `<SalonValidationPopover>`, loading skeleton/retry fallback, and `<SalonNoticeToast>`.
  6. **WhatsApp Chats Window, Scheduling & Slash Snippets ([WeddingWhatsAppChatsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingWhatsAppChatsView.tsx), `POST /chats/send` `scheduledFor`):**
     - Added Desk Owner filter strip, live `24h Free Window` countdown header indicator, `1-Click Export Thread` (`.txt`), Scheduled 1:1 WhatsApp messaging (`SalonDatePicker` + `SalonTimePicker` -> `scheduledFor` queued in `MessageJob`), `/snippets` inline autocomplete (`Tab` / click), Column 3 **Pipo Family Brief** summary card, and `<SalonNoticeToast>`.
  7. **Automated Verification ([stressTestWeddingBackend.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/scripts/stressTestWeddingBackend.ts)):**
     - Added **Suite 13k** asserting extended `WeddingTemplate` create + edit, `GET /campaigns/:campaignId` funnel & recipient audit rows, and `POST /chats/send` future `scheduledFor` job persistence.
- **Verification Results (Observed 2026-12-05):**
  - `kernel-os`: `npx tsc --noEmit && npm run build && npx tsx src/wedding/scripts/stressTestWeddingBackend.ts` (**All Phase 1.5 suites including Suite 13k passed, `exit 0`**).
  - `web`: `npx tsc --noEmit && npm run build` (**Passed, `exit 0` across all 28 routes**).
  - `git status --short`: **Zero modifications outside Wedding OS and strictly `activeVertical === 'wedding_os'`-guarded shared files**.
- **Why:** Bring Wedding OS templates, broadcasts, automations, connectors, chats, suggestions, and gear quick-tools to full omnichannel feature parity with Core/Salon while maintaining strict vertical isolation and Oct 2026 India Meta pricing accuracy.

## Entry 022b — 2026-12-07 — Post-`6dee756` Wedding Chats Parity Polish (Adaptive `@[540px]` Composer, Scroll-Snap Swipe-to-Reply & Narrow-Pane Alignment)

- **Who:** User + AI Coding Assistant
- **What Changed:**
  - Mirrored Core `ChatsView` commit `6dee756` strictly inside [WeddingWhatsAppChatsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingWhatsAppChatsView.tsx) with zero modifications to Core, Salon, Clinic/Dental, Broker, or Developer OS:
    1. **Native Compositor Scroll-Snap Swipe-to-Reply & Quote Highlight:** Wrapped inbound, outbound, signal, and local message bubbles in `renderSwipeTrack` (`overflow-x-auto snap-x snap-mandatory overscroll-x-none`, `w-[104px]` pull travel, `REPLY_SWIPE_THRESHOLD = 56`, stationary `↩` badge, `assistSnapBack`), added hover Quote Reply button, clickable quoted reply bar above composer with `850ms` jump-to-message highlight flash, outbound quote prefixing on send, and `break-words [overflow-wrap:anywhere]` across bubbles/notes.
    2. **Adaptive `@container` (`@[540px]`) Composer & Auto-Grow Textarea:** Marked Column 2 as `@container`, docked secondary tools (`Lock`, `CalendarClock`, `Pipo`, `WA App`) to a secondary row below `540px`, and added vertical auto-grow (`36px–124px`).
    3. **Column 1 Narrow-Pane Alignment:** Adjusted Column 1 width to `w-full md:w-[296px] xl:w-[348px]`.
- **Verification Results (Observed 2026-12-07):**
  - `web`: `npx tsc --noEmit && npm run build` (**Passed, `exit 0` across all 28 routes**, Next.js `16.4.6` Turbopack).
  - `git status --short`: Only [WeddingWhatsAppChatsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingWhatsAppChatsView.tsx) and [WEDDING_CHANGELOG.md](file:///d:/tharo%20projects/tharo-core/Tharo-core/wedding%20%20project/WEDDING_CHANGELOG.md) modified.
- **Why:** Keep Wedding OS WhatsApp Chats ergonomic and parity-aligned with teammate's `6dee756` upgrade while keeping vertical boundaries intact.

## Entry 023 — 2026-12-07 — Single-Link Family Slot Claim, DPDP Rules 2025 ID Vault & Crew Privacy, Hospitality Helpdesk Directory & Entry 019 Operational Leftovers

- **Who:** User + AI Coding Assistant
- **What Changed (100% Strictly Wedding OS Only — Zero Non-Wedding Vertical Edits):**
  1. **Pillar 1 — Single-Link Family Login (`/g/<accessToken>`), Phoneless Spouse Slot Claim & Auto-Tighten on RSVP ([Household.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Household.ts), [GuestSession.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/GuestSession.ts), [OtpChallenge.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/OtpChallenge.ts), [authService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/authService.ts), [householdImportExportService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/householdImportExportService.ts), [routes/index.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/index.ts), [guestPortalRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/guestPortalRoutes.ts), [plannerRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/plannerRoutes.ts), [EnterCelebrationLoginCard.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/EnterCelebrationLoginCard.tsx), [PublicInviteExperience.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/PublicInviteExperience.tsx), [GuestMyStayView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestMyStayView.tsx), [PlannerHouseholdsTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerHouseholdsTab.tsx)):**
     - Stopped copying `primaryPhoneE164` onto `members[1..N]` on import & manual creation, flagged `members[0].isPrimary = true`, widened new `accessToken` entropy (`generateUrlToken(8)`), and bound `memberId` on `GuestSession`.
     - Enabled forwarded `/g/<accessToken>` OTP login without typing `familyInviteCode`: pre-listed phoneless/unclaimed members can verify OTP anytime (including pre-RSVP & `named_only`) and atomically claim their own slot via `POST /api/wedding/:slug/auth/claim-slot` (`findOneAndUpdate` `$elemMatch` concurrency lock), while brand-new unnamed members on forwarded links are blocked pre-RSVP (`403 PRE_RSVP_NEW_MEMBER_BLOCKED`).
     - Hardened pre-OTP security: stripped private ceremonies & helpdesk contacts before OTP verification, required verified session on SSE `/events/stream` (`401`), tightened legacy `guest_rsvp` OTP to known household contacts, and gated zero-OTP `/decline` strictly to `rsvpStatus === 'pending'`.
     - Implemented **Auto-Tighten on RSVP**: declining a non-primary member immediately revokes their active `GUEST` `GuestSession` (`$set: { revokedAt }`), tightens `effectiveSeatCap` (`household.cap_tightened`), and re-opens the seat automatically if RSVP later increases. Added **Unlink Phone** & **Lock/Unlock Family Link** controls for both Primary Guest (`GuestMyStayView`) and Planner (`PlannerHouseholdsTab` with `TahoeConfirmPopover`).
  2. **Pillar 2 — DPDP Rules 2025 ID Vault, Mobile WebView Masking & 72h Crew Privacy ([PrivateR2WeddingAdapter.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/adapters/storage/PrivateR2WeddingAdapter.ts), [webhookRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/webhookRoutes.ts), [mediaAndArchiveService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/mediaAndArchiveService.ts), [crewOfflineRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/crewOfflineRoutes.ts), [GuestIdMaskingModal.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestIdMaskingModal.tsx), [crewOfflineVault.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/weds/lib/crewOfflineVault.ts), [CrewOfflineDeskView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/crew/CrewOfflineDeskView.tsx)):**
     - Bundled `pdfjs-dist` with local same-origin worker (`/pdf.worker.min.mjs`, zero external CDN). Built `GuestIdMaskingModal` accepting Images & PDFs (`<=8MB`), downscaling to `<=1600px` longest edge (DPR `<=2`) to prevent Android WhatsApp WebView OOM crashes, with 1-tap **"Auto-Mask Sensitive Zone"** preset, Pointer Events (`touch-action: none`) blackout bars, Undo/Reset, and `100dvh` safe-area sticky footer.
     - Enforced explicit DPDP consent (`consentAccepted === true`), `idDocKey` prefix validation, `putRes.ok` verification, automatic deletion of overwritten old R2 objects, stripping raw `idDocKey`/`ticketStorageKey` from guest `/me`, 1-tap **"Delete My ID Now"** (`DELETE /portal/:slug/me/member-docs/:memberId`), and PII-free `ID_DOC_PURGED` receipts in both guest erasure and `runWeddingRetentionSweep`.
     - Locked down `/storage/local-upload` & `/local-download` (disabled in `NODE_ENV === 'production'`, HMAC-signed `sig`+`exp` required in dev/test).
     - Enforced ID Status-Only on 72h `hotel_desk` Crew `/manifest` (`ID Uploaded` vs `ID Missing (Collect at Desk)`), added `clearCrewVault` wiping IndexedDB + `localStorage` on HTTP `401`/`403` or pass expiry (never falling back to cache on auth failure), and built optional Planner-toggled (`allowCrewWatermarkedIdView`, default `false`) online-only audited press-and-hold watermarked `<canvas>` ID preview (`POST /crew/:passToken/members/:memberId/id-view`, `9s` `AbortController` timeout, `CREW_ID_VIEWED` audit log).
     - Added Planner-only 1-click **Hotel Check-In Pack ZIP** (`GET /planner/weddings/:weddingId/exports/hotel-pack`) bundling Rooming `XLSX` + per-room-named masked IDs + `HOTEL_PACK_EXPORTED` audit log, surfaced alongside PII-free Rooming `XLSX` in `PlannerLogisticsTab`.
  3. **Pillar 3 — Structured Hospitality & Assistance Desk Directory (V2 Pipo AI Ready) ([Wedding.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Wedding.ts), [demoWeddingSeeder.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/demoWeddingSeeder.ts), [WeddingInviteConfigPanel.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingInviteConfigPanel.tsx), [GuestMyStayView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestMyStayView.tsx)):**
     - Added structured `helpdeskContacts[]` (`medical_wheelchair | hotel_desk | transport | planner_desk | emergency`), editable in `WeddingInviteConfigPanel`, seeded with 4 contacts in Demo Wedding, projected strictly to verified physical guests (`!isMomentsViewer`), and rendered with `min-h-[44px]` `tel:` / `wa.me` actions and DPDP privacy contact footer.
  4. **Pillar 4 — Entry 019 Operational Leftovers ([ceremonyStateService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/ceremonyStateService.ts), [messagingOrchestrator.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/messagingOrchestrator.ts), [rsvpSuggestionRegistry.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/data/rsvpSuggestionRegistry.ts), [PlannerLogisticsTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerLogisticsTab.tsx)):**
     - Fixed Cascade delay double-shift bug (`sub.startTime`/`endTime` shifted without also incrementing `sub.delayMinutes`) and invoked `syncWeddingAutomatedReminders` after ceremony delay/venue/contingency/restore overrides so previously Gate-3-cancelled `prep_t2h` jobs re-activate to `'queued'`.
     - Added configurable `rsvpConfig.hotelCheckInHour` (default `14` = 2:00 PM) + `venueTimezone` (default `Asia/Kolkata`) and rendered venue-timezone-locked **`Early Arrival`** badges + `tabular-nums` arrival timestamps across Rooms Table, Rooms Grid, and Pickups Batches via a single memoized map.
  5. **Automated Stress Test Expansion ([stressTestWeddingBackend.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/scripts/stressTestWeddingBackend.ts)):**
     - Added **Suite 13l** asserting single-link phoneless slot claim + concurrent race (`200` + `409`), pre-RSVP guard, Auto-Tighten session revocation, unlink/lock, DPDP consent/prefix/signed-vault/erasure/Crew status-only/Crew `id-view`/Planner ZIP, Helpdesk directory projection, and Cascade no-double-shift.
- **Verification Results (Observed 2026-12-07):**
  - `kernel-os`: `npx tsc --noEmit && npm run build && npx tsx src/wedding/scripts/stressTestWeddingBackend.ts` — **All 13 suites including Suite 13l passed (`exit 0`, zero failures)**.
  - `web`: `npx tsc --noEmit && npm run build` — **Passed (`exit 0`, Next.js `16.4.6` Turbopack across all 28 routes)**.
  - `git status --short`: **Zero edits in Salon, Clinic/Dental, Broker, or Developer OS**.
- **Why:** Close real-world Indian family onboarding friction (forwarded WhatsApp links & phoneless spouses), enforce DPDP Rules 2025 & WhatsApp WebView resilience for Check-In IDs, structure Hospitality Helpdesk records cleanly for V2 Pipo AI, and resolve Entry 019 cascade/early-arrival leftovers.

---

## Entry 024 — 2026-12-07 — Luxury Apple-HIG Guest & Host Redesign + Connected Planner Sync (`Departure/Checkout`, `Guide FAQ`, `Guestbook`, `Co-Pilot Intake`, `Photo Moderation`)

- **Who:** User + AI Coding Assistant
- **What Changed (100% Strictly Wedding OS Only — Zero Non-Wedding Vertical Edits):**
  1. **Backend Models, Registry, Seed & Routes ([HostGuestRequest.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/HostGuestRequest.ts), [WeddingBlessing.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/WeddingBlessing.ts), [Wedding.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Wedding.ts), [Household.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Household.ts), [models/index.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/index.ts), [rsvpSuggestionRegistry.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/data/rsvpSuggestionRegistry.ts), [demoWeddingSeeder.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/demoWeddingSeeder.ts), [householdImportExportService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/householdImportExportService.ts), [routes/index.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/index.ts), [guestPortalRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/guestPortalRoutes.ts), [hostRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/hostRoutes.ts), [plannerRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/plannerRoutes.ts)):**
     - Extended `submitGuestRsvp` to upsert multi-leg `travelLegs[]` (both `'arrival'` and `'departure'`) and sync across households when `applyFirstTravelToAllMembers` is set.
     - Added `weddingGuideItems[]` (`arrival | weather | attire | venue | faq`), `rsvpConfig.hotelCheckOutHour` (default `11`), and `rsvpConfig.hotelCheckoutNote` in `Wedding`, `rsvpSuggestionRegistry`, Demo Wedding seeder, `PATCH /planner/weddings/:weddingId/invite-config`, and `GET /guest/portal/:slug/me` (stripped from `MOMENTS_VIEWER`), plus non-private `publicCeremonyCount` and `hasWeddingGuide` on `GET /:slug/public-invite`.
     - Added dedicated `HostGuestRequest` collection & endpoints (`POST /host/weddings/:weddingId/guest-requests` with `409` duplicate phone guard + `host.guest_suggested` SSE; `GET /planner/weddings/:weddingId/guest-requests` & `POST /planner/weddings/:weddingId/guest-requests/:requestId/review` with atomic `findOneAndUpdate({ status: 'pending_review' })` lock + `host.guest_request_reviewed` SSE).
     - Added `WeddingBlessing` collection (`<= 5` per household/pass, 500-char sanitized, auto-published with `decline:<householdId>` `declineNoteHidden` sync), `POST /guest/portal/:slug/me/blessings` (`GUEST` & `MOMENTS_VIEWER`), `PATCH /host/weddings/:weddingId/blessings/:blessingId/moderation`, and `PATCH /host/weddings/:weddingId/media/:postId/moderation` (`published | hidden`, `media.moderated` SSE).
  2. **Consumer Luxury Guest Experience & Apple-HIG Sheet System ([GuestBottomSheet.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestBottomSheet.tsx), [PublicInviteExperience.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/PublicInviteExperience.tsx), [GuestBottomNavShell.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestBottomNavShell.tsx), [GuestTimetableView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestTimetableView.tsx), [GuestMyStayView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestMyStayView.tsx), [GuestMomentsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestMomentsView.tsx), [useGuestPortalData.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/useGuestPortalData.ts), [types.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/themes/types.ts)):**
     - Built reusable `GuestBottomSheet` (`100dvh` safe-area sticky footer, mobile-anchored / centered desktop `sm+`, `>= 44px` close hit target, 1-sheet-at-a-time swap before `GuestIdMaskingModal`, unsaved-edits discard confirmation).
     - Cleaned `PublicInviteExperience` cover (dynamic `publicCeremonyCount` summary replacing hardcoded Hindu ritual cards + unified single availability login sheet) and removed bottom-nav truncation in `GuestBottomNavShell` alongside subtle unresolved-step attention badge.
     - Added Tier-aware Morphing Top Hero & Pre-Event Checklist on `/timetable` (`showTravelArrival` / `showStayNeeded` filtering + declined-household calm banner, `Ready ✓` / `X Steps Left` deep link to `/my-stay?open=...`, live Room # & Driver Call button, Venue-timezone schedule formatting, collapsible Wedding Guide FAQ, and focused per-ceremony Member Split Sheet).
     - Redesigned `/my-stay` into Apple Grouped Inset summary rows (`Room Pass & Check-In/Out`, `Arrival, Return & Pickups`, `Hotel Check-In IDs`, `Dining & Preferences`, `Family Phones & Link`) backed by focused sheets while keeping Helpdesk `tel:`/`wa.me` contacts & DPDP footer directly visible.
     - Added Couple Guestbook Blessings Wall & Write-a-Blessing sheet in `/moments`, fixed `!putRes.ok` upload check, and subscribed `useGuestPortalData` to live blessing/photo moderation SSE events.
  3. **Host Sanctuary Redesign & Connected Planner Touchpoints ([HostCelebrationView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/host/HostCelebrationView.tsx), [WeddingPlannerHubView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPlannerHubView.tsx), [PlannerHouseholdsTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerHouseholdsTab.tsx), [WeddingInviteConfigPanel.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingInviteConfigPanel.tsx), [PlannerLogisticsTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerLogisticsTab.tsx)):**
     - Rebuilt Host View with `"Needs Your Attention"` action strip, 5 concise tabs (`Overview | Guests | Travel | Photos | Proof`), `Guests` filter & `Call` / environment-aware `WhatsApp Nudge` (`buildWeddingAbsoluteUrl` + digits-only E.164), `"+ Suggest Family / Guest"` Co-Pilot sheet, Arrival & Return travel feed, Guest Cam & Blessings moderation, and full preservation of 9-theme preview, Custom Invite Draft, E-Sign Proof, 72h Helper links, and Room preference notes inside `Proof` & `Travel`.
     - Connected Planner live toast & `Host Requests (N)` slate inspector in `WeddingPlannerHubView` / `PlannerHouseholdsTab`, Check-Out hour + Guide Tips builder in `WeddingInviteConfigPanel`, and Departure/Return display in `PlannerLogisticsTab`.
  4. **Automated Verification ([stressTestWeddingBackend.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/scripts/stressTestWeddingBackend.ts)):**
     - Added **Suite 13m** verifying `weddingGuideItems` + `hotelCheckOutHour`, multi-leg `Arrival + Departure` upserts, `409` duplicate suggestion guard + concurrent atomic approval race (`200` + `409`), `WeddingBlessing` live post & Host hide moderation, and Host photo moderation.
- **Verification Results (Observed 2026-12-07):**
  - `kernel-os`: `npx tsc --noEmit && npm run build && npx tsx src/wedding/scripts/stressTestWeddingBackend.ts` — **All 13 Phase 1.5 suites + Suite 13m passed (`exit 0`, zero failures)**.
  - `web`: `npx tsc --noEmit && npm run build` — **Passed (`exit 0`, Next.js `16.4.6` Turbopack across all 28 routes)**.
  - `git status --short`: **Zero edits in Salon, Clinic/Dental, Broker, or Developer OS**.
- **Why:** Turn the dense Guest & Host forms into a calm, luxury consumer mobile experience usable by elders and international guests on any phone while closing end-to-end Guest ↔ Host ↔ Planner loops.


---

## Entry 025 — 2026-12-08 — Full-Stack Wedding OS Simplification, Security Hardening, Bento Charts, IST Demo Seeder & Multi-Role Polish

- **Who:** User + AI Coding Assistant
- **What Changed (100% Wedding OS Isolation — Zero Non-Wedding Vertical Edits; Desktop Top Bar, Left Rail & Green Canvas Preserved):**
  1. **Backend Security, CRUD, Math & SSE Sync ([Wedding.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Wedding.ts), [Household.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Household.ts), [authRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/authRoutes.ts), [routes/index.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/index.ts), [guestPortalRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/guestPortalRoutes.ts), [hostRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/hostRoutes.ts), [roomAllocatorService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/roomAllocatorService.ts), [pickupClusterService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/pickupClusterService.ts), [mediaAndArchiveService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/mediaAndArchiveService.ts), [messagingOrchestrator.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/messagingOrchestrator.ts), [plannerRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/plannerRoutes.ts)):**
     - Closed Host IDOR & Planner Demo write leaks on `/guest/portal/:slug/me/*` (`403 HOST_READ_ONLY_GUEST_PREVIEW` / `DEMO_PREVIEW_READ_ONLY`) and blocked `MOMENTS_VIEWER` writes inside `requireVerifiedGuest` (`/g/:token/*`).
     - Added per-wedding logout (`POST /api/wedding/:slug/session/logout`) revoking `GuestSession` and clearing `wed_sid_<weddingId>` / `wed_host_sid` with matching first-party cookie options.
     - Fixed bulk room generation to accept both `{ startNumber, count }` and `{ startRoom, endRoom }`, plus added manual room assign/unassign (`PATCH /rooms/:roomId`).
     - Added real computed `householdCount`, `memberPhoneCount`, and `estimatedCount` to `GET /planner/weddings/:weddingId/groups` (eliminating `"Reach: 40"` fallback).
     - Added Departure shuttle clustering (`direction: 'arrival' | 'departure'`), shuttle batch status updates (`PATCH /pickups/:batchId/status`), 72h Crew Pass PIN reset (`POST /crew-passes/:passId/reset-pin`), `DELETE /ceremonies/:ceremonyId`, `DELETE /households/:householdId`, `PATCH /weddings/:weddingId`, and Master Keepsake ZIP download (`GET /weddings/:weddingId/archive/download`).
     - Added persisted `leadPartnerName`, `leadPartnerPhoneE164`, and `leadPartnerUserId` on `Wedding` (creating/linking `WeddingUser.allowedWeddingIds` on `POST /weddings` and `PATCH /weddings/:weddingId` ready for Entry 026 RBAC), plus `hotelCheckInMinute` / `hotelCheckOutMinute` (`:00` / `:30`), and emitted `host.invite_draft_uploaded` SSE on draft invite upload.
  2. **IST Demo Seeder & Stale Local Auto-Refresh ([demoWeddingSeeder.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/demoWeddingSeeder.ts)):**
     - Snapped demo wedding ceremonies, arrivals, and departures to clean `Asia/Kolkata` (`:00` / `:30`) hours, eliminated Room `#200` (clean sequential `301–303`, `101–106`, `201–206`), aligned pickup batch windows with member flights/trains, seeded 2 Day-4 departure shuttles, and added an auto-upgrade freshness check inside `ensureDemoWeddingForAgency()` preserving existing local demo slugs.
  3. **Dashboard Bento Charts, Math, SSE & Suggestions Cache ([WeddingBentoWidgets.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/widgets/WeddingBentoWidgets.tsx), [WeddingPlannerHubView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPlannerHubView.tsx), [useSuggestionsEngine.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/suggestions/useSuggestionsEngine.ts)):**
     - Built Wedding-local unclipped `WeddingConcentricRings` (zero 4px dot on `0%`, crisp `sm`/`md`/`lg` sizing) and `WeddingCompactBarChart` inside `WeddingBentoWidgets.tsx` (zero edits to `SalonBentoCharts.tsx`).
     - Fixed `"17 Rooms Open"` -> `"Need Rooms"` (`17 (3 free)`), removed `Math.max(1, ...)` on zero bars, fixed Ceremony Pulse state mapping (`live`/`delayed`/`pre_event`/`scheduled`/`completed`) & readable short ceremony labels, replaced arbitrary Pickup/Approval scores with real percentages, wired `timeScope` filtering + `wedding.esign_approved`/`host.invite_draft_uploaded`/`pickup.updated`/`room.updated`/`rsvp.updated`/`family_slot_claimed` SSE listeners, and keyed `useSuggestionsEngine` cache by `${tenant.id}:wedding_os:${activeWeddingId}`.
  4. **Share Links Drawer, `Wedding Setup` Tab, 3-Step Launchpad & Planner Polish ([qrSvg.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/weds/lib/qrSvg.tsx), [WeddingShareLinksDrawer.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingShareLinksDrawer.tsx), [weddingConfig.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/config/verticals/weddingConfig.tsx), [FloatingNavRail.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/layout/FloatingNavRail.tsx), [page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/page.tsx), [StandaloneTahoePlannerShell.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/StandaloneTahoePlannerShell.tsx), [WeddingPortfolioView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPortfolioView.tsx), [PlannerCommsAndTriageTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerCommsAndTriageTab.tsx), [WeddingBroadcastView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingBroadcastView.tsx), [PlannerHouseholdsTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerHouseholdsTab.tsx), [WeddingInviteConfigPanel.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingInviteConfigPanel.tsx), [PlannerLogisticsTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerLogisticsTab.tsx), [WeddingCeremoniesView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingCeremoniesView.tsx), [WeddingLiveControlView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingLiveControlView.tsx), [PlannerThemeDesignTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerThemeDesignTab.tsx), [WeddingRetentionArchiveView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingRetentionArchiveView.tsx), [WeddingTopBarViews.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTopBarViews.tsx), [WeddingWhatsAppChatsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingWhatsAppChatsView.tsx)):**
     - Added self-contained ISO 18004 SVG `<WeddingQrCode />` generator and persistent **`Share Links`** slate drawer (Guest Invite QR, Host Portal, `.ics` feed, Crew Passes + 1-click PIN Reset).
     - Promoted `Wedding Setup` (`Helpdesk, Check-In, Guide & Tiers`) to its own sidebar view, synced `FloatingNavRail` active pill for `wedding_os` top-bar tabs, fixed `page.tsx` event listener deps + added mobile `"← Back to Wedding Cockpit"` chip.
     - Built skippable 3-Step New Wedding Launchpad Wizard (auto-slug, `endDate >= startDate` clamp, persisted Lead Partner + optional first Host invite) + Edit/Archive Wedding drawer.
     - Eliminated `households[0]?._id` silent RSVP corruption in Reply Triage (explicit household selector for unlinked phones), fixed `regular` -> `standard` + `vip` filters, `:30` hotel check-in/out selects, Delete Ceremony/Household/Question, Tahoe `SalonDatePicker` + `SalonTimePicker` in Ceremonies, Arrivals/Departures shuttle toggle + status updater + manual room assign + Crew PIN reset, Master Keepsake ZIP download, mobile Card View defaults `< 768px`, and developer jargon cleanup.
  5. **Dark-Skin Contrast, Scannable QR, Guest, Host & Crew PWA Hardening ([themeEngine.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/weds/lib/themeEngine.ts), [offlineVault.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/weds/lib/offlineVault.ts), [crewOfflineVault.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/weds/lib/crewOfflineVault.ts), [GuestBottomNavShell.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestBottomNavShell.tsx), [PublicInviteExperience.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/PublicInviteExperience.tsx), [WeddingEnvelopeSeal.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/WeddingEnvelopeSeal.tsx), [GuestMyStayView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestMyStayView.tsx), [GuestCalendarPromptModal.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestCalendarPromptModal.tsx), [GuestTimetableView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestTimetableView.tsx), [GuestMomentsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestMomentsView.tsx), [HostCelebrationView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/host/HostCelebrationView.tsx), [host/page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/weds/%5Bslug%5D/host/page.tsx), [CrewOfflineDeskView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/crew/CrewOfflineDeskView.tsx)):**
     - Added WCAG luminance detection (`isDarkHexColor`) & semantic `--wed-badge-*` + `--wed-color-scheme` CSS vars in `themeEngine.ts`, fixed wax seal initials & `"Keep"` button contrast, and replaced `SalonSelect` in `HostCelebrationView.tsx` with cross-platform `text-base` (`16px`) theme-aware `<select>` with explicit `color-scheme` + `<option>` surface/ink.
     - Replaced static QR icon on Guest Public Invite with scannable `<WeddingQrCode />`, added mobile-visible `"Planner View"`/`"Host View"` return pills + Sign Out (`POST /:slug/session/logout` + IndexedDB clear), modernized `GuestCalendarPromptModal` onto `GuestBottomSheet` (triggered on Split RSVP too), added `snap-x snap-mandatory` on BTS Stories strip, upgraded Host desktop layout to `max-w-6xl`, and pruned 10 unused legacy `themes/*Cover.tsx` files.
     - Hardened Crew PWA offline unlock with client SHA-256 PIN verification (`hashCrewPinClient`), added `"Lock"` desk cache-wipe button, bumped inputs to `text-base` & buttons to `min-h-[44px]`, and stripped technical/raw-enum text.
  6. **Automated Stress Test Expansion ([stressTestWeddingBackend.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/scripts/stressTestWeddingBackend.ts)):**
     - Added **Suite 13n** asserting IST `:00/:30` demo ceremonies + no Room `#200` + departure shuttles, Host IDOR `403`, bulk room `{ startNumber, count }` + manual room assign, `GET /groups` real `householdCount`/`memberPhoneCount`, departure clustering + batch status + Crew PIN reset, Lead Partner persistence + `allowedWeddingIds`, Master Keepsake ZIP download URL, and per-wedding Guest logout cookie/session revocation.
- **Verification Results (Observed 2026-12-08):**
  - `kernel-os`: `npx tsc --noEmit`, `npm run build`, and `npx tsx src/wedding/scripts/stressTestWeddingBackend.ts` — **All 13 Phase 1.5 suites + Entry 024 (Suite 13m) + Entry 025 (Suite 13n) passed (`exit 0`, zero failures)**.
  - `web`: `npx tsc --noEmit` and `npm run build` — **Passed (`exit 0`, Next.js `16.4.6` Turbopack compiled in `13.8s`, all 28 routes built cleanly)**.
  - `git status --short`: **100% Wedding OS isolation confirmed — zero edits to Salon, Clinic/Dental, Broker, or Developer OS**.
- **Why:** Eliminate every functional/security bug, broken dashboard visual, stale demo timestamp, and dark-skin contrast defect across Planner, Host, Guest, and Crew views before proceeding to Entry 026 Production Cutover.

---

## Entry 025a — 2026-12-08 — Mobile Operations Drawer, Scannable QR Format Fix, LAN Origin Support & `origin/develop` (`e43d309`) Rebase Sync

- **Who:** User + AI Coding Assistant
- **What Changed (100% Wedding OS Isolation — Zero Non-Wedding Vertical Edits):**
  1. **Mobile Planner Operations Navigation ([StandaloneTahoePlannerShell.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/StandaloneTahoePlannerShell.tsx), [WeddingPlannerHubView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPlannerHubView.tsx)):**
     - Added a left-side `<Menu />` hamburger trigger in the standalone mobile top bar opening a slide-over Event Planner OS operations drawer across all 12 modules while hiding the crowded `< md` horizontal sub-tab pill strip.
  2. **Scannable ISO 18004 QR Fix & Cleaner Share Cards ([qrSvg.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/weds/lib/qrSvg.tsx), [WeddingShareLinksDrawer.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingShareLinksDrawer.tsx)):**
     - Fixed the top-left QR format information bit order (`14..0` MSB-to-LSB along row 8 / column 8) so mobile phone cameras reliably decode and open Wedding invite URLs cleanly.
     - Removed raw monospace URL boxes from `Share Links` cards in favor of clean `Copy Link`, `Open`, and `WhatsApp` actions plus a subtle localhost/LAN guidance note.
  3. **LAN Mobile Testing Support ([next.config.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/next.config.ts)):**
     - Added LAN dev host (`192.168.29.161` / `192.168.29.161:3000`) to `allowedDevOrigins` so Next.js 16 dev bundles load cleanly when scanning local dev links on mobile devices.
  4. **Rebase Synchronization onto `origin/develop` (`e43d309`) & Changelog Root Promotion ([.gitignore](file:///d:/tharo%20projects/tharo-core/Tharo-core/.gitignore), [WEDDING_CHANGELOG.md](file:///d:/tharo%20projects/tharo-core/Tharo-core/WEDDING_CHANGELOG.md)):**
     - Rebased local `develop` commits cleanly onto `origin/develop` (`e43d309`), resolving all 10 shared conflicts ([dispatchEngine.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/core/queue/dispatchEngine.ts), [webhookRouter.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/core/webhook/webhookRouter.ts), [server.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/server.ts), [page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/page.tsx), [globals.css](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/globals.css), [CommandSearchModal.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/layout/CommandSearchModal.tsx), [EditWidgetsModal.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/widgets/EditWidgetsModal.tsx), [WidgetCardContent.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/widgets/WidgetCardContent.tsx), [types/index.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/types/index.ts), [kernel-os/package-lock.json](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/package-lock.json)) while keeping both upstream Salon/platform features (`bullmq`, weekly scheduler, CoEx `smb_app_state_sync` / `history`, `tahoe-golden-gate-dock`, `ScaledWidgetPreviewStage`) and Wedding OS hooks 100% intact.
     - Promoted `WEDDING_CHANGELOG.md` to repo root and added `wedding  project/` to `.gitignore` (scrubbing local planning PDFs from unpushed commit history).
- **Planned Next Milestone (Not Yet Implemented):** Complete UX, Workflow & Responsive Resolution (**Entry 025.5** — pending final go-ahead), followed by Production Cutover (**Entry 026**).
- **Verification Results (Observed 2026-12-08 Post-Rebase):**
  - `kernel-os`: `npm install` + `npx tsc --noEmit` — **Passed (`exit 0`, zero errors)**.
  - `web`: `npx tsc --noEmit` — **Passed (`exit 0`, zero errors)**.



---

## Entry 025.5 (Phases 1, Trimmed 1.5, 2A & 2B) — 2026-12-10 — Backend Schema Expansion, Multi-Tenant Hygiene, `origin/develop` Phases 0–5 Sync & Complete Planner OS `macOS 26 Tahoe` Overhaul

- **Who:** User + AI Coding Assistant
- **What Changed (100% Wedding OS Isolation — Zero Non-Wedding Vertical Edits; Teammate Phases 0–5 Hardening Preserved):**
  1. **Phase 1 Backend Foundation & Rich Seeder ([Wedding.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Wedding.ts), [Ceremony.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Ceremony.ts), [Household.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Household.ts), [Room.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Room.ts), [CrewPass.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/CrewPass.ts), [MediaPost.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/MediaPost.ts), [WeddingGame.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/WeddingGame.ts), [plannerRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/plannerRoutes.ts), [guestPortalRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/guestPortalRoutes.ts), [hostRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/hostRoutes.ts), [roomAllocatorService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/roomAllocatorService.ts), [mediaAndArchiveService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/mediaAndArchiveService.ts), [demoWeddingSeeder.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/demoWeddingSeeder.ts)):**
     - Added auto-generated DNS-safe wedding slug, `parentsNames`, `weddingMode` (`destination | local`), `community` starter ceremony templates, `venueName` / `venueMapUrl`, structured `hospitalityDirectory` (4 desks), `officialAlbumUrl` / `officialAlbumLabel`, and `themeConfirmedByHost`.
     - Added `guestOrigin` (`local | outstation | nri`), `earlyArrivalRequested`, `lateCheckoutRequested`, multi-unit stay inventory (`room | villa | cottage | suite | tent` + free-text `floor` / `wing` + CSV import + manual-only Early Arrival exclusion from `autoSuggestRoomAllotment`), ceremony `venueMode` (`in_property` wayfinding vs `external_map`) & `dressColorSwatches`, unified games + activity leaderboard, Gate-1-filtered `guestUpdates`, and 4 seeded Indian wedding demo games + diverse family names.
  2. **Trimmed Phase 1.5 Multi-Tenant Hygiene ([MetaWhatsAppOtpAdapter.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/adapters/otp/MetaWhatsAppOtpAdapter.ts), [adapters/index.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/adapters/index.ts), [entitlementService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/entitlementService.ts), [inboundReplyService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/inboundReplyService.ts), [crewOfflineRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/crewOfflineRoutes.ts), [ceremonyStateService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/ceremonyStateService.ts), [messagingOrchestrator.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/messagingOrchestrator.ts), [pickupClusterService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/pickupClusterService.ts), [householdImportExportService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/householdImportExportService.ts)):**
     - Wired production `MetaWhatsAppOtpAdapter` (fail-closed in prod, console fallback strictly non-prod), gated self-serve plan upgrades behind `NODE_ENV !== 'production'`, closed cross-agency leaks across inbound replies, crew `id-view` hotel/room scoping, `/reminders/dispatch-now`, room/pickup/import services, fixed `viewerHasLiked` `:heart` suffix bug, and wired immediate scoped `dispatchDueWeddingMessageJobs` on urgent ceremony live alerts.
  3. **Merge Sync with `origin/develop` (`2199136` + `b219bbc` — Teammate Phases 0–5) & Demo Slug / R2 Key Fix:**
     - Merged teammate's Phases 0–5 platform hardening cleanly (only 1 conflict in `crewOfflineRoutes.ts`, resolved keeping both role/mediaType guards and `assertValidWeddingStorageKey` checks).
     - Upgraded seeded demo `MediaPost.storageKey` prefixes from legacy `demo/...` to tenant-scoped `wedding/{agencyId}/{weddingId}/...` for compatibility with `P2-A` R2 prefix guards.
     - Fixed `demoWeddingSeeder.ts` slug generation to strictly output DNS-safe `[a-z0-9]` suffixes (eliminating base64url `_` slugs that triggered `400/404` on Guest & Host routes) and added auto-heal detection inside `ensureDemoWeddingForAgency()`.
  4. **Phase 2A Planner OS — Part 1 ([WeddingBento.module.css](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/widgets/WeddingBento.module.css), [WeddingBentoWidgets.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/widgets/WeddingBentoWidgets.tsx), [WeddingFormControls.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingFormControls.tsx), [WeddingShareLinksDrawer.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingShareLinksDrawer.tsx), [WeddingPlannerHubView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPlannerHubView.tsx), [WeddingPortfolioView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPortfolioView.tsx), [WeddingCeremoniesView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingCeremoniesView.tsx), [WeddingInviteConfigPanel.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingInviteConfigPanel.tsx)):**
     - Restored Wedding Dashboard translucent Liquid Glass, `.bentoTint*` washes, Spotlight gradients, and `WEDDING_TONE_GRADIENTS` in isolated Wedding files (zero Salon CSS edits).
     - Converted `WeddingShareLinksDrawer` into a portaled right-side floating overlay (`Escape`, click-outside, and auto-close on tab/wedding switch + SVG QR download); switched non-Dashboard headers to `bg-transparent` with `xl:flex-row` tablet-safe stacking and `pb-28` dock clearance.
     - Converted Portfolio Create/Edit Wedding and Ceremonies Create/Edit drawers to zero-scroll `SalonPagedForm` steps with auto-generated slug (editable under Advanced), Parents' names, `destination | local`, `community`, `venueMode` (`in_property` vs `external_map`), and `dressColorSwatches`.
     - Replaced generic `"Wedding Guide & Helpful Tips"` in Setup with the 4-desk **Hospitality & Helpdesk Directory**, configurable meal tags (`Veg / Non-Veg / Jain / Kids / Bar`, zero allergy field), `120m/45m` buffers, and the **Post-Setup Theme & Host Confirmation** card.
  5. **Phase 2B Planner OS — Part 2 ([PlannerHouseholdsTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerHouseholdsTab.tsx), [PlannerLogisticsTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerLogisticsTab.tsx), [WeddingLiveControlView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingLiveControlView.tsx), [PlannerLiveWorkspace.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerLiveWorkspace.tsx), [WeddingRetentionArchiveView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingRetentionArchiveView.tsx), [WeddingTopBarViews.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTopBarViews.tsx), [WeddingBroadcastView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingBroadcastView.tsx), [PlannerAgencyHub.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerAgencyHub.tsx)):**
     - Upgraded Households with `containerRef` pagination, `SalonPagedForm` Add Household drawer, and `guestOrigin` (`Local | Outstation | NRI`) filters, badges, and live inspector controls.
     - Overhauled Rooms & Reveal Lock for multi-property/multi-unit (`room | villa | cottage | suite | tent`) + free-text wings/floors, Property → Wing Floor-Plan Tile Grid, explicit Swap Mode, manual-only Early Arrival badges/exclusion, and `SalonPagedForm` Add/Edit Room drawers (Range, Mixed List, CSV Paste).
     - Rebuilt Pickups & Crew into clean 3-tab **`Arrivals | Departures | Crew`** with Assign Driver drawer and scoped 72h Crew Pass issuance (`assignedHotelNames` / `assignedBatchIds`).
     - Added Official Photographer Album link, live 45-day post-wedding archive countdown, and theme-token-driven **Printable Table QR Card** (SVG download + Print view via `themeEngine.ts` `--wed-*` CSS vars) in Retention & Memories.
     - Eliminated 100% of remaining raw HTML `<input type="checkbox">` and `<input type="date">` elements across all 19 Planner files and unified WhatsApp Top Bar sub-page headers to `bg-transparent` while preserving all `NEXT_PUBLIC_API_URL` `EventSource` SSE connections.
- **Verification Results (Observed 2026-12-10):**
  - `kernel-os`: `npm install`, `npx tsc --noEmit`, `npm run build`, and `npx ts-node src/wedding/scripts/stressTestWeddingBackend.ts` — **All 13 core suites + Suites `13k`–`13p` passed (`exit 0`, zero failures)**.
  - `web`: `npm install`, `npx next typegen`, `npx tsc --noEmit`, and `npm run build` — **Passed (`exit 0`, Next.js `16.4.6` Turbopack across all routes)**.
  - Live `localhost:3000` verification: Auto-healed demo slug `demo-fd77d4-2tbl` verified **200 OK** on both Guest (`/weds/demo-fd77d4-2tbl`) and Host (`/weds/demo-fd77d4-2tbl/host`) routes.
  - Planner static hygiene audit: **0** raw checkboxes, **0** raw date inputs, **0** `SalonBento` leaks, and **100%** Wedding OS isolation.
- **Next Planned Phases:** **Phase 3A & 3B** (Consumer Guest Portal, Host Lounge & 72h Crew PWA), followed by **Entry 026** (Production Cutover + 3 tiny post-`P2-B` leftovers).


---

## Entry 025.5 (Phase 3A) — 2026-12-10 — Clutter-Free 5-Slot Guest Portal & Matching 5-Slot Host Lounge

- **Who:** User + AI Coding Assistant
- **What Changed (100% Wedding OS Isolation — Zero Non-Wedding Vertical Edits; Preserved Merged `NEXT_PUBLIC_API_URL` SSE Wiring):**
  1. **Theme Contrast & Consumer Shared Helpers ([themeEngine.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/weds/lib/themeEngine.ts), [wedding.css](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/weds/wedding.css), [consumerHelpers.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/shared/consumerHelpers.ts)):**
     - Added dynamic luminance-computed `--wed-primary-ink`, `--wed-border-subtle`, and `--wed-glass-bg` CSS custom properties so primary buttons and subtle frosted top/bottom navigation chrome maintain WCAG AAA contrast across all 9 light and dark ceremony skins with zero hardcoded theme colors.
     - Added shared consumer utilities for Hospitality Directory normalization, Dress Code swatches, `in_property` vs `external_map` wayfinding, day grouping, and `guestOrigin` formatting.
  2. **Part A — Clutter-Free 5-Slot Guest Portal ([GuestBottomNavShell.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestBottomNavShell.tsx), [GuestHomeView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestHomeView.tsx), [GuestTimetableView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestTimetableView.tsx), [GuestVenueView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestVenueView.tsx), [GuestMyInfoSheet.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestMyInfoSheet.tsx), [GuestHelpdeskSheet.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestHelpdeskSheet.tsx), [GuestCeremonyDetailSheet.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestCeremonyDetailSheet.tsx), [GuestMomentsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestMomentsView.tsx), [GuestMyStayView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestMyStayView.tsx), [EnterCelebrationLoginCard.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/EnterCelebrationLoginCard.tsx), [home/page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/weds/%5Bslug%5D/home/page.tsx), [venue/page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/weds/%5Bslug%5D/venue/page.tsx), [my-stay/page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/weds/%5Bslug%5D/my-stay/page.tsx), [page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/weds/%5Bslug%5D/page.tsx), [g/[token]/page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/weds/%5Bslug%5D/g/%5Btoken%5D/page.tsx)):**
     - Rebuilt Guest navigation around a minimal top bar (Couple + Family name left, single `My Info & Pass` trigger right) and a 5-slot bottom bar (`Home | Schedule | [Helpdesk] | Venue | Moments`) with a matching frosted single-line Desktop header (`md+`).
     - Added tactile `My Info & Pass` sheet with 3 clean sections: **Family, RSVP & ID Proof** (Going/Not Going pills, meal tags, on-device masked ID upload/delete with DPDP switch), conditional **My Room & Stay** (property/wing/floor/unit, dates, 1-tap `Request Early Check-in / Room Help`), and conditional **My Travel & Pickup** (editable flight/train + Assigned Pickup Driver card with 1-tap Call).
     - Added center `[Helpdesk]` Concierge Sheet accessible from any tab with Family Gate QR Pass (`WeddingQrCode` + headcount + room badge) and 1-tap Call/WhatsApp entries from the populated Hospitality & Helpdesk Directory.
     - Created dedicated `Home` (`/weds/[slug]/home`, max 3–4 clean cards with Parents' names, Live/Up Next Hero with `Event Details` & `Location` only, conditional Outstation/NRI stay summary, and auto-hiding pending RSVP/ID pill), clean Day-pill `Schedule` + shared `GuestCeremonyDetailSheet` (Dress Code swatches, `in_property` floor/wing/lift wayfinding vs `external_map` Maps CTA + transit buffer), dynamic `Venue` (`/weds/[slug]/venue`), and 3-pill `Moments` shell (`Feed | Games | Blessings`).
  3. **Part B — Matching 5-Slot Luxury Host Lounge ([HostCelebrationView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/host/HostCelebrationView.tsx), [HostConciergeSheets.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/host/HostConciergeSheets.tsx), [host/page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/weds/%5Bslug%5D/host/page.tsx)):**
     - Rebuilt Host Lounge onto the matching minimal top bar (`My Pass & Info` sheet with VIP Gate QR Pass) and 5-slot bottom bar (`Home | Guests | [Planner] | Stays & Travel | Events & Moments`) while preserving merged `NEXT_PUBLIC_API_URL` `EventSource` SSE sync.
     - **`Home`:** Glanceable 3-KPI live pulse (`Confirmed RSVPs`, `Rooms Assigned`, `Pickups Scheduled`), active ceremony status, 1-tap Invitation Theme Confirmation (`POST /confirm-theme` + theme explorer sheet + proof approval), and Live Planner Updates feed.
     - **`Guests`:** Clean status pills (`All | Confirmed | Pending | Outstation/NRI`), family cards with origin/RSVP badges & 1-tap WhatsApp reminders on pending families, and `+ Request VIP / Special Note` sheet routing to Planner's Host Requests queue.
     - **Center `[Planner]` Sheet:** Host VIP Gate QR Pass + 1-tap Call/WhatsApp to Lead Planner, Hotel Front Desk, Transport Desk, and Medical Support.
     - **`Stays & Travel`:** Read-only `Arrivals & Pickups` and `Rooms & Stays` visibility for outstation/NRI families plus 1-tap `Request Early Check-in / Room Note` sheet routed to Planner.
     - **`Events & Moments`:** Clean `Schedule` (day pills, live overrides, dress swatches, wayfinding) and `Moments & Blessings` (Official Photographer Album card, Guest Photos moderation preview, Blessings preview).
- **Verification Results (Observed 2026-12-10):**
  - `web`: `npx next typegen`, `npx tsc --noEmit`, and `npm run build` (Next.js `16.4.6` Turbopack) — **Passed (`exit 0`, including `/weds/[slug]/home` and `/weds/[slug]/venue`)**.
  - Static hygiene check across all Phase 3A Guest & Host files: **0** raw `<input type="checkbox">`, **0** hardcoded theme color utilities (`bg/text-amber|emerald|rose|slate`), **all 5** Wedding `EventSource` files preserving `NEXT_PUBLIC_API_URL`.
  - `git status --short`: **100% Wedding OS isolation confirmed** (zero edits to `kernel-os/**`, shared shell chrome, or Salon/Clinic/Broker/Developer OS).
- **Next Planned Phase:** **Phase 3B** (Guest Moments Instagram Feed + Tap-to-Advance Stories + Media Compression + 4 Interactive Games & Unified Leaderboard + 72h Crew PWA `Active` vs `Completed`), followed by **Entry 026 (Production Cutover)**.

---

## Entry 025.5 (Phase 3B) — 2026-12-10 — Guest Moments (`Feed | Games | Blessings`) & 72-Hour Ground Crew PWA

- **Who:** User + AI Coding Assistant
- **What Changed (100% Wedding OS Isolation — Zero Non-Wedding Vertical Edits; Preserved Merged `NEXT_PUBLIC_API_URL` SSE Wiring):**
  1. **Client-Side Media Optimization & Upload Progress ([mediaUploadHelpers.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/weds/lib/mediaUploadHelpers.ts)):**
     - Added on-device image resize/compression (`<= 2048px` longest edge, JPEG 0.86) and short video validation (`<= 50 MB`, `<= 60s`, MP4/MOV/WebM) with automatic browser-captured JPEG poster thumbnails (`<= 720px`) plus XHR `PUT` progress reporting (`0–100%`).
  2. **Part A — Guest `Moments` (`Feed | Games | Blessings`) ([GuestMomentsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestMomentsView.tsx), [GuestMomentsGamesPanel.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestMomentsGamesPanel.tsx)):**
     - **`Feed`:** Surfaces `officialAlbumLabel` / `officialAlbumUrl` luxury card alongside the live **45-day post-wedding archive countdown** pill, horizontal `snap-x snap-mandatory` BTS Stories strip with full-screen tap-to-advance Story Viewer, client-compressed photo/video uploader with live progress bar, poster-backed `preload="none"` video playback, and instant optimistic `:heart` toggles hydrated from Phase 1.5 `viewerHasLiked` (`${householdId}:heart`).
     - **`Games`:** Full interactive support for all 5 `WeddingGame` types (`trivia`, 3×3 `bingo` board, `predictions` & `this_or_that` live % polls, and `ispy` photo scavenger with compressed photo proof upload) paired with a clean **Unified Family Leaderboard** card (`GET /me/games/leaderboard` — Games + RSVP +20 + Travel +15 + ID +15).
     - **`Blessings`:** Editorial Couple Guestbook wall + 1-tap **"Write a Blessing"** bottom sheet wired to `POST /me/blessings`.
  3. **Part B — 72-Hour Ground Crew PWA ([crewOfflineVault.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/weds/lib/crewOfflineVault.ts), [CrewOfflineDeskView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/crew/CrewOfflineDeskView.tsx)):**
     - Upgraded IndexedDB crew vault (`DB_VERSION = 2`) with persistent `CrewSyncReceipt` storage (`recordCrewSyncReceipts` / `readCrewSyncReceipts`), offline-safe optimistic manifest persistence preserving `pinSha256`, and full wipe on `clearCrewVault`.
     - Rebuilt `CrewOfflineDeskView.tsx` into a high-contrast, zero-blur field desk with a minimal header (crew label, role pill, assigned scope badges for `assignedHotelNames` / `assignedRoomIds` / `assignedBatchIds`, live **72-hour pass expiry countdown**, online/offline + pending queue badge, `Sync`, `Lock`) and clean 2-tab **`Active | Completed`** task architecture.
     - Added explicit graceful handling for `403 CREW_ROOM_SCOPE_FORBIDDEN` in the audited press-and-hold watermarked ID viewer (showing a clear scope notice without wiping the crew session), muted completed task cards + offline queue/receipts log in `Completed`, and client-compressed BTS upload lane when role permits.
- **Verification Results (Observed 2026-12-10):**
  - `web`: `npx next typegen`, `npx tsc --noEmit`, and `npm run build` (Next.js `16.4.6` Turbopack) — **Passed (`exit 0`, compiled in `18.0s`, TypeScript finished in `19.3s`)**.
  - Static hygiene audit across Guest, Host & Crew: **0** raw `<input type="checkbox">`, **0** hardcoded theme color classes in Guest/Host, and **all 5** Wedding `EventSource` SSE files preserve `NEXT_PUBLIC_API_URL`.
  - `git status --short`: **100% Wedding OS isolation confirmed** (zero edits to `kernel-os/**`, shared shell chrome, or Salon/Clinic/Broker/Developer OS).
- **Next Planned Milestone:** Hands-on `localhost:3000` review of Guest, Host & Crew, followed by **Entry 026 (Production Cutover + 3 tiny post-`P2-B` Wedding leftovers)** and Deep UI/UX Cleanup Phase.

---

## Entry 025.6 — 2026-12-11 — Unified Subdomain Architecture, Single Planner Shell, Two-Mode Workspace & Flat Agency RBAC

- **Who:** User + AI Coding Assistant
- **What Changed (Strict Wedding OS Scope — Zero Non-Wedding Vertical Edits; Preserved `NEXT_PUBLIC_API_URL` SSE Wiring):**
  1. **Backend Models, Flat RBAC & Multi-WABA Pool (`kernel-os/src/wedding/**`):**
     - **Models ([Agency.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Agency.ts), [Wedding.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Wedding.ts), [WeddingUser.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/WeddingUser.ts), [EditAccessRequest.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/EditAccessRequest.ts)):** Added entitlement-driven `maxAdminSeats` + `wabaPool` on `Agency`, per-wedding `wabaOverride` on `Wedding`, flat `agencyRole` (`super_admin | admin`) + `weddingPermissions` (`view | edit` per wedding) synced with `allowedWeddingIds` on `WeddingUser`, and `EditAccessRequest` workflow schema.
     - **Auth, Slugs & Entitlements ([weddingAuth.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/middleware/weddingAuth.ts), [authService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/authService.ts), [entitlementService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/entitlementService.ts)):** Added `getUserWeddingAccessLevel`, `canUserEditWedding`, and `requireWeddingSuperAdmin`; updated `assertValidWeddingSlug` to support internal dot-slugs (`rahul.priya`) while blocking reserved routes and asset extensions; added dynamic plan-based `getAgencyMaxAdminSeats`; preserved `COOKIE_DOMAIN` / localhost parity.
     - **Multi-WABA Routing, Portal Links & Planner APIs ([messagingOrchestrator.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/messagingOrchestrator.ts), [inboundReplyService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/inboundReplyService.ts), [guestPortalRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/guestPortalRoutes.ts), [plannerRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/plannerRoutes.ts)):** Updated `buildGuestPortalUrl` to `weds.<domain>/<slug>/g/<token>`; added `resolveEffectiveWabaForWedding` + multi-WABA inbound matching; added `GET /portal/resolve-token/:accessToken` for slugless `/g/<token>`; added centralized `/weddings/:weddingId` view/edit enforcement (`403 WEDDING_EDIT_ACCESS_REQUIRED`), `GET /agency-overview`, `GET /chats/overview` (multi-wedding segmented paginated inbox), `POST/DELETE /waba-pool`, `PATCH /weddings/:weddingId/waba-override`, `GET/POST/PATCH/DELETE /team`, `POST /weddings/:weddingId/request-edit-access`, `POST /team/edit-requests/:requestId/resolve` (live SSE upgrade), and dev-only `POST /dev/switch-persona`.
  2. **Subdomain Routing, Token-Direct Pages & Eliminated Dual-Shell Mismatch (`web/src/proxy.ts`, `web/src/weds/lib/**`, `web/src/app/weds/**`):**
     - Updated [proxy.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/proxy.ts) to rewrite `weds.*` Planner roots (`/`, `/planner`, `/<slug>/planner`, `/<slug>/planner-live`) and `/weds/planner`, `/weds/<slug>/planner(-live)` directly onto `/` (`/?vertical=wedding_os&wedding=<slug>`) keeping clean browser URLs, while bypassing static asset extensions so dot-slugs (`rahul.priya`) rewrite safely.
     - Moved `.weds-viewport-shell` out of [weds/layout.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/weds/layout.tsx) into consumer wrappers; added [weds/g/[token]/page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/weds/g/%5Btoken%5D/page.tsx), [weds/crew/[passToken]/page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/weds/crew/%5BpassToken%5D/page.tsx), and unified redirects on `/weds/planner`, `/weds/[slug]/planner`, and `/weds/[slug]/planner-live`.
     - Added `buildWeddingPlannerHref` & `isWeddingSubdomainHost` in [routing.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/weds/lib/routing.ts) and updated `"Return to Planner View"` in [GuestMyInfoSheet.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestMyInfoSheet.tsx) & [HostConciergeSheets.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/host/HostConciergeSheets.tsx) to return directly into the Unified Full Tharo OS Planner Shell.
  3. **Two-Mode Planner Workspace, Executive Agency Bento Overview & Agency Team UI ([page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/page.tsx), [Header.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/layout/Header.tsx), [FloatingNavRail.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/layout/FloatingNavRail.tsx), [UtilitySidePanels.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/layout/UtilitySidePanels.tsx), [UserProfileModal.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/profile/UserProfileModal.tsx), [settingsCatalog.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/config/settingsCatalog.ts), [weddingConfig.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/config/verticals/weddingConfig.tsx), [WeddingPlannerHubView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPlannerHubView.tsx), [WeddingAgencyOverviewDashboard.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingAgencyOverviewDashboard.tsx), [WeddingPortfolioView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPortfolioView.tsx), [WeddingWhatsAppChatsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingWhatsAppChatsView.tsx), [WeddingTopBarViews.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTopBarViews.tsx), [WeddingTeamAccessSettingsSection.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTeamAccessSettingsSection.tsx)):**
     - Strictly guarded vertical-locking on `weds.*`, URL-driven Two-Mode Workspace (`Agency Overview Mode` disabling wedding-scoped sidebar/top-bar items with clear tooltips & rendering a 4-KPI Bento Liquid Glass Executive Command Centre — Events Pipeline, Ongoing/Upcoming Functions filtered by `Today | Week | Full Event`, Global Guests & Rooms, Spotlight Attention Radar, per-wedding telemetry cards with `Open Dashboard`, and Super Admin Agency Capacity & Senders — vs. `Active Wedding Context` opening the focused single-wedding Bento Dashboard), `Chats` segmented by wedding & WABA, `View-Only Access` banner + 1-click `Request Edit Access`, and `Settings -> Team & Wedding Access` management with dynamic `maxAdminSeats`, pending request approval, and dev-only Persona Switcher.
     - Fixed `Wedding.ts` `customDomain` index (`default: undefined` + `partialFilterExpression: { customDomain: { $type: 'string' } }`) preventing duplicate-null `E11000` errors when agencies create multiple weddings without custom domains.
- **Verification Results (Observed 2026-12-11):**
  - `kernel-os`: `npx tsc --noEmit` — **Passed (exit 0)**.
  - `kernel-os`: `npm run build` (`tsc`) — **Passed (exit 0)**.
  - `kernel-os`: `npx ts-node src/wedding/scripts/stressTestWeddingBackend.ts` — **All suites including Suite 13q passed (`exit 0`)**.
  - `web`: `npx next typegen`, `npx tsc --noEmit`, and `npm run build` (Next.js `16.4.6` Turbopack) — **Passed (`exit 0`)**.
- **Next Planned Milestone:** Hands-on local testing on `localhost:3000` & `weds.localhost:3000`, followed by **Entry 026 (Production Cutover)**.

---

## Entry 025.7 (Slice 1.1) — 2026-12-14 — Core Bridge Lockdown, RBAC Closure, Bounded Host Controls & Demo Isolation (`7bd2979`)

- **Who:** User + AI Coding Assistant
- **What Changed (Strict Wedding OS Isolation — Zero Non-Wedding Vertical Edits):**
  1. **Core Bridge Security & Sync Lockdown ([coreBridgeService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/coreBridgeService.ts)):**
     - Closed privilege escalation by evaluating Core `membership.role` *before* provisioning `WeddingUser` (managers/agents/viewers/hosts are never escalated to `super_admin`).
     - Eliminated per-request `agency.save()` writes during SSO reads, stopped resurrecting deleted WABA pool entries from stale `Tenant.channels`, preserved per-wedding `wabaOverride`, preserved lapsed Cashfree billing states, and supported phone-only Indian planner accounts without email.
  2. **RBAC Closures, Atomic Credits & Bounded Host Controls ([weddingAuth.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/middleware/weddingAuth.ts), [hostRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/hostRoutes.ts), [plannerRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/plannerRoutes.ts), [entitlementService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/entitlementService.ts), [Wedding.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Wedding.ts)):**
     - Enforced `canUserEditWedding` across mutating Host/Planner routes, guarded `POST/DELETE /templates`, re-verified `WeddingUser.isActive` & live `weddingPermissions` on `wed_sid_*` sessions, enforced Mongo `{ _id: { $in: allowedIds } }` scoping on `GET /weddings` & `/chats/overview`, and fixed `.tharo.tech` vs custom-domain vs localhost cookie parity.
     - Added per-wedding `hostPermissions`, `GET/DELETE /weddings/:weddingId/hosts` CRUD, and atomic `findOneAndUpdate` wedding credit consumption preventing double-spend races.
  3. **Demo Isolation & Pre-Sale Preview UI ([demoWeddingSeeder.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/demoWeddingSeeder.ts), [WeddingFormControls.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingFormControls.tsx), [WeddingPlannerHubView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPlannerHubView.tsx), [WeddingPortfolioView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPortfolioView.tsx)):**
     - Removed auto-hide Demo logic so creating real client weddings never deletes or hides the Udaipur sandbox (`All Weddings` queries `{ isDemo: false }` while Demo lives in Pre-Sale Demo Mode).
     - Added `WeddingReadOnlyGuard` for `view`-only admins across Planner tabs and persistent `Preview as Guest / Host` actions.
- **Verification Results:**
  - `kernel-os`: `npx tsc --noEmit`, `npm run build`, and `stressTestWeddingBackend.ts` (including **Suite 13r**) — **Passed (`exit 0`)**.
  - `web`: `npx next typegen`, `npx tsc --noEmit`, and `npm run build` — **Passed (`exit 0`)**.

---

## Entry 025.8 (Slice 1.2) — 2026-12-15 — RSVP Reminder Storm Fix, Leaky-Bucket Pacing, Redis SSE Replay & Planner Notifications (`7a902df`)

- **Who:** User + AI Coding Assistant
- **What Changed (Strict Wedding OS Isolation — Zero Non-Wedding Vertical Edits):**
  1. **RSVP Reminder Storm Fix & Rate-Limited Messaging ([messagingOrchestrator.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/messagingOrchestrator.ts), [MetaWhatsAppWeddingAdapter.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/adapters/messaging/MetaWhatsAppWeddingAdapter.ts), [MessageJob.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/MessageJob.ts), [ceremonyStateService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/ceremonyStateService.ts), [inboundReplyService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/inboundReplyService.ts)):**
     - Filtered `getWeddingChatTimeline` and `getMultiWeddingChatsOverview` to sent/simulated/failed statuses (stopping future queued jobs from rendering as sent bubbles) and stopped clamping late-RSVP past lead windows to `now`.
     - Wired actual `{ delayMs }` pacing from `redisLeakyBucketAcquire()`, added Meta `429`/`131056`/`131042` retry/dead-letter handling, added `{ status: 1, priority: 1, scheduledFor: 1 }` ESR index on `MessageJob`, cancelled queued jobs on `DELETE /ceremonies/:id`, stopped `Live Now`/`Mark Ended` from firing false `venue_swap` blasts, and added multi-wedding shared-WABA inbound disambiguation.
  2. **Redis SSE Replay, `/me` Guest Stream & Planner Notifications ([WeddingEventBus.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/adapters/events/WeddingEventBus.ts), [plannerRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/plannerRoutes.ts), [guestPortalRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/guestPortalRoutes.ts), [useNotificationManager.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/hooks/useNotificationManager.ts), [WeddingPlannerHubView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPlannerHubView.tsx)):**
     - Added Redis Pub/Sub cross-instance SSE fanout + `Last-Event-ID` event replay, tokenless cookie SSE (`/portal/:slug/me/events/stream`), and `GET /planner/notifications` backed by `ActivityLog` wired into the Planner Notification Bell.
- **Verification Results:**
  - `kernel-os`: `npx tsc --noEmit`, `npm run build`, and `stressTestWeddingBackend.ts` (including **Suite 13s**) — **Passed (`exit 0`)**.
  - `web`: `npx next typegen`, `npx tsc --noEmit`, and `npm run build` — **Passed (`exit 0`)**.

---

## Entry 025.9 (Slice 1.3) — 2026-12-16 — Private R2 Media Security, Sharp/PDF Watermarking, Async ZIPs & Connector SSO Sync (`93b797d`)

- **Who:** User + AI Coding Assistant
- **What Changed (Strict Wedding OS Isolation — Zero Non-Wedding Vertical Edits):**
  1. **Storage Security, Byte Caps & Server-Rasterized Watermarking ([PrivateR2WeddingAdapter.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/adapters/storage/PrivateR2WeddingAdapter.ts), [PendingMediaUpload.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/PendingMediaUpload.ts), [webhookRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/webhookRoutes.ts), [guestPortalRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/guestPortalRoutes.ts), [crewOfflineRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/crewOfflineRoutes.ts)):**
     - Added `sharp` and `pdf-lib` in `kernel-os` to replace raw base64 `<svg>` wrappers with server-rasterized PNG and multi-page PDF watermarked ID previews (fixing Crew PDF verification).
     - Enforced `assertValidWeddingStorageKey` across `mediaKeys[]`, `photoStorageKey`, and hotel check-in packs, added category-aware `ContentLength` upload caps (`15 MB` IDs/tickets, `50 MB` guest/BTS media), and created `PendingMediaUpload` for automatic 24-hour abandoned upload cleanup.
  2. **Async Archive Engine, Privacy Consent & Core SSO Bridge ([mediaAndArchiveService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/mediaAndArchiveService.ts), [authRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/authRoutes.ts), [WeddingRetentionArchiveView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingRetentionArchiveView.tsx), [GuestMomentsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestMomentsView.tsx), [CrewOfflineDeskView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/crew/CrewOfflineDeskView.tsx), [apiClient.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/weds/lib/apiClient.ts)):**
     - Converted Ceremony ZIP and Master Archive ZIP builds into async background jobs (`202 building` → `200 ready` / `failed`, with stale-build recovery), enforced explicit Planner privacy consent (`ARCHIVE_CONSENT_REQUIRED`), expanded DPDP retention purges across `mediaKeys[]`/game photos/archives (throttled via Redis lock), and added `POST /auth/core-sso` + Core JWT forwarding in `apiClient.ts`.
- **Verification Results:**
  - `kernel-os`: `npx tsc --noEmit`, `npm run build`, and `stressTestWeddingBackend.ts` (including **Suite 13t**) — **Passed (`exit 0`)**.
  - `web`: `npx next typegen`, `npx tsc --noEmit`, and `npm run build` — **Passed (`exit 0`)**.

---

## Entry 025.10 (Slice 2.1) — 2026-12-16 — Unified 3-Group Hairline Sidebar, 5-State Wedding Lifecycle, Dark Mode Surfaces & Zero-404 Demo Previews (`a740a28`)

- **Who:** User + AI Coding Assistant
- **What Changed (Strict Wedding OS Isolation — Zero Salon OS / Shared Primitive / `globals.css` / Core Chats Edits):**
  1. **Zero-404 Demo `Preview as Guest` & `Preview as Host` Handshake ([weddingAuth.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/middleware/weddingAuth.ts), [plannerRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/plannerRoutes.ts), [index.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/index.ts), [proxy.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/proxy.ts), [serverSession.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/weds/lib/serverSession.ts), [weds/[slug]/page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/weds/%5Bslug%5D/page.tsx), [weds/[slug]/host/page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/weds/%5Bslug%5D/host/page.tsx)):**
     - Deleted `GET /planner/agency-overview` and added `GET /planner/weddings/:weddingId/preview-link` issuing a 15-minute signed planner preview JWT (`purpose: 'planner_preview'`) while refreshing `wed_planner_sid`.
     - Forwarded `?preview=` strictly on Wedding routes in `proxy.ts` via `x-wedding-preview-token` into Next.js SSR fetches (`serverSession.ts`), fixing Demo Guest/Host SSR `404`s while keeping unauthenticated outsiders strictly `404`.
  2. **Always-Visible 3-Group Hairline Sidebar, Mobile 4-Slot Dock & Top-Right `Profile` ([weddingConfig.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/config/verticals/weddingConfig.tsx), [FloatingNavRail.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/layout/FloatingNavRail.tsx), [page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/page.tsx), [Header.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/layout/Header.tsx)):**
     - Locked the 3 always-visible Salon-style hairline sidebar groups with zero mode-switching friction: **Group 1 (`Wedding Workspace` / Pinned):** `Dashboard`, `All Weddings`, `Live Control`; **Group 2 (`Setup`):** `Details & Privacy`, `Team & Hosts`, `Theme & Invite Card`, `Templates`; **Group 3 (`Operations`):** `Ceremonies`, `Households & CSV`, `Rooms & Keys`, `Pickups & Vehicles`, `Memories & Archive`.
     - Deleted 5 legacy/duplicate Planner files (`WeddingAgencyOverviewDashboard.tsx`, `PlannerAgencyHub.tsx`, `PlannerLiveWorkspace.tsx`, `StandaloneTahoePlannerShell.tsx`, `PlannerCommsAndTriageTab.tsx`), removed duplicate sidebar `Broadcast` & `Reply Triage`, added the guarded `activeVertical === 'wedding_os'` 4-slot mobile dock (`Live | Guests | Rooms | Pickups`) + `<MobilePullToRefresh />` sync, and added a mobile-only (`lg:hidden`) top-right `Profile` avatar in `Header.tsx` strictly for `wedding_os`.
  3. **5-State Lifecycle, Persistent `DEMO MODE` Banner, Team & Hosts Panel & Opaque Dark Surfaces ([weddingLifecycle.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/weds/lib/weddingLifecycle.ts), [WeddingPlannerHubView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPlannerHubView.tsx), [WeddingPortfolioView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPortfolioView.tsx), [WeddingTeamHostsPanel.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTeamHostsPanel.tsx), [WeddingTopBarViews.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTopBarViews.tsx), [WeddingPlannerDarkSurfaces.css](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPlannerDarkSurfaces.css), [WeddingBento.module.css](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/widgets/WeddingBento.module.css)):**
     - Added deterministic 5-state lifecycle filtering (`All | Live | Active | Upcoming | Draft | Completed`) in `All Weddings`, persistent `DEMO MODE` banner across Dashboard & sub-views when the Udaipur sandbox is active, Dashboard-only RBAC Wedding Switcher, embedded shared `Templates` under `Setup`, `WeddingTeamHostsPanel.tsx` with Co-Planner `WeddingReadOnlyGuard`, Filter Drawer close controls (`PanelLeftClose`/`X`) across Ceremonies/Households/Logistics, and opaque Wedding Dark Mode surfaces strictly scoped to `.dark #wedding-os-workspace` & `WeddingBento.module.css`.
- **Verification Results (Observed 2026-12-16):**
  - `kernel-os`: `npx tsc --noEmit` and `stressTestWeddingBackend.ts` (including `/planner/agency-overview` `404` & Demo `preview-link` `200`/`404` assertions) — **Passed (`exit 0`)**.
  - `web`: `npx next typegen`, `npx tsc --noEmit`, and `npm run build` — **Passed (`exit 0`)**.
  - `git status --short`: **Zero Salon OS / shared primitive / `globals.css` / Core Chats edits confirmed.**
- **Next Planned Milestone:** **Slice 2.2** (Dashboard 4-step Guided Setup Progress Strip, Setup decomposition, Acting Lead delegation & Lean 3-step Create Wedding).


---

## Entry 025.11 (Slice 2.2) — 2026-12-16 — Dashboard 4-Step Setup Progress Strip, Decomposed 4-Tab Setup, Acting Lead Delegation & Lean 3-Step Create Wedding

- **Who:** User + AI Coding Assistant
- **What Changed (Strict Wedding OS Isolation — Zero Salon OS / Shared Primitive / `globals.css` / Core Chats / Core Shell Edits):**
  1. **Backend Models, Seat Cap Guard & Acting Lead Delegation ([Wedding.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Wedding.ts), [WeddingUser.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/WeddingUser.ts), [HostGuestRequest.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/HostGuestRequest.ts), [weddingAuth.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/middleware/weddingAuth.ts), [authService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/authService.ts), [plannerRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/plannerRoutes.ts), [stressTestWeddingBackend.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/scripts/stressTestWeddingBackend.ts)):**
     - Added `venueCountry`, `customCommunityLabel`, `dietaryPreset`, and `setupChecklistDismissed` on `Wedding`; per-wedding `weddingRole` (`lead_planner | co_planner | coordinator`) + `hostSide` (`bride | groom | both`) on `WeddingUser`; and `requestType` (`new_household | extra_seat`) + `targetHouseholdId` on `HostGuestRequest`.
     - Added `POST /planner/weddings/:weddingId/delegate-lead` (Acting Lead delegation demoting previous Lead to `co_planner` with `edit`, logging `ACTING_LEAD_DELEGATED` with `entityType: 'wedding'`, and emitting `wedding.lead_delegated` SSE scoped to `'planner'`).
     - Added `maxAdminSeats` enforcement on inline Lead Partner creation in `POST /weddings` & `PATCH /weddings/:weddingId`, dietary preset meal/bar auto-seeding, `hostSide` persistence in `GET/POST /hosts`, and **Suite 13u** in `stressTestWeddingBackend.ts`.
  2. **Dashboard 4-Step Guided Setup Progress Strip ([WeddingSetupProgressStrip.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingSetupProgressStrip.tsx), [WeddingPlannerHubView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPlannerHubView.tsx)):**
     - Added a dismissible 4-milestone onboarding strip (`1. Family & Dates → 2. Team & Hosts → 3. Theme & Invite → 4. Privacy & Templates`) above Dashboard Bento widgets that auto-hides once all 4 steps complete (unless `draft`) and listens for `wedding.lead_delegated` SSE events live.
  3. **Decomposed 4-Tab Setup Details & Plain-Language Privacy ([WeddingInviteConfigPanel.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingInviteConfigPanel.tsx), [weddingSetupConstants.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/weds/lib/weddingSetupConstants.ts)):**
     - Decomposed the monolithic Setup wall into 4 calm `SalonSegmentedControl` tabs: **`Core & Dietary`** (12 global destination Country → Auto-Timezone presets + Custom IANA, 1-click Family Dietary Presets `Pure Veg | Jain | Non-Veg + Bar`, custom tags, Bar toggle, RSVP prompts), **`Invite Tiers`**, **`Helpdesk & Buffers`**, and **`Guest ID Privacy`** (plain-language auto-delete wording with zero `"DPDP"` jargon). Removed the duplicate `Invitation Theme & Host Confirmation` card (belongs strictly in `Theme & Invite Card`).
  4. **Acting Lead Delegation UI, Host Side Badges & Trimmed Settings Directory ([WeddingTeamHostsPanel.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTeamHostsPanel.tsx), [WeddingTeamAccessSettingsSection.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTeamAccessSettingsSection.tsx)):**
     - Added per-wedding role badges (`Lead Planner | Co-Planner | Coordinator`), 1-click **`Delegate Acting Lead`** button, and `Bride Side | Groom Side | Both` (`hostSide`) selector & badges in `WeddingTeamHostsPanel.tsx`.
     - Removed the bloated N×M wedding permission matrix from `WeddingTeamAccessSettingsSection.tsx`, keeping it a crisp Agency Team Directory with seat quotas and assigned-wedding counts.
  5. **Lean 3-Step Create Wedding Drawer ([WeddingPortfolioView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPortfolioView.tsx)):**
     - Added Country → Auto-Timezone, Custom Tradition label (when `Other`), Family Dietary Preset (`Pure Veg | Jain | Non-Veg + Bar`), Agency Team Lead Planner quick-pick, and moved `Venue Setting` into the collapsible `Advanced` section.
- **Verification Results (Observed 2026-12-16):**
  - `kernel-os`: `npx tsc --noEmit`, `npm run build`, and `stressTestWeddingBackend.ts` (all suites 1–13u including new **Suite 13u**) — **Passed (`exit 0`)**.
  - `web`: `npx next typegen`, `npx tsc --noEmit`, and `npm run build` — **Passed (`exit 0`)**.
  - `git status --short`: **Zero Salon OS / shared primitive / `globals.css` / Core Chats / shared shell edits confirmed.**
- **Next Planned Milestone:** **Slice 2.3** (Ceremonies View vs. Edit separation & custom duration, Households Contacts vs. Households + Extra Seat review, Rooms Multi-Property Grid + Reveal Lock, Pickups Vehicles/Staff + Free/Busy, and Memories/Archive).


---

## Entry 025.12 (Slice 2.3) — 2026-12-16 — Agency Contacts Phonebook (.vcf/CSV/XLSX), Setup→Ops Auto-Wiring Schema, Households & Ceremonies View vs Edit Overhaul

- **Who:** User + AI Coding Assistant
- **What Changed (Strict Wedding OS Isolation — Zero Salon OS / Shared Primitive / `globals.css` / Core Chats Edits; 1-Line `activeVertical === 'wedding_os'` Guard in `page.tsx`):**
  1. **Agency `WeddingContact` Phonebook & `.vcf` / Google CSV / Excel Importer ([WeddingContact.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/WeddingContact.ts), [contactImportService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/contactImportService.ts), [plannerRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/plannerRoutes.ts), [WeddingContactsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingContactsView.tsx), [WeddingPlannerHubView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPlannerHubView.tsx), [page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/page.tsx)):**
     - Added agency-wide `WeddingContact` collection (`{ agencyId, phoneE164, fullName }` unique index, plus isolated `isDemo: boolean` flag) with deterministic `.vcf` (iPhone/Android vCard), Google Contacts CSV, and Excel staging parser, E.164 normalization, shared-phone grouping preview (`"Group into 1 Household"` default), and 1-click promotion into any wedding's `Household` list with Invite Tier & Wave assignment.
     - Added automatic isolated **Demo Contacts Seeding** (`ensureDemoContactsSeeded` in [demoWeddingSeeder.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/demoWeddingSeeder.ts): 18 Udaipur sample contacts across 3 mock source files, including 8 already in Demo Wedding + 10 `Ready` with 2 shared-phone couples), strictly filtered to `isDemo: true` in Demo Mode and completely hidden/blocked on real weddings.
     - Wired Top-Bar **`Contacts`** strictly inside `activeVertical === 'wedding_os'` (`page.tsx:1535`) to render `<WeddingContactsView />`.
  2. **Setup→Operations Auto-Wiring Schema, Gate-0 WhatsApp Mute & Host Side Isolation ([Wedding.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Wedding.ts), [Household.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Household.ts), [weddingAuth.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/middleware/weddingAuth.ts), [ceremonyGates.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/utils/ceremonyGates.ts), [messagingOrchestrator.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/messagingOrchestrator.ts), [householdImportExportService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/householdImportExportService.ts), [hostRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/hostRoutes.ts), [guestPortalRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/guestPortalRoutes.ts)):**
     - Added `needsRoom`, `needsPickup`, `inviteWave`, `inviteOpenedAt`, `inviteLinkClicks`, `whatsappOptOut` (Gate-0 `WHATSAPP_OPT_OUT` across reminders & wave blasts), `sangeetPerformanceOptIn`, `'maybe'` RSVP status, fixed `TravelLegSchema.departureTime`, unique partial `{ weddingId, primaryPhoneE164 }`, atomic `familyInviteCode` retry, and `__v` optimistic lock (`409 RSVP_CONFLICT_RETRY`).
     - Added `hostSideIsolation` enforcement in `hostRoutes.ts` (scoping Bride/Groom hosts to their side + `both` when enabled), `POST /host/weddings/:id/intake` + `POST /planner/weddings/:id/host-intake/apply`, and `extra_seat` (`+1`) `HostGuestRequest` cap expansion.
  3. **Setup Controls, Households & Ceremonies View vs Edit Overhaul ([WeddingInviteConfigPanel.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingInviteConfigPanel.tsx), [WeddingTeamHostsPanel.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTeamHostsPanel.tsx), [PlannerHouseholdsTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerHouseholdsTab.tsx), [WeddingCeremoniesView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingCeremoniesView.tsx)):**
     - Exposed RSVP Deadline, Gift/Shagun Policy, Allow Maybe RSVP, Dance Opt-In, and Outstation-Only ID Proof toggle in `Setup → Details & Privacy`, plus `hostSideIsolation` toggle, Host Kickoff Intake apply banner, and 1-click Copy/WhatsApp Host links in `Setup → Team & Hosts`.
     - Upgraded `PlannerHouseholdsTab` with top `All | NRI | Outstation | Local` bar, Wave & `Maybe` filters, removed duplicate Setup sub-tab & filter exports, added strict View vs Edit Inspector toggle (showing Stay/Pickup queues, Wave, Link opens & WhatsApp Mute), `+1` Extra Seat request badges, and `SalonPagedForm` Invite Host with `hostSide`.
     - Overhauled `WeddingCeremoniesView` with strict Read-Only View Inspector vs 3-page Edit `SalonPagedForm`, plain-language labels, optional collapsed Backup Venue (removing bogus auto-fill), fixed `dressColorSwatches: []` clearing & Card View swatches, `PATCH` `themeTokens` sync, and Delete in both Table & Card views with live confirmed-guest & photo impact count (`GET /ceremonies/:id/delete-impact` + full cascade cleanup).
- **Verification Results (Observed 2026-12-16):**
  - `kernel-os`: `npx tsc --noEmit`, `npm run build`, and `stressTestWeddingBackend.ts` (all suites **1–13v** including new **Suite 13v**) — **Passed (`exit 0`)**.
  - `web`: `npx next typegen`, `npx tsc --noEmit`, and `npm run build` — **Passed (`exit 0`)**.
  - `git status --short`: **Zero Salon OS / shared primitive / `globals.css` / Core Chats edits confirmed.**
- **Next Planned Milestone:** **Slice 2.4** (`Rooms & Keys` auto-reading `needsRoom === 'yes'`, `Pickups & Vehicles` full Vehicle/Driver CRUD + Pending Flight queue, Read-Only Caterer Link & `Memories & Archive` polish).

---

## Entry 025.13 (Slice 2.4) — 2026-12-16 — `Rooms & Keys` Auto-Wiring + `Pickups & Vehicles` Full Vehicle/Driver CRUD & Two-Bucket Queues

- **Who:** User + AI Coding Assistant
- **What Changed (Strict Wedding OS Isolation — Zero Salon OS / Shared Primitive / `globals.css` / Core Chats / Shared Shell Edits):**
  1. **Rooms Auto-Wiring, Bulk Range, `.xlsx/.csv` Rooming Sheet Import & Key Handover CAS ([Room.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Room.ts), [roomAllocatorService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/roomAllocatorService.ts), [plannerRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/plannerRoutes.ts)):**
     - Added `'maintenance'` visibility and `keyHandedOver` / `keyHandedOverAt` tracking on `Room`.
     - Filtered `autoSuggestRoomAllotment` strictly to `needsRoom === 'yes'` (or legacy `unknown` where `guestOrigin !== 'local'`), automatically excluding `'local'` and `'own_stay'` households while keeping Early Check-In 100% manual (`skippedNotNeedingRoomCount`, `skippedEarlyArrivalCount`).
     - Added `POST /weddings/:weddingId/rooms/bulk-range`, `POST /weddings/:weddingId/rooms/import-file` (`.xlsx`/`.csv`), `DELETE /weddings/:weddingId/rooms/:roomId`, and optimistic `expectedVersion` CAS (`409 ROOM_VERSION_CONFLICT`) + `keyHandedOver`/`hamperPlaced` toggles + household-scoped SSE updates on `PATCH /rooms/:roomId`.
  2. **Pickups Two-Bucket Queues, Bug Fixes & Full Vehicle/Driver CRUD ([TravelBatch.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/TravelBatch.ts), [pickupClusterService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/pickupClusterService.ts), [plannerRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/plannerRoutes.ts), [stressTestWeddingBackend.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/scripts/stressTestWeddingBackend.ts)):**
     - Added `vehicleType` (`sedan | suv | tempo_traveller | bus | coach | other`), `capacity`, and `notes` to `TravelBatch`; fixed the `'GENERIC'` carrier clustering bug and removed the hardcoded fake driver phone `+919820000101`.
     - Added `GET /weddings/:weddingId/pickups/queues` separating `needsPickup === 'yes'` families into **Ready to Cluster** (confirmed arrival/departure timestamps) and **Flight Details Pending** (missing timestamps).
     - Added full Vehicle & Driver CRUD (`POST / PATCH / DELETE` on `/weddings/:weddingId/pickup-batches` and `/pickups` aliases) supporting driver updates, vehicle metadata, and incremental `addHouseholdIds` / `removeHouseholdIds`, verified end-to-end by new **Suite 14v** in `stressTestWeddingBackend.ts`.
  3. **Frontend `Rooms & Keys` & `Pickups & Vehicles` Overhaul ([WeddingRoomsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingRoomsView.tsx), [WeddingPickupsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPickupsView.tsx), [PlannerLogisticsTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerLogisticsTab.tsx)):**
     - Created dedicated `WeddingRoomsView.tsx` featuring a calm 0-room onboarding card (`Add Room Range`, `Upload Rooming Sheet (.xlsx/.csv)`, `Download Sample Sheet`), 4-card KPI strip (`Total Rooms | Allocated | Available | Needs Room Queue` drawer), Table & Property Tiles layouts, Swap Mode, 1-click Auto-Suggest & Publish, and strict View vs Edit Room Inspector (`Key Handed Over` & `Welcome Hamper Placed` toggles, 1-tap WhatsApp Room Card share, Edit/Delete via `TahoeConfirmPopover`).
     - Created dedicated `WeddingPickupsView.tsx` featuring 3 tabs (`Arrivals | Departures | Ground Crew`), 4-card KPI strip, collapsible Two-Bucket Queue strip (`Ready to Cluster` with inline Assign-to-Vehicle & 1-click Auto-Cluster vs `Flight Details Pending` with 1-tap WhatsApp reminder), full **`+ Add Vehicle / Driver`** 2-page `SalonPagedForm`, strict View vs Edit/Delete Vehicle Inspector with 1-tap **`Send Driver & Cab Details`** WhatsApp share per assigned family, preserved 72h Crew Pass creation & PIN reset, and Pickup/Caterer `.xlsx` exports.
     - Converted `PlannerLogisticsTab.tsx` from a 2,496-line monolith into a clean 48-line delegating wrapper preserving exact prop compatibility.
- **Verification Results (Observed 2026-12-16):**
  - `kernel-os`: `npx tsc --noEmit`, `npm run build`, and `stressTestWeddingBackend.ts` (all suites **1–14v** including new **Suite 14v**) — **Passed (`exit 0`)**.
  - `web`: `npx next typegen`, `npx tsc --noEmit`, and `npm run build` — **Passed (`exit 0`)**.
  - `git status --short`: **Zero Salon OS / shared primitive / `globals.css` / Core Chats / shared shell edits confirmed.**
- **Next Planned Milestone:** **Phase 3 (Slice 3.1)** — Elder-Friendly Guest Portal, Bounded Host Lounge & Instant Table QR Moments.

---

## Entry 025.14 (Slice 3.1) — 2026-12-17 — Elder-Friendly Guest Portal, Floating Pill Dock, Bounded Host Lounge & Zero-OTP Table QR Moments

- **Who:** User + AI Coding Assistant
- **What Changed (Strict Wedding OS Isolation — Zero Salon OS / Shared Primitive / `globals.css` / Core Chats / Shared Shell Edits):**
  1. **Backend Privacy, Pagination, Atomic Games, Guest `+1` & Zero-OTP Table QR ([ceremonyStateService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/ceremonyStateService.ts), [mediaAndArchiveService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/mediaAndArchiveService.ts), [routes/index.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/index.ts), [guestPortalRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/guestPortalRoutes.ts), [hostRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/hostRoutes.ts), [plannerRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/plannerRoutes.ts), [stressTestWeddingBackend.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/scripts/stressTestWeddingBackend.ts)):**
     - Stripped real venue locations from unauthenticated public `GET /:slug/calendar.ics` (`hidePrivateVenueDetails: !household`), keeping real venues strictly for verified household links/sessions.
     - Stripped `reactedByKeys` completely from `getPaginatedGuestMediaFeed` & Host `guestCamPhotos` (preventing cross-household ID exposure), added paginated `GET /portal/:slug/me/media` & `GET /portal/:slug/me/blessings`, and replaced read-modify-write game submission with atomic `$pull` + `$push` updates in `submitGameResponse`.
     - Added signed, rate-capped (10 uploads / 15 min per device), pauseable zero-OTP Dining Table QR APIs (`GET /:slug/table-qr/status`, `POST /:slug/table-qr/upload-url`, `POST /:slug/table-qr/media` defaulting strictly to `moderationStatus: 'pending_review'`), plus `PATCH /host/weddings/:weddingId/table-qr` and `PATCH /planner/weddings/:weddingId/table-qr`.
     - Added `POST /portal/:slug/me/extra-seat-request` for Guest **`Request +1`** approval flow and expanded `GET /host/weddings/:weddingId/dashboard` with `maybeCount`, `pendingMediaCount`, `tableQrEnabled`, `tableQrToken`, and `cateringBreakdown` (`Veg | Jain | Non-Veg | Kids | Bar`).
     - Added **Suite 15v** in `stressTestWeddingBackend.ts` verifying every Slice 3.1 contract end-to-end.
  2. **Elder-Friendly Guest Portal, `GuestUpdatesSheet` & Zero-OTP Table QR Upload Funnel ([WeddingLocaleProvider.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/WeddingLocaleProvider.tsx), [wedding.css](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/weds/wedding.css), [GuestUpdatesSheet.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestUpdatesSheet.tsx), [GuestBottomNavShell.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestBottomNavShell.tsx), [GuestMyInfoSheet.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestMyInfoSheet.tsx), [TableQrUploadView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/TableQrUploadView.tsx), [upload/page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/weds/%5Bslug%5D/upload/page.tsx)):**
     - Added persistent **`Aa` Large Text Mode** (`.weds-large-text`) + **`LocalePillSwitcher`** (`EN | HI`) across signed-in Guest & Host headers.
     - Built full `GuestUpdatesSheet.tsx` wired to Header **Bell** with live count badge & Gate-1 `/me/updates` feed.
     - Upgraded mobile navigation on both Guest Portal & Host Lounge to an **Apple iOS 26 floating rounded pill capsule dock** (`.weds-floating-pill-dock`).
     - Upgraded `GuestMyInfoSheet.tsx` with 3-state **`Going | Maybe | Unable`**, **`Sangeet / Dance Performance Opt-In`**, inline **`Request Extra Seat (+1)`**, and explicit **`Venue Time`** timezone badge on travel pickers.
     - Created `/weds/[slug]/upload` (`TableQrUploadView.tsx`) for zero-OTP table camera uploads with client-side photo compression, short video support, and calm paused/submitted states.
  3. **Bounded Host Lounge Upgrades ([HostCelebrationView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/host/HostCelebrationView.tsx)):**
     - Added live **Guest Search bar**, dedicated **`Maybe`** (`Will Decide Later`) count & filter pill (`All | Confirmed | Maybe | Pending | Outstation`), and a **Catering & Dietary Count** card (`Veg | Jain | Non-Veg | Kids | Bar`).
     - Added **Dining Table QR Camera** control card (`Copy QR Link` + 1-tap **`Pause QR / Resume Uploads`**) and upgraded moderation cards to preview both photos and `<video controls playsInline>` clips with `awaiting review` badge and 1-tap `Approve` / `Hide`.
- **Verification Results (Observed 2026-12-17):**
  - `kernel-os`: `npx tsc --noEmit`, `npm run build`, and `stressTestWeddingBackend.ts` (all suites **1–15v** including new **Suite 15v**) — **Passed (`exit 0`)**.
  - `web`: `npx next typegen`, `npx tsc --noEmit`, and `npm run build` — **Passed (`exit 0`)**.
  - `git status --short`: **Zero Salon OS / shared primitive / `globals.css` / Core Chats / shared shell edits confirmed.**
- **Slice 3.1.5 Gap-Closure Patch (2026-12-17):**
  - Updated Planner printable Table QR in [WeddingRetentionArchiveView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingRetentionArchiveView.tsx) to encode zero-OTP `/<slug>/upload?t=<tableQrToken>` + added 1-tap `Activate / Pause / Resume Table QR` button.
  - Upgraded [useGuestPortalData.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/useGuestPortalData.ts) to support tokenless `/me/events/stream` SSE + exponential backoff reconnect + offline→online auto-reload.
  - Added Per-Ceremony selection pills per member in [GuestMyInfoSheet.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestMyInfoSheet.tsx), wired `"Load More Photos"` / `"Load More Blessings"` in [GuestMomentsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestMomentsView.tsx), replaced static `"Synced"` & silent photo/blessing truncation + merged `customPaletteOverrides` in [HostCelebrationView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/host/HostCelebrationView.tsx), fixed dark-theme confirmation tokens in [GuestBottomSheet.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestBottomSheet.tsx), removed `E.164` jargon in [EnterCelebrationLoginCard.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/EnterCelebrationLoginCard.tsx), and deleted unused `GuestMyStayView.tsx`.
- **Next Planned Milestone:** **Slice 3.2** (Luxury Invitation & Destination Theme Studio) + **Saved User Reminder:** Revisit Planner OS polish pass alongside remaining Phase 3.2 / Phase 4 Planner slices.

---

## Entry 025.15 (Slice 3.2) — 2026-12-17 — Luxury Invitation & Destination Theme Studio, CSS 3D Wax Seal, R2 Artwork Upload & WCAG AA Contrast Guard

- **Who:** User + AI Coding Assistant
- **What Changed (Strict Wedding OS Isolation — Zero Salon OS / Shared Primitive / `globals.css` / Core Chats / Shared Shell Edits):**
  1. **Backend Artwork Vault, Invite Card Mode & WCAG AA Contrast Guard ([Wedding.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/Wedding.ts), [plannerRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/plannerRoutes.ts), [routes/index.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/index.ts), [stressTestWeddingBackend.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/scripts/stressTestWeddingBackend.ts)):**
     - Added `inviteCardMode` (`'layered_theme' | 'full_custom_designer'`), `backdropWebpKey`, `archFrameWebpKey`, and `crestWebpKey` on `Wedding`.
     - Added `POST /api/wedding/planner/weddings/:weddingId/theme-artwork/upload-url` issuing scoped private R2 presigned PUT URLs for `.webp`/`.png`/`.jpg` invitation backdrops, monogram crests, and custom designer cards.
     - Extended `PATCH /api/wedding/planner/weddings/:weddingId/theme-design` with `assertValidWeddingStorageKey` tenant validation, `PendingMediaUpload` attachment, signed preview URLs (`backdropWebpUrl`, `archFrameWebpUrl`, `crestWebpUrl`), and server-side **WCAG 2.1 AA contrast validation** (`>= 4.5:1` between resolved background/surface and ink, returning `400 CONTRAST_TOO_LOW` on unreadable palettes).
     - Updated `GET /api/wedding/:slug/public-invite` and `GET /api/wedding/planner/weddings/:weddingId/overview` to return `inviteCardMode` and signed R2 artwork URLs.
     - Added **Suite 16v** in `stressTestWeddingBackend.ts` verifying artwork MIME validation, cross-wedding key rejection (`403`), WCAG AA contrast rejection (`400 CONTRAST_TOO_LOW`), valid luxury palette save (`200`), and `public-invite` hydration.
  2. **Luxury Cover Performance, CSS 3D Wax Seal, Contrast Fixes & Post-Attendance Replay ([sharedPrimitives.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/themes/sharedPrimitives.tsx), [ThemeCoverLoader.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/themes/ThemeCoverLoader.tsx), [WeddingEnvelopeSeal.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/WeddingEnvelopeSeal.tsx), [PublicInviteExperience.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/PublicInviteExperience.tsx), [EnterCelebrationLoginCard.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/EnterCelebrationLoginCard.tsx), [GuestCalendarPromptModal.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestCalendarPromptModal.tsx), [GuestIdMaskingModal.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestIdMaskingModal.tsx), [LocalePillSwitcher.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/LocalePillSwitcher.tsx), [GuestHomeView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestHomeView.tsx), [GuestMyInfoSheet.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/GuestMyInfoSheet.tsx), [layout.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/weds/%5Bslug%5D/layout.tsx), [page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/weds/%5Bslug%5D/page.tsx), [useGuestPortalData.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/guest/useGuestPortalData.ts), [routing.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/weds/lib/routing.ts)):**
     - Replaced `<feTurbulence>` SVG noise filter in `TactilePaperFrame` with a GPU-safe CSS micro-weave pattern.
     - Upgraded `WeddingEnvelopeSeal` with true CSS 3D top-flap lift (`perspective: 1100px`, `rotateX(-165deg)`) and rising stationery peek (`prefers-reduced-motion` safe).
     - Fixed all 16+ `--wed-primary` + `--wed-bg` contrast bugs by switching button/pill labels to `var(--wed-primary-ink)` across light & dark themes.
     - Merged `customPaletteOverrides` on SSR (`[slug]/layout.tsx`) and offline IndexedDB cache (`useGuestPortalData.ts`).
     - Added full-bleed responsive **`Full Custom Designer Card`** rendering in `ThemeCoverLoader.tsx` & `ThemeMobilePreviewFrame.tsx`.
     - Added **"View Invitation Card"** buttons inside Guest `Home` & `My Info & Pass` linking to `?view=invite&replay=1` with a `"Return to Pass"` pill on the cover.
  3. **Planner Theme Studio & Neutral Crest Default ([PlannerThemeDesignTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerThemeDesignTab.tsx), [ThemeMobilePreviewFrame.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/themes/ThemeMobilePreviewFrame.tsx), [WeddingPortfolioView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPortfolioView.tsx), [themeEngine.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/weds/lib/themeEngine.ts)):**
     - Added `Layered Theme Card | Full Custom Designer Card` segmented toggle, direct private-R2 upload buttons for Backdrop/Designer Card & Monogram Crest, live **WCAG AA Readability** pill, and live **Host Approval** KPI card.
     - Removed hardcoded `|| Shree Ganeshay Namah ||` initial default in `WeddingPortfolioView.tsx` so interfaith/non-Hindu weddings start neutral.
- **Verification Results (Observed 2026-12-17):**
  - `kernel-os`: `npx tsc --noEmit`, `npm run build`, and `stressTestWeddingBackend.ts` (all suites **1–16v** including new **Suite 16v**) — **Passed (`exit 0`)**.
  - `web`: `npx next typegen`, `npx tsc --noEmit`, and `npm run build` — **Passed (`exit 0`)**.
  - `git status --short`: **Zero Salon OS / shared primitive / `globals.css` / Core Chats / shared shell edits confirmed.**
- **Next Planned Milestone:** **Phase 4 — Slice 4.1** (Isolated Salon OS Chat Mirror, Paper-Style Templates & Top-Bar Broadcast Cleanup — after inspecting Salon OS Broadcast/Chats read-only first!).


---

## Entry 025.16 (Slice 3.2.5) — 2026-12-18 — RSC Crash Fix, Demo/Dashboard Polish, Upstream Sync (`6619301`) & Full Cross-Device `@container` / Toolbar / Chats / Pickups Stabilization

- **Who:** User + AI Coding Assistant
- **What Changed (Strict Wedding OS Isolation — Zero Salon OS / Shared `Salon*` Primitive / `globals.css` / Core Chats Edits):**
  1. **Prior Stabilized Commits Pushed to `origin/develop` (`37d4553` → `6619301`):**
     - `37d4553`: Fixed Next.js RSC crash on `/weds/[slug]/*` by moving `mergeDesignerTokens` from `'use client'` `sharedPrimitives.tsx` into pure isomorphic [themeEngine.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/weds/lib/themeEngine.ts), and added empty-state reset in `WeddingRoomsView.tsx`.
     - `06f53b9`: Replaced bulky full-width yellow `DEMO MODE` banner across every page with a quiet inline `Demo Mode` pill beside page titles, scoping `Preview Guest`, `Preview Host`, and `Create Real Wedding` strictly to `Dashboard` & `All Weddings`.
     - `1d04ad5` & `97078e0`: Polished Dashboard header spacing, wired single alert bar to Top-Bar `Chats`, fixed `needsRoom` room blocker math (`plannerRoutes.ts`) and deduplicated `unreviewed_total` WhatsApp inbox count (`inboundReplyService.ts`), switched Bento copy to plain language (`Guests`, `Confirmed Families`, `WhatsApp Inbox`, `Ceremony Pulse` time), and improved Mobile (`390px`) & Tablet (`768px–1024px`) ergonomics across Dashboard & Rooms.
     - `6619301`: Zero-conflict pull/merge of 22 upstream Salon/Core commits (`fd0a9b8..f74147c`) + verified fast-forward push to `origin/develop`.
  2. **Post-Pull Cross-OS Leak Fixes (Strictly `wedding_os`-Gated):**
     - [BranchContext.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/context/BranchContext.tsx): Stopped Salon/Dental branch fixtures (`Luxury Salon Calicut / Kerala`, etc.) from leaking into Wedding OS's sidebar header and `tharo_branches_wedding_os` cache.
     - [page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/page.tsx): Prevented `fetchTenantData` real-tenant vertical alignment from overriding explicit Wedding OS sessions (`?vertical=wedding_os` or `weds.*` subdomain) back to `'salon'`.
     - [settingsCatalog.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/config/settingsCatalog.ts): Hid Salon-only Settings sections (`payroll_commissions`, `loyalty_inventory`) and 8 `deep-salon-*` search entries when `verticalConfig.id === 'wedding_os'`.
     - [CommandSearchModal.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/layout/CommandSearchModal.tsx): Rewired dead Wedding `⌘K` `"Reply Triage"` action to live `Chats` tab (`onTabChange('chats')`).
  3. **Wedding Chats, Pickups & Full Cross-Device `@container` / Toolbar Sweep:**
     - [WeddingWhatsAppChatsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingWhatsAppChatsView.tsx): Defaulted `Family Hospitality Dossier` to closed + slide-over drawer below `2xl` (`1536px`), narrowed Column 1 (`272px–332px`), made chat `<header>` `@container`-aware and overflow-safe (fixing 1-letter vertical title squish and left-sidebar clipping), removed redundant `Open in WhatsApp` header pill, and wrapped left Desk filter chips cleanly.
     - [pickupClusterService.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/pickupClusterService.ts) & [WeddingPickupsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPickupsView.tsx): Added missing `memberCount` to `readyToCluster` queue items (fixing blank `pax` badges), moved `Auto-Cluster` to `...` overflow menu, fixed single-line `Assign vehicle` dropdown, and replaced sliced horizontal queue strip with a paged 1/2/3-column `@container` grid.
     - **All 11 Wedding Toolbars & All 9 Wedding Tables/Card Grids** ([WeddingCeremoniesView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingCeremoniesView.tsx), [PlannerHouseholdsTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerHouseholdsTab.tsx), [WeddingRoomsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingRoomsView.tsx), [WeddingContactsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingContactsView.tsx), [WeddingPickupsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPickupsView.tsx), [WeddingPortfolioView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPortfolioView.tsx), [WeddingLiveControlView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingLiveControlView.tsx), [WeddingBroadcastView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingBroadcastView.tsx), [WeddingTopBarViews.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTopBarViews.tsx), [WeddingFormControls.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingFormControls.tsx)): Removed overriding `compact={filterController.isToolbarCompact}` props on `<SalonSegmentedControl>`, calibrated `compactThreshold` (`780–940px`) on every `<SalonToolbarBar>`, added missing `@container` boundaries to every center column, table shell, and card grid wrapper (fixing narrow-pane column merging & `3→2→1` grid scaling), upgraded Contacts table to `@container` labeled merging, bounded tall Ceremonies directions & added `Privacy & Access` filter, and switched outer wrappers to `lg:overflow-hidden` + `pb-24 lg:pb-2` for smooth Mobile/Tablet scrolling.
- **Verification Results (Observed 2026-12-18):**
  - `kernel-os`: `npx tsc --noEmit` (**PASS `0` errors**) & `stressTestWeddingBackend.ts` Suites **1–16v** (**PASS `0` failures**).
  - `web`: `npx tsc --noEmit` (**PASS `0` errors**).
  - `git status --short`: **Zero Salon OS / `Salon*` primitive / `globals.css` / Core Chats edits confirmed.**
- **Next Planned Milestones:** Remaining minor **Slice 3.2** Theme Studio polish items (`royal_rajasthani.tsx` blessing cleanup, `DestinationHorizonAccent.tsx`, `ThemeMobilePreviewFrame`, `ThemePreset.ts` artwork keys, `minimal_ivory` accent contrast) → **Phase 4 — Slice 4.1** (Isolated Salon Chat Mirror, Paper-Style Templates & Top-Bar Broadcast Cleanup) → **Slice 4.2** → **Phase 5**.

---

## Entry 025.17 (Slice 3.2.6) — 2026-12-18 — Upstream Sync (`5085bc7`), Editorial Luxury Dashboard Upgrade & 100% Slice 3.2 Theme Studio Completion

- **Who:** User + AI Coding Assistant
- **What Changed (Strict Wedding OS Isolation — Zero Salon OS / Shared `Salon*` Primitive / `globals.css` / Core Chats / Shared Shell Edits):**
  1. **Upstream Sync (`origin/develop` @ `5085bc7`):**
     - Committed Slice 3.2.5 (`5bdee7e`) locally and cleanly merged 3 upstream commits (`5085bc7`, `dded44b`, `773288d`) with zero conflicts (BSUID/username support, `Household.ts` sparse compound index, and upstream Salon CI fix).
  2. **Editorial Luxury Dashboard Header & High-Density Bento Widgets ([plannerRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/plannerRoutes.ts), [WeddingPlannerHubView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPlannerHubView.tsx), [WeddingBentoWidgets.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/widgets/WeddingBentoWidgets.tsx)):**
     - Extended `GET /api/wedding/planner/weddings/:weddingId/overview` with zero-extra-query `pickupSummary` (`activeVehicles`, `readyToClusterCount`, `pendingFlightCount`, `nextArrival`) and `inboxPreview` (top 2 recent unread audio/text guest replies).
     - Upgraded the Dashboard Header into a clean 2-line Editorial Hero (Line 1: greeting + quiet inline `Demo Mode` pill; Line 2: inline single-line `SalonSelect` Wedding Switcher + `Live`/`Synced` dot) and 3 calm right-side actions (`Preview & Share ▾` `TahoeAnchoredPopover` consolidating `Preview Guest`, `Preview Host`, `Share Links`, plus a single primary teal CTA and Refresh), removing the duplicate wedding subtitle, unused `Today | Week | Event` switcher, and redundant yellow voice-note alert bar so all 3 Bento rows fit comfortably above the fold on `1280px`.
     - Upgraded 4 Bento widgets to eliminate dead whitespace: **Event Readiness** emerald hero (`grid-cols-3` showing all 3 clickable blockers — `Need Rooms`, `WhatsApp Inbox`, `Host Sign-Off` — without hiding blocker #3 behind carousel arrows), **WhatsApp Inbox** (`N Unread` + top 2 clickable recent message previews), **Catering Counts** (`N Plates` + proportional dietary bar + top-3 meal counts), and **Pickup Dispatch** (`N Vehicles` + `waiting` chip + next scheduled flight/terminal).
  3. **100% Slice 3.2 Theme Studio Closure ([ThemePreset.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/ThemePreset.ts), [themeEngine.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/weds/lib/themeEngine.ts), [PlannerThemeDesignTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerThemeDesignTab.tsx), [ThemeCoverLoader.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/themes/ThemeCoverLoader.tsx), [ThemeMobilePreviewFrame.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/themes/ThemeMobilePreviewFrame.tsx), [DestinationHorizonAccent.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/themes/DestinationHorizonAccent.tsx), [plugins/*.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/themes/plugins/royal_rajasthani.tsx)):**
     - Added optional `backdropWebpKey`, `archFrameWebpKey`, and `crestWebpKey` fields to `ThemePreset.ts`, and upgraded all light-mode `minimal_ivory` accent hex values in `themeEngine.ts` to satisfy WCAG AA `>= 4.5:1`.
     - Removed hardcoded `|| श्री गणेशाय नमः ||` from `royal_rajasthani.tsx` so neutral/interfaith weddings show a blessing only when explicitly set, and wired `cover.crestWebpUrl || cover.customCrestUrl` across **all 9** theme plugins.
     - Replaced stick-figure horizon `<svg>` artwork in `DestinationHorizonAccent.tsx` with a refined typographic hairline diamond divider.
     - Removed manual URL paste inputs in `PlannerThemeDesignTab.tsx`, added the 3rd private-R2 layer uploader (**Layer 2 · Arch Frame Overlay**, `slot: 'arch_frame'`), rendered `archFrameWebpUrl` in both `ThemeCoverLoader.tsx` and `ThemeMobilePreviewFrame.tsx`, and matched `ThemeMobilePreviewFrame`'s monogram variant dynamically to the selected theme plugin.
  4. **Cross-Page Operations Header Harmony & Zero `"Live"` Status Noise ([WeddingPlannerHubView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPlannerHubView.tsx), [WeddingLiveControlView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingLiveControlView.tsx), [WeddingCeremoniesView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingCeremoniesView.tsx), [WeddingPortfolioView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPortfolioView.tsx), [PlannerThemeDesignTab.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/PlannerThemeDesignTab.tsx), [WeddingBroadcastView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingBroadcastView.tsx), [WeddingTopBarViews.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTopBarViews.tsx), [WeddingWhatsAppChatsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingWhatsAppChatsView.tsx)):**
     - Removed the `"• Live"` / `"• Synced"` green status dot from the Wedding header and removed `SSE Live` / `Live Guest Thread` / `Live Cloud API` badges across all Wedding operations (background SSE continues silently).
     - Consolidated `All Weddings` header buttons (`Share Links`, `Preview Guest`, `Preview Host`, `Exit Demo`) into the same calm **`Preview & Share ▾`** popover; softened non-Dashboard `Share Links` to a secondary glass pill so every operation has strictly ONE primary teal CTA; hid disabled `Hide Widgets` pills on pages without KPI strips (`Details & Privacy`, `Team & Hosts`, `Contacts`); removed the dead `Reply Triage` header button in `WeddingBroadcastView.tsx`; and aligned all operation page titles/subtitles & KPI cards to editorial display typography with plain Indian-wedding copy.
- **Verification Results (Observed 2026-12-18):**
  - `kernel-os`: `npx tsc --noEmit` (**PASS `0` errors**), `npm run build` (**PASS `0` errors**), and `stressTestWeddingBackend.ts` Suites **1–16v** (**PASS `0` failures**).
  - `web`: `npx next typegen` & `npx tsc --noEmit` (**PASS `0` errors**).
  - `git status --short`: **Zero Salon OS / `Salon*` primitive / `globals.css` / Core Chats / shared shell edits confirmed.**
- **Next Planned Milestone:** **Phase 4 — Slice 4.1** (Read-only Salon Broadcast/Chats inspection first → Isolated Salon OS Chat Mirror, Paper-Style Templates & Top-Bar Broadcast Cleanup).

---

## Entry 025.18 (Slice 4.1) — 2026-12-18 — Isolated Wedding Chat Mirror, 2-Pane Paper-Style Template Editor & Top-Bar Broadcast Cleanup

- **Who:** User + AI Coding Assistant
- **What Changed (Strict Wedding OS Isolation — Zero Salon OS / Shared `Salon*` Primitive / `globals.css` / Core Chats Edits):**
  1. **Backend Paper Templates, Scoped Chat Timeline, `templateName` & Unlisted Phone Link/Create ([WeddingTemplate.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/models/WeddingTemplate.ts), [messagingOrchestrator.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/services/messagingOrchestrator.ts), [plannerRoutes.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/routes/plannerRoutes.ts), [stressTestWeddingBackend.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/kernel-os/src/wedding/scripts/stressTestWeddingBackend.ts)):**
     - Extended `WeddingTemplate` with `headerType: 'IMAGE'`, `headerMediaKey`, `attachPortalLink` (default `true`), `metaTemplateId`, and real `DRAFT | PENDING_META | APPROVED | REJECTED` statuses (stopping custom templates from faking `'APPROVED'`).
     - Added `POST /api/wedding/planner/templates/header-upload-url` issuing scoped private R2 presigned PUT URLs (`image/webp`, `image/png`, `image/jpeg`), signed `headerMediaUrl` hydration, and `PendingMediaUpload` attachment.
     - Added `?householdId=` per-family scoping on `GET /chats/timeline`, explicit `templateName` & `templateVariables` passthrough on `POST /chats/send`, `POST /weddings/:weddingId/replies/link-household` (1-click **Create New Household** OR **Link to Existing Family** with retroactive reply attachment), and fixed remaining no-op `invalidateWeddingPhoneCache()` calls.
     - Added **Suite 17v** verifying all Slice 4.1 contracts.
  2. **Isolated Wedding Chat Mirror (`web/src/components/weds/chats/*` — ZERO edits to `web/src/components/chats/**`):**
     - Replaced the 2,684-line monolithic `WeddingWhatsAppChatsView.tsx` with clean modular components ([useWeddingChats.ts](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/chats/useWeddingChats.ts), [WeddingChatsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/chats/WeddingChatsView.tsx), [WeddingFamilyDrawer.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/chats/WeddingFamilyDrawer.tsx), [WeddingComposerQuickBar.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/chats/WeddingComposerQuickBar.tsx)) + thin compatibility export in [WeddingWhatsAppChatsView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingWhatsAppChatsView.tsx).
     - Exact Salon OS 3-pane calm ergonomics: 2-row Left Sidebar (`Search + Filter Popover + Refresh` | 4-pill `All | Unread | Pending | Unlisted` with mobile `40px` coarse-pointer track height), `56px` floating header, strict **24h closed-window template gate**, closed-by-default `WeddingFamilyDrawer` (housing manual `Going | Maybe | Declined` RSVP override, desk notes, invite links, and 1-click **New Household | Link Existing** for unlisted numbers), contextual inline RSVP strip **ONLY** for unreviewed replies from `Pending` families, zero `localStorage` chat logs, and removed redundant mobile `← Back to Wedding Cockpit` bar in [page.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/app/page.tsx) (strictly inside `activeVertical === 'wedding_os'`).
  3. **2-Pane Paper-Style Template Editor & Top-Bar Broadcast Cleanup ([WeddingPaperTemplateEditor.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingPaperTemplateEditor.tsx), [WeddingTopBarViews.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingTopBarViews.tsx), [WeddingBroadcastView.tsx](file:///d:/tharo%20projects/tharo-core/Tharo-core/web/src/components/weds/planner/WeddingBroadcastView.tsx)):**
     - Built a 2-pane **Paper-Style Template Editor** (Left: editable stationery paper sheet with direct R2 Header Photo upload, 1-click variable chips, and **Attach Personalized Guest Invite Link** toggle ON by default; Right: live WhatsApp bubble preview) powering both Top-Bar `Templates` and Sidebar `Setup → Templates`, removing raw `₹0.1150` / `"Gate 1"` pricing/jargon clutter.
     - Cleaned `WeddingBroadcastView.tsx`: rebranded `Pipeline | Studio` → **`Campaigns | New Broadcast`**, removed the broken `Rate Tier` no-op dropdown & redundant `Sender Profile` filter section.
- **Verification Results (Observed 2026-12-18):**
  - `kernel-os`: `npx tsc --noEmit`, `npm run build`, and `stressTestWeddingBackend.ts` Suites **1–17v** — **PASS (`exit 0`, 0 failures)**.
  - `web`: `npx next typegen` & `npx tsc --noEmit` — **PASS (`exit 0`, 0 errors)**.
  - `git status --short`: **Zero Salon OS / `Salon*` primitive / `globals.css` / Core Chats edits confirmed.**
- **Next Planned Milestone:** **Phase 4 — Slice 4.2** (1–2 Click Venue `Live Control` & Chained Event Broadcasts: `Events → Groups → Template → Send + Live Overview`).

---

## Entry 025.19 (Slice 4.1.5) — 2026-12-19 — Households-First Hub, Multi-Recipient WhatsApp, Multi-Ticket PDF Mapping & Chat Polish

- **Commit:** `6bc0c1a` (`develop`, local only — not pushed)
- **What Changed (16 files, +3703/-427 — Strict Wedding OS Isolation):**
  - **Backend:**
    - `kernel-os/src/wedding/models/Wedding.ts` & `kernel-os/src/wedding/data/rsvpSuggestionRegistry.ts`: Added and hydrated `allowPlusOneRequests`.
    - `kernel-os/src/wedding/models/Household.ts`: Added `ticketAttachments`, member `age`, `relationLabel`, `whatsappRecipient`, `notifyAllMemberPhones`, and `isIndividualGuest`.
    - `kernel-os/src/wedding/models/WeddingContact.ts` & `GuestGroup.ts`: Added `'household_sync'`, `sourceWeddingId`, and `customTags`.
    - `kernel-os/src/wedding/services/householdImportExportService.ts`: Added `resolveCountryIso2`, `generateHouseholdSampleSheet`, safe `syncHouseholdRecipientsToContacts` (skips blank `phoneE164`, never overwrites cross-wedding `familyTag`), blank-family solo CSV import, `'Guest Name'` / `'Guest Origin'` aliases, and `maybeCeremonyIds` / `toValidDate` fixes.
    - `kernel-os/src/wedding/services/messagingOrchestrator.ts` & `mediaAndArchiveService.ts`: Added `resolveHouseholdWhatsAppRecipients` (max 8 unique phones per family), `billablePhoneCount`, `customTags` filter, multi-recipient `memories_ready`, and `ticketAttachments` cleanup in retention sweep.
    - `kernel-os/src/wedding/routes/plannerRoutes.ts` & `guestPortalRoutes.ts`: Added sample CSV/XLSX download, `primaryPhoneE164` fallback to `rawMembers[0].phoneE164`, member/ticket/ID-proof CRUD, `customTags` CRUD, `needsPickup` fix, `PLUS_ONE_REQUESTS_DISABLED` (403), open `Sahparivar` member management vs hard-capped `403 SEAT_LIMIT_REACHED`, and `/me/tickets`.
    - `kernel-os/src/wedding/scripts/stressTestWeddingBackend.ts`: Added **Suite 17.5v**.
  - **Frontend:** Updated `WeddingChatsView.tsx`, `WeddingFamilyDrawer.tsx`, `WeddingInviteConfigPanel.tsx`, `PlannerHouseholdsTab.tsx`, and `WeddingContactsView.tsx`.
- **Verification:** `kernel-os` `tsc --noEmit` / `build` + Suites `1–17.5v` PASS (`exit 0`); `web` `next typegen && tsc --noEmit && next build` PASS (`exit 0`).

---

## Entry 025.20 (Slice 4.2) — 2026-12-19 — Live Event Control, On-Ground Outer Layer, Chained Send, Walk-In/+1 & Caterer Link

- **Commit:** `f0cea21` (`develop`, local only — not pushed)
- **What Changed (19 files, +3321/-506 — Strict Wedding OS Isolation):**
  - **Backend:**
    - `WeddingEventBus.ts` & `interfaces.ts`: Added `'crew'` audience (`wed:${weddingId}:crew` + Pusher channel).
    - `Wedding.ts`, `MessageJob.ts`, `Household.ts`: Added `catererLinkToken` / `catererLinkEnabled` (sparse index), `'live_chained_update'`, and optional `primaryPhoneE164`.
    - `ceremonyStateService.ts`: Removed `'auto'` / `'pin'` (runtime 400), kept chronological `upNextCeremony` fallback (excluding `globalActive`), defaulted `shiftLaterCeremonies` strictly to `false`, and raised dispatch cap `25 → 200`.
    - `householdImportExportService.ts`: Exported `recomputeHouseholdRsvpStatusFromMembers` and expanded `computeWeddingCateringSummary` (`maybe` / `veg` / `jain` / `nonVeg` / `kids` / `bar` / `chauvihar` + ceremony live meta).
    - **New** `kernel-os/src/wedding/routes/liveControlRoutes.ts` (mounted at `/weddings/:weddingId/live`): `POST /chained-send` (1 consolidated msg per phone across 1–N events, Gate 1 privacy & dry-run parity), `GET /response-overview` & `/live-response-overview`, `POST /walk-in` (atomic `new_walk_in` / `add_plus_one` + safe contact sync), and `POST /caterer-link`.
    - `routes/index.ts`: Added zero-PII read-only `GET /:slug/caterer?t=<token>` with timing-safe token validation.
    - `plannerRoutes.ts`, `hostRoutes.ts`, `middleware/weddingAuth.ts`: Mounted `liveControlRouter`, forwarded `shiftLaterCeremonies`, fixed `autoSeedCeremonies: false` fallback, and hardened `getUserWeddingAccessLevel` to fail closed to `'admin'`.
    - `stressTestWeddingBackend.ts` (`pin → live`) & **new** `kernel-os/src/wedding/scripts/testSlice42LiveControl.ts` (**Suite 18v**).
  - **Frontend:** Updated `WeddingLiveControlView.tsx` (removed `Auto`/`Pin`, queue diagnostics bar & silent `+15m`; fixed `customVenueName` prefill; removed `hidden @[1040px]:flex`; added 5-module Outer Layer strip, Walk-In/+1 drawer, Caterer Link drawer, Hand Off Lead drawer, 4-step Chained Event Send with sticky `Next` pill + side-by-side Live Response Overview), `WeddingPlannerHubView.tsx` (Desktop `On-Ground Hub` button), `WeddingTopBarViews.tsx` (relocated queue diagnostics & Gate G1/G2/G3 counters), `WeddingBroadcastView.tsx` (`Sub-Tag` filter, `billablePhoneCount`, `Campaigns | New Broadcast`), and **new** `web/src/app/weds/[slug]/caterer/page.tsx`.
- **Verification:** `kernel-os` `tsc --noEmit` / `build` + Suites `1–18v` PASS (`exit 0`); `web` `next typegen && tsc --noEmit && next build` PASS (`exit 0`).

---

## Entry 025.21 (Slice 4.3) — 2026-12-19 — Guest Self-Service, Multi-Ticket PDF UI, Venue Timezone & Host Lounge Sync

- **Commit:** `99e8f21` (`develop`, local only — not pushed)
- **What Changed (10 files, +809/-134 — Strict Wedding OS Isolation):**
  - **Backend:** `kernel-os/src/wedding/routes/hostRoutes.ts`: Extended household metadata (`customTags`, `city`, `isIndividualGuest`, `ticketAttachments`, member fields) while stripping storage keys (`idDocKey`, `travelLegs[].ticketStorageKey`, `ticketAttachments[].storageKey`); unified `cateringBreakdown` via `computeWeddingCateringSummary`; added `?mediaLimit=` / `?blessingsLimit=` pagination + totals.
  - **Frontend:**
    - `web/src/app/weds/[slug]/g/[token]/page.tsx`, `GuestBottomNavShell.tsx`, `en.json`, `hi.json`: Added `?view=invite&replay=1` replay support, visible mobile `LocalePillSwitcher`, and 10 new English/Hindi translation keys.
    - `GuestMyInfoSheet.tsx`, `GuestHomeView.tsx`, `GuestTimetableView.tsx`, `GuestMomentsView.tsx`: Added venue-timezone converters (`formatDatetimeLocalInTimeZone` / `venueLocalDatetimeToIso`), fixed departure legs binding strictly to `departureTime`, Family Head Add/Edit/Remove members (`Sahparivar` open vs hard-capped `"Seat limit reached"` + `allowPlusOneRequests`-gated `Request +1`), multi-ticket PDF/image uploader with `appliesToMemberIds[]`, staggered pickup shuttles list, plain `"Guest ID Proof"` copy, `>= 44px` touch targets, and WhatsApp browser save tip.
    - `HostCelebrationView.tsx`: Aligned `max-w-7xl` header, real SSE status dot, mobile `LocalePillSwitcher`, `customTags` filter/badges, clickable Family Detail Sheet, all staggered outstation arrivals, and paginated Load More.
- **Verification:** `kernel-os` `tsc --noEmit` / `build` + Suites `1–18v` PASS (`exit 0`); `web` build PASS (`exit 0`).

---

## Entry 025.22 (Slice 5.1) — 2026-12-19 — 72h Ground Crew PWA Offline-First Desk, Role Scoping, Gate QR & Availability

- **Commit:** `a670dd5` (`develop`, local only — not pushed)
- **What Changed (9 files, +1223/-116 — Strict Wedding OS Isolation):**
  - **Backend:**
    - `CrewPass.ts` & `CrewSyncReceipt.ts`: Added `availabilityStatus: 'free' | 'busy' | 'break'`, `availabilityUpdatedAt`, extended TTL index `86400 → 604800` (7 days post-`expiresAt`; runtime auth strictly enforced at `expiresAt`), and added `'gate_checked_in'`.
    - `pickupClusterService.ts`: Added `skipPinCheck` OTP bridge, strict role/batch/room/hotel sync enforcement (`'forbidden'`), and `pickup.updated` `'all'` emission.
    - `crewOfflineRoutes.ts`, `routes/index.ts`, `plannerRoutes.ts`: Added `resolveCrewAuthContext` Unified-OTP cookie bridge (`crewPassToken` on `GET /:slug/session`), `schedule` / `arrivals` / `team` / `escalationContacts` manifest payload, `PATCH /:passToken/availability`, `GET /:passToken/events/stream` SSE, `POST /:passToken/gate-verify`, and `POST /weddings/:weddingId/crew-passes/:passId/revoke`.
    - **New** `kernel-os/src/wedding/scripts/testPhase5CrewPwa.ts` (**Suite 19v**).
  - **Frontend:**
    - `web/src/app/weds/[slug]/crew/page.tsx`: Removed hardcoded `/weds/`, used `buildWeddingHref`, and auto-redirected OTP `CREW` sessions to `crewPassToken`.
    - `CrewOfflineDeskView.tsx`: Keyed IndexedDB strictly by `passToken`, silent OTP auto-unlock, synchronous `handleCrewTap` snapshot + `syncInFlightRef`, cleared `forbidden` / `not_found` from retry queue + actionable conflict alert banner, `pdfjs-dist` `<canvas>` PDF preview via `/pdf.worker.min.mjs`, header `Free | Busy | Break` toggle, `:crew` SSE + 30s fallback poll, and 4 solid dark-slate tabs (`Tasks | Arrivals | Schedule | Team`) + Gate QR pass verifier.
- **Verification:** `kernel-os` `tsc --noEmit` / `build` + Suites `1–19v` PASS (`exit 0`); `web` build PASS (`exit 0`).

---

## Entry 025.23 (Slice 5.1.5) — 2026-12-19 — Rules Polish Sweep, Jargon Scrub, Lock & Entitlement Hardening

- **Commit:** `2ae4bcf` (`develop`, local only — not pushed)
- **What Changed (9 files, +37/-24):**
  - **Backend:**
    - `kernel-os/src/server.ts:4116` *(only file outside Wedding directories — 1-line Wedding dispatch lock fix)*: `acquireLock('cron:wedding-dispatch', 55_000)` → `55` (seconds, not ms).
    - `mediaAndArchiveService.ts:1256`: Retention sweep Redis lock `900 → 21600` (6h).
    - `entitlementService.ts:117`: Fixed active-wedding cap check (`<=` → `<`).
  - **Frontend:** Scrubbed all visible `"DPDP"` and `"Reveal Lock"` strings across `WeddingPlannerHubView.tsx`, `WeddingTopBarViews.tsx`, `WeddingRetentionArchiveView.tsx`, `WidgetRegistry.ts`, `WeddingBentoWidgets.tsx`, and `weddingConfig.tsx` (replaced with plain `"Guest ID Proof"` / `"Hidden from Guests"` copy; internal error code `'DPDP_CONSENT_REQUIRED'` preserved for Suite 13l). Fixed 0-assigned-weddings `admin` empty state and `currentSubTab !== 'contacts'` exception in `WeddingPlannerHubView.tsx`.
- **Verification:** Visible jargon grep = 0 hits; `kernel-os` `tsc --noEmit` / `build` + **all Suites `1–19v`** PASS (`exit 0`); `web` `next typegen && tsc --noEmit && next build` PASS (`exit 0`).

---

## Entry 026 (Slice 5.2) — 2026-12-19 — Production Cutover Readiness & Solo Execution Sign-Off

- **Who:** User + AI Coding Assistant (solo sequential execution directly on `develop`, overriding the earlier Two-Developer branch plan)
- **Commit Stack (local `develop` ahead of `1708ffd` — `git push` NOT run):**
  1. `6bc0c1a` — Slice 4.1.5 (`Households-First`, multi-recipient WA, multi-ticket PDF mapping, chat polish)
  2. `f0cea21` — Slice 4.2 (Live Event Control, On-Ground Outer Layer, Chained Send, Walk-In/+1, Caterer Link)
  3. `99e8f21` — Slice 4.3 (Guest self-service, multi-ticket PDF UI, venue timezone, Host Lounge sync)
  4. `a670dd5` — Slice 5.1 (72h Ground Crew PWA offline-first desk, role scoping, Gate QR, availability)
  5. `2ae4bcf` — Slice 5.1.5 (`.agents/rules/` polish sweep, jargon scrub, lock & entitlement hardening)
  6. Docs commit — Entry 026 changelog & master plan completion record
- **Salon OS & Core Isolation Audit (`git diff --name-only 1708ffd..HEAD`):**
  - **52 files changed** across code commits.
  - **`0` Salon OS / `SALON_OS_CONTEXT.md` / `Salon*` primitives / `globals.css` / `web/src/components/chats/**` files touched.**
  - Only file outside Wedding OS directories: `kernel-os/src/server.ts` (strictly line 4116 inside `weddingDispatchInterval`: `55_000` → `55` seconds).
- **Automated Verification Summary (All Green at `2ae4bcf`):**
  - `kernel-os`: `npx tsc --noEmit && npm run build` — **PASS (`exit 0`)**.
  - Backend suites: `stressTestWeddingBackend.ts` (**Suites `1–17.5v`**), `testSlice42LiveControl.ts` (**Suite `18v`**), and `testPhase5CrewPwa.ts` (**Suite `19v`**) — **all PASS (`exit 0`)**.
  - `web`: `npx next typegen && npx tsc --noEmit && npm run build` — **PASS (`exit 0`)**.
- **Pre-Push / Production Environment Checklist (Requires Live Infra / Browser — Not Executed Here):**
  - Live interactive 4-viewport visual QA (`360–430px`, `768–1024px`, `1280px`, `1440px+`) & 11-step browser E2E dry run across `weds.tharo.tech` / `weds.localhost:3000`.
  - Production `.tharo.tech` cookie domain parity, live Cloudflare R2 bucket CORS + orphan sweep, and live Meta WABA credentials / fail-closed OTP verification.
  - **`git push` remains LOCKED pending explicit user approval.**

---

## Entry 026.1 — 2026-12-19 — Surgical Gap Closure Pass (Pre-Push Polish on Local `develop`)

- **Who:** User + AI Coding Assistant
- **What Changed (Strict Wedding OS Isolation — Zero Salon OS / `Salon*` Primitive / `globals.css` / Core Chats Edits):**
  1. **Gap 1 — Full Hindi `t(...)` Coverage Across Guest & Host Views (`en.json`, `hi.json`, `GuestHomeView.tsx`, `GuestTimetableView.tsx`, `GuestVenueView.tsx`, `GuestMomentsView.tsx`, `HostCelebrationView.tsx`):**
     - Added 1:1 natural Hindi/English dictionary keys (`en.json` & `hi.json`, 100% key parity checked) with plain `"Guest ID Proof"` / `"अतिथि पहचान पत्र"` copy and `>= 44px` button/pill targets across both normal and `Aa` `.weds-large-text` modes.
     - Wired `useWeddingLocale()` / `t(...)` across all headings, KPI cards, status badges, buttons, empty states, and sheets in all 5 views.
  2. **Gap 2 — Ground Crew Ticket Attachment Viewer + Multi-Page PDF Preview Hardening (`crewOfflineRoutes.ts`, `PrivateR2WeddingAdapter.ts`, `CrewOfflineDeskView.tsx`, `testPhase5CrewPwa.ts`):**
     - Exposed safe lightweight `ticketAttachments` metadata (`ticketId`, `householdId`, `label`, `fileName`, `mimeType`, `legType`, `appliesToMemberIds` — zero `storageKey`) on Crew Arrivals, Batches, and Rooms manifests.
     - Added role- & scope-enforced `GET|POST /api/wedding/crew/:passToken/guests/:householdId/tickets/:ticketId/preview` (`airport_desk | hotel_desk | family_helper` only, assigned batch/hotel/room scope enforced, `assertValidWeddingStorageKey`, server-stamped watermark with `CREW_TICKET_VIEWED` audit event, `Cache-Control: no-store`).
     - Added `48px` solid dark-slate `View Ticket (N)` buttons on Crew `Arrivals` & `Tasks` cards + watermarked Ticket Preview modal with multi-ticket switching and multi-page `pdfjs-dist` `<canvas>` pagination (`Prev Page / Next Page` `48px` controls) across both ID Proofs and Travel Tickets.
     - Added automated ticket metadata, PDF preview, wrong-role `403`, and out-of-scope batch `403` coverage to **Suite 19v** (`testPhase5CrewPwa.ts`).
  3. **Gap 3 — Lifecycle-Aware Mobile/Tablet Initial Tab (`web/src/app/page.tsx`, `WeddingPlannerHubView.tsx`):**
     - Guarded strictly behind `activeVertical === 'wedding_os'`, Mobile/Tablet (`< 1024px`) automatically defaults to `'live_control'` when `!urlSubTab` and `resolveWeddingLifecycleStage(activeWedding) === 'live'`, keeping `'dashboard'` for `draft` / `upcoming` / `active` / `completed` weddings while preserving the 4-slot floating pill dock and full sidebar menu.
  4. **Gap 4 — Hygiene Cleanup (`WeddingChatsView.tsx`, `plannerRoutes.ts`):**
     - Removed stale `"Open in WhatsApp"` mention from message-popover JSX comment in `WeddingChatsView.tsx`.
     - Updated `GET /weddings/:weddingId/crew-passes` to return Mongo-computed `activeCount` (`{ revokedAt: null, expiresAt: { $gt: now } }`) plus optional `?activeOnly=1` filter.
- **Verification Results:**
  - `kernel-os`: `npx tsc --noEmit && npm run build`, **Suite `19v`** (`testPhase5CrewPwa.ts`), **Suite `18v`** (`testSlice42LiveControl.ts`), and **Suites `1–17.5v`** (`stressTestWeddingBackend.ts`) — **all PASS (`exit 0`)**.
  - `web`: `npx next typegen && npx tsc --noEmit && npm run build` — **PASS (`exit 0`)**.
  - `en.json` / `hi.json` key diff = 0 differences; Salon OS isolation check = **`0` Salon/shared-chats files touched**; **`git push` NOT run**.

---

## Entry 027 — 2026-12-20 — Full Salon OS UI/UX Parity, `rules/` Alignment & Consumer/Crew Zero-Defect Polish (`develop` Local)

- **Who:** User + AI Coding Assistant
- **What Changed (66 Wedding OS UI/config/locale files + `WEDDING_CHANGELOG.md` — `0` Salon OS / `Salon*` Primitive / `globals.css` / `web/src/components/chats/**` Edits):**
  1. **Hub Shell, Dark Surfaces & Bento Parity (`weddingConfig.tsx`, `WeddingPlannerDarkSurfaces.css`, `WeddingFormControls.tsx`, `WeddingSetupProgressStrip.tsx`, `WidgetRegistry.ts`, `WeddingBento.module.css`, `WeddingBentoWidgets.tsx`, `WeddingPlannerHubView.tsx`, `web/src/app/page.tsx`):**
     - Aligned Wedding Planner cockpit accent to WCAG AA Teal (`accentColor: 'teal'`), demoted `On-Ground Hub` to `.salon-tahoe-control-pill`, extended opaque obsidian dark cards/drawers (`#14171f`, `#1a1e28`, `#1b202b`) across `#wedding-os-workspace`, `#wedding-chats-workspace`, and `[data-wedding-surface="true"]`, and configured flush 4×4 `WEDDING_DEFAULT_LAYOUT` (16 cells, matte Bento tiles matching Salon OS with zero empty trailing gaps).
     - Enforced `< 1024px` anti-zoom `text-[16px] md:text-xs` inputs, dark-mode readable `WeddingReadOnlyGuard`, `WeddingTahoeToggle`, keyboard a11y + honest zero-division guards in `WeddingBentoWidgets.tsx`, and strictly `activeVertical === 'wedding_os'` draft wiring in `page.tsx`.
  2. **Portfolio, Live Control, Setup, Operations & Top-Bar Salon OS Parity (`WeddingPortfolioView.tsx`, `WeddingLiveControlView.tsx`, `WeddingInviteConfigPanel.tsx`, `WeddingTeamHostsPanel.tsx`, `PlannerThemeDesignTab.tsx`, `WeddingShareLinksDrawer.tsx`, `WeddingTeamAccessSettingsSection.tsx`, `WeddingCeremoniesView.tsx`, `WeddingRoomsView.tsx`, `WeddingRetentionArchiveView.tsx`, `PlannerHouseholdsTab.tsx`, `WeddingPickupsView.tsx`, `weddingTopBarShared.ts`, `WeddingContactsView.tsx`, `WeddingBroadcastView.tsx`, `WeddingPaperTemplateEditor.tsx`, `WeddingTopBarViews.tsx`):**
     - Enforced the strict Salon OS Split: only true sub-page/mode switchers remain in Toolbars, while data-slicing filters live in Left `SalonAdaptiveFilterDrawer`; defaulted desktop collections to Table/List (`hidden lg:flex`) with Grid toggle in Overflow menu and auto-cards `< 1024px`; standardized row inspection triggers on `SalonViewActionButton`, inspector cards on `SalonInspectorOverviewCard`/`KvRow`, and drawer actions on `SalonDrawerActionsMenu`.
     - Promoted `WeddingPaperTemplateEditor.tsx` to a Full-Width 2-Pane Studio View, replaced `#25D366` with WCAG AA `#008069`, revoked all preview `URL.createObjectURL` handles cleanly, fixed Contacts KPI filter contamination + added `PATCH /planner/contacts/:contactId` inspector edit, fixed `Pickups` passenger/timezone math + replaced `datetime-local` with `SalonDatePicker`/`SalonTimePicker`, and surfaced Meta cost forecast in `WeddingBroadcastView.tsx`.
  3. **Chats Isolation & Parity (`useWeddingChats.ts`, `WeddingComposerQuickBar.tsx`, `WeddingFamilyDrawer.tsx`, `WeddingChatsView.tsx`):**
     - Eliminated double fetch + duplicate SSE subscription via `bundle.chatTimeline`, fixed `unlinked` unread counts and `venueTimezone` formatting, reset composer state cleanly on `thread.key` change, substituted all 8 template variables, portaled `WeddingFamilyDrawer` inside `<SalonSplitInspector workspaceId="wedding-os-workspace">`, and exposed message action controls on coarse/touch pointers.
  4. **Consumer CSS, Portaled Sheets, WCAG Theme Contrast & 9 Theme Plugins (`wedding.css`, `themeEngine.ts`, `WeddingThemeProvider.tsx`, `GuestBottomSheet.tsx`, `LocalePillSwitcher.tsx`, `sharedPrimitives.tsx`, all 9 `themes/plugins/*.tsx`):**
     - Converted `.weds-viewport-shell` to natural `min-h-[100dvh]` scroll (enabling body scroll lock and removing mobile safe-area strips), added `--wed-accent-ink` WCAG AA computation, `data-wed-dark`, complete `.weds-large-text` scaling, `@supports` / `prefers-reduced-transparency` / `prefers-reduced-motion` guards, `< 1024px` input anti-zoom, and compact `>= 44px` `< sm` `LocalePillSwitcher`.
     - Portaled `GuestBottomSheet` to `document.body` (`z-[120]`) with mirrored `--wed-*` vars, pointer swipe-to-dismiss mobile grabber, `visualViewport` `--keyboard-inset` sticky footer spacing, and localized unsaved-changes guard.
     - Enforced empty `sacredCrest` guard across all 9 theme plugins (hiding both crest text and hardcoded native scripts/symbols when blank), single `<h1>` per invite cover, `max-w-full` SVGs, and `isArchedTop` corner ornament protection for `christian_grace`.
  5. **i18n Parity, Guest/Host Bug Fixes, Caterer Kitchen Sheet & Ground Crew PWA (`en.json`, `hi.json`, `GuestMyInfoSheet.tsx`, `GuestBottomNavShell.tsx`, `GuestHomeView.tsx`, `GuestCeremonyDetailSheet.tsx`, `GuestHelpdeskSheet.tsx`, `GuestUpdatesSheet.tsx`, `GuestMomentsGamesPanel.tsx`, `GuestIdMaskingModal.tsx`, `GuestCalendarPromptModal.tsx`, `GuestMomentsView.tsx`, `PublicInviteExperience.tsx`, `WeddingEnvelopeSeal.tsx`, `EnterCelebrationLoginCard.tsx`, `TableQrUploadView.tsx`, `app/weds/page.tsx`, `HostCelebrationView.tsx`, `HostConciergeSheets.tsx`, `caterer/page.tsx`, `CrewOfflineDeskView.tsx`):**
     - Expanded `en.json` and `hi.json` to 402 exact 1:1 keys covering all sub-sheets, `GuestBottomSheet`, `TableQrUploadView`, `HostConciergeSheets`, and `caterer/page.tsx` with plain `"Guest ID Proof"` / `"अतिथि पहचान पत्र"` copy and `0` trailing `...` placeholders.
     - Fixed P0 local & hard-capped guest member Edit/Remove inside `GuestMyInfoSheet.tsx` + wired `hasUnsavedChanges`, fixed P0 nested `<video>` inside `<button>` in `TableQrUploadView.tsx`, passed missing `weddingId` / `senderStatus` / `onRefreshDashboard` props to `<HostMyPassSheet>`, upgraded consumer targets to `>= 44px`, and replaced dark-skin-breaking classes with `--wed-badge-*` & `--wed-accent-ink`.
     - Upgraded `/weds/[slug]/caterer` to import `WEDDING_API_BASE` (`0` `:3001`), render safe `coupleNames`, default to Daylight / Print-ready (`@media print`) + Night Kitchen toggle + EN/हिं toggle + **2-Tier Catering Math** (`Confirmed`, `Max Ceiling`, `Veg/Jain/Non-Veg %` with `0/0 -> 0%` guard, `Chauvihar/Kids/Bar`, mobile cards + desktop table, venue-timezone timestamp).
     - Upgraded `CrewOfflineDeskView.tsx`: wired dead `taskSearch`, fixed 401 `clearCrewVault(passToken, passToken)`, slimmed sticky mobile header to Role/Status + 4 Main Tabs, added `Escape` + scroll lock + safe-area padding on ID/Ticket modals, upgraded action targets to `48px`/`44px`, added empty states for `Schedule`/`Team`, offline Gate QR notice, and `lg:grid-cols-3` desktop grids.
- **Verification Results:**
  - `kernel-os`: `npx tsc --noEmit && npm run build` — **PASS (`exit 0`)**.
  - Backend automated suites: `testPhase5CrewPwa.ts` (**Suite 19v**), `testSlice42LiveControl.ts` (**Suite 18v**), and `stressTestWeddingBackend.ts` (**Suites 1–17.5v**) — **all PASS (`exit 0`, zero failures)**.
  - `web`: `npx next typegen && npx tsc --noEmit && npm run build` — **PASS (`exit 0`, 0 errors)**.
  - Static parity & hygiene checks: `en.json` vs `hi.json` `402/402` 1:1 parity (`0` diff), `0` `#25D366`, `0` `<ListChecks` row view triggers, `0` visible `DPDP`/`Reveal Lock`/`Studio Composer` strings, `0` `:3001`, `0` trailing `...` placeholders, `0` dark-skin contrast bugs, every `URL.createObjectURL` paired with `revokeObjectURL`.
  - Salon OS isolation `git diff --name-only 1623c4d`: **`0` Salon OS / `globals.css` / `web/src/components/chats/**` files modified**. `git push` NOT run.

---

## Entry 028 — 2026-12-20 — UI/UX Recovery, Action Restoration, Filter Drawer Completion & Full Salon OS Parity (`develop` Local)

- **Who:** User + AI Coding Assistant
- **What Changed (12 Wedding OS Frontend Files + `WEDDING_CHANGELOG.md` — `0` Salon OS / `Salon*` Primitive / `globals.css` / `web/src/components/chats/**` Edits):**
  1. **Dark Mode Selection Specificity & Canvas Elevation (`WeddingPlannerDarkSurfaces.css`):**
     - Scoped base obsidian card rules with `:not(.salon-card-selected):not(.salon-row-selected):not([data-salon-selected="true"])` and added explicit `.dark` selection highlight rules (`#202532` elevated obsidian fill, crisp border, and subtle accent glow) for `.salon-tahoe-grid-card`, `.salon-tahoe-atlas-tile`, and `.salon-row-selected` across `#wedding-os-workspace`, `#wedding-chats-workspace`, and `[data-wedding-surface="true"]`.
  2. **Dashboard Header & Portfolio Restoration (`WeddingPlannerHubView.tsx`, `WeddingPortfolioView.tsx`):**
     - Restored interactive `Today | Week | Event` (`SalonSegmentedControl`) time-scope selector and `[Share Links]` action button in the `subtab=dashboard` floating header while keeping the calm editorial greeting intact.
     - Restored `grid` default view + **`Guest`**, **`Host`**, and **`Edit`** inline quick actions on rows and cards alongside `SalonViewActionButton` (Eye), separated `Live Now` & `Active` stages + `Permission Scope` + `Sort By` inside a scrollable `SalonAdaptiveFilterDrawer`, added `SalonSemanticAtlas` + `SalonZoomCanvas` + `salon-grid-shadow-canvas`, fixed 2-layer `rounded-2xl salon-tahoe-table-shell overflow-hidden`, and wired `useSalonDynamicPageSize` to the single visible scroll canvas.
  3. **Live Control Preservation (`WeddingLiveControlView.tsx`):**
     - Preserved all Slice 4.2 workflows (`Start Live/End`, `Delay`, `Switch Venue`, `Chained Event Send`, `Walk-In/+1`, `Caterer Link`, `Hand Off Lead Control`) intact while polishing grid surfaces (`salon-tahoe-grid-card`, `data-salon-selected`, `.salon-card-selected`, `pb-24 lg:pb-4` mobile dock clearance, `salon-grid-shadow-canvas`).
  4. **Operations Suite Filter Drawers, Pickups Horizontal Queue, 3-View Atlas & Selection Parity (`WeddingCeremoniesView.tsx`, `PlannerHouseholdsTab.tsx`, `WeddingRoomsView.tsx`, `WeddingPickupsView.tsx`):**
     - Restored missing Filter Drawer filters (`phaseFilter` & `stateFilter` in `Ceremonies`; `Sort` & `Availability` in `Pickups`; full `Side`/`Origin`/`RSVP`/`Tier`/`Wave` filters + memoized counts in `Households`; `Sort` in `Rooms`), fixed parent `relative lg:overflow-y-clip lg:overflow-x-visible` and drawer scroll (`flex flex-col h-full min-h-0 overflow-hidden` + `overflow-y-auto`), fixed Reset buttons, added clickable Status Bentos (`isActive`), `SalonSemanticAtlas` + `SalonZoomCanvas`, 2-layer `rounded-2xl salon-tahoe-table-shell overflow-hidden` table corners, `.salon-row-selected`/`.salon-card-selected`, and positional `useSalonScrollSelectedIntoView(ref, key, active)`.
     - Restored `WeddingPickupsView.tsx` default `'grid'` view, un-hardcoded `compact` from toolbar controls, restored inline `Auto-Cluster` & `Queue (N)`, and replaced the `pageSize={3}` pagination cut-off with a smooth horizontal-scroll Queue strip (`flex gap-2 overflow-x-auto pb-1.5 scrollbar-none`, fixed `w-[260px] shrink-0` cards) plus Crew availability badges (`Available | Busy | On Break`).
  5. **Top-Bar Suites (`Contacts`, `Broadcast`, `Templates`, `Connectors`, `Automate`) & Responsive 3-Pane `WeddingChatsView` (`WeddingContactsView.tsx`, `WeddingBroadcastView.tsx`, `WeddingTopBarViews.tsx`, `WeddingChatsView.tsx`):**
     - Upgraded `Contacts`, `Broadcast`, and `Templates` with scrollable Filter Drawers (`Side` & `Origin` added in Contacts; `Sort By` in Broadcast), clickable KPI Status Bentos (`isActive`), `SalonSemanticAtlas` + `SalonZoomCanvas` + `salon-grid-shadow-canvas`, 2-layer `rounded-2xl salon-tahoe-table-shell overflow-hidden`, single visible scroll canvas `listContainerRef`, `.salon-row-selected`/`.salon-card-selected`, and restored `'grid'` default on `Templates` & `Connectors`.
     - Added 4 clickable KPI Status Bentos + `table | grid | atlas` views + `SalonSemanticAtlas` to `Connectors`, moved `Automate`'s `<SalonKpiStrip>` cleanly above the `FilterDrawer + Dotted Pipeline Canvas` split row with Rule State filtering and `.salon-card-selected` highlights.
     - Fixed `WeddingChatsView.tsx` narrow-pane squeeze when `WeddingFamilyDrawer` opens on `1024px–1240px` laptops by switching Column 3 cleanly to a non-dimming Layer-0 floating Tahoe glass overlay (`useFloatingDrawerOverlay` via `useAdaptiveWorkspaceLayout`), tightening Column 1 (`md:w-[276px] xl:w-[308px]`), adding `min-w-[120px]` on the active conversation header, and moving secondary `Call` / `Resolve` pills cleanly into the `MoreVertical` menu below `@[420px]`/`@[480px]`.
- **Verification Results:**
  - `kernel-os`: `npx tsc --noEmit && npm run build`, `stressTestWeddingBackend.ts` (**Suites `1–17.5v`**), `testSlice42LiveControl.ts` (**Suite `18v`**), and `testPhase5CrewPwa.ts` (**Suite `19v`**) — **all PASS (`exit 0`, zero failures)**.
  - `web`: `npx next typegen && npx tsc --noEmit && npm run build` (all 40 Next.js routes compiled cleanly) — **PASS (`exit 0`, 0 errors)**.
  - Salon OS isolation `git diff --name-only`: **`0` Salon OS / `Salon*` primitive / `globals.css` / `web/src/components/chats/**` files touched**. **`git push` NOT run.**

---

## Entry 029 — 2026-12-21 — Full 7-Phase Audit Remediation Closure (`Phase 7`: Guest Portal, Theme Studio, Host Lounge, Table QR, Caterer Link & Ground Crew PWA on Local `develop`)

- **Who:** User + AI Coding Assistant
- **What Changed across Remediation Phases 1–7 (Strict 3-Zone Isolation — `0` Salon OS / `Salon*` Primitive / `globals.css` / `web/src/components/chats/**` / `.agents/rules/**` Edits):**
  1. **Phases 1–6 Recap (`ee12fea..34d23d1`):**
     - Locked down 7 P0 AppSec findings (`B-01`–`B-07`) + P1/P2 quotas, billing, webhook SSRF & Redis rate limits (`B-17`, `B-19`, `B-20`, `B-31`, `B-32`, `B-40`); fixed Live Control chained-send cancellation, single-pass catering classification, RSVP rollups, multi-room `Sahparivar` allocation, atomic CAS swap, pickup clustering & ZIP OOM (`B-18`, `B-21`–`B-24`, `B-30`, `B-36`); fixed shell Sign Out/Switch Account, `<1024px` scroll traps, `NextStepPopup`, notifications, Suggestions & 5 lag killers (`B-12`–`B-16`, `B-28`); built Enterprise Wedding OS Settings suite & fixed Setup Lead Partner/Permission wiring (`B-10`); shared Obsidian/Mint `#80ef80` tokens via `tharo-platform.css`, delivered 12 live Bento widgets + 11 clickable KPI strips (`P2-01`–`P2-08`); and restored all omitted Planner drawers, confirmation popovers, Popover anchoring & Top-Bar / Chat flows (`B-11`, `B-33`, `B-34`, `B-41`).
  2. **Phase 7 Backend Hardening (`Household.ts`, `householdImportExportService.ts`, `guestPortalRoutes.ts`, `hostRoutes.ts`, `crewOfflineRoutes.ts`, `pickupClusterService.ts`):**
     - Added non-destructive `mode: 'preserve'` to `submitGuestRsvp` & `/portal/:slug/{g/:accessToken,me}/rsvp` so travel/early check-in saves never overwrite `'maybe'` or `'pending'` RSVPs.
     - Raised Host Lounge `blessingsLimit` ceiling to `500` on `GET /host/weddings/:weddingId/dashboard`.
     - Added `gateCheckedInAt` & `gateCheckedInBy` fields on `Household`, scoped Crew manifest `arrivals` strictly by `pass.role` and assigned batch/room/hotel scope (`B-25`), enforced `bts_uploader` / `ceremony_runner` ceremony scoping + returned `householdId` on `POST /crew/:passToken/gate-verify`, added `Types.ObjectId.isValid` guards in `syncOfflineCrewActions`, and persisted `gate_checked_in` taps to MongoDB.
  3. **Phase 7 Guest Portal, Theme Studio & Locales (`GuestMyInfoSheet.tsx`, `GuestBottomNavShell.tsx`, `GuestBottomSheet.tsx`, `EnterCelebrationLoginCard.tsx`, `GuestIdMaskingModal.tsx`, `GuestMomentsGamesPanel.tsx`, `PublicInviteExperience.tsx`, `WeddingLandingCard.tsx`, `app/weds/page.tsx`, `useGuestPortalData.ts`, `manifest.webmanifest/route.ts`, `weds-icon-{192,512}.png`, `routing.ts`, `LocalePillSwitcher.tsx`, `wedding.css`, `themeEngine.ts`, `minimal_ivory.tsx`, `ThemeCoverLoader.tsx`, `themes/types.ts`, `en.json`, `hi.json`):**
     - Preserved dirty `GuestMyInfoSheet` drafts across SSE reloads, passed `mode: 'preserve'` + per-member staggered travel selector + explicit `applyTravelToAll` opt-in, replaced raw HTML checkboxes with `>= 44px` Tahoe checkboxes, moved `Aa` + `LocalePillSwitcher` into `<430px` `My Info` sheet to keep `<430px` sticky header uncrowded, clamped `.weds-floating-pill-dock` large-text scaling + high-contrast fallback, generated valid `192×192` & `512×512` PWA PNG icons with dynamic subpath/subdomain manifest URLs, routed Guest & Host SSE via same-origin `/api/wedding`, fixed `https://weds.localhost` SSR protocol, fixed `*_en` locale badge collisions (`MAR`/`JAI`/`GUJ`/`PUN`), deduplicated `en.json`/`hi.json` (`481/481` keys), darkened light-skin `--wed-accent` values to `>= 4.5:1` (`42/42` light skins pass WCAG AA), formatted cover numerals in `venueTimezone`, and respected empty custom crests.
  4. **Phase 7 Host Lounge, Table QR & Caterer Link (`HostCelebrationView.tsx`, `HostConciergeSheets.tsx`, `TableQrUploadView.tsx`, `caterer/page.tsx`):**
     - Visually enforced `isViewOnlyHost` & `hostPermissions` (`canApproveThemes`, `canManageGuestRequests`, `canModerateMoments`), keyed Host pickup lookup by `householdId`, rendered all multi-leg arrivals, added `Chauvihar` & `Maybe` to Host catering grid, debounced same-origin Host SSE (`400ms`), uncapped blessings pagination to `500`, wired `100%` remaining Host/Table QR/Caterer copy to `t(...)`, upgraded Table QR ceremony picker to `<GuestBottomSheet>` + `prepareMediaForUpload` (`<= 60s` video duration check) + `putFileWithProgress` `%` progress bar, and added `print:hidden` to Caterer mobile cards.
  5. **Phase 7 Ground Crew PWA (`crewOfflineVault.ts`, `crew/[passToken]/page.tsx`, `[slug]/crew/[passToken]/page.tsx`, `CrewOfflineDeskView.tsx`):**
     - Added `'gate_checked_in'` offline action type, wrapped both crew routes in `.weds-viewport-shell weds-theme-root`, added `credentials: 'include'` on `id-view`, resolved per-ticket `householdId` for multi-family batch ticket previews, enabled unexpired offline OTP cache resume, bumped search/gate inputs to `text-base`, fixed `360px` 4-tab layout, added keyboard `Space`/`Enter` reveal on watermarked ID modal, added live SSE badge (`Live`/`Syncing`), Camera QR Scanner (`getUserMedia` + `BarcodeDetector` + manual fallback), and `Check In at Gate` button.
- **Verification Results (Observed 2026-12-21 after final code edit):**
  - `kernel-os`: `npm run type-check` (`tsc --noEmit`) & `npm run build` (`tsc`) — **PASS (`exit 0`)**.
  - `testSlice42LiveControl.ts` (**Suite `18v`**) — **PASS (`exit 0`)**.
  - `testPhase5CrewPwa.ts` (**Suite `19v`** + Phase 7 scoped arrivals, `bts_uploader` / `ceremony_runner` `gate-verify` `403`, ObjectId guard & `gate_checked_in` DB persistence) — **PASS (`exit 0`)**.
  - `testP2ScaleAndWeddingBridge.ts` — **PASS (`exit 0`)**.
  - `stressTestWeddingBackend.ts` (**Suites `1–17.11v`** incl. Phase 7 `preserve` RSVP mode, staggered travel & Host dashboard/view access) — **PASS (`exit 0`, zero failures)**.
  - `web`: `npx next typegen && npx tsc --noEmit && npm run build` (all 40 routes compiled) — **PASS (`exit 0`, 0 errors)**.
  - Locale 1:1 parity (`481/481` keys in `en.json` & `hi.json`, 0 missing) & Light-Skin WCAG AA contrast audit (`42/42` light skins `>= 4.5:1`) — **PASS**.
  - Isolation audit (`git diff --name-only f2b9d19..HEAD` + working tree): **`0` Salon OS / `Salon*` primitive / `globals.css` / `web/src/components/chats/**` / `.agents/rules/**` files touched**. **`git push` NOT run.**

---

## Entry 030 — 2026-12-21 — Complete Post-Push Release Consolidation & Elaborate Phases 1–7 Remediation Reference (`51ea7ba..HEAD`)

- **Who:** User + AI Coding Assistant
- **Scope (`origin/develop` @ `51ea7ba` -> local `develop`):** Consolidates the complete **19-commit / 153-file (`+35,652 / -11,372`)** Wedding OS & platform-guardrails evolution spanning **Slices 4.1.5–5.2**, **Entries 026–029**, **Step 0 Rules Guardrails (`8c61e90`)**, and **Audit Remediation Phases 1–7 (`a8b3263..aea3063`)**, plus `DEPLOYMENT_CHANGELOG.md` Entry 026 restoration (`0bc70a7`). Below is the detailed phase-by-phase breakdown of Phases 1–6 (alongside Phase 7 documented in Entry 029 and Slices 4.1.5–Entry 028 in Entries `025.19–028`):

  1. **Step 0 Rules Constitution (`8c61e90` — `00-ai-execution-guardrails.md`, `rules-index.md`):**
     - Created `.agents/rules/00-ai-execution-guardrails.md` and registered it in `.agents/rules/rules-index.md` defining Zero Hallucination / Ground-Truth Inspection, Zero Unauthorized Button/Feature Deletions, 3-Zone Isolation (**Zone 1** Frozen Verticals like Salon OS & `globals.css`; **Zone 2** Additive Shared Platform Core; **Zone 3** Active Vertical Sandbox), Ask-First gates, and UI/UX layout integrity rules.

  2. **Remediation Phase 1 — P0–P2 AppSec, RBAC, Quotas & Infra Lockdown (`a8b3263` — 25 files, Suite `17.6v`):**
     - **`B-01` Preview Token Escalation (`weddingAuth.ts`, `plannerRoutes.ts`):** Derived distinct HMAC preview secret (`getWeddingPreviewJwtSecret`) with `purpose: 'planner_preview'`; blocked preview tokens and `?preview=` fallback on interactive Host/Planner mutations.
     - **`B-02` `hostSideIsolation` Enforcement (`weddingAuth.ts`, `coreBridgeService.ts`, `hostRoutes.ts`):** Selected `hostSide` across all `WeddingUser` lookups and Core Bridge JWTs; added `getHostSideIsolationContext` filtering `households`, `cateringBreakdown`, `guestCamPhotos`, `blessingsFeed`, `games`, `leaderboard`, `liveFeed`, `roomsOverview`, and `pickupTracker` strictly to `'bride'` or `'groom'` when `hostSideIsolation === true`.
     - **`B-03` Crew OTP Cross-Pass Access (`crewOfflineRoutes.ts`):** Bound `CREW` OTP cookies strictly to matching `rawPass.phoneE164`, `email`, or `crewPassId` (`403 CREW_PASS_MISMATCH`).
     - **`B-04` R2 Storage Key IDOR (`PrivateR2WeddingAdapter.ts`, `plannerRoutes.ts`):** Enforced `wedding/{agencyId}/` prefix on `assertValidWeddingStorageKey` even without `weddingId` (protecting agency template headers, ID proof previews, and ticket URLs).
     - **`B-05` Host RBAC Bypasses (`hostRoutes.ts`):** Added `requireEdit` + permission guards on `/embedded-signup` and `/intake`, validated `assignedBatchIds` belong to the active wedding on `/family-helpers`, and blocked `family_helper` room exposure/auto-publish BTS routes.
     - **`B-06` & Outbound SSRF (`WeddingEventBus.ts`, `plannerRoutes.ts`):** Prefixed Pusher channels with `private-`, added `/pusher/auth` authorization checks, and added `isSafeOutboundWebhookUrl` / `isDisallowedIpAddress` SSRF blocking for private/loopback/metadata IPs.
     - **`B-07` Stored DOM XSS (`WeddingRetentionArchiveView.tsx`):** Added `escapePrintHtml` and `sanitizePrintColor` before writing Table QR print cards.
     - **P1/P2 Quotas, Billing, Auth & Infra (`entitlementService.ts`, `contactImportService.ts`, `authService.ts`, `inboundReplyService.ts`, `weddingRateLimits.ts`, `guestPortalRoutes.ts`, `routes/index.ts`, `server.ts`, `platformStatusMiddleware.ts`, `logistics/page.tsx`):** Fixed `assertWithinGuestQuota` to sum existing DB guests + additions; added atomic `consumeCreditForWeddingCreation`, `refundCreditForWeddingCreation`, atomic idempotent `applyInternalEntitlementUpdate`, `assertFiniteNumericField`, trial credit block; added signed `jti` on single-link slot claim (`signSlotClaimToken`); added Redis-backed OTP rate limiters (`weddingOtpRequestLimiter`, `weddingOtpVerifyLimiter`, `weddingSlotClaimLimiter`); added atomic Meta webhook dedup (`wamid`); wired `weddingCustomDomainCache` CORS + `/api/wedding/webhooks/whatsapp` exemption in `server.ts` and HQ kill-switches in `platformStatusMiddleware.ts`.

  3. **Remediation Phase 2 — Backend Math, Business Logic & OOM/N+1 Hardening (`5eb859f` — 19 files, Suite `17.7v`):**
     - **`B-18` Live Control `chained-send` (`liveControlRoutes.ts`, `messagingOrchestrator.ts`):** Added `formatWeddingCoupleNames` (fixing `[object Object]`), computed per-household eligible ceremony subsets instead of blind `selectedCeremonies[0]._id` tagging (stopping premature `GATE1`/`GATE2` cancellations), respected `includePending: true`, and filtered `whatsappOptOut` in both `dryRun` and live dispatch.
     - **`B-22` Catering Dietary Single-Pass Math (`householdImportExportService.ts`):** Added `dedupeDietaryTagsForMember` and `isNonVegDietaryTag` so each member increments Veg / Jain / Chauvihar / Non-Veg cleanly once without double-counting; excluded spaced `'non veg'` and `'halal'` from `pureVegOnly`; added `viewerHostSide` isolation.
     - **`B-23` RSVP Rollup & Response Overview (`householdImportExportService.ts`, `liveControlRoutes.ts`):** Fixed `recomputeHouseholdRsvpStatusFromMembers` to distinguish `'partial'`/`'pending'`/`'maybe'` cleanly; fixed `handleLiveResponseOverview` to stop falling back to `hh.rsvpStatus === 'confirmed'` or counting uninvited households as `hhPending` when `ceremonyIds` are specified.
     - **Phone Normalization & Cap Integrity (`phoneUtils.ts`, `messagingOrchestrator.ts`, `Household.ts`, `contactImportService.ts`, `liveControlRoutes.ts`):** Added `resolveCountryIso2` (`COUNTRY_TO_ISO2`) replacing hardcoded `'IN'`, filtered `whatsappOptOut` in `previewCustomGroupDispatch`, deduplicated shared phones in `individual_member` mode, upgraded `inviteScope` safely when bumping `invitedSeatCap`, and prevented `>30` member subdoc crashes.
     - **`B-21` & `B-24` (`mediaAndArchiveService.ts`, `roomAllocatorService.ts`):** Fixed `commitTableQrMediaPost` to persist `mediaType: 'reel'`; upgraded `autoSuggestRoomAllotment` to greedy multi-room allocation for large `Sahparivar` families; switched room assign/swap to atomic Mongo `findOneAndUpdate` CAS (`$inc: { version: 1 }`).
     - **`B-36`, `B-30` & OOM/Memory Safety (`pickupClusterService.ts`, `ceremonyStateService.ts`, `plannerRoutes.ts`, `PrivateR2WeddingAdapter.ts`, `MockMessagingAdapter.ts`, `WeddingEventBus.ts`):** Included `terminalOrStation` in clustering, capacity checks, pending/maybe travelers, per-member legs & `version += 1`; fixed `approveHostESignProof` to store real `hostUserId`; fixed `/replies/link-household` member schema; added sequential `appendStreamSequentially` for ZIPs; added `sanitizePdfWinAnsiText` fixing non-WinAnsi Hindi/Devanagari PDF watermark crashes; capped `MAX_SIMULATED_SENT_LOG` (`500`) and `MAX_REPLAY_CHANNELS` (`500`).

  4. **Remediation Phase 3 — Global Shell, Nav Bars, 5 Lag Killers, Mobile Scroll & Jargon Scrub (`97aac6b` — 21 files):**
     - **Shared Zone-2 Platform Contract (`tharo-platform.css`, `layout.tsx`, `page.tsx`, `FloatingNavRail.tsx`, `Header.tsx`):** Added `data-tharo-workspace="true" data-salon-mint-selects="true"` CSS tokens (`tharo-platform.css`), swipe-order sub-tabs (`live_control`, `households`, `rooms`, `pickups`), and gated Pipo AI (`PipoAIDrawer.tsx`) & `Alt+V` strictly off for `wedding_os`.
     - **Auth, Mobile Scroll & Popups (`UtilitySidePanels.tsx`, `MobileProfileView.tsx`, `WeddingBroadcastView.tsx`, `WeddingTopBarViews.tsx`, `NextStepPopup.tsx`, `CommandSearchModal.tsx`):** Restored `Sign Out` and `Switch Account` for `wedding_os` on desktop & mobile; replaced `<1024px` hard `overflow-hidden` clip on standalone Broadcast/Templates/Connectors/Automate with scrollable containers; removed unthrottled `MutationObserver` reflow storm in `NextStepPopup` and yielded cleanly to View-mode split inspectors.
     - **Shared Bundle Deduplication & Real-Time Perf (`weddingTopBarShared.ts`, `WeddingPlannerHubView.tsx`, `WeddingChatsView.tsx`, `useNotificationManager.ts`, `useSuggestionsEngine.ts`, `usePageFrictionDetector.ts`, `pageGuidanceCatalog.ts`, `suggestionsRouter.ts`):** Added shared `WeddingActiveBundleProvider` (`useActiveWeddingBundle`) deduplicating redundant boot fetches; mapped `reply.*` notifications to Chats instead of dead `'triage'` and persisted dismissed notification IDs (`tharo_wedding_dismissed_notif_ids_v1`); fixed Suggestions telemetry caching by `activeWeddingId`, 3-step `xl:grid-cols-3` playbooks, Wedding-specific `usePageFrictionDetector`, and `suggestionsRouter.ts` Wedding `verticalMetrics`.

  5. **Remediation Phase 4 — Enterprise Wedding OS Settings & Setup Wiring (`0eb7f54` — 20 files, Suite `17.8v`):**
     - **MongoDB Agency Governance & Ledger Models (`Agency.ts`, `WeddingUser.ts`, `Wedding.ts`, `weddingAuth.ts`, `plannerRoutes.ts`, `entitlementService.ts`):** Added `IAgencyGovernanceDefaults`, `IAgencyWabaCompliance`, `IAgencyCatalogs` (`dietaryOptions`, `beverageOptions`, `defaultInviteTiers`, `rsvpQuestionPresets`), `IAgencyCreditLedgerEntry`, `WeddingPerEventRole` + `IWeddingModuleAccess`, `/agency/logo/upload-url`, `PATCH /agency`, `/agency/billing-ledger`, `/agency/compliance-status`, `/host-design-request/decline`, `PATCH /weddings/:weddingId/hosts/:hostId`, and inheritance of agency defaults onto new weddings.
     - **Enterprise Settings Suite (`settingsCatalog.ts`, `UserProfileModal.tsx`, `WeddingSettingsSections.tsx`, `WeddingTeamAccessSettingsSection.tsx`, `MobileProfileView.tsx`, `UtilitySidePanels.tsx`):** Replaced all 9 Salon-leaking tabs when `activeVertical === 'wedding_os'` with `WeddingAgencyIdentitySettingsSection`, Team RBAC Matrix (with edit + suspend/reactivate), `WeddingGovernanceDefaultsSettingsSection`, `WeddingBillingCreditsSettingsSection` (with `<WeddingComingSoonBadge />` strictly on Cashfree checkout), `WeddingWabaComplianceSettingsSection`, and `WeddingCatalogsSettingsSection`.
     - **Setup Wiring Fixes (`WeddingTeamHostsPanel.tsx`, `WeddingInviteConfigPanel.tsx`, `PlannerThemeDesignTab.tsx`, `WeddingRetentionArchiveView.tsx`):** Fixed `B-10` reading `leadPartnerPhoneE164` (never wiping lead phone), added `canSendBroadcasts` toggle & host editing, wired `WeddingInviteConfigPanel` + `PlannerThemeDesignTab` to real backend fields/actions cleanly.

  6. **Remediation Phase 5 — Color DNA, 12 Live Bento Widgets, KPIs, Filter Drawers & Touch Targets (`f68d5ea` — 34 files, Suite `17.9v`):**
     - **Mint `#80ef80` & Neutral Obsidian Normalization (`WeddingPlannerDarkSurfaces.css`, `WeddingFormControls.tsx`, `WeddingShareLinksDrawer.tsx`, `WeddingSetupProgressStrip.tsx`, 22 Planner/Chats files):** Normalized blue-slate hexes to Neutral Obsidian (`#131316`–`#202227`), activated `data-salon-mint-selects="true"` hovers across `<SalonSelect>`, standardized `WeddingFormControls` color popover (`SWATCH_PICKER_OPTIONS` + `computeHexContrastOnWhite`), replaced raw `<Eye />` buttons with `SalonViewActionButton`, added `.tahoe-touch-target` (`>= 44px`) and `text-base md:text-xs` iOS anti-zoom inputs.
     - **12 Live Wedding Widgets & `Edit Widgets` (`plannerRoutes.ts`, `api/widgets/telemetry/route.ts`, `WidgetRegistry.ts`, `DashboardWidgetGrid.tsx`, `EditWidgetsModal.tsx`, `WeddingBentoWidgets.tsx`, `WeddingBento.module.css`, `useDashboardWidgets.ts`, `WidgetWrapper.tsx`):** Added `GET /planner/widgets-telemetry`, `WEDDING_SMART_STACK_PRESETS` & `WEDDING_LAYOUT_PRESETS` (12 concrete operational Indian-wedding Bento widgets with clickable filter/navigation links and zero vanity averages).

  7. **Remediation Phase 6 — Planner Drawers, Safety Confirmations, Popovers & Top-Bar / Chats (`64093f4` — 24 files, Suite `17.10v`):**
     - **Planner Operations & Drawer Restorations (`WeddingPortfolioView.tsx`, `WeddingLiveControlView.tsx`, `WeddingCeremoniesView.tsx`, `PlannerHouseholdsTab.tsx`, `WeddingRoomsView.tsx`, `WeddingPickupsView.tsx`, `WeddingShareLinksDrawer.tsx`, `rsvpSuggestionRegistry.ts`):** Restored 7 omitted Edit Wedding fields (`venueCountry`, `venueTimezone`, `venueSetting`, `community`, `customCommunityLabel`, `dietaryPreset`, `sacredCrest`), Plan/Credit `TahoeConfirmPopover`, Live Control `data-wedding-mutating` + `TahoeConfirmPopover` with billable phone count + Quick Walk-In Ceremony selector (`B-11`), Ceremonies `endTime < startTime` validation (`400`) + Invited Households picker + Contingency UI, Households all 5 identity fields + R2 `putRes.ok` check, Rooms `editCategory`, Pickups 2-column Date+Time (`wedding.startDate`) + Crew Revoke/Edit (`PATCH /crew-passes/:passId` & `updateCrewPass`), and fixed all 6 mis-anchored delete popovers.
     - **Upper Bar Suite & Chats (`WeddingContactsView.tsx`, `WeddingBroadcastView.tsx`, `WeddingTopBarViews.tsx`, `WeddingPaperTemplateEditor.tsx`, `WeddingChatsView.tsx`, `WeddingComposerQuickBar.tsx`, `WeddingFamilyDrawer.tsx`, `useWeddingChats.ts`, `MessageJob.ts`, `messagingOrchestrator.ts`):** Enabled `customTags` + `phoneE164` edits & client-side sort in Contacts; added `campaignTitle` + `pricingCategory` to Broadcast campaigns and cleared stale `dryRunPreview` on filter edits; wired `POST /templates/sync` (`syncWeddingTemplatesWithMeta`) + `normalizeApiTemplate`; wired `POST /replies/unlinked-action` (`mark_read`, `resolve`) & `POST /replies/assign-wedding` + 24h window guard + `useWeddingChats` SSE sync.

- **Complete Verification Proof Observed Across All Stacks:**
  - `kernel-os`: `npm run type-check`, `npm run build`, `testSlice42LiveControl.ts` (**Suite 18v**), `testPhase5CrewPwa.ts` (**Suite 19v** + Phase 7 scoped arrivals/RBAC/ObjectId/gate check-in), `testP2ScaleAndWeddingBridge.ts`, `stressTestWeddingBackend.ts` (**Suites 1–17.11v**) — **all PASS (`exit 0`, zero failures)**.
  - `web`: `npx next typegen && npx tsc --noEmit && npm run build` (all 40 Next.js routes) — **PASS (`exit 0`)**.
  - Static & isolation audits: `en.json`/`hi.json` **481/481** keys matched (`0` missing); Light-Skin WCAG AA `--wed-accent` **42/42** passed (`>= 4.5:1`); **`0` Salon OS / `Salon*` primitive / `globals.css` / `web/src/components/chats/**` files altered**.

---

## Entry 031 — 2026-12-22 — Pre-Launch Hotfix for 5 Code Gaps at `085f3bf` (+ Mongoose 8 `WriteError` Spread Fix)

- **Who:** User + AI Coding Assistant
- **What Changed (12 code/test files + `WEDDING_CHANGELOG.md` — `0` Zone 1 edits; only `kernel-os/src/server.ts` in Zone 2):**
  1. **Multi-Dot Filename Sanitizer (`kernel-os/src/wedding/services/mediaAndArchiveService.ts`):** Exported `sanitizeWeddingUploadFileName` (collapses consecutive dots `\.{2,}` → `.`, strips leading/trailing `._-`, caps to `120` chars, falls back to `'file'`) and wired into `issuePresignedUploadUrl` so filenames like `download....jpg` sanitize cleanly to `download.jpg` without weakening `assertValidWeddingStorageKey`'s `..` path-traversal guard.
  2. **Same-Wedding Cross-Household Upload Ownership & Atomic Replay Guard (`mediaAndArchiveService.ts`, `kernel-os/src/wedding/routes/guestPortalRoutes.ts`):** Added `PENDING_MEDIA_UPLOAD_TTL_MS` (24h) and atomic `claimPendingGuestUploadKeys` (verifying `agencyId`, `weddingId`, `householdId`, `category`, `status: 'pending'`, and TTL via `findOneAndUpdate`, rolling back partial carousel claims on failure, throwing `403 MEDIA_UPLOAD_OWNERSHIP_MISMATCH`), wired into all 7 guest commit routes (`/g/:accessToken/member-docs`, `/g/:accessToken/media`, `/g/:accessToken/games/:gameId/submit`, `/me/member-docs`, `/me/tickets`, `/me/media`, `/me/games/:gameId/submit`).
  3. **Cross-Vertical & Cross-Agency WABA `phoneNumberId` Hijack Guard (`coreBridgeService.ts`, `plannerRoutes.ts`, `hostRoutes.ts`):** Exported `assertWeddingPhoneNumberIdAvailable` checking non-Wedding Core `Tenant` channels (`409 WABA_NUMBER_IN_USE_BY_ANOTHER_VERTICAL`), other Wedding Core `Tenant`s, other `WeddingAgency` records (`wabaConfig` / `wabaPool`), and other agencies' `Wedding.wabaOverride` (`409 WABA_NUMBER_IN_USE_BY_ANOTHER_AGENCY`), wired into `PATCH /waba-config`, `POST /waba-pool`, `POST /embedded-signup`, `PATCH /weddings/:weddingId/waba-override`, and Host `POST /weddings/:weddingId/embedded-signup`.
  4. **Same-Calendar-Day `shiftLaterCeremonies` Boundary (`ceremonyStateService.ts`):** Added DST-safe `getEndOfCalendarDayUtcInTimeZone` (2-pass `Intl.DateTimeFormat` offset convergence) and restricted opt-in `shiftLaterCeremonies` cascades (`default: false`) to `startTime: { $gt: ceremony.startTime, $lte: endOfVenueDayUtc }` in `wedding.venueTimezone`.
  5. **Decoupled Dedicated `WEDDING_MONGO_URI` Health Check (`weddingConnection.ts`, `routes/index.ts`, `kernel-os/src/server.ts`):** Added `hasConfiguredWeddingMongoUri` / `getWeddingDbHealthStatus` (strictly checks dedicated pool `readyState` when `WEDDING_MONGO_URI` is set), exported `handleWeddingHealthCheck` on `GET /api/wedding/health` (`503` when Wedding DB is disconnected), decoupled global `/health` & `/api/health` (`healthy = !isShuttingDown && dbConnected`) with additive `weddingDb: { status, dedicatedPool }`, and exported `handleHealthCheck`.
  6. **Bonus Real Bug Fix — Mongoose 8 `WriteError` Spread (`messagingOrchestrator.ts`):** Fixed 3 `insertMany(..., { ordered: false })` duplicate-key checks (`lines 579, 1165, 1300`) from `we?.code !== 11000` to `(we?.code ?? we?.err?.code) !== 11000` because Mongoose `8.24` spreads `WriteError` instances (`{ ...error.writeErrors[i], index }`), dropping the prototype getter `we.code` while keeping `we.err.code === 11000`.
  7. **Regression Tests (`stressTestWeddingBackend.ts`, `testSlice42LiveControl.ts`):** Added **Suite `17.12v`** covering all 5 hotfixes (incl. `download....jpg`, Salon/other-agency WABA `409`, same-wedding cross-household `403` + replay `403`, `22:00 / 23:30 / 00:30 IST` midnight boundary, and global `200` vs `/api/wedding/health` `503`), aligned Suite 3/6 & `13l-4` deterministic IST anchors, and added same-day `c2b` ceremony in Suite `18v` (`perCeremony.length === 4`).
- **Verification Results:**
  - `kernel-os`: `npx tsc --noEmit && npm run build` — **PASS (`exit 0`)**.
  - `stressTestWeddingBackend.ts` (**Suites `1–17.12v`**) — **PASS (`exit 0`, zero failures)**.
  - `testSlice42LiveControl.ts` (**Suite `18v`**) — **PASS (`exit 0`)**.
  - `testPhase5CrewPwa.ts` (**Suite `19v`**) — **PASS (`exit 0`)**.
  - `testP2ScaleAndWeddingBridge.ts` — **PASS (`exit 0`)**.
  - `web`: `npx next typegen && npx tsc --noEmit` — **PASS (`exit 0`)** *(zero frontend files edited; `web` `npm run build` skipped because `next dev` PID `5576` was actively serving port `3000`)*.
  - 3-Zone isolation check: **`0` Zone 1 files modified**; only `kernel-os/src/server.ts` in Zone 2; local commit on `develop` only (**NO `git push`**).

---

## Entry 032 — 2026-12-22 — Phase 8B: WhatsApp & Portal AI OCR, Server-Side ID Masking, Hotel-Ready ID ZIP & Read-Only Hotel Desk Link

- **Who:** User + AI Coding Assistant
- **What Changed (strictly Zone 3 — `0` Zone 1 edits, `0` Zone 2 edits):**
  1. **Multimodal AI OCR Engine (`kernel-os/src/wedding/adapters/WeddingOcrAdapter.ts`, `adapters/index.ts`, `services/weddingOcrService.ts`):**
     - Added `IWeddingOcrAdapter` with `GeminiWeddingOcrAdapter` (reusing `GEMINI_API_KEY`, `responseMimeType: 'application/json'`, explicit `responseSchema`, `finishReason === 'STOP'`, Zod validation, concurrency cap `2`, retry/backoff, `10 MB` cap) and deterministic `MockWeddingOcrAdapter` (`WEDDING_FORCE_MOCK_OCR=true`).
     - Added `travel_ticket` auto-apply (`confidence >= 0.90` with `venueTimezone`-anchored UTC timestamps + fuzzy passenger matching + Undo snapshot) vs `needs_review` (`< 0.90`, zero silent mutation of `travelLegs`).
     - Added strict zero-raw-ID in-memory masking (`maskGovernmentIdBufferInMemory` via `sharp` PNG + `pdf-lib` PDF solid opaque `#000000` boxes, defensive Aadhaar first-8-digit/QR & passport MRZ boxes, PDF metadata scrubbing for `Title`/`Author`/`Subject`/`Keywords`/`Creator`/`Producer`, `rawBuffer.fill(0)` in `finally`). Never persists full ID numbers to MongoDB, R2, SSE, CSV, or logs (`idMaskedLast4` capped to 4 chars).
  2. **WhatsApp Inbound & Guest Portal OCR (`interfaces.ts`, `MockMessagingAdapter.ts`, `MetaWhatsAppWeddingAdapter.ts`, `inboundReplyService.ts`, `InboundReply.ts`, `Household.ts`, `Wedding.ts`, `guestPortalRoutes.ts`, `routes/index.ts`):**
     - Preserved strict zero-audio-download (`msg.type === 'audio'` untouched; `downloadNonAudioMetaMediaBuffer` also rejects `mimeTypeHint: audio/*` with `403 AUDIO_DOWNLOAD_FORBIDDEN` before any HTTP call).
     - Added async/bounded WhatsApp `image`/`document` OCR trigger for linked households (`aiOcrEnabled !== false`), scrubbing `InboundReply.textBody` to `'[Masked Guest ID Proof received]'` on ID uploads and sending free 24-hour Meta service-window summaries.
     - Added auth-gated `POST /api/wedding/portal/:slug/me/tickets/ocr-preview` (verifying `PendingMediaUpload` ownership; accepts `storageKey` or `ticketId`) and `POST /portal/:slug/me/ocr/:itemId/undo`.
  3. **Hotel-Ready Auto-Renamed ID ZIP & Read-Only Hotel Desk Link (`mediaAndArchiveService.ts`, `plannerRoutes.ts`, `routes/index.ts`):**
     - Added `POST /planner/weddings/:weddingId/exports/hotel-id-zip` (`streamHotelReadyIdZip` using `archiver` v8 `new ZipArchive({ zlib: { level: 6 } })`, sequential 1-at-a-time R2 streaming, hotel watermark, `Room-{num}_{Household}_{Member}_{IDType}.pdf` / `Unassigned_...` filenames, and `\uFEFF`-BOM formula-safe `Hotel_CheckIn_Manifest.csv` with zero phone numbers/notes/raw IDs).
     - Added per-hotel rotatable, PIN-protected read-only Hotel Desk Links (`GET/POST /hotel-desk-links`, `DELETE /hotel-desk-links/:linkId`, `GET /:slug/hotel-desk`, `GET /:slug/hotel-desk/id-preview/:memberId`) with timing-safe token validation, optional 4-digit PIN, single-hotel scoping (`403 HOTEL_SCOPE_FORBIDDEN`), watermarked previews, and zero phone leakage.
     - Added Planner OCR review endpoints (`GET /ocr-review-queue`, `GET .../ocr-review/:itemId/preview`, `POST .../confirm|discard|undo`).
  4. **Frontend UI & Locales (`en.json`, `hi.json`, `hotel/page.tsx`, `GuestMyInfoSheet.tsx`, `WeddingInviteConfigPanel.tsx`, `WeddingRoomsView.tsx`, `WeddingOcrReviewPanel.tsx`, `WeddingPickupsView.tsx`, `PlannerHouseholdsTab.tsx`):**
     - Added **33** matching 1:1 English & Hindi keys (`513/513` parity, **0** visible banned-jargon strings).
     - Created `/weds/[slug]/hotel` read-only Hotel Front-Desk sheet (PIN gate, Daylight/Night toggle, A4 print, KPIs, search, desktop table + `<lg` mobile cards, press-and-hold + keyboard `Space`/`Enter` watermarked ID preview, zero phones/downloads).
     - Added non-blocking **"Auto-Fill Travel Details"** & **Undo Auto-Fill** banner in `GuestMyInfoSheet.tsx`, `aiOcrEnabled` toggle in `WeddingInviteConfigPanel.tsx`, **`Download Hotel-Ready ID ZIP`** & **`Hotel Front-Desk Links`** inside `WeddingRoomsView.tsx` overflow menu (zero removed buttons), and **`Needs Review (N)`** OCR queue pill + `WeddingOcrReviewPanel` in `WeddingPickupsView.tsx` and `PlannerHouseholdsTab.tsx` (reads `maskedLast4`, Obsidian dark `#14151a`, `<SalonSelect>`, `>= 44px` touch targets, `text-base md:text-xs`).
  5. **Automated Test Suite (`kernel-os/src/wedding/scripts/testPhase8bOcrAndHotelPack.ts` — Suite `20v`):**
     - Covers high-conf IndiGo `6E-2045` & IRCTC `12964` auto-apply (`Asia/Kolkata`→UTC, member match, 24h reply, Undo), low-conf blurry ticket `needs_review` + Planner confirm, zero-raw-ID in-memory masking + metadata/caption scrub + `403 MEDIA_UPLOAD_OWNERSHIP_MISMATCH`, casual photo ignore + zero-audio-download guard, Hotel-Ready ID ZIP (`Room-101_Mehta-Parivar_Aarav-Mehta_aadhaar_masked.pdf` + `Hotel_CheckIn_Manifest.csv`), and Hotel Desk Link token/PIN/single-hotel scope/zero-phone/revoke checks.
- **Verification Results:**
  - `kernel-os`: `npx tsc --noEmit` & `npm run build` — **PASS (`exit 0`)**.
  - `testPhase8bOcrAndHotelPack.ts` (**Suite `20v`**) — **PASS (`exit 0`, 6/6 checks)**.
  - `testSlice42LiveControl.ts` (**Suite `18v`**) — **PASS (`exit 0`)**.
  - `testPhase5CrewPwa.ts` (**Suite `19v`**) — **PASS (`exit 0`)**.
  - `testP2ScaleAndWeddingBridge.ts` — **PASS (`exit 0`)**.
  - `stressTestWeddingBackend.ts` (**Suites `1–17.12v`**) — **PASS (`exit 0`, zero failures)**.
  - `web`: `npx next typegen && npx tsc --noEmit` — **PASS (`exit 0`)**; locale parity **`513/513`**; banned-jargon UI hits **`0`** *(note: `web` `npm run build` skipped because `next dev` PID `5576` was actively serving port `3000`)*.
  - 3-Zone isolation check: **`0` Zone 1 files modified**, **`0` Zone 2 files modified**; local commit on `develop` only (**NO `git push`**).

---

## Entry 033 — 2026-12-22 — Phase 8.1: Meta 2026 3-Tier WhatsApp Sender, CoEx Resilience & Role Dispatch Polish

- **Who:** User + AI Coding Assistant
- **What Changed (strictly Zone 3 Wedding OS + test fixture alignment — `0` Zone 1 edits, `0` Zone 2 edits):**
  1. **Meta Dec-2026 Compliance, Graph API v24.0 & Embedded Signup v5 (`MetaWhatsAppWeddingAdapter.ts`, `messagingOrchestrator.ts`, `inboundReplyService.ts`):**
     - Removed hardcoded Graph API `v20.0`/`v22.0` URLs in Wedding OS and standardized on `getWeddingMetaGraphVersion()` (`process.env.META_GRAPH_API_VERSION || 'v24.0'`) and `getWeddingMetaGraphBaseUrl()` (`0` `v21.0`/`v20.0` references in Wedding OS), plus `10s` pair rate-limit backoff for Meta error `131056`.
     - Upgraded CoEx rate ceiling inside `acquireWeddingMetaPace(..., { isCoex: true })` to `<= 15 mps` (vs `68 mps` Cloud API) and added `fetchWeddingPortfolioMessagingLimit` reading portfolio-level `whatsapp_business_manager_messaging_limit` with 600s Redis caching.
     - Added CoEx/offboarding lifecycle webhooks in `processWeddingMetaAccountAndCoexChanges`: `ACCOUNT_OFFBOARDED` marks `connectionStatus = 'offboarded_reconnecting'`, pauses queued `MessageJob`s (`status = 'paused_sender_offboarded'`), and notifies Planner + Host; `ACCOUNT_RECONNECTED` restores `'connected'` and resumes eligible queued jobs while excluding completed/ended ceremonies (`state` / `endTime`); added `business_capability_update`, `phone_number_name_update`, `smb_app_state_sync`, and guest-only `smb_message_echoes` / `history` updates bumping `lastCoexActivityAt` without modifying 24h `lastInboundAt` or storing personal non-wedding chats.
     - Added `computeCoexHeartbeat` (`<11d` ok, `11–12d` warning, `>=13d` urgent) and `incrementWeddingMonthlyServiceReplyCount` tracking per-`phoneNumberId` monthly (`YYYY-MM`) free 24h `service_24h` replies against Meta's `1,000`/month threshold.
  2. **3-Tier Sender Architecture, Pool Reuse & Planner Controls (`Agency.ts`, `Wedding.ts`, `MessageJob.ts`, `plannerRoutes.ts`, `hostRoutes.ts`, `WeddingInviteConfigPanel.tsx`, `WeddingSenderSetupPanel.tsx`, `WeddingPlannerHubView.tsx`, `WeddingPortfolioView.tsx`):**
     - Added `WhatsApp Sender` tab inside Setup (`WeddingInviteConfigPanel.tsx` → `WeddingSenderSetupPanel.tsx`) covering Mode 1 (`agency_default`), Mode 2 (`dedicated_cloud_api` with Business Profile DP/About/Description sync, suggested display-name submission, `/register` PIN activation, reusable agency SIM pool & `detachToPool`), and Mode 3 (`host_coex` with Embedded Signup v5 + mandatory 4-checkbox CoEx pre-flight checklist + 13-day heartbeat monitor + `1,000`/month free reply meter), rejecting profile/display-name edits on CoEx numbers with `403`.
     - Added dismissible **5-Minute Agency Launchpad** (`GET /planner/agency` + `PATCH /planner/agency { launchpadDismissed }`) above `SalonKpiStrip` in `WeddingPortfolioView.tsx`.
  3. **Host 1-Tap Magic Links, Host Lounge CoEx Companion Card & Daily Digest (`WeddingUser.ts`, `authService.ts`, `routes/index.ts`, `host/page.tsx`, `HostMagicLinkRedeemer.tsx`, `HostCelebrationView.tsx`, `WeddingShareLinksDrawer.tsx`, `webhookRoutes.ts`):**
     - Added JWT-signed, hash-stored, revocable **Host 1-Tap Magic Links** (`GET /weddings/:wid/hosts`, `POST/DELETE /hosts/:hostUserId/magic-link`, `POST /:slug/host/magic-login`) strictly scoped to `HOST` (`wed_host_sid` cookie, never planner escalation), wired into `WeddingShareLinksDrawer.tsx` and `/weds/[slug]/host?magic=...`.
     - Removed shadowed duplicate `GET /weddings/:weddingId/hosts` route in `plannerRoutes.ts` so `hasActiveMagicLink` metadata returns cleanly.
     - Added theme-matched **Host Lounge CoEx Companion Card** (`Home` tab when `senderMode === 'host_coex'`) with live heartbeat status, monthly free counter, and expandable disconnect instructions.
     - Added `runDailyHostDigestSweep` (`POST /cron/tick`, `PATCH /host-digest`, `POST /host-digest/send-now`) with `hostSideIsolation` filtering and zero-delta skip.
  4. **Zero-PII Vendor Snapshots, Crew Pass Briefing, Crew "Driver Waiting" & Table QR Gallery Opt-In (`CrewSyncReceipt.ts`, `pickupClusterService.ts`, `crewOfflineRoutes.ts`, `WeddingPickupsView.tsx`, `crewOfflineVault.ts`, `CrewOfflineDeskView.tsx`, `TableQrUploadView.tsx`, `en.json`, `hi.json`):**
     - Added Zero-PII Caterer (T-24h/T-6h) & Hotel Desk (T-24h) aggregate snapshots (`triggerVendorSnapshotDispatch`, `PATCH /vendor-snapshots/config`, `POST /vendor-snapshots/send`).
     - Added **Send Pass on WhatsApp** briefing dispatch (`POST /crew-passes/:passId/send-briefing`) on `lastIssuedPass`, Crew table rows, and Crew grid cards.
     - Added role- & scope-enforced **Driver Waiting at Gate** 1-click alert (`POST /crew/:passToken/arrivals/:householdId/driver-waiting` + offline IndexedDB `driver_waiting_ping` queue/sync & `CrewSyncReceipt` enum) with solid dark-slate `48px`-target modal in `CrewOfflineDeskView.tsx`.
     - Added skippable post-upload **Shared Album Opt-In** panel (`POST /:slug/table-qr/gallery-opt-in`) in `TableQrUploadView.tsx` and updated `en.json` / `hi.json` to **`539/539`** exact 1:1 locale parity.
  5. **Verification Suite (`kernel-os/src/wedding/scripts/testPhase81MetaSenderAndFlows.ts` — Suite `21v`) & Pre-Existing Fixture Alignment:**
     - Added Suite `21v` covering Graph API version guard, Mode 2/Mode 3 guards & `15 mps` ceiling, `ACCOUNT_OFFBOARDED`/`ACCOUNT_RECONNECTED` pause/resume, `smb_message_echoes` guest-only + personal-chat isolation, CoEx heartbeat thresholds, portfolio & name-update webhooks, detach-to-pool, monthly 1,000 free reply rollover, Host Magic Link RBAC/revoke, side-isolated zero-delta Host Digest, Zero-PII Vendor Snapshots, Crew Pass briefing, Crew "Driver Waiting" online + offline sync dedup + scope `403`, and Table QR gallery opt-in.
     - Updated `testMultiNumberInvitesAndCoexOnboarding.ts` Host test fixture with explicit `hostPermissions.canSendBroadcasts: true` and `edit` `weddingPermissions` matching Phase 1 `B-05` security hardening.
- **Verification Results:**
  - `kernel-os`: `npm run type-check` (`tsc --noEmit`) & `npm run build` (`tsc`) — **PASS (`exit 0`)**.
  - `testPhase81MetaSenderAndFlows.ts` (**Suite `21v`**) — **PASS (`exit 0`)**.
  - `testMultiNumberInvitesAndCoexOnboarding.ts` — **PASS (`exit 0`)**.
  - `stressTestWeddingBackend.ts` (**Suites `1–17.12v`**) — **PASS (`exit 0`, zero failures)**.
  - `testSlice42LiveControl.ts` (**Suite `18v`**) — **PASS (`exit 0`)**.
  - `testPhase5CrewPwa.ts` (**Suite `19v`**) — **PASS (`exit 0`)**.
  - `testPhase8bOcrAndHotelPack.ts` (**Suite `20v`**) — **PASS (`exit 0`)**.
  - `testP2ScaleAndWeddingBridge.ts` — **PASS (`exit 0`)**.
  - `web`: `npx tsc --noEmit` & `npm run build` — **PASS (`exit 0`)**; locale parity **`539/539`**.
  - Isolation & Meta version checks: **`0` Zone 1 files modified**, **`0` `v21.0`/`v20.0` matches in Wedding OS**; committed locally on `develop` (**NO `git push`**).

---

## Entry 034 — 2026-12-22 — Phase 8.2: Wedding `Automate` Section (1:1 Salon OS UI/UX Parity + Wedding Automation Engine)

- **Who:** User + AI Coding Assistant
- **What Changed (strictly Zone 3 Wedding OS — `0` Zone 1 edits, `0` Zone 2 edits):**
  1. **Isolated Wedding Automation Schema & Execution Logs (`WeddingAutomationRule.ts`, `WeddingAutomationRunLog.ts`, `MessageJob.ts`, `models/index.ts`):**
     - Added `WeddingAutomationRule` (scoped strictly by `{ agencyId, weddingId }`, unique `{ agencyId, weddingId, ruleKey }`, scheduled query index `{ agencyId, weddingId, enabled, nextRunAt }`) supporting built-in blueprints and custom scheduled rules, audience filters (`rsvpStatus`, `side`, `ceremonyId`, `vipOnly`, `outstationOnly`, `missingTravel`, `missingId`), `venueTimezone` quiet hours, and immutable opt-out/private-venue/room-visibility flags.
     - Added `WeddingAutomationRunLog` (90-day TTL retention, sorted `{ triggeredAt: -1, _id: -1 }`) recording targeted, sent, skipped, failed counts and structured skip reasons (`opted_out`, `quiet_hours`, `already_sent_idempotent`, `sender_offboarded`, `room_visibility_off`, `uninvited_ceremony`, `missing_album_url`, `zero_delta`), plus `'automation_rule'` `MessageJobAutoStage`.
  2. **Deterministic Wedding Automation Engine & Cron Sweep (`weddingAutomationService.ts`, `webhookRoutes.ts`):**
     - Auto-seeds all **8 Indian Wedding Blueprints** (`rsvp_gentle_chaser`, `ceremony_briefing`, `missing_travel_nudge`, `masked_id_proof_reminder`, `room_assignment_reveal`, `daily_host_digest`, `vendor_manifest_snapshots`, `post_wedding_album_blast`) safely via `$setOnInsert` without cross-wedding leakage or silent overwrites.
     - Implemented timezone-aware `isWithinQuietHours` & `computeNextRunAt` in `wedding.venueTimezone`, bidirectional `syncRuleChangesToWeddingConfig` / `syncWeddingConfigToAutomationRules` sync with `Wedding.rsvpConfig` / `dailyHostDigestEnabled` / `vendorSnapshots`, read-only `previewWeddingAutomationAudience`, `sendWeddingAutomationTestPreview`, and Redis-locked `runWeddingAutomationSweep` (hooked into `POST /cron/tick` returning `automationStats`).
     - Enforces explicit per-`(ruleId, householdId, phoneE164, runWindowKey)` idempotency (`MessageJob.exists` + unique index), `paused_sender_offboarded` skip protection, CoEx `<= 15 mps` throttle, private ceremony address masking, hidden room suppression (`visibility === 'draft_assigned'`), and blank album URL skip protection.
  3. **Planner Automation REST APIs (`plannerRoutes.ts`):**
     - Added RBAC-protected, wedding-scoped `GET /automations`, `POST /automations/sync`, `POST /automations`, `PATCH /automations/:ruleId`, `DELETE /automations/:ruleId` (`403 SYSTEM_BLUEPRINT_PROTECTED` on built-in blueprints), `GET /automations/:ruleId/audience-preview`, `POST /automations/:ruleId/test-send`, and paginated `GET /automations/:ruleId/logs` while preserving existing `/reminders/*` endpoints intact.
  4. **1:1 Salon OS Responsive Wedding Automate UI (`WeddingAutomateView.tsx`, `WeddingAutomateRuleInspector.tsx`, `WeddingTopBarViews.tsx`):**
     - Replaced legacy `WeddingAutomationsView` body by delegating cleanly to `WeddingAutomateView` (preserving Desktop Top-Bar `Automate` + Mobile Dock/Drawer entrypoints with zero shell edits).
     - Implemented 4-card `SalonKpiStrip`, `SalonAdaptiveFilterDrawer`, horizontal-scroll category filter chips (`All`, `RSVP`, `Ceremonies`, `Logistics`, `Hosts & Vendors`, `Post-Wedding`), `SalonToolbarSearch`, opaque dark Obsidian (`#14151a` / `#17181b`) rule cards with `>= 44px` inline `WeddingTahoeToggle` switches, and `SalonSplitInspector` (desktop docked split pane, laptop floating overlay, swipe-to-dismiss mobile sheet with sticky footer) featuring live audience preview, quiet hours, template variable chips, 1-click Test Send, and paginated Execution Ledger with zero Salon copy or banned jargon.
  5. **Automated Verification Suite (`testPhase82WeddingAutomate.ts` — Suite `22v`):**
     - Verifies `isWithinQuietHours` across IST overnight windows, 8-blueprint seeding & cross-wedding `404` isolation, read-only audience preview zero-mutation math, private ceremony venue masking, hidden draft-room suppression & published-room unlock, blank album URL guard, quiet-hours & offboarded-sender skip logs, idempotent duplicate sweep (`0` extra sends), test-send preview dispatch, `403 SYSTEM_BLUEPRINT_PROTECTED`, bidirectional `dailyHostDigestEnabled` sync, custom rule CRUD, and paginated run logs.
- **Verification Results:**
  - `kernel-os`: `npm run type-check` (`tsc --noEmit`) & `npm run build` (`tsc`) — **PASS (`exit 0`)**.
  - `testPhase82WeddingAutomate.ts` (**Suite `22v`**) — **PASS (`exit 0`)**.
  - `testPhase81MetaSenderAndFlows.ts` (**Suite `21v`**) — **PASS (`exit 0`)**.
  - `testMultiNumberInvitesAndCoexOnboarding.ts` — **PASS (`exit 0`)**.
  - `stressTestWeddingBackend.ts` (**Suites `1–17.12v`**) — **PASS (`exit 0`, zero failures)**.
  - `testSlice42LiveControl.ts` (**Suite `18v`**) — **PASS (`exit 0`)**.
  - `testPhase5CrewPwa.ts` (**Suite `19v`**) — **PASS (`exit 0`)**.
  - `testPhase8bOcrAndHotelPack.ts` (**Suite `20v`**) — **PASS (`exit 0`)**.
  - `testP2ScaleAndWeddingBridge.ts` — **PASS (`exit 0`)**.
  - `web`: `npx tsc --noEmit` & `npm run build` — **PASS (`exit 0`)**.
  - Isolation check: **`0` Zone 1 or Zone 2 files modified**; **`0` user-visible Salon domain copy terms**; committed locally on `develop` (**NO `git push`**).






---

## Entry 035 — 2026-12-22 — Phase 8.3: Dual-Mode Pipo AI (Manual `Pipo 24×7` ↔ `Human`, Planner Copilot & Guest Concierge)

- **Who:** User + AI Coding Assistant
- **What Changed (strictly Zone 3 Wedding OS + additive Zone 2 `wedding_os` shell branch — `0` Zone 1 edits):**
  1. **Schema Extensions (`Wedding.ts`, `Household.ts`, `MessageJob.ts`):**
     - Added `Wedding.pipoConfig` (`conciergeEnabled`, `culturalTone` preset enum `warm_en | marwari_en | jain_en | gujarati_en | punjabi_en | hi`, `allowGuestRsvpUpdates`, `quietHoursEnabled`).
     - Added **100% manual** chat mode fields on `Household` (`pipoChatMode: 'pipo' | 'human'` defaulting to `'pipo'`, `pipoHandedOffReason`, `pipoHandedOffAt`) with zero cooldown timer and zero auto-resume logic.
     - Extended `MessageJobAutoStage` with `'pipo_concierge'`.
  2. **Isolated Wedding Pipo Backend (`kernel-os/src/core/pipo/wedding/`):**
     - **`weddingPipoTools.ts`:** Implemented 7 scoped read tools (`getRsvpAndCateringSummary`, `listPendingHouseholds`, `listUnassignedArrivals`, `listUnassignedRooms`, `getCeremonySchedule`, `getAutomationsStatus`, `getHouseholdDetails`), 3 preview-only draft write tools (`draftTargetedReminder`, `draftHouseholdNoteUpdate`, `draftPickupAssignmentSuggestion`) generating lock-protected, single-use 15-minute `confirmToken`s bound strictly to `{ agencyId, weddingId, actorUserId }`, and `confirmWeddingPipoAction` for atomic execution.
     - **`weddingPipoCopilotService.ts`:** Implemented `MockWeddingPipoProvider` (deterministic tool router for `WEDDING_FORCE_MOCK_PIPO=true` / offline fallback) and `GeminiWeddingPipoProvider` (`@google/genai` function calling with strict domain prompt and read-only enforcement for Host/view-only roles).
     - **`weddingGuestConciergeService.ts`:** Implemented `handOffHouseholdToHuman` and `handleWeddingGuestConciergeInbound` enforcing text-only processing (no audio download/transcription), instant `STOP` opt-out + permanent `'human'` handoff, explicit `'human'` suppression, immediate human/complaint/room-change/`+1`/medical handoff triggers, `venueTimezone` quiet hours, strict privacy masking (never exposes uninvited `isPrivate: true` ceremonies or `draft_assigned`/unpublished room numbers), off-topic refusal, bounded in-chat RSVP/dietary updates synced via `recomputeHouseholdRsvpStatusFromMembers` + `syncHouseholdPrepReminders`, and `service_24h` `MessageJob` queue/dispatch.
  3. **Handover Hooks, Serializers & Planner/Host APIs (`messagingOrchestrator.ts`, `inboundReplyService.ts`, `plannerRoutes.ts`, `hostRoutes.ts`):**
     - Automatically switches households to `'human'` permanently (emitting `chat.pipo_mode_changed`) on non-internal manual replies in Chats (`sendWeddingDirectChatMessage`) and WhatsApp Business App CoEx echoes (`smb_message_echoes` across both agency-resolved and shared-line echo paths), and invokes Guest Concierge on linked inbound text messages (`processWeddingInboundWebhook`).
     - Added `pipoChatMode`, `pipoHandedOffReason`, and `pipoHandedOffAt` serialization to `getWeddingChatTimeline`, `getMultiWeddingChatsOverview`, and `getPlannerReplyTriage`.
     - Added Planner endpoints `PATCH /planner/weddings/:weddingId/pipo/config`, `PATCH /planner/weddings/:weddingId/households/:householdId/pipo-mode`, `POST /planner/weddings/:weddingId/pipo/chat` (view-only readable, write drafts edit-gated), `POST /planner/weddings/:weddingId/pipo/confirm-action` (edit-gated), plus `pipoConfig` on `/sender-status`, and read-only side-isolated `POST /host/weddings/:weddingId/pipo/chat` + `pipoConfig` on `/host/weddings/:weddingId/dashboard`.
  4. **Zone 2 Shell Enablement & Zone 3 Concierge / Chats Controls (`Header.tsx`, `page.tsx`, `PipoAIDrawer.tsx`, `WeddingSenderSetupPanel.tsx`, `WeddingSettingsSections.tsx`, `useWeddingChats.ts`, `WeddingChatsView.tsx`, `WeddingFamilyDrawer.tsx`, `weddingTopBarShared.ts`):**
     - Unhid top-bar Pipo toggle & collapsible drawer for `activeVertical === 'wedding_os'` and added an isolated `wedding_os` branch in `PipoAIDrawer.tsx` (`WEDDING_STARTER_PROMPTS`, `WEDDING_QUICK_PRESETS`, `weddingApiFetch` lazy dynamic import to `/planner/weddings/:id/pipo/chat` & `/confirm-action`, preview-confirmation flow) with zero edits to any `salon` branch.
     - Added **Pipo AI Concierge (24×7 Guest WhatsApp)** configuration panels in both `WeddingSenderSetupPanel.tsx` and `WeddingSettingsSections.tsx` (`WeddingWabaComplianceSettingsSection`), inline 1-tap `Pipo 24×7` ↔ `Human` header pill & thread-list badge in `WeddingChatsView.tsx` (matching Salon OS colors), Obsidian `Reply Handling Mode` card in `WeddingFamilyDrawer.tsx`, and live `chat.pipo_mode_changed` SSE listener in `weddingTopBarShared.ts`.
  5. **Automated Verification Suite (`kernel-os/src/wedding/scripts/testPhase83DualModePipo.ts` — Suite `23v`):**
     - Verified default disabled behavior, Jain-tone venue/time Q&A, `isPrivate` ceremony privacy & RSVP protection, `draft_assigned` vs `published` room visibility protection, off-topic decline, bounded in-chat RSVP + Jain tag updates, instant human-request handoff + 7-day permanent `'human'` silence, manual restore to `'pipo'`, Planner manual reply & CoEx echo & `STOP` handoffs, IST quiet hours gating, Planner Copilot read tools + single-use `confirmToken` (cross-wedding `403`, replay `404`), view-only Planner `403` guards, and side-isolated Host Copilot reads.
- **Verification Results:**
  - `testPhase83DualModePipo.ts` (**Suite `23v`**, `WEDDING_FORCE_MOCK_PIPO=true`) — **PASS (`exit 0`)**.
  - `stressTestWeddingBackend.ts` (**Suites `1–17.12v`**) — **PASS (`exit 0`)**.
  - `testSlice42LiveControl.ts` (**Suite `18v`**) — **PASS (`exit 0`)**.
  - `testPhase5CrewPwa.ts` (**Suite `19v`**) — **PASS (`exit 0`)**.
  - `testPhase81MetaSenderAndFlows.ts` (**Suite `21v`**) — **PASS (`exit 0`)**.
  - `testPhase82WeddingAutomate.ts` (**Suite `22v`**) — **PASS (`exit 0`)**.
  - `testMultiNumberInvitesAndCoexOnboarding.ts` & `testP2ScaleAndWeddingBridge.ts` — **PASS (`exit 0`)**.
  - `kernel-os`: `npm run type-check` & `npm run build` — **PASS (`exit 0`)**.
  - `web`: `npx tsc --noEmit` & `npm run build` — **PASS (`exit 0`)**.
  - Isolation diff check: **`0` Zone 1 files modified**; Zone 2 changes strictly additive/`wedding_os`-guarded; committed locally on `develop` (**NO `git push`**).

---

## Entry 036 — 2026-12-23 — Phase 8.4: "Know the Couple" Story Card, Indian Family Tree & Optional AI Fuzzy Contact Cleaner

- **Who:** User + AI Coding Assistant
- **What Changed (strictly Zone 3 Wedding OS — `0` Zone 1 edits, `0` Zone 2 edits):**
  1. **Embedded Couple Story & Family Tree Schema + Lifecycle Purge (`Wedding.ts`, `PendingMediaUpload.ts`, `mediaAndArchiveService.ts`):**
     - Added embedded `coupleStory` sub-document (`enabled`, `headline`, `milestones` (`ICoupleStoryMilestone`), `keyPeople` (`ICoupleStoryPerson`)) directly onto `Wedding` (`0` new MongoDB collections).
     - Added `'story'` to `PendingUploadCategory` and `issuePresignedUploadUrl`, storing photos strictly under `wedding/{agencyId}/{weddingId}/story/...`, and extended `runWeddingRetentionSweep` to purge story `photoStorageKey` assets alongside gallery expiration.
  2. **Story Photo Optimization, Strict Zero-PII & Host Side-Isolation Service & Routes (`coupleStoryService.ts`, `plannerRoutes.ts`, `hostRoutes.ts`, `guestPortalRoutes.ts`, `routes/index.ts`):**
     - Implemented `uploadAndOptimizeStoryPhoto` (`sharp` WebP resize capped at `<= 900x600` for milestones and `<= 256x256` for portraits via `storage.putBuffer`), `validateAndBuildUpdatedCoupleStory` (enforcing max `8` milestones, max `30` `keyPeople`, `ZERO_PII_VIOLATION` checks on disallowed PII fields or phone/email values, `story/` prefix validation via `assertValidWeddingStorageKey`, and `HOST_SIDE_ISOLATION_VIOLATION` `403` enforcement), and `resolveSignedCoupleStory` (`forPublicGuest` omits raw `photoStorageKey`).
     - Added Planner endpoints (`POST /planner/weddings/:weddingId/couple-story/upload`, `POST /planner/weddings/:weddingId/couple-story/upload-url`, `PATCH /planner/weddings/:weddingId/couple-story`, plus signed `coupleStory` on `/overview`) and Host endpoints (`POST /host/weddings/:weddingId/couple-story/upload`, `PATCH /host/weddings/:weddingId/couple-story` gated by `requireEdit` + `hostSideIsolation`, plus side-scoped `coupleStory` on `/dashboard`).
     - Embedded signed `coupleStory` directly into `GET /:slug/public-invite`, `GET /guest/portal/:slug/g/:accessToken`, and `GET /guest/portal/:slug/me` ONLY when `coupleStory.enabled === true` (`0` extra network calls on Guest Portal load).
  3. **Optional AI Fuzzy Contact & Excel Cleaner (`contactFuzzyCleanerService.ts`, `plannerRoutes.ts`):**
     - Implemented `previewContactFuzzyCleaning` (strictly non-mutating: Indian phone recovery, honorific/suffix-aware duplicate detection keeping distinct family members on shared phones separate, smart family grouping by shared phone or surname + city/notes, and mock/Gemini-guarded refinement returning a 30-minute wedding/user-bound `previewSessionId`) and `applyContactFuzzyCleaning` (403 scope check, applies ONLY `selectedSuggestionIds`).
     - Mounted `POST /planner/weddings/:weddingId/contacts/ai-clean-preview` and `POST /planner/weddings/:weddingId/contacts/ai-clean-apply`, preserving existing `/contacts/import/commit`, quota guards, and `/contacts/promote` flows intact.
  4. **3-Surface Couple Story UI, Safe External Album Links, AI Cleaner UI & Locale Parity (`GuestCoupleStorySheet.tsx`, `GuestHomeView.tsx`, `PublicInviteExperience.tsx`, `GuestMomentsView.tsx`, `PlannerCoupleStoryEditor.tsx`, `PlannerThemeDesignTab.tsx`, `ThemeMobilePreviewFrame.tsx`, `types.ts`, `HostCoupleStorySheet.tsx`, `HostCelebrationView.tsx`, `WeddingRetentionArchiveView.tsx`, `WeddingContactsView.tsx`, `en.json`, `hi.json`):**
     - Added editorial `"Our Story & Family"` card on Guest Home and Public Invite opening `GuestCoupleStorySheet` (`Our Story` timeline | `Meet the Families` Bride/Groom toggle) with **zero 6th dock tab**, alongside `PlannerCoupleStoryEditor` (inside Theme Studio beside `IPhone18ProFrame` live preview) and `HostCoupleStorySheet` (respecting `myAccess` view-only & `hostSideIsolation`).
     - Enforced `https://` validation, `rel="noopener noreferrer"`, and unified `"Open Google Photos / Drive Album"` copy across Guest Moments, Host Celebration, and Archive views.
     - Added opt-in **"AI Clean & Group Families"** staging trigger & Obsidian review modal inside `WeddingContactsView.tsx`, plus 32 matched English/Hindi keys (`570/570` exact locale parity).
  5. **Automated Verification Suite (`kernel-os/src/wedding/scripts/testPhase84CoupleStoryAndContactCleaner.ts` — Suite `24v`):**
     - Verifies disabled Guest Portal omission, `sharp` WebP resize dimensions & R2 `story/` key scoping, `8`/`30` caps, `ZERO_PII_VIOLATION`, cross-wedding key `403`, enabled Guest Portal embedded signed URLs (with `photoStorageKey` omitted), `view_only` coordinator `403 WEDDING_EDIT_ACCESS_REQUIRED`, `PREVIEW_TOKEN_READ_ONLY` `403`, `hostSideIsolation` `403` + preservation of opposite-side entries, AI Contact Cleaner preview non-mutation, partial suggestion apply, cross-wedding `403`, promote grouping, and `runWeddingRetentionSweep` R2 key cleanup.
- **Verification Results:**
  - `testPhase84CoupleStoryAndContactCleaner.ts` (**Suite `24v`**, `WEDDING_FORCE_MOCK_PIPO=true WEDDING_FORCE_MOCK_AI_CLEANER=true`) — **PASS (`exit 0`)**.
  - `testPhase83DualModePipo.ts` (**Suite `23v`**, `WEDDING_FORCE_MOCK_PIPO=true`) — **PASS (`exit 0`)**.
  - `testPhase82WeddingAutomate.ts` (**Suite `22v`**) — **PASS (`exit 0`)**.
  - `testPhase81MetaSenderAndFlows.ts` (**Suite `21v`**) — **PASS (`exit 0`)**.
  - `testPhase8bOcrAndHotelPack.ts` (**Suite `20v`**) — **PASS (`exit 0`)**.
  - `testPhase5CrewPwa.ts` (**Suite `19v`**) — **PASS (`exit 0`)**.
  - `testSlice42LiveControl.ts` (**Suite `18v`**) — **PASS (`exit 0`)**.
  - `stressTestWeddingBackend.ts` (**Suites `1–17.12v`**) — **PASS (`exit 0`, zero failures)**.
  - `testP2ScaleAndWeddingBridge.ts` — **PASS (`exit 0`)**.
  - `kernel-os`: `npm run type-check` (`tsc --noEmit`) & `npm run build` (`tsc`) — **PASS (`exit 0`)**.
  - `web`: `en.json`/`hi.json` key parity (`570/570`), `npx tsc --noEmit`, & `npm run build` (`next build`) — **PASS (`exit 0`)**.
  - Isolation check: **`0` Zone 1 or Zone 2 files modified**; committed locally on `develop` (**NO `git push`**).

---

## Entry 037 — 2026-12-23 — Phase 8.5: Live Cashfree Checkout (`v2026-01-01`), INR Credits/Add-Ons & GST Tax Invoice PDF

- **Who:** User + AI Coding Assistant
- **What Changed (strictly Zone 3 Wedding OS + strictly additive Zone 2 webhook/cron plumbing in `server.ts` & `platformStatusMiddleware.ts` — `0` Zone 1 edits):**
  1. **Zone 2 Webhook Plumbing & Zone 3 Billing Schema Extensions (`server.ts`, `platformStatusMiddleware.ts`, `Agency.ts`, `Wedding.ts`, `entitlementService.ts`, `weddingAuth.ts`, `WeddingPaymentOrder.ts`, `WeddingBillingLedger.ts`, `models/index.ts`):**
     - Preserved unparsed `req.rawBody` Buffer on `POST /api/wedding/webhooks/cashfree` inside `server.ts`, exempted it from `globalLimiter`, `tenantApiLimiter`, and `platformStatusMiddleware` (`EXEMPT_PREFIXES`), and scheduled `reconcileExpiredWeddingPaymentOrders()` inside the background 60s Wedding cron interval.
     - Added `billingStateCode`, `billingStateName`, and `billingAddress` onto `WeddingAgency`; added `wabaAddonUnlocked` and `guestCapBoost` onto `Wedding`; updated `assertWithinGuestQuota` to include `guestCapBoost`; and exempted `/billing/` routes in `requireActiveWeddingBilling`.
     - Created isolated Wedding DB models `WeddingPaymentOrder` (`getNextWeddingInvoiceNumber` atomic sequence `THW-YYYY-00001`) and `WeddingBillingLedger` (unique `{ orderId, entryType }` deduplication).
  2. **Authoritative INR SKU Catalog, 18% GST Engine, Cashfree `v2026-01-01` Adapter & GST Tax Invoice PDF (`weddingBillingCatalog.ts`, `gstCalculator.ts`, `CashfreeWeddingAdapter.ts`, `gstInvoicePdfService.ts`):**
     - Built server-side `WEDDING_BILLING_CATALOG` (`free_sandbox` ₹0, `single_wedding` ₹9,999, `season_5_pack` ₹39,999, `agency_pro_15` ₹99,999, tiered `custom_credits` 1–100 @ ₹9,999 / ₹7,999 / ₹6,666, per-wedding `addon_dedicated_waba` ₹2,999, and `addon_guest_boost_500` ₹2,499) ignoring all client-submitted amounts.
     - Implemented integer-paise GST splitting (`calculateWeddingGstPaise`) against Seller Maharashtra (`27`, SAC `998314`, Tharo Technologies LLP): **CGST 9% + SGST 9%** intra-state vs **IGST 18%** inter-state, plus Indian Rupee words conversion (`paiseToIndianWords`).
     - Implemented `CashfreeWeddingAdapter` (`x-api-version: 2026-01-01`, `x-idempotency-key`, `x-request-id`, ISO 8601 `order_expiry_time` +30m, timing-safe raw-body `Base64(HMAC-SHA256(timestamp + rawBody, secret))` verification, and deterministic `MockCashfreeWeddingAdapter` for `CASHFREE_ENV=MOCK`).
     - Built A4 minimal Tax Invoice PDF generator using `pdf-lib` storing documents in Private R2 under `wedding/{agencyId}/invoices/{invoiceNumber}.pdf`.
  3. **Atomic Fulfillment, Refund Reversal, Expiry Sweep & Planner Billing APIs (`weddingBillingService.ts`, `webhookRoutes.ts`, `plannerRoutes.ts`):**
     - Mounted `GET /planner/billing/catalog`, `POST /planner/billing/checkout` (Super Admin RBAC), `GET /planner/billing/orders/:orderId/verify`, `GET /planner/billing/invoices/:orderId/pdf`, and `POST /webhooks/cashfree`, and locked down legacy direct `POST /planner/agency/plan` in `NODE_ENV === 'production'` (`403 PROD_PAYMENT_VERIFICATION_REQUIRED`).
     - Implemented atomic idempotent `fulfillWeddingPaymentOrderAtomic` (zero double-crediting across duplicate webhooks or `/verify`), `processWeddingOrderRefundAtomic` (safe credit & add-on reversal with negative `REFUND_REVERSAL` ledger entries), and `reconcileExpiredWeddingPaymentOrders` hooked into `POST /cron/tick`.
  4. **Live Cashfree Billing UI (`WeddingBillingCheckoutPanel.tsx`, `WeddingSettingsSections.tsx`, `WeddingPortfolioView.tsx`):**
     - Replaced the Billing `<WeddingComingSoonBadge />` placeholder in Wedding Settings and wired `WeddingPortfolioView`'s `Plan & Credits` drawer to shared `WeddingBillingCheckoutPanel` (INR plan cards, Custom Credits stepper, per-wedding `<SalonSelect>` add-ons, live GST breakdown box, Cashfree SDK v3 modal & `?wedding_order_id=` return-URL reconciliation, responsive mobile card stack / desktop table, and 1-click **Download GST Invoice PDF**), plus added GST Billing State & Address inputs inside Agency Identity Settings.
  5. **Automated Verification Suite (`kernel-os/src/wedding/scripts/testPhase85CashfreeBilling.ts` — Suite `25v`):**
     - Verifies server-side pricing tamper rejection, intra-state CGST/SGST vs inter-state IGST integer-paise math, tiered custom credit pricing, Super Admin checkout RBAC, raw-body HMAC-SHA256 webhook verification, idempotent duplicate `PAYMENT_SUCCESS_WEBHOOK` handling, `PAYMENT_FAILED_WEBHOOK` isolation, per-wedding WABA & `+500` guest quota unlocks, `/verify` reconciliation, stale `PENDING -> EXPIRED` cron sweep, `REFUND_STATUS_WEBHOOK` credit & add-on reversal, cross-agency `403` isolation, `%PDF-` invoice download, and `NODE_ENV=production` block on `/planner/agency/plan`.
- **Verification Results:**
  - `testPhase85CashfreeBilling.ts` (**Suite `25v`**) — **PASS (`exit 0`)**.
  - `testPhase84CoupleStoryAndContactCleaner.ts` (**Suite `24v`**, `WEDDING_FORCE_MOCK_PIPO=true WEDDING_FORCE_MOCK_AI_CLEANER=true`) — **PASS (`exit 0`)**.
  - `testPhase83DualModePipo.ts` (**Suite `23v`**, `WEDDING_FORCE_MOCK_PIPO=true`) — **PASS (`exit 0`)**.
  - `testPhase82WeddingAutomate.ts` (**Suite `22v`**) — **PASS (`exit 0`)**.
  - `testPhase81MetaSenderAndFlows.ts` (**Suite `21v`**) — **PASS (`exit 0`)**.
  - `testPhase8bOcrAndHotelPack.ts` (**Suite `20v`**) — **PASS (`exit 0`)**.
  - `testPhase5CrewPwa.ts` (**Suite `19v`**) — **PASS (`exit 0`)**.
  - `testSlice42LiveControl.ts` (**Suite `18v`**) — **PASS (`exit 0`)**.
  - `stressTestWeddingBackend.ts` (**Suites `1–17.12v`**) — **PASS (`exit 0`, zero failures)**.
  - `testP2ScaleAndWeddingBridge.ts` — **PASS (`exit 0`)**.
  - `kernel-os`: `npm run type-check` (`tsc --noEmit`) & `npm run build` (`tsc`) — **PASS (`exit 0`)**.
  - `web`: `npx tsc --noEmit` & `npm run build` (`next build`) — **PASS (`exit 0`)**.
  - Isolation check: **`0` Zone 1 files modified**; Zone 2 edits strictly additive Wedding webhook/cron hooks in `server.ts` & `platformStatusMiddleware.ts`; committed locally on `develop` (**NO `git push`**).

---

## Entry 038 — 2026-12-23 — Phase 8.2B: n8n-Style Visual `Automate` Workflow Canvas (`1:1` Salon OS UI/UX + Wedding DAG Engine)

- **Who:** User + AI Coding Assistant
- **What Changed (100% Zone 3 Wedding OS Sandbox — `0` Zone 1 or Zone 2 files modified):**
  1. **Isolated Wedding Workflow & Run Execution Models (`WeddingWorkflow.ts`, `WeddingWorkflowRun.ts`, `models/index.ts`):**
     - Added `weddingWorkflows` schema scoped strictly by `{ agencyId, weddingId }` with compound indexes `{ agencyId: 1, weddingId: 1, status: 1 }` and `{ agencyId: 1, weddingId: 1, updatedAt: -1 }`, explicit `Position`/`Viewport`/`Stats` subschemas, `<= 40` node cap, and 16-type Indian Wedding node enum.
     - Added `weddingWorkflowRuns` schema persisting ordered per-node trace telemetry (`nodeTraces[]`), `{ workflowId: 1, runKey: 1 }` sparse unique idempotency index, and 90-day TTL on `startedAt`.
  2. **16 Wedding-Native Nodes & 8 Cloneable Starter DAGs (`weddingWorkflowCatalog.ts`):**
     - Defined 8 Wedding Triggers (`trigger_rsvp_updated`, `trigger_ceremony_offset`, `trigger_missing_travel_or_id`, `trigger_room_revealed`, `trigger_ocr_extracted`, `trigger_inbound_whatsapp`, `trigger_daily_or_vendor_schedule`, `trigger_post_wedding`), 3 Logic nodes (`logic_if_branch`, `logic_wait_delay`, `logic_audience_filter`), and 5 Action nodes (`action_send_whatsapp_template`, `action_update_household_tag`, `action_set_pipo_mode`, `action_notify_planner_or_crew`, `action_http_webhook`).
     - Authored 8 cloneable Starter Flow graphs (`starter_rsvp_gentle_chaser`, `starter_ceremony_briefing`, `starter_outstation_travel_ocr`, `starter_masked_id_reminder`, `starter_room_reveal_alert`, `starter_daily_host_digest`, `starter_vendor_snapshots`, `starter_post_wedding_album`) via `cloneStarterWorkflowGraph`.
  3. **DAG Validator, Execution Engine & Runtime Privacy/Safety Guards (`weddingWorkflowService.ts`, `plannerRoutes.ts`, `webhookRoutes.ts`):**
     - Implemented `validateWeddingWorkflowGraph` checking exact 1 Trigger node (`TRIGGER_REQUIRED` / `MULTIPLE_TRIGGERS_NOT_ALLOWED`), `<= 40` nodes (`WORKFLOW_NODE_LIMIT_EXCEEDED`), 3-color DFS cycle detection (`WORKFLOW_CYCLE_DETECTED`), disconnected orphan warnings (`ORPHAN_NODE_DISCONNECTED`), cross-wedding ceremony scoping (`INVALID_CEREMONY_SCOPE`), and `isSafeOutboundWebhookUrl` SSRF rejection (`UNSAFE_WEBHOOK_URL`).
     - Implemented `executeWeddingWorkflow` (`dry_run` + `live` modes) supporting `True`/`False` conditional branching, permanent `Human` Pipo handoff (`handOffHouseholdToHuman`), Household tag/note updates, venue-timezone Quiet Hours hold (`isWithinQuietHours`), `whatsappOptOut` skipping, room visibility shielding (`room_visibility_off`), private ceremony gating & location masking (`uninvited_ceremony`), `hostSideIsolation` & zero-delta digest skip (`zero_delta`), offboarded sender protection (`sender_offboarded`), blank album URL block (`missing_album_url`), and per-window `MessageJob` idempotency (`already_sent`).
     - Mounted CRUD, `/workflows/events`, `/workflows/:workflowId/events`, `/validate`, and `/test-run` routes inside `plannerRoutes.ts` behind centralized per-wedding RBAC (`403 WEDDING_EDIT_ACCESS_REQUIRED` for view-only planners), and hooked `runWeddingWorkflowScheduledSweep` (`workflowStats`) into `POST /api/wedding/cron/tick`.
  4. **1:1 Salon OS Visual Studio & Responsive Mobile Flow (`WeddingAutomateCanvas.module.css`, `weddingWorkflowTypes.ts`, `WeddingWorkflowCanvas2D.tsx`, `WeddingMobileVerticalFlow.tsx`, `WeddingWorkflowNodeInspector.tsx`, `WeddingWorkflowLibraryDrawer.tsx`, `WeddingWorkflowEventsDrawer.tsx`, `WeddingAutomateCanvasView.tsx`, `WeddingTopBarViews.tsx`):**
     - Replicated Salon OS's exact dot-grid `#f5f6f8` / `#121216` canvas, Liquid Glass floating toolbar pill (`Library`, `Starter Flows`, workflow selector, Undo/Redo, Live/Draft switch, `Validate`, `Test Run`, `Save`, `Events`), zoom/fit/minimap HUD, bezier edges with `True`/`False` branch labels, and mobile vertical linear step builder (`>= 44×44px` touch targets, `text-base md:text-xs` inputs).
     - Mounted untouched Phase 8.2 `<WeddingAutomateView />` cleanly as the **`Quick Rules`** tab inside `WeddingWorkflowLibraryDrawer` (`My Workflows | Starter Flows | Quick Rules`) and wired `WeddingAutomationsView` in `WeddingTopBarViews.tsx` to `<WeddingAutomateCanvasView />`.
  5. **Automated Verification Suite (`kernel-os/src/wedding/scripts/testPhase82bWeddingAutomateCanvas.ts` — Suite `26v`):**
     - Verifies all 8 starter clones, cycle/trigger-count/node-cap/cross-wedding-ceremony/SSRF validator rejections, orphan warnings, `True`/`False` DAG execution & permanent Pipo `human` mode, `opted_out`, `quiet_hours`, `room_visibility_off`, `uninvited_ceremony` + private venue masking, `hostSideIsolation` + `zero_delta`, `sender_offboarded`, `missing_album_url`, `already_sent` idempotency, non-mutating `dry_run`, paginated `/events`, cross-agency `404` & view-only `403`, and `POST /cron/tick` `workflowStats`.
- **Verification Results:**
  - `testPhase82bWeddingAutomateCanvas.ts` (**Suite `26v`**, `WEDDING_FORCE_MOCK_MESSAGING=true`) — **PASS (`exit 0`)**.
  - `testPhase85CashfreeBilling.ts` (**Suite `25v`**) — **PASS (`exit 0`)**.
  - `testPhase84CoupleStoryAndContactCleaner.ts` (**Suite `24v`**) — **PASS (`exit 0`)**.
  - `testPhase83DualModePipo.ts` (**Suite `23v`**) — **PASS (`exit 0`)**.
  - `testPhase82WeddingAutomate.ts` (**Suite `22v`**) — **PASS (`exit 0`)**.
  - `testPhase81MetaSenderAndFlows.ts` (**Suite `21v`**) — **PASS (`exit 0`)**.
  - `testPhase8bOcrAndHotelPack.ts` (**Suite `20v`**) — **PASS (`exit 0`)**.
  - `testPhase5CrewPwa.ts` (**Suite `19v`**) — **PASS (`exit 0`)**.
  - `testSlice42LiveControl.ts` (**Suite `18v`**) — **PASS (`exit 0`)**.
  - `stressTestWeddingBackend.ts` (**Suites `1–17.12v`**) — **PASS (`exit 0`, zero failures)**.
  - `testMultiNumberInvitesAndCoexOnboarding.ts` & `testP2ScaleAndWeddingBridge.ts` — **PASS (`exit 0`)**.
  - `kernel-os`: `npm run type-check` (`tsc --noEmit`) & `npm run build` (`tsc`) — **PASS (`exit 0`)**.
  - `web`: `npx tsc --noEmit` & `npm run build` (`next build`) — **PASS (`exit 0`)**.
  - Isolation check: **`0` Zone 1 or Zone 2 files modified**; committed locally on `develop` (**NO `git push`**).

---

## Release Rollup (`origin/develop` → `develop` Push Batch)

- **Commits Included:**
  1. `e48bf9c` — Core & Salon OS Meta 2026 Graph API (`v24.0`), CoEx resilience (`ACCOUNT_OFFBOARDED` / `ACCOUNT_RECONNECTED`), symmetric cross-vertical `phoneNumberId` collision guard, personal chat filter, and inline Pipo toggle.
  2. `7e0a952` — **Phase 8.1:** Meta 2026 3-tier WhatsApp sender, Embedded Signup v5, CoEx resilience (`<= 15 mps`), and role dispatch polish (Suite `21v`).
  3. `0af9162` — **Phase 8.2:** Wedding `Automate` section with 1:1 Salon OS UI/UX parity, 8 Quick Rules, Quiet Hours, and privacy guards (Suite `22v`).
  4. `733e5ed` — **Phase 8.3:** Dual-Mode Pipo AI (manual `Pipo 24×7` ↔ `Human` handoff, Planner Copilot, and Guest Concierge) (Suite `23v`).
  5. `adbe966` — **Phase 8.4:** "Know the Couple" story card, Indian Family Tree, and optional AI Fuzzy Contact Cleaner (Suite `24v`).
  6. `92a105a` — **Phase 8.5:** Live Cashfree Checkout (`v2026-01-01`), INR credits/add-ons, 18% GST engine, and GST Tax Invoice PDF (Suite `25v`).
  7. `482d279` — **Phase 8.2B:** n8n-style visual `Automate` workflow canvas (`1:1` Salon OS UI/UX), 16 Wedding-native nodes, 8 Starter Flows, and Wedding DAG engine (Suite `26v`).

---

## Entry 039 — 2026-12-23 — Surgical Fix: `Automate` Canvas Node Connection Wiring, 2-Tap Connect & Mobile Canvas Switch (`a0c17c3`, `f65c781`)

- **Who:** User + AI Coding Assistant
- **What Changed (100% Zone 3 Wedding OS UI Sandbox — `0` Zone 1, Zone 2, or `kernel-os` edits):**
  1. **Canvas Port Hitboxes, Drag-to-Connect & 2-Tap Connect (`WeddingWorkflowCanvas2D.tsx`):**
     - Upgraded input ports from static `<div>` markers to interactive `<button data-input-port-node-id={node.id}>` elements with `z-20`, `pointer-events-auto`, `touch-none`, and generous `after:-inset-3` hit halos, and constrained multi-branch (`True` / `False`) output ports strictly to row height (`after:-inset-x-3 after:-inset-y-1.5`) so sibling ports never overlap vertically.
     - Stabilized `window` `pointermove` / `pointerup` / `pointercancel` handlers using `latestRef` so listeners mount once (`[]`) and never tear down mid-drag during parent React re-renders.
     - Added `document.elementFromPoint(clientX, clientY)` port/node drop resolution with dynamic card-height bounding fallback, debounced `onClick` support (`lastPortPointerRef`) alongside pointer drag, `pendingConnect` **2-Tap Connect Mode** (tap output port → tap target node or input port, with `Escape`/background cancel), and clean unlabeled `'default'` edges (no spurious `'Next'` pill).
  2. **Mobile `390px` `Steps | Canvas` Switch & Existing-Step Linking (`WeddingAutomateCanvasView.tsx`, `WeddingMobileVerticalFlow.tsx`):**
     - Exposed explicit non-compact `Steps | Canvas` toggle on `< md` (`md:hidden`) triggering `fitViewNonce` on switch to `Canvas` so `WeddingWorkflowCanvas2D` centers cleanly inside `0..390px` with visible ports and working 2-tap connect.
     - Added `onConnectExistingStep` + **"Connect to Existing Step"** picker inside `WeddingMobileVerticalFlow.tsx` and centralized `handleConnectEdge` validation (self-loop, incoming trigger wire, duplicate edge, and DAG cycle rejection with user-visible toast feedback).
- **Verification Results:**
  - Live headless **Google Chrome `159.0.8154.113`** CDP test against built `next start`: confirmed Drag-to-Connect (`Trigger → If`), 2-Tap Connect (`If True → Action 1`), Drag-to-Connect (`If False → Action 2`), Undo/Redo (`2 → 3`), `PATCH` edge payload preservation, Test Run completion, and `390×844` mobile `Canvas` toggle + 2-tap connect (`0 → 1` edges, zero horizontal overflow).
  - `web`: `npx tsc --noEmit && npm run build` — **PASS (`exit 0`)**.
  - Isolation check: **`0` Zone 1, Zone 2, or `kernel-os` files modified**.

---

## Entry 040 — 2026-12-22 — WhatsApp OCR → Chats Plumbing Polish (24h Window, Auto-Reply Log & Status Badges)

- **Who:** User + AI Coding Assistant
- **What Changed (6 code/test files + `WEDDING_CHANGELOG.md` — strictly Zone 3, `0` Zone 1 edits, `0` Zone 2 edits):**
  1. **Image/Document Unread & 24h Window (`kernel-os/src/wedding/services/inboundReplyService.ts`):** Updated `image` and `document` inbound replies to set `hasUnreviewedReply: true` and refresh `Household.lastInboundAt` (while keeping `replyChannels`/`latestReplyType` strictly `'audio' | 'text'`) so document-only WhatsApp messages bubble to the top as unread and keep the 24-hour Meta service window open; logged async OCR warnings cleanly without PII.
  2. **24h OCR Auto-Reply Logging & Live SSE Sync (`kernel-os/src/wedding/services/weddingOcrService.ts`, `messagingOrchestrator.ts`):** Added `sendAndRecordOcr24hReply` so both `travel_ticket` and `id_doc` free 24-hour confirmations persist in `MessageJob` (`idempotencyKey: ocr_reply:<replyId>`, `templateCategory: 'service_24h'`, `pricingCategory: 'SERVICE'`, duplicate-`11000` safe) and emit `chat.message_updated` SSE events on both OCR completion (`travel_ticket`, `id_doc`, `other`) and auto-reply; included `ocrSummary` in `getMultiWeddingChatsOverview`.
  3. **Wedding Chats OCR Summary Badges (`web/src/components/weds/chats/useWeddingChats.ts`, `WeddingChatsView.tsx`):** Extended `replyType` with `'image' | 'document'`, mapped `ocrSummary` and document thread snippets (`summaryText || textBody`), and rendered calm status pills under inbound bubbles (`Auto-Filled` / `Masked ID Saved`, `Needs Review`, `Scan Failed — Enter Manually`) while keeping audio zero-download bubbles untouched.
  4. **Regression Assertions (`kernel-os/src/wedding/scripts/testPhase8bOcrAndHotelPack.ts`):** Verified `hasUnreviewedReply === true`, `lastInboundAt` refresh, `MessageJob` `ocr_reply:<replyId>` persistence for both ticket & ID auto-replies, and `GET /chats/timeline` exposure of both the auto-reply bubble and `InboundReply.ocrSummary`.

---

## Entry 041 — 2026-12-22 — Planner Households Upload OCR Auto-Fill & Server-Side ID Masking

- **Who:** User + AI Coding Assistant
- **What Changed (4 code/test files + `WEDDING_CHANGELOG.md` — strictly Zone 3, `0` Zone 1 edits, `0` Zone 2 edits):**
  1. **Planner Upload OCR & In-Memory ID Masking (`kernel-os/src/wedding/services/weddingOcrService.ts`, `plannerRoutes.ts`):**
     - Added `runPlannerTicketAttachmentOcr` wired into `POST /planner/weddings/:weddingId/households/:householdId/tickets` (when `aiOcrEnabled !== false`) so Planner-uploaded ticket PDFs/images auto-apply travel legs (`>= 0.90`) or stage into `Needs Review` (`< 0.90`) with `Undo Auto-Fill` support.
     - Added `runPlannerMemberIdMaskAndOcr` wired into `POST /planner/weddings/:weddingId/households/:householdId/members/:memberId/id-proof` so Planner-uploaded Guest ID Proofs are masked in memory with solid black redaction boxes, saved to a new masked R2 key, have their temporary raw R2 object immediately deleted, and persist `idMaskedOnServer: true` + `idMaskedLast4` + `idHolderName`.
  2. **Planner Households Inspector Feedback (`web/src/components/weds/planner/PlannerHouseholdsTab.tsx`):** Updated upload status banners to display whether the uploaded ticket was **auto-filled** or **queued in Needs Review**, and confirm **Masked & saved Guest ID Proof (`XXXX-...`)**.
  3. **Suite `20v` Regression (`kernel-os/src/wedding/scripts/testPhase8bOcrAndHotelPack.ts`):** Added check 7 verifying Planner ticket upload auto-fill and Planner ID upload server-side masking + temporary raw key deletion.

---

## Entry 042 — 2026-12-23 — Smart Multi-Document OCR (`gemini-3.1-flash-lite`), `bus` Mode, Multi-Page Family ID Split & Households Batch Upload

- **Who:** User + AI Coding Assistant
- **What Changed (13 code/test files + `WEDDING_CHANGELOG.md` — strictly Zone 3, `0` Zone 1 edits, `0` Zone 2 edits):**
  1. **Native `bus` Travel Mode & Destination Field (`Household.ts`, `TravelBatch.ts`, `pickupClusterService.ts`, `householdImportExportService.ts`):**
     - Extended `ITravelLeg.mode` and `TravelBatch.mode` from `'flight' | 'train' | 'road'` to `'flight' | 'train' | 'bus' | 'road'` (keeping intercity Bus/Volvo ticket arrivals separate from self-drive `Car / Road` for Bus Stand pickup clustering) and added optional `destinationCity` on `ITravelLeg`.
  2. **Multi-Document Gemini 3.1 Flash-Lite Schema & Prompt (`WeddingOcrAdapter.ts`):**
     - Upgraded `WeddingOcrResultSchema` and `GEMINI_OCR_RESPONSE_SCHEMA` to support `documentClass: 'travel_ticket' | 'id_doc' | 'mixed' | 'other'` plus `tickets[]` (round-trip Arrival + optional Departure, multi-flight/train/bus PDFs, `isFinalLegToDestination`) and `idProofs[]` (multi-page combined family ID PDFs with 1-based `pageIndex`).
     - Bumped `maxOutputTokens` from `1024` → `2048` on `gemini-3.1-flash-lite`, added strict prompt instructions for connecting legs (final arriving leg reaching Venue City; first departing leg leaving Venue City), added `normalizeRawGeminiOcrPayload` (`0–1000` bbox rescaling, `0–100` confidence normalization, `null` stripping, 4-char `last4Digits` guard), and expanded `MockWeddingOcrAdapter` with UTF-16BE PDF title decoding + deterministic `ROUNDTRIP`, `BUS`, `CONNECTING`, and `MULTI_ID` fixtures.
  3. **Multi-Ticket Partial Match, Duplicate Upsert, Multi-Page ID Splitter & Batch Upload Endpoint (`weddingOcrService.ts`, `plannerRoutes.ts`):**
     - Added `applyOrStageMultiTicketOcrOnHousehold` with partial-match support (auto-applies matched family members at `>= 0.90` confidence while queuing ONLY unmatched passenger names in `Needs Review`) and duplicate-leg protection (`upsertTravelLegOnMember` updates matching travel legs in place within a 15-min window instead of duplicating).
     - Added `splitAndMaskIdProofsInMemory` using `pdf-lib` to split multi-page combined family ID PDFs in memory into individual single-page masked PDFs (metadata scrubbed, solid black redaction boxes burned, raw buffer zeroed in `finally`).
     - Added `GET /api/wedding/planner/weddings/:weddingId/ocr-status` (`gemini` vs `mock`, model name, never exposes API key) and `POST /api/wedding/planner/weddings/:weddingId/households/:householdId/ocr-upload` (`multer` `memoryStorage`, up to 10 mixed PDFs/images, `<= 10 MB` each, `403 AUDIO_DOWNLOAD_FORBIDDEN` for audio files).
  4. **Households View/Edit Discipline, Multi-Leg Member Cards & Portal Parity (`PlannerHouseholdsTab.tsx`, `WeddingOcrReviewPanel.tsx`, `GuestMyInfoSheet.tsx`, `en.json`, `hi.json`):**
     - Preserved strict **View vs. Edit** discipline in Households Inspector: **View mode** now renders each member's **Masked ID badge (`Masked ID · XXXX-4829` or `ID Pending`)** and **ALL travel legs** (both **Arrival** and optional **Departure** with mode chip `Flight` / `Train` / `Bus` / `Car / Road`, carrier, and venue-local time); **Edit mode** houses the new **Smart Document Upload & Scan** multi-file uploader (`1–10` PDFs/images) with live engine status badge and inline per-file scan summary using `weddingApiFetch` for full auth header parity.
     - Updated `WeddingOcrReviewPanel.tsx` to highlight `unmatchedNames` on partial-match items and support `Bus` alongside `Flight`, `Train`, and `Car / Road`.
     - Updated `GuestMyInfoSheet.tsx` and `en.json` / `hi.json` (`572` keys, 1:1 parity) to support `Bus` + `Car / Road` and pre-fill both Arrival & Optional Departure from round-trip OCR previews.
- **Verification Results (Observed 2026-12-23):**
  - `kernel-os`: `npx tsc --noEmit`, `npm run build`, Suite `20v` (`testPhase8bOcrAndHotelPack.ts`, 8/8 checks), Suite `18v` (`testSlice42LiveControl.ts`), Suite `19v` (`testPhase5CrewPwa.ts`), Suites `1–17.12v` (`stressTestWeddingBackend.ts`), and `testP2ScaleAndWeddingBridge.ts` — **ALL PASSED (`exit 0`)**.
  - `web`: `npx next typegen`, `npx tsc --noEmit`, and `en.json`/`hi.json` 572-key 1:1 parity — **PASSED (`exit 0`)** (`next build` skipped while `next dev` daemon holds port `3000`).
  - Isolation check: **`0` Zone 1 or Zone 2 edits**; committed locally on `develop` (**NO `git push`**).

---

## Entry 043 — 2026-12-23 — Guest ID Proof Name/DOB/Age/Gender/PAN Extraction & Configurable `maskSensitiveIds` Setup Toggle

- **Who:** User + AI Coding Assistant
- **What Changed (13 code/test files + `WEDDING_CHANGELOG.md` — strictly Zone 3, `0` Zone 1 edits, `0` Zone 2 edits):**
  1. **Schema & Privacy Toggle (`Wedding.ts`, `Household.ts`):**
     - Added `maskSensitiveIds?: boolean` (default `true`) on `WeddingSchema` so Planners can choose per wedding between strict server-side masking (`XXXX-4829` + solid black redaction boxes) and unmasked hotel-ready ID extraction (`Mask Aadhaar Numbers & Photos` switch in Setup → Details & Privacy).
     - Extended `IdDocumentType` with `'pan'` (PAN Card), added `MemberGender` (`'male' | 'female' | 'other'`), and added `dateOfBirth`, `gender`, `idDateOfBirth`, and `idNumberEncrypted` (AES-256-GCM at rest, strictly gated to `maskSensitiveIds === false`) across `IHouseholdMember` and `IOcrReviewItem.extractedId`.
  2. **Gemini 3.1 Flash-Lite ID Extraction & Mock Fixtures (`WeddingOcrAdapter.ts`):**
     - Extended `OcrIdProofExtractSchema`, `GEMINI_ID_PROOF_SCHEMA`, and prompt rules to always extract `holderName`, `dateOfBirth` (normalized to `YYYY-MM-DD`), `age` (auto-calculated from DOB when printed age is absent), `gender` (`male` | `female` | `other`), and `idType: 'pan'` (10-char PAN like `ABCDE1234F`), plus `idNumber` only when `extractFullIdNumber === true`.
  3. **In-Memory Encryption, Selective Masking & Cleanup (`weddingOcrService.ts`, `plannerRoutes.ts`, `guestPortalRoutes.ts`, `mediaAndArchiveService.ts`, `routes/index.ts`):**
     - Updated `maskGovernmentIdBufferInMemory` and `splitAndMaskIdProofsInMemory` to accept `skipMasking?: boolean` (scrubbing EXIF/PDF metadata cleanly while omitting black redaction bars when `maskSensitiveIds === false`), zeroing `rawBuffer` in `finally`.
     - Added `hydrateHouseholdIdFieldsForPlanner` and `hydrateOcrReviewItemForPlanner` to strip `idNumberEncrypted` from API JSON and decrypt `idNumber` exclusively for authorized Planner views (`households`, `ocr-review-queue`, `/ocr-upload`, `/members/:id/id-proof`, `confirm`), `Hotel_CheckIn_Manifest.csv` inside `hotel-id-zip`, and `GET /:slug/hotel-desk`. Guest Portal (`sanitizeMemberForGuest`) always drops `idNumberEncrypted`.
     - Extended automated retention and single-member ID purge (`mediaAndArchiveService.ts`) to clear `idDateOfBirth` and `idNumberEncrypted`.
  4. **Frontend UI Parity (`WeddingInviteConfigPanel.tsx`, `WeddingOcrReviewPanel.tsx`, `PlannerHouseholdsTab.tsx`, `hotel/page.tsx`):**
     - Added **`Mask Aadhaar Numbers & Photos`** toggle (`maskSensitiveIds`) under Wedding Setup → Details & Privacy.
     - Added **PAN Card** (`pan`), **Date of Birth**, **Age**, **Gender**, and **ID Number** fields inside `WeddingOcrReviewPanel.tsx`, `Age / Gender / DOB` badges + doc-type ID readout inside `PlannerHouseholdsTab.tsx` View mode, and `Age / Gender` + unmasked ID number (when toggle is off) on `hotel/page.tsx`.
- **Verification Results (Observed 2026-12-23):**
  - `kernel-os`: `npx tsc --noEmit`, `npm run build`, Suite `20v` (`testPhase8bOcrAndHotelPack.ts`, 9/9 checks incl. Test 9 DOB/Age/Gender/PAN + `maskSensitiveIds` toggle ON/OFF verification), Suites `1–17.12v` (`stressTestWeddingBackend.ts`), and `testP2ScaleAndWeddingBridge.ts` — **ALL PASSED (`exit 0`)**.
  - `web`: `npx next typegen` & `npx tsc --noEmit` — **PASSED (`exit 0`)** (`next build` skipped while `next dev` daemon holds port `3000`).
  - Isolation check: **`0` Zone 1 or Zone 2 edits**; committed locally on `develop` (**NO `git push`**).

---

## Entry 044 — 2026-12-25 — Isolated Wedding App Shell Extraction (`web/src/components/weds/shell/`), Multi-OS Zone Lock & Workspace Reload Loop Fix

- **Who:** Ronak Rathod + AI Coding Assistant
- **What Changed (Commits `64b6b6a` & `f7c48d1`, rebased onto `a83eb95` / `v3.14.9-dev`):**
  1. **Multi-OS Hard Zone Lock (`64b6b6a`):**
     - Installed `os-zones.json`, `scripts/verify-zone.mjs`, `scripts/os-lock.mjs`, `.githooks/pre-commit`, `.githooks/pre-push`, `.github/workflows/zone-guard.yml`, `.github/CODEOWNERS`, root `package.json` (`verify:zone`, `os:lock`, `os:unlock`, `os:status`), and upgraded `.agents/rules/00-ai-execution-guardrails.md` with `trigger: always_on` + the **"Read & Fork, Never Refactor"** mandate.
  2. **14 Isolated Wedding Shell Files (`web/src/components/weds/shell/`):**
     - Extracted `WeddingAppShell.tsx`, `WeddingHeader.tsx`, `WeddingNavRail.tsx`, `WeddingUtilityRail.tsx`, `WeddingMobileDock.tsx`, `WeddingProfileSettingsModal.tsx`, `WeddingCommandSearchModal.tsx`, `WeddingPipoDrawer.tsx`, `WeddingNextStepPopup.tsx`, `WeddingWidgetGrid.tsx`, `WeddingEditWidgetsModal.tsx`, `useWeddingWidgets.ts`, `useWeddingNotifications.ts`, and `useWeddingSuggestions.ts`.
     - Replaced JSX-in-`.ts` `switch` inside `useWeddingWidgets.ts` (`renderWeddingWidgetIcon`) with `WEDDING_WIDGET_ICON_MAP` + `React.createElement(Icon, { className })`.
     - Ported `a83eb95` (`v3.14.9-dev`) `MOBILE_WA_SWIPE_ORDER` broadcast swipe guard (`!activeWeddingSlug` check) into `WeddingAppShell.tsx`.
  3. **Wedding Planner Integration & Auto-Reload Loop Fix (`WeddingPlannerHubView.tsx`, `WeddingTopBarViews.tsx`):**
     - Imported `@/styles/tharo-platform.css` directly inside `WeddingPlannerHubView.tsx` (removed from root `web/src/app/layout.tsx`).
     - Swapped `DashboardWidgetGrid` for `WeddingWidgetGrid` (dispatching `tharo:open-edit-widgets` for `Edit Widgets`).
     - Stabilized `controlledWeddingSlug` and `onWeddingSlugChange` via refs in `loadPortfolio` (dependency narrowed to `[initialSlug]`) to fix the workspace auto-reload loop.
     - Switched `WeddingSuggestionsView` fallback engine in `WeddingTopBarViews.tsx` to `useWeddingSuggestions`.
  4. **Zero-Bleed Shell Split (`web/src/app/page.tsx` & `os-zones.json`):**
     - Slimmed `web/src/app/page.tsx` to a thin vertical dispatcher mounting `<WeddingAppShell />` vs frozen `<SalonAppShell />` inside `<BranchProvider>`, removing all Wedding imports/branches from Salon's shell while preserving `974406a`, `a83eb95`, `3cabdcd`, and `6e7e22ca`.
     - Registered `web/src/components/weds/shell/**` under `zones.wedding` and `web/src/components/layout/SalonAppShell.tsx` under `zones.salon_shell` in `os-zones.json`.
- **Verification Results (Observed 2026-12-25):**
  - Pre-rebase (`db30344`): `cd web && npm ci --no-audit --no-fund && npx next typegen && npx tsc --noEmit && npm run build` — **PASSED (`exit 0`, 0 TS errors, 19/19 static pages)**.
  - Post-rebase (`f7c48d1` onto `a83eb95`): `cd web && npx next typegen && npx tsc --noEmit` — **PASSED (`exit 0`)**.
  - Zone guard: Bare `node scripts/verify-zone.mjs` blocked all 19 protected files as expected; `UNLOCK_ZONES=salon_shell,frozen_rules node scripts/verify-zone.mjs` passed for working tree and `--staged` (35 files).
  - Zero edits to `zones.salon`, `kernel-os/**`, `web/src/components/dental/**`, `web/src/components/real_estate/**`, `web/src/lib/api.ts`, `web/src/styles/salon-mobile.css`, or `web/src/app/globals.css`.

---

## Entry 045 — 2026-12-25 — Family Host View (`HostCelebrationView`) Complete Overhaul & Live Dashboard (`cb9a14e`)

- **Who:** Ronak Rathod + AI Coding Assistant
- **What Changed (7 files strictly inside `zones.wedding` — `0` Salon OS, `0` shared shell, `0` `globals.css` edits):**
  1. **Backend Read-Only Host Projection (`kernel-os/src/wedding/routes/hostRoutes.ts`):**
     - Added read-only fields to `GET /api/wedding/host/weddings/:weddingId/dashboard`: `households.accessibilityNeeds`, `gateCheckedInAt`, `members.isPrimary`, `members.invitedCeremonyIds`, `members.accessibilityTags`, ceremony `programNotes`/`mealTimings`/`poeticSubtitle`/`fullAddress`/`subRituals`, room `keyHandedOver`/`keyHandedOverAt`/`isAccessible`/`lateCheckoutReserved`/`checkInDate`/`checkOutDate`, travel batch `direction`/`mode`/`carrierCode`/`vehicleType`/`vehiclePlate`/`driverPhoneE164`/`pickupGate`/`memberStops.*`, wedding `agencyName`/`leadPartnerName`/`leadPartnerPhoneE164`/`hospitalityDeskPhoneE164`, and `viewer: { name, role, hostSide }`, preserving `hostSideIsolation` and R2 key stripping.
  2. **Isolated Warm Ivory & Antique Bronze Styles + Ambient Bento Pills (`web/src/app/weds/wedding.css`):**
     - Added `.weds-host-root` (`#F7F5F0` / `#FFFFFF` / `#8C5A2B`), `.weds-host-pill-*` ambient status gradients (zero `backdrop-filter` on scrolling cards), `.weds-host-large` semantic typography scale (`--host-fs-*`), `<1024px` `16px` input anti-zoom, and `.weds-host-dock-grid` (`1.15fr 0.80fr 0.84fr 1.41fr 0.80fr`).
  3. **View-Model, UI Primitives & Minimal Info Sheet (`hostViewModel.ts`, `HostUiPrimitives.tsx`, `HostConciergeSheets.tsx`):**
     - Created pure `hostViewModel.ts` for cross-tab KPI parity, multi-room `householdId` lookups, and strict 4-state mutually exclusive Arrival classification (`Arrived` / `Picked Up` / `Driver Assigned` / `Awaiting Driver` / `Details Pending`).
     - Replaced old maroon sheets with minimal view-only `HostInfoSheet`.
  4. **5-Tab Live Host Dashboard (`HostCelebrationView.tsx`, `HostTabViews.tsx`):**
     - Built sticky upper bar (`Aa`, Globe popover, Person icon, error-only SSE/refresh pill), edge-guarded swipe, uniform 5-tab floating pill dock, and 5 full-page tabs (`Dashboard`, `Guests`, `Support`, `Stay & Travel`, `Events`).
- **Verification Results (Observed 2026-12-25):**
  - `ACTIVE_OS=wedding npm run verify:zone -- --staged`: **PASSED (`exit 0`, `checked=7 files`)**.
  - `kernel-os`: `npm run type-check && npm run build`, `verify_host_routes_projection.ts`, `testSlice42LiveControl.ts` (18v), `testPhase81MetaSenderAndFlows.ts` (21v), `testPhase83DualModePipo.ts` (23v), `testPhase84CoupleStoryAndContactCleaner.ts` (24v), `testP2ScaleAndWeddingBridge.ts`, and `stressTestWeddingBackend.ts` (Suites 1–17.12v) — **ALL PASSED (`exit 0`)**.
  - `web`: `npx next typegen && npx tsc --noEmit && npm run build` (19/19 static routes) and `verify_host_view_model.ts` — **PASSED (`exit 0`)**.
  - Headless Chrome QA (`344px`, `390px`, `430px`, `768px`, `1024px` × Normal & `Aa` `.weds-host-large` across all 5 tabs, accordions, popovers, sub-tabs, and `HostInfoSheet`): **PASSED** with 0 overflows, 0 label clips, 0 overlaps, and 0 console errors.

---

## Entry 046 — 2026-12-28 — Complete Wedding Planner Auth Isolation from Salon OS, Zero-Friction Local Dev Bypass & OTP Hardening (`8185321`, `45fb00e`, `d0b72be`)

- **Who:** Ronak Rathod + AI Coding Assistant
- **What Changed (15 files across `kernel-os/src/wedding/`, `kernel-os/.env.example`, `web/src/components/weds/`, and `web/src/weds/` — `0` Salon OS, `0` `/login`, `0` `globals.css` edits):**
  1. **Zero-Friction Local Dev Planner Bypass (`kernel-os/src/wedding/middleware/weddingAuth.ts`, `authRoutes.ts`, `coreBridgeService.ts`, `.env.example`):**
     - Implemented `isLocalPlannerDevBypassEnabled()` (hard-locked `false` in `NODE_ENV === 'production'`; defaults to `true` in local dev unless `WEDDING_DEV_AUTH_BYPASS=false` or `WEDDING_REQUIRE_PLANNER_AUTH=true`) and single-flight `resolveLocalDevPlannerBypassUser()` inside `requireWeddingPlanner`.
     - Automatically mints `wed_planner_sid` HttpOnly cookie on bypassed planner requests and ignores Salon Core cookies (`accessToken`), keeping Host (`/<slug>/host`), Guest (`/<slug>/g/<token>`), and Crew (`/<slug>/crew/<passToken>`) auth strictly enforced (`401`/`403`/`404`).
     - Scoped `POST /api/wedding/auth/logout` strictly to Wedding cookies (`wed_planner_sid`, `wed_host_sid`, `wed_sid_*`).
  2. **OTP Security Hardening (`kernel-os/src/wedding/services/authService.ts`):**
     - Closed uninvited `planner_auth` OTP issuance (`403 PLANNER_NOT_FOUND`, zero OTPs created) and removed agency auto-creation from `verifyPlannerOrHostOtp`.
  3. **Complete Frontend Decoupling from Salon `/login` & `tharo_jwt_token` (`WeddingPlannerHubView.tsx`, `weddingTopBarShared.ts`, `WeddingAppShell.tsx`, `WeddingUtilityRail.tsx`, `WeddingMobileDock.tsx`, `WeddingCommandSearchModal.tsx`, `useWeddingSuggestions.ts`, `useWeddingNotifications.ts`, `useWeddingWidgets.ts`, `web/src/weds/lib/apiClient.ts`):**
     - Deleted `"Signed in to a non-Wedding workspace"`, `"Switch Account"`, all `/login` redirects, all `POST /auth/core-sso` & `POST /auth/dev-bootstrap` mount hacks, and all Salon `tharo_jwt_token` reads.
     - Scoped Wedding Sign Out (`Sign Out of Wedding Studio`) to Wedding cookies & `tharo_wedding_*` keys only; added an isolated Wedding-only OTP Auth Gate (`fixed inset-0 z-[100]`) when `/planner/*` genuinely returns `401`, plus spinning `Retry` feedback for transient failures.
- **Verification Results (Observed 2026-12-26):**
  - `ACTIVE_OS=wedding npm run verify:zone -- --range origin/develop..HEAD`: **PASSED (`exit 0`, `checked=15 files`)**.
  - `kernel-os`: `npm run type-check && npm run build` and `verify_wedding_complete_auth_isolation.ts` — **PASSED (`exit 0`)** + live `GET http://localhost:5000/api/wedding/planner/agency` verified **`HTTP 200`**.
  - `web`: `npx next typegen && npx tsc --noEmit && npm run build` (19/19 static pages) and zero-leak grep — **PASSED (`exit 0`)**.

---

## Entry 047 — 2026-12-29 — Event Planner OS Phase 1: Backend Lockdown, Slice H1 3-Mode Hero API, Trackers & Deprecated Route Cleanup

- **Who:** Dev Khush + AI Coding Assistant
- **Backup Tag:** `backup/moments-future-scope` → `23675afd35f104a3649e38e32e711d853d2fe313`
- **Isolation:** Strictly backend-only (`kernel-os/src/wedding/**`, `kernel-os/src/core/pipo/wedding/**`, plus minimal Wedding-only hooks in `server.ts`, `platformStatusMiddleware.ts`, and `dispatchEngine.ts`). **0 edits to Zone 1A Salon OS files, 0 edits to `web/src/**`, 0 new npm packages.**
- **What Changed:**
  1. **Auth, AppSec, `WOS-063` (Option 2) & `WOS-074`:**
     - `authRoutes.ts`: forwarded structured `err.code` on `/otp/request` and `/otp/verify`; cleaned stale `/dev-bootstrap` JSDoc.
     - `weddingRateLimits.ts`: added `weddingPinVerifyLimiter` (`10/15m`, `429 PIN_RATE_LIMITED`) and `weddingPublicPortalLimiter` (`120/m`).
     - `MessageJob.ts`: (`WOS-074`) added `partialFilterExpression: { status: { $in: ['sent', 'failed', 'cancelled', 'simulated'] } }` to the 90-day `updatedAt` TTL index so queued/scheduled future reminders are never deleted.
     - `weddingAuth.ts` & `guestPortalRoutes.ts`: unified preview mutation error code to `PREVIEW_READ_ONLY` (`403`) via `rejectPreviewMutation(req, res)` across all pre-OTP mutating routes; scoped `resolvePlannerSessionFromRequest` to `wedding._id`; guarded `extra-seat-request`.
     - `WeddingEventBus.ts` & `hostRoutes.ts`: added optional `side` field + `doesHostSideAllowEvent()`, pinned `side` on Host guest requests and issues, filtered Host SSE frames, and scoped `automationSummary` when isolated.
     - `PrivateR2WeddingAdapter.ts` & `weddingOcrService.ts`: (`WOS-063` Option 2, zero new npm deps) added `headObject(key)`, flat PNG masking via `sharp`, fail-closed PDF rejection (`400 ID_PDF_REQUIRES_RASTERIZED_IMAGE`) when `maskSensitiveIds !== false`, removed `pdf-lib` black-rectangle pseudo-masking, discarded inbound WhatsApp PDF ID buffers with a polite JPG/PNG reply, and failed closed on OCR/masking errors.
  2. **Math, RSVP, Catering, Billing & AI Usage Metering:**
     - `householdImportExportService.ts`: (`WOS-034`) `submitGuestRsvp` uses `recomputeHouseholdRsvpStatusFromMembers` (1 declined + pending resolves to `'partial'`, never `'declined'`), persists `maybe` travel legs + `destinationCity`, tracks VIP/VVIP catering counts, enforces `403 UNINVITED_CEREMONY`, persists Option 1 fields (`importantNotes`, `wheelchairNeeded`, `cribNeeded`, `stayNeeded`, `beverageSelections`, `customQuestionAnswers`), and sets `initialRsvpSubmittedAt` inside atomic pending CAS save.
     - `mediaAndArchiveService.ts`: (`WOS-042`) word-boundary regex `!/\broom(s)?\b/i` and `!/\bid\b/i` so `"groom"` announcements are preserved; added `invite_hero_video|poster|slide` upload caps + `INVITE_HERO_SIGNED_GET_TTL_SECONDS = 1800`.
     - `rsvpSuggestionRegistry.ts`: fixed `resolveEffectiveRsvpConfigForWedding` dropping `requireIdProofForOutstation`, `giftPolicy`, and `giftPolicyNote`.
     - `plannerRoutes.ts` & `pickupClusterService.ts`: persisted `themeTokens`, tightened `endTime <= startTime`, defaulted manual batch `windowStart` to `wedding.startDate`, and updated Meta spend estimator.
     - `weddingBillingCatalog.ts` & `weddingBillingService.ts`: fixed `custom_credits` pricing inversion; upgraded refund reversal debit to atomic conditional `$gte`.
     - `messagingOrchestrator.ts`: converted `incrementWeddingMonthlyServiceReplyCount` to atomic `findOneAndUpdate` and invoked it in `sendWeddingDirectChatMessage` on successful non-simulated free-form `service_24h` sends.
     - **NEW** `WeddingAiUsageLedger.ts` + `thinkingConfig: { thinkingBudget: 0 }` wired into `WeddingOcrAdapter.ts`, `contactFuzzyCleanerService.ts`, `weddingGuestConciergeService.ts`, and `weddingPipoCopilotService.ts` (plus prod fail-closed guard when `GEMINI_API_KEY` missing).
  3. **Slice H1 — 3-Mode Invite Hero API & Unified `rsvpFieldPolicy`:**
     - Extended `Wedding.ts` (`inviteHeroMode`, `inviteHeroVideo`, `inviteHeroSlides`, `inviteHeroOverrides`, `inviteHeroHostDraft`) and `PendingMediaUpload.ts` (`invite_hero_*`).
     - **NEW** `heroResolverService.ts` (`filterCeremoniesForHousehold` fail-closed + `resolveInviteHeroForHousehold` with `GuestGroup` lookup, `guest_group > invite_tier > default > web_theme_fallback`, `allowAllCeremonies` for planner preview, 30m signed URLs) and **NEW** `rsvpFieldPolicy.ts` (`buildRsvpFieldPolicy`).
     - Wired `guestPortalRoutes.ts` (`Referrer-Policy: no-referrer`, `hero`, `rsvpFieldPolicy`, `momentsEnabled: false`, `lifecycleStatus`, `GET /g/:accessToken/hero-media-refresh`, `confirmedIdentity: true`, atomic `/decline`, per-wedding `res.clearCookie`, `requireIdProofForOutstation` guard on pending ID upload, `/me/rsvp` default `mode: 'preserve'`) and 4 `plannerRoutes.ts` endpoints (`POST /invite-hero/upload-url`, `PATCH /invite-hero` with `headObject` validation & safe post-save orphan cleanup, `POST /invite-hero/preview-resolve`, `POST /households/:householdId/reset-initial-rsvp`).
  4. **Host Portal Schema, Welcome Hamper, `WeddingGuestIssue`, Permits & `Event Completed` Auto-Lock:**
     - Extended `Wedding.ts` (`hostPortalEnabled`, `hostOtpRequired`, `hidePendingGuestNames`, `hostSideIsolationEnabled`, `hostSupportDirectory`, `permits`, `lifecycleStatus`, `completedAt`, all 21 `DEFAULT_HOST_PERMISSIONS` keys), `Room.ts` & `Household.ts` (hamper fields), and **NEW** `WeddingGuestIssue.ts`.
     - `roomAllocatorService.ts`, `plannerRoutes.ts`, `routes/index.ts`: Welcome Hamper updates + SSE `room.hamper_updated` across Planner Room/Household PATCH and Hotel Desk (`GET /:slug/hotel-desk` + `PATCH /:slug/hotel-desk/rooms/:roomId/hamper`).
     - `plannerRoutes.ts` & `hostRoutes.ts`: Permits CRUD (`/permits`), `WeddingGuestIssue` CRUD (`/issues`), `hostPortalEnabled` kill-switch (`403 HOST_PORTAL_DISABLED`), `hidePendingGuestNames`, `resolveEffectiveHostPermissions` Mongoose subdocument spread fix, enriched Host overview (`assignedRooms`, ALL `travelLegs[]`, `arrivalState`, `hamper*`, `issuesSummary`, non-empty `hostSupportDirectory`, `lifecycleStatus`, `momentsEnabled: false`).
     - `ceremonyStateService.ts`: added `runWeddingEventCompletedAutoLockSweep(now)` (auto-locks non-demo/non-archived weddings at `endDate + 2d` in `venueTimezone`, cancels queued `MessageJob`s with `EVENT_COMPLETED_AUTO_LOCK`, logs `ActivityLog` with `action: 'event_completed_auto_lock'`), wired into `server.ts`, `webhookRoutes.ts`, and `dispatchEngine.ts`.
  5. **Clean Removal of Deprecated Backend Modules:**
     - Moved `POST /walk-in` (`/households/walk-in` + `/walk-in`) and `POST /caterer-link` into `plannerRoutes.ts`; unmounted `liveControlRoutes` (`plannerRoutes.ts`), `crewOfflineRoutes` (`routes/index.ts`), Table QR (`routes/index.ts`, `plannerRoutes.ts`, `hostRoutes.ts`), Moments/MediaPost/Blessings/Games/Master Keepsake ZIP (`plannerRoutes.ts`, `hostRoutes.ts`, `guestPortalRoutes.ts`), and Daily 8 PM Host Digest (`webhookRoutes.ts`, `plannerRoutes.ts`).
     - Removed Step 2A/2B Gallery/Couple-Story purge from `runWeddingRetentionSweep` (`mediaAndArchiveService.ts`) so `coupleStory` photos remain preserved while silent 10-day Guest ID/ticket + 24h orphan upload purge stays active.
     - `platformStatusMiddleware.ts`: case-insensitive `EXEMPT_PREFIXES` and removed `/api/wedding/guest` from `'retention'`.
- **Verification Results (Observed 2026-12-29):**
  - `kernel-os`: `npm run type-check` — **PASSED (`exit 0`)**.
  - `kernel-os`: `npm run build` — **PASSED (`exit 0`)**.
  - `ACTIVE_OS=wedding npm run verify:zone` — **PASSED (`exit 0`)**.
  - `testPhase1StreamlinedBackend.ts` — **13/13 PASSED (`exit 0`)**.
  - `testP2ScaleAndWeddingBridge.ts` — **PASSED (`exit 0`)**.
  - Older standalone scripts (`testPhase8bOcrAndHotelPack.ts`, `testPhase82WeddingAutomate.ts`, `testPhase83DualModePipo.ts`, `testPhase84CoupleStoryAndContactCleaner.ts`, `testPhase85CashfreeBilling.ts`, `stressTestWeddingBackend.ts`) exited `1` at setup line 1 solely because Entry 046 locked `requestWeddingOtp({ purpose: 'planner_auth' })` to invited planners (`403 PLANNER_NOT_FOUND`); security lock was preserved intentionally.

### Phase 1.5 Addendum — 2026-12-29 — Lossless UTF-8/LF Repair (`plannerRoutes.ts`) & 6 Regression Suites Aligned

- **Encoding Repair (`kernel-os/src/wedding/routes/plannerRoutes.ts`):** Repaired via Node CP1252→UTF-8 reverse-mapping across 24 changed lines (`hasBom: false`, `crlf: 0`, `mojiCount: 0`, `445842` bytes); restored Devanagari crest (`|| श्री गणेशाय नमः ||`), `·`, `••••`, `–`, `—`, and `──` box-drawing comments. Verified via `git diff --ignore-cr-at-eol -- kernel-os/src/wedding/routes/plannerRoutes.ts` — `24 insertions(+), 24 deletions(-)`, **zero logic, identifier, or regex changes**.
- **6 Test Suites Aligned (Entry 046 Lock Preserved Intact, `0` Salon OS / `0` `web/src/**` edits):**
  - Seeded active `Agency` + `WeddingUser` planner records prior to `requestWeddingOtp({ purpose: 'planner_auth' })` in `testPhase82WeddingAutomate.ts`, `testPhase83DualModePipo.ts`, `testPhase84CoupleStoryAndContactCleaner.ts`, `testPhase85CashfreeBilling.ts`, `testPhase8bOcrAndHotelPack.ts`, and `stressTestWeddingBackend.ts`.
  - `stressTestWeddingBackend.ts`: set `WEDDING_DEV_AUTH_BYPASS = 'false'` at top; wrapped `POST /auth/dev-bootstrap` (`lines 1094–1100`) in `try / finally` restoring `'false'`; seeded a queued `prep_t2h` job (`triggerType: 'auto'`); aligned retired `guestCamPhotos` / `blessingsFeed` (`lines 6089–6090`) and `pendingMediaCount` assertions to `0`.
  - `testPhase84CoupleStoryAndContactCleaner.ts`: updated `'PREVIEW_TOKEN_READ_ONLY'` → `'PREVIEW_READ_ONLY'`.
  - `testPhase85CashfreeBilling.ts`: updated expected `custom_credits` subtotals to match `weddingBillingCatalog.ts:124–126,179–183` (`1–4 @ ₹9,999`, `5–14 @ ₹8,000`, `15–100 @ ₹6,667`).
  - `testPhase8bOcrAndHotelPack.ts`: aligned PDF ID masking checks with Phase 1 Option 2 fail-closed (`!idDocKey`, `autoAppliedIds === 0`) and added flat PNG ID upload via `sharp`.
- **`[RETIRED-PHASE-1]` Skipped Assertions:**
  - `testPhase84CoupleStoryAndContactCleaner.ts`: Step 2B Couple Story purge disabled (verified photo preserved).
  - `stressTestWeddingBackend.ts`: Suite 11 (Step 2B gallery purge), Suite 13h (`/me/ceremony-zip/:ceremonyId`), Suite 13f (`POST /crew/:token/sync`), Suite 13l-2 (`/crew/:token/manifest` & `/id-view` blocked/allowed), Suite 13m-5/13m-6 (blessings & media moderation), Suite 13n-6 (`/archive/build` & `/archive/download`), Suite 13o (crew manifest/BTS upload-url, Games creation, Bingo/Trivia submit & leaderboard, `/me/media/:postId/react`), Suite 13p-3 (`btsFeed` `viewerHasLiked`), Suite 13p-5 (`/crew/:token/members/:id/id-view`), Suite 14v (`13t` media/games IDOR, crew `id-view` & ceremony ZIP recovery), Suite 15v (Table QR routes & `pendingMediaCount` aligned to `0`), Suite 17.6 (`guestCamPhotos`/`blessingsFeed` aligned to `0` & games/leaderboard/media/blessings host-isolation checks), Suite 17.12 (`/me/media` ownership check; ticket & ID ownership checks remain active).
- **Final Verification Matrix (Observed 2026-12-29, ALL `EXIT=0`):**
  - `kernel-os`: `npm run type-check` (`EXIT=0`), `npm run build` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone` (`EXIT=0`, `checked=14 files`).
  - `stressTestWeddingBackend.ts` (`EXIT=0`, Suites 1–17.12v, 3m34s).
  - `testPhase1StreamlinedBackend.ts` (`EXIT=0`, 13/13 checks).
  - `src/scripts/testP2ScaleAndWeddingBridge.ts` (`EXIT=0`, P2.1–P2.3).
  - `testPhase82WeddingAutomate.ts` (`EXIT=0`, Suite 22v).
  - `testPhase83DualModePipo.ts` (`EXIT=0`, Suite 23v).
  - `testPhase84CoupleStoryAndContactCleaner.ts` (`EXIT=0`, Suite 24v).
  - `testPhase85CashfreeBilling.ts` (`EXIT=0`, Suite 25v).
  - `testPhase8bOcrAndHotelPack.ts` (`EXIT=0`, Suite 20v).

---

## Entry 048 — 2026-12-29 — Phase 2: Shell Pruning, 1:1 Salon Mobile Chrome, SSE/Auth Stability, Dashboard & All Weddings

- **Who:** Dev Khush + AI Coding Assistant
- **Base Commit:** `bb17432` (`develop`, local commit only — **NO `git push`**)
- **Isolation:** Strictly inside Wedding writable zone (`web/src/components/weds/**` excluding Zone 1B, `web/src/weds/lib/weddingLifecycle.ts`, `web/src/components/widgets/WeddingBentoWidgets.tsx`, `web/src/config/verticals/weddingConfig.tsx`). **0 edits to Zone 1A (`salon`, `salon_shell`, `globals.css`, `tharo-platform.css`), 0 edits to Zone 1B (`guest/**`, `themes/**`, `app/weds/**`), 0 edits to `frozen_rules`.**
- **What Changed:**
  1. **Stability, Consolidated SSE Hub & Auth Gate (`WeddingAuthGate.tsx`, `weddingTopBarShared.ts`, `WeddingAppShell.tsx`, `WeddingPlannerHubView.tsx`):**
     - Added full-screen `WeddingAuthGate.tsx` hiding all authenticated sidebar/top-bar chrome behind OTP sign-in (`{ identifier, identifierType, purpose: 'planner_auth' }` + `{ role: 'planner', challengeId, code }`), mapping `PLANNER_NOT_FOUND`, `PLANNER_INACTIVE`, `HOST_PORTAL_DISABLED`, `OTP_RATE_LIMITED`, and keeping `POST /api/wedding/auth/dev-bootstrap` strictly click-only behind `NODE_ENV !== 'production'` + `localhost`.
     - Exported `clearWeddingLocalSessionStorage()` & `performWeddingSignOut()` (wired into `WeddingUtilityRail`, `WeddingProfileSettingsModal`, and `WeddingMobileDock` — zero Salon `/login` redirect leak).
     - Consolidated duplicate `EventSource` streams into one shared, 400ms-debounced SSE hub (`SHARED_PLANNER_SSE_EVENTS` with `room.hamper_updated`, `issue.created`, `issue.updated`; removed retired `guest.blessing_posted` / `media.moderated`) with exponential backoff (`2s -> 30s`) and `401/403` stop-retry guard.
     - Fixed conditional hook violation, `inFlightRef` race, `run` TDZ self-reference, stale `requestSeqRef` / `detailsSeqRef` guards, false `coreDataLoaded = true`, and kept `WeddingPlannerHubView` permanently mounted across Top-Bar switches (`hidden` CSS toggle + `resize` event re-measure on re-entry).
     - Stabilized shell callbacks (`useCallback` / `handleOpenSettings` declaration order) and added `data-tharo-workspace="true" data-salon-mint-selects="true"` to fallback error state.
  2. **Navigation Pruning & 1:1 Salon OS Mobile Shell (`weddingConfig.tsx`, `WeddingNavRail.tsx`, `WeddingHeader.tsx`, `WeddingMobileDock.tsx`, `WeddingUtilityRail.tsx`, `WeddingCommandSearchModal.tsx`, `WeddingNextStepPopup.tsx`, `useWeddingNotifications.ts`, `useWeddingSuggestions.ts`, `WeddingBroadcastView.tsx`, `WeddingTopBarViews.tsx`, `WeddingAutomate*.tsx`):**
     - Pruned desktop Left Sidebar & Mobile Drawer strictly to **9 items in 3 groups** (`Workspace`: `Dashboard`, `All Weddings` | `Operations`: `Ceremonies`, `Households & CSV`, `Rooms & Keys`, `Pickups & Vehicles` | `Setup`: `Theme & Invite Card`, `Configure`, `Host Portal`), removing `Live Control`, duplicate `Templates`, and `Memories & Archive` (legacy routes normalize cleanly to `ceremonies` / `dashboard` / Top-Bar `templates`).
     - Converted Mobile Bottom Floating Pill Dock to **4 slots** (`Automate | Connect | Suggestions | Profile`) with real planner initials, Light/Dark/System theme toggle, Switch Account & Sign Out; synced swipe array; tightened Mobile Top Bar (`360px` headroom + circular `<` back button + gated Pipo orb); normalized single safe-area bottom clearance; removed `<1024px` `overflow-hidden` scroll traps; replaced `NextStepPopup` `MutationObserver` storm with debounced resize/drawer event listeners.
  3. **Dashboard & 6 Live Bento Widgets (`WeddingPlannerHubView.tsx`, `useWeddingWidgets.ts`, `WeddingBentoWidgets.tsx`, `WeddingWidgetGrid.tsx`, `WeddingSetupProgressStrip.tsx`):**
     - Removed `DEMO MODE`, `Share Links`, `On-Ground Hub`, `Preview & Share`, `Today | Week | Event`, `WeddingShareLinksDrawer`, `WeddingLiveControlView`, `WeddingRetentionArchiveView`, and retired widgets (`wedding_moments_and_table_qr`, `wedding_ground_crew_roster`, `wedding_readiness_radar` removed from registry/default layout).
     - Replaced `GET /crew-passes` with `GET /issues` (`Open Guest Issues (N)` pill + lightweight read-only slide-over), added `Edit Widgets` / compact `⊞ ⌄` pill + `Refresh` + error pill only on sync failure, converted `WeddingSetupProgressStrip` into a slim collapsible 3-step `Draft Setup Checklist`.
     - Upgraded the 6 default live widgets (`RSVP Overview` 4-status donut, `Happening Now / Next Ceremony` in `venueTimezone`, `Pending Replies & WhatsApp Inbox` + `Nudge X Pending Families`, `Rooms, Check-In & Hampers`, `Today's Arrivals & Pickups` 4-state mutually exclusive tracker, `Catering & Dietary Headcount` click routed to `ceremonies`), added clamped `WeddingProportionalTrack` (`0–100%`), enforced `WEDDING_ADMIN_ONLY_WIDGET_KEYS` in `WeddingWidgetGrid`, and scoped widget layout storage per `tharo_wedding_user_id` + `weddingId`.
  4. **All Weddings & Lifecycle (`WeddingPortfolioView.tsx`, `weddingLifecycle.ts`):**
     - Added `lifecycleStatus === 'completed'` priority in `resolveWeddingLifecycleStage`; removed `5-Minute Agency Launchpad` and `Pre-Sale Demo Mode` copy; added 6-tab `SalonSegmentedControl` (`All | Live | Active | Upcoming | Draft | Completed`) above the toolbar.
     - Fixed fail-open `isAgencySuperAdmin`, gated 4th KPI click, fixed `viewingWedding` stale clear, single-dot slug regex, `openEditDrawer` falsy dates, `leadPartnerName` preservation, `dietaryPreset === 'custom'`, read-only auto-mapped timezone display, post-create `loadPortfolio` ordering, unguarded Create drawer `else` branch, prod-gated `Local Sandbox Tools` & `Grant +10 Dev Credits`, `TahoeConfirmPopover` guards, `#17181b` dark surfaces, `text-base md:text-xs` inputs, and `tahoe-touch-target` coverage.
- **Verification Results (Observed 2026-12-29):**
  - `web`: `npx next typegen` + `npx tsc --noEmit` + `npm run build` — **PASSED (`EXIT=0`, Next.js 16.4.6 Turbopack, 19/19 static pages)**.
  - `ACTIVE_OS=wedding npm run verify:zone` — **PASSED (`EXIT=0`, `checked=32 files`)**.
  - Banned strings audit across Phase 2 files: **0 hits** for `DEMO MODE`, `On-Ground Hub`, `5-Minute Agency Launchpad`, `DPDP`, `Reveal Lock`, `Gate 0-3`, `Auto-Schedule`, `Share Links`; only click-only localhost button handler invokes `/auth/dev-bootstrap`.
  - Dead endpoints audit: **0 active calls** in Phase 2 files (`27` deferred Phase 3–6 hits logged separately).

---

## Entry 049 — 2026-12-29 — Phase 3: Setup Overhaul (3-Mode Invite Studio, Configure, Host Portal) & 8-Tab Wedding Settings

- **Who:** Dev Khush + AI Coding Assistant
- **Base Commit:** `b287fd7` (`develop`, local commit only — **NO `git push`**)
- **Isolation:** Strictly inside Wedding writable zone (`web/src/components/weds/planner/**`, `web/src/components/weds/shared/**`, `web/src/components/weds/shell/**`, `web/src/weds/lib/**`, `WEDDING_CHANGELOG.md`). **0 edits to Zone 1A (`salon`, `salon_shell`, `UserProfileModal.tsx`, `globals.css`, `tharo-platform.css`), 0 edits to Zone 1B (`guest/**`, `themes/**`, `app/weds/**`), 0 edits to `frozen_rules`.**
- **What Changed:**
  1. **Setup Tab 1 — Theme & Invite Card (Slice H3: 3-Mode Invite Studio):**
     - Added shared media helpers under `web/src/weds/lib/`: `videoHeroInspector.ts`, `pdfDeckRasterizer.ts` (reusing `pdfjs-dist`), `canvaStarterTemplates.ts`, and `rsvpFieldPolicy.ts`.
     - Added reusable preview players under `web/src/components/weds/shared/`: `InviteHeroVideoPlayer.tsx` and `InviteHeroImageDeck.tsx`.
     - Added `InviteHeroVideoUploader.tsx`, `InviteHeroDeckUploader.tsx`, `InviteHeroOverridesPanel.tsx`, and writable `InviteHeroMobilePreviewFrame.tsx` (wrapping frozen Zone 1B `themes/ThemeMobilePreviewFrame.tsx` read-only).
     - Upgraded `PlannerThemeDesignTab.tsx` (3-mode picker: Video / Image-PDF Deck / Web Theme limited to `royal_haveli` and `minimal_ivory` with read-only legacy preservation, Canva starter templates, WCAG >= 4.5:1 contrast guard, `host_draft` publish, `PATCH /invite-hero` + `PATCH /theme-design`) and scrubbed copy in `PlannerCoupleStoryEditor.tsx`.
  2. **Setup Tab 2 — Configure & Dead `/host-digest` Removal:**
     - Rebuilt `WeddingInviteConfigPanel.tsx` into 3 balanced tabs (`RSVP & Meals` | `Guest Tiers` | `Support & ID Privacy`), cleaned `PlannerRsvpQuestionsEditor.tsx`, and removed retired `/host-digest` / Table QR handlers from `WeddingSenderSetupPanel.tsx`.
  3. **Setup Tab 3 — Host Portal (`WeddingHostPortalTab.tsx`):**
     - Created `WeddingHostPortalTab.tsx` and mounted it in `WeddingPlannerHubView.tsx` (replacing `WeddingTeamHostsPanel` mount; `WeddingTeamHostsPanel.tsx` left on disk).
     - Wired `Preview as Host` (`openWeddingPreviewTab`), Copy Host Link, 4 portal access toggles (`hostPortalEnabled`, `hostOtpRequired`, `hostSideIsolationEnabled`, `hidePendingGuestNames`), authorized host CRUD + 72h WhatsApp magic-link sharing, all 21 view-only `DEFAULT_HOST_PERMISSIONS` toggles grouped across 5 tabs, and repeatable `hostSupportDirectory` CRUD with phone validation.
  4. **Isolated 8-Tab Wedding Settings & Shell Sync:**
     - Rebuilt `WeddingProfileSettingsModal.tsx` (`aria-modal="true"`, `<1024px` tablet breakpoint, fail-closed role labels, opaque dark surfaces) to exact 8 tabs: `agency`, `team`, `operations`, `catalogs`, `waba`, `privacy`, `billing`, `account`.
     - Upgraded `WeddingSettingsSections.tsx` (copyable manual DNS CNAME records, `WeddingOperationsDefaultsSettingsSection` + Active Wedding Timing, inline-editable `WeddingCatalogsSettingsSection` with `vipTier` & `isChauviharEarlyMeal`, fail-closed `WeddingWabaComplianceSettingsSection`, new `WeddingPrivacyPermitsSettingsSection` via `PATCH /retention` & `/permits` CRUD, deduped `WeddingBillingCreditsSettingsSection` with mobile cards & honest AI spend notice).
     - Hardened `WeddingTeamAccessSettingsSection.tsx` (`encodeURIComponent` on `DELETE`, `view_only` disabling `Edit`, fail-closed `isSuperAdmin`) and `WeddingBillingCheckoutPanel.tsx` (`isSuperAdmin` checkout guard, accessible custom credit button, scrubbed jargon).
     - Synced 8-tab IDs across `WeddingUtilityRail.tsx`, `WeddingMobileDock.tsx`, and `WeddingCommandSearchModal.tsx`.
     - Switched remaining translucent `dark:bg-white/[0.0*` surfaces in `WeddingFormControls.tsx` and `WeddingMobileDock.tsx` to solid Neutral Obsidian surfaces.
- **Known Backend Gaps Noted (Zero Fake Endpoints Added):**
  - `GET /ai-usage` summary endpoint not exposed yet (honest placeholder notice shown in Billing).
  - `Agency` schema lacks 21-key host visibility defaults, agency-wide timing defaults, and agency-level Pipo default (scoped explicitly as Active Wedding controls where applicable).
  - `inviteHeroHostDraft` publish/reject route missing (only legacy `POST /invite-media/publish` exists).
  - No backend host WhatsApp share route (uses magic-link + `wa.me` share).
  - `hidePrivateVenuesUntilRsvp` toggle in `WeddingInviteConfigPanel.tsx` has no matching handler in `kernel-os/src/wedding/**` yet.
- **Verification Results (Observed 2026-12-29):**
  - `web`: `npx next typegen` + `npx tsc --noEmit` + `npm run build` — **PASSED (`EXIT=0`, Next.js 16.4.6 Turbopack, 19/19 static pages)**.
  - `ACTIVE_OS=wedding npm run verify:zone` — **PASSED (`EXIT=0`, `checked=32 files`)**.
  - Phase 3 hygiene scan (25 files) — **`HYGIENE_HITS=0` (0 banned jargon hits, 0 `dark:bg-white/[0.0*` hits)**.
  - Live interactive browser QA: not executed in this turn.

---

## Entry 050 — 2026-12-29 — Phase 4: Operations Full Parity, Inline Ceremony Live Actions, Welcome Hampers, Guest Issues & PDF ID Rasterizer

- **Who:** Dev Khush + AI Coding Assistant
- **Base Commit:** `8860901` (`develop`, local commit only — **NO `git push`**)
- **Isolation:** Strictly inside Wedding writable scope (`web/src/components/weds/planner/**`, `web/src/weds/lib/**`, plus minimal backend alignment in `kernel-os/src/wedding/**` for `hidePrivateVenuesUntilRsvp` and `err.code` forwarding on `POST .../id-proof`). **0 edits to Zone 1A (`salon`, `salon_shell`, `globals.css`, `tharo-platform.css`), 0 edits to Zone 1B (`guest/**`, `themes/**`, `app/weds/**`), 0 edits to `frozen_rules`.**
- **What Changed:**
  1. **Shared Operations Infrastructure & Phase 3 Gap Closure:**
     - **NEW** `WeddingStatusTheme.ts`: centralized calm pill tokens (`neutral | teal | emerald | amber | rose`) across Ceremonies, RSVP/Households, Rooms/Hampers (`HAMPER_STATUS_OPTIONS`), Pickups, and Guest Issues (`GUEST_ISSUE_CATEGORIES`); added `getRoomVisibilityTone`.
     - **NEW** `web/src/weds/lib/pdfIdRasterizer.ts`: client-side PDF Guest ID rasterizer reusing `pdfjs-dist` (`^6.5.438`, max 12 MB / 2 pages / 1600px wide, zeroing canvas memory immediately) wired into `PlannerHouseholdsTab.tsx` so Planner PDF ID uploads satisfy Phase 1's fail-closed `ID_PDF_REQUIRES_RASTERIZED_IMAGE` check.
     - Closed Phase 3's **`hidePrivateVenuesUntilRsvp`** gap end-to-end across `Wedding.ts`, `rsvpSuggestionRegistry.ts`, `plannerRoutes.ts` (`PATCH /invite-config`), `guestPortalRoutes.ts` (portal bootstrap + `/calendar.ics`), and `WeddingInviteConfigPanel.tsx` (removed redundant secondary `PATCH /weddings/:id` key).
     - Forwarded `err.code` on `POST .../members/:memberId/id-proof` in `plannerRoutes.ts`.
  2. **Reusable Full-CRUD `WeddingGuestIssuesPanel.tsx`:**
     - Replaced `WeddingPlannerHubView.tsx`'s read-only Issues slide-over with full-CRUD `WeddingGuestIssuesPanel.tsx` (`GET/POST/PATCH/DELETE /issues`), filters (`Status`, `Priority`, `Category`), optional `householdId` / `roomId` / `pickupBatchId` pre-filters, 1-click transitions (`Open -> In Progress -> Resolved`), `TahoeConfirmPopover` delete, `WeddingReadOnlyGuard`, and live sync via shared `subscribeToWeddingSse` (`issue.created` / `issue.updated`).
     - Added `Issues (N)` toolbar triggers and Inspector `View / Log Issue` actions on `Households & CSV`, `Rooms & Keys`, and `Pickups & Vehicles`.
  3. **Operations Module 1 — `Ceremonies` (`WeddingCeremoniesView.tsx`):**
     - Removed 3 `strictPageBreak`, 8 `dark:bg-white/[0.0*` hits, banned `purple`/`blue`/`lavender` tones, and `Solemn Ritual` / `"quiet rituals"` / `"Games Paused"` wording.
     - Stacked Start/End Date & Time pickers (`venueTimezone` formatted), tightened `endTime <= startTime` validation, memoized KPI/view lookups & `ceremonyFormBlocks`, added `rightInspectorSize="standard"` + `deterministicTransition: true` + 180ms debounced search + `SalonSortableHeader` + `SalonFilterSortSection` (`defaultOpen = false`).
     - Added inline **Quick Live Actions** (`Start Live`, `Delay +15m/+30m/+45m/+60m/Custom` w/ same-day-only shift & `TahoeConfirmPopover` WhatsApp alert confirmation, `Use Backup Venue`, `Restore Primary`, `Mark Ended` -> `POST /ceremonies/override`) and **`Copy Caterer Link`** (`POST /caterer-link`).
  4. **Operations Module 2 — `WeddingOcrReviewPanel.tsx` & `PlannerHouseholdsTab.tsx`:**
     - Blocked raw 12-digit domestic ID typing in `WeddingOcrReviewPanel.tsx` (`containsRaw12DigitDomesticId`), restored `'roundtrip'` direction option, replaced `<Eye>` with `<ExternalLink>`, replaced `datetime-local` & text DOB with `SalonDatePicker` + `SalonTimePicker`, fixed Age/Gender squish, removed `[0]` member fallback, and added `dirtyIdsRef` guarding background reloads.
     - Upgraded `PlannerHouseholdsTab.tsx` with `identityDirtyRef` (stopping SSE overwrite), `ticketMemberIds` clear after upload, `ensureFlatIdImageFile()` PDF ID rasterization, **`+ Add Walk-In / +1`** drawer (`POST /households/walk-in` w/ dynamic dietary options & ceremony picker), **`Reset Initial RSVP Link`** (`POST /households/:id/reset-initial-rsvp` behind `TahoeConfirmPopover`), **`Sample Sheet`** shortcut, `Issues (N)` trigger, `rightInspectorSize="wide"` + `deterministicTransition: true` + 180ms search debounce + `SalonSortableHeader` + `SalonFilterSortSection`; removed `strictPageBreak`, `cerulean`, `tone="blue"`, and all 6 `dark:bg-white/[0.0*` hits.
  5. **Operations Module 3 — `WeddingRoomsView.tsx`:**
     - Scoped drawer reset strictly to `[wedding?._id]` (fixed forced drawer close on `venueName` refresh), tightened `doesHouseholdNeedRoomClient` strictly to `hh.needsRoom === 'yes'`, added CAS `409` conflict copy + kept Edit drawer open on error, added `normalizeWaPhone` for WhatsApp share.
     - Added full **Welcome Hamper** tracker (`hamperStatus`, `hamperTier`, `hamperNotes`, updated-by readout) + Hamper filter + unfulfilled hampers KPI, plus `capacity`, `extraBedCount`, `preferredSide`, `isAccessible`, and `lateCheckoutReserved` in Edit Room.
     - Removed `strictPageBreak` and banned `purple`/`blue`/`lavender`/`pastelYellow` tones; added `extraTopOffset: 0`, `rightInspectorSize="standard"`, `deterministicTransition: true`, 180ms search debounce, `SalonSortableHeader`, `SalonFilterSortSection`, and `Issues (N)` trigger.
  6. **Operations Module 4 — `WeddingPickupsView.tsx`, `PlannerLogisticsTab.tsx` & Hub Cleanup:**
     - Hard-removed **`Ground Crew`** sub-tab and ALL 5 dead `/crew-passes*` API calls (`reset-pin`, `send-briefing`, `PATCH`, `revoke`, `POST`); removed `crewPasses` prop from `PlannerLogisticsTab.tsx` and `WeddingPlannerHubView.tsx`.
     - Fixed `actionsMenuWrapRef` `.map()` clobber so Delete Vehicle popover anchors reliably to the top header menu; added `'other'` vehicle type, fixed Date/Time layout & removed silent `startDate`/UTC fallback, added live over-capacity warning in family picker, added **`Export Driver Sheet (.csv)`** (CSV-formula escaped), replaced `bg-[#008069]` with `bg-teal-700`, scrubbed `"PWA"` copy, removed `strictPageBreak` & banned tones, and added `extraTopOffset: 0` + `rightInspectorSize="standard"` + `deterministicTransition: true` + 180ms debounce + `SalonSortableHeader` + `SalonFilterSortSection`.
- **Unmodeled Backend Fields Noted Honestly (Zero Fake No-Op Inputs):**
  - `Ceremony.ts` does not currently persist `servingFormat`, etiquette/cutoff/booklet PDF, or permit notes; `PATCH /rooms/:roomId` does not forward `roomNumber` or `checkInDate`/`checkOutDate`; `Household.ts` has no NRI/FRRO-specific subfields.
- **Verification Results (Observed 2026-12-29):**
  - `kernel-os`: `npm run type-check` (`EXIT=0`), `npm run build` (`EXIT=0`).
  - `web`: `npx next typegen` (`EXIT=0`), `npx tsc --noEmit` (`EXIT=0`), `npm run build` (`EXIT=0`, Next.js 16.4.6 Turbopack, 19/19 static pages).
  - `ACTIVE_OS=wedding npm run verify:zone` — **PASSED (`EXIT=0`, `checked=22 files`)**.
  - Phase 4 hygiene scan (11 files): `0` `/crew-passes`, `0` `/live/*`, `0` `strictPageBreak`, `0` `dark:bg-white/[0.0*`, `0` `bg-[#008069]`, `0` `PWA`/`crewPasses`/`<Eye>`, `0` banned privacy jargon (only 5 airport terminal strings `Arrival Gate 1` / `Airport Gate 2`).
  - Dead-endpoint scan outside Phase 4: `0` active hits in Phase 2–4 files (`11` hits remain solely in 4 retired/unmounted files: `TableQrUploadView.tsx`, `WeddingLiveControlView.tsx`, `WeddingRetentionArchiveView.tsx`, `WeddingShareLinksDrawer.tsx`).
  - Live interactive browser QA: not executed in this turn.

---

## Entry 051 — 2026-12-29 — Phase 5: Top-Bar WhatsApp Comms, Visual Automate Canvas, Suggestions & Isolated Pipo AI

- **Who:** Ronak + AI Coding Assistant
- **Base Commit:** `6fdb21d` (`develop`, local commit only — **NO `git push`**)
- **Isolation:** Strictly inside Wedding writable scope (`kernel-os/src/wedding/**`, `kernel-os/src/core/pipo/wedding/**`, `web/src/components/weds/**`, `WEDDING_CHANGELOG.md`). **0 edits to Zone 1A (`salon`, `salon_shell`, `globals.css`, `tharo-platform.css`), 0 edits to Zone 1B (`guest/**`, `themes/**`, `app/weds/**`), 0 edits to `.agents/rules/**`; Meta Graph / FB SDK `v27.0` preserved.**
- **What Changed:**
  1. **Backend Contracts & Route Polish (`kernel-os/src/wedding/**`, `kernel-os/src/core/pipo/wedding/**`):**
     - `inboundReplyService.ts` & `plannerRoutes.ts`: widened `applyInboundReplyToOfficialRsvp` & `/replies/:replyId/apply` `mode` to `'attending' | 'maybe' | 'declined'` (`WOS-033` fix), added `'reopen'` on `/replies/unlinked-action`, fixed `/replies/assign-wedding` unlinked reconciliation, preserved `wabaConfig` counters/CoEx heartbeat fields in `serializeAgencyForClient` & `PATCH /waba-config`, accepted `phoneE164 ?? phone` on `PATCH /contacts/:contactId`, added `GET /planner/weddings/:weddingId/invite-cover-asset`, filtered retired automation keys (`daily_host_digest`, `post_wedding_album_blast`), and forwarded `err.code` on Pipo & ceremony override endpoints.
     - `weddingAutomationService.ts`, `weddingWorkflowCatalog.ts`, `weddingWorkflowService.ts`: removed retired Daily Host Digest & Post-Wedding Album blueprints/starters (`6` active Quick Rule blueprints, `7` visual starter flows incl. `starter_post_wedding_thank_you`), scrubbed Ground Crew labels, and enforced required node config diagnostics (`CEREMONY_REQUIRED`, `TEMPLATE_OR_MESSAGE_REQUIRED`, `TAG_VALUE_REQUIRED`, `NOTIFICATION_MESSAGE_REQUIRED`).
     - `weddingPipoCopilotService.ts` & test scripts: updated `suggestedActions` (`ceremonies`, `automation`), fail-closed `503 GEMINI_API_KEY_MISSING` guard in production, and updated `testPhase82WeddingAutomate.ts` / `testPhase82bWeddingAutomateCanvas.ts`.
  2. **Shell, Contextual Page Guidance, Suggestions & Isolated Pipo AI (`web/src/components/weds/shell/**`, `WeddingPlannerHubView.tsx`):**
     - **NEW** `weddingPageGuidance.ts` (`resolveWeddingPageGuidance`) & `useWeddingFrictionDetector.ts` (`WorkspaceActionEvent.timestamp`, 100% Wedding telemetry & task routes).
     - `useWeddingSuggestions.ts`, `WeddingAppShell.tsx`, `WeddingPipoDrawer.tsx`: wedding-scoped persisted state, real metrics without fake Salon counts, `isReadOnly` / `WeddingReadOnlyGuard` gating across all top-bar surfaces, calm `503` / `GEMINI_API_KEY_MISSING` Pipo error handling + Retry, Neutral Obsidian surfaces, and legacy route normalization (`automate` -> `automation`, `retention_archive`/`triage` -> clean targets).
  3. **Surface A — Isolated WhatsApp `Chats` (`web/src/components/weds/chats/**`):**
     - Fixed `WOS-033` `Maybe` RSVP save, added `reopen` unlinked thread action, `isReadOnly` & `updatingPipoMode` guards, 2-button `Pipo 24×7 | Human` pill parity with amber Human active tint, unified viewport-clamped `<TahoeAnchoredPopover>` message reactions, shared `localDateTimeInZoneToIso` venue-timezone scheduler (`weddingTopBarShared.ts`), positional `{{1}}..{{5}}` template preview/substitution, and Neutral Obsidian `#17181b`/`#1c1c22` surfaces.
  4. **Surface B & C — `WeddingBroadcastView.tsx` & `WeddingContactsView.tsx`:**
     - `WeddingBroadcastView.tsx`: wired `WeddingReadOnlyGuard` + `effectiveReadOnly`, `"Pending RSVP · Non-Opted-Out"` Dashboard preset listener (`tharo:wedding-broadcast-preset`) + removable filter chip, full `dryRunPreview` invalidation, `AUTHENTICATION` -> `UTILITY` quick-template mapping, shared `localDateTimeInZoneToIso` scheduling with Quiet Hours advisory, anchored `Queue Official Invites` popover via `overflowWrapRef`, unique workspace DOM id, and scrubbed fake couple/gate/hex strings.
     - `WeddingContactsView.tsx`: added `editDirtyRef` + `TahoeConfirmPopover` discard guard, calm `WeddingStatusTheme` sub-tag badges with `+N` overflow pills, `isReadOnly` locks, inline calm `503` error notice, and `TahoeConfirmPopover` confirmation before applying AI Fuzzy Contact Cleaner fixes.
  5. **Surface D & E — `WeddingPaperTemplateEditor.tsx`, `WeddingSenderSetupPanel.tsx`, `WeddingTopBarViews.tsx` (`WeddingTemplatesView` & `WeddingConnectorsView`):**
     - Added 1-click **"Use Wedding Invite Cover"** (`/invite-cover-asset` + `theme_design` deep link), `<= 1024`-char & balanced/sequential `{{token}}` validation, `dirtyRef` discard confirmation, `<1024px` single-scroll fix, `meta_graph` sync toast, and Neutral Obsidian previews.
     - Mounted orphaned 3-tier `<WeddingSenderSetupPanel>` (with `isDirtyRef` background-refresh protection) inside `WeddingConnectorsView`, replaced fake KPI numbers (`6`, `"2 / 2"`) with dynamic state, scrubbed `CRM`/`triage`/`Gate 1 Filtered`/`Kabir`/`#111b21`/`dark:bg-white/[0.0*` hits, routed to `'chats'`, and enforced `isReadOnly`.
  6. **Surface F & G — Visual `Automate` Canvas (`WeddingAutomateCanvasView.tsx`, `WeddingWorkflowCanvas2D.tsx`, `weddingWorkflowTypes.ts`, drawers/inspectors, `WeddingAutomateView.tsx`) & `WeddingSuggestionsView`:**
     - Fixed cycle-safe Kahn topological `computeWeddingAutoLayout`, full client SSRF (`https://` public-only) & required-config diagnostics, `rightDrawerOffsetPx`-aware `handleFitView`, `focusNodeId` pan-to-error focus, `Delete`/`Backspace` multi-node removal, 2-finger pinch zoom, `isReadOnly` locks, and skipped/failed mobile step traces.
     - Fixed Quick Rules **1 toggle = 1 PATCH** (removed cascade reloads), derived live active-rules count, deduplicated workspace DOM id, removed retired digest/album/Ground Crew options, and matched Contextual Page Guide column count dynamically to `steps.length` in `WeddingSuggestionsView`.
- **Verification Results (Observed 2026-12-29):**
  - `kernel-os`: `npm run type-check` (`EXIT=0`), `npm run build` (`EXIT=0`), and all 5 backend suites passed via cached `tsx` (`testPhase1StreamlinedBackend.ts` 13/13, `testPhase82WeddingAutomate.ts`, `testPhase82bWeddingAutomateCanvas.ts`, `testPhase83DualModePipo.ts`, `testPhase84CoupleStoryAndContactCleaner.ts` — all `EXIT=0`).
  - `web`: `npx next typegen` (`EXIT=0`), `npx tsc --noEmit` (`EXIT=0`), `npm run build` (`EXIT=0`, Next.js 16.4.6 Turbopack, 19/19 static pages).
  - `ACTIVE_OS=wedding npm run verify:zone`: **PASSED (`EXIT=0`, `checked=32 files`)**.
  - Phase 5 UI hygiene & dead-endpoint scans across all Phase 5 `web/src/components/weds/**` files: `0` hits (`CLEAN_ZERO_HITS`, `DEAD_ENDPOINT_ZERO_HITS`).
  - Live interactive browser QA: not executed in this turn.

---

### Entry 052 — 2026-12-29 — Event Planner OS Phase 6: Host View (21-Toggle Wiring), Guest Portal (`Slice H2/H4` 3-Mode Hero, 4-State `/g/<token>` RSVP & Retired Cleanup), Vendor Links & Final Pre-Deploy Gate

- **Who:** Ronak + AI Coding Assistant
- **Base Commit:** `284d120` (`develop`, local commit only — **NO `git push`**)
- **Isolation:** Strictly inside Wedding writable scope (`kernel-os/src/wedding/**`, `web/src/components/weds/host/**`, `web/src/components/weds/guest/{guestHeroTypes.ts,useHeroMediaRefresh.ts,GuestVideoHero.tsx,GuestImageDeckHero.tsx,PublicInviteExperience.tsx,GuestBottomNavShell.tsx,EnterCelebrationLoginCard.tsx,GuestHomeView.tsx,GuestTimetableView.tsx,GuestVenueView.tsx,GuestMyInfoSheet.tsx,GuestIdMaskingModal.tsx,GuestMomentsView.tsx,useGuestPortalData.ts}`, `web/src/components/weds/shared/consumerHelpers.ts`, `web/src/app/weds/**`, `web/src/weds/**`, `web/public/weds-sw.js`, `WEDDING_CHANGELOG.md`). **0 edits to Zone 1A (`salon`, `salon_shell`, `globals.css`, `tharo-platform.css`), 0 edits to Zone 1B frozen renderer (`web/src/components/weds/themes/**`, `WeddingEnvelopeSeal.tsx`, `ThemeCoverLoader.tsx`, `web/src/components/weds/guest/royal-haveli/**`), and 0 edits to `.agents/rules/**`.**
- **What Changed:**
  1. **Backend Surgical Additions (`kernel-os/src/wedding/routes/index.ts`, `guestPortalRoutes.ts`):**
     - `GET /api/wedding/:slug/public-invite`: resolved neutral `hero` (`video | image_carousel | web_theme`) via `resolveInviteHeroForHousehold(..., { isPublicNeutral: true })` and exposed `lifecycleStatus`, `completedAt`, plus completion-scoped `officialAlbumUrl` / `officialAlbumLabel` (exposed only when `lifecycleStatus === 'completed'`).
     - `GET /api/wedding/guest/portal/:slug/g/:accessToken`: allowed `officialAlbumUrl` / `officialAlbumLabel` when `wedding.lifecycleStatus === 'completed'` while keeping unverified active passes `null`.
     - `GET /api/wedding/:slug/caterer`: exposed aggregate `totalVipPax` and `totalVvipPax` counters inside `summary` (zero guest PII).
  2. **Host View Overhaul (`web/src/components/weds/host/**`, `consumerHelpers.ts`, `[slug]/host/page.tsx`, `wedding.css`):**
     - Wired all **21 `DEFAULT_HOST_PERMISSIONS` keys** (`showGuestsTab`, `allowHostCallPrimaryContact`, `showGuestDietary`, `showGuestTierAndTags`, `showGuestArrivalRoomBadges`, `showSojournArrivals`, `showSojournRooms`, `showSojournDriverCall`, `showSojournCheckInKey`, `showSojournHamper`, `showEventsTab`, `showEventsHeadcount`, `showEventsDressCodeWayfinding`, `showSupportTab`, `showSupportGuestIssues`, `allowHostLogIssue`, `showDashboardRsvpKpis`, `showDashboardRoomsKpi`, `showDashboardArrivalsKpi`, `showDashboardLiveCeremony`, `showDashboardRecentUpdates`) with dynamic tab gating, swipe clamping, adaptive `.weds-host-dock-grid` columns, and auto-fallback when tabs/sub-tabs are disabled.
     - Fixed **Screenshot Bug #1** (`formatHostFeedActor` prevents duplicate `(Planner)` suffix on `"Riya Kapoor (Lead Planner)"`), fixed **Screenshot Bug #2** (removed redundant peeking banner card in `HostDashboardTab` while surfacing dates cleanly in the sticky header), enforced `HOST_PORTAL_DISABLED` (`403`) state, and masked individual pending member names on UI when `hidePendingGuestNames` is active.
     - Wired `wedding.hostSupportDirectory` into `buildHospitalityEntries`, Welcome Hamper status pills (`formatHostHamperLabel`), ceremony `dressColorSwatches` + safe `https://` Google Maps links, Support `issuesSummary` feed + `"Log Family Concern"` (`HostLogIssueSheet` -> `POST /host/weddings/:id/issues`), live SSE status pill + 20s disconnect fallback polling + `401`/`403` retry stop + updated SSE listeners (`wedding.updated`, `room.hamper_updated`, `host.permissions_updated`, `issue.updated`; removed retired listeners), live `EN`/`हिन्दी` toggle via `useWeddingLocale()`, `HostCoupleStorySheet` (`myAccess` & `hostSideIsolation`), `>= 44×44px` touch targets across Host primitives/cards, and `purgeAllWeddingClientCaches` Host sign-out.
  3. **Guest Portal (`Slice H2/H4` Hero, 4-State `/g/<token>`, Cleanup, PDF & SW Cache Wipe):**
     - Added sibling components **`guestHeroTypes.ts`**, **`useHeroMediaRefresh.ts`** (`(expiresInSeconds - 180) * 1000` 30m refresh timer, error retry cap `<= 2`, calling `/hero-media-refresh` or `/public-invite`), **`GuestVideoHero.tsx`**, and **`GuestImageDeckHero.tsx`**, dispatched in `PublicInviteExperience.tsx` strictly BEFORE the untouched frozen `web_theme` renderer.
     - Fixed `web/src/app/weds/g/[token]/page.tsx` 404 bug (`!cover || !tokenData`, supporting `household: null` / `isPostRsvpAutoGeneral`), forwarded `tokenHero`, `rsvpFieldPolicy`, `lifecycleStatus`, `officialAlbumUrl`, `officialAlbumLabel` across `[slug]/page.tsx`, `[slug]/g/[token]/page.tsx`, and `g/[token]/page.tsx`, and added `generateMetadata` (`referrer: 'no-referrer'`, `robots: noindex/nofollow`, couple-only OG/Twitter) on those routes + `[slug]/layout.tsx`.
     - Implemented 4-state `/g/<accessToken>` flow in `PublicInviteExperience.tsx` + `GuestMyInfoSheet.tsx`: State 1 (`lifecycleStatus === 'completed'` neutral thank-you + `https://` official album link), State 2 (`isPostRsvpAutoGeneral` OTP lock), State 3 (`pendingRsvpAllowed` identity check + atomic `POST /guest/portal/:slug/g/:token/decline` with `409` handling + 1-shot `rsvpFieldPolicy` RSVP sheet), and State 4 (`GuestMyInfoSheet` enforcing `resolveFrontendRsvpFieldPolicy` and calling `purgeAllWeddingClientCaches` on sign-out).
     - Hard-removed `Moments` / `Table QR` / `Blessings` / `Games` / `Crew` from active UI (`GuestBottomNavShell` 4-slot `grid-cols-4` dock, `useGuestPortalData` SSE, `EnterCelebrationLoginCard`, `GuestHomeView`, `GuestTimetableView`, `GuestVenueView`, `GuestMomentsView` `activeTab` fix, `[slug]/moments`, `[slug]/upload`, and `crew/**` routes cleanly redirecting to Guest Home). Refactored `GuestIdMaskingModal.tsx` to reuse `rasterizeIdPdfToFlatImages` and updated `web/public/weds-sw.js` (`tharo-weds-shell-v2`, bypassing CacheStorage for all navigations/documents/auth/tokenized paths).
  4. **Vendor Desk Links & Locales (`caterer/page.tsx`, `hotel/page.tsx`, `en.json`, `hi.json`):**
     - `caterer/page.tsx`: replaced Tailwind `dark:` classes with explicit Neutral Obsidian `#131316`/`#14151a`/`#17181b` `nightMode` palette, added Serving Format calculator (`Individual ÷1`, `Communal Platter ÷N`, `Timed Sittings`) strictly on `attendingCount`, and displayed aggregate `VIP` / `VVIP` cards.
     - `hotel/page.tsx`: applied explicit Neutral Obsidian `nightMode` palette, added Key Handover & Welcome Hamper KPIs, bumped desktop ID button to `min-h-[44px]`, and wired live Welcome Hamper `<select>` calling `PATCH /:slug/hotel-desk/rooms/:roomId/hamper`.
     - Added all Phase 6 Host/Guest/Vendor translation keys cleanly to `en.json` and `hi.json`.
- **Verification Results (Observed 2026-12-29):**
  - `kernel-os`: `npm run type-check` (`EXIT=0`), `npm run build` (`EXIT=0`).
  - **10/13 Active Backend Suites PASSED (`EXIT=0`):** `testPhase1StreamlinedBackend.ts` (13/13), `stressTestWeddingBackend.ts` (Suites 1–17.12v), `testPhase8bOcrAndHotelPack.ts` (Suite 20v), `testPhase82WeddingAutomate.ts` (Suite 22v), `testPhase83DualModePipo.ts` (Suite 23v), `testPhase84CoupleStoryAndContactCleaner.ts` (Suite 24v), `testPhase85CashfreeBilling.ts` (Suite 25v), `testPhase82bWeddingAutomateCanvas.ts` (Suite 26v), `src/scripts/testP2ScaleAndWeddingBridge.ts`, `src/scripts/testMultiNumberInvitesAndCoexOnboarding.ts`. *(Remaining 3 older scripts — `testPhase5CrewPwa.ts`, `testSlice42LiveControl.ts`, `testPhase81MetaSenderAndFlows.ts` — exited 1 at line 1 OTP setup with `403 PLANNER_NOT_FOUND` due to Entry 046 `requestWeddingOtp` hardening; left untouched.)*
  - `web`: `npx next typegen` (`EXIT=0`), `npx tsc --noEmit` (`EXIT=0`), `npm run build` (`EXIT=0`, Next.js 16.4.6 Turbopack, 19/19 static pages).
  - `ACTIVE_OS=wedding npm run verify:zone`: **PASSED (`EXIT=0`, `checked=45 files`)**; `en.json` ↔ `hi.json` parity: **`641 / 641` (`0` missing)**; Phase 6 hygiene & frozen Zone 1A/1B working-tree diff: **`0` hits / `0` violations**.
  - Live interactive browser QA: not executed in this turn.
  - **Suite 21v Follow-Up (2026-12-29):** Aligned `testPhase81MetaSenderAndFlows.ts` fixture with Entry 046 planner lock (`WeddingAgency` + `WeddingUser` seed, `WEDDING_DEV_AUTH_BYPASS = 'false'`, retired Phase 1 route checks for `host-digest`, `crewOfflineRoutes`, and `table-qr` asserted as `404` with `[RETIRED-PHASE-1]`) — **PASS (`EXIT=0`)**, `kernel-os` `type-check` (`EXIT=0`), `verify:zone` (`EXIT=0`).

---

## Entry 053 — 2026-12-30 — `All Weddings` Add/Edit Drawer Overhaul (`Wedding Type` Dropdown, Dynamic `Dietary Options` Multi-Select, Non-Destructive `PATCH` & Zero Hardcodes)

- **Who:** Ronak + AI Coding Assistant
- **Base Commit:** `5d077d6` (`develop`, local commit only — **NO `git push`**)
- **Isolation:** Strictly inside Wedding writable scope (`kernel-os/src/wedding/**`, `web/src/components/weds/planner/**`, `WEDDING_CHANGELOG.md`). **0 edits to Zone 1A (`salon`, `salon_shell`, `globals.css`, `tharo-platform.css`), 0 edits to Zone 1B frozen theme renderer, and 0 edits to `.agents/rules/**`.**
- **What Changed:**
  1. **Backend Schema, Slug & Non-Destructive Portfolio Contracts (`kernel-os/src/wedding/models/Wedding.ts`, `services/authService.ts`, `services/weddingPortfolioService.ts`, `routes/plannerRoutes.ts`):**
     - Added `dietaryPresets: string[]` to `IWedding` / `WeddingSchema` alongside legacy `dietaryPreset` compatibility (`normalizeDietaryPresetsInput`, `inferLegacyDietaryPresetEnum`, `buildRsvpDietaryConfigFromLabels`).
     - Extended `RESERVED_WEDDING_SLUGS` in `authService.ts` with `'caterer'`, `'hotel'`, `'moments'`, and `'upload'`.
     - Updated `POST /planner/weddings` to validate explicit slugs upfront (`409 SLUG_ALREADY_TAKEN` on collision, `400 RESERVED_SLUG` on invalid/reserved slugs), honor explicit `dietaryPresets: []` or multi-select arrays without legacy preset overrides, and avoid spawning hosts unless explicitly submitted.
     - Updated `PATCH /planner/weddings/:weddingId` to support safe `subdomainSlug` edits (self-exclusion `_id: { $ne: wedding._id }`, invalidation of both old and new `wed:slug:*` Redis cache keys, `409` / `400` codes preserved), persist `dietaryPresets: string[]`, and keep omitted fields (`sacredCrest`, `venueSetting`, `tonePackKey`, `hostPermissions`, `hostSupportDirectory`, and existing `Host` users) untouched.
  2. **Dynamic `Dietary Options` Multi-Select & Unified `All Weddings` Drawers (`WeddingDietaryMultiSelect.tsx`, `WeddingPortfolioCard.tsx`, `WeddingPortfolioView.tsx`):**
     - Created `WeddingDietaryMultiSelect.tsx` using a portaled macOS 26 Tahoe menu (`TAHOE_GLASS_MENU_SURFACE`, `visualViewport` flip, `Escape`/outside dismiss, `role="combobox"`/`role="listbox"`, `#80ef80` mint hover, inline `Add dietary option` input + `Add` button with `Enter`, case-insensitive deduplication, zero hardcoded menu presets) populated dynamically from `agency.catalogs.dietaryOptions`, existing agency weddings, and in-session additions.
     - Unified `WeddingPortfolioView.tsx` Add & Edit drawers via shared `buildWeddingFormBlocks(mode: 'create' | 'edit')`: replaced the segmented `Format` pill with full-width `<SalonSelect required hoverHighlightTone="mint">` **`Wedding Type`** (unselected `"Select wedding type"` on Add), replaced hardcoded dietary pills with `<WeddingDietaryMultiSelect />`, removed **Venue Setting**, **Sacred Crest Line**, **First Family Host**, and **Greeting Tone Pack** (`sacredCrest` & `tonePackKey` remain editable in `Setup -> Theme & Invite Card` via `PlannerThemeDesignTab.tsx`; hosts in `Setup -> Host Portal`), simplified `Advanced` strictly to `Custom URL Slug` with live wrapping link preview + inline reserved/duplicate validation, added `TahoeConfirmPopover` dirty-form discard guard + `WeddingReadOnlyGuard` wrappers, and scrubbed sample names/cities/placeholders across `WeddingPortfolioView.tsx` and `WeddingPortfolioCard.tsx`.
  3. **Expanded Backend Tests (`kernel-os/src/wedding/scripts/testWeddingPortfolioOverhaul.ts`):**
     - Added Suite 6 verifying `dietaryPresets: []` empty creation, case-insensitive multi-select dedupe + `rsvpConfig` sync, no unintended host auto-creation, reserved/duplicate `POST` & `PATCH` slug validation (`self` allowed vs `409`/`400`), and non-destructive `PATCH` preservation of `sacredCrest`, `venueSetting`, `hostPermissions`, and `hostSupportDirectory`.
- **Verification Results (Observed 2026-12-30):**
  - `kernel-os`: `npm run type-check` (`EXIT=0`), `npm run build` (`EXIT=0`).
  - Backend Suites: `testWeddingPortfolioOverhaul.ts` (Suites 1–6), `testPhase1StreamlinedBackend.ts` (13/13), `testPhase85CashfreeBilling.ts` (Suite 25v), and `stressTestWeddingBackend.ts` (Suites 1–17.12v) — all **PASS (`EXIT=0`)**.
  - `web`: `npx next typegen` (`EXIT=0`), `npx tsc --noEmit` (`EXIT=0`), `npm run build` (`EXIT=0`, Next.js 16.4.6 Turbopack, 19/19 static pages).
  - `ACTIVE_OS=wedding npm run verify:zone`: **PASS (`EXIT=0`)**; `en.json` ↔ `hi.json` parity (`641 / 641`, `0` missing); `All Weddings` hygiene scan (`0` matches).
  - Live interactive browser QA: not executed in this turn.

---

## Entry 054 — 2026-12-30 — Fix Wedding `by-slug` Route Shadowing, Demo/Draft Caterer & Hotel Token Access, Dev SSR Bypass & Prod API Fallback

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside Wedding writable scope (`kernel-os/src/wedding/**`, `web/src/weds/lib/serverSession.ts`, `web/src/app/weds/[slug]/calendar.ics/route.ts`, `WEDDING_CHANGELOG.md`). **0 edits** to Zone 1A (`salon`, `salon_shell`), `.agents/rules/**`, `globals.css`, or `web/src/proxy.ts`.
- **Root Causes Found & Fixed:**
  1. **Shadowed `GET /planner/weddings/by-slug/:slug` + missing `GET /planner/weddings/:weddingId` (`kernel-os/src/wedding/routes/plannerRoutes.ts`):** `router.use('/weddings/:weddingId', ...)` was mounted above `router.get('/weddings/by-slug/:slug', ...)`, matching `weddingId = "by-slug"` and always returning `404 {"error":"Wedding not found."}` even immediately after creating a wedding in `All Weddings`. Moved `/weddings/by-slug/:slug` above the `:weddingId` middleware, guarded `weddingId === 'by-slug'`, and added `GET /weddings/:weddingId`.
  2. **Demo & Draft SSR Dev Bypass Gap (`kernel-os/src/wedding/middleware/weddingAuth.ts`, `routes/index.ts`, `routes/guestPortalRoutes.ts`):** `resolvePlannerSessionFromRequest` lacked the `isLocalPlannerDevBypassEnabled()` -> `resolveLocalDevPlannerBypassUser()` fallback used by `requireWeddingPlanner`. SSR fetches from `[slug]/layout.tsx` (`fetchPublicInviteServer`), subdomains, or requests without/with pre-restart `wed_planner_sid` cookies hit `404` on Demo/Draft `public-invite`, `session`, `calendar.ics`, and `hotel-desk` / `caterer` pages -> Next.js rendered `"Wedding Not Found"`. Added opt-in `{ allowLocalDevBypass: true }` gated strictly by `isLocalPlannerDevBypassEnabled()` (`false` in prod and when `WEDDING_DEV_AUTH_BYPASS=false`) and `isDemo || status === 'draft'` Demo preview checks while keeping real active Guest Portal auth untouched.
  3. **Caterer & Hotel Desk Vendor Token Check Order (`kernel-os/src/wedding/routes/index.ts`):** `handleCatererSheetGet` and `resolveScopedHotelDeskAccess` blocked `isDemo || status === 'draft'` before checking active cryptographic vendor `?t=<token>` params, causing shared vendor links without planner cookies to fail with `404 Wedding not found.`. Now timing-safe active token verification runs first while preserving `404` on invalid/missing tokens for Demo/Draft weddings.
  4. **Non-Fatal Hero Media Signing (`kernel-os/src/wedding/services/heroResolverService.ts`):** Wrapped `signVideo` and `signSlides` R2 presigning calls in `try/catch` so missing/failed storage keys degrade cleanly to `web_theme_fallback` instead of crashing `/:slug/public-invite` (`400` -> `Wedding Not Found`).
  5. **Production SSR Kernel API URL Fallback (`web/src/weds/lib/serverSession.ts`, `web/src/app/weds/[slug]/calendar.ics/route.ts`):** Updated fallback from `'http://localhost:5000'` to `process.env.NODE_ENV === 'production' ? 'https://api.tharo.tech' : 'http://localhost:5000'`.
- **Verification Results (Observed 2026-12-30):**
  - `kernel-os`: `npm run type-check` (`EXIT=0`), `npm run build` (`EXIT=0`), `npm test` (`38/38` suites `EXIT=0`).
  - Wedding Backend Suites (`testWeddingPortfolioOverhaul.ts` including new `by-slug`, `by-id`, and unauthenticated draft caterer token checks; `testPhase1StreamlinedBackend.ts`; `testPhase8bOcrAndHotelPack.ts`; `testPhase84CoupleStoryAndContactCleaner.ts`; `testPhase81MetaSenderAndFlows.ts`; `testPhase82WeddingAutomate.ts`; `testPhase82bWeddingAutomateCanvas.ts`; `testPhase83DualModePipo.ts`; `testPhase85CashfreeBilling.ts`; `stressTestWeddingBackend.ts` Suites 1–17.12v): **PASS (`EXIT=0`)**. *(Retired Phase 1 script `testSlice42LiveControl.ts` failed on Entry 046 `PLANNER_NOT_FOUND`, not touched.)*
  - `web`: `npx next typegen && npx tsc --noEmit && npm run build` — **PASS (`EXIT=0`, Next.js 16.4.6 Turbopack)**.
  - Live dev HTTP check (`localhost:3000` -> `localhost:5000`): Demo SSR Caterer without cookie (`200`), real wedding create -> `by-slug` (`200`) -> `by-id` (`200`) -> `overview` (`200`) -> Caterer API/SSR (`200`) -> Draft valid Caterer API/SSR (`200`) -> cleanup delete (`200`).
  - `ACTIVE_OS=wedding npm run verify:zone` & `git diff --check`: **PASS (`EXIT=0`)**.

---

## Entry 055 — 2026-12-30 — Canonical Status Taxonomy, 18 Cross-Domain Fixes & Isolated Wedding Settings Demo Data (`Load / Reset / Clear`)

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside Wedding OS writable scope (`kernel-os/src/wedding/**`, `kernel-os/src/core/pipo/wedding/**`, `web/src/components/weds/**`, `web/src/app/weds/**`, `web/src/weds/locales/**`, `WEDDING_CHANGELOG.md`). **0 edits** to Zone 1A (`salon`, `salon_shell`, `globals.css`, `tharo-platform.css`), Zone 1B (frozen `web_theme` renderer), or `.agents/rules/**`.
- **Track A — Canonical Status Taxonomy & Cross-Domain Fixes:**
  1. **Shared Canonical Mappers (`kernel-os/src/wedding/utils/weddingStatusCanonical.ts`, `web/src/components/weds/shared/weddingStatusCanonical.ts`):** Established single source of truth for 3-state RSVP (`confirmed` / `declined` / `pending` with Option A household rollup and zero `partial`/`maybe`), Ceremony lifecycle (`scheduled` / `live` / `delayed` / `completed`), Rooms (`available` / `draft_assigned` / `published` / `checked_in` / `maintenance` where `maintenance` never gets masked by `keyHandedOver`), `needsRoom`/`needsPickup` (`Not Set` instead of `Pending RSVP`), Hampers (`not_needed` / `pending` / `packed` / `placed_in_room` / `handed_over`, authoritative on `Room`), Pickups (`scheduled` / `en_route` / `picked_up` / `dropped` including `dropped` in completed counts), Issues (`open` / `in_progress` / `resolved`), Contacts (`In Wedding` / `Not Added`), Templates (`Draft` / `Pending Meta` / `Approved` / `Rejected`), and Campaigns (`Failed > Paused > Queued > Sending > Sent > Cancelled > Demo`).
  2. **Backend Fixes (`householdImportExportService.ts`, `roomAllocatorService.ts`, `pickupClusterService.ts`, `authService.ts`, `guestPortalRoutes.ts`, `hostRoutes.ts`, `routes/index.ts`, `inboundReplyService.ts`, `messagingOrchestrator.ts`, `plannerRoutes.ts`, `weddingAutomationService.ts`, `weddingWorkflowService.ts`, `weddingGuestConciergeService.ts`, `weddingPipoTools.ts`, `weddingPipoCopilotService.ts`):** Normalized legacy `'maybe'` writes inside `submitGuestRsvp` to `'pending'`, moved canonical imports to module scope in `hostRoutes.ts`, added `declined` counts on `perCeremonyMap` alongside backward-compatible `cancelled`, fixed CoEx `history` sync `InboundReply.create` scope (`val?.metadata?.phone_number_id`), removed `host_daily_digest` execution paths (short-circuited in both `weddingAutomationService.ts` and `weddingWorkflowService.ts`), aligned `POST /ceremonies` `servesBar`/`barDisabled` symmetry, replaced raw `${h.rsvpStatus.toUpperCase()}` leak in Pipo Copilot, gated `isDemo` contact flags behind `demoModeAvailable`, and enforced `hidePrivateVenuesUntilRsvp` per ceremony.
  3. **Frontend Planner, Comms, Automate, Host, Guest & Vendor Alignment:** Updated `WeddingCeremoniesView.tsx` (`Link On`/`Link Off`, `Completed` toast, `pureVegOnly` preservation), `WeddingRoomsView.tsx` (`maintenance` precedence + canonical labels + `hamperFilter` count + 5-state `<SalonSelect>` replacing destructive boolean toggle), `PlannerHouseholdsTab.tsx` (3-state RSVP filter/KPI/badges w/ inline `· x/y`, `'Not Set'`), `WeddingPlannerHubView.tsx` (canonical `dropped`/`checked_in`/`doesHouseholdNeedRoom` + `tharo:wedding-demo-updated` refresh listener), `WeddingPortfolioView.tsx` (`Live`), `WeddingPortfolioCard.tsx` (`Selected`), `WeddingStatusTheme.ts`, `weddingLifecycle.ts`, `WeddingBroadcastView.tsx` (`normalizeCampaignStatusLabel().label`), `WeddingTopBarViews.tsx` (canonical template labels & teal icon squircle), `WeddingContactsView.tsx` (`In Wedding`/`Not Added`), `WeddingChatsView.tsx`/`WeddingFamilyDrawer.tsx`/`useWeddingChats.ts`/`WeddingComposerQuickBar.tsx` (canonical 3-state RSVP + `c?.state` replacing dead `c?.liveState`), `WeddingAutomateRuleInspector.tsx`/`WeddingWorkflowNodeInspector.tsx`, `hostViewModel.ts`/`HostTabViews.tsx`, `PublicInviteExperience.tsx` (`not_needed` stay + removed `maybe`), `GuestMyInfoSheet.tsx` (explicit `pending` init, `No Preference` meal opt-out, zero `dietaryTags` on declined members), `caterer/page.tsx` (`Declined`/`Confirmed`/`Backup Venue`), and `hotel/page.tsx` (default `not_needed` hamper).
  4. **Locales (`en.json` & `hi.json`):** Symmetrically aligned RSVP, key handover, hamper, caterer declined, and demo-data keys (`651 / 651`, `0` missing).
  5. **Dead Code Removal:** Deleted unused `web/src/components/weds/planner/WeddingLiveControlView.tsx` (`0` external imports).
- **Track B — Isolated Wedding Settings Demo Data Controls:**
  1. **Backend (`demoWeddingSeeder.ts`, `plannerRoutes.ts`):** Added `POST /api/wedding/planner/demo/load`, `DELETE /api/wedding/planner/demo`, and full cascade `clearDemoWeddingForAgency(agencyId)` while preserving real client weddings and non-demo contacts. Removed retired `MediaPost`/`WeddingGame`/`CrewPass` seeding and `gameCount < 4` guard; demo wedding now seeds 5 ceremonies (`1 completed`, `1 live`, `3 scheduled`), 40 households (zero `partial`/`maybe`), 16 rooms (with `checked_in`, `maintenance`, independent `hamperStatus`), 6 pickups, 4 guest issues, demo contacts, and active automation rules (zero `host_daily_digest`).
  2. **Frontend (`WeddingDemoDataPanel.tsx`, `WeddingUtilityRail.tsx`, `WeddingMobileDock.tsx`):** Added `Demo Data` submenu flyout (`w-[308px]`) on Desktop Settings rail and `Demo Data` card in Mobile/Tablet Profile view (zero buttons in `All Weddings` toolbar), gated by `demoModeAvailable`, `super_admin`, `TahoeConfirmPopover` on Reset/Clear, in-flight lock, and `tharo:wedding-demo-updated` portfolio refresh.
- **Verification Results (Observed 2026-12-30):**
  - `kernel-os`: `npm run type-check` (`EXIT=0`), `npm run build` (`EXIT=0`).
  - `web`: `npx next typegen && npx tsc --noEmit && npm run build` (`EXIT=0`, Next.js 16.4.6 Turbopack).
  - Backend Suites: `testStage2CanonicalAndDemo.ts`, `testPhase1StreamlinedBackend.ts` (13/13), `testWeddingPortfolioOverhaul.ts` (6/6), `testPhase81MetaSenderAndFlows.ts` (`21v`), `testPhase82WeddingAutomate.ts` (`22v`), `testPhase82bWeddingAutomateCanvas.ts` (`26v`), `testPhase83DualModePipo.ts` (`23v`), `testPhase84CoupleStoryAndContactCleaner.ts` (`24v`), `testPhase85CashfreeBilling.ts` (`25v`), `testPhase8bOcrAndHotelPack.ts` (`20v`), `stressTestWeddingBackend.ts` (Suites 1–17.12v), and `testP2ScaleAndWeddingBridge.ts` — all **PASS (`EXIT=0`)**.
  - `en.json` ↔ `hi.json` parity (`651 / 651`, `0` missing), `ACTIVE_OS=wedding npm run verify:zone` (`EXIT=0`), `git diff --check` (`EXIT=0`).

---

## Entry 056 — 2026-12-30 — WhatsApp Split Drawer, Floating Guest Issues, Dashboard Header Cleanup, Dynamic Popover Carets & Live Issues Notification Hydration (Run 1)

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside Wedding writable scope (`kernel-os/src/wedding/**`, `web/src/components/weds/**`, `web/src/weds/locales/**`, `WEDDING_CHANGELOG.md`). **0 edits** to Zone 1A (`salon`, `salon_shell`, `TahoeAnchoredPopover.tsx`, `NotificationDrawer.tsx`, `SalonWhatsAppSideDrawer.tsx`, `globals.css`, `tharo-platform.css`), Zone 1B (frozen `web_theme`), or `.agents/rules/**`.
- **Changes Delivered:**
  1. **Agency-Scoped Issues API (`kernel-os/src/wedding/routes/plannerRoutes.ts`):** Added RBAC-scoped `GET /api/wedding/planner/issues` (`?weddingId=&limit=120`) and enriched `GET /weddings/:weddingId/issues` with a single batched `Household` lookup for `familyName`, normalized string IDs, and `resolvedAt: null`.
  2. **Right-Side Wedding WhatsApp Split Drawer (`WeddingWhatsAppSideDrawer.tsx`, `WeddingChatsView.tsx`, `WeddingHeader.tsx`, `WeddingAppShell.tsx`):** Added circular WhatsApp/Chat toggle between `Search` and `Pipo AI` (`[Issues + badge] [Wallet] [Sparkles] [Search] [WhatsApp Chat] [Pipo AI] [Bell + badge]`). Reuses `WeddingChatsView` (`compactDrawerMode`) with exact `All | Unread | Unlisted | Done` tabs, single-pane list/thread + always-visible back arrow, floating Family Drawer, single-instance unmount guard when full `Chats` tab is active, mutual exclusion (`WhatsApp Split Drawer` XOR `Pipo AI`), zero `"Expand to Full Chats"`, and zero Salon copy.
  3. **Floating Guest Issues Beside Docked Panels (`WeddingGuestIssuesPanel.tsx`):** Refactored to non-dimming, zero-blur floating overlay positioned flush left of whichever docked panel is open (`none` / `pipo` / `whatsapp`) on `>= 1024px` (full-height on mobile). Capture-phase `Escape` closes `deleteTarget` confirm first, then floating `Guest Issues` before any docked drawer. Deep-link scroll Effect waits on `issues` / `loading` so cross-wedding jumps with identical list lengths still scroll & pulse reliably.
  4. **Dashboard Header Cleanup & IST Countdown (`WeddingPlannerHubView.tsx`):** Removed `Edit Widgets` completely, moved `Refresh` immediately right of the active wedding selector dropdown, and added a client-clock (`countdownClockMs`) venueTimezone/`Asia/Kolkata` countdown pill on the right (`1 day to go` / `N days to go` / `Live today` / `Day X of Y` / `Completed`, hidden when no wedding is selected or dates are missing/invalid).
  5. **Dynamic Popover Caret Alignment (`WeddingAnchoredPopover.tsx`):** Forked Wedding-owned popover observing `anchorEl`, `anchorEl.parentElement`, and `document.body` via `ResizeObserver` plus transition-tracking `rAF` loop (260ms) and corner-radius caret clamping (`21px` inset), fixing the `Wallet` hover-expansion caret drift. Migrated `WeddingHeader.tsx`, `WeddingCommandSearchModal.tsx`, `WeddingChatsView.tsx`, `WeddingComposerQuickBar.tsx`, and `WeddingCeremoniesView.tsx`.
  6. **Live Notification Center `Issues` Tab Hydration (`useWeddingNotifications.ts`, `weddingNotificationGrouping.ts`, `WeddingNotificationDrawer.tsx`):** Dual-hydrated from `GET /planner/notifications?limit=30` + `GET /planner/issues?limit=120` (skipping `issue.*` from ActivityLog so DB records stay authoritative), deduped strictly by `issueId` on live SSE (`wed_iss_${issueId}`), replaced invalid `'low'` priority with `isResolved?: boolean` (keeping `priority` strictly `'normal' | 'high' | 'urgent'`), forced `resolved` issues `read: true` (0 Bell unread inflation) with muted slate check squircle and `opacity-75`, and sorted active issues above resolved history inside the `Issues` tab while keeping `All` strictly chronological.
  7. **Locales (`en.json`, `hi.json`):** Added 6 symmetric keys (`countdown_day_to_go`, `countdown_days_to_go`, `countdown_live_today`, `countdown_day_of`, `countdown_completed`, `label_whatsapp_split_drawer`).
- **Verification Results (Observed 2026-12-30):**
  - `kernel-os`: `npm run type-check` (`EXIT=0`).
  - `web`: `npx tsc --noEmit` (`EXIT=0`) after replacing `'low'` with `isResolved?: boolean`.
  - `ACTIVE_OS=wedding npm run verify:zone`: **PASS (`EXIT=0`, `checked=16 files`)**.
  - `git diff --check`: **PASS (`EXIT=0`)**.
  - `en.json` ↔ `hi.json` parity: **PASS (`647 / 647`, `missHi: 0`, `missEn: 0`)**.
  - Hygiene greps: **PASS** (0 Salon copy / Expand button / blur backdrop / `Edit Widgets` on Dashboard).

---

## Entry 057 — 2026-12-30 — Remove `Auto-Cluster & Queue`, Upgrade Existing KPIs with Clickable Visuals & Add `S/M/L/XL` Dashboard `Guest Issues` Widget (Run 2)

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside Wedding writable scope (`kernel-os/src/wedding/**`, `web/src/components/weds/**`, `web/src/components/widgets/WeddingBentoWidgets.tsx`, `WEDDING_CHANGELOG.md`). **0 edits** to Zone 1A (`salon`, `salon_shell`, `WidgetCardContent.tsx`, `SalonKpiStrip.tsx`, `globals.css`, `tharo-platform.css`), Zone 1B (frozen `web_theme`), `.agents/rules/**`, or any KPI-free view (`WeddingCeremoniesView.tsx`, `WeddingBroadcastView.tsx`, `WeddingTopBarViews.tsx`, `WeddingAutomateCanvasView.tsx`, `WeddingAutomateView.tsx`, `PlannerThemeDesignTab.tsx`).
- **Changes Delivered:**
  1. **Safe `Auto-Cluster & Queue` Excision (`plannerRoutes.ts`, `pickupClusterService.ts`, `WeddingPickupsView.tsx`, `testPhase8bOcrAndHotelPack.ts`, `stressTestWeddingBackend.ts`):**
     - Removed `POST /api/wedding/planner/weddings/:weddingId/pickups/auto-cluster`, `autoClusterArrivalBatches`, and `autoClusterTravelBatches` while preserving 100% of shared `pickupClusterService.ts` helpers (`getPickupQueuesForWedding`, `createManualTravelBatch`, `assignHouseholdsToTravelBatch`, `deleteTravelBatch`, `updateTravelBatchStatus`, Crew Pass & offline sync helpers).
     - Removed `Wand2` import, `handleAutoCluster`, toolbar `Auto-Cluster` button, overflow menu item, Queue `Auto-Cluster All` button, and empty-state `Auto-Cluster Flights` button/copy in `WeddingPickupsView.tsx`; renamed `"Ready to Cluster"` → `"Ready to Assign"`.
     - Updated `testPhase8bOcrAndHotelPack.ts` and `stressTestWeddingBackend.ts` assertions to use `createManualTravelBatch` / `POST /pickups`.
  2. **Reusable Wedding KPI Micro-Visuals (`WeddingKpiVisuals.tsx`):** Added `WeddingClickableSegmentBar`, `WeddingOccupancyRing`, `WeddingHamperStepStrip`, `WeddingKeysMicroPill`, `WeddingAnimatedRouteTrack`, and `WeddingFlightRadarVisual` — pure inline SVG/CSS (`prefers-reduced-motion` aware), `0–100%` clamped (`NaN`-safe via `clampPct`), non-nested accessible `<button>` HTML, and `@container/kpi` responsive reflow.
  3. **Clickable KPI Upgrades (Existing KPI Views Only):**
     - **Households & RSVP (`PlannerHouseholdsTab.tsx`):** 3-state clickable proportional bar (`Conf` / `Pend` / `Decl`), inline SVG rings on `Confirmed`, `Pending`, and `Declined` (replacing static `Invite Tiers Active` card). Clicking any segment/card toggles exact 1:1 `rsvpFilter`.
     - **Rooms & Keys (`WeddingRoomsView.tsx`):** Clickable occupancy bar (`Alloc` / `Open` / pulsing `Maint`), `Allocated & Keys` card with occupancy ring + clickable `Keys` ratio pill (`statusFilter='checked_in'`), and `Welcome Hampers` card with responsive 2×2→4-step strip (`Pend › Pack › Room › Done` mapping 1:1 to `hamperFilter`, clearing competing filters).
     - **Pickups & Vehicles (`WeddingPickupsView.tsx`):** `Arrival/Departure Vehicles` aligned to active `directionBatches` with clickable stage segments (`Sched` / `Route` / `Picked` / `Done`), `Live Route Progress` with animated *Airport/Station ↔ Hotel* car track, `Flight Details Pending` with minimalist flight arc radar, and `Ready to Assign`.
     - **Contacts (`WeddingContactsView.tsx`):** Fixed always-`100%` phonebook ring by replacing with live clickable `Not Added` / `In Wedding` segment bar + accurate live rings.
  4. **Dashboard `Guest Issues` Widget (`WeddingGuestIssuesBentoWidget.tsx`, `useWeddingWidgets.ts`, `WeddingBentoWidgets.tsx`, `WeddingPlannerHubView.tsx`, `WeddingAppShell.tsx`, `WeddingGuestIssuesPanel.tsx`):**
     - Registered `wedding_guest_issues` (`sm`, `md`, `lg`, `xl`) with non-destructive one-time migration (`migrated_issues_v1`) preserving saved widget layouts.
     - All 4 sizes implemented (`S`: open count + pulsing urgent dot + 3-segment bar; `M`: `All | Open | Urgent` toggle + top 2; `L`: 6-category mini-bars + top 4 with hover/touch quick-actions + single `+` `Log Issue`; `XL`: `@[580px]` 2-column command view with status ring, clickable 6-category bars, scrollable feed, filter pills, and quick-actions).
     - Wired bidirectional loop-free `tharo:wedding-issues-updated` sync (`detail.source: 'panel' | 'widget'`) and `openCreateForm` forwarding on `tharo:wedding-open-issues`.
- **Self-Audit Fixes Caught & Resolved:**
  - Removed stale `activeWeddingId` omission in `WeddingPlannerHubView.tsx` `navigateSubTab` deps.
  - Added `[@media(pointer:coarse)]:flex` on widget row quick-actions so touch/tablet users can tap `Start`/`Resolve`.
  - Changed `WeddingHamperStepStrip` to `grid-cols-2 @[210px]/kpi:grid-cols-4` to prevent `360px` card crowding.
  - Changed `WeddingGuestIssuesBentoWidget` `XL` split from `lg:` to `@[580px]:` for smooth tablet/hybrid-laptop adaptation.
  - Removed unused `completedCount` memo in `WeddingPickupsView.tsx`.
- **Verification Results (Observed 2026-12-30):**
  - `kernel-os`: `npm run type-check` (`EXIT=0`).
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone`: **PASS (`EXIT=0`, `checked=15 files`)**.
  - Live `auto-cluster` code refs: **0**. KPI-free & frozen files modified: **0**.
  - `git diff --check`: **PASS (`EXIT=0`)**. `en.json` ↔ `hi.json`: **647 / 647 (`0` missing)**.

---

## Entry 058 — 2026-12-30 — Apple-Style Inverted Split-Flap Clock in Dashboard Header

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside Wedding writable scope (`web/src/components/weds/planner/WeddingFlipClock.module.css`, `web/src/components/weds/planner/WeddingFlipClock.tsx`, `web/src/components/weds/planner/WeddingPlannerHubView.tsx`, `web/src/weds/locales/en.json`, `web/src/weds/locales/hi.json`, `WEDDING_CHANGELOG.md`). **0 edits** to `kernel-os/**`, Zone 1A (`globals.css`, `tharo-platform.css`, `salon`, `salon_shell`), Zone 1B (`web_theme`), or `.agents/rules/**`.
- **Changes Delivered:**
  1. **3D Split-Flap Component & Scoped CSS (`WeddingFlipClock.tsx`, `WeddingFlipClock.module.css`):**
     - Built a compact hardware-accelerated 4-layer CSS split-flap clock (`560ms` top fold `0→-90deg` + bottom unfold `90→0deg` with `perspective(320px)`, `backface-visibility: hidden`, 1% edge-on opacity gate at `±90deg`, exact `50%`/`200%` digit split alignment, subtle overhead/seam shading, micro-unit tags `D`/`H`/`M`/`S`, and `@media (prefers-reduced-motion: reduce)` `120ms` opacity fallback).
     - **Inverted Polarity:** Renders matte dark bezel (`#242427→#131316`, `#f5f5f7` numerals, `#09090b` seam) in Light Mode, and brushed porcelain bezel (`#ffffff→#ececf0`, `#111113` numerals, `#d0d0d6` seam) in Dark Mode.
     - **Timezone & Countdown Modes (`countdown` default + `live` prop):** Reads `activeWedding.startDate`, `endDate`, `venueTimezone` (default `'Asia/Kolkata'`), and `status`/`lifecycleStatus`. Displays `DD|HH|MM` (`>= 24h`, compact `19px`/`17px` sizing for `>= 100` days), ticking `HH|MM|SS` (`< 24h`), live green dot + `Live · Day X of Y` during active weddings, static `00|00|00` + `Completed · <Date>` for completed/past weddings, and `NaN`-safe fallback to live zoned `HH|MM|SS` if dates are missing/invalid.
     - **Performance & Accessibility:** Pauses `1000ms` ticker while `document.hidden`, resyncs cleanly via `resyncSeq` on `visibilitychange` with zero burst flips, uses `role="timer"` + `aria-live="off"`, and keys `FlipDigitCard` cleanly by `${resetKey}` to eliminate initial/switch-wedding flicker.
  2. **Dashboard Header Wiring (`WeddingPlannerHubView.tsx`):** Replaced Run 1's plain text countdown pill (`computeWeddingCountdownLabel` / `countdownClockMs`) with `<WeddingFlipClock wedding={activeWedding} isDarkMode={isDarkMode} />` inside an `@container/wedhub` header (`flex-col @[700px]/wedhub:flex-row`) so opening Pipo AI or WhatsApp Split Drawer at `1024px` wraps smoothly without crushing the greeting. Mounted strictly when `activeWedding` exists.
  3. **Locales (`en.json`, `hi.json`):** Added 5 symmetric keys (`flip_clock_days_short`, `flip_clock_hours_short`, `flip_clock_mins_short`, `flip_clock_secs_short`, `flip_clock_aria_prefix`).
- **Self-Audit Fixes Caught & Resolved:**
  - Removed side-effecting `setTimeout` inside React 19 `setState` updater in `FlipDigitCard`, using explicit refs (`prevValueRef`, `flipSeqRef`) so StrictMode double-invocations never leak timers.
  - Added 1% keyframe opacity gates at `±90deg` to prevent 1px Chromium/WebKit edge-on flap slivers.
  - Scoped ticker `useEffect` dependencies to `[hasWedding, weddingKey]` instead of raw `wedding` object reference so background polls don't restart the clock interval.
  - Added synchronous `key={`${resetKey}-idx`}` remount on `FlipDigitCard` so switching weddings never flashes 1 frame of old digits.
  - Moved `dashboardHeaderRef` `ResizeObserver` `useEffect` below `activeWeddingId` declaration to resolve TDZ/TS2448/TS2454.
- **Verification Results (Observed 2026-12-30):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone`: **PASS (`EXIT=0`, `checked=5 files`)**.
  - `git diff --check`: **PASS (`EXIT=0`)**. `en.json` ↔ `hi.json`: **652 / 652 (`0` missing)**.
  - Frozen zone check: **0** edits to `kernel-os/**`, Zone 1A, Zone 1B, or `.agents/rules/**`.

---

## Entry 059 — 2026-12-30 — Single Apple-Style Header Summary Widget Across Households, Rooms, Pickups & Contacts

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside Wedding writable scope (`web/src/components/weds/planner/**`, `WEDDING_CHANGELOG.md`). **0 edits** to `kernel-os/**`, Zone 1A (`salon`, `salon_shell`, `SalonKpiStrip.tsx`, `globals.css`, `tharo-platform.css`), Zone 1B (`web_theme`), `.agents/rules/**`, or KPI-free views (`WeddingCeremoniesView.tsx`, `WeddingBroadcastView.tsx`, `WeddingTopBarViews.tsx`, `WeddingAutomateCanvasView.tsx`, `PlannerThemeDesignTab.tsx`).
- **Changes Delivered:**
  1. **Compact Header Summary Widget (`WeddingHeaderSummaryWidget.tsx`):**
     - Replaced the redundant 4-card `SalonKpiStrip` row across all 4 operational views with one crisp, opaque Apple HIG-compliant header summary card (`rounded-2xl`, `bg-white dark:bg-[#14151a]`, full-word clickable filter pills, `5px` segmented bar, clickable headline total reset, and optional secondary action chip).
     - Added a stationary top-right **`···`** (`MoreHorizontal`) corner trigger (`-top-2 -right-2`) opening a clean `WeddingAnchoredPopover` menu with **`Hide Widget`**. Hiding smoothly crossfades (`180ms` Apple ease-out / reduced-motion safe) into a **`Show Widget`** pill right inside the header slot; persisted independently per section via `tharo_wedding_header_widget_visible_${sectionKey}`.
  2. **Header Portal Slot (`WeddingPlannerHubView.tsx`, `PlannerLogisticsTab.tsx`):**
     - Removed the old global `Hide Widgets ^` button (`showKpiWidgets` / `toggleKpiWidgets`) and replaced it with a right-aligned `@container/wedhub` (`@[780px]/wedhub`) header portal slot `subHeaderWidgetSlot` shared cleanly into Households, Rooms, Pickups, and Contacts.
  3. **All 4 Views Upgraded with Full Unabbreviated Labels (`PlannerHouseholdsTab.tsx`, `WeddingRoomsView.tsx`, `WeddingPickupsView.tsx`, `WeddingContactsView.tsx`):**
     - **Households & CSV:** `Households` (`{total}`, `{members} member(s)`), clickable full words **`Confirmed`**, **`Pending`**, **`Declined`**.
     - **Rooms & Keys:** `Rooms` (`{total}`, `{properties} · {checkedIn} checked in`), clickable **`Allocated`**, **`Available`**, **`Maintenance`** (when `> 0`), plus **`Needs Room`** secondary pill.
     - **Pickups & Vehicles:** `Arrival Vehicles` / `Departure Vehicles` (`{directionBatches}`, `{total} total fleet`), clickable **`Scheduled`**, **`En Route`**, **`Picked Up`**, **`Dropped Off`**, plus **`Pending Flights`** secondary pill.
     - **Contacts:** `Phonebook` / `Demo Phonebook` (`{total}`), clickable **`Not Added`**, **`In Wedding`**.
     - Set `hasKpiRow: false` across all 4 views so tables reclaim full vertical canvas height; pruned unused KPI helper components from `WeddingKpiVisuals.tsx`.
- **Self-Audit Fixes Caught & Resolved:**
  - Verified `overflow-visible` on the `<header>` and `subHeaderWidgetSlot` so the `-top-2 -right-2` `···` trigger stays unclipped within `<header>` padding across all viewports.
  - Kept `metrics.draftCount` & `metrics.unfulfilledHampers` in `WeddingRoomsView.tsx` (used by `Publish Hidden` and filter disclosure), pruned only genuinely unused `hamper*` fields and `WeddingContactsView.tsx` unused `totalServerCount`.
- **Verification Results (Observed 2026-12-30):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone`: **PASS (`EXIT=0`, `checked=8 files`)**.
  - `git diff --check`: **PASS (`EXIT=0`)**.
  - Zero abbreviated labels, zero `<SalonKpiStrip` in upgraded views, zero edits to frozen/KPI-free files.

---

## Entry 060 — 2026-12-31 — Ceremonies Header Option 1B Caterer Link Split Pill & Plain Bento Status Badge

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside Wedding writable scope (`WeddingCeremoniesView.tsx`, `WeddingPlannerHubView.tsx`, `web/src/weds/locales/en.json`, `web/src/weds/locales/hi.json`, `WEDDING_CHANGELOG.md`). **0 edits** to `web/src/app/weds/caterer/**`, `kernel-os/**`, Zone 1A (`salon`, `salon_shell`, `globals.css`, `tharo-platform.css`), Zone 1B (`web_theme`), or `.agents/rules/**`.
- **Changes Delivered:**
  1. **Option 1B Split Pill in Ceremonies Top-Right Header (`WeddingPlannerHubView.tsx`, `WeddingCeremoniesView.tsx`):**
     - Added `'ceremonies'` to `subHeaderWidgetSlot` so the split pill renders flush top-right opposite `Ceremonies & Timetable` (`@[780px]/wedhub`) and wraps cleanly beneath the title on compact viewports without horizontal clipping.
     - Built the unified `rounded-xl` bento split pill (`bg-white dark:bg-[#17181b]`, 1px vertical hairline divider, `focus:z-10` focus rings, `.tahoe-touch-target` + `44px` coarse-pointer chevron hit target): left primary action opens the live Caterer Sheet in 1 click when enabled (`<a>`) or opens the popover to re-enable when disabled (`<button>`, preventing dead URL opens); right chevron trigger toggles `WeddingAnchoredPopover`.
  2. **Table Toolbar Cleanup (`WeddingCeremoniesView.tsx`):**
     - Removed all 3 Caterer buttons (`Open Caterer Sheet`, `Copy Link`, `Caterer` / `Enable Caterer Link` menu trigger) from the table toolbar, keeping the toolbar focused strictly on `[Filters] [Search] [Pagination] [↻] [List | Grid | Atlas] [+ Add Ceremony]`.
  3. **Popover Menu, Plain Bento Status Badge & Locale Parity (`WeddingCeremoniesView.tsx`, `en.json`, `hi.json`):**
     - Replaced `Live` pill inside `Caterer Kitchen Link` popover with a dotless, plain curved-cornered rectangular status badge (`rounded-md`, **`Link On`** / **`Link Off`** via `WEDDING_STATUS_TONE_CLASSES`) — zero status dots and zero collision with `Live` ceremony rows.
     - Removed duplicate `Open Caterer Sheet` row from the popover; retained inline-feedback `Copy Link` (`Copied` state with timer cleanup), `Share on WhatsApp`, `Rotate Link`, and `Disable Link` / `Enable Link` with `TahoeConfirmPopover`, `WeddingReadOnlyGuard` (`data-wedding-mutating="true"`), and full `en.json` ↔ `hi.json` parity (`668` / `668` keys).
- **Verification Results (Observed 2026-12-31):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone`: **PASS (`EXIT=0`)**.
  - `en.json` ↔ `hi.json`: **668 / 668 (`0` missing)**; `git diff --check`: **PASS (`EXIT=0`)**.
  - Backend check (`plannerRoutes.ts` read-only): confirmed `POST /weddings/:weddingId/caterer-link` enforces `access === 'edit'`, updates `catererLinkEnabled` & `catererLinkToken`, clears `wed:slug:*` cache, and returns fresh `sharePath`.

---

## Entry 061 — 2026-12-31 — Apple Liquid Glass Surface Across Wedding Suggestions & Page Guide Cards

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside Wedding writable scope (`WeddingNextStepPopup.module.css`, `WeddingNextStepPopup.tsx`, `WeddingTopBarViews.tsx`, `WeddingAppShell.tsx`, `weddingPageGuidance.ts`, `useWeddingSuggestions.ts`, `useWeddingFrictionDetector.ts`, `WEDDING_CHANGELOG.md`). **0 edits** to `NextStepPopup.module.css`, `NextStepPopup.tsx`, `globals.css`, `tharo-platform.css`, `kernel-os/**`, Zone 1A, frozen Zone 1B (`web_theme`), or `.agents/rules/**`.
- **Changes Delivered:**
  1. **Exact Dashboard Sticky Header Frosted Liquid Glass (`WeddingNextStepPopup.module.css`, `WeddingNextStepPopup.tsx`):**
     - Replaced the warm champagne/lemon `.surfaceGlass`, `.pillGlass`, and `.subtleAction` import (`NextStepPopup.module.css`) with isolated `WeddingNextStepPopup.module.css` replicating `.salon-tahoe-header`: `rgba(242, 246, 251, 0.70)` + vertical white gloss gradient in Light Mode (`blur(34px) saturate(168%) brightness(1.04)`), Neutral Obsidian `rgba(20, 21, 26, 0.74)` in Dark Mode, specular top/bottom inset highlights, and subtle perimeter outline (`0 0 0 1px rgba(15, 23, 42, 0.06)`).
     - Converted inner step cards to `.stepCard` (translucent frosted white/obsidian without nested `backdrop-filter` for 60fps scroll), fixed the missing Dark Mode hover variant on step action pills (`Open Broadcast`, etc.), synced `.dark` root via `isDarkMode`, and strengthened text contrast (`text-slate-700 dark:text-zinc-300`).
     - Added full `@supports not (backdrop-filter: blur(1px))`, `prefers-reduced-transparency: reduce` / `prefers-contrast: more`, and `prefers-reduced-motion: reduce` fallbacks.
  2. **Suggestions Hub Tip Card & Right-Drawer / Mobile Dock Collision Fix (`WeddingTopBarViews.tsx`, `WeddingAppShell.tsx`):**
     - Replaced the warm yellow/amber Page Guide Tip box inside `WeddingSuggestionsView` with matching `.surfaceTip` frosted Apple Liquid Glass.
     - Wired `isRightDrawerOccupied={isPipoOpen || isEffectiveWhatsAppDrawerOpen || isIssuesOpen}` cleanly to `WeddingNextStepPopup` (clearing `lg`/`xl`/`2xl` drawers) and updated mobile bottom spacing to `bottom-[calc(5.25rem+env(safe-area-inset-bottom))]` above the `62px` bottom dock.
  3. **Legacy Suggestion & Guidance Copy Cleanup (`weddingPageGuidance.ts`, `useWeddingSuggestions.ts`, `useWeddingFrictionDetector.ts`):**
     - Replaced `"tier assignments"` in Households guidance with `"RSVP details"`, updated Chats RSVP copy (`Confirmed, Pending, or Declined`), updated `All Weddings` filter summary (`Live, Upcoming, or Completed`), aligned Rooms guidance (`Assigned (Hidden)` / `Shared`), and cleaned `"group/tier cover overrides"` -> `"family-group cover overrides"` and `"sender tier"` -> `"sender status"`.
- **Verification Results (Observed 2026-12-31):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone` & `--staged`: **PASS (`EXIT=0`)**.
  - `en.json` ↔ `hi.json`: **668 / 668 (`0` missing)**; `git diff --check`: **PASS (`EXIT=0`)**.

---

## Entry 062 — 2026-12-31 — Households Toolbar De-Clutter, Caterer XLSX Move to Ceremonies & `Side` Cleanup

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside Wedding writable scope (`web/src/weds/lib/apiClient.ts`, `web/src/weds/locales/en.json`, `web/src/weds/locales/hi.json`, `PlannerHouseholdsTab.tsx`, `WeddingCeremoniesView.tsx`, `WEDDING_CHANGELOG.md`). **0 edits** to `web/src/app/weds/caterer/**`, `WeddingHostPortalTab.tsx`, `WeddingTeamHostsPanel.tsx`, `kernel-os/**`, Zone 1A, frozen Zone 1B (`web_theme`), or `.agents/rules/**`.
- **Changes Delivered:**
  1. **Authenticated Export Helper (`web/src/weds/lib/apiClient.ts`):**
     - Added `weddingApiDownload(path, fallbackFileName)` using `credentials: 'include'`, `Content-Disposition` filename resolution, and error-body parsing without opening blank tabs on failure.
  2. **`Households & CSV` Toolbar Consolidation & `Side` Rename (`PlannerHouseholdsTab.tsx`):**
     - Replaced the 7-icon overflow menu with **`[ CSV & Export ▾ ]`** (`WeddingAnchoredPopover` grouped into `Import`: `Bulk Import CSV / Excel` & `Download Starter Template (.xlsx)`, and `Export`: `Full Household Export (.xlsx)`) and a unified brand-emerald **`[ + Add Household | ▾ ]`** split button (primary `+ Add Household`, chevron menu containing `Register Walk-In / Family +1`), both guarded with `isReadOnly`/`data-wedding-mutating="true"`, per-action `downloadingKey` lock + `downloadingLockRef`, and inline loading spinners.
     - Removed the redundant `Invite Family Host` (`👤+`) toolbar action and its unused local state/drawer/handler (`invite_host`, keeping `Setup → Host Portal` untouched).
     - Renamed `Side / Tier` column header → **`Side`** (and cleaned stray geography/invite tier wording in the Add Household modal copy).
  3. **Caterer XLSX Export Moved Into Ceremonies Option 1B Popover (`WeddingCeremoniesView.tsx`):**
     - Added **`Download Caterer Sheet (.xlsx)`** (*"Meal & dietary counts · Zero private IDs"*) to the `Caterer Kitchen Link` popover in both `Link On` and `Link Off` states (with spinner, in-flight lock, and zero status dots).
  4. **Locale Parity (`en.json`, `hi.json`):**
     - Added 22 matched English & Hindi keys (`690 / 690` total keys, `0` missing).
- **Verification Results (Observed 2026-12-31):**
  - Backend check (`plannerRoutes.ts:6209-6225`, `householdImportExportService.ts:2063-2105` read-only): verified `GET /exports/caterer?format=xlsx` enforces tenant scope and outputs aggregated dietary/beverage counts only with zero private guest ID/phone columns.
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone` & `--staged`: **PASS (`EXIT=0`)**.
  - `en.json` ↔ `hi.json`: **690 / 690 (`0` missing)**; `git diff --check`: **PASS (`EXIT=0`)**.

---

## Entry 063 — 2026-12-31 — Unified Event Planner OS Toolbars, Rooms Cleanup, Hospitality Desk Option 1B Split Pill & Unified Hotel ZIP

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside writable Wedding OS scope (`kernel-os/src/wedding/**`, `kernel-os/src/core/pipo/wedding/weddingPipo{Tools,CopilotService}.ts`, `web/src/components/weds/**`, `web/src/weds/locales/{en,hi}.json`, `WEDDING_CHANGELOG.md`). **0 edits** to Zone 1A (`salon`, `salon_shell`, `globals.css`, `tharo-platform.css`), Zone 1B (frozen `web_theme`), `.agents/rules/**`, `web/src/app/weds/[slug]/hotel/**`, `web/src/app/weds/caterer/**`, `WeddingCeremoniesView.tsx`, `WeddingPortfolioView.tsx`, Connectors toolbar, or pre-existing unrelated unstaged files (`weddingGuestConciergeService.ts`, `WeddingNavRail.tsx`).
- **Changes Delivered:**
  1. **Track A — Households Toolbar Order (`PlannerHouseholdsTab.tsx`):**
     - Repositioned **`[ CSV & Export ▾ ]`** directly after **`[ List | Grid | Atlas ]`** and right before **`[ + Add Household | ▾ ]`**, matching the unified Event Planner OS toolbar grammar (`[ Filters ] [ Search ] [ Pagination ] [ ↻ ] [ List | Grid | Atlas ] [ CSV & Export ▾ ] [ + Add Household | ▾ ]`).
  2. **Track B — Remove `Auto-Suggest Rooms` & `Publish Hidden` (`roomAllocatorService.ts`, `plannerRoutes.ts`, `guestPortalRoutes.ts`, `demoWeddingSeeder.ts`, `weddingPipoTools.ts`, `weddingPipoCopilotService.ts`, `weddingStatusCanonical.ts`, `stressTestWeddingBackend.ts`, `WeddingRoomsView.tsx`, `WeddingPlannerHubView.tsx`, `WeddingStatusTheme.ts`, `useWeddingSuggestions.ts`, `weddingPageGuidance.ts`, `HostTabViews.tsx`):**
     - Removed `autoSuggestRoomAllotment`, `publishAssignedRooms`, `POST /rooms/auto-suggest`, and `POST /rooms/publish` while preserving all shared room helpers (`doesHouseholdNeedRoom`, `parseFloorRank`, `bulkGenerateHotelRooms`, `assignOrUnassignRoom`, `swapAssignedRooms`).
     - Updated room assignments, swaps, `PATCH /rooms/:roomId`, and demo seeding to save directly as `'published'` (immediate visibility on Guest Portal — zero hidden reveal step). Kept `'draft_assigned'` backward-compatible across read paths (`guestPortalRoutes.ts`, `HostTabViews.tsx`, telemetry, Pipo tools, canonical normalizers) normalized to `'Assigned'` / `'published'`.
     - Updated `stressTestWeddingBackend.ts` test assertions to verify `POST /rooms/auto-suggest` returns `404` and test direct manual room assignment + swap + key handover CAS conflict cleanly.
  3. **Track C — Option 1B `Hospitality Desk Link` Split Pill in Rooms Header (`WeddingRoomsView.tsx`):**
     - Renamed remaining Front-Desk UI references inside Rooms to `Hospitality Desk` and auto-loaded per-hotel links on mount/wedding change.
     - Mounted Option 1B **`[ Open Hospitality Desk Link ↗ | ▾ ]`** alongside `<WeddingHeaderSummaryWidget>` inside `headerWidgetSlot`, with per-property `<SalonSelect>`, dotless curved-cornered `rounded-md` **`Link On` / `Link Off`** status badge (**zero status dots**), `Copy Link`, `Share on WhatsApp ↗`, `Manage PIN & Properties`, `Rotate Link` & `Disable Link` (`TahoeConfirmPopover`), and `Enable Link`.
  4. **Track D — Unified Hotel Check-In & ID ZIP & Rooms Toolbar (`mediaAndArchiveService.ts`, `plannerRoutes.ts`, `WeddingRoomsView.tsx`):**
     - Upgraded `streamHotelReadyIdZip` (`POST /exports/hotel-id-zip`) to include `README-DPDP-NOTICE.txt` and emit `HOTEL_PACK_EXPORTED` audit log events with planner actor metadata; fixed dynamic `wedding.maskSensitiveIds` drawer summary copy and removed duplicate `Export Hotel Check-In Pack (ZIP)` button from Rooms toolbar.
     - Ordered Rooms toolbar as `[ Filters ] [ Search ] [ Pagination ] [ Swap Rooms ] [ ↻ ] [ List | Grid | Atlas ] [ Sheets & Exports ▾ ] [ + Add Room Range ]` using `WeddingAnchoredPopover` (`Upload Rooming Sheet (.xlsx / .csv)`, `Download Sample Sheet (.csv)`, `Export Rooming Sheet (.xlsx)` via `weddingApiDownload`, and `Hotel Check-In & ID Pack (.zip)`).
  5. **Track E — System-Wide Duplicate Toolbar Cleanup:**
     - **Pickups (`WeddingPickupsView.tsx`):** Removed misplaced `Download Caterer Sheet (.xlsx)` and moved `Download Pickup Sheet (.xlsx)` (via `weddingApiDownload`) + `Export Driver Sheet (.csv)` into **`[ Export ▾ ]`** between `[ List | Grid | Atlas ]` and `[ + Add Vehicle ]`.
     - **Broadcast (`WeddingBroadcastView.tsx`):** Removed 1-item `<Send />` overflow menu and absorbed `Queue Official Invites` cleanly into **`[ + New Broadcast | ▾ ]`** split button (with `TahoeConfirmPopover`).
     - **Contacts (`WeddingContactsView.tsx`):** Removed duplicate `Add Single Contact` from overflow and replaced overflow with labeled **`[ Import ]`** pill between `[ List | Grid | Atlas ]` and primary CTA (`+ Add Contact` / `Promote (N)`).
     - **Templates (`WeddingTopBarViews.tsx`):** Replaced 1-item `RefreshCw` overflow with labeled **`[ Sync Meta ]`** pill using `CloudDownload` between `[ List | Grid | Atlas ]` and `+ Create Template` (Connectors untouched).
     - **Automate (`WeddingAutomateView.tsx`):** Removed duplicate inline 6 category chips from `<SalonToolbarBar>` (already inside `Filters` drawer) and hid inline `All | Active | Paused` control on `< xl` / right-docked layouts so Search never squeezes.
  6. **Locales (`en.json`, `hi.json`):** Added 22 symmetric English & Hindi keys for Hospitality Desk Link & Rooms Sheets/Exports (`712 / 712`).
- **Verification Results (Observed 2026-12-31):**
  - `kernel-os`: `npm run type-check` (`EXIT=0`).
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone`: **PASS (`EXIT=0`, `checked=26 files`)**.
  - `en.json` ↔ `hi.json` parity: **712 / 712 (`0` missing)**; dotless `Hospitality Desk Link` pill & popover verified (`ZERO_STATUS_DOTS`).

---

## Entry 064 — 2026-12-31 — Pickups & Vehicles Toolbar Overhaul (`Filters → Arrivals | Departures → Search`), Unified `[ Export ▾ ]` Popover & Backend Transport Schedule Upgrade

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside writable Wedding OS scope (`kernel-os/src/wedding/routes/plannerRoutes.ts`, `kernel-os/src/wedding/services/householdImportExportService.ts`, `web/src/components/weds/planner/WeddingPickupsView.tsx`, `web/src/weds/locales/{en,hi}.json`, `WEDDING_CHANGELOG.md`). **0 edits** to Zone 1A (`salon`, `salon_shell`, `SalonToolbarPrimitives.tsx`, `globals.css`, `tharo-platform.css`), Zone 1B (frozen `web_theme`), `.agents/rules/**`, Ceremonies' Caterer XLSX export, or pre-existing unrelated unstaged files (`weddingGuestConciergeService.ts`, `WeddingNavRail.tsx`).
- **Changes Delivered:**
  1. **Backend Transport Export Audit & Upgrade (`plannerRoutes.ts`, `householdImportExportService.ts`):**
     - Audited client `Driver Sheet (.csv)` vs backend `Pickup Sheet (.xlsx)` (`generateSafeOperationalExport`) and resolved overlapping vehicle-only duplication plus 4 backend safety/timezone gaps:
       1. Validated `exportType` explicitly against allowed enum values in `GET /weddings/:weddingId/exports/:exportType`, added `Cache-Control: no-store`, and passed `agencyId`, `weddingSlug`, `venueTimezone`, and optional `direction` cleanly.
       2. Added defense-in-depth `{ agencyId, weddingId }` scoping across `generateSafeOperationalExport` internal queries (`Room`, `Household`, `Ceremony`, `Wedding`, `TravelBatch`).
       3. Upgraded `exportType === 'pickup'` into a comprehensive guest-leg **Pickup & Travel Schedule (.xlsx)** covering `Assigned to Vehicle`, `Ready to Assign`, `Flight Details Pending`, and `Standby Vehicle` rows sorted chronologically in `wedding.venueTimezone` (replacing crash-prone `new Date(windowStart).toISOString()`), with accurate `Pax` allocation (avoiding double-counting when family members travel on separate legs), strict zero Aadhaar/Passport field projection, `sanitizeSpreadsheetCell` + `@` text numFmt, and empty-wedding resilience.
       4. Scoped `Content-Disposition` filename cleanly to `${weddingSlug}-pickup-travel-schedule.xlsx`.
  2. **Pickups & Vehicles Toolbar & `[ Export ▾ ]` Popover (`WeddingPickupsView.tsx`):**
     - Enforced exact leading-to-trailing toolbar grammar: **`[ Filters ] → [ Arrivals (N) | Departures (M) ] → [ Search vehicle, plate, driver, family ]` (+ conditional `[ Needs Review ]`) ... `[ Pagination ] [ ↻ ] [ List | Grid ] [ Export ▾ ] [ + Add Vehicle ]`**.
     - Kept `Arrivals | Departures` always expanded (`compact={false}`, `[@media(pointer:coarse)]:!h-[40px]`) and Search always accessible (`compact={false}`, full-width `basis-full` on `< 620px`, `text-base md:text-xs` iOS anti-zoom) across Mobile (`360–430px`), Tablet (`768–1023px`), Hybrid (`1024–1279px` & docked drawers), and Desktop (`1280–1440px+`) using `@container` width breakpoints (`@[620px]`, `@[960px]`, `@[1080px]`).
     - Upgraded `handleExportDriverSheetCsv` with UTF-8 BOM (`\uFEFF`) for Hindi/Indian scripts in Excel, formula-injection sanitization, humanized direction labels, DOM append/cleanup, and empty-tab safety.
     - Styled `[ Export ▾ ]` trigger + `WeddingAnchoredPopover` (`showArrow`, dynamic `ResizeObserver` caret tracking, `Escape`/outside-click dismiss) with `Pickup & Travel Schedule (.xlsx)` and `Driver Dispatch Sheet (.csv)`, per-item in-flight lock (`exportDownloadLockRef`), inline spinners, and `wedding?._id` cleanup. Zero Caterer export references remain in Pickups.
  3. **Locales (`en.json`, `hi.json`):** Added 6 symmetric English & Hindi keys for `[ Export ▾ ]` labels & 1-line subtitles (`719 / 719`).
- **Verification Results (Observed 2026-12-31):**
  - `kernel-os`: `npm run type-check` (`EXIT=0`).
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone`: **PASS (`EXIT=0`, `checked=7 files`)**.
  - `en.json` ↔ `hi.json` parity: **719 / 719 (`0` missing)**; `git diff --check`: **PASS (`EXIT=0`)**.

---

## Entry 065 — 2026-12-31 — Enlarge Dashboard Inverted Split-Flap Countdown Clock (`WeddingFlipClock`)

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside `web/src/components/weds/planner/WeddingFlipClock.module.css` (+ `WEDDING_CHANGELOG.md`). **0 edits** to Zone 1A (`salon`, `salon_shell`, `globals.css`, `tharo-platform.css`), Zone 1B (frozen `web_theme`), `.agents/rules/**`, `WeddingFlipClock.tsx`, `WeddingPlannerHubView.tsx`, or pre-existing unrelated unstaged files (`weddingGuestConciergeService.ts`, `WeddingNavRail.tsx`).
- **Changes Delivered (`WeddingFlipClock.module.css`):**
  1. **Desktop Split-Flap Scale & Legibility (`>= 640px`):** Enlarged `.card` from `60px × 44px` (`10px` radius) to `72px × 52px` (`12px` radius), `.digitSpan` from `26px` to `31px`, 3-digit `.digitCompact` from `19px` to `22px`, `.tilesRow` gap from `6px` to `8px`, `.bezel` gap from `6px` to `7px`, `.unitTag` from `7.5px` (`0.42`/`0.45` alpha) to `9px` (`0.62` alpha on both dark and light tile styles), `.dateLine` from `11px` to `12.5px`, and `.liveDot` from `6px` to `7px` while keeping `WeddingPlannerHubView.tsx`'s `ResizeObserver` header-height auto-padding handling dynamic header spacing automatically.
  2. **Mobile Proportional Scaling (`<= 639px`):** Enlarged `.card` from `54px × 40px` (`9px` radius) to `64px × 46px` (`10px` radius), `.digitSpan` from `23px` to `27px`, `.digitCompact` from `17px` to `19px`, `.unitTag` to `8.5px`, and `.dateLine` from `10.5px` to `11.5px`.
- **Verification Results (Observed 2026-12-31):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone` & `--staged`: **PASS (`EXIT=0`)**.
  - `git diff --check`: **PASS (`EXIT=0`)**.

---

## Entry 066 — 2026-12-31 — Replace Inline Toolbar Notification Bars Across Event Planner OS & Align Flip Clock With Active Light/Dark Theme

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside writable Wedding OS scope (`web/src/components/weds/planner/**`, `web/src/components/weds/shell/WeddingDemoDataPanel.tsx`, `WEDDING_CHANGELOG.md`). **0 edits** to Zone 1A (`salon`, `salon_shell`, `SalonConfirmPopover.tsx`, `globals.css`, `tharo-platform.css`), Zone 1B (frozen `web_theme`), `.agents/rules/**`, or pre-existing unrelated unstaged files (`weddingGuestConciergeService.ts`, `WeddingNavRail.tsx`).
- **Changes Delivered:**
  1. **Unified Floating Action Feedback (`WeddingNoticeToast.tsx`):** Added a shared Event Planner OS toast wrapper over `SalonNoticeToast` that normalizes `string`, `{ text, tone }`, `{ kind, text }`, and `{ message, tone }` notices, infers `'error'` tone for failure/validation strings, stabilizes `onDismiss` callbacks against timer resets, and renders floating top-right Liquid Glass alerts (`z-[130]`) with auto-dismiss — matching `Broadcast`, `Automate`, `Templates`, `Connectors`, `Chats`, `Host Portal`, and `Team & Hosts` cleanly without pushing down toolbars or tables.
  2. **Removed Inline Toolbar / Header Notice Banners Across Event Planner OS:**
     - **Toolbar Views:** Removed inline `{notice && ...}` / `{statusMsg && ...}` banners in `WeddingCeremoniesView.tsx`, `PlannerHouseholdsTab.tsx`, `WeddingPickupsView.tsx`, `WeddingRoomsView.tsx` (preserving interactive Swap Mode action bar), `WeddingPortfolioView.tsx` (preserving zero-credits Create blocker CTA), `WeddingContactsView.tsx`, and `WeddingRetentionArchiveView.tsx`.
     - **Setup, Settings & Drawers:** Converted inline notices in `WeddingInviteConfigPanel.tsx`, `WeddingSenderSetupPanel.tsx`, `WeddingTeamAccessSettingsSection.tsx`, `WeddingSettingsSections.tsx` (`SectionNoticeBanner` across all 6 settings tabs), `WeddingOcrReviewPanel.tsx`, `WeddingGuestIssuesPanel.tsx`, `WeddingShareLinksDrawer.tsx`, and `WeddingDemoDataPanel.tsx` to `WeddingNoticeToast`.
  3. **Theme-Matched Dashboard Flip Clock (`WeddingFlipClock.tsx`, `WeddingFlipClock.module.css`):**
     - Switched clock polarity from inverted to matching (`isDarkMode ? styles.bezelDark : styles.bezelLight`, `data-clock-polarity={isDarkMode ? 'dark' : 'light'}`).
     - Tuned Light Mode (`.bezelLight`) cards to `#ffffff` / soft slate surfaces with hairline border `rgba(15, 23, 42, 0.08)`, gentle elevation shadow, dark `#111113` digits & bottom date caption, and refined `rgba(15, 23, 42, 0.14)` center hinge seam.
     - Tuned Dark Mode (`.bezelDark`) cards to Neutral Obsidian (`#1b1c20`, `#27282e`→`#1f2025` / `#1a1b20`→`#15161a`), specular `1px` rim, `#f5f5f7` digits & bottom date caption.
- **Verification Results (Observed 2026-12-31):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone` & `--staged`: **PASS (`EXIT=0`)**.
  - `git diff --check`: **PASS (`EXIT=0`)**.

---

## Entry 067 — 2026-12-31 — Move Export Trigger Left of List/Grid Switcher Across All Event Planner OS Toolbars

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside writable Wedding OS scope (`PlannerHouseholdsTab.tsx`, `WeddingRoomsView.tsx`, `WeddingPickupsView.tsx`, `WEDDING_CHANGELOG.md`). **0 edits** to Zone 1A, Zone 1B, `.agents/rules/**`, or pre-existing unrelated unstaged files (`weddingGuestConciergeService.ts`, `WeddingNavRail.tsx`).
- **Changes Delivered:**
  - Enforced the exact trailing toolbar order `[Refresh] -> [Export / CSV & Export / Sheets & Exports ▾] -> [List | Grid | Atlas] -> [+ Add ...]` wherever a toolbar export trigger exists:
    1. `PlannerHouseholdsTab.tsx`: `[↻] -> [CSV & Export ▾] -> [List | Grid | Atlas] -> [+ Add Household | ▾]`
    2. `WeddingRoomsView.tsx`: `[Swap Rooms] -> [↻] -> [Sheets & Exports ▾] -> [List | Grid | Atlas] -> [+ Add Room Range]`
    3. `WeddingPickupsView.tsx`: `[↻] -> [Export ▾] -> [List | Grid | Atlas] -> [+ Add Vehicle]`
- **Verification Results (Observed 2026-12-31):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone` & `--staged`: **PASS (`EXIT=0`)**.
  - `git diff --check`: **PASS (`EXIT=0`)**.

---

## Entry 068 — 2026-12-31 — Rooms Header Stacking Under Right Drawers & `[Refresh] -> [Swap Rooms] -> [Sheets & Exports ▾]` Order

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside `web/src/components/weds/planner/WeddingRoomsView.tsx` (+ `WEDDING_CHANGELOG.md`). **0 edits** to Zone 1A, Zone 1B, `.agents/rules/**`, or pre-existing unrelated unstaged files (`weddingGuestConciergeService.ts`, `WeddingNavRail.tsx`).
- **Changes Delivered:**
  1. **Responsive Header Stacking Under Right Drawers (`WeddingRoomsView.tsx`):** Whenever Pipo AI, WhatsApp Split View, Guest Issues (`filterController.isPipoOpen`), an internal Rooms right inspector drawer (`filterController.isRightDocked || drawerMode !== null`), or narrow workspace widths (`< 980px`) are active, the `Rooms` summary widget moves cleanly to the top (`order-1`) and the Option 1B `Open Hospitality Desk Link` split pill stacks neatly underneath (`order-2`), giving the `Rooms & Keys` heading and description full horizontal room.
  2. **Rooms Toolbar Action Order:** Reordered the trailing controls cleanly to `[Pagination] -> [↻ Refresh] -> [Swap Rooms] -> [Sheets & Exports ▾] -> [List | Grid | Atlas] -> [+ Add Room Range]`.
- **Verification Results (Observed 2026-12-31):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone` & `--staged`: **PASS (`EXIT=0`)**.
  - `git diff --check`: **PASS (`EXIT=0`)**.

---

## Entry 069 — 2026-12-31 — Compact Hospitality Desk Bento Mini-Widget on Full Desktop (`Rooms & Keys`)

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside `web/src/components/weds/planner/WeddingRoomsView.tsx`, `web/src/weds/locales/{en,hi}.json`, and `WEDDING_CHANGELOG.md`. **0 edits** to Zone 1A, Zone 1B, `.agents/rules/**`, or pre-existing unrelated unstaged files (`weddingGuestConciergeService.ts`, `WeddingNavRail.tsx`).
- **Changes Delivered:**
  - Replaced the overly wide single-row `Open Hospitality Desk Link` pill on full desktop (`!stackHeaderRightControls`) with a compact **`188px` Bento Mini-Widget** (`data-testid="rooms-hospitality-desk-widget"`) that stretches vertically to match the adjacent `Rooms` summary widget height (`items-stretch`), showing the dotless `Link On` / `Link Off` curved badge, active hotel/portal subtitle, and compact `Open Desk ↗ | ▾` action bar.
  - Preserved the compact `Open Hospitality Desk Link ↗ | ▾` split pill below the widget whenever stacked under right drawers (`Pipo`, `WhatsApp`, `Issues`, or Rooms inspector) or narrow viewports, plus symmetric `en.json` ↔ `hi.json` locale keys (`722 / 722`).
- **Verification Results (Observed 2026-12-31):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone` & `--staged`: **PASS (`EXIT=0`)**.
  - `en.json` ↔ `hi.json` parity: **722 / 722 (`0` missing)**; `git diff --check`: **PASS (`EXIT=0`)**.

---

## Entry 070 — 2026-12-31 — Clean Full-Text Hospitality Desk Mini-Widget Header (Zero Status Pill, Zero Ellipsis)

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside `web/src/components/weds/planner/WeddingRoomsView.tsx` (+ `WEDDING_CHANGELOG.md`). **0 edits** to Zone 1A, Zone 1B, `.agents/rules/**`, or pre-existing unrelated unstaged files.
- **Changes Delivered:**
  - Removed the `Link On` / `Link Off` status pill from the desktop Hospitality Desk mini-widget card header (preserving it cleanly inside the `▾` popover menu), narrowed the card to `184px` (`px-3 py-2`), and rendered `"Hospitality Desk"` (`whitespace-nowrap`) in full without `...` truncation.
- **Verification Results (Observed 2026-12-31):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone` & `--staged`: **PASS (`EXIT=0`)**.
  - `git diff --check`: **PASS (`EXIT=0`)**.

---

## Entry 071 — 2026-12-31 — Salon OS-Parity Responsive Compaction Across All Event Planner OS Toolbars & Headers

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside Wedding OS (`web/src/components/weds/planner/**`, `web/src/components/weds/shell/WeddingHeader.tsx`, `web/src/components/weds/chats/WeddingChatsView.tsx`, and `WEDDING_CHANGELOG.md`). **0 edits** to Zone 1A (`SalonToolbarPrimitives.tsx`, `ToolbarCompactContext.tsx`, `Header.tsx`, `globals.css`), Zone 1B (frozen `web_theme`), `.agents/rules/**`, or pre-existing unrelated unstaged files (`weddingGuestConciergeService.ts`, `WeddingNavRail.tsx`).
- **Changes Delivered:**
  - Created [`WeddingToolbarPrimitives.tsx`](web/src/components/weds/planner/WeddingToolbarPrimitives.tsx) (`useWeddingToolbarLayout`, `isWeddingToolbarOverflowCompact`, `WeddingToolbarActionButton`, `WeddingToolbarSplitPrimaryButton`) to drive Salon OS-parity toolbar compaction synchronously whenever Pipo AI, WhatsApp Split View, Guest Issues, right inspector drawers, or constrained tablet/foldable/mobile viewports reduce horizontal canvas width.
  - Updated [`WeddingPickupsView.tsx`](web/src/components/weds/planner/WeddingPickupsView.tsx) so `Arrivals | Departures` collapses into Salon OS's clickable/double-click-cycling `Layers` segmented switcher (`SalonSegmentedControl`), `Search` collapses to an icon trigger, and `Export` / `Needs Review` collapse to icon/badge controls alongside overflow menu collapse (`< 430px`) and `flex-wrap` trailing bounds.
  - Applied uniform `useWeddingToolbarLayout` compaction, compact icon-only `Search`, icon-collapsed secondary action/export pills, `< 430px` view-switcher overflow compaction, and `flex-wrap max-w-full` trailing guards across [`PlannerHouseholdsTab.tsx`](web/src/components/weds/planner/PlannerHouseholdsTab.tsx), [`WeddingRoomsView.tsx`](web/src/components/weds/planner/WeddingRoomsView.tsx), [`WeddingContactsView.tsx`](web/src/components/weds/planner/WeddingContactsView.tsx), [`WeddingCeremoniesView.tsx`](web/src/components/weds/planner/WeddingCeremoniesView.tsx), [`WeddingPortfolioView.tsx`](web/src/components/weds/planner/WeddingPortfolioView.tsx), [`WeddingBroadcastView.tsx`](web/src/components/weds/planner/WeddingBroadcastView.tsx), [`WeddingTopBarViews.tsx`](web/src/components/weds/planner/WeddingTopBarViews.tsx) (`Templates` & `Connectors`), and [`WeddingAutomateView.tsx`](web/src/components/weds/planner/WeddingAutomateView.tsx) (moving `All | Active | Paused` into the leading toolbar so it collapses into the `Layers` double-click switcher rather than disappearing on narrow screens).
  - Hardened [`WeddingHeader.tsx`](web/src/components/weds/shell/WeddingHeader.tsx) (collapsing `WHATSAPP_TABS` to icons below `lg` whenever expanded search is open on `768px` iPads and tightening `< 380px` tab pill geometry), [`WeddingInviteConfigPanel.tsx`](web/src/components/weds/planner/WeddingInviteConfigPanel.tsx) (`ResizeObserver` `< 520px` collapsing Invite Configure tabs into the `Layers` double-click switcher), [`WeddingAutomateCanvasView.tsx`](web/src/components/weds/planner/WeddingAutomateCanvasView.tsx) (`flex-wrap` header action protection), and [`WeddingChatsView.tsx`](web/src/components/weds/chats/WeddingChatsView.tsx) (`276px` `md` sidebar queue tab sizing).
- **Verification Results (Observed 2026-12-31):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone` (working & `--staged`): **PASS (`EXIT=0`)**.
  - `git diff --check`: **PASS (`EXIT=0`)**.

---

## Entry 072 — 2026-12-31 — Preserve Rooms Desk Header Beside Add/Edit Drawer & Keep Dropdown Chevrons on Compact Toolbar Menus

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside `web/src/components/weds/planner/WeddingRoomsView.tsx`, `web/src/components/weds/planner/WeddingToolbarPrimitives.tsx`, and `WEDDING_CHANGELOG.md`. **0 edits** to Zone 1A, Zone 1B, `.agents/rules/**`, or pre-existing unrelated unstaged files (`weddingGuestConciergeService.ts`, `WeddingNavRail.tsx`).
- **Changes Delivered:**
  - Updated `stackHeaderRightControls` in [`WeddingRoomsView.tsx`](web/src/components/weds/planner/WeddingRoomsView.tsx) to `filterController.isPipoOpen || filterController.canvasWidth < 880` (removing `filterController.isRightDocked` and `drawerMode !== null`), so local Add/Edit/Swap/Needs-Room inspectors keep the `Hospitality Desk` mini-widget side-by-side above the toolbar beside the `Rooms` summary widget while Pipo AI, WhatsApp Split View, and Guest Issues (`filterController.isPipoOpen`), or genuinely narrow workspaces (`< 880px`), stack `Open Hospitality Desk Link` cleanly below the summary widget.
  - Updated `WeddingToolbarActionButton` in [`WeddingToolbarPrimitives.tsx`](web/src/components/weds/planner/WeddingToolbarPrimitives.tsx) so `hasDropdown` controls always retain their `ChevronDown` (`▾`) affordance alongside the icon in compact mode (`Export ▾` in `WeddingPickupsView`, `CSV & Export ▾` in `PlannerHouseholdsTab`, and `Sheets & Exports ▾` in `WeddingRoomsView`) with balanced `px-2 gap-1` pill spacing.
- **Verification Results (Observed 2026-12-31):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone` (working & `--staged`): **PASS (`EXIT=0`)**.
  - `git diff --cached --check`: **PASS (`EXIT=0`)**.

---

## Entry 073 — 2026-12-31 — Pinned Toolbar & Top-to-Bottom Fitted Live iPhone Preview in Theme & Invite Card

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside `web/src/components/weds/planner/PlannerThemeDesignTab.tsx`, `web/src/components/weds/planner/InviteHeroMobilePreviewFrame.tsx`, `web/src/components/weds/planner/RoyalHaveliInteractivePreview.tsx`, `web/src/components/weds/planner/WeddingToolbarPrimitives.tsx`, and `WEDDING_CHANGELOG.md`. **0 edits** to Zone 1A, Zone 1B (frozen `IPhone18ProFrame.tsx` / `ThemeMobilePreviewFrame.tsx`), `.agents/rules/**`, or pre-existing unrelated unstaged files (`weddingGuestConciergeService.ts`, `WeddingNavRail.tsx`).
- **Changes Delivered:**
  - Replaced the un-carded top action row in [`PlannerThemeDesignTab.tsx`](web/src/components/weds/planner/PlannerThemeDesignTab.tsx) with a pinned `<SalonToolbarBar>` directly beneath the `Theme & Invite Card` header housing `Active Format`, override count, `Refresh`, `Copy Public Invite Link`, `Preview as Guest`, and `Publish Invite Live`, backed by `useWeddingToolbarLayout` + `WeddingNoticeToast` feedback so questionnaires scroll smoothly underneath the toolbar.
  - Restructured the split workspace below the toolbar with an explicit `grid-rows-[minmax(0,1fr)]` desktop container (`isSplitDesktop` at `>= 740px` measured via `ResizeObserver`), giving questionnaires independent scroll on the left and a full-height preview pane on the right that shifts natively alongside Pipo AI, WhatsApp Split View, and Guest Issues drawers with zero overlay hovering.
  - Upgraded [`InviteHeroMobilePreviewFrame.tsx`](web/src/components/weds/planner/InviteHeroMobilePreviewFrame.tsx) with `fitToContainer` `ResizeObserver` scaling and tightened jump-bar spacing in [`RoyalHaveliInteractivePreview.tsx`](web/src/components/weds/planner/RoyalHaveliInteractivePreview.tsx) so the entire Titanium iPhone bezel (top Dynamic Island through bottom Home Indicator) fits top-to-bottom without clipping while preserving inner phone scrolling and interactive jump controls.
  - Added `mutating?: boolean` support to `WeddingToolbarActionButton` in [`WeddingToolbarPrimitives.tsx`](web/src/components/weds/planner/WeddingToolbarPrimitives.tsx) so primary toolbar publish triggers respect `WeddingReadOnlyGuard`.
- **Verification Results (Observed 2026-12-31):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone` (working & `--staged`): **PASS (`EXIT=0`)**.
  - `git diff --cached --check`: **PASS (`EXIT=0`)**.

---

## Entry 074 — 2026-12-31 — Ultra-Slim Left Section Scroll Scrubber, Left-Scoped Concise Toolbar & Full-Height Enlarged Live iPhone Preview

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside `web/src/components/weds/planner/WeddingSectionScrollRail.tsx`, `web/src/components/weds/planner/WeddingPlannerHubView.tsx`, `web/src/components/weds/planner/PlannerThemeDesignTab.tsx`, `web/src/components/weds/planner/InviteHeroMobilePreviewFrame.tsx`, `web/src/components/weds/planner/RoyalHaveliInteractivePreview.tsx`, and `WEDDING_CHANGELOG.md`. **0 edits** to Zone 1A, Zone 1B (frozen `IPhone18ProFrame.tsx` / `ThemeMobilePreviewFrame.tsx`), `.agents/rules/**`, or pre-existing unrelated unstaged files (`weddingGuestConciergeService.ts`, `WeddingNavRail.tsx`).
- **Changes Delivered:**
  - Created [`WeddingSectionScrollRail.tsx`](web/src/components/weds/planner/WeddingSectionScrollRail.tsx) (`WeddingSectionScrollRail` & `< md` `WeddingSectionMobileChips`): ultra-slim `~20px` Antigravity-inspired vertical dot/dash landmark rail along the left edge of the scrolling Theme & Invite Card questionnaires with live scroll-spy position tracking, single-popover Tahoe frosted hover/focus tooltips (`01`..`12` section title), vertical drag-scrubbing, keyboard arrow navigation, and `prefers-reduced-motion` support.
  - Updated [`WeddingPlannerHubView.tsx`](web/src/components/weds/planner/WeddingPlannerHubView.tsx) with a dedicated full-height `theme-right-preview-slot` starting directly beneath `WeddingHeader` (top bar) down to the bottom edge on desktop split (`>= 840px` hub width, `lg+`), keeping `Theme & Invite Card` heading + left toolbar scoped cleanly to the Left Column while shifting natively left whenever `Pipo AI`, `WhatsApp Split View`, or `Guest Issues` opens.
  - Updated [`PlannerThemeDesignTab.tsx`](web/src/components/weds/planner/PlannerThemeDesignTab.tsx), [`InviteHeroMobilePreviewFrame.tsx`](web/src/components/weds/planner/InviteHeroMobilePreviewFrame.tsx), and [`RoyalHaveliInteractivePreview.tsx`](web/src/components/weds/planner/RoyalHaveliInteractivePreview.tsx): scoped `<SalonToolbarBar>` concisely inside the left column above the scrollable forms (`heroModeLabel`, `[↻]`, `Copy Invite Link`, `Preview as Guest`, `Publish Invite Live`), added section IDs + highlight pulses across all 12 mounted questionnaire blocks, collapsed the Preview header + Audience dropdown onto one single row, locked chapter/phase jump strips onto one horizontal row, and raised `maxScale` (`1.18`) inside the full-height right slot so the Titanium iPhone renders significantly larger and crystal-clear top-to-bottom.
- **Verification Results (Observed 2026-12-31):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone` (working & `--staged`): **PASS (`EXIT=0`)**.
  - `git diff --cached --check`: **PASS (`EXIT=0`)**.

---

## Entry 075 — 2026-12-31 — Uniform Single-Line Circle Rail, Suppress Duplicate Hover Tooltip & Mint (`#80ef80`) Active/Hover Pill

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside `web/src/components/weds/planner/WeddingSectionScrollRail.tsx`, `web/src/components/weds/planner/PlannerThemeDesignTab.tsx`, and `WEDDING_CHANGELOG.md`. **0 edits** to Zone 1A (`TahoeHoverPill.tsx`), Zone 1B, `.agents/rules/**`, or pre-existing unrelated unstaged files (`weddingGuestConciergeService.ts`, `WeddingNavRail.tsx`).
- **Changes Delivered:**
  - Refined [`WeddingSectionScrollRail.tsx`](web/src/components/weds/planner/WeddingSectionScrollRail.tsx) to render uniform single-column circular dots (`• • •`, `4.5px–7px`) instead of horizontal dashes, added `data-no-tahoe-pill="true"` so `TahoeDelegatedTooltips` never renders a duplicate upper-left pill alongside the floating side pill, and styled both the active/hovered dot and floating side label pill in select-list mint green (`#80ef80`) with `text-slate-950` contrast (`11.7:1`).
  - Adjusted left rail gutter offset (`md:-ml-3.5`) in [`PlannerThemeDesignTab.tsx`](web/src/components/weds/planner/PlannerThemeDesignTab.tsx) so questionnaire cards stay flush with the left toolbar and never lose horizontal width on the right.
- **Verification Results (Observed 2026-12-31):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone` (working & `--staged`): **PASS (`EXIT=0`)**.
  - `git diff --cached --check`: **PASS (`EXIT=0`)**.

---

## Entry 076 — 2026-12-31 — Fix Overflow-Hidden Clipping So Section Circle Rail Remains 100% Visible

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside `web/src/components/weds/planner/WeddingSectionScrollRail.tsx`, `web/src/components/weds/planner/PlannerThemeDesignTab.tsx`, and `WEDDING_CHANGELOG.md`. **0 edits** to Zone 1A, Zone 1B, `.agents/rules/**`, or pre-existing unrelated unstaged files (`weddingGuestConciergeService.ts`, `WeddingNavRail.tsx`).
- **Changes Delivered:**
  - Removed `md:-ml-3.5` from `<WeddingSectionScrollRail>` inside [`PlannerThemeDesignTab.tsx`](web/src/components/weds/planner/PlannerThemeDesignTab.tsx), preventing the parent `overflow-hidden` container from clipping the entire `14px` vertical circle track off-screen.
  - Tuned [`WeddingSectionScrollRail.tsx`](web/src/components/weds/planner/WeddingSectionScrollRail.tsx) track width to `w-4` (`16px`) with crisp `5px–8px` circular dots so all 12 section circles remain clearly visible against both light canvas and dark surfaces.
- **Verification Results (Observed 2026-12-31):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone` (working & `--staged`): **PASS (`EXIT=0`)**.
  - `git diff --cached --check`: **PASS (`EXIT=0`)**.

---

## Entry 077 — 2026-12-31 — Ultra-Minimal Left Edge Margin & Flush Rail-to-Card Alignment in Theme & Invite Card

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside `web/src/components/weds/planner/WeddingPlannerHubView.tsx`, `web/src/components/weds/planner/PlannerThemeDesignTab.tsx`, `web/src/components/weds/planner/WeddingSectionScrollRail.tsx`, and `WEDDING_CHANGELOG.md`. **0 edits** to Zone 1A, Zone 1B, `.agents/rules/**`, or pre-existing unrelated unstaged files (`weddingGuestConciergeService.ts`, `WeddingNavRail.tsx`).
- **Changes Delivered:**
  - Reduced the Theme & Invite Card outer left container padding in [`WeddingPlannerHubView.tsx`](web/src/components/weds/planner/WeddingPlannerHubView.tsx) to `md:pl-0.5` (`2px` edge margin) while aligning `<header>` (`md:pl-4` = `16px`) and `<SalonToolbarBar>` (`md:ml-3.5` = `2px + 14px = 16px`) with questionnaire cards (`2px + 12px + 2px = 16px`).
  - Compacted [`WeddingSectionScrollRail.tsx`](web/src/components/weds/planner/WeddingSectionScrollRail.tsx) to `w-3` (`12px` track, `h-[16px]` tight row pitch) and reduced container gap in [`PlannerThemeDesignTab.tsx`](web/src/components/weds/planner/PlannerThemeDesignTab.tsx) to `gap-0.5` (`2px`) so the dot column hugs the left border tightly with zero wasted gap.
- **Verification Results (Observed 2026-12-31):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone` (working & `--staged`): **PASS (`EXIT=0`)**.
  - `git diff --cached --check`: **PASS (`EXIT=0`)**.

---

## Entry 078 — 2026-12-31 — Enable Circle Scroll Rail on Mobile Theme Studio & Conditionally in Squeezed Configure / Host Portal Views

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside `web/src/components/weds/planner/WeddingSectionScrollRail.tsx`, `web/src/components/weds/planner/WeddingPlannerHubView.tsx`, `web/src/components/weds/planner/PlannerThemeDesignTab.tsx`, `web/src/components/weds/planner/WeddingInviteConfigPanel.tsx`, `web/src/components/weds/planner/WeddingHostPortalTab.tsx`, and `WEDDING_CHANGELOG.md`. **0 edits** to Zone 1A, Zone 1B, `.agents/rules/**`, or pre-existing unrelated unstaged files (`weddingGuestConciergeService.ts`, `WeddingNavRail.tsx`).
- **Changes Delivered:**
  - Upgraded [`WeddingSectionScrollRail.tsx`](web/src/components/weds/planner/WeddingSectionScrollRail.tsx) so the single-line circle scrubber stays visible across all viewports (including touch phones with brief auto-fading `#80ef80` tap pills and viewport-clamped popover coordinates), and added shared `useConditionalSectionScrollRail` (`(isPipoOpen || !isDesktopViewport || workspaceWidth < 1040) && scrollHeight > clientHeight + 28`) plus `useSectionHighlightPulse`.
  - Updated [`WeddingPlannerHubView.tsx`](web/src/components/weds/planner/WeddingPlannerHubView.tsx) and [`PlannerThemeDesignTab.tsx`](web/src/components/weds/planner/PlannerThemeDesignTab.tsx) so `Theme & Invite Card` keeps the left-edge circle scrubber enabled everywhere (desktop, Pipo/WhatsApp/Issues split, iPad, foldable, and mobile viewports, with inline section 13 `Live Preview` jump on stacked widths) replacing the mobile horizontal chip bar.
  - Wired `useConditionalSectionScrollRail` + section IDs + container-aware `@[880px]`/`@[640px]` stacking into [`WeddingInviteConfigPanel.tsx`](web/src/components/weds/planner/WeddingInviteConfigPanel.tsx) (`Configure` across `RSVP & Meals`, dynamic `Guest Tiers`, and `Support & ID Privacy`) and [`WeddingHostPortalTab.tsx`](web/src/components/weds/planner/WeddingHostPortalTab.tsx) (`Host Portal` across 7 sections) — remaining hidden on spacious desktop and appearing automatically whenever Pipo AI, WhatsApp Split View, Guest Issues, or narrow/mobile viewports squeeze content and introduce vertical scroll.
- **Verification Results (Observed 2026-12-31):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone` (working & `--staged`): **PASS (`EXIT=0`)**.
  - `git diff --cached --check`: **PASS (`EXIT=0`)**.

---

## Entry 079 — 2026-12-31 — Scroll Rail Light/Dark Polarity (`#1d1c1a` Light / `#80ef80` Dark) & Faint Circle Borders Across Theme, Configure & Host Portal

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside `web/src/components/weds/planner/WeddingSectionScrollRail.tsx` and `WEDDING_CHANGELOG.md`. **0 edits** to Zone 1A, Zone 1B, `.agents/rules/**`, or pre-existing unrelated unstaged files (`weddingGuestConciergeService.ts`, `WeddingNavRail.tsx`).
- **Changes Delivered:**
  - Updated [`WeddingSectionScrollRail.tsx`](web/src/components/weds/planner/WeddingSectionScrollRail.tsx) across `Theme & Invite Card`, `Configure`, and `Host Portal` with theme-aware contrast polarity:
    - **Light Mode:** `#1d1c1a` hover pill with white text and `border-black/30`; `#1d1c1a` active/hovered dot with dark border/ring (`border-[#1d1c1a]` + `ring-[#1d1c1a]/25`), and faint `border-slate-900/20` rims + `w-px` vertical spine line (`bg-slate-900/[0.08]`) on resting circles.
    - **Dark Mode:** `#80ef80` green hover pill + active/hovered dot highlighted with crisp white borders (`dark:border-white/85` / `dark:border-white/90` + `dark:ring-white/30`), plus subtle `dark:border-white/25` rims + `dark:bg-white/[0.12]` spine line on resting circles.
- **Verification Results (Observed 2026-12-31):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone` (working & `--staged`): **PASS (`EXIT=0`)**.
  - `git diff --cached --check`: **PASS (`EXIT=0`)**.

---

## Entry 080 — 2026-12-31 — `Invitation` (`Design & Preview` + `RSVP & Rules`) & `Portals` Nav, Canonical `functionGroups` Rename & Sync Fixes, Remove `Dispatch Wave` & `Native · Domestic · NRI` Geography

- **Who:** Ronak + AI Coding Assistant
- **Commit:** local commit on `develop` (`NO git push`)
- **Isolation:** Strictly inside Wedding OS (`kernel-os/src/wedding/**`, `kernel-os/src/core/pipo/wedding/**`, `web/src/components/weds/**` writable Zone 2, `web/src/config/verticals/weddingConfig.tsx`, `web/src/weds/**`, and `WEDDING_CHANGELOG.md`). **0 edits** to Zone 1A (`salon`, `salon_shell`, `globals.css`, `tharo-platform.css`), frozen Zone 1B (`web/src/components/weds/themes/**`, `WeddingEnvelopeSeal.tsx`, `ThemeCoverLoader.tsx`, `RoyalHaveli*`), or `.agents/rules/**`.
- **Changes Delivered:**
  - **Sidebar & Cross-Navigation Restructure ([`weddingConfig.tsx`](web/src/config/verticals/weddingConfig.tsx), [`WeddingPlannerHubView.tsx`](web/src/components/weds/planner/WeddingPlannerHubView.tsx), [`WeddingCommandSearchModal.tsx`](web/src/components/weds/shell/WeddingCommandSearchModal.tsx), [`weddingPageGuidance.ts`](web/src/components/weds/shell/weddingPageGuidance.ts)):** Split `Setup` into **`Invitation`** (`Design & Preview` + `RSVP & Rules`, keeping internal subTab keys `theme_design` & `wedding_setup`) and **`Portals`** (`Host Portal`), added header cross-link pills (`Design & Preview ->`, `RSVP & Rules ->`), and added `Manage groups` links beside every Function Group selector (`Households & CSV`, `Contacts`, `Broadcast`, `Automate`, `Workflows`). Also included the local `Sync failed` / stale slug guard fix in `WeddingPlannerHubView.tsx`.
  - **Canonical `functionGroups` Normalization & Legacy Fallbacks ([`functionGroups.ts`](kernel-os/src/wedding/utils/functionGroups.ts), [`web/src/weds/lib/functionGroups.ts`](web/src/weds/lib/functionGroups.ts)):** Normalized `inviteTiers` -> `functionGroups`, `inviteTierId` -> `functionGroupId`, `tierId` -> `groupId`, `defaultInviteTiers` -> `defaultFunctionGroups`, `suggestedTierId` -> `suggestedFunctionGroupId`, `targetType: 'invite_tier'` -> `'function_group'`, and UI copy (`Guest Invite Tiers` -> `Function Groups`) across models, services, routes, Pipo AI, planner, host, and guest views while keeping non-destructive read fallbacks.
  - **Interconnectivity & `RSVP & Rules` Persistence Fixes ([`plannerRoutes.ts`](kernel-os/src/wedding/routes/plannerRoutes.ts), [`rsvpSuggestionRegistry.ts`](kernel-os/src/wedding/data/rsvpSuggestionRegistry.ts), [`WeddingInviteConfigPanel.tsx`](web/src/components/weds/planner/WeddingInviteConfigPanel.tsx), [`PublicInviteExperience.tsx`](web/src/components/weds/guest/PublicInviteExperience.tsx), [`GuestMyInfoSheet.tsx`](web/src/components/weds/guest/GuestMyInfoSheet.tsx)):**
    - `PATCH /weddings/:weddingId/invite-config`: atomic `ceremonyIds` cascade to linked households; deleting a Function Group unassigns households cleanly while keeping invited ceremonies as `Custom / Unassigned`, prunes orphaned `inviteHeroOverrides`, cleans `GuestGroup.filterCriteria` & `WeddingAutomationRule.audienceFilter`, and persists `functionGroupsConfigured` so 0-group setups do not re-auto-seed.
    - Aligned `helpdeskContacts` schema (`contactId`/`contactName`) to stop structured desk duplication, preserved `hotelCheckInMinute` / `hotelCheckOutMinute` across `resolveEffectiveRsvpConfigForWedding` & `GuestMyInfoSheet`, fixed dirty-safe config state sync + `'named_only'` scope editing, and rendered `boolean`, `single_choice`, `multi_choice`, and `text` custom questions + ceremony scoping in `PublicInviteExperience.tsx`.
    - Enforced cross-wedding `functionGroupId` validation (`400`) on `POST /households` and wired `functionGroupId` across Broadcast (including `'__unassigned__'`), Automate rule inspector & audience preview, Workflow branches (`function_group_is`, `logic_audience_filter`), CSV import/export, and Pipo AI tools.
  - **`Dispatch Wave` Removal & `Native · Domestic · NRI` Standardization:** Removed `Dispatch Wave` (`inviteWave`) from active UI, filters, promote flows, and active backend route/service payloads (keeping schema field optional/deprecated for legacy reads), and standardized Guest Geography labels/importers (`Native · Domestic · NRI`, preserving internal `'local' | 'outstation' | 'nri'` enums and legacy `'Local'` / `'Outstation'` / `'Origin Tier'` CSV header fallbacks in both `householdImportExportService.ts` and `contactImportService.ts`), aligned `en.json` & `hi.json` (`722` keys each), and updated `testPhase1StreamlinedBackend.ts`, `testPhase82WeddingAutomate.ts`, and `stressTestWeddingBackend.ts`.
- **Verification Results (Observed 2026-12-31):**
  - `kernel-os`: `npm run type-check` (`EXIT=0`).
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `kernel-os` targeted suites: `testPhase1StreamlinedBackend.ts`, `testPhase82WeddingAutomate.ts`, and `stressTestWeddingBackend.ts` (**PASS**, `EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone` (working & `--staged`): **PASS (`EXIT=0`)**.
  - `git diff --check` & `git diff --cached --check`: **PASS (`EXIT=0`)**.

---

## Entry 081 — 2026-12-31 — Default-Closed Filter Drawers with Expanded Sub-Sections, Remove Header Traverse Buttons & Update Invitation Icons

- **Who:** Ronak + AI Coding Assistant
- **Commit:** `develop` push to `origin` & `personal`
- **Isolation:** Strictly inside `web/src/components/weds/planner/**`, `web/src/config/verticals/weddingConfig.tsx`, and `WEDDING_CHANGELOG.md`. **0 edits** to Zone 1A, Zone 1B, or `.agents/rules/**`.
- **Changes Delivered:**
  - **Default-Closed Outer Filter Drawers & Expanded Inner Sub-Sections:** Added [`useWeddingFilterController`](web/src/components/weds/planner/WeddingToolbarPrimitives.tsx) so all Wedding filter drawers start closed (`false`) by default in full-screen desktop, overlay, and mobile viewports (without auto-opening from stale `localStorage`), and defaulted all inner `SalonFilterDisclosureSection` / `SalonFilterSortSection` booleans to `true` across [`PlannerHouseholdsTab.tsx`](web/src/components/weds/planner/PlannerHouseholdsTab.tsx), [`WeddingRoomsView.tsx`](web/src/components/weds/planner/WeddingRoomsView.tsx), [`WeddingPickupsView.tsx`](web/src/components/weds/planner/WeddingPickupsView.tsx), [`WeddingCeremoniesView.tsx`](web/src/components/weds/planner/WeddingCeremoniesView.tsx), [`WeddingContactsView.tsx`](web/src/components/weds/planner/WeddingContactsView.tsx), [`WeddingBroadcastView.tsx`](web/src/components/weds/planner/WeddingBroadcastView.tsx), [`WeddingAutomateView.tsx`](web/src/components/weds/planner/WeddingAutomateView.tsx), [`WeddingPortfolioView.tsx`](web/src/components/weds/planner/WeddingPortfolioView.tsx), and [`WeddingTopBarViews.tsx`](web/src/components/weds/planner/WeddingTopBarViews.tsx).
  - **Invitation Traverse Buttons & Icon Cleanup:** Removed the redundant header `Design & Preview ->` / `RSVP & Rules ->` cross-link buttons from [`WeddingPlannerHubView.tsx`](web/src/components/weds/planner/WeddingPlannerHubView.tsx), and replaced painter `Palette` icons with `MailOpen` (`Design & Preview` in [`weddingConfig.tsx`](web/src/config/verticals/weddingConfig.tsx) & [`WeddingSetupProgressStrip.tsx`](web/src/components/weds/planner/WeddingSetupProgressStrip.tsx)) and `LayoutTemplate` (`Interactive Web Theme` & `Starter Interactive Web Themes` in [`PlannerThemeDesignTab.tsx`](web/src/components/weds/planner/PlannerThemeDesignTab.tsx)).
- **Verification Results (Observed 2026-12-31):**
  - `kernel-os`: `npm run type-check` (`EXIT=0`).
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone` (working, `--staged`, & `--range origin/develop..HEAD`): **PASS (`EXIT=0`)**.
  - `git diff --check origin/develop..HEAD`: **PASS (`EXIT=0`)**.

---

## Entry 082 — 2026-12-31 — Refine `IPhone18ProFrame` Hardware Chassis from Figma Node `6204:9`

- **Who:** Ronak + AI Coding Assistant
- **Commit:** Local commit on `develop` (no push)
- **Isolation:** Strictly inside `web/src/components/weds/themes/IPhone18ProFrame.tsx` and `WEDDING_CHANGELOG.md`. **0 edits** to Zone 1A, unrelated Wedding files, or `.agents/rules/**`.
- **Source:** Figma MCP `get_design_context` + `get_metadata` on node `6204:9` (`iPhone 18 Pro Glacier`, `439x916`, `432x904` aluminum band, `402x874` OLED screen). All geometry/gradients extracted inline (0 external temporary Figma URLs, 0 extra repo asset files).
- **Changes Delivered:**
  - Replaced CSS `border-radius` phone shell with `ResizeObserver`-backed inline SVG hardware geometry using Figma's exact `cornerSmoothing=0.6` continuous superellipse cubic-Bezier coefficients (`r=76/70/68/63` concentric layers for Aluminum, Rim+Shading, Ceramic Shield Bezel, and OLED Screen cutout + hairline bezel seam).
  - Reproduced Glacier Aluminum vertical metallic gradient, masked-then-blurred `#FBFEFF` specular band highlight, chamfer edge shade, 4-corner `#1E2836` radial vignettes + bottom gravity darkening, 4 antenna breaks, top-center curved speaker cutout, and Action/Volume+/Volume-/Power side hardware keys with vertical specular gradients (with compact-height button repositioning).
  - Matched Figma `6204:9` Dynamic Island proportions (`94x36` at `top=14` on `402px` screen) with 5-layer TrueDepth camera optics (halo, ring, glint, coated optical glass, pupil), non-overlapping `shrink-0` iOS status bar (`9:41`, cellular, Wi-Fi, rounded capsule battery), `overscroll-contain` content slot, bottom Home Indicator, and light/Obsidian dark ambient drop shadows.
  - Preserved 100% of `IPhone18ProFrame` export name and `IPhone18ProFrameProps` interface (zero breaking changes for callers).
- **Verification Results (Observed 2026-12-31):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone`: **PASS (`EXIT=0`)**.
  - `git diff --check -- web/src/components/weds/themes/IPhone18ProFrame.tsx`: **PASS (`EXIT=0`)**.

---

## Entry 083 — 2026-12-31 — Reorder `Invitation` Navigation (`RSVP & Rules` Above `Design & Preview`)

- **Who:** Ronak + AI Coding Assistant
- **Commit:** Local commit on `develop` (no push)
- **Isolation:** Strictly inside `web/src/config/verticals/weddingConfig.tsx`, `web/src/components/weds/planner/WeddingSetupProgressStrip.tsx`, `web/src/components/weds/shell/WeddingCommandSearchModal.tsx`, and `WEDDING_CHANGELOG.md`. **0 edits** to Zone 1A, frozen Zone 1B, `kernel-os/**`, or `.agents/rules/**`.
- **Changes Delivered:** Placed `RSVP & Rules` (`wedding_setup`) above `Design & Preview` (`theme_design`) across the single source of truth `weddingConfig.tsx` (automatically updating desktop rail, collapsed icon-only rail tooltips, and mobile nav drawer in `WeddingNavRail.tsx`), renumbered `WeddingSetupProgressStrip.tsx` (`1. RSVP & Rules` → `2. Design & Preview` → `3. Host Portal`) with semantic `rsvpRulesDone` / `designPreviewDone` / `hostPortalDone` flags preserving exact completion logic, and aligned `WeddingCommandSearchModal.tsx` (`wed-details` → `wed-theme` → `wed-team-hosts`). All internal route/tab IDs preserved.
- **Verification Results (Observed 2026-12-31):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone`: **PASS (`EXIT=0`)**.
  - `git diff --check`: **PASS (`EXIT=0`)**.

---

## Entry 084 — 2026-12-31 — Wrap Video & PDF Deck Previews in `IPhone18ProFrame` with Continuous Scrollable RSVP & Info Flow

- **Who:** Ronak + AI Coding Assistant
- **Commit:** Local commit on `develop` (no push)
- **Isolation:** Strictly inside `web/src/components/weds/planner/InviteRsvpScrollableSection.tsx` (new), `web/src/components/weds/planner/InviteHeroMobilePreviewFrame.tsx`, `web/src/components/weds/planner/PlannerThemeDesignTab.tsx`, `web/src/components/weds/shared/InviteHeroImageDeck.tsx`, and `WEDDING_CHANGELOG.md`. **0 edits** to Zone 1A, frozen Zone 1B (`themes/**`, `IPhone18ProFrame.tsx`, `RoyalHaveli*`, `WeddingEnvelopeSeal.tsx`), `kernel-os/**`, or `.agents/rules/**`.
- **Changes Delivered:**
  - Replaced the black rounded placeholder boxes in `InviteHeroMobilePreviewFrame.tsx` for `video`, `image_carousel`, and `loading` states with the exact read-only `IPhone18ProFrame` (`max-w-[294px]`, `h-[600px]`, `statusTone="auto"` for Light & Neutral Obsidian Dark parity).
  - Created `InviteRsvpScrollableSection.tsx` rendered directly beneath the Video / PDF Deck hero inside one continuous `overscroll-contain` vertical scroll container (even with 0 media uploaded), powered by `resolveFrontendRsvpFieldPolicy()` (`Native` / `Domestic` / `NRI`, Function Group ceremony & custom question filtering, live `hidePrivateVenuesUntilRsvp` mask/unlock using `isPrivate`, Meals & Beverages, all 4 custom question types, Hotel Check-In/Out times with minutes via `formatHour12`, Gift Policy, Helpdesk Contacts, and read-only sandbox validation with zero DB writes).
  - Added smooth-scroll *"Scroll down for RSVP & Info"* cue using `scroller.scrollTo({ top: target.offsetTop })` (safe inside CSS `transform: scale(...)`), guarded stale `audienceKey` cross-wedding `preview-resolve` fetches via `prevWeddingIdRef`, and updated `InviteHeroImageDeck.tsx` with `touchAction: 'pan-x pan-y'` + `overscroll-x-contain` so both horizontal slide swiping and vertical scrolling work smoothly.
  - Preserved `isPrivate` on `previewCeremonies` passed from `PlannerThemeDesignTab.tsx` without modifying `RoyalHaveliInteractivePreview.tsx`.
- **Verification Results (Observed 2026-12-31):**
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone`: **PASS (`EXIT=0`)**.
  - `git diff --check`: **PASS (`EXIT=0`)**.

---

## Entry 085 — 2026-12-31 — Locked Frosted Pixel Glass Preview Stage, Live Host Portal iPhone Preview, Monotonic Stack Order & Click-Only Sync

- **Who:** Ronak + AI Coding Assistant
- **Commit:** Local commit on `develop` (no push)
- **Isolation:** Strictly inside Wedding OS (`kernel-os/src/wedding/routes/hostRoutes.ts`, `web/src/app/weds/[slug]/host/page.tsx`, `web/src/components/weds/**`, `WEDDING_CHANGELOG.md`). **0 edits** to Zone 1A (`salon`, `salon_shell`, `globals.css`, `tharo-platform.css`) or `.agents/rules/**`.
- **Changes Delivered:**
  - **Reference Spec Saved:** Added `web/src/components/weds/PREVIEW_STAGE_DESIGN_SPEC.md` capturing exact frosted pixel glass CSS tokens, `IPhone18ProFrame` Figma `6204:9` geometry, 3D shadow hierarchy, anti-clipping layout rules, click-only sync, and cross-OS adaptation checklist.
  - **Frosted Squared-Pixel Canvas (`WeddingPreviewCanvasGlass.module.css`):** Layered the `.salon-tahoe-canvas` `160x160` `3x3` pixel SVG on transparent `::before` with subtle per-pixel relief behind a `blur(1.1px)` frosted glass glaze (`::after`) in Light (`#f3f6f9`, `0.24–0.36`) and Neutral Obsidian Dark (`#0e0f13`, `0.22–0.38`), with `@supports not` and `prefers-reduced-transparency` / `prefers-contrast: more` fallbacks. Applied to both `Design & Preview` and `Host Portal` preview panes.
  - **Balanced 3D Shadow Hierarchy (Unclipped All 4 Sides):** Centered & calibrated `IPhone18ProFrame.tsx` drop shadow (`22px/0.21` + `3px/12px/0.16` light; `27px/0.76` + `3px/14px/0.56` dark) above the lighter elevated canvas shadow, reserved `28px` breathing room + `overflow-visible py-3.5 px-3` inside `InviteHeroMobilePreviewFrame.tsx` and `HostPortalMobilePreviewFrame.tsx`, and set `overflow-visible p-3.5 sm:p-4 pl-2.5` on `theme-right-preview-slot` in `WeddingPlannerHubView.tsx`.
  - **Live Host Portal iPhone Preview:** Added `HostPortalMobilePreviewFrame.tsx` with live planner `?previewSide` wiring in `hostRoutes.ts`, `web/src/app/weds/[slug]/host/page.tsx`, `HostCelebrationView.tsx`, `WeddingHostPortalTab.tsx`, and `WeddingPlannerHubView.tsx`.
  - **Unified Phone Layout, Monotonic Stack Order & Click-Only Sync:** Removed the `Doors | Welcome | Story | Events | Shehnai | Finale` jump bar from `RoyalHaveliInteractivePreview.tsx` so Web Theme matches Video & PDF Deck dimensions 1:1; reordered all 12 `PlannerThemeDesignTab.tsx` editor stacks and `THEME_QUESTIONNAIRE_SECTIONS` monotonically (`doors -> welcome -> story -> events -> audio -> etiquette`); wired click-only preview scrolling (rail dots, section cards, specific ceremony cards via `offsetTop` + `scrollTo`, zero passive scroll-spy jitter); and enabled `WeddingSectionScrollRail` unconditionally on full desktop in both `WeddingHostPortalTab.tsx` and `WeddingInviteConfigPanel.tsx`.
- **Verification Results (Observed 2026-12-31):**
  - `kernel-os`: `npm run type-check` (`EXIT=0`).
  - `web`: `npx tsc --noEmit` (`EXIT=0`).
  - `ACTIVE_OS=wedding npm run verify:zone` (working & `--staged`): **PASS (`EXIT=0`)**.
  - `git diff --check` & `git diff --cached --check`: **PASS (`EXIT=0`)**.


---

## Entry 086 — 2026-12-31 — Single-Page Apple-HIG `RSVP & Rules` Studio, Privacy/Security Hardening & End-to-End Sync

- **Who:** Ronak + AI Coding Assistant
- **Commit:** Local commit on `develop` (no push)
- **Isolation:** Strictly inside Wedding OS (`kernel-os/src/wedding/**`, `kernel-os/src/core/pipo/wedding/weddingPipoTools.ts`, `web/src/weds/lib/rsvpFieldPolicy.ts`, `web/src/components/weds/{planner,guest,shared}/**`, `web/src/app/weds/[slug]/caterer/page.tsx`, `WEDDING_CHANGELOG.md`). **0 edits** to Zone 1A (`salon`, `salon_shell`, `globals.css`, `tharo-platform.css`, `Salon*`), frozen Zone 1B (`themes/**`, `IPhone18ProFrame.tsx`, `RoyalHaveli*`, `WeddingEnvelopeSeal.tsx`), or `.agents/rules/**`.
- **Changes Delivered:**
  - **Backend Schema, Security & Exports Hardening:** Added `askMeals`, `mealQuestionLabel`, `askFoodAllergies`, `lockRsvpAfterDeadline`, `collectDeclineBlessings`, `livestreamUrl`, `giftRegistryUrl`, `functionGroupsConfigured`, `questions[].groupHeading`, and `helpdeskContacts[].enabled` across `Wedding.ts`, `rsvpSuggestionRegistry.ts`, `coupleStoryService.ts`, and `rsvpFieldPolicy.ts`; replaced raw `{ ...current, ...nextCfg }` spread in `PATCH /invite-config` with explicit typed allowlist coercion, `isNaN` date rejection (`400`), `giftPolicy` enum validation, strict `http(s)://` URL validation (blocking `javascript:`), and automatic Zone 1B alias sync (`mealTags`, `wheelchairToggleEnabled`, `cribToggleEnabled`, `allowDanceOptIn`, `songRequestEnabled`).
  - **Critical Privacy & Enforcement Fixes:** Enforced `hidePrivateVenuesUntilRsvp` on `GET /guest/portal/:slug/me` and `GET /guest/portal/:slug/me/calendar.ics`; filtered disabled helpdesk contacts on `/g/:accessToken`, `/me`, Host API, Hotel Desk API, and `buildHospitalityEntries`; returned `weddingGuideItems` on `/g/:accessToken`; enforced `lockRsvpAfterDeadline` (`403 RSVP_DEADLINE_LOCKED`), `allowMaybeRsvp` (blocks `'maybe'` in `memberUpdates[].ceremonyRsvps` with `400 MAYBE_RSVP_DISABLED`), `beverageConfig.enabled`, `collectDeclineBlessings`, and required enabled custom questions in `submitGuestRsvp`; bridged preset `customQuestionAnswers` into `wheelchairNeeded`/`cribNeeded`/`sangeetPerformanceOptIn`/`songRequest`/`importantNotes`.
  - **Agency Catalog & Downstream Ops Wiring:** Fixed `Agency.ts` `rsvpQuestionPresets` keys (`wheelchair_need`/`crib_need` → `wheelchair_assist`/`baby_crib`); wired `agency.catalogs.defaultFunctionGroups` into `POST /weddings`; enriched `rsvp_answers` export (`Food Allergies / Notes`, `Wheelchair Needed`, `Baby Crib Needed`, merged `hh.customQuestionAnswers` + `m.rsvpAnswers`) and `caterer` CSV/XLSX export + print table (`Allergies / Special Prep`); enriched `hostRoutes.ts` (`sangeetPerformanceNote`, `beverageChoice`, `rsvpAnswers`, `customQuestionAnswers`, `drinkBreakdown`, `allergySummary`, `wheelchairCount`, `cribCount`, `maskSensitiveIds`), Hotel Desk API (`hotelCheckIn/Out`, `hotelCheckoutNote`, enabled `helpdeskContacts`, care needs), `weddingPipoTools.ts` (`beverageTotals`, `allergyCount`, `allergySummary`), `demoWeddingSeeder.ts`, `PlannerHouseholdsTab.tsx`, `WeddingRoomsView.tsx`, and `HostTabViews.tsx`.
  - **Single-Page `RSVP & Rules` Studio (`WeddingInviteConfigPanel.tsx` & `PlannerRsvpQuestionsEditor.tsx`):** Unified 3 tabs into 1 dense 4-section scrollable page (`Meals & Drinks` · `RSVP & Questions` · `Function Groups` · `Support & Privacy`) with `WeddingSectionScrollRail`, deep-link scrolling (`#section-function-groups`), hairline-divided borderless `InsetSwitchRow` controls (zero nested boxes, zero AI-slop icons/emojis), 6 starter presets (fixing Cocktail active state & surfacing `dietaryPreset` PATCH errors), auto-hiding quick-add chips, collapsible custom question composer, `showAccessibility` toggle, unified Helpdesk CRUD, and nested/dimmed `Auto-Mask Sensitive ID Digits`.
  - **Preview & Live Guest Mobile Sync:** Aligned `InviteRsvpScrollableSection.tsx` dietary/beverage tracking to `label` (matching live guest & Zone 1B); fixed ID-proof gating bugs in `GuestMyInfoSheet.tsx` (`!isLocal && policy.requireIdProofForOutstation`) and `GuestHomeView.tsx`; updated `GuestVenueView.tsx` to honor `showStayNeeded`; wired `askMeals`/`mealQuestionLabel`, `askFoodAllergies` (`importantNotes`), `collectDeclineBlessings`, `livestreamUrl`, `giftPolicy`/`giftRegistryUrl`, `lockRsvpAfterDeadline`, `hotelCheckoutNote`, and care/song inputs across `PublicInviteExperience.tsx` and `GuestMyInfoSheet.tsx`.
- **Verification Results (Observed 2026-12-31):**
  - `kernel-os`: `npm run type-check` → **PASS (`EXIT=0`)**.
  - `kernel-os`: `testPhase1StreamlinedBackend.ts` → **PASS (`EXIT=0`, 13/13 checks)** + targeted 5-contract security/enforcement/export suite (`Invalid Date`/`javascript:` `400`, `/me` + `/me/calendar.ics` privacy, `MAYBE_RSVP_DISABLED`, `rsvp_answers` + `caterer` CSV columns, `403 RSVP_DEADLINE_LOCKED`) → **PASS (`EXIT=0`)**.
  - `web`: `npx tsc --noEmit` → **PASS (`EXIT=0`)**.
  - Locale parity: `en.json` (`722`) ↔ `hi.json` (`722`), `0` missing keys.
  - `ACTIVE_OS=wedding npm run verify:zone` (working & `--staged`): **PASS (`EXIT=0`)**.
  - `git diff --check`: **PASS (`EXIT=0`)**.


---

## Entry 087 — 2026-12-31 — 4-Tab Compartmentalized `RSVP & Rules` Bento Redesign & Ticket-Upload Preview Parity

- **Who:** Ronak + AI Coding Assistant
- **Commit:** Local commit on `develop` (no push)
- **Isolation:** Frontend-only strictly inside Wedding OS (`web/src/components/weds/planner/WeddingInviteConfigPanel.tsx`, `PlannerRsvpQuestionsEditor.tsx`, `InviteRsvpScrollableSection.tsx`, `WEDDING_CHANGELOG.md`). **0 edits** to `kernel-os/**`, Zone 1A (`salon`, `salon_shell`, `globals.css`, `tharo-platform.css`, `Salon*`), frozen Zone 1B (`themes/**`, `IPhone18ProFrame.tsx`, `RoyalHaveli*`, `WeddingEnvelopeSeal.tsx`), or `.agents/rules/**`.
- **Changes Delivered:**
  - **4 Clean Top Tabs (`WeddingInviteConfigPanel.tsx`):** Replaced the merged single-scroll layout and `WeddingSectionScrollRail` with an Apple segmented 4-tab switcher (`Meals & Drinks` · `RSVP & Questions` · `Function Groups` · `Travel, Support & Privacy`) with `role="tablist"`, keyboard Left/Right/Home/End navigation, deep-link tab activation (`Manage groups ↗` → `Function Groups`), zero duplicate `RSVP & Rules` toolbar title, plain `Unsaved changes` pill (zero dots), Refresh, and Save Configuration.
  - **Distinct White Bento Cards & `@container` Responsiveness:** Separated every subsection onto its own white/`#14151a` bento card over the dotted canvas with `@container` breakpoints (`@[560px]:grid-cols-3 @[960px]:grid-cols-6`, `@[780px]:grid-cols-2`, `@[860px]:grid-cols-12`) so opening `Pipo AI` or `WhatsApp Split Drawer` never crushes cards.
  - **Tab 1 (`Meals & Drinks`):** Added 1-line subtitles to all 6 `Quick Menu Templates` (fixing `Cocktail & Bar` label/active tracking and `Jain / Satvik` options, reverting `presetSource` to `'custom'` on manual edit/toggle/delete), separated `Meal & Dietary Options` and `Drinks & Bar Options` cards with aligned header dividers, and added canonical semantic deduplication for meal/drink quick-add chips (`Mocktails / Non-Alcoholic` hides `Mocktails / Zero-Proof`, `Beer & Wine` hides `Wine Only`, `Cocktails & Spirits` hides both `Craft Cocktails` and `Spirits / Hard Liquor`).
  - **Tab 2 (`RSVP & Questions`) & `PlannerRsvpQuestionsEditor.tsx`:** Split into `RSVP Rules & Etiquette` (nested/disabled `Lock RSVP edits after deadline`, `http(s)://` inline URL validation), `Standard Guest Care & Engagement` (4 instant toggles synced cleanly to `questions[]` & legacy booleans), and `Custom Questions` (controlled header `+ Add Question`, collapsible composer, `N added` badge, plain metadata pills, strictly excluding the 4 standard care/engagement keys to eliminate duplication).
  - **Tab 3 (`Function Groups`):** Dedicated header strip + 2-column grid of distinct bento cards with `N families` plain pill, `Duplicate` / `Delete` (`TahoeConfirmPopover`), `Seat Cap` + `Family Scope`, ceremony chips, and `Off globally` indicator when Tab 4 master switches (`askHotelStay` / `askPickupNeed`) are OFF.
  - **Tab 4 (`Travel, Support & Privacy`):** Moved `Ask Hotel Stay`, `Ask Airport / Station Pickup`, and nested/disabled `Allow Ticket Upload (Image/PDF) in Invite` into `Travel, Stay & Check-In` alongside check-in/out times and note; paired with `Guest Helpdesk Contacts` full CRUD and `Guest ID & Venue Privacy` (nested/disabled `Auto-Mask Sensitive ID Digits`, private venue lock, Settings link).
  - **Preview Parity & Zero Slop (`InviteRsvpScrollableSection.tsx`):** Added read-only `"Upload Flight / Train Ticket (Image / PDF)"` preview card when `policy.allowTicketUploadInRsvp && policy.showPickupNeed`, global-off explanation copy, and removed the decorative `Sparkles` icon.
- **Verification Results (Observed 2026-12-31):**
  - `web`: `npx tsc --noEmit` → **PASS (`EXIT=0`)**.
  - `ACTIVE_OS=wedding npm run verify:zone` (working & `--staged`): **PASS (`EXIT=0`)**.
  - Canonical quick-add deduplication assertions: **PASS (`DEDUP_OK`)**.
  - Anti-AI-slop diff scan (`Sparkles`, `Wand2`, `Bot`, `Stars`, `Add Custom Section`, `animate-pulse`/`ping`/`bounce`, `bg-gradient-to-`): **0 matches (`ZERO_SLOP_IN_DIFF`)**.
  - Locale parity: `en.json` (`707`) ↔ `hi.json` (`707`), `0` missing keys.
  - `git diff --check`: **PASS (`EXIT=0`)**.
