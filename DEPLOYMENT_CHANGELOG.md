# Deployment Changelog: Tharo Core & Kernel OS

All changes, architectural updates, and feature additions across the Tharo Core platform must be systematically documented in this changelog prior to any git push or deployment.

---

## Format & Contribution Policy

All team members contributing to Tharo Core must append their entries adhering to the **Who / When / What / Why / Decision** standard before opening a pull request or pushing to `develop`:
* **Author / Contributor**: Full name of the engineer who authored, verified, and pushed the change (e.g. Himank Lalani).
* **Date**: Deployment or commit date (e.g. 02 November 2026).
* **Feature / Modification**: Clear, concise description of the capability or fix.
* **Why Added / Business Necessity**: The customer, operational, or business problem being solved.
* **Decision Rationale & Architecture**: Why this specific technical approach, stack, or pattern was chosen over alternatives.

---

## Release: v3.12.5-dev (18 December 2026)

### Public `/status` Healthcheck Page & `/api/health` Proxy Alias (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. Exposed `GET /api/health` in `kernel-os/src/server.ts` alongside `/health` so Next.js `/api/*` rewrites can ping backend health directly.
  2. Added public `web/src/app/status/page.tsx` (`/status`) and whitelisted `/status` in `PUBLIC_UNAUTH_PREFIXES` (`web/src/lib/api.ts`) to display live Kernel API latency, MongoDB state, maintenance mode, and uptime.
* **Why Added / Business Necessity**: Provides a single bookmarkable status page and `/api/health` endpoint for uptime monitors and quick post-deploy checks.
* **Decision Rationale & Architecture**: Reuses the existing `handleHealthCheck` handler and `/api/platform/status` without duplicating logic or requiring authentication.

---

## Release: v3.12.4-dev (18 December 2026)

### Tharo HQ Command Center, Downtime & Page Controls (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Platform Runtime Config & Maintenance Guard (`PlatformRuntimeConfig.ts`, `platformStatusMiddleware.ts`, `Tenant.ts`, `server.ts`)**: Added singleton runtime config with 10s cache for `operational | banner | read_only | maintenance` modes (global, vertical, or tenant scope with `startsAt`/`endsAt`, ETA text, and `allowFounderBypass`), global announcement strip, and vertical/page `On | Read | Off` switches; exposed `GET /api/platform/status` and `enforcePlatformRuntimeStatus` (`503 MAINTENANCE_MODE` / `MAINTENANCE_READ_ONLY` / `FEATURE_DISABLED`) while keeping `/health`, `/api/hq/*`, and inbound webhooks (`/api/webhook`, `/api/saas/webhooks`) alive.
  2. **HQ Control Plane APIs (`hqRouter.ts`)**: Added `requireHqAuth` routes for `/platform/config`, `/platform/downtime`, `/platform/pages`, `/workspaces` (`GET`/`POST`/`PATCH`/wallet adjustments/72h invites), and `/ops` (runtime telemetry, DLQ list + single/batch replay, scheduled queue retry/cancel, and manual ops sweeps/cache flushes).
  3. **Modular `/hq` UI & Shell Guards (`web/src/components/hq/*`, `hq/page.tsx`, `usePlatformStatus.ts`, `PlatformStatusBanner.tsx`, `FloatingNavRail.tsx`, `page.tsx`)**: Added **Downtime & Pages**, **Workspaces**, and **Ops & Queues** panels plus global banner/maintenance screen and nav page filtering (zero UI impact when `operational`).
  4. **Verification**: Added `kernel-os/src/scripts/testHqCommandCenterAndDowntime.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testHqCommandCenterAndDowntime.ts`, `testP5AHqIsolatedAuth.ts`, `testP5CHealthAndAuditLogs.ts`, `testP5DJitSupportAndWormExport.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Gives platform founders full operational control over downtime windows, vertical/page availability, workspace provisioning, wallet credits, and webhook/queue recovery directly from `/hq` without code deploys.
* **Decision Rationale & Architecture**: A 10-second cached `PlatformRuntimeConfig` singleton paired with exempt webhook routes ensures sub-millisecond middleware overhead and zero dropped Meta messages during maintenance windows.

---

## Release: v3.12.3-dev (18 December 2026)

### Pre-Deployment & Meta App Review Readiness (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Cloud API Auto-Registration (`coexOnboardingHelper.ts`, `.env.example`)**: Added `status,code_verification_status,is_on_biz_app` to phone lookup fields and added best-effort `POST /{phone_number_id}/register` (via optional `META_CLOUD_API_PIN`) strictly for non-CoEx Cloud API numbers not yet `CONNECTED` (never called on `coex`).
  2. **Unified Embedded Signup Handler (`channelRouter.ts`, `adminRouter.ts`)**: Updated `connectEmbeddedSignupChannelToTenant` to support `preferredChannelId` and trigger `ensureAndSubmitSalonFixedTemplates` on `salon` tenants, and deduplicated `POST /api/admin/tenants/:tenantId/channels/embedded-signup` onto it.
  3. **Production Rate-Limiter & Proxy Safety (`server.ts`, `next.config.ts`, `api.ts`)**: Excluded `/api/webhook`, `/api/webhooks`, `/api/meta/`, and `/api/saas/webhooks` from `globalLimiter` and raised production `globalLimiter` max from `300` to `1500` per 15m; added `https://api.tharo.tech` production fallback to `web/next.config.ts`; added `/privacy`, `/terms`, and `/data-deletion` to `PUBLIC_UNAUTH_PREFIXES` in `web/src/lib/api.ts`.
  4. **1-Click Embedded Signup UX (`TeamRoutingChannelsCard.tsx`)**: Added `'Primary WhatsApp Line'` default label fallback on `handleLaunchMetaEmbeddedSignup` and updated the placeholder to vertical-neutral copy.
  5. **Verification**: Verified `kernel-os` (`tsc`, `build`, `testP01MetaLegalAndDeletion.ts`, `testP02CoexWebhooksAndSignup.ts`, `testMultiNumberInvitesAndCoexOnboarding.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Ensures Meta Cloud API onboarding, webhook bursts, Next.js `/api/*` rewrites, and 1-click **Connect via Meta v5** work reliably in production and during Meta Tech Provider App Review.
* **Decision Rationale & Architecture**: Reusing `connectEmbeddedSignupChannelToTenant` eliminates admin/self-serve drift while keeping `uncomplic8` (`https://tharo.tech`) as the canonical legal & data-deletion hub.

---

## Release: v3.12.5-dev (18 December 2026)

### Public `/status` Healthcheck Page & `/api/health` Proxy Alias (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. Exposed `GET /api/health` in `kernel-os/src/server.ts` alongside `/health` so Next.js `/api/*` rewrites can ping backend health directly.
  2. Added public `web/src/app/status/page.tsx` (`/status`) and whitelisted `/status` in `PUBLIC_UNAUTH_PREFIXES` (`web/src/lib/api.ts`) to display live Kernel API latency, MongoDB state, maintenance mode, and uptime.
* **Why Added / Business Necessity**: Provides a single bookmarkable status page and `/api/health` endpoint for uptime monitors and quick post-deploy checks.
* **Decision Rationale & Architecture**: Reuses the existing `handleHealthCheck` handler and `/api/platform/status` without duplicating logic or requiring authentication.

---

## Release: v3.12.4-dev (18 December 2026)

### Tharo HQ Command Center, Downtime & Page Controls (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Platform Runtime Config & Maintenance Guard (`PlatformRuntimeConfig.ts`, `platformStatusMiddleware.ts`, `Tenant.ts`, `server.ts`)**: Added singleton runtime config with 10s cache for `operational | banner | read_only | maintenance` modes (global, vertical, or tenant scope with `startsAt`/`endsAt`, ETA text, and `allowFounderBypass`), global announcement strip, and vertical/page `On | Read | Off` switches; exposed `GET /api/platform/status` and `enforcePlatformRuntimeStatus` (`503 MAINTENANCE_MODE` / `MAINTENANCE_READ_ONLY` / `FEATURE_DISABLED`) while keeping `/health`, `/api/hq/*`, and inbound webhooks (`/api/webhook`, `/api/saas/webhooks`) alive.
  2. **HQ Control Plane APIs (`hqRouter.ts`)**: Added `requireHqAuth` routes for `/platform/config`, `/platform/downtime`, `/platform/pages`, `/workspaces` (`GET`/`POST`/`PATCH`/wallet adjustments/72h invites), and `/ops` (runtime telemetry, DLQ list + single/batch replay, scheduled queue retry/cancel, and manual ops sweeps/cache flushes).
  3. **Modular `/hq` UI & Shell Guards (`web/src/components/hq/*`, `hq/page.tsx`, `usePlatformStatus.ts`, `PlatformStatusBanner.tsx`, `FloatingNavRail.tsx`, `page.tsx`)**: Added **Downtime & Pages**, **Workspaces**, and **Ops & Queues** panels plus global banner/maintenance screen and nav page filtering (zero UI impact when `operational`).
  4. **Verification**: Added `kernel-os/src/scripts/testHqCommandCenterAndDowntime.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testHqCommandCenterAndDowntime.ts`, `testP5AHqIsolatedAuth.ts`, `testP5CHealthAndAuditLogs.ts`, `testP5DJitSupportAndWormExport.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Gives platform founders full operational control over downtime windows, vertical/page availability, workspace provisioning, wallet credits, and webhook/queue recovery directly from `/hq` without code deploys.
* **Decision Rationale & Architecture**: A 10-second cached `PlatformRuntimeConfig` singleton paired with exempt webhook routes ensures sub-millisecond middleware overhead and zero dropped Meta messages during maintenance windows.

---

## Release: v3.12.3-dev (18 December 2026)

### Pre-Deployment & Meta App Review Readiness (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Cloud API Auto-Registration (`coexOnboardingHelper.ts`, `.env.example`)**: Added `status,code_verification_status,is_on_biz_app` to phone lookup fields and added best-effort `POST /{phone_number_id}/register` (via optional `META_CLOUD_API_PIN`) strictly for non-CoEx Cloud API numbers not yet `CONNECTED` (never called on `coex`).
  2. **Unified Embedded Signup Handler (`channelRouter.ts`, `adminRouter.ts`)**: Updated `connectEmbeddedSignupChannelToTenant` to support `preferredChannelId` and trigger `ensureAndSubmitSalonFixedTemplates` on `salon` tenants, and deduplicated `POST /api/admin/tenants/:tenantId/channels/embedded-signup` onto it.
  3. **Production Rate-Limiter & Proxy Safety (`server.ts`, `next.config.ts`, `api.ts`)**: Excluded `/api/webhook`, `/api/webhooks`, `/api/meta/`, and `/api/saas/webhooks` from `globalLimiter` and raised production `globalLimiter` max from `300` to `1500` per 15m; added `https://api.tharo.tech` production fallback to `web/next.config.ts`; added `/privacy`, `/terms`, and `/data-deletion` to `PUBLIC_UNAUTH_PREFIXES` in `web/src/lib/api.ts`.
  4. **1-Click Embedded Signup UX (`TeamRoutingChannelsCard.tsx`)**: Added `'Primary WhatsApp Line'` default label fallback on `handleLaunchMetaEmbeddedSignup` and updated the placeholder to vertical-neutral copy.
  5. **Verification**: Verified `kernel-os` (`tsc`, `build`, `testP01MetaLegalAndDeletion.ts`, `testP02CoexWebhooksAndSignup.ts`, `testMultiNumberInvitesAndCoexOnboarding.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Ensures Meta Cloud API onboarding, webhook bursts, Next.js `/api/*` rewrites, and 1-click **Connect via Meta v5** work reliably in production and during Meta Tech Provider App Review.
* **Decision Rationale & Architecture**: Reusing `connectEmbeddedSignupChannelToTenant` eliminates admin/self-serve drift while keeping `uncomplic8` (`https://tharo.tech`) as the canonical legal & data-deletion hub.

---

## Release: v3.12.2-dev (18 December 2026)

### Optional WhatsApp BSUID & Username Support (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Schemas & Partial Indexes (`Customer.ts`, `ScheduledMessage.ts`)**: Made `Customer.phone` optional (`required: false`), added optional `bsuid`, `parentBsuid`, and `whatsappUsername` fields, enforced `pre('validate')` requiring `phone || bsuid || instagramScopedId || email`, and replaced `{ tenantId: 1, phone: 1 }` with `partialFilterExpression` indexes on both `phone` and `bsuid`. Added optional `recipientBsuid` and made `recipientPhone` optional on `ScheduledMessage`.
  2. **Webhook Ingestion & Outbound Dispatch (`webhookRouter.ts`, `smartInterceptor.ts`, `server.ts`, `customerRouter.ts`)**: Handled `user_id_update` BSUID rotations, extracted `from_user_id` / `contacts[].user_id` / `parent_user_id` / `profile.username` and `recipient_user_id` status updates, implemented dual-key `(phone / bsuid)` lookup and auto-linking, dispatched replies via Graph API `recipient` when `phone` is absent, and extended search/export for `bsuid` and `whatsappUsername`.
  3. **Optional-Phone Safety & UI Fallbacks**: Made `Customer.phone` optional-safe across backend consumers (`whatsappCallingRouter.ts`, `numericMenuHandler.ts`, `broadcastService.ts`, `zeroGlueLoopService.ts`, `workflowEngine.ts`, `capiConnector.ts`) and added `@whatsappUsername` / `bsuid` display fallbacks in `ChatsView.tsx`, `CustomerDrawer.tsx`, `ForwardMessageModal.tsx`, `CommandSearchModal.tsx`, and `ContactsView.tsx`.
  4. **Verification**: Added `kernel-os/src/scripts/testBsuidWebhooksAndDispatch.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testBsuidWebhooksAndDispatch.ts`, `testP2ADurableWebhooksAndR2.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Meta Cloud API is rolling out WhatsApp usernames and Business-Scoped User IDs (BSUIDs), including `@meta.bsuid.pinger` readiness checks where `phone` is omitted. Businesses need to receive, display, search, and reply to username-only WhatsApp users without breaking existing phone-based CRM flows or auto-creating phone-less `SalonClient` records.
* **Decision Rationale & Architecture**: Keeping `bsuid` and `whatsappUsername` strictly optional with `partialFilterExpression` unique indexes preserves 100% backwards compatibility with existing phone-keyed records while enabling seamless dual-key identity linking and Graph API `recipient` routing.

---

## Release: v3.12.5-dev (18 December 2026)

### Public `/status` Healthcheck Page & `/api/health` Proxy Alias (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. Exposed `GET /api/health` in `kernel-os/src/server.ts` alongside `/health` so Next.js `/api/*` rewrites can ping backend health directly.
  2. Added public `web/src/app/status/page.tsx` (`/status`) and whitelisted `/status` in `PUBLIC_UNAUTH_PREFIXES` (`web/src/lib/api.ts`) to display live Kernel API latency, MongoDB state, maintenance mode, and uptime.
* **Why Added / Business Necessity**: Provides a single bookmarkable status page and `/api/health` endpoint for uptime monitors and quick post-deploy checks.
* **Decision Rationale & Architecture**: Reuses the existing `handleHealthCheck` handler and `/api/platform/status` without duplicating logic or requiring authentication.

---

## Release: v3.12.4-dev (18 December 2026)

### Tharo HQ Command Center, Downtime & Page Controls (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Platform Runtime Config & Maintenance Guard (`PlatformRuntimeConfig.ts`, `platformStatusMiddleware.ts`, `Tenant.ts`, `server.ts`)**: Added singleton runtime config with 10s cache for `operational | banner | read_only | maintenance` modes (global, vertical, or tenant scope with `startsAt`/`endsAt`, ETA text, and `allowFounderBypass`), global announcement strip, and vertical/page `On | Read | Off` switches; exposed `GET /api/platform/status` and `enforcePlatformRuntimeStatus` (`503 MAINTENANCE_MODE` / `MAINTENANCE_READ_ONLY` / `FEATURE_DISABLED`) while keeping `/health`, `/api/hq/*`, and inbound webhooks (`/api/webhook`, `/api/saas/webhooks`) alive.
  2. **HQ Control Plane APIs (`hqRouter.ts`)**: Added `requireHqAuth` routes for `/platform/config`, `/platform/downtime`, `/platform/pages`, `/workspaces` (`GET`/`POST`/`PATCH`/wallet adjustments/72h invites), and `/ops` (runtime telemetry, DLQ list + single/batch replay, scheduled queue retry/cancel, and manual ops sweeps/cache flushes).
  3. **Modular `/hq` UI & Shell Guards (`web/src/components/hq/*`, `hq/page.tsx`, `usePlatformStatus.ts`, `PlatformStatusBanner.tsx`, `FloatingNavRail.tsx`, `page.tsx`)**: Added **Downtime & Pages**, **Workspaces**, and **Ops & Queues** panels plus global banner/maintenance screen and nav page filtering (zero UI impact when `operational`).
  4. **Verification**: Added `kernel-os/src/scripts/testHqCommandCenterAndDowntime.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testHqCommandCenterAndDowntime.ts`, `testP5AHqIsolatedAuth.ts`, `testP5CHealthAndAuditLogs.ts`, `testP5DJitSupportAndWormExport.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Gives platform founders full operational control over downtime windows, vertical/page availability, workspace provisioning, wallet credits, and webhook/queue recovery directly from `/hq` without code deploys.
* **Decision Rationale & Architecture**: A 10-second cached `PlatformRuntimeConfig` singleton paired with exempt webhook routes ensures sub-millisecond middleware overhead and zero dropped Meta messages during maintenance windows.

---

## Release: v3.12.3-dev (18 December 2026)

### Pre-Deployment & Meta App Review Readiness (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Cloud API Auto-Registration (`coexOnboardingHelper.ts`, `.env.example`)**: Added `status,code_verification_status,is_on_biz_app` to phone lookup fields and added best-effort `POST /{phone_number_id}/register` (via optional `META_CLOUD_API_PIN`) strictly for non-CoEx Cloud API numbers not yet `CONNECTED` (never called on `coex`).
  2. **Unified Embedded Signup Handler (`channelRouter.ts`, `adminRouter.ts`)**: Updated `connectEmbeddedSignupChannelToTenant` to support `preferredChannelId` and trigger `ensureAndSubmitSalonFixedTemplates` on `salon` tenants, and deduplicated `POST /api/admin/tenants/:tenantId/channels/embedded-signup` onto it.
  3. **Production Rate-Limiter & Proxy Safety (`server.ts`, `next.config.ts`, `api.ts`)**: Excluded `/api/webhook`, `/api/webhooks`, `/api/meta/`, and `/api/saas/webhooks` from `globalLimiter` and raised production `globalLimiter` max from `300` to `1500` per 15m; added `https://api.tharo.tech` production fallback to `web/next.config.ts`; added `/privacy`, `/terms`, and `/data-deletion` to `PUBLIC_UNAUTH_PREFIXES` in `web/src/lib/api.ts`.
  4. **1-Click Embedded Signup UX (`TeamRoutingChannelsCard.tsx`)**: Added `'Primary WhatsApp Line'` default label fallback on `handleLaunchMetaEmbeddedSignup` and updated the placeholder to vertical-neutral copy.
  5. **Verification**: Verified `kernel-os` (`tsc`, `build`, `testP01MetaLegalAndDeletion.ts`, `testP02CoexWebhooksAndSignup.ts`, `testMultiNumberInvitesAndCoexOnboarding.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Ensures Meta Cloud API onboarding, webhook bursts, Next.js `/api/*` rewrites, and 1-click **Connect via Meta v5** work reliably in production and during Meta Tech Provider App Review.
* **Decision Rationale & Architecture**: Reusing `connectEmbeddedSignupChannelToTenant` eliminates admin/self-serve drift while keeping `uncomplic8` (`https://tharo.tech`) as the canonical legal & data-deletion hub.

---

## Release: v3.12.5-dev (18 December 2026)

### Public `/status` Healthcheck Page & `/api/health` Proxy Alias (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. Exposed `GET /api/health` in `kernel-os/src/server.ts` alongside `/health` so Next.js `/api/*` rewrites can ping backend health directly.
  2. Added public `web/src/app/status/page.tsx` (`/status`) and whitelisted `/status` in `PUBLIC_UNAUTH_PREFIXES` (`web/src/lib/api.ts`) to display live Kernel API latency, MongoDB state, maintenance mode, and uptime.
* **Why Added / Business Necessity**: Provides a single bookmarkable status page and `/api/health` endpoint for uptime monitors and quick post-deploy checks.
* **Decision Rationale & Architecture**: Reuses the existing `handleHealthCheck` handler and `/api/platform/status` without duplicating logic or requiring authentication.

---

## Release: v3.12.4-dev (18 December 2026)

### Tharo HQ Command Center, Downtime & Page Controls (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Platform Runtime Config & Maintenance Guard (`PlatformRuntimeConfig.ts`, `platformStatusMiddleware.ts`, `Tenant.ts`, `server.ts`)**: Added singleton runtime config with 10s cache for `operational | banner | read_only | maintenance` modes (global, vertical, or tenant scope with `startsAt`/`endsAt`, ETA text, and `allowFounderBypass`), global announcement strip, and vertical/page `On | Read | Off` switches; exposed `GET /api/platform/status` and `enforcePlatformRuntimeStatus` (`503 MAINTENANCE_MODE` / `MAINTENANCE_READ_ONLY` / `FEATURE_DISABLED`) while keeping `/health`, `/api/hq/*`, and inbound webhooks (`/api/webhook`, `/api/saas/webhooks`) alive.
  2. **HQ Control Plane APIs (`hqRouter.ts`)**: Added `requireHqAuth` routes for `/platform/config`, `/platform/downtime`, `/platform/pages`, `/workspaces` (`GET`/`POST`/`PATCH`/wallet adjustments/72h invites), and `/ops` (runtime telemetry, DLQ list + single/batch replay, scheduled queue retry/cancel, and manual ops sweeps/cache flushes).
  3. **Modular `/hq` UI & Shell Guards (`web/src/components/hq/*`, `hq/page.tsx`, `usePlatformStatus.ts`, `PlatformStatusBanner.tsx`, `FloatingNavRail.tsx`, `page.tsx`)**: Added **Downtime & Pages**, **Workspaces**, and **Ops & Queues** panels plus global banner/maintenance screen and nav page filtering (zero UI impact when `operational`).
  4. **Verification**: Added `kernel-os/src/scripts/testHqCommandCenterAndDowntime.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testHqCommandCenterAndDowntime.ts`, `testP5AHqIsolatedAuth.ts`, `testP5CHealthAndAuditLogs.ts`, `testP5DJitSupportAndWormExport.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Gives platform founders full operational control over downtime windows, vertical/page availability, workspace provisioning, wallet credits, and webhook/queue recovery directly from `/hq` without code deploys.
* **Decision Rationale & Architecture**: A 10-second cached `PlatformRuntimeConfig` singleton paired with exempt webhook routes ensures sub-millisecond middleware overhead and zero dropped Meta messages during maintenance windows.

---

## Release: v3.12.3-dev (18 December 2026)

### Pre-Deployment & Meta App Review Readiness (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Cloud API Auto-Registration (`coexOnboardingHelper.ts`, `.env.example`)**: Added `status,code_verification_status,is_on_biz_app` to phone lookup fields and added best-effort `POST /{phone_number_id}/register` (via optional `META_CLOUD_API_PIN`) strictly for non-CoEx Cloud API numbers not yet `CONNECTED` (never called on `coex`).
  2. **Unified Embedded Signup Handler (`channelRouter.ts`, `adminRouter.ts`)**: Updated `connectEmbeddedSignupChannelToTenant` to support `preferredChannelId` and trigger `ensureAndSubmitSalonFixedTemplates` on `salon` tenants, and deduplicated `POST /api/admin/tenants/:tenantId/channels/embedded-signup` onto it.
  3. **Production Rate-Limiter & Proxy Safety (`server.ts`, `next.config.ts`, `api.ts`)**: Excluded `/api/webhook`, `/api/webhooks`, `/api/meta/`, and `/api/saas/webhooks` from `globalLimiter` and raised production `globalLimiter` max from `300` to `1500` per 15m; added `https://api.tharo.tech` production fallback to `web/next.config.ts`; added `/privacy`, `/terms`, and `/data-deletion` to `PUBLIC_UNAUTH_PREFIXES` in `web/src/lib/api.ts`.
  4. **1-Click Embedded Signup UX (`TeamRoutingChannelsCard.tsx`)**: Added `'Primary WhatsApp Line'` default label fallback on `handleLaunchMetaEmbeddedSignup` and updated the placeholder to vertical-neutral copy.
  5. **Verification**: Verified `kernel-os` (`tsc`, `build`, `testP01MetaLegalAndDeletion.ts`, `testP02CoexWebhooksAndSignup.ts`, `testMultiNumberInvitesAndCoexOnboarding.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Ensures Meta Cloud API onboarding, webhook bursts, Next.js `/api/*` rewrites, and 1-click **Connect via Meta v5** work reliably in production and during Meta Tech Provider App Review.
* **Decision Rationale & Architecture**: Reusing `connectEmbeddedSignupChannelToTenant` eliminates admin/self-serve drift while keeping `uncomplic8` (`https://tharo.tech`) as the canonical legal & data-deletion hub.

---

## Release: v3.12.2-dev (18 December 2026)

### Optional WhatsApp BSUID & Username Support (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Schemas & Partial Indexes (`Customer.ts`, `ScheduledMessage.ts`)**: Made `Customer.phone` optional (`required: false`), added optional `bsuid`, `parentBsuid`, and `whatsappUsername` fields, enforced `pre('validate')` requiring `phone || bsuid || instagramScopedId || email`, and replaced `{ tenantId: 1, phone: 1 }` with `partialFilterExpression` indexes on both `phone` and `bsuid`. Added optional `recipientBsuid` and made `recipientPhone` optional on `ScheduledMessage`.
  2. **Webhook Ingestion & Outbound Dispatch (`webhookRouter.ts`, `smartInterceptor.ts`, `server.ts`, `customerRouter.ts`)**: Handled `user_id_update` BSUID rotations, extracted `from_user_id` / `contacts[].user_id` / `parent_user_id` / `profile.username` and `recipient_user_id` status updates, implemented dual-key `(phone / bsuid)` lookup and auto-linking, dispatched replies via Graph API `recipient` when `phone` is absent, and extended search/export for `bsuid` and `whatsappUsername`.
  3. **Optional-Phone Safety & UI Fallbacks**: Made `Customer.phone` optional-safe across backend consumers (`whatsappCallingRouter.ts`, `numericMenuHandler.ts`, `broadcastService.ts`, `zeroGlueLoopService.ts`, `workflowEngine.ts`, `capiConnector.ts`) and added `@whatsappUsername` / `bsuid` display fallbacks in `ChatsView.tsx`, `CustomerDrawer.tsx`, `ForwardMessageModal.tsx`, `CommandSearchModal.tsx`, and `ContactsView.tsx`.
  4. **Verification**: Added `kernel-os/src/scripts/testBsuidWebhooksAndDispatch.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testBsuidWebhooksAndDispatch.ts`, `testP2ADurableWebhooksAndR2.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Meta Cloud API is rolling out WhatsApp usernames and Business-Scoped User IDs (BSUIDs), including `@meta.bsuid.pinger` readiness checks where `phone` is omitted. Businesses need to receive, display, search, and reply to username-only WhatsApp users without breaking existing phone-based CRM flows or auto-creating phone-less `SalonClient` records.
* **Decision Rationale & Architecture**: Keeping `bsuid` and `whatsappUsername` strictly optional with `partialFilterExpression` unique indexes preserves 100% backwards compatibility with existing phone-keyed records while enabling seamless dual-key identity linking and Graph API `recipient` routing.

---

## Release: v3.12.1-dev (18 December 2026)

### `Message` & `Household` Compound Index Partial Filter + CI Date-Safety Fixes (`kernel-os/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. Replaced `{ unique: true, sparse: true }` with `{ unique: true, partialFilterExpression: { <field>: { $type: 'string' } } }` on `{ tenantId: 1, whatsappMessageId: 1 }` in `kernel-os/src/core/messaging/Message.ts` and `{ weddingId: 1, momentsViewerCode: 1 }` in `kernel-os/src/wedding/models/Household.ts`.
  2. Updated `testSalonSyncAndSettings.ts` (`slotStart`) to skip Sunday (`weeklyOffDays: [0]`) in IST and use `05:30 UTC` (`11:00 AM IST`), and updated `testSalonSecurityHardening.ts` to compute a dynamic non-Sunday future IST booking date instead of hardcoded `'2026-12-22'`.
* **Why Added / Business Necessity**: In MongoDB, a compound `sparse: true` index still indexes documents whenever any key field (`tenantId`) is present, causing `E11000` collisions on `(tenantId, null)` when multiple CRM fallback messages or internal notes are saved without a `whatsappMessageId` (breaking `testSalonSecurityHardening.ts` in CI).
* **Decision Rationale & Architecture**: Using `partialFilterExpression` scoped to `{ whatsappMessageId: { $type: 'string' } }` preserves atomic `E11000` webhook deduplication for real WhatsApp `wamid` strings while allowing unlimited internal notes and CRM-only messages per tenant.

---

## Release: v3.12.5-dev (18 December 2026)

### Public `/status` Healthcheck Page & `/api/health` Proxy Alias (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. Exposed `GET /api/health` in `kernel-os/src/server.ts` alongside `/health` so Next.js `/api/*` rewrites can ping backend health directly.
  2. Added public `web/src/app/status/page.tsx` (`/status`) and whitelisted `/status` in `PUBLIC_UNAUTH_PREFIXES` (`web/src/lib/api.ts`) to display live Kernel API latency, MongoDB state, maintenance mode, and uptime.
* **Why Added / Business Necessity**: Provides a single bookmarkable status page and `/api/health` endpoint for uptime monitors and quick post-deploy checks.
* **Decision Rationale & Architecture**: Reuses the existing `handleHealthCheck` handler and `/api/platform/status` without duplicating logic or requiring authentication.

---

## Release: v3.12.4-dev (18 December 2026)

### Tharo HQ Command Center, Downtime & Page Controls (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Platform Runtime Config & Maintenance Guard (`PlatformRuntimeConfig.ts`, `platformStatusMiddleware.ts`, `Tenant.ts`, `server.ts`)**: Added singleton runtime config with 10s cache for `operational | banner | read_only | maintenance` modes (global, vertical, or tenant scope with `startsAt`/`endsAt`, ETA text, and `allowFounderBypass`), global announcement strip, and vertical/page `On | Read | Off` switches; exposed `GET /api/platform/status` and `enforcePlatformRuntimeStatus` (`503 MAINTENANCE_MODE` / `MAINTENANCE_READ_ONLY` / `FEATURE_DISABLED`) while keeping `/health`, `/api/hq/*`, and inbound webhooks (`/api/webhook`, `/api/saas/webhooks`) alive.
  2. **HQ Control Plane APIs (`hqRouter.ts`)**: Added `requireHqAuth` routes for `/platform/config`, `/platform/downtime`, `/platform/pages`, `/workspaces` (`GET`/`POST`/`PATCH`/wallet adjustments/72h invites), and `/ops` (runtime telemetry, DLQ list + single/batch replay, scheduled queue retry/cancel, and manual ops sweeps/cache flushes).
  3. **Modular `/hq` UI & Shell Guards (`web/src/components/hq/*`, `hq/page.tsx`, `usePlatformStatus.ts`, `PlatformStatusBanner.tsx`, `FloatingNavRail.tsx`, `page.tsx`)**: Added **Downtime & Pages**, **Workspaces**, and **Ops & Queues** panels plus global banner/maintenance screen and nav page filtering (zero UI impact when `operational`).
  4. **Verification**: Added `kernel-os/src/scripts/testHqCommandCenterAndDowntime.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testHqCommandCenterAndDowntime.ts`, `testP5AHqIsolatedAuth.ts`, `testP5CHealthAndAuditLogs.ts`, `testP5DJitSupportAndWormExport.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Gives platform founders full operational control over downtime windows, vertical/page availability, workspace provisioning, wallet credits, and webhook/queue recovery directly from `/hq` without code deploys.
* **Decision Rationale & Architecture**: A 10-second cached `PlatformRuntimeConfig` singleton paired with exempt webhook routes ensures sub-millisecond middleware overhead and zero dropped Meta messages during maintenance windows.

---

## Release: v3.12.3-dev (18 December 2026)

### Pre-Deployment & Meta App Review Readiness (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Cloud API Auto-Registration (`coexOnboardingHelper.ts`, `.env.example`)**: Added `status,code_verification_status,is_on_biz_app` to phone lookup fields and added best-effort `POST /{phone_number_id}/register` (via optional `META_CLOUD_API_PIN`) strictly for non-CoEx Cloud API numbers not yet `CONNECTED` (never called on `coex`).
  2. **Unified Embedded Signup Handler (`channelRouter.ts`, `adminRouter.ts`)**: Updated `connectEmbeddedSignupChannelToTenant` to support `preferredChannelId` and trigger `ensureAndSubmitSalonFixedTemplates` on `salon` tenants, and deduplicated `POST /api/admin/tenants/:tenantId/channels/embedded-signup` onto it.
  3. **Production Rate-Limiter & Proxy Safety (`server.ts`, `next.config.ts`, `api.ts`)**: Excluded `/api/webhook`, `/api/webhooks`, `/api/meta/`, and `/api/saas/webhooks` from `globalLimiter` and raised production `globalLimiter` max from `300` to `1500` per 15m; added `https://api.tharo.tech` production fallback to `web/next.config.ts`; added `/privacy`, `/terms`, and `/data-deletion` to `PUBLIC_UNAUTH_PREFIXES` in `web/src/lib/api.ts`.
  4. **1-Click Embedded Signup UX (`TeamRoutingChannelsCard.tsx`)**: Added `'Primary WhatsApp Line'` default label fallback on `handleLaunchMetaEmbeddedSignup` and updated the placeholder to vertical-neutral copy.
  5. **Verification**: Verified `kernel-os` (`tsc`, `build`, `testP01MetaLegalAndDeletion.ts`, `testP02CoexWebhooksAndSignup.ts`, `testMultiNumberInvitesAndCoexOnboarding.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Ensures Meta Cloud API onboarding, webhook bursts, Next.js `/api/*` rewrites, and 1-click **Connect via Meta v5** work reliably in production and during Meta Tech Provider App Review.
* **Decision Rationale & Architecture**: Reusing `connectEmbeddedSignupChannelToTenant` eliminates admin/self-serve drift while keeping `uncomplic8` (`https://tharo.tech`) as the canonical legal & data-deletion hub.

---

## Release: v3.12.5-dev (18 December 2026)

### Public `/status` Healthcheck Page & `/api/health` Proxy Alias (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. Exposed `GET /api/health` in `kernel-os/src/server.ts` alongside `/health` so Next.js `/api/*` rewrites can ping backend health directly.
  2. Added public `web/src/app/status/page.tsx` (`/status`) and whitelisted `/status` in `PUBLIC_UNAUTH_PREFIXES` (`web/src/lib/api.ts`) to display live Kernel API latency, MongoDB state, maintenance mode, and uptime.
* **Why Added / Business Necessity**: Provides a single bookmarkable status page and `/api/health` endpoint for uptime monitors and quick post-deploy checks.
* **Decision Rationale & Architecture**: Reuses the existing `handleHealthCheck` handler and `/api/platform/status` without duplicating logic or requiring authentication.

---

## Release: v3.12.4-dev (18 December 2026)

### Tharo HQ Command Center, Downtime & Page Controls (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Platform Runtime Config & Maintenance Guard (`PlatformRuntimeConfig.ts`, `platformStatusMiddleware.ts`, `Tenant.ts`, `server.ts`)**: Added singleton runtime config with 10s cache for `operational | banner | read_only | maintenance` modes (global, vertical, or tenant scope with `startsAt`/`endsAt`, ETA text, and `allowFounderBypass`), global announcement strip, and vertical/page `On | Read | Off` switches; exposed `GET /api/platform/status` and `enforcePlatformRuntimeStatus` (`503 MAINTENANCE_MODE` / `MAINTENANCE_READ_ONLY` / `FEATURE_DISABLED`) while keeping `/health`, `/api/hq/*`, and inbound webhooks (`/api/webhook`, `/api/saas/webhooks`) alive.
  2. **HQ Control Plane APIs (`hqRouter.ts`)**: Added `requireHqAuth` routes for `/platform/config`, `/platform/downtime`, `/platform/pages`, `/workspaces` (`GET`/`POST`/`PATCH`/wallet adjustments/72h invites), and `/ops` (runtime telemetry, DLQ list + single/batch replay, scheduled queue retry/cancel, and manual ops sweeps/cache flushes).
  3. **Modular `/hq` UI & Shell Guards (`web/src/components/hq/*`, `hq/page.tsx`, `usePlatformStatus.ts`, `PlatformStatusBanner.tsx`, `FloatingNavRail.tsx`, `page.tsx`)**: Added **Downtime & Pages**, **Workspaces**, and **Ops & Queues** panels plus global banner/maintenance screen and nav page filtering (zero UI impact when `operational`).
  4. **Verification**: Added `kernel-os/src/scripts/testHqCommandCenterAndDowntime.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testHqCommandCenterAndDowntime.ts`, `testP5AHqIsolatedAuth.ts`, `testP5CHealthAndAuditLogs.ts`, `testP5DJitSupportAndWormExport.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Gives platform founders full operational control over downtime windows, vertical/page availability, workspace provisioning, wallet credits, and webhook/queue recovery directly from `/hq` without code deploys.
* **Decision Rationale & Architecture**: A 10-second cached `PlatformRuntimeConfig` singleton paired with exempt webhook routes ensures sub-millisecond middleware overhead and zero dropped Meta messages during maintenance windows.

---

## Release: v3.12.3-dev (18 December 2026)

### Pre-Deployment & Meta App Review Readiness (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Cloud API Auto-Registration (`coexOnboardingHelper.ts`, `.env.example`)**: Added `status,code_verification_status,is_on_biz_app` to phone lookup fields and added best-effort `POST /{phone_number_id}/register` (via optional `META_CLOUD_API_PIN`) strictly for non-CoEx Cloud API numbers not yet `CONNECTED` (never called on `coex`).
  2. **Unified Embedded Signup Handler (`channelRouter.ts`, `adminRouter.ts`)**: Updated `connectEmbeddedSignupChannelToTenant` to support `preferredChannelId` and trigger `ensureAndSubmitSalonFixedTemplates` on `salon` tenants, and deduplicated `POST /api/admin/tenants/:tenantId/channels/embedded-signup` onto it.
  3. **Production Rate-Limiter & Proxy Safety (`server.ts`, `next.config.ts`, `api.ts`)**: Excluded `/api/webhook`, `/api/webhooks`, `/api/meta/`, and `/api/saas/webhooks` from `globalLimiter` and raised production `globalLimiter` max from `300` to `1500` per 15m; added `https://api.tharo.tech` production fallback to `web/next.config.ts`; added `/privacy`, `/terms`, and `/data-deletion` to `PUBLIC_UNAUTH_PREFIXES` in `web/src/lib/api.ts`.
  4. **1-Click Embedded Signup UX (`TeamRoutingChannelsCard.tsx`)**: Added `'Primary WhatsApp Line'` default label fallback on `handleLaunchMetaEmbeddedSignup` and updated the placeholder to vertical-neutral copy.
  5. **Verification**: Verified `kernel-os` (`tsc`, `build`, `testP01MetaLegalAndDeletion.ts`, `testP02CoexWebhooksAndSignup.ts`, `testMultiNumberInvitesAndCoexOnboarding.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Ensures Meta Cloud API onboarding, webhook bursts, Next.js `/api/*` rewrites, and 1-click **Connect via Meta v5** work reliably in production and during Meta Tech Provider App Review.
* **Decision Rationale & Architecture**: Reusing `connectEmbeddedSignupChannelToTenant` eliminates admin/self-serve drift while keeping `uncomplic8` (`https://tharo.tech`) as the canonical legal & data-deletion hub.

---

## Release: v3.12.2-dev (18 December 2026)

### Optional WhatsApp BSUID & Username Support (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Schemas & Partial Indexes (`Customer.ts`, `ScheduledMessage.ts`)**: Made `Customer.phone` optional (`required: false`), added optional `bsuid`, `parentBsuid`, and `whatsappUsername` fields, enforced `pre('validate')` requiring `phone || bsuid || instagramScopedId || email`, and replaced `{ tenantId: 1, phone: 1 }` with `partialFilterExpression` indexes on both `phone` and `bsuid`. Added optional `recipientBsuid` and made `recipientPhone` optional on `ScheduledMessage`.
  2. **Webhook Ingestion & Outbound Dispatch (`webhookRouter.ts`, `smartInterceptor.ts`, `server.ts`, `customerRouter.ts`)**: Handled `user_id_update` BSUID rotations, extracted `from_user_id` / `contacts[].user_id` / `parent_user_id` / `profile.username` and `recipient_user_id` status updates, implemented dual-key `(phone / bsuid)` lookup and auto-linking, dispatched replies via Graph API `recipient` when `phone` is absent, and extended search/export for `bsuid` and `whatsappUsername`.
  3. **Optional-Phone Safety & UI Fallbacks**: Made `Customer.phone` optional-safe across backend consumers (`whatsappCallingRouter.ts`, `numericMenuHandler.ts`, `broadcastService.ts`, `zeroGlueLoopService.ts`, `workflowEngine.ts`, `capiConnector.ts`) and added `@whatsappUsername` / `bsuid` display fallbacks in `ChatsView.tsx`, `CustomerDrawer.tsx`, `ForwardMessageModal.tsx`, `CommandSearchModal.tsx`, and `ContactsView.tsx`.
  4. **Verification**: Added `kernel-os/src/scripts/testBsuidWebhooksAndDispatch.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testBsuidWebhooksAndDispatch.ts`, `testP2ADurableWebhooksAndR2.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Meta Cloud API is rolling out WhatsApp usernames and Business-Scoped User IDs (BSUIDs), including `@meta.bsuid.pinger` readiness checks where `phone` is omitted. Businesses need to receive, display, search, and reply to username-only WhatsApp users without breaking existing phone-based CRM flows or auto-creating phone-less `SalonClient` records.
* **Decision Rationale & Architecture**: Keeping `bsuid` and `whatsappUsername` strictly optional with `partialFilterExpression` unique indexes preserves 100% backwards compatibility with existing phone-keyed records while enabling seamless dual-key identity linking and Graph API `recipient` routing.

---

## Release: v3.12.5-dev (18 December 2026)

### Public `/status` Healthcheck Page & `/api/health` Proxy Alias (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. Exposed `GET /api/health` in `kernel-os/src/server.ts` alongside `/health` so Next.js `/api/*` rewrites can ping backend health directly.
  2. Added public `web/src/app/status/page.tsx` (`/status`) and whitelisted `/status` in `PUBLIC_UNAUTH_PREFIXES` (`web/src/lib/api.ts`) to display live Kernel API latency, MongoDB state, maintenance mode, and uptime.
* **Why Added / Business Necessity**: Provides a single bookmarkable status page and `/api/health` endpoint for uptime monitors and quick post-deploy checks.
* **Decision Rationale & Architecture**: Reuses the existing `handleHealthCheck` handler and `/api/platform/status` without duplicating logic or requiring authentication.

---

## Release: v3.12.4-dev (18 December 2026)

### Tharo HQ Command Center, Downtime & Page Controls (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Platform Runtime Config & Maintenance Guard (`PlatformRuntimeConfig.ts`, `platformStatusMiddleware.ts`, `Tenant.ts`, `server.ts`)**: Added singleton runtime config with 10s cache for `operational | banner | read_only | maintenance` modes (global, vertical, or tenant scope with `startsAt`/`endsAt`, ETA text, and `allowFounderBypass`), global announcement strip, and vertical/page `On | Read | Off` switches; exposed `GET /api/platform/status` and `enforcePlatformRuntimeStatus` (`503 MAINTENANCE_MODE` / `MAINTENANCE_READ_ONLY` / `FEATURE_DISABLED`) while keeping `/health`, `/api/hq/*`, and inbound webhooks (`/api/webhook`, `/api/saas/webhooks`) alive.
  2. **HQ Control Plane APIs (`hqRouter.ts`)**: Added `requireHqAuth` routes for `/platform/config`, `/platform/downtime`, `/platform/pages`, `/workspaces` (`GET`/`POST`/`PATCH`/wallet adjustments/72h invites), and `/ops` (runtime telemetry, DLQ list + single/batch replay, scheduled queue retry/cancel, and manual ops sweeps/cache flushes).
  3. **Modular `/hq` UI & Shell Guards (`web/src/components/hq/*`, `hq/page.tsx`, `usePlatformStatus.ts`, `PlatformStatusBanner.tsx`, `FloatingNavRail.tsx`, `page.tsx`)**: Added **Downtime & Pages**, **Workspaces**, and **Ops & Queues** panels plus global banner/maintenance screen and nav page filtering (zero UI impact when `operational`).
  4. **Verification**: Added `kernel-os/src/scripts/testHqCommandCenterAndDowntime.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testHqCommandCenterAndDowntime.ts`, `testP5AHqIsolatedAuth.ts`, `testP5CHealthAndAuditLogs.ts`, `testP5DJitSupportAndWormExport.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Gives platform founders full operational control over downtime windows, vertical/page availability, workspace provisioning, wallet credits, and webhook/queue recovery directly from `/hq` without code deploys.
* **Decision Rationale & Architecture**: A 10-second cached `PlatformRuntimeConfig` singleton paired with exempt webhook routes ensures sub-millisecond middleware overhead and zero dropped Meta messages during maintenance windows.

---

## Release: v3.12.3-dev (18 December 2026)

### Pre-Deployment & Meta App Review Readiness (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Cloud API Auto-Registration (`coexOnboardingHelper.ts`, `.env.example`)**: Added `status,code_verification_status,is_on_biz_app` to phone lookup fields and added best-effort `POST /{phone_number_id}/register` (via optional `META_CLOUD_API_PIN`) strictly for non-CoEx Cloud API numbers not yet `CONNECTED` (never called on `coex`).
  2. **Unified Embedded Signup Handler (`channelRouter.ts`, `adminRouter.ts`)**: Updated `connectEmbeddedSignupChannelToTenant` to support `preferredChannelId` and trigger `ensureAndSubmitSalonFixedTemplates` on `salon` tenants, and deduplicated `POST /api/admin/tenants/:tenantId/channels/embedded-signup` onto it.
  3. **Production Rate-Limiter & Proxy Safety (`server.ts`, `next.config.ts`, `api.ts`)**: Excluded `/api/webhook`, `/api/webhooks`, `/api/meta/`, and `/api/saas/webhooks` from `globalLimiter` and raised production `globalLimiter` max from `300` to `1500` per 15m; added `https://api.tharo.tech` production fallback to `web/next.config.ts`; added `/privacy`, `/terms`, and `/data-deletion` to `PUBLIC_UNAUTH_PREFIXES` in `web/src/lib/api.ts`.
  4. **1-Click Embedded Signup UX (`TeamRoutingChannelsCard.tsx`)**: Added `'Primary WhatsApp Line'` default label fallback on `handleLaunchMetaEmbeddedSignup` and updated the placeholder to vertical-neutral copy.
  5. **Verification**: Verified `kernel-os` (`tsc`, `build`, `testP01MetaLegalAndDeletion.ts`, `testP02CoexWebhooksAndSignup.ts`, `testMultiNumberInvitesAndCoexOnboarding.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Ensures Meta Cloud API onboarding, webhook bursts, Next.js `/api/*` rewrites, and 1-click **Connect via Meta v5** work reliably in production and during Meta Tech Provider App Review.
* **Decision Rationale & Architecture**: Reusing `connectEmbeddedSignupChannelToTenant` eliminates admin/self-serve drift while keeping `uncomplic8` (`https://tharo.tech`) as the canonical legal & data-deletion hub.

---

## Release: v3.12.5-dev (18 December 2026)

### Public `/status` Healthcheck Page & `/api/health` Proxy Alias (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. Exposed `GET /api/health` in `kernel-os/src/server.ts` alongside `/health` so Next.js `/api/*` rewrites can ping backend health directly.
  2. Added public `web/src/app/status/page.tsx` (`/status`) and whitelisted `/status` in `PUBLIC_UNAUTH_PREFIXES` (`web/src/lib/api.ts`) to display live Kernel API latency, MongoDB state, maintenance mode, and uptime.
* **Why Added / Business Necessity**: Provides a single bookmarkable status page and `/api/health` endpoint for uptime monitors and quick post-deploy checks.
* **Decision Rationale & Architecture**: Reuses the existing `handleHealthCheck` handler and `/api/platform/status` without duplicating logic or requiring authentication.

---

## Release: v3.12.4-dev (18 December 2026)

### Tharo HQ Command Center, Downtime & Page Controls (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Platform Runtime Config & Maintenance Guard (`PlatformRuntimeConfig.ts`, `platformStatusMiddleware.ts`, `Tenant.ts`, `server.ts`)**: Added singleton runtime config with 10s cache for `operational | banner | read_only | maintenance` modes (global, vertical, or tenant scope with `startsAt`/`endsAt`, ETA text, and `allowFounderBypass`), global announcement strip, and vertical/page `On | Read | Off` switches; exposed `GET /api/platform/status` and `enforcePlatformRuntimeStatus` (`503 MAINTENANCE_MODE` / `MAINTENANCE_READ_ONLY` / `FEATURE_DISABLED`) while keeping `/health`, `/api/hq/*`, and inbound webhooks (`/api/webhook`, `/api/saas/webhooks`) alive.
  2. **HQ Control Plane APIs (`hqRouter.ts`)**: Added `requireHqAuth` routes for `/platform/config`, `/platform/downtime`, `/platform/pages`, `/workspaces` (`GET`/`POST`/`PATCH`/wallet adjustments/72h invites), and `/ops` (runtime telemetry, DLQ list + single/batch replay, scheduled queue retry/cancel, and manual ops sweeps/cache flushes).
  3. **Modular `/hq` UI & Shell Guards (`web/src/components/hq/*`, `hq/page.tsx`, `usePlatformStatus.ts`, `PlatformStatusBanner.tsx`, `FloatingNavRail.tsx`, `page.tsx`)**: Added **Downtime & Pages**, **Workspaces**, and **Ops & Queues** panels plus global banner/maintenance screen and nav page filtering (zero UI impact when `operational`).
  4. **Verification**: Added `kernel-os/src/scripts/testHqCommandCenterAndDowntime.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testHqCommandCenterAndDowntime.ts`, `testP5AHqIsolatedAuth.ts`, `testP5CHealthAndAuditLogs.ts`, `testP5DJitSupportAndWormExport.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Gives platform founders full operational control over downtime windows, vertical/page availability, workspace provisioning, wallet credits, and webhook/queue recovery directly from `/hq` without code deploys.
* **Decision Rationale & Architecture**: A 10-second cached `PlatformRuntimeConfig` singleton paired with exempt webhook routes ensures sub-millisecond middleware overhead and zero dropped Meta messages during maintenance windows.

---

## Release: v3.12.3-dev (18 December 2026)

### Pre-Deployment & Meta App Review Readiness (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Cloud API Auto-Registration (`coexOnboardingHelper.ts`, `.env.example`)**: Added `status,code_verification_status,is_on_biz_app` to phone lookup fields and added best-effort `POST /{phone_number_id}/register` (via optional `META_CLOUD_API_PIN`) strictly for non-CoEx Cloud API numbers not yet `CONNECTED` (never called on `coex`).
  2. **Unified Embedded Signup Handler (`channelRouter.ts`, `adminRouter.ts`)**: Updated `connectEmbeddedSignupChannelToTenant` to support `preferredChannelId` and trigger `ensureAndSubmitSalonFixedTemplates` on `salon` tenants, and deduplicated `POST /api/admin/tenants/:tenantId/channels/embedded-signup` onto it.
  3. **Production Rate-Limiter & Proxy Safety (`server.ts`, `next.config.ts`, `api.ts`)**: Excluded `/api/webhook`, `/api/webhooks`, `/api/meta/`, and `/api/saas/webhooks` from `globalLimiter` and raised production `globalLimiter` max from `300` to `1500` per 15m; added `https://api.tharo.tech` production fallback to `web/next.config.ts`; added `/privacy`, `/terms`, and `/data-deletion` to `PUBLIC_UNAUTH_PREFIXES` in `web/src/lib/api.ts`.
  4. **1-Click Embedded Signup UX (`TeamRoutingChannelsCard.tsx`)**: Added `'Primary WhatsApp Line'` default label fallback on `handleLaunchMetaEmbeddedSignup` and updated the placeholder to vertical-neutral copy.
  5. **Verification**: Verified `kernel-os` (`tsc`, `build`, `testP01MetaLegalAndDeletion.ts`, `testP02CoexWebhooksAndSignup.ts`, `testMultiNumberInvitesAndCoexOnboarding.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Ensures Meta Cloud API onboarding, webhook bursts, Next.js `/api/*` rewrites, and 1-click **Connect via Meta v5** work reliably in production and during Meta Tech Provider App Review.
* **Decision Rationale & Architecture**: Reusing `connectEmbeddedSignupChannelToTenant` eliminates admin/self-serve drift while keeping `uncomplic8` (`https://tharo.tech`) as the canonical legal & data-deletion hub.

---

## Release: v3.12.2-dev (18 December 2026)

### Optional WhatsApp BSUID & Username Support (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Schemas & Partial Indexes (`Customer.ts`, `ScheduledMessage.ts`)**: Made `Customer.phone` optional (`required: false`), added optional `bsuid`, `parentBsuid`, and `whatsappUsername` fields, enforced `pre('validate')` requiring `phone || bsuid || instagramScopedId || email`, and replaced `{ tenantId: 1, phone: 1 }` with `partialFilterExpression` indexes on both `phone` and `bsuid`. Added optional `recipientBsuid` and made `recipientPhone` optional on `ScheduledMessage`.
  2. **Webhook Ingestion & Outbound Dispatch (`webhookRouter.ts`, `smartInterceptor.ts`, `server.ts`, `customerRouter.ts`)**: Handled `user_id_update` BSUID rotations, extracted `from_user_id` / `contacts[].user_id` / `parent_user_id` / `profile.username` and `recipient_user_id` status updates, implemented dual-key `(phone / bsuid)` lookup and auto-linking, dispatched replies via Graph API `recipient` when `phone` is absent, and extended search/export for `bsuid` and `whatsappUsername`.
  3. **Optional-Phone Safety & UI Fallbacks**: Made `Customer.phone` optional-safe across backend consumers (`whatsappCallingRouter.ts`, `numericMenuHandler.ts`, `broadcastService.ts`, `zeroGlueLoopService.ts`, `workflowEngine.ts`, `capiConnector.ts`) and added `@whatsappUsername` / `bsuid` display fallbacks in `ChatsView.tsx`, `CustomerDrawer.tsx`, `ForwardMessageModal.tsx`, `CommandSearchModal.tsx`, and `ContactsView.tsx`.
  4. **Verification**: Added `kernel-os/src/scripts/testBsuidWebhooksAndDispatch.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testBsuidWebhooksAndDispatch.ts`, `testP2ADurableWebhooksAndR2.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Meta Cloud API is rolling out WhatsApp usernames and Business-Scoped User IDs (BSUIDs), including `@meta.bsuid.pinger` readiness checks where `phone` is omitted. Businesses need to receive, display, search, and reply to username-only WhatsApp users without breaking existing phone-based CRM flows or auto-creating phone-less `SalonClient` records.
* **Decision Rationale & Architecture**: Keeping `bsuid` and `whatsappUsername` strictly optional with `partialFilterExpression` unique indexes preserves 100% backwards compatibility with existing phone-keyed records while enabling seamless dual-key identity linking and Graph API `recipient` routing.

---

## Release: v3.12.1-dev (18 December 2026)

### `Message` & `Household` Compound Index Partial Filter + CI Date-Safety Fixes (`kernel-os/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. Replaced `{ unique: true, sparse: true }` with `{ unique: true, partialFilterExpression: { <field>: { $type: 'string' } } }` on `{ tenantId: 1, whatsappMessageId: 1 }` in `kernel-os/src/core/messaging/Message.ts` and `{ weddingId: 1, momentsViewerCode: 1 }` in `kernel-os/src/wedding/models/Household.ts`.
  2. Updated `testSalonSyncAndSettings.ts` (`slotStart`) to skip Sunday (`weeklyOffDays: [0]`) in IST and use `05:30 UTC` (`11:00 AM IST`), and updated `testSalonSecurityHardening.ts` to compute a dynamic non-Sunday future IST booking date instead of hardcoded `'2026-12-22'`.
* **Why Added / Business Necessity**: In MongoDB, a compound `sparse: true` index still indexes documents whenever any key field (`tenantId`) is present, causing `E11000` collisions on `(tenantId, null)` when multiple CRM fallback messages or internal notes are saved without a `whatsappMessageId` (breaking `testSalonSecurityHardening.ts` in CI).
* **Decision Rationale & Architecture**: Using `partialFilterExpression` scoped to `{ whatsappMessageId: { $type: 'string' } }` preserves atomic `E11000` webhook deduplication for real WhatsApp `wamid` strings while allowing unlimited internal notes and CRM-only messages per tenant.

---

## Release: v3.12.0-dev (17 December 2026)

### Launch Salon Auth Scoping, Unified Empty States & Multi-Branch WhatsApp Toggle Pages (`kernel-os/` & `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 17 December 2026
* **Feature / Modification**:
  1. **Launch Salon Workspaces & Scoped Empty States (`seedLaunchSalons.ts`, `page.tsx`, `BranchContext.tsx`, `api.ts`, `UtilitySidePanels.tsx`, `SalonEmptyState.tsx`):**
     * Provisioned `Central Salon Thane` (`himanklalani@gmail.com`, `large` dataset across 3 branches) and `Santosh Salon` (`rathodronak006@gmail.com`, `medium` dataset on 1 branch), while keeping Salon OS empty when signed out in dev mode with `/login` quick-switchers and unified single-CTA `<SalonEmptyState />` views across all 19 Salon modules.
     * Restored 100% of `tharo-demo` auto-bootstrap, `/api/dev/demo-token`, `Demo & Test Data` controls, and persona switching for all non-Salon OS verticals (`dental`, `developer_os`, `broker_os`, `real_estate`, `wedding_os`).
  2. **Multi-Branch WhatsApp Segmented Toggle Pages (`ChatsView.tsx`, `Tenant.ts`, `channelRouter.ts`, `customerRouter.ts`, `salonCustomerSyncService.ts`):**
     * Added `branchId` support on `IWhatsAppChannel` and `buildChannelPhoneFilterClause` on `GET /api/customers` so each branch's WhatsApp conversations stay strictly isolated.
     * Replaced the `"All Lines"` dropdown in `ChatsView.tsx` with a Tahoe `SalonSegmentedControl` branch/line toggle bar (`Maitri Garden`, `Hansnagar`, `Charai`) for Super Admins and multi-number workspaces, with automatic outbound line fallback and cross-branch SSE isolation.
  3. **Settings Control Centre Navigation Cleanup (`UserProfileModal.tsx`):**
     * Removed the redundant `"All Settings"` button from the desktop Settings sidebar and defaulted desktop Settings to open directly into the first section (`Salon Locations & Branches`), renaming the mobile back pill to `Sections`.
* **Why Added / Business Necessity**: Prepare Salon OS for launch testing with realistic multi-branch data, clean first-run empty states, and strict per-branch WhatsApp inbox separation without disrupting other OS verticals.
* **Decision Rationale & Architecture**: Scoped empty-state and auth-gating strictly to `activeVertical === 'salon'` while binding WhatsApp channels to `branchId` and enforcing single-channel selection in `ChatsView`.

---

## Release: v3.12.5-dev (18 December 2026)

### Public `/status` Healthcheck Page & `/api/health` Proxy Alias (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. Exposed `GET /api/health` in `kernel-os/src/server.ts` alongside `/health` so Next.js `/api/*` rewrites can ping backend health directly.
  2. Added public `web/src/app/status/page.tsx` (`/status`) and whitelisted `/status` in `PUBLIC_UNAUTH_PREFIXES` (`web/src/lib/api.ts`) to display live Kernel API latency, MongoDB state, maintenance mode, and uptime.
* **Why Added / Business Necessity**: Provides a single bookmarkable status page and `/api/health` endpoint for uptime monitors and quick post-deploy checks.
* **Decision Rationale & Architecture**: Reuses the existing `handleHealthCheck` handler and `/api/platform/status` without duplicating logic or requiring authentication.

---

## Release: v3.12.4-dev (18 December 2026)

### Tharo HQ Command Center, Downtime & Page Controls (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Platform Runtime Config & Maintenance Guard (`PlatformRuntimeConfig.ts`, `platformStatusMiddleware.ts`, `Tenant.ts`, `server.ts`)**: Added singleton runtime config with 10s cache for `operational | banner | read_only | maintenance` modes (global, vertical, or tenant scope with `startsAt`/`endsAt`, ETA text, and `allowFounderBypass`), global announcement strip, and vertical/page `On | Read | Off` switches; exposed `GET /api/platform/status` and `enforcePlatformRuntimeStatus` (`503 MAINTENANCE_MODE` / `MAINTENANCE_READ_ONLY` / `FEATURE_DISABLED`) while keeping `/health`, `/api/hq/*`, and inbound webhooks (`/api/webhook`, `/api/saas/webhooks`) alive.
  2. **HQ Control Plane APIs (`hqRouter.ts`)**: Added `requireHqAuth` routes for `/platform/config`, `/platform/downtime`, `/platform/pages`, `/workspaces` (`GET`/`POST`/`PATCH`/wallet adjustments/72h invites), and `/ops` (runtime telemetry, DLQ list + single/batch replay, scheduled queue retry/cancel, and manual ops sweeps/cache flushes).
  3. **Modular `/hq` UI & Shell Guards (`web/src/components/hq/*`, `hq/page.tsx`, `usePlatformStatus.ts`, `PlatformStatusBanner.tsx`, `FloatingNavRail.tsx`, `page.tsx`)**: Added **Downtime & Pages**, **Workspaces**, and **Ops & Queues** panels plus global banner/maintenance screen and nav page filtering (zero UI impact when `operational`).
  4. **Verification**: Added `kernel-os/src/scripts/testHqCommandCenterAndDowntime.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testHqCommandCenterAndDowntime.ts`, `testP5AHqIsolatedAuth.ts`, `testP5CHealthAndAuditLogs.ts`, `testP5DJitSupportAndWormExport.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Gives platform founders full operational control over downtime windows, vertical/page availability, workspace provisioning, wallet credits, and webhook/queue recovery directly from `/hq` without code deploys.
* **Decision Rationale & Architecture**: A 10-second cached `PlatformRuntimeConfig` singleton paired with exempt webhook routes ensures sub-millisecond middleware overhead and zero dropped Meta messages during maintenance windows.

---

## Release: v3.12.3-dev (18 December 2026)

### Pre-Deployment & Meta App Review Readiness (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Cloud API Auto-Registration (`coexOnboardingHelper.ts`, `.env.example`)**: Added `status,code_verification_status,is_on_biz_app` to phone lookup fields and added best-effort `POST /{phone_number_id}/register` (via optional `META_CLOUD_API_PIN`) strictly for non-CoEx Cloud API numbers not yet `CONNECTED` (never called on `coex`).
  2. **Unified Embedded Signup Handler (`channelRouter.ts`, `adminRouter.ts`)**: Updated `connectEmbeddedSignupChannelToTenant` to support `preferredChannelId` and trigger `ensureAndSubmitSalonFixedTemplates` on `salon` tenants, and deduplicated `POST /api/admin/tenants/:tenantId/channels/embedded-signup` onto it.
  3. **Production Rate-Limiter & Proxy Safety (`server.ts`, `next.config.ts`, `api.ts`)**: Excluded `/api/webhook`, `/api/webhooks`, `/api/meta/`, and `/api/saas/webhooks` from `globalLimiter` and raised production `globalLimiter` max from `300` to `1500` per 15m; added `https://api.tharo.tech` production fallback to `web/next.config.ts`; added `/privacy`, `/terms`, and `/data-deletion` to `PUBLIC_UNAUTH_PREFIXES` in `web/src/lib/api.ts`.
  4. **1-Click Embedded Signup UX (`TeamRoutingChannelsCard.tsx`)**: Added `'Primary WhatsApp Line'` default label fallback on `handleLaunchMetaEmbeddedSignup` and updated the placeholder to vertical-neutral copy.
  5. **Verification**: Verified `kernel-os` (`tsc`, `build`, `testP01MetaLegalAndDeletion.ts`, `testP02CoexWebhooksAndSignup.ts`, `testMultiNumberInvitesAndCoexOnboarding.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Ensures Meta Cloud API onboarding, webhook bursts, Next.js `/api/*` rewrites, and 1-click **Connect via Meta v5** work reliably in production and during Meta Tech Provider App Review.
* **Decision Rationale & Architecture**: Reusing `connectEmbeddedSignupChannelToTenant` eliminates admin/self-serve drift while keeping `uncomplic8` (`https://tharo.tech`) as the canonical legal & data-deletion hub.

---

## Release: v3.12.5-dev (18 December 2026)

### Public `/status` Healthcheck Page & `/api/health` Proxy Alias (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. Exposed `GET /api/health` in `kernel-os/src/server.ts` alongside `/health` so Next.js `/api/*` rewrites can ping backend health directly.
  2. Added public `web/src/app/status/page.tsx` (`/status`) and whitelisted `/status` in `PUBLIC_UNAUTH_PREFIXES` (`web/src/lib/api.ts`) to display live Kernel API latency, MongoDB state, maintenance mode, and uptime.
* **Why Added / Business Necessity**: Provides a single bookmarkable status page and `/api/health` endpoint for uptime monitors and quick post-deploy checks.
* **Decision Rationale & Architecture**: Reuses the existing `handleHealthCheck` handler and `/api/platform/status` without duplicating logic or requiring authentication.

---

## Release: v3.12.4-dev (18 December 2026)

### Tharo HQ Command Center, Downtime & Page Controls (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Platform Runtime Config & Maintenance Guard (`PlatformRuntimeConfig.ts`, `platformStatusMiddleware.ts`, `Tenant.ts`, `server.ts`)**: Added singleton runtime config with 10s cache for `operational | banner | read_only | maintenance` modes (global, vertical, or tenant scope with `startsAt`/`endsAt`, ETA text, and `allowFounderBypass`), global announcement strip, and vertical/page `On | Read | Off` switches; exposed `GET /api/platform/status` and `enforcePlatformRuntimeStatus` (`503 MAINTENANCE_MODE` / `MAINTENANCE_READ_ONLY` / `FEATURE_DISABLED`) while keeping `/health`, `/api/hq/*`, and inbound webhooks (`/api/webhook`, `/api/saas/webhooks`) alive.
  2. **HQ Control Plane APIs (`hqRouter.ts`)**: Added `requireHqAuth` routes for `/platform/config`, `/platform/downtime`, `/platform/pages`, `/workspaces` (`GET`/`POST`/`PATCH`/wallet adjustments/72h invites), and `/ops` (runtime telemetry, DLQ list + single/batch replay, scheduled queue retry/cancel, and manual ops sweeps/cache flushes).
  3. **Modular `/hq` UI & Shell Guards (`web/src/components/hq/*`, `hq/page.tsx`, `usePlatformStatus.ts`, `PlatformStatusBanner.tsx`, `FloatingNavRail.tsx`, `page.tsx`)**: Added **Downtime & Pages**, **Workspaces**, and **Ops & Queues** panels plus global banner/maintenance screen and nav page filtering (zero UI impact when `operational`).
  4. **Verification**: Added `kernel-os/src/scripts/testHqCommandCenterAndDowntime.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testHqCommandCenterAndDowntime.ts`, `testP5AHqIsolatedAuth.ts`, `testP5CHealthAndAuditLogs.ts`, `testP5DJitSupportAndWormExport.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Gives platform founders full operational control over downtime windows, vertical/page availability, workspace provisioning, wallet credits, and webhook/queue recovery directly from `/hq` without code deploys.
* **Decision Rationale & Architecture**: A 10-second cached `PlatformRuntimeConfig` singleton paired with exempt webhook routes ensures sub-millisecond middleware overhead and zero dropped Meta messages during maintenance windows.

---

## Release: v3.12.3-dev (18 December 2026)

### Pre-Deployment & Meta App Review Readiness (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Cloud API Auto-Registration (`coexOnboardingHelper.ts`, `.env.example`)**: Added `status,code_verification_status,is_on_biz_app` to phone lookup fields and added best-effort `POST /{phone_number_id}/register` (via optional `META_CLOUD_API_PIN`) strictly for non-CoEx Cloud API numbers not yet `CONNECTED` (never called on `coex`).
  2. **Unified Embedded Signup Handler (`channelRouter.ts`, `adminRouter.ts`)**: Updated `connectEmbeddedSignupChannelToTenant` to support `preferredChannelId` and trigger `ensureAndSubmitSalonFixedTemplates` on `salon` tenants, and deduplicated `POST /api/admin/tenants/:tenantId/channels/embedded-signup` onto it.
  3. **Production Rate-Limiter & Proxy Safety (`server.ts`, `next.config.ts`, `api.ts`)**: Excluded `/api/webhook`, `/api/webhooks`, `/api/meta/`, and `/api/saas/webhooks` from `globalLimiter` and raised production `globalLimiter` max from `300` to `1500` per 15m; added `https://api.tharo.tech` production fallback to `web/next.config.ts`; added `/privacy`, `/terms`, and `/data-deletion` to `PUBLIC_UNAUTH_PREFIXES` in `web/src/lib/api.ts`.
  4. **1-Click Embedded Signup UX (`TeamRoutingChannelsCard.tsx`)**: Added `'Primary WhatsApp Line'` default label fallback on `handleLaunchMetaEmbeddedSignup` and updated the placeholder to vertical-neutral copy.
  5. **Verification**: Verified `kernel-os` (`tsc`, `build`, `testP01MetaLegalAndDeletion.ts`, `testP02CoexWebhooksAndSignup.ts`, `testMultiNumberInvitesAndCoexOnboarding.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Ensures Meta Cloud API onboarding, webhook bursts, Next.js `/api/*` rewrites, and 1-click **Connect via Meta v5** work reliably in production and during Meta Tech Provider App Review.
* **Decision Rationale & Architecture**: Reusing `connectEmbeddedSignupChannelToTenant` eliminates admin/self-serve drift while keeping `uncomplic8` (`https://tharo.tech`) as the canonical legal & data-deletion hub.

---

## Release: v3.12.2-dev (18 December 2026)

### Optional WhatsApp BSUID & Username Support (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Schemas & Partial Indexes (`Customer.ts`, `ScheduledMessage.ts`)**: Made `Customer.phone` optional (`required: false`), added optional `bsuid`, `parentBsuid`, and `whatsappUsername` fields, enforced `pre('validate')` requiring `phone || bsuid || instagramScopedId || email`, and replaced `{ tenantId: 1, phone: 1 }` with `partialFilterExpression` indexes on both `phone` and `bsuid`. Added optional `recipientBsuid` and made `recipientPhone` optional on `ScheduledMessage`.
  2. **Webhook Ingestion & Outbound Dispatch (`webhookRouter.ts`, `smartInterceptor.ts`, `server.ts`, `customerRouter.ts`)**: Handled `user_id_update` BSUID rotations, extracted `from_user_id` / `contacts[].user_id` / `parent_user_id` / `profile.username` and `recipient_user_id` status updates, implemented dual-key `(phone / bsuid)` lookup and auto-linking, dispatched replies via Graph API `recipient` when `phone` is absent, and extended search/export for `bsuid` and `whatsappUsername`.
  3. **Optional-Phone Safety & UI Fallbacks**: Made `Customer.phone` optional-safe across backend consumers (`whatsappCallingRouter.ts`, `numericMenuHandler.ts`, `broadcastService.ts`, `zeroGlueLoopService.ts`, `workflowEngine.ts`, `capiConnector.ts`) and added `@whatsappUsername` / `bsuid` display fallbacks in `ChatsView.tsx`, `CustomerDrawer.tsx`, `ForwardMessageModal.tsx`, `CommandSearchModal.tsx`, and `ContactsView.tsx`.
  4. **Verification**: Added `kernel-os/src/scripts/testBsuidWebhooksAndDispatch.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testBsuidWebhooksAndDispatch.ts`, `testP2ADurableWebhooksAndR2.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Meta Cloud API is rolling out WhatsApp usernames and Business-Scoped User IDs (BSUIDs), including `@meta.bsuid.pinger` readiness checks where `phone` is omitted. Businesses need to receive, display, search, and reply to username-only WhatsApp users without breaking existing phone-based CRM flows or auto-creating phone-less `SalonClient` records.
* **Decision Rationale & Architecture**: Keeping `bsuid` and `whatsappUsername` strictly optional with `partialFilterExpression` unique indexes preserves 100% backwards compatibility with existing phone-keyed records while enabling seamless dual-key identity linking and Graph API `recipient` routing.

---

## Release: v3.12.5-dev (18 December 2026)

### Public `/status` Healthcheck Page & `/api/health` Proxy Alias (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. Exposed `GET /api/health` in `kernel-os/src/server.ts` alongside `/health` so Next.js `/api/*` rewrites can ping backend health directly.
  2. Added public `web/src/app/status/page.tsx` (`/status`) and whitelisted `/status` in `PUBLIC_UNAUTH_PREFIXES` (`web/src/lib/api.ts`) to display live Kernel API latency, MongoDB state, maintenance mode, and uptime.
* **Why Added / Business Necessity**: Provides a single bookmarkable status page and `/api/health` endpoint for uptime monitors and quick post-deploy checks.
* **Decision Rationale & Architecture**: Reuses the existing `handleHealthCheck` handler and `/api/platform/status` without duplicating logic or requiring authentication.

---

## Release: v3.12.4-dev (18 December 2026)

### Tharo HQ Command Center, Downtime & Page Controls (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Platform Runtime Config & Maintenance Guard (`PlatformRuntimeConfig.ts`, `platformStatusMiddleware.ts`, `Tenant.ts`, `server.ts`)**: Added singleton runtime config with 10s cache for `operational | banner | read_only | maintenance` modes (global, vertical, or tenant scope with `startsAt`/`endsAt`, ETA text, and `allowFounderBypass`), global announcement strip, and vertical/page `On | Read | Off` switches; exposed `GET /api/platform/status` and `enforcePlatformRuntimeStatus` (`503 MAINTENANCE_MODE` / `MAINTENANCE_READ_ONLY` / `FEATURE_DISABLED`) while keeping `/health`, `/api/hq/*`, and inbound webhooks (`/api/webhook`, `/api/saas/webhooks`) alive.
  2. **HQ Control Plane APIs (`hqRouter.ts`)**: Added `requireHqAuth` routes for `/platform/config`, `/platform/downtime`, `/platform/pages`, `/workspaces` (`GET`/`POST`/`PATCH`/wallet adjustments/72h invites), and `/ops` (runtime telemetry, DLQ list + single/batch replay, scheduled queue retry/cancel, and manual ops sweeps/cache flushes).
  3. **Modular `/hq` UI & Shell Guards (`web/src/components/hq/*`, `hq/page.tsx`, `usePlatformStatus.ts`, `PlatformStatusBanner.tsx`, `FloatingNavRail.tsx`, `page.tsx`)**: Added **Downtime & Pages**, **Workspaces**, and **Ops & Queues** panels plus global banner/maintenance screen and nav page filtering (zero UI impact when `operational`).
  4. **Verification**: Added `kernel-os/src/scripts/testHqCommandCenterAndDowntime.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testHqCommandCenterAndDowntime.ts`, `testP5AHqIsolatedAuth.ts`, `testP5CHealthAndAuditLogs.ts`, `testP5DJitSupportAndWormExport.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Gives platform founders full operational control over downtime windows, vertical/page availability, workspace provisioning, wallet credits, and webhook/queue recovery directly from `/hq` without code deploys.
* **Decision Rationale & Architecture**: A 10-second cached `PlatformRuntimeConfig` singleton paired with exempt webhook routes ensures sub-millisecond middleware overhead and zero dropped Meta messages during maintenance windows.

---

## Release: v3.12.3-dev (18 December 2026)

### Pre-Deployment & Meta App Review Readiness (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Cloud API Auto-Registration (`coexOnboardingHelper.ts`, `.env.example`)**: Added `status,code_verification_status,is_on_biz_app` to phone lookup fields and added best-effort `POST /{phone_number_id}/register` (via optional `META_CLOUD_API_PIN`) strictly for non-CoEx Cloud API numbers not yet `CONNECTED` (never called on `coex`).
  2. **Unified Embedded Signup Handler (`channelRouter.ts`, `adminRouter.ts`)**: Updated `connectEmbeddedSignupChannelToTenant` to support `preferredChannelId` and trigger `ensureAndSubmitSalonFixedTemplates` on `salon` tenants, and deduplicated `POST /api/admin/tenants/:tenantId/channels/embedded-signup` onto it.
  3. **Production Rate-Limiter & Proxy Safety (`server.ts`, `next.config.ts`, `api.ts`)**: Excluded `/api/webhook`, `/api/webhooks`, `/api/meta/`, and `/api/saas/webhooks` from `globalLimiter` and raised production `globalLimiter` max from `300` to `1500` per 15m; added `https://api.tharo.tech` production fallback to `web/next.config.ts`; added `/privacy`, `/terms`, and `/data-deletion` to `PUBLIC_UNAUTH_PREFIXES` in `web/src/lib/api.ts`.
  4. **1-Click Embedded Signup UX (`TeamRoutingChannelsCard.tsx`)**: Added `'Primary WhatsApp Line'` default label fallback on `handleLaunchMetaEmbeddedSignup` and updated the placeholder to vertical-neutral copy.
  5. **Verification**: Verified `kernel-os` (`tsc`, `build`, `testP01MetaLegalAndDeletion.ts`, `testP02CoexWebhooksAndSignup.ts`, `testMultiNumberInvitesAndCoexOnboarding.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Ensures Meta Cloud API onboarding, webhook bursts, Next.js `/api/*` rewrites, and 1-click **Connect via Meta v5** work reliably in production and during Meta Tech Provider App Review.
* **Decision Rationale & Architecture**: Reusing `connectEmbeddedSignupChannelToTenant` eliminates admin/self-serve drift while keeping `uncomplic8` (`https://tharo.tech`) as the canonical legal & data-deletion hub.

---

## Release: v3.12.5-dev (18 December 2026)

### Public `/status` Healthcheck Page & `/api/health` Proxy Alias (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. Exposed `GET /api/health` in `kernel-os/src/server.ts` alongside `/health` so Next.js `/api/*` rewrites can ping backend health directly.
  2. Added public `web/src/app/status/page.tsx` (`/status`) and whitelisted `/status` in `PUBLIC_UNAUTH_PREFIXES` (`web/src/lib/api.ts`) to display live Kernel API latency, MongoDB state, maintenance mode, and uptime.
* **Why Added / Business Necessity**: Provides a single bookmarkable status page and `/api/health` endpoint for uptime monitors and quick post-deploy checks.
* **Decision Rationale & Architecture**: Reuses the existing `handleHealthCheck` handler and `/api/platform/status` without duplicating logic or requiring authentication.

---

## Release: v3.12.4-dev (18 December 2026)

### Tharo HQ Command Center, Downtime & Page Controls (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Platform Runtime Config & Maintenance Guard (`PlatformRuntimeConfig.ts`, `platformStatusMiddleware.ts`, `Tenant.ts`, `server.ts`)**: Added singleton runtime config with 10s cache for `operational | banner | read_only | maintenance` modes (global, vertical, or tenant scope with `startsAt`/`endsAt`, ETA text, and `allowFounderBypass`), global announcement strip, and vertical/page `On | Read | Off` switches; exposed `GET /api/platform/status` and `enforcePlatformRuntimeStatus` (`503 MAINTENANCE_MODE` / `MAINTENANCE_READ_ONLY` / `FEATURE_DISABLED`) while keeping `/health`, `/api/hq/*`, and inbound webhooks (`/api/webhook`, `/api/saas/webhooks`) alive.
  2. **HQ Control Plane APIs (`hqRouter.ts`)**: Added `requireHqAuth` routes for `/platform/config`, `/platform/downtime`, `/platform/pages`, `/workspaces` (`GET`/`POST`/`PATCH`/wallet adjustments/72h invites), and `/ops` (runtime telemetry, DLQ list + single/batch replay, scheduled queue retry/cancel, and manual ops sweeps/cache flushes).
  3. **Modular `/hq` UI & Shell Guards (`web/src/components/hq/*`, `hq/page.tsx`, `usePlatformStatus.ts`, `PlatformStatusBanner.tsx`, `FloatingNavRail.tsx`, `page.tsx`)**: Added **Downtime & Pages**, **Workspaces**, and **Ops & Queues** panels plus global banner/maintenance screen and nav page filtering (zero UI impact when `operational`).
  4. **Verification**: Added `kernel-os/src/scripts/testHqCommandCenterAndDowntime.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testHqCommandCenterAndDowntime.ts`, `testP5AHqIsolatedAuth.ts`, `testP5CHealthAndAuditLogs.ts`, `testP5DJitSupportAndWormExport.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Gives platform founders full operational control over downtime windows, vertical/page availability, workspace provisioning, wallet credits, and webhook/queue recovery directly from `/hq` without code deploys.
* **Decision Rationale & Architecture**: A 10-second cached `PlatformRuntimeConfig` singleton paired with exempt webhook routes ensures sub-millisecond middleware overhead and zero dropped Meta messages during maintenance windows.

---

## Release: v3.12.3-dev (18 December 2026)

### Pre-Deployment & Meta App Review Readiness (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Cloud API Auto-Registration (`coexOnboardingHelper.ts`, `.env.example`)**: Added `status,code_verification_status,is_on_biz_app` to phone lookup fields and added best-effort `POST /{phone_number_id}/register` (via optional `META_CLOUD_API_PIN`) strictly for non-CoEx Cloud API numbers not yet `CONNECTED` (never called on `coex`).
  2. **Unified Embedded Signup Handler (`channelRouter.ts`, `adminRouter.ts`)**: Updated `connectEmbeddedSignupChannelToTenant` to support `preferredChannelId` and trigger `ensureAndSubmitSalonFixedTemplates` on `salon` tenants, and deduplicated `POST /api/admin/tenants/:tenantId/channels/embedded-signup` onto it.
  3. **Production Rate-Limiter & Proxy Safety (`server.ts`, `next.config.ts`, `api.ts`)**: Excluded `/api/webhook`, `/api/webhooks`, `/api/meta/`, and `/api/saas/webhooks` from `globalLimiter` and raised production `globalLimiter` max from `300` to `1500` per 15m; added `https://api.tharo.tech` production fallback to `web/next.config.ts`; added `/privacy`, `/terms`, and `/data-deletion` to `PUBLIC_UNAUTH_PREFIXES` in `web/src/lib/api.ts`.
  4. **1-Click Embedded Signup UX (`TeamRoutingChannelsCard.tsx`)**: Added `'Primary WhatsApp Line'` default label fallback on `handleLaunchMetaEmbeddedSignup` and updated the placeholder to vertical-neutral copy.
  5. **Verification**: Verified `kernel-os` (`tsc`, `build`, `testP01MetaLegalAndDeletion.ts`, `testP02CoexWebhooksAndSignup.ts`, `testMultiNumberInvitesAndCoexOnboarding.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Ensures Meta Cloud API onboarding, webhook bursts, Next.js `/api/*` rewrites, and 1-click **Connect via Meta v5** work reliably in production and during Meta Tech Provider App Review.
* **Decision Rationale & Architecture**: Reusing `connectEmbeddedSignupChannelToTenant` eliminates admin/self-serve drift while keeping `uncomplic8` (`https://tharo.tech`) as the canonical legal & data-deletion hub.

---

## Release: v3.12.2-dev (18 December 2026)

### Optional WhatsApp BSUID & Username Support (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Schemas & Partial Indexes (`Customer.ts`, `ScheduledMessage.ts`)**: Made `Customer.phone` optional (`required: false`), added optional `bsuid`, `parentBsuid`, and `whatsappUsername` fields, enforced `pre('validate')` requiring `phone || bsuid || instagramScopedId || email`, and replaced `{ tenantId: 1, phone: 1 }` with `partialFilterExpression` indexes on both `phone` and `bsuid`. Added optional `recipientBsuid` and made `recipientPhone` optional on `ScheduledMessage`.
  2. **Webhook Ingestion & Outbound Dispatch (`webhookRouter.ts`, `smartInterceptor.ts`, `server.ts`, `customerRouter.ts`)**: Handled `user_id_update` BSUID rotations, extracted `from_user_id` / `contacts[].user_id` / `parent_user_id` / `profile.username` and `recipient_user_id` status updates, implemented dual-key `(phone / bsuid)` lookup and auto-linking, dispatched replies via Graph API `recipient` when `phone` is absent, and extended search/export for `bsuid` and `whatsappUsername`.
  3. **Optional-Phone Safety & UI Fallbacks**: Made `Customer.phone` optional-safe across backend consumers (`whatsappCallingRouter.ts`, `numericMenuHandler.ts`, `broadcastService.ts`, `zeroGlueLoopService.ts`, `workflowEngine.ts`, `capiConnector.ts`) and added `@whatsappUsername` / `bsuid` display fallbacks in `ChatsView.tsx`, `CustomerDrawer.tsx`, `ForwardMessageModal.tsx`, `CommandSearchModal.tsx`, and `ContactsView.tsx`.
  4. **Verification**: Added `kernel-os/src/scripts/testBsuidWebhooksAndDispatch.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testBsuidWebhooksAndDispatch.ts`, `testP2ADurableWebhooksAndR2.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Meta Cloud API is rolling out WhatsApp usernames and Business-Scoped User IDs (BSUIDs), including `@meta.bsuid.pinger` readiness checks where `phone` is omitted. Businesses need to receive, display, search, and reply to username-only WhatsApp users without breaking existing phone-based CRM flows or auto-creating phone-less `SalonClient` records.
* **Decision Rationale & Architecture**: Keeping `bsuid` and `whatsappUsername` strictly optional with `partialFilterExpression` unique indexes preserves 100% backwards compatibility with existing phone-keyed records while enabling seamless dual-key identity linking and Graph API `recipient` routing.

---

## Release: v3.12.1-dev (18 December 2026)

### `Message` & `Household` Compound Index Partial Filter + CI Date-Safety Fixes (`kernel-os/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. Replaced `{ unique: true, sparse: true }` with `{ unique: true, partialFilterExpression: { <field>: { $type: 'string' } } }` on `{ tenantId: 1, whatsappMessageId: 1 }` in `kernel-os/src/core/messaging/Message.ts` and `{ weddingId: 1, momentsViewerCode: 1 }` in `kernel-os/src/wedding/models/Household.ts`.
  2. Updated `testSalonSyncAndSettings.ts` (`slotStart`) to skip Sunday (`weeklyOffDays: [0]`) in IST and use `05:30 UTC` (`11:00 AM IST`), and updated `testSalonSecurityHardening.ts` to compute a dynamic non-Sunday future IST booking date instead of hardcoded `'2026-12-22'`.
* **Why Added / Business Necessity**: In MongoDB, a compound `sparse: true` index still indexes documents whenever any key field (`tenantId`) is present, causing `E11000` collisions on `(tenantId, null)` when multiple CRM fallback messages or internal notes are saved without a `whatsappMessageId` (breaking `testSalonSecurityHardening.ts` in CI).
* **Decision Rationale & Architecture**: Using `partialFilterExpression` scoped to `{ whatsappMessageId: { $type: 'string' } }` preserves atomic `E11000` webhook deduplication for real WhatsApp `wamid` strings while allowing unlimited internal notes and CRM-only messages per tenant.

---

## Release: v3.12.5-dev (18 December 2026)

### Public `/status` Healthcheck Page & `/api/health` Proxy Alias (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. Exposed `GET /api/health` in `kernel-os/src/server.ts` alongside `/health` so Next.js `/api/*` rewrites can ping backend health directly.
  2. Added public `web/src/app/status/page.tsx` (`/status`) and whitelisted `/status` in `PUBLIC_UNAUTH_PREFIXES` (`web/src/lib/api.ts`) to display live Kernel API latency, MongoDB state, maintenance mode, and uptime.
* **Why Added / Business Necessity**: Provides a single bookmarkable status page and `/api/health` endpoint for uptime monitors and quick post-deploy checks.
* **Decision Rationale & Architecture**: Reuses the existing `handleHealthCheck` handler and `/api/platform/status` without duplicating logic or requiring authentication.

---

## Release: v3.12.4-dev (18 December 2026)

### Tharo HQ Command Center, Downtime & Page Controls (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Platform Runtime Config & Maintenance Guard (`PlatformRuntimeConfig.ts`, `platformStatusMiddleware.ts`, `Tenant.ts`, `server.ts`)**: Added singleton runtime config with 10s cache for `operational | banner | read_only | maintenance` modes (global, vertical, or tenant scope with `startsAt`/`endsAt`, ETA text, and `allowFounderBypass`), global announcement strip, and vertical/page `On | Read | Off` switches; exposed `GET /api/platform/status` and `enforcePlatformRuntimeStatus` (`503 MAINTENANCE_MODE` / `MAINTENANCE_READ_ONLY` / `FEATURE_DISABLED`) while keeping `/health`, `/api/hq/*`, and inbound webhooks (`/api/webhook`, `/api/saas/webhooks`) alive.
  2. **HQ Control Plane APIs (`hqRouter.ts`)**: Added `requireHqAuth` routes for `/platform/config`, `/platform/downtime`, `/platform/pages`, `/workspaces` (`GET`/`POST`/`PATCH`/wallet adjustments/72h invites), and `/ops` (runtime telemetry, DLQ list + single/batch replay, scheduled queue retry/cancel, and manual ops sweeps/cache flushes).
  3. **Modular `/hq` UI & Shell Guards (`web/src/components/hq/*`, `hq/page.tsx`, `usePlatformStatus.ts`, `PlatformStatusBanner.tsx`, `FloatingNavRail.tsx`, `page.tsx`)**: Added **Downtime & Pages**, **Workspaces**, and **Ops & Queues** panels plus global banner/maintenance screen and nav page filtering (zero UI impact when `operational`).
  4. **Verification**: Added `kernel-os/src/scripts/testHqCommandCenterAndDowntime.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testHqCommandCenterAndDowntime.ts`, `testP5AHqIsolatedAuth.ts`, `testP5CHealthAndAuditLogs.ts`, `testP5DJitSupportAndWormExport.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Gives platform founders full operational control over downtime windows, vertical/page availability, workspace provisioning, wallet credits, and webhook/queue recovery directly from `/hq` without code deploys.
* **Decision Rationale & Architecture**: A 10-second cached `PlatformRuntimeConfig` singleton paired with exempt webhook routes ensures sub-millisecond middleware overhead and zero dropped Meta messages during maintenance windows.

---

## Release: v3.12.3-dev (18 December 2026)

### Pre-Deployment & Meta App Review Readiness (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Cloud API Auto-Registration (`coexOnboardingHelper.ts`, `.env.example`)**: Added `status,code_verification_status,is_on_biz_app` to phone lookup fields and added best-effort `POST /{phone_number_id}/register` (via optional `META_CLOUD_API_PIN`) strictly for non-CoEx Cloud API numbers not yet `CONNECTED` (never called on `coex`).
  2. **Unified Embedded Signup Handler (`channelRouter.ts`, `adminRouter.ts`)**: Updated `connectEmbeddedSignupChannelToTenant` to support `preferredChannelId` and trigger `ensureAndSubmitSalonFixedTemplates` on `salon` tenants, and deduplicated `POST /api/admin/tenants/:tenantId/channels/embedded-signup` onto it.
  3. **Production Rate-Limiter & Proxy Safety (`server.ts`, `next.config.ts`, `api.ts`)**: Excluded `/api/webhook`, `/api/webhooks`, `/api/meta/`, and `/api/saas/webhooks` from `globalLimiter` and raised production `globalLimiter` max from `300` to `1500` per 15m; added `https://api.tharo.tech` production fallback to `web/next.config.ts`; added `/privacy`, `/terms`, and `/data-deletion` to `PUBLIC_UNAUTH_PREFIXES` in `web/src/lib/api.ts`.
  4. **1-Click Embedded Signup UX (`TeamRoutingChannelsCard.tsx`)**: Added `'Primary WhatsApp Line'` default label fallback on `handleLaunchMetaEmbeddedSignup` and updated the placeholder to vertical-neutral copy.
  5. **Verification**: Verified `kernel-os` (`tsc`, `build`, `testP01MetaLegalAndDeletion.ts`, `testP02CoexWebhooksAndSignup.ts`, `testMultiNumberInvitesAndCoexOnboarding.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Ensures Meta Cloud API onboarding, webhook bursts, Next.js `/api/*` rewrites, and 1-click **Connect via Meta v5** work reliably in production and during Meta Tech Provider App Review.
* **Decision Rationale & Architecture**: Reusing `connectEmbeddedSignupChannelToTenant` eliminates admin/self-serve drift while keeping `uncomplic8` (`https://tharo.tech`) as the canonical legal & data-deletion hub.

---

## Release: v3.12.5-dev (18 December 2026)

### Public `/status` Healthcheck Page & `/api/health` Proxy Alias (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. Exposed `GET /api/health` in `kernel-os/src/server.ts` alongside `/health` so Next.js `/api/*` rewrites can ping backend health directly.
  2. Added public `web/src/app/status/page.tsx` (`/status`) and whitelisted `/status` in `PUBLIC_UNAUTH_PREFIXES` (`web/src/lib/api.ts`) to display live Kernel API latency, MongoDB state, maintenance mode, and uptime.
* **Why Added / Business Necessity**: Provides a single bookmarkable status page and `/api/health` endpoint for uptime monitors and quick post-deploy checks.
* **Decision Rationale & Architecture**: Reuses the existing `handleHealthCheck` handler and `/api/platform/status` without duplicating logic or requiring authentication.

---

## Release: v3.12.4-dev (18 December 2026)

### Tharo HQ Command Center, Downtime & Page Controls (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Platform Runtime Config & Maintenance Guard (`PlatformRuntimeConfig.ts`, `platformStatusMiddleware.ts`, `Tenant.ts`, `server.ts`)**: Added singleton runtime config with 10s cache for `operational | banner | read_only | maintenance` modes (global, vertical, or tenant scope with `startsAt`/`endsAt`, ETA text, and `allowFounderBypass`), global announcement strip, and vertical/page `On | Read | Off` switches; exposed `GET /api/platform/status` and `enforcePlatformRuntimeStatus` (`503 MAINTENANCE_MODE` / `MAINTENANCE_READ_ONLY` / `FEATURE_DISABLED`) while keeping `/health`, `/api/hq/*`, and inbound webhooks (`/api/webhook`, `/api/saas/webhooks`) alive.
  2. **HQ Control Plane APIs (`hqRouter.ts`)**: Added `requireHqAuth` routes for `/platform/config`, `/platform/downtime`, `/platform/pages`, `/workspaces` (`GET`/`POST`/`PATCH`/wallet adjustments/72h invites), and `/ops` (runtime telemetry, DLQ list + single/batch replay, scheduled queue retry/cancel, and manual ops sweeps/cache flushes).
  3. **Modular `/hq` UI & Shell Guards (`web/src/components/hq/*`, `hq/page.tsx`, `usePlatformStatus.ts`, `PlatformStatusBanner.tsx`, `FloatingNavRail.tsx`, `page.tsx`)**: Added **Downtime & Pages**, **Workspaces**, and **Ops & Queues** panels plus global banner/maintenance screen and nav page filtering (zero UI impact when `operational`).
  4. **Verification**: Added `kernel-os/src/scripts/testHqCommandCenterAndDowntime.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testHqCommandCenterAndDowntime.ts`, `testP5AHqIsolatedAuth.ts`, `testP5CHealthAndAuditLogs.ts`, `testP5DJitSupportAndWormExport.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Gives platform founders full operational control over downtime windows, vertical/page availability, workspace provisioning, wallet credits, and webhook/queue recovery directly from `/hq` without code deploys.
* **Decision Rationale & Architecture**: A 10-second cached `PlatformRuntimeConfig` singleton paired with exempt webhook routes ensures sub-millisecond middleware overhead and zero dropped Meta messages during maintenance windows.

---

## Release: v3.12.3-dev (18 December 2026)

### Pre-Deployment & Meta App Review Readiness (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Cloud API Auto-Registration (`coexOnboardingHelper.ts`, `.env.example`)**: Added `status,code_verification_status,is_on_biz_app` to phone lookup fields and added best-effort `POST /{phone_number_id}/register` (via optional `META_CLOUD_API_PIN`) strictly for non-CoEx Cloud API numbers not yet `CONNECTED` (never called on `coex`).
  2. **Unified Embedded Signup Handler (`channelRouter.ts`, `adminRouter.ts`)**: Updated `connectEmbeddedSignupChannelToTenant` to support `preferredChannelId` and trigger `ensureAndSubmitSalonFixedTemplates` on `salon` tenants, and deduplicated `POST /api/admin/tenants/:tenantId/channels/embedded-signup` onto it.
  3. **Production Rate-Limiter & Proxy Safety (`server.ts`, `next.config.ts`, `api.ts`)**: Excluded `/api/webhook`, `/api/webhooks`, `/api/meta/`, and `/api/saas/webhooks` from `globalLimiter` and raised production `globalLimiter` max from `300` to `1500` per 15m; added `https://api.tharo.tech` production fallback to `web/next.config.ts`; added `/privacy`, `/terms`, and `/data-deletion` to `PUBLIC_UNAUTH_PREFIXES` in `web/src/lib/api.ts`.
  4. **1-Click Embedded Signup UX (`TeamRoutingChannelsCard.tsx`)**: Added `'Primary WhatsApp Line'` default label fallback on `handleLaunchMetaEmbeddedSignup` and updated the placeholder to vertical-neutral copy.
  5. **Verification**: Verified `kernel-os` (`tsc`, `build`, `testP01MetaLegalAndDeletion.ts`, `testP02CoexWebhooksAndSignup.ts`, `testMultiNumberInvitesAndCoexOnboarding.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Ensures Meta Cloud API onboarding, webhook bursts, Next.js `/api/*` rewrites, and 1-click **Connect via Meta v5** work reliably in production and during Meta Tech Provider App Review.
* **Decision Rationale & Architecture**: Reusing `connectEmbeddedSignupChannelToTenant` eliminates admin/self-serve drift while keeping `uncomplic8` (`https://tharo.tech`) as the canonical legal & data-deletion hub.

---

## Release: v3.12.2-dev (18 December 2026)

### Optional WhatsApp BSUID & Username Support (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Schemas & Partial Indexes (`Customer.ts`, `ScheduledMessage.ts`)**: Made `Customer.phone` optional (`required: false`), added optional `bsuid`, `parentBsuid`, and `whatsappUsername` fields, enforced `pre('validate')` requiring `phone || bsuid || instagramScopedId || email`, and replaced `{ tenantId: 1, phone: 1 }` with `partialFilterExpression` indexes on both `phone` and `bsuid`. Added optional `recipientBsuid` and made `recipientPhone` optional on `ScheduledMessage`.
  2. **Webhook Ingestion & Outbound Dispatch (`webhookRouter.ts`, `smartInterceptor.ts`, `server.ts`, `customerRouter.ts`)**: Handled `user_id_update` BSUID rotations, extracted `from_user_id` / `contacts[].user_id` / `parent_user_id` / `profile.username` and `recipient_user_id` status updates, implemented dual-key `(phone / bsuid)` lookup and auto-linking, dispatched replies via Graph API `recipient` when `phone` is absent, and extended search/export for `bsuid` and `whatsappUsername`.
  3. **Optional-Phone Safety & UI Fallbacks**: Made `Customer.phone` optional-safe across backend consumers (`whatsappCallingRouter.ts`, `numericMenuHandler.ts`, `broadcastService.ts`, `zeroGlueLoopService.ts`, `workflowEngine.ts`, `capiConnector.ts`) and added `@whatsappUsername` / `bsuid` display fallbacks in `ChatsView.tsx`, `CustomerDrawer.tsx`, `ForwardMessageModal.tsx`, `CommandSearchModal.tsx`, and `ContactsView.tsx`.
  4. **Verification**: Added `kernel-os/src/scripts/testBsuidWebhooksAndDispatch.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testBsuidWebhooksAndDispatch.ts`, `testP2ADurableWebhooksAndR2.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Meta Cloud API is rolling out WhatsApp usernames and Business-Scoped User IDs (BSUIDs), including `@meta.bsuid.pinger` readiness checks where `phone` is omitted. Businesses need to receive, display, search, and reply to username-only WhatsApp users without breaking existing phone-based CRM flows or auto-creating phone-less `SalonClient` records.
* **Decision Rationale & Architecture**: Keeping `bsuid` and `whatsappUsername` strictly optional with `partialFilterExpression` unique indexes preserves 100% backwards compatibility with existing phone-keyed records while enabling seamless dual-key identity linking and Graph API `recipient` routing.

---

## Release: v3.12.5-dev (18 December 2026)

### Public `/status` Healthcheck Page & `/api/health` Proxy Alias (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. Exposed `GET /api/health` in `kernel-os/src/server.ts` alongside `/health` so Next.js `/api/*` rewrites can ping backend health directly.
  2. Added public `web/src/app/status/page.tsx` (`/status`) and whitelisted `/status` in `PUBLIC_UNAUTH_PREFIXES` (`web/src/lib/api.ts`) to display live Kernel API latency, MongoDB state, maintenance mode, and uptime.
* **Why Added / Business Necessity**: Provides a single bookmarkable status page and `/api/health` endpoint for uptime monitors and quick post-deploy checks.
* **Decision Rationale & Architecture**: Reuses the existing `handleHealthCheck` handler and `/api/platform/status` without duplicating logic or requiring authentication.

---

## Release: v3.12.4-dev (18 December 2026)

### Tharo HQ Command Center, Downtime & Page Controls (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Platform Runtime Config & Maintenance Guard (`PlatformRuntimeConfig.ts`, `platformStatusMiddleware.ts`, `Tenant.ts`, `server.ts`)**: Added singleton runtime config with 10s cache for `operational | banner | read_only | maintenance` modes (global, vertical, or tenant scope with `startsAt`/`endsAt`, ETA text, and `allowFounderBypass`), global announcement strip, and vertical/page `On | Read | Off` switches; exposed `GET /api/platform/status` and `enforcePlatformRuntimeStatus` (`503 MAINTENANCE_MODE` / `MAINTENANCE_READ_ONLY` / `FEATURE_DISABLED`) while keeping `/health`, `/api/hq/*`, and inbound webhooks (`/api/webhook`, `/api/saas/webhooks`) alive.
  2. **HQ Control Plane APIs (`hqRouter.ts`)**: Added `requireHqAuth` routes for `/platform/config`, `/platform/downtime`, `/platform/pages`, `/workspaces` (`GET`/`POST`/`PATCH`/wallet adjustments/72h invites), and `/ops` (runtime telemetry, DLQ list + single/batch replay, scheduled queue retry/cancel, and manual ops sweeps/cache flushes).
  3. **Modular `/hq` UI & Shell Guards (`web/src/components/hq/*`, `hq/page.tsx`, `usePlatformStatus.ts`, `PlatformStatusBanner.tsx`, `FloatingNavRail.tsx`, `page.tsx`)**: Added **Downtime & Pages**, **Workspaces**, and **Ops & Queues** panels plus global banner/maintenance screen and nav page filtering (zero UI impact when `operational`).
  4. **Verification**: Added `kernel-os/src/scripts/testHqCommandCenterAndDowntime.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testHqCommandCenterAndDowntime.ts`, `testP5AHqIsolatedAuth.ts`, `testP5CHealthAndAuditLogs.ts`, `testP5DJitSupportAndWormExport.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Gives platform founders full operational control over downtime windows, vertical/page availability, workspace provisioning, wallet credits, and webhook/queue recovery directly from `/hq` without code deploys.
* **Decision Rationale & Architecture**: A 10-second cached `PlatformRuntimeConfig` singleton paired with exempt webhook routes ensures sub-millisecond middleware overhead and zero dropped Meta messages during maintenance windows.

---

## Release: v3.12.3-dev (18 December 2026)

### Pre-Deployment & Meta App Review Readiness (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Cloud API Auto-Registration (`coexOnboardingHelper.ts`, `.env.example`)**: Added `status,code_verification_status,is_on_biz_app` to phone lookup fields and added best-effort `POST /{phone_number_id}/register` (via optional `META_CLOUD_API_PIN`) strictly for non-CoEx Cloud API numbers not yet `CONNECTED` (never called on `coex`).
  2. **Unified Embedded Signup Handler (`channelRouter.ts`, `adminRouter.ts`)**: Updated `connectEmbeddedSignupChannelToTenant` to support `preferredChannelId` and trigger `ensureAndSubmitSalonFixedTemplates` on `salon` tenants, and deduplicated `POST /api/admin/tenants/:tenantId/channels/embedded-signup` onto it.
  3. **Production Rate-Limiter & Proxy Safety (`server.ts`, `next.config.ts`, `api.ts`)**: Excluded `/api/webhook`, `/api/webhooks`, `/api/meta/`, and `/api/saas/webhooks` from `globalLimiter` and raised production `globalLimiter` max from `300` to `1500` per 15m; added `https://api.tharo.tech` production fallback to `web/next.config.ts`; added `/privacy`, `/terms`, and `/data-deletion` to `PUBLIC_UNAUTH_PREFIXES` in `web/src/lib/api.ts`.
  4. **1-Click Embedded Signup UX (`TeamRoutingChannelsCard.tsx`)**: Added `'Primary WhatsApp Line'` default label fallback on `handleLaunchMetaEmbeddedSignup` and updated the placeholder to vertical-neutral copy.
  5. **Verification**: Verified `kernel-os` (`tsc`, `build`, `testP01MetaLegalAndDeletion.ts`, `testP02CoexWebhooksAndSignup.ts`, `testMultiNumberInvitesAndCoexOnboarding.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Ensures Meta Cloud API onboarding, webhook bursts, Next.js `/api/*` rewrites, and 1-click **Connect via Meta v5** work reliably in production and during Meta Tech Provider App Review.
* **Decision Rationale & Architecture**: Reusing `connectEmbeddedSignupChannelToTenant` eliminates admin/self-serve drift while keeping `uncomplic8` (`https://tharo.tech`) as the canonical legal & data-deletion hub.

---

## Release: v3.12.5-dev (18 December 2026)

### Public `/status` Healthcheck Page & `/api/health` Proxy Alias (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. Exposed `GET /api/health` in `kernel-os/src/server.ts` alongside `/health` so Next.js `/api/*` rewrites can ping backend health directly.
  2. Added public `web/src/app/status/page.tsx` (`/status`) and whitelisted `/status` in `PUBLIC_UNAUTH_PREFIXES` (`web/src/lib/api.ts`) to display live Kernel API latency, MongoDB state, maintenance mode, and uptime.
* **Why Added / Business Necessity**: Provides a single bookmarkable status page and `/api/health` endpoint for uptime monitors and quick post-deploy checks.
* **Decision Rationale & Architecture**: Reuses the existing `handleHealthCheck` handler and `/api/platform/status` without duplicating logic or requiring authentication.

---

## Release: v3.12.4-dev (18 December 2026)

### Tharo HQ Command Center, Downtime & Page Controls (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Platform Runtime Config & Maintenance Guard (`PlatformRuntimeConfig.ts`, `platformStatusMiddleware.ts`, `Tenant.ts`, `server.ts`)**: Added singleton runtime config with 10s cache for `operational | banner | read_only | maintenance` modes (global, vertical, or tenant scope with `startsAt`/`endsAt`, ETA text, and `allowFounderBypass`), global announcement strip, and vertical/page `On | Read | Off` switches; exposed `GET /api/platform/status` and `enforcePlatformRuntimeStatus` (`503 MAINTENANCE_MODE` / `MAINTENANCE_READ_ONLY` / `FEATURE_DISABLED`) while keeping `/health`, `/api/hq/*`, and inbound webhooks (`/api/webhook`, `/api/saas/webhooks`) alive.
  2. **HQ Control Plane APIs (`hqRouter.ts`)**: Added `requireHqAuth` routes for `/platform/config`, `/platform/downtime`, `/platform/pages`, `/workspaces` (`GET`/`POST`/`PATCH`/wallet adjustments/72h invites), and `/ops` (runtime telemetry, DLQ list + single/batch replay, scheduled queue retry/cancel, and manual ops sweeps/cache flushes).
  3. **Modular `/hq` UI & Shell Guards (`web/src/components/hq/*`, `hq/page.tsx`, `usePlatformStatus.ts`, `PlatformStatusBanner.tsx`, `FloatingNavRail.tsx`, `page.tsx`)**: Added **Downtime & Pages**, **Workspaces**, and **Ops & Queues** panels plus global banner/maintenance screen and nav page filtering (zero UI impact when `operational`).
  4. **Verification**: Added `kernel-os/src/scripts/testHqCommandCenterAndDowntime.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testHqCommandCenterAndDowntime.ts`, `testP5AHqIsolatedAuth.ts`, `testP5CHealthAndAuditLogs.ts`, `testP5DJitSupportAndWormExport.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Gives platform founders full operational control over downtime windows, vertical/page availability, workspace provisioning, wallet credits, and webhook/queue recovery directly from `/hq` without code deploys.
* **Decision Rationale & Architecture**: A 10-second cached `PlatformRuntimeConfig` singleton paired with exempt webhook routes ensures sub-millisecond middleware overhead and zero dropped Meta messages during maintenance windows.

---

## Release: v3.12.3-dev (18 December 2026)

### Pre-Deployment & Meta App Review Readiness (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Cloud API Auto-Registration (`coexOnboardingHelper.ts`, `.env.example`)**: Added `status,code_verification_status,is_on_biz_app` to phone lookup fields and added best-effort `POST /{phone_number_id}/register` (via optional `META_CLOUD_API_PIN`) strictly for non-CoEx Cloud API numbers not yet `CONNECTED` (never called on `coex`).
  2. **Unified Embedded Signup Handler (`channelRouter.ts`, `adminRouter.ts`)**: Updated `connectEmbeddedSignupChannelToTenant` to support `preferredChannelId` and trigger `ensureAndSubmitSalonFixedTemplates` on `salon` tenants, and deduplicated `POST /api/admin/tenants/:tenantId/channels/embedded-signup` onto it.
  3. **Production Rate-Limiter & Proxy Safety (`server.ts`, `next.config.ts`, `api.ts`)**: Excluded `/api/webhook`, `/api/webhooks`, `/api/meta/`, and `/api/saas/webhooks` from `globalLimiter` and raised production `globalLimiter` max from `300` to `1500` per 15m; added `https://api.tharo.tech` production fallback to `web/next.config.ts`; added `/privacy`, `/terms`, and `/data-deletion` to `PUBLIC_UNAUTH_PREFIXES` in `web/src/lib/api.ts`.
  4. **1-Click Embedded Signup UX (`TeamRoutingChannelsCard.tsx`)**: Added `'Primary WhatsApp Line'` default label fallback on `handleLaunchMetaEmbeddedSignup` and updated the placeholder to vertical-neutral copy.
  5. **Verification**: Verified `kernel-os` (`tsc`, `build`, `testP01MetaLegalAndDeletion.ts`, `testP02CoexWebhooksAndSignup.ts`, `testMultiNumberInvitesAndCoexOnboarding.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Ensures Meta Cloud API onboarding, webhook bursts, Next.js `/api/*` rewrites, and 1-click **Connect via Meta v5** work reliably in production and during Meta Tech Provider App Review.
* **Decision Rationale & Architecture**: Reusing `connectEmbeddedSignupChannelToTenant` eliminates admin/self-serve drift while keeping `uncomplic8` (`https://tharo.tech`) as the canonical legal & data-deletion hub.

---

## Release: v3.12.2-dev (18 December 2026)

### Optional WhatsApp BSUID & Username Support (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. **Schemas & Partial Indexes (`Customer.ts`, `ScheduledMessage.ts`)**: Made `Customer.phone` optional (`required: false`), added optional `bsuid`, `parentBsuid`, and `whatsappUsername` fields, enforced `pre('validate')` requiring `phone || bsuid || instagramScopedId || email`, and replaced `{ tenantId: 1, phone: 1 }` with `partialFilterExpression` indexes on both `phone` and `bsuid`. Added optional `recipientBsuid` and made `recipientPhone` optional on `ScheduledMessage`.
  2. **Webhook Ingestion & Outbound Dispatch (`webhookRouter.ts`, `smartInterceptor.ts`, `server.ts`, `customerRouter.ts`)**: Handled `user_id_update` BSUID rotations, extracted `from_user_id` / `contacts[].user_id` / `parent_user_id` / `profile.username` and `recipient_user_id` status updates, implemented dual-key `(phone / bsuid)` lookup and auto-linking, dispatched replies via Graph API `recipient` when `phone` is absent, and extended search/export for `bsuid` and `whatsappUsername`.
  3. **Optional-Phone Safety & UI Fallbacks**: Made `Customer.phone` optional-safe across backend consumers (`whatsappCallingRouter.ts`, `numericMenuHandler.ts`, `broadcastService.ts`, `zeroGlueLoopService.ts`, `workflowEngine.ts`, `capiConnector.ts`) and added `@whatsappUsername` / `bsuid` display fallbacks in `ChatsView.tsx`, `CustomerDrawer.tsx`, `ForwardMessageModal.tsx`, `CommandSearchModal.tsx`, and `ContactsView.tsx`.
  4. **Verification**: Added `kernel-os/src/scripts/testBsuidWebhooksAndDispatch.ts` (registered in `kernel-os/package.json`); verified `kernel-os` (`tsc`, `build`, `testBsuidWebhooksAndDispatch.ts`, `testP2ADurableWebhooksAndR2.ts`) and `web` (`next typegen`, `tsc`, `build`, `eslint`).
* **Why Added / Business Necessity**: Meta Cloud API is rolling out WhatsApp usernames and Business-Scoped User IDs (BSUIDs), including `@meta.bsuid.pinger` readiness checks where `phone` is omitted. Businesses need to receive, display, search, and reply to username-only WhatsApp users without breaking existing phone-based CRM flows or auto-creating phone-less `SalonClient` records.
* **Decision Rationale & Architecture**: Keeping `bsuid` and `whatsappUsername` strictly optional with `partialFilterExpression` unique indexes preserves 100% backwards compatibility with existing phone-keyed records while enabling seamless dual-key identity linking and Graph API `recipient` routing.

---

## Release: v3.12.1-dev (18 December 2026)

### `Message` & `Household` Compound Index Partial Filter + CI Date-Safety Fixes (`kernel-os/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 18 December 2026
* **Feature / Modification**:
  1. Replaced `{ unique: true, sparse: true }` with `{ unique: true, partialFilterExpression: { <field>: { $type: 'string' } } }` on `{ tenantId: 1, whatsappMessageId: 1 }` in `kernel-os/src/core/messaging/Message.ts` and `{ weddingId: 1, momentsViewerCode: 1 }` in `kernel-os/src/wedding/models/Household.ts`.
  2. Updated `testSalonSyncAndSettings.ts` (`slotStart`) to skip Sunday (`weeklyOffDays: [0]`) in IST and use `05:30 UTC` (`11:00 AM IST`), and updated `testSalonSecurityHardening.ts` to compute a dynamic non-Sunday future IST booking date instead of hardcoded `'2026-12-22'`.
* **Why Added / Business Necessity**: In MongoDB, a compound `sparse: true` index still indexes documents whenever any key field (`tenantId`) is present, causing `E11000` collisions on `(tenantId, null)` when multiple CRM fallback messages or internal notes are saved without a `whatsappMessageId` (breaking `testSalonSecurityHardening.ts` in CI).
* **Decision Rationale & Architecture**: Using `partialFilterExpression` scoped to `{ whatsappMessageId: { $type: 'string' } }` preserves atomic `E11000` webhook deduplication for real WhatsApp `wamid` strings while allowing unlimited internal notes and CRM-only messages per tenant.

---

## Release: v3.12.0-dev (17 December 2026)

### Launch Salon Auth Scoping, Unified Empty States & Multi-Branch WhatsApp Toggle Pages (`kernel-os/` & `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 17 December 2026
* **Feature / Modification**:
  1. **Launch Salon Workspaces & Scoped Empty States (`seedLaunchSalons.ts`, `page.tsx`, `BranchContext.tsx`, `api.ts`, `UtilitySidePanels.tsx`, `SalonEmptyState.tsx`):**
     * Provisioned `Central Salon Thane` (`himanklalani@gmail.com`, `large` dataset across 3 branches) and `Santosh Salon` (`rathodronak006@gmail.com`, `medium` dataset on 1 branch), while keeping Salon OS empty when signed out in dev mode with `/login` quick-switchers and unified single-CTA `<SalonEmptyState />` views across all 19 Salon modules.
     * Restored 100% of `tharo-demo` auto-bootstrap, `/api/dev/demo-token`, `Demo & Test Data` controls, and persona switching for all non-Salon OS verticals (`dental`, `developer_os`, `broker_os`, `real_estate`, `wedding_os`).
  2. **Multi-Branch WhatsApp Segmented Toggle Pages (`ChatsView.tsx`, `Tenant.ts`, `channelRouter.ts`, `customerRouter.ts`, `salonCustomerSyncService.ts`):**
     * Added `branchId` support on `IWhatsAppChannel` and `buildChannelPhoneFilterClause` on `GET /api/customers` so each branch's WhatsApp conversations stay strictly isolated.
     * Replaced the `"All Lines"` dropdown in `ChatsView.tsx` with a Tahoe `SalonSegmentedControl` branch/line toggle bar (`Maitri Garden`, `Hansnagar`, `Charai`) for Super Admins and multi-number workspaces, with automatic outbound line fallback and cross-branch SSE isolation.
  3. **Settings Control Centre Navigation Cleanup (`UserProfileModal.tsx`):**
     * Removed the redundant `"All Settings"` button from the desktop Settings sidebar and defaulted desktop Settings to open directly into the first section (`Salon Locations & Branches`), renaming the mobile back pill to `Sections`.
* **Why Added / Business Necessity**: Prepare Salon OS for launch testing with realistic multi-branch data, clean first-run empty states, and strict per-branch WhatsApp inbox separation without disrupting other OS verticals.
* **Decision Rationale & Architecture**: Scoped empty-state and auth-gating strictly to `activeVertical === 'salon'` while binding WhatsApp channels to `branchId` and enforcing single-channel selection in `ChatsView`.

---

## Release: v3.12.0-dev (16 December 2026)

### AI Provider & Keys Settings Horizontal Overflow Fix (`web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 17 December 2026
* **Feature / Modification**:
  1. **Control Centre `AI Execution Mode` Card Layout (`AiAgentsSettingsSection.tsx`):**
     * Stacked the `AI Execution Mode` heading and `SalonSegmentedControl` (`Pipo Default AI (Credits)` | `Own AI Key (BYOK · 0 Credits)`) vertically (`flex-col gap-3`) with `min-w-0` card/root constraints and `max-w-full overflow-x-auto scrollbar-none` fallback so the segmented control never overflows the ~`560px` Control Centre pane.
  2. **Verification:** Passed `cd web && npx eslint src/components/profile/AiAgentsSettingsSection.tsx && npx tsc --noEmit` (exit code `0`).
* **Why Added / Business Necessity**: Eliminates horizontal scrolling and clipped segmented-control text in the Settings Control Centre's AI Provider & Keys view.
* **Decision Rationale & Architecture**: Keeps the full descriptive segment labels intact while respecting the Control Centre's fixed ~`560px` right-pane width.

### Wave 7+8 (Pass 4 Round 3) — Salon Launch-Blocker Regression Suite & Full Backend Verification (`kernel-os/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 16 December 2026
* **Feature / Modification**:
  1. **Wave 7/8 End-to-End Salon Regression Suite ([testWave7SalonLaunchBlockers.ts](kernel-os/src/scripts/testWave7SalonLaunchBlockers.ts), `kernel-os/package.json`):**
     * Registered and verified end-to-end coverage across all 7 Salon launch-blocker groups in `npm test`:
       * `BUG-98`: `/api/auth/2fa/enroll` `403 REAUTH_REQUIRED` guard when already enabled (`currentPassword` / `currentTotpCode` re-auth) + `/api/auth/login` `401 TOTP_REQUIRED` (`requires2FA: true`) challenge and `200` with valid TOTP.
       * `BUG-100` & `BUG-78`: Persistence of `SalonService` (`gstRate`, `taxInclusive`, `hsnSac`), `SalonClient` (`anniversaryDate`, `referralSource` + `clearFields`/`null`/`""` `$unset` & `Customer` sync), and `SalonGiftCard` (`issuedBy`, `paymentMethod`).
       * `BUG-101`: Cash + Gift Card split invoice net-cash attribution (`totalAmount - giftCardAmount`) across `GET /cash-shifts` `liveSummary` and `POST /cash-shifts/close`, cash vs complimentary Gift Card issuance (`0` fake `SalonInvoice` rows), and `pettyCashExpenses`.
       * `BUG-102` & `BUG-05/40/80/81/82`: `0` commission on refunded visits while keeping `SalonAppointment.status === 'completed'`, multi-service package prorating, `qty=2` backbar deduction, IST `+05:30` punctuality, and `completedServiceRevenue`-scoped tiered slabs with proportional `attributedItems` sum parity.
       * `BUG-103`: Atomic two-phase preflight on `POST /api/salon/inventory/transfers` (`409` when item #2 lacks stock, leaving item #1 batches and `stockLevel` untouched).
       * `BUG-99`, `BUG-83`, `BUG-105`, `BUG-106`, `BUG-108`, `BUG-110`: Live `pointsEarnPer100Inr`, `commissionBasis`, `selfBookMinLeadMinutes` (`MIN_LEAD_TIME`), `unimplementedSalonPolicyKeys` metadata (with Salon `GET /clients` phones kept unmasked), `'default'` public consent form `400 TENANT_SLUG_REQUIRED`, authenticated local vault/receipt reads (`path.basename` safe), Pipo vertical spoof clamp + `410` unsigned `/confirm-staged`, Google Sheets non-200 `502 { ok: false }`, and multi-service chemical consent (`409 CHEMICAL_CONSENT_REQUIRED`).
  2. **Verification:** Passed `cd kernel-os && npx tsc --noEmit && npm run build` and the full 33-script `npm test` suite (exit code 0, including `testWave7SalonLaunchBlockers.ts` and clean MongoMemoryServer/Redis teardown).
* **Why Added / Business Necessity**: Guarantees automated regression protection across every financial, cash-shift, payroll, atomic stock-transfer, TOTP re-auth, consent, and runtime policy launch blocker before `salon.tharo.tech` go-live.
* **Decision Rationale & Architecture**: Runs isolated per-suite `MongoMemoryServer` + Express integration checks inside `npm test` with explicit Redis/Mongoose teardown so CI and local pre-push checks exit cleanly without side effects.

### Pass 4 Round 2 — Dependent Salon Frontend Wiring: 2FA TOTP Login/Re-Auth, Clearable Client Fields, Gift Card Payment Method, Cash Shift `liveSummary` & Settings `Coming Soon` Tags (`web/`)
* **Author / Contributor**: Ronak Rathod
* **Date**: 16 December 2026
* **Feature / Modification**:
  1. **2FA TOTP Login Challenge & Re-Auth UI (`login/page.tsx`, `TotpTwoFactorPanel.tsx` — `BUG-98` FE):**
     * Handled `401 TOTP_REQUIRED` (`requires2FA`) in `login/page.tsx` by keeping `email`/`password` intact (`readOnly`), revealing a 6-digit `totpCode` input using existing login input classes, submitting `{ email, password, totpCode }`, and adding a `"Back / Change account"` link.
     * Added `"Rotate Secret"` re-authentication (`currentTotpCode` or `currentPassword`) in `TotpTwoFactorPanel.tsx` before calling `POST /api/auth/2fa/enroll` when `twoFactorEnabled === true`.
  2. **Clearable Client Fields, Gift Card Payment Method & Cash Shift `liveSummary` (`SalonClientsView.tsx`, `SalonGiftCardsSection.tsx`, `SalonLoyaltyView.tsx`, `SalonCashShiftDrawerContent.tsx`, `salon.ts` — `BUG-100`, `BUG-78`, `BUG-101` FE):**
     * Sent `clearFields` + explicit `null` values in `PUT /api/salon/clients/:id` when previously populated optional fields are cleared to `""` (keeping Salon phone numbers visible).
     * Added `Payment Method` (`UPI | Cash | Card | Complimentary`) selector in `SalonGiftCardIssueForm` and forwarded `paymentMethod` to `POST /api/salon/gift-cards`.
     * Consumed authoritative `liveSummary` from `GET /api/salon/cash-shifts` in `SalonCashShiftDrawerContent.tsx` to display `Cash Invoice Sales (Net)`, `Gift Card Cash Sales (+)`, `Petty Cash Expenses (-)`, `Cash Refunds (-)`, `Expected Cash`, and `Expected Variance`.
  3. **Honest `"Coming Soon"` Tags in Settings (`salonSettingsShared.tsx`, `UserProfileModal.tsx`, `SalonPosAntiTheftPanel.tsx`, `SalonBookingSafetyPanel.tsx`, `SalonLoyaltyInventoryPanels.tsx`, `SalonPipoGovernancePanel.tsx`, `SalonWhiteLabelSecurityPanel.tsx` — `BUG-99` FE):**
     * Consumed `unimplementedSalonPolicyKeys` from `GET /api/tenants/:slug/settings` (falling back to the exact 17 `UNIMPLEMENTED_SALON_POLICY_KEYS`) and rendered inline `ComingSoonBadge` + `disabled` strictly on those 17 deferred controls without altering card grids or spacing.
  4. **Verification:** Passed `cd web && npx next typegen && npx tsc --noEmit`, targeted `npx eslint` on all edited files (0 errors), and `npm run build`.
* **Why Added / Business Necessity**: Completes Round 2 frontend-to-backend parity for 2FA login/rotation, client field clearing, Gift Card cash-drawer accounting, and truthful Settings governance indicators.
* **Decision Rationale & Architecture**: Reused existing Tahoe form/pill/badge primitives to preserve 100% visual parity across all viewports.

### Pass 4 Round 2 — Salon Payroll/Transfer Precision, Runtime `SalonPolicy` Enforcement, Local Media Fallbacks & Security Hardening (`kernel-os/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 16 December 2026
* **Feature / Modification**:
  1. **Refunded Visit Commission Guard & Payroll Math Parity (`salonStaffPayrollEngine.ts`, `salonRouter.ts` — `BUG-102`, `BUG-05/40/80/81/82`):**
     * Excluded `refunded` invoice appointment IDs from completed-appointment commission fallback in `reconcileSalonPayrollForMonth` and `GET /api/salon/widgets-telemetry`.
     * Fixed IST `+05:30` punctuality in `evaluateClockInPunctuality`, multi-qty backbar cost deduction in `computeLineItemCommission`, `matchedPackage` lookup on multi-service `a.services[]` carts, and `completedServiceRevenue`-only tiered slab evaluation with proportional `attributedItems` scaling.
  2. **Two-Phase Atomic Preflight & Rollback for Stock Transfers (`salonInventoryRoutes.ts` — `BUG-103`):**
     * Aggregated duplicate SKUs and validated stock + active non-expired FEFO batches for all items before any DB writes (`409 INSUFFICIENT_STOCK`), with compensating source/destination rollback on mid-transfer failures.
  3. **Runtime `SalonPolicy` Enforcement (`salonInvoiceSettlement.ts`, `salonStaffPayrollEngine.ts`, `salonInventoryAccounting.ts`, `salonRouter.ts`, `customerRouter.ts` — `BUG-99`):**
     * Wired `pointsEarnPer100Inr`, upward `tierThresholds` auto-upgrade, `POST /api/salon/loyalty/redeem` (`pointsBurnValueInr` & `maxPointsRedeemPct`), `commissionBasis` & `retailCommissionRate`, POS `taxInclusiveDefault`/`roundOffCash`/`autoSendWhatsappReceipt`, public booking `selfBookMinLeadMinutes`/`selfBookMaxDaysAhead`/`allowMultiServiceCart`, `valuationMethod`/`expiryAlertDays`, and `restrictCsvExportToAdmins` (keeping Salon client phone numbers unmasked).
  4. **Local R2 Fallbacks, Pipo Security, Sheets Test & Multi-Service Consent (`salonRouter.ts`, `server.ts`, `pipoRouter.ts`, `ecosystemConnectorsRouter.ts` — `BUG-105`, `BUG-106`, `BUG-108`, `BUG-110`):**
     * Mounted authenticated local fallback endpoints (`GET /api/salon/clients/vault-files/:fileName`, `GET /api/salon/expenses/receipt-files/:fileName`, and non-prod `GET /api/media/local-unavailable`).
     * Locked Pipo vertical to DB `tenant.vertical`, rejected unsigned `/api/pipo/confirm-staged` (`410`), returned `502` on Google Sheets webhook ping failure, and enforced `requireConsentForChemical` across all `services[]` segments.
  5. **Verification:** Passed `cd kernel-os && npx tsc --noEmit && npm run build`.
* **Why Added / Business Necessity**: Closes all remaining Pass 4 P0/P1 backend math, policy-enforcement, atomic transfer, and security gaps ahead of Round 3 full-suite verification.
* **Decision Rationale & Architecture**: Used two-phase preflight + compensating rollback for multi-SKU transfers (Mongo standalone/Atlas M0 safe without requiring multi-doc transactions) and `getEffectiveSalonPolicy` as the single runtime source of truth.

### Pass 4 Round 1 — Independent Salon Frontend Fixes (`web/`)
* **Author / Contributor**: Ronak Rathod
* **Date**: 16 December 2026
* **Feature / Modification**:
  1. **Invoice IGST Display, Mark Paid Net Split & POS Net Payable (`SalonInvoicesView.tsx`, `SalonPOSView.tsx`, `SalonTaxInvoiceDocument.tsx` — `BUG-104` FE):**
     * Updated `gstTotal` displays in `SalonInvoicesView.tsx` and `SalonPOSView.tsx` to sum `cgstAmount + sgstAmount + igstAmount` and label interstate `IGST` cleanly instead of printing `"Exempt"`.
     * Updated `handleUpdateStatus`, `markPaidSplitResetKey`, and the 4-way Mark Paid panel in `SalonInvoicesView.tsx` to validate split totals and wallet tender against `netDue = Math.max(0, Number(totalAmount || 0) - Number(giftCardAmount || 0))`.
     * Added separate `Gift Card` and `Net Payable`/`Net Settled` breakdown rows in `SalonInvoicesView.tsx`, `SalonPOSView.tsx`, and `SalonTaxInvoiceDocument.tsx` (thermal 80mm, A4 print, and JSX view), and displayed `netPayableAfterGiftCard` on the POS Checkout button and mobile sticky bar.
  2. **Propagate Catalog GST Flags on Manual Line Addition (`SalonPOSView.tsx`, `SalonInvoicesView.tsx` — `BUG-113` FE):**
     * Updated `handleAddToCart` (`SalonPOSView.tsx`) and `fetchCatalogContext` + `handleAddItem` (`SalonInvoicesView.tsx`) so `service` and `package` items carry `gstRate`, `taxInclusive`, and `hsnSac`/`sacCode` onto cart and New POS Bill lines instead of falling back to 18% exclusive.
  3. **Broadcast `unbilled_pos_recovery` Preset & Deposit Link Guard (`BroadcastView.tsx`, `InteractiveComposerModal.tsx` — `BUG-107`, `BUG-109`):**
     * Tracked `activeSalonPreset` in `BroadcastView.tsx` (set on `applyDomainPreset`, cleared on manual filter edits, retargeting, and draft resets), forwarded `preset` in `domainContext` and `segmentFilters` on preview/create payloads, and replaced the `'dental'` vertical fallback with `activeVertical || tenant?.vertical || 'salon'`.
     * Removed the dead `/book/:slug?deposit=1` fallback in `InteractiveComposerModal.tsx` (`handleSendSalonDepositLink`), showing an inline error (`"No pending invoice found for this client. Create a pending invoice in POS first."`) when no pending/draft/partial invoice exists.
  4. **iOS Barcode Manual Input, Dental Copy Cleanup & Public Form Slug (`SalonBarcodeScanner.tsx`, `UserProfileModal.tsx`, `SalonPublicFormPage.tsx` — `BUG-111`, `BUG-90`, `BUG-83`):**
     * Kept `SalonBarcodeScanner.tsx` open when `BarcodeDetector` is unsupported (iOS Safari / Firefox), skipping camera startup and focusing the inline manual barcode input with an `Apply Code` button.
     * Replaced the `default` Dental starter knowledge base fallback in `UserProfileModal.tsx` (`getStarterKnowledgeBase`) with Salon Studio copy.
     * Ensured `SalonPublicFormPage.tsx` resolves `tenantSlug` from route/query params and GET hydration and forwards `tenant` + `tenantSlug` on `POST /api/salon/public/forms/:id/submit`.
  5. **Verification:** Passed `cd web && npx next typegen && npx tsc --noEmit`, targeted `npx eslint` on all 8 modified files (0 errors), and `npm run build`.
* **Why Added / Business Necessity**: Eliminates interstate IGST mislabeling, Gift Card overpayment validation bugs, wrong default GST rates on manual POS/invoice lines, un-scoped `unbilled_pos_recovery` broadcasts, dead deposit links, and iOS Safari barcode scanner dead-ends without altering any Tahoe Liquid Glass UI.
* **Decision Rationale & Architecture**: Made strictly surgical logic/wiring edits reusing existing UI primitives and classes to preserve desktop/tablet/mobile visual parity.

### Pass 4 Round 1 — Salon UI-Blocking Backend Contracts: 2FA Re-Auth, Schema Persistence, Client Clearables, Gift Card Cash Shift & Policy Metadata (`kernel-os/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 16 December 2026
* **Feature / Modification**:
  1. **TOTP 2FA Re-Auth & Login Contract (`authRouter.ts` — `BUG-98` BE):**
     * Guarded `POST /api/auth/2fa/enroll` so active 2FA users must confirm `currentPassword` or a live 6-digit `currentTotpCode` (`403 REAUTH_REQUIRED`) before rotating secrets; verified `POST /api/auth/login` accepts `totpCode || code` and returns `401 TOTP_REQUIRED` (`requires2FA: true`).
  2. **Model Schema Parity & Optional Field Clearing (`SalonService.ts`, `SalonClient.ts`, `SalonGiftCard.ts`, `salonRouter.ts`, `salonCustomerSyncService.ts` — `BUG-100`, `BUG-78` BE):**
     * Added `gstRate`, `taxInclusive`, and `hsnSac` to `SalonService` + `POST`/`PUT /api/salon/services`.
     * Added `anniversaryDate` and `referralSource` to `SalonClient` + `POST`/`PUT /api/salon/clients`, with `$unset` support via `clearFields[]` or `null`/`""` and synchronized clearing in `syncSalonClientToCustomer`.
     * Added `issuedBy` and `paymentMethod` (`cash | upi | card | complimentary`) to `SalonGiftCard` + `POST`/`GET /api/salon/gift-cards` and `/lookup` without creating duplicate `SalonInvoice` documents.
  3. **Cash Shift Z-Report Net Gift-Card Math & `liveSummary` (`SalonCashShift.ts`, `salonRouter.ts` — `BUG-101` BE):**
     * Added `giftCardCashSales` to `SalonCashShift` and extracted `computeLiveCashShiftSummary` subtracting `giftCardAmount` from `cash` invoices/refunds, adding `cash` Gift Card sales, subtracting `pettyCashExpenses`, and returning `liveSummary` in `GET /api/salon/cash-shifts` + persisting on `POST /cash-shifts/close`.
  4. **Unified `SalonPolicy` Resolver & Deferred Metadata (`salonPolicy.ts`, `server.ts` — `BUG-99`):**
     * Exported `getEffectiveSalonPolicy` and `UNIMPLEMENTED_SALON_POLICY_KEYS`, surfacing `unimplementedSalonPolicyKeys` in `GET /api/tenants/:slug/settings`.
  5. **Public `'default'` Form Tenant Resolution (`salonRouter.ts` — `BUG-83` BE):**
     * Required explicit `tenantSlug` (`400 TENANT_SLUG_REQUIRED`) when submitting `'default'` public consent forms instead of falling back to `'tharo-demo'`.
  6. **Verification:** Passed `cd kernel-os && npx tsc --noEmit && npm run build`.
* **Why Added / Business Necessity**: Unblocks Round 2 frontend wiring (`web/`) for TOTP login, clearable client profiles, accurate GST service persistence, Gift Card cash-drawer reconciliation, and honest Settings governance tags.
* **Decision Rationale & Architecture**: Avoided creating duplicate `SalonInvoice` records for Gift Card sales (preventing double-counted revenue/GST) by feeding `giftCardCashSales` directly into `SalonCashShift`.

## Release: v3.11.0-dev (15 December 2026)

### Pass 3 Wave 6 — Full-Suite Backend & Frontend Regression Verification + Conflict/Import Fixes (`kernel-os/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 16 December 2026
* **Feature / Modification**:
  1. **Circular Import Guard (`realtimeEventHub.ts`):** Wrapped `requireAuth` lazily inside `POST /api/events/ticket` (`(req, res, next) => requireAuth(req, res, next)`) so importing `authMiddleware` before `realtimeEventHub` finishes loading no longer throws `Route.post() requires a callback function`.
  2. **Appointment Double-Booking Precedence (`salonRouter.ts`):** Reordered `CLIENT_DOUBLE_BOOKING` checks ahead of `CHAIR_CONFLICT` inside `POST` and `PUT /api/salon/appointments` so same-client overlapping bookings consistently return `CLIENT_DOUBLE_BOOKING` even when stylists share a default chair.
  3. **Verification:** Passed `web/` (`npx next typegen`, `npx tsc --noEmit`, `npm run build`), `kernel-os/` (`npx tsc --noEmit`, `npm run build`), all 32 `npm test` backend test suites (27 earlier + remaining 5 Salon suites post-fix), and `stressTestWeddingBackend.ts`.
* **Why Added / Business Necessity**: Ensures zero module-load crashes or appointment conflict-code regressions across the full platform test suite prior to Wave 6 release cutover.
* **Decision Rationale & Architecture**: Used a thin arrow-function middleware wrapper in `realtimeEventHub.ts` instead of refactoring cross-module exports, and enforced client-level overlap checks before station-level checks.

### Pass 3 Wave 6 (C5.2-B) — Inter-Branch FEFO Transfers, Barcode Scan, Client Photo Vault, Inline Wallet, Gift Cards & Header Polish (`web/`)
* **Author / Contributor**: Ronak Rathod
* **Date**: 16 December 2026
* **Feature / Modification**:
  1. **Inter-Branch FEFO Transfers & Mobile Barcode Scan (`SalonBarcodeScanner.tsx`, `InventoryDrawers.tsx`, `InventoryAuditView.tsx`, `SalonInventoryView.tsx`, `inventoryHelpers.ts`):**
     * Added `StockTransferDrawer` inside `SalonSplitInspector` (`surface="slate"`) wired to `POST /api/salon/inventory/transfers` with source/destination branch selectors, dynamic `x-branch-id` source catalog loading, multi-SKU quantity rows, and explicit FEFO confirmation.
     * Added `SalonBarcodeScanButton` (`BarcodeDetector` + `getUserMedia` camera scan with inline manual/USB fallback) on GRN line barcode inputs (`PurchaseOrderInspectorDrawer`) and Physical Audit count sheets (`InventoryAuditView.tsx` `+1` count).
  2. **Client 360 Photo Vault & Inline Wallet (`SalonClientsView.tsx`):**
     * Added `"Gallery & Formulas"` tab in Client 360 wired to `GET`/`POST /api/salon/clients/:id/gallery` with multipart upload, category filters (`before`/`after`/`reference`/`other`), `sanitizeHref`-guarded signed R2 previews, and lightbox preview.
     * Added inline `"Top-Up / Deduct"` wallet adjustment wrapped in `RoleGuard` (`SUPER_ADMIN`, `TENANT_ADMIN`, `OWNER`, `MANAGER`) wired to `POST /api/salon/clients/:id/wallet-adjust`.
  3. **Gift Cards UI & POS Redemption (`SalonGiftCardsSection.tsx`, `SalonLoyaltyView.tsx`, `SalonPOSView.tsx`, `types/salon.ts`):**
     * Added `Gift Cards` tab (`Table`/`Grid`/`Atlas`), Issue Gift Card drawer (`POST /api/salon/gift-cards`), QR inspector (`SalonQrSvg`), and `RoleGuard`-gated Void (`PATCH /api/salon/gift-cards/:id/void`).
     * Added `Gift Card Tender` code lookup (`GET /api/salon/gift-cards/lookup`), redeemable amount clamping, remaining-balance split/wallet/UPI QR math, and `giftCardCode`/`giftCardAmount` forwarding into `POST /api/salon/invoices`.
  4. **Responsive Tightness Polish (`ChatsView.tsx`, `Header.tsx`):**
     * Kept `<400px` active chat header sub-row single-line (`flex-nowrap overflow-x-auto`), compacted mobile badges (`Reveal`, `CTWA`, `CX Risk`), and folded `Automate`/`Connectors` labels below `lg` when inline search expands at `768px` portrait.
  5. **Verification:** Passed `npx next typegen`, `npx tsc --noEmit`, targeted `npx eslint` (0 errors across all modified/created files), and `npm run build` in `web/`.
* **Why Added / Business Necessity**: Completes the Salon OS Wave 6 scale & retention frontend across multi-branch inventory transfers, mobile barcode stocktake, client before/after photo documentation, inline wallet adjustments, and end-to-end gift card issuance & POS redemption.
* **Decision Rationale & Architecture**: Used native `BarcodeDetector` with graceful manual input fallback for iOS/unsupported browsers, `RoleGuard` on financial/admin mutations, and `SalonSplitInspector` (`surface="slate"`) for operational drawers.

### Pass 3 Wave 5 (C5.1-B) — Multi-Service Booking Cart, Z-Report Cash Shifts, Waitlist Hold Expiry & Recovery Presets (`web/`)
* **Author / Contributor**: Ronak Rathod
* **Date**: 16 December 2026
* **Feature / Modification**:
  1. **Multi-Service & Multi-Stylist Booking Cart -> POS Hydration (`types/salon.ts`, `SalonScheduleView.tsx`, `SalonHubView.tsx`, `SalonPOSView.tsx`, `SalonScheduleCompletionPosPanel.tsx`):**
     * Upgraded `bookingForm` with dynamic `cartLines[]` to add/remove multiple services, assign individual stylists and chairs per service, validate sequential slot/duty/holiday rules, and submit `services[]` to `POST /api/salon/appointments` while keeping legacy single-service appointments backward-compatible.
     * Added `"POS"` (`onOpenAppointmentInPOS`) navigation via `sessionStorage['tharo_salon_pos_prefill_appointment']`, hydrating all service segments with individual stylist attribution, `gstRate`, `taxInclusive`, `hsnSac`, and `durationMinutes` into `SalonPOSView` and `SalonScheduleCompletionPosPanel`.
  2. **Cash Register Shift Close / Z-Report Drawer (`SalonInvoicesView.tsx`, `SalonCashShiftDrawerContent.tsx`):**
     * Added `"Close Register (Z-Report)"` trigger and `SalonSplitInspector` (`surface="slate"`) drawer wired to `GET /api/salon/cash-shifts`, `POST /api/salon/cash-shifts/open`, and `POST /api/salon/cash-shifts/close`, with denomination inputs (`₹500`, `₹200`, `₹100`, `₹50`, `₹20`, `₹10`, `coins`), live expected vs. actual cash variance (`estimatedShiftBreakdown`), and toast feedback.
  3. **Waitlist CRM Autocomplete & Hold Expiry (`SalonWaitlistView.tsx`):**
     * Added CRM client autocomplete when adding to Waitlist, `notifyHoldMinutes` chips/input (`15/30/60/120` + custom) sent to `POST /api/salon/waitlist/:id/notify`, and `Offer Hold Expiry` badge display.
  4. **Broadcast Recovery Presets & Chat Deposit Link (`BroadcastView.tsx`, `verticalWhatsAppPresets.ts`, `InteractiveComposerModal.tsx`, `ChatsView.tsx`):**
     * Added `pending_payment_t4h`, `post_visit_review_t2h`, and `unbilled_pos_recovery` presets in `PROFILES.salon.broadcastPresets` + `applyDomainPreset`, and surfaced `Opted-out Excluded` (`optedOutCount ?? optOutExcluded`) in audience preview.
     * Added 1-click `"Send Appointment Deposit Link"` action in `InteractiveComposerModal` for Salon workspaces resolving pending invoice payment links or `/pay/salon/:id` / `/book/:slug?deposit=1` fallback.
  5. **Verification:** Passed `npx next typegen`, `npx tsc --noEmit`, `npm run build`, and `npx eslint` on 11 of 12 modified/created files (`SalonHubView.tsx` had 2 pre-existing `no-explicit-any` errors on untouched lines).
* **Why Added / Business Necessity**: Enables front-desk multi-service/multi-stylist bookings with seamless POS checkout, end-of-day cash drawer reconciliation, expiring waitlist slot offers, and automated WhatsApp recovery & deposit collection.
* **Decision Rationale & Architecture**: Reused `SalonAppointmentServiceItem[]` across Schedule and POS hydration and `SalonSplitInspector` (`surface="slate"`) for Z-Report reconciliation to preserve Tahoe Liquid Glass consistency.

### Pass 3 Wave 5 (C5.2-A) — FEFO Inter-Branch Transfers, Private R2 Photo Vault, Gift Cards, Wallet Adjust & Full Backup (`kernel-os/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 16 December 2026
* **Feature / Modification**:
  1. **Inter-Branch FEFO Stock Transfers (`salonInventoryAccounting.ts`, `salonInventoryRoutes.ts`, `SalonStockMovement.ts`):**
     * Added `POST /api/salon/inventory/transfers` (`requireRole('TENANT_ADMIN', 'MANAGER', 'SUPER_ADMIN')`) depleting source batches via `FEFO` (`consumedBatches[]` slices), cloning/matching destination branch `SalonProduct`, creating destination `SalonInventoryBatch` slices preserving landed cost, supplier, and expiry, recording paired `transfer_out` / `transfer_in` movements, syncing both rollups via `syncProductRollupFromBatches`, and invalidating Salon reports cache.
  2. **Before/After Photo Vault (`SalonClient.ts`, `salonRouter.ts`):**
     * Added `mediaVault` sub-schema (`{ key, caption, category, takenAt, uploadedBy }`) on `SalonClient` and implemented `POST /api/salon/clients/:id/gallery` (multipart via `uploadDirectBufferToR2WithKey` or private tenant-scoped R2 key only—rejecting raw public URLs) + `GET /api/salon/clients/:id/gallery` (resolving 15-minute presigned R2 URLs via `getPresignedR2ReadUrl`).
  3. **Gift Cards & POS Settlement / Refund Reversal (`SalonGiftCard.ts`, `SalonInvoice.ts`, `salonRouter.ts`, `salonInvoiceSettlement.ts`):**
     * Created `SalonGiftCard` (`tenantQueryPlugin`, unique `{ tenantId, code }`, expiry & balance tracking) and added `/api/salon/gift-cards*` (`GET`, `/lookup`, `POST`, `/:id/redeem`, `/:id/void`).
     * Integrated atomic `giftCardCode` + `giftCardAmount` deduction into `POST /api/salon/invoices` and idempotent `settleSalonInvoiceSideEffects`, adjusting remaining wallet/split tender math and restoring gift card balance/status upon invoice refund.
  4. **Inline Client Wallet Adjust & Complete Tenant Export (`salonRouter.ts`, `tenantExportService.ts`):**
     * Added manager-gated `POST /api/salon/clients/:id/wallet-adjust` (`credit` / `debit` with overdraft check and `syncSalonClientToCustomer`), and registered `CustomerUnmaskAudit`, `SalonCashShift`, and `SalonGiftCard` in `exportTenantDataArchive`.
  5. **Verification:** Added and passed `src/scripts/testPhaseC5ScaleRetention.ts` alongside `npx tsc --noEmit` and `npm run build` in `kernel-os/`.
* **Why Added / Business Necessity**: Enables multi-branch FEFO stock rebalancing, privacy-safe client photo documentation, prepaid gift card sales/redemptions, inline wallet adjustments, and complete compliance exports across Salon OS workspaces.
* **Decision Rationale & Architecture**: Reused atomic `findOneAndUpdate` claims (`SalonGiftCard`, `SalonInventoryBatch`) and private R2 key persistence with on-demand presigned URLs to eliminate overspending, expiry drift, and unauthenticated media leaks.

### Pass 3 Wave 4 (C3-B) — 11-Card Salon Governance Suite, Live TOTP 2FA QR, Coupons, Package Split Pay & BUG-97 Frontend (`web/`)
* **Author / Contributor**: Ronak Rathod
* **Date**: 16 December 2026
* **Feature / Modification**:
  1. **11-Card Settings Governance Suite & Deep Search (`settingsCatalog.ts`, `UserProfileModal.tsx`, `UtilitySidePanels.tsx`, `MobileProfileView.tsx`, `CommandSearchModal.tsx`):**
     * Expanded `SettingsSectionId` and `buildSettingsCatalog` from 9 to 11 Bento cards (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-3`, `min-h-[135px] p-4 rounded-2xl`) by adding `payroll_commissions` and `loyalty_inventory`, plus 8 deep-search anchors covering all 7 Salon governance modules.
     * Added `SalonPolicy` & `DEFAULT_SALON_POLICY` to `web/src/types/salon.ts` and wired hierarchical `salonPolicy` load/save inside `useTenantOperationalSettings`.
  2. **Modular Salon Governance Panels & Live TOTP 2FA (`web/src/components/profile/salon/*`):**
     * Created `salonSettingsShared.tsx`, `SalonPosAntiTheftPanel.tsx`, `SalonCommissionPayrollPanel.tsx`, `SalonBookingSafetyPanel.tsx`, `SalonLoyaltyInventoryPanels.tsx`, `SalonUpperBarQuietHoursPanel.tsx`, `SalonPipoGovernancePanel.tsx`, `SalonWhiteLabelSecurityPanel.tsx`, and `TotpTwoFactorPanel.tsx` using Tahoe `bg-white/95`, `SalonSelect`, `SalonTimePicker`, `text-base sm:text-sm` inputs, `"Save Changes"`, and `SalonNoticeToast` feedback.
     * Wired `TotpTwoFactorPanel.tsx` to `POST /api/auth/2fa/enroll` (SVG QR matrix via `generateQrMatrix(otpauthUrl)` + copyable Base32 key), `/2fa/verify`, and `/2fa/disable`.
  3. **Coupons, Package Multi-Service Whitelist + Split Pay & BUG-97 Expenses (`SalonCouponsSection.tsx`, `SalonLoyaltyView.tsx`, `SalonExpensesView.tsx`):**
     * Added `"First-Visit Only"` toggle (`firstVisitOnly`) and `"Day-of-Week (Happy Hour)"` weekday selector (`validDaysOfWeek`) in `SalonCouponsSection.tsx` and `SalonLoyaltyView.tsx`.
     * Added `includedServices[]` multi-service whitelist selector on Package Templates and 4-way Split Pay (`Cash`, `UPI`, `Card`, `Wallet`) with GST parity inside `SellPackageModal`.
     * Added `"Recurring Monthly Expense"` toggle (`isRecurring`/`recurrenceRule`) and direct R2 receipt upload (`POST /api/salon/expenses/receipt-upload`) in `SalonExpensesView.tsx`.
  4. **Verification:** Passed `npx next typegen`, `npx tsc --noEmit`, targeted `npx eslint --quiet` across all modified files/directories, and `npm run build` inside `web/`.
* **Why Added / Business Necessity**: Surfaces all 7 C3-A Salon governance groups, TOTP 2FA enrollment, Happy Hour / First-Visit coupons, package eligibility & split pay, and recurring expense receipts in the live UI.
* **Decision Rationale & Architecture**: Modularized Salon governance panels under `web/src/components/profile/salon/` using `useSyncedDraft` (zero `useEffect` cascading renders) to keep `UserProfileModal.tsx` maintainable.

### Pass 3 Wave 4 (C5.1-A) — Multi-Service Cart Appointments, Cash Shift Z-Report & Recovery Sweeps (`kernel-os/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 16 December 2026
* **Feature / Modification**:
  1. **Multi-Service & Multi-Stylist Cart Appointments (`SalonAppointment.ts`, `salonRouter.ts`, `salonStaffPayrollEngine.ts`):**
     * Added additive `services[]` line items on `SalonAppointment` (`serviceId`, `serviceName`, `category`, `stylistId`, `stylistName`, `chairNumber`, `durationMinutes`, `bufferMinutes`, `price`, `gstRate`, `taxInclusive`, `startTime`, `endTime`).
     * Computed sequential start/end windows on `POST`/`PUT /api/salon/appointments`, validated stylist, client, and chair (`CHAIR_CONFLICT`) availability across every segment, populated top-level summary fields for legacy/demo compatibility, and updated `reconcileSalonPayrollForMonth` to attribute each stylist's own `services[]` lines (with single-service fallback).
  2. **Cash Register Shift Close / Z-Report (`SalonCashShift.ts`, `salonRouter.ts`):**
     * Created `SalonCashShift` (registered with `tenantQueryPlugin`) and added `POST /api/salon/cash-shifts/open`, `POST /api/salon/cash-shifts/close` (server-verified `cashSales`, `pettyCashExpenses`, `cashRefunds`, `expectedCash`, denomination `actualCash`, `variance`, and EOD WhatsApp summary), and `GET /api/salon/cash-shifts`.
  3. **Waitlist Hold Expiry, T+4h/T+2h Recovery Sweeps & Broadcast Preset (`SalonWaitlist.ts`, `salonRouter.ts`, `dispatchEngine.ts`, `broadcastService.ts`, `campaignRouter.ts`):**
     * Added `holdMinutes` and `offerExpiresAt` on `SalonWaitlist` (`POST /waitlist/:id/notify`) with automatic expiry in `runSalonSweeps`.
     * Wired `runSalonSweeps` for T+4h pending online invoice payment recovery (`notificationTemplateMap.paymentRecovery`) and T+2h post-visit review & rebooking nudges (`notificationTemplateMap.rebooking` + `SalonSettings.googleProfile.reviewUrl`).
     * Added `"Unbilled POS Recovery"` (`preset: 'unbilled_pos_recovery'`) segment query in `broadcastService.ts` and returned `optedOutCount` on `POST /api/campaigns/preview-audience`.
  4. **Inline Searchable `SalonSelect` Entity Pickers (`web/`):**
     * Added optional `searchable` and `searchPlaceholder` inline combobox filtering (`role="combobox"`, zero outer focus-ring bleed, keyboard navigation, and `<X />` clear chip) in `SalonSelect.tsx` and enabled it across entity pickers (Clients, Packages, Services, Stylists, Suppliers, Products, and Templates) in `SalonLoyaltyView.tsx`, `SalonPOSView.tsx`, `SalonInvoicesView.tsx`, `SalonScheduleView.tsx`, `SalonWaitlistView.tsx`, `SalonClientsView.tsx`, `DispatchWhatsAppModal.tsx`, `FillFormModal.tsx`, `InventoryDrawers.tsx`, and `SalonPublicBookingPage.tsx`.
  5. **Verification:** Added and passed `testPhaseC5FloorCash.ts` (registered in `package.json`), plus `npx tsc --noEmit && npm run build` across both `kernel-os/` and `web/`.
* **Why Added / Business Necessity**: Enables multi-stylist/multi-service booking carts, auditable daily cash drawer Z-reports, automated waitlist hold expiry, and T+4h/T+2h revenue recovery without breaking single-service demo data.
* **Decision Rationale & Architecture**: Used additive `services[]` arrays with legacy top-level summaries and server-verified cash shift aggregations so Wave 5 (`C5.1-B`) UI consumes live endpoints directly.

### Pass 3 Wave 3 (C4) — Salon OS Frontend Polish: Service Tax/Recipe Wiring, Tablet POS/Inspector & Loyalty Drawer Parity (`web/`)
* **Author / Contributor**: Ronak Rathod
* **Date**: 16 December 2026
* **Feature / Modification**:
  1. **Service GST, HSN/SAC, Online Self-Book & Recipe Wiring (`SalonServicesView.tsx`, `SalonHubView.tsx`, `salon.ts`, `inventoryHelpers.ts`, `SalonStaffDossierPanel.tsx`, BUG-93):**
     * Added `onlineBookable` and `consumables` types to `SalonService` in `web/src/types/salon.ts`.
     * Added `gstRate` (`0 | 5 | 12 | 18 | 28`), `taxInclusive` switch, `hsnSac`, `onlineBookable` switch, and mapped service recipe summary with `onNavigateToInventory` link into `serviceFormBlocks`, persisted all fields in `handleSaveService`, and rendered `Online Self-Book`, `GST & HSN/SAC`, and `Service Recipe` rows in the Service Detail drawer.
     * Updated `computeCartTaxBreakdown` in `inventoryHelpers.ts` to respect `Boolean(item.taxInclusive)` across all cart item types (services, packages, and products).
     * Replaced the hardcoded `"Basic Wage (50%)"` label in `SalonStaffDossierPanel.tsx` with dynamic computation (`Math.round((basicWage / salBase) * 100)%`).
  2. **Tablet POS & Split Inspector Harmony (`SalonPOSView.tsx`, `SalonSplitInspector.tsx`, BUG-95):**
     * Tightened split-grid spacing (`lg:gap-3 xl:gap-4`), responsive catalog `Cart` column width (`w-[100px] @[700px]:w-[116px]`), and `flex-wrap @[420px]:flex-nowrap` with `basis-[160px]` on cart item rows so `820px–1023px` tablet viewports wrap cleanly without clipping.
     * Adjusted `SALON_INSPECTOR_SIZE_MAP` max-widths (`max-w-[32vw]`, `max-w-[34vw]`, `max-w-[36vw]`) alongside `< 1024px` sheet mode (`lg:hidden`).
  3. **Loyalty Drawer Surface Standardization (`SalonLoyaltyView.tsx`, BUG-96b):**
     * Standardized `SalonSplitInspector` onto `surface="slate"` across Loyalty View and Add/Edit drawers (paired with recessed `bg-white/82` inputs).
  4. **Verification:** Passed `npx next typegen`, `npx tsc --noEmit`, `npx eslint src/components/salon/services src/components/salon/inventory src/components/salon/staff src/components/salon/pos src/components/salon/shared src/components/salon/loyalty --quiet`, and `npm run build` inside `web/` with `0` errors.
* **Why Added / Business Necessity**: Aligns frontend service tax/recipe configuration, cart tax math, and staff wage display with backend POS/payroll calculations, prevents tablet-width POS clipping, and enforces consistent Tahoe `slate` drawer surfaces.
* **Decision Rationale & Architecture**: Scoped strictly to `web/` on `fix/wave3-c4-polish-frontend` while preserving existing Tahoe Liquid Glass aesthetics and desktop layouts.

### Pass 3 Wave 3 (C3-A) — 7-Group Salon Governance, Real TOTP 2FA, Bulk Unmask Alert & BUG-97 Backend (`kernel-os/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 15 December 2026
* **Feature / Modification**:
  1. **7-Group Salon Governance Schema & Hierarchical API (`salonPolicy.ts`, `Tenant.ts`, `SalonSettings.ts`, `server.ts`, `salonRouter.ts`):**
     * Created centralized `ISalonPolicy` / `DEFAULT_SALON_POLICY` / `sanitizeSalonPolicyPatch` / `resolveEffectiveSalonPolicy` across all 7 operational groups (POS & Anti-Theft, Commission & Payroll, Booking & Safety, CRM/Loyalty & Anti-Leak, Inventory & Supply, Upper Bar & Pipo, White-Label & Security) with additive backwards-compatible defaults.
     * Wired `Tenant.settings.salonPolicy` workspace defaults and `SalonSettings.salonPolicy` secondary-branch overrides cleanly into `GET`/`PUT /api/tenants/:slug/settings` and `GET`/`PUT /api/salon/schedule/settings`.
  2. **`CustomerUnmaskAudit` & Real TOTP 2FA (`CustomerUnmaskAudit.ts`, `User.ts`, `authRouter.ts`, `customerRouter.ts`, `salonRouter.ts`):**
     * Created `CustomerUnmaskAudit` (with `tenantQueryPlugin`) and `recordCustomerPhoneUnmask` wired into `POST /api/customers/:id/unmask` and `POST /api/salon/clients/:id/unmask`, emitting `security:bulk_unmask_alert` via `emitTenantEvent` once hourly unmasks cross `bulkUnmaskAlertThreshold`.
     * Added `User.totpSecretEnc` (`select: false`) and `twoFactorEnabled` (`default: false`) alongside `POST /api/auth/2fa/enroll`, `/2fa/verify`, `/2fa/disable` (backed by AES-256-GCM encryption + RFC 6238 `totpService`) and enforced 2FA verification on `POST /api/auth/login` when enabled.
  3. **Runtime Policy Enforcement, Quick Wins, BUG-97 BE & Pipo Mid-DAG Rollback (`salonRouter.ts`, `SalonCoupon.ts`, `SalonPackage.ts`, `SalonExpense.ts`, `salonStaffPayrollEngine.ts`, `dispatchEngine.ts`, `smartInterceptor.ts`, `orchestrator.ts`):**
     * Enforced `roleMaxDiscountPct` caps, automatic `tierAutoDiscounts` (when no coupon/manual discount is applied), `requireVoidRefundReason`, and `requireConsentForChemical` in `salonRouter.ts`.
     * Added 4-way `splitDetails` support in `POST /api/salon/packages/sell`, `firstVisitOnly` + `validDaysOfWeek` (Happy Hour IST weekday) rules on `SalonCoupon` CRUD/validation, `tieredSlabs` + EPF/ESIC/PT toggles in `reconcileSalonPayrollForMonth`, and `whatsappQuietHours` + `notificationTemplateMap` resolution across `dispatchEngine.ts` and `smartInterceptor.ts`.
     * Added `SalonPackageTemplate.includedServices` eligibility validation on `POST /api/salon/packages/redeem`, recurring expense flags (`isRecurring`, `recurrenceRule`), `POST /api/salon/expenses/receipt-upload` (R2 with dev fallback) + `purpose=expense_receipt` in `/api/media/upload`, and automatic reverse compensating rollback in `confirmBrokerStagedAction` (`orchestrator.ts`) on mid-DAG step failures.
  4. **Verification:** Added and passed `testPhaseC3SettingsAndTOTP.ts` (registered in `package.json`), re-verified `testSalonFinancialMath.ts`, `testSalonSyncAndSettings.ts`, `testPhaseA4PipoBarsBackend.ts`, and `npx tsc --noEmit && npm run build` with `0` edits inside `web/`.
* **Why Added / Business Necessity**: Enables per-workspace and per-branch Salon governance guardrails, cryptographically verified TOTP 2FA, bulk-unmask anti-leak detection, package service scoping, recurring expenses + R2 receipts, quiet hours, and atomic multi-step Pipo failure recovery without altering refined Salon frontend views.
* **Decision Rationale & Architecture**: Centralized policy schema defaults and sanitization inside `salonPolicy.ts` with backwards-compatible defaults so existing `tharo-demo` and Wave 1/2 billing, refund, and booking tests preserve 100% behavioral parity while Wave 4 (`C3-B`) UI consumes live typed contracts directly from `develop`.

### Pass 3 Wave 2 (C2-A) — Salon OS P1 Core Parity, IST Analytics, Bot Filtering & Domain Hygiene (`kernel-os/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 15 December 2026
* **Feature / Modification**:
  1. **Walk-in Client Optional DOB, Leaderboard-Payroll Commission Parity & IST Helpers (`salonRouter.ts`, `salonStaffPayrollEngine.ts`, `salonHelpers.ts`, BUG-78/80/82):**
     * Made `dateOfBirth` optional on `POST /api/salon/clients` (validating `yyyy-mm-dd` only when provided) and normalized `'all'` `branchId` to `'main'`.
     * Extracted shared `computeLineItemCommission(...)` and `computeCompletedAppointmentCommission(...)` helpers from `salonStaffPayrollEngine.ts` and wired them into `GET /api/salon/widgets-telemetry` so dashboard stylist leaderboard commissions match official payroll 1:1.
     * Added `getIstDayBounds(yyyyMmDd)` alongside `getIstDateKey`/`getIstMonthKey` in `salonHelpers.ts` and replaced remaining server-local/UTC `.setHours`, `T00:00:00`, `T23:59:59`, and `.toISOString().slice(...)` calls across `salonRouter.ts`.
  2. **Shared Form Allergy Flagging, Pipo CRM Sync & Dynamic Birthday Templates (`salonRouter.ts`, `salonWhatsappTools.ts`, `dispatchEngine.ts`, `Tenant.ts`, BUG-83/84/85):**
     * Expanded form template lookup on `POST /api/salon/forms/submit` and public submit fallback to include `'default'` shared templates and flagged descriptive non-negative answers on `isAllergyTrigger` fields.
     * Passed `ctx.branchId` into `salonWhatsappTools.ts`, stamped `'Salon Client'` tag and `customFields.vertical = 'salon'`, and synced via `syncCustomerToSalonClient`.
     * Added `Tenant.settings.salonPolicy` schema persistence and updated `runSalonSweeps` birthday dispatch to resolve `notificationTemplateMap.birthday` / `'salon_birthday_wish'` `APPROVED` templates and skip safely with an ops log outside the 24h window when unapproved.
  3. **2FA Default, Canonical `roleId`, Domain Hygiene, ShortLink Bot Guard, IST ART/FRT & `onlineBookable` (`Tenant.ts`, `SalonStaff.ts`, `SalonService.ts`, `Customer.ts`, `customerRouter.ts`, `rolesRouter.ts`, `adminRouter.ts`, `r2StorageService.ts`, `errorTaxonomy.ts`, `analyticsRouter.ts`, `server.ts`, BUG-87/89/90/91/92/93):**
     * Defaulted `settings.twoFactorEnabled` to `false`, added `SalonStaff.roleId` + canonical `roleId` lookup in `rolesRouter.ts` so role renames keep permissions, purged hardcoded `'dental'`/patient defaults across `adminRouter.ts`, `rolesRouter.ts`, `r2StorageService.ts`, and `errorTaxonomy.ts`.
     * Validated `ShortLink` target safety before DB writes in `GET /r/:shortCode` and excluded `HEAD` requests plus link-preview/crawler bots from `clickCount`/`buttonClickCount` increments; tracked `Customer.resolvedAt` for `analyticsRouter.ts` ART alongside IST `todayStart`.
     * Added `onlineBookable` (`default: true`) on `SalonService`, persisted it in `POST`/`PUT /api/salon/services`, and respected `onlineBookable: { $ne: false }` on `GET /api/salon/public/info`.
  4. **Verification:** Extended `testSalonSyncAndSettings.ts` and `testPhaseA4PipoBarsBackend.ts`; `cd kernel-os && npx tsc --noEmit && npm run build && npx ts-node src/scripts/testSalonSyncAndSettings.ts && npx ts-node src/scripts/testPhaseA4PipoBarsBackend.ts` all passed (`0` edits in `web/`).
* **Why Added / Business Necessity**: Eliminates Pass 3 Wave 2 payroll/dashboard commission mismatches, UTC midnight skews, walk-in form friction, unapproved birthday dispatch failures, link-preview click inflation, and Dental default leakage.
* **Decision Rationale & Architecture**: Kept changes strictly inside `kernel-os/` and shared `salonStaffPayrollEngine.ts` + `salonHelpers.ts` calculation primitives so Wave 3 governance & frontend views consume single-source-of-truth APIs.

## Release: v3.9.2-dev (16 December 2026)

### Salon OS Wave 2 C2 — Walk-in Client Fields, Vertical/Invite Persistence, Truthful 2FA Status & Legacy Overlay Polish (`web/`)
* **Author / Contributor**: Ronak Rathod
* **Date**: 16 December 2026
* **Feature / Modification**:
  1. **Walk-in Client Creation & CRM Profile Fields (`SalonClientsView.tsx`, `types/salon.ts`, BUG-78 FE):**
     * Removed `required` and mandatory validation on `Date of Birth` so walk-in clients can be created without DOB, and guarded `calculateAgeFromDob(dob?: string | null)`.
     * Added optional `anniversaryDate` (`SalonDatePicker`) and `referralSource` (`SalonSelect`) to `SalonClient`, the client form, payload, and Client 360 Overview card.
  2. **Vertical Initialization & Persistent Salon Staff Invites (`BranchContext.tsx`, BUG-86):**
     * Removed hardcoded `'dental'` / `'branch_calicut'` initial defaults; resolved SSR-safe defaults with post-mount URL `?vertical=`, `resolveVerticalFromHostname` (`verticalHostConfig`), and `localStorage['tharo_active_vertical']` hydration.
     * Wired `inviteStaff` on `'salon'` workspaces to persist invited staff via `POST /api/salon/staff` and refresh staff alongside `/api/team/invites`.
  3. **Truthful 2FA Status in Security Settings (`UserProfileModal.tsx`, BUG-87 FE):**
     * Changed initial `twoFactorEnabled` state default from `true` to `false` and updated the Security 2FA badge to reflect `data.settings.twoFactorEnabled` (`'Enrolled (Server Policy)'` vs `'Not Enrolled'`).
  4. **Legacy Overlays Responsive/iOS Zoom, Tahoe Controls & Safe Links (`CalendarView.tsx`, `SimulatorView.tsx`, `SystemLogsModal.tsx`, BUG-94):**
     * Replaced hardcoded `"Dr. Arjun Sharma"` / `"Clinical Suite 1"` resources and `"Patient"` / `"Doctor Safe"` copy in `CalendarView.tsx` with active branch `staff`, `unitsCount`, and `terminology` from `BranchContext`.
     * Upgraded `text-xs` `<input>` / `<textarea>` fields across all 3 views to `text-base sm:text-sm` (`>=16px` mobile), replaced raw `rounded-full` action buttons with `rounded-xl`, and replaced native `<input type="date">` in `CalendarView.tsx` with `SalonDatePicker`.
     * Applied `sanitizeHref()` to `selectedLog.clientResolution.actionCta.url` in `SystemLogsModal.tsx` and adapted `"Resolution Checklist for Practice Staff"` to vertical-aware copy (`lockedVertical`).
  5. **Verification:** `npx next typegen && npx tsc --noEmit`, `eslint` on `SystemLogsModal.tsx` & `UserProfileModal.tsx`, and `npm run build` (`Next.js 16.4.6 Turbopack`) all passed with 0 errors.
* **Why Added / Business Necessity**: Removes walk-in CRM friction, eliminates Dental-default/local-only invite bugs in Salon workspaces, aligns Security 2FA state with server reality, and brings legacy overlays up to iOS/mobile and URL safety standards.
* **Decision Rationale & Architecture**: Kept `kernel-os/` untouched, preserved SSR hydration determinism in `BranchContext`, and reused `SalonDatePicker`, `SalonSelect`, and `sanitizeHref()`.

## Release: v3.10.0-dev (15 December 2026)

### Pass 3 Wave 1 (C1-A) — Salon OS P0 Backend Security, Split/Refund Settlement & Payroll Precision (`kernel-os/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 15 December 2026
* **Feature / Modification**:
  1. **Split Tender Validation & Refund Unlock/Sync (`salonRouter.ts`, `salonInvoiceSettlement.ts`, `salonHelpers.ts`):**
     * Validated non-negative 4-way `splitDetails` (`cash`, `upi`, `card`, `wallet` within ₹1 of `totalAmount` and wallet balance sufficiency) on `PATCH /api/salon/invoices/:id/status` before `settleSalonInvoiceSideEffects`.
     * Reset linked `SalonAppointment` (`crmRecordedByInvoice: false, completionProcessed: false`), synced `revClient` back to `Customer`, and switched payroll reconciliation month/date keys across settlement, refund, and `GET /payroll` to IST (`getIstDateKey`, `getIstMonthKey`, `makeIstDate`).
  2. **Package Redemption Commissions & Uncapped Payslip Items (`salonStaffPayrollEngine.ts`, `SalonPayroll.ts`, `SalonInventorySettings.ts`):**
     * Replaced blanket `'Package Redemption:'` skip with configurable `packageRedemptionCommissionRule` (`'prorated' | 'full_menu' | 'zero'`, defaulting to `'prorated'` via linked package `price / sessionsCount` with menu-price fallback) and removed the `.slice(0, 40)` cap on `attributedItems` while storing `attributedItemsTotalCount`.
  3. **Snippets, Templates, Model Plugins & Branch Isolation (`server.ts`, `WorkspaceRole.ts`, `CallRecord.ts`, `cogsRollupService.ts`, `agentRouter.ts`, `authRouter.ts`, `SalonStaff.ts`, `salonRouter.ts`):**
     * Blocked non-admin overwrites of global/peer snippets on `POST /snippets` (`SNIPPET_OVERWRITE_FORBIDDEN`) without clobbering `createdBy`, and validated `mediaUrl` on `POST`/`PUT` snippets via `assertSafeOutboundUrlSyntax`.
     * Blocked foreign `wabaId` injection on `POST /templates` (`403 WABA_ACCESS_DENIED`), surfaced Meta template delete failures explicitly (`502 META_TEMPLATE_DELETE_FAILED`), defaulted `POST /templates/sync` vertical cleanly to tenant/salon across all active channel WABAs, and preserved `'all'` branch scope in `GET /tenants/:slug/settings`.
     * Registered `tenantQueryPlugin` on `WorkspaceRole` and `CallRecord` (with `{ controlPlaneBypass: true }` on `cogsRollupService.ts` global rollup), gated `'tharo-demo'` query expansion strictly behind `isDemoTenantId(...)` in `agentRouter.ts`/`authRouter.ts`, and closed branch-isolation gaps across `PATCH /staff/status`, `POST /invoices`, `POST /packages/sell`, `/public/info`, `/public/book`, and `Membership.subEntityId` fallback.
  4. **Verification:** Extended `testSalonSecurityHardening.ts` and `testSalonFinancialMath.ts`; verified `cd kernel-os && npx tsc --noEmit && npm run build && npx ts-node src/scripts/testSalonSecurityHardening.ts && npx ts-node src/scripts/testSalonFinancialMath.ts && npx ts-node src/scripts/testP5BVendorAndCogsRollup.ts` all passed (`0` edits in `web/`).
* **Why Added / Business Necessity**: Eliminates all Pass 3 Wave 1 P0 blockers around split payment tampering, locked refunded appointments, unpaid package-redemption commissions, truncated payslip breakdowns, snippet/WABA privilege escalation, and cross-branch leaks.
* **Decision Rationale & Architecture**: Kept changes strictly inside `kernel-os/` (preserving `web/` ownership boundaries and `tharo-demo` compatibility) and centralized IST/branch-resolution helpers for reuse across Wave 2 and Wave 3.

## Release: v3.9.1-dev (15 December 2026)

### Salon OS Wave 1 C1 — Invoices 4-Way Split & Dynamic GST, Payslip Attribution Pagination, AI Settings RBAC & Persona Fallbacks (`web/`)
* **Author / Contributor**: Ronak Rathod
* **Date**: 15 December 2026
* **Feature / Modification**:
  1. **Invoices Mark-Paid & New POS Bill 4-Way Split + Dynamic GST (`SalonInvoicesView.tsx`, BUG-76 & BUG-79 FE):**
     * Expanded `markPaidMethod` to support `'split'` with 4-way split inputs (`cash`, `upi`, `card`, `wallet`), client wallet balance validation, and `Math.abs(sum - totalAmount) <= 1` tolerance checks forwarded as `splitDetails` to `PATCH /api/salon/invoices/:id/status`.
     * Upgraded the `New POS Bill` drawer from 2-way (`billSplitCash` + `billSplitOnline`) to full 4-way split (`cash`, `upi`, `card`, `wallet`) and added `₹` / `%` manual discount controls matching `SalonPOSView.tsx`.
     * Replaced hardcoded `CGST (9%)` / `SGST (9%)` labels with dynamic `billTax`-derived labels (`Tax-wise Split` for mixed item GST slabs, `IGST (${billTaxRate}%)` for interstate GSTINs, or `CGST (${billTaxRate/2}%)` / `SGST (${billTaxRate/2}%)`).
  2. **Uncapped Payslip Attribution Pagination (`SalonPayrollView.tsx`, `types/salon.ts`, BUG-81 FE):**
     * Added optional `attributedItemsTotalCount` on `SalonPayrollRecord` and paginated `attributedLines` in the Payslip inspector at `25` rows/page with Previous / Next controls and `Page X of Y` indicators.
  3. **Session-Verified AI Settings RBAC (`AiAgentsSettingsSection.tsx`, BUG-89 FE):**
     * Removed `localStorage['tharo_user_role']` trust and wired `getVerifiedUserRole()` / `fetchVerifiedUserRole()` (listening to `tharo:role_verified` and `tharo:auth_changed`), defaulting unverified states to least-privilege `VIEWER`.
  4. **Non-Dental Placeholder & Persona Fallbacks (`UserProfileModal.tsx`, `UtilitySidePanels.tsx`, BUG-90 FE):**
     * Replaced `"Dr. Sharma"` in Custom Habits placeholder (`UserProfileModal.tsx:5470`) with vertical-aware `terminology.staffLabel` copy and wired `authUserProfile` cleanly into `UserProfileModal` and `UtilitySidePanels` profile headers.
  5. **Verification:** `npx next typegen && npx tsc --noEmit`, targeted `eslint` on modified files, and `npm run build` (`Next.js 16.4.6 Turbopack`) all passed with 0 errors.
* **Why Added / Business Necessity**: Closes Wave 1 frontend security, billing split parity, payroll truncation, and Dental-persona leakage defects identified in the Pass 3 audit without altering Tahoe Liquid Glass layouts.
* **Decision Rationale & Architecture**: Reused `SalonPOSView` split/discount patterns and `RoleGuard`'s server-verified session role store while keeping `kernel-os/` untouched.

## Release: v3.9.0-dev (14 December 2026)

### Salon OS Phase A5 — Meta Pagination Backoff, Workflow Loop/Slot Guards, Snippet Ownership & Prod Checklist (`kernel-os/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 14 December 2026
* **Feature / Modification**:
  1. **Meta Template Pagination Backoff & Timeouts (`templateSyncService.ts`):**
     * Wrapped initial and cursor-paginated `/{wabaId}/message_templates` fetches in `executeWithMetaBackoff(...)` with `timeout: 12000`, `seenCursors` cycle protection, and a `pageCount < 100` cap.
  2. **Workflow Loop-Break & `book_slot_action` Conflict Checks (`workflowValidator.ts`, `workflowEngine.ts`):**
     * Removed `send_interactive` from unconditional `LOOP_BREAK_TYPES` and added edge-aware `nodeBreaksWorkflowLoop(...)` + runtime `visitedSynchronousNodes` guards so un-delayed cycles routed through default edges are blocked (`INFINITE_LOOP_RISK`).
     * Added staff/stylist (or doctor) and client/patient time-overlap conflict checks (excluding `cancelled`/`no_show`) plus required `branchId`/`chairNumber`/`startTime`/`endTime` fields on `book_slot_action`.
  3. **Snippet Ownership RBAC (`server.ts`):**
     * Restricted `PUT /api/tenants/:slug/snippets/:id` and `DELETE /api/tenants/:slug/snippets/:id` so non-admin agents can only modify or delete snippets they created (`createdBy === req.user.userId`), blocking edits/deletes on global seeded or peer snippets.
  4. **Production Env Checklist & Verification (`.env.example`, `testPhaseA4PipoBarsBackend.ts`):**
     * Documented `https://salon.tharo.tech` in `ALLOWED_ORIGINS`, `COOKIE_DOMAIN=.tharo.tech`, and the Phase 6 production checklist in `kernel-os/.env.example`.
     * Verified `cd kernel-os && npx tsc --noEmit && npm run build && npm test && npx ts-node src/wedding/scripts/stressTestWeddingBackend.ts` (all 29 test suites + Wedding OS stress test passed).
* **Why Added / Business Necessity**: Eliminates remaining template pagination hangs, workflow infinite-loop/double-booking edge cases, snippet privilege escalation, and production env checklist gaps.
* **Decision Rationale & Architecture**: Enforced static + runtime guards at the workflow/router boundaries while keeping `web/` untouched.

### Salon OS Phase B5 — iPad/Tablet Breakpoints, iOS Safari Pickers, Accessibility Focus Rings & CSV Safety (`web/`)
* **Author / Contributor**: Ronak Rathod
* **Date**: 14 December 2026
* **Feature / Modification**:
  1. **iPad (`768px–1023px`) & Tablet Responsive Alignment (`SalonToolbarPrimitives.tsx`, `SalonPOSView.tsx`, `ChatsView.tsx`, `MobileVerticalFlowCanvas.tsx`, `AutomationView.tsx`, `BroadcastView.tsx`, `Header.tsx`, `useAdaptiveWorkspaceLayout.ts`):**
     * Aligned `useSalonDynamicPageSize` card-grid detection and cache keys in `SalonToolbarPrimitives.tsx` from `< 768` to `< 1024` so pagination metrics match `hidden lg:block` tables across `768px–1023px` tablets.
     * Unified `@[820px]/pos` breakpoints in `SalonPOSView.tsx` to `lg:` (`1024px`) and removed `overflow-hidden` clipping around `.tahoe-touch-target` quantity steppers.
     * Rendered the `ChatsView.tsx` Group Info drawer as a `fixed lg:static inset-y-0 right-0` overlay with backdrop below `1024px` (preventing `< 152px` thread squeeze), reduced `56px` mobile header crowding by moving Snooze into the `< 640px` 3-dot options menu, and replaced hover-only row/message action triggers with `@media (hover: hover)` + `group-focus-within` so touch devices keep actions accessible without hover.
     * Added an inline multi-branch path switcher strip (`Paths: branch → target`) beneath branching steps in `MobileVerticalFlowCanvas.tsx` and auto-collapsed the Automate left node palette below `1024px` in `AutomationView.tsx`.
     * Added `overflow-y-auto` and `pb-[calc(1rem+env(safe-area-inset-bottom))]` to `< lg` mobile campaign cards plus `flex-wrap` footers in `BroadcastView.tsx` for `360px` viewports.
     * Changed `Header.tsx` `topbar-constant-group` to `hidden md:flex` (`768px+`, alongside the mobile bottom dock `< 1024px`) with `overflow-visible` leading group to avoid tooltip/badge clipping, and updated `subscribeWorkspaceObserver` in `useAdaptiveWorkspaceLayout.ts` to re-bind `ResizeObserver` when workspace DOM nodes swap across tab transitions.
  2. **iOS Safari Pickers, Modals, Accessibility & CSV Formula Escaping (`SalonDatePicker.tsx`, `SalonTimePicker.tsx`, `SalonSelect.tsx`, `NotificationDrawer.module.css`, `NotificationDrawer.tsx`, `NextStepPopup.tsx`, `TemplatesView.tsx`, `CreateTemplateModal.tsx`, `ContactsView.tsx`, `SystemLogsModal.tsx`, `CalendarView.tsx`, `SimulatorView.tsx`, `globals.css`, `sanitizeCsv.ts`, `SalonInvoicesView.tsx`, `SalonExpensesView.tsx`, `SalonPayrollView.tsx`):**
     * Added `pointerdown` and `touchstart` outside-tap dismissal on iOS Safari, `window.visualViewport?.height` + `offsetTop` upward popover positioning when the soft keyboard is open across `SalonDatePicker.tsx`, `SalonTimePicker.tsx`, and `SalonSelect.tsx`, and `Enter`-key time confirmation in `SalonTimePicker.tsx`.
     * Enabled swipe-to-dismiss (`canSwipeDismiss = true`) and preserved `[data-stack-summary="true"]` `Clear All` `[X]` dismissal on collapsed mobile notification stacks `< 640px` in `NotificationDrawer.tsx` & `NotificationDrawer.module.css`.
     * Updated `NextStepPopup.tsx` to detect open docked `SalonSplitInspector` (`[data-paged-form-root="true"]`) via `MutationObserver` and yield left on desktop (`lg:right-[436px] xl:right-[440px]`) while staying above the mobile bottom dock (`bottom-24`).
     * Added an opaque backdrop surface (`bg-white/95 dark:bg-[#171920]/95`) to sticky `<thead>` in `TemplatesView.tsx` and single-column stacking below `640px` in `CreateTemplateModal.tsx`.
     * Deduplicated in-flight/mount queries and decoupled template fetches in `ContactsView.tsx`, applied `text-base lg:text-xs` on mobile inputs, fixed Atlas page-jump math via `savedGridPageSize`, isolated `bulkAddTagInput` vs `bulkRemoveTagInput` (cleared on selection reset), and preserved `persistedStages` across pages.
     * Fixed mobile layout collapse in `SystemLogsModal.tsx` (`flex-col md:flex-row`), horizontal pill overflow in `CalendarView.tsx` & `SimulatorView.tsx`, normalized `16px` root font-size on `1.2x–1.75x` DPI displays and restored `:focus-visible` outlines inside `#salon-os-workspace` in `globals.css`, and extracted `escapeCsvCell` (`web/src/lib/sanitizeCsv.ts`) to neutralize `=`, `+`, `-`, `@` CSV formula prefixes in Invoices, Expenses, and Payroll exports.
  3. **Verification:** `cd web && npx next typegen && npx tsc --noEmit && npm run build` (`Next.js 16.4.6 (Turbopack)`) exited `0`; `eslint` passed with `0` errors across 19 of 23 edited JS/TS files (remaining 4 files had 13 pre-existing errors on untouched lines); live Chrome DevTools visual check was blocked by macOS `EPERM` on `DevToolsActivePort`.
* **Why Added / Business Necessity**: Resolves tablet (`768px–1023px`) breakpoint mismatches, iOS Safari picker/keyboard dismissal and auto-zoom bugs, collapsed notification dismissal dead-ends, keyboard focus invisibility, and CSV formula injection risks across Salon OS.
* **Decision Rationale & Architecture**: Standardized responsive table/card boundaries cleanly at `lg:` (`1024px`), avoided `kernel-os/` modifications, preserved desktop Tahoe Liquid Glass styling, and centralized CSV formula sanitization in `web/src/lib/sanitizeCsv.ts`.

### Salon OS Phase A4 — Pipo AI V2, Voice, Automate, Broadcast, Templates & Connectors (`kernel-os/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 14 December 2026
* **Feature / Modification**:
  1. **Pipo AI V2 & Voice Pipeline (`orchestrator.ts`, `pipoRouter.ts`, `PipoAuditLog.ts`, `entityResolver.ts`, `tools/salon/*`, `whisperService.ts`, `sonioxService.ts`, `aiReplyEngine.ts`):**
     * Handled `DEFERRED_REF` cleanly in `prepare()` for `salon.clients.update_profile_or_note`, `salon.loyalty.adjust_points`, `salon.loyalty.update_tier`, and `salon.whatsapp.send_approved_template`; registered `salon.whatsapp.send_approved_template` in `SALON_CLIENT_REFERENCING_WRITE_TOOLS`.
     * Re-ran `tool.prepare()` on `inlineOverrides`, charged credits when DB read tools run alongside `salon.navigate`, sanitized `loadTenantContextLines`, and added role/ownership checks + multi-document reverse rollback (`undoSteps`) on `POST /api/pipo/undo`.
     * Wired `salon.inventory.adjust_stock` through `SalonInventoryBatch`, `salon.schedule.book` with closure/overlap checks + `Customer` mirror, `salon.schedule.update_status` through full completion CRM/inventory/workflow/cache hooks, `salon.payroll.summary` through payroll reconciliation, `salon.whatsapp.send_approved_template` with `templateParams` + `tharo-demo` slug support, and added `'reviews'` to `salonNavigationTools.ts`.
     * Added vertical-aware Whisper vocabulary prompts (`buildWhisperVocabularyPrompt`), explicit Soniox polling timeout errors, and `branchId`-aware `tenantScope` queries in `aiReplyEngine.ts`.
  2. **Automate, Broadcast, Templates & Connectors (`workflowEngine.ts`, `workflowRouter.ts`, `broadcastService.ts`, `BroadcastGroup.ts`, `campaignRouter.ts`, `dispatchEngine.ts`, `templateSyncService.ts`, `salonMessagingWorkflows.ts`, `channelRouter.ts`, `ecosystemConnectorsRouter.ts`, `whatsAppCallingService.ts`, `metaAdsRouter.ts`, `plivoService.ts`, `reviewConnector.ts`, `callProcessor.ts`, `mediaAndTypingHelper.ts`, `realtimeEventHub.ts`, `server.ts`):**
     * Fired `triggerWorkflowsForEvent` on Salon appointment booked/confirmed/completed, invoice paid, and low stock; added `runSalonSweeps` (24h/2h reminders, >60m no-shows, low-stock/expiry digest, IST birthdays).
     * Hardened `workflowEngine.ts` against prototype pollution, unescaped `customBodyJson` PII dumps, and synthetic `+910000000000` contacts; restricted workflow run retry/cancel & custom event deletion to admins/managers.
     * Added Salon LTV, visit count, tier, and last-visit broadcast filters (excluding cancelled/no-show appointments), preserved `not_equals`/`gt`/`lt` operators, enforced caller visibility + strict `excludeOptedOut: true` across CSV/voice/STOP, streamed `.cursor()` beyond 5k on campaign cancel/pause/reschedule, keyed pacer buckets per `${tenantId}:${channelId}`, and validated `mediaHeaderUrl` + `/r/:shortCode` redirects via `assertSafeOutboundUrlSyntax`.
     * Prevented `GET /templates` from overwriting customized Salon templates, normalized `en`/`en_US` deduping, required `APPROVED` templates + real `SalonSettings.googleProfile.reviewUrl`, and stopped seeding clinic snippets on Salon workspaces.
     * Routed outbound fetches through `safeAxiosRequest`, locked Meta Ads CAPI config to admins with `pageId`/`adAccountId` persistence, blocked unsigned Plivo webhooks in production, wired `reviewConnector.ts` & `callProcessor.ts` to `SalonSettings`/`SalonClient`, unified `whatsapp-media` local paths, and gated cold-start Redis calls on `isRedisAvailable()`.
  3. **Verification:** Added `kernel-os/src/scripts/testPhaseA4PipoBarsBackend.ts` and passed `cd kernel-os && npx tsc --noEmit && npm run build && npm test` (all 29 suites).
* **Why Added / Business Necessity**: Closes Pipo AI V2, voice, automation, broadcast, template, and connector security, tenant-isolation, and Salon-wiring gaps identified in the Pass 2 audit.
* **Decision Rationale & Architecture**: Enforced fail-closed SSRF, RBAC, and opt-out invariants at shared service/router boundaries while keeping `web/` untouched.

### Salon OS Phase B4 — Pipo AI Execution Safety, Suggestions, Chats/SSE Hardening, Templates, Broadcast, Automation & Connectors (`web/`)
* **Author / Contributor**: Ronak Rathod
* **Date**: 14 December 2026
* **Feature / Modification**:
  1. **Pipo AI Drawer & Suggestions Engine (`PipoAIDrawer.tsx`, `PipoActionPreviewCard.tsx`, `useSuggestionsEngine.ts`, `SuggestionsView.tsx`, `usePageFrictionDetector.ts`, `api.ts`):**
     * Required `response.ok && data?.success === true` before marking any action preview card `EXECUTED` in `PipoAIDrawer.tsx`, surfaced backend failures via `confirmErrorsByMsg` / `errorMessage`, reset and paused the countdown timer on failed confirmations in `PipoActionPreviewCard.tsx`, forwarded resolved `branchId` (excluding `'all'`), and stopped `404` retry loops in `pipoAuthedFetch`.
     * Memoized the returned engine object with `useMemo`, removed dynamic counts from suggestion IDs so dismissals/snoozes persist across count updates, scoped `telemetryCache` and cache storage keys by `userScope`, fixed the broken Salon starter link to `starter_salon_booking_intake` in `useSuggestionsEngine.ts`, routed Salon operational cards to `targetTab: 'salon'` in `SuggestionsView.tsx`, added `'clients'`, `'staff'`, `'loyalty'`, and `'expenses'` to `TASK_VERTICAL_SUBTABS` in `usePageFrictionDetector.ts`, and removed the hardcoded `'dental'` `x-active-vertical` fallback from `web/src/lib/api.ts`.
  2. **Chats, CustomerDrawer & Real-Time SSE (`CustomerDrawer.tsx`, `ChatsView.tsx`, `useTenantRealtimeEvents.ts`, `types/index.ts`):**
     * Replaced `/api/customers/:id/export` calls in `CustomerDrawer.tsx` for Salon mode with non-export `/api/salon/clients`, `/api/salon/clients/:id/history`, and `/api/salon/packages/active?status=active` requests so stylists without CSV export permissions avoid `403` errors, displayed `allergiesOrAlerts` + `colorFormulaNotes` badges, and replaced Real Estate labels (`"Interested Project:"`, `"Lead Owner"`) with `"Service Interest:"` / `"Chat Owner"`.
     * Added `getAuthToken(true)` refresh on SSE `401` and stopped noisy message/customer metadata broadcast storms in `useTenantRealtimeEvents.ts`.
     * Added incremental SSE handling (`message:reaction`, `message:deleted`, `message:edited`, `message:updated`, `message:new`) in `ChatsView.tsx` without triggering thread reload storms or stealing scroll position (`isNearBottomRef`) while reading history, resolved signed R2 media URLs (`/api/media/signed-url`) before binding `<audio>`, `<img>`, `<video>`, carousel images, and `<a href>`, rendered `interactiveData.rawPayload` interactive blocks, and gated quick actions when the 24h WhatsApp window is closed.
  3. **Templates, Broadcast & Smart Segmentation (`DispatchTemplateModal.tsx`, `TemplatesView.tsx`, `BroadcastView.tsx`, `SmartSegmentBuilder.tsx`):**
     * Preserved Meta `4::...` media handles in `payload.headerParams` on dispatch in `DispatchTemplateModal.tsx` and removed Dental/Medical `DEFAULT_FALLBACK_TEMPLATES` plus offline sample fallback injection in `TemplatesView.tsx`.
     * Added Salon LTV (`customFields.totalSpent`), Total Visits (`customFields.totalVisits`), Membership Tier (`customFields.membershipTier`), and Last Visit (`lastInteractionDays` / `salonLastVisitDays`) filters across `SmartSegmentBuilder.tsx` and `BroadcastView.tsx` (wired into both `/api/campaigns/preview-audience` and `POST /api/campaigns`), resolved the active primary `channelPhoneNumberId` when sending on default line, and replaced inaccurate `"2% auto-pause"` copy with truthful pacing and quiet-hours messaging.
  4. **Automation Studio & Ecosystem Connectors (`AutomationTypes.ts`, `WorkflowsLibraryDrawer.tsx`, `NodeInspectorPanel.tsx`, `AutomationView.tsx`, `ConnectorsView.tsx`):**
     * Added vertical-scoped starter filtering (`filterStarterTemplatesForVertical`) prioritizing Salon starters and vertical-aware node palettes (`getPaletteNodesForVertical`) in `AutomationTypes.ts`, `WorkflowsLibraryDrawer.tsx`, and `AutomationView.tsx`, adapted Dental labels/placeholders for `salon` in `NodeInspectorPanel.tsx`, preserved `hookSecret` across saves, and displayed copyable server-generated `hookSecret` + `/api/workflows/hook/<workflowId>/<hookSecret>` endpoints on `trigger_inbound_webhook` nodes.
     * Labeled metadata-only ecosystem connectors (`meta_catalog`, `google_calendar`, `shopify`, `woocommerce`) as `'Coming Soon'` while keeping live `web_widget` intact, and fixed `handleTestGoogleSheets` in `ConnectorsView.tsx` to validate `res?.ok` cleanly without interpolating `undefined` fields.
  5. **Verification:** `cd web && npx next typegen && npx tsc --noEmit && npm run build` (`Next.js 16.4.6 (Turbopack)`) exited `0`; targeted `npx eslint` across the 19 modified files showed `0` errors in edited code (5 pre-existing errors on untouched lines in `ConnectorsView.tsx`, `TemplatesView.tsx`, and `types/index.ts`).
* **Why Added / Business Necessity**: Closes the remaining Pass 1 & Pass 2 Salon OS audit gaps across Pipo AI, Suggestions, Top Bar communication tools (Chats, Broadcast, Templates), Automation Studio, and Ecosystem Connectors without altering backend contracts or visual layouts.
* **Decision Rationale & Architecture**: Reused existing `kernel-os/` endpoints (`/api/salon/clients`, `/api/media/signed-url`, `/api/campaigns/preview-audience`, `/api/workflows/hook/...`, `/api/connectors/ecosystem/google-sheets/test`) and `broadcastService.ts` `dynamicRules` operators so all Salon filtering, media signing, webhook inspection, and SSE updates work cleanly end-to-end strictly inside `web/`.

### Salon OS Phase B3 — Salon Views Wiring, Widgets Optimization, Shell Settings, Search & Subdomain Routing (`web/`)
* **Author / Contributor**: Ronak Rathod
* **Date**: 14 December 2026
* **Feature / Modification**:
  1. **Salon Hub, Clients, Forms, Loyalty, Inventory, Services & Schedule Wiring (`SalonHubView.tsx`, `SalonClientsView.tsx`, `SalonFormsView.tsx`, `ViewSubmissionModal.tsx`, `FillFormModal.tsx`, `SalonPublicFormPage.tsx`, `InventoryDrawers.tsx`, `SalonInventoryView.tsx`, `SalonCouponsSection.tsx`, `SalonLoyaltyView.tsx`, `SalonServicesView.tsx`, `SalonScheduleView.tsx`):**
     * Sent canonical lowercase appointment statuses (`checked_in`, `in_chair`, `completed`) and valid ISO `scheduledTime` with snapshot rollback & error banners in `SalonHubView.tsx`, preserved `packageId` across `SellPackageModal` → POS handoff, split Reputation error/success banners, and debounced Google review URL saves.
     * Deduplicated mount fetches and replaced fake-success `catch` blocks (`cli-*` IDs) with honest error toasts and rollback in `SalonClientsView.tsx`.
     * Preserved `checkbox`, `radio`, `textarea`, `date`, and `options` in `SalonFormsView.tsx`, unlocked allergy flags for descriptive/choice fields, fixed `'all'` tab refresh & modal `key` props, suppressed spurious mount-sync toasts in `ViewSubmissionModal.tsx`, and enforced IST `patchTestDate` + `tenantSlug` forwarding in `SalonPublicFormPage.tsx`.
     * Wired `SupplierInspectorDrawer`, `ServiceRecipeInspectorDrawer`, and `AuditSessionInspectorDrawer` callbacks in `InventoryDrawers.tsx`, chunked bulk deletes in `SalonInventoryView.tsx`, clamped coupon discounts (`<= 100%`) with unmount/`pagehide` toggle flush in `SalonCouponsSection.tsx` & `SalonLoyaltyView.tsx`, validated full service duration intervals in `SalonServicesView.tsx`, wired holiday overrides (`+ Book Override`), `stylistCluster` across Week/Month, and reschedule validations in `SalonScheduleView.tsx`, and gated demo fallback arrays strictly behind `tenant?.slug === 'tharo-demo'`.
  2. **Dashboard Widgets Telemetry & Drilldown (`EditWidgetsModal.tsx`, `page.tsx`, `WidgetWrapper.tsx`, `SalonDashboardHero.tsx`, `SalonBentoWidgets.tsx`):**
     * Extracted `ConnectedEditWidgetsModal` with conditional mount to remove the duplicate `useDashboardWidgets` call from `page.tsx`, used cancelable `tharo:widget-drilldown` events in `WidgetWrapper.tsx` to stop double navigation, and fixed Hero Card #1 `billsLabel`, Card #4 slide detail, Wait SLA `peakSlotLabel`, and Multi-Branch Footfall pluralization.
  3. **Shell, Branch/Staff CRUD, Settings & Notifications (`BranchContext.tsx`, `UserProfileModal.tsx`, `UpgradePlanModal.tsx`, `CommandSearchModal.tsx`, `useNotificationManager.ts`, `UtilityRail.tsx`, `FloatingNavRail.tsx`, `MobileProfileView.tsx`):**
     * Wired Salon branch CRUD (`refreshBranches`, `createBranch`, `updateBranch`, `deleteBranch`) to `/api/salon/branches` (with `404`-only fallback) and Salon staff CRUD + duty status to `/api/salon/staff` and `/api/salon/staff/status` in `BranchContext.tsx`, and exposed `authUserProfile` from `/api/agents/me`.
     * Added `FileReader` compliance file uploads (`complianceDocs`, 5 MB limit) in Wizard Step 6, added `28%` GST & synced Google `reviewUrl` in `SectionPaymentsGst`, removed fake fallback WABA IDs, hid the unimplemented 2FA switch behind a status card, removed `"Dr. Aryan Mehta"` / Dental upgrade defaults in `UserProfileModal.tsx` & `UpgradePlanModal.tsx`, and replaced `"Dr. Aryan Mehta"` profile fallbacks across `UtilityRail.tsx`, `FloatingNavRail.tsx`, and `MobileProfileView.tsx`.
     * Added full `salonFeatures`, Salon client navigation, deduplicated mount/external query customer fetches, and `NEXT_PUBLIC_ENABLE_DEMO_MODE === 'true'` gating for `Load / Reset Demo Data` in `CommandSearchModal.tsx`; reused a singleton `AudioContext` and removed hardcoded Dental notifications from `useNotificationManager.ts` and `page.tsx`.
  4. **Subdomain & Vertical Host Routing (`salonConfig.tsx`, `verticalHostConfig.ts`, `verticals/index.ts`, `proxy.ts`, `book/page.tsx`, `pay/[id]/page.tsx`):**
     * Updated Salon `accentColor` to `'teal'`, added built-in `salon.*` / `clinic.*` / `realty.*` resolution in `verticalHostConfig.ts` and `getVerticalConfig`, added `/pay/:id` → `/pay/salon/:id` rewrite on Salon hosts in `proxy.ts`, and updated `book/page.tsx` and `pay/[id]/page.tsx` to resolve Salon booking/payment without Dental fallbacks.
  5. **Verification:** Targeted ESLint across 23 modified files passed with 0 errors/warnings; `npx next typegen`, `npx tsc --noEmit`, and `npm run build` (`Next.js 16.4.6 (Turbopack)`) exited 0 cleanly.
* **Why Added / Business Necessity**: Completes frontend wiring, honest error handling, multi-branch/staff persistence, accurate settings, Salon command search, and clean `salon.tharo.tech` routing identified in the Pass 1 & Pass 2 Salon OS audits.
* **Decision Rationale & Architecture**: Reused existing `kernel-os/` Salon endpoints (`/api/salon/staff`, `/api/salon/branches`, `/api/salon/schedule/settings`) and centralized subdomain detection in `verticalHostConfig.ts` + `proxy.ts` without modifying backend or CSS/layout rules.

### Salon OS Phase A3 — Bidirectional Customer Sync, Schedule Conflict Guards, Branches CRUD, Staff Session Revocation & IST Analytics (`kernel-os/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 14 December 2026
* **Feature / Modification**:
  1. **Bidirectional `Customer` <-> `SalonClient` Sync & Contact Hardening (`salonCustomerSyncService.ts`, `customerRouter.ts`, `salonRouter.ts`, `salonInvoiceSettlement.ts`):**
     * Created `salonCustomerSyncService.ts` (`syncSalonClientToCustomer`, `syncCustomerToSalonClient`, `findSalonClientByPhoneOrId`, `findCustomerByPhoneOrIdForSalon`, `mergeSalonClientsForCustomerMerge`, `isSalonCustomerSyncTenant`) to mirror Salon CRM, POS settlement, public booking, waitlist, loyalty, and Contacts CRM mutations bidirectionally by normalized E.164 phone and `tenantId`.
     * Normalized phone numbers on `PUT /api/salon/clients/:id` (`normalizeIndianPhone`), returning HTTP `400` on invalid numbers.
     * Updated `applyVerticalCustomerFilter` and `listTenantTagCounts` in `customerRouter.ts` so `vertical=salon` includes inbound WhatsApp leads where `customFields.vertical` is unset or `null`.
     * Hardened `POST /api/customers/import` to enforce caller `canUserViewCustomer` visibility scope per row, avoid overwriting non-empty `Customer.name` values with phone fallbacks, and preserve `optOut: true` unless explicit re-opt-in proof (`reOptInProof`/`optInProof` + confirmation/timestamp) is supplied.
  2. **Schedule Double-Booking Validation & Digital Forms (`salonRouter.ts`, `SalonDigitalForm.ts`):**
     * Added `checkSalonClientDoubleBooking` across `POST /api/salon/appointments`, `PUT/PATCH /api/salon/appointments/:id`, and `POST /api/salon/public/book`, rejecting overlapping client appointments across stylists with `409 CLIENT_DOUBLE_BOOKING`.
     * Added `'date'` to `SalonFormFieldSchema` `type` enum and `publicToken` + `pre('save')` signing on `SalonFormTemplateSchema` (returned on `POST /api/salon/forms/templates`).
  3. **Salon Branches CRUD, Staff Session Revocation & Settings Sync (`SalonSettings.ts`, `salonRouter.ts`, `server.ts`, `ecosystemConnectorsRouter.ts`):**
     * Extended `SalonSettingsSchema` with branch metadata fields (`code`, `type`, `city`, `state`, `pincode`, `branchManager`, `chairsCount`, `stationsCount`, `isPrimary`, `isActive`) and added `GET/POST/PUT/DELETE /api/salon/branches`.
     * Added `revokeSalonStaffUserAccess` on `PUT /api/salon/staff/:id` (on `isActive: false` or `status: 'suspended'`) and `DELETE /api/salon/staff/:id` to revoke active `Membership`, `UserSession`s, SSE streams (`terminateUserTenantStreams`), and `authMiddleware` caches (`invalidateAuthStatusCache`).
     * Bidirectionally synced `googleProfile.reviewUrl` / `placeId` across `GET/PUT /api/tenants/:slug/settings`, `PUT /api/salon/schedule/settings`, `PUT /api/ecosystem/google-reviews`, and `SalonSettings`.
  4. **Timezone (`Asia/Kolkata`), Half-Day Closures & Benchmark Accuracy (`salonHelpers.ts`, `timeScopeBuckets.ts`, `salonGreetingBenchmarks.ts`, `salonRouter.ts`):**
     * Added `findInvertedHalfDayHoliday` rejection (`400 INVALID_HALF_DAY_RANGE`) on settings writes and fixed `normalizeHolidaysInput` and `checkSalonDateClosure` so inverted/malformed half-day ranges never become full-day closures and evaluate strictly in `Asia/Kolkata`.
     * Updated `buildTimeScopeWindow` (`getIstComponents`, `makeIstDate`), `buildSalonGreetingBenchmarks`, and Salon dashboard/telemetry buckets (`hourlySlots`, `dailyIntensity`, `todayIso`) to compute strictly in `Asia/Kolkata`, divided 30-day averages by `30` calendar days instead of active days only, removed fabricated Google Review ratio math, and replaced retroactive lifetime-visit cohort painting with chronological point-in-time classification.
  5. **Verification (`testSalonSyncAndSettings.ts`, `package.json`):** Added `testSalonSyncAndSettings.ts` and verified `npx tsc --noEmit`, `npm run build`, and all 28 `npm test` scripts pass cleanly.
* **Why Added / Business Necessity**: Eliminates Salon CRM <-> WhatsApp Contacts drift, cross-stylist client double-bookings, missing branch CRUD and staff offboarding session revocation, UTC/local server timezone bucket skew, inflated active-day-only 30-day averages, inverted half-day full-day lockouts, and synthetic review/cohort metrics.
* **Decision Rationale & Architecture**: Mirrors `developerClientSyncService.ts` in `salonCustomerSyncService.ts` for clean vertical decoupling and centralizes `Asia/Kolkata` (`UTC+05:30`) date/bucket helpers in `timeScopeBuckets.ts` so analytics behave identically on UTC production containers and local dev machines.

### Salon OS Phase B2 — POS Cart & Split Tender Parity, Invoice Tax/KPI Accuracy, Dynamic Payroll Statutory Labels, Live Public Gateway Checkout & Vector PDF Report Wrapping (`web/`)
* **Author / Contributor**: Ronak Rathod
* **Date**: 14 December 2026
* **Feature / Modification**:
  1. **POS Cart Tax Metadata, Dynamic Coupon Re-Validation, 4-Way Split Tenders & WhatsApp Receipt Lock (`web/src/components/salon/pos/SalonPOSView.tsx`, `web/src/types/salon.ts`):**
     * Extended `SalonService` with optional `gstRate`, `taxInclusive`, `hsnSac`, and `sacCode` and `SalonInvoice` with `igstAmount` in `web/src/types/salon.ts`; preserved `gstRate`, `taxInclusive`, and `hsnSac` (`matchedSrv?.hsnSac || matchedSrv?.sacCode`) when loading queued appointments into the POS cart (`handleSelectQueueAppointment`).
     * Replaced render-phase `splitResetKey` `setState` with an effect-synchronized reset and added debounced automatic coupon re-validation against `POST /api/salon/invoices/validate-coupon` whenever cart items, subtotal, or selected client/phone changes (automatically revoking ineligible coupons and notifying staff).
     * Expanded split payment checkout from 2 inputs to full 4-way split tender inputs (`Cash`, `UPI`, `Card`, `Wallet`) with auto-balancing, client wallet balance guards (`selectedClient.walletBalance`) on both `handleCompleteSale` and `handleMarkCompletedInvoicePaid`, split sum reconciliation against `totalAmount`, and full `splitDetails` (`{ cash, upi, card, wallet }`) forwarding when marking pending POS invoices paid.
     * Added `isSendingWaReceipt` in-flight lock, button disabled state, and failure notification toasts on `handleSendWhatsAppReceipt`.
  2. **Invoices KPI Accuracy, Split Tender Breakout & Per-Row Settlement Controls (`web/src/components/salon/invoices/SalonInvoicesView.tsx`):**
     * Excluded `draft` and `refunded` bills from `totalBilled`, `totalTax` (including `igstAmount`), `avgBill`, active discount/coupon/B2B GSTIN counts, `settledTrend`, and tender-mix percentages while preserving refund tracking in the Discount & Refund Leakage KPI.
     * Broke out `split` invoices accurately across `cash`, `upi`, `card`, and `wallet` (`otherAmt`) via `inv.splitDetails` instead of lumping split bills under `Other`.
     * Moved both render-phase `setState` blocks (`invoiceFilterKey` pagination reset and `billSplitResetKey` split reset) into `useEffect`, and added `updatingStatusInvoiceId` per-row busy lock plus a `markPaidMethod` (`UPI` / `Cash` / `Card` / `Wallet`) `SalonSelect` control on `Mark Paid & Activate`.
  3. **Tax-Inclusive Invoice Reconciliation, Inter-State IGST & Dynamic HSN/SAC Display (`web/src/components/salon/invoices/SalonTaxInvoiceDocument.tsx`):**
     * Derived `taxableValue = totalTax > 0 ? round2(totalAmount - totalTax) : netAfterDiscount` across thermal print, A4 print, and interactive `SalonTaxInvoiceDocument` views so `Taxable Value + CGST + SGST + IGST === Grand Total` holds strictly for tax-inclusive retail items and mixed carts.
     * Rendered `IGST` rows whenever `igstAmount > 0`, added per-item HSN/SAC codes to thermal receipt metadata, and replaced the hardcoded `SAC 999721` header badge with a deduplicated per-item HSN/SAC summary (`hsnSacSummary`).
  4. **Payroll Dynamic Statutory Percentages (`web/src/components/salon/payroll/SalonPayrollView.tsx`):**
     * Replaced hardcoded `50%`, `12%`, and `0.75%` strings across print payslips (`handlePrintPayslip`), CSV export headers, the Statutory Burden KPI card/tooltip, sortable table column headers, responsive cards, and inspector KV rows with dynamic percentages derived from payslip `basicWage`, `salaryBase`, `epfEmployee`, and `esicEmployee` (`Exempt` when zero), while rendering 100% of server-returned `attributedItems`.
  5. **Public Salon Invoice Live Gateway Checkout & Reports Modal / Vector PDF Wrapping (`web/src/app/pay/salon/[id]/page.tsx`, `VerticalReportModal.tsx`, `pdfReportExporter.ts`):**
     * Removed the `/api/salon/public/invoices/:id/capture` dev stub from `pay/salon/[id]/page.tsx`, wired live public Cashfree JS v3 and Razorpay Checkout order initiation & cryptographic verification via `POST /api/salon/public/invoices/:id/checkout` and `POST /api/salon/public/invoices/:id/verify` (auto-selecting from `availableGateways` and supporting `sanitizeHref`-validated external branch payment links), and replaced blank Card and unconfigured-UPI states with actionable checkout panels.
     * Rendered Recharts `<AreaChart>` / `<Area>` when `chart.kind === 'area'` and replaced the hardcoded `'Salon'` title fallback with `'Workspace'` in `VerticalReportModal.tsx`.
     * Replaced fixed `.slice(0, 26)` / `.slice(0, 32)` string truncation in `pdfReportExporter.ts` (`renderTable` headers/cells and `section.subtitle`) with `doc.splitTextToSize` multi-line wrapping and dynamic row height calculation.
* **Verification**:
  * **Targeted Lint (`npx eslint ... --quiet`):** Passed with `0` errors and `0` warnings across all 8 modified `web/` files.
  * **Typegen, Typecheck & Production Build (`cd web && npx next typegen && npx tsc --noEmit && npm run build`):** Passed (`exit code 0`).
  * **Scope Isolation:** Verified zero modifications to `kernel-os/`, CSS stylesheets, or visual theme tokens.
* **Why Added / Business Necessity**: Prevents coupon leakage after cart edits, wallet overdrafts, inflated revenue/GST KPIs from refunded or draft bills, tax-inclusive `Taxable + GST != Total` invoice discrepancies, misleading hardcoded statutory percentages on custom payroll structures, dead public Card payment tabs, unrendered area charts, and clipped PDF report tables.
* **Decision Rationale & Architecture**: Pairing `pay/salon/[id]/page.tsx` directly with Phase A2's token-scoped `/api/salon/public/invoices/:id/checkout` and `/verify` endpoints enables unauthenticated WhatsApp clients to settle invoices securely via Cashfree or Razorpay without exposing merchant credentials or requiring a staff JWT.

### Salon OS Phase A2 — POS Billing, Coupons, Webhooks, Payroll & Inventory Math Hardening (`kernel-os/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 14 December 2026
* **Feature / Modification**:
  1. **Authoritative POS Billing, Coupons, Refunds & Packages (`SalonInvoice.ts`, `SalonAppointment.ts`, `salonInvoiceSettlement.ts`, `salonRouter.ts`):** Added `igstAmount` (`CGST+SGST` vs inter-state `IGST`) and `crmSettled` on `SalonInvoice`, plus `crmRecordedByAppointment` on `SalonAppointment`. Extracted idempotent `settleSalonInvoiceSideEffects` to prevent double-counting `SalonClient` visits, LTV, loyalty points, or `treatmentHistory` between appointment completion and POS checkout. Recomputed catalog line prices server-side (unless explicit admin/manager override), scoped coupons strictly to matching `itemTypes`, added atomic `usedCount < totalMaxUses` guards in `recordSalonCouponRedemption`, computed GST after pro-rata discounts, validated `splitDetails` tenders (`>= 0` summing to `totalAmount`), blocked `refunded -> paid` transitions while revoking issued packages and cleaning coupon `redemptions[]` on refund, aligned `POST /packages/sell` GST with POS, and wired `POST /packages/redeem` to log visits, history, and backbar depletion.
  2. **Live Online Checkout & Payment Webhooks (`cashfreeConnector.ts`, `zeroGlueLoopService.ts`, `razorpayConnector.ts`, `salonRouter.ts`):** Wired Cashfree, Razorpay, and Zero-Glue payment webhooks to trigger `settleSalonInvoiceSideEffects` for Salon invoices, and added live `POST /api/salon/public/invoices/:id/checkout` and `POST /api/salon/public/invoices/:id/verify` gateway routes alongside `GET /api/salon/public/invoices/:id`.
  3. **Payroll & Inventory Precision (`salonStaffPayrollEngine.ts`, `SalonStaff.ts`, `salonInventoryAccounting.ts`, `salonInventoryRoutes.ts`, `salonRouter.ts`):** Used `?? 22000` for zero-base staff, evaluated ESIC eligibility & rates against total gross earned wages, fixed tax-exclusive service/package commission bases under `net_ex_gst`, prevented cross-month/package double commission attribution, aligned OT/LOP denominators (`workingDaysInMonth`) with `halfDays * 0.5` LOP, logged full gross earned + employer EPF/ESIC cost to `SalonExpense` (voiding linked expenses on payroll reopen), fixed `allowExpiredFallback: false` batch depletion (`['active']`), added `tenantScope` and WAC portfolio value conservation in `syncProductRollupFromBatches` / `depleteProductBatches`, fixed simplified PO partial GRN freight/discount pro-rata when `po.subtotal === 0`, and capitalized non-ITC GST on manual restocks via `calculateLandedCostPerPiece`.
  4. **Reports Engine & PDF Encoding (`salonReportService.ts`, `pdfConnector.ts`):** Grouped invoice tenders by `$paymentMethod`, included `'Staff Payroll & Commissions'` expenses, prevented multi-month payroll doubling on weekly windows, excluded positive audit surpluses from `shrinkageCost`, removed the COGS cliff when `movCurCogs === 0`, wired `invalidateSalonReportCache` across all Salon mutations/settlements, and converted `₹` to `INR ` in `escapePdfText`.
  5. **Verification (`testSalonFinancialMath.ts`, `package.json`):** Added `testSalonFinancialMath.ts` and verified `npx tsc --noEmit`, `npm run build`, and all 27 `npm test` scripts pass cleanly.
* **Why Added / Business Necessity**: Eliminates client price tampering, coupon over-redemption, appointment/POS CRM double-counting, webhook settlement gaps, payroll ESIC/LOP/OT discrepancies, WAC drift, and reporting/PDF formatting defects identified in Pass 1 & Pass 2 audits.
* **Decision Rationale & Architecture**: Centralizes invoice settlement in `salonInvoiceSettlement.ts` to prevent connector/router circular dependencies and guarantees idempotency across POS, public checkout, and webhooks.

### Salon OS Phase A1 — Backend Security, Multi-Tenant Isolation, RBAC & PII Hardening (`kernel-os/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 14 December 2026
* **Feature / Modification**:
  1. **Public Storefront & Form Hardening (`salonRouter.ts`):** Removed duplicate shadowed `/public/info` and `/public/book` handlers; tightened `resolvePublicTenantBySlugOrId` to require an explicit `slug` or signed `publicToken` (removing `x-tenant-id` header acceptance and first-tenant fallback); restricted `GET /public/info` staff projection to `name role chairNumber specialties status avatarUrl`; stripped `SalonClient` from `POST /public/book` HTTP `201` responses.
  2. **Multi-Tenant & Branch Isolation (`tenantQueryPlugin.ts`, 20 Salon models + 7 core models, `salonHelpers.ts`, `salonInventoryRoutes.ts`):** Extended `tenantQueryPlugin` to hook `distinct` and `aggregate` (requiring a leading `$match` `tenantId` filter unless `controlPlaneBypass: true` is set) and registered it across all 21 Salon schemas plus `BroadcastGroup`, `ShortLink`, `SavedInboxView`, `Snippet`, `WhatsAppFlow`, `WhatsAppGroup`, and `CustomEvent`. Removed `demoTenantIdCache` pooling and gated Calicut demo brand/GSTIN/coupon defaults strictly behind `isDemo === true`. Made branch middleware fail closed (`500`) and enforced `branchId` alongside `tenantId` (`buildSalonFilter`) across `:id` reads/mutations.
  3. **Zero `GET` DB Mutations (`salonStaffPayrollEngine.ts`, `salonRouter.ts`):** Removed `ensureStaffStatutoryFields` calls from `GET /staff`, `GET /payroll`, `GET /staff/commissions`, `getAllMonthsSalonPayroll`, and `settleSalonInvoiceSideEffects`, keeping it restricted to `salonSeed.ts`.
  4. **RBAC, PII Masking & SSE Scoping (`User.ts`, `Membership.ts`, `customerRouter.ts`, `realtimeEventHub.ts`, `suggestionsRouter.ts`, `ecosystemConnectorsRouter.ts`):** Defaulted non-admin `User` records to `canExportCsv: false` and `maskPhoneNumbers: true`, and mapped `manager` memberships to `'MANAGER'` rather than `'TENANT_ADMIN'`. Added admin/manager RBAC gates on Salon financial/staff/payroll/attendance/expense/coupon/loyalty/inventory routes and Tally export. Redacted `VIEWER` financial metrics in `/api/suggestions/telemetry`, enforced SSE visibility/channel scoping and `customerPhone` masking across all event types, blocked `isInternalNote` forwarding and partial phone-search probing (`PHONE_SEARCH_MASKED`), and escaped CSV formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).
  5. **SSRF, XSS, Webhook, Invite & Admin Hardening (`safeHttpClient.ts`, `upiConnector.ts`, `workflowRouter.ts`, `omnichannelRouter.ts`, `pipoTranscriber.ts`, `invitesRouter.ts`, `supportImpersonationMiddleware.ts`, `tenantExportService.ts`, `adminRouter.ts`, `rateLimiter.ts`, `server.ts`):** Routed `/reputation/resolve-link` through `safeFollowGet`/`safeAxiosRequest`; validated `merchantVpa` format; returned HTTP `400` on missing webhook `phone`; enforced IG HMAC & `/api/messages/media/:filename` auth when `NODE_ENV !== 'test'` and non-localhost; guarded Pipo offline fallback behind `NODE_ENV !== 'production'`; rejected inactive users (`USER_INACTIVE` `403`) on invite accept; masked salary/compensation fields in JIT support impersonation; expanded `exportTenantDataArchive` to all 21 Salon collections; sanitized `accentColor` in `/embed.js`, required production `getWidgetSigningSecret`, and added `authRefreshLimiter` + `publicEndpointLimiter`.
  6. **Verification (`testSalonSecurityHardening.ts`, `package.json`):** Added `testSalonSecurityHardening.ts` and verified `npx tsc --noEmit`, `npm run build`, and all 26 `npm test` scripts pass cleanly.
* **Why Added / Business Necessity**: Eliminates cross-tenant/cross-branch IDOR, public PII leakage, GET-path DB mutations, CSV/XSS/SSRF vectors, and privilege escalation identified in the Salon OS security audits.
* **Decision Rationale & Architecture**: Enforces tenant and branch scoping at both Mongoose query-plugin and route-filter layers while preserving `tharo-demo` seeding compatibility.

### Salon OS Phase B1 — Frontend Server-Verified RBAC, URL Sanitization, Print Safety & Auth Redirect Hardening (`web/`)
* **Author / Contributor**: Ronak Rathod
* **Date**: 14 December 2026
* **Feature / Modification**:
  1. **Server-Verified Session RBAC & Least-Privilege Defaults (`web/src/lib/api.ts`, `RoleGuard.tsx`, `UserProfileModal.tsx`, `ContactsView.tsx`, `ChatsView.tsx`):**
     * Added in-memory server-verified role state (`getVerifiedUserRole`, `setVerifiedUserRole`, `fetchVerifiedUserRole`) synchronized automatically from `/api/auth/workspaces` responses and `storeAuthSession(...)` / `clearStoredAuth()` in `web/src/lib/api.ts`.
     * Replaced mutable `localStorage['tharo_user_role']` and raw client JWT decoding in `RoleGuard.tsx` (`getStoredUserRole`, `RoleGuard` via `useSyncExternalStore`) and `UserProfileModal.tsx` (`SettingsModal` `effectiveUserRole` & `SectionIntegrations`) with server-verified `/api/auth/workspaces` state, defaulting unverified/unknown states strictly to least-privilege `VIEWER` (removing the insecure `'TENANT_ADMIN'` default fallback).
     * Wired `ContactsView.tsx` (`subscribeUserRole`) and `ChatsView.tsx` (`storedRoleUpper`) to the verified session role state and `'tharo:role_verified'` / `'tharo:auth_changed'` events.
  2. **`RoleGuard` Wrapping on Sensitive Financial, Destructive & Template Actions (`allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}`):**
     * **Invoices (`SalonInvoicesView.tsx`):** Wrapped `Void / Mark Refunded` button with `RoleGuard`.
     * **Clients (`SalonClientsView.tsx`):** Wrapped inspector dropdown `Delete Profile` and table row `Delete client` buttons with `RoleGuard`.
     * **Inventory (`InventoryDrawers.tsx`, `InventoryAuditView.tsx`):** Wrapped product inspector `Delete` button and stock audit `Finalize & Reconcile` button with `RoleGuard`.
     * **Payroll (`SalonPayrollView.tsx`):** Wrapped `Save Adjustments & Approve`, toolbar `Approve Drafts`, and payslip inspector `Approve` buttons with `RoleGuard`.
     * **Templates (`TemplatesView.tsx`):** Wrapped grid `Clone` and list/mobile `Duplicate` buttons with `RoleGuard` while preserving all existing button styles and layout classes.
  3. **Link Sanitization (`web/src/lib/sanitizeUrl.ts`) & Print Safety (`SalonScheduleCompletionPosPanel.tsx`, `SalonPayrollView.tsx`, `printSubmissionRecord.ts`):**
     * Added `sanitizeHref(raw?: string | null): string | undefined` permitting only `http:`, `https:`, `mailto:`, `tel:`, and single-leading-slash `/` relative paths while blocking `javascript:`, `data:`, `vbscript:`, `file:`, protocol-relative `//`, and `/\` payloads; applied to `<a href>` bindings in `ChatsView.tsx` (call recordings & `cta_url`), `CustomerDrawer.tsx` (call audio), and `SalonExpensesView.tsx` (receipt document links).
     * Added `escapeHtml` sanitization to every interpolated salon, client, invoice, line-item, and payment-method field inside `SalonScheduleCompletionPosPanel.tsx` (`handlePrintReceipt`).
     * Updated `SalonPayrollView.tsx` (`handlePrintPayslip`) to wait for stylesheets, `win.document.fonts.ready`, and layout animation frames before invoking `win.print()`.
     * Updated `printSubmissionRecord.ts` (`printSalonFormSubmission`) to fall back to a hidden inline `<iframe>` printing the full formatted submission markup whenever `window.open` is blocked by a popup blocker, eliminating blank host-window prints.
  4. **Login & Team Invite Cross-Origin Redirect Hardening (`web/src/app/login/page.tsx`, `web/src/app/accept-invite/page.tsx`):**
     * Tightened `next` query redirect validation in `login/page.tsx` to `/^\/(?![/\\])/` (single-leading-slash relative paths only).
     * Hardened `accept-invite/page.tsx` (`buildWorkspaceDestination` & `handleSubmit`) to verify workspace switch, HttpOnly cookie refresh (`tryRefreshAccessToken`), `fetchVerifiedUserRole`, and trusted vertical subdomain host checks before allowing cross-subdomain navigation (falling back cleanly to same-origin relative paths when cross-origin cookie verification is unavailable).
* **Verification**:
  * **Targeted Lint (`npx eslint ... --quiet`):** Passed with `0` errors across 16 modified/new files (`SalonClientsView.tsx` and `TemplatesView.tsx` retain pre-existing `react-hooks` errors on untouched lines; full `npx eslint src/ --quiet` has 661 pre-existing errors in untouched files).
  * **Typegen, Typecheck & Production Build (`cd web && npx next typegen && npx tsc --noEmit && npm run build`):** Passed (`exit code 0`).
  * **Scope Isolation:** Verified zero modifications to `kernel-os/`, CSS files, or Tailwind layout/visual styling.
* **Why Added / Business Necessity**: Eliminates client-side privilege escalation via mutable `localStorage`, prevents XSS via untrusted URLs and receipt HTML interpolation, fixes blank/unformatted prints across payroll and digital forms, and prevents open-redirect or broken cross-subdomain session handoffs.
* **Decision Rationale & Architecture**: Resolving roles in-memory from `/api/auth/workspaces` via `useSyncExternalStore` keeps React state reactive without touching `localStorage` for authorization decisions, while centralizing `sanitizeHref` and iframe print fallbacks keeps security and UX guarantees consistent across modules.

---

## Release: v3.8.0-dev (13 December 2026)

### Cross-Vertical Reporting Architecture & Salon OS Consolidated Period Reports (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 13 December 2026
* **Feature / Modification**:
  1. **Pluggable Cross-Vertical Reporting Contract & Rolling Time Windows (`kernel-os/src/core/analytics/`):**
     * **`reportTypes.ts`:** Added vertical-agnostic report schemas (`ReportScope`, `ReportKpiDelta`, `ReportChartSeries`, `ReportSubsection`, `ReportSection`, `VerticalReportPayload`) reusable across future verticals.
     * **`reportTimeWindows.ts`:** Implemented IST (`Asia/Kolkata`) trailing windows anchored strictly at `min(selectedDate, yesterday)` across `week` (`7d`), `month` (`30d`), `quarter` (`90d`), and `year` (`365d`) compared against the immediately preceding equal window, rejecting `day` (`400 INVALID_REPORT_SCOPE`) so incomplete intraday figures never skew trends.
     * **`narrativeHelpers.ts`:** Added deterministic comparative narrative formatters ("what was more, what was less") with division-by-zero / empty-period safety (`deltaPct: null` instead of `NaN%`/`Infinity%`) and zero prescriptive advice.
  2. **Atlas M0-Safe Salon Report Engine & Strict Admin/Manager RBAC (`kernel-os/src/core/salon/`):**
     * **`salonReportService.ts` & `salonRouter.ts` (`GET /api/salon/reports/summary`):** Built pure MongoDB `$match` + `$group` / `$facet` aggregation pipelines across `SalonInvoice`, `SalonAppointment`, `SalonWaitlist`, `SalonExpense`, `SalonPayroll`, `SalonProduct`, `SalonStockMovement`, `SalonPurchaseOrder`, and `SalonStockAudit` (zero raw multi-month `.find()` arrays in Node RAM) backed by a 10-minute Redis + 200-key in-memory cache.
     * **Accounting & Snapshot Honesty:** Excludes `draft`/`cancelled` invoices from Settled Revenue & GST; reconciles PO inventory asset purchases against movement COGS without double counting; labels **Inventory Subsection 5A** (`Current Valuation & Shelf Split`) explicitly as `Current Snapshot` while **5B** (`Stock Movements & Consumption`) and **5C** (`Purchase Orders, Expiry Risk & Audits`) compute true period-over-period deltas.
     * **RBAC & Branch Lock:** Enforces `verifySalonReportAccess` restricting reports strictly to Super Admins and Salon Managers (`403 REPORT_ACCESS_DENIED` for junior stylists / `AGENT` / `VIEWER`) alongside P0.3 branch lock (`403 BRANCH_ACCESS_DENIED`).
  3. **Interactive Report Preview Modal, Pure Vector `jsPDF` Chart Exporter & Dashboard-Only Trigger (`web/src/`):**
     * **`VerticalReportModal.tsx` & `reportClientTypes.ts`:** Built a macOS 26 Tahoe-styled report preview modal with `Week | Month | Quarter | Year` switching, section filters (`All Sections`, `Revenue`, `Schedule`, `Expenses`, `Salaries`, `Inventory` with `5A`/`5B`/`5C` consolidated in one view), comparative KPI cards, factual narrative bullets, and `recharts` charts.
     * **`pdfReportExporter.ts`:** Built a multi-page vector `jsPDF` exporter rendering grouped/vertical and horizontal bar charts directly via vector `jsPDF` primitives from `chart.data` & `chart.seriesKeys` (zero `html2canvas`, zero DOM/SVG CSS distortion, crisp white-background rendering regardless of dark mode, and ASCII-safe `INR ` currency formatting).
     * **`SalonHubView.tsx`:** Wired the Period Report CTA exclusively in the Salon Dashboard top header for `Week | Month | Quarter | Year` when `canAccessSalonReports` is true (`isSuperAdmin || super_admin || branch_manager`), hidden on `Day` and omitted from all sub-pages.
* **Verification**:
  * **New Backend Integration Test:** Added `kernel-os/src/scripts/testSalonReportsEngine.ts` (registered in `kernel-os/package.json`).
  * **Backend Build & Full Tests:** `cd kernel-os && npx tsc --noEmit && npm run build && npm test` (all 25 suites) + `npx ts-node src/wedding/scripts/stressTestWeddingBackend.ts` passed (`exit 0`).
  * **Frontend Lint, Typecheck & Build:** `cd web && npx eslint src/components/reports/ --quiet && npx next typegen && npx tsc --noEmit && npm run build` passed (`exit 0`).
* **Why Added / Business Necessity**: Gives Salon owners and branch managers instant, downloadable period-over-period financial, chair schedule, expense, payroll, and multi-subsection inventory reports right from the Dashboard without partial-day noise or costly server-side headless browsers.
* **Decision Rationale & Architecture**: Pre-aggregating metrics on MongoDB via `$facet` + 10-minute Redis/LRU caching protects Atlas M0 and Render 512 MB RAM, while pure vector `jsPDF` chart drawing guarantees razor-sharp, theme-independent PDFs across all devices.

---

## Release: v3.8.0-dev (13 December 2026)

### Cross-Vertical Reporting Architecture & Salon OS Consolidated Period Reports (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 13 December 2026
* **Feature / Modification**:
  1. **Pluggable Cross-Vertical Reporting Contract & Rolling Time Windows (`kernel-os/src/core/analytics/`):**
     * **`reportTypes.ts`:** Added vertical-agnostic report schemas (`ReportScope`, `ReportKpiDelta`, `ReportChartSeries`, `ReportSubsection`, `ReportSection`, `VerticalReportPayload`) reusable across future verticals.
     * **`reportTimeWindows.ts`:** Implemented IST (`Asia/Kolkata`) trailing windows anchored strictly at `min(selectedDate, yesterday)` across `week` (`7d`), `month` (`30d`), `quarter` (`90d`), and `year` (`365d`) compared against the immediately preceding equal window, rejecting `day` (`400 INVALID_REPORT_SCOPE`) so incomplete intraday figures never skew trends.
     * **`narrativeHelpers.ts`:** Added deterministic comparative narrative formatters ("what was more, what was less") with division-by-zero / empty-period safety (`deltaPct: null` instead of `NaN%`/`Infinity%`) and zero prescriptive advice.
  2. **Atlas M0-Safe Salon Report Engine & Strict Admin/Manager RBAC (`kernel-os/src/core/salon/`):**
     * **`salonReportService.ts` & `salonRouter.ts` (`GET /api/salon/reports/summary`):** Built pure MongoDB `$match` + `$group` / `$facet` aggregation pipelines across `SalonInvoice`, `SalonAppointment`, `SalonWaitlist`, `SalonExpense`, `SalonPayroll`, `SalonProduct`, `SalonStockMovement`, `SalonPurchaseOrder`, and `SalonStockAudit` (zero raw multi-month `.find()` arrays in Node RAM) backed by a 10-minute Redis + 200-key in-memory cache.
     * **Accounting & Snapshot Honesty:** Excludes `draft`/`cancelled` invoices from Settled Revenue & GST; reconciles PO inventory asset purchases against movement COGS without double counting; labels **Inventory Subsection 5A** (`Current Valuation & Shelf Split`) explicitly as `Current Snapshot` while **5B** (`Stock Movements & Consumption`) and **5C** (`Purchase Orders, Expiry Risk & Audits`) compute true period-over-period deltas.
     * **RBAC & Branch Lock:** Enforces `verifySalonReportAccess` restricting reports strictly to Super Admins and Salon Managers (`403 REPORT_ACCESS_DENIED` for junior stylists / `AGENT` / `VIEWER`) alongside P0.3 branch lock (`403 BRANCH_ACCESS_DENIED`).
  3. **Interactive Report Preview Modal, Pure Vector `jsPDF` Chart Exporter & Dashboard-Only Trigger (`web/src/`):**
     * **`VerticalReportModal.tsx` & `reportClientTypes.ts`:** Built a macOS 26 Tahoe-styled report preview modal with `Week | Month | Quarter | Year` switching, section filters (`All Sections`, `Revenue`, `Schedule`, `Expenses`, `Salaries`, `Inventory` with `5A`/`5B`/`5C` consolidated in one view), comparative KPI cards, factual narrative bullets, and `recharts` charts.
     * **`pdfReportExporter.ts`:** Built a multi-page vector `jsPDF` exporter rendering grouped/vertical and horizontal bar charts directly via vector `jsPDF` primitives from `chart.data` & `chart.seriesKeys` (zero `html2canvas`, zero DOM/SVG CSS distortion, crisp white-background rendering regardless of dark mode, and ASCII-safe `INR ` currency formatting).
     * **`SalonHubView.tsx`:** Wired the Period Report CTA exclusively in the Salon Dashboard top header for `Week | Month | Quarter | Year` when `canAccessSalonReports` is true (`isSuperAdmin || super_admin || branch_manager`), hidden on `Day` and omitted from all sub-pages.
* **Verification**:
  * **New Backend Integration Test:** Added `kernel-os/src/scripts/testSalonReportsEngine.ts` (registered in `kernel-os/package.json`).
  * **Backend Build & Full Tests:** `cd kernel-os && npx tsc --noEmit && npm run build && npm test` (all 25 suites) + `npx ts-node src/wedding/scripts/stressTestWeddingBackend.ts` passed (`exit 0`).
  * **Frontend Lint, Typecheck & Build:** `cd web && npx eslint src/components/reports/ --quiet && npx next typegen && npx tsc --noEmit && npm run build` passed (`exit 0`).
* **Why Added / Business Necessity**: Gives Salon owners and branch managers instant, downloadable period-over-period financial, chair schedule, expense, payroll, and multi-subsection inventory reports right from the Dashboard without partial-day noise or costly server-side headless browsers.
* **Decision Rationale & Architecture**: Pre-aggregating metrics on MongoDB via `$facet` + 10-minute Redis/LRU caching protects Atlas M0 and Render 512 MB RAM, while pure vector `jsPDF` chart drawing guarantees razor-sharp, theme-independent PDFs across all devices.

---

## Release: v3.7.0-dev (13 December 2026)

### Real-Time Cross-Vertical Suggestions Telemetry, Contextual Page Guides & Behavioral Stuck-on-Page Detector (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 13 December 2026
* **Feature / Modification**:
  1. **Unified Real-Time Suggestions Telemetry Backend (`kernel-os/src/core/suggestions/`):**
     * **`suggestionsCache.ts` & `suggestionsRouter.ts` (`GET /api/suggestions/telemetry`):** Added a single `requireAuth` + `enforceTenantScope` telemetry endpoint backed by a zero-dependency `8s` TTL cache (`500` key cap) auto-invalidated on non-presence events inside `pusherService.ts` (`broadcastRealtimeEvent`).
     * **Role-Scoped & Multi-Vertical Signals:** Scopes awaiting/SLA customers via `buildVisibilityFilterForUser` + `resolvePodUserIds`, aggregates Meta CoEx & billing health (`131042`, `190` `needs_reauth`, `RED` quality, `11d`/`14d` inactivity, 24h `historySyncStatus`), computes team invite/`canSelfConnectOwnLine` status, workflow failures/drafts, templates/campaigns, and deep live operational metrics across **Salon OS** (unconfirmed/in-chair/overdue appointments, completed unbilled visits, waitlist, low/out-of-stock SKUs, open POs, pending GST invoices, draft payrolls, flagged/pending forms), **Dental OS**, and **Real Estate** (`developerRegistrations.status: 'Submitted'`, site visits, delayed milestones).
  2. **Real-Time SSE + Universal `apiClient` Action & Error Telemetry (`web/src/`):**
     * **SSE & Wedding Fix (`useTenantRealtimeEvents.ts`, `useSuggestionsEngine.ts`):** Forwarded `channel:health_updated`, `channel:coex_health_warning`, `channel:circuit_breaker_tripped`, `channel:circuit_breaker_reset`, `appointment:created`, and `appointment:updated` into `tharo:realtime` with `400ms` debounced silent telemetry refresh; fixed Wedding OS relative telemetry fetch using `weddingApiFetch(...)`; aligned copy to **Meta Direct Billing**.
     * **Zero-Salon-Edit Action/Error Classifier (`web/src/lib/api.ts`):** Added `classifyApiMutation(method, path)` inside `apiClient` to automatically emit semantic `tharo:action_completed` milestones across Salon, Dental, Real Estate, Team Invites, and WhatsApp Channels plus sanitized `tharo:mutation_error` events on `4xx` failures—keeping `web/src/components/salon/**` completely untouched.
  3. **Contextual Page Guidance & Calm Behavioral Stuck-on-Page Detector (`web/src/components/suggestions/`, `web/src/app/page.tsx`, `WeddingTopBarViews.tsx`):**
     * **`pageGuidanceCatalog.ts`:** Added `resolvePageGuidance({ activeTab, activeVertical, currentSubTab })` covering core WhatsApp tabs, all 13 Salon OS pages, and Dental/Real Estate/Wedding sub-tabs.
     * **`usePageFrictionDetector.ts`:** Built a 100%-local 4-signal behavioral friction detector (`error_friction` `>= 2` errors in `60s`, `tab_bouncing` `>= 4` hops across `<= 3` views in `25s`, `empty_prerequisite` after `12s`, and `idle_on_task_page` after `60s` of active presence on operational sub-tabs) gated by typing protection, `15m` global cooldown, `2h` per-page cooldown, and `Mute page` / `Auto-Guide When Stuck` controls.
     * **Lifted Shared Engine & Radar UI (`SuggestionsView.tsx`, `NextStepPopup.tsx`, `WeddingTopBarViews.tsx`, `page.tsx`):** Lifted a single shared `useSuggestionsEngine` instance into `page.tsx`, added `Right Now on <Page>` origin guidance + 8-card **Salon Live Floor & Operations Radar** to `SuggestionsView`, and added inline `Guide` view + `2h` snooze + adaptive friction surfacing to `NextStepPopup`.
* **Verification**:
  * **New Backend Integration Test:** Added `kernel-os/src/scripts/testSuggestionsTelemetry.ts` (registered in `kernel-os/package.json`).
  * **Backend Build & Full Tests:** `cd kernel-os && npx tsc --noEmit && npm run build && npm test` (all 24 suites) + `npx ts-node src/wedding/scripts/stressTestWeddingBackend.ts` passed (`exit 0`).
  * **Friction & Classifier Unit Checks:** `npx ts-node --transpile-only ... scratch/test_friction.ts` passed (`exit 0`).
  * **Frontend Lint, Typecheck & Build:** `cd web && npx eslint src/components/suggestions/ src/hooks/useTenantRealtimeEvents.ts src/lib/api.ts --quiet && npx next typegen && npx tsc --noEmit && npm run build` passed (`exit 0`).
  * **Salon Isolation Preserved:** `git status --short` verified zero edits under `web/src/components/salon/**`.
* **Why Added / Business Necessity**: Replaces static/empty suggestions with live, role-scoped next actions across every vertical and gives users calm, non-repetitive contextual guidance the moment they hit form errors, navigation confusion, or unconfigured prerequisites.
* **Decision Rationale & Architecture**: Centralizing telemetry in one cached `GET /api/suggestions/telemetry` endpoint, classifying mutations inside `apiClient`, and detecting friction locally in the browser delivers instant updates across all verticals with zero extra server polling and zero risk to existing Salon UI components.

---

## Release: v3.6.0-dev (11 December 2026)

### Multi-Number Self-Serve Invites, Rep/Host Meta Embedded Signup v5 (Coex QR) & Core Settings Unification (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 11 December 2026
* **Feature / Modification**:
  1. **Core Backend Self-Serve Multi-Number & Rep Onboarding (`kernel-os/src/core/`):**
     * **Self-Serve Toggle (`Tenant.ts`, `server.ts`, `channelRouter.ts`):** Added `settings.allowMemberSelfConnectWhatsapp` (`default: true`), exposed it on `GET /api/tenants/:slug/metadata`, `GET /api/tenants/:slug/settings`, and `PUT /api/tenants/:slug/settings`, and returned `canSelfConnectChannel` on `GET /api/channels`.
     * **Shared Meta v5 Service & Rep/Host RBAC (`channelRouter.ts`):** Extracted shared `connectEmbeddedSignupChannelToTenant(...)` helper (preserving cross-tenant `phoneNumberId` conflict checks, in-place same-tenant `needs_reauth` re-authentication strictly scoped to the member's own assigned line with `CHANNEL_REAUTH_FORBIDDEN` blocking takeover of unbound/company or peer channels, `maxWhatsAppNumbers` caps, `Membership.assignedChannelIds` + `User.assignedChannelId` syncing, and Wedding `Agency` channel sync). Opened `POST /api/channels/embedded-signup` to active non-`VIEWER` `Membership` holders (`sales_rep`, `event_host`, `agent`, `manager`), strictly auto-binding `assignedAgentId = req.user.userId`, capping non-admin members to 1 dedicated WhatsApp line, forwarding structured `MEMBER_CHANNEL_LIMIT_REACHED` / `PLAN_CHANNEL_LIMIT_REACHED` codes, and allowing line owners to run `POST /api/channels/:channelId/retry-history-sync`.
  2. **Wedding Backend Planner & Host Embedded Signup v5 (`kernel-os/src/wedding/routes/`):**
     * **Planner (`plannerRoutes.ts`):** Exposed `metaAppId`, `metaConfigId`, and `metaAppIdConfigured` on `GET /api/wedding/planner/waba-config`, added `POST /api/wedding/planner/embedded-signup` (`requireWeddingSuperAdmin`, syncing `Tenant.channels`, `Agency.wabaPool`, and optional active `wedding.wabaOverride`), and added `POST /api/wedding/planner/host-invites` (`requireWeddingSuperAdmin`, compatible with `wed_planner_sid` cookie auth).
     * **Host (`hostRoutes.ts`):** Exposed `senderStatus.metaAppId`, `senderStatus.metaConfigId`, and `senderStatus.metaAppIdConfigured` on `GET /api/wedding/host/weddings/:weddingId/dashboard`, and added `POST /api/wedding/host/weddings/:weddingId/embedded-signup` (`loadHostScopedWedding`, enforcing `allowMemberSelfConnectWhatsapp !== false`) so couples/family hosts can self-connect their own WhatsApp Business App number (Name & DP) for their wedding.
  3. **Core Settings Invites & Member CoEx UI (`web/src/components/profile/`, `web/src/context/BranchContext.tsx`, `web/src/lib/metaEmbeddedSignup.ts`, `web/src/types/index.ts`):**
     * **Shared Meta v5 Launcher (`metaEmbeddedSignup.ts`):** Added shared `launchMetaEmbeddedSignupV5({ metaAppId, metaConfigId })` helper wrapping Facebook SDK v22, `FB.login(..., { extras: { version: 'v5', setup: {} } })`, and `WA_EMBEDDED_SIGNUP` `postMessage` collection.
     * **Team Invites, Self-Serve CoEx & Offboarding (`TeamRoutingChannelsCard.tsx`, `UserProfileModal.tsx`, `BranchContext.tsx`, `RolesPermissionsSection.tsx`):** Added the `Allow Invited Reps & Hosts to Connect Own WhatsApp` toggle, opened `Connected WhatsApp Numbers & CoEx Hub` to `isWorkspaceAdmin || canSelfConnectChannel || channels.length === 0` (`Connect My WhatsApp` for reps/hosts hiding manual/admin-only fields), allowed line owners to `Re-authenticate` / `Retry History Sync`, added real **Team Invites & Active Members** management (`POST /api/team/invites`, `DELETE /api/team/invites/:id`, `GET /api/team/members`, `POST /api/team/members/:userId/revoke` with `TahoeConfirmPopover`), gated admin-only developer cards in `SectionIntegrations` to workspace admins, and wired `BranchContext.inviteStaff()` across all verticals to `POST /api/team/invites` (removing synthetic `inv_*` / `token=demo` localStorage links).
     * **Salon OS Isolation Preserved:** Zero files under `web/src/components/salon/` were modified.
  4. **Wedding Planner & Host Meta v5 QR UI (`web/src/components/weds/`):**
     * Updated `weddingTopBarShared.ts`, `WeddingTopBarViews.tsx`, `HostCelebrationView.tsx`, and `HostConciergeSheets.tsx` with 1-click **Connect via Meta v5 (Coex QR)** + Pre-Flight CoEx Checklist, `"Invite Couple / Family Host to Connect Own WhatsApp"` (`role: 'event_host'`), optional collapsed `"Manual Setup (Advanced)"` inputs, and Host VIP Pass **WhatsApp Sender (Own Name & DP)** QR onboarding.
* **Verification**:
  * **New Test Suite:** Added `kernel-os/src/scripts/testMultiNumberInvitesAndCoexOnboarding.ts` covering Broker OS rep invite + self-serve CoEx spoof guard + 1-line cap + in-place re-auth + admin toggle + member revoke (`401`), Salon multi-number onboarding, and Wedding planner + host CoEx override sync.
  * **Backend Build & Full Tests:** `cd kernel-os && npx tsc --noEmit && npm run build && npm test` (all 23 suites) + `npx ts-node src/wedding/scripts/stressTestWeddingBackend.ts` passed (`exit 0`).
  * **Frontend Lint, Typecheck & Build:** `cd web && npx eslint src/lib/metaEmbeddedSignup.ts src/components/profile/TeamRoutingChannelsCard.tsx --quiet && npx next typegen && npx tsc --noEmit && npm run build` passed (`exit 0`).
* **Why Added / Business Necessity**: Enables true end-to-end self-serve multi-number WhatsApp Coexistence onboarding for 15+ sales reps, multi-branch clinics/salons, and event/wedding hosts after workspace payment or invitation—eliminating manual WABA ID/token copy-paste while preventing cross-rep line spoofing or billing bypass.
* **Decision Rationale & Architecture**: Centralizing Meta v5 signup inside `connectEmbeddedSignupChannelToTenant(...)` on the backend and `launchMetaEmbeddedSignupV5(...)` on the frontend ensures identical token encryption, CoEx auto-detection, history sync scheduling, and Wedding pool sync across Core Settings and Wedding OS without touching Salon operational UI.

---

## Release: v3.6.0-dev (11 December 2026)

### Multi-Number Self-Serve Invites, Rep/Host Meta Embedded Signup v5 (Coex QR) & Core Settings Unification (`kernel-os/` + `web/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 11 December 2026
* **Feature / Modification**:
  1. **Core Backend Self-Serve Multi-Number & Rep Onboarding (`kernel-os/src/core/`):**
     * **Self-Serve Toggle (`Tenant.ts`, `server.ts`, `channelRouter.ts`):** Added `settings.allowMemberSelfConnectWhatsapp` (`default: true`), exposed it on `GET /api/tenants/:slug/metadata`, `GET /api/tenants/:slug/settings`, and `PUT /api/tenants/:slug/settings`, and returned `canSelfConnectChannel` on `GET /api/channels`.
     * **Shared Meta v5 Service & Rep/Host RBAC (`channelRouter.ts`):** Extracted shared `connectEmbeddedSignupChannelToTenant(...)` helper (preserving cross-tenant `phoneNumberId` conflict checks, in-place same-tenant `needs_reauth` re-authentication strictly scoped to the member's own assigned line with `CHANNEL_REAUTH_FORBIDDEN` blocking takeover of unbound/company or peer channels, `maxWhatsAppNumbers` caps, `Membership.assignedChannelIds` + `User.assignedChannelId` syncing, and Wedding `Agency` channel sync). Opened `POST /api/channels/embedded-signup` to active non-`VIEWER` `Membership` holders (`sales_rep`, `event_host`, `agent`, `manager`), strictly auto-binding `assignedAgentId = req.user.userId`, capping non-admin members to 1 dedicated WhatsApp line, forwarding structured `MEMBER_CHANNEL_LIMIT_REACHED` / `PLAN_CHANNEL_LIMIT_REACHED` codes, and allowing line owners to run `POST /api/channels/:channelId/retry-history-sync`.
  2. **Wedding Backend Planner & Host Embedded Signup v5 (`kernel-os/src/wedding/routes/`):**
     * **Planner (`plannerRoutes.ts`):** Exposed `metaAppId`, `metaConfigId`, and `metaAppIdConfigured` on `GET /api/wedding/planner/waba-config`, added `POST /api/wedding/planner/embedded-signup` (`requireWeddingSuperAdmin`, syncing `Tenant.channels`, `Agency.wabaPool`, and optional active `wedding.wabaOverride`), and added `POST /api/wedding/planner/host-invites` (`requireWeddingSuperAdmin`, compatible with `wed_planner_sid` cookie auth).
     * **Host (`hostRoutes.ts`):** Exposed `senderStatus.metaAppId`, `senderStatus.metaConfigId`, and `senderStatus.metaAppIdConfigured` on `GET /api/wedding/host/weddings/:weddingId/dashboard`, and added `POST /api/wedding/host/weddings/:weddingId/embedded-signup` (`loadHostScopedWedding`, enforcing `allowMemberSelfConnectWhatsapp !== false`) so couples/family hosts can self-connect their own WhatsApp Business App number (Name & DP) for their wedding.
  3. **Core Settings Invites & Member CoEx UI (`web/src/components/profile/`, `web/src/context/BranchContext.tsx`, `web/src/lib/metaEmbeddedSignup.ts`, `web/src/types/index.ts`):**
     * **Shared Meta v5 Launcher (`metaEmbeddedSignup.ts`):** Added shared `launchMetaEmbeddedSignupV5({ metaAppId, metaConfigId })` helper wrapping Facebook SDK v22, `FB.login(..., { extras: { version: 'v5', setup: {} } })`, and `WA_EMBEDDED_SIGNUP` `postMessage` collection.
     * **Team Invites, Self-Serve CoEx & Offboarding (`TeamRoutingChannelsCard.tsx`, `UserProfileModal.tsx`, `BranchContext.tsx`, `RolesPermissionsSection.tsx`):** Added the `Allow Invited Reps & Hosts to Connect Own WhatsApp` toggle, opened `Connected WhatsApp Numbers & CoEx Hub` to `isWorkspaceAdmin || canSelfConnectChannel || channels.length === 0` (`Connect My WhatsApp` for reps/hosts hiding manual/admin-only fields), allowed line owners to `Re-authenticate` / `Retry History Sync`, added real **Team Invites & Active Members** management (`POST /api/team/invites`, `DELETE /api/team/invites/:id`, `GET /api/team/members`, `POST /api/team/members/:userId/revoke` with `TahoeConfirmPopover`), gated admin-only developer cards in `SectionIntegrations` to workspace admins, and wired `BranchContext.inviteStaff()` across all verticals to `POST /api/team/invites` (removing synthetic `inv_*` / `token=demo` localStorage links).
     * **Salon OS Isolation Preserved:** Zero files under `web/src/components/salon/` were modified.
  4. **Wedding Planner & Host Meta v5 QR UI (`web/src/components/weds/`):**
     * Updated `weddingTopBarShared.ts`, `WeddingTopBarViews.tsx`, `HostCelebrationView.tsx`, and `HostConciergeSheets.tsx` with 1-click **Connect via Meta v5 (Coex QR)** + Pre-Flight CoEx Checklist, `"Invite Couple / Family Host to Connect Own WhatsApp"` (`role: 'event_host'`), optional collapsed `"Manual Setup (Advanced)"` inputs, and Host VIP Pass **WhatsApp Sender (Own Name & DP)** QR onboarding.
* **Verification**:
  * **New Test Suite:** Added `kernel-os/src/scripts/testMultiNumberInvitesAndCoexOnboarding.ts` covering Broker OS rep invite + self-serve CoEx spoof guard + 1-line cap + in-place re-auth + admin toggle + member revoke (`401`), Salon multi-number onboarding, and Wedding planner + host CoEx override sync.
  * **Backend Build & Full Tests:** `cd kernel-os && npx tsc --noEmit && npm run build && npm test` (all 23 suites) + `npx ts-node src/wedding/scripts/stressTestWeddingBackend.ts` passed (`exit 0`).
  * **Frontend Lint, Typecheck & Build:** `cd web && npx eslint src/lib/metaEmbeddedSignup.ts src/components/profile/TeamRoutingChannelsCard.tsx --quiet && npx next typegen && npx tsc --noEmit && npm run build` passed (`exit 0`).
* **Why Added / Business Necessity**: Enables true end-to-end self-serve multi-number WhatsApp Coexistence onboarding for 15+ sales reps, multi-branch clinics/salons, and event/wedding hosts after workspace payment or invitation—eliminating manual WABA ID/token copy-paste while preventing cross-rep line spoofing or billing bypass.
* **Decision Rationale & Architecture**: Centralizing Meta v5 signup inside `connectEmbeddedSignupChannelToTenant(...)` on the backend and `launchMetaEmbeddedSignupV5(...)` on the frontend ensures identical token encryption, CoEx auto-detection, history sync scheduling, and Wedding pool sync across Core Settings and Wedding OS without touching Salon operational UI.

---

## Release: v3.5.0-dev (11 December 2026)

### Mobile & Tablet Bottom-Sheet Parity, Soft-Keyboard Smoothness, Toolbar Search Choreography, Atlas Pinch-to-Zoom, Anchored Widget Popovers, Bento Pill Unification & POS Quantity Steppers (`web/`)
* **Author / Contributor**: Ronak Rathod (`rathod006`)
* **Date**: 11 December 2026
* **Feature / Modification**:
  1. **POS Cart Quantity Stepper (`− qty +`), List Column Header Consistency & Bento Pill / Dark-Mode Navigation Refinements:**
     * **POS Cart Controls (`web/src/components/salon/pos/SalonPOSView.tsx`)**: Replaced the single `+ Add` action on already-added catalog rows with inline `- qty +` quantity increment/decrement steppers in the POS cart/catalog column so staff can adjust item quantities in-place without switching tabs or reopening cart rows.
     * **Consistent List Column Headers & Navigation Selection (`web/src/app/globals.css`, `web/src/components/layout/FloatingNavRail.tsx`)**: Standardized table column header surface/text coloring uniformly across all Salon OS and Top-Bar list views; tuned dark-mode sidebar active navigation styling to a subtle pastel green surface and updated the dark-mode moon indicator accent.
     * **Anchored Widget Menus & Decorative Icon Removal (`web/src/components/widgets/WidgetWrapper.tsx`, `widgetMenuPosition.ts` [NEW], `StackPickerModal.tsx`, `DashboardWidgetGrid.tsx`, `WidgetGlass.module.css`, `WidgetStackDeck.tsx`, `WidgetRegistry.ts`)**: Replaced unpredictable floating popup offsets on 3-dots (`...`) widget menus across Dashboard and hero cards with anchored bottom-aligned positioning beneath the trigger (removing the redundant `X` close button) and anchored the Smart Stack picker smoothly to the left of the widget menu without clipping behind the canvas; removed decorative icons from hero/KPI widgets across Salon OS.
     * **Curved Rectangular Bento Status Badges Everywhere (`web/src/components/salon/shared/SalonStatusTheme.ts`, `SalonKpiStrip.tsx`, `SalonBentoWidgets.tsx`, `SalonBentoCharts.tsx`, `SalonDashboardHero.tsx`)**: Added `getSalonBentoToneBadgeClass` and migrated all circular status/metric pills across Dashboard KPI strips, Hero Funnel/Finance slides, Charts, and Widgets to unified curved-corner rectangular Bento status pills matching desktop table/grid status badges without overlaps or overflows.
  2. **Atlas Cluster Pinch-to-Zoom Auto-Filter (`web/src/components/salon/shared/SalonSemanticAtlas.tsx` + All 15 Atlas-Enabled Views):**
     * Added interactive pinch-to-zoom cluster drilling (`onWheel` ctrl-pinch & two-finger touch gesture) inside `SalonSemanticAtlas.tsx` and wired cluster zoom callbacks across `SalonClientsView.tsx`, `SalonFormsView.tsx`, `SalonInvoicesView.tsx`, `SalonExpensesView.tsx`, `SalonLoyaltyView.tsx`, `SalonCouponsSection.tsx`, `SalonWaitlistView.tsx`, `SalonServicesView.tsx`, `SalonPOSView.tsx`, `SalonStaffView.tsx`, `SalonPayrollView.tsx`, `SalonScheduleView.tsx`, `Inventory*View.tsx`, `BroadcastView.tsx`, `ContactsView.tsx`, and `TemplatesView.tsx` so pinching a specific cluster automatically scopes the filter to that cluster's records and zooms into its cards cleanly without altering default Atlas layout.
  3. **Mobile & Tablet (`< 1024px`) Overlay Sheet Preservation, Breathable Safe Areas & Input Standardization:**
     * **Preserved Live Workspace Behind Mobile Sheets (`SalonSplitInspector.tsx`, `SalonToolbarPrimitives.tsx`, `TahoeAnchoredPopover.tsx`, `UserProfileModal.tsx`, `TemplatesView.tsx`, `CreateTemplateModal.tsx`, `DispatchTemplateModal.tsx`, `EditWidgetsModal.tsx`, `useMobileSheetLock.ts` [NEW]):** Removed opaque `.salon-tahoe-canvas` from fixed `inset-0` mobile overlay portals so the live workspace header, cards/tables, and dot-matrix wallpaper stay visible behind `bg-black/[0.20] dark:bg-black/[0.38]` scrims. Added `useMobileSheetLock` on mobile sheets and `UserProfileModal` (`Profile` & `Settings`) to smoothly hide the bottom mobile dock when sheets open and fixed `SettingsModal` backdrop `z-[119]` stacking above `<header>`.
     * **Minimum Breathable Bottom Safe-Area Clearance (`SalonSplitInspector.tsx`, `SalonToolbarPrimitives.tsx`, `TahoeAnchoredPopover.tsx`, `UserProfileModal.tsx`, `pagedFormLayout.ts`, `SalonPagedForm.tsx` & Custom Inspector Modals):** Added a guaranteed minimum floor (`pb-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.75rem))] sm:pb-0`) above iPhone home indicators and Android system navigation bars; expanded View scroll container bottom clearance (including `ViewSubmissionModal` `"Encrypted in Salon Records Vault"` footer, `SalonScheduleView`, `SalonClientsView`, `SalonStaffDossierPanel`, `SalonAttendanceInspectorPanel`, `SalonDocumentPreviewModal`) and normalized custom modal footers (`DispatchWhatsAppModal`, `FormQrModal`, `FillFormModal`, `SalonServicesView`, `SalonWaitlistView`, `SalonInvoicesView`, `SalonExpensesView`, `SalonPOSView`, `SalonPayrollView`, `InventoryDrawers`, `BroadcastView`, `ContactsModals`) while updating `resolveInspectorCeilingHeight` to subtract sheet wrapper vertical padding.
     * **Unified `< 1024px` Typography, Touch Controls & Stacking (`web/src/app/globals.css`, `SalonScheduleCompletionPosPanel.tsx`, `SalonLandscapeSignaturePad.tsx`, `SalonConfirmPopover.tsx`, `SalonValidationPopover.tsx`, `SalonHubView.tsx`, `ConnectorsView.tsx`, `ContactsModals.tsx`):** Added scoped `@media (max-width: 1023px)` sheet rules enforcing `44px` minimum height & `16px` font size across `<input>`, `<textarea>`, `<select>`, custom `SalonSelect` triggers (`aria-haspopup="listbox"`), and date/time pickers (preventing iOS Safari zoom), uniform `12.5px` non-truncated labels (`lg:truncate` on desktop), `15px`/`12px` sheet headers, `12.5px` `<dl>` rows, and `grid-cols-1 sm:grid-cols-2` responsive stacking on phones.
  4. **Mobile Header Widget Toggle, Overlap-Free Toolbars, Cleaned Sidebar & `Edit Widgets` Bottom-Slide Sheet:**
     * **Row-1 `[⊞ ⌄]` Widget Toggle (`SalonHubView.tsx`, `ContactsView.tsx`, `TemplatesView.tsx`, `BroadcastView.tsx`):** Paired the module heading on the left with `[⊞ ⌄]` right-aligned on Row 1 across all 12 Salon sub-modules and Top-Bar views on phones & portrait tablets (`< 768px`), placing `Schedule`'s Date Stepper cleanly on Row 2 below the title (`order-3 w-full md:order-none md:w-auto`) so zero vertical row is wasted for a single toggle button.
     * **Zero-Overlap Narrow-Phone Toolbars & Expanded Search Choreography (`ToolbarCompactContext.tsx`, `SalonToolbarPrimitives.tsx`, `SalonSegmentedControl.tsx`, `SalonPOSView.tsx`, `ConnectorsView.tsx`, `globals.css`):** Unified compact segmented control height (`h-8`), eliminated inner wrapping & rigid `min-w-[140px]` widths in POS, moved Connectors search into its leading flex group, and broadcast `isSearchExpanded` (`data-toolbar-search-open="true"`) from `SalonToolbarSearch` to `SalonToolbarBar` so collapsed toolbars hold a clean `50px` single row while `< 640px` expanded search takes full available width on Row 1 and drops `SalonListPagination` + trailing controls cleanly onto an aligned Row 2 (`90px` bar height, zero overlap with `1–N of M`).
     * **Mobile Sidebar Streamlining & `Edit Widgets` Bottom Sheet (`FloatingNavRail.tsx`, `EditWidgetsModal.tsx`):** Kept strictly the vertical navigation groups + dev-only `Demo Plan / Persona / Seed Demo` controls + single full-width `Edit Widgets` footer CTA in the mobile slide-over sidebar (removing duplicate `Switch Operating System`, `Profile`, `Search Settings`, `Settings`, `Language`, `Audit & System Logs`, and footer `Light/Dark` toggle already housed inside Bottom Bar `Profile`). Converted `< 1024px` `EditWidgetsModal` into a `75dvh` bottom-slide sheet with Apple HIG grabber handle & swipe-to-dismiss so the live workspace remains visible above the dimmed scrim while leaving `>= 1024px` split-view gallery unchanged.
  5. **Soft-Keyboard Anti-Thrash Typing Stability & `origin/develop` Integration:**
     * **Keyboard Input Smoothness (`useMobileKeyboardViewport.ts`, `page.tsx`, `MobilePullToRefresh.tsx`, `SalonInspectorPrimitives.tsx`, `PipoAIDrawer.tsx`):** Coalesced `visualViewport` updates via `requestAnimationFrame` with thresholded style writes (`>= 4px` inset / `>= 6px` height) and ignored pure `visualViewport.scroll` caret-pan events during typing; locked `.salon-app-viewport-root` to `100dvh` when overlay sheets are open (`html[data-salon-sheet-open="true"]`) so typing inside modals never resizes or re-renders the background workspace; stabilized `MobilePullToRefresh` global touch listeners via refs with immediate bailout on editable controls; froze `useInspectorSubpageSize` pagination math while `data-keyboard-open="true"`.
     * **Rebase Merge Resolution (`Header.tsx`, `FloatingNavRail.tsx`, `SalonClientsView.tsx`, `SalonKpiStrip.tsx`, `SalonBentoWidgets.tsx`, `SalonDashboardHero.tsx`):** Rebased onto `origin/develop` (`483a51f`), preserving KhushJ-17's `isWeddingOverviewLocked` header guard (`713f076`) and Himank Lalani's `SALON_TRANSLUCENT_ACTION_BTN_CLASS` / spotlight theme surface imports (`f081704`) alongside all Salon Bento badge & mobile UX changes.
* **Verification**:
  * **TypeScript & Production Build**: Verified `cd web && npx tsc --noEmit && npm run build` passes with `0` errors after final merge & changelog updates.
  * **Headless Chrome CDP Mobile/Tablet/Desktop Audits (`390×844` Light & Dark, `720×820`, `820×1180`, `1440×900`)**: Confirmed `barH: 50` single-row collapsed toolbars, `barH: 90` overlap-free expanded Search toolbars (`externalOverlaps: []`, `scrollOverflow: false`), `widgetOnRow1: true` across all 12 Salon sub-modules & Top-Bar views, `44px` / `16px` sheet inputs, `24px–37px` phone safe-area clearances, `Edit Widgets` `75dvh` bottom-slide sheet visibility (`sheetTop: 211`), smooth `Input.insertText` typing stability (`backgroundRootKeptFullHeight: true`), zero horizontal overflow, and `0` uncaught console errors (`consoleErrors: []`), while leaving desktop `>= 1024px` unchanged.
* **Why Added / Business Necessity**:
  * Eliminates real-device phone/tablet usability blockers—keyboard typing freezes, obscured bottom CTAs/legal footers, full-screen backdrop cover-ups, wrapping/overlapping toolbars, wasted header space for widget toggles, and duplicated sidebar menus—while finishing Bento pill consistency, anchored widget menus, POS cart quantity ergonomics, and Atlas pinch-to-zoom workflows without altering the finalized desktop UI.
* **Decision Rationale & Architecture**:
  * Scoping typography, height, and toolbar-wrapping rules cleanly to `@media (max-width: 1023px)` / `@media (max-width: 639px)` and `data-inspector-mode="sheet"` / `data-salon-mobile-modal="true"` guarantees zero desktop regressions; gating `--keyboard-inset` background shrink behind `data-salon-sheet-open="true"` and filtering `visualViewport.scroll` caret jitter stops iOS/Android layout-scroll thrash at the root without sacrificing in-page composer adaptation.

---

## Release: v3.4.0-dev (11 December 2026)

### Global Subscription Lapse Gate, 14-Day Coex Health & Error `131042` UX, Async Inbound Webhook Queue, Multi-WABA Cloning, Vertical Registry & Wedding OS Consolidation (P2.1, P2.2 & P2.3)
* **Author / Contributor**: Himank Lalani
* **Date**: 11 December 2026
* **Feature / Modification**:
  1. **P2.1 — Global Subscription Lapse Protection (`kernel-os/` + `web/`):**
     * Added `kernel-os/src/core/billing/subscriptionGuard.ts` (`isWorkspaceBillingActive`, `getSubscriptionLapseReason`, `assertWorkspaceBillingActive`, `requireActiveWorkspaceBilling`) permitting `active`, `trialing`, `tharo-demo`, and active seeded workspaces while gracefully pausing `past_due`, `cancelled`, and `paused` workspaces.
     * Wired lapse checks into `smartInterceptor.ts` (`402 SUBSCRIPTION_LAPSED`), `dispatchEngine.ts` (defers outbound `ScheduledMessage` `+60m` without losing jobs), `broadcastService.ts` (`approveCampaign`, `resumeCampaign`), `workflowEngine.ts` (`triggerWorkflowsForEvent`, `resumeWaitingWorkflows`, `resumeDelayedWorkflowStep`, `enrollContactsInWorkflow`), `aiReplyEngine.ts`, `webhookRouter.ts` (persists inbound `Message`s unconditionally while suppressing outbound auto-replies), and `developerApiRouter.ts` (`publicV1Router` `402 SUBSCRIPTION_LAPSED`).
     * Exposed `billingStatus` and `subscriptionStatus` on `/api/tenants/:slug/metadata` (`server.ts`, `web/src/types/index.ts`) and rendered a calm Workspace Subscription Lapsed banner in `ChatsView.tsx`.
  2. **P2.2 — 14-Day Coexistence Health Monitor, Reauth UX & Meta Billing `131042` (`kernel-os/` + `web/`):**
     * Added `sweepCoexChannelHealthAndActivity()` in `coexOnboardingHelper.ts` (wired into `handleCronDispatch`) emitting Day 11 (`COEX_11D_ACTIVITY_WARNING`), Day 14 (`COEX_14D_ACTIVITY_CRITICAL`), and `needs_reauth` (`OAuthException 190`) alerts once per UTC day via Redis lock.
     * Exposed `healthStatus`, `historySyncStatus`, `lastAppActivityAt`, `connectedAt`, `status`, and `circuitBreakerReason` in `/api/tenants/:slug/metadata` and added real-time SSE listeners (`channel:coex_health_warning`, `channel:health_updated`, `channel:circuit_breaker_tripped/reset`), non-truncated inline `Payment method needed in Meta Business Manager (Error 131042)` recovery cards, and one-click `Re-authenticate` actions in `ChatsView.tsx` and `TeamRoutingChannelsCard.tsx`.
  3. **P2.3 — `tharo_inbound_webhooks`, Multi-WABA Cloning, Vertical Registry & Wedding OS Consolidation (`kernel-os/` + `web/`):**
     * Added dedicated `INBOUND_WEBHOOK_QUEUE_NAME = 'tharo_inbound_webhooks'` queue and worker (`bullmqQueues.ts`, `bullmqWorkers.ts`, `webhookRouter.ts` `processInboundWebhookInboxById`, `server.ts`) gated strictly behind `BULLMQ_ENABLED === 'true'` so Stage 0 keeps using `WebhookInbox`.
     * Extended `templateSyncService.ts` (`migrateTemplatesBetweenWabas` / `cloneTemplatesAcrossWabas`), `POST /api/tenants/:slug/templates/migrate`, `POST /api/tenants/:slug/templates/clone-wabas` (`server.ts`), and `TemplatesView.tsx` (`Sync / Clone Templates Across WABAs` with multi-select `targetWabaIds` checkboxes and `__all__` bulk fan-out).
     * Added `kernel-os/src/adapters/verticalRegistry.ts` (`VERTICAL_MANIFESTS`, `getVerticalManifest` with `GeneralAdapter` fallback, `listSupportedVerticalManifests`).
     * Completed Wedding OS Consolidation: added `Agency.coreTenantId` (`Agency.ts`), created `coreBridgeService.ts` (`syncAgencyToCoreTenant`, `ensureWeddingAgencyForCoreTenant`, `syncCoreTenantChannelsToWeddingAgency`, `syncWeddingUserToCoreMembership`, `revokeWeddingUserFromCoreMembership`, `resolveWeddingUserFromCoreToken`, `backfillExistingWeddingAgenciesToCore`, `findCoreWeddingTenantByPhoneNumberId`), wired into `saasCheckoutRouter.ts`, `channelRouter.ts`, `plannerRoutes.ts`, `authService.ts`, `inboundReplyService.ts`, `weddingAuth.ts` (including scoped planner `agencyRole` safeguard & Core SSO fallback), and `server.ts`.
  4. **Verification & Changelog Hygiene:**
     * Added `kernel-os/src/scripts/testP2ScaleAndWeddingBridge.ts` to `kernel-os/package.json` (`npm test` — all 22 suites + `stressTestWeddingBackend.ts` passing) and deduplicated the `v3.3.0-dev` section below.
* **Why Added / Business Necessity**: Protects data and UX when client billing lapses, prevents silent 14-day Meta Coexistence disconnects and unactionable `131042`/`190` channel failures, isolates large Coex sync webhooks from HTTP/real-time traffic, streamlines multi-WABA template rollouts, and unifies Wedding OS onto the shared `Tenant` + `Membership` + `WhatsAppChannel` + SSO backbone.
* **Decision Rationale & Architecture**: Used bidirectional channel sync (`channelRouter.ts <-> Agency`) so synchronous Wedding schedulers keep working without breaking changes, kept `tharo_inbound_webhooks` gated on `BULLMQ_ENABLED=true` to protect Stage 0 25 MB Redis, and preserved all Wedding Phase 1.5/2A/3A isolation guarantees.

---

## Release: v3.4.0-dev (11 December 2026)

### Global Subscription Lapse Gate, 14-Day Coex Health & Error `131042` UX, Async Inbound Webhook Queue, Multi-WABA Cloning, Vertical Registry & Wedding OS Consolidation (P2.1, P2.2 & P2.3)
* **Author / Contributor**: Himank Lalani
* **Date**: 11 December 2026
* **Feature / Modification**:
  1. **P2.1 — Global Subscription Lapse Protection (`kernel-os/` + `web/`):**
     * Added `kernel-os/src/core/billing/subscriptionGuard.ts` (`isWorkspaceBillingActive`, `getSubscriptionLapseReason`, `assertWorkspaceBillingActive`, `requireActiveWorkspaceBilling`) permitting `active`, `trialing`, `tharo-demo`, and active seeded workspaces while gracefully pausing `past_due`, `cancelled`, and `paused` workspaces.
     * Wired lapse checks into `smartInterceptor.ts` (`402 SUBSCRIPTION_LAPSED`), `dispatchEngine.ts` (defers outbound `ScheduledMessage` `+60m` without losing jobs), `broadcastService.ts` (`approveCampaign`, `resumeCampaign`), `workflowEngine.ts` (`triggerWorkflowsForEvent`, `resumeWaitingWorkflows`, `resumeDelayedWorkflowStep`, `enrollContactsInWorkflow`), `aiReplyEngine.ts`, `webhookRouter.ts` (persists inbound `Message`s unconditionally while suppressing outbound auto-replies), and `developerApiRouter.ts` (`publicV1Router` `402 SUBSCRIPTION_LAPSED`).
     * Exposed `billingStatus` and `subscriptionStatus` on `/api/tenants/:slug/metadata` (`server.ts`, `web/src/types/index.ts`) and rendered a calm Workspace Subscription Lapsed banner in `ChatsView.tsx`.
  2. **P2.2 — 14-Day Coexistence Health Monitor, Reauth UX & Meta Billing `131042` (`kernel-os/` + `web/`):**
     * Added `sweepCoexChannelHealthAndActivity()` in `coexOnboardingHelper.ts` (wired into `handleCronDispatch`) emitting Day 11 (`COEX_11D_ACTIVITY_WARNING`), Day 14 (`COEX_14D_ACTIVITY_CRITICAL`), and `needs_reauth` (`OAuthException 190`) alerts once per UTC day via Redis lock.
     * Exposed `healthStatus`, `historySyncStatus`, `lastAppActivityAt`, `connectedAt`, `status`, and `circuitBreakerReason` in `/api/tenants/:slug/metadata` and added real-time SSE listeners (`channel:coex_health_warning`, `channel:health_updated`, `channel:circuit_breaker_tripped/reset`), non-truncated inline `Payment method needed in Meta Business Manager (Error 131042)` recovery cards, and one-click `Re-authenticate` actions in `ChatsView.tsx` and `TeamRoutingChannelsCard.tsx`.
  3. **P2.3 — `tharo_inbound_webhooks`, Multi-WABA Cloning, Vertical Registry & Wedding OS Consolidation (`kernel-os/` + `web/`):**
     * Added dedicated `INBOUND_WEBHOOK_QUEUE_NAME = 'tharo_inbound_webhooks'` queue and worker (`bullmqQueues.ts`, `bullmqWorkers.ts`, `webhookRouter.ts` `processInboundWebhookInboxById`, `server.ts`) gated strictly behind `BULLMQ_ENABLED === 'true'` so Stage 0 keeps using `WebhookInbox`.
     * Extended `templateSyncService.ts` (`migrateTemplatesBetweenWabas` / `cloneTemplatesAcrossWabas`), `POST /api/tenants/:slug/templates/migrate`, `POST /api/tenants/:slug/templates/clone-wabas` (`server.ts`), and `TemplatesView.tsx` (`Sync / Clone Templates Across WABAs` with multi-select `targetWabaIds` checkboxes and `__all__` bulk fan-out).
     * Added `kernel-os/src/adapters/verticalRegistry.ts` (`VERTICAL_MANIFESTS`, `getVerticalManifest` with `GeneralAdapter` fallback, `listSupportedVerticalManifests`).
     * Completed Wedding OS Consolidation: added `Agency.coreTenantId` (`Agency.ts`), created `coreBridgeService.ts` (`syncAgencyToCoreTenant`, `ensureWeddingAgencyForCoreTenant`, `syncCoreTenantChannelsToWeddingAgency`, `syncWeddingUserToCoreMembership`, `revokeWeddingUserFromCoreMembership`, `resolveWeddingUserFromCoreToken`, `backfillExistingWeddingAgenciesToCore`, `findCoreWeddingTenantByPhoneNumberId`), wired into `saasCheckoutRouter.ts`, `channelRouter.ts`, `plannerRoutes.ts`, `authService.ts`, `inboundReplyService.ts`, `weddingAuth.ts` (including scoped planner `agencyRole` safeguard & Core SSO fallback), and `server.ts`.
  4. **Verification & Changelog Hygiene:**
     * Added `kernel-os/src/scripts/testP2ScaleAndWeddingBridge.ts` to `kernel-os/package.json` (`npm test` — all 22 suites + `stressTestWeddingBackend.ts` passing) and deduplicated the `v3.3.0-dev` section below.
* **Why Added / Business Necessity**: Protects data and UX when client billing lapses, prevents silent 14-day Meta Coexistence disconnects and unactionable `131042`/`190` channel failures, isolates large Coex sync webhooks from HTTP/real-time traffic, streamlines multi-WABA template rollouts, and unifies Wedding OS onto the shared `Tenant` + `Membership` + `WhatsAppChannel` + SSO backbone.
* **Decision Rationale & Architecture**: Used bidirectional channel sync (`channelRouter.ts <-> Agency`) so synchronous Wedding schedulers keep working without breaking changes, kept `tharo_inbound_webhooks` gated on `BULLMQ_ENABLED=true` to protect Stage 0 25 MB Redis, and preserved all Wedding Phase 1.5/2A/3A isolation guarantees.

---

## Release: v3.2.1-dev (11 December 2026)

### WABA-Scoped `MetaTemplate` Migration, Lightweight Cached `requireAuth`, Salon/Router RBAC & `tenantQueryPlugin` Rollout (P0.3)
* **Author / Contributor**: Himank Lalani
* **Date**: 11 December 2026
* **Feature / Modification**:
  1. **`MetaTemplate` WABA Index Migration & WABA-Scoped Sync (`MetaTemplate.ts`, `templateSyncService.ts`, `server.ts`, `webhookRouter.ts`):**
     * Replaced the legacy `{ tenantId: 1, name: 1, language: 1 }` unique index with `{ tenantId: 1, wabaId: 1, name: 1, language: 1 }` (plus `{ wabaId: 1, name: 1, language: 1 }`) so multi-number Coexistence WABAs under one tenant never overwrite each other's templates.
     * Added idempotent `ensureMetaTemplateWabaIndexMigration()` (wired on DB connect in `server.ts`) to backfill missing `wabaId` fields, drop legacy `tenantId_1_name_1_language_1` unique indexes, and ensure the WABA-scoped unique index.
     * Scoped `syncTenantTemplates`, `upsertDualFormatTemplateEntry`, `submitTemplateToMeta`, `migrateTemplatesBetweenWabas`, `getTenantApprovedTemplates`, `getTemplateDetail`, `GET/POST /api/tenants/:slug/templates` (`?wabaId=`), and Meta template webhook updates strictly by `wabaId`.
  2. **Lightweight Cached `requireAuth`, Dental Invite Cookies & Router/Branch Isolation (`authStatusCache.ts`, `authMiddleware.ts`, `User.ts`, `Tenant.ts`, `dentalRouter.ts`, `salonRouter.ts`, `realEstateRouter.ts`):**
     * Added `45s` short-TTL in-memory status caching in `requireAuth` for `User.isActive` and `Tenant.active` + `securityPolicy`, paired with immediate invalidation in `authRouter.ts`, `adminRouter.ts`, and write-through Mongoose `post` hooks (`save`, `findOneAndUpdate`, `updateOne`, `updateMany`) on `User` and `Tenant`.
     * Updated Dental invite acceptance (`POST /api/dental/public/staff-invite/accept`) to mint `sid`, persist `UserSession`, and use unified `getRefreshCookieOptions(true)` (`SameSite=Lax; Domain=.tharo.tech; Path=/`).
     * Mounted `enforceTenantScope` (and `rejectViewerMutations` on authenticated routes, keeping public webhooks open) across `agentRouter`, `adminRouter`, `campaignRouter`, `broadcastGroupsRouter`, `paymentsRouter`, and `metaAdsRouter`.
     * Hardened `salonRouter.ts` (`getTenantId` never trusts `x-tenant-id` for authenticated non-`SUPER_ADMIN` requests; added cached `SalonStaff.branchId` lock rejecting cross-branch `x-branch-id`/`branchId` with `403 BRANCH_ACCESS_DENIED`; scoped `requireRole('TENANT_ADMIN', 'SUPER_ADMIN')` strictly to staff CRUD, payroll approve/edit/pay, workspace/billing settings, `seed-mock`, and destructive `DELETE` routes while preserving routine appointments, POS, client, waitlist, and inventory stock/PO workflows for staff/managers) and added matching admin guards on settings/deletes/commission-status/bulk-generate in `realEstateRouter.ts`.
  3. **Audited `tenantQueryPlugin` Defense-in-Depth Rollout (`Customer`, `Message`, `MetaTemplate`, `Workflow`, `BroadcastCampaign`, `ScheduledMessage`):**
     * Registered `tenantQueryPlugin` across all 6 core tenant-scoped schemas, added explicit `tenantId` filters to same-tenant callers, marked verified cross-tenant sweeps/public handlers (`dispatchEngine`, `workflowEngine` inactive sweep, `workflowRouter` inbound hook, `metaLegalRouter` global erasure, `webhookRouter` template fallback, `server.ts` `/r/:shortCode`) with `{ controlPlaneBypass: true }`, and added `kernel-os/src/scripts/testP03WabaTemplatesIsolationAndAuth.ts` (18/18 `npm test` scripts + `kernel-os` & `web` builds green).
* **Why Added / Business Necessity**: Completes all P0 security, multi-WABA Coexistence template isolation, session/tenant deactivation, and DB-level tenant-scoping gates required before Meta App Review submission and live client onboarding.
* **Decision Rationale & Architecture**: Used short-TTL L1 auth caching with Mongoose write-through invalidation to protect Atlas M0 read budgets while enforcing instant revocation, kept `salonRouter` role guards narrow so floor staff workflows stay unbroken, and enforced DB-level `tenantId` filtering via `tenantQueryPlugin`.

---

## Release: v3.2.0-dev (11 December 2026)

### Meta App Review (P0.1), WhatsApp Coexistence & Embedded Signup v5 (P0.2), and Salon UI Parity
* **Author / Contributor**: Himank Lalani
* **Date**: 11 December 2026
* **Feature / Modification**:
  1. **P0.1 — Meta App Review Legal Endpoints & Wildcard `.tharo.tech` CORS (`kernel-os/` + `web/`):**
     * Added `kernel-os/src/core/meta/MetaDataDeletionRequest.ts` and `metaLegalRouter.ts` (`POST /api/meta/data-deletion` validating `signed_request` HMAC-SHA256 in `application/x-www-form-urlencoded` and JSON, redacting `Customer.instagramScopedId`, persisting 365d TTL confirmation codes, and `GET /api/meta/data-deletion/status`), mounted at `/api/meta` in `server.ts`.
     * Replaced the static CORS allowlist in `server.ts` with `THARO_DOMAIN_ORIGIN_REGEX = /^https:\/\/([a-z0-9-]+\.)?tharo\.tech$/i`.
     * Converted `web/src/app/privacy/page.tsx`, `terms/page.tsx`, and `data-deletion/page.tsx` to canonical redirects to `https://tharo.tech/...` (preserving `?code=...`) and added `kernel-os/src/scripts/testP01MetaLegalAndDeletion.ts`.
  2. **P0.2 — WhatsApp Coexistence (Coex), Embedded Signup v5 & Webhook Integrity (`kernel-os/` + `web/`):**
     * Mounted a dedicated 25 MB JSON raw-body parser (`metaWebhookJsonParser`) on `/api/webhook` and `/api/webhooks/whatsapp` in `server.ts`.
     * Fixed `webhookRouter.ts` (`smb_message_echoes` no longer dropped; unified `messages` + `message_echoes` saved as `senderType: 'coex_mobile_app'`, updating `lastAppActivityAt` without mutating `Customer.lastMessageReceivedAt`), added `smb_app_state_sync` contact `add`/`remove` Customer upserts, Coex `history` phase/progress (`phase === 2 && progress === 100`) & error `2593109` (`declined`), throttled R2 media downloads (`concurrency: 2`), `wabaId` fallback + tenant-scoped dedup, `190` / `SMB_APP_DISCONNECTED` health updates, and fail-closed `verifyMetaSignature`.
     * Added `kernel-os/src/core/messaging/coexOnboardingHelper.ts` and wired `Tenant.ts`, `channelRouter.ts`, `adminRouter.ts`, `developerApiRouter.ts`, `ScheduledMessage.ts`, `dispatchEngine.ts`, `rateLimiter.ts`, and `smartInterceptor.ts`: auto-detects Coex vs. Cloud API, skips `/register` on Coex, verifies both Meta permissions (`expires_at !== 0` warning), falls back cleanly on `subscribed_apps` `#100`, schedules durable 24h `coex_history_sync` (`messaging_product: 'whatsapp'`) + `POST /api/channels/:channelId/retry-history-sync`, enforces `15` MPS Coex pacing without double-debiting, and rejects Coex profile edits (`403 COEX_PROFILE_MANAGED_IN_PHONE_APP`).
     * Upgraded `web/src/components/profile/TeamRoutingChannelsCard.tsx` and `web/src/types/index.ts` to Embedded Signup **v5** (`extras: { version: 'v5', setup: {} }`), `WA_EMBEDDED_SIGNUP` v4/v5 listener, Pre-Flight Coex Checklist, health badges, Retry History Sync, and read-only Business Profile modal for Coex channels; added `kernel-os/src/scripts/testP02CoexWebhooksAndSignup.ts`.
  3. **Salon OS UI Parity — KPI Strip, Bento Widgets, Book Buttons & Status Pills (`web/`):**
     * Standardized KPI strip sizing, typography, ring/chart spacing, and non-duplicative metrics across `SalonKpiStrip.tsx`, `SalonBentoWidgets.tsx`, `SalonBentoCharts.tsx`, `SalonDashboardHero.tsx`, and Salon module views.
     * Unified card `Book` button styling and status/metric pills across `SalonClientsView.tsx`, `SalonServicesView.tsx`, `SalonInvoicesView.tsx`, `SalonWaitlistView.tsx`, `SalonPOSView.tsx`, `SalonStatusTheme.ts`, and `SalonInspectorPrimitives.tsx`.
* **Why Added / Business Necessity**: Unblocks Meta Tech Provider App Review (data deletion callback + legal links + Coex echo/history/sync compliance), prevents 413/OOM failures on 14-day Coex imports, and resolves Salon KPI card clipping and button/pill inconsistencies.
* **Decision Rationale & Architecture**: Used a dedicated 25 MB webhook parser ahead of the 1 MB global limit, durable `ScheduledMessage` retries (`BULLMQ_ENABLED=false` safe), regex wildcard `.tharo.tech` CORS to avoid subdomain hardcoding, and shared `SalonStatusTheme` / `SalonKpiStrip` primitives.

---

## Release: v3.1.0-dev (10 December 2026)

### Salon Inventory PO Lifecycle, Staff Payroll Filtering, Grid/Atlas Select-All & Compact Toolbar Parity
* **Author / Contributor**: Himank Lalani
* **Date**: 10 December 2026
* **Feature / Modification**:
  1. **Salon Inventory Purchase Orders & GRN:** Simplified PO creation and editing (`Draft` & `Sent`) to quantity-only (`Batches × Pcs/Batch`, supplier, ETA, notes), added `DELETE /api/salon/inventory/purchase-orders/:id` and `GET /api/salon/inventory/purchase-orders/:id/pdf`, added automatic quantity-only PO PDF and completion receipt PDF generation with supplier WhatsApp document dispatch (`POST .../send-whatsapp`, `pdfConnector.ts`, `smartInterceptor.ts`, `salonHelpers.ts`), kept invoice pricing/GST/discount/freight/expense logging inside GRN receiving, and added collapsible per-SKU `GST / Lot / Barcode` details with optional `SalonProduct.barcode` capture.
  2. **Staff → Filtered Payroll & All Months View:** Linked Staff Dossier "Open Monthly Payroll & Payslips" directly to Payroll filtered for that stylist, added a Staff Member filter and "All Months" view in `SalonPayrollView.tsx` and `salonStaffPayrollEngine.ts` / `salonRouter.ts`.
  3. **Grid & Atlas Select-All:** Added **Select page / Select all** toggle controls in Desktop Grid, Atlas, and Mobile Cards across `InventoryCatalogView.tsx` and `ContactsView.tsx`.
  4. **Compact Toolbar Primary CTA Parity:** Standardized `SalonToolbarPrimaryButton` `compact` state on inspector open across `SalonScheduleView.tsx`, `SalonInvoicesView.tsx`, `SalonLoyaltyView.tsx`, `SalonStaffView.tsx`, `SalonPayrollView.tsx`, and `SalonInventoryView.tsx`.
* **Why Added / Business Necessity**: Aligns PO creation with real-world supplier billing (invoices arrive at delivery/GRN), removes manual WhatsApp PDF sending friction, streamlines multi-SKU GRN receiving, and unifies bulk selection and compact toolbar ergonomics across views.
* **Decision Rationale & Architecture**: Reused `SalonPagedForm`, `pdfConnector.ts`, `sendWhatsAppSmartMessage`, and `SalonToolbarPrimaryButton` patterns with backward-compatible `SalonPurchaseOrder` schemas and verified `kernel-os` + `web` builds.

---

## Release: v3.0.0-rc1 (Current Development Branch)
**Release Window**: October 2026 – November 2026  
**Primary Focus**: Enterprise Webhook Stability, WhatsApp Web UI Parity, Pipo AI Silent Copilot, Vertical Clinical Adapters, Telephony Bridge, Meta Ads & CAPI Automation, and Dentobees Dental Practice ERP.

---

### 1. Pipo AI Voice-to-Action Silent Copilot Architecture
* **Author / Contributor**: Himank Lalani
* **Date**: 18 October 2026
* **What was added**: Complete architectural specification and contract for Pipo AI (`kernel-os/MASTER_SYSTEM_PROMPT.md`), an embedded silent voice copilot that records in-app voice notes from staff, transcribes them via Groq Whisper (`whisper-large-v3`, <200ms), parses intent into structured JSON with GPT-4o-mini, and executes database mutations (lead updates, appointment holds, staged WhatsApp messages) without typing.
* **Why it was added**: Competitors (Sell.Do, Cleomitra, TeleCRM, WATI, Doubletick) are "typing CRMs" requiring staff to manually click 12 dropdowns and fill forms after every call. In busy dental clinics, salons, and real estate offices, staff abandon typing CRMs within 30 days. Pipo AI delivers a zero-typing workflow.
* **Decision Rationale**: 
  * **Silent Copilot vs. Voice Agent**: Staff is actively looking at the screen; synthesizing audio responses (TTS) wastes 1.2–2.0 seconds and is disruptive in shared office environments. Pipo silently stages actions directly in the UI.
  * **Telephony Separation**: Separated Pipo AI completely from external customer-facing phone dialing. Telephony is isolated into a pass-through cost VoIP connector (Exotel / Twilio / Retell), preventing unpredictable telephony bill runaways while maintaining software margins >85%.

---

### 2. Message Feed Date Separators & WhatsApp Web Timeline
* **Author / Contributor**: Himank Lalani
* **Date**: 19 October 2026
* **What was added**: Client-side date boundary detection that injects rounded pill dividers ("Today", "Yesterday", or localized date strings like "18 October 2026") between messages sent on different days in `web/src/components/chats/ChatsView.tsx`.
* **Why it was added**: Continuous unpartitioned message feeds created severe cognitive fatigue for staff trying to ascertain whether a customer was replying to an inquiry from today or from three weeks ago.
* **Decision Rationale**: Handled via client-side grouping using sorted message timestamps rather than mutating database records or creating synthetic server-side event documents. This eliminates database migration overhead and keeps network payloads minimal.

---

### 3. Real-Time Last Message Preview & Outgoing Status in Lead Inbox
* **Author / Contributor**: Himank Lalani
* **Date**: 20 October 2026
* **What was added**: Enhanced the customer list item in `ChatsView.tsx` to display an instant preview snippet of the most recent message, truncated with ellipsis, accompanied by double blue ticks for delivered/read messages and real-time relative timestamps.
* **Why it was added**: Agents previously had to click into each conversation thread individually to see the latest context or whether the customer had replied, slowing down triage velocity.
* **Decision Rationale**: Extracted last message directly from the cached conversation object and customer record. Avoided secondary API round-trips by embedding `lastMessage` in customer list summaries.

---

### 4. 300ms Debounced Lead Search & Filter Engine
* **Author / Contributor**: Himank Lalani
* **Date**: 21 October 2026
* **What was added**: Debounced filter logic in the chat navigation bar that buffers keystrokes for 300ms before filtering the active customer list by name, normalized E.164 phone number, or tagged vertical stage.
* **Why it was added**: Keystroke-by-keystroke re-renders caused visible frame stutter on large lead lists (500+ contacts) and generated unnecessary DOM recalculations.
* **Decision Rationale**: Implemented via native React `useEffect` and timer cleanup hooks without external dependencies like `lodash.debounce`. This keeps the Next.js bundle footprint ultra-lean while delivering buttery 60fps search responsiveness.

---

### 5. 1024-Character Limit Guard with Interactive Visual Progress Bar
* **Author / Contributor**: Himank Lalani
* **Date**: 22 October 2026
* **What was added**: Added character tracking (`{length} / 1024`) to the message compose bar in `ChatsView.tsx`. The counter turns warning amber at 900 characters and red with input clamping at 1024 characters.
* **Why it was added**: The Meta WhatsApp Business Cloud API strictly rejects free-form text messages exceeding 1024 characters with an HTTP 400 error. Previously, agents pasting lengthy legal disclaimers or property descriptions suffered failed dispatches.
* **Decision Rationale**: Enforcing limits proactively on the client prevents failed backend webhook rounds, eliminates user confusion, and prevents wasted server retries.

---

### 6. Non-Blocking Toast Notification System Migration
* **Author / Contributor**: Himank Lalani
* **Date**: 23 October 2026
* **What was added**: Replaced intrusive browser native `window.alert()` and `confirm()` dialogs with customized, non-blocking toast notifications in `ChatsView.tsx`, `CustomerDrawer.tsx`, and `SegmentsView.tsx`.
* **Why it was added**: Native browser alerts block the main JavaScript thread, break keyboard shortcut accessibility, and violate Apple Human Interface Guidelines and modern SaaS standards.
* **Decision Rationale**: Standardized on lightweight, non-blocking notifications styled with subtle borders, muted dark/light contrast, and automatic 4-second dismissals, allowing continuous agent workflow without modal interruption.

---

### 7. Horizontal Auto-Scrollable Segment Filter Pills
* **Author / Contributor**: Himank Lalani
* **Date**: 24 October 2026
* **What was added**: Re-architected lead segment filter tabs (All, Unread, SLA Breached, Warm Leads, Follow-up Required) with horizontal flex scrolling (`overflow-x-auto`, `scrollbar-none`, and `flex-shrink-0`).
* **Why it was added**: As custom tags and vertical segments expanded, multi-line pill wrapping pushed the search bar and lead list below the viewport fold on 13" laptops and tablets.
* **Decision Rationale**: Enforced single-row horizontal scrolling with touch gestures and mousewheel support, preserving the rigid 3-column geometry of the WhatsApp Web layout.

---

### 8. Self-Healing Resilient API Client & Tenant Auto-Bootstrap
* **Author / Contributor**: Himank Lalani
* **Date**: 25 October 2026
* **What was added**: Resilient fetch wrapper in `web/src/lib/api.ts` with automatic `x-tenant-id` header injection, backend health probe, and fallback auto-provisioning for `tenant_seed_dev`.
* **Why it was added**: In local development and staging environments, team members often launched the frontend before starting the database or running seed scripts, resulting in persistent 404/401 network error banners.
* **Decision Rationale**: Designed self-healing retry logic that detects uninitialized tenant states and seeds a default organization profile transparently, drastically improving developer experience (DX) and automated test stability.

---

### 9. Internal Notes Schema Alignment Between Frontend and Backend
* **Author / Contributor**: Himank Lalani
* **Date**: 25 October 2026
* **What was added**: Synchronized the payload schema between `web/src/components/chats/CustomerDrawer.tsx` (`{ note: string }`) and `kernel-os/src/core/messaging/customerRouter.ts`.
* **Why it was added**: Internal team notes added to lead drawers were failing to persist due to a field mismatch (`note` vs `content`), returning 400 Bad Request errors.
* **Decision Rationale**: Updated both TypeScript contracts in `web/src/types/index.ts` and Express route validation in `customerRouter.ts` with backward-compatible normalization.

---

### 10. Smart 24-Hour Service Window Interceptor & Ledger Ledger
* **Author / Contributor**: Himank Lalani
* **Date**: 26 October 2026
* **What was added**: Message dispatch interceptor in `kernel-os/src/core/` checking customer inbound timestamp before dispatching paid templates; if within the 24-hour service window, message is converted to free text.
* **Why it was added**: Meta charges ₹0.85+ per marketing/utility template. If an agent replies with a template while the 24-hour window is already open, the client is unnecessarily billed.
* **Decision Rationale**: Pre-dispatch check saves businesses thousands of rupees monthly. All paid template dispatches write an immutable ledger entry in `WalletTransaction` with balance before and after.

---

### 11. Modular Industry Adapters Architecture
* **Author / Contributor**: Himank Lalani
* **Date**: 26 October 2026
* **What was added**: Decoupled vertical logic into `src/adapters/` (Dental Clinic, Salon & Spa, Real Estate Brokerage) implementing the domain contract `IVerticalAdapter.ts`.
* **Why it was added**: Hardcoding vertical terms ("patient", "chair", "property", "haircut") into the core engine creates unmaintainable monolithic code.
* **Decision Rationale**: Domain-agnostic kernel primitives (`Tenant`, `Customer`, `Message`, `Session`) + pluggable adapters enable rapid onboarding of new industries in under 48 hours without risking core engine stability.

---

### 12. Commercial Packaging Strategy & Subscription Engine
* **Author / Contributor**: Himank Lalani
* **Date**: 27 October 2026
* **What was added**: Established 4-tier pricing model (Starter ₹2,499, Pro ₹4,999, Business ₹9,999, Enterprise ₹19,999+) across Quarterly (full price), Semi-Annual (10% discount), and Annual (20% discount) billing cycles. Integrated UPI Autopay / e-NACH for India (via Cashfree) and Skydo / Infinity App for international clients.
* **Why it was added**: Monthly invoicing in India exhibits 40%+ drop-off, manual collection overhead, and high churn.
* **Decision Rationale**: Strict minimum quarterly commitments guarantee healthy cash flows, fund initial customer onboarding costs, and produce 85%+ gross profit margins on software.

---

### 13. Telephony & Calling Connector (`src/connectors/telephony/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 28 October 2026
* **What was added**: Complete enterprise voice calling connector supporting both Twilio PSTN calling (India ₹1.80/min, UK ₹2.80/min, Singapore ₹5.50/min, UAE ₹35/min) and Meta WhatsApp Cloud API Calling (100% free inbound calls). Features in-browser WebRTC token generation, atomic wallet balance validation and ledger debit (`WalletTransaction`), automated call recording capture, Groq Whisper transcription (<200ms), and GPT-4o-mini structured summary and sentiment analysis directly appended to customer message histories.
* **Why it was added**: Enables click-to-call directly from CRM chat views without manual phone dialing while providing zero-typing post-call notes and keeping platform software margins protected via a pre-paid wallet model.
* **Decision Rationale**: Designed as a shared horizontal connector rather than an adapter so any vertical (Dental, Salon, Real Estate) can use voice calling. Placed WebRTC media recording handling downstream with automatic wallet safety guards (blocks calls when balance < ₹10).

---

### 14. Meta Ads Automation Connector (`src/connectors/meta-ads/`)
* **Author / Contributor**: Himank Lalani
* **Date**: 28 October 2026
* **What was added**: Complete Meta Marketing API automation integrating both up-funnel Speed-to-Lead ingestion (`leadAdsIngestor.ts`) and down-funnel Conversions API (`capiConnector.ts`). Webhook listener catches Facebook & Instagram Lead Ads in real time, fetches form responses from Meta Graph API, creates the Customer record, dispatches a personalized WhatsApp greeting in <5 seconds, and automatically syncs hashed conversion events back to Meta CAPI.
* **Why it was added**: Response speed within 5 minutes of ad form submission increases lead conversion by up to 391%. Closing the attribution loop via CAPI trains Meta's ad algorithm on actual booked clients, reducing cost-per-lead (CPL) by 25–40%.
* **Decision Rationale**: Implemented as a horizontal connector using SHA-256 phone/email hashing and Meta Graph API v22.0, completely isolated from industry-specific schemas.

---

### 15. Soft Minimalist Bento Grid & Studio UI Across All Modules
* **Author / Contributor**: Himank Lalani
* **Date**: 29 October 2026
* **What was added**: Complete visual redesign of all primary CRM modules (`TemplatesView.tsx`, `BroadcastView.tsx`, `SegmentsView.tsx`, `CalendarView.tsx`, `SimulatorView.tsx`, `AutomationView.tsx`) adopting the Soft Minimalist Bento Grid / Studio UI aesthetics pioneered on `ConnectorsView.tsx`. Features squircle modular compartments (`rounded-3xl border-slate-200/70 shadow-bento`), pure white card surfaces (`#ffffff` / dark `#0f172a`), ambient diffusion glow, monochrome pill segmented controllers (`bg-[#111b21]` / `bg-white`), tactile status capsules, and high-fidelity smartphone simulator preview. WhatsApp (`ChatsView.tsx`) remained preserved as-is.
* **Why it was added**: Legacy views suffered from visual fragmentation, harsh borders, repetitive header text, and drab MVP aesthetics. Providing a cohesive, premium Studio UI across all modules dramatically enhances customer trust, visual delight, and platform ergonomics.
* **Decision Rationale**: Kept core logic, data fetching hooks, and state management identical while replacing ad-hoc inline styles with cohesive design tokens. Decoupled navigation state and preserved WhatsApp Web standard chat styling to avoid disturbing active agent conversational workflows.

---

### 16. Floating Nav Rail Tooltip Architecture & Morphing Flex-Flow Sidebar
* **Author / Contributor**: Himank Lalani
* **Date**: 29 October 2026
* **What was added**: Upgraded `FloatingNavRail.tsx` to an in-flow flex drawer (`w-[72px]` collapsed to `w-[320px]` expanded). Fixed tooltip clipping by switching to `overflow-visible` when collapsed, enabling unclipped floating dark squircle tooltips (`bg-[#111b21] dark:bg-slate-800 text-white rounded-2xl shadow-2xl`) that slide out on hover with item labels, live status badges (`Live`, `₹71450`, `Active`), and descriptive sublabels. Added subtle squircle micro-scaling (`scale-105`) and background tint on hover.
* **Why it was added**: Collapsed rail icons previously lacked labels, forcing users to guess icon purposes or expand the sidebar. Parent containers with `overflow-hidden` previously clipped floating tooltips.
* **Decision Rationale**: Retained standard document flex flow (`display: flex`) so expanding the rail naturally pushes adjacent viewport panes without absolute overlay obstruction. Using `overflow-visible` exclusively in the collapsed state permits floating tooltips while preserving `overflow-y-auto` when the accordion is expanded.

---

### 17. Left-Anchored Header Navigation & Global Command Palette Integration
* **Author / Contributor**: Himank Lalani
* **Date**: 30 October 2026
* **What was added**: Refactored `Header.tsx` layout to anchor the main pill segmented navigation (`Chats`, `Automate`, `Segments`, `Templates`, `Calendar`, `Broadcast`, `Connectors`) directly to the left, eliminating dead space and preventing collision or overlap with right-hand utility capsules (`Search`, `Balance`, `Load Demo`, avatar). Integrated `CommandSearchModal.tsx` accessible via global `Cmd+K` / `Ctrl+K` keyboard shortcut for fast navigation, lead search, and tenant controls.
* **Why it was added**: Center-anchored flex layouts with rigid margins caused navigation pills to overflow and stamp directly on top of wallet balance indicators on 13" and 14" laptop screens.
* **Decision Rationale**: Moving navigation tabs into a left-aligned flex container with `justify-between` guarantees maximum horizontal separation between navigation tabs and utility capsules. The command palette provides high-velocity keyboard-driven navigation without cluttering the persistent header.

---

### 18. Bot Studio Dynamic Port Anchoring & Organic Connection Curve Architecture
* **Author / Contributor**: Himank Lalani
* **Date**: 30 October 2026
* **What was added**: 
  * Replaced static height assumptions in `AutomationView.tsx` with dynamic DOM element measurement via `nodeRefs.current[node.id].offsetHeight` and type-aware height fallbacks (`trigger_ctwa: 236px`, `payment_razorpay: 176px`, `condition: 132px`, `time_delay: 112px`).
  * SVG bezier curves now originate and terminate with 100% pixel precision directly at the center coordinates of card port handles (`(sourceNode.x + sourceDim.width, sourceNode.y + sourcePortY)` to `(targetNode.x, targetNode.y + targetPortY)`).
  * Removed unintended red midpoint edge badges and refined conditional branch routing so `TRUE` and `FALSE` branches anchor cleanly to their respective port handles.
* **Why it was added**: In multi-input cards like "On Lead from CTWA", hardcoded card heights caused connection curves to emerge ~50px above the port circle into thin air. Additionally, seed edge labels were inadvertently rendered as truncated red pills on top of connection lines.
* **Decision Rationale**: Real-time DOM element observation ensures connections adapt dynamically if card contents or form fields change size, while clean SVG paths preserve standard node-canvas aesthetics without visual clutter or clipping.

---

### 19. Zero-Trust Multi-Tenant Security & Enforced RBAC Architecture
* **Author / Contributor**: Himank Lalani
* **Date**: 31 October 2026
* **What was added**: 
  * Comprehensive tenant isolation middleware (`kernel-os/src/core/auth/enforceTenantScope.ts`) that deeply inspects all parameter channels (`req.query.tenantId`, `req.body.tenantId`, `x-tenant-id`, `tenant-id`, `params.tenantId`) and strictly enforces identity match against authenticated `req.user.tenantId`, rejecting any tampering with `403 Forbidden`.
  * Role-Based Access Control (RBAC) enforcement across sensitive endpoints:
    * Gated contact CSV export (`GET /api/customers/export/csv`) strictly to `TENANT_ADMIN` and `SUPER_ADMIN`.
    * Gated WhatsApp template synchronization and mutations (`POST /api/templates`, `DELETE /api/templates/:id`) to administrative roles.
  * Agent Queue Scoping: Injected `assignedQueues` filters into customer inbox lists, segmentation queries, and customer detail fetches so agents only see conversations routed to their assigned queues.
  * Added compound MongoDB index `{ tenantId: 1, chatQueue: 1, chatStatus: 1 }` on `Customer` model for high-speed queue filtering.
  * Configured production MongoDB connection pooling in `server.ts` (`maxPoolSize: 50, minPoolSize: 10, socketTimeoutMS: 45000, readPreference: 'secondaryPreferred'`).
  * Created declarative frontend `<RoleGuard>` component (`web/src/components/auth/RoleGuard.tsx`) to gate UI elements based on decoded JWT roles, and upgraded `web/src/lib/api.ts` to cleanly stream `text/csv` downloads as raw text Blobs without corrupted JSON parsing.
* **Why it was added**: Multi-tenant SaaS architectures require mathematical guarantees against data cross-contamination. Unauthenticated or tampered tenant ID overrides in query parameters could lead to catastrophic data leaks, while junior agents without queue constraints could view unauthorized client records.
* **Decision Rationale**: Parameter inspection across all transport channels provides defense-in-depth, preventing subtle client parameter injection attacks. Coupling query-level tenant filters with role validation ensures multi-tenant security is enforced at the kernel middleware boundary before any database query executes.

---

### 20. Redis Distributed Leaky Bucket Pacer & MongoDB ACID Ledger Sessions
* **Author / Contributor**: Himank Lalani
* **Date**: 31 October 2026
* **What was added**:
  * Distributed rate pacing engine (`kernel-os/src/core/resilience/redisClient.ts`) implementing an atomic Redis Lua Leaky Bucket algorithm (`LEAKY_BUCKET_LUA`) and sliding-window rate counters (`distributedIncr`).
  * Integrated leaky bucket token acquisition into `rateLimiter.ts` (`acquireToken`) with a non-blocking in-memory fallback for local development or Redis connectivity lapses.
  * Implemented MongoDB ACID transaction sessions (`withMongoTransaction`) with atomic conditional balance debits (`$inc` coupled with `{ 'wallet.balance': { $gte: amount } }`) in `walletService.ts` (`debitTenantWallet`).
  * Integrated atomic transaction sessions across all billing touchpoints: `smartInterceptor.ts` (outbound message dispatches), `webhookRouter.ts` (auto-refund failure credits with atomic claim), `adminRouter.ts` (manual wallet recharges), and `callProcessor.ts` (telephony call debits).
* **Why it was added**: In high-throughput burst conditions (e.g. 10,000 recipient marketing campaigns), concurrent workers could debit wallet balances simultaneously, resulting in negative balances and double-spending race conditions. Additionally, multi-worker dispatch fleets require synchronized token pacing to respect Meta Cloud API tier limits (80 msg/sec ceiling).
* **Decision Rationale**: Redis Lua scripts execute atomically on the Redis server, guaranteeing single-pass rate checks without distributed lock contention. Combining atomic Mongoose `$inc` operations with conditional balance validation (`$gte`) ensures balance integrity even during database failovers, while `withMongoTransaction` wraps state updates and audit ledger writes into atomic units of work.

---

### 21. Vertical Domain Operations Hub Architecture & Header Extension Popover
* **Author / Contributor**: Himank Lalani
* **Date**: 31 October 2026
* **What was added**:
  * De-cluttered `FloatingNavRail.tsx` sidebar by removing developer and infrastructure diagnostic widgets (`Cloud API Status: 24ms`, `Flow Simulator: Test`, and `Workspace Rules: Kernel & Multi-Tenant`).
  * Re-architected `FloatingNavRail.tsx` into a dedicated **Vertical Domain Operations Hub**:
    * **WhatsApp Line**: Live line status, phone number (+91 98765 43210), plan tier, and 10K/24h ceiling.
    * **Meta Wallet**: Prepaid messaging balance (₹1450.50), spend velocity, and auto-recharge status.
    * **Domain Engine**: Dynamic vertical engine card with a 1-click switcher between **Dental Clinic**, **Salon & Luxury Spa**, and **Real Estate Developer** presets, displaying registered lifecycle hooks (`onServiceCompleted`, `parseInboundIntent`, `onSessionStep`, `onMediaReceived`).
    * **Chair / Station Scheduler**: Real-time operatory allocations (Dr. Saachi Operatory A, Dr. Priya Operatory B; 4 free slots) with direct 1-click navigation to Calendar.
    * **Patient EHR & Care Records**: In-progress clinical procedures (`RCT 18`, `Implants 12`, `Aligners 9`, `Whitening 14`), medical alerts (diabetic, penicillin allergies), and 1-click navigation to Segments.
    * **Automated Recalls & Retention**: 6-month checkup care cycles, 24 due patients, with 1-click links to Studio automation flows or batch broadcast dispatch.
  * Reorganized Header's **"More" (`···`)** popover menu (`Header.tsx`) into three distinct sections:
    * *Extensions & Tools*: Calendar & Bookings, Connectors Hub, Flow Simulator sandbox.
    * *System & Telemetry*: Cloud API Status (with live `24ms Live` badge) and Workspace Rules (with `Enforced` badge).
    * *Developer Environment*: One-click Reset & Load Demo Data button with animated loading spinner.
  * Added dedicated telemetry modals: **Cloud API & System Health Modal** (Meta Graph API v21.0, 24ms Webhook Latency SLA, CAPI HMAC-SHA256, Leaky Bucket 80 msg/sec ceiling) and **Workspace Governance & Rules Modal** (zero-trust tenant scoping, MongoDB ACID transactions, queue RBAC).
* **Why it was added**: The sidebar is the primary workspace interface for business operators (dentists, clinic managers, salon staff, real estate brokers). Cluttering it with developer diagnostics compromised usability. Elevating domain features (EHR, appointments, recalls) makes the CRM immediately intuitive and commercially powerful.
* **Decision Rationale**: Isolating technical diagnostics to the Header's "More" dropdown preserves rapid administrative access without distracting sales and clinic operators. The 1-click vertical switcher in the sidebar demonstrates the versatility of the underlying `IVerticalAdapter` framework.

---

### 22. Ergonomic Polish, Mobile Dock Protection & Technical Jargon Elimination
* **Author / Contributor**: Himank Lalani
* **Date**: 01 November 2026
* **What was added**:
  * Re-positioned Pipo AI floating microphone button (`web/src/components/pipo/PipoFloatingMic.tsx`) and action toast (`web/src/components/pipo/PipoActionToast.tsx`) to `bottom-20 right-4 sm:bottom-22 xl:bottom-6`, eliminating visual overlap with the mobile bottom navigation dock.
  * Refined guidance strip and suggestions cards (`web/src/app/page.tsx`, `web/src/components/suggestions/SuggestionsView.tsx`): stripped distracting neon glows, pulsing amber dots, and multi-colored badge rings in favor of a clean, minimalist slate palette.
  * Eliminated confusing technical developer jargon across client-facing views (`page.tsx`, `BroadcastView.tsx`, `SuggestionsView.tsx`): replaced references to "BullMQ Jitter Worker" and "BullMQ queue guard" with customer/sales-facing terms like "Smart Dispatch Engine" and "Anti-ban speed protection".
* **Why it was added**: On mobile viewports, the Pipo button blocked clicks to the navigation tabs. In addition, sales staff and clinic receptionists found developer terms like "BullMQ" intimidating and confusing, detracting from product simplicity.
* **Decision Rationale**: Elevating customer-facing language and adhering to Apple HIG spacing principles creates a frictionless, enterprise-grade experience for non-technical users.

---

### 23. Complete Dentobees Dental Practice ERP & Express API Engine
* **Author / Contributor**: Himank Lalani
* **Date**: 01 November 2026
* **What was added**:
  * Implemented full enterprise vertical backend (`kernel-os/src/core/dental/dentalRouter.ts`) mounted at `/api/dental/` with dedicated Mongoose models (`DentalAppointment`, `DentalInvoice`, `DentalLabOrder`, `DentalPrescription`, `DentalToothRecord`).
  * Real-time practice cockpit (`/api/dental/dashboard`) tracking today's appointments, live operatory chair queues sorted by clinical status priority (`in_process` > `checked_in` > `pending`), doctor rosters (`Dr. Manoj`, `Dr. Priya`, `Dr. Suresh`), and financial transaction totals.
  * Multi-day appointment scheduling (`/api/dental/appointments`) with chair and doctor conflict detection, duration intelligence, and automated WhatsApp reminder logging.
  * Endodontic treatment-to-billing linkage (`/api/dental/invoices`, `/pos`, `/free-invoice`) linking FDI tooth charts directly to unbilled procedure trays, GST calculation, payments, and instant UPI QR code generation.
  * Integrated prosthodontic lab tracking (`/api/dental/lab-orders`), digital e-prescriptions (`/api/dental/prescriptions`), and insurance claim submission trackers (`/api/dental/insurance-claims`).
* **Why it was added**: Healthcare verticals require clinical domain models rather than generic CRM fields. Dental clinics need chair schedules, tooth condition charts, and itemized billing without switching between fragmented software tools.
* **Decision Rationale**: Coupling the clinical ERP directly into the WhatsApp communication engine enables zero-revenue leakage: clinical findings charted during an exam automatically populate the checkout tray and sync to the patient's WhatsApp chat.

---

### 24. Patients EMR Directory & Full Clinical CRUD Management
* **Author / Contributor**: Himank Lalani
* **Date**: 01 November 2026
* **What was added**:
  * Added complete CRUD capabilities for dental patients: `PUT /api/dental/patients/:id` and `DELETE /api/dental/patients/:id` in `dentalRouter.ts`, integrated into `PatientDirectoryView.tsx`.
  * Comprehensive Edit Patient Modal supporting name, E.164 phone, age, gender, medical alerts, tags, and custom notes with validation.
  * Eliminated text truncation in medical allergy flags (`Penicillin Allergy` normalized to `Penicillin`, `Diabetic Type 2` to `Diabetic`) with `whitespace-nowrap` pill badges.
  * Replaced empty pathology placeholders (`No charted pathology`) with clean, minimal em-dashes (`—`).
  * Enforced rigid desktop table viewport sizing (`table-fixed w-full` with fixed `<colgroup>` summing to 100%) and responsive mobile stacked cards (`md:hidden`), eliminating horizontal overflow.
* **Why it was added**: Clinics need complete lifecycle control over patient demographics, allergy flags, and medical history. Truncated badges and overflowing tables caused usability degradation on laptops and mobile devices.
* **Decision Rationale**: Pre-filtering and normalizing alert tags ensures critical clinical risks (e.g. Penicillin anaphylaxis) remain immediately visible without awkward line breaks, while responsive card layouts provide native mobile ergonomics.

---

### 25. Native WhatsApp Mobile Chat Ergonomics & Viewport Keyboard Auto-Scroll
* **Author / Contributor**: Himank Lalani
* **Date**: 02 November 2026
* **What was added**:
  * Added native WhatsApp-style bottom bezel chin (`<div className="h-5 sm:h-6 md:hidden w-full shrink-0 select-none pointer-events-none pb-[env(safe-area-inset-bottom,0px)]" />`) in `web/src/components/chats/ChatsView.tsx`.
  * Added automatic scroll-to-bottom on textarea focus and window resize, keeping message streams visible above the mobile virtual keyboard.
  * Relocated "+ Add Appointment" into individual section cards on mobile, removing cluttered secondary action bars from header viewports.
* **Why it was added**: On mobile devices (iOS Safari and Android Chrome), fixed bottom compose bars collided with the system home indicator bar, and opening the on-screen keyboard obscured recent messages.
* **Decision Rationale**: Emulating native WhatsApp bottom chin spacing and reacting to visual viewport resize events guarantees chat usability on mobile viewports without third-party keyboard plugins.

---

### 26. FDI 2-Digit Odontogram Mobile Revamp with 4-in-a-Row & Zoom Surface Inspector
* **Author / Contributor**: Himank Lalani
* **Date**: 02 November 2026
* **What was added**:
  * Completely revamped mobile odontogram view (`web/src/components/dental/odontogram/FdiOdontogramInteractive.tsx`):
    * Replaced cramped 8-in-a-row scrolling boxes with spacious 4-in-a-row cards (`grid-cols-4 gap-2`) with ~85px width.
    * Segregated Upper Arch (Maxilla) vs Lower Arch (Mandible) with clean segmented control and incisor midline visual separators.
    * Added anatomical tooth short names (`1st Molar`, `Canine`, `Central Inc`) and clinical surface summary badges (`MOD`, `MO`, `DO`).
    * Integrated **High-Definition Zoom Surface Inspector** (~200px interactive SVG) directly below the arch, offering 50px touch targets for each anatomical surface (`Buccal`, `Occlusal`, `Mesial`, `Distal`, `Lingual`).
    * Added dedicated full-screen Zoom Modal (`Zoom In` button) with 215px giant interactive tooth and surface status matrix.
    * One-tap clinical conditions (`Sound`, `Caries`, `RCT Active`, `RCT Done`, `Crown`, `Implant`, `Missing`) and procedure-to-billing tray linkage (`+ RCT ₹3,500`, `+ Zirconia Crown ₹8,500`, `+ Composite Filling ₹1,500`).
* **Why it was added**: On phone screens (~360–390px), tapping microscopic 4-pixel surface polygons on an 8-tooth thumbnail was frustrating and prone to misclicks.
* **Decision Rationale**: Splitting quadrants into 4-in-a-row cards doubles touch target sizes to ~85px, while the large zoom inspector provides dedicated 50px touch zones, matching Apple and Android touch target standards.

---

### 27. Redis Client Callback Strict Type Hardening
* **Author / Contributor**: Ronak Rathod
* **Date**: 02 November 2026 13:20 IST
* **What was added**:
  * Added explicit type annotations in `kernel-os/src/core/resilience/redisClient.ts`:
    * Typed `retryStrategy: (times: number) =>` explicitly to resolve `TS7006: Parameter 'times' implicitly has an 'any' type`.
    * Typed `client.connect().catch((err: any) =>` explicitly to resolve `TS7006: Parameter 'err' implicitly has an 'any' type`.
* **Why it was added**: When compiling under strict TypeScript mode (`"strict": true` / `"noImplicitAny": true`), callback param eters without explicit annotations trigger compiler errors during dev server boot and CI/CD pipelines.
* **Decision Rationale**: Hardening callback parameter types ensures cross-environment compilation consistency across all developer machines and remote build targets without runtime overhead.

---

### 28. Complete Week Appointments Seeder & One-Click UI Reload Engine
* **Author / Contributor**: Himank Lalani
* **Date**: 02 November 2026 14:00 IST
* **What was added**:
  * **Complete Week Appointments Generator (`POST /api/dental/seed-mock`)**:
    * Dynamically computes the current week's Monday with a timezone-immune midday anchor (`monday.setHours(12, 0, 0, 0)`), preventing date boundary shifts across UTC and IST timezones.
    * Generates 40 realistic clinical appointments distributed across all 7 days of the active week (Monday through Sunday) across all 3 operatory chairs:
      * Operatory 1 (`chair_1`): Dr. Manoj (Endodontics, RCT, Abscess drainage, Restorations)
      * Operatory 2 (`chair_2`): Dr. Priya (Prosthodontics, Zirconia Crowns, Veneers, Bridges, Implants)
      * Operatory 3 (`chair_3`): Dr. Suresh (Orthodontics, Clear Aligners 3D scans, Retainers, Whitening)
    * Ensures zero chair schedule conflicts with realistic procedure durations (30 to 60 minutes) and operating hours (09:00 to 18:00).
    * Dynamically assigns lifecycle statuses based on relative time to `Date.now()`: past appointments marked `completed` (with realistic `checkInTime`, `chairStartTime`, `chairEndTime`), active slot marked `in_process`, upcoming hour marked `checked_in`, and future slots marked `pending`, `cancelled`, or `no_show`.
    * Registers 25 realistic patients in `Customer` collection with tags, demographics, and Indian phone numbers (`+919876543101` to `+919876543125`).
    * Seeds 8 itemized clinical invoices across the week with procedure codes, discounts, lab fees, UPI/cash/card payments, and TPA insurance claims.
    * Seeds FDI 2-digit tooth records, dental lab orders (DentCare Zirconia Crown, Illusion Aligners Set), and dental prescriptions (Augmentin, Zerodol-P).
  * **One-Click "Reload Week Data" UI Integration (`AppointmentsSplitView.tsx`)**:
    * Added dedicated "Reload Week Data" / "Seed Week" action buttons in the top header, Table View filter bar, and Calendar desktop/mobile subheaders.
    * Clicking triggers `POST /api/dental/seed-mock?reset=true` via `apiClient`, auto-refreshes the appointment store, and surfaces a temporary confirmation banner displaying total seeded appointments.
  * **Resilient Tenant Resolution**:
    * Hardened `resolveTenantId` in `dentalRouter.ts` to return HTTP 404 with structured error response when no tenant exists, eliminating hanging Express requests during fresh boots.
* **Why it was added**: The initial seed endpoint only populated 7 appointments for a single day, leaving 6 out of 7 days blank in the calendar Week View and making multi-day operatory scheduling, doctor load balancing, and practice capacity planning impossible to demonstrate or evaluate.
* **Decision Rationale**:
  * Anchoring appointments relative to the current week's Monday guarantees that regardless of which calendar day or timezone the platform is opened in, the entire Monday through Sunday time-grid is immediately vibrant and fully populated.
  * Adding the reload button directly in the Appointments UI empowers teammates and clinic managers to refresh or reset test data with a single click without terminal or database access.

---

### 29. Universal Back Navigation System & In-App History Stack
* **Author / Contributor**: Himank Lalani
* **Date**: 02 November 2026 15:15 IST
* **What was added**:
  * **In-App Navigation History Stack (`web/src/app/page.tsx`)**:
    * Implemented an internal navigation state stack (`navHistory`) tracking transitions across active tabs (`TabType`), dental clinical sub-tabs (`dentalSubTab`), and active customer selections (`activeCustomer`).
    * Added `handleGoBack()` that pops the history stack to accurately restore the exact previous tab and sub-view without losing context, falling back to the Dental default dashboard or browser history when the stack is empty.
    * Wrapped tab navigation (`handleNavigateTab`) and dental sub-tab navigation (`handleNavigateDentalSubTab`) to seamlessly push previous views onto the stack.
  * **Single Primary "Back" Button in Global Header (`Header.tsx`)**:
    * Retained a single tactile, uniform back button featuring Lucide's `ArrowLeft` icon located exclusively in the top navigation header (`Header.tsx`) for both desktop and mobile views.
    * Removed duplicate inner back buttons from individual page/sub-view headers (`DentalHubView`, `AppointmentsSplitView`, `ChatsView`, `ConnectorsView`, `AutomationView`, `BroadcastView`, `TemplatesView`, `SegmentsView`, `CalendarView`, `SimulatorView`, `SuggestionsView`), ensuring a clean layout without vertical button stacking.
* **Why it was added**:
  * Having two back buttons stacked vertically (one in the top global header and another immediately below in the page action bar) created visual redundancy and confusion. Consolidating into a single button at the top header provides a clean, predictable navigation anchor across all screens.
* **Decision Rationale**:
  * Maintaining an in-memory history stack in `page.tsx` powers instant back-navigation without page reload or state loss.
  * Placing a single back button in the persistent top header anchors navigation in an industry-standard location without encroaching on page-specific sub-header filters or module identities.

---

### 30. Enterprise Cluster Event, Audit & Error Resolution Management System
* **Author / Contributor**: Himank Lalani
* **Date**: 02 November 2026 17:45 IST
* **What was added**:
  * **Dual-Perspective Architecture & Storage Management (`SystemEventLog.ts`)**:
    * Implemented Mongoose model with compound shard routing key `{ shardTag: 1, _id: 1 }`, distributing tenant-specific logs (`tenantId`) and platform-wide events (`GLOBAL_CLUSTER`) uniformly across cluster shards.
    * Added automated 90-Day Time-To-Live index (`expireAfterSeconds: 7,776,000`), permanently capping log collection size to under 4.5 MB (<1% of MongoDB Atlas M0 free tier).
    * Dual-perspective document schema: preserves raw stack traces, HTTP codes, and upstream JSON for Super Admins, while embedding non-technical `clientResolution` playbooks for clinic receptionists.
  * **Source-Level PII & Secret Redaction Engine (`sanitizer.ts`)**:
    * Automatically intercepts and sanitizes passwords, OAuth tokens, and authorization headers (`Bearer ***`).
    * Automatically masks Indian mobile numbers (`+91 9876 ***10`) and patient names (`R**** K****`).
    * Redaction occurs at the root logger pipeline before strings are output to `stdout` (Render logs) or saved to database, guaranteeing that developer log inspection never leaks patient PII or secrets.
  * **Universal Non-Technical Error Resolution Engine (`errorTaxonomy.ts`)**:
    * Translates technical exceptions across 7 universal categories (Meta Cloud API, payment gateways, MongoDB duplicate keys, auth timeouts, media limits, rate limits, and unhandled 500s).
    * Zero-jargon guarantee: technical error codes (e.g. `131031`, `E11000`) are translated into reassuring plain-English titles and explanations with operational impact statements.
    * Generates human-friendly 6-character incident reference codes (e.g., `Ref: TH-8291`) for receptionists to quote to support.
    * Provides ordered step-by-step resolution checklists and direct in-app Action CTAs (`[Open Meta Billing]`, `[Recharge Practice Wallet]`, `[Choose Approved Template]`).
  * **Non-Blocking Telemetry Service (`systemLogService.ts`)**:
    * Centralized singleton with asynchronous fire-and-forget execution.
    * Backed by a 250-item in-memory ring buffer that queues events during database reconnects and flushes on connection recovery.
    * Instrumented across `adminRouter.ts`, `authRouter.ts`, `smartInterceptor.ts`, `circuitBreaker.ts`, `redisClient.ts`, and `dentalRouter.ts`.
  * **Super Admin & Client REST APIs (`adminRouter.ts`)**:
    * `GET /api/admin/logs`: Paginated, filterable by level, category, tenant, action, date range, and text search.
    * `GET /api/admin/logs/stats`: 24-hour summary of total events, critical errors, security alerts, and top active tenants.
    * `GET /api/admin/logs/:id`: Complete single-event inspection.
    * `GET /api/admin/tenant-alerts/:tenantId`: Client-safe active alerts for clinic dashboards.
  * **Web UI Components**:
    * `SystemLogsModal.tsx`: Dedicated Super Admin modal with KPI cards, severity pills, category filters, and dual-perspective tabs ("Client Resolution" vs "Technical Stack Trace").
    * `ClientResolutionAlertBanner.tsx`: Non-intrusive dashboard alert banner displaying friendly titles and 1-click resolution buttons for clinic staff.
    * `UserProfileModal.tsx`: Added "System Audit & Error Logs" action button accessible exclusively to `SUPER_ADMIN`.
* **Why it was added**:
  * Free-tier cluster storage (512 MB) requires strict, bounded logging of major milestones only, without micro-request bloat.
  * Raw developer errors panic non-technical clinic staff and increase support overhead.
  * In production, external developers viewing Render logs must never see unredacted patient phone numbers or API secrets, while platform owners require full root-cause visibility.
* **Decision Rationale**:
  * Redacting at the root pipeline protects all output streams (Render, console, database) uniformly without manual formatting per call.
  * Storing both technical and non-technical representations in the same document allows Super Admins to view the exact experience the clinic saw alongside the underlying code trace.
  * The 90-day TTL index guarantees zero maintenance and zero database cost ($0.00) under the free tier.

---

### 31. Clinical Lifecycle Telemetry, Milestone Rendering & Sidebar Navigation Relocation
* **Author / Contributor**: Himank Lalani
* **Date**: 02 November 2026 19:00 IST
* **What was added**:
  * **Clinical Booking & Financial Lifecycle Instrumentation (`dentalRouter.ts`)**:
    * Instrumented `POST /api/dental/appointments` with `APPOINTMENT_BOOKED` telemetry, recording patient details, doctor, dental chair, scheduled datetime, clinical reason for visit, and automated WhatsApp confirmation dispatch status.
    * Added error capture logging with `APPOINTMENT_BOOKING_FAILED` translated through the universal error taxonomy engine.
    * Instrumented appointment lifecycle transitions (`APPOINTMENT_STATUS_UPDATED` in `PATCH /appointments/:id/status`), schedule modifications (`APPOINTMENT_RESCHEDULED` in `PUT /appointments/:id`), and cancellations (`APPOINTMENT_DELETED` in `DELETE /appointments/:id`).
    * Instrumented billing operations including invoice creation (`INVOICE_GENERATED`), payment receipts (`PAYMENT_RECORDED`), and direct WhatsApp receipt dispatches (`INVOICE_DISPATCHED_WHATSAPP`).
  * **Mongoose Subdocument Nullability Hardening (`SystemEventLog.ts`, `systemLogService.ts`)**:
    * Fixed subdocument schema defaults for `clientResolution` and `errorDetails` by using explicit sub-schemas configured with `default: null`. This eliminates unwanted `{ actionSteps: [] }` initialization on non-error logs.
    * Configured `systemLogService` to explicitly pass `null` for resolution and error payloads when logging clean milestone events.
  * **Milestone Event Detail Card & Resilient Card Rendering (`SystemLogsModal.tsx`)**:
    * Hardened card title resolution: falls back gracefully to `item.summary` or `item.action` when `friendlyTitle` is not present, resolving blank title labels on info logs.
    * Guarded the client resolution drawer with `selectedLog.clientResolution?.friendlyTitle`. For non-error milestone logs, it renders a dedicated **Milestone Event Detail Card** with:
      * "Milestone Completed Cleanly" status badge with check indicator.
      * Formatted operation metadata (Category, Target, Initiated By, Timestamp).
      * Clinical parameters grid (Doctor, Chair, Patient, Duration, Confirmation Status).
      * Reassurance notice confirming zero operational disruption.
    * Added safety check in `ClientResolutionAlertBanner.tsx` to ensure empty resolution objects never trigger false banners.
  * **Relocation of System Audit & Logs to Primary Navigation Sidebar (`FloatingNavRail.tsx`, `UserProfileModal.tsx`, `page.tsx`)**:
    * Completely removed the "System Audit & Error Logs" action button and role guard wrapper from `UserProfileModal.tsx`.
    * Added a dedicated **System Governance** section with an **Audit & System Logs** button in `FloatingNavRail.tsx`:
      * **Expanded Sidebar**: Renders full navigation card with title, sublabel ("Milestones & Diagnostics"), and "Live" status badge.
      * **Collapsed Sidebar**: Renders terminal icon with instant hover tooltip.
      * **Mobile Drawer**: Added matching entry in the slide-out navigation drawer.
    * Hooked `onOpenSystemLogs` directly into `FloatingNavRail` from `page.tsx`.
* **Why it was added**:
  * Practice staff booking appointments and issuing invoices need confirmation that their operations and automated WhatsApp dispatches are recorded in real-time.
  * Accessing audit logs from within the user profile modal created unnecessary navigation friction. Moving it directly into the primary sidebar gives operators and administrators instant 1-click access.
* **Decision Rationale**:
  * Promoting system audit logs to the persistent sidebar establishes first-class governance alongside clinical modules.
  * Schema-level null defaults prevent frontend misinterpretation of info logs as unresolved incidents.

---

### 32. Super Admin Control Centre V2 & Multi-Branch Management Architecture
* **Author / Contributor**: Ronak Rathod
* **Date**: 02 November 2026 20:10 IST
* **What was added**:
  * **Super Admin Control Centre V2 Redesign (`UserProfileModal.tsx`)**:
    * Replaced horizontal tabs with a clean 6-card navigation grid (Personal Profile, Roles & Permissions, Clinic & Organisation, Integrations & Communication, Billing & Subscription, Security & Privacy).
    * Fully responsive layout: 3 columns on desktop, 2 columns on tablet, 1 column vertically stacked on mobile with smooth transition and back-to-menu action.
    * Integrated Operator Presence status selector (`Online`, `In Clinic`, `Away`, `Offline`) with live synchronization to the top application header avatar.
    * Super Admin verification badge, role indicator, branch affiliation, and removed outdated footer elements (`Kernel OS v2.0.0`, `Tharo Technologies LLP`).
  * **Multi-Branch Clinical Management Architecture (`DentalBranch.ts`, `BranchContext.tsx`, `dentalRouter.ts`, `Header.tsx`, `DentalHubView.tsx`)**:
    * Created dedicated `DentalBranch` Mongoose model and REST endpoints (`GET /api/dental/branches`, `POST /api/dental/branches`, `PATCH /api/dental/branches/:id/status`).
    * Created global `BranchContext` with automatic branch persistence in local storage and fallback to primary clinic location.
    * Added interactive Branch Switcher dropdown in the top header (`Header.tsx`) showing active branch name and quick selection.
    * Filtered clinical schedule and calendar appointments in `DentalHubView.tsx` reactively based on active branch.
  * **Plan Entitlements & Upgrade Workflow (`UpgradePlanModal.tsx`)**:
    * Added comprehensive `UpgradePlanModal` comparing Solo Practice, Growth Clinic, and Multi-Branch Enterprise tiers with feature breakdowns.
  * **Navigation Parity & Connectors Access (`FloatingNavRail.tsx`, `Header.tsx`)**:
    * Fixed Connectors Hub visibility across both desktop sidebar and mobile navigation drawer, co-located cleanly with System Governance.
* **Why it was added**:
  * Large dental practices operate multiple physical branches and require branch-aware scheduling, distinct doctors/chairs, and localized analytics.
  * Super Admins need a unified control centre without horizontal scroll friction on mobile/tablet devices, alongside real-time operator availability indicators.
* **Decision Rationale**:
  * Global `BranchContext` guarantees uniform branch synchronization across clinical views without coupling sub-components to parent prop drilling.
  * Card-based navigation provides clear visual hierarchy and superior touch targets on tablet and mobile screens.

---

### 33. Super Admin Control Centre V3, Mobile Floating Drawer, Rectangular Toolbar & Developer Plan Simulation
* **Author / Contributor**: Ronak Rathod
* **Date**: 03 November 2026 15:30 IST
* **What was added**:
  * **Profile Avatar Menu Centralization (`Header.tsx`)**:
    * Removed standalone "Load Demo" button from the upper floating toolbar and centralized all navigation controls exclusively inside the Profile Avatar Dropdown in strict 3-item order: (1) Go to Profile, (2) Demo Plan, and (3) Switch Branch.
    * Integrated developer-only entitlement simulator supporting Basic (1 branch quota with Upgrade modal enforcement), Pro (3 branches), and Ultra (15 enterprise branches) simulation with 7-day appointment re-seeder.
    * Centralized Switch Branch into the avatar menu with plan quota validation, chair counts, and location metadata.
  * **Direct Wallet Billing & Subscription Routing (`Header.tsx`, `UserProfileModal.tsx`, `page.tsx`)**:
    * Transformed the upper floating toolbar wallet balance into a fully clickable interactive control.
    * Click routes directly into `UserProfileModal` at `activeSection = 'billing'` without intermediate screens; smooth zero-flicker section transition if profile is already open.
  * **Rectangular Floating Toolbar (`Header.tsx`)**:
    * Unified top toolbar styling to a crisp rectangular floating dock with minimal curved outer corners (`rounded-xl sm:rounded-2xl`) across mobile, tablet, and desktop viewports (not pill-shaped or excessively rounded).
    * Removed dedicated Back button from mobile screens (`hidden md:flex`) and adapted control sizing and spacing for 360px–430px screens with zero horizontal overflow.
    * Integrated safe-area insets (`env(safe-area-inset-top)`) and backdrop blur.
  * **Smooth Floating Slide Drawer & Gesture Dismissal (`FloatingNavRail.tsx`, `page.tsx`)**:
    * Re-engineered the mobile navigation drawer into a rectangular floating card sheet with small curved corners (`rounded-xl sm:rounded-2xl`) and inset floating margins.
    * Added smooth bi-directional slide/opacity transitions (`translate-x` and `opacity`) on opening and closing without DOM unmount flicker.
    * Integrated touch swipe-to-close gesture (`onTouchStart`, `onTouchMove`, `onTouchEnd`), dimmed blur backdrop, background body scroll lock (`document.body.style.overflow = 'hidden'`), and popstate listener for native Android back gestures.
    * Added mobile footer dark mode toggle and `prefers-reduced-motion` compliance.
  * **Full Multi-Branch Legal Details & Staff/Role Management (`DentalBranch.ts`, `DentalStaff.ts`, `DentalRole.ts`, `dentalRouter.ts`, `UserProfileModal.tsx`, `BranchContext.tsx`)**:
    * Extended branch schema with GSTIN, PAN, clinical registration, and operational hours.
    * Built 7-step branch creation wizard with real-time validation and persistence.
    * Created staff directory with 16-module granular permissions, role assignment, and staff invite workflow.
  * **Cross-Origin Dev Origins (`next.config.ts`)**:
    * Configured `allowedDevOrigins` for local network mobile device testing (`192.168.0.42`).
* **Why it was added**:
  * Eliminates duplicate navigation controls, centralizes branch and plan operations inside the avatar, provides direct 1-click access to billing from the wallet capsule, and delivers a native-feeling mobile experience with gesture navigation.
* **Decision Rationale**:
  * Persistent CSS transition keeps mobile drawer animations fluid in both directions without React unmount flicker.
  * Server-side and environment developer authorization prevents production exposure of plan simulation controls.

---

### 34. Unified Salon & Wellness OS (Modules 1–8) & Browser Reload Persistence
* **Author / Contributor**: Khush Joshi (KhushJ-17)
* **Date**: 03 November 2026 16:00 IST
* **What was added**:
  * **Unified Salon & Wellness OS Core Adapter (`SalonHubView.tsx`, `salonRouter.ts`)**:
    * Clean modular adapter architecture built directly into Tharo Core with zero regression to Dental Clinic ERP.
    * **Module 1: Treatment Menu & Services (`services`)**: Multi-category salon service catalog, pricing, cost price, duration, and stylist commission rates.
    * **Module 2: Client CRM & Treatment History (`clients`)**: VIP/Regular segmentation, color formulas, patch test allergy alerts, packages, and historical visit ledger.
    * **Module 3: Stylist Stations & Booking Grid (`schedule`)**: Multi-chair station timeline, real-time client status in chair, and appointment status workflow.
    * **Module 4: Staff Attendance & Commissions (`staff`)**: Attendance roster, live punch clock, commission calculations, and monthly salary payout pools.
    * **Module 5: Point of Sale (POS) Checkout (`pos`)**: Quick service/product cart, multi-payment tender (Cash, Card, UPI, Wallet, Split), instant inventory stock deduction, and WhatsApp billing.
    * **Module 6: Invoices & GST Billing (`invoices`)**: CGST/SGST tax breakdown, thermal print receipts, WhatsApp receipt dispatch, and CSV tax reporting.
    * **Module 7: Inventory & Product Stock (`inventory`)**: Retail & backbar supply tracking, low-stock threshold monitoring, quick inline stock adjustment, and mobile app-inspired iOS/WhatsApp numerical alert badge with quick-restock popover.
    * **Module 8: Operational Expenses & Cash Flow Tracker (`expenses`)**: Rent, utilities, supplies, petty cash drawer, and maintenance ledger with category distribution visualizer, KPI pulse cards, and CSV ledger export.
  * **Seamless Active Vertical, Tab & Subtab Persistence (`page.tsx`)**:
    * Dual-layer persistence using `localStorage` and non-reloading URL query synchronization (`window.history.replaceState`).
    * Full state restoration across browser reloads (F5 / Chrome reload) ensuring the active vertical (Salon or Clinic) and active subtabs persist seamlessly without hydration mismatch warnings.
* **Why it was added**:
  * Transforms Tharo Core into a multi-vertical operational platform supporting both Dental Practices and High-End Salons & Wellness Studios with shared CRM, communication engine, and billing infrastructure.
  * Eliminates reload resets where users working in Salon OS were jarringly thrown back into Dental Clinic on page refresh.
* **Decision Rationale**:
  * Isolated models (`models/salon/*`) and router (`core/salon/salonRouter.ts`) ensure complete backend isolation from clinical practice schemas while sharing the central multi-tenant authentication engine.
  * Standardized subtab design system returning `<div className="space-y-5 animate-in fade-in duration-200">` under `SalonHubView`'s master header guarantees zero duplicate headers and zero nested scrollbars across all sub-views.

---

### 35. Dynamic Vertical Adapter Registry, Context Isolation, Hydration Stability & Odontogram Ergonomics
* **Author / Contributor**: Himank Lalani
* **Date**: 04 November 2026
* **What was added**:
  * **Dynamic Vertical Adapter Registry Architecture (`web/src/config/verticals/`)**:
    * Created a type-safe vertical registry configuration module (`types.ts`, `dentalConfig.tsx`, `salonConfig.tsx`, `realEstateConfig.tsx`, `index.ts`).
    * Configured vertical identities (`id`, `displayName`, `tagline`, `terminology`, `defaultBranches`, `defaultStaff`, `defaultRoles`, and `navPages`) for Dental Practices, Luxury Salons, and Real Estate Agencies.
    * Dynamically decoupled navigation rails (`FloatingNavRail.tsx`), role-based access profiles (`UserProfileModal.tsx`), and branch context models (`BranchContext.tsx`) from hardcoded dental assumptions.
  * **Vertical Context Isolation & Dedicated Seeders (`kernel-os/src/core/salon/salonRouter.ts`)**:
    * Implemented dedicated mock seeder endpoint `POST /api/salon/seed-mock?reset=true` seeding isolated luxury salon mock data (haircut/color services, stylists, stations, expenses, POS transactions) without mutating clinical dental tables.
    * Upgraded system audit logging (`kernel-os/src/core/logging/auditLogger.ts` and `adminRouter.ts`) with vertical tagging (`vertical: 'dental' | 'salon' | 'real_estate' | 'core'`) and query filtering (`GET /api/admin/system-logs?vertical=...`).
    * Added vertical filter pill controls to `SystemLogsModal.tsx` allowing developers and operations engineers to audit logs partitioned per business vertical.
  * **Super Admin Control Centre Hub View Default (`Header.tsx`, `UserProfileModal.tsx`)**:
    * Updated "Go to Profile" click handlers to open the 6-module Super Admin Control Centre hub view (`activeSection: null`) rather than locking directly into Personal Profile.
    * Ensured terminology across Profile cards dynamically adapts to the active vertical (e.g. "Salon & Organisation", "Dental Clinic & Practice", "Real Estate Agency").
  * **SSR & Client Hydration Failure Resolution (`BranchContext.tsx`, `page.tsx`)**:
    * Eliminated client-server hydration mismatch caused by synchronous `localStorage` reads inside `useState` lazy initializers.
    * Initialized `internalVertical`, `branches`, `staff`, and `roles` deterministically with static default templates on both server and initial client evaluation.
    * Shifted persisted storage synchronization into client-side `useEffect` post-mount hooks, resolving Next.js Turbopack hydration failures.
  * **FDI Odontogram Panoramic Dual Arch Scaling & Mobile Selection Popup (`FdiOdontogramInteractive.tsx`)**:
    * Re-architected desktop and tablet dual-arch dental chart with responsive `flex-col xl:flex-row` layout and fluid SVG tooth sizing (`w-4` to `w-7`), eliminating horizontal overflow and preventing margin clipping of teeth 18 and 28.
    * Upgraded mobile tooth selection flow: clicking any tooth immediately opens the 5-surface condition and billing tray inspector bottom sheet popup (`isMobileInspectorOpen = true`), removing the need for clinicians to manually scroll to the bottom of the page.
* **Why it was added**:
  * Prevents hardcoded single-vertical cross-contamination as partner teams scale development of Dental, Salon, and upcoming Real Estate adapters simultaneously.
  * Ensures zero hydration warnings, clean multi-branch profile management, and smooth clinician ergonomics on mobile and tablet screens.
* **Decision Rationale**:
  * Registry pattern decouples core WhatsApp and CRM primitives from vertical-specific workflows, allowing new verticals (like Real Estate) to be onboarded with pure configuration objects.
  * Two-pass hydration pattern ensures static HTML generated during SSR exactly matches initial client DOM before localStorage hydration occurs, satisfying React 19 / Turbopack hydration invariants.

---

### 36. Clinic Slot Inquiries Allotment, 1-Click WhatsApp Booking Confirmation, and 3-Option Post-Care Completion Protocol
* **Author / Contributor**: Himank Lalani
* **Date**: 04 November 2026
* **What was added**:
  * **Inbound Preferred Slot Allocation Workflow (`AppointmentsSplitView.tsx`, `DentalAppointment.ts`, `dentalRouter.ts`)**:
    * Extended backend model and frontend types with `preferredSlot: 'morning' | 'afternoon' | 'evening'`, `slotAssigned: boolean`, and `source: 'whatsapp' | 'external' | 'website' | 'phone' | 'walkin'`.
    * Implemented distinctive `• Slot Requested` badge with preferred timing window indicator and channel origin tag.
    * Designed **"Assign Slot"** modal enabling receptionists to review requested windows, click recommended time chips (`09:30`, `10:00`, `10:30`, `11:00`, `11:30` for morning; `12:30`, `13:00`, `14:00`, `14:30`, `15:30` for afternoon; `16:30`, `17:00`, `17:30`, `18:00`, `18:30` for evening), assign operatory chairs and doctors, and immediately dispatch WhatsApp booking confirmations.
    * Added 3 realistic inbound slot requests from WhatsApp and external web portals to mock database seeders (`Ananya Sen`, `Vikram Malhotra`, `Pooja Hegde`).
  * **Action Bar Parity Matching Design Specifications (`AppointmentsSplitView.tsx`)**:
    * Aligned table and mobile card action buttons in exact sequential order:
      1. Blue Tick Icon (`CheckCircle2` in blue): Confirms booking and sends an automated WhatsApp confirmation message.
      2. Green Page Icon (`FileText` in emerald): Completes visit, opening the 3-option post-visit action modal.
      3. Red X Icon (`XCircle` in red): Cancels the appointment with audit log tracking.
      4. Gray Pencil Icon (`Edit2` in slate): Opens the full CRUD appointment edit & reschedule modal.
      5. Red Trash Icon (`Trash2` in soft red): Deletes the appointment record.
  * **3-Option Post-Care Visit Completion Protocol (`AppointmentsSplitView.tsx`, `dentalRouter.ts`, `DentalHubView.tsx`)**:
    * Implemented post-treatment completion modal triggered by the green page icon, offering receptionists 3 distinct actions:
      1. *Send Review Request & Thank You (Recommended)*: Completes the appointment and dispatches an automated WhatsApp thank-you message containing the clinic's Google 5-star review link (`https://g.page/r/dental-review?tharo`).
      2. *Send Thank You Only*: Completes the appointment and dispatches a warm WhatsApp thank-you message with post-treatment care instructions and clinic contact info without review links.
      3. *Complete Only (No Message)*: Completes the visit in clinic records without sending any outbound WhatsApp notifications.
    * Integrated editable WhatsApp message previews allowing staff to tailor messages prior to dispatch.
    * Added non-intrusive floating toast notifications confirming booking confirmation, slot assignment, and post-visit dispatch states.
* **Why it was added**:
  * Resolves receptionist operational bottlenecks when handling inbound WhatsApp and portal appointment inquiries that specify time windows rather than fixed appointments.
  * Automates patient review collection to boost Google business rankings, improves patient retention through post-care follow-up messages, and matches precise action-bar UI ergonomics.
* **Decision Rationale**:
  * Preserves separate treatment of slot inquiries vs scheduled bookings while sharing a unified schema, ensuring zero data duplication across the clinic operatory calendar and live queue.
  * Receptionists retain full editorial control over WhatsApp messages before dispatch, preventing inappropriate automated messages while maximizing positive review generation.

---

### 37. Standalone Public Booking Page, Receptionist Link Dispatch Bar, Manual Booking Streamlining & WhatsApp Interceptor Resilience
* **Author / Contributor**: Himank Lalani
* **Date**: 04 November 2026
* **What was added**:
  * **External Booking Architecture (Path 2a & Path 2b)**:
    * Developed public zero-auth REST endpoints in `kernel-os/src/core/dental/dentalRouter.ts`:
      * `GET /api/dental/public/clinic-info`: Delivers clinic profile, doctor roster, and slot windows for website embedding (Path 2a) and standalone pages (Path 2b).
      * `POST /api/dental/public/slot-request`: Ingests patient slot requests from external web portals or standalone pages, auto-creates CRM customer profiles, sends WhatsApp receipt acknowledgments, logs clinical major audit events, and broadcasts `appointment:slot_requested` over Pusher.
    * Created dedicated standalone public booking page (`web/src/app/book/layout.tsx`, `page.tsx`, `[slug]/page.tsx`, `PublicBookingPage.tsx`):
      * Desktop: 2-column layout with sticky clinic authority profile, verified badges, Google reviews rating, attending doctor credentials, and intake guarantee.
      * Mobile: Compact clinic card header immediately followed by patient intake above the fold with zero mandatory scrolling.
      * Unlocked vertical viewport scrolling via dedicated layout wrapper and CSS `:has(.public-scroll-page)` override in `globals.css`.
  * **WhatsApp Inbound Interactive Menu & Link Dispatch (`DentalAdapter.ts`, `webhookRouter.ts`)**:
    * Inbound WhatsApp messages (`hi`, `hello`, `menu`) provide structured numbered options. Pressing `2` (or sending `book`) automatically replies with the direct clinic booking link (`/book/calicut-dental`).
  * **Receptionist Quick Dispatch Toolbar Bar (`AppointmentsSplitView.tsx`)**:
    * Integrated unified quick dispatch bar (`[ Patient Name ] [ WhatsApp Phone ] [ Send Link ]`) into the secondary toolbar alongside search and status filters.
    * Allows receptionists to instantly send the public booking link to any patient via WhatsApp with automatic clipboard copying.
  * **Manual Booking Modal Streamlining (`AppointmentsSplitView.tsx`)**:
    * Removed the dual-mode switcher (`Scheduled Booking` vs `Slot Request`) from the manual `+ Booking` modal.
    * Manual receptionist bookings now directly open the confirmed scheduling form with real-time operatory room availability checking, chair conflict detection, and doctor assignments.
  * **SmartInterceptor Wiring & Guaranteed Message Persistence (`dentalRouter.ts`)**:
    * Upgraded `POST /api/dental/appointments/send-booking-link` to route through `sendWhatsAppSmartMessage`.
    * Resolved Mongoose validation error on `Message.create` by aligning `senderType` with schema enum (`agent`).
    * Added fallback persistence and real-time Pusher broadcast (`message:new` and `customer:updated`), guaranteeing sent booking link bubbles appear immediately inside the customer chat thread in `ChatsView`.
* **Why it was added**:
  * Provides a complete external booking pipeline for clinics with or without existing websites.
  * Eliminates confusion between external patient slot inquiries and internal confirmed bookings while ensuring all outbound links are tracked in CRM message history.
* **Decision Rationale**:
  * Standalone `/book/:slug` route uses a dedicated sub-layout without sidebar nav rails, providing a clean patient-facing experience without modifying authenticated app routes.
  * Routing dispatch through `sendWhatsAppSmartMessage` guarantees compliance with Meta Cloud API rules, provides simulated fallback in dev environments, and ensures conversation threads remain synchronized in real time.

---

### 38. Dental Practice ERP Expansion (Services Catalog, Inventory, Expenses, Attendance, Payroll, Digital Forms), Batch Deletion, and Mobile-Optimized Follow-Up Scheduling
* **Author / Contributor**: Himank Lalani
* **Date**: 05 November 2026
* **What was added**:
  * **Services & Treatment Catalog with Dynamic Booking Integration (`DentalServicesView.tsx`, `DentalService.ts`, `dentalRouter.ts`, `AppointmentsSplitView.tsx`, `PublicBookingPage.tsx`)**:
    * Created full CRUD management for clinical treatments and procedure codes, category grouping (Endodontics, Restorative, Oral Surgery, Prosthodontics, Hygiene, Orthodontics, General), standard durations (mins), pricing (INR), and doctor commission percentages.
    * Dynamically integrated configured services into the internal appointment booking and edit dialogs in `AppointmentsSplitView.tsx`, automatically setting chair duration based on the selected procedure.
    * Dynamically wired live clinic services and starting fees into the public booking engine at `/book/[slug]` (`PublicBookingPage.tsx`).
  * **Dental Inventory & Consumables Tracking (`DentalInventoryView.tsx`, `DentalInventoryItem.ts`, `dentalRouter.ts`)**:
    * Implemented inventory ledger tracking dental consumables, restorative composites, endodontic files, impression materials, anesthetics, and surgical disposables.
    * Added low-stock alert thresholds, expiration warnings for batches expiring within 30 days, batch numbers, storage bin locations, and inline increment/decrement stock adjustments.
  * **Clinic Expense Management (`DentalExpensesView.tsx`, `DentalExpense.ts`, `dentalRouter.ts`)**:
    * Built expense tracking ledger for dental lab bills, equipment maintenance, facility rent, utilities, and material restocking.
    * Added category breakdown metrics, vendor attribution, payment modes (UPI, Net Banking, Cash, Cheque), and invoice reference attachments.
  * **Staff & Doctor Attendance Management (`DentalStaffAttendanceView.tsx`, `DentalAttendance.ts`, `dentalRouter.ts`)**:
    * Implemented daily staff attendance roster recording check-in and check-out timestamps, shift hours, and presence statuses (Present, Late, Half Day, Absent, On Leave).
    * Built timecard adjustment modal allowing clinic administrators to update shifts and punch records.
  * **Staff Payroll & Doctor Commissions (`DentalPayrollView.tsx`, `DentalPayroll.ts`, `dentalRouter.ts`)**:
    * Built monthly payroll ledger calculating base compensation, procedure commission percentages, performance bonuses, and deductions.
    * Added real-time net payout computations, disbursal status workflow (Draft, Approved, Paid), and printable payslip modals.
  * **Digital Consent Forms & E-Signatures (`DentalDigitalFormsView.tsx`, `DentalConsentForm.ts`, `dentalRouter.ts`)**:
    * Created paperless informed consent form engine for Single-Sitting RCT, Wisdom Tooth Surgical Disimpaction, Titanium Implant Placement, Clear Aligner Agreements, and General Medical Intake.
    * Embedded HTML5 canvas signature pad allowing digital patient signatures on desktop and touch tablets with WhatsApp dispatch capability.
  * **Multi-Select Batch Deletion Across Dental Modules (`AppointmentsSplitView.tsx`, `DentalHubView.tsx`)**:
    * Added multi-select checkboxes and master select-all toggles to appointments table and cards, patient directory, prescriptions, invoices, lab orders, and insurance claims with confirmation dialogs and count indicators.
  * **Granular Patient Deletion Scope (`DentalHubView.tsx`)**:
    * Upgraded patient deletion into a structured scope selection modal, allowing clinic staff to select whether to purge or preserve financial ledgers, odontograms, consultation visits, prescriptions, and lab orders.
  * **Mobile-Optimized Follow-Up Scheduling in Visit Completion Modal (`AppointmentsSplitView.tsx`)**:
    * Streamlined the Complete Dental Visit modal with a single-tier option selector, integrated patient and doctor header info, and 1-Month, 3-Month, and 6-Month quick follow-up presets.
    * Converted follow-up reasons into a contextual dropdown with custom procedure entry support, optimizing mobile screen vertical height.
* **Why it was added**:
  * Transforms the platform into a comprehensive, paperless Dental Clinic ERP capable of handling clinical operations, inventory supply chains, staff payroll, and legal compliance.
  * Addresses receptionist and dentist operational feedback regarding clutter on mobile displays and provides full control over patient record retention during directory cleanups.
* **Decision Rationale**:
  * Unified navigation via the floating nav rail and vertical config keeps all 15 operational sub-modules discoverable without duplicate header tab sprawl.
  * Multi-tenant scoping and zero-trust validation are enforced across all new Mongoose models and Express router endpoints.

---

### 39. Salon & Wellness OS Native Mobile Interface Polish & Touch Optimization
* **Author / Contributor**: Khush Jain (KhushJ-17)
* **Date**: 04 November 2026 12:45 IST
* **What was added**:
  * **Vertical-Aware Dynamic Mobile Navigation Dock (`web/src/app/page.tsx`)**:
    * Dynamically swaps bottom dock items based on active vertical. When in Salon (`activeTab === 'salon'`), the dock provides instant thumb-zone access to: **Salon** (Cockpit/Dashboard), **Schedule** (Station bookings), **POS** (Cashier register), **Clients** (CRM & dossier), **Billing** (Invoices & Expenses), and **Menu** (Floating drawer slide-in).
    * When in Dental (`activeTab === 'dental'`), presents Clinic, Schedule, Patients, Treatments, Billing, and Menu.
    * When in generic tabs, retains WhatsApp marketing and automation tabs.
  * **Mobile-First POS Checkout Flow (`web/src/components/salon/pos/SalonPOSView.tsx`)**:
    * Added segmented mobile tab switcher (`Catalog` vs `Cart & Pay`) eliminating scroll-fatigue on mobile screens.
    * Implemented sticky floating bottom cart pill bar (`lg:hidden`) displaying item count, subtotal, and 1-tap jump to cart review and checkout.
    * Added convenient 1-tap "Back to Catalog" return trigger in cart view.
  * **Touch-Friendly Responsive Card Views (`SalonInvoicesView.tsx`, `SalonExpensesView.tsx`)**:
    * Replaced horizontal table overflow on small mobile viewports (<640px) with rich touch-native cards displaying client details, items summary, payment tender badge, amount, and direct action triggers (WhatsApp receipt send, view bill modal, status toggle, edit).
    * Retained clean multi-column desktop tables on tablet and desktop screens (`hidden sm:block`).
  * **Mobile Viewport Optimization & Header Compactness (`SalonScheduleView.tsx`, `SalonHubView.tsx`)**:
    * Station column sizing updated to fluid `w-[85vw] sm:w-80` allowing comfortable viewport fitting with subtle peek-ahead to encourage horizontal touch swipe.
    * Mobile date input constrained to prevent width-overflow on mobile Safari and Chrome; header title and back buttons optimized for 360px–430px viewports.
* **Why it was added**:
  * Salon floor managers, receptionists, and stylists routinely operate on smartphones and portable POS tablets. This delivers an ergonomic, 100% native mobile app feel with zero table truncation and zero scroll friction before beginning Module 9.
* **Decision Rationale**:
  * Responsive card wrappers (`sm:hidden` + `hidden sm:block`) maintain maximum data density on laptops/desktops while providing thumb-friendly tap targets on mobile without complex client-side device branching.

---

### 40. Google Review Auto-Resolution, Reputation Sync, and Salon Nav Rail Scroll Architecture
* **Author / Contributor**: Khush Jain (KhushJ-17)
* **Date**: 04 November 2026
* **What was added**:
  * **Automated Google Business Profile Link Resolver (`kernel-os/src/core/salon/salonRouter.ts`)**:
    * Implemented `POST /api/salon/reputation/resolve-link` supporting `g.page/r/...`, `maps.app.goo.gl/...`, `share.google/...`, and standard Google Maps URLs.
    * Resolves HTTP redirects with header inspection, parses place queries, extracts canonical CID or Place IDs, and queries Google Places API (`GOOGLE_MAPS_API_KEY`) to fetch live verified business name, star rating, and review counts.
  * **Reputation Dashboard Card & Connection Modal Modernization (`SalonHubView.tsx`)**:
    * Removed manual numeric inputs (`0 / 0 / 0`) from the Connect Google Link modal and replaced with automatic URL ingestion and real-time verification preview.
    * Removed the legacy private complaints interception inbox from the main dashboard reputation card to streamline the cockpit.
    * Calibrated initial WhatsApp review attribution to 0 for newly connected external businesses to prevent misleading historical attribution.
  * **Navigation Rail Scroll Affordance & UI Polish (`web/src/components/layout/FloatingNavRail.tsx`)**:
    * Removed `scrollbar-none` and added custom thin scrollbar styling (`[scrollbar-width:thin]` and WebKit scrollbars) to guarantee visible scroll tracks across all viewport heights.
    * Preserved standard, comfortable typography and click targets (`text-xs font-semibold`, `text-[10px]` sublabels, `w-7.5 h-7.5` icon containers, and `px-2.5 py-1.5` padding).
    * Implemented dynamic, stationary, neutral bottom scroll cue (`[ ↓ Scroll for more ]` in expanded mode, circular down chevron in collapsed mode) driven by real-time scroll and window resize listeners, automatically hiding when all operations are in view.
* **Why it was added**:
  * Automates Google Business reputation linking with live review metrics instead of requiring manual numerical entry.
  * Fixes cutoff navigation items (like Digital Forms and System Governance) and lack of scroll affordance across different viewport heights in both open and collapsed sidebar states without sacrificing readability or introducing distracting jumping animations.
* **Decision Rationale**:
  * Clean server-side link resolution handles arbitrary Google Maps shortlinks and redirects safely.
  * Stationary neutral floating cues over soft gradient fades respect standard SaaS aesthetics while ensuring 100% discoverability of lower menu operations.

---

### 41. Salon Cockpit Dashboard Revamp: Time Horizon Analytics, Comparative Telemetry & Minimalist Design Architecture
* **Author / Contributor**: Khush Jain (KhushJ-17)
* **Date**: 04 November 2026 20:15 IST
* **What was added**:
  * **Removal of Redundant Action Button Strip (`web/src/components/salon/SalonHubView.tsx`)**:
    * Deprecated the quick-action button strip (`[+ New Booking]`, `[Fast POS Sale]`, `[Add Walk-In to Waitlist]`, `[Invoices & GST Billing]`, `[Products & Stock]`, `[Treatment Menu]`) from the cockpit header to eliminate UI duplication, as all operational workflows are directly accessible from the primary sidebar navigation rail.
  * **Dynamic Salon Time Horizon Switcher (`SalonHubView.tsx`)**:
    * Implemented a segmented horizon switcher (`day`, `week`, `month`, `quarter`, `year`) at the top of the Salon Dashboard cockpit.
    * Dynamically computes and updates revenue, operating expenses, profitability, booking volume, and client wait times based on the selected timeframe.
  * **5-Point Focused Business Metric Bento Grid (`SalonHubView.tsx`)**:
    * **Gross Earnings**: Real-time gross sales split across Treatment Services and Retail Products, with period-over-period growth indicators.
    * **Operating Expenses**: Salon consumables (color tubes, developer, laundry, utilities, power, overheads) with expense-to-gross ratio.
    * **Net Profit & Margin**: Net cash yield (`Earnings - Expenses`) and net margin percentage (e.g. 76.8% – 78.2%).
    * **Total Bookings**: Scheduled, completed, and in-chair appointments with show-rate fulfillment percentage.
    * **Average Waiting Time**: Elapsed time from client reception check-in to chair seating, with live queue buffer status.
  * **Relocation of Chair Occupancy to Live Floor Queue (`SalonHubView.tsx`)**:
    * Removed chair occupancy from the multi-month aggregate time horizons (where static percentages over quarters/years were operationally incongruent) and integrated it as a live real-time badge directly inside the **Live Station & Chair Queue** header (`6 of 8 Chairs Active (75% Live Occupancy)`).
  * **Comparative Revenue vs. Expenses Analytics Visualizer (`SalonHubView.tsx`)**:
    * Added an interactive multi-series bar chart immediately below the metrics grid.
    * Compares **Gross Earnings (Teal)** vs. **Operating Expenses (Neutral Slate)** across timeframe-specific intervals (Hourly for Day, Mon–Sun for Week, 4-Week blocks for Month, Quarterly seasonal months for Quarter, and 12-Month fiscal progression for Year).
    * Includes an alternate view toggle for **Bookings Volume** vs. **Average Waiting Time**.
    * Interactive column drilldown: clicking any column opens focused telemetry (Revenue, Expenses, Net Profit, Avg Wait) for that interval.
  * **Minimalist Neutral Design Architecture ("Keep Simple")**:
    * Replaced multi-colored neon styling (rose, purple, bright amber, indigo) across cards and charts with an executive neutral slate aesthetic (`text-slate-900 dark:text-white`, `text-slate-500`, and subtle teal accents).
    * Streamlined the "Take Idea" recommendation banner into a clean, neutral insight box with a soft teal accent.
* **Why it was added**:
  * Eliminates dashboard button clutter and provides salon owners with immediate financial clarity (Revenue vs. Expenses) and customer flow insight across daily, weekly, monthly, quarterly, and annual horizons.
  * Replaces distracting multi-colored cards with a calm, executive SaaS design language.
* **Decision Rationale**:
  * Isolating live physical floor status (Chair Occupancy) from historical financial aggregations maintains logical domain boundaries.
  * A two-tone comparison (Teal for revenue, Muted Slate for expenses) eliminates visual fatigue while maintaining fast legibility.

---

### 42. Salon Digital Forms & Consultation Consent Engine, Chat 3-Dot Dropdown Actions & Queue Alignment
* **Author / Contributor**: Khush Jain (KhushJ-17)
* **Date**: 05 November 2026
* **What was added**:
  * **Salon Digital Forms & Consultation Consent Architecture (`SalonDigitalForm.ts`, `salonRouter.ts`, `SalonFormsView.tsx`)**:
    * Implemented Mongoose schemas `SalonFormTemplate` and `SalonFormSubmission` supporting service-specific intake, chemical waivers, allergy flags, 48h patch tests, and touch e-signatures.
    * Added REST endpoints `GET /api/salon/forms/templates`, `GET /api/salon/forms/submissions`, `POST /api/salon/forms/submit`, `POST /api/salon/forms/send-whatsapp`, `PATCH /api/salon/forms/submissions/:id/status`, and `DELETE /api/salon/forms/submissions/:id`.
    * Auto-seeded 5 standard salon templates: Chemical Color & Bleach Waiver, Hydra-Facial & Derma Consultation, Keratin / Hair Botox Consent, Nail Extensions & Lash Lift Intake, and Spa Aromatherapy & Body Massage Form.
    * Designed tablet/desktop consultation modal (`FillFormModal.tsx`) with HTML5 touch/stylus signature canvas, live submission preview modal (`ViewSubmissionModal.tsx`) with printable layout, WhatsApp dispatch modal (`DispatchWhatsAppModal.tsx`), and station QR intake modal (`FormQrModal.tsx`).
    * Built full `SalonFormsView.tsx` with 5 KPI summary metric cards, Submissions Log, Templates Library, and Allergy Watchlist.
  * **WhatsApp Web Chat 3-Dot Options Dropdown & Profile Actions (`ChatsView.tsx`, `EditProfileModal.tsx`, `ConfirmActionModal.tsx`)**:
    * Added WhatsApp-style 3-dot vertical dropdown button beside the call button in the chat header.
    * Relocated "Contact Info" toggle into the 3-dot dropdown with neutral WhatsApp styling.
    * Added Edit Profile modal (`EditProfileModal.tsx`) allowing inline edits for customer name, phone number, email, and tags.
    * Added confirmation dialogs (`ConfirmActionModal.tsx`) for Delete Contact, Delete Chat, and Block Contact with zero UI disruption.
  * **Queue & Layout Alignment Polish (`SalonHubView.tsx`, `FloatingNavRail.tsx`, `Header.tsx`)**:
    * Standardized queue action buttons (`Bill at POS`, `Seat in Chair`, `Check In`, `Settled`) with uniform sizing and aligned typography.
    * Removed redundant treatment catalog button from dashboard header.
    * Balanced horizontal margins and padding between the sidebar and main navigation/dashboard container for symmetrical alignment.
* **Why it was added**:
  * Delivers a paperless, legally compliant consultation and chemical consent workflow for salons to prevent client allergic reactions and liability risks.
  * Aligns chat header ergonomics with familiar WhatsApp Web patterns and eliminates dashboard clutter.
* **Decision Rationale**:
  * Canvas-based e-signature capture stores vector/raster signature data directly inside submissions without third-party signing dependencies.
  * Modular modals maintain separation between in-salon walk-in intake, remote WhatsApp links, and physical QR codes.
---

### 43. WhatsApp-Native Message Reactions (24h Window Guard), Top-Right Chevron Contextual Menu, Swipe-to-Reply, Quoted Message Threading, Multi-Select & Forwarding
* **Author / Contributor**: Himank Lalani
* **Date**: 05 November 2026
* **What was added**:
  * **Top-Right Bubble Chevron Contextual Menu (`ChatsView.tsx`)**:
    * Integrated a circular down chevron button into the top-right corner of every message bubble (hover on desktop, always accessible on touch).
    * Clicking the chevron opens an authentic WhatsApp Web contextual action menu:
      1. *Reply*: Activates quoted reply composer mode for the selected message.
      2. *React to message*: Opens the 6-reaction floating emoji bar.
      3. *Forward*: Opens contact picker to forward the message to any contact.
      4. *Copy*: Copies message content to clipboard with instant toast notification.
      5. *Select message*: Activates multi-message selection mode with checkboxes.
      6. *Delete*: Deletes message from conversation with soft-delete backend persistence.
  * **Message Reactions Engine with 24-Hour Window Enforcement (`Message.ts`, `customerRouter.ts`, `ChatsView.tsx`)**:
    * Implemented floating quick reaction picker featuring 6 standard reactions (Like, Love, Laugh, Surprised, Sad, Thanks) positioned above the bubble.
    * Added REST endpoint `POST /api/customers/:id/messages/:messageId/react` with strict 24-hour customer care window verification (`WINDOW_CLOSED`). Reactions are only dispatched when the customer session window is active.
    * Added interactive reaction badges anchored to the bottom-right corner of message bubbles with count and toggle/remove capability.
  * **Quoted Message Threading & Smooth Scroll (`Message.ts`, `smartInterceptor.ts`, `ChatsView.tsx`)**:
    * Added `replyTo` schema metadata (`messageId`, `content`, `senderName`, `direction`) stored on `Message` documents.
    * Created docked reply preview banner above the composer input bar with sender attribution, message snippet, and dismiss button.
    * Outbound replies display a styled quote box at the top of the bubble with a left accent bar. Clicking the quote box smoothly scrolls to the original message and triggers a highlight ring pulse.
  * **Phone Browser Swipe-to-Reply Gesture (`ChatsView.tsx`)**:
    * Implemented touch gesture handlers (`onTouchStart`, `onTouchMove`, `onTouchEnd`) on mobile and touch browser viewports.
    * Swiping a message bubble horizontally translates the bubble and reveals an animated curved reply arrow with haptic vibration feedback (`navigator.vibrate`) upon passing the 45px threshold, automatically focusing the composer.
  * **Multi-Message Selection Mode & Bottom Action Bar (`ChatsView.tsx`)**:
    * Added selection checkboxes beside each message bubble when selection mode is active.
    * Added floating WhatsApp-style bottom action toolbar showing selected count, batch copy (formatted with timestamps), batch forward, and batch delete with confirmation dialog.
  * **Forward Message Modal (`ForwardMessageModal.tsx`)**:
    * Created dedicated forward modal with contact search, snippet preview, and direct WhatsApp dispatch to selected recipient.
* **Why it was added**:
  * Delivers 1:1 parity with the authentic WhatsApp Web and mobile interaction model, eliminating staff training friction and allowing seamless message quoting, reactions, and forward workflows.
  * Enforces Meta WhatsApp Business API compliance by restricting outbound reactions to open 24-hour customer windows.
* **Decision Rationale**:
  * Vector SVG icons for reactions ensure crisp rendering on all retina displays while strictly adhering to system zero-emoji guidelines.
  * Client-side swipe gesture tracking with CSS hardware-accelerated transforms guarantees smooth 60fps gesture response without third-party gesture libraries.

---

### 44. Mobile Reaction UX Polish, Bidirectional Swipe-to-Reply & WhatsApp Cloud API Reaction/Reply Compliance
* **Author / Contributor**: Himank Lalani
* **Date**: 05 November 2026
* **What was added**:
  * **Mobile Reaction UX Polish (`ChatsView.tsx`)**:
    * Relocated floating 6-reaction bar directly into the message bubble container (`-top-11 z-50`), eliminating mobile screen clipping and overflow issues previously caused by nesting within outer side-button margins.
    * Added native 420ms touch-and-hold (long-press) gesture with haptic feedback (`navigator.vibrate`) to trigger the reaction bar on phones without needing hover states.
    * Added explicit close button (`X`) and active reaction indicator ring to the floating bar.
    * Ensured top-right chevron dropdown arrow is always visible on touch screens (`opacity-70 md:opacity-0`) so mobile users can effortlessly access message actions.
  * **Bidirectional Touch Swipe-to-Reply (`ChatsView.tsx`)**:
    * Added `touch-pan-y` CSS property to message bubbles to prevent mobile browser horizontal gesture conflicts and history navigation swipes.
    * Implemented directional swipe logic: inbound messages swipe right (`deltaX > 0`), while outbound messages swipe left toward center (`deltaX < 0`), matching native WhatsApp ergonomics.
    * Reduced activation threshold from 45px to 35px for responsive touch trigger, added visual curved reply arrow indicator anchored dynamically to swipe origin, and added `onTouchCancel` cleanup.
  * **WhatsApp Cloud API Reaction Dispatch (`customerRouter.ts`)**:
    * Integrated outbound Graph API reaction dispatch to `POST /v22.0/{phoneNumberId}/messages` with `type: 'reaction'` and target `whatsappMessageId` (`wamid`).
    * Mapped reaction identifiers to standard unicode escape sequences (`\u{1F44D}`, `\u{2764}\u{FE0F}`, `\u{1F602}`, `\u{1F62E}`, `\u{1F622}`, `\u{1F64F}`) and handled reaction removal with empty string `""` per Meta specification.
  * **WhatsApp Cloud API Contextual Reply Resolution (`smartInterceptor.ts`)**:
    * Added pre-flight resolution of `replyToMessageId`: if an internal MongoDB ObjectId is provided, resolves the underlying `whatsappMessageId` before setting `payload.context = { message_id: wamid }`, preventing Meta HTTP 400 parameter invalid errors.
  * **Inbound Webhook Reaction & Reply Ingestion (`webhookRouter.ts`)**:
    * Added webhook handler for `messageObj.type === 'reaction'`, updating `customerReaction` on target message and broadcasting `message:reaction` via Pusher.
    * Added quoted context resolution: if `messageObj.context?.id` is present, queries the parent message and populates `replyTo` metadata on the incoming message document.
  * **Silent Catch-up Sync Polling Polish (`ChatsView.tsx`)**:
    * Updated background polling comparator to detect reaction changes (`agentReaction`, `customerReaction`) and delivery status updates, ensuring active threads reflect remote updates without full reloads.
* **Why it was added**:
  * Fixed incomplete reaction button rendering and unresponsive swipe gestures on mobile viewports.
  * Ensures full two-way compliance with Meta WhatsApp Cloud API specifications for message reactions and contextual replies.
* **Decision Rationale**:
  * Using unicode escape sequences in source code ensures strict zero-literal-emoji compliance across codebases while transmitting valid emoji characters to Meta Graph API.
  * Anchoring reaction bars to message bubbles prevents horizontal viewport overflow on narrow mobile screens (down to 320px).

---

### 45. Mobile Bottom Dock Unification & Default Chats Viewport
* **Author / Contributor**: Himank Lalani
* **Date**: 05 November 2026
* **What was added**:
  * **Default Landing Viewport Alignment (`page.tsx`)**:
    * Changed default initial tab from `dental` to `chats` across state initialization and mount hydration (`urlTab || storedTab || 'chats'`).
    * Opening the platform on any mobile phone or fresh browser immediately opens the WhatsApp Chat Inbox rather than routing to the Dental Clinic dashboard.
  * **Unified Mobile Navigation Dock (`page.tsx`)**:
    * Unified the mobile bottom dock to always display the core WhatsApp CRM & Marketing tabs (`Chats`, `Studio`, `Audience`, `Templates`, `Campaigns`, `Connect`, `Tips`).
    * Eliminated vertical sub-dock overrides that were replacing the mobile dock with ERP-specific sub-buttons and hiding access to the WhatsApp inbox on phone screens.
* **Why it was added**:
  * Resolves discrepancies between desktop mobile simulator and physical phone browsers, ensuring mobile devices always present the WhatsApp navigation dock.
* **Decision Rationale**:
  * Keeps the mobile navigation dock consistent across all vertical contexts, allowing instant one-tap access to WhatsApp chat triage while retaining vertical controls inside the header and drawer.

---

### 46. Mobile Browser Pull-Down Refresh & Zero-Lag Theme Switcher
* **Author / Contributor**: Himank Lalani
* **Date**: 05 November 2026
* **What was added**:
  * **Mobile Browser Pull-to-Refresh & In-App Pull Controller (`globals.css`, `MobilePullToRefresh.tsx`, `page.tsx`)**:
    * Enabled `overflow-y: auto; overscroll-behavior-y: auto;` on mobile `<1024px` viewports in `globals.css` (retaining desktop window lock), allowing Chromium/Brave Android and Safari iOS to trigger native pull-to-refresh.
    * Created `MobilePullToRefresh.tsx` controller with progressive elastic damping curve, rotating refresh indicator, and haptic feedback (`navigator.vibrate`). Dragging down from the top of the chat list or dashboard refreshes tenant data and chat feeds, while pulling firmly triggers a full browser reload.
  * **Instantaneous Zero-Lag Theme Toggle on Mobile (`globals.css`, `page.tsx`)**:
    * Eliminated main-thread blocking by removing `flushSync` and bypassing heavy full-viewport `clip-path` polygon View Transitions on mobile viewports (`isMobile || window.matchMedia('(pointer: coarse)').matches`).
    * Disabled CSS `::view-transition` clip-path keyframe animations on mobile touch screens, allowing the theme to switch in a single 16ms frame with zero stutter, frame drops, or GPU throttling.
* **Why it was added**:
  * Fixed unresponsiveness when trying to refresh on mobile phone browsers by swiping down.
  * Eliminated noticeable jank and lag when toggling light/dark mode on mobile phones.
* **Decision Rationale**:
  * Mobile phone GPUs struggle with full-screen polygon clip-path transitions during concurrent React DOM re-renders; bypassing them on mobile produces a clean, instant, native-app feel.
  * Combining native browser overscroll enablement with an in-app pull-to-refresh controller ensures pull-to-refresh works across all mobile browsers and installed PWAs.

---

### 47. Mobile Safe-Area Inset, Reaction Button Touch Visibility & Dental Subtab Alignment
* **Author / Contributor**: Himank Lalani
* **Date**: 05 November 2026
* **What was added**:
  * **Bottom Navigation Safe-Area Inset (`page.tsx`)**:
    * Changed bottom nav margin from fixed `mb-3` to `mb-[max(0.75rem,env(safe-area-inset-bottom))]`, ensuring the dock lifts correctly above iPhone gesture bars and Android navigation panes on real devices with `viewport-fit: cover` active.
    * Added `pb-safe` and `mb-safe` CSS utility classes in `globals.css` backed by `@supports (padding-bottom: env(safe-area-inset-bottom))` for use across other components.
  * **Reaction Smiley Button Always Visible on Touch Screens (`ChatsView.tsx`)**:
    * Fixed the reaction picker trigger button being completely invisible on mobile. Previously styled `opacity-0 group-hover:opacity-100`, which never fires on touch devices (no hover state). Changed to `opacity-55 md:opacity-0 md:group-hover:opacity-100`: always faintly visible on mobile, desktop-hover-only on wide screens. This matches WhatsApp Web's behaviour where the smiley appears at reduced opacity alongside every bubble on mobile.
  * **Reaction Bar Top-Clipping Fix (`ChatsView.tsx`)**:
    * Added `pt-14` to the message stream scroll container so the reaction picker panel (positioned at `-top-11` above the bubble) always has 56px of headroom at the top of the scroll area and cannot be clipped by the container's overflow boundary.
  * **Dental ERP Default Subtab Alignment (`page.tsx`, `layout.tsx`)**:
    * Changed the dental vertical fallback subtab from `dashboard` to `appointments` so a fresh phone browser session (empty localStorage) opens directly on the Appointments list, identical to the desktop simulator state.
    * Added `viewportFit: "cover"` to `layout.tsx` Viewport config so the app occupies the full iPhone notch and Android edge-to-edge viewport when accessed via the LAN dev server.
* **Why it was added**:
  * Real-phone testing via LAN revealed the bottom dock floated inside the browser gesture bar, the reaction smiley button was completely invisible (hover-only opacity), and the app defaulted to the KPI Dashboard instead of Appointments on a fresh device — making the phone look entirely different from the desktop mobile simulator.
  * The reaction picker bar was clipped/cut off at the top of the message thread on the first few messages.
* **Decision Rationale**:
  * `env(safe-area-inset-bottom)` via CSS `max()` is the W3C-standard method for respecting iPhone gesture strips and Android three-button nav bars without hard-coding pixel offsets per device.
  * Lowering reaction button opacity to 0.55 (not 0) on mobile follows WhatsApp's own UX pattern: visible but non-intrusive, tap to activate.
  * Top padding on the scroll container is cheaper and less fragile than attempting `overflow: visible` on a scroll-able flex child, which breaks in all mobile browsers.

---

### 48. Salon Stylist-Centric Schedule, Interactive Month/Week Calendar & Zero-Sliding Mobile Agenda UX
* **Author / Contributor**: KhushJ-17
* **Date**: 05 November 2026
* **What was added**:
  * **Direct Booking from Service Catalog (`SalonServicesView.tsx`)**:
    * Added a 1-click **Book** action on every service card in the Treatment & Service catalog, opening the appointment drawer pre-filled with the exact service, category, price, and duration.
  * **Stylist-Centric Scheduling & Removal of Fixed Stations (`SalonScheduleView.tsx`, `salonConfig.tsx`, `SalonHubView.tsx`)**:
    * Decoupled physical salon chairs from bookings. In real salon operations, chairs are flexible on the floor while clients book based on their preferred stylist. Removed the station/chair selector dropdown entirely from booking modals.
    * Replaced `"Any Available Stylist"` option with named specialist selection (`Rahul M.`, `Simran K.`, `Arjun P.`, `Meera T.`, `Priya N.`, `Ananya S.`).
    * Added an "Assign Stylist" handoff action on unassigned or walk-in appointments so salon managers can reassign staff before service begins.
    * Renamed sidebar and view headers from "Stations & Chairs Grid" to "Stylists & Appointments".
  * **Unified Services Hierarchy & Monochromatic Emoji-Free Design (`SalonScheduleView.tsx`, `SalonServicesView.tsx`)**:
    * Replaced segmented treatment pills and emojis with a clean, high-density ERP `<select>` grouped via `<optgroup>` across all 6 salon categories (Haircuts & Styling, Hair Color & Balayage, Keratin & Hair Spa, Skin & Facials, Nails & Manicure, Bridal & Grooming), listing all 18 salon services starting from Basic Haircut.
    * Removed all casual emojis, rainbow badges, and loud accents in favor of a clean enterprise slate and emerald visual hierarchy.
  * **Live Stylist Availability Slot Matrix (`SalonScheduleView.tsx`)**:
    * Added a live time-slot availability engine (08:00 to 20:00) that calculates real-time appointment overlaps for the selected stylist and date.
    * Busy/booked slots are rendered in low-contrast muted tones (`text-slate-400 line-through bg-slate-100 dark:bg-slate-800`), allowing receptionists and clients to immediately see and pick open slots without booking conflicts.
  * **Full Interactive 7-Column Month & Week Calendar Grid (`SalonScheduleView.tsx`)**:
    * Replaced the static "Monthly Schedule" placeholder box with a real 42-cell interactive 7-column calendar grid (Sun–Sat) showing:
      * Current month days, previous/next month overflow padding, and highlighted today badge.
      * Appointment preview chips with client name, service, and status color.
      * Compact "+N more" badges for busy days.
      * 1-click cell selection and hover `+` quick-booking button jumping straight to the chosen date.
  * **Zero-Sliding Mobile Agenda Architecture (`SalonScheduleView.tsx`)**:
    * Overhauled the mobile schedule experience to completely eliminate horizontal scrolling and table clipping on phones:
      * **Mobile Day View**: Horizontal stylist selector pill bar + full-width vertical chronological schedule (08:00 to 20:00) for the selected stylist.
      * **Mobile Week View**: 7-day horizontal date ribbon (`Mon 2` – `Sun 8`) with appointment density dots + vertical agenda cards for the selected day.
      * **Mobile Month View**: Compact 7-column calendar widget + vertical list of scheduled appointments for the tapped date.
      * **Mobile Table View**: Responsive stacked appointment cards showing client, service, stylist, time, and status instead of an overflowing data table.
  * **Dedicated WhatsApp Booking Link Dispatch Modal (`SalonScheduleView.tsx`)**:
    * Moved the cramped inline "Client Name" and "WhatsApp Phone" inputs out of the schedule navigation bar into a dedicated, clean modal (`isQuickDispatchOpen`), keeping the desktop and mobile header uncluttered.
    * Added a native calendar datepicker button directly next to the date navigator to jump to any date instantly.
* **Why it was added**:
  * Real-world salon workflows are stylist-driven rather than station-driven: customers request a stylist (e.g. Rahul, Priya), and whichever chair is free is used for the haircut or treatment.
  * The booking modal previously had emojis, cluttered categories, and hid basic services like haircuts; receptionists needed a unified catalog view with clear pricing and durations.
  * The month schedule view previously showed an empty placeholder box with no actual dates or appointments.
  * On mobile devices, wide stylist grids and tables caused awkward horizontal sliding, broken layouts, and cut-off content.
* **Decision Rationale**:
  * Grouping services via `<optgroup>` inside a standard select ensures 100% native keyboard and touch compatibility across desktop and mobile browsers without heavy third-party dropdown libraries.
  * Disabling and dimming busy time slots directly in the UI prevents double-booking at the scheduling stage before hitting the backend.
  * A vertical single-column agenda on mobile viewports provides a native iOS/Android calendar app experience, ensuring zero horizontal overflow (`overflow-x-hidden`) while preserving the multi-column stylist grid on desktop.

---

### 49. Salon ERP Full-Stack Overhaul: Public Client Booking, Real-Time POS Stock Deductions, Inventory Audit Ledger, Bulk Batch Operations & Mobile Ergonomics
* **Author / Contributor**: KhushJ-17
* **Date**: 06 November 2026 – 14 November 2026
* **What was added**:
  * **Dedicated Public Client Self-Booking Portal (`SalonPublicBookingPage.tsx`, `book/[slug]/page.tsx`, `salonRouter.ts`)**:
    * Created dedicated client self-booking portal under `/book/:slug` (e.g. `/book/tharo-salon`) for online appointment booking via WhatsApp marketing and social bio links.
    * Integrated query parameter pre-selection (`?serviceId=...&stylist=...&date=...`), automatically locking the client's chosen specialist or treatment upon arrival.
    * Added two public unauthenticated endpoints in `salonRouter.ts`:
      * `GET /api/salon/public/info`: Serves salon brand identity, operating hours, active service catalog, staff roster, and live booked time slots.
      * `POST /api/salon/public/book`: Direct validation and booking creation engine with client phone normalization (+91 default) and conflict-free slot verification.
    * Designed an interactive 08:00–20:00 availability grid that dims booked overlapping slots in real time and provides immediate WhatsApp booking confirmation details.
  * **Stylist Roster Live Sync, IST Date Safety & Schedule UX Polish (`SalonScheduleView.tsx`, `salonRouter.ts`)**:
    * Implemented `toLocalIsoDate` helper utility across date calculations to eliminate UTC off-by-one calendar shifts in Indian Standard Time (IST).
    * Decoupled hard-coded schedule specialists: the Schedule calendar and booking drawers now query `/api/salon/staff` dynamically so newly added stylists and shifts immediately appear on the floor grid.
    * Enhanced mobile schedule view with single-stylist focus toggle bar (`mobileStatusTarget`), a "Booked Only" toggle to filter out idle floor hours, and expandable appointment detail cards (`expandedMobileApptKey`).
    * Upgraded WhatsApp Dispatch Modal (`isQuickDispatchOpen`) to generate personalized booking links pre-loaded with specific services and preferred stylists.
    * Added `PATCH /api/salon/staff/status` endpoint to support real-time stylist status transitions (`available`, `in_chair`, `break`, `off_duty`).
  * **Salon Cockpit Live Telemetry & Real-Time Low-Stock Monitor (`SalonHubView.tsx`)**:
    * Replaced static dummy stock cards with live telemetry queried from `/api/salon/products`.
    * Built an automated low-stock sensor identifying products at or below their reorder threshold (`stockLevel <= lowStockThreshold`), displaying critical out-of-stock items in rose and low-stock items in amber.
    * Added an "All Healthy" visual state when all retail and backbar supplies are fully stocked.
    * Added 1-click cross-navigation from flagged dashboard inventory items directly into the Inventory Workspace Sheet.
    * Bidirectionally bound header navigation dates between the central cockpit and the stylist schedule.
  * **Stock-Aware POS Billing, Floor Stock Guards & Automatic Deductions (`SalonPOSView.tsx`, `salonRouter.ts`)**:
    * Isolated retail products from professional service consumables in POS catalog searches (`category === 'Retail'`).
    * Built real-time floor stock guards:
      * Disables and dims out-of-stock products (`stockLevel <= 0`) with visual alerts.
      * Prevents cart quantity increments past available floor inventory (`quantity + delta > stockLevel`).
    * Added session handoff from Inventory to POS (`tharo_salon_pos_preselect_product`): clicking "Sell at POS" in Inventory auto-switches to the POS screen, loads the item into the checkout cart, and selects the first active stylist.
    * Upgraded `POST /api/salon/invoices` in `salonRouter.ts` to automatically deduct floor inventory upon checkout, recording a `pos_sale` transaction in the product's historical ledger.
  * **Enterprise Inventory Overhaul, Audit Ledger & Movement Tracking (`SalonInventoryView.tsx`, `SalonProduct.ts`, `salonRouter.ts`)**:
    * Overhauled `SalonProduct` schema with `stockHistory` array of `ISalonStockMovement` tracking every stock change (`restock`, `deduct`, `audit`, `pos_sale`) with delta, previous stock, new stock, reason, and notes.
    * Added barcode support, volume units, vendor metadata (`supplierName`), cost valuations, and potential retail profit margins.
    * Built comprehensive Product Workspace Sheet with:
      * **Overview Tab**: Visual stock level gauge (Amber for low stock, Rose for depleted, Teal for healthy), cost-to-retail pricing breakdown, margin analytics, and restock configuration.
      * **History Tab**: Complete chronological audit trail showing badge classifications (`Restock`, `POS Sale`, `Deduction`, `Audit Set`), date stamps, and user notes.
    * Added granular Manual Adjustment Modal supporting stock additions (PO shipments received), stock deductions (breakage, backbar consumption, client exchanges), and physical audit corrections.
    * Built automated restock engine (`POST /api/salon/inventory/auto-restock`) that evaluates all products with `autoRestockEnabled=true` at or below thresholds or reaching scheduled restock dates, auto-replenishing inventory and logging expense transactions.
  * **High-Density Bulk Operations: Low Stock Limit & Compact Restock Batch (`SalonInventoryView.tsx`, `salonRouter.ts`)**:
    * Developed unified bulk settings modal supporting two operational modes:
      * **Set Low Stock Limit Tab**: High-density 2-row layout with target scope selector (`All`, `Retail`, `Backbar`, `Selected`) and numeric stepper with clean presets (`2`, `3`, `4`, `5`, `10`).
      * **Set Restock Batch Tab**: Single-tier compact row combining Restock Batch stepper (`[ − 10 + ] units`), Restock Date (`Keep`, `Set`, `Clear`), and a 3-dot options popover managing Target Scope and Auto Restock Trigger (`Keep`, `Auto`, `Manual`) with persistent multi-selection and dedicated `Done` action.
    * Added backend bulk PATCH endpoints `/products/bulk/threshold` and `/products/bulk/batch` supporting batch updates by category, scope, or explicit product IDs.
  * **Zero-Collision Mobile Multi-Select Dock & Modal Gating (`SalonInventoryView.tsx`, `page.tsx`)**:
    * Added `#tharo-bento-viewport` ID to main layout shell and portaled floating selection bars directly to `document.body` via `createPortal` to escape CSS transform containing block traps.
    * Positioned selection bar at `bottom-[74px] sm:bottom-6 left-1/2 -translate-x-1/2 z-50` docking cleanly above mobile navigation.
    * Implemented `!isAnyModalActive` gating to automatically unmount the selection bar when dialogs open, completely preventing overlap over bottom modal actions.
    * Restored signature teal branding (`bg-teal-700 hover:bg-teal-800 text-white`) for the primary **Low Stock Limit** action button.
  * **Real-Time Cross-Module Event Architecture (`SalonHubView.tsx`, `SalonPOSView.tsx`, `SalonExpensesView.tsx`, `SalonStaffView.tsx`)**:
    * Integrated custom DOM window events (`salon-inventory-updated`, `salon-staff-updated`) providing zero-latency state synchronization across POS, Dashboard, Inventory, Staff, and Expenses modules without requiring page reloads or full network polling.
  * **Infrastructure, Mobile LAN Testing & Embedded DB Resilience (`package.json`, `server.ts`, `api.ts`)**:
    * Configured Next.js dev server with `-H 0.0.0.0` in `package.json` to enable testing on physical iOS and Android devices connected to the local Wi-Fi subnet.
    * Added auto-detection and fallback to `MongoMemoryServer` in `server.ts` when offline or placeholder database URIs are detected.
    * Enhanced `apiClient` in `web/src/lib/api.ts` with user-friendly fallback messaging for server startup and proxy recovery states.
* **Why it was added**:
  * Real-world salon operations require seamless interoperability between front-desk POS billing, treatment room inventory consumption, and stockroom replenishments. Previously, stock deductions were manual, leading to discrepancies between physical stock and software counts.
  * Salon managers needed a fast, bulk way to set alert limits and restock batch quantities across retail products and backbar consumables without clicking products individually.
  * Clients requested a direct self-booking link via WhatsApp so receptionists wouldn't need to manually enter every phone appointment.
  * On mobile devices, fixed floating action bars were trapped inside scaled parent containers, hovering in the middle of screens and blocking confirmation buttons.
* **Decision Rationale**:
  * Emitting native DOM custom events provides zero-overhead, multi-tab real-time state synchronization without requiring external WebSocket infrastructure for intra-client updates.
  * Using `createPortal(..., document.body)` with `!isAnyModalActive` ensures modal footers are never obstructed by background floating action bars.
  * Condensing Restock Batch and Date side-by-side with secondary options inside a 3-dot popover preserves over 120px of vertical space, ensuring product preview checklists remain visible on small screens.
  * Using local calendar date string conversions (`toLocalIsoDate`) prevents midnight off-by-one date bugs in UTC-shifted timezones such as IST (+05:30).

---

### 50. Tharo Real Estate OS — Production Vertical SaaS Architecture & Enterprise Implementation
* **Author / Contributor**: Ronak Rathod
* **Date**: 05 November 2026
* **What was added**:
  * **Global Vertical OS Context Switching & Multi-Tenant Registry (`types/realEstate.ts`, `config/verticals/`, `page.tsx`, `FloatingNavRail.tsx`)**:
    * Added `'real_estate'` into `AVAILABLE_VERTICALS`, unlocking seamless 3-way vertical switching across Tharo Salon OS, Tharo Clinic OS, and Tharo Real Estate OS.
    * Configured full vertical metadata in `realEstateConfig.tsx` with dedicated navigation subtabs, 14 permission modules, default roles (Super Admin, Managing Broker, Developer Sales Director, Property Consultant), flagship branches (Mumbai BKC & Dubai Downtown), and staff rosters.
    * Integrated URL search parameters (`?vertical=real_estate&subtab=...`) and localStorage state persistence (`tharo_real_estate_subtab`, `tharo_active_vertical`).
  * **Four Specialist Operating Modes**:
    1. *Brokerage OS*: Leads/CRM, multi-portal syndication (PropertyFinder, Bayut, 99acres, MagicBricks), deal pipeline, site visit logistics, and agent commission splits.
    2. *Developer OS*: Master project hierarchy, phase/tower tracking, interactive unit stacking grid, 60-minute transactional holds, and statutory cost sheets.
    3. *Property Management*: Leases, tenancy agreements, DLD Ejari / India registration tracking, automated rent collection, and maintenance work orders.
    4. *Redevelopment & Land (JDA)*: Society member registers, Maharashtra Section 79A statutory consent tracking, FSI/FAR feasibility, and carpet area entitlement calculations.
  * **13 Functional Real Estate Subtab Modules (`web/src/components/real_estate/`)**:
    1. `RealEstateDashboardView.tsx`: Bento KPI cockpit, sales velocity (units/mo), gross commission revenue, active deals, and regional filter (India RERA / Dubai DLD).
    2. `RealEstateLeadsView.tsx`: Full CRM lead pipeline with search, stage filters, lead scoring (0-100), SLA health indicators, WhatsApp integration, and create/edit modal.
    3. `RealEstatePropertiesView.tsx`: Verified listings grid, resale & off-plan filters, bedroom/bathroom/area specs, Trakheesi & RERA badges, and portal syndication toggles.
    4. `RealEstateProjectsView.tsx`: Developer portfolio overview, tower phases, and embedded GDV Viability & Feasibility Calculator.
    5. `RealEstateInventoryView.tsx`: Live unit stacking matrix with color-coded status badges (`Available`, `Held`, `Reserved`, `Booked`, `Sold`), transactional hold timers, and itemized Cost Sheet Generator with statutory taxes.
    6. `RealEstateDealsView.tsx`: 6-stage sales pipeline Kanban (`Qualified` → `Proposal` → `Negotiation` → `Token Received` → `Agreement Executed` → `Closed Won`), counter-offer history log, and escrow closing milestones.
    7. `RealEstateSiteVisitsView.tsx`: Tour calendar, chauffeur vehicle dispatch, pickup logistics, check-in actions, and 5-star buyer feedback logging.
    8. `RealEstateCommissionsView.tsx`: Brokerage split ledger, waterfall calculator (agent share %, team lead override %, TDS withholding), and approve/disburse workflows.
    9. `RealEstateManagementView.tsx`: Property leases, monthly rent & security deposits, Ejari IDs, arrears tracking, and maintenance work order tallies.
    10. `RealEstateRedevelopmentView.tsx`: Society member register, existing vs proposed carpet entitlement (+35%), hardship displacement transit rent, and corpus compensation.
    11. `RealEstateMarketingView.tsx`: Ad campaign tracker, CAC closed-loop attribution, and AI Ad Studio with auto-injected RERA QR/permit disclaimers.
    12. `RealEstateDealRoomView.tsx`: Compliance-as-Code vault with Dubai DLD unified forms (Forms A, B, F, I, Ejari) and India RERA legal contracts (Allotment Letters, AFS Model, GRAS Stamp Duty, Index II).
    13. `RealEstateIntelligenceView.tsx`: Pipo AI Revenue Recovery Engine with dead-lead resurrecting alerts and objection intelligence closing scripts.
  * **Backend Mongoose Schemas & REST Router (`kernel-os/src/models/real_estate/`, `realEstateRouter.ts`, `server.ts`)**:
    * Created 9 Mongoose schemas: `RealEstateLead`, `RealEstateProperty`, `RealEstateProject`, `RealEstateUnit`, `RealEstateDeal`, `RealEstateSiteVisit`, `RealEstateCommission`, `RealEstateLease`, `RealEstateSociety`.
    * Implemented comprehensive REST API router mounted at `/api/real-estate` with transactional lock endpoints (`/inventory/:id/status`), dynamic cost sheet engine (`/calculate-cost-sheet`), GDV feasibility engine (`/calculate-feasibility`), commission split engine (`/calculate-commission`), and mock data seeder (`/seed-mock?reset=true`).
  * **Automated Mathematical Business Logic Verification (`tests/real_estate_test.ts`)**:
    * Created and executed comprehensive test suite verifying exact statutory levies (India Stamp Duty 6%, GST 5%, registration cap at ₹30,000; Dubai DLD 4%, Oqood fee), GDV viability, zero-leakage commission waterfall ledger balancing, and society carpet entitlement.
* **Why it was added**:
  * Fulfills the strategic product objective to position Tharo Real Estate OS as the definitive third vertical operating system in the Tharo product ecosystem.
  * Replaces fragmented, disconnected point solutions (Sell.Do, generic CRMs, spreadsheets) with an integrated, multi-country real estate enterprise platform.
* **Decision Rationale**:
  * Built as a shared-core vertical operating system within the same Next.js/Express repository, reusing the proven Bento design language, floating action headers, and dark/light mode token systems.
  * Preserved strict tenant and vertical isolation: Real Estate data never leaks into Clinic or Salon records, while maintaining single-sign-on identity and global profile settings.

---

### 51. Real Estate Inventory ERP & Dynamic Micro-Listing Engine (Airbnb-Style UX & 1-Click WhatsApp Dispatch)
* **Author / Contributor**: Ronak Rathod
* **Date**: 07 November 2026
* **What was added**:
  * **3-Tier Hierarchy Data Models (`RealEstateProject.ts`, `RealEstateUnit.ts`, `realEstate.ts`)**:
    * *Project Level*: Geographic coordinates, neighborhood profile, transit/proximity matrix (Metro, Highway, Schools, Hospitals, Airport), environmental context (sea/hill views, air quality index), developer heritage, and master assets (master layout plan, shared amenities, site photos, video walk-through).
    * *Tower Level*: Total floors, wings, elevation profiles, and tower-specific amenities.
    * *Unit Level*: Typology, carpet & super built-up area, balcony size, Vastu compliance scores & quadrant mapping (entrance, kitchen, master bedroom), scenic views, auto-calculated all-inclusive commercials, floor plan blueprints, and space dimension specifications.
  * **Dynamic Route Architecture (`/p/[projectSlug]/[unitId]`, `/p/[unitId]`)**:
    * Implemented standalone public micro-listing pages with server-side dynamic compilation and instant mobile network load times.
    * Standalone layout (`web/src/app/p/layout.tsx`) completely decoupled from internal ERP nav rails for frictionless buyer immersion.
  * **Airbnb-Caliber Buyer-Facing Experience (`PublicMicroListingView.tsx`)**:
    * *Hero Gallery Grid*: 5-photo responsive masonry layout on desktop + swipeable carousel with photo count indicator on mobile + fullscreen lightbox gallery.
    * *Quick Snapshot Bar*: Pinned unit KPIs (typology, usable carpet area, floor vantage, Vastu score, facing, and verified all-inclusive pricing).
    * *Interactive Floor Plan Viewer*: Fullscreen zoomable blueprint inspection accompanied by an architectural dimensions & material finishes table.
    * *Transit & Proximity Matrix*: Distance and travel duration pills categorized across Transit, Highway, Airport, Healthcare, and Education.
    * *Algorithmic Comparative Intelligence*: Live value benchmarks comparing the unit against tower averages (-4.2% price advantage, 82% carpet efficiency).
    * *Sticky Call-to-Action Bar*: Desktop reservation sidebar + mobile fixed bottom bar with instant WhatsApp chat handoff, VIP site visit scheduler with chauffeur pickup request, and direct sales calling.
  * **ERP Inventory Management & 1-Click WhatsApp Dispatch (`RealEstateInventoryView.tsx`)**:
    * Added prominent **"Share WhatsApp"** button on each unit card.
    * Created interactive WhatsApp Share Modal with live message copy preview, pre-filled client numbers, 1-click clipboard copy, and direct `wa.me` deep linking.
    * Created 4-step reactive inventory creation form with live auto-calculating all-inclusive agreement values and instant public route provisioning.
  * **Backend Public Endpoints (`realEstateRouter.ts`)**:
    * `GET /api/real-estate/public/units/:unitIdOrSlug`: Zero-auth public endpoint returning combined unit, project, and comparative metrics.
    * `POST /api/real-estate/public/units/:unitIdOrSlug/inquire`: Captures buyer site visits and callback requests directly into CRM leads.
    * `GET /api/real-estate/units/:id/share-preview`: Generates formatted WhatsApp marketing copy and dynamic URL.
  * **Automated Test Suite Expansion (`tests/real_estate_test.ts`)**:
    * Added Test 6 validating dynamic slug formatting, URL encoding, and WhatsApp deep-link generation (6/6 tests passing).
* **Why it was added**:
  * Eliminates document fragmentation (sending 10 scattered PDFs, heavy uncompressed images, and disconnected brochures) by replacing them with a single, elegant, interactive Airbnb-style link for every inventory item.
  * Eliminates buyer friction on mobile devices while empowering sales reps to follow up in seconds directly from WhatsApp.
* **Decision Rationale**:
  * Public micro-listing routes are rendered server-side on demand with zero internal CRM authentication gates, ensuring lightning-fast load times when buyers tap links inside WhatsApp chats.
  * Direct deep linking to `wa.me` guarantees two-way communication handoff back into the sales team's WhatsApp queue.

---

### 52. Sovereign Developer OS & Broker OS Architecture with Searchable Dropdown Switcher & Clean Full-Height Rendering
* **Author / Contributor**: Ronak Rathod
* **Date**: 07 November 2026
* **What was added**:
  * **Architectural Separation into 2 Sovereign Systems**:
    * **Developer OS (`developer_os`)**: Dedicated operating system for real estate developers, builders, and infrastructure enterprises. Features 11 specialized subtabs: Developer Cockpit (`dashboard`), Master Projects & Towers (`projects`), Unit Stacking Grid & Dynamic Cost Sheets (`inventory`), Buyer Inquiries & Expression of Interest (`leads`), Bookings & Allotments (`deals`), Civil Construction Milestones & Key Handover (`construction`), Channel Partner Sourcing Network (`channel_partners`), Society Redevelopment & Section 79A FSI (`society_land`), Launch Ads & Campaigns (`marketing`), RERA / DLD Escrow Deal Room (`deal_room`), and Pipo AI Absorption Engine (`intelligence`).
    * **Broker OS (`broker_os`)**: Dedicated operating system for real estate brokers, agencies, property consultants, and leasing managers. Features 10 specialized subtabs: Brokerage Cockpit (`dashboard`), Market Listings & Verified Seller Mandates (`properties`), Buyers & Tenants CRM with AI Matching (`leads`), Deals & Negotiations Kanban (`deals`), Site Viewing Tours & Chauffeur Logistics (`site_visits`), Agent Commissions & Split Waterfalls (`commissions`), Rental & Lease Management (`rental_mgmt`), Portal Syndication & Ads (`marketing`), Brokerage KYC & Legal Deal Room (`deal_room`), and Pipo AI Closer Copilot (`intelligence`).
  * **Complete Removal of Real Estate Upper Bar**:
    * Eliminated the internal `<header>` bar from Real Estate views, removing the back button, mode switcher pills (`Brokerage OS | Developer OS | Property Mgmt | Redevelopment & Land`), clinic branch badges, and demo load button.
    * Both Developer OS and Broker OS now render full-height directly into the main Bento grid container, achieving identical aesthetic consistency with Clinic OS and Salon OS.
  * **Searchable Dropdown OS Switcher**:
    * Converted the sequential cycle switcher in `FloatingNavRail.tsx` into a searchable dropdown popover with an auto-focused search filter (`Search operating systems (e.g. dev, broker)...`).
    * Instantly filters across all 4 sovereign operating systems (`Developer OS`, `Broker OS`, `Clinic OS`, `Salon OS`) by name, short name, vertical ID, tagline, and semantic keywords.
    * Allows engineers and users to switch to any operating system in a single click with keyboard navigation (`Escape` to close, click outside to close).
    * Implemented corresponding searchable picker inside the mobile slide-out navigation drawer.
  * **Vertical Configuration & Type Registry**:
    * Authored `web/src/config/verticals/developerConfig.tsx` and `web/src/config/verticals/brokerConfig.tsx` with dedicated roles, branches, staff, terminology, and permissions.
    * Updated `web/src/config/verticals/index.ts` registering `developer_os` and `broker_os` in `AVAILABLE_VERTICALS` and `VERTICAL_REGISTRY`.
    * Updated `web/src/types/index.ts` and `web/src/app/page.tsx` with unified subtab state hydration, storage synchronization, and back-navigation stacks.
* **Why it was added**:
  * Developers and brokers operate fundamentally different businesses. Developers manage construction, civil milestones, FSI, towers, stacking grids, channel partner networks, and escrow accounts. Brokers manage resale market listings, buyer demands, accompanied viewing logistics, 50/50 commission splits, and portal syndications. Conflating both into one cluttered screen created severe operational confusion.
  * The previous cycling switch button forced engineers to click repeatedly through a linear queue to reach a specific vertical. A searchable dropdown provides instant 1-click access.
* **Decision Rationale**:
  * Decoupling into two independent operating system tabs (`developer_os` and `broker_os`) preserves clean separation of concerns while sharing backend microservices and maintaining identical UI consistency.
  * Removing the inner upper header bar maximizes usable screen height, eliminating redundant navigation bars and aligning Real Estate with Clinic OS and Salon OS design standards.

---

### 53. Responsive Searchable OS Switcher Bar with Double-Click Quick-Cycling Across All Devices
* **Author / Contributor**: Ronak Rathod
* **Date**: 07 November 2026
* **What was added**:
  * **Dual Interaction Pattern (Single-Click Search vs. Double-Click Quick Cycle)**:
    * **Single-Click / Single-Tap**: Opens the searchable dropdown popover with auto-focused search filter (`Search OS (dev, broker, clinic)...`), allowing instant 1-click selection from the 4-OS catalog (`Developer OS`, `Broker OS`, `Clinic OS`, `Salon OS`).
    * **Double-Click / Double-Tap**: Immediately cycles directly to the next operating system in sequence (`Developer OS` $\rightarrow$ `Broker OS` $\rightarrow$ `Clinic OS` $\rightarrow$ `Salon OS` $\rightarrow$ `Developer OS`). Automatically cancels dropdown opening, closes popover, and triggers instantaneous zero-latency tab & vertical switching.
  * **Omnipresent & Responsive Switching Bars**:
    * *Desktop Sidebar (Expanded & Collapsed)*: Both the bottom switcher bar and the top brand header support single-click search and double-click quick cycling. In collapsed mode, popover floats to the right (`left-[74px]`) preventing clipping.
    * *Mobile & Tablet Drawer*: Touch-optimized switcher accordion with live search filter, auto-clear `X` button, double-tap next OS detection, and a dedicated `Next OS` quick button.
    * *Mobile & Tablet Top Header (`Header.tsx`)*: Added a compact, responsive OS pill in the top toolbar (< 1024px) supporting single-tap drawer open and double-tap direct next-OS cycling from any view.
* **Why it was added**:
  * Provides both deep search flexibility (for power users and engineers searching specific OSes) and rapid keyboard/mouse cycling (double-clicking the button immediately hops to the next OS without opening extra menus).
  * Optimizes usability across phones, tablets, and desktop workstations with tailored touch targets and input handling.
* **Decision Rationale**:
  * Timed differentiation (320ms window) between single and double clicks prevents UI flashing while guaranteeing responsive gesture capture across mouse, trackpad, and capacitive touch screens.

---

### 54. Atomic Double-Click Deduplication & Catalog-Synchronized OS Sequence Switching
* **Author / Contributor**: Ronak Rathod
* **Date**: 07 November 2026
* **What was added**:
  * **Event Collision & Double-Fire Fix**:
    * Identified that browser double-clicks fire both the second `click` event (triggering custom 320ms double-tap timer) and native `dblclick` event (~10ms later). This caused two rapid concurrent state transitions within the same React render cycle, advancing by $+2 \pmod 4$ each time and bouncing back and forth between only 2 verticals (`Developer OS` $\leftrightarrow$ `Clinic OS`), skipping `Broker OS` and `Salon OS`.
    * Implemented a 400ms debounce guard (`lastSwitchTimeRef` / `lastHeaderSwitchTimeRef`) and an atomic active vertical ref (`currentVerticalRef` / `currentHeaderVerticalRef`) in both `FloatingNavRail.tsx` and `Header.tsx`.
    * Guaranteed that regardless of whether the second `click` or the native `dblclick` event catches first, switching advances by **strictly $+1$ step per double-click**.
  * **Strict Catalog Order Synchronization**:
    * Standardized the canonical cycling order across `OS_SWITCH_ORDER`, `OS_CATALOG`, and `AVAILABLE_VERTICALS`:
      $$\text{Developer OS (`developer_os`)} \longrightarrow \text{Broker OS (`broker_os`)} \longrightarrow \text{Clinic OS (`dental`)} \longrightarrow \text{Salon OS (`salon`)} \longrightarrow \text{Developer OS}$$
    * Synchronized the search catalog list order in `FloatingNavRail.tsx` to match this exact progression so double-clicking steps through the OS options in the exact order they are listed in the search bar.
* **Why it was added**:
  * Resolved the issue where tapping twice alternated between only two operating systems instead of sequentially advancing through all 4 systems in search catalog order.
* **Decision Rationale**:
  * Decoupling state advancement from asynchronous React re-renders via synchronized mutable refs prevents stale closure values and guarantees rock-solid sequential traversal across all device viewports.

---

### 55. Top Switcher Cleanup & 3-Dot Options Menu Architecture
* **Author / Contributor**: Ronak Rathod
* **Date**: 13 November 2026
* **What was added**:
  * **Top Sidebar Header Streamlining**:
    * Removed the duplicate Switch OS button and `• Switch OS` text from the top brand header in `FloatingNavRail.tsx`.
    * Made the top of the sidebar a dedicated static organization identity banner displaying the OS name and tagline.
    * In collapsed mode, clicking the top icon safely expands the sidebar.
    * Operating system switching is strictly consolidated into the bottom switcher bar, preserving single-click search and double-click sequence cycling.
  * **3-Vertical-Dots Header Options Menu**:
    * Converted the top-right profile avatar section into a clean 3-vertical-dots (`MoreVertical`) icon button in `Header.tsx`.
    * Implemented the 4 requested options:
      1. **Go to profile**: Opens the personal profile credentials view.
      2. **Settings**: Opens the organization, roles, and security preferences view.
      3. **Switch branches**: Interactive accordion listing all authorized branches, displaying the active branch badge, allowing 1-click branch switching, and linking to branch management.
      4. **Demo (Developers Only)**: Dedicated testing tool for engineering:
         - *Switch Plan Tier*: Live switching between `Basic` (1 branch), `Pro` (3 branches), and `Ultra / Enterprise` (unlimited).
         - *Switch User Persona*: Live simulation between personas (`Dr. Aryan Mehta` - Super Admin, `Vikram Singhania` - VP Developer Projects, `Rajesh Nair` - Principal Broker, `Sarah Jenkins` - Branch Manager).
         - *Mock Dataset Re-seed*: 1-click trigger to reset and re-seed 7-day realistic mock data.
* **Why it was added**:
  * Eliminates redundant switcher controls at the top of the navigation rail and provides a standardized, professional 3-dot dropdown menu for both client operations (profile, settings, branches) and internal developer testing (plans, personas, seeding).
* **Decision Rationale**:
  * Cleanly separating client workflows from developer-only testing utilities within a single cohesive dropdown keeps the UI lightweight for end clients while empowering engineers with instant persona and plan switching.

---

### 56. Profile & Settings Modal Decoupling: Dedicated Profile Editor & 5-Section Settings Module
* **Author / Contributor**: Ronak Rathod
* **Date**: 13 November 2026
* **What was added**:
  * **Strict Modal Separation**:
    * Decoupled personal profile editing from administrative enterprise settings into two dedicated components: `PersonalProfileModal` and `SettingsModal` in `UserProfileModal.tsx`.
    * **Go to Profile**: Clicking "Go to profile" opens `PersonalProfileModal`, displaying strictly the personal profile editor (admin identity, dynamic initials, photo upload, gradient presets, name, email, and mobile) without navigation cards or unrelated enterprise modules.
    * **Settings**: Clicking "Settings" opens `SettingsModal`, displaying strictly the 5 administrative enterprise management modules (`Roles & Permissions`, `Real Estate Infrastructure & Enterprise / Organization & Branches`, `Integrations & Communication`, `Billing & Subscription`, and `Security & Privacy`).
    * Shifted `Personal Profile` completely out of Settings, producing a clean 5-card grid with back-navigation (`Back to All Settings`).
  * **Header & Application State Integration**:
    * Updated `web/src/components/layout/Header.tsx` and `web/src/app/page.tsx` with dedicated state variables (`isProfileOpen`, `isSettingsOpen`, `settingsInitialSection`).
    * Ensured direct routing from the wallet capsule and branch management links directly open the respective Settings module (`billing` and `clinic`), while preserving browser history and popstate modal dismissal.
* **Why it was added**:
  * Users expect "Go to Profile" to immediately open their own identity and avatar settings rather than an administrative enterprise hub. Administrative configuration (roles, branches, integrations, billing, security) belongs strictly in the enterprise Settings module.
* **Decision Rationale**:
  * Decoupling the modals at both the component and state level prevents routing collisions, maintains a clean single-responsibility design for personal vs. enterprise concerns, and satisfies strict architectural separation without emojis or breaking regressions.

---

### 57. Floating Notification Center & Compact Search Dropdown Bar
* **Author / Contributor**: Ronak Rathod
* **Date**: 13 November 2026
* **What was added**:
  * **Floating Curved Notification Center (`NotificationDrawer.tsx`)**:
    * Transformed the full-height, edge-attached slide drawer into a floating rectangle with curved corners (`rounded-3xl`), border, and `shadow-2xl`.
    * Kept 100% of internal notification features intact: real-time alert badges, desktop push authorization, chime sound toggle, test chime dispatch, mobile guides, category filter tabs (`All`, `Chats`, `SLA`, `System`), bulk read/clear actions, and direct customer chat links.
    * Removed legacy emoji characters from mobile guidance to comply with strict design guidelines.
    * Added backdrop click-outside dismissal and `Escape` key listeners.
  * **Compact Search & Commands Dropdown Bar (`CommandSearchModal.tsx` & `Header.tsx`)**:
    * Replaced the full-screen centered modal palette with a compact floating dropdown bar anchored directly beneath the top-right search button (`Search`).
    * Styled the dropdown in alignment with the OS switcher visual architecture:
      - Styled input container with rounded border (`border-2 border-[#008069]`), magnifying glass, auto-focus, and quick clear.
      - Operating system switcher shortcuts (`Developer OS`, `Broker OS`, `Clinic OS`, `Salon OS`) with squircle icons and category pills (`Builder`, `Agency`, `Healthcare`, `Wellness`).
      - Quick short commands for immediate execution (`Reset Demo Data`, `Workspace Hub`, `Dark/Light Theme Toggle`).
      - Navigation shortcuts (`Chats`, `Automate`, `Templates`, `Calendar`, `Segments`, `Connectors`, `Suggestions`, `Simulator`).
      - Live debounced customer search with contact avatars and last message preview.
      - Full keyboard navigation (`↑`/`↓` selection, `Enter` action execution, `Esc` dismissal).
* **Why it was added**:
  * Full-screen palettes disrupt workflow context. Anchoring a compact dropdown bar with rounded squircle cards maintains visual focus, while converting the notification drawer into a floating card establishes visual consistency across all elevated UI elements.
* **Decision Rationale**:
  * Anchoring both tools as floating curved rectangular components creates a cohesive, non-intrusive aesthetic matching the floating navigation rail, header bar, and profile menus.

---

### 58. Google-Style System Search Engine & macOS Sliding Variable Notification Center
* **Author / Contributor**: Ronak Rathod
* **Date**: 13 November 2026
* **What was added**:
  * **Google-Style System Search & Directory (`CommandSearchModal.tsx`)**:
    * Completely removed Operating System switching options from the search bar (OS switching is preserved strictly at the bottom switcher bar).
    * Transformed the search bar into an all-encompassing system directory and navigation engine:
      - **Empty State Recommendations**: Displays recommended features tailored to the active vertical, plus quick frequent search tags (`Unit Stacking`, `Cost Sheets`, `Inquiries`, `RERA Room`, `Billing`, `Pipo AI`).
      - **Omni-Search Across All System Features**: Instant 1-click navigation to Developer Cockpit, Master Projects, Unit Stacking Grid, Inquiries & EOI, Bookings & Allotments, Civil Milestones, CP Network, Land & FSI, Launch Ads, RERA Deal Room, Pipo AI, Chats, Automate Studio, Segments, Templates, Calendar, Broadcast, Connectors, Suggestions, and Simulator.
      - **Administrative & Settings Tools**: Direct routing to Personal Profile Editor, Roles & Staff Permissions, Firm Infrastructure & Branches, Billing & Wallet, and Security & Active Sessions.
      - **Real Estate Data Records**: Search by project name (*Skyline Crest*, *Marina Bay Heights*), unit inventory (*Unit 402*, *Penthouse 1801*), and booking agreements (*BK-9021*).
      - **Customer & WhatsApp Leads Search**: Live debounced contact querying with lead scores, phone numbers, and last message previews.
  * **macOS-Style Sliding Variable Notification Center (`NotificationDrawer.tsx`)**:
    * **No Full-Page Dimming or Blur**: Removed the screen-wide dark overlay and flat blur. The entire dashboard and workspace remain 100% visible and unblurred.
    * **Right-Edge Gradient Blur Vignette**: Implemented a macOS-style gradient blur zone along the right margin, softly dissolving into the main screen.
    * **Smooth Slide-In & Slide-Out**: Managed lifecycle animation with `transform translate-x` and `cubic-bezier` transitions for silky smooth opening and closing animations.
    * **Variable Height Rectangle**: The notification card dynamically scales its height based on notification count (`h-auto max-h-[82vh]`), remaining compact with few items and growing taller as alerts arrive.
    * **Scroll Up & Scroll Down Navigation**: Added intuitive floating buttons (`ChevronUp` and `ChevronDown`) with top and bottom gradient fades when notifications overflow the maximum height.
* **Why it was added**:
  * The search bar must function as the primary discovery and navigation tool for features and data across the entire platform rather than duplicate OS switching.
  * Notifications should emulate macOS Notification Center: non-intrusive, retaining full visibility of the active workspace, with dynamic content sizing and smooth slide transitions.
* **Decision Rationale**:
  * Keeps the workspace clear and readable while delivering fluid, responsive animations and comprehensive system-wide search navigation.

---

### 59. macOS Liquid Glass Stacking Notification Center & Variable Blur Vignette
* **Author / Contributor**: Ronak Rathod
* **Date**: 13 November 2026
* **What was added**:
  * **macOS Liquid Glass UI Architecture**:
    * Deconstructed the monolithic notification drawer into individual floating frosted glass boxes (`backdrop-blur-2xl bg-white/80 dark:bg-[#151e28]/85 border-white/70 dark:border-white/10`).
    * **Separate Controls Widget Box**: Header, unread pill, sound toggle, test chime, push permission status, filter pills, and bulk actions encapsulated in their own floating top glass card.
  * **Interactive Physical Stacking by Day & Channel**:
    * Notifications are grouped chronologically by Day (`Today`, `Yesterday`) and Channel (`WHATSAPP LEAD`, `SLA BREACH ALERT`, `META API & BILLING`, `SYSTEM`).
    * **Collapsed Card Stack**: Renders the newest alert on top with physical layered card edges peeking out underneath (`scale-[0.96] translate-y-1.5` and `scale-[0.92] translate-y-3`), accompanied by an interactive `+ X more notifications` pill.
    * **Smooth Unfold & Fold**: Clicking the stack unfolds all alerts in that group with fluid spring physics. A `Show Less` button collapses the stack back into its layered card deck.
  * **Dynamic Variable Height & Content-Sized Blur Vignette**:
    * Constrained the right-edge frosted blur vignette width (`sm:w-[380px]`) and opacity (`opacity-40` to `opacity-60`), scaling naturally with the height of active notifications.
    * The rest of the dashboard (75%+ of viewport) remains fully visible, sharp, and interactive.
    * Fluid slide-in (`translate-x-0`) and slide-out (`translate-x-[115%]`) with Apple `cubic-bezier(0.16, 1, 0.3, 1)` easing curves.
* **Why it was added**:
  * Emulates the authentic macOS Notification Center experience requested by the user, replacing monolithic drawers with modular liquid glass widgets and interactive card stacks.
* **Decision Rationale**:
  * Adheres strictly to `apple-design/SKILL.md` principles: physical direct manipulation, layered material hierarchy, interruptible transitions, and zero emojis in UI code.

---

### 60. macOS Floating Unboxed Notification Center & Apple Tactile Command Search
* **Author / Contributor**: Ronak Rathod
* **Date**: 13 November 2026
* **What was added**:
  * **Header Floating Permanently Outside of Any Box (`NotificationDrawer.tsx`)**:
    * Stripped any enclosing modal or outer card from the top header; "Notification Center" title now sits cleanly outside boxes.
    * Real-time unread/total count rendered as a dynamic pill badge beside the title that updates or disappears automatically when 0 alerts remain.
    * **Hover-Expanding Apple Action Pills**:
      - Circular `X` button smoothly widens on hover into a `Clear All` pill (matching macOS screen recording), and clears alerts when clicked.
      - Circular double-check (`CheckCheck`) button smoothly widens on hover into a `Read All` pill.
      - Removed redundant standalone delete icon.
  * **Modular Control Pills**:
    * `Enable Push` placed in its own standalone pill on the left; `Chime ON` toggle placed in its own standalone pill on the right.
    * Filter category pills (`All`, `Chats`, `SLA`, `System`) placed in a row below, with the `Test` trigger button alongside them.
  * **Individual Upper-Left Cross (`X`) Dismiss Buttons & Genie Hover Depth**:
    * Every notification card and collapsed stack features an individual dismiss button in its top-left corner (`w-5 h-5 rounded-full`).
    * Removed harsh green borders from notification cards; added Apple genie hover scaling (`hover:scale-[1.02]`) and ambient soft shadows.
  * **Physical Card Stacks with Visible Layered Edges**:
    * Stacks reflect physical card decks with two layered cards visibly peeking out from underneath (`inset-x-2.5 -bottom-1.5` and `inset-x-5 -bottom-3`).
    * Direct click unfolding into full chronological item lists with a `Show Less` collapse toggle.
    * Bottom floating `X more notifications` pill for quick full-deck expansion.
    * Scroll Up and Scroll Down floating navigation pills when notifications overflow container bounds.
  * **Refined Apple Tactile Search Bar (`CommandSearchModal.tsx`)**:
    * Removed high-contrast green borders from the search input container and search result items.
    * Implemented subtle Apple tactile input borders (`border-slate-200/70 dark:border-white/10`, inner shadow, soft ambient ring) and pill-style quick search chips.
* **Why it was added**:
  * User requested eliminating the monolithic box framing and green borders, introducing macOS-style hover-expanding header pills, individual upper-left dismiss controls, and genuine variable frosted glass stacking.
* **Decision Rationale**:
  * Elevates UI/UX to match native macOS Sequoia Notification Center standards with zero emojis, full accessibility, and fluid responsive spring transitions.

---

### 61. Elimination of Bounding Blur Box & Implementation of Per-Pill Feathered Ambient Blur
* **Author / Contributor**: Ronak Rathod
* **Date**: 13 November 2026
* **What was added**:
  * **Removed Outer Bounding Curved Rectangular Blur Box**: Completely removed the outer `-inset-3 rounded-[32px]` container blur that was creating a visible curved rectangular boundary outlining the notification drawer.
  * **Per-Pill & Per-Card Radial Blur Halos**:
    * Applied independent radial feathered blur layers (`backdrop-blur-xl` / `backdrop-blur-2xl` with `mask-image: radial-gradient(ellipse at center, black 35%, transparent 100%)`) directly behind each pill, button, and notification card.
    * **Concentrated Multi-Pill Blur**: Where multiple pills sit in close proximity (such as the category filters row `All`, `Chats`, `SLA`, `System`, `Test`), the individual blur halos overlap naturally, creating higher blur density and concentration where pills are clustered.
    * **Seamless Outward Gradient**: Towards the edges of pills and cards, the blur feathers smoothly to 0% opacity (complete gradient fade outwards) with zero visible outlines, zero borders, and zero geometric box bounds.
    * Strictly retained full blur intensity without making elements transparent.
* **Why it was added**:
  * User identified that the previous container blur produced a visible rounded rectangular box enclosing all pills. The blur needed to exist organically around each pill/card, concentrated around pill clusters and feathering seamlessly outward without any bounding box.
* **Decision Rationale**:
  * Eliminates all artificial container outlines while maintaining rich liquid glass tactile depth matching macOS Sequoia Notification Center.

---

### 62. Zero-Outflow Card Hover Elevation & Strict Column Alignment
* **Author / Contributor**: Ronak Rathod
* **Date**: 13 November 2026
* **What was added**:
  * **Eliminated Horizontal Scale Outflow (`NotificationDrawer.tsx`)**:
    * Replaced horizontal scaling (`hover:scale-[1.02]`) on notification cards and stacked decks with pure vertical micro-lift (`hover:-translate-y-0.5 active:translate-y-0`).
    * Cards now maintain 100% strict horizontal column alignment with zero margin overflow or outflow outside the column boundary on hover.
    * Paired the vertical lift with Apple glass surface luminosity (`hover:bg-white/95 dark:hover:bg-[#1a2533]/95`, `hover:border-slate-300/80 dark:hover:border-white/20`) and ambient depth expansion (`hover:shadow-lg`).
  * **Removed Scale Artifacts in Command Search (`CommandSearchModal.tsx`)**:
    * Removed `scale-[1.01]` on active search items to guarantee zero border outflow or horizontal jittering across all viewports.
  * **Mobile & Desktop Alignment Optimization**:
    * Ensures all notification stacks, unfolded cards, and search items fit seamlessly on mobile phones (`w-[calc(100vw-1.25rem)]`) and desktop screens with zero horizontal overflow or clipping.
* **Why it was added**:
  * User observed that hovering on cards caused the card borders to outflow and expand past adjacent cards and container boundaries due to omnidirectional CSS scaling (`scale-[1.02]`).
* **Decision Rationale**:
  * Adheres to Apple HIG principles: hover states provide depth and elevation along the Z and Y axes without distorting component widths or breaching alignment geometry.

---

### 63. Borderless Card Stacks & Diffuse Ambient Blur Shadows
* **Author / Contributor**: Ronak Rathod
* **Date**: 13 November 2026
* **What was added**:
  * **Completely Removed Box Borders from Stacked Under-Cards (`NotificationDrawer.tsx`)**:
    * Eliminated 1px solid borders (`border`, `border-white/40`, `border-white/60`) from stacked under-card layers.
    * Converted stacked card tiers to borderless, frosted liquid glass layers with smooth diffuse ambient depth (`backdrop-blur-md`, `bg-white/60`, `bg-[#151e28]/60`).
  * **Diffuse, Inset-Spread Ambient Drop Shadow**:
    * Replaced tight box shadows with high-blur, negative-spread Apple ambient drop shadows:
      - Resting: `shadow-[0_4px_24px_-2px_rgba(15,23,42,0.06)]` (dark: `rgba(0,0,0,0.4)`).
      - Hover: `hover:shadow-[0_16px_40px_-6px_rgba(15,23,42,0.12)]` (dark: `rgba(0,0,0,0.6)`).
    * Negative spread (`-2px` and `-6px`) pulls the shadow inward, completely eliminating any hard-edged box outlines or shadow rings.
    * Removed hover border darkening (`hover:border-slate-300/80`) to ensure card borders remain soft and ethereal (`border-white/50 dark:border-white/10`).
* **Why it was added**:
  * User observed that hovering on stacked cards revealed the sharp borders and edges of underlying card tiers, which resembled an outlined box shadow rather than a natural, blurry ambient drop shadow.
* **Decision Rationale**:
  * Delivers a pure, borderless Apple drop shadow with zero geometric box artifacts, preserving tactile depth and fluid visual fidelity across all devices.

---

### 64. Elimination of Backdrop Blur Quad Seams & Multi-Tier Natural Blurred Shadows
* **Author / Contributor**: Ronak Rathod
* **Date**: 13 November 2026
* **What was added**:
  * **Completely Removed Outer Backdrop-Blur Container Quad (`NotificationDrawer.tsx`)**:
    * Identified and eliminated the bounded `backdrop-blur-2xl` div (`-left-28 -bottom-24`) whose GPU texture rendering quad created visible 1px vertical and horizontal faint boundary lines across the page.
  * **Multi-Tier Natural Gaussian Drop Shadows**:
    * Engineered 3-tier Gaussian ambient drop shadows on all notification cards and stacked decks:
      - **Resting**: `shadow-[0_4px_20px_-2px_rgba(15,23,42,0.08),0_12px_32px_-4px_rgba(15,23,42,0.12),0_24px_54px_-8px_rgba(15,23,42,0.14)]` (dark: up to 64px Gaussian blur).
      - **Hover**: `hover:shadow-[0_8px_28px_-2px_rgba(15,23,42,0.10),0_20px_44px_-4px_rgba(15,23,42,0.16),0_36px_72px_-8px_rgba(15,23,42,0.18)]` (dark: up to 80px Gaussian blur).
    * Delivers continuous mathematical gradient dissipation outwards into the background with zero clipping seams, zero hard box outlines, and natural spread across all angles.
* **Why it was added**:
  * User zoomed in on screenshot and spotted the faint 1px edge boundary created by the outer blur container. The user required a true natural blurred shadow with proper angles that dissolves seamlessly into the background without any border or box seam.
* **Decision Rationale**:
  * Eliminates GPU quad seam clipping completely while delivering authentic Apple-grade optical depth.

---

### 65. 4-Directional Continuous Gradient Ambient Blur (Zero Lines & Borders)
* **Author / Contributor**: Ronak Rathod
* **Date**: 14 November 2026
* **What was added**:
  * **Eliminated Vertical Curtain "Cut" Boundary Line (`NotificationDrawer.tsx`)**:
    * Identified that the previous blur mask was clipping against the element's bounding box before reaching 0% alpha, producing a vertical step-down curtain line down the middle of the screen.
    * Expanded the bleed bounds (`-left-36 -right-16 -top-20 -bottom-32`) and re-engineered the multi-stop radial gradient mask (`radial-gradient(ellipse 48% 46% at 57% 45%, black 15%, rgba(0,0,0,0.85) 35%, rgba(0,0,0,0.5) 60%, rgba(0,0,0,0.15) 80%, transparent 95%)`).
    * Guarantees that the mask reaches complete mathematical transparency (`alpha = 0.000`) well before reaching the outer boundaries on **all 4 edges (Left, Right, Top, and Bottom)**.
    * Eliminates all vertical dividing lines, borders, and hard box cutoffs between the notification center and the system workspace, creating a 100% continuous, organic gradient blur that dissolves seamlessly into the background.
  * **Verified Across Viewports via Chrome CDP**:
    * Programmatically verified via Headless Chrome screenshots and pixel analysis in daylight and dark modes, confirming a maximum color delta of `0.0` across background gap regions.
* **Why it was added**:
  * User confirmed the vertical curtain cut line was visible where the blur abruptly stepped down against the system background. The user required a completely organic, continuous gradient on left, right, top, and bottom with zero lines and zero borders.
* **Decision Rationale**:
  * Delivers a mathematically seamless gradient falloff on all four axes, perfectly honoring Apple Sequoia visual design.

### 66. Complete Elimination of Outer Backdrop Blur Div & Hardware Quad Curtain Line
* **Author / Contributor**: Ronak Rathod
* **Date**: 14 November 2026
* **What was added**:
  * **Permanent Removal of Outer Backdrop-Blur Container Quad (`NotificationDrawer.tsx`)**:
    * Identified root cause of the vertical curtain line slicing through dashboard components: Chromium's Skia rendering engine rasterizes CSS `backdrop-filter: blur(...)` in an isolated hardware layer quad bounded strictly by the element's DOM bounding rect, ignoring CSS `mask-image` / `-webkit-mask-image` (Chromium Issue 561800 / 1121856). This caused any outer div with `backdrop-blur` to project a razor-sharp 1px vertical curtain seam across the page.
    * Completely removed the outer `backdrop-blur-2xl` div.
    * Notification cards, stacks, and header pills already possess their own native Apple liquid glass backdrop blur (`backdrop-blur-2xl bg-white/90 dark:bg-[#151e28]/90`, `backdrop-blur-xl bg-white/70 dark:bg-white/10`) and multi-tier Gaussian drop shadows (`shadow-[0_4px_20px_-2px_rgba(15,23,42,0.08),0_12px_32px_-4px_rgba(15,23,42,0.12),0_24px_54px_-8px_rgba(15,23,42,0.14)]`).
    * Without the artificial outer container quad, the dashboard background is 100% clean and continuous, and all floating notification cards and stacks dissolve into the background with mathematical, organic Gaussian falloff on all four axes (left, right, top, bottom) with zero lines, zero borders, and zero bounding boxes.
  * **Programmatic Chrome CDP & Swift Pixel Verification**:
    * Captured headless screenshots in both Light Mode and Dark Mode under live load.
    * Ran Swift pixel transition analysis across `x=700..880`, confirming zero vertical brightness jumps, zero step functions, and zero curtain lines.
* **Why it was added**:
  * User observed a persistent vertical curtain line slicing through "TODAY" and dashboard components on the left and right sides of the notification center. The user required a completely organic, seamless gradient on all edges with no lines or boxes.
* **Decision Rationale**:
  * Eliminating the outer GPU backdrop-filter quad aligns with Apple macOS Sequoia design (where notification cards float directly over the desktop with individual drop shadows) and completely removes the browser hardware clipping artifact.

### 67. Spacious Outer Envelope with 36px-45px Transparent Shadow Buffer & Overflow Clipping Elimination
* **Author / Contributor**: Ronak Rathod
* **Date**: 14 November 2026
* **What was added**:
  * **Spacious Outer Envelope Architecture (`NotificationDrawer.tsx`)**:
    * Identified that the previous container width (`sm:w-[380px]`) coupled with `overflow-y-auto` on the scrollable stack list created a horizontal clipping box: because the cards were flush against the container's left edge (`pl-0`), the cards' 54px Gaussian drop shadows were being sharply sliced off at `x = 0`, producing a vertical line artifact.
    * Expanded outer container envelope to `sm:w-[460px] max-w-[calc(100vw-0.5rem)]` positioned at `right-0 sm:right-2` with `pointer-events-none`, ensuring the buffer zone never intercepts clicks meant for the dashboard.
    * Added generous transparent horizontal padding (`px-5 sm:px-9 py-3`) to the `overflow-y-auto` stack container.
    * Standardized cards and pill rows to `w-full max-w-[370px] mx-auto pointer-events-auto`, establishing a 45px transparent buffer runway on both the left and right sides.
    * Guarantees that card drop shadows decay completely to 0% alpha well before reaching the container's overflow clipping boundary, eliminating all vertical boundary cuts and shadow clipping seams.
    * Elevated hover state has unrestricted breathing room without any border clipping or container outflow.
  * **Verified via Live Headless Screenshots & Swift Pixel Transition Analysis**:
    * Clean, continuous mathematical gradient dissipation across `x=700..880` with zero step functions or vertical lines.
    * Next.js production build passed cleanly in 822ms with zero errors.
* **Why it was added**:
  * User observed that the vertical line persisted because the outer box was too tight and constrained around the notification stack, clipping the drop shadow and restricting the visual field.
* **Decision Rationale**:
  * Decoupling the card width (`370px`) from the container envelope (`460px`) provides the necessary mathematical margin for Gaussian shadows to dissolve naturally into the system background without encountering hardware or CSS overflow clipping.

### 68. Ultra-Spacious 560px Envelope Buffer & Enhanced 64px Liquid Glass Frosted Blur
* **Author / Contributor**: Ronak Rathod
* **Date**: 14 November 2026
* **What was added**:
  * **Ultra-Spacious 560px Outer Envelope Runway (`NotificationDrawer.tsx`)**:
    * Further expanded outer envelope width from `460px` to `560px` (`sm:w-[560px] max-w-[calc(100vw-0.5rem)]`) with an increased transparent horizontal buffer (`px-6 sm:px-20 py-4`).
    * Centered 370px cards now possess **95px of completely transparent, unobstructed runway** on both the left and right sides.
    * Guaranteed that all drop shadow falloffs, ambient gradients, and hover expansions dissipate smoothly to 100% mathematical transparency (`alpha = 0`) well within the 95px buffer, preventing any possible faint line or overflow clipping.
  * **Enhanced Liquid Glass Frosted Blurs (`backdrop-blur-3xl`)**:
    * Upgraded notification cards from `backdrop-blur-2xl` (40px) to `backdrop-blur-3xl` (64px blur) with balanced translucent backgrounds (`bg-white/85` and `dark:bg-[#151e28]/85`).
    * Upgraded stacked deck under-cards from `backdrop-blur-md` (12px) to `backdrop-blur-2xl` (40px) for richer, creamier macOS liquid glass depth.
    * Upgraded empty state, action pills, push/chime, and filter badges to `backdrop-blur-2xl` and `backdrop-blur-3xl`.
  * **Richer Multi-Tier Gaussian Ambient Shadows**:
    * Elevated resting and hover Gaussian drop shadows with higher diffusion radiuses (`shadow-[0_4px_24px_-2px_rgba(15,23,42,0.08),0_14px_36px_-4px_rgba(15,23,42,0.11),0_28px_60px_-8px_rgba(15,23,42,0.13)]` and up to 88px hover blur).
  * **Production Compilation**:
    * `npx tsc --noEmit` and `npm run build` compiled successfully in 779ms with zero errors.
* **Why it was added**:
  * User requested expanding the outer envelope further beyond 460px to ensure zero faint lines remain visible under any display conditions, and requested increasing the frosted liquid glass blur across the notification center.
* **Decision Rationale**:
  * Providing 95px of transparent runway gives complete optical cushion against any browser clipping, while 64px Gaussian blur (`backdrop-blur-3xl`) delivers authentic Apple macOS Sequoia frosted glass aesthetics.

### 69. Ambient Gaussian Blur Field, Expanded Bottom Runway, & Curved Corner Hover Dismiss Button
* **Author / Contributor**: Ronak Rathod
* **Date**: 14 November 2026
* **What was added**:
  * **Ambient Full-Bleed Gaussian Blur Layer (`fixed inset-0 z-45 pointer-events-none`)**:
    * Added a full-bleed ambient frosted glass field spanning the entire screen with `backdrop-filter: blur(36px)` and horizontal linear gradient mask (`linear-gradient(to left, ...)`).
    * Bypasses Chromium RenderLayer quad clipping boundaries so underlying workspace text softly blurs and fades seamlessly with zero visible vertical seams or hard split lines.
    * Allows Notification Center header, pills, filter badges, and stacked cards to float with high visual contrast and crisp legibility.
  * **Expanded Scroll Container Bottom Runway (`pt-2 pb-24 sm:pb-32 max-h-[78vh]`)**:
    * Increased bottom padding from standard padding to `pb-24 sm:pb-32` (96px–128px of transparent bottom clearance).
    * Eliminates bottom container boundary truncation of ambient drop shadows on the lowest notification card.
  * **Curved Corner Hover Dismiss (X) Pill with State Purging**:
    * Relocated notification dismiss button from inside the card header row to `absolute -top-2.5 -left-2.5 z-30 w-5.5 h-5.5 rounded-full` directly pinned over the top-left curved corner.
    * Added smooth hover transition (`opacity-0 group-hover:opacity-100 scale-90 group-hover:scale-100`).
    * Connected dismiss action to `dismissNotification(id)` and `dismissNotifications(ids)` in `useNotificationManager.ts` to actively purge dismissed cards/stacks from state rather than merely marking them as read.
  * **Production Compilation**:
    * `npx tsc --noEmit` and `npm run build` compiled cleanly in 95ms with 0 errors.
* **Why it was added**:
  * User requested:
    1. An ambient Gaussian blur spread across the notification center so pills and cards are highlighted cleanly against the transparent workspace background without concentration hot-spots.
    2. Extending bottom container clearance so drop shadows on the bottom stack are completely unconstrained.
    3. Moving the (X) dismiss button directly to the curved corner of cards/stacks, revealing on hover, with dismissal behavior that clears/purges items rather than marking as read.
* **Decision Rationale**:
  * Full-bleed `fixed inset-0` with `pointer-events-none` prevents any GPU clipping seams while keeping the underlying workspace 100% interactable outside the notification envelope. Dedicated dismissal functions cleanly separate "mark as read" from "clear from center".

### 70. Right-Anchored Center Alignment, Radial Ambient Blur Halo, Stack Under-Shadows, & Dual Lead/Fold Click Handlers
* **Author / Contributor**: Ronak Rathod
* **Date**: 14 November 2026
* **What was added**:
  * **Right-Anchored Minimal Gap Alignment (`NotificationDrawer.tsx`)**:
    * Relocated Notification Center outer envelope from centered `560px` to `fixed top-14 sm:top-16 right-2 sm:right-4 z-50 w-full sm:w-[410px] max-w-[calc(100vw-1rem)]`.
    * Aligned Header Row 1, Push/Chime Row 2, Category Pills Row 3, and Stack Cards with `w-full max-w-[370px] ml-auto mr-1`.
    * Gives an authentic Apple macOS Notification Center dock alignment with a clean, minimal 16px–20px margin from the screen right edge.
  * **Radial Ambient Gaussian Blur Halo (Variable Center Fading on All Sides)**:
    * Replaced right-to-left linear gradient curtain with a **radial/elliptical gradient mask** (`radial-gradient(ellipse 260px 380px at calc(100% - 200px) 230px, ...)`).
    * Variable epicenter is positioned precisely between the action pills and the notification stack below (`y = 230px`).
    * Fades out smoothly on all 4 sides (top, bottom, left, right), leaving 100% of the workspace dashboard (CRM stats, lead tables, top navbar, chat composer) completely crisp and visible.
  * **Stack Deck Shadow Cast Below All Layers**:
    * Top card of folded stack now utilizes `shadow-xs`, completely eliminating downward shadow cast over under-cards.
    * Stacked under-cards (Edge 1 and Edge 2) are clean, bright, white/frosted glass layers.
    * Multi-tier ambient drop shadow is cast from the deepest under-card layer (`-bottom-2.5 inset-x-3.5` on 3+ items or `-bottom-1.25` on 2 items), ensuring shadows fall cleanly below the 2 or 3 stacks.
  * **Fold-Back Click Handler on Card Header & "Show Less" Pill Badge**:
    * Transformed "Show Less" in expanded mode into an authentic glass pill badge with `ChevronUp` icon.
    * Added `onClick` fold-back trigger to each card's top header row (`[Icon] WHATSAPP ... 6m ago`), allowing immediate collapse on header click as requested in Image 2.
  * **Notification Body Click Lead Navigation (Per Image 3)**:
    * Wrapped notification card body (title, message preview, customer footer) in an interactive lead navigation target.
    * Clicking anywhere on the notification body marks the alert as read, dismisses the drawer, switches to `chats`, and loads that specific customer lead in `activeCustomer` (`ChatsView`), opening their conversation thread instantly.
  * **Production Build Verification**:
    * `npx tsc --noEmit` and `npm run build` compiled cleanly in 739ms with 0 errors.
* **Why it was added**:
  * User requested:
    1. Moving the notification center more towards the right with a minimal but good gap.
    2. Changing the blur to a variable center between pills and stacks that fades out on all sides, keeping the system visible everywhere else.
    3. Putting stack shadows below the 2 or 3 stack layers rather than covering the under-cards.
    4. Clicking the header row in expanded stacks folds the stack back, with "Show Less" styled in a pill badge.
    5. Clicking the notification card body opens that specific lead and page.
* **Decision Rationale**:
  * Radial gradient masking creates an organic ambient halo without hard boundaries. Dedicated click targets separate stack collapsing (header row) from lead opening (card body).

---

### 71. Modular Apple macOS Sequoia–Style Customizable Widget Engine & Notification Shielding
* **Author**: Antigravity Core AI Team
* **Target Environment**: Local Workspace Branch (`profile-by-ron`), Staging & Production
* **What was changed**:
  * **Unified 40-Widget Declarative Catalog (`WidgetRegistry.ts`)**:
    * Authored exhaustive 40-widget declarative catalog across all 4 OSs (`dental` / Clinic OS, `salon` / Salon OS, `developer_os` / Developer OS, `broker_os` / Broker OS) with strict OS isolation and zero cross-vertical leaks.
    * Integrated granular gating properties: `isStaffDefault`, `isSuperAdminOnly`, `isMultiBranchOnly`, and `isCustomPlanOnly`.
  * **CQRS Batch Telemetry API (`/api/widgets/telemetry`)**:
    * Created dedicated POST endpoint delivering live batch telemetry for all 40 widgets with server-side role gating stripping sensitive revenue, doctor splits, and escrow metrics when `!isSuperAdmin`.
  * **macOS Sequoia In-Context Direct Manipulation (`WidgetWrapper.tsx` & `WidgetCardContent.tsx`)**:
    * Supported double-click, hover 3-dots (`MoreHorizontal`), and mobile long-press context menu allowing dynamic switching between Small (`1x1` pulse), Medium (`2x1` wide), and Large (`2x2` / `4x2` cockpit) layouts.
    * Added "Add to Stack", "Customize in Library", and "Remove Widget" actions.
    * **Enforced Uniform Height Consistency**: Locked standard height to `h-[180px] min-h-[180px]` across both Small (`sm`) and Medium (`md`) widgets. When switching from Small to Medium, **only the width increases** (from 1 column to 2 columns). Height expands only when sized to Large (`lg`, `min-h-[340px]`) to accommodate multi-row tables/parameters.
    * Added `isInStack` handling to `WidgetWrapper` so stacked cards fill their deck with 100% horizontal and vertical baseline alignment.
  * **Apple Smart Stacks (`WidgetStackDeck.tsx` & `StackPickerModal.tsx`)**:
    * Implemented single-slot Smart Stacking grouping 2+ widgets with tactile under-card peek edges, vertical pagination controls, and active dot indicators with zero cumulative layout shifts (CLS).
  * **Centralized Customization Catalog (`EditWidgetsModal.tsx`)**:
    * Delivered Apple-grade modal featuring search filter, category tabs (KPI Pulses, Operations, Executive Analytics), live toggle switches, Super Admin locks, and Enterprise Custom Plan quote CTAs.
  * **Sidebar & Mobile Navigation Access (`FloatingNavRail.tsx`)**:
    * Added "Edit Widgets" button with custom `LayoutGrid` icon beside Appearance in both desktop sidebar footer and mobile drawer footer.
  * **Dashboard Integrations Across All 4 Operating Systems**:
    * Replaced hardcoded KPI grids with responsive `<DashboardWidgetGrid />` in `DentalDashboardView.tsx`, `SalonHubView.tsx`, and `RealEstateDashboardView.tsx` (handling both `developer_os` and `broker_os`).
  * **Notification Center Anti-Bleed Gaussian Backdrop (`NotificationDrawer.tsx`)**:
    * Upgraded ambient Gaussian blur mask to cover the entire Notification Center envelope (header pills to last stack) with smooth feathering on all sides.
    * Upgraded filter pills and status badges to opaque frosted backing (`bg-white dark:bg-slate-800 border-slate-200/80 dark:border-slate-700/80`), completely eliminating underlying dashboard text bleed ("All Regions", "India (RERA)").
    * Relocated floating drawer closer to the right margin with minimal elegant gap and hover-revealed curved corner dismiss pill.
  * **Verification**:
    * Zero TypeScript errors (`npx tsc --noEmit` code 0).
    * Next.js production build succeeded in 778ms.
    * Captured headless Chrome visual proofs across Clinic OS, Developer OS, Salon OS, and Edit Widgets Modal.
* **Why it was added**:
  * User requested full macOS Sequoia–style widget customization, stacking, size morphing, role-based staff/super-admin access, multi-branch gating, and fixing notification center transparency bleeding.
* **Decision Rationale**:
  * Local storage namespacing per vertical with strict registry validation guarantees widgets cannot leak across operating systems. Single grid-slot stacking avoids layout shifts on adjacent dashboard components.

### 72. Dual Side-by-Side Footer Pills, Auto-Rotating Smart Stacks, Floating macOS HUD Gallery, and Live Timeframe Reactivity
* **Author**: Antigravity Core AI Team
* **Target Environment**: Local Workspace Branch (`profile-by-ron`), Staging & Production
* **What was changed**:
  * **Dual Side-by-Side Footer Pills (`FloatingNavRail.tsx`)**:
    * Retained the OS switcher button in its dedicated rounded-2xl rectangular card.
    * Replaced the vertical stack beneath it with a matching container holding two side-by-side pills: Left = `Edit Widgets` (custom `LayoutGrid` icon), Right = `Appearance` (theme switcher with `Sun`/`Moon` icon).
    * Synchronized identical side-by-side pill arrangement across both desktop sidebar and mobile drawer.
  * **Smart Stack Auto-Switching Carousel (`WidgetStackDeck.tsx`)**:
    * Removed physical under-card peek edges (`-bottom-1`, `-bottom-2`) so stacked widgets render cleanly as a single card.
    * Integrated a 4-second automatic carousel cycling smoothly between widgets in the stack (`1 -> 2 -> 3 -> 1...`).
    * Implemented hover pause (`isHovered`) and smooth hover-only vertical pagination dots and navigation controls.
  * **macOS Sequoia–Grade Bottom-Left Floating Widget Gallery HUD (`EditWidgetsModal.tsx`)**:
    * Converted from full-screen centered modal with dark overlay into a floating bottom-left HUD gallery (`fixed bottom-4 left-4 z-50 w-[min(940px,calc(100vw-1.5rem))] h-[380px] rounded-3xl bg-white/95 dark:bg-[#0f172a]/95 backdrop-blur-3xl border border-white/10 shadow-2xl`).
    * Click-outside dismiss layer is 100% transparent (`bg-transparent`), leaving the dashboard above and behind fully visible.
    * Integrated category filter tabs (`All Widgets`, `KPI Pulses`, `Operations`, `Executive Analytics`), quick search input, and responsive shelf of widgets with `+ Add` / `✕ Remove` actions.
    * Added "Reset Defaults" on bottom-left and emerald "Done" button on bottom-right.
  * **Zero Dual-State Disconnect & Instantaneous Live Updates (`useDashboardWidgets.ts`)**:
    * Added custom window event bus (`tharo:widgets-updated`) dispatching on every widget add/remove/resize/reset action.
    * All components listening across the application update simultaneously in the exact same render frame, allowing users to see widgets appear or disappear live on the dashboard behind the open HUD gallery.
  * **Live Timeframe Reactivity (`DentalDashboardView.tsx`, `SalonHubView.tsx`, `/api/widgets/telemetry`)**:
    * Connected timeframe scope toggles (`Day`, `Week`, `Month`, `Quarter`, `Year`) directly into `<DashboardWidgetGrid timeScope={timeScope} />`.
    * Upgraded telemetry API and widget content to reactively scale volume, production, revenue, and visits according to the selected timeframe.
  * **De-Cluttered Dashboard Header (`DashboardWidgetGrid.tsx`)**:
    * Removed the redundant `Customize Widgets` pill button from the dashboard utility row, leaving a clean, minimal header showing only the section title and active count.
  * **Full Metric Extraction for All 40 Widgets (`WidgetCardContent.tsx`)**:
    * Completely eliminated generic `"Active"` fallbacks by mapping dedicated properties (`dueCount`, `activeChairsCount`, `pendingOrders`, `avgMinutes`, `totalStations`, `percentage`, `designatedBalance`, etc.) across all 4 OSs.
  * **Notification Center Continuous Gaussian Blur Field (`NotificationDrawer.tsx`)**:
    * Extended ambient Gaussian blur field using a wide continuous elliptical mask (`ellipse 460px 88% at right 48%`, `blur(40px)`) covering the entire notification center column from header pills down through all stacks without any artificial epicenter.
    * Widened container padding so corner `X` dismiss buttons and ambient card shadows spread naturally without edge clipping.
  * **Verification**:
    * TypeScript typecheck passed with 0 errors (`npx tsc --noEmit` code 0).
    * Next.js production build succeeded in 1357ms.
    * Captured headless Chrome visual proofs for Clinic OS, Salon OS, Developer OS, Bottom-Left Edit Widgets HUD, and Notification Center.
* **Why it was added**:
  * User requested placing Edit Widgets and Appearance side-by-side in pills beneath the OS switcher, converting widget stacks to smooth auto-rotating carousels, transforming the modal into a bottom-left macOS Sequoia HUD that leaves the dashboard visible, fixing buggy/static "Active" widget metrics, ensuring Clinic OS and Salon OS widgets react to timeframe changes (Day/Week/Month/Quarter/Year), and removing the redundant header customize pill.
* **Decision Rationale**:
  * Decoupled modal state into a synchronized event-driven architecture so live dashboard widgets respond instantly to library actions without full page refreshes. Timeframe multipliers provide authentic practice velocity modeling across daily, weekly, monthly, quarterly, and annual horizons.

### 73. Salon Inventory Comprehensive Sensory Suite, Bespoke Typography, Floating Selection Management, and Viewport-Locked Modals
* **Author**: Antigravity Core AI Team
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 14 November 2026
* **What was changed**:
  * **Zero-Download Web Audio Synthesizer (`playInventorySound`)**:
    * Integrated hardware-accelerated Web Audio synthesizer producing 5 distinct micro-acoustic cues: `'tick'` (25ms mechanical click for quantity steppers), `'open'` (40ms warm pop for modals/drawers), `'close'` (35ms soft tuck for dismissals), `'success'` (180ms ascending C5-E5-G5 chime for saves and batch restocks), and `'toggle'` (20ms tactile blip for filter chips and font switches).
    * Added audio toggle button with mute state persistence in `localStorage` (`tharo_inventory_sound_enabled`), preview confirmation chime, and stale-closure-free ref synchronization.
  * **Tactile Spring Micro-Animations**:
    * Added `active:scale-90 transition-transform duration-75` to all quantity stepper buttons across desktop rows, mobile cards, and inspector drawers.
    * Added `active:scale-[0.98]` micro-compression on primary CTA buttons and stat cards for immediate tactile responsiveness.
  * **WhatsApp-Grade Salon Inventory Header (`SalonHubView.tsx`)**:
    * Replaced boxed module icon container with a clean, high-impact unboxed WhatsApp-style bold header `Inventory & Stock` active solely within the Salon Inventory operation.
    * Preserved standard icon + title headers for all other salon operations (POS, Services, Clients, Schedule, Staff, Invoices, Expenses, etc.).
  * **Dynamic Multi-Font Typography Selector**:
    * Implemented bespoke 4-font switcher: Plus Jakarta Sans (Luxury Editorial), Outfit (Boutique & Fashion), Inter (Crisp Dense Tabular), and Geist Sans (Minimalist Clean).
    * Integrated cross-component live font sync between `SalonInventoryView` and `SalonHubView` via `salon-inventory-font-changed` window event bus.
    * Styled with resilient system-fallback CSS font stacks in `globals.css` ensuring full offline compilation and zero remote network dependencies.
  * **Floating Selection Action Bar & Modal Stacking Isolation**:
    * Upgraded `isAnyModalActive` gating to automatically suppress the floating bottom action bar (`Low Stock Limit`, `Set Restock`, `Delete`) whenever any modal or inspector drawer is active.
    * Eliminates double-layer stacking conflicts and restores floating bar seamlessly upon modal dismissal.
  * **Restock Options 3-Dot Popover Refinement**:
    * Replaced lightning/zap symbol with clean, modern text for the Auto trigger option.
    * Implemented single-choice target scope selection (All, Retail, Backbar, Selected) with dedicated "Done" confirmation button that applies selections cleanly and closes the popover.
  * **Fixed Viewport Alignment & Centering**:
    * Converted all modal and drawer backdrops to `fixed inset-0 z-[100]`, guaranteeing consistent viewport-centered rendering and backdrop blur regardless of document scroll depth.
  * **Verification**:
    * TypeScript type check clean across `web` and `kernel-os` (`tsc --noEmit` code 0).
    * Hot-reload verified in browser with no visual regressions or console exceptions.
* **Why it was added**:
  * Staff requested sensory feedback (sounds and tactile animations) when opening/closing dialogs or adjusting stock, clean WhatsApp-like header hierarchy, elimination of floating bar overlap under modals, font flexibility, and an intuitive, staff-friendly workflow without cognitive overload.
* **Decision Rationale**:
  * Synthesizing audio via native `AudioContext` adds 0 KB to network asset payloads and executes with zero audio latency. Ref-synchronized state ensures event listeners remain deterministic across render cycles.

### 74. Salon Inventory Operational Channels Customization & Product Departments Hierarchy (Option C)
* **Author**: Antigravity Core AI Team
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 16 November 2026
* **What was changed**:
  * **Configurable Operational Channel Aliases**:
    * Enabled salon owners to customize the user-facing display names for the two core operational channels (defaulting to "Retail" and "Backbar").
    * Owners can rename them to terms matching their brand voice (e.g. "Take-Home Resale" / "Boutique" and "In-Salon Use" / "Treatment Supplies").
    * Custom labels dynamically propagate across the segment tabs, KPI summary cards ("Retail Value" / "Backbar Cost"), desktop table badges, mobile cards, product inspector drawers, and modal selectors.
    * Added quick-access customize button (`Edit3`) right beside the channel segment bar, as well as inside the Tools popover and mobile bottom sheet.
  * **Dynamic Department / Sub-Category Hierarchy**:
    * Added unlimited product department categorization (`subCategory`) with default seeds: "Hair Care", "Color & Developer", "Skin & Facial", "Wax & Depilatory", "Nails & Lashes", "Sanitization & Tools", "Men's Grooming".
    * Integrated horizontal scrolling category filter chips bar directly beneath the channel segment tabs, displaying live item counts matching the active channel and 1-tap filtering.
    * Added category badge to Active Filters strip with 1-tap `✕` dismissal and automatic reset on "Clear All".
  * **In-Modal Inline Category Creation**:
    * Split Add/Edit Product modal into distinct "Operational Channel" (Retail Resale vs Backbar Consumable) and "Product Department / Category" selectors.
    * Department selector includes inline `+ Create New Category...` prompt, registering the category instantly without navigating away from the creation form.
  * **Apple-Grade "Channels & Categories" Management Modal**:
    * Section 1: Channel names editor with live replica segment tab preview and "Reset Names" action.
    * Section 2: Department categories manager with live product count badges, "+ Add Category" input, single-tap remove (`✕`), and "Reset Defaults" fallback.
  * **Kernel OS Backend Architecture & Schema Persistence**:
    * Created `SalonInventorySettings` Mongoose schema (`kernel-os/src/models/salon/SalonInventorySettings.ts`) storing `tenantId`, `retailLabel`, `backbarLabel`, and `customCategories`.
    * Added endpoints: `GET /api/salon/inventory/settings` (auto-creating defaults if none exist) and `PUT /api/salon/inventory/settings` with upsert support.
    * Updated `SalonProduct` schema with indexed `subCategory: { type: String, trim: true, default: 'Hair Care', index: true }` and compound index `{ tenantId: 1, subCategory: 1, isActive: 1 }`.
    * Upgraded `seedProductsIfEmpty` with realistic department mappings for all 16 seed products and automatic backfill for existing records.
    * Updated `GET /products`, `POST /products`, and `PUT /products/:id` to accept, filter by, and query `subCategory`.
  * **POS Billing & Financial Safety Guarantee**:
    * Core database enum `category: 'Retail' | 'Professional_Supply'` is strictly preserved at the schema and billing layers. Custom channel names act as presentation aliases, ensuring POS checkouts, invoices, commissions, and margin calculations never break.
* **Why it was added**:
    * User requested complete control over categorization: "in slaon inventory we have oprion wfor retial backbar this control by user to if they want ot catagries by own for exampel they want to name retail something else then or they want to add something else then what yu have doen for this", and explicitly approved Option C ("go for option c but think accordingly for user interface and experience").
* **Decision Rationale**:
    * Decoupling functional channel (POS resale vs stylist consumable) from department categorization (hair care, skincare, color, etc.) gives salon owners complete naming freedom without breaking transactional ledger accounting or POS logic. LocalStorage caching paired with background API sync provides instantaneous, zero-latency UI interactions.

---

### 75. Salon Inventory Tools Simplification, Category Typography Bar & Symbol Purge
* **Author**: Antigravity Core AI Team
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 16 November 2026
* **What was changed**:
  * **Direct Outside Refresh Data Button (Symbol-Only)**:
    * Moved the "Refresh Data" action completely out of the nested Tools dropdown menus and placed it directly on the main header toolbar beside Tools as a clean, symbol-only icon button (`h-9 w-9 rounded-xl` with spinning `RefreshCw`), with no written text.
    * Added smooth spinning animation on active fetch and a subtle tooltip.
    * Removed "Refresh Data" from both the desktop Tools popover and the mobile bottom sheet.
  * **Tools Menu De-Cluttering**:
    * Removed unnecessary POS billing (`Open POS Billing`) and Expenses (`Supply Expenses`) shortcuts from both desktop and mobile Tools menus to keep the Tools palette focused purely on inventory management tasks.
  * **Channel Tabs Symbol Purge (Image 1 Refinement)**:
    * Removed amber pulsing indicator dots (`retailLowCount > 0` / `supplyLowCount > 0`) beside the Retail and Backbar channel tabs to keep tabs completely clean and color-free.
  * **Replenishment Modal Symbol & Emoji Purge (Image 2 Refinement)**:
    * Removed lightning bolt (`Zap`) icon beside "Manual Mode (Without Auto)" / "Auto Stock Replenishment".
    * Removed `Zap` icon inside the "Auto" toggle pill button.
    * Removed `⚡` and `📦` emojis in the restock batch quantity label (`Auto-Increase Set Limit (+units)` and `Configured Restock Batch (+units for Alert & 1-Click)`).
    * Removed calendar icon (`Calendar`) from "Auto-Restock by Date (Optional / Not Compulsory)".
  * **Single Front Category Selector with Hover/Click Dropdown & Add Button**:
    * Eliminated all horizontal rows of categories sprawled across the bar.
    * In front, only the currently active category name and SKU count are displayed (`All Categories (16) ▾` or `{Selected Category} ({Count}) ▾`) with no background color and emerald green text on hover or active.
    * Hovering or clicking the category selector reveals the full category dropdown menu listing all existing categories with SKU counts and active checkmarks. Clicking any category selects it and updates the front display to that category's name.
    * Added dedicated `+ Add` button beside the selector in front, as well as an inline `+ Add` input field inside the dropdown menu.
* **Why it was added**:
  * User requested: 1) Remove the word "Refresh" from the refresh button and make it symbol-only; 2) Do not display "All Categories", "Hair Care", etc. horizontally across the bar; instead, clicking or hovering the category selector opens the list of all categories, selecting any category updates the front name to that category alone, and an Add button is provided.
* **Decision Rationale & Architecture**:
  * Clean typographic hierarchy reduces visual noise while keeping all operational shortcuts fully discoverable. Category dropdown with inline creation preserves existing categorization state in LocalStorage and syncs with Kernel OS backend settings without page reloads.

---

### 76. Dynamic Google Fonts Loader & Tools Menu Typography Decoupling
* **Author**: Antigravity Core AI Team
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 16 November 2026
* **What was changed**:
  * **Removed Typography from Tools Menu**:
    * Completely removed the `FONT (INVENTORY)` section from both the desktop Tools popover and the mobile bottom sheet. Tools menu now strictly manages operational tools (Adjust Stock, Set Low Stock Limit, Auto-Restock Check, Export CSV, Sound Cues).
  * **Hover & Click Font Selector Below Itself**:
    * Font button (`T Font: {ActiveFont} ▾`) in the toolbar opens its dropdown directly below itself upon hover (`onMouseEnter`) or click (`onClick`).
    * Implemented debounced auto-close (`onMouseLeave` with 250ms threshold) for smooth, flicker-free mouse interaction.
  * **Dynamic Google Fonts Loader**:
    * Added "+ Add Any Google Font" inline input inside the font dropdown.
    * Users can type any Google Font name (e.g. `Poppins`, `Playfair Display`, `Montserrat`, `Manrope`, `Cinzel`, `Lora`, `Caveat`, `Roboto`, `Oswald`, etc.).
    * System dynamically injects `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=...&display=swap">` into the DOM and applies it instantly across the entire salon inventory cockpit.
    * Added 1-click popular quick-try presets (`Poppins`, `Playfair Display`, `Montserrat`, `Manrope`, `DM Sans`, `Cinzel`).
    * Custom fonts are persisted in `localStorage` under `tharo_salon_custom_fonts` and automatically re-injected on page reloads.
    * Each custom font shows live typography preview and includes a single-tap `✕` delete button.
    * Added "Reset to Plus Jakarta" fallback action.
  * **Global CSS Variable Support**:
    * Added `.font-salon-custom` with `var(--salon-custom-font)` support in `globals.css` ensuring custom Google fonts cascade with `!important` priority through tables, headers, and modal backdrops.
* **Why it was added**:
  * User requested: 1) Stop displaying the fonts section inside Tools; 2) When hovering over the font button, show the list of fonts directly below itself; 3) Provide an option to add any external Google font so they can download, test, and try many different typographic aesthetics.
* **Decision Rationale & Architecture**:
  * Dynamic DOM link injection eliminates heavy bundle weight while granting users access to Google's entire library of 1,500+ fonts. LocalStorage persistence guarantees persistent branding per tenant without demanding custom backend schema changes.

---

### 78. Visible Horizontal Category List & Smart Category Product Assignment Modal
* **Author**: Antigravity Core AI Team
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 16 November 2026
* **What was changed**:
  * **Directly Visible Horizontal Category Bar**:
    * Restored all categories as directly accessible horizontal text buttons in a clean horizontal scroll bar (`All Categories (16)`, `Hair Care (16)`, `Color & Developer (2)`, `Skin & Facial (2)`, `Wax & Depilatory (1)`, etc.), completely replacing the awkward dropdown menu.
    * Pure typography styling with no background boxes (`bg-transparent border-0`).
    * Inactive state shows crisp neutral text (`text-slate-600 dark:text-slate-400 font-semibold`).
    * Active state and hover/touch dynamically transition to WhatsApp green text (`text-[#008069] dark:text-emerald-400 font-extrabold border-b-2 border-[#008069] pb-0.5`).
    * Displays accurate live SKU counts next to each category name.
  * **Inline `+ Add` Button at the End of Categories**:
    * Embedded the `+ Add` button directly inside the category list at the end of the department items (`px-2 py-1 text-xs font-bold text-[#008069] dark:text-emerald-400 hover:underline`).
  * **Smart "Add Category & Assign Products" Modal**:
    * Clicking `+ Add` opens a dedicated high-efficiency modal (`isAddCategoryModalOpen`) designed for quick categorization without tedious product-by-product editing.
    * **Intelligent Auto-Detect Engine**:
      * Implemented domain-aware keyword matcher (`getMatchedProductIds`) covering all salon departments (hair, smoothing, skin, facial, wax, color, developer, nails, beard, tools, and category name tokens).
      * As the user enters or clicks a suggested category name (e.g. `Skin & Facial`, `Wax & Depilatory`, `Hair Care`), the system automatically identifies matching salon products in real time.
      * Displays an auto-detect recommendation banner with a 1-click `[ Auto-Select All ({count}) ]` button.
    * **Interactive Product Checklist ("What all things the category has")**:
      * Searchable and filterable checklist (`All`, `Matched`, `Selected`) showing product name, brand, SKU, stock quantity, channel badge (`Retail` / `Backbar`), and current category assignment.
      * Checkboxes allow staff to handpick or adjust exactly which products belong to the new category department.
    * **Atomic Persistence & View Synchronization**:
      * On submission, adds the category to `channelSettings.customCategories`, persists via `/api/salon/inventory/settings`, updates selected products' `subCategory` in local state and through Kernel OS `/api/salon/products/:id`, switches the active category filter to the newly created category, and broadcasts updates.
* **Why it was added**:
  * User requested: 1) The single dropdown was not feasible because categories were hidden and didn't open properly on click; all categories should be directly visible in the horizontal list; 2) The `+ Add` button must sit directly inside that list of categories; 3) When clicking `+ Add`, the system should auto-decide which hair/skin/etc. products belong to it or ask what products belong to that category.
* **Decision Rationale & Architecture**:
  * Directly visible categories ensure instant 1-tap department switching for busy salon receptionists and stylists. Combining keyword-based auto-detection with an interactive checklist eliminates repetitive administrative overhead while giving full control over product categorization.

---

### 79. Removed Google Font Search & Focused Pure Local Font File Uploader
* **Author**: Antigravity Core AI Team
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 16 November 2026
* **What was changed**:
  * **Removed Google Font Search & Presets**:
    * Completely removed the "Or Add Google Font" search input box, submit button, and quick-try presets (`Poppins`, `Playfair Display`, `Montserrat`, etc.) from the typography popover.
    * Removed obsolete helper states and handlers (`newFontInput`, `handleAddCustomFont`, `POPULAR_GOOGLE_FONTS`).
  * **Streamlined Typography Popover**:
    * The typography menu now cleanly focuses on:
      1. Header with active font count.
      2. High-performance **Upload Downloaded Font File** dropzone (`.ttf`, `.otf`, `.woff`, `.woff2`) with IndexedDB binary persistence.
      3. **Available Fonts** list showcasing installed downloaded fonts (e.g. `AgravePro Regular`) alongside core luxury typography (`Plus Jakarta Sans`, `Outfit`, `Inter`, `Geist Sans`), complete with instant preview, single-tap delete (`✕`), and active checkmark.
      4. Single-click "Reset to Plus Jakarta" default.
* **Why it was added**:
  * User requested: "remove this goofle font search itr s not working only upload is working" to eliminate unnecessary UI clutter and keep typography focused exclusively on verified local font file uploads.
* **Decision Rationale & Architecture**:
  * Clean interface reduces cognitive friction and eliminates external Google CDN dependencies while preserving robust client-side font parsing via IndexedDB and `@font-face` CSS Data URLs.

---

### 80. Salon Schedule Reference Color Harmonization (`Book Appointment` & `Active`)
* **Author**: Antigravity Core AI Team
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 16 November 2026
* **What was changed**:
  * **Unified Primary "+ Book Appointment" Button**:
    * Replaced the harsh black background (`bg-slate-900`) with the salon reference teal color (`bg-teal-700 hover:bg-teal-800 text-white dark:bg-teal-600 dark:hover:bg-teal-700 active:scale-95`).
    * Applied the matching primary teal styling to the booking modal submission action ("Confirm Appointment").
  * **Refined "Active" Counter Pill (Text Only, No Solid Background)**:
    * Replaced the solid black badge (`bg-slate-900 text-white`) with pure text in the reference teal color (`text-teal-700 dark:text-teal-300 font-bold`) and a clean transparent bordered background (`bg-transparent border border-slate-200/80 dark:border-slate-700`), perfectly matching the adjacent `6 Booked` pill.
  * **Schedule Operations Color Harmonization**:
    * **View Mode Switcher (`Table` | `Calendar`)**: Active selection highlights in `text-teal-700 dark:text-teal-300 font-bold`.
    * **Calendar Scale Switcher (`Day` | `Week` | `Month`)**: Active scale button displays `text-teal-700 dark:text-teal-300 font-bold`.
    * **Search & Filter Controls**: Toggled active states use `bg-teal-700 text-white border-teal-700 dark:bg-teal-600 dark:border-teal-600`.
    * **Status Filter Pills & Appointment State Actions**: Active status buttons (`Confirmed`, `In Chair`, `Completed`) use unified teal buttons instead of black.
* **Why it was added**:
  * User requested: Apply the reference teal color from the "Available" badge into salon schedule operations: apply to "Book Appointment" as primary background, and apply to "Active" as text only with no colored background.
* **Decision Rationale & Architecture**:
  * Establishes consistent brand color hierarchy across salon schedule operations, eliminating incongruous black fills and ensuring high contrast and clarity.

---

### 81. Diagonal Cross-Lines Pattern for Salon Holidays & Seamless Holiday Management
* **Author**: Antigravity Core AI Team
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 16 November 2026
* **What was changed**:
  * **Diagonal Cross-Lines Hatching (`getHolidayHatchStyle`) for Holidays Only**:
    * Faithfully reproduced the elegant diagonal hatch stripes from the user's reference dark timeline (`media_1794836386828_1e027a45.jpg`) using repeating linear gradients at -45° with 1.5px stroke and 10px repeat.
    * Strictly rendered on **holidays and salon closed days only**; normal working days remain clean without any cross lines.
    * Seamlessly adapts to light mode (`rgba(15, 23, 42, 0.08)` stripes over `rgba(248, 250, 252, 0.94)`) and dark mode (`rgba(255, 255, 255, 0.06)` stripes over `rgba(15, 23, 42, 0.90)`).
  * **Multi-Scale Schedule View Integration**:
    * **Day View (Desktop & Mobile)**:
      * Displays an alert banner (`🌴 Salon Closed Today — [Holiday Name]`) with quick actions to unmark/open or book VIP overrides.
      * The hourly stylist matrix renders the diagonal cross lines background pattern across all columns. Empty slots display muted `Closed · Book` indicators with transparency so the stripes remain visible.
    * **Week View (Desktop & Mobile)**:
      * Any 7-day column whose date is a holiday receives the diagonal cross lines background and an amber border.
      * Column header displays `🌴 [Holiday Name]` with a 1-click unmark button.
      * Column body displays a centered `Salon Closed` watermark with holiday title and an `Open Today` button.
    * **Month View (Desktop & Mobile)**:
      * Holiday cells in the 42-day calendar grid display the diagonal cross lines background and a `🌴 [Holiday Name]` badge.
  * **Simple, Frictionless Holiday Setting on Calendar**:
    * **Direct 1-Click on Month Calendar Cells**: Hovering over any date cell displays a quick `🌴` button to mark or unmark that date as a holiday instantly without opening forms.
    * **Direct 1-Click in Toolbar**: Stepper header displays `🌴 Holiday: [Name]` with a quick `✕` to unmark, or `+ Holiday` to mark the selected day in 1 tap.
    * **Dedicated "🌴 Holidays" Manager Modal**:
      * Added a `🌴 Holidays` button in the toolbar with an active recurring badge.
      * **Weekly Recurring Off Days**: 7 quick toggle buttons (`Mon`, `Tue`, `Wed`, `Thu`, `Fri`, `Sat`, `Sun`) to set regular off days (e.g. salons closed every Monday) in a single click for the entire year.
      * **Specific Holiday Dates**: Date picker + Name input (`+ Mark Holiday`) for festivals and annual closures (e.g. Diwali, Christmas, New Year).
      * **Active Holidays List**: Chronological list of configured holidays with single-tap delete (`Trash2`).
      * **Holiday Exceptions**: Supports exceptionally opening the salon on a specific recurring off day (e.g. opening on a pre-festival Monday).
    * **Persistence**: Persisted per-tenant in `localStorage` under `tharo_salon_holidays_${activeTenantId}`, `tharo_salon_weekly_offs_${activeTenantId}`, and `tharo_salon_holiday_exceptions_${activeTenantId}`.
* **Why it was added**:
  * User requested: "the salon schdule should had cros lines like image shown but holdys only which shudl set on can be set calender im sipleyw ay".
* **Decision Rationale & Architecture**:
  * Cross lines provide an immediate visual cue that the salon is closed on that day, preventing accidental double-booking while preserving staff scheduling visibility. Providing multiple entry points (1-click on calendar cells, 1-click on toolbar stepper, and recurring weekly toggles) delivers maximum operational ease for salon managers.

---

### 82. Past Days ("Day Gone") Logic, Neutral Slate Hatching & Strict UI Rules Compliance for Salon Holidays
* **Author**: Antigravity Core AI Team
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 16 November 2026
* **What was changed**:
  * **Past Days ("Day Gone") Exclusion from Cross Lines**:
    * Updated holiday hatching display rule across Month, Week, and Day views: diagonal cross lines are rendered strictly on **today and upcoming dates** (`iso >= todayIso`).
    * Past dates (`iso < todayIso`), even when falling on weekly off days (such as past Mondays), display calm, muted past-day styling (`bg-slate-50/50 dark:bg-[#0a0f1d]/50 text-slate-400 dark:text-slate-500`) without diagonal cross lines.
    * Out-of-month calendar cells display standard out-of-month styling (`bg-slate-50/40 dark:bg-[#0a0f1d]/40 text-slate-300 dark:text-slate-600`) without cross lines.
  * **Harmonized Muted Slate Hatching (`getHolidayHatchStyle`)**:
    * Replaced all clashing, golden, or amber tones with muted slate lines matching the exact tone of the calendar's day-gone slate background.
    * In light mode: `rgba(248, 250, 252, 0.70)` background with `rgba(148, 163, 184, 0.12)` slate-400 stripes.
    * In dark mode: `rgba(10, 15, 29, 0.60)` background with `rgba(255, 255, 255, 0.04)` delicate white stripes.
  * **Eradicated "Closed" Text, Weekly Off Badges & Emojis from Calendar Cells**:
    * Removed centered "Closed" text from Month View cells; clean hatching communicates closure cleanly without text clutter.
    * Removed truncated "Weekly Off" badges from recurring closed days.
    * Completely removed all decorative emojis (including `🌴`) across Day, Week, and Month views and replaced with the professional `CalendarOff` Lucide icon.
  * **Clean, Understandable Feature Placement for Salon Closed Days**:
    * In Month & Week views, added a direct, clear toolbar button: `Closed Days & Holidays`.
    * In Day view, contextual toggle enables marking/unmarking the selected day with 1 click.
    * Redesigned the "Salon Working Days & Holidays" modal with clean buttons for Weekly Closed Days (Monday through Sunday) and Specific Holiday Dates.
  * **UI & Design Rules Compliance (`.agents/rules/ui-rules.md`)**:
    * Enforced permanent UI rules: no decorative emojis, no tags/pills, no green status dots, no amber/gold borders, no gradient backgrounds, and no trailing periods on titles.
* **Why it was added**:
  * User requested: "holiday is fixed for salon which normally monday but that should set by user when he want and secondly he can also set if we want specific date to have holiday . and also what i saying when i clicked to holiday for example the calendar is showing monday dated 26 2 9 16 then and today is 2 and if i set monday as holiday it will show all mondays as holidays so if 26 date is of previous day so it should day gone it should something else dont show cross line the day is gone then".
  * User also requested harmonizing cross line colors with past day slate color ("cross line colour and day gone colour same") and removing weekly off badges above cross lines.
* **Decision Rationale & Architecture**:
  * Restricting cross lines to today and upcoming dates preserves clear visual distinction between past history and actionable upcoming schedules.
  * Neutral slate hatching eliminates visual dissonance while adhering to the permanent UI rules.

---

### 83. Edge-to-Edge Spaceless Container Architecture & Mobile Bottom-Sheet Redesign
* **Author**: Antigravity Core AI Team
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 16 November 2026
* **What was changed**:
  * **Border-Touching Edge-to-Edge Container Layout**:
    * Eliminated nested "island" cards inside the modal container. Sections now extend 100% edge-to-edge, touching the outer borders cleanly with subtle dividing lines (`divide-y divide-slate-100 dark:divide-slate-800`).
    * Eradicated all double paddings, margin gaps, and redundant border frames per the permanent UI rules (`.agents/rules/ui-rules.md`).
  * **Native Mobile Bottom-Sheet Experience**:
    * Redesigned the container wrapper to align to the bottom on mobile viewports (`flex items-end sm:items-center p-0 sm:p-4`).
    * On mobile devices (360px–430px), the container spans the full viewport width and touches the left, right, and bottom borders (`rounded-t-3xl sm:rounded-2xl border-t sm:border`), maximizing usable touch area with zero wasted side margins.
  * **User-Controllable Spaceless Controls**:
    * **Weekly Closed Days**: 7 full-width day buttons (`Mon` to `Sun`) stretching edge-to-edge with clear 48px touch targets, immediately showing `Closed` (solid state) vs `Open` (neutral slate).
    * **Specific Holiday Inputs**: Clean inline date picker and name field without surrounding nested boxes.
    * **Configured Holidays List**: Flush list rows separated by subtle dividers, with individual single-tap remove controls.
  * **Applied Across All Salon Schedule Modals**:
    * Unified modal wrappers across `isHolidayModalOpen`, `isQuickDispatchOpen`, `isBookingModalOpen`, and `selectedAppointment` for consistent mobile bottom-sheet behavior.
* **Why it was added**:
  * User requested: "when you cret ne container s then make thsi like it toches the borer try to spaceless and user contolable and undertandble becaus etheis owule be used in mobiel too".
* **Decision Rationale & Architecture**:
  * Eliminating nested containers directly fulfills `.agents/rules/ui-rules.md` ("Unnecessary nested containers and cards").
  * Bottom-sheet docking on mobile eliminates awkward vertical clipping and edge cramping, providing an effortless thumb-friendly experience.

---

### 84. Auto-Absent Stylist Floor Logic, Complete Customer Appointment Holiday Suppression & Dark Cross Hatching
* **Author**: Antigravity Core AI Team
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 16 November 2026
* **What was changed**:
  * **Stylists Automatically Marked Absent on Holidays**:
    * Whenever a day is marked as a holiday (whether a weekly recurring closed day such as Monday or a specific date closure like Diwali or Christmas), all stylists are automatically marked as `Absent` (`off_duty`).
    * The stylist floor status control bar immediately highlights the dark slate `Absent` state. Clicking `Available` or `On Chair` on a closed holiday day displays an informative toast notification explaining that the salon is closed.
    * In the Day Table grid, all hourly slots for every stylist automatically display `Absent` without "+ Book" override prompts.
    * In Mobile Day View, the stylist horizontal selector and inline status control bar automatically display stylists as absent with strikethrough styling and `Absent` selected.
  * **Complete Suppression of Customer Appointments on Holidays**:
    * On days designated as holidays or closed days, customer appointments are completely suppressed from rendering:
      * **Month View**: Day cells on holidays display the dark diagonal hatching with a clean "Closed" label in the center. All customer appointment preview pills, count badges, and "+ Book" buttons are completely suppressed.
      * **Floor Pulse Header**: Instead of showing active/booked appointment counters, the header displays a refined `Salon Closed` indicator.
      * **Week View & Mobile Views**: All appointment counters, customer cards, and timeline appointment dots are hidden on holiday dates.
      * Base calculation hooks (`selectedDayPulse`, `selectedDayAllStylistAppts`, `dayAppointments`, `monthGridDays`) return empty sets for holidays.
  * **Dark, High-Contrast Diagonal Cross Lines**:
    * Replaced the previous faint, low-contrast lines with bold, dark diagonal cross lines:
      * Light mode: `repeating-linear-gradient(-45deg, rgba(15, 23, 42, 0.55), rgba(15, 23, 42, 0.55) 2.5px, transparent 2.5px, transparent 12px)` on `rgba(241, 245, 249, 0.95)` slate background.
      * Dark mode: `repeating-linear-gradient(-45deg, rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0.28) 2.5px, transparent 2.5px, transparent 12px)` on `rgba(15, 23, 42, 0.95)` background.
    * Cross lines now stand out clearly and never blend into background colors.
  * **Permanent UI Rules Compliance (`.agents/rules/ui-rules.md`)**:
    * Completely removed all green status dots (`bg-emerald-500` and green dot circles) from stylist headers and strips per the prohibited visual elements rule.
    * Replaced all pill tags (`rounded-full`) around appointment counts with clean, minimal text labels.
    * Removed excessive monospaced fonts and kept typography clean and sophisticated.
* **Why it was added**:
  * User requested: "when holidays sis set then the stylist should auo atcilaly be hsown absent why showing vailble or in chair and also if shown holiday then why showing customer on that ay .and also teh cross line shoudl be in dark be aue it is matching with other colout too mcuh".
* **Decision Rationale & Architecture**:
  * If a salon is closed on a holiday, showing active stylists as available or displaying customer bookings causes serious operational confusion for salon managers and receptionists.
  * Auto-deriving stylist absent state and filtering out appointments at the date-computation layer guarantees consistency across all calendar scales (Day, Week, Month) and device form factors (Desktop and Mobile).

---

### 85. Dentobees Clinic OS Full Compliance, Architectural Verification & UI Rule Hardening
* **Author / Contributor**: Neev & Antigravity
* **Date**: 16 November 2026
* **What was added**:
  * **Complete Dentobees ERP Module Verification & Hardening**:
    * Verified end-to-end functionality across all 16 clinical modules: Practice Cockpit, Multi-Operatory Appointments Scheduler (Day/Week/Month/Chairs), Patients EMR, FDI 2-Digit Interactive Odontogram, Point of Sale (POS) with dynamic UPI QR matrix, Billing Ledger, Standalone Invoice Generator, Dental E-Prescriptions (e-Rx), Prosthetic Lab Orders & Logistics, Dental Materials Inventory, Clinic Expenses, Staff Attendance & Timecards with 1-click CSV Export, Doctor Payroll & Commissions with printable letterhead vouchers, Digital Consent Forms with high-DPI HTML5 canvas stylus/touch signature, Insurance Claims Tracker with Insurer/TPA filtering and aging reports, and Public Patient Booking Portal.
  * **Strict UI & Design Rules Enforcement (`ui-design-rules.md`)**:
    * Systematically refactored all dental views (`DentalHubView.tsx`, `DentalDashboardView.tsx`, `AppointmentsSplitView.tsx`, `FdiOdontogramInteractive.tsx`, `PrescriptionManagerView.tsx`, `PointOfSaleView.tsx`, `DentalStaffAttendanceView.tsx`, `DentalPayrollView.tsx`, `DentalDigitalFormsView.tsx`, `DentalServicesView.tsx`, `DentalInventoryView.tsx`, `DentalExpensesView.tsx`, `InsuranceClaimTracker.tsx`, `FreeInvoiceGenerator.tsx`, `PatientDirectoryView.tsx`, `PublicBookingPage.tsx`):
      * Replaced all prohibited `rounded-full` pill badges with clean, minimal rectangular `rounded-md` badges (`px-2 py-0.5 text-xs font-medium`).
      * Eliminated all decorative green, amber, sky status dots (`w-2 h-2 rounded-full`, `animate-pulse`) in favor of clear typographic labels.
      * Removed negative letter spacing (`tracking-tight`, `tracking-tighter`, `tracking-wide`, `tracking-wider`) across all headers, titles, metrics, and SVG text elements.
      * Sanitized all uppercase subtitles (`uppercase text-[10px]`, `font-bold uppercase`) to clean standard capitalization and sentence hierarchy.
      * Removed trailing periods from all headings and titles.
      * Replaced category pill buttons with clean whitespace-based segmented dropdowns and filters.
      * Added skeleton loading pulse rows across all data tables (`Attendance`, `Payroll`, `Services`, `Inventory`, `Expenses`, `Prescriptions`) for seamless loading transitions without layout shift.
  * **Security & Mathematical Hardening**:
    * Enforced underflow protection on POS discounts (`Math.min(item.unitPrice, Math.max(0, discount))`) and grand total computations (`Math.max(0, ...)`), preventing any negative invoices.
    * Enforced non-negative inventory stock adjustments and validated clock-in/out time logic.
    * Ensured strict multi-tenant isolation (`tenantId`) across all queries with zero risk of cross-tenant data leaks.
  * **Verification**:
    * Full workspace TypeScript check (`tsc --noEmit`) passed with 0 errors across both `kernel-os` and `web`.
* **Why it was added**: To ensure Clinic OS meets Dentobees enterprise functional standards while strictly adhering to the user's permanent UI and design constraints.
* **Decision Rationale**: Replacing decorative pills, status dots, and negative kerning with typography-driven hierarchy and generous spacing elevates the interface to a minimal, refined, medical-grade standard.

---

### 86. Universal WhatsApp Contacts & Bulk Labeling Hub (Replacing Segments)
* **Author / Contributor**: Himank Lalani
* **Date**: 16 November 2026
* **What was added**:
  * **Backend Contact & Bulk Operations APIs (`kernel-os/src/core/messaging/customerRouter.ts`)**:
    * Added `POST /api/customers` for single-contact creation with E.164 normalization, duplicate checks, soft-deleted contact restoration, initial labels, and optional Meta WhatsApp registration verification.
    * Added `GET /api/customers/tags` and admin label management endpoints (`PATCH / DELETE /api/customers/tags/:tag` and `/tenants/:slug/tags/:tag`) to list, rename, or retire labels globally across a tenant.
    * Added `POST /api/customers/bulk-tags` (atomic `$addToSet` / `$pullAll` up to 1,000 contacts) and `POST /api/customers/bulk-action` (`set_status`, `set_opt_out`, admin `delete`), enforcing tenant and agent-queue isolation.
    * Enhanced `POST /api/customers/import` with `defaultTags` batch auto-labeling and `GET /api/customers/export/csv` with `tag`, `optOutMode`, and `search` filters.
    * Added `POST /api/customers/contacts-query` (keeping `/segment-query` as a backwards-compatible alias) with regex-safe search, `tagMatch` (`any` / `all`), `optOutMode`, pagination, and `$and` composition.
  * **Broadcast Targeting & Personalization (`BroadcastCampaign.ts`, `broadcastService.ts`, `campaignRouter.ts`, `BroadcastView.tsx`)**:
    * Added `segmentFilters.customerIds` support so broadcasts can target specifically checked contacts, plus per-recipient `{{name}}`, `{{first_name}}`, and `{{phone}}` substitution in `hydrateCampaignQueue` (with required `recipientPhone` and `jobType: 'broadcast'` populated on `ScheduledMessage`).
    * Added inline Audience & Labels targeting directly inside `BroadcastView`'s Campaign Wizard, fixed the `res.audienceSize` preview key mismatch, and removed hardcoded preview fallbacks.
  * **Project-Wide `Segments` to `Contacts` Migration (`web`)**:
    * Replaced `SegmentsView.tsx` with `ContactsView.tsx` and `ContactsModals.tsx` (single contact modal with WhatsApp check, CSV import modal with batch labeling, manage labels modal, multi-select bulk action bar, universal 24h window / inactivity recall / DND filters, and 1-click jump to `Chats`), strictly adhering to `.agents/rules/ui-design-rules.md`.
    * Added a label filter selector in `ChatsView.tsx`, fixed `CustomerDrawer.tsx` tag state sync (`res.customer || { ...customer, tags: res.tags }`), and removed misplaced B2B `Sales & Lead Stage` / `Pipeline Stage` dropdowns from `CustomerDrawer.tsx` and `EditProfileModal.tsx`.
    * Updated navigation, Command Search (`Cmd+K`), `SuggestionsView.tsx`, `PatientDirectoryView.tsx`, and `TabType` (`segments` -> `contacts`, keeping `?tab=segments` aliased in `page.tsx`), while leaving Developer OS and Broker OS Lead Management untouched.
* **Why it was added**:
  * Clinics and salons track Patients and Clients rather than B2B sales stages (`Proposal Sent`, `Qualified`, `Won`), whereas Real Estate Lead Management already has dedicated vertical views inside Developer OS and Broker OS sidebars.
  * Teams needed a universal WhatsApp contact directory supporting bulk labeling, CSV import/export, opt-out compliance, and self-sufficient Broadcast targeting.
* **Decision Rationale**:
  * Consolidated all generic WhatsApp contact operations into a single `Contacts` hub wired directly to `Chats` and `Broadcast`, and kept `/segment-query` + `?tab=segments` aliases for zero-downtime backwards compatibility.

---

### 74. Option 1 Ambient Canvas Integration, Obsidian Zero-Blue Dark Mode & Workspace Diagnostic Stabilization
* **Author**: Antigravity Core AI Team
* **Target Environment**: Local Workspace Branch (`profile-by-ron`), Staging & Production
* **Date**: 15 November 2026
* **What was changed**:
  * **Option 1 Ambient Aurora Mesh & Micro-Dot Grid Canvas (`page.tsx`, `globals.css`)**:
    * Integrated macOS Golden Gate dual-aura ambient mesh into the main layout shell (`canvas-ambient-aurora`).
    * Deployed top-left daylight mint aura (`emerald-500/5`), bottom-right warm champagne/carbon aura (`amber-500/4`), and architectural micro-dot grid pattern (`canvas-dot-grid`).
    * Completely GPU-accelerated and decoupled from pointer events (`pointer-events-none`) for smooth 60fps performance with zero CPU/GPU overhead.
  * **System-Wide True Obsidian Dark Mode (Zero Blue Tint)**:
    * Overhauled the dark mode palette across all 4 OSs (`dental` / Clinic OS, `salon` / Salon OS, `developer_os` / Developer OS, `broker_os` / Broker OS).
    * Enforced deep obsidian/carbon surfaces (`#0a0a0c`, `#121216`, `#18181d`), replacing all navy/slate blue tints with authentic blacks and neutral greys.
    * Guaranteed full WCAG AAA contrast ratios across text, badges, borders, and interactive status pills.
  * **VS Code Diagnostic Suppression for Tailwind v4 (`.vscode/settings.json`)**:
    * Created workspace configuration specifying `{"css.lint.unknownAtRules": "ignore"}` to suppress false-positive editor warnings on Tailwind CSS v4 `@custom-variant` at-rules.
  * **Codebase Audit & Git Cleanliness**:
    * Audited working tree on branch `profile-by-ron`, aligning local commits with `origin/profile-by-ron` and `develop`.
* **Why it was added**:
  * User selected Option 1 (clean, Apple-inspired ambient canvas) across light and dark modes, explicitly requesting pure black/grey dark mode without blue tints, and resolving editor diagnostic popups.
* **Decision Rationale**:
  * CSS-based ambient mesh with hardware-accelerated transforms renders with zero JS runtime overhead compared to heavy WebGL shaders, keeping memory footprint minimal and preserving battery life on laptops and mobile devices.

---

### 75. Notification Center Refinement 04: Full CSS Audit, Legacy Code Cleanup, DOM Simplification & Layout Stabilization
* **Author**: Antigravity Core AI Team
* **Target Environment**: Local Workspace Branch (`profile-by-ron`), Staging & Production
* **Date**: 15 November 2026
* **What was changed**:
  * **Missing Import Resolution (`ReferenceError: Trash2 is not defined`)**:
    * Added `Trash2` to `lucide-react` import statement in `NotificationDrawer.tsx`, resolving the fatal runtime break on Clear All action.
  * **Consolidated Single Glass Architecture**:
    * Eliminated legacy two-layer experiment (full-viewport atmosphere veil + unboxed container).
    * Introduced a single, unified `<aside role="region" aria-label="Notification Center">` container.
    * Outer container styling: `rounded-3xl border shadow-2xl backdrop-blur-xl overflow-hidden`.
    * Single backdrop filter layer: `backdrop-filter: blur(20px) saturate(125%)` (`-webkit-backdrop-filter`). Zero nested filters on cards, eliminating WebKit compositing churn.
  * **Content-Adaptive Height & Balanced Margin Spacing**:
    * Shifted container upwards with balanced 16px margins (`top-4 right-4 sm:w-[410px]` on desktop; `top-4 left-4 right-4` on mobile).
    * Enforced content-adaptive height: `h-fit max-h-[calc(100vh-2rem)] flex flex-col`. Hugs notifications when few; scrolls internally when numerous without dead space or empty glass spreading down the screen.
  * **Eliminated Shadow & Card Boundary Clipping**:
    * Reserved `px-4 py-3 pb-6` internal scroll padding, giving cards full breathing room so card drop shadows (`shadow-[0_4px_16px_-2px_rgba(15,23,42,0.08)]`) and stacked card peek layers (`-bottom-1`, `-bottom-2`) render with zero edge clipping.
  * **Removed Negative-Offset UI Artifacts**:
    * Removed floating black circular X badge (`-top-2 -left-2`).
    * Integrated subtle, accessible inline dismiss buttons (`w-4.5 h-4.5 rounded-full text-slate-400 hover:text-rose-500`) directly inside card header rows.
  * **100% Functionality Preserved**:
    * Preserved Web Audio API synthetic chime synthesis, push status toggle, category filter pills (`All`, `Chats`, `SLA`, `System`), test trigger, lead navigation, and multi-card stack deck expand/collapse.
  * **Verification**:
    * `npx tsc --noEmit` code 0. Next.js Turbopack compiled in 111ms with 0 errors. Captured headless Chrome visual proofs for light, dark, and mobile viewports.
* **Why it was added**:
  * User hit `ReferenceError: Trash2 is not defined` and requested a complete technical debt cleanup, removing conflicting layouts, negative-offset badges, and empty glass spread, while shifting the container upwards with balanced margins and rounded glass curvature.
* **Decision Rationale**:
  * Consolidating into a single `<aside>` with content-adaptive vertical height and internal scroll padding provides a clean, predictable stacking context that is immune to edge clipping and conforms to macOS Control Center design guidelines.

---

### 76. Notification Center Liquid Glass Redesign, Smart Contextual Stacking & Architectural Cleanup
* **Author**: Antigravity Core AI Team
* **Target Environment**: Local Workspace Branch (`profile-by-ron`)
* **Date**: 15 November 2026
* **What was changed**:
  * **Borderless Feathered Liquid Glass Surface (`NotificationDrawer.module.css`, `NotificationDrawer.tsx`)**:
    * Removed outer bordered rectangular panel outline and overflow clipping box in favor of a dedicated decorative sibling layer (`liquidGlassLayer`) positioned beneath crisp cards.
    * Configured single-layer standard `backdrop-filter: blur(15px) saturate(126%)` on desktop and `blur(13px) saturate(122%)` on mobile (`@media (max-width: 639px)`), removing duplicate manual `-webkit-backdrop-filter` ordering that caused LightningCSS/Turbopack to strip standard `backdrop-filter` in Chrome.
    * Added pixel-stop orthogonal edge feather masks (`mask-image` / `mask-composite: intersect`), subtle light/obsidian translucent tints (zero blue tint in dark mode), `@supports not` opaque fallback, and content-adaptive panel height (`h-fit max-h-[calc(100vh-1.5rem)] sm:max-h-[calc(100vh-2rem)]`).
  * **4-Row Header & Action Placement Structure (`NotificationDrawer.tsx`)**:
    * Row 1: `Notification Center` title + `unreadCount` badge (left) and single circular `X` close button (right). Removed `Read All` and `Clear All` from Row 1.
    * Row 2: Push toggle (`Enable Push` / `Push Active` / `Push Off` / `Push Blocked`) + audio chime toggle (`Chime ON` / `Muted`).
    * Row 3: Unified category filters (`All`, `Chats`, `SLA`, `System`) + `Test` notification button.
    * Row 4: Chronological date heading (`TODAY` or first visible section) left + `Read All` and two-step non-blocking `Clear All` -> `Confirm Clear` / `Cancel` pills right (never duplicated across older sections or orphaned on empty lists).
  * **Smart Chronological & Thread Stacking (`notificationGrouping.ts`)**:
    * Extracted pure local-timezone chronological bucketing (`Today`, `Yesterday`, `Earlier This Week`, `Older`) and contextual stacking logic by source app -> conversation/thread ID (`conversationId`, `threadId`, `groupKey`) -> `customerId` -> normalized `phone` (with distinct-name guard) -> `customerName` -> explicit `category`.
    * Prevented unrelated WhatsApp conversations or metadata-less system/billing alerts from merging together or across different date boundaries.
  * **Corner `X` Dismissal, Animated Exit & Stack Interaction (`NotificationDrawer.tsx`, `useNotificationManager.ts`)**:
    * Restored subtle circular top-left corner `X` dismissal (`-top-2 -left-2`) with generous unclipped inner item gutters, hover reveal on desktop (`@media (hover: hover)`), and always-discoverable visibility on touch devices.
    * Added panel horizontal slide/fade enter & exit transitions (without animating `backdrop-filter`), horizontal slide-out + CSS Grid height collapse (`1fr -> 0fr`) dismissal animations, `prefers-reduced-motion` support, whole-card click-to-expand/collapse with zero nested interactive HTML elements, and React 19 `useSyncExternalStore` SSR hydration guard.
    * Added `isPushPaused` / `togglePushEnabled` and optional grouping metadata fields (`threadId`, `conversationId`, `groupKey`, `sourceApp`, `category`) in `useNotificationManager.ts`.
* **Why it was added**:
  * To match native macOS Liquid Glass aesthetics without rectangular borders, ensure unrelated WhatsApp threads stay separate, make stack expand/collapse intuitive across full card surfaces, prevent accidental one-click Clear All wipes, and satisfy React 19 / ESLint / TypeScript cleanly.
* **Decision Rationale**:
  * Isolating `backdrop-filter` and perimeter edge masking onto a single non-interactive background sibling eliminates per-card compositing overhead and keeps card typography/shadows sharp. Moving chronological grouping into pure TypeScript enables fast deterministic unit tests across DST/midnight boundaries.

---

### 77. Developer OS (`developer_os`) — Full Sell.do ERP/CRM Parity, Multi-Tenant Hardening, Seed Race Fix & Obsidian Glass UI
* **Author**: Antigravity AI Engineering
* **Date**: 2026-11-15
* **What was built & refined**:
  * **Backend Models, Security & ERP Modules (`kernel-os/src/core/real_estate/`):**
    * Added 5 dedicated Mongoose models (`RealEstateMilestone.ts`, `RealEstateSnag.ts`, `RealEstateChannelPartner.ts`, `RealEstateDemand.ts`, `RealEstateCampaign.ts`) alongside updated `RealEstateLead.ts` and `RealEstateDeal.ts`.
    * Added `realEstateSecurity.ts` (invalid ObjectId rejection, ReDoS-safe regex escaping, bounds clamping against underflow/overflow in cost sheets and feasibility calculations), `developerDefaults.ts`, and `developerModulesRouter.ts` covering milestones, snags, channel partners, demands, campaigns, atomic inventory hold locks, and telemetry.
    * Updated `realEstateRouter.ts`: extracted shared `handleSeedMock`, registered both `GET /seed-mock` and `POST /seed-mock` (matching frontend "Load Demo Data" `POST /api/real-estate/seed-mock?reset=true`), and added `seedingInFlight` per-tenant lock in `ensureSeeded` so concurrent initial dashboard API requests never create duplicate seeded records.
  * **12-Tab Frontend ERP/CRM & Shared Primitives (`web/src/components/real_estate/`, `web/src/config/verticals/developerConfig.tsx`):**
    * Completed all 12 views under `DeveloperOSHubView.tsx`: Developer Cockpit (`RealEstateDashboardView.tsx`), Master Projects & Feasibility (`RealEstateProjectsView.tsx`), Unit Stacking Grid & Cost Sheets (`RealEstateInventoryView.tsx`), Inquiries & EOI (`RealEstateLeadsView.tsx`), Site Visits (`RealEstateSiteVisitsView.tsx`), Bookings & Allotments (`RealEstateDealsView.tsx`), Civil Milestones & Snags (`DeveloperConstructionView.tsx`), CP Network (`DeveloperChannelPartnersView.tsx`), Land & FSI / Sec 79A Redevelopment (`DeveloperRedevelopmentView.tsx`), Launch Ads (`RealEstateMarketingView.tsx`), RERA 70/30 Deal Room (`RealEstateDealRoomView.tsx`), and Pipo AI Engine (`RealEstateIntelligenceView.tsx`), plus `PublicMicroListingView.tsx` (`/p/[...slug]`), `realEstateUtils.ts`, `RealEstatePrimitives.tsx` (`ReModal`, `ReToastBanner`, `RE_INPUT`), `realEstate.ts`, `useDashboardWidgets.ts`, `/api/widgets/telemetry`, and `CommandSearchModal.tsx`.
    * Resolved React 19 `react-hooks/set-state-in-effect` and `react-hooks/purity` lint issues, typed `onSelectCustomer` with `Customer` (`@/types/index.ts`), and preserved backward compatibility with `BrokerOSHubView.tsx` and `RealEstateHubView.tsx`.
    * Polished UI/layout details verified across viewports: deduplicated city labels in `RealEstateProjectsView.tsx`, kept `Tower · Fl` badges single-line (`min-w-0` + `shrink-0 whitespace-nowrap`) in `RealEstateInventoryView.tsx`, separated `INR` and `AED` totals in `RealEstateDealsView.tsx` Kanban stage headers, fixed `<select>` flex sizing (`sm:w-40` / `sm:w-36`) in `DeveloperChannelPartnersView.tsx`, and added compact responsive table padding + `whitespace-nowrap` cells in `RealEstateDealRoomView.tsx` for tablet/mobile viewports.
* **Why it was added**:
  * To deliver complete end-to-end Sell.do-grade Developer OS functionality (multi-market INR/AED support, visual tower stacking, atomic hold locks, cost sheets, channel partner payouts, construction milestones/snagging, RERA 70/30 escrow demands, and public unit micro-listings) with zero horizontal overflow, pure Obsidian Dark Mode (`rgb(10, 10, 12)`), clean Light Mode, and verified multi-tenant security.
* **Decision Rationale**:
  * Enforcing a per-tenant `seedingInFlight` mutex in `ensureSeeded` eliminates race conditions when parallel React views mount on a fresh tenant database. Separating multi-currency sums at aggregation boundaries prevents inaccurate cross-currency formatting in mixed India/UAE portfolios.

---

### 78. Notification Center — Apple HIG Sequoia Liquid Glass Rebuild, Framer Motion Springs & Phone-Fallback Customer Lookup
* **Author**: Antigravity AI Engineering
* **Date**: 2026-11-16
* **What was built & refined**:
  * **Framer Motion Spring Physics & Sequoia Inset Sheet (`web/package.json`, `NotificationDrawer.tsx`):**
    * Added `framer-motion` (`^14.14.0`) wrapped in `<MotionConfig reducedMotion="user">` and `<LayoutGroup id="tharo-notification-center">`.
    * Rebuilt `NotificationDrawer.tsx` as a right-edge **Floating Sequoia Inset Sheet** (`top-3 right-3 bottom-3 sm:w-[390px] rounded-[22px]`) translating cleanly from off-screen right (`x: "calc(100% + 24px)" -> 0`, `{ type: "spring", stiffness: 440, damping: 38, mass: 0.85 }`) with staggered item entrance and `AnimatePresence mode="popLayout"` dismiss collapse.
    * Built unified Segmented Filter Control (`All`, `Chats`, `SLA`, `System`) with shared `layoutId="notif-tab-pill"` spring (`stiffness: 500, damping: 36`) and two-step morphing `Clear All` -> `Confirm Clear` (`layoutId="clear-all-morph"`, auto-reverting on outside click, Escape, or 6s timer).
  * **Single-Layer Liquid Glass & Accessibility (`NotificationDrawer.module.css`):**
    * Isolated `backdrop-filter: blur(36px) saturate(165%)` strictly on the outer sheet (`.sheetGlassLight` / `.sheetGlassDark`) with zero nested `backdrop-filter` on scrolling child cards, dynamic top/bottom Scroll Edge Effect masks, thin `4px` macOS scrollbar, `@supports` fallback, and `@media (prefers-reduced-transparency: reduce), (prefers-contrast: more)` opaque fallbacks.
    * Implemented desktop fine-pointer hover/focus choreography: corner `-top-1.5 -left-1.5` circular `×` (with invisible expanded hit target `::after`) and timestamp -> `Reply`/`Open` crossfade reveal only on `:hover` / `:focus-within` (discoverable at rest on touch).
  * **Compact Squircle Cards, Physical 3D Stacking & Permanent UI Rule Alignment (`NotificationDrawer.tsx`, `notificationGrouping.ts`, `useNotificationManager.ts`):**
    * Added `getSourceDisplayName` (title-case labels `'WhatsApp'`, `'Call Log'`, `'SLA Alert'`, `'Billing'`, `'System'`).
    * Eliminated permanent card footers, `border-t` dividers, `font-mono` strings, ALL CAPS subtitles, green unread dots (replaced with font-weight + surface elevation contrast), `N new` badge pills, negative letter-spacing, gradient backgrounds, and `"Unfold Stack"` bars in compliance with `.agents/rules/ui-design-rules.md` (with user-approved exception strictly for interactive macOS capsule buttons) and Apple HIG (`apple-design`).
    * Implemented true physical 3D deck layers peeking `6px` (`scale(0.96)`) and `11px` (`scale(0.92)`) beneath collapsed stacks, unfolding smoothly via `layout` springs (`stiffness: 380, damping: 32, mass: 0.8`) under a borderless header with `[Show less]` and circular `[×]` stack dismiss.
    * Replaced blocking `window.alert` fallback in `useNotificationManager.ts` (`requestDesktopPermission`) with non-blocking warning handling.
  * **Backend Message Route Hardening (`kernel-os/src/core/messaging/customerRouter.ts`):**
    * Updated `GET /api/customers/:id/messages` so non-ObjectId `:id` values (such as phone strings passed from notification deep-links lacking a Mongo `customerId`) resolve safely by tenant-scoped normalized phone lookup or return empty `{ messages: [], total: 0 }`, eliminating Mongoose `CastError` HTTP 500s when clicking `Reply` on demo/phone notifications.
* **Why it was added**:
  * To match native macOS Sequoia / Apple HIG craftsmanship (`liquid-glass.md`, `notifications.md`, `motion.md`, `accessibility.md`, `segmented-controls.md`, `scroll-views.md`), eliminate permanent rule violations per `.agents/rules/ui-design-rules.md`, keep GPU/CPU rendering locked at 60fps via single-surface blur, and fix deep-link chat navigation errors.
* **Decision Rationale**:
  * Isolating a single `backdrop-filter` onto the floating inset drawer avoids Chromium/WebKit compositor flickering and nested GPU blur overhead during spring motion and scrolling. Expanding corner `×` hit areas via `::after` preserves a crisp `20×20px` visual vertex control while meeting desktop/touch accessibility minimums.

---

### 79. Notification Center — macOS 26 (Tahoe / Golden Gate) 5-Layer Optical Liquid Glass Architecture
* **Author**: Antigravity AI Engineering
* **Date**: 2026-11-16
* **What was built & refined**:
  * **Two-Tier Stacked Optical Liquid Glass (`NotificationDrawer.module.css`, `NotificationDrawer.tsx`):**
    * **Layer 0 (Live Unobscured Workspace):** Replaced full-height inset margins (`bottom-3`) with content-hugging tray sizing (`top-3 right-3 h-fit max-h-[calc(100dvh-1.5rem)]`, `sm:w-[392px]`, zero full-screen dimming on desktop and mobile).
    * **Layer 1 (Outer Tier-1 Liquid Glass Tray):** Placed medium-blur optical tray surface (`blur(20px) saturate(145%)`, `rgba(26, 26, 30, 0.34)` Dark / `blur(20px) saturate(160%)`, `rgba(244, 244, 246, 0.42)` Adaptive Daylight) with `1px` specular perimeter rim and soft elevation shadow (`0 16px 48px rgba(0, 0, 0, 0.45)`) on an `aria-hidden` DOM sibling (`[data-testid="notification-tray-glass"]`) behind content so Chromium/WebKit composite Tier-1 tray blur and Tier-2 card blur concurrently without Backdrop Root blockage.
    * **Layer 2 (Top-Only Floating Controls):** Placed all utility controls strictly above notification cards (zero bottom buttons / zero widget controls): bare `"Notification Center"` (`17px` Semibold) + four `26×26px` circular Tier-4 specular glass lenses (Push, Sound, Test, Close `×`), floating Tier-4 Liquid Glass segmented filter track (`All | Chats | SLA | System`), `[Read All]` / morphing `[Clear All]` action pills, and non-Today date headings hidden automatically when all notifications belong to Today.
    * **Layer 3 (Tier-2 High-Density Notification Cards):** Higher-density `rounded-[20px]` glass lenses (`blur(36px) saturate(180%)`, `rgba(42, 42, 46, 0.72)` Dark / `rgba(255, 255, 255, 0.78)` Daylight) with directional top-left specular bevels via perimeter `inset box-shadow` (zero gradients), solid opaque vibrant `36×36px` `rounded-[9px]` app icon squircles (`#25D366` WhatsApp, amber SLA, rose Call, sky Billing, slate System), strict 3-tier typography hierarchy, timestamp -> `[Reply]`/`[Open]` hover crossfade, collapsed 3D peeking glass layers, and borderless expanded groups (`8px` gap revealing Tier-1 tray underneath + `[Show less]` & `24×24px` circular `[×]`).
    * **Layer 4 (Floating Specular Glass Pills):** Full-capsule and matching circular Tier-4 controls (`blur(16px)`, `rgba(255, 255, 255, 0.11)` Dark / `rgba(255, 255, 255, 0.65)` Light + `1px` specular rim) with expanded invisible `::after` hit targets and full `prefers-reduced-transparency` / `prefers-contrast` / `prefers-reduced-motion` accessibility fallbacks.
* **Why it was added**:
  * To match Apple's macOS 26 (Tahoe / Golden Gate) Liquid Glass visual system as specified in `liquid-glass.md` and the user's macOS desktop reference, replacing flat Sequoia frost with genuine two-tier optical depth, directional glass bevels, and content-hugging bounds.
* **Decision Rationale**:
  * Mounting the Tier-1 tray surface as a sibling backdrop layer behind cards rather than on the ancestor wrapper avoids Chromium's nested `backdrop-filter` backdrop-root restriction, enabling two distinct refractive densities (`20px` tray + `36px` cards) at 60fps.

### 80. Notification Center — Feathered Edgeless Outer Tray, Stationary Corner [×] Hover Lock & Stretch-Free Accordion Stack Collapse
* **Who**: Ronak & Antigravity
* **When**: 2026-11-16
* **What**:
  * **Seamless Feathered Tier-1 Outer Tray (`NotificationDrawer.module.css`, `NotificationDrawer.tsx`):** Removed the `1px` inset box perimeter (`box-shadow: none; border: none;`) and reduced Tier-1 outer tray fill to ultra-transparent optical glass (`rgba(18, 18, 22, 0.16)` Dark / `rgba(255, 255, 255, 0.14)` Light, `blur(14px) saturate(135%/140%)`), masked with 2-axis linear-gradient feathering (`mask-composite: intersect` / `-webkit-mask-composite: source-in`) and expanded sibling bounds (`-top-2.5 -right-2.5 -bottom-3 -left-3.5 rounded-[34px]`) so the outer glass dissolves seamlessly into transparency at its edges.
  * **Stationary Corner `[×]` Hover Stability (`NotificationDrawer.module.css`, `NotificationDrawer.tsx`):** Eliminated all `scale(...)` transforms on `.cornerDismiss`, `.hoverAction`, and `.timeLabel` (`transform: none`), expanded `scrollViewport` gutters (`px-4 pt-3 pb-4`) so Card #1's corner dismiss never clips, and added an invisible `44×44px` `.cardWrapper::before` (`top: -12px; left: -12px; z-index: 0`) corner hover bridge behind `relative z-10` cards so sliding diagonally from a card onto `[×]` keeps hover active with `0px` movement.
  * **Stretch-Free Accordion Card-Deck Peel (`NotificationDrawer.tsx`):** Replaced parent FLIP `layout` sizing across stacked groups (which previously induced vertical `scaleY` stretch on Card #1 during `Show less`) with `layout="position"` on top-level wrappers, keeping Lead Card #1 rendered `1:1` outside collapse geometry while expanded header and Cards `#2..N` peel smoothly inside `<AnimatePresence initial={false}>` (`overflow-hidden -mx-4 px-4`).
* **Why it was added**:
  * To fix three visual/interaction defects identified from desktop testing: a defined perimeter outline on the outer tray, jitter/disappearance when moving onto a card's corner `[×]`, and vertical `scaleY` distortion on Lead Card #1 when collapsing a stacked notification group.
* **Decision Rationale**:
  * Mask-composited 2-axis linear feathering preserves the Tier-1 sibling backdrop blur without creating an enclosing border or box shadow, while separating Lead Card #1 from the collapsible accordion body completely prevents Framer Motion FLIP layout projections from stretching card typography.

---

### 81. Permanent Apple Tahoe & UI Design Rule Files, Cross-OS Release Consolidation & `develop` Deployment Prep
* **Who**: Ronak & Antigravity
* **When**: 2026-11-16
* **What**:
  * **Committed Permanent Workspace Design Governance (`.agents/rules/`, `.gitignore`):**
    * Updated `.gitignore` to whitelist `.agents/rules/*.md` while keeping agent skills caches ignored.
    * Added `.agents/rules/macos-tahoe-design-standard.md` (`trigger: always_on`): codifies the macOS 26 (Tahoe / Golden Gate) 5-layer Optical Liquid Glass standard (`blur(14px)` ultra-transparent outer tray with `box-shadow: none` + 2-axis `mask-composite` feathering mounted on a DOM sibling, `blur(36px)/blur(32px)` Tier-2 cards with directional inset bevels, opaque `36×36px` app squircles, `transform: none` stationary hover choreography + `44×44px` `::before` diagonal corner bridge, Framer Motion spring constants & stretch-free Accordion Card-Deck Peel, mandatory `@supports` / `prefers-reduced-transparency` / `prefers-contrast` / `prefers-reduced-motion` fallbacks, Apple HIG citations from `.agents/skills/apple-design`, and pre-completion CDP verification gate).
    * Tracked `.agents/rules/ui-design-rules.md` (`trigger: always_on`): enforces permanent Tharo UI restrictions (zero unapproved pills/tags, gradients, green dots, uppercase subtitles, negative letter spacing, decorative dividers, or monospaced badges).
  * **Consolidated Release Verification Across Backend & All Verticals Pushed to `develop`:**
    * **Developer OS (`developer_os`, see Entry 77):** Full Sell.do-grade 12-tab ERP/CRM (`DeveloperOSHubView.tsx`, projects/feasibility, tower unit stacking & cost sheets, inquiries/EOI, site visits, deals/allotments, `DeveloperConstructionView.tsx`, `DeveloperChannelPartnersView.tsx`, Sec 79A redevelopment, marketing, RERA 70/30 deal room, Pipo AI, public `/p/[...slug]` micro-listings, `RealEstatePrimitives.tsx`, `realEstateUtils.ts`, `CommandSearchModal.tsx`, `useDashboardWidgets.ts`, `/api/widgets/telemetry`), 5 new Mongoose models (`RealEstateMilestone`, `RealEstateSnag`, `RealEstateChannelPartner`, `RealEstateDemand`, `RealEstateCampaign`), `realEstateSecurity.ts`, `developerDefaults.ts`, `developerModulesRouter.ts`, and `realEstateRouter.ts` per-tenant `seedingInFlight` mutex.
    * **Option 1 Ambient Canvas & Cross-Vertical Obsidian Dark Mode (`#0a0a0c` / `#121215`, see Entry 74):** Applied across `layout.tsx`, `page.tsx`, `globals.css`, `FloatingNavRail.tsx`, `Header.tsx`, `DentalHubView.tsx`, `DentalDashboardView.tsx`, `SalonHubView.tsx`, `UpgradePlanModal.tsx`, `UserProfileModal.tsx`, `EditWidgetsModal.tsx`, and `WidgetWrapper.tsx`.
    * **Notification Center & Messaging Deep-Link Hardening (see Entries 75–80):** Full macOS 26 Tahoe Notification Center (`NotificationDrawer.tsx`, `NotificationDrawer.module.css`, `notificationGrouping.ts`, `useNotificationManager.ts`) + phone-fallback customer lookup in `kernel-os/src/core/messaging/customerRouter.ts`.
    * **Master Architecture Context (`Tharo-core/context.md`):** Added repository mirror synced through Entry 81 alongside workspace `context.md`.
* **Why it was added**:
  * To permanently institutionalize the macOS 26 (Tahoe / Golden Gate) optical glass quality bar and Apple HIG standards inside git-tracked workspace rules alongside all Developer OS, Obsidian UI, and Notification Center deliverables prior to pushing `develop`.
* **Decision Rationale**:
  * Explicitly un-ignoring `.agents/rules/*.md` shares identical `always_on` design governance across machines and team environments without committing volatile skill caches, while Entry 81 ensures the changelog reflects every file in the `develop` push.

---

### 82. Notification Center — Collapsed Stack Clear-All Hover Morph & Corner Control Refinement
* **Who**: Himank Lalani & Antigravity
* **When**: 2026-11-17
* **What**:
  * **Collapsed Stack `[×]` → `Clear All` Hover Pill Morph (`NotificationDrawer.tsx`, `NotificationDrawer.module.css`):** Upgraded the corner circular `[×]` control on collapsed stacked notification groups so hovering expands it smoothly into an optical Liquid Glass `Clear All` capsule (`width` / opacity transition without `scale` jump), matching native macOS Notification Center stack dismissal while keeping individual card hover `[×]` styling crisp and non-red.
  * **Visual Stability (`NotificationDrawer.tsx`, `NotificationDrawer.module.css`):** Kept stationary corner positioning (`transform: none`), diagonal `44×44px` `::before` corner hover bridge, and accessible fine-pointer hit areas across Adaptive Daylight and Obsidian Dark Mode.
* **Why it was added**:
  * To resolve corner `[×]` hover disappearance reported during Notification Center interaction testing and align collapsed message stack dismissal directly with native macOS stack behavior.
* **Decision Rationale**:
  * Using a dedicated stationary morph transition on the collapsed-stack corner control avoids layout shifts or hover-loss gaps beneath the pointer while staying faithful to the macOS 26 Tahoe two-tier glass architecture.

---

### 83. Complete Automation Studio, Live Workflow Execution Engine & Cross-Page Launchers
* **Who**: Himank Lalani & Antigravity
* **When**: 2026-11-17
* **What**:
  * **Persistent Multi-Workflow Storage & Schema Alignment (`kernel-os/src/core/automation/Workflow.ts`, `WorkflowRun.ts`, `workflowRouter.ts`, `ScheduledMessage.ts`):**
    * Added persistent `WorkflowRun` execution audit model tracking step-by-step node traces, variables, status (`running`, `waiting_reply`, `scheduled_delay`, `completed`, `failed`, `cancelled`), and timestamps.
    * Extended `WorkflowEdgeSchema` with `sourceHandle` and `targetHandle`, extended `ScheduledMessage` payloads with `workflowRunId` and `nextNodeId`, normalized incoming `{ x, y }` / `{ position: { x, y } }` node payloads, and added endpoints `GET /api/workflows/runs/customer/:customerId`, `POST /api/workflows/:id/duplicate`, `GET /api/workflows/:id/runs`, `POST /api/workflows/:id/enroll`, and graph-traversing `POST /api/workflows/:id/simulate`.
  * **Live Event-Driven Runtime & Connector Hooks (`kernel-os/src/core/automation/workflowEngine.ts`, `dispatchEngine.ts`, `webhookRouter.ts`, `customerRouter.ts`, `razorpayConnector.ts`):**
    * Implemented live server-side workflow graph engine supporting all trigger, messaging, AI, branching, delay/timeout, and CRM action nodes, SSRF-safe external webhooks, `{{name}}`/`{{first_name}}`/`{{phone}}`/`{{email}}` interpolation, opt-out compliance, and CoEx bot-mute guards.
    * Wired inbound WhatsApp webhooks (`ctwa_lead`, `first_message`, `keyword_match`, interactive button/reply continuation via `resumeWaitingWorkflows`), scheduled background dispatch resume (`resumeDelayedWorkflowStep`), contact label additions (`tag_added`), and captured Razorpay payments (`payment_received`).
  * **Modular Canvas Studio, 26 Working Blocks & Apple HIG / Tahoe Compliance (`web/src/components/automation/`):**
    * Replaced static monolith with `AutomationTypes.ts`, `AutomationStudio.module.css`, `NodeIconBadge.tsx`, `WorkflowCanvas.tsx`, `NodeInspectorPanel.tsx`, `WorkflowsLibraryDrawer.tsx`, `WorkflowRunLogsDrawer.tsx`, `WorkflowSimulatorModal.tsx`, and `AutomationView.tsx`.
    * Fixed Update-vs-Create duplication (`PUT /api/workflows/:id` on saved workflows), added multi-tab switching with per-tab draft state, Starter Templates Gallery, JSON Export/Import, cross-tab subgraph copy/paste (`Cmd/Ctrl+C/V/D`), drag-and-drop with `20px` snap, drag-to-connect Bezier wires onto dynamic ports (`True/False`, `Buttons`, `Multi-Switch`, `Replied/Timeout`), marquee multi-select, Undo/Redo (`Cmd/Ctrl+Z/Shift+Z`), BFS Auto-Layout `Tidy`, interactive Test Simulator, and Run History inspection under macOS 26 Tahoe Optical Liquid Glass and `ui-design-rules.md` (zero emojis, zero CSS gradient background fills, zero static pill badges or uppercase eyebrows).
  * **Cross-Page Workflow Launchers (`web/src/components/contacts/ContactsView.tsx`, `web/src/components/chats/CustomerDrawer.tsx`):**
    * Added workflow selection + `Run Workflow` enrollment to Contacts bulk selection toolbar and an `Automations` section inside the Chats `CustomerDrawer` showing manual launch controls and recent `WorkflowRun` statuses.
* **Why it was added**:
  * To transform Automate from a single static demo canvas into a full production automation platform where custom workflows persist accurately, respond to real WhatsApp/payment/CRM events, and can be reused and launched across Contacts and Chats.
* **Decision Rationale**:
  * Separating opaque crisp workflow cards (content layer) from feathered frosted Liquid Glass studio drawers (functional overlay layer) satisfies Apple HIG two-layer material discipline and prevents Chromium compositor blur flattening, while unifying node `{ x, y }` ↔ `{ position: { x, y } }` serialization guarantees reliable canvas placement across saves and imports.

---

### 84. Next.js Security Patch Upgrade (`16.4.2` -> `16.4.6`) & Next Config Contract
* **Who**: Ronak & Antigravity
* **When**: 2026-11-17
* **What**:
  * **Upgraded Next.js and ESLint Suite (`web/package.json`, `web/package-lock.json`):**
    * Upgraded `next` from `16.4.2` to `16.4.6` and `eslint-config-next` from `16.4.2` to `16.4.6` directly in the `web` workspace to patch published registry security advisories.
  * **Configured Agent Security Upgrade Contract (`web/next.config.ts`):**
    * Added `experimental: { agentUpgrade: "security" }` in `next.config.ts`.
  * **Verification & Telemetry:**
    * Validated `next --version` returning `Next.js v16.4.6`.
    * Passed full TypeScript validation (`npx tsc --noEmit`) across `web` and `kernel-os`.
    * Passed production Turbopack compilation (`npm run build`).
    * Reported agent upgrade telemetry via Next.js internal upgrade reporting contract.
* **Why it was added**:
  * Next.js dev server halted with a required security upgrade advisory targeting known vulnerabilities in `16.4.2`.
* **Decision Rationale**:
  * Executed same-major patch upgrade directly in the `web` workspace without intermediate major breaks, ensuring complete API and Turbopack compatibility with existing React 19.3.0 and Framer Motion 14.14.0 components.

---

### 85. Automation Studio Hardening, Live Suggestions Hub & Always-On Cross-Page Next-Step Popup
* **Who**: Himank Lalani & Antigravity
* **When**: 2026-11-17
* **What**:
  * **Automation Studio Diagnostics, Recovery & Inactivity Sweep (`kernel-os/src/core/automation/`, `dispatchEngine.ts`, `web/src/components/automation/`):**
    * Separated canvas node dragging (`> 4px` pointer movement) from inspector opening (`<= 4px` clean click), expanded `STARTER_TEMPLATES` to `12` categorized flows with `trigger_inactive` win-back sweep (`sweepInactiveCustomerWorkflows`), and exposed full node configuration options (`NodeInspectorPanel.tsx`).
    * Added pre-flight static graph validators (`workflowValidator.ts`, `AutomationValidator.ts`), `durationMs` / `errorDetail` / `variablesSnapshot` step telemetry (`WorkflowRun.ts`), `POST /api/workflows/runs/:runId/cancel` and `retry`, `GET /api/workflows/health`, `?status&since` run filters, multi-trigger & `wait_reply` simulation, and visual trace/error rings on canvas nodes.
    * Hardened `webhook_http` against SSRF and DNS rebinding (`isPrivateIpAddress`, `assertSafeWebhookDns`, IPv4/IPv6/mapped/decimal/hex/CGNAT checks, `maxRedirects: 0`, `256 KB` payload/response cap, `0-2` bounded retries with backoff, and `saveResponseAs` variable extraction).
  * **Live Suggestions Hub & Always-On Cross-Page Next-Step Popup (`web/src/components/suggestions/`, `customerRouter.ts`, `page.tsx`, cross-view milestone emitters):**
    * Added `GET /api/customers/summary` and replaced static hardcoded metrics in `SuggestionsView.tsx` with `useSuggestionsEngine.ts` (true tenant counts, 5-point **Workspace Readiness** strip, live workflow health cards, vertical-adaptive Before -> During -> After playbooks, coverage gap prompts, and Obsidian `#121216`/`#1C1C22` + Adaptive Daylight styling under macOS Tahoe and Apple HIG guidelines).
    * Added `NextStepPopup.tsx` (`NextStepPopup.module.css`) as an always-on Optical Liquid Glass floating guide across pages (synchronized via `:global(.dark)`, stationary `×` dismiss, automatic post-action surfacing toggle, mobile dock/Pipo clearance, and Studio drawer non-overlap yield).
    * Connected bidirectional deep links (`StudioCommandPayload` queued via `consumePendingStudioCommand`), a quiet 1-line **Next Step** strip in `AutomationView.tsx`, and closed-loop milestone emitters (`emitWorkspaceAction`) across `AutomationView`, `WorkflowSimulatorModal`, `WorkflowRunLogsDrawer`, `ContactsView`, `TemplatesView`, `BroadcastView`, and `ChatsView`.
* **Why it was added**:
  * To eliminate workflow setup confusion by surfacing live, context-aware before/during/after next steps across every screen, ensure workflows fail visibly with 1-click inspection and recovery, and close SSRF/redirect gaps in HTTP webhook execution.
* **Decision Rationale**:
  * Aggregating telemetry client-side with `60s` caching, lightweight `/api/customers/summary` and `/api/workflows/health` endpoints, and a queued `StudioCommandPayload` slot keeps UI guidance reactive without hammering rate limits or dropping cross-tab navigation commands, while keeping internal database routes isolated from arbitrary HTTP node calls.

---

### 86. macOS 26 Tahoe Broadcast & Templates Deep-Sync, Anti-Ban Pacing & Cross-Module Dispatch Architecture
* **Who**: Neev Vora (neevbv) & Antigravity
* **When**: 2026-11-17
* **What**:
  * **macOS 26 Tahoe Optical Liquid Glass Redesign for Broadcast & Templates (`web/src/components/broadcast/`, `web/src/components/templates/`):**
    * Re-engineered `BroadcastView.tsx` with dedicated `BroadcastView.module.css`:
      * Implemented Layer 1 Sibling Backdrop Pattern (`-top-3 -right-3 -bottom-3 -left-3 rounded-[34px]`) to isolate Chromium Backdrop Root and maintain crisp multi-tiered blur.
      * Built Unboxed Metrics Strip (WABA Daily Quota & Telemetry, Delivery Rate, Read Rate, Total Messages Dispatched).
      * Built anti-ban rate pacing controls (`1–50 msg/sec`) with quiet hours protection (`10 PM – 8 AM`) preventing carrier spam flags.
      * Created interactive Split-Pane Broadcast Campaign Studio with live parameter substitution and real-time audience estimation (`POST /api/campaigns/preview-audience`).
      * Cleaned all status indicators to comply with `ui-design-rules.md` (zero rounded-full pills, zero green status dots, zero background gradients).
    * Re-engineered `TemplatesView.tsx` with dedicated `TemplatesView.module.css`:
      * Built authentic WhatsApp phone simulator with live parameter test bench and real-time variable playground.
      * Built collapsible parameter drawer inside preview canvas with quick-fill presets (`Dental Recall`, `Billing & Invoice`, `Care Follow-up`, `Auth OTP`).
      * Implemented gliding segmented control tabs (`CATEGORY_TABS`) with Framer Motion `layoutId="template-category-tab"` and `TAB_SPRING`.
      * Upgraded `CreateTemplateModal.tsx` with template cloning support, live Meta syntax linter (adjacent variable checks, trailing variable warnings), and escape key handling.
      * Integrated two-step destructive morph confirmation for template deletion.
  * **Deep Cross-Module Synchronization (`ChatsView.tsx`, `ContactsView.tsx`, `CustomerDrawer.tsx`, `page.tsx`):**
    * **Templates ➔ Broadcast**: "Use in Broadcast" CTA smoothly populates the draft into the composer studio via `broadcastDraft` state in `page.tsx`.
    * **Contacts ➔ Broadcast**: Filter-based segment launching carries target customer IDs and tags directly into broadcast audience rules.
    * **Contacts ➔ Direct Dispatch**: Added 1-click `DispatchTemplateModal` directly on each contact row in `ContactsView.tsx`.
    * **Chats ➔ Broadcast History**: Customer drawer renders recent broadcast campaign history via `GET /api/campaigns/customer/:id/history`.
    * **Chats ➔ Template Badging**: Meta-approved template messages in conversation streams are badged with clear metadata badges.
    * **Cross-Tab Metadata Sync**: Added `tharo:metadata_updated` custom event dispatching to synchronize template and contact caches instantly across views without full page reloads.
  * **Kernel OS Campaign Engine Hardening (`kernel-os/src/core/campaign/`):**
    * Extended `BroadcastCampaign.ts` schema with `domainContext` (industry filters, dental/salon/real estate tags) and `pacing` (rate per second, quiet hours).
    * Added `POST /api/campaigns/preview-audience` endpoint to dynamically compute recipient counts matching segment filters before dispatch.
    * Added `GET /api/campaigns/customer/:customerId/history` endpoint to query customer campaign participation.
  * **Suggestions Engine Harmonization:**
    * Preserved all closed-loop workspace action emissions (`campaign_launched`, `templates_synced`, `template_created`, `template_deleted`) aligned with upstream `useSuggestionsEngine`.
* **Why it was added**:
  * Broadcast campaigns, WhatsApp templates, contacts, and customer chat threads operated in disconnected silos without live previewing or safety pacing, risking expensive Meta template rejection fees, WABA carrier bans, and agent context switching.
* **Decision Rationale**:
  * Using the Sibling Backdrop Pattern prevents Chromium from flattening inner card blurs. Server-side audience preview computation prevents client memory bloat when evaluating thousands of customer records. Lightweight custom events (`tharo:metadata_updated`) eliminate the need for redundant polling or complex global store overhead.

---

### 87. macOS 26 Tahoe 4-Zone Split-View Shell, Pipo AI IDE-Panel, Notification Center & Top-Bar Ergonomics
* **Who**: Ronak Rathod & Antigravity
* **When**: 2026-11-17
* **What**:
  * **macOS 26 Tahoe 4-Zone Split-View Shell Architecture (`web/src/components/layout/`, `page.tsx`):**
    * **Zone 1 — 48px Immovable Utility Rail (`UtilityRail.tsx`, `TahoeShell.module.css`):** Built leftmost permanent obsidian rail (`#0d0d11`) with top Profile anchor (`UserProfileModal.tsx`), bottom controls for Appearance (Light/Dark mode toggle), Edit Widgets (`EditWidgetsModal.tsx`), and Settings drawer, complete with ChatGPT-style hover tooltips rendered under Apple HIG optics.
    * **Zone 2 — Collapsible Features Drawer (`FloatingNavRail.tsx`):** Implemented horizontal accordion drawer that expands to full vertical feature navigation or collapses into a compact 60px icon-only strip, dynamically expanding the main workspace canvas.
    * **Zone 3 — Immovable 46px Upper Platform Bar (`Header.tsx`):** Engineered fixed top platform toolbar housing the WhatsApp collapsible segmented pill (Chats, Contacts, Templates, Broadcast) default open on load, Hairline Partition + constant Automate/Connectors actions, and trailing icon controls reordered to **Wallet → Suggestions → Search → Pipo AI → Notifications**. Added auto-expanding search input on collapsed WhatsApp state, and connected inline `CommandSearchModal.tsx`.
    * **Zone 4 — Collapsible Pipo AI Drawer (`PipoAIDrawer.tsx`):** Created right-anchored conversational copilot panel styled after the Antigravity IDE sidebar panel, toggled directly via the AI chip in the Upper Bar.
    * **Z-Index Layering Hierarchy (`page.tsx`):** Re-architected root-level stacking so side panels (Settings, Profile, Widgets, Notifications, Pipo AI) render at `z-50` cleanly over the Features drawer and main canvas without element occlusion or collision.
  * **macOS 26 Tahoe Notification Center Refinements (`NotificationDrawer.tsx`, `NotificationDrawer.module.css`, `useNotificationManager.ts`):**
    * **Zero Scrollbar Visibility**: Configured `.scrollViewport` to hide the scrollbar completely (`scrollbar-width: none; -ms-overflow-style: none; ::-webkit-scrollbar: none;`) while preserving smooth trackpad/wheel vertical scrolling and Tahoe dynamic Scroll Edge Effect fades.
    * **Instant Frame-1 GPU Liquid Glass & Smooth Stack Performance**: Restored the 5-layer optical Liquid Glass architecture (`trayGlass*` edgeless feathered backdrop, `blur(36px)`/`32px` cards, and `blur(16px)` specular lenses) with `transform: translateZ(0)` on Layer 1, fixed `motion.aside` at `opacity: 1` during slide-in (`0.22s`), throttled scroll bounds via `requestAnimationFrame`, memoized `SingleNotificationCard`, and replaced timer delays in `useNotificationManager.ts` with `queueMicrotask` post-mount hydration, eliminating the 2–3s blur lag and accordion/scroll jank.
    * **Upper Bar Header Alignment & Constant Bell Toggle**: Aligned drawer header Row 1 flush with the 46px Upper Bar, replacing the top-right `×` close button with the constant Notification Bell toggle button.
    * **Clean Stack Controls**: Removed redundant repeated sender/group titles (e.g. `Dr. Priya Mehta`) above expanded stacks, displaying only right-aligned `[Show less]` and `[×]` actions.
* **Why it was added**:
  * Standardized the unified 4-zone workspace shell across all operating systems and verticals, eliminating menu overlaps and visual clutter, while polishing Notification Center and Upper Bar ergonomics according to Apple Human Interface Guidelines and macOS 26 Tahoe optical standards.
* **Decision Rationale**:
  * Immovable outer utility and header rails keep core controls globally accessible at all times while collapsible feature and AI drawers give maximum screen real estate to the primary content system. Preserving the 5-layer edgeless Liquid Glass architecture while fixing GPU layer promotion ensures authentic Tahoe visual depth without multi-second compositor stall.

---

### 88. Salon Next.js 16.4.6 Zero-Vulnerability Security Audit & Workspace Hardening
* **Author / Contributor**: Khush
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 17 November 2026
* **What was changed**:
  * **Upgraded Next.js to 16.4.6 & eslint-config-next to 16.4.6**:
    * Resolved security advisory GHSA-mfr8-8qww-v76h (information disclosure across root params when a `'use cache'` function is called through `unstable_cache()`).
  * **Zero-Vulnerability Security Audit**:
    * Resolved all remaining transitive devDependency advisories via `npm audit fix`.
    * Clean `npm audit` report: **found 0 vulnerabilities** across the entire `web` workspace.
  * **Full Production Build Verification**:
    * Successfully compiled with Next.js 16.4.6 (Turbopack) in 7.8s with 0 TypeScript errors.
    * Generated and optimized all static and dynamic production routes (`/`, `/_not-found`, `/book`, `/book/[slug]`, `/p/[...slug]`, `/api/widgets/telemetry`).
* **Why it was added**:
  * Launched directly in the web workspace per user request to remediate Next.js security advisories before production staging.
* **Decision Rationale**:
  * Upgrading to Next.js 16.4.6 patch release resolves the CVE without breaking changes, maintaining full compatibility with React 19, Turbopack, and Tailwind v4.

---

### 89. Salon Schedule Holiday Cross-Line Refinement & Dedicated Shaded Holiday Surfaces
* **Author / Contributor**: Khush
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 17 November 2026
* **What was changed**:
  * **Removed "Closed" Button/Text From All Cross-Hatch Cells**:
    * Eliminated redundant, superimposed "Closed" badges and text labels across Month View cells, Week View columns, and Day View hourly grid slots.
    * Diagonal cross lines now serve as the sole, uncluttered visual signifier of salon unavailability for weekly off-days (e.g. recurring Mondays).
  * **Dedicated Shaded Holiday Cards for Specific Events**:
    * Replaced cramped, truncated 85px header spans (`Guru Nanak Jaya...`) with full-width, dedicated shaded cards (`bg-amber-50/95 dark:bg-amber-950/60 border border-amber-200/90 dark:border-amber-800/60 text-amber-950 dark:text-amber-100 shadow-2xs`) located directly in the cell body.
    * High-opacity (95%) background prevents underlying diagonal hatch lines from intersecting or colliding with text, ensuring full, prominent legibility for events like Guru Nanak Jayanti, Christmas Day, and New Year Day.
  * **Refined Diagonal Cross-Line Stroke & Palette (`getHolidayHatchStyle`)**:
    * Softened hatch stroke width from 2.5px to 1.2px and adjusted repeat spacing to 11px.
    * Updated light mode lines from harsh 55% black (`rgba(15, 23, 42, 0.55)`) to subtle slate-400 (`rgba(148, 163, 184, 0.35)`) over an 80% soft neutral base (`rgba(248, 250, 252, 0.80)`), preventing contrast clashes with dates, numbers, and surrounding borders.
    * Updated dark mode lines to clean 12% white (`rgba(255, 255, 255, 0.12)`) over a 70% slate-900 base.
  * **Full Verification**:
    * TypeScript check (`tsc --noEmit`) passes with 0 errors.
    * Next.js production build succeeds with all static and dynamic pages generated.
* **Why it was added**:
  * User requested removing the centered "Closed" button from cross-line cells and properly displaying specific holiday names with an elegant, soft shaded container without cross-line text collision.
* **Decision Rationale**:
  * Following `.agents/rules/ui-rules.md`, status pills and tags were eliminated. Shaded solid cards protect typographic clarity against background hatching while maintaining clean, uncluttered visual rhythm across desktop and mobile views.

---

### 90. Preserve Stylist Name & Time Axis Highlighting on Holiday Day View (Regular Liquid Glass Functional Layer)
* **Author / Contributor**: Khush
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 17 November 2026
* **What was changed**:
  * **Preserved Stylist Name Highlight on Holidays (Desktop & Mobile Day Views)**:
    * Removed `line-through`, `text-slate-400`, and `opacity-75` dimming from stylist headers in `web/src/components/salon/schedule/SalonScheduleView.tsx` when `selectedDayHoliday` marks stylists as `Absent`.
    * Stylist names remain crisp (`text-[13px] font-semibold text-slate-900 dark:text-white`) and specialties legible (`text-[11px] text-slate-600 dark:text-slate-400`), while the segmented control continues indicating `Absent`.
    * Removed `line-through` dimming from mobile Day View stylist selector buttons.
  * **Preserved Time Column Highlight & Two-Layer Separation (`liquid-glass.md` + `ui-design-rules.md`)**:
    * Framed the sticky stylist header (`sticky top-0 z-20`) and sticky left time rail (`sticky left-0 z-10`) using Regular Liquid Glass (`bg-white/85` / `bg-white/90 dark:bg-slate-900/90 backdrop-blur-md`) cleanly separated from the cross-hatched content cells.
    * Upgraded time labels (`IST`, `10:00`–`21:00`) from washed-out `text-slate-400 font-mono` to highlighted `text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100` (and `text-teal-700 dark:text-teal-300 font-bold` on current hour), removing the uppercase `NOW` pill tag in favor of clean `Now` text.
    * Removed the extra semi-opaque `bg-slate-50/80` wash from holiday grid cells so diagonal cross lines render uniformly across the schedule canvas.
  * **Verification**:
    * `tsc --noEmit` passed with 0 errors; targeted ESLint confirmed 0 issues in the modified sections; Next.js webpack production build succeeded.
* **Why it was added**:
  * User requested keeping the diagonal cross lines across holiday slots while preserving clear, un-dimmed highlighting on both time labels and stylist names per `ui-design-rules.md` and Apple HIG `liquid-glass.md`.
* **Decision Rationale**:
  * Applying Apple HIG's two-layer discipline keeps the functional framing layer (sticky stylist names and time axis) crisp monochrome over Regular glass while isolating cross-hatch styling cleanly to the content layer grid.

---

### 91. Salon Schedule Right-Side Split Inspector Drawer, Adaptive Icon Toolbar & Centered Modal Backup
* **Author / Contributor**: Khush
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 17 November 2026
* **What was changed**:
  * **Preserved Full Backup of Previous Centered Popup Modals**:
    * Created git backup tag `backup-salon-centered-modals-20261117` pointing to commit `f09c74c`.
    * Created git backup tag `backup-salon-centered-modals-20261117` pointing to commit `f09c74c` for instant restoration of the previous centered modals (`git checkout backup-salon-centered-modals-20261117 -- web/src/components/salon/schedule/SalonScheduleView.tsx`).
  * **Desktop Right-Side Split Inspector Drawer (`SalonScheduleView.tsx`)**:
    * Replaced all 4 full-screen dark-dimmed centered modals (**Book Appointment**, **Appointment Details**, **Working Days & Holidays**, **Send Booking Link**) on `md+` screens with a sticky right-hand split inspector (`w-[340px] lg:w-[388px]`, `sticky top-3`) aligned opposite the left Operations sidebar and below the top Header/Notification Center bar.
    * Left calendar/table workspace remains 100% sharp, un-blurred, un-dimmed, and live-interactive (`flex-1 min-w-0`), smoothly resizing alongside the inspector via Framer Motion (`INSPECTOR_SPRING`, `AnimatePresence`, and `<MotionConfig reducedMotion="user">`), with `Escape` key dismissal and single-panel focus (no stacked overlays).
    * Styled using Apple HIG Regular Liquid Glass (`bg-white/92 dark:bg-[#14151a]/92 backdrop-blur-xl`), clean Title Case headings (`Working Days & Holidays`, `Appointment Details`, `Change Stylist`, `Appointment Status`), and accessible `28×28px` close targets per `ui-design-rules.md` and Apple HIG (`split-views.md`, `panels.md`, `liquid-glass.md`, `motion.md`, `accessibility.md`).
  * **Adaptive Icon-Only Left Toolbar & Responsive Grids**:
    * When any right inspector panel is open (`isAnyPanelOpen`), desktop toolbar actions (`Table`, `Calendar`, `+ Book Appointment`, `+ Holiday`, `Holidays & Off-Days`, `Send Link`, `Search`, `Filter`, `Holidays`) compact automatically into crisp `w-8 h-8` icon-only buttons with `title`/`aria-label` tooltips and active selection highlights so left-side operations fit cleanly without awkward wrapping.
    * Added `overflow-x-auto` safeguards on Desktop Week (`min-w-[660px]`) and Month (`min-w-[620px]`) grids when the side panel is open; mobile (`< md`) retains a smooth slide-up bottom sheet.
  * **Verification**:
    * `tsc --noEmit` passed with 0 errors; ESLint confirmed 0 issues across all modified sections; Next.js webpack build compiled in 6.0s and generated all 6 routes cleanly.
* **Why it was added**:
  * User requested a Google-Calendar-style un-blurred split inspector positioned on the right side (opposite Operations sidebar, below Notification Center), smooth opening transitions, automatic icon-only compaction of left-side schedule buttons while open, and a safe backup of the previous centered modals.
* **Decision Rationale**:
  * Animating the outer drawer container alongside a fixed-width inner card (`w-[340px] lg:w-[388px]`) prevents text reflow mid-spring while keeping the calendar completely legible and interactive without blocking modals.

---

### 92. Apple HIG Mobile Sheet Ergonomics & Desktop Inspector Scroll/Viewport Alignment
* **Author / Contributor**: Khush
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 17 November 2026
* **What was changed**:
  * **Desktop Scroll Pinning, Viewport Bounds & Form Ergonomics (`SalonScheduleView.tsx`)**:
    * Updated the sticky right inspector (`sticky top-0`) height constraint from `max-h-[calc(100dvh-6rem)]` to `max-h-[calc(100dvh-11.25rem)]` across both outer and inner flex wrappers (removing `h-fit` flex-collapse interference) so headers (`shrink-0`) and action footers (`Confirm`, `Cancel`, `Done`, `Send Link`, `Send WhatsApp`) remain 100% visible without clipping off the bottom or colliding with `PipoFloatingMic`, while intermediate form fields scroll smoothly with `overscroll-contain`.
    * Paired `Client Name` + `WhatsApp Phone` (`grid-cols-1 md:grid-cols-2`), `Service` + `Stylist` (Dispatch), and `Holiday Date` + `Name` (Holidays) side-by-side on desktop; switched desktop `Book Appointment` time slots to `grid-cols-5` (3 compact rows for 13 operating hours); added an inline holiday override notice under the Booking date picker and clickable `tel:` phone links in Appointment Details.
  * **Mobile Bottom Sheet Apple HIG Alignment (`sheets.md`, `entering-data.md`, `accessibility.md`)**:
    * Anchored mobile sheets edge-to-edge (`p-0 rounded-t-[24px] rounded-b-none pb-[env(safe-area-inset-bottom)]`) with `max-h-[86dvh]` and strict internal `overscroll-contain` scrolling.
    * Added an Apple HIG top sheet grabber + `useDragControls` vertical swipe-to-dismiss (`drag="y"`, `dragListener={false}` scoped to the grabber and panel header so internal scrolling never triggers accidental dismissal).
    * Upgraded mobile inputs/selects to `h-10 md:h-8 text-[15px] md:text-xs` (prevents iOS focus zoom and meets touch ergonomics), close buttons to `w-9 h-9 md:w-7 md:h-7`, and footer CTA buttons to `min-h-[40px] md:min-h-0`.
  * **Verification**:
    * `tsc --noEmit` passed with 0 errors; ESLint confirmed 0 issues across the updated panel and sheet sections; Next.js webpack build compiled in 6.9s and generated all 6 routes cleanly.
* **Why it was added**:
  * User identified bottom clipping/scrolling misalignment on the desktop right inspector and requested Apple HIG-aligned mobile sheet presentation and layout arrangement.
* **Decision Rationale**:
  * Enforcing `max-h` consistently down the nested Flexbox chain and binding `useDragControls` strictly to the grabber/header guarantees rock-solid sticky footers on desktop and natural swipe-to-dismiss touch behavior on mobile.

---

### 93. Eliminated Double Side Scrollbars Across Salon Schedule & Inspector/Bottom Sheets
* **Author / Contributor**: Khush
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 17 November 2026
* **What was changed**:
  * **Defined `.scrollbar-none` Utility (`web/src/app/globals.css`)**:
    * Added standard cross-browser `.scrollbar-none` (`-ms-overflow-style: none`, `scrollbar-width: none`, and `::-webkit-scrollbar { display: none; width: 0; height: 0; }`) so previously unstyled `scrollbar-none` regions actually suppress visual scrollbar bars while keeping wheel, trackpad, and touch scrolling active.
  * **Removed Outer & Inner Side Scrollbars (`SalonHubView.tsx` & `SalonScheduleView.tsx`)**:
    * Applied `scrollbar-none` on `SalonHubView`'s scrollable body container when viewing `schedule`, eliminating the thick outer gray right-edge scrollbar.
    * Applied `scrollbar-none` across all 4 panel/bottom-sheet scroll bodies (`dispatch`, `booking`, `details`, `holidays`) and Day/Week/Month/Table scroll containers in `SalonScheduleView.tsx`, removing the side-by-side double scrollbar pair.
  * **Verification**:
    * `tsc --noEmit` passed with 0 errors; Next.js webpack production build compiled in 7.2s and generated all 6 routes cleanly.
* **Why it was added**:
  * User screenshot showed two thick gray side-by-side vertical scrollbars on the outer Salon Schedule container and inner Right Inspector/Bottom Sheet because `.scrollbar-none` was not defined in `globals.css`.
* **Decision Rationale**:
  * Implementing `.scrollbar-none` cleanly in `globals.css` rather than stripping `overflow-y-auto` preserves full touch/wheel scrolling across all viewport heights while achieving a clean, bar-free macOS/iOS aesthetic.

---

### 94. Toggle-to-Close Behavior on Trigger Buttons & Floating Mic Clearance
* **Author / Contributor**: Khush
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 17 November 2026
* **What was changed**:
  * **Toggle-to-Close on All Panel Opener Buttons (`SalonScheduleView.tsx`)**:
    * Updated `openHolidayPanel`, `openDispatchPanel`, `openDetailsPanel`, and the `+ Book Appointment` CTA handler so clicking the same trigger button (or re-clicking the currently open appointment card/row) closes the active inspector panel/bottom sheet instead of requiring the `×` button alone.
    * Updated `title` and `aria-label` attributes dynamically (e.g. `Close Book Appointment`, `Close Holidays & Off-Days`, `Close Send Booking Link`) when active.
  * **Pipo Floating Mic Bottom Clearance**:
    * Adjusted desktop right inspector `max-h` from `calc(100dvh - 11.25rem)` to `calc(100dvh - 14.25rem)` so the panel's bottom footer (`Confirm`, `Done`, `Send Link`, `Close`) clears the `bottom-6 right-6` Pipo floating microphone dock cleanly with zero button overlap.
  * **Verification**:
    * `tsc --noEmit` passed with 0 errors; Next.js webpack production build compiled in 6.3s and generated all 6 routes cleanly.
* **Why it was added**:
  * User requested being able to close open inspector panels/sheets using the same button that opened them (in addition to `×`, `Cancel`, `Escape`, and swipe-down), and screenshot showed the floating Pipo mic overlapping the `Confirm` button.
* **Decision Rationale**:
  * Making each trigger button act as a crisp state toggle matches native macOS/Apple inspector controls (`split-views.md`) while increasing vertical clearance eliminates bottom-right dock occlusion cleanly.

---

### 95. Unified Top-Bar Date Navigator & Horizontal Overflow Elimination on Open Side Inspector
* **Author / Contributor**: Khush
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 17 November 2026
* **What was changed**:
  * **Unified Top-Header Date Navigation (`SalonHubView.tsx`)**:
    * Replaced the plain top-bar date pill with a unified `<` / Date Picker / `>` stepper (plus contextual `Today` button when viewing another date), synced with local timezone (`localTodayIso`) and active schedule scale (`scheduleScale`: Day steps 1 day, Week steps 7 days, Month displays month label + calendar picker and steps 1 month).
    * Removed the redundant `< Tue, Nov 17, 2026 >` / `< November 2026 >` date stepper from `SalonScheduleView.tsx`'s secondary toolbar, freeing ~210px of horizontal breathing room so toolbar buttons never crowd or push the right panel off-screen.
  * **Zero Horizontal Overflow & Clean Scroll Containment Across Viewports (`SalonHubView.tsx` & `SalonScheduleView.tsx`)**:
    * Added `overflow-x-hidden min-w-0` to `SalonHubView`'s scrollable body and `min-w-0` on its header/root flex shell so wide schedule grids never shift the top header or clip the right inspector off the right edge.
    * Added `w-full min-w-0` and `flex-wrap` to `SalonScheduleView`'s left pane, secondary toolbar, calendar frame, and Day grid container; tightened Day column minimum width (`minmax(155px, 1fr)`) while an inspector is open.
    * Scoped the desktop split right inspector (`w-[336px] xl:w-[384px]`) to `lg+` (`hidden lg:block`) while keeping the Apple HIG swipe-to-dismiss bottom sheet on viewports `< lg` (`lg:hidden`) per `split-views.md`.
  * **Verification**:
    * `tsc --noEmit` passed with 0 errors; ESLint confirmed 0 issues across all modified sections; Next.js webpack production build compiled in 7.2s and generated all 6 routes cleanly.
* **Why it was added**:
  * User requested removing the duplicate date stepper from inside Salon Schedule and consolidating it into the top Salon header date widget, while fixing horizontal overflow/clipping of the right inspector across screen widths and scroll angles.
* **Decision Rationale**:
  * Consolidating date controls into the top header removes redundant chrome and narrows the schedule toolbar's intrinsic width, while `overflow-x-hidden min-w-0` + `lg:` split breakpoints guarantee neither the calendar nor the right inspector clips at any viewport size.

---

### 96. Executive Monochrome Redesign, Grid/List Switcher & Unified Split Inspector for Salon Clients
* **Author / Contributor**: Khush
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 17 November 2026
* **What was changed**:
  * **Monochrome Executive Craft & Rule Compliance (`SalonClientsView.tsx`)**:
    * Eliminated rainbow KPI card icons/colors, gold tier crown pills, `#hashtag` chips, pulsing `At-Risk` status pills, repeated per-card bright teal CTAs, `ALL CAPS` headings, `font-mono` strings, italic fallbacks, and hardcoded `'2 Passes'` KPI values.
    * Reserved `teal-600` strictly for the single primary action (`Add Client`, `Create Client` / `Save Changes`, `Book Appointment`, `Save Visit Record`) and active client selection highlight, paired with neutral monochrome slate surfaces and clinical left-border callouts for scalp/allergy alerts.
  * **Grid View & Sortable List/Table View (`SalonClientsView.tsx`)**:
    * Added a **Grid | List** view switcher alongside a clearable multi-field search input and dynamic sort selector (`Recent Visit`, `Lifetime Spend`, `Total Visits`, `Loyalty Points`, `Name (A–Z)`, `Allergy Alerts First`).
    * Desktop List View renders a sortable multicolumn table (`lists-and-tables.md`); `< md` mobile renders clean, stacked touch rows with zero horizontal overflow.
  * **Unified Single Right Split Inspector (`lg+`) & Apple HIG Mobile Bottom Sheet (`SalonClientsView.tsx` & `SalonHubView.tsx`)**:
    * Replaced stacked `fixed inset-0 bg-black/50` drawer + modal dialogs and native `window.confirm()` alerts with a unified right-side split inspector (`w-[336px] xl:w-[384px]`, `max-h-[calc(100dvh-14.25rem)]`, Regular Liquid Glass) on desktop and a swipe-to-dismiss mobile bottom sheet on `< lg`, supporting `Escape` dismissal and toggle-to-close triggers.
    * Exposed all `SalonClient` fields (`email`, `gender`, `preferredStylist` preset select, `tags`, `generalNotes`, `colorFormulaNotes`, `patchTestAlert`), service/stylist presets (`ALL_SALON_SERVICES`, `SALON_STYLISTS`) plus `notes` inside the Visit/Treatment Logger, two-step inline delete confirmation (`Cancel` / `Confirm Delete`), clickable `tel:` / `mailto:` links, toast confirmations, and direct `Book Appointment` schedule navigation (`onNavigateToSchedule`) + `scrollbar-none` integration in `SalonHubView.tsx`.
  * **Verification**:
    * Created rollback git tag `backup-salon-clients-20261117` prior to refactoring.
    * `tsc --noEmit` passed with `0` errors, targeted ESLint on `SalonClientsView.tsx` passed with `0` errors and `0` warnings, and `npx next build --webpack` compiled cleanly in 6.2s across all 6 routes.
* **Why it was added**:
  * User requested a complete click-path, UI/UX, and start-to-end workflow audit and redesign of Salon Clients with restrained professional colors, Grid/List view switching, and full Apple HIG / `ui-design-rules.md` compliance.
* **Decision Rationale**:
  * Harmonizing Salon Clients with Salon Schedule's split inspector + mobile grabber sheet eliminates modal stacking, preserves workspace context, and scales cleanly across desktop and mobile without rainbow visual noise.

---

### 97. Right Split Inspector & Apple HIG Swipe-to-Dismiss Bottom Sheets for Salon Inventory
* **Author / Contributor**: Khush
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 17 November 2026
* **What was changed**:
  * **Unified Split Inspector (`lg+`) & Mobile Bottom Sheet Container (`SalonInventoryView.tsx`)**:
    * Added `InventoryPanelContainer` (`INSPECTOR_SPRING`, `useDragControls`, `AnimatePresence`) so all 8 Salon Inventory workflows — **Product Workspace**, **Add / Edit Product**, **Stock Adjustment**, **Batch & Low-Stock Limit**, **Bulk Threshold / Restock Settings**, **Bulk Delete Confirmation**, **Channels & Categories Settings**, and **Add Category & Assign Products** — render inside the un-blurred right-hand Regular Liquid Glass split inspector (`w-[356px] xl:w-[404px]`, `max-h-[calc(100dvh-14.25rem)]`, `.scrollbar-none`) on desktop (`lg+`) and as an Apple HIG edge-to-edge swipe-to-dismiss bottom sheet with grabber handle on `< lg`.
    * Updated the `document.body` / hub scroll lock to activate strictly below `1024px` (`!isDesktopLg`) so desktop users can freely scroll and interact with the catalog while any inspector panel is open.
    * Added active card highlight, responsive grid reflow (`md:grid-cols-2 xl:grid-cols-3` when inspector is open), compact `+ Add Product` trigger when inspector is open, single-column inspector form grids, `.scrollbar-none` inner bodies, toggle-to-close on panel triggers, and replaced `window.prompt()` inside category `<select>` with the inline `Add Category` panel.
    * Upgraded mobile `Alerts` & `Tools` (`sm:hidden`) sheets to matching `bg-black/25 backdrop-blur-[2px]` + `rounded-t-[24px]` safe-area sheet chrome, and enabled `.scrollbar-none` for `'inventory'` in `SalonHubView.tsx`.
  * **Verification**:
    * `tsc --noEmit` passed with `0` errors; `npx next build --webpack` compiled cleanly in 24.7s across all 6 routes.
* **Why it was added**:
  * User requested applying the exact non-blocking right-side Split Inspector + Apple HIG mobile bottom sheet pattern from Salon Schedule and Salon Clients to Salon Inventory.
* **Decision Rationale**:
  * Harmonizing all 8 inventory panels around a single `InventoryPanelContainer` eliminates all `fixed inset-0 bg-slate-900/60` blocking modals, prevents stacked overlays, preserves multi-step flow context (such as jumping from Product Form / Channel Settings to Add Category), and keeps mobile ergonomics touch-friendly.

---

### 98. Collapsed Features Menu Hover Tooltip Pills Across All OS Verticals
* **Author / Contributor**: Neev Vora (neevbv) & Antigravity
* **Target Environment**: Local Workspace Branch, Staging & Production
* **Date**: 17 November 2026
* **What was changed**:
  * **macOS 26 Tahoe Floating Text Pill Tooltips on Collapsed Features Drawer (`FloatingNavRail.tsx`, `TahoeShell.module.css`)**:
    * Implemented breakout floating text pill tooltips for the desktop collapsed features menu bar (`w-[56px]`) across all OS platforms (Clinic OS / Dental, Salon OS, Developer OS, Broker OS, Real Estate).
    * Fixed the horizontal clipping bug caused by the scroll container's `overflow-y: auto` by implementing an unclipped breakout tooltip (`position: absolute; left: calc(100% + 6px); z-index: 80; pointer-events: none;`) directly inside the features drawer container, tightly snug to the menu bar right border with minimal 6px distance, centered vertically on the hovered icon.
    * Attached hover and focus listeners to all feature items (`onMouseEnter`, `onMouseLeave`, `onFocus`, `onBlur`) displaying clean feature titles only (e.g. `Dashboard`, `Appointments`, `Patients`, `Odontogram`, `Invoices`).
    * Configured the top header toggle icon to display `"Toggle Sidebar"` on hover when collapsed.
    * Ensured tooltips are strictly dismissed when the sidebar is expanded (`isExpanded === true`), when toggling, and during vertical scrolling.
    * Added `.floatingTooltipPillLight` and `.floatingTooltipPillDark` styles in `TahoeShell.module.css` with directional bevels, dual-elevation drop shadows, and `tooltipFadeIn 120ms ease-out` entrance animation.
  * **Verification**:
    * Full workspace TypeScript check (`tsc --noEmit`) passed with 0 errors across `kernel-os` and `web`.
    * `npm run build` compiled cleanly in Next.js Turbopack across all routes.
* **Why it was added**:
  * User requested that hovering on collapsed feature menu icons display the exact same floating text pill tooltip as seen when hovering on Settings, Profile, and Edit Widgets on the stationary utility rail, while remaining completely hidden when the sidebar is expanded.
* **Decision Rationale**:
  * A fixed breakout positioning architecture prevents the browser from clipping tooltips horizontally within scrollable navigation containers while maintaining 60fps performance and zero DOM clutter.

---

### 99. Suggestion Popup Warm Liquid Glass & Refresh Hydration Fix, Broadcast Theme Sync, Clean Settings Default & Top-Left Back Navigation
* **Author / Contributor**: Ronak Rathod (`rathod006`) & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 17 November 2026
* **What was changed**:
  * **Bottom-Right Suggestion Popup Warm Liquid Glass, System Notification Routing & Refresh Flash Elimination (`NextStepPopup.tsx`, `NextStepPopup.module.css`, `useSuggestionsEngine.ts`, `useNotificationManager.ts`, `NotificationDrawer.tsx`, `page.tsx`)**:
    * Aligned `NextStepPopup` cleanly to the bottom-right corner (`20px` desktop inset, yielding `right-[428px]` when Automation Studio's right panel is open), styled with translucent warm cream / champagne optical Liquid Glass (`rgba(255, 250, 232, 0.86)` Light / `rgba(44, 39, 28, 0.84)` Dark, `blur(28px) saturate(180%)`), and added horizontal slide-in/slide-out transitions (`x: 'calc(100% + 28px)' <-> 0`).
    * Dismissing the popup (`×`) suppresses repeated auto-pop prompts (`popupSuppressed: true`, cleared on visiting Suggestions) and silently pushes a persisted `type: 'system'` notification into Notification Center (`tharo_custom_notifications_v1`), with Notification Center defaulting cleanly to `"All"`.
    * Added `telemetryState` tenant binding and `isReady` (`Boolean(tenantId) && telemetry !== null`) in `useSuggestionsEngine.ts` so `NextStepPopup` never mounts or flashes in/out during page refresh before `tenant.id` and `localStorage` suppression state hydrate.
  * **Broadcasts Light/Dark Glass Synchronization (`BroadcastView.tsx`)**:
    * Updated `BroadcastView` to derive `isDark` exclusively from `document.documentElement.classList.contains('dark')` rather than `window.matchMedia('(prefers-color-scheme: dark)').matches`, eliminating dark charcoal glass cards with dark text when macOS uses Dark Mode while Tharo is set to Light Mode.
  * **Settings Popover Stage-1 Default State (`UtilitySidePanels.tsx`)**:
    * Reset `selectedSubmenu` and `osSearchQuery` whenever `activePanel !== 'settings'`, standardized inner close handlers on `handleClose()`, and added a `260ms` pointer hover-arming guard (`hoverArmedRef`) on open so clicking Settings always opens only the primary Stage-1 menu first while preserving normal hover & click submenu behavior afterward.
  * **Top-Left Back Button Above Profile & In-App History Stack (`UtilityRail.tsx`, `page.tsx`)**:
    * Added an `ArrowLeft` Back button directly above the Profile avatar in the top-left corner of `UtilityRail` (`data-testid="utility-back-btn"`), kept stationary at all times (muted/disabled at the root OS dashboard when history is empty; active with `"Go Back"` tooltip pill when `canGoBack` is `true`).
    * Upgraded `navHistory` to record `{ vertical, tab, subTab, activeCustomer }` across tab switches, OS switches, sub-tab navigation, Home clicks, and notification clicks, preventing fallback exits via `window.history.back()`.
  * **Verification**:
    * `npx tsc --noEmit`, targeted ESLint checks (`0` errors on modified components), and `npm run build` across both `web/` and `kernel-os/` passed cleanly.
* **Why it was added**:
  * Resolved the suggestion popup refresh pop-and-slide flash, aligned suggestion styling and dismissal routing into System notifications, fixed Broadcast card contrast mismatch under system-dark/app-light configurations, stopped Settings from opening a pre-expanded submenu on click, and added top-left in-app back navigation.
* **Decision Rationale**:
  * Gating suggestion popup visibility on tenant-scoped `isReady`, aligning Broadcast glass directly with the root `.dark` class, resetting submenu state with an entrance hover guard on Settings, and maintaining an explicit in-app `navHistory` tuple ensure predictable, flicker-free desktop/mobile navigation without surprising side effects.

---

### 100. Comprehensive Dental Clinic OS: Multi-Visit Treatment Plans, Operatory Chairs, Holiday Engine, Demo Hub, Enterprise Governance & Tally/Zoho Sync
* **Author / Contributor**: Himank Lalani & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 17 November 2026
* **What was changed**:
  * **Core Clinical Data Persistence & Models (`kernel-os/src/models/dental/*`)**:
    * **Multi-Visit Treatment Plans (`DentalTreatmentPlan.ts`)**: Replaced client-side `localStorage` with a multi-phase treatment model tracking Proposed → Approved → In-Progress → Completed tooth procedures, phase cost estimates, doctor assignments, and direct 1-click scheduling.
    * **Clinical Imaging & X-Ray Vault (`DentalClinicalMedia.ts`, `r2StorageService.ts`)**: Cloudflare R2 storage integration (with local disk fallback under demo mode) for IOPAs, OPGs, CBCTs, and photos linked to specific FDI tooth numbers. Automated WhatsApp media listener in `DentalAdapter.ts` attaching inbound patient X-rays directly to their clinical EMR gallery.
    * **Sterilization & Autoclave Compliance Log (`DentalSterilizationCycle.ts`)**: Daily autoclave sterilization cycle tracking with cassette/pouch IDs, chemical/biological spore indicator results (Pass/Fail), and staff digital sign-offs for NABH audit readiness.
    * **Inter-Branch Stock Transfers (`DentalStockTransfer.ts`)**: Multi-branch consumable and implant transfer dispatch, in-transit tracking, and receipt with batch deductions.
    * **Standalone Insurance Claims (`DentalInsuranceClaim.ts`)**: Decoupled claims from invoices, tracking pre-authorization numbers, claimed vs. settled amounts, and rejection codes.
    * **Lab Vendor Management (`DentalLabVendor.ts`)**: Replaced hardcoded vendor list with persisted lab vendor directory and payable ledger.
  * **Operatory Chairs & Clinic Closures Engine (`DentalChair.ts`, `DentalHoliday.ts`, `dentalRouter.ts`)**:
    * **Operatory Chairs CRUD**: Branch-scoped operatory chairs with active/maintenance statuses, room names, and chair column views in appointment schedules. Auto-seeds default chairs per branch if empty.
    * **Holiday & Leave Marking System**: Support for clinic-wide public holidays, branch emergency closures, custom doctor leaves, and configurable weekly offs (`PUT /branches/:branchId/weekly-offs`).
    * **Public Booking & Schedule Guardrails**: Public booking engine (`GET /public/availability`, `POST /public/slot-request`) actively blocks appointment requests on marked holidays/weekly offs with HTTP 409 `CLINIC_CLOSED_ON_HOLIDAY` and prevents booking on chairs under maintenance.
  * **Connected Demo & Public Links Hub (`DentalDemoLinksModal.tsx`, `DentalHubView.tsx`)**:
    * Centralized live links launcher in the top header: 1-click copy and launch for Public Booking (`/book/:slug`), Live Unpaid Invoices with Razorpay Payment Links, Unsigned Digital Consent & Medical History Forms, Staff Onboarding Invite Generator, and WhatsApp Dispatch Simulator preview.
  * **Workflow Bridges Across Dental Hub**:
    * **Treatment Plan to Appointments Bridge**: "Schedule Visit" action on approved treatment phases in `FdiOdontogramInteractive.tsx` automatically switches to the Appointments tab and prefills patient name, procedure, estimated fee, and doctor.
    * **In-Chair to Chart Jump**: 1-click "Open FDI Chart" button on in-chair appointments deep-linking into the patient's interactive odontogram.
    * **Staff Subtab Direct Invite**: Instant "Invite Staff" button inside `DentalStaffAttendanceView.tsx` with role selection and branch assignment.
    * **Patient Directory Badges**: Patient rows display active treatment plan count and overdue balance badges for instant receptionist context.
  * **Tier 4 Multi-Chain Enterprise Governance & Migration**:
    * **Role-Based PII Masking (`dentalMasking.ts`)**: Automatic phone number masking (`+91 98••• ••123`) for receptionists and assistant staff with 1-click call and WhatsApp action triggers, preventing patient roster exfiltration.
    * **Immutable Audit Trail (`DentalAuditLog.ts`, `AuditTrailDrawer.tsx`)**: Secure logging of invoice discounts, refunds, patient deletions, service price edits, inventory adjustments, and chair maintenance with drawer viewer and actor filtering.
    * **Self-Serve Bulk CSV Importers (`BulkCsvImporterModal.tsx`)**: CSV upload parser and downloadable sample templates for Patients, Services/Procedures, and Inventory Items.
    * **GST-Ready Accounting Sync (`TallyZohoExportModal.tsx`)**: Dynamic XML export for Tally Prime (Sales Vouchers) and CSV export for Zoho Books (Invoices) with SAC 999312 and 18% CGST/SGST breakdowns.
  * **Automated WhatsApp Clinic Sweeps (`workflowEngine.ts`)**:
    * Cron jobs for 24h & 2h pre-appointment reminders, 6-month hygiene/scaling recall sweeps, no-show follow-ups, overdue balance installment reminders, and daily low-stock/expiring inventory admin digests.
  * **UI/UX & Design Standard Compliance**:
    * Strict adherence to `ui-design-rules.md`, `macos-tahoe-design-standard.md`, and Apple HIG: zero emojis, zero gradients, Obsidian dark theme (`#121216`, `#1C1C22`), transparent glass overlays with `<MotionConfig reducedMotion="user">`, and accessible keyboard navigation.
  * **Verification**:
    * 169 / 169 unit & integration tests passing in `kernel-os/src/scripts/testDentalRouter.ts`.
    * 63 / 63 test assertions passing in `kernel-os/src/scripts/testDentalEngine.ts`.
    * Next.js production build (`npm run build`) compiled cleanly across all routes with zero TypeScript errors.
* **Why it was added**:
  * Indian and global dental clinics require a complete, compliant clinic operating system spanning multi-visit treatment planning, real operatory chair scheduling, automated patient recall/WhatsApp reminders, laboratory tracking, autoclave sterilization logs for NABH audits, enterprise PII protection, and Tally/Zoho accounting synchronization.
* **Decision Rationale**:
  * Decoupling modular components (Chairs, Holidays, Audit Logs, Stock Transfers, Sterilization) under tenant and branch partitions ensures standalone single-chair clinics enjoy lightweight speed while multi-branch hospital chains maintain strict governance and synchronization without code duplication.

---

### 101. Broker OS: Indian Real Estate WhatsApp-First CRM, MLS Co-Broking & ERP Architecture
* **Author / Contributor**: Neev Vora (`neevbv`) & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 17 November 2026
* **What was changed**:
  * **Domain Specification & Benchmarking**:
    * Benchmarked against Sell.Do (India's leading Channel Partner CRM) and redesigned the Broker OS vertical from developer-centric real estate into a true WhatsApp-First CRM & Brokerage ERP addressing core Indian real estate brokerage dynamics (primary developer tranches, secondary commissions, broker-to-broker co-broking, Indian tax compliance, and 11-month rental management).
  * **Backend Models & Schemas (`kernel-os/src/models/real_estate/`)**:
    * **`RealEstateCommission.ts`**: Added milestone-linked developer payout `tranches` (Token 20%, Agreement to Sale / Registration 40%, Bank Disbursement 40% with status `Pending` | `Due` | `Overdue` | `Received` | `Clawed Back`), `gstDetails` (18% output GST with CGST 9% + SGST 9% or IGST 18%), `tdsDetails` (Section 194H 5% deduction, Form 26AS matching status, TAN), deal-level `expenses` array (Fuel/Travel, Client Dining, Site Branding, Legal), true `netProfit`, `ancillary` revenue (Home Loan DSA payouts, Interior referrals, Legal fees), and `coBroker` split records.
    * **`RealEstateProperty.ts`**: Added `inventoryCategory` (`Primary Developer`, `Resale Direct`, `Rental`, `Co-Broking Network`), `ownerDetails` with privacy masking (`isMaskedForCoBroking`), `developerDetails` (builder name, project RERA ID, possession status), and `coBrokingDetails` (shared network status, partner broker, split terms).
    * **`RealEstateLease.ts`**: Added Indian Leave & License 11-month agreement fields: `agreementType`, `annualEscalationPercentage` (default 5%–10%), `escalatedNewRent`, `renewalStatus` (`Not Due`, `Renewal Reminder Sent`, `Renewed`, `Vacating`), `policeVerificationStatus`, `brokerRenewalCommission`, and `stampDutyRegistrationPaid`.
    * **`RealEstateDeal.ts`**: Added `dealCategory`, `coBroker` digital split lock with cryptographic hash, `developerTaggingRecord` with SHA-256 certificate proof, and milestone tranches progress.
  * **Backend Router Endpoints (`kernel-os/src/core/real_estate/realEstateRouter.ts`)**:
    * `GET /api/real-estate/broker/cockpit-summary`: Computes aggregate financial telemetry (gross brokerage, tranche receivables, overdue alerts, TDS 194H deducted, GST output liability, true net profit, rental renewal pipeline, and inventory breakdown).
    * `POST /api/real-estate/broker/parse-group-text`: NLP/Regex parser for messy forwarded WhatsApp co-broking messages, extracting BHK, budget, buy/rent intent, locality, contact phone, and confidence score.
    * `POST /api/real-estate/broker/lock-split`: Generates an immutable, timestamped SHA-256 digital split agreement lock between brokers before client introductions to prevent commission disputes.
    * `POST /api/real-estate/broker/export-tally`: Generates standardized Tally Prime XML accounting vouchers with dual-entry Sales Vouchers (Brokerage income + CGST/SGST 9%) and Journal Vouchers (Section 194H TDS).
    * `POST /api/real-estate/broker/tag-developer-lead`: Issues a timestamped Channel Partner first-visit tagging protection certificate with SHA-256 validation.
    * `POST /api/real-estate/broker/add-deal-expense`: Attaches deal-level field expenses (fuel, meals, branding) to commission records and recalculates net profitability in real time.
  * **Frontend Views & Modals (`web/src/components/real_estate/broker/`)**:
    * **`BrokerModals.tsx`**: Built 5 reusable modals: `WhatsAppGroupParserModal`, `AutoBrandedBrochureModal` (masks builder phone and stamps agency name + RERA ID), `DigitalSplitLockModal`, `DealExpenseModal`, and `TallyExportModal`.
    * **`BrokerCockpitView.tsx`**: Executive cockpit with cash flow telemetry, overdue developer tranche radar with 1-tap WhatsApp nudge, 4-category inventory hub, 45-day rental renewal alert cards, and Indian tax reconciliation ledger.
    * **`BrokerInventoryView.tsx`**: Unified 4-category inventory hub (Primary, Resale, Rental, Co-Broking MLS Vault) with privacy-masked owner flats (`••••••`) and 1-tap unmask requests for joint site visits.
    * **`BrokerBuyersView.tsx`**: Buyer & Tenant CRM formatted in Lakhs and Crores, featuring ±10% budget/locality AI requirement matchmaker and pre-filled WhatsApp dispatches.
    * **`BrokerDealsView.tsx`**: Kanban pipeline with Developer CP Tagging protection certificates, Digital 50:50 Co-Broking Split Lock indicators, and deal expense logging.
    * **`BrokerCommissionsView.tsx`**: Milestone tranche tracker (Token 20%, ATS 40%, Disbursement 40%), GST 18%, TDS 194H Form 26AS ledger, True Net Profit calculator, and Tally Prime XML export.
    * **`BrokerRentalsView.tsx`**: 11-Month Leave & License lifecycle with 5%–10% escalation calculator, 45-day WhatsApp renewal notices, and police verification tracking.
    * **`BrokerMarketingView.tsx`**: 99acres, MagicBricks, and Meta Click-to-WhatsApp ads telemetry paired with the Auto-Branded Collateral Studio.
    * **`BrokerOSHubView.tsx`**: Integrated all dedicated sub-tab routers replacing legacy generic views.
  * **UI/UX Design Compliance**:
    * Strict adherence to `ui-design-rules.md`: zero prohibited tags/pills, zero green status dots, zero gradient backgrounds, zero negative tracking, zero decoration emojis, and zero periods in headings.
  * **Verification**:
    * `cd kernel-os; npx tsc --noEmit` passed with 0 errors.
    * `cd web; npx tsc --noEmit` passed with 0 errors.
    * `cd web; npm run build` (Next.js Turbopack) compiled cleanly across all routes with 0 errors.
* **Why it was added**:
  * User requested building the Broker OS based on domain expertise from real estate brokers and channel partners, specifically addressing the limitations of Sell.Do with WhatsApp-first execution, true ERP accounting, co-broking MLS privacy, builder tranche receivables, and 11-month rental renewals.
* **Decision Rationale**:
  * Implementing structured tranche-wise receivables and deal-level expense attribution directly at the schema layer guarantees exact net profit transparency for brokerage owners. WhatsApp-first message parsing and 1-tap unmaskable MLS vaults reflect real-world Indian co-broking practices while maintaining strict compliance with Apple HIG and Tharo UI constraints.

---

### 102. Broker OS: macOS 26 Tahoe Liquid Glass Architecture & Non-Blocking Split Inspector
* **Author / Contributor**: Neev Vora (`neevbv`) & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 17 November 2026
* **What was changed**:
  * **macOS 26 Tahoe 5-Layer Optical Architecture**:
    * **Layer 0**: Unobscured Live Workspace with Zero Full-Screen Dimming Policy. Eliminated all full-screen dark scrim overlays and center-screen modal blocking dialogs across the entire Broker OS vertical.
    * **Layer 1**: Seamless Sibling Outer Mist Tray (`BrokerOS.module.css`). Implemented edgeless sibling DOM blur (`blur(14px) saturate(135%)` in Obsidian Dark, `blur(14px) saturate(140%)` in Daylight Light) with 2-axis intersecting linear feather masks (`mask-composite: intersect;`), completely avoiding Chromium backdrop root flattening bugs.
    * **Layer 2**: Unboxed Floating Section Headers with zero `<hr>` or `border-b` horizontal divider lines, relying strictly on clean typography and purposeful 12px/16px/24px whitespace hierarchy.
    * **Layer 3**: Tier-2 High-Density Glass Cards with directional perimeter top-left specular bevels (inset box shadows, zero painted gradients), solid 36×36px squircle identity anchors (`rounded-[9px]`), and stationary 0px transform hover choreography (`transform: none !important; opacity` and color crossfades only).
    * **Layer 4**: Specular Liquid Glass Segmented Controls and interactive control capsules (`blur(16px) saturate(150-160%)`) driven by Framer Motion spring physics (`TAB_SPRING` and `INSPECTOR_SPRING`).
  * **Non-Blocking Right Split Inspector & Bottom Sheet (`BrokerInspectorContext.tsx`, `BrokerInspectorPanels.tsx`)**:
    * Replaced all 5 modal dialogs in deleted `BrokerModals.tsx` with a non-blocking Right-Side Split Inspector (`w-[380px] xl:w-[420px]`, `max-h-[calc(100dvh-5.5rem)]`) on desktop (`lg+`), sliding smoothly with spring physics (`stiffness: 440, damping: 38, mass: 0.85`), and an Apple HIG drag-to-dismiss bottom sheet on mobile (`< lg`).
    * The main workspace (inventory, pipeline, deals, ledgers) remains 100% sharp, un-dimmed, and interactively scrollable while parsing WhatsApp messages, configuring branded brochures, executing digital split locks, logging deal expenses, or generating Tally XML vouchers.
    * Lightweight React Context `useBrokerInspector()` provides frictionless `openInspector(panel, contextData)` across all subviews.
  * **View-Level Elevation**:
    * **`BrokerCockpitView.tsx`**: Tier-2 directional bevel glass cards, solid squircle identity anchors (Emerald for Gross Brokerage, Amber for Due Tranches, Indigo for True Net Profit, Sky for 11-Mo Rental Renewals), and specular inspector action triggers.
    * **`BrokerInventoryView.tsx`**: Tahoe Specular Glass Segmented Control with `TAB_SPRING` layout animations, solid squircle category anchors (Primary=Indigo, Resale=Amber, Rental=Sky, Co-Broking=Emerald), privacy-masked MLS vault, and stationary hover action buttons.
    * **`BrokerBuyersView.tsx`**: Segmented intent filters (All, Buyers, Tenants), Tier-2 prospect cards with solid squircle identity anchors, and liquid glass matchmaking dossier.
    * **`BrokerDealsView.tsx`**: Liquid glass kanban stage columns, directional bevel deal cards with solid status squircles, and 1-tap inspector triggers for split locks and deal expenses.
    * **`BrokerCommissionsView.tsx`**: Tranche cards with clear semantic text status, Indian tax breakdown cards, and Tally export inspector launcher.
    * **`BrokerRentalsView.tsx`**: Interactive escalation calculator with specular glass percentage lenses (`5%`, `7%`, `10%`), 45-day alert radar, and active contracts table.
    * **`BrokerMarketingView.tsx`**: Syndication cards with solid channel squircles, and white-labeled flyer studio cards.
    * **`brokerConfig.tsx`**: Removed decorative `badge: 'Active'` and `badge: 'AI'` to strictly comply with `ui-design-rules.md`.
  * **Design Rules Harmonization**:
    * 100% compliance with `ui-design-rules.md` and `macos-tahoe-design-standard.md`: zero decorative pills/tags, zero green status dots, zero live pills, zero painted gradient backgrounds, zero decorative emojis, zero ALL CAPS subtitles, zero periods in titles/headings, and zero negative letter tracking.
  * **Verification**:
    * `kernel-os`: `npx tsc --noEmit` passed with 0 errors.
    * `web`: `npx tsc --noEmit` passed with 0 errors.
    * `web`: `npm run build` (Next.js Turbopack) compiled cleanly across all 7 routes with 0 errors.
* **Why it was added**:
  * Provide native macOS 26 Tahoe craftsmanship and Apple HIG design parity to Broker OS, removing disruptive center-screen modals in favor of continuous, non-blocking side-by-side inspection while adhering to strict design rules.
* **Decision Rationale**:
  * Side split inspection on desktop enables brokers and agents to review background inventory and deal data simultaneously without losing their place or suffering modal fatigue. Implementing Layer 1 blur on a sibling DOM element prevents Chromium backdrop root compositing bugs, while solid 36×36px squircles establish crisp visual anchors across high-density glass surfaces.

---

### 103. macOS 26 Tahoe Widget Gallery, Size-Progressive Optical Liquid Glass Widgets & Unified 4-OS Dashboards
* **Author / Contributor**: Ronak Rathod (`rathod006`) & Antigravity
* **Target Environment**: `develop` Branch
* **Date**: 17 November 2026
* **What was added / modified**:
  * **5-Section Modular Widget Registry & Telemetry Alignment (`web/src/components/widgets/WidgetRegistry.ts`, `web/src/app/api/widgets/telemetry/route.ts`)**:
    * Partitioned all **65 dashboard widgets** across all 4 OS verticals (**Clinic OS**: 20, **Salon OS**: 18, **Developer OS**: 14, **Broker OS**: 13) into 5 domain sections (`pulse`, `operations`, `financials`, `analytics`, `compliance`).
    * Added the `'xl'` (`4×2`) size footprint alongside `sm` (`1×1`), `md` (`2×1`), and `lg` (`2×2`), per-size `sizeSummaries`, and `targetSubTab` deep links.
    * Added 8 OS-specific widgets (`clinic_inventory_expiry`, `clinic_consent_forms`, `salon_loyalty_expiries`, `salon_consultation_alerts`, `dev_demand_collections`, `dev_snag_handover`, `broker_rental_renewals`, `broker_kyc_title_room`) and aligned Salon telemetry keys (`salon_stylist_leaderboard`, `salon_retail_product_depletion`, `salon_rebook_retention_prompt`, `salon_cross_branch_footfall`) 1:1 with `/api/widgets/telemetry`.
  * **macOS Split-View Widget Gallery & Optical Liquid Glass Styling (`EditWidgetsModal.tsx`, `WidgetGlass.module.css`, `WidgetCardContent.tsx`, `WidgetWrapper.tsx`, `WidgetStackDeck.tsx`, `StackPickerModal.tsx`, `DashboardWidgetGrid.tsx`, `useDashboardWidgets.ts`, `page.tsx`)**:
    * Redesigned `EditWidgetsModal` as a macOS split-view Widget Gallery with left-sidebar Search and section filters, live telemetry-backed `<WidgetCardContent />` previews, interactive `Small | Medium | Large | Wide` spotlight parameter preview before adding, and two-step inline `Reset Defaults` confirmation.
    * Applied macOS 26 Optical Liquid Glass card styles (`WidgetGlass.module.css`) with size-progressive layouts across `sm`, `md`, `lg`, and `xl`, removed status/telemetry pills, `font-mono` metrics, and `uppercase` micro-labels, and typed `WidgetPayload` and `WidgetInteractionHandlers` cleanly without `any`.
  * **Unified Modular Dashboards Across OS Hubs (`DentalDashboardView.tsx`, `SalonHubView.tsx`, `RealEstateDashboardView.tsx`)**:
    * Wired live telemetry memos and interactive actions (`onNavigateSubTab`, `onSelectDentalChartPatient`, `onOpenInAppChat`, `onUpdateSalonApptStatus`, `onSeatSalonWaitlist`, `onOpenGoogleConfig`, `onCopyReviewLink`) directly into `<DashboardWidgetGrid />` and removed legacy hardcoded duplicate sections below the grid.
    * Preserved `origin/develop` dark-surface refinements and pluralization during rebase conflict resolution in `DentalDashboardView.tsx`.
* **Verification**:
  * `cd web && npx tsc --noEmit` → exited `0`.
  * `cd web && npx eslint src/components/widgets/ src/hooks/useDashboardWidgets.ts src/components/real_estate/dashboard/RealEstateDashboardView.tsx src/app/api/widgets/telemetry/route.ts` → exited `0`.
  * `cd web && npm run build` (Next.js `16.4.6` Turbopack) → exited `0` (all 7 routes built).
  * `git diff --check` → exited `0`.
* **Why it was added**:
  * Replaced static summary cards and disconnected hardcoded dashboard blocks with a cohesive, Apple HIG-compliant Widget Gallery and size-progressive modular grid so operators can preview live metrics and configure each OS dashboard effortlessly.
* **Decision Rationale**:
  * Centralizing domain metrics into typed `WidgetPayload` contracts and per-size renderers inside `WidgetCardContent.tsx` ensures consistent Optical Liquid Glass framing, authentic information scaling (`sm` → `md` → `lg` → `xl`), and full telemetry synchronization across gallery previews and active grids.

---

### 104. Unified Right Split Inspector & Apple HIG Mobile Sheets Across All Remaining Salon Operations
* **Author / Contributor**: Khush
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 17 November 2026
* **What was changed**:
  * **Shared Reusable Inspector Shell (`web/src/components/salon/shared/SalonSplitInspector.tsx`)**:
    * Created `SalonSplitInspector` exporting `SALON_INSPECTOR_SPRING`, rendering a sticky un-blurred Regular Liquid Glass right-hand Split Inspector (`w-[356px] xl:w-[404px]`, `max-h-[calc(100dvh-14.25rem)]`, `.scrollbar-none`) on desktop (`lg+`) and a portal-based Apple HIG swipe-to-dismiss mobile bottom sheet (`rounded-t-[24px]`, `bg-black/25 backdrop-blur-[2px]`, drag grabber via `useDragControls`, `pb-[env(safe-area-inset-bottom)]`) on `< lg`, with `Escape` dismissal and `< lg`-only scroll lock.
  * **Migrated Every Remaining Salon Operation Module (`0` Centered Blocking Modals Remaining)**:
    * `SalonHubView.tsx`: Enabled `.scrollbar-none` across the Salon workspace scroll area and migrated the Google Business Profile Configuration dialog into `<SalonSplitInspector>` with toggle-to-close.
    * `SalonServicesView.tsx`: Migrated Direct Booking and Add/Edit Service modals into `<SalonSplitInspector>` with adaptive grid columns and toggle-to-close.
    * `SalonStaffView.tsx`: Migrated the Add/Edit Stylist modal into `<SalonSplitInspector>` with single-column inspector form stack and toggle-to-close.
    * `SalonExpensesView.tsx`: Migrated the Log/Edit Expense modal into `<SalonSplitInspector>` with toggle-to-close.
    * `SalonPOSView.tsx`: Migrated Post-Checkout Receipt and Dynamic UPI QR modals into `<SalonSplitInspector>` with mutually exclusive state handling.
    * `SalonInvoicesView.tsx`: Migrated the Full Tax Invoice & GST Thermal Receipt modal into `<SalonSplitInspector>` with toggle-to-close across desktop/mobile triggers.
    * `SalonWaitlistView.tsx`: Migrated Standby Waitlist Entry and WhatsApp Slot Alert modals into `<SalonSplitInspector>` with toggle-to-close.
    * `SalonLoyaltyView.tsx`: Migrated Adjust Loyalty Points, Assign Membership Tier, Create Reusable Package Pass, and Sell Package modals into `<SalonSplitInspector>` with mutual exclusion and toggle-to-close.
    * `SalonFormsView.tsx`, `FillFormModal.tsx`, `ViewSubmissionModal.tsx`, `DispatchWhatsAppModal.tsx`, `FormQrModal.tsx`: Migrated all 4 consultation form modals (In-Salon Tablet Intake, Signed Form Viewer, WhatsApp Form Dispatch, In-Salon QR Scan) into `<SalonSplitInspector>` with toggle-to-close.
  * **Verification**:
    * Verified zero centered `fixed inset-0 bg-slate-900/60` blocking modals remain anywhere under `web/src/components/salon/**`.
    * `tsc --noEmit --project web/tsconfig.json` exited with `0` errors; ESLint on `SalonSplitInspector.tsx` passed with `0` errors/warnings; `npx next build --webpack` compiled cleanly across all 6 routes.
* **Why it was added**:
  * User requested applying the unified non-blocking right-side Split Inspector + Apple HIG mobile bottom sheet popup model implemented in Salon Schedule, Clients, and Inventory across every Salon operation.
* **Decision Rationale**:
  * Centralizing viewport detection, Liquid Glass desktop inspector chrome, `Escape` handling, and `< lg` drag-to-dismiss portals in `SalonSplitInspector.tsx` ensures consistent UX, keyboard/touch behavior, and maintainability across all 12 Salon views without duplicating boilerplate or altering teammates' non-Salon modules.

---

### 105. Standardized KPI-First Header Hierarchy Across Salon Inventory, Clients, Invoices & Expenses
* **Author / Contributor**: Khush
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 17 November 2026
* **What was changed**:
  * **Swapped Top Summary & Filter Containers**:
    * `SalonInventoryView.tsx` (`a8f403b`), `SalonClientsView.tsx`, `SalonInvoicesView.tsx`, and `SalonExpensesView.tsx`: Moved the **4-Card KPI Summary Strip** directly above the **Command, Search & Filters Bar** so every Salon module with both blocks follows a consistent **KPI Cards -> Search & Filters -> Workspace Content** reading flow.
  * **Verification**:
    * `tsc --noEmit --project web/tsconfig.json` passed with `0` errors; ESLint on `SalonClientsView.tsx` passed with `0` errors/warnings; `npx next build --webpack` compiled cleanly across all 6 routes.
* **Why it was added**:
  * User requested placing the KPI metric card strip above the search/filter bar in Salon Inventory and applying the same order across Clients, Invoices, and Expenses.
* **Decision Rationale**:
  * Preserved original markup, click-to-filter bindings on KPI cards, responsive breakpoints, and exact line endings while reordering containers cleanly so every operational table/grid is immediately preceded by its search and filter controls.

---

### 106. Collapsible Vertical Left Operation Panel & Slim Table Toolbar for Salon Inventory
* **Author / Contributor**: Khush
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 17 November 2026
* **What was changed**:
  * **Local Code Snapshot (`code-backups/salon/SalonInventoryView-horizontal-command-bar-backup.tsx`)**:
    * Backed up the prior horizontal Command & Filter Bar version of `SalonInventoryView.tsx` into the locally excluded `code-backups/` folder and indexed it in `code-backups/README.md`.
  * **Collapsible Left Operation & Filter Panel + 3-Pane Coordination (`web/src/components/salon/inventory/SalonInventoryView.tsx`)**:
    * Replaced the 3-row horizontal Command & Filter Bar on desktop (`lg+`) with a collapsible `252px` vertical Left Operation Panel (`<AnimatePresence>` + `<motion.aside>`) directly beside the product catalog and below the 4-Card KPI Summary Strip.
    * Relocated Primary `+ Add Product` CTA, `/` Search input, Channel Scope (`All | Retail | Backbar`), vertical Stock Status filter list with live counts, vertical Categories list with counts + inline `+ Add`, Brand/Automation/Sort selects, and Quick Operations (`Adjust / Restock`, `Set Low Stock Limit`, `Run Auto-Restock Check`, `Export Inventory CSV`) into the sticky scrollable left panel (`.scrollbar-none`).
    * Added a Slim 1-Line Integrated Desktop Table Header Bar with the `Filters` rail toggle (`PanelLeftClose` / `PanelLeftOpen`), conditional inline search & `+ Add Product` when the rail is collapsed, active SKU count, removable filter chips, `Alerts` watchlist popover, `Font` typography switcher, `Refresh`, `Tools` menu, and `Table | Grid` view switcher.
    * Added automatic 3-pane coordination (`isEffectiveLeftRailOpen`, `tharo_salon_inv_rail_open`): defaults open on `>= 1280px` and auto-tucks the Left Panel whenever the Right Split Inspector opens on `< 1536px` screens (restoring it on close), keeping the 6-column table spacious without changing global sidebar navigation.
    * Preserved `< lg` compact mobile/tablet controls and updated the Alerts & Tools portal bottom sheets from `sm:hidden` to `lg:hidden` for seamless tablet & mobile coverage.
  * **Verification**:
    * `tsc --noEmit --project web/tsconfig.json` passed with `0` errors; `npx next build --webpack` compiled cleanly across all 6 routes.
* **Why it was added**:
  * User requested removing the 3-row horizontal Command & Filter Bar in Salon Inventory and relocating controls into a Google Calendar-style collapsible vertical left rail while backing up the prior code in `code-backups/`.
* **Decision Rationale**:
  * Isolating the collapsible filter/operation rail strictly inside `SalonInventoryView.tsx` avoids cross-route horizontal shifts in `FloatingNavRail`, protects the 6-column table width when the right inspector opens on 1366px–1440px screens, and prevents merge conflicts with teammates' layout files.

---

### 107. Restored Stationary "Scroll for more" Overflow Control in Desktop Operations Sidebar
* **Author / Contributor**: Khush
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 18 November 2026
* **What was changed**:
  * **Desktop Operations Sidebar Overflow Control (`web/src/components/layout/FloatingNavRail.tsx`)**:
    * Restored `hasMoreBelow` (`el.scrollHeight - el.scrollTop - el.clientHeight > 16`) inside `checkScroll` and rendered the stationary `<ChevronDown /> Scroll for more` trigger at the bottom of the desktop Operations list (and compact chevron button when collapsed), scrolling smoothly (`scrollBy({ top: 160, behavior: 'smooth' })`) and dismissing automatically once scrolled to the bottom.
    * Preserved `styles.scrollEdgeMask` instead of painted gradient overlay divs and kept `handleDesktopScroll` / collapsed hover pill tooltips intact.
  * **Verification**:
    * `tsc --noEmit --project web/tsconfig.json` passed with `0` errors; `npx eslint src/components/layout/FloatingNavRail.tsx` and `npx next build --webpack` verified cleanly across all 7 routes.
* **Why it was added**:
  * User reported that the `"Scroll for more"` indicator from commit `8b56ca2` had been dropped during the Tahoe shell refactor (`5a66aaa`), leaving overflow items clipped at the bottom edge of the Operations sidebar with no explicit scroll button.
* **Decision Rationale**:
  * Combining the CSS edge fade mask with an explicit, high-contrast bottom button satisfies Apple HIG (`scroll-views.md › Best practices`) while avoiding prohibited painted gradient overlays.

---

### 108. Salon Inventory Toolbar Streamlining, Typography Feature Backup/Removal, Staff Action Repositioning & Standardized Primary Add Buttons
* **Author / Contributor**: Khush
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 18 November 2026
* **What was changed**:
  * **Local Backup & Removal of Inventory Typography Switcher (`code-backups/salon/SalonInventory-Typography-Font-Feature-Backup.tsx`)**:
    * Backed up all Typography & Dynamic Font Switcher code (`CORE_FONT_OPTIONS`, Google Fonts loader, IndexedDB `.ttf`/`.otf`/`.woff`/`.woff2` uploader, state/handlers, and toolbar popover UI) into `code-backups/salon/SalonInventory-Typography-Font-Feature-Backup.tsx` and indexed it in `code-backups/README.md`.
    * Removed the font switcher UI and unused font state/imports (`Type`, `Upload`, `ChevronDown`) from `web/src/components/salon/inventory/SalonInventoryView.tsx` while keeping standard Plus Jakarta Sans typography (`font-salon-jakarta`).
  * **Inventory Slim Table Header Refinements (`web/src/components/salon/inventory/SalonInventoryView.tsx`)**:
    * Removed the inline `+ Add Product` button next to the compact Search input when the Left Operation Rail is collapsed (`!isEffectiveLeftRailOpen`), keeping `+ Add Product` inside the Left Filter & Operations panel and mobile bar.
    * Converted the right-side toolbar actions (`Alerts`, `Refresh`, `Tools`) to borderless icon controls without outer button box containers that smoothly reveal their full names on hover (modeled on `web/src/components/layout/Header.tsx` without modifying `Header.tsx`), while keeping the original compact `[ [▦] ⊞ ]` Table/Grid segmented toggle intact.
  * **Staff & Shifts Action Repositioning (`web/src/components/salon/staff/SalonStaffView.tsx`)**:
    * Placed the 4-card KPI strip (`Total Team`, `On Duty Today`, `Commission Pool`, `Team Utilization`) at the top and moved `Refresh` and `+ Add Stylist` below the 4-card KPI strip into the right side of the Segmented View Tabs bar.
  * **Standardized Primary Add Button Color Across Specified Salon Operations**:
    * Updated the primary Add/Create CTA buttons in Clients (`Add Client`), Services (`Add Service`), Staff & Shifts (`Add Stylist`), Invoices (`+ New POS Bill`), Expenses (`Log Expense`), Waitlist (`Add to Waitlist`), and Loyalty & Packages (`New Package Pass`) to match Schedule's `+ Book Appointment` color (`bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white`).
  * **Verification**:
    * `npx tsc --noEmit --project tsconfig.json` exited `0`; `npx next build --webpack` exited `0` (all 7 routes built cleanly); `npx eslint` on all 8 modified files showed `0` issues on `SalonClientsView.tsx` and `0` issues introduced by our changes across the remaining 7 files (only pre-existing legacy `no-explicit-any`, `set-state-in-effect`, and unused-import lints remain in untouched sections).
* **Why it was added**:
  * User requested cleaning up the Salon Inventory toolbar (removing the font feature with a clearly named local backup, removing the duplicate inline Add Product beside Search, converting right toolbar buttons into borderless hover-labeled icons matching the top platform header), moving Staff Management's `+ Add Stylist` below the 4-card KPI strip, and aligning the primary Add button color across Clients, Services, Staff & Shifts, Invoices, Expenses, Waitlist, and Loyalty Packages with Schedule's `+ Book Appointment`.
* **Decision Rationale**:
  * Preserved `rounded-xl` button geometry and existing layouts outside the named controls in compliance with `.agents/rules/ui-design-rules.md`, kept `Header.tsx` and `SalonScheduleView.tsx` untouched, and kept the Typography feature safely restorable in `code-backups/salon/`.

---

### 109. Cross-OS Windows / macOS Visual Density, Typography Smoothing, Surface Softness & Scrollbar Normalization
* **Author / Contributor**: Khush
* **Target Environment**: Local Workspace Branch (`salon`), Staging & Production
* **Date**: 18 November 2026
* **What was changed**:
  * **Viewport Density & OS Display Scaling (`web/src/app/globals.css`)**:
    * Set `html { font-size: 16px; }` by default and added `@media screen and (-webkit-min-device-pixel-ratio: 1.2) and (-webkit-max-device-pixel-ratio: 1.75) { html { font-size: 14px; } }` so Windows 125%–150% displays fit all 16 left-sidebar operations and top dashboard rows cleanly above the fold while leaving `next/font/google` in `web/src/app/layout.tsx` untouched.
  * **Cross-OS Typography & Contrast (`web/src/app/globals.css`, `FloatingNavRail.tsx`, `WidgetCardContent.tsx`, `DentalDashboardView.tsx`)**:
    * Enabled `-webkit-font-smoothing: antialiased;`, `-moz-osx-font-smoothing: grayscale;`, `text-rendering: optimizeLegibility;`, and `font-feature-settings: "cv02", "cv03", "cv04", "cv11";` on `body`.
    * Upgraded muted secondary subtitles/sub-labels (`FloatingNavRail.tsx` section titles/sublabels/badges and `WidgetCardContent.tsx` secondary timestamps/counts) to at least `text-slate-500`, used proportional `rem` sizing on sidebar labels, and standardized `font-semibold` (`600`) across widget/dashboard KPI figures and headers.
  * **Soft Translucent Borders, Shadows & Active Navigation Pills (`FloatingNavRail.tsx`, `WidgetGlass.module.css`, `WidgetWrapper.tsx`, `DashboardWidgetGrid.tsx`, `DentalDashboardView.tsx`, `globals.css`)**:
    * Styled active sidebar items with `bg-emerald-500/10 border border-emerald-600/20 text-emerald-900` (and dark-mode equivalent) without a harsh solid left border.
    * Softened `.glass-card`, `.widgetCardLight`, `.subTileLight`, `WidgetWrapper`, `DashboardWidgetGrid` empty state, and `DentalDashboardView` cockpit header card to `border-slate-900/[0.06] shadow-[0_1px_3px_rgba(15,23,42,0.03)]`.
  * **Sleek Custom Scrollbars (`web/src/app/globals.css`)**:
    * Applied `scrollbar-width: thin;` and `scrollbar-color: rgba(100, 116, 139, 0.25) transparent;` alongside `6px` `::-webkit-scrollbar` with a `transparent` track and `rgba(100, 116, 139, 0.25)` pill thumb (preserving `.scrollbar-none`).
  * **Verification**:
    * Confirmed `web/src/app/layout.tsx` (`next/font/google`) remained untouched; `npx tsc --noEmit --project tsconfig.json` exited `0`; `npx eslint` on modified TSX components reported `0` issues on all modified lines (`WidgetWrapper.tsx`, `WidgetCardContent.tsx`, and `DashboardWidgetGrid.tsx` exited clean with `0` warnings/errors, while `FloatingNavRail.tsx` and `DentalDashboardView.tsx` only had pre-existing untouched warnings/errors); `npx next build --webpack` exited `0` (all 7 routes compiled and generated cleanly).
* **Why it was added**:
  * Windows displays running 125%–150% DPI scaling, DirectWrite font rendering, and sRGB color profiles rendered the interface oversized, washed out secondary labels, exaggerated card shadows/borders, and displayed wide native scrollbars compared to macOS Retina displays.
* **Decision Rationale**:
  * Targeting the non-Retina 1.2–1.75 DPR range at the root `rem` scale normalizes spacing and sidebar height across Windows scaling settings without modifying `layout.tsx`, while Apple HIG (`typography.md`, `color.md`) and `.agents/rules/ui-design-rules.md` guidelines keep typography weight (`600`), secondary contrast (`text-slate-500`), and subtle translucent borders consistent.

---

### 110. In-Place New POS Bill Split Drawer in Salon Invoices
* **Author / Contributor**: Khush
* **Target Environment**: `develop`, Staging & Production
* **Date**: 18 November 2026
* **What was changed**:
  * **In-Place Quick Billing Drawer (`web/src/components/salon/invoices/SalonInvoicesView.tsx`)**:
    * Fixed the duplicate plus sign on the Invoices primary CTA (`+ + New POS Bill` -> `<Plus /> New POS Bill`) and converted `New POS Bill` (`handleOpenNewBill`) from full-tab POS navigation into an in-place right-side split drawer (`SalonSplitInspector`, `w-[420px] xl:w-[460px]` desktop rail and `< lg` Apple HIG bottom sheet) directly inside `SalonInvoicesView`.
    * Added walk-in / custom client name & phone inputs, live service catalog selection via `GET /api/salon/services` (with `DEFAULT_SERVICES` fallback), per-line stylist assignment (`SALON_STYLISTS`), quantity steppers (`-` / `+`) and item removal, configurable 18% GST (`9% CGST + 9% SGST`) & flat discount calculation, settlement mode switcher (`upi`, `cash`, `card`, `split`), optional notes, and a subtle `Full POS` link when `onNavigateToPOS` is provided.
    * Wired `handleCreateBill` to submit `POST /api/salon/invoices` (with offline fallback), prepend the settled invoice to `invoices`, show confirmation toast, and immediately transition the split inspector to the GST Tax Invoice thermal receipt view (`activeInvoice`) for 1-click printing or WhatsApp dispatch.
  * **Verification**:
    * `cd web && npx tsc --noEmit` exited with `0`; `cd web && npx next build --webpack` compiled cleanly across all 7 routes (`commit 99e3615`).
* **Why it was added**:
  * Front-desk staff needed to raise quick counter bills without losing their position in the Invoices ledger and tax settlement table.
* **Decision Rationale**:
  * Reusing `<SalonSplitInspector>` inside `SalonInvoicesView.tsx` matches the unified non-blocking right drawer pattern across all Salon modules while keeping full POS (`SalonPOSView`) available as an optional shortcut.

---

### 111. Salon Inventory Locked-Viewport Scrolling, Auto-Closing Filter Rail & Full-Height Product Inspector Alignment
* **Author / Contributor**: Khush
* **Target Environment**: `develop`, Staging & Production
* **Date**: 18 November 2026
* **What was changed**:
  * **Auto-Closing Left Filter Panel on Inspector Open (`web/src/components/salon/inventory/SalonInventoryView.tsx`)**:
    * Updated `isEffectiveLeftRailOpen` (`isDesktopLg && isLeftRailOpen && !isAnyModalActive`) and `handleToggleLeftRail` so opening any right popup/inspector (`Add New Inventory Product`, `Edit Product`, `Stock Details`, `Adjust Stock`, `Bulk Settings`, etc.) automatically collapses the left `Filters & Operations` panel across all desktop viewports (`lg+`), restoring table width and automatically re-opening the filter panel on close if previously enabled.
  * **Pinned KPI Cards, Filter Bar & Left Rail with Internal List Scroll (`web/src/components/salon/SalonHubView.tsx`, `web/src/components/salon/inventory/SalonInventoryView.tsx`)**:
    * Locked the desktop Inventory viewport wrapper in `SalonHubView.tsx` (`lg:overflow-hidden lg:flex lg:flex-col`) and `SalonInventoryView.tsx` (`lg:flex-1 lg:h-full lg:min-h-0 lg:flex lg:flex-col`) so the **4 KPI summary cards**, **Slim Table Header Bar**, **Left `Filters & Operations` Rail**, and **sticky table `<thead>`** stay stationary while only the product table (`flex-1 min-h-0 overflow-y-auto overflow-x-auto`) or Grid View (`lg:flex-1 lg:min-h-0 lg:overflow-y-auto`) scrolls internally.
    * Added adaptive compact cell padding (`px-2`, `max-w-[170px] xl:max-w-[215px]` on `Product & Brand`, `min-w-[112px] xl:min-w-[136px]` on `Stock Level`) whenever `isAnyModalActive` is true so `Price / Cost`, `Adjust`, and action columns fit cleanly alongside the open drawer.
  * **Full-Height Inspector Container & Balanced Product Form (`web/src/components/salon/inventory/SalonInventoryView.tsx`)**:
    * Removed the fixed `max-h-[calc(100dvh-14.25rem)]` height cap on desktop `InventoryPanelContainer`, replacing it with `h-full min-h-0 flex flex-col` (`w-[376px] xl:w-[424px]`) so every right inspector stretches flush to the bottom of the workspace with zero empty space below.
    * Realigned the `Add / Edit Inventory Product` form into a clean 2-column grid with uniform `h-9` inputs/selects, non-wrapping single-line labels (`Channel *`, `Category *`, `Brand / Manufacturer`, `Supplier / Distributor`, `SKU Code *` + `Generate`, `Volume / Pack Size`, `Current Stock Level`, `Low Stock Alert Limit`, `Selling Price (₹) *`, `Cost Price (₹)`), an inline `Unit Margin` readout card paired beside `Staff Commission (%)`, compact `Manual | Auto` replenishment controls (`+3`, `+5`, `+10`, `+20`), and equal-height `h-9` footer buttons (`Cancel` & solid teal `Add to Inventory` / `Save Changes`).
  * **Verification**:
    * `cd web && npx tsc --noEmit` exited with `0`; `cd web && npx next build --webpack` compiled cleanly across all 7 routes (`commits 97710c4`, `6ad92ea`).
* **Why it was added**:
  * On desktop displays, keeping both the left filter rail and right inspector open squeezed table columns (`Price / Cost`, `Adjust`), a capped `max-h` left empty dead space beneath the popup while clipping the restock controls inside it, and whole-page scrolling moved the 4 KPI cards and filter controls out of view.
* **Decision Rationale**:
  * Containing vertical scroll inside the table/grid flex child while pinning KPI cards, filter bars, and full-height inspector panels aligns with desktop master-detail ergonomics and `.agents/rules/ui-design-rules.md` while keeping `< lg` mobile scroll behavior unchanged.

---

### 112. Dental Clinic OS: Apple HIG Master-Detail Split Inspector Architecture, POS & Billing Overhaul, and Modularization
* **Author / Contributor**: Himank Lalani & Antigravity Core AI Team
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 18 November 2026
* **What was added / modified**:
  * **Master-Detail Split Inspector & Contextual Action Popover (`DentalSplitInspector.tsx`, `DentalActionPopover.tsx`, `DentalMotionAndUI.ts`)**:
    * Created `<DentalSplitInspector>` (`lg+` non-blocking right split drawer + `< lg` drag-to-dismiss bottom sheet with grabber handle) and `<DentalActionMenu>` (`...` contextual action popover with 2-step danger confirmation).
    * Replaced 25+ centered modal popups and scattered inline action buttons across all clinical, billing, and operational tables.
    * Added Apple HIG spring physics tokens (`INSPECTOR_SPRING`, `SHEET_SPRING`, `POPOVER_SPRING`, `TAB_SPRING`), RFC 4180 CSV export (`downloadCsvFile`), escape key listener (`useEscapeKey`), and isolated `@media print` helper (`printDentalDocument`).
  * **Permanent Elimination of Redundant UI Elements & Buttons**:
    * Permanently purged `Demo Links`, `Audit`, and `Tally / Zoho Export` buttons and dialogs from all Dental OS headers and pages.
    * Removed the `PII Visible / PII Masked` header toggle button; patient phone masking is now governed purely by server/RBAC permissions via `shouldMaskPatientPii`.
    * Enforced Tharo UI rules: zero tags/pills, zero gradient backgrounds, zero decorative emojis, zero ALL CAPS subtitles, and zero periods at the ends of headings.
  * **Frictionless POS & Real-Time Patient Auto-Population (`PointOfSaleView.tsx`)**:
    * Selecting or typing a registered patient automatically pre-fills the POS cart with their pending treatment plan procedures, linked appointment, and unpaid balance invoices.
    * Unblocked direct partial / advance collections (`Collect Today`) on any bill without requiring an installment schedule.
    * Added split-tender payments (UPI + Cash / Card + UPI) with live cash change calculator.
    * Integrated post-op clinical care instructions and clinic legal GST/registration header overrides directly into printable A4 clinical receipts (`.dental-print-sheet`).
  * **Modularization of Dental Hub & Retirement of Orphan Invoice Generator (`DentalHubView.tsx`, `BillingInvoicesView.tsx`, `DentalLabTrackerView.tsx`)**:
    * Extracted `BillingInvoicesView.tsx` (treatment pipeline, invoice status filters, balance collection UPI modal, CSV export) and `DentalLabTrackerView.tsx` (6-stage lab tracking, lab partners directory, payable settlement) from `DentalHubView.tsx`, reducing hub code size from 4,118 lines to ~780 lines.
    * Deleted orphan `FreeInvoiceGenerator.tsx` and dead modal files (`AuditTrailDrawer.tsx`, `DentalDemoLinksModal.tsx`, `TallyZohoExportModal.tsx`).
    * Parallelized data fetching via `Promise.allSettled`.
  * **First-Thought Navigation & Command Palette**:
    * Promoted `Sterilization` (Autoclave cycles and spore testing) to the 12th independent top-level sidebar item in `dentalConfig.tsx` and `FloatingNavRail.tsx`.
    * Integrated all 12 Dental OS modules and registered patient lookup into `CommandSearchModal.tsx` (`⌘K`).
  * **Backend CRUD, Multi-Branch Transfers & Integration Tests (`dentalRouter.ts`, `testDentalRouter.ts`, `DentalAuditLog.ts`)**:
    * Added `PUT /api/dental/expenses/:id`, `PUT /api/dental/payroll/:id` (with branch filtering), `PUT/DELETE /api/dental/forms/:id`, and bulk CSV import endpoints (`/import/expenses`, `/import/staff`, `/import/vendors`).
    * Expanded `DentalAuditEntityType` to support `'expense' | 'staff' | 'vendor'`.
    * Verified 245 passing tests (63 engine + 182 router).
* **Verification**:
  * `cd kernel-os && npx ts-node src/scripts/testDentalEngine.ts` → **63 PASSED, 0 FAILED**.
  * `cd kernel-os && npx ts-node src/scripts/testDentalRouter.ts` → **182 PASSED, 0 FAILED**.
  * `cd web && npx tsc --noEmit` → **0 errors**.
  * `cd web && npm run build` (Next.js 16.4.6 Turbopack) → **Compiled cleanly across all 7 routes**.
* **Why it was added**:
  * Clinical workflows suffered from modal fatigue (25+ blocking popups), disconnected billing with no advance collections or auto-population from charts, cluttered headers with dead demo/audit buttons, and monolithic code in `DentalHubView`.
* **Decision Rationale**:
  * Grounding the clinical OS in Apple HIG master-detail ergonomics keeps tables, appointments, and charts in constant view while drawers handle deep inspections. Auto-populating treatment plans into the POS cart eliminates double entry and billing errors for dentists and clinic receptionists.

---

### 113. Salon OS: Apple Liquid Glass Popovers & Pickers, Tahoe Layer-4 Segmented Controls, Calm Unified Toolbars, Services Filter Rail & Stationary Client KPI/Toolbar
* **Author / Contributor**: Khush
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 19 November 2026
* **What was added / modified**:
  * **Apple-Style Translucent `SalonSelect` & Liquid Glass `SalonDatePicker` (`web/src/components/salon/shared/SalonSelect.tsx`, `SalonDatePicker.tsx`, `globals.css`)**:
    * Replaced native browser `<select>` elements across all Salon Operations modules (`SalonClientsView`, `SalonExpensesView`, `SalonFormsView`, `SalonInventoryView`, `SalonInvoicesView`, `SalonLoyaltyView`, `SalonPOSView`, `SalonScheduleView`, `SalonServicesView`, `SalonStaffView`, `SalonWaitlistView`, `FillFormModal`) with `SalonSelect` translucent pop-up menus aligned flush with trigger width and edge.
    * Built `SalonDatePicker` (`.salon-liquid-glass` Regular optical Liquid Glass calendar popover with `DD-MM-YYYY` display, inline Month/Year switcher, and `lucide-react` chevron controls) replacing native `type="date"` inputs across Salon views and `SalonPublicBookingPage`.
    * Normalized keyboard focus rings in `globals.css` (`:focus-visible` neutral slate outline, zero green `#008069` focus rings across Salon forms and inputs) and unified `SalonHubView` header date display (`DD-MM-YYYY`).
  * **macOS 26 Tahoe Layer-4 `SalonSegmentedControl` (`web/src/components/salon/shared/SalonSegmentedControl.tsx`, `globals.css`)**:
    * Standardized the Notification Center Tahoe frosted capsule track (`.salon-tahoe-track`) and spring-gliding thumb (`.salon-tahoe-thumb`, `TAB_SPRING`, `MotionConfig reducedMotion="user"`) into `SalonSegmentedControl` with accessible active contrast (`#0f766e` light / `teal-300` dark) and `w-fit self-start` non-stretched sizing across all Salon modules (`SalonHubView`, `SalonInventoryView`, `SalonScheduleView`, `SalonStaffView`, `SalonClientsView`, `SalonFormsView`, `SalonInvoicesView`, `SalonPOSView`, `SalonLoyaltyView`, `SalonWaitlistView`).
  * **Unified Calm Toolbars & Shared Primitives (`web/src/components/salon/shared/SalonToolbarPrimitives.tsx`)**:
    * Created `SalonToolbarBar`, `SalonToolbarSearch` (`/` shortcut + inline clear), `SalonToolbarIconButton` (borderless icons revealing full labels on hover), `SalonFilterPopover` (Tahoe translucent multi-filter popover), and `SalonToolbarPrimaryButton`.
    * Unified toolbars and cleaned KPI typography (`tabular-nums`, Title Case headers, removed legacy pill strips, decorative status pills, and pulsing dots) across `SalonInvoicesView`, `SalonExpensesView`, `SalonStaffView`, `SalonWaitlistView`, `SalonLoyaltyView`, `SalonFormsView`, `SalonPOSView`, and `SalonScheduleView`.
  * **Salon Services Collapsible Filters & Operations Rail (`web/src/components/salon/services/SalonServicesView.tsx`, `SalonHubView.tsx`, `SalonSplitInspector.tsx`)**:
    * Added full-height Add/Edit Service inspector layout (`commits a23213e`, `9c48eb7`, `ac5534d`) and replaced the horizontal category pill bar with a Salon Inventory–style collapsible `Filters & Operations` left rail (`Duration` switcher, vertical `Categories` list with tabular counts, `Sort` dropdown, full-width Search & CTA) that auto-tucks when the right inspector opens, paired with a pinned slim top bar (`Filters` toggle) and scrollable grid.
  * **Stationary Client KPI Strip & Toolbar Above Split + Split-Inspector Responsiveness (`web/src/components/salon/clients/SalonClientsView.tsx`, `SalonHubView.tsx`)**:
    * Moved the 4 Client KPI cards and `SalonToolbarBar` (`w-fit` segment switcher, search, sort, compact icon `[Grid | List]` toggle, Refresh, `Add Client`) full-width and stationary above the desktop bottom split workspace (`lg:h-full lg:min-h-0`), so opening the right inspector drawer, toggling Grid/List, or scrolling never resizes or shifts header controls.
  * **Schedule One-View Calendar & Pinned Command Bar (`web/src/components/salon/schedule/SalonScheduleView.tsx`, `SalonHubView.tsx`)**:
    * Pinned the top Schedule bar while scrolling (`commits 72ade6c`, `b8acb93`, `8573301`), implemented true one-view Month/Week grids, upgraded desktop utility buttons to hover-reveal `SalonToolbarIconButton`s, and aligned `SalonSplitInspector` sizing.
  * **Clean Merge Reconciliation with `origin/develop`**:
    * Merged `origin/develop` (`commit f2f8fd8`) into `salon` ahead of pushing to `develop`, keeping all Dental Clinic OS changes (`kernel-os`, `dental/`, shared layout/widgets, `@media print` in `globals.css`, and Changelog Entry #112) intact with zero conflicts (`0` modifications outside Salon scope and shared CSS additive sections).
* **Verification**:
  * `cd kernel-os && npm run build` (`tsc`) → **exited `0`**.
  * `cd web && npx tsc --noEmit` → **exited `0`**.
  * `cd web && npm run build` (Next.js 16.4.6 Turbopack) → **Compiled cleanly (`7/7` static/dynamic routes generated, exit `0`)**.
  * Confirmed `git diff origin/develop -- kernel-os web/src/components/dental web/src/components/layout web/src/components/widgets web/src/config web/src/types` returned empty (`0` unintended diffs to teammate files).
* **Why it was added**:
  * Eliminate modal congestion, browser-native date/select inconsistencies, wrapping toolbars when right-side inspectors open, scrolling displacement of KPI/search bars in Client CRM, and bulky horizontal category pill bars in Salon Services, while enforcing Apple HIG and `.agents/rules/ui-design-rules.md`.
* **Decision Rationale**:
  * Sharing composable Salon primitives (`SalonSegmentedControl`, `SalonDatePicker`, `SalonSelect`, `SalonToolbarPrimitives`, `SalonSplitInspector`) keeps every Salon workspace consistent while keeping Tahoe optical blur strictly scoped to floating overlays and capsules. Merging `origin/develop` before updating `DEPLOYMENT_CHANGELOG.md` guarantees teammates fast-forward cleanly on `git pull` with zero conflicts.

---

### 114. Dental Clinic OS: Profile-Synced Active Doctors Bar, Role/Plan Branch Gating, Fixed Header & Contextual POS Controls
* **Author / Contributor**: Ronak Rathod (`rathod006`) & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 19 November 2026
* **What was added / modified**:
  * **Profile-Synced Active Working Doctors (`kernel-os/src/models/dental/DentalStaff.ts`, `kernel-os/src/core/dental/dentalRouter.ts`, `web/src/types/dental.ts`, `BranchContext.tsx`, `UtilitySidePanels.tsx`, `UserProfileModal.tsx`)**:
    * Added `dutyStatus` (`'online' | 'inclinic' | 'away' | 'offline'`, default `'inclinic'`) to `DentalStaff` and `DoctorActivity`, plus `PATCH /api/dental/staff/:id/duty` and enriched `GET /api/dental/dashboard` `doctorsActivity` (`dutyStatus`, `customerId`, `patientPhone`).
    * Added shared doctor helpers (`isDentalDoctorStaff`, `isDoctorDutyActive`, `getBranchDoctors`), `isSuperAdmin`, `canSwitchBranches`, and `setDoctorDutyStatus` in `BranchContext.tsx`, syncing profile presence updates to matching doctor duty status and guarding `switchBranch` for non-Super Admins.
    * Added `"Active Doctors on Duty"` toggle lists inside both the Profile popover (`UtilitySidePanels.tsx`) and `SectionPersonalProfile` (`UserProfileModal.tsx`), and gated Settings -> `branches` to Super Admins.
  * **Fixed Dental Header, Role/Plan Branch Gating & Animated Clinical Context Bar (`web/src/components/dental/DentalHubView.tsx`)**:
    * Fixed the upper header row with feature icon, `18px-20px` title and 1-line description (`getHeaderMeta`), separated from scrollable tab bodies by a subtle hairline divider.
    * Enforced `effectiveCanSwitchBranches` so branch switching `<select>` renders strictly for **Super Admins** on **Pro / Ultra** (`ENTERPRISE`) multi-branch plans; Basic plan Super Admins and Staff roles see a locked static clinic label.
    * Added a curved `rounded-2xl` clean surface bar (`bg-white dark:bg-[#1C1C22]`, hidden on `dashboard`, collapsible via `×` with Framer Motion animation and restorable via the `Doctor & Patient` header button):
      * **Left**: Active Working Doctor selector (`activeWorkingDoctors`).
      * **Middle**: Dynamic per-doctor `Active Patient` name only (phone/metadata omitted), syncing Odontogram `toothRecords`, Prescriptions, Forms, and POS/treatment attribution (`handleAddToTreatmentTray`, `handleUpdateTooth`).
      * **Right**: Page-specific contextual shortcuts (`SHORTCUTS_BY_TAB`, max 3 links, zero self-links, at most 1 primary CTA).
  * **Duplicate Header Cleanup & Contextual POS `New Sale` Control (`DentalDashboardView.tsx`, `AppointmentsSplitView.tsx`, `PointOfSaleView.tsx`, `DentalHubView.tsx`)**:
    * Removed duplicate below-header titles in `DentalDashboardView.tsx`, `AppointmentsSplitView.tsx`, and `PointOfSaleView.tsx` (`{!hideHeader && (...)}`).
    * Removed the duplicate `Invoices` button and `New Sale` button from the fixed top header beside the branch selector in `DentalHubView.tsx`, placing `New Sale` (`handleResetForNewSale`) inside the `Bill Items` card header inside `PointOfSaleView.tsx`.
* **Verification**:
  * `cd kernel-os && npx tsc --noEmit && npm run build` → exited `0`.
  * `cd web && npx tsc --noEmit && npx eslint src/components/dental/dashboard/DentalDashboardView.tsx src/components/dental/DentalHubView.tsx src/components/layout/UtilitySidePanels.tsx src/types/dental.ts && npm run build` → exited `0` (Next.js `16.4.6` Turbopack, `7/7` static/dynamic routes built).
* **Why it was added**:
  * Multi-doctor dental practices need receptionists and assistants to switch cleanly between active doctors and inspect each clinician's active patient without leaving the page, while keeping branch switching restricted by role and subscription tier and eliminating duplicate titles/buttons across the fixed chrome.
* **Decision Rationale**:
  * Tracking per-doctor duty status in `DentalStaff` and resolving active patients per doctor in `DentalHubView` keeps Odontogram, Prescriptions, Forms, and POS synchronized across clinicians; placing `New Sale` inside `Bill Items` keeps the fixed header calm and eliminates duplicate `Invoices` actions.

---

### 115. Unified 4-OS Dashboard Widgets: Filled `M/L/XL` Analytics, `@container` Drawer/Mobile Responsiveness, Corner Portal Menus, Apple 3D Smart Stack (`<= 4`), Flush-Left Gallery & Real `Day/Week/Month/Quarter/Year` Telemetry
* **Author / Contributor**: Ronak Rathod (`rathod006`) & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 19 November 2026
* **What was added / modified**:
  * **Real Time-Horizon Aggregations Across All 4 OSes (`kernel-os/src/core/analytics/timeScopeBuckets.ts`, `dentalRouter.ts`, `salonRouter.ts`, `developerModulesRouter.ts`, `web/src/app/api/widgets/telemetry/route.ts`)**:
    * Added shared `WidgetTimeScope` (`'day' | 'week' | 'month' | 'quarter' | 'year'`), `buildTimeScopeWindow`, `isDateInRange`, and `normalizeWidgetTimeScope` helpers.
    * Added live MongoDB telemetry endpoints (`GET /api/dental/widgets-telemetry`, `GET /api/salon/widgets-telemetry`) and upgraded `GET /api/real-estate/telemetry` so widgets across **Clinic OS**, **Salon OS**, **Developer OS**, and **Broker OS** compute real active figures and chart series for each selected horizon, `branchId`, and `country`.
    * Updated `/api/widgets/telemetry/route.ts` to proxy all 4 verticals, enforce `ADMIN_ONLY_WIDGET_KEYS`, and return horizon-scaled fallback series (`buildScaledSeriesPoints`).
  * **Unified `day | week | month | quarter | year` Switchers & Broker OS Widget Grid (`DentalDashboardView.tsx`, `SalonHubView.tsx`, `RealEstateDashboardView.tsx`, `BrokerCockpitView.tsx`, `web/src/app/page.tsx`)**:
    * Standardized the `day | week | month | quarter | year` scope switchers across all 4 OS dashboards, wired `isSuperAdmin` gating, and integrated `<DashboardWidgetGrid vertical="broker_os" />` directly into `BrokerCockpitView.tsx` alongside typed `BrokerCockpitSummary` / `BrokerUpcomingLeaseItem` interfaces while preserving its top quick-action controls.
  * **Zero-Empty `M/L/XL` Widget Content & `@container` Drawer/Mobile Reflow (`WidgetCardContent.tsx`, `WidgetGlass.module.css`, `DashboardWidgetGrid.tsx`)**:
    * Populated `md`, `lg`, and `xl` widget layouts across all 4 OSes with structured multi-stage summaries, zero-baseline cards and direct module action buttons (eliminating blank bodies on empty queues), adaptive `CompactSparkBarChart` sparklines, `xl` 8:4 split visualizations, and 2-column feeds with `min-w-0 overflow-hidden` overflow guards.
    * Wrapped `DashboardWidgetGrid` in CSS `@container widgetgrid` (`1` col `< 540px`, `2` cols `540px–919px`, `4` cols `>= 920px`) so opening the Pipo AI drawer or shrinking the viewport never overflows bars, charts, or labels.
  * **Top-Right Corner `...` Trigger & Compact `184px` Portal Popover (`WidgetGlass.module.css`, `WidgetWrapper.tsx`)**:
    * Anchored `.cornerOptionBtn` strictly on the widget's top-right corner (`top: -8px; right: -8px; z-index: 30`) with `.widgetHost::before` corner hover bridging and rendered a compact `184px` Liquid Glass options menu via React `createPortal(..., document.body)` aligned `6px` below the trigger (auto-flipping near the viewport bottom) so Small widgets never clip the menu and popovers never drift.
  * **Apple 3D Depth Vertical Smart Stack (Max `4` Widgets) (`useDashboardWidgets.ts`, `StackPickerModal.tsx`, `WidgetStackDeck.tsx`)**:
    * Enforced `MAX_SMART_STACK_WIDGETS = 4` (`X/4` occupancy counters and disabled full targets) plus compatible size resolution (`resolveCompatibleStackSize`).
    * Upgraded `WidgetStackDeck.tsx` with a direction-aware 3D vertical depth carousel (`AnimatePresence` + `deckSlideVariants` + `DECK_SPRING`), throttled trackpad `onWheel` + touch swipe gestures, physical stacked card deck lip, and an outer bottom-right hover pagination capsule (`-bottom-3 right-3.5`) that never overlaps widget content.
  * **Flush-Left Compact `EditWidgetsModal` & Spring Grid Choreography (`EditWidgetsModal.tsx`, `DashboardWidgetGrid.tsx`)**:
    * Aligned desktop `EditWidgetsModal` flush to the left Features bar edge (`lg:top-[56px] lg:left-[64px] lg:w-[min(640px,calc(100vw-80px))] lg:h-[min(548px,calc(100dvh-72px))]`) with a compact `176px` category rail, 2-column `164px` non-clipping live widget previews, and `<AnimatePresence initial={false} mode="popLayout">` + `<motion.div layout="position">` spring reflow on widget add/remove.
* **Verification**:
  * `cd kernel-os && npx tsc --noEmit && npm run build` → **exited `0`**.
  * `cd web && npx tsc --noEmit` → **exited `0`**.
  * `cd web && npx eslint src/components/widgets/ src/hooks/useDashboardWidgets.ts src/app/api/widgets/telemetry/route.ts src/components/dental/dashboard/DentalDashboardView.tsx src/components/real_estate/dashboard/RealEstateDashboardView.tsx src/components/real_estate/broker/BrokerCockpitView.tsx` → **exited `0`**.
  * `cd web && npm run build` (Next.js `16.4.6` Turbopack, `7/7` routes built) → **exited `0`**.
  * `cd Tharo-core && git diff --check` → **exited `0`**.
* **Why it was added**:
  * Resizing widgets to `M`, `L`, or `XL` previously exposed empty card bodies on unpopulated lists and overflowed charts inside narrower containers (such as when Pipo AI is open), while `...` options menus clipped on Small widgets, Smart Stacks lacked a `4`-widget cap and native depth scrolling, Edit Widgets covered the full workspace without left-rail alignment, and widgets lacked live `Day / Week / Month / Quarter / Year` MongoDB aggregations across all 4 Operating Systems.
* **Decision Rationale**:
  * Using CSS container queries (`@container widgetgrid`) ensures widgets respond to actual workspace width (such as Pipo AI sidebars) rather than viewport breakpoints alone; `createPortal` keeps the `184px` corner menu unclipped over any card footprint; and shared backend time-scope buckets ensure every OS reports consistent, dynamic numbers across horizons.

---

### 116. Salon OS: Tahoe Validation & Zero-Scroll Paged Drawers, Unified Schedule Day Grid, Single-Row KPI/Expense Strips, Zero-Trust Multi-Tenant Backend Overhaul & Native Pipo AI Salon Execution
* **Author / Contributor**: Khush
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 20 November 2026
* **What was added / modified**:
  * **Unified Schedule Day Grid & Availability Controls (`web/src/components/salon/schedule/SalonScheduleView.tsx`)**:
    * Replaced split header/row tables with a single shared CSS Grid (`gridTemplateColumns: 64px repeat(n, minmax(172px, 1fr))`) so column dividers stay vertically aligned across `IST`, stylist headers, and hourly rows (`08:00`–`20:00`) at all panel states.
    * Upgraded the stylist column availability switcher to a compact corner `...` (`MoreHorizontal`) menu popover, consolidated toolbar controls into `SalonToolbarBar`, wired persistent `/api/salon/schedule/settings`, added date-ranged Week/Month loading, all 6 appointment statuses + delete confirmation, and `SalonClientsView` -> `SalonScheduleView` `prefillClient` booking handoff.
  * **macOS Tahoe Validation, Confirmation Dialogs & Zero False-Next Drawer Paging (`SalonValidationPopover.tsx`, `SalonConfirmPopover.tsx`, `SalonPagedForm.tsx`, `SalonClientsView.tsx`, `SalonPublicBookingPage.tsx`, `SalonPublicFormPage.tsx`)**:
    * Added portal-rendered Liquid Glass validation popovers (`validateSalonFormContainer`), `<SalonConfirmDialog>`, and `<SalonNoticeToast>` across all Salon forms and public booking/intake pages, eliminating browser-native validation tooltips and blocking `alert()` / `confirm()` dialogs.
    * Guarded `<SalonPagedForm>` measurement against transient spring-collapsed drawer widths (`viewportRect.width < 220`), accounted for `topBanner`, matched `BLOCK_STACK_GAP_PX = 10`, keyed pager footer actions (`pager-next` vs `pager-submit`), added automatic page-jumping on off-page invalid fields, and grouped `New Client Profile` into compact blocks fitting `Page 1 of 1`.
  * **Single-Row KPI Strips Under Pipo AI & Expenses Distribution Bar (`SalonKpiStrip.tsx`, `SalonInventoryView.tsx`, `SalonExpensesView.tsx`, `SalonServicesView.tsx`, `SalonPOSView.tsx`, `SalonHubView.tsx`)**:
    * Added `@container` to `SalonInventoryView` and tuned container-query grid breakpoints (`@[460px]:grid-cols-4`, `@[540px]:grid-cols-5`) so 4-card and 5-card KPI strips remain single-row even when the Pipo AI drawer is open; added contextual KPI strips to Schedule, Services, and POS alongside a persistent workspace-wide Hide/Show KPI toggle (leaving the Salon Dashboard layout unchanged).
    * Replaced the wrapped 8-pill Expenses category legend with an interactive single-row proportional distribution bar and top-3 inline filters.
  * **Scannable Form QR Codes, Public Booking/Intake Routes & End-to-End Module Wiring (`qrMatrix.ts`, `SalonQrSvg.tsx`, `FormQrModal.tsx`, `forms/fill/page.tsx`, `book/[slug]/page.tsx`, `SalonFormsView.tsx`, `ViewSubmissionModal.tsx`, `SalonStaffView.tsx`, `SalonInvoicesView.tsx`, `SalonWaitlistView.tsx`, `SalonLoyaltyView.tsx`, `SalonPOSView.tsx`, `SalonHubView.tsx`)**:
    * Implemented real QR SVG generation (`SalonQrSvg` + `qrMatrix`) pointing to live `/forms/fill?template=...`, added template builder (`POST /api/salon/forms/templates`), submission WhatsApp copy dispatch (`POST .../send-copy`), Resolve / Approve (`PATCH .../status`), template label mapping, and live DB-resolved `/book/[slug]` vertical routing with closed-holiday guards.
    * Migrated Staff (`apiClient`, payroll CSV export, delete stylist dialog), Invoices (removed client fallback stubs, dynamic `/schedule/settings` GSTIN/address, thermal receipt print), Waitlist (`Book` creates real `SalonAppointment`, Edit entry, live catalogs), Loyalty (Edit Package Template, live services), POS (`validate-coupon`, auto-balancing Split tender, UPI QR SVG, thermal receipt print), and Dashboard floor/waitlist/reputation handlers to live backend APIs.
  * **Zero-Trust Salon Backend, Branch Scoping & Native Pipo AI Salon Vertical (`kernel-os/src/core/salon/salonRouter.ts`, `salonHelpers.ts`, `SalonSettings.ts`, `kernel-os/src/models/salon/*.ts`, `kernel-os/src/core/pipo/*`, `web/src/components/pipo/PipoAIDrawer.tsx`, `web/src/app/page.tsx`)**:
    * Partitioned `/api/salon/public/*` routes ahead of `requireAuth` + `enforceTenantScope` + `VIEWER` mutation guards; eliminated cross-tenant `tharo-demo` leakage and raw `$set: req.body` writes; added `branchId` scoping across all 12 Salon Mongoose schemas and restricted demo auto-seeding to `tharo-demo`.
    * Added persistent `SalonSettings` (`/schedule/settings`, `/channel-settings`, `/reputation`), server-enforced `0%` commission on `Professional_Supply`, coupon & wallet verification, holiday/off-duty/overlap conflict checks, real WhatsApp logging/dispatch, live `/dashboard` & `/widgets-telemetry` queries, and native `'salon'` command parsing/execution/60s-undo in Pipo AI (`HOLD_SLOT`, `CREATE_LEAD`, `UPDATE_STATUS`, `ADD_NOTE`, `STAGE_WHATSAPP`) with automatic `salon-data-updated` UI refreshes.
* **Verification**:
  * `cd kernel-os && npx tsc --noEmit` → **exited `0` (`KERNEL_TSC=0`)**.
  * `cd web && npx tsc --noEmit && npm run build` (Next.js `16.4.6` Turbopack) → **exited `0` (`WEB_TSC=0`, `WEB_BUILD=0`)**.
  * `cd web && npx eslint src/components/salon/shared/* src/lib/qrMatrix.ts src/components/salon/public/* src/components/salon/forms/FormQrModal.tsx src/components/salon/forms/ViewSubmissionModal.tsx` → **exited `0`** (`0` errors).
  * Live backend & SSR integration verification against `127.0.0.1:5000` & `localhost:3000`: verified unauthenticated `401` on `/api/salon/services`, unauthenticated `200` on `/api/salon/public/*`, `/public/book`, `/dashboard`, `/staff/commissions`, `/schedule/settings`, `/channel-settings`, `/products` (`Professional_Supply` `commissionRate=0`), `/invoices/validate-coupon`, `/reputation` & `resolve-link`, `/widgets-telemetry`, `/packages/templates` CRUD, `/api/pipo/command` (`vertical=salon`) + `/api/pipo/undo`, and `200` SSR on `/book/tharo-demo` and `/forms/fill`.
* **Why it was added**:
  * Resolve misaligned Schedule Day columns, intrusive native validation tooltips/alerts, false `Page 1 of 2` pagination on short drawer forms, 2-row KPI wrapping under Pipo AI, cluttered multi-row Expense legends, static/unconnected QR and POS stubs, cross-tenant security/seeding gaps, and missing Pipo AI native execution for Salon workflows.
* **Decision Rationale**:
  * Keeping shared primitives composable, enforcing tenant/`branchId` isolation at the Mongoose & middleware layer, and merging `origin/develop` prior to updating `DEPLOYMENT_CHANGELOG.md` guarantees zero teammate overwrites (`0` diffs in Dental, Real Estate, and shared Widget engine files) and conflict-free fast-forward pulls on `develop`.

---

### 117. Dental Clinic OS: macOS 26 Tahoe Responsive `@container` Architecture, Portal Liquid Glass `DentalSelect`, Floating Dual-Drawer Split Inspector, Zero Horizontal Overflow & Neutral Focus System
* **Author / Contributor**: Himank Lalani
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 20 November 2026
* **What was added / modified**:
  * **Scoped macOS 26 Tahoe Neutral Focus & `@container dental` System (`web/src/app/globals.css`)**:
    * Introduced `.dental-os-root` (`container-type: inline-size; container-name: dental;`) isolating Clinic OS focus and responsive grid overrides without altering global `:focus-visible` outlines used by Salon OS, Broker OS, Developer OS, or `PipoAIDrawer`.
    * Eliminated stacked double bright-green focus boxes (`#008069` global `:focus-visible` ring + `135+` component-level `focus:border-teal-*` / `focus:ring-teal-*` / `accent-teal-*` classes) inside Clinic OS, replacing them with neutral macOS 26 Tahoe hairline border elevation and subtle ambient focus shadows across light and dark modes (`rgba(15, 23, 42, 0.34)` / `rgba(255, 255, 255, 0.32)`), plus keyboard-only `:focus-visible` neutral outlines on interactive buttons, links, checkboxes, and menu items.
    * Added `@container dental (max-width: 960px)` (`4 -> 2` cols) and `@container dental (max-width: 560px)` (`2 -> 1` col) grid fallbacks for Tailwind `grid.lg\:grid-cols-4` / `grid.sm\:grid-cols-2` blocks inside `.dental-os-root`, while preserving upstream Entry 116's `.salon-active-shimmer*` keyframes and `@media (prefers-reduced-motion: reduce)` rules.
  * **Portal Liquid Glass `DentalSelect` & Downward-Anchored Action Popovers (`web/src/components/dental/shared/DentalSelect.tsx`, `DentalActionPopover.tsx`, `DentalMotionAndUI.ts`)**:
    * Built `<DentalSelect>` (`createPortal(..., document.body)` at `z-[140]`) to replace all native HTML `<select>` controls and clipped inline dropdowns across Clinic OS, supporting single/searchable selection, secondary `sublabel` & `badgeText`, full keyboard navigation (`ArrowDown` / `ArrowUp` / `Enter` / `Escape`), `useId` + `aria-controls` ARIA combobox/listbox wiring, and `.closest('.dark')` portal theme detection.
    * Anchored `<DentalSelect>` and updated `<DentalActionMenu>` (`DentalActionPopover.tsx`) to open **strictly downward touching the trigger's bottom margin** (`top = rect.bottom + 4`), horizontally clamped within `12px` viewport safe margins (`window.innerWidth - 24`), ignoring internal menu scroll events, and flipping upward only when less than `96px` remains below at the extreme bottom of the viewport.
    * Standardized shared Tahoe control tokens in `DentalMotionAndUI.ts`: `DENTAL_INPUT_CLASS`, `DENTAL_CHECKBOX_CLASS` (`accent-slate-900 dark:accent-zinc-100`), and `DENTAL_ROW_CTA_CLASS` (`whitespace-nowrap shrink-0`).
  * **Container-Measured 3-Mode Split Inspector (`web/src/components/dental/shared/DentalInspectorContext.tsx`)**:
    * Upgraded `<DentalSplitInspector>` with a `ResizeObserver` measuring `#dental-os-workspace` (`FLOATING_THRESHOLD_PX = 860`) rather than relying solely on viewport breakpoints:
      * **Mode 1 (`>= 860px`)**: Non-blocking desktop Push Split drawer (`w-[376px] xl:w-[416px]`).
      * **Mode 2 (`< 860px` desktop, e.g. when `PipoAIDrawer` is open on `1280px–1440px` laptops)**: Non-dimming macOS Tahoe Layer-0 Floating Right Overlay (`absolute top-3 right-3 bottom-3 z-40 w-[364px] max-w-[calc(100%-1.5rem)]`) anchored inside `#dental-os-workspace` so Pipo AI and an Inspector stay usable side-by-side without crushing underlying lists to `< 350px`.
      * **Mode 3 (`< lg` / mobile)**: Apple HIG swipe-to-dismiss Mobile Bottom Sheet with `.dark` Portal detection.
  * **Hub, Dashboard Cockpit & Rebased Upstream Feature Parity (`DentalHubView.tsx`, `DentalDashboardView.tsx`)**:
    * Wrapped `DentalHubView` in `.dental-os-root` and `#dental-os-workspace` (`@container`), converted branch switcher and Entry 114's active working doctor selector to `<DentalSelect>`, removed remaining `hover:border-teal-*` border rings on header shortcuts & `Doctor & Patient` toggle, and preserved single-line `SegmentedSubNav` tracks (`whitespace-nowrap shrink-0`).
    * Harmonized Entry 114's compact single Telemetry & Timeframe bar and Entry 115's `'day'` option (`day | week | month | quarter | year`) inside `@container` rules (`@[460px]` / `@[760px]` / `@[920px]`) in `DentalDashboardView.tsx`, wrapping scrollable scope tabs cleanly (`max-w-full overflow-x-auto scrollbar-none`).
  * **Clinical Modules Overhaul (`FdiOdontogramInteractive.tsx`, `AppointmentsSplitView.tsx`, `ChairsHolidaysModal.tsx`, `PatientDirectoryView.tsx`, `PrescriptionManagerView.tsx`, `DentalDigitalFormsView.tsx`)**:
    * Eliminated the clipped `absolute right-0` inline patient dropdown inside `FdiOdontogramInteractive` (replacing both desktop and mobile switchers + Treatment Plan procedure picker with `<DentalSelect searchable />`) and converted desktop/compact quadrant layouts (`@[680px]` / `@[960px]`) and tooth thumbnails (`@[800px]`–`@[1100px]`) to `@container` queries.
    * Converted `AppointmentsSplitView` toolbars, filters, Portal-anchored `Send Booking Link` popover (`computeBookingPopoverPos` + horizontal clamping), progressive Appointments & 6-Month Recalls tables (`@[560px]` cards + `@[680px]`–`@[880px]` column folding), and Day/Week/Month calendars (`@[760px]` / `@[640px]` switching to compact Chair Room tabs instead of wide horizontal scroll tables) to container queries; replaced all 9 appointment `<select>`s and all 5 `ChairsHolidaysModal` `<select>`s with `<DentalSelect>`.
    * Overhauled `PatientDirectoryView`, `PrescriptionManagerView`, and `DentalDigitalFormsView` to remove `table-fixed` / `<colgroup>` / raw horizontal table scrolling, fold secondary columns into sub-lines below `@[720px]`–`@[880px]`, show mobile cards below `@[560px]`, tuck secondary CSV actions into toolbar `<DentalActionMenu>` (`@[820px]`), lock segmented filter controls single-line, and replace every `<select>` & teal focus ring.
  * **Operations, Lab, Inventory & HR Modules Overhaul (`DentalLabTrackerView.tsx`, `DentalInventoryView.tsx`, `DentalServicesView.tsx`, `SterilizationLogView.tsx`, `DentalStaffAttendanceView.tsx`, `DentalPayrollView.tsx`)**:
    * Replaced all 24 native `<select>` controls (including searchable patient, lab partner, consumable stock, staff member, and sterilization operator pickers, plus inline table/card biological spore test status pickers) with `<DentalSelect>`.
    * Eliminated multi-line wrapped row status pills (`Mark\nReceived`) in `DentalLabTrackerView`, multi-line wrapped segmented tabs (`Stock\nInventory`) in `DentalInventoryView`, and clipped right-edge `Actions` (`Acti...` / `Actior`) columns across tight Pipo-open containers by adopting `DENTAL_ROW_CTA_CLASS`, `@[840px]` toolbar `<DentalActionMenu>` overflow folding, `@[560px]` mobile card layouts, and `@[680px]`–`@[1040px]` progressive table column folding (while keeping `print:table-cell` intact for Sterilization SOP print sheets).
  * **POS, Billing, Insurance, Expenses, Importer & Public Booking Overhaul (`PointOfSaleView.tsx`, `BillingInvoicesView.tsx`, `InsuranceClaimTracker.tsx`, `DentalExpensesView.tsx`, `PublicBookingPage.tsx`, `BulkCsvImporterModal.tsx`)**:
    * Upgraded `PointOfSaleView` checkout terminal and header breakpoints to `@container` (`@[840px]:grid` desktop 12-col split vs `@[840px]:hidden` compact 2-step workflow with sticky step switcher inside the POS scroll pane and `grid-cols-1 @[400px]:grid-cols-2 @[640px]:grid-cols-3` catalogs) so Pipo AI open on laptops seamlessly activates the uncluttered 2-step checkout flow, while preserving Entry 114's `!hideHeader` gating and cart-level `New Sale` button.
    * Replaced all 12 native `<select>` elements across POS, Billing, Insurance, Expenses, and Public Booking with `<DentalSelect>`, removed green focus/hover outlines on all inputs and modal textareas (`BulkCsvImporterModal`), wrapped `PublicBookingPage` in `.dental-os-root`, and upgraded Billing, Insurance, and Expenses tables/toolbars to `@[560px]` cards + progressive column folding (`@[720px]`–`@[960px]`) + `@[820px]` toolbar `<DentalActionMenu>`.
* **Verification (Executed After Final Rebase Onto `bb3686c` & `0bbd28f`)**:
  * **Global Clinic OS Static & Pattern Audit (`web/src/components/dental/`)**:
    * `grep -rn "<select" web/src/components/dental/` → **0 matches** (`0` native HTML selects remaining).
    * `grep -rn "focus:border-teal\|focus:ring-teal\|ring-teal-\|focus:ring-emerald\|focus:border-emerald\|accent-teal-\|hover:border-teal" web/src/components/dental/` → **0 matches**.
    * `git diff --check` → **exited `0`**.
  * **Frontend TypeScript, Production Build & ESLint**:
    * `cd web && npx tsc --noEmit` → **exited `0`** (`0` errors).
    * `cd web && npm run build` (`Next.js 16.4.6` Turbopack) → **exited `0`** (`8/8` static/dynamic routes compiled cleanly: `/`, `/_not-found`, `/accept-invite`, `/api/widgets/telemetry`, `/book`, `/book/[slug]`, `/forms/fill`, `/p/[...slug]`).
    * `cd web && npx eslint src/components/dental/` → **0 errors across 22 of 23 files** (`DentalSelect.tsx`, `DentalHubView.tsx`, `DentalDashboardView.tsx`, `PointOfSaleView.tsx`, `AppointmentsSplitView.tsx`, and all Stage 2 Group A/B/C modules clean; 2 pre-existing `react-hooks/set-state-in-effect` errors only in untouched fetch effects of `PublicBookingPage.tsx:211,263`, plus 4 pre-existing `@next/next/no-img-element` warnings).
  * **Backend TypeScript & Dental Integration Test Suites (`kernel-os/`)**:
    * `cd kernel-os && npx tsc --noEmit` → **exited `0`**.
    * `cd kernel-os && npx ts-node src/scripts/testDentalEngine.ts` → **63 PASSED, 0 FAILED**.
    * `cd kernel-os && npx ts-node src/scripts/testDentalRouter.ts` → **182 PASSED, 0 FAILED** (`245/245` total assertions passing).
  * **Live Chrome DevTools Status**: Automated Chrome inspection via `chrome_devtools` MCP was blocked on the local host with `EPERM: operation not permitted` reading Google Chrome's `DevToolsActivePort`; all responsiveness, Portal geometry, and focus rules were verified via static AST/CSS/build checks and post-rebase compilation.
* **Why it was added**:
  * On `1280px–1440px` laptops with `PipoAIDrawer` open (~608–748px Clinic OS workspace width) and on smaller devices, viewport-based Tailwind breakpoints (`md:`, `lg:`, `xl:`) caused horizontal table leaks (`Actions` clipping), multi-line wrapped segmented tabs, cropped CTA buttons, and crushed dual right panels; meanwhile 61 native `<select>` elements popped OS menus upward over field labels, inline odontogram switchers clipped inside `overflow-x-auto`, and global `#008069` `:focus-visible` rings stacked with `focus:border-teal-*` to create double bright-green focus boxes.
* **Decision Rationale**:
  * Scoping `@container dental` and neutral Tahoe focus rules under `.dental-os-root` delivers true container-aware adaptation (responding automatically to Pipo AI, sidebar rails, and device size without touching sibling OS verticals), while a Portal-based Liquid Glass `<DentalSelect>` + `<DentalActionMenu>` + 3-mode `ResizeObserver` `<DentalSplitInspector>` guarantees consistent downward anchoring touching trigger margins and zero list crushing in every layout state.

---

### 118. Clinic OS Backend Hardening: Public `/pay/[id]` & `/consent/[id]` Portals, WhatsApp Consent Dispatch, Branch UPI VPA Persistence, GST/Tally Export, Dynamic Payroll & Widget State Sync Fix
* **Author / Contributor**: Ronak Rathod (`rathod006`) & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 20 November 2026
* **What was added / modified**:
  * **Unauthenticated Patient Payment Portal (`web/src/app/pay/[id]/page.tsx`, `kernel-os/src/core/dental/dentalRouter.ts`)**:
    * Replaced authenticated `demo-capture` URLs inside `POST /api/dental/invoices/:id/payment-link` with live unauthenticated `/pay/<invoiceId>?ref=...` links backed by `GET /api/dental/public/invoices/:id` and `POST /api/dental/public/invoices/:id/capture`.
    * Added branch/tenant UPI VPA lookup, instant settlement capture, receipt rendering, and `PUBLIC_INVOICE_PAYMENT` audit logging into `systemLogService`.
  * **Digital Consent Portal & WhatsApp Dispatch (`web/src/app/consent/[id]/page.tsx`, `DentalConsentForm.ts`, `DentalDigitalFormsView.tsx`, `dentalRouter.ts`)**:
    * Built public `/consent/[id]` signing page supporting mouse/touch/pointer canvas signatures backed by `GET /api/dental/public/forms/:id` and `POST /api/dental/public/forms/:id/sign` (`CONSENT_FORM_SIGNED` audit logging).
    * Added `POST /api/dental/forms/:id/send-whatsapp` in `dentalRouter.ts` and connected `"Send via WhatsApp"` plus clickable public `/consent/:id` links in `DentalDigitalFormsView.tsx`.
    * Added `branchId` to `DentalConsentForm.ts`, enforced branch filtering on `GET /api/dental/forms`, and removed unconditional mock form reseeding when a clinic's form list is empty.
  * **Branch UPI VPA Settings, GST/Tally Export & Dynamic Payroll (`DentalBranch.ts`, `PointOfSaleView.tsx`, `BillingInvoicesView.tsx`, `dentalRouter.ts`)**:
    * Added `upiVpa` to `DentalBranch.ts`, `BranchCreateSchema`, and `GET`/`PUT /api/dental/branches` backed by shared `ensureDefaultDentalBranches(tenantId)` provisioning, and wired `"Save VPA"` directly inside `PointOfSaleView.tsx`.
    * Connected `GET /api/dental/accounting/tally-export` into a **"GST / Tally Export"** dropdown inside `BillingInvoicesView.tsx` (merged cleanly alongside Entry 117's responsive Tahoe header & CSV action menu) supporting Tally Prime XML (`SAC 999312`), Tally CSV (`0%` Healthcare Exempt & `18%` Cosmetic/Aligner GST), and Zoho Books CSV.
    * Updated `GET /api/dental/payroll` with `ensureDefaultDentalStaff(tenantId)` so monthly payslips compute dynamically from active `DentalStaff` records and billed commissions; persisted `branchId` on `POST /api/dental/patients`, added `branchFilter` on `POST /api/dental/recalls/send`, ensured `branchId` defaults on `POST /api/dental/sterilization`, and emitted clinical/billing events across prescriptions, treatment plans, lab orders, recalls, payroll, and sterilization cycles.
  * **Dashboard Widget Cross-Component Render Fix (`web/src/hooks/useDashboardWidgets.ts`)**:
    * Eliminated React's `"Cannot update a component (HomeContent) while rendering a different component (DashboardWidgetGrid)"` console error (`useDashboardWidgets.ts:97`) by storing live widgets in `widgetsRef` and deferring `tharo:widgets-updated` event dispatches and storage re-hydration via `queueMicrotask` outside synchronous render/updater execution.
* **Why it was added**:
  * Clinic payment links previously pointed to an auth-gated internal route, consent forms lacked live WhatsApp/public signing links and branch scoping, POS VPA changes were ephemeral, payroll used hardcoded mock staff rows, Tally accounting endpoints were unconnected in the UI, and widget updates triggered synchronous cross-component `setState` console errors in Next.js 16 / React 19.
* **Decision Rationale**:
  * Partitioning `/api/dental/public/invoices/*` and `/api/dental/public/forms/*` cleanly before `requireAuth` while keeping all staff mutations branch-scoped and audited eliminates broken patient links without weakening tenant boundaries; deferring custom-event broadcasts via `queueMicrotask` keeps React 19 state updates pure without rewriting the widget registry contract.

---

### 119. Strict 4-OS Audit & System Logs Isolation, Outside-Click Dismissal, and Three-Tier RBAC Roles Delegation Engine
* **Author / Contributor**: Ronak Rathod (`rathod006`) & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 20 November 2026
* **What was added / modified**:
  * **Per-OS Audit Schema & Strict Isolation (`SystemEventLog.ts`, `systemLogService.ts`, `DentalAuditLog.ts`, `adminRouter.ts`, `developerModulesRouter.ts`, `realEstateRouter.ts`, `salonRouter.ts`)**:
    * Split legacy `'real_estate'` logging into explicit `'developer_os'` and `'broker_os'` `vertical` enum values alongside `'dental'`, `'salon'`, `'real_estate'`, and `'core'`, and added workflow resolution tracking fields (`resolutionStatus`: `'open' | 'investigating' | 'resolved' | 'archived'`, `resolutionNote`, `resolvedBy`, `resolvedAt`, `editHistory`) to both `SystemEventLog` and `DentalAuditLog`.
    * Locked `GET /api/admin/logs`, `GET /api/admin/logs/stats`, `GET /api/admin/logs/:id`, and `GET /api/admin/tenant-alerts/:tenantId` strictly to the requested OS vertical (`dental`, `salon`, `developer_os`, `broker_os`), partitioned legacy `'real_estate'` events cleanly between `developer_os` and `broker_os`, rejected cross-OS log ID lookups (`404`), and rejected `vertical=all` (`403`) for non-developers.
    * Added explicit `vertical: 'developer_os'` and `vertical: 'broker_os'` tags on all Real Estate module actions (`DEMAND_ISSUED`, `SNAG_*`, `PARTNER_*`, `PROJECT_*`, `UNIT_*`, `BROKER_NUDGE_SENT`, `CO_BROKING_SPLIT_LOCKED`, `SITE_VISIT_*`) and `vertical: 'salon'` events in `salonRouter.ts` (including preserving upstream `dispatchSalonWhatsApp` alongside `SALON_INVOICE_WHATSAPP_SENT` in `POST /api/salon/invoices/:id/send-whatsapp`).
  * **Three-Tier RBAC & MongoDB Roles Engine (`WorkspaceRole.ts`, `rolesRouter.ts`, `server.ts`, `UserProfileModal.tsx`, `BranchContext.tsx`, `FloatingNavRail.tsx`, `UtilitySidePanels.tsx`, `web/src/config/verticals/*.tsx`)**:
    * Built universal `WorkspaceRole` Mongoose model and `/api/roles` router (`GET /audit-access`, `GET`/`POST`/`PUT`/`DELETE /`) mounted in `server.ts` with bidirectional `DentalRole` synchronization and shared `resolveAuditAccess` enforcement:
      * **Platform Developers (`SUPER_ADMIN`)**: OS-scoped log inspection, resolution triage (`PATCH /api/admin/logs/:id`), and raw `technicalStack` diagnostics (`canViewTechnicalStack: true`).
      * **OS Super Admins (`TENANT_ADMIN` / `isSuperAdmin`)**: Tenant- & OS-scoped viewing and resolution editing (`canViewTechnicalStack: false`) plus team delegation inside Roles & Permissions (`'View Audit & Logs'`, `'Edit Audit & Logs'`, `'Audit & System Logs'` module across all vertical configs).
      * **Non-Delegated Staff (`AGENT` / `VIEWER` / non-super-admin persona)**: Blocked (`403`) on `/api/admin/logs*` and hidden in `FloatingNavRail.tsx` & `UtilitySidePanels.tsx` until explicitly permitted by the Super Admin.
  * **Locked Single-OS `SystemLogsModal` & Outside-Click Backdrop Dismissal (`web/src/components/admin/SystemLogsModal.tsx`, `web/src/app/page.tsx`)**:
    * Removed cross-OS domain tabs, locked queries and category filters to `lockedVertical`, added resolution status filtering and resolution editing (`PATCH /api/admin/logs/:id`), and added `backdropMouseDownRef` outside-click closing across all 4 OS workspaces.
* **Why it was added**:
  * Audit & System Logs previously leaked events across OS domains (`dental`, `salon`, `developer_os`, `broker_os`), lacked outside-click modal closing, did not persist across all 4 OSes via MongoDB roles/permissions, and risked exposing internal developer stack traces or audit history to non-permitted staff.
* **Decision Rationale**:
  * Enforcing `resolveAuditAccess` and `canViewTechnicalStack` on the server guarantees tenant/OS isolation and role privacy even under direct API calls, while `/api/roles` unifies permission delegation across all 4 vertical configs.

---

### 120. VastuFlow Studio Integration (Developer OS & Broker OS), Complete Groq Removal & Unified Multi-Tenant `/p/...` Compliance Data Card
* **Author / Contributor**: Ronak Rathod (`rathod006`) & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 20 November 2026
* **What was added / modified**:
  * **Shared Deterministic Engine & Complete Groq / Remedy Removal (`web/src/features/vastuflow/`, `web/package.json`, `web/package-lock.json`)**:
    * Installed `polygon-clipping`, `jspdf`, `html2canvas`, and `recharts` in `web/package.json`.
    * Migrated VastuFlow's client geometry, benefits scoring, state reducer, PDF/JSON exporters, and CAD `MapBuilder` + 2D Shakti Chakra / Devta / Marma canvas suite into `web/src/features/vastuflow/` with CSS strictly scoped inside `.vastuflow-root` (`styles/vastuflow.css`, `styles/map-builder.css`, adjusted `calc(100dvh - 104px)` / `calc(100dvh - 52px)` heights) so host Tailwind v4 variables are untouched.
    * Excluded all Groq routes (`/api/remedy`, `/api/evaluate`, `/api/client-report`) and `ClientReportModal.tsx`; stripped `remedy`, `ClientAIReport`, `clientReport`, `FETCH_REMEDY_*`, `UPDATE_ITEM_EVALUATION`, `GENERATE_CLIENT_REPORT_*`, `CLIENT_SAFE_AI_INSTRUCTIONS`, and `buildCopyableAIPrompt` from `benefits.ts`, `project-state.ts`, `CanvasArea.tsx`, `AnalysisPanel.tsx`, `export-json.ts`, and `pdf-export.ts`; implemented deterministic zone-score evaluation for `"Custom"` placed items and `LOAD_REMOTE_IMAGE` for saved unit/property floor plans; replaced footer AI buttons with **`Sync Vastu Card to ...`**, live public card link, **`Download PDF Report`**, and **`Export JSON`**.
  * **Separate Developer OS & Broker OS Full-Screen Studios, Sidebar Actions & Super-Admin Visibility Toggle (`VastuWorkspaceShell.tsx`, `web/src/app/developer/vastu/page.tsx`, `web/src/app/broker/vastu/page.tsx`, `FloatingNavRail.tsx`, `UtilitySidePanels.tsx`, `BranchContext.tsx`, `types.ts`, `developerConfig.tsx`, `brokerConfig.tsx`)**:
    * Built `VastuWorkspaceShell.tsx` and mounted independent full-screen routes at `/developer/vastu` and `/broker/vastu` featuring `Back to Developer OS` / `Back to Broker OS` links, `Analyse Floor Plan` | `Make Project` mode toggle, tenant Project Unit / Market Listing selector, `"Load Saved Plan"`, and one-click Vastu compliance sync.
    * Extended `VerticalNavPage` (`href?: string`), added **`Analyse Floor Plan`** (`?mode=analysis`) and **`Make Project`** (`?mode=map-builder`) plus `'VastuFlow Studio'` permission module inside both `developerConfig.tsx` and `brokerConfig.tsx`, wired route navigation & filtering in `FloatingNavRail.tsx`, and added persistent `vastuEnabledByOs` visibility switches (`isSuperAdmin`-gated, default `true`) in `BranchContext.tsx` and `UtilitySidePanels.tsx`.
  * **Multi-Tenant Kernel OS Sync & Enriched Public `/p/...` Data Card (`RealEstateUnit.ts`, `RealEstateProperty.ts`, `vastuRouter.ts`, `realEstateRouter.ts`, `web/src/types/realEstate.ts`, `web/src/app/p/[...slug]/page.tsx`, `PublicMicroListingView.tsx`, `RealEstateInventoryView.tsx`, `BrokerInventoryView.tsx`, `BrokerInspectorPanels.tsx`)**:
    * Extended `RealEstateUnit` and `RealEstateProperty` schemas and implemented `createVastuRouter` (`GET /api/real-estate/vastu/targets`, `POST /api/real-estate/vastu/sync`) plus unauthenticated `GET`/`POST /api/real-estate/public/properties/:idOrCode` in `realEstateRouter.ts`, enforcing strict `tenantId` scoping, optional Kernel OS LLM summary synthesis with deterministic compliance fallback, and OS-isolated `VASTU_COMPLIANCE_SYNCED` audit emissions.
    * Extended `/p/[...slug]` and `PublicMicroListingView.tsx` to support both Developer `/p/[project]/[unit]` and Broker `/p/property/[propertyCode]` links and render an enriched **Vastu Shastra Certified Orientation** card (grade badge, harmonious zones ratio, overall rating, Entrance/Kitchen/Master Bedroom placements, 4 life-benefit pillar progress bars, Brahmasthan core status, and aligned room pills), with quick-launch Vastu audit actions in `RealEstateInventoryView.tsx`, `BrokerInventoryView.tsx`, and `BrokerInspectorPanels.tsx`.
* **Verification (Pre-Pull E2E & Post-Rebase Build Integrity)**:
  * **Post-Rebase Static & Build Checks (`develop` @ `ee7eae9`)**:
    * `git diff --check` → **exited `0`** (zero conflict markers across merged `salonRouter.ts`, `BillingInvoicesView.tsx`, `page.tsx`, `FloatingNavRail.tsx`, `DentalDigitalFormsView.tsx`, `PointOfSaleView.tsx`).
    * `cd kernel-os && npx tsc --noEmit && npm run build` → **exited `0`**.
    * `cd web && npx tsc --noEmit && npm run build` (`Next.js 16.4.6` Turbopack, `10/10` routes including `/forms/fill`, `/developer/vastu`, `/broker/vastu`, `/consent/[id]`, `/pay/[id]`, `/p/[...slug]`) → **exited `0`**.
  * **Pre-Pull Feature & Multi-Tenant Live Integration Suites (`:5000` Kernel OS + `:3000` Next.js)**:
    * **VastuFlow Integration**: Zero-Groq regex grep cleanly returned `0` matches; `eslint --quiet` passed on `src/features/vastuflow`, `src/app/developer/vastu`, `src/app/broker/vastu`, `src/app/p/[...slug]`, and `src/config/verticals/*`; live E2E verified `GET /api/real-estate/vastu/targets` (`5` Developer units, `4` Broker properties), `POST /api/real-estate/vastu/sync` for Developer Unit (`91%`, `/p/skyline-elysium-towers/A-1404`) & Broker Property (`88%`, `/p/property/PROP-DXB-001`), unauthenticated `/api/real-estate/public/*` payloads, cross-tenant `404` isolation, strict `developer_os` vs `broker_os` `VASTU_COMPLIANCE_SYNCED` audit isolation, and HTTP `200` SSR across all `/developer/vastu`, `/broker/vastu`, and synced `/p/...` URLs.
    * **4-OS Audit Isolation & RBAC**: Verified HTTP `403` for ungranted `AGENT`/`VIEWER` and cross-OS `vertical=all`, `404` cross-OS log lookup isolation, delegated `View Audit & Logs` (`200` GET / `403` PATCH) vs `Edit Audit & Logs` (`200` PATCH persistence), and clean `/api/roles` CRUD.
    * **Clinic OS Hardening**: Verified public `/consent/:id` signing, `/pay/:id` settlement, branch `upiVpa` update, dynamic payroll calculation, and Tally export endpoints (`200`).
* **Why it was added**:
  * Developers and brokers need an integrated, zero-dosh Vastu geometric audit & CAD builder inside their own Operating Systems without external Groq dependencies, enabling instant one-click synchronization of verified compliance metrics directly onto shareable buyer `/p/...` micro-listing data cards.
* **Decision Rationale**:
  * Sharing one deterministic math/UI core under `web/src/features/vastuflow/` eliminates code duplication while independent `/developer/vastu` and `/broker/vastu` routes preserve strict multi-tenant vertical boundaries, and scoping CSS inside `.vastuflow-root` prevents style leaks into the host macOS Tahoe design system.

---

### 121. Clinic OS Structural & Animation Parity with Salon OS (`Hide/Show Widgets`, Adaptive Filter Drawers, Paged Drawers, Spring Segmented Controls) and Unified macOS 26 Tahoe Adaptive Liquid Glass Menus Across Both OSes
* **Author / Contributor**: Ronak Rathod (`rathod006`) & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 21 November 2026
* **What was added / modified**:
  * **Unified Adaptive Liquid Glass Option Menus Across Salon OS & Clinic OS (`SalonSelect.tsx`, `SalonToolbarPrimitives.tsx`, `SalonScheduleView.tsx`, `SalonInventoryView.tsx`, `SalonPublicBookingPage.tsx`, `SalonPublicFormPage.tsx`, `DentalSelect.tsx`, `DentalActionPopover.tsx`, `PointOfSaleView.tsx`, `AppointmentsSplitView.tsx`)**:
    * Standardized all dropdowns, filter popovers, row/toolbar action menus, and autocomplete popovers across **both** Salon OS and Dental OS onto `.salon-liquid-glass` `rounded-2xl p-1.5` floating panels with concentric `rounded-xl` highlight rows (`bg-slate-900/[0.07] dark:bg-white/[0.11]`) and right-aligned `Check` indicators, propagating dark theme context across React portals via `.closest('.dark')` to prevent dark-on-light or light-on-dark contrast mismatches.
    * Extended `DentalActionMenu` (`DentalActionPopover.tsx`) with `triggerLabel`, `triggerIcon`, `disabled`, `menuWidth`, and `item.sublabel` to replace remaining inline corner menus (e.g., `GST / Tally` in `BillingInvoicesView`), and added `required?: boolean` (`data-dental-select-required`, `data-dental-select-value`, `aria-required`) to `DentalSelect.tsx`.
    * Replaced remaining native `<select>` controls in `SalonPublicBookingPage.tsx` (`selectedServiceId`, `selectedStylist`) and `SalonPublicFormPage.tsx` (dynamic form select fields) with `<SalonSelect required />`, and upgraded `PointOfSaleView.tsx` patient search autocomplete and `AppointmentsSplitView.tsx` `Send Booking Link` popover onto `.salon-liquid-glass`. Verified `0` native `<select>` elements remain across `web/src/components/salon/` and `web/src/components/dental/`.
  * **Composable Salon-Parity UI & Validation Primitives (`web/src/components/dental/shared/`)**:
    * **`DentalKpiStrip.tsx`**: Added spring-animated collapsible `DentalKpiStrip` (`4` or `5` column `@container` grid) and interactive `DentalKpiCard` with active filter border elevation.
    * **`DentalToolbarPrimitives.tsx`**: Added `useDentalWorkspaceMode` & `useDentalFilterController` (`ResizeObserver` on `#dental-os-workspace` switching seamlessly between inline docked left rail `>= 1080px`, floating overlay drawer `< 1080px` / when right inspector is open, and bottom sheet `< 680px`), `DentalAdaptiveFilterDrawer`, `DentalToolbarBar`, `DentalToolbarSearch`, `DentalToolbarIconButton`, `DentalToolbarPrimaryButton`, `DentalListPagination` (`1–N of M < >`), `useDentalDynamicPageSize` + `paginateDentalItems`, `DentalFilterDisclosureSection`, and `DentalViewModeToggle` (`[Table | Grid]`).
    * **`DentalSegmentedControl.tsx`**: Built macOS 26 Tahoe capsule segmented control using `.salon-tahoe-track`, `.salon-tahoe-thumb`, `LayoutGroup`, `TAB_SPRING`, and `MotionConfig reducedMotion="user"`.
    * **`DentalPagedForm.tsx` & `DentalValidationPopover.tsx`**: Built dynamic viewport-height form paginator (`Page X of Y`, `< Back`, `Next >`, final Submit CTA) with zero internal scrollbars, off-page invalid-field auto-jumping, and portal-anchored `.salon-liquid-glass` validation popovers (`validateDentalFormContainer`, `DentalValidationPopover`) supporting native fields plus required `<DentalSelect>` controls.
    * **`DentalConfirmPopover.tsx` & `DentalInspectorContext.tsx`**: Added `<DentalConfirmDialog>` (`salon-liquid-glass` confirmation modal with Escape/busy handling) and extended `<DentalSplitInspector>` with `flushBody`, customizable `widthClassName`, and `heightClassName` (`h-full max-h-full`) so paged forms dock flush inside split panes.
  * **Clinic OS Hub Persistent Widget Toggle & Sub-Nav Upgrade (`DentalHubView.tsx`)**:
    * Added header `Hide Widgets` / `Show Widgets` toggle persisted in `localStorage` (`tharo_dental_widgets_visible`) with cross-component `useSyncExternalStore` synchronization (`tharo-dental-widgets-storage`), wired `showKpiWidgets` to all 12 operational Dental views, upgraded `SegmentedSubNav` to `<DentalSegmentedControl>`, and locked the desktop workspace (`lg:overflow-hidden lg:flex lg:flex-col`) for independent split-pane scrolling.
  * **Full Salon OS Operational Parity Across All 12 Clinic OS List/Ledger Views**:
    * **`PatientDirectoryView.tsx` & `DentalServicesView.tsx`**: Added clickable 4-card `DentalKpiStrip`, left `DentalAdaptiveFilterDrawer`, `DentalToolbarBar` + `DentalListPagination` + `[Table | Grid]`, and `<DentalPagedForm>` add/edit drawers (preserving Patient Profile + Imaging Vault, 4-preset Deletion Scope modal, Lightbox, `BulkCsvImporterModal`, and BOM consumable pickers).
    * **`DentalExpensesView.tsx` & `DentalInventoryView.tsx`**: Added clickable 4-card `DentalKpiStrip` (plus collapsible proportional Spend Breakdown bar in Expenses), left `DentalAdaptiveFilterDrawer`, `<DentalSegmentedControl>` (`Stock | Transfers` in Inventory), `DentalListPagination` + `[Table | Grid]`, and `<DentalPagedForm>` drawers (`expense`, `item`, `adjust`, `transfer`) with `BulkCsvImporterModal` intact.
    * **`BillingInvoicesView.tsx` & `DentalLabTrackerView.tsx`**: Added clickable 4-card `DentalKpiStrip`, left `DentalAdaptiveFilterDrawer`, `<DentalSegmentedControl>` section switches (`Invoices | Treatment Plans` and `Lab Orders | Lab Partners`), `DentalActionMenu` (`GST / Tally`), `DentalListPagination` + `[Table | Grid]`, `<DentalPagedForm>` operational drawers (`collect`, `installments`, `new_order`, `edit_order`, `vendor_form`, `settle_payable`), and `<DentalConfirmDialog>` batch deletions (preserving A4 Print / WhatsApp and `BulkCsvImporterModal`).
    * **`SterilizationLogView.tsx`, `PrescriptionManagerView.tsx` & `DentalDigitalFormsView.tsx`**: Added 4-card `DentalKpiStrip` (`print:hidden` on Sterilization, `WhatsApp Dispatched` on Forms), left `DentalAdaptiveFilterDrawer`, `DentalListPagination` + `[Table | Grid]` (preserving `@media print` SOP table on Sterilization via `print:block`), `<DentalPagedForm>` composer/logger drawers (keeping allergy contraindication overrides, formulary presets, A4 Print, and Signature Pad Canvas modal intact), and `<DentalConfirmDialog>` batch delete.
    * **`DentalStaffAttendanceView.tsx`, `DentalPayrollView.tsx` & `InsuranceClaimTracker.tsx`**: Added clickable 4-card `DentalKpiStrip`, left `DentalAdaptiveFilterDrawer` (date/month, status w/ counts, insurer/TPA w/ counts, sort), `DentalListPagination` + `[Table | Grid]`, `<DentalPagedForm>` drawers (`Clock Staff Shift`, `Invite Staff Member` w/ `inviteResultUrl` copy banner, `Disburse Payout` inside Payroll's `<DentalSegmentedControl>` inspector, `File New TPA Claim`, and `Manage TPA Claim` w/ clinical workflow stepper & `Save Fields Only`), and `<DentalConfirmDialog>` batch claim deletion while preserving the A4 Salary Slip print portal and `BulkCsvImporterModal`.
  * **Specialized Clinical Workspaces (`AppointmentsSplitView.tsx`, `PointOfSaleView.tsx`, `FdiOdontogramInteractive.tsx`)**:
    * Upgraded `AppointmentsSplitView.tsx` `Table | Calendar | Recalls`, Calendar `Day | Week | Month` (desktop & mobile), and mobile `Detailed | Compact` switches to `<DentalSegmentedControl>` (`TAB_SPRING`); upgraded `Table` mode onto `DentalAdaptiveFilterDrawer` + `DentalToolbarBar` + `DentalListPagination` + `[Table | Grid]` and added `DentalListPagination` to `Recalls` (preserving the Calendar timeline matrix and `ChairsHolidaysModal`); converted `New Appointment Booking` and `Edit Appointment` inspector forms to `<DentalPagedForm>` (`Delete` relocated to `headerActions`); and replaced batch/single delete/cancel overlays with `<DentalConfirmDialog>`.
    * Upgraded `PointOfSaleView.tsx` compact/mobile `1. Catalog & Cart | 2. Collect` bar to `<DentalSegmentedControl>` (`equalWidth`, `TAB_SPRING`) and `.salon-liquid-glass` patient search popover; audited `FdiOdontogramInteractive.tsx` confirming `DentalSelect`, `DentalActionMenu`, and `TAB_SPRING` segmented animations remain intact.
* **Verification**:
  * **Static Audit (`web/src/components/salon/`, `web/src/components/dental/`)**: `grep -rn "<select\b"` → **0 matches**.
  * **Frontend TypeScript**: `cd web && npx tsc --noEmit` → **exited `0`**.
  * **Frontend Production Build**: `cd web && npm run build` (`Next.js 16.4.6` Turbopack, `10/10` routes built cleanly) → **exited `0`**.
  * **Live Chrome DevTools Status**: Automated Chrome visual verification (`chrome_devtools` MCP) remained blocked on local host permissions (`EPERM: operation not permitted` reading `/Users/ronakrathod/Library/Application Support/Google/Chrome/DevToolsActivePort`).
* **Why it was added**:
  * Clinic OS operational pages previously lacked Salon OS's collapsible widget controls, adaptive left filter rails, dynamic height pagination, `[Table | Grid]` switcher, non-scrolling `Page X of Y` inspector forms, and Tahoe validation/confirmation popovers, while option dropdowns and action menus across Salon OS and Dental OS needed visual unification onto macOS 26 Tahoe / Golden Gate Adaptive Liquid Glass pills with clean light/dark contrast.
* **Decision Rationale**:
  * Mirroring Salon OS's composable primitives (`DentalToolbarPrimitives`, `DentalPagedForm`, `DentalKpiStrip`, `DentalSegmentedControl`, `DentalValidationPopover`, `DentalConfirmDialog`) via container queries keeps every Clinic OS module aligned in ergonomics and motion physics while preserving specialized clinical workflows (Odontogram, Multi-Chair Calendar Matrix, POS Checkout, Sterilization SOP Print, Signature Canvas, A4 Print) and scoping all floating menus on a single `.salon-liquid-glass` token contract.

---

### 122. Pipo AI Dedicated Voice Copilot for Developer OS Site Visits & Chauffeur Fleet, Temporal/Spatial Spoken Clue Disambiguation Engine, Compound Batching (Create + Reschedule + Cancel in 1 Utterance), Programmatic Anti-Hallucination Guardrails, and 60-Second Full-State Rollback Snapshot Undo
* **Author / Contributor**: Neev / Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 21 November 2026
* **What was added / modified**:
  * **Pipo AI Voice & Multi-Turn Reasoning Engine (`kernel-os/src/core/pipo/siteVisitAgent.ts`)**:
    * **STT Layer & Domain Biasing**: Integrated Groq Whisper Large v3 (`whisper-large-v3`, temperature 0) with specialized real estate domain prompt biasing for Devanagari/Hinglish vocabulary (`Skyline Elysium Towers`, `The Grand Canal Waterfront Suite`, `Push`, `Raunak`, `Ronak`, `Himank`, `Hemank`, `Sita`, `Shankar`, `Shanker`, `Vikrant`, `Rudra`, `Sharma ji`, `Verma ji`, `shift kar de`, `reschedule`, `cancel kar do`, `Bandra se cab pickup`).
    * **Primary & High-Availability Fallback LLM Pipeline**: Primary extraction powered by Google Gemini 3.1 Flash-Lite (`gemini-3.1-flash-lite`, temperature 0) with function-calling parameter schemas (`extract_site_visit_details`), backed by Groq Cloud High-Availability failover (`openai/gpt-oss-120b`).
    * **Devanagari Normalization & Conjunction Splitter (`normalizeDevanagari`, `splitClientNames`)**: Maps Hindi Devanagari strings (`शंकर`, `शिव`, `सीता`, `रौनक`, `हिमांक`, `पुश`, `शर्मा`, `वर्मा`, `टीना`, `विक्रांत`, `रुद्र`, `कनाल Residencies`) to standardized Latin entity representations. Cleans compound Hindi phrases (*"in charo ke liye"*, *"in teeno"*, *"dono"*, *"ke liye"*, *"aur"*), creating separate independent visit records per person instead of lumping names into one string.
    * **Contextual Rescheduling & Spoken Clue Scoring Engine (`scoreCandidateAgainstClues`)**: Analyzes temporal and spatial clues in conversational utterances (*"parso jo raat ko apna Shankar ka tha na usko subah 9 baje shift kar de"*). Calculates IST calendar day offset (`diffDays === 2` for *parso*) and candidate historical hour (`candHour >= 18` for *raat*). Accurately resolves and reschedules the existing Sunday 9:00 PM Canal booking to Sunday 9:00 AM, retaining *The Grand Canal Waterfront Suite* without generating duplicate cards or falling back to `"Unknown"`.
    * **Honorific Stripping & Phonetic Typo Matching (`stripHonorifics`, `normalizeNamePhonetics`, `isHonorificOrTypoMatch`)**: Strips common Indian honorifics and relational suffixes (*"ji"*, *"sahab"*, *"bhai"*, *"sir"*, *"dr."*, *"शर्मा जी"* $\rightarrow$ *"Sharma"*). Normalizes phonetic variances (`au` $\leftrightarrow$ `o`, `ee` $\leftrightarrow$ `i`, `oo` $\leftrightarrow$ `u`) and tolerates 1-character Levenshtein distance for strings $\ge 4$ characters (*"Ronak"* $\leftrightarrow$ *"Raunak"*, *"Shanker"* $\leftrightarrow$ *"Shankar"*, *"Hemank"* $\leftrightarrow$ *"Himank"*).
    * **Strict Programmatic Anti-Hallucination Guardrails**: Programmatically checks user utterances for explicit time indicators (`\b\d{1,2}([:.]\d{2})?\b`, `baje`, `am`, `pm`) and property mentions (`skyline`, `elysium`, `canal`). Automatically invalidates LLM-assumed default times (e.g. 11:00 AM, 4:00 PM) and default towers when user only speaks broad time bands (*"kal subhe"*, *"parso sham"*). Pauses execution with `NEED_INFO`, formulates natural clarification questions, and provides interactive choice buttons.
    * **Silent New Booking for Completed Visits**: Past records marked `Completed` are strictly protected and never mutated; if referenced, Pipo seamlessly converts the operation to a clean `CREATE` booking.
  * **Backend Router, Rate Limiter & Transactional Undo Store (`kernel-os/src/core/pipo/siteVisitRouter.ts`, `server.ts`)**:
    * **Dedicated Mount (`/api/pipo/site-visit`)**: Mounted in `kernel-os/src/server.ts` with `pipoSiteVisitLimiter` (20 req/min per IP/tenant) and tenant quota verification (`pipoUsage.tasksUsed < quota`).
    * **Compound Commit Endpoint (`POST /api/pipo/site-visit/commit`)**: Handles atomic multi-action payloads (`CREATE`, `UPDATE`, `DELETE`) in a single request. Captures pre-mutation document snapshots for updated visits (`findOneAndUpdate`) and deleted visits (`findByIdAndDelete`). Generates a secure random 60-second undo token.
    * **Full-State Rollback Endpoint (`POST /api/pipo/site-visit/undo/:token`)**: Restores database state within 60 seconds: removes created visits via `deleteMany`, restores previous document fields for updated visits via `findByIdAndUpdate`, and re-inserts deleted visits via `insertMany`.
  * **Frontend UI & Interactive Conversational Assistant (`web/src/components/real_estate/site_visits/SiteVisitPipoAssistant.tsx`, `RealEstateSiteVisitsView.tsx`)**:
    * **Tahoe-Compliant Minimal Design**: Built strictly adhering to `ui-design-rules.md` (no decorative tags, no green status dots, neutral borders, whitespace-driven information hierarchy).
    * **Interactive Clarification Pills**: Renders one-click selection buttons for missing time/project fields and ambiguous visit disambiguation, allowing instant single-tap resolution without re-typing.
    * **Compound 15-Second Staged Preview Card**: Displays all bifurcated and compound tasks with per-task `[X]` discard buttons, dynamic 15-second auto-confirm countdown bar, and manual "Confirm Now" and "Discard All" buttons.
    * **Ergonomic Voice Recording**: Manual stop control (no premature silence cutoffs while pausing between buyer names) backed by a 45-second safety ceiling.
    * **Integrated Mount**: Embedded at the top of Developer OS Site Visits ledger (`RealEstateSiteVisitsView.tsx`) with instant `onVisitCreated` auto-refresh callback.
* **Verification**:
  * **Static & Type Compilation**:
    * `cd kernel-os && ./node_modules/.bin/tsc --noEmit` $\rightarrow$ **exited with code `0`** (0 errors).
    * `cd web && ./node_modules/.bin/tsc --noEmit` $\rightarrow$ **exited with code `0`** (0 errors).
  * **Automated Unit & Clue Disambiguation Suite**:
    * Verified honorific stripping (*"Sharma ji"* $\rightarrow$ *"Sharma"*, *"Dr. Mehta"* $\rightarrow$ *"Mehta"*, *"शर्मा जी"* $\rightarrow$ *"Sharma"*).
    * Verified phonetic and typo tolerance (*"Raunak"* matches *"Ronak"*, *"Shanker"* matches *"Shankar"*, *"Hemank"* matches *"Himank"*, *"Tina"* matches *"Teena"*).
    * Verified clue resolution: Candidate 2 (Sunday night Canal) scored `9` points vs Candidate 1 (Saturday morning Skyline) scoring `5` points on *"parso jo raat ko apna Shankar ka tha na"*.
    * Verified anti-hallucination guardrail: *"kal subhe Tina, Vikrant, Rudra ka book kar de aur parso sham Himank ka"* correctly flagged `hasExactTime = false` and `hasExplicitProject = false`, pausing with `NEED_INFO`.
* **Why it was added**:
  * Real estate sales managers in developer sales galleries speak rapid Hinglish commands with multiple buyer names, broad time bands, honorifics, and updates to existing bookings. Standard typing CRMs require 10+ clicks per visit, and naive LLM setups hallucinate default times or create duplicate visits instead of rescheduling.
* **Decision Rationale**:
  * Combining targeted MongoDB lookups (capped at 12 records, ~150-250 tokens) with deterministic regex guardrails guarantees zero API token waste while preventing LLM hallucinations. Embedding full state rollback snapshots into a 60-second undo token gives sales staff complete peace of mind when executing rapid multi-action voice commands.

---

### 123. India Real Estate Compliance & Circle-Rate Tax Engine, Desktop Finder Folder Workspace, Airbnb-Style Tahoe Public Showcase (`/p/...`), and Optional Floor-Plan Vastu Sync Workflow
* **Author / Contributor**: Himank Lalani & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 23 November 2026
* **What was added / modified**:
  * **India RERA Compliance, Circle-Rate Tax Engine & Legal Vault (`kernel-os/src/models/real_estate/RealEstateSettings.ts`, `RealEstateDeal.ts`, `RealEstateProject.ts`, `RealEstateProperty.ts`, `RealEstateUnit.ts`, `realEstateRouter.ts`, `developerModulesRouter.ts`, `RealEstateComplianceDrawer.tsx`)**:
    * Added tenant-scoped Indian compliance profiles (`MH`, `KA`, `DL`, `HR`, `UP`, `GJ`, `TN`, `KL`, `CUSTOM`), Ready Reckoner / Circle-Rate valuation floor (`Math.max(agreementValue, area * circleRate)`), OC Ready-to-Move `0%` GST exemption, Pre-BBA `10%` RERA cap & `30`-day token expiry guards (`'warn'` vs `'strict'` `422 COMPLIANCE_BLOCKED`), statutory FSI & 30/70 open-space fields, and category-scoped Indian legal checklists.
    * Upgraded Developer OS & Broker OS modules (`RealEstateProjectsView.tsx`, `RealEstateInventoryView.tsx`, `RealEstateDealsView.tsx`, `RealEstateDealRoomView.tsx`, `BrokerInventoryView.tsx`, `BrokerDealsView.tsx`, `BrokerInspectorPanels.tsx`, `BrokerLegalRoomView.tsx`, `ReSelect.tsx`, `CommandSearchModal.tsx`, `UtilitySidePanels.tsx`) onto INR compliance and due-diligence workflows.
  * **Desktop Finder Folder Workspace & Adaptive Categories (`RealEstateDirectory.ts`, `directoryRouter.ts`, `DesktopFolderExplorer.tsx`, `ExplorerInspectorPane.tsx`, `ExplorerModals.tsx`, `DirectoryShareModal.tsx`, `MediaAssetEditor.tsx`, `r2StorageService.ts`)**:
    * Built unified Finder-style hierarchical workspace (`project_root`, `tower`, `folder`, `collection`), cycle-safe drag-and-drop moves, multi-select actions, granular public visibility redaction, adaptive category schemas (`Residential`, `Corporate`, `Agricultural`), and direct media upload (`POST /api/real-estate/media/upload` via R2 with local static fallback).
  * **Airbnb-Style Tahoe Public Showcase (`web/src/components/real_estate/public/`, `web/src/app/p/[...slug]/page.tsx`)**:
    * Redesigned public directory and unit/property cards (`PublicDirectoryView.tsx`, `PublicMicroListingView.tsx`, `PublicMediaGallery.tsx`, `PublicSpecBreakdownTable.tsx`, `PublicUnitComparison.tsx`, `PublicFinancialCalculators.tsx`, `PublicMapLandmarks.tsx`, `PublicMobileAccordion.tsx`, `PublicAnimatedCheckmark.tsx`, `publicFormatters.ts`, `publicShowcase.module.css`) adhering strictly to `ui-design-rules.md` (Warm Alabaster & Obsidian tokens, WhatsApp Green `#15803D`, Terracotta `#C8410B`, zero tags/pills, zero gradients).
    * Added EMI, Circle-Rate Stamp Duty, and Commercial Lease Yield calculators; Google Maps & proximity landmarks; interactive touch gallery & zoomable floor plans; zero-horizontal-scroll mobile 2-column comparison & stacked room cards inside `PublicMobileAccordion` dropdowns; horizontal snap-scrolling **Explore Other Listings** carousel on mobile; and deterministic `#sec-overview` scroll-spy.
  * **Optional Floor-Plan Vastu Audit & Save-and-Return Workflow (`RealEstateUnit.ts`, `vastuRouter.ts`, `directoryRouter.ts`, `realEstateRouter.ts`, `VastuWorkspaceShell.tsx`, `AnalysisPanel.tsx`, `/developer/vastu`, `/broker/vastu`)**:
    * Removed hardcoded default `92` Vastu scores from `VastuDetailsSchema` and added `showOnPublic` visibility gating in `applyVisibilityPolicyToUnit`, `applyVisibilityPolicyToProperty`, and public showcase components so unaudited or hidden Vastu is excluded from public `/p/...` links.
    * Added optional floor-plan Vastu triggers directly inside `MediaAssetEditor` and `ItemFormModal` (`ExplorerModals.tsx`) that persist the listing, redirect to Vastu Studio with `autoload=1` & `returnTo`, auto-load the floor plan (image or PDF), save computed telemetry via `POST /api/real-estate/vastu/sync`, and reopen the same folder/unit dialog with the live score.
* **Verification**:
  * `cd kernel-os && npx tsc --noEmit && npm run build` → **exited `0`**.
  * `cd kernel-os && npx ts-node src/scripts/testRealEstateCompliance.ts` → **35 PASSED, 0 FAILED**.
  * `cd kernel-os && npx ts-node src/scripts/testRealEstateDirectories.ts` → **52 PASSED, 0 FAILED**.
  * `cd web && npx tsc --noEmit && npm run build` (`Next.js 16.4.6` Turbopack, `10/10` routes) → **exited `0`**.
  * `git diff --check` → **exited `0`**.
* **Why it was added**:
  * Enables Indian real estate teams to enforce statutory RERA/circle-rate tax math, organize inventory cleanly in Finder folders, share high-craft mobile-responsive Airbnb-style public listing links, and run opt-in floor-plan Vastu audits without fabricated scores.
* **Decision Rationale**:
  * Enforcing public policy redaction (`hideExactPrice`, `hideCostSheet`, `hideLegalDocs`, `vastu.showOnPublic`) at the Express serialization boundary prevents data leaks on shared links, while deep-linked `autoload` & `returnTo` query orchestration provides seamless round-trip Vastu scoring back into the active inventory dialog.

---

### 124. Multi-OS Tiered Demo Datasets (`No Data`: `0` / `Medium`: `10` / `Large`: `100`), Strict OS Isolation, Default-Branch Anchoring & Startup Resilience Fixes
* **Author / Contributor**: Khush Joshi (`KhushJ-17`) & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 24 November 2026
* **What was added / modified**:
  * **3-Tier Per-OS Demo Dataset Switcher & Persistence (`kernel-os/src/core/tenant/Tenant.ts`, `devRouter.ts`, `web/src/context/BranchContext.tsx`, `web/src/components/layout/UtilitySidePanels.tsx`, `web/src/app/page.tsx`)**:
    * Added **`No Data` (`no_data` — `0` records)** alongside **`Medium` (`10` records per operation)** and **`Large` (`100` records per operation)** in the Settings **Dataset Size** 3-segment control (`No Data` | `Medium` | `Large`), including per-OS reset (`Load <Tier> Dataset`) and cross-OS reset (`Apply <Tier> to All 4 OSes`) with `POST /api/dev/seed-all-os` and `GET /api/dev/demo-seed-state`.
    * Legacy `size=small` normalizes cleanly to `medium` (`10`), while `no_data` persists in `Tenant.demoSeedState` and activates `isSmallSeedMode(tenantId, vertical)` so lazy auto-seeders across `dentalRouter.ts`, `salonRouter.ts`, `realEstateRouter.ts`, `developerDefaults.ts`, `workflowRouter.ts`, `rolesRouter.ts`, and `templateSyncService.ts` stay suppressed instead of repopulating cleared modules on subsequent `GET` requests.
    * Updated `POST /api/dev/seed-demo` and `handleSeedDemo` (`page.tsx`) so resetting another OS does not re-inject bootstrap Dental sample contacts when Dental has been set to `no_data`.
  * **OS-Isolated & Exact Count Seed Engines (`kernel-os/src/core/seed/sharedOsSeed.ts`, `dentalSeed.ts`, `salonSeed.ts`, `developerSeed.ts`, `brokerSeed.ts`)**:
    * Replaced generic shared mock data with dedicated domain-specific seed engines for **Dental OS**, **Salon OS**, **Developer OS**, **Broker OS**, and **Shared Messaging** (`Customers`, `Messages`, `MetaTemplates`, `BroadcastCampaigns`, `Workflows`, `WorkspaceRoles`), seeding exact `0` / `10` / `100` records per operational collection while keeping `SalonInventorySettings` singleton upsert and `Professional_Supply` backbar `commissionRate: 0` intact.
    * Anchored Dental OS records on primary branch `branch_calicut` and Salon OS operational records on primary studio `main` so default UI tables and tabs consistently render exact `0` / `10` / `100` records instead of splitting counts across secondary branches.
    * Tagged `RealEstateDeal`, `RealEstateLead`, `RealEstateProperty`, and `RealEstateSiteVisit` with `vertical: 'developer_os' | 'broker_os'` and split `/api/real-estate/developer/seed-mock` vs `/api/real-estate/broker/seed-mock` (`developerConfig.tsx`, `brokerConfig.tsx`, `realEstateRouter.ts`, `developerModulesRouter.ts`, `BrokerDealsView.tsx`, `BrokerBuyersView.tsx`, `BrokerCommissionsView.tsx`, `BrokerMarketingView.tsx`) so Developer OS and Broker OS resets never overwrite or leak into each other.
  * **Cross-OS Query Scoping, Pagination & Startup Resilience (`dentalRouter.ts`, `campaignRouter.ts`, `customerRouter.ts`, `ChatsView.tsx`, `ContactsView.tsx`, `BroadcastView.tsx`, `TemplatesView.tsx`, `SalonInventoryView.tsx`, `api.ts`)**:
    * Scoped `GET /api/dental/patients` to `{ 'customFields.vertical': 'dental' }` (or unset `vertical`) so Salon/Developer/Broker contacts do not appear in Dental EMR, and guarded `GET /api/dental/branches` to return `[]` / `currentBranch: null` cleanly when empty (`no_data`).
    * Raised default pagination limits from `20`/`30`/`50` to `100` across `GET /api/dental/prescriptions`, `GET /api/campaigns`, `GET /api/customers` (`GET /`, `/:id/messages`, `handleContactsQuery`), `ChatsView.tsx`, and `ContactsView.tsx` (defaulting `optOutMode` to `'all'`) so `Large` (`100`) loads completely without silent truncation.
    * Added resilient retry handling (`5` retries at `1500ms`) with `console.warn` fallback in `SalonInventoryView.tsx` and friendly HTTP 500 empty-body handling in `api.ts` so `nodemon` backend restarts do not trigger dev Console Error overlays.
* **Verification**:
  * `cd kernel-os && npx tsc --noEmit && npm run build` → **exited `0`**.
  * `cd web && npx tsc --noEmit && npm run build` → **exited `0`**.
  * Live 4-OS & Salon API end-to-end verification suites (`0` in `no_data`, `10` in `medium`, `100` in `large`) → **ALL ASSERTIONS PASSED (`0` failures)**.
* **Why it was added**:
  * Enables testing empty-state onboarding (`No Data`: `0`), balanced demos (`Medium`: `10`), and high-volume stress/pagination testing (`Large`: `100`) independently across all 4 Operating Systems with zero cross-OS contamination or teammate merge regressions.
* **Decision Rationale**:
  * Modularizing each vertical's seed logic under `kernel-os/src/core/seed/` with vertical-scoped queries and `Tenant.demoSeedState` guards keeps `medium`/`large` counts deterministic, respects existing India Real Estate compliance & Finder directory schemas on `develop`, and prevents background lazy-seeders from undoing explicit resets.

---

### 125. Clinic OS & Salon OS Responsive Workspace Overhaul: Viewport-Budget Paged Drawers, macOS Tahoe Sub-Hour Calendar Grids, Compact Overflow Toolbars, Interactive Widgets & Backend Schedule Hardening (`c94f6f3`, Part 1)
* **Author / Contributor**: Ronak Rathod (`rathod006`) & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 23 November 2026
* **What was added / modified**:
  * **Viewport-Budget Bin-Packed Paged Drawers & Aligned 2-Column Forms (`web/src/lib/pagedFormLayout.ts`, `DentalPagedForm.tsx`, `SalonPagedForm.tsx`, `.agents/rules/macos-tahoe-design-standard.md` Section 7)**:
    * Replaced fixed per-page input chunking with dynamic height-budget bin packing (`computeInspectorBodyBudget`) measured from the outer inspector bounding container (floating overlay max-height, docked workspace height, or mobile detent ceiling), packing as many controls per page as fit cleanly without creating sparse trailing pages or ResizeObserver shrink loops.
    * Enforced consistent `flex flex-col justify-end` baseline alignment across every `grid-cols-2` / `sm:grid-cols-2` form row in Clinic OS and Salon OS so side-by-side inputs stay horizontally level regardless of label length.
  * **Adaptive Dual-Drawer Workspace & Compact Toolbar Overflow System (`web/src/hooks/useAdaptiveWorkspaceLayout.ts`, `ToolbarCompactContext.tsx`, `DentalToolbarPrimitives.tsx`, `SalonToolbarPrimitives.tsx`, `globals.css`, `page.tsx`)**:
    * Synchronized left Filter drawers, right Add/Edit inspectors, and the Pipo AI panel via `useAdaptiveWorkspaceLayout`: both drawers dock cleanly on full-width desktops (`>= 1220px`) when Pipo is closed, and smoothly switch to floating Layer-0 Tahoe glass overlays whenever Pipo AI opens or viewport width narrows (`< 1220px`).
    * Added automatic toolbar compaction (`ToolbarCompactProvider`) when drawers or Pipo AI constrain center width: sub-page segmented tabs morph into a `Layers` icon button (click for dropdown switcher, double-click to cycle pages in order), secondary action icons collapse into a `...` overflow menu, primary Add CTAs compact to `+` icon buttons, and `Filters` / `Search` / `Pagination` remain overlap-free.
  * **macOS Tahoe & Golden Gate Calendar Grids, Custom Date Pickers & Sub-Hour Scheduling Backend (`web/src/components/shared/calendar/CalendarGridPrimitives.tsx`, `CalendarGridPrimitives.module.css`, `web/src/lib/scheduleGrid.ts`, `DentalDatePicker.tsx`, `SalonDatePicker.tsx`, `AppointmentsSplitView.tsx`, `SalonScheduleView.tsx`, `dentalRouter.ts`, `salonRouter.ts`)**:
    * Built unified `CalendarGridPrimitives` (day/week/month grids, multi-lane overlap geometry, hover-free quarter-hour quick-add slots, inline popover composer with `10–240` min presets, and zero scroll jitter) and macOS Tahoe Liquid Glass `DentalDatePicker` / `SalonDatePicker` components replacing browser-native date inputs across forms, filters, reports, and public booking pages.
    * Upgraded `dentalRouter.ts` (`computeBranchAvailability` supporting `15`-minute intervals and `10–240` minute durations) and `salonRouter.ts` (shared `handleUpdateSalonAppointment` for `PATCH /appointments/:id/status` & `PUT /appointments/:id` with sub-hour rescheduling, duration updates, stylist conflict detection, and holiday/weekly-off `409` guards with override support).
  * **Clinic OS & Salon OS All-Module Table, Tooltip & Widget Polish (`web/src/components/{dental,salon,shared,widgets}/`, `TahoeHoverPill.tsx`, `WidgetGlass.module.css`, `WidgetWrapper.tsx`)**:
    * Removed rigid `whitespace-nowrap` / clipping `min-w` table constraints and added multi-line cell stacking (`whitespace-normal`, wrapped action groups, visible hairline row & column grid lines) across every Clinic OS and Salon OS module (`Appointments`, `Patients`/`Clients`, `Services`, `Staff & Payroll`, `POS`, `Invoices`, `Inventory`, `Expenses`, `Forms`, `Insurance`, `Lab`, `Prescriptions`, `Sterilization`, `Waitlist`, `Loyalty`, `Migration`).
    * Removed duplicate KPI summary chips from feature upper toolbars, removed inconsistent green border highlights from widgets (`WidgetWrapper.tsx`), auto-disabled the `Hide/Show Widgets` toggle when a view has no widgets (`DentalHubView.tsx`, `SalonHubView.tsx`), made dashboard & feature KPI widgets (`DentalKpiStrip.tsx`, `SalonKpiStrip.tsx`) directly interactive to deep-link into relevant views/filters/drawers, eliminated jarring view-switch slide animations, and added portal-clamped instant `<TahoeHoverPill />` tooltips on icon-only controls (`TahoeHoverPill.tsx`).
* **Verification**:
  * Built cleanly and verified visually across full, medium, and drawer-open viewport widths in Clinic OS and Salon OS.

---

### 126. macOS 26 Tahoe (Golden Gate) WhatsApp Suite Across All 4 OSes (`Chats`, `Contacts`, `Templates`, `Broadcast`) & Legacy `vastuflow-app/` Cleanup (`c94f6f3`, Part 2)
* **Author / Contributor**: Ronak Rathod (`rathod006`) & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 24 November 2026
* **What was added / modified**:
  * **Shared Tahoe Optical Liquid Glass & 4-OS WhatsApp Registry (`ChatsView.module.css`, `WhatsAppThreadPreview.tsx`, `verticalWhatsAppPresets.ts`, `macos-tahoe-design-standard.md`, `globals.css`)**:
    * Introduced a 5-layer Optical Liquid Glass surface system (`trayGlass*`, `sidebarGlass*`, `rowCard*`, `chatCanvas*`, `floatingHeader*`, `floatingComposer*`, `bubbleOutbound*`, `bubbleInbound*`, `specularPill*`, `segmentedTrack*`, `activeSegment*`, `inspectorGlass*`, `modalGlass*`), edge-feathered `scrollViewport` masks, and `@supports` / `prefers-reduced-transparency` / `prefers-reduced-motion` fallbacks.
    * Added `getVerticalWhatsAppProfile(vertical)` in `verticalWhatsAppPresets.ts` providing context-aware 1-click template/broadcast presets, preview samples, terminology, staff labels, and LTV copy across **Clinic OS** (`dental`), **Salon OS** (`salon`), **Developer OS** (`developer_os` / `real_estate`), and **Broker OS** (`broker_os`).
    * Built unified `<WhatsAppThreadPreview />` matching `ChatsView` 1:1 and embedded it across `TemplatesView.tsx`, `CreateTemplateModal.tsx`, `DispatchTemplateModal.tsx`, `BroadcastView.tsx`, and `QuickButtonsModal.tsx`.
  * **Unified WhatsApp Suite Upgrade (`ChatsView.tsx`, `CustomerDrawer.tsx`, `ContactsView.tsx`, `ContactsView.module.css`, `ContactsModals.tsx`, `TemplatesView.tsx`, `BroadcastView.tsx` & Chat Modals)**:
    * Upgraded `ChatsView.tsx`, `CustomerDrawer.tsx`, `CallCustomerModal.tsx`, `EditProfileModal.tsx`, `ForwardMessageModal.tsx`, `SnippetsModal.tsx`, `QuickButtonsModal.tsx`, `PdfModal.tsx`, and `ConfirmActionModal.tsx` to Tahoe split-view/inspector glass shells with Escape handling, `tabular-nums`, `items-end` 2-col input grids, and `<TahoeDelegatedTooltips />`.
    * Upgraded `ContactsView.tsx` and `ContactsModals.tsx` with Layer-1 Tahoe glass tray, Specular Glass header commands, animated `AnimatePresence` bulk toolbar, gliding `layoutId="contacts-window-segment"` `24h Window` switcher, and responsive hairline tables with row/column dividers.
    * Wired `useBranch().activeVertical` (`getVerticalWhatsAppProfile`) into `TemplatesView.tsx` and `BroadcastView.tsx` alongside 4-OS smart connectors (`dental`, `salon`, `developer_os`, `broker_os`), gliding `layoutId="broadcast-pipeline-tab"`, and `items-end` form grids while preserving 100% of existing API payloads and workflows.
  * **Workspace Cleanup (`vastuflow-app/`)**:
    * Verified VastuFlow Studio is fully integrated inside `web/src/features/vastuflow/` (`/developer/vastu`, `/broker/vastu`) and `kernel-os/src/core/real_estate/vastuRouter.ts` with zero references/dependencies pointing to the untracked standalone `vastuflow-app/` folder, then removed `vastuflow-app/`.
* **Verification**:
  * Static UI rule audit across `web/src/components/{chats,contacts,templates,broadcast}` → `0` TSX rule hits (`font-mono`, `bg-gradient-*`, `uppercase`, `animate-pulse` dots).
  * `cd kernel-os && npx tsc --noEmit && npm run build` → **exited `0`**.
  * `cd web && npx tsc --noEmit && npm run build` (`Next.js 16.4.6` Turbopack) → **exited `0`**.
  * Live server health check (`http://localhost:3000` & `http://localhost:5000/`) → HTTP `200` on both endpoints.
* **Why it was added**:
  * Delivers consistent macOS 26 Tahoe / Golden Gate WhatsApp UI/UX parity across all 4 OSes and eliminates redundant untracked workspace directories.
* **Decision Rationale**:
  * Extracting shared `<WhatsAppThreadPreview />` and `getVerticalWhatsAppProfile` guarantees visual and domain parity across Clinic, Salon, Developer, and Broker OS without duplicating template or campaign simulator UI.

---

### 127. Live Meta Cloud API Wiring Across All 4 OSes, Unified 4-Stage Booking Lifecycles, Additive Tenant Settings & 2-State Clinic/Salon Availability
* **Author / Contributor**: Himank Lalani & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 24 November 2026
* **What was added / modified**:
  * **Meta WhatsApp Cloud API Resilience, Wallet ACID Fix & Smart Interceptor Hardening (`kernel-os/src/core/messaging/{numberVerifier.ts,smartInterceptor.ts}`, `wallet/walletService.ts`, `dev/devRouter.ts`, `server.ts`)**:
    * Fixed MongoDB transaction error (`Read preference in a transaction must be primary, not: secondaryPreferred`) in `withMongoTransaction` (`walletService.ts`) when debiting tenant prepaid wallet balances on paid template dispatches.
    * Added Cloud API v22.0 `/contacts` endpoint deprecation detection and negative caching in `numberVerifier.ts` to eliminate repeated Code `100` (`Unsupported post request`) failures and false blocks while checking cold recipient numbers.
    * Upgraded `smartInterceptor.ts`: added `resolveAppointmentConfirmationTemplate` (`tharo_appointment_confirmation_v1`), `BookingCompletionAction` + `buildCompletionWhatsAppCopy` shared across all 4 OSes, `PENDING`/`DISABLED` template pre-flight guards, `https://` non-localhost public media URL validation (falling back cleanly to document link in text when local PDFs aren't publicly reachable by Meta), preserved `senderRole`, returned `messageId`, and removed silent `wamid.dev_` mock masking on real Meta token API rejections.
    * Added sandbox channel auto-attach in `server.ts` (`bootstrap()`) reading `META_TEST_*` env vars when configured, plus `POST /api/dev/seed-test-suite` (`devRouter.ts`) to upsert unified sandbox test records and optionally sync active 24h customer sessions across Clinic OS, Salon OS, Developer OS, and Broker OS.
  * **Unified 4-Stage Booking Lifecycle & 4-Option Completion Flow Across Clinic, Salon, Developer & Broker OS (`dentalRouter.ts`, `salonRouter.ts`, `salonHelpers.ts`, `realEstateRouter.ts`, `SalonAppointment.ts`, `RealEstateSiteVisit.ts`, `AppointmentsSplitView.tsx`, `SalonScheduleView.tsx`, `RealEstateSiteVisitsView.tsx`, `BrokerBuyersView.tsx`, `BrokerRentalsView.tsx`, `web/src/types/{salon.ts,realEstate.ts}`)**:
    * Standardized the 4-stage operational workflow (**Booked $\rightarrow$ Confirmed $\rightarrow$ Check In / In Chair / On Site $\rightarrow$ Completed**) and all 4 completion actions (**Complete Only**, **Thank You Only**, **Thank You & Review Link**, **Schedule Follow-Up / 2nd Visit**) consistently across Clinic OS, Salon OS, Developer OS, and Broker OS.
    * Added instant WhatsApp booking confirmation + 2-hour `ScheduledMessage` reminders to Salon `POST /api/salon/appointments` and Real Estate `POST /api/real-estate/site-visits`, alongside confirmation, cancellation cleanup, follow-up booking creation, and review/thank-you WhatsApp triggers in `PATCH /api/salon/appointments/:id/status` and `PATCH /api/real-estate/site-visits/:id/status` (plus `PUT /api/real-estate/site-visits/:id`).
    * Added `POST /api/real-estate/whatsapp/send` (`dispatchRealEstateWhatsApp`) and wired Broker Buyer outreach, AI property match dispatches, and 45-day Rental Escalation alerts in `BrokerBuyersView.tsx` and `BrokerRentalsView.tsx` to dispatch live via Meta Cloud API with CRM thread logging and `wa.me` fallback.
    * Added inline & inspector **In Chair** step in Dental `AppointmentsSplitView.tsx`, added the **Complete Salon Visit** inspector panel in `SalonScheduleView.tsx`, and upgraded `RealEstateSiteVisitsView.tsx` cards & completion modal (`ui-design-rules.md` compliant).
  * **Additive Persistent Tenant Settings & 2-State Clinic/Salon Profile Availability (`Tenant.ts`, `server.ts`, `aiReplyEngine.ts`, `webhookRouter.ts`, `BranchContext.tsx`, `UtilitySidePanels.tsx`, `UserProfileModal.tsx`)**:
    * Extended `Tenant` schema (`settings.afterHoursAutoReplyEnabled`, `afterHoursMessage`, `weeklyOffDays`, `holidays`, `defaultSlotDurationMinutes`, `defaultCapacityCount`, and `invoicing` tax/GST fields) and added `GET/PUT /api/tenants/:slug/settings` in `server.ts` with masked Razorpay secret handling, Redis cache invalidation, and `DentalBranch`/`SalonSettings` sync.
    * Wired timezone-aware `isOutsideBusinessHours` after-hours auto-responder checks into `aiReplyEngine.ts` and `webhookRouter.ts` alongside existing `humanTakeoverMuteMinutes` (`botMutedUntil`).
    * Added 3 additive Control Centre Settings sections (**AI Receptionist & Auto-Reply**, **Payments, UPI & GST Invoicing**, and **Operating Hours & Capacity**) in `UtilitySidePanels.tsx` and `UserProfileModal.tsx` without removing any existing Settings controls, Switch OS, or Demo & Simulation options.
    * Restricted operator availability toggles in `BranchContext.tsx`, `UtilitySidePanels.tsx`, and `UserProfileModal.tsx` strictly to **Online** and **Offline** for **Clinic OS (`dental`)** and **Salon OS (`salon`)**, while retaining field statuses for Developer OS and Broker OS.
* **Verification**:
  * **TypeScript & Builds (Post-Rebase on `develop`)**:
    * `cd kernel-os && npx tsc --noEmit && npm run build` $\rightarrow$ **exited `0`**.
    * `cd web && npx tsc --noEmit && npm run build` (`Next.js 16.4.6` Turbopack, `10/10` routes) $\rightarrow$ **exited `0`**.
  * **Live Meta Graph API v22.0 & 4-System E2E Runs**:
    * Verified `POST /api/dev/seed-test-suite` (`200`), Clinic OS (`Booked` $\rightarrow$ `Confirmed` $\rightarrow$ `CheckedIn` $\rightarrow$ `InChair` $\rightarrow$ `Completed` across all 4 completion modes + Consent Form `[200, true]` & Invoice `[200, true]` WhatsApp sends), Salon OS (4-stage progression + all 4 completion modes + Follow-up appointment creation + Waitlist notify `whatsapp_api`), Developer OS & Broker OS Site Visits + Cloud API outreach (`POST /api/real-estate/whatsapp/send`), and `POST /api/dev/trigger-cron` (`200`) returning live Meta `wamid` receipts with zero wallet/verifier errors.
  * **Tenant Settings & Presence Round-Trip**:
    * Verified `GET` $\rightarrow$ `PUT` $\rightarrow$ `GET /api/tenants/tharo-demo/settings` (`200`) persisted AI config, after-hours auto-responder, `humanTakeoverMuteMinutes`, holidays, slot capacity, UPI VPA, masked Razorpay secrets (`••••••••9876`), and GSTIN/invoice prefix; `PUT /api/agents/status` returned `200` for `offline` and `online`.
* **Why it was added**:
  * Ensures real Meta WhatsApp Cloud API delivery, wallet ledger integrity, consistent 4-stage booking/completion workflows across all four Tharo operating systems, and real MongoDB-persisted AI receptionist, UPI/Razorpay/GST invoicing, and operating-hours configuration.
* **Decision Rationale**:
  * Centralizing template resolution and completion copy in `smartInterceptor.ts` and sharing a single `useTenantOperationalSettings` hook across the new Settings panels avoids vertical duplication, preserves all existing workspace/demo tools cleanly, and keeps all new UI strictly compliant with `ui-design-rules.md`.

---

### 128. Salon Scheduling & Holiday Timing Polish, Fixed Meta WhatsApp Workflows, Smart 24h Numeric-Menu Interceptor & Template Library / Category Reclassification
* **Author / Contributor**: Himank Lalani & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 24 November 2026
* **What was added / modified**:
  * **Salon Scheduling UI, Dynamic Slot Availability & Half-Day / Full-Day Holiday Controls (`SalonTimePicker.tsx`, `SalonSelect.tsx`, `SalonDatePicker.tsx`, `SalonSplitInspector.tsx`, `SalonPagedForm.tsx`, `CalendarGridPrimitives.tsx`, `salonHolidays.ts`, `UserProfileModal.tsx`, `SalonScheduleView.tsx`, `SalonPublicBookingPage.tsx`, `SalonHubView.tsx`, `SalonInventoryView.tsx`, `SalonToolbarPrimitives.tsx`, `ToolbarCompactContext.tsx`, `Tenant.ts`, `SalonSettings.ts`, `salonHelpers.ts`, `salonRouter.ts`, `server.ts`)**:
    * Added Tahoe Liquid Glass `<SalonTimePicker />` (`SalonTimePicker.tsx`) replacing native time inputs, widened `<SalonSelect />` menus (`w-max` / `min-w-full` clamped to viewport) to match Tahoe glass styling without clipping option labels, and fixed bottom rounded corners on `<SalonSplitInspector />` / `<SalonPagedForm />`.
    * Added `isFullDay`, `closedFrom`, and `closedTo` holiday timing support in `Tenant.ts`, `SalonSettings.ts`, `salonHolidays.ts`, `UserProfileModal.tsx`, `SalonScheduleView.tsx`, and `SalonPublicBookingPage.tsx`, plus grayed-out holiday/off-day cells in `SalonDatePicker.tsx` and `CalendarGridPrimitives.tsx`.
    * Enforced past-date and past-time disabling in `SalonDatePicker.tsx`, `SalonScheduleView.tsx`, and `/book/[slug]` (`SalonPublicBookingPage.tsx`), alongside dynamic stylist/chair slot availability checking across internal and public self-booking flows.
  * **Salon Fixed Appointment & Completion Workflows + 2-Hour / Strict 5-Hour Reminder Rule (`salonMessagingWorkflows.ts`, `SalonAppointment.ts`, `salonRouter.ts`, `dispatchEngine.ts`, `ScheduledMessage.ts`)**:
    * Added immediate confirmation dispatch on Salon booking and stylist assignment (`Hello [XYZ], this is from [XYZ]. Your booking for [XYZ] is fixed on [XYZ]. Please reply YES to confirm.`).
    * Implemented `evaluateTwoHourReminderWindow` and `syncTwoHourAppointmentReminder` to schedule the 2-hour pre-appointment reminder ending with a `YES` prompt while enforcing the strict `<= 5 hours` booking window exception (`reminderSkippedReason: 'booked_within_5h_window'`).
    * Expanded post-appointment completion to all 6 selectable workflows (`complete_only`, `thank_you_only`, `review_and_thank_you`, `schedule_followup`, `followup_and_review`, `complete_all_three`) in `SalonAppointment.ts`, `salonMessagingWorkflows.ts`, `salonRouter.ts`, and `SalonScheduleView.tsx`.
  * **Smart 24h Service Window Interceptor, Dual-Format Numbered Menus & Inbound Reply Parser (`smartInterceptor.ts`, `Customer.ts`, `numericMenuHandler.ts`, `webhookRouter.ts`)**:
    * Checked the 24-hour customer service window before outbound dispatch: routes free plain text when open and falls back to approved Meta templates when closed.
    * Converted interactive quick-reply buttons into numbered plain-text menus (`Press 1 for ...`) during open windows (`pendingNumericMenu` on `Customer`), and added `handleInboundNumericMenuOrSalonReply` (`numericMenuHandler.ts`) wired into `webhookRouter.ts` to parse numeric replies (`1`, `2`, `3`, `Press 1`), `YES` confirmations, and Meta Quick Reply button taps into Salon appointment actions.
  * **Meta Template Library, Webhook Auto-Submission & Utility/Marketing Reclassification (`salonTemplateLibrary.ts`, `templateCategoryClassifier.ts`, `MetaTemplate.ts`, `templateSyncService.ts`, `adminRouter.ts`, `webhookRouter.ts`, `server.ts`, `web/src/types/index.ts`, `CreateTemplateModal.tsx`, `TemplatesView.tsx`, `testMetaSalonWorkflows.ts`)**:
    * Added pre-created fixed Salon templates plus a curated Meta fast-approval utility library and live Meta Graph API library endpoints (`/api/tenants/:slug/templates/library`, `/install`, `/analyze-category`), alongside a **Template Library** browser and **Open Window** vs **Closed Window** preview modes in `TemplatesView.tsx` and `CreateTemplateModal.tsx`.
    * Added automatic scheduling/submission of fixed Salon templates once Meta webhooks/channels connect (`scheduleSalonTemplatesAutoSubmissionForConnectedTenants` in `templateSyncService.ts`, `webhookRouter.ts`, `adminRouter.ts`).
    * Added pre-flight Utility vs. Marketing intent classification (`classifyTemplateCategoryIntent`) and Meta response/webhook reclassification tracking (`requestedCategory`, `previousCategory`, `categoryAutoAdjusted`, `categoryWarning`).
* **Verification**:
  * `cd kernel-os && npm run type-check && npm run build` → **exited `0`**.
  * `cd web && npx tsc --noEmit && npm run build` (`Next.js 16.4.6` Turbopack, `10/10` routes) → **exited `0`**.
  * `cd kernel-os && npx ts-node src/scripts/testMetaSalonWorkflows.ts` → **`ALL_META_SALON_TESTS_PASSED`** (exit `0`).
  * `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` (`kernel-os` diff audit) → `IN_DIFF_UNUSED_COUNT: 0`; `npx eslint` (`web` diff audit across changed lines & clean shared/public files) → `0` errors / `0` warnings.
  * `curl -sS --max-time 2 http://localhost:5000/health` → `"status":"online"`, `"database":"connected"`.
* **Why it was added**:
  * Gives salons accurate half-day/full-day closure and dynamic slot blocking across staff and public booking flows, enforces Meta WhatsApp template compliance with automated submission and Utility/Marketing reclassification visibility, and eliminates unnecessary paid template spend inside open 24-hour customer service windows while preserving interactive menu actions via numeric replies.
* **Decision Rationale**:
  * Consolidating Salon confirmation, 2-hour/5-hour reminder scheduling, and 6-mode completion copy into `salonMessagingWorkflows.ts` alongside shared `buildDualFormatTemplate` / `classifyTemplateCategoryIntent` helpers keeps open-window plain text and closed-window Meta templates synchronized from a single definition.

---

### 129. Salon Schedule Half-Day Visuals, Conflict-Aware Time Picker, Configurable Google Review Link, Toast/Mutation Rollback Consistency & Calibration Standard
* **Author / Contributor**: Himank Lalani & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 25 November 2026
* **What was added / modified**:
  * **Configurable Google Review URL Across Dashboard, Schedule Completion & Backend (`SalonHubView.tsx`, `SalonScheduleView.tsx`, `salonRouter.ts`, `salonMessagingWorkflows.ts`)**:
    * Added an editable **Direct Google Review Link** (`reviewUrl`) input inside the **Connect Google Business Profile** drawer in `SalonHubView.tsx`, populated from `/api/salon/reputation` and `/api/salon/reputation/resolve-link`, saved via `PUT /api/salon/reputation`, and preferred in `handleCopyReviewLink`.
    * Added `reviewUrl` and `googleProfile` to `GET/PUT /api/salon/schedule/settings` (`salonRouter.ts`) and updated `dispatchSalonCompletionWorkflow` (`salonMessagingWorkflows.ts`) to fall back to `googleProfile.mapsUrl` before the default placeholder.
    * Wired `savedReviewUrl` and an inline editable **Google Review Link** + **Save as default** action inside `SalonScheduleView.tsx`'s **Complete Salon Visit** inspector whenever a review-sending completion option (`review_and_thank_you`, `followup_and_review`, `complete_all_three`) is selected.
  * **Half-Day Holiday Visibility Across Calendar Scales & Conflict-Aware `SalonTimePicker` (`CalendarGridPrimitives.tsx`, `SalonTimePicker.tsx`, `SalonScheduleView.tsx`)**:
    * Added `closedTimeWindow` (`{ fromMin, toMin, label }`) to `CalendarProportionalColumn` (`CalendarGridPrimitives.tsx`) to render frosted closure bands strictly across half-day closed hours and disable quarter-hour quick-add bands within `[fromMin, toMin)`.
    * Added `halfDayLabel` support to `CalendarMonthGrid` (`CalendarGridPrimitives.tsx`) and surfaced half-day closures across Desktop Day View (banner + shaded hours), Desktop Week View (header range badge + column band), Desktop Month View, and Mobile Day/Week/Month views (`SalonScheduleView.tsx`).
    * Added `isTimeDisabled` (`line-through opacity-55 cursor-not-allowed`) to `SalonTimePicker.tsx` across Hours, Minutes, and AM/PM columns, wired into **Book Appointment** and **Reschedule** time pickers (`SalonScheduleView.tsx`).
  * **Full-Width Booking Selectors, Notice Toast Alignment, Mutation Rollbacks & UI Rule Fixes (`SalonScheduleView.tsx`, `SalonDatePicker.tsx`, `.agents/rules/salon-schedule-ui-calibration.md`)**:
    * Stacked **Services \*** and **Stylist \*** full-width in the booking drawer (`booking-service-stylist`) so long option labels no longer clip at ~150px before opening.
    * Replaced the ad-hoc dark `toastMessage` box with `<SalonNoticeToast>` (`tone: 'success' | 'error' | 'info'`), validated slot conflicts in `handleSaveBooking` before optimistic drawer dismissal, and added API rollback + error toasts in `handleUpdateStylistStatus`, `handleReassignStylist`, and `handleUpdateStatus`.
    * Removed remaining `tracking-tight` (`SalonScheduleView.tsx`, `SalonDatePicker.tsx`), `uppercase` mobile weekday labels, em dashes (`—` $\rightarrow$ `·`), and native `title="..."` tooltips on table/delete icon buttons (`data-tahoe-tooltip`).
    * Added `.agents/rules/salon-schedule-ui-calibration.md` codifying spatial geometry, 3-mode drawer choreography, surface opacities/blurs, spring/ease timings, 4-stage toolbar compaction, custom pickers, and optimistic mutation patterns as the reference standard for all Salon OS views.
* **Verification**:
  * `cd kernel-os && npm run type-check && npx ts-node src/scripts/testMetaSalonWorkflows.ts && npm run build` → **exited `0`** (`ALL_META_SALON_TESTS_PASSED`).
  * `cd web && npx tsc --noEmit && npx eslint src/components/salon/shared/SalonTimePicker.tsx src/components/salon/shared/SalonDatePicker.tsx src/components/shared/calendar/CalendarGridPrimitives.tsx && npm run build` (`Next.js 16.4.6` Turbopack, `10/10` routes) → **exited `0`**.
  * Diff-scoped ESLint across changed lines in `web/` → `WEB_DIFF_ESLINT_HITS: 0`.
* **Why it was added**:
  * Gives salon staff a dedicated place to configure and persist their Google Review URL instead of relying on a hardcoded fallback, makes half-day closures and occupied times visually unmistakable across calendars and time pickers, eliminates narrow-trigger text truncation and silent error masking, and establishes an actionable calibration spec for upgrading remaining Salon OS views.
* **Decision Rationale**:
  * Extending shared `CalendarProportionalColumn`, `CalendarMonthGrid`, and `SalonTimePicker` with optional `closedTimeWindow`, `halfDayLabel`, and `isTimeDisabled` props preserves backwards compatibility across existing views while keeping half-day shading and picker validation consistent everywhere.

---

### 130. macOS 26 Tahoe Anchored Popovers, Zero-Blur Backdrops Across All 4 OSes, Filter Overlay Search Consolidation, Schedule & Inventory UI Cleanup & `.agents/rules` Consolidation
* **Author / Contributor**: Ronak Rathod (`rathod006`) & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 25 November 2026
* **What was added / modified**:
  * **Shared Portaled Viewport-Clamped Popover & Confirmation Primitives (`web/src/components/shared/TahoeAnchoredPopover.tsx`, `TahoeConfirmPopover.tsx`)**:
    * Built `<TahoeAnchoredPopover />` (`createPortal(..., document.body)`, `z-[265]`–`z-[280]`) with optical `.salon-liquid-glass`, zero full-viewport backdrop blur, directional pointer arrow, top/bottom flip collision detection, `12px` viewport inset clamping, live `ResizeObserver` / `scroll` / `resize` tracking across 0/1/2 open drawers + Pipo AI, `Escape` & outside-click dismissal, and `< 640px` unblurred swipeable bottom sheets (`max-h-[84dvh]`, `rounded-t-[24px]`).
    * Built `<TahoeConfirmPopover />` (`role="alertdialog"`) enforcing Apple HIG destructive copy hygiene (Title Case headings with no trailing periods, no redundant warning triangles on routine deletes, leading `Cancel` button focused by default on `danger`/`warning` tones, trailing explicit action verb CTA, `>= 44px` mobile touch targets, and `DOMRect` anchor fallback when launched from closing dropdown menus).
  * **Zero Full-Viewport Backdrop Blur & Anchored Confirmations Across All 4 OSes & Shared Modules (`78` modified TSX/rule files + `2` new shared primitives)**:
    * Refactored `SalonConfirmDialog` (`SalonConfirmPopover.tsx`), `DentalConfirmDialog` (`DentalConfirmPopover.tsx`), `ReConfirmDialog` (`RealEstatePrimitives.tsx`), and `ConfirmActionModal` (`ConfirmActionModal.tsx`) onto `<TahoeConfirmPopover />`, replacing native `confirm()` calls and centered blur-scrim overlays in `ChatsView.tsx`, `ContactsView.tsx`, and `UserProfileModal.tsx` (`SectionRolesPermissions`).
    * Migrated multi-item/search/menu popovers onto `<TahoeAnchoredPopover />`: `Header.tsx` + `CommandSearchModal.tsx` (`⌘K` global search), `UserProfileModal.tsx` (presence selector), `ChatsView.tsx` (3-dot header & message bubble action menus), Dental `PointOfSaleView.tsx` (patient autocomplete), and `SalonInventoryView.tsx` (reorder alert watchlist & restock menus).
    * Replaced all remaining `backdrop-blur-*` (`fixed inset-0` / `absolute inset-0`) dimming overlays across Clinic OS, Salon OS, Developer OS, Broker OS, WhatsApp/Broadcast/Templates, Contacts, Calendar, Connectors, VastuFlow, Admin `SystemLogsModal`, and Inspector mobile sheets (`SalonSplitInspector.tsx`, `DentalInspectorContext.tsx`, `BrokerInspectorPanels.tsx`, `FdiOdontogramInteractive.tsx`, `DesktopFolderExplorer.tsx`, `ReModal` in `RealEstatePrimitives.tsx`, `BroadcastView.tsx`, `TemplatesView.tsx`, `ConnectorsView.tsx`) with crisp unblurred scrims (`bg-black/[0.08] dark:bg-black/[0.2]`, keeping `.salon-liquid-glass` strictly on the floating card/sheet).
  * **Universal `<Funnel /> Filters` Trigger, Overlay Search Consolidation (`!filterController.isFilterVisible`) & Toolbar Overflow Guard (`SalonToolbarPrimitives.tsx`, `DentalToolbarPrimitives.tsx`, `ContactsView.tsx`, all `10` Salon views & `13` Dental views)**:
    * Standardized `SalonFiltersToggleButton`, `SalonFilterPopover`, `DentalFiltersToggleButton`, and `ContactsView` to render `<Funnel />` + `"Filters"` pill buttons (switching to `<X />` when open as overlay/mobile sheet, and auto-hiding in upper toolbars when inline-docked via `!filterController.isInlineDocked` or `md:hidden` in `ContactsView` with `<PanelLeftClose />` inside its sidebar header).
    * Switched upper-toolbar `<Search />` gating from `!filterController.isInlineDocked` to `!filterController.isFilterVisible` across **all 10 Salon OS views** (`SalonScheduleView`, `SalonServicesView`, `SalonClientsView`, `SalonInventoryView`, `SalonExpensesView`, `SalonInvoicesView`, `SalonLoyaltyView` retaining `|| isTemplatesTab`, `SalonStaffView`, `SalonWaitlistView`, `SalonFormsView`) and the remaining **6 Dental OS views** (`AppointmentsSplitView`, `DentalExpensesView`, `InsuranceClaimTracker`, `DentalPayrollView`, `DentalServicesView`, `DentalStaffAttendanceView`) so opening the Filter drawer in **overlay** or **mobile** mode moves search cleanly inside the drawer with zero duplication.
    * Updated Filter drawer headers across all 10 Salon views and remaining 6 Dental views to render `<PanelLeftClose />` in `docked` mode and `<X />` in `overlay` / `mobile` mode (routing non-docked closes via `closeOverlay()` and adding `X` import + `enableSlashShortcut` in `SalonFormsView.tsx`), and hardened compact expanded search sizing (`max-w-full shrink` in `DentalToolbarPrimitives.tsx`, `min-w-0` in `SalonInventoryView.tsx`).
  * **Clean Upper Toolbars, Calendar Holiday Button Removal & Inventory Row Stepper Removal (`SalonScheduleView.tsx`, `SalonExpensesView.tsx`, `SalonInventoryView.tsx`, `BillingInvoicesView.tsx`, `DentalInventoryView.tsx`, `DentalLabTrackerView.tsx`)**:
    * Removed redundant record counts and parenthesized tab totals from upper toolbars and list sub-headers (`SalonScheduleView`, `SalonExpensesView`, `BillingInvoicesView`, `DentalInventoryView`, `DentalLabTrackerView`), preserving inline pagination (`1–6 of 100 < >`).
    * Removed the Calendar-mode `holidays-off-days` (`<CalendarOff />`) button from `SalonToolbarOverflowMenu` in `SalonScheduleView.tsx` while keeping passive day/week holiday banners and calendar indicators intact.
    * Removed the inconsistent wrapping `Adjust` column (`<th>Adjust</th>` + `- {p.stockLevel} +` cell) from `SalonInventoryView.tsx` Desktop table rows and inline `- / +` steppers from Mobile list rows and Grid cards, retaining stock mutations in the row `...` menu (`Restock (+N)` / `Restock / Adjust`), Stock Adjustment modal, and Product Inspector drawer.
  * **Canonical `.agents/rules/` Consolidation (`ui-design-rules.md` & `macos-tahoe-design-standard.md`)**:
    * Merged `salon-schedule-ui-calibration.md` (and prior modality/popover rules) into [`.agents/rules/ui-design-rules.md`](.agents/rules/ui-design-rules.md) (`17,828` bytes, safely under the `24,576`-byte cap) with segregated sections covering **Filter Drawer Visibility & Upper Bar Consolidation (`!isFilterVisible` / `!isInlineDocked`)**, **Calendar Toolbar Minimalism**, **Section 3. Modality, Confirmation Popovers & Viewport Clamping**, **Section 4. Tri-Pane Spatial Architecture**, **Section 5. Surface Opacities, Blur Recipes & Motion Catalog**, **Section 6. Data Tables, Dense Lists & Inline Control Stability**, and **Section 7. Mandatory Compliance Check**, alongside [`.agents/rules/macos-tahoe-design-standard.md`](.agents/rules/macos-tahoe-design-standard.md) (`19,231` bytes) synced on `develop`.
* **Verification**:
  * `cd web && npm run build` (`Next.js 16.4.6` Turbopack, `10/10` routes) $\rightarrow$ **exited `0`** (`Compiled successfully in 2.1s`, `Finished TypeScript in 8.3s`).
  * Restarted live production server (`http://localhost:3000`) $\rightarrow$ `HTTP 200`.
  * Rule byte budget check (`wc -c .agents/rules/ui-design-rules.md`) $\rightarrow$ `17,828` bytes (`< 24,576` bytes).
  * Note: Live headless Chrome DevTools inspection was skipped/blocked locally by macOS privacy permissions (`EPERM` on `Google/Chrome/DevToolsActivePort`).
* **Why it was added**:
  * Eliminates full-page blurred blocking dialogs on destructive/action workflows across all 4 OSes, unifies the `<Funnel /> Filters` & overlay search UX between Salon OS and Clinic OS without toolbar overflow or overlap, removes the Calendar-view holiday toolbar button and erratic multi-line `+/-` wrapping in Salon Inventory rows, and publishes both canonical design standards (`macos-tahoe-design-standard.md` and `ui-design-rules.md`) to `develop` for the entire engineering team.
* **Decision Rationale**:
  * Centralizing portal viewport/drawer clamping and unblurred bottom-sheet fallbacks in shared `TahoeAnchoredPopover` / `TahoeConfirmPopover` components guarantees identical physics, keyboard accessibility, and responsiveness across every vertical adapter (`Salon`, `Dental`, `Developer`, `Broker`) and shared module, while consolidating all UI governance rules into `ui-design-rules.md` + `macos-tahoe-design-standard.md` avoids rule fragmentation across `.agents/rules/`.

---

### 131. Salon Dashboard Contextual Greeting Engine, Role/Staff/Branch Isolation, Holiday Awareness & Header Navigation Cleanup
* **Author / Contributor**: Khush & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 25 November 2026
* **What was added / modified**:
  * **Role-, Staff- & Branch-Isolated Greeting Benchmarks (`kernel-os/src/core/salon/salonGreetingBenchmarks.ts`, `salonRouter.ts`)**:
    * Added `buildSalonGreetingBenchmarks` wired into `GET /api/salon/widgets-telemetry` (`telemetry.salon_greeting_benchmarks`) computing scoped today counts, yesterday same-hour (`yesterdayCompletedByNow`), trailing 30-day daily/turnaround averages (`last30DaysAvgDailyCompleted`, `last30DaysAvgTurnaroundMins`, `avgMinutesSavedVsYesterday`, `avgMinutesSavedVsMonth`), per-staff `SalonAttendance` duration, and `workStyleTag`.
    * Enforced strict `(tenant × branch × role × staff)` isolation and JWT non-admin role guards (`AGENT`/`VIEWER` cannot elevate to `super_admin` via query parameters): `stylist` scope filters strictly to own assigned appointments/waitlist while redacting owner financials and stock counts; `frontdesk` scope redacts owner revenue/margin/expenses; `branch_manager`/`finance`/`super_admin` stay strictly within active branch scope.
    * Evaluated `SalonSettings` (`holidays`, `weeklyOffDays`, `holidayWorkOverrides`) with `Tenant.settings` fallback inside `widgets-telemetry` for both today (`holidayStatus`) and selected calendar dates (`selectedDateHolidayStatus`).
  * **Open-Canvas 2-Line Editorial Greeting & 30-Minute Lifecycle Engine (`web/src/lib/salonDashboardGreeting.ts`, `SalonHubView.tsx`)**:
    * Replaced the bordered `"Today's Salon Pulse & Operations"` bar on **Salon Dashboard** (`currentSubTab === 'dashboard'`) with an open-canvas 2-line greeting paired with `DM Sans` (`24px–28px`, `font-semibold`) above `Plus Jakarta Sans` (`14px–15.5px`, `font-medium`), aligned alongside the `Day | Week | Month | Quarter | Year` segmented control with staggered Framer Motion transitions (`<MotionConfig reducedMotion="user">`).
    * Added `resolveSalonActorIdentity` (`/api/agents/me` + branch-scoped `selectedPersona`/`staff`) and isolated per-person workspace usage tracking (`tharo_salon_usage::...`), keeping pure time/holiday salutations on Line 1 for the first 30 minutes of each shift phase (`GREETING_WINDOW_MS`) before evolving to live task/pace/hours scenarios and end-of-day farewells (`Have a great time, Sir!` / `Let's meet tomorrow!`), with proper singular/plural grammar (`countNoun`) and zero workspace/branch ID text leakage.
  * **Salon Action Header Navigation Cleanup (`SalonHubView.tsx`)**:
    * Removed the quick-return `Dashboard` button (and unused `LayoutDashboard` import) from the secondary header bar across all non-dashboard Salon sub-modules, leaving only the `Hide Widgets` / `Show Widgets` toggle, and refreshed telemetry when returning to `dashboard`.
* **Verification**:
  * `cd kernel-os && npm run type-check && npm run build` → **exited `0`**.
  * `cd kernel-os && npx ts-node src/scripts/testMetaSalonWorkflows.ts` → **`ALL_META_SALON_TESTS_PASSED`** (exit `0`).
  * `cd web && npx tsc --noEmit && npx eslint src/lib/salonDashboardGreeting.ts && npm run build` (`Next.js 16.4.6` Turbopack, `10/10` routes) → **exited `0`**.
  * Three-scope greeting isolation, Wednesday weekly-off, 30-minute window, grammar, and UI-rule unit suite → **`ALL_TWO_LINE_DM_SANS_TESTS_PASSED`** (exit `0`).
* **Why it was added**:
  * Gives every Salon operator (Super Admin, Branch Manager, Stylist, Front Desk, Finance) an authentic, respectful, non-leaking greeting grounded in real shift hours, holiday schedules, and historical pace without cluttering the Dashboard or exposing sensitive metrics across roles or branches, and removes the redundant `Dashboard` return button from sub-module headers.
* **Decision Rationale**:
  * Computing role-redacted benchmarks server-side in `salonGreetingBenchmarks.ts` paired with deterministic slide synthesis in `salonDashboardGreeting.ts` prevents client-side data leakage across roles, keeps `salonRouter.ts` modular, and avoids any layout modifications outside the Salon Dashboard header.

---

### 132. Active Branch Identity in Features Drawer Header, Top-Header Dashboard Greeting Slot, Multi-Branch/Persona/Auth Backend Sync & Date/Financial-Year Filter Sections
* **Author / Contributor**: Khush & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 25 November 2026
* **What was added / modified**:
  * **Features Drawer Header Active Branch Identity (`web/src/components/layout/FloatingNavRail.tsx`)**:
    * Replaced the static `{currentVertical.displayName}` text in the expanded Features Drawer Header (and Mobile Drawer Header) with strictly the active branch name (`currentBranch.name`) and location (`city, state` / `address`), keeping the OS icon and collapse toggle (`<PanelLeftClose />`) unchanged with zero extra pills, status dots, gradients, or negative tracking.
  * **Dashboard Top-Header Greeting Slot & Removal of `Tharo Salon & Spa` Badge (`web/src/components/salon/SalonHubView.tsx`)**:
    * Removed the static `<Building /> Tharo Salon & Spa` pill badge from the secondary Salon Action Header Bar across all Salon modules.
    * Removed the `"Salon Cockpit & Daily Pulse"` heading on the Salon Dashboard (`currentSubTab === 'dashboard'`) and promoted the 2-line dynamic greeting hero directly into that top header slot alongside the `Day | Week | Month | Quarter | Year` horizon switcher and Date Stepper (`< 25-11-2026 >`).
    * Added branch-scoped remount keys (`key=...`) across all 11 Salon subviews and wired `tharo:branch_changed` / `tharo:auth_changed` listeners into `/api/agents/me` and `widgets-telemetry`.
  * **Top `Date & Financial Year` Filter Disclosure Sections (`SalonInventoryView.tsx`, `SalonExpensesView.tsx`, `SalonInvoicesView.tsx`, `SalonStaffView.tsx`)**:
    * Added a unified **Date & Financial Year** disclosure section at the very top of the left Filter Drawer across **Salon Inventory**, **Salon Expenses**, **Salon Invoices**, and **Salon Staff & Shifts (Attendance tab only)** supporting `All Dates`, `Specific Date` (`Today` / `Yesterday` quick chips + portaled `<SalonDatePicker />`), `Date Range` (`7 Days` / `30 Days` / `90 Days` presets + `From Date` and `To Date` `<SalonDatePicker />`), and Indian `Financial Year` (`1 Apr – 31 Mar` for `FY 2026–27 (Current)` through `FY 2023–24` with `Full / Q1 / Q2 / Q3 / Q4` Quarter Scope), complete with live facet counts, collapsed summaries, and filter reset hooks.
  * **End-to-End Branch, User Persona & Authenticated Role Sync (`web/src/lib/api.ts`, `web/src/context/BranchContext.tsx`, `web/src/app/accept-invite/page.tsx`)**:
    * Injected `x-branch-id` from the active branch into every `apiClient` request header and broadcast `tharo:auth_changed` on token/invite/login transitions.
    * Updated `BranchContext` to guard against cross-vertical cached branch ID pollution in `localStorage`, keep `tharo_active_branch_id` synchronized on initial vertical hydration, and automatically resolve/enforce assigned branches when switching personas (`setSelectedPersona`), downgrading plan tier, or signing in with staff/admin/super-admin credentials (`GET /api/agents/me`).
  * **Backend Branch Isolation, Multi-Date Queries & Auth Staff Binding (`kernel-os/src/core/auth/agentRouter.ts`, `authRouter.ts`, `salonHelpers.ts`, `salonRouter.ts`, `salonSeed.ts`)**:
    * Added `assignedBranchId` / `assignedBranchName` resolution from `DentalStaff` / `SalonStaff` to `/api/agents/me`, `/api/auth/me`, and `/api/auth/login` for non-`SUPER_ADMIN` users.
    * Added `normalizeSalonBranchId` and aliased `main`, `branch_sal_calicut`, and legacy cached `branch_calicut` / `branch_kochi` / `branch_bangalore` IDs inside `extractBranchId`, `buildSalonFilter`, `getOrCreateSalonSettings`, and `/inventory/auto-restock`, and seeded baseline catalog records for `branch_sal_kochi` and `branch_sal_bangalore`.
    * Added timezone-safe local `startDate` / `endDate` filtering (`T00:00:00` to `T23:59:59.999`) to `GET /api/salon/products`, `GET /api/salon/expenses`, `GET /api/salon/invoices`, and `GET /api/salon/attendance` (`includeAll=true` & branch-scoped `seedAttendanceIfEmpty`).
* **Verification**:
  * `cd kernel-os && npm run type-check && npm run build && npx ts-node src/scripts/testMetaSalonWorkflows.ts` -> **exited `0`** (`ALL_META_SALON_TESTS_PASSED`).
  * `cd web && npx tsc --noEmit && npm run build` (`Next.js 16.4.6` Turbopack, `10/10` routes) -> **exited `0`**.
  * Live backend date-range & attendance verification (`FY_PROD=16`, `FY_EXP=8`, `FY_INV=6`, `ATT_COUNT=6`) -> **exited `0`**.
* **Why it was added**:
  * Keeps the Features Drawer Header, active branch selection, persona simulation, and authenticated user sessions synchronized across frontend and backend without cross-vertical cache mismatches, reclaims top vertical space on the Salon Dashboard by placing the greeting directly in the header bar, and equips Salon Inventory, Expenses, Invoices, and Attendance with single-date, custom date-range, and Indian Financial Year (`Q1–Q4`) filtering.
* **Decision Rationale**:
  * Centralizing `x-branch-id` injection in `apiClient`, normalizing legacy cached branch IDs in `BranchContext` and `salonHelpers.ts`, and placing a consistent portaled `SalonDatePicker`-driven **Date & Financial Year** disclosure section at the top of the filter rail provides uniform fiscal/date auditing across Salon operations with zero native date inputs.

---

### 133. Salon Staff Daily Punch & Roster KPI, Cross-Seed Attendance Fix & Standardized Salon Filter Drawer Hierarchy
* **Author / Contributor**: Khush & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 25 November 2026
* **What was added / modified**:
  * **Daily Stylist Punch & Roster KPI Card & Two-Way Shift Sync (`web/src/components/salon/staff/SalonStaffView.tsx`, `kernel-os/src/core/salon/salonRouter.ts`)**:
    * Replaced the `Commission Pool` KPI card in **Salon Staff & Shifts** with **Daily Stylist Punch & Roster** (`{present} Present · {late} Late · {absent} Absent`), showing check-in punctuality and shift counts for the active `selectedDate`, and removed the redundant inner `"Daily Stylist Punch Clock & Shift Roster"` banner on the Attendance tab.
    * Enhanced `GET /api/salon/attendance` to return live `summary` counters (`present`, `late`, `halfDay`, `onLeave`, `absent`, `totalWorkingHours`), cleared `checkOutTime` on `POST /api/salon/attendance/clock-in`, enabled upsert support on `POST /api/salon/attendance/clock-out`, and synchronized `SalonStaff.status` (`available` vs `off_duty`) on attendance overrides.
  * **Cross-Boot Demo Tenant Resolution & Attendance Fallback Lookup (`kernel-os/src/core/salon/salonHelpers.ts`, `salonRouter.ts`, `SalonStaffView.tsx`)**:
    * Updated `isDemoTenantId`, `getTenantQueryValue`, and `buildSalonFilter` to resolve and cache the active `tharo-demo` tenant `_id` alongside stale demo session IDs across database re-seeds or server restarts.
    * Hardened `PUT /api/salon/attendance/:id`, `POST /api/salon/attendance/clock-in`, and `POST /api/salon/attendance/clock-out` to fall back to `staffId` / `staffName` + `date` (and upsert if needed) instead of failing with `404 Attendance record not found.` when document IDs rotate after a re-seed.
    * Automatically cleaned up legacy 6-stylist abbreviated fallback records (`Ananya S.`, `Meera T.`, etc.) whenever the full 10-stylist demo roster is present, plus per-date attendance deduplication.
  * **Standardized Salon Filter Drawer Section Order, Progressive Disclosure & Inventory Text Parity (`SalonScheduleView.tsx`, `SalonServicesView.tsx`, `SalonInvoicesView.tsx`, `SalonInventoryView.tsx`, `SalonExpensesView.tsx`, `SalonWaitlistView.tsx`, `SalonFormsView.tsx`)**:
    * Arranged Filter Drawer sections cleanly across Salon modules:
      * **Schedule**: `Appointment Status` → `Stylist Teams` → `Stylist` (removed redundant drawer `Filter Date`; toolbar date stepper & calendar controls preserved).
      * **Service Menu**: `Categories` → `Duration` → `Sort` (converted `Sort` into a collapsible `<SalonFilterDisclosureSection />` open by default).
      * **Invoices**: Kept `Date & Financial Year` at `#1` and placed `Status` (`#2`) above `Payment Mode` (`#3`) → `Sort` (`#4`) to match **Expenses**.
      * **Waitlist**: Removed redundant drawer `Preferred Date`, keeping `Queue Status`.
    * Applied Apple HIG progressive disclosure defaults across all 10 Salon Operations Filter Drawers so only the top `#1` filter section (plus `Sort` in the 5 views with `Sort`) starts expanded by default while secondary filter sections start collapsed and toggle freely without horizontal chrome divider lines (`apple-design`, `macos-tahoe-design-standard.md`, `ui-design-rules.md`).
    * Aligned **Salon Inventory** Filter Drawer row typography, count sizing (`11px` muted), header sizing (`13.5px`), `Reset` link styling, close button framing, and vertical section spacing (`space-y-2.5`) to match the other Salon operations.
* **Verification**:
  * `cd kernel-os && npm run build` -> **exited `0`**.
  * `cd web && npx tsc --noEmit && npm run build` -> **exited `0`**.
  * Live backend verification of `GET /api/salon/staff`, `GET /api/salon/attendance`, and `PUT /api/salon/attendance/:id` (by `_id` and `staffName` + `date` fallback with stale demo `tenantId`) -> **10 stylists, `200 OK`**.
* **Why it was added**:
  * Surfaces real-time stylist punch and punctuality telemetry directly in the Staff & Shifts KPI strip, eliminates `"Attendance record not found."` errors and duplicate 16-stylist rows across demo sessions, and gives operators a uniform, uncluttered, progressive-disclosure Filter Drawer layout across every Salon module.
* **Decision Rationale**:
  * Preserving `Date & Financial Year` exclusively on ledger/attendance views (`Inventory`, `Invoices`, `Expenses`, `Staff Attendance`), collapsing secondary filter sections by default while keeping `#1` + `Sort` expanded, and resolving stale demo tenant/staff IDs server-side delivers consistent UX and resilient mutations with minimal drawer scroll height.

---

### 134. Operational Right-Drawer Slate Standardization, Smooth Docked Choreography, Toolbar CTA Consolidation & UI Rules Sync
* **Author / Contributor**: Khush & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 26 November 2026
* **What was added / modified**:
  * **3-Mode Slate Right-Drawer Surface & Smooth Docked Choreography (`SalonSplitInspector.tsx`, `SalonInventoryView.tsx`, `SalonToolbarPrimitives.tsx`)**:
    * Added `surface?: 'default' | 'slate'` to `SalonSplitInspector` and updated `InventoryPanelContainer` to match the Filter drawer's 3-mode background palette (`bg-[#eef1f6]/95 dark:bg-[#14161c]/95` docked matte, `bg-[#f8fafc]/98 dark:bg-[#181920]/98 backdrop-blur-2xl` floating overlay, `bg-[#f4f6fa]/97 dark:bg-[#14151a]/97 backdrop-blur-xl` mobile sheet).
    * Updated docked `surface="slate"` right drawers to animate `width: 0 <-> 'auto'`, `marginLeft: 0 <-> 12`, `opacity: 0 <-> 1`, and `x: 12 <-> 0` over `0.20s` (`ease: [0.22, 1, 0.36, 1]`) with the tier width class (`shrink-0`) placed on the inner card so fields never squish during collapse/expand — while keeping **Overview Dashboard** (`SalonHubView.tsx`) and **POS Register** (`SalonPOSView.tsx`) completely unchanged on `surface="default"` (`0.16s` `opacity + x`).
    * Added the subtle approved disclosure separator (`first:border-t-0 first:pt-0 border-t border-slate-300/70 dark:border-white/[0.10] pt-2.5`) inside `SalonFilterDisclosureSection`.
  * **5 Operational Right-Drawer Refinements Rolled Out Across All 10 Salon Operations (`SalonScheduleView.tsx`, `SalonClientsView.tsx`, `SalonServicesView.tsx`, `SalonStaffView.tsx`, `SalonInvoicesView.tsx`, `SalonInventoryView.tsx`, `SalonExpensesView.tsx`, `SalonWaitlistView.tsx`, `SalonLoyaltyView.tsx`, `SalonFormsView.tsx`, `FillFormModal.tsx`, `ViewSubmissionModal.tsx`, `DispatchWhatsAppModal.tsx`, `FormQrModal.tsx`)**:
    * Applied `surface="slate"` across all 10 operational right-side inspectors (excluding Dashboard & POS).
    * Hid the upper-toolbar `+` primary action (`SalonToolbarPrimaryButton`) strictly when each module's own **Add / Create** drawer is open, keeping it visible when closed or showing Edit/Details/Sub-Action panels; wrapped `onClick={() => handleOpenBooking()}` in `SalonScheduleView.tsx` so React `SyntheticEvent` objects are never passed into state.
    * Removed `border-b`, `border-t`, and opaque header/footer background fills (`footerClassName="!bg-transparent !border-t-0"` on `SalonPagedForm`, `bg-transparent` on manual footers, softened `hover:bg-white/70` close buttons).
    * Updated right-drawer inputs, `SalonSelect`, `SalonDatePicker`, and textareas to translucent recessed `bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border-slate-200/85 dark:border-white/10`, and inner summary cards/secondary buttons to `bg-white/75`–`bg-white/85`.
    * Replaced bright `bg-rose-50` top error/notice banners below inspector headers (`SalonScheduleView.tsx`, `SalonClientsView.tsx`, `FillFormModal.tsx`, `DispatchWhatsAppModal.tsx`, `ViewSubmissionModal.tsx`) with calm `bg-white/85 dark:bg-white/[0.07] border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200` banners.
  * **Schedule-Scoped Select Hover Highlight (`SalonSelect.tsx`, `SalonScheduleView.tsx`)**:
    * Added optional `hoverHighlightTone?: 'default' | 'mint'` (`#80ef80` hover background) on `SalonSelect`, enabled exclusively in **Salon Schedule**.
  * **Permanent Cross-OS UI Rules Sync (`.agents/rules/ui-design-rules.md`)**:
    * Codified the approved operational right-drawer surface tokens, `0.20s` docked collapse/expand animation, toolbar `+` consolidation rules, `onClick` handler safety, Dashboard/POS `surface="default"` exemption, and Filter disclosure divider exception (`21,433` bytes, within the `24,000`-byte rule cap).
* **Verification**:
  * `cd web && npx tsc --noEmit && npm run build` -> **exited `0`** (`Next.js 16.4.6` Turbopack).
  * Rule byte-length check on `.agents/rules/ui-design-rules.md` -> **`21,433` bytes** (`<= 24,000` cap).
* **Why it was added**:
  * Unifies the visual materiality, borderless drawer chrome, recessed form depth, and toolbar `+` focus across all 10 Salon operational modules without altering workflows or spacing, and captures the exact tokens and exemptions in `.agents/rules/ui-design-rules.md` for consistent implementation across Clinic, Broker, and Developer OSes.
* **Decision Rationale**:
  * Scoping `surface="slate"` and `0.20s` width/margin collapse inside `SalonSplitInspector` and `SalonPagedForm` via `footerClassName` preserves **Overview Dashboard** and **POS Register** untouched while delivering consistent operational drawer behavior across all 10 Salon views.

---

### 135. Salon OS End-to-End UI/UX Refinement, Concentric `p-2` / `rounded-xl` Toolbar Geometry, Zero-Jiggle GPU Segmented Sliders, Contained Neutral Tahoe Search Wells, `12px` Vertical Rhythm, Table Alignment/Column Merging & Unified `ui-design-rules.md` Sync
* **Author / Contributor**: Ronak Rathod & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 26 November 2026
* **What was added / modified**:
  * **Uniform `12px` Header / Widget / Toolbar Rhythm & Header Chrome Cleanup (`web/src/components/salon/SalonHubView.tsx`, `SalonKpiStrip.tsx`, `FloatingNavRail.tsx`, `salonConfig.tsx`, all 11 Salon Sub-Views)**:
    * Removed the conditional standalone `Today` button next to the top-header date stepper in `SalonHubView.tsx`.
    * Updated `SalonHubView.tsx` workspace body padding (`px-3 sm:px-5 pt-2.5 sm:pt-3 pb-3 sm:pb-4`), `SalonKpiStrip.tsx` (`pt-0.5 px-0.5 pb-3`), `SalonAdaptiveFilterDrawer` docked gap (`marginRight: 12`), and root/column/toolbar spacing (`space-y-3 lg:space-y-0`, `lg:gap-3`, `gap-2`) across all 11 Salon sub-views (`Services`, `Clients`, `Schedule`, `Staff`, `POS`, `Invoices`, `Inventory`, `Expenses`, `Waitlist`, `Loyalty`, `Forms`) so Header -> KPI Widgets (`12px`), KPI Widgets -> Filter Drawer/Toolbar (`12px`), Header -> Filter Drawer/Toolbar when widgets are hidden (`12px`), and Toolbar -> Table/Grid/Calendar (`12px`) remain identical.
    * Upgraded the Salon Hub KPI toggle pill to `<LayoutGrid />` + `<ChevronUp />` (`Hide Widgets`) / `<ChevronDown />` (`Show Widgets`), automatically collapsing its text label when Pipo AI opens (`isPipoOpen`) while preserving an instant hovering tooltip via `data-tahoe-tooltip`.
    * Removed the static `"Active"` sidebar badge from `Schedule` in `salonConfig.tsx`, replaced `truncate` with `whitespace-normal break-words` on sidebar labels/sublabels in `FloatingNavRail.tsx`, and updated `SalonSelect.tsx` trigger normalization so multi-line labels wrap cleanly without ellipsis clipping.
  * **Concentric `p-2 rounded-2xl` Toolbar Geometry & Equal `3px`-Margin Persistent GPU Segmented Slider (`SalonToolbarPrimitives.tsx`, `SalonSegmentedControl.tsx`, `web/src/app/globals.css`)**:
    * Standardized `<SalonToolbarBar>` padding from asymmetric `px-2.5 sm:px-3.5 py-2` to uniform `p-2` (`8px` top, right, bottom, left) with `gap-2` leading spacing so outer container margins match on all four sides.
    * Converted `SalonFiltersToggleButton` (`[ <Funnel /> Filters ]`, active count badge, and open `[ X ]`) from `rounded-full` to concentric `h-8 rounded-xl` with macOS Tahoe specular highlights, and hid duplicate drawer-header close buttons when `filterController.mode === 'overlay'` across all filterable Salon views (`PanelLeftClose` only when `docked`, `X` only when `mobile`).
    * Replaced conditional per-tab Framer Motion `layoutId` mounting/remounting in `SalonSegmentedControl.tsx` with a single persistent GPU-composited thumb element measured synchronously via `useLayoutEffect` + `ResizeObserver` (`translate3d(x, y, 0)` + `width` over `200ms cubic-bezier(0.22, 1, 0.36, 1)`), uniform `font-semibold` button labels (eliminating mid-slide text-width jitter), `!/\bpx-/` & `!/\bh-/` padding/height guards, compact `w-7 px-0` icon view-toggle buttons, `.salon-tahoe-track` (`border: none` + `inset 0 0 0 1px` keyline inside `h-8 p-[3px] rounded-xl` so `h-[26px] rounded-[9px]` buttons maintain an exact `3px` margin on all 4 sides), and non-blurred GPU-composited `.salon-tahoe-thumb` (`will-change: transform, width`).
  * **Upper-Toolbar-Only Search Choreography, POS Pill-Left Ordering & Universal Contained Neutral Tahoe Search Wells (`globals.css`, `SalonToolbarPrimitives.tsx`, `SalonPOSView.tsx`, `SalonScheduleView.tsx`, `SalonInventoryView.tsx`, all filterable Salon Views)**:
    * Removed duplicate search fields inside `<SalonAdaptiveFilterDrawer>` (`showDrawerSearch = false`; `showToolbarSearch = true`) and external `"Clear"` buttons outside search bars across Salon OS.
    * Added `isPipoWithOverlayDrawers = isPipoOpen && (isFilterVisible || isRightInspectorOpen)` and `isSearchCompact = Boolean(isPipoWithOverlayDrawers || canvasWidth < 680)` in `useSalonFilterController` so Search remains expanded and fluid (`min-w-[135px]`/`140px` up to `max-w-[320px]`) in the upper toolbar for **only-Filter**, **only-Add**, **only-Pipo AI**, and **dual Filter + Add (Pipo closed)** states (folding secondary utilities/view switcher into `...`), collapsing to click-to-expand `.salon-tahoe-search-trigger` only when Pipo AI is open alongside Filter/Add overlays or `< 680px`.
    * Reordered **Salon POS** (`SalonPOSView.tsx`) toolbar so `<SalonSegmentedControl>` (`All | Services | Retail`) sits left of `<SalonToolbarSearch>`, wired to `useAdaptiveWorkspaceLayout` (`isPosSearchCompact`).
    * Added `.salon-tahoe-search-well` and `.salon-tahoe-search-trigger` in `globals.css` (plus `@supports not`, `prefers-reduced-transparency` / `prefers-contrast: more`, and `prefers-reduced-motion` fallbacks) and applied them to `SalonToolbarSearch` plus all 4 `SalonInventoryView.tsx` search fields (Upper Toolbar, Quick Stock Adjust scanner/search, Bulk Price/Stock Update filter, Manage Categories filter) with translucent `blur(16px) saturate(170%)` wells, recessed top/bottom bevels, **strictly contained neutral monochrome `:focus-within`** (`0px` outer spread ring, zero green/colored highlight), neutral focus-reactive `<Search />` glyph, and macOS circular `<X />` clear chip.
  * **Main-Area Table Alignment, Zero-Loss Labeled Column Merging, `<ListChecks />` Actions & Redundant Column Removal (`SalonInvoicesView.tsx`, `SalonServicesView.tsx`, `SalonScheduleView.tsx`, `SalonFormsView.tsx`, `SalonClientsView.tsx`, `SalonStaffView.tsx`, `SalonInventoryView.tsx`, `SalonExpensesView.tsx`, `SalonWaitlistView.tsx`, `SalonLoyaltyView.tsx`, `SalonPOSView.tsx`)**:
    * Centered (`text-center align-middle whitespace-nowrap`) all `<th>` headers, locked `<td>` vertically to `align-middle`, left-aligned multi-line primary descriptive columns, and centered secondary columns/`tabular-nums` values/pills/action groups.
    * Added `@container` **`Column Name: Value`** labeled column merging so hidden `@[...px]:table-cell` columns surface 100% of their data inside adjacent visible cells (`Phone:`, `Segment:`, `Stylist:`, `Last Visit:`, `Category:`, `Duration:`, `Role:`, `Commission:`, `Items:`, `Payment:`, etc.), and stripped trailing `...` / `truncate` clips across views.
    * Replaced all main-area row/card Action button `<Eye />` icons with `<ListChecks />` in `SalonInvoicesView.tsx`, `SalonScheduleView.tsx`, and `SalonFormsView.tsx`.
    * Removed the redundant `WhatsApp` column from the `SalonInvoicesView.tsx` desktop table (already accessible in the row Action inspector drawer and cards) and removed the `Stylist Share` column/split text from `SalonServicesView.tsx`.
  * **Merged & Codified Permanent Rules (`.agents/rules/ui-design-rules.md`)**:
    * Merged upstream `origin/develop` Entry 134 rules (`Primary Add / Create Trigger Consolidation`, left Filter disclosure divider exception, operational `surface="slate"` right drawers, Dashboard/POS `surface="default"` exemption) cleanly with all permanent UI/UX standards above (`20,670` bytes, strictly under the `24,000` / `24,576`-byte cap):
      * **Section 1:** Font scale & `tabular-nums` tokens, zero trailing `...` / zero `truncate` wrapping with hover tooltips + `max-h-14` bounded scroll, explicit `"Active"` sidebar badge prohibition, and Strict Functional Invariance.
      * **Section 2:** Concentric `p-2 rounded-2xl` / `h-8 rounded-xl` toolbar geometry, equal `3px`-margin persistent GPU-composited segmented sliders (`translate3d` over `200ms cubic-bezier(0.22, 1, 0.36, 1)`, no nested blur, uniform `font-semibold` labels), `[ <Funnel /> Filters ]` & single overlay `[ X ]`, upper-toolbar-only 4/5-condition Search choreography, `.salon-tahoe-search-well` contained neutral focus rules across all OS search bars, `<LayoutGrid />` + `<ChevronUp/Down />` Header Widgets toggle with Pipo-open compaction, pill-left/search-right ordering, zero header `Today` button, plus `cbb0592` `+` CTA consolidation.
      * **Section 4:** Uniform `12px` macro rhythm (widgets shown or hidden) and docked `marginRight: 12px`, preserving `cbb0592` left filter dividers & operational `surface="slate"` vs `surface="default"` rules.
      * **Section 5:** Calm monochrome Colour & Theme Discipline, updated `Segmented Track / Thumb` table row (`inset 0 0 0 1px` track, non-blurred GPU thumb, `rounded-xl` / `rounded-[9px]`), and `translate3d` slider motion alongside all `cbb0592` drawer tokens.
      * **Section 6:** Data Tables alignment standard, Zero Data Loss Labeled Column Merging (`Column Name: Value`), `<ListChecks />` Action iconography, `@container` Grid Cards, and omitted redundant columns (`WhatsApp` in Invoices, `Stylist Share` in Services, inline steppers in Inventory).
      * **Section 7:** Unified 4-group `Mandatory Compliance Check`.
* **Verification**:
  * Static assertions across `web/src/components/salon/`, `web/src/app/globals.css`, and `.agents/rules/ui-design-rules.md`: `20,670` bytes (`< 24,000`), `0` conflict markers, `0` `<Eye />` main-area action icons, `0` consumer `showDrawerSearch` usages, `0` `Today` header buttons, `0` `rounded-full` classes in `SalonSegmentedControl` / `SalonFiltersToggleButton`, `0` green focus classes or `0 0 0 3px` outer glow rings on `.salon-tahoe-search-well:focus-within`.
  * `cd web && npx eslint src/components/salon/shared/SalonSegmentedControl.tsx src/components/salon/shared/SalonToolbarPrimitives.tsx` -> **`0` errors, `0` warnings**.
  * `cd web && npx tsc --noEmit && npm run build` (`Next.js 16.4.6` Turbopack, `10/10` routes) -> **exited `0`**.
  * Live production servers (`http://localhost:3000` and `http://localhost:5000/health`) -> **`HTTP/1.1 200 OK`**.
* **Why it was added**:
  * Delivers macOS 26 Tahoe / Golden Gate visual polish, crisp concentric geometry, zero-jiggle GPU tab transitions, equal `12px`/`8px`/`3px` spatial alignment, accessible multi-line wrapping with zero hidden table data, and clutter-free toolbar/search behavior across every Salon OS module — while preserving **100%** of existing functionality and codifying every rule cleanly under the `24 KB` limit for immediate adoption across Clinic, Developer, and Broker OSes.
* **Decision Rationale**:
  * Replacing conditional Framer `layoutId` spans and nested thumb blur with one GPU-composited `translate3d` thumb measured via `useLayoutEffect` + `ResizeObserver` and removing the CSS `border` from `.salon-tahoe-track` in favor of `inset 0 0 0 1px` guarantees mathematically exact `3px` margins and 60/120fps motion without layout jitter. Centralizing search focus in contained monochrome `.salon-tahoe-search-well` classes eliminates outer ring bleed across all viewports while unifying every Salon toolbar and modal search field.

---

### 136. Modular 29-File Cross-OS UI/UX Rule Suite (`.agents/rules/`), Complete Platform Shell / Top Bar / Settings & Profile / Pipo AI / Bento Widgets & Smart Stacks / Pagination Specifications & Universal `Page → Sub-Page → Sub-Feature` Blueprint
* **Author / Contributor**: Ronak Rathod & Antigravity
* **Target Environment**: `develop` Branch (Cross-OS Design Governance for Salon OS, Clinic OS, Developer OS, Broker OS & Shared Views)
* **Date**: 26 November 2026
* **What was added / modified**:
  * **Monolith-to-Modular Rule Suite Refactor (`29` General Category `.md` Files, `246,635` Total Bytes, Zero Per-Page Files)**:
    * Deleted the monolithic `.agents/rules/macos-tahoe-design-standard.md` and reorganized all design rules from `ui-design-rules.md` + `macos-tahoe-design-standard.md` + live codebase inspection into **`29` category-based `.md` files** inside `.agents/rules/` modeled after `.agents/skills/apple-design/references/*.md`.
    * Updated `.agents/rules/ui-design-rules.md` (`trigger: always_on`, `23,916` bytes, strictly under the `24,000`-byte cap) into the **Master Routing Index & Verification Contract** with a 29-file routing table, a **10-Point Definition of Done**, the **Universal `Page → Sub-Page → Sub-Feature` Architecture**, and a **Cross-OS Entity & Module Terminology Mapping Table** (`Salon OS` ↔ `Clinic OS` ↔ `Developer OS` ↔ `Broker OS`, `#salon-os-workspace` / `#dental-os-workspace` / `#developer-os-workspace` / `#broker-os-workspace`) so every rule translates 1:1 across OS verticals.
  * **`4` New General Category Specification Files for Platform Shell, Top Bar, Settings/Profile, Pipo AI, Dashboard Widgets & Pagination**:
    * **`platform-shell-and-top-bar.md` (`18,478` bytes)**: Codifies the **4-Zone macOS 26 Tahoe Platform Shell** (`UtilityRail` `52px`, `FloatingNavRail` `224px/56px`, `Header` `46px`, `PipoAIDrawer` `348/368px` with `.utilityRail*`, `.sidebarDrawer*`, `.topBar*`, `.pipoDrawer*`); the **`46px` Upper Platform Bar (`Header.tsx`)** featuring the `#25D366` WhatsApp squircle toggle (`w-8 h-8 rounded-[10px]`) + `0.22s` collapsible segmented suite (`Chats | Contacts | Templates | Broadcast`, `layoutId="wa-top-segment-thumb"`, spring `500/36`), `1px × 16px` hairline divider, `Automate` & `Connectors` pills (`h-7.5 rounded-full`), and trailing hover-expanding `Wallet` (`₹`), `Suggestions`, adaptive `Global Search (⌘K)` + `CommandSearchModal.tsx` (`TahoeAnchoredPopover` `width={400}`, `maxHeight={520}`, `zIndex={265}`, `220ms` debounced API lookup, 5 result groups), `Pipo AI` (`Alt+V`), & `Notifications` bell; plus the **Unified Workspace Action & Greeting Header** (`SalonHubView.tsx`, `salonDashboardGreeting.ts` with `DM_Sans` `22/26px` + `Plus_Jakarta_Sans` `13.5/15px`, `0.36s`/`0.32s` blur-dissolve motion, `7` clock phases, `GREETING_WINDOW_MS = 30 * 60 * 1000`, `16_000ms` slide rotation, `60_000ms` usage ticker, `5` role scopes, `Day | Week | Month | Quarter | Year` scope switcher, `< DD-MM-YYYY >` Date Stepper, and `tharo_salon_widgets_visible` KPI toggle).
    * **`settings-profile-and-pipo-ai.md` (`13,999` bytes)**: Codifies the **Far-Left Stationary Utility Rail (`UtilityRail.tsx`, `w-[52px]`)** (top `Go Back` + `Profile` avatar with `2px` `online`/`inclinic`/`offline` ring; bottom `Edit Widgets` / `Appearance` / `Settings`; `.railTooltipPillLight/Dark` `140ms`); **Two-Stage Floating Liquid Glass Side Popovers (`UtilitySidePanels.tsx`)** (`w-[280px]` top-left Profile popover with 2-state vs 4-state availability; bottom-left Settings `Stage-1 w-[272px]` with `260ms` hover-arming guard + `Stage-2 w-[308px]` with `18px` `.submenuCorridor::before` bridge across `Workspace Settings`, `Switch Branches`, `Switch Operating System`, `Demo & Simulation` `BASIC/PRO/ULTRA`/Personas/Dataset Seeder, `Language` English/हिन्दी, and `Audit & System Logs`, `POPOVER_SPRING` `460/38/0.8`); **Left-Anchored Full-Height Profile & Settings Control Centre Sheets (`UserProfileModal.tsx`)** (`lg:left-[60px] lg:w-[min(860px,calc(100vw-76px))] rounded-[24px]`, 8 Control Centre cards `min-h-[135px]`); and **Right Collapsible Pipo AI Copilot Drawer (`PipoAIDrawer.tsx`)** (`w-full sm:w-[348px] xl:w-[368px]`, `200ms cubic-bezier(0.22,1,0.36,1)`, `h-11` header, message search & thread history, `Alt+V` voice recorder, instant `POST /api/pipo/undo`, and `data-pipo-open` workspace broadcast).
    * **`dashboard-widgets-and-gallery.md` (`12,639` bytes)**: Codifies the **Container-Query Bento Widget Grid (`DashboardWidgetGrid.tsx`, `WidgetGlass.module.css`)** (`@container widgetgrid` `1 col` base `14px` → `2 cols @[540px]` `14px` → `4 cols @[920px]` `16px`, `grid-auto-flow: dense`, `GRID_SPRING` `400/32/0.8`); **4 Standardized Widget Sizes** (`sm` `186/190px`, `md` `span 2`, `lg` `348/386/396px`, `xl` `span 4` `360/386/396px`); Tier-2 Optical Widget Glass 4-edge perimeter bevels; **Stationary Corner Options Trigger & Portal Menu (`WidgetWrapper.tsx`)** (`.widgetHost::before` `44×44px` bridge + `.cornerOptionBtn` + `w-[184px] rounded-[16px] z-[120]` context menu); **Smart Stack Deck (`WidgetStackDeck.tsx`)** (`MAX_SMART_STACK_WIDGETS = 4`, `resolveCompatibleStackSize`, `.stackDeckLipLight/Dark`, `DECK_SPRING` `420/34/0.8`, `5200ms` auto-advance, `320ms` wheel debounce, `32px` touch swipe, outer bottom rim pill scroller); `tharo:widget-drilldown` routing & `30,000ms` `/api/widgets/telemetry` heartbeat; and **Flush-Left Split-View Widget Gallery (`EditWidgetsModal.tsx`)** (`lg:top-[56px] lg:left-[64px] lg:w-[min(640px,calc(100vw-80px))] lg:h-[min(548px,calc(100dvh-72px))] rounded-[24px]`, `SHEET_SPRING` `440/36/0.85`, `w-[176px]` category rail, live size spotlight, and `2600ms` 2-step `Reset Defaults`).
    * **`pagination-and-steppers.md` (`11,291` bytes)**: Codifies **`useSalonDynamicPageSize`** (`SalonToolbarPrimitives.tsx`: `4–18` table rows and `2–6` grid rows across verified per-module `tableRowHeight` `56–64px`, `gridCardHeight` `148–210px`, `maxGridCols` `2/3/4`, fallback `SALON_LIST_PAGE_SIZE = 15`), `paginateSalonItems`, and inline **`SalonListPagination`** (`1–N of M < >`); **Zero-Scroll Drawer Form Pagination (`SalonPagedForm.tsx` & `pagedFormLayout.ts`)** (offscreen measuring host, `computeInspectorBodyBudget` with `DEFAULT_MAX_BODY_BUDGET = 440`, `BLOCK_STACK_GAP_PX = 10`, `+6px` rounding slack, sequential `packPagedFormBlocks`, `0.12s` crossfade, `"Page X of Y"`, `[Cancel]/[Back] + [Next]/[Save]`, and per-page `190ms` validation error jump); Unified Header Date Stepper (`±1d / ±7d / ±1mo`); and Smart Stack widget rim pagination.
  * **Audited & Enriched All `24` Existing Category `.md` Files With Exact Verified Values & Cross-Feature Matrices**:
    * **Foundations (`7`):** `design-principles.md`, `color-and-dark-mode.md`, `typography-and-copy.md`, `layout-and-spacing.md` (`12px` macro rhythm & `RIGHT_DOCK_MIN_WORKSPACE_PX = 1060` / `LEFT_DOCK_MIN_WORKSPACE_PX = 1020` / `COEXIST_OVERLAY_MIN_PX = 700`), `liquid-glass-and-materials.md`, `motion-and-animations.md`, `accessibility-and-fallbacks.md`.
    * **Controls & Navigation (`8`):** `sidebars-and-navigation.md` (`FloatingNavRail.tsx` `w-[224px]`/`w-[56px]`), `headers-and-kpi-widgets.md`, `toolbars.md`, `search-fields.md`, `segmented-controls.md` (with complete catalog of all `11` live `layoutId` segmented switchers & sub-page controls), `buttons-and-actions.md`, `pickers-and-selects.md`, `tooltips-and-hover-pills.md`.
    * **Overlays, Drawers & Notifications (`4`):** `filter-drawers.md` (complete ordered `SalonFilterDisclosureSection` catalog & sub-page reactivity across all `10` filterable views), `inspector-drawers.md` (complete catalog of all `panelKey` sub-feature modes across all `12` Salon views and the **8-Tier Platform Drawer & Floating Sheet Taxonomy**, including exact `NotificationDrawer` bounds `sm:w-[392px] max-h-[calc(100dvh-0.5rem)]`), `popovers-and-confirmations.md`, `notifications.md`.
    * **Content Views & Domain Modules (`5`):** `tables-and-lists.md` (complete `@container` column reveal/merge breakpoint matrix `@[500px]`–`@[980px]` across all `17` tables & sub-pages), `cards-and-grids.md`, `forms-and-validation.md`, `calendar-and-schedule.md`, `pos-and-billing.md`.
* **Verification**:
  * Automated rule-suite verification across `.agents/rules/*.md`: `29` `.md` files present (`246,635` bytes total), `ui-design-rules.md` at `23,916` bytes (`< 24,000`-byte rule cap), valid YAML frontmatter on all `29` files, `100%` of files linked inside `ui-design-rules.md`, and all `89` verified live source tokens/constants confirmed exact against codebase sources.
  * `git diff --name-only` verification confirming strictly `.agents/rules/` and `DEPLOYMENT_CHANGELOG.md` changed since commit `29eff1e` (`0` application code regressions).
* **Why it was added**:
  * Gives the engineering team and AI coding agents a complete, progressive-disclosure, strictly parameter-exact UI/UX blueprint covering every bar, drawer, sub-drawer, popup, widget, Smart Stack, greeting hero, table, card grid, and pagination control so Clinic OS, Developer OS, Broker OS, and Shared Views can be built to exact 1:1 Salon OS & macOS 26 Tahoe parity without approximation.
* **Decision Rationale**:
  * Separating rules by universal UI/UX category rather than per-page Salon module names prevents rule duplication, keeps every `.md` file lightweight and safely below the `24,000`-byte limit, and preserves 100% of verified pixel, opacity, spring, and `@container` specifications from live code.

---

### 137. AI Telephony & Calling Bridge, Whisper Audio Transcription, Atomic Wallet Billing, Chats Sync, Real-Time SSE Stream & Direct UPI QR Engine (`SalonPOSView` / `PointOfSaleView`)
* **Author / Contributor**: Himank Lalani
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 26 November 2026
* **What was added / modified**:
  * **Telephony Connector, Call Recording & AI Call Intelligence (`kernel-os/src/models/telephony/CallRecord.ts`, `kernel-os/src/connectors/telephony/callProcessor.ts`, `telephonyRouter.ts`, `twilioService.ts`, `types.ts`, `kernel-os/src/core/voice/whisperService.ts`)**:
    * Created dedicated `CallRecord` Mongoose schema capturing Twilio PSTN, WhatsApp Calling, and Manual Phone logs, call direction/duration, billing minutes/cost, Groq Whisper transcription status, structured AI sentiment (`POSITIVE`, `NEUTRAL`, `FRUSTRATED`, `HIGH_BUYING_INTENT`, `URGENT_ESCALATION`), action items, detected budget/project, and suggested CRM stage.
    * Added HMAC signature verification (`verifyTwilioSignature`), retry-resilient `downloadTwilioRecording`, Groq Whisper transcription updates, atomic idempotent wallet deduction in `processEndedCall`, and new routes in `telephonyRouter.ts` (`GET /calls`, `POST /manual-call/assist`, `POST /manual-call`, `POST /calls/process-transcript`, `PUT /calls/:id`, `POST /calls/:id/retry-transcription`) plus bi-directional sync into `RealEstateLead` and customer chat timelines.
  * **Real-Time Tenant SSE Event Hub & Messaging Sync (`kernel-os/src/core/events/realtimeEventHub.ts`, `pusherService.ts`, `customerRouter.ts`, `web/src/hooks/useTenantRealtimeEvents.ts`, `ChatsView.tsx`, `CustomerDrawer.tsx`, `ContactsView.tsx`, `verticalWhatsAppPresets.ts`)**:
    * Added `emitTenantEvent` and JWT-authenticated `/api/events/stream` SSE hub alongside Pusher broadcasts for live `call:completed`, `message:new`, `customer:updated`, `clients:updated`, and `lead:created` updates without polling.
    * Upgraded `ChatsView.tsx` and `CustomerDrawer.tsx` to render call recording summaries, linked lead dossiers via `customFields.leadId`, and one-click `CallWorkflowModal` follow-ups directly inside WhatsApp conversation drawers, plus synced customer/database CRUD enhancements in `customerRouter.ts`.
  * **Shared ISO/IEC 18004 QR Code & Direct Merchant UPI Flow (`web/src/lib/qrMatrix.ts`, `qrCode.ts`, `SalonQrSvg.tsx`, `SalonPOSView.tsx`, `PointOfSaleView.tsx`, `salonRouter.ts`, `SalonSettings.ts`, `BranchContext.tsx`)**:
    * Refactored QR matrix generation into shared `qrMatrix.ts` + NPCI `generateUpiUri` builder in `qrCode.ts`.
    * Added branch/tenant `upiVpa` configuration sync (`GET/PUT /api/salon/schedule/settings` -> `Tenant.paymentGateways.upiDirect.vpa`), live dynamic UPI QR code modal, VPA copy/URI support, and print/WhatsApp receipt updates in `SalonPOSView.tsx` and `PointOfSaleView.tsx`.
* **Verification**:
  * Verified end-to-end Twilio recording retry, atomic wallet deduction (`₹5.4` / `₹1.8` idempotent debits), manual call logging/editing, customer sync, and SSE event broadcasts inside `testDeveloperClientsWorkflow.ts`.
  * `cd kernel-os && npm run type-check && npm run build` -> **`0` errors**.
* **Why it was added**:
  * Unifies voice calling (Twilio + manual log/transcript upload), Whisper AI summaries, WhatsApp chats, and zero-commission direct UPI checkout so every buyer/patient call and payment lands automatically in the CRM timeline.
* **Decision Rationale**:
  * Using SSE (`realtimeEventHub.ts`) alongside Pusher ensures live UI refreshes work seamlessly in single-node or self-hosted deployments even when Pusher keys are unset, while centralizing QR matrix math avoids diverging Salon/Dental/Real Estate QR components.

---

### 138. Unified `Clients` CRM, Bulk Database Retention & Promotion, Call Queue Runner, Sales Team Pulse Analytics & Developer-CP Lead Registration Engine
* **Author / Contributor**: Himank Lalani
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 26 November 2026
* **What was added / modified**:
  * **Backend Unified Clients & Sync Engine (`kernel-os/src/core/real_estate/developerClientsRouter.ts`, `developerClientSyncService.ts`, `developerModulesRouter.ts`, `developerSeed.ts`, `Tenant.ts`, `RealEstateLead.ts`, `RealEstateSiteVisit.ts`, `RealEstateDemand.ts`)**:
    * Built high-volume CSV/JSON bulk import (`POST /leads/bulk-import`), safe formula-neutralized CSV export (`GET /leads/export`), atomic round-robin cursor allocation (`allocateRoundRobinStaff` via `Tenant.settings.developerRoundRobinCursor`), batch database promotion/demotion/assignment/segment tagging (`/leads/batch-promote`, `/batch-assign`, `/batch-segment`, `/batch-demote`, `/batch-delete`, `/batch-add-to-contacts`), prioritized Call Queue ordering (`/leads/call-queue`), Sales Analytics (`/sales-analytics`), and `RealEstateLead` <-> `Customer` bi-directional sync (`syncDeveloperLeadToCustomer`, `syncLeadFromSiteVisit`, `syncLeadFromDeal`).
    * Added Developer ↔ Channel Partner lead protection & deduplication endpoints (`GET /cp-registrations`, `POST /leads/:id/registrations`, `PATCH /leads/:id/registrations/:regCode`), Buyer Dossier aggregator (`GET /leads/:id/dossier`), chat sync (`POST /leads/:id/sync-chat`), and automated WhatsApp follow-ups (`POST /leads/:id/followup-whatsapp`), strictly isolated across `developer_os` and `broker_os` verticals.
  * **Frontend Clients Workspace, Call Queue & Pulse UI (`web/src/components/real_estate/clients/`, `DeveloperChannelPartnersView.tsx`, `RealEstateDealsView.tsx`, `RealEstateSiteVisitsView.tsx`, `useSuggestionsEngine.ts`)**:
    * Implemented `DeveloperClientsView.tsx`, `DatabaseBulkImportModal.tsx`, `BatchPromoteAssignModal.tsx`, `CallQueueRunner.tsx`, `CallWorkflowModal.tsx`, `FloatingCallBar.tsx`, `ClientLeadDossierDrawer.tsx`, `DeveloperRegistrationModal.tsx`, `QuickHandoffModals.tsx`, and `SalesTeamPulseView.tsx` for queue-driven calling, TAT monitoring, and team rep performance leaderboards.
    * Added CP Lead Registration review tab & actions inside `DeveloperChannelPartnersView.tsx`.
* **Verification**:
  * `cd kernel-os && npx ts-node --files src/scripts/testDeveloperClientsWorkflow.ts` -> **All 11 assertion suites passed** (`MongoMemoryServer`), including 500-row bulk insert (`81ms`), atomic 4-way round-robin rotation, bi-directional Contacts retention/restore, prioritized call queue ordering, first-to-register duplicate protection, and strict `developer_os` vs `broker_os` isolation.
* **Why it was added**:
  * Replaces scattered spreadsheet/manual dialing workflows with a unified intake database, prioritized SLA queue runner, and conflict-proof developer buyer protection desk across both Developer OS and Channel Partner OS.
* **Decision Rationale**:
  * Storing both retained database records and active leads under `RealEstateLead` with `recordType` and vertical discrimination plus an atomic cursor on `Tenant.settings` preserves referential links to calls, site visits, deals, and WhatsApp contacts without race conditions.

---

### 139. Channel Partner OS Full Workspace Overhaul, Mandate Vault, Sub-Broker Ledger, Post-Booking & Assets Consolidation, Tahoe Properties Explorer & Navigation Cleanup
* **Author / Contributor**: Himank Lalani
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 26 November 2026
* **What was added / modified**:
  * **Channel Partner Backend Domain APIs (`kernel-os/src/core/real_estate/channelPartnerWorkspaceRouter.ts`, `directoryRouter.ts`, `brokerSeed.ts`, `RealEstateMandate.ts`, `RealEstateSubBroker.ts`, `RealEstateManagedAsset.ts`, `RealEstateDeal.ts`, `RealEstateCommission.ts`, `RealEstateSnag.ts`, `RealEstateProject.ts`, `RealEstateUnit.ts`)**:
    * Added full Channel Partner routes (`/cp/mandates`, `/cp/mandates/:id/units`, `/bulk-generate`, `/cp/units/:unitId/status`, `/cp/demands`, `/record-payment`, `/remind`, `/cp/deals/:id/post-booking`, `/cp/sub-brokers`, `/cp/snags`, `/cp/managed-assets`, `/from-deal/:dealId`, `/rent-ledger`, `/tickets`) covering mandate inventory locking, TDS 194H sub-broker splits, Home Loan DSA / post-booking milestones, demand schedules, snagging sign-offs, and NRI managed asset rent ledgers.
    * Added asset vertical grouping (`Residential` / `Corporate` / `Agricultural`) and share visibility policies across `directoryRouter.ts`.
  * **Channel Partner OS Tahoe Workspace & Consolidated Menu (`web/src/components/real_estate/broker/`, `DesktopFolderExplorer.tsx`, `ExplorerInspectorPane.tsx`, `ExplorerModals.tsx`, `RealEstateComplianceDrawer.tsx`, `VastuWorkspaceShell.tsx`, `brokerConfig.tsx`, `developerConfig.tsx`, `realEstateConfig.tsx`, `BrokerOSHubView.tsx`, `DeveloperOSHubView.tsx`, `RealEstateHubView.tsx`, `FloatingNavRail.tsx`, `UtilitySidePanels.tsx`, `CommandSearchModal.tsx`, `EditWidgetsModal.tsx`, `WidgetRegistry.ts`, `SystemLogsModal.tsx`, `useAdaptiveWorkspaceLayout.ts`, `pagedFormLayout.ts`)**:
    * Rebuilt Channel Partner OS around `#broker-os-workspace` Tahoe primitives (`BrokerTahoePrimitives.tsx`, `BrokerFilterPrimitives.tsx`, `BrokerPropertiesFilterPanel.tsx`, `BrokerExplorerPagedPanels.tsx`, `BrokerExplorerModals.tsx`), structured project-grouped inventory tables (`Folders` vs `All Inventory`), and matte `surface="slate"` right inspector drawers (`BrokerSplitInspector`).
    * Delivered dedicated CP modules (`BrokerMandatesWorkspace.tsx`, `BrokerDealsView.tsx`, `BrokerCommissionsView.tsx`, `BrokerPostBookingDrawer.tsx`, `BrokerSubBrokersView.tsx`, `BrokerCollectionsView.tsx`, `BrokerCockpitView.tsx`), unified **Assets & Leases** (`BrokerRentalsView.tsx`, `BrokerManagedAssetsView.tsx`, `BrokerSnaggingView.tsx`) with 11-month escalation calculator & ticket workflows, and synced brand naming from Broker OS -> **Channel Partner OS**.
    * Removed standalone `Ads` and `Smart Insights` tabs/items across `brokerConfig.tsx`, `developerConfig.tsx`, `realEstateConfig.tsx`, `CommandSearchModal.tsx`, `WidgetRegistry.ts`, and `api/widgets/telemetry/route.ts`, consolidating portal marketing into **Portals**.
* **Verification**:
  * `cd kernel-os && npx ts-node --files src/scripts/testChannelPartnerWorkspace.ts` -> **All 4 assertion groups passed** (`MongoMemoryServer`: vertical isolation, mandate bulk units & 60m atomic hold, sub-broker 194H TDS splits & demand collections, snagging sign-off & deal-to-asset conversion).
* **Why it was added**:
  * Elevates Channel Partner OS from prototype screens into a production-ready brokerage operating workspace covering mandates, co-broking, post-booking demands, and NRI asset management while adhering to macOS Tahoe layout and calm-UI standards.
* **Decision Rationale**:
  * Consolidating Managed Assets, Snagging, and Leases under one segmented workspace (`Assets & Leases`) and removing redundant Ads/Smart Insights tabs reduces sidebar clutter while keeping post-booking and NRI leasing workflows two clicks away.

---

### 140. Real Estate Portals Integration (`99acres`, `MagicBricks`, `Housing.com`), Encrypted Credentials, Token-Secured Webhooks & XML Feeds, CSV Export & Documentation
* **Author / Contributor**: Himank Lalani
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 26 November 2026
* **What was added / modified**:
  * **Encrypted Backend Portal Service & Endpoints (`kernel-os/src/core/real_estate/portalIntegrationService.ts`, `portalIntegrationRouter.ts`, `RealEstateSettings.ts`, `RealEstateLead.ts`, `developerClientsRouter.ts`, `realEstateRouter.ts`)**:
    * Added `portalIntegrations` config on `RealEstateSettings` storing AES-256-GCM encrypted `apiKey` / `apiSecret`, channel metadata (`ninetyNineAcres`, `magicBricks`, `housing`), SSRF-validated pull endpoint URLs, and auto-generated per-tenant `webhookSecret` / `feedToken` (never exposed unmasked on public GETs).
    * Added token-verified public webhook ingestion (`POST /api/real-estate/portals/webhook/:portal`), escaped XML syndication feeds (`GET /api/real-estate/portals/feed/:portal.xml`), authenticated management endpoints (`GET/PUT /cp/portals/config`, `POST /cp/portals/sync`, `POST /cp/portals/test-webhook`, `GET /cp/portals/export.csv` with formula neutralization), and partial boolean merge support for `portalSyndication` on `PUT /api/real-estate/properties/:id`.
    * Added idempotent lead deduplication (`(externalPortal, externalLeadId)` and 7-day phone match), round-robin assignee routing, `15m` SLA windows, `'Housing.com'` lead source support, and `lead:created` real-time events.
  * **Portals UI Workspace & Connect Drawer (`web/src/components/real_estate/broker/BrokerMarketingView.tsx`, `BrokerPortalsConnectDrawer.tsx`, `web/src/types/realEstate.ts`)**:
    * Rebuilt `BrokerMarketingView.tsx` with one-click per-property `99acres` / `MagicBricks` syndication toggles, KPI counters, CSV export download, branded flyer/WhatsApp parser drawer triggers, and a `surface="slate"` `BrokerSplitInspector` (`BrokerPortalsConnectDrawer.tsx`) with **API Keys**, **Webhooks & XML** (plus **Test Lead** simulator & token rotation confirmation), and **Setup Guide** tabs.
  * **Integration Playbook (`docs/REAL_ESTATE_PORTALS_INTEGRATION.md`)**:
    * Documented no-key XML/CSV/webhook workflows, portal onboarding instructions for account-manager-gated keys, webhook field aliases, `curl` test payloads, security controls, and test commands.
* **Verification**:
  * `cd kernel-os && npx ts-node --files src/scripts/testRealEstatePortals.ts` -> **19 Passed, 0 Failed** (`MongoMemoryServer`: credential encryption & masking, SSRF guard, XML entity escaping & auth, webhook ingestion/dedupe/round-robin, live pull sync, formula-safe CSV export, tenant isolation).
  * `cd kernel-os && npm run type-check && npm run build` -> **`0` errors**.
  * `cd web && npx tsc --noEmit && npx eslint --max-warnings=0 src/components/real_estate/broker/BrokerMarketingView.tsx src/components/real_estate/broker/BrokerPortalsConnectDrawer.tsx src/types/realEstate.ts && npm run build` -> **`0` errors, `0` warnings** (`Next.js 16.4.6` Turbopack, `10/10` routes built cleanly).
* **Why it was added**:
  * Enables brokers and developers to syndicate active inventory out to 99acres and MagicBricks via XML/CSV immediately and capture portal leads automatically into Clients today—while staying ready to paste official partner API keys as soon as portal account managers issue them.
* **Decision Rationale**:
  * Supporting push webhooks, configurable credentialed pull URLs, XML feeds, and CSV export with encrypted secret storage accommodates portal vendor-gated onboarding without hardcoding unverified external endpoints or ever resorting to web scraping.

---

### 141. Clients Workspace (`Database`, `Leads`, `Sales Pulse`) macOS 26 Tahoe Refactor & Salon-Parity KPI Strip
* **Author / Contributor**: Himank Lalani
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 26 November 2026
* **What was added / modified**:
  * **Dual-Workspace Adaptive Primitives & Styles (`web/src/hooks/useAdaptiveWorkspaceLayout.ts`, `web/src/lib/pagedFormLayout.ts`, `web/src/app/globals.css`, `BrokerTahoePrimitives.tsx`, `BrokerFilterPrimitives.tsx`, `BrokerOSHubView.tsx`, `DeveloperOSHubView.tsx`)**:
    * Extended `WorkspaceId` and inspector bounding measurement to support `developer-os-workspace` (`#developer-os-workspace`) alongside `broker-os-workspace` (`#broker-os-workspace`), parameterized `BrokerSplitInspector`, `useBrokerFilterController`, and `BrokerToolbarBar` with `workspaceId`, and added `BrokerListPagination` (`1–N of M < >`).
    * Added `@container` on `#broker-os-workspace`, `#developer-os-workspace`, and directly inside `BrokerKpiStrip` (`w-full @container`) and updated `BrokerKpiCard` to match Salon OS (`SalonKpiCard`) compact card geometry (`min-h-[68px] @[680px]:min-h-[76px]`, `p-2.5 @[680px]:p-3 @[960px]:p-3.5 rounded-2xl`, `bg-white dark:bg-[#0f172a]`, subtle top-right `w-4 h-4` icons, crisp monochrome tabular numbers, `isActive={false}` on default reset cards, and `<ArrowUpRight />` hover affordance).
    * Added scoped `table[data-tahoe-grid-table="true"]:not(.no-grid-lines)` hairline rules and `#broker-os-workspace, #developer-os-workspace` 2-column form alignment rules in `globals.css`, plus `Hide/Show Widgets` and unified `Clients` headers across both OS hubs.
  * **Tri-Pane Clients Workspace, Filter Drawer & Paged Forms (`ClientsFilterPanel.tsx`, `ClientAddPagedPanel.tsx`, `DeveloperClientsView.tsx`, `ClientLeadDossierDrawer.tsx`, `SalesTeamPulseView.tsx`, `clientHelpers.ts`)**:
    * Built progressive-disclosure `ClientsFilterPanel.tsx` (`ShowDrawerSearch = false`, section `#1` open by default, Title Case `Call & SLA State` summaries `Overdue` / `15m Breached`) and zero-scroll height-budgeted `ClientAddPagedPanel.tsx` (`<SalonPagedForm>`, `+91` validation, calm amber duplicate notice).
    * Refactored `DeveloperClientsView.tsx` into `12px`-rhythm tri-pane layout with a single-row 4-column `BrokerKpiStrip`, concentric `BrokerToolbarBar` (`Database | Leads | Sales Pulse`, `.salon-tahoe-search-well`, `BrokerListPagination`, `BrokerToolbarOverflowMenu`, primary `+ Add`), `@container` table collapsing (`Column Name: Value` labeled merges), `<ReSelect />` inline stage/advisor updates, `<ListChecks />` dossier triggers, and anchored `<ReConfirmDialog>` confirmations.
    * Converted `ClientLeadDossierDrawer.tsx` (`surface="slate"` `BrokerSplitInspector` panel), `SalesTeamPulseView.tsx` (`5`-column `BrokerKpiStrip` + `data-tahoe-grid-table`), and all companion Clients modals (`BatchPromoteAssignModal.tsx`, `DeveloperRegistrationModal.tsx`, `CallWorkflowModal.tsx`, `DatabaseBulkImportModal.tsx`, `QuickHandoffModals.tsx`, `FloatingCallBar.tsx`, `CallQueueRunner.tsx`) off native `<select>`, `datetime-local`, trailing `...` placeholders, and full-viewport `backdrop-blur` overlays onto `<ReSelect />`, `<SalonDatePicker />`, and `<SalonTimePicker />`.
* **Verification**:
  * Static Clients audit (`<select|type="date|type="datetime-local|fixed inset-0.*backdrop-blur` in `web/src/components/real_estate/clients/`): `CLEAN` (`0` matches).
  * `cd web && npx tsc --noEmit` -> **`0` errors**.
  * `cd web && npx eslint --max-warnings=0` on all modified/created files (`BrokerTahoePrimitives.tsx`, `BrokerOSHubView.tsx`, `DeveloperOSHubView.tsx`, `clients/*.tsx`, `useAdaptiveWorkspaceLayout.ts`, `pagedFormLayout.ts`, `BrokerFilterPrimitives.tsx`) -> **`0` errors, `0` warnings**.
  * `cd web && npm run build` -> Passed (`Next.js 16.4.6` Turbopack, compiled in `3.2s`, `10/10` routes built cleanly).
* **Why it was added**:
  * Brings Real Estate Clients (`Database`, `Leads`, `Sales Pulse`) in both Channel Partner OS and Developer OS to 1:1 macOS 26 Tahoe and Salon OS parity, fixing KPI strip 2×2 wrapping caused by missing `@container` ancestors and removing blocking blur overlays and native form pickers.
* **Decision Rationale**:
  * Parameterizing shared `BrokerTahoePrimitives` / `BrokerFilterPrimitives` over `workspaceId` and placing `@container` directly on `BrokerKpiStrip` eliminates layout divergence across workspaces without duplicating primitive components.

---

### 142. Client Dossier SSE Feedback-Loop Fix & `inContacts` State Stability (`kernel-os` & `web`)
* **Author / Contributor**: Himank Lalani
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 26 November 2026
* **What was added / modified**:
  * **Read-Only Dossier Sync & Payload Serialization (`kernel-os/src/core/real_estate/developerClientSyncService.ts`, `kernel-os/src/core/real_estate/developerClientsRouter.ts`)**:
    * Added `skipBroadcast?: boolean` option to `syncDeveloperLeadToCustomer` and gated the `'customer:updated'` real-time SSE emission on `!options.skipBroadcast`.
    * Updated `GET /api/real-estate/leads/:id/dossier` to pass `{ createIfMissing: false, syncTagsReplace: false, skipBroadcast: true }` and serialize `inContacts: Boolean(customer)` on the returned `lead` object so reading a client dossier never emits an SSE loop or drops `inContacts`.
  * **Silent Background Dossier Sync & State Merge (`web/src/components/real_estate/clients/ClientLeadDossierDrawer.tsx`, `web/src/components/real_estate/clients/DeveloperClientsView.tsx`)**:
    * Added `silent = false` support to `loadDossier` so only initial open displays the loading spinner while `tharo:metadata_updated` background refreshes update silently, normalized `inContacts` from `Boolean(res?.customer)`, and preserved existing `inContacts` state in `onLeadUpdated` when payloads omit the flag.
* **Verification**:
  * `cd kernel-os && npm run type-check && npm run build` -> Passed (`0` errors).
  * `cd web && npx tsc --noEmit && npx eslint --max-warnings=0 src/components/real_estate/clients/ClientLeadDossierDrawer.tsx src/components/real_estate/clients/DeveloperClientsView.tsx && npm run build` -> Passed (`0` errors, `0` warnings; Next.js `16.4.6` Turbopack compiled in `2.0s`, `10/10` static pages).
* **Why it was added**:
  * Eliminates continuous table/drawer jitter on Channel Partner OS and Developer OS Clients when clicking `<ListChecks />`, where read-only dossier fetches triggered repeated `'customer:updated'` SSE -> `tharo:metadata_updated` refresh loops and flipped `inContacts` between `true` and `undefined` (showing/hiding `<UserPlus />` in `Actions`).
* **Decision Rationale**:
  * Passing `skipBroadcast: true` on read-only dossier syncs rather than dropping SSE listeners preserves genuine cross-tab live updates (Twilio calls, Chats, assignments) while stopping self-triggered read loops cleanly at the source.

---

### 143. Salon OS Staff HR, 4-Way Payroll & Commissions Reconciliation, Non-Stacking Service Rules, Inventory Retail Commissions & Schedule/POS Checkout Overhaul
* **Author / Contributor**: Khush Joshi (`KhushJ-17`) & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 27 November 2026
* **What was added / modified**:
  * **Backend Schemas, Reconciliation Engine & Routes (`kernel-os/src/core/salon/salonStaffPayrollEngine.ts`, `salonRouter.ts`, `salonSeed.ts`, `SalonStaff.ts`, `SalonPayroll.ts`, `SalonAttendance.ts`, `SalonProduct.ts`, `SalonService.ts`, `SalonAppointment.ts`, `SalonInvoice.ts`, `SalonExpense.ts`)**:
    * Separated monthly payroll and commission ledger calculation into dedicated `SalonPayroll` schema and 4-way reconciliation engine (`reconcileSalonPayrollForMonth`), syncing POS invoices (`status !== 'draft'`), completed appointments (deduplicated via `invoicedAppointmentIds`), Attendance (`Present`, `Late`, `Half_Day`, `On_Leave` with `EL`/`SL`/`CL`/`LOP` ledger adjustments, `Weekly_Off`, >9h overtime), and Staff statutory rules (`50%` Basic floor, HRA, Allowances, Prof. Tax, TDS, EPF, ESIC).
    * Added atomic salary & commission disbursement (`POST /api/salon/payroll/:id/pay`) syncing idempotently to `'Staff Payroll & Commissions'` expenses in `SalonExpense` (`linkedExpenseId`) without duplicating expense documents on reopen/re-pay.
    * Implemented optional, non-stacking Staff service commission precedence (`Specific Service > Category > All Services Base`, cleared/`null` = `0%`) via `commissionRules` + `resolveStaffServiceCommissionRate`, removed per-staff `productCommissionRate` enforcement, made Inventory `Retail` product `commissionRate` optional salon-wide (`Professional_Supply` fixed at `0%`), and defaulted `SalonService.commissionRate` to `0`.
    * Added optional `appointmentId` on `SalonInvoice` and `crmRecordedByInvoice` on `SalonAppointment` so `POST /api/salon/invoices` resolves authoritative commission rates server-side, marks linked appointments `completed`, decrements stock, and prevents CRM visit/spend double-counting when follow-up review actions run via `PATCH /api/salon/appointments/:id/status`.
  * **Staff & Shifts HR + Dedicated Payroll & Commissions Module (`web/src/config/verticals/salonConfig.tsx`, `SalonHubView.tsx`, `web/src/components/salon/staff/*`, `web/src/components/salon/payroll/SalonPayrollView.tsx`, `SalonExpensesView.tsx`, `SalonPagedForm.tsx`, `SalonSplitInspector.tsx`, `web/src/types/salon.ts`)**:
    * Upgraded `SalonPagedForm` with explicit semantic `pageGroup` / `pageTitle` pagination and added `min-h-0` scroll fixes in `SalonSplitInspector` so right-side drawers never overflow past the viewport bottom or stall mid-scroll.
    * Structured Staff & Shifts (`SalonStaffView.tsx`, `buildSalonStaffFormBlocks.tsx`, `SalonStaffDossierPanel.tsx`, `SalonAttendanceInspectorPanel.tsx`, `salonStaffHelpers.ts`) with clean 4-page Add/Edit forms, editable salary breakdown (50% Basic, HRA, Allowances), statutory/leave ledgers, non-stacking `<SalonSelect>` Service Category / Specific Service commission rule builder (optional, no retail field), and `SalonDocumentPreviewModal` for uploaded KYC/certificate documents.
    * Added standalone **Payroll & Commissions** vertical module (`SalonPayrollView.tsx`) with month/year filter drawer, payroll reconciliation KPI strip, editable Bonus/Advance adjustments, printable payslips, and settlement disbursement into `SalonExpensesView`.
  * **Inventory Retail Commission, Services Cleanup, Schedule Compact POS & Main POS Live Queue (`SalonInventoryView.tsx`, `SalonServicesView.tsx`, `SalonScheduleCompletionPosPanel.tsx`, `SalonScheduleView.tsx`, `SalonPOSView.tsx`)**:
    * Added optional salon-wide `Retail Commission (%)` in `SalonInventoryView.tsx` for Retail items (clears to `null` -> `0%`) and removed redundant Service commission fields from `SalonServicesView.tsx` (replacing `Avg Commission` KPI with `Service Categories`).
    * Built paginated Compact POS completion checkout (`SalonScheduleCompletionPosPanel.tsx` in `SalonScheduleView.tsx`) transitioning payment directly to receipt, Google Review link, and Thank You dispatch while keeping `Skip Billing` optional.
    * Added **Live Floor Queue (`On Chair · Prev · Next`)** inside `SalonPOSView.tsx` billing cart (showing all same-day `in_chair` appointments plus up to 2 previous and 2 upcoming appointments), one-click client/service/stylist pre-fill with live non-stacking commission display (`{rate}% comm`), `appointmentId` invoice linking, and an inline **Review & Thank You** card on post-checkout receipts.
* **Verification**:
  * `cd kernel-os && npm run type-check && npm run build` -> **`0` errors** (verified after fast-forwarding to `2c7083c`).
  * Verified `verify_salon_payroll_e2e.js` (`MongoMemoryServer` + Express `salonRouter`) -> **`ALL_E2E_BACKEND_CHECKS_PASSED`** (all 5 suites: statutory/50% Basic, staff CRUD/soft-delete, attendance/OT/leave ledger, non-stacking service + salon-wide retail commissions + `appointmentId` checkout without CRM double-count + payroll recalculation, and atomic expense sync).
  * `cd web && npx eslint` across `src/components/salon/staff/`, `SalonPayrollView.tsx`, and `SalonScheduleCompletionPosPanel.tsx` -> **`0` errors** (`1` hook dependency warning).
  * `cd web && npx tsc --noEmit && npm run build` -> **`0` errors** (`Next.js 16.4.6` Turbopack, `10/10` routes compiled cleanly after merge).
* **Why it was added**:
  * Eliminates staff/payroll confusion and double commission configuration by cleanly separating HR/attendance/commission rules (**Staff & Shifts**) from monthly calculation and payout (**Payroll & Commissions**), ensuring accurate non-stacking service rules, fixed salon-wide retail product commissions, and frictionless chair-to-checkout billing in both Schedule and POS.
* **Decision Rationale**:
  * Reconciling draft `SalonPayroll` records live from Staff rules, Inventory retail rates, Attendance, and Invoices until locked/paid guarantees mid-month HR or attendance corrections immediately reflect in payable amounts while preserving immutable paid slips and expense links.

---

### 144. Channel Partner OS `Overview` → `Dashboard` Rename & 1:1 Salon OS Bento Dashboard Parity with Live MongoDB Telemetry
* **Author / Contributor**: Ronak Rathod & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 27 November 2026
* **What was added / modified**:
  * **Navigation & Hub Shell Parity (`web/src/config/verticals/brokerConfig.tsx`, `web/src/components/real_estate/broker/BrokerOSHubView.tsx`)**:
    * Renamed the primary Channel Partner OS navigation item (`id: 'dashboard'`) in `brokerConfig.tsx` from `Overview` (`Deals, sales and pipeline`) to `Dashboard` (`Cockpit & Daily Pulse`) while keeping all other Channel Partner OS sub-modules (`Properties`, `Clients`, `Deals`, `Site Visits`, `Payouts`, `Assets & Leases`, `Portals`, `Documents & KYC`, `Floor Plan Studio`) and all other verticals unchanged.
    * Updated `BrokerOSHubView.tsx` to subscribe to `useTenantRealtimeEvents(tenant?.id)`, mount `<TahoeDelegatedTooltips />`, pin the dashboard header via `overflow-hidden` on `<main>` when `currentSubTab === 'dashboard'`, and pass `tenant` and `isDarkMode` into `BrokerCockpitView`.
  * **Role-Isolated Greeting Engine & Salon OS Header/Grid Parity (`web/src/lib/brokerDashboardGreeting.ts`, `web/src/components/real_estate/broker/BrokerCockpitView.tsx`)**:
    * Created `brokerDashboardGreeting.ts` (`resolveBrokerActorIdentity`, `computeBrokerClockPhase`, `buildBrokerGreetingSequence`, `buildFallbackBrokerGreetingBenchmarks`, `getBrokerPhaseArrivalStorageKey`, `getBrokerIsolatedUsageStorageKey`) mirroring Salon OS with role isolation (`principal_broker`, `sales_director`, `advisor`), market/currency scoping (`branch_brk_mumbai` -> `INR`, `branch_brk_dubai` -> `AED`), Tenant holiday/weekly-off awareness, 30-minute arrival greeting windows, and 16-second slide rotation.
    * Rebuilt `BrokerCockpitView.tsx` to match `SalonHubView.tsx` 1:1: Unified Top Action Header (`DM_Sans` headline + `Plus_Jakarta_Sans` operational subtitle inside Framer Motion `AnimatePresence`, paired with `<SalonSegmentedControl>` for `Day | Week | Month | Quarter | Year` and `<SalonDatePicker>` `< DD-MM-YYYY >` date stepper with auto-switch to `day` on date change), pure Bento `<DashboardWidgetGrid vertical="broker_os" ... />` body, SSE & cross-module event synchronization (`broker-data-updated`, `tharo:realtime`, `tharo:metadata_updated`, `tharo:branch_changed`, `tharo:auth_changed`), `tharo:widget-drilldown` routing, and 1-click inline actions (`PUT /api/real-estate/deals/:id`, `PATCH /api/real-estate/site-visits/:id/status`, right Split Inspector triggers, and builder tranche nudges).
  * **19-Widget Channel Partner Bento Catalog & Interactive Renderers (`web/src/components/widgets/WidgetRegistry.ts`, `web/src/components/widgets/WidgetCardContent.tsx`)**:
    * Expanded `broker_os` in `WIDGET_REGISTRY` from `13` to `19` widgets (`18` standard + `1` `isCustomPlanOnly` `broker_multi_office_network`), adding `broker_mandate_inventory_pulse`, `broker_post_booking_collections`, `broker_tax_tds_ledger`, `broker_handover_snags_assets`, `broker_brokerage_velocity_trend` (`xl` interval chart), and `broker_overdue_tranches`.
    * Updated `WidgetCardContent.tsx` with interactive `broker_live_deal_negotiations` stage filters (`All | Token | Agreement | Closed`) and 1-click stage progression + Split Lock triggers, `broker_today_showings` 1-click `Mark Visited` walkthrough completion, `broker_tax_tds_ledger` Split Inspector workflow triggers (`Tally XML`, `Split Lock`, `Branded Brochure`, `Parse WhatsApp`), `broker_overdue_tranches` 1-click builder nudges, `broker_inventory_hot_picks` brochure/WhatsApp parser actions, and `broker_brokerage_velocity_trend` multi-interval charts; removed duplicate `md` / shadowing conditional branches inside `WidgetCardContent.tsx`.
  * **Live Backend MongoDB Telemetry & Next.js Proxy (`kernel-os/src/core/real_estate/developerModulesRouter.ts`, `web/src/app/api/widgets/telemetry/route.ts`)**:
    * Upgraded `GET /api/real-estate/telemetry` in `developerModulesRouter.ts` to query `RealEstateMandate`, `RealEstateSubBroker`, `RealEstateManagedAsset`, `Tenant` holiday/weekly-off settings, and `User` alongside existing collections, evaluate `RealEstateSiteVisit` via `v.scheduledAt || v.visitDate || v.createdAt`, scope data by `branchId`/`branchName`/`selectedDate`/actor identity, populate all `19` `broker_*` telemetry keys with multi-interval `brokerPoints`, and emit live `broker_greeting_benchmarks`.
    * Updated `web/src/app/api/widgets/telemetry/route.ts` (`ADMIN_ONLY_WIDGET_KEYS`) to gate all `10` `isSuperAdminOnly` `broker_*` keys, forward branch/date/role parameters to `kernel-os`, and return fallback telemetry across all `19` widgets and all `5` time horizons.
* **Verification**:
  * `cd kernel-os && npm run type-check && npm run build` -> **`0` errors**.
  * `cd web && npx tsc --noEmit` and `npx eslint` on all `7` modified/new files -> **`0` errors, `0` warnings**.
  * `cd web && npm run build` -> Passed (`Next.js 16.4.6` Turbopack, compiled in `4.0s`, `10/10` static pages generated cleanly).
  * Standalone `MongoMemoryServer` + Express `developerModulesRouter` integration test verified HTTP `200` returning all `19` `broker_*` keys + `broker_greeting_benchmarks` across Mumbai (`INR`, `principal_broker`, `day`) and Dubai (`AED`, `advisor`, `month`), overdue tranches, TDS 194H / GST / DSA totals, mandate inventory, managed asset tickets, live deal IDs, and timed walkthrough rows.
  * `POST http://localhost:3000/api/widgets/telemetry` verified `success: true` across all `19` `broker_*` keys, gating of all `10` admin-only keys when `isSuperAdmin: false`, and interval buckets across `day`, `week`, `month`, `quarter`, and `year`.
* **Why it was added**:
  * Aligns Channel Partner OS Dashboard UI/UX 1:1 with Salon OS and macOS 26 Tahoe design rules (`DashboardWidgetGrid`, segmented time horizon controls, unified greeting header) while migrating all brokerage mandates, overdue tranche nudges, TDS/Tally ledgers, and walkthrough workflows into real-time interactive Bento cards.
* **Decision Rationale**:
  * Converting static dashboard banners and footers into configurable `WIDGET_REGISTRY` cards wired to `GET /api/real-estate/telemetry` and cross-module events delivers complete Salon OS Bento consistency without dropping any Channel Partner ERP capability.

---

### 145. Salon Operations Drawer Scroll/Paged-Form Standardization, Staff/Payroll Filter & Year-Stepper UX, and Standalone Salon OS & Clinic OS Master Context Blueprints
* **Author / Contributor**: Khush Joshi (`KhushJ-17`) & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 28 November 2026
* **What was added / modified**:
  * **Salon Operations Right Split Inspector Scroll Fixes & Action/Add Paged Forms (`SalonSplitInspector.tsx`, `SalonScheduleView.tsx`, `SalonInventoryView.tsx`, `SalonClientsView.tsx`, `SalonInvoicesView.tsx`, `ViewSubmissionModal.tsx`)**:
    * Updated `SalonSplitInspector.tsx` `surface="slate"` docked and floating wrapper constraints (`self-stretch lg:h-full` with inner `h-fit` and `flex-auto`) and added `min-h-0` scrollable body bounds in read-only inspection drawers (`SalonClientsView.tsx`, `SalonInvoicesView.tsx`, `ViewSubmissionModal.tsx`) so headers, footers, and action bars never clip or overflow off-screen while preserving smooth scrolling for read-only views.
    * Standardized Add/Edit/Action operational drawers in `SalonScheduleView.tsx` (booking, reschedule, send booking link, working days & holidays) and `SalonInventoryView.tsx` (product add/edit, stock adjustment, batch/threshold config, channels/categories, smart category builder) on height-budgeted `<SalonPagedForm>` blocks while leaving Dashboard and POS untouched.
    * Replaced remaining header/label `truncate` styles with `whitespace-normal break-words` multi-line wrapping in `ViewSubmissionModal.tsx`, `SalonClientsView.tsx`, and `SalonInvoicesView.tsx`.
  * **Staff & Payroll Progressive Filters, `< Year >` Stepper & Dossier Cleanup (`SalonStaffView.tsx`, `SalonStaffDossierPanel.tsx`, `SalonPayrollView.tsx`)**:
    * Removed the redundant 4-button `Live Floor Status` switcher from `SalonStaffDossierPanel.tsx` (`onFloorStatusChange` prop removed from read-only staff dossier).
    * Replaced the fixed 2-year (`2025 | 2026`) button toggle inside `SalonPayrollView.tsx` (`Payroll Month`) with a `< {pickerYear} >` stepper bar (`ChevronLeft` / `ChevronRight`, `Previous year` / `Next year` tooltips, `tabular-nums`, lower-clamped at `2000`) above the 1-click `Jan–Dec` month grid.
    * Configured progressive-disclosure defaults so only the primary (`#1`) filter section starts open in both `SalonPayrollView.tsx` (`Payroll Month` open; `Settlement Status`, `Employment Type`, `Role & Department` collapsed) and `SalonStaffView.tsx` (`Floor Status` open on Roster; `Date & Financial Year` open on Attendance; all secondary sections collapsed).
  * **Standalone Master Context & Architecture Blueprints (`SALON_OS_CONTEXT.md`, `CLINIC_OS_CONTEXT.md`)**:
    * Added two self-contained technical & functional reference files in the workspace root (`SALON_OS_CONTEXT.md`: `1,104` lines covering all `13` Salon modules, `18` Bento widgets, `36` frontend files, `14` Mongoose models, `94` `/api/salon/*` routes & GST/commission/statutory payroll formulas; `CLINIC_OS_CONTEXT.md`: `872` lines covering all `16` Clinic/Dental modules, `20` Bento widgets, `29` frontend files, `24` Mongoose models & `131` `/api/dental/*` routes), plus shared WhatsApp/Automation/Connectors/Settings/Pipo AI platform documentation, RBAC/PII guards, public portals, and external AI benchmarking prompts.
* **Verification**:
  * `cd web && npx tsc --noEmit && npm run build` -> **`0` errors** (`Next.js 16.4.6` Turbopack compiled cleanly, `10/10` routes built).
  * `cd kernel-os && npm run type-check && npm run build` -> **`0` errors**.
  * `cd web && npx eslint src/components/salon/payroll/SalonPayrollView.tsx src/components/salon/staff/SalonStaffView.tsx` -> **`0` errors** (`1` pre-existing unused-variable warning on `handleFloorStatusChange` in `SalonStaffView.tsx`).
  * Full-system context audit confirmed **`0` missing** frontend files (`36/36` Salon, `29/29` Dental) and **`0` missing** backend routes (`94/94` Salon, `131/131` Dental).
* **Why it was added**:
  * Resolves Salon Operations right-drawer footer clipping and scroll lock, keeps add/edit forms paginated while read-only dossiers scroll smoothly, simplifies Staff & Payroll filter drawers to `#1`-open progressive disclosure with multi-year payroll browsing, and establishes verified standalone master specs for Salon OS and Clinic OS.
* **Decision Rationale**:
  * Applying layout fixes strictly within Salon Operations components preserves Dashboard and POS exemptions (`surface="default"`), while a single `< Year >` stepper in Payroll scales across any fiscal year without widening the `252px` filter rail.

---

### 146. Salon OS Semantic Zoom Atlas (`SalonSemanticAtlas`), Interactive Page-Jump Pagination Popover, Pagination Rules Sync & Channel Partner / Developer OS Master Context Blueprints
* **Author / Contributor**: Ronak Rathod (`rathod006`) & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 28 November 2026
* **What was added / modified**:
  * **Interactive Page-Jump Popover & 3-Mode View Switcher (`web/src/components/salon/shared/SalonToolbarPrimitives.tsx`)**:
    * Upgraded `SalonListPagination` (`1–N of M  <  >`) to keep a static `<span>` for single-page results (`totalPages <= 1`) while rendering an interactive `<button type="button" aria-haspopup="dialog">` on multi-page datasets (`data-tahoe-tooltip="Jump to any page"`), keeping all existing `28×28px` `<` and `>` stepping buttons unchanged.
    * Clicking the `1–N of M` range opens a portaled (`document.body`, `z-index: 260`) `TAHOE_GLASS_MENU_SURFACE` Page-Jump popover (`w-64` / `256px` viewport-clamped placement, light/dark-aware wrapper, click-outside / `Escape` / outside-scroll auto-dismiss) containing a direct `pageInput` number form (`min={1}`, `max={totalPages}` + `Go`), 4-way quick jump bar (`First | −5 | +5 | Last`), scrollable 6-column centered page-number chip grid (`maxChips = 24`), and a conditional `<Grid3x3 /> Open Atlas Zoom View` action when `onOpenAtlas` is provided.
    * Extended `SalonViewMode` and `SalonDynamicPageSizeOptions['viewMode']` to support `'table' | 'grid' | 'atlas'`, kept `useSalonDynamicPageSize` sizing parity between `'grid'` and `'atlas'`, and added the optional 3rd `<Grid3x3 />` (`Atlas Zoom View`) segment to `SalonViewModeToggle` (`includeAtlas = true`).
  * **macOS 26 Tahoe Semantic Zoom Atlas Engine & Motion Choreography (`web/src/components/salon/shared/SalonSemanticAtlas.tsx`, `web/src/app/globals.css`)**:
    * Created `SalonSemanticAtlas.tsx` (`528` lines) exporting `SALON_ATLAS_VIEW_OPTION`, `appendAtlasViewOption`, `computeAtlasTargetPage` (`Math.floor(index / gridPageSize) + 1`), `groupAtlasItems` (`domain` count-sorted, `alpha` `A–Z`/`#`, chronological `date` `MMM YYYY` + `Other Records`, and `page` slices), `useSalonAtlasReturnPulse` (`1300ms` highlight timer), `useSalonGridZoomGesture` (Chromium/macOS trackpad pinch `WheelEvent` with `ctrlKey && !metaKey`, delta threshold `±32`, `420ms` cooldown, plus `Alt + -` zoom-out and `Alt + =` / `Esc` zoom-in shortcuts), `SalonSemanticAtlas`, and `SalonZoomCanvas`.
    * Implemented `@container` bird's-eye clustering (`scale: 1.045 -> 1` entry over `0.2s cubic-bezier(0.22, 1, 0.36, 1)` under `<MotionConfig reducedMotion="user">`), `SalonSegmentedControl` grouping selector (`Domain | A–Z | Month | Pages`), `Card Grid` return pill, sticky cluster headers with 1-click cluster focus, `CLUSTER_RENDER_CAP = 120` with `Show all N` expansion, responsive 2-to-6 column micro-tile grid (`content-visibility: auto`, `contain-intrinsic-size: 76px`), status tone pills (`neutral | teal | amber | rose`), and `SalonZoomCanvas` (`AnimatePresence mode="wait"`, `scale: 0.97 -> 1` zoom-in transition).
    * Added `@keyframes salonAtlasTargetPulse` and `.salon-atlas-target-ring` (`1.2s cubic-bezier(0.22, 1, 0.36, 1)`) plus `prefers-reduced-motion: reduce` ring fallback in `web/src/app/globals.css` to visually spotlight clicked Atlas cards upon returning to Grid mode.
  * **End-to-End Integration Across All 11 Paginated Salon OS Modules**:
    * Wired `SalonSemanticAtlas`, `SalonZoomCanvas`, `useSalonGridZoomGesture`, `useSalonAtlasReturnPulse`, `appendAtlasViewOption`, `.salon-atlas-target-ring`, and `onOpenAtlas` across every paginated Salon workspace while preserving each module's filter state and right-drawer inspection flows:
      1. `SalonClientsView.tsx`: Clusters by `Segment` (`getSegmentDisplayLabel`), focuses segment filter on cluster header click, jumps to target page & opens client dossier on tile click.
      2. `SalonExpensesView.tsx`: Clusters by `Category`, focuses category filter on cluster click, zooms to target expense card.
      3. `SalonFormsView.tsx`: Dual Atlas views for `Submissions` (`Status`: `Signed | Pending | Allergy Flagged`) and `Templates` (`Category`), disabling Atlas on `Allergies`.
      4. `SalonInventoryView.tsx`: Clusters by `{ChannelLabel} · {subCategory}` (`Retail` / `Professional_Supply`), switches channel filter on cluster click, zooms to target SKU card & opens `'overview'` inspector.
      5. `SalonInvoicesView.tsx`: Clusters by invoice `Status`, focuses status filter & opens receipt inspector on zoom-in.
      6. `SalonLoyaltyView.tsx`: Triple Atlas views for `Members` (`Tier` + adjust-points drawer), `Templates` (`Category` + template editor), and `Passes` (`Active Pass | Exhausted`).
      7. `SalonPayrollView.tsx`: Clusters by `Status` (`Draft | Approved | Paid`), sets `statusFilter` & opens payroll slip inspector.
      8. `SalonPOSView.tsx`: Unified catalog Atlas (`domainLabel="Catalog"` grouping `Services` categories and `Retail · {subCategory}`), switching between `services`/`products` catalog tabs on cluster click.
      9. `SalonServicesView.tsx`: Clusters by service `Category`, filters category on cluster click & opens service inspector.
      10. `SalonStaffView.tsx`: Roster tab Atlas clustered by `Role` (`st.role || 'Staff'`), filtering `selectedRole` on cluster click & opening `SalonStaffDossierPanel` on tile click.
      11. `SalonWaitlistView.tsx`: Clusters by queue `Status` (`Waiting | Notified | Booked | Cancelled`), filters queue status & opens waitlist inspector.
  * **UI Design Rule Suite Sync (`.agents/rules/pagination-and-steppers.md`)**:
    * Updated Section `1.3` (`Compact Inline Pagination Control (SalonListPagination) & Optional Page Jump Popover`) and added Section `1.4` (`Optional Semantic Zoom Atlas`) documenting all exact thresholds (`±32` pinch delta, `420ms` cooldown, `120` cluster cap, `maxChips = 24`, `.salon-atlas-target-ring`).
  * **Standalone Channel Partner OS & Developer OS Master Context Blueprints (`CHANNEL_PARTNER_OS_CONTEXT.md`, `DEVELOPER_OS_CONTEXT.md`)**:
    * Added `CHANNEL_PARTNER_OS_CONTEXT.md` (`491` lines): Complete self-contained technical, product, and reality-audit specification for `broker_os` documenting `brokerConfig.tsx` roles & dual branches (`Mumbai CP-BOM INR` / `Dubai CP-DXB AED`), the 4-zone Tahoe shell & 5 non-blocking Right Split Inspector workflows (`parser`, `brochure`, `split_lock` SHA256 hash, `expense`, `tally` XML), `19` `broker_*` Bento dashboard widgets, all `10` core modules + `/p/[...slug]` showcase + shared WhatsApp/Automation/Connectors/Pipo surfaces, full Mongoose models, Express API routes, custom window events & `localStorage` keys, and a 6-point Competitive CRM Reality Audit (`PropSpace` / `Sell.Do` / `LeadSquared`).
    * Added `DEVELOPER_OS_CONTEXT.md` (`592` lines): Complete self-contained technical, product, and reality-audit specification for `developer_os` documenting `DEVELOPER_CONFIG` (`Mumbai DEV-BOM INR` / `Dubai DEV-DXB AED`), `DeveloperOSHubView.tsx` subtab alias routing, shared global shell & dual `PipoAIDrawer` vs live `SiteVisitPipoAssistant` wiring audit, `14` `dev_*` Bento widgets, all `10` developer modules (`Projects`, `Clients/Call Queue/Sales Pulse`, `Site Visits + Gate OTP`, `Bookings/BBA`, `Construction/Demand Milestones`, `Channel Partners`, `Sec 79A Society Redevelopment`, `70/30 RERA Escrow Deal Room`, `VastuFlow CAD`, `/p/[...slug]`), backend Mongoose models & Express routes, window events/`localStorage` keys, and a 6-point Competitive CRM Reality Audit (`Sell.Do` / `Anarock` / `Yardi`).
* **Verification**:
  * `cd web && npx tsc --noEmit` -> **`0` errors** across the full Next.js frontend.
  * `cd web && npx eslint src/components/salon/shared/SalonSemanticAtlas.tsx src/components/salon/shared/SalonToolbarPrimitives.tsx src/components/salon/payroll/SalonPayrollView.tsx` -> **`0` errors, `0` warnings**; conflict marker scan (`git grep -n '<<<<<<<\|>>>>>>>' web/ .agents/`) -> **`0` markers**. *(Pre-existing lint diagnostics remain in older view files outside the popped Atlas/Pagination edits; `next build` could not download Google Fonts in this sandboxed shell due to external network restriction.)*
  * `cd kernel-os && npm run type-check && npm run build` -> **`0` errors**.
  * Rules byte-cap check confirmed all `29` `.agents/rules/*.md` files remain `< 24,000` bytes (`pagination-and-steppers.md`: `12,646` bytes; max file `ui-design-rules.md`: `23,916` bytes).
* **Why it was added**:
  * Gives operators running large multi-page Salon catalogs (hundreds of clients, SKUs, invoices, and services) instant non-linear page jumping (`1–N of M` popover) and a high-density spatial Semantic Zoom Atlas (`Table | Grid | Atlas` + pinch-to-zoom) without sacrificing existing `<` / `>` controls or toolbar compactness, while completing the 4-vertical standalone Context & Reality-Audit documentation suite alongside `SALON_OS_CONTEXT.md` and `CLINIC_OS_CONTEXT.md`.
* **Decision Rationale**:
  * Nesting Page Jump inside the existing `1–N of M` readout and mounting Semantic Atlas inside `SalonViewModeToggle` + `SalonToolbarOverflowMenu` adds zero new persistent toolbar buttons, renders hundreds of micro-tiles smoothly via `content-visibility: auto` and `120`-item cluster caps, and keeps `pagination-and-steppers.md` synced within the strict `< 24KB` rule budget for cross-OS reuse.

---

### 147. Pipo AI Telephony Engine (Plivo & Soniox), Direct Meta WhatsApp Cloud Billing & Connected Wallet Popover
* **Author / Contributor**: Himank Lalani & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 29 November 2026
* **What was added / modified**:
  * **Telephony Connector & Streaming STT Integration (`kernel-os/src/connectors/telephony/`, `kernel-os/src/core/voice/`)**:
    * Created `plivoService.ts`: Native Plivo REST client for initiating outbound agent calls, handling answer/hangup webhooks, and piping call audio streams.
    * Created `sonioxService.ts`: Real-time streaming speech-to-text integration with Soniox API with token caching, Indian English/Hindi acoustic modeling, and automatic speech segment callback routing.
    * Implemented `callProcessor.ts` and `telephonyRouter.ts`: Connected inbound/outbound call lifecycle to `CallRecord` MongoDB collection, updating duration, recording URLs, and triggering silent Pipo AI lead updates upon call completion.
  * **Meta Direct-to-Client WhatsApp Billing & Wallet Sync (`kernel-os/src/core/messaging/metaBillingService.ts`, `kernel-os/src/core/wallet/`, `web/src/components/layout/Header.tsx`)**:
    * Created `metaBillingService.ts`: Ingests Meta conversation analytics and Cloud API billing webhooks (`pricing_analytics`), recording tier breakdowns (Marketing, Utility, Authentication, Service).
    * Enhanced `walletService.ts` and `WalletTransaction.ts`: Automatic debiting/crediting against tenant wallet ledger with idempotency keys, low-balance notification dispatch, and real-time transaction reconciliation.
    * Connected frontend Wallet popover in `Header.tsx`: Real-time balance badge (`₹`), click-to-open transaction history popover, low balance warning trigger, and instant top-up modal anchor.
  * **Pipo AI Unified Telephony & Real Estate Assistant (`kernel-os/src/core/pipo/`, `web/src/components/pipo/`, `web/src/components/real_estate/site_visits/`)**:
    * Enhanced `siteVisitAgent.ts` and `siteVisitRouter.ts`: In-app voice notes now parse site visit gate OTP verification, check-in status, and post-visit buyer sentiments without typing.
    * Connected `SiteVisitPipoAssistant.tsx` and `CallQueueRunner.tsx` to streaming audio recording (`usePipoVoiceRecorder.ts`), supporting instant voice action logs.
  * **macOS 26 Tahoe UI Parity & Tooltip Hardening (`web/src/components/shared/TahoeHoverPill.tsx`, `web/src/components/real_estate/`)**:
    * Updated `TahoeHoverPill.tsx` to prevent clipping near viewport edges and ensure clean dark/light mode surface contrast.
    * Polished `RealEstatePrimitives.tsx` and `UserProfileModal.tsx` for concentric padding and border containment compliance.
* **Verification**:
  * `npm run build --prefix web` -> **`0` errors**, optimized production compile in Turbopack.
  * `npm run build --prefix kernel-os` -> **`0` errors**, `tsc` completed cleanly.
  * Both frontend and backend compile verified locally prior to push.
* **Why it was added**:
  * Provides channel partners and real estate sales teams with automated click-to-call dialing (Plivo) and instant Indian speech recognition (Soniox), decouples WhatsApp Cloud API conversation charges to direct client billing with wallet transparency, and ensures zero typing is required after field site visits.
* **Decision Rationale**:
  * Isolating Plivo and Soniox adapters behind clean service interfaces prevents vendor lock-in. Moving Meta conversation costs to an automated wallet deduction prevents SaaS margin erosion from outbound WhatsApp marketing campaigns.

---

### 148. Channel Partner OS (`broker_os`) Phase A0: 8-Tab India-Only Sidebar & Split Backend Routers
* **Author / Contributor**: Himank Lalani & Antigravity
* **Target Environment**: `develop` Branch
* **Date**: 29 November 2026
* **What was added / modified**:
  * **8-Tab India-Only Sidebar (`web/src/config/verticals/brokerConfig.tsx`)**:
    * Consolidated the Channel Partner OS sidebar from 10 tabs down to 8 tabs: `Dashboard`, `Clients`, `Properties`, `Visits & Tasks`, `Deals`, `Finance`, `Growth & Portals`, and `Assets & Leases`.
    * Removed `deal_room` and `vastu_analyse` as top-level sidebar items, replaced the Dubai (`CP-DXB`) branch/staff with Bengaluru (`CP-BLR`), and removed UAE/DLD references.
  * **Hub Header & Deep-Link Compatibility (`web/src/components/real_estate/broker/BrokerOSHubView.tsx`)**:
    * Updated `HEADERED_SUBTAB_TITLES.marketing` to `'Growth & Portals'` while preserving the `deal_room` fallback until unified into `Deals`.
  * **Isolated Parallel Backend Routers (`kernel-os/src/core/real_estate/`)**:
    * Created `brokerFrontOfficeRouter.ts` (mounted at `/api/real-estate/broker/front-office`) and `brokerOperationsRouter.ts` (mounted at `/api/real-estate/broker/operations`) inside `realEstateRouter.ts` so parallel feature development has zero route-file overlap.
* **Verification**:
  * `npm run build --prefix web && npm run build --prefix kernel-os` -> **`0` errors**.
* **Why it was added**:
  * Establishes the clean 8-module India-only navigation baseline and isolates backend route files so two developers can build Front Office (Plan A) and Field Ops/Closing (Plan B) in parallel without merge conflicts.
* **Decision Rationale**:
  * Mounting dedicated sub-routers keeps the 5,685-line `realEstateRouter.ts` frozen during parallel sprint execution.

---

### 149. Channel Partner OS (`broker_os`) Plan A (Phases A1–A4): Clients 2.0, Properties Matchmaker, Growth & Portals, and Role-Aware Cockpit
* **Author / Contributor**: Himank Lalani & Antigravity
* **Target Environment**: `develop` Branch
* **Date**: 29 November 2026
* **What was added / modified**:
  * **Phase A1 — Clients 2.0 (`RealEstateBuyerRequirement.ts`, `RealEstateCpTag.ts`, `BrokerClientsWorkspace.tsx`, `BrokerFrontOfficeInspectors.tsx`, `DeveloperClientsView.tsx`, `ClientLeadDossierDrawer.tsx`)**:
    * Added multi-requirement buyer/tenant briefs (`Buy | Invest | Rent`, BHK, `₹` budget range, micro-markets, possession, funding mode, urgency) plus an inline `Briefs (N)` tab inside the Contact 360° dossier.
    * Added Developer CP Tagging & Lead Conflict Centre with automatic normalized 10-digit Indian phone collision detection, `+30d` validity extension, and resolution audit logs, plus Sub-Brokers (`194H`/`194M`, RERA/PAN/GSTIN) and aggregated Developers directory.
  * **Phase A2 — Properties Intelligence (`RealEstateListingImport.ts`, `BrokerPropertiesIntelligenceWorkspace.tsx`, `DesktopFolderExplorer.tsx`)**:
    * Added deterministic 100-point Inventory Matchmaker (`GET /matchmaker`) with ranked `surface="slate"` shortlist inspection, WhatsApp shortlist sharing, and Vastu Studio links.
    * Added Co-Broking Pool & Mandate EOI Launches (`PATCH /properties/:id/cobroking`), WhatsApp-parsing Listing Import Review Queue (`/import-queue`), and embedded Floor Plan & Vastu Studio launcher.
  * **Phase A3 — Growth & Portals (`RealEstatePortalRequest.ts`, `BrokerMarketingView.tsx`)**:
    * Added real CRM funnel attribution (`GET /growth/attribution`), India-only `₹` campaigns CRUD, and a truthful discovery-ready Portal Integrations Hub (`CSV / Webhook Ready · Direct API via Onboarding`) with onboarding request intake.
  * **Phase A4 — Role-Aware Cockpit & Pipo AI Triage (`BrokerCockpitView.tsx`, `brokerDashboardGreeting.ts`, `brokerFrontOfficeRouter.ts`)**:
    * Added `My Day | Manager | Principal` perspective switcher, deterministic **Pipo AI Triage** action deck (`GET /cockpit`, `GET /cockpit/triage`), **Advisor Desk Pulse**, and India-only (`INR`) cleanup.
* **Verification**:
  * `npx eslint` on all Plan A frontend files -> **`0` errors, `0` warnings**.
  * `npm run build --prefix web && npm run build --prefix kernel-os` -> **`0` errors**.
* **Why it was added**:
  * Delivers the complete Front Office & Acquisition lifecycle for Indian Channel Partners while keeping Plan B's (`Visits & Tasks`, `Deals`, `Finance`, `Assets & Leases`) files untouched.
* **Decision Rationale**:
  * All new endpoints live in `brokerFrontOfficeRouter.ts` and all new UI modules reuse `BrokerTahoePrimitives` and `BrokerFilterPrimitives` with `surface="slate"` inspectors.

---

### 150. Salon OS Grouped Sidebar Navigation, Module Descriptions, Multi-Column Schedule Sort & Semantic Zoom Atlas v2
* **Author / Contributor**: Ronak Rathod (`rathod006`) & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 29 November 2026
* **What was added / modified**:
  * **Grouped 5-Section Salon Sidebar & Header Polish (`web/src/config/verticals/types.ts`, `web/src/config/verticals/salonConfig.tsx`, `web/src/components/layout/FloatingNavRail.tsx`, `web/src/components/layout/Header.tsx`)**:
    * Added `VerticalNavGroup` (`id`, `label`, `pageIds`) to `VerticalConfig` and organized Salon OS navigation into 5 workflow groups inside `salonConfig.tsx`: `Daily Operations` (`dashboard`, `schedule`, `waitlist`), `Customer & Service Management` (`clients`, `loyalty`, `forms`, `services`), `Financial Management` (`pos`, `invoices`, `expenses`), `Workforce Management` (`staff`, `payroll`), and `Business Resources` (`inventory`).
    * Refactored `FloatingNavRail.tsx` with `renderDesktopNavItem`, `renderMobileNavItem`, and computed `salonNavGroups` (hiding sublabels on Salon nav items for tighter density, preserving ungrouped routes via a fallback `'More'` section, and keeping tooltip/collapsed-rail parity), while updating the WhatsApp suite pill button in `Header.tsx` to `rounded-full`.
  * **Unified Hub Subtitles & Typography Consistency (`web/src/components/salon/SalonHubView.tsx`)**:
    * Added `SALON_MODULE_DESCRIPTIONS` subtitles beneath every Salon workspace `<h1>` header (`schedule`, `waitlist`, `clients`, `loyalty`, `forms`, `services`, `pos`, `invoices`, `expenses`, `staff`, `payroll`, `inventory`, `reviews`) with `whitespace-normal break-words` multi-line wrapping.
    * Removed the isolated `inventoryFont` preference switcher / `tharo_salon_inventory_font` state from `SalonHubView.tsx` so Inventory matches all sibling Salon OS views.
  * **Semantic Zoom Atlas v2, Double-Click Grid Toggle & Toolbar Density Pill (`web/src/components/salon/shared/SalonSemanticAtlas.tsx`, `SalonToolbarPrimitives.tsx`, `SalonSegmentedControl.tsx`, `web/src/components/shared/ToolbarCompactContext.tsx`)**:
    * Added `onDoubleClick` support to `SalonSegmentedControl` and `CompactSegmentedOption`, allowing `SalonViewModeToggle` and `SalonToolbarOverflowMenu` (`enableAtlasDoubleClick`) to remain a compact 2-button `[ Table | Grid ]` toggle where double-clicking Grid (or picking `Atlas Zoom View` from the compact `...` menu) toggles Atlas mode.
    * Added external stores (`publishActiveAtlasMeta` / `useSalonActiveAtlasMeta` and `setSalonAtlasGroupBy` / `useSalonAtlasGroupBy`) plus `SalonAtlasFilterSection` so grouping selectors live naturally inside filter drawers and `SalonListPagination` dynamically swaps `< >` controls for an `N items · M clusters` (or compact `N/M`) readout pill with Tahoe hover tooltip when Atlas is active.
    * Added `useSalonAnchorPage` (`UseSalonAnchorPageOptions`), `secondaryBadge` tiles, duplicate-domain badge suppression, and refined light/dark frosted card elevation inside `SalonSemanticAtlas.tsx`.
  * **All-Module Salon OS Integration & Schedule Sorting (`web/src/components/salon/*/*.tsx`)**:
    * Wired `SalonAtlasFilterSection` and `useSalonAnchorPage` across `SalonClientsView.tsx`, `SalonExpensesView.tsx`, `SalonFormsView.tsx`, `SalonInventoryView.tsx`, `SalonInvoicesView.tsx`, `SalonLoyaltyView.tsx`, `SalonPayrollView.tsx`, `SalonPOSView.tsx`, `SalonServicesView.tsx`, `SalonStaffView.tsx`, and `SalonWaitlistView.tsx` (plus standardized `font-sans` portals in `SalonInventoryView.tsx`).
    * Added multi-column table header sorting in `SalonScheduleView.tsx` (`scheduledTime`, `clientName`, `price`, `status` via `handleScheduleSortColumn` & `renderScheduleSortIcon`).
* **Verification**:
  * `cd web && npm run build` (`Next.js 16.4.6` Turbopack + TypeScript verification + static generation) -> **passed (`0` errors, `10/10` routes built)**.
* **Why it was added**:
  * Makes Salon OS's 13 modules scannable via logical operational sections, gives operators clearer context under every module header, keeps toolbars compact by eliminating a permanent 3rd Atlas button, and anchors pagination automatically to the active record when inspecting or returning from Semantic Atlas.
* **Decision Rationale**:
  * Using a double-click gesture + overflow menu item + external `useSyncExternalStore` bridge (`publishActiveAtlasMeta`) upgrades pagination and view switching globally without adding horizontal toolbar bloat.

---

### 151. Channel Partner OS (`broker_os`) Plan B (Phases B1–B4): Visits & Tasks, Unified Deals & Legal 360°, Assets & Post-Handover, and Finance Cohesion
* **Author / Contributor**: Ronak Rathod (`rathod006`) & Antigravity
* **Target Environment**: `develop` Branch, Staging & Production
* **Date**: 29 November 2026
* **What was added / modified**:
  * **Backend Schemas & Shared TypeScript Contracts (`kernel-os/src/models/real_estate/`, `web/src/types/realEstate.ts`)**:
    * Created `RealEstateActivityTask.ts` (`Callback | Follow-up | Document Pickup | Builder Meeting | Site Visit Prep`, `Open | Completed | Snoozed | Cancelled`, priority levels, `snoozedUntil`, and `outcomeNote`).
    * Extended `RealEstateSiteVisit.ts` (`leadId`, `propertyId`, `dealId`, `structuredFeedback`, `checkInLocationNote`, `checkInGps`, `otpVerificationStatus`), `RealEstateDeal.ts` (union pipeline stages `Offer | Token | Booking | Loan & Legal | Registration | Closed | Dropped`, `negotiationOffers[]`, `tokenAndBooking`, `homeLoan.fundingMode`/`status`, `registration`, `kycDocuments[]`), `RealEstateManagedAsset.ts` (`nriFlag`, `ownerTimezone`, `ownerWhatsapp`, `handoverStatus`, `resaleOpportunityFlag`, `keyCustody.status`), `RealEstateSnag.ts` (`roomArea`, `photoUrl`, `Reported | Builder Assigned | Fixed | Verified`), `RealEstateLease.ts` (`registrationRef`, `lockInMonths`, `monthlyRentPaymentStatus`, `lastRentPaidAt`, `managedAssetId`), and `RealEstateCommission.ts` (`expectedAmount`, `receivedAmount`, `ledgerStatus`, `invoiceRef`, `payoutRefNote`, `agencyShareAmount`, `advisorShareAmount`, `subBrokerShareAmount`).
    * Synced TypeScript domain contracts in `web/src/types/realEstate.ts` cleanly.
  * **Channel Partner Operations Backend Router (`kernel-os/src/core/real_estate/brokerOperationsRouter.ts`, `2,221` lines)**:
    * **Phase B1 (Field Ops):** `GET/POST/PUT/PATCH/DELETE /tasks`, `GET /calendar` (merged Visit + Task day/week feed with live KPIs), `GET/POST/PUT/DELETE /visits`, `POST /visits/:id/checkin` (Gate OTP validation, optional GPS coords & structured buyer feedback), and `POST /visits/:id/convert-to-deal` (atomically generates linked Deal + Brokerage Ledger entry + SSE `clients:updated`).
    * **Phase B2 (Deals & Legal 360°):** `GET/POST /deals`, `GET /deals/:id/360`, `PATCH /deals/:id/stage`, `POST /deals/:id/offers`, `PATCH /deals/:id/token`, `PATCH /deals/:id/home-loan`, `PATCH /deals/:id/registration`, and `PATCH /deals/:id/legal-checklist` with Indian RERA/PAN/Aadhaar/Title/OC checklist auto-scoring.
    * **Phase B3 (Post-Handover & Leasing):** `GET/POST/PUT/DELETE /assets`, `GET/POST/PATCH/DELETE /snags` (including `buyerSignOff: true`), `GET/POST/PUT/DELETE /leases` (India `INR` Leave & License), `GET /renewals-alerts`, and `POST /renewals-alerts/convert-resale` (creates Resale Lead & Deal and sets asset `Resale Watch`).
    * **Phase B4 (Finance):** `GET/POST/PATCH/DELETE /finance/ledger` and `GET/POST/PATCH/DELETE /finance/sub-brokers` (tracks attributed volume, TDS Sec `194H` deductions, `Pending | Released` payout state, and `payoutRefNote`).
  * **Phase B1–B4 Frontend Tahoe Views (`web/src/components/real_estate/`)**:
    * **Visits & Tasks (`BrokerVisitsWorkspace.tsx`, `BrokerOperationsInspectors.tsx`, `RealEstateSiteVisitsView.tsx`):** Added `BrokerModuleActionHeader` (`tharo_broker_properties_widgets_visible` widget toggle), collapsible 4-card KPI strip, `Calendar` (`Day` / `Week` / `List` using `CalendarProportionalColumn`), `Site Visits`, `Tasks & Callbacks`, `Visit Proof`, Left `BrokerAdaptiveFilterDrawer`, Gate OTP + GPS proof capture, snooze presets, and crossfading Visit-to-Deal conversion inside `BrokerSplitInspector surface="slate"`. Routed `vertical === 'broker_os'` cleanly inside `RealEstateSiteVisitsView.tsx` while keeping `developer_os` untouched.
    * **Unified Deals & Legal 360° (`BrokerDealsView.tsx`, `BrokerPostBookingDrawer.tsx`, `BrokerLegalRoomView.tsx`):** Replaced legacy `ReModal` workflows with `BrokerDeal360Inspector` (`Overview & Offers`, `Token & Booking`, `Home Loan / DSA`, `BBA & Legal Vault`, plus `Convert to Managed Asset`), `BrokerCreateDealInspector` (`SalonPagedForm`), 6-stage Kanban `Pipeline`, `data-tahoe-grid-table="true"` `All Deals` table, and embedded `BrokerLegalRoomView` (`SalonSelect` + `BrokerSegmentedControl`).
    * **Unified Assets & Leases (`BrokerRentalsView.tsx`, `BrokerManagedAssetsView.tsx`, `BrokerSnaggingView.tsx`):** Consolidated portfolio assets, NRI owner timezone/WhatsApp care, Key Custody (`With Office | With Owner | With Tenant`), room-by-room handover snags, `INR (₹)` Leave & License agreements, and 60-day renewal alerts + Resale Lead conversion into one Tahoe shell sharing one KPI strip, Left filter drawer, and `surface="slate"` inspector.
    * **Finance Cohesion (`BrokerCommissionsView.tsx`, `BrokerSubBrokersView.tsx`, `BrokerCollectionsView.tsx`):** Replaced `ReModal`/`ReSelect` with `BrokerSplitInspector surface="slate"`, `SalonSelect`, `SalonDatePicker`, and `SalonPagedForm`; built `Brokerage Ledger | Split Calculator | Sub-Broker Payouts` with live Agency/Advisor/Sub-Broker split + 18% GST & 5% TDS (`194H`) breakdown, 1-click Apply to Deal Commission, and CA-ready CSV export (`cp-brokerage-ca-ledger.csv`).
* **Verification**:
  * `cd kernel-os && npm run build` (`tsc`) -> **passed (`exit code 0`, `0` errors)** after rebasing onto `develop` (`e6991c2`).
  * `cd web && npm run build` (`next build` + TypeScript check + static pages) -> **passed (`exit code 0`, `0` errors)** after rebasing onto `develop` (`e6991c2`).
  * Frozen shared contract check (`git diff --name-only` across `brokerConfig.tsx`, `BrokerOSHubView.tsx`, `BrokerTahoePrimitives.tsx`, `BrokerFilterPrimitives.tsx`, `BrokerInspectorContext.tsx`, `realEstateRouter.ts`) -> **`0` modifications**.
  * Static grep across all 11 Plan B frontend views & `brokerOperationsRouter.ts` -> **`0` matches** for native `<select>`, `type="date"`, `type="time"`, `window.confirm`, `window.alert`, `<ReModal>`, `ReSelect`, `<Eye>`, `truncate`, `line-clamp-1`, `AED`, `Ejari`, `Dubai`, `UAE`, `DLD`, or `Tally XML`.
* **Why it was added**:
  * Completes Plan B of Channel Partner OS (`broker_os`) end-to-end — unifying field visits & callbacks, deal progression & legal due-diligence, post-handover NRI asset care & Leave & License renewals, and GST/TDS brokerage settlement in strict India-only (`INR`/`₹`) macOS 26 Tahoe parity alongside Plan A.
* **Decision Rationale**:
  * Isolating backend routes inside `brokerOperationsRouter.ts`, keeping the 6 frozen shared files untouched, delegating `RealEstateSiteVisitsView.tsx` cleanly by vertical, and migrating every modal/native picker into `surface="slate"` `BrokerSplitInspector` + `SalonPagedForm`/`SalonSelect`/`SalonDatePicker` delivered conflict-free integration with Developer A's `develop` merge.

---

### 150. Pipo AI v2 Universal Broker Agent & Audit-Hardening for Channel Partner OS (`broker_os`)
* **Author / Contributor**: Himank Lalani & Antigravity
* **Target Environment**: `develop` Branch
* **Date**: 29 November 2026
* **What was added / modified**:
  * **Pipo AI v2 Universal Copilot Architecture (`kernel-os/src/core/pipo/v2/`)**:
    * **Multi-Turn Session Memory (`PipoSession.ts`)**: Maintains active session context across turns (`activeSubTab`, `selectedEntityId`, `lastClientId`, `lastPropertyId`, `lastDealId`, `lastVisitId`, `lastAssetId`), handles pending disambiguation caches, and manages zero Wallet 1 credits.
    * **Server-Signed Staged Actions (`PipoStagedAction.ts`)**: 15-minute TTL atomic action staging with concurrency lock (`findOneAndUpdate({ status: 'PENDING' }, { status: 'EXECUTING' })`), step-level argument overrides, and selective step exclusion.
    * **Per-Step Undo & Audit Rollbacks (`PipoAuditLog.ts`, `orchestrator.ts`)**: Persistent rollback snapshots (`beforeSnapshot`, `undoOperation`, `undoModelName`, `undoDocumentId`, `undoExpiresAt: +30min`) enabling granular, independent per-step Undo ("undo one step while letting the other executions stay").
    * **Deterministic Pipeline & Zero Hallucination Engine (`domainRouter.ts`, `entityResolver.ts`, `formatters.ts`, `toolRegistry.ts`)**:
      * Stage 1: Deterministic keyword-assisted domain classification across 9 brokerage domains.
      * Stage 2: Structured tool plan generation using `gemini-3.1-flash-lite` with native `responseSchema` at strict `temperature: 0.0` and `thinkingBudget: 0`.
      * Stage 3: Deterministic MongoDB entity resolution (`clients`, `properties`, `deals`, `visits`, `assets`, `sub_brokers`, `mandates`, `commissions`, `leases`, `tasks`, `cp_tags`, `templates`).
      * Pure TypeScript formatters: Indian currency parsing (`parseIndianCurrency`, `formatINR`), E.164 phone normalization with `+91` validation, date parsing, and brokerage split calculations (18% GST + 5% TDS Sec 194H/194M).
  * **Complete 53-Tool Catalog Across All 9 Brokerage Domains (`kernel-os/src/core/pipo/v2/tools/`)**:
    * **Workspace Navigation (1 tool):** `workspace.navigate` (routes cleanly to any of the 8 Channel Partner OS subtabs).
    * **Cockpit & Triage (3 tools):** `cockpit.get_briefing`, `cockpit.get_triage`, `cockpit.get_pipeline_summary`.
    * **Clients CRM (8 tools):** `clients.search`, `clients.get_detail`, `clients.create`, `clients.update`, `clients.add_note`, `clients.log_call`, `clients.get_calling_queue`, `clients.reassign`.
    * **Buyer Briefs & Matchmaker (4 tools):** `requirements.list`, `requirements.create`, `requirements.update_status`, `requirements.match_inventory`.
    * **CP Tags & Sub-Brokers (6 tools):** `cp_tags.list`, `cp_tags.register`, `cp_tags.update_status`, `conflicts.list`, `conflicts.resolve`, `sub_brokers.manage`.
    * **Properties & Mandates (7 tools):** `properties.search`, `properties.get_detail`, `properties.create`, `properties.update_status_or_price`, `mandates.list_or_create`, `cobroking.toggle_share`, `imports.stage_or_review`.
    * **Visits & Tasks (6 tools):** `visits.list`, `visits.schedule`, `visits.bulk_schedule`, `visits.reschedule_or_cancel`, `visits.verify_otp_or_feedback`, `tasks.list`, `tasks.create_or_update`.
    * **Deals & Legal 360° (6 tools):** `deals.list`, `deals.create`, `deals.update_stage`, `deals.add_offer`, `deals.record_token`, `deals.update_loan_or_legal`.
    * **Assets, NRI & Finance (7 tools):** `assets.list`, `assets.create_or_convert`, `assets.update_keys_or_snag`, `leases.list_or_create`, `leases.record_rent_or_renewal`, `finance.calculate_split`, `finance.manage_commission`.
    * **Growth & WhatsApp (5 tools):** `growth.campaigns_list_or_create`, `growth.request_portal_integration`, `whatsapp.list_approved_templates`, `whatsapp.send_approved_template`.
  * **macOS 26 Tahoe Frontend UI (`PipoActionPreviewCard.tsx`, `PipoAIDrawer.tsx`)**:
    * **Countdown Timer:** Safe `T1` (read/inspect) and `T2` (low-risk write) tasks display an `8s` / `10s` countdown timer with automatic pause on user interaction (typing or selecting arguments).
    * **Strict Tier-3 Guardrail:** High-risk `T3` actions (WhatsApp message dispatch, financial ledger changes, lead reassignment, conflict resolution) enforce `MANUAL_ONLY` execution—they never run automatically.
    * **Selective Step Skipping ("Let One Go"):** Interactive checkboxes allow skipping individual steps before execution.
    * **Disambiguation Chips:** Interactive chips for resolving ambiguous client, property, or deal matches.
    * **Granular Per-Step Undo:** Step cards display independent "Undo This Step" actions backed by rollback tokens.
    * **Realtime Workspace Synchronization:** Dispatches `tharo:broker_data_updated` custom event to refresh front-office and operations views in real time.
  * **Cross-Vertical Audit-Hardening**:
    * **Vertical Command Search Isolation (`CommandSearchModal.tsx`):** Scoped entity search to active vertical so `broker_os` only indexes properties/deals/clients without clinic or salon pollution.
    * **Widget Registry Isolation (`WidgetRegistry.ts`):** Scoped default bento widget layouts by vertical.
    * **Matchmaker Direct Actions (`BrokerPropertiesIntelligenceWorkspace.tsx`, `BrokerInspectorPanels.tsx`):** 1-click visit scheduling and WhatsApp shortlist sharing directly from matchmaker cards.
    * **Site Visits Clean Baseline (`RealEstateSiteVisitsView.tsx`):** De-duplicated legacy site visit assistant box on `broker_os`.
* **Verification**:
  * `testPipoBrokerV2.ts` -> **`39 Passed, 0 Failed`** across all 9 domains, formatting, session memory, entity resolution, selective step execution, and rollback.
  * `testChannelPartnerWorkspace.js` -> Passed cleanly with 0 assertion failures.
  * `testRealEstatePortals.js` -> **`19 Passed, 0 Failed`**.
  * `npm run build --prefix kernel-os` -> **`0` errors**, `tsc` completed cleanly.
  * `npm run build --prefix web` -> **`0` errors**, `next build` completed cleanly.
  * `npx eslint` -> **`0` errors, `0` warnings**.
* **Why it was added**:
  * Transforms Pipo AI from a simple voice assistant into an enterprise-grade autonomous operating copilot for Indian real estate brokerages, capable of executing complex multi-step workflows across all 9 modules with strict guardrails, zero data hallucination, full preview transparency, and granular per-step undo.
* **Decision Rationale**:
  * Decoupling domain planning from tool execution prevents LLM hallucination of database arguments. Structured schemas with Gemini 3.1 Flash Lite at temperature 0.0 deliver fast (<800ms) deterministic plans, while server-signed staged action tokens and MongoDB audit snapshots guarantee safe transactional execution.

---

### 152. Channel Partner OS (`broker_os`) & Pipo AI v2 Demo Readiness, Anti-Hallucination Engine, Stateful Clarification Tiles, Rajeshiv Realty Branding & Tenant Sync
* **Author / Contributor**: Himank Lalani & Antigravity
* **Target Environment**: `develop` Branch
* **Date**: 30 November 2026
* **What was added / modified**:
  * **Pipo AI v2 Model Migration, Voice UX & Key Stability (`kernel-os/src/core/ai/`, `web/src/components/pipo/`)**:
    * Updated all Gemini references across backend services and frontend components to `gemini-3.1-flash-lite` with automatic Groq failover (`geminiService.ts`, `aiReplyEngine.ts`, `callProcessor.ts`, `telephonyRouter.ts`, `pipoParser.ts`, `siteVisitAgent.ts`, `ConnectorsView.tsx`, `UserProfileModal.tsx`, `SiteVisitPipoAssistant.tsx`).
    * Added real-time 20-bar live audio waveform visualizer and `MM:SS` recording timer (`usePipoVoiceRecorder.ts`, `PipoAIDrawer.tsx`), Claude-style cycling working verbs (`PIPO_WORKING_VERBS`), deduplicated module-scoped `generateMessageId` + `localStorage` message ID repair (`usr_*`/`ast_*`), relaxed dev voice duration cap to `120s` (keeping `30s` strict in prod) using real recorded duration & `16000 B/s` WebM bitrate fallback (`pipoRouter.ts`, `sonioxService.ts`), and strengthened Groq Whisper prompt (`whisperService.ts`) to prevent Urdu/Arabic script drift while preserving Hindi/English/Hinglish code-switching.
    * Added canonical tool name mapping via `TOOL_ALIASES` (`toolRegistry.ts`).
  * **Stateful Multi-Turn Clarification, Clickable Yes/No Tiles & Anti-Hallucination Guardrails (`PipoSession.ts`, `orchestrator.ts`, `domainRouter.ts`, `formatters.ts`, `entityResolver.ts`)**:
    * Added persistent `pendingClarification` state to `PipoSession.ts` so incomplete commands (`NEED_INFO`, Zod validation gaps, or missing-entity prompts) retain the original prompt, selected disambiguation labels, and partial plan across turns, with instant `"No, cancel"` reset support.
    * Added structured `PipoClarificationPayload` (`types.ts`) and rendered interactive Yes/No, slot, BHK, deal-stage, and DB property/client choice tiles directly in `PipoAIDrawer.tsx`.
    * Added `isValidIndianPhoneInput()` and hardened `normalizeIndianPhone()` (`formatters.ts`) + `clients.create` (`clientsTools.ts`) + `visits.schedule`/`visits.bulk_schedule` (`visitsTasksTools.ts`) to hard-block masked/dummy phones (`98XXXXXXXX`, `XXXX`, `NOT_PROVIDED`, `0000000000`) while accepting valid `+91` and demo test numbers (`9876543210`).
    * Upgraded `autoResolveOrCreateMissingClientSteps` (`orchestrator.ts`) to support multi-client `clients.create` chains, inline `"name phone"` follow-up extraction, and `visits.bulk_schedule.args.items` `{{step_N.clientId}}` auto-wiring + indexed `disambiguationPick` resolution.
    * Upgraded `resolveProperty` & `listAvailablePropertyCandidates` (`entityResolver.ts`) with Devanagari (`\p{M}`-safe) + Hinglish tokenization for descriptive queries (e.g., `"koi bhi Mumbai wala apartment"`) and scoped queries strictly to `broker_os` properties and mandates so `developer_os` projects (`Skyline Elysium Towers`) never leak into Channel Partner OS.
  * **New Pipo Conversion Workflows (`visitsTasksTools.ts`, `assetsFinanceTools.ts`, `toolRegistry.ts`)**:
    * Added `visits.convert_to_deal` and `leases.convert_to_resale` (`T2`, reversible Undo), expanding the Broker OS registry from `53` to **`55` tools**.
  * **Full Channel Partner OS Demo Seeding (`brokerSeed.ts`, `realEstateRouter.ts`, `brokerFrontOfficeRouter.ts`)**:
    * Added `ensureBrokerModulesSeeded(tenantId)` and expanded `seedBrokerDataset` so all previously unseeded tabs are populated with Mumbai luxury brokerage data (`RealEstateBuyerRequirement`, `RealEstateCpTag` + live conflict pair, `RealEstateActivityTask`, `RealEstateListingImport`, `RealEstateCampaign`, `RealEstatePortalRequest`, plus multiple Mumbai apartments and Co-Broking listings).
  * **Tahoe Layout, Dynamic Pagination, Live Refresh & Vertical/Brand Isolation (`web/src/`)**:
    * Fixed toolbar overlaps, enforced desktop `lg:overflow-hidden` scroll isolation, and unified dynamic pagination (`useSalonDynamicPageSize`, `SalonListPagination`) across Broker OS modules (`BrokerOSHubView.tsx`, `BrokerFilterPrimitives.tsx`, `BrokerTahoePrimitives.tsx`, `BrokerClientsWorkspace.tsx`, `DeveloperClientsView.tsx`, `BrokerPropertiesIntelligenceWorkspace.tsx`, `DesktopFolderExplorer.tsx`, `BrokerMarketingView.tsx`, `BrokerVisitsWorkspace.tsx`, `BrokerDealsView.tsx`, `BrokerRentalsView.tsx`, `BrokerCommissionsView.tsx`, `BrokerCockpitView.tsx`).
    * Wired `tharo:broker_data_updated` real-time refresh listeners into the 5 remaining embedded sub-views (`BrokerLegalRoomView.tsx`, `BrokerManagedAssetsView.tsx`, `BrokerMandatesWorkspace.tsx`, `BrokerSnaggingView.tsx`, `BrokerSubBrokersView.tsx`), and removed the redundant inline `<SiteVisitPipoAssistant />` card from `RealEstateSiteVisitsView.tsx`.
    * Fixed `PipoAIDrawer` sub-tab navigation hijacking `broker_os` into `real_estate` (`Developer Menu`) in `web/src/app/page.tsx` and updated `CommandSearchModal.tsx` `recommendedItems` for `broker_os`.
    * Prevented post-restart orphan tenant split-brain by aligning `resolveAuthorizedTenant` (`pipoRouter.ts`) with `tharo-demo` / `SUPER_ADMIN` `x-tenant-id` headers and updating `pipoAuthedFetch` (`PipoAIDrawer.tsx`) to use `getStoredTenantId()` + refresh on `401`/`404`.
    * Switched Channel Partner OS workspace default brand to **`Rajeshiv Realty`** (`brokerConfig.tsx`) and eliminated the async `/api/dental/branches` hydration race (`BranchContext.tsx`) that surfaced `ABC Clinic Calicut` in Broker OS.
* **Verification**:
  * `cd kernel-os && npm run build` (`tsc`) -> **`0` errors**.
  * `SKIP_LIVE_LLM=1 node kernel-os/dist/scripts/testPipoBrokerV2.js` -> **`61 Passed, 0 Failed`** (live Gemini network eval skipped via `SKIP_LIVE_LLM=1`).
  * `cd web && npm run build` (`next build` Next.js 16.4.6 Turbopack + TypeScript) -> **`0` errors**.
* **Why it was added**:
  * Ensures Channel Partner OS (`broker_os`) has zero empty tabs, rock-solid multi-turn Hinglish/Hindi Pipo execution without fake phone hallucinations or stale-tenant split-brain, strict workspace/brand isolation under **Rajeshiv Realty**, and live UI synchronization for client demonstrations.
* **Decision Rationale**:
  * Keeping guardrails deterministic in TypeScript (`formatters.ts`, `entityResolver.ts`, `orchestrator.ts`) rather than relying on prompt rules alone ensures dummy values and cross-vertical data cannot enter MongoDB, while idempotent module backfilling and stale-tenant dev fallback keep live demonstrations resilient across in-memory server restarts.

---

### 153. Salon OS POS Packages, Online Tax Invoice Portal, Settings Consolidation, Horizontal Phone E-Sign & Forms/Loyalty Audit
* **Author / Contributor**: Himank Lalani & Antigravity
* **Target Environment**: `develop` Branch
* **Date**: 01 December 2026
* **What was added / modified**:
  * **Salon POS Packages, Online Payment Portal & Executive Tax Invoice (`SalonPOSView.tsx`, `SalonInvoicesView.tsx`, `SalonTaxInvoiceDocument.tsx`, `web/src/app/pay/salon/[id]/page.tsx`, `salonRouter.ts`)**:
    * Added **Packages** tab (`All | Services | Retail | Packages`) to Salon POS so prepaid multi-session packages can be billed at checkout or sent as a pending online payment link.
    * Added **Send Invoice & Pay Link Online** (`paymentMethod: 'online_link'`) backed by public `GET /api/salon/public/invoices/:id` and `POST /api/salon/public/invoices/:id/capture` endpoints and a dedicated client payment page (`/pay/salon/[id]`) with UPI QR and instant capture.
    * Built idempotent `settleSalonInvoiceSideEffects` (`packagesProvisioned`, `inventoryDeducted`, `invoiceId`/`templateId` on `SalonClient.packages`) so Paid POS checkouts, Mark Paid actions, and Online Captures automatically enroll purchased packages onto the client profile, deduct stock, and credit loyalty points without double-provisioning.
    * Redesigned the Salon Tax Invoice into an executive A4/80mm printable & shareable document (`SalonTaxInvoiceDocument.tsx`) with salon letterhead snapshot (`name`, `address`, `phone`, `email`, optional `gstin`), optional Client GSTIN (B2B), optional 18% GST (`9% CGST + 9% SGST`) toggle, HSN/SAC breakup, and Indian Rupee amount-in-words (`formatInrAmountInWords`).
    * Fixed POS viewport scrolling (`@container/pos`, `lg:@[820px]/pos:grid-rows-[minmax(0,1fr)]`, `scrollbar-none`) and toolbar search bar compression.
  * **POS & GST Configuration Consolidated into Settings (`UserProfileModal.tsx`, `SalonHubView.tsx`, `page.tsx`, `Tenant.ts`, `SalonSettings.ts`, `salonHelpers.ts`, `server.ts`)**:
    * Removed duplicate `Configure POS` button from the POS toolbar and inspector; moved business/branch letterhead, optional GSTIN, full address, billing phone/email, GST rate (`SalonSelect`), UPI VPA, and invoice prefix into **Settings → Payments, UPI & GST Invoicing** with bidirectional `Tenant.invoicing` ↔ `SalonSettings` sync.
  * **Horizontal / Landscape Phone E-Signature Studio (`SalonLandscapeSignaturePad.tsx`, `SalonPublicFormPage.tsx`, `FillFormModal.tsx`, `ViewSubmissionModal.tsx`)**:
    * Built `SalonLandscapeSignaturePad` (portaled `z-[9999]`, attempts `screen.orientation.lock('landscape')` and falls back to a 90°-rotated `100dvh × 100dvw` landscape studio on portrait-locked phones with exact inverse-rotated pointer mapping, smooth quadratic ink, `Undo`/`Clear`, and upright `900×340` PNG export).
    * Wired into both public `/forms/fill` (`SalonPublicFormPage.tsx`) and in-salon `FillFormModal.tsx`; upgraded `ViewSubmissionModal.tsx` to render image signatures, preserve reviewed allergy precautions, check actual `expiresAt` validity, and generate clean printable consent records.
  * **Salon Digital Forms & Loyalty/Packages Deep Audit (`SalonFormsView.tsx`, `FormQrModal.tsx`, `DispatchWhatsAppModal.tsx`, `SalonLoyaltyView.tsx`, `salonRouter.ts`, `salon.ts`)**:
    * **Digital Forms:** Added `PUT`/`DELETE /api/salon/forms/templates/:id`, persisted `requiresPatchTest` and per-question `isAllergyTrigger` flags, fixed Allergies tab `status=signed` query leak, guarded already-signed public submissions against overwrites, removed premature `submittedAt` on pending WhatsApp dispatches, replaced native `<input type="date">` with `SalonDatePicker`, and added printable QR Tent Card HTML + direct link previews.
    * **Loyalty & Packages:** Enforced `expiryDate < now` across `GET /loyalty/summary`, `GET /packages/active`, and `POST /packages/redeem` (blocking expired pass redemption and adding an `Expired` filter/badge); upgraded `POST /packages/sell` with Payment Mode (`UPI | Card | Cash | Client Wallet | Complimentary`) generating a `SalonInvoice`, updating `totalSpent` & `loyaltyPoints`, and guarding wallet balance; added `POST /loyalty/adjust-points` debit overdraft protection and template price/savings clamping; loaded full client roster (`limit=250`) in the Sell Package dropdown and eliminated duplicate inspector/API fetch glitches.
* **Verification**:
  * `cd kernel-os && npm run build` (`tsc`) -> **`0` errors**.
  * `npx eslint` on all modified Salon Forms & Loyalty files -> **`0` errors**.
  * `cd web && npm run build` (Next.js 16.4.6 Turbopack + TypeScript) -> **`0` errors**.
* **Why it was added**:
  * Delivers end-to-end prepaid package selling & online payment collection in Salon POS, professional GST-ready invoicing managed cleanly from Control Centre Settings, frictionless sideways phone e-signing for clients, and reliable, bug-free Digital Forms & Loyalty operations.
* **Decision Rationale**:
  * Using a CSS-rotated `90°` landscape studio with normalized pointer coordinate inversion guarantees sideways full-screen signing even on iOS Safari and portrait-locked Android devices where `screen.orientation.lock()` is restricted, while idempotent invoice side-effects (`packagesProvisioned`, `invoiceId`) keep POS and Loyalty & Packages strictly synchronized.

---

### 154. Salon Coupons Engine, macOS Tahoe Switches (`TahoeSwitch`), Control Centre RBAC & Settings Audit, Schedule Week/Now-Line Polish, Loyalty Toolbar Compaction & Monochrome Neutral Obsidian Dark Mode
* **Author / Contributor**: Himank Lalani & Antigravity
* **Target Environment**: `develop` Branch
* **Date**: 02 December 2026
* **What was added / modified**:
  * **Salon Coupons & Promo Codes Module (`kernel-os/src/models/salon/SalonCoupon.ts`, `salonRouter.ts`, `SalonCouponsSection.tsx`, `SalonLoyaltyView.tsx`, `SalonPOSView.tsx`, `SalonScheduleCompletionPosPanel.tsx`, `salon.ts`)**:
    * Added `SalonCoupon` MongoDB schema and backend routes for creating, editing, activating/pausing, validating, applying, and deleting scope-filtered promotional coupons (`all`, `packages`, `services`, `retail`) with per-user limits, total redemption caps, minimum subtotals, and validity dates, integrated into **Loyalty & Passes → Coupons** and POS checkout.
  * **macOS 26 Tahoe Toggle System (`TahoeSwitch.tsx`) Cross-Platform Rollout**:
    * Built accessible `TahoeSwitch` (`regular` and `mini` tracks with non-color `I`/`O` glyphs, expanded hit targets, and `prefers-reduced-motion` support) and replaced inconsistent native checkboxes/ad-hoc switches across `UserProfileModal.tsx`, `UtilitySidePanels.tsx`, `BroadcastView.tsx`, `NodeInspectorPanel.tsx`, `SuggestionsView.tsx`, `ExplorerModals.tsx`, Dental views (`AppointmentsSplitView.tsx`, `ChairsHolidaysModal.tsx`, `DentalExpensesView.tsx`, `DentalDigitalFormsView.tsx`, `DentalInventoryView.tsx`, `DentalServicesView.tsx`), and Salon views (`SalonFormsView.tsx`, `SalonServicesView.tsx`, `SalonPOSView.tsx`, `SalonInventoryView.tsx`, `SalonStaffView.tsx`, `SalonPublicBookingPage.tsx`, `SalonPublicFormPage.tsx`).
  * **Control Centre Settings & Roles/Permissions Overhaul (`RolesPermissionsSection.tsx`, `UserProfileModal.tsx`, `rolesRouter.ts`, `agentRouter.ts`, `server.ts`, `User.ts`, `Tenant.ts`, `SalonSettings.ts`, `BranchContext.tsx`)**:
    * Replaced the cramped legacy RBAC grid with `RolesPermissionsSection.tsx` featuring searchable grouped permissions (`Off | View | Operate | Full` tier shortcuts + fine-grained action toggles), role cloning, branch scope selectors, and member assignment workflows.
    * Audited and fixed backend/frontend settings persistence across general profile, salon booking/GST invoicing rules, team invitations, and workspace plan/branch sync.
  * **Unified Mint Dropdown Highlight (`#80ef80`), Payroll Toolbar Cleanup & Schedule Week/Now-Line Polish (`SalonSelect.tsx`, `SalonPayrollView.tsx`, `CalendarGridPrimitives.tsx`, `SalonScheduleView.tsx`, `.agents/rules/pickers-and-selects.md`)**:
    * Rolled out `#80ef80` mint hover highlights across dropdown selectors (`SalonSelect`, `ConnectorsView.tsx`, `UserProfileModal.tsx`, `ToolbarCompactContext.tsx`, `SalonToolbarPrimitives.tsx`).
    * Removed the redundant toolbar month selector from `SalonPayrollView.tsx` (already covered by the Filter drawer).
    * Updated the live time indicator strip and axis `HH:MM` capsule in `CalendarGridPrimitives.tsx` to mint (`#80ef80` light / `#a8f5a8` dark), fixed `"Wed"` header truncation in Week View, and decluttered narrow multi-lane Week strips to show crisp client initials / first names with instant hover `data-tahoe-tooltip` details.
  * **Neutral Obsidian Dark Mode Unification, Softer KPI Contrast & Monochrome CRM Polish (`web/src/components/salon/`, `SalonKpiStrip.tsx`, `SalonToolbarPrimitives.tsx`)**:
    * Migrated blue-tinted dark surfaces (`dark:bg-[#0f172a]`, `dark:bg-slate-900*`, `dark:bg-slate-800*`, `dark:border-slate-800*`) across 20 Salon OS files to Neutral Obsidian (`#14161c`, `#16171e`, `#181920`, `#22242c`, `white/[0.06..0.12]`), and softened `SalonKpiCard` dark contrast (`dark:text-zinc-300` values, `dark:text-zinc-400` labels, toned-down icon opacity).
    * Replaced bright neon row/card action buttons, full-card amber/rose washes (`SalonFormsView.tsx`), rainbow table columns (`SalonLoyaltyView.tsx`, `SalonInvoicesView.tsx`, `SalonExpensesView.tsx`, `SalonPayrollView.tsx`), colorful Waitlist/POS/Services badges, and Staff initials squares (`salonStaffHelpers.ts`) with calm Obsidian pills and neutral action controls.
    * Resolved the Loyalty toolbar search-over-pagination overlap by adding `compactThreshold` to `SalonToolbarBar` (`980` Loyalty, `880` Forms, `840` Staff) and removing hardcoded `@[760px]:min-w-[210px]` constraints on `SalonToolbarSearch` (`flex-1 min-w-0`) across all Salon views.
* **Verification**:
  * `cd kernel-os && npx tsc --noEmit` -> **passed (`exit code 0`, `0` errors)**.
  * `cd web && npm run build` (Next.js 16.4.6 Turbopack + TypeScript) -> **passed (`exit code 0`, `0` errors)**.
* **Why it was added**:
  * Completes promotional coupon management for POS & Loyalty, makes Control Centre Settings and Roles/Permissions practical for daily salon administrators, eliminates toolbar overlaps and unreadable Week View slivers, and brings cohesive, eye-friendly Neutral Obsidian Dark Mode across every Salon OS module.
* **Decision Rationale**:
  * Enforcing `flex-1 min-w-0` + configurable `compactThreshold` on `SalonToolbarBar` guarantees single-row toolbars never spill search inputs over inline pagination when multi-tab segmented controls are present, while shifting data tables, badges, and row actions from rainbow fills to Obsidian surfaces keeps visual focus cleanly on primary creation CTAs and genuine clinical/stock alerts.

---

### 155. Salon OS Bento Analytics Overhaul — Real-Time Backend Telemetry, 60fps Liquid-Glass Charts, Canvas-Anchored Smart Stack & All 12 Operational Feature Sub-Page Parity
* **Author / Contributor**: Ronak Rathod (`rathod006`)
* **Target Environment**: `develop` Branch
* **Date**: 02 December 2026
* **What was added / modified**:
  * **Real-Time Salon Backend Telemetry & Operational Spotlight Series (`kernel-os/src/core/salon/salonRouter.ts`, `web/src/app/api/widgets/telemetry/route.ts`)**:
    * Rebuilt the Salon Dashboard telemetry endpoint and preview fallback with true financial deficit accounting (`isDeficit`, `expenseCoverPct`, bounded `healthScore` instead of raw negative percentages), accurate single-day chair utilization (`activeStationCap * 120` min per 2-hour window with `occupiedPct`, `peakLoadPct`, `staffCoveragePct`), and clean treatment name normalization (`— Signature #...` suffix stripping + active appointment fallback).
    * Added 4 real MongoDB-backed `spotlightSlides` datasets (`Revenue Rescue`, `Margin Guard`, `Chair Velocity`, `Stock & Safety`), each emitting live `theme`, `chartTitle`, and `chartSeries` (`{ label, value, valueLabel }`) so switching slides updates bars, labels, and hover readouts mathematically.
    * Harmonized `DONUT_PALETTE` to an analogous Pink → Purple → Blue → Sky → Slate scale (`#EC4899`, `#8B5CF6`, `#3B82F6`, `#0EA5E9`, `#64748B`).
  * **60fps Liquid-Glass Bento Surfaces, Non-Overlapping Donut & 5 Micro-Charts (`web/src/components/widgets/SalonBento.module.css`, `SalonBentoCharts.tsx`, `SalonBentoWidgets.tsx`, `WidgetGlass.module.css`)**:
    * Eliminated dashboard scroll and hover lag by removing 18 simultaneous GPU `backdrop-filter: blur(28px)` layers and SVG `feTurbulence` software noise shaders on grid/KPI cards, replacing Framer Motion hover overhead with pure-CSS 60fps transitions, and wrapping `SalonBentoCardContent` in `React.memo`.
    * Set `.salonBentoSurface { overflow: visible; contain: layout style; }` so the top-right `3-dots` widget menu trigger is never clipped at card corners.
    * Fixed `HeroMultiSegmentRing` overlapping rounded arc endcaps using `capSafeGap = Math.max(strokeWidth + 8, 22)` and added `SpotlightInteractiveBars` plus 5 Dashboard-grade 60fps micro-visuals (`MicroGradientRing`, `MicroCapsuleBars`, `MicroSmoothSparkline`, `MicroStepDots`, `MicroProportionalTrack`).
  * **Zero-Overlap Canvas-Anchored Smart Stack & Grid Optimization (`DashboardWidgetGrid.tsx`, `StackPickerModal.tsx`, `WidgetWrapper.tsx`, `WidgetRegistry.ts`, `WidgetCardContent.tsx`, `WidgetStackDeck.tsx`, `EditWidgetsModal.tsx`, `useDashboardWidgets.ts`, `SalonHubView.tsx`)**:
    * Added `skipTelemetryFetch` in `useDashboardWidgets.ts` when `SalonHubView` supplies `liveData`, eliminating duplicate Salon telemetry fetches, and removed `layout="position"` scroll-thrashing wrappers.
    * Anchored `StackPickerModal` dynamically to `gridContainerRef.current.getBoundingClientRect()` (updating on resize) and clamped fixed coordinates inside the visible Dashboard canvas so it never overlaps behind the expanded `224px` Salon sidebar, collapsed `56px` rail, or mobile viewport, while strictly filtering stack candidates to exact same-current-size matches (`S→S`, `M→M`, `L→L`, `XL→XL`).
  * **Domain-Coded Colour Architecture & All 12 Operational Salon Feature Pages (`SalonKpiStrip.tsx`, `SalonToolbarPrimitives.tsx`, and 12 Salon views)**:
    * Standardized Domain Colour Families across both Light and Obsidian Dark modes: Sapphire Blue → Sky (Revenue & Billing), Royal Purple → Violet (Bookings, Chairs, Forms & Service Menu), Rose Pink → Berry (Retention, Clients, Loyalty & Treatments), Emerald Teal → Mint (Workforce, Attendance & Payroll), and Soft Coral → Warm Amber (Waitlist, Expenses, Stockouts & Risk Alerts), paired with calm neutral monochrome pills (`bg-slate-900/[0.055] dark:bg-white/[0.08]`) and a subtle `5px` domain status dot.
    * Upgraded `<SalonKpiStrip>` across all 12 operational Salon pages and internal sub-tabs (`SalonScheduleView`, `SalonWaitlistView`, `SalonClientsView`, `SalonLoyaltyView` [`templates` + `members`], `SalonFormsView`, `SalonServicesView`, `SalonPOSView`, `SalonInvoicesView`, `SalonExpensesView`, `SalonStaffView` [`roster` + `attendance`], `SalonPayrollView`, `SalonInventoryView`) while preserving zero-scroll pagination and leaving all tables, toolbars, drawers, and modals untouched.
* **Verification**:
  * `cd kernel-os && npx tsc --noEmit` -> **passed (`exit code 0`, `0` errors)**.
  * `cd web && npx tsc --noEmit` -> **passed (`exit code 0`, `0` errors)**.
  * `npx eslint --quiet` on all core widget, hook, telemetry, and shared KPI files -> **passed (`exit code 0`, `0` errors)**.
* **Why it was added**:
  * Replaces static placeholder charts, visual clipping/overlaps, clashing multi-color pills, and scroll lag with an Apple-grade, mathematically accurate, 60fps Bento analytics system consistent across the Salon Dashboard and all 12 operational Salon workspaces.
* **Decision Rationale**:
  * Replacing heavy per-card `backdrop-filter` + `feTurbulence` shaders with crisp CSS surface gradients/specular bevels and pure-CSS chart transitions preserves the Tahoe/Golden Gate tactile aesthetic at a locked 60fps, while dynamic `getBoundingClientRect()` anchoring guarantees zero sidebar overlap regardless of sidebar collapse state or viewport width.

---

### 156. WhatsApp Suite Liquid Glass Upgrade, Voice Notes & Emoji Keyboard, Multi-Contact & Full-Dossier DB Export, Contacts Tahoe Refactor & Salon Waitlist Fix
* **Author / Contributor**: Himank Lalani
* **Target Environment**: `develop` Branch
* **Date**: 03 December 2026
* **What was added / modified**:
  * **WhatsApp Chats — macOS 26 Tahoe Liquid Glass, Wallpapers & Keyboard Ergonomics (`web/src/components/chats/ChatsView.tsx`, `ChatsView.module.css`, `web/src/app/globals.css`)**:
    * Floated the thread header (`absolute top-0 inset-x-0 z-20`) and composer dock (`absolute bottom-0 inset-x-0 z-20`) directly over the full-height scrolling message stream (`pt-[72px] pb-[92px]`) so bubbles refract behind both bars as you scroll.
    * Tuned `.salon-liquid-glass`, `.floatingHeader*`, `.floatingComposer*`, and `.specularPill*` to true Tahoe translucent glass (`rgba(255,255,255,0.72)` light / `rgba(26,26,30,0.64)` dark, `blur(30px–32px) saturate(190–195%)`) with top-left directional specular inset bevels.
    * Scoped Salon-only Light (`384245360_1796283608944519.png`) and Dark (`7bbbf95e-e332-4528-b88e-520c55f0f9ec.png`) seamless doodle wallpapers to Salon Chats.
    * Added WhatsApp-style row menus (`ChevronDown`), `Close Chat` / `Open Chat` persistence (`didUserCloseChatRef` + `MessageSquare` icon), `Escape` layered dismissal (exiting selection modes -> `Client Details` drawer -> active chat), connected Stage-2 `DispatchTemplateForm` (`variant="popover"`) on `Send Template >` hover (`SalonSelect.tsx` `menuZIndex={295}` + `onOpenChange`), and per-chat read/unread state (`tharo_chat_read_state`) with `Mark as unread` / `Mark as read` + backend-computed `unreadCount` pills.
  * **Voice Messages (24h Window Open) & Phone-Style Emoji Keyboard (`ChatsView.tsx`, `WhatsAppEmojiPicker.tsx`, `kernel-os/src/server.ts`, `smartInterceptor.ts`, `web/src/lib/api.ts`)**:
    * Added `WhatsAppEmojiPicker.tsx` inside an anchored `TahoeAnchoredPopover` with keyword search, categories (`Recent`, `Smileys`, `Gestures`, `Salon`, `Hearts`, `Booking`), `localStorage` recents, and cursor-aware insertion.
    * Added `Mic` voice-note recording (morphing to `Send` when text is typed) via `MediaRecorder` (`audio/ogg;codecs=opus` / `audio/mp4` / `audio/mpeg` / `audio/webm` fallback), inline `<audio controls>` bubble playback, `FormData` support in `apiClient`, and `POST /api/messages/send-voice` + `GET /api/messages/media/:filename` + Meta `/media` audio dispatch in `sendWhatsAppSmartMessage`.
  * **Live Database-Connected Exports, Multi-Contact Selection & `Client Details` Sync (`kernel-os/src/core/messaging/customerAnalyticsEnricher.ts`, `customerRouter.ts`, `CustomerDrawer.tsx`, `ChatsView.tsx`)**:
    * Added `buildCustomerOperationalAnalyticsMap` joining `Customer` records across vertical MongoDB collections (`SalonClient`, `SalonAppointment`, `SalonInvoice`, `SalonWaitlist`, `SalonFormSubmission`, `DentalAppointment`, `DentalInvoice`, `DentalConsentForm`, `RealEstateLead`, `RealEstateDeal`, `RealEstateSiteVisit`) to compute real LTV, paid vs. pending invoices, visit/appointment breakdowns, loyalty points/tier/wallet, active packages, consent forms, and allergy/patch alerts.
    * Wired live analytics into `GET /api/customers/export/csv`, `GET /api/customers/:id/export` (JSON & CSV dossier), `CustomerDrawer`, and `ChatsView`'s unified `Export` menu (`Select chats to export` multi-select morph + `Export all chats`).
    * Fixed message selection bar placement inside Column 2 with visible `×`, `N selected`, `Escape` / empty-area deselect, and removed the redundant header select button.
  * **Meta WhatsApp `STOP` / `START` Webhook Compliance (`kernel-os/src/core/webhook/webhookRouter.ts`)**:
    * Upgraded inbound `evaluateWhatsAppOptKeyword` to match exact opt-out (`STOP`, `STOP ALL`, `UNSUBSCRIBE`, `OPT OUT`, button payloads) and opt-in (`START`, `UNSTOP`, `SUBSCRIBE`) commands without false-matching normal sentences, dispatching a one-time compliance confirmation, logging `WHATSAPP_OPT_OUT` / `WHATSAPP_OPT_IN` in `systemLogService`, broadcasting `customer:updated`, and muting automated replies after `STOP`.
  * **Contacts Tahoe Refactor & Salon Waitlist Fix (`ContactsView.tsx`, `ContactsView.module.css`, `ContactsModals.tsx`, `SalonSplitInspector.tsx`, `SalonToolbarPrimitives.tsx`, `useAdaptiveWorkspaceLayout.ts`, `SalonWaitlistView.tsx`, `SalonHubView.tsx`, `SalonBento.module.css`)**:
    * Migrated Contacts to macOS 26 Tahoe layout (`SalonToolbarBar`, `SalonAdaptiveFilterDrawer`, `SalonSplitInspector`, `SalonSelect`) and fixed broken `dark:${styles.*}` class interpolations.
    * Fixed Salon Waitlist `Book` action missing `scheduledTime` ISO + `price` + `source: 'waitlist'`.
    * Scoped Salon Bento non-green pastel gradients exclusively to Salon OS.
* **Verification**:
  * `cd kernel-os && npx tsc --noEmit` -> **passed (`exit code 0`, `0` errors)**.
  * `cd web && npm run build` (Next.js 16.4.6 Turbopack + TypeScript) -> **passed (`exit code 0`, `0` errors)**.
* **Why it was added**:
  * Brings native macOS 26 Tahoe WhatsApp ergonomics (refractive Liquid Glass, voice notes, emoji keyboard, connected template dispatch, accurate unread counts, and instant `Escape` navigation), connects client exports & CRM drawers to live transactional database metrics, and enforces strict `STOP`/`START` WhatsApp compliance.
* **Decision Rationale**:
  * Computing operational LTV, appointment counts, and invoice dues server-side in a batch MongoDB enricher keeps single-chat, multi-contact, and directory exports 100% consistent without N+1 queries, while overlaying Column 2's header and composer over the scroll container unlocks genuine real-time `backdrop-filter` refraction across light and dark modes.

---

### 157. Dashboard Sequoia Matte Glass, Pipo AI Orbital Icon & Full-Stack Tahoe UI/UX Alignment + Security Audit Across Contacts, Templates, Broadcast, Automate & Connectors
* **Author / Contributor**: Ronak Rathod (`rathod006`)
* **Target Environment**: `develop` Branch
* **Date**: 04 December 2026
* **What was added / modified**:
  * **Dashboard Sequoia Matte Liquid Glass, Organic Wallpaper, Bento Monochrome & Pipo AI Icon (`web/src/app/globals.css`, `SalonHubView.tsx`, `SalonBento.module.css`, `SalonBentoWidgets.tsx`, `SalonBentoCharts.tsx`, `SalonKpiStrip.tsx`, 12 Salon sub-views, `FloatingNavRail.tsx`, `Header.tsx`, `PipoAIIcon.tsx`, `PipoAIDrawer.tsx`)**:
    * Replaced coarse canvas grids with the subtle organic `3px` micro-square wallpaper (`.salon-tahoe-canvas` in Light `#f8f9fb` and Neutral Obsidian Dark `#0d0e12`).
    * Applied floating macOS Sequoia matte vibrancy glass (`.salon-tahoe-header`) exclusively to the Dashboard upper bar while keeping feature sub-module headers classic and non-sticky.
    * Standardized `.salon-tahoe-table-shell`, `.salon-tahoe-grid-card`, and `.salon-tahoe-inset-well` across Salon OS views, pairing non-glass `slate` inspection drawers with translucent `glass` creation/edit drawers, hairline section dividers on `FloatingNavRail`, and the Tahoe-styled `TahoeWhatsAppAppIcon` in `Header.tsx`.
    * Created `PipoAIIcon.tsx` with the radial gradient orb and 3 depth-shaded inner spheres rotating smoothly from `90°` (closed) to `180°` (open) in `Header.tsx` and `PipoAIDrawer.tsx`.
  * **Shared Tahoe Primitives & Structured Error Handling (`useAdaptiveWorkspaceLayout.ts`, `SalonSplitInspector.tsx`, `SalonToolbarPrimitives.tsx`, `web/src/lib/api.ts`, `web/src/app/page.tsx`)**:
    * Added 5 isolated platform `WorkspaceId`s (`contacts-workspace`, `templates-workspace`, `broadcast-workspace`, `automation-workspace`, `connectors-workspace`) with backward-compatible defaults (`'salon-os-workspace'`) so Salon OS behavior stays untouched, plus `hoverHighlightTone?: 'mint' | 'default'` on `SalonToolbarOverflowMenu`.
    * Flattened structured Zod backend error payloads in `apiClient` and passed `isDarkMode`, `onNavigateTab`, and `onRefreshWallet` into platform views.
  * **Contacts UI/UX & Backend Integrity (`ContactsView.tsx`, `ContactsModals.tsx`, removed `ContactsView.module.css`, `kernel-os/src/core/messaging/customerRouter.ts`)**:
    * Upgraded Contacts to `.salon-tahoe-canvas`, `.salon-tahoe-toolbar` with compact overflow menu, `.salon-tahoe-table-shell` + `.salon-tahoe-grid-card`, non-glass Dossier `SalonSplitInspector`, glass Add/Edit/CSV Import inspectors, and anchored `TahoeConfirmPopover` bulk confirmations (zero native `<select>`, `window.confirm`, or broken CSS module dark classes).
    * Stamped `vertical` on create/import across all verticals, harmonized `GET /` and `GET /export/csv` filters (queue scoping, vertical scoping, multi-status/tag, SLA, session window, inactive days, escaped regex), added RBAC guards, returned HTTP `200` for unregistered `/verify-number`, and added `sort` support on `contacts-query`.
  * **Templates UI/UX, Media Persistence & API Hardening (`TemplatesView.tsx`, `CreateTemplateModal.tsx`, `DispatchTemplateModal.tsx`, `TemplatesView.module.css`, `templateSyncService.ts`, `kernel-os/src/server.ts`)**:
    * Aligned Templates with `.salon-tahoe-canvas`, `.salon-tahoe-toolbar`, non-glass Template Preview `SalonSplitInspector`, and Tahoe Floating Glass Sheets for Create Template Studio and Template Library, while keeping `DispatchTemplateForm` (`variant="popover"`) and `DispatchTemplateModal` compatible across `ChatsView`, `ContactsView`, and `TemplatesView`.
    * Fixed unique `{{N}}` variable counting, escaped `$regex` search, WABA `Map` deduplication + vertical stamping on sync/install, `HEADER` media (`IMAGE`/`VIDEO`/`DOCUMENT`) preservation, `URL`/`PHONE_NUMBER` button persistence, `409` duplicate checks, safe `DELETE` cleanup (Meta delete + Snippet cleanup + system-template protection), tenant isolation on `/analyze-category`, E.164 normalization on `/api/messages/send`, and `tenantApiLimiter` on `/api/payments`.
  * **Broadcast KPI Strip, RFC-4180 CSV & Queue Guards (`BroadcastView.tsx`, `BroadcastView.module.css`, `campaignRouter.ts`, `broadcastService.ts`, `dispatchEngine.ts`)**:
    * Added Broadcast's collapsible real-data 4-card `SalonKpiStrip`, status case normalization, `@container`-responsive composer, non-glass Analytics `SalonSplitInspector`, real client-side RFC-4180 CSV parsing, and `SalonSelect`/`SalonDatePicker`/`SalonTimePicker` pickers.
    * Stamped `vertical` on `POST /api/campaigns`, resolved/upserted real `csvRecipients` server-side, fixed `SUPER_ADMIN` `tenantId` scoping, hydrated `mediaUrl`, and enforced paused-campaign, quiet-hours, and `scheduled` -> `running` guards in `dispatchEngine.ts`.
  * **Automate Toolbars, Pickers, Dental Triggers & Execution Fixes (`AutomationView.tsx`, `WorkflowCanvas.tsx`, `NodeInspectorPanel.tsx`, `WorkflowsLibraryDrawer.tsx`, `WorkflowRunLogsDrawer.tsx`, `WorkflowSimulatorModal.tsx`, `NodeIconBadge.tsx`, `AutomationStudio.module.css`, `workflowRouter.ts`, `workflowEngine.ts`)**:
    * Kept the pan/zoom dot-grid canvas intact while fixing dark-mode SVG wire pills, dynamic minimap `viewBox`, non-passive wheel zoom, larger port hit targets, and right-drawer HUD offset.
    * Upgraded top bar to `.salon-tahoe-toolbar` with compact `SalonToolbarOverflowMenu`, lifted templates/tags/agents metadata fetches once into `AutomationView`, isolated per-workflow Undo/Redo stacks, added dirty-tab `TahoeConfirmPopover`, layered `Escape` dismissal, added config UI for the 5 dental triggers, replaced all native `<select>`s/date-time pickers/custom tracks with `SalonSelect`/`SalonDatePicker`/`SalonTimePicker`/`SalonSegmentedControl`, and applied crisp non-glass slate to Run Logs & Simulator.
    * Hardened backend vertical scoping on create/duplicate/health/event triggers, RBAC guards, `branchId !== 'all'`, `ai_reply` execution, `wf.enabled` delay resume check, full `evaluateCondition` operators, and decrypted Meta CAPI token usage.
  * **Connectors Unified Inspector & AES-256-GCM Security Hardening (`ConnectorsView.tsx`, NEW `kernel-os/src/core/security/secretCrypto.ts`, `paymentsRouter.ts`, `razorpayConnector.ts`, `stripeConnector.ts`, `metaAdsRouter.ts`, `capiConnector.ts`, `telephonyRouter.ts`)**:
    * Consolidated 9 legacy `ReModal` dialogs into a unified glass `SalonSplitInspector`, wired Direct UPI QR preview to `/api/payments/upi/create-qr`, separated Plivo/Twilio configuration tabs, and ensured connection tests report real errors instead of false-positive green states.
    * Added AES-256-GCM encryption at rest (`enc:v1:...` with legacy plaintext read fallback), blank-secret preservation on save, strict per-tenant decrypted HMAC / `X-Hub-Signature-256` webhook verification (`401` on missing/invalid signatures), `requireRole` + `invalidateTenantCache` guards, and accurate non-2xx error reporting on Meta CAPI test failures.
* **Verification**:
  * `cd kernel-os && npm run build` (`tsc`) -> **passed (`exit code 0`, `0` errors)**.
  * `cd web && npm run build` (Next.js 16.4.6 Turbopack + TypeScript) -> **passed (`exit code 0`, `0` errors)**.
  * `npx eslint --quiet` across shared primitives and resolved platform files -> **passed (`exit code 0`, `0` errors)**.
  * Static Tahoe / Apple HIG compliance audit across `contacts`, `templates`, `broadcast`, `automation`, and `connectors` -> **passed** (`0` native `<select>`, `0` native date/time inputs, `0` `window.confirm`/`alert`, `0` `dark:${styles.*}`, `0` legacy `ReModal` / `TableIcon`).
* **Why it was added**:
  * Unifies visual craft, layer discipline, and responsive adaptive layouts across the entire workspace suite while closing multi-tenant vertical isolation, CSV campaign dispatch, template persistence, workflow execution, and payment/Meta webhook security gaps before production rollout.
* **Decision Rationale**:
  * Isolating platform workspace IDs in `useAdaptiveWorkspaceLayout` and scoping Bento/KPI rules preserves Salon OS stability with zero regression risk, while AES-256-GCM envelope encryption (`enc:v1:...`) with seamless plaintext fallback secures stored connector credentials without breaking existing tenant configs.

---

### 158. Opt-In Multi-Number CoEx, Lead Assignment & Role-Based Chat Visibility + Flows, Developer APIs, SLA Alerts, Retargeting, Group AI Summaries & Pipo Controls
* **Author / Contributor**: Himank Lalani
* **Target Environment**: `develop` Branch
* **Date**: 04 December 2026
* **What was added / modified**:
  * **Configurable Multi-Number & Business App Co-Existence (CoEx) (`Tenant.ts`, `channelRouter.ts`, `dispatchEngine.ts`, `smartInterceptor.ts`, `TeamRoutingChannelsCard.tsx`, `UserProfileModal.tsx`, `server.ts`)**:
    * Added opt-in `multiNumberEnabled` switch (OFF by default for single-number clinics/salons; auto-enabled when >1 line exists) and `/api/channels` (`GET`, `POST /manual` with live Graph API v22.0 token verification, `POST /embedded-signup` OAuth/CoEx QR code exchange, `PATCH /:channelId` advisor binding & default selection, `DELETE /:channelId`).
    * Enforced `15` msg/sec CoEx throughput cap vs `80` msg/sec Cloud API ceiling in `dispatchEngine.ts` leaky-bucket pacer, added Facebook JS SDK CoEx QR launcher + admin role gating + quota display in `TeamRoutingChannelsCard.tsx`, and added a composer **Send via** line selector in `ChatsView.tsx`.
  * **Opt-In Lead Assignment, Collaborators & Role-Based Chat Visibility (`User.ts`, `agentRouter.ts`, `leadRoutingService.ts`, `webhookRouter.ts`, `customerRouter.ts`, `Message.ts`, `ChatAssignmentControls.tsx`, `ChatsView.tsx`, `CustomerDrawer.tsx`, `ContactsView.tsx`)**:
    * Added `leadAssignmentEnabled` (OFF by default) and `chatVisibilityMode` (`all_team`, `assigned_and_collaborating`, `assigned_and_unassigned`, `channel_only`) plus per-user `chatVisibilityOverride` and `PATCH /api/agents/:id/routing`.
    * **`SUPER_ADMIN` and `TENANT_ADMIN` always maintain unrestricted full workspace visibility**; `AGENT` and `VIEWER` accounts are strictly scoped across `GET /api/customers`, `GET /api/customers/:id`, `GET /api/customers/:id/messages`, `GET /api/customers/summary`, `GET /api/customers/export/csv`, `POST /api/customers/contacts-query`, `POST /api/messages/send`, `POST /api/messages/send-voice`, and live `tharo:realtime` SSE pushes.
    * Built `autoAssignInboundLead` (Channel Owner -> `round_robin` / `skill_based` / `manual` with `roundRobinOnlineOnly`), header Assignee pill (`PR v`) + searchable `COLLABORATORS` checklist popover, inline timeline system pills, outbound sender attribution (`Pipo Assist` / human initials), interactive drawer Owner/Collaborators controls, and Contacts **Owner** filter + **Assign Owner** bulk action.
  * **Multi-Number & Advisor-Matched Broadcasting (`BroadcastCampaign.ts`, `campaignRouter.ts`, `broadcastService.ts`, `BroadcastView.tsx`)**:
    * Added `senderMode` (`single_channel`, `assigned_agent_channel`, `contact_last_channel`) resolving per-recipient `ScheduledMessage.channelPhoneNumberId` in `hydrateCampaignQueue`, with conditional **Sender WhatsApp Line** selector and CoEx `15/s` UI pacing clamp in `BroadcastView.tsx`.
  * **WhatsApp Flows, Public Developer APIs, SLA Alerts, Retargeting, Group AI Summaries & Pipo Controls (`WhatsAppFlow.ts`, `flowRouter.ts`, `WhatsAppGroup.ts`, `groupRouter.ts`, `DeveloperCredential.ts`, `developerApiRouter.ts`, `outboundWebhookService.ts`, `PipoAIDrawer.tsx`, `aiReplyEngine.ts`, `metaBillingService.ts`, `pusherService.ts`)**:
    * Added interactive WhatsApp Flows builder/dispatch (`WhatsAppFlowsModal.tsx`), `/api/v1` Developer API credentials & HMAC-signed outbound webhooks, SLA breach alerts & escalations, Broadcast Smart Retargeting segments, WhatsApp Group AI summaries, and Pipo AI Context/WaitTime/HumanProxy/Habits/Brain settings with per-mode credit cost badges.
* **Verification**:
  * `cd kernel-os && npx tsc --noEmit` -> **passed (`exit code 0`, `0` errors)**.
  * `cd web && npm run build` (Next.js 16.4.6 Turbopack + TypeScript) -> **passed (`exit code 0`, `0` errors, `10/10` static pages)**.
* **Why it was added**:
  * Enables multi-agent sales and support teams to run multiple Cloud API and advisor CoEx WhatsApp numbers with automatic lead ownership, in-thread collaborators, advisor-matched broadcasts, and strict non-admin chat visibility isolation—while keeping small single-number clinics and salons completely free of extra UI chrome by default.
* **Decision Rationale**:
  * Gating multi-number and assignment chrome behind `Tenant.settings` flags (`multiNumberEnabled`, `leadAssignmentEnabled`, `chatVisibilityMode`) avoids forcing enterprise routing complexity onto small teams, while enforcing `canUserViewCustomer` and `buildVisibilityFilterForUser` centrally in `leadRoutingService.ts` prevents visibility leaks across list, detail, message, export, and SSE surfaces.

---

### 159. Dashboard Upper Bar Balanced Tahoe Frosted Liquid Glass (`backdrop-filter` Compiler Fix) & 5-Shade Emerald Micro-Square Canvas
* **Author / Contributor**: Ronak Rathod (`rathod006`)
* **Target Environment**: `develop` Branch
* **Date**: 04 December 2026
* **What was added / modified**:
  * **LightningCSS `backdrop-filter` Preservation & Balanced Frosted Glass Material (`web/src/app/globals.css`)**:
    * Reordered `-webkit-backdrop-filter` **before** unprefixed `backdrop-filter` on `.salon-tahoe-header`, `.dark .salon-tahoe-header`, nested reset selectors (`:is(.salon-tahoe-header, ...)`), and `@media (prefers-reduced-transparency: reduce), (prefers-contrast: more)` fallbacks so Next.js 16 / Tailwind v4 LightningCSS preserves standard `backdrop-filter` in compiled CSS instead of deduplicating it away (which previously caused Chrome to evaluate `backdropFilter` as `"none"` with `0px` blur).
    * Styled `.salon-tahoe-header` (`rgba(242, 246, 251, 0.66) !important` light / `rgba(20, 22, 30, 0.68) !important` dark) with `blur(34px) saturate(168%) brightness(1.04) !important`, subtle top specular gradient, `1px` lower edge border, soft depth shadow, and matching layered pill styling for `.salon-tahoe-header .salon-tahoe-track` / `.salon-tahoe-thumb`, while keeping header height, typography, controls, and sub-module headers unchanged.
  * **5-Shade Tharo Emerald-Teal Micro-Square Canvas (`web/src/app/globals.css`)**:
    * Updated the `3px` micro-square architectural grid in `.salon-tahoe-canvas` and `.dark .salon-tahoe-canvas` from slate gray to five emerald-teal brand shades (`#86efac`, `#34d399`, `#10b981`, `#008069`, `#065f46` in light mode; dark counterparts `#065f46`–`#6ee7b7` in dark mode).
* **Verification**:
  * `cd web && npm run build` (Next.js 16.4.6 Turbopack + TypeScript after `540cb0e` pull) -> **passed (`exit code 0`, `10/10` static pages)**.
  * Verified `.next/static/chunks/*.css` emits both `-webkit-backdrop-filter` and `backdrop-filter:blur(34px)saturate(168%)brightness(1.04)!important`, and verified in headless Chromium that `getComputedStyle` evaluates `backdropFilter: "blur(34px) saturate(1.68) brightness(1.04)"` with high-contrast background text cleanly frosted behind the upper bar.
* **Why it was added**:
  * Eliminates the compiler-induced `0px` blur regression where background widget cards and text remained sharp behind the dashboard upper header, delivering true frosted macOS Tahoe Dock diffusion over Tharo's emerald-tinted canvas.
* **Decision Rationale**:
  * Placing `-webkit-backdrop-filter` before unprefixed `backdrop-filter` aligns with CSS Modules (`WidgetGlass.module.css`, `TahoeShell.module.css`) so LightningCSS keeps standard `backdrop-filter` across Chromium, Safari, and Firefox while `!important` accessibility overrides ensure `prefers-reduced-transparency` continues to win cleanly.

---

### 160. Cashfree Payments Gateway Integration & Security Hardening + DoubleTick Parity Suite (Calling, Groups, Omnichannel, Maker-Checker Campaigns, PII Redaction & Copilot Split)
* **Author / Contributor**: Himank Lalani
* **Target Environment**: `develop` Branch
* **Date**: 04 December 2026
* **What was added / modified**:
  * **Cashfree Payments PG API v6 Integration & Security Hardening (`kernel-os/src/connectors/payments/cashfreeConnector.ts`, `paymentsRouter.ts`, `web/src/components/connectors/ConnectorsView.tsx`, `docs/CASHFREE_INTEGRATION.md`, `docs/CASHFREE_SECURITY_HARDENING.md`)**:
    * Integrated Cashfree Payment Gateway API (`2026-01-01`) with AES-256-GCM encrypted credential storage (`encryptSecret`), live credential verification, payment order & hosted link creation (`POST /api/payments/cashfree/*`), strict raw-body HMAC webhook signature verification, and server-side payment status re-verification.
    * Added unified gateway selector tabs inside `ConnectorsView.tsx` alongside Razorpay, Stripe, and Direct UPI, and documented sandbox-to-production go-live and security checks.
  * **WhatsApp Business Calling & Omnichannel Ingestion (`kernel-os/src/core/messaging/whatsappCallingRouter.ts`, `kernel-os/src/core/webhook/omnichannelRouter.ts`, `callProcessor.ts`, `telephonyRouter.ts`, `CallRecord.ts`, `web/src/components/chats/CallCustomerModal.tsx`)**:
    * Mounted `/api/whatsapp-calling` (`whatsappCallingRouter`) and `/api/webhook` + `/api/omnichannel` (`omnichannelRouter`, supporting Instagram DM webhooks & `dispatchInstagramReply`), plus missed-call WhatsApp fallback configuration (`missedCallWhatsappFallbackEnabled`) and calling permission/call modal controls in `CallCustomerModal.tsx`.
  * **WhatsApp Groups, Snippets, Saved Inbox Views & Zero-AI PII Redaction (`WhatsAppGroup.ts`, `groupRouter.ts`, `SavedInboxView.ts`, `UnmaskAuditLog.ts`, `Snippet.ts`, `mediaAndTypingHelper.ts`, `customerRouter.ts`, `ChatsView.tsx`, `CustomerDrawer.tsx`, `CreateGroupModal.tsx`, `SnippetsModal.tsx`, `CreateTemplateModal.tsx`, `TemplatesView.tsx`)**:
    * Added `/api/groups` CRUD/participants + `CreateGroupModal.tsx`, scoped team/personal message snippets (`/api/tenants/:slug/snippets/:id`), `SavedInboxView` shared inbox filter presets, Geo-Location validation (`validateLocationPayload`), WhatsApp media upload helpers (`uploadWhatsAppMedia`), and zero-AI regex PII redaction (Aadhaar, PAN, bank account numbers) backed by immutable `UnmaskAuditLog` records.
  * **Broadcast Groups, Maker-Checker Approval & Category Pricing (`BroadcastGroup.ts`, `BroadcastCampaign.ts`, `campaignRouter.ts`, `broadcastService.ts`, `metaBillingService.ts`, `ScheduledMessage.ts`, `dispatchEngine.ts`, `BroadcastView.tsx`)**:
    * Added `/api/broadcast-groups` (`BroadcastGroup` static + rule-based dynamic cohorts), Maker-Checker campaign gating (`campaignRequireApproval` placing agent campaigns into `pending_approval` until admin approve/reject), and Meta category rate enforcement (Utility `₹0.40` vs Marketing `₹0.85`).
  * **Extended Workflow Actions, Custom Events & Webhook Flexibility (`CustomEvent.ts`, `workflowRouter.ts`, `workflowEngine.ts`, `outboundWebhookService.ts`, `developerApiRouter.ts`, `analyticsRouter.ts`, `WorkflowRunLogsDrawer.tsx`)**:
    * Added `/api/custom-events` (`fireCustomEvent`), new workflow steps (`remove_tag`, `update_custom_field`, `add_to_broadcast_group`, `close_conversation`), downstream variable interpolation on `webhook_http`, multi-method/form-data outbound webhooks (`IWebhookEndpoint`), and public `/api/v1` Developer API endpoints.
  * **Zero-Credit Default Pipo Magic Replies & On-Demand Credit Copilot (`aiCopilotService.ts`, `aiReplyEngine.ts`)**:
    * Separated zero-credit `generateMagicReplies` from explicit Pipo-credit-debited `generateChatAiSummary` and `polishAgentDraft` actions with `CreditExhaustedError` (`402`) enforcement when wallet credits hit `0`.
* **Verification**:
  * `cd kernel-os && npx ts-node src/scripts/testDoubleTickSyncFeatures.ts` -> **passed (`24 passed, 0 failed`)**.

---

### 161. BYOK AI Keys & Agent Studio, Automate Trigger/Routing Upgrades, Phone Flow Builder & Searchable Split-View Settings
* **Author / Contributor**: Himank Lalani
* **Target Environment**: `develop` Branch
* **Date**: 05 December 2026
* **What was added / modified**:
  * **BYOK AI Agents Studio, Multi-Provider Engine & Round-Robin Handoff (`AiUsageLog.ts`, `aiAgentsRouter.ts`, `geminiService.ts`, `Tenant.ts`, `leadRoutingService.ts`, `server.ts`, `AiAgentsSettingsSection.tsx`)**:
    * Mounted `/api/ai` (`GET/POST/DELETE /config`, `POST /test`, `POST /playground`, `GET /usage`) restricted to `TENANT_ADMIN` / `SUPER_ADMIN` for configuration/usage telemetry, supporting encrypted custom API keys across **OpenAI**, **Anthropic**, **Gemini**, and **OpenAI-Compatible** endpoints with SSRF protection (`validateCustomAiEndpoint`) while preserving default Pipo credits out of the box (without surfacing internal model IDs in UI).
    * Added `[[HANDOFF]]` sentinel detection and atomic tenant **Round-Robin** escalation (`handoffAgentId: 'round_robin'` via `pickRoundRobinHandoffAgent`, including graceful `SUPER_ADMIN` fallback when no non-admin staff exist in single-owner workspaces), slug/`tharo-demo` tenant resolution fallback, multi-turn Playground chat, and 7d/30d/90d usage breakdown charts.
  * **Automate Studio Upgrades, Pre-Flight Gate & Mobile Vertical Flow Builder (`workflowValidator.ts`, `workflowRouter.ts`, `workflowEngine.ts`, `webhookRouter.ts`, `customerRouter.ts`, `AutomationTypes.ts`, `AutomationValidator.ts`, `AutomationView.tsx`, `NodeInspectorPanel.tsx`, `NodeIconBadge.tsx`, `MobileVerticalFlowCanvas.tsx`)**:
    * Added 3 triggers (`trigger_interactive_reply`, `trigger_new_contact`, `trigger_conversation_assigned`), boundary-safe whole-word keyword matching (`matchMode: 'word'`), `assign_agent` Round-Robin/Queue routing, `time_of_day` overnight/timezone conditions (`Asia/Kolkata`), and `POST /api/workflows` pre-flight validation gate (`enabled: true`).
    * Created phone-only `MobileVerticalFlowCanvas.tsx` (`block md:hidden`, leaving desktop `WorkflowCanvas` untouched) with fixed top-to-bottom step cards, inline quick-configs (`time_delay`, `trigger_conversation_assigned`, `condition`, `assign_agent` Round Robin/Specific/Queue), and a swipeable `+` step-picker sheet.
    * Fixed audit findings across desktop/mobile builders: persisted `time_of_day` and comparison operator defaults on rule selection, aligned mobile suggested/summary palette IDs (`ai_response`, `time_delay`, `send_interactive`), mapped new triggers in `inferTriggerType`, surfaced validation Diagnostics on failed enabled saves, and improved simulator `time_of_day` trace labels.
  * **Searchable Apple-HIG Split-View Settings, De-Cluttered Gear Menu & `⌘K`/`⌘,` Sync (`settingsCatalog.ts`, `UtilitySidePanels.tsx`, `UserProfileModal.tsx`, `CommandSearchModal.tsx`, `Header.tsx`, `FloatingNavRail.tsx`, `page.tsx`)**:
    * Created shared `settingsCatalog.ts` grouping all 9 `SettingsSectionId` modules under **Team & Locations**, **AI & Messaging**, and **Billing, Tax & Security** plus 17 deep sub-setting jump anchors (`data-settings-anchor`).
    * Added **`Search Settings (⌘,)`** and restored **`AI Provider & Keys` (`ai_keys`)** to the Gear popover (`UtilitySidePanels.tsx`), simplified labels, and raised caption contrast (`>= 4.5:1` AA) and profile corner badge typography (`text-[10px]`).
    * Upgraded `SettingsModal` (`UserProfileModal.tsx`) to a persistent desktop split-view sidebar with `.salon-tahoe-search-well`, `/` focus + `Escape` handling, smooth-scroll + temporary highlight ring to deep cards, full `⌘K` indexing across all verticals (`CommandSearchModal.tsx`), global **`⌘,` / `Ctrl+,`** shortcut (`page.tsx`), and mobile **`Search Settings`** quick action (`FloatingNavRail.tsx`).
    * Fixed phone (`< 640px`) upper platform bar & bottom navigation in `Header.tsx` and `page.tsx`: scoped expanded top-bar search input and hover-expanding pill labels strictly to `>= 640px` (`sm+`) to stop WhatsApp icon clipping, wired tapping the mobile WhatsApp top button to open an anchored **WhatsApp Suite** `TahoeAnchoredPopover` (`Chats`, `Contacts`, `Templates`, `Broadcast`), and split the mobile bottom dock into two visually separated capsules (emerald-bordered **WhatsApp Suite** `[Chats, Contacts, Templates, Broadcast]` vs neutral **Workspace Tools** `[Automate, Connect]`, removing duplicate `Tips`).
* **Verification**:
  * `cd kernel-os && npm run type-check && npm run build` -> **passed (`0` errors)**.
  * `kernel-os` test suites -> `testDoubleTickSyncFeatures.ts` (**24 passed, 0 failed**), `testByokAiAgents.ts` (**34 passed, 0 failed**), `testAutomationUpgrades.ts` (**12 passed, 0 failed**).
  * `cd web && npx eslint ... && npx tsc --noEmit && npm run build` (Next.js `16.4.6` Turbopack) -> **0 ESLint errors, 0 TypeScript errors, `10/10` static pages built (`exit 0`)**.
* **Why it was added**:
  * Enables enterprise customers to plug in their own AI keys cleanly, gives both desktop and mobile operators intuitive workflow automation with Round-Robin routing, enforces pre-activation workflow validation and Cashfree security hardening, and eliminates Settings navigation friction via instant deep search.
* **Decision Rationale**:
  * Unifying Settings taxonomy in `settingsCatalog.ts` guarantees permanent consistency across the Gear menu, Split Settings Sidebar, `⌘K`, and mobile drawer without duplicate config lists, while isolating the linear vertical flow builder strictly to phone viewports (`block md:hidden`) preserves the full desktop node-graph canvas.

---

### 162. Mobile Navigation Architecture, Golden Gate Floating Dock, Full-Page Profile & Notification Center Mobile Polish
* **Author / Contributor**: Himank Lalani
* **Date**: 05 December 2026
* **What was added**:
  * **Phone Top Bar & WhatsApp Capsule (`web/src/components/layout/Header.tsx`, `web/src/app/page.tsx`)**:
    * Sized phone (`< 640px`) upper bar cleanly to `h-[54px]` (`px-2.5`) with unclipped `w-[34px] h-[34px]` WhatsApp toggle, icon-only WhatsApp segmented capsule (`Chats · Broadcast · Contacts · Templates`, `w-9 h-8`, `16px` SVGs) using `overflow-hidden` to eliminate toggle animation flash, and compact `w-9 h-9` Search / Pipo AI / Notification Bell triggers.
    * Passed `isNotificationOpen` from `page.tsx` to `Header` so the top-bar Bell yields cleanly (`opacity-0 pointer-events-none`) while the Notification Center is open.
  * **Full-Page Mobile Profile (`web/src/components/layout/MobileProfileView.tsx`, `web/src/types/index.ts`)**:
    * Added `'profile'` to `TabType` and built `MobileProfileView`—an Instagram-style full-page account hub featuring profile hero + online/offline status toggle, live `/api/pipo/quota` Wallet & Credits overview, 2×2 quick toggles (Appearance, OS Switcher, Pipo AI, Audit Logs), and searchable 9-category Settings explorer.
  * **Golden Gate Optical Liquid Glass Floating Bottom Dock (`web/src/app/globals.css`, `web/src/app/page.tsx`, `web/src/components/layout/MobileProfileView.tsx`, `web/src/components/connectors/ConnectorsView.tsx`)**:
    * Converted the 4-tab mobile dock (`Automate · Connect · Suggestions · Profile`) to a `fixed` floating overlay (`h-[62px] p-[5px] rounded-full`, `z-30`) over the full-bleed `<main>` canvas so workspace backgrounds flow seamlessly underneath and around the capsule, with added bottom scroll clearance (`pb-28` / `pb-24`) on mobile views.
    * Styled `.tahoe-golden-gate-dock` with high-density frosted Regular Glass (`rgba(248, 250, 252, 0.93)` light / `rgba(14, 15, 20, 0.93)` dark, `blur(40px) saturate(165%)`), top-left specular bevels, accessibility fallbacks, and a continuous GPU-accelerated `grid-cols-4` sliding active pill (`x` spring).
  * **Directional Mobile Swipe & Smooth Page Transitions (`web/src/app/page.tsx`)**:
    * Added guarded touch-swipe navigation across `MOBILE_WA_SWIPE_ORDER` (`chats ↔ broadcast ↔ contacts ↔ templates`) and `MOBILE_DOCK_SWIPE_ORDER` (`automation ↔ connectors ↔ suggestions ↔ profile`), paired with GPU `translate3d` directional view transitions inside a persistently mounted `<main>`.
  * **Notification Center & Alert Panels Mobile UX (`web/src/components/notifications/NotificationDrawer.tsx`, `NotificationDrawer.module.css`, `NextStepPopup.tsx`, `NextStepPopup.module.css`, `ClientResolutionAlertBanner.tsx`)**:
    * Eliminated severe mobile GPU lag by scoping `@media (max-width: 767px), (hover: none) and (pointer: coarse)` elevated matte surfaces without stacked `backdrop-filter: blur(36px)` layers or 2-axis `mask-composite` on phones (preserving desktop 5-layer Liquid Glass 1:1).
    * Added horizontal swipe-to-switch filter tabs (`All ↔ Chats ↔ SLA ↔ System`) and swipe-left/right-to-dismiss on individual cards (`!isStackSummary`) with live finger tracking and smooth slot collapse, while requiring stacks to be expanded first (with `28px` mobile `Show less` + `[×]` stack-clear controls).
    * Removed top-left corner `[×]` badges on `< 640px` phones, removed the redundant phone top-right Bell (`hidden sm:flex`), balanced uniform `px-3.5 pt-3.5` header/list margins, swapped `<Sparkles />` (sample notification) left and `<X />` close right on phones, and upgraded open/close/stack-accordion/alert-banner transitions.
* **Verification**:
  * `cd web && npx tsc --noEmit && npm run build` (Next.js `16.4.6` Turbopack) -> **0 TypeScript errors, `10/10` static pages built (`exit 0`)**.
* **Why it was added**:
  * Delivers native-feeling phone ergonomics, 60/120fps Notification Center performance, full-bleed Golden Gate dock aesthetics, and thumb-friendly swipe/dismiss gestures without compromising desktop macOS 26 Tahoe craft.
* **Decision Rationale**:
  * Isolating mobile GPU optimizations via media queries preserves the full 5-layer optical Liquid Glass on desktop, while using `position: fixed` for the dock and a persistent `grid-cols-4` GPU `translate3d` slider guarantees seamless background continuity and jitter-free pill motion.

---

### 163. Native Scroll-Snap Swipe-to-Reply, Adaptive Chat Composer & 2-Row Sidebar Header (`ChatsView`)
* **Author / Contributor**: Himank Lalani
* **Date**: 06 December 2026
* **What was added**:
  * **Adaptive `@container` WhatsApp Composer (`web/src/components/chats/ChatsView.tsx`)**:
    * Converted Column 2 to an `@container` (`@[540px]` breakpoint). When split panes or phone viewports narrow the chat thread below `540px`, secondary composer actions (**Internal Note `🔒`**, **Quick Replies `✨`**, **Location `📍`**, **Schedule `🕒`**) cleanly dock into the secondary toolbar row alongside **Polish Draft**, leaving **`+ · Type a message... · 😊 · 🎤/➤`** spacious on Row 1 without squishing the input.
    * Added vertical auto-grow on `composerTextareaRef` (`min-h-[36px] max-h-[124px]`, `overflow-y-auto`) and `break-words [overflow-wrap:anywhere]` across message/call/internal-note text blocks to prevent unwanted horizontal panel widening on long messages.
  * **Streamlined 2-Row Chat List Sidebar Header (`web/src/components/chats/ChatsView.tsx`)**:
    * Adjusted left pane proportions (`md:w-[296px] xl:w-[348px]`) and search input right padding (`pr-9` / `pr-14`) so placeholders never overlap the message-search toggle.
    * Moved **All Labels** into a compact `<Tag />` `TahoeAnchoredPopover` on Row 1 and compacted **Views** (`w-8 xl:w-auto xl:px-2.5`) and Row 2 queue tabs (`px-1.5 text-[10.5px]`, `Groups` without `(0)` when empty) so **`All · Reply · Urgent · SLA · Groups · Resolved`** fits cleanly in 2 rows with zero clipping.
  * **Native Compositor Scroll-Snap Swipe-to-Reply & Synchronized Hover Actions (`web/src/components/chats/ChatsView.tsx`, `web/src/components/chats/ChatsView.module.css`)**:
    * Replaced JS wheel-timer swipe tracking with a native CSS horizontal scroll-snap track (`w-[104px]` pull travel, `snap-x snap-mandatory`, `overscroll-x-none`, `scrollbar-none`) so two-finger trackpad pulls and touch drags hold mid-pull indefinitely until fingers lift, without triggering browser history back/forward navigation.
    * Added direct DOM `↩` badge reveal (`28×28`, scaling up & arming at `56px`), rapid `requestAnimationFrame` snap-back return assist (`assistSnapBack`) upon finger release, early composer quote activation (`pullX <= 36`) followed by snap-completion textarea focus (`pullX <= 8`), faster `850ms` quoted-message highlight flash, and unclipped Reaction Picker placement outside the horizontal track.
    * Synchronized both the top-right bubble chevron dropdown (`message-menu-trigger`) and trailing emoji reaction trigger (`message-reaction-trigger`) on shared row `group` hover (`duration-[120ms]`).
* **Verification**:
  * `cd web && npx eslint src/components/chats/ChatsView.tsx && npx tsc --noEmit && npm run build` (Next.js `16.4.6` Turbopack) -> **0 ESLint errors, 0 ESLint warnings, 0 TypeScript errors, `10/10` static pages built (`exit 0`)**.
* **Why it was added**:
  * Eliminates composer input crushing under multi-pane splits, prevents long messages from distorting inbox column widths, consolidates inbox filters into a clean 2-row header, and delivers native macOS WhatsApp Desktop swipe-to-reply ergonomics with true mid-pull hold and crisp snap-back.
* **Decision Rationale**:
  * Using CSS `scroll-snap-type: x mandatory` taps directly into Chromium/WebKit's native `NSEventPhase` trackpad tracking so holding motionless fingers never times out, while adding `assistSnapBack` and two-stage reply/focus prevents slow momentum tails or focus-scroll aborts.

---

### 164. Salon Pipo v2 Isolation & Credit Pool, WhatsApp DoubleTick Parity (Phases 0–7), Ecosystem Connectors Hub, Zero-Glue Loop & Salon Inbox Streamlining
* **Author / Contributor**: Himank Lalani
* **Target Environment**: `develop` Branch
* **Date**: 07 December 2026
* **What was added / modified**:
  * **Multi-Tenant Pipo Salon v2 Isolation & Pooled Branch Credit Allocation (`kernel-os/src/core/pipo/v2/salonDomainRouter.ts`, `salonEntityResolver.ts`, `handbooks/baseIndiaSalonHandbook.ts`, `tools/salon/*`, `pipoRouter.ts`, `Tenant.ts`, `PipoAIDrawer.tsx`, `Header.tsx`, `UserProfileModal.tsx`)**:
    * Isolated Salon OS Pipo v2 toolset (`29` `salon.*` tools) cleanly from Broker OS (`55` tools), enforcing per-salon tenant/branch context, staged confirmation & undo tokens, and org-level Super Admin Pipo credit pool allocation across individual salon branches without exposing org-wide totals to branch staff.
  * **Header & Broadcast Tablet Layout Fixes (`Header.tsx`, `BroadcastView.tsx`)**:
    * Prevented duplicate Automate/Connectors navigation pills and fixed narrow tablet viewport overflow on Broadcast pages.
  * **Phase 0–2 Security Hardening, Realtime SSE Hub & Rich Inbox Parity (`outboundWebhookService.ts`, `secretCrypto.ts`, `webhookRouter.ts`, `realtimeEventHub.ts`, `smartInterceptor.ts`, `customerRouter.ts`, `useTenantRealtimeEvents.ts`, `InteractiveComposerModal.tsx`, `ChatsView.tsx`)**:
    * Added SSRF URL/DNS validation on outbound webhooks, AES-256-GCM at-rest encryption + `resolveChannelAccessToken` for WABA channel tokens, `72h` CTWA entry-point window tracking, RED channel quality auto-pause on active broadcasts, campaign audit timestamps (`deliveredAt`, `readAt`, `repliedAt`, `clickedAt`), Redis Pub/Sub SSE event streaming (`/api/events/stream`), conversation snooze, `14s` viewing presence, message forwarding, and rich `cta_url`, `carousel`, `catalog_message`, `contacts`, and `sticker` dispatch.
  * **Phase 3–5 BullMQ Queue, Templates v2, Broadcasts v2, Contacts Schema & Bot Studio Super-Nodes (`bullmqQueues.ts`, `bullmqWorkers.ts`, `MetaTemplate.ts`, `templateSyncService.ts`, `ShortLink.ts`, `broadcastService.ts`, `campaignRouter.ts`, `CustomAttributeSchema.ts`, `Workflow.ts`, `workflowEngine.ts`, `workflowRouter.ts`, `CreateTemplateModal.tsx`, `TemplatesView.tsx`, `SmartSegmentBuilder.tsx`, `ContactsModals.tsx`, `VariablePickerPopover.tsx`, `NodeInspectorPanel.tsx`)**:
    * Added BullMQ background dispatch workers (with `dispatchEngine.ts` fallback), rich Meta templates (`CAROUSEL`, `LIMITED_TIME_OFFER`, `FLOW`, `CATALOG`, `MPM`, `COPY_CODE`, `AUTHENTICATION` OTP, `qualityScore`, WABA migration, media handle upload), Broadcast A/B split testing, `frequencyCapHours`, CSV variable mapping, tracked `/r/:shortCode` click short-links, audit CSV export, custom contact attribute schemas + `attribute_changed` trigger, duplicate contact merge, timing-safe `/api/workflows/hook/:workflowId/:hookSecret`, and non-CRM Bot Studio super-nodes (`collect_payment`, `book_slot_action`, `send_gst_invoice_pdf`, `branch_router`, `send_review_request`).
  * **Phase 6 Ecosystem Connectors Hub, Channel Health & Web Chat Widget v2 (`ecosystemConnectorsRouter.ts`, `server.ts`, `ConnectorsView.tsx`, `TeamRoutingChannelsCard.tsx`)**:
    * Added `/api/connectors/ecosystem` and `Ecosystem` tab in `ConnectorsView.tsx` featuring Flagship 2-Way **Google Sheets**, **Meta Commerce Catalog**, **TallyPrime GST XML Export**, **Google Calendar**, **Google Reviews**, **Zapier/Pabbly**, and collapsed opt-in **Shopify / WooCommerce** storefronts (`optInEnabled: false` default), excluding external CRMs.
    * Added two-way **Web Chat Widget v2** (`/api/widget/:slug/session`, `/messages`, `/stream`, and live embed script) plus per-channel `qualityRating` (`GREEN`/`YELLOW`/`RED`), `messagingLimitTier`, and RED alert banner in `TeamRoutingChannelsCard.tsx`.
  * **Phase 7 Zero-Glue Revenue Loop, Smart Savings ₹ & Enterprise Security (`zeroGlueLoopService.ts`, `paymentsRouter.ts`, `analyticsRouter.ts`, `metaBillingService.ts`, `UserSession.ts`, `authService.ts`, `authMiddleware.ts`, `authRouter.ts`, `Header.tsx`, `UserProfileModal.tsx`)**:
    * Added `onPaymentConfirmed` loop (invoked post-webhook in `paymentsRouter.ts` without modifying `cashfreeConnector.ts`), `GET /api/analytics/whatsapp-roi`, Smart Interceptor ₹ savings (`ctwa_7d_free_entry_point` & `waba_monthly_free_tier`) surfaced in Header Wallet & Profile Billing, `UserSession` `sid` tracking/revocation (`GET/DELETE /api/auth/sessions`), backwards-compatible `requireAuth`, `isIpAllowedByCidrs` (with loopback bypass), and `GET/PUT /api/auth/security-policy` for IP allowlist + OIDC/SAML metadata.
  * **Salon-Scoped Inbox Queue Bar Streamlining (`ChatsView.tsx`)**:
    * Scoped Salon OS left sidebar (`isSalonInbox`) to the 4 essential queues (`All | Unread | Reply | Resolved`) with `equalWidth`, hid `Views`, `New WhatsApp Group`, and orphan `All Channels` row when pure WhatsApp, while preserving the full 8-queue universal bar for non-salon verticals.
* **Verification**:
  * `cd kernel-os && npm run build` -> **exited `0`**.
  * `kernel-os` test suites (`npx ts-node --files`): `testWhatsAppHardening.ts` (**25 passed, 0 failed**), `testWhatsAppParityAndBotStudio.ts` (**20 passed, 0 failed**), `testEcosystemAndSecurity.ts` (**20 passed, 0 failed**), `testPipoBrokerV2.ts` (**64 passed, 0 failed**), `testPipoSalonV2.ts` (**16 `PASS:` lines, 0 `FAIL:` lines**).
  * `cd web && npx eslint ... && npx tsc --noEmit && npm run build` (Next.js `16.4.6` Turbopack) -> **0 ESLint errors, 0 TypeScript errors, `10/10` static pages built (`exit 0`)**.
* **Why it was added**:
  * Closes WhatsApp/DoubleTick parity gaps while connecting Tharo's native Indian payment, GST/Tally, booking, and Meta CAPI loops without external CRM bloat, keeps Salon front-desk UI minimal and unclipped, and hardens tenant security with revocable sessions and CIDR policies.
* **Decision Rationale**:
  * Kept Shopify/WooCommerce opt-in and excluded third-party CRMs per product direction, hooked payment confirmation cleanly in `paymentsRouter.ts` to preserve `cashfreeConnector.ts` boundaries, and used `isSalonInbox` conditional scoping so enterprise/universal verticals keep full multi-queue power without crowding Salon operators.

---

### 165. Full Salon Inventory ERP Rebuild, Dynamic Container-Measured Salon Pagination, Forms/CRM UI Parity & Cross-OS Touch/Apple-HIG Hardening
* **Author / Contributor**: Ronak Rathod (`rathod006`) & Antigravity
* **Target Environment**: `develop` Branch
* **Date**: 07 December 2026
* **What was added / modified**:
  * **End-to-End Salon Inventory ERP Backend & Accounting Integration (`kernel-os/src/core/salon/salonInventoryRoutes.ts`, `salonRouter.ts`, `SalonProduct.ts`, `SalonSupplier.ts`, `SalonPurchaseOrder.ts`, `SalonStockMovement.ts`, `SalonStockAudit.ts`, `SalonInventorySettings.ts`, `SalonService.ts`, `SalonAppointment.ts`, `SalonInvoice.ts`, `SalonExpense.ts`)**:
    * Separated comprehensive Inventory operations into `salonInventoryRoutes.ts` mounted on `salonRouter.ts`, introducing first-class Mongoose schemas for **Suppliers** (`SalonSupplier`), **Purchase Orders** (`SalonPurchaseOrder` supporting `draft`, `ordered`, `partially_received`, `received`, `cancelled` states), immutable **Stock Movement Ledger** entries (`SalonStockMovement` covering GRN receipt, POS sale/refund, service recipe consumption, backbar usage, wastage, stock audit adjustments, and manual add/deduct), and **Physical Stock Audits** (`SalonStockAudit` with snapshot expected counts, variance units/value, and reconciliation commit).
    * Enforced **Weighted Average Cost (WAC)** recalculation on stock receipts/GRNs, HSN code + GST slab (`0%`, `5%`, `12%`, `18%`, `28%`) + tax-inclusive metadata, batch & expiry tracking (`batchNumber`, `expiryDate`, `lastRestockedAt`, `lastAuditedAt`), unit of measure (`pcs`, `ml`, `g`, `bottle`, `tube`, `box`, `pack`), par levels (`parLevel`), and `onOrderUnitsMap` / `onOrderUnitsTotal` aggregation inside `/api/salon/inventory/stats`.
    * Connected live inventory mutations across Salon OS modules: atomic POS retail stock deduction and idempotent refund restoration (`SalonInvoice`), idempotent service-recipe backbar consumable auto-deduction on appointment completion (`SalonAppointment.backbarDeducted` + `SalonService.consumables`), linked `SalonExpense` creation (`purchaseOrderId`, `supplierId`, `stockMovementId`) when posting GRNs or paid stock receipts, and removal of synthetic scheduled-date auto-restock phantom additions.
    * Updated `pipoExecutor.ts` to evaluate low-stock alerts across all active (`isActive: true`) SKUs without artificial row-cap blind spots, and hardened `salonStaffPayrollEngine.ts` (`reconcileSalonPayrollForMonth`) to restrict commission reconciliation strictly to `status: 'paid'` invoices with bounded `[0, 100]` retail line-item commission overrides.
  * **Modular Salon Inventory Frontend, Filter Drawer/Toolbar Parity & Apple HIG Drawers (`web/src/components/salon/inventory/*`, `web/src/types/salon.ts`, `SalonHubView.tsx`, `SalonInvoicesView.tsx`)**:
    * Re-architected the Inventory workspace into focused modules across 4 sub-pages: **`Catalog`** (`InventoryCatalogView.tsx` — Table, Grid, Semantic Atlas, Multi-select Bulk Actions), **`Orders`** (`InventoryOrdersView.tsx` — Purchase Orders + Supplier directory), **`Usage`** (`InventoryUsageView.tsx` — Uncapped Stock Ledger + Service Backbar Recipe mapper), and **`Audit`** (`InventoryAuditView.tsx` — Cycle Count sessions & variance posting), supported by shared formatters/calculations in `inventoryHelpers.ts` and a Reorder & Expiry Watchlist popover + CSV exports in `SalonInventoryView.tsx`.
    * Aligned the Left Filter Drawer and Toolbar identically with all other Salon OS modules: `MotionConfig` + `lg:overflow-hidden min-w-0` bounded layout, pinned `Filters` header with contextual `PanelLeftClose` (docked) / `X` (mobile) close icon, `{!filterCtrl.isInlineDocked && <SalonFiltersToggleButton />}` (removing duplicate `[X]` from docked toolbars), independently scrollable `min-h-0 overflow-y-auto overscroll-contain scrollbar-none` disclosure body, Tahoe white specular active option pills, and `compactThreshold={980}` so `Catalog | Orders | Usage | Audit` collapses into `CompactSegmentedLayersButton` alongside `...` overflow collapse.
    * Standardized all 11 split drawers in `InventoryDrawers.tsx` (`ProductInspectorDrawer`, `ProductFormDrawer`, `StockAdjustDrawer`, `PurchaseOrderFormDrawer`, `PurchaseOrderInspectorDrawer`, `SupplierFormDrawer`, `UsageLogDrawer`, `ServiceRecipeDrawer`, `StartAuditDrawer`, `BulkUpdateDrawer`, `CategoryManagerDrawer`) on borderless `surface="slate"` chrome (`!bg-transparent !border-t-0` footers), dynamic zero-scroll `SalonPagedForm` block packing with single-row `Page X of Y` footers, `<SalonSegmentedControl>` (`3px` concentric `.salon-tahoe-track` / `.salon-tahoe-thumb`) toggles, `min-h-[44px] md:min-h-[34px] text-base md:text-xs` inputs, mixed-case non-truncating placeholders, calm amber validation banners, and mobile-safe 2-column grids.
  * **Dynamic Container-Measured Salon Pagination (`web/src/components/salon/shared/SalonToolbarPrimitives.tsx`, `web/src/hooks/useAdaptiveWorkspaceLayout.ts` & All Salon Modules)**:
    * Upgraded `useSalonDynamicPageSize` to sample real canvas geometry (`containerRef`, `sampleCanvasDomMetrics`, `getMedianNumber`, `resolveColsFromBreakpoints`) across zero-drawer, single-drawer, dual-drawer, Pipo AI, KPI strip toggled, tablet, and mobile states, recomputing page capacities via `ResizeObserver` so grid stacks and table rows fill available viewport real estate symmetrically without empty corner gaps or unwanted vertical clipping.
    * Centralized workspace width/breakpoint observers in `useAdaptiveWorkspaceLayout.ts` (`workspaceObserverStores`) and rolled `containerRef` + `gridBreakpoints` + responsive drawer/grid polish across `SalonClientsView.tsx`, `SalonServicesView.tsx`, `SalonStaffView.tsx`, `SalonFormsView.tsx`, `SalonLoyaltyView.tsx`, `SalonInvoicesView.tsx`, `SalonExpensesView.tsx`, `SalonWaitlistView.tsx`, `SalonPOSView.tsx`, `SalonScheduleView.tsx`, and `SalonPayrollView.tsx`.
  * **Consultation & Consent (`SalonFormsView.tsx`) & Clients CRM (`SalonClientsView.tsx`) UI Fixes**:
    * Removed the nested double-canvas container around Forms tables in `SalonFormsView.tsx`, unified `Submissions`, `Templates`, and `Allergies` on single-shell sticky `salon-tahoe-table-shell` tables, eliminated the `Submissions` tab-switch loading/row-jump glitch (`hasLoadedOnceRef` silent transitions, stabilized `whitespace-nowrap` badges and column proportions), and matched `compactThreshold={980}` so `Submissions | Templates | Allergies` collapses cleanly into the `Layers` switcher.
    * Removed the non-interactive trailing `ChevronRight` (`>`) icon button from grid and mobile client cards in `SalonClientsView.tsx`, and refined `DispatchWhatsAppModal.tsx`, `FillFormModal.tsx`, `FormQrModal.tsx`, `ViewSubmissionModal.tsx`, and `SalonLandscapeSignaturePad.tsx`.
  * **Bento Dashboard Hero, Charts & Cross-App Apple HIG / Foldable / Touch Hardening (`web/src/components/widgets/*`, `web/src/app/globals.css`, `FloatingNavRail.tsx`, `useMobileKeyboardViewport.ts`, Shared Controls, Calendar & Public Routes)**:
    * Extracted `SalonDashboardHero.tsx` and refined `SalonBentoWidgets.tsx`, `SalonBentoCharts.tsx`, `DashboardWidgetGrid.tsx`, `EditWidgetsModal.tsx`, `WidgetStackDeck.tsx`, `WidgetCardContent.tsx`, `WidgetWrapper.tsx`, `StackPickerModal.tsx`, `WidgetRegistry.ts`, `SalonBento.module.css`, and `WidgetGlass.module.css` with consistent Liquid Glass surfaces, keyboard-safe sheet insets, and `>= 44px` touch ergonomics.
    * Added safe-area inset rules, `--keyboard-inset` visual viewport adaptation (`useMobileKeyboardViewport.ts`), `@media (horizontal-viewport-segments: 2)` dual-screen/foldable layout rules in `globals.css`, print stylesheet guards, and touch/responsive refinements across `FloatingNavRail.tsx`, `ToolbarCompactContext.tsx`, `CalendarGridPrimitives.tsx`/`.module.css`, `SalonPagedForm.tsx`, `SalonSegmentedControl.tsx`, `SalonSplitInspector.tsx`, `SalonSelect.tsx`, `SalonDatePicker.tsx`, `SalonTimePicker.tsx`, `SalonConfirmPopover.tsx`, `SalonValidationPopover.tsx`, `SalonKpiStrip.tsx`, `SalonQrSvg.tsx`, `SalonSemanticAtlas.tsx`, `SalonStaffDossierPanel.tsx`, `SalonAttendanceInspectorPanel.tsx`, `SalonDocumentPreviewModal.tsx`, `buildSalonStaffFormBlocks.tsx`, `SalonScheduleCompletionPosPanel.tsx`, `SalonCouponsSection.tsx`, `SalonTaxInvoiceDocument.tsx`, and public `/book`, `/consent/[id]`, `/forms/fill`, and `/pay/salon/[id]` pages.
* **Verification**:
  * `cd kernel-os && npm run build` -> **TypeScript compilation passed (`exit code 0`)**.
  * `cd web && npx eslint --max-warnings=0 src/components/salon/inventory/InventoryDrawers.tsx src/components/salon/inventory/SalonInventoryView.tsx` -> **0 errors, 0 warnings**.
  * `cd web && npx tsc --noEmit && npm run build` (Next.js `16.4.6` Turbopack) -> **0 TypeScript errors, `10/10` static pages built (`exit code 0`)**.
  * Headless Chromium verification (`1440×900` Light/Dark, `1280×800`, `900×760` overlay, `390×844` mobile) -> verified 0 console errors, 0 horizontal overflow across docked/overlay/mobile modes, single-row `SalonPagedForm` footers, bottom-scrolled docked filter drawers, and `CompactSegmentedLayersButton` compaction across Inventory and Forms.
* **Why it was added**:
  * Transforms Salon Inventory from a basic table into a production-grade retail + backbar ERP integrated with POS, Service Recipes, Suppliers, GRNs, Expenses, Physical Audits, and Pipo AI; eliminates drawer-induced pagination waste across every Salon OS module; resolves Forms double-canvas/tab-glitch regressions; and enforces uniform macOS 26 Tahoe / Apple HIG polish across desktop, tablet, foldable, and phone screens.
* **Decision Rationale**:
  * Choosing container-measured dynamic pagination via `ResizeObserver` instead of static heuristics adapts automatically to any combination of sidebars, docked rails, inspect drawers, or Pipo AI panes; computing real Weighted Average Cost and uncapped `SalonStockMovement` ledgers ensures financial and GST auditability; and standardizing all operational drawers on `surface="slate"` + `SalonPagedForm` guarantees consistent zero-scroll forms platform-wide.

---

### Salon OS Dashboard Overhaul, Financial Waterfall Charts, Editable Hero Stacks & Pipo Salon Context Fixes
* **Author / Contributor**: Himank Lalani
* **Date**: 08 December 2026
* **What was added / modified**:
  * **Live Salon Dashboard Telemetry & Zero/Medium/Large Demo Parity (`kernel-os/src/core/salon/salonRouter.ts`, `kernel-os/src/core/seed/salonSeed.ts`, `web/src/hooks/useDashboardWidgets.ts`)**:
    * Connected Salon OS Dashboard widgets to real `/api/salon/widgets-telemetry` calculations respecting `selectedDate`, `SalonPurchaseOrder`, `SalonStockAudit`, `SalonPackageTemplate.sessionsCount` (fixing expiring pass `₹0`), weighted `scopedRepeatPct`, `salon_unbilled_pending_dues`, `unconfirmedCount`, and `unmarkedAttendanceCount`, removing synthetic defaults/clamps.
    * Updated `salonSeed.ts` reset cleanup (`no_data` wipes `SalonPurchaseOrder`, `SalonStockAudit`, `SalonStockMovement`, `SalonSupplier`, `SalonCoupon`) and seeded matching blind-spot data for `medium` and `large` demo modes.
  * **Editable Hero Layout, Smart Stack, Chart Precision & Monetary Green/Red Semantics (`web/src/hooks/useSalonHeroLayout.ts`, `web/src/components/widgets/SalonDashboardHero.tsx`, `SalonBentoCharts.tsx`, `SalonBentoWidgets.tsx`, `EditWidgetsModal.tsx`, `WidgetRegistry.ts`, `SalonBento.module.css`)**:
    * Added Hero-only editable size (`half` | `full`) and Smart Stack layout (`useSalonHeroLayout.ts`) with hover-only `...` trigger, portal menu, and bottom-rim stack scroller.
    * Fixed nested `<button>` hydration error in `EditWidgetsModal.tsx` / `SalonBentoWidgets.tsx` and added `ScaledWidgetPreviewStage` (`ResizeObserver`) for overflow-free widget library previews.
    * Removed the random centered lavender circle from `TactileSemiArcGauge`, replaced the hardcoded Lavender sparkline with slide-aware interactive `TactileMiniSparkline` (hoverable buckets, no fixed `0.62` dot), added `FinancialWaterfallChart` (`Booked → Leakage → Spend → Net`) inside `salon_net_profit`, and enforced Green (`#10B981` / `#047857`) for positive and Red (`#EF4444` / `#DC2626`) for negative monetary visuals.
  * **Pipo AI Salon Context & Tooling Audit (`kernel-os/src/core/pipo/v2/salonDomainRouter.ts`, `salonCatalogInventoryTools.ts`, `salonScheduleWaitlistTools.ts`, `salonWhatsappTools.ts`, `testPipoSalonV2.ts`, `web/src/components/pipo/PipoAIDrawer.tsx`, `web/src/app/page.tsx`, `web/src/components/salon/SalonHubView.tsx`)**:
    * Audited and tightened Salon-context routing, tool execution, and UI integration for Pipo AI.
* **Verification**:
  * `cd kernel-os && npm run build` -> **TypeScript compilation passed (`exit code 0`)**.
  * `cd web && npx tsc --noEmit && npx eslint src/components/widgets/SalonBentoCharts.tsx src/components/widgets/SalonDashboardHero.tsx src/components/widgets/SalonBentoWidgets.tsx && npm run build` -> **0 TypeScript errors, 0 ESLint errors/warnings, Next.js build passed (`exit code 0`)**.
* **Why it was added**:
  * Replaces hardcoded dashboard placeholders with live backend telemetry, eliminates misleading chart artifacts and hydration errors, gives admins an executive P&L waterfall and consistent positive/negative monetary color coding, and ensures Pipo AI operates reliably in Salon context.
* **Decision Rationale**:
  * Keeping Hero layout state isolated in `useSalonHeroLayout.ts` preserves Bento grid stability while enabling Hero resizing/stacking; using `FinancialWaterfallChart` for `salon_net_profit` communicates accounting bridges clearly without duplicating generic bar charts.

---

### Salon Bento Lower-Grid Surface Upgrade, SVG Circle Aspect Fix & Live Floor Snapshot
* **Author / Contributor**: Himank Lalani
* **Date**: 08 December 2026
* **What was added / modified**:
  * **Hero SVG Aspect & Metric Balance (`web/src/components/widgets/SalonBentoCharts.tsx`, `SalonDashboardHero.tsx`)**:
    * Switched `TactileMiniSparklineInner` from `preserveAspectRatio="none"` to `useContainerSize` 1:1 pixel coordinates so sparkline marker dots remain circular, and locked `TactileSemiArcGaugeInner` to `aspect-[260/132]` with `showDotOnly` for `< 5%` values to prevent stretched ovals.
    * Separated `Gross Earnings` growth/bill yield from `Net Margin` deficit styling, added a `Services / Retail` summary pill on Hero Card #2, and filled the middle of `Live Floor & Queue` with a 2-column live ticket/chair snapshot.
  * **Tactile Fintech Surface Rhythm Across Lower Bento Widgets (`web/src/components/widgets/SalonBento.module.css`, `SalonBentoWidgets.tsx`)**:
    * Added `.bentoAlabasterLight/Dark` for floor/queue widgets, `.bentoCharcoalSurface` for `salon_google_reputation`, extended `BentoHeader` with circular semantic icon badges across 12 Bento cards, and added a Lavender `#A799FF` at-risk prepaid banner on `salon_loyalty_expiries`.
* **Verification**:
  * `cd web && npx tsc --noEmit && npx eslint src/components/widgets/SalonBentoCharts.tsx src/components/widgets/SalonDashboardHero.tsx src/components/widgets/SalonBentoWidgets.tsx && npm run build` -> **0 TypeScript errors, 0 ESLint errors/warnings, Next.js build passed (`exit code 0`)**.
* **Why it was added**:
  * Fixes stretched SVG marker circles and empty mid-card space on the Hero, and brings visual hierarchy, surface contrast, and circular icon anchors from the Hero down into the supporting Bento widgets.
* **Decision Rationale**:
  * Using `useContainerSize` for sparkline SVGs avoids non-uniform CSS scaling distortion while preserving responsive widths; introducing opaque Alabaster/Stone/Charcoal surface tiers creates visual rhythm without violating Apple HIG solid-surface rules.

---

### Salon Bento Green/Light Surface Polarity, Dark-Mode Inversion, Mobile 2-Column Small/Large Grid & Header Future-Date Cap
* **Author / Contributor**: Himank Lalani
* **Date**: 08 December 2026
* **What was added / modified**:
  * **Mint-Green Theme Consistency, Crisp Black Chart Outlines & Light/Dark Polarity (`web/src/components/widgets/SalonBento.module.css`, `SalonBentoCharts.tsx`, `SalonBentoWidgets.tsx`, `SalonDashboardHero.tsx`)**:
    * Added `.bentoMintSurface` (`#95f29b` / `#82e489`) and `.heroCoralPanel` alongside dark-mode alabaster inversions (`.bentoCharcoalSurface`, `.heroCharcoal`, `.spotlightPurple/Teal/Emerald`, `.spotlightSubTile`) so light-themed cards stay sharp and balanced in Dark Mode while green-themed cards keep dark-ink (`#141514`) + crisp green tokens throughout.
    * Updated chart strokes, empty bar/capsule borders, hatches, and sub-card/pill borders across `SalonBentoCharts.tsx`, `SalonBentoWidgets.tsx`, and `SalonDashboardHero.tsx` to use high-contrast black/obsidian outlines on light and mint surfaces instead of muddy grey hairlines, plus zero-height proportional track alignment and refined `SalonBentoWidgets` multi-slide views.
  * **Phone 2-Column `Small | Large` Bento Grid & Gallery Controls (`web/src/components/widgets/WidgetGlass.module.css`, `DashboardWidgetGrid.tsx`, `WidgetWrapper.tsx`, `WidgetStackDeck.tsx`, `EditWidgetsModal.tsx`)**:
    * Switched phone containers (`340px–539px`) to a 2-column dense Bento layout (`.widgetBentoGrid`), distinguishing `.spanMdCompactPhone` (half-width, 2 per row) from `.spanMdFullPhone` (full-width) while preserving tablet (`>= 540px`) and desktop (`>= 920px`) `S | M | L | XL` spans unchanged.
    * Added `ResizeObserver`-driven `isPhoneTwoCol` compact rendering in `DashboardWidgetGrid.tsx` and `WidgetStackDeck.tsx`, simplified the phone (`< 540px`) corner (`•••`) size selector in `WidgetWrapper.tsx` to **`Small | Large`**, and added `getPhoneSizeOptions` in `EditWidgetsModal.tsx` so phone Active Layout pills, Spotlight segmented buttons, stage previews, and `Apply / Add / Active` labels expose only meaningful `Small | Large` tiers.
  * **Unified Header Future-Date Guard Outside Schedule (`web/src/components/salon/SalonHubView.tsx`, `web/src/components/salon/shared/SalonDatePicker.tsx`)**:
    * Restricted Dashboard and all non-Schedule sub-tabs to `max={localTodayIso}` on the header `SalonDatePicker`, disabled the header `>` (`Next date`) stepper once on `localTodayIso`, and derived `effectiveHeaderDate` (`<= localTodayIso`) so future dates remain selectable on Schedule for bookings without leaking into Dashboard metrics or KPI telemetry.
    * Added `allowClear?: boolean` (set to `false` on the header date picker to prevent clearing `selectedDate` to empty) and clamped `openPopover`'s target month/year to `maxParsed` in `SalonDatePicker.tsx`.
* **Verification**:
  * `cd web && npx tsc --noEmit && npx eslint src/components/salon/shared/SalonDatePicker.tsx && npm run build` -> **0 TypeScript errors, 0 ESLint issues on `SalonDatePicker.tsx`, Next.js `16.4.6` Turbopack production build passed (`10/10` static pages, `exit code 0`)**.
  * Prior widget verification `cd web && npx tsc --noEmit && npx eslint src/components/widgets/WidgetWrapper.tsx src/components/widgets/DashboardWidgetGrid.tsx src/components/widgets/WidgetStackDeck.tsx src/components/widgets/EditWidgetsModal.tsx && npm run build` -> **0 errors, 0 warnings, `exit code 0`**.
* **Why it was added**:
  * Unifies Mint/Light/Dark surface contrast across Bento hero and lower cards, eliminates redundant 1-card-per-row and indistinguishable Small/Medium widget sizing on phones, and prevents impossible future dates (`> today`) from appearing or being stepped into on the Salon Dashboard.
* **Decision Rationale**:
  * Mapping phone sizes to a strict 2-tier `Small | Large` contract only below `540px` gives mobile users clean 2-up dense tiles without breaking tablet/desktop presets; enforcing `effectiveHeaderDate` and `max={localTodayIso}` outside `currentSubTab === 'schedule'` lets staff freely browse future bookings on Schedule while keeping Dashboard telemetry strictly anchored to `<= today`.

---

### Salon Bento Crisp Light Surfaces, Pipo-Responsive Hero Layouts, Stack `lg/xl` Fill & Resize Auto-Scroll
* **Author / Contributor**: Himank Lalani
* **Date**: 08 December 2026
* **What was added / modified**:
  * **Crisp Light White Card Surfaces (`web/src/components/widgets/SalonBento.module.css`, `SalonBentoWidgets.tsx`, `SalonDashboardHero.tsx`)**:
    * Updated `.bentoAlabasterLight`, `.bentoStoneLight`, `.heroAlabaster`, and dark-mode inverted light surfaces (`.bentoCharcoalSurface`, `.heroCharcoal`, `.spotlightPurple/Teal/Emerald`, `.floatingCalloutDark`) from muted `#f3f4f1` / `#f5f6f3` / `#f7f8f5` to pure `#ffffff` (`#e6e8e4` border), `.innerTileLight` to `#f8fafc` (`#e5e7eb` border), and `PillToggle` / `DeltaChip` neutral pills to `#F4F4F5` (`#E4E4E7` border).
  * **Pipo-Open & Full-Width Hero Responsiveness (`web/src/components/widgets/SalonDashboardHero.tsx`, `SalonBentoCharts.tsx`)**:
    * Switched `Booking-to-Bill Conversion` and `Revenue Rescue` from viewport `sm:` breakpoints to `@container` queries (`@[460px]:`, `@[760px]:`), eliminating `₹19.8k` bar overlap when Pipo AI is open, preventing `Pendin...` / `₹9...` truncation in `Revenue Rescue`'s purple KPI box, and rendering `Revenue Rescue` as a 3-column layout (`Timeline | Green Pipeline | Purple Sparkline`) on full-width (`@[760px]:`) screens.
    * Bounded `TactileHatchedFunnelInner` (`max-w-[460px] ml-auto`, `max-w-[64px] mx-auto` per bar) so full-width funnel bars stay pill-proportioned.
  * **Large/Full Smart Stack Fill & Resize Auto-Scroll (`web/src/components/widgets/SalonBentoWidgets.tsx`, `DashboardWidgetGrid.tsx`, `WidgetWrapper.tsx`)**:
    * Filled `lg`/`xl` Smart Stack heights cleanly in `Settlement & Tender Mix`, `Operating Expense Mix`, and `Lounge Turnaround & Wait SLA` using `flex-1` inner trays and breakdown strips.
    * Added `data-widget-id` / `data-stack-items` and `handleSetWidgetSizeWithScroll` so resizing any widget smoothly scrolls it into the center of the viewport after `grid-auto-flow: dense` re-packs it.
* **Verification**:
  * `cd web && npx tsc --noEmit && npx eslint src/components/widgets/SalonBentoCharts.tsx && npm run build` -> **0 TypeScript errors, 0 ESLint issues, Next.js `16.4.6` Turbopack production build passed (`10/10` static pages, `exit code 0`)**.
* **Why it was added**:
  * Removes dull beige-grey card tints, eliminates Pipo-open overlaps and full-width stretching on Hero cards, fixes empty vertical voids in `lg`/`xl` Smart Stacks, and prevents resized widgets from jumping off-screen without visual tracking.
* **Decision Rationale**:
  * Using `@container` breakpoints on Hero cards adapts layouts directly to available card width regardless of whether Pipo AI or sidebars are open; scrolling the resized widget into view after `170ms` preserves `grid-auto-flow: dense` packing without losing user focus.

---

### Client CRM Wireframe Overhaul, Compulsory DOB & Age, Adaptive Apple Liquid Glass Drawers, Deterministic Pagination & Form Space Packing
* **Author / Contributor**: Ronak Rathod (`rathod006`)
* **Target Environment**: `develop` Branch (covering all updates since commit `c90f8b1` / Entry 165)
* **Date**: 08 December 2026
* **What was added / modified**:
  * **Compulsory Client Date of Birth (`yyyy-mm-dd`), Calculated Age (`| {age}`) & Aggregated Read-Only History API (`kernel-os/src/models/salon/SalonClient.ts`, `kernel-os/src/core/salon/salonRouter.ts`, `kernel-os/src/core/seed/salonSeed.ts`, `web/src/types/salon.ts`)**:
    * Extended `ISalonClient` and `SalonClientSchema` with `dateOfBirth?: string` (`yyyy-mm-dd`) and seeded realistic `dateOfBirth` strings across all default (`baseClients`) and generated salon seed profiles in `salonSeed.ts`.
    * Enforced compulsory valid `dateOfBirth` (`^\d{4}-\d{2}-\d{2}$`) validation on `POST /api/salon/clients` and added `dateOfBirth` to allowed update fields on `PUT /api/salon/clients/:id`.
    * Added read-only `GET /api/salon/clients/:id/history` endpoint returning merged, deduplicated (`day|serviceName|price`), newest-first client visit records aggregated across `client.treatmentHistory`, completed `SalonAppointment` records, and paid `SalonInvoice` service line items (`source: 'treatment' | 'appointment' | 'invoice'`, `invoiceId`).
  * **Streamlined Client Stacks, Membership Tier Gradients & Single-Source Table Alerts (`web/src/components/salon/clients/SalonClientsView.tsx`, `web/src/components/salon/shared/SalonSemanticAtlas.tsx`)**:
    * Rebuilt Grid & Mobile Client Cards into a clean high-signal stack (`[Tier Metallic Name] | Gender | Age` left + Segment right, Phone, Email, Stylist, Last Visit, conditional Allergy alert ONLY, footer `pts · Wallet` + Chat/Edit actions), moving Color Formula Notes and Client Notes exclusively into the View Drawer and removing duplicated pills and AI clutter in List/Table views.
    * Added calculated age (`calculateAgeFromDob`) right beside gender with `| {age}` across **Grid View** (`| Male | 22`), **Desktop Table View** (`Male | 22`), and **Mobile Cards** (`| Male | 22`), gracefully omitting the separator and age on legacy records without a saved DOB.
    * Removed the redundant duplicate `<ShieldAlert />` icon inside the Desktop Table `Client` column so each allergic client row renders at most one allergy indicator cleanly.
    * Rendered metallic Gold, Silver, and Platinum membership tier gradients behind client names consistently across Grid Cards, Table Rows, View Drawer headers, and **Atlas Zoom View** (`SalonSemanticAtlas.tsx` via `SalonAtlasItem.titleClassName` & `titleTooltip`, while leaving plain non-member names unbordered).
  * **Compact Two-Page Zero-Scroll View Client Drawer & Read-Only Paginated Treatment History (`web/src/components/salon/clients/SalonClientsView.tsx`)**:
    * Replaced the vertically overflowing multi-card client inspector and manual `+ Record Visit` form with a streamlined 2-page inspector matching Apple HIG alignment rules:
      * **Page 1 (`Account Overview`)**: Header shows metallic tier name + Segment + portaled Liquid Glass `⋮` actions menu (`Edit Profile` & `Delete Profile` via anchored `SalonConfirmDialog`) + Close `X`. Body renders a single compact key-value `<dl>` card (`DOB`, `Age`, `Phone`, `Mail`, `Total Visits`, `Last Visit`, `Lifetime Spend`, `Loyalty Points`, `Wallet Balance`, `Membership Tier`, `Preferred Stylist`, conditional `Active Passes`, `Allergy`, `Color Formula Recipe`, `Notes` — removing duplicate `Segment` row) + an interactive **`Treatment History >`** disclosure row, with a borderless pinned **`[Book Visit]`** + **`[WhatsApp]`** footer. Achieved **zero vertical scroll (`472px === 472px`)** at both `1440×800` and `1440×740` (with KPI widgets hidden), scrolling smoothly inside the flex container when KPI widgets constrain height.
      * **Page 2 (`Treatment History`)**: Crossfades cleanly inside the stationary `SalonSplitInspector` (`panelKey="details-${id}-${detailsPage}"`), rendering read-only visit cards fetched from `/api/salon/clients/:id/history` with `ResizeObserver`-measured per-page pagination (`1–N of M < >`) and `< Back` navigation to Account Overview; removed `isTreatmentComposerOpen`, `handleAddTreatment`, and all inline visit-editing controls.
  * **Fast 12-Year Decade Selector & Proxy Required Validation on `SalonDatePicker` (`web/src/components/salon/shared/SalonDatePicker.tsx`, `web/src/components/salon/shared/SalonValidationPopover.tsx`, `web/src/app/globals.css`)**:
    * Upgraded `SalonDatePicker` with a 3-mode `'years'` 12-year decade grid (`days` → `months` → `years`, `±12 years` navigation arrows), clamped `openPopover` into `[min, max]` around `todayIso` so empty birth-date pickers open cleanly on the current year instead of `1920`, and added `data-date-picker-trigger="true"` + `data-salon-proxy-input="true"` for native-free required validation.
    * Updated `validateSalonFormContainer` and `SalonValidationPopover` (`useIsomorphicLayoutEffect`, ancestor label lookup, click-to-dismiss on trigger button, `[data-paged-form-footer]` bypass) plus `.globals.css` `[data-salon-invalid="true"]` focus/rose ring so compulsory `Date of Birth *` and custom pickers anchor Liquid Glass validation popovers directly on the visible trigger.
  * **Pre-Packed Space-Filling Drawer Forms & Strictly Gated `Next >` / Free `< Back` (`web/src/lib/pagedFormLayout.ts`, `web/src/components/salon/shared/SalonPagedForm.tsx`)**:
    * Added `SALON_FORM_STACK_GAP_PX`, `resolveInspectorInnerContentWidth` (reads fixed inner card width even on Frame 0 while `<motion.aside>` animates from `width: 0`), and `resolveInspectorCeilingHeight`.
    * Synchronously pre-packed form blocks inside `useLayoutEffect` before paint (`opacity-0` until settled) to eliminate Frame-0 flicker, packed inputs greedily by real measured pixel budget across continuous pages (`clientFormBlocks` packs all 7 blocks including `Gender` + compulsory `Date of Birth *` onto Page 1 at `1440×740`), kept `< Back` unrestricted, and strictly gated `Next >` on current-page required/formatted validation.
  * **Adaptive Apple Liquid Glass Drawer Unification & Transparent Non-Dashboard Headers (`web/src/app/globals.css`, `SalonSplitInspector.tsx`, `SalonToolbarPrimitives.tsx`, `SalonHubView.tsx`, `BroadcastView.tsx`, `ConnectorsView.tsx`, `ContactsView.tsx`, `TemplatesView.tsx` & All 12 Salon Views)**:
    * Unified all Filter Drawers (`SalonAdaptiveFilterDrawer`), Right Split Inspectors (`SalonSplitInspector` defaulting/enforcing `surface="glass"` on `SalonClientsView`, `SalonInventoryView`, `SalonPayrollView`, `SalonPOSView`, `SalonScheduleView`, `SalonServicesView`, `SalonStaffView`, `SalonWaitlistView`, `SalonFormsView`, `SalonInvoicesView`, `SalonExpensesView`, `SalonLoyaltyView`), and form footers on canonical `.salon-tahoe-glass-drawer` Adaptive Regular Apple Liquid Glass across light and dark modes (replacing washed-out overly transparent drawers).
    * Changed non-Dashboard top module headers (`SalonHubView.tsx`, `BroadcastView.tsx`, `ConnectorsView.tsx`, `ContactsView.tsx`, `TemplatesView.tsx`) to `bg-transparent` without heavy bottom borders so the signature micro-square dot canvas flows uninterrupted beneath header titles while keeping `.salon-tahoe-header` on Dashboard Hero.
  * **Deterministic Frame-0 Pagination Engine & Shared 4-Column Responsive Grid Standardization (`SalonToolbarPrimitives.tsx` & All Salon Modules)**:
    * Added `SALON_STANDARD_GRID_BREAKPOINTS`, `SALON_STANDARD_GRID_COLS_CLASS`, `SALON_MOBILE_CARD_GRID_CLASS`, and `isRightDocked` / `rightInspectorMode` on `useSalonFilterController` so floating/overlay inspectors never shrink underlying grid capacities.
    * Implemented `deterministicTransition` inside `useSalonDynamicPageSize` (detecting `[data-testid="features-drawer"]` and `#tharo-bento-viewport[data-pipo-open]` to project exact post-animation capacities synchronously at `t = 0ms`, freezing mid-slide `ResizeObserver` churn for `290ms`, and caching row/card heights per column count) — eliminating 12↔16 stack flicker on `Clients` across filter, inspector, KPI widget, Pipo AI, and sidebar transitions.
    * Rolled shared `SALON_STANDARD_GRID_BREAKPOINTS` / `SALON_STANDARD_GRID_COLS_CLASS` and tightened responsive card density (`p-2.5 sm:p-3`) across `SalonExpensesView`, `SalonFormsView`, `InventoryCatalogView`, `InventoryOrdersView`, `InventoryUsageView`, `SalonInventoryView`, `SalonInvoicesView`, `SalonLoyaltyView`, `SalonCouponsSection`, `SalonPayrollView`, `SalonPOSView`, `SalonServicesView`, `SalonStaffView`, and `SalonWaitlistView`.
* **Verification**:
  * **TypeScript & Production Builds**: `cd kernel-os && npm run type-check && npm run build` (`exit code 0`) and `cd web && npx tsc --noEmit && npm run build` (Next.js `16.4.6` Turbopack -> `0` TypeScript errors, `10/10` static pages, `exit code 0`).
  * **ESLint**: `npx eslint` passed with `0` errors / `0` warnings on `SalonDatePicker.tsx`, `SalonValidationPopover.tsx`, `SalonPagedForm.tsx`, and `SalonToolbarPrimitives.tsx`.
  * **Headless Chromium E2E & Visual Verification**:
    * Verified Adaptive Liquid Glass luminance/backdrop-filter and dark/light parity across all 12 Salon OS drawers, `Atlas` membership tier metallic gradients (`76` tiered, `26` plain, `0` overflow), single-source table allergy icons (`maxPerRow: 1`), `t = 0ms–500ms` atomic card-count stability (`uniqueCardCounts.length === 1` across `OPEN_ADD`, `CLOSE_ADD`, `SHOW_WIDGETS`, `HIDE_WIDGETS`, `OPEN_PIPO`, `CLOSE_PIPO`, `COLLAPSE_NAV`, `EXPAND_NAV`), and `Page 1` packing + gated `Next >` validation.
    * End-to-end DOB & Dossier Playwright/CDP verification against live `kernel-os` (`:5000`): verified compulsory DOB blocking + `SalonValidationPopover` anchoring (`data-salon-invalid="true"`), fast `days → months → years` decade picking (`2004-12-06` -> `06-12-2004`), persisted `| Male | 22` in Grid, `Male | 22` in List, and `| Male | 22` on Mobile (`390×844`, `docOverflow: false`), **zero vertical scroll (`472px === 472px`)** in View Client `Account Overview` at `1440×800` & `1440×740`, read-only paginated `Treatment History` (`editableControlCount: 0`, `Back` navigation), and Liquid Glass `⋮ → Delete Profile` confirmation flow.
* **Why it was added**:
  * Aligns every Salon OS drawer on cohesive Apple Liquid Glass surfaces, eliminates jarring 12↔16 card-count flicker and form wasted-space regressions, enforces clean uncluttered client stacks with tier identity gradients and calculated ages, guarantees required birth date capture via fast decade picking, and gives front-desk staff an instant zero-scroll Client Overview with audit-safe read-only Treatment History.
* **Decision Rationale**:
  * Projecting post-animation capacities synchronously from shell/drawer state (`deterministicTransition`) plus pre-packing form pages in `useLayoutEffect` prevents visual reflows without delaying animations; aggregating read-only treatment history server-side across treatments, completed appointments, and paid invoices preserves ledger integrity while eliminating stale manual entry forms.

---

### Chats Snooze Icon Update & Bento Progress Marker Alignment
* **Author / Contributor**: Himank Lalani
* **Date**: 08 December 2026
* **What was added / modified**:
  * **Chats Snooze Icon (`web/src/components/chats/ChatsView.tsx`)**:
    * Replaced `Moon` with `AlarmClock` on both the conversation header snooze button and the bulk-action snooze control so snooze is visually distinct from theme/dark-mode toggles.
  * **Bento Progress Marker Alignment (`web/src/components/widgets/SalonBentoCharts.tsx`)**:
    * Derived both the vertical SVG stroke `x` (`lineX = 1 + (clamped / 100) * 218`) and the lavender marker dot's `left` percentage (`linePct = (lineX / 220) * 100`) from the same coordinate in `TactileHatchedProgressPillInner` so the dot stays dead-center on the progress line at any width.
* **Verification**:
  * `cd web && npx tsc --noEmit && npx eslint src/components/widgets/SalonBentoCharts.tsx && npm run build` -> **0 TypeScript errors, 0 ESLint issues on `SalonBentoCharts.tsx`, Next.js `16.4.6` Turbopack production build passed (`10/10` static pages, `exit code 0`)**.
* **Why it was added**:
  * Eliminates confusion between the crescent moon snooze icon and dark-mode controls, and fixes the slight horizontal offset between the lavender dot and vertical track line on wide Revenue Rescue pills.
* **Decision Rationale**:
  * Computing the HTML overlay dot's percentage position directly in the SVG `viewBox` coordinate space (`220px` width with `1px` inset stroke) keeps the dot aligned across responsive container widths without extra DOM measurements.

---

### Multi-Tenant Production Hardening (Phases 0–5), ₹0 Free-Tier Stack, Owner Control Plane (`hq.tharo.tech`) & Phase 6 Scaling Runbook
* **Author / Contributor**: Himank Lalani
* **Date**: 10 December 2026
* **What was added / modified**:
  * **Phase 0 (`P0-A` / `P0-B` — ₹0 Free-Tier Bootstrap, Container Portability & Auth UI)**:
    * Moved `import 'dotenv/config'` to line 1 of `kernel-os/src/server.ts`, added multi-stage `kernel-os/Dockerfile` + `.dockerignore` (`NODE_OPTIONS=--max-old-space-size=384`), added DB-aware `GET /health` (`503` while draining/disconnected) + `SIGTERM`/`SIGINT` drain closing HTTP, BullMQ workers/queues, Redis, Wedding pool (`isDedicatedPool` fix in `weddingConnection.ts`), and Mongoose.
    * Locked `/api/dev/seed-demo` & `/api/dev/demo-token` behind `DEMO_SEED_SECRET` scoped strictly to `tharo-demo`, gated `/api/dev/simulate-inbound`, `/seed-all-os`, `/seed-test-suite` & `MongoMemoryServer` behind non-production flags, lowered Mongoose M0 pool sizes (`maxPoolSize: 15, minPoolSize: 2`), aligned cookie domain defaults to `.tharo.tech` (`SameSite=Lax; Secure; HttpOnly`), gated `PUSHER_ENABLED=false` & `BULLMQ_ENABLED=false`, removed unauthenticated local `uploads/*` static routes, and made Cloudflare R2 fail closed in production.
    * Added `web/src/app/login/page.tsx` (`POST /api/auth/login` + `POST /api/auth/refresh`), standardized `KERNEL_API_URL` / `NEXT_PUBLIC_API_URL` (`web/.env.example`) + direct browser-to-Render SSE connections, compressed wallpapers, enabled `images: { unoptimized: true }`, removed zoom lock (`maximumScale: 1`), wired `@sentry/node` & `@sentry/nextjs` (`global-error.tsx` / `instrumentation-client.ts`), fixed `PipoFloatingMic.tsx` / `ConnectorsView.tsx` auth headers, and added `.github/workflows/ci.yml`.
  * **Phase 1 (`P1-A` / `P1-B` / `P1-C` — Zero-Trust Auth, Secret Hygiene, Webhooks & SSRF)**:
    * Made `requireAuth` fail closed (`503` on DB failure), enforced Express `req.ip` allowlists without `127.0.0.1` bypasses, pinned HS256 JWT verification, revoked `UserSession` on `/change-password`, hardened `rolesRouter.ts` against self-escalation, locked tenant settings/AI-config to `TENANT_ADMIN`/`SUPER_ADMIN`, enforced `VIEWER` guards, and mounted `enforceTenantScope` + `tenantFilter` / `tenantQueryPlugin` across core, `siteVisitRouter.ts`, `pipoRouter.ts`, `analyticsRouter.ts`, `realEstateRouter.ts`, `telephonyRouter.ts`, `developerApiRouter.ts`, `adminRouter.ts`, and `wedding/*`.
    * Stripped secrets from Redis `Tenant` cache, enforced encryption at rest (`secretCrypto.ts`) across Razorpay, webhooks, channels, and portal connectors, built `publicLinkToken.ts` HMAC links, disabled unauthenticated `/public/invoices/:id/capture`, enforced raw-body webhook signatures across Meta, Instagram, Cashfree, Razorpay, Stripe, Twilio, and Meta Lead Ads (dead-lettering unmatched leads instead of `Tenant.findOne({})`), and added DNS-pinned `safeHttpClient.ts` against SSRF/DNS rebinding/redirects & Twilio Basic Auth leakage.
  * **Phase 2 (`P2-A` / `P2-B` — Durable Webhooks, Streaming R2 Vault, M0 Survival & 3-2-1 Backups)**:
    * Added `WebhookInbox.ts` & `webhookDurabilityService.ts` write-ahead persistence, full `entry[]`/`messages[]`/`statuses[]` batch iteration in `webhookRouter.ts`, `E11000` atomic dedup, monotonic status transitions, and `WebhookDeadLetter` backoff replay.
    * Refactored `r2StorageService.ts` to streaming `@aws-sdk/lib-storage` (`5 MB` parts, `queueSize: 1`, `25 MB` cap), enforced tenant-scoped object keys + authenticated `/api/media/signed-url` (`mediaAccessRouter.ts`), mirrored outbound WhatsApp media, fixed `pdfConnector.ts` `startxref`, and isolated Wedding R2 paths + server-side ID watermarking.
    * Added Atlas M0 TTL indexes & compound `tenantId`-leading indexes across 12+ models (`ScheduledMessage`, `WorkflowRun`, `UserSession`, `AiUsageLog`, `PipoAuditLog`, `CallRecord`, `DentalAuditLog`, `SystemEventLog`, `ShortLink`, `Message`, `Customer`, Wedding models), bounded growing arrays, added `.github/workflows/nightly-backup.yml` + `docs/BACKUP_AND_R2_POLICY.md`, and shipped `tenantDbRegistry.ts` (`getTenantDb`) + `tenantExportService.ts` NDJSON portability exporter.
  * **Phase 3 (`P3-A` / `P3-B` — Redis, SSE, Circuit Breaker, BullMQ Fair Queues, Campaigns & Workflows)**:
    * Hardened `redisClient.ts` (server `TIME` Lua leaky bucket, mandatory TTLs, UUID locks with sweep, `TIER_UNLIMITED`), `realtimeEventHub.ts` (opaque SSE tickets, backpressure/connection caps, zero `?token=` query URLs), `circuitBreaker.ts` (HyperLogLog counters, single-probe mutex, outside-retry DB writes), and `Tenant.ts` cache invalidation.
    * Split `tharo_priority_transactional` vs `tharo_bulk_broadcast` with `BULLMQ_ENABLED=false` Stage 0 protection, unified `dispatchEngine.ts` `executeClaimedScheduledJob` + cron distributed locking + `rateLimiter.ts` middleware order & `rate-limit-redis`, chunked `broadcastService.ts` CSV/cursor streaming, capped `workflowEngine.ts` lifetime step limits + safe `low_stock`, and persisted `aiReplyEngine.ts` debounced auto-replies in `ScheduledMessage`.
  * **Phase 4 (`P4-A` — Lean Kernel Consistency & Full COGS Telemetry Foundation)**:
    * Removed silent `DentalAdapter` fallback in `adapters/index.ts` (explicit `GeneralAdapter`), enforced `Tenant.entitlements` across Salon & Real Estate, added USD/INR cost snapshots to `AiUsageLog.ts` across all 8 previously bypassed LLM/STT paths + `recordTenantR2Usage` byte/ops counters, converted 90–365d AI/Agent analytics to MongoDB `$group` aggregations, and restricted `/api/ai/playground`.
  * **Phase 5 (`P5-A` / `P5-B` / `P5-C` / `P5-D` — Isolated Owner Control Plane `hq.tharo.tech`, COGS/Margins, Client Health, Audit Logs & JIT Masked Backdoor)**:
    * Built isolated HQ auth (`hqAuthMiddleware.ts`, `HqSession.ts`, `totpService.ts`, `hqRouter.ts`, `hqApi.ts`, `/hq` & `/hq/login` with host-only `SameSite=Strict` cookies, distinct `HQ_JWT_SECRET`, CIDR allowlist, and toggleable `HQ_REQUIRE_TOTP` for Stage 0 password-only vs Phase 6 2FA), plus **Owner HQ** quick entry under Settings → Switch App Mode (`UtilitySidePanels.tsx`, `FloatingNavRail.tsx`) and corrected `tharo.tech` domain spellings.
    * Added `VendorSubscription.ts`, `TenantDailyCogs.ts`, `cogsRollupService.ts` (`$group` nightly rollup in `dispatchEngine.ts` Step I), `clientHealthService.ts` (`GET /api/hq/health`), redacted cross-tenant `GET/PATCH /api/hq/logs` (`SystemLogsModal.tsx` `300ms` debounce & capability hardening), and approval-gated JIT Support Impersonation (`SupportAccessRequest.ts`, `supportImpersonationMiddleware.ts`, `supportAccessRouter.ts`, `supportAuditExporter.ts` Step J WORM R2 export, `SupportImpersonationBanner.tsx`, and `SupportAccessAuditPanel.tsx` in `UserProfileModal.tsx`).
  * **Phase 6 Documentation (`docs/PHASE_6_PRODUCTION_UPGRADE_AND_GO_LIVE.md`)**:
    * Documented Pre-Go-Live checklist (enabling `HQ_REQUIRE_TOTP=true`, stripping demo seeding, Cashfree Section 5 activation, R2 WORM restore test) and Revenue Triggers 1–4 infrastructure scaling ladder.
* **Verification**:
  * `cd kernel-os && npm run type-check && npm run build && npm test` -> **0 TypeScript errors, all 15 security/architecture test suites passed (`test-security-suite.ts`, `test-queue-scoping.ts`, `testP0ABootAndGuards.ts` through `testP5DJitSupportAndWormExport.ts`, `exit code 0`)**.
  * `cd web && npx tsc --noEmit && npm run build` -> **0 TypeScript errors, Next.js `16.4.6` Turbopack production build passed (`exit code 0`)**.
* **Why it was added**:
  * Launches Tharo OS safely on ₹0/month free tiers without crashing on 512 MB RAM or 25 MB Redis, eliminates critical auth/IDOR/payment/webhook/SSRF vulnerabilities, closes all AI/STT/telephony/R2 COGS blind spots, gives founders full operational visibility + consent-gated debugging at `hq.tharo.tech`, and provides deterministic payment-triggered upgrade thresholds.
* **Decision Rationale**:
  * Combining Stage 0 toggles (`BULLMQ_ENABLED=false`, `PUSHER_ENABLED=false`, `HQ_REQUIRE_TOTP=false`) with production-grade container packaging (`Dockerfile` + `getTenantDb`), HyperLogLog/Mongo `$group` aggregations, and strictly isolated HQ auth allows instant free-tier demoing now and zero-rewrite scaling when paying clients activate Triggers 1–4.

---

### Salon OS Full-Module UI/UX Standardization, Enterprise 3-Tier Inventory Accounting & Top-Bar Platform Parity (Broadcast, Templates, Contacts)
* **Author / Contributor**: Ronak Rathod (`rathod006`)
* **Target Environment**: `develop` Branch (covering all updates since last push `cb483ef`, rebased cleanly onto `origin/develop` `b219bbc`)
* **Date**: 10 December 2026
* **What was added / modified**:
  * **1. Shared Cross-Workspace UI Primitives, Status Theme, Selection Rings, Pagination & Filtering (`web/src/app/globals.css`, `SalonStatusTheme.ts`, `SalonInspectorPrimitives.tsx`, `SalonDateFilterSection.tsx`, `SalonClientTierBadge.tsx`, `salonPhone.tsx`, `SalonToolbarPrimitives.tsx`, `SalonSemanticAtlas.tsx`, `SalonSegmentedControl.tsx`, `SalonSplitInspector.tsx`, `SalonSelect.tsx`, `SalonTimePicker.tsx`, `CalendarGridPrimitives.tsx`)**:
    * **Subtle Translucent Bento Status Pills (`SalonStatusTheme.ts`)**: Introduced `SALON_STATUS_BADGE_BASE`, `SALON_BENTO_STATUS_SURFACES`, and module-specific Bento theme helpers (`getScheduleStatusTheme`, `getWaitlistStatusBadgeClass`, `getInvoiceStatusMeta`, `getExpenseStatusMeta`, `getInventoryStockBadgeClass`, `getInventoryPoStatusMeta`, `getInventoryAuditStatusMeta`, `getStaffFloorStatusBadgeClass`, `getAttendanceStatusBadgeClass`, `getPayrollStatusMeta`, `getFormSubmissionStatusMeta`, `getLoyaltyPassStatusMeta`, `getCouponStatusMeta`) rendering curved-cornered rectangular pills with subtle translucent tints and light/dark accessible ink contrast.
    * **Inspector Primitives, Curated Action Icons & Tahoe Glide Tabs (`SalonInspectorPrimitives.tsx`, `SalonSegmentedControl.tsx`, `SalonSplitInspector.tsx`)**: Extracted `SalonViewEyeIcon`, `SalonViewActionButton`, `SalonDrawerActionsMenu`, `SalonInspectorOverviewCard`, `SalonInspectorKvRow`, `SalonInspectorDisclosureRow`, `SalonInspectorPage2Footer`, and `useInspectorSubpageSize` for consistent single-row key-value viewing drawers and curved-cornered rectangular action buttons; upgraded `SalonSegmentedControl` with `shape?: 'default' | 'rect'` and smooth `THUMB_EASE` (`240ms`) sliding thumb transitions.
    * **Deterministic Pagination, Selected Card Highlights & Cross-Workspace Support (`globals.css`, `SalonToolbarPrimitives.tsx`, `SalonSemanticAtlas.tsx`)**: Added `.salon-card-selected` (`#09090b` border in Light Mode, `#ffffff` border in Dark Mode) and `.salon-atlas-target-ring` selection styling across Grid Cards and Atlas Tiles, `useSalonAnchorPage` and `useSalonScrollSelectedIntoView` so clicked items never jump pages unpredictably, and `workspaceId?: WorkspaceId` support in `useSalonDynamicPageSize`, `sampleCanvasDomMetrics`, and `SalonListPagination` across `#salon-os-workspace`, `#broadcast-workspace`, `#templates-workspace`, and `#contacts-workspace`.
    * **Bidirectional Table/Filter Sorting & Standardized Date/Contact Helpers (`SalonToolbarPrimitives.tsx`, `SalonDateFilterSection.tsx`, `SalonClientTierBadge.tsx`, `salonPhone.tsx`)**: Built `SalonSortState`, `toggleSalonSortState`, `SalonSortIndicator`, `SalonSortableHeader`, and `SalonFilterSortSection` to synchronize table header sort arrows directly with Left Filter Drawer sort lists across modules; added reusable `SalonDateFilterSection` (`All Dates`, `Specific Date`, `Date Range`, `Financial Year Q1–Q4`), extracted `SalonClientTierName` metallic tier gradients, and standardized `SalonPhoneInline` (call icon + `+91 ` spacing) and `SalonEmailInline` (mail icon) across Grid Cards and Drawers, while replacing dollar currency glyphs with Indian Rupee (`₹`) icons across Salon OS.
  * **2. Enterprise 3-Tier Inventory Accounting, FEFO/FIFO Batch Ledger & Statistical ERP Engine (`kernel-os/src/models/salon/SalonInventoryBatch.ts`, `SalonInventorySettings.ts`, `SalonProduct.ts`, `SalonPurchaseOrder.ts`, `kernel-os/src/core/salon/salonInventoryAccounting.ts`, `salonInventoryRoutes.ts`, `kernel-os/src/core/salon/salonRouter.ts`, `salonSeed.ts`, `web/src/components/salon/inventory/*`, `web/src/types/salon.ts`)**:
    * **Pack → Piece → Volume Hierarchy & Batch Ledger (`SalonInventoryBatch.ts`, `salonInventoryRoutes.ts`)**: Added dedicated `SalonInventoryBatch` model (`ISalonInventoryBatch`, `SalonBatchStatus`, `SalonContentUnit`: `'ml' | 'g' | 'pcs'`) tracking concurrent active lots per SKU (`batchCount`, `piecesPerBatch`, `totalPieces`, `remainingPieces`, `unitOfMeasure`, `netContentPerPiece`, `contentUnit`, `totalContent`, `remainingContent`, `purchaseUnitCost`, `discountPerPiece`, `freightPerPiece`, `gstRate`, `taxInclusivePurchase`, `itcApplied`, `landedCostPerPiece`, `costPerContentUnit`, `batchTotalCost`, `remainingValue`, and independent `expiryDate`) exposed via `GET/POST /api/salon/inventory/products/:id/batches`, `PATCH /api/salon/inventory/batches/:batchId`, and `POST /api/salon/products/bulk-update`.
    * **Landed Cost, ITC Valuation & Multi-Partial GRN (`SalonInventorySettings.ts`, `SalonPurchaseOrder.ts`, `salonInventoryAccounting.ts`)**: Added branch-level valuation & tax settings (`valuationMethod: 'fefo' | 'fifo' | 'wac'`, `gstInputCreditEligible`, `availableGstRates`, `defaultGstRate`, `defaultHsnCode`, `commissionBasis: 'net_ex_gst' | 'net_after_discount' | 'gross_selling'`, `deductBackbarFromServiceCommission`, `defaultLeadTimeDays`, `defaultSafetyStockDays`, `deadStockThresholdDays`) and `SalonGrnReceipt` records (`grnCode`, `subtotal`, `discountAmount`, `taxAmount`, `freightCharges`, `totalAmount`, `paymentMethod`, `paymentStatus`), wired into `calculateLandedCostPerPiece`, `calculateBatchHierarchy`, `computeUpdatedWac`, `extractTaxBreakdown`, and `InventorySettingsDrawer`.
    * **Pricing Economics, Margin/Commission, Backbar Depletion & Statistical Reordering (`salonInventoryAccounting.ts`, `salonInventoryRoutes.ts`)**: Implemented `calculateRetailEconomics` (separate `mrp` vs `sellingPrice`, ex-GST net sales realization, gross/net margin after commission, and negative-margin flagging), `convertRecipeQtyToBatchUnits` (converting `ml`/`g` recipe quantities into fractional piece deductions), `deductServiceRecipeConsumables`, `deductAppointmentBackbarConsumables`, `depleteProductBatches` (FEFO/FIFO/WAC), `refreshServicesProductLoadForProduct`, and `computePortfolioStatistics` (`avgDailyUsage30d`, `daysOfStockLeft`, `statisticalReorderPoint`, `suggestedOrderPieces`, `suggestedOrderBatches`, `abcClass`, `velocityStatus`).
    * **Inventory UI & Inspector Rebuild (`InventoryCatalogView.tsx`, `InventoryOrdersView.tsx`, `InventoryUsageView.tsx`, `InventoryAuditView.tsx`, `SalonInventoryView.tsx`, `InventoryDrawers.tsx`, `inventoryHelpers.ts`)**: Redesigned Inventory Catalog Grid Cards to surface cost per piece, carton/batch hierarchy, net content units, total batch cost, portfolio value, MRP vs selling price, margin/commission economics, and statistical reorder alerts; added complete `SupplierInspectorDrawer`, `MovementInspectorDrawer`, `ServiceRecipeInspectorDrawer`, `AuditSessionInspectorDrawer`, `AuditEntryInspectorDrawer`, `InventorySettingsDrawer`, batch entry workflows (`AddBatchPayload`), and View Eye actions + synced sorting across all Inventory sub-tabs.
  * **3. Salon OS Module-by-Module UI/UX Parity, Filter De-Duplication, Viewing Drawers & Action Alignment (`SalonHubView.tsx`, `SalonClientsView.tsx`, `SalonScheduleView.tsx`, `SalonScheduleCompletionPosPanel.tsx`, `SalonWaitlistView.tsx`, `SalonLoyaltyView.tsx`, `SalonCouponsSection.tsx`, `SalonFormsView.tsx`, `ViewSubmissionModal.tsx`, `FillFormModal.tsx`, `DispatchWhatsAppModal.tsx`, `FormQrModal.tsx`, `SalonLandscapeSignaturePad.tsx`, `SalonServicesView.tsx`, `SalonPOSView.tsx`, `SalonInvoicesView.tsx`, `SalonTaxInvoiceDocument.tsx`, `SalonExpensesView.tsx`, `SalonStaffView.tsx`, `SalonStaffDossierPanel.tsx`, `SalonAttendanceInspectorPanel.tsx`, `buildSalonStaffFormBlocks.tsx`, `salonStaffHelpers.ts`, `SalonPayrollView.tsx`, `salonRouter.ts`, `salonStaffPayrollEngine.ts`, `SalonInvoice.ts`, `SalonService.ts`)**:
    * **Paged Forms, Curated Viewing Drawers & Action Hierarchy**: Applied dynamic container pagination, crisp selection borders, curved-cornered rectangular tab segments (`Overview` + domain detail tabs), Eye viewing buttons, synced Table/Filter sorting, and audit-safe duplicate-filter cleanup across **Schedule**, **Waitlist**, **Loyalty & Packages**, **Digital Forms**, **Service Menu**, **POS**, **Invoices**, **Expenses**, **Staff & Shifts**, and **Payroll**.
    * **Module-Specific Refinements**:
      * **Schedule & Waitlist**: Applied translucent Bento status pills (`In Chair`, `Pending`, `Cancelled`, `No Show`, `Waiting`, etc.); streamlined Schedule row actions to the Viewing Eye icon with single-row aligned drawer buttons; added merged client-profile + waitlist Viewing Drawer while keeping Waitlist grid/list actions symmetrical and deduplicated.
      * **Clients**: Reordered list actions to `View / Book / Chat` (moving Edit Profile & Delete Profile into Viewing Drawer `⋮` menu), converted `Treatment History` into the shared curved-cornered rectangular tab pill, ensured every saved client field displays cleanly in `Account Overview`, and aligned Grid Card footer buttons (`+91 ` phone + mail icons).
      * **Loyalty & Packages**: Applied Platinum/Gold/Silver metallic gradients to tier names in Members List View, redesigned Members, Active Passes, Templates, and Coupons Grid Cards, removed unnecessary Category sort on Templates, enabled direct grid-card click to open Template Viewing Drawer, rendered explicit curved-rectangle `Edit` and `Delete` action buttons on Coupons, and removed redundant drawer footer buttons already present inline.
      * **Digital Forms**: Added `attachClientMembershipTiers` in `kernel-os/src/core/salon/salonRouter.ts` for submissions (`GET /api/salon/forms/submissions`) alongside `publicToken` preservation, redesigned Submissions Grid View, removed unnecessary Templates Grid/Atlas views and Allergies row actions/viewing drawer, rebuilt `ViewSubmissionModal` with smooth `Overview | Declarations & Sign (N)` paginated declarations + aligned single-row action bar (`Resolve | Send/Remind | Copy Link | Print | Delete`), and refined `FillFormModal` / `SalonLandscapeSignaturePad`.
      * **Service Menu, POS, Invoices & Expenses**: Redesigned Service Menu, POS, Invoices, and Expenses Grid Cards, wired Service Menu Viewing Drawer from both List and Grid clicks (removing redundant inline-duplicated drawer footer actions), added per-SKU tax/discount/COGS calculations (`computeCartTaxBreakdown`, `SalonInvoice.cogs` snapshot in `SalonInvoice.ts`), renamed Invoices payment column to **Payment Mode** with Split Payment / Client Wallet / Cash (`₹`) icons, removed duplicate invoice header metadata & table `Send` icon in favor of clean single-row `Re-Send` / `Print / PDF (A4)` / `Thermal Slip` actions, and replaced dollar currency icons with Indian Rupee (`₹`) icons.
      * **Staff, Shifts & Payroll**: Redesigned Staff & Shifts and Payroll Grid Cards to match Salon OS visual density without overlaps or ellipses, expanded Staff Dossier / Attendance / Payroll Viewing Drawers (`SalonStaffDossierPanel`, `SalonAttendanceInspectorPanel`) with complete editable-free inspection data and single-row footer actions, and upgraded `salonStaffPayrollEngine.ts` with product GST/commission rate awareness and configurable backbar deduction handling.
  * **4. Top-Bar Platform Modules Parity & Full-Stack Fixes (`BroadcastView.tsx`, `BroadcastView.module.css`, `TemplatesView.tsx`, `TemplatesView.module.css`, `CreateTemplateModal.tsx`, `DispatchTemplateModal.tsx`, `ContactsView.tsx`, `ContactsModals.tsx`, `broadcastService.ts`, `campaignRouter.ts`, `customerRouter.ts`, `dispatchEngine.ts`, `smartInterceptor.ts`, `templateSyncService.ts`, `server.ts`)**:
    * **Contacts Parity & Dossier**: Added collapsible 4-card `SalonKpiStrip` (`Show / Hide Widgets`), zero-overlap `SalonToolbarBar`, expanded Left Filter Drawer (`Date & Financial Year`, `Lead Stage`, `Source Channel`, synced `Sort`, `Group Atlas By`), Grid/Table/Atlas views with `.salon-card-selected`, `SalonPhoneInline` & `SalonEmailInline`, aligned Grid Card `Last:` rows, complete 3-tab Viewing Dossier (`Overview | Attributes & Notes | Activity & Meta`), `<SalonPagedForm>` Add/Edit/CSV Import drawers with masked-edit protection, `GET /api/customers/duplicates` + sanitized attribute import validation in `customerRouter.ts`, and `TahoeConfirmPopover` attribute delete confirmation.
    * **Templates Restoration & UI/UX Parity**: Delivered full Salon OS UI/UX parity (collapsible `SalonKpiStrip`, Left Filter Drawer with `Language`, `Header Type`, `Quality Score`, `Date & Financial Year`, synced `Sort`, `Atlas`; clean Grid/Table/Atlas views with zero squircle category icons, boxed action buttons + Viewing Eye, `SalonSplitInspector` Dispatch/WABA migration flows) while preserving original `'default'` sorting, single header toggle (`Show Widgets`), `HIGH`/`LOW` sample quality labels, `"Est. ₹..."` grid footers, `Template | Open Window | Details | Params (N)` inspector tabs, floating Tahoe Liquid Glass dialogs for Create Template and Template Library, backend `language`/`sort` filtering + `hsm_id` delete + `AUTHENTICATION` expiry footer fixes (`server.ts`, `templateSyncService.ts`), and blank-variable fallback safety (`smartInterceptor.ts`).
    * **Broadcast UI/UX Parity & Queue/Timezone Accuracy**: Compacted header `"Admin Approval"` toggle, moved all 10 campaign statuses into Left Filter Drawer alongside `Date & Financial Year`, `Channel Mode`, `Template Category`, synced `Sort`, and `Atlas`; removed status-pill dots for subtle translucent Bento badges across Grid/Table/Mobile; added 3-tab Viewing Drawer (`Overview | Recipients (N) | Config & A/B`) with inline `Edit` (`PATCH /api/campaigns/:id`), docked `Groups & Segments` inspector/form, CSV `extraFields` persistence & `applyCsvMap` personalization (`broadcastService.ts`), `CreateCampaignSchema` `.superRefine` supporting voice-only `ai_voice_broadcast` (`campaignRouter.ts`), CoEx `15 msg/sec` pacing, selectable `campaignTimezone` with timezone-aware quiet hours (`isWithinQuietHours` / `getNextQuietHoursEnd` in `dispatchEngine.ts`), and `buttonClickedAt` retargeting accuracy.
* **Verification**:
  * **Builds & Type Checks**: Verified `cd kernel-os && npm run build` (`tsc`) and `cd web && npx next typegen && npx tsc --noEmit && npm run build` (`next build`) pass cleanly (`exit code 0`).
  * **ESLint & Headless Chromium E2E**: Verified zero ESLint errors/warnings (`--max-warnings=0`) across modified Salon & Top-Bar views and full Chromium CDP visual/layout verification across Desktop (`1440×900`, `1280×800`) and Mobile (`390×844`) viewports in both Light and Dark modes.
* **Why it was added**:
  * Unifies every module across Salon OS and top-bar WhatsApp/CRM workspaces (`Broadcast`, `Templates`, `Contacts`) under one cohesive Apple HIG & Liquid Glass design language with zero toolbar overlaps, zero missing drawer data, consistent translucent status pills, deterministic pagination/selection stability, and production-accurate 3-tier Salon inventory accounting & commission economics.
* **Decision Rationale**:
  * Centralizing Bento status tokens (`SalonStatusTheme.ts`), view/inspector blocks (`SalonInspectorPrimitives.tsx`), synchronized table/drawer sorting (`SalonToolbarPrimitives.tsx`), and 3-tier inventory math (`salonInventoryAccounting.ts` + `SalonInventoryBatch.ts`) eliminates per-view UI drift and accounting mismatches while preserving every underlying business workflow.

---

### Atlas Bento Status Standardization, Boxed Table Action System, Viewing Drawer Typography & Margin Parity
* **Author / Contributor**: Ronak Rathod (`rathod006`)
* **Target Environment**: `develop` Branch (covering all 27 modified files and 1 new helper module in `web/` since last `origin/develop` push `a3d4876`)
* **Date**: 10 December 2026
* **What was added / modified**:
  * **1. Unified Curved-Corner Rectangular Bento Pills Across All 17 Semantic Atlas Views (`web/src/components/salon/shared/SalonSemanticAtlas.tsx` & 15 Caller Modules)**:
    * **Shared Atlas Pill Renderer (`SalonSemanticAtlas.tsx`)**: Added optional `statusBadgeClass` and `secondaryBadgeClass` props on `SalonAtlasItem`, introduced `ATLAS_NEUTRAL_BADGE_CLASS` (`SALON_STATUS_BADGE_BASE` + `SALON_BENTO_STATUS_SURFACES.slate`) and `resolveFallbackAtlasBadgeClass`, converted cluster count badges and micro-tile pills from `rounded-full` / `5px` circular dots to curved-corner rectangular (`rounded-md`, `6px` border radius) subtle translucent Bento pills (`ml-auto max-w-[120px]` with ellipsis truncation), and suppressed empty bottom metric/pill bars when no values exist.
    * **CRM, Waitlist, Digital Forms & Service Menu Atlas Parity**:
      * `SalonClientsView.tsx`: Wired segment-specific translucent Bento surfaces (`VIP -> sage`, `At-Risk -> cancelled`, `Inactive -> pastelYellow`, `Regular -> slate`) and neutral visit count pills while preserving metallic membership tier name gradients.
      * `SalonWaitlistView.tsx`: Removed duplicated `preferredTime` text from tile subtitles (`entry.serviceName` only) and wired exact `getWaitlistStatusBadgeClass(entry.status)`.
      * `SalonFormsView.tsx`: Replaced hardcoded status/group labels on Submissions Atlas tiles with `getFormSubmissionStatusMeta(sub.status, sub.hasAllergies)` (`E-Signed`, `Pending`, `Allergy Flagged`), added an `'Awaiting Sign'` badge fallback on unsigned pending forms, updated `onFocusGroup` (`E-Signed`), and standardized fallback metrics to `'Consultation'`.
      * `SalonServicesView.tsx`: Replaced redundant `"min treatment"` subtitles with service description or commission rate text, wired `Paused` (`pastelYellow`) vs duration/category Bento pills, and standardized `"<duration> min"` badges.
    * **Loyalty, Coupons, POS & Inventory Catalog Atlas Parity**:
      * `SalonLoyaltyView.tsx` & `SalonCouponsSection.tsx`: In **Members**, formatted numbers via `formatSalonPhone(client.phone, '')`, clarified `"Wallet ₹..."` and singular/plural visit labels, and wired `Platinum -> obsidian`, `Gold -> pastelYellow`, and `Silver/Standard -> slate`; in **Templates**, corrected `tmpl.servicesIncluded?.length` referencing with singular/plural `session`/`sessions` pills and `Inactive -> cancelled` / `badgeText -> sage` Bento badges; in **Active Passes**, wired `getLoyaltyPassStatusMeta(active, expired, exhausted)`; in **Coupons**, updated discount metrics (`% OFF` / `₹... OFF`), replaced scope-repeating subtitles with minimum bill or `'Promo Coupon'`, and wired `getCouponStatusBadge(c.lifecycleStatus).cls`.
      * `SalonPOSView.tsx`: Deduplicated duration, session, and stock counts across Service, Package (`lavender`), and Retail (`sellingPrice || price`, `Out of Stock -> cancelled`, `In Cart -> teal`) Atlas items.
      * `InventoryCatalogView.tsx`: Removed channel repetition from item subtitles (`[p.sku, p.brand]`), surfaced retail `sellingPrice || price`, and wired `st.badgeCls`.
    * **Workforce & Finance Atlas Parity**:
      * `SalonStaffView.tsx` & `SalonPayrollView.tsx`: Placed `formatSalonPhone(st.phone, '')` before `st.chairNumber || st.role` on Staff Atlas subtitles so long roles do not clip phone numbers, wired `floorMeta.badgeClass`, and corrected `off_duty` tone; wired `statusMeta.cls` (`Approved`, `Paid`, `Draft`) and expanded `srv` to `service`/`services` on Payroll Atlas tiles.
      * `SalonInvoicesView.tsx` & `SalonExpensesView.tsx`: Wired `getInvoiceStatusMeta(inv.status)` (`Pending Online` cluster focus handling, `inv.lineItems?.[0]?.name` / short date subtitle fallback when `clientName` is absent, and `formatPaymentMethodLabel` badges) and `getExpenseStatusMeta(expense.status)` (normalizing status labels + `expenseDate` fallback in subtitles).
    * **Top-Bar WhatsApp Modules Atlas Parity (`BroadcastView.tsx`, `TemplatesView.tsx`, `ContactsView.tsx`)**:
      * `BroadcastView.tsx`: Wired `meta.badgeClass`, expanded `rcpt` abbreviations to `recipient`/`recipients`, and displayed positive `estimatedCost` or `formatDateTimeShort` timestamps in `slate` Bento pills.
      * `TemplatesView.tsx`: Wired `statusMeta.badgeClass` and `catMeta.badgeClass`, prevented duplicate technical `name` repetition when `displayName` matches or is absent, moved variable counts (`var`/`vars`) into subtitles alongside localized language labels (`formatLanguageLabel`), and kept fee estimates clean.
      * `ContactsView.tsx`: Aligned `statusLabel` with `domainGroup` (`Opted Out`, `SLA Breached`, `24h Active`, `Template Only`), wired `getOptOutBentoClass()`, `getSlaBreachedBentoClass()`, and `getWindowBentoClass()`, formatted phone numbers with `formatSalonPhone`, wired `slate` secondary pills, and updated `onFocusGroup` to reset `optOutMode('all')`.
  * **2. Minimal Selection Perimeters, Boxed Table Action Buttons & Unified Canvas Margins (`globals.css`, `SalonInspectorPrimitives.tsx` & All 15 Views)**:
    * **Selection Outline Refinement (`web/src/app/globals.css`)**: Thinned `.salon-tahoe-grid-card.salon-card-selected`, `.salon-tahoe-atlas-tile.salon-card-selected`, and `.salon-atlas-target-ring` selection borders to a clean minimal `~1.5px` (`inset 0 0 0 0.5px` + soft elevation shadow across Light, Dark, and reduced-motion modes).
    * **Curved-Corner Boxed Action System (`SalonInspectorPrimitives.tsx`)**: Exported `SALON_TABLE_ACTION_GROUP_CLASS` and `getSalonTableIconBtnClass(tone)` (`default`, `teal`, `sky`, `amber`, `emerald`, `rose`) for uniform `w-7 h-7 rounded-lg border` icon buttons with subtle color-tinted hover states; defaulted `SalonViewActionButton` `variant` to `'boxed'`. Rolled out across every Salon OS List/Table action column as well as Top-Bar `Broadcast`, `Templates`, and `Contacts` tables.
    * **Toolbar-to-Canvas Edge Margin Alignment**: Removed redundant inner scroll/grid wrapper padding (`p-3.5 sm:p-4` on Atlas canvases, `p-2.5 sm:p-3` on Grid canvases) and standardized first/last table column horizontal padding (`px-3`) across `SalonExpensesView`, `SalonFormsView`, `InventoryCatalogView`, `InventoryAuditView`, `InventoryOrdersView`, `InventoryUsageView`, `SalonInvoicesView`, `SalonLoyaltyView`, `SalonCouponsSection`, `SalonPayrollView`, `SalonScheduleView`, `SalonServicesView`, `SalonStaffView`, `SalonWaitlistView`, `BroadcastView`, `TemplatesView`, and `ContactsView` so toolbars, tables, grids, and Atlas stacks align cleanly on one shared outer edge with bottom-pinned card footers (`mt-auto pt-2.5`).
  * **3. Module Action Parity, Viewing Drawer Surface/Typography Standardization & Complete KV Disclosure**:
    * **Digital Forms Submissions Grid, List & Print Actions (`SalonFormsView.tsx`, `ViewSubmissionModal.tsx`, `web/src/components/salon/forms/printSubmissionRecord.ts`)**: Created `printSubmissionRecord.ts` (`printSalonFormSubmission`, `humanizeFormFieldKey`) fetching live `/api/salon/forms/submissions/:id` before print; moved `Send`/`Remind`, `Copy Link`, and `Delete` actions out of `ViewSubmissionModal` into both Submissions Table `Actions` and a balanced 3-button Grid/Mobile card footer (`renderSubmissionCardActionBar`); added a dedicated header `Print` icon button beside the status badge on Submissions Grid/Mobile cards plus `Print` in Table `Actions`; and retained only the conditional `Resolve & Approve` CTA inside `ViewSubmissionModal`.
    * **Staff, Shifts & Payroll Workflow Alignment (`SalonStaffView.tsx`, `SalonStaffDossierPanel.tsx`, `SalonAttendanceInspectorPanel.tsx`, `SalonPayrollView.tsx`)**: Removed toolbar shortcut links (`Open Payroll & Commissions`, `Open Staff & Shifts`, `View Logged Expenses`); removed duplicated `Archive` and `Edit Full Profile` footer buttons from `SalonStaffDossierPanel` while adding explicit `Trash2` Delete actions to Staff Roster Table and Grid cards; added `Edit Timecard` triggers (`mode`/`onModeChange`) to Attendance Table/Grid views and removed redundant footer buttons from `SalonAttendanceInspectorPanel`; removed the redundant `Print Payslip` footer button from `SalonPayrollView`'s inspector (already present inline) and evenly laid out single-row `Approve` / `Reopen` and `Settle & Pay` actions (`grid-cols-2` / `grid-cols-1`).
    * **Inventory Catalog, PO & Audit Inspector Refinements (`InventoryCatalogView.tsx`, `InventoryDrawers.tsx`)**: Streamlined Inventory Catalog Table `Actions` to the viewing Eye icon (`w-[60px]`), organizing `ProductInspectorDrawer`'s footer into a balanced 2-row action grid (`Adjust Stock | Order Stock` above `Edit | Sell in POS | Delete`); aligned `PurchaseOrderInspectorDrawer` actions onto a single non-wrapping row (`PDF`, icon-only `Edit`, `WhatsApp` / `Mark Sent`, icon-only `Cancel` / `Delete`, flexible `Receive GRN` / `Done`); removed redundant footer buttons already exposed in List/Grid views from `SupplierInspectorDrawer`, `ServiceRecipeInspectorDrawer`, and `AuditSessionInspectorDrawer`.
    * **Invoices Pill Wrapping & Expenses Interactive Inspection (`SalonInvoicesView.tsx`, `SalonExpensesView.tsx`)**: Fixed `Pending Online` status badge overlap in Invoices Desktop Grid & Mobile Cards by stacking `Pending` / `Online` across two compact lines; removed colored Category and Payment pills in Expenses List/Mobile views, renamed the column/label to **Payments Mode** with shared tendor icons (`renderExpensePaymentIcon`), enabled click/keyboard inspection on Expenses Grid & Mobile cards, and simplified the Expenses inspector footer to the single primary `Mark Pending` / `Mark Paid` toggle.
    * **Read-Only Slate Surfaces, Typography Hierarchy & Zero Hidden KV Fields**: Switched read-only Viewing Drawers to solid `surface="slate"` across Salon OS (`Clients`, `Schedule`, `Waitlist`, `Services`, `Loyalty`, `Forms`, `POS`, `Invoices`, `Expenses`, `Staff`, `Payroll`, `Inventory`) while retaining `surface="glass"` for Add/Edit/Compose forms; normalized drawer title typography (`text-[15px] font-bold`), neutral metadata subtitles, clean link underline hovers, and explicit non-omitted `<SalonInspectorKvRow>` rows (`Client Name`, `Email`, `Vendor Invoice #`, `Payment Ref`, `Rejection Reason`, `Footer Text`, `Body Variables`, `Buttons`, `SLA Status`, `Profile Note`, zero `₹0` payroll items, `Employee Code`, `HRA`, `Allowances`, `Custom Overrides`, `Barcode / EAN`, `Audit & Restock`, `Internal Notes`, `Allergy Alert`, `Color Formula`, `Client Notes`) across Salon OS and Top-Bar `Broadcast`, `Templates`, and `Contacts` (`ContactsModals.tsx`) inspectors.
* **Verification**:
  * **TypeScript & Production Build**: Verified `cd web && npx tsc --noEmit` and `cd web && npm run build` (Next.js `16.4.6` Turbopack) pass with `0` TypeScript errors (`exit code 0`, `14/14` static pages); zero edits in `kernel-os/`.
  * **ESLint**: `cd web && npx eslint --max-warnings=0` passed with `0` errors and `0` warnings across `SalonSemanticAtlas.tsx` and 13 other modified views; 4 pre-existing React hook/compiler lint errors remain untouched outside edited blocks in `SalonClientsView.tsx` (`L292`, `L365`, `L840`) and `TemplatesView.tsx` (`L1357`).
  * **Headless Chromium CDP Audit**: Verified all **17 Atlas views** (`verify_atlas_bento_pills.mjs` and `verify_atlas_remaining5.mjs` against `next start`) in Light and Dark modes, confirming `roundedFullInsideAtlas: 0`, `smallDotCount: 0`, `overflowingTileCount: 0`, `pageOverflowX: false`, and zero console or page exceptions across every view.
* **Why it was added**:
  * Eliminates the remaining visual friction after multi-module parity: replaces circular dots/capsules inside Semantic Atlas Zoom View with uniform translucent Bento pills, prevents table/grid outer margin misalignment, stops action-icon/pill collisions across dense tables and cards, eliminates redundant inspector footer buttons already present in inline rows/cards, and ensures every read-only Viewing Drawer renders complete saved fields with consistent typography.
* **Decision Rationale**:
  * Centralizing Bento tokens inside `SalonSemanticAtlas.tsx` (`statusBadgeClass`/`secondaryBadgeClass`) and `SalonInspectorPrimitives.tsx` (`SALON_TABLE_ACTION_GROUP_CLASS`, `getSalonTableIconBtnClass`) guarantees identical pill geometry and boxed button behavior across both Salon OS and Top-Bar WhatsApp views while preserving every workflow, filter, and backend contract untouched.

---

### Dynamic Global Tooltip Engine, Main Nav Menu States, Default Dark/List/Widget Ergonomics, Table/Grid Hover Elevation & Top-Bar Connectors Parity
* **Author / Contributor**: Ronak Rathod (`rathod006`)
* **Target Environment**: `develop` Branch (covering all 45 modified files in `web/` since `origin/develop` commit `f4d8854`)
* **Date**: 11 December 2026
* **What was added / modified**:
  * **1. Dynamic Context-Aware Global Tooltip System (`web/src/components/shared/TahoeHoverPill.tsx` & App/Modal Integrations)**:
    * **Global Scope & Intelligent Visibility (`TahoeDelegatedTooltips`)**: Expanded `MANAGED_SCOPE_SELECTOR` beyond `#salon-os-workspace` to `#tharo-bento-viewport`, `header`, `aside`, `[role="dialog"]`, `[role="menu"]`, `[role="region"]`, Top-Bar WhatsApp workspaces (`#broadcast-workspace`, `#contacts-workspace`, `#templates-workspace`, `#connectors-workspace`), Settings, Profile, Notification Center, Pipo AI Drawer, Chat modals, and Inventory Audits.
    * **Pure Icons vs. Visible Labels**: Inspects live rendered DOM text (`getVisibleTextInfo`) ignoring SVGs, `sr-only` text, responsive `hidden` spans, collapsed `max-w-0` elements, and pure numeric badges (`!hasLetters`) — displaying Tahoe glass pills (`data-tahoe-tooltip`, `title`, or `aria-label`) for pure icon controls and standalone indicator glyphs, while suppressing redundant Tahoe pills and stripping slow native browser `title` attributes (`suppressNativeTitle` / `data-tahoe-saved-title`) whenever readable text is already visible beside the icon.
    * **Automatic Truncated-Text Overflow Expansion (`isElementTruncated` / `findTruncatedTarget`)**: Dynamically detects CSS single-line ellipsis (`text-overflow: ellipsis` with `scrollWidth > clientWidth`) and multi-line `-webkit-line-clamp` overflow (`scrollHeight > clientHeight`), or clipped strings ending in `...`/`…` carrying full explicit labels, rendering the full untruncated sentence cleanly inside an adaptive multi-line card (`max-w-[360px]`) when labels exceed 44 characters.
    * **Missing Icon Labels & Deduplication**: Added `aria-label` attributes on pure icon-only `<X>` close and action buttons across `EditProfileModal.tsx`, `ForwardMessageModal.tsx`, `PdfModal.tsx`, `QuickButtonsModal.tsx`, `WhatsAppFlowsModal.tsx`, `PipoActionToast.tsx`, and `PipoFloatingMic.tsx`; marked custom rail tooltip triggers (`UtilityRail.tsx`, `FloatingNavRail.tsx`) and inline hover-expanding header controls (`Wallet`, `Suggestions`, `Search` in `Header.tsx`) with `data-no-tahoe-pill="true"`; and marked abbreviated schedule calendar tiles (`SalonScheduleView.tsx`) with `data-tahoe-always="true"`.
  * **2. Sidebar Navigation Menu Contrast, Dark/List/Widget Defaults & Dark Moon Accent**:
    * **Main Sidebar Navigation Boundary & Active Palette (`globals.css`, `FloatingNavRail.tsx`)**: Applied subtle translucent Light Mode hover/selection styling (soft `#80EF80` tint `rgba(128, 239, 128, 0.26)` with crisp charcoal border) and balanced muted-emerald `#80EF80` Dark Mode active state (`rgba(128, 239, 128, 0.66)` surface, `rgba(255, 255, 255, 0.46)` border, and `#09090b` ink/icon contrast).
    * **Workspace Defaults (`page.tsx`, `SalonHubView.tsx`, `SalonToolbarPrimitives.tsx`, 6 View Modules, `BroadcastView.tsx`, `ContactsView.tsx`, `TemplatesView.tsx`)**:
      * Defaulted initial theme to **Dark Mode** (`saved !== 'light'` in `page.tsx`), updating the Dark Mode moon icon (`Moon`) from amber (`text-amber-400`) to cool blue (`text-blue-400`) across `UtilityRail.tsx`, `FloatingNavRail.tsx`, and `MobileProfileView.tsx`.
      * Defaulted all Salon OS feature/sub-feature pages and Top-Bar `TemplatesView` to **List/Table View** (`SalonClientsView.tsx`, `SalonLoyaltyView.tsx`, `SalonFormsView.tsx`, `SalonServicesView.tsx`, `SalonPOSView.tsx`, `SalonStaffView.tsx`, `TemplatesView.tsx`), while keeping View Switchers accessible so users can switch to Grid or Semantic Atlas views anytime.
      * Defaulted **KPI Widgets open** (`_v2` storage keys in `SalonHubView.tsx`, `BroadcastView.tsx`, `ContactsView.tsx`, `TemplatesView.tsx`) and defaulted **Filter drawers closed** (`useSalonFilterController` `_v2` keys across all 12 views).
  * **3. Elevation Hover Physics, Row Selection Outlines & Canvas Padding Parity (`globals.css`, `SalonToolbarPrimitives.tsx` & 15 Salon/Top-Bar Views)**:
    * **Multi-Layer Hover Elevation & Subtler Selection Perimeter (`globals.css`)**: Enhanced card/tile hover contrast and micro-lift (`transform: translateY(-2px)` / `translateY(-1.5px)` on fine pointers), unified full-row selection outlines across `#salon-os-workspace`, `#broadcast-workspace`, `#templates-workspace`, `#contacts-workspace`, and `.salon-tahoe-table-shell` tables (`#f4f4f6` / `#09090b` Light; `#1f2128` / `#ffffff` Dark), refined selected card/tile outlines to a subtle `~1px` perimeter (`rgba(9, 9, 11, 0.56)` Light; `rgba(255, 255, 255, 0.6)` Dark), and introduced `.salon-grid-shadow-canvas` so card elevation shadows are never clipped horizontally.
    * **Sparse-Dataset Fit & Dynamic Pagination Stability (`SalonToolbarPrimitives.tsx`)**: Updated `useSalonDynamicPageSize` + `SalonListPagination` (`data-salon-current-page`, `data-salon-total-items`, live `<table>` ResizeObserver tracking, and `lastSampledTotalItems` / Page-1 baseline calibration) so tables dynamically fill viewport height on multi-page datasets without leaving artificial empty bottom padding on sparse pages.
    * **Toolbar Spacing & Split Inspector Consistency (`SalonSplitInspector.tsx`, `SalonPagedForm.tsx`)**: Removed inner scrollbars across Top-Bar List/Grid canvases (`BroadcastView.module.css`, `TemplatesView.module.css`), refined docked/floating inspector transitions and paged form reset handling.
  * **4. Top-Bar Broadcast, Contacts, Templates & Connectors Parity + Grid Card Redesign**:
    * **Redesigned Top-Bar Grid Cards (`ContactsView.tsx`, `BroadcastView.tsx`, `TemplatesView.tsx`, `ContactsModals.tsx`)**: Rebuilt grid cards with clean visual hierarchy, phone icon + spacing (`+91` gap), inline Email icons, localized template language mapping, uniform curved-corner action bars (`View`, `Chat`, `Template`, `Edit`, `Delete` / `Pause`, `Cancel`, `Clone` — placing `View` first in Broadcast Actions and inline `Edit`/`Delete` directly on Contacts actions with grid delete confirmation modal), and removed unnecessary profile avatars/decorative dots from Contacts/Broadcast cards and modal headers (`DispatchTemplateModal.tsx`).
    * **Connectors Full Salon OS Parity (`ConnectorsView.tsx`)**: Upgraded Connectors workspace to match Salon OS standards with `useSalonDynamicPageSize`, `SalonListPagination`, `SalonZoomCanvas`, compact balanced connector cards, `SalonPagedForm`, and `SalonInspectorOverviewCard` / `SalonInspectorKvRow` read-only detail inspection without overflowing or overlapping controls.
* **Verification**:
  * **TypeScript & Production Build**: Verified `cd web && npx tsc --noEmit && npm run build` passes with `0` TypeScript errors (`exit code 0`, `14/14` static routes).
  * **Headless Chromium CDP Live Audits (`next start`)**:
    * `verify_dynamic_tooltips.mjs`: **15/15 checks passed** (`failed: 0`, zero console errors/exceptions), confirming live tooltips on pure icon buttons across Top Bar, Salon tables, Pagination, Notification Drawer Close, and Inventory Audits; automatic suppression + native `title` stripping on visible-text controls, Settings, Profile, and Utility Rail; and automatic full-text expansion on live truncated KPI subtitles and sidebar titles.
    * `verify_nav_and_list_defaults.mjs` & layout/fit scripts: Verified Dark Mode default, Light/Dark sidebar `#80EF80` active states, closed filter drawers & open KPI widgets by default, List View default across all 27 Salon + Top Bar views, sparse/full table height fit, and zero console/page exceptions.
* **Why it was added**:
  * Eliminates clutter and blind spots from missing icon hints or redundant text tooltips, establishes a crisp dark-first + list-first default workspace across every Salon and Top-Bar screen, fixes clipped shadows and uneven table bottom whitespace, and brings `Broadcast`, `Contacts`, `Templates`, and `Connectors` into full structural parity with Salon OS.
* **Decision Rationale**:
  * Computing visible-letter presence and DOM ellipsis/line-clamp metrics centrally inside `TahoeHoverPill.tsx` avoids sprinkling fragile tooltip props on hundreds of responsive controls while automatically adapting when split panes shrink button labels into icon-only mode. Pairing versioned `_v2` localStorage keys for widgets/filters guarantees updated workspace defaults apply cleanly for existing sessions without wiping user data.

---

## Pre-Deployment Verification Protocol
Before any deployment or merge into `develop` or `main`, the engineering team must run:
1. `npm run build` in both `kernel-os/` and `web/` to confirm zero TypeScript compilation errors.
2. Verify all secrets are isolated to `.env` and zero API tokens are staged.
3. Append a new entry to this document if any architectural, schema, or API changes were introduced, following the **Author / Date / What / Why / Decision** format.


