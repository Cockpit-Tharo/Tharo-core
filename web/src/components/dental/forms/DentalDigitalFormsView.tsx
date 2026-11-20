'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Image from 'next/image';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { Tenant } from '@/types';
import { DentalConsentForm, DentalPatientEMR } from '@/types/dental';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import {
  SHEET_SPRING,
  DENTAL_INPUT_CLASS,
  DENTAL_CHECKBOX_CLASS,
  DENTAL_ROW_CTA_CLASS,
  downloadCsvFile,
  useEscapeKey,
  printDentalDocument
} from '@/components/dental/shared/DentalMotionAndUI';
import { DentalSelect } from '@/components/dental/shared/DentalSelect';
import { DentalSplitInspector } from '@/components/dental/shared/DentalInspectorContext';
import {
  DentalActionMenu,
  DentalActionMenuItem
} from '@/components/dental/shared/DentalActionPopover';
import {
  Plus,
  Search,
  CheckCircle2,
  Clock,
  X,
  RefreshCw,
  Printer,
  User,
  PenTool,
  RotateCcw,
  ShieldCheck,
  Copy,
  ExternalLink,
  AlertCircle,
  MessageCircle,
  Download,
  Pencil,
  Trash2,
  Eye
} from 'lucide-react';

interface DentalDigitalFormsViewProps {
  tenant?: Tenant | null;
  isDarkMode?: boolean;
  branchId?: string;
  patients?: DentalPatientEMR[];
  activePatient?: {
    customerId: string;
    patientName: string;
    patientPhone: string;
    doctorName?: string;
  } | null;
  onOpenWhatsApp?: (patient: {
    customerId?: string;
    name: string;
    phone: string;
  }) => void;
}

type FormInspectorMode = 'create' | 'edit' | 'view' | null;

const FORM_TEMPLATES = [
  {
    type: 'rct_consent',
    label: 'Root Canal Treatment (RCT) Consent',
    defaultTitle: 'Informed Consent for Root Canal Treatment (RCT)',
    defaultContent:
      'I hereby authorize my attending dentist to perform Single-Sitting Endodontic Therapy (Root Canal Treatment). The procedure, benefits, and foreseeable risks including transient post-operative tenderness, instrument separation, and the necessity of a protective crown following therapy have been explained to me in detail.'
  },
  {
    type: 'surgical_extraction',
    label: 'Surgical Extraction / Wisdom Tooth Consent',
    defaultTitle: 'Informed Consent for Wisdom Tooth Surgical Disimpaction',
    defaultContent:
      'I consent to the surgical removal of the indicated impacted tooth under local anesthesia. Foreseeable surgical risks including post-operative swelling, trismus (limited mouth opening), dry socket, and temporary nerve paresthesia have been explained to me.'
  },
  {
    type: 'implant_consent',
    label: 'Dental Implant Surgery Consent',
    defaultTitle: 'Informed Consent for Titanium Dental Implant Placement',
    defaultContent:
      'I authorize the surgical placement of a biocompatible titanium dental implant fixture in the alveolar bone. I understand that smoking, poor oral hygiene, and systemic unmanaged conditions can compromise osseointegration.'
  },
  {
    type: 'ortho_agreement',
    label: 'Clear Aligners & Ortho Agreement',
    defaultTitle: 'Clear Aligners Protocol & Patient Compliance Agreement',
    defaultContent:
      'I acknowledge that successful tooth alignment requires wearing the aligner trays for a minimum of 20-22 hours every day, removing them strictly for meals and brushing.'
  },
  {
    type: 'general_intake',
    label: 'Medical History & Systemic Intake',
    defaultTitle: 'Patient General Medical Health & Allergies Declaration',
    defaultContent:
      'I certify that the medical history given is complete and accurate. I have disclosed any cardiovascular conditions, diabetes, bleeding tendencies, pregnancy, and drug allergies.'
  }
];

function formatFormStatus(status: string): string {
  switch (status) {
    case 'signed':
      return 'Signed';
    case 'declined':
      return 'Declined';
    case 'pending_signature':
    default:
      return 'Pending Signature';
  }
}

