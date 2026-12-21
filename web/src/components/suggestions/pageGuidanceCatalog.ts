import type { TabType } from '@/types';
import type { StudioCommandPayload } from './useSuggestionsEngine';

export interface PageGuideStep {
  id: string;
  title: string;
  detail: string;
  actionLabel?: string;
  targetTab?: TabType;
  verticalSubTab?: string;
  weddingSubTab?: string;
  openSettingsSection?: 'integrations' | 'billing';
  studioCommand?: StudioCommandPayload;
}

export interface PageGuideEntry {
  key: string;
  pageLabel: string;
  headline: string;
  summary: string;
  whenStuckHint: string;
  steps: PageGuideStep[];
}

const CORE_PAGE_GUIDES: Record<string, PageGuideEntry> = {
  chats: {
    key: 'chats',
    pageLabel: 'WhatsApp Inbox',
    headline: 'Reply inside the 24h free window & convert live inquiries',
    summary:
      'Every inbound customer message opens a 24-hour Cloud API window where text, media, and voice replies carry zero Meta template fee. CoEx replies sent from a linked phone mirror here automatically.',
    whenStuckHint: 'If the free window shows Expired, pick an approved template or assign the chat to a rep/stylist.',
    steps: [
      {
        id: 'guide_chats_1',
        title: 'Filter Awaiting Reply or SLA-breached leads first',
        detail: 'Respond before the 24h countdown closes so follow-ups stay free of Meta template fees.',
      },
      {
        id: 'guide_chats_2',
        title: 'Use Templates when 24h window is closed',
        detail: 'Switch to Approved Templates in the composer or manage approvals in Templates.',
        actionLabel: 'Open Templates',
        targetTab: 'templates',
      },
      {
        id: 'guide_chats_3',
        title: 'Book visits or appointments straight from active leads',
        detail: 'Keep schedules, consent forms, and bills synced with the customer record.',
        actionLabel: 'Open Contacts',
        targetTab: 'contacts',
      },
    ],
  },
  contacts: {
    key: 'contacts',
    pageLabel: 'Contacts & Segments',
    headline: 'Tag & organize leads cleanly before running automations or campaigns',
    summary:
      'Consistent labels determine who receives targeted broadcasts and which contacts enroll in Workflow Studio flows. Opted-out numbers are automatically excluded.',
    whenStuckHint: 'Select contacts via checkboxes or filters to bulk-label, export, or enroll directly in a workflow.',
    steps: [
      {
        id: 'guide_contacts_1',
        title: 'Label untagged leads by interest or tier',
        detail: 'Example: Bridal, Keratin, VIP, Hot Buyer, or Pending Follow-up.',
      },
      {
        id: 'guide_contacts_2',
        title: 'Schedule a broadcast to a tagged segment',
        detail: 'Targeted sends keep Meta quality ratings GREEN and avoid spam blocks.',
        actionLabel: 'Open Broadcast',
        targetTab: 'broadcast',
      },
      {
        id: 'guide_contacts_3',
        title: 'Enroll tagged groups into automated follow-ups',
        detail: 'Run multi-step reminders or recall flows inside Automation Studio.',
        actionLabel: 'Open Studio',
        targetTab: 'automation',
      },
    ],
  },
  templates: {
    key: 'templates',
    pageLabel: 'Meta Templates',
    headline: 'Create, approve, and clone WABA-scoped message templates',
    summary:
      'Meta ties templates strictly to each WABA ID. Once approved here, they unlock out-of-window reminders, booking confirmations, and paced campaigns.',
    whenStuckHint: 'In multi-number CoEx teams, use Sync / Clone Across WABAs so every connected rep/branch WABA has the template.',
    steps: [
      {
        id: 'guide_tpl_1',
        title: 'Choose accurate Category (Utility vs Marketing)',
        detail: 'Utility templates (confirmations, bills, reminders) approve faster and cost less in Meta.',
      },
      {
        id: 'guide_tpl_2',
        title: 'Sync latest Meta approval statuses',
        detail: 'Pull newly approved or rejected states from Meta Cloud API before dispatching.',
      },
      {
        id: 'guide_tpl_3',
        title: 'Launch a paced campaign once APPROVED',
        detail: 'Select approved templates inside Broadcast to reach tagged contacts.',
        actionLabel: 'Open Broadcast',
        targetTab: 'broadcast',
      },
    ],
  },
  broadcast: {
    key: 'broadcast',
    pageLabel: 'Broadcast Campaigns',
    headline: 'Send paced bulk WhatsApp messages safely across numbers',
    summary:
      'Select an approved template, filter recipients by tags/opt-in status, and let Tharo pace sends safely within CoEx (15/s) or Cloud API (80/s) limits.',
    whenStuckHint: 'If a campaign pauses or throws 131042, check your Meta Business payment card in Settings -> WhatsApp.',
    steps: [
      {
        id: 'guide_bc_1',
        title: 'Verify Meta payment method & channel quality',
        detail: 'Meta bills template conversations directly to your WABA payment card.',
        actionLabel: 'Open Settings',
        openSettingsSection: 'integrations',
      },
      {
        id: 'guide_bc_2',
        title: 'Pick tagged audience segments',
        detail: 'Segmenting boosts reply rates and protects your GREEN channel score.',
        actionLabel: 'Check Contacts',
        targetTab: 'contacts',
      },
      {
        id: 'guide_bc_3',
        title: 'Monitor inbound campaign replies in Chats',
        detail: 'Every customer reply opens a free 24-hour window for closing deals.',
        actionLabel: 'Open Chats',
        targetTab: 'chats',
      },
    ],
  },
  automation: {
    key: 'automation',
    pageLabel: 'Automation Studio',
    headline: 'Build, dry-test, and monitor automated WhatsApp workflows',
    summary:
      'Automate inbound qualification, appointment reminders, payment recovery, and win-back journeys. Always dry-test in Simulator before switching Live.',
    whenStuckHint: 'Check Run Logs if executions fail, and confirm red node validation badges before toggling a draft Live.',
    steps: [
      {
        id: 'guide_auto_1',
        title: 'Start from a vertical starter flow in Library',
        detail: 'Load proven templates for confirmations, recalls, or deposit follow-ups.',
        studioCommand: { command: 'open_library' },
      },
      {
        id: 'guide_auto_2',
        title: 'Run dry trace simulation with zero Meta cost',
        detail: 'Verify every condition and interactive message branch cleanly.',
        studioCommand: { command: 'open_simulator' },
      },
      {
        id: 'guide_auto_3',
        title: 'Inspect Run Logs for errors or waiting threads',
        detail: 'Retry failed runs or clear stale waited steps in one click.',
        studioCommand: { command: 'open_logs' },
      },
    ],
  },
  connectors: {
    key: 'connectors',
    pageLabel: 'Connectors & Integrations',
    headline: 'Manage WhatsApp lines, CoEx QR sync, Meta Ads, and Webhooks',
    summary:
      'Connect company numbers or invite sales reps and hosts to scan their own WhatsApp Business App CoEx QR code inside Settings.',
    whenStuckHint: 'For CoEx phones, always open WhatsApp Business App on mobile once every 14 days so Meta keeps the bridge active.',
    steps: [
      {
        id: 'guide_conn_1',
        title: 'Connect / Re-link WhatsApp via Meta Embedded Signup v5',
        detail: 'Supports both Cloud API and WhatsApp Business App Coexistence QR.',
        actionLabel: 'Manage Numbers',
        openSettingsSection: 'integrations',
      },
      {
        id: 'guide_conn_2',
        title: 'Invite teammates to self-connect personal numbers',
        detail: 'Invited reps and hosts bypass payment screens and link 1 own CoEx line.',
        actionLabel: 'Team Invites',
        openSettingsSection: 'integrations',
      },
    ],
  },
  calendar: {
    key: 'calendar',
    pageLabel: 'Workspace Calendar',
    headline: 'Track scheduled bookings and follow-ups across WhatsApp threads',
    summary: 'View upcoming bookings and trigger timely reminders inside the active workspace.',
    whenStuckHint: 'Use the vertical Schedule tab for chair, operatory, or site-visit allocation.',
    steps: [
      {
        id: 'guide_cal_1',
        title: 'Verify today’s pending appointments',
        detail: 'Confirm bookings early to lower no-shows and fill open waitlist gaps.',
      },
      {
        id: 'guide_cal_2',
        title: 'Follow up with leads in Chats',
        detail: 'Message unconfirmed clients before their slot window closes.',
        actionLabel: 'Open Chats',
        targetTab: 'chats',
      },
    ],
  },
};

