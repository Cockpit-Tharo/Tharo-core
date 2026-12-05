# Cashfree Payment Gateway — Security Hardening & Go-Live Remediation Plan

- **Audit Date:** 2026-12-04
- **Status:** **Code hardening patches (Patch A & Patch B) & `npm audit fix` applied** (`body-parser`, `follow-redirects`, and `mongoose` advisories resolved; only breaking-change `zod` v4 / `csv-parse` v7 advisories remain) — **complete Section 5 pre-go-live Cashfree Dashboard & environment checks before switching from sandbox to production**.
- **Related Doc:** [CASHFREE_INTEGRATION.md](./CASHFREE_INTEGRATION.md)
- **Audited Files:**
  - `kernel-os/src/connectors/payments/cashfreeConnector.ts`
  - `kernel-os/src/connectors/payments/paymentsRouter.ts`
  - `kernel-os/src/server.ts`
  - `web/src/components/connectors/ConnectorsView.tsx`

> **What already passes:** `secretKey` and `webhookSecret` are encrypted at rest via `encryptSecret` / `decryptSecret`, never returned in `GET /api/payments/gateways`, absent from git-tracked files (only `kernel-os/.env.example` is tracked), and Cashfree PG S2S calls pin the latest v6 API version (`CASHFREE_PG_API_VERSION = '2026-01-01'`).

---

## 1. Security Findings to Remediate Before Go-Live

### Finding 1 [Critical] — Client-Trusted Order/Link Amount & Cross-Tenant `Customer` IDOR
- **Locations:**
  - `kernel-os/src/connectors/payments/cashfreeConnector.ts` lines `148–163`, `244–260`, `535–585`
  - `kernel-os/src/connectors/payments/paymentsRouter.ts` lines `657–726`
- **Issue:**
  - `createCashfreeOrder` and `createCashfreePaymentLink` trust caller-supplied `amount` even when `invoiceId` is supplied, and never verify invoice/booking tenant ownership upfront.
  - `Customer.findById(customerId)` omits `tenantId`, allowing a caller to reference another tenant's customer record and pull `name`/`phone`/`email` into order details or reconciliation notes.
  - `reconcilePaidCashfreeTransaction` sets `SalonInvoice.status = 'paid'` whenever `salonInv.status !== 'paid'` without checking `amountInRupees >= salonInv.totalAmount`.
