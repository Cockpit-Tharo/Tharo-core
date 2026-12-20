# Salon OS — Pre-Deployment Kit (`docs/pre-deployment/`)

Complete, step-by-step pre-deployment runbooks for launching **Salon OS** (`salon.tharo.tech`) at **₹0/month fixed cost (Stage 0)** and scaling cleanly without data migration.

---

## Execution Order Before Onboarding Client #1

| Step | Guide | What You Do | Cost |
|---|---|---|---|
| **1** | [01-HOSTING-AND-SECRETS.md](./01-HOSTING-AND-SECRETS.md) | Set up MongoDB Atlas M0, Cloudflare R2, Render (`kernel-os/`), Vercel (`web/`), DNS, and random secrets | **₹0** *(card on R2, ₹0 under 10 GB)* |
| **2** | [02-CRON-AND-MONITORING.md](./02-CRON-AND-MONITORING.md) | Configure `cron-job.org` pings (`/health` & `/api/cron/dispatch`), `/status`, optional Sentry, & GitHub nightly backups | **₹0** |
| **3** | [03-META-WHATSAPP-REVIEW.md](./03-META-WHATSAPP-REVIEW.md) | Wire Meta webhook, legal URLs, and complete Meta Tech Provider App Review for Embedded Signup | **₹0** |
| **4** | [04-CASHFREE-GO-LIVE.md](./04-CASHFREE-GO-LIVE.md) | *(Once bank account is active)* Plug in Cashfree prod keys, whitelist domains, register webhooks, run ₹1 test | **₹0/mo** *(~2% txn fee)* |
| **5** | [05-LIVE-SMOKE-TEST-AND-SCALING.md](./05-LIVE-SMOKE-TEST-AND-SCALING.md) | Run 5-minute live smoke test, review "Coming Soon" controls, and follow Stage 0 → Paid scaling triggers | **₹0** → **$7/mo** later |

---

## Related Reference Docs in `docs/`
* [CASHFREE_INTEGRATION.md](../CASHFREE_INTEGRATION.md) & [CASHFREE_SECURITY_HARDENING.md](../CASHFREE_SECURITY_HARDENING.md) — Technical Cashfree v6 API integration & security audit notes