const SALON_SUBTAB_GUIDES: Record<string, PageGuideEntry> = {
  dashboard: {
    key: 'salon:dashboard',
    pageLabel: 'Salon Dashboard',
    headline: 'Daily salon pulse: chair utilization, revenue funnel & recovery',
    summary:
      'Track today’s booked-to-billed pipeline, live floor occupancy, retail vs service split, and expiring passes across Day, Week, Month, Quarter, and Year scopes.',
    whenStuckHint:
      'Click any bento widget card or the date stepper (< DD-MM-YYYY >) to drill into unbilled visits, idle chairs, or low-stock alerts.',
    steps: [
      {
        id: 'sal_dash_1',
        title: 'Confirm unconfirmed bookings on today’s Schedule',
        detail: 'Send 1-click WhatsApp confirmations so Stylist chairs stay utilized and empty gaps go to Waitlist.',
        actionLabel: 'Open Schedule',
        targetTab: 'salon',
        verticalSubTab: 'schedule',
      },
      {
        id: 'sal_dash_2',
        title: 'Bill completed visits through POS',
        detail: 'Close any Completed chair sessions in Point of Sale to record GST, stylist commission, and stock usage.',
        actionLabel: 'Open POS',
        targetTab: 'salon',
        verticalSubTab: 'pos',
      },
      {
        id: 'sal_dash_3',
        title: 'Restock low retail or backbar items early',
        detail: 'Convert low-stock warnings into supplier Purchase Orders before color/keratin stock runs out mid-service.',
        actionLabel: 'Open Inventory',
        targetTab: 'salon',
        verticalSubTab: 'inventory',
      },
    ],
  },
  schedule: {
    key: 'salon:schedule',
    pageLabel: 'Salon Schedule & Chairs',
    headline: 'Book 15-min chair slots & move visits Booked -> Checked In -> Billed',
    summary:
      'Hover any 15-minute band on Day Calendar to snap-book a client + stylist, toggle off-duty stylists inline, and track completion through Checked In -> In Chair -> Completed.',
    whenStuckHint:
      'To bill a completed visit immediately, click the appointment card and hit Complete & Open POS. Switch Day | Week | Month | Table cleanly in the upper bar.',
    steps: [
      {
        id: 'sal_sched_1',
        title: 'Confirm Pending / Booked slots via WhatsApp',
        detail: 'Open pending appointments to trigger instant client confirmation buttons.',
      },
      {
        id: 'sal_sched_2',
        title: 'Fill sudden cancellations from Waitlist',
        detail: 'Notify waiting walk-ins or queue requests the moment a chair frees up.',
        actionLabel: 'Check Waitlist',
        targetTab: 'salon',
        verticalSubTab: 'waitlist',
      },
      {
        id: 'sal_sched_3',
        title: 'Collect digital patch-test / consent before Chemical visits',
        detail: 'Verify client allergies and signed forms prior to Keratin or Color services.',
        actionLabel: 'Open Digital Forms',
        targetTab: 'salon',
        verticalSubTab: 'forms',
      },
    ],
  },
  waitlist: {
    key: 'salon:waitlist',
    pageLabel: 'Salon Waitlist Queue',
    headline: 'Convert walk-ins and slot requests when stylists open up',
    summary:
      'Log preferred morning/afternoon/evening requests, send automated WhatsApp slot-available alerts, and promote Waiting guests directly into Schedule bookings.',
    whenStuckHint: 'Click the Action button on any Waiting row to either WhatsApp Notify or Book directly into an open chair.',
    steps: [
      {
        id: 'sal_wait_1',
        title: 'Notify Waiting clients as soon as a slot opens',
        detail: 'Fast WhatsApp outreach captures idle chair revenue that otherwise goes unbilled.',
      },
      {
        id: 'sal_wait_2',
        title: 'Cross-check free stylist bands on Schedule',
        detail: 'Verify buffer minutes and stylist shift timings before confirming.',
        actionLabel: 'Open Schedule',
        targetTab: 'salon',
        verticalSubTab: 'schedule',
      },
    ],
  },
  clients: {
    key: 'salon:clients',
    pageLabel: 'Salon Clients CRM',
    headline: 'Store color formulas, allergy notes, stylist preferences & visit history',
    summary:
      'Every salon client tracks loyalty points, active package passes, preferred stylist, custom hair color formulas, and full GST billing history.',
    whenStuckHint: 'Click Book on any client card to open a pre-filled appointment, or Chat to message them in WhatsApp.',
    steps: [
      {
        id: 'sal_cli_1',
        title: 'Record hair color formulas & allergy warnings',
        detail: 'Any stylist sees exact formula ratios and patch-test flags on the next visit.',
      },
      {
        id: 'sal_cli_2',
        title: 'Check Package Balances & Loyalty Points',
        detail: 'Remind VIP or At-Risk clients of unused sessions before expiry.',
        actionLabel: 'Loyalty & Packages',
        targetTab: 'salon',
        verticalSubTab: 'loyalty',
      },
      {
        id: 'sal_cli_3',
        title: 'Tag VIP / Dormant clients for targeted WhatsApp recalls',
        detail: 'Segment regular vs overdue visitors for automated win-back campaigns.',
        actionLabel: 'Open Contacts',
        targetTab: 'contacts',
      },
    ],
  },
  loyalty: {
    key: 'salon:loyalty',
    pageLabel: 'Loyalty, Packages & Coupons',
    headline: 'Create prepaid multi-session passes & redeem credits cleanly in POS',
    summary:
      'Switch between Members, Package Templates, Active Passes, and Promo Coupons. Sold passes auto-track remaining sessions every time POS settles a service.',
    whenStuckHint: 'Sell a new package from the inspector or POS, and apply promo codes during checkout for tracked discount control.',
    steps: [
      {
        id: 'sal_loy_1',
        title: 'Publish 3–6 session Bridal, Keratin, or Facial packages',
        detail: 'Lock upfront cash flow and keep clients returning across quarters.',
      },
      {
        id: 'sal_loy_2',
        title: 'Redeem passes and points inside POS',
        detail: 'Select the client in Point of Sale to deduct a session automatically at zero extra manual math.',
        actionLabel: 'Open POS',
        targetTab: 'salon',
        verticalSubTab: 'pos',
      },
    ],
  },
  forms: {
    key: 'salon:forms',
    pageLabel: 'Digital Consultation & Consent Forms',
    headline: 'Collect signed patch tests & skin/hair declarations before treatments',
    summary:
      'Switch Submissions | Templates | Allergies. Share a form link on WhatsApp or front-desk QR code; flagged allergies sync straight to client profiles.',
    whenStuckHint: 'Use the Share QR button in the action menu for walk-in iPad/phone signing right at the chair.',
    steps: [
      {
        id: 'sal_form_1',
        title: 'Send consent links before Hair Color, Botox, or Facial bookings',
        detail: 'Clients sign from home so chair time starts cleanly with allergy protection.',
      },
      {
        id: 'sal_form_2',
        title: 'Review Flagged submissions immediately',
        detail: 'Inspect any allergy triggers on the Allergies tab before starting treatment.',
      },
    ],
  },
  services: {
    key: 'salon:services',
    pageLabel: 'Service Menu & Pricing',
    headline: 'Standardize durations, cleanup buffers, GST & stylist splits',
    summary:
      'Configure treatment categories, service durations, turnaround buffer minutes, and pricing used by Schedule, POS, and Online Booking.',
    whenStuckHint: 'Add a 5–10 minute Buffer so stylists have sanitization time between back-to-back chair bookings.',
    steps: [
      {
        id: 'sal_srv_1',
        title: 'Keep durations and buffer minutes realistic',
        detail: 'Schedule snap bands and Pipo AI availability depend on exact duration + buffer math.',
      },
      {
        id: 'sal_srv_2',
        title: 'Bundle popular treatments into Packages',
        detail: 'Turn high-margin services into recurring multi-session passes.',
        actionLabel: 'Open Loyalty & Packages',
        targetTab: 'salon',
        verticalSubTab: 'loyalty',
      },
    ],
  },
  pos: {
    key: 'salon:pos',
    pageLabel: 'Salon Point of Sale (POS)',
    headline: 'Checkout services + retail, apply packages/GST & auto-update stock',
    summary:
      'Add treatments and retail items (`All | Services | Retail`), attach stylists for commission attribution, redeem packages/loyalty/coupons, calculate 18% GST, and collect split tenders.',
    whenStuckHint: 'To close a finished chair session without re-entering items, start checkout from Schedule or load the client in POS.',
    steps: [
      {
        id: 'sal_pos_1',
        title: 'Select Client first to unlock Package Passes & Loyalty Points',
        detail: 'Choosing the client reveals prepaid credits and past formula notes automatically.',
      },
      {
        id: 'sal_pos_2',
        title: 'Verify assigned Stylist per line item for Payroll',
        detail: 'Stylist commissions calculate accurately at bill settlement for monthly Payroll.',
        actionLabel: 'Check Payroll',
        targetTab: 'salon',
        verticalSubTab: 'payroll',
      },
      {
        id: 'sal_pos_3',
        title: 'Track pending online/partial payments in Invoices',
        detail: 'Any unpaid payment links can be followed up and settled in Invoices.',
        actionLabel: 'Open Invoices',
        targetTab: 'salon',
        verticalSubTab: 'invoices',
      },
    ],
  },
  invoices: {
    key: 'salon:invoices',
    pageLabel: 'Salon Invoices & GST Ledger',
    headline: 'Audit settled bills, follow up pending payment links & download GST PDFs',
    summary:
      'Filter by Financial Year (`FY Q1–Q4`) or payment status, inspect CGST/SGST breakdowns, process refunds, and resend invoice receipts or payment links on WhatsApp.',
    whenStuckHint: 'Click the Actions checklist icon on any row to view line items, payment link status, or issue a receipt.',
    steps: [
      {
        id: 'sal_inv_1',
        title: 'Follow up Pending invoices on WhatsApp',
        detail: 'Resend payment links to clear uncollected dues at the end of the day.',
      },
      {
        id: 'sal_inv_2',
        title: 'Match vendor purchase bills in Expenses',
        detail: 'Keep incoming sales ledger clean alongside supplier GRN costs.',
        actionLabel: 'Open Expenses',
        targetTab: 'salon',
        verticalSubTab: 'expenses',
      },
    ],
  },
  expenses: {
    key: 'salon:expenses',
    pageLabel: 'Salon Expenses & Vendor Bills',
    headline: 'Track rent, utilities & auto-logged Inventory Purchase Order receipts',
    summary:
      'Log operating expenses cleanly and track supplier GRN invoices created automatically whenever a Purchase Order is marked Received in Inventory.',
    whenStuckHint: 'Filter Paid vs Pending vendor bills here rather than double-entering received Inventory PO invoices manually.',
    steps: [
      {
        id: 'sal_exp_1',
        title: 'Mark settled vendor GRN dues as Paid',
        detail: 'Keep P&L and cash outflow accurate across branches.',
      },
      {
        id: 'sal_exp_2',
        title: 'Receive pending stock via Inventory Purchase Orders',
        detail: 'Receiving a PO updates both shelf quantities and Expense records cleanly.',
        actionLabel: 'Open Inventory',
        targetTab: 'salon',
        verticalSubTab: 'inventory',
      },
    ],
  },
  staff: {
    key: 'salon:staff',
    pageLabel: 'Staff, Shifts & Commissions',
    headline: 'Manage Roster | Attendance | Commissions feeding straight into Payroll',
    summary:
      'Configure base salaries, shift timings, statutory rules, and tiered service/retail commission percentages per stylist, and monitor daily attendance clock-ins.',
    whenStuckHint: 'Verify stylist commission rules here before generating or approving monthly Payroll drafts.',
    steps: [
      {
        id: 'sal_stf_1',
        title: 'Configure Service & Retail Commission % per Stylist',
        detail: 'POS settlements automatically attribute revenue splits using these exact rules.',
      },
      {
        id: 'sal_stf_2',
        title: 'Audit Attendance before month-end settlement',
        detail: 'Review overtime, leaves, and late marks directly on the Attendance tab.',
      },
      {
        id: 'sal_stf_3',
        title: 'Review reconciled Payroll drafts',
        detail: 'Open Payroll to add manual bonuses/deductions and disburse salaries.',
        actionLabel: 'Open Payroll',
        targetTab: 'salon',
        verticalSubTab: 'payroll',
      },
    ],
  },
  payroll: {
    key: 'salon:payroll',
    pageLabel: 'Salon Payroll & Payslips',
    headline: 'Review auto-reconciled salary drafts, adjust extras & disburse',
    summary:
      'Drafts pull live base salary, Attendance days/overtime, and POS service + retail commissions automatically. You can inspect a specific stylist across all months, add manual adjustments, Approve, and mark Paid.',
    whenStuckHint: 'Need to tweak an incentive or advance deduction? Adjust line items on the Draft before clicking Approve -> Mark Paid.',
    steps: [
      {
        id: 'sal_pay_1',
        title: 'Inspect Draft payouts against POS commissions',
        detail: 'Open any Draft row to confirm service/retail totals and add bonuses or deductions.',
      },
      {
        id: 'sal_pay_2',
        title: 'Approve verified drafts before Disbursing',
        detail: 'Approval locks the shift + commission snapshot so late edits never distort payslips.',
      },
    ],
  },
  inventory: {
    key: 'salon:inventory',
    pageLabel: 'Salon Inventory & Purchase Orders',
    headline: 'Monitor Retail & Backbar stock, raise POs & receive GRN batches',
    summary:
      'Track low-stock par levels across Retail products and Professional Backbar supplies, adjust quick stock usage, and manage the full Purchase Order flow (`Draft -> Ordered -> Received`).',
    whenStuckHint: 'When supplier goods arrive, open the PO -> Receive Goods (GRN) to update batch expiry, weighted cost, stock counts, and auto-log the Expense.',
    steps: [
      {
        id: 'sal_inv_1',
        title: 'Raise Purchase Orders for Low-Stock SKUs',
        detail: 'Create a Draft PO from low-stock items and WhatsApp/send directly to your vendor.',
      },
      {
        id: 'sal_inv_2',
        title: 'Receive arrived POs via GRN (with invoice GST & batches)',
        detail: 'Updates real shelf quantity and logs the vendor bill in Expenses automatically.',
      },
      {
        id: 'sal_inv_3',
        title: 'Confirm Retail selling prices match POS',
        detail: 'Ensure retail bottles in Inventory carry active selling prices for front-desk checkout.',
        actionLabel: 'Open POS',
        targetTab: 'salon',
        verticalSubTab: 'pos',
      },
    ],
  },
};

