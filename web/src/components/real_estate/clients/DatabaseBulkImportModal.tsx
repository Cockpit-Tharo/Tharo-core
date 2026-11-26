'use client';

import React, { useMemo, useState } from 'react';
import { Upload, FileDown, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { ReModal } from '../shared/RealEstatePrimitives';
import { ReSelect } from '../shared/ReSelect';
import { exportSafeCsv, extractErrorMessage } from '../shared/realEstateUtils';
import {
  CLEAN_BTN_PRIMARY,
  CLEAN_BTN_SECONDARY,
  CLEAN_INPUT_CLASS,
  FIELD_LABEL_CLASS,
  PRESET_SEGMENTS,
  parseCsvPreview
} from './clientHelpers';

interface DatabaseBulkImportModalProps {
  open: boolean;
  onClose: () => void;
  vertical?: 'developer_os' | 'broker_os';
  defaultRecordType?: 'database' | 'lead';
  onImported: (summary: {
    importedCount: number;
    updatedCount: number;
    skippedCount: number;
    batchName: string;
    recordType: 'database' | 'lead';
  }) => void;
}

const MAPPING_FIELDS = [
  { key: 'name', label: 'Client Name' },
  { key: 'phone', label: 'Phone / WhatsApp *' },
  { key: 'email', label: 'Email' },
  { key: 'interestedProject', label: 'Interested Project' },
  { key: 'budgetMin', label: 'Budget Min' },
  { key: 'budgetMax', label: 'Budget Max' },
  { key: 'preferredCity', label: 'City / Location' },
  { key: 'segments', label: 'Segments' },
  { key: 'source', label: 'Source' },
  { key: 'country', label: 'Country (IN/AE)' },
  { key: 'notes', label: 'Notes' }
] as const;

function guessMapping(headers: string[]): Record<string, string> {
  const map: Record<string, string> = {};
  const matchHeader = (patterns: RegExp[]) =>
    headers.find((h) => patterns.some((p) => p.test(h.trim().toLowerCase().replace(/[\s_-]+/g, ' ')))) || '';

  map.name = matchHeader([/^full\s?name$/, /^client\s?name$/, /^lead\s?name$/, /^name$/]);
  map.phone = matchHeader([/^phone/, /^mobile/, /^whatsapp/, /^contact/]);
  map.email = matchHeader([/^email/, /^e mail/]);
  map.interestedProject = matchHeader([/project/, /^tower/]);
  map.budgetMin = matchHeader([/budget\s?min/, /^min\s?budget/]);
  map.budgetMax = matchHeader([/budget\s?max/, /^max\s?budget/, /^budget$/]);
  map.preferredCity = matchHeader([/^city$/, /^location/, /^preferred\s?city/]);
  map.segments = matchHeader([/^segments?$/, /^tags?$/, /^labels?$/]);
  map.source = matchHeader([/^source$/, /^channel$/]);
  map.country = matchHeader([/^country$/]);
  map.notes = matchHeader([/^notes?$/, /^remarks?/]);
  return map;
}

export const DatabaseBulkImportModal: React.FC<DatabaseBulkImportModalProps> = ({
  open,
  onClose,
  vertical = 'developer_os',
  defaultRecordType = 'database',
  onImported
}) => {
  const [csvText, setCsvText] = useState('');
  const [fileName, setFileName] = useState('');
  const [batchName, setBatchName] = useState(
    `Expo Import · ${new Date().toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}`
  );
  const [segmentsInput, setSegmentsInput] = useState('');
  const [selectedPresets, setSelectedPresets] = useState<string[]>(['Expo Database']);
  const [duplicateMode, setDuplicateMode] = useState<'skip' | 'update'>('skip');
  const [recordType, setRecordType] = useState<'database' | 'lead'>(defaultRecordType);
  const [addToContacts, setAddToContacts] = useState(true);
  const [columnMap, setColumnMap] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{
    importedCount: number;
    updatedCount: number;
    skippedCount: number;
    invalidCount: number;
    errors: string[];
  } | null>(null);

  const preview = useMemo(() => parseCsvPreview(csvText), [csvText]);

  const handleLoadCsv = (text: string, uploadedName = '') => {
    setCsvText(text);
    if (uploadedName) setFileName(uploadedName);
    setResult(null);
    setErrorMsg(null);
    const parsed = parseCsvPreview(text);
    if (parsed.headers.length > 0) {
      setColumnMap(guessMapping(parsed.headers));
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    handleLoadCsv(text, file.name);
  };

  const handleDownloadSample = () => {
    exportSafeCsv(
      'developer-clients-sample-template.csv',
      [
        'Name',
        'Phone',
        'Email',
        'Interested Project',
        'Budget Min',
        'Budget Max',
        'City',
        'Source',
        'Country',
        'Segments',
        'Notes'
      ],
      [
        [
          'Rohan Kulkarni',
          '+919820112233',
          'rohan.k@example.in',
          'Skyline Elysium Towers',
          '50000000',
          '85000000',
          'Mumbai',
          'Database Import',
          'IN',
          'High Budget; Sea View',
          'Interested in 3BHK high floor'
        ],
        [
          'Nadia Al-Hashimi',
          '+971504455667',
          'nadia.h@example.ae',
          'Crest Marina Residences',
          '3200000',
          '6000000',
          'Dubai',
          'Database Import',
          'AE',
          'NRI Buyer; Investor',
          'Looking for Q4 handover unit'
        ]
      ]
    );
  };

  const togglePreset = (seg: string) => {
    setSelectedPresets((prev) => (prev.includes(seg) ? prev.filter((s) => s !== seg) : [...prev, seg]));
  };

  const handleImport = async () => {
    if (!csvText.trim() || preview.rows.length === 0) {
      setErrorMsg('Upload a CSV file or paste CSV rows first.');
      return;
    }
    if (!columnMap.phone) {
      setErrorMsg('Map the Phone / WhatsApp column before importing.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const customSegments = segmentsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const mergedSegments = Array.from(new Set([...selectedPresets, ...customSegments]));

      const res = await apiClient('/api/real-estate/leads/bulk-import', {
        method: 'POST',
        headers: { 'x-active-vertical': vertical },
        body: JSON.stringify({
          vertical,
          rows: preview.rows,
          columnMap,
          batchName: batchName.trim() || 'Database Import',
          segments: mergedSegments,
          recordType,
          duplicateMode,
          syncToChats: recordType === 'lead' || addToContacts
        })
      });

      setResult({
        importedCount: res.importedCount || 0,
        updatedCount: res.updatedCount || 0,
        skippedCount: res.skippedCount || 0,
        invalidCount: res.invalidCount || 0,
        errors: Array.isArray(res.errors) ? res.errors : []
      });

      onImported({
        importedCount: res.importedCount || 0,
        updatedCount: res.updatedCount || 0,
        skippedCount: res.skippedCount || 0,
        batchName: res.batchName || batchName,
        recordType
      });
    } catch (err: unknown) {
      setErrorMsg(extractErrorMessage(err, 'Failed to import CSV rows.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ReModal
      open={open}
      onClose={onClose}
      title="Bulk Import Clients"
      subtitle="Upload a CSV file or paste rows into your Developer Database or directly into active Leads"
      maxWidthClass="max-w-3xl"
      footer={
        <div className="flex items-center justify-between gap-3 w-full">
          <button type="button" onClick={handleDownloadSample} className={CLEAN_BTN_SECONDARY}>
            <FileDown className="w-3.5 h-3.5" />
            <span>Sample CSV Template</span>
          </button>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className={CLEAN_BTN_SECONDARY}>
              {result ? 'Done' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={handleImport}
              disabled={isSubmitting || preview.rows.length === 0}
              className={CLEAN_BTN_PRIMARY}
            >
              {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {isSubmitting
                  ? 'Importing'
                  : `Import ${preview.rows.length > 0 ? preview.rows.length : ''} Rows`}
              </span>
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        {/* Upload & Paste Area */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="flex flex-col items-center justify-center p-4 rounded-xl border border-dashed border-slate-300 dark:border-white/[0.15] bg-slate-50/70 dark:bg-white/[0.02] hover:border-emerald-500 transition-colors cursor-pointer text-center">
            <Upload className="w-5 h-5 text-emerald-600 mb-1.5" />
            <span className="font-semibold text-slate-800 dark:text-zinc-200">
              {fileName || 'Choose CSV File'}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
              Supports .csv or .txt spreadsheets up to 2,000 rows
            </span>
            <input type="file" accept=".csv,.txt,text/csv" onChange={handleFileChange} className="hidden" />
          </label>

          <div>
            <label className={FIELD_LABEL_CLASS}>Or Paste CSV Data</label>
            <textarea
              rows={4}
              value={csvText}
              onChange={(e) => handleLoadCsv(e.target.value)}
              placeholder={'Name,Phone,Email,Project,Budget Max,Segments\nRohan Verma,+919820112233,rohan@mail.com,Skyline Elysium,75000000,High Budget'}
              className={CLEAN_INPUT_CLASS}
            />
          </div>
        </div>

        {/* Batch, Section, Duplicate Policy */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={FIELD_LABEL_CLASS}>Batch Name</label>
            <input
              type="text"
              value={batchName}
              onChange={(e) => setBatchName(e.target.value)}
              placeholder="e.g. Q4 Mumbai Expo"
              className={CLEAN_INPUT_CLASS}
            />
          </div>
          <div>
            <label className={FIELD_LABEL_CLASS}>Import Destination</label>
            <ReSelect
              ariaLabel="Import Destination"
              value={recordType}
              onChange={(val) => setRecordType(val === 'lead' ? 'lead' : 'database')}
              options={[
                { value: 'database', label: 'Universal Database (Synced with Contacts)' },
                { value: 'lead', label: 'Universal Database + Active Leads' }
              ]}
              triggerClassName={CLEAN_INPUT_CLASS}
            />
          </div>
          <div>
            <label className={FIELD_LABEL_CLASS}>Duplicate Phone Numbers</label>
            <ReSelect
              ariaLabel="Duplicate Phone Numbers"
              value={duplicateMode}
              onChange={(val) => setDuplicateMode(val === 'update' ? 'update' : 'skip')}
              options={[
                { value: 'skip', label: 'Skip Existing Contacts' },
                { value: 'update', label: 'Merge & Update Existing' }
              ]}
              triggerClassName={CLEAN_INPUT_CLASS}
            />
          </div>
        </div>

        {recordType === 'database' && (
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={addToContacts}
              onChange={(e) => setAddToContacts(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>Also add imported rows to Contacts (uncheck to keep Database-only until added)</span>
          </label>
        )}

        {/* Segments */}
        <div>
          <label className={FIELD_LABEL_CLASS}>Assign Segments to Imported Batch</label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {PRESET_SEGMENTS.slice(0, 6).map((seg) => {
              const active = selectedPresets.includes(seg);
              return (
                <button
                  key={seg}
                  type="button"
                  onClick={() => togglePreset(seg)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 dark:bg-[#18181d] dark:border-white/[0.1] dark:text-zinc-300'
                  }`}
                >
                  {seg}
                </button>
              );
            })}
          </div>
          <input
            type="text"
            value={segmentsInput}
            onChange={(e) => setSegmentsInput(e.target.value)}
            placeholder="Optional custom segments separated by commas (e.g. Worli Launch, 3BHK)"
            className={CLEAN_INPUT_CLASS}
          />
        </div>

        {/* Column Mapping & Preview */}
        {preview.headers.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-slate-200/80 dark:border-white/[0.08]">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900 dark:text-zinc-100">
                Column Mapping ({preview.rows.length} rows detected)
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {MAPPING_FIELDS.map((field) => (
                <div key={field.key}>
                  <label className="block text-[11px] text-slate-500 dark:text-zinc-400 mb-1">
                    {field.label}
                  </label>
                  <ReSelect
                    ariaLabel={`Map column ${field.label}`}
                    value={columnMap[field.key] || ''}
                    onChange={(val) =>
                      setColumnMap((prev) => ({ ...prev, [field.key]: val }))
                    }
                    placeholder="Ignore"
                    options={[
                      { value: '', label: 'Ignore' },
                      ...preview.headers.map((h) => ({ value: h, label: h }))
                    ]}
                    triggerClassName={CLEAN_INPUT_CLASS}
                  />
                </div>
              ))}
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 dark:bg-white/[0.03] text-slate-600 dark:text-zinc-400">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Name</th>
                    <th className="px-3 py-2 font-semibold">Phone</th>
                    <th className="px-3 py-2 font-semibold">Project</th>
                    <th className="px-3 py-2 font-semibold">Segments</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  {preview.rows.slice(0, 4).map((row, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-1.5 text-slate-800 dark:text-zinc-200">
                        {columnMap.name ? row[columnMap.name] || 'Missing' : 'Unmapped'}
                      </td>
                      <td className="px-3 py-1.5 text-slate-700 dark:text-zinc-300 tabular-nums">
                        {columnMap.phone ? row[columnMap.phone] || 'Missing' : 'Unmapped'}
                      </td>
                      <td className="px-3 py-1.5 text-slate-600 dark:text-zinc-400">
                        {columnMap.interestedProject ? row[columnMap.interestedProject] : ''}
                      </td>
                      <td className="px-3 py-1.5 text-slate-600 dark:text-zinc-400">
                        {columnMap.segments ? row[columnMap.segments] : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50/70 dark:bg-rose-950/30 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {result && (
          <div className="p-3 rounded-lg border border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200 space-y-1">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Import Complete: {result.importedCount} added, {result.updatedCount} updated, {result.skippedCount} skipped, {result.invalidCount} invalid
              </span>
            </div>
            {result.errors.length > 0 && (
              <div className="text-[11px] text-amber-700 dark:text-amber-300 pl-6">
                {result.errors.slice(0, 3).join(' · ')}
              </div>
            )}
          </div>
        )}
      </div>
    </ReModal>
  );
};
