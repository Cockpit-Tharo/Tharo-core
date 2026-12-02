'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import Image from 'next/image';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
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
import { DentalKpiCard, DentalKpiStrip } from '@/components/dental/shared/DentalKpiStrip';
import { DentalPagedForm, DentalPagedFormBlock } from '@/components/dental/shared/DentalPagedForm';
import {
  DentalAdaptiveFilterDrawer,
  DentalFilterDisclosureSection,
  DentalFiltersToggleButton,
  DentalListPagination,
  DentalToolbarBar,
  DentalToolbarOverflowMenu,
  DentalToolbarPrimaryButton,
  DentalToolbarSearch,
  DentalViewMode,
  paginateDentalItems,
  useDentalDynamicPageSize,
  useDentalFilterController
} from '@/components/dental/shared/DentalToolbarPrimitives';
import {
  Plus,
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
  Eye,
  PanelLeftClose,
  Table as TableIcon,
  LayoutGrid,
} from 'lucide-react';

interface DentalDigitalFormsViewProps {
  tenant?: Tenant | null;
  isDarkMode?: boolean;
  branchId?: string;
  showKpiWidgets?: boolean;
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
  showKpiWidgets = true,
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
  const [statusFilter, setStatusFilter] = useState<'all' | 'signed' | 'pending_signature'>('all');
  const [viewMode, setViewMode] = useState<DentalViewMode>('table');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [openFilterSections, setOpenFilterSections] = useState({ status: true, template: true });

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
  const dispatchedCount = forms.filter(f => f.dispatchedViaWhatsApp).length;