const DENTAL_SUBTAB_GUIDES: Record<string, PageGuideEntry> = {
  dashboard: {
    key: 'dental:dashboard',
    pageLabel: 'Clinic Overview',
    headline: 'Monitor daily chair flow, lab deliverables & patient recalls',
    summary: 'Review booked operatories, pending lab crowns, unpaid bills, and 6-month recall opportunities.',
    whenStuckHint: 'Jump straight into Appointments to confirm today’s unconfirmed patients.',
    steps: [
      { id: 'den_d1', title: 'Confirm today’s unconfirmed chair appointments', detail: 'Reduce late cancellations with WhatsApp reminders.', actionLabel: 'Open Appointments', targetTab: 'dental', verticalSubTab: 'appointments' },
      { id: 'den_d2', title: 'Track pending Dental Lab cases', detail: 'Ensure crowns/aligners arrive before the scheduled fitting visit.', actionLabel: 'Open Dental Lab', targetTab: 'dental', verticalSubTab: 'lab_tracker' },
    ],
  },
  appointments: {
    key: 'dental:appointments',
    pageLabel: 'Clinic Appointments',
    headline: 'Schedule doctors/chairs & keep OPD turnarounds smooth',
    summary: 'Manage requested slots, doctor chair availability, checked-in OPD flow, and recalls.',
    whenStuckHint: 'Filter requested/booked slots first to confirm patients over WhatsApp.',
    steps: [
      { id: 'den_a1', title: 'Confirm requested & pending visits', detail: 'Send slot confirmation alerts in one click.' },
      { id: 'den_a2', title: 'Log clinical notes in Odontogram after exam', detail: 'Keep tooth charts and treatment plans synced.', actionLabel: 'Open Odontogram', targetTab: 'dental', verticalSubTab: 'odontogram' },
    ],
  },
  lab_tracker: {
    key: 'dental:lab_tracker',
    pageLabel: 'Dental Lab Orders',
    headline: 'Track crowns, implants & aligners from lab dispatch to chair fitting',
    summary: 'Monitor items sent to labs and mark Received at Clinic before patient appointments.',
    whenStuckHint: 'Check expected dates on in_fabrication orders so no patient arrives before their prosthesis.',
    steps: [
      { id: 'den_l1', title: 'Follow up overdue lab fabrications', detail: 'Update status to Received once checked by the clinic.' },
    ],
  },
  invoices: {
    key: 'dental:invoices',
    pageLabel: 'Clinic Billing & Finance',
    headline: 'Track patient payments, partial dues & insurance claims',
    summary: 'Manage settled vs pending treatment bills and follow up balances on WhatsApp.',
    whenStuckHint: 'Filter pending/partial invoices to send payment links directly to patients.',
    steps: [
      { id: 'den_i1', title: 'Settle partial or pending patient dues', detail: 'Keep collections clear before multi-sitting plans complete.' },
    ],
  },
};

