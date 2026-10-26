# Deployment Changelog: Tharo Core & Kernel OS

All changes, architectural updates, and feature additions across the Tharo Core platform must be systematically documented in this changelog prior to any git push or deployment.

---

## Format & Contribution Policy

Every entry in this changelog adheres to the **Who / What / Why / Decision** standard:
* **Feature / Modification**: Clear, concise description of the capability or fix.
* **Contributor / Author**: Who implemented or designed the change.
* **Why Added / Business Necessity**: The customer, operational, or business problem being solved.
* **Decision Rationale & Architecture**: Why this specific technical approach, stack, or pattern was chosen over alternatives.

---

## Release: v3.0.0-rc1 (Current Development Branch)
**Date**: October 2026  
**Primary Focus**: Enterprise Webhook Stability, WhatsApp Web UI Parity, Pipo AI Silent Copilot Specification, Vertical Adapters Decoupling, and Commercial Pricing Models.

---

### 1. Pipo AI Voice-to-Action Silent Copilot Architecture
* **Contributor**: Antigravity AI & Himank Lalani (Tharo Core Team)
* **What was added**: Complete architectural specification and contract for Pipo AI (`kernel-os/MASTER_SYSTEM_PROMPT.md`), an embedded silent voice copilot that records in-app voice notes from staff, transcribes them via Groq Whisper (`whisper-large-v3`, <200ms), parses intent into structured JSON with GPT-4o-mini, and executes database mutations (lead updates, appointment holds, staged WhatsApp messages) without typing.
* **Why it was added**: Competitors (Sell.Do, Cleomitra, TeleCRM, WATI, Doubletick) are "typing CRMs" requiring staff to manually click 12 dropdowns and fill forms after every call. In busy dental clinics, salons, and real estate offices, staff abandon typing CRMs within 30 days. Pipo AI delivers a zero-typing workflow.
* **Decision Rationale**: 
  * **Silent Copilot vs. Voice Agent**: Staff is actively looking at the screen; synthesizing audio responses (TTS) wastes 1.2–2.0 seconds and is disruptive in shared office environments. Pipo silently stages actions directly in the UI.
  * **Telephony Separation**: Separated Pipo AI completely from external customer-facing phone dialing. Telephony is isolated into a pass-through cost VoIP connector (Exotel / Twilio / Retell), preventing unpredictable telephony bill runaways while maintaining software margins >85%.

---

### 2. Message Feed Date Separators & WhatsApp Web Timeline
* **Contributor**: Antigravity AI & Himank Lalani
* **What was added**: Client-side date boundary detection that injects rounded pill dividers ("Today", "Yesterday", or localized date strings like "18 October 2026") between messages sent on different days in `web/src/components/chats/ChatsView.tsx`.
* **Why it was added**: Continuous unpartitioned message feeds created severe cognitive fatigue for staff trying to ascertain whether a customer was replying to an inquiry from today or from three weeks ago.
* **Decision Rationale**: Handled via client-side grouping using sorted message timestamps rather than mutating database records or creating synthetic server-side event documents. This eliminates database migration overhead and keeps network payloads minimal.

---

### 3. Real-Time Last Message Preview & Outgoing Status in Lead Inbox
* **Contributor**: Antigravity AI & Himank Lalani
* **What was added**: Enhanced the customer list item in `ChatsView.tsx` to display an instant preview snippet of the most recent message, truncated with ellipsis, accompanied by double blue ticks for delivered/read messages and real-time relative timestamps.
* **Why it was added**: Agents previously had to click into each conversation thread individually to see the latest context or whether the customer had replied, slowing down triage velocity.
* **Decision Rationale**: Extracted last message directly from the cached conversation object and customer record. Avoided secondary API round-trips by embedding `lastMessage` in customer list summaries.

---

### 4. 300ms Debounced Lead Search & Filter Engine
* **Contributor**: Antigravity AI & Himank Lalani
* **What was added**: Debounced filter logic in the chat navigation bar that buffers keystrokes for 300ms before filtering the active customer list by name, normalized E.164 phone number, or tagged vertical stage.
* **Why it was added**: Keystroke-by-keystroke re-renders caused visible frame stutter on large lead lists (500+ contacts) and generated unnecessary DOM recalculations.
* **Decision Rationale**: Implemented via native React `useEffect` and timer cleanup hooks without external dependencies like `lodash.debounce`. This keeps the Next.js bundle footprint ultra-lean while delivering buttery 60fps search responsiveness.

