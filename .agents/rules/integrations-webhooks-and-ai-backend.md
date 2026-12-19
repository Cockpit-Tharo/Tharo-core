---
trigger: model_decision
description: Meta Cloud API v22.0 & CoEx onboarding (conditional Cloud API auto-register, 15 MPS CoEx cap vs 80 MPS Cloud, BSUID/username webhooks), 24h Smart Cost Interceptor, WebhookInbox/DLQ & 4 BullMQ queues, Redis Lua Leaky Bucket, SSE + Pusher + signed outbound webhooks, 6 payment gateways, Telephony, WhatsApp AI Auto-Reply & Pipo v2 orchestrator.
---

# Integrations, Webhooks and AI Backend

> **Section:** Messaging Kernel, Queues & External Integrations
> **Platforms / Scope:** Universal Tharo OS Core (`core/{webhook,messaging,queue,resilience,events,ai,pipo,templates}`, `connectors/{payments,telephony,metaAds}`)

Meta Cloud API v22.0 & CoEx channel architecture, BSUID/username webhook routing, 24h Smart Cost Interceptor, durable webhook ingestion & BullMQ dispatch engine, SSE/Pusher/outbound webhook delivery, payment & telephony connectors, and AI/Pipo orchestration backends.

---

## 1. Meta Cloud API v22.0, CoEx Onboarding & BSUID Webhooks

- **Unified Embedded Signup (`coexOnboardingHelper.ts`, `channelRouter.ts`, `adminRouter.ts` — Commit `38a1951`):**
  - Re-authorizing an existing channel returns HTTP **`200`** cleanly (`201` on fresh create).
  - Auto-registration (`POST /v22.0/{phone_number_id}/register`, `META_CLOUD_API_PIN`) runs **strictly when `detectedMode === 'cloud_api' && status !== 'CONNECTED'`**—NEVER on CoEx Business App channels.
  - CoEx detection: outbound replies sent from physical mobile WhatsApp app (`is_echo: true`) set `customer.botMutedUntil = +45 minutes`. Channel throughput enforces **`15 MPS` cap on CoEx** vs **`80 MPS`+ tier limits on Cloud API** via `LeakyBucketPacerManager` (`LEAKY_BUCKET_LUA`).
- **BSUID & WhatsApp Username Webhooks (`webhookRouter.ts`, `smartInterceptor.ts` — Commit `5085bc7`):**
  - Handles optional-phone contacts (`bsuid`, `parentBsuid`, `whatsappUsername`), ingests Meta `user_id_update` events, and formats outbound Meta Graph payloads conditionally: `...(cleanPhone ? { to: cleanPhone } : { recipient: targetBsuid })`.

---

## 2. 24-Hour Smart Cost Interceptor & Template Sync

- **24-Hour Window Optimization (`smartInterceptor.ts`):**
  - If `hoursSince(customer.lastMessageReceivedAt) < 24 && !forceTemplate`, converts button templates into **free-form text + numbered reply menus** (persisting `pendingNumericMenu` for 24h).
  - **Tiered Free-Window Accounting:** (1) Active 7-day CTWA free entry point -> **`₹0`**; (2) Under WABA `1,000/month` free service cap (atomic UTC month reset) -> **`₹0`**; (3) Over free cap -> Utility overage rate.
  - Closed 24h windows strictly enforce `APPROVED` Meta templates (hard-blocking `PAUSED | REJECTED | PENDING | DISABLED`). Tracks Direct-to-Meta estimated spend (`Wallet` popover + Meta Sync).
  - Meta `131042` / `131031` trips a **5-minute channel circuit breaker**; `190` marks channel `needs_reauth`.
- **Template Sync (`templateSyncService.ts`):** Dual-generates Meta templates + plain-text numbered fallbacks + synchronized `Snippet` records, wrapped in `executeWithMetaBackoff` and unique `{ tenantId, wabaId, name, language }`.

---

## 3. Durable Webhooks, BullMQ Queues, SSE Hub & Outbound Webhooks