const BROKER_SUBTAB_GUIDES: Record<string, PageGuideEntry> = {
  dashboard: {
    key: 'broker_os:dashboard',
    pageLabel: 'Brokerage Dashboard',
    headline: 'Track active buyer requirements, scheduled site visits & rep WhatsApp lines',
    summary: 'Monitor today’s property tours, new uncontacted leads, and active deals across your sales team.',
    whenStuckHint: 'Ensure every sales rep has connected their personal WhatsApp CoEx QR in Settings so leads auto-sync.',
    steps: [
      { id: 'brk_d1', title: 'Follow up newly submitted buyer leads', detail: 'Speed-to-lead under 5 minutes boosts site-visit conversion.', actionLabel: 'Open Clients', targetTab: 'broker_os', verticalSubTab: 'leads' },
      { id: 'brk_d2', title: 'Confirm today’s site visits & pickups', detail: 'Remind buyers on their assigned advisor WhatsApp line.', actionLabel: 'Open Visits', targetTab: 'broker_os', verticalSubTab: 'site_visits' },
    ],
  },
  leads: {
    key: 'broker_os:leads',
    pageLabel: 'Brokerage Clients & Leads',
    headline: 'Qualify buyer requirements, protect CP tags & route to sales reps',
    summary: 'Manage incoming buyer inquiries, match budgets/BHK preferences, and track rep ownership.',
    whenStuckHint: 'Assign leads cleanly or enable rep self-connect WhatsApp CoEx so every conversation stays inside your CRM.',
    steps: [
      { id: 'brk_l1', title: 'Review newly Submitted leads first', detail: 'Tag configuration/location requirements and move to Accepted.' },
      { id: 'brk_l2', title: 'Verify all sales reps linked own WhatsApp numbers', detail: 'Keep rep replies synced to your company audit trail.', actionLabel: 'Manage Team & Numbers', openSettingsSection: 'integrations' },
    ],
  },
  site_visits: {
    key: 'broker_os:site_visits',
    pageLabel: 'Site Visits & Callbacks',
    headline: 'Confirm tours, cab pickups & post-visit buyer feedback',
    summary: 'Keep upcoming visits confirmed and log immediate structured feedback right after property tours.',
    whenStuckHint: 'Update completed visits with Buyer Feedback to move hot prospects straight into Deals.',
    steps: [
      { id: 'brk_sv1', title: 'Send morning WhatsApp confirmations for today’s tours', detail: 'Prevent no-shows and confirm pickup locations early.' },
      { id: 'brk_sv2', title: 'Convert Ready for Offer tours into Deals', detail: 'Track token payments and brokerage slabs cleanly.', actionLabel: 'Open Deals', targetTab: 'broker_os', verticalSubTab: 'deals' },
    ],
  },
};

