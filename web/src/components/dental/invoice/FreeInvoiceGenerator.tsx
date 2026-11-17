'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Printer,
  Share2,
  QrCode,
  Plus,
  Trash2,
  Save,
  RotateCcw,
  Check,
  FileCheck,
  Stethoscope,
  AlertCircle,
  Search,
  X
} from 'lucide-react';
import { generateUpiUri, generateQrMatrix } from '@/lib/qrCode';
import { apiClient } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';
import { Tenant } from '@/types';
import {
  DentalPatientEMR,
  DentalService,
  DentalStaff,
  DentalInvoice
} from '@/types/dental';

export interface FreeInvoiceItem {
  id: string;
  procedureCode: string;
  procedureName: string;
  toothNumbers: number[];
  unitPrice: number;
  discount: number;
  netAmount: number;
}

export interface FreeInvoicePrescription {
  medicineName: string;
  dosage: string;
  duration: string;
}

export interface FreeInvoiceDraft {
  clinicName: string;
  doctorId: string;
  doctorName: string;
  doctorRegNo: string;
  clinicPhone: string;
  clinicAddress: string;
  clinicUpiId: string;
  clinicGstin: string;

  customerId: string;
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

interface FreeInvoiceGeneratorProps {
  tenant?: Tenant | null;
  branchId?: string;
  patients?: DentalPatientEMR[];
  services?: DentalService[];
  onInvoiceSaved?: (invoice: DentalInvoice) => void;
  onNavigateToInvoices?: () => void;
}

export const FreeInvoiceGenerator: React.FC<FreeInvoiceGeneratorProps> = ({
  tenant,
  branchId: propBranchId,
  patients: propPatients = [],
  services: propServices = [],
  onInvoiceSaved,
  onNavigateToInvoices
}) => {
  const { currentBranch, branches, selectedBranchId } = useBranch();
  const activeBranchId = propBranchId || selectedBranchId || currentBranch?.id || currentBranch?.branchId || '';
  const activeBranch = useMemo(
    () => branches.find(b => (b.id || b.branchId) === activeBranchId) || currentBranch || null,
    [branches, activeBranchId, currentBranch]
  );

  const [patients, setPatients] = useState<DentalPatientEMR[]>(propPatients);
  const [services, setServices] = useState<DentalService[]>(propServices);
  const [doctors, setDoctors] = useState<DentalStaff[]>([]);
  const [loadingDeps, setLoadingDeps] = useState(false);

  const [savedInvoice, setSavedInvoice] = useState<DentalInvoice | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isSendingWhatsApp, setIsSendingWhatsApp] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [selectedToothTag, setSelectedToothTag] = useState<string>('');
  const [serviceSearch, setServiceSearch] = useState<string>('');
  const [patientSearch, setPatientSearch] = useState<string>('');
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'pending'>('paid');
  const [paymentMode, setPaymentMode] = useState<'upi' | 'cash' | 'card'>('upi');
  const [transactionRef, setTransactionRef] = useState<string>('');

  const createBlankDraft = (): FreeInvoiceDraft => {
    const branchVpa =
      activeBranch?.upiVpa ||
      (tenant as unknown as { upiVpa?: string })?.upiVpa ||
      '';
    return {
      clinicName: activeBranch?.name || tenant?.name || 'Dental Clinic',
      doctorId: doctors[0]?.staffId || doctors[0]?.id || '',
      doctorName: doctors[0]?.name || '',
      doctorRegNo: activeBranch?.stateLicenceNumber || '',
      clinicPhone: activeBranch?.phone || '',
      clinicAddress: activeBranch?.address || '',
      clinicUpiId: branchVpa,
      clinicGstin: activeBranch?.gstin || '',
      customerId: '',
      patientName: '',
      patientPhone: '',
      patientAge: '',
      patientGender: 'female',
      invoiceNumber: 'Auto-Assigned on Save',
      invoiceDate: new Date().toISOString().split('T')[0],
      items: [],
      prescriptions: [],
      taxPercentage: 0,
      discountTotal: 0,
      notes: ''
    };
  };

  const [invoice, setInvoice] = useState<FreeInvoiceDraft>(() => createBlankDraft());

  useEffect(() => {
    if (propPatients.length > 0) setPatients(propPatients);
  }, [propPatients]);

  useEffect(() => {
    if (propServices.length > 0) setServices(propServices);
  }, [propServices]);

