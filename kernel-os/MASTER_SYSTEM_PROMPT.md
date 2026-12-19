# MASTER SYSTEM SPECIFICATION: THARO OS
## Multi-Tenant Vertical Cloud, Pipo AI v2 Silent Copilot, Universal WhatsApp Kernel & Subdomain Architecture

> **Full Modular Single Source of Truth:** See [`../.agents/rules/rules-index.md`](../.agents/rules/rules-index.md) (39 specialized `.md` rules) for exact UI geometry, drawers, governance policy, financial/GST math, and end-to-end security controls.

---

## 1. Executive Summary & Vision

### 1.1 What Tharo OS Is
**Tharo OS** (`tharo.tech`) is a **Zero-Typing Multi-Tenant Vertical Operating System & WhatsApp CRM** built for high-touch Indian and global service verticals:
1. **Healthcare / Dental Clinics** (`clinic.tharo.tech`)
2. **Real Estate Brokerages & Developers** (`realty.tharo.tech`)
3. **Salons, Spas & Wellness Centers** (`salon.tharo.tech`)

### 1.2 The Core Problem & Our Killer USP
* **The Industry Problem:** Competitors (Sell.Do, Cleomitra, TeleCRM, WATI, Doubletick, Dingg) are **"Typing CRMs"**. Staff (receptionists, doctors, real estate agents) must manually click 12 dropdowns and type form fields after every interaction. Result: Staff abandons the CRM, leads go cold, and data entry fails.
* **Our Killer USP — Pipo AI:** An **embedded, in-app silent voice copilot**. Staff simply taps a mic button in the web app, speaks in natural language (Hindi, English, or Hinglish), and Pipo AI parses the domain intent in <200ms, populates vertical schemas, books appointment slots, stages WhatsApp messages, and triggers database mutations. **Zero typing required.**

---

