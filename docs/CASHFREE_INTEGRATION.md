# Cashfree Payments Integration Guide (PG API v6 · `2026-01-01`)

This document describes the Cashfree Payments integration in **Tharo OS** (`kernel-os` + `web`), built strictly against Cashfree Payment Gateway API **`2026-01-01`** and Webhook API **`2025-01-01`**.

---

## 1. Environment Variables

Configure credentials either per-tenant inside **Connectors → Cashfree Payments** (stored encrypted via `encryptSecret`) or globally in `kernel-os/.env`:

| Variable | Description | Default / Example |
|---|---|---|
| `CASHFREE_ENV` | Gateway environment (`sandbox` or `production`) | `sandbox` |
| `CASHFREE_APP_ID` | Payment Gateway Client ID (`x-client-id`) | `—` |
| `CASHFREE_SECRET_KEY` | Payment Gateway Client Secret (`x-client-secret`) | `—` |
| `CASHFREE_WEBHOOK_SECRET` | Optional override for webhook verification (defaults to `CASHFREE_SECRET_KEY`) | `—` |
| `CASHFREE_WHATSAPP_PAY_CONFIG` | Optional Meta WhatsApp Pay `configuration_name` for native `order_details` buttons | `—` |

> **Base URLs:**
> - Sandbox: `https://sandbox.cashfree.com/pg`
> - Production: `https://api.cashfree.com/pg`
> - Never reuse Payouts or Secure ID keys on Payment Gateway endpoints.

---

## 2. Backend Endpoints (`kernel-os/src/connectors/payments/paymentsRouter.ts`)

| Endpoint | Auth | Purpose |
|---|---|---|
| `GET /api/payments/gateways` | `requireAuth` | Returns masked status & environment for Cashfree, Razorpay, Stripe, and Direct UPI |
| `PUT /api/payments/gateways/config` | `TENANT_ADMIN` / `SUPER_ADMIN` | Saves & encrypts Cashfree `appId`, `secretKey`, `webhookSecret`, `environment`, and `whatsappPayConfigName` |
| `POST /api/payments/cashfree/eligible-methods` | `requireAuth` | Calls `POST /pg/eligibility/payment_methods` to return activated payment modes (`upi`, `card`, `netbanking`, etc.) |
| `POST /api/payments/cashfree/create-order` | `requireAuth` | Creates a PG order (`POST /pg/orders`) and returns `payment_session_id` for Cashfree.js v3 |
| `POST /api/payments/cashfree/create-link` | `requireAuth` | Creates a hosted Payment Link (`POST /pg/links`) with optional WhatsApp delivery or Meta WhatsApp Pay (`order_details`) |
| `GET /api/payments/cashfree/verify/:orderId` | `requireAuth` | Performs authoritative server-side order verification (`GET /pg/orders/{order_id}`) and runs ERP reconciliation if `PAID` |
| `POST /api/payments/cashfree/webhook` | Signature Verified | Verifies `x-webhook-signature` (HMAC-SHA256 Base64 of `x-webhook-timestamp + rawBody`), acknowledges HTTP `200 OK`, and reconciles async |

---

## 3. Automated ERP Reconciliation (`cashfreeConnector.ts`)

When a payment succeeds (`PAYMENT_SUCCESS_WEBHOOK`, `PAYMENT_LINK_EVENT` with `PAID`/`PARTIALLY_PAID`, or `GET /verify/:orderId`):
1. **Authoritative Check:** Confirms `order_status === 'PAID'` via `GET /pg/orders/{order_id}` when keys are configured.
2. **Invoices:** Updates matched **`DentalInvoice`** (`payments[]`, `paidAmount`, `pendingDue`, `status: 'paid' | 'partial'`) or **`SalonInvoice`** (`status: 'paid'`, `paidAt`, `paymentReference`), idempotently keyed by `cf_payment_id`.
3. **Bookings:** Auto-confirms pending/booked **`SalonAppointment`** (`status: 'confirmed'`, `clientConfirmedVia: 'online'`) or **`DentalAppointment`** (`status: 'confirmed'`) when `bookingId` is tagged.
4. **PDF Receipt & Notifications:** Generates a PDF receipt via `pdfConnector`, advances customer `leadStage` to `'won'`, sends a WhatsApp confirmation + PDF, triggers `payment_received` workflows, fires Meta CAPI `Purchase`, and broadcasts `payment:reconciled` over SSE.

---

## 4. Sandbox Testing Credentials

| Method | Test Credential | Expected Outcome |
|---|---|---|
| **Test Card** | `4706131211212123`, Expiry `03/2028`, CVV `123`, OTP `111000` | Success |
| **Test UPI VPA** | `testsuccess@gocash` | Success |
| **Test UPI VPA** | `testfailure@gocash` | Failed |
| **Netbanking** | Bank code `3333` (`TESTR`) | Test flow |

---

## 5. Production Go-Live Checklist (`pg/go-live`)

Before switching `environment` from `sandbox` to `production`:
1. **Domain Whitelisting:** Whitelist your production domain(s) in **Cashfree Merchant Dashboard → Developers → Whitelisting**.
2. **Swap API Keys & Env:** Replace Sandbox keys with **2FA-generated Production** `CASHFREE_APP_ID` / `CASHFREE_SECRET_KEY` and switch `environment` to `production` (`https://api.cashfree.com/pg`).
3. **Configure Production Webhook:** Register `https://<your-api-domain>/api/payments/cashfree/webhook` (version `2025-01-01`), subscribe to `PAYMENT_SUCCESS_WEBHOOK`, `PAYMENT_FAILED_WEBHOOK`, and `PAYMENT_LINK_EVENT`, and pass Cashfree's `Test` ping (< 50ms).
4. **Whitelist Cashfree Webhook IPs (Production):** Allow `52.66.101.190`, `3.109.102.144`, `18.60.134.245`, `18.60.183.142` on HTTPS port 443 if behind a WAF.
5. **Run Step 0 Eligibility Check:** Trigger **Check Eligible Payment Modes** in Connectors (or `POST /api/payments/cashfree/eligible-methods`) with production keys to confirm `upi`, `card`, and `netbanking` are active.