---

### 5. 1024-Character Limit Guard with Interactive Visual Progress Bar
* **Contributor**: Antigravity AI & Himank Lalani
* **What was added**: Added character tracking (`{length} / 1024`) to the message compose bar in `ChatsView.tsx`. The counter turns warning amber at 900 characters and red with input clamping at 1024 characters.
* **Why it was added**: The Meta WhatsApp Business Cloud API strictly rejects free-form text messages exceeding 1024 characters with an HTTP 400 error. Previously, agents pasting lengthy legal disclaimers or property descriptions suffered failed dispatches.
* **Decision Rationale**: Enforcing limits proactively on the client prevents failed backend webhook rounds, eliminates user confusion, and prevents wasted server retries.

---

### 6. Non-Blocking Toast Notification System Migration
* **Contributor**: Antigravity AI & Himank Lalani
* **What was added**: Replaced intrusive browser native `window.alert()` and `confirm()` dialogs with customized, non-blocking toast notifications in `ChatsView.tsx`, `CustomerDrawer.tsx`, and `SegmentsView.tsx`.
* **Why it was added**: Native browser alerts block the main JavaScript thread, break keyboard shortcut accessibility, and violate Apple Human Interface Guidelines and modern SaaS standards.
* **Decision Rationale**: Standardized on lightweight, non-blocking notifications styled with subtle borders, muted dark/light contrast, and automatic 4-second dismissals, allowing continuous agent workflow without modal interruption.

---

### 7. Horizontal Auto-Scrollable Segment Filter Pills
* **Contributor**: Antigravity AI & Himank Lalani
* **What was added**: Re-architected lead segment filter tabs (All, Unread, SLA Breached, Warm Leads, Follow-up Required) with horizontal flex scrolling (`overflow-x-auto`, `scrollbar-none`, and `flex-shrink-0`).
* **Why it was added**: As custom tags and vertical segments expanded, multi-line pill wrapping pushed the search bar and lead list below the viewport fold on 13" laptops and tablets.
* **Decision Rationale**: Enforced single-row horizontal scrolling with touch gestures and mousewheel support, preserving the rigid 3-column geometry of the WhatsApp Web layout.

---

### 8. Self-Healing Resilient API Client & Tenant Auto-Bootstrap
* **Contributor**: Antigravity AI & Himank Lalani
* **What was added**: Resilient fetch wrapper in `web/src/lib/api.ts` with automatic `x-tenant-id` header injection, backend health probe, and fallback auto-provisioning for `tenant_seed_dev`.
* **Why it was added**: In local development and staging environments, team members often launched the frontend before starting the database or running seed scripts, resulting in persistent 404/401 network error banners.
* **Decision Rationale**: Designed self-healing retry logic that detects uninitialized tenant states and seeds a default organization profile transparently, drastically improving developer experience (DX) and automated test stability.

---

### 9. Internal Notes Schema Alignment Between Frontend and Backend
* **Contributor**: Antigravity AI & Himank Lalani
* **What was added**: Synchronized the payload schema between `web/src/components/chats/CustomerDrawer.tsx` (`{ note: string }`) and `kernel-os/src/core/messaging/customerRouter.ts`.
* **Why it was added**: Internal team notes added to lead drawers were failing to persist due to a field mismatch (`note` vs `content`), returning 400 Bad Request errors.
* **Decision Rationale**: Updated both TypeScript contracts in `web/src/types/index.ts` and Express route validation in `customerRouter.ts` with backward-compatible normalization.

---

### 10. Smart 24-Hour Service Window Interceptor & Ledger Ledger
* **Contributor**: Antigravity AI & Himank Lalani
* **What was added**: Message dispatch interceptor in `kernel-os/src/core/` checking customer inbound timestamp before dispatching paid templates; if within the 24-hour service window, message is converted to free text.
* **Why it was added**: Meta charges ₹0.85+ per marketing/utility template. If an agent replies with a template while the 24-hour window is already open, the client is unnecessarily billed.
* **Decision Rationale**: Pre-dispatch check saves businesses thousands of rupees monthly. All paid template dispatches write an immutable ledger entry in `WalletTransaction` with balance before and after.

---