## 2. Fundamental 3-Tier System Architecture

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│               LAYER 3: PLUGGABLE DOMAIN ADAPTERS (`src/adapters/`)                     │
│  ┌──────────────────────┬──────────────────────┬──────────────────────┬──────────────┐ │
│  │ DENTAL ADAPTER       │ SALON & SPA ADAPTER  │ REAL ESTATE ADAPTER  │ RETAIL / B2B │ │
│  │ • Patient EMR & Rx   │ • Stylist Chairs     │ • Unit Inventory     │ • PO Parser  │ │
│  │ • Odontogram Chart   │ • Service Bundles    │ • Site Visit Booking │ • Wholesale  │ │
│  │ • Recall Protocol    │ • Duration Engine    │ • Brochure Dispenser │ • Cart Flow  │ │
│  └──────────────────────┴──────────────────────┴──────────────────────┴──────────────┘ │
├────────────────────────────────────────────────────────────────────────────────────────┤
│               LAYER 2: CROSS-DOMAIN CONNECTORS (`src/connectors/`)                     │
│  ┌──────────────────────┬──────────────────────┬──────────────────────┬──────────────┐ │
│  │ SLOT ENGINE          │ GOOGLE REVIEW SHIELD │ DYNAMIC PDF ENGINE   │ UPI PAYMENT  │ │
│  │ • Atomic Slot Hold   │ • 5-Star Proxy       │ • PDFKit + R2 Stream │ • Dynamic QR │ │
│  │ • Double-Book Guard  │ • Negative Feedback  │ • Branded Invoices/Rx│ • Auto Webhk │ │
│  ├──────────────────────┼──────────────────────┴──────────────────────┴──────────────┤ │
│  │ TELEPHONY & VOICE    │ META MARKETING API, CONVERSIONS (CAPI) & SPEED-TO-LEAD     │ │
│  │ • Twilio Outbound    │ • Instant <5s Lead-to-WhatsApp Greeting                   │ │
│  │ • Free WhatsApp Call │ • Server-Side Conversions API (CAPI) Feedback              │ │
│  │ • Whisper+Sentiment  │ • Graph API Leadgen Form Ingestion                         │ │
│  └──────────────────────┴────────────────────────────────────────────────────────────┘ │
├────────────────────────────────────────────────────────────────────────────────────────┤
│               LAYER 1: THE CORE OPERATING KERNEL (`src/core/`)                         │
│  • Multi-Tenant Webhook Router: Dynamic routing by Meta `metadata.phone_number_id`     │
│  • Multi-Number Channels Hub: 1 to 10+ distinct numbers per business                   │
│  • Smart 24h Window Interceptor: Auto-converts templates to free text (saves ₹0.86/msg)│
│  • Durable Queue & Scheduler: Mongo-backed queue + 1-min ticker (50ms rate pacing)    │
│  • CoEx Conflict Resolver: Detects manual staff phone replies & sets 45-min bot snooze│
│  • Cloudflare R2 Media Vault: 10GB free, $0 egress, solves Meta 30-day media purge     │
│  • Dead-Letter Queue & Auto-Replay: Captures webhook failures for zero data loss       │
│  • Broadcast Campaign Engine: Dynamic segmentation & delay throttling                  │
│  • SLA Breach Scanner: Automated watchdog alerting staff when inquiry responses stall  │
│  • Customer Auto-Reply Bot: Groq Llama 3.3 70B inbound customer auto-responder         │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Pipo AI vs. Customer Telephony: Strict Separation

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                   THARO OS PLATFORM                                    │
├────────────────────────────────────────────────────┬───────────────────────────────────┤
│ 🎙️ PIPO AI: IN-APP SILENT VOICE COPILOT            │ 📞 CUSTOMER TELEPHONY ENGINE      │
│ (Staff Productivity / Task Completer)              │ (External Customer Outreach)      │
├────────────────────────────────────────────────────┼───────────────────────────────────┤
│ • In-app microphone input from staff/doctor/broker │ • Outbound automated reminder calls│
│ • Speech-to-Text (STT): Groq Whisper (<200ms)      │ • Lead qualification voice bots   │
│ • Reasoning: OpenAI GPT-4o-mini structured JSON    │ • Customer dials & IVR routing   │
│ • DOES NOT TALK (Zero TTS / No ElevenLabs cost)    │ • Independent telephony worker   │
│ • DOES NOT CALL ANYONE                             │ • Powered by: Twilio / Exotel     │
│ • Outputs: Form-fills, DB updates, UI toasts       │ • Billing: Direct pass-through    │
│ • Cost: ~5.4 paise per command                     │ • Managed via client credit pack  │
└────────────────────────────────────────────────────┴───────────────────────────────────┘
```

### Pipo AI Task Definitions
1. **Small Tasks (Single Schema Mutation):**
   - *"Add lead Rohit, budget 80 lakhs, looking for 2BHK Whitefield."*
   - *"Book hair spa for Priya with stylist Rahul tomorrow at 5 PM."*
   - **Cost:** ~12s audio (Groq: ₹0.034) + 1k tokens (GPT-4o-mini: ₹0.020) = **~₹0.054 (5.4 Paise)**.
2. **Big / Autonomous Tasks (Multi-Step Agent Workflow):**
   - *"Scan all uncontacted leads from last week's Meta campaign, filter 3BHK interest, draft follow-up WhatsApp templates, and stage broadcast."*
   - **Cost:** MongoDB queries + 3–4 LangGraph agent iterations = **~₹0.18 to ₹0.35 (18–35 Paise)**.

---

## 4. Subdomain & Multi-Tenant Routing (`*.tharo.tech`)

* **Root Domain:** `tharo.tech` (Marketing & Main Portal)
* **Tenant Subdomains:** Dynamic resolution via Vercel Pro Edge Middleware:
  - `realty.tharo.tech` $\rightarrow$ Resolves `tenantSlug: "realty"` $\rightarrow$ Mounts Real Estate Vertical Adapter.
  - `clinic.tharo.tech` $\rightarrow$ Resolves `tenantSlug: "clinic"` $\rightarrow$ Mounts Dental/Clinic Adapter.
  - `salon.tharo.tech` $\rightarrow$ Resolves `tenantSlug: "salon"` $\rightarrow$ Mounts Salon Adapter.
* **Authentication & Zero-Trust Tenant Scoping:** Stateless Jose JWT (`tharo_token`) + Tenant context (`x-tenant-id`). 
  - `enforceTenantScope.ts` middleware scans all request channels (`query.tenantId`, `body.tenantId`, `x-tenant-id`, `params.tenantId`) and strictly matches authenticated `req.user.tenantId` (returns HTTP 403 on mismatch).
  - RBAC: Sensitive operations (CSV exports, template mutations) gated strictly to `TENANT_ADMIN` and `SUPER_ADMIN`.
  - Queue Scoping: Inbound chats and customer lists scoped to agent's `assignedQueues`.
  - Redis Distributed Leaky Bucket: Atomic Lua script (`LEAKY_BUCKET_LUA`) enforces strict 80 msg/sec Meta tier ceilings without lock contention.
  - MongoDB ACID Sessions: Atomic conditional debits (`$inc` + `{ 'wallet.balance': { $gte: amount } }`) eliminate double-spending race conditions.
  - Self-healing retry on 401/403/404 via `api.ts`.

---

## 5. Live Codebase Structure & Inventory

The repository is organized as a monorepo-style dual workspace:

```
tharo-core/
├── kernel-os/                     # Production Node.js / Express Backend
│   ├── src/
│   │   ├── adapters/              # IVerticalAdapter Implementations
│   │   │   ├── DentalAdapter.ts   # EMR, Teeth charting, Treatment plans
│   │   │   ├── RealEstateAdapter.ts # Inventory, site visits, budgets
│   │   │   ├── SalonAdapter.ts    # Stylist chairs, service duration
│   │   │   └── index.ts           # Adapter Registry (getAdapterForTenant)
│   │   ├── connectors/            # Cross-Domain Functional Connectors
│   │   │   ├── slotReservationEngine.ts # Atomic temporary holds
│   │   │   ├── capiConnector.ts   # Meta Conversions API (CAPI)
│   │   │   ├── pdfConnector.ts    # PDFKit dynamic invoice generator
│   │   │   ├── upiConnector.ts    # Dynamic UPI QR generator
│   │   │   └── reviewConnector.ts # Google Review Shield Proxy
│   │   ├── core/                  # Domain-Agnostic Operating Kernel
│   │   │   ├── auth/              # JWT RBAC, agentRouter, authRouter, enforceTenantScope
│   │   │   ├── messaging/         # smartInterceptor, customerRouter
│   │   │   ├── queue/             # dispatchEngine (durable ticker, rate pacer)
│   │   │   ├── resilience/        # Redis Leaky Bucket token pacer & distributed counters
│   │   │   ├── wallet/            # MongoDB ACID transaction sessions & balance ledger
│   │   │   ├── webhook/           # webhookRouter (HMAC-SHA256, deduplication)
│   │   │   └── events/            # pusherService (sub-second UI events)
│   │   ├── models/                # Mongoose Models (Tenant, Customer, Message, etc.)
│   │   └── server.ts              # Express Server Bootstrap
│   └── package.json
│
└── web/                           # Production Next.js 16 (App Router) Frontend
    ├── src/
    │   ├── app/                   # page.tsx, layout.tsx, auto-bootstrap
    │   ├── components/
    │   │   ├── chats/             # ChatsView, CustomerDrawer, SnippetsModal
    │   │   ├── calendar/          # CalendarView (Slot Engine, prefill shortcut)
    │   │   ├── broadcast/         # BroadcastView (Immediate vs Scheduled)
    │   │   ├── segments/          # Legacy alias; replaced by ContactsView (Dynamic filters, CSV export)
    │   │   ├── templates/         # TemplatesView (Meta Template manager)
    │   │   ├── layout/            # Header (Workspace Hub, Adapters Drawer)
    │   │   └── simulator/         # WhatsApp Device Simulator
    │   ├── lib/                   # api.ts (Self-healing token/tenant engine)
    │   └── types/                 # Shared TypeScript interfaces
    └── package.json
