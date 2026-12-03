'use client';

import React, { useState } from 'react';
import { Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import { TahoeAnchoredPopover } from '@/components/shared/TahoeAnchoredPopover';
import { X, Upload, Check, Trash2, Edit2 } from 'lucide-react';
import { RoleGuard } from '../auth/RoleGuard';

export interface TenantTagSummary {
  name: string;
  count?: number;
}

const SLATE_INPUT_CLASS =
  'w-full px-3 py-2 text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 outline-none focus:border-[#008069] dark:focus:border-emerald-400/50 transition-colors';

interface AddContactPanelProps {
  tenant: Tenant | null;
  availableTags: TenantTagSummary[];
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const AddContactPanel: React.FC<AddContactPanelProps> = ({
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
  const [verifyResult, setVerifyResult] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCheckWhatsApp = async () => {
    if (!phone.trim()) return;
    setIsChecking(true);
    setVerifyResult(null);
    setError(null);
    try {
      const res = await apiClient('/api/customers/verify-number', {
        method: 'POST',
        body: JSON.stringify({ tenantId: tenant?.id, phone: phone.trim() }),
      });
      setVerifyResult(res.isOnWhatsApp ? 'Verified on WhatsApp' : 'Not registered on WhatsApp');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setIsChecking(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant) return;
    setIsSaving(true);
    setError(null);

    try {
      const res = await apiClient('/api/customers', {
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
      setVerifyResult(null);
      onSuccess(res.message || 'Contact saved');
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not add contact');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 select-none">
      <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h2 className="text-[13.5px] font-semibold text-slate-900 dark:text-white leading-tight truncate">
            Add Contact
          </h2>
          <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
            Save a WhatsApp contact and apply labels
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-400 hover:bg-white/70 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <form
        id="contacts-add-form"
        onSubmit={handleSubmit}
        className="flex-1 min-h-0 overflow-y-auto px-4 pb-3 space-y-3"
      >
        {error && (
          <div className="px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200">
            {error}
          </div>
        )}

        <div>
          <label className="block text-[11.5px] font-medium text-slate-700 dark:text-zinc-300 mb-1">
            Full Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Ananya Sharma"
            required
            className={SLATE_INPUT_CLASS}
          />
        </div>

        <div>
          <label className="block text-[11.5px] font-medium text-slate-700 dark:text-zinc-300 mb-1">
            WhatsApp Phone Number
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+919876543210"
              required
              className={`${SLATE_INPUT_CLASS} flex-1 tabular-nums`}
            />
            <button
              type="button"
              onClick={handleCheckWhatsApp}
              disabled={isChecking || !phone.trim()}
              className="h-9 px-3 text-xs font-medium rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/12 text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-50 shrink-0"
            >
              {isChecking ? 'Checking' : 'Verify'}
            </button>
          </div>
          {verifyResult && (
            <p className="mt-1.5 text-xs text-[#008069] dark:text-emerald-400">{verifyResult}</p>
          )}
        </div>

        <div>
          <label className="block text-[11.5px] font-medium text-slate-700 dark:text-zinc-300 mb-1">
            Email (Optional)
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            className={SLATE_INPUT_CLASS}
          />
        </div>

        <div>
          <label className="block text-[11.5px] font-medium text-slate-700 dark:text-zinc-300 mb-1">
            Labels (comma separated)
          </label>
          <input
            type="text"
            value={labelsInput}
            onChange={(e) => setLabelsInput(e.target.value)}
            placeholder="vip, recall-due"
            className={SLATE_INPUT_CLASS}
          />
          {availableTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {availableTags.slice(0, 6).map((t) => (
                <button
                  key={t.name}
                  type="button"
                  onClick={() => {
                    const current = labelsInput
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean);
                    if (!current.includes(t.name)) {
                      setLabelsInput([...current, t.name].join(', '));
                    }
                  }}
                  className="px-2 py-1 text-[11px] rounded-lg bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/12 text-slate-600 dark:text-zinc-300 hover:border-[#008069] dark:hover:border-emerald-400/50 cursor-pointer transition-colors"
                >
                  + {t.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <label className="flex items-center gap-2 p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/75 dark:border-white/10 text-xs text-slate-700 dark:text-zinc-200 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={verifyWhatsApp}
            onChange={(e) => setVerifyWhatsApp(e.target.checked)}
            className="accent-[#008069] dark:accent-[#00a884]"
          />
          <span>Verify WhatsApp status before saving</span>
        </label>
      </form>

      <div className="px-4 py-3 bg-transparent flex items-center justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="h-8 px-3 text-xs font-medium rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/12 text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/10 transition-colors cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          form="contacts-add-form"
          disabled={isSaving}
          className="h-8 px-3.5 text-xs font-semibold rounded-xl bg-[#008069] hover:bg-[#006a56] text-white shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
        >
          {isSaving ? 'Saving' : 'Save Contact'}
        </button>
      </div>
    </div>
  );
};

interface ImportCsvPanelProps {
  tenant: Tenant | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const ImportCsvPanel: React.FC<ImportCsvPanelProps> = ({
  tenant,
  onClose,
  onSuccess,
}) => {
  const [csvText, setCsvText] = useState('name,phone,email,tags\n');
  const [batchLabel, setBatchLabel] = useState('');
  const [verifyWhatsApp, setVerifyWhatsApp] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !csvText.trim()) return;
    setIsImporting(true);
    setError(null);
    setResult(null);

    try {
      const rows = parseCsvRows(csvText);
      if (rows.length === 0) {
        setError('No contact rows detected. Ensure header includes phone and name.');
        setIsImporting(false);
        return;
      }

      const qs = new URLSearchParams();
      if (verifyWhatsApp) qs.set('verifyWhatsApp', 'true');
      const url = qs.toString() ? `/api/customers/import?${qs.toString()}` : '/api/customers/import';

      const res = await apiClient(url, {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant.id,
          customers: rows,
          defaultTags: batchLabel,
        }),
      });

      const summary = res.message || `Imported ${res.createdCount} new, ${res.updatedCount} updated`;
      setResult(summary);
      onSuccess(summary);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 select-none">
      <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h2 className="text-[13.5px] font-semibold text-slate-900 dark:text-white leading-tight truncate">
            Import Contacts (CSV)
          </h2>
          <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
            Upload a file or paste rows with headers
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-400 hover:bg-white/70 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <form
        id="contacts-import-form"
        onSubmit={handleImport}
        className="flex-1 min-h-0 overflow-y-auto px-4 pb-3 space-y-3"
      >
        {error && (
          <div className="px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200">
            {error}
          </div>
        )}
        {result && (
          <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-300">
            {result}
          </div>
        )}

        <div>
          <label className="block text-[11.5px] font-medium text-slate-700 dark:text-zinc-300 mb-1">
            Upload CSV File
          </label>
          <label className="flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-dashed border-slate-300 dark:border-white/15 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/[0.08] transition-colors cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
            <span>Choose CSV file</span>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileUpload}
              className="sr-only"
            />
          </label>
        </div>

        <div>
          <label className="block text-[11.5px] font-medium text-slate-700 dark:text-zinc-300 mb-1">
            CSV Data (name, phone, email, tags)
          </label>
          <textarea
            rows={5}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className={`${SLATE_INPUT_CLASS} font-mono text-[11px]`}
          />
        </div>

        <div>
          <label className="block text-[11.5px] font-medium text-slate-700 dark:text-zinc-300 mb-1">
            Auto-Apply Batch Label
          </label>
          <input
            type="text"
            value={batchLabel}
            onChange={(e) => setBatchLabel(e.target.value)}
            placeholder="e.g. festive-list-2026"
            className={SLATE_INPUT_CLASS}
          />
        </div>

        <label className="flex items-center gap-2 p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/75 dark:border-white/10 text-xs text-slate-700 dark:text-zinc-200 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={verifyWhatsApp}
            onChange={(e) => setVerifyWhatsApp(e.target.checked)}
            className="accent-[#008069] dark:accent-[#00a884]"
          />
          <span>Verify each phone number on WhatsApp</span>
        </label>
      </form>

      <div className="px-4 py-3 bg-transparent flex items-center justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="h-8 px-3 text-xs font-medium rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/12 text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/10 transition-colors cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          form="contacts-import-form"
          disabled={isImporting}
          className="h-8 px-3.5 text-xs font-semibold rounded-xl bg-[#008069] hover:bg-[#006a56] text-white shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
        >
          {isImporting ? 'Importing' : 'Import Contacts'}
        </button>
      </div>
    </div>
  );
};

interface ManageLabelsPopoverProps {
  open: boolean;
  anchorEl: HTMLElement | null;
  tenant: Tenant | null;
  tags: TenantTagSummary[];
  onClose: () => void;
  onRefresh: () => void;
  onNotice: (message: string) => void;
}

export const ManageLabelsPopover: React.FC<ManageLabelsPopoverProps> = ({
  open,
  anchorEl,
  tenant,
  tags,
  onClose,
  onRefresh,
  onNotice,
}) => {
  const [editingTag, setEditingTag] = useState<string | null>(null);
  const [confirmDeleteTag, setConfirmDeleteTag] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const handleRename = async (oldTag: string) => {
    if (!tenant || !renameValue.trim()) return;
    setIsBusy(true);
    try {
      const res = await apiClient(`/api/customers/tags/${encodeURIComponent(oldTag)}?tenantId=${tenant.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ newName: renameValue.trim(), tenantId: tenant.id }),
      });
      setEditingTag(null);
      setRenameValue('');
      onNotice(res.message || 'Label renamed');
      onRefresh();
    } catch (err: unknown) {
      onNotice(err instanceof Error ? err.message : 'Failed to rename label');
    } finally {
      setIsBusy(false);
    }
  };

  const handleDelete = async (tagName: string) => {
    if (!tenant) return;
    setIsBusy(true);
    try {
      const res = await apiClient(`/api/customers/tags/${encodeURIComponent(tagName)}?tenantId=${tenant.id}`, {
        method: 'DELETE',
      });
      setConfirmDeleteTag(null);
      onNotice(res.message || 'Label removed');
      onRefresh();
    } catch (err: unknown) {
      onNotice(err instanceof Error ? err.message : 'Failed to remove label');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <TahoeAnchoredPopover
      open={open}
      onClose={() => {
        setEditingTag(null);
        setConfirmDeleteTag(null);
        onClose();
      }}
      anchorEl={anchorEl}
      preferredPlacement="bottom-end"
      width={320}
      maxHeight={420}
      mobileMode="sheet"
      showArrow={true}
      ariaLabel="Manage Contact Labels"
      className="select-none"
    >
      <div className="px-3.5 pt-3 pb-2 flex items-center justify-between gap-2 shrink-0">
        <div>
          <h2 className="text-[13px] font-semibold text-slate-900 dark:text-white leading-tight">
            Manage Labels
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
            Rename or remove tags across contacts
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="px-3 pb-3 max-h-[300px] overflow-y-auto space-y-1.5">
        {tags.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-zinc-400 text-center py-6">
            No labels yet. Select contacts to apply tags in bulk.
          </p>
        ) : (
          tags.map((t) => (
            <div
              key={t.name}
              className="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl bg-slate-900/[0.035] dark:bg-white/[0.05] border border-slate-200/60 dark:border-white/10"
            >
              {editingTag === t.name ? (
                <div className="flex-1 flex items-center gap-1.5">
                  <input
                    type="text"
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    className="flex-1 px-2.5 py-1 text-xs rounded-lg bg-white dark:bg-white/[0.08] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white outline-none focus:border-[#008069]"
                  />
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleRename(t.name)}
                    className="w-7 h-7 rounded-lg bg-[#008069] hover:bg-[#006a56] text-white inline-flex items-center justify-center cursor-pointer"
                    title="Save"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingTag(null)}
                    className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
                    title="Cancel"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : confirmDeleteTag === t.name ? (
                <div className="flex-1 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-rose-600 dark:text-rose-400 truncate">
                    Remove “{t.name}”?
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDelete(t.name)}
                      className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Remove
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteTag(null)}
                      className="px-2 py-1 rounded-lg bg-white/80 dark:bg-white/[0.08] text-slate-600 dark:text-zinc-300 text-[11px] font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {t.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                      {t.count ?? 0} contact(s)
                    </div>
                  </div>
                  <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteTag(null);
                          setEditingTag(t.name);
                          setRenameValue(t.name);
                        }}
                        className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                        title="Rename label"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setEditingTag(null);
                          setConfirmDeleteTag(t.name);
                        }}
                        className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                        title="Remove label"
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
    </TahoeAnchoredPopover>
  );
};

function parseCsvRows(raw: string): Array<Record<string, string>> {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const splitLine = (line: string) =>
    line.split(',').map((cell) => cell.trim().replace(/^"(.*)"$/, '$1'));

  const headers = splitLine(lines[0]).map((h) => h.toLowerCase());
  const rows: Array<Record<string, string>> = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitLine(lines[i]);
    const record: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (cols[idx] !== undefined) record[h] = cols[idx];
    });
    if (record.phone || record.mobile) {
      rows.push(record);
    }
  }
  return rows;
}
