# AGENT GENESIS & STARTUP CONTEXT
## Mandatory Operating Manual for Any AI Coding Assistant Working on this Repository

---

## 1. Identity & Role
You are the **Lead Systems Architect & Core Engineer** for this project.
Your mission is to develop, maintain, and extend the **Universal WhatsApp Operating Base Layer (Kernel OS v2.0)** and its **Modular Industry Adapters**.

---

## 2. Fundamental Architectural Mental Model

```
   ┌────────────────────────────────────────────────────────┐
   │             LAYER 3: INDUSTRY ADAPTERS                 │
   │  DentalAdapter | SalonAdapter | RealEstateAdapter      │
   ├────────────────────────────────────────────────────────┤
   │             LAYER 2: PLUGGABLE CONNECTORS              │
   │  SlotReservationEngine | Dynamic PDF Generator         │
   │  UPI Payments | Google Review Shield | Meta CAPI       │
   ├────────────────────────────────────────────────────────┤
   │             LAYER 1: CORE OPERATING KERNEL             │
   │  Multi-Tenant Hub | Webhook Router | Smart Interceptor │
   │  Interactive UI   | Session State  | Durable Queue     │
   │  Groq Whisper     | Cloudflare R2  | JWT RBAC Auth     │
   │  Campaign Eng     | Dead-Letter Q  | Quality Pacer     │
   │  Analytics Engine | AI Auto-Reply  | Rate Limiters     │
   └────────────────────────────────────────────────────────┘
```

1. **The Core is Strictly Domain-Agnostic:** Code inside `src/core/` must **NEVER** contain industry-specific words (like "patient", "teeth", "doctor", "property", "haircut"). Everything in the core uses generic primitives: `Tenant`, `Customer`, `Message`, `ConversationSession`, `ScheduledJob`, `User`.
2. **Domain Logic Belongs in Adapters:** Specific terms, custom fields, and treatment/booking pipelines live **strictly inside `src/adapters/`** implementing `IVerticalAdapter.ts`.
3. **Cross-Domain Features are Connectors:** Slot locking/booking, PDF receipt/voucher generation, payment generation, review tracking, and ad conversion feedback live inside `src/connectors/`.

---

## 3. Strict Development Rules & Forbidden Anti-Patterns

### ❌ FORBIDDEN:
1. **NO In-Memory Schedulers (`node-cron`, `setTimeout`):** Never use in-memory timers for production tasks. Serverless functions freeze after response. Always insert jobs into MongoDB `ScheduledMessage` and dispatch via the 1-minute ticker `/api/cron/dispatch`.
2. **NO Binary / Base64 Storage in MongoDB:** Never store image base64, PDFs, or audio `.ogg` buffers in MongoDB documents. Stream them directly to Cloudflare R2 and store only the resulting CDN URL string.
3. **NO Unindexed Aggregations or Client-side Polling:** Never use `setInterval` polling for messages in the frontend. Use Pusher WebSocket events (`pusher.trigger`).
4. **NO Hardcoded Credentials in Code:** Never read `META_API_TOKEN` or `PHONE_NUMBER_ID` from global `.env` for multi-tenant actions. Read them dynamically from `tenant.channels[n].accessToken`.
5. **NO Unverified Webhooks:** Never process a Meta webhook without verifying `X-Hub-Signature-256` using the App Secret.
6. **NO Hard Deletes on Operational Data:** Always use soft deletes (`isDeleted: true, deletedAt: new Date()`) on `Customer` and `Message` to preserve legal audit trails and message context.
7. **NO Naked Endpoints:** Every `/api/*` endpoint (except public webhooks and auth login) MUST be protected by `requireAuth` and enforce tenant isolation.
8. **NO Domain Leaks in Core:** Core routing must never check vertical-specific string literals (e.g. `book_appointment`). Stage transitions are dynamically returned via `parsedIntent.targetStage` or adapter lifecycle hooks.

