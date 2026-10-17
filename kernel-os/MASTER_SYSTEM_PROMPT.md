# MASTER SYSTEM SPECIFICATION: THE UNIVERSAL WHATSAPP OPERATING BASE LAYER (v2.0)
## Multi-Tenant Kernel, Zero-Cost Serverless Infrastructure, Modular Domain Adapters & AI Command Cockpit

---

## 1. Executive Summary & Vision

### 1.1 The Fundamental Architecture
This system is **NOT** a monolithic vertical CRM. It is a **3-Tier Modular Operating Platform**:

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│               LAYER 3: PLUGGABLE DOMAIN ADAPTERS (Industry Business Logic)             │
│  ┌──────────────────────┬──────────────────────┬──────────────────────┬──────────────┐ │
│  │ DENTAL ADAPTER       │ SALON & SPA ADAPTER  │ REAL ESTATE ADAPTER  │ RETAIL / B2B │ │
│  │ • Patient EMR & Rx   │ • Stylist Chairs     │ • Unit Inventory     │ • PO Parser  │ │
│  │ • Odontogram Chart   │ • Service Bundles    │ • Site Visit Booking │ • Wholesale  │ │
│  │ • Recall Protocol    │ • Duration Engine    │ • Brochure Dispenser │ • Cart Flow  │ │
│  └──────────────────────┴──────────────────────┴──────────────────────┴──────────────┘ │
├────────────────────────────────────────────────────────────────────────────────────────┤
│               LAYER 2: CROSS-DOMAIN CONNECTORS (Functional Extensions)                 │
│  ┌──────────────────────┬──────────────────────┬──────────────────────┬──────────────┐ │
│  │ UPI PAYMENT LINKS    │ GOOGLE REVIEW SHIELD │ CALENDAR ENGINE      │ DYNAMIC PDF  │ │
│  │ • Dynamic QR / Link  │ • Click-proxy        │ • Atomic Slot Hold   │ • R2 Stream  │ │
│  │ • Soundbox Webhooks  │ • Negative Feedback  │ • Double-Book Guard  │ • Receipts/Rx│ │
│  └──────────────────────┴──────────────────────┴──────────────────────┴──────────────┘ │
│  ┌───────────────────────────────────────────────────────────────────────────────────┐ │
│  │ META CONVERSIONS API (CAPI) & SPEED-TO-LEAD ENGINE                                │ │
│  │ • Server-Side Closed Loop CV Events | Instant Speed-to-Lead WhatsApp Greeting     │ │
│  └───────────────────────────────────────────────────────────────────────────────────┘ │
├────────────────────────────────────────────────────────────────────────────────────────┤
│               LAYER 1: THE UNIVERSAL WHATSAPP OPERATING BASE LAYER (Kernel)            │
│  • Multi-Tenant Webhook Router: Dynamic routing by Meta `metadata.phone_number_id`     │
│  • Multi-Number Channels Hub: Support 1 to 10+ distinct numbers per business           │
│  • Interactive UI Dispatcher: Native WhatsApp Buttons (3), List Menus (10), & Flows    │
│  • Conversational Session Machine: Multi-step booking state tracker with Mongo TTL     │
│  • Smart 24h Window Interceptor: Auto-converts templates to free-form text (cuts 60%)  │
│  • Durable Serverless Scheduler: DB-backed queue + 1-minute atomic ticker (100% Free)  │
│  • Meta Quality Guard & Rate Pacer: 50ms batch delay + quality rating webhook listener │
│  • Meta Embedded Signup: 2-click self-serve WABA & channel onboarding endpoint         │
│  • In-App Prepaid Meta Credits Wallet: Pre-flight check preventing provider liability  │
│  • CoEx Conflict Resolver: Detects phone-app replies and applies 45-min bot snooze     │
│  • Groq Whisper Voice Note Engine: 350ms instant auto-transcription for `.ogg` audio   │
│  • Cloudflare R2 Media Vault: 10GB free, $0 egress, solves Meta 30-day purge policy    │
│  • Real-Time Pusher Streams: Replaces database polling with sub-second push events     │
│  • Dead-Letter Queue & Auto-Replay: Captures webhook failures for zero data loss       │
│  • Broadcast Campaign Engine: Audience segmentation, tier throttling & pre-flight math │
│  • SLA Breach Scanner: Automated watchdog alerting staff when inquiry responses stall  │
│  • AI Auto-Reply Engine: Groq Llama 3.3 70B vertical response with CoEx safety guard   │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Zero-Cost ($0.00 / Month) Infrastructure Blueprint

The platform is engineered to run at **literal ₹0 ($0.00 / month) fixed infrastructure cost** for the first 30–50 clients.