  const filteredForms = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return forms.filter(f => {
      if (filterType !== 'All' && f.formType !== filterType) return false;
      if (statusFilter !== 'all' && f.status !== statusFilter) return false;
      if (!q) return true;
      return (
        f.patientName.toLowerCase().includes(q) ||
        f.title.toLowerCase().includes(q) ||
        (f.doctorName && f.doctorName.toLowerCase().includes(q))
      );
    });
  }, [forms, filterType, statusFilter, searchQuery]);

  const filterController = useDentalFilterController(
    'tharo_dental_forms_rail_open',
    true,
    inspectorMode !== null
  );
  const dynamicPageSize = useDentalDynamicPageSize({
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: inspectorMode !== null,
    hasKpiRow: showKpiWidgets,
    gridCardHeight: 205
  });
  const { pagedItems: pagedForms, safePage: safeFormPage } = paginateDentalItems(
    filteredForms,
    currentPage,
    dynamicPageSize
  );
  const activeFormFilterCount =
    (statusFilter !== 'all' ? 1 : 0) + (filterType !== 'All' ? 1 : 0);

  const handleResetFormFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setFilterType('All');
    setCurrentPage(1);
  };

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
    inspectorMode === 'view' && viewingForm ? (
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

  const consentFormBlocks: DentalPagedFormBlock[] = [
    ...(inspectorMode === 'create' && patients.length > 0
      ? [
          {
            id: 'consent-patient-lookup',
            content: (
              <div className="text-xs">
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
            )
          }
        ]
      : []),
    {
      id: 'consent-patient-identity',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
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
              data-dental-phone="true"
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
      )
    },
    {
      id: 'consent-template-doctor',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
              Form Template *
            </label>
            <DentalSelect
              value={newFormData.formType}
              required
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
      )
    },
    {
      id: 'consent-title',
      content: (
        <div className="text-xs">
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
      )
    },
    {
      id: 'consent-legal-textarea',
      content: (
        <div className="text-xs">
          <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
            Legal Informed Consent Body *
          </label>
          <textarea
            rows={4}
            required
            value={newFormData.content}
            onChange={e => setNewFormData({ ...newFormData, content: e.target.value })}
            className={`${inputClass} resize-none leading-relaxed`}
          />
        </div>
      )
    },
    ...(inspectorMode === 'create'
      ? [
          {
            id: 'consent-whatsapp-dispatch',
            content: (
              <div
                onClick={() =>
                  setNewFormData({ ...newFormData, sendWhatsApp: !newFormData.sendWhatsApp })
                }
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/[0.08] cursor-pointer select-none text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-slate-900 dark:text-zinc-100 text-xs block">
                    Dispatch WhatsApp Notification
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400 block">
                    Sends secure e-signing link to{' '}
                    {newFormData.patientPhone || 'patient WhatsApp number'}
                  </span>
                </div>
                <TahoeSwitch
                  checked={newFormData.sendWhatsApp}
                  onChange={(next) => setNewFormData({ ...newFormData, sendWhatsApp: next })}
                  label="Dispatch WhatsApp Notification"
                  size="mini"
                  accent="emerald"
                />
              </div>
            )
          }
        ]
      : [])
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="@container w-full min-w-0 flex-1 min-h-0 flex flex-col gap-3.5">
        {/* Inline Notice Banner */}
        <AnimatePresence>
          {notice && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className={`shrink-0 px-4 py-2.5 rounded-2xl border text-xs font-medium flex items-center justify-between gap-2 ${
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

        {/* Collapsible Executive Consent KPI Strip */}
        <DentalKpiStrip visible={showKpiWidgets} columns={4}>
          <DentalKpiCard
            label="Total Clinical Forms"
            value={totalCount}
            subtext="Paperless consent registry"
            onClick={handleResetFormFilters}
            isActive={false}
          />
          <DentalKpiCard
            label="Digitally Signed"
            value={signedCount}
            icon={<ShieldCheck className="w-4 h-4 text-emerald-500" />}
            labelClassName="text-emerald-600 dark:text-emerald-400"
            valueClassName="text-emerald-600 dark:text-emerald-400"
            subtext="Verified IT Act signatures"
            onClick={() => {
              setStatusFilter(prev => (prev === 'signed' ? 'all' : 'signed'));
              setCurrentPage(1);
            }}
            isActive={statusFilter === 'signed'}
          />
          <DentalKpiCard
            label="Pending Signature"
            value={pendingCount}
            icon={<Clock className="w-4 h-4 text-amber-500" />}
            labelClassName="text-amber-600 dark:text-amber-400"
            valueClassName="text-amber-600 dark:text-amber-400"
            subtext="Awaiting chairside or WhatsApp sign"
            onClick={() => {
              setStatusFilter(prev =>
                prev === 'pending_signature' ? 'all' : 'pending_signature'
              );
              setCurrentPage(1);
            }}
            isActive={statusFilter === 'pending_signature'}
          />
          <DentalKpiCard
            label="WhatsApp Dispatched"
            value={dispatchedCount}
            icon={<MessageCircle className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
            labelClassName="text-teal-700 dark:text-teal-400"
            valueClassName="text-teal-700 dark:text-teal-300"
            subtext="Create & send remote link"
            onClick={handleOpenAddModal}
          />
        </DentalKpiStrip>

        {/* Split Workspace: Adaptive Filter Drawer + Forms List/Grid + Paged Consent Inspector */}
        <div className="relative flex items-stretch flex-1 min-h-0 min-w-0">
          <DentalAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={filterController.isDockedOpen}
            isOverlayOpen={filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            ariaLabel="Digital consent form filters"
          >
            <div className="px-3.5 py-2.5 border-b border-slate-200/75 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
              <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                Filters
              </span>
              <button
                type="button"
                onClick={
                  filterController.mode === 'docked'
                    ? filterController.toggleFilters
                    : filterController.closeOverlay
                }
                aria-label="Close filters panel"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:bg-white/70 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
              >
                {filterController.mode === 'docked' ? (
                  <PanelLeftClose className="w-3.5 h-3.5" />
                ) : (
                  <X className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 space-y-3">
              <DentalToolbarSearch
                value={searchQuery}
                onChange={val => {
                  setSearchQuery(val);
                  setCurrentPage(1);
                }}
                placeholder="Search patient, title, doctor..."
              />

              <DentalFilterDisclosureSection
                title="Signature Status"
                isOpen={openFilterSections.status}
                onToggle={() =>
                  setOpenFilterSections(prev => ({ ...prev, status: !prev.status }))
                }
                summary={statusFilter === 'all' ? 'All Forms' : formatFormStatus(statusFilter)}
                headerAction={
                  activeFormFilterCount > 0 ? (
                    <button
                      type="button"
                      onClick={handleResetFormFilters}
                      className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  ) : undefined
                }
              >
                {(
                  [
                    { id: 'all', label: 'All Forms', count: totalCount },
                    { id: 'pending_signature', label: 'Pending Signature', count: pendingCount },
                    { id: 'signed', label: 'Digitally Signed', count: signedCount }
                  ] as const
                ).map(opt => {
                  const active = statusFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setStatusFilter(opt.id);
                        setCurrentPage(1);
                      }}
                      className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center justify-between transition cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-[#24242B] text-teal-700 dark:text-teal-300 font-semibold shadow-2xs'
                          : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      <span className="text-[11px] text-slate-400 dark:text-zinc-500 tabular-nums">
                        {opt.count}
                      </span>
                    </button>
                  );
                })}
              </DentalFilterDisclosureSection>

              <DentalFilterDisclosureSection
                title="Consent Template"
                isOpen={openFilterSections.template}
                onToggle={() =>
                  setOpenFilterSections(prev => ({ ...prev, template: !prev.template }))
                }
                summary={
                  filterType === 'All'
                    ? 'All Templates'
                    : FORM_TEMPLATES.find(t => t.type === filterType)?.label || filterType
                }
              >
                {[
                  { type: 'All', label: 'All Templates' },
                  ...FORM_TEMPLATES.map(t => ({ type: t.type, label: t.label }))
                ].map(opt => {
                  const active = filterType === opt.type;
                  const count =
                    opt.type === 'All'
                      ? forms.length
                      : forms.filter(f => f.formType === opt.type).length;
                  return (
                    <button
                      key={opt.type}
                      type="button"
                      onClick={() => {
                        setFilterType(opt.type);
                        setCurrentPage(1);
                      }}
                      className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center justify-between gap-2 transition cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-[#24242B] text-teal-700 dark:text-teal-300 font-semibold shadow-2xs'
                          : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      <span className="text-[11px] text-slate-400 dark:text-zinc-500 tabular-nums shrink-0">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </DentalFilterDisclosureSection>
            </div>
          </DentalAdaptiveFilterDrawer>

          {/* Center Main Area */}
          <div className="flex-1 min-w-0 flex flex-col gap-3 min-h-0">
            <DentalToolbarBar className="shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {!filterController.isInlineDocked && (
                  <DentalFiltersToggleButton
                    isOpen={filterController.isFilterVisible}
                    onClick={filterController.toggleFilters}
                    activeCount={activeFormFilterCount}
                    compact={filterController.isToolbarCompact}
                  />
                )}

                {!filterController.isFilterVisible && (
                  <DentalToolbarSearch
                    compact={filterController.isToolbarCompact}
                    value={searchQuery}
                    onChange={val => {
                      setSearchQuery(val);
                      setCurrentPage(1);
                    }}
                    placeholder="Search forms..."
                    className="w-40 @[640px]:w-52"
                  />
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <DentalListPagination
                  totalItems={filteredForms.length}
                  currentPage={safeFormPage}
                  pageSize={dynamicPageSize}
                  onPageChange={setCurrentPage}
                />

                <DentalToolbarOverflowMenu
                  items={[
                    {
                      id: 'refresh-forms',
                      label: 'Refresh Forms',
                      title: 'Refresh Forms',
                      icon: <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />,
                      onClick: fetchForms,
                    },
                    {
                      id: 'export-forms-csv',
                      label: 'Export Forms CSV',
                      title: 'Export Forms CSV',
                      icon: <Download className="w-3.5 h-3.5" />,
                      disabled: filteredForms.length === 0,
                      onClick: handleExportFormsCsv,
                    },
                  ]}
                  viewToggle={{
                    layoutId: 'dental-forms-view-mode',
                    ariaLabel: 'Forms view mode',
                    value: viewMode,
                    onChange: (next) => {
                      setViewMode(next as DentalViewMode);
                      setCurrentPage(1);
                    },
                    options: [
                      { value: 'table', label: 'Table View', icon: <TableIcon className="w-3.5 h-3.5 shrink-0" /> },
                      { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                    ],
                  }}
                />

                <DentalToolbarPrimaryButton
                  icon={<Plus className="w-3.5 h-3.5" />}
                  label="Dispatch Form"
                  compact={filterController.isToolbarCompact}
                  onClick={handleOpenAddModal}
                />
              </div>
            </DentalToolbarBar>

            {/* Scrollable Body (Grid or Table + Mobile) */}
            <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">
              {viewMode === 'grid' ? (
                loading ? (
                  <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 gap-3 pb-2">
                    {Array.from({ length: 4 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] space-y-2 animate-pulse"
                      >
                        <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-1/2" />
                        <div className="h-3 bg-slate-100 dark:bg-[#24242B] rounded w-3/4" />
                      </div>
                    ))}
                  </div>
                ) : pagedForms.length === 0 ? (
                  <div className="p-10 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-zinc-400">
                    No digital consent forms found
                  </div>
                ) : (
                  <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 gap-3 pb-2">
                    {pagedForms.map(form => {
                      const isActive =
                        viewingForm?._id === form._id || editingForm?._id === form._id;
                      return (
                        <div
                          key={form._id}
                          onClick={() => handleOpenViewInspector(form)}
                          className={`p-3.5 rounded-2xl border transition flex flex-col justify-between gap-2.5 cursor-pointer shadow-2xs ${
                            isActive
                              ? 'bg-teal-50/40 dark:bg-teal-950/20 border-teal-600 dark:border-teal-500 ring-1 ring-teal-500/20'
                              : 'bg-white dark:bg-[#1C1C22] border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-xs text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                                <User className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                                <span className="truncate">{form.patientName}</span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5 truncate">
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
                            <div className="font-medium text-slate-800 dark:text-zinc-200 truncate">
                              {form.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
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

                          <div
                            className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/[0.06]"
                            onClick={e => e.stopPropagation()}
                          >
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
                        </div>
                      );
                    })}
                  </div>
                )
              ) : (
                <>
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
                    ) : pagedForms.length === 0 ? (
                      <div className="p-8 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-zinc-400">
                        No digital consent forms found
                      </div>
                    ) : (
                      pagedForms.map(form => {
                        const isActive =
                          viewingForm?._id === form._id || editingForm?._id === form._id;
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
                    <div className="overflow-x-auto scrollbar-none">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-[#24242B] border-b border-slate-100 dark:border-white/[0.06] text-slate-500 dark:text-zinc-400 text-xs font-semibold">
                          <tr>
                            <th className="py-3 px-3 @[760px]:px-4 font-semibold">
                              Patient &amp; Phone
                            </th>
                            <th className="py-3 px-3 @[760px]:px-4 font-semibold">
                              Consent Form &amp; Dispatch
                            </th>
                            <th className="hidden @[820px]:table-cell py-3 px-4 font-semibold">
                              Attending Doctor
                            </th>
                            <th className="py-3 px-3 @[760px]:px-4 font-semibold">Status</th>
                            <th className="hidden @[820px]:table-cell py-3 px-4 font-semibold">
                              Signed Date
                            </th>
                            <th className="py-3 px-3 @[760px]:px-4 text-right font-semibold">
                              Actions
                            </th>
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
                          ) : pagedForms.length === 0 ? (
                            <tr>
                              <td
                                colSpan={6}
                                className="py-8 text-center text-slate-500 dark:text-zinc-400"
                              >
                                No digital consent forms found
                              </td>
                            </tr>
                          ) : (
                            pagedForms.map(form => {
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
                                  <td className="py-3 px-3 @[760px]:px-4 min-w-0">
                                    <div className="font-semibold text-slate-900 dark:text-zinc-100 flex items-start gap-1.5 min-w-0">
                                      <User className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                                      <span className="break-words leading-snug min-w-0">{form.patientName}</span>
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5 break-words">
                                      {form.patientPhone || 'No phone recorded'}
                                    </div>
                                  </td>

                                  <td className="py-3 px-3 @[760px]:px-4 min-w-0">
                                    <div className="font-semibold text-slate-900 dark:text-zinc-100 break-words leading-snug">
                                      {form.title}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 break-words leading-snug">
                                      {form.dispatchedViaWhatsApp
                                        ? 'WhatsApp signing link dispatched'
                                        : 'In-clinic paperless intake'}
                                    </div>
                                    <div className="@[820px]:hidden text-[11px] text-slate-400 break-words leading-snug mt-0.5">
                                      {form.doctorName} · {signedLabel}
                                    </div>
                                  </td>

                                  <td className="hidden @[820px]:table-cell py-3 px-4 font-medium text-slate-700 dark:text-zinc-300 break-words leading-snug">
                                    {form.doctorName}
                                  </td>

                                  <td className="py-3 px-3 @[760px]:px-4">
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

                                  <td className="hidden @[820px]:table-cell py-3 px-4 tabular-nums text-slate-500 dark:text-zinc-400 text-[11px]">
                                    {signedLabel}
                                  </td>

                                  <td className="py-3 px-3 @[760px]:px-4 text-right">
                                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                      {form.status !== 'signed' ? (
                                        <button
                                          type="button"
                                          onClick={() => handleOpenSignModal(form)}
                                          className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold text-[11px] cursor-pointer inline-flex items-center gap-1"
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
                </>
              )}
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
            flushBody={inspectorMode === 'create' || inspectorMode === 'edit'}
            heightClassName="max-h-full"
            panelKey={inspectorPanelKey}
            footer={inspectorFooter}
          >
            {inspectorMode === 'create' || inspectorMode === 'edit' ? (
              <DentalPagedForm
                blocks={consentFormBlocks}
                resetKey={inspectorPanelKey}
                onSubmit={handleSaveForm}
                onCancel={() => {
                  setInspectorMode(null);
                  setEditingForm(null);
                }}
                submitLabel={inspectorMode === 'edit' ? 'Save Changes' : 'Generate & Dispatch'}
                submittingLabel="Saving..."
                isSubmitting={isSubmitting}
                submitIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
              />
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
        </div>

        {/* Focused Dimmed Centered Signature Pad Modal */}
        <AnimatePresence>
          {isSignModalOpen && signingForm && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-50 bg-black/[0.08] flex items-center justify-center p-4"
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