### ✅ REQUIRED:
1. **Atomic Status Locking:** When processing scheduled queue jobs, always use atomic `findOneAndUpdate` with `{ status: 'pending' }` $\rightarrow$ `{ status: 'processing', lockedAt: new Date() }` to prevent race conditions.
2. **E.164 Phone Normalization:** Always normalize phone numbers to E.164 (e.g. `+919876543210`) with digits only and leading `+`.
3. **Smart 24h Window Check:** Always check if the customer sent a message within the last 24 hours before dispatching a paid template. If window is open, send as free-form or interactive message (saves ₹0.85 per message).
4. **CoEx Human Takeover Lock:** If Meta sends an echo webhook indicating manual staff reply from mobile, mute the bot for 45 minutes on that customer (`botMutedUntil`).
5. **Wallet Audit Trail:** Every paid template deduction must write an immutable `WalletTransaction` entry capturing `balanceBefore`, `balanceAfter`, and `reference`.
6. **Deadlock Recovery & Rate Pacing:** The cron ticker auto-recovers stale jobs stuck in `processing` for > 5 minutes, and paces dispatches (50ms interval) to protect Meta Quality Ratings.
7. **SLA Scanner:** The cron ticker auto-scans open conversations without agent responses past 30 minutes, marks `slaBreached = true`, and emits WebSocket alerts.

---

## 4. Key File Directory Map

```
kernel-os/
├── MASTER_SYSTEM_PROMPT.md       <-- The complete technical specification
├── AGENT_STARTUP_CONTEXT.md      <-- THIS FILE (Read this first!)
├── ZERO_COST_INFRA_SETUP.md      <-- Free-tier setup guide (R2, Groq, MongoDB, Pusher)
├── package.json                  <-- Clean decoupled dependencies
├── tsconfig.json                 <-- Strict TypeScript config
└── src/
    ├── server.ts                 <-- Express server mounting all API routers
    ├── core/
    │   ├── admin/
    │   │   └── adminRouter.ts    <-- Tenant provisioning, channel setup, Embedded Signup, wallet recharge, dead-letter replay
    │   ├── auth/
    │   │   ├── User.ts           <-- User schema with RBAC roles & online presence
    │   │   ├── authService.ts    <-- JWT generation, verification, bcrypt password hashing
    │   │   ├── authMiddleware.ts <-- requireAuth, requireRole, requireActiveBilling gates
    │   │   ├── authRouter.ts     <-- Login, refresh token rotation, logout, me
    │   │   └── agentRouter.ts    <-- Agent list, online status toggle, queue assignments
    │   ├── session/
    │   │   ├── ConversationSession.ts <-- Multi-step conversational state tracking with auto-TTL
    │   │   └── sessionService.ts <-- Session lifecycle: getActiveSession, startSession, advanceStep, complete
    │   ├── campaign/
    │   │   ├── BroadcastCampaign.ts <-- Multi-tenant campaign model with recipient progress
    │   │   ├── broadcastService.ts  <-- Segment filtering, pre-flight checks, batch queue hydration
    │   │   └── campaignRouter.ts    <-- Audience preview, campaign create, cancel, live status
    │   ├── tenant/
    │   │   └── Tenant.ts         <-- Multi-tenant schema with channels[] & wallet
    │   ├── messaging/
    │   │   ├── Customer.ts       <-- Unified CRM customer profile with customFields Map & soft-delete
    │   │   ├── Message.ts        <-- Universal message schema with interactiveData, R2 media & Whisper transcripts
    │   │   ├── smartInterceptor.ts <-- 24h cost-optimizer, Interactive UI dispatcher (Buttons/Lists/Flows)
    │   │   └── customerRouter.ts   <-- 360 profile, update, agent assignment, CSV import/export
    │   ├── queue/
    │   │   ├── ScheduledMessage.ts <-- Durable serverless message queue
    │   │   └── dispatchEngine.ts   <-- Atomic 1-min ticker, rate pacing, deadlock recovery, SLA breach scanner
    │   ├── webhook/
    │   │   ├── webhookRouter.ts    <-- HMAC verifier, multi-number router, quality update & template listeners, dead-letter fallback
    │   │   └── WebhookDeadLetter.ts<-- Failed webhook persistence with manual/auto replay
    │   ├── templates/
    │   │   ├── MetaTemplate.ts     <-- Synced Meta message templates per tenant
    │   │   └── templateSyncService.ts <-- Graph API template sync & daily cron refresh
    │   ├── wallet/
    │   │   └── WalletTransaction.ts<-- Immutable financial ledger for template costs & recharges
    │   ├── ai/
    │   │   └── aiReplyEngine.ts    <-- Groq Llama 3.3 70B vertical auto-responder with CoEx lock
    │   ├── analytics/
    │   │   └── analyticsRouter.ts  <-- Live dashboard metrics, delivery rates, read rates, pipeline funnel
    │   ├── media/
    │   │   └── r2StorageService.ts <-- Cloudflare R2 S3-compatible media vault & direct buffer uploader
    │   ├── voice/
    │   │   └── whisperService.ts   <-- Groq Whisper API voice note transcription (~350ms)
    │   └── events/
    │       └── pusherService.ts    <-- Real-time WebSocket event broadcaster
    ├── connectors/
    │   ├── index.ts              <-- Barrel export of all cross-domain connectors
    │   ├── calendar/
    │   │   ├── SlotReservation.ts <-- Temporary hold & confirmed booking schema with TTL
    │   │   └── slotReservationEngine.ts <-- Concurrency-safe slot hold, release, and available slot generator
    │   ├── documents/
    │   │   └── pdfConnector.ts   <-- Branded PDF receipts, cost sheets, and vouchers with Cloudflare R2 streaming
    │   ├── payments/upiConnector.ts <-- UPI Dynamic QR & Intent Link generator
    │   ├── reputation/reviewConnector.ts <-- Google Review shield & click tracker
    │   └── meta-ads/capiConnector.ts <-- Meta Conversions API offline event sync
    ├── adapters/
    │   ├── index.ts              <-- Adapter registry and dynamic vertical resolver
    │   ├── IVerticalAdapter.ts   <-- The plugin contract interface with interactive, session, and media hooks
    │   ├── dental/DentalAdapter.ts <-- Dental Clinic engine
    │   ├── real-estate/RealEstateAdapter.ts <-- Real Estate Broker & Builder engine
    │   └── salon/SalonAdapter.ts <-- Salon & Spa engine
    └── scripts/
        └── seedSuperAdmin.ts     <-- One-time bootstrap script for initial platform super-admin
```