| Infrastructure Layer | Technology Used | Free Tier Entitlement | Cost Guardrail Applied |
| :--- | :--- | :--- | :--- |
| **API & Serverless** | Next.js / Node.js Express | 100 GB Bandwidth, Edge Functions | Stateless execution, zero persistent RAM tasks. |
| **Database** | MongoDB Atlas M0 | 512 MB Storage, Shared Cluster | Automated TTL log pruning, zero binary/media storage. |
| **Scheduler Engine** | cron-job.org + CF Workers | Unlimited 1-minute HTTP pings | Atomic DB `findOneAndUpdate` locking. |
| **Real-Time WebSockets**| Pusher Channels | 200,000 messages / day, 100 conn | Event batching, presence channels. |
| **Media Preservation** | Cloudflare R2 | 10 GB Storage, $0 Egress Bandwidth | S3 API, persistent public CDN URLs. |
| **Voice Transcription** | Groq Cloud (Whisper v3) | 7,200 seconds / day (~2 hrs audio)| Auto-transcribes `.ogg` voice notes in ~350ms. |
| **AI Intelligence / LLM**| Groq Cloud (Llama 3.3 70B)| 14,400 requests / day, 30 req/min | Structured function calling & intent classification. |
| **Session & Auth** | Jose Stateless JWT | Unlimited (stored in HTTP-only cookie)| Zero external auth service fees (No Clerk/Auth0). |

---

## 3. The 8 Critical Operational Edge Cases & Production Defenses

### Edge Case 1: Meta Webhook Multi-Tenant Routing
* **Problem:** Standard webhooks assume a single business. When multiple clients or multiple branch numbers receive messages on the same webhook endpoint, how is the tenant resolved?
* **Solution:** Meta sends `entry[0].changes[0].value.metadata.phone_number_id`. The router queries:
  ```typescript
  const tenant = await Tenant.findOne({ "channels.phoneNumberId": phoneNumberId });
  const channel = tenant.channels.find(c => c.phoneNumberId === phoneNumberId);
  ```
  This immediately isolates the exact business, specific branch location, and channel credentials.

### Edge Case 2: Security — Meta HMAC-SHA256 Raw-Body Verification
* **Problem:** Anyone can send fake HTTP POST requests to `/api/webhook` to inject fraudulent leads or corrupt appointment states.
* **Solution:** Verify the `X-Hub-Signature-256` header on incoming POST requests against `crypto.createHmac('sha256', META_APP_SECRET).update(rawBody).digest('hex')`. Reject with `403 Forbidden` if mismatch.

### Edge Case 3: Smart 24-Hour Window Cost Optimization
* **Problem:** Meta charges up to ₹0.85 per outbound marketing template. If a customer sent a message within the last 24 hours, WhatsApp allows **free-form text, images, and audio at ₹0 cost**.
* **Solution:** Before dispatching an outbound template, check:
  ```typescript
  const is24hWindowOpen = customer.lastMessageReceivedAt && 
    (Date.now() - new Date(customer.lastMessageReceivedAt).getTime()) < (24 * 60 * 60 * 1000);
  ```
  If `is24hWindowOpen === true` and the template has no interactive buttons, the interceptor converts the template to a standard text/media payload, saving the business 100% of the Meta fee.

### Edge Case 4: The Coexistence (CoEx) 45-Minute Human Takeover Lock
* **Problem:** If clinic or office staff reply directly from the physical WhatsApp Business mobile app, an AI bot might reply at the same time, confusing the customer with double responses.
* **Solution:** Detect Meta's "Echo" webhook (`is_echo: true`).
  1. Set `customer.botMutedUntil = new Date(Date.now() + 45 * 60 * 1000)`.
  2. The bot suppresses all automated replies until the timer expires or staff clicks `[Resume Bot]`.

### Edge Case 5: The 30-Day Meta Media Purge
* **Problem:** Meta deletes customer WhatsApp voice notes, images, and documents from its CDN after 30 days. Opening an X-ray or invoice after 35 days returns `410 Gone`.
* **Solution:** When an incoming message has `type: 'image' | 'audio' | 'document'`:
  1. Webhook downloads binary stream from `https://graph.facebook.com/v22.0/${mediaId}`.
  2. Streams directly to Cloudflare R2 bucket (`/tenants/${tenantId}/${mediaId}.ext`).
  3. Saves the persistent Cloudflare CDN URL in `Message.mediaUrl`.

### Edge Case 6: Serverless Scheduled Message Engine (Zero Lost Cron Jobs)
* **Problem:** In-memory `node-cron` or `setInterval` fails on serverless (Vercel) because execution containers freeze after returning responses.
* **Solution:** Durable MongoDB queue + External 1-minute ticker.
  - Schedulers insert into `ScheduledMessages` collection with status `'pending'`.
  - Every 1 minute, `cron-job.org` sends a signed ping to `/api/cron/dispatch`.
  - The worker uses atomic `findOneAndUpdate` with `{ status: 'pending' }` $\rightarrow$ `{ status: 'processing', lockedAt: new Date() }` to prevent double-firing under concurrency.

