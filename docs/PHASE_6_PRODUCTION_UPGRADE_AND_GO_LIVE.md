# Phase 6: Payment-Triggered Production Upgrades, Go-Live & Scaling Runbook

> **Purpose:** Operational & infrastructure graduation playbook for **Tharo OS** (`kernel-os` + `web`).
> Phases 0–5 hardened the codebase so you can launch demos at **₹0/month** on Free Tiers without crash, security, or data-loss bugs. **Phase 6** defines the exact **Pre-Go-Live Security Checklist** and **Revenue-Triggered Upgrade Thresholds** so you never pay for infrastructure early—and never hit a ceiling when paying clients onboard.

---

## 1. Stage 0 Baseline (`₹0 / month` — Pre-Revenue & Demo MVP)

| Layer | Free-Tier Configuration | Key Guardrails Already Built (Phases 0–5) |
|---|---|---|
| **Backend API (`kernel-os`)** | **1× Render Free Web Service** (`0.5c-512mb`) | Multi-stage `kernel-os/Dockerfile`, `NODE_OPTIONS=--max-old-space-size=384`, `SIGTERM` drain, `/health` 503 readiness, `cron-job.org` hitting `/health` (10–14m) & `/api/cron/dispatch` (1–2m) |
| **Background Dispatch** | In-process dispatcher (`BULLMQ_ENABLED=false`) | Hardened Mongo `ScheduledMessage` atomic claim + `acquireLock('cron:dispatch', 55000)` |
| **Redis (Cache / Locks)** | **Render Key Value Free (`25 MB`)** | Dedicated strictly to fail-open cache, HyperLogLog tier counters (`~12KB`/channel), rate limits, and distributed locks; zero BullMQ key churn |
| **Database** | **MongoDB Atlas Free M0 (`512 MB`)** | `maxPoolSize: 15`, `minPoolSize: 2`, compound `tenantId`-leading indexes, TTL cleanup on logs/sessions/runs/dead-letters, `useDb('tharo_wedding_os')` |
| **Media & WORM Backups** | **Cloudflare R2 Free (`10 GB`)** + GitHub Actions | Streaming 5 MB multipart uploads (`queueSize: 1`), private bucket + signed URLs, 3 AM IST encrypted `mongodump` → R2 WORM bucket (`docs/BACKUP_AND_R2_POLICY.md`) |
| **Frontend & Edge** | **Vercel Hobby Free** (`app.tharo.tech`, `weds.tharo.tech`, `hq.tharo.tech`) | Direct browser-to-Render SSE (`api.tharo.tech`), `PUSHER_ENABLED=false`, Sentry Free (`SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN`) |

---

## 2. Pre-Go-Live Checklist (Mandatory Before Client #1 Goes Live)

Run every item below before switching from demo testing to live paying customers:

### 2.1 Owner Control Plane (`hq.tharo.tech`) Hardening
- [ ] **Enable Mandatory 2FA (TOTP):** Set `HQ_REQUIRE_TOTP=true` in `kernel-os` production env vars (replacing Stage 0 `HQ_REQUIRE_TOTP=false`).
- [ ] **Load `HQ_TOTP_SECRET` into Authenticator App:** Generate a Base32 secret (`totpService.generateTotpSecret()`), save `HQ_TOTP_SECRET` on Render, and scan/import the `otpauth://` URI into Google Authenticator / 1Password / Apple Passwords.
- [ ] **Restrict Founder Allowlist & IPs:** Set `HQ_OWNER_EMAILS` strictly to founder emails and optionally configure `HQ_ALLOWED_CIDRS` (office/VPN static IP CIDRs).
- [ ] **Verify Isolated Secrets:** Confirm `HQ_JWT_SECRET` (64+ chars) is **strictly distinct** from `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`.

