# Tharo OS 3-2-1 Backup Strategy & Cloudflare R2 Lifecycle Policy (₹0 Free Tier)

## 1. Primary Media Bucket (`R2_BUCKET_NAME` & `WEDDING_R2_BUCKET`)
- Keep both buckets **private** (no public `r2.dev` bucket exposure for sensitive documents/clinical media; serve via `GET /api/media/signed-url`).
- Enable **Object Versioning** and an R2 Lifecycle rule expiring non-current versions after **30 days** so accidental overwrites or deletes can be recovered at zero compute cost.

## 2. Nightly Encrypted Off-Site Cold Backup (`R2_BACKUP_BUCKET`)
- Provision a **separate** Cloudflare R2 bucket (e.g. `tharo-db-backups-worm`) with **30-day Object Lock (WORM immutability)** enabled and a dedicated scoped R2 API token (`R2_BACKUP_ACCESS_KEY_ID` / `R2_BACKUP_SECRET_ACCESS_KEY`) that has write-only permissions to `R2_BACKUP_BUCKET`.
- Configure the following GitHub Actions repository secrets for `.github/workflows/nightly-backup.yml` (runs daily at 3:00 AM IST / `21:30 UTC`):
  - `MONGO_URI` (Atlas M0 read-only backup user recommended)
  - `WEDDING_MONGO_URI` (optional, if separate from `MONGO_URI`)
  - `BACKUP_ENCRYPTION_PASSPHRASE` (32+ char random secret stored in password manager)
  - `R2_ACCOUNT_ID`
  - `R2_BACKUP_BUCKET`
  - `R2_BACKUP_ACCESS_KEY_ID`
  - `R2_BACKUP_SECRET_ACCESS_KEY`

## 3. Stage 0 Manual Restore Verification Drill
Run once before onboarding Client #1 (automate via `monthly-restore-drill.yml` at Trigger 1):
```bash
# 1. Download latest encrypted archive + checksum from R2_BACKUP_BUCKET
aws s3 cp "s3://$R2_BACKUP_BUCKET/backups/core/<YYYY>/<MM>/<DD>/<file>.archive.gz.enc" ./backup.enc \
  --endpoint-url "https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com" --region auto

# 2. Decrypt and restore into a local/scratch MongoDB instance
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in ./backup.enc -pass env:BACKUP_ENCRYPTION_PASSPHRASE \
  | mongorestore --uri="mongodb://127.0.0.1:27017/tharo_restore_drill" --archive --gzip --drop
```
