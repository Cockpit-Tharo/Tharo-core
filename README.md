# Tharo Core: Universal WhatsApp Operating System & Enterprise Vertical CRM

[![Branch: develop](https://img.shields.io/badge/Branch-develop-008069.svg)](#)
[![Stack: Next.js 16 | Node.js | MongoDB](https://img.shields.io/badge/Stack-Next.js%2016%20%7C%20Node.js%20%7C%20MongoDB-black.svg)](#)
[![UI: WhatsApp Web Parity](https://img.shields.io/badge/UI-WhatsApp%20Web%20Parity-25D366.svg)](#)

**Tharo Core** (`tharo.tech`) is an enterprise-grade WhatsApp Business messaging engine, CRM, and zero-typing vertical operating system. It features a domain-agnostic backend kernel (`kernel-os/`), an authentic WhatsApp Web frontend (`web/`), pluggable vertical adapters (Healthcare/Dental, Salon & Spa, Real Estate), and **Pipo AI** — an in-app silent voice copilot that turns speech into instant CRM actions in <200ms without form typing.

---

## Architecture Overview

```
                      +---------------------------------------+
                      |       Next.js 16 App Router (web/)    |
                      |   Authentic WhatsApp Web Aesthetics   |
                      |   Apple HIG Typography & Tokens       |
                      |   🎙️ Pipo AI Silent Voice Copilot     |
                      +-------------------+-------------------+
                                          |
                                          | /api/* (BFF Proxy)
                                          v
                      +---------------------------------------+
                      |       Node.js / Express Engine        |
                      |             (kernel-os/)              |
                      +-------------------+-------------------+
                                          |
         +--------------------------------+--------------------------------+
         |                                |                                |
         v                                v                                v
+------------------+            +-------------------+            +-------------------+
|  Meta Cloud API  |            |   Smart 24-Hour   |            |  Modular Domain   |
| Webhook Router & |            | Cost Interceptor  |            |     Adapters      |
| HMAC Validation  |            | & Wallet Ledger   |            | (Dental, Salon)   |
+------------------+            +-------------------+            +-------------------+
```

---

## Directory Structure

```
tharo-core/
├── kernel-os/                  # Node.js, Express, MongoDB Kernel Engine
│   ├── src/
│   │   ├── adapters/           # Modular vertical domain adapters (Dental, Salon, Real Estate)
│   │   ├── connectors/         # Calendar slots, PDF generators, review shield, storage, voice
│   │   ├── core/               # Auth, Messaging, Webhooks, Campaigns, Wallet, Schedulers
│   │   │   ├── auth/           # enforceTenantScope.ts zero-trust parameter isolation & RBAC
│   │   │   ├── resilience/     # Redis Leaky Bucket token pacer & distributed counters
│   │   │   └── wallet/         # MongoDB ACID transaction sessions & balance ledger
│   │   └── server.ts           # Core server bootstrap and route mounts
│   ├── MASTER_SYSTEM_PROMPT.md # Complete project context, architecture & system prompt
│   ├── .env.example            # Environment configuration template
│   ├── package.json
│   └── tsconfig.json
│
├── web/                        # Next.js 16 + React 19 + Tailwind CSS Frontend
│   ├── src/
│   │   ├── app/                # App router pages and global layout
│   │   ├── components/
│   │   │   ├── auth/           # RoleGuard.tsx server-verified permission gating
│   │   │   ├── automation/     # 71-node visual workflow studio & mobile canvas
│   │   │   ├── broadcast/      # Bulk campaign wizard and analytics
│   │   │   ├── chats/          # WhatsApp Web inbox, CustomerDrawer & 12 companion modals
│   │   │   ├── contacts/       # ContactsView.tsx multi-criteria CRM, segments & CSV export
│   │   │   ├── layout/         # UtilityRail, FloatingNavRail, Header, CommandSearchModal
│   │   │   ├── pipo/           # PipoAIDrawer, PipoActionPreviewCard, Alt+V voice recorder
│   │   │   ├── salon/          # 13 Salon modules, 4 Hero cards, 21 Bento widgets
│   │   │   ├── suggestions/    # Contextual next-step playbooks & friction guide
│   │   │   └── templates/      # Meta template manager & live phone preview
│   │   ├── lib/                # Resilient API client with automatic tenant header & refresh
│   │   └── types/              # TypeScript contracts and models
│   ├── next.config.ts          # API rewrite proxy to kernel backend
│   └── package.json
│
├── .agents/rules/              # Canonical 39-file Single Source of Truth (rules-index.md)
├── .github/                    # Pull request templates and CI configurations
├── DEPLOYMENT_CHANGELOG.md     # Mandatory deployment changelog (What, Who, Why, Decision)
├── .gitignore                  # Root git exclusion configuration
└── README.md                   # This repository documentation
```

---

## Key Capabilities

1. **🎙️ Pipo AI Silent Voice Copilot:**
   * Embedded in-app microphone assistant powered by Groq Whisper (`whisper-large-v3`, <200ms latency) and GPT-4o-mini structured JSON extraction.
   * Zero-typing workflow: Staff speaks in Hindi, English, or Hinglish to update lead stages, schedule slots, stage WhatsApp messages, and log clinical/sales notes.
   * Zero audio playback (no TTS) and zero telephone dialing, eliminating awkward office interruptions and preserving software margins (>85%).

2. **⚡ Meta Cloud API 24-Hour Cost Interceptor:**
   * Automatically inspects inbound customer timestamps before outbound template dispatches.
   * Converts messages to free-form replies if the 24-hour service conversation window is open, saving clients ₹0.85+ per message.
   * Enforces cryptographic `X-Hub-Signature-256` HMAC webhook validation.

3. **📅 Universal Calendar & Slot Hold Engine:**
   * Multi-resource and multi-staff appointment slot availability with temporary atomic locking to eliminate concurrent double-booking.
   * Automatic WhatsApp confirmation and reminder trigger dispatch.

4. **🎯 Authentic WhatsApp Web Interface:**
   * Pixel-perfect WhatsApp palette (`#008069` header, `#efeae2` chat wallpaper, `#d9fdd3` outgoing bubble, `#53bdeb` double blue checks).
   * 300ms debounced lead search, 1024-character limits with visual progress meters, date separators, and horizontal scrollable segment filters.
   * Clean Apple HIG typography with non-blocking Sonner toasts.

5. **🔌 Pluggable Vertical Adapters & Domain Operations Hub:**
   * Domain-agnostic kernel primitives (`Tenant`, `Customer`, `Message`, `Session`) cleanly separated from industry logic in `src/adapters/` via `IVerticalAdapter.ts`.
   * The **Floating Nav Rail** serves as a live **Vertical Domain Operations Hub** featuring real-time Chair/Stylist/Site-Visit scheduling, Clinical Patient EHR & Treatment records, and Automated 6-Month Recalls with a 1-click preset switcher (`Dental Clinic`, `Salon & Spa`, `Real Estate`).

6. **🔒 Zero-Trust Multi-Tenant Isolation & Role-Based Access Control (RBAC):**
   * Multi-channel parameter verification (`enforceTenantScope.ts`) scans query parameters, request bodies, and headers to guarantee zero tenant cross-talk.
   * Fine-grained role permissions: contact CSV exports and template creations are gated to `TENANT_ADMIN` and `SUPER_ADMIN`.
   * Agent queue scoping (`assignedQueues`) ensures staff only see customer conversations within their assigned departments.

7. **⚡ Redis Leaky Bucket Rate Limiting & MongoDB ACID Transaction Sessions:**
   * Atomic Redis Lua Leaky Bucket pacer (`LEAKY_BUCKET_LUA`) guarantees strict Meta tier compliance (80 msg/sec ceiling) with zero distributed lock contention.
   * MongoDB ACID transaction sessions (`withMongoTransaction`) coupled with atomic conditional `$inc` debits eliminate wallet double-spending and balance race conditions across messaging, telephony, and webhook refund workflows.

---

## 🚨 MANDATORY RULES BEFORE PUSHING CODE

To maintain engineering discipline, codebase integrity, and auditability across all contributors and AI pair programmers, **the following rules are strictly enforced before any `git push` or pull request**:

### Rule 1: Always Update `DEPLOYMENT_CHANGELOG.md`
Before pushing any commit to `develop` or opening a PR, you **MUST** add or update an entry in [`DEPLOYMENT_CHANGELOG.md`](./DEPLOYMENT_CHANGELOG.md).
Every entry must explicitly state:
* **What was added or modified**: Clear technical description of the feature or fix.
* **Who contributed**: Name / handle of the engineer or AI pair.
* **Why it was added**: The exact business, customer, or operational problem being solved.
* **Decision Rationale**: Why this technical approach, schema, or architecture was selected over alternatives.

> ⚠️ Commits or pull requests without a corresponding changelog entry will be rejected.

### Rule 2: Keep `kernel-os/MASTER_SYSTEM_PROMPT.md` Synchronized
The master prompt ([`kernel-os/MASTER_SYSTEM_PROMPT.md`](./kernel-os/MASTER_SYSTEM_PROMPT.md)) contains the global project context, vertical schemas, and architectural invariants.
Whenever you introduce new database models, API contracts, vertical adapters, or change core conventions, **you must update `MASTER_SYSTEM_PROMPT.md`** so all future AI coding agents and human engineers share the identical mental model.

### Rule 3: Zero Secrets in Version Control
Never commit `.env` files, production MongoDB connection strings, Meta access tokens, Cloudflare R2 keys, or Groq/OpenAI API keys. Ensure secrets remain strictly within `.env` (verified by `.gitignore`).

### Rule 4: Target Branch Policy
* All active development, feature branches, and bug fixes **must target and push to the `develop` branch**.
* Direct pushes to `main` are strictly prohibited. Production releases from `develop` to `main` require a clean build, complete changelog validation, and deployment sign-off.

### Rule 5: Zero Compilation & Type Errors
Always run:
```bash
# In kernel-os/
npm run build

# In web/
npm run build
```
Ensure zero TypeScript compilation errors and zero broken imports exist before pushing.

---

## Quick Start Guide

### 1. Prerequisites
* Node.js v18.0.0 or higher
* npm or pnpm
* MongoDB (Local instance or MongoDB Atlas M0 cluster)

### 2. Environment Configuration
Copy environment templates in both workspaces:
```bash
# In kernel-os/
cp .env.example .env

# Configure PORT (default: 5001 or 5000), MONGO_URI, and META credentials
```

### 3. Launching Development Servers
Run both services concurrently:

```bash
# Terminal 1: Backend Kernel Engine
cd kernel-os
npm install
npm run dev

# Terminal 2: WhatsApp Web Frontend
cd web
npm install
npm run dev
```

* **Frontend UI:** [http://localhost:3000](http://localhost:3000)
* **Backend Health Check:** [http://localhost:5001/api/health](http://localhost:5001/api/health)

---

## Deep Architecture & Specifications
For the complete 39-file Single Source of Truth (SSoT) platform specification (UI geometry, Liquid Glass tokens, 4-viewport responsiveness, Drawers, Upper Bar, Pipo v2, Governance Settings, Telemetry, Backend/Math, Security, and Integrations), start at:
* [**`.agents/rules/rules-index.md`**](./.agents/rules/rules-index.md)
* [**`kernel-os/MASTER_SYSTEM_PROMPT.md`**](./kernel-os/MASTER_SYSTEM_PROMPT.md)
