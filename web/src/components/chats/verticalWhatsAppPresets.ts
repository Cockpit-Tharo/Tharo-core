import { IndustryVerticalId } from '@/config/verticals/types';

export interface BroadcastPresetItem {
  id: string;
  label: string;
  title: string;
  tags: string[];
  category: 'UTILITY' | 'MARKETING';
  inactiveDays?: string;
}

export interface WhatsAppPreviewSample {
  name: string;
  phone: string;
  doctor: string;
  date: string;
  treatment: string;
  dueBalance: string;
}

export interface VerticalWhatsAppProfile {
  vertical: IndustryVerticalId;
  osDisplayName: string;
  contactNoun: string;
  emptyChatHeading: string;
  emptyChatDescription: string;
  staffRoleLabel: string;
  sampleStaffName: string;
  ltvLabel: string;
  sampleLtv: string;
  noteVisibilityHint: string;
  defaultOrgFallback: string;
  templateTestPresets: Record<string, { label: string; values: string[] }>;
  broadcastPresets: BroadcastPresetItem[];
  previewSamples: WhatsAppPreviewSample[];
}

const PROFILES: Record<string, VerticalWhatsAppProfile> = {
  dental: {
    vertical: 'dental',
    osDisplayName: 'Clinic OS',
    contactNoun: 'Patient',
    emptyChatHeading: 'Select a Patient Conversation',
    emptyChatDescription:
      'Choose a patient thread on the left to review history, write internal staff notes, or book an appointment.',
    staffRoleLabel: 'Assigned Specialist',
    sampleStaffName: 'Dr. Aryan Mehta',
    ltvLabel: 'Patient Lifetime Value',
    sampleLtv: '₹14,500.00',
    noteVisibilityHint: 'Private team note (visible to clinic staff only)',
    defaultOrgFallback: 'Tharo Dental Studio',
    templateTestPresets: {
      dental_recall: {
        label: 'Hygiene Recall',
        values: ['Amit Patel', 'Tomorrow at 11:30 AM', 'Dr. Saachi Sharma', 'Dental Care Desk'],
      },
      billing_invoice: {
        label: 'Billing Receipt',
        values: ['Priya Shah', '₹2,450', 'INV-2026-881', 'Accounts Desk'],
      },
      post_treatment: {
        label: 'Care Follow-up',
        values: ['Rajesh Kumar', 'Root Canal Therapy', '20% Courtesy Saving', 'Clinic Desk'],
      },
      auth_otp: {
        label: 'Auth OTP',
        values: ['849201', '10 minutes'],
      },
    },
    broadcastPresets: [
      {
        id: 'hygiene_recall',
        label: '6-Mo Hygiene Recall',
        title: '6-Month Dental Hygiene Recall',
        tags: ['recall-due', 'treated'],
        category: 'MARKETING',
        inactiveDays: '180',
      },
      {
        id: 'aligners_offer',
        label: 'Aligners & Smile Offer',
        title: 'Smile Makeover & Aligners Privilege',
        tags: ['inquiries', 'cosmetic'],
        category: 'MARKETING',
      },
      {
        id: 'inactive_recall',
        label: 'VIP Inactive Recall',
        title: 'VIP Patient Re-Engagement',
        tags: ['vip'],
        category: 'MARKETING',
        inactiveDays: '45',
      },
      {
        id: 'pending_ledger',
        label: 'Pending Balance Nudge',
        title: 'Treatment Statement Reminder',
        tags: ['billing-due'],
        category: 'UTILITY',
      },
    ],
    previewSamples: [
      {
        name: 'Ananya Sharma',
        phone: '+91 98201 12345',
        doctor: 'Dr. Saachi Sharma',
        date: 'Tomorrow at 11:30 AM',
        treatment: 'Dental Hygiene & Scaling',
        dueBalance: '₹850',
      },
      {
        name: 'Rahul Verma',
        phone: '+91 98202 23456',
        doctor: 'Dr. Vikram Seth',
        date: 'Friday at 4:00 PM',
        treatment: 'Clear Aligners Consultation',
        dueBalance: '₹0',
      },
      {
        name: 'Priya Mehta',
        phone: '+91 98203 34567',
        doctor: 'Dr. Saachi Sharma',
        date: 'Saturday at 10:00 AM',
        treatment: 'Ceramic Crown Follow-up',
        dueBalance: '₹1,200',
      },
    ],
  },
  salon: {
    vertical: 'salon',
    osDisplayName: 'Salon OS',
    contactNoun: 'Client',
    emptyChatHeading: 'Select a Client Conversation',
    emptyChatDescription:
      'Choose a client thread on the left to review service history, write stylist notes, or schedule a chair slot.',
    staffRoleLabel: 'Assigned Stylist',
    sampleStaffName: 'Ananya Deshmukh',
    ltvLabel: 'Client Spend (LTV)',
    sampleLtv: '₹22,800.00',
    noteVisibilityHint: 'Private team note (visible to salon team only)',
    defaultOrgFallback: 'Tharo Salon & Spa',
    templateTestPresets: {
      bridal_booking: {
        label: 'Chair Booking',
        values: ['Kavita Sundaram', 'Tomorrow at 12:00 PM', 'Ananya (Lead Stylist)', 'Tharo Salon Desk'],
      },
      membership_renew: {
        label: 'Membership Credit',
        values: ['Meera Patel', '₹4,500', 'PASS-GLOW-04', 'Concierge Desk'],
      },
      post_color: {
        label: 'Aftercare Tip',
        values: ['Sneha Nair', 'Keratin & Gloss Spa', '15% Member Privilege', 'Salon Concierge'],
      },
      auth_otp: {
        label: 'Check-In OTP',
        values: ['492018', '10 minutes'],
      },
    },
    broadcastPresets: [
      {
        id: 'pending_payment_t4h',
        label: 'T+4h Pending Payment Recovery',
        title: 'Pending Payment Recovery (T+4h)',
        tags: ['pending-payment'],
        category: 'UTILITY',
      },
      {
        id: 'post_visit_review_t2h',
        label: 'T+2h Post-Visit Review & Rebooking',
        title: 'Post-Visit Review & Rebooking (T+2h)',
        tags: ['post-visit'],
        category: 'UTILITY',
      },
      {
        id: 'unbilled_pos_recovery',
        label: 'Unbilled POS Recovery',
        title: 'Unbilled Completed Visits POS Recovery',
        tags: ['Unbilled POS Recovery'],
        category: 'UTILITY',
      },
      {
        id: 'vip_spa',
        label: 'VIP Membership Renewal',
        title: 'VIP Salon Membership Credit Reminder',
        tags: ['vip', 'membership'],
        category: 'UTILITY',
      },
      {
        id: 'keratin_season',
        label: 'Keratin & Gloss Privilege',
        title: 'Seasonal Hair Spa & Keratin Privilege',
        tags: ['hair-care', 'inquiries'],
        category: 'MARKETING',
      },
      {
        id: 'winback_45',
        label: 'Win-Back (45d+)',
        title: 'We Miss You — Priority Chair Invitation',
        tags: ['regular'],
        category: 'MARKETING',
        inactiveDays: '45',
      },
      {
        id: 'bridal_consult',
        label: 'Bridal Trial Openings',
        title: 'Bridal & Editorial Trial Slots Open',
        tags: ['bridal'],
        category: 'MARKETING',
      },
    ],
    previewSamples: [
      {
        name: 'Kavita Sundaram',
        phone: '+91 98201 11223',
        doctor: 'Ananya Deshmukh',
        date: 'Tomorrow at 12:30 PM',
        treatment: 'French Balayage & Gloss',
        dueBalance: '₹0',
      },
      {
        name: 'Meera Patel',
        phone: '+91 98765 88990',
        doctor: 'Riya Kulkarni',
        date: 'Thursday at 3:00 PM',
        treatment: 'Hydra-Oxygen Facial',
        dueBalance: '₹1,500',
      },
      {
        name: 'Dr. Sneha Nair',
        phone: '+91 98450 77889',
        doctor: 'Kabir Malhotra',
        date: 'Saturday at 5:30 PM',
        treatment: 'Keratin Smooth Ritual',
        dueBalance: '₹0',
      },
    ],
  },
  developer_os: {
    vertical: 'developer_os',
    osDisplayName: 'Developer OS',
    contactNoun: 'Buyer',
    emptyChatHeading: 'Select a Buyer Conversation',
    emptyChatDescription:
      'Choose an allottee or inquiry thread on the left to share unit floorplans, log internal sales notes, or book a site visit.',
    staffRoleLabel: 'Relationship Manager',
    sampleStaffName: 'Rohan Kapoor',
    ltvLabel: 'Booking Value',
    sampleLtv: '₹2.40 Cr',
    noteVisibilityHint: 'Private sales note (visible to developer team only)',
    defaultOrgFallback: 'Skyline Residences Desk',
    templateTestPresets: {
      site_visit: {
        label: 'Site Visit',
        values: ['Siddharth Rao', 'Saturday at 11:00 AM', 'Skyline Elysium Wing B', 'Rohan Kapoor'],
      },
      demand_note: {
        label: 'Slab Demand Note',
        values: ['Neha Singhania', '₹12,50,000', 'DM-2026-409', 'Accounts & Allotments'],
      },
      rera_launch: {
        label: 'Phase Launch',
        values: ['Arjun Deshpande', 'Tower C Sky Residences', 'Pre-Allotment Priority', 'Sales Gallery'],
      },
      auth_otp: {
        label: 'Portal OTP',
        values: ['710394', '10 minutes'],
      },
    },
    broadcastPresets: [
      {
        id: 'site_visit_weekend',
        label: 'Weekend Site Visit Drive',
        title: 'Experience Center & Mock Flat Open House',
        tags: ['hot-lead', 'site-visit'],
        category: 'MARKETING',
      },
      {
        id: 'construction_milestone',
        label: 'Slab Completion Update',
        title: 'Tower B Podium Slab Milestone Notice',
        tags: ['allottee', 'booked'],
        category: 'UTILITY',
      },
      {
        id: 'dormant_nri',
        label: 'Dormant Investor Recall',
        title: 'Tower C Corner Inventory Release',
        tags: ['nri', 'investor'],
        category: 'MARKETING',
        inactiveDays: '30',
      },
      {
        id: 'cp_briefing',
        label: 'Channel Partner Briefing',
        title: 'Broker & CP Mandate Rate Revision Brief',
        tags: ['channel-partner'],
        category: 'UTILITY',
      },
    ],
    previewSamples: [
      {
        name: 'Siddharth Rao',
        phone: '+91 98204 55110',
        doctor: 'Rohan Kapoor',
        date: 'Saturday at 11:00 AM',
        treatment: '3 BHK Sea-Facing Unit • Wing B',
        dueBalance: '₹4,50,000',
      },
      {
        name: 'Neha Singhania',
        phone: '+91 98190 33210',
        doctor: 'Vikram Singhania',
        date: 'Sunday at 4:30 PM',
        treatment: '4 BHK Duplex Penthouse',
        dueBalance: '₹0',
      },
      {
        name: 'Arjun Deshpande',
        phone: '+91 98211 90876',
        doctor: 'Rohan Kapoor',
        date: 'Monday at 12:00 PM',
        treatment: 'Commercial Boutique Office',
        dueBalance: '₹2,00,000',
      },
    ],
  },
  broker_os: {
    vertical: 'broker_os',
    osDisplayName: 'Channel Partner OS',
    contactNoun: 'Client',
    emptyChatHeading: 'Select a Buyer or Owner Thread',
    emptyChatDescription:
      'Choose a client conversation on the left to dispatch curated property decks, log private advisor notes, or schedule a viewing.',
    staffRoleLabel: 'Mandate Advisor',
    sampleStaffName: 'Vikram Khanna',
    ltvLabel: 'Target Deal Budget',
    sampleLtv: '₹3.75 Cr',
    noteVisibilityHint: 'Private brokerage note (visible to advisors only)',
    defaultOrgFallback: 'Tharo Advisory & mandates',
    templateTestPresets: {
      viewing_confirm: {
        label: 'Property Viewing',
        values: ['Rhea Kapoor', 'Tomorrow at 5:00 PM', 'Bandra West Sea Breeze Apt', 'Vikram Khanna'],
      },
      offer_update: {
        label: 'Mandate Token',
        values: ['Karan Malhotra', '₹5,00,000', 'MND-882', 'Transaction Desk'],
      },
      shortlist_drop: {
        label: 'Shortlist Drop',
        values: ['Pooja Hegde', '3 Matched Worli Listings', 'Private Key Access', 'Brokerage Desk'],
      },
      auth_otp: {
        label: 'Deal Room OTP',
        values: ['318502', '10 minutes'],
      },
    },
    broadcastPresets: [
      {
        id: 'exclusive_mandate',
        label: 'Off-Market Resale Drop',
        title: 'Exclusive Off-Market Bandra & Worli Collection',
        tags: ['buyer', 'hnwi'],
        category: 'MARKETING',
      },
      {
        id: 'rental_renewal',
        label: 'Lease Renewal Check-In',
        title: 'Upcoming 11-Month Lease Lock-In Review',
        tags: ['tenant', 'lease-due'],
        category: 'UTILITY',
      },
      {
        id: 'dormant_buyers',
        label: 'Dormant Buyers (30d+)',
        title: 'New Price-Adjusted Listings Match Your Brief',
        tags: ['active-buyer'],
        category: 'MARKETING',
        inactiveDays: '30',
      },
      {
        id: 'viewing_schedule',
        label: 'Weekend Guided Tour',
        title: 'Saturday Curated Property Tour Slots',
        tags: ['viewing-due'],
        category: 'UTILITY',
      },
    ],
    previewSamples: [
      {
        name: 'Rhea Kapoor',
        phone: '+91 98205 66771',
        doctor: 'Vikram Khanna',
        date: 'Tomorrow at 5:00 PM',
        treatment: '3 BHK Sea Breeze Residence',
        dueBalance: '₹0',
      },
      {
        name: 'Karan Malhotra',
        phone: '+91 98330 44112',
        doctor: 'Rajesh Nair',
        date: 'Saturday at 11:30 AM',
        treatment: 'Worli Sea Face Furnished Suite',
        dueBalance: '₹1,25,000',
      },
      {
        name: 'Aditi Rao',
        phone: '+91 98209 77812',
        doctor: 'Vikram Khanna',
        date: 'Sunday at 3:00 PM',
        treatment: 'Lower Parel Commercial Floor',
        dueBalance: '₹0',
      },
    ],
  },
  wedding_os: {
    vertical: 'wedding_os',
    osDisplayName: 'Event Planner OS',
    contactNoun: 'Household',
    emptyChatHeading: 'Select a Wedding Household Thread',
    emptyChatDescription:
      'Choose a family or inbound reply to inspect zero-audio metadata, review dietary notes, or apply their official RSVP.',
    staffRoleLabel: 'Lead Planner',
    sampleStaffName: 'Riya Kapoor',
    ltvLabel: 'Confirmed Pax',
    sampleLtv: '54 Guests',
    noteVisibilityHint: 'Private hospitality note (visible to planning team only)',
    defaultOrgFallback: 'Tharo Royal Events Studio',
    templateTestPresets: {
      wedding_invite: {
        label: 'Official Wedding Invite',
        values: ['Shri & Smt. Verma', 'Ananya & Kabir', 'Udaipur · 12–14 Dec', 'Wedding Invite'],
      },
      room_reveal: {
        label: 'Room Reveal',
        values: ['Singhania Parivar', 'Heritage Lake Resort', 'Suite 301', 'Concierge Desk'],
      },
      pickup_batch: {
        label: 'Pickup Dispatch',
        values: ['Mehta Parivar', 'Flight 6E-2045', 'Innova RJ-27-TA-4010', 'Mahendra Singh'],
      },
      auth_otp: {
        label: 'Guest Portal OTP',
        values: ['642190', '10 minutes'],
      },
    },
    broadcastPresets: [
      {
        id: 'pending_rsvp',
        label: 'Pending RSVP Nudge',
        title: 'Gentle Celebration RSVP Reminder',
        tags: ['pending'],
        category: 'UTILITY',
      },
      {
        id: 'bride_vips',
        label: 'Bride Side VIPs',
        title: 'VIP Arrival & Suite Hospitality Note',
        tags: ['bride', 'vvip'],
        category: 'UTILITY',
      },
      {
        id: 'groom_baraat',
        label: 'Groom Side Baraatis',
        title: 'Safa Tying & Baraat Departure Call',
        tags: ['groom', 'confirmed'],
        category: 'UTILITY',
      },
      {
        id: 'haldi_private',
        label: 'Private Haldi Gate',
        title: 'Inner Circle Pithi & Mayra Timing',
        tags: ['haldi-gate'],
        category: 'UTILITY',
      },
    ],
    previewSamples: [
      {
        name: 'Verma Parivar',
        phone: '+91 98201 10000',
        doctor: 'Riya Kapoor',
        date: 'Dec 12 · 10:15 AM',
        treatment: 'Confirmed · 2 Pax · Jain',
        dueBalance: 'Suite 301',
      },
      {
        name: 'Singhania Parivar',
        phone: '+91 98201 10001',
        doctor: 'Kabir Malhotra',
        date: 'Dec 12 · 04:00 PM',
        treatment: 'Audio Reply Pending Triage',
        dueBalance: 'Room 104',
      },
    ],
  },
};

export function getVerticalWhatsAppProfile(
  vertical?: IndustryVerticalId | string | null
): VerticalWhatsAppProfile {
  if (vertical === 'salon') return PROFILES.salon;
  if (vertical === 'wedding_os') return PROFILES.wedding_os;
  if (vertical === 'developer_os' || vertical === 'real_estate') return PROFILES.developer_os;
  if (vertical === 'broker_os') return PROFILES.broker_os;
  return PROFILES.dental;
}
