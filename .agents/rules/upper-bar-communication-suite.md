---
trigger: model_decision
description: Upper Bar Communication Suite & Realtime SSE Bus—useTenantRealtimeEvents, WhatsApp Chats (BSUID/username support, 40px coarse track, 24h gate, CoEx mute, 12 companion modals), Broadcast Studio (preset forwarding, optedOutCount, CoEx 15 MPS), Templates Studio (4:: media handles), Automation Studio (71 nodes, MobileVerticalFlowCanvas), Connectors (15 hubs), Contacts & Suggestions.
---

# Upper Bar Communication Suite

> **Section:** Shared Platform Modules
> **Platforms / Scope:** Universal Tharo OS Core (`components/chats/*`, `broadcast/*`, `templates/*`, `automation/*`, `connectors/*`, `contacts/*`, `suggestions/*`, `hooks/useTenantRealtimeEvents.ts`)

Architectural, responsive, and wiring specification for every module hosted in the Upper Platform Bar alongside the SSE realtime bus.

---

## 1. Real-Time SSE Event Bus (`useTenantRealtimeEvents.ts`)

- **Transport & Auth:** Streams `GET /api/events/stream?tenantId=...` over `fetch` with `Authorization: Bearer <token>` (refreshes expired token via `getAuthToken(true)` on 401; never puts JWT in URL query params; uses 60s opaque tickets where EventSource is needed). Reconnects with `2000ms * 1.6` backoff capped at `20000ms`.
- **Dispatched DOM Events:**
  1. `tharo:realtime` (`CustomEvent<{ eventName, data, timestamp }>`) for all events except `connected`.
  2. `tharo:metadata_updated` (`Event`) on `15` lifecycle events (`call:completed`, `clients:updated`, `campaign:progress`, `template:status_updated`, `template:category_updated`, `workflow:run_updated`, `channel:quality_updated`, `channel:health_updated`, `channel:coex_health_warning`, `channel:circuit_breaker_tripped`, `channel:circuit_breaker_reset`, `appointment:created`, `appointment:updated`, `customer:sla_breached`, `flow:submitted`).

> **Current Code Note:** Live `TemplatesView.tsx:851` and `WorkflowRunLogsDrawer.tsx:100` listen on `'tharo:realtime_event'` reading `detail?.event` (mismatching `'tharo:realtime'` / `detail.eventName`), and backend `WORKSPACE_SYSTEM_SSE_EVENTS` omits `workflow:run_updated`. Always bind new listeners strictly to `'tharo:realtime'` and `detail?.eventName`.

---

## 2. WhatsApp Chats (`ChatsView.tsx`, `CustomerDrawer.tsx`, `12` Companion Modals)

- **4-Column Adaptive Layout (`ChatsView.module.css`):**
  - Conversation List (`w-full md:w-[296px] xl:w-[348px]`, `.sidebarGlassLight/Dark` `blur(32px)`, hides `< 768px` when thread open).
  - Center Thread Canvas (`h-[56px]` floating glass header avoiding `< 400px` multi-badge crowding, chat wallpaper `#efeae2` / `#101114`, `.floatingComposer` `blur(30px) rounded-[22px]`).
  - Right Context Drawer (`w-full sm:w-[320px]`): `CustomerDrawer` or Group Info (`docked` `lg+` `>= 1024px`, overlay sheet `< 1024px` to avoid < 152px thread squeeze).
- **Queue Tracks & Coarse Touch Height (`ChatsView.tsx:5039`):** Supports vertical queue sets (e.g., 4 compact queues `All|Unread|Reply|Resolved` vs 8 full queues), applying **`[@media(pointer:coarse)]:!h-[40px]`** on touch segmented tracks housing `34px` buttons. Enforces `chatVisibilityMode` consistently across initial loads and SSE frames.
- **BSUID & WhatsApp Username Identity Fallback (Commit `5085bc7`):** Phone may be absent (`bsuid`/`parentBsuid`/`whatsappUsername`). Always resolve display identity cleanly as **`name || phone || (whatsappUsername ? '@' + whatsappUsername : bsuid)`**.
- **Thread Interactions & Incremental SSE:**
  - Incremental SSE reactions/edits/deletes (zero multi-request reload storms, zero scroll hijack while reading history), Swipe-to-Reply (`56px`), `420ms` long-press reactions, touch-accessible message action menus (no hover-only lockouts), `typing:inbound` (`6s` TTL), `presence:viewing` (`9s`), signed R2 media URL resolution, and `rawPayload` hydration for interactive cards.
  - **24h Window Gate:** Disables free-form outbound sends when 24h window closes (keeping Private Notes & IG DMs active) with 1-click `Dispatch Template` / `Private Note` triggers.
  - **Safety & Companions:** Links sanitized via `sanitizeHref`, non-export CRM endpoints on `CustomerDrawer` (preventing 403s for stylists/staff), CoEx 45m mute notice, PII unmask reason log (`w=296`), and `12` companion modals (`InteractiveComposerModal` querying live pending invoices for deposit links with inline empty-state notice—never dead `/book?deposit=1` fallbacks—plus `Flows`, `Snippets`, `QuickButtons`, `CreateGroup`, `CallCustomer`, `Forward`, `Pdf`, `EditProfile`, `ConfirmAction`, `EmojiPicker`, `ThreadPreview`).

