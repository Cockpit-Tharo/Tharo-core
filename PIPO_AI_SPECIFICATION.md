# PIPO AI: MASTER TECHNICAL IMPLEMENTATION SPECIFICATION
> **Document Purpose:** Hand off this single specification file to any AI coding assistant (Claude, Cursor, GPT-4, Windsurf) to autonomously implement the end-to-end Pipo AI engine in the Tharo Core monorepo.

---

## 1. Executive Summary & Vision

### 1.1 What Pipo AI Is
**Pipo AI** is an **embedded, in-app silent voice-to-action copilot** built for high-touch Indian and global service verticals (Dental Clinics, Real Estate Brokerages, Salons & Spas) inside the Tharo Core platform.

### 1.2 The Core Problem Being Solved
* Legacy CRMs (Sell.Do, Cleomitra, TeleCRM, WATI, Doubletick) fail because they are **"Typing CRMs"**. After every customer consultation or call, staff must manually navigate 12 dropdowns and type forms. In busy offices, staff abandon typing within 30 days.
* **Pipo AI delivers a Zero-Typing Workflow:** Staff simply taps a microphone button in the web app, speaks in natural language (**Hindi, English, or Hinglish**), and Pipo AI parses domain intent in **<200ms**, populates vertical schemas, holds appointment slots, stages WhatsApp messages, and triggers database mutations.

### 1.3 Strict Architectural Invariants (NON-NEGOTIABLE)
1. **Pipo AI is SILENT (Zero Audio Out / No TTS):**  
   Pipo NEVER generates spoken audio. Never integrate ElevenLabs, OpenAI TTS, or speech synthesis into Pipo. The user is actively looking at the screen. Voice responses add 1.5s–2.0s of latency and disrupt shared workspaces. Pipo responds **strictly via silent UI mutations and undoable visual toasts**.
2. **Pipo AI DOES NOT CALL ANYONE:**  
   Customer phone dialing is handled by the completely separate Telephony Engine (Twilio/Exotel). Pipo is **exclusively for staff productivity**.
3. **Ultra-Low Latency & High Margins:**  
   * **STT Engine:** Groq Cloud Whisper (`whisper-large-v3`) for <200ms speech-to-text.
   * **Reasoning Engine:** OpenAI `gpt-4o-mini` with strict JSON mode / tool calling.
   * **Unit Cost:** **~5.4 paise (₹0.054)** per command, providing **98% software gross margins**.

---

## 2. Monorepo Architecture & Tech Stack

```
tharo-core/
├── kernel-os/               # Production Node.js / Express Backend
│   └── src/
│       ├── adapters/        # IVerticalAdapter (Dental, Salon, RealEstate)
│       ├── connectors/      # slotReservationEngine, capiConnector, upiConnector
│       ├── core/            # Domain-agnostic kernel (auth, messaging, models)
│       │   └── pipo/        # <-- PIPO ENGINE TO BE IMPLEMENTED HERE
│       └── server.ts
│
└── web/                     # Production Next.js 16 (App Router) Frontend
    └── src/
        ├── components/
        │   └── pipo/        # <-- PIPO FRONTEND COMPONENTS TO BE IMPLEMENTED HERE
        └── lib/api.ts       # Self-healing JWT/tenant API client
```

---

## 3. High-Level Data Flow

```
[Staff Microphone]
       │ (audio/webm blob, 2-15 seconds)
       ▼
[Frontend: PipoMicButton.tsx]
       │ POST /api/pipo/command (multipart/form-data)
       ▼
[Kernel OS: pipoRouter.ts]
       │
       ├─► 1. Groq Whisper API (whisper-large-v3) ──► Raw Transcript (<200ms)
       │
       ├─► 2. OpenAI GPT-4o-mini ──────────────────► Structured Intent & Entities
       │      (with Tenant Vertical Schema context)
       │
       ├─► 3. Tenant Quota & Authorization Check ────► Atomic Ledger Debit
       │
       ├─► 4. Domain Execution / Adapter Dispatch ─► MongoDB Mutations
       │      (Customer, Appointment, Note, Task)
       │
       ▼ Returns HTTP 200 { success: true, action, data, undoToken }
[Frontend: Reactive Toast & Field Glow]
```

---

## 4. Backend Implementation Specification (`kernel-os/`)

### 4.1 Required Dependencies
```bash
npm install multer form-data
npm install -D @types/multer
```

