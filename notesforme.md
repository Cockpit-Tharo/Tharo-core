Great question — **"giving advice"** has to work differently depending on **who** is asking (your CRM user inside Pipo vs. an end-buyer on WhatsApp), while still staying fast, cheap, and impossible to hallucinate:

---

### 1. When Your CRM User Asks Pipo for Advice *(Inside Pipo Drawer)*
*Examples: "Who should I call first today?", "Why are deals stuck?", "Match a property for this ₹5 Cr Worli buyer", "Draft a reply to handle this discount objection"*

Instead of letting Gemini guess generic textbook tips (or dumping your entire database into the prompt):

1. **Compact Diagnostic Snapshot (`Scoped Read Tools`, capped `< 8K` tokens):**
   - Pipo runs `1–3` tight, `tenantId`-locked MongoDB queries depending on the question—for example pulling **top 5 Hot/SLA-breached leads**, **funnel stage counts**, and **top 5 matching projects/units** (`name`, `budget`, `config`, `stage`, `lastCallSummary`).
2. **Domain SOP + System Knowledge Injection:**
   - Injects a compact **playbook prompt** for the active OS (`Channel Partner OS`: SLA, tag validity, site visit conversion; `Salon`: rebooking, no-shows; `Clinic`: follow-ups) + Tharo workflow help docs.
3. **Strict Grounding Guardrails (`temperature: 0.2`):**
   - `0.2` sounds natural enough to advise and draft replies, without inventing facts like `0.7+` does.
   - **Rule:** Pipo **must** cite actual names/numbers from the DB tool output (*e.g., "Call Vikram Roy first — Hot 88/100, ₹6 Cr budget, 15m SLA breached"*), and whenever it recommends a workflow (*"Send brochure / Move stage / Book visit"*), it attaches a **1-click action chip** inside Pipo.
   - **Off-topic shield:** Refuses unrelated ChatGPT prompts (*coding, essays, general trivia*) so users don't burn your credits on personal ChatGPT usage.
4. **Exact Cost:** Same **`₹0.08 – ₹0.13`** (`1–2 Credits`) as Strict DB Q&A because snapshots stay compact.

---

### 2. When an End-Customer Asks for Advice on WhatsApp *(Auto-Reply ON)*
*Examples from a buyer: "Ready to move or under construction in Bandra?", "Is OC received?", "Can you give 8% discount?", "Should I invest here?"*

Customer-facing replies use tighter guardrails (`temperature: 0.2`, `maxOutputTokens: 220`) and a **3-Path Safety Router**:

1. **Grounded Catalog / FAQ Advice (`In KB or Listings`):**
   - Uses `tenant.aiConfig.knowledgeBaseText` + matched active projects/services (`RERA/OC status, carpet area, starting price`) + last 6 messages -> gives a crisp 2–3 sentence answer in English or Hinglish and nudges toward a **site visit / consultation**.
2. **High-Risk Advice (`Discounts, Guaranteed ROI/Appreciation, Legal/RERA, Medical Diagnoses`):**
   - **Hard Stop Rule:** Pipo is strictly forbidden from quoting unauthorized discounts, promising investment returns, or inventing missing possession/legal dates.
   - Instead it replies gracefully (*"Let me connect our senior advisor [Name] to share the exact verified figures and options with you shortly"*), **notifies/highlights the lead in `Clients`**, and lets a human close it.
3. **Human Takeover Lock (`Already in [aiReplyEngine.ts](file:///Users/himanklalani/Projects/tharo-core/kernel-os/src/core/ai/aiReplyEngine.ts#L74)`):**
   - The second your broker replies on WhatsApp/mobile, `botMutedUntil` pauses AI auto-replies automatically (`45 mins` default) so Pipo never talks over a live negotiation.

---

### Summary of Temperature Settings Across Pipo
| Mode | Temperature | Reasoning Tokens (`thinkingBudget`) | Why |
| :--- | :---: | :---: | :--- |
| **Workflows, Message Parsing, Exact DB Lookups** | `0.0` | `0` | Deterministic JSON, zero hallucinated numbers |
| **Business Advice, Objection Drafts & WhatsApp Auto-Reply** | `0.2` | `0` | Natural helpful phrasing while still strictly anchored to DB/KB facts |