### 11. Modular Industry Adapters Architecture
* **Contributor**: Antigravity AI & Himank Lalani
* **What was added**: Decoupled vertical logic into `src/adapters/` (Dental Clinic, Salon & Spa, Real Estate Brokerage) implementing the domain contract `IVerticalAdapter.ts`.
* **Why it was added**: Hardcoding vertical terms ("patient", "chair", "property", "haircut") into the core engine creates unmaintainable monolithic code.
* **Decision Rationale**: Domain-agnostic kernel primitives (`Tenant`, `Customer`, `Message`, `Session`) + pluggable adapters enable rapid onboarding of new industries in under 48 hours without risking core engine stability.

---

### 12. Commercial Packaging Strategy & Subscription Engine
* **Contributor**: Antigravity AI & Himank Lalani
* **What was added**: Established 4-tier pricing model (Starter ₹2,499, Pro ₹4,999, Business ₹9,999, Enterprise ₹19,999+) across Quarterly (full price), Semi-Annual (10% discount), and Annual (20% discount) billing cycles. Integrated UPI Autopay / e-NACH for India (via Cashfree) and Skydo / Infinity App for international clients.
* **Why it was added**: Monthly invoicing in India exhibits 40%+ drop-off, manual collection overhead, and high churn.
* **Decision Rationale**: Strict minimum quarterly commitments guarantee healthy cash flows, fund initial customer onboarding costs, and produce 85%+ gross profit margins on software.

### 13. Telephony & Calling Connector (`src/connectors/telephony/`)
* **Contributor**: Antigravity AI & Himank Lalani (Tharo Core Team)
* **What was added**: Complete enterprise voice calling connector supporting both Twilio PSTN calling (India ₹1.80/min, UK ₹2.80/min, Singapore ₹5.50/min, UAE ₹35/min) and Meta WhatsApp Cloud API Calling (100% free inbound calls). Features in-browser WebRTC token generation, atomic wallet balance validation and ledger debit (`WalletTransaction`), automated call recording capture, Groq Whisper transcription (<200ms), and GPT-4o-mini structured summary and sentiment analysis directly appended to customer message histories.
* **Why it was added**: Enables click-to-call directly from CRM chat views without manual phone dialing while providing zero-typing post-call notes and keeping platform software margins protected via a pre-paid wallet model.
* **Decision Rationale**: Designed as a shared horizontal connector rather than an adapter so any vertical (Dental, Salon, Real Estate) can use voice calling. Placed WebRTC media recording handling downstream with automatic wallet safety guards (blocks calls when balance < ₹10).

---

### 14. Meta Ads Automation Connector (`src/connectors/meta-ads/`)
* **Contributor**: Antigravity AI & Himank Lalani (Tharo Core Team)
* **What was added**: Complete Meta Marketing API automation integrating both up-funnel Speed-to-Lead ingestion (`leadAdsIngestor.ts`) and down-funnel Conversions API (`capiConnector.ts`). Webhook listener catches Facebook & Instagram Lead Ads in real time, fetches form responses from Meta Graph API, creates the Customer record, dispatches a personalized WhatsApp greeting in <5 seconds, and automatically syncs hashed conversion events back to Meta CAPI.
* **Why it was added**: Response speed within 5 minutes of ad form submission increases lead conversion by up to 391%. Closing the attribution loop via CAPI trains Meta's ad algorithm on actual booked clients, reducing cost-per-lead (CPL) by 25–40%.
* **Decision Rationale**: Implemented as a horizontal connector using SHA-256 phone/email hashing and Meta Graph API v22.0, completely isolated from industry-specific schemas.

---

### 15. Soft Minimalist Bento Grid & Studio UI Across All Modules
* **Contributor**: Antigravity AI & Himank Lalani (Tharo Core Team)
* **What was added**: Complete visual redesign of all primary CRM modules (`TemplatesView.tsx`, `BroadcastView.tsx`, `SegmentsView.tsx`, `CalendarView.tsx`, `SimulatorView.tsx`, `AutomationView.tsx`) adopting the Soft Minimalist Bento Grid / Studio UI aesthetics pioneered on `ConnectorsView.tsx`. Features squircle modular compartments (`rounded-3xl border-slate-200/70 shadow-bento`), pure white card surfaces (`#ffffff` / dark `#0f172a`), ambient diffusion glow, monochrome pill segmented controllers (`bg-[#111b21]` / `bg-white`), tactile status capsules, and high-fidelity smartphone simulator preview. WhatsApp (`ChatsView.tsx`) remained preserved as-is.
* **Why it was added**: Legacy views suffered from visual fragmentation, harsh borders, repetitive header text, and drab MVP aesthetics. Providing a cohesive, premium Studio UI across all modules dramatically enhances customer trust, visual delight, and platform ergonomics.
* **Decision Rationale**: Kept core logic, data fetching hooks, and state management identical while replacing ad-hoc inline styles with cohesive design tokens. Decoupled navigation state and preserved WhatsApp Web standard chat styling to avoid disturbing active agent conversational workflows.

