import { VerticalTerminology, VerticalConfig } from './verticals/types';

export type SettingsSectionId =
  | 'roles'
  | 'clinic'
  | 'integrations'
  | 'salon_staff_bot'
  | 'wedding_catalogs'
  | 'billing'
  | 'security'
  | 'ai_receptionist'
  | 'ai_keys'
  | 'payments_gst'
  | 'operating_hours'
  | 'payroll_commissions'
  | 'loyalty_inventory'
  | 'help_support';

export type SettingsGroupId = 'team_workspace' | 'ai_messaging' | 'billing_security';

export interface SettingsGroupMeta {
  id: SettingsGroupId;
  label: string;
}

export const SETTINGS_GROUPS: SettingsGroupMeta[] = [
  { id: 'team_workspace', label: 'Team & Locations' },
  { id: 'ai_messaging', label: 'AI & Messaging' },
  { id: 'billing_security', label: 'Billing, Tax & Security' }
];

export interface SettingsModuleMeta {
  id: SettingsSectionId;
  groupId: SettingsGroupId;
  title: string;
  shortSubtitle: string;
  keywords: string[];
}

export interface SettingsDeepSearchItem {
  id: string;
  sectionId: SettingsSectionId;
  anchorId: string;
  title: string;
  sectionTitle: string;
  subtitle: string;
  keywords: string[];
}

