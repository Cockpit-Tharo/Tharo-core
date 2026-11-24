import { ITemplateComponent, TemplateCategory } from './MetaTemplate';

export type SalonLibraryPack = 'salon_core' | 'meta_utility_library' | 'salon_engagement';

export interface ISalonTemplateLibraryEntry {
  name: string;
  displayName: string;
  category: TemplateCategory;
  language: string;
  pack: SalonLibraryPack;
  workflowKey?: string;
  isFixedSystemTemplate?: boolean;
  libraryTemplateName?: string;
  description: string;
  components: ITemplateComponent[];
}

export const SALON_FIXED_TEMPLATES: ISalonTemplateLibraryEntry[] = [
  {
    name: 'salon_booking_confirmation',
    displayName: 'Salon Booking Confirmation (Instant)',
    category: 'UTILITY',
    language: 'en',
    pack: 'salon_core',
    workflowKey: 'salon_booking_confirmation',
    isFixedSystemTemplate: true,
    libraryTemplateName: 'appointment_confirmation_1',
    description: 'Sent immediately when an appointment is booked or assigned. Prompts client to reply YES to confirm.',
    components: [
      {
        type: 'HEADER',
        format: 'TEXT',
        text: 'Appointment Confirmation',
      },
      {
        type: 'BODY',
        text: 'Hello {{1}}, this is from {{2}}. Your booking for {{3}} is fixed on {{4}}. Please reply YES to confirm.',
        example: {
          body_text: [
            ['Ananya Sharma', 'Aura Luxury Salon', 'Precision Haircut with Rahul M.', 'Thu, 26 Nov at 03:00 PM'],
          ],
        },
      },
      {
        type: 'FOOTER',
        text: 'Reply YES or use an option below',
      },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'QUICK_REPLY', text: 'YES - Confirm' },
          { type: 'QUICK_REPLY', text: 'Reschedule' },
          { type: 'QUICK_REPLY', text: 'Cancel Booking' },
        ],
      },
    ],
  },
  {
    name: 'salon_appointment_reminder_2h',
    displayName: 'Salon 2-Hour Appointment Reminder',
    category: 'UTILITY',
    language: 'en',
    pack: 'salon_core',
    workflowKey: 'salon_reminder_2h',
    isFixedSystemTemplate: true,
    libraryTemplateName: 'appointment_reminder_1',
    description: 'Sent 2 hours before start time (strictly skipped if booked within 5 hours of start time).',
    components: [
      {
        type: 'HEADER',
        format: 'TEXT',
        text: 'Upcoming Appointment Reminder',
      },
      {
        type: 'BODY',
        text: 'Hello {{1}}, this is a reminder from {{2}} that your appointment for {{3}} starts in 2 hours at {{4}}. Please reply YES to confirm.',
        example: {
          body_text: [['Ananya Sharma', 'Aura Luxury Salon', 'Precision Haircut with Rahul M.', '03:00 PM']],
        },
      },
      {
        type: 'FOOTER',
        text: 'Please arrive 5 minutes early',
      },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'QUICK_REPLY', text: 'YES - Confirm' },
          { type: 'QUICK_REPLY', text: 'Reschedule' },
          { type: 'QUICK_REPLY', text: 'Cancel Booking' },
        ],
      },
    ],
  },
  {
    name: 'salon_visit_thank_you',
    displayName: 'Post-Visit Thank You (No Review Link)',
    category: 'UTILITY',
    language: 'en',
    pack: 'salon_core',
    workflowKey: 'salon_complete_thank_you',
    isFixedSystemTemplate: true,
    description: 'Completion Option 2: Thank You summary after visit completion with pure Utility classification.',
    components: [
      {
        type: 'HEADER',
        format: 'TEXT',
        text: 'Visit Completed',
      },
      {
        type: 'BODY',
        text: 'Hello {{1}}, thank you for visiting {{2}} today for your {{3}} with {{4}}. Your appointment has been completed and your visit record is updated.',
        example: {
          body_text: [['Ananya Sharma', 'Aura Luxury Salon', 'Precision Haircut', 'Rahul M.']],
        },
      },
      {
        type: 'FOOTER',
        text: 'Thank you for choosing us',
      },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'QUICK_REPLY', text: 'Post-Care Info' },
          { type: 'QUICK_REPLY', text: 'Contact Desk' },
        ],
      },
    ],
  },
  {
    name: 'salon_visit_thank_you_review',
    displayName: 'Post-Visit Thank You & Review Link',
    category: 'MARKETING',
    language: 'en',
    pack: 'salon_core',
    workflowKey: 'salon_complete_thank_you_review',
    isFixedSystemTemplate: true,
    description: 'Completion Option 3: Thank You + Google Review link (classified MARKETING to comply with Meta rules).',
    components: [
      {
        type: 'HEADER',
        format: 'TEXT',
        text: 'Thank You For Visiting',
      },
      {
        type: 'BODY',
        text: 'Hello {{1}}, thank you for visiting {{2}} today for your {{3}} with {{4}}. We hope you loved your visit. Share a quick review here: {{5}}',
        example: {
          body_text: [
            [
              'Ananya Sharma',
              'Aura Luxury Salon',
              'Precision Haircut',
              'Rahul M.',
              'https://g.page/r/aura-salon-review',
            ],
          ],
        },
      },
      {
        type: 'FOOTER',
        text: 'Your feedback helps us serve better',
      },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'QUICK_REPLY', text: 'Loved It' },
          { type: 'QUICK_REPLY', text: 'Share Feedback' },
        ],
      },
    ],
  },
  {
    name: 'salon_followup_confirmed',
    displayName: 'Follow-Up Appointment Confirmation',
    category: 'UTILITY',
    language: 'en',
    pack: 'salon_core',
    workflowKey: 'salon_complete_followup',
    isFixedSystemTemplate: true,
    libraryTemplateName: 'appointment_confirmation_1',
    description: 'Completion Option 4: Confirms a scheduled follow-up appointment and prompts YES to confirm.',
    components: [
      {
        type: 'HEADER',
        format: 'TEXT',
        text: 'Follow-Up Booking Fixed',
      },
      {
        type: 'BODY',
        text: 'Hello {{1}}, this is from {{2}}. Your follow-up booking for {{3}} is fixed on {{4}}. Please reply YES to confirm.',
        example: {
          body_text: [
            ['Ananya Sharma', 'Aura Luxury Salon', 'Color Touch-Up with Rahul M.', 'Thu, 24 Dec at 03:00 PM'],
          ],
        },
      },
      {
        type: 'FOOTER',
        text: 'Reply YES or choose an option',
      },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'QUICK_REPLY', text: 'YES - Confirm' },
          { type: 'QUICK_REPLY', text: 'Reschedule' },
          { type: 'QUICK_REPLY', text: 'Cancel Booking' },
        ],
      },
    ],
  },
  {
    name: 'salon_followup_with_review',
    displayName: 'Follow-Up Confirmation & Review Link',
    category: 'MARKETING',
    language: 'en',
    pack: 'salon_core',
    workflowKey: 'salon_complete_followup_review',
    isFixedSystemTemplate: true,
    description: 'Completion Option 5: Confirms scheduled follow-up + sends review link (classified MARKETING per Meta review-link rules).',
    components: [
      {
        type: 'HEADER',
        format: 'TEXT',
        text: 'Follow-Up Confirmed',
      },
      {
        type: 'BODY',
        text: "Hello {{1}}, this is from {{2}}. Your follow-up booking for {{3}} is fixed on {{4}}. Please reply YES to confirm. You can also share a quick review of today's visit here: {{5}}",
        example: {
          body_text: [
            [
              'Ananya Sharma',
              'Aura Luxury Salon',
              'Color Touch-Up with Rahul M.',
              'Thu, 24 Dec at 03:00 PM',
              'https://g.page/r/aura-salon-review',
            ],
          ],
        },
      },
      {
        type: 'FOOTER',
        text: 'Reply YES to confirm follow-up',
      },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'QUICK_REPLY', text: 'YES - Confirm' },
          { type: 'QUICK_REPLY', text: 'Reschedule' },
          { type: 'QUICK_REPLY', text: 'Cancel Booking' },
        ],
      },
    ],
  },
  {
    name: 'salon_complete_thankyou_review_followup',
    displayName: 'Thank You, Review Link & Follow-Up (All Three)',
    category: 'MARKETING',
    language: 'en',
    pack: 'salon_core',
    workflowKey: 'salon_complete_all_in_one',
    isFixedSystemTemplate: true,
    description: 'Completion Option 6: Combined Thank You, scheduled follow-up confirmation (YES), and review link.',
    components: [
      {
        type: 'HEADER',
        format: 'TEXT',
        text: 'Thank You & Follow-Up Fixed',
      },
      {
        type: 'BODY',
        text: "Hello {{1}}, thank you for visiting {{2}} today. Your follow-up booking for {{3}} is fixed on {{4}} (reply YES to confirm). We would appreciate your review of today's visit here: {{5}}",
        example: {
          body_text: [
            [
              'Ananya Sharma',
              'Aura Luxury Salon',
              'Color Touch-Up with Rahul M.',
              'Thu, 24 Dec at 03:00 PM',
              'https://g.page/r/aura-salon-review',
            ],
          ],
        },
      },
      {
        type: 'FOOTER',
        text: 'Reply YES to confirm follow-up',
      },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'QUICK_REPLY', text: 'YES - Confirm' },
          { type: 'QUICK_REPLY', text: 'Reschedule' },
          { type: 'QUICK_REPLY', text: 'Cancel Booking' },
        ],
      },
    ],
  },
];

