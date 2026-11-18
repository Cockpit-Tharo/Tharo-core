'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  CreditCard,
  Share2,
  CheckCircle2,
  Printer,
  Plus,
  Trash2,
  Search,
  ArrowRight,
  ArrowLeft,
  ShoppingBag,
  User,
  ShieldCheck,
  FileText,
  Send,
  Copy,
  ExternalLink,
  RotateCcw,
  Check,
  Receipt,
  AlertCircle,
  Calendar,
  Link2,
  X
} from 'lucide-react';
import { Tenant } from '@/types';
import {
  DentalPatientEMR,
  DentalInvoice,
  DentalService,
  DentalStaff,
  DentalInvoiceInstallment
} from '@/types/dental';
import { generateUpiUri, generateQrMatrix } from '@/lib/qrCode';
import { apiClient } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';

interface PointOfSaleViewProps {
  tenant: Tenant | null;
  patients?: DentalPatientEMR[];
  services?: DentalService[];
  branchId?: string;
  onInvoiceCreated?: (invoice: DentalInvoice) => void;
  onNavigateToInvoices?: () => void;
}

interface CartItem {
  id: string;
  procedureCode: string;
  procedureName: string;
  toothNumbers: number[];
  unitPrice: number;
  discount: number;
  netAmount: number;
}

