'use client';

import React, { useState, useEffect, useRef } from 'react';
import { 
  Printer, 
  Share2, 
  QrCode, 
  Plus, 
  Trash2, 
  Save, 
  RotateCcw, 
  Check, 
  Download, 
  ExternalLink,
  Sparkles,
  Phone,
  Building,
  User,
  Calendar,
  FileCheck,
  Stethoscope,
  Info
} from 'lucide-react';
import { generateUpiUri, generateQrMatrix } from '@/lib/qrCode';

export interface FreeInvoiceItem {
  id: string;
  procedureName: string;
  toothNumbers: number[];
  unitPrice: number;
  discount: number;
  netAmount: number;
}

export interface FreeInvoicePrescription {
  medicineName: string;
  dosage: string; // e.g. "1-0-1 (After Food)"
  duration: string; // e.g. "5 Days"
}

export interface FreeInvoiceDraft {
  clinicName: string;
  doctorName: string;
  doctorRegNo: string;
  clinicPhone: string;
  clinicAddress: string;
  clinicUpiId: string;
  clinicGstin?: string;

  patientName: string;
  patientPhone: string;
  patientAge: string;
  patientGender: 'male' | 'female' | 'other';
  invoiceNumber: string;
  invoiceDate: string;

  items: FreeInvoiceItem[];
  prescriptions: FreeInvoicePrescription[];
  taxPercentage: number;
  discountTotal: number;
  notes: string;
}

const DEFAULT_INVOICE_STATE: FreeInvoiceDraft = {
  clinicName: 'Max Dental Studio & Implant Center',
  doctorName: 'Dr. Manoj Prabhakar (MDS Endodontist)',
  doctorRegNo: 'KDC-14892-A',
  clinicPhone: '+91 98765 43210',
  clinicAddress: 'Mavoor Road, Near Baby Memorial, Calicut, Kerala',
  clinicUpiId: 'maxdental.calicut@icici',
  clinicGstin: '32AABCT8842K1ZV',

  patientName: 'Ajith Kumar P',
  patientPhone: '+91 98765 43101',
  patientAge: '35',
  patientGender: 'male',
  invoiceNumber: `INV-${new Date().getFullYear()}-1042`,
  invoiceDate: new Date().toISOString().split('T')[0],

  items: [
    {
      id: '1',
      procedureName: 'Molar Root Canal Treatment (RCT)',
      toothNumbers: [36],
      unitPrice: 4500,
      discount: 500,
      netAmount: 4000
    },
    {
      id: '2',
      procedureName: 'Multilayered Translucent Zirconia Crown',
      toothNumbers: [36],
      unitPrice: 8500,
      discount: 0,
      netAmount: 8500
    }
  ],
  prescriptions: [
    { medicineName: 'Augmentin 625 (Amox-Clav)', dosage: '1-0-1 (After Meals)', duration: '5 Days' },
    { medicineName: 'Zerodol-SP (Aceclo-Serratio-Para)', dosage: '1-0-1 (SOS / Pain)', duration: '3 Days' },
    { medicineName: 'Pantocid 40 (Pantoprazole)', dosage: '1-0-0 (Empty Stomach)', duration: '5 Days' },
    { medicineName: 'Hexidine 0.2% Chlorhexidine Rinse', dosage: '10ml Rinse BID', duration: '7 Days' }
  ],
  taxPercentage: 0, // Dental clinical healthcare services in India are generally GST exempt under Notification 12/2017
  discountTotal: 0,
  notes: 'Avoid hard or sticky food on left side for 24 hours. Warm saline gargles starting tomorrow morning.'
};

