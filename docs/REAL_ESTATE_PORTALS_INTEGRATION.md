# Real Estate Portals Integration & API Setup Guide

Tharo Channel Partner OS integrates with **99acres**, **MagicBricks**, and **Housing.com** for two core workflows:

1. **Inbound Lead Capture (`Portal -> Tharo Clients`):** Real-time webhook ingestion and configurable API pull sync that create deduplicated `RealEstateLead` records with atomic round-robin agent assignment and a 15-minute first-call SLA clock.
2. **Outbound Listing Syndication (`Tharo Properties -> Portals`):** Token-authenticated XML inventory feeds and portal-formatted CSV bulk exports controlled directly from **Portals** (`BrokerMarketingView`).

---

## 1. Quick Start Without Portal API Keys

99acres and MagicBricks provision CRM API credentials only through account/relationship managers rather than self-serve OAuth. Everything below works **immediately** before your API keys arrive:

1. Open **Channel Partner OS -> Portals**.
2. Click the **99acres** or **MagicBricks** toggle directly on any property card to mark it live for syndication.
3. Click **Export CSV** in the toolbar to download a UTF-8 spreadsheet (`tharo-portals-*.csv`) for direct upload inside portal partner dashboards.
4. Click **Connect Portals -> Webhooks & XML**:
   - Copy your tenant's **99acres XML Feed** / **MagicBricks XML Feed** URL once your account manager enables XML import.
   - Click **Test Lead** to inject a real test buyer into **Clients** and verify deduplication + round-robin agent assignment.
   - If you already have an email parser / Zapier / Make automation reading portal alert emails, point it at the **Webhook URL** shown in that tab.

---

## 2. Connecting Official Portal API Keys Later

Once you receive credentials from your portal representative:

1. Open **Channel Partner OS -> Portals -> Connect Portals -> API Keys**.
2. Toggle the portal to **Enabled** and enter:
   - **Account ID** & **CRM Username** (if provided by your portal partner kit)
   - **API Key / Token** (stored **AES-256-GCM encrypted** in `RealEstateSettings.portalIntegrations` and masked as `••••last4` in all API responses)
   - **Pull API URL (Optional)** — only if the portal uses polling endpoints instead of pushing webhooks directly to your Tharo Webhook URL
3. Click **Save Connections**, then click **Sync Now** to run a connection check and pull any pending leads.

> **Security Note:** Stored API keys are encrypted at rest and never sent back unmasked to the browser. Leaving the API Key field blank on future saves preserves the existing encrypted key; use **Clear stored** only when removing credentials.

---

## 3. Portal Onboarding Checklist

### 99acres
- **Inbound Leads:** Ask your 99acres Account Manager to configure CRM Lead Push (or grant CRM Lead Pull API credentials + endpoint URL). Give them your Tharo **99acres Webhook URL** (`/api/real-estate/portals/webhook/99acres?secret=...`).
- **Outbound Listings:** Enable 99acres toggles on listings in Tharo, copy your **99acres XML Feed URL**, and submit it for 99acres XML sync activation.

### MagicBricks
- **Inbound Leads:** Request MagicBricks LeadFlow / CRM API activation from your relationship manager, configure webhook push to `/api/real-estate/portals/webhook/magicbricks?secret=...`, or save pull credentials in Tharo.
- **Outbound Listings:** Enable MagicBricks toggles on listings and supply the **MagicBricks XML Feed URL** or upload the exported CSV batch.

### Housing.com
- **Inbound Leads:** Configure Housing webhook push or email-forwarding webhook relay to `/api/real-estate/portals/webhook/housing?secret=...`.

---

## 4. API Endpoints Reference

