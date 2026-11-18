'use client';

import React, { useState, useEffect, useRef } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { X, Upload, Download, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  SHEET_SPRING,
  downloadCsvFile,
  useEscapeKey
} from '../shared/DentalMotionAndUI';

export type BulkImportEntity =
  | 'patients'
  | 'services'
  | 'inventory'
  | 'expenses'
  | 'staff'
  | 'vendors';

interface BulkCsvImporterModalProps {
  isOpen: boolean;
  onClose: () => void;
  entityType: BulkImportEntity;
  branchId: string;
  onImported: () => void;
}

interface EntityTemplateConfig {
  label: string;
  filename: string;
  headers: string[];
  columnLabels: Record<string, string>;
  sample: string[][];
}

const TEMPLATES: Record<BulkImportEntity, EntityTemplateConfig> = {
  patients: {
    label: 'Patients',
    filename: 'tharo_patients_import_template.csv',
    headers: ['name', 'phone', 'age', 'gender', 'medicalAlerts'],
    columnLabels: {
      name: 'Patient Name',
      phone: 'Mobile Number',
      age: 'Age',
      gender: 'Gender',
      medicalAlerts: 'Medical Alerts'
    },
    sample: [
      ['Ananya Krishnan', '+919876543210', '29', 'female', 'Penicillin Allergy'],
      ['Rohan Nair', '+919847123456', '42', 'male', 'Diabetic']
    ]
  },
  services: {
    label: 'Services & Price List',
    filename: 'tharo_services_import_template.csv',
    headers: [
      'name',
      'category',
      'code',
      'durationMinutes',
      'price',
      'costPrice',
      'commissionRate'
    ],
    columnLabels: {
      name: 'Procedure Name',
      category: 'Category',
      code: 'Code',
      durationMinutes: 'Duration (min)',
      price: 'Fee (INR)',
      costPrice: 'Cost Price (INR)',
      commissionRate: 'Commission %'
    },
    sample: [
      ['Laser Teeth Whitening', 'Cosmetic Dentistry', 'CDT-9972', '45', '8500', '1500', '20'],
      ['Single Sitting RCT (Premolar)', 'Endodontics', 'CDT-3320', '60', '4200', '600', '25']
    ]
  },
  inventory: {
    label: 'Inventory Items',
    filename: 'tharo_inventory_import_template.csv',
    headers: [
      'name',
      'category',
      'sku',
      'currentStock',
      'minAlertThreshold',
      'unit',
      'costPerUnit',
      'supplierName',
      'batchNumber',
      'expiryDate',
      'location'
    ],
    columnLabels: {
      name: 'Item Name',
      category: 'Category',
      sku: 'SKU',
      currentStock: 'Stock Qty',
      minAlertThreshold: 'Alert Threshold',
      unit: 'Unit',
      costPerUnit: 'Cost / Unit (INR)',
      supplierName: 'Supplier',
      batchNumber: 'Batch Number',
      expiryDate: 'Expiry Date',
      location: 'Storage Location'
    },
    sample: [
      [
        'GC Fuji IX Glass Ionomer',
        'restorative',
        'GC-F9-A2',
        '10',
        '3',
        'kits',
        '2400',
        'GC India',
        'GC-2026-44',
        '2027-08-31',
        'Restorative Cabinet A'
      ],
      [
        'Septocaine Articaine 4%',
        'anesthetic',
        'SEP-ART-50',
        '5',
        '4',
        'boxes',
        '1850',
        'Septodont',
        'SEP-109',
        '2027-05-15',
        'Operatory 1 Fridge'
      ]
    ]
  },
  expenses: {
    label: 'Clinic Expenses',
    filename: 'tharo_expenses_import_template.csv',
    headers: [
      'title',
      'category',
      'amount',
      'vendorName',
      'date',
      'paymentMode',
      'invoiceRef',
      'notes'
    ],
    columnLabels: {
      title: 'Expense Title',
      category: 'Category',
      amount: 'Amount (INR)',
      vendorName: 'Vendor Name',
      date: 'Date',
      paymentMode: 'Payment Mode',
      invoiceRef: 'Invoice Ref',
      notes: 'Notes'
    },
    sample: [
      [
        'DentCare Crown Lab Settlement',
        'lab_bills',
        '14500',
        'DentCare Lab',
        '2026-11-10',
        'bank_transfer',
        'DC-INV-8841',
        'Monthly zirconia prosthetics batch'
      ],
      [
        '3M Composite & Etchant Restock',
        'materials_stock',
        '6800',
        '3M Dental Supplies',
        '2026-11-12',
        'upi',
        '3M-5520',
        'Restorative operatory stock'
      ]
    ]
  },
  staff: {
    label: 'Staff & Roster',
    filename: 'tharo_staff_import_template.csv',
    headers: [
      'name',
      'email',
      'mobile',
      'roleName',
      'designation',
      'employeeId',
      'branchId'
    ],
    columnLabels: {
      name: 'Full Name',
      email: 'Email Address',
      mobile: 'Mobile Number',
      roleName: 'Role',
      designation: 'Designation',
      employeeId: 'Employee ID',
      branchId: 'Branch ID'
    },
    sample: [
      [
        'Dr. Meera Nair',
        'meera.nair@clinic.in',
        '+919876501122',
        'Dentist / Doctor',
        'Endodontist',
        'EMP-DOC-08',
        'branch_calicut'
      ],
      [
        'Sneha Menon',
        'sneha.m@clinic.in',
        '+919847002211',
        'Receptionist',
        'Front Desk Coordinator',
        'EMP-REC-04',
        'branch_calicut'
      ]
    ]
  },
  vendors: {
    label: 'Lab & Material Vendors',
    filename: 'tharo_vendors_import_template.csv',
    headers: [
      'name',
      'category',
      'contactPerson',
      'phone',
      'city',
      'turnaroundDays',
      'specialties',
      'outstandingPayables'
    ],
    columnLabels: {
      name: 'Vendor Name',
      category: 'Category',
      contactPerson: 'Contact Person',
      phone: 'Phone',
      city: 'City',
      turnaroundDays: 'Turnaround Days',
      specialties: 'Specialties',
      outstandingPayables: 'Outstanding Payables'
    },
    sample: [
      [
        'DentCare Prosthetic Lab',
        'dental_lab',
        'Ramesh Pillai',
        '+919846112233',
        'Kochi',
        '4',
        'Zirconia Crowns; Clear Aligners',
        '18500'
      ],
      [
        'Kerr Dental Materials',
        'dental_materials',
        'Anil Kumar',
        '+919895445566',
        'Calicut',
        '2',
        'Composites; Bonding Agents',
        '0'
      ]
    ]
  }
};

