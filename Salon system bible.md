# SALON SYSTEM BIBLE (v2 - Clinic-Reference Edition)
## Complete Developer Guide - Build the Salon as a Separate, Switchable Vertical Module

> **Purpose:** Gives any AI or developer 100% of the information needed to build the Salon vertical so that it LOOKS, FEELS and IS STRUCTURED like the existing Clinic system, while the Clinic system stays completely untouched.
> **What changed from v1:** v1 said "recreate UI exactly". v2 splits the rule in two: the Salon keeps its own FEATURES and LOGIC from this document, but takes its VISUAL STYLE and CODE PATTERNS from the Clinic project. See PART 0.

---

## PART 0: INTEGRATION RULES (READ THIS FIRST - THESE OVERRIDE EVERYTHING BELOW)

### 0.1 The Big Picture

```
WhatsApp OS Business (Parent Platform)
|
|-- Clinic Vertical   <- EXISTING. Reference system. NEVER MODIFIED.
|-- Salon Vertical    <- NEW. Built from this Bible, styled like Clinic.
|
`-- Vertical Switch   <- NEW tiny layer. Exactly ONE vertical is active at a time.
```

- The Clinic project is the **reference and the parent**. It is read, never edited (except the approved hook-up points in 0.6).
- The Salon is built as a **separate project inside the main folder** first, then merged later.
- Only one vertical is ever active per workspace: Clinic ON means Salon is hidden, and Clinic OFF means Salon shows.

### 0.2 Source of Truth Split (the most important rule)

| Question | Source of truth |
|---|---|
| What features, pages, buttons, modals, statuses exist? | **This Bible** |
| What are the API routes, request/response shapes, DB fields? | **This Bible** (with namespacing from 0.4) |
| What are the automation flows (reminders, review link, win-back)? | **This Bible** |
| What does it look like (colors, fonts, spacing, theme, radius, icons, animation)? | **Clinic project** |
| What reusable components, layout shell, sidebar pattern, tables, modals, forms are used? | **Clinic project** |
| Folder structure, file naming, code style, error handling? | **Clinic project** |
| Auth/session handling, API client, middleware? | **Clinic project** |
| How WhatsApp messages are sent and received? | **Clinic project** (pattern) |

**PART 6 (Design Rules) below is only a FALLBACK.** If the Clinic project defines something differently, the Clinic wins. Use Part 6 only where the Clinic has no equivalent.

### 0.3 Never Change Rules (Salon-side)

- Never rename button labels, modal titles, page headings, or status enum values from this Bible.
- Never change the meaning of the automation flows.
- Never merge Salon data into Clinic collections.

### 0.4 Namespacing (prevents collisions with Clinic)

| Item | Rule | Example |
|---|---|---|
| API routes | Prefix `/api/salon/` | `/api/salon/appointments` |
| DB collections | Prefix `salon_` | `salon_appointments`, `salon_staff` |
| Mongoose model names | Prefix `Salon` | `SalonAppointment`, `SalonStaff` |
| Frontend routes | Under `/dashboard/salon/` | `/dashboard/salon/schedule` |
| Backend folder | `modules/salon/` | `backend/src/modules/salon/` |
| Frontend folder | `dashboard/salon/` | `frontend/app/dashboard/salon/` |
| Dev ports | Different from Clinic | e.g. backend 5001, frontend 3001 |
| Env vars | Prefix `SALON_` where they differ | `SALON_PORT` |

Every record in every Salon collection MUST carry `workspaceId` and be indexed on it, exactly as the Clinic does.

**Route mapping note:** The route paths in PART 4 are written WITHOUT the `/salon` prefix for readability. Always add the prefix. `GET /appointments` becomes `GET /api/salon/appointments`.

**Shared vs Salon-owned:** Workspace, WhatsApp credentials, Messages inbox, Templates, Broadcasts and Contacts-as-people may already exist in the Clinic/parent. Prefer REUSING the parent's versions through its service layer over duplicating them. The gap analysis (see the master prompt) decides this per item. Where a Salon-only field is needed on a shared model (loyaltyPoints, packages, membershipTier), store it in a Salon-owned collection linked by `contactId` rather than editing the shared model.

### 0.5 The Vertical Switch (one active at a time)

Source of truth: `workspace.industry_type` with allowed values `'clinic'` or `'salon'`.

```
industry_type = 'clinic' -> Clinic sidebar, Clinic routes, Clinic pages. Salon hidden and blocked.
industry_type = 'salon'  -> Salon sidebar (PART 8), Salon routes, Salon pages. Clinic hidden and blocked.
```

The switch must work at FOUR layers:

1. **Sidebar.** Shows only the active vertical's navigation.
2. **Frontend route guard.** If a user opens a Salon URL while Clinic is active (or the reverse), redirect to that vertical's dashboard home.
3. **Backend guard.** A middleware `requireVertical('salon')` is applied to every `/api/salon/*` route and rejects with HTTP 403 `{ error: 'VERTICAL_INACTIVE' }` when the workspace is not set to salon. Do the same pattern for Clinic only if the Clinic owner approves touching it.
4. **Toggle UI.** A control in Settings or Marketplace (reuse the Clinic's Marketplace/Settings visual pattern). Flow: select vertical, confirmation modal ("Switching to Salon will hide Clinic. Your Clinic data is kept and will return if you switch back."), save `industry_type`, reload navigation.

**Data safety:** Switching NEVER deletes data. Both verticals' data stays stored. Switching back restores the previous view exactly as it was.

### 0.6 Allowed Hook-Up Points into the Clinic Project

The Clinic is untouched EXCEPT these small, pre-approved edits. The AI must list the exact file and exact lines for each and get approval BEFORE editing:

1. Sidebar component: pick nav items based on `industry_type`.
2. Backend router/index: mount the Salon router.
3. Workspace model/controller: allow `'salon'` as an `industry_type` value (only if it is currently restricted).
4. Settings or Marketplace page: add the vertical toggle control.

Anything beyond these four is NOT allowed without asking.

### 0.7 Development Phases for the Salon

1. Build the Salon as a standalone sibling project (`/salon`) that mirrors the Clinic structure.
2. Build and test the Vertical Switch inside the Salon project using the workspace flag.
3. Merge into the main project: copy the Salon module folders in, then apply the approved hook-ups from 0.6.

Because namespacing (0.4) is followed from day one, step 3 is copy-and-mount, not rewrite.

---

## PART 1: VISION AND ARCHITECTURE

### What This System Is

A browser-based, full-stack Salon and Wellness Management OS. No downloadable app. Every feature — scheduling, billing, staff, inventory, WhatsApp automation — lives in one unified dashboard.

### How It Fits Into the Parent Platform (see PART 0 for the switch)

```
Parent Platform (WhatsApp OS)
│
└── Salon Vertical Module (THIS SYSTEM)
    ├── Appointments / Schedule
    ├── Clients CRM
    ├── Staff and Attendance
    ├── Services / Treatment Menu
    ├── Point of Sale (POS)
    ├── Invoices and Billing
    ├── Inventory
    ├── Expenses
    ├── Digital Intake Forms
    ├── Smart Waitlist
    ├── Loyalty and Packages
    ├── Reviews and Reputation
    ├── Broadcasts and Templates
    ├── WhatsApp Inbox (2-way)
    └── Reports and Analytics
```

### Tenant Identity

Every record in every collection is scoped by `workspaceId` (MongoDB ObjectId).
- Frontend env: `NEXT_PUBLIC_BUSINESS_ID`
- Frontend fallback: `localStorage.getItem('whatsapp_os_workspace_id')`
- Backend: all queries filter by `workspaceId` from request body or query params (match the Clinic's exact method of reading the tenant)

---

## PART 2: TECHNOLOGY STACK

### Frontend
- Framework: Next.js 16+ (App Router, Turbopack)
- React: v19+
- Styling: Tailwind CSS v4 (Dark-mode first)
- Icons: lucide-react (strokeWidth=1.5 everywhere)
- Charts: recharts
- HTTP client: axios (instance at app/lib/api.ts)
- Sessions: js-cookie
- Dev port: 3000

### Backend
- Runtime: Node.js
- Framework: Express.js
- Language: TypeScript (ts-node + nodemon in dev)
- Database: MongoDB Atlas via Mongoose v8
- File uploads: multer (memory storage)
- Scheduling: node-cron
- Queue: bull (Redis)
- Security: helmet, cors, express-rate-limit
- Dev port: 5000

### WhatsApp
- Provider: Meta WhatsApp Cloud API (Graph API v18+)
- Credentials per tenant: metaApiToken, metaPhoneNumberId, metaWabaId stored in Workspace document
- Message types: text, template (HSM), interactive (buttons/lists), image, document, audio
- Webhook verification: GET /api/webhook with hub.verify_token
- Incoming messages: POST /api/webhook

---

## PART 3: COMPLETE DIRECTORY STRUCTURE

```
backend/
└── src/
    ├── config/db.ts
    ├── controllers/
    │   ├── analyticsController.ts
    │   ├── appointmentController.ts
    │   ├── broadcastController.ts
    │   ├── chatController.ts
    │   ├── contactController.ts
    │   ├── expenseController.ts
    │   ├── formController.ts
    │   ├── invoiceController.ts
    │   ├── productController.ts
    │   ├── reportController.ts
    │   ├── reviewController.ts
    │   ├── serviceController.ts
    │   ├── staffController.ts
    │   ├── templateController.ts
    │   ├── waitlistController.ts
    │   └── workspaceController.ts
    ├── core/
    │   ├── metaSender.ts
    │   └── webhookHandler.ts
    ├── cron/jobs.ts
    ├── models/
    ├── routes/api.ts
    └── index.ts

frontend/
└── app/
    ├── components/
    │   ├── Sidebar.tsx
    │   └── TourGuide.tsx
    ├── contexts/TourContext.tsx
    ├── lib/api.ts
    ├── dashboard/
    │   ├── layout.tsx
    │   ├── overview/page.tsx
    │   ├── inbox/page.tsx
    │   ├── broadcasts/page.tsx
    │   ├── broadcasts/templates/page.tsx
    │   ├── pos/page.tsx
    │   ├── invoices/page.tsx
    │   ├── invoices/new/page.tsx
    │   ├── expenses/page.tsx
    │   ├── marketplace/page.tsx
    │   ├── reports/page.tsx
    │   ├── health/page.tsx
    │   ├── settings/page.tsx
    │   └── plugins/appointments/
    │       ├── page.tsx               (MASTER SCHEDULE)
    │       ├── clients/page.tsx
    │       ├── clients/[id]/page.tsx
    │       ├── staff/page.tsx
    │       ├── services/page.tsx
    │       ├── forms/page.tsx
    │       ├── waitlist/page.tsx
    │       ├── inventory/page.tsx
    │       ├── loyalty/page.tsx
    │       ├── reviews/page.tsx
    │       ├── expenses/page.tsx
    │       ├── analytics/page.tsx
    │       └── connectors/page.tsx
    ├── feedback/page.tsx
    ├── login/page.tsx
    └── onboarding/page.tsx
```

---

## PART 4: ALL API ROUTES

Base URL: http://localhost:5001/api (dev) - ALL paths below must be prefixed with `/salon` (see PART 0.4). Example: `/appointments` becomes `/api/salon/appointments`.
Shared items (Workspace, Webhook, Chats, Templates, Broadcast, Health) may be provided by the parent/Clinic. Reuse them instead of rebuilding.

### System
- GET /health — Database + WhatsApp status check

### Workspace (Tenant)
- POST /workspace — Create new workspace
- GET /workspace/:id — Get workspace config
- PUT /workspace/:id/whatsapp-config — Update Meta API credentials
- PUT /workspace/:id/plugins — Toggle plugin (body: {pluginId, action: 'install'/'uninstall'})
- PUT /workspace/:id/domain — Set industry_type (body: {industry_type})

### WhatsApp Webhooks
- GET /webhook — Meta verification handshake
- POST /webhook — Incoming message + status update handler

### Contacts (CRM)
- GET /contacts?workspaceId= — Get all contacts
- POST /contacts — Create contact (auto-normalizes name+phone, deduplicates)
- GET /contacts/:id — Get single contact
- PUT /contacts/:id — Update contact
- DELETE /contacts/:id — Delete contact
- GET /contacts/retention?workspaceId=&days= — At-risk clients not visited in N days
- POST /contacts/retention/blast — Mass WhatsApp win-back blast
- POST /contacts/bulk-message — Send custom message to selected contacts
- GET /contacts/expiring-packages?workspaceId= — Clients with packages expiring in 30 days
- POST /contacts/:id/packages — Add prepaid package to client
- PUT /contacts/:id/packages/:pkgId/redeem — Mark package session as redeemed
- DELETE /contacts/:id/packages/:pkgId — Delete package
- POST /contacts/:id/packages/:pkgId/remind — Send WhatsApp package expiry reminder

### Appointments
- GET /appointments?workspaceId= — Get all appointments
- POST /appointments — Create appointment
- PUT /appointments/:id — Update appointment (status, details, dispatchType)
- DELETE /appointments/:id — Delete appointment

Status flow: Booked -> Confirmed -> Completed / Cancelled / Pending_Deposit

Completion dispatchType values:
- none — just mark done, no WhatsApp
- thank_you — send thank-you template
- review — send smart review interceptor link via WhatsApp

### Chat and Inbox
- GET /chats — Get all chat threads
- GET /chats/:customerId — Get full message history
- POST /chats/reply — Send manual text reply
- POST /chats/react — React to message with emoji
- POST /chats/media-reply — Send image/document (multipart/form-data)
- GET /chats/media/:mediaId — Get media URL from Meta
- DELETE /chats/:customerId — Delete chat history
- DELETE /chats/:customerId/contact — Delete contact from chat
- PUT /chats/:customerId/name — Update customer name

### Broadcasts
- POST /broadcast/send — Send template blast to contact list

### WhatsApp Templates
- GET /templates?workspaceId= — Get all templates
- POST /templates — Create new template
- POST /templates/upload-sample — Upload media header (multipart)
- POST /templates/sync — Sync templates from Meta API

### Reviews
- GET /r/:appointmentId — Review click tracker (5-star goes to Google, 1-3 goes to feedback form)
- GET /track/review/:appointmentId — Backward-compatible alias
- POST /reviews/submit — Submit private negative feedback

### Invoices
- GET /invoices?workspaceId= — Get all invoices
- POST /invoices — Create invoice
- PUT /invoices/:id/status — Update payment status
- DELETE /invoices/:id — Delete invoice

### Products / Inventory
- GET /products?workspaceId= — Get all products
- POST /products — Create product
- PUT /products/:id — Update product
- DELETE /products/:id — Delete product
- POST /products/deduct — Deduct stock quantity

### Staff and Attendance
- GET /staff?workspaceId= — Get all staff
- POST /staff — Create staff member
- PUT /staff/:id — Update staff
- DELETE /staff/:id — Delete staff
- GET /staff/commissions?workspaceId= — Get commission report
- GET /attendance?workspaceId=&staffId=&month= — Get attendance records
- POST /attendance/clock-in — Clock in staff
- POST /attendance/clock-out — Clock out staff

### Services (Treatment Menu)
- GET /services?workspaceId= — Get all services
- POST /services — Create service
- PUT /services/:id — Update service
- DELETE /services/:id — Delete service

### Expenses
- GET /expenses?workspaceId= — Get expenses
- POST /expenses — Create expense
- DELETE /expenses/:id — Delete expense

### Forms
- GET /forms?workspaceId= — Get all forms
- POST /forms — Create form
- PUT /forms/:id — Update form
- DELETE /forms/:id — Delete form

### Waitlist
- GET /waitlist?workspaceId= — Get waitlist
- POST /waitlist — Add to waitlist
- PUT /waitlist/:id/status — Update waitlist status
- DELETE /waitlist/:id — Remove from waitlist

### Analytics and Reports
- GET /analytics?business_id= — Review stats, CTR, appointment volumes, top clients, seasonal trends
- GET /reports/dashboard?workspaceId= — Revenue, commissions, expense summary

---

## PART 5: DATABASE SCHEMAS

> Collection names shown here are the logical names. In the Salon project use the `salon_` prefix and `Salon` model names (PART 0.4). Keep all field names, types and enums as written.
> Known quirk: the Message schema contains a field named `clinic_reaction` (leftover from the Clinic origin). In the Salon, name it `reaction` only and ignore `clinic_reaction`.

### 1. Workspace
```
{
  name: String,
  industry_type: String,         // 'salon', 'clinic', 'restaurant'
  api_key: String,               // unique secret
  activePlugins: [String],       // ['booking', 'google_cal', 'stripe']
  metaApiToken: String,
  metaPhoneNumberId: String,
  metaWabaId: String,
  whatsappConnected: Boolean,    // default: false
  googleReviewLink: String,
  reviewStats: { sent: Number, clicked: Number, followUps: Number },
  timestamps: true
}
```

### 2. Contact (CRM)
```
{
  name: String,                       // normalized: lowercase + trimmed
  phone: String,                      // normalized: +91XXXXXXXXXX
  workspaceId: ObjectId -> Workspace,
  tags: [String],
  customAttributes: Map,
  last_interaction: Date,
  opt_out: Boolean,
  last_message_received_at: Date,
  lastVisit: Date,
  notes: String,
  preferences: String,
  segmentationTags: [String],         // ['VIP', 'At-Risk', 'New']
  consultationNotes: String,
  loyaltyPoints: Number,
  walletBalance: Number,
  membershipTier: 'None'|'Silver'|'Gold'|'Platinum',
  membershipExpiry: Date,
  birthday: Date,
  anniversary: Date,
  packages: [{
    name: String,
    discountPercentage: Number,
    purchasedAt: Date,
    expiryDate: Date,
    isActive: Boolean
  }],
  timestamps: true
}
```

### 3. Appointment
```
{
  workspaceId: ObjectId -> Workspace,
  contactId: ObjectId -> Contact,     // populated on fetch
  serviceId: ObjectId -> Service,     // optional
  title: String,
  price: Number,
  date: Date,
  startTime: String,                  // "14:30"
  endTime: String,                    // "15:30"
  durationMinutes: Number,            // default: 60
  bufferMinutes: Number,              // cleanup time, default: 0
  assignedStaff: String,              // 'Any' = round-robin
  assignedResource: String,           // "Laser Room 1"
  seriesId: String,                   // links recurring series
  status: 'Booked'|'Confirmed'|'Completed'|'Cancelled'|'Pending_Deposit',
  depositExpiresAt: Date,             // TTL auto-delete
  notes: String,
  isWalkIn: Boolean,
  review_link_clicked: Boolean,
  reviewFollowUpSent: Boolean,
  completedAt: Date,
  timestamps: true,
  Indexes: { workspaceId+date+startTime }, { workspaceId+assignedStaff }, { depositExpiresAt expireAfterSeconds:0 }
}
```

### 4. Invoice
```
{
  workspaceId: ObjectId -> Workspace,
  invoiceId: String,                  // "INV-1001" — unique per workspace
  amount: Number,
  status: 'paid'|'pending'|'overdue'|'draft',
  date: Date,
  dueDate: Date,
  templateId: String,
  lineItems: [{ description: String, quantity: Number, price: Number, staffId: ObjectId -> Staff }],
  taxPercentage: Number,
  cgstAmount: Number,
  sgstAmount: Number,
  discountAmount: Number,
  couponCode: String,
  paymentMethod: 'cash'|'card'|'upi'|'split'|'wallet',
  contactId: ObjectId -> Contact,
  appointmentId: ObjectId -> Appointment,
  clientDetails: { name: String, email: String, phone: String, address: String },
  metadata: Map<String, String>,
  timestamps: true
}
```

### 5. Staff
```
{
  workspaceId: ObjectId -> Workspace,
  name: String,
  phone: String,                      // unique per workspace
  role: String,                       // default: 'Stylist'
  commissionRate: Number,             // percentage, e.g. 10 = 10%
  isActive: Boolean,
  timestamps: true
}
```

### 6. Attendance
```
{
  workspaceId: ObjectId -> Workspace,
  staffId: ObjectId -> Staff,
  date: Date,
  checkInTime: Date,
  checkOutTime: Date,
  status: 'Present'|'Absent'|'Late'|'Half_Day',
  notes: String,
  timestamps: true,
  Unique index: { workspaceId, staffId, date }
}
```

### 7. Service
```
{
  workspaceId: ObjectId -> Workspace,
  name: String,                       // unique per workspace
  category: String,
  durationMinutes: Number,
  bufferMinutes: Number,
  price: Number,
  description: String,
  isActive: Boolean,
  timestamps: true
}
```

### 8. Product (Inventory)
```
{
  workspaceId: ObjectId -> Workspace,
  name: String,                       // unique per workspace
  sku: String,
  category: 'Retail'|'Supply',
  subCategory: String,
  stockLevel: Number,
  lowStockThreshold: Number,
  price: Number,
  costPrice: Number,
  description: String,
  timestamps: true
}
```

### 9. Expense
```
{
  workspaceId: ObjectId -> Workspace,
  amount: Number,
  category: 'Rent'|'Utilities'|'Supplies'|'Marketing'|'Salary'|'Software'|'Other',
  description: String,
  paymentMethod: 'cash'|'card'|'upi'|'bank_transfer',
  date: Date,
  timestamps: true
}
```

### 10. Form (Digital Intake)
```
{
  workspaceId: ObjectId -> Workspace,
  title: String,
  description: String,
  fields: [{
    id: String,
    label: String,
    type: 'text'|'textarea'|'checkbox'|'radio'|'date',
    required: Boolean,
    options: [String]
  }],
  timestamps: true
}
```

### 11. Waitlist
```
{
  workspaceId: ObjectId -> Workspace,
  contactId: ObjectId -> Contact,
  requestedDate: Date,
  preferredTime: String,              // 'Morning', 'Afternoon', 'Evening', or "10:00 AM"
  notes: String,
  status: 'Waiting'|'Notified'|'Booked'|'Cancelled',
  timestamps: true
}
```

### 12. Message (WhatsApp Log)
```
{
  contactId: ObjectId -> Contact,
  workspaceId: ObjectId -> Workspace,
  direction: 'inbound'|'outbound',
  message_type: 'text'|'image'|'document'|'audio'|'video'|'template'|'interactive'|'button',
  status: 'queued'|'sent'|'delivered'|'read'|'clicked'|'completed'|'failed'|'received',
  content: String,
  media_id: String,
  media_url: String,
  sent_at: Date,
  clicked_at: Date,
  scheduled_at: Date,
  whatsapp_message_id: String,
  context_message_id: String,
  reaction: String,
  clinic_reaction: String,
  timestamps: true
}
```

### 13. WhatsappTemplate
```
{
  workspaceId: ObjectId -> Workspace,
  name: String,                       // snake_case Meta template name
  category: String,                   // 'MARKETING', 'UTILITY', 'AUTHENTICATION'
  language: String,                   // default: 'en_US'
  status: 'APPROVED'|'PENDING'|'REJECTED',
  content: String,
  components: [Mixed],
  media_id: String,
  media_uploaded_at: Date,
  usageCount: Number,
  timestamps: true
}
```

---

## PART 6: DESIGN RULES (FALLBACK ONLY - the Clinic project's design wins)

> Use these only where the Clinic project has no equivalent. If the Clinic uses different colors, radius, spacing, fonts, icon style or animation, FOLLOW THE CLINIC.

- Dark mode first. Light mode via `dark:` Tailwind prefix
- Background: `dark:bg-[#050505]` / `bg-gray-50`
- Cards: `bg-white dark:bg-[#111]`, `rounded-[2rem]`, `border border-black/5 dark:border-white/5`
- Primary CTA buttons: `bg-white text-black` or `bg-blue-600 text-white`, `rounded-full`, `px-6 py-2.5`
- Page spacing: `max-w-7xl mx-auto px-4 md:px-6 py-12 md:py-24`
- Page header structure: small badge label -> h1 title -> subtitle text -> action buttons (top-right)
- Icons: always `strokeWidth={1.5}` from lucide-react
- Animation: `animate-fade-up-smooth` with staggered `animationDelay` per section

---

## PART 7: PAGE-BY-PAGE UI/UX AND BUTTON FLOWS

> This part defines WHAT is on each page (sections, buttons, labels, modals, data, API calls). HOW it is drawn (styling, components, layout shell) comes from the Clinic project. Frontend URLs below are under `/dashboard/...`; in the Salon project place them under `/dashboard/salon/...`.

---

### PAGE 1: /dashboard/overview — System Overview

Sections:
1. Page Header: Badge "SALON SYSTEM", h1 "System Overview", Button [Refresh Data] (white, rounded-full)
2. Stats Cards (2-grid):
   - "Reviews Dispatched" shows totalSent
   - "Links Clicked" shows totalClicked + CTR% badge
3. Expiring Packages (30-day alert):
   - Badge showing count
   - Per-client card: name, phone, package name, expiry date, days remaining
   - Button: [Send WhatsApp Reminder]
4. h2 "Advanced Analytics"
5. Volume Stats (3-grid): Appointments Today / This Week / This Month
6. Charts (2-grid):
   - Seasonal Trend: Bar chart (monthly count), color #3b82f6
   - Service Popularity: Bar chart (per-service count), color #10b981
7. VIP Patients Table: columns — Patient Name, Phone, Total Visits, Last Visit

API: GET /analytics?business_id=, GET /contacts/expiring-packages?workspaceId=, POST /contacts/:id/packages/:pkgId/remind

---

### PAGE 2: /dashboard/plugins/appointments — Master Schedule

Header:
- Lightning bolt icon -> /connectors link
- Filter pill bar: search input, date picker, status dropdown (All/Booked/Confirmed/Completed/Cancelled)
- View toggle: [Calendar] / [List] (rounded-full pills)
- [+ Create Booking] button (blue, rounded-full)

Calendar View:
- Columns: one per stylist/staff member
- Rows: 8am-9pm in 30-min slots
- Day nav: [<- Prev Day] / [Today] / [Next Day ->]
- Appointment blocks color-coded per stylist
- Click block -> Edit/Status action buttons appear

List View:
- Cards: client name, phone, service, date/time, staff, price, status badge
- Actions: [Edit] pencil, [Delete] trash, [Confirm], [Complete checkmark], [Cancel X]

Create/Edit Booking Modal:
- Title: "New Booking" or "Edit Booking"
- Toggle: [Existing Client] / [+ New Client]
  - Existing: searchable contact dropdown
  - New: name + phone inputs
- Service dropdown
- Date + Time inputs
- Duration (minutes)
- Buffer time (minutes)
- Staff dropdown ("Any" + staff names)
- Notes textarea
- [Require Deposit] checkbox
- Recurring weeks input
- [Save Booking] button (blue)

Completion Modal (when marking Completed):
- Title: "Visit Complete!"
- Three buttons: [Just Done], [Send Thank You heart], [Send Review Link star]

API: GET /appointments?workspaceId=, GET /contacts?workspaceId=, GET /services?workspaceId=, GET /staff?workspaceId=, POST /appointments, PUT /appointments/:id, DELETE /appointments/:id

---

### PAGE 3: /dashboard/plugins/appointments/clients — Client CRM

Header: h1 "Clients"

Tab bar: [All Clients] | [At-Risk Clients]

All Clients Tab:
- Segment pills: All | VIP | New | At-Risk | (other tags)
- Bulk select: checkbox per row, [Select All] / [Clear]
- Bulk action: [Send Message to X Selected] -> opens modal
- Search bar
- Client rows: avatar initials circle, name, phone, tags, lastVisit, [View Profile] link, [Edit], [Delete]
- [+ New Client] button top-right

Add/Edit Client Modal:
- Name input, phone input
- [Add Client] / [Save Changes] button

Bulk Message Modal:
- Textarea for message
- [Send to X Clients] button

At-Risk Clients Tab:
- "Not visited in last [30/60/90] days" selector
- Table of at-risk clients with last visit date
- [Blast Win-Back Offer] button -> sends retention template to all

API: GET/POST/PUT/DELETE /contacts, GET /contacts/retention, POST /contacts/retention/blast, POST /contacts/bulk-message

---

### PAGE 4: /dashboard/plugins/appointments/clients/[id] — Client Profile

Sections:
1. Header: client name (editable), phone, membership tier badge, loyalty points
2. Quick Actions: [Send WhatsApp], [Book Appointment], [Create Invoice]
3. Details: birthday, anniversary, preferences, notes
4. Membership and Wallet: tier, expiry, wallet balance
5. Active Packages: each shows name, discount%, expiry, [Redeem Session], [Send Reminder], [Remove]
6. Add Package: inline form — name, discount%, duration months, [Add Package]
7. Appointment History: table
8. Invoice History: table

---

### PAGE 5: /dashboard/plugins/appointments/staff — Staff Management

Header: h1 "Staff and Team", [+ Add Staff] button

Staff grid cards: avatar initials, name, role badge, phone, commission% badge, [Active/Inactive] toggle, [Edit], [Delete]

Add/Edit Modal: name, phone, role, commission rate, [Save Staff]

Commission Report (below grid):
- Month/year selector
- Table: Staff Name | Total Services | Revenue | Commission Earned

Attendance section:
- Calendar per staff
- [Clock In] / [Clock Out] buttons
- Status: Present / Absent / Late / Half-Day

API: GET/POST/PUT/DELETE /staff, GET /staff/commissions, GET /attendance, POST /attendance/clock-in, POST /attendance/clock-out

---

### PAGE 6: /dashboard/plugins/appointments/services — Service Menu

Header: h1 "Service Menu", [+ Add Service] button

Services grouped by category. Each card: name, duration badge, price, [Edit], [Delete], active toggle

Modal: name, category, duration (mins), buffer (mins), price, description, [Save Service]

API: GET/POST/PUT/DELETE /services

---

### PAGE 7: /dashboard/pos — Point of Sale

2-panel layout:

Left panel — Item selector:
- Tabs: Services | Products
- Search
- Grid: click item to add to cart

Right panel — Cart:
- Line items with qty +/- buttons
- Staff assignment per line (commission)
- Subtotal, discount, GST%, CGST, SGST
- Coupon code input
- Payment method: [Cash] [Card] [UPI] [Split] [Wallet]
- Client selector (optional)
- [Complete Sale and Generate Invoice] button (stock auto-deducted)

After sale: Invoice created, prompt to send WhatsApp receipt

API: GET /services, GET /products, POST /invoices, POST /products/deduct

---

### PAGE 8: /dashboard/invoices — Invoice List

Header: h1 "Invoices", [+ New Invoice] button

Filter: status (all/draft/pending/paid/overdue), date range

Table columns: Invoice ID, Client Name, Date, Amount, Status badge, Payment Method, Actions
Actions: [View PDF], [Mark Paid], [Delete]
Status colors: draft=gray, pending=amber, paid=green, overdue=red

API: GET /invoices, PUT /invoices/:id/status, DELETE /invoices/:id

---

### PAGE 9: /dashboard/invoices/new — Create Invoice

Form: client selector, line items table (description/qty/price rows), GST%, discount, coupon code, payment method, date
Buttons: [Save as Draft] / [Save and Mark Paid]

---

### PAGE 10: /dashboard/expenses — Expense Tracker

Header: h1 "Expenses", [+ Log Expense] button

Summary cards by category.

List: date, category badge, description, amount, payment method, [Delete]

Modal: amount, category dropdown, description, payment method, date, [Save Expense]

API: GET/POST /expenses, DELETE /expenses/:id

---

### PAGE 11: /dashboard/plugins/appointments/inventory — Inventory

Header: h1 "Inventory", [+ Add Product] button

Tabs: All | Retail | Supply

Cards: name, SKU, category, stock level, low-stock badge, price, cost price, [+] [-] stock buttons, [Edit], [Delete]

Modal: name, SKU, category, subcategory, stock, low-stock threshold, selling price, cost price, [Save Product]

---

### PAGE 12: /dashboard/plugins/appointments/forms — Digital Intake Forms

Header: h1 "Intake Forms", [+ Create Form] button

Form list: title, description, field count badge, [Edit], [Delete], [Send via WhatsApp]

Form Builder Modal:
- Title + description
- Field builder: label, type (text/textarea/checkbox/radio/date), required toggle, options for radio
- Drag to reorder
- [Save Form]

---

### PAGE 13: /dashboard/plugins/appointments/waitlist — Smart Waitlist

Header: h1 "Waitlist", [+ Add to Waitlist] button

Table: client name, requested date, preferred time, notes, status badge, [Notify Client], [Mark Booked], [Remove]

Modal: client selector, requested date, preferred time, notes, [Add to Waitlist]

Notify sends WhatsApp: "A slot is now available! Tap to confirm your booking."

---

### PAGE 14: /dashboard/plugins/appointments/loyalty — Loyalty and Packages

Sections:
1. Loyalty Points Summary: total issued this month
2. Membership Tier Manager: assign Silver/Gold/Platinum, set expiry
3. Package Templates: create reusable definitions
4. Expiring Packages Alert: same as overview widget, detailed

---

### PAGE 15: /dashboard/plugins/appointments/reviews — Review Campaigns

Sections:
1. Google Review Link: input + [Save Link]
2. Review Stats: sent count, clicked count, CTR%
3. Private Feedback Inbox: list of 1-3 star submissions with client, rating, comment, timestamp
4. Campaign toggle: enable/disable auto-review after completion

---

### PAGE 16: /dashboard/inbox — WhatsApp 2-Way Inbox

Left panel: conversation list — contact name, last message preview, timestamp, unread badge, search bar

Right panel: active chat — message bubbles (inbound=left, outbound=right), inline image display, document download links, hover reaction emojis, bottom input with [Attach Media] and [Send], template quick-send slide-up panel

API: GET /chats, GET /chats/:customerId, POST /chats/reply, POST /chats/react, POST /chats/media-reply

---

### PAGE 17: /dashboard/broadcasts — Broadcast Campaigns

Create flow:
1. Select approved template
2. Select contacts (filter by tag/segment)
3. Preview with variable substitution
4. [Schedule] or [Send Now]

Campaign history table: template, recipient count, sent date, delivery rate, click rate

---

### PAGE 18: /dashboard/broadcasts/templates — Template Manager

Header: h1 "Message Templates", [+ Create Template], [Sync from Meta]

Template cards: name, category, language, status badge (APPROVED/PENDING/REJECTED), usage count, [Preview], [Delete]

Create Modal: name (snake_case), category, language, body text with {{1}} placeholders, optional header/footer/buttons, media upload, [Submit for Meta Approval]

---

### PAGE 19: /dashboard/reports — Reports

Sections:
1. Revenue Summary: this week/month/year, daily bar chart
2. Commission Report: per-staff table — name, services, revenue, commission earned
3. Expense Summary: pie chart by category + total
4. Net P&L: Revenue minus Expenses = Net
5. Custom date range picker

---

### PAGE 20: /dashboard/settings — Workspace Settings

Sections:
1. Business Info: name, industry type, Google Review Link
2. WhatsApp Config: Meta API Token, Phone Number ID, WABA ID inputs, [Save and Test Connection]
3. Danger Zone: [Reset/Unlock Domain] (requires confirmation)

---

### PAGE 21: /dashboard/health — System Health

Live status cards: Database (green/red dot), Backend API, WhatsApp, [Refresh Status]

API: GET /health

---

### PAGE 22: /dashboard/marketplace — Plugin Marketplace

State 1 — Not locked:
- h1 "Select Core Package"
- Vertical cards with [Lock in Package] button
- Confirmation modal -> sets industry_type on workspace

State 2 — Locked (salon):
- h1 "Connector Registry"
- Status badge "LOCKED IN (SALON)"
- [Unlock Domain] danger button
- Connector cards: Google Calendar Sync, Stripe Payments, Smart Waitlist Engine, Digital Intake Forms, Reputation Interceptor
- [Install] -> download progress bar -> activates in workspace
- Installed shows [Installed checkmark] + [Remove]

---

### PAGE 23: /feedback — Private Feedback (Public Page)

Public form: star rating display, textarea, [Submit Feedback]
After submit: "Thank you. Our team will reach out to make this right."

---

## PART 8: SIDEBAR NAVIGATION STRUCTURE

Groups (accordion-style, Main and Operations expanded by default):

MAIN:
- Dashboard -> /dashboard/overview
- Inbox -> /dashboard/inbox
- Clients -> /dashboard/plugins/appointments/clients

OPERATIONS:
- Schedule -> /dashboard/plugins/appointments
- Staff -> /dashboard/plugins/appointments/staff
- Service Menu -> /dashboard/plugins/appointments/services
- Point of Sale -> /dashboard/pos
- Waitlist -> /dashboard/plugins/appointments/waitlist
- Forms -> /dashboard/plugins/appointments/forms
- Inventory -> /dashboard/plugins/appointments/inventory

GROWTH:
- Broadcasts -> /dashboard/broadcasts
- Templates -> /dashboard/broadcasts/templates
- Loyalty -> /dashboard/plugins/appointments/loyalty
- Reviews -> /dashboard/plugins/appointments/reviews

FINANCE AND TEAM:
- Invoices -> /dashboard/invoices
- Expenses -> /dashboard/expenses
- Staff -> /dashboard/plugins/appointments/staff (duplicate shortcut)
- Reports -> /dashboard/reports

SYSTEM:
- Settings -> /dashboard/settings
- Health -> /dashboard/health

BOTTOM:
- Theme toggle (sun/moon)
- Tour Guide help button
- Logout button

---

## PART 9: KEY AUTOMATION FLOWS

### Flow 1: Smart Review Interceptor
1. Appointment completed
2. Staff clicks [Send Review Link] in completion modal
3. Backend creates link: /api/r/{appointmentId}
4. WhatsApp message sent to client with this link
5. Client taps link and rates 1-5
6. Rating 4-5 -> redirect to Workspace.googleReviewLink (Google Maps)
7. Rating 1-3 -> redirect to /feedback (private form)
8. Private feedback stored, team sees it in Reviews page

### Flow 2: 24-Hour Pre-Appointment Reminder (Cron)
1. node-cron runs every 30 minutes
2. Finds appointments where date = now+24h, status in [Booked, Confirmed], reminder not yet sent
3. Fetches client phone from Contact
4. Sends WhatsApp utility template: "Your appointment for {service} is tomorrow at {time}"
5. Marks reminder as sent

### Flow 3: Retention Blast
1. Staff goes to Clients -> At-Risk tab
2. Selects days threshold (30/60/90)
3. System shows contacts with lastVisit older than threshold
4. Staff clicks [Blast Win-Back Offer]
5. Backend sends WhatsApp marketing template to entire list

### Flow 4: Package Expiry Alert
1. Overview shows expiring packages widget
2. Staff clicks [Send WhatsApp Reminder] on a client card
3. POST /contacts/{id}/packages/{pkgId}/remind
4. Backend sends: "Hi {name}, your {package} expires in {days} days"

### Flow 5: POS to Invoice to WhatsApp Receipt
1. Staff completes sale in POS
2. POST /invoices creates invoice record
3. Stock auto-deducted via POST /products/deduct
4. Optional: staff triggers WhatsApp receipt to client

---

## PART 10: ENVIRONMENT CONFIGURATION

> Ports and values below are v1 defaults. In the Salon project use ports different from the Clinic (e.g. backend 5001, frontend 3001) and reuse the Clinic's env naming style.

Backend .env:
```
PORT=5000
MONGO_URI=mongodb+srv://user:pass@cluster.mongodb.net/whatsapp-os
FRONTEND_URL=http://localhost:3000
META_API_TOKEN=EAAG...
META_PHONE_NUMBER_ID=109283746592834
META_WABA_ID=982734918237465
META_WEBHOOK_VERIFY_TOKEN=your_random_secret_string
APP_DOMAIN=https://yourdomain.com
```

Frontend .env.local:
```
NEXT_PUBLIC_BACKEND_URL=http://localhost:5000/api
NEXT_PUBLIC_BUSINESS_ID=<your_workspace_mongo_id>
```

next.config.ts: rewrites /api/* -> http://localhost:5000/api/*
middleware.ts: checks 'srs_auth' cookie on /dashboard/* routes, redirects to /login if absent

---

## PART 11: LOCAL SETUP COMMANDS

Terminal 1 — Backend:
```
cd backend
npm install
npm run dev
```

Terminal 2 — Frontend:
```
cd frontend
npm install
npm run dev
```

Access: http://localhost:3000

---


## PART 12: CLINIC-TO-SALON MAPPING GUIDE

The AI fills the "Clinic equivalent" column after reading the Clinic project. Reuse the Clinic's implementation pattern wherever a match exists.

| Salon feature | Likely Clinic equivalent | Action |
|---|---|---|
| Clients CRM | Patients | Same pattern, add loyalty/packages/membership |
| Master Schedule | Appointments | Same pattern, add staff columns, buffer, recurring, deposit |
| Staff and Attendance | Doctors/Staff | Same pattern, add commission and clock in/out |
| Service Menu | Treatments/Services | Same pattern |
| Point of Sale | (may not exist) | Build new, Clinic styling |
| Invoices | Billing | Same pattern, add CGST/SGST, split payments |
| Inventory | (may not exist) | Build new, Clinic styling |
| Expenses | (may not exist) | Build new, Clinic styling |
| Intake Forms | Patient forms | Same pattern |
| Waitlist | (may not exist) | Build new, Clinic styling |
| Loyalty and Packages | (may not exist) | Build new, Clinic styling |
| Reviews | (may not exist) | Build new, Clinic styling |
| WhatsApp Inbox | Inbox | REUSE Clinic's inbox |
| Broadcasts and Templates | Broadcasts | REUSE Clinic's |
| Reports and Analytics | Analytics | Same pattern |

## PART 13: RECOMMENDED BUILD ORDER

Build one module at a time. After each module: run it, compare its look with the Clinic, get approval, then continue.

1. Scaffold: project structure mirroring the Clinic, config, ports, DB connection, auth reuse
2. Vertical Switch (PART 0.5) and the empty Salon sidebar
3. Services
4. Clients (CRM, profile, packages)
5. Staff and Attendance
6. Schedule (appointments, calendar and list views, completion modal)
7. Invoices
8. POS (stock deduction)
9. Inventory
10. Expenses
11. Forms
12. Waitlist
13. Loyalty
14. Reviews (review interceptor flow)
15. Broadcasts, Templates, Inbox (reuse or connect to parent)
16. Reports and Overview dashboard
17. Cron jobs (24-hour reminder), webhooks hook-up
18. Settings, Health, Marketplace toggle polish

## PART 14: DEFINITION OF DONE (per module)

- Looks identical in style to the equivalent Clinic page
- Every button, label, modal, status from this Bible is present and working
- All routes are namespaced and guarded by `requireVertical('salon')`
- All records scoped by `workspaceId`
- No Clinic file was edited (except approved hook-ups, listed in the change report)
- Switching to Clinic hides the module; switching back restores it
- No data loss on switching