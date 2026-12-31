import type { TabType } from '@/types';
import type { PageGuideEntry } from '@/components/suggestions/pageGuidanceCatalog';

const WEDDING_CORE_GUIDES: Record<string, PageGuideEntry> = {
  chats: {
    key: 'wedding_core:chats',
    pageLabel: 'WhatsApp Chats',
    headline: 'Reply to families inside 24h & assign shared-WABA threads',
    summary:
      'Every inbound guest message opens a 24-hour free service window. Apply Confirmed, Pending, or Declined RSVPs directly, switch any thread between Pipo 24x7 and Human permanently, and resolve unknown inquiries.',
    whenStuckHint:
      'If a guest phone matches multiple active weddings on the same agency WABA, pick the right celebration in the Needs Wedding Tag banner.',
    steps: [
      {
        id: 'wed_guide_chats_1',
        title: 'Assign Needs Wedding Tag threads first',
        detail: 'Tag shared-number replies to the exact wedding so family notes and RSVPs sync accurately.',
      },
      {
        id: 'wed_guide_chats_2',
        title: 'Use Pipo 24x7 or permanent Human handoff',
        detail: 'Toggle a family thread to Human whenever your concierge desk takes over personally.',
      },
      {
        id: 'wed_guide_chats_3',
        title: 'Apply official RSVP states cleanly',
        detail: 'Select Confirmed, Pending, or Declined right from the family drawer without losing meal counts.',
      },
    ],
  },
  broadcast: {
    key: 'wedding_core:broadcast',
    pageLabel: 'Broadcast Studio',
    headline: 'Preview deduplicated family counts before sending reminders',
    summary:
      'Filter by RSVP status, bride/groom side, ceremony, or invite group, preview exact deduplicated phone counts in venue timezone, and confirm before dispatch.',
    whenStuckHint:
      'Dry-run previews automatically reset whenever you edit filters, template body, or schedule time so counts are never stale.',
    steps: [
      {
        id: 'wed_guide_bc_1',
        title: 'Run Preview Recipients before queuing',
        detail: 'Verify deduplicated families, max 8 phones per family, and skipped opt-outs.',
      },
      {
        id: 'wed_guide_bc_2',
        title: 'Respect venue timezone quiet hours',
        detail: 'Schedule ceremony nudges during daytime in the wedding venue timezone.',
      },
      {
        id: 'wed_guide_bc_3',
        title: 'Review delivery funnel under Campaigns',
        detail: 'Track sent, delivered, and read counts or re-target pending families.',
      },
    ],
  },
  contacts: {
    key: 'wedding_core:contacts',
    pageLabel: 'Agency Contacts Directory',
    headline: 'Clean imported guest lists & promote families into a wedding',
    summary:
      'Maintain an agency-wide directory from CSV, Excel, or vCard imports, deduplicate shared family phones with AI Fuzzy Contact Cleaner, and promote ready contacts into any celebration.',
    whenStuckHint:
      'Use Sub-Tags and Side defaults before bulk promoting so Function Groups and catering reports work automatically.',
    steps: [
      {
        id: 'wed_guide_ct_1',
        title: 'Import or add guest contacts',
        detail: 'Upload spreadsheets or vCards with side, city origin, and family tags.',
      },
      {
        id: 'wed_guide_ct_2',
        title: 'Run AI Fuzzy Contact Cleaner before promoting',
        detail: 'Review suggested phone fixes and shared-household merges before applying.',
      },
      {
        id: 'wed_guide_ct_3',
        title: 'Select filtered Ready contacts to promote',
        detail: 'Choose an active wedding and Function Group to create household portals in one batch.',
      },
    ],
  },
  templates: {
    key: 'wedding_core:templates',
    pageLabel: 'WhatsApp Templates',
    headline: 'Attach your Wedding Invite Cover & sync Meta approvals',
    summary:
      'Craft Utility and Marketing WhatsApp templates under 1,024 characters, pull your active wedding invite cover in one click, and sync live approval statuses with Meta.',
    whenStuckHint:
      'Ensure any placeholders like {{1}} or {{household_name}} are balanced and preview how your invite cover looks on WhatsApp.',
    steps: [
      {
        id: 'wed_guide_tpl_1',
        title: 'Pull cover art with Use Wedding Invite Cover',
        detail: 'Automatically attaches your active wedding video poster, slide 1, or theme cover.',
        targetTab: 'wedding_os',
        weddingSubTab: 'theme_design',
        actionLabel: 'Open Theme Studio',
      },
      {
        id: 'wed_guide_tpl_2',
        title: 'Keep copy concise under 1,024 characters',
        detail: 'Verify live variable substitution and interactive button labels in the WhatsApp preview.',
      },
      {
        id: 'wed_guide_tpl_3',
        title: 'Sync status before broadcasting',
        detail: 'Click Sync with Meta so newly approved templates become ready for Broadcast.',
      },
    ],
  },
  connectors: {
    key: 'wedding_core:connectors',
    pageLabel: 'WhatsApp Connectors',
    headline: 'Manage Base WABA, Pool SIMs & Host CoEx v27.0 connections',
    summary:
      'Choose whether a celebration sends from your Agency WABA, a dedicated Pool SIM, or the Host family’s own WhatsApp Business App via Meta CoEx.',
    whenStuckHint:
      'For CoEx lines, complete the 4 pre-flight checks and monitor the 13-day heartbeat so Meta stays connected.',
    steps: [
      {
        id: 'wed_guide_conn_1',
        title: 'Confirm Brand Name & default Agency WABA',
        detail: 'Verify display phone number, portfolio limit, and monthly free service replies.',
      },
      {
        id: 'wed_guide_conn_2',
        title: 'Complete Host CoEx pre-flight before linking QR',
        detail: 'Ensure CoEx pacing stays within 15 messages/sec and heartbeat stays green.',
      },
      {
        id: 'wed_guide_conn_3',
        title: 'Test templates & broadcasts with connected sender',
        detail: 'Jump straight to Templates or Broadcast once status shows Connected.',
        targetTab: 'broadcast',
        actionLabel: 'Open Broadcast',
      },
    ],
  },
  automation: {
    key: 'wedding_core:automation',
    pageLabel: 'Visual Automate Studio',
    headline: 'Design DAG hospitality flows & manage Quick Rules',
    summary:
      'Build visual multi-step WhatsApp workflows for RSVPs, missing tickets, ceremony briefings, room reveals, and vendor snapshots — with cycle, SSRF, and dry-run checks built in.',
    whenStuckHint:
      'Open Library to browse Quick Rules and Starter Flows, or run Validate + Test Run before activating a workflow live.',
    steps: [
      {
        id: 'wed_guide_auto_1',
        title: 'Pick a Starter Flow or Quick Rule in Library',
        detail: 'Customize trigger timing, audience filters, and quiet hours per wedding.',
      },
      {
        id: 'wed_guide_auto_2',
        title: 'Validate graph & inspect node traces',
        detail: 'Catch missing ceremony scopes or cycles before saving, then preview execution in Events.',
      },
      {
        id: 'wed_guide_auto_3',
        title: 'Use 2-tap port connect on touch screens',
        detail: 'Tap an output port then tap a target input port to wire branches without dragging.',
      },
    ],
  },
  suggestions: {
    key: 'wedding_core:suggestions',
    pageLabel: 'Next Steps',
    headline: 'Follow prioritized readiness actions for this celebration',
    summary:
      'See live hospitality blockers for the active wedding — pending RSVPs, unassigned Domestic & NRI rooms, missing pickup details, and WhatsApp sender health.',
    whenStuckHint: 'Switch the active wedding in All Weddings to inspect per-celebration checklists.',
    steps: [
      {
        id: 'wed_guide_sug_1',
        title: 'Resolve high-priority hospitality blockers first',
        detail: 'Jump straight into pending replies, hidden room drafts, or undecided families.',
      },
    ],
  },
  profile: {
    key: 'wedding_core:profile',
    pageLabel: 'Planner Profile & Preferences',
    headline: 'Manage your planner account, appearance, and workspace settings',
    summary: 'Switch Dark or Light theme, open agency governance settings, or manage your session cleanly.',
    whenStuckHint: 'Use All Settings to update agency branding, catalogs, WABA limits, or team access.',
    steps: [
      {
        id: 'wed_guide_prof_1',
        title: 'Configure agency defaults in Settings',
        detail: 'Keep catering presets, operational timings, and sender defaults aligned across weddings.',
        openSettingsSection: 'billing',
        actionLabel: 'Open Settings',
      },
    ],
  },
};