### Edge Case 7: Webhook Dead-Letter Queue & Zero Data Loss
* **Problem:** If MongoDB Atlas experiences a temporary replica election or network hiccup during a Meta webhook burst, messages are dropped silently.
* **Solution:** Wrap inbound ingestion in a fail-safe catch block that persists the raw payload and headers to `WebhookDeadLetter`. Admin API provides `POST /api/admin/deadletter/:id/replay` for 1-click historical replay.

### Edge Case 8: Prepaid Wallet Protection & Financial Ledger
* **Problem:** If a client launches a 5,000-recipient broadcast without paying Meta, the software provider's registered credit card is charged ₹4,250, causing severe cashflow drain.
* **Solution:** Pre-flight campaign validation verifies `tenant.wallet.balance >= (recipientCount * 0.85)`. Every deduction writes an immutable `WalletTransaction` record.

---

## 4. The Domain Adapter Architecture (`IVerticalAdapter`)

Every industry-specific CRM engine plugs into the base layer through this contract:

```typescript
export interface IVerticalAdapter {
  readonly verticalId: 'dental' | 'salon' | 'real_estate' | 'retail' | 'general';
  readonly displayName: string;

  // 1. Dynamic custom fields rendered in the 360° CRM Drawer
  getCustomFieldDefinitions(): ICustomFieldDefinition[];

  // 2. Dynamic Kanban Pipeline stages rendered in the Pipeline View
  getPipelineStages(): IPipelineStageDefinition[];

  // 3. Domain event hook when a visit/service/deal is closed
  onServiceCompleted(tenantId: string, customerId: string, serviceData: any): Promise<void>;

  // 4. Inbound AI intent classifier & entity extractor
  parseInboundIntent(text: string, context?: any): Promise<IIntentParseResult>;

  // 5. Interactive UI button / list / flow selection hook
  onInteractiveReply?(params: { tenantId: string; customerId: string; actionId: string; title: string; payload?: any; session?: any }): Promise<void | IIntentParseResult>;

  // 6. Conversational Flow Step Hook: Advances a multi-step session state machine
  onSessionStep?(params: { session: any; input: { text?: string; actionId?: string; payload?: any }; customer: any; tenant: any }): Promise<{ nextStep?: string; complete?: boolean; reply?: any }>;

  // 7. Stage Lifecycle Hook: Triggered when a customer transitions between pipeline stages
  onStageChanged?(params: { tenantId: string; customerId: string; fromStage: string; toStage: string }): Promise<void>;

  // 8. Media Intake Hook: Triggered when customer sends an image, document, or video
  onMediaReceived?(params: { tenantId: string; customerId: string; mediaType: string; mediaUrl: string; mimeType?: string; caption?: string }): Promise<void>;
}
```

---

## 5. Meta Marketing API & Conversions API (CAPI) Closed Loop

The CRM connects directly to Meta's advertising ecosystem:
1. **Lead Ads Webhook (`leadgen`):** Captures leads in < 2 seconds $\rightarrow$ dispatches instant WhatsApp speed-to-lead greeting in < 10 seconds.
2. **Conversions API (CAPI):** When a deal/appointment status changes to `Completed` or `Won`, the backend fires a server-side event to Meta's Pixel (`Purchase` or `Schedule`). Meta's ad algorithm optimizes for real buyers, reducing CPL by 25–40%.
3. **Micro-Ads Launcher UI:** A simplified 3-click campaign launcher inside the CRM that bypasses Meta's bloated Ads Manager.

---

## 6. Comprehensive Inventory of What Is Implemented vs. What Remains