const COMMON_PROCEDURES = [
  { name: 'Routine Dental Consultation & Diagnosis', price: 500 },
  { name: 'Ultrasonic Full Mouth Scaling & Polishing', price: 1500 },
  { name: 'Class II Composite Restoration (Aesthetic)', price: 1800 },
  { name: 'Single Visit Molar Root Canal (RCT)', price: 4500 },
  { name: 'Monolithic Zirconia Crown (15-Yr Warranty)', price: 8500 },
  { name: 'Titanium Dental Implant (Fixture + Abutment)', price: 28000 },
  { name: 'US-FDA Clear Aligners (Full Arch)', price: 65000 },
  { name: 'Surgical Wisdom Tooth Extraction (Impaction)', price: 4000 },
  { name: 'Pediatric Pulpectomy with Strip Crown', price: 3000 },
  { name: 'In-Office Zoom Teeth Whitening', price: 9000 }
];

export const FreeInvoiceGenerator: React.FC = () => {
  const [invoice, setInvoice] = useState<FreeInvoiceDraft>(DEFAULT_INVOICE_STATE);
  const [savedBanner, setSavedBanner] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [selectedToothTag, setSelectedToothTag] = useState<string>('36');

  // Load from browser localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem('tharo_draft_dental_invoice');
      if (stored) {
        const parsed = JSON.parse(stored);
        setInvoice(parsed);
      }
    } catch (e) {
      console.warn('Could not read draft invoice from localStorage:', e);
    }
  }, []);

  // Save to browser localStorage on change
  const saveDraftToStorage = (data: FreeInvoiceDraft) => {
    setInvoice(data);
    try {
      localStorage.setItem('tharo_draft_dental_invoice', JSON.stringify(data));
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 2500);
    } catch (e) {
      console.warn('Could not write draft to localStorage:', e);
    }
  };

  // Calculations
  const subtotal = invoice.items.reduce((sum, item) => sum + Math.max(0, (item.unitPrice || 0) - (item.discount || 0)), 0);
  const taxAmount = (subtotal * Math.max(0, invoice.taxPercentage || 0)) / 100;
  const grandTotal = Math.max(0, subtotal + taxAmount - Math.max(0, invoice.discountTotal || 0));

  // Dynamic UPI URI string
  const upiUri = generateUpiUri({
    pa: invoice.clinicUpiId || 'clinic@okicici',
    pn: invoice.clinicName || 'Dental Clinic',
    am: grandTotal,
    tn: `${invoice.invoiceNumber} - ${invoice.patientName}`
  });

  // Dynamic QR Matrix
  const qrMatrix = generateQrMatrix(upiUri);

  // Procedure line items handlers
  const handleAddItem = (procedureName = 'Dental Procedure', defaultPrice = 1500) => {
    const newItem: FreeInvoiceItem = {
      id: Date.now().toString(),
      procedureName,
      toothNumbers: selectedToothTag ? [parseInt(selectedToothTag, 10)] : [],
      unitPrice: defaultPrice,
      discount: 0,
      netAmount: defaultPrice
    };
    const updated = { ...invoice, items: [...invoice.items, newItem] };
    saveDraftToStorage(updated);
  };

  const handleRemoveItem = (id: string) => {
    const updated = { ...invoice, items: invoice.items.filter(i => i.id !== id) };
    saveDraftToStorage(updated);
  };

  const handleUpdateItem = (id: string, field: keyof FreeInvoiceItem, val: any) => {
    const updatedItems = invoice.items.map(item => {
      if (item.id !== id) return item;
      const modified = { ...item, [field]: val };
      if (field === 'unitPrice' || field === 'discount') {
        modified.netAmount = Math.max(0, modified.unitPrice - modified.discount);
      }
      return modified;
    });
    saveDraftToStorage({ ...invoice, items: updatedItems });
  };

  // Toggle tooth number in procedure item
  const handleToggleToothOnItem = (itemId: string, toothNum: number) => {
    const updatedItems = invoice.items.map(item => {
      if (item.id !== itemId) return item;
      const exists = item.toothNumbers.includes(toothNum);
      const newTeeth = exists 
        ? item.toothNumbers.filter(t => t !== toothNum)
        : [...item.toothNumbers, toothNum].sort((a, b) => a - b);
      return { ...item, toothNumbers: newTeeth };
    });
    saveDraftToStorage({ ...invoice, items: updatedItems });
  };

  // Prescription row handlers
  const handleAddPrescription = () => {
    const newRx: FreeInvoicePrescription = {
      medicineName: 'Amoxicillin 500mg',
      dosage: '1-0-1 (After Food)',
      duration: '5 Days'
    };
    saveDraftToStorage({ ...invoice, prescriptions: [...invoice.prescriptions, newRx] });
  };

  const handleRemovePrescription = (idx: number) => {
    const updated = {
      ...invoice,
      prescriptions: invoice.prescriptions.filter((_, i) => i !== idx)
    };
    saveDraftToStorage(updated);
  };

  // 1-Click WhatsApp Dispatch
  const handleWhatsAppDispatch = () => {
    const cleanPhone = invoice.patientPhone.replace(/[^\d]/g, '');
    const message = `*${invoice.clinicName}*
------------------------------
*Dental Treatment Invoice: ${invoice.invoiceNumber}*
Patient: ${invoice.patientName}
Doctor: ${invoice.doctorName}
Date: ${invoice.invoiceDate}

*Procedures:*
${invoice.items.map(i => `• ${i.procedureName} ${i.toothNumbers.length ? `(#${i.toothNumbers.join(', #')})` : ''} - ₹${i.netAmount.toLocaleString('en-IN')}`).join('\n')}

*Total Due: ₹${grandTotal.toLocaleString('en-IN')}*

*Pay Instantly via UPI:*
${upiUri}

_Prescribed post-op care: ${invoice.notes}_
Thank you for visiting ${invoice.clinicName}!`;

    const encoded = encodeURIComponent(message);
    const waUrl = `https://wa.me/${cleanPhone}?text=${encoded}`;
    window.open(waUrl, '_blank');
  };

  // Print Invoice (Clean browser print)
  const handlePrint = () => {
    window.print();
  };

  // Reset to sample template
  const handleResetToDefault = () => {
    if (confirm('Reset invoice fields to default sample? Current edits will be replaced.')) {
      saveDraftToStorage(DEFAULT_INVOICE_STATE);
    }
  };

  return (
    <div className="flex flex-col xl:flex-row gap-5 h-full overflow-y-auto p-1">
      {/* ── Left / Main: Printable Invoice Paper Container ── */}
      <div className="flex-1 max-w-4xl bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm p-6 sm:p-8 flex flex-col justify-between text-slate-800 dark:text-slate-100 print:border-none print:shadow-none print:p-0 print:m-0">
        <div>
          {/* Top Bar: Controls (Hidden on Print) */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-6 border-b border-slate-100 dark:border-slate-800 print:hidden">
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300">
                <FileCheck className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>Dental Invoice & Estimate Generator</span>
                  <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    Standalone Ready
                  </span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Autosaves to local browser memory. Exports clean PDF, UPI QR code & WhatsApp dispatch.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {savedBanner && (
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1 animate-in fade-in">
                  <Check className="w-3.5 h-3.5" /> Saved to browser
                </span>
              )}

              <button
                type="button"
                onClick={handlePrint}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                title="Print or Save as PDF"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / PDF</span>
              </button>

              <button
                type="button"
                onClick={handleWhatsAppDispatch}
                className="px-3 py-1.5 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold flex items-center gap-1.5 transition shadow-xs cursor-pointer"
                title="Send invoice & UPI link to patient WhatsApp"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Send WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={handleResetToDefault}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                title="Reset to sample invoice"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* ── CLINICAL INVOICE PAPER ── */}
          <div className="mt-6 space-y-6">
            {/* 1. Header: Clinic Brand & Doctor Metadata */}
            <div className="flex flex-col sm:flex-row justify-between items-start gap-4 pb-6 border-b border-slate-200/80 dark:border-slate-800">
              <div className="space-y-1 max-w-md">
                <input
                  type="text"
                  value={invoice.clinicName}
                  onChange={e => saveDraftToStorage({ ...invoice, clinicName: e.target.value })}
                  placeholder="Clinic Name"
                  className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white bg-transparent border-b border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-teal-500 focus:outline-none w-full"
                />
                <input
                  type="text"
                  value={invoice.doctorName}
                  onChange={e => saveDraftToStorage({ ...invoice, doctorName: e.target.value })}
                  placeholder="Doctor Name & Qualifications"
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400 bg-transparent border-b border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-teal-500 focus:outline-none w-full"
                />
                <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                  <span>Reg:</span>
                  <input
                    type="text"
                    value={invoice.doctorRegNo}
                    onChange={e => saveDraftToStorage({ ...invoice, doctorRegNo: e.target.value })}
                    placeholder="Dental Council Reg No."
                    className="font-mono bg-transparent border-b border-transparent hover:border-slate-300 focus:outline-none w-28"
                  />
                  <span>GSTIN:</span>
                  <input
                    type="text"
                    value={invoice.clinicGstin || ''}
                    onChange={e => saveDraftToStorage({ ...invoice, clinicGstin: e.target.value })}
                    placeholder="GSTIN Number"
                    className="font-mono bg-transparent border-b border-transparent hover:border-slate-300 focus:outline-none w-32"
                  />
                </div>
                <input
                  type="text"
                  value={invoice.clinicAddress}
                  onChange={e => saveDraftToStorage({ ...invoice, clinicAddress: e.target.value })}
                  placeholder="Clinic Address"
                  className="text-[11px] text-slate-500 dark:text-slate-400 bg-transparent border-b border-transparent hover:border-slate-300 focus:outline-none w-full"
                />
              </div>

              {/* Invoice & Date Badges */}
              <div className="text-right sm:self-start space-y-1">
                <div className="inline-block px-3 py-1 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 font-bold text-xs">
                  TAX INVOICE / RECEIPT
                </div>
                <div className="text-xs text-slate-500 flex items-center justify-end gap-1.5 pt-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Invoice No:</span>
                  <input
                    type="text"
                    value={invoice.invoiceNumber}
                    onChange={e => saveDraftToStorage({ ...invoice, invoiceNumber: e.target.value })}
                    className="font-mono font-bold text-slate-900 dark:text-white bg-transparent text-right w-28 border-b border-transparent hover:border-slate-300 focus:outline-none"
                  />
                </div>
                <div className="text-xs text-slate-500 flex items-center justify-end gap-1.5">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Date:</span>
                  <input
                    type="date"
                    value={invoice.invoiceDate}
                    onChange={e => saveDraftToStorage({ ...invoice, invoiceDate: e.target.value })}
                    className="font-mono text-slate-800 dark:text-slate-200 bg-transparent text-right border-b border-transparent hover:border-slate-300 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* 2. Patient Details Row */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/80 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Patient Name</span>
                <input
                  type="text"
                  value={invoice.patientName}
                  onChange={e => saveDraftToStorage({ ...invoice, patientName: e.target.value })}
                  placeholder="Patient Full Name"
                  className="font-bold text-slate-900 dark:text-white bg-transparent border-b border-transparent hover:border-slate-300 focus:outline-none w-full"
                />
              </div>

              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Phone Number</span>
                <input
                  type="text"
                  value={invoice.patientPhone}
                  onChange={e => saveDraftToStorage({ ...invoice, patientPhone: e.target.value })}
                  placeholder="+91 Phone"
                  className="font-mono font-semibold text-slate-800 dark:text-slate-200 bg-transparent border-b border-transparent hover:border-slate-300 focus:outline-none w-full"
                />
              </div>

              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Age / Gender</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={invoice.patientAge}
                    onChange={e => saveDraftToStorage({ ...invoice, patientAge: e.target.value })}
                    placeholder="35"
                    className="font-semibold text-slate-800 dark:text-slate-200 bg-transparent border-b border-transparent hover:border-slate-300 focus:outline-none w-8"
                  />
                  <span>Yrs •</span>
                  <select
                    value={invoice.patientGender}
                    onChange={e => saveDraftToStorage({ ...invoice, patientGender: e.target.value as any })}
                    className="font-semibold text-slate-800 dark:text-slate-200 bg-transparent border-b border-transparent hover:border-slate-300 focus:outline-none"
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Payment VPA</span>
                <input
                  type="text"
                  value={invoice.clinicUpiId}
                  onChange={e => saveDraftToStorage({ ...invoice, clinicUpiId: e.target.value })}
                  placeholder="clinic@upi"
                  className="font-mono text-[11px] text-teal-700 dark:text-teal-400 bg-transparent border-b border-transparent hover:border-slate-300 focus:outline-none w-full"
                />
              </div>
            </div>

            {/* 3. Itemized Clinical Procedures Table */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Itemized Treatments & Procedures
                </h3>
                <button
                  type="button"
                  onClick={() => handleAddItem()}
                  className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:text-teal-700 flex items-center gap-1 cursor-pointer print:hidden"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Line Item</span>
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900/80 text-[11px] font-bold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
                      <th className="py-2.5 px-3 w-8">#</th>
                      <th className="py-2.5 px-3">Procedure Description</th>
                      <th className="py-2.5 px-3 w-28">FDI Tooth #</th>
                      <th className="py-2.5 px-3 w-24 text-right">Fee (₹)</th>
                      <th className="py-2.5 px-3 w-20 text-right">Disc (₹)</th>
                      <th className="py-2.5 px-3 w-24 text-right">Amount (₹)</th>
                      <th className="py-2.5 px-2 w-8 print:hidden"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {invoice.items.map((item, idx) => (
                      <tr key={item.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/40">
                        <td className="py-2.5 px-3 font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            value={item.procedureName}
                            onChange={e => handleUpdateItem(item.id, 'procedureName', e.target.value)}
                            className="w-full font-medium text-slate-900 dark:text-white bg-transparent border-b border-transparent hover:border-slate-300 focus:outline-none"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap items-center gap-1">
                            {item.toothNumbers.map(t => (
                              <span
                                key={t}
                                onClick={() => handleToggleToothOnItem(item.id, t)}
                                className="px-1.5 py-0.5 rounded text-[10px] font-bold font-mono bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 cursor-pointer"
                                title="Click to remove tooth tag"
                              >
                                #{t}
                              </span>
                            ))}
                            <input
                              type="text"
                              placeholder="+Tooth"
                              onKeyDown={e => {
                                if (e.key === 'Enter') {
                                  const val = parseInt((e.target as HTMLInputElement).value, 10);
                                  if (!isNaN(val)) {
                                    handleToggleToothOnItem(item.id, val);
                                    (e.target as HTMLInputElement).value = '';
                                  }
                                }
                              }}
                              className="w-12 text-[10px] font-mono border-b border-dashed border-slate-300 dark:border-slate-700 bg-transparent focus:outline-none print:hidden"
                            />
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <input
                            type="number"
                            value={item.unitPrice}
                            onChange={e => handleUpdateItem(item.id, 'unitPrice', parseFloat(e.target.value) || 0)}
                            className="w-20 font-mono text-right bg-transparent border-b border-transparent hover:border-slate-300 focus:outline-none"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <input
                            type="number"
                            value={item.discount}
                            onChange={e => handleUpdateItem(item.id, 'discount', parseFloat(e.target.value) || 0)}
                            className="w-16 font-mono text-right text-rose-600 dark:text-rose-400 bg-transparent border-b border-transparent hover:border-slate-300 focus:outline-none"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 dark:text-white">
                          ₹{item.netAmount.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-2 text-right print:hidden">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.id)}
                            className="text-slate-400 hover:text-rose-500 cursor-pointer"
                            title="Remove row"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 4. Total & UPI Payment Split */}
            <div className="flex flex-col sm:flex-row justify-between items-start gap-6 pt-4 border-t border-slate-200/80 dark:border-slate-800">
              {/* Dynamic NPCI UPI QR Code Block */}
              <div className="flex items-center gap-4 p-3 rounded-2xl bg-teal-50/60 dark:bg-teal-950/30 border border-teal-500/20 max-w-sm">
                {/* SVG Rendered QR */}
                <div className="w-20 h-20 bg-white p-1 rounded-xl shadow-2xs border border-teal-100 dark:border-teal-900 shrink-0 flex items-center justify-center">
                  <svg viewBox={`0 0 ${qrMatrix.length} ${qrMatrix.length}`} className="w-full h-full">
                    {qrMatrix.map((row, r) =>
                      row.map((val, c) =>
                        val ? <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#0f172a" /> : null
                      )
                    )}
                  </svg>
                </div>

                <div className="text-xs space-y-1">
                  <div className="flex items-center gap-1 text-[11px] font-bold text-teal-800 dark:text-teal-300">
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Instant NPCI UPI Scan & Pay</span>
                  </div>
                  <p className="text-[10px] text-slate-600 dark:text-slate-400 leading-snug">
                    Scan with GPay, PhonePe, or Paytm for zero gateway fee. Pre-filled amount:
                  </p>
                  <div className="font-mono font-black text-sm text-slate-900 dark:text-white">
                    ₹{grandTotal.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              {/* Financial Calculation Tray */}
              <div className="w-full sm:w-64 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>Subtotal:</span>
                  <span className="font-mono font-medium">₹{subtotal.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>Healthcare GST (Exempt 0%):</span>
                  <span className="font-mono font-medium">₹0.00</span>
                </div>
                <div className="flex justify-between items-center text-rose-600 dark:text-rose-400">
                  <span>Additional Discount:</span>
                  <div className="flex items-center gap-1">
                    <span>- ₹</span>
                    <input
                      type="number"
                      value={invoice.discountTotal}
                      onChange={e => saveDraftToStorage({ ...invoice, discountTotal: parseFloat(e.target.value) || 0 })}
                      className="w-16 font-mono text-right bg-transparent border-b border-slate-300 focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-800 text-sm font-black text-slate-900 dark:text-white">
                  <span>Grand Total:</span>
                  <span className="font-mono text-teal-700 dark:text-teal-400 text-base">
                    ₹{grandTotal.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            {/* 5. Prescription & Post-Op Guidelines Block */}
            <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  <Stethoscope className="w-3.5 h-3.5 text-teal-600" />
                  <span>Prescription & Post-Operative Instructions</span>
                </div>
                <button
                  type="button"
                  onClick={handleAddPrescription}
                  className="text-xs font-semibold text-teal-600 hover:text-teal-700 flex items-center gap-1 cursor-pointer print:hidden"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Medicine</span>
                </button>
              </div>

              {/* Indian Pharmacopeia Rows */}
              <div className="space-y-1.5 mb-3">
                {invoice.prescriptions.map((rx, idx) => (
                  <div key={idx} className="flex items-center gap-2 text-xs p-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/50 dark:border-slate-800">
                    <span className="font-mono text-slate-400 w-4">{idx + 1}.</span>
                    <input
                      type="text"
                      value={rx.medicineName}
                      onChange={e => {
                        const newRxs = [...invoice.prescriptions];
                        newRxs[idx].medicineName = e.target.value;
                        saveDraftToStorage({ ...invoice, prescriptions: newRxs });
                      }}
                      placeholder="Medicine Name (e.g. Augmentin 625)"
                      className="flex-1 font-semibold text-slate-800 dark:text-slate-200 bg-transparent border-b border-transparent focus:outline-none"
                    />
                    <input
                      type="text"
                      value={rx.dosage}
                      onChange={e => {
                        const newRxs = [...invoice.prescriptions];
                        newRxs[idx].dosage = e.target.value;
                        saveDraftToStorage({ ...invoice, prescriptions: newRxs });
                      }}
                      placeholder="Dosage (e.g. 1-0-1)"
                      className="w-36 text-slate-600 dark:text-slate-400 bg-transparent border-b border-transparent focus:outline-none"
                    />
                    <input
                      type="text"
                      value={rx.duration}
                      onChange={e => {
                        const newRxs = [...invoice.prescriptions];
                        newRxs[idx].duration = e.target.value;
                        saveDraftToStorage({ ...invoice, prescriptions: newRxs });
                      }}
                      placeholder="Duration (5 Days)"
                      className="w-20 text-slate-600 dark:text-slate-400 bg-transparent border-b border-transparent focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemovePrescription(idx)}
                      className="text-slate-400 hover:text-rose-500 cursor-pointer print:hidden"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <textarea
                value={invoice.notes}
                onChange={e => saveDraftToStorage({ ...invoice, notes: e.target.value })}
                placeholder="Post-operative clinical advice (e.g. soft diet, avoid hot drinks for 24h, warm saline rinses)."
                rows={2}
                className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 focus:outline-none focus:border-teal-500 resize-none text-slate-700 dark:text-slate-300"
              />
            </div>

            {/* 6. Signature Footers */}
            <div className="pt-8 flex justify-between items-end text-xs text-slate-500 border-t border-slate-200/60 dark:border-slate-800">
              <div>
                <p className="font-medium text-slate-700 dark:text-slate-300">Thank you for your visit!</p>
                <p className="text-[10px] text-slate-400">Emergency 24x7 Helpline: {invoice.clinicPhone}</p>
              </div>
              <div className="text-right space-y-1">
                <div className="h-8 border-b border-dashed border-slate-400 w-44 ml-auto" />
                <p className="font-bold text-slate-800 dark:text-slate-200">{invoice.doctorName}</p>
                <p className="text-[10px] text-slate-400">Authorized Clinical Signatory</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Right Column: Procedure Speed Palette (Hidden on Print) ── */}
      <div className="w-full xl:w-80 space-y-4 print:hidden">
        {/* Quick Add Palette */}
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
              1-Click Procedure Speed Palette
            </span>
            <span className="text-[10px] text-teal-600 font-bold">Standard Indian Fees</span>
          </div>

          <div className="flex items-center gap-1.5 pb-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Tag Tooth:</span>
            <input
              type="text"
              value={selectedToothTag}
              onChange={e => setSelectedToothTag(e.target.value)}
              placeholder="e.g. 36"
              className="w-14 px-2 py-1 text-xs font-mono font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-teal-700 dark:text-teal-300 text-center"
            />
            <span className="text-[10px] text-slate-400">FDI #</span>
          </div>

          <div className="space-y-1.5 max-h-[380px] overflow-y-auto pr-1">
            {COMMON_PROCEDURES.map((proc, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleAddItem(proc.name, proc.price)}
                className="w-full text-left p-2 rounded-xl border border-slate-200/60 dark:border-slate-800 hover:border-teal-500/50 hover:bg-teal-50/50 dark:hover:bg-teal-950/30 transition flex items-center justify-between text-xs group cursor-pointer"
              >
                <div className="truncate pr-2">
                  <span className="font-semibold text-slate-800 dark:text-slate-200 group-hover:text-teal-700 dark:group-hover:text-teal-300 block truncate">
                    {proc.name}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {selectedToothTag ? `Auto-tagged to #${selectedToothTag}` : 'General procedure'}
                  </span>
                </div>
                <span className="font-mono font-bold text-teal-700 dark:text-teal-400 shrink-0">
                  ₹{proc.price.toLocaleString('en-IN')}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Dynamic Payment Share Card */}
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Payment Dispatch
            </span>
            <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full">
              NPCI 0% Fee
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-500">Payee VPA:</span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{invoice.clinicUpiId}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Amount:</span>
              <span className="font-mono font-bold text-teal-600">₹{grandTotal.toLocaleString('en-IN')}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleWhatsAppDispatch}
            className="w-full py-2.5 px-3 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs cursor-pointer transition"
          >
            <Share2 className="w-4 h-4" />
            <span>Send Invoice via WhatsApp</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default FreeInvoiceGenerator;
