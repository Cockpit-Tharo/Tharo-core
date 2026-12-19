# Wedding OS — Final Deep Grill & Section-by-Section Master Execution Plan

> **Baseline Commit:** `develop` @ `03eaaf4` (merged with `origin/develop` @ `41a3df3` — Phase 1, Phase 2, Phase 3 & **Slice 4.1 Done**, verified across Suites 1–17v)  
> **Architecture Model:** **Unified A→B→C→D Flow — Always-Visible 3-Group Hairline Sidebar (`Pinned | Setup | Operations`) + 4-Step Dashboard Setup Strip + 4-Slot Mobile Dock + Households-First Guest Hub** (Ground Crew PWA isolated in **Phase 5**)  
> **Execution Model:** **Two-Developer Zero-Conflict Parallel Plan** (Dev A finishes **Slice 4.1.5** shared schema/APIs/Households-First/WhatsApp polish on `develop` → Checkpoint Push → Dev A runs `feat/slice-4-2-live-control` in parallel with Dev B on `feat/slice-4-3-guest-crew`)  
> **Last Updated:** 2026-12-19  
> **Push Timing Rule (Locked):** Default is **commit locally on `develop` ONLY — NO `git push` until explicitly cleared** for every future slice.  
> **Mandatory Isolation Guardrail:** Salon OS (`SALON_OS_CONTEXT.md`, `models/salon/**`, `core/salon/**`, shared `Salon*` UI primitives, `.salon-*` styles in `globals.css`, and Core Chats `web/src/components/chats/**`) and all non-Wedding verticals remain 100% untouched across every phase and micro-slice. Every `FloatingNavRail.tsx`, `Header.tsx`, and `page.tsx` rule stays strictly behind `activeVertical === 'wedding_os'`.

---

## SECTION 1 — Deep Grill of Every Module (Chronological Indian Wedding Order)

---

### 1. Backend Security, Core Bridge, RBAC, Media/R2, SSE & RSVP Reminder Engine

- **REMOVE / CUT:**
  - Delete `GET /planner/agency-overview` (`kernel-os/src/wedding/routes/plannerRoutes.ts:337–596`), dead `DevConsoleOtpAdapter.ts`, unused `WebhookSubscription` per-event DB scan (`WeddingEventBus.ts:124–160`), legacy `/guest/portal/:slug/lookup/*`, `POST /crew/sync`, and unused `hostRoutes` (`/design-request`, `/invite-draft`, `/family-helpers`).
  - Remove auto-hide Demo logic from `getAgencyDemoVisibility()` (`demoWeddingSeeder.ts:446–470`) so creating a real wedding NEVER hides or blocks Demo.
- **SIMPLIFY / FIX:**
  - **Core Bridge (`483a51f`) Lockdown (`coreBridgeService.ts`):** Fix P0 privilege escalation (`L515 → L274–298`: inspect `membership.role` *before* creating `WeddingUser` so managers/viewers/hosts never become `super_admin`), stop `agency.save()` on every SSO read (`L269–271`), fix deleted WABA pool resurrection (`L144–150`), stop overwriting lapsed Core Cashfree subscriptions back to `'active'` (`L162, L202–204`), wire `subscriptionGuard.ts`, and sync phone-only planners (`!email`, `L380–382`).
  - **RBAC Closures:** Enforce `canUserEditWedding` on mutating `hostRoutes.ts:75–85`, guard `POST/DELETE /templates` (`plannerRoutes.ts:2913–2944`), re-check `WeddingUser.isActive` & `weddingPermissions` on `wed_sid_*` (`weddingAuth.ts:240–253`), enforce Mongo-level `{ _id: { $in: allowedIds } }` on `GET /weddings` & `/chats/overview`, and fix cookie domain parity (`.tharo.tech` vs custom domains vs `weds.localhost`).
  - **RSVP Confirmation Reminder Storm (`messagingOrchestrator.ts:778–919, 1141, 1241`):** Filter `getWeddingChatTimeline` & `getMultiWeddingChatsOverview` to `status: { $in: ['sent', 'simulated', 'failed'] }` (stop showing future `queued`/`cancelled` jobs as sent green bubbles), stop clamping late-RSVP past lead windows to `now` (`L878, 893, 907`), and switch to a rolling 24h prep scheduler.
  - **Media Security & Async ZIPs:** Validate `mediaKeys[]` via `assertValidWeddingStorageKey` (`guestPortalRoutes.ts:712, 1555`, `crewOfflineRoutes.ts:372`), enforce R2 `ContentLength`, replace raw base64 `<svg>` watermark (`PrivateR2WeddingAdapter.ts:50–75`) with true server-rasterized PNG/PDF previews, convert Ceremony/Master ZIPs (`mediaAndArchiveService.ts:147–347`) to async background jobs with failure recovery, and verify R2 deletes before logging DPDP `ID_DOC_PURGED`.
  - **Rate Limiter & Indexes:** Actually await `{ delayMs }` from `redisLeakyBucketAcquire()` (`messagingOrchestrator.ts:709, 1415`), handle Meta `429`/`131056`/`131042` + dead-letter requeue, fix `MessageJob` ESR index `{ status: 1, priority: 1, scheduledFor: 1 }`, fix `Room` & `TravelBatch` household indexes, and fix `audience: 'all'` SSE leaks (`roomAllocatorService.ts:538`, `householdImportExportService.ts:619`).
- **ADD / UPGRADE:**
  - Redis Pub/Sub bridge + `Last-Event-ID` replay in `WeddingEventBus.ts` + `GET /planner/notifications` (`ActivityLog`) + `/portal/:slug/me/events/stream` + `:crew` SSE channel.
  - Pending R2 upload orphan tracker + TTL sweep covering `mediaKeys[]`, game photos, and master archives.
- **Device Strategy & 4-Role Sync:** Forms the single real-time backbone (`Planner ↔ Host ↔ Guest ↔ Crew`) with reconnect backoff and visibility-aware 20s polling fallback for flaky Indian banquet/basement Wi-Fi across Desktop, Tablet, and Mobile.
- **Hidden Edge Cases Spotted:**
  - `server.ts:3700` 60s worker only dispatches messages; `runWeddingRetentionSweep` currently runs every 60s inside `dispatchEngine.ts:694`, scanning all unpurged weddings every minute — throttle retention sweep to once every 6 hours via Redis lock.
  - `entitlementService.ts:82–93` (`consumeCreditForWeddingCreation`) uses non-atomic `.save()` — double-clicking Create Wedding can double-spend or bypass 0-credit checks; switch to atomic `findOneAndUpdate({ _id, 'entitlements.eventCreditsRemaining': { $gte: 1 } }, { $inc: ... })`.

---

### 2. Unified A→B→C→D Shell (3-Group Hairline Sidebar), Wedding Lifecycle, Demo Isolation & Per-Wedding RBAC

- **REMOVE / CUT:**
  - Delete `WeddingAgencyOverviewDashboard.tsx` (652L), `← Overview` button, `"Agency Overview (All Weddings)"` `<option>`, `requiresActiveWedding` nav locks across `FloatingNavRail`/`Header`/`UtilitySidePanels`, and dead legacy files (`PlannerAgencyHub.tsx`, `PlannerLiveWorkspace.tsx`, `StandaloneTahoePlannerShell.tsx`, `PlannerCommsAndTriageTab.tsx`).
  - Remove duplicate `Wedding Broadcasts` and `Reply Triage` from the Wedding sidebar (`Broadcast` stays strictly in the Desktop Top Bar).
  - Remove the per-operation Wedding Switcher dropdown from `Ceremonies`, `Households`, `Rooms`, `Pickups`, `Setup`, `Retention`, `Theme & Design`, and `Live Control` (switcher lives strictly in `Dashboard`).
  - Remove the 120-pill N×M Wedding Matrix from Global Settings (`WeddingTeamAccessSettingsSection.tsx:500–594`).
  - Remove `Restore Udaipur` from live production `All Weddings`.
- **SIMPLIFY / FIX:**
  - **Always-Visible Salon-Style 3-Group Hairline Sidebar (Zero Hidden Tabs, Zero Mode-Switch Confusion):**
    - **Group 1 — `Wedding Workspace` (Pinned):** `Dashboard`, `All Weddings`, `Live Control` *(stays strictly in Pinned/Workspace, never inside `Operations`)*
    - **Group 2 — `Setup` (Above Operations):** `Details & Privacy`, `Team & Hosts`, `Theme & Invite Card`, `Templates` *(embeds shared `WeddingTemplatesView` without duplicating editors or tearing down SSE)*
    - **Group 3 — `Operations` (Pure Planning & Logistics):** `Ceremonies`, `Households & CSV`, `Rooms & Keys`, `Pickups & Vehicles`, `Memories & Archive`
  - **4-Step Guided Setup Progress Strip on `Dashboard` (for new/`Draft` weddings):** `1. Family & Dates → 2. Team & Hosts → 3. Theme & Invite → 4. Privacy & Templates` guides planners cleanly in sequence without hiding any sidebar tabs.
  - **RBAC & Small vs. Large Agency Teams:**
    - **`Super Admin` & `Lead Planner`:** Full edit access across all 3 sidebar groups at any time (solo planners work with zero friction).
    - **`Co-Planner / Coordinator`:** Full operational access in `Operations` and `Live Control`, while `Setup` is wrapped in `WeddingReadOnlyGuard` (`view`-only) unless delegated **Acting Lead** in `Team & Hosts`.
  - **On-Ground vs. Crew Split:** Keep Planner's live venue execution inside `Live Control` + **4-slot Mobile Bottom Dock** (`Live | Guests | Rooms | Pickups`, with a guarded `activeVertical === 'wedding_os'` mobile top-right `Profile` avatar in `Header.tsx` + `<MobilePullToRefresh />`), and isolate temporary freelance ground staff into **Phase 5 (Ground Crew PWA)** with 72h expiring passes and zero blast/full-list access.
  - **Desktop Top Bar Preserved 100%:** `Chats | Broadcast | Contacts | Templates | Automate | Connectors` remain untouched on desktop in `Header.tsx`.
  - **`All Weddings` 5-State Lifecycle & Demo Isolation:**
    - Query real weddings strictly `{ isDemo: false }` with clear lifecycle filter tabs: **`All | Live | Active | Upcoming | Draft | Completed`** (`Live`: active event days; `Active`: 2–30 days out daily prep; `Upcoming`: 30+ days out; `Draft`: setup incomplete; `Completed`: post-wedding archive/DPDP).
    - House the Udaipur Demo Wedding + `Restore Udaipur` in a dedicated Demo Sandbox card/drawer (never mixed into real client weddings, never hidden when a real wedding is created).
    - **Persistent `DEMO MODE` Indicator & Zero-404 Demo Previews:** Sync `wed_planner_sid` cookie from Core SSO and support a short-lived signed planner preview handshake so `Preview as Guest` & `Preview as Host` NEVER return `404` in Demo Mode (while keeping unauthenticated public users 404), and display a persistent `DEMO MODE` banner across `Dashboard` and `All Weddings` whenever the Demo workspace is active.
  - **Dark Mode Surface Opacity Hygiene:** Introduce isolated `.weds-*` obsidian dark card/panel surfaces (`#14171f` / `#1a1e28`) and raise `WeddingBento.module.css` `.matteDark` opacity (`0.94`) so underlying dotted canvas and content never bleed through Wedding OS cards, drawers, or modals (zero edits to `.salon-*` classes in `globals.css`).
  - **Plans vs. Custom Wedding:** Separate **`+ New Wedding`** (uses existing credit) from a clean **`Plans & Credits`** drawer (`Single Event | Season Pack | Pro Agency | Custom Event Pack`); only prompt Billing when `credits === 0`.
  - **Lead Partner Seat-Limit & Revoke Bug (`plannerRoutes.ts:847–892, 1023–1076`):** Enforce `maxAdminSeats` when adding a new planner inline, and clean up the old Lead Planner's lead badge when reassigned.
