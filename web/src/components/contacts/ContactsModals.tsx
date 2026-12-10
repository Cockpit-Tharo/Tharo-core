'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Customer, Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import type { CustomAttributeDefinition } from '@/components/shared/SmartSegmentBuilder';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Edit2,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { RoleGuard } from '../auth/RoleGuard';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonPagedForm, SalonPagedFormBlock } from '@/components/salon/shared/SalonPagedForm';
import {
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
} from '@/components/salon/shared/SalonInspectorPrimitives';
import {
  SALON_BENTO_STATUS_SURFACES,
  SALON_STATUS_BADGE_BASE,
} from '@/components/salon/shared/SalonStatusTheme';
import { SalonEmailInline, SalonPhoneInline } from '@/components/salon/shared/salonPhone';
import { TahoeSwitchRow } from '@/components/shared/TahoeSwitch';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import {
  resolveAssigneeObject,
  TeamAgentOption,
} from '../chats/ChatAssignmentControls';

const WRITE_ROLES = ['SUPER_ADMIN', 'TENANT_ADMIN', 'AGENT'];
const ADMIN_ROLES = ['TENANT_ADMIN', 'SUPER_ADMIN'];

export interface TenantTagSummary {
  name: string;
  count?: number;
}

export interface CsvImportRowError {
  row: number;
  phone?: string;
  error: string;
}

interface CsvImportResponse {
  message?: string;
  createdCount?: number;
  updatedCount?: number;
  errorsCount?: number;
  errors?: CsvImportRowError[];
}

interface VerifyNumberResponse {
  success?: boolean;
  isOnWhatsApp?: boolean;
  phone?: string;
  message?: string;
}

interface RenameTagResponse {
  message?: string;
  oldTag?: string;
  newTag?: string;
  updatedCount?: number;
}

interface CustomerMutationResponse {
  message?: string;
  customer?: Customer;
}

export interface ExtendedCustomer extends Customer {
  lastMessageSentAt?: string;
  botMutedUntil?: string;
  aiAutoReplyDisabled?: boolean;
  aiReplyCount?: number;
  callPermissionGranted?: boolean;
  callPermissionUpdatedAt?: string;
  metaLeadId?: string;
  metaAdId?: string;
  metaCampaignId?: string;
  metaFormId?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface StaffNoteItem {
  _id: string;
  content: string;
  senderName?: string;
  createdAt?: string;
}

interface RecentMessageItem {
  _id: string;
  content?: string;
  direction?: 'inbound' | 'outbound';
  messageType?: string;
  status?: string;
  senderName?: string;
  senderType?: string;
  isInternalNote?: boolean;
  createdAt?: string;
}

export const LEAD_STAGE_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'new_lead', label: 'New Lead' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'consultation_booked', label: 'Consultation Booked' },
  { value: 'proposal_sent', label: 'Proposal Sent' },
  { value: 'negotiation', label: 'Negotiation' },
  { value: 'won', label: 'Won / Converted' },
  { value: 'lost', label: 'Lost' },
  { value: 'unsubscribed', label: 'Unsubscribed' },
  { value: 're_subscribed', label: 'Re-Subscribed' },
];

const CHAT_QUEUE_PRESETS = ['General', 'Sales', 'Support', 'Billing', 'urgent'] as const;

const RESERVED_CUSTOM_ATTR_KEYS = new Set([
  'vertical',
  'recordtype',
  'tenantid',
  'leadid',
  '_id',
  '__proto__',
  'constructor',
  'prototype',
  'notes',
]);

const INPUT_CLASS =
  'w-full min-h-[38px] md:min-h-[34px] px-3 py-1.5 text-[15px] md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400 dark:focus:border-white/30 transition-colors';

const TEXTAREA_CLASS =
  'w-full px-3 py-2 text-[15px] md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400 dark:focus:border-white/30 transition-colors';

const CALM_ALERT_BANNER =
  'px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 font-medium shadow-[0_1px_2px_rgba(15,23,42,0.03)]';

const CALM_SUCCESS_BANNER =
  'px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-teal-300/70 dark:border-teal-500/30 text-xs text-teal-900 dark:text-teal-200 font-medium shadow-[0_1px_2px_rgba(15,23,42,0.03)]';

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}

function isDuplicatePhoneError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const typed = err as { status?: number; code?: string; message?: string };
  if (typed.status === 409 || typed.code === 'DUPLICATE_PHONE') return true;
  const msg = String(typed.message || '').toLowerCase();
  return msg.includes('already exists') || msg.includes('duplicate') || msg.includes('e11000');
}

function isMaskedPhoneValue(val?: string | null): boolean {
  const s = String(val ?? '');
  return s.includes('•') || s.includes('*');
}

function isMaskedEmailValue(val?: string | null): boolean {
  const s = String(val ?? '');
  return s.includes('***') || s.includes('•');
}

export function normalizeTagSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function formatContactDate(dateValue?: string): string {
  if (!dateValue) return 'Never';
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return 'Never';
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatContactDateTime(dateValue?: string): string {
  if (!dateValue) return '—';
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatChatStatusLabel(status?: string): string {
  switch (status) {
    case 'open':
      return 'Open';
    case 'awaiting_reply':
      return 'Awaiting Reply';
    case 'resolved':
      return 'Resolved';
    case 'expired':
      return 'Expired';
    default:
      return 'Open';
  }
}

export function formatLeadStageLabel(stage?: string): string {
  if (!stage) return 'New Lead';
  const hit = LEAD_STAGE_OPTIONS.find((s) => s.value === stage);
  if (hit) return hit.label;
  return stage
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function formatSourceChannelLabel(source?: string): string {
  switch (source) {
    case 'whatsapp':
      return 'WhatsApp';
    case 'instagram':
      return 'Instagram DM';
    case 'web_widget':
      return 'Web Chat';
    case 'web':
      return 'Website';
    case 'meta_ads':
      return 'Meta Ads';
    case 'meta_ctwa':
      return 'Meta CTWA';
    case 'google_ads':
      return 'Google Ads';
    case 'csv_import':
      return 'CSV Import';
    case 'manual':
      return 'Manual Entry';
    case '99acres':
      return '99acres';
    case 'magicbricks':
      return 'MagicBricks';
    case 'housing':
      return 'Housing.com';
    default:
      return source
        ? source.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase())
        : 'WhatsApp';
  }
}

export function getChatStatusBentoClass(status?: string): string {
  switch (status) {
    case 'awaiting_reply':
      return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.pastelYellow}`;
    case 'resolved':
      return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.mint}`;
    case 'expired':
      return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.slate}`;
    case 'open':
    default:
      return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.cerulean}`;
  }
}

export function getWindowBentoClass(isActive24h: boolean): string {
  return `${SALON_STATUS_BADGE_BASE} ${
    isActive24h ? SALON_BENTO_STATUS_SURFACES.sage : SALON_BENTO_STATUS_SURFACES.slate
  }`;
}

export function getOptOutBentoClass(): string {
  return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.cancelled}`;
}

export function getSlaBreachedBentoClass(): string {
  return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.pastelYellow}`;
}

export function isContactWindowActive(lastReceived?: string): boolean {
  if (!lastReceived) return false;
  const ts = new Date(lastReceived).getTime();
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts < 24 * 60 * 60 * 1000;
}

function getTagList(rawTags?: Customer['tags']): string[] {
  if (!Array.isArray(rawTags)) return [];
  return rawTags
    .map((item) => {
      if (typeof item === 'string') return item;
      if (typeof item === 'object' && item !== null && 'name' in item) {
        return String((item as { name?: unknown }).name || '');
      }
      return String(item || '');
    })
    .filter(Boolean);
}

function parseCsvMatrix(raw: string): string[][] {
  const input = raw.replace(/^\uFEFF/, '');
  if (!input.trim()) return [];

  const matrix: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
    } else if (ch === '"' && currentField.length === 0) {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && input[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(currentField.trim());
      currentField = '';
      if (currentRow.some((cell) => cell.length > 0)) {
        matrix.push(currentRow);
      }
      currentRow = [];
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      matrix.push(currentRow);
    }
  }

  return matrix;
}

/**
 * RFC-4180 compliant CSV parser supporting double-quoted fields,
 * embedded commas, escaped quotes (""), and embedded newlines.
 * Preserves original CSV header case so explicit columnMap lookups align cleanly,
 * and allows non-standard phone column names to be mapped interactively.
 */
export function parseCsvRows(raw: string): Array<Record<string, string>> {
  const matrix = parseCsvMatrix(raw);
  if (matrix.length < 2) return [];

  const rawHeaders = matrix[0].map((h) => h.trim());
  if (!rawHeaders.some(Boolean)) return [];

  const rows: Array<Record<string, string>> = [];

  for (let r = 1; r < matrix.length; r++) {
    const cols = matrix[r];
    if (!cols.some((cell) => cell.length > 0)) continue;

    const record: Record<string, string> = {};
    for (let c = 0; c < rawHeaders.length; c++) {
      const headerKey = rawHeaders[c];
      if (!headerKey) continue;
      record[headerKey] = cols[c] ?? '';
    }

    rows.push(record);
  }

  return rows;
}

function getDefaultCsvTarget(col: string, attrs: CustomAttributeDefinition[]): string {
  const trimmed = col.trim();
  const norm = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (['phone', 'mobile', 'phonenumber', 'whatsapp', 'whatsappnumber', 'contactnumber', 'tel', 'cell'].includes(norm)) {
    return 'phone';
  }
  if (['name', 'fullname', 'contactname', 'customername'].includes(norm)) {
    return 'name';
  }
  if (['email', 'emailaddress'].includes(norm)) {
    return 'email';
  }
  if (['tags', 'labels', 'tag', 'label', 'segments'].includes(norm)) {
    return 'tags';
  }
  const matchedAttr = attrs.find(
    (a) => a.key.toLowerCase() === trimmed.toLowerCase() || a.label.toLowerCase() === trimmed.toLowerCase()
  );
  if (matchedAttr) return `customFields.${matchedAttr.key}`;
  const slug = trimmed.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^_+|_+$/g, '');
  return slug ? `customFields.${slug}` : 'ignore';
}

/* ── 1. ADD CONTACT DRAWER BODY (SalonPagedForm inside Split Inspector) ─────── */