const DEVELOPER_SUBTAB_GUIDES: Record<string, PageGuideEntry> = {
  dashboard: {
    key: 'developer_os:dashboard',
    pageLabel: 'Developer Overview',
    headline: 'Track unit inventory, construction milestones, site tours & CP payouts',
    summary: 'Unify project inventory, site visit pipeline, demand letters, and Channel Partner registrations.',
    whenStuckHint: 'Use Projects to drill into tower/unit availability and Site Visits for buyer walk-ins.',
    steps: [
      { id: 'dev_d1', title: 'Review Delayed construction milestones', detail: 'Align demand schedules and buyer updates when build stages shift.', actionLabel: 'Open Construction', targetTab: 'developer_os', verticalSubTab: 'construction' },
      { id: 'dev_d2', title: 'Confirm upcoming buyer site visits', detail: 'Dispatch project brochure & location pin cleanly on WhatsApp.', actionLabel: 'Open Site Visits', targetTab: 'developer_os', verticalSubTab: 'site_visits' },
    ],
  },
  construction: {
    key: 'developer_os:construction',
    pageLabel: 'Construction Milestones',
    headline: 'Track build progress & sync completion updates to buyer demands',
    summary: 'Keep tower slab milestones updated so billing demands and buyer WhatsApp notifications stay accurate.',
    whenStuckHint: 'Flag Delayed stages promptly and notify booked allottees smoothly.',
    steps: [
      { id: 'dev_c1', title: 'Update Delayed or In Progress stages', detail: 'Keep project timelines transparent for sales & escrow teams.' },
    ],
  },
};