export function buildSettingsCatalog(
  terminology: VerticalTerminology,
  verticalConfig?: Pick<VerticalConfig, 'permissionModules'> & { id?: string } | null
): SettingsModuleMeta[] {
  const permCount = verticalConfig?.permissionModules?.length ?? 12;
  const isWeddingOs = verticalConfig?.id === 'wedding_os';
  const isSalonOs = verticalConfig?.id === 'salon';

  if (isWeddingOs) {
    return [
      {
        id: 'clinic',
        groupId: 'team_workspace',
        title: 'Agency Identity & White-Labeling',
        shortSubtitle: 'Agency name, GSTIN, letterhead logo, WhatsApp footer & custom domain',
        keywords: ['agency', 'legal name', 'gstin', 'logo', 'letterhead', 'white label', 'custom domain', 'country', 'timezone', 'footer']
      },
      {
        id: 'roles',
        groupId: 'team_workspace',
        title: 'Team & Per-Wedding RBAC',
        shortSubtitle: 'Super Admin, Event Leads, per-wedding roles & granular module toggles',
        keywords: ['team', 'staff', 'roles', 'rbac', 'permissions', 'invite', 'suspend', 'lead planner', 'co-planner', 'hospitality', 'transport']
      },
      {
        id: 'operating_hours',
        groupId: 'team_workspace',
        title: 'Agency Governance Defaults',
        shortSubtitle: 'Default ID auto-purge days, gallery window, quiet hours & host guardrails',
        keywords: ['governance', 'retention', 'purge', 'quiet hours', 'dnd', 'e-sign', 'co-planner', 'host permissions', 'defaults']
      },
      {
        id: 'integrations',
        groupId: 'ai_messaging',
        title: 'WhatsApp & WABA Compliance',
        shortSubtitle: 'Shared-WABA collision policy, fallback language, retries & opt-out registry',
        keywords: ['whatsapp', 'waba', 'meta', 'collision', 'retry', 'backoff', 'webhooks', 'opt out', 'opt-out', 'compliance']
      },
      {
        id: 'wedding_catalogs',
        groupId: 'ai_messaging',
        title: 'Dietary, Beverage & Invite Catalogs',
        shortSubtitle: 'Reusable meal tags, bar options, default invite tiers & RSVP question presets',
        keywords: ['dietary', 'jain', 'veg', 'beverage', 'bar', 'invite tier', 'sahparivar', 'rsvp questions', 'catalog']
      },
      {
        id: 'billing',
        groupId: 'billing_security',
        title: 'Billing, Event Credits & Meta Spend',
        shortSubtitle: 'Plan tier, event credit audit ledger & per-wedding Meta conversation spend',
        keywords: ['billing', 'plan', 'event credits', 'ledger', 'meta spend', 'cashfree', 'single event', 'season pack', 'pro agency']
      },
      {
        id: 'security',
        groupId: 'billing_security',
        title: 'Security, 2FA & Sessions',
        shortSubtitle: 'TOTP authenticator 2FA, active login devices, IP allowlist & SSO policy',
        keywords: ['security', '2fa', 'totp', 'qr', 'sessions', 'devices', 'ip allowlist', 'sso', 'support access']
      },
      {
        id: 'help_support',
        groupId: 'billing_security',
        title: 'Help & Contact Support',
        shortSubtitle: 'Raise a ticket, message the Tharo team, or reach support email & phone',
        keywords: ['help', 'support', 'contact', 'ticket', 'raise ticket', 'message', 'email', 'phone']
      }
    ];
  }

  return [
    {
      id: 'clinic',
      groupId: 'team_workspace',
      title: `${terminology.orgLabel} Locations & Branches`,
      shortSubtitle: `Company profile, multi-branch list, addresses & ${terminology.unitLabelPlural.toLowerCase()}`,
      keywords: [
        'branch',
        'branches',
        'location',
        'locations',
        'clinic',
        'salon',
        'office',
        'address',
        'company',
        'organization',
        'add branch',
        'switch branch',
        terminology.orgLabel.toLowerCase()
      ]
    },
    {
      id: 'roles',
      groupId: 'team_workspace',
      title: isWeddingOs ? 'Team & Wedding Access' : 'Team, Roles & Permissions',
      shortSubtitle: isWeddingOs
        ? 'Super Admin, Event Leads, per-wedding View/Edit access & edit requests'
        : `${terminology.staffLabelPlural}, invites & ${permCount}-module access control`,
      keywords: [
        'team',
        'staff',
        'roles',
        'permissions',
        'access',
        'invite',
        'rbac',
        'admin',
        'agent',
        'doctor',
        'stylist',
        terminology.staffLabelPlural.toLowerCase()
      ]
    },
    {
      id: 'operating_hours',
      groupId: 'team_workspace',
      title: isWeddingOs ? 'Business Hours & Holidays' : 'Hours, Holidays & Booking Rules',
      shortSubtitle: isWeddingOs
        ? `Agency office timings, response hours & holiday schedule`
        : `Open timings, slot length, holidays, lead windows, deposits & consent`,
      keywords: [
        'hours',
        'working hours',
        'business hours',
        'timings',
        'open',
        'close',
        'holiday',
        'holidays',
        'weekly off',
        'slot',
        'capacity',
        'timezone',
        'booking rules',
        'lead time',
        'buffer',
        'deposit',
        'cancellation',
        'chemical consent'
      ]
    },
    ...(!isWeddingOs
      ? [
          {
            id: 'payroll_commissions' as SettingsSectionId,
            groupId: 'team_workspace' as SettingsGroupId,
            title: 'Commissions, Payroll & Statutory',
            shortSubtitle: `Commission basis, package payout rules, tiered slabs, EPF/ESIC/PT & grace time`,
            keywords: [
              'commission',
              'payroll',
              'slabs',
              'tiered slabs',
              'retail commission',
              'epf',
              'esic',
              'professional tax',
              'pt',
              'grace minutes',
              'package commission',
              'gross',
              'net ex gst',
              'backbar'
            ]
          }
        ]
      : []),
    {
      id: 'ai_receptionist',
      groupId: 'ai_messaging',
      title: 'Pipo AI Assistant',
      shortSubtitle: 'Reply tone, context length, wait buffer, after-hours & knowledge',
      keywords: [
        'pipo',
        'ai assistant',
        'receptionist',
        'auto reply',
        'tone',
        'habits',
        'knowledge',
        'knowledge base',
        'after hours',
        'human proxy',
        'context'
      ]
    },
    {
      id: 'ai_keys',
      groupId: 'ai_messaging',
      title: 'AI Provider & Keys',
      shortSubtitle: 'Pipo credits or own OpenAI, Anthropic & Gemini key, Playground & Usage',
      keywords: [
        'byok',
        'ai keys',
        'api key',
        'openai',
        'anthropic',
        'claude',
        'gemini',
        'model',
        'playground',
        'usage',
        'credits',
        'handoff',
        'round robin'
      ]
    },
    {
      id: 'integrations',
      groupId: 'ai_messaging',
      title: 'WhatsApp, Quiet Hours & APIs',
      shortSubtitle: 'Meta WABA, CoEx numbers, quiet hours, notification templates & webhooks',
      keywords: [
        'whatsapp',
        'waba',
        'meta',
        'coex',
        'numbers',
        'multi number',
        'lead routing',
        'round robin',
        'visibility',
        'webhook',
        'webhooks',
        'api',
        'sla',
        'integrations',
        'quiet hours',
        'template map',
        'templates',
        'do not disturb'
      ]
    },
    ...(isSalonOs
      ? [
          {
            id: 'salon_staff_bot' as SettingsSectionId,
            groupId: 'ai_messaging' as SettingsGroupId,
            title: 'Staff WhatsApp Bot',
            shortSubtitle: 'Self-service triggers, privacy guards & query audit log',
            keywords: [
              'staff bot',
              'whatsapp bot',
              'staff schedule',
              'self service',
              'triggers',
              'commands',
              'commission trigger',
              'attendance trigger',
              'leave trigger',
              'walk-in slots',
              'waitlist',
              'service rates',
              'low stock',
              'eod summary',
              'query log'
            ]
          }
        ]
      : []),
    {
      id: 'payments_gst',
      groupId: 'billing_security',
      title: isWeddingOs ? 'Payments, UPI & GST' : 'POS Rules, Payments & GST',
      shortSubtitle: isWeddingOs
        ? 'UPI VPA, Cashfree, Razorpay keys, business GSTIN & invoice letterhead'
        : 'Cashfree, Razorpay, PhonePe PG, PayU, Stripe, bank vault, GST & tipping',
      keywords: [
        'payments',
        'upi',
        'vpa',
        'razorpay',
        'cashfree',
        'phonepe',
        'payu',
        'stripe',
        'bank',
        'bank account',
        'ifsc',
        'account number',
        'settlement',
        'vault',
        'lock',
        'unlock',
        'gst',
        'gstin',
        'tax',
        'tax inclusive',
        'discount cap',
        'void',
        'refund reason',
        'tips',
        'tip pooling',
        'round off',
        'invoice',
        'receipt',
        'letterhead',
        'pos'
      ]
    },
    ...(!isWeddingOs
      ? [
          {
            id: 'loyalty_inventory' as SettingsSectionId,
            groupId: 'billing_security' as SettingsGroupId,
            title: 'Loyalty, Anti-Leak & Inventory',
            shortSubtitle: 'Points earn/burn, VIP tier perks, phone masking, FEFO/FIFO & backbar',
            keywords: [
              'loyalty',
              'points',
              'tiers',
              'silver',
              'gold',
              'platinum',
              'auto discount',
              'anti leak',
              'phone masking',
              'unmask alert',
              'csv export',
              'inventory',
              'fefo',
              'fifo',
              'wac',
              'expiry alert',
              'backbar',
              'auto po'
            ]
          }
        ]
      : []),
    {
      id: 'billing',
      groupId: 'billing_security',
      title: 'Plan, Wallet & Invoices',
      shortSubtitle: 'Active plan tier, prepaid wallet top-ups, usage & invoices',
      keywords: [
        'billing',
        'plan',
        'subscription',
        'wallet',
        'credits',
        'topup',
        'top up',
        'recharge',
        'invoices',
        'quota',
        'upgrade'
      ]
    },
    {
      id: 'security',
      groupId: 'billing_security',
      title: 'Security, 2FA & White-Label',
      shortSubtitle: 'TOTP QR 2FA, custom domain, accent branding, idle lock & IP allowlist',
      keywords: [
        'security',
        'privacy',
        '2fa',
        'two factor',
        'totp',
        'qr',
        'sessions',
        'devices',
        'audit',
        'pii',
        'unmask',
        'support access',
        'white label',
        'custom domain',
        'brand accent',
        'idle lock',
        'ip allowlist'
      ]
    },
    {
      id: 'help_support',
      groupId: 'billing_security',
      title: 'Help & Contact Support',
      shortSubtitle: 'Raise a ticket, message the Tharo team, or reach support email & phone',
      keywords: [
        'help',
        'support',
        'contact',
        'ticket',
        'raise ticket',
        'message',
        'chat support',
        'email',
        'phone',
        'whatsapp support',
        'issue',
        'bug',
        'assistance'
      ]
    }
  ];
}

