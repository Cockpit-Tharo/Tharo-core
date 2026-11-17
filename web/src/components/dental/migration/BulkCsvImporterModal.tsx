'use client';

import React, { useState } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { X, Upload, Download, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiClient } from '@/lib/api';

const SHEET_SPRING = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.85 };

export type BulkImportEntity = 'patients' | 'services' | 'inventory';

interface BulkCsvImporterModalProps {
  isOpen: boolean;
  onClose: () => void;
  entityType: BulkImportEntity;
  branchId: string;
  onImported: () => void;
}

const TEMPLATES: Record<BulkImportEntity, { filename: string; headers: string[]; sample: string[][] }> = {
  patients: {
    filename: 'tharo_patients_import_template.csv',
    headers: ['name', 'phone', 'age', 'gender', 'medicalAlerts'],
    sample: [
      ['Ananya Krishnan', '+919876543210', '29', 'female', 'Penicillin Allergy'],
      ['Rohan Nair', '+919847123456', '42', 'male', 'Diabetic']
    ]
  },
  services: {
    filename: 'tharo_services_import_template.csv',
    headers: ['name', 'category', 'code', 'durationMinutes', 'price', 'costPrice', 'commissionRate'],
    sample: [
      ['Laser Teeth Whitening', 'Cosmetic & Esthetics', 'CDT-9972', '45', '8500', '1500', '20'],
      ['Single Sitting RCT (Premolar)', 'Endodontics', 'CDT-3320', '60', '4200', '600', '25']
    ]
  },
  inventory: {
    filename: 'tharo_inventory_import_template.csv',
    headers: ['name', 'category', 'sku', 'currentStock', 'minAlertThreshold', 'unit', 'costPerUnit', 'supplierName', 'batchNumber'],
    sample: [
      ['GC Fuji IX Glass Ionomer', 'restorative', 'GC-F9-A2', '10', '3', 'kits', '2400', 'GC India', 'GC-2026-44'],
      ['Septocaine Articaine 4%', 'anesthetic', 'SEP-ART-50', '5', '4', 'boxes', '1850', 'Septodont', 'SEP-109']
    ]
  }
};

function parseCsvText(rawText: string): Array<Record<string, string>> {
  const lines = rawText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const splitRow = (row: string) => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitRow(lines[0]);
  const results: Array<Record<string, string>> = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitRow(lines[i]);
    if (cols.every(c => !c)) continue;
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? '';
    });
    results.push(obj);
  }
  return results;
}

export const BulkCsvImporterModal: React.FC<BulkCsvImporterModalProps> = ({
  isOpen,
  onClose,
  entityType,
  branchId,
  onImported
}) => {
  const [csvText, setCsvText] = useState('');
  const [parsedRows, setParsedRows] = useState<Array<Record<string, string>>>([]);
  const [submitting, setSubmitting] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const template = TEMPLATES[entityType];
  const entityLabel =
    entityType === 'patients' ? 'Patients' : entityType === 'services' ? 'Services & Price List' : 'Inventory Items';

  const handleDownloadTemplate = () => {
    const content = [template.headers.join(','), ...template.sample.map(r => r.join(','))].join('\n');
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = template.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const text = String(ev.target?.result || '');
      setCsvText(text);
      setParsedRows(parseCsvText(text));
      setResultMsg(null);
      setErrorMsg(null);
    };
    reader.readAsText(file);
  };

  const handleTextChange = (text: string) => {
    setCsvText(text);
    setParsedRows(parseCsvText(text));
    setResultMsg(null);
    setErrorMsg(null);
  };

  const handleImport = async () => {
    if (parsedRows.length === 0) {
      setErrorMsg('Upload a CSV file or paste valid CSV rows with headers first.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await apiClient<{ imported: number; skipped: number }>(`/api/dental/import/${entityType}`, {
        method: 'POST',
        body: JSON.stringify({
          branchId: branchId === 'all' ? 'branch_calicut' : branchId,
          rows: parsedRows
        })
      });
      setResultMsg(`Imported ${res.imported} ${entityLabel.toLowerCase()} (${res.skipped} skipped).`);
      onImported();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Bulk import failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md bg-slate-900/15 dark:bg-black/35"
            onClick={onClose}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 12 }}
              transition={SHEET_SPRING}
              onClick={e => e.stopPropagation()}
              className="w-full max-w-xl rounded-2xl bg-white/95 dark:bg-[#1C1C22]/95 border border-slate-200/80 dark:border-white/10 shadow-2xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Bulk CSV Import: {entityLabel}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Migrate existing clinic records from Practo, Dentrix, or spreadsheets
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 text-xs">
                <span className="text-slate-600 dark:text-slate-300">
                  Columns: {template.headers.join(', ')}
                </span>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] font-semibold text-teal-600 dark:text-teal-400 flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Template</span>
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Upload CSV File
                </label>
                <label className="flex items-center justify-center gap-2 p-4 rounded-xl border border-dashed border-slate-300 dark:border-white/20 bg-slate-50/50 dark:bg-[#121216] hover:border-teal-500 cursor-pointer text-xs font-medium text-slate-600 dark:text-slate-300">
                  <Upload className="w-4 h-4 text-teal-600" />
                  <span>Select .csv file from computer</span>
                  <input type="file" accept=".csv,text/csv" onChange={handleFileChange} className="hidden" />
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Or Paste CSV Content ({parsedRows.length} rows detected)
                </label>
                <textarea
                  rows={5}
                  value={csvText}
                  onChange={e => handleTextChange(e.target.value)}
                  placeholder={`${template.headers.join(',')}\n${template.sample[0].join(',')}`}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121216] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {resultMsg && (
                <div className="p-3 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-500/30 text-xs text-teal-700 dark:text-teal-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{resultMsg}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={submitting || parsedRows.length === 0}
                  onClick={handleImport}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Importing...' : `Import ${parsedRows.length} Records`}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
