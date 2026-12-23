# 03 — Meta WhatsApp & Tech Provider App Review

Required before outside salon clients can use **Connect via Meta** (Embedded Signup / CoEx) in production.

---

## 1. Domain & Business Verification Status
- [x] Business verification (`THARO TECHNOLOGIES LLP`) and root domain (`tharo.tech`) verification in Meta Business Portfolio.
- [x] Legal & Data Deletion routes live in code:
  * `/privacy`
  * `/terms`
  * `/data-deletion`
  * `POST /api/meta/data-deletion`

---

## 2. Meta Developer Dashboard Configuration
- [ ] Under **App Settings → Basic**, set direct HTTP 200 URLs (note: `salon.tharo.tech` routes redirect to `tharo.tech`, and Meta expects direct HTTP 200 responses):
  * **Privacy Policy URL:** `https://tharo.tech/privacy`
  * **Terms of Service URL:** `https://tharo.tech/terms`
  * **User Data Deletion Instructions URL:** `https://tharo.tech/data-deletion`
  * **User Data Deletion Callback URL:** `https://api.tharo.tech/api/meta/data-deletion`
- [ ] Under **WhatsApp → Configuration**, set Webhook Callback URL:
  * **Callback URL:** `https://api.tharo.tech/api/webhook`
  * **Verify Token:** `<your META_WEBHOOK_VERIFY_TOKEN>`
- [ ] Subscribe to all 11 webhook fields:
  * `messages`, `message_template_status_update`, `template_category_update`, `account_update`, `phone_number_quality_update`, `phone_number_name_update`, `business_capability_update`, `user_id_update`, `smb_message_echoes`, `smb_app_state_sync`, `history`.
- [ ] Set required environment variables on Render (`kernel-os`) and Vercel (`web`):
  * Render: `META_APP_ID`, `META_APP_SECRET`, `META_EMBEDDED_SIGNUP_CONFIG_ID`, `META_WEBHOOK_VERIFY_TOKEN`, `META_GRAPH_API_VERSION`, `META_CLOUD_API_PIN`.
  * Vercel: `NEXT_PUBLIC_META_GRAPH_API_VERSION`.

---

## 3. App Review Submission
- [ ] Record clean screencasts showing:
  1. Salon owner clicking **Connect via Meta v5** inside Settings (`Team & Channels`) and completing Embedded Signup.
  2. Receiving an inbound WhatsApp message inside **Chats** and replying.
  3. Creating/syncing a WhatsApp template inside **Templates**.
- [ ] Submit App Review requesting **ONLY** `whatsapp_business_management` and `whatsapp_business_messaging` (plus `business_management` only if auto-selected by the Facebook Login for Business configuration).
- [ ] Provision a dedicated non-PII, non-2FA reviewer test account on `salon.tharo.tech` (never enable `devRouter` in production).
- [ ] Test **Connect via Meta v5** with a live non-developer test number once Meta approves.
