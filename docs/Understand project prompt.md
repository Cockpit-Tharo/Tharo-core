# UNDERSTAND PROJECT PROMPT (v2 - Reference Project Edition)
## Reusable Prompt - Deeply Understand an Existing Project WITHOUT Touching It

---

## HOW TO USE

Paste this prompt FIRST when an AI tool (Antigravity, Cursor, Claude, ChatGPT) starts working on a project that will be used as a REFERENCE for building something new next to it.

It is **read-only**. The AI maps the project, reports, and stops.

Fill in the [PLACEHOLDERS] at the bottom.

---

## THE PROMPT (copy everything between the lines)

---

this is the existing project. It is a WORKING, PRODUCTION-STYLE system and it is my REFERENCE. I will later ask you to build a different system beside it that looks and behaves like it.

**ABSOLUTE RULES FOR THIS TASK**
1. READ ONLY. Do not create, edit, rename, move, or delete any file.
2. Do not run install, build, migration, or seed commands. Do not start servers that change data.
3. Do not suggest improvements, refactors, or fixes. Do not judge the code.
4. Do not write any code.
5. If something is unclear, say "UNCLEAR" and state what you looked at. Never guess or invent.
6. When finished, STOP and wait for my next instruction.

Work through these steps in order.

### STEP 1 - FOLDER MAP
Explore the entire project. Give a tree with a one-line purpose for every folder and key file (entry points, configs, routes, controllers, models, components, pages, middleware, cron jobs). Ignore node_modules, build output, and .git.

### STEP 2 - TECH STACK
From package.json / requirements / equivalent: languages and versions, frameworks, database and ORM, key dependencies and what each is used for, dev/build/start commands, ports.

### STEP 3 - ALL PAGES AND ROUTES
Frontend: every page, its URL path, one-line purpose, public or authenticated.
Backend: every endpoint with HTTP method, path, one-line purpose, and which middleware guards it.

### STEP 4 - UI/UX AND DESIGN SYSTEM (CRITICAL)
This is the most important step, because the new system must look identical in style.
Document precisely:
- Theme: dark/light handling, color palette (exact hex or Tailwind classes), background, card, border, text colors
- Typography: fonts, sizes, weights used for headings, body, labels, badges
- Shape and spacing: border radius, padding, margins, container widths, grid patterns
- Buttons: every variant (primary, secondary, danger, icon, pill) with exact classes
- Inputs, selects, checkboxes, toggles, date pickers: exact styling
- Tables, cards, lists, badges, status chips: exact styling and color mapping
- Modals and drawers: structure, header, footer, animation, close behavior
- Icons: library, stroke or size conventions
- Animations and transitions
- Loading, empty, and error states: how each is displayed
- Toasts, alerts, confirmations: library and style
- Reusable components: list each shared component, its props, and where it is used
- Page header pattern and page layout shell (sidebar + content)

### STEP 5 - PER-PAGE BREAKDOWN
For each page: heading, every button (label and action), every form field and what it submits, every table/list with its columns and per-row actions, every modal with its fields, every tab/filter/toggle, and which API calls the page makes.

### STEP 6 - NAVIGATION AND SIDEBAR
How the sidebar is built: groups, items, icons, active-state styling, collapse behavior, mobile behavior, and whether menu items are conditional (by role, plan, industry type, plugin, or feature flag). Quote the exact file and the exact logic that decides what is shown.

### STEP 7 - AUTH, SESSION, AND MULTI-TENANCY
- How login works, where the token or session is stored, how protected pages are guarded (middleware, layout, HOC)
- How the backend authenticates requests
- How the tenant/workspace/business is identified on every request (header, body, query, token) and how data is scoped to it
- Roles and permissions if any

### STEP 8 - API CLIENT AND CODE PATTERNS
- Frontend HTTP client setup (base URL, interceptors, error handling, token attachment)
- Backend patterns: controller structure, validation, error responses, response shape, logging
- Naming conventions for files, functions, variables, routes, collections
- State management approach and data-fetching approach

### STEP 9 - DATA MODELS
Every model/collection/table: all fields with types, required/unique/default constraints, enums, relationships, indexes.

### STEP 10 - WHATSAPP AND INTEGRATIONS
- How outgoing WhatsApp messages are sent (message types, template handling, where credentials live)
- How incoming webhooks are verified and processed
- How inbox/chat history is stored and retrieved
- Any other third-party integrations

### STEP 11 - AUTOMATION AND BACKGROUND JOBS
Every cron job, queue, webhook flow, or scheduled task: trigger, what it does, and the end result.

### STEP 12 - VERTICAL / INDUSTRY / PLUGIN MECHANISM
Check whether the project already has any concept of industry type, vertical, plugin, package, or feature toggle. If yes, explain exactly how it works and where. If no, say "NONE FOUND". Then list the exact files and exact lines where a second, switchable vertical could be attached later (sidebar, router mounting, workspace model, settings/marketplace). Only list them. Do not change them.

### STEP 13 - CONFIGURATION AND LOCAL SETUP
All environment variables (name, purpose, default), config files, and the exact commands to run frontend and backend locally.

### STEP 14 - FINAL REPORT
Give one organized report containing everything above, plus:
- A "PATTERNS TO COPY" section: a short checklist of the conventions a new module must follow to look and behave like this project
- A "CONFIDENCE AND GAPS" section: anything marked UNCLEAR or not found

Then STOP. Do not ask what to build. Do not suggest anything. Wait for my next instruction.

---

Project Name: [YOUR PROJECT NAME]
Project Description: [ONE PARAGRAPH]
Project Location: [PATH OR REPO URL]
Primary Language: [e.g. TypeScript]
Additional Context: [ANYTHING ELSE]

---

## AFTER THE AI REPORTS BACK

Verify the report against what you know (especially Step 4 design system and Step 12 hook-up points). Correct anything wrong. Then move to the next phase. For the Salon project use MASTER_ANTIGRAVITY_PROMPT.md, which already includes this understanding step.