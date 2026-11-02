# THARO OS — UNIVERSAL WHATSAPP CRM & VERTICAL KERNEL
## Master Technical Context & Engineering Reference for AI Agents (Claude AI / GPT / Copilot)

This document serves as the single source of truth for AI agents (including Claude AI, Cursor, Anthropic Claude Code) working on the **Tharo OS** (`tharo.tech`) repository. Read this file completely before proposing any architectural changes, writing code, or running commands.

---

## 1. Executive Summary & Core USP

* **What Tharo OS Is:** A high-performance, multi-tenant WhatsApp CRM and vertical operating system for high-touch service industries:
  1. **Healthcare / Dental Clinics** (`clinic.tharo.tech` / `dental`)
  2. **Real Estate Brokerages & Developers** (`realty.tharo.tech` / `real_estate`)
  3. **Salons, Spas & Wellness Centers** (`salon.tharo.tech` / `salon`)
* **The Killer USP — Pipo AI:** An embedded, silent in-app voice copilot for staff. Staff taps a microphone in the web app, speaks naturally (Hindi, English, or Hinglish), and Pipo AI parses domain intent (<200ms) into structured JSON, populating CRM fields, booking calendar slots, and staging WhatsApp dispatches.
* **Strict Rule on Pipo AI:** Pipo is strictly **Voice-In -> Silent UI/DB Mutation**. It **DOES NOT TALK (Zero TTS / No ElevenLabs cost)** and **DOES NOT DIAL CUSTOMERS**. External phone calling is decoupled into a separate telephony engine.

---

## 2. Dual Workspace Monorepo Structure

```
tharo-core/
├── kernel-os/                      # Backend Node.js / Express / MongoDB Engine
│   ├── src/
│   │   ├── adapters/               # Pluggable Industry Domain Adapters (IVerticalAdapter)
│   │   │   ├── IVerticalAdapter.ts # Universal contract interface
│   │   │   ├── dental/             # DentalAdapter.ts (EMR, tooth charting, 6mo recall)
│   │   │   ├── real-estate/        # RealEstateAdapter.ts (BHK, budget, site visit drips)
│   │   │   ├── salon/              # SalonAdapter.ts (Stylist chairs, 30d grooming recall)
│   │   │   └── index.ts            # Adapter Registry (adaptersRegistry, getAdapterForVertical)
│   │   ├── connectors/             # Horizontal Cross-Domain Connectors
│   │   │   ├── calendar/           # slotReservationEngine.ts (atomic 10-min temporary holds)
│   │   │   ├── documents/          # pdfConnector.ts (pure PDF 1.4 binary generation to R2)
│   │   │   ├── payments/           # razorpayConnector.ts, stripeConnector.ts, upiConnector.ts
│   │   │   ├── meta-ads/           # leadAdsIngestor.ts (<5s speed-to-lead), capiConnector.ts
│   │   │   ├── telephony/          # twilioService.ts, whatsAppCallingService.ts, callProcessor.ts
│   │   │   └── reputation/         # reviewConnector.ts (Google 5-star filter proxy /r/:t/:c)
│   │   ├── core/                   # Domain-Agnostic Operating Kernel
│   │   │   ├── auth/               # JWT RBAC, authMiddleware.ts, agentRouter.ts
│   │   │   ├── messaging/          # smartInterceptor.ts, customerRouter.ts, Customer.ts, Message.ts
│   │   │   ├── queue/              # dispatchEngine.ts (1-min atomic ticker), ScheduledMessage.ts
│   │   │   ├── webhook/            # webhookRouter.ts (HMAC-SHA256, deduplication, DLQ)
│   │   │   ├── automation/         # Workflow.ts, workflowRouter.ts
│   │   │   ├── media/              # r2StorageService.ts (Cloudflare R2 vault, $0 egress)
│   │   │   ├── ai/                 # aiReplyEngine.ts (Groq Llama 3.3 70B & OpenAI auto-reply)
│   │   │   ├── voice/              # whisperService.ts (Groq Whisper-large-v3 STT)
│   │   │   ├── tenant/             # Tenant.ts (channels, wallet balance, entitlements)
│   │   │   └── wallet/             # WalletTransaction.ts (immutable ledger)
│   │   └── server.ts               # Express bootstrap, rate limiters, route mounting
│   ├── MASTER_SYSTEM_PROMPT.md     # In-depth architectural specification
│   └── package.json
│
├── web/                            # Frontend Next.js 16 (App Router + Turbopack)
│   ├── src/
│   │   ├── app/                    # page.tsx (central shell), layout.tsx, globals.css
│   │   ├── components/
│   │   │   ├── chats/              # ChatsView.tsx, CustomerDrawer.tsx, SnippetsModal.tsx
│   │   │   ├── connectors/         # ConnectorsView.tsx (Bento Grid Integrations Hub)
│   │   │   ├── calendar/           # CalendarView.tsx (Universal slot calendar engine)
│   │   │   ├── templates/          # TemplatesView.tsx (Meta Template manager + device simulator)
│   │   │   ├── broadcast/          # BroadcastView.tsx (Campaign studio with rate pacing)
│   │   │   ├── segments/           # SegmentsView.tsx (Audience filter table & CSV export)
│   │   │   ├── automation/         # AutomationView.tsx (Visual workflow builder)
│   │   │   ├── simulator/          # SimulatorView.tsx (Webhook simulation console)
│   │   │   └── layout/             # Header.tsx, FloatingNavRail.tsx, CommandSearchModal.tsx
│   │   ├── lib/                    # api.ts (Self-healing resilient API client, tenant header)
│   │   └── types/                  # index.ts (Shared TypeScript interfaces)
│   ├── next.config.ts              # API proxy rewrites /api/* -> http://localhost:5000/api/*
│   └── package.json
│
├── DEPLOYMENT_CHANGELOG.md         # Mandatory changelog (Who/What/Why/Decision)
├── CLAUDE.md                       # This file (AI context guide)
└── README.md                       # High-level repo summary
```