---

## 3. Broadcast, Templates, Automate, Connectors, Contacts & Suggestions

- **Broadcast Studio (`BroadcastView.tsx` + `SmartSegmentBuilder.tsx`):**
  - `Pipeline | Studio` + Maker-Checker Admin Approval (`campaignRequireApproval`), `6s` active-campaign poll, Left `252px` filter drawer, `size="wide"` inspector (`Overview`, `Recipients` 25/pg, `Config`).
  - `applyDomainPreset` preserves `activePreset` inside both `preview-audience` (`250ms` debounce) and `POST /api/campaigns`, clearing when filters change manually.
  - Displays pre-launch `optedOutCount` excluded preview, `15/40/80/120 MPS` pacing (CoEx hard-capped `<= 15 MPS`), truthful pacing guidance copy (never false "2% auto-pause"), quiet hours, frequency cap, vertical segment metrics (`LTV`, `visits`, `tier`, `lastVisit`), and mobile `overflow-y-auto` + `pb-[env(safe-area-inset-bottom)]` campaign cards.
- **Templates Studio (`TemplatesView.tsx`, `CreateTemplateModal.tsx`, `DispatchTemplateModal.tsx`):**
  - `Table | Grid | Atlas`, 7 filters, opaque sticky `<thead>`, single-column `< 640px`, 4-tab `wide` inspector, Meta `4::` media handle preservation on dispatch, `<RoleGuard>` WABA Clone drawer, AI category analyzer, Carousel/LTO/OTP builders, and vertical-matched starter templates (zero cross-vertical fallbacks).
- **Automation Studio (`automation/*`, `10` files):**
  - `71` `PALETTE_NODES` (`29` triggers, `11` messaging, `11` logic, `20` CRM), vertical-filtered `STARTER_TEMPLATES` (active vertical first), `19` static lint validators (incl. SSRF URL checks).
  - Desktop Canvas: `NODE_WIDTH = 264`, `20px` grid snap, `0.35..1.65` zoom, `152×96px` minimap, zero nested node `backdrop-filter`.
  - Mobile `< 1024px` (`MobileVerticalFlowCanvas`): `max-w-[360px]`, renders conditional/timeout/button branches cleanly, auto-collapses left node palette (`w-[264px]`) on `768px`. `NodeInspectorPanel` exposes real server `hookSecret`.
- **Connectors Hub (`ConnectorsView.tsx`):** `15` connectors (`11` live-implemented, `4` honestly badged `"Coming Soon"`), `Promise.allSettled` hydration, verified test-connection feedback, vertical-neutral labels.
- **Contacts (`ContactsView.tsx`, `ContactsModals.tsx`):** Deduplicated mount fetches, `11` Left filter facets, `7` `standard` inspectors, `text-base` (`16px`) mobile inputs, Atlas page-jump fix, isolated per-selection `bulkTagInput`, persisted filter stages across pages.
- **Suggestions (`SuggestionsView.tsx`, `useSuggestionsEngine.ts`):** `useMemo`-stabilized engine return, count-independent dismissal/snooze IDs, `userId`-keyed telemetry cache, and vertical-aligned subtab targets.

---

## Related Guidelines

- [pipo-ai-drawer-and-system.md](./pipo-ai-drawer-and-system.md)
- [telemetry-and-analytics.md](./telemetry-and-analytics.md)
- [integrations-webhooks-and-ai-backend.md](./integrations-webhooks-and-ai-backend.md)
- [security-auth-and-rbac.md](./security-auth-and-rbac.md)
- [segmented-controls.md](./segmented-controls.md)