when someone runs
(And if someone says "Send WhatsApp to 500 leads", Pipo does NOT run 500 loops—it returns 1 staged confirmation card for ₹0.10 and waits for human approval.) (((is an error))))

Enforce two hard caps in code:
Keep Pipo Q&A DB row return ≤ 25 rows (≤ ₹0.125/query) so even a ₹9,999 customer spamming pure Q&A stays ≥ 23% profitable.
Cap single-tap Inline Mic Dictation (2 Cr) at 60s (anything longer routes through 3 Cr/min audio recording upload).

because u dont know w=if we have approved the templaete if backend fdoesnt find the template return ith errror
| Monthly Plan | Free Pipo Credits / mo | Max Single-Feature Capacity (If Spent 100% on One Thing) | Realistic Mixed Monthly Usage (Everything Together) |
| --- | --- | --- | --- |
| ₹2,499 / mo | 1,000 Credits<br>(₹250 credit value) | • 1,000 WhatsApp AI replies / Text cmds / DB Q&As / Typed summaries<br>• OR 500 Voice commands / Mic call recaps<br>• OR 333 mins (~110 3-min calls) uploaded recordings | • 350 WhatsApp AI auto-replies (`350 Cr`)<br>• 150 Pipo text commands & DB Q&A/advice (`150 Cr`)<br>• 100 Voice commands / Mic recaps (`200 Cr`)<br>• 100 mins (~33 recorded 3-min calls) (`300 Cr`) |
| ₹4,999 / mo | 2,500 Credits<br>(₹625 credit value) | • 2,500 WhatsApp AI replies / Text cmds / DB Q&As / Typed summaries<br>• OR 1,250 Voice commands / Mic call recaps<br>• OR 833 mins (~278 3-min calls) uploaded recordings | • 900 WhatsApp AI auto-replies (`900 Cr`)<br>• 400 Pipo text commands & DB Q&A/advice (`400 Cr`)<br>• 225 Voice commands / Mic recaps (`450 Cr`)<br>• 250 mins (~83 recorded 3-min calls) (`750 Cr`) |
| ₹9,999 / mo | 6,000 Credits<br>(₹1,500 credit value) | • 6,000 WhatsApp AI replies / Text cmds / DB Q&As / Typed summaries<br>• OR 3,000 Voice commands / Mic call recaps<br>• OR 2,000 mins (~666 3-min calls) uploaded recordings | • 2,000 WhatsApp AI auto-replies (`2,000 Cr`)<br>• 900 Pipo text commands & DB Q&A/advice (`900 Cr`)<br>• 500 Voice commands / Mic recaps (`1,000 Cr`)<br>• 700 mins (~233 recorded 3-min calls) (`2,100 Cr`) |
| Custom (₹19,999+) | 20,000+ Credits<br>(₹4,000+ credit value) | • 20,000+ WhatsApp AI replies / Text cmds / DB Q&As<br>• OR 10,000+ Voice commands / Mic recaps<br>• OR 6,666+ mins (~2,220+ 3-min calls) uploaded recordings | • 7,000 WhatsApp AI auto-replies (`7,000 Cr`)<br>• 2,500 Pipo text commands & DB Q&A/advice (`2,500 Cr`)<br>• 1,500 Voice commands / Mic recaps (`3,000 Cr`)<br>• 2,500 mins (~833 recorded 3-min calls) (`7,500 Cr`) |




| Customer Price | Credits Given | Max Single-Feature Capacity (If Spent 100% on One Thing) | Realistic Mixed Usage Example |
| :---: | :---: | --- | --- |
| ₹499 | 2,000 Credits | • 2,000 WA replies / Text cmds / DB Q&As<br>• OR 1,000 Voice commands / Mic recaps<br>• OR 666 mins (~222 3-min calls) uploaded recordings | • 700 WA replies (`700`) + 300 cmds/Q&A (`300`) + 200 voice/mic (`400`) + 200 mins (~66 calls) (`600`) |
| ₹999 | 4,500 Credits | • 4,500 WA replies / Text cmds / DB Q&As<br>• OR 2,250 Voice commands / Mic recaps<br>• OR 1,500 mins (~500 3-min calls) uploaded recordings | • 1,500 WA replies (`1,500`) + 600 cmds/Q&A (`600`) + 450 voice/mic (`900`) + 500 mins (~166 calls) (`1,500`) |
| ₹2,999 | 15,000 Credits | • 15,000 WA replies / Text cmds / DB Q&As<br>• OR 7,500 Voice commands / Mic recaps<br>• OR 5,000 mins (~1,666 3-min calls) uploaded recordings | • 5,000 WA replies (`5,000`) + 2,000 cmds/Q&A (`2,000`) + 1,500 voice/mic (`3,000`) + 1,666 mins (~555 calls) (`5,000`) |
| ₹9,999 | 60,000 Credits | • 60,000 WA replies / Text cmds / DB Q&As<br>• OR 30,000 Voice commands / Mic recaps<br>• OR 20,000 mins (~6,666 3-min calls) uploaded recordings | • 20,000 WA replies (`20,000`) + 8,000 cmds/Q&A (`8,000`) + 6,000 voice/mic (`12,000`) + 6,666 mins (~2,222 calls) (`20,000`) |


