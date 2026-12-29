'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Eye,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { DEFAULT_SALON_POLICY, SalonStaffWhatsAppBotConfig } from '@/types/salon';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import {
  SALON_GOV_CARD_CLASS,
  SALON_GOV_SWITCH_ROW_CLASS,
  SalonPolicyPanelProps,
  SalonSaveButton,
  usePanelToast,
  useSyncedDraft,
} from './salonSettingsShared';

type TriggerKey = keyof SalonStaffWhatsAppBotConfig['triggers'];
type TriggerGroup = 'Menu & Schedule' | 'Floor & Operations' | 'Personal HR & Earnings' | 'Manager Only';

interface TriggerMeta {
  key: TriggerKey;
  group: TriggerGroup;
  title: string;
  keywords: string[];
  argsHint?: string;
  audience: 'All Staff' | 'Own Data' | 'Manager / Owner';
  description: string;
  sampleReply: string;
}

const TRIGGER_CATALOG: TriggerMeta[] = [
  {
    key: 'menu',
    group: 'Menu & Schedule',
    title: 'Interactive Staff Menu',
    keywords: ['menu', 'help', 'staff'],
    audience: 'All Staff',
    description: 'Sends a tappable WhatsApp Interactive List with all enabled self-service commands.',
    sampleReply:
      'Staff Self-Service\nHi Priya, tap an option below to check your branch updates.\n[View Options: My Schedule Today · Next Client · Branch Floor · My Commission · Attendance · Leave Balance]',
  },
  {
    key: 'today',
    group: 'Menu & Schedule',
    title: "My Today's Schedule",
    keywords: ['schedule', 'today'],
    audience: 'Own Data',
    description: 'Personal bookings today in IST: time, service, duration, client first name, chair, and status.',
    sampleReply:
      "Today's Schedule (2026-12-28)\nMaitri Garden · 3 bookings\n1. 11:00 AM — Global Colour (90m)\n   Ananya · Chair 2 · Confirmed\n2. 2:30 PM — Keratin Spa (60m)\n   Meera · Chair 2 · Booked",
  },
  {
    key: 'next',
    group: 'Menu & Schedule',
    title: 'My Next Client',
    keywords: ['next'],
    audience: 'Own Data',
    description: 'Immediate next upcoming or checked-in appointment with chair, duration, and service notes.',
    sampleReply:
      'Next Client\n2:30 PM — Keratin Spa (60m)\nClient: Meera\nStation: Chair 2\nStatus: Checked In\nNotes: Sensitive scalp — use mild shampoo',
  },
  {
    key: 'tomorrow',
    group: 'Menu & Schedule',
    title: "Tomorrow's Schedule",
    keywords: ['tomorrow', 'kal'],
    audience: 'Own Data',
    description: 'Tomorrow’s personal bookings plus shift timings (or Weekly Off alert).',
    sampleReply:
      'Tomorrow (2026-12-29 · Tuesday)\nShift: 09:30 – 19:30 · 4 bookings\n1. 10:30 AM — Haircut & Blowdry\n   Riya · Chair 2',
  },
  {
    key: 'week',
    group: 'Menu & Schedule',
    title: 'My Next 7 Days',
    keywords: ['week'],
    audience: 'Own Data',
    description: 'Daily booking count, first-to-last slot window, and Weekly Off day for the next week.',
    sampleReply:
      'My Next 7 Days\nMaitri Garden · Total 19 bookings\n• 12-28 (Mon): 3 appts (11:00 AM – 5:00 PM)\n• 12-30 (Wed): Weekly Off',
  },
  {
    key: 'floor',
    group: 'Floor & Operations',
    title: 'Branch Floor Load',
    keywords: ['salon', 'floor'],
    audience: 'All Staff',
    description: 'Own-branch stylist-wise booking counts and active windows. Zero client phones or revenue.',
    sampleReply:
      'Branch Floor Schedule (2026-12-28)\nMaitri Garden\nTotal: 14 · Live: 3 · Upcoming: 6 · Done: 5\n• Priya: 5 appts (2 done, 1 live)\n• Rohan: 4 appts (2 done)',
  },
  {
    key: 'free',
    group: 'Floor & Operations',
    title: 'Open Walk-In Slots',
    keywords: ['free', 'slots'],
    audience: 'All Staff',
    description: 'Hourly free-chair availability today on the staff member’s branch for walk-in readiness.',
    sampleReply:
      'Open Walk-In Slots (2026-12-28)\nMaitri Garden · 6 stations\n• 3:00 PM–4:00 PM: 2/6 open\n• 5:00 PM–6:00 PM: 4/6 open',
  },
  {
    key: 'waitlist',
    group: 'Floor & Operations',
    title: "Today's Waitlist",
    keywords: ['waitlist', 'waiting'],
    audience: 'All Staff',
    description: 'Own-branch waiting clients (service, window, preferred stylist — zero phone numbers).',
    sampleReply:
      "Today's Waitlist (2026-12-28)\nMaitri Garden · 2 waiting\n1. Balayage · Evening\n   Stylist: Priya · Waiting",
  },
  {
    key: 'rates',
    group: 'Floor & Operations',
    title: 'Service Rate Card',
    keywords: ['rates', 'prices'],
    argsHint: '[category]',
    audience: 'All Staff',
    description: 'Quick price & duration lookup for own branch. Supports filters like "rates hair" or "rates facial".',
    sampleReply:
      'Service Rates (hair)\nMaitri Garden\n• Precision Haircut (45m) — ₹850\n• Global Hair Colour (90m) — ₹3,500',
  },
  {
    key: 'stock',
    group: 'Floor & Operations',
    title: 'Low-Stock Alerts',
    keywords: ['stock', 'lowstock'],
    audience: 'All Staff',
    description: 'Lists backbar supplies and retail products currently at or below threshold on own branch.',
    sampleReply:
      'Low Stock Alert (2)\nMaitri Garden\n• Keratin Serum 250ml: 2 bottles left (min 5)\n• Developer 20 Vol: 1 bottle left (min 4)',
  },
  {
    key: 'commission',
    group: 'Personal HR & Earnings',
    title: 'My Commission',
    keywords: ['commission', 'earnings'],
    argsHint: '[month(s)] [year]',
    audience: 'Own Data',
    description:
      'Bare command returns last 12 months. Pass "commission mar", "commission jan, feb", or "commission mar 2026".',
    sampleReply:
      'Commission — Mar 2026\nStaff: Priya\n• Services: 28 → ₹4,820\n• Retail: 6 → ₹640\n• Total Earned: ₹5,460\n• Payslip Status: PAID',
  },
  {
    key: 'attendance',
    group: 'Personal HR & Earnings',
    title: 'Attendance & Shift',
    keywords: ['attendance', 'shift'],
    argsHint: '[month(s)] [year]',
    audience: 'Own Data',
    description:
      'Shift timing, Weekly Off, today’s check-in, and monthly Present / Late / Half Day / Absent / Hours counts.',
    sampleReply:
      'Attendance & Shift\nShift: 09:30–19:30 · Off: Wednesday\nDec 2026\nPresent: 19 · Late: 1 · Half Day: 0 · Absent: 0 · Leave: 1\nHours: 171.5h (OT 4.0h)',
  },
  {
    key: 'leave',
    group: 'Personal HR & Earnings',
    title: 'My Leave Balance',
    keywords: ['leave', 'leaves'],
    audience: 'Own Data',
    description: 'Remaining vs used Earned (EL), Sick (SL), Casual (CL) leaves and LOP days.',
    sampleReply:
      'My Leave Balance\nPriya\n• Earned (EL): 11 left (4/15 used)\n• Sick (SL): 10 left (2/12 used)\n• Casual (CL): 9 left (3/12 used)\n• Loss of Pay (LOP): 0 days',
  },
  {
    key: 'eod',
    group: 'Manager Only',
    title: 'Branch EOD Summary',
    keywords: ['summary', 'eod'],
    audience: 'Manager / Owner',
    description: 'Own-branch bookings, completed/no-show counts, collected revenue, and Cash Shift status.',
    sampleReply:
      'Branch EOD Summary (2026-12-28)\nMaitri Garden\n• Bookings: 18 (Done: 14 · No Show: 1 · Cancelled: 1)\n• Paid Invoices: 14\n• Collected Revenue: ₹24,650\n• Cash Shift: Open (Expected Cash ₹6,400)',
  },
  {
    key: 'dues',
    group: 'Manager Only',
    title: 'Pending Dues',
    keywords: ['dues', 'pending'],
    audience: 'Manager / Owner',
    description: 'Lists unpaid/pending invoices for own branch (first name only — zero client phone numbers).',
    sampleReply:
      'Pending Dues (2)\nMaitri Garden · Total ₹4,200\n• INV-SLN-1042: Neha — ₹2,700\n• INV-SLN-1049: Kabir — ₹1,500',
  },
];