### 2.2 Strip Demo Seeding & Verify Production Secrets
- [ ] **Disable Dev & Demo Routes:** Set `ENABLE_DEV_ROUTER=false` and remove/unset `DEMO_SEED_SECRET` once live client onboarding begins so `/api/dev/*` returns `404` in production.
- [ ] **Verify All Production Cryptographic Secrets:** Confirm non-default values for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CONNECTOR_ENCRYPTION_KEY`, `PORTAL_ENCRYPTION_KEY`, `PUBLIC_LINK_SECRET`, `CRON_SECRET`, and `INTERNAL_HMAC_SECRET`.
- [ ] **Verify Custom Domains & Cookie Scope:**
  - `app.tharo.tech`, `weds.tharo.tech`, `hq.tharo.tech` → Vercel (or frontend host)
  - `api.tharo.tech` → `kernel-os`
  - `COOKIE_DOMAIN=.tharo.tech`, `ALLOWED_ORIGINS=https://app.tharo.tech,https://weds.tharo.tech,https://api.tharo.tech,https://hq.tharo.tech`

### 2.3 Cashfree Payments & Subscriptions Go-Live (`docs/CASHFREE_SECURITY_HARDENING.md` Section 5)
- [ ] Whitelist `https://app.tharo.tech` (and checkout return domains) inside Cashfree Merchant Dashboard (Payment Gateway + Subscriptions).
- [ ] Register production webhook `POST https://api.tharo.tech/api/payments/cashfree/webhook` and set production `CASHFREE_WEBHOOK_SECRET`.
- [ ] Swap `CASHFREE_ENV=production` along with live `CASHFREE_APP_ID` and `CASHFREE_SECRET_KEY`.
- [ ] Run one live ₹1–₹10 end-to-end payment + webhook verification test before onboarding merchants.

### 2.4 Backup & Restore Verification
- [ ] Verify Cloudflare R2 Object Versioning is active on the primary media bucket and **30-day Object Lock (WORM)** is active on the backup/audit bucket (`R2_BACKUP_BUCKET` / `R2_WORM_AUDIT_BUCKET`).
- [ ] Run **1 manual local decrypt + `mongorestore` test** from a nightly GitHub Actions archive against a scratch local MongoDB instance to confirm backup integrity.

---

## 3. Payment-Triggered Infrastructure Scaling Ladder

> Currency baseline: `~₹95 / USD` (including ~2–3.5% Indian card forex markup + GST where applicable).

| Stage & Revenue Trigger | `kernel-os` API | Background Worker | Redis (`Key Value`) | MongoDB Atlas | R2 & Backups | Frontend & Realtime | Est. Monthly Cost |
|---|---|---|---|---|---|---|---|
| **Stage 0: Pre-Revenue / Demo** (`0` paying clients) | 1× Render Free (`0.5c-512mb`, `cron-job.org` 12m pinger) | In-process (`BULLMQ_ENABLED=false`) | Free `25 MB` (cache/locks/HLL only) | Free M0 (`512 MB`, `100 ops/s`) | R2 Free (`<10 GB`) + nightly GH Actions dump | Vercel Hobby Free + Direct SSE (`PUSHER_ENABLED=false`) | **₹0 / mo** (`$0`) |
| **Trigger 1: Client #1 Pays** (`1–5` paying clients @ ₹3k–₹5k/mo) | **Render Starter `0.5c-512mb` ($7 / ₹665)** — zero spin-down! | Flip **`BULLMQ_ENABLED=true`** (in-process priority + bulk queues) | **Persisted `256 MB` (`$10 / ₹950`, `noeviction`)** *(mandatory for BullMQ)* | Free M0 (`$0`) while DB `<350 MB` & `<100 ops/s` | R2 Free (`$0`) + add `.github/workflows/monthly-restore-drill.yml` | **Render Static/Node `$7`** or **Vercel Pro `$20`** (replace Hobby commercial demo tier) | **₹2,280 – ₹3,515 / mo** |
| **Trigger 2: 5–25 Paying Clients** (`~₹25k–₹1L` MRR) | **Render `1c-2g` (`$25 / ₹2,375`)** | **Dedicated Worker `0.5c-512mb` (`$7 / ₹665`)** with `QUEUE_MODE=worker` | Persisted `256 MB` (`$10 / ₹950`) | **Atlas Flex (`5 GB`, daily snapshots, 500 ops/s burst): `$8–$20`** (`$30` cap) | ~50 GB R2 (`~$0.75`) + WORM + monthly restore CI | Vercel Pro (`$20`) or Render (`$7`) + Direct SSE | **₹5,500 – ₹7,900 / mo** |
| **Trigger 3: 25–80+ Clients / Strict SLA** | **Render Pro Workspace `$25` + 1–2× `1c-2g` API (`$25–$50`)** | **Dedicated Worker `1c-2g` (`$25 / ₹2,375`)** | **Persisted `1 GB` (`$20 / ₹1,900`)** | **Atlas Dedicated M10 + PITR Backup (`~$67–$77` in Mumbai `ap-south-1`)** + `getTenantDb(tenantId)` Pool+Silo | ~200 GB R2 (`~$3`) + Atlas PITR | Vercel Pro (`$20`) + optional `PUSHER_ENABLED=true` | **₹16,300 – ₹18,500 / mo** |
| **Trigger 4: >40 Clients / Cost Exit** | Lift-and-shift **`kernel-os/Dockerfile`** API + Worker onto **Managed VPS** | Dedicated VPS Worker container (`QUEUE_MODE=worker`) | Local VPS Redis (`noeviction`, AOF persisted) | Atlas M20+ or Sharded (`tenantId` already leading key in all compound indexes) | R2 WORM + Atlas PITR | Cloudflare CDN/WAF + Direct SSE | **~40–50% fixed infra savings** |