1. Internal AI & Telecom Unit Cost Baseline ($1 = ₹95, ex-GST)
Provider / Engine	Exact Wholesale Rate	Typical Usage Cost	Worst-Case Usage Cost
Gemini 2.5 Flash-Lite (Text/JSON/Q&A/Summary)	$0.10/1M in (₹0.0095/1K) · $0.40/1M out (₹0.038/1K)	₹0.022 – ₹0.079 per call	₹0.065 – ₹0.140 (w/ 25-row DB cap)
Soniox Async STT (Hinglish + free diarization)	$0.10/hr = ₹0.158 / min (Backup: Groq Whisper)	₹0.158 / min	₹0.182 / min (+15% retry buffer)
Plivo India Normal +91 DID	₹200 / mo fixed rental	₹200 / mo	₹200 / mo
Plivo Browser WebRTC + PSTN Calling + Recording	₹0.25 WebRTC + ₹0.38 PSTN + ₹0 Rec (30s pulse)	₹0.75 / min (+20% pulse/ring)	₹1.08 / min (35s drop + 25s ring)
Razorpay / Card PG Fee	0% UPI · ~2% Card/Netbanking	~₹0.04 / min (2% card)	~₹0.05 / min (2%–2.5% card)
2. Per-Action Credit Schedule & Cost vs Margin (Wallet 1 vs Wallet 2)
A. Wallet 1 — Normal Pipo AI (₹0.25 Starter Pack down to ₹0.167 Bulk Top-Up)
Task	Credits Charged	Typical Cost	Worst-Case Cost	Sell Value (₹0.25 -> ₹0.167)	Worst-Case Margin Range
Message / Note JSON Parse	1 Cr	₹0.022	₹0.065	₹0.25 – ₹0.167	61% – 74%
WhatsApp AI Auto-Reply (24h window)	1 Cr	₹0.029	₹0.089	₹0.25 – ₹0.167	47% – 64%
Workflow Text Command (Tool loop)	1 Cr	₹0.056	₹0.137	₹0.25 – ₹0.167	18% – 45%
Strict DB Q&A (Capped at ≤25 rows)	1 Cr	₹0.079	₹0.125	₹0.25 – ₹0.167	25% – 50%
Voice Command (15s–30s)	2 Cr	₹0.096	₹0.216	₹0.50 – ₹0.333	35% – 57%
Voice DB Q&A (15s–30s)	2 Cr	₹0.119	₹0.230	₹0.50 – ₹0.333	31% – 54%
Manual Mic Dictate + Summary (≤60s)	2 Cr	₹0.114	₹0.223	₹0.50 – ₹0.333	33% – 55%
Uploaded Call Recording (Audio file / WA fwd)	3 Cr / min	₹0.193 / min	₹0.247 / min	₹0.75 – ₹0.500 / min	51% – 67%
B. Wallet 2 — Live Plivo Cloud Calling + Call AI (Separate Wallet)
Action	Calling Credits Charged	Typical Cost (incl. PG)	Worst-Case Cost (incl. PG)	Sell Value (₹499 -> ₹4,999)	Worst-Case Margin Range
Live Cloud Call (Browser WebRTC) (Inbound/Outbound + Rec + Soniox Agent:/Buyer: + Gemini Summary)	12 Calling Cr / min	₹0.97 / min	₹1.37 / min	₹2.50 – ₹1.82 / min	25% – 45%
Mobile SIM Bridge / Forwarding (If enabled later — 2 PSTN legs)	15 Calling Cr / min (or keep OFF)	₹1.10 / min	₹1.59 / min	₹3.12 – ₹2.27 / min	30% – 49%
3. CRM Monthly Plans & Optional Number Add-On (ex-GST)
Plan / Add-On	Customer Price	Wallet 1 Free Pipo Credits / mo	Wallet 2 Free Call Mins / mo	Typical AI/Tel Cost (100% used)	Worst-Case Cost (100% used + 2% PG)	Net Gross Profit (Worst Case)
Starter Plan	₹2,499 / mo	1,000 Cr (₹250 value)	None unless DID bought	₹60	₹180 (₹130 AI + ₹50 PG)	₹2,319 (92.8%)
Growth Plan	₹4,999 / mo	2,500 Cr (₹625 value)	None unless DID bought	₹150	₹425 (₹325 AI + ₹100 PG)	₹4,574 (91.5%)
Scale Plan	₹9,999 / mo	6,000 Cr (₹1,500 value)	None unless DID bought	₹360	₹980 (₹780 AI + ₹200 PG)	₹9,019 (90.2%)
Enterprise Plan	Custom (₹19,999+)	20,000+ Cr (₹4,000+ value)	Custom	₹1,200+	₹2,900+	85%+
Calling Add-On (+91 DID) (Optional across all plans)	₹279 / number / mo (+ ₹400 one-time KYC setup)	— (Untouched)	840 Calling Cr (70 mins)	₹270.68 Card / ₹265.10 UPI (Profit +₹8–₹14)	₹298.68 Card / ₹293.10 UPI	-₹14 to -₹20/mo max (covered 20+ mos by ₹400 setup!)
1800 / 140 / 1600 DIDs	Plivo Quote + ₹1,000/mo (+ ₹1,999–₹2,499 DLT/KYC)	—	Custom	Custom	Custom	~₹1,000/mo recurring markup
4. Non-Expiring Prepaid Top-Up Packs (Wallet 1 vs Wallet 2)
Wallet 1 — Normal Pipo AI Top-Ups (WA, Commands, Q&A, Uploads — Never Expire)
Pack (ex-GST)	Pipo Credits	Typical Cost (~₹0.06/Cr + PG)	Worst-Case Cost (~₹0.125/Cr + 2% PG)	Typical Profit	Worst-Case Profit & Margin
₹499	2,000 Cr (₹0.250/Cr)	₹130	₹260	₹369 (74%)	₹239 (48%)
₹999	4,500 Cr (₹0.222/Cr)	₹290	₹582.50	₹709 (71%)	₹416.50 (42%)
₹2,999	15,000 Cr (₹0.200/Cr)	₹960	₹1,935	₹2,039 (68%)	₹1,064 (35%)
₹9,999	60,000 Cr (₹0.167/Cr)	₹3,800	₹7,700	₹6,199 (62%)	₹2,299 (23%)
Wallet 2 — Prepaid Calling Top-Ups (12 Calling Credits / min — Never Expire)
Pack (ex-GST)	Calling Credits	Minutes (@ 12 Cr/m)	Effective Rate / min	Typical Cost (₹0.97/m)	Worst-Case Cost (₹1.37/m)	Typical Profit	Worst-Case Profit & Margin
₹499	2,400 Cr	200 mins	₹2.50 / min	₹194.00	₹274.00	₹305.00 (61%)	₹225.00 (45%)
₹999	5,400 Cr	450 mins	₹2.22 / min	₹436.50	₹616.50	₹562.50 (56%)	₹382.50 (38%)
₹2,499	15,000 Cr	1,250 mins	₹2.00 / min	₹1,212.50	₹1,712.50	₹1,286.50 (51%)	₹786.50 (31%)
₹4,999	33,000 Cr	2,750 mins	₹1.82 / min	₹2,667.50	₹3,767.50	₹2,331.50 (47%)	₹1,231.50 (25%)
5. Blended Full-Account Profit Examples (Worst-Case Stress Test)
Customer Scenario	Monthly Revenue (ex-GST)	Total Worst-Case Cost (AI + DID + Calls + PG)	Guaranteed Worst-Case Net Profit
1. Small Clinic / Solo Broker (Starter ₹2,499 + ₹279 DID, zero top-ups)	₹2,778 (+₹400 setup)	₹479	₹2,299 / mo (82.8%)
2. Active Broker Team (Growth ₹4,999 + ₹279 DID + ₹999 Calling + ₹999 Pipo)	₹7,276	₹1,923	₹5,353 / mo (73.6%)
3. High-Volume Agency (Scale ₹9,999 + 2× ₹279 DIDs + ₹4,999 Calling + ₹2,999 Pipo)	₹18,555	₹7,280	₹11,275 / mo (60.8%)


