# THARO OS — FULL SYSTEM WORKFLOW & API MAP
## Deep Technical Reference for AI Coding Agents

This document provides a comprehensive code-level reference mapping user interactions, API endpoints, backend services, database collections, and background jobs.

---

## 1. Complete Architecture Map

```
CLIENT (Browser)                 BACKEND (Node/Express)                EXTERNAL SERVICES
================                 ======================                =================
Next.js 16 App Router            kernel-os (Port 5000)
---------------------            ---------------------
web/src/app/page.tsx   ──/api/*─► server.ts
  ├─ ChatsView.tsx                ├─ authRouter.ts            ──► Stateless Jose JWT
  ├─ ConnectorsView.tsx           ├─ webhookRouter.ts         ◄── Meta Cloud API (Webhooks)
  ├─ CalendarView.tsx             ├─ smartInterceptor.ts      ──► Meta Graph API (v22.0)
  ├─ TemplatesView.tsx            ├─ dispatchEngine.ts        ◄── cron-job.org / Cloudflare Ticker
  ├─ BroadcastView.tsx            ├─ r2StorageService.ts      ──► Cloudflare R2 ($0 egress)
  ├─ SegmentsView.tsx             ├─ whisperService.ts        ──► Groq Whisper API (<200ms)
  ├─ AutomationView.tsx           ├─ aiReplyEngine.ts         ──► Groq Llama 3.3 70B / OpenAI
  └─ CustomerDrawer.tsx           ├─ slotReservationEngine   ──► Mongo temporary_hold lock
                                  ├─ pdfConnector.ts          ──► Pure PDF 1.4 binary buffer
                                  ├─ upiConnector.ts          ──► NPCI UPI Intent & QR
                                  ├─ twilioService.ts         ──► Twilio WebRTC Voice
                                  ├─ razorpayConnector.ts     ──► Razorpay Payment Links
                                  └─ leadAdsIngestor.ts       ◄── Meta Instant Lead Ads
```

---

## 2. API Endpoint & Handler Catalog

| Method | Route | Controller / Handler | Purpose |
|---|---|---|---|
| `GET` | `/health` | `server.ts` | Backend health check & active vertical adapters list |
| `GET` | `/api/webhook` | `verifyWebhook` | Meta Webhook challenge verification (`hub.challenge`) |
| `POST` | `/api/webhook` | `verifyMetaSignature` + `handleIncomingWebhook` | Cryptographic HMAC ingestion of inbound messages & statuses |
| `POST` | `/api/messages/send` | `sendWhatsAppSmartMessage` | Outbound message dispatch via 24h cost interceptor |
| `POST` | `/api/cron/dispatch` | `handleCronDispatch` | 1-min queue ticker for scheduled jobs, SLA breaches, & window expiry |
| `GET` | `/api/customers` | `customerRouter.ts` | Filtered contact search with debounced text & queue tags |
| `GET` | `/api/customers/:id/messages` | `customerRouter.ts` | Chronological conversation thread with date markers |
| `POST` | `/api/customers/:id/notes` | `customerRouter.ts` | Internal staff team notes (yellow bubbles) |
| `GET` | `/api/tenants/:slug/metadata` | `server.ts` | Tenant profile, active channels, custom fields, and pipeline stages |
| `GET` | `/api/tenants/:slug/templates` | `templateSyncService.ts` | Meta templates list with approval status & categories |
| `POST` | `/api/tenants/:slug/templates` | `server.ts` | Creates/updates template in sandbox/Meta |
| `GET` | `/api/tenants/:slug/slots` | `getAvailableSlots` | Generates open calendar time-grid for doctor/chair resource |
| `POST` | `/api/tenants/:slug/slots/reserve` | `holdSlot` + `confirmReservation` | Atomic temporary hold -> confirmed booking + WhatsApp confirmation |
| `POST` | `/api/telephony/token` | `telephonyRouter.ts` | Issues WebRTC browser calling token via Twilio |
| `POST` | `/api/telephony/webhook/call-status` | `callProcessor.ts` | Receives call recording, runs Whisper STT & GPT summary |
| `POST` | `/api/connectors/meta-ads/webhook` | `leadAdsIngestor.ts` | Ingests Facebook/IG lead ad and fires <5s greeting |
| `POST` | `/api/campaigns/broadcast` | `broadcastService.ts` | Stages bulk WhatsApp broadcast with 50ms rate pacing |
| `GET` | `/api/dev/demo-token` | `devRouter.ts` | Instant dev JWT token for local testing |
| `POST` | `/api/dev/seed-demo` | `devRouter.ts` | 1-Click environment bootstrap (tenant, leads, templates) |

