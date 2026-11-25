'use client';

import React, { useState } from 'react';
import { Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import { X, Upload, Check, Trash2, Edit2, UserPlus, ShieldCheck } from 'lucide-react';
import { RoleGuard } from '../auth/RoleGuard';

export interface TenantTagSummary {
  name: string;
  count?: number;
}

interface AddContactModalProps {
  isOpen: boolean;
  tenant: Tenant | null;
  availableTags: TenantTagSummary[];
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const AddContactModal: React.FC<AddContactModalProps> = ({
  isOpen,
  tenant,
  availableTags,
  onClose,
  onSuccess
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

  if (!isOpen) return null;

  const handleCheckWhatsApp = async () => {
    if (!phone.trim()) return;
    setIsChecking(true);
    setVerifyResult(null);
    setError(null);
    try {
      const res = await apiClient('/api/customers/verify-number', {
        method: 'POST',
        body: JSON.stringify({ tenantId: tenant?.id, phone: phone.trim() })
      });
      setVerifyResult(res.isOnWhatsApp ? 'Verified on WhatsApp' : 'Not registered on WhatsApp');
    } catch (err: any) {
      setError(err.message || 'Verification failed');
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
          verifyWhatsApp
        })
      });
      setName('');
      setPhone('');
      setEmail('');
      setLabelsInput('');
      setVerifyResult(null);
      onSuccess(res.message || 'Contact saved');
      onClose();
    } catch (err: any) {
      setError(err.message || 'Could not add contact');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/[0.08] dark:bg-black/[0.2] p-4"
    >
      <div className="bg-white/95 dark:bg-[#1a1a1e]/95 backdrop-blur-2xl w-full max-w-md rounded-[24px] border border-slate-200/80 dark:border-white/15 shadow-[0_24px_64px_rgba(0,0,0,0.22)] overflow-hidden">
        <div className="px-6 py-4 flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 bg-white/60 dark:bg-white/[0.04]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-[9px] bg-[#008069]/12 dark:bg-emerald-500/15 flex items-center justify-center text-[#008069] dark:text-emerald-400">
              <UserPlus className="w-4 h-4" />
            </div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Add WhatsApp Contact</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-full text-slate-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-200">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Full Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Ananya Sharma"
              required
              className="w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:border-[#008069]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              WhatsApp Phone Number
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+919876543210"
                required
                className="flex-1 px-3.5 py-2 text-xs rounded-xl bg-slate-50/90 dark:bg-white/5 border border-slate-200/80 dark:border-white/15 text-slate-900 dark:text-white tabular-nums outline-none focus:border-[#008069]"
              />
              <button
                type="button"
                onClick={handleCheckWhatsApp}
                disabled={isChecking || !phone.trim()}
                className="px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer disabled:opacity-50"
              >
                {isChecking ? 'Checking' : 'Verify'}
              </button>
            </div>
            {verifyResult && (
              <p className="mt-1.5 text-xs text-[#008069] dark:text-emerald-400">{verifyResult}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Email (Optional)
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:border-[#008069]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Labels (comma separated)
            </label>
            <input
              type="text"
              value={labelsInput}
              onChange={(e) => setLabelsInput(e.target.value)}
              placeholder="vip, recall-due"
              className="w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:border-[#008069]"
            />
            {availableTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {availableTags.slice(0, 6).map((t) => (
                  <button
                    key={t.name}
                    type="button"
                    onClick={() => {
                      const current = labelsInput.split(',').map((s) => s.trim()).filter(Boolean);
                      if (!current.includes(t.name)) {
                        setLabelsInput([...current, t.name].join(', '));
                      }
                    }}
                    className="px-2 py-1 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#008069] cursor-pointer"
                  >
                    + {t.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={verifyWhatsApp}
              onChange={(e) => setVerifyWhatsApp(e.target.checked)}
              className="accent-[#008069]"
            />
            <span>Verify number exists on WhatsApp before saving</span>
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#008069] hover:bg-[#006a56] text-white transition cursor-pointer disabled:opacity-50"
            >
              {isSaving ? 'Saving' : 'Save Contact'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface ImportCsvModalProps {
  isOpen: boolean;
  tenant: Tenant | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const ImportCsvModal: React.FC<ImportCsvModalProps> = ({
  isOpen,
  tenant,
  onClose,
  onSuccess
}) => {
  const [csvText, setCsvText] = useState('name,phone,email,tags\n');
  const [batchLabel, setBatchLabel] = useState('');
  const [verifyWhatsApp, setVerifyWhatsApp] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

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
          defaultTags: batchLabel
        })
      });

      const summary = res.message || `Imported ${res.createdCount} new, ${res.updatedCount} updated`;
      setResult(summary);
      onSuccess(summary);
    } catch (err: any) {
      setError(err.message || 'Import failed');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/[0.08] dark:bg-black/[0.2] p-4"
    >
      <div className="bg-white/95 dark:bg-[#1a1a1e]/95 backdrop-blur-2xl w-full max-w-lg rounded-[24px] border border-slate-200/80 dark:border-white/15 shadow-[0_24px_64px_rgba(0,0,0,0.22)] overflow-hidden">
        <div className="px-6 py-4 flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 bg-white/60 dark:bg-white/[0.04]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-[9px] bg-[#008069]/12 dark:bg-emerald-500/15 flex items-center justify-center text-[#008069] dark:text-emerald-400">
              <Upload className="w-4 h-4" />
            </div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Import WhatsApp Contacts</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-full text-slate-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleImport} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-200">
              {error}
            </div>
          )}
          {result && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200">
              {result}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Upload CSV File
            </label>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileUpload}
              className="block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-slate-200 dark:file:border-slate-700 file:bg-slate-50 dark:file:bg-slate-800 file:text-xs file:font-medium file:cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              CSV Data (columns: name, phone, email, tags)
            </label>
            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full p-3 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:border-[#008069]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Auto-Apply Batch Label to All Imported Contacts
            </label>
            <input
              type="text"
              value={batchLabel}
              onChange={(e) => setBatchLabel(e.target.value)}
              placeholder="e.g. festive-list-2026"
              className="w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:border-[#008069]"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={verifyWhatsApp}
              onChange={(e) => setVerifyWhatsApp(e.target.checked)}
              className="accent-[#008069]"
            />
            <span>Verify each phone number on WhatsApp (slower for large lists)</span>
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={isImporting}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#008069] hover:bg-[#006a56] text-white transition cursor-pointer disabled:opacity-50"
            >
              {isImporting ? 'Importing' : 'Import Contacts'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface ManageLabelsModalProps {
  isOpen: boolean;
  tenant: Tenant | null;
  tags: TenantTagSummary[];
  onClose: () => void;
  onRefresh: () => void;
  onNotice: (message: string) => void;
}

export const ManageLabelsModal: React.FC<ManageLabelsModalProps> = ({
  isOpen,
  tenant,
  tags,
  onClose,
  onRefresh,
  onNotice
}) => {
  const [editingTag, setEditingTag] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  if (!isOpen) return null;

  const handleRename = async (oldTag: string) => {
    if (!tenant || !renameValue.trim()) return;
    setIsBusy(true);
    try {
      const res = await apiClient(`/api/customers/tags/${encodeURIComponent(oldTag)}?tenantId=${tenant.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ newName: renameValue.trim(), tenantId: tenant.id })
      });
      setEditingTag(null);
      setRenameValue('');
      onNotice(res.message || 'Label renamed');
      onRefresh();
    } catch (err: any) {
      onNotice(err.message || 'Failed to rename label');
    } finally {
      setIsBusy(false);
    }
  };

  const handleDelete = async (tagName: string) => {
    if (!tenant) return;
    setIsBusy(true);
    try {
      const res = await apiClient(`/api/customers/tags/${encodeURIComponent(tagName)}?tenantId=${tenant.id}`, {
        method: 'DELETE'
      });
      onNotice(res.message || 'Label deleted');
      onRefresh();
    } catch (err: any) {
      onNotice(err.message || 'Failed to remove label');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/[0.08] dark:bg-black/[0.2] p-4"
    >
      <div className="bg-white/95 dark:bg-[#1a1a1e]/95 backdrop-blur-2xl w-full max-w-md rounded-[24px] border border-slate-200/80 dark:border-white/15 shadow-[0_24px_64px_rgba(0,0,0,0.22)] overflow-hidden">
        <div className="px-6 py-4 flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 bg-white/60 dark:bg-white/[0.04]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-[9px] bg-[#008069]/12 dark:bg-emerald-500/15 flex items-center justify-center text-[#008069] dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Manage Contact Labels</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-full text-slate-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 max-h-[60vh] overflow-y-auto space-y-2">
          {tags.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-6">
              No labels created yet. Select contacts to apply labels in bulk.
            </p>
          ) : (
            tags.map((t) => (
              <div
                key={t.name}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60"
              >
                {editingTag === t.name ? (
                  <div className="flex-1 flex items-center gap-2">
                    <input
                      type="text"
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      className="flex-1 px-2.5 py-1 text-xs rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white outline-none"
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRename(t.name)}
                      className="p-1.5 rounded-lg bg-[#008069] text-white cursor-pointer"
                      title="Save"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTag(null)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{t.name}</div>
                      <div className="text-[11px] text-slate-500">{t.count ?? 0} contact(s)</div>
                    </div>
                    <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTag(t.name);
                            setRenameValue(t.name);
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          title="Rename label"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(t.name)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          title="Delete label from all contacts"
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
      </div>
    </div>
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