---

## Meta WhatsApp Embedded Signup & Tech Provider Deployment Checklist (For Deployment)

### Already Built in `tharo-core`
- **Backend OAuth & WABA Onboarding:** `kernel-os/src/core/admin/adminRouter.ts` (`POST /api/admin/tenants/:tenantId/channels/embedded-signup`) already handles exchanging the Meta OAuth `code`, inspecting `debug_token` for `wabaId`, fetching `phone_numbers`, subscribing `/{wabaId}/subscribed_apps`, and saving the channel on `Tenant`.
- **Webhooks & Direct-to-Meta Billing Telemetry:** `kernel-os/src/core/webhook/webhookRouter.ts` and `kernel-os/src/core/messaging/metaBillingService.ts` ingest `messages`, `account_update`, `message_template_status_update`, `statuses[].pricing`, and Meta Manager `pricing_analytics`.

### Still Needed Before Deployment
1. **Tenant-Facing Onboarding Route:** Expose `POST /api/channels/embedded-signup` for `TENANT_ADMIN` / `SUPER_ADMIN` (reusing the `adminRouter.ts` logic + optional `POST /{phoneNumberId}/register` for fresh Cloud API numbers).
2. **Frontend Facebook JS SDK Launcher (`web/`):** Add a **Connect WhatsApp** button in Settings / Connectors loading `https://connect.facebook.net/en_US/sdk.js`, listening to `WA_EMBEDDED_SIGNUP` `FINISH` events (`waba_id`, `phone_number_id`), and calling `FB.login(...)` with `config_id`, `response_type: 'code'`, `override_default_response_type: true`.
3. **Permanent Public Legal Pages:** Add `/privacy` (`web/src/app/privacy/page.tsx`) and `/terms` (`web/src/app/terms/page.tsx`) on the production domain (no temporary ngrok URLs).