  // Load live patients, services, and doctors
  useEffect(() => {
    let mounted = true;
    const loadDependencies = async () => {
      setLoadingDeps(true);
      try {
        const qs = activeBranchId ? `?branchId=${encodeURIComponent(activeBranchId)}` : '';
        const [patRes, srvRes, staffRes] = await Promise.all([
          propPatients.length === 0 ? apiClient(`/api/dental/patients${qs}`).catch(() => null) : Promise.resolve(null),
          apiClient(`/api/dental/services${qs}`).catch(() => null),
          apiClient(`/api/dental/staff${qs}`).catch(() => null)
        ]);
        if (!mounted) return;

        if (patRes?.patients && Array.isArray(patRes.patients)) {
          setPatients(patRes.patients);
        }
        if (srvRes?.services && Array.isArray(srvRes.services)) {
          setServices(srvRes.services.filter((s: DentalService) => s.isActive !== false));
        }
        if (staffRes?.staff && Array.isArray(staffRes.staff)) {
          const activeStaff: DentalStaff[] = staffRes.staff.filter(
            (s: DentalStaff) => s.accountStatus === 'Active'
          );
          const docList = activeStaff.filter((s) =>
            /doctor|dentist|surgeon|endodontist|orthodontist|prosthodontist|implant/i.test(
              `${s.roleName || ''} ${s.designation || ''} ${s.name || ''}`
            )
          );
          const resolvedDoctors = docList.length > 0 ? docList : activeStaff;
          setDoctors(resolvedDoctors);
          if (resolvedDoctors.length > 0) {
            setInvoice(prev => ({
              ...prev,
              doctorId: prev.doctorId || resolvedDoctors[0].staffId || resolvedDoctors[0].id,
              doctorName: prev.doctorName || resolvedDoctors[0].name
            }));
          }
        }
      } finally {
        if (mounted) setLoadingDeps(false);
      }
    };
    loadDependencies();
    return () => {
      mounted = false;
    };
  }, [activeBranchId]);

  // Sync clinic metadata from activeBranch
  useEffect(() => {
    if (!activeBranch && !tenant) return;
    const branchVpa =
      activeBranch?.upiVpa ||
      (tenant as unknown as { upiVpa?: string })?.upiVpa ||
      '';
    setInvoice(prev => ({
      ...prev,
      clinicName: activeBranch?.name || tenant?.name || prev.clinicName,
      clinicAddress: activeBranch?.address || prev.clinicAddress,
      clinicPhone: activeBranch?.phone || prev.clinicPhone,
      clinicGstin: activeBranch?.gstin || prev.clinicGstin,
      doctorRegNo: activeBranch?.stateLicenceNumber || prev.doctorRegNo,
      clinicUpiId: prev.clinicUpiId || branchVpa
    }));
  }, [activeBranch, tenant]);

  // Calculations
  const subtotal = invoice.items.reduce(
    (sum, item) => sum + Math.max(0, (item.unitPrice || 0) - (item.discount || 0)),
    0
  );
  const taxAmount = (subtotal * Math.max(0, invoice.taxPercentage || 0)) / 100;
  const grandTotal = Math.max(0, subtotal + taxAmount - Math.max(0, invoice.discountTotal || 0));

  const upiUri = useMemo(() => {
    if (!invoice.clinicUpiId.trim()) return '';
    return generateUpiUri({
      pa: invoice.clinicUpiId.trim(),
      pn: invoice.clinicName || 'Dental Clinic',
      am: grandTotal,
      tn: `${savedInvoice?.invoiceNumber || 'Invoice'} - ${invoice.patientName || 'Patient'}`
    });
  }, [invoice.clinicUpiId, invoice.clinicName, invoice.patientName, grandTotal, savedInvoice?.invoiceNumber]);

  const qrMatrix = useMemo(() => (upiUri ? generateQrMatrix(upiUri) : []), [upiUri]);

  const filteredServices = useMemo(() => {
    if (!serviceSearch.trim()) return services;
    const q = serviceSearch.toLowerCase();
    return services.filter(
      s => s.name.toLowerCase().includes(q) || (s.category || '').toLowerCase().includes(q)
    );
  }, [services, serviceSearch]);

  const filteredPatients = useMemo(() => {
    if (!patientSearch.trim()) return patients.slice(0, 6);
    const q = patientSearch.toLowerCase();
    return patients.filter(p => p.name.toLowerCase().includes(q) || p.phone.includes(q)).slice(0, 8);
  }, [patients, patientSearch]);

  const handleSelectPatient = (p: DentalPatientEMR) => {
    setInvoice(prev => ({
      ...prev,
      customerId: p.customerId || p._id,
      patientName: p.name,
      patientPhone: p.phone,
      patientAge: p.age ? String(p.age) : '',
      patientGender: p.gender || 'female'
    }));
    setPatientSearch('');
    setNotice(null);
  };

