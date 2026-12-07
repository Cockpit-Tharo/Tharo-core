'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Customer, Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import type { CustomAttributeDefinition } from '@/components/shared/SmartSegmentBuilder';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Edit2,
  Mail,
  MessageSquare,
  Phone,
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
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';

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

/**
 * RFC-4180 compliant CSV parser supporting double-quoted fields,
 * embedded commas, escaped quotes (""), and embedded newlines.
 */
export function parseCsvRows(raw: string): Array<Record<string, string>> {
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

  if (matrix.length < 2) return [];

  const rawHeaders = matrix[0].map((h) => h.trim().toLowerCase());
  const normalizedHeaders = rawHeaders.map((h) => h.replace(/[^a-z0-9]/g, ''));

  const hasPhoneColumn = normalizedHeaders.some((h) =>
    ['phone', 'mobile', 'phonenumber', 'whatsapp', 'whatsappnumber'].includes(h)
  );
  if (!hasPhoneColumn) return [];

  const rows: Array<Record<string, string>> = [];

  for (let r = 1; r < matrix.length; r++) {
    const cols = matrix[r];
    if (!cols.some((cell) => cell.length > 0)) continue;

    const record: Record<string, string> = {};
    for (let c = 0; c < rawHeaders.length; c++) {
      const value = cols[c] ?? '';
      const rawKey = rawHeaders[c];
      const normKey = normalizedHeaders[c];
      if (!rawKey) continue;

      record[rawKey] = value;

      if (['phone', 'mobile', 'phonenumber', 'whatsapp', 'whatsappnumber'].includes(normKey)) {
        if (!record.phone && value) record.phone = value;
      } else if (['name', 'fullname', 'contactname', 'customername'].includes(normKey)) {
        if (!record.name && value) record.name = value;
      } else if (['email', 'emailaddress'].includes(normKey)) {
        if (!record.email && value) record.email = value;
      } else if (['tags', 'labels', 'tag', 'label', 'segments'].includes(normKey)) {
        if (!record.tags && value) record.tags = value;
      }
    }

    rows.push(record);
  }

  return rows;
}

/* ── 1. ADD CONTACT DRAWER BODY (Glass Split Inspector) ─────────────────────── */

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

  const handleSubmit = async (e: React.FormEvent) => {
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
      setError(getErrorMessage(err, 'Could not add contact'));
    } finally {
      setIsSaving(false);
    }
  };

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

      {/* Form Body */}
      <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none p-4 space-y-3.5">
          {error && <div className={CALM_ALERT_BANNER}>{error}</div>}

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
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setVerifyStatus(null);
                }}
                placeholder="+919876543210"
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

          <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={verifyWhatsApp}
              onChange={(e) => setVerifyWhatsApp(e.target.checked)}
              className="mt-0.5 accent-teal-700 dark:accent-teal-500 cursor-pointer"
            />
            <span className="leading-snug">Verify number exists on WhatsApp before saving</span>
          </label>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3.5 text-xs font-semibold rounded-xl border border-slate-200/90 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/10 transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="h-8 px-3.5 text-xs font-semibold rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white shadow-2xs transition cursor-pointer disabled:opacity-50"
          >
            {isSaving ? 'Saving' : 'Save Contact'}
          </button>
        </div>
      </form>
    </div>
  );
};

