---
trigger: model_decision
description: Pipo AI v2 silent voice-to-action DAG copilot—Zero TTS / Zero dialing invariant, T0/T1/T2 (8s/10s countdown) vs T3 MANUAL_ONLY confirmation ladder, PipoAIDrawer (348/368px desktop, z-[115] mobile sheet), PipoAIIcon (180deg/450ms), Alt+V 20-bar voice recorder, PipoActionPreviewCard inline edit & per-step Undo, LIFO mid-DAG rollback, persistent 30-model undo, and credit caps.
---

# Pipo AI Drawer and System

> **Section:** AI Copilot & Agentic Workflow
> **Platforms / Scope:** Universal Tharo OS Core (`components/pipo/*`, `kernel-os/src/core/pipo/**`, `walletService.ts`, `TahoeShell.module.css`)

Embedded silent voice/text-to-action DAG copilot (`Pipo v2`) architecture: strict silence/safety invariants, desktop & mobile drawer geometry, `Alt+V` voice recorder, staged DAG preview cards (`T0/T1/T2` countdown vs `T3` manual lock), atomic execution, LIFO rollback, persistent 30-model per-step Undo, and credit metering.

---

## 1. Non-Negotiable Architectural Invariants

1. **Silent Voice-In / Text-In -> Silent UI/DB Mutation (ZERO TTS):** Pipo NEVER speaks aloud (`0` audio playback, **NEVER add audio speaker toggles or TTS speech synthesis**), and NEVER initiates external customer phone calls (voice telephony is isolated in `telephonyRouter`). Staff work in shared rooms; Pipo silently stages previews and mutates state.
2. **Staged Safety Ladder (`T0` / `T1` / `T2` vs `T3`):**
   - **`T0` (Read / Navigate):** Runs immediately with `0` confirmation step.
   - **`T1` / `T2` (`AUTO_COUNTDOWN`):** Single step = **`8s`**, Multi-step (`steps.length > 1`) = **`10s`** countdown with top hairline progress bar & Pause/Resume toggle; auto-confirms at `0s` unless paused, edited, or cancelled.
   - **`T3` (`MANUAL_ONLY`, `countdownSeconds: 0`):** High-risk writes (external WhatsApp sends, expenses, stock adjustments, record reassignment) NEVER auto-fire on a timer and require explicit click.
3. **Strict Vertical Tool Registry Isolation:** Separate tool registries per vertical (`sandbox` / vertical-scoped); `[Tenant/Workspace]` in Vertical A cannot invoke Vertical B tools.
4. **Zero-Charge Safety:** Pure navigation, off-topic rejections, template validation errors, disambiguation prompts, clarification prompts, preview staging, and cancelled staged plans deduct **`0 Credits`**.

---

## 2. Frontend Drawer Geometry, Hotkey & `PipoActionPreviewCard`

- **Container & Mode Sync (`PipoAIDrawer.tsx:1165-1280`):**
  - **Desktop `lg+` (`>= 1024px`):** Static right docked rail (`lg:static lg:h-full lg:z-20`, `.pipoDrawerLight` `#ffffff` / `.pipoDrawerDark` `#111115`, `border-left: 1px`). Width transitions `0 <-> 348px` (`1024–1279px`) -> `368px` (`xl: >= 1280px`) over `0.20s cubic-bezier(0.22,1,0.36,1)`.
  - **Mobile / Tablet `< 1024px`:** Fixed full-height sheet beneath `54px+safe` Top Bar (`top-[calc(54px+env(safe-area-inset-top))] right-0 bottom-[var(--keyboard-inset,0px)] h-[calc(100dvh-54px-env(safe-area-inset-top)-var(--keyboard-inset,0px))] w-full sm:w-[348px] z-[115] pb-[env(safe-area-inset-bottom)]`).
  - Broadcasts `data-pipo-open="true|false"` and `tharo-pipo-state-change`, triggering `useAdaptiveWorkspaceLayout` to shift filters/inspectors into overlay/floating modes.
