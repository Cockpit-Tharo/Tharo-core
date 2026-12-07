# Wedding OS — Private Personal Development Changelog

> **Scope:** Tracks all Wedding OS architecture, backend, and UI work inside `wedding  project/` strictly for personal tracking. Do NOT merge or push this file to shared `DEPLOYMENT_CHANGELOG.md` or GitHub remotes unless explicitly requested.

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