function parseCsvText(rawText: string): Array<Record<string, string>> {
  const cleaned = rawText.replace(/^\uFEFF/, '');
  const lines = cleaned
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
        if (inQuotes && row[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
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

  const headers = splitRow(lines[0]).map(h => h.replace(/^\uFEFF/, '').trim());
  const results: Array<Record<string, string>> = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitRow(lines[i]);
    if (cols.every(c => !c)) continue;
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) {
        obj[h] = cols[idx] ?? '';
      }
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
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const template = TEMPLATES[entityType];
  const entityLabel = template.label;

  useEscapeKey(onClose, isOpen);

  const resetKey = `${isOpen}-${entityType}`;
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    setCsvText('');
    setParsedRows([]);
    setResultMsg(null);
    setErrorMsg(null);
    setIsDragging(false);
  }

  useEffect(() => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [isOpen, entityType]);

  const handleDownloadTemplate = () => {
    downloadCsvFile(template.filename, template.headers, template.sample);
  };

  const loadCsvFile = (file: File) => {
    const lowerName = file.name.toLowerCase();
    const validType =
      lowerName.endsWith('.csv') ||
      file.type.includes('csv') ||
      file.type === 'text/plain' ||
      file.type === 'application/vnd.ms-excel';
    if (!validType) {
      setErrorMsg('Please select or drop a valid CSV file');
      return;
    }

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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    loadCsvFile(file);
  };

  const handleDragOver = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      loadCsvFile(file);
    }
  };

  const handleTextChange = (text: string) => {
    setCsvText(text);
    setParsedRows(parseCsvText(text));
    setResultMsg(null);
    setErrorMsg(null);
  };

  const handleImport = async () => {
    if (parsedRows.length === 0) {
      setErrorMsg('Upload a CSV file or paste valid CSV rows with headers first');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const resolvedBranchId =
        entityType === 'staff'
          ? branchId || 'all'
          : branchId === 'all'
          ? 'branch_calicut'
          : branchId;

      const res = await apiClient<{ imported: number; skipped: number }>(
        `/api/dental/import/${entityType}`,
        {
          method: 'POST',
          body: JSON.stringify({
            branchId: resolvedBranchId,
            rows: parsedRows
          })
        }
      );
      setResultMsg(
        `Imported ${res.imported} ${entityLabel.toLowerCase()} (${res.skipped} skipped)`
      );
      onImported();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Bulk import failed');
    } finally {
      setSubmitting(false);
    }
  };

  const previewRows = parsedRows.slice(0, 5);
  const previewColumns =
    previewRows.length > 0 ? Object.keys(previewRows[0]) : template.headers;

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/25 backdrop-blur-xs"
            onClick={onClose}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 12 }}
              transition={SHEET_SPRING}
              onClick={e => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 shadow-2xl overflow-hidden"
            >
              <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3 shrink-0">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Bulk CSV Import: {entityLabel}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Migrate clinic records from Practo, Dentrix, or spreadsheets
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close import modal"
                  className="p-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-5 pb-5 space-y-4 overflow-y-auto flex-1 min-h-0">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                      Expected Template Columns ({template.headers.length})
                    </span>
                    <button
                      type="button"
                      onClick={handleDownloadTemplate}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] hover:border-teal-500 text-xs font-semibold text-teal-600 dark:text-teal-400 flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Premade CSV Template</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5 text-[11px]">
                    {template.headers.map(key => (
                      <div key={key} className="flex items-baseline justify-between gap-1.5 truncate">
                        <span className="font-medium text-slate-700 dark:text-zinc-300 truncate">
                          {template.columnLabels[key] || key}
                        </span>
                        <span className="text-slate-400 dark:text-zinc-500 shrink-0">{key}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Upload or Drop CSV File
                  </label>
                  <label
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    className={`flex flex-col items-center justify-center gap-1.5 p-4 rounded-xl border border-dashed cursor-pointer text-xs transition-colors ${
                      isDragging
                        ? 'border-teal-500 bg-teal-50/60 dark:bg-teal-950/30 text-teal-700 dark:text-teal-300'
                        : 'border-slate-300 dark:border-white/20 bg-slate-50/50 dark:bg-[#121216] hover:border-teal-500 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Upload className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    <span className="font-medium">
                      {isDragging
                        ? 'Drop CSV file here'
                        : 'Drag and drop a .csv file here, or click to browse'}
                    </span>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,text/csv"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Or Paste CSV Content ({parsedRows.length}{' '}
                    {parsedRows.length === 1 ? 'row' : 'rows'} detected)
                  </label>
                  <textarea
                    rows={4}
                    value={csvText}
                    onChange={e => handleTextChange(e.target.value)}
                    placeholder={`${template.headers.join(',')}\n${template.sample[0].join(',')}`}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121216] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                  />
                </div>

                {previewRows.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 dark:text-zinc-200">
                        Live Preview
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                        Showing first {previewRows.length} of {parsedRows.length} rows
                      </span>
                    </div>
                    <div className="rounded-xl border border-slate-200/80 dark:border-white/10 overflow-x-auto bg-white dark:bg-[#121216]">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-slate-50 dark:bg-[#24242B] border-b border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-zinc-300">
                          <tr>
                            {previewColumns.map(col => (
                              <th key={col} className="py-2 px-3 font-semibold whitespace-nowrap">
                                {template.columnLabels[col] || col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-slate-700 dark:text-zinc-300">
                          {previewRows.map((row, idx) => (
                            <tr key={idx}>
                              {previewColumns.map(col => (
                                <td
                                  key={col}
                                  className="py-2 px-3 whitespace-nowrap max-w-[180px] truncate"
                                >
                                  {row[col] || 'N/A'}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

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
              </div>

              <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-[#141418]/70 shrink-0">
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
                  {submitting
                    ? 'Importing...'
                    : `Import ${parsedRows.length} ${parsedRows.length === 1 ? 'Record' : 'Records'}`}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