### ✅ Fully Implemented in Backend Kernel (Production Grade):
- [x] Multi-Tenant Schema with multi-number WhatsApp channels & prepaid wallet (`Tenant.ts`)
- [x] Customer CRM Schema with customFields Map, soft-delete, and tags (`Customer.ts`)
- [x] Message Schema with interactiveData, Cloudflare R2 media vault and Groq Whisper transcription (`Message.ts`)
- [x] Webhook Router with HMAC-SHA256 signature verification & deduplication (`webhookRouter.ts`)
- [x] Webhook Dead-Letter Queue with manual and automated replay (`WebhookDeadLetter.ts`)
- [x] Meta Quality Rating Listener (`phone_number_quality_update`) & Template Status Webhooks (`webhookRouter.ts`)
- [x] Conversational State Machine & Multi-Step Session Engine (`ConversationSession.ts`, `sessionService.ts`)
- [x] Interactive WhatsApp UI Engine: Buttons (3), List Menus (10), & Flows (`smartInterceptor.ts`, `webhookRouter.ts`)
- [x] Universal Calendar & Slot-Reservation Connector with atomic temporary holds (`SlotReservation.ts`, `slotReservationEngine.ts`)
- [x] Dynamic Branded PDF Generation & Direct R2 Storage Connector (`pdfConnector.ts`, `r2StorageService.ts`)
- [x] Meta Embedded Signup 2-Click Channel Onboarding Endpoint (`adminRouter.ts`)
- [x] Domain Adapter Intent Orchestration with conversational memory context & lifecycle hooks (`webhookRouter.ts`)
- [x] Smart 24-Hour Interceptor with automatic free-form cost optimization (`smartInterceptor.ts`)
- [x] Wallet Transaction Ledger recording all deductions and admin recharges (`WalletTransaction.ts`)
- [x] Durable Serverless Queue Engine with atomic locks, rate pacing (50ms), and deadlock recovery (`dispatchEngine.ts`)
- [x] Automated SLA Breach Scanner alerting staff when open chats stall > 30 mins (`dispatchEngine.ts`)
- [x] 24-Hour Service Window Auto-Expiry marking stale chats as expired (`dispatchEngine.ts`)
- [x] JWT RBAC Authentication & Refresh Token Rotation (`User.ts`, `authService.ts`, `authMiddleware.ts`, `authRouter.ts`)
- [x] Agent Presence & Routing Management (`agentRouter.ts`)
- [x] Customer CRM APIs with CSV bulk import/export, 360 profile, and soft delete (`customerRouter.ts`)
- [x] Broadcast Campaign Engine with audience segmentation and tier throttles (`broadcastService.ts`, `campaignRouter.ts`)
- [x] Meta Template Sync Service with automated daily Graph API refresh (`MetaTemplate.ts`, `templateSyncService.ts`)
- [x] Groq Llama 3.3 70B AI Auto-Reply Engine with CoEx human-takeover lock (`aiReplyEngine.ts`)
- [x] Live Analytics & Reporting Dashboard Metrics (`analyticsRouter.ts`)
- [x] Super-Admin Provisioning & Tenant Management Router (`adminRouter.ts`)
- [x] Pluggable Vertical Adapters for Dental, Real Estate, and Salon (`DentalAdapter.ts`, `RealEstateAdapter.ts`, `SalonAdapter.ts`, `adapters/index.ts`)
- [x] UPI QR Code Connector & Google Review Shield Proxy (`upiConnector.ts`, `reviewConnector.ts`)
- [x] Meta Conversions API (CAPI) Server-Side Connector (`capiConnector.ts`)
- [x] Production Express Bootstrap with Rate Limiters & Security Headers (`server.ts`)
- [x] One-time Super-Admin Seeder (`seedSuperAdmin.ts`)

---

### 🚀 What Is Yet To Be Implemented (Upcoming Product Sprints):

#### 1. React / Next.js Frontend Command Cockpit
- **4-Column Live WhatsApp Inbox:**
  - Column 1: Multi-number channel switcher and department queues.
  - Column 2: Customer conversation list with unread badges, SLA countdown, and search.
  - Column 3: Active message stream with voice note player, transcript chips, and quick-reply bar.
  - Column 4: 360° CRM Drawer dynamically rendered from `/api/tenants/:slug/metadata`.
- **Kanban Pipeline Board:** Drag-and-drop deals/patients across stages with automatic WhatsApp template triggers.
- **Broadcast Campaign Studio:** Step-by-step wizard (Segment filter $\rightarrow$ Template picker with live preview $\rightarrow$ Wallet cost calculation $\rightarrow$ Schedule).
- **Super-Admin Cockpit:** Tenant onboarding wizard, channel registration modal, and wallet recharge panel.

#### 2. Retail & B2B Wholesale Domain Adapter (`RetailAdapter.ts`)
- Native WhatsApp Product Catalog synchronization (`GET /{WABA_ID}/catalogs`).
- Inbound Purchase Order (PO) parser extracting SKU numbers, quantities, and delivery addresses from WhatsApp chat text and PDF attachments.

#### 3. Automated WhatsApp Value Report (Day-80 Churn Defense)
- Automated quarterly ROI digest dispatched directly to the clinic/business owner's personal WhatsApp 10 days before subscription renewal.
- Summarizes total reminders dispatched, no-shows prevented, and Google reviews earned, with a 1-click UPI renewal link.

#### 4. Automated Gateway Recharging (Razorpay / Cashfree)
- Self-serve wallet recharge webhook so clients can top up their Meta messaging credits without manual admin intervention.