```

### 5.1 Frontend Architecture & UI Engine (`web/`)

The frontend is a high-performance **Next.js 16 (App Router)** client running on Turbopack, styled with Vanilla CSS tokens and custom design system primitives:

1. **Root Cockpit & View Switcher (`src/app/page.tsx`):**
   * Acts as the main application shell managing tab views:
     - `'chats'`: 4-column live WhatsApp stream with real-time updates.
     - `'calendar'`: Integrated slot booking engine with dynamic time-grid.
     - `'broadcast'`: Broadcast campaign studio with delay throttling.
     - `'segments'`: Customer segmentation table with multi-tag filtering.
     - `'templates'`: Meta template manager with live device simulator.
   * **Tenant Self-Healing & Auto-Bootstrap:** If a user lands on the app without active credentials or if `localStorage` has a stale tenant token, `page.tsx` invokes `api.bootstrapDemoTenant()` automatically to seed demo accounts and maintain uninterrupted session state.
   * **Non-Blocking Toast System:** Replaces disruptive native browser `alert()` popups across all views with subtle, animated inline toast notices and banner notifications.

2. **Live WhatsApp Inbox (`src/components/chats/ChatsView.tsx`):**
   * **300ms Debounced Search:** Live filter across customer names, phone numbers, and tags without re-render lag.
   * **Last Message Preview:** Each contact row displays a truncated 1-line snippet of the last incoming/outgoing message body, unread count badge, and relative delivery timestamp.
   * **Date Separators:** Chat messages are dynamically grouped into chronological clusters separated by clean date badges (`Today`, `Yesterday`, or formatted calendar date).
   * **Character Counter:** Message composer enforces a 1024-character threshold with visual indicators (turning amber at >900 chars and red at >1020 chars).
   * **Book Slot Shortcut:** Chat header and mobile tray include a 1-click "Book Slot" shortcut that pre-fills customer details and switches to the Calendar view.
   * **360° CRM Drawer (`CustomerDrawer.tsx`):** Slides out to display customer contact info, staff notes, multi-tag selectors, and dynamic custom vertical fields populated via the active vertical adapter.
   * **Snippets & Quick Replies (`SnippetsModal.tsx`):** Modal allowing staff to search, create, and insert canned responses into the composer with one click.

3. **Calendar Engine (`src/components/calendar/CalendarView.tsx`):**
   * Interactive appointment calendar supporting service duration, date selection, doctor/stylist allocation, and customer pre-fills. Displays active customer banner when navigated from a chat.

4. **Broadcast Campaign Studio (`src/components/broadcast/BroadcastView.tsx`):**
   * Audience segmentation selector, WhatsApp template picker with dynamic variable placeholders, and dual execution modes:
     - **Send Immediately:** Fires batch broadcast immediately.
     - **Schedule Ahead:** Delays execution with custom delay selector presets (15m, 30m, 1h, 2h) or custom minute offsets to protect Meta Quality Ratings.

5. **Customer Segments Table (`src/components/segments/SegmentsView.tsx`):**
   * Horizontal-scrolling responsive table (`overflow-auto min-w-[620px]`) with multi-tag filtering, safe tag rendering (preventing object-as-React-child crashes), and one-click CSV export.

6. **Workspace Hub & Vertical Adapters Drawer (`src/components/layout/Header.tsx`):**
   * Workspace Hub drawer showing tenant name, active WhatsApp channels, and Vertical Adapters cards (Dental, Real Estate, Salon, CoEx Bot Engine) with installed/active indicators and an Adapter Framework Info modal.

7. **Client API & Network Resilience (`src/lib/api.ts`):**
   * Centralized Axios client sending `Authorization: Bearer <token>` and `x-tenant-id` on every request.
   * Implements 401/403/404 auto-retry logic that clears expired session tokens and seamlessly re-authenticates.

---

## 6. The 8 Critical Operational Edge Cases & Production Defenses

1. **Meta Webhook Multi-Tenant Routing:** Matches incoming `metadata.phone_number_id` against `Tenant.channels[n].phoneNumberId`.
2. **HMAC-SHA256 Security:** Cryptographically verifies `X-Hub-Signature-256` against `META_APP_SECRET` before processing.
3. **Smart 24h Window Interceptor:** If the customer messaged within 24 hours, converts paid templates to free-form text/media, saving ₹0.86 per message.
4. **CoEx 45-Minute Human Takeover Lock:** Detects staff replies from the physical WhatsApp Business mobile app (`is_echo: true`) and mutes automated bot replies for 45 minutes (`botMutedUntil`).
5. **30-Day Meta Media Purge:** Downloads binary audio/images from Meta Graph API immediately and streams to Cloudflare R2 (`$0 egress`), preventing `410 Gone` errors.
6. **Durable Serverless Queue:** Schedulers insert into MongoDB `ScheduledMessages`; a 1-minute ticker executes atomic `findOneAndUpdate` (`pending` $\rightarrow$ `processing`) to prevent duplicate sends under concurrency.
7. **Webhook Dead-Letter Queue (DLQ):** Failed webhook payloads persist to `WebhookDeadLetter` with 1-click admin replay.
8. **Direct Client Meta Billing:** Clients link their own credit card in Meta Business Suite. Tharo OS incurs **₹0 messaging liability**.

---

## 7. Commercial SaaS Pricing & Packaging Model

*(All prices exclusive of 18% GST • WhatsApp message charges paid directly by client to Meta)*

| Plan | Monthly Price (INR) | Included Staff Seats | Active Contacts | Pipo AI Task Quota | Vertical Adapters & Meta Sync |
|---|---|---|---|---|---|
| **Starter** | **₹2,499 / mo** | 3 Seats | 1,500 | 50 Small + 5 Big Tasks/mo | 1 Vertical Adapter, Read-only Lead Capture |
| **Pro** *(Flagship)* | **₹4,999 / mo** | 6 Seats | 10,000 | 200 Small + 20 Big Tasks/mo | 1 Adapter + Custom Forms, **Instant <5s Meta Lead Sync** |
| **Business** | **₹9,999 / mo** | 15 Seats | 50,000 | 600 Small + 60 Big Tasks/mo | **All Verticals**, Full Meta Ad Launcher & Drip Sequences |
| **Enterprise** | **₹19,999–₹24,999/mo**| Unlimited | Unlimited | Unlimited Small + 150 Big Tasks | Custom ERP Integration, Custom LLM Prompting |

### Pipo Booster Add-on Packs
* **Pipo Mini Booster:** **₹499** (+100 Small Tasks & +10 Big Tasks) $\rightarrow$ *Cost to Tharo: ₹7.50 (98.5% margin)*.
* **Pipo Pro Booster:** **₹999** (+250 Small Tasks & +30 Big Tasks) $\rightarrow$ *Cost to Tharo: ₹19.80 (98.0% margin)*.

### Telephony & Calling Add-on (Prepaid Wallet Architecture)
* **Setup / KYC Fee:** **₹999 + GST** (Waived 100% on Semi-Annual and Annual commitments).
* **Monthly Platform Fee:** **₹0 / mo** (Included free; client pays purely for spoken minutes).
* **Inbound WhatsApp Calling:** **100% Free Forever (₹0.00/min)** worldwide.
* **Outbound PSTN Calling:** Deducted from client's pre-funded wallet (`IN: ₹1.80/min`, `UK: ₹2.80/min`, `SG: ₹5.50/min`, `AE: ₹35/min`).
* **Included Free with Every Call:** Dual-channel audio recording, Groq Whisper transcription (<200ms), and GPT-4o-mini structured summary and sentiment analysis directly appended to CRM notes.

---

## 8. Production Cloud Infrastructure & OpEx

| Component | Provider & Tier | Cost (USD) | Cost (INR @ ₹94.50) | Purpose |
|---|---|---|---|---|
| **Frontend** | Vercel Pro (1–2 Seats) | $20–$40 / mo | ₹1,890–₹3,780 | Wildcard SSL, commercial ToS, Edge Middleware |
| **Backend API** | Render Starter (Always-on) | $7 / mo | ₹662 | Zero cold-starts; guarantees Meta webhook 200 OK |
| **Worker Service** | Render Background Worker | $7 / mo | ₹662 | BullMQ queue processing & scheduled tickers |
| **Database** | MongoDB Atlas Flex $\rightarrow$ M10 | $15–$57 / mo | ₹1,418–₹5,387 | Auto-scaling storage, high connection pooling |
| **State / Cache** | Upstash Redis | $0–$10 / mo | ₹0–₹945 | Rate limiting, distributed locks, presence |
| **Media Storage** | Cloudflare R2 | $0.00 / mo | ₹0 (Under 10GB) | $0 egress bandwidth; eliminates AWS S3 bills |
| **Error Monitoring**| Sentry Free + Telegram Bot | $0.00 / mo | ₹0 | Frontend Sentry free; backend Pino $\rightarrow$ Telegram bot |
| **Pipo AI Engine** | Groq Whisper + GPT-4o-mini | Usage-based | ~₹24–₹165/tenant | Sub-200ms silent voice parsing |

---

## 9. Strict Engineering Rules for AI Assistants

1. **The Core is Strictly Domain-Agnostic:** Code inside `kernel-os/src/core/` must **NEVER** contain vertical-specific terms (e.g. "teeth", "doctor", "property", "haircut"). Everything uses primitives: `Tenant`, `Customer`, `Message`, `ScheduledJob`, `User`.
2. **Domain Logic Belongs in Adapters:** Vertical fields, pipeline stages, and clinical/realty workflows belong **strictly inside `kernel-os/src/adapters/`** implementing `IVerticalAdapter`.
3. **NO In-Memory Schedulers:** Never use `setInterval` or `node-cron` for production tasks. Always insert into MongoDB `ScheduledMessage` and dispatch via `dispatchEngine.ts`.
4. **NO Binary/Base64 in MongoDB:** Never store images, PDFs, or audio buffers in MongoDB documents. Stream them directly to Cloudflare R2 and store the resulting CDN URL.
5. **Pipo AI is Silent (NO TTS):** Never add audio speech synthesis or voice calling logic to Pipo AI. Pipo is strictly Voice-In $\rightarrow$ Silent UI Form/DB Mutation. Customer calling is handled by the separate Telephony gateway.
6. **Soft Deletes Only:** Always set `isDeleted: true, deletedAt: new Date()` on operational collections.
7. **Protect Every Non-Public Endpoint:** Every route (except public Meta webhooks and auth login) must use `requireAuth` and enforce tenant isolation via `req.user.tenantId`.