- **ADD / UPGRADE:**
  - **1-Click Pre-Sale Pitch Mode:** Persistent **`Preview as Guest`** & **`Preview as Host`** triggers (with working Demo preview auth) right from Dashboard & `All Weddings` so planners can pitch families live in 10 seconds.
  - **Per-Wedding Roles + Acting Lead Delegation:** Extend `WeddingUser.weddingPermissions[]` with `weddingRole: 'lead_planner' | 'co_planner' | 'coordinator'` and add a 1-click **`Delegate Acting Lead`** action inside `Setup -> Team & Hosts` (logged to `ActivityLog`). Add missing `GET /weddings/:id/hosts` and `DELETE /weddings/:id/hosts/:hostId` endpoints.
- **Device Strategy & 4-Role Sync:**
  - *Desktop:* Executive single-wedding Bento Dashboard + always-visible 3-group hairline sidebar + Dashboard-only RBAC Wedding Switcher.
  - *Tablet/Mobile:* Fast KPI cards + 4-slot floating bottom dock (`Live | Guests | Rooms | Pickups`) + top-right `Profile` avatar + 1-tap `Preview Guest / Host` for client meetings.
  - *4-Role Sync:* Switching Acting Lead or revoking a Host immediately updates permissions and SSE access across Planner & Host sessions.
- **Hidden Edge Cases Spotted:**
  - What if an `admin` planner has **0 assigned real weddings**? Dashboard must render a clean empty state (*"No weddings assigned yet — ask your Agency Owner to assign you"*) instead of crashing or showing another team's wedding.
  - `WeddingBentoWidgets.tsx:958` Catering Bento card currently links to `households` instead of `ceremonies` / catering summary — fix target navigation.

---

### 3. Lean 3–4 Step Wedding Setup (Details, Both Parents, Dietary, Tiers, Buffers, DPDP, Lead/Host, Questionnaire & Link Caps)

- **REMOVE / CUT:**
  - Remove the duplicate Theme Picker inside `WeddingInviteConfigPanel.tsx:420–497` (belongs strictly in Theme Studio) and remove the duplicate entire Setup form embedded inside `PlannerHouseholdsTab.tsx:762–790` (`Invite Tiers & RSVP Config`).
  - Move `Venue Setting`, `Sacred Crest`, `Greeting Tone Pack`, and `Custom URL Slug` out of initial Create Wedding into Theme Studio / Advanced.
  - Cut `DPDP` acronym jargon from visible labels (plain *"Guest ID Privacy & Auto-Delete"*).
- **SIMPLIFY / FIX:**
  - Split the 1,396-line `WeddingInviteConfigPanel.tsx` wall into calm sub-tabs inside `Wedding Setup`: **`Core Details`** | **`Team & Hosts`** | **`RSVP, Dietary & Tiers`** | **`Helpdesk & Buffers`** | **`ID Privacy`**.
  - Replace 5 hardcoded timezones (`WeddingInviteConfigPanel.tsx:1164–1169`) with a global **Country → Auto-Timezone** picker (India, UAE, Thailand, Indonesia/Bali, Italy, UK, USA, Canada, Singapore, Turkey, Oman, Mauritius + custom IANA) and auto-default phone country code instead of hardcoding `'IN'`.
  - Deduplicate Hospitality Directory (`4 hardcoded phones` + `Additional Named Desk Contacts` with identical categories at `L562–683`) into one clean 4-desk list (`Hotel Front Desk`, `Transport Desk`, `Medical Help`, `Planner Concierge` + optional `+ Add Contact`).
- **ADD / UPGRADE:**
  - **Lean 3-Step Create Wedding Launchpad (`SalonPagedForm`):**
    1. **Step 1 — Core Details:** Bride & Groom names, **Bride's Parents** + **Groom's Parents**, Start & End Dates, Celebration Mode (`Destination | Local | City`), optional Global Country + City + Primary Venue & Map link, **Community Preset + Custom Tradition text** (`customCommunityLabel`), and **Family Dietary Preset** (`Pure Veg` | `Jain` | `Non-Veg + Bar` — each individually toggleable + custom meal tags).
    2. **Step 2 — Team & Hosts (Per-Wedding):** Role-based picker from Agency Team for **Lead Planner** & **Co-Planners**, plus **Family Hosts** (Bride/Groom side) — every picker supports inline manual Name + Phone fallback if not in team yet.
    3. **Step 3 — Launch Handoff:** Instant choice → `Import Contacts / Guests`, `Customize RSVP & Tiers`, or `Open Dashboard`.
  - **Smart Questionnaire, 4th RSVP Status, Dance Opt-In & Family Link Caps (`Household.ts` + `Wedding.ts`):**
    - Add **`'maybe'` (`Will Decide Later`)** to `HouseholdRsvpStatus` & `IMemberCeremonyRsvp.status`.
    - Add **`sangeetPerformance`** (`{ participating, songName, groupNote }`) toggleable per wedding in Questionnaire config.
    - Add **`Request +1` Headcount Cap Flow:** When a 4-seat family link (`invitedSeatCap: 4`) hits its limit, instead of a harsh error or uncontrolled seat inflation, the guest taps **`Request +1 Member`** (creates an atomic `HostGuestRequest` for Planner/Host 1-tap Approve → bumps `invitedSeatCap` cleanly).
- **Device Strategy & 4-Role Sync:**
  - *Desktop:* Structured 3-step `SalonPagedForm` Create drawer + clean tabbed `Wedding Setup` with View/Edit clarity.
  - *Tablet/Mobile:* Single-column touch-friendly step cards (`44pt+` toggles) for quick client-meeting onboarding.
  - *4-Role Sync:* Dietary presets, Invite Tiers, Buffers, Helpdesk numbers, `Maybe`, Dance Opt-In, and `+1` Cap immediately drive Guest RSVP sheets, Host Lounge approvals, and Caterer meal totals.
- **Hidden Edge Cases Spotted:**
  - Changing a wedding's `startDate` later must warn if existing ceremonies now fall outside the new date range (and offer 1-click shift).
  - Turning OFF `Non-Veg` or `Bar` mid-RSVP must preserve existing guest responses in reports rather than silently hiding already-submitted counts.

---

### 4. Contacts (Master Phonebook) vs. Households (Clean Family Operations)

- **REMOVE / CUT:**
  - Stop Top Bar `Contacts` (`web/src/app/page.tsx:1438–1448`) from remounting `WeddingPlannerHubView(households)` and tearing down SSE.
  - Remove `Safe XLSX Exports` from inside the Households Filter Drawer (`PlannerHouseholdsTab.tsx:968–984`), remove the duplicate `RSVP Status` filter, and remove the cluttered `Family Invite Code` table column (keep copyable in View Inspector).
  - Stop live-mutating DB on accidental clicks inside Households Inspector (`L1592–1953`).
- **SIMPLIFY / FIX:**
  - **CSV Import Dedupe & Family Grouping Bugs (`householdImportExportService.ts:167–336`):** Enforce unique `{ weddingId, primaryPhoneE164 }` DB dedupe on commit, stop splitting husband/wife CSV rows with distinct phone numbers into two separate households (group by explicit `Family Name / Group Key` when present), and make 4-char invite-code generation atomic on E11000 retry.
  - **Households UX:** Surface **`All | NRI | Outstation | Local`** as a single-select pill bar, paginate strictly on `filteredHouseholds.length`, add `<PanelLeftClose />` / mobile `<X />` on Filter Drawer, separate **View Mode** (clean read-only Family Dossier with members, RSVP/Maybe/Dance status, ID status, Copy Invite Code) from **Edit Mode**, and convert `Invite Host` drawer (`L1464`) to `SalonPagedForm`.
- **ADD / UPGRADE:**
  - **Dedicated Wedding `Contacts` Master Phonebook (`WeddingContact` model + `WeddingContactsView`):**
    - Merge imports from **Google Contacts CSV**, **Apple `.vcf` (vCard parser)**, **Excel/CSV**, and **Manual Entry**.
    - Track **`sourceFileName`** on every imported contact → filter cleanly by **Source File** (e.g., *"Sharma_Uncle_List.vcf"*, *"Bride_Office_Friends.xlsx"*).
    - **Auto-Deduplication** by normalized phone (with 1-click merge preview), phone-style **A–Z alphabetical sort + quick jump**, easy inline Edit/Delete, and rich Indian family tags (**`Bride Side`**, **`Groom Side`**, **`Common`**, **`Friends`**, **`Neighbors`**, **`VIP / Favorites`**).
    - **1-Click Promote to `Households`:** Select contacts (or group family members under one household card) → assign Invite Tier + Origin (`Local / Outstation / NRI`) → promote cleanly into the active wedding's `Households` list with zero duplicates.
- **Device Strategy & 4-Role Sync:**
  - *Desktop:* Split Master Contacts import/dedupe/tag studio + high-density Households table/grid with View/Edit Inspector.
  - *Tablet/Mobile:* Fast phonebook A–Z list with 1-tap Call/WhatsApp + swipe/tap cards for on-ground family lookups.
  - *4-Role Sync:* Promoted Households instantly appear in Host `Guests`, WhatsApp `Chats`, `Rooms`, and `Pickups`; Host `+ Request VIP / +1` flows directly into `Households` approval queue.
- **Hidden Edge Cases Spotted:**
  - Indian families often share ONE mobile number across parents/grandparents in `.vcf`/Excel exports — deduplication must distinguish **"Same person imported twice from two files"** vs **"Two family members sharing one primary phone"** (offer *"Merge into 1 Household"* instead of silently dropping the spouse).
  - Leading `0` or missing `+91` or international `+1/+44/+971` NRI numbers in `.vcf` files must normalize cleanly using the wedding's default country code without mangling NRI codes.

---

### 5. WhatsApp Chats (Isolated Salon OS Mirror), Paper Templates & Top-Bar Broadcast

- **REMOVE / CUT:**
  - Delete Sidebar **`Wedding Broadcasts`** (`weddingConfig.tsx:84–89`) and Sidebar **`Reply Triage`** (`weddingConfig.tsx:77–82`) + delete `PlannerCommsAndTriageTab.tsx`.
  - Retire the over-engineered 2,684-line `WeddingWhatsAppChatsView.tsx` (5–6 stacked header rows, `localStorage` chat logs, permanent in-feed RSVP card, auto-open `isDossierOpen = true` mobile blocker, duplicate `WA App` + `Send`).
  - Cut the confusing `"Studio Composer"` branding label and cut the broken `Rate Tier` no-op dropdown in `WeddingBroadcastView.tsx:1360`.
  - Cut internal pricing columns (`₹0.1150`) and raw Meta `Template ID` / `Header Type` fields from default Planner Templates view.