export function buildSettingsSearchItems(
  terminology: VerticalTerminology,
  verticalConfig?: (Pick<VerticalConfig, 'permissionModules'> & { id?: string }) | null
): SettingsDeepSearchItem[] {
  const isWeddingOs = verticalConfig?.id === 'wedding_os';
  const modules = buildSettingsCatalog(terminology, verticalConfig);
  const titleOf = (id: SettingsSectionId) => modules.find((m) => m.id === id)?.title || 'Settings';

  if (isWeddingOs) {
    return [
      {
        id: 'deep-wed-agency-identity',
        sectionId: 'clinic',
        anchorId: 'wedding-agency-identity',
        title: 'Agency Name, GSTIN & Letterhead Logo',
        sectionTitle: titleOf('clinic'),
        subtitle: 'Configure legal agency identity, GSTIN, R2 letterhead logo & WhatsApp footer',
        keywords: ['agency', 'legal name', 'gstin', 'logo', 'letterhead', 'whatsapp footer']
      },
      {
        id: 'deep-wed-whitelabel-domain',
        sectionId: 'clinic',
        anchorId: 'wedding-whitelabel-domain',
        title: 'White-Label Custom Domain & Default Clock',
        sectionTitle: titleOf('clinic'),
        subtitle: 'Custom guest/host hostname DNS status, default country & venue timezone',
        keywords: ['white label', 'custom domain', 'cname', 'country', 'timezone']
      },
      {
        id: 'deep-wed-roles-matrix',
        sectionId: 'roles',
        anchorId: 'roles-permissions',
        title: 'Event Leads & Per-Wedding RBAC Matrix',
        sectionTitle: titleOf('roles'),
        subtitle: 'Invite, edit, suspend Event Leads & set Lead Planner / Desk / View-Only permissions',
        keywords: ['team', 'rbac', 'roles', 'suspend', 'id vault', 'csv export', 'permissions']
      },
      {
        id: 'deep-wed-governance-retention',
        sectionId: 'operating_hours',
        anchorId: 'wedding-governance-retention',
        title: 'Default Retention, Quiet Hours & E-Sign Guardrails',
        sectionTitle: titleOf('operating_hours'),
        subtitle: 'Set agency-wide Guest ID Proof auto-purge days, quiet hours & approval gates',
        keywords: ['retention', 'id proof', 'auto purge', 'quiet hours', 'dnd', 'e-sign', 'co-planner']
      },
      {
        id: 'deep-wed-governance-hosts',
        sectionId: 'operating_hours',
        anchorId: 'wedding-governance-hosts',
        title: 'Default Family Host Portal Permissions',
        sectionTitle: titleOf('operating_hours'),
        subtitle: 'Configure default theme approval, +1 review, blast & live override bounds',
        keywords: ['host permissions', 'broadcasts', 'overrides', 'theme approval', 'defaults']
      },
      {
        id: 'deep-wed-waba-compliance',
        sectionId: 'integrations',
        anchorId: 'wedding-waba-compliance',
        title: 'Shared-WABA Collision & Retry Policy',
        sectionTitle: titleOf('integrations'),
        subtitle: 'Inbound multi-wedding routing rule, fallback template language & retry cadence',
        keywords: ['waba', 'whatsapp', 'collision', 'retry', 'backoff', 'fallback', 'webhooks']
      },
      {
        id: 'deep-wed-waba-optouts',
        sectionId: 'integrations',
        anchorId: 'wedding-waba-optouts',
        title: 'Agency WhatsApp Opt-Out Registry',
        sectionTitle: titleOf('integrations'),
        subtitle: 'Audit households opted out of automated WhatsApp messages across weddings',
        keywords: ['opt out', 'opt-out', 'unsubscribe', 'mute', 'whatsapp']
      },
      {
        id: 'deep-wed-catalogs-dietary',
        sectionId: 'wedding_catalogs',
        anchorId: 'wedding-catalogs-dietary',
        title: 'Agency Dietary & Beverage Catalogs',
        sectionTitle: titleOf('wedding_catalogs'),
        subtitle: 'Maintain reusable Veg, Jain, Non-Veg & Bar options for new weddings',
        keywords: ['dietary', 'jain', 'veg', 'beverage', 'bar', 'catering']
      },
      {
        id: 'deep-wed-catalogs-tiers',
        sectionId: 'wedding_catalogs',
        anchorId: 'wedding-catalogs-tiers',
        title: 'Default Invite Tiers & RSVP Questions',
        sectionTitle: titleOf('wedding_catalogs'),
        subtitle: 'Reusable VIP/Sahparivar tier templates & custom RSVP prompt presets',
        keywords: ['invite tiers', 'sahparivar', 'vip', 'rsvp questions', 'presets']
      },
      {
        id: 'deep-wed-billing-credits',
        sectionId: 'billing',
        anchorId: 'wedding-billing-credits',
        title: 'Event Credits Plan & Credit Audit Ledger',
        sectionTitle: titleOf('billing'),
        subtitle: 'View remaining event credits, plan tier, consumption/refund ledger & Cashfree status',
        keywords: ['event credits', 'plan', 'single event', 'season pack', 'pro agency', 'cashfree', 'ledger']
      },
      {
        id: 'deep-wed-meta-spend',
        sectionId: 'billing',
        anchorId: 'wedding-meta-spend',
        title: 'Per-Wedding Meta WhatsApp Spend Breakdown',
        sectionTitle: titleOf('billing'),
        subtitle: 'Inspect Marketing, Utility & 24h Service WhatsApp volume per wedding',
        keywords: ['meta spend', 'marketing', 'utility', 'whatsapp cost', 'billing']
      },
      {
        id: 'deep-wed-security-2fa',
        sectionId: 'security',
        anchorId: 'security-2fa',
        title: 'Two-Factor Authentication (TOTP QR) & Sessions',
        sectionTitle: titleOf('security'),
        subtitle: 'Scan authenticator QR, verify 6-digit TOTP & manage active login devices',
        keywords: ['2fa', 'two factor', 'totp', 'qr', 'authenticator', 'sessions', 'devices', 'security']
      },
      {
        id: 'deep-wed-support-ticket',
        sectionId: 'help_support',
        anchorId: 'support-ticket-form',
        title: 'Raise Support Ticket & Direct Helpline',
        sectionTitle: titleOf('help_support'),
        subtitle: 'Message the Tharo team directly, view ticket replies, or call/email support',
        keywords: ['support', 'contact', 'ticket', 'help', 'email', 'phone', 'message']
      }
    ];
  }

  return [
    {
      id: 'deep-clinic-branches',
      sectionId: 'clinic',
      anchorId: 'clinic-branches',
      title: `Branches & Locations Directory`,
      sectionTitle: titleOf('clinic'),
      subtitle: `View active ${terminology.orgLabel.toLowerCase()} branches, addresses & ${terminology.unitLabelPlural.toLowerCase()}`,
      keywords: ['branch', 'location', 'add branch', 'address', 'multi-branch', terminology.orgLabel.toLowerCase()]
    },
    {
      id: 'deep-roles-matrix',
      sectionId: 'roles',
      anchorId: 'roles-permissions',
      title: 'Staff Roles & Access Matrix',
      sectionTitle: titleOf('roles'),
      subtitle: `Configure module access for ${terminology.staffLabelPlural.toLowerCase()} & managers`,
      keywords: ['roles', 'permissions', 'invite', 'staff', 'team', 'rbac', 'access']
    },
    {
      id: 'deep-hours-schedule',
      sectionId: 'operating_hours',
      anchorId: 'hours-schedule',
      title: 'Opening Hours & Slot Duration',
      sectionTitle: titleOf('operating_hours'),
      subtitle: 'Set daily open/close times, timezone & default slot minutes',
      keywords: ['hours', 'opening time', 'closing time', 'timezone', 'slot duration', 'capacity']
    },
    {
      id: 'deep-hours-holidays',
      sectionId: 'operating_hours',
      anchorId: 'hours-holidays',
      title: 'Weekly Closed Days & Holidays',
      sectionTitle: titleOf('operating_hours'),
      subtitle: 'Mark weekly off days and upcoming closure dates',
      keywords: ['holiday', 'holidays', 'closed', 'weekly off', 'sunday', 'calendar']
    },
    {
      id: 'deep-pipo-context',
      sectionId: 'ai_receptionist',
      anchorId: 'pipo-context',
      title: 'Pipo Context, Wait Time & Human Proxy',
      sectionTitle: titleOf('ai_receptionist'),
      subtitle: 'Control AI auto-reply delay, thread history & human-proxy timing',
      keywords: ['pipo', 'wait time', 'context', 'human proxy', 'auto reply', 'receptionist']
    },
    {
      id: 'deep-pipo-habits',
      sectionId: 'ai_receptionist',
      anchorId: 'pipo-habits',
      title: 'AI Habits, Tone & After-Hours Reply',
      sectionTitle: titleOf('ai_receptionist'),
      subtitle: 'Set AI response tone, extra business knowledge & out-of-hours replies',
      keywords: ['habits', 'tone', 'knowledge', 'knowledge base', 'after hours', 'prompt']
    },
    {
      id: 'deep-ai-keys',
      sectionId: 'ai_keys',
      title: 'Custom AI Keys (OpenAI, Anthropic, Gemini)',
      anchorId: 'byok-provider-config',
      sectionTitle: titleOf('ai_keys'),
      subtitle: 'Switch between built-in Pipo credits and your own AI API key',
      keywords: ['byok', 'api key', 'openai', 'anthropic', 'claude', 'gemini', 'custom url', 'provider']
    },
    {
      id: 'deep-ai-handoff-playground',
      sectionId: 'ai_keys',
      anchorId: 'byok-playground-usage',
      title: 'AI Playground, Usage & Handoff Escalation',
      sectionTitle: titleOf('ai_keys'),
      subtitle: 'Test replies live, review token usage & assign handoff teammates',
      keywords: ['playground', 'usage', 'tokens', 'handoff', 'round robin', 'test ai']
    },
    {
      id: 'deep-integrations-waba',
      sectionId: 'integrations',
      anchorId: 'integrations-waba',
      title: 'Meta WhatsApp Cloud API (WABA) IDs',
      sectionTitle: titleOf('integrations'),
      subtitle: 'View linked WABA ID, Phone Number ID & Meta messaging tier',
      keywords: ['waba', 'meta', 'whatsapp', 'cloud api', 'phone number id']
    },
    {
      id: 'deep-integrations-routing',
      sectionId: 'integrations',
      anchorId: 'integrations-routing-channels',
      title: 'Multi-Number CoEx & Lead Round-Robin Routing',
      sectionTitle: titleOf('integrations'),
      subtitle: 'Connect WhatsApp lines, enable CoEx & auto-assign leads via Round Robin',
      keywords: ['coex', 'multi number', 'lead routing', 'round robin', 'visibility', 'channels', 'whatsapp number']
    },
    {
      id: 'deep-integrations-webhooks',
      sectionId: 'integrations',
      anchorId: 'integrations-webhooks',
      title: 'Developer API Keys, Webhooks & SLA Alerts',
      sectionTitle: titleOf('integrations'),
      subtitle: 'Manage /api/v1 keys, X-Tharo-Signature webhooks & SLA breach rules',
      keywords: ['webhook', 'webhooks', 'api key', 'developer api', 'sla', 'breach', 'escalation']
    },
    {
      id: 'deep-payments-upi',
      sectionId: 'payments_gst',
      anchorId: 'payments-upi',
      title: 'UPI Direct Collections (VPA)',
      sectionTitle: titleOf('payments_gst'),
      subtitle: 'Configure payee name and UPI VPA for instant QR payment links',
      keywords: ['upi', 'vpa', 'qr', 'direct collection', 'payee']
    },
    {
      id: 'deep-payments-razorpay',
      sectionId: 'payments_gst',
      anchorId: 'payments-razorpay',
      title: 'Razorpay Payment Links & Keys',
      sectionTitle: titleOf('payments_gst'),
      subtitle: 'Add Key ID, Key Secret & webhook secret for online checkout links',
      keywords: ['razorpay', 'payment gateway', 'key id', 'webhook secret', 'checkout']
    },
    {
      id: 'deep-payments-gstin',
      sectionId: 'payments_gst',
      anchorId: 'payments-gst-invoice',
      title: 'POS Receipt Letterhead & GST Invoicing',
      sectionTitle: titleOf('payments_gst'),
      subtitle: 'Set GSTIN, tax state, invoice prefix and custom receipt footer',
      keywords: ['gst', 'gstin', 'tax', 'invoice prefix', 'receipt', 'letterhead', 'pos']
    },
    {
      id: 'deep-billing-wallet',
      sectionId: 'billing',
      anchorId: 'billing-plan-wallet',
      title: 'Subscription Plan & Credit Wallet',
      sectionTitle: titleOf('billing'),
      subtitle: 'Inspect active plan tier, Pipo AI wallet credits & Calling balance',
      keywords: ['plan', 'subscription', 'wallet', 'credits', 'recharge', 'top up', 'upgrade']
    },
    {
      id: 'deep-security-2fa',
      sectionId: 'security',
      anchorId: 'security-2fa',
      title: 'Two-Factor Authentication (TOTP QR) & Sessions',
      sectionTitle: titleOf('security'),
      subtitle: 'Scan authenticator QR, verify 6-digit TOTP & manage active login devices',
      keywords: ['2fa', 'two factor', 'totp', 'qr', 'authenticator', 'sessions', 'devices', 'security']
    },
    {
      id: 'deep-security-pii',
      sectionId: 'security',
      anchorId: 'security-pii-audit',
      title: 'PII Unmask Audit Trail & Support Access',
      sectionTitle: titleOf('security'),
      subtitle: 'Inspect phone/PII reveal logs & toggle read-only support diagnostics',
      keywords: ['pii', 'unmask', 'audit', 'privacy', 'dpdp', 'support access']
    },
    ...(!isWeddingOs
      ? [
          {
            id: 'deep-salon-pos-antitheft',
            sectionId: 'payments_gst' as SettingsSectionId,
            anchorId: 'salon-pos-antitheft',
            title: 'POS Guardrails, Discount Caps, Tips & Receipt Logo',
            sectionTitle: titleOf('payments_gst'),
            subtitle: 'Default GST slab, tax-inclusive toggle, cashier/manager discount caps & void reason lock',
            keywords: ['pos', 'anti theft', 'discount cap', 'cashier', 'manager', 'void', 'refund', 'tips', 'pooling', 'round off', 'whatsapp receipt']
          },
          {
            id: 'deep-salon-commission-payroll',
            sectionId: 'payroll_commissions' as SettingsSectionId,
            anchorId: 'salon-commission-payroll',
            title: 'Commission Basis, Tiered Slabs & Statutory EPF/ESIC/PT',
            sectionTitle: titleOf('payroll_commissions'),
            subtitle: 'Configure Gross vs Net commission basis, package redemption payout, retail % & attendance grace',
            keywords: ['commission', 'payroll', 'slabs', 'epf', 'esic', 'pt', 'retail rate', 'package commission', 'grace minutes']
          },
          {
            id: 'deep-salon-booking-safety',
            sectionId: 'operating_hours' as SettingsSectionId,
            anchorId: 'salon-booking-safety',
            title: 'Online Booking Lead Window, Buffers, Deposits & Consent',
            sectionTitle: titleOf('operating_hours'),
            subtitle: 'Min lead minutes, max booking horizon, multi-service cart, high-ticket deposits & chemical consent',
            keywords: ['booking', 'lead minutes', 'buffer', 'deposit', 'cancellation forfeit', 'chemical consent', 'safety']
          },
          {
            id: 'deep-salon-loyalty-antileak',
            sectionId: 'loyalty_inventory' as SettingsSectionId,
            anchorId: 'salon-loyalty-antileak',
            title: 'Loyalty Points, Tier Auto-Discounts & Phone Anti-Leak',
            sectionTitle: titleOf('loyalty_inventory'),
            subtitle: 'Earn/burn rules, Silver/Gold/Platinum thresholds, non-admin phone masking & bulk unmask alert',
            keywords: ['loyalty', 'points', 'tiers', 'silver', 'gold', 'platinum', 'phone masking', 'csv export', 'bulk unmask', 'anti leak']
          },
          {
            id: 'deep-salon-inventory-supply',
            sectionId: 'loyalty_inventory' as SettingsSectionId,
            anchorId: 'salon-inventory-supply',
            title: 'Inventory Valuation (FEFO/FIFO/WAC) & Backbar Triggers',
            sectionTitle: titleOf('loyalty_inventory'),
            subtitle: 'Expiry lead warnings (30/60/90d), backbar consumption trigger & auto-draft PO on low stock',
            keywords: ['inventory', 'fefo', 'fifo', 'wac', 'expiry', 'backbar', 'auto po', 'low stock', 'supply']
          },
          {
            id: 'deep-salon-whatsapp-quiet-hours',
            sectionId: 'integrations' as SettingsSectionId,
            anchorId: 'salon-whatsapp-quiet-hours',
            title: 'WhatsApp Quiet Hours & Lifecycle Template Map',
            sectionTitle: titleOf('integrations'),
            subtitle: 'Pause outbound notifications overnight & map approved Meta template names per event',
            keywords: ['quiet hours', 'dnd', 'whatsapp', 'template map', 'booking confirm', 'birthday', 'rebooking', 'waitlist', 'payment recovery']
          },
          {
            id: 'deep-salon-staff-whatsapp-bot',
            sectionId: 'salon_staff_bot' as SettingsSectionId,
            anchorId: 'salon-staff-whatsapp-bot',
            title: 'Staff WhatsApp Self-Service Triggers & Audit Log',
            sectionTitle: titleOf('salon_staff_bot'),
            subtitle: '15 exact-word commands for stylists & managers (zero Meta fee, zero client phone leaks) + 90d query log',
            keywords: ['staff bot', 'schedule', 'next client', 'commission', 'attendance', 'leave', 'free slots', 'rates', 'stock', 'eod', 'dues', 'audit log']
          },
          {
            id: 'deep-salon-pipo-governance',
            sectionId: 'ai_receptionist' as SettingsSectionId,
            anchorId: 'salon-pipo-governance',
            title: 'Pipo Tone Preset & High-Risk Action Lock',
            sectionTitle: titleOf('ai_receptionist'),
            subtitle: 'Require explicit confirmation for high-risk mutations and select luxury/concise voice preset',
            keywords: ['pipo', 'confirmation lock', 'high risk', 'tone preset', 'warm luxury', 'concise desk']
          },
          {
            id: 'deep-salon-whitelabel-security',
            sectionId: 'security' as SettingsSectionId,
            anchorId: 'salon-whitelabel-security',
            title: 'White-Label Domain, Brand Accent & Cash Register IP Lock',
            sectionTitle: titleOf('security'),
            subtitle: 'Custom booking hostname, accent hex color, shared desk idle timeout & register IP allowlist',
            keywords: ['white label', 'custom domain', 'brand accent', 'idle lock', 'cash register', 'ip allowlist']
          }
        ]
      : []),
    {
      id: 'deep-payments-bank-vault',
      sectionId: 'payments_gst',
      anchorId: 'payments-bank-settlement',
      title: 'Banking & Settlement Account + Credentials Vault Lock',
      sectionTitle: titleOf('payments_gst'),
      subtitle: 'Add bank account / IFSC, Razorpay & Cashfree keys and lock or unlock credentials',
      keywords: ['bank', 'ifsc', 'account number', 'settlement', 'vault', 'lock', 'unlock', 'razorpay', 'cashfree']
    },
    {
      id: 'deep-support-ticket',
      sectionId: 'help_support',
      anchorId: 'support-ticket-form',
      title: 'Raise Support Ticket & Direct Helpline',
      sectionTitle: titleOf('help_support'),
      subtitle: 'Message the Tharo team directly, view ticket replies, or call/email support',
      keywords: ['support', 'contact', 'ticket', 'help', 'email', 'phone', 'message']
    }
  ];
}