### Authenticated Tenant Routes (`/api/real-estate/*`, JWT Required)

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/real-estate/cp/portals/config` | Fetch masked channel configs, ready-to-copy webhook/XML URLs, and active syndicated counts. |
| `PUT` | `/api/real-estate/cp/portals/config` | Save encrypted API keys, portal toggles, pull URLs, round-robin defaults, or rotate `webhookSecret` / `feedToken` (`{ rotateTokens: true }`). |
| `POST` | `/api/real-estate/cp/portals/sync` | Execute Pull Sync for enabled portals; returns per-portal diagnostics (`ok`, `pending_credentials`, `disabled`, `error`). |
| `POST` | `/api/real-estate/cp/portals/test-webhook` | Simulate an inbound portal lead locally to verify Client creation & round-robin assignment. |
| `GET` | `/api/real-estate/cp/portals/export.csv?portal=all\|99acres\|magicbricks` | Stream UTF-8 BOM CSV inventory with spreadsheet formula neutralization. |
| `PUT` | `/api/real-estate/properties/:id` | Supports partial `{ portalSyndication: { ninetyNineAcres, magicBricks } }` updates without overwriting sibling flags. |

### Public Token-Authenticated Endpoints

#### Inbound Lead Webhook
`POST /api/real-estate/portals/webhook/:portal?secret=<webhookSecret>`

- `:portal` accepts `99acres`, `magicbricks`, or `housing`.
- Secret can also be passed in header `x-tharo-webhook-secret` or `x-webhook-secret` (verified via `crypto.timingSafeEqual`).
- Supports `application/json` and `application/x-www-form-urlencoded`.

**Supported Field Aliases:**
- **Name:** `name`, `fullName`, `leadName`, `buyerName`, `senderName`, `customerName`
- **Phone (Required, normalized to E.164 `+91...`):** `phone`, `mobile`, `senderMobile`, `buyerMobile`, `buyer_phone`, `contact`, `contactNo`, `phoneNumber`, `whatsapp`
- **Email:** `email`, `emailId`, `buyerEmail`, `mail`
- **External Dedupe ID:** `externalLeadId`, `leadId`, `enquiryId`, `queryId`, `refId`, `referenceId`, `id`
- **Project / Location:** `project`, `projectName`, `interestedProject`, `propertyTitle`, `locality`, `city`
- **Requirements / Budget:** `budget`, `minBudget`, `maxBudget` (supports `4.5 Cr`, `85 L`, numbers), `bedrooms`, `bhk`, `propertyType`, `notes`, `comments`, `message`

**Example Webhook Test (`curl`):**

```bash
curl -X POST "http://localhost:5000/api/real-estate/portals/webhook/99acres?secret=<YOUR_WEBHOOK_SECRET>" \
  -H "Content-Type: application/json" \
  -d '{
    "enquiryId": "99A-2026-1042",
    "buyerName": "Aarav Mehta",
    "senderMobile": "9820012345",
    "emailId": "aarav.mehta@example.com",
    "projectName": "Crestview Seafront Residences",
    "locality": "Worli",
    "city": "Mumbai",
    "budgetMax": "4.2 Cr",
    "comments": "Looking for higher floor 3BHK"
  }'
```

#### Outbound XML Inventory Feed
`GET /api/real-estate/portals/feed/:portal.xml?token=<feedToken>`

- `:portal` accepts `99acres`, `magicbricks`, or `all`.
- Returns `application/xml; charset=utf-8` with XML entity escaping, excluding `isPublicHidden: true` and `Sold`/`Draft` listings.

---

## 5. Deduplication, Routing & Security Safeguards

- **Idempotency:** Matching `(tenantId, externalPortal, externalLeadId)` or matching normalized phone + portal source within 7 days merges a repeat activity entry onto the existing lead instead of creating duplicates.
- **SSRF Protection:** Pull endpoint URLs enforce `http:`/`https:`, reject inline URL credentials, and block loopback, link-local metadata (`169.254.169.254`), and private RFC-1918 networks.
- **CSV & XML Safety:** XML output escapes `& < > " '` and strips ASCII control characters; CSV output prepends `'` to leading formula characters (`= + - @`).
- **Environment Variables (`kernel-os/.env`):**
  - `PORTAL_ENCRYPTION_KEY`: 32+ char secret for AES-256-GCM portal credential encryption (falls back to `JWT_SECRET` in development).
  - `PUBLIC_APP_URL`: Public backend/app origin used when generating copyable webhook and XML feed URLs.
  - `ALLOW_PRIVATE_PORTAL_URLS`: Set to `true` only in isolated integration test environments if testing pull endpoints against local mock servers.

---

## 6. Automated Verification

Run the isolated MongoDB memory integration suite in `kernel-os`:

```bash
cd kernel-os
npm run type-check
npm run build
npx ts-node src/scripts/testRealEstatePortals.ts
```