### 4.2 New Directory Structure
Create `kernel-os/src/core/pipo/` with the following files:
* `pipoRouter.ts`: Express routes (`POST /command`, `POST /undo`, `GET /quota`).
* `pipoTranscriber.ts`: Groq Cloud Whisper API integration.
* `pipoParser.ts`: OpenAI `gpt-4o-mini` intent & entity extractor.
* `pipoExecutor.ts`: Executes DB mutations and calls vertical adapters.
* `pipoTypes.ts`: All TypeScript interfaces and action schemas.

### 4.3 Data Contracts & Types (`pipoTypes.ts`)

```typescript
export type PipoActionType =
  | 'CREATE_LEAD'
  | 'HOLD_SLOT'
  | 'UPDATE_STATUS'
  | 'ADD_NOTE'
  | 'STAGE_WHATSAPP'
  | 'DISPATCH_BROADCAST';

export interface PipoParsedCommand {
  action: PipoActionType;
  confidence: number;
  summaryText: string;
  entities: {
    customerName?: string;
    phone?: string;
    scheduledAt?: string;
    verticalFields?: Record<string, any>;
    status?: string;
    messageText?: string;
    notes?: string;
  };
  requiresConfirmation: boolean;
}

export interface PipoExecutionResult {
  success: boolean;
  action: PipoActionType;
  summary: string;
  affectedModel: 'Customer' | 'Appointment' | 'Message' | 'Tenant';
  affectedId?: string;
  undoToken?: string;
  stagedPayload?: any;
}
```

### 4.4 Groq Whisper Transcription (`pipoTranscriber.ts`)
```typescript
import axios from 'axios';
import FormData from 'form-data';

export async function transcribeAudioWithGroq(audioBuffer: Buffer, filename: string): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error('GROQ_API_KEY is not configured');

  const form = new FormData();
  form.append('file', audioBuffer, { filename: filename || 'audio.webm' });
  form.append('model', 'whisper-large-v3');
  form.append('language', 'en'); // Accepts Hinglish, Hindi phonetics, Indian English
  form.append('response_format', 'json');

  const response = await axios.post('https://api.groq.com/openai/v1/audio/transcriptions', form, {
    headers: {
      ...form.getHeaders(),
      Authorization: `Bearer ${apiKey}`,
    },
    timeout: 10000,
  });

  return response.data.text?.trim() || '';
}
```

### 4.5 LLM Intent & Function Calling (`pipoParser.ts`)
Prompt `gpt-4o-mini` with strict system instructions including:
1. Current vertical adapter context (`clinic`, `realty`, or `salon`).
2. Current date & time (in IST: `Asia/Kolkata`).
3. Tool definition enforcing the structured JSON schema:

```typescript
export const PIPO_SYSTEM_PROMPT = `
You are Pipo AI, the ultra-fast silent copilot for Tharo OS CRM.
Your job is to convert spoken staff notes (in Indian English, Hindi, or Hinglish) into structured CRM mutations.

Rules:
1. Normalize Indian phone numbers (e.g., "98765 43210" -> "+919876543210").
2. Parse dates relative to current IST time. "Tomorrow 5pm" means tomorrow at 17:00 IST.
3. Map vertical terms accurately:
   - Clinic: doctor, root canal, teeth, consultation, patient, prescription
   - Realty: 2BHK, 3BHK, budget, site visit, Whitefield, broker, token
   - Salon: stylist, haircut, manicure, hair spa, chair
4. If the staff asks to send a broadcast or message to multiple people, set requiresConfirmation: true.
5. For single-lead additions, status updates, or appointment bookings, set requiresConfirmation: false.
`;
```

### 4.6 Route Definition & Quota Checks (`pipoRouter.ts`)
* Mount at `/api/pipo`.
* Apply `requireAuth` middleware.
* Check `tenant.pipoUsage`:
  * If `pipoTasksUsed >= pipoQuota`, return HTTP 402 with `{ error: 'QUOTA_EXCEEDED', message: 'Please upgrade plan or buy a Pipo Booster pack.' }`.
  * Increment `pipoTasksUsed` atomically using `$inc: { pipoTasksUsed: 1 }`.
* Store audit record in `PipoAuditLog` collection with original audio length, transcript, parsed intent, and execution latency.

---

## 5. Frontend Implementation Specification (`web/`)