---

## 3. The 6 Critical End-to-End Workflows

### Workflow 1: Outbound Message Dispatch & Smart Cost Interceptor
1. User types in `ChatsView.tsx` and clicks Send, calling `POST /api/messages/send`.
2. `api.ts` attaches `Authorization: Bearer <token>` and `x-tenant-id`.
3. `server.ts` validates tenant isolation via `requireAuth` and `requireActiveBilling`.
4. `smartInterceptor.ts` checks `customer.lastMessageReceivedAt`:
   - **Within 24 Hours (Window OPEN):** Converts message to free-form text/media and sends to Meta Graph API. **Cost: ₹0.00**.
   - **Outside 24 Hours (Window CLOSED):** Requires approved Meta Template. Verifies tenant wallet balance >= ₹0.85, deducts ₹0.85 from `Tenant.wallet.balance`, writes an immutable `WalletTransaction` audit record, and dispatches template.
5. Outbound `Message` document created in MongoDB (`status: 'sent'`).
6. `pusherService.ts` broadcasts `message:new` event to live UI subscribers.

### Workflow 2: Inbound Webhook Ingestion & CoEx Human Takeover Lock
1. Meta Cloud API sends `POST /api/webhook`.
2. `verifyMetaSignature` verifies `X-Hub-Signature-256` HMAC against `META_APP_SECRET`.
3. Server immediately responds `200 OK` (`EVENT_RECEIVED`) to prevent Meta retry loops.
4. `processWebhookPayload` in `webhookRouter.ts`:
   - Resolves tenant and channel by `metadata.phone_number_id`.
   - Checks deduplication on `messageObj.id`.
   - **CoEx Detection:** If `is_echo: true` (staff replied on physical phone WhatsApp app), sets `customer.botMutedUntil = Date.now() + 45 minutes` and creates `coex_mobile_app` message record. Automated AI bot is suppressed.
   - **Media Vaulting:** If audio/image/document, `streamMediaToR2` pipes binary to Cloudflare R2 ($0 egress), preventing Meta's 30-day purge.
   - **Voice Notes:** Groq Whisper (`whisper-large-v3`) transcribes audio into text in <200ms.
   - **Adapter Parsing:** Passes text to active vertical adapter (`IVerticalAdapter.parseInboundIntent`). Updates `customer.leadStage` and `customer.customFields`.
   - **AI Auto-Reply:** If bot is not muted and `tenant.aiConfig.enabled`, invokes `aiReplyEngine.ts` (Groq Llama 3.3 70B) to formulate concise context-aware reply.
   - Broadcasts real-time events (`message:new`, `customer:intent_parsed`).