export const META_FAST_APPROVAL_UTILITY_LIBRARY: ISalonTemplateLibraryEntry[] = [
  {
    name: 'salon_appointment_rescheduled',
    displayName: 'Appointment Rescheduled Notice',
    category: 'UTILITY',
    language: 'en',
    pack: 'meta_utility_library',
    libraryTemplateName: 'appointment_reschedule_1',
    description: 'Meta Library Utility pattern notifying client of an updated appointment date/time.',
    components: [
      { type: 'HEADER', format: 'TEXT', text: 'Appointment Rescheduled' },
      {
        type: 'BODY',
        text: 'Hello {{1}}, your appointment at {{2}} for {{3}} has been moved to {{4}}. Please reply YES to confirm.',
        example: {
          body_text: [['Ananya Sharma', 'Aura Luxury Salon', 'Hydra Facial with Simran', 'Fri, 27 Nov at 04:00 PM']],
        },
      },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'QUICK_REPLY', text: 'YES - Confirm' },
          { type: 'QUICK_REPLY', text: 'Reschedule' },
        ],
      },
    ],
  },
  {
    name: 'salon_appointment_cancelled',
    displayName: 'Appointment Cancellation Confirmation',
    category: 'UTILITY',
    language: 'en',
    pack: 'meta_utility_library',
    libraryTemplateName: 'appointment_cancellation_1',
    description: 'Pure Utility confirmation when an appointment is cancelled.',
    components: [
      { type: 'HEADER', format: 'TEXT', text: 'Appointment Cancelled' },
      {
        type: 'BODY',
        text: 'Hello {{1}}, your {{2}} appointment scheduled on {{3}} at {{4}} has been cancelled as requested. Contact us anytime to book a new slot.',
        example: {
          body_text: [['Ananya Sharma', 'Precision Haircut', 'Fri, 27 Nov at 04:00 PM', 'Aura Luxury Salon']],
        },
      },
      {
        type: 'BUTTONS',
        buttons: [{ type: 'QUICK_REPLY', text: 'Reschedule' }],
      },
    ],
  },
  {
    name: 'salon_payment_receipt_util',
    displayName: 'Salon Payment Receipt & Invoice',
    category: 'UTILITY',
    language: 'en',
    pack: 'meta_utility_library',
    libraryTemplateName: 'payment_confirmation_1',
    description: 'Pure Utility billing acknowledgment matching Meta payment confirmation guidelines.',
    components: [
      { type: 'HEADER', format: 'TEXT', text: 'Payment Confirmed' },
      {
        type: 'BODY',
        text: 'Hello {{1}}, we have received INR {{2}} for invoice #{{3}} at {{4}}. Thank you for your payment.',
        example: {
          body_text: [['Ananya Sharma', '1,450', 'SAL-1042', 'Aura Luxury Salon']],
        },
      },
      {
        type: 'BUTTONS',
        buttons: [{ type: 'QUICK_REPLY', text: 'Contact Desk' }],
      },
    ],
  },
  {
    name: 'salon_waitlist_slot_open',
    displayName: 'Waitlist Opening Alert',
    category: 'UTILITY',
    language: 'en',
    pack: 'meta_utility_library',
    description: 'Alerts waitlisted clients when a requested slot opens up.',
    components: [
      { type: 'HEADER', format: 'TEXT', text: 'Waitlist Slot Available' },
      {
        type: 'BODY',
        text: 'Hello {{1}}, the slot you waitlisted for at {{2}} ({{3}} on {{4}}) is now open. Reply YES to reserve it.',
        example: {
          body_text: [['Ananya Sharma', 'Aura Luxury Salon', 'Rahul M.', 'Today at 05:30 PM']],
        },
      },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'QUICK_REPLY', text: 'YES - Confirm' },
          { type: 'QUICK_REPLY', text: 'Reschedule' },
        ],
      },
    ],
  },
  {
    name: 'salon_consultation_form_link',
    displayName: 'Pre-Visit Digital Consent Form',
    category: 'UTILITY',
    language: 'en',
    pack: 'meta_utility_library',
    description: 'Transmits pre-visit digital intake/allergy form link.',
    components: [
      { type: 'HEADER', format: 'TEXT', text: 'Pre-Visit Intake Form' },
      {
        type: 'BODY',
        text: 'Hello {{1}}, ahead of your upcoming {{2}} visit at {{3}}, please complete your consultation form: {{4}}',
        example: {
          body_text: [['Ananya Sharma', 'Keratin Treatment', 'Aura Luxury Salon', 'https://tharo.io/forms/demo']],
        },
      },
    ],
  },
];