---

## 3. Database Schema Reference (MongoDB Models)

### `Tenant` (`kernel-os/src/core/tenant/Tenant.ts`)
* `slug`: Subdomain routing key (`clinic`, `realty`, `salon`).
* `vertical`: Active industry adapter (`dental`, `clinic`, `real_estate`, `salon`, `general`).
* `channels[]`: Array of registered Meta numbers (`phoneNumberId`, `wabaId`, `displayPhoneNumber`, `qualityRating`, `accessToken`).
* `wallet`: Prepaid balance in INR (`balance`, `thresholdAlertPaise`).
* `settings`: `humanTakeoverMuteMinutes` (45 min CoEx lock), `businessHours`, `slaThresholdMinutes`.
* `aiConfig`: LLM provider (`groq`, `openai`, `custom`), `model`, `knowledgeBaseText`, `systemPromptOverride`.

### `Customer` (`kernel-os/src/core/messaging/Customer.ts`)
* `tenantId`: Organization ownership.
* `phone`: Normalized E.164 phone string (`+919876543210`).
* `chatStatus`: `'open' | 'awaiting_reply' | 'resolved' | 'expired'`.
* `leadStage`: Adapter-driven pipeline stage (e.g. `new_lead`, `consultation_booked`, `deal_won`).
* `botMutedUntil`: Timestamp when CoEx human takeover lock expires.
* `lastMessageReceivedAt`: Timestamp used by 24h cost interceptor.
* `customFields`: Dynamic Map containing vertical entities (e.g. `toothNumber`, `budgetRange`, `stylist`).
* `slaBreached`: Boolean flagged by ticker if message unanswered for >30 minutes.

### `Message` (`kernel-os/src/core/messaging/Message.ts`)
* `senderType`: `'customer' | 'agent' | 'bot' | 'system' | 'coex_mobile_app'`.
* `direction`: `'inbound' | 'outbound'`.
* `isInternalNote`: Boolean (renders private staff notes in yellow).
* `messageType`: `'text' | 'image' | 'document' | 'audio' | 'video' | 'template' | 'interactive'`.
* `mediaUrl`: Persistent Cloudflare R2 CDN URL.
* `transcription`: Text transcribed from audio voice notes via Groq Whisper.
* `whatsappMessageId`: Meta graph WAMID for deduplication.

### `ScheduledMessage` (`kernel-os/src/core/queue/ScheduledMessage.ts`)
* `status`: `'pending' | 'processing' | 'sent' | 'failed' | 'cancelled'`.
* `scheduledAt`: Target dispatch timestamp.
* `lockedAt`: Used for atomic locks and 5-min stale lock crash recovery.
* `attempts` / `maxAttempts`: Retry count with exponential backoff.

### `SlotReservation` (`kernel-os/src/connectors/calendar/SlotReservationEngine.ts`)
* `status`: `'temporary_hold' | 'confirmed' | 'cancelled' | 'completed'`.
* `holdExpiresAt`: 10-minute hold window for WhatsApp checkout.
* `resourceId` / `resourceName`: Doctor, chair, or property agent ID.
* `startTime` / `endTime`: Slot boundary timestamps.

---

## 4. Operational Invariant Rules for AI Assistants

1. **Strict Core Agnosticism:** Core models and routes (`kernel-os/src/core/`) must never reference industry-specific terminology. Use generic entities (`Customer`, `Message`, `Tenant`).
2. **Adapters Implement `IVerticalAdapter`:** All domain customization (EMR, BHK, stylists, treatment plans) resides in `kernel-os/src/adapters/`.
3. **Pipo AI is Silent:** Pipo parses staff voice into structured JSON and stages UI/DB actions. **NO TTS audio playback. NO direct telephony calls.**
4. **Cloudflare R2 Media Vault:** Never store base64 or binary buffers in MongoDB. Pipe them to Cloudflare R2 ($0 egress) immediately.
5. **No In-Memory Schedulers:** Use MongoDB `ScheduledMessage` + `handleCronDispatch` 1-minute ticker.
6. **Changelog Integrity:** Always document changes in `DEPLOYMENT_CHANGELOG.md` (Who / What / Why / Decision) before pushing code.
