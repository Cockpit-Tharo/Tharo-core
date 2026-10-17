# Tharo Core: Universal WhatsApp Operating System & Enterprise CRM

Tharo Core is an enterprise-grade WhatsApp Business messaging engine and CRM architecture built with a domain-agnostic kernel and a Next.js front-end application. It is engineered to power vertical-specific adapters (dental clinics, aesthetic salons, real estate brokers, and automotive dealerships) over a unified base infrastructure.

---

## Architecture Overview

```
                      +---------------------------------------+
                      |       Next.js 16 App Router (web/)    |
                      |   Authentic WhatsApp Web Aesthetics   |
                      |   Apple HIG Typography & Tokens       |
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
│   │   ├── adapters/           # Modular vertical domain adapters
│   │   ├── connectors/         # Calendar slots, PDF generators, storage
│   │   ├── core/               # Auth, Messaging, Webhooks, Campaigns, Wallet
│   │   └── server.ts           # Core server bootstrap and route mounts
│   ├── .env.example            # Environment configuration template
│   ├── package.json
│   └── tsconfig.json
│
├── web/                        # Next.js 16 + React 19 + Tailwind CSS Frontend
│   ├── src/
│   │   ├── app/                # App router pages and global layout
│   │   ├── components/
│   │   │   ├── broadcast/      # Bulk campaign wizard and analytics
│   │   │   ├── calendar/       # Universal slot scheduling and booking
│   │   │   ├── chats/          # WhatsApp Web 3-column inbox and drawer
│   │   │   ├── layout/         # Header and segmented tab controls
│   │   │   ├── segments/       # Multi-criteria audience builder
│   │   │   ├── simulator/      # Inbound webhook testing console
│   │   │   └── templates/      # Meta template manager & phone preview
│   │   ├── lib/                # API client with automatic tenant header
│   │   └── types/              # TypeScript contracts and models
│   ├── next.config.ts          # API rewrite proxy to port 5000
│   └── package.json
│
├── .gitignore                  # Root git exclusion configuration
└── README.md                   # Repository documentation
```

---

## Key Capabilities

1. **Meta Cloud API Compliant:**
   * Automatic 24-hour service window tracking.
   * Directs outbound traffic to free-form replies inside window or approved Meta templates outside window.
   * Cryptographic X-Hub-Signature-256 HMAC verification.

2. **Universal Calendar & Slot Engine:**
   * Multi-resource and multi-staff appointment slot availability.
   * Temporary hold locking to prevent concurrent double-booking.
   * Automated WhatsApp confirmation dispatch upon booking.

3. **Multi-Criteria Audience Segmentation:**
   * Filter contacts by lead stages, session window status, SLA breach, tags, and inactivity.
   * Live audience calculation and campaign cost projection.
   * One-click CSV export and campaign wizard integration.

4. **Authentic WhatsApp Web Interface:**
   * Standard WhatsApp palette: `#008069` header, `#efeae2` chat wallpaper, `#d9fdd3` outgoing bubble, `#53bdeb` double blue checks.
   * Apple Human Interface Guidelines typography (SF Pro system font stack, 1px subtle borders, segmented control pills).
   * Zero emojis and zero em dashes across source code.

---

## Quick Start Guide

### 1. Prerequisites
* Node.js v18.0.0 or higher
* npm or pnpm

### 2. Start the Backend Kernel (Port 5000)
```bash
cd kernel-os
npm install
npm run build
npm run dev
```
*Note: If local MongoDB is not running, Kernel OS automatically starts an embedded in-memory MongoDB instance for local testing.*

### 3. Start the Next.js Frontend (Port 3000)
```bash
cd web
npm install
npm run dev
```
Open **`http://localhost:3000`** in your browser.

### 4. Seed Demo Data
Click the **"Load Demo Data"** button in the top right header to populate sample approved templates, active patient conversations, and custom tags.

---

## Production Deployment Checklist

* Copy `kernel-os/.env.example` to `kernel-os/.env` and configure production secrets (`JWT_ACCESS_SECRET`, `META_APP_SECRET`, `MONGO_URI`).
* Set up a live Meta Cloud API webhook URL pointing to `https://yourdomain.com/api/webhook`.
* Configure cron-job.org or an equivalent ticker calling `POST https://yourdomain.com/api/cron/dispatch` every 60 seconds with your `CRON_SECRET`.