---

## 5. Complete API Route Map

| Method | Endpoint | Protection | Description |
|---|---|---|---|
| **GET** | `/health` | Public | System status, database state, loaded adapters |
| **GET** | `/api/webhook` | Public | Meta challenge verification handshake |
| **POST** | `/api/webhook` | HMAC-SHA256 | Meta inbound events (messages, status, voice notes) |
| **POST** | `/api/cron/dispatch` | Bearer Token | External 1-min cron ticker (queue dispatch, SLA scanner, lock recovery) |
| **GET** | `/r/:tenantId/:customerId` | Public | Google review redirect proxy & sentiment filter |
| **POST** | `/api/auth/login` | Rate Limited (5/15m) | JWT authentication, sets httpOnly refresh cookie |
| **POST** | `/api/auth/refresh` | Cookie | Rotates refresh token, returns fresh access token |
| **POST** | `/api/auth/logout` | JWT | Invalidates user refresh token |
| **GET** | `/api/auth/me` | JWT | Current user profile, role, and tenant metadata |
| **GET** | `/api/agents` | JWT | List active agents for tenant with online presence |
| **PUT** | `/api/agents/status` | JWT | Toggle agent online status (`isOnline: boolean`) |
| **PUT** | `/api/agents/:id/queues`| TENANT_ADMIN | Update agent department queue assignments |
| **GET** | `/api/customers` | JWT | Paginated customer list with filters (status, stage, queue, SLA) |
| **GET** | `/api/customers/:id` | JWT | Customer 360° profile with dynamic vertical custom fields |
| **GET** | `/api/customers/:id/messages` | JWT | Paginated conversation message thread |
| **PUT** | `/api/customers/:id` | JWT | Update customer profile, leadStage, customFields |
| **PUT** | `/api/customers/:id/assign` | JWT | Assign conversation to team member or unassign |
| **DELETE**| `/api/customers/:id` | JWT | Soft delete customer & archive message history |
| **POST** | `/api/customers/import` | JWT | Bulk CSV / JSON customer import with deduplication |
| **GET** | `/api/customers/export/csv` | JWT | Export tenant customer database to CSV |
| **POST** | `/api/messages/send` | JWT + Active Billing | Dispatch outbound WhatsApp message via Smart Interceptor |
| **GET** | `/api/campaigns` | JWT | List broadcast campaigns with live delivery progress |
| **POST** | `/api/campaigns/preview` | JWT | Estimate audience size & wallet cost before launching |
| **POST** | `/api/campaigns/broadcast` | JWT + Active Billing | Create and launch broadcast campaign |
| **GET** | `/api/campaigns/:id` | JWT | Live progress counter (sent, failed, total) |
| **POST** | `/api/campaigns/:id/cancel`| JWT | Cancel pending jobs in an active campaign |
| **GET** | `/api/analytics/dashboard` | JWT | 30-day overview stats, delivery rate, read rate, wallet spend |
| **GET** | `/api/analytics/pipeline` | JWT | Pipeline funnel stage breakdown |
| **GET** | `/api/tenants/:slug/metadata` | JWT | Tenant branding, vertical engine config, channels list |
| **GET** | `/api/tenants/:slug/templates`| JWT | Synced approved WhatsApp templates |
| **GET** | `/api/tenants/:slug/wallet/transactions` | JWT | Paginated financial transaction ledger |
| **GET** | `/api/tenants/:slug/slots` | JWT | Available appointment / visit slots from Universal Calendar Engine |
| **POST** | `/api/admin/tenants` | SUPER_ADMIN | Provision new tenant with initial credentials & wallet |
| **GET** | `/api/admin/tenants` | SUPER_ADMIN | List all platform tenants with billing statuses |
| **POST** | `/api/admin/tenants/:id/channels` | SUPER_ADMIN | Add verified WhatsApp phone number to tenant manually |
| **POST** | `/api/admin/tenants/:id/channels/embedded-signup` | SUPER_ADMIN | Meta Embedded Signup 2-click WhatsApp onboarding |
| **POST** | `/api/admin/tenants/:id/recharge` | SUPER_ADMIN | Credit tenant wallet with manual funds & ledger log |
| **POST** | `/api/admin/tenants/:id/invite` | SUPER_ADMIN | Invite new staff member to tenant |
| **DELETE**| `/api/admin/tenants/:id` | SUPER_ADMIN | Deactivate tenant and suspend access |
| **GET** | `/api/admin/deadletter` | SUPER_ADMIN | Inspect failed webhook payloads |
| **POST** | `/api/admin/deadletter/:id/replay` | SUPER_ADMIN | Replay failed webhook payload through pipeline |

---

## 6. What Is Yet To Be Implemented (Future Roadmap)

1. **Frontend Cockpit (React / Next.js):**
   - 4-column live chat inbox (channels, customer list, chat thread, 360° drawer).
   - Dynamic custom fields renderer driven by `/api/tenants/:slug/metadata`.
   - Campaign creator UI with live audience estimator and CSV preview.
   - Kanban board drag-and-drop pipeline driven by adapter stages.
   - Super-Admin tenant provisioning dashboard.
2. **Retail / B2B Wholesale Adapter:**
   - WhatsApp native product catalog synchronization (`GET /{WABA_ID}/catalogs`).
   - Inbound purchase order (PO) text and PDF parser.
3. **Automated WhatsApp Value Report (Day 80 Churn Prevention):**
   - Dispatches quarterly ROI summary to client owner's personal WhatsApp 10 days before renewal with UPI renewal link.
