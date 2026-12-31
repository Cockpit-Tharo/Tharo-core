'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import {
  openFunctionGroupsManager,
  type ClientFunctionGroup,
} from '@/weds/lib/functionGroups';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { WeddingSplitInspector } from './WeddingSplitInspector';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import {
  WEDDING_SLATE_INPUT_CLASS,
  WEDDING_SLATE_TEXTAREA_CLASS,
  WeddingTahoeToggle,
} from './WeddingFormControls';

export type WeddingAutomationCategory =
  | 'rsvp'
  | 'ceremonies'
  | 'logistics'
  | 'vendors_hosts'
  | 'post_wedding';

export type WeddingAutomationTriggerType =
  | 'rsvp_pending_chaser'
  | 'ceremony_briefing'
  | 'missing_travel_nudge'
  | 'missing_id_nudge'
  | 'room_reveal_alert'
  | 'host_daily_digest'
  | 'vendor_snapshots'
  | 'post_wedding_album'
  | 'custom_schedule';

export interface WeddingAutomationRuleRecord {
  _id: string;
  agencyId: string;
  weddingId: string;
  ruleKey: string;
  isSystemBlueprint: boolean;
  category: WeddingAutomationCategory;
  name: string;
  description: string;
  enabled: boolean;
  triggerType: WeddingAutomationTriggerType;
  offsetHours: number;
  scheduleTimeLocal: string;
  audienceFilter: {
    rsvpStatus?: 'all' | 'pending' | 'maybe' | 'confirmed';
    side?: 'all' | 'bride' | 'groom';
    ceremonyId?: string;
    functionGroupId?: string;
    outstationOnly?: boolean;
    missingTravel?: boolean;
    missingId?: boolean;
  };
  templateName: string;
  templateLanguage: string;
  customVariables?: Record<string, string>;
  messageBodyOverride: string;
  quietHours: {
    enabled: boolean;
    startLocal: string;
    endLocal: string;
  };
  respectOptOut: boolean;
  respectPrivateVenues: boolean;
  respectRoomVisibility: boolean;
  targetSubTab: string;
  lastRunAt?: string | null;
  nextRunAt?: string | null;
  sentCount: number;
  skippedCount: number;
  failedCount: number;
}

export interface WeddingAutomationRunLogRecord {
  _id: string;
  ruleId: string;
  ruleKey: string;
  ruleName: string;
  runWindowKey: string;
  triggeredBy: 'scheduler' | 'manual_sync' | 'test_send';
  triggeredAt: string;
  status: 'completed' | 'skipped' | 'partial' | 'failed';
  targetedCount: number;
  sentCount: number;
  skippedCount: number;
  failedCount: number;
  skipReasons?: Record<string, number>;
  sampleRecipients?: string[];
  errorSummary?: string;
}

interface AudiencePreviewPayload {
  matchingCount: number;
  skippedCount: number;
  skipReasons: Record<string, number>;
  targetLabel: string;
  sampleHouseholds: Array<{
    _id: string;
    householdName: string;
    rsvpStatus: string;
    side: string;
  }>;
  renderedSamplePreview: string;
}

const SKIP_REASON_LABELS: Record<string, string> = {
  opted_out: 'Opted Out',
  quiet_hours: 'Quiet Hours',
  already_sent_idempotent: 'Already Sent',
  sender_offboarded: 'Sender Offboarded',
  room_visibility_off: 'Rooms Hidden from Guests',
  uninvited_ceremony: 'Not Invited to Ceremony',
  missing_phone: 'Missing Phone',
  declined: 'Declined RSVP',
  zero_delta: 'Zero Activity Delta',
  vendor_phone_unset: 'Vendor Phone Unset',
};

const VARIABLE_CHIPS = [
  '{{salutation}}',
  '{{household_name}}',
  '{{couple_names}}',
  '{{ceremony_title}}',
  '{{ceremony_time}}',
  '{{venue_name}}',
  '{{portal_link}}',
];

const OFFSET_PRESETS = [
  { value: '-168', label: '7 days before (-168h)' },
  { value: '-120', label: '5 days before (-120h)' },
  { value: '-72', label: '3 days before (-72h)' },
  { value: '-48', label: '2 days before (-48h)' },
  { value: '-24', label: '24 hours before (-24h)' },
  { value: '-6', label: '6 hours before (-6h)' },
  { value: '-2', label: '2 hours before (-2h)' },
  { value: '0', label: 'Event day (0h)' },
  { value: '12', label: '12 hours after (+12h)' },
  { value: '24', label: '24 hours after (+24h)' },
];

