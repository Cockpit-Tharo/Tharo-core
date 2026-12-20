# 04 — Cashfree PG Go-Live Checklist

Complete this once your company bank account is open and Cashfree KYC is approved.  
*(Razorpay remains isolated strictly as a salon-connected POS gateway inside **Settings → Connectors**.)*

---

## 1. Environment Variables (Render)
- [ ] Switch from sandbox to production in Render `.env`:
  ```env
  CASHFREE_ENV=production
  CASHFREE_APP_ID=PROD_...
  CASHFREE_SECRET_KEY=...
  CASHFREE_WEBHOOK_SECRET=...
  ```
- [ ] Keep `CASHFREE_ENV=sandbox` with sandbox keys during staging tests.

---

## 2. Cashfree Dashboard Whitelisting & Webhooks
- [ ] **Whitelist Production Domains:** Go to **Cashfree Dashboard → Developers → Whitelisting** and add:
  * `https://salon.tharo.tech`
  * `https://app.tharo.tech`
- [ ] **Register Production Webhooks (`v2025-01-01`):**
  * `https://api.tharo.tech/api/saas/webhooks/cashfree` *(SaaS plan upgrades, Pipo AI credits, Calling credits, +91 DID, Wallet top-ups)*
  * `https://api.tharo.tech/api/payments/cashfree/webhook` *(POS / Payment links)*
- [ ] **Firewall / IP Allowlist:** If restricting inbound webhook traffic, whitelist Cashfree's official production webhook IPs.

---

## 3. Mandatory ₹1 Live Verification Before Client #1
- [ ] Trigger a **₹1** live top-up or test order on `salon.tharo.tech`.
- [ ] Confirm `/pay/status` resolves cleanly and credits/plan tier update idempotently via webhook.
- [ ] Issue a full **₹1 refund** from Cashfree Dashboard and verify cleanup.