const WEDDING_SUBTAB_GUIDES: Record<string, PageGuideEntry> = {
  dashboard: {
    key: 'wedding_os:dashboard',
    pageLabel: 'Wedding Cockpit',
    headline: 'Track live RSVPs, catering plates, rooms, arrivals & guest issues',
    summary:
      'Keep full visibility over split ceremony attendance, Jain/Pure-Veg counts, room reveals, and airport shuttles from a single cockpit.',
    whenStuckHint:
      'Click Nudge Pending Families on the Inbox widget to launch Broadcast pre-filtered to undecided households.',
    steps: [
      {
        id: 'wed_d1',
        title: 'Review unread WhatsApp replies in Chats',
        detail: 'Respond inside the 24h free window and update family RSVP cards.',
        targetTab: 'chats',
        actionLabel: 'Open Chats',
      },
      {
        id: 'wed_d2',
        title: 'Verify WhatsApp sender & CoEx health',
        detail: 'Check monthly service-reply usage and active wedding sender status in Connectors.',
        targetTab: 'connectors',
        actionLabel: 'Open Connectors',
      },
      {
        id: 'wed_d3',
        title: 'Keep Setup Checklist & Guest Issues green',
        detail: 'Clear open guest issues and finish Design & Preview before launch.',
        targetTab: 'wedding_os',
        weddingSubTab: 'theme_design',
        actionLabel: 'Open Design & Preview',
      },
    ],
  },
  weddings: {
    key: 'wedding_os:weddings',
    pageLabel: 'All Weddings',
    headline: 'Create, switch, and track celebrations across their full lifecycle',
    summary: 'Switch active wedding context, filter by Live, Upcoming, or Completed, and monitor event credits.',
    whenStuckHint: 'Select any celebration card or row to scope all Operations, Invitation, and Broadcast tools.',
    steps: [
      {
        id: 'wed_w1',
        title: 'Configure venue timezone & catering defaults',
        detail: 'Ensure venueTimezone and dietary presets are set before scheduling broadcasts.',
      },
    ],
  },
  ceremonies: {
    key: 'wedding_os:ceremonies',
    pageLabel: 'Ceremonies',
    headline: 'Schedule rituals, manage live delays, and share read-only caterer counts',
    summary:
      'Create public or invite-only ceremonies, adjust live timings or backup venues inline, and copy zero-PII caterer manifest links.',
    whenStuckHint: 'Use Quick Live Actions on any ceremony card to publish a delay or swap to a backup venue with WhatsApp confirmation.',
    steps: [
      {
        id: 'wed_c1',
        title: 'Verify timings & dress codes per ceremony',
        detail: 'Keep end times after start times in the wedding venue timezone.',
      },
      {
        id: 'wed_c2',
        title: 'Share read-only Caterer Link',
        detail: 'Let catering heads view live Pure Veg, Jain, and Chauvihar counts without guest PII.',
      },
    ],
  },
  households: {
    key: 'wedding_os:households',
    pageLabel: 'Households & CSV',
    headline: 'Manage guest families, OCR travel & IDs, walk-ins, and split RSVPs',
    summary:
      'Import CSV/XLSX guest rosters, review AI-extracted tickets and masked domestic ID proofs, and record on-spot walk-in additions.',
    whenStuckHint: 'Use the Sample Sheet template to import structured family groups and RSVP details cleanly.',
    steps: [
      {
        id: 'wed_h1',
        title: 'Review OCR Queue & masked ID uploads',
        detail: 'Approve extracted flight/train legs into Pickup scheduling.',
      },
      {
        id: 'wed_h2',
        title: 'Send targeted RSVP nudges to pending families',
        detail: 'Filter undecided households and nudge them through Broadcast Studio.',
        targetTab: 'broadcast',
        actionLabel: 'Open Broadcast',
      },
    ],
  },
  rooms: {
    key: 'wedding_os:rooms',
    pageLabel: 'Rooms & Keys',
    headline: 'Allocate rooms, track Welcome Hampers & share Hospitality Desk links',
    summary:
      'Assign Domestic and NRI families directly to hotel rooms, track Welcome Hampers and key handovers, and share read-only Hospitality Desk check-in links.',
    whenStuckHint:
      'Assigned rooms sync immediately to guest portals and your Hospitality Desk link without a manual reveal step.',
    steps: [
      {
        id: 'wed_r1',
        title: 'Assign unallocated stay-needing households',
        detail: 'Filter pending rooms needing suites and verify extra bed counts.',
      },
      {
        id: 'wed_r2',
        title: 'Confirm Welcome Hampers & share Hospitality Desk link',
        detail: 'Track hamper stages and enable the top-right Hospitality Desk Link for hotel staff.',
      },
    ],
  },
  pickups: {
    key: 'wedding_os:pickups',
    pageLabel: 'Pickups & Vehicles',
    headline: 'Cluster airport & station arrivals into coordinated vehicle batches',
    summary:
      'Group flight and rail legs by arrival time in venue timezone, assign drivers, monitor capacity warnings, and export printable CSV dispatch sheets.',
    whenStuckHint: 'Watch vehicle capacity warnings when adding large joint families to a batch.',
    steps: [
      {
        id: 'wed_p1',
        title: 'Group unassigned arrivals into shuttle batches',
        detail: 'Match flight/train arrival times so drivers are dispatched smoothly.',
      },
      {
        id: 'wed_p2',
        title: 'Export Driver Sheet CSV before airport runs',
        detail: 'Download clean formula-safe pickup manifests for hotel transport teams.',
      },
    ],
  },
  theme_design: {
    key: 'wedding_os:theme_design',
    pageLabel: 'Design & Preview',
    headline: 'Curate Video, Image Deck, or Royal Web Theme invites & Couple Story',
    summary:
      'Choose a 3-mode invite hero experience, customize family-group cover overrides, verify contrast, and curate the Couple Story & Family Tree.',
    whenStuckHint: 'Once you publish an invite cover or video poster, pull it directly into WhatsApp Templates with 1 click.',
    steps: [
      {
        id: 'wed_td1',
        title: 'Upload Video, Image Deck, or Web Theme cover',
        detail: 'Preview exact mobile layout across guest groups before publishing.',
      },
      {
        id: 'wed_td2',
        title: 'Reuse artwork in WhatsApp Templates',
        detail: 'Click Use Wedding Invite Cover inside Templates for consistent branding.',
        targetTab: 'templates',
        actionLabel: 'Open Templates',
      },
    ],
  },
  wedding_setup: {
    key: 'wedding_os:wedding_setup',
    pageLabel: 'RSVP & Rules',
    headline: 'Configure RSVP fields, meal preferences, function groups & ID privacy',
    summary:
      'Customize guest registration questions, dietary toggles, ceremony function groups, hospitality helpdesk contacts, and Guest ID retention window.',
    whenStuckHint: 'To switch WhatsApp senders or link Host CoEx, open Connectors from the top communication bar.',
    steps: [
      {
        id: 'wed_ws1',
        title: 'Verify RSVP fields & dietary options',
        detail: 'Keep Jain, Chauvihar, and allergen fields aligned with your caterer setup.',
      },
      {
        id: 'wed_ws2',
        title: 'Review Support & ID Retention settings',
        detail: 'Set Domestic & NRI ID proof requirements and post-event auto-purge days.',
      },
    ],
  },
  team_hosts: {
    key: 'wedding_os:team_hosts',
    pageLabel: 'Host Portal',
    headline: 'Invite family hosts, set 21 view-only permissions & share Host Lounge',
    summary:
      'Authorize Bride & Groom parents with optional side isolation, customize fine-grained view permissions, and share 72h WhatsApp magic links.',
    whenStuckHint: 'Use Preview as Host anytime to inspect exactly what parents see with side isolation active.',
    steps: [
      {
        id: 'wed_th1',
        title: 'Authorize Family Hosts & side scope',
        detail: 'Add parent contacts and verify Hide Pending Guest Names if desired.',
      },
      {
        id: 'wed_th2',
        title: 'Set Host Lounge support contacts',
        detail: 'Ensure the Host Support Directory lists your lead coordinator phone.',
      },
    ],
  },
};

export function resolveWeddingPageGuidance(params: {
  activeTab: TabType | string;
  currentSubTab?: string;
}): PageGuideEntry {
  const tab = String(params.activeTab || '').trim();
  const sub = String(params.currentSubTab || 'dashboard').trim();

  if (tab === 'wedding_os') {
    if (sub === 'contacts') return WEDDING_CORE_GUIDES.contacts;
    return WEDDING_SUBTAB_GUIDES[sub] || WEDDING_SUBTAB_GUIDES.dashboard;
  }

  if (WEDDING_CORE_GUIDES[tab]) {
    return WEDDING_CORE_GUIDES[tab];
  }

  return WEDDING_SUBTAB_GUIDES[sub] || WEDDING_SUBTAB_GUIDES.dashboard;
}