export const DentalDigitalFormsView: React.FC<DentalDigitalFormsViewProps> = ({
  tenant,
  branchId: propBranchId,
  patients: propPatients,
  activePatient,
  onOpenWhatsApp
}) => {
  const { selectedBranchId, branches, staff } = useBranch();
  const activeBranchId = propBranchId || selectedBranchId || 'branch_calicut';

  const branchDoctors = staff.filter(
    s => activeBranchId === 'all' || s.branchId === activeBranchId || s.branchId === 'all'
  );

  const [forms, setForms] = useState<DentalConsentForm[]>([]);
  const [fetchedPatients, setFetchedPatients] = useState<DentalPatientEMR[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('All');

  const patients = propPatients && propPatients.length > 0 ? propPatients : fetchedPatients;

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => {
      setNotice(prev => (prev?.text === text ? null : prev));
    }, 3800);
  }, []);

  // Inspector & Signature Modal State
  const [inspectorMode, setInspectorMode] = useState<FormInspectorMode>(null);
  const [editingForm, setEditingForm] = useState<DentalConsentForm | null>(null);
  const [viewingForm, setViewingForm] = useState<DentalConsentForm | null>(null);
  const [isSignModalOpen, setIsSignModalOpen] = useState(false);
  const [signingForm, setSigningForm] = useState<DentalConsentForm | null>(null);
  const [confirmDeleteInView, setConfirmDeleteInView] = useState(false);
  const [deletingFormId, setDeletingFormId] = useState<string | null>(null);

  const [newFormData, setNewFormData] = useState({
    patientName: '',
    patientPhone: '',
    formType: 'rct_consent',
    title: FORM_TEMPLATES[0].defaultTitle,
    doctorName: '',
    content: FORM_TEMPLATES[0].defaultContent,
    sendWhatsApp: true
  });
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Canvas Signature Pad
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  useEscapeKey(() => setIsSignModalOpen(false), isSignModalOpen);

  const fetchForms = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient(
        `/api/dental/forms?branchId=${encodeURIComponent(activeBranchId)}`
      );
      if (res && Array.isArray(res.forms)) {
        setForms(res.forms);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not fetch digital consent forms';
      showNotice('error', msg);
    } finally {
      setLoading(false);
    }
  }, [activeBranchId, showNotice]);

  const fetchBranchPatients = useCallback(async () => {
    if (propPatients && propPatients.length > 0) return;
    try {
      const res = await apiClient(
        `/api/dental/patients?branchId=${encodeURIComponent(activeBranchId)}`
      );
      if (res && Array.isArray(res.patients)) {
        setFetchedPatients(res.patients);
      }
    } catch {
      // Allow manual entry cleanly
    }
  }, [activeBranchId, propPatients]);

  useEffect(() => {
    let active = true;
    apiClient(`/api/dental/forms?branchId=${encodeURIComponent(activeBranchId)}`)
      .then(res => {
        if (active && res && Array.isArray(res.forms)) {
          setForms(res.forms);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          const msg = err instanceof Error ? err.message : 'Could not fetch digital consent forms';
          showNotice('error', msg);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    if (!propPatients || propPatients.length === 0) {
      apiClient(`/api/dental/patients?branchId=${encodeURIComponent(activeBranchId)}`)
        .then(res => {
          if (active && res && Array.isArray(res.patients)) {
            setFetchedPatients(res.patients);
          }
        })
        .catch(() => {
          // Allow manual entry cleanly
        });
    }

    return () => {
      active = false;
    };
  }, [activeBranchId, propPatients, showNotice]);

  const getPublicSigningUrl = (formId: string): string => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/consent/${formId}`;
  };

  const handleCopySigningLink = async (form: DentalConsentForm) => {
    const url = getPublicSigningUrl(form._id);
    try {
      await navigator.clipboard.writeText(url);
      showNotice('success', `Copied signing link for ${form.patientName}`);
    } catch {
      showNotice('error', `Signing link: ${url}`);
    }
  };

  const handleOpenWhatsAppShare = async (form: DentalConsentForm) => {
    const signUrl = getPublicSigningUrl(form._id);
    try {
      const res = await apiClient<{
        success?: boolean;
        form?: DentalConsentForm;
        dispatchedLive?: boolean;
      }>(`/api/dental/forms/${form._id}/send-whatsapp`, {
        method: 'POST'
      });

      if (res?.form) {
        setForms(prev => prev.map(f => (f._id === res.form?._id ? res.form : f)));
      }
      await navigator.clipboard?.writeText(signUrl).catch(() => {});
      showNotice(
        'success',
        res?.dispatchedLive
          ? `Sent WhatsApp consent link to ${form.patientName}`
          : `Queued consent link for ${form.patientName} (link copied: /consent/${form._id})`
      );
      return;
    } catch {
      if (onOpenWhatsApp) {
        await navigator.clipboard?.writeText(signUrl).catch(() => {});
        showNotice('success', `Opened WhatsApp chat for ${form.patientName} (signing link copied)`);
        onOpenWhatsApp({
          customerId: form.patientId,
          name: form.patientName,
          phone: form.patientPhone
        });
        return;
      }

      const cleanPhone = (form.patientPhone || '').replace(/[^0-9]/g, '');
      const clinicLabel = tenant?.name || 'our dental clinic';
      const text = encodeURIComponent(
        `Hello ${form.patientName}, please review and digitally sign your ${form.title} for ${clinicLabel}: ${signUrl}`
      );
      window.open(`https://wa.me/${cleanPhone}?text=${text}`, '_blank', 'noopener,noreferrer');
    }
  };

  const handleOpenAddModal = () => {
    fetchBranchPatients();
    const defaultDoc = activePatient?.doctorName || branchDoctors[0]?.name || '';
    setEditingForm(null);
    setViewingForm(null);
    setConfirmDeleteInView(false);
    setSelectedPatientId(activePatient?.customerId || '');
    setNewFormData({
      patientName: activePatient?.patientName || '',
      patientPhone: activePatient?.patientPhone || '',
      formType: FORM_TEMPLATES[0].type,
      title: FORM_TEMPLATES[0].defaultTitle,
      doctorName: defaultDoc,
      content: FORM_TEMPLATES[0].defaultContent,
      sendWhatsApp: true
    });
    setInspectorMode('create');
  };

  const handleOpenEditModal = (form: DentalConsentForm) => {
    setViewingForm(null);
    setConfirmDeleteInView(false);
    setEditingForm(form);
    setSelectedPatientId(form.patientId || '');
    setNewFormData({
      patientName: form.patientName || '',
      patientPhone: form.patientPhone || '',
      formType: form.formType || FORM_TEMPLATES[0].type,
      title: form.title || FORM_TEMPLATES[0].defaultTitle,
      doctorName: form.doctorName || branchDoctors[0]?.name || '',
      content: form.content || FORM_TEMPLATES[0].defaultContent,
      sendWhatsApp: Boolean(form.dispatchedViaWhatsApp)
    });
    setInspectorMode('edit');
  };

  const handleOpenViewInspector = (form: DentalConsentForm) => {
    setEditingForm(null);
    setConfirmDeleteInView(false);
    setViewingForm(form);
    setInspectorMode('view');
  };

  const handleSelectPatient = (customerId: string) => {
    setSelectedPatientId(customerId);
    if (!customerId) return;
    const pat = patients.find(p => (p._id || p.customerId) === customerId);
    if (!pat) return;
    setNewFormData(prev => ({
      ...prev,
      patientName: pat.name || '',
      patientPhone: pat.phone || ''
    }));
  };

  const handleTemplateChange = (type: string) => {
    const tmpl = FORM_TEMPLATES.find(t => t.type === type) || FORM_TEMPLATES[0];
    setNewFormData(prev => ({
      ...prev,
      formType: type,
      title: tmpl.defaultTitle,
      content: tmpl.defaultContent
    }));
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFormData.patientName.trim()) {
      showNotice('error', 'Patient name is required');
      return;
    }

    const writeBranchId =
      activeBranchId !== 'all'
        ? activeBranchId
        : branches[0]?.id || branches[0]?.branchId || 'branch_calicut';

    setIsSubmitting(true);
    try {
      if (inspectorMode === 'edit' && editingForm) {
        const res = await apiClient(`/api/dental/forms/${editingForm._id}`, {
          method: 'PUT',
          body: JSON.stringify({
            patientName: newFormData.patientName.trim(),
            patientPhone: newFormData.patientPhone.trim(),
            formType: newFormData.formType,
            title: newFormData.title.trim(),
            doctorName:
              newFormData.doctorName.trim() || branchDoctors[0]?.name || 'Attending Dentist',
            content: newFormData.content.trim()
          })
        });
        const updatedForm: DentalConsentForm | undefined = res?.form;
        if (updatedForm) {
          setForms(prev => prev.map(f => (f._id === updatedForm._id ? updatedForm : f)));
          setViewingForm(updatedForm);
          setEditingForm(null);
          setInspectorMode('view');
        } else {
          setInspectorMode(null);
          setEditingForm(null);
          fetchForms();
        }
        showNotice('success', `Updated consent form for ${newFormData.patientName.trim()}`);
      } else {
        const res = await apiClient('/api/dental/forms', {
          method: 'POST',
          body: JSON.stringify({
            ...newFormData,
            branchId: writeBranchId,
            patientName: newFormData.patientName.trim(),
            patientPhone: newFormData.patientPhone.trim(),
            doctorName:
              newFormData.doctorName.trim() || branchDoctors[0]?.name || 'Attending Dentist'
          })
        });
        setInspectorMode(null);
        const createdId = res?.form?._id;
        showNotice(
          'success',
          createdId
            ? `Consent form created for ${newFormData.patientName.trim()} (/consent/${createdId})`
            : `Consent form created for ${newFormData.patientName.trim()}`
        );
        fetchForms();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not save consent form';
      showNotice('error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteForm = async (form: DentalConsentForm) => {
    setDeletingFormId(form._id);
    try {
      await apiClient(`/api/dental/forms/${form._id}`, { method: 'DELETE' });
      setForms(prev => prev.filter(f => f._id !== form._id));
      if (viewingForm?._id === form._id) {
        setViewingForm(null);
        setInspectorMode(null);
      }
      if (editingForm?._id === form._id) {
        setEditingForm(null);
        setInspectorMode(null);
      }
      setConfirmDeleteInView(false);
      showNotice('success', `Deleted consent form for ${form.patientName}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not delete consent form';
      showNotice('error', msg);
    } finally {
      setDeletingFormId(null);
    }
  };

  // Canvas Drawing Logic with responsive CSS pixel-to-buffer scaling
  const getCanvasPoint = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>,
    canvas: HTMLCanvasElement
  ) => {
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  };

  const startDrawing = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    setIsDrawing(true);
    setHasDrawn(true);
    const { x, y } = getCanvasPoint(e, canvas);

    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0d9488';
  };

  const draw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getCanvasPoint(e, canvas);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleOpenSignModal = (form: DentalConsentForm) => {
    setSigningForm(form);
    setIsSignModalOpen(true);
    setHasDrawn(false);
    setTimeout(() => {
      clearCanvas();
    }, 100);
  };

  const handleSaveSignature = async () => {
    if (!signingForm || !hasDrawn) {
      showNotice('error', 'Draw a signature on the canvas before confirming');
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');

    try {
      const res = await apiClient(
        `/api/dental/forms/${signingForm._id}/sign?branchId=${encodeURIComponent(activeBranchId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ signatureDataUrl: dataUrl })
        }
      );
      setIsSignModalOpen(false);
      if (res?.form) {
        setForms(prev => prev.map(f => (f._id === res.form._id ? res.form : f)));
        if (viewingForm?._id === res.form._id) {
          setViewingForm(res.form);
        }
      } else {
        fetchForms();
      }
      showNotice('success', `Signature recorded for ${signingForm.patientName}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not save signature';
      showNotice('error', msg);
    }
  };

  // Metrics
  const totalCount = forms.length;
  const signedCount = forms.filter(f => f.status === 'signed').length;
  const pendingCount = forms.filter(f => f.status === 'pending_signature').length;

  const filteredForms = forms.filter(f => {
    const matchesFilter = filterType === 'All' || f.formType === filterType;
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      f.patientName.toLowerCase().includes(q) ||
      f.title.toLowerCase().includes(q) ||
      (f.doctorName && f.doctorName.toLowerCase().includes(q));
    return matchesFilter && matchesSearch;
  });

  const handleExportFormsCsv = () => {
    const headers = [
      'Patient Name',
      'Patient Phone',
      'Form Type',
      'Title',
      'Doctor',
      'Status',
      'WhatsApp Dispatched',
      'Signed Date',
      'Created Date'
    ];
    const rows = filteredForms.map(f => [
      f.patientName,
      f.patientPhone,
      f.formType,
      f.title,
      f.doctorName,
      formatFormStatus(f.status),
      f.dispatchedViaWhatsApp ? 'Yes' : 'No',
      f.signedAt ? new Date(f.signedAt).toLocaleDateString('en-IN') : '',
      f.createdAt ? new Date(f.createdAt).toLocaleDateString('en-IN') : ''
    ]);
    downloadCsvFile('dental-consent-forms', headers, rows);
    showNotice('success', `Exported ${filteredForms.length} consent forms to CSV`);
  };

  const buildFormActionMenu = (form: DentalConsentForm): DentalActionMenuItem[] => {
    const publicSigningHref = `/consent/${form._id}`;
    return [
      {
        id: 'view-form',
        label: 'View Form',
        icon: <Eye className="w-3.5 h-3.5" />,
        hidden: form.status === 'signed',
        onClick: () => handleOpenViewInspector(form)
      },
      {
        id: 'copy-link',
        label: 'Copy Signing Link',
        icon: <Copy className="w-3.5 h-3.5" />,
        onClick: () => handleCopySigningLink(form)
      },
      {
        id: 'open-link',
        label: 'Open Signing Link',
        icon: <ExternalLink className="w-3.5 h-3.5" />,
        onClick: () => window.open(publicSigningHref, '_blank', 'noopener,noreferrer')
      },
      {
        id: 'send-whatsapp',
        label: 'Send via WhatsApp',
        icon: <MessageCircle className="w-3.5 h-3.5" />,
        hidden: !form.patientPhone,
        onClick: () => handleOpenWhatsAppShare(form)
      },
      {
        id: 'edit-form',
        label: 'Edit Form',
        icon: <Pencil className="w-3.5 h-3.5" />,
        hidden: form.status === 'signed',
        onClick: () => handleOpenEditModal(form)
      },
      {
        id: 'print-slip',
        label: 'Print Consent Slip',
        icon: <Printer className="w-3.5 h-3.5" />,
        onClick: () => {
          handleOpenViewInspector(form);
          setTimeout(() => {
            printDentalDocument();
          }, 180);
        }
      },
      {
        id: 'delete-form',
        label: 'Delete Form',
        icon: <Trash2 className="w-3.5 h-3.5" />,
        variant: 'danger',
        requireConfirm: true,
        confirmLabel: 'Confirm Delete',
        disabled: deletingFormId === form._id,
        onClick: () => handleDeleteForm(form)
      }
    ];
  };

  const inputClass = DENTAL_INPUT_CLASS;

  const inspectorPanelKey =
    inspectorMode === 'create'
      ? 'create'
      : inspectorMode === 'edit'
      ? `edit-${editingForm?._id}`
      : inspectorMode === 'view'
      ? `view-${viewingForm?._id}`
      : 'closed';

  const inspectorTitle =
    inspectorMode === 'create'
      ? 'Dispatch Digital Consent Form'
      : inspectorMode === 'edit'
      ? 'Edit Consent Form'
      : viewingForm?.title || 'Consent Form';

  const inspectorSubtitle =
    inspectorMode === 'create'
      ? 'Send paperless e-signature link or sign chairside'
      : inspectorMode === 'edit' && editingForm
      ? `${editingForm.patientName} · ${editingForm.patientPhone || 'No phone'}`
      : viewingForm
      ? `${viewingForm.patientName} · ${viewingForm.patientPhone || 'No phone'}`
      : undefined;

  const inspectorFooter =
    inspectorMode === 'create' || inspectorMode === 'edit' ? (
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => {
            setInspectorMode(null);
            setEditingForm(null);
          }}
          className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs text-slate-600 dark:text-zinc-300 font-medium cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          form="dental-consent-form"
          disabled={isSubmitting}
          className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
        >
          {isSubmitting ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5" />
          )}
          <span>{inspectorMode === 'edit' ? 'Save Changes' : 'Generate & Dispatch'}</span>
        </button>
      </div>
    ) : inspectorMode === 'view' && viewingForm ? (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {viewingForm.status !== 'signed' && (
            <button
              type="button"
              onClick={() => handleOpenSignModal(viewingForm)}
              className="flex-1 px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <PenTool className="w-3.5 h-3.5" />
              <span>Sign Now</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => printDentalDocument()}
            className={`flex-1 px-3 py-2 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer ${
              viewingForm.status !== 'signed'
                ? 'border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-zinc-200'
                : 'bg-teal-600 hover:bg-teal-700 text-white'
            }`}
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Consent Slip</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {viewingForm.patientPhone && (
              <button
                type="button"
                onClick={() => handleOpenWhatsAppShare(viewingForm)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 text-emerald-700 dark:text-emerald-300 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp Dispatch</span>
              </button>
            )}
            {viewingForm.status !== 'signed' && (
              <button
                type="button"
                onClick={() => handleOpenEditModal(viewingForm)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-zinc-200 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            )}
          </div>

          {confirmDeleteInView ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={deletingFormId === viewingForm._id}
                onClick={() => handleDeleteForm(viewingForm)}
                className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                {deletingFormId === viewingForm._id ? 'Deleting' : 'Confirm Delete'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteInView(false)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteInView(true)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 hover:border-rose-300 hover:text-rose-600 text-slate-500 dark:text-zinc-400 font-semibold text-xs flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          )}
        </div>
      </div>
    ) : undefined;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex items-start gap-4">
        <div className="flex-1 min-w-0">
          <div className="@container w-full min-w-0 space-y-4">
          {/* Inline Notice Banner */}
          <AnimatePresence>
            {notice && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className={`px-4 py-2.5 rounded-2xl border text-xs font-medium flex items-center justify-between gap-2 ${
                  notice.type === 'success'
                    ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200'
                    : 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  {notice.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{notice.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  aria-label="Dismiss message"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Metrics Row */}
          <div className="grid grid-cols-2 @[560px]:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
              <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 block">
                Total Clinical Forms
              </span>
              <div className="text-xl font-semibold tabular-nums text-slate-900 dark:text-zinc-100 mt-1">
                {totalCount} Forms
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Digitally Signed</span>
              </span>
              <div className="text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
                {signedCount} Completed
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] col-span-2 @[560px]:col-span-1">
              <span className="text-xs font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                <span>Pending Patient Signature</span>
              </span>
              <div className="text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
                {pendingCount} Awaiting
              </div>
            </div>
          </div>

          {/* Action & Search Bar */}
          <div className="flex flex-col @[920px]:flex-row @[920px]:items-center justify-between gap-3 bg-white dark:bg-[#1C1C22] p-4 rounded-2xl border border-slate-200/80 dark:border-white/[0.08]">
            <div className="relative flex-1 w-full @[920px]:max-w-md min-w-0">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search forms by patient, procedure, or doctor"
                className={`${DENTAL_INPUT_CLASS} pl-9`}
              />
            </div>

            <div className="flex flex-wrap @[920px]:flex-nowrap items-center gap-2 min-w-0 shrink-0">
              <DentalSelect
                value={filterType}
                onChange={setFilterType}
                ariaLabel="Filter by consent template"
                searchable={false}
                minMenuWidth={240}
                triggerClassName="max-w-[200px]"
                options={[
                  { value: 'All', label: 'All Templates' },
                  ...FORM_TEMPLATES.map(t => ({ value: t.type, label: t.label }))
                ]}
              />

              <button
                type="button"
                onClick={fetchForms}
                className="p-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-600 dark:text-zinc-300 transition cursor-pointer shrink-0"
                title="Refresh Forms"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>

              <button
                type="button"
                onClick={handleExportFormsCsv}
                disabled={filteredForms.length === 0}
                className="hidden @[820px]:inline-flex px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] disabled:opacity-45 text-slate-700 dark:text-zinc-200 font-semibold text-xs items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Forms CSV</span>
              </button>

              <div className="@[820px]:hidden shrink-0">
                <DentalActionMenu
                  ariaLabel="Digital consent form tools"
                  buttonClassName="w-8 h-8 rounded-xl bg-slate-50 dark:bg-[#24242B]"
                  items={[
                    {
                      id: 'export-forms-csv',
                      label: 'Export Forms CSV',
                      icon: <Download className="w-3.5 h-3.5" />,
                      disabled: filteredForms.length === 0,
                      onClick: handleExportFormsCsv
                    }
                  ]}
                />
              </div>

              <button
                type="button"
                onClick={handleOpenAddModal}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Dispatch Consent Form</span>
              </button>
            </div>
          </div>

          {/* Mobile Cards List (@[560px]:hidden) */}
          <div className="@[560px]:hidden space-y-2.5">
            {loading ? (
              Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] space-y-2 animate-pulse"
                >
                  <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-1/2" />
                  <div className="h-3 bg-slate-100 dark:bg-[#24242B] rounded w-3/4" />
                  <div className="h-3 bg-slate-100 dark:bg-[#24242B] rounded w-1/3" />
                </div>
              ))
            ) : filteredForms.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-zinc-400">
                No digital consent forms found
              </div>
            ) : (
              filteredForms.map(form => {
                const isActive = viewingForm?._id === form._id || editingForm?._id === form._id;
                return (
                  <div
                    key={form._id}
                    className={`p-3.5 rounded-2xl border space-y-2.5 transition ${
                      isActive
                        ? 'bg-teal-50/50 dark:bg-teal-950/20 border-teal-500/50'
                        : 'bg-white dark:bg-[#1C1C22] border-slate-200/80 dark:border-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-xs text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                          <span className="truncate">{form.patientName}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                          {form.patientPhone || 'No phone recorded'}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          form.status === 'signed'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {formatFormStatus(form.status)}
                      </span>
                    </div>

                    <div className="text-xs space-y-0.5">
                      <div className="font-medium text-slate-800 dark:text-zinc-200">
                        {form.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                        {form.doctorName} ·{' '}
                        {form.signedAt
                          ? `Signed ${new Date(form.signedAt).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric'
                            })}`
                          : form.dispatchedViaWhatsApp
                          ? 'WhatsApp signing link dispatched'
                          : 'In-clinic paperless intake'}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/10">
                      {form.status !== 'signed' ? (
                        <button
                          type="button"
                          onClick={() => handleOpenSignModal(form)}
                          className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs cursor-pointer flex items-center gap-1.5"
                        >
                          <PenTool className="w-3.5 h-3.5" />
                          <span>Sign Now</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleOpenViewInspector(form)}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-100 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 font-semibold text-xs cursor-pointer flex items-center gap-1.5"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                      )}

                      <DentalActionMenu
                        items={buildFormActionMenu(form)}
                        ariaLabel={`Actions for ${form.patientName} consent form`}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Forms Desktop Table (hidden @[560px]:block) */}
          <div className="hidden @[560px]:block bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
            <div className="overflow-x-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#24242B] border-b border-slate-100 dark:border-white/[0.06] text-slate-500 dark:text-zinc-400 text-xs font-semibold">
                  <tr>
                    <th className="py-3 px-3 @[760px]:px-4 font-semibold">Patient & Phone</th>
                    <th className="py-3 px-3 @[760px]:px-4 font-semibold">Consent Form & Dispatch</th>
                    <th className="hidden @[820px]:table-cell py-3 px-4 font-semibold">Attending Doctor</th>
                    <th className="py-3 px-3 @[760px]:px-4 font-semibold">Status</th>
                    <th className="hidden @[820px]:table-cell py-3 px-4 font-semibold">Signed Date</th>
                    <th className="py-3 px-3 @[760px]:px-4 text-right font-semibold whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-slate-700 dark:text-zinc-300">
                  {loading ? (
                    Array.from({ length: 4 }).map((_, i) => (
                      <tr key={i} className="animate-pulse">
                        <td className="py-3 px-3 @[760px]:px-4">
                          <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-28 mb-1" />
                          <div className="h-2.5 bg-slate-100 dark:bg-[#24242B] rounded w-20" />
                        </td>
                        <td className="py-3 px-3 @[760px]:px-4">
                          <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-40" />
                        </td>
                        <td className="hidden @[820px]:table-cell py-3 px-4">
                          <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-24" />
                        </td>
                        <td className="py-3 px-3 @[760px]:px-4">
                          <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-16" />
                        </td>
                        <td className="hidden @[820px]:table-cell py-3 px-4">
                          <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-20" />
                        </td>
                        <td className="py-3 px-3 @[760px]:px-4 text-right">
                          <div className="h-6 bg-slate-200 dark:bg-[#24242B] rounded w-20 ml-auto" />
                        </td>
                      </tr>
                    ))
                  ) : filteredForms.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-zinc-400">
                        No digital consent forms found
                      </td>
                    </tr>
                  ) : (
                    filteredForms.map(form => {
                      const isActive =
                        viewingForm?._id === form._id || editingForm?._id === form._id;
                      const signedLabel = form.signedAt
                        ? new Date(form.signedAt).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric'
                          })
                        : 'Pending';
                      return (
                        <tr
                          key={form._id}
                          className={`transition ${
                            isActive
                              ? 'bg-teal-50/70 dark:bg-teal-950/25'
                              : 'hover:bg-slate-50/60 dark:hover:bg-[#24242B]/60'
                          }`}
                        >
                          <td className="py-3 px-3 @[760px]:px-4 min-w-0 max-w-[180px]">
                            <div className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5 min-w-0">
                              <User className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                              <span className="truncate">{form.patientName}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5 truncate">
                              {form.patientPhone || 'No phone recorded'}
                            </div>
                          </td>

                          <td className="py-3 px-3 @[760px]:px-4 min-w-0 max-w-[240px]">
                            <div className="font-semibold text-slate-900 dark:text-zinc-100 truncate">
                              {form.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                              {form.dispatchedViaWhatsApp
                                ? 'WhatsApp signing link dispatched'
                                : 'In-clinic paperless intake'}
                            </div>
                            <div className="@[820px]:hidden text-[11px] text-slate-400 truncate mt-0.5">
                              {form.doctorName} · {signedLabel}
                            </div>
                          </td>

                          <td className="hidden @[820px]:table-cell py-3 px-4 font-medium text-slate-700 dark:text-zinc-300">
                            {form.doctorName}
                          </td>

                          <td className="py-3 px-3 @[760px]:px-4 whitespace-nowrap">
                            <span
                              className={`text-xs font-semibold ${
                                form.status === 'signed'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {formatFormStatus(form.status)}
                            </span>
                          </td>

                          <td className="hidden @[820px]:table-cell py-3 px-4 tabular-nums text-slate-500 dark:text-zinc-400 text-[11px] whitespace-nowrap">
                            {signedLabel}
                          </td>

                          <td className="py-3 px-3 @[760px]:px-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              {form.status !== 'signed' ? (
                                <button
                                  type="button"
                                  onClick={() => handleOpenSignModal(form)}
                                  className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold text-[11px] cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                >
                                  <PenTool className="w-3 h-3" />
                                  <span>Sign Now</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleOpenViewInspector(form)}
                                  className={DENTAL_ROW_CTA_CLASS}
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>View</span>
                                </button>
                              )}

                              <DentalActionMenu
                                items={buildFormActionMenu(form)}
                                ariaLabel={`Actions for ${form.patientName} consent form`}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
          </div>
        </div>

        {/* Non-blocking Split Inspector (Create / Edit / View Consent Form) */}
        <DentalSplitInspector
          isOpen={inspectorMode !== null}
          onClose={() => {
            if (!isSubmitting) {
              setInspectorMode(null);
              setEditingForm(null);
              setViewingForm(null);
              setConfirmDeleteInView(false);
            }
          }}
          title={inspectorTitle}
          subtitle={inspectorSubtitle}
          panelKey={inspectorPanelKey}
          footer={inspectorFooter}
        >
          {inspectorMode === 'create' || inspectorMode === 'edit' ? (
            <form
              id="dental-consent-form"
              onSubmit={handleSaveForm}
              className="space-y-3.5 text-xs"
            >
              {inspectorMode === 'create' && patients.length > 0 && (
                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Existing Patient (Optional)
                  </label>
                  <DentalSelect
                    value={selectedPatientId}
                    onChange={handleSelectPatient}
                    searchable
                    searchPlaceholder="Search patient by name or phone"
                    placeholder="Select from patient directory or enter manually"
                    ariaLabel="Select existing patient"
                    triggerClassName="w-full"
                    options={[
                      { value: '', label: 'Enter patient details manually' },
                      ...patients.map(pat => ({
                        value: pat._id || pat.customerId,
                        label: pat.name,
                        sublabel: pat.phone || 'No phone'
                      }))
                    ]}
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Patient Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newFormData.patientName}
                    onChange={e =>
                      setNewFormData({ ...newFormData, patientName: e.target.value })
                    }
                    placeholder="Patient full name"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    WhatsApp Phone *
                  </label>
                  <input
                    type="text"
                    required
                    value={newFormData.patientPhone}
                    onChange={e =>
                      setNewFormData({ ...newFormData, patientPhone: e.target.value })
                    }
                    placeholder="+91 98765 43210"
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Form Template *
                  </label>
                  <DentalSelect
                    value={newFormData.formType}
                    onChange={handleTemplateChange}
                    searchable={false}
                    ariaLabel="Consent form template"
                    triggerClassName="w-full"
                    options={FORM_TEMPLATES.map(t => ({
                      value: t.type,
                      label: t.label
                    }))}
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Attending Doctor *
                  </label>
                  <input
                    type="text"
                    required
                    list="dental-form-doctors"
                    value={newFormData.doctorName}
                    onChange={e =>
                      setNewFormData({ ...newFormData, doctorName: e.target.value })
                    }
                    placeholder="Select or enter doctor name"
                    className={inputClass}
                  />
                  <datalist id="dental-form-doctors">
                    {branchDoctors.map(doc => (
                      <option key={doc.id || doc.staffId} value={doc.name} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                  Consent Title *
                </label>
                <input
                  type="text"
                  required
                  value={newFormData.title}
                  onChange={e => setNewFormData({ ...newFormData, title: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                  Legal Informed Consent Body *
                </label>
                <textarea
                  rows={5}
                  required
                  value={newFormData.content}
                  onChange={e => setNewFormData({ ...newFormData, content: e.target.value })}
                  className={`${inputClass} resize-none leading-relaxed`}
                />
              </div>

              {inspectorMode === 'create' && (
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/[0.08] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={newFormData.sendWhatsApp}
                    onChange={e =>
                      setNewFormData({ ...newFormData, sendWhatsApp: e.target.checked })
                    }
                    className={DENTAL_CHECKBOX_CLASS}
                  />
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-900 dark:text-zinc-100 text-xs block">
                      Dispatch WhatsApp Notification
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-zinc-400 block">
                      Sends secure e-signing link to{' '}
                      {newFormData.patientPhone || 'patient WhatsApp number'}
                    </span>
                  </div>
                </label>
              )}
            </form>
          ) : inspectorMode === 'view' && viewingForm ? (
            <div className="space-y-4 text-xs">
              {/* Public Signing Link Strip */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2 no-print">
                <div className="min-w-0">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 block">
                    Public Patient Signing Link
                  </span>
                  <span className="text-xs text-teal-700 dark:text-teal-300 truncate block">
                    /consent/{viewingForm._id}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopySigningLink(viewingForm)}
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-white dark:hover:bg-[#24242B] text-xs font-medium text-slate-700 dark:text-zinc-200 flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </button>
                  <a
                    href={`/consent/${viewingForm._id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open</span>
                  </a>
                </div>
              </div>

              {/* Clean Printable Consent Slip */}
              <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 p-5 space-y-4 dental-print-sheet">
                <div className="border-b-2 border-teal-700 pb-3 space-y-1">
                  <div className="text-xs font-semibold text-teal-700">
                    {tenant?.name || 'Dental Clinic'}
                  </div>
                  <h4 className="text-base font-bold text-slate-900">{viewingForm.title}</h4>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs border-b border-slate-200 pb-3">
                  <div>
                    <span className="text-slate-500 text-[11px] block">Patient</span>
                    <span className="font-semibold text-slate-900 block">
                      {viewingForm.patientName}
                    </span>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {viewingForm.patientPhone}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-500 text-[11px] block">Attending Doctor</span>
                    <span className="font-semibold text-slate-900 block">
                      {viewingForm.doctorName}
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${
                        viewingForm.status === 'signed' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {formatFormStatus(viewingForm.status)}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-500">
                    Informed Clinical Statement
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {viewingForm.content}
                  </p>
                </div>

                {viewingForm.signatureDataUrl ? (
                  <div className="pt-3 border-t border-slate-200 flex flex-col items-center justify-center">
                    <Image
                      src={viewingForm.signatureDataUrl}
                      alt="Patient Electronic Signature"
                      width={380}
                      height={64}
                      unoptimized
                      className="h-16 w-auto object-contain"
                    />
                    <div className="text-[11px] tabular-nums text-slate-500 mt-2">
                      Signed{' '}
                      {viewingForm.signedAt
                        ? new Date(viewingForm.signedAt).toLocaleString('en-IN')
                        : 'Verified'}
                    </div>
                  </div>
                ) : (
                  <div className="pt-6 border-t border-slate-200 text-[11px] text-slate-500">
                    Awaiting patient digital signature
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </DentalSplitInspector>

        {/* Focused Dimmed Centered Signature Pad Modal */}
        <AnimatePresence>
          {isSignModalOpen && signingForm && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-50 bg-black/25 backdrop-blur-xs flex items-center justify-center p-4"
              onMouseDown={e => {
                if (e.target === e.currentTarget) setIsSignModalOpen(false);
              }}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.97, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 10 }}
                transition={SHEET_SPRING}
                onClick={e => e.stopPropagation()}
                className="bg-white/95 dark:bg-[#1C1C22]/95 backdrop-blur-2xl rounded-2xl border border-slate-200/90 dark:border-white/[0.12] max-w-md w-full p-5 space-y-4 shadow-2xl"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100 truncate">
                      Sign Consent: {signingForm.patientName}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                      {signingForm.title}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSignModalOpen(false)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer shrink-0"
                    aria-label="Close signature modal"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-zinc-300">
                      Draw signature with finger or mouse
                    </span>
                    <button
                      type="button"
                      onClick={clearCanvas}
                      className="text-[11px] text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  </div>

                  <div className="border border-slate-200 dark:border-white/15 rounded-2xl p-1.5 bg-slate-50 dark:bg-[#121216] touch-none">
                    <canvas
                      ref={canvasRef}
                      width={380}
                      height={150}
                      onMouseDown={startDrawing}
                      onMouseMove={draw}
                      onMouseUp={stopDrawing}
                      onMouseLeave={stopDrawing}
                      onTouchStart={startDrawing}
                      onTouchMove={draw}
                      onTouchEnd={stopDrawing}
                      className="w-full h-auto bg-white dark:bg-[#18181F] rounded-xl cursor-crosshair touch-none"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 text-center">
                    Electronic signature under the Information Technology Act
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsSignModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs text-slate-600 dark:text-zinc-300 font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveSignature}
                    disabled={!hasDrawn}
                    className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Affix Signature</span>
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};

export default DentalDigitalFormsView;