---

## 4. Exact Env & Code Switches Per Trigger

### Trigger 1 Action Checklist (First Paying Client)
1. **Upgrade Render API** from Free → Starter (`0.5c-512mb`, `$7/mo`) and remove external idle-keepalive pingers if no longer needed (keep `cron-job.org` or Render Cron on `/api/cron/dispatch` every 1–2 min as a safety net).
2. **Provision Persisted 256 MB Redis** with `maxmemory-policy noeviction` (verify startup logs show zero eviction warning).
3. **Flip BullMQ Active:**
   ```env
   BULLMQ_ENABLED=true
   ```
   This activates fair-share `tharo_priority_transactional` (OTPs/bookings/replies) + `tharo_bulk_broadcast` + `workflow_delay` queues.
4. **Move off Vercel Hobby:** Upgrade to Vercel Pro (`$20/mo`) or host Next.js standalone on Render (`$7/mo`) for commercial production compliance.
5. **Automate Monthly Restore Drill:** Add `.github/workflows/monthly-restore-drill.yml` to download the latest encrypted R2 dump, decrypt, restore into a temporary Mongo service container, and assert collection counts + exit `0`.

### Trigger 2 Action Checklist (Dedicated Worker Separation)
1. Deploy a second Render Background Worker using the **same** `kernel-os/Dockerfile` image:
   - API service: `QUEUE_MODE=api` (serves HTTP + SSE + enqueues jobs)
   - Worker service: `QUEUE_MODE=worker` (runs BullMQ workers + cron sweeps cleanly off the API event loop)
2. Upgrade MongoDB Atlas from Free M0 → **Atlas Flex** (`ap-south-1` Mumbai) when storage passes `350 MB` or ops/sec approaches `80–100`.

### Trigger 3 Action Checklist (Enterprise Pool-to-Silo Isolation)
1. Upgrade Atlas to **Dedicated M10+** (`ap-south-1`) with Continuous PITR Cloud Backups.
2. For enterprise tenants requiring dedicated database isolation, provision their dedicated MongoDB cluster URI env key and set `Tenant.dbClusterUriKey` — `getTenantDb(tenantId)` (`kernel-os/src/core/db/tenantDbRegistry.ts`) routes their queries automatically with zero code rewrites.
3. Flip `HQ_ALLOWED_CIDRS` to static office/VPN IPs and review `SupportAccessRequest` WORM exports weekly in `/hq`.

### Trigger 4 Action Checklist (Managed VPS Lift-and-Shift)
1. Build and run `kernel-os/Dockerfile` directly on Docker Compose / Swarm / Kubernetes on a Managed VPS (e.g., Hetzner / DigitalOcean / AWS Lightsail):
   - Container 1: `kernel-os` API (`QUEUE_MODE=api`, `NODE_OPTIONS=--max-old-space-size=1536`)
   - Container 2: `kernel-os` Worker (`QUEUE_MODE=worker`)
   - Container 3: Persisted Redis (`--maxmemory-policy noeviction --appendonly yes`)
2. Keep Cloudflare DNS/WAF in front of `api.tharo.tech` and Cloudflare R2 for zero-egress media & WORM audit archives.