  const handleAddItem = (procedureName = 'Dental Procedure', defaultPrice = 0, procedureCode = 'PROC') => {
    const parsedTeeth = selectedToothTag
      .split(',')
      .map(s => parseInt(s.trim(), 10))
      .filter(n => !isNaN(n) && n >= 11 && n <= 85);

    const newItem: FreeInvoiceItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      procedureCode,
      procedureName,
      toothNumbers: parsedTeeth,
      unitPrice: defaultPrice,
      discount: 0,
      netAmount: defaultPrice
    };
    setInvoice(prev => ({ ...prev, items: [...prev.items, newItem] }));
    setSavedInvoice(null);
  };

  const handleRemoveItem = (id: string) => {
    setInvoice(prev => ({ ...prev, items: prev.items.filter(i => i.id !== id) }));
    setSavedInvoice(null);
  };

  const handleUpdateItem = (id: string, field: keyof FreeInvoiceItem, val: string | number | number[]) => {
    setInvoice(prev => ({
      ...prev,
      items: prev.items.map(item => {
        if (item.id !== id) return item;
        const modified = { ...item, [field]: val };
        if (field === 'unitPrice' || field === 'discount') {
          modified.netAmount = Math.max(0, (Number(modified.unitPrice) || 0) - (Number(modified.discount) || 0));
        }
        return modified;
      })
    }));
    setSavedInvoice(null);
  };

  const handleToggleToothOnItem = (itemId: string, toothNum: number) => {
    setInvoice(prev => ({
      ...prev,
      items: prev.items.map(item => {
        if (item.id !== itemId) return item;
        const exists = item.toothNumbers.includes(toothNum);
        const newTeeth = exists
          ? item.toothNumbers.filter(t => t !== toothNum)
          : [...item.toothNumbers, toothNum].sort((a, b) => a - b);
        return { ...item, toothNumbers: newTeeth };
      })
    }));
  };

  const handleAddPrescription = () => {
    setInvoice(prev => ({
      ...prev,
      prescriptions: [...prev.prescriptions, { medicineName: '', dosage: '1-0-1', duration: '5 Days' }]
    }));
  };

  const handleRemovePrescription = (idx: number) => {
    setInvoice(prev => ({
      ...prev,
      prescriptions: prev.prescriptions.filter((_, i) => i !== idx)
    }));
  };

  const persistInvoiceToMongo = async (): Promise<DentalInvoice | null> => {
    if (!invoice.patientName.trim() || !invoice.patientPhone.trim()) {
      setNotice({ type: 'error', message: 'Please select or enter a patient name and phone number.' });
      return null;
    }
    if (invoice.items.length === 0) {
      setNotice({ type: 'error', message: 'Add at least one procedure item before saving the invoice.' });
      return null;
    }

    setIsSaving(true);
    setNotice(null);

    try {
      const payload = {
        branchId: activeBranchId || undefined,
        customerId: invoice.customerId || undefined,
        patientName: invoice.patientName.trim(),
        patientPhone: invoice.patientPhone.trim(),
        doctorId: invoice.doctorId || doctors[0]?.staffId || doctors[0]?.id || undefined,
        doctorName: invoice.doctorName.trim() || doctors[0]?.name || 'Attending Dentist',
        lineItems: invoice.items.map(item => ({
          procedureCode: item.procedureCode || 'PROC',
          description: item.procedureName,
          toothNumbers: item.toothNumbers,
          unitPrice: Number(item.unitPrice) || 0,
          discount: Number(item.discount) || 0,
          labCost: 0,
          netAmount: Number(item.netAmount) || 0
        })),
        discountTotal: Number(invoice.discountTotal) || 0,
        payments:
          paymentStatus === 'paid' && grandTotal > 0
            ? [
                {
                  amount: grandTotal,
                  mode: paymentMode,
                  transactionRef: transactionRef.trim() || undefined
                }
              ]
            : [],
        notes: invoice.notes.trim() || undefined
      };

      const res = await apiClient<{ invoice: DentalInvoice }>('/api/dental/invoices', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      const created = res.invoice;
      setSavedInvoice(created);
      setInvoice(prev => ({ ...prev, invoiceNumber: created.invoiceNumber }));
      onInvoiceSaved?.(created);
      setNotice({
        type: 'success',
        message: `Invoice ${created.invoiceNumber} saved to clinic database.`
      });
      return created;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to save invoice to database.';
      setNotice({ type: 'error', message });
      return null;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveInvoice = async () => {
    await persistInvoiceToMongo();
  };

  const handleWhatsAppDispatch = async () => {
    setIsSendingWhatsApp(true);
    setNotice(null);

    try {
      let target = savedInvoice;
      if (!target) {
        target = await persistInvoiceToMongo();
      }
      if (!target) return;

      const res = await apiClient<{ invoiceNumber?: string; pdfUrl?: string }>(
        `/api/dental/invoices/${target._id}/send-whatsapp`,
        { method: 'POST' }
      );
      setNotice({
        type: 'success',
        message: `Receipt ${res.invoiceNumber || target.invoiceNumber} dispatched via WhatsApp to ${target.patientPhone}.`
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not send invoice over WhatsApp.';
      setNotice({ type: 'error', message });
    } finally {
      setIsSendingWhatsApp(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleConfirmReset = () => {
    setInvoice(createBlankDraft());
    setSavedInvoice(null);
    setConfirmingReset(false);
    setTransactionRef('');
    setNotice(null);
  };

  return (
    <div className="flex flex-col xl:flex-row gap-5 h-full overflow-y-auto p-1">
      {/* Left / Main: Printable Invoice Paper Container */}
      <div className="flex-1 max-w-4xl bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/90 dark:border-white/10 shadow-sm p-6 sm:p-8 flex flex-col justify-between text-slate-800 dark:text-zinc-100 print:border-none print:shadow-none print:p-0 print:m-0">
        <div>
          {/* Top Bar: Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-slate-100 dark:border-white/10 print:hidden">
            <div className="flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300">
                <FileCheck className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Dental Invoice and Estimate Generator
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Persists directly to MongoDB ledger with dynamic UPI QR and WhatsApp PDF dispatch
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onNavigateToInvoices && (
                <button
                  type="button"
                  onClick={onNavigateToInvoices}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-[#24242B] text-xs font-semibold cursor-pointer"
                >
                  Back to Ledger
                </button>
              )}

              <button
                type="button"
                onClick={handleSaveInvoice}
                disabled={isSaving}
                className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Saving...' : savedInvoice ? 'Saved' : 'Save Invoice'}</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-[#24242B] dark:hover:bg-white/15 text-slate-800 dark:text-zinc-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                title="Print or Save as PDF"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / PDF</span>
              </button>

              <button
                type="button"
                onClick={handleWhatsAppDispatch}
                disabled={isSendingWhatsApp}
                className="px-3 py-1.5 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold flex items-center gap-1.5 transition shadow-xs cursor-pointer disabled:opacity-50"
                title="Save & dispatch invoice PDF via WhatsApp"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{isSendingWhatsApp ? 'Sending...' : 'Send WhatsApp'}</span>
              </button>

              {confirmingReset ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleConfirmReset}
                    className="px-2.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingReset(false)}
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingReset(true)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
                  title="Clear draft fields"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {notice && (
            <div
              role={notice.type === 'error' ? 'alert' : 'status'}
              className={`mt-4 p-3 rounded-xl border text-xs flex items-center justify-between gap-2 print:hidden ${
                notice.type === 'error'
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {notice.type === 'error' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <Check className="w-4 h-4 shrink-0" />}
                <span>{notice.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* CLINICAL INVOICE PAPER */}
          <div className="mt-6 space-y-6">
            {/* 1. Header: Clinic Brand & Doctor Metadata */}
            <div className="flex flex-col sm:flex-row justify-between items-start gap-4 pb-6 border-b border-slate-200/80 dark:border-white/10">
              <div className="space-y-1 max-w-md w-full">
                <input
                  type="text"
                  value={invoice.clinicName}
                  onChange={e => setInvoice(prev => ({ ...prev, clinicName: e.target.value }))}
                  placeholder="Clinic Name"
                  className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white bg-transparent border-b border-transparent hover:border-slate-300 dark:hover:border-white/20 focus:border-teal-500 focus:outline-none w-full"
                />
                {doctors.length > 0 ? (
                  <select
                    value={invoice.doctorId}
                    onChange={e => {
                      const doc = doctors.find(d => (d.staffId || d.id) === e.target.value);
                      setInvoice(prev => ({
                        ...prev,
                        doctorId: e.target.value,
                        doctorName: doc?.name || prev.doctorName
                      }));
                    }}
                    className="text-xs font-semibold text-teal-700 dark:text-teal-400 bg-transparent border-b border-transparent hover:border-slate-300 dark:hover:border-white/20 focus:border-teal-500 focus:outline-none w-full cursor-pointer"
                  >
                    {doctors.map(doc => {
                      const key = doc.staffId || doc.id;
                      return (
                        <option key={key} value={key} className="dark:bg-[#1C1C22]">
                          {doc.name}{doc.designation ? ` - ${doc.designation}` : ''}
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={invoice.doctorName}
                    onChange={e => setInvoice(prev => ({ ...prev, doctorName: e.target.value }))}
                    placeholder="Doctor Name and Qualifications"
                    className="text-xs font-semibold text-teal-700 dark:text-teal-400 bg-transparent border-b border-transparent hover:border-slate-300 dark:hover:border-white/20 focus:border-teal-500 focus:outline-none w-full"
                  />
                )}
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-zinc-400 pt-0.5">
                  <span>Reg:</span>
                  <input
                    type="text"
                    value={invoice.doctorRegNo}
                    onChange={e => setInvoice(prev => ({ ...prev, doctorRegNo: e.target.value }))}
                    placeholder="Dental Council Reg No"
                    className="tabular-nums bg-transparent border-b border-transparent hover:border-slate-300 focus:outline-none w-28"
                  />
                  <span>GSTIN:</span>
                  <input
                    type="text"
                    value={invoice.clinicGstin}
                    onChange={e => setInvoice(prev => ({ ...prev, clinicGstin: e.target.value }))}
                    placeholder="GSTIN"
                    className="tabular-nums bg-transparent border-b border-transparent hover:border-slate-300 focus:outline-none w-32"
                  />
                </div>
                <input
                  type="text"
                  value={invoice.clinicAddress}
                  onChange={e => setInvoice(prev => ({ ...prev, clinicAddress: e.target.value }))}
                  placeholder="Clinic Address"
                  className="text-[11px] text-slate-500 dark:text-zinc-400 bg-transparent border-b border-transparent hover:border-slate-300 focus:outline-none w-full"
                />
              </div>

              <div className="text-right sm:self-start space-y-1">
                <div className="text-xs font-semibold text-teal-700 dark:text-teal-300">
                  Tax Invoice and Clinical Receipt
                </div>
                <div className="text-xs text-slate-500 dark:text-zinc-400 flex items-center justify-end gap-1.5 pt-1">
                  <span className="font-semibold text-slate-700 dark:text-zinc-300">Invoice No:</span>
                  <span className="tabular-nums font-bold text-slate-900 dark:text-white">
                    {savedInvoice?.invoiceNumber || invoice.invoiceNumber}
                  </span>
                </div>
                <div className="text-xs text-slate-500 dark:text-zinc-400 flex items-center justify-end gap-1.5">
                  <span className="font-semibold text-slate-700 dark:text-zinc-300">Date:</span>
                  <input
                    type="date"
                    value={invoice.invoiceDate}
                    onChange={e => setInvoice(prev => ({ ...prev, invoiceDate: e.target.value }))}
                    className="tabular-nums text-slate-800 dark:text-zinc-200 bg-transparent text-right border-b border-transparent hover:border-slate-300 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* 2. Patient Selector + Details Row */}
            <div className="space-y-2.5">
              <div className="relative print:hidden">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 text-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={patientSearch}
                    onChange={e => setPatientSearch(e.target.value)}
                    placeholder="Select registered patient from EMR or type details below..."
                    className="bg-transparent flex-1 outline-none text-slate-900 dark:text-white"
                  />
                </div>
                {patientSearch.trim().length > 0 && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-[#1C1C22] border border-slate-200 dark:border-white/10 rounded-xl shadow-lg z-20 max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-white/[0.06] text-xs">
                    {filteredPatients.length === 0 ? (
                      <div className="p-3 text-center text-slate-400">No matching patients found</div>
                    ) : (
                      filteredPatients.map(p => (
                        <button
                          key={p._id}
                          type="button"
                          onClick={() => handleSelectPatient(p)}
                          className="w-full text-left p-2.5 hover:bg-slate-50 dark:hover:bg-[#24242B] flex items-center justify-between cursor-pointer"
                        >
                          <span className="font-semibold text-slate-900 dark:text-white">{p.name}</span>
                          <span className="tabular-nums text-slate-400">{p.phone}</span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/60 dark:border-white/10 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 block mb-0.5">Patient Name</span>
                  <input
                    type="text"
                    value={invoice.patientName}
                    onChange={e => setInvoice(prev => ({ ...prev, patientName: e.target.value }))}
                    placeholder="Patient Full Name"
                    className="font-bold text-slate-900 dark:text-white bg-transparent border-b border-transparent hover:border-slate-300 focus:outline-none w-full"
                  />
                </div>

                <div>
                  <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 block mb-0.5">Phone Number</span>
                  <input
                    type="text"
                    value={invoice.patientPhone}
                    onChange={e => setInvoice(prev => ({ ...prev, patientPhone: e.target.value }))}
                    placeholder="+91 Phone"
                    className="tabular-nums font-semibold text-slate-800 dark:text-zinc-200 bg-transparent border-b border-transparent hover:border-slate-300 focus:outline-none w-full"
                  />
                </div>

                <div>
                  <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 block mb-0.5">Age and Gender</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={invoice.patientAge}
                      onChange={e => setInvoice(prev => ({ ...prev, patientAge: e.target.value }))}
                      placeholder="Age"
                      className="font-semibold text-slate-800 dark:text-zinc-200 bg-transparent border-b border-transparent hover:border-slate-300 focus:outline-none w-10 tabular-nums"
                    />
                    <span>Yrs •</span>
                    <select
                      value={invoice.patientGender}
                      onChange={e => setInvoice(prev => ({ ...prev, patientGender: e.target.value as 'male' | 'female' | 'other' }))}
                      className="font-semibold text-slate-800 dark:text-zinc-200 bg-transparent border-b border-transparent hover:border-slate-300 focus:outline-none"
                    >
                      <option value="female" className="dark:bg-[#1C1C22]">Female</option>
                      <option value="male" className="dark:bg-[#1C1C22]">Male</option>
                      <option value="other" className="dark:bg-[#1C1C22]">Other</option>
                    </select>
                  </div>
                </div>

                <div>
                  <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 block mb-0.5">Payment VPA</span>
                  <input
                    type="text"
                    value={invoice.clinicUpiId}
                    onChange={e => setInvoice(prev => ({ ...prev, clinicUpiId: e.target.value }))}
                    placeholder="clinic@upi"
                    className="text-xs text-teal-700 dark:text-teal-400 bg-transparent border-b border-transparent hover:border-slate-300 focus:outline-none w-full"
                  />
                </div>
              </div>
            </div>

            {/* 3. Itemized Clinical Procedures Table */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
                  Itemized Treatments and Procedures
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

              <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/10">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-[#121216] text-xs font-semibold text-slate-500 dark:text-zinc-400 border-b border-slate-200/80 dark:border-white/10">
                      <th className="py-2.5 px-3 w-8 font-semibold">#</th>
                      <th className="py-2.5 px-3 font-semibold">Procedure Description</th>
                      <th className="py-2.5 px-3 w-32 font-semibold">FDI Tooth #</th>
                      <th className="py-2.5 px-3 w-24 text-right font-semibold">Fee (₹)</th>
                      <th className="py-2.5 px-3 w-20 text-right font-semibold">Disc (₹)</th>
                      <th className="py-2.5 px-3 w-24 text-right font-semibold">Amount (₹)</th>
                      <th className="py-2.5 px-2 w-8 print:hidden"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                    {invoice.items.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400 dark:text-zinc-500">
                          No procedures added yet. Pick procedures from the right catalog or click Add Line Item.
                        </td>
                      </tr>
                    ) : (
                      invoice.items.map((item, idx) => (
                        <tr key={item.id} className="hover:bg-slate-50/50 dark:hover:bg-[#24242B]/50">
                          <td className="py-2.5 px-3 tabular-nums text-slate-400">{idx + 1}</td>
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
                                <button
                                  key={t}
                                  type="button"
                                  onClick={() => handleToggleToothOnItem(item.id, t)}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 cursor-pointer"
                                  title="Click to remove tooth number"
                                >
                                  #{t}
                                </button>
                              ))}
                              <input
                                type="text"
                                placeholder="+Tooth"
                                onKeyDown={e => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    const val = parseInt((e.target as HTMLInputElement).value, 10);
                                    if (!isNaN(val)) {
                                      handleToggleToothOnItem(item.id, val);
                                      (e.target as HTMLInputElement).value = '';
                                    }
                                  }
                                }}
                                className="w-12 text-[10px] tabular-nums border-b border-dashed border-slate-300 dark:border-white/20 bg-transparent focus:outline-none print:hidden"
                              />
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <input
                              type="number"
                              value={item.unitPrice}
                              onChange={e => handleUpdateItem(item.id, 'unitPrice', parseFloat(e.target.value) || 0)}
                              className="w-20 tabular-nums text-right bg-transparent border-b border-transparent hover:border-slate-300 focus:outline-none"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <input
                              type="number"
                              value={item.discount}
                              onChange={e => handleUpdateItem(item.id, 'discount', parseFloat(e.target.value) || 0)}
                              className="w-16 tabular-nums text-right text-rose-600 dark:text-rose-400 bg-transparent border-b border-transparent hover:border-slate-300 focus:outline-none"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-bold text-slate-900 dark:text-white">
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
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 4. Total & UPI Payment Split */}
            <div className="flex flex-col sm:flex-row justify-between items-start gap-6 pt-4 border-t border-slate-200/80 dark:border-white/10">
              <div className="flex items-center gap-4 p-3 rounded-2xl bg-teal-50/60 dark:bg-teal-950/20 border border-teal-500/20 max-w-sm">
                {qrMatrix.length > 0 ? (
                  <div className="w-20 h-20 bg-white p-1 rounded-xl shadow-2xs border border-teal-100 shrink-0 flex items-center justify-center">
                    <svg viewBox={`0 0 ${qrMatrix.length} ${qrMatrix.length}`} className="w-full h-full">
                      {qrMatrix.map((row, r) =>
                        row.map((val, c) =>
                          val ? <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#121216" /> : null
                        )
                      )}
                    </svg>
                  </div>
                ) : (
                  <div className="w-20 h-20 rounded-xl border border-dashed border-teal-400/50 flex items-center justify-center shrink-0">
                    <QrCode className="w-6 h-6 text-teal-600/60" />
                  </div>
                )}

                <div className="text-xs space-y-1">
                  <div className="flex items-center gap-1 text-[11px] font-bold text-teal-800 dark:text-teal-300">
                    <QrCode className="w-3.5 h-3.5" />
                    <span>NPCI UPI Scan and Pay</span>
                  </div>
                  <p className="text-[10px] text-slate-600 dark:text-zinc-400 leading-snug">
                    {invoice.clinicUpiId ? `Payee VPA: ${invoice.clinicUpiId}` : 'Enter Payment VPA above to generate UPI QR'}
                  </p>
                  <div className="tabular-nums font-bold text-sm text-slate-900 dark:text-white">
                    ₹{grandTotal.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              <div className="w-full sm:w-64 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-500 dark:text-zinc-400">
                  <span>Subtotal</span>
                  <span className="tabular-nums font-medium">₹{subtotal.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between text-slate-500 dark:text-zinc-400">
                  <span>Healthcare GST (Exempt 0%)</span>
                  <span className="tabular-nums font-medium">₹0.00</span>
                </div>
                <div className="flex justify-between items-center text-rose-600 dark:text-rose-400">
                  <span>Additional Discount</span>
                  <div className="flex items-center gap-1">
                    <span>- ₹</span>
                    <input
                      type="number"
                      value={invoice.discountTotal}
                      onChange={e => setInvoice(prev => ({ ...prev, discountTotal: parseFloat(e.target.value) || 0 }))}
                      className="w-16 tabular-nums text-right bg-transparent border-b border-slate-300 dark:border-white/20 focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-white/10 text-sm font-bold text-slate-900 dark:text-white">
                  <span>Grand Total</span>
                  <span className="tabular-nums text-teal-700 dark:text-teal-400 text-base">
                    ₹{grandTotal.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            {/* 5. Post-Op Instructions & Optional Medication Notes */}
            <div className="pt-4 border-t border-slate-200/80 dark:border-white/10">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-200">
                  <Stethoscope className="w-3.5 h-3.5 text-teal-600" />
                  <span>Post-Operative Notes and Instructions</span>
                </div>
                <button
                  type="button"
                  onClick={handleAddPrescription}
                  className="text-xs font-semibold text-teal-600 hover:text-teal-700 flex items-center gap-1 cursor-pointer print:hidden"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Care Line</span>
                </button>
              </div>

              {invoice.prescriptions.length > 0 && (
                <div className="space-y-1.5 mb-3">
                  {invoice.prescriptions.map((rx, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 text-xs p-1.5 rounded-lg bg-slate-50 dark:bg-[#121216] border border-slate-200/50 dark:border-white/10"
                    >
                      <span className="tabular-nums text-slate-400 w-4">{idx + 1}.</span>
                      <input
                        type="text"
                        value={rx.medicineName}
                        onChange={e => {
                          const newRxs = [...invoice.prescriptions];
                          newRxs[idx].medicineName = e.target.value;
                          setInvoice(prev => ({ ...prev, prescriptions: newRxs }));
                        }}
                        placeholder="Medicine or Rinse"
                        className="flex-1 font-semibold text-slate-800 dark:text-zinc-200 bg-transparent border-b border-transparent focus:outline-none"
                      />
                      <input
                        type="text"
                        value={rx.dosage}
                        onChange={e => {
                          const newRxs = [...invoice.prescriptions];
                          newRxs[idx].dosage = e.target.value;
                          setInvoice(prev => ({ ...prev, prescriptions: newRxs }));
                        }}
                        placeholder="Dosage"
                        className="w-32 text-slate-600 dark:text-zinc-400 bg-transparent border-b border-transparent focus:outline-none"
                      />
                      <input
                        type="text"
                        value={rx.duration}
                        onChange={e => {
                          const newRxs = [...invoice.prescriptions];
                          newRxs[idx].duration = e.target.value;
                          setInvoice(prev => ({ ...prev, prescriptions: newRxs }));
                        }}
                        placeholder="Duration"
                        className="w-20 text-slate-600 dark:text-zinc-400 bg-transparent border-b border-transparent focus:outline-none"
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
              )}

              <textarea
                value={invoice.notes}
                onChange={e => setInvoice(prev => ({ ...prev, notes: e.target.value }))}
                placeholder="Post-operative clinical advice or billing notes..."
                rows={2}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-[#121216] focus:outline-none focus:border-teal-500 resize-none text-slate-700 dark:text-zinc-200"
              />
            </div>

            {/* 6. Signature Footers */}
            <div className="pt-8 flex justify-between items-end text-xs text-slate-500 dark:text-zinc-400 border-t border-slate-200/60 dark:border-white/10">
              <div>
                <p className="font-medium text-slate-700 dark:text-zinc-200">Thank you for visiting {invoice.clinicName}</p>
                {invoice.clinicPhone && (
                  <p className="text-[11px] text-slate-400 tabular-nums">Clinic Desk: {invoice.clinicPhone}</p>
                )}
              </div>
              <div className="text-right space-y-1">
                <div className="h-8 border-b border-dashed border-slate-400 dark:border-white/20 w-44 ml-auto" />
                <p className="font-bold text-slate-800 dark:text-zinc-200">{invoice.doctorName || 'Attending Dentist'}</p>
                <p className="text-[11px] text-slate-400">Authorized Clinical Signatory</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Live Procedure Speed Palette & Settlement Controls */}
      <div className="w-full xl:w-80 space-y-4 print:hidden">
        <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-xs text-slate-700 dark:text-zinc-200">
              Clinic Service Catalog {loadingDeps ? '(Loading)' : ''}
            </span>
            <span className="text-[11px] text-teal-600 dark:text-teal-400 font-semibold">
              {services.length} Services
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={serviceSearch}
                onChange={e => setServiceSearch(e.target.value)}
                placeholder="Search catalog..."
                className="w-full pl-7 pr-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-slate-900 dark:text-white outline-none"
              />
            </div>
            <input
              type="text"
              value={selectedToothTag}
              onChange={e => setSelectedToothTag(e.target.value)}
              placeholder="FDI #"
              className="w-16 px-2 py-1.5 text-xs tabular-nums font-bold rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-teal-700 dark:text-teal-300 text-center"
              title="Auto-tag tooth number(s) on add"
            />
          </div>

          <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
            {filteredServices.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400 dark:text-zinc-500">
                No active services found. Add procedures in Services & Pricing or use Add Line Item.
              </div>
            ) : (
              filteredServices.map(srv => (
                <button
                  key={srv._id}
                  type="button"
                  onClick={() => handleAddItem(srv.name, srv.price, srv.code || srv._id.slice(-6))}
                  className="w-full text-left p-2.5 rounded-xl border border-slate-200/60 dark:border-white/10 bg-slate-50/40 dark:bg-[#121216] hover:border-teal-500/50 hover:bg-teal-50/50 dark:hover:bg-[#24242B] transition flex items-center justify-between text-xs group cursor-pointer"
                >
                  <div className="truncate pr-2">
                    <span className="font-semibold text-slate-800 dark:text-zinc-200 group-hover:text-teal-700 dark:group-hover:text-teal-300 block truncate">
                      {srv.name}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {srv.category}{selectedToothTag ? ` • Tooth #${selectedToothTag}` : ''}
                    </span>
                  </div>
                  <span className="tabular-nums font-bold text-teal-700 dark:text-teal-400 shrink-0">
                    ₹{(srv.price || 0).toLocaleString('en-IN')}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Payment Collection & WhatsApp Dispatch Card */}
        <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
              Ledger Settlement and Dispatch
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setPaymentStatus('paid')}
              className={`py-1.5 rounded-xl font-semibold border cursor-pointer transition ${
                paymentStatus === 'paid'
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300'
              }`}
            >
              Collect Full Now
            </button>
            <button
              type="button"
              onClick={() => setPaymentStatus('pending')}
              className={`py-1.5 rounded-xl font-semibold border cursor-pointer transition ${
                paymentStatus === 'pending'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                  : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300'
              }`}
            >
              Save as Pending
            </button>
          </div>

          {paymentStatus === 'paid' && (
            <div className="space-y-2 text-xs">
              <select
                value={paymentMode}
                onChange={e => setPaymentMode(e.target.value as 'upi' | 'cash' | 'card')}
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-slate-900 dark:text-white"
              >
                <option value="upi">UPI Direct</option>
                <option value="cash">Cash</option>
                <option value="card">Card / POS</option>
              </select>
              <input
                type="text"
                value={transactionRef}
                onChange={e => setTransactionRef(e.target.value)}
                placeholder="UTR / Transaction Ref (optional)"
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-slate-900 dark:text-white tabular-nums"
              />
            </div>
          )}

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/60 dark:border-white/10 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-zinc-400">Payee VPA</span>
              <span className="font-semibold text-slate-800 dark:text-zinc-200">{invoice.clinicUpiId || 'Not set'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-zinc-400">Amount</span>
              <span className="tabular-nums font-bold text-teal-600 dark:text-teal-400">
                ₹{grandTotal.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveInvoice}
            disabled={isSaving}
            className="w-full py-2.5 px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? 'Saving to MongoDB...' : savedInvoice ? `Saved (${savedInvoice.invoiceNumber})` : 'Save Invoice to Ledger'}</span>
          </button>

          <button
            type="button"
            onClick={handleWhatsAppDispatch}
            disabled={isSendingWhatsApp}
            className="w-full py-2.5 px-3 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs cursor-pointer transition disabled:opacity-50"
          >
            <Share2 className="w-4 h-4" />
            <span>{isSendingWhatsApp ? 'Dispatching...' : 'Save and Send WhatsApp PDF'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default FreeInvoiceGenerator;