---

### 16. Floating Nav Rail Tooltip Architecture & Morphing Flex-Flow Sidebar
* **Contributor**: Antigravity AI & Himank Lalani (Tharo Core Team)
* **What was added**: Upgraded `FloatingNavRail.tsx` to an in-flow flex drawer (`w-[72px]` collapsed to `w-[320px]` expanded). Fixed tooltip clipping by switching to `overflow-visible` when collapsed, enabling unclipped floating dark squircle tooltips (`bg-[#111b21] dark:bg-slate-800 text-white rounded-2xl shadow-2xl`) that slide out on hover with item labels, live status badges (`Live`, `₹71450`, `Active`), and descriptive sublabels. Added subtle squircle micro-scaling (`scale-105`) and background tint on hover.
* **Why it was added**: Collapsed rail icons previously lacked labels, forcing users to guess icon purposes or expand the sidebar. Parent containers with `overflow-hidden` previously clipped floating tooltips.
* **Decision Rationale**: Retained standard document flex flow (`display: flex`) so expanding the rail naturally pushes adjacent viewport panes without absolute overlay obstruction. Using `overflow-visible` exclusively in the collapsed state permits floating tooltips while preserving `overflow-y-auto` when the accordion is expanded.

---

### 17. Left-Anchored Header Navigation & Global ⌘K Command Search Integration
* **Contributor**: Antigravity AI & Himank Lalani (Tharo Core Team)
* **What was added**: Refactored `Header.tsx` layout to anchor the main pill segmented navigation (`Chats`, `Automate`, `Segments`, `Templates`, `Calendar`, `Broadcast`, `Connectors`) directly to the left, eliminating dead space and preventing collision or overlap with right-hand utility capsules (`Search`, `Balance`, `Load Demo`, avatar). Integrated `CommandSearchModal.tsx` accessible via global `⌘K` / `Ctrl+K` keyboard shortcut for fast navigation, lead search, and tenant controls.
* **Why it was added**: Center-anchored flex layouts with rigid margins caused navigation pills to overflow and stamp directly on top of wallet balance indicators on 13" and 14" laptop screens.
* **Decision Rationale**: Moving navigation tabs into a left-aligned flex container with `justify-between` guarantees maximum horizontal separation between navigation tabs and utility capsules. The `⌘K` command palette provides high-velocity keyboard-driven navigation without cluttering the persistent header.

---

### 18. Bot Studio Dynamic Port Anchoring & Organic Connection Curve Architecture
* **Contributor**: Antigravity AI & Himank Lalani (Tharo Core Team)
* **What was added**: 
  * Replaced static height assumptions in `AutomationView.tsx` with dynamic DOM element measurement via `nodeRefs.current[node.id].offsetHeight` and type-aware height fallbacks (`trigger_ctwa: 236px`, `payment_razorpay: 176px`, `condition: 132px`, `time_delay: 112px`).
  * SVG bezier curves now originate and terminate with 100% pixel precision directly at the center coordinates of card port handles (`(sourceNode.x + sourceDim.width, sourceNode.y + sourcePortY)` to `(targetNode.x, targetNode.y + targetPortY)`).
  * Removed unintended red midpoint edge badges and refined conditional branch routing so `TRUE` and `FALSE` branches anchor cleanly to their respective port handles.
* **Why it was added**: In multi-input cards like "On Lead from CTWA", hardcoded card heights caused connection curves to emerge ~50px above the port circle into thin air. Additionally, seed edge labels were inadvertently rendered as truncated red pills on top of connection lines.
* **Decision Rationale**: Real-time DOM element observation ensures connections adapt dynamically if card contents or form fields change size, while clean SVG paths preserve standard node-canvas aesthetics without visual clutter or clipping.

---

## Pre-Deployment Verification Protocol
Before any deployment or merge into `develop` or `main`, the engineering team must run:
1. `npm run build` in both `kernel-os/` and `web/` to confirm zero TypeScript compilation errors.
2. Verify all secrets are isolated to `.env` and zero API tokens are staged.
3. Append a new entry to this document if any architectural, schema, or API changes were introduced.

