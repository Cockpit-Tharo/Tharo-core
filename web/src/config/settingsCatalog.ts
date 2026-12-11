import { VerticalTerminology, VerticalConfig } from './verticals/types';

export type SettingsSectionId =
  | 'roles'
  | 'clinic'
  | 'integrations'
  | 'billing'
  | 'security'
  | 'ai_receptionist'
  | 'ai_keys'
  | 'payments_gst'
  | 'operating_hours';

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
      title: 'Business Hours & Holidays',
      shortSubtitle: `Open timings, slot length, weekly off days & holidays`,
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
        'timezone'
      ]
    },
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
      title: 'WhatsApp, Routing & APIs',
      shortSubtitle: 'Meta WABA, CoEx numbers, round-robin lead routing, webhooks & SLA',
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
        'integrations'
      ]
    },
    {
      id: 'payments_gst',
      groupId: 'billing_security',
      title: 'Payments, UPI & GST',
      shortSubtitle: 'UPI VPA, Razorpay keys, business GSTIN & invoice letterhead',
      keywords: [
        'payments',
        'upi',
        'vpa',
        'razorpay',
        'gst',
        'gstin',
        'tax',
        'invoice',
        'receipt',
        'letterhead',
        'pos'
      ]
    },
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
      title: 'Security, 2FA & Audit',
      shortSubtitle: 'Two-factor auth, active devices, support access & PII log',
      keywords: [
        'security',
        'privacy',
        '2fa',
        'two factor',
        'totp',
        'sessions',
        'devices',
        'audit',
        'pii',
        'unmask',
        'support access'
      ]
    }
  ];
}

export function buildSettingsSearchItems(
  terminology: VerticalTerminology,
  verticalConfig?: Pick<VerticalConfig, 'permissionModules'> | null
): SettingsDeepSearchItem[] {
  const modules = buildSettingsCatalog(terminology, verticalConfig);
  const titleOf = (id: SettingsSectionId) => modules.find((m) => m.id === id)?.title || 'Settings';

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
      title: 'Two-Factor Authentication (2FA) & Sessions',
      sectionTitle: titleOf('security'),
      subtitle: 'Require TOTP authenticator codes & review active login devices',
      keywords: ['2fa', 'two factor', 'totp', 'sessions', 'devices', 'password', 'security']
    },
    {
      id: 'deep-security-pii',
      sectionId: 'security',
      anchorId: 'security-pii-audit',
      title: 'PII Unmask Audit Trail & Support Access',
      sectionTitle: titleOf('security'),
      subtitle: 'Inspect phone/PII reveal logs & toggle read-only support diagnostics',
      keywords: ['pii', 'unmask', 'audit', 'privacy', 'dpdp', 'support access']
    }
  ];
}
