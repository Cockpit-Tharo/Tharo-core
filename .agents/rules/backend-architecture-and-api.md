---
trigger: model_decision
description: Universal Express request-to-DB middleware pipeline (incl. enforcePlatformRuntimeStatus before domain routes), 13 exact rate limiters, Zod validation & ReDoS escapeRegex, envelopes & errorTaxonomy Ref:TH-XXXX, bounded pagination, apiClient/BranchContext, HQ Command Center (/api/hq/*, PlatformRuntimeConfig), and R2 zero-Base64 Vault.
---

# Backend Architecture and API

> **Section:** Platform Kernel & API Standards
> **Platforms / Scope:** Universal Tharo OS Core (`kernel-os/src/server.ts`, `core/{hq,resilience,media,analytics}`, `web/src/lib/api.ts`, `web/src/context/BranchContext.tsx`)

Complete Express request-to-DB lifecycle, verified rate limiter matrix, API envelope & error taxonomy contracts, Zod validation & bounded pagination standards, resilient frontend network hydration (`apiClient` / `BranchContext`), HQ runtime control plane (`/api/hq/*`), and Cloudflare R2 object vault rules.

---

## 1. Exact Request-to-DB Middleware Order (`kernel-os/src/server.ts`)

1. **Proxy & Headers (`server.ts:130-154`):** `trust proxy: 1` -> `helmet({ contentSecurityPolicy: false })` -> CORS (`*.tharo.tech` + `ALLOWED_ORIGINS` + dev localhost, `credentials: true`) -> `cookieParser()`.
2. **Raw Body Capture & Tiered JSON Limits (`server.ts:157-187`):** Captures `req.rawBody` for HMAC-SHA256 verification. Body caps: **`25mb`** (`/api/webhook`, `/api/webhooks/whatsapp`), **`5mb`** (bulk/vertical routers: `/api/campaigns`, `/api/customers`, `/api/dental`, `/api/real-estate`, `/api/salon`), **`1mb`** default + URL-encoded forms.
3. **Global Rate Limit & Probes (`server.ts:210, 264-268`):** `globalLimiter` on `/api/` (skips dev & inbound webhook/meta/saas-webhook paths) -> unauthenticated `GET /health` & `/api/health` (`503` if DB/vertical-DB down or shutting down) -> `GET /api/platform/status` (`publicEndpointLimiter`).
4. **Global Platform Kill-Switch (`server.ts:269` -> `enforcePlatformRuntimeStatus`):** Runs **BEFORE all auth and domain routers**. Exempts 15 control paths (`/health`, `/api/health`, `/api/platform/status`, `/api/hq`, `/api/auth/{login,refresh,logout,register,2fa,workspaces,switch-workspace}`, `/api/webhook`, `/api/webhooks`, `/api/meta`, `/api/saas/webhooks`, `/api/cron`). Uses 10s-cached `PlatformRuntimeConfig` to return `503` + `Retry-After` (`300s` maintenance / `180s` read-only / page disabled via 17 route-to-page mappings).
5. **Protected Domain Router Pipeline:**
   1. Route Limiter (`tenantApiLimiter` / `authLimiter` / etc.)
   2. `requireAuth` (`core/auth/authMiddleware.ts`: Bearer HS256 JWT + live `UserSession` DB check [fail-closed `503`] + 45s LRU `User.isActive`, `Tenant.active`, IP allowlist CIDR) + JIT `supportImpersonationMiddleware` (`READ_ONLY` + response redaction)
   3. `enforceTenantScope` (`403 TENANT_ACCESS_DENIED` across query/body/params/header)
   4. `requireTenantEntitlement` (vertical module gating)
   5. Post-response `res.on('finish')` cache invalidator (clears report cache on 2xx/3xx mutations)
   6. `rejectViewerMutations` (`403 VIEWER_READ_ONLY` on non-GET/HEAD/OPTIONS)
   7. Branch Access Guard (pins non-admin operators to assigned `[Branch/Location]`; fail-closed `500`)
   8. Route RBAC (`requireRole`) -> Zod Validation (`escapeRegex` before any `$regex`) -> Domain Service -> `tenantQueryPlugin`-guarded MongoDB -> Idempotent Side Effects -> Realtime Broadcast (`broadcastRealtimeEvent`) & `systemLogService` -> Global 404 / Sentry `>=500` handler.

---

## 2. Verified Rate Limiter Matrix

| Limiter | Source | Window | Prod Cap | Dev Cap | Store / Key | Notes |
|---|---|---|---|---|---|---|
| `globalLimiter` | `server.ts:193` | 15m | `1500` | Bypassed | Memory / IP | Skips webhooks & `/api/saas/webhooks` |
| `authLimiter` | `server.ts:213` | 15m | `5` | `5` | Memory / IP | `/api/auth/login` (`skipSuccessfulRequests: true`) |
| `authRefreshLimiter` | `rateLimiter.ts:311` | 15m | `30` | `300` | Hybrid Redis / IP (`/64` v6) | `/api/auth/refresh` |
| `registerLimiter` | `rateLimiter.ts:295` | 15m | `20` | `120` | Hybrid Redis / IP | Public registration abuse guard |
| `tenantApiLimiter` | `rateLimiter.ts:246` | 1m | `600` | `3000` | Hybrid Redis / JWT `tenantId` | `10,000` for SuperAdmin |
| `webhookLimiter` | `server.ts:221` | 1m | `500` | `500` | Memory / IP | Inbound Meta webhooks |
| `messageLimiter` | `server.ts:228` | 1m | `60` | `60` | Memory / IP | `/api/messages/send` |
| `publicEndpointLimiter` | `rateLimiter.ts:327` | 1m | `60` | `600` | Hybrid Redis / IP | Public booking/forms/pay/status |
| `paymentLinkLimiter` | `rateLimiter.ts:275` | 1m | `15` | `15` | Hybrid Redis / `userId` | Payment link creation |
| `widgetLeadLimiter` | `server.ts:3246` | 1m | `20` | `20` | Memory / IP | Public widget lead form |
| `hqLoginLimiter` | `hqRouter.ts:60` | 15m | `15` | `15` | Memory / IP | HQ founder login |
| `checkAudioTranscriptionRate` | `rateLimiter.ts:361` | 1m | `6` | `6` | Redis Lua + 2000 Map | Per sender phone voice notes |
| `leakyBucketPacer` | `rateLimiter.ts:15` | 1s | Tiered | Tiered | Redis Lua (`LEAKY_BUCKET_LUA`) | `TIER_250`: 5/15; `1K`: 20/50; `10K`: 80/160; `100K`: 250/500; **CoEx hard-capped `15 MPS`** |

---

## 3. Envelopes, Error Taxonomy, Validation, Pagination & Client Hydration

- **Envelopes & Dual Diagnostics (`errorTaxonomy.ts`):** Standardized responses return `{ success: true, ... }` or `{ success: false, error, code? }` (core endpoints `{ error, code? }`). `translateErrorToResolution` emits both `technical` details and jargon-free `clientResolution` (`Ref: TH-XXXX`) covering Meta `131031/131042/131045/131051/131026/132000/131056`, `WALLET_INSUFFICIENT_FUNDS`, Mongo `E11000`, `401`, `LIMIT_FILE_SIZE`, `CIRCUIT_BREAKER_TRIPPED`.
- **Mandatory Validation & Bounded Pagination Standard:**
  - All new API handlers MUST parse inputs through **Zod** schemas and run user search filters through `escapeRegex`.
  - All collection `GET` endpoints MUST enforce bounded pagination (`page`, `limit <= 200`; segment previews `<= 500`) or strict time-windowed ledger caps.
- **Resilient Frontend Network & Branch Hydration (`web/src/lib/api.ts`, `BranchContext.tsx`):**
  - `apiClient` injects `Authorization: Bearer`, `x-active-vertical`, `x-branch-id`, `x-persona-role`, `x-tenant-id`. Deduplicates concurrent `401` token refreshes via single shared `inFlightRefreshPromise -> POST /api/auth/refresh`.
  - `PUBLIC_UNAUTH_PREFIXES` skips silent token bootstrap on public portals (`/privacy`, `/terms`, `/data-deletion`, `/status`, `/login`, `/book`, `/forms/fill`, `/pay`). Active vertical initializes from host (`verticalHostConfig`) or stored tenant metadata (never hardcoded fallback vertical). `inviteStaff` persists staff records to backend staff directory alongside team invite tokens.

---

## 4. HQ Command Center & Cloudflare R2 Vault

- **HQ Control Plane (`/api/hq/*`, `hqRouter.ts`):** Protected by `requireHqAuth`. Exposes 13 endpoints across `PlatformRuntimeConfig` (global/verticals/tenants modes `operational|banner|read_only|maintenance`, announcements, `VERTICAL_PAGE_CATALOG` per-vertical page kills), workspace management (CRUD, entitlements `disabledPages[]`/`readOnlyPages[]`, wallet, invite), and Ops/DLQ replay + single-flight background jobs (`45s` Redis lock returning `409` on concurrent trigger).
- **Cloudflare R2 Vault (`r2StorageService.ts`, `mediaAccessRouter.ts`):** `MAX_MEDIA_BYTES = 25MB`, `5MB` multipart streaming (`queueSize: 1` for 512MB containers), zero Base64 stored in MongoDB. Keys strictly isolate to `tenants/{tenantId}/{subdir}/{yyyy}/{mm}/{uuid}-{safeName}` (`path.basename` + `nosniff` dev disk fallback). Served cleanly via signed URLs (`GET /api/media/signed-url`, `60..3600s`, `$0` egress).

> **Current Code Note:** (1) `salonRouter.ts`, `salonInventoryRoutes.ts`, `salonPolicy.ts`, `hqRouter.ts`, and `paymentsRouter.ts` currently use manual field validation rather than Zod schemas. (2) `15` primary `GET` endpoints in `salonRouter.ts` currently omit server-side `page`/`limit` caps. (3) `server.ts`, `walletService.ts`, and `r2StorageService.ts` still contain legacy imports/constants referencing `salon*` (`branch_sal_calicut`, `salon-receipts`)—abstract into adapter hooks cleanly in new verticals.

---

## Related Guidelines

- [database-schema-and-multitenancy.md](./database-schema-and-multitenancy.md)
- [security-auth-and-rbac.md](./security-auth-and-rbac.md)
- [integrations-webhooks-and-ai-backend.md](./integrations-webhooks-and-ai-backend.md)
- [telemetry-and-analytics.md](./telemetry-and-analytics.md)