export interface AddContactDrawerBodyProps {
  tenant: Tenant | null;
  availableTags: TenantTagSummary[];
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const AddContactDrawerBody: React.FC<AddContactDrawerBodyProps> = ({
  tenant,
  availableTags,
  onClose,
  onSuccess,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [labelsInput, setLabelsInput] = useState('');
  const [verifyWhatsApp, setVerifyWhatsApp] = useState(false);
  const [verifyStatus, setVerifyStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedQuickTags = useMemo(
    () =>
      new Set(
        labelsInput
          .split(',')
          .map((s) => normalizeTagSlug(s))
          .filter(Boolean)
      ),
    [labelsInput]
  );

  const handleCheckWhatsApp = async () => {
    if (!phone.trim()) return;
    setIsChecking(true);
    setVerifyStatus(null);
    setError(null);
    try {
      const res = await apiClient<VerifyNumberResponse>('/api/customers/verify-number', {
        method: 'POST',
        body: JSON.stringify({ tenantId: tenant?.id, phone: phone.trim() }),
      });
      if (res?.isOnWhatsApp) {
        setVerifyStatus({ ok: true, text: 'Verified on WhatsApp' });
      } else {
        setVerifyStatus({
          ok: false,
          text: res?.message || 'Not registered on WhatsApp',
        });
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Verification failed'));
    } finally {
      setIsChecking(false);
    }
  };

  const handleToggleQuickTag = (tagName: string) => {
    const normalized = normalizeTagSlug(tagName);
    const current = labelsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = current.some((item) => normalizeTagSlug(item) === normalized);
    if (exists) {
      setLabelsInput(
        current.filter((item) => normalizeTagSlug(item) !== normalized).join(', ')
      );
    } else {
      setLabelsInput([...current, tagName].join(', '));
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!tenant) return;
    if (!name.trim()) {
      setError('Full name is required');
      return;
    }
    if (!phone.trim()) {
      setError('WhatsApp phone number is required');
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const res = await apiClient<CustomerMutationResponse>('/api/customers', {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant.id,
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          tags: labelsInput,
          verifyWhatsApp,
        }),
      });
      setName('');
      setPhone('');
      setEmail('');
      setLabelsInput('');
      setVerifyStatus(null);
      onSuccess(res?.message || 'Contact saved');
      onClose();
    } catch (err: unknown) {
      if (isDuplicatePhoneError(err)) {
        setError(
          getErrorMessage(
            err,
            'A contact with this phone number already exists. Search or use Merge Duplicates.'
          )
        );
      } else {
        setError(getErrorMessage(err, 'Could not add contact'));
      }
    } finally {
      setIsSaving(false);
    }
  };

  const addContactBlocks = useMemo<SalonPagedFormBlock[]>(
    () => [
      {
        id: 'add-contact-name',
        pageTitle: 'Identity',
        content: (
          <div>
            <label
              htmlFor="add-contact-name"
              className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1"
            >
              Full Name *
            </label>
            <input
              id="add-contact-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ananya Sharma"
              required
              className={INPUT_CLASS}
            />
          </div>
        ),
      },
      {
        id: 'add-contact-phone',
        pageTitle: 'Identity',
        content: (
          <div>
            <label
              htmlFor="add-contact-phone"
              className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1"
            >
              WhatsApp Phone Number *
            </label>
            <div className="flex gap-2">
              <input
                id="add-contact-phone"
                type="tel"
                data-salon-phone="true"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setVerifyStatus(null);
                }}
                placeholder="+91 9876543210"
                required
                className={`${INPUT_CLASS} flex-1 tabular-nums`}
              />
              <button
                type="button"
                onClick={handleCheckWhatsApp}
                disabled={isChecking || !phone.trim()}
                className="px-3 min-h-[38px] md:min-h-[34px] text-xs font-semibold rounded-xl border border-slate-200/90 dark:border-white/12 bg-white/85 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-45 shrink-0"
              >
                {isChecking ? 'Checking' : 'Verify'}
              </button>
            </div>
            {verifyStatus && (
              <div
                className={`mt-2 flex items-center gap-1.5 ${
                  verifyStatus.ok ? CALM_SUCCESS_BANNER : CALM_ALERT_BANNER
                }`}
              >
                {verifyStatus.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                )}
                <span>{verifyStatus.text}</span>
              </div>
            )}
          </div>
        ),
      },
      {
        id: 'add-contact-email',
        pageTitle: 'Identity',
        content: (
          <div>
            <label
              htmlFor="add-contact-email"
              className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1"
            >
              Email Address
            </label>
            <input
              id="add-contact-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className={INPUT_CLASS}
            />
          </div>
        ),
      },
      {
        id: 'add-contact-labels',
        pageTitle: 'Labels & Verification',
        content: (
          <div>
            <label
              htmlFor="add-contact-labels"
              className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1"
            >
              Labels (comma separated)
            </label>
            <input
              id="add-contact-labels"
              type="text"
              value={labelsInput}
              onChange={(e) => setLabelsInput(e.target.value)}
              placeholder="vip, recall-due"
              className={INPUT_CLASS}
            />
            {availableTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {availableTags.slice(0, 8).map((t) => {
                  const isAdded = selectedQuickTags.has(normalizeTagSlug(t.name));
                  return (
                    <button
                      key={t.name}
                      type="button"
                      onClick={() => handleToggleQuickTag(t.name)}
                      className={`px-2 py-1 text-[11px] font-medium rounded-lg border transition cursor-pointer ${
                        isAdded
                          ? 'bg-teal-700/12 dark:bg-teal-400/15 border-teal-600/35 dark:border-teal-400/35 text-teal-800 dark:text-teal-300'
                          : 'bg-white/70 dark:bg-white/[0.05] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-white/10'
                      }`}
                    >
                      {isAdded ? '✓ ' : '+ '}
                      {t.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ),
      },
      {
        id: 'add-contact-verify-toggle',
        pageTitle: 'Labels & Verification',
        content: (
          <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={verifyWhatsApp}
              onChange={(e) => setVerifyWhatsApp(e.target.checked)}
              className="mt-0.5 accent-teal-700 dark:accent-teal-500 cursor-pointer"
            />
            <span className="leading-snug">Verify number exists on WhatsApp before saving</span>
          </label>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [name, phone, email, labelsInput, verifyWhatsApp, verifyStatus, isChecking, availableTags, selectedQuickTags]
  );

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.08] border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-teal-700 dark:text-teal-400 shrink-0">
            <UserPlus className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug truncate">
              Add Contact
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug truncate">
              Create a WhatsApp directory profile
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Add Contact panel"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <SalonPagedForm
        blocks={addContactBlocks}
        resetKey="add-contact"
        onSubmit={handleSubmit}
        onCancel={onClose}
        topBanner={error ? <div className={CALM_ALERT_BANNER}>{error}</div> : undefined}
        submitLabel="Save Contact"
        submittingLabel="Saving..."
        isSubmitting={isSaving}
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

/* ── 2. IMPORT CSV DRAWER BODY (SalonPagedForm inside Split Inspector) ──────── */

export interface ImportCsvDrawerBodyProps {
  tenant: Tenant | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const ImportCsvDrawerBody: React.FC<ImportCsvDrawerBodyProps> = ({
  tenant,
  onClose,
  onSuccess,
}) => {
  const [csvText, setCsvText] = useState('name,phone,email,tags\n');
  const [batchLabel, setBatchLabel] = useState('');
  const [verifyWhatsApp, setVerifyWhatsApp] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    message: string;
    createdCount: number;
    updatedCount: number;
    errorsCount: number;
    errors: CsvImportRowError[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [columnMap, setColumnMap] = useState<Record<string, string>>({});
  const [attributeDefs, setAttributeDefs] = useState<CustomAttributeDefinition[]>([]);

  useEffect(() => {
    if (!tenant?.id) return;
    apiClient<{ attributes?: CustomAttributeDefinition[] }>(
      `/api/customers/attributes?tenantId=${tenant.id}`
    )
      .then((res) => setAttributeDefs(Array.isArray(res?.attributes) ? res.attributes : []))
      .catch(() => setAttributeDefs([]));
  }, [tenant?.id]);

  const detectedCsvHeaders = useMemo(() => {
    const matrix = parseCsvMatrix(csvText);
    if (matrix.length === 0) return [];
    return matrix[0].map((h) => h.trim()).filter(Boolean);
  }, [csvText]);

  const rawParsedRows = useMemo(() => parseCsvRows(csvText), [csvText]);
  const previewRowCount = rawParsedRows.length;

  const hasMappedPhoneColumn = useMemo(
    () =>
      detectedCsvHeaders.some(
        (col) => (columnMap[col] ?? getDefaultCsvTarget(col, attributeDefs)) === 'phone'
      ),
    [detectedCsvHeaders, columnMap, attributeDefs]
  );

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
        setColumnMap({});
        setError(null);
        setImportResult(null);
      }
    };
    reader.readAsText(file);
  };

  const handleImport = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!tenant || !csvText.trim()) return;
    if (rawParsedRows.length === 0) {
      setError('No contact rows detected. Add at least one data row below the header.');
      return;
    }
    if (!hasMappedPhoneColumn) {
      setError('Map at least one CSV column to Phone before importing.');
      return;
    }

    setIsImporting(true);
    setError(null);
    setImportResult(null);

    try {
      const rows = rawParsedRows.map((rawRow) => {
        const mapped: Record<string, unknown> = { customFields: {} as Record<string, string> };
        const cf = mapped.customFields as Record<string, string>;
        for (const [csvCol, rawVal] of Object.entries(rawRow)) {
          const target = columnMap[csvCol] ?? getDefaultCsvTarget(csvCol, attributeDefs);
          if (target === 'ignore') continue;
          if (target.startsWith('customFields.')) {
            const cfKey = target.slice('customFields.'.length);
            if (cfKey && rawVal !== '') cf[cfKey] = rawVal;
          } else if (!mapped[target] && rawVal !== '') {
            mapped[target] = rawVal;
          }
        }
        return mapped;
      });

      const qs = new URLSearchParams();
      if (verifyWhatsApp) qs.set('verifyWhatsApp', 'true');
      const url = qs.toString()
        ? `/api/customers/import?${qs.toString()}`
        : '/api/customers/import';

      const res = await apiClient<CsvImportResponse>(url, {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant.id,
          customers: rows,
          defaultTags: batchLabel,
        }),
      });

      const createdCount = res?.createdCount ?? 0;
      const updatedCount = res?.updatedCount ?? 0;
      const rowErrors = Array.isArray(res?.errors) ? res.errors : [];
      const errorsCount = res?.errorsCount ?? rowErrors.length;
      const summary =
        res?.message ||
        `Imported ${createdCount} new, ${updatedCount} updated${
          errorsCount > 0 ? `, ${errorsCount} skipped` : ''
        }`;

      setImportResult({
        message: summary,
        createdCount,
        updatedCount,
        errorsCount,
        errors: rowErrors,
      });
      onSuccess(summary);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Import failed'));
    } finally {
      setIsImporting(false);
    }
  };

  const importBanner = useMemo(() => {
    if (!error && !importResult) return undefined;
    return (
      <div className="space-y-2">
        {error && <div className={CALM_ALERT_BANNER}>{error}</div>}
        {importResult && (
          <div className="space-y-2">
            <div className={CALM_SUCCESS_BANNER}>
              <div className="flex items-center justify-between gap-2">
                <span>{importResult.message}</span>
              </div>
              <div className="mt-1 flex items-center gap-3 text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums font-normal">
                <span>Created: {importResult.createdCount}</span>
                <span>Updated: {importResult.updatedCount}</span>
                {importResult.errorsCount > 0 && (
                  <span className="text-amber-700 dark:text-amber-300 font-medium">
                    Failed: {importResult.errorsCount}
                  </span>
                )}
              </div>
            </div>

            {importResult.errors.length > 0 && (
              <div className="p-2.5 rounded-xl bg-white/80 dark:bg-white/[0.05] border border-amber-300/70 dark:border-amber-500/30 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>
                    Row failures ({importResult.errors.length}
                    {importResult.errorsCount > importResult.errors.length
                      ? ` of ${importResult.errorsCount}`
                      : ''}
                    )
                  </span>
                </div>
                <div className="max-h-36 overflow-y-auto overscroll-contain space-y-1 pr-1">
                  {importResult.errors.map((item, idx) => (
                    <div
                      key={`${item.row}-${item.phone || idx}`}
                      className="text-[11px] text-slate-700 dark:text-zinc-300 leading-snug break-words"
                    >
                      <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                        Row {item.row}
                      </span>
                      {item.phone && (
                        <span className="tabular-nums text-slate-500 dark:text-zinc-400">
                          {' '}
                          ({item.phone})
                        </span>
                      )}
                      : {item.error}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }, [error, importResult]);

  const importBlocks = useMemo<SalonPagedFormBlock[]>(
    () => [
      {
        id: 'import-file-upload',
        pageTitle: 'CSV Source',
        content: (
          <div>
            <label
              htmlFor="import-csv-file"
              className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1"
            >
              Upload CSV File
            </label>
            <input
              id="import-csv-file"
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileUpload}
              className="block w-full text-xs text-slate-600 dark:text-zinc-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border file:border-slate-200/90 dark:file:border-white/12 file:bg-white/85 dark:file:bg-white/[0.06] file:text-slate-700 dark:file:text-zinc-200 file:text-xs file:font-semibold file:cursor-pointer"
            />
          </div>
        ),
      },
      {
        id: 'import-csv-textarea',
        pageTitle: 'CSV Source',
        content: (
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="import-csv-text"
                className="text-xs font-medium text-slate-700 dark:text-zinc-300"
              >
                CSV Data (name, phone, email, tags)
              </label>
              <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                {previewRowCount} {previewRowCount === 1 ? 'row' : 'rows'} detected
              </span>
            </div>
            <textarea
              id="import-csv-text"
              rows={5}
              required
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                setError(null);
              }}
              className={`${TEXTAREA_CLASS} font-mono text-[11.5px] leading-relaxed`}
            />
          </div>
        ),
      },
      {
        id: 'import-batch-label',
        pageTitle: 'CSV Source',
        content: (
          <div>
            <label
              htmlFor="import-batch-label"
              className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1"
            >
              Auto-Apply Batch Label
            </label>
            <input
              id="import-batch-label"
              type="text"
              value={batchLabel}
              onChange={(e) => setBatchLabel(e.target.value)}
              placeholder="festive-list-2026"
              className={INPUT_CLASS}
            />
          </div>
        ),
      },
      {
        id: 'import-column-mapping',
        strictPageBreak: true,
        pageTitle: 'Map & Verify',
        content:
          detectedCsvHeaders.length > 0 && previewRowCount > 0 ? (
            <div className="p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-semibold text-slate-800 dark:text-zinc-200">
                  Map CSV Columns
                </span>
                {!hasMappedPhoneColumn && (
                  <span className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-300">
                    Map a Phone column
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 gap-1.5 max-h-56 overflow-y-auto overscroll-contain pr-0.5">
                {detectedCsvHeaders.slice(0, 25).map((col) => {
                  const defaultTarget = getDefaultCsvTarget(col, attributeDefs);
                  return (
                    <div
                      key={col}
                      className="grid grid-cols-[1fr_144px] gap-2 items-center text-[11px]"
                    >
                      <span className="font-medium text-slate-700 dark:text-zinc-300 truncate">
                        {col}
                      </span>
                      <SalonSelect
                        aria-label={`Map CSV column ${col}`}
                        value={columnMap[col] ?? defaultTarget}
                        onValueChange={(val) =>
                          setColumnMap((prev) => ({ ...prev, [col]: val }))
                        }
                        className={INPUT_CLASS}
                      >
                        <option value="name">Name</option>
                        <option value="phone">Phone</option>
                        <option value="email">Email</option>
                        <option value="tags">Tags</option>
                        {attributeDefs.map((attr) => (
                          <option key={attr.key} value={`customFields.${attr.key}`}>
                            Attr: {attr.label}
                          </option>
                        ))}
                        {!['name', 'phone', 'email', 'tags'].includes(defaultTarget) &&
                          !attributeDefs.some((a) => `customFields.${a.key}` === defaultTarget) && (
                            <option value={defaultTarget}>Auto ({defaultTarget})</option>
                          )}
                        <option value="ignore">Skip Column</option>
                      </SalonSelect>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="p-2.5 rounded-xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 text-xs text-slate-500 dark:text-zinc-400">
              Add CSV rows on the previous step to preview and map columns.
            </div>
          ),
      },
      {
        id: 'import-verify-checkbox',
        pageTitle: 'Map & Verify',
        content: (
          <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={verifyWhatsApp}
              onChange={(e) => setVerifyWhatsApp(e.target.checked)}
              className="mt-0.5 accent-teal-700 dark:accent-teal-500 cursor-pointer"
            />
            <span className="leading-snug">
              Verify each phone number on WhatsApp (slower for large lists)
            </span>
          </label>
        ),
      },
    ],
    [
      csvText,
      previewRowCount,
      batchLabel,
      detectedCsvHeaders,
      attributeDefs,
      columnMap,
      hasMappedPhoneColumn,
      verifyWhatsApp,
    ]
  );

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.08] border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-teal-700 dark:text-teal-400 shrink-0">
            <Upload className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug truncate">
              Import CSV
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug truncate">
              Bulk upload contacts with quoted CSV support
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Import CSV panel"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <SalonPagedForm
        blocks={importBlocks}
        resetKey="import-csv"
        onSubmit={handleImport}
        onCancel={onClose}
        cancelLabel="Close"
        topBanner={importBanner}
        submitLabel="Import Contacts"
        submittingLabel="Importing..."
        isSubmitting={isImporting}
        submitDisabled={previewRowCount === 0}
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

/* ── 3. MANAGE LABELS DRAWER BODY (Glass Split Inspector) ───────────────────── */

export interface ManageLabelsDrawerBodyProps {
  tenant: Tenant | null;
  tags: TenantTagSummary[];
  onClose: () => void;
  onRefresh: () => void;
  onTagRenamed?: (oldName: string, newName: string) => void;
  onTagDeleted?: (deletedName: string) => void;
  onNotice: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export const ManageLabelsDrawerBody: React.FC<ManageLabelsDrawerBodyProps> = ({
  tenant,
  tags,
  onClose,
  onRefresh,
  onTagRenamed,
  onTagDeleted,
  onNotice,
}) => {
  const [editingTag, setEditingTag] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [pendingDeleteTag, setPendingDeleteTag] = useState<{
    name: string;
    count?: number;
    anchorEl: HTMLElement | null;
  } | null>(null);

  const handleRename = async (oldTag: string) => {
    const trimmed = renameValue.trim();
    if (!tenant || !trimmed) return;
    setIsBusy(true);
    try {
      const res = await apiClient<RenameTagResponse>(
        `/api/customers/tags/${encodeURIComponent(oldTag)}?tenantId=${tenant.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ newName: trimmed, tenantId: tenant.id }),
        }
      );
      const resolvedNewName = res?.newTag || normalizeTagSlug(trimmed);
      setEditingTag(null);
      setRenameValue('');
      onTagRenamed?.(oldTag, resolvedNewName);
      onNotice(res?.message || 'Label renamed', 'success');
      onRefresh();
    } catch (err: unknown) {
      onNotice(getErrorMessage(err, 'Failed to rename label'), 'error');
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!tenant || !pendingDeleteTag) return;
    const tagName = pendingDeleteTag.name;
    setIsBusy(true);
    try {
      const res = await apiClient<{ message?: string }>(
        `/api/customers/tags/${encodeURIComponent(tagName)}?tenantId=${tenant.id}`,
        {
          method: 'DELETE',
        }
      );
      setPendingDeleteTag(null);
      onTagDeleted?.(tagName);
      onNotice(res?.message || 'Label deleted', 'success');
      onRefresh();
    } catch (err: unknown) {
      onNotice(getErrorMessage(err, 'Failed to remove label'), 'error');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.08] border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-teal-700 dark:text-teal-400 shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug truncate">
              Manage Labels
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug truncate tabular-nums">
              {tags.length} {tags.length === 1 ? 'label' : 'labels'} across workspace
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Manage Labels panel"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Labels List */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none p-4 space-y-2">
        {tags.length === 0 ? (
          <div className="p-6 rounded-xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 text-center space-y-1.5">
            <Tag className="w-5 h-5 mx-auto text-slate-400 dark:text-zinc-500" />
            <p className="text-xs font-medium text-slate-700 dark:text-zinc-200">
              No labels created yet
            </p>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Select contacts in the directory to apply labels in bulk
            </p>
          </div>
        ) : (
          tags.map((t) => (
            <div
              key={t.name}
              className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/75 dark:border-white/10"
            >
              {editingTag === t.name ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleRename(t.name);
                  }}
                  className="flex-1 flex items-center gap-1.5 min-w-0"
                >
                  <input
                    type="text"
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.stopPropagation();
                        setEditingTag(null);
                      }
                    }}
                    aria-label={`Rename label ${t.name}`}
                    autoFocus
                    className="flex-1 min-w-0 h-8 px-2.5 text-xs rounded-lg bg-white dark:bg-[#14161c] border border-slate-300/90 dark:border-white/15 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
                  />
                  <button
                    type="submit"
                    disabled={isBusy || !renameValue.trim()}
                    className="w-8 h-8 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white inline-flex items-center justify-center transition cursor-pointer disabled:opacity-45 shrink-0"
                    aria-label="Save label name"
                    data-tahoe-tooltip="Save"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingTag(null)}
                    className="w-8 h-8 rounded-lg text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-900/6 dark:hover:bg-white/10 inline-flex items-center justify-center transition cursor-pointer shrink-0"
                    aria-label="Cancel rename"
                    data-tahoe-tooltip="Cancel"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </form>
              ) : (
                <>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {t.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                      {(t.count ?? 0).toLocaleString('en-IN')}{' '}
                      {(t.count ?? 0) === 1 ? 'contact' : 'contacts'}
                    </div>
                  </div>
                  <RoleGuard allowed={ADMIN_ROLES}>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTag(t.name);
                          setRenameValue(t.name);
                        }}
                        className="w-7 h-7 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/6 dark:hover:bg-white/10 inline-flex items-center justify-center transition cursor-pointer"
                        aria-label={`Rename label ${t.name}`}
                        data-tahoe-tooltip="Rename label"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={(e) =>
                          setPendingDeleteTag({
                            name: t.name,
                            count: t.count,
                            anchorEl: e.currentTarget,
                          })
                        }
                        className="w-7 h-7 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center transition cursor-pointer disabled:opacity-45"
                        aria-label={`Delete label ${t.name}`}
                        data-tahoe-tooltip="Delete label globally"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </RoleGuard>
                </>
              )}
            </div>
          ))
        )}
      </div>

      <TahoeConfirmPopover
        open={Boolean(pendingDeleteTag)}
        title={pendingDeleteTag ? `Delete "${pendingDeleteTag.name}" Label` : 'Delete Label'}
        description={
          pendingDeleteTag
            ? `Remove "${pendingDeleteTag.name}" from ${
                pendingDeleteTag.count ?? 0
              } contact(s) across the workspace? Contacts themselves will not be deleted.`
            : ''
        }
        confirmLabel="Delete Label"
        tone="danger"
        accentTheme="teal"
        isBusy={isBusy}
        anchorEl={pendingDeleteTag?.anchorEl ?? null}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDeleteTag(null)}
      />
    </div>
  );
};

/* ── 4. CONTACT DETAIL DRAWER BODY (3-Tab Complete Dossier Split Inspector) ─ */

type DossierTab = 'overview' | 'attributes' | 'activity';

export interface ContactDetailDrawerBodyProps {
  contact: Customer;
  tenant: Tenant | null;
  teamAgents?: TeamAgentOption[];
  canExportDossier?: boolean;
  onClose: () => void;
  onEdit: () => void;
  onOpenChat: (customer: Customer) => void;
  onOpenTemplate: (customer: Customer) => void;
  onContactUpdated: (updated: Customer, message: string) => void;
  onContactDeleted: (deletedId: string, message: string) => void;
  onNotice?: (message: string, tone?: 'info' | 'success' | 'error') => void;
  onError: (message: string) => void;
}

export const ContactDetailDrawerBody: React.FC<ContactDetailDrawerBodyProps> = ({
  contact,
  tenant,
  teamAgents = [],
  canExportDossier = true,
  onClose,
  onEdit,
  onOpenChat,
  onOpenTemplate,
  onContactUpdated,
  onContactDeleted,
  onNotice,
  onError,
}) => {
  const [activeTab, setActiveTab] = useState<DossierTab>('overview');
  const [hydratedContact, setHydratedContact] = useState<ExtendedCustomer | null>(null);
  const [attributeDefs, setAttributeDefs] = useState<CustomAttributeDefinition[]>([]);
  const [staffNotes, setStaffNotes] = useState<StaffNoteItem[]>([]);
  const [isLoadingNotes, setIsLoadingNotes] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [isAddingNote, setIsAddingNote] = useState(false);
  const [recentMessages, setRecentMessages] = useState<RecentMessageItem[]>([]);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isExportingDossier, setIsExportingDossier] = useState(false);

  const [isTogglingOptOut, setIsTogglingOptOut] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [deleteBtnEl, setDeleteBtnEl] = useState<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!tenant?.id || !contact._id) return;
    let cancelled = false;
    setIsLoadingNotes(true);
    setIsLoadingMessages(true);

    void Promise.allSettled([
      apiClient<{ customer?: ExtendedCustomer }>(
        `/api/customers/${contact._id}?tenantId=${tenant.id}`
      ),
      apiClient<{ notes?: StaffNoteItem[] }>(
        `/api/customers/${contact._id}/notes?tenantId=${tenant.id}`
      ),
      apiClient<{ messages?: RecentMessageItem[] }>(
        `/api/customers/${contact._id}/messages?tenantId=${tenant.id}&limit=5`
      ),
      apiClient<{ attributes?: CustomAttributeDefinition[] }>(
        `/api/customers/attributes?tenantId=${tenant.id}`
      ),
    ]).then(([custRes, notesRes, msgsRes, attrsRes]) => {
      if (cancelled) return;
      if (custRes.status === 'fulfilled' && custRes.value?.customer) {
        setHydratedContact(custRes.value.customer);
      }
      if (notesRes.status === 'fulfilled') {
        setStaffNotes(Array.isArray(notesRes.value?.notes) ? notesRes.value.notes : []);
      }
      if (msgsRes.status === 'fulfilled') {
        setRecentMessages(
          Array.isArray(msgsRes.value?.messages) ? msgsRes.value.messages : []
        );
      }
      if (attrsRes.status === 'fulfilled') {
        setAttributeDefs(
          Array.isArray(attrsRes.value?.attributes) ? attrsRes.value.attributes : []
        );
      }
      setIsLoadingNotes(false);
      setIsLoadingMessages(false);
    });

    return () => {
      cancelled = true;
    };
  }, [contact._id, tenant?.id]);

  const fullContact: ExtendedCustomer = useMemo(
    () => ({
      ...(hydratedContact || {}),
      ...contact,
      customFields: {
        ...(hydratedContact?.customFields || {}),
        ...(contact.customFields || {}),
      },
    }),
    [hydratedContact, contact]
  );

  const open24h = isContactWindowActive(fullContact.lastMessageReceivedAt);
  const tags = getTagList(fullContact.tags);
  const customFieldsObj = fullContact.customFields || {};
  const notesText =
    typeof customFieldsObj.notes === 'string' ? customFieldsObj.notes.trim() : '';

  const schemaKeySet = useMemo(
    () => new Set(attributeDefs.map((a) => a.key)),
    [attributeDefs]
  );

  const extraFields = Object.entries(customFieldsObj).filter(([key, val]) => {
    if (RESERVED_CUSTOM_ATTR_KEYS.has(key.toLowerCase()) || schemaKeySet.has(key)) return false;
    return val !== null && val !== undefined && String(val).trim() !== '';
  });

  const resolvedOwner = resolveAssigneeObject(fullContact.assignedTo, teamAgents);
  const resolvedCollaborators = useMemo(() => {
    if (!Array.isArray(fullContact.collaborators) || fullContact.collaborators.length === 0) {
      return [];
    }
    return fullContact.collaborators
      .map((c) => {
        if (typeof c === 'string') {
          const hit = teamAgents.find((a) => a.id === c || a._id === c);
          return hit?.name || c;
        }
        return c.name || teamAgents.find((a) => a.id === c._id || a.id === c.id)?.name || 'Agent';
      })
      .filter(Boolean);
  }, [fullContact.collaborators, teamAgents]);

  const handleToggleOptOut = async () => {
    if (!tenant) return;
    setIsTogglingOptOut(true);
    try {
      const nextBlocked = !fullContact.optOut;
      const res = await apiClient<CustomerMutationResponse>(
        `/api/customers/${fullContact._id}/block?tenantId=${tenant.id}`,
        {
          method: 'PUT',
          body: JSON.stringify({ blocked: nextBlocked }),
        }
      );
      const updated: Customer = res?.customer
        ? { ...fullContact, ...res.customer }
        : { ...fullContact, optOut: nextBlocked };
      setHydratedContact((prev) => ({ ...(prev || {}), ...updated }));
      onContactUpdated(
        updated,
        nextBlocked ? 'Contact marked as opted out' : 'Contact re-subscribed'
      );
    } catch (err: unknown) {
      onError(getErrorMessage(err, 'Could not update subscription status'));
    } finally {
      setIsTogglingOptOut(false);
    }
  };

  const handleAddStaffNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !noteDraft.trim()) return;
    setIsAddingNote(true);
    try {
      const res = await apiClient<{ message?: StaffNoteItem }>(
        `/api/customers/${fullContact._id}/notes?tenantId=${tenant.id}`,
        {
          method: 'POST',
          body: JSON.stringify({ content: noteDraft.trim() }),
        }
      );
      if (res?.message) {
        setStaffNotes((prev) => [res.message!, ...prev]);
      }
      setNoteDraft('');
      onNotice?.('Internal staff note added', 'success');
    } catch (err: unknown) {
      onError(getErrorMessage(err, 'Could not add staff note'));
    } finally {
      setIsAddingNote(false);
    }
  };

  const handleExportDossier = async () => {
    if (!tenant) return;
    setIsExportingDossier(true);
    try {
      const data = await apiClient<Record<string, unknown>>(
        `/api/customers/${fullContact._id}/export?tenantId=${tenant.id}&format=json`
      );
      const safeName = String(fullContact.name || fullContact.phone || 'contact').replace(
        /[^a-z0-9_-]+/gi,
        '_'
      );
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json',
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}_dossier_${Date.now()}.json`;
      a.click();
      window.URL.revokeObjectURL(url);
      onNotice?.('Contact dossier exported (JSON)', 'success');
    } catch (err: unknown) {
      onError(getErrorMessage(err, 'Could not export dossier'));
    } finally {
      setIsExportingDossier(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!tenant) return;
    setIsDeleting(true);
    try {
      const res = await apiClient<{ message?: string }>(
        `/api/customers/${fullContact._id}?tenantId=${tenant.id}`,
        { method: 'DELETE' }
      );
      setIsDeleteConfirmOpen(false);
      onContactDeleted(fullContact._id, res?.message || 'Contact deleted');
    } catch (err: unknown) {
      onError(getErrorMessage(err, 'Could not delete contact'));
    } finally {
      setIsDeleting(false);
    }
  };

  const initials = (fullContact.name || 'UC')
    .split(/\s+/)
    .map((part) => part[0] || '')
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const cleanTelHref = isMaskedPhoneValue(fullContact.phone)
    ? undefined
    : `tel:${String(fullContact.phone || '').replace(/\s+/g, '')}`;

  const formatCustomAttrDisplay = (attr: CustomAttributeDefinition, rawVal: unknown): string => {
    if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') return '—';
    if (attr.type === 'boolean') {
      const s = String(rawVal).toLowerCase();
      return s === 'true' || s === '1' || s === 'yes' ? 'Yes' : 'No';
    }
    if (attr.type === 'date') {
      return formatContactDate(String(rawVal));
    }
    return String(rawVal).replace(/\bINR\s+/g, '₹');
  };

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      {/* Header */}
      <div className="px-4 pt-3.5 pb-2.5 flex items-start justify-between gap-2 shrink-0">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-white/90 dark:bg-white/[0.08] border border-slate-200/80 dark:border-white/10 text-teal-700 dark:text-teal-300 flex items-center justify-center text-xs font-semibold shrink-0 mt-0.5">
            {initials}
          </div>
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
              {fullContact.name || 'Unnamed Contact'}
            </h2>
            {fullContact.whatsappName && fullContact.whatsappName !== fullContact.name && (
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                WhatsApp: {fullContact.whatsappName}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1 mt-1.5">
              <span className={getChatStatusBentoClass(fullContact.chatStatus)}>
                {formatChatStatusLabel(fullContact.chatStatus)}
              </span>
              <span className={getWindowBentoClass(open24h)}>
                {open24h ? '24h Active' : 'Template Only'}
              </span>
              {fullContact.slaBreached && (
                <span className={getSlaBreachedBentoClass()}>SLA Breached</span>
              )}
              {fullContact.optOut && (
                <span className={getOptOutBentoClass()}>Opted Out</span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close contact inspector"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-white/75 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 3-Tab Curved Rectangular Segmented Control */}
      <div className="px-4 pb-2 shrink-0">
        <SalonSegmentedControl<DossierTab>
          layoutId={`contact-dossier-tabs-${fullContact._id}`}
          ariaLabel="Contact dossier tabs"
          compact={false}
          shape="rect"
          equalWidth={false}
          className="w-full justify-between"
          buttonClassName="text-[11px] px-2 min-h-[34px] sm:min-h-0 whitespace-nowrap"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { value: 'overview', label: 'Overview' },
            { value: 'attributes', label: 'Attributes & Notes' },
            { value: 'activity', label: 'Activity & Meta' },
          ]}
        />
      </div>

      {/* Scrollable Tab Body */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none p-4 space-y-3">
        {activeTab === 'overview' && (
          <>
            {/* Identity & Direct Contact */}
            <SalonInspectorOverviewCard title="Identity & Reachability">
              <SalonInspectorKvRow label="Full Name" value={fullContact.name} emphasis />
              <SalonInspectorKvRow
                label="WhatsApp Name"
                value={fullContact.whatsappName || '—'}
              />
              <SalonInspectorKvRow
                label="Phone"
                tabular
                value={
                  cleanTelHref ? (
                    <a
                      href={cleanTelHref}
                      className="inline-flex justify-end hover:underline transition"
                    >
                      <SalonPhoneInline phone={fullContact.phone} />
                    </a>
                  ) : (
                    <SalonPhoneInline phone={fullContact.phone} />
                  )
                }
              />
              <SalonInspectorKvRow
                label="Email"
                value={
                  fullContact.email ? (
                    isMaskedEmailValue(fullContact.email) ? (
                      <SalonEmailInline email={fullContact.email} />
                    ) : (
                      <a
                        href={`mailto:${fullContact.email}`}
                        className="inline-flex justify-end hover:underline transition min-w-0 max-w-full"
                      >
                        <SalonEmailInline email={fullContact.email} />
                      </a>
                    )
                  ) : (
                    '—'
                  )
                }
              />
              <SalonInspectorKvRow
                label="Conversation"
                value={
                  <span className={getChatStatusBentoClass(fullContact.chatStatus)}>
                    {formatChatStatusLabel(fullContact.chatStatus)}
                  </span>
                }
              />
              <SalonInspectorKvRow
                label="24h Window"
                value={
                  <span className={getWindowBentoClass(open24h)}>
                    {open24h ? '24h Active' : 'Template Only'}
                  </span>
                }
              />
              <SalonInspectorKvRow
                label="Subscription"
                value={
                  <div className="inline-flex items-center justify-end gap-2">
                    <span
                      className={
                        fullContact.optOut
                          ? getOptOutBentoClass()
                          : `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.sage}`
                      }
                    >
                      {fullContact.optOut ? 'Opted Out' : 'Subscribed'}
                    </span>
                    <RoleGuard allowed={WRITE_ROLES}>
                      <button
                        type="button"
                        disabled={isTogglingOptOut}
                        onClick={handleToggleOptOut}
                        className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer disabled:opacity-50"
                      >
                        {fullContact.optOut ? 'Re-Subscribe' : 'Opt-Out'}
                      </button>
                    </RoleGuard>
                  </div>
                }
              />
              <SalonInspectorKvRow
                label="SLA Status"
                value={
                  fullContact.slaBreached ? (
                    <span className={getSlaBreachedBentoClass()}>SLA Breached</span>
                  ) : (
                    'Within SLA'
                  )
                }
              />
              <SalonInspectorKvRow
                label="Profile Note"
                value={notesText || null}
              />
            </SalonInspectorOverviewCard>

            {/* Assignment & Pipeline */}
            <SalonInspectorOverviewCard title="Assignment & Pipeline">
              <SalonInspectorKvRow
                label="Owner"
                value={resolvedOwner?.name || 'Unassigned'}
              />
              <SalonInspectorKvRow
                label="Collaborators"
                value={
                  resolvedCollaborators.length > 0
                    ? resolvedCollaborators.join(', ')
                    : 'None'
                }
              />
              <SalonInspectorKvRow
                label="Lead Stage"
                value={formatLeadStageLabel(fullContact.leadStage)}
              />
              <SalonInspectorKvRow
                label="Chat Queue"
                value={fullContact.chatQueue || 'General'}
              />
            </SalonInspectorOverviewCard>

            {/* Labels */}
            <div className="rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 px-3.5 py-2.5 space-y-2">
              <div className="flex items-center justify-between pb-1 border-b border-slate-200/70 dark:border-white/10">
                <h3 className="text-[11.5px] font-semibold text-slate-500 dark:text-zinc-400">
                  Labels
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                  {tags.length}
                </span>
              </div>
              {tags.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-zinc-400">No labels assigned</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2.5 py-1 rounded-lg text-[11.5px] font-medium bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-200 whitespace-normal break-words"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Timestamps */}
            <SalonInspectorOverviewCard title="Activity Timestamps">
              <SalonInspectorKvRow
                label="Last Interaction"
                tabular
                value={formatContactDateTime(fullContact.lastInteraction)}
              />
              <SalonInspectorKvRow
                label="Last Inbound"
                tabular
                value={formatContactDateTime(fullContact.lastMessageReceivedAt)}
              />
              <SalonInspectorKvRow
                label="Last Outbound"
                tabular
                value={formatContactDateTime(fullContact.lastMessageSentAt)}
              />
              <SalonInspectorKvRow
                label="Created"
                tabular
                value={formatContactDateTime(fullContact.createdAt)}
              />
              <SalonInspectorKvRow
                label="Updated"
                tabular
                value={formatContactDateTime(fullContact.updatedAt)}
              />
            </SalonInspectorOverviewCard>
          </>
        )}

        {activeTab === 'attributes' && (
          <>
            {/* Export Dossier Action Card */}
            <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Full Contact Dossier
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                  Profile, custom attributes, calls &amp; messages JSON
                </div>
              </div>
              {canExportDossier && (
                <button
                  type="button"
                  disabled={isExportingDossier}
                  onClick={handleExportDossier}
                  className="h-7 px-2.5 rounded-lg border border-slate-200/90 dark:border-white/15 bg-white dark:bg-white/[0.08] hover:bg-slate-50 dark:hover:bg-white/[0.14] text-slate-800 dark:text-white text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <Download className="w-3 h-3 shrink-0" />
                  <span>{isExportingDossier ? 'Exporting' : 'Export Dossier'}</span>
                </button>
              )}
            </div>

            {/* Schema + Non-Reserved Custom Fields */}
            <SalonInspectorOverviewCard title="Custom Attributes">
              {attributeDefs.length === 0 && extraFields.length === 0 ? (
                <div className="py-2 text-xs text-slate-500 dark:text-zinc-400">
                  No custom attributes recorded
                </div>
              ) : (
                <>
                  {attributeDefs.map((attr) => (
                    <SalonInspectorKvRow
                      key={attr.key}
                      label={attr.label}
                      value={formatCustomAttrDisplay(attr, customFieldsObj[attr.key])}
                    />
                  ))}
                  {extraFields.map(([key, val]) => (
                    <SalonInspectorKvRow
                      key={key}
                      label={key
                        .replace(/([A-Z])/g, ' $1')
                        .replace(/_/g, ' ')
                        .replace(/^\w/, (c) => c.toUpperCase())}
                      value={String(val).replace(/\bINR\s+/g, '₹')}
                    />
                  ))}
                </>
              )}
            </SalonInspectorOverviewCard>

            {/* Profile Note (customFields.notes) */}
            <div className="rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 px-3.5 py-2.5 space-y-1.5">
              <h3 className="text-[11.5px] font-semibold text-slate-500 dark:text-zinc-400 pb-1 border-b border-slate-200/70 dark:border-white/10">
                Contact Profile Note
              </h3>
              {notesText ? (
                <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed whitespace-pre-wrap break-words">
                  {notesText}
                </p>
              ) : (
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  No profile note added yet
                </p>
              )}
            </div>

            {/* Internal Staff Notes Feed + Quick Add */}
            <div className="rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 px-3.5 py-2.5 space-y-2.5">
              <div className="flex items-center justify-between pb-1 border-b border-slate-200/70 dark:border-white/10">
                <h3 className="text-[11.5px] font-semibold text-slate-500 dark:text-zinc-400">
                  Internal Staff Notes
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                  {staffNotes.length}
                </span>
              </div>

              <RoleGuard allowed={WRITE_ROLES}>
                <form onSubmit={handleAddStaffNote} className="space-y-1.5">
                  <textarea
                    rows={2}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Add private team note (@mention or @remind tomorrow 10am)"
                    className={`${TEXTAREA_CLASS} resize-none`}
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isAddingNote || !noteDraft.trim()}
                      className="h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-45"
                    >
                      <Plus className="w-3 h-3 shrink-0" />
                      <span>{isAddingNote ? 'Adding' : 'Add Note'}</span>
                    </button>
                  </div>
                </form>
              </RoleGuard>

              {isLoadingNotes ? (
                <div className="text-xs text-slate-500 dark:text-zinc-400 py-2">
                  Loading internal notes...
                </div>
              ) : staffNotes.length === 0 ? (
                <div className="text-xs text-slate-500 dark:text-zinc-400 py-1">
                  No internal staff notes yet
                </div>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto overscroll-contain pr-0.5">
                  {staffNotes.map((note) => (
                    <div
                      key={note._id}
                      className="p-2.5 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/[0.07] space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-500 dark:text-zinc-400">
                        <span className="font-semibold text-slate-700 dark:text-zinc-200 truncate">
                          {note.senderName || 'Staff'}
                        </span>
                        <span className="tabular-nums shrink-0">
                          {formatContactDateTime(note.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-800 dark:text-zinc-200 whitespace-pre-wrap break-words leading-snug">
                        {note.content}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'activity' && (
          <>
            {/* Channel & Entry Window */}
            <SalonInspectorOverviewCard title="Channel & Entry Window">
              <SalonInspectorKvRow
                label="Source Channel"
                value={formatSourceChannelLabel(fullContact.sourceChannel)}
              />
              <SalonInspectorKvRow
                label="Channel Label"
                value={fullContact.channelLabel || '—'}
              />
              <SalonInspectorKvRow
                label="Phone Number ID"
                tabular
                value={fullContact.lastChannelPhoneNumberId || '—'}
              />
              <SalonInspectorKvRow
                label="CTWA 72h Entry"
                tabular
                value={
                  fullContact.ctwaFreeEntryPointExpiresAt
                    ? formatContactDateTime(fullContact.ctwaFreeEntryPointExpiresAt)
                    : 'Inactive'
                }
              />
            </SalonInspectorOverviewCard>

            {/* Operational State, Risk & Permissions */}
            <SalonInspectorOverviewCard title="Operational & AI State">
              <SalonInspectorKvRow
                label="Snoozed Until"
                tabular
                value={
                  fullContact.snoozedUntil
                    ? formatContactDateTime(fullContact.snoozedUntil)
                    : 'Not snoozed'
                }
              />
              <SalonInspectorKvRow
                label="Snooze Reason"
                value={fullContact.snoozeReason || '—'}
              />
              <SalonInspectorKvRow
                label="Bot Muted Until"
                tabular
                value={
                  fullContact.botMutedUntil
                    ? formatContactDateTime(fullContact.botMutedUntil)
                    : 'Not muted'
                }
              />
              <SalonInspectorKvRow
                label="AI Auto-Reply"
                value={fullContact.aiAutoReplyDisabled ? 'Disabled' : 'Enabled'}
              />
              <SalonInspectorKvRow
                label="Needs Reply"
                value={fullContact.needsReply ? 'Yes' : 'No'}
              />
              <SalonInspectorKvRow
                label="CX Risk"
                value={
                  fullContact.cxRisk?.flagged ? (
                    <span className="font-semibold text-rose-700 dark:text-rose-400">
                      {fullContact.cxRisk.severity || 'Flagged'}
                      {fullContact.cxRisk.reason ? ` · ${fullContact.cxRisk.reason}` : ''}
                    </span>
                  ) : (
                    'None'
                  )
                }
              />
              <SalonInspectorKvRow
                label="Call Permission"
                value={fullContact.callPermissionGranted ? 'Granted' : 'Not granted'}
              />
            </SalonInspectorOverviewCard>

            {/* Meta Ads Attribution */}
            <SalonInspectorOverviewCard title="Meta Attribution">
              <SalonInspectorKvRow
                label="Meta Lead ID"
                tabular
                value={fullContact.metaLeadId || '—'}
              />
              <SalonInspectorKvRow
                label="Meta Ad ID"
                tabular
                value={fullContact.metaAdId || '—'}
              />
              <SalonInspectorKvRow
                label="Meta Campaign ID"
                tabular
                value={fullContact.metaCampaignId || '—'}
              />
            </SalonInspectorOverviewCard>

            {/* Recent WhatsApp Messages Snippet */}
            <div className="rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 px-3.5 py-2.5 space-y-2">
              <div className="flex items-center justify-between pb-1 border-b border-slate-200/70 dark:border-white/10">
                <h3 className="text-[11.5px] font-semibold text-slate-500 dark:text-zinc-400">
                  Recent WhatsApp Messages
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                  {recentMessages.length}
                </span>
              </div>

              {isLoadingMessages ? (
                <div className="text-xs text-slate-500 dark:text-zinc-400 py-2">
                  Loading recent messages...
                </div>
              ) : recentMessages.length === 0 ? (
                <div className="text-xs text-slate-500 dark:text-zinc-400 py-1">
                  No recent messages recorded
                </div>
              ) : (
                <div className="space-y-1.5">
                  {recentMessages.map((msg) => (
                    <div
                      key={msg._id}
                      className="p-2 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/[0.07] space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-500 dark:text-zinc-400">
                        <span className="font-semibold text-slate-700 dark:text-zinc-200">
                          {msg.isInternalNote
                            ? 'Staff Note'
                            : msg.direction === 'inbound'
                            ? 'Inbound'
                            : 'Outbound'}
                          {msg.messageType && msg.messageType !== 'text'
                            ? ` · ${msg.messageType}`
                            : ''}
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums shrink-0">
                          <Clock className="w-2.5 h-2.5 shrink-0" />
                          {formatContactDateTime(msg.createdAt)}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-slate-700 dark:text-zinc-300 line-clamp-2 whitespace-pre-wrap break-words leading-snug">
                        {msg.content || `[${msg.messageType || 'message'}]`}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Aligned Single-Row Action Bar: Chat, Template, Edit, Delete */}
      <div className="px-3.5 py-2.5 border-t border-slate-200/75 dark:border-white/10 flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => onOpenChat(fullContact)}
          className="flex-1 h-8 px-2 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap"
        >
          <MessageSquare className="w-3.5 h-3.5 shrink-0" />
          <span>Chat</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenTemplate(fullContact)}
          className="flex-1 h-8 px-2 rounded-xl border border-slate-200/90 dark:border-white/12 bg-white/85 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap"
        >
          <Send className="w-3.5 h-3.5 shrink-0" />
          <span>Template</span>
        </button>

        <RoleGuard allowed={WRITE_ROLES}>
          <button
            type="button"
            onClick={onEdit}
            className="h-8 px-2.5 rounded-xl border border-slate-200/90 dark:border-white/12 bg-white/85 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/10 text-slate-800 dark:text-white text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Edit2 className="w-3.5 h-3.5 shrink-0" />
            <span>Edit</span>
          </button>
        </RoleGuard>

        <RoleGuard allowed={ADMIN_ROLES}>
          <button
            ref={setDeleteBtnEl}
            type="button"
            disabled={isDeleting}
            onClick={() => setIsDeleteConfirmOpen(true)}
            aria-label="Delete contact"
            data-tahoe-tooltip="Delete contact"
            className="h-8 w-8 rounded-xl border border-rose-200/80 dark:border-rose-500/25 bg-rose-50/75 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 inline-flex items-center justify-center transition cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </RoleGuard>
      </div>

      <TahoeConfirmPopover
        open={isDeleteConfirmOpen}
        title="Delete Contact"
        description={`Remove ${fullContact.name || fullContact.phone} from your directory? Linked conversations will be archived.`}
        confirmLabel="Delete Contact"
        tone="danger"
        accentTheme="teal"
        isBusy={isDeleting}
        anchorEl={deleteBtnEl}
        onConfirm={handleConfirmDelete}
        onCancel={() => setIsDeleteConfirmOpen(false)}
      />
    </div>
  );
};

/* ── 5. CONTACT EDIT DRAWER BODY (SalonPagedForm inside Split Inspector) ─────── */

export interface ContactEditDrawerBodyProps {
  contact: Customer;
  tenant: Tenant | null;
  availableTags: TenantTagSummary[];
  teamAgents?: TeamAgentOption[];
  leadAssignmentEnabled?: boolean;
  onBack: () => void;
  onClose: () => void;
  onSaved: (updated: Customer, message: string) => void;
}

export const ContactEditDrawerBody: React.FC<ContactEditDrawerBodyProps> = ({
  contact,
  tenant,
  availableTags,
  teamAgents = [],
  leadAssignmentEnabled = false,
  onBack,
  onClose,
  onSaved,
}) => {
  const initialTags = useMemo(() => getTagList(contact.tags), [contact.tags]);
  const initialAssignedToId = useMemo(() => {
    if (!contact.assignedTo) return '';
    if (typeof contact.assignedTo === 'string') return contact.assignedTo;
    return String(contact.assignedTo._id || contact.assignedTo.id || '');
  }, [contact.assignedTo]);
  const initialNotes = useMemo(
    () => (typeof contact.customFields?.notes === 'string' ? contact.customFields.notes : ''),
    [contact.customFields]
  );
  const initialAttrValues = useMemo(() => {
    const out: Record<string, string> = {};
    if (contact.customFields && typeof contact.customFields === 'object') {
      for (const [k, v] of Object.entries(contact.customFields)) {
        if (!RESERVED_CUSTOM_ATTR_KEYS.has(k.toLowerCase()) && v !== undefined && v !== null) {
          out[k] = String(v);
        }
      }
    }
    return out;
  }, [contact.customFields]);

  const [name, setName] = useState(contact.name || '');
  const [phone, setPhone] = useState(contact.phone || '');
  const [email, setEmail] = useState(contact.email || '');
  const [chatStatus, setChatStatus] = useState<Customer['chatStatus']>(
    contact.chatStatus || 'open'
  );
  const [leadStage, setLeadStage] = useState<string>(contact.leadStage || 'new_lead');
  const [chatQueue, setChatQueue] = useState<string>(contact.chatQueue || 'General');
  const [assignedToId, setAssignedToId] = useState<string>(initialAssignedToId);
  const [optOut, setOptOut] = useState<boolean>(Boolean(contact.optOut));
  const [draftTags, setDraftTags] = useState<string[]>(initialTags);
  const [newTagInput, setNewTagInput] = useState('');
  const [notes, setNotes] = useState<string>(initialNotes);
  const [attributeDefs, setAttributeDefs] = useState<CustomAttributeDefinition[]>([]);
  const [attrValues, setAttrValues] = useState<Record<string, string>>(initialAttrValues);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tenant?.id) return;
    apiClient<{ attributes?: CustomAttributeDefinition[] }>(
      `/api/customers/attributes?tenantId=${tenant.id}`
    )
      .then((res) => setAttributeDefs(Array.isArray(res?.attributes) ? res.attributes : []))
      .catch(() => setAttributeDefs([]));
  }, [tenant?.id]);

  const phoneIsMasked = isMaskedPhoneValue(phone);
  const emailIsMasked = isMaskedEmailValue(email);

  const stageOptions = useMemo(() => {
    const known = new Set(LEAD_STAGE_OPTIONS.map((o) => o.value));
    if (leadStage && !known.has(leadStage)) {
      return [...LEAD_STAGE_OPTIONS, { value: leadStage, label: formatLeadStageLabel(leadStage) }];
    }
    return LEAD_STAGE_OPTIONS;
  }, [leadStage]);

  const handleAddDraftTag = (raw: string) => {
    const clean = normalizeTagSlug(raw);
    if (!clean) return;
    setDraftTags((prev) =>
      prev.some((t) => normalizeTagSlug(t) === clean) ? prev : [...prev, clean]
    );
    setNewTagInput('');
  };

  const handleRemoveDraftTag = (tagToRemove: string) => {
    setDraftTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const suggestedTags = useMemo(() => {
    const activeSet = new Set(draftTags.map((t) => normalizeTagSlug(t)));
    return availableTags.filter((t) => !activeSet.has(normalizeTagSlug(t.name))).slice(0, 6);
  }, [availableTags, draftTags]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!tenant) return;
    const cleanName = name.trim();
    const cleanPhone = phone.trim();
    const cleanEmail = email.trim();
    const cleanQueue = chatQueue.trim() || 'General';
    if (!cleanName) {
      setError('Contact name is required');
      return;
    }
    if (!cleanPhone) {
      setError('Phone number is required');
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const qs = `?tenantId=${tenant.id}`;

      // 1. Update core identity, stage, queue & changed notes via PUT /api/customers/:id
      //    Never overwrite unedited masked phone/email values!
      const putPayload: Record<string, unknown> = {
        name: cleanName,
        leadStage,
        chatQueue: cleanQueue,
      };
      if (!isMaskedPhoneValue(cleanPhone)) {
        putPayload.phone = cleanPhone;
      }
      if (!isMaskedEmailValue(cleanEmail)) {
        putPayload.email = cleanEmail;
      }
      if (notes.trim() !== initialNotes.trim()) {
        putPayload.customFields = { notes: notes.trim() };
      }

      const baseRes = await apiClient<CustomerMutationResponse>(
        `/api/customers/${contact._id}${qs}`,
        {
          method: 'PUT',
          body: JSON.stringify(putPayload),
        }
      );

      let latestCustomer: Customer = baseRes?.customer
        ? { ...contact, ...baseRes.customer }
        : {
            ...contact,
            name: cleanName,
            ...(!isMaskedPhoneValue(cleanPhone) ? { phone: cleanPhone } : {}),
            ...(!isMaskedEmailValue(cleanEmail)
              ? { email: cleanEmail || undefined }
              : {}),
            leadStage,
            chatQueue: cleanQueue,
            customFields: {
              ...(contact.customFields || {}),
              notes: notes.trim(),
            },
          };

      // Preserve masked display if user did not edit masked phone/email
      if (isMaskedPhoneValue(cleanPhone)) {
        latestCustomer.phone = contact.phone;
      }
      if (isMaskedEmailValue(cleanEmail)) {
        latestCustomer.email = contact.email;
      }

      // 2. Update conversation status via PUT /api/customers/:id/status if changed
      if (chatStatus !== contact.chatStatus) {
        const statusRes = await apiClient<CustomerMutationResponse>(
          `/api/customers/${contact._id}/status${qs}`,
          {
            method: 'PUT',
            body: JSON.stringify({ chatStatus }),
          }
        );
        latestCustomer = statusRes?.customer
          ? { ...latestCustomer, ...statusRes.customer }
          : { ...latestCustomer, chatStatus };
      }

      // 3. Update owner assignment via PUT /api/customers/:id/assign if changed
      if ((leadAssignmentEnabled || teamAgents.length > 0) && assignedToId !== initialAssignedToId) {
        const assignRes = await apiClient<{ assignedTo?: Customer['assignedTo']; chatQueue?: string }>(
          `/api/customers/${contact._id}/assign${qs}`,
          {
            method: 'PUT',
            body: JSON.stringify({
              agentId: assignedToId || null,
              chatQueue: cleanQueue,
            }),
          }
        );
        latestCustomer = {
          ...latestCustomer,
          assignedTo: assignRes?.assignedTo ?? (assignedToId || null),
          chatQueue: assignRes?.chatQueue || cleanQueue,
        };
      }

      // 4. Update opt-out / block status via PUT /api/customers/:id/block if changed
      if (optOut !== Boolean(contact.optOut)) {
        const blockRes = await apiClient<CustomerMutationResponse>(
          `/api/customers/${contact._id}/block${qs}`,
          {
            method: 'PUT',
            body: JSON.stringify({ blocked: optOut }),
          }
        );
        latestCustomer = blockRes?.customer
          ? { ...latestCustomer, ...blockRes.customer }
          : { ...latestCustomer, optOut };
      }

      // 5. Sync added & removed labels via POST/DELETE /api/customers/:id/tags
      const pendingTypedTag = normalizeTagSlug(newTagInput);
      const finalTags = pendingTypedTag
        ? Array.from(new Set([...draftTags, pendingTypedTag]))
        : draftTags;

      const origNormMap = new Map(initialTags.map((t) => [normalizeTagSlug(t), t]));
      const nextNormSet = new Set(finalTags.map((t) => normalizeTagSlug(t)));

      const tagsToAdd = finalTags.filter((t) => !origNormMap.has(normalizeTagSlug(t)));
      const tagsToRemove = initialTags.filter((t) => !nextNormSet.has(normalizeTagSlug(t)));

      let latestTags = latestCustomer.tags || initialTags;

      for (const tag of tagsToAdd) {
        const tagRes = await apiClient<{ tags?: string[] }>(
          `/api/customers/${contact._id}/tags${qs}`,
          {
            method: 'POST',
            body: JSON.stringify({ tag }),
          }
        );
        if (Array.isArray(tagRes?.tags)) latestTags = tagRes.tags;
      }

      for (const tag of tagsToRemove) {
        const tagRes = await apiClient<{ tags?: string[] }>(
          `/api/customers/${contact._id}/tags/${encodeURIComponent(tag)}${qs}`,
          {
            method: 'DELETE',
          }
        );
        if (Array.isArray(tagRes?.tags)) latestTags = tagRes.tags;
      }

      // 6. Diff non-reserved custom attributes so unchanged keys never trigger spurious workflow runs
      const changedAttributes: Record<string, string> = {};
      const allCandidateKeys = new Set<string>([
        ...attributeDefs.map((a) => a.key),
        ...Object.keys(attrValues),
      ]);
      for (const key of allCandidateKeys) {
        if (!key || RESERVED_CUSTOM_ATTR_KEYS.has(key.toLowerCase())) continue;
        const prevVal = (initialAttrValues[key] ?? '').trim();
        const nextVal = (attrValues[key] ?? '').trim();
        if (prevVal !== nextVal) {
          changedAttributes[key] = nextVal;
        }
      }

      if (Object.keys(changedAttributes).length > 0) {
        await apiClient(`/api/customers/${contact._id}/attributes${qs}`, {
          method: 'PATCH',
          body: JSON.stringify({ attributes: changedAttributes }),
        });
      }

      latestCustomer = {
        ...latestCustomer,
        tags: latestTags,
        customFields: {
          ...(latestCustomer.customFields || {}),
          ...changedAttributes,
          notes: notes.trim(),
        },
      };

      onSaved(latestCustomer, 'Contact updated');
    } catch (err: unknown) {
      if (isDuplicatePhoneError(err)) {
        setError(
          getErrorMessage(
            err,
            'Another contact already uses this phone number. Use Merge Duplicates or choose another number.'
          )
        );
      } else {
        setError(getErrorMessage(err, 'Could not save contact changes'));
      }
    } finally {
      setIsSaving(false);
    }
  };

  const editBlocks = useMemo<SalonPagedFormBlock[]>(() => {
    const blocks: SalonPagedFormBlock[] = [
      {
        id: 'edit-identity-name',
        pageTitle: 'Identity & Routing',
        content: (
          <div>
            <label
              htmlFor="edit-contact-name"
              className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1"
            >
              Full Name *
            </label>
            <input
              id="edit-contact-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className={INPUT_CLASS}
            />
          </div>
        ),
      },
      {
        id: 'edit-identity-contact',
        pageTitle: 'Identity & Routing',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="edit-contact-phone"
                className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1"
              >
                Phone Number *
              </label>
              <input
                id="edit-contact-phone"
                type="tel"
                data-salon-phone="true"
                data-skip-validate={phoneIsMasked ? 'true' : undefined}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                className={`${INPUT_CLASS} tabular-nums`}
              />
              {phoneIsMasked && (
                <p className="text-[10px] text-slate-500 dark:text-zinc-400 mt-1 leading-snug">
                  Masked for privacy — leave as-is to keep existing number
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="edit-contact-email"
                className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1"
              >
                Email Address
              </label>
              <input
                id="edit-contact-email"
                type={emailIsMasked ? 'text' : 'email'}
                data-skip-validate={emailIsMasked ? 'true' : undefined}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className={INPUT_CLASS}
              />
            </div>
          </div>
        ),
      },
      {
        id: 'edit-lifecycle-routing',
        pageTitle: 'Identity & Routing',
        content: (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="edit-contact-status"
                  className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1"
                >
                  Conversation Status
                </label>
                <SalonSelect
                  id="edit-contact-status"
                  hoverHighlightTone="default"
                  value={chatStatus}
                  onValueChange={(val) => setChatStatus(val as Customer['chatStatus'])}
                  className={INPUT_CLASS}
                >
                  <option value="open">Open</option>
                  <option value="awaiting_reply">Awaiting Customer Reply</option>
                  <option value="resolved">Resolved</option>
                  <option value="expired">Expired</option>
                </SalonSelect>
              </div>

              <div>
                <label
                  htmlFor="edit-contact-stage"
                  className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1"
                >
                  Lead Stage
                </label>
                <SalonSelect
                  id="edit-contact-stage"
                  hoverHighlightTone="default"
                  value={leadStage}
                  onValueChange={setLeadStage}
                  className={INPUT_CLASS}
                >
                  {stageOptions.map((st) => (
                    <option key={st.value} value={st.value}>
                      {st.label}
                    </option>
                  ))}
                </SalonSelect>
              </div>
            </div>

            <div
              className={`grid grid-cols-1 ${
                leadAssignmentEnabled || teamAgents.length > 0 ? 'sm:grid-cols-2' : ''
              } gap-2.5`}
            >
              <div>
                <label
                  htmlFor="edit-contact-queue"
                  className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1"
                >
                  Chat Queue
                </label>
                <input
                  id="edit-contact-queue"
                  type="text"
                  value={chatQueue}
                  onChange={(e) => setChatQueue(e.target.value)}
                  placeholder="General"
                  className={INPUT_CLASS}
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {CHAT_QUEUE_PRESETS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setChatQueue(q)}
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-medium border transition cursor-pointer ${
                        chatQueue.toLowerCase() === q.toLowerCase()
                          ? 'bg-teal-700/12 dark:bg-teal-400/15 border-teal-600/35 text-teal-800 dark:text-teal-300'
                          : 'bg-white/70 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:bg-white'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              {(leadAssignmentEnabled || teamAgents.length > 0) && (
                <div>
                  <label
                    htmlFor="edit-contact-owner"
                    className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1"
                  >
                    Assigned Owner
                  </label>
                  <SalonSelect
                    id="edit-contact-owner"
                    hoverHighlightTone="default"
                    value={assignedToId}
                    onValueChange={setAssignedToId}
                    className={INPUT_CLASS}
                  >
                    <option value="">Unassigned</option>
                    {teamAgents.map((agent) => (
                      <option key={agent.id} value={agent.id}>
                        {agent.name}
                      </option>
                    ))}
                  </SalonSelect>
                </div>
              )}
            </div>
          </div>
        ),
      },
      {
        id: 'edit-opt-out',
        pageTitle: 'Identity & Routing',
        content: (
          <div className="p-2.5 rounded-xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10">
            <TahoeSwitchRow
              checked={optOut}
              onChange={setOptOut}
              title="Opted Out / Do Not Disturb"
              description="Excludes contact from broadcasts and automated nudges"
              size="mini"
              accent="teal"
            />
          </div>
        ),
      },
      {
        id: 'edit-labels',
        strictPageBreak: true,
        pageTitle: 'Labels, Attributes & Notes',
        content: (
          <div className="space-y-2">
            <label
              htmlFor="edit-contact-tag-input"
              className="block text-xs font-medium text-slate-700 dark:text-zinc-300"
            >
              Labels
            </label>

            {draftTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {draftTags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-lg text-[11.5px] font-medium bg-white/85 dark:bg-white/[0.08] border border-slate-200/85 dark:border-white/12 text-slate-800 dark:text-zinc-100"
                  >
                    <span className="break-words">{tag}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveDraftTag(tag)}
                      aria-label={`Remove label ${tag}`}
                      className="p-0.5 rounded hover:bg-slate-900/10 dark:hover:bg-white/15 text-slate-500 dark:text-zinc-300 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <input
                id="edit-contact-tag-input"
                type="text"
                value={newTagInput}
                onChange={(e) => setNewTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddDraftTag(newTagInput);
                  }
                }}
                placeholder="Add label name"
                className={`${INPUT_CLASS} flex-1`}
              />
              <button
                type="button"
                disabled={!newTagInput.trim()}
                onClick={() => handleAddDraftTag(newTagInput)}
                className="px-3 min-h-[38px] md:min-h-[34px] text-xs font-semibold rounded-xl border border-slate-200/90 dark:border-white/12 bg-white/85 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-45 inline-flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            {suggestedTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {suggestedTags.map((t) => (
                  <button
                    key={t.name}
                    type="button"
                    onClick={() => handleAddDraftTag(t.name)}
                    className="px-2 py-1 text-[11px] font-medium rounded-lg border border-slate-200/80 dark:border-white/10 bg-white/65 dark:bg-white/[0.04] text-slate-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-white/10 transition cursor-pointer"
                  >
                    + {t.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        ),
      },
    ];

    if (attributeDefs.length > 0) {
      blocks.push({
        id: 'edit-custom-attributes',
        pageTitle: 'Labels, Attributes & Notes',
        content: (
          <div className="space-y-2 pt-1">
            <span className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
              Custom Attributes
            </span>
            <div className="grid grid-cols-1 gap-2">
              {attributeDefs.map((attr) => {
                const rawVal = attrValues[attr.key] || '';
                if (attr.type === 'boolean') {
                  const boolChecked =
                    rawVal.toLowerCase() === 'true' ||
                    rawVal === '1' ||
                    rawVal.toLowerCase() === 'yes';
                  return (
                    <div
                      key={attr.key}
                      className="px-3 py-2 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10"
                    >
                      <TahoeSwitchRow
                        checked={boolChecked}
                        onChange={(next) =>
                          setAttrValues((prev) => ({
                            ...prev,
                            [attr.key]: next ? 'true' : 'false',
                          }))
                        }
                        title={attr.label}
                        size="mini"
                        accent="teal"
                      />
                    </div>
                  );
                }
                if (attr.type === 'date') {
                  return (
                    <div key={attr.key}>
                      <label className="block text-[11px] text-slate-500 dark:text-zinc-400 mb-1">
                        {attr.label}
                      </label>
                      <SalonDatePicker
                        value={rawVal}
                        onValueChange={(val) =>
                          setAttrValues((prev) => ({ ...prev, [attr.key]: val }))
                        }
                        allowClear
                        aria-label={attr.label}
                        className={INPUT_CLASS}
                      />
                    </div>
                  );
                }
                if (attr.type === 'select' && (attr.options?.length || 0) > 0) {
                  return (
                    <div key={attr.key}>
                      <label className="block text-[11px] text-slate-500 dark:text-zinc-400 mb-1">
                        {attr.label}
                      </label>
                      <SalonSelect
                        value={rawVal}
                        onValueChange={(val) =>
                          setAttrValues((prev) => ({ ...prev, [attr.key]: val }))
                        }
                        className={INPUT_CLASS}
                      >
                        <option value="">Select {attr.label}...</option>
                        {attr.options!.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </SalonSelect>
                    </div>
                  );
                }
                return (
                  <div key={attr.key}>
                    <label className="block text-[11px] text-slate-500 dark:text-zinc-400 mb-1">
                      {attr.label}
                    </label>
                    <input
                      type={attr.type === 'number' ? 'number' : 'text'}
                      value={rawVal}
                      onChange={(e) =>
                        setAttrValues((prev) => ({ ...prev, [attr.key]: e.target.value }))
                      }
                      placeholder={`Enter ${attr.label}`}
                      className={INPUT_CLASS}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ),
      });
    }

    blocks.push({
      id: 'edit-notes',
      pageTitle: 'Labels, Attributes & Notes',
      content: (
        <div>
          <label
            htmlFor="edit-contact-notes"
            className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1"
          >
            Notes
          </label>
          <textarea
            id="edit-contact-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Preferences, follow-up context, or internal reminders"
            className={`${TEXTAREA_CLASS} resize-none`}
          />
        </div>
      ),
    });

    return blocks;
  }, [
    name,
    phone,
    phoneIsMasked,
    email,
    emailIsMasked,
    chatStatus,
    leadStage,
    stageOptions,
    chatQueue,
    leadAssignmentEnabled,
    teamAgents,
    assignedToId,
    optOut,
    draftTags,
    newTagInput,
    suggestedTags,
    attributeDefs,
    attrValues,
    notes,
  ]);

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to contact details"
            data-tahoe-tooltip="Back to details"
            className="p-1.5 -ml-1 rounded-lg text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug truncate">
              Edit Contact
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug truncate">
              Updating {contact.name || contact.phone}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Edit Contact panel"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <SalonPagedForm
        blocks={editBlocks}
        resetKey={`edit-${contact._id}`}
        onSubmit={handleSubmit}
        onCancel={onBack}
        topBanner={error ? <div className={CALM_ALERT_BANNER}>{error}</div> : undefined}
        submitLabel="Save Changes"
        submittingLabel="Saving..."
        isSubmitting={isSaving}
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

/* ── 6. MANAGE CUSTOM ATTRIBUTES SCHEMA DRAWER BODY ─────────────────────────── */
export interface ManageAttributesDrawerBodyProps {
  tenant: Tenant | null;
  onClose: () => void;
  onRefresh: () => void;
  onNotice: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export const ManageAttributesDrawerBody: React.FC<ManageAttributesDrawerBodyProps> = ({
  tenant,
  onClose,
  onRefresh,
  onNotice,
}) => {
  const [attributes, setAttributes] = useState<
    Array<CustomAttributeDefinition & { _id?: string; required?: boolean }>
  >([]);
  const [isLoading, setIsLoading] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [typeInput, setTypeInput] = useState<CustomAttributeDefinition['type']>('text');
  const [optionsInput, setOptionsInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [pendingDeleteAttr, setPendingDeleteAttr] = useState<{
    id: string;
    label: string;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [isDeletingAttr, setIsDeletingAttr] = useState(false);

  const loadAttributes = async () => {
    if (!tenant?.id) return;
    setIsLoading(true);
    try {
      const res = await apiClient<{
        attributes?: Array<CustomAttributeDefinition & { _id?: string }>;
      }>(`/api/customers/attributes?tenantId=${tenant.id}`);
      setAttributes(Array.isArray(res?.attributes) ? res.attributes : []);
    } catch {
      setAttributes([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadAttributes();
    }, 0);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant?.id]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !keyInput.trim()) return;
    setIsSaving(true);
    try {
      await apiClient(`/api/customers/attributes?tenantId=${tenant.id}`, {
        method: 'POST',
        body: JSON.stringify({
          key: keyInput.trim(),
          label: labelInput.trim() || keyInput.trim(),
          type: typeInput,
          options:
            typeInput === 'select'
              ? optionsInput
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
              : [],
        }),
      });
      setKeyInput('');
      setLabelInput('');
      setOptionsInput('');
      await loadAttributes();
      onRefresh();
      onNotice('Custom attribute saved', 'success');
    } catch (err: unknown) {
      onNotice(getErrorMessage(err, 'Failed to save custom attribute'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDeleteAttr = async () => {
    if (!tenant?.id || !pendingDeleteAttr) return;
    setIsDeletingAttr(true);
    try {
      await apiClient(
        `/api/customers/attributes/${pendingDeleteAttr.id}?tenantId=${tenant.id}`,
        {
          method: 'DELETE',
        }
      );
      setPendingDeleteAttr(null);
      await loadAttributes();
      onRefresh();
      onNotice('Custom attribute deleted', 'success');
    } catch (err: unknown) {
      onNotice(getErrorMessage(err, 'Failed to delete attribute'), 'error');
    } finally {
      setIsDeletingAttr(false);
    }
  };

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug truncate">
            Custom Contact Attributes
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug truncate">
            Define structured schema fields for segments, CSV imports, and Bot Studio
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Custom Attributes"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none p-4 space-y-4">
        <form
          onSubmit={handleCreate}
          className="space-y-2.5 p-3 rounded-xl bg-white/75 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10"
        >
          <div className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
            Add Attribute Field
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={labelInput}
              onChange={(e) => {
                setLabelInput(e.target.value);
                if (!keyInput) {
                  setKeyInput(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'));
                }
              }}
              placeholder="Display Label (e.g. Membership Tier)"
              className={INPUT_CLASS}
              required
            />
            <input
              type="text"
              value={keyInput}
              onChange={(e) =>
                setKeyInput(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))
              }
              placeholder="key_slug"
              className={`${INPUT_CLASS} font-mono`}
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-2 items-center">
            <SalonSelect
              value={typeInput}
              onValueChange={(v) => setTypeInput(v as CustomAttributeDefinition['type'])}
              className={INPUT_CLASS}
            >
              <option value="text">Text</option>
              <option value="number">Number</option>
              <option value="date">Date</option>
              <option value="boolean">Boolean</option>
              <option value="select">Select Options</option>
            </SalonSelect>
            {typeInput === 'select' ? (
              <input
                type="text"
                value={optionsInput}
                onChange={(e) => setOptionsInput(e.target.value)}
                placeholder="Gold, Silver, Platinum"
                className={INPUT_CLASS}
              />
            ) : (
              <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                Available in Smart Segments as customFields.{keyInput || 'key'}
              </span>
            )}
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSaving || !keyInput.trim()}
              className="h-8 px-3.5 text-xs font-semibold rounded-xl bg-teal-700 hover:bg-teal-800 text-white cursor-pointer disabled:opacity-50"
            >
              {isSaving ? 'Saving...' : 'Save Field'}
            </button>
          </div>
        </form>

        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-slate-800 dark:text-zinc-200 tabular-nums">
            Defined Attributes ({attributes.length})
          </div>
          {isLoading ? (
            <div className="text-xs text-slate-500 py-4 text-center">Loading attributes...</div>
          ) : attributes.length === 0 ? (
            <div className="text-xs text-slate-500 dark:text-zinc-400 py-4 text-center">
              No custom attributes configured yet
            </div>
          ) : (
            attributes.map((attr) => (
              <div
                key={attr._id || attr.key}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/80 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    {attr.label}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 font-mono">
                    {attr.key} · {attr.type}
                    {attr.options?.length ? ` (${attr.options.join(', ')})` : ''}
                  </div>
                </div>
                {attr._id && (
                  <button
                    type="button"
                    onClick={(e) =>
                      setPendingDeleteAttr({
                        id: attr._id!,
                        label: attr.label,
                        anchorEl: e.currentTarget,
                      })
                    }
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                    aria-label={`Delete ${attr.label}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      <TahoeConfirmPopover
        open={Boolean(pendingDeleteAttr)}
        title={
          pendingDeleteAttr
            ? `Delete "${pendingDeleteAttr.label}" Attribute`
            : 'Delete Custom Attribute'
        }
        description="Remove this attribute definition from the workspace schema? Existing contact values will no longer be indexed in segment builders."
        confirmLabel="Delete Attribute"
        tone="danger"
        accentTheme="teal"
        isBusy={isDeletingAttr}
        anchorEl={pendingDeleteAttr?.anchorEl ?? null}
        onConfirm={handleConfirmDeleteAttr}
        onCancel={() => setPendingDeleteAttr(null)}
      />
    </div>
  );
};

/* ── 7. MERGE DUPLICATE CONTACTS DRAWER BODY ───────────────────────────────── */
export interface MergeDuplicatesDrawerBodyProps {
  tenant: Tenant | null;
  onClose: () => void;
  onMerged: () => void;
  onNotice: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export const MergeDuplicatesDrawerBody: React.FC<MergeDuplicatesDrawerBodyProps> = ({
  tenant,
  onClose,
  onMerged,
  onNotice,
}) => {
  const [groups, setGroups] = useState<
    Array<{ matchKey: string; matchType: 'phone' | 'email'; contacts: Customer[] }>
  >([]);
  const [selectedPrimaryByKey, setSelectedPrimaryByKey] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [mergingKey, setMergingKey] = useState<string | null>(null);

  const loadDuplicates = async () => {
    if (!tenant?.id) return;
    setIsLoading(true);
    try {
      const res = await apiClient<{
        groups?: Array<{ matchKey: string; matchType: 'phone' | 'email'; contacts: Customer[] }>;
      }>(`/api/customers/duplicates?tenantId=${tenant.id}`);
      const list = Array.isArray(res?.groups) ? res.groups : [];
      setGroups(list);
      const defaults: Record<string, string> = {};
      list.forEach((g) => {
        if (g.contacts[0]?._id) defaults[`${g.matchType}:${g.matchKey}`] = g.contacts[0]._id;
      });
      setSelectedPrimaryByKey(defaults);
    } catch {
      setGroups([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadDuplicates();
    }, 0);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant?.id]);

  const handleMergeGroup = async (groupKey: string, contacts: Customer[]) => {
    if (!tenant?.id) return;
    const primaryId = selectedPrimaryByKey[groupKey] || contacts[0]?._id;
    const secondaryIds = contacts.map((c) => c._id).filter((id) => id !== primaryId);
    if (!primaryId || secondaryIds.length === 0) return;

    setMergingKey(groupKey);
    try {
      const res = await apiClient<{ mergedCount?: number }>(
        `/api/customers/merge?tenantId=${tenant.id}`,
        {
          method: 'POST',
          body: JSON.stringify({ primaryId, secondaryIds }),
        }
      );
      onNotice(`Merged ${res?.mergedCount || secondaryIds.length} duplicate records`, 'success');
      await loadDuplicates();
      onMerged();
    } catch (err: unknown) {
      onNotice(getErrorMessage(err, 'Failed to merge duplicates'), 'error');
    } finally {
      setMergingKey(null);
    }
  };

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug truncate">
            Duplicate Contact Cleanup
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug truncate">
            Combine duplicate phone/email profiles and preserve all chat threads
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Merge Duplicates"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none p-4 space-y-3">
        {isLoading ? (
          <div className="text-xs text-slate-500 py-8 text-center">
            Scanning directory for duplicates...
          </div>
        ) : groups.length === 0 ? (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-800 dark:text-emerald-200 text-center">
            No duplicate phone or email contacts detected
          </div>
        ) : (
          groups.map((grp) => {
            const gKey = `${grp.matchType}:${grp.matchKey}`;
            const chosenPrimary = selectedPrimaryByKey[gKey] || grp.contacts[0]?._id;
            return (
              <div
                key={gKey}
                className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                    Duplicate {grp.matchType}: {grp.matchKey} ({grp.contacts.length})
                  </span>
                  <button
                    type="button"
                    disabled={mergingKey === gKey}
                    onClick={() => void handleMergeGroup(gKey, grp.contacts)}
                    className="h-7 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {mergingKey === gKey ? 'Merging...' : 'Merge Selected'}
                  </button>
                </div>
                <div className="space-y-1">
                  {grp.contacts.map((c) => (
                    <label
                      key={c._id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/[0.03] dark:bg-white/[0.04] text-xs cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="radio"
                          name={`dup_${gKey}`}
                          checked={chosenPrimary === c._id}
                          onChange={() =>
                            setSelectedPrimaryByKey((prev) => ({ ...prev, [gKey]: c._id }))
                          }
                          className="accent-teal-700"
                        />
                        <span className="font-medium text-slate-800 dark:text-zinc-100 truncate">
                          {c.name || 'Unnamed'}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                        {chosenPrimary === c._id ? 'Primary' : 'Will merge'}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