- **SIMPLIFY / FIX:**
  - **Isolated Salon OS Chat Mirror (`web/src/components/weds/chats/*` — ZERO edits to `web/src/components/chats/**`):**
    - `WeddingChatsView.module.css` + `useWeddingChats.ts` + `WeddingChatsView.tsx` + `WeddingFamilyDrawer.tsx` + `WeddingComposerQuickBar.tsx`.
    - Exact 2-row Sidebar (`Search + Filter Popover + Export` | `All | Unread | Pending | Unlinked`), floating `h-[56px]` specular header (`ArrowLeft` mobile back, `Call`, `Resolve`, `Info (i)`, `MoreVertical`), WhatsApp doodle wallpaper, authentic bubbles, **strict 24h closed-window gate** (prompts `Send Template` or `Private Note`), and **Right `WeddingFamilyDrawer` closed by default** (housing Family Brief, 1-tap Official RSVP apply for audio/text replies, Invite Code, Room/Pickup glance, and Unlinked-Phone → Household linking).
    - Wedding backend tweaks: add `?householdId=` + sent-only `status` filter to `GET /chats/timeline` (curing the RSVP reminder bubble flood), add `templateName` passthrough on `POST /chats/send`, and fix `invalidateWeddingPhoneCache(phoneNumberId)` no-op calls.
  - **Top-Bar `Broadcast` Cleanup:** Rename internal toggle cleanly to **`Campaigns | New Broadcast`** (keep composer *only* inside Top-Bar Broadcast — verdict on `Studio Composer`: **rebrand to `New Broadcast`, keep as Broadcast's compose screen, delete duplicate sidebar mount**). Remove duplicate Pipeline filter & Sender Profile card from Filter Drawer; convert Broadcast drawer to `SalonPagedForm`.
- **ADD / UPGRADE:**
  - **Paper-Style Template Editor (`WeddingTemplate.ts` + `WeddingTemplatesView`):**
    - Extend `WeddingTemplate` schema with `headerType: 'NONE' | 'TEXT' | 'IMAGE'`, `headerMediaKey`, `metaTemplateId`, and real Meta sync statuses (`DRAFT | PENDING_META | APPROVED | REJECTED` — stop faking `'APPROVED'`).
    - **Left Pane (Editable Paper Sheet):** Upload/select Header Photo (R2), edit warm message body with clickable variable chips (`{{Family Name}}`, `{{Ceremony}}`, `{{Venue}}`, `{{Time}}`), and auto-attached **Smart Invite Link** preview.
    - **Right Pane (Live WhatsApp Bubble Preview):** Instant pixel-accurate iPhone/Android WhatsApp message preview showing Header Photo + formatted text + tappable Invite Link button.
- **Device Strategy & 4-Role Sync:**
  - *Desktop (`>=1280px`):* 3-column Chat (`348px` sidebar | fluid canvas | docked `320px` `WeddingFamilyDrawer` when toggled) + side-by-side Paper Template Editor.
  - *Tablet (`768px–1279px`):* 2-column Chat (`296px` sidebar | canvas) + slide-over `WeddingFamilyDrawer` + responsive `@[540px]` composer.
  - *Mobile (`<768px`):* Full-screen list → full-screen thread (`ArrowLeft` back, auto-hiding mobile bottom dock, removing extra `← Back to Wedding Cockpit` bar in `page.tsx:1405–1415`).
  - *4-Role Sync:* Guest WhatsApp replies/audio notes arrive in real-time via SSE (scoped cleanly per wedding/WABA — no cross-agency/cross-wedding leak); applying an RSVP in `WeddingFamilyDrawer` immediately updates Households, Host Lounge, and Caterer counts.
- **Hidden Edge Cases Spotted:**
  - **Multi-Wedding Shared-WABA Inbound Collision (`inboundReplyService.ts:136–311`):** If a guest is invited to 2 concurrent weddings run by the same agency on 1 WABA, un-replied inbound messages must route to an **"Assign Wedding"** ambiguous queue (`needsWeddingTag: true`) instead of silently attaching to the wrong wedding.
  - Audio replies remain **strictly zero-audio-download** (metadata pill + 1-tap `Open in WhatsApp` to listen on planner's phone + 1-tap `Mark Attending / Declined / Maybe` in `WeddingFamilyDrawer`).

---

### 6. Ceremonies (View/Edit, Simple Dress Code → Guest Color Sync, Optional Backup Venue, Delete Everywhere)

- **REMOVE / CUT:**
  - Remove `"Ceremony Phase Skin"` jargon label, `"Public"` / `"Private Gate (Gate 1)"` jargon, `"Solemn Ritual"` jargon, duplicate `Privacy Gate` filter, low-value `Ceremony Phase` filter, duplicate Page 2 `Contingency Plans` backup input, and bogus auto-fill `"<City> Indoor Pavilion"` on create (`WeddingCeremoniesView.tsx:189`).
- **SIMPLIFY / FIX:**
  - **Strict View Mode vs. Edit Mode:** Clicking a ceremony row or card opens a calm **Read-Only Ceremony View Inspector** showing Title, Date/Time, Venue/Wayfinding, Dress Code Name + Color Swatches, **Invited Guest Groups & Member Counts**, and clear **`Edit`** + **`Delete`** buttons.
  - **Edit Form (Clean 3-Page `SalonPagedForm`):**
    - Page 1: **Title**, **Ceremony Type** (fixes `PATCH /ceremonies/:id` at `plannerRoutes.ts:1652` so changing type actually updates `themeTokens`), Date/Start/End, Venue (`In-Hotel` hall/floor/lift wayfinding vs `External` map), and strictly **Optional collapsed Backup Venue** (empty by default).
    - Page 2: **Simple Dress Code:** Normal **Dress Code Name** (e.g., *"Marigold Yellow Ethnic"*) + optional color swatch picker (fixes `WeddingCeremoniesView.tsx:285` so clearing swatches persists, and fixes Card View `L1230` to use `dressColorSwatches`).
    - Page 3: **Invited Guests & Rules:** Select by **Guest Groups / Invite Tiers** (plus searchable household toggle — never blindly wipe per-member overrides), **`All Invited Guests | Selected Families Only`**, and **`Pause Games During Ceremony`** toggle.
  - **Delete Ceremony Everywhere + Safe Backend Cascade:** Add **`Delete`** with `TahoeConfirmPopover` in **both Card View and Table View** (plus View Inspector). Fix `DELETE /ceremonies/:id` (`plannerRoutes.ts:1800–1848`) to **cancel queued `MessageJob`s** (stopping reminders for deleted ceremonies), unlink `MediaPost.ceremonyId`, clear `Wedding.activeCeremonyId`/`pinnedCeremonyId`, and clean `WeddingGame`/`GuestGroup`/`CrewPass`.
- **ADD / UPGRADE:**
  - **Direct Dress Code → Guest View Visual Sync:** When Dress Code Name + Swatch Color(s) are set, Guest `Schedule` cards, `Home` Hero card, and `Event Detail Sheet` all render the **exact Dress Code Name + Color Swatch pills + subtle matching accent border/ribbon** (no longer hidden solely behind a tap).
- **Device Strategy & 4-Role Sync:**
  - *Desktop:* High-density Table/Card view + docked View/Edit Inspector + Filter Drawer with `<PanelLeftClose />`.
  - *Tablet/Mobile:* Clean chronological timeline cards with swipe/tap View & Delete + mobile filter `<X />`.
  - *4-Role Sync:* Ceremony edits/deletes immediately sync across Planner, Host `Schedule`, Guest `Schedule`/`Home`/`.ics`, and Crew `Schedule`.
- **Hidden Edge Cases Spotted:**
  - Deleting a ceremony that already has confirmed RSVPs or uploaded Moments photos must show the exact impact count in `TahoeConfirmPopover` (*"42 confirmed guests and 18 photos are linked to this ceremony — photos will move to General Gallery"*).

---

### 7. Rooms (New Wedding Import/Export, Manual Floor/Wing/Villa Setup, Reveal Lock, Hotel Check-in Ticks)

- **REMOVE / CUT:**
  - Remove `"Creation Mode"` jargon & raw monospace `"CSV Paste"` textarea (`PlannerLogisticsTab.tsx:749–761`).
  - Remove duplicate `"Suite"` from both `Unit Type` & `Category` dropdowns (`L859/875`), remove duplicate toolbar vs overflow actions (`Auto-Assign`, `Publish`, `Swap`), remove duplicate `Reveal Lock Status` filter, and remove jumpy inline table `<SalonSelect>` dropdowns.
  - Replace `"Reveal Lock"` / `"Early Manual"` jargon with **`Hidden from Guests | Visible to Guests`** and **`Early Check-In`**.
- **SIMPLIFY / FIX:**
  - **New Wedding Onboarding (`rooms.length === 0`):** Fix `"1 properties · 0 open"` grammar bug (`L1237`), disable `Auto-Assign`/`Swap` when 0 rooms exist, and render a guided onboarding card: **`Upload Hotel Rooming Sheet (.xlsx/.csv)`** + **`Download Sample Sheet`** + **`Add Rooms Manually`**.
  - **Dead-Simple Manual Creation:** Single clean `SalonPagedForm` supporting `Range (101–115)` or `Specific Numbers (104, 107, V-01)` with Hotel/Property, Wing/Block, free-text Floor (`Poolside`, `1st Floor`), Unit Type (`Room | Suite | Villa | Cottage | Tent`), `Elder/Lift Friendly`, and `Early Check-In (Manual Only)` — keeping manual Early-Arrival rooms 100% excluded from Auto-Assign.
  - **Strict View Mode vs. Edit Mode + Concurrency Locks:** Clicking a room opens a Read-Only **Stay Unit View Inspector** (showing assigned family, arrival time, hotel check-in status tick, guest visibility toggle, Host room notes, and explicit **`Assign/Swap Family`** or **`Edit Unit`** buttons). Add optimistic `version` CAS checks in `roomAllocatorService.ts:361–370, 566–624` so two planners never overwrite each other.
  - Add `<PanelLeftClose />` / mobile `<X />` on Rooms Filter Drawer and fix desktop table alignment.
- **ADD / UPGRADE:**
  - Real **`.xlsx` / `.csv` File Uploader + Export Rooming Sheet** (mirroring Households' upload UX) + live **Hotel Check-In Ticks** (`Key Handed Over` + `Welcome Hamper Placed`) synced bidirectionally with Hotel Desk Crew.
- **Device Strategy & 4-Role Sync:**
  - *Desktop:* Compact single-row Table + Property/Wing Floor-Plan Tile Board + docked Inspector.
  - *Tablet (Hotel Lobby Desk):* Touch-friendly Floor-Plan Tile Board grouped by Hotel/Floor for fast check-in morning scanning.
  - *Mobile:* Grouped room cards with instant search & 1-tap `Visible to Guests` / `Check-In Tick`.
  - *4-Role Sync:* Household-scoped `room.updated` SSE (never leaking hidden drafts to `guests_public`) syncs Planner Reveal → Guest `My Room` → Host `Stays & Travel` ↔ Hotel Crew check-in ticks.
- **Hidden Edge Cases Spotted:**
  - Large Indian joint families frequently need **2–3 adjacent rooms** under one Household (`Household.roomIds[]`). Ensure View Inspector displays all rooms assigned to that household together and `Auto-Assign` keeps multi-room families on the same floor/wing.

---

### 8. Travel, Time-Stacked Arrivals/Pickups & Caterer Sheet

- **REMOVE / CUT:**
  - Remove hardcoded fake driver `'Assigned Wedding Fleet'` / `'+919820000101'` (`pickupClusterService.ts:109–110`).
  - Remove non-paged scrollable `Assign Driver` drawer (`PlannerLogisticsTab.tsx:2335`).
- **SIMPLIFY / FIX:**
  - **Fix `TravelLegSchema.departureTime` Data Loss (`Household.ts:126–139`):** Add `departureTime: { type: Date }` to `TravelLegSchema` and fix `submitGuestRsvp` (`householdImportExportService.ts:461, 473`) so departure leg timestamps stop saving into `arrivalTime`.
  - **Fix `'GENERIC'` Carrier Clustering Bug (`pickupClusterService.ts:64–82`):** Never match `'GENERIC' === 'GENERIC'` across days! Cluster strictly within the 45-min arrival window and add concurrency lock + `batchId: null` guard to `autoClusterArrivalBatches`.
  - **Fix NRI Timezone Shift (`GuestMyInfoSheet.tsx:47–52, 739–773`):** Capture arrival/departure date + time explicitly in the **Wedding Venue Timezone** (`venueTimezone`) with a clear label (*"Udaipur Local Time — IST"*) instead of browser-local `datetime-local`.
  - Convert Assign/Edit Driver Batch to `SalonPagedForm` + add `SalonListPagination` and View vs. Edit separation.
- **ADD / UPGRADE:**
  - **Full `+ Add Vehicle / Cab & Driver` CRUD (`POST/PATCH/DELETE /weddings/:weddingId/pickups`):** Allow planners to manually add vehicles/cabs (`Innova`, `Tempo Traveller`, `Sedan`, `Coach`), vehicle plate, driver name & phone, pickup gate, arrival/departure batch window, and direct guest seat assignments (`memberStops[]`) via `SalonPagedForm` — replacing demo-only static cards with real fleet management.
  - **Time-Stacked Arrivals & Departures View:** Chronological hour-by-hour arrival/departure timeline showing Flight/Train #, Origin City, Guests count, Driver assigned (with tap-to-call), and unbatched arrivals clearly flagged.
  - **Live Read-Only Caterer Sheet & Link:** Dedicated per-ceremony catering summary (Confirmed + Maybe headcounts, Veg / Jain / Non-Veg / Kids / Bar breakdown, Chauvihar early Jain meal count, live delay status) exportable as XLSX AND shareable via a lightweight read-only **Caterer Link** (zero private guest phone/ID data).
- **Device Strategy & 4-Role Sync:**
  - *Desktop:* 3-tab `Arrivals | Departures | Crew Roster` with auto-cluster, driver management, and Caterer Sheet export/link.
  - *Tablet/Mobile:* Chronological time-stacked arrival cards with 1-tap Call Driver / Call Guest / Mark Picked Up.
  - *4-Role Sync:* Guest submits travel → appears immediately in Planner Time-Stacked Arrivals, Host `Stays & Travel`, and Airport Crew `Arrivals Manifest`; driver assignment immediately surfaces Driver Name + Vehicle + Call button on Guest `My Travel`.
- **Hidden Edge Cases Spotted:**
  - Staggered family arrivals (Father arrives Day 1 morning by flight; Son arrives Day 2 evening by train): ensure time-stacked clustering tracks **per-member legs** cleanly and Guest `My Travel` displays each arriving member's assigned shuttle separately.

---

### 9. Live Control, Signature On-Ground "Outer Layer", Lead Delegation & `Auto` Mode Verdict

- **REMOVE / CUT:**
  - **Cut `Auto` & `Pin` buttons** (`WeddingLiveControlView.tsx:266–282`, `ceremonyStateService.ts:212–224`) — verdict: broken and harmful during unpredictable Indian weddings.
  - **Cut the `"WhatsApp Automation"` queue bar** (`Sync Queue`, `Test Dispatch`, `Gate Skips G1/G2/G3`, `L326–392`) from Live Control (move queue diagnostics to Automate logs).
  - **Cut hardcoded `+15m` silent card button** (`L485–495`) that cascades & blasts WhatsApp with zero confirmation.
- **SIMPLIFY / FIX:**
  - **Fix `ceremonyStateService.ts:425–432`:** Stop `Live Now`, `Pin`, and `Mark Ended` from firing `venue_swap` WhatsApp blasts.
  - **Fix Adjust Drawer Bug (`WeddingLiveControlView.tsx:99, 163`):** Stop pre-filling `customVenueName` with `backupVenueName` so delaying a ceremony never accidentally triggers a Backup Venue Switch.
  - **Fix Mobile/Tablet Visibility (`L265–303`):** Remove `hidden @[1040px]:flex` so `Start Live / End`, `Delay`, and `Switch Venue` are 1–2 clicks on every screen size.
- **ADD / UPGRADE:**
  - **1–2 Click Live Control:** Per ceremony: **`Start Live / End`**, **`Delay`** (`+15m | +30m | +45m | +60m | Custom` + explicit `Shift Later Ceremonies?` [OFF default] + `Notify Guests?` toggle), and **`Switch Venue`**.
  - **Signature On-Ground "Outer Layer" (Fast 5-Module Execution Hub):**
    - Clean 5-module top/bottom shell: **`Events | Travel | Guests | Rooms | Pickup & Drop`** built for rapid on-ground operation.
    - **Chained Action Flow:**
      1. Select **`Events`** (1, 2, 3, or All ceremonies) → floating **`Next / Done`** pill button.
      2. Select **`Groups / Guests`** (matching groups pre-selected; individual guest/household uncheck allowed).
      3. Verify **`Template`** (paper-style photo + message + auto-generated invite link).
      4. **`Send`** alongside a live side-by-side **`Overview` tracking panel** (`Approved / Confirmed`, `Pending`, `No Reply`, `Will Decide Later`) updating in real time as guests tap RSVP.
  - **On-the-Fly Lead Delegation:** 1-tap `Hand Off Lead Control` button in Live Control / Team tab to transfer active lead portal/override responsibility to an on-site co-planner.
- **Device Strategy & 4-Role Sync:**
  - *Desktop:* Split Live Control + Outer Layer Chained Flow with side-by-side live `Overview` response panel.
  - *Tablet (Command Desk):* Ideal landscape split — Event cards & Chained Selector on left, live Response Overview on right.
  - *Mobile (Pocket Execution):* Guarded `activeVertical === 'wedding_os'` **Apple-style floating rounded pill bottom dock** (`[Live | Guests | Rooms | Pickups]`, centered floating pill with safe-area margin — NOT flush to edge), wired `MobilePullToRefresh`, and sticky floating `Next / Done` action pill.
  - *4-Role Sync:* Live status/delay/venue changes ripple instantly via SSE to Host Lounge, Guest `Home`/`Schedule`/`Venue` + Updates Bell, Crew `Schedule`, and Caterer Link.
- **Hidden Edge Cases Spotted:**
  - If a planner selects **3 ceremonies** in the Chained Outer Layer and sends 1 broadcast, generate **ONE combined consolidated WhatsApp invite/update** per household (never 3 separate back-to-back messages to the same phone).

---

### 10. Ground Crew PWA (Roles, Timetable, Arrivals, Live `Free / Busy` Team Roster + 1-Tap Help, Offline Fixes)

- **REMOVE / CUT:**
  - Remove hardcoded `/weds/` path in `app/weds/[slug]/crew/page.tsx:223` (breaks on `weds.tharo.tech` subdomain).
  - Remove silent conflict swallowing (`CrewOfflineDeskView.tsx:276–289`) that hides server conflicts under `"Refreshed"`.
- **SIMPLIFY / FIX:**
  - **Fix 3 Critical Blockers:**
    1. **Offline Reload Cache Miss (`CrewOfflineDeskView.tsx:202 vs 216`):** Key IndexedDB consistently by `passToken` (not `objectId` online vs `slug` offline) so offline reload works 100% of the time.
    2. **React 18 Batched State Race (`L344–366`):** Compute updated manifest synchronously before calling `setManifest()` & `saveCrewManifest()`.
    3. **PDF Check-In ID Crash (`L524–529`):** Support server-rasterized PNG preview (for both images and PDFs) so Crew never hits `"Could not decode ID image."`.
  - **Fix Backend Scope & Auth Gaps:** Enforce `pass.role`, `assignedBatchIds`, `assignedRoomIds`, and `assignedHotelNames` inside `syncOfflineCrewActions` (`pickupClusterService.ts:521–662`); fix `CrewPass` active count query (`revokedAt: null`, `plannerRoutes.ts:398`); bridge `wed_sid_<weddingId>` Unified-OTP Crew sessions into `crewOfflineRoutes.ts` so OTP-logged crew don't hit a PIN dead-end.
- **ADD / UPGRADE:**
  - **4 Role-Aware High-Contrast Field Tabs:** **`Tasks`** (`Active | Completed` + search) | **`Arrivals`** (chronological flight/train arrivals with tap-to-call driver & guest, even before batching) | **`Schedule`** (live ceremony timetable + delays/venue shifts visible to ALL crew roles) | **`Team`** (**Live Team Roster**).
  - **Live `Free / Available` vs. `Busy` Status + 1-Tap Call/Help (`CrewPass.ts` + `PATCH /crew/:passToken/availability`):** Every crew member toggles `Available` / `Busy` / `On Break` from the header; `Team` tab lists fellow on-site staff, their live status, role, and **1-tap Call / Request Backup** to Lead Planner, Hotel Desk, or Transport Head.
  - **Gate QR Pass Scanner:** Built-in camera QR scanner on `Tasks` to scan Guest & Host Gate QR Passes (`GuestHelpdeskSheet` / `HostConciergeSheets`) for instant check-in & seat-cap verification.
  - **Crew SSE + 30s Poll:** Live updates when Planner adds a pickup, swaps a room, or delays a ceremony.
- **Device Strategy & 4-Role Sync:**
  - *Mobile (Primary — Outdoor/Basement):* Solid dark high-contrast slate (zero heavy glass blur), `48px` primary buttons, offline queue + clear conflict toast.
  - *Tablet (Airport/Hotel Desk):* 2–3 column task board with side-by-side Arrivals & Check-In desk view.
  - *Desktop (Logistics Desk):* Full 3-column Hospitality Desk monitor.
  - *4-Role Sync:* Crew `Free/Busy` status & check-in/pickup ticks sync live to Planner `Pickups & Crew` roster, Host `Stays & Travel`, and Guest `My Room` / `My Travel`.
- **Hidden Edge Cases Spotted:**
  - Expired `CrewPass` TTL (`CrewPass.ts:62`) deletes the document 24h after expiry, causing `reset-pin` (`pickupClusterService.ts:274`) to fail on multi-day extended weddings — extend TTL to `7 days` after `expiresAt` while keeping runtime expiry strictly enforced at `expiresAt`.

---

### 11. Guest View (Desktop/Tab/Mobile, Apple Floating Pill Dock, Dress Code Sync, `Maybe` + Dance RSVP, Updates Bell, Elder Accessibility, Selective Photo Download)

- **REMOVE / CUT:**
  - Delete unused `GuestMyStayView.tsx` (27L), remove `"+91 / E.164"` telecom jargon (`EnterCelebrationLoginCard.tsx:473`), remove hardcoded `bg-amber-50` / `bg-white` strips in `GuestBottomSheet.tsx:114–136`, and strip private ceremony venues from unauthenticated `GET /:slug/calendar.ics` (`routes/index.ts:430–482`).
  - Stop shipping raw `MediaPost.reactedByKeys[]` in guest feeds (`mediaAndArchiveService.ts:127`).
- **SIMPLIFY / FIX:**
  - **Per-Ceremony RSVP (`GuestMyInfoSheet.tsx:160–193`):** Upgrade from binary all-or-nothing `Going / Not Going` to clean per-member ceremony selection with **4 statuses (`Going | Maybe / Decide Later | Unable`)**, configurable meal tags, **Sangeet/Dance opt-in** (with optional song/group note), and **`Request +1`** button when the family link cap is reached.
  - **Elder-Friendly Accessibility (`44pt+` & Full Hindi Support):** Bring `LocalePillSwitcher` + a subtle **`Aa` (`Normal ↔ Large`)** text-size toggle into signed-in Guest header/`My Info`, wire `t(...)` translations across ALL signed-in Guest screens (currently 100% hardcoded English), and bump all `32–40px` pills/tabs to `>= 44px` with readable `12px+` nav labels.
  - **SSE & Slow-3G Resilience:** Wire `es.onerror` reconnect backoff + auto `loadPortal()` on `isOffline: true → false`, support tokenless cookie SSE (`/portal/:slug/me/events/stream`) + `MOMENTS_VIEWER` SSE, add height-matched loading skeletons, and fix `manifest.webmanifest` `start_url` & PWA icons.
- **ADD / UPGRADE:**
  - **Apple-Style Floating Rounded Pill Bottom Dock (`GuestBottomNavShell.tsx`):** Float the 5-slot Guest bar (`Home | Schedule | [Helpdesk] | Venue | Moments`) as a sleek rounded capsule pill with bottom/side safe-area clearance (`bottom-[max(0.75rem,env(safe-area-inset-bottom))] mx-3 rounded-full`) + subtle frosted glass strictly on the floating chrome (never on dense content cards).
  - **Guest Updates Bell (`GuestUpdatesSheet.tsx` — replacing 0-byte stub):** Compact top-bar Bell with unread badge opening Gate-1-filtered household updates (all ceremony delays, venue shifts, room reveal, pickup driver dispatched, planner broadcasts).
  - **Dress Code Visual Sync:** Display Dress Code Name + Color Swatch dots directly on `Home` Hero card and `Schedule` rows.
  - **Retention Download Split (Guest Selective Download):** Inside `Moments`, allow guests to **select individual photos/videos** (multi-select checkmarks → download selected photos or save single photo cleanly) + view Official Photographer Album card + live 45-day countdown — reserving bulk **Master Archive ZIP** strictly for Planner/Host (with privacy consent).
- **Device Strategy & 4-Role Sync:**
  - *Mobile (`390px`, Primary — WhatsApp WebView):* Single-column luxury cards, floating Apple pill dock, tactile bottom sheets, 60fps solid cards.
  - *Tablet (`820px`):* Balanced 2-column `Home` / `Moments` + centered `max-w-lg` sheets.
  - *Desktop (`1280px+`):* Sleek frosted Top Navbar (replacing bottom pill) + 2-column editorial `Schedule`, `Venue`, `Moments` + sticky Leaderboard/Blessings rail.
  - *4-Role Sync:* Guest `Going/Maybe/Declined`, Dance Opt-In, `+1` Request, Travel, and Masked ID sync live to Planner, Host, and Crew.
- **Hidden Edge Cases Spotted:**
  - When a guest opens a shared `/g/<token>` link inside **iOS/Android WhatsApp In-App Browser**, multi-file downloads can get blocked by WebView — handle single-photo native download + clean *"Save Selected (N)"* fallback with clear iOS long-press / Android download guidance.

---

### 12. Host View (Desktop/Tab/Mobile, Full Live Updates, Bounded Controls, Catering, Photo/Video Moderation, Instant Table QR Flow)

- **REMOVE / CUT:**
  - Remove hardcoded `"Synced"` indicator (`HostCelebrationView.tsx:790`) and remove silent 12-photo / 10-blessing truncation (`L1351, L1436`).
- **SIMPLIFY / FIX:**
  - **Bounded Host Controls (`Wedding.hostPermissions`):** Planner configures explicit per-wedding Host permissions (default: Read-Only for Live Delays/WhatsApp Blasts; Full Control for **Theme Confirmation**, **Pending Family RSVP Nudges**, **VIP / Room Requests**, **`+1` Cap Approvals**, and **Photo/Blessing Moderation**). Close the `hostRoutes.ts` `view`-admin RBAC bypass.
  - **Host Lounge Usability:** Add **Guest Search** (essential at 200+ families), render the already-fetched **`dashboard.catering`** (Veg / Jain / Non-Veg / Kids / Maybe headcounts per ceremony), paginate **Photo & Video Moderation** with real video poster/player previews (fixing the dead `<Camera />` icon at `L1359`), and add `customPaletteOverrides` + SSE reconnect status.
  - **Apple-Style Floating Pill Bottom Dock:** Match Guest's calm floating rounded pill rhythm (`Home | Guests | [Planner] | Stays & Travel | Events & Moments`) on mobile, with a compact single-line frosted header on Desktop `max-w-7xl`.
- **ADD / UPGRADE:**
  - **Instant Table QR Photo Upload Flow (Fixing the 4-Step Dead-End):**
    - Replace the broken `/<slug>/moments` redirect (`moments/page.tsx:24` → closed `WeddingEnvelopeSeal` → OTP → `/home`) with a signed **Table QR upload token** (`/<slug>/moments?table=<qrToken>`).
    - Scanning at a reception table opens an instant lightweight screen: enter **Your Name** (optional Table #) → upload compressed photos/videos directly into the **Host/Planner Moderation Queue** (strict per-device rate limit, zero private venue/room/family data exposed).
  - **Host Consent-Based Master Download:** Surface the Planner-approved Master Archive download + Official Photographer Album link cleanly once post-wedding archive is ready.
- **Device Strategy & 4-Role Sync:**
  - *Mobile:* Matching 5-slot floating pill dock, `44pt+` touch targets, `LocalePillSwitcher` + Hindi `t()`.
  - *Tablet:* 2-column Overview + Stays/Travel split.
  - *Desktop (`>=1024px`):* Full-width Family Control Lounge (`Overview` 65/35 split, `Guests` + side detail panel, 3-col Photo/Video moderation grid).
  - *4-Role Sync:* Host Theme Confirmation (`wedding.theme_updated`) now wired into `WeddingPlannerHubView` SSE; Host `+1` approvals and VIP room notes ripple live to Planner & Guest.
- **Hidden Edge Cases Spotted:**
  - Table QR spam protection: enforce a Wedding-configurable `tableQrUploadsEnabled` toggle (Planner/Host can pause Table QR uploads with 1 click after reception ends) + max `15` uploads per device hash + default `pending_review` moderation option.

---

### 13. Finale — Luxury Invitation & Destination Theme Studio (R2 3-Layer `.webp` + CSS 3D Reveal + Post-Attendance Card Re-Open)

- **REMOVE / CUT:**
  - Delete duplicate Theme Picker inside `Wedding Setup` (`WeddingInviteConfigPanel.tsx:420–497`).
  - Delete dead `CeremonyCardSkin` & `ThemeFrame` exports across all 9 plugins (`sharedPrimitives.tsx:355–438`).
  - Remove heavy SVG `<feTurbulence>` filter (`sharedPrimitives.tsx:110–119` — mobile scroll killer), stick-figure horizon SVGs (`DestinationHorizonAccent.tsx`), and hardcoded `|| श्री गणेशाय नमः ||` (`royal_rajasthani.tsx:92`).
- **SIMPLIFY / FIX:**
  - **Fix All Contrast & Hydration Bugs:** Replace all 16+ `text-[color:var(--wed-bg)]` buttons with `--wed-primary-ink`, hydrate `customPaletteOverrides` across SSR (`app/weds/[slug]/layout.tsx:58`), `HostCelebrationView`, and offline `useGuestPortalData`, fix `minimal_ivory` accent contrast (`3.1:1` → `>= 4.5:1`), and add automatic WCAG AA contrast clamping in `themeEngine.ts`.
  - **Real Live Preview (`ThemeMobilePreviewFrame.tsx`):** Render the actual selected theme plugin + `customCoverBannerUrl` + 3-layer artwork (fixing the forced lotus monogram bug at `L129`).
- **ADD / UPGRADE:**
  - **R2-Hosted 3-Layer `.webp` Artwork + CSS 3D Wax-Seal Reveal (Zero Local Bloat):**
    - Store theme/custom layers strictly on Cloudflare R2 (`wedding-themes/` & `wedding/{agencyId}/{weddingId}/artwork/`):
      - **Layer 1 (`backdropWebp`):** Destination/paper texture (`<= 80 KB`).
      - **Layer 2 (`archFrameWebp`):** Heritage arch / floral / modern frame (`<= 60 KB`).
      - **Layer 3 (`crestWebp` + Editorial Typography):** Couple monogram / sacred crest + serif/Indic typography, paired with a smooth CSS 3D envelope-flap fold (`perspective` + `rotateX`, disabled under `prefers-reduced-motion`).
    - Direct R2 uploader inside `PlannerThemeDesignTab` (no manual URL pasting).
  - **Post-Attendance Invitation Card Re-Open:** Add a prominent **"View Invitation Card"** button inside Guest `My Info & Pass` and `Home` linking to `/<slug>?view=invite&replay=1` (explicitly re-opening the 3D wax seal even for already-authenticated guests, with clear `"Replay Envelope"` label visible on mobile).
- **Device Strategy & 4-Role Sync:**
  - *Desktop (Planner & Host):* Side-by-side Theme Studio (9 Traditions × Destination Layers × Color Palette + R2 Upload) + interactive Phone Preview (`Cover | Haldi | Sangeet | Pheras | Reception`).
  - *Tablet/Mobile (Guest & Host):* Fast lazy-loaded `.webp` 3-layer invitation cover + 60fps solid interior cards (zero heavy glass blur on dense reading surfaces).
  - *4-Role Sync:* Planner publishes theme → Host gets 1-tap `Approve & Confirm` → Confirmed theme ripples via `wedding.theme_published` SSE to Planner, Guest Cover/Portal, Printable Table QR Card, and Dress Code palette.
- **Hidden Edge Cases Spotted:**
  - When a wedding uses a **Custom Uploaded Invitation Image/Video** alongside a Theme Preset, provide a clean toggle (`Layered Theme Card` vs `Full Custom Designer Card`) so bespoke PDF/designer invites from luxury agencies aren't awkwardly cropped inside a palace arch frame.

---

## SECTION 2 — Final Divided Phases & Micro-Slices Execution Blueprint

> **Mandatory 4-Step Delivery Cycle for EVERY Micro-Slice:**  
> **Step A (Grill Session)** → **Step B (Locked Slice Plan)** → **Step C (Deep Isolated Build — 0 Salon OS Edits)** → **Step D (Full-Stack Verification Gate: DB + Stress Test + Build + 4-Role E2E)**.

| Phase | Slice | Goal | Backend / DB Scope | Frontend Scope (Desktop + Tablet + Mobile, Wedding-Isolated) | 4-Role Sync Verification | Pre-Build Grill Questions (Step A) |
|---|---|---|---|---|---|---|
| **Phase 1: Security, Core Bridge & Automations** | **Slice 1.1** *(Done)* | **Core Bridge (`483a51f`) Lockdown, RBAC Closure & Demo Separation** | `coreBridgeService.ts`, `weddingAuth.ts`, `hostRoutes.ts`, `plannerRoutes.ts`, `entitlementService.ts`, `demoWeddingSeeder.ts`, `WeddingUser.ts`, `stressTestWeddingBackend.ts` | Read-only banners & `view`-only button guards across Planner; `All Weddings` (`isDemo: false`) vs separate Demo Mode toggle + `Restore Udaipur` dev/pitch-only; `Preview as Guest / Host` buttons. *(0 Salon edits)* | Planner (`super_admin` / `admin`) ↔ Core SSO ↔ Host (`hostPermissions` + `GET/DELETE /hosts`). | 1. Should `Demo Mode` toggle appear for all Super Admins in staging/pitch mode or strictly `NODE_ENV !== 'production'`? 2. Keep default Host `canOverrideCeremonies` = `false`? |
| | **Slice 1.2** *(Done)* | **RSVP Reminder Storm Fix, Rate Limiter, SSE Backbone & Planner Notifications** | `messagingOrchestrator.ts`, `MetaWhatsAppWeddingAdapter.ts`, `inboundReplyService.ts`, `WeddingEventBus.ts`, `MessageJob.ts`, `ceremonyStateService.ts` (fix `venue_swap` blast), `plannerRoutes.ts` (`/notifications`, `DELETE /ceremonies` job cancel), `guestPortalRoutes.ts` (`/me/events/stream`) | Wire live Planner Notification Bell (`ActivityLog`), real `sseConnected` indicator, reconnect backoff + 20s poll across all SSE hooks; verify confirming RSVP never floods green reminder bubbles. | **All 4 Roles** (`Planner ↔ Host ↔ Guest ↔ Crew`) live SSE + reconnect on unstable Wi-Fi. | 1. Send a single optional WhatsApp `"RSVP Confirmed"` receipt on RSVP submit (`ON/OFF` in Setup)? 2. Rolling reminder lookahead window: `24h` before ceremony? |
| | **Slice 1.3** *(Done)* | **Private R2 Media Security, Real Watermarking & Async Archive Engine** | `PrivateR2WeddingAdapter.ts`, `mediaAndArchiveService.ts`, `guestPortalRoutes.ts`, `crewOfflineRoutes.ts` (`mediaKeys[]` guard, `ContentLength`, rasterized PNG/PDF watermark, async ZIP jobs, full retention purge + orphan sweep) | Async ZIP building/ready/retry UI in `WeddingRetentionArchiveView.tsx` & `GuestMomentsView.tsx`; consent-based Planner Master ZIP vs Guest selective photo download prep; fix Crew PDF ID preview. | Guest (ID/Photo upload) ↔ Crew (Watermarked ID verify) ↔ Planner (Retention/Master ZIP). | 1. Require explicit Planner consent checkbox before generating Master ZIP containing guest photos? 2. Auto-delete abandoned presigned R2 uploads after `24h`? |
| **Phase 2: Unified A→B→C→D Planner Shell, Setup & Operations** | **Slice 2.1** *(Done)* | **3-Group Hairline Sidebar, `Overview`/Duplicate `Broadcast` Removal, Dark Mode Opacity, 5-State Wedding Lifecycle & Zero-404 Demo Mode** | Delete `GET /planner/agency-overview`; Mongo `{ _id: { $in: allowedIds } }` filtering on `/weddings`; add signed short-lived planner preview handshake (`GET /planner/weddings/:weddingId/preview-link` + `?preview=` verification in `resolvePlannerSessionFromRequest` + `serverSession.ts`) so Demo `Preview as Guest / Host` never 404 while outsiders stay 404; lifecycle status helper. | Delete 5 dead files (`WeddingAgencyOverviewDashboard`, `PlannerAgencyHub`, `PlannerLiveWorkspace`, `StandaloneTahoePlannerShell`, `PlannerCommsAndTriageTab`); always-visible Salon-style 3-group hairline sidebar (`Pinned`: Dashboard, All Weddings, Live Control \| `Setup`: Details & Privacy, Team & Hosts, Theme & Invite Card, Templates \| `Operations`: Ceremonies, Households & CSV, Rooms & Keys, Pickups & Vehicles, Memories & Archive); remove duplicate sidebar `Broadcast` & `Reply Triage`; Dashboard-only RBAC switcher; `All Weddings` 5-state tabs (`Live \| Active \| Upcoming \| Draft \| Completed`) + separate Demo Sandbox + persistent `DEMO MODE` banner; isolated `.weds-*` opaque obsidian Dark Mode surfaces (0 `.salon-*` edits); 4-slot mobile dock (`Live \| Guests \| Rooms \| Pickups`) + `<MobilePullToRefresh />` + guarded `activeVertical === 'wedding_os'` mobile top-right `Profile` avatar in `Header.tsx`. | Planner Desktop ↔ Tablet ↔ Mobile seamless sync + working Demo Guest/Host preview tabs (0 Salon `page.tsx`/`FloatingNavRail`/`Header`/`globals.css` regressions). | Locked A→B→C→D 3-group hairline sidebar, 5-state lifecycle, zero-404 Demo preview, and opaque Wedding dark surfaces. |
| | **Slice 2.2** *(Done)* | **Dashboard 4-Step Setup Progress Strip, Setup Decomposition & Acting Lead Delegation** | `Wedding.ts` (`venueCountry`, `customCommunityLabel`, `hostPermissions`, `dietaryPresets`), `WeddingUser.ts` (`weddingRole`, `hostSide`), `plannerRoutes.ts` (`POST /delegate-lead`, seat cap check on lead partner), `HostGuestRequest.ts` (`extra_seat` `+1` type) | **4-Step Guided Setup Progress Strip** on `Dashboard` for new/`Draft` weddings (`1. Family & Dates → 2. Team & Hosts → 3. Theme & Invite → 4. Privacy & Templates`); decompose `WeddingInviteConfigPanel.tsx` into calm Setup screens (`Details & Privacy`, `Team & Hosts` with Acting Lead delegation & `WeddingReadOnlyGuard` for Co-Planners, `Theme & Invite Card`, embedded shared `Templates`); lean 3-step `SalonPagedForm` Create Wedding; remove N×M matrix from `WeddingTeamAccessSettingsSection.tsx`; separate `Plans & Credits` drawer. | Super Admin ↔ Lead Planner ↔ Co-Planner (live Acting Lead delegation) ↔ Family Host. | 1. When Lead Planner delegates Acting Lead control, keep original Lead as `Co-Planner (Edit)`? 2. Auto-dismiss Setup Strip once all 4 milestones are complete? |
| | **Slice 2.3** *(Done)* | **Operations Part 1 — Master `Contacts`, `Households & CSV` & `Ceremonies` Overhaul** | New `WeddingContact` model & routes (`import-vcf`, `import-csv`, `dedupe`, `promote-to-households`), unique `{ weddingId, primaryPhoneE164 }` on `Household.ts`, atomic invite-code retry, `__v` optimistic lock on `submitGuestRsvp`, `HouseholdRsvpStatus` += `'maybe'`, `sangeetPerformance`; `Ceremony.ts` `PATCH` `themeTokens` + empty swatches fix & `DELETE` cascade cancelling `MessageJob`s. | Build `WeddingContactsView.tsx` (Top-Bar `Contacts`: source-file filter, A–Z sort, dedupe preview, Indian family tags, 1-click promote to Households); upgrade `PlannerHouseholdsTab.tsx` (strict View vs Edit, `All \| NRI \| Outstation \| Local` bar, remove duplicate Setup & filter exports, `SalonPagedForm` Invite Host); overhaul `WeddingCeremoniesView.tsx` (View vs Edit Inspector, plain labels, optional collapsed Backup Venue, simple Dress Code Name + Swatches synced to Guest, Delete in Card & Table). | Planner (Contacts → Households → Ceremonies) ↔ Host ↔ Guest (live dress code & RSVP status). | 1. Keep `Contacts` Agency-wide with per-wedding filter? 2. Default shared-phone conflict action: `"Group into 1 Household"`? |
| | **Slice 2.4** *(Done)* | **Operations Part 2 — `Rooms & Keys` + `Pickups & Vehicles` Overhaul** | `Room.ts` (`maintenance` + `keyHandedOver` / `keyHandedOverAt`), `roomAllocatorService.ts` (strict `needsRoom === 'yes'` auto-wiring excluding Local/`own_stay`, manual-only Early Check-In, optimistic CAS `expectedVersion` -> `409`, `.xlsx/.csv` upload parser, household-scoped SSE); `TravelBatch.ts` (`vehicleType`, `capacity`, `notes`, removed fake driver defaults), `pickupClusterService.ts` (fixed `'GENERIC'` carrier bug, removed fake `+919820000101`, `GET /pickups/queues` two-bucket `Ready to Cluster` vs `Flight Details Pending`, full manual Vehicle/Driver CRUD `POST/PATCH/DELETE /pickup-batches` & `/pickups`). | Dedicated `WeddingRoomsView.tsx` (0-room onboarding card with `Add Room Range` / `Upload Rooming Sheet` / `Download Sample`, KPI summary + Needs Room Queue drawer, Table & Property Tiles, Swap Mode, View vs Edit Inspector with `Key Handed Over` & `Welcome Hamper` toggles + WhatsApp Room Card share) & `WeddingPickupsView.tsx` (3 tabs `Arrivals \| Departures \| Ground Crew`, Two-Bucket Queue strip with 1-click Auto-Cluster & 1-tap WhatsApp flight reminder, `+ Add Vehicle / Driver` `SalonPagedForm`, View/Edit/Delete Vehicle Inspector + 1-tap `Send Driver & Cab Details` via WhatsApp + Pickup/Caterer `.xlsx` exports); thin `PlannerLogisticsTab.tsx` wrapper. | Planner (`Rooms & Keys`, `Pickups & Vehicles`) ↔ Host `Stays & Travel` ↔ Guest `My Stay` ↔ Crew PWA. | Locked: Early Check-In rooms stay 100% manual; `needsRoom`/`needsPickup` auto-wire from Households; zero Salon OS edits. |
| **Phase 3: Host & Guest Portals + Theme Studio** | **Slice 3.1** *(Done)* | **Elder-Friendly Guest Portal, Bounded Host Lounge & Instant Table QR Moments** | `ceremonyStateService.ts` + `routes/index.ts` (public `/calendar.ics` strips private venues; signed rate-capped zero-OTP `GET/POST /:slug/table-qr/*` defaulting to `pending_review`); `mediaAndArchiveService.ts` (stripped `reactedByKeys`, paginated `getPaginatedGuestMediaFeed`, atomic `$pull`/`$push` `submitGameResponse`, Table QR helpers); `guestPortalRoutes.ts` (paginated `/me/media`, `/me/blessings`, `POST /me/extra-seat-request`); `hostRoutes.ts` (`maybeCount`, `pendingMediaCount`, `cateringBreakdown`, `PATCH /table-qr`); `plannerRoutes.ts` (`PATCH /table-qr`); **Suite 15v**. | **Apple floating rounded pill bottom dock** (`.weds-floating-pill-dock`) on Guest & Host mobile; built full `GuestUpdatesSheet.tsx` + Header Bell with live badge; `WeddingLocaleProvider` persistent **`Aa`** large-text elder mode (`.weds-large-text` in `wedding.css`) + `LocalePillSwitcher` across Guest & Host; `GuestMyInfoSheet.tsx` (`Going \| Maybe \| Unable`, Sangeet Dance opt-in, inline `Request +1`, Venue Timezone badge); `TableQrUploadView.tsx` + `/weds/[slug]/upload` zero-OTP camera funnel; `HostCelebrationView.tsx` (Guest Search, `Maybe` filter pill, Catering & Dietary Breakdown card, Table QR Pause/Copy card, Video + Photo moderation queue). | Planner/Host ↔ Guest (Updates Bell, `+1` seat request, Table QR moderation, `Maybe` & Catering sync). | Locked: Table QR defaults to `pending_review`; Host Lounge shows dedicated `Maybe` count & filter pill. *(User reminder: revisit Planner OS polish after remaining slices.)* |
| | **Slice 3.2** *(Done — 100%)* | **Luxury Invitation & Destination Theme Studio (R2 3-Layer `.webp` + CSS 3D Reveal)** | `Wedding.ts` + `ThemePreset.ts` (`inviteCardMode`, `backdropWebpKey`, `archFrameWebpKey`, `crestWebpKey`), `plannerRoutes.ts` (`POST /theme-artwork/upload-url`, `PATCH /theme-design` server-side WCAG AA `>= 4.5:1` contrast guard + R2 scope validation + signed URLs in overview/publish), `routes/index.ts` (`GET /:slug/public-invite` returns `inviteCardMode` & signed artwork URLs); `themeEngine.ts` (`minimal_ivory` WCAG AA `>= 4.5:1` light-mode accent upgrade); **Suite 16v**. | Replaced `<feTurbulence>` with GPU-safe CSS linen/cotton weave in `sharedPrimitives.tsx`; upgraded `WeddingEnvelopeSeal.tsx` with true CSS 3D flap lift (`prefers-reduced-motion` safe); fixed all 16+ `--wed-primary-ink` contrast bugs; merged `customPaletteOverrides` on SSR (`[slug]/layout.tsx`, isomorphic `mergeDesignerTokens`) & offline cache (`useGuestPortalData.ts`); removed hardcoded Ganesh invocation from `WeddingPortfolioView.tsx` & `royal_rajasthani.tsx`; replaced stick-figure horizon SVGs in `DestinationHorizonAccent.tsx` with minimalist architectural divider; removed manual URL paste inputs and added 3-layer R2 uploaders (`Backdrop`, `Arch Frame`, `Monogram Crest`) in `PlannerThemeDesignTab.tsx` + wired `crestWebpUrl` across all 9 theme plugins + `archFrameWebpUrl` in `ThemeCoverLoader.tsx` & `ThemeMobilePreviewFrame.tsx` (with theme-matched monogram variant); added **"View Invitation Card"** (`?view=invite&replay=1`). | Planner Theme Studio ↔ Host Approval Status ↔ Guest Invitation Cover & Post-Attendance Replay Card. | Locked: Supports both `Layered Theme Card` (3 R2 layers) and `Full Custom Designer Card`; Wax Seal replay accessible anytime from Guest `Home` & `My Info & Pass`. |
| | **Slice 3.2.5** *(Done — 2026-12-18)* | **Post-Pull Sync (`6619301`), Dashboard/Demo Polish & Full Cross-Device `@container` / Toolbar / Chats / Pickups Stabilization** | `plannerRoutes.ts` (accurate `needsRoom` room blocker math), `inboundReplyService.ts` (deduplicated `unreviewed_total` WhatsApp inbox count), `pickupClusterService.ts` (`memberCount` on `readyToCluster` items); merged 22 upstream Salon/Core commits (`6619301`) with zero Wedding regressions (all Suites **1–16v** passing). | Fixed RSC crash (`37d4553`: isomorphic `mergeDesignerTokens`); quiet inline `Demo Mode` pill + Dashboard/All-Weddings-only Preview/Create buttons (`06f53b9`); Dashboard alert bar wired to Top-Bar `Chats`, plain-language KPI copy & mobile/tablet ergonomics (`1d04ad5`, `97078e0`); fixed post-pull Salon branch leak (`BranchContext.tsx`), Salon real-tenant vertical hijack (`page.tsx`), leaked Salon Settings tabs (`settingsCatalog.ts`), dead `⌘K` Triage route (`CommandSearchModal.tsx`); fixed `WeddingWhatsAppChatsView.tsx` 1-letter vertical header squish (Dossier closed by default + slide-over `< 2xl`, `@container` header, wrapped desk chips); fixed overlapping segmented pills across **all 11 Wedding toolbars** (`compactThreshold` + removed overriding `compact` props); fixed `WeddingPickupsView.tsx` guest counts, single-line `Assign vehicle`, paged 1/2/3-col queue grid; added missing `@container` boundaries + `< lg` mobile/tablet scroll + dock clearance across **all 9 Wedding tables & card grids** + Ceremonies `Privacy & Access` filter. | Desktop (`1440px+`), Laptop (`1280px` w/ dual drawers), Tablet (`768px–1024px`), Mobile (`390px`) verified across all Wedding Planner screens with **0 Salon OS edits**. | Completed as stabilization gate before Slice 4.1. |
| | **Slice 3.2.6** *(Done — 2026-12-18)* | **Dashboard Editorial Luxury Header & High-Density Bento Upgrade + Upstream Sync (`5085bc7`)** | `plannerRoutes.ts` (extended `GET /weddings/:weddingId/overview` with zero-extra-query `pickupSummary` & `inboxPreview`); clean upstream merge of `5085bc7` (BSUID/username support, `Household.ts` sparse compound index, upstream Salon CI fix). | Upgraded Dashboard Header (`WeddingPlannerHubView.tsx`) into a calm 2-line Editorial Hero (`Greeting` + inline `Demo Mode` pill; inline single-line `SalonSelect` Wedding Switcher + `Live` dot) and 3 uncluttered right-side actions (`Preview & Share ▾` `TahoeAnchoredPopover`, single primary teal CTA, Refresh), removing duplicate wedding title, `Today \| Week \| Event` switcher, and redundant yellow voice-note alert bar so all 3 Bento rows fit above the fold on `1280px`; upgraded 4 Bento widgets (`WeddingBentoWidgets.tsx`): `Event Readiness` emerald hero (`grid-cols-3` showing all 3 clickable blockers at once), `WhatsApp Inbox` (top-2 clickable message previews), `Catering Counts` (proportional dietary bar + top-3 counts), and `Pickup Dispatch` (`waiting` chip + next arrival flight/terminal). | Planner Dashboard (`1440px`, `1280px`, `768px`, `390px`) ↔ `WhatsApp Chats`, `Rooms & Keys`, `Pickups & Vehicles`, `Ceremonies`, and `Host/Guest Previews`. | Phase 3 is **100% complete**; ready to inspect Salon Broadcast/Chats (read-only) and begin **Phase 4 — Slice 4.1**. |
| **Phase 4: Live Control, Households-First & Chained Broadcasts** | **Slice 4.1** *(Done — 2026-12-18)* | **Isolated Salon OS Chat Mirror, Paper-Style Templates & Top-Bar Broadcast Cleanup** | `WeddingTemplate.ts` (`IMAGE` header, `headerMediaKey`, `attachPortalLink`, `metaTemplateId`, real `DRAFT \| PENDING_META \| APPROVED \| REJECTED`), `messagingOrchestrator.ts` (`?householdId=` scoped timeline, `templateName` passthrough, signed `headerMediaUrl` & R2 `PendingMediaUpload` attach), `plannerRoutes.ts` (`POST /templates/header-upload-url`, `POST /replies/link-household` create/link unlisted numbers, fixed `invalidateWeddingPhoneCache` no-ops); **Suite 17v**. | New `web/src/components/weds/chats/*` (`WeddingChatsView.tsx`, `WeddingFamilyDrawer.tsx`, `WeddingComposerQuickBar.tsx`, `useWeddingChats.ts` — 1:1 isolated Salon Chat mirror across Desktop/Tablet/Mobile, 2-row sidebar with mobile `40px` pill height, `56px` floating header, strict 24h closed-window template gate, closed-by-default Family Drawer with 1-click Create New Household / Link Existing, contextual inline RSVP strip ONLY for unreviewed Pending replies, pure `All \| Unread \| Unlisted \| Resolved` tabs, ultra-light `Family Side + Voice Notes Only` filter, zero `localStorage` chat history, removed extra mobile `← Back to Wedding Cockpit` bar in `page.tsx`, zero edits to `web/src/components/chats/**`); new `WeddingPaperTemplateEditor.tsx`; cleaned `WeddingBroadcastView.tsx`. | Guest WhatsApp replies/audio ↔ Planner Chats & Paper Templates ↔ Households RSVP apply & unlisted phone linking. | Completed (`03eaaf4`). |
| | **Slice 4.1.5** *(Dev A — Tonight Handoff Foundation)* | **Households-First Hub, Family-Group View, Sub-Tags, Multi-Recipient WhatsApp, Multi-Ticket PDF Mapping & WhatsApp Chat Polish** | `Wedding.ts` (`rsvpConfig.allowPlusOneRequests`, default `true`), `Household.ts` (`members[].age`, `relationLabel`, `whatsappRecipient`, `notifyAllMemberPhones`, `isIndividualGuest`, `ticketAttachments[]` with `appliesToMemberIds[]`), `householdImportExportService.ts` (Export Sample Sheet `.xlsx`/`.csv` first with optional `Family / Head Name` e.g. `Vikrant Lalani & Family` vs `Manoj Lalani & Family`, blank-family solo guest, `Sub-Tag` → `customTags[]`, `syncHouseholdRecipientsToContacts` skipping blank `phoneE164` & never overwriting another wedding's `familyTag`), `messagingOrchestrator.ts` (`resolveHouseholdWhatsAppRecipients` max 8 phones/family, NO Meta WhatsApp Groups), `plannerRoutes.ts` (sample template download, full member CRUD/RSVP/ceremony checkboxes, manual Ticket & Guest ID Proof upload routes), `guestPortalRoutes.ts` (`GET /me` returns `ticketAttachments`, `inviteScope`, `invitedSeatCap`, `allowPlusOneRequests`; `POST/PATCH/DELETE /me/members` enforcing `Sahparivar` open vs hard-capped `invitedSeatCap`; `POST/DELETE/GET /me/tickets`); **Suite 17.5v**. | `WeddingChatsView.tsx` & `WeddingFamilyDrawer.tsx` (remove `Open in WhatsApp` from `⋮` & message `⌄`, clicking header or `⋮ → Family & Contact Info` opens full Family Drawer with all members + `Going \| Maybe \| Declined`, quiet plain-text RSVP in header); `PlannerHouseholdsTab.tsx` (Download Sample Sheet before Import, optional `Family / Head Name`, inline multi-member `+ Add Household`, direct Ceremony Checkboxes + Tier shortcut, double-click/click Family-Group Inspector with manual Add/Edit member, per-member RSVP, `Notify all members with phone (max 8)` showing exact billable phone count e.g. `2 phones` / `5 phones`, manual Ticket PDF mapping & plain `"Guest ID Proof"` upload); `WeddingContactsView.tsx` (auto-synced phonebook tagged with Family Name & Sub-Tags). | Planner (`Households & CSV` ↔ `Contacts` ↔ `Chats`) ↔ Guest Portal APIs ready for Dev B (zero backend edits needed by Dev B tomorrow). | Locked: `allowPlusOneRequests` toggle (default `true`); NO Meta WhatsApp Groups; plain `"Guest ID Proof"` copy; show exact billable phone count; commit locally on `develop` (NO push until cleared). |
| | **Slice 4.2** *(Dev A — Parallel Branch `feat/slice-4-2-live-control`)* | **Live Event Control, Chained Event Send & Quick Walk-In / +1** | `ceremonyStateService.ts` (remove `Auto`/`Pin`, fix `venue_swap` blast, default `Shift Later Ceremonies?` to `false`), **NEW** `liveControlRoutes.ts` mounted via `routes/index.ts` (consolidated multi-event `POST /chained-send` combining 1–N ceremonies into 1 single WhatsApp message per selected `whatsappRecipient` + `customTags`, `GET /live-response-overview`, `POST /walk-in`); standalone `testSlice42LiveControl.ts` (**Suite 18v**). | `WeddingLiveControlView.tsx` (1–2 click `Start Live / End`, `Delay` presets/custom, `Switch Venue` across Desktop/Tablet/Mobile, cut silent `+15m` & queue diagnostics bar, Chained Event Send `Events → Groups/Sub-Tags → Template → Send + Live Response Overview`, Quick Walk-In / +1 drawer); `WeddingBroadcastView.tsx` (`Sub-Tag` filter & multi-recipient count preview). | Planner `Live Control` & Top-Bar Broadcast ↔ Guest (1 consolidated WA update + live bell) ↔ Host ↔ Caterer Link. | Runs in 100% file-disjoint parallel with Dev B's `feat/slice-4-3-guest-crew`. |
| | **Slice 4.3** *(Dev B Part 1 — Parallel Branch `feat/slice-4-3-guest-crew`)* | **Guest Family Head Self-Service, Multi-Ticket Upload UI & Host Sync** | **Zero backend edits** (consumes Slice 4.1.5 `guestPortalRoutes.ts` + `Wedding.ts` `allowPlusOneRequests` shipped by Dev A). | `GuestMyInfoSheet.tsx` (Family Head `+ Add / Edit / Remove Family Members` with/without phone: `Sahparivar` open, hard-capped families show `"Seat limit reached"` with optional `Request +1` strictly when `allowPlusOneRequests` is enabled; Multi-Ticket Uploader supporting 1 shared family PDF, separate per-member PDFs & multi-leg tickets with member checkboxes; NRI venue-timezone fix; plain `"Guest ID Proof"` copy); `HostCelebrationView.tsx` (Sub-Tags, full member breakdown & ticket readiness). | Guest Family Head ↔ Planner `Households & CSV` / `Pickups` ↔ Host `Guests` & `Stays & Travel`. | Consumes locked Slice 4.1.5 APIs; zero overlap with Dev A files. |
| **Phase 5: Ground Crew PWA & Cutover** | **Slice 5.1** *(Dev B Part 2 — Same Branch `feat/slice-4-3-guest-crew`)* | **72h Ground Crew PWA Standalone Field App (Isolated from Phase 2–4)** | `CrewPass.ts` (`availabilityStatus: 'free' \| 'busy' \| 'break'`, 7d post-expiry TTL), `crewOfflineRoutes.ts` (Unified-OTP `wed_sid_*` cookie bridge, `PATCH /:passToken/availability`, Crew timetable/arrivals/team-roster, Gate QR verify, watermarked ticket/ID view), `pickupClusterService.ts` (enforce `pass.role` & assigned scope in `syncOfflineCrewActions`); standalone `testPhase5CrewPwa.ts` (**Suite 19v**). | `CrewOfflineDeskView.tsx`, `crewOfflineVault.ts`, `app/weds/[slug]/crew/page.tsx` (fix hardcoded `/weds/` path, offline IndexedDB `passToken` key & React 18 batching race; 4 role-aware high-contrast tabs `Tasks \| Arrivals \| Schedule \| Team`; live `Free / Busy` header switch + 1-tap Call/Help; Gate QR camera scanner; Crew SSE + 30s poll; clear conflict banner; zero WhatsApp blast or full guest-list access). | Ground Crew PWA ↔ Planner `Rooms & Keys` / `Pickups & Vehicles` ↔ Guest/Host Gate QR & Driver cards. | Runs cleanly on Dev B's branch without touching Dev A's files. |
| | **Slice 5.2** *(Joint Final Cutover)* | **Entry 026 Production Cutover & Final Zero-Regression Sign-Off** | Prod cookie `.tharo.tech` / custom domain verification, R2 bucket CORS, Meta live WABA & fail-closed OTP test, retention cron verification, full `stressTestWeddingBackend.ts` + `testSlice42LiveControl.ts` + `testPhase5CrewPwa.ts`. | Live verification across `weds.tharo.tech`, `weds.localhost:3000`, `localhost:3000`, Mobile/Tablet/Desktop E2E across all 4 roles, and full Salon OS `git diff` zero-regression audit. | End-to-end live 4-role dry run (New Wedding → Setup → Households-First/Contacts → Chat/Broadcast → RSVP/Tickets → Rooms → Pickups → Live Control → Crew → Moments → Archive). | Confirm production env secrets & target launch date. |

---

## SECTION 2.5 — Two-Developer Zero-Conflict File-Ownership Matrix & Sync Protocol

> **Git Choreography:**
> 1. **Checkpoint 1 (Dev A — Slice 4.1.5):** Dev A finishes Slice 4.1.5 locally on `develop` (NO auto-push; waits for explicit push approval) and writes `wedding  project/DEV_B_HANDOFF_BRIEF.md`.
> 2. **Parallel Kickoff:** After Checkpoint 1 is pushed to `origin/develop`, Dev B pulls `origin/develop` ONCE and branches `feat/slice-4-3-guest-crew`, while Dev A branches `feat/slice-4-2-live-control`.
> 3. **Staggered Merge #1 (Dev A):** Dev A finishes Slice 4.2, merges `feat/slice-4-2-live-control` → `develop`, updates plan/changelog, and pushes (when cleared).
> 4. **Staggered Merge #2 (Dev B):** Dev B merges `origin/develop` into `feat/slice-4-3-guest-crew` (**0 code conflicts**; expect only a minor doc-only merge note if both touched docs), verifies Suites, merges → `develop`, and pushes (when cleared).

| File / Directory | Slice 4.1.5 (Dev A) | Slice 4.2 — Dev A (`feat/slice-4-2-live-control`) | Slices 4.3 & 5.1 — Dev B (`feat/slice-4-3-guest-crew`) |
|---|---|---|---|
| `Wedding.ts`, `Household.ts`, `householdImportExportService.ts`, `messagingOrchestrator.ts` | **OWNER** | Read-only | Read-only |
| `plannerRoutes.ts`, `guestPortalRoutes.ts` | **OWNER** | Read-only | Read-only |
| `WeddingChatsView.tsx`, `WeddingFamilyDrawer.tsx` | **OWNER** | Read-only | Read-only |
| `PlannerHouseholdsTab.tsx`, `WeddingContactsView.tsx` | **OWNER** | Read-only | Read-only |
| `ceremonyStateService.ts`, `liveControlRoutes.ts` *(NEW)*, `routes/index.ts` | — | **OWNER** | Read-only |
| `WeddingLiveControlView.tsx`, `WeddingBroadcastView.tsx` | — | **OWNER** | Read-only |
| `testSlice42LiveControl.ts` *(NEW)* | — | **OWNER** | — |
| `GuestMyInfoSheet.tsx`, `HostCelebrationView.tsx` | — | Read-only | **OWNER** |
| `CrewPass.ts`, `crewOfflineRoutes.ts`, `pickupClusterService.ts` | — | Read-only | **OWNER** |
| `CrewOfflineDeskView.tsx`, `crewOfflineVault.ts`, `app/weds/[slug]/crew/page.tsx` | — | Read-only | **OWNER** |
| `testPhase5CrewPwa.ts` *(NEW)* | — | — | **OWNER** |
| `WEDDING_OS_MASTER_PLAN_V2.md`, `WEDDING_CHANGELOG.md` *(Two-Doc Merge Note)* | **OWNER** | Updated on **Merge #1** *(expect minor doc-only merge note)* | Updated on **Merge #2** *(expect minor doc-only merge note)* |
| **Salon OS, `Salon*` primitives, `globals.css`, Core Chats** | **FORBIDDEN** | **FORBIDDEN** | **FORBIDDEN** |

### Locked Slice 4.1.5 Engineering Guards
- **Hard-Capped Families & `Request +1`:** On hard-capped families (`Individual (1)`, `Couple (2)`, `Named Only (N)`), once `members.length >= invitedSeatCap`, block direct member adding and show `"Seat limit reached"`; show optional `Request +1` **strictly** when `Wedding.rsvpConfig.allowPlusOneRequests` is `true` (default `true`; configurable in Wedding Setup). `Sahparivar` remains open for adding family members freely.
- **Safe `Households → Contacts` Sync (`syncHouseholdRecipientsToContacts`):** Skip any member with blank `phoneE164`, and **never overwrite** an existing `WeddingContact.familyTag` belonging to a different wedding.
- **Explicit Billable WhatsApp Count:** Next to **`Notify all members with phone (max 8)`**, always render the exact billable WhatsApp recipient count (e.g., `2 phones` / `5 phones`).
- **Plain Copy Hygiene:** Always use **`"Guest ID Proof"`** in UI labels and documentation copy (no DPDP jargon).
- **Push Guardrail:** Default remains **commit locally on `develop`, NO `git push` until explicitly cleared** for all future slices.

---

## SECTION 3 — Global Decisions to Lock Right Now Before Slice 1.1

1. **Search Bar Position Across All Wedding Operations:**
   - **A (Recommended):** **Right side** (`[Filters] [View Pills] ... [Flexible Search] [Pagination] [...] [+ Primary CTA]`) — matches macOS 26 Tahoe / Salon OS visual rhythm once we fix the `shrink-0` squish bug.
   - **B:** **Left side** (`[Filters] [Search] ... [View Pills] [Pagination] [...] [+ Primary CTA]`).
2. **`Auto` & `Pin` Buttons in Live Control:**
   - **A (Recommended):** **Cut completely** — use explicit 1–2 click `Start Live / End`, `Delay`, and `Switch Venue` (with automatic chronological "Up Next" fallback when nothing is live).
   - **B:** Keep `Auto` solely as a `"Reset Schedule"` prompt.
3. **`Studio Composer` & Duplicate Navigation:**
   - **A (Recommended):** Delete Sidebar `Wedding Broadcasts` & `Reply Triage`, keep Top-Bar **`Broadcast`** with clean internal tabs **`Campaigns | New Broadcast`** (drop `"Studio Composer"` name), and fold reply triage actions into the isolated Salon-style **Chats** `WeddingFamilyDrawer`.
   - **B:** Keep `Reply Triage` as a filter tab inside `Broadcast`.
4. **Dining Table QR Photo Upload Flow:**
   - **A (Recommended):** **Zero-OTP Instant Upload** (Guest scans QR → types Name → uploads compressed photos/videos into Host/Planner moderation queue with device rate cap + 1-click pause switch).
   - **B:** Require Phone OTP first and auto-redirect straight into `/moments`.
5. **Host Live Controls Default Policy:**
   - **A (Recommended):** Planner-configurable per wedding — **Default:** Hosts have Full Control over Theme Approval, RSVP Nudges, VIP/Room Requests, `+1` Approvals & Photo Moderation, and **Read-Only** for Live Delays/WhatsApp Blasts unless Planner toggles it ON.
   - **B:** Hosts can fire Live Delays & WhatsApp Blasts directly by default.
6. **Master `Contacts` Scope:**
   - **A (Recommended):** **Agency-Wide Phonebook** (reusable across weddings + filterable by Source File & Wedding, with 1-click promote into any wedding's `Households`).
   - **B:** Strictly per-wedding Contacts list.
7. **On-Ground "Outer Layer" Entry Point:**
   - **A (Recommended):** Primary fast mode on **Mobile & Tablet** (with 1-tap switch to full sidebar menu) + dedicated **`On-Ground Hub`** quick button on **Desktop**.
   - **B:** Mobile/Tablet only.

---

## SECTION 4 — Solo Sequential Execution Completion Record (Entry 026 — 2026-12-19)

> **Status:** Complete locally on `develop` (`git push` **NOT run** — locked pending user approval). This solo sequential execution superseded the earlier Two-Developer branch plan above. All 7 global decisions in Section 3 were locked to **Option A**.

| Slice | Commit | Key Scope | Automated Verification |
|---|---|---|---|
| **Slice 4.1.5** | `6bc0c1a` | Households-First hub, multi-recipient WA (`max 8`, exact billable count), `allowPlusOneRequests`, safe contact sync, multi-ticket PDF & member APIs, chat polish | `kernel-os` + `web` build + Suites `1–17.5v` PASS |
| **Slice 4.2** | `f0cea21` | Live Event Control (removed `Auto`/`Pin`, chronological `Up Next`), On-Ground Outer Layer, 4-step Chained Send (1 msg/phone), Walk-In/+1, read-only zero-PII Caterer Link, Broadcast `Sub-Tag` filter, fail-closed RBAC | `kernel-os` + `web` build + Suites `1–18v` PASS |
| **Slice 4.3** | `99e8f21` | Guest Family Head self-service, venue-timezone + `departureTime` fix, multi-ticket PDF uploader, staggered pickups, Hindi `t(...)` + `44px+` targets, Host Lounge sync & paginated moderation | `kernel-os` + `web` build + Suites `1–18v` PASS |
| **Slice 5.1** | `a670dd5` | 72h Ground Crew PWA offline-first desk (`Tasks \| Arrivals \| Schedule \| Team`), Unified-OTP cookie bridge, strict role/batch/room/hotel sync scoping, `passToken` IndexedDB, PDF canvas preview, `:crew` SSE, Gate QR, 7d post-expiry TTL | `kernel-os` + `web` build + Suites `1–19v` PASS |
| **Slice 5.1.5** | `2ae4bcf` | `.agents/rules/` polish sweep, visible `"DPDP"`/`"Reveal Lock"` jargon scrub, `server.ts:4116` lock seconds fix (`55_000 → 55`), retention lock `6h`, `entitlementService` `<` cap fix, 0-wedding `admin` empty state | `kernel-os` + `web` build + Suites `1–19v` PASS + 0 visible jargon hits |
| **Slice 5.2 (Entry 026)** | Docs commit | Production cutover record, `WEDDING_CHANGELOG.md`, `DEPLOYMENT_CHANGELOG.md`, and Salon OS isolation audit (`52` files changed; **`0` Salon OS / `Salon*` / `globals.css` / `components/chats/**` edits**; only `kernel-os/src/server.ts:4116` outside Wedding dirs) | Ready for manual pre-push browser/infra verification |

**Manual Pre-Push / Cutover Items (Not Executed Automatedly):** Interactive 4-viewport visual QA (`360–1920px`) & 11-step live browser E2E dry run across `weds.tharo.tech` / `weds.localhost:3000`, live `.tharo.tech` cookie domain check, R2 bucket CORS/orphan sweep, and Meta WABA live credentials + fail-closed OTP check.