### Workflow 3: Slot Reservation & Universal Calendar Booking
1. Staff or customer initiates booking (`POST /api/tenants/:slug/slots/reserve`).
2. `holdSlot` in `slotReservationEngine.ts` inspects existing bookings and active holds.
3. If free, creates `SlotReservation` with `status: 'temporary_hold'` and `holdExpiresAt = +10 minutes` (prevents race-condition double-booking).
4. On confirmation, `confirmReservation` sets `status: 'confirmed'`.
5. `sendWhatsAppSmartMessage` sends instant WhatsApp booking confirmation with date, doctor/stylist name, and appointment reference.

### Workflow 4: Pure Binary PDF Generation & Storage
1. Receipt/voucher requested via chat button or adapter completion hook.
2. `pdfConnector.ts` builds clean PDF 1.4 binary data (PostScript stream) with zero headless Chromium overhead.
3. `uploadDirectBufferToR2` uploads buffer directly to Cloudflare R2 bucket.
4. Returns persistent CDN URL; dispatches WhatsApp document message to customer.

### Workflow 5: Telephony & Voice Calling Gateway
1. Staff clicks Call button on customer in `ChatsView.tsx`.
2. `telephonyRouter.ts` checks `Tenant.wallet.balance >= 10.00` and issues browser WebRTC token via `twilioService.ts`.
3. Inbound calls handleable for free via `whatsAppCallingService.ts`.
4. Post-call webhook triggers `callProcessor.ts`: downloads audio, runs Groq Whisper STT, runs GPT-4o-mini structured summary, debits minutes from wallet, and posts clinical/deal summary to customer chat history.

### Workflow 6: Meta Ads Speed-to-Lead & Conversions API (CAPI)
1. Lead submits Facebook/Instagram instant ad form.
2. `leadAdsIngestor.ts` receives webhook, fetches answers from Meta Graph API, finds/creates `Customer` record, and dispatches a personalized WhatsApp greeting in **<5 seconds**.
3. Downstream status changes (e.g. `consultation_booked`, `deal_won`) trigger `capiConnector.ts`, sending hashed conversion telemetry back to Meta server-side to train ad targeting algorithms.

---

## 4. Strict Invariant Rules for AI Agents

1. **The Core is Strictly Domain-Agnostic:** Code inside `kernel-os/src/core/` must **NEVER** contain vertical-specific terms (e.g. "teeth", "molar", "doctor", "property", "haircut", "bhk"). All core logic uses generic primitives: `Tenant`, `Customer`, `Message`, `ScheduledJob`, `User`.
2. **Domain Logic Belongs Exclusively in Adapters:** Vertical-specific custom fields, pipeline stages, intake parsers, and clinical/realty workflows belong inside `kernel-os/src/adapters/` implementing `IVerticalAdapter`.
3. **NO In-Memory Schedulers in Production:** Never use `setInterval` or `node-cron` for customer messaging. Always persist to MongoDB `ScheduledMessage` and dispatch via `dispatchEngine.ts` ticker.
4. **NO Binary/Base64 in MongoDB Documents:** Never store binary audio, PDF, or image buffers in MongoDB. Always stream to Cloudflare R2 (`r2StorageService.ts`) and store only the resulting HTTPS URL.
5. **Pipo AI is Silent (NO Audio Playback):** Never generate audio TTS or voice playback for Pipo AI. Staff look at screens in shared offices; Pipo must silently stage UI changes and database mutations.
6. **Soft Deletes Only:** Operational documents must never be permanently deleted. Set `isDeleted: true, deletedAt: new Date()`.
7. **Protect Non-Public Endpoints:** Every route (except public Meta webhooks `/api/webhook` and auth login `/api/auth/login`) must use `requireAuth` and enforce tenant isolation via `req.user.tenantId`.
8. **MANDATORY Changelog Rule:** Before committing or pushing code, you **MUST** update `DEPLOYMENT_CHANGELOG.md` following the **Who / What / Why / Decision** format.

---

## 5. Development & Runtime Commands

```bash
# Backend (Kernel OS)
cd kernel-os
npm install
npm run dev        # Starts nodemon on port 5000 (auto-spawns embedded MongoDB if needed)
npm run build      # tsc typecheck & compilation to dist/

# Frontend (Web Cockpit)
cd web
npm install
npm run dev        # Starts Next.js 16 with Turbopack on port 3000
npm run build      # Production Next.js build
```

* **Frontend UI:** `http://localhost:3000`
* **Backend Health Check:** `http://localhost:5000/health`
* **Demo Seed Endpoint:** `POST /api/dev/seed-demo`