- **Header (`h-11 px-2.5 border-b`):** `History` (`PanelLeft`), `In-Thread Search` (`Search`), Title (`Pipo Assistant`), **`Configure AI Brain`** (`SlidersHorizontal` -> opens Settings `ai_receptionist`), `New Thread` (`Plus`), `Close` (`PanelRightClose`). Stores last **`20`** threads per `(tenantKey, vertical, effectiveBranchId)` in `localStorage`. Displays active `[Branch/Location]` ID cleanly on `/command`.
- **Voice Recorder & Iconography (`PipoAIIcon.tsx`, `usePipoVoiceRecorder.ts`, `PipoActionToast.tsx`):**
  - `PipoAIIcon` (`useId()` SVG blue pearl sphere): rotates `0deg <-> 180deg` over `450ms [0.22,1,0.36,1]`.
  - Global **`Alt+V`** shortcut (suppressed while typing in inputs/contentEditable; auto-opens drawer if closed), streaming `MediaRecorder` + `AnalyserNode` (`20` waveform bars `3px` wide, `30s` prod / `120s` dev cap, rose pulse ring). Stops infinite retries cleanly on 404 responses.
  - `PipoActionToast`: bottom toast with `6000ms` progress countdown and `[Undo]` trigger + dispatches `<vertical>-data-updated`.
- **Staged Preview Card (`PipoActionPreviewCard.tsx`):**
  - Supports step checkboxes (`enabledStepIds` to skip optional DAG steps) and per-step inline `Edit / Done` overrides (`inlineOverrides[stepId][fieldKey]`).
  - Strictly checks **`data.success === true`** (never marks empty `executionResults: []` as executed), resets countdown timer cleanly if confirm fails, renders `preFlightWarnings`, step outcomes (`EXECUTED`, `SKIPPED`, `FAILED`, `UNDONE`), navigation links, and per-step `Undo` triggers (`onUndoStep(undoToken, stepId)`).

---

## 3. Backend v2 Orchestrator, Rollback, Undo & Metering

- **API Surface (`kernel-os/src/core/pipo/pipoRouter.ts`, `requireAuth` + `enforceTenantScope` + `rejectViewerMutations`, `15MB` audio limit):**
  - `POST /api/pipo/command`, `POST /api/pipo/stt-token` (Soniox + Groq Whisper STT, requires Wallet 1 >= `2 Cr`), `POST /api/pipo/confirm-action` (signed `PipoStagedAction`), `POST /api/pipo/cancel-action` (`0 Cr`), `POST /api/pipo/undo` (persistent `undo_v2_*`), `GET /api/pipo/tools`, quota/topup/branch-allocation routes (`/confirm-staged` unsigned legacy route returns `410 DEPRECATED`).
- **Two-Stage Gemini Planner & Atomic DAG (`v2/orchestrator.ts`):**
  - Gemini 3.1 Flash-Lite at `temperature: 0.0`, `thinkingBudget: 0`: Stage 1 classifies off-topic vs `<= 4` domains (`maxOutputTokens: 220`); Stage 2 emits `1..12` Zod-validated DAG steps (`maxOutputTokens: 2048`) constrained to vertical handbook.
  - **`ROLE_RANK` & Kill Switches:** `advisor (1) < finance (2) < manager (3) < principal (4)`, per-tool toggles (`setToolEnabled`), and global write kill switch (`setGlobalWriteKillSwitch`).
  - **Pre-Exec & Atomic Claim:** Resolves entities, triggers `NEED_DISAMBIGUATION` / `NEED_INFO`, supports `{{step_N.field}}` chaining, stores `PipoStagedAction` (`15m` TTL + `3600s` index), claims `PENDING -> EXECUTING` atomically (`409` duplicate, `410` expired, `403` wrong actor except `principal`).
  - **LIFO Rollback & Persistent 30-Model Undo (`PipoAuditLog.ts`):** If step `K` fails mid-DAG, `rollbackMidDagOnFailure` reverses earlier succeeded undoable steps in **LIFO** order -> `UNDONE`. Persistent `undo_v2_<20-hex>` tokens stay valid **30 minutes** (audit retained **90 days**) across **30 vertical models** (`12` Salon + `18` Real Estate).
- **Credit Metering & Hard Caps (`walletService.ts`):** Text Q&A = `1 Cr`, Voice cmd = `2 Cr`, Uploaded audio = `3 Cr/min`; caps `MAX_QA_DB_ROWS = 25`, `MAX_DIAGNOSTIC_SNAPSHOT_ROWS = 5`, `MAX_VOICE_CMD_SECONDS = 30`, `MAX_INLINE_MIC_SECONDS = 60`, `MAX_UPLOAD_RECORDING_MINUTES = 60`, `MAX_UPLOAD_BYTES = 25MB`.

---

## Related Guidelines

- [platform-shell-and-top-bar.md](./platform-shell-and-top-bar.md)
- [settings-profile-and-governance.md](./settings-profile-and-governance.md)
- [integrations-webhooks-and-ai-backend.md](./integrations-webhooks-and-ai-backend.md)
- [security-auth-and-rbac.md](./security-auth-and-rbac.md)
