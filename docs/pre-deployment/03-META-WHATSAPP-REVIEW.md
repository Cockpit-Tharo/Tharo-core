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
- [ ] Under **App Settings → Basic**, verify Privacy Policy URL, Terms of Service URL, and User Data Deletion Callback URL point to `https://salon.tharo.tech/...` (or `https://tharo.tech/...`).
- [ ] Under **WhatsApp → Configuration**, set Webhook Callback URL:
  * **Callback URL:** `https://api.tharo.tech/api/webhook`
  * **Verify Token:** `<your META_WEBHOOK_VERIFY_TOKEN>`
- [ ] Subscribe to `messages`, `message_template_status_update`, and `account_update` webhook fields.
- [ ] Copy `META_APP_ID`, `META_APP_SECRET`, and `META_EMBEDDED_SIGNUP_CONFIG_ID` into Render `.env`.

---

## 3. App Review Submission
- [ ] Record clean screencasts showing:
  1. Salon owner clicking **Connect via Meta** inside Settings (`Team & Channels`) and completing Embedded Signup.
  2. Receiving an inbound WhatsApp message inside **Chats** and replying.
  3. Creating/syncing a WhatsApp template inside **Templates**.
- [ ] Submit App Review for `whatsapp_business_management` and `whatsapp_business_messaging` (plus `business_management` if requested).
- [ ] Test **Connect via Meta** with a live non-developer test number once Meta approves.
