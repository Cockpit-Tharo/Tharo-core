# ZERO-COST INFRASTRUCTURE SETUP GUIDE (100% FREE PRODUCTION STACK)
## How to Provision and Connect All Services for ₹0 ($0.00 / Month)

---

## 1. MongoDB Atlas M0 Shared Cluster (Database) — ₹0 Forever

1. Go to [mongodb.com/cloud/atlas](https://www.mongodb.com/cloud/atlas) and sign up for a free account.
2. Click **Create Deployment** $\rightarrow$ Select **M0 Free** (512 MB Storage).
3. Select Cloud Provider: **AWS**, Region: **Mumbai (ap-south-1)** (lowest latency for India).
4. Under **Database Access**, create a user `kernel_admin` with a secure password.
5. Under **Network Access**, click **Add IP Address** $\rightarrow$ Enter `0.0.0.0/0` (Allow Access from Anywhere, required for serverless Vercel deployments).
6. Click **Connect** $\rightarrow$ **Drivers (Node.js)** $\rightarrow$ Copy connection string:
   ```env
   MONGO_URI=mongodb+srv://kernel_admin:<password>@cluster0.abcde.mongodb.net/kernel_os?retryWrites=true&w=majority
   ```

---

## 2. Cloudflare R2 (Media Storage Vault) — ₹0 (10 GB Free + $0 Egress)

1. Sign up at [dash.cloudflare.com](https://dash.cloudflare.com).
2. In the left navigation, click **R2 Object Storage**.
3. Click **Create Bucket** $\rightarrow$ Name it `kernel-whatsapp-media`.
4. Click **Settings** $\rightarrow$ Under **Public Development Access**, click **Allow Access** (or connect a custom subdomain like `media.yourdomain.com`).
5. In R2 Overview, click **Manage R2 API Tokens** $\rightarrow$ **Create API Token**.
   - Permissions: **Object Read & Write**
   - Apply to: **Specific bucket: kernel-whatsapp-media**
6. Copy the credentials into `.env`:
   ```env
   R2_ACCOUNT_ID=your_cloudflare_account_id
   R2_ACCESS_KEY_ID=your_r2_access_key_id
   R2_SECRET_ACCESS_KEY=your_r2_secret_access_key
   R2_BUCKET_NAME=kernel-whatsapp-media
   R2_PUBLIC_URL=https://pub-abc123xyz.r2.dev
   ```

---

## 3. Groq Cloud API (Whisper Voice + Llama 3.3 LLM) — ₹0 Forever

1. Go to [console.groq.com](https://console.groq.com) and sign in.
2. In the left menu, click **API Keys** $\rightarrow$ **Create API Key**.
3. Name it `kernel-voice-llm` and copy the secret key.
4. Copy into `.env`:
   ```env
   GROQ_API_KEY=gsk_your_groq_api_key_here
   ```
* **Included Free Tier Limits:**
  - `whisper-large-v3`: 7,200 audio seconds / day (~2 hours of voice notes daily).
  - `llama-3.3-70b-versatile`: 30 requests / minute, 14,400 requests / day.

---

## 4. Pusher Channels (Real-Time WebSockets) — ₹0 Forever

1. Go to [pusher.com](https://pusher.com) and create a free account.
2. Click **Create App** $\rightarrow$ Name it `kernel-realtime`.
3. Cluster: Select **ap2 (Mumbai)** for lowest latency in India.
4. Frontend: Select **React / Next.js**, Backend: Select **Node.js**.
5. Copy App Keys from the **App Keys** tab into `.env`:
   ```env
   PUSHER_APP_ID=your_pusher_app_id
   PUSHER_KEY=your_pusher_key
   PUSHER_SECRET=your_pusher_secret
   PUSHER_CLUSTER=ap2
   ```
* **Included Free Tier Limits:** 200,000 messages / day, 100 concurrent connections.

---

## 5. cron-job.org (The 1-Minute Scheduled Message Ticker) — ₹0 Forever

1. Go to [cron-job.org](https://cron-job.org) and register a free account.
2. Click **Create Cronjob**.
3. **Title:** `Kernel Message Queue Dispatcher`
4. **URL:** `https://your-backend-api.vercel.app/api/cron/dispatch`
5. **Schedule:** Every **1 minute** (`* * * * *`).
6. **Request Method:** `POST`
7. **Headers:** Add authorization header to prevent unauthorized trigger spam:
   - Header Key: `Authorization`
   - Header Value: `Bearer your_super_secret_cron_key_123`
8. Set `.env`:
   ```env
   CRON_SECRET=your_super_secret_cron_key_123
   ```
9. Click **Save**. Now your queue runs every 60 seconds with 100% reliability at ₹0 cost.

---

## 6. Meta Developer Portal (WhatsApp Cloud API)

1. Go to [developers.facebook.com](https://developers.facebook.com) $\rightarrow$ **My Apps** $\rightarrow$ Create App (`Business` type).
2. Add product: **WhatsApp**.
3. In **WhatsApp $\rightarrow$ Configuration**:
   - Webhook URL: `https://your-backend-api.vercel.app/api/webhook`
   - Verify Token: (matches `META_WEBHOOK_VERIFY_TOKEN` in `.env`)
   - Webhook Fields to Subscribe: `messages`, `message_template_status_update`, `phone_number_quality_update`.
4. In **App Settings $\rightarrow$ Basic**, copy your **App Secret**:
   ```env
   META_APP_SECRET=your_meta_app_secret_here
   ```
   *(Used for verifying HMAC-SHA256 signatures on every incoming message).*