- **Exploit:** An authenticated caller passes `{ amount: 1, invoiceId: "<invoiceId>", customerId: "<otherTenantCustomerId>" }`, pays ₹1, and marks a full `SalonInvoice` as `paid` (or resolves another tenant's customer PII).
- **Fix:**
  - Replace all `Customer.findById(...)` calls in `cashfreeConnector.ts` with `Customer.findOne({ _id: ..., tenantId })`.
  - When `invoiceId` is passed to `createCashfreeOrder` or `createCashfreePaymentLink`, verify it belongs to `params.tenantId` and derive/enforce `DentalInvoice.pendingDue || DentalInvoice.grandTotal` or `SalonInvoice.totalAmount`.
  - In `reconcilePaidCashfreeTransaction`, only mark `SalonInvoice` as `paid` if `amountInRupees + 0.01 >= Number(salonInv.totalAmount || 0)`.

---

### Finding 2 [High] — Cross-Tenant Order/Webhook Verification Confusion, Non-Strict `rawBody`, & Fail-Open Webhook Verify
- **Locations:**
  - `kernel-os/src/connectors/payments/paymentsRouter.ts` lines `774–812`
  - `kernel-os/src/connectors/payments/cashfreeConnector.ts` lines `414–429`, `746–770`
- **Issue:**
  - When shared global `CASHFREE_APP_ID` / `CASHFREE_SECRET_KEY` env vars are active, `verifyCashfreeOrderStatus` does not verify `order.order_tags?.tenantId === params.tenantId` before returning `order` PII or running reconciliation.
  - `POST /api/payments/cashfree/webhook` falls back to `JSON.stringify(req.body || {})` if `(req as any).rawBody` is missing, and falls back to global env `CASHFREE_WEBHOOK_SECRET` even if an unknown/malformed `req.query.tenantId` was provided.
  - In `processCashfreeWebhook` (`PAYMENT_SUCCESS_WEBHOOK`), if `verifyCashfreeOrderStatus` throws an error, the `catch` logs a warning and falls through to `reconcilePaidCashfreeTransaction(...)` using un-reverified payload fields.
- **Exploit:** Under shared env keys, Tenant B queries `GET /api/payments/cashfree/verify/<tenantAOrderId>` to view Tenant A's customer/order details or trigger reconciliation; or a failed Cashfree `GET /orders/{order_id}` check fails open during webhook processing.
- **Fix:**
  - Enforce `order.order_tags?.tenantId === params.tenantId` inside `verifyCashfreeOrderStatus` when `order_tags.tenantId` is present.
  - Reject webhooks missing `req.rawBody` (`400`) and validate `candidateTenantId` with `mongoose.Types.ObjectId.isValid(...)` before credential resolution.
  - Rethrow on `verifyCashfreeOrderStatus` errors inside `processCashfreeWebhook` rather than falling through to `reconcilePaidCashfreeTransaction`.

---

### Finding 3 [High] — Missing Webhook Timestamp Replay Window & Non-Idempotent Side-Effects
- **Locations:**
  - `kernel-os/src/connectors/payments/cashfreeConnector.ts` lines `448–473`, `621–699`
  - `kernel-os/src/connectors/payments/paymentsRouter.ts` lines `767–812`
- **Issue:**
  - `verifyCashfreeWebhookSignature` never validates `x-webhook-timestamp` age/skew (e.g., max ±5 minutes).
  - `reconcilePaidCashfreeTransaction` deduplicates `DentalInvoice.payments` by `transactionRef === paymentId`, but always re-runs `Message.create`, `sendWhatsAppSmartMessage` receipt dispatch, Meta CAPI `Purchase`, `triggerWorkflowsForEvent`, and `broadcastRealtimeEvent` (`x-idempotency-key` is passed to `processCashfreeWebhook` and unused).
- **Exploit:** Replaying a captured webhook request indefinitely passes HMAC validation, or retrying `/verify/:orderId` / webhook delivery dispatches duplicate WhatsApp receipts, CRM internal notes, automation workflows, and Meta CAPI `Purchase` conversions.
- **Fix:**
  - Enforce a 300-second (`5 * 60 * 1000` ms) replay window on `x-webhook-timestamp` inside `verifyCashfreeWebhookSignature`.
  - Atomically check/record processed `(tenantId, paymentId)` (e.g., unique key or existing `Message` / transaction marker on `paymentId`) before executing customer messaging, CAPI, or workflow side-effects.

---

### Finding 4 [High] — Open Redirect / Phishing via Client-Supplied `returnUrl`
- **Locations:**
  - `kernel-os/src/connectors/payments/cashfreeConnector.ts` lines `172–189`
  - `kernel-os/src/connectors/payments/paymentsRouter.ts` lines `654`, `672`
- **Issue:** `POST /api/payments/cashfree/create-order` forwards `req.body.returnUrl` directly to Cashfree `order_meta.return_url` without origin validation.
- **Exploit:** Caller supplies an external attacker URL as `returnUrl`; after paying, the customer is redirected off-domain to a phishing page.
- **Fix:** Validate `returnUrl` origin against `PUBLIC_APP_URL`, `FRONTEND_URL`, and `ALLOWED_ORIGINS`, falling back to `${appBase}/pay/status` on mismatch.

---

### Finding 5 [Medium] — Missing Role Authorization on Cashfree Endpoints (`VIEWER` Allowed)
- **Locations:** `kernel-os/src/connectors/payments/paymentsRouter.ts` lines `618`, `638`, `687`, `740`
- **Issue:** `POST /cashfree/eligible-methods`, `POST /cashfree/create-order`, `POST /cashfree/create-link`, and `GET /cashfree/verify/:orderId` only enforce `requireAuth`, allowing `VIEWER` users to create links/orders, send WhatsApp payment requests, and trigger verification mutations.
- **Exploit:** A `VIEWER` user calls `POST /api/payments/cashfree/create-link` with `notifyViaWhatsApp: true` to spam customers with arbitrary payment links.
- **Fix:** Add `requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'AGENT')` to all four endpoints.

---

## 2. Ready-to-Apply Patches

### Patch A — `kernel-os/src/connectors/payments/cashfreeConnector.ts`
```diff
--- a/kernel-os/src/connectors/payments/cashfreeConnector.ts
+++ b/kernel-os/src/connectors/payments/cashfreeConnector.ts
@@ -86,6 +86,25 @@ function buildPublicAppBase(): string {
   return raw.replace(/\/+$/, '');
 }
 
+function resolveSafeReturnUrl(rawUrl: string | undefined, appBase: string): string {
+  const fallback = `${appBase}/pay/status`;
+  if (!rawUrl) return fallback;
+  try {
+    const parsed = new URL(rawUrl);
+    const allowed = new Set(
+      [
+        appBase,
+        ...(process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()),
+      ]
+        .filter(Boolean)
+        .map((u) => new URL(u).origin)
+    );
+    return allowed.has(parsed.origin) ? parsed.toString() : fallback;
+  } catch {
+    return fallback;
+  }
+}
+
+async function resolveAuthoritativeInvoiceAmount(
+  tenantId: string,
+  invoiceId: string | undefined,
+  fallbackAmount: number
+): Promise<number> {
+  if (!invoiceId) return fallbackAmount;
+  const dentalInv = await DentalInvoice.findOne({ _id: invoiceId, tenantId }).lean();
+  if (dentalInv) {
+    return Number(dentalInv.pendingDue || dentalInv.grandTotal || 0);
+  }
+  const salonInv = await SalonInvoice.findOne({ _id: invoiceId, tenantId }).lean();
+  if (!salonInv) {
+    throw new Error('Invoice not found for this tenant.');
+  }
+  return Number(salonInv.totalAmount || 0);
+}
```

Apply inside `createCashfreeOrder` (`148–173`) and `createCashfreePaymentLink` (`244–260`):
```diff
-  const amountNum = Number(Number(params.amount).toFixed(2));
+  const authoritativeAmount = await resolveAuthoritativeInvoiceAmount(
+    params.tenantId,
+    params.invoiceId,
+    Number(params.amount)
+  );
+  const amountNum = Number(Number(authoritativeAmount).toFixed(2));
   if (!Number.isFinite(amountNum) || amountNum <= 0) {
     throw new Error('Order amount must be greater than 0.');
   }
...
   if (params.customerId) {
-    const cust = await Customer.findById(params.customerId).lean();
+    const cust = await Customer.findOne({ _id: params.customerId, tenantId: params.tenantId }).lean();
...
-  const staticReturnUrl = params.returnUrl || `${appBase}/pay/status`;
+  const staticReturnUrl = resolveSafeReturnUrl(params.returnUrl, appBase);
```

Apply inside `verifyCashfreeOrderStatus`, `verifyCashfreeWebhookSignature`, `reconcilePaidCashfreeTransaction`, and `processCashfreeWebhook`:
```diff
   const order = orderRes.data;
+  const orderTenantId = order?.order_tags?.tenantId ? String(order.order_tags.tenantId) : '';
+  if (orderTenantId && orderTenantId !== String(params.tenantId)) {
+    throw new Error('Order does not belong to the active tenant.');
+  }
```
```diff
   if (!params.rawBody || !params.signature || !params.timestamp || !resolvedSecret) {
     return false;
   }
+  const tsRaw = Number(params.timestamp);
+  if (!Number.isFinite(tsRaw)) return false;
+  const tsMs = tsRaw > 1e12 ? tsRaw : tsRaw * 1000;
+  if (Math.abs(Date.now() - tsMs) > 5 * 60 * 1000) {
+    return false;
+  }
```
```diff
-      if (salonInv.status !== 'paid') {
+      if (salonInv.status !== 'paid' && amountInRupees + 0.01 >= Number(salonInv.totalAmount || 0)) {
         salonInv.status = 'paid';
...
   let customer = customerId
-    ? await Customer.findById(customerId)
+    ? await Customer.findOne({ _id: customerId, tenantId })
     : settledDentalInvoice?.customerId
-    ? await Customer.findById(settledDentalInvoice.customerId)
+    ? await Customer.findOne({ _id: settledDentalInvoice.customerId, tenantId })
     : null;
```
- Also add an idempotency guard keyed by `(tenantId, paymentId)` before executing lines `621–699` (customer note, WhatsApp receipt, Meta CAPI, workflow trigger, SSE broadcast), and rethrow in `processCashfreeWebhook` lines `757–759` instead of falling back to `reconcilePaidCashfreeTransaction`.

---

### Patch B — `kernel-os/src/connectors/payments/paymentsRouter.ts`
```diff
-router.post('/cashfree/eligible-methods', requireAuth, async (req: Request, res: Response) => {
+router.post('/cashfree/eligible-methods', requireAuth, requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'AGENT'), async (req: Request, res: Response) => {
...
-router.post('/cashfree/create-order', requireAuth, paymentLinkLimiter, async (req: Request, res: Response) => {
+router.post('/cashfree/create-order', requireAuth, requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'AGENT'), paymentLinkLimiter, async (req: Request, res: Response) => {
...
-router.post('/cashfree/create-link', requireAuth, paymentLinkLimiter, async (req: Request, res: Response) => {
+router.post('/cashfree/create-link', requireAuth, requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'AGENT'), paymentLinkLimiter, async (req: Request, res: Response) => {
...
-router.get('/cashfree/verify/:orderId', requireAuth, async (req: Request, res: Response) => {
+router.get('/cashfree/verify/:orderId', requireAuth, requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'AGENT'), async (req: Request, res: Response) => {
...
-    if (candidateTenantId && mongoose.Types.ObjectId.isValid(candidateTenantId)) {
+    if (candidateTenantId) {
+      if (!mongoose.Types.ObjectId.isValid(candidateTenantId)) {
+        return res.status(401).json({ error: 'Invalid tenant webhook context.' });
+      }
       const tenant = await Tenant.findById(candidateTenantId)
         .select('paymentGateways.cashfree.webhookSecret paymentGateways.cashfree.secretKey')
         .lean();
       tenantSecret =
         decryptSecret(tenant?.paymentGateways?.cashfree?.webhookSecret) ||
         decryptSecret(tenant?.paymentGateways?.cashfree?.secretKey);
+      if (!tenantSecret && !(process.env.CASHFREE_WEBHOOK_SECRET || process.env.CASHFREE_SECRET_KEY)) {
+        return res.status(401).json({ error: 'Cashfree webhook secret not configured for tenant.' });
+      }
     }
...
-    const rawBody = (req as any).rawBody || JSON.stringify(req.body || {});
+    const rawBody = (req as any).rawBody;
+    if (!rawBody) {
+      return res.status(400).json({ error: 'Raw webhook payload missing.' });
+    }
```

---

## 3. Dependency Remediation (`npm audit` Baseline: 2026-12-04)

### Payment-Path Advisories (`kernel-os`)
- `body-parser` `<1.20.9` (**high**, GHSA-27r3-jxmh-p828, via `express@^4.21.2`)
- `follow-redirects` `1.16.0 - 1.16.1` (**high**, GHSA-mrwp-f3q8-3g9p, via `axios@^1.7.9`)
- `mongoose` `8.0.0 - 8.24.9` (declared `^8.9.5`, **high** — GHSA-gg4r-jv3p-qx3c, GHSA-8332-j7wj-wjw4, GHSA-xfcm-rmv3-crmq; 3 moderate advisories)

### Outside-Payment-Path Advisories
- `kernel-os`: `zod` (`^3.22.5`, high, GHSA-mrhx-c7xc-m3w5), `csv-parse` (`<7.0.2`, moderate), `minimatch`/`nodemon` (moderate, dev)
- `web`: `dompurify` (`<3.5.0`, high), `cross-spawn` (`7.0.0 - 7.0.6`, critical/high on Windows), `@typescript-eslint/*`/`minimatch`/`typescript-eslint` (moderate, dev)

---

## 4. Execution Commands (When Ready to Harden & Verify)

```bash
# 1. Apply Patch A + Patch B (or ask Antigravity to execute this file)

# 2. Update payment-path dependencies (non-breaking)
cd /Users/himanklalani/Projects/tharo-core/kernel-os
npm audit fix
npm audit

# Optional (review breaking changes before running --force for zod v4 / csv-parse v7):
# npm install mongoose@^8.24.10

# 3. Verify backend typecheck & frontend build
cd /Users/himanklalani/Projects/tharo-core/kernel-os && npx tsc --noEmit
cd /Users/himanklalani/Projects/tharo-core/web && npm run build
```

## 5. Additional Pre-Go-Live Checklist (Sandbox -> Production)
- Whitelist production app/checkout domain in Cashfree Merchant Dashboard if adding `cashfree-js` Drop-in / Elements later.
- Swap `CASHFREE_ENV=production` / tenant environment dropdown from `sandbox` to `production`, and configure production `appId`, `secretKey`, and `webhookSecret`.
- Register `https://<production-backend-domain>/api/payments/cashfree/webhook` in Cashfree Dashboard (`PAYMENT_SUCCESS_WEBHOOK`, `PAYMENT_FAILED_WEBHOOK`, `PAYMENT_LINK_EVENT`).