/* ── 2. IMPORT CSV DRAWER BODY (Glass Split Inspector) ──────────────────────── */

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
    apiClient<{ attributes?: CustomAttributeDefinition[] }>(`/api/customers/attributes?tenantId=${tenant.id}`)
      .then((res) => setAttributeDefs(Array.isArray(res?.attributes) ? res.attributes : []))
      .catch(() => setAttributeDefs([]));
  }, [tenant?.id]);

  const detectedCsvHeaders = useMemo(() => {
    const firstLine = csvText.split(/\r?\n/).find((l) => l.trim().length > 0) || '';
    return firstLine
      .split(',')
      .map((h) => h.replace(/^"|"$/g, '').trim())
      .filter(Boolean);
  }, [csvText]);

  const rawParsedRows = useMemo(() => parseCsvRows(csvText), [csvText]);
  const previewRowCount = rawParsedRows.length;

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

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !csvText.trim()) return;
    setIsImporting(true);
    setError(null);
    setImportResult(null);

    try {
      const rows = rawParsedRows.map((rawRow) => {
        if (Object.keys(columnMap).length === 0) return rawRow;
        const mapped: Record<string, unknown> = { customFields: {} as Record<string, string> };
        const cf = mapped.customFields as Record<string, string>;
        for (const [csvCol, rawVal] of Object.entries(rawRow)) {
          const target = columnMap[csvCol] || csvCol.toLowerCase();
          if (target === 'ignore') continue;
          if (target.startsWith('customFields.')) {
            cf[target.slice('customFields.'.length)] = rawVal;
          } else {
            mapped[target] = rawVal;
          }
        }
        return mapped;
      });
      if (rows.length === 0) {
        setError('No contact rows detected. Ensure header includes phone and name');
        setIsImporting(false);
        return;
      }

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

      {/* Form Body */}
      <form onSubmit={handleImport} className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none p-4 space-y-3.5">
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
              rows={6}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className={`${TEXTAREA_CLASS} font-mono text-[11.5px] leading-relaxed`}
            />
          </div>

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

          {detectedCsvHeaders.length > 0 && previewRowCount > 0 && (
            <div className="p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 space-y-2">
              <span className="text-[11.5px] font-semibold text-slate-800 dark:text-zinc-200 block">
                Map CSV Columns
              </span>
              <div className="grid grid-cols-1 gap-1.5">
                {detectedCsvHeaders.slice(0, 10).map((col) => {
                  const defaultTarget = ['name', 'phone', 'email', 'tags'].includes(col.toLowerCase())
                    ? col.toLowerCase()
                    : `customFields.${col.toLowerCase().replace(/[^a-z0-9_]/g, '_')}`;
                  return (
                    <div key={col} className="grid grid-cols-[1fr_140px] gap-2 items-center text-[11px]">
                      <span className="font-medium text-slate-700 dark:text-zinc-300 truncate">{col}</span>
                      <SalonSelect
                        value={columnMap[col] || defaultTarget}
                        onValueChange={(val) => setColumnMap((prev) => ({ ...prev, [col]: val }))}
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
                        <option value={defaultTarget}>Auto ({defaultTarget})</option>
                        <option value="ignore">Skip Column</option>
                      </SalonSelect>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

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
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3.5 text-xs font-semibold rounded-xl border border-slate-200/90 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/10 transition cursor-pointer"
          >
            Close
          </button>
          <button
            type="submit"
            disabled={isImporting || previewRowCount === 0}
            className="h-8 px-3.5 text-xs font-semibold rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white shadow-2xs transition cursor-pointer disabled:opacity-50"
          >
            {isImporting ? 'Importing' : 'Import Contacts'}
          </button>
        </div>
      </form>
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

/* ── 4. CONTACT DETAIL DRAWER BODY (Read-Only Slate Split Inspector) ────────── */

export interface ContactDetailDrawerBodyProps {
  contact: Customer;
  tenant: Tenant | null;
  onClose: () => void;
  onEdit: () => void;
  onOpenChat: (customer: Customer) => void;
  onOpenTemplate: (customer: Customer) => void;
  onContactUpdated: (updated: Customer, message: string) => void;
  onContactDeleted: (deletedId: string, message: string) => void;
  onError: (message: string) => void;
}

export const ContactDetailDrawerBody: React.FC<ContactDetailDrawerBodyProps> = ({
  contact,
  tenant,
  onClose,
  onEdit,
  onOpenChat,
  onOpenTemplate,
  onContactUpdated,
  onContactDeleted,
  onError,
}) => {
  const [isTogglingOptOut, setIsTogglingOptOut] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [deleteBtnEl, setDeleteBtnEl] = useState<HTMLButtonElement | null>(null);

  const open24h = isContactWindowActive(contact.lastMessageReceivedAt);
  const tags = getTagList(contact.tags);
  const customFieldsObj = contact.customFields || {};
  const notesText =
    typeof customFieldsObj.notes === 'string' ? customFieldsObj.notes.trim() : '';

  const extraFields = Object.entries(customFieldsObj).filter(([key, val]) => {
    if (['vertical', 'recordType', 'leadId', 'notes'].includes(key)) return false;
    return val !== null && val !== undefined && String(val).trim() !== '';
  });

  const handleToggleOptOut = async () => {
    if (!tenant) return;
    setIsTogglingOptOut(true);
    try {
      const nextBlocked = !contact.optOut;
      const res = await apiClient<CustomerMutationResponse>(
        `/api/customers/${contact._id}/block?tenantId=${tenant.id}`,
        {
          method: 'PUT',
          body: JSON.stringify({ blocked: nextBlocked }),
        }
      );
      const updated: Customer = res?.customer
        ? { ...contact, ...res.customer }
        : { ...contact, optOut: nextBlocked };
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

  const handleConfirmDelete = async () => {
    if (!tenant) return;
    setIsDeleting(true);
    try {
      const res = await apiClient<{ message?: string }>(
        `/api/customers/${contact._id}?tenantId=${tenant.id}`,
        { method: 'DELETE' }
      );
      setIsDeleteConfirmOpen(false);
      onContactDeleted(contact._id, res?.message || 'Contact deleted');
    } catch (err: unknown) {
      onError(getErrorMessage(err, 'Could not delete contact'));
    } finally {
      setIsDeleting(false);
    }
  };

  const initials = (contact.name || 'UC')
    .split(/\s+/)
    .map((part) => part[0] || '')
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-slate-200/75 dark:border-white/10 flex items-start justify-between gap-2 shrink-0">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-white/90 dark:bg-white/[0.08] border border-slate-200/80 dark:border-white/10 text-teal-700 dark:text-teal-300 flex items-center justify-center text-xs font-semibold shrink-0 mt-0.5">
            {initials}
          </div>
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
              {contact.name || 'Unnamed Contact'}
            </h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5">
              <span>{formatChatStatusLabel(contact.chatStatus)}</span>
              {contact.whatsappName && contact.whatsappName !== contact.name && (
                <>
                  <span>·</span>
                  <span className="truncate">WhatsApp: {contact.whatsappName}</span>
                </>
              )}
              {contact.slaBreached && (
                <>
                  <span>·</span>
                  <span className="text-amber-700 dark:text-amber-400 font-medium">
                    SLA Breached
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <RoleGuard allowed={WRITE_ROLES}>
            <button
              type="button"
              onClick={onEdit}
              aria-label="Edit contact"
              data-tahoe-tooltip="Edit contact"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-white/75 dark:hover:bg-white/10 transition cursor-pointer"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </RoleGuard>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close contact inspector"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-white/75 dark:hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Detail Body */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none p-4 space-y-4">
        {/* Direct Contact Info */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-700 dark:text-zinc-300">
          <a
            href={`tel:${contact.phone.replace(/\s+/g, '')}`}
            className="inline-flex items-center gap-1.5 hover:text-slate-950 dark:hover:text-white tabular-nums transition"
          >
            <Phone className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
            <span>{contact.phone}</span>
          </a>
          {contact.email && (
            <a
              href={`mailto:${contact.email}`}
              className="inline-flex items-center gap-1.5 hover:text-slate-950 dark:hover:text-white transition min-w-0"
            >
              <Mail className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
              <span className="whitespace-normal break-all">{contact.email}</span>
            </a>
          )}
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onOpenChat(contact)}
            className="min-h-[36px] md:min-h-[34px] px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5 shrink-0" />
            <span>Open Chat</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenTemplate(contact)}
            className="min-h-[36px] md:min-h-[34px] px-3 py-1.5 rounded-xl border border-slate-200/90 dark:border-white/12 bg-white/85 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Send className="w-3.5 h-3.5 shrink-0" />
            <span>Send Template</span>
          </button>
        </div>

        {/* Key Metadata Cards */}
        <div className="grid grid-cols-2 gap-2">
          <div className="p-2.5 rounded-xl bg-white/80 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10">
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">24h Window</div>
            <div
              className={`text-xs font-semibold mt-0.5 ${
                open24h
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-slate-700 dark:text-zinc-300'
              }`}
            >
              {open24h ? '24h Active' : 'Template Only'}
            </div>
            {contact.lastMessageReceivedAt && (
              <div className="text-[10.5px] text-slate-400 dark:text-zinc-500 tabular-nums mt-0.5">
                Inbound: {formatContactDate(contact.lastMessageReceivedAt)}
              </div>
            )}
          </div>

          <div className="p-2.5 rounded-xl bg-white/80 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] text-slate-500 dark:text-zinc-400">Subscription</span>
              <RoleGuard allowed={WRITE_ROLES}>
                <button
                  type="button"
                  disabled={isTogglingOptOut}
                  onClick={handleToggleOptOut}
                  className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer disabled:opacity-50"
                >
                  {contact.optOut ? 'Re-Subscribe' : 'Opt-Out'}
                </button>
              </RoleGuard>
            </div>
            <div
              className={`text-xs font-semibold mt-0.5 flex items-center gap-1 ${
                contact.optOut
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-teal-700 dark:text-teal-400'
              }`}
            >
              {contact.optOut && <Ban className="w-3 h-3 shrink-0" />}
              <span>{contact.optOut ? 'Opted Out / DND' : 'Subscribed'}</span>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-white/80 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10">
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Conversation</div>
            <div className="text-xs font-semibold text-slate-900 dark:text-white mt-0.5">
              {formatChatStatusLabel(contact.chatStatus)}
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-white/80 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10">
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Last Active</div>
            <div className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5 inline-flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-400 dark:text-zinc-500 shrink-0" />
              <span>{formatContactDate(contact.lastInteraction)}</span>
            </div>
          </div>
        </div>

        {/* Labels */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-zinc-200">Labels</h3>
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

        {/* Notes */}
        <div className="space-y-1.5">
          <h3 className="text-xs font-semibold text-slate-800 dark:text-zinc-200">Notes</h3>
          <div className="p-2.5 rounded-xl bg-white/80 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10">
            {notesText ? (
              <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed whitespace-pre-wrap break-words">
                {notesText}
              </p>
            ) : (
              <p className="text-xs text-slate-500 dark:text-zinc-400">No notes added yet</p>
            )}
          </div>
        </div>

        {/* Additional Custom Fields */}
        {extraFields.length > 0 && (
          <div className="space-y-1.5">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
              Profile Attributes
            </h3>
            <div className="p-2.5 rounded-xl bg-white/80 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 space-y-1.5">
              {extraFields.map(([key, val]) => (
                <div
                  key={key}
                  className="flex items-start justify-between gap-2 text-xs leading-snug"
                >
                  <span className="text-slate-500 dark:text-zinc-400 capitalize shrink-0">
                    {key.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ')}
                  </span>
                  <span className="text-slate-800 dark:text-zinc-200 font-medium text-right break-words">
                    {String(val)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-4 py-3 border-t border-slate-200/75 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
        <RoleGuard allowed={ADMIN_ROLES}>
          <button
            ref={setDeleteBtnEl}
            type="button"
            disabled={isDeleting}
            onClick={() => setIsDeleteConfirmOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400 hover:bg-white/75 dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>
        </RoleGuard>
        <div className="ml-auto">
          <RoleGuard allowed={WRITE_ROLES}>
            <button
              type="button"
              onClick={onEdit}
              className="h-8 px-3.5 rounded-xl border border-slate-200/90 dark:border-white/15 bg-white/85 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/10 text-xs font-semibold text-slate-800 dark:text-white transition cursor-pointer"
            >
              Edit Contact
            </button>
          </RoleGuard>
        </div>
      </div>

      <TahoeConfirmPopover
        open={isDeleteConfirmOpen}
        title="Delete Contact"
        description={`Remove ${contact.name || contact.phone} from your directory? Linked conversations will be archived.`}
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

/* ── 5. CONTACT EDIT DRAWER BODY (Glass Split Inspector) ────────────────────── */

export interface ContactEditDrawerBodyProps {
  contact: Customer;
  tenant: Tenant | null;
  availableTags: TenantTagSummary[];
  onBack: () => void;
  onClose: () => void;
  onSaved: (updated: Customer, message: string) => void;
}

export const ContactEditDrawerBody: React.FC<ContactEditDrawerBodyProps> = ({
  contact,
  tenant,
  availableTags,
  onBack,
  onClose,
  onSaved,
}) => {
  const initialTags = useMemo(() => getTagList(contact.tags), [contact.tags]);

  const [name, setName] = useState(contact.name || '');
  const [phone, setPhone] = useState(contact.phone || '');
  const [email, setEmail] = useState(contact.email || '');
  const [chatStatus, setChatStatus] = useState<Customer['chatStatus']>(
    contact.chatStatus || 'open'
  );
  const [optOut, setOptOut] = useState<boolean>(Boolean(contact.optOut));
  const [draftTags, setDraftTags] = useState<string[]>(initialTags);
  const [newTagInput, setNewTagInput] = useState('');
  const [notes, setNotes] = useState<string>(
    typeof contact.customFields?.notes === 'string' ? contact.customFields.notes : ''
  );
  const [attributeDefs, setAttributeDefs] = useState<CustomAttributeDefinition[]>([]);
  const [attrValues, setAttrValues] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    if (contact.customFields && typeof contact.customFields === 'object') {
      for (const [k, v] of Object.entries(contact.customFields)) {
        if (k !== 'notes' && v !== undefined && v !== null) {
          out[k] = String(v);
        }
      }
    }
    return out;
  });

  useEffect(() => {
    if (!tenant?.id) return;
    apiClient<{ attributes?: CustomAttributeDefinition[] }>(`/api/customers/attributes?tenantId=${tenant.id}`)
      .then((res) => setAttributeDefs(Array.isArray(res?.attributes) ? res.attributes : []))
      .catch(() => setAttributeDefs([]));
  }, [tenant?.id]);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant) return;
    const cleanName = name.trim();
    const cleanPhone = phone.trim();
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
      // 1. Update core identity & notes via PUT /api/customers/:id
      const baseRes = await apiClient<CustomerMutationResponse>(
        `/api/customers/${contact._id}${qs}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            name: cleanName,
            phone: cleanPhone,
            email: email.trim(),
            customFields: {
              notes: notes.trim(),
            },
          }),
        }
      );

      let latestCustomer: Customer = baseRes?.customer
        ? { ...contact, ...baseRes.customer }
        : {
            ...contact,
            name: cleanName,
            phone: cleanPhone,
            email: email.trim() || undefined,
            customFields: {
              ...(contact.customFields || {}),
              notes: notes.trim(),
            },
          };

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

      // 3. Update opt-out / block status via PUT /api/customers/:id/block if changed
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

      // 4. Sync added & removed labels via POST/DELETE /api/customers/:id/tags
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

      // 5. Persist Custom Attributes via PATCH /api/customers/:id/attributes
      if (attributeDefs.length > 0 && Object.keys(attrValues).length > 0) {
        await apiClient(`/api/customers/${contact._id}/attributes${qs}`, {
          method: 'PATCH',
          body: JSON.stringify({ attributes: attrValues }),
        });
      }

      latestCustomer = {
        ...latestCustomer,
        tags: latestTags,
        customFields: {
          ...(latestCustomer.customFields || {}),
          ...attrValues,
          notes: notes.trim(),
        },
      };

      onSaved(latestCustomer, 'Contact updated');
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Could not save contact changes'));
    } finally {
      setIsSaving(false);
    }
  };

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

      {/* Form */}
      <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none p-4 space-y-3.5">
          {error && <div className={CALM_ALERT_BANNER}>{error}</div>}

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
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                className={`${INPUT_CLASS} tabular-nums`}
              />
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
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className={INPUT_CLASS}
              />
            </div>
          </div>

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
              onChange={(e) => setChatStatus(e.target.value as Customer['chatStatus'])}
              className={INPUT_CLASS}
            >
              <option value="open">Open</option>
              <option value="awaiting_reply">Awaiting Customer Reply</option>
              <option value="resolved">Resolved</option>
              <option value="expired">Expired</option>
            </SalonSelect>
          </div>

          {/* Subscription Opt-Out Toggle */}
          <label className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer select-none">
            <div className="min-w-0">
              <div className="font-medium text-slate-800 dark:text-zinc-200">
                Opted Out / Do Not Disturb
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                Excludes contact from broadcasts and automated nudges
              </div>
            </div>
            <input
              type="checkbox"
              checked={optOut}
              onChange={(e) => setOptOut(e.target.checked)}
              className="accent-teal-700 dark:accent-teal-500 cursor-pointer shrink-0"
            />
          </label>

          {/* Labels Editor */}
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

          {/* Custom Attributes */}
          {attributeDefs.length > 0 && (
            <div className="space-y-2 pt-1">
              <span className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                Custom Attributes
              </span>
              <div className="grid grid-cols-1 gap-2">
                {attributeDefs.map((attr) => (
                  <div key={attr.key}>
                    <label className="block text-[11px] text-slate-500 dark:text-zinc-400 mb-1">
                      {attr.label}
                    </label>
                    {attr.type === 'select' && (attr.options?.length || 0) > 0 ? (
                      <SalonSelect
                        value={attrValues[attr.key] || ''}
                        onValueChange={(val) => setAttrValues((prev) => ({ ...prev, [attr.key]: val }))}
                        className={INPUT_CLASS}
                      >
                        <option value="">Select {attr.label}...</option>
                        {attr.options!.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </SalonSelect>
                    ) : (
                      <input
                        type={attr.type === 'number' ? 'number' : 'text'}
                        value={attrValues[attr.key] || ''}
                        onChange={(e) => setAttrValues((prev) => ({ ...prev, [attr.key]: e.target.value }))}
                        placeholder={`Enter ${attr.label}`}
                        className={INPUT_CLASS}
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Notes */}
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
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onBack}
            className="h-8 px-3.5 text-xs font-semibold rounded-xl border border-slate-200/90 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/10 transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="h-8 px-3.5 text-xs font-semibold rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white shadow-2xs transition cursor-pointer disabled:opacity-50"
          >
            {isSaving ? 'Saving' : 'Save Changes'}
          </button>
        </div>
      </form>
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
  const [attributes, setAttributes] = useState<Array<CustomAttributeDefinition & { _id?: string; required?: boolean }>>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [typeInput, setTypeInput] = useState<CustomAttributeDefinition['type']>('text');
  const [optionsInput, setOptionsInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const loadAttributes = async () => {
    if (!tenant?.id) return;
    setIsLoading(true);
    try {
      const res = await apiClient<{ attributes?: Array<CustomAttributeDefinition & { _id?: string }> }>(
        `/api/customers/attributes?tenantId=${tenant.id}`
      );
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
          options: typeInput === 'select' ? optionsInput.split(',').map((s) => s.trim()).filter(Boolean) : [],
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

  const handleDelete = async (attrId: string) => {
    if (!tenant?.id) return;
    try {
      await apiClient(`/api/customers/attributes/${attrId}?tenantId=${tenant.id}`, {
        method: 'DELETE',
      });
      await loadAttributes();
      onRefresh();
      onNotice('Custom attribute deleted', 'success');
    } catch (err: unknown) {
      onNotice(getErrorMessage(err, 'Failed to delete attribute'), 'error');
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
        <form onSubmit={handleCreate} className="space-y-2.5 p-3 rounded-xl bg-white/75 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10">
          <div className="text-xs font-semibold text-slate-800 dark:text-zinc-200">Add Attribute Field</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={labelInput}
              onChange={(e) => {
                setLabelInput(e.target.value);
                if (!keyInput) setKeyInput(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'));
              }}
              placeholder="Display Label (e.g. Membership Tier)"
              className={INPUT_CLASS}
              required
            />
            <input
              type="text"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))}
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
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">{attr.label}</div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 font-mono">
                    {attr.key} · {attr.type}
                    {attr.options?.length ? ` (${attr.options.join(', ')})` : ''}
                  </div>
                </div>
                {attr._id && (
                  <button
                    type="button"
                    onClick={() => void handleDelete(attr._id!)}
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
  const [groups, setGroups] = useState<Array<{ matchKey: string; matchType: 'phone' | 'email'; contacts: Customer[] }>>([]);
  const [selectedPrimaryByKey, setSelectedPrimaryByKey] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [mergingKey, setMergingKey] = useState<string | null>(null);

  const loadDuplicates = async () => {
    if (!tenant?.id) return;
    setIsLoading(true);
    try {
      const res = await apiClient<{ groups?: Array<{ matchKey: string; matchType: 'phone' | 'email'; contacts: Customer[] }> }>(
        `/api/customers/duplicates?tenantId=${tenant.id}`
      );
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
      const res = await apiClient<{ mergedCount?: number }>(`/api/customers/merge?tenantId=${tenant.id}`, {
        method: 'POST',
        body: JSON.stringify({ primaryId, secondaryIds }),
      });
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
          <div className="text-xs text-slate-500 py-8 text-center">Scanning directory for duplicates...</div>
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
                          onChange={() => setSelectedPrimaryByKey((prev) => ({ ...prev, [gKey]: c._id }))}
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