interface WeddingAutomateRuleInspectorProps {
  isOpen: boolean;
  mode: 'create' | 'edit' | null;
  rule: WeddingAutomationRuleRecord | null;
  weddingId: string | null;
  venueTimezone: string;
  ceremonies: any[];
  functionGroups?: Array<Pick<ClientFunctionGroup, 'groupId' | 'label'>>;
  templates: any[];
  initialTab?: 'config' | 'logs';
  onClose: () => void;
  onSaved: (savedRule: WeddingAutomationRuleRecord, notice: string) => Promise<void> | void;
  onDeleted: (ruleId: string) => Promise<void> | void;
  onNavigateWeddingSubTab: (subTab: string) => void;
  onError: (message: string) => void;
}

export const WeddingAutomateRuleInspector: React.FC<WeddingAutomateRuleInspectorProps> = ({
  isOpen,
  mode,
  rule,
  weddingId,
  venueTimezone,
  ceremonies,
  functionGroups = [],
  templates,
  initialTab = 'config',
  onClose,
  onSaved,
  onDeleted,
  onNavigateWeddingSubTab,
  onError,
}) => {
  const [activeTab, setActiveTab] = useState<'config' | 'logs'>(initialTab);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const deleteBtnRef = useRef<HTMLButtonElement | null>(null);

  // Editable Form State
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<WeddingAutomationCategory>('ceremonies');
  const [triggerType, setTriggerType] = useState<WeddingAutomationTriggerType>('custom_schedule');
  const [enabled, setEnabled] = useState(true);
  const [offsetHours, setOffsetHours] = useState('-24');
  const [scheduleTimeLocal, setScheduleTimeLocal] = useState('10:00');
  const [rsvpStatus, setRsvpStatus] = useState<'all' | 'pending' | 'maybe' | 'confirmed'>('all');
  const [side, setSide] = useState<'all' | 'bride' | 'groom'>('all');
  const [ceremonyId, setCeremonyId] = useState('');
  const [functionGroupId, setFunctionGroupId] = useState('');
  const [outstationOnly, setOutstationOnly] = useState(false);
  const [missingTravel, setMissingTravel] = useState(false);
  const [missingId, setMissingId] = useState(false);
  const [templateName, setTemplateName] = useState('tharo_wedding_utility_v1');
  const [messageBodyOverride, setMessageBodyOverride] = useState('');
  const [quietEnabled, setQuietEnabled] = useState(true);
  const [quietStart, setQuietStart] = useState('22:00');
  const [quietEnd, setQuietEnd] = useState('07:00');

  // Audience Preview & Test Send State
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState<AudiencePreviewPayload | null>(null);
  const [testPhone, setTestPhone] = useState('');
  const [testSending, setTestSending] = useState(false);
  const [testSentBanner, setTestSentBanner] = useState<string | null>(null);

  // Run Logs State
  const [logsLoading, setLogsLoading] = useState(false);
  const [logs, setLogs] = useState<WeddingAutomationRunLogRecord[]>([]);
  const [logsTotal, setLogsTotal] = useState(0);
  const [logsPage, setLogsPage] = useState(1);

  useEffect(() => {
    setActiveTab(mode === 'create' ? 'config' : initialTab);
  }, [initialTab, mode, rule?._id]);

  useEffect(() => {
    setTestSentBanner(null);
    setDeleteConfirmOpen(false);
    if (mode === 'create') {
      setName('');
      setDescription('');
      setCategory('ceremonies');
      setTriggerType('custom_schedule');
      setEnabled(true);
      setOffsetHours('-24');
      setScheduleTimeLocal('10:00');
      setRsvpStatus('confirmed');
      setSide('all');
      setCeremonyId('');
      setFunctionGroupId('');
      setOutstationOnly(false);
      setMissingTravel(false);
      setMissingId(false);
      setTemplateName('tharo_wedding_utility_v1');
      setMessageBodyOverride(
        'Namaste {{salutation}} {{household_name}}! A warm reminder from {{couple_names}}: {{portal_link}}'
      );
      setQuietEnabled(true);
      setQuietStart('22:00');
      setQuietEnd('07:00');
      setPreviewData(null);
      return;
    }
    if (rule) {
      setName(rule.name || '');
      setDescription(rule.description || '');
      setCategory(rule.category || 'ceremonies');
      setTriggerType(rule.triggerType || 'custom_schedule');
      setEnabled(Boolean(rule.enabled));
      setOffsetHours(String(rule.offsetHours ?? -24));
      setScheduleTimeLocal(rule.scheduleTimeLocal || '10:00');
      setRsvpStatus(rule.audienceFilter?.rsvpStatus || 'all');
      setSide(rule.audienceFilter?.side || 'all');
      setCeremonyId(rule.audienceFilter?.ceremonyId || '');
      setFunctionGroupId(rule.audienceFilter?.functionGroupId || '');
      setOutstationOnly(Boolean(rule.audienceFilter?.outstationOnly));
      setMissingTravel(Boolean(rule.audienceFilter?.missingTravel));
      setMissingId(Boolean(rule.audienceFilter?.missingId));
      setTemplateName(rule.templateName || 'tharo_wedding_utility_v1');
      setMessageBodyOverride(rule.messageBodyOverride || '');
      setQuietEnabled(rule.quietHours?.enabled !== false);
      setQuietStart(rule.quietHours?.startLocal || '22:00');
      setQuietEnd(rule.quietHours?.endLocal || '07:00');
    }
  }, [mode, rule]);

  const fetchAudiencePreview = useCallback(async () => {
    if (!weddingId || !rule?._id || mode !== 'edit') return;
    setPreviewLoading(true);
    try {
      const out = await weddingApiFetch<AudiencePreviewPayload>(
        `/planner/weddings/${encodeURIComponent(weddingId)}/automations/${encodeURIComponent(rule._id)}/audience-preview`
      );
      setPreviewData(out);
    } catch {
      setPreviewData(null);
    } finally {
      setPreviewLoading(false);
    }
  }, [mode, rule?._id, weddingId]);

  const fetchRuleLogs = useCallback(
    async (pageNum = 1) => {
      if (!weddingId || !rule?._id || mode !== 'edit') return;
      setLogsLoading(true);
      try {
        const out = await weddingApiFetch<{
          logs: WeddingAutomationRunLogRecord[];
          total: number;
          page: number;
        }>(
          `/planner/weddings/${encodeURIComponent(weddingId)}/automations/${encodeURIComponent(rule._id)}/logs?page=${pageNum}&limit=12`
        );
        setLogs(Array.isArray(out?.logs) ? out.logs : []);
        setLogsTotal(Number(out?.total || 0));
        setLogsPage(Number(out?.page || pageNum));
      } catch (err: any) {
        onError(err?.message || 'Unable to load automation execution history.');
      } finally {
        setLogsLoading(false);
      }
    },
    [mode, onError, rule?._id, weddingId]
  );

  useEffect(() => {
    if (!isOpen || mode !== 'edit' || !rule?._id) return;
    void fetchAudiencePreview();
    if (activeTab === 'logs') {
      void fetchRuleLogs(1);
    }
  }, [isOpen, mode, rule?._id, activeTab, fetchAudiencePreview, fetchRuleLogs]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!weddingId) return;
    if (name.trim().length < 2) {
      onError('Rule name must be at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        category,
        triggerType,
        enabled,
        offsetHours: Math.max(-720, Math.min(720, Number(offsetHours) || 0)),
        scheduleTimeLocal: /^\d{2}:\d{2}$/.test(scheduleTimeLocal.trim())
          ? scheduleTimeLocal.trim()
          : '10:00',
        audienceFilter: {
          rsvpStatus,
          side,
          ceremonyId,
          functionGroupId,
          outstationOnly,
          missingTravel,
          missingId,
        },
        templateName: templateName || 'tharo_wedding_utility_v1',
        messageBodyOverride,
        quietHours: {
          enabled: quietEnabled,
          startLocal: /^\d{2}:\d{2}$/.test(quietStart.trim()) ? quietStart.trim() : '22:00',
          endLocal: /^\d{2}:\d{2}$/.test(quietEnd.trim()) ? quietEnd.trim() : '07:00',
        },
      };

      if (mode === 'create') {
        const res = await weddingApiFetch<{ rule: WeddingAutomationRuleRecord }>(
          `/planner/weddings/${encodeURIComponent(weddingId)}/automations`,
          { method: 'POST', body: JSON.stringify(payload) }
        );
        await onSaved(res.rule, `Created custom rule "${res.rule.name}"`);
      } else if (rule?._id) {
        const res = await weddingApiFetch<{ rule: WeddingAutomationRuleRecord }>(
          `/planner/weddings/${encodeURIComponent(weddingId)}/automations/${encodeURIComponent(rule._id)}`,
          { method: 'PATCH', body: JSON.stringify(payload) }
        );
        await onSaved(res.rule, `Saved "${res.rule.name}"`);
        void fetchAudiencePreview();
      }
    } catch (err: any) {
      onError(err?.message || 'Unable to save wedding automation rule.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestSend = async () => {
    if (!weddingId || !rule?._id) return;
    if (!testPhone.trim()) {
      onError('Enter your WhatsApp phone number to receive a test preview.');
      return;
    }
    setTestSending(true);
    setTestSentBanner(null);
    try {
      const out = await weddingApiFetch<{
        sent: boolean;
        recipientPhoneE164: string;
        renderedBody: string;
      }>(
        `/planner/weddings/${encodeURIComponent(weddingId)}/automations/${encodeURIComponent(rule._id)}/test-send`,
        {
          method: 'POST',
          body: JSON.stringify({ phone: testPhone.trim() }),
        }
      );
      setTestSentBanner(`Preview sent to ${out.recipientPhoneE164}`);
      if (activeTab === 'logs') void fetchRuleLogs(1);
    } catch (err: any) {
      onError(err?.message || 'Unable to send test preview.');
    } finally {
      setTestSending(false);
    }
  };

  const handleDelete = async () => {
    if (!weddingId || !rule?._id || rule.isSystemBlueprint) return;
    setDeleting(true);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(weddingId)}/automations/${encodeURIComponent(rule._id)}`,
        { method: 'DELETE' }
      );
      setDeleteConfirmOpen(false);
      await onDeleted(rule._id);
    } catch (err: any) {
      onError(err?.message || 'Unable to delete automation rule.');
    } finally {
      setDeleting(false);
    }
  };

  const templateOptions = [
    { name: 'tharo_wedding_utility_v1', title: 'Wedding Concierge Utility (Default)' },
    ...(Array.isArray(templates) ? templates : []).filter(
      (t) => t?.name && t.name !== 'tharo_wedding_utility_v1'
    ),
  ];

  const totalPages = Math.max(1, Math.ceil(logsTotal / 12));

  return (
    <WeddingSplitInspector
      isOpen={isOpen}
      panelKey={mode === 'create' ? 'create-rule' : rule ? `rule-${rule._id}` : null}
      onClose={onClose}
      size="standard"
      workspaceId="wedding-os-workspace"
      ariaLabel="Wedding automation rule inspector"
    >
      {isOpen && (
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
          {/* Header */}
          <div className="shrink-0 p-4 pb-3 border-b border-slate-200/75 dark:border-white/[0.08] space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="px-2 py-0.5 rounded-md bg-teal-500/12 text-teal-800 dark:text-teal-300 text-[10.5px] font-semibold uppercase tracking-wide">
                    {mode === 'create'
                      ? 'New Rule'
                      : rule?.isSystemBlueprint
                      ? 'Wedding Blueprint'
                      : 'Custom Rule'}
                  </span>
                  <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                    {venueTimezone}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-1 leading-snug whitespace-normal break-words">
                  {mode === 'create' ? 'Create Wedding Automation' : rule?.name || 'Configure Rule'}
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close automation inspector"
                className="tahoe-touch-target relative w-8 h-8 rounded-xl text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {mode === 'edit' && rule && (
              <SalonSegmentedControl
                layoutId="wedding-automate-inspector-tabs"
                ariaLabel="Rule inspector views"
                equalWidth
                value={activeTab}
                onChange={(val) => setActiveTab(val as 'config' | 'logs')}
                options={[
                  { value: 'config', label: 'Timing & Audience' },
                  { value: 'logs', label: `Run Logs (${logsTotal || rule.sentCount + rule.skippedCount})` },
                ]}
              />
            )}
          </div>

          {/* Config / Create Form */}
          {(activeTab === 'config' || mode === 'create') && (
            <form onSubmit={handleSave} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none p-4 space-y-3.5">
                <WeddingTahoeToggle
                  checked={enabled}
                  onChange={setEnabled}
                  label={enabled ? 'Automation Active' : 'Automation Paused'}
                  description="Only active rules queue scheduled WhatsApp messages."
                />

                <div className="rounded-2xl bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      Rule Title
                    </span>
                    <input
                      type="text"
                      required
                      disabled={Boolean(rule?.isSystemBlueprint)}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Mehendi Bus Pickup Reminder"
                      className={`${WEDDING_SLATE_INPUT_CLASS} disabled:opacity-65`}
                    />
                  </label>

                  {mode === 'create' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          Category
                        </span>
                        <SalonSelect
                          value={category}
                          onChange={(e) => setCategory(e.target.value as WeddingAutomationCategory)}
                          className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                        >
                          <option value="rsvp">RSVP</option>
                          <option value="ceremonies">Ceremonies</option>
                          <option value="logistics">Logistics &amp; ID</option>
                          <option value="vendors_hosts">Hosts &amp; Vendors</option>
                          <option value="post_wedding">Post-Wedding</option>
                        </SalonSelect>
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          Trigger Type
                        </span>
                        <SalonSelect
                          value={triggerType}
                          onChange={(e) =>
                            setTriggerType(e.target.value as WeddingAutomationTriggerType)
                          }
                          className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                        >
                          <option value="custom_schedule">Custom Daily Clock</option>
                          <option value="ceremony_briefing">Ceremony Start Offset</option>
                          <option value="rsvp_pending_chaser">Pending RSVP Nudge</option>
                          <option value="missing_travel_nudge">Missing Travel Nudge</option>
                          <option value="missing_id_nudge">Missing ID Proof Nudge</option>
                        </SalonSelect>
                      </label>
                    </div>
                  )}

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      Notes
                    </span>
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Short internal description for your team"
                      className={WEDDING_SLATE_INPUT_CLASS}
                    />
                  </label>
                </div>

                {/* Timing & Schedule (evaluated in venueTimezone) */}
                <div className="rounded-2xl bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      Timing ({venueTimezone})
                    </span>
                  </div>

                  {triggerType !== 'host_daily_digest' && triggerType !== 'custom_schedule' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          Offset Preset
                        </span>
                        <SalonSelect
                          value={
                            OFFSET_PRESETS.some((p) => p.value === offsetHours)
                              ? offsetHours
                              : 'custom'
                          }
                          onChange={(e) => {
                            if (e.target.value !== 'custom') setOffsetHours(e.target.value);
                          }}
                          className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                        >
                          {OFFSET_PRESETS.map((p) => (
                            <option key={p.value} value={p.value}>
                              {p.label}
                            </option>
                          ))}
                          {!OFFSET_PRESETS.some((p) => p.value === offsetHours) && (
                            <option value="custom">Custom ({offsetHours}h)</option>
                          )}
                        </SalonSelect>
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          Custom Offset (Hours)
                        </span>
                        <input
                          type="number"
                          min={-720}
                          max={720}
                          value={offsetHours}
                          onChange={(e) => setOffsetHours(e.target.value)}
                          className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                        />
                      </label>
                    </div>
                  ) : (
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        Daily Local Dispatch Time ({venueTimezone})
                      </span>
                      <input
                        type="time"
                        value={scheduleTimeLocal}
                        onChange={(e) => setScheduleTimeLocal(e.target.value)}
                        className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                      />
                    </label>
                  )}
                </div>

                {/* Audience Filters */}
                {triggerType !== 'host_daily_digest' && triggerType !== 'vendor_snapshots' && (
                  <div className="rounded-2xl bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      Target Guest Families
                    </span>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          RSVP Filter
                        </span>
                        <SalonSelect
                          value={rsvpStatus}
                          onChange={(e) => setRsvpStatus(e.target.value as any)}
                          className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                        >
                          <option value="all">All Non-Declined</option>
                          <option value="pending">Pending RSVP Only</option>
                          <option value="confirmed">Confirmed Only</option>
                        </SalonSelect>
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          Family Side
                        </span>
                        <SalonSelect
                          value={side}
                          onChange={(e) => setSide(e.target.value as any)}
                          className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                        >
                          <option value="all">Both Sides</option>
                          <option value="bride">Bride Side</option>
                          <option value="groom">Groom Side</option>
                        </SalonSelect>
                      </label>
                    </div>

                    {ceremonies.length > 0 && (
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          Ceremony Scope
                        </span>
                        <SalonSelect
                          value={ceremonyId}
                          onChange={(e) => setCeremonyId(e.target.value)}
                          className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                        >
                          <option value="">All Relevant Ceremonies</option>
                          {ceremonies.map((c) => (
                            <option key={String(c._id)} value={String(c._id)}>
                              {c.title}
                              {c.isPrivate ? ' (Private)' : ''}
                            </option>
                          ))}
                        </SalonSelect>
                      </label>
                    )}

                    <div className="block space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          Function Group Scope
                        </span>
                        <button
                          type="button"
                          onClick={() => openFunctionGroupsManager()}
                          className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                        >
                          Manage groups ↗
                        </button>
                      </div>
                      <SalonSelect
                        value={functionGroupId}
                        onChange={(e) => setFunctionGroupId(e.target.value)}
                        className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                      >
                        <option value="">All Function Groups</option>
                        {functionGroups.map((g) => (
                          <option key={g.groupId} value={g.groupId}>
                            {g.label}
                          </option>
                        ))}
                        <option value="__unassigned__">Custom / Unassigned</option>
                      </SalonSelect>
                    </div>

                    <div className="grid grid-cols-1 gap-1.5">
                      <WeddingTahoeToggle
                        compact
                        checked={outstationOnly}
                        onChange={setOutstationOnly}
                        label="Domestic & NRI"
                      />
                      <WeddingTahoeToggle
                        compact
                        checked={missingTravel}
                        onChange={setMissingTravel}
                        label="Missing Travel"
                      />
                      <WeddingTahoeToggle
                        compact
                        checked={missingId}
                        onChange={setMissingId}
                        label="Missing ID Proof"
                      />
                    </div>
                  </div>
                )}

                {/* Template & Message Override */}
                <div className="rounded-2xl bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      Approved Meta Template
                    </span>
                    <SalonSelect
                      value={templateName}
                      onChange={(e) => setTemplateName(e.target.value)}
                      className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                    >
                      {templateOptions.map((tpl: any) => (
                        <option key={tpl.name} value={tpl.name}>
                          {tpl.title || tpl.name}
                        </option>
                      ))}
                    </SalonSelect>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      WhatsApp Message Body
                    </span>
                    <textarea
                      rows={3}
                      maxLength={1200}
                      value={messageBodyOverride}
                      onChange={(e) => setMessageBodyOverride(e.target.value)}
                      placeholder="Namaste {{salutation}} {{household_name}}! ..."
                      className={WEDDING_SLATE_TEXTAREA_CLASS}
                    />
                  </label>

                  <div className="flex flex-wrap gap-1">
                    {VARIABLE_CHIPS.map((token) => (
                      <button
                        key={token}
                        type="button"
                        onClick={() =>
                          setMessageBodyOverride((prev) =>
                            prev ? `${prev.trimEnd()} ${token}` : token
                          )
                        }
                        className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 text-[10.5px] font-mono text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/35 cursor-pointer"
                      >
                        {token}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quiet Hours */}
                <div className="rounded-2xl bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                  <WeddingTahoeToggle
                    compact
                    checked={quietEnabled}
                    onChange={setQuietEnabled}
                    label="Enforce Venue Quiet Hours"
                    description={`Pause non-emergency guest nudges between ${quietStart} and ${quietEnd} (${venueTimezone}).`}
                  />
                  {quietEnabled && (
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          Quiet Start
                        </span>
                        <input
                          type="time"
                          value={quietStart}
                          onChange={(e) => setQuietStart(e.target.value)}
                          className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          Quiet End
                        </span>
                        <input
                          type="time"
                          value={quietEnd}
                          onChange={(e) => setQuietEnd(e.target.value)}
                          className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Immutable Guardrails Strip */}
                <div className="rounded-2xl bg-teal-500/[0.06] dark:bg-teal-500/[0.08] border border-teal-500/20 p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-800 dark:text-teal-300">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Always-On Hospitality Guardrails</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[10.5px] font-medium text-slate-700 dark:text-zinc-300">
                    <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-[#14151a] border border-slate-200/70 dark:border-white/10">
                      WhatsApp Opt-Outs Enforced
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-[#14151a] border border-slate-200/70 dark:border-white/10">
                      Private Venues Shielded
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-[#14151a] border border-slate-200/70 dark:border-white/10">
                      Hidden Rooms Never Leaked
                    </span>
                  </div>
                </div>

                {/* Live Audience Preview & 1-Click Test Send (Existing Rule) */}
                {mode === 'edit' && rule && (
                  <>
                    <div className="rounded-2xl bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                          Live Audience Preview
                        </span>
                        <button
                          type="button"
                          disabled={previewLoading}
                          onClick={() => void fetchAudiencePreview()}
                          className="min-h-[32px] px-2.5 rounded-lg border border-slate-200/80 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3 h-3 ${previewLoading ? 'animate-spin' : ''}`} />
                          <span>Refresh</span>
                        </button>
                      </div>

                      {previewData && (
                        <div className="space-y-2">
                          <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                            <div className="rounded-xl bg-slate-50 dark:bg-[#14151a] border border-slate-200/70 dark:border-white/10 px-3 py-2">
                              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                {previewData.targetLabel}
                              </div>
                              <div className="text-base font-bold text-teal-700 dark:text-teal-300">
                                {previewData.matchingCount}
                              </div>
                            </div>
                            <div className="rounded-xl bg-slate-50 dark:bg-[#14151a] border border-slate-200/70 dark:border-white/10 px-3 py-2">
                              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                Protected Skips
                              </div>
                              <div className="text-base font-bold text-amber-700 dark:text-amber-300">
                                {previewData.skippedCount}
                              </div>
                            </div>
                          </div>

                          {Object.keys(previewData.skipReasons || {}).length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {Object.entries(previewData.skipReasons).map(([k, cnt]) => (
                                <span
                                  key={k}
                                  className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-800 dark:text-amber-300 text-[10.5px] font-medium tabular-nums"
                                >
                                  {SKIP_REASON_LABELS[k] || k}: {cnt}
                                </span>
                              ))}
                            </div>
                          )}

                          {previewData.sampleHouseholds.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {previewData.sampleHouseholds.map((hh) => (
                                <span
                                  key={hh._id}
                                  className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#14151a] border border-slate-200/70 dark:border-white/10 text-[11px] font-medium text-slate-700 dark:text-zinc-300"
                                >
                                  {hh.householdName}
                                </span>
                              ))}
                            </div>
                          )}

                          {previewData.renderedSamplePreview && (
                            <div className="rounded-xl bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-2.5 text-[11.5px] text-slate-700 dark:text-zinc-200 leading-relaxed whitespace-normal break-words">
                              {previewData.renderedSamplePreview}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="rounded-2xl bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                        <Send className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        1-Click Test Send to Your Phone
                      </span>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="tel"
                          inputMode="tel"
                          value={testPhone}
                          onChange={(e) => setTestPhone(e.target.value)}
                          placeholder="+91 98..."
                          className={`${WEDDING_SLATE_INPUT_CLASS} flex-1 min-h-[44px] sm:min-h-[36px]`}
                        />
                        <button
                          type="button"
                          disabled={testSending}
                          onClick={() => void handleTestSend()}
                          className="min-h-[44px] sm:min-h-[36px] px-3.5 rounded-xl bg-[#008069] hover:bg-[#006b57] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>{testSending ? 'Sending…' : 'Send Test'}</span>
                        </button>
                      </div>
                      {testSentBanner && (
                        <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{testSentBanner}</span>
                        </p>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Sticky Footer with safe-area clearance */}
              <div className="shrink-0 p-3.5 pb-[max(0.875rem,calc(env(safe-area-inset-bottom)+0.5rem))] border-t border-slate-200/75 dark:border-white/[0.08] bg-white/95 dark:bg-[#14151a] flex flex-wrap items-center gap-2">
                {mode === 'edit' && rule && !rule.isSystemBlueprint && (
                  <>
                    <button
                      ref={deleteBtnRef}
                      type="button"
                      disabled={deleting}
                      onClick={() => setDeleteConfirmOpen(true)}
                      aria-label="Delete custom automation rule"
                      className="min-h-[44px] px-3 rounded-xl border border-rose-200/80 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                    <TahoeConfirmPopover
                      open={deleteConfirmOpen}
                      anchorEl={deleteBtnRef.current}
                      title="Delete Custom Rule?"
                      description={`"${rule.name}" and its execution logs will be permanently deleted.`}
                      confirmLabel="Delete Rule"
                      tone="danger"
                      isBusy={deleting}
                      onConfirm={() => void handleDelete()}
                      onCancel={() => setDeleteConfirmOpen(false)}
                    />
                  </>
                )}

                {mode === 'edit' && rule?.targetSubTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateWeddingSubTab(rule.targetSubTab)}
                    className="min-h-[44px] px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Open Module</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving…' : mode === 'create' ? 'Create Automation Rule' : 'Save Rule'}
                </button>
              </div>
            </form>
          )}

          {/* Run Logs Tab */}
          {mode === 'edit' && rule && activeTab === 'logs' && (
            <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 tabular-nums">
                    <History className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    Execution Ledger ({logsTotal})
                  </span>
                  <button
                    type="button"
                    disabled={logsLoading}
                    onClick={() => void fetchRuleLogs(logsPage)}
                    className="min-h-[36px] px-2.5 rounded-lg border border-slate-200/80 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${logsLoading ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>

                {logs.length === 0 ? (
                  <div className="rounded-2xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-6 text-center text-xs text-slate-500 dark:text-zinc-400">
                    {logsLoading
                      ? 'Loading execution history…'
                      : 'No execution runs recorded yet for this rule. Enable the rule or send a Test Preview.'}
                  </div>
                ) : (
                  logs.map((log) => (
                    <div
                      key={log._id}
                      className="rounded-2xl bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold uppercase ${
                            log.status === 'completed'
                              ? 'bg-teal-500/12 text-teal-800 dark:text-teal-300'
                              : log.status === 'failed'
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : 'bg-amber-500/12 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {log.status}
                        </span>
                        <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 capitalize tabular-nums">
                          {log.triggeredBy.replace(/_/g, ' ')} ·{' '}
                          {new Date(log.triggeredAt).toLocaleString('en-IN', {
                            timeZone: venueTimezone,
                            day: 'numeric',
                            month: 'short',
                            hour: 'numeric',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 text-center text-[11px] tabular-nums">
                        <div className="rounded-lg bg-slate-50 dark:bg-[#14151a] py-1.5 px-1">
                          <div className="text-[9.5px] text-slate-500">Target</div>
                          <div className="font-bold text-slate-900 dark:text-white">{log.targetedCount}</div>
                        </div>
                        <div className="rounded-lg bg-slate-50 dark:bg-[#14151a] py-1.5 px-1">
                          <div className="text-[9.5px] text-slate-500">Sent</div>
                          <div className="font-bold text-teal-700 dark:text-teal-300">{log.sentCount}</div>
                        </div>
                        <div className="rounded-lg bg-slate-50 dark:bg-[#14151a] py-1.5 px-1">
                          <div className="text-[9.5px] text-slate-500">Skipped</div>
                          <div className="font-bold text-amber-700 dark:text-amber-300">{log.skippedCount}</div>
                        </div>
                        <div className="rounded-lg bg-slate-50 dark:bg-[#14151a] py-1.5 px-1">
                          <div className="text-[9.5px] text-slate-500">Failed</div>
                          <div className="font-bold text-rose-700 dark:text-rose-300">{log.failedCount}</div>
                        </div>
                      </div>

                      {log.skipReasons && Object.keys(log.skipReasons).length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {Object.entries(log.skipReasons).map(([k, v]) => (
                            <span
                              key={k}
                              className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-800 dark:text-amber-300 text-[10px] font-medium tabular-nums"
                            >
                              {SKIP_REASON_LABELS[k] || k}: {v}
                            </span>
                          ))}
                        </div>
                      )}

                      {log.errorSummary && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-300 inline-flex items-start gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{log.errorSummary}</span>
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>

              {totalPages > 1 && (
                <div className="shrink-0 p-3 pb-[max(0.75rem,calc(env(safe-area-inset-bottom)+0.5rem))] border-t border-slate-200/75 dark:border-white/[0.08] bg-white/95 dark:bg-[#14151a] flex items-center justify-between gap-2 text-xs tabular-nums">
                  <button
                    type="button"
                    disabled={logsPage <= 1 || logsLoading}
                    onClick={() => void fetchRuleLogs(logsPage - 1)}
                    className="min-h-[44px] px-3 rounded-xl salon-tahoe-control-pill font-semibold cursor-pointer disabled:opacity-45"
                  >
                    Prev
                  </button>
                  <span className="text-slate-600 dark:text-zinc-300 font-medium">
                    Page {logsPage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={logsPage >= totalPages || logsLoading}
                    onClick={() => void fetchRuleLogs(logsPage + 1)}
                    className="min-h-[44px] px-3 rounded-xl salon-tahoe-control-pill font-semibold cursor-pointer disabled:opacity-45"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </WeddingSplitInspector>
  );
};