export const SALON_ENGAGEMENT_MARKETING_LIBRARY: ISalonTemplateLibraryEntry[] = [
  {
    name: 'salon_30day_maintenance_recall',
    displayName: '30-Day Styling & Root Maintenance Recall',
    category: 'MARKETING',
    language: 'en',
    pack: 'salon_engagement',
    description: 'Re-engagement reminder for monthly haircut or root touch-up cycles (Marketing category per Meta rules).',
    components: [
      { type: 'HEADER', format: 'TEXT', text: 'Time For Your Refresh' },
      {
        type: 'BODY',
        text: 'Hello {{1}}, it has been a month since your {{2}} at {{3}}. Would you like us to reserve your preferred slot with {{4}} this week?',
        example: {
          body_text: [['Ananya Sharma', 'French Balayage', 'Aura Luxury Salon', 'Rahul M.']],
        },
      },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'QUICK_REPLY', text: 'Reschedule' },
          { type: 'QUICK_REPLY', text: 'Contact Desk' },
        ],
      },
    ],
  },
  {
    name: 'salon_no_show_rebook_nudge',
    displayName: 'Missed Appointment Rebook Follow-Up',
    category: 'MARKETING',
    language: 'en',
    pack: 'salon_engagement',
    description: 'Polite follow-up when a client misses a scheduled appointment.',
    components: [
      { type: 'HEADER', format: 'TEXT', text: 'We Missed You Today' },
      {
        type: 'BODY',
        text: 'Hello {{1}}, we noticed you could not make your {{2}} session at {{3}}. Let us know if you would like to pick a convenient new time.',
        example: {
          body_text: [['Ananya Sharma', 'Precision Haircut', 'Aura Luxury Salon']],
        },
      },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'QUICK_REPLY', text: 'Reschedule' },
          { type: 'QUICK_REPLY', text: 'Contact Desk' },
        ],
      },
    ],
  },
  {
    name: 'salon_package_renewal_alert',
    displayName: 'Membership & Package Renewal Offer',
    category: 'MARKETING',
    language: 'en',
    pack: 'salon_engagement',
    description: 'Prompts VIP members whose package sessions are nearly complete.',
    components: [
      { type: 'HEADER', format: 'TEXT', text: 'Package Session Update' },
      {
        type: 'BODY',
        text: 'Hello {{1}}, you have {{2}} remaining on your {{3}} package at {{4}}. Reply here to renew your sessions seamlessly.',
        example: {
          body_text: [['Ananya Sharma', '1 session', 'Hair Spa Club', 'Aura Luxury Salon']],
        },
      },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'QUICK_REPLY', text: 'Contact Desk' },
        ],
      },
    ],
  },
];

export const SALON_TEMPLATE_LIBRARY: ISalonTemplateLibraryEntry[] = [
  ...SALON_FIXED_TEMPLATES,
  ...META_FAST_APPROVAL_UTILITY_LIBRARY,
  ...SALON_ENGAGEMENT_MARKETING_LIBRARY,
];

export const SALON_WORKFLOW_KEY_TO_TEMPLATE: Record<string, ISalonTemplateLibraryEntry> = Object.fromEntries(
  SALON_FIXED_TEMPLATES.filter((t) => t.workflowKey).map((t) => [t.workflowKey!, t])
);