### Meta Developer Dashboard Setup (Where Everything Lives)
- **Development Mode:** Keep **Publish** as **`Unpublished`** (left sidebar) while building and testing.
- **App ID & App Secret (`META_APP_ID`, `META_APP_SECRET`):** **App settings → Basic** (bottom-left). Also configure **App Domains** and **Privacy Policy URL** here.
- **Embedded Signup Configuration (`config_id`) & OAuth URIs:** **Facebook Login for Bus... → Configurations** (create config with `whatsapp_business_management` + `whatsapp_business_messaging`) and **Facebook Login for Bus... → Settings** (add HTTPS **Valid OAuth Redirect URIs** + enable **Login with the JavaScript SDK**).
- **WhatsApp Webhooks & API Setup:** **Use cases → Connect with customers through WhatsApp** → set permanent HTTPS webhook URL, `META_WEBHOOK_VERIFY_TOKEN`, and subscribe to `messages`, `account_update`, and `message_template_status_update`.
- **Test Roles:** **App roles** (bottom-left) → ensure your test Facebook account has **Administrator**, **Developer**, or **Tester**.

### Env Vars Needed at Deployment
- `kernel-os`: `META_APP_ID`, `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`
- `web`: `NEXT_PUBLIC_META_APP_ID`, `NEXT_PUBLIC_META_EMBEDDED_CONFIG_ID`

### Testing & Going Live
1. **Test in Development Mode (`Unpublished`):** Create a **second** Meta Business Portfolio (separate from the one owning your Developer App), log in with a Facebook account that has an app role, run Embedded Signup, and verify `Tenant.channels` + `subscribed_apps` + webhook delivery.
2. **Pre-Review & Live:** Deploy permanent `/privacy`, `/terms`, and HTTPS webhook URL; complete **Business Verification** + **Tech Provider** approval on your main Business Portfolio; submit `whatsapp_business_management` + `whatsapp_business_messaging` for App Review; then switch **Publish** from **Unpublished** to **Live**.
