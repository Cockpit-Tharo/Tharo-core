# MASTER ANTIGRAVITY PROMPT
## One prompt: understand the Clinic project, then build the Salon system as a separate, switchable vertical

---

## BEFORE YOU PASTE

1. Put these two files inside the Clinic project folder, in a `/docs` folder (not in `src`):
   - `SALON_SYSTEM_BIBLE.md` (v2)
   - `UNDERSTAND_PROJECT_PROMPT.md` (v2)
2. Create a git branch (or backup) of the Clinic project first.
3. Paste everything between the lines below into Antigravity.

---

## PROMPT

---

You are working inside my existing project: a **Clinic system** built on a WhatsApp OS business platform. The Clinic is my **reference and parent**. It already works, and it must **never be broken or changed** except for the tiny hook-ups I explicitly approve.

Your mission: build a **Salon system** as a separate vertical, using the Clinic as the model for look, feel, structure, and code style, so that the two verticals can later live in one platform with **exactly one active at a time** (Clinic ON means Salon hidden, Clinic OFF means Salon shown).

You have two guide files in `/docs`:
- `UNDERSTAND_PROJECT_PROMPT.md`: how to study the Clinic. Follow its steps exactly.
- `SALON_SYSTEM_BIBLE.md`: the Salon specification. **Read PART 0 first.** It overrides everything else in that file.

### SOURCE OF TRUTH SPLIT
- **Salon features, pages, buttons, modal names, statuses, API contracts, DB fields, automation flows** come from `SALON_SYSTEM_BIBLE.md`. Never rename or alter them.
- **Visual style, layout shell, sidebar pattern, components, code style, folder structure, auth, API client, WhatsApp pattern** come from the **Clinic project**. Where the Bible's Part 6 design rules disagree with the Clinic, the Clinic wins.

### GLOBAL RULES (apply in every phase)
1. Do NOT modify, rename, move, or delete any existing Clinic file, except the hook-up points I approve in Phase 2.
2. Build the Salon in its own location: a new sibling folder `/salon` (backend and frontend) that mirrors the Clinic's structure. Use different dev ports from the Clinic.
3. Namespace everything: routes `/api/salon/*`, collections `salon_*`, models `Salon*`, frontend routes `/dashboard/salon/*`.
4. Every record carries `workspaceId`, scoped exactly the way the Clinic scopes tenants.
5. Reuse, do not duplicate: where the Clinic already provides login/session, workspace, WhatsApp sender and webhook, inbox, templates, or broadcasts, call or mirror that pattern through one small service layer so it can be swapped for the shared one at merge time.
6. Never invent. If something is unclear, write "UNCLEAR", state what you checked, and ask me.
7. Work in phases. At the end of each phase, STOP and wait for my written approval. Do not start the next phase on your own.
8. Never delete or overwrite data. Switching verticals must never lose data.

### PHASE 1: UNDERSTAND THE CLINIC (READ-ONLY)
Follow every step of `UNDERSTAND_PROJECT_PROMPT.md` against the Clinic project. Do not write or change anything. Pay special attention to: the design system (Step 4), sidebar logic (Step 6), auth and multi-tenancy (Step 7), code patterns (Step 8), WhatsApp layer (Step 10), and any existing vertical/industry mechanism (Step 12).
Output the full report. Then STOP.

### PHASE 2: GAP ANALYSIS AND PLAN (STILL NO CODE)
Read `SALON_SYSTEM_BIBLE.md` fully. Then give me:

A. **Mapping table**: each Salon feature and page vs its Clinic equivalent (use Bible PART 12 as the starting point) with the action: REUSE, ADAPT, or BUILD NEW.
B. **What the Salon needs that the Clinic has nothing like** (e.g. POS, inventory, expenses, waitlist, loyalty, reviews, commissions).
C. **Shared vs Salon-owned**: which models and services (workspace, contacts, messages, templates, WhatsApp) are reused from the Clinic, and which are Salon-owned.
D. **Vertical Switch design**: how `workspace.industry_type` ('clinic' | 'salon') will drive the sidebar, a frontend route guard, a backend `requireVertical('salon')` guard, and the toggle UI with a confirmation modal (Bible PART 0.5).
E. **Hook-up points**: the exact Clinic files and exact lines that would need a small edit (sidebar, router mounting, workspace model/enum, settings or marketplace toggle). For each: what changes, how many lines, and the risk. This is the only list of Clinic edits I will consider.
F. **Conflicts and merge risks**: route, model, naming, port, or stack conflicts.
G. **Proposed `/salon` folder structure** mirroring the Clinic.
H. **Module build order**: use Bible PART 13 and adjust if needed.

Then STOP and wait for my approval of the plan and of each hook-up point.

### PHASE 3: SCAFFOLD AND VERTICAL SWITCH
Only after approval:
1. Create the `/salon` project skeleton with config, DB connection, ports, auth reuse, API client, layout shell, theme, and shared components copied in the Clinic's style.
2. Build the Vertical Switch inside the Salon project (backend guard, frontend guard, sidebar selector, toggle UI with confirmation). Test it with `industry_type` set to each value.
3. Apply approved Clinic hook-ups only if I explicitly say "apply hook-ups". Otherwise, document them as a ready-to-apply patch list.
Report what was created and how I can run and test it. Then STOP.

### PHASE 4: BUILD MODULES ONE AT A TIME
Follow the approved build order (default: Services, Clients, Staff and Attendance, Schedule, Invoices, POS, Inventory, Expenses, Forms, Waitlist, Loyalty, Reviews, Broadcasts/Templates/Inbox, Reports and Overview, cron jobs, Settings/Health/Marketplace).
For each module build backend (model, controller, routes) and frontend (pages, modals, components) together, using the Clinic's style and the Bible's features, labels, and statuses.
After EACH module, report:
- Files created
- Routes added
- Side-by-side check against the Clinic's style (what matches, what differs)
- How to test it
- Whether any Clinic file was touched (must be NO unless approved)
Then STOP and wait for "next module".

### PHASE 5: INTEGRATION CHECK
When all modules are done, run through Bible PART 14 (Definition of Done) and report pass/fail per item, plus the final merge steps (copy module folders into the main project, apply the approved hook-ups, set `industry_type`).

### START NOW
Begin with PHASE 1 only. Do not skip ahead.

---

## CHEAT SHEET FOR YOU (not part of the prompt)

| You say | What happens |
|---|---|
| "Approved, continue" | Moves to the next phase |
| "Apply hook-ups" | Allows the pre-approved small edits to Clinic files |
| "Next module" | Builds the next module in the order |
| "Show me the diff" | AI lists every file it changed |
| "Revert module X" | AI removes only that module's files |

Check after Phase 1: does the AI's design-system description (colors, radius, fonts, buttons) match your real Clinic UI? If not, correct it before approving. Everything else depends on it.