### 5.1 New Directory Structure
Create `web/src/components/pipo/`:
* `PipoFloatingMic.tsx`: Global floating microphone button with sound wave pulsation.
* `PipoActionToast.tsx`: Visual feedback card showing action summary with 5-second `[Undo]` button.
* `usePipoVoiceRecorder.ts`: Custom React hook wrapping `MediaRecorder` and Web Audio API.

### 5.2 Audio Recorder Hook (`usePipoVoiceRecorder.ts`)
* **State:** `isRecording`, `isProcessing`, `audioLevel`, `error`.
* **Keyboard Shortcut:** Trigger recording with global shortcut `Alt + V` or hold `Space` when not in an input box.
* Captures high-efficiency audio via `audio/webm;codecs=opus`.

### 5.3 UX Feedback Guidelines (Zero Intrusion)
1. When recording starts: Ambient turquoise ring pulses around the floating mic.
2. When audio is sent: Gentle spinner icon for ~400ms.
3. On successful mutation:
   * Toast notification slides in:  
     `"✓ Added Rohit (2BHK, ₹80L) to Whitefield Leads • [Undo]"`
   * If on a matching screen (e.g. Chats or Calendar), the affected row or slot flashes with a soft emerald highlight (`ring-2 ring-emerald-400`).

---

## 6. Sample Commands & Expected JSON Payloads

### Example 1: Real Estate Lead Ingestion
* **Staff Speech:** *"Add lead Rohit Sharma, 9876543210, looking for 3BHK in Whitefield under 1.5 crores."*
* **Parsed JSON:**
```json
{
  "action": "CREATE_LEAD",
  "confidence": 0.98,
  "summaryText": "Added Rohit Sharma (3BHK, ₹1.5 Cr, Whitefield)",
  "entities": {
    "customerName": "Rohit Sharma",
    "phone": "+919876543210",
    "status": "NEW_LEAD",
    "verticalFields": {
      "budgetMax": 15000000,
      "propertyType": "3BHK",
      "preferredLocations": ["Whitefield"]
    }
  },
  "requiresConfirmation": false
}
```

### Example 2: Dental Slot Hold
* **Staff Speech:** *"Book consultation for Mrs. Gupta with Dr. Sneha tomorrow at 4 PM for tooth extraction."*
* **Parsed JSON:**
```json
{
  "action": "HOLD_SLOT",
  "confidence": 0.95,
  "summaryText": "Booked appointment for Mrs. Gupta with Dr. Sneha tomorrow at 4:00 PM",
  "entities": {
    "customerName": "Mrs. Gupta",
    "scheduledAt": "2026-10-27T16:00:00+05:30",
    "verticalFields": {
      "doctor": "Dr. Sneha",
      "treatment": "Tooth Extraction"
    }
  },
  "requiresConfirmation": false
}
```

### Example 3: Staged Broadcast Message
* **Staff Speech:** *"Scan all uncontacted leads from yesterday's Meta campaign and send them the festival discount template."*
* **Parsed JSON:**
```json
{
  "action": "STAGE_WHATSAPP",
  "confidence": 0.91,
  "summaryText": "Stage festival template broadcast for 18 uncontacted Meta leads",
  "entities": {
    "templateName": "festive_discount_2026",
    "targetSegment": "meta_leads_uncontacted"
  },
  "requiresConfirmation": true
}
```

---

## 7. Implementation Checklist for the AI Agent

1. [ ] **Environment Variables:** Verify `GROQ_API_KEY` and `OPENAI_API_KEY` are defined in `kernel-os/.env`.
2. [ ] **Backend Router:** Create `kernel-os/src/core/pipo/pipoRouter.ts` and mount in `server.ts` under `/api/pipo`.
3. [ ] **Transcription:** Implement `transcribeAudioWithGroq` using `whisper-large-v3`.
4. [ ] **Intent Extractor:** Implement `pipoParser.ts` calling `gpt-4o-mini` with strict tool parameters.
5. [ ] **Database Executor:** Wire mutations to `Customer.ts`, `ScheduledMessage.ts`, and `Tenant.ts` models.
6. [ ] **Frontend Button:** Build `web/src/components/pipo/PipoFloatingMic.tsx` and place in root layout (`web/src/app/page.tsx`).
7. [ ] **Verification:** Run `npm run build` in both `kernel-os/` and `web/` to confirm zero TypeScript compilation errors.