const GROUP_ORDER: TriggerGroup[] = [
  'Menu & Schedule',
  'Floor & Operations',
  'Personal HR & Earnings',
  'Manager Only',
];

interface StaffBotLogRow {
  _id: string;
  branchId: string;
  staffId: string;
  staffName: string;
  staffRole: string;
  phoneLast4: string;
  rawCommand: string;
  triggerKey: string;
  argsLabel?: string;
  replyStatus: 'sent' | 'denied_role' | 'send_failed';
  replyPreview?: string;
  createdAt: string;
}

export const SalonStaffWhatsAppBotPanel: React.FC<SalonPolicyPanelProps> = ({
  policy,
  loading = false,
  saving = false,
  onSavePolicyPatch,
}) => {
  const { branches } = useBranch();
  const baseDraft = useMemo(
    () => ({
      bot: policy.staffWhatsAppBot || DEFAULT_SALON_POLICY.staffWhatsAppBot,
    }),
    [policy]
  );
  const [draft, setDraft, resetDraft] = useSyncedDraft(baseDraft);
  const [localSaving, setLocalSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'triggers' | 'logs'>('triggers');
  const [previewKey, setPreviewKey] = useState<TriggerKey | null>(null);
  const [copiedGuide, setCopiedGuide] = useState(false);

  // Audit Log state (90-day Owner visibility)
  const [logs, setLogs] = useState<StaffBotLogRow[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logBranchFilter, setLogBranchFilter] = useState('all');
  const [logTriggerFilter, setLogTriggerFilter] = useState('all');

  const { showToast, toastElement } = usePanelToast();

  const branchNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of branches) {
      map.set(b.id || b.branchId || 'main', b.name);
    }
    return map;
  }, [branches]);

  const fetchLogs = useCallback(async () => {
    setLogsLoading(true);
    try {
      const qs = new URLSearchParams();
      if (logBranchFilter !== 'all') qs.set('branchId', logBranchFilter);
      if (logTriggerFilter !== 'all') qs.set('triggerKey', logTriggerFilter);
      qs.set('limit', '80');
      const res = await apiClient<{ success?: boolean; logs?: StaffBotLogRow[] }>(
        `/api/salon/staff-bot/logs?${qs.toString()}`
      );
      if (res?.success && Array.isArray(res.logs)) {
        setLogs(res.logs);
      }
    } catch {
      // Quietly keep previous list on transient network hiccup
    } finally {
      setLogsLoading(false);
    }
  }, [logBranchFilter, logTriggerFilter]);

  useEffect(() => {
    if (activeTab === 'logs') {
      void fetchLogs();
    }
  }, [activeTab, fetchLogs]);

  const enabledCount = useMemo(() => {
    const tr = draft.bot.triggers;
    return Object.values(tr).filter(Boolean).length;
  }, [draft.bot.triggers]);

  const handleSave = async () => {
    setLocalSaving(true);
    try {
      const ok = await onSavePolicyPatch(
        {
          staffWhatsAppBot: {
            enabled: draft.bot.enabled,
            suppressClientSlaAndAi: draft.bot.suppressClientSlaAndAi,
            hideClientPhoneNumbers: true,
            triggers: draft.bot.triggers,
          },
        },
        'Staff WhatsApp Self-Service Bot settings saved'
      );
      if (ok) {
        resetDraft();
        showToast('Staff WhatsApp Bot settings saved', 'success');
      } else {
        showToast('Could not save Staff Bot settings', 'error');
      }
    } finally {
      setLocalSaving(false);
    }
  };

  const handleCopyGroupGuide = async () => {
    const guideText = [
      'Salon Staff WhatsApp Self-Service Guide',
      'Send any single word below to our salon WhatsApp number from your registered mobile:',
      '',
      '• menu — Open clickable options list',
      '• schedule / today — Your bookings today',
      '• next — Your next client & notes',
      '• kal / tomorrow — Tomorrow bookings & shift',
      '• week — Next 7 days summary',
      '• floor / salon — Branch floor load',
      '• free / slots — Open walk-in slots',
      '• rates (or: rates hair) — Menu prices',
      '• stock — Low-stock items',
      '• commission (or: commission mar / jan, feb) — Your commission',
      '• attendance (or: attendance feb) — Shift & attendance',
      '• leave — Your EL/SL/CL balance',
      '',
      '(Free & instant · Client phone numbers are never shared.)',
    ].join('\n');

    try {
      await navigator.clipboard.writeText(guideText);
      setCopiedGuide(true);
      showToast('Staff group guide copied to clipboard', 'success');
      setTimeout(() => setCopiedGuide(false), 2500);
    } catch {
      showToast('Could not access clipboard', 'error');
    }
  };

  const toggleTrigger = (key: TriggerKey, checked: boolean) => {
    setDraft((prev) => ({
      bot: {
        ...prev.bot,
        triggers: {
          ...prev.bot.triggers,
          [key]: checked,
        },
      },
    }));
  };

  return (
    <div data-settings-anchor="salon-staff-whatsapp-bot" className="space-y-4">
      {toastElement}

      {/* Top Master Governance Card */}
      <div className={SALON_GOV_CARD_CLASS}>
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0" />
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                Staff WhatsApp Self-Service Bot
              </h4>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
              Roster stylists check schedules, floor slots, commission &amp; leaves via WhatsApp with zero portal login, ₹0 Meta 24h reply fee, and 0 Pipo AI credits.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleCopyGroupGuide()}
            className="tahoe-touch-target min-h-[44px] sm:min-h-[34px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.07] dark:hover:bg-white/[0.12] border border-slate-200/80 dark:border-white/[0.1] text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0"
          >
            {copiedGuide ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedGuide ? 'Copied Guide' : 'Copy Staff Guide'}</span>
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08]">
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Active Commands</div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {enabledCount} / {TRIGGER_CATALOG.length}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08]">
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Meta Reply Cost</div>
            <div className="text-sm font-semibold text-[#0f766e] dark:text-teal-400 tabular-nums mt-0.5">
              ₹0 (24h Window)
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08]">
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Pipo Credits</div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
              0 Cr / query
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08]">
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Matching Mode</div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
              Exact Keyword
            </div>
          </div>
        </div>

        {/* Master & Privacy Switches */}
        <div className="space-y-2">
          <div className={SALON_GOV_SWITCH_ROW_CLASS}>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Enable Staff WhatsApp Self-Service Bot
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                Matches strictly against active staff mobile numbers in your salon roster
              </div>
            </div>
            <TahoeSwitch
              checked={draft.bot.enabled}
              disabled={loading}
              onChange={(val) =>
                setDraft((prev) => ({ bot: { ...prev.bot, enabled: val } }))
              }
              label="Toggle Staff WhatsApp Bot"
            />
          </div>

          <div className={SALON_GOV_SWITCH_ROW_CLASS}>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Keep Threads Visible &amp; Skip Client SLA Alerts
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                Owner sees every staff query in Chats (tagged staff_self_service), without false SLA alarms or AI customer replies
              </div>
            </div>
            <TahoeSwitch
              checked={draft.bot.suppressClientSlaAndAi}
              disabled={loading || !draft.bot.enabled}
              onChange={(val) =>
                setDraft((prev) => ({
                  bot: { ...prev.bot, suppressClientSlaAndAi: val },
                }))
              }
              label="Skip client SLA alerts for staff queries"
            />
          </div>

          <div className={SALON_GOV_SWITCH_ROW_CLASS}>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400 shrink-0" />
                <span>Hide Client Phone Numbers (Hard Anti-Leak)</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                Staff replies display first name &amp; chair only — client phone numbers are never exposed
              </div>
            </div>
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0f766e]/10 dark:bg-teal-500/15 border border-[#0f766e]/20 dark:border-teal-400/20 text-[10.5px] font-semibold text-[#0f766e] dark:text-teal-300 shrink-0">
              <Lock className="w-3 h-3" />
              <span>Always On</span>
            </span>
          </div>
        </div>

        {/* Sub-view Switcher */}
        <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <SalonSegmentedControl
            layoutId="salon-staff-bot-subtab"
            ariaLabel="Staff WhatsApp Bot view"
            value={activeTab}
            onChange={(val) => setActiveTab(val as 'triggers' | 'logs')}
            shape="rect"
            options={[
              { value: 'triggers', label: `Triggers (${TRIGGER_CATALOG.length})` },
              { value: 'logs', label: 'Query Audit Log' },
            ]}
          />
          {activeTab === 'triggers' && (
            <span className="text-[11px] text-slate-500 dark:text-zinc-400 inline-flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-[#0f766e] dark:text-teal-400 shrink-0" />
              <span>Default keywords are locked so triggers stay predictable</span>
            </span>
          )}
        </div>
      </div>

      {/* TAB 1: LOCKED DEFAULT TRIGGERS */}
      {activeTab === 'triggers' && (
        <div className="space-y-4">
          {GROUP_ORDER.map((groupName) => {
            const items = TRIGGER_CATALOG.filter((t) => t.group === groupName);
            return (
              <div key={groupName} className={SALON_GOV_CARD_CLASS}>
                <div className="flex items-center justify-between gap-2">
                  <h5 className="text-xs font-semibold text-slate-900 dark:text-white tracking-tight">
                    {groupName}
                  </h5>
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    {items.filter((i) => draft.bot.triggers[i.key]).length}/{items.length} active
                  </span>
                </div>

                {/* Desktop Table View (>= 1024px) */}
                <div className="hidden lg:block overflow-x-auto rounded-xl border border-slate-200/75 dark:border-white/[0.08]">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/90 dark:bg-white/[0.03] border-b border-slate-200/75 dark:border-white/[0.08] text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        <th className="py-2 px-3 text-left">Command</th>
                        <th className="py-2 px-3 text-left">Locked Keyword(s)</th>
                        <th className="py-2 px-3 text-center">Access</th>
                        <th className="py-2 px-3 text-center">Preview</th>
                        <th className="py-2 px-3 text-center">Enabled</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/65 dark:divide-white/[0.07]">
                      {items.map((item) => {
                        const isOn = Boolean(draft.bot.triggers[item.key]);
                        const isPreviewing = previewKey === item.key;
                        return (
                          <React.Fragment key={item.key}>
                            <tr className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors">
                              <td className="py-2.5 px-3 align-top max-w-[260px]">
                                <div className="font-semibold text-slate-900 dark:text-white">
                                  {item.title}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug">
                                  {item.description}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 align-top">
                                <div className="flex flex-wrap gap-1">
                                  {item.keywords.map((kw) => (
                                    <span
                                      key={kw}
                                      className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.07] border border-slate-200/80 dark:border-white/[0.1] font-mono text-[11px] font-medium text-slate-800 dark:text-zinc-200"
                                    >
                                      {kw}
                                    </span>
                                  ))}
                                  {item.argsHint && (
                                    <span className="px-2 py-0.5 rounded-md bg-[#0f766e]/10 dark:bg-teal-500/15 border border-[#0f766e]/20 dark:border-teal-400/20 font-mono text-[10.5px] font-semibold text-[#0f766e] dark:text-teal-300">
                                      {item.argsHint}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 align-top text-center">
                                <span
                                  className={`inline-flex px-2 py-0.5 rounded-md text-[10.5px] font-semibold whitespace-nowrap ${
                                    item.audience === 'Manager / Owner'
                                      ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/25'
                                      : 'bg-slate-100 text-slate-700 dark:bg-white/[0.06] dark:text-zinc-300 border border-slate-200/70 dark:border-white/[0.08]'
                                  }`}
                                >
                                  {item.audience}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 align-top text-center">
                                <button
                                  type="button"
                                  onClick={() => setPreviewKey(isPreviewing ? null : item.key)}
                                  className="h-7 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-slate-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>{isPreviewing ? 'Hide' : 'Preview'}</span>
                                </button>
                              </td>
                              <td className="py-2.5 px-3 align-top text-center">
                                <div className="inline-flex justify-center">
                                  <TahoeSwitch
                                    checked={isOn}
                                    disabled={loading || !draft.bot.enabled}
                                    onChange={(val) => toggleTrigger(item.key, val)}
                                    label={`Toggle ${item.title}`}
                                    size="mini"
                                  />
                                </div>
                              </td>
                            </tr>
                            {isPreviewing && (
                              <tr className="bg-slate-50/70 dark:bg-white/[0.02]">
                                <td colSpan={5} className="p-3">
                                  <div className="max-w-md rounded-2xl rounded-tl-sm bg-emerald-50/90 dark:bg-[#17302a] border border-emerald-200/80 dark:border-emerald-700/40 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-slate-800 dark:text-zinc-100 whitespace-pre-line font-sans">
                                    {item.sampleReply}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile & Tablet Stacked Cards (< 1024px) */}
                <div className="lg:hidden space-y-2.5">
                  {items.map((item) => {
                    const isOn = Boolean(draft.bot.triggers[item.key]);
                    const isPreviewing = previewKey === item.key;
                    return (
                      <div
                        key={item.key}
                        className="p-3 rounded-xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/75 dark:border-white/[0.08] space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-white">
                              {item.title}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug">
                              {item.description}
                            </p>
                          </div>
                          <TahoeSwitch
                            checked={isOn}
                            disabled={loading || !draft.bot.enabled}
                            onChange={(val) => toggleTrigger(item.key, val)}
                            label={`Toggle ${item.title}`}
                            size="mini"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-1">
                          {item.keywords.map((kw) => (
                            <span
                              key={kw}
                              className="px-2 py-0.5 rounded-md bg-white dark:bg-white/[0.07] border border-slate-200/80 dark:border-white/[0.1] font-mono text-[11px] text-slate-800 dark:text-zinc-200"
                            >
                              {kw}
                            </span>
                          ))}
                          {item.argsHint && (
                            <span className="px-2 py-0.5 rounded-md bg-[#0f766e]/10 dark:bg-teal-500/15 border border-[#0f766e]/20 font-mono text-[10.5px] font-semibold text-[#0f766e] dark:text-teal-300">
                              {item.argsHint}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${
                              item.audience === 'Manager / Owner'
                                ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/25'
                                : 'bg-white text-slate-600 dark:bg-white/[0.06] dark:text-zinc-300 border border-slate-200/70 dark:border-white/[0.08]'
                            }`}
                          >
                            {item.audience}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPreviewKey(isPreviewing ? null : item.key)}
                            className="tahoe-touch-target min-h-[36px] px-2.5 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.1] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>{isPreviewing ? 'Hide Preview' : 'Preview Reply'}</span>
                          </button>
                        </div>

                        {isPreviewing && (
                          <div className="rounded-xl rounded-tl-sm bg-emerald-50/90 dark:bg-[#17302a] border border-emerald-200/80 dark:border-emerald-700/40 px-3 py-2 text-[11.5px] leading-relaxed text-slate-800 dark:text-zinc-100 whitespace-pre-line">
                            {item.sampleReply}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <SalonSaveButton
            saving={saving || localSaving}
            disabled={loading}
            onClick={() => void handleSave()}
          />
        </div>
      )}

      {/* TAB 2: 90-DAY OWNER QUERY AUDIT LOG */}
      {activeTab === 'logs' && (
        <div className={SALON_GOV_CARD_CLASS}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <h5 className="text-xs font-semibold text-slate-900 dark:text-white">
                Recent Staff Bot Queries (90-Day Audit Log)
              </h5>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                Full visibility into who asked for what across your salon branches
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SalonSelect
                aria-label="Filter logs by branch"
                value={logBranchFilter}
                onValueChange={setLogBranchFilter}
                className="h-8 px-2.5 rounded-xl bg-white dark:bg-[#14161c] border border-slate-200/85 dark:border-white/[0.1] text-xs text-slate-800 dark:text-zinc-200"
              >
                <option value="all">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id || b.branchId} value={b.id || b.branchId}>
                    {b.name}
                  </option>
                ))}
              </SalonSelect>
              <SalonSelect
                aria-label="Filter logs by command"
                value={logTriggerFilter}
                onValueChange={setLogTriggerFilter}
                className="h-8 px-2.5 rounded-xl bg-white dark:bg-[#14161c] border border-slate-200/85 dark:border-white/[0.1] text-xs text-slate-800 dark:text-zinc-200"
              >
                <option value="all">All Commands</option>
                {TRIGGER_CATALOG.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.title}
                  </option>
                ))}
              </SalonSelect>
              <button
                type="button"
                onClick={() => void fetchLogs()}
                disabled={logsLoading}
                className="h-8 px-3 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.07] dark:hover:bg-white/[0.12] border border-slate-200/80 dark:border-white/[0.1] text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${logsLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {logs.length === 0 ? (
            <div className="p-8 text-center rounded-xl border border-dashed border-slate-300/80 dark:border-white/15 text-xs text-slate-500 dark:text-zinc-400">
              {logsLoading
                ? 'Loading staff bot queries...'
                : 'No staff WhatsApp bot queries recorded yet for this filter.'}
            </div>
          ) : (
            <>
              <div className="hidden lg:block overflow-x-auto rounded-xl border border-slate-200/75 dark:border-white/[0.08]">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/90 dark:bg-white/[0.03] border-b border-slate-200/75 dark:border-white/[0.08] text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      <th className="py-2 px-3 text-left">Staff</th>
                      <th className="py-2 px-3 text-left">Branch</th>
                      <th className="py-2 px-3 text-left">Asked Command</th>
                      <th className="py-2 px-3 text-center">Status</th>
                      <th className="py-2 px-3 text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/65 dark:divide-white/[0.07]">
                    {logs.map((row) => (
                      <tr key={row._id} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02]">
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {row.staffName}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                            {row.staffRole} · ••••{row.phoneLast4}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-zinc-300">
                          {branchNameById.get(row.branchId) || row.branchId}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.07] text-slate-800 dark:text-zinc-200">
                            {row.rawCommand}
                          </span>
                          {row.argsLabel && (
                            <span className="ml-1.5 text-[11px] text-slate-500 dark:text-zinc-400">
                              ({row.argsLabel})
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${
                              row.replyStatus === 'sent'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : row.replyStatus === 'denied_role'
                                ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                            }`}
                          >
                            {row.replyStatus === 'sent'
                              ? 'Replied'
                              : row.replyStatus === 'denied_role'
                              ? 'Role Blocked'
                              : 'Send Failed'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                          {new Date(row.createdAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="lg:hidden space-y-2">
                {logs.map((row) => (
                  <div
                    key={row._id}
                    className="p-3 rounded-xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/75 dark:border-white/[0.08] space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {row.staffName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                          {branchNameById.get(row.branchId) || row.branchId} · ••••{row.phoneLast4}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold shrink-0 ${
                          row.replyStatus === 'sent'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : row.replyStatus === 'denied_role'
                            ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                        }`}
                      >
                        {row.replyStatus === 'sent'
                          ? 'Replied'
                          : row.replyStatus === 'denied_role'
                          ? 'Blocked'
                          : 'Failed'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono px-1.5 py-0.5 rounded bg-white dark:bg-white/[0.07] border border-slate-200/70 dark:border-white/[0.08] text-slate-800 dark:text-zinc-200 truncate">
                        {row.rawCommand}
                      </span>
                      <span className="text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                        {new Date(row.createdAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