- **Inbound Persistence (`webhookDurabilityService.ts`):** Writes raw payload to `WebhookInbox` (14d TTL) **before returning `200 OK`**. Atomic claim (`pending -> processing`, 5m stale-lock recovery, max 5 attempts) transfers exhausted payloads to `WebhookDeadLetter` (7d TTL) for HQ/admin replay.
- **BullMQ + MongoDB Poller (`bullmqQueues.ts`, `dispatchEngine.ts`):** Never use in-memory cron loops for customer sends. Persist to `ScheduledMessage` (`30d` executed TTL) fed by 4 BullMQ queues (`tharo_priority_transactional` [10], `tharo_bulk_broadcast` [5/8], `tharo_inbound_webhooks` [3/8], `tharo_workflow_delays` [10], `3` exp attempts) + fallback fair-share poller (`BATCH_SIZE = 50`, `15` jobs/tenant cap, quiet hours enforcement).
- **SSE + Pusher + Outbound Webhooks (`realtimeEventHub.ts`, `pusherService.ts`, `outboundWebhookService.ts`):**
  - `POST /api/events/ticket` mints 60s single-use hex tickets (Lua `GET+DEL`); `GET /api/events/stream` rejects URL JWTs (`401`), enforces `MAX_SSE_PER_TENANT = 25`, `MAX_SSE_TOTAL = 200`, `64KB` backpressure, `25s` heartbeats, per-socket queue/PII filtering, and Redis instant revoke (`terminateUserTenantStreams`).
  - Outbound webhooks sign `X-Tharo-Signature: sha256=...`, dispatch via pinned-IP `safeHttpClient`, and retry `3x` on `5xx` only (`250ms` exponential backoff).

---

## 4. Payments, Telephony, Auto-Reply AI & Pipo Orchestrator

- **6 Payment Gateways (`Cashfree | Razorpay | Stripe | PhonePe | PayU | UPI`):** Server-verified webhooks (`timingSafeEqual` + clock drift guards + Redis lock + idempotency markers) trigger invoice/booking settlement, binary `pdfConnector` -> R2 receipt WA dispatch, Meta CAPI `Purchase`, Automation engine, and SSE.
- **Telephony (`telephonyRouter.ts`):** Plivo + Twilio fallback (`>= ₹10` balance gate; free inbound WA Calling). Post-call webhooks download audio, transcribe via Groq Whisper, summarize via LLM, debit minutes atomically, and post summary to chat.
- **WhatsApp AI Auto-Reply (`aiReplyEngine.ts`):** Persists debounced coalescing (`0..120s`, max `20` texts) inside `ScheduledMessage` (`jobType: 'ai_auto_reply'`); auto-cancels if staff replies manually (`lastMessageSentAt > scheduledAtMs`). Enforces active billing, `!optOut`, CoEx mute, zero-cost after-hours fallback, conversation cap, BYOK vs Pipo credit debit, `HANDOFF_SENTINEL`, and high-risk claim filtering (`HIGH_RISK_BUYER_REGEX`).
- **Pipo v2 Backend (`pipo/v2/`):** Two-stage Gemini 3.1 Flash-Lite planner + Zod `toolRegistry` + `PipoStagedAction` human-in-the-loop staging, LIFO rollback, and persistent undo across verticals.

> **Current Code Note:** (1) `acquireLock(lockKey, ttlSeconds)` (`redisClient.ts:323`) expects **seconds**, yet 4 callers pass milliseconds (`server.ts:4070` passes `3600_000` -> 41.6d lock; `4098/4116` pass `55_000` -> 15.2h; `supportAuditExporter.ts:153` passes `120_000` -> 33.3h)—always pass small integer **seconds** (`55`, `120`, `3600`). (2) `aiReplyEngine`, `templateSyncService`, `CustomerUnmaskAudit`, and `metaBillingService` still contain direct vertical imports/constants (`INDIA_PMP_ESTIMATE_INR`); extract to adapter hooks & billing rate tables in future verticals.

---

## Related Guidelines

- [upper-bar-communication-suite.md](./upper-bar-communication-suite.md)
- [pipo-ai-drawer-and-system.md](./pipo-ai-drawer-and-system.md)
- [backend-architecture-and-api.md](./backend-architecture-and-api.md)
- [security-auth-and-rbac.md](./security-auth-and-rbac.md)
- [database-schema-and-multitenancy.md](./database-schema-and-multitenancy.md)