export const PointOfSaleView: React.FC<PointOfSaleViewProps> = ({
  tenant,
  patients: propPatients = [],
  services: propServices = [],
  branchId: propBranchId,
  onInvoiceCreated,
  onNavigateToInvoices
}) => {
  const { currentBranch, branches, selectedBranchId } = useBranch();
  const activeBranchId = propBranchId || selectedBranchId || currentBranch?.id || currentBranch?.branchId || '';
  const activeBranch = useMemo(
    () => branches.find(b => (b.id || b.branchId) === activeBranchId) || currentBranch || null,
    [branches, activeBranchId, currentBranch]
  );

  // Live Catalog, Staff & Patients
  const [patients, setPatients] = useState<DentalPatientEMR[]>(propPatients);
  const [services, setServices] = useState<DentalService[]>(propServices);
  const [doctors, setDoctors] = useState<DentalStaff[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  useEffect(() => {
    if (propPatients.length > 0) setPatients(propPatients);
  }, [propPatients]);

  useEffect(() => {
    if (propServices.length > 0) setServices(propServices);
  }, [propServices]);

  // Patient & Doctor Selection (empty by default, no dummy patient)
  const [patientSearch, setPatientSearch] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [doctorName, setDoctorName] = useState('');

  // Mobile Segmented POS Step
  const [mobileStep, setMobileStep] = useState<'cart' | 'pay'>('cart');

  // Empty Cart by default
  const [cartItems, setCartItems] = useState<CartItem[]>([]);

  // Billing discounts & notes
  const [discountTotal, setDiscountTotal] = useState<number>(0);
  const [clinicalNotes, setClinicalNotes] = useState('');

  // Payment Method
  const [paymentMode, setPaymentMode] = useState<'upi_qr' | 'gateway' | 'card' | 'cash'>('upi_qr');
  const [upiVpa, setUpiVpa] = useState<string>('');

  // Verification & Settlement State (no fake UTR prefill)
  const [transactionRef, setTransactionRef] = useState('');
  const [isVerified, setIsVerified] = useState(false);
  const [verifiedBy, setVerifiedBy] = useState('Reception Desk');
  const [verifiedAt, setVerifiedAt] = useState<string | null>(null);
  const [collectNowAmount, setCollectNowAmount] = useState<number | null>(null);

  // Cash Tender Calculator
  const [cashReceived, setCashReceived] = useState<number>(0);

  // EMI Installment Milestone Builder
  const [useInstallments, setUseInstallments] = useState(false);
  const [installments, setInstallments] = useState<Array<{
    title: string;
    amount: number;
    dueDate: string;
    status: 'pending' | 'paid' | 'overdue';
  }>>([]);

  // Payment Link & Capture State
  const [generatedPaymentLink, setGeneratedPaymentLink] = useState<string | null>(null);
  const [isGeneratingLink, setIsGeneratingLink] = useState(false);
  const [isCapturingDemo, setIsCapturingDemo] = useState(false);

  // Completed Invoice & Notices
  const [createdInvoice, setCreatedInvoice] = useState<DentalInvoice | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSendingWhatsApp, setIsSendingWhatsApp] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  // Category filter & custom entry
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [serviceSearch, setServiceSearch] = useState('');
  const [customProcedureName, setCustomProcedureName] = useState('');
  const [customProcedurePrice, setCustomProcedurePrice] = useState<number>(0);
  const [customToothNum, setCustomToothNum] = useState<string>('');

  // Load live services, doctors & patients
  useEffect(() => {
    let mounted = true;
    const loadPosDependencies = async () => {
      setLoadingCatalog(true);
      try {
        const qs = activeBranchId ? `?branchId=${encodeURIComponent(activeBranchId)}` : '';
        const [srvRes, staffRes, patRes] = await Promise.all([
          apiClient(`/api/dental/services${qs}`).catch(() => null),
          apiClient(`/api/dental/staff${qs}`).catch(() => null),
          propPatients.length === 0 ? apiClient(`/api/dental/patients${qs}`).catch(() => null) : Promise.resolve(null)
        ]);

        if (!mounted) return;

        if (srvRes?.services && Array.isArray(srvRes.services)) {
          setServices(srvRes.services.filter((s: DentalService) => s.isActive !== false));
        }

        if (staffRes?.staff && Array.isArray(staffRes.staff)) {
          const activeStaff: DentalStaff[] = staffRes.staff.filter(
            (s: DentalStaff) => s.accountStatus === 'Active'
          );
          const doctorList = activeStaff.filter((s) =>
            /doctor|dentist|surgeon|endodontist|orthodontist|prosthodontist|implant/i.test(
              `${s.roleName || ''} ${s.designation || ''} ${s.name || ''}`
            )
          );
          const listToUse = doctorList.length > 0 ? doctorList : activeStaff;
          setDoctors(listToUse);
          if (listToUse.length > 0 && !doctorId) {
            setDoctorId(listToUse[0].staffId || listToUse[0].id);
            setDoctorName(listToUse[0].name);
          }
        }

        if (patRes?.patients && Array.isArray(patRes.patients)) {
          setPatients(patRes.patients);
        }
      } finally {
        if (mounted) setLoadingCatalog(false);
      }
    };

    loadPosDependencies();
    return () => {
      mounted = false;
    };
  }, [activeBranchId]);

  // Sync VPA from branch or tenant
  useEffect(() => {
    const branchVpa =
      activeBranch?.upiVpa ||
      (tenant as unknown as { upiVpa?: string; paymentConnectors?: { upiDirect?: { vpa?: string } } })?.upiVpa ||
      (tenant as unknown as { paymentConnectors?: { upiDirect?: { vpa?: string } } })?.paymentConnectors?.upiDirect?.vpa ||
      '';
    setUpiVpa(branchVpa);
  }, [activeBranch, tenant]);

  // Calculations
  const subtotal = useMemo(() => {
    return cartItems.reduce((acc, item) => acc + item.netAmount, 0);
  }, [cartItems]);

  const grandTotal = useMemo(() => {
    return Math.max(0, subtotal - (discountTotal || 0));
  }, [subtotal, discountTotal]);

  const effectiveCollectAmount = useMemo(() => {
    if (collectNowAmount === null) return grandTotal;
    return Math.min(grandTotal, Math.max(0, collectNowAmount));
  }, [collectNowAmount, grandTotal]);

  const changeDue = useMemo(() => {
    return Math.max(0, cashReceived - effectiveCollectAmount);
  }, [cashReceived, effectiveCollectAmount]);

  const clinicTitle = activeBranch?.name || tenant?.name || 'Dental Clinic';

  const upiUri = useMemo(() => {
    if (!upiVpa.trim()) return '';
    return generateUpiUri({
      pa: upiVpa.trim(),
      pn: clinicTitle,
      am: effectiveCollectAmount || grandTotal,
      tn: `POS-${(patientName || 'Patient').replace(/\s+/g, '')}`
    });
  }, [upiVpa, clinicTitle, effectiveCollectAmount, grandTotal, patientName]);

  const qrMatrix = useMemo(() => {
    return upiUri ? generateQrMatrix(upiUri) : [];
  }, [upiUri]);

  const filteredPatients = useMemo(() => {
    if (!patientSearch.trim()) return patients.slice(0, 6);
    const q = patientSearch.toLowerCase();
    return patients
      .filter(p => p.name.toLowerCase().includes(q) || p.phone.includes(q))
      .slice(0, 8);
  }, [patients, patientSearch]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(services.map(s => s.category).filter(Boolean)));
    return ['All', ...unique];
  }, [services]);

  const visibleServices = useMemo(() => {
    return services.filter(s => {
      const catMatch = selectedCategory === 'All' || s.category === selectedCategory;
      const searchMatch =
        !serviceSearch.trim() ||
        s.name.toLowerCase().includes(serviceSearch.toLowerCase()) ||
        (s.code || '').toLowerCase().includes(serviceSearch.toLowerCase());
      return catMatch && searchMatch;
    });
  }, [services, selectedCategory, serviceSearch]);

  const handleSelectPatient = (p: DentalPatientEMR) => {
    setSelectedPatientId(p.customerId || p._id);
    setPatientName(p.name);
    setPatientPhone(p.phone);
    setPatientSearch('');
    setStatusNotice(null);
  };

  const parseToothInput = (raw: string): number[] => {
    return raw
      .split(',')
      .map(s => parseInt(s.trim(), 10))
      .filter(n => !isNaN(n) && n >= 11 && n <= 85);
  };

  const handleAddServiceItem = (srv: DentalService) => {
    const newItem: CartItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      procedureCode: srv.code || srv._id.slice(-6),
      procedureName: srv.name,
      toothNumbers: parseToothInput(customToothNum),
      unitPrice: srv.price,
      discount: 0,
      netAmount: srv.price
    };
    setCartItems(prev => [...prev, newItem]);
    setStatusNotice(null);
  };

  const handleAddCustomProcedure = () => {
    if (!customProcedureName.trim() || customProcedurePrice <= 0) {
      setStatusNotice({ type: 'error', message: 'Enter a valid procedure name and fee greater than zero.' });
      return;
    }
    const newItem: CartItem = {
      id: `custom-${Date.now()}`,
      procedureCode: 'CUSTOM',
      procedureName: customProcedureName.trim(),
      toothNumbers: parseToothInput(customToothNum),
      unitPrice: customProcedurePrice,
      discount: 0,
      netAmount: customProcedurePrice
    };
    setCartItems(prev => [...prev, newItem]);
    setCustomProcedureName('');
    setCustomProcedurePrice(0);
    setStatusNotice(null);
  };

  const handleRemoveCartItem = (id: string) => {
    setCartItems(prev => prev.filter(i => i.id !== id));
  };

  const handleUpdateItemDiscount = (id: string, discount: number) => {
    setCartItems(prev =>
      prev.map(item => {
        if (item.id !== id) return item;
        const safeDiscount = Math.min(item.unitPrice, Math.max(0, discount || 0));
        return {
          ...item,
          discount: safeDiscount,
          netAmount: Math.max(0, item.unitPrice - safeDiscount)
        };
      })
    );
  };

  // EMI Installment Milestone Builders
  const handleGenerateInstallmentPreset = (count: number) => {
    if (grandTotal <= 0) {
      setStatusNotice({ type: 'error', message: 'Add procedures to the cart before building an EMI schedule.' });
      return;
    }
    const perPart = Math.floor(grandTotal / count);
    const remainder = grandTotal - perPart * count;
    const rows = Array.from({ length: count }).map((_, idx) => {
      const due = new Date();
      due.setMonth(due.getMonth() + idx);
      return {
        title: idx === 0 ? 'Milestone 1 - Down Payment' : `EMI Installment ${idx + 1}`,
        amount: idx === 0 ? perPart + remainder : perPart,
        dueDate: due.toISOString().split('T')[0],
        status: 'pending' as const
      };
    });
    setUseInstallments(true);
    setInstallments(rows);
    setCollectNowAmount(rows[0].amount);
  };

  const handleAddInstallmentRow = () => {
    const due = new Date();
    due.setMonth(due.getMonth() + installments.length);
    setInstallments(prev => [
      ...prev,
      {
        title: `EMI Installment ${prev.length + 1}`,
        amount: 0,
        dueDate: due.toISOString().split('T')[0],
        status: 'pending'
      }
    ]);
  };

  const handleUpdateInstallment = (
    idx: number,
    field: 'title' | 'amount' | 'dueDate' | 'status',
    value: string | number
  ) => {
    setInstallments(prev =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  };

  const handleRemoveInstallment = (idx: number) => {
    setInstallments(prev => prev.filter((_, i) => i !== idx));
  };

  const buildInvoicePayload = (collectedAmount: number) => {
    const mappedMode =
      paymentMode === 'upi_qr'
        ? 'upi'
        : paymentMode === 'gateway'
        ? useInstallments
          ? 'emi'
          : 'card'
        : paymentMode;

    const payments =
      collectedAmount > 0
        ? [
            {
              amount: collectedAmount,
              mode: mappedMode,
              transactionRef: transactionRef.trim() || undefined
            }
          ]
        : [];

    const mappedInstallments: DentalInvoiceInstallment[] | undefined =
      useInstallments && installments.length > 0
        ? installments.map((inst, idx) => ({
            title: inst.title || `Installment ${idx + 1}`,
            amount: Number(inst.amount) || 0,
            dueDate: inst.dueDate,
            status: idx === 0 && collectedAmount >= inst.amount && inst.amount > 0 ? 'paid' : inst.status,
            paidAt: idx === 0 && collectedAmount >= inst.amount && inst.amount > 0 ? new Date().toISOString() : undefined,
            transactionRef:
              idx === 0 && collectedAmount >= inst.amount && transactionRef.trim()
                ? transactionRef.trim()
                : undefined
          }))
        : undefined;

    return {
      branchId: activeBranchId || undefined,
      customerId: selectedPatientId || undefined,
      patientName: patientName.trim(),
      patientPhone: patientPhone.trim(),
      doctorId: doctorId || doctors[0]?.staffId || doctors[0]?.id || undefined,
      doctorName: doctorName || doctors[0]?.name || 'Attending Dentist',
      lineItems: cartItems.map(c => ({
        procedureCode: c.procedureCode,
        description: c.procedureName,
        toothNumbers: c.toothNumbers,
        unitPrice: c.unitPrice,
        discount: c.discount,
        labCost: 0,
        netAmount: c.netAmount
      })),
      discountTotal,
      payments,
      installments: mappedInstallments,
      notes: clinicalNotes.trim() || undefined
    };
  };

  // Persist invoice and settle
  const handleVerifyAndSettle = async () => {
    if (!patientName.trim() || !patientPhone.trim()) {
      setStatusNotice({ type: 'error', message: 'Please select or enter a patient name and WhatsApp phone number.' });
      return;
    }

    if (cartItems.length === 0) {
      setStatusNotice({ type: 'error', message: 'Cart is empty. Add at least one procedure before checkout.' });
      return;
    }

    setIsSubmitting(true);
    setStatusNotice(null);

    try {
      const payload = buildInvoicePayload(effectiveCollectAmount);
      const data = await apiClient<{ invoice: DentalInvoice }>('/api/dental/invoices', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      const saved = data.invoice;
      setCreatedInvoice(saved);
      if (saved.paymentLinkUrl) {
        setGeneratedPaymentLink(saved.paymentLinkUrl);
      }
      setIsVerified(saved.status === 'paid' || saved.paidAmount > 0);
      setVerifiedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
      setMobileStep('pay');
      setStatusNotice({
        type: 'success',
        message: `Invoice ${saved.invoiceNumber} saved to database (${saved.status === 'paid' ? 'Paid in full' : `Collected ₹${saved.paidAmount.toLocaleString('en-IN')}`}).`
      });
      onInvoiceCreated?.(saved);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to save invoice. Please check connection and retry.';
      setStatusNotice({ type: 'error', message });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Generate Payment Link via backend
  const handleGeneratePaymentLink = async () => {
    if (!createdInvoice && (!patientName.trim() || !patientPhone.trim() || cartItems.length === 0)) {
      setStatusNotice({ type: 'error', message: 'Select a patient and add procedures before generating a payment link.' });
      return;
    }

    setIsGeneratingLink(true);
    setStatusNotice(null);

    try {
      let targetInvoice = createdInvoice;
      if (!targetInvoice) {
        const createRes = await apiClient<{ invoice: DentalInvoice }>('/api/dental/invoices', {
          method: 'POST',
          body: JSON.stringify(buildInvoicePayload(0))
        });
        targetInvoice = createRes.invoice;
        setCreatedInvoice(targetInvoice);
        onInvoiceCreated?.(targetInvoice);
      }

      const linkRes = await apiClient<{
        paymentLinkUrl?: string;
        shortUrl?: string;
        url?: string;
        invoice?: DentalInvoice;
      }>(`/api/dental/invoices/${targetInvoice._id}/payment-link`, {
        method: 'POST',
        body: JSON.stringify({
          amount: targetInvoice.pendingDue || grandTotal,
          upiVpa: upiVpa.trim() || undefined
        })
      });

      const url = linkRes.paymentLinkUrl || linkRes.shortUrl || linkRes.url || linkRes.invoice?.paymentLinkUrl || null;
      if (linkRes.invoice) {
        setCreatedInvoice(linkRes.invoice);
      }
      if (url) {
        setGeneratedPaymentLink(url);
        setStatusNotice({ type: 'success', message: `Payment link generated for ${targetInvoice.invoiceNumber}.` });
      } else {
        setStatusNotice({ type: 'error', message: 'Payment link endpoint responded without a URL.' });
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not generate payment link.';
      setStatusNotice({ type: 'error', message });
    } finally {
      setIsGeneratingLink(false);
    }
  };

  // Simulate / Confirm Capture via backend
  const handleDemoCapture = async () => {
    if (!createdInvoice) {
      setStatusNotice({ type: 'error', message: 'Create or generate a payment link for the invoice first.' });
      return;
    }

    setIsCapturingDemo(true);
    setStatusNotice(null);

    try {
      const res = await apiClient<{ invoice?: DentalInvoice; message?: string }>(
        `/api/dental/invoices/${createdInvoice._id}/demo-capture`,
        {
          method: 'POST',
          body: JSON.stringify({
            amount: createdInvoice.pendingDue || grandTotal,
            mode: paymentMode === 'upi_qr' ? 'upi' : paymentMode === 'gateway' ? 'card' : paymentMode,
            transactionRef: transactionRef.trim() || undefined
          })
        }
      );

      if (res.invoice) {
        setCreatedInvoice(res.invoice);
        onInvoiceCreated?.(res.invoice);
      }
      setIsVerified(true);
      setVerifiedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
      setStatusNotice({
        type: 'success',
        message: res.message || `Payment captured and ${createdInvoice.invoiceNumber} marked settled.`
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not confirm payment capture.';
      setStatusNotice({ type: 'error', message });
    } finally {
      setIsCapturingDemo(false);
    }
  };

  // 1-Click WhatsApp Invoice Dispatch via apiClient
  const handleSendWhatsAppInvoice = async () => {
    if (!createdInvoice) return;
    setIsSendingWhatsApp(true);
    setStatusNotice(null);

    try {
      const res = await apiClient<{ invoiceNumber?: string; pdfUrl?: string }>(
        `/api/dental/invoices/${createdInvoice._id}/send-whatsapp`,
        { method: 'POST' }
      );
      setStatusNotice({
        type: 'success',
        message: `Invoice ${res.invoiceNumber || createdInvoice.invoiceNumber} dispatched to ${createdInvoice.patientPhone} on WhatsApp.`
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to send invoice over WhatsApp.';
      setStatusNotice({ type: 'error', message });
    } finally {
      setIsSendingWhatsApp(false);
    }
  };

  const handleCopyLink = (text: string, label: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
    setCopyFeedback(label);
    setTimeout(() => setCopyFeedback(null), 2000);
  };

  const handleResetForNewSale = () => {
    setIsVerified(false);
    setCreatedInvoice(null);
    setVerifiedAt(null);
    setGeneratedPaymentLink(null);
    setStatusNotice(null);
    setMobileStep('cart');
    setTransactionRef('');
    setSelectedPatientId('');
    setPatientName('');
    setPatientPhone('');
    setClinicalNotes('');
    setDiscountTotal(0);
    setCashReceived(0);
    setCollectNowAmount(null);
    setUseInstallments(false);
    setInstallments([]);
    setCartItems([]);
  };

  const renderPatientSection = () => (
    <div className="p-4 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 shadow-2xs space-y-3">
      <div className="text-xs font-semibold text-slate-700 dark:text-zinc-200 flex items-center justify-between">
        <span className="flex items-center gap-1.5">
          <User className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
          <span>Patient and Treating Doctor</span>
        </span>
        {selectedPatientId && (
          <button
            type="button"
            onClick={() => {
              setSelectedPatientId('');
              setPatientName('');
              setPatientPhone('');
            }}
            className="text-[11px] text-teal-600 dark:text-teal-400 font-medium hover:underline cursor-pointer"
          >
            Clear Selection
          </button>
        )}
      </div>

      {/* Patient Autocomplete Search */}
      <div className="relative">
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 text-xs">
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <input
            type="text"
            placeholder="Search registered patient by name or phone..."
            value={patientSearch}
            onChange={e => setPatientSearch(e.target.value)}
            className="bg-transparent flex-1 outline-none text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
          />
        </div>

        {patientSearch.trim().length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-[#1C1C22] border border-slate-200 dark:border-white/10 rounded-xl shadow-lg z-20 max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-white/[0.06] text-xs">
            {filteredPatients.length === 0 ? (
              <div className="p-3 text-slate-400 text-center">No registered patients match search</div>
            ) : (
              filteredPatients.map(p => (
                <button
                  key={p._id}
                  type="button"
                  onClick={() => handleSelectPatient(p)}
                  className="w-full text-left p-2.5 hover:bg-slate-50 dark:hover:bg-[#24242B] transition cursor-pointer flex items-center justify-between"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">{p.name}</div>
                    <div className="text-[11px] text-slate-400 tabular-nums">{p.phone}</div>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {p.age ? `${p.age}y` : ''} {p.gender || ''}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Patient Inputs & Live Doctor Dropdown */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <div>
          <label className="text-slate-500 dark:text-zinc-400 text-[11px] block mb-1">Patient Name</label>
          <input
            type="text"
            value={patientName}
            onChange={e => setPatientName(e.target.value)}
            className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-slate-900 dark:text-white font-medium outline-none focus:border-teal-500"
            placeholder="Select or type patient name"
            required
          />
        </div>

        <div>
          <label className="text-slate-500 dark:text-zinc-400 text-[11px] block mb-1">WhatsApp Phone</label>
          <input
            type="text"
            value={patientPhone}
            onChange={e => setPatientPhone(e.target.value)}
            className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-slate-900 dark:text-white tabular-nums font-medium outline-none focus:border-teal-500"
            placeholder="+91 98765 43210"
            required
          />
        </div>

        <div>
          <label className="text-slate-500 dark:text-zinc-400 text-[11px] block mb-1">Treating Doctor</label>
          {doctors.length > 0 ? (
            <select
              value={doctorId}
              onChange={e => {
                setDoctorId(e.target.value);
                const doc = doctors.find(d => (d.staffId || d.id) === e.target.value);
                if (doc) setDoctorName(doc.name);
              }}
              className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-slate-900 dark:text-white font-medium outline-none focus:border-teal-500 cursor-pointer"
            >
              {doctors.map(doc => {
                const key = doc.staffId || doc.id;
                return (
                  <option key={key} value={key}>
                    {doc.name}{doc.designation ? ` (${doc.designation})` : ''}
                  </option>
                );
              })}
            </select>
          ) : (
            <input
              type="text"
              value={doctorName}
              onChange={e => setDoctorName(e.target.value)}
              placeholder="Attending doctor name"
              className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-slate-900 dark:text-white font-medium outline-none focus:border-teal-500"
            />
          )}
        </div>
      </div>
    </div>
  );

  const renderCatalogSection = () => (
    <div className="p-4 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 shadow-2xs space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
          Treatment Catalog {loadingCatalog ? '(Syncing)' : `(${services.length} Procedures)`}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={serviceSearch}
              onChange={e => setServiceSearch(e.target.value)}
              placeholder="Filter procedures..."
              className="pl-7 pr-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-[11px] text-slate-800 dark:text-zinc-200 outline-none w-36"
            />
          </div>
          <input
            type="text"
            value={customToothNum}
            onChange={e => setCustomToothNum(e.target.value)}
            placeholder="FDI # (e.g. 36)"
            className="w-24 px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-[11px] tabular-nums text-slate-800 dark:text-zinc-200 outline-none"
            title="Optional FDI tooth numbers applied to added procedures"
          />
        </div>
      </div>

      {/* Category Switcher */}
      <div className="flex items-center gap-1 overflow-x-auto scrollbar-none pb-0.5">
        {categories.map(cat => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
              selectedCategory === cat
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold shadow-2xs'
                : 'text-slate-500 hover:text-slate-800 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-[#24242B]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Procedure Tap Buttons Grid */}
      {visibleServices.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-400 dark:text-zinc-500">
          {loadingCatalog
            ? 'Loading clinic procedures...'
            : 'No procedures match the selected category. Add services in Services & Pricing or enter a custom line item below.'}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-60 overflow-y-auto pr-0.5">
          {visibleServices.map(item => (
            <button
              key={item._id}
              type="button"
              onClick={() => handleAddServiceItem(item)}
              className="p-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/40 dark:bg-[#121216] hover:border-teal-500 dark:hover:border-teal-400 hover:bg-teal-50/40 dark:hover:bg-[#24242B] text-left transition cursor-pointer group flex flex-col justify-between"
            >
              <div className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2 leading-tight group-hover:text-teal-700 dark:group-hover:text-teal-300">
                {item.name}
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px]">
                <span className="tabular-nums font-bold text-slate-800 dark:text-zinc-200">
                  ₹{(item.price || 0).toLocaleString('en-IN')}
                </span>
                <span className="text-[10px] text-teal-600 dark:text-teal-400 font-medium opacity-0 group-hover:opacity-100 transition">
                  + Add
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Custom Item Quick Inset */}
      <div className="pt-2 border-t border-slate-100 dark:border-white/[0.08] flex items-center gap-2">
        <input
          type="text"
          placeholder="Or enter custom procedure name..."
          value={customProcedureName}
          onChange={e => setCustomProcedureName(e.target.value)}
          className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-xs text-slate-900 dark:text-white outline-none"
        />
        <input
          type="number"
          placeholder="₹ Fee"
          value={customProcedurePrice || ''}
          onChange={e => setCustomProcedurePrice(Number(e.target.value))}
          className="w-24 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-xs tabular-nums text-slate-900 dark:text-white outline-none"
        />
        <button
          type="button"
          onClick={handleAddCustomProcedure}
          className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:bg-black dark:hover:bg-zinc-200 transition cursor-pointer shrink-0"
        >
          Add Custom
        </button>
      </div>
    </div>
  );

  const renderCartSection = () => (
    <div className="p-4 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 shadow-2xs space-y-3">
      <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-zinc-200">
        <span>Treatment Cart ({cartItems.length} {cartItems.length === 1 ? 'item' : 'items'})</span>
        <span className="tabular-nums text-slate-500 dark:text-zinc-400">
          Subtotal: ₹{subtotal.toLocaleString('en-IN')}
        </span>
      </div>

      {cartItems.length === 0 ? (
        <div className="py-8 text-center text-slate-400 dark:text-zinc-500 text-xs">
          Cart is empty. Select any procedure above to build the invoice.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
          {cartItems.map(item => (
            <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0 flex-1">
                <div className="font-medium text-slate-900 dark:text-white truncate">
                  {item.procedureName}
                </div>
                <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-400">
                  {item.toothNumbers.length > 0 && (
                    <span className="tabular-nums font-medium text-teal-600 dark:text-teal-400">
                      Tooth #{item.toothNumbers.join(', #')}
                    </span>
                  )}
                  <span className="tabular-nums">Rate: ₹{item.unitPrice.toLocaleString('en-IN')}</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[11px] text-slate-400">Disc:</span>
                <input
                  type="number"
                  value={item.discount || 0}
                  onChange={e => handleUpdateItemDiscount(item.id, Number(e.target.value))}
                  className="w-16 px-1.5 py-1 text-right text-xs tabular-nums rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-slate-900 dark:text-white"
                />
              </div>

              <div className="tabular-nums font-bold text-slate-900 dark:text-white text-xs w-20 text-right shrink-0">
                ₹{item.netAmount.toLocaleString('en-IN')}
              </div>

              <button
                type="button"
                onClick={() => handleRemoveCartItem(item.id)}
                className="p-1 text-slate-400 hover:text-rose-600 transition cursor-pointer shrink-0"
                title="Remove procedure"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Order Notes */}
      <div className="pt-2 border-t border-slate-100 dark:border-white/[0.08]">
        <input
          type="text"
          placeholder="Clinical notes / post-op instructions (printed on invoice)..."
          value={clinicalNotes}
          onChange={e => setClinicalNotes(e.target.value)}
          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-xs text-slate-900 dark:text-white outline-none"
        />
      </div>
    </div>
  );

  const renderPaymentAndVerificationSection = () => {
    const milestoneSum = installments.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);

    return (
      <div className="p-5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
            Total Payable
          </span>
          <span
            className={`text-xs font-semibold ${
              isVerified
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {createdInvoice
              ? createdInvoice.status === 'paid'
                ? 'Settled and Verified'
                : createdInvoice.status === 'partial'
                ? 'Partial Paid'
                : 'Pending Collection'
              : 'Awaiting Payment'}
          </span>
        </div>

        {/* Grand Total Big Display */}
        <div className="text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
          ₹{grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
        </div>

        {/* Breakdown */}
        <div className="space-y-1.5 text-xs text-slate-500 dark:text-zinc-400 pt-2 border-t border-slate-100 dark:border-white/[0.08]">
          <div className="flex justify-between">
            <span>Procedures Subtotal</span>
            <span className="tabular-nums text-slate-700 dark:text-zinc-200">₹{subtotal.toFixed(2)}</span>
          </div>
          <div className="flex justify-between items-center">
            <span>Special Clinic Discount</span>
            <div className="flex items-center gap-1">
              <span className="text-slate-400 tabular-nums">-₹</span>
              <input
                type="number"
                value={discountTotal}
                onChange={e => setDiscountTotal(Math.max(0, Number(e.target.value) || 0))}
                className="w-16 text-right px-1.5 py-0.5 rounded border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-xs tabular-nums text-slate-800 dark:text-zinc-200"
              />
            </div>
          </div>
          <div className="flex justify-between">
            <span>Healthcare GST (Notif. 12/2017)</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-medium">0% Exempt</span>
          </div>
        </div>

        {/* EMI Installment Milestone Builder */}
        <div className="pt-2 border-t border-slate-100 dark:border-white/[0.08] space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={useInstallments}
                onChange={e => {
                  const checked = e.target.checked;
                  setUseInstallments(checked);
                  if (checked && installments.length === 0 && grandTotal > 0) {
                    handleGenerateInstallmentPreset(2);
                  } else if (!checked) {
                    setCollectNowAmount(null);
                  }
                }}
                className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500"
              />
              <span>EMI / Installment Milestones</span>
            </label>

            {useInstallments && (
              <div className="flex items-center gap-1">
                {[2, 3, 4].map(n => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => handleGenerateInstallmentPreset(n)}
                    className="px-2 py-0.5 rounded-lg text-[11px] font-medium bg-slate-100 dark:bg-[#24242B] text-slate-700 dark:text-zinc-200 hover:bg-slate-200 dark:hover:bg-white/15 cursor-pointer"
                  >
                    {n}x
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleAddInstallmentRow}
                  className="px-2 py-0.5 rounded-lg text-[11px] font-medium bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 cursor-pointer"
                >
                  + Row
                </button>
              </div>
            )}
          </div>

          {useInstallments && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-2 text-xs">
              {installments.map((inst, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                  <input
                    type="text"
                    value={inst.title}
                    onChange={e => handleUpdateInstallment(idx, 'title', e.target.value)}
                    placeholder={`Installment ${idx + 1}`}
                    className="col-span-5 px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white text-[11px]"
                  />
                  <input
                    type="number"
                    value={inst.amount}
                    onChange={e => handleUpdateInstallment(idx, 'amount', Number(e.target.value) || 0)}
                    className="col-span-3 px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white text-[11px] text-right tabular-nums"
                  />
                  <input
                    type="date"
                    value={inst.dueDate}
                    onChange={e => handleUpdateInstallment(idx, 'dueDate', e.target.value)}
                    className="col-span-3 px-1.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white text-[11px] tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveInstallment(idx)}
                    className="col-span-1 flex justify-center text-slate-400 hover:text-rose-500 cursor-pointer"
                    title="Remove milestone"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/70 dark:border-white/[0.08] text-[11px]">
                <span className="text-slate-500 dark:text-zinc-400">
                  Schedule Sum: <strong className="tabular-nums text-slate-800 dark:text-zinc-200">₹{milestoneSum.toLocaleString('en-IN')}</strong>
                  {Math.abs(milestoneSum - grandTotal) > 0 && (
                    <span className="text-amber-600 dark:text-amber-400 ml-1">
                      (Diff ₹{Math.abs(grandTotal - milestoneSum).toLocaleString('en-IN')})
                    </span>
                  )}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500 dark:text-zinc-400">Collect Today:</span>
                  <input
                    type="number"
                    value={effectiveCollectAmount}
                    onChange={e => setCollectNowAmount(Math.max(0, Number(e.target.value) || 0))}
                    className="w-20 px-1.5 py-0.5 rounded border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-right tabular-nums text-slate-900 dark:text-white font-semibold"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Payment Mode Selector Tabs */}
        <div className="pt-2 border-t border-slate-100 dark:border-white/[0.08]">
          <label className="text-slate-500 dark:text-zinc-400 text-[11px] block mb-1.5 font-medium">
            Payment Method
          </label>
          <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10">
            {[
              { id: 'upi_qr', label: 'UPI QR' },
              { id: 'gateway', label: 'Pay Link' },
              { id: 'card', label: 'Card / POS' },
              { id: 'cash', label: 'Cash' }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPaymentMode(tab.id as typeof paymentMode)}
                className={`py-1.5 text-[11px] font-semibold rounded-lg transition cursor-pointer ${
                  paymentMode === tab.id
                    ? 'bg-white dark:bg-[#24242B] text-slate-900 dark:text-white shadow-2xs font-bold'
                    : 'text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* MODE 1: DYNAMIC UPI QR CODE */}
        {paymentMode === 'upi_qr' && (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-3 flex flex-col items-center text-center">
            <div className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
              Dynamic Clinic UPI QR
            </div>

            <div className="w-full text-left">
              <label className="text-[11px] text-slate-500 dark:text-zinc-400 block mb-1">
                Clinic UPI VPA ({activeBranch?.name || 'Active Branch'})
              </label>
              <input
                type="text"
                value={upiVpa}
                onChange={e => setUpiVpa(e.target.value)}
                placeholder="Enter clinic VPA (e.g. clinic@icici)"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-xs text-slate-900 dark:text-white outline-none focus:border-teal-500"
              />
            </div>

            {upiUri && qrMatrix.length > 0 ? (
              <>
                <div className="p-3 bg-white rounded-2xl shadow-sm border border-slate-200 inline-block">
                  <svg
                    width="150"
                    height="150"
                    viewBox={`0 0 ${qrMatrix.length} ${qrMatrix.length}`}
                    className="shape-rendering-crispEdges"
                  >
                    {qrMatrix.map((row, rIdx) =>
                      row.map((cell, cIdx) =>
                        cell ? (
                          <rect key={`${rIdx}-${cIdx}`} x={cIdx} y={rIdx} width="1" height="1" fill="#111827" />
                        ) : null
                      )
                    )}
                  </svg>
                </div>

                <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                  Payee: <strong className="text-slate-800 dark:text-zinc-200">{upiVpa}</strong> • ₹{effectiveCollectAmount.toLocaleString('en-IN')}
                </div>

                <button
                  type="button"
                  onClick={() => handleCopyLink(upiUri, 'upi')}
                  className="text-[11px] text-teal-600 dark:text-teal-400 font-medium hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>{copyFeedback === 'upi' ? 'Copied UPI Intent' : 'Copy UPI Intent URI'}</span>
                </button>
              </>
            ) : (
              <div className="py-4 text-xs text-slate-400 dark:text-zinc-500">
                Configure a Clinic UPI VPA above or in Branch Settings to render the live QR code.
              </div>
            )}
          </div>
        )}

        {/* MODE 2: PAYMENT GATEWAY LINK & DEMO CAPTURE */}
        {paymentMode === 'gateway' && (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
                Hosted Payment Link and Capture
              </span>
              <Link2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            </div>

            <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
              Generate a persisted payment link for this invoice, share it with the patient, or confirm capture once paid.
            </p>

            {generatedPaymentLink && (
              <div className="p-2.5 rounded-lg bg-white dark:bg-[#1C1C22] border border-slate-200 dark:border-white/10 text-xs text-slate-700 dark:text-zinc-200 break-all select-all">
                {generatedPaymentLink}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleGeneratePaymentLink}
                disabled={isGeneratingLink || cartItems.length === 0}
                className="flex-1 py-2 px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:bg-black dark:hover:bg-zinc-200 transition cursor-pointer disabled:opacity-40 flex items-center justify-center gap-1.5"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>{isGeneratingLink ? 'Generating...' : 'Generate Payment Link'}</span>
              </button>

              {generatedPaymentLink && (
                <>
                  <button
                    type="button"
                    onClick={() => handleCopyLink(generatedPaymentLink, 'gateway')}
                    className="py-2 px-3 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-[#24242B] transition cursor-pointer flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copyFeedback === 'gateway' ? 'Copied' : 'Copy'}</span>
                  </button>
                  <a
                    href={generatedPaymentLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2 px-3 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-[#24242B] transition flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open</span>
                  </a>
                </>
              )}
            </div>

            {createdInvoice && createdInvoice.pendingDue > 0 && (
              <button
                type="button"
                onClick={handleDemoCapture}
                disabled={isCapturingDemo}
                className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isCapturingDemo ? 'Confirming Capture...' : 'Simulate / Confirm Capture'}</span>
              </button>
            )}
          </div>
        )}

        {/* MODE 3: CARD TERMINAL */}
        {paymentMode === 'card' && (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-2.5 text-xs">
            <div className="font-semibold text-slate-700 dark:text-zinc-200">
              Card Terminal (EDC POS)
            </div>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Swipe or tap the patient card on the desk EDC machine, then enter the terminal RRN or Auth code.
            </p>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Terminal RRN / Auth Code</label>
              <input
                type="text"
                placeholder="Enter card terminal reference"
                value={transactionRef}
                onChange={e => setTransactionRef(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white tabular-nums"
              />
            </div>
          </div>
        )}

        {/* MODE 4: CASH TENDER CALCULATOR */}
        {paymentMode === 'cash' && (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-2.5 text-xs">
            <div className="font-semibold text-slate-700 dark:text-zinc-200">
              Cash Payment and Tender Calculator
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Cash Received (₹)</label>
                <input
                  type="number"
                  value={cashReceived || ''}
                  onChange={e => setCashReceived(Number(e.target.value) || 0)}
                  placeholder="0"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white tabular-nums font-bold"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Change Return</label>
                <div className="px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 tabular-nums font-bold">
                  ₹{changeDue.toFixed(2)}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* VERIFICATION SECTION */}
        <div className="pt-3 border-t border-slate-100 dark:border-white/[0.08] space-y-2.5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-zinc-200">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
              <span>Payment Verification</span>
            </span>
            {verifiedAt && (
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium tabular-nums">
                Recorded at {verifiedAt}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div>
              <label className="text-slate-400 text-[11px] block mb-1">UTR / Transaction Ref</label>
              <input
                type="text"
                disabled={Boolean(createdInvoice && createdInvoice.status === 'paid')}
                value={transactionRef}
                onChange={e => setTransactionRef(e.target.value)}
                placeholder="Enter UTR or receipt ref"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-slate-900 dark:text-white tabular-nums text-xs outline-none disabled:opacity-60"
              />
            </div>
            <div>
              <label className="text-slate-400 text-[11px] block mb-1">Verified By</label>
              <input
                type="text"
                disabled={Boolean(createdInvoice && createdInvoice.status === 'paid')}
                value={verifiedBy}
                onChange={e => setVerifiedBy(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-slate-900 dark:text-white text-xs outline-none disabled:opacity-60"
              />
            </div>
          </div>

          {!createdInvoice ? (
            <button
              type="button"
              onClick={handleVerifyAndSettle}
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition shadow-xs cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {isSubmitting
                  ? 'Saving Invoice...'
                  : effectiveCollectAmount < grandTotal
                  ? `Save Invoice & Collect ₹${effectiveCollectAmount.toLocaleString('en-IN')}`
                  : 'Verify & Settle Payment'}
              </span>
            </button>
          ) : (
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-between text-xs text-emerald-800 dark:text-emerald-300">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <div className="font-bold">
                    {createdInvoice.status === 'paid' ? 'Payment Verified and Settled' : 'Invoice Saved'}
                  </div>
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {createdInvoice.invoiceNumber}
                    {transactionRef ? ` • Ref: ${transactionRef}` : ''}
                  </div>
                </div>
              </div>
              <span className="text-[11px] font-bold tabular-nums">
                Paid ₹{(createdInvoice.paidAmount || 0).toLocaleString('en-IN')}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderInvoiceReceiptSection = () => {
    if (!createdInvoice) return null;
    return (
      <div className="p-5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 shadow-2xs space-y-3.5 animate-in fade-in duration-200">
        <div className="flex items-center justify-between">
          <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Receipt className="w-3.5 h-3.5 text-slate-500" />
            <span>Generated Invoice</span>
          </div>
          <span className="tabular-nums text-xs font-bold text-slate-700 dark:text-zinc-200">
            {createdInvoice.invoiceNumber}
          </span>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] text-xs space-y-1.5">
          <div className="flex justify-between text-slate-600 dark:text-zinc-400">
            <span>Patient</span>
            <span className="text-slate-900 dark:text-white font-semibold">{createdInvoice.patientName}</span>
          </div>
          <div className="flex justify-between text-slate-600 dark:text-zinc-400">
            <span>Phone</span>
            <span className="tabular-nums">{createdInvoice.patientPhone}</span>
          </div>
          <div className="flex justify-between text-slate-600 dark:text-zinc-400">
            <span>Doctor</span>
            <span>{createdInvoice.doctorName}</span>
          </div>
          <div className="flex justify-between text-slate-600 dark:text-zinc-400 pt-1 border-t border-slate-200 dark:border-white/[0.08]">
            <span>Grand Total / Paid</span>
            <span className="font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              ₹{createdInvoice.grandTotal.toFixed(2)} / ₹{createdInvoice.paidAmount.toFixed(2)}
            </span>
          </div>
          {createdInvoice.pendingDue > 0 && (
            <div className="flex justify-between text-amber-600 dark:text-amber-400">
              <span>Pending Due</span>
              <span className="font-bold tabular-nums">₹{createdInvoice.pendingDue.toFixed(2)}</span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleSendWhatsAppInvoice}
          disabled={isSendingWhatsApp}
          className="w-full py-2.5 px-4 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-bold transition shadow-xs cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{isSendingWhatsApp ? 'Sending via WhatsApp...' : 'Send Invoice on WhatsApp'}</span>
        </button>

        <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
          <button
            type="button"
            onClick={() => window.print()}
            className="py-1.5 px-3 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 font-semibold transition cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Bill</span>
          </button>

          <button
            type="button"
            onClick={handleResetForNewSale}
            className="py-1.5 px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold hover:bg-black dark:hover:bg-zinc-200 transition cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Next Patient</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-50/50 dark:bg-[#121216] select-none overflow-hidden font-sans">
      {/* POS HEADER */}
      <div className="px-4 sm:px-6 md:px-8 py-3.5 shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/60 dark:border-white/10 bg-white/80 dark:bg-[#121216]/90 backdrop-blur-md">
        <div>
          <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            Point of Sale
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Checkout, EMI schedules, dynamic UPI and payment links for {clinicTitle}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onNavigateToInvoices && (
            <button
              type="button"
              onClick={onNavigateToInvoices}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-[#24242B] transition cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
              <span className="hidden sm:inline">Invoices Ledger</span>
              <span className="sm:hidden">Ledger</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleResetForNewSale}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-[#24242B] transition cursor-pointer"
            title="Clear and start next patient sale"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
            <span>New Sale</span>
          </button>
        </div>
      </div>

      {/* Inline Status / Error Notice */}
      {statusNotice && (
        <div className="px-4 sm:px-6 md:px-8 pt-3 shrink-0">
          <div
            role={statusNotice.type === 'error' ? 'alert' : 'status'}
            className={`max-w-7xl mx-auto p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
              statusNotice.type === 'error'
                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200'
                : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {statusNotice.type === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <Check className="w-4 h-4 shrink-0" />
              )}
              <span className="font-medium">{statusNotice.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
              aria-label="Dismiss notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* RESPONSIVE CHECKOUT TERMINAL */}
      <div className="flex-1 p-3 sm:p-4 md:p-6 overflow-y-auto">
        <div className="hidden lg:grid lg:grid-cols-12 gap-5 max-w-7xl mx-auto">
          <div className="lg:col-span-7 space-y-4">
            {renderPatientSection()}
            {renderCatalogSection()}
            {renderCartSection()}
          </div>

          <div className="lg:col-span-5 space-y-4">
            {renderPaymentAndVerificationSection()}
            {renderInvoiceReceiptSection()}
          </div>
        </div>

        {/* MOBILE POS */}
        <div className="lg:hidden flex flex-col space-y-3.5 max-w-lg mx-auto pb-24">
          <div className="sticky top-0 z-20 bg-white/95 dark:bg-[#1C1C22]/95 backdrop-blur-md p-1 rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-xs flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMobileStep('cart')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                mobileStep === 'cart'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900 dark:text-zinc-400'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>1. Cart ({cartItems.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileStep('pay')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                mobileStep === 'pay'
                  ? 'bg-teal-600 text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900 dark:text-zinc-400'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span className="tabular-nums">2. Collect (₹{grandTotal.toLocaleString('en-IN')})</span>
            </button>
          </div>

          {mobileStep === 'cart' && (
            <div className="space-y-3.5">
              {renderPatientSection()}
              {renderCatalogSection()}
              {renderCartSection()}

              <div className="fixed bottom-16 inset-x-3 z-30 lg:hidden bg-white/95 dark:bg-[#1C1C22]/95 backdrop-blur-md p-3.5 rounded-2xl border border-slate-200/90 dark:border-white/10 shadow-2xl flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400 font-medium">
                    Total Due ({cartItems.length} {cartItems.length === 1 ? 'item' : 'items'})
                  </div>
                  <div className="text-base font-bold tabular-nums text-slate-900 dark:text-white leading-tight">
                    ₹{grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileStep('pay')}
                  className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Proceed to Pay</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {mobileStep === 'pay' && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() => setMobileStep('cart')}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-[#24242B] transition cursor-pointer shadow-2xs"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Cart ({cartItems.length})</span>
                </button>
                <span className="text-xs tabular-nums font-bold text-teal-600 dark:text-teal-400">
                  {cartItems.length} {cartItems.length === 1 ? 'item' : 'items'}
                </span>
              </div>

              {renderPaymentAndVerificationSection()}
              {renderInvoiceReceiptSection()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PointOfSaleView;
