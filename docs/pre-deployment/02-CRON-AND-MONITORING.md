# 02 — External Cron, Health Monitoring & Backups

Because `ENABLE_IN_PROCESS_CRON=false` is set for Stage 0 free-tier efficiency, external cron triggers handle scheduled WhatsApp messages, waitlist hold expiries, and payment recovery sweeps.

---

## 1. Set Up `cron-job.org` (Free)

### Job A — Keep Render Backend Awake
- [ ] **Title:** `Tharo Kernel Keep-Alive`
- [ ] **Method:** `GET`
- [ ] **URL:** `https://api.tharo.tech/health`
- [ ] **Schedule:** Every **12 minutes**

### Job B — Scheduled Reminders & Salon Sweeps
- [ ] **Title:** `Tharo Cron Dispatch`
- [ ] **Method:** `POST`
- [ ] **URL:** `https://api.tharo.tech/api/cron/dispatch`
- [ ] **Header:** `Authorization: Bearer <your CRON_SECRET>`
- [ ] **Schedule:** Every **1–2 minutes**
- [ ] **Verify:** Check cron-job.org execution history returns HTTP `200` (not `401` or `503`).

---

## 2. Public Status Page Check
- [ ] Visit `https://salon.tharo.tech/status` after deploy.
- [ ] Confirm Backend API latency, MongoDB connection, and runtime status show **Operational**.

---

## 3. Optional Error Tracking (Sentry Free Tier — ₹0)
- [ ] Create a free Sentry project (5,000 errors/month free).
- [ ] Add `SENTRY_DSN` on Render and `NEXT_PUBLIC_SENTRY_DSN` on Vercel.
- [ ] *(Leave blank if you want Sentry disabled.)*

---

## 4. Nightly MongoDB Backup Workflow (`.github/workflows/nightly-backup.yml`)
Runs daily at 3:00 AM IST (`21:30 UTC`) and uploads AES-256 encrypted `mongodump` archives to your R2 WORM bucket.
- [ ] Open GitHub Repository **Settings → Secrets and variables → Actions** and configure all 7 secrets:
  * `MONGO_URI` *(Atlas M0 read-only backup user recommended)*
  * `WEDDING_MONGO_URI` *(optional, only if separate from `MONGO_URI`)*
  * `BACKUP_ENCRYPTION_PASSPHRASE` *(32+ char random secret saved in your password manager)*
  * `R2_ACCOUNT_ID`
  * `R2_BACKUP_BUCKET` *(30-day Object Lock WORM bucket)*
  * `R2_BACKUP_ACCESS_KEY_ID` *(write-only token scoped to `R2_BACKUP_BUCKET`)*
  * `R2_BACKUP_SECRET_ACCESS_KEY`
- [ ] Trigger a manual `workflow_dispatch` run on `.github/workflows/nightly-backup.yml` and run **1 local decrypt + `mongorestore` test** before Client #1 goes live:
  ```bash
  aws s3 cp "s3://$R2_BACKUP_BUCKET/backups/core/<YYYY>/<MM>/<DD>/<file>.archive.gz.enc" ./backup.enc \
    --endpoint-url "https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com" --region auto

  openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in ./backup.enc -pass env:BACKUP_ENCRYPTION_PASSPHRASE \
    | mongorestore --uri="mongodb://127.0.0.1:27017/tharo_restore_drill" --archive --gzip --drop
  ```