const WEDDING_SUBTAB_GUIDES: Record<string, PageGuideEntry> = {
  dashboard: {
    key: 'wedding_os:dashboard',
    pageLabel: 'Wedding Cockpit',
    headline: 'Monitor split RSVPs, Room Visibility, reply triage & branded CoEx sender',
    summary: 'Manage multiple weddings cleanly: invite hosts to link their own WhatsApp Name/DP via CoEx QR, reveal hotel rooms when ready, and triage guest voice notes.',
    whenStuckHint: 'Open Connectors to connect a couple’s own WhatsApp Business App QR or invite the Family Host directly.',
    steps: [
      { id: 'wed_d1', title: 'Triage waiting WhatsApp guest replies', detail: 'Apply RSVPs and travel updates directly from Reply Triage or Chats.', targetTab: 'chats', actionLabel: 'Open Reply Inbox' },
      { id: 'wed_d2', title: 'Connect Couple / Host WhatsApp via Meta v5 QR', detail: 'Use their real WhatsApp Name & DP for automated invites and ceremony nudges.', targetTab: 'connectors', actionLabel: 'Open Connectors' },
    ],
  },
  rooms: {
    key: 'wedding_os:rooms',
    pageLabel: 'Hospitality Rooms & Visibility',
    headline: 'Allocate hotel suites quietly in Draft before making them visible to guests',
    summary: 'Keep VIP room assignments hidden from guests until check-in timing is final, then publish live to guest portals.',
    whenStuckHint: 'Rooms in draft_assigned are visible to planners & hosts, and hidden from guests until Visible to Guests is turned on.',
    steps: [
      { id: 'wed_r1', title: 'Make assigned rooms visible to guests before arrivals', detail: 'Guests see their wing/room number smoothly once rooms are marked Visible to Guests.' },
    ],
  },
  triage: {
    key: 'wedding_os:triage',
    pageLabel: 'Guest Reply Triage',
    headline: 'Review inbound voice notes & text replies to update family RSVPs',
    summary: 'Confirm dietary counts, pickup batches, and undecided RSVPs directly from guest WhatsApp messages.',
    whenStuckHint: 'Link unlinked guest phone numbers to their Household record so every reply syncs cleanly.',
    steps: [
      { id: 'wed_t1', title: 'Resolve unread audio and text replies', detail: 'Keep guest headcounts exact for catering and airport pickups.' },
    ],
  },
};

