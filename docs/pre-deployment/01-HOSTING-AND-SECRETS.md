# 01 — Hosting, Database, Storage & Secrets

Set up the core infrastructure and environment variables before deploying `kernel-os/` and `web/`.

---

## 1. MongoDB Atlas (Free M0 — 512 MB)
- [ ] Create a free **M0** cluster in MongoDB Atlas (region closest to Render, e.g., Mumbai `ap-south-1` / Singapore).
- [ ] Under **Network Access**, add `0.0.0.0/0` (required for Render dynamic outbound IPs).
- [ ] Under **Database Access**, create a DB user with Read/Write permissions.
- [ ] Copy the connection string into `MONGO_URI`.

---

## 2. Cloudflare R2 (Free up to 10 GB Storage, ₹0 Egress)
> **Important:** In `NODE_ENV=production`, `kernel-os` fails closed if R2 credentials are missing because Render wipes local files on every restart.

- [ ] Create private primary media bucket `kernel-whatsapp-media` in Cloudflare R2, enable **Object Versioning**, and set a lifecycle rule expiring non-current versions after **30 days**.
- [ ] Generate an **R2 API Token** with **Object Read & Write** permissions on that bucket and save:
  * `R2_ACCOUNT_ID`
  * `R2_ACCESS_KEY_ID`
  * `R2_SECRET_ACCESS_KEY`
  * `R2_BUCKET_NAME=kernel-whatsapp-media`
- [ ] Create a **separate** WORM backup bucket (e.g. `tharo-db-backups-worm`) with **30-day Object Lock (WORM)** enabled for nightly MongoDB backups (see `02-CRON-AND-MONITORING.md`).

---

## 3. Generate Random Security Secrets (₹0)
Run `openssl rand -hex 32` locally to generate distinct random values for:
- [ ] `JWT_ACCESS_SECRET`
- [ ] `JWT_REFRESH_SECRET`
- [ ] `CONNECTOR_ENCRYPTION_KEY`
- [ ] `PORTAL_ENCRYPTION_KEY`
- [ ] `CRON_SECRET`
- [ ] `OMNICHANNEL_INGEST_SECRET`
- [ ] `PUBLIC_LINK_SECRET` & `INTERNAL_HMAC_SECRET`
- [ ] `HQ_JWT_SECRET` *(64+ chars, never reuse `JWT_ACCESS_SECRET`)*
- [ ] `META_WEBHOOK_VERIFY_TOKEN`
- [ ] `HQ_TOTP_SECRET` *(generate a Base32 authenticator secret and scan into Google Authenticator / 1Password for `/hq` 2FA login)*

---

## 4. Deploy Backend (`kernel-os/`) on Render (Free Tier)
- [ ] Create a **Web Service** on Render:
  * **Root Directory:** `kernel-os`
  * **Build Command:** `npm install && npm run build`
  * **Start Command:** `npm start`
- [ ] Add these required environment variables (full template in [kernel-os/.env.example](../../kernel-os/.env.example)):
  ```env
  NODE_ENV=production
  NODE_OPTIONS=--max-old-space-size=384
  PORT=5000
  ENABLE_DEV_ROUTER=false
  # Remove/unset DEMO_SEED_SECRET once live onboarding starts
  ENABLE_IN_PROCESS_CRON=false
  HQ_REQUIRE_TOTP=true
  HQ_OWNER_EMAILS=himanklalani@gmail.com
  REDIS_URL=
  BULLMQ_ENABLED=false
  PUSHER_ENABLED=false

  ALLOWED_ORIGINS=https://app.tharo.tech,https://salon.tharo.tech,https://api.tharo.tech,https://hq.tharo.tech
  COOKIE_DOMAIN=.tharo.tech
  PUBLIC_APP_URL=https://salon.tharo.tech
  PUBLIC_BACKEND_URL=https://api.tharo.tech
  FRONTEND_URL=https://salon.tharo.tech

  # AI & Voice (Free tiers)
  GROQ_API_KEY=
  GEMINI_API_KEY=
  ```
- [ ] Add `MONGO_URI`, R2 variables, generated secrets, and Meta/Cashfree variables.
- [ ] Attach custom domain `api.tharo.tech` in Render + update DNS.
- [ ] *(Optional one-time)* Run `npm run seed:launch-salons` against production MongoDB if you want **Central Salon Thane** (`himanklalani@gmail.com`) and **Santosh Salon** (`rathodronak006@gmail.com`) pre-loaded.

---

## 5. Deploy Frontend (`web/`) on Vercel (Free Hobby, Personal Repo)
- [ ] Import **`Cockpit-Tharo/Tharo-core`** (`https://github.com/Cockpit-Tharo/Tharo-core.git`, mirror synced from `origin` via `git push personal develop`):
  * Set **Root Directory** to `web` (and use `kernel-os` as **Root Directory** on Render from the same personal repo).
  * **Framework Preset:** `Next.js`
- [ ] Set Vercel Environment Variables (template in [web/.env.example](../../web/.env.example)):
  ```env
  KERNEL_API_URL=https://api.tharo.tech
  NEXT_PUBLIC_API_URL=https://api.tharo.tech
  NEXT_PUBLIC_APP_URL=https://salon.tharo.tech
  NEXT_PUBLIC_APP_BASE_URL=https://salon.tharo.tech
  NEXT_PUBLIC_VERTICAL_HOSTS={"salon":"salon.tharo.tech","wedding":"weds.tharo.tech"}
  NEXT_PUBLIC_SENTRY_DSN=
  ```
- [ ] Attach custom domains `salon.tharo.tech`, `app.tharo.tech`, and `hq.tharo.tech` in Vercel + DNS.

---

## 6. What You Can Safely Leave Blank / Off at Stage 0
* **Email Automation (`RESEND_API_KEY` / SMTP):** Not needed for Salon OS (staff invites use `/accept-invite` links; customer reminders/bills use WhatsApp).
* **Redis & Pusher (`REDIS_URL`, `BULLMQ_ENABLED=false`, `PUSHER_ENABLED=false`):** In-memory fallback + built-in SSE work out of the box.
* **Server Razorpay / Stripe (`RAZORPAY_*`, `STRIPE_*`):** Clients connect their own POS gateway keys inside **Settings → Connectors**.
* **Plivo / Twilio & Google Maps (`GOOGLE_MAPS_API_KEY`):** Skip unless selling +91 calling or Google Places rating sync.
