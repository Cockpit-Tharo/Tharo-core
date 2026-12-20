# 05 — Final Live Smoke Test, Scaling Triggers & Deferred Controls

---

## 1. 5-Minute Live Smoke Test on `https://salon.tharo.tech`
Run once on production before onboarding Salon #1:
- [ ] Visit `https://salon.tharo.tech/status` → confirm Backend API + MongoDB are green.
- [ ] Log in as an admin → enroll 2FA (`Settings → Security, 2FA & White-Label`) → log out → log back in with the 6-digit TOTP code.
- [ ] Open **Schedule** → create an appointment → test public consent QR (`/forms/fill`) & verify allergy flag + R2 upload.
- [ ] Open **POS** → create a bill with GST + Gift Card → close **Cash Shift (Z-Report)** and verify expected cash math.
- [ ] Click a Dashboard KPI tile (e.g., **Unbilled**) → verify it opens the target page with the removable **`Showing: ... · Clear`** pill.
- [ ] Open **Pipo AI** → run a quick Salon command (`Alt+V` or text).

---

## 2. Stage 0 → Paid Scaling Path (Zero Data Migration)
* **Stage 0 (0–2 Early/Demo Salons — ₹0/mo):** Free Vercel + Render Free + cron-job.org + Atlas M0 + Cloudflare R2 Free + Groq/Gemini Free (`BULLMQ_ENABLED=false`, `PUSHER_ENABLED=false`).
* **Trigger 1 (First Paying Clients / ~2–5 Salons):** Upgrade **Render** to Starter ($7/mo) to eliminate cold-start spin-downs; add persisted 256 MB Redis (`noeviction`) + `BULLMQ_ENABLED=true` when queue volume grows, and upgrade Vercel Hobby → Pro ($20/mo) for commercial compliance.
* **Trigger 2 (5–25 Paying Salons):** Upgrade Atlas M0 → **Atlas Flex** (`ap-south-1`), split Render API (`QUEUE_MODE=api`) + dedicated Worker (`QUEUE_MODE=worker`), and set a small pay-as-you-go cap on Groq/Gemini.
* **Trigger 3 (25–80+ Salons / Strict SLA):** Upgrade Atlas to **Dedicated M10+** with PITR + `getTenantDb(tenantId)` Pool-to-Silo isolation, optionally enable `PUSHER_ENABLED=true`, and lock `HQ_ALLOWED_CIDRS` to static office/VPN IPs.
* **Trigger 4 (>40 Clients / Cost Exit):** Lift-and-shift `kernel-os/Dockerfile` (API + Worker + persisted Redis with `--maxmemory-policy noeviction --appendonly yes`) onto a Managed VPS behind Cloudflare DNS/WAF.

---

## 3. Intentionally Deferred ("Coming Soon") Controls
These 17 governance keys in `UNIMPLEMENTED_SALON_POLICY_KEYS` ([salonPolicy.ts](../../kernel-os/src/core/salon/salonPolicy.ts#L518-L536)) persist in DB and are badged **"Coming Soon"** in Settings so owners are never misled:
* `tipPromptEnabled`, `tipPresets`, `tipPoolingMode`
* `autoBufferMinutes`, `highTicketDepositThreshold`, `highTicketDepositPct`, `cancellationForfeitHours`
* `pointsExpiryDays`, `backbarAutoDeductOn`, `autoDraftPoOnLowStock`
* `pipoConfirmLockHighRisk`, `pipoTonePreset`
* `customBookingDomain`, `brandAccentHex`, `sharedDeskIdleLockHours`, `cashRegisterIpAllowlist`
* `maskCustomerPhoneForNonAdmin` *(left unmasked on Salon endpoints per launch spec)*