export function resolvePageGuidance(params: {
  activeTab: TabType | string;
  activeVertical?: string;
  currentSubTab?: string;
}): PageGuideEntry {
  const { activeTab, activeVertical = 'general', currentSubTab = 'dashboard' } = params;
  const tab = String(activeTab || '');

  if (tab === 'salon' || (tab === 'suggestions' && activeVertical === 'salon')) {
    return SALON_SUBTAB_GUIDES[currentSubTab] || SALON_SUBTAB_GUIDES.dashboard;
  }
  if (tab === 'dental' || (tab === 'suggestions' && activeVertical === 'dental')) {
    return DENTAL_SUBTAB_GUIDES[currentSubTab] || DENTAL_SUBTAB_GUIDES.dashboard;
  }
  if (tab === 'broker_os' || tab === 'real_estate' || (tab === 'suggestions' && (activeVertical === 'broker_os' || activeVertical === 'real_estate'))) {
    return BROKER_SUBTAB_GUIDES[currentSubTab] || BROKER_SUBTAB_GUIDES.dashboard;
  }
  if (tab === 'developer_os' || (tab === 'suggestions' && activeVertical === 'developer_os')) {
    return DEVELOPER_SUBTAB_GUIDES[currentSubTab] || DEVELOPER_SUBTAB_GUIDES.dashboard;
  }
  if (tab === 'wedding_os' || (tab === 'suggestions' && activeVertical === 'wedding_os')) {
    return WEDDING_SUBTAB_GUIDES[currentSubTab] || WEDDING_SUBTAB_GUIDES.dashboard;
  }

  if (CORE_PAGE_GUIDES[tab]) {
    return CORE_PAGE_GUIDES[tab];
  }

  // Fallback by vertical when standing on Suggestions tab itself
  if (activeVertical === 'salon') return SALON_SUBTAB_GUIDES[currentSubTab] || SALON_SUBTAB_GUIDES.dashboard;
  if (activeVertical === 'dental') return DENTAL_SUBTAB_GUIDES[currentSubTab] || DENTAL_SUBTAB_GUIDES.dashboard;
  if (activeVertical === 'broker_os' || activeVertical === 'real_estate') return BROKER_SUBTAB_GUIDES.dashboard;
  if (activeVertical === 'developer_os') return DEVELOPER_SUBTAB_GUIDES.dashboard;
  if (activeVertical === 'wedding_os') return WEDDING_SUBTAB_GUIDES.dashboard;
  return CORE_PAGE_GUIDES.chats;
}
